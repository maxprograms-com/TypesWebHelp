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

import { DOMBuilder, SAXParser, XMLAttribute } from "typesxml";

export type InputFormat = "dita" | "docbook";

class RootFound extends Error {
}

class RootSniffer extends DOMBuilder {

    name: string = "";
    publicId: string = "";
    namespace: string = "";
    classValue: string = "";

    startDTD(name: string, publicId: string, systemId: string): void {
        this.name = name;
        this.publicId = publicId;
        if (/DocBook|DITA/i.test(publicId + " " + systemId)) {
            throw new RootFound();
        }
    }

    startElement(name: string, atts: XMLAttribute[]): void {
        this.name = name;
        for (const att of atts) {
            if (att.getName() === "xmlns") {
                this.namespace = att.getValue();
            } else if (att.getName() === "class") {
                this.classValue = att.getValue();
            }
        }
        throw new RootFound();
    }
}

export class InputKind {

    private static readonly DITA_ROOTS: Set<string> = new Set<string>(["map", "bookmap", "subjectScheme", "learningMap", "learningBookmap"]);
    private static readonly DOCBOOK_ROOTS: Set<string> = new Set<string>([
        "book", "article", "set", "part", "chapter", "appendix", "preface", "section", "sect1", "reference", "refentry"
    ]);

    static detect(path: string): InputFormat {
        const sniffer: RootSniffer = new RootSniffer();
        const parser: SAXParser = new SAXParser();
        parser.setContentHandler(sniffer);
        try {
            parser.parseFile(path);
        } catch (error: unknown) {
            if (!(error instanceof RootFound) && sniffer.name.length === 0) {
                throw error;
            }
        }
        if (/DITA/i.test(sniffer.publicId) || InputKind.DITA_ROOTS.has(sniffer.name) || /\bmap\/map\b/.test(sniffer.classValue)) {
            return "dita";
        }
        if (/DocBook/i.test(sniffer.publicId) || sniffer.namespace === "http://docbook.org/ns/docbook" || InputKind.DOCBOOK_ROOTS.has(sniffer.name)) {
            return "docbook";
        }
        throw new Error("Unrecognized input: the root element <" + sniffer.name + "> is neither a DITA map nor a DocBook document");
    }
}
