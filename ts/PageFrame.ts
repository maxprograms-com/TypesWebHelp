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
import { Page, PageModel, TocNode } from "./PageModel.js";

export class PageFrame {

    static escapeText(text: string): string {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    static escapeAttribute(text: string): string {
        return PageFrame.escapeText(text).replace(/"/g, "&quot;");
    }

    static pageId(page: Page): string {
        return "page-" + page.fileName.replace(/\.html$/, "").replace(/[^A-Za-z0-9_-]/g, "_");
    }

    static page(model: PageModel, page: Page, shellName: string, hasCustomCss: boolean, body: string): string {
        const lang: string = page.lang.length > 0 ? page.lang : model.lang;
        const location: string = "topics/" + encodeURIComponent(page.fileName);
        const script: string = "(function(){var p=" + PageFrame.jsString(location) + ";" +
            "if(window.parent!==window){window.parent.postMessage({webhelpPage:p},\"*\");}" +
            "else{location.replace(" + PageFrame.jsString("../" + encodeURIComponent(shellName) + "#") + "+p);}})();";
        let html: string = "<!DOCTYPE html>\n<html lang=\"" + PageFrame.escapeAttribute(lang) + "\">\n<head>\n<meta charset=\"utf-8\">\n" +
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" + Generator.meta() +
            "<title>" + PageFrame.escapeText(page.title.length > 0 ? page.title : model.title) + "</title>\n" +
            "<link rel=\"stylesheet\" href=\"../assets/webhelp.css\">\n";
        if (hasCustomCss) {
            html += "<link rel=\"stylesheet\" href=\"../assets/custom.css\">\n";
        }
        return html + "</head>\n<body class=\"page\">\n<main>\n" + body + "\n</main>\n<script>" + script + "</script>\n<script src=\"../assets/find.js\"></script>\n</body>\n</html>\n";
    }

    static single(model: PageModel, hasCustomCss: boolean, sections: string[]): string {
        let html: string = "<!DOCTYPE html>\n<html lang=\"" + PageFrame.escapeAttribute(model.lang) + "\">\n<head>\n<meta charset=\"utf-8\">\n" +
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" + Generator.meta() +
            "<title>" + PageFrame.escapeText(model.title) + "</title>\n" +
            "<link rel=\"stylesheet\" href=\"assets/webhelp.css\">\n";
        if (hasCustomCss) {
            html += "<link rel=\"stylesheet\" href=\"assets/custom.css\">\n";
        }
        return html + "</head>\n<body class=\"page single\">\n<main>\n" + sections.join("\n") + "\n</main>\n</body>\n</html>\n";
    }

    static singleToc(model: PageModel, uiLang: string): string {
        if (model.toc.length === 0) {
            return "";
        }
        const pagesByFile: Map<string, Page> = new Map<string, Page>();
        for (const page of model.pages) {
            pagesByFile.set(page.fileName, page);
        }
        return "<nav class=\"single-toc\"><h1>" + PageFrame.escapeText(Messages.get(uiLang, "contents")) + "</h1>" +
            PageFrame.tocList(model.toc, pagesByFile) + "</nav>";
    }

    private static tocList(nodes: TocNode[], pagesByFile: Map<string, Page>): string {
        let html: string = "<ul>";
        for (const node of nodes) {
            html += "<li><a href=\"" + PageFrame.escapeAttribute(PageFrame.tocTarget(node.href, pagesByFile)) + "\">" + PageFrame.escapeText(node.title) + "</a>" +
                (node.children.length > 0 ? PageFrame.tocList(node.children, pagesByFile) : "") + "</li>";
        }
        return html + "</ul>";
    }

    private static tocTarget(href: string, pagesByFile: Map<string, Page>): string {
        const hash: number = href.indexOf("#");
        if (hash >= 0) {
            return href.substring(hash);
        }
        let name: string = href.replace(/^topics\//, "");
        try {
            name = decodeURIComponent(name);
        } catch {
            name = href.replace(/^topics\//, "");
        }
        const page: Page | undefined = pagesByFile.get(name);
        return page === undefined ? "#" : "#" + PageFrame.pageId(page);
    }

    private static jsString(value: string): string {
        return JSON.stringify(value).replace(/</g, "\\u003c");
    }
}
