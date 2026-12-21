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

import { fileURLToPath } from "node:url";
import { CData, Constants, DOMBuilder, SAXParser, TextNode, XMLElement, XMLNode } from "typesxml";
import { Generator } from "./Generator.js";
import { Messages } from "./Messages.js";
import { GeneratedLists, IndexEntry, IndexSeeRef, ListItem, Page, PageModel, TocNode } from "./PageModel.js";

interface RenderContext {
    page: Page;
    depth: number;
    inTopic: boolean;
    cols: string[];
    head: boolean;
    parent: XMLElement | undefined;
}

export class Html5Writer {

    private static readonly SIMPLE: Map<string, string[]> = new Map<string, string[]>([
        ["topic/p", ["p"]],
        ["topic/ul", ["ul"]],
        ["topic/ol", ["ol"]],
        ["topic/li", ["li"]],
        ["topic/sl", ["ul", "simple-list"]],
        ["topic/sli", ["li"]],
        ["topic/dl", ["dl"]],
        ["topic/dt", ["dt"]],
        ["topic/dd", ["dd"]],
        ["topic/dlentry", ["div", "dlentry"]],
        ["topic/b", ["b"]],
        ["topic/i", ["i"]],
        ["topic/u", ["u"]],
        ["topic/tt", ["code"]],
        ["topic/sup", ["sup"]],
        ["topic/sub", ["sub"]],
        ["topic/ph", ["span"]],
        ["topic/keyword", ["span"]],
        ["topic/term", ["dfn"]],
        ["topic/q", ["q"]],
        ["topic/lq", ["blockquote"]],
        ["topic/cite", ["cite"]],
        ["topic/tm", ["span"]],
        ["topic/fn", ["span"]],
        ["topic/pre", ["pre"]],
        ["topic/lines", ["pre"]],
        ["topic/div", ["div"]],
        ["topic/bodydiv", ["div"]],
        ["topic/sectiondiv", ["div"]],
        ["topic/body", ["div", "body"]],
        ["topic/abstract", ["div"]],
        ["topic/shortdesc", ["p", "shortdesc"]],
        ["topic/section", ["section"]],
        ["topic/example", ["section", "example"]],
        ["topic/desc", ["p", "desc"]],
        ["hi-d/b", ["b"]],
        ["hi-d/i", ["i"]],
        ["hi-d/u", ["u"]],
        ["hi-d/tt", ["code"]],
        ["hi-d/sup", ["sup"]],
        ["hi-d/sub", ["sub"]],
        ["hi-d/line-through", ["s"]],
        ["pr-d/codeph", ["code"]],
        ["pr-d/var", ["var"]],
        ["pr-d/kwd", ["code"]],
        ["pr-d/oper", ["code"]],
        ["pr-d/delim", ["code"]],
        ["pr-d/sep", ["code"]],
        ["pr-d/apiname", ["code"]],
        ["sw-d/filepath", ["code"]],
        ["sw-d/cmdname", ["code"]],
        ["sw-d/varname", ["var"]],
        ["sw-d/parmname", ["var"]],
        ["sw-d/option", ["code"]],
        ["sw-d/msgph", ["samp"]],
        ["sw-d/systemoutput", ["samp"]],
        ["sw-d/userinput", ["kbd"]],
        ["sw-d/msgblock", ["pre"]],
        ["ui-d/uicontrol", ["b"]],
        ["ui-d/wintitle", ["b"]],
        ["ui-d/menucascade", ["span"]],
        ["ui-d/shortcut", ["kbd"]],
        ["ui-d/screen", ["pre"]],
        ["task/steps", ["ol", "steps"]],
        ["task/steps-unordered", ["ul", "steps"]],
        ["task/step", ["li"]],
        ["task/substeps", ["ol", "substeps"]],
        ["task/substep", ["li"]],
        ["task/cmd", ["span"]],
        ["task/info", ["div"]],
        ["task/stepresult", ["div"]],
        ["task/stepxmp", ["div"]],
        ["task/choices", ["ul"]],
        ["task/choice", ["li"]],
        ["task/context", ["div"]],
        ["task/prereq", ["div"]],
        ["task/postreq", ["div"]],
        ["task/result", ["div"]],
        ["task/tasktroubleshooting", ["div"]],
        ["reference/refsyn", ["section"]]
    ]);

    private static readonly HIDDEN: Set<string> = new Set<string>([
        "topic/prolog", "topic/titlealts", "topic/indexterm", "topic/index-base", "topic/draft-comment",
        "topic/required-cleanup", "topic/data", "topic/data-about", "topic/metadata", "topic/unknown",
        "topic/no-topic-nesting", "topic/resourceid", "topic/othermeta", "topic/searchtitle", "topic/navtitle",
        "topic/colspec", "topic/alt"
    ]);

    private static readonly SPECIAL: Set<string> = new Set<string>([
        "topic/topic", "topic/title", "topic/note", "topic/xref", "topic/related-links", "topic/link",
        "topic/image", "topic/fig", "topic/table", "topic/tgroup", "topic/thead", "topic/tbody", "topic/row",
        "topic/entry", "topic/simpletable", "topic/sthead", "topic/strow", "topic/stentry", "pr-d/codeblock",
        "topic/foreign", "topic/object", "mathml-d/mathmlref"
    ]);

    private static readonly VOID: Set<string> = new Set<string>(["br", "hr", "img", "col", "input", "meta", "link", "wbr"]);

    private model: PageModel;
    private uiLang: string;
    private shellName: string;
    private hasCustomCss: boolean;
    private single: boolean;
    private imagemaps: number = 0;
    private pagesByFile: Map<string, Page> = new Map<string, Page>();

    constructor(model: PageModel, uiLang: string, shellName: string, hasCustomCss: boolean, single: boolean = false) {
        this.model = model;
        this.uiLang = uiLang;
        this.shellName = shellName;
        this.hasCustomCss = hasCustomCss;
        this.single = single;
        for (const page of model.pages) {
            this.pagesByFile.set(page.fileName, page);
        }
    }

    writeSingle(): string {
        const sections: string[] = [];
        let homeIndex: number = -1;
        for (const page of this.model.pages) {
            if (page.isEmpty() && page !== this.model.home) {
                continue;
            }
            const context: RenderContext = { page: page, depth: 1, inTopic: false, cols: [], head: false, parent: undefined };
            sections.push("<section class=\"chunk\" id=\"" + Html5Writer.escapeAttribute(Html5Writer.pageId(page)) + "\">\n" +
                this.children(page.root, context) + "\n</section>");
            if (page === this.model.home) {
                homeIndex = sections.length - 1;
            }
        }
        const toc: string = this.singleToc();
        sections.splice(homeIndex + 1, 0, toc);
        let html: string = "<!DOCTYPE html>\n<html lang=\"" + Html5Writer.escapeAttribute(this.model.lang) + "\">\n<head>\n<meta charset=\"utf-8\">\n" +
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" + Generator.meta() +
            "<title>" + Html5Writer.escapeText(this.model.title) + "</title>\n" +
            "<link rel=\"stylesheet\" href=\"assets/webhelp.css\">\n";
        if (this.hasCustomCss) {
            html += "<link rel=\"stylesheet\" href=\"assets/custom.css\">\n";
        }
        return html + "</head>\n<body class=\"page single\">\n<main>\n" + sections.join("\n") + "\n</main>\n</body>\n</html>\n";
    }

    private singleToc(): string {
        if (this.model.toc.length === 0) {
            return "";
        }
        return "<nav class=\"single-toc\"><h1>" + Html5Writer.escapeText(Messages.get(this.uiLang, "contents")) + "</h1>" +
            this.tocList(this.model.toc) + "</nav>";
    }

    private tocList(nodes: TocNode[]): string {
        let html: string = "<ul>";
        for (const node of nodes) {
            html += "<li><a href=\"" + Html5Writer.escapeAttribute(this.tocTarget(node.href)) + "\">" + Html5Writer.escapeText(node.title) + "</a>" +
                (node.children.length > 0 ? this.tocList(node.children) : "") + "</li>";
        }
        return html + "</ul>";
    }

    private tocTarget(href: string): string {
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
        const page: Page | undefined = this.pagesByFile.get(name);
        return page === undefined ? "#" : "#" + Html5Writer.pageId(page);
    }

    private static pageId(page: Page): string {
        return "page-" + page.fileName.replace(/\.html$/, "").replace(/[^A-Za-z0-9_-]/g, "_");
    }

    write(page: Page): string {
        const context: RenderContext = { page: page, depth: 1, inTopic: false, cols: [], head: false, parent: undefined };
        const body: string = this.children(page.root, context);
        const lang: string = page.lang.length > 0 ? page.lang : this.model.lang;
        const location: string = "topics/" + encodeURIComponent(page.fileName);
        const script: string = "(function(){var p=" + Html5Writer.jsString(location) + ";" +
            "if(window.parent!==window){window.parent.postMessage({webhelpPage:p},\"*\");}" +
            "else{location.replace(" + Html5Writer.jsString("../" + encodeURIComponent(this.shellName) + "#") + "+p);}})();";
        let html: string = "<!DOCTYPE html>\n<html lang=\"" + Html5Writer.escapeAttribute(lang) + "\">\n<head>\n<meta charset=\"utf-8\">\n" +
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" + Generator.meta() +
            "<title>" + Html5Writer.escapeText(page.title.length > 0 ? page.title : this.model.title) + "</title>\n" +
            "<link rel=\"stylesheet\" href=\"../assets/webhelp.css\">\n";
        if (this.hasCustomCss) {
            html += "<link rel=\"stylesheet\" href=\"../assets/custom.css\">\n";
        }
        html += "</head>\n<body class=\"page\">\n<main>\n" + body + "\n</main>\n<script>" + script + "</script>\n</body>\n</html>\n";
        return html;
    }

    private static jsString(value: string): string {
        return JSON.stringify(value).replace(/</g, "\\u003c");
    }

    private static escapeText(text: string): string {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    private static escapeAttribute(text: string): string {
        return Html5Writer.escapeText(text).replace(/"/g, "&quot;");
    }

    private static tokens(element: XMLElement): string[] {
        const value: string | undefined = element.getAttribute("class")?.getValue();
        if (value === undefined) {
            return [];
        }
        return value.trim().split(/\s+/).filter((token: string): boolean => token.includes("/"));
    }

    private static keyOf(tokens: string[]): string {
        for (let index: number = tokens.length - 1; index >= 0; index--) {
            const token: string = tokens[index];
            if (Html5Writer.SIMPLE.has(token) || Html5Writer.SPECIAL.has(token) || Html5Writer.HIDDEN.has(token)) {
                return token;
            }
        }
        return "";
    }

    private children(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        const inner: RenderContext = { ...context, parent: element };
        for (const node of element.getContent()) {
            html += this.node(node, inner);
        }
        return html;
    }

    private node(node: XMLNode, context: RenderContext): string {
        const type: number = node.getNodeType();
        if (type === Constants.ELEMENT_NODE) {
            return this.element(node as XMLElement, context);
        }
        if (type === Constants.TEXT_NODE) {
            return Html5Writer.escapeText((node as TextNode).getValue());
        }
        if (type === Constants.CDATA_SECTION_NODE) {
            return Html5Writer.escapeText((node as CData).getValue());
        }
        return "";
    }

    private element(element: XMLElement, context: RenderContext): string {
        const tokens: string[] = Html5Writer.tokens(element);
        if (tokens.length === 0) {
            return this.plain(element, context);
        }
        if (tokens.includes("topic/indexterm")) {
            const anchor: string | undefined = element.getAttribute("id")?.getValue();
            return anchor !== undefined && anchor.length > 0 ? "<span id=\"" + Html5Writer.escapeAttribute(anchor) + "\"></span>" : "";
        }
        if (tokens.some((token: string): boolean => Html5Writer.HIDDEN.has(token))) {
            return "";
        }
        const key: string = Html5Writer.keyOf(tokens);
        switch (key) {
            case "topic/topic":
                return this.topic(element, tokens, context);
            case "topic/title":
                return this.title(element, tokens, context);
            case "topic/note":
                return this.note(element, tokens, context);
            case "topic/xref":
                return this.xref(element, tokens, context);
            case "mathml-d/mathmlref":
                return this.mathmlRef(element, tokens, context);
            case "topic/related-links":
                return this.relatedLinks(element, context);
            case "topic/link":
                return "";
            case "topic/image":
                return this.image(element, tokens, context);
            case "topic/fig":
                return this.figure(element, tokens, context);
            case "topic/table":
                return this.table(element, tokens, context);
            case "topic/tgroup":
                return this.tableGroup(element, context);
            case "topic/thead":
            case "topic/sthead":
                return "<thead>" + this.children(element, { ...context, head: true }) + "</thead>";
            case "topic/tbody":
                return "<tbody>" + this.children(element, { ...context, head: false }) + "</tbody>";
            case "topic/row":
            case "topic/strow":
                return "<tr>" + this.children(element, context) + "</tr>";
            case "topic/entry":
                return this.entry(element, context);
            case "topic/simpletable":
                return "<table" + this.attributes(element, tokens, "table", "simpletable") + ">" + this.children(element, context) + "</table>";
            case "topic/stentry":
                return (context.head ? "<th scope=\"col\">" : "<td>") + this.children(element, context) + (context.head ? "</th>" : "</td>");
            case "pr-d/codeblock":
                return "<pre" + this.attributes(element, tokens, "pre", "codeblock") + "><code>" + this.children(element, context) + "</code></pre>";
            case "topic/foreign":
            case "topic/object":
                return this.children(element, context);
            default:
                break;
        }
        const simple: string[] | undefined = Html5Writer.SIMPLE.get(key);
        if (simple !== undefined) {
            return this.wrap(element, tokens, simple[0], simple[1] ?? "", context);
        }
        return this.wrap(element, tokens, "div", "", context);
    }

    private wrap(element: XMLElement, tokens: string[], tag: string, extra: string, context: RenderContext): string {
        return "<" + tag + this.attributes(element, tokens, tag, extra) + ">" + this.children(element, context) + "</" + tag + ">";
    }

    private attributes(element: XMLElement, tokens: string[], tag: string, extra: string): string {
        let result: string = "";
        const id: string | undefined = element.getAttribute("id")?.getValue();
        if (id !== undefined && id.length > 0) {
            result += " id=\"" + Html5Writer.escapeAttribute(id) + "\"";
        }
        const names: Set<string> = new Set<string>();
        for (const token of tokens) {
            names.add(token.substring(token.indexOf("/") + 1));
        }
        if (extra.length > 0) {
            names.add(extra);
        }
        const outputClass: string | undefined = element.getAttribute("outputclass")?.getValue();
        if (outputClass !== undefined) {
            for (const name of outputClass.split(/\s+/)) {
                if (name.length > 0) {
                    names.add(name);
                }
            }
        }
        names.delete(tag);
        if (extra.length > 0 && extra === tag) {
            names.add(extra);
        }
        if (names.size > 0) {
            result += " class=\"" + Html5Writer.escapeAttribute([...names].join(" ")) + "\"";
        }
        const lang: string | undefined = element.getAttribute("xml:lang")?.getValue();
        if (lang !== undefined && lang.length > 0) {
            result += " lang=\"" + Html5Writer.escapeAttribute(lang) + "\"";
        }
        const dir: string | undefined = element.getAttribute("dir")?.getValue();
        if (dir !== undefined && (dir === "ltr" || dir === "rtl")) {
            result += " dir=\"" + dir + "\"";
        }
        return result;
    }

    private plain(element: XMLElement, context: RenderContext): string {
        const name: string = element.getName();
        if (name.startsWith("ditac:")) {
            return this.generated(element, name.substring(6), context);
        }
        const local: string = name.includes(":") ? name.substring(name.indexOf(":") + 1) : name;
        let attributes: string = "";
        for (const attribute of element.getAttributes()) {
            const attributeName: string = attribute.getName();
            if (attributeName === "xmlns" || attributeName.startsWith("xmlns:")) {
                continue;
            }
            attributes += " " + attributeName + "=\"" + Html5Writer.escapeAttribute(attribute.getValue()) + "\"";
        }
        if (element.getContent().length === 0 && Html5Writer.VOID.has(local)) {
            return "<" + local + attributes + ">";
        }
        return "<" + local + attributes + ">" + this.children(element, context) + "</" + local + ">";
    }

    private mathmlRef(element: XMLElement, tokens: string[], context: RenderContext): string {
        const href: string | undefined = element.getAttribute("href")?.getValue();
        if (href !== undefined) {
            try {
                const path: string = href.startsWith("file:") ? fileURLToPath(href) : href;
                const handler: DOMBuilder = new DOMBuilder();
                const parser: SAXParser = new SAXParser();
                parser.setContentHandler(handler);
                parser.parseFile(path);
                const root: XMLElement | undefined = handler.getDocument()?.getRoot();
                if (root !== undefined) {
                    return this.plain(root, context);
                }
            } catch {
                return this.xref(element, tokens, context);
            }
        }
        return this.xref(element, tokens, context);
    }

    private generated(element: XMLElement, local: string, context: RenderContext): string {
        switch (local) {
            case "chunk":
                return this.children(element, context);
            case "titlePage":
                return this.titlePage(context);
            case "figureList":
                return this.itemList("figurelist", this.model.lists.figures, context);
            case "tableList":
                return this.itemList("tablelist", this.model.lists.tables, context);
            case "exampleList":
                return this.itemList("examplelist", this.model.lists.examples, context);
            case "equationList":
                return this.itemList("equationlist", this.model.lists.equations, context);
            case "indexList":
                return this.indexList(context);
            case "anchor": {
                const id: string | undefined = element.getAttribute("id")?.getValue();
                return id !== undefined && id.length > 0 ? "<span id=\"" + Html5Writer.escapeAttribute(id) + "\"></span>" : "";
            }
            default:
                if (local === "toc" || local.endsWith("TOC")) {
                    return "";
                }
                return "<div class=\"ditac-" + Html5Writer.escapeAttribute(local) + "\">" + this.children(element, context) + "</div>";
        }
    }

    private titlePage(context: RenderContext): string {
        const titlePage: XMLElement | undefined = this.model.titlePage;
        if (titlePage === undefined) {
            return "";
        }
        let html: string = "";
        for (const child of titlePage.getChildren()) {
            const tokens: string[] = Html5Writer.tokens(child);
            if (tokens.includes("topic/title")) {
                html += this.title(child, tokens, context);
            } else if (tokens.includes("map/topicmeta")) {
                for (const meta of child.getChildren()) {
                    const metaTokens: string[] = Html5Writer.tokens(meta);
                    if (metaTokens.includes("topic/author") || metaTokens.includes("topic/publisher")) {
                        html += "<p class=\"" + (metaTokens.includes("topic/author") ? "author" : "publisher") + "\">" +
                            Html5Writer.escapeText(Page.textOf(meta)) + "</p>";
                    }
                }
            }
        }
        return html.length === 0 ? "" : "<header class=\"title-page\">" + html + "</header>";
    }

    private bookTitle(element: XMLElement, context: RenderContext): string {
        let heading: string = "";
        let extra: string = "";
        for (const child of element.getChildren()) {
            const tokens: string[] = Html5Writer.tokens(child);
            if (tokens.includes("bookmap/mainbooktitle")) {
                heading += this.children(child, context);
            } else {
                const content: string = this.children(child, context);
                if (content.trim().length > 0) {
                    extra += "<p class=\"subtitle\">" + content + "</p>";
                }
            }
        }
        if (heading.length === 0) {
            heading = this.children(element, context);
            extra = "";
        }
        return "<h1 class=\"booktitle\">" + heading + "</h1>" + extra;
    }

    private fileLink(file: string, target: string): string {
        let name: string = file;
        try {
            name = decodeURIComponent(file);
        } catch {
            name = file;
        }
        const page: Page | undefined = this.model.byChunk.get(name.replace(/\.ditac$/, ""));
        if (page === undefined) {
            return target;
        }
        if (this.single) {
            return target.length > 0 ? target : "#" + Html5Writer.pageId(page);
        }
        return encodeURIComponent(page.fileName) + target;
    }

    private itemList(kind: string, items: ListItem[], context: RenderContext): string {
        if (items.length === 0) {
            return "";
        }
        let html: string = "<section class=\"generated-list " + kind + "\"><h1>" + Html5Writer.escapeText(Messages.get(this.uiLang, kind)) + "</h1><ul>";
        for (const item of items) {
            const label: string = (item.number.length > 0 ? Html5Writer.escapeText(item.number) + " " : "") + Html5Writer.escapeText(item.title);
            html += "<li><a href=\"" + Html5Writer.escapeAttribute(this.fileLink(item.file, item.target)) + "\">" + label + "</a>" +
                (item.description === undefined ? "" : " <span class=\"desc\">" + this.children(item.description, context) + "</span>") + "</li>";
        }
        return html + "</ul></section>";
    }

    private indexList(context: RenderContext): string {
        const lists: GeneratedLists = this.model.lists;
        if (!lists.hasIndex()) {
            return "";
        }
        let html: string = "<section class=\"index\"><h1>" + Html5Writer.escapeText(Messages.get(this.uiLang, "indexlist")) + "</h1>";
        for (const group of lists.index) {
            const title: string = group.title === "symbols" ? Messages.get(this.uiLang, "symbols") : group.title;
            html += "<section class=\"index-group\"><h2>" + Html5Writer.escapeText(title) + "</h2>" + this.indexEntries(group.entries, context) + "</section>";
        }
        return html + "</section>";
    }

    private indexEntries(entries: IndexEntry[], context: RenderContext): string {
        let html: string = "<ul>";
        for (const entry of entries) {
            html += "<li id=\"" + Html5Writer.escapeAttribute(entry.id) + "\"><span class=\"index-term\">" + Html5Writer.escapeText(entry.term) + "</span>";
            let number: number = 0;
            const links: string[] = [];
            for (const anchor of entry.anchors) {
                number++;
                let link: string = "<a href=\"" + Html5Writer.escapeAttribute(this.fileLink(anchor.file, anchor.target)) + "\">" + number + "</a>";
                if (anchor.file2 !== undefined && anchor.target2 !== undefined) {
                    number++;
                    link += "&ndash;<a href=\"" + Html5Writer.escapeAttribute(this.fileLink(anchor.file2, anchor.target2)) + "\">" + number + "</a>";
                }
                links.push(link);
            }
            if (links.length > 0) {
                html += " " + links.join(", ");
            }
            html += this.indexReferences("see", entry.see) + this.indexReferences("seealso", entry.seeAlso);
            if (entry.children.length > 0) {
                html += this.indexEntries(entry.children, context);
            }
            html += "</li>";
        }
        return html + "</ul>";
    }

    private indexReferences(kind: string, references: IndexSeeRef[]): string {
        let html: string = "";
        for (const reference of references) {
            const text: string = Html5Writer.escapeText(reference.term.split("\n").join(", "));
            html += " <em class=\"index-" + kind + "\">" + Html5Writer.escapeText(Messages.get(this.uiLang, kind)) + "</em> " +
                (reference.ref === undefined ? text : "<a href=\"#" + Html5Writer.escapeAttribute(reference.ref) + "\">" + text + "</a>");
        }
        return html;
    }

    private topic(element: XMLElement, tokens: string[], context: RenderContext): string {
        const own: number = context.inTopic ? context.depth + 1 : context.depth;
        const inner: RenderContext = { ...context, depth: own, inTopic: true };
        const html: string = this.wrap(element, tokens, "article", "", inner);
        if (!this.isGlossaryList(element)) {
            return html;
        }
        return html.substring(0, html.length - "</article>".length) + this.glossary(inner) + "</article>";
    }

    private isGlossaryList(topic: XMLElement): boolean {
        for (const child of topic.getChildren()) {
            if (Html5Writer.tokens(child).includes("topic/title")) {
                return Page.textOf(child) === "__AUTO__glossarylist__";
            }
        }
        return false;
    }

    private glossary(context: RenderContext): string {
        if (this.model.glossary.length === 0) {
            return "";
        }
        let html: string = "<dl class=\"glossary\">";
        for (const page of this.model.glossary) {
            const definition: XMLElement | undefined = page.topics[0].getChildren()
                .find((child: XMLElement): boolean => Html5Writer.tokens(child).includes("glossentry/glossdef"));
            const glossaryHref: string = this.single ? "#" + Html5Writer.pageId(page) : encodeURIComponent(page.fileName);
            html += "<dt><a href=\"" + Html5Writer.escapeAttribute(glossaryHref) + "\">" + Html5Writer.escapeText(page.title) + "</a></dt>" +
                "<dd>" + (definition === undefined ? "" : this.children(definition, context)) + "</dd>";
        }
        return html + "</dl>";
    }

    private titleContent(element: XMLElement, context: RenderContext): string {
        const match: RegExpExecArray | null = /^__AUTO__(.+)__$/.exec(Page.textOf(element));
        if (match === null) {
            return this.children(element, context);
        }
        return Html5Writer.escapeText(Messages.get(this.uiLang, match[1] === "glossarylist" ? "glossary" : match[1]));
    }

    private title(element: XMLElement, tokens: string[], context: RenderContext): string {
        if (tokens.includes("bookmap/booktitle")) {
            return this.bookTitle(element, context);
        }
        const parent: XMLElement | undefined = context.parent;
        const parentKey: string = parent === undefined ? "" : Html5Writer.keyOf(Html5Writer.tokens(parent));
        const content: string = this.titleContent(element, context);
        const extra: string = "";
        if (parent === undefined || parentKey === "topic/topic" || Html5Writer.tokens(parent).length === 0) {
            const level: number = Math.min(context.depth, 6);
            return "<h" + level + Html5Writer.titleClasses(element, tokens, extra) + ">" + content + "</h" + level + ">";
        }
        if (parentKey === "topic/section" || parentKey === "topic/example") {
            const level: number = Math.min(context.depth + 1, 6);
            return "<h" + level + Html5Writer.titleClasses(element, tokens, extra) + ">" + content + "</h" + level + ">";
        }
        return "<p" + Html5Writer.titleClasses(element, tokens, "title") + ">" + content + "</p>";
    }

    private static titleClasses(element: XMLElement, tokens: string[], extra: string): string {
        const names: Set<string> = new Set<string>();
        for (const token of tokens) {
            names.add(token.substring(token.indexOf("/") + 1));
        }
        if (extra.length > 0) {
            names.add(extra);
        }
        return " class=\"" + Html5Writer.escapeAttribute([...names].join(" ")) + "\"";
    }

    private note(element: XMLElement, tokens: string[], context: RenderContext): string {
        const type: string = element.getAttribute("type")?.getValue() ?? "note";
        let label: string = Messages.get(this.uiLang, type === "other" ? "other" : type);
        if (type === "other") {
            label = element.getAttribute("othertype")?.getValue() ?? label;
        }
        return "<aside" + this.attributes(element, tokens, "aside", "note note-" + type) + " role=\"note\">" +
            "<span class=\"note-label\">" + Html5Writer.escapeText(label) + "</span>" +
            "<div class=\"note-body\">" + this.children(element, context) + "</div></aside>";
    }

    private xref(element: XMLElement, tokens: string[], context: RenderContext): string {
        const href: string | undefined = element.getAttribute("href")?.getValue();
        const content: string = this.children(element, context);
        if (href === undefined || href.length === 0) {
            return "<span" + this.attributes(element, tokens, "span", "xref") + ">" + content + "</span>";
        }
        const target: string = this.rewrite(href, context);
        const external: boolean = Html5Writer.isExternal(href);
        return "<a" + this.attributes(element, tokens, "a", "") + " href=\"" + Html5Writer.escapeAttribute(target) + "\"" +
            (external ? " target=\"_blank\" rel=\"noopener\"" : "") + ">" +
            (content.trim().length > 0 ? content : Html5Writer.escapeText(href)) + "</a>";
    }

    private static isExternal(href: string): boolean {
        return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href) || href.startsWith("//");
    }

    private rewrite(href: string, context: RenderContext): string {
        if (href.startsWith("#") || Html5Writer.isExternal(href)) {
            return href;
        }
        const hash: number = href.indexOf("#");
        const path: string = hash < 0 ? href : href.substring(0, hash);
        const fragment: string = hash < 0 ? "" : href.substring(hash);
        if (path.length === 0) {
            return fragment;
        }
        let decoded: string = path;
        try {
            decoded = decodeURIComponent(path);
        } catch {
            decoded = path;
        }
        if (decoded.endsWith(".ditac")) {
            const target: Page | undefined = this.model.byChunk.get(decoded.replace(/\.ditac$/, ""));
            if (target !== undefined) {
                if (this.single) {
                    return fragment.length > 0 ? fragment : "#" + Html5Writer.pageId(target);
                }
                return target === context.page ? fragment : encodeURIComponent(target.fileName) + fragment;
            }
            return fragment;
        }
        return (this.single ? "" : "../") + path + fragment;
    }

    private relatedLinks(element: XMLElement, context: RenderContext): string {
        const links: XMLElement[] = [];
        Html5Writer.collectLinks(element, links);
        if (links.length === 0) {
            return "";
        }
        const seen: Set<string> = new Set<string>();
        let items: string = "";
        for (const link of links) {
            const href: string | undefined = link.getAttribute("href")?.getValue();
            if (href === undefined || seen.has(href)) {
                continue;
            }
            seen.add(href);
            let text: string = "";
            for (const child of link.getChildren()) {
                if (child.getName() === "linktext" || Html5Writer.tokens(child).includes("topic/linktext")) {
                    text = this.children(child, context);
                }
            }
            const external: boolean = Html5Writer.isExternal(href);
            items += "<li><a href=\"" + Html5Writer.escapeAttribute(this.rewrite(href, context)) + "\"" +
                (external ? " target=\"_blank\" rel=\"noopener\"" : "") + ">" +
                (text.trim().length > 0 ? text : Html5Writer.escapeText(href)) + "</a></li>";
        }
        if (items.length === 0) {
            return "";
        }
        return "<nav class=\"related-links\"><p class=\"related-title\">" + Html5Writer.escapeText(Messages.get(this.uiLang, "related")) +
            "</p><ul>" + items + "</ul></nav>";
    }

    private static collectLinks(element: XMLElement, links: XMLElement[]): void {
        for (const child of element.getChildren()) {
            if (Html5Writer.tokens(child).includes("topic/link")) {
                links.push(child);
            } else {
                Html5Writer.collectLinks(child, links);
            }
        }
    }

    private image(element: XMLElement, tokens: string[], context: RenderContext): string {
        const href: string | undefined = element.getAttribute("href")?.getValue();
        if (href === undefined) {
            return "";
        }
        let alt: string = element.getAttribute("alt")?.getValue() ?? "";
        for (const child of element.getChildren()) {
            if (Html5Writer.tokens(child).includes("topic/alt")) {
                alt = Page.textOf(child);
            }
        }
        const classes: string[] = [];
        if (element.getAttribute("placement")?.getValue() === "break") {
            classes.push("break");
        }
        const align: string | undefined = element.getAttribute("align")?.getValue();
        if (align !== undefined && /^[a-z]+$/.test(align)) {
            classes.push("align-" + align);
        }
        let size: string = "";
        for (const name of ["width", "height"]) {
            const value: string | undefined = element.getAttribute(name)?.getValue();
            if (value !== undefined && /^\d+(\.\d+)?$/.test(value)) {
                size += " " + name + "=\"" + value + "\"";
            }
        }
        const scale: string | undefined = element.getAttribute("scale")?.getValue();
        if (size.length === 0 && scale !== undefined && /^\d+(\.\d+)?$/.test(scale) && Number(scale) > 0) {
            size = " style=\"zoom:" + Number(scale) / 100 + "\"";
        }
        return "<img src=\"" + Html5Writer.escapeAttribute(this.rewrite(href, context)) + "\" alt=\"" + Html5Writer.escapeAttribute(alt) + "\"" +
            size + (classes.length > 0 ? " class=\"" + classes.join(" ") + "\"" : "") + ">";
    }

    private area(element: XMLElement, context: RenderContext): string {
        let shape: string = "";
        let coords: string = "";
        let href: string | undefined;
        let alt: string = "";
        for (const child of element.getChildren()) {
            const childTokens: string[] = Html5Writer.tokens(child);
            if (childTokens.includes("ut-d/shape")) {
                shape = Page.textOf(child);
            } else if (childTokens.includes("ut-d/coords")) {
                coords = Page.textOf(child).replace(/\s+/g, "");
            } else if (childTokens.includes("topic/xref")) {
                href = child.getAttribute("href")?.getValue();
                alt = Page.textOf(child);
            }
        }
        if (!/^(rect|circle|poly|default)$/.test(shape) || !/^[0-9.,]*$/.test(coords)) {
            return "";
        }
        const link: string = href === undefined ? " nohref" : " href=\"" + Html5Writer.escapeAttribute(this.rewrite(href, context)) + "\"" +
            (Html5Writer.isExternal(href) ? " target=\"_blank\" rel=\"noopener\"" : "");
        return "<area shape=\"" + shape + "\" coords=\"" + coords + "\" alt=\"" + Html5Writer.escapeAttribute(alt) + "\"" + link + ">";
    }

    private figure(element: XMLElement, tokens: string[], context: RenderContext): string {
        const mapName: string | undefined = tokens.includes("ut-d/imagemap") ? "imagemap-" + (element.getAttribute("id")?.getValue() ?? String(this.imagemaps++)) : undefined;
        const areas: string[] = [];
        let caption: string = "";
        let body: string = "";
        for (const child of element.getChildren()) {
            const childTokens: string[] = Html5Writer.tokens(child);
            if (mapName !== undefined && childTokens.includes("ut-d/area")) {
                areas.push(this.area(child, context));
            } else if (mapName !== undefined && childTokens.includes("topic/image")) {
                body += this.image(child, childTokens, context).replace("<img ", "<img usemap=\"#" + Html5Writer.escapeAttribute(mapName) + "\" ");
            } else if (childTokens.includes("topic/title")) {
                caption = this.children(child, context);
            } else {
                body += this.element(child, { ...context, parent: element });
            }
        }
        if (mapName !== undefined) {
            body += "<map name=\"" + Html5Writer.escapeAttribute(mapName) + "\">" + areas.join("") + "</map>";
        }
        const centered: boolean = /<math[^>]*display="block"/.test(body) || /<img [^>]*class="[^"]*(align-center|break)/.test(body);
        return "<figure" + this.attributes(element, tokens, "figure", centered ? "centered" : "") + ">" + body +
            (caption.length > 0 ? "<figcaption>" + caption + "</figcaption>" : "") + "</figure>";
    }

    private table(element: XMLElement, tokens: string[], context: RenderContext): string {
        let caption: string = "";
        let body: string = "";
        for (const child of element.getChildren()) {
            if (Html5Writer.tokens(child).includes("topic/title")) {
                caption = this.children(child, context);
            } else if (Html5Writer.tokens(child).includes("topic/desc")) {
                continue;
            } else {
                body += this.element(child, { ...context, parent: element });
            }
        }
        return "<table" + this.attributes(element, tokens, "table", "") + ">" +
            (caption.length > 0 ? "<caption>" + caption + "</caption>" : "") + body + "</table>";
    }

    private tableGroup(element: XMLElement, context: RenderContext): string {
        const cols: string[] = [];
        for (const child of element.getChildren()) {
            if (Html5Writer.tokens(child).includes("topic/colspec")) {
                cols.push(child.getAttribute("colname")?.getValue() ?? "col" + (cols.length + 1));
            }
        }
        return this.children(element, { ...context, cols: cols });
    }

    private entry(element: XMLElement, context: RenderContext): string {
        const tag: string = context.head ? "th" : "td";
        let attributes: string = context.head ? " scope=\"col\"" : "";
        const start: string | undefined = element.getAttribute("namest")?.getValue();
        const end: string | undefined = element.getAttribute("nameend")?.getValue();
        if (start !== undefined && end !== undefined) {
            const span: number = context.cols.indexOf(end) - context.cols.indexOf(start) + 1;
            if (context.cols.indexOf(start) >= 0 && context.cols.indexOf(end) >= 0 && span > 1) {
                attributes += " colspan=\"" + span + "\"";
            }
        }
        const more: string | undefined = element.getAttribute("morerows")?.getValue();
        if (more !== undefined && /^\d+$/.test(more) && Number(more) > 0) {
            attributes += " rowspan=\"" + (Number(more) + 1) + "\"";
        }
        const align: string | undefined = element.getAttribute("align")?.getValue();
        if (align !== undefined && /^(left|right|center|justify)$/.test(align)) {
            attributes += " class=\"align-" + align + "\"";
        }
        return "<" + tag + attributes + ">" + this.children(element, context) + "</" + tag + ">";
    }
}

