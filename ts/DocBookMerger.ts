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

import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Catalog, DOMBuilder, SAXParser, TextNode, XMLAttribute, XMLDocument, XMLElement, XMLNode } from "typesxml";

export class DocBookMerger {

    static readonly DEFAULT_CATALOG: string = join(dirname(fileURLToPath(import.meta.url)), "..", "catalog", "catalog.xml");

    private catalog: Catalog;
    private ids: Set<string> = new Set<string>();
    private files: Set<string> = new Set<string>();
    private messages: string[] = [];

    constructor(catalogFile: string = DocBookMerger.DEFAULT_CATALOG) {
        this.catalog = new Catalog(resolve(catalogFile));
    }

    merge(inputFile: string): XMLElement {
        const input: string = resolve(inputFile);
        if (!existsSync(input)) {
            throw new Error("Input file not found: " + input);
        }
        const root: XMLElement = this.parse(input);
        this.files.add(input);
        this.expandIncludes(root, dirname(input));
        this.harvestIds(root);
        this.resolveLinks(root);
        return root;
    }

    getMessages(): string[] {
        return this.messages;
    }

    private parse(file: string): XMLElement {
        const builder: DOMBuilder = new DOMBuilder();
        const parser: SAXParser = new SAXParser();
        parser.setContentHandler(builder);
        parser.setCatalog(this.catalog);
        parser.setSchemaLoadingEnabled(false);
        parser.parseFile(file);
        const document: XMLDocument | undefined = builder.getDocument();
        const root: XMLElement | undefined = document?.getRoot();
        if (root === undefined) {
            throw new Error("Unable to parse XML document: " + file);
        }
        return root;
    }

    private expandIncludes(element: XMLElement, folder: string): void {
        const content: XMLNode[] = element.getContent();
        for (let index: number = 0; index < content.length; index++) {
            const node: XMLNode = content[index];
            if (!(node instanceof XMLElement)) {
                continue;
            }
            if (DocBookMerger.isInclude(node)) {
                const included: XMLElement | undefined = this.include(node, folder);
                if (included !== undefined) {
                    content[index] = included;
                }
                continue;
            }
            this.expandIncludes(node, folder);
        }
        element.setContent(content);
    }

    private include(node: XMLElement, folder: string): XMLElement | undefined {
        const href: string | undefined = node.getAttribute("href")?.getValue();
        if (href === undefined || href.length === 0) {
            this.messages.push("An include element has no href attribute");
            return undefined;
        }
        if (node.getAttribute("parse")?.getValue() === "text") {
            this.messages.push("Text includes are not supported: " + href);
            return undefined;
        }
        const file: string = resolve(folder, decodeURIComponent(href));
        if (this.files.has(file)) {
            throw new Error("Circular include detected: " + file);
        }
        if (!existsSync(file)) {
            this.messages.push("Included file not found: " + file);
            return undefined;
        }
        this.files.add(file);
        const root: XMLElement = this.parse(file);
        root.setAttribute(new XMLAttribute("xml:base", dirname(file)));
        this.expandIncludes(root, dirname(file));
        this.files.delete(file);
        return root;
    }

    private static isInclude(element: XMLElement): boolean {
        const name: string = element.getName();
        return name === "xi:include" || (name === "include" && element.getAttribute("xmlns")?.getValue() === "http://www.w3.org/2001/XInclude");
    }

    private harvestIds(element: XMLElement): void {
        const id: string | undefined = element.getAttribute("xml:id")?.getValue() ?? element.getAttribute("id")?.getValue();
        if (id !== undefined && id.length > 0) {
            if (this.ids.has(id)) {
                this.messages.push("Duplicate ID detected: " + id);
            }
            this.ids.add(id);
        }
        for (const child of element.getChildren()) {
            this.harvestIds(child);
        }
    }

    private resolveLinks(element: XMLElement): void {
        const content: XMLNode[] = element.getContent();
        for (let index: number = 0; index < content.length; index++) {
            const node: XMLNode = content[index];
            if (!(node instanceof XMLElement)) {
                continue;
            }
            if (node.getName() === "olink") {
                const target: string = node.getAttribute("targetptr")?.getValue() ?? "";
                const found: boolean = this.ids.has(target);
                const replacement: XMLElement = new XMLElement(found ? "link" : "phrase");
                if (found) {
                    replacement.setAttribute(new XMLAttribute("linkend", target));
                } else {
                    this.messages.push("Unresolved olink: " + target);
                }
                replacement.setContent(DocBookMerger.withoutNewlines(node.getContent()));
                content[index] = replacement;
                continue;
            }
            this.resolveLinks(node);
        }
        element.setContent(content);
    }

    private static withoutNewlines(content: XMLNode[]): XMLNode[] {
        return content.map((node: XMLNode): XMLNode => {
            if (node instanceof TextNode) {
                node.setValue(node.getValue().replace(/\n/g, " "));
            }
            return node;
        });
    }
}
