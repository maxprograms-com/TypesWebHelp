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

import { XMLElement } from "typesxml";
import { DocBookDocument, DocBookTarget } from "./DocBookDocument.js";
import { Messages } from "./Messages.js";
import { GeneratedLists, IndexAnchorRef, IndexEntry, IndexGroup, IndexSeeRef, Page, PageModel, TocNode } from "./PageModel.js";

interface IndexTerm {
    element: XMLElement;
    page: Page;
    anchor: string;
}

export class DocBookLoader {

    private static readonly COMPONENTS: Set<string> = new Set<string>([
        "preface", "chapter", "appendix", "dedication", "colophon", "glossary", "bibliography", "reference", "article",
        "acknowledgements", "index", "refentry"
    ]);
    private static readonly SECTIONS: Set<string> = new Set<string>([
        "section", "sect1", "sect2", "sect3", "sect4", "sect5", "refsection", "refsect1", "refsect2", "refsect3"
    ]);
    private static readonly NUMBERED: Set<string> = new Set<string>(["section", "sect1", "sect2", "sect3", "sect4", "sect5"]);
    private static readonly IGNORED: string[] = [
        "info", "bookinfo", "setinfo", "articleinfo", "partinfo", "chapterinfo", "appendixinfo", "prefaceinfo", "sectioninfo",
        "sect1info", "sect2info", "sect3info", "sect4info", "sect5info", "refentryinfo", "glossaryinfo", "bibliographyinfo",
        "titleabbrev", "indexterm", "remark", "comment"
    ];

    private root: XMLElement;
    private baseDir: string;
    private uiLang: string;
    private chunkLevel: number;
    private names: Set<string> = new Set<string>();
    private pages: Page[] = [];
    private pageOf: Map<XMLElement, Page> = new Map<XMLElement, Page>();
    private targets: Map<string, DocBookTarget> = new Map<string, DocBookTarget>();
    private terms: IndexTerm[] = [];
    private indexAnchors: Map<XMLElement, string> = new Map<XMLElement, string>();
    private indexPage: Page | undefined;
    private numbers: Map<XMLElement, string> = new Map<XMLElement, string>();

    constructor(root: XMLElement, baseDir: string, uiLang: string, chunkLevel: number) {
        this.root = root;
        this.baseDir = baseDir;
        this.uiLang = uiLang;
        this.chunkLevel = Math.max(1, chunkLevel);
    }

    load(): DocBookDocument {
        if (this.root.getName() === "set") {
            throw new Error("DocBook set documents are not supported: generate the help for each book separately");
        }
        const lang: string = DocBookLoader.langOf(this.root) ?? this.uiLang;
        const info: XMLElement | undefined = this.root.getChildren().find((child: XMLElement): boolean =>
            child.getName() === "info" || child.getName() === this.root.getName() + "info");
        const title: string = DocBookLoader.titleOf(this.root, this.uiLang) || "DocBook";
        this.numberTree(this.root, "", { chapter: 0, appendix: 0 });
        const homeExcluded: Set<XMLElement> = new Set<XMLElement>();
        const home: Page = new Page("home", this.fileName("home"), this.root, [this.root], title, lang, homeExcluded, new Set<string>(DocBookLoader.IGNORED));
        this.pages.push(home);
        this.pageOf.set(this.root, home);
        const toc: TocNode[] = [];
        this.chunkChildren(this.root, 1, homeExcluded, toc, lang);
        this.register(home, this.root, homeExcluded);
        if (this.indexPage === undefined && this.terms.length > 0) {
            this.indexPage = this.generatedIndex(lang, toc);
        }
        const lists: GeneratedLists = new GeneratedLists();
        lists.index.push(...this.buildIndex(lang));
        const model: PageModel = new PageModel(title, lang, this.pages, toc, home, lists, undefined, []);
        return new DocBookDocument(model, this.root, this.baseDir, info, this.pageOf, this.targets, this.indexAnchors, this.indexPage, this.numbers);
    }

    private numberTree(parent: XMLElement, prefix: string, counters: { chapter: number, appendix: number }): void {
        let sections: number = 0;
        for (const child of parent.getChildren()) {
            const name: string = child.getName();
            if (name === "part") {
                this.numberTree(child, "", counters);
            } else if (name === "chapter" && prefix === "") {
                counters.chapter++;
                this.numbers.set(child, String(counters.chapter));
                this.numberTree(child, String(counters.chapter), counters);
            } else if (name === "appendix" && prefix === "") {
                const label: string = String.fromCharCode(64 + ((counters.appendix++) % 26) + 1);
                this.numbers.set(child, label);
                this.numberTree(child, label, counters);
            } else if (name === "article" && parent !== this.root) {
                this.numberTree(child, "", { chapter: 0, appendix: 0 });
            } else if (DocBookLoader.NUMBERED.has(name)) {
                sections++;
                const label: string = prefix.length > 0 ? prefix + "." + sections : String(sections);
                this.numbers.set(child, label);
                this.numberTree(child, label, counters);
            }
        }
    }

    static langOf(element: XMLElement): string | undefined {
        const value: string | undefined = element.getAttribute("xml:lang")?.getValue() ?? element.getAttribute("lang")?.getValue();
        return value !== undefined && value.length > 0 ? value : undefined;
    }

    static idOf(element: XMLElement): string | undefined {
        const value: string | undefined = element.getAttribute("xml:id")?.getValue() ?? element.getAttribute("id")?.getValue();
        return value !== undefined && value.length > 0 ? value : undefined;
    }

    static titleElement(element: XMLElement): XMLElement | undefined {
        const direct: XMLElement | undefined = element.getChild("title");
        if (direct !== undefined) {
            return direct;
        }
        for (const child of element.getChildren()) {
            if (child.getName().endsWith("info")) {
                const title: XMLElement | undefined = child.getChild("title");
                if (title !== undefined) {
                    return title;
                }
            }
        }
        return element.getChild("titleabbrev");
    }

    static titleOf(element: XMLElement, uiLang: string): string {
        const title: XMLElement | undefined = DocBookLoader.titleElement(element);
        if (title !== undefined) {
            return Page.textOf(title);
        }
        const name: string = element.getName();
        if (name === "refentry") {
            const refname: XMLElement | undefined = element.getChild("refmeta")?.getChild("refentrytitle") ?? element.getChild("refnamediv")?.getChild("refname");
            return refname === undefined ? "" : Page.textOf(refname);
        }
        if (name === "index") {
            return Messages.get(uiLang, "indexlist");
        }
        if (name === "glossary") {
            return Messages.get(uiLang, "glossary");
        }
        return "";
    }

    private chunkChildren(parent: XMLElement, level: number, excluded: Set<XMLElement>, toc: TocNode[], lang: string): void {
        for (const child of parent.getChildren()) {
            const name: string = child.getName();
            if (name === "part") {
                excluded.add(child);
                this.chunk(child, 0, toc, lang);
            } else if ((DocBookLoader.COMPONENTS.has(name) || DocBookLoader.SECTIONS.has(name)) && level <= this.chunkLevel) {
                excluded.add(child);
                this.chunk(child, level, toc, lang);
            }
        }
    }

    private chunk(element: XMLElement, level: number, parentToc: TocNode[], parentLang: string): Page {
        const lang: string = DocBookLoader.langOf(element) ?? parentLang;
        const file: string = this.fileName(DocBookLoader.idOf(element) ?? element.getName());
        const title: string = DocBookLoader.titleOf(element, this.uiLang) || element.getName();
        const excluded: Set<XMLElement> = new Set<XMLElement>();
        const page: Page = new Page(file.replace(/\.html$/, ""), file, element, [element], title, lang, excluded, new Set<string>(DocBookLoader.IGNORED));
        this.pages.push(page);
        this.pageOf.set(element, page);
        if (element.getName() === "index") {
            this.indexPage = page;
        }
        const children: TocNode[] = [];
        this.chunkChildren(element, level + 1, excluded, children, lang);
        this.register(page, element, excluded);
        const number: string | undefined = this.numbers.get(element);
        parentToc.push(new TocNode(number === undefined ? title : number + " " + title, "topics/" + encodeURIComponent(file), children));
        return page;
    }

    private generatedIndex(lang: string, toc: TocNode[]): Page {
        const element: XMLElement = new XMLElement("index");
        const title: string = Messages.get(this.uiLang, "indexlist");
        const file: string = this.fileName("index");
        const page: Page = new Page(file.replace(/\.html$/, ""), file, element, [element], title, lang);
        this.pages.push(page);
        this.pageOf.set(element, page);
        toc.push(new TocNode(title, "topics/" + encodeURIComponent(file), []));
        return page;
    }

    private register(page: Page, element: XMLElement, excluded: Set<XMLElement>): void {
        const id: string | undefined = DocBookLoader.idOf(element);
        if (id !== undefined && !this.targets.has(id)) {
            this.targets.set(id, new DocBookTarget(page, element));
        }
        for (const child of element.getChildren()) {
            if (excluded.has(child)) {
                continue;
            }
            if (child.getName() === "indexterm" && child.getAttribute("class")?.getValue() !== "endofrange" && child.getChild("primary") !== undefined) {
                const anchor: string = "idx-" + (this.terms.length + 1);
                this.terms.push({ element: child, page: page, anchor: anchor });
                this.indexAnchors.set(child, anchor);
            }
            this.register(page, child, excluded);
        }
    }

    private fileName(base: string): string {
        const clean: string = base.replace(/[^A-Za-z0-9._-]/g, "_");
        let candidate: string = clean;
        let counter: number = 1;
        while (this.names.has(candidate.toLowerCase())) {
            counter++;
            candidate = clean + "-" + counter;
        }
        this.names.add(candidate.toLowerCase());
        return candidate + ".html";
    }

    private buildIndex(lang: string): IndexGroup[] {
        let collator: Intl.Collator;
        try {
            collator = new Intl.Collator(lang);
        } catch {
            collator = new Intl.Collator();
        }
        const keys: Map<IndexEntry, string> = new Map<IndexEntry, string>();
        const roots: IndexEntry[] = [];
        let counter: number = 0;
        const entryIn = (list: IndexEntry[], element: XMLElement): IndexEntry => {
            const text: string = Page.textOf(element);
            let entry: IndexEntry | undefined = list.find((candidate: IndexEntry): boolean => candidate.term === text);
            if (entry === undefined) {
                counter++;
                entry = new IndexEntry("docbook-index-" + counter, text);
                keys.set(entry, element.getAttribute("sortas")?.getValue() ?? text);
                list.push(entry);
            }
            return entry;
        };
        for (const term of this.terms) {
            const primary: XMLElement | undefined = term.element.getChild("primary");
            if (primary === undefined) {
                continue;
            }
            let current: IndexEntry = entryIn(roots, primary);
            for (const level of ["secondary", "tertiary"]) {
                const next: XMLElement | undefined = term.element.getChild(level);
                if (next === undefined) {
                    break;
                }
                current = entryIn(current.children, next);
            }
            current.anchors.push(new IndexAnchorRef(term.page.fileName, term.anchor, undefined, undefined));
            const see: XMLElement | undefined = term.element.getChild("see");
            if (see !== undefined) {
                current.see.push(new IndexSeeRef(Page.textOf(see), undefined));
            }
            for (const child of term.element.getChildren()) {
                if (child.getName() === "seealso") {
                    current.seeAlso.push(new IndexSeeRef(Page.textOf(child), undefined));
                }
            }
        }
        const sort = (list: IndexEntry[]): void => {
            list.sort((a: IndexEntry, b: IndexEntry): number => collator.compare(keys.get(a) ?? a.term, keys.get(b) ?? b.term));
            for (const entry of list) {
                sort(entry.children);
            }
        };
        sort(roots);
        const groups: Map<string, IndexEntry[]> = new Map<string, IndexEntry[]>();
        for (const entry of roots) {
            const first: string = Array.from((keys.get(entry) ?? entry.term).normalize("NFD").replace(/\p{M}/gu, ""))[0] ?? "";
            const letter: string = /\p{L}/u.test(first) ? first.toUpperCase() : "symbols";
            const group: IndexEntry[] = groups.get(letter) ?? [];
            group.push(entry);
            groups.set(letter, group);
        }
        const result: IndexGroup[] = [];
        for (const [title, entries] of groups) {
            const group: IndexGroup = new IndexGroup(title, entries);
            if (title === "symbols") {
                result.unshift(group);
            } else {
                result.push(group);
            }
        }
        return result;
    }
}
