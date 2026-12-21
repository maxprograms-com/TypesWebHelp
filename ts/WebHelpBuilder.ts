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

import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { XMLElement } from "typesxml";
import { Assets } from "./Assets.js";
import { CssProcessor } from "./CssProcessor.js";
import { DitacRunner } from "./DitacRunner.js";
import { DocBookDocument } from "./DocBookDocument.js";
import { DocBookLoader } from "./DocBookLoader.js";
import { DocBookMerger } from "./DocBookMerger.js";
import { DocBookWriter } from "./DocBookWriter.js";
import { Emitter } from "./Emitter.js";
import { Html5Writer } from "./Html5Writer.js";
import { InputKind } from "./InputKind.js";
import { ModelLoader } from "./ModelLoader.js";
import type { PageModel } from "./PageModel.js";
import { PageWriter } from "./PageWriter.js";
import { SearchIndexer } from "./SearchIndexer.js";
import { ShellWriter } from "./ShellWriter.js";
import type { WebHelpOptions, WebHelpResult } from "./WebHelpOptions.js";

export class WebHelpBuilder {

    private static readonly CHUNK_LEVEL: number = 2;

    private options: WebHelpOptions;
    private emitters: Emitter[] = [];

    constructor(options: WebHelpOptions) {
        this.options = options;
    }

    addEmitter(emitter: Emitter): void {
        this.emitters.push(emitter);
    }

    build(): WebHelpResult {
        const mapPath: string = resolve(this.options.mapPath);
        const outputDir: string = resolve(this.options.outputDir);
        if (!existsSync(mapPath)) {
            throw new Error("Input file not found: " + mapPath);
        }
        const cssPath: string | undefined = this.options.css === undefined ? undefined : resolve(this.options.css);
        if (cssPath !== undefined && !existsSync(cssPath)) {
            throw new Error("CSS file not found: " + cssPath);
        }
        const uiLang: string = this.options.lang ?? WebHelpBuilder.mapLanguage(mapPath) ?? "en";
        const workDir: string = mkdtempSync(join(tmpdir(), "typeswebhelp-"));
        try {
            const messages: string[] = [];
            const shellName: string = basename(mapPath, extname(mapPath)) + ".html";
            const hasCustomCss: boolean = cssPath !== undefined;
            const single: boolean = this.options.single === true;
            let model: PageModel;
            let writer: PageWriter;
            let resources: () => void;
            if ((this.options.format ?? InputKind.detect(mapPath)) === "docbook") {
                const merger: DocBookMerger = new DocBookMerger(this.options.catalog);
                const root: XMLElement = merger.merge(mapPath);
                messages.push(...merger.getMessages());
                const document: DocBookDocument = new DocBookLoader(root, dirname(mapPath), uiLang, this.options.chunkLevel ?? WebHelpBuilder.CHUNK_LEVEL).load();
                const docbookWriter: DocBookWriter = new DocBookWriter(document, uiLang, shellName, hasCustomCss, single);
                model = document.model;
                writer = docbookWriter;
                resources = (): void => {
                    mkdirSync(join(outputDir, "img"), { recursive: true });
                    for (const [path, name] of docbookWriter.images()) {
                        copyFileSync(path, join(outputDir, "img", name));
                    }
                    messages.push(...docbookWriter.getMessages());
                };
            } else {
                messages.push(...new DitacRunner({ ...this.options, mapPath: mapPath, lang: uiLang }, workDir).run());
                model = new ModelLoader(workDir, mapPath, uiLang).load();
                writer = new Html5Writer(model, uiLang, shellName, hasCustomCss, single);
                resources = (): void => {
                    const folder: string = join(workDir, "img");
                    if (existsSync(folder)) {
                        cpSync(folder, join(outputDir, "img"), { recursive: true, force: true });
                    }
                };
            }
            mkdirSync(outputDir, { recursive: true });
            if (this.options.clean === true) {
                for (const name of ["topics", "img", "search", "toc.js", shellName]) {
                    rmSync(join(outputDir, name), { recursive: true, force: true });
                }
            }
            rmSync(join(outputDir, "assets"), { recursive: true, force: true });
            const assetsDir: string = join(outputDir, "assets");
            mkdirSync(assetsDir, { recursive: true });
            copyFileSync(Assets.cssPath(), join(assetsDir, "webhelp.css"));
            if (cssPath !== undefined) {
                new CssProcessor(assetsDir, messages).process(cssPath, "custom.css");
            }
            if (single) {
                const singleFile: string = join(outputDir, shellName);
                writeFileSync(singleFile, writer.writeSingle(), "utf8");
                resources();
                return { entryFile: singleFile, pages: [singleFile], messages: messages };
            }
            rmSync(join(outputDir, "topics"), { recursive: true, force: true });
            const topicsDir: string = join(outputDir, "topics");
            mkdirSync(topicsDir, { recursive: true });
            copyFileSync(Assets.scriptPath(), join(assetsDir, "webhelp.js"));
            copyFileSync(Assets.findPath(), join(assetsDir, "find.js"));
            const pages: string[] = [];
            for (const page of model.pages) {
                if (page.isEmpty() && page !== model.home) {
                    continue;
                }
                const file: string = join(topicsDir, page.fileName);
                writeFileSync(file, writer.write(page), "utf8");
                pages.push(file);
            }
            resources();
            const hasSearch: boolean = this.options.search !== false && new SearchIndexer(model, uiLang).write(outputDir);
            if (this.options.search === false) {
                rmSync(join(outputDir, SearchIndexer.DIRECTORY), { recursive: true, force: true });
            }
            const shell: ShellWriter = new ShellWriter(model, uiLang, hasCustomCss, hasSearch);
            const entryFile: string = join(outputDir, shellName);
            writeFileSync(entryFile, shell.writeShell(), "utf8");
            writeFileSync(join(outputDir, "toc.js"), shell.writeToc(), "utf8");
            for (const emitter of this.emitters) {
                emitter.emit(model, outputDir);
            }
            return { entryFile: entryFile, pages: pages, messages: messages };
        } finally {
            rmSync(workDir, { recursive: true, force: true });
        }
    }

    private static mapLanguage(mapPath: string): string | undefined {
        try {
            const head: string = readFileSync(mapPath, "utf8")
                .replace(/<!--[\s\S]*?-->/g, "")
                .replace(/<\?[\s\S]*?\?>/g, "")
                .replace(/<!DOCTYPE[^>\[]*(\[[\s\S]*?\])?[^>]*>/i, "");
            const root: RegExpExecArray | null = /^\s*<[^\s>\/]+([^>]*)>/.exec(head);
            const lang: RegExpExecArray | null = root === null ? null : /\s(?:xml:)?lang\s*=\s*(["'])([^"']+)\1/.exec(root[1]);
            return lang === null ? undefined : lang[2];
        } catch {
            return undefined;
        }
    }
}
