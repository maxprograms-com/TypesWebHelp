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

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { parse, walk } from "css-tree";
import type { CssNode } from "css-tree";

interface Replacement {
    start: number;
    end: number;
    text: string;
}

export class CssProcessor {

    private assetsDir: string;
    private messages: string[];
    private visited: Set<string> = new Set<string>();
    private externalCount: number = 0;

    constructor(assetsDir: string, messages: string[]) {
        this.assetsDir = assetsDir;
        this.messages = messages;
    }

    process(cssPath: string, targetName: string): void {
        this.convert(resolve(cssPath), join(this.assetsDir, targetName));
    }

    private convert(source: string, destination: string): void {
        if (this.visited.has(source)) {
            return;
        }
        this.visited.add(source);
        const text: string = readFileSync(source, "utf8");
        const replacements: Replacement[] = [];
        const handled: Set<CssNode> = new Set<CssNode>();
        const sourceDir: string = dirname(source);
        const destinationDir: string = dirname(destination);
        const ast: CssNode = parse(text, { positions: true, filename: source });
        walk(ast, (node: CssNode): void => {
            if (node.type === "Atrule" && node.name.toLowerCase() === "import" && node.prelude !== null && node.prelude.type === "AtrulePrelude") {
                const first: CssNode | null = node.prelude.children.first;
                if (first !== null && (first.type === "String" || first.type === "Url")) {
                    handled.add(first);
                    this.reference(first, text, sourceDir, destinationDir, true, replacements);
                }
                return;
            }
            if (node.type === "Url" && !handled.has(node)) {
                this.reference(node, text, sourceDir, destinationDir, false, replacements);
            }
        });
        replacements.sort((a: Replacement, b: Replacement): number => b.start - a.start);
        let result: string = text;
        for (const replacement of replacements) {
            result = result.substring(0, replacement.start) + replacement.text + result.substring(replacement.end);
        }
        mkdirSync(destinationDir, { recursive: true });
        writeFileSync(destination, result, "utf8");
    }

    private reference(node: CssNode, text: string, sourceDir: string, destinationDir: string, isImport: boolean, replacements: Replacement[]): void {
        if ((node.type !== "String" && node.type !== "Url") || node.loc === null || node.loc === undefined) {
            return;
        }
        const value: string = node.value;
        if (value.length === 0 || value.startsWith("#") || value.startsWith("//") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
            return;
        }
        const suffixStart: number = value.search(/[?#]/);
        const pathPart: string = suffixStart < 0 ? value : value.substring(0, suffixStart);
        const suffix: string = suffixStart < 0 ? "" : value.substring(suffixStart);
        let decoded: string = pathPart;
        try {
            decoded = decodeURIComponent(pathPart);
        } catch {
            decoded = pathPart;
        }
        const assetSource: string = resolve(sourceDir, decoded);
        if (!existsSync(assetSource) || !statSync(assetSource).isFile()) {
            this.messages.push("CSS reference not found: " + value + " (in " + sourceDir + ")");
            return;
        }
        const relativeToSource: string = relative(sourceDir, assetSource);
        let assetDestination: string;
        if (!relativeToSource.startsWith("..") && !relativeToSource.startsWith(sep)) {
            assetDestination = join(destinationDir, relativeToSource);
        } else {
            this.externalCount++;
            assetDestination = join(this.assetsDir, "external", this.externalCount + "-" + basename(assetSource));
        }
        if (isImport) {
            this.convert(assetSource, assetDestination);
        } else {
            mkdirSync(dirname(assetDestination), { recursive: true });
            copyFileSync(assetSource, assetDestination);
        }
        const newValue: string = relative(destinationDir, assetDestination).split(sep).map((part: string): string => encodeURIComponent(part)).join("/") + suffix;
        const original: string = text.substring(node.loc.start.offset, node.loc.end.offset);
        const quote: string = original.includes("'") ? "'" : "\"";
        replacements.push({
            start: node.loc.start.offset,
            end: node.loc.end.offset,
            text: node.type === "Url" ? "url(" + quote + newValue + quote + ")" : quote + newValue + quote
        });
    }
}
