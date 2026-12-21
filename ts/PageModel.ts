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

import { CData, Constants, TextNode, XMLElement, XMLNode } from "typesxml";

export class TocNode {

    readonly title: string;
    readonly href: string;
    readonly children: TocNode[];

    constructor(title: string, href: string, children: TocNode[]) {
        this.title = title;
        this.href = href;
        this.children = children;
    }
}

export class Page {

    readonly chunk: string;
    readonly fileName: string;
    readonly root: XMLElement;
    readonly topics: XMLElement[];
    readonly title: string;
    readonly lang: string;
    readonly excluded: Set<XMLElement>;
    readonly ignoredNames: Set<string>;

    constructor(chunk: string, fileName: string, root: XMLElement, topics: XMLElement[], title: string, lang: string,
        excluded: Set<XMLElement> = new Set<XMLElement>(), ignoredNames: Set<string> = new Set<string>()) {
        this.chunk = chunk;
        this.fileName = fileName;
        this.root = root;
        this.topics = topics;
        this.title = title;
        this.lang = lang;
        this.excluded = excluded;
        this.ignoredNames = ignoredNames;
    }

    hasMarker(name: string): boolean {
        return this.root.getChildren().some((child: XMLElement): boolean => child.getName() === name);
    }

    isEmpty(): boolean {
        return this.root.getChildren().every((child: XMLElement): boolean => child.getName() === "ditac:toc");
    }

    getText(): string {
        return Page.collectText(this.root).replace(/\s+/g, " ").trim();
    }

    private static collectText(element: XMLElement): string {
        let text: string = "";
        for (const node of element.getContent()) {
            const type: number = node.getNodeType();
            if (type === Constants.TEXT_NODE) {
                text += (node as TextNode).getValue();
            } else if (type === Constants.CDATA_SECTION_NODE) {
                text += (node as CData).getValue();
            } else if (type === Constants.ELEMENT_NODE) {
                text += " " + Page.collectText(node as XMLElement) + " ";
            }
        }
        return text;
    }

    static textOf(node: XMLNode): string {
        const type: number = node.getNodeType();
        if (type === Constants.ELEMENT_NODE) {
            return Page.collectText(node as XMLElement).replace(/\s+/g, " ").trim();
        }
        if (type === Constants.TEXT_NODE) {
            return (node as TextNode).getValue().replace(/\s+/g, " ").trim();
        }
        return "";
    }
}

export class ListItem {

    readonly number: string;
    readonly title: string;
    readonly file: string;
    readonly target: string;
    readonly description: XMLElement | undefined;

    constructor(number: string, title: string, file: string, target: string, description: XMLElement | undefined) {
        this.number = number;
        this.title = title;
        this.file = file;
        this.target = target;
        this.description = description;
    }
}

export class IndexAnchorRef {

    readonly file: string;
    readonly target: string;
    readonly file2: string | undefined;
    readonly target2: string | undefined;

    constructor(file: string, target: string, file2: string | undefined, target2: string | undefined) {
        this.file = file;
        this.target = target;
        this.file2 = file2;
        this.target2 = target2;
    }
}

export class IndexSeeRef {

    readonly term: string;
    readonly ref: string | undefined;

    constructor(term: string, ref: string | undefined) {
        this.term = term;
        this.ref = ref;
    }
}

export class IndexEntry {

    readonly id: string;
    readonly term: string;
    readonly anchors: IndexAnchorRef[] = [];
    readonly see: IndexSeeRef[] = [];
    readonly seeAlso: IndexSeeRef[] = [];
    readonly children: IndexEntry[] = [];

    constructor(id: string, term: string) {
        this.id = id;
        this.term = term;
    }
}

export class IndexGroup {

    readonly title: string;
    readonly entries: IndexEntry[];

    constructor(title: string, entries: IndexEntry[]) {
        this.title = title;
        this.entries = entries;
    }
}

export class GeneratedLists {

    readonly figures: ListItem[] = [];
    readonly tables: ListItem[] = [];
    readonly examples: ListItem[] = [];
    readonly equations: ListItem[] = [];
    readonly index: IndexGroup[] = [];

    hasIndex(): boolean {
        return this.index.length > 0;
    }
}

export class PageModel {

    readonly title: string;
    readonly lang: string;
    readonly pages: Page[];
    readonly byChunk: Map<string, Page>;
    readonly toc: TocNode[];
    readonly home: Page | undefined;
    readonly lists: GeneratedLists;
    readonly titlePage: XMLElement | undefined;
    readonly glossary: Page[];

    constructor(title: string, lang: string, pages: Page[], toc: TocNode[], home: Page | undefined, lists: GeneratedLists, titlePage: XMLElement | undefined, glossary: Page[]) {
        this.glossary = glossary;
        this.title = title;
        this.lang = lang;
        this.pages = pages;
        this.toc = toc;
        this.home = home;
        this.lists = lists;
        this.titlePage = titlePage;
        this.byChunk = new Map<string, Page>();
        for (const page of pages) {
            this.byChunk.set(page.chunk, page);
        }
    }
}
