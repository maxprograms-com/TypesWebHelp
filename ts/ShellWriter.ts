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

import { Generator } from "./Generator.js";
import { Messages } from "./Messages.js";
import { PageModel, TocNode } from "./PageModel.js";

interface TocEntry {
    t: string;
    h: string;
    c: TocEntry[];
}

export class ShellWriter {

    private model: PageModel;
    private uiLang: string;
    private hasCustomCss: boolean;
    private hasSearch: boolean;

    constructor(model: PageModel, uiLang: string, hasCustomCss: boolean, hasSearch: boolean) {
        this.hasSearch = hasSearch;
        this.model = model;
        this.uiLang = uiLang;
        this.hasCustomCss = hasCustomCss;
    }

    writeShell(): string {
        const contents: string = ShellWriter.escape(Messages.get(this.uiLang, "contents"));
        const search: string = ShellWriter.escape(Messages.get(this.uiLang, "search"));
        const toggle: string = ShellWriter.escape(Messages.get(this.uiLang, "toggle"));
        const homeLabel: string = ShellWriter.escape(Messages.get(this.uiLang, "home"));
        const title: string = ShellWriter.escape(this.model.title);
        let html: string = "<!DOCTYPE html>\n<html lang=\"" + ShellWriter.escape(this.model.lang) + "\">\n<head>\n<meta charset=\"utf-8\">\n" +
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" + Generator.meta() + "<title>" + title + "</title>\n" +
            "<link rel=\"stylesheet\" href=\"assets/webhelp.css\">\n";
        if (this.hasCustomCss) {
            html += "<link rel=\"stylesheet\" href=\"assets/custom.css\">\n";
        }
        html += "</head>\n<body class=\"shell\">\n<div id=\"app\">\n" +
            "<nav id=\"sidebar\" aria-label=\"" + contents + "\">\n" +
            "<div id=\"tabs\" role=\"tablist\">" +
            "<button type=\"button\" id=\"tab-contents\" role=\"tab\" aria-selected=\"true\" aria-controls=\"panel-contents\">" + contents + "</button>" +
            "<button type=\"button\" id=\"tab-search\" role=\"tab\" aria-selected=\"false\" aria-controls=\"panel-search\"" + (this.hasSearch ? "" : " hidden") + ">" + search + "</button>" +
            "</div>\n" +
            "<div id=\"panel-contents\" class=\"tab-panel\" role=\"tabpanel\" aria-labelledby=\"tab-contents\"><ul id=\"toc\" role=\"tree\"></ul></div>\n" +
            "<div id=\"panel-search\" class=\"tab-panel\" role=\"tabpanel\" aria-labelledby=\"tab-search\" hidden></div>\n" +
            "</nav>\n" +
            "<div id=\"splitter\" role=\"separator\" aria-orientation=\"vertical\" tabindex=\"0\"></div>\n" +
            "<div id=\"content\">\n<div id=\"toolbar\"><button type=\"button\" id=\"toggle\" aria-expanded=\"true\" aria-label=\"" + toggle + "\" title=\"" + toggle + "\">&#9776;</button>" +
            "<button type=\"button\" id=\"home\" aria-label=\"" + homeLabel + "\" title=\"" + homeLabel + "\"" + (this.model.home === undefined ? " hidden" : "") + "><svg viewBox=\"0 0 16 16\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linejoin=\"round\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M2 8 8 2.5 14 8M3.5 7v6.5h9V7\"/></svg></button>" +
            "<span id=\"doc-title\"></span></div>\n" +
            "<iframe id=\"frame\" name=\"content\" title=\"" + title + "\"></iframe>\n</div>\n</div>\n" +
            "<script src=\"toc.js\"></script>\n" + (this.hasSearch ? "<script src=\"search/index.js\"></script>\n" : "") + "<script src=\"assets/webhelp.js\"></script>\n</body>\n</html>\n";
        return html;
    }

    writeToc(): string {
        const home: string = this.model.home === undefined ? "" : "topics/" + encodeURIComponent(this.model.home.fileName);
        return "window.WebHelpToc = " + ShellWriter.json(ShellWriter.convert(this.model.toc)) + ";\n" +
            "window.WebHelpHome = " + ShellWriter.json(home) + ";\n";
    }

    private static convert(nodes: TocNode[]): TocEntry[] {
        return nodes.map((node: TocNode): TocEntry => ({ t: node.title, h: node.href, c: ShellWriter.convert(node.children) }));
    }

    private static json(value: unknown): string {
        return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    }

    private static escape(text: string): string {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
}
