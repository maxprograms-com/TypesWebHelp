/*******************************************************************************
 * Copyright (c) 2026 Maxprograms.
 *
 * This program and the accompanying materials
 * are made available under the terms of the Eclipse Public License 1.0
 * which accompanies this distribution, and is available at
 * https://www.eclipse.org/org/documents/epl-v10.html
 *
 * Contributors:
 *     Maxprograms - initial API and implementation
 *******************************************************************************/

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CData, Constants, TextNode, XMLElement } from "typesxml";
import { Messages } from "./Messages.js";
import { ModelLoader } from "./ModelLoader.js";
import type { Page, PageModel } from "./PageModel.js";

interface SearchRecord {
    href: string;
    title: string;
    text: string;
    lang: string;
}

interface Posting {
    body: number[];
    title: number[];
}

export class SearchIndexer {

    static readonly DIRECTORY: string = "search";

    private static readonly BUCKETS: number = 32;
    private static readonly SNIPPET: number = 160;
    private static readonly SKIPPED: string[] = ["topic/related-links", "topic/linkpool", "topic/prolog", "topic/draft-comment", "topic/required-cleanup"];
    private static readonly CJK: string = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}";
    private static readonly CJK_PARTS: RegExp = new RegExp("[" + SearchIndexer.CJK + "]+|[^" + SearchIndexer.CJK + "]+", "gu");
    private static readonly CJK_RUN: RegExp = new RegExp("^[" + SearchIndexer.CJK + "]+$", "u");

    private model: PageModel;
    private uiLang: string;
    private segmenters: Map<string, Intl.Segmenter> = new Map<string, Intl.Segmenter>();

    constructor(model: PageModel, uiLang: string) {
        this.model = model;
        this.uiLang = uiLang;
    }

    write(outputDir: string): boolean {
        const directory: string = join(outputDir, SearchIndexer.DIRECTORY);
        rmSync(directory, { recursive: true, force: true });
        const records: SearchRecord[] = this.collect();
        if (records.length === 0) {
            return false;
        }
        mkdirSync(directory, { recursive: true });
        const vocabulary: Map<string, Posting> = new Map<string, Posting>();
        for (let i: number = 0; i < records.length; i++) {
            const record: SearchRecord = records[i];
            for (const term of new Set<string>(this.tokenize(record.title, record.lang))) {
                SearchIndexer.posting(vocabulary, term).title.push(i);
            }
            for (const term of new Set<string>(this.tokenize(record.text, record.lang))) {
                SearchIndexer.posting(vocabulary, term).body.push(i);
            }
        }
        const shards: Map<number, Record<string, number[][]>> = new Map<number, Record<string, number[][]>>();
        for (const [term, posting] of vocabulary) {
            const bucket: number = SearchIndexer.bucket(term);
            let shard: Record<string, number[][]> | undefined = shards.get(bucket);
            if (shard === undefined) {
                shard = Object.create(null) as Record<string, number[][]>;
                shards.set(bucket, shard);
            }
            shard[term] = [posting.body, posting.title];
        }
        const buckets: number[] = Array.from(shards.keys()).sort((a: number, b: number): number => a - b);
        for (const bucket of buckets) {
            writeFileSync(join(directory, "s" + bucket + ".js"),
                "window.WebHelpSearchShard(" + bucket + "," + SearchIndexer.json(shards.get(bucket)) + ");\n", "utf8");
        }
        const index = {
            buckets: buckets,
            pages: records.map((record: SearchRecord): string[] => [record.href, record.title, SearchIndexer.snippet(record.text, record.title)]),
            labels: {
                search: Messages.get(this.uiLang, "search"),
                hint: Messages.get(this.uiLang, "searchhint"),
                none: Messages.get(this.uiLang, "noresults"),
                results: Messages.get(this.uiLang, "results")
            }
        };
        writeFileSync(join(directory, "index.js"), "window.WebHelpSearchIndex = " + SearchIndexer.json(index) + ";\n", "utf8");
        return true;
    }

    private collect(): SearchRecord[] {
        const records: SearchRecord[] = [];
        for (const page of this.model.pages) {
            if (page.isEmpty()) {
                continue;
            }
            const parts: string[] = [];
            for (const topic of page.topics) {
                SearchIndexer.text(topic, parts, page);
            }
            const text: string = parts.join(" ").replace(/\s+/g, " ").trim();
            if (text.length === 0) {
                continue;
            }
            records.push({
                href: "topics/" + encodeURIComponent(page.fileName),
                title: page.title,
                text: text,
                lang: SearchIndexer.language(page, this.model.lang)
            });
        }
        return records;
    }

    private static language(page: Page, fallback: string): string {
        return page.lang.length > 0 ? page.lang : fallback;
    }

    private static text(element: XMLElement, parts: string[], page: Page): void {
        for (const node of element.getContent()) {
            const type: number = node.getNodeType();
            if (type === Constants.TEXT_NODE) {
                parts.push((node as TextNode).getValue());
            } else if (type === Constants.CDATA_SECTION_NODE) {
                parts.push((node as CData).getValue());
            } else if (type === Constants.ELEMENT_NODE) {
                const child: XMLElement = node as XMLElement;
                if (child.getName().startsWith("ditac:") || page.excluded.has(child) || page.ignoredNames.has(child.getName()) ||
                    SearchIndexer.SKIPPED.some((token: string): boolean => ModelLoader.hasToken(child, token))) {
                    continue;
                }
                parts.push(" ");
                SearchIndexer.text(child, parts, page);
                parts.push(" ");
            }
        }
    }

    private static posting(vocabulary: Map<string, Posting>, term: string): Posting {
        let posting: Posting | undefined = vocabulary.get(term);
        if (posting === undefined) {
            posting = { body: [], title: [] };
            vocabulary.set(term, posting);
        }
        return posting;
    }

    private static bucket(term: string): number {
        return (term.codePointAt(0) as number) % SearchIndexer.BUCKETS;
    }

    private static snippet(full: string, title: string): string {
        const text: string = title.length > 0 && full.startsWith(title) ? full.substring(title.length).trim() : full;
        if (text.length <= SearchIndexer.SNIPPET) {
            return text;
        }
        const cut: string = text.substring(0, SearchIndexer.SNIPPET);
        const space: number = cut.lastIndexOf(" ");
        return (space > SearchIndexer.SNIPPET / 2 ? cut.substring(0, space) : cut) + "\u2026";
    }

    static fold(text: string): string {
        // The browser script applies the same folding to queries: keep both in sync.
        return text.normalize("NFD")
            .replace(/(?<![\p{Script=Hiragana}\p{Script=Katakana}])\p{M}/gu, "")
            .normalize("NFC")
            .toLowerCase()
            .replace(/\u00df/g, "ss");
    }

    private tokenize(text: string, lang: string): string[] {
        const terms: string[] = [];
        for (const segment of this.segmenter(lang).segment(text)) {
            if (!segment.isWordLike) {
                continue;
            }
            const parts: RegExpMatchArray | null = SearchIndexer.fold(segment.segment).match(SearchIndexer.CJK_PARTS);
            for (const part of parts ?? []) {
                if (!SearchIndexer.CJK_RUN.test(part)) {
                    terms.push(part);
                    continue;
                }
                const characters: string[] = Array.from(part);
                if (characters.length === 1) {
                    terms.push(part);
                    continue;
                }
                for (let i: number = 0; i < characters.length - 1; i++) {
                    terms.push(characters[i] + characters[i + 1]);
                }
            }
        }
        return terms;
    }

    private segmenter(lang: string): Intl.Segmenter {
        let segmenter: Intl.Segmenter | undefined = this.segmenters.get(lang);
        if (segmenter === undefined) {
            try {
                segmenter = new Intl.Segmenter(lang.length > 0 ? lang : undefined, { granularity: "word" });
            } catch {
                segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
            }
            this.segmenters.set(lang, segmenter);
        }
        return segmenter;
    }

    private static json(value: unknown): string {
        return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    }
}
