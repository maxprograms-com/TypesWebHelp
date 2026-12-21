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
import { basename, resolve } from "node:path";
import { CData, Constants, TextNode, XMLElement, XMLNode } from "typesxml";
import { DocBookDocument, DocBookTarget } from "./DocBookDocument.js";
import { DocBookLoader } from "./DocBookLoader.js";
import { Messages } from "./Messages.js";
import { PageFrame } from "./PageFrame.js";
import { IndexAnchorRef, IndexEntry, IndexGroup, IndexSeeRef, Page, PageModel } from "./PageModel.js";
import { PageWriter } from "./PageWriter.js";

interface RenderContext {
    page: Page;
    base: string;
    depth: number;
    footnotes: string[];
    footnoteIds: Map<string, number>;
}

export class DocBookWriter extends PageWriter {

    private static readonly SECTIONS: Set<string> = new Set<string>([
        "part", "preface", "chapter", "appendix", "dedication", "colophon", "glossary", "glossdiv", "bibliography", "bibliodiv",
        "reference", "refentry", "article", "acknowledgements", "partintro", "section", "sect1", "sect2", "sect3", "sect4", "sect5",
        "simplesect", "refsection", "refsect1", "refsect2", "refsect3", "refsynopsisdiv", "qandaset", "qandadiv"
    ]);
    private static readonly ADMONITIONS: Set<string> = new Set<string>(["note", "tip", "important", "caution", "warning", "danger"]);
    private static readonly BLOCKS: Set<string> = new Set<string>([
        "para", "simpara", "formalpara", "itemizedlist", "orderedlist", "variablelist", "simplelist", "procedure", "table", "informaltable",
        "figure", "informalfigure", "example", "informalexample", "programlisting", "screen", "literallayout", "synopsis", "mediaobject",
        "blockquote", "epigraph", "sidebar", "equation", "informalequation", "glosslist", "glossentry", "calloutlist", "abstract", "address",
        "note", "tip", "important", "caution", "warning", "danger", "qandaentry", "question", "answer", "bridgehead", "legalnotice", "graphic"
    ]);
    private static readonly TAGS: Map<string, string> = new Map<string, string>([
        ["literal", "code"], ["code", "code"], ["command", "code"], ["option", "code"], ["envar", "code"], ["filename", "code"],
        ["function", "code"], ["classname", "code"], ["methodname", "code"], ["parameter", "code"], ["constant", "code"],
        ["type", "code"], ["property", "code"], ["application", "code"], ["package", "code"], ["varname", "code"],
        ["systemitem", "code"], ["database", "code"], ["tag", "code"], ["attribute", "code"], ["token", "code"], ["markup", "code"],
        ["interfacename", "code"], ["exceptionname", "code"], ["structname", "code"], ["symbol", "code"], ["uri", "code"],
        ["replaceable", "var"], ["userinput", "kbd"], ["computeroutput", "samp"], ["prompt", "samp"], ["keycap", "kbd"],
        ["keycode", "kbd"], ["keysym", "kbd"], ["firstterm", "dfn"], ["glossterm", "dfn"], ["citetitle", "cite"],
        ["abbrev", "abbr"], ["acronym", "abbr"], ["subscript", "sub"], ["superscript", "sup"], ["quote", "q"],
        ["foreignphrase", "i"], ["wordasword", "i"], ["thead", "thead"], ["tbody", "tbody"], ["tfoot", "tfoot"], ["colgroup", "colgroup"]
    ]);
    private static readonly NUMERATION: Map<string, string> = new Map<string, string>([
        ["arabic", "1"], ["loweralpha", "a"], ["upperalpha", "A"], ["lowerroman", "i"], ["upperroman", "I"]
    ]);
    private static readonly RASTER: RegExp = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;

    private doc: DocBookDocument;
    private uiLang: string;
    private shellName: string;
    private hasCustomCss: boolean;
    private single: boolean;
    private imageNames: Map<string, string> = new Map<string, string>();
    private usedNames: Set<string> = new Set<string>();
    private messages: string[] = [];

    constructor(doc: DocBookDocument, uiLang: string, shellName: string, hasCustomCss: boolean, single: boolean = false) {
        super();
        this.doc = doc;
        this.uiLang = uiLang;
        this.shellName = shellName;
        this.hasCustomCss = hasCustomCss;
        this.single = single;
    }

    write(page: Page): string {
        return PageFrame.page(this.doc.model, page, this.shellName, this.hasCustomCss, this.pageBody(page));
    }

    writeSingle(): string {
        const model: PageModel = this.doc.model;
        const sections: string[] = [];
        let homeIndex: number = 0;
        for (const page of model.pages) {
            sections.push("<section class=\"chunk\" id=\"" + PageFrame.escapeAttribute(PageFrame.pageId(page)) + "\">\n" + this.pageBody(page) + "\n</section>");
            if (page === model.home) {
                homeIndex = sections.length - 1;
            }
        }
        sections.splice(homeIndex + 1, 0, PageFrame.singleToc(model, this.uiLang));
        return PageFrame.single(model, this.hasCustomCss, sections);
    }

    images(): Map<string, string> {
        const result: Map<string, string> = new Map<string, string>();
        for (const [path, name] of this.imageNames) {
            if (existsSync(path)) {
                result.set(path, name);
            }
        }
        return result;
    }

    getMessages(): string[] {
        return this.messages;
    }

    private pageBody(page: Page): string {
        const context: RenderContext = { page: page, base: this.doc.baseDir, depth: 1, footnotes: [], footnoteIds: new Map<string, number>() };
        const home: boolean = page === this.doc.model.home;
        let html: string = home ? this.titlePage(context) + this.body(page.root, context) : this.element(page.root, context) + this.childLinks(page);
        if (context.footnotes.length > 0) {
            html += "<section class=\"footnotes\"><hr><ol>" + context.footnotes.join("") + "</ol></section>";
        }
        return html;
    }

    private childLinks(page: Page): string {
        let items: string = "";
        for (const child of page.root.getChildren()) {
            const target: Page | undefined = page.excluded.has(child) ? this.doc.pageOf.get(child) : undefined;
            if (target !== undefined) {
                const href: string = this.single ? "#" + PageFrame.pageId(target) : encodeURIComponent(target.fileName);
                const number: string | undefined = this.doc.numbers.get(child);
                items += "<li><a href=\"" + PageFrame.escapeAttribute(href) + "\">" + (number === undefined ? "" : PageFrame.escapeText(number) + " ") + PageFrame.escapeText(target.title) + "</a></li>";
            }
        }
        return items.length === 0 ? "" : "<nav class=\"page-toc\"><ul>" + items + "</ul></nav>";
    }

    private titlePage(context: RenderContext): string {
        const root: XMLElement = this.doc.root;
        const sources: XMLElement[] = this.doc.info === undefined ? [root] : [root, this.doc.info];
        const find = (name: string): XMLElement | undefined => {
            for (const source of sources) {
                const found: XMLElement | undefined = source.getChild(name);
                if (found !== undefined) {
                    return found;
                }
            }
            return undefined;
        };
        let html: string = "<header class=\"title-page docbook\"><h1 class=\"title\">" + PageFrame.escapeText(this.doc.model.title) + "</h1>";
        const subtitle: XMLElement | undefined = find("subtitle");
        if (subtitle !== undefined) {
            html += "<p class=\"subtitle\">" + this.children(subtitle, context) + "</p>";
        }
        const credits: Map<string, XMLElement[]> = DocBookWriter.credits(sources);
        let creditsDone: boolean = false;
        const fromInfo: boolean = this.doc.info !== undefined;
        for (const child of (this.doc.info ?? root).getChildren()) {
            const name: string = DocBookWriter.local(child.getName());
            if (name === "authorgroup" || name === "author" || name === "editor" || name === "corpauthor" || name === "othercredit") {
                if (!creditsDone) {
                    creditsDone = true;
                    html += this.creditGroups(credits, context);
                }
            } else if (name === "releaseinfo") {
                html += this.releaseInfo(child, context);
            } else if (name === "edition" || name === "pubdate") {
                html += "<p class=\"" + name + "\">" + this.children(child, context) + "</p>";
            } else if (name === "copyright") {
                html += "<p class=\"copyright\">&copy; " + PageFrame.escapeText(Page.textOf(child)) + "</p>";
            } else if (fromInfo && name === "abstract") {
                html += this.element(child, context);
            } else if (fromInfo && name === "legalnotice") {
                html += "<div class=\"legalnotice\">" + this.titled(child, context) + this.body(child, context) + "</div>";
            }
        }
        return html + "</header>";
    }

    private static credits(sources: XMLElement[]): Map<string, XMLElement[]> {
        const groups: Map<string, XMLElement[]> = new Map<string, XMLElement[]>();
        const add = (element: XMLElement): void => {
            const key: string = element.getAttribute("role")?.getValue() ?? DocBookWriter.local(element.getName());
            const list: XMLElement[] = groups.get(key) ?? [];
            list.push(element);
            groups.set(key, list);
        };
        for (const source of sources) {
            for (const child of source.getChildren()) {
                const name: string = DocBookWriter.local(child.getName());
                if (name === "authorgroup") {
                    child.getChildren().forEach(add);
                } else if (name === "author" || name === "editor" || name === "corpauthor" || name === "othercredit") {
                    add(child);
                }
            }
        }
        return groups;
    }

    private creditGroups(credits: Map<string, XMLElement[]>, context: RenderContext): string {
        let html: string = "";
        for (const [role, members] of credits) {
            html += "<div class=\"credits\">" + (role.length > 0 ? "<p class=\"label\">" + PageFrame.escapeText(role.charAt(0).toUpperCase() + role.substring(1)) + "</p>" : "");
            for (const member of members) {
                html += "<p class=\"credit\">" + this.credit(member, context) + "</p>";
            }
            html += "</div>";
        }
        return html;
    }

    private credit(element: XMLElement, context: RenderContext): string {
        const person: XMLElement = element.getChild("personname") ?? element;
        const parts: string[] = [];
        for (const name of ["honorific", "firstname", "givenname", "othername", "surname", "lineage"]) {
            const part: XMLElement | undefined = person.getChild(name);
            if (part !== undefined) {
                parts.push(Page.textOf(part));
            }
        }
        const affiliation: XMLElement | undefined = element.getChild("affiliation");
        let html: string = PageFrame.escapeText(parts.length > 0 ? parts.join(" ") : Page.textOf(person));
        const email: XMLElement | undefined = element.getChild("email") ?? affiliation?.getChild("address")?.getChild("email");
        if (email !== undefined) {
            html += " (" + this.email(email, context) + ")";
        }
        const organization: XMLElement | undefined = affiliation?.getChild("orgname");
        if (organization !== undefined) {
            html += ", " + this.children(organization, context);
        }
        return html;
    }

    private releaseInfo(element: XMLElement, context: RenderContext): string {
        const text: string = Page.textOf(element);
        const role: string = element.getAttribute("role")?.getValue() ?? "";
        const classes: string = "releaseinfo" + (role.length > 0 ? " " + role : "");
        const content: string = element.getChildren().length === 0 && /^https?:\/\/\S+$/.test(text)
            ? "<a href=\"" + PageFrame.escapeAttribute(text) + "\" target=\"_blank\" rel=\"noopener\">" + PageFrame.escapeText(text) + "</a>"
            : this.children(element, context);
        return "<p class=\"" + PageFrame.escapeAttribute(classes) + "\">" + content + "</p>";
    }

    private static local(name: string): string {
        const colon: number = name.indexOf(":");
        return colon < 0 ? name : name.substring(colon + 1);
    }

    private static isInfo(name: string): boolean {
        return name === "info" || name.endsWith("info") || name === "titleabbrev";
    }

    private body(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        for (const node of element.getContent()) {
            if (node.getNodeType() === Constants.ELEMENT_NODE) {
                const child: XMLElement = node as XMLElement;
                const name: string = DocBookWriter.local(child.getName());
                if (name === "title" || name === "subtitle" || DocBookWriter.isInfo(name) || context.page.excluded.has(child)) {
                    continue;
                }
            }
            html += this.node(node, context);
        }
        return html;
    }

    private children(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        for (const node of element.getContent()) {
            html += this.node(node, context);
        }
        return html;
    }

    private node(node: XMLNode, context: RenderContext): string {
        const type: number = node.getNodeType();
        if (type === Constants.ELEMENT_NODE) {
            return this.element(node as XMLElement, context);
        }
        if (type === Constants.TEXT_NODE) {
            return PageFrame.escapeText((node as TextNode).getValue());
        }
        if (type === Constants.CDATA_SECTION_NODE) {
            return PageFrame.escapeText((node as CData).getValue());
        }
        return "";
    }

    private attributes(element: XMLElement, classes: string): string {
        const id: string | undefined = DocBookLoader.idOf(element);
        return (id === undefined ? "" : " id=\"" + PageFrame.escapeAttribute(id) + "\"") +
            (classes.length > 0 ? " class=\"" + PageFrame.escapeAttribute(classes) + "\"" : "");
    }

    private element(element: XMLElement, original: RenderContext): string {
        const base: string | undefined = element.getAttribute("xml:base")?.getValue();
        const context: RenderContext = base === undefined ? original : { ...original, base: base };
        const name: string = DocBookWriter.local(element.getName());
        if (name === "math") {
            return this.mathml(element);
        }
        if (DocBookWriter.SECTIONS.has(name)) {
            return this.section(element, name, context);
        }
        if (DocBookWriter.ADMONITIONS.has(name)) {
            return this.admonition(element, name, context);
        }
        switch (name) {
            case "bibliomixed":
            case "biblioentry":
                return this.bibliographyEntry(element, context);
            case "title":
            case "subtitle":
            case "titleabbrev":
            case "remark":
            case "comment":
            case "beginpage":
            case "co":
            case "toc":
            case "lot":
            case "tocentry":
            case "refmeta":
                return "";
            case "para":
            case "simpara":
                return "<p" + this.attributes(element, "") + ">" + this.children(element, context) + "</p>";
            case "formalpara":
                return "<div" + this.attributes(element, "formalpara") + ">" + this.titled(element, context) + this.body(element, context) + "</div>";
            case "blockquote":
            case "epigraph":
                return this.blockquote(element, name, context);
            case "attribution":
                return "<footer class=\"attribution\">" + this.children(element, context) + "</footer>";
            case "itemizedlist":
                return this.list("ul", element, "itemizedlist", "", context);
            case "orderedlist":
                return this.list("ol", element, "orderedlist", this.numeration(element), context);
            case "procedure":
                return this.list("ol", element, "procedure", "", context);
            case "substeps":
                return this.list("ol", element, "substeps", " type=\"a\"", context);
            case "stepalternatives":
                return this.list("ul", element, "stepalternatives", "", context);
            case "calloutlist":
                return this.list("ol", element, "calloutlist", "", context);
            case "simplelist":
                return this.list("ul", element, "simplelist", "", context);
            case "listitem":
            case "step":
            case "callout":
            case "member":
                return "<li" + this.attributes(element, "") + ">" + this.body(element, context) + "</li>";
            case "result":
                return "<div" + this.attributes(element, "result") + ">" + this.body(element, context) + "</div>";
            case "variablelist":
            case "glosslist":
                return "<dl" + this.attributes(element, name) + ">" + this.titled(element, context) + this.definitions(element, context) + "</dl>";
            case "glossentry":
                return this.glossentry(element, context);
            case "example":
            case "informalexample":
                return "<div" + this.attributes(element, name) + ">" + this.titled(element, context) + this.body(element, context) + "</div>";
            case "figure":
            case "informalfigure":
                return this.figure(element, name, context);
            case "sidebar":
                return "<aside" + this.attributes(element, "sidebar") + ">" + this.titled(element, context) + this.body(element, context) + "</aside>";
            case "abstract":
                return "<div" + this.attributes(element, "abstract") + ">" + this.titled(element, context) + this.body(element, context) + "</div>";
            case "bridgehead":
                return this.bridgehead(element, context);
            case "qandaentry":
            case "question":
            case "answer":
                return "<div" + this.attributes(element, name) + ">" + this.body(element, context) + "</div>";
            case "programlisting":
            case "screen":
            case "literallayout":
            case "synopsis":
                return this.preformatted(element, name, context);
            case "address":
                return "<address" + this.attributes(element, "address") + ">" + this.children(element, context) + "</address>";
            case "table":
            case "informaltable":
                return this.table(element, name, context);
            case "mediaobject":
                return this.media(element, false, context);
            case "inlinemediaobject":
                return this.media(element, true, context);
            case "graphic":
                return this.graphic(element, false, context);
            case "inlinegraphic":
                return this.graphic(element, true, context);
            case "screenshot":
                return "<div" + this.attributes(element, "screenshot") + ">" + this.body(element, context) + "</div>";
            case "equation":
            case "informalequation":
                return "<div" + this.attributes(element, "equation") + ">" + this.titled(element, context) +
                    this.body(element, context).replace(/<math(?![^>]*display=)/g, "<math display=\"block\"") + "</div>";
            case "inlineequation":
                return "<span" + this.attributes(element, "inlineequation") + ">" + this.children(element, context) + "</span>";
            case "mathphrase":
                return "<span class=\"mathphrase\">" + this.children(element, context) + "</span>";
            case "index":
                return this.index(element, context);
            case "indexterm":
                return this.indexTerm(element);
            case "footnote":
                return this.footnote(element, context);
            case "footnoteref":
                return this.footnoteRef(element, context);
            case "emphasis":
                return this.emphasis(element, context);
            case "trademark":
                return this.trademark(element, context);
            case "menuchoice":
                return "<span" + this.attributes(element, "menuchoice") + ">" + this.children(element, context) + "</span>";
            case "keycombo":
                return "<span" + this.attributes(element, "keycombo") + ">" + this.children(element, context) + "</span>";
            case "sbr":
                return "<br>";
            case "anchor":
                return "<span" + this.attributes(element, "anchor") + "></span>";
            case "xref":
                return this.xref(element, context);
            case "link":
            case "ulink":
            case "olink":
                return this.link(element, context);
            case "email":
                return this.email(element, context);
            case "caption":
                return "<div" + this.attributes(element, "caption") + ">" + this.body(element, context) + "</div>";
            case "col":
                return "<col" + DocBookWriter.span(element, "span") + ">";
            case "tr":
                return "<tr" + this.attributes(element, "") + ">" + this.children(element, context) + "</tr>";
            case "td":
            case "th":
                return "<" + name + this.attributes(element, "") + DocBookWriter.span(element, "colspan") + DocBookWriter.span(element, "rowspan") + ">" +
                    this.children(element, context) + "</" + name + ">";
            default:
                return this.generic(element, name, context);
        }
    }

    private generic(element: XMLElement, name: string, context: RenderContext): string {
        const tag: string | undefined = DocBookWriter.TAGS.get(name);
        if (tag !== undefined) {
            const same: boolean = tag === name;
            return "<" + tag + this.attributes(element, same ? "" : name) + ">" + this.children(element, context) + "</" + tag + ">";
        }
        const block: boolean = element.getChildren().some((child: XMLElement): boolean => {
            const childName: string = DocBookWriter.local(child.getName());
            return DocBookWriter.BLOCKS.has(childName) || DocBookWriter.SECTIONS.has(childName);
        });
        const wrapper: string = block ? "div" : "span";
        return "<" + wrapper + this.attributes(element, name) + ">" + (block ? this.titled(element, context) + this.body(element, context) : this.children(element, context)) +
            "</" + wrapper + ">";
    }

    private static span(element: XMLElement, name: string): string {
        const value: string | undefined = element.getAttribute(name)?.getValue();
        return value !== undefined && /^\d+$/.test(value) ? " " + name + "=\"" + value + "\"" : "";
    }

    private titled(element: XMLElement, context: RenderContext): string {
        const title: XMLElement | undefined = element.getChild("title");
        return title === undefined ? "" : "<p class=\"title\">" + this.children(title, context) + "</p>";
    }

    private heading(element: XMLElement, context: RenderContext): string {
        const level: number = Math.min(context.depth, 6);
        const title: XMLElement | undefined = DocBookLoader.titleElement(element);
        let text: string;
        if (title !== undefined) {
            text = this.children(title, context);
        } else {
            const fallback: string = DocBookLoader.titleOf(element, this.uiLang);
            text = PageFrame.escapeText(fallback.length > 0 ? fallback : (this.doc.pageOf.get(element)?.title ?? ""));
        }
        const number: string | undefined = this.doc.numbers.get(element);
        if (number !== undefined && text.length > 0) {
            text = "<span class=\"number\">" + number + "</span> " + text;
        }
        let html: string = text.length > 0 ? "<h" + level + " class=\"title\">" + text + "</h" + level + ">" : "";
        const subtitle: XMLElement | undefined = element.getChild("subtitle");
        if (subtitle !== undefined) {
            html += "<p class=\"subtitle\">" + this.children(subtitle, context) + "</p>";
        }
        return html;
    }

    private section(element: XMLElement, name: string, context: RenderContext): string {
        const inner: RenderContext = { ...context, depth: context.depth + 1 };
        return "<section" + this.attributes(element, name) + ">" + this.heading(element, context) + this.body(element, inner) + "</section>";
    }

    private admonition(element: XMLElement, name: string, context: RenderContext): string {
        const title: XMLElement | undefined = element.getChild("title");
        const label: string = title === undefined ? PageFrame.escapeText(Messages.get(this.uiLang, name)) : this.children(title, context);
        return "<aside" + this.attributes(element, "note note-" + name) + " role=\"note\"><span class=\"note-label\">" + label +
            "</span><div class=\"note-body\">" + this.body(element, context) + "</div></aside>";
    }

    private blockquote(element: XMLElement, name: string, context: RenderContext): string {
        return "<blockquote" + this.attributes(element, name === "epigraph" ? "epigraph" : "") + ">" + this.titled(element, context) + this.body(element, context) + "</blockquote>";
    }

    private bridgehead(element: XMLElement, context: RenderContext): string {
        const renderas: string | undefined = element.getAttribute("renderas")?.getValue();
        const match: RegExpExecArray | null = renderas === undefined ? null : /^sect(\d)$/.exec(renderas);
        const level: number = match === null ? Math.min(context.depth + 1, 6) : Math.min(Number(match[1]) + 1, 6);
        return "<h" + level + this.attributes(element, "bridgehead") + ">" + this.children(element, context) + "</h" + level + ">";
    }

    private numeration(element: XMLElement): string {
        const type: string | undefined = DocBookWriter.NUMERATION.get(element.getAttribute("numeration")?.getValue() ?? "");
        return type === undefined ? "" : " type=\"" + type + "\"";
    }

    private bibliographyEntry(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        for (const node of element.getContent()) {
            if (node.getNodeType() === Constants.ELEMENT_NODE) {
                const child: XMLElement = node as XMLElement;
                const name: string = DocBookWriter.local(child.getName());
                if (name === "abbrev") {
                    html += "[<strong>" + this.children(child, context) + "</strong>]";
                    continue;
                }
                if (name === "title") {
                    html += "<cite class=\"title\">" + this.children(child, context) + "</cite>";
                    continue;
                }
            }
            html += this.node(node, context);
        }
        return "<p" + this.attributes(element, "bibliomixed") + ">" + html + "</p>";
    }

    private list(tag: string, element: XMLElement, name: string, extra: string, context: RenderContext): string {
        return this.titled(element, context) + "<" + tag + this.attributes(element, name) + extra + ">" + this.listBody(element, context) + "</" + tag + ">";
    }

    private listBody(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        for (const child of element.getChildren()) {
            const name: string = DocBookWriter.local(child.getName());
            if (name === "title") {
                continue;
            }
            html += name === "listitem" || name === "step" || name === "callout" || name === "member" ? this.element(child, context) : "<li>" + this.element(child, context) + "</li>";
        }
        return html;
    }

    private definitions(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        for (const child of element.getChildren()) {
            const name: string = DocBookWriter.local(child.getName());
            if (name === "varlistentry") {
                for (const part of child.getChildren()) {
                    const partName: string = DocBookWriter.local(part.getName());
                    if (partName === "term") {
                        html += "<dt" + this.attributes(part, "") + ">" + this.children(part, context) + "</dt>";
                    } else if (partName === "listitem") {
                        html += "<dd>" + this.body(part, context) + "</dd>";
                    }
                }
            } else if (name === "glossentry") {
                html += this.glossparts(child, context);
            }
        }
        return html;
    }

    private glossentry(element: XMLElement, context: RenderContext): string {
        return "<dl class=\"glossary-entry\">" + this.glossparts(element, context) + "</dl>";
    }

    private glossparts(element: XMLElement, context: RenderContext): string {
        let html: string = "";
        for (const part of element.getChildren()) {
            const name: string = DocBookWriter.local(part.getName());
            if (name === "glossterm") {
                html += "<dt" + this.attributes(element, "glossentry") + ">" + this.children(part, context) + "</dt>";
            } else if (name === "glossdef") {
                html += "<dd>" + this.body(part, context) + "</dd>";
            } else if (name === "glosssee" || name === "glossseealso") {
                html += "<dd><em>" + PageFrame.escapeText(Messages.get(this.uiLang, name === "glosssee" ? "see" : "seealso")) + "</em> " + this.children(part, context) + "</dd>";
            }
        }
        return html;
    }

    private figure(element: XMLElement, name: string, context: RenderContext): string {
        const title: XMLElement | undefined = element.getChild("title");
        return "<figure" + this.attributes(element, name) + ">" + this.body(element, context) +
            (title === undefined ? "" : "<figcaption>" + this.children(title, context) + "</figcaption>") + "</figure>";
    }

    private preformatted(element: XMLElement, name: string, context: RenderContext): string {
        const language: string | undefined = element.getAttribute("language")?.getValue();
        const classes: string = name + (language !== undefined && /^[A-Za-z0-9_+-]+$/.test(language) ? " language-" + language.toLowerCase() : "");
        return "<pre" + this.attributes(element, classes) + ">" + this.children(element, context) + "</pre>";
    }

    private emphasis(element: XMLElement, context: RenderContext): string {
        const role: string = element.getAttribute("role")?.getValue() ?? "";
        const tag: string = role === "bold" || role === "strong" ? "strong" : "em";
        return "<" + tag + this.attributes(element, "") + ">" + this.children(element, context) + "</" + tag + ">";
    }

    private trademark(element: XMLElement, context: RenderContext): string {
        const kind: string = element.getAttribute("class")?.getValue() ?? "trade";
        const symbols: Record<string, string> = { trade: "\u2122", registered: "\u00ae", service: "\u2120", copyright: "\u00a9" };
        return "<span" + this.attributes(element, "trademark") + ">" + this.children(element, context) + (symbols[kind] ?? "\u2122") + "</span>";
    }

    private footnote(element: XMLElement, context: RenderContext): string {
        const number: number = context.footnotes.length + 1;
        const key: string = PageFrame.pageId(context.page);
        const note: string = "fn-" + key + "-" + number;
        const reference: string = "fnref-" + key + "-" + number;
        const id: string | undefined = DocBookLoader.idOf(element);
        if (id !== undefined) {
            context.footnoteIds.set(id, number);
        }
        context.footnotes.push("<li id=\"" + note + "\">" + this.body(element, context) + " <a href=\"#" + reference + "\" class=\"footnote-back\">&#8617;</a></li>");
        return "<sup class=\"footnote\"><a id=\"" + reference + "\" href=\"#" + note + "\">" + number + "</a></sup>";
    }

    private footnoteRef(element: XMLElement, context: RenderContext): string {
        const number: number | undefined = context.footnoteIds.get(element.getAttribute("linkend")?.getValue() ?? "");
        if (number === undefined) {
            return "";
        }
        return "<sup class=\"footnote\"><a href=\"#fn-" + PageFrame.pageId(context.page) + "-" + number + "\">" + number + "</a></sup>";
    }

    private indexTerm(element: XMLElement): string {
        const anchor: string | undefined = this.doc.indexAnchors.get(element);
        return anchor === undefined ? "" : "<span id=\"" + anchor + "\"></span>";
    }

    private internal(id: string, context: RenderContext): string | undefined {
        const target: DocBookTarget | undefined = this.doc.targets.get(id);
        if (target === undefined) {
            return undefined;
        }
        if (this.single || target.page === context.page) {
            return "#" + id;
        }
        const root: boolean = this.doc.pageOf.get(target.element) === target.page;
        return encodeURIComponent(target.page.fileName) + (root ? "" : "#" + encodeURIComponent(id));
    }

    private xref(element: XMLElement, context: RenderContext): string {
        const id: string = element.getAttribute("linkend")?.getValue() ?? "";
        const href: string | undefined = this.internal(id, context);
        const target: DocBookTarget | undefined = this.doc.targets.get(id);
        if (href === undefined || target === undefined) {
            return "<span class=\"xref\">" + PageFrame.escapeText(id) + "</span>";
        }
        const label: string | undefined = target.element.getAttribute("xreflabel")?.getValue();
        const title: string = label ?? DocBookLoader.titleOf(target.element, this.uiLang);
        const text: string = title.length > 0 ? (label === undefined ? "\u201c" + title + "\u201d" : title) : id;
        return "<a class=\"xref\" href=\"" + PageFrame.escapeAttribute(href) + "\">" + PageFrame.escapeText(text) + "</a>";
    }

    private link(element: XMLElement, context: RenderContext): string {
        const linkend: string | undefined = element.getAttribute("linkend")?.getValue();
        const external: string | undefined = element.getAttribute("xlink:href")?.getValue() ?? element.getAttribute("url")?.getValue();
        let content: string = this.children(element, context);
        if (linkend !== undefined) {
            const href: string | undefined = this.internal(linkend, context);
            if (href === undefined) {
                return "<span class=\"link\">" + content + "</span>";
            }
            if (content.trim().length === 0) {
                const target: DocBookTarget | undefined = this.doc.targets.get(linkend);
                content = PageFrame.escapeText(target === undefined ? linkend : DocBookLoader.titleOf(target.element, this.uiLang));
            }
            return "<a" + this.attributes(element, "link") + " href=\"" + PageFrame.escapeAttribute(href) + "\">" + content + "</a>";
        }
        if (external === undefined || external.length === 0) {
            return "<span class=\"link\">" + content + "</span>";
        }
        if (external.startsWith("#")) {
            const href: string | undefined = this.internal(external.substring(1), context);
            return href === undefined ? content : "<a href=\"" + PageFrame.escapeAttribute(href) + "\">" + content + "</a>";
        }
        if (content.trim().length === 0) {
            content = PageFrame.escapeText(external);
        }
        return "<a" + this.attributes(element, "link") + " href=\"" + PageFrame.escapeAttribute(external) + "\" target=\"_blank\" rel=\"noopener\">" + content + "</a>";
    }

    private email(element: XMLElement, context: RenderContext): string {
        const address: string = Page.textOf(element);
        return "<a href=\"mailto:" + PageFrame.escapeAttribute(address) + "\">" + this.children(element, context) + "</a>";
    }

    private media(element: XMLElement, inline: boolean, context: RenderContext): string {
        let image: string = "";
        const data: XMLElement | undefined = this.pickImage(element);
        if (data !== undefined) {
            image = this.image(data, DocBookWriter.altOf(element), inline, context);
        }
        if (inline) {
            return image;
        }
        const caption: XMLElement | undefined = element.getChild("caption");
        return "<div" + this.attributes(element, "mediaobject") + ">" + image + (caption === undefined ? "" : "<div class=\"caption\">" + this.body(caption, context) + "</div>") + "</div>";
    }

    private graphic(element: XMLElement, inline: boolean, context: RenderContext): string {
        return this.image(element, "", inline, context);
    }

    private static altOf(element: XMLElement): string {
        const alt: XMLElement | undefined = element.getChild("alt");
        if (alt !== undefined) {
            return Page.textOf(alt);
        }
        const text: XMLElement | undefined = element.getChild("textobject");
        const phrase: XMLElement | undefined = text?.getChild("phrase");
        return phrase === undefined ? "" : Page.textOf(phrase);
    }

    private pickImage(element: XMLElement): XMLElement | undefined {
        let first: XMLElement | undefined;
        for (const child of element.getChildren()) {
            const name: string = DocBookWriter.local(child.getName());
            const object: XMLElement | undefined = name === "imageobjectco" ? child.getChild("imageobject") : (name === "imageobject" ? child : undefined);
            const data: XMLElement | undefined = object?.getChild("imagedata");
            if (data === undefined) {
                continue;
            }
            first = first ?? data;
            const fileref: string = data.getAttribute("fileref")?.getValue() ?? "";
            const format: string = data.getAttribute("format")?.getValue() ?? "";
            if (DocBookWriter.RASTER.test(fileref) || /^(png|jpe?g|gif|svg|webp|bmp)$/i.test(format)) {
                return data;
            }
        }
        return first;
    }

    private image(data: XMLElement, alt: string, inline: boolean, context: RenderContext): string {
        const fileref: string | undefined = data.getAttribute("fileref")?.getValue();
        if (fileref === undefined || fileref.length === 0) {
            return "";
        }
        const classes: string[] = [];
        if (!inline) {
            classes.push("break");
        }
        const align: string | undefined = data.getAttribute("align")?.getValue();
        if (align !== undefined && /^[a-z]+$/.test(align)) {
            classes.push("align-" + align);
        }
        let size: string = "";
        let sized: boolean = false;
        for (const [attribute, target] of [["contentwidth", "width"], ["width", "width"], ["contentdepth", "height"], ["depth", "height"]]) {
            const value: string | undefined = data.getAttribute(attribute)?.getValue();
            const match: RegExpExecArray | null = value === undefined ? null : /^(\d+(?:\.\d+)?)(px|%)?$/.exec(value.trim());
            if (match !== null && !size.includes(target + "=") && !size.includes("style=\"" + target)) {
                if (match[2] === "%") {
                    size += " style=\"" + target + ":" + match[1] + "%\"";
                } else {
                    size += " " + target + "=\"" + match[1] + "\"";
                }
                sized = true;
            }
        }
        const scale: string | undefined = data.getAttribute("scale")?.getValue();
        if (!sized && scale !== undefined && /^\d+(\.\d+)?$/.test(scale) && Number(scale) > 0) {
            size = " style=\"zoom:" + Number(scale) / 100 + "\"";
        }
        return "<img src=\"" + PageFrame.escapeAttribute(this.source(fileref, context.base)) + "\" alt=\"" + PageFrame.escapeAttribute(alt) + "\"" + size +
            (classes.length > 0 ? " class=\"" + classes.join(" ") + "\"" : "") + ">";
    }

    private source(fileref: string, base: string): string {
        if (/^[a-z][a-z0-9+.-]+:/i.test(fileref)) {
            return fileref;
        }
        let decoded: string = fileref;
        try {
            decoded = decodeURIComponent(fileref);
        } catch {
            decoded = fileref;
        }
        const path: string = resolve(base, decoded);
        let name: string | undefined = this.imageNames.get(path);
        if (name === undefined) {
            if (!existsSync(path)) {
                this.messages.push("Image not found: " + path);
            }
            let candidate: string = basename(path);
            let counter: number = 1;
            while (this.usedNames.has(candidate.toLowerCase())) {
                counter++;
                candidate = counter + "-" + basename(path);
            }
            this.usedNames.add(candidate.toLowerCase());
            this.imageNames.set(path, candidate);
            name = candidate;
        }
        return (this.single ? "" : "../") + "img/" + encodeURIComponent(name);
    }

    private table(element: XMLElement, name: string, context: RenderContext): string {
        const groups: XMLElement[] = element.getChildren().filter((child: XMLElement): boolean => DocBookWriter.local(child.getName()) === "tgroup");
        const title: XMLElement | undefined = element.getChild("title");
        const caption: string = title === undefined ? "" : "<caption>" + this.children(title, context) + "</caption>";
        if (groups.length === 0) {
            let html: string = "";
            for (const child of element.getChildren()) {
                const childName: string = DocBookWriter.local(child.getName());
                if (childName === "title") {
                    continue;
                }
                html += childName === "caption" ? "<caption>" + this.children(child, context) + "</caption>" : this.element(child, context);
            }
            return "<table" + this.attributes(element, name) + ">" + caption + html + "</table>";
        }
        return "<table" + this.attributes(element, name) + ">" + caption + groups.map((group: XMLElement): string => this.tgroup(group, context)).join("") + "</table>";
    }

    private tgroup(group: XMLElement, context: RenderContext): string {
        const columns: string[] = [];
        const spans: Map<string, string[]> = new Map<string, string[]>();
        for (const child of group.getChildren()) {
            const name: string = DocBookWriter.local(child.getName());
            if (name === "colspec") {
                columns.push(child.getAttribute("colname")?.getValue() ?? "");
            } else if (name === "spanspec") {
                spans.set(child.getAttribute("spanname")?.getValue() ?? "", [child.getAttribute("namest")?.getValue() ?? "", child.getAttribute("nameend")?.getValue() ?? ""]);
            }
        }
        let html: string = "";
        for (const part of group.getChildren()) {
            const name: string = DocBookWriter.local(part.getName());
            if (name !== "thead" && name !== "tbody" && name !== "tfoot") {
                continue;
            }
            let rows: string = "";
            for (const row of part.getChildren()) {
                if (DocBookWriter.local(row.getName()) !== "row") {
                    continue;
                }
                let cells: string = "";
                for (const entry of row.getChildren()) {
                    cells += this.cell(entry, name === "thead", columns, spans, context);
                }
                rows += "<tr" + this.attributes(row, "") + ">" + cells + "</tr>";
            }
            html += "<" + name + ">" + rows + "</" + name + ">";
        }
        return html;
    }

    private cell(entry: XMLElement, header: boolean, columns: string[], spans: Map<string, string[]>, context: RenderContext): string {
        let start: string | undefined = entry.getAttribute("namest")?.getValue();
        let end: string | undefined = entry.getAttribute("nameend")?.getValue();
        const spanName: string | undefined = entry.getAttribute("spanname")?.getValue();
        if (spanName !== undefined && spans.has(spanName)) {
            [start, end] = spans.get(spanName) as string[];
        }
        let attributes: string = "";
        if (start !== undefined && end !== undefined) {
            const width: number = columns.indexOf(end) - columns.indexOf(start) + 1;
            if (columns.indexOf(start) >= 0 && columns.indexOf(end) >= 0 && width > 1) {
                attributes += " colspan=\"" + width + "\"";
            }
        }
        const more: number = Number(entry.getAttribute("morerows")?.getValue() ?? "0");
        if (more > 0) {
            attributes += " rowspan=\"" + (more + 1) + "\"";
        }
        const align: string | undefined = entry.getAttribute("align")?.getValue();
        if (align !== undefined && /^(left|right|center|justify)$/.test(align)) {
            attributes += " style=\"text-align:" + align + "\"";
        }
        const tag: string = header ? "th" : "td";
        return "<" + tag + attributes + ">" + this.children(entry, context) + "</" + tag + ">";
    }

    private index(element: XMLElement, context: RenderContext): string {
        const inner: RenderContext = { ...context, depth: context.depth + 1 };
        let html: string = "<section" + this.attributes(element, "index") + ">" + this.heading(element, context);
        for (const group of this.doc.model.lists.index) {
            html += this.indexGroup(group, inner);
        }
        return html + "</section>";
    }

    private indexGroup(group: IndexGroup, context: RenderContext): string {
        const title: string = group.title === "symbols" ? Messages.get(this.uiLang, "symbols") : group.title;
        const level: number = Math.min(context.depth, 6);
        return "<section class=\"index-group\"><h" + level + ">" + PageFrame.escapeText(title) + "</h" + level + ">" + this.indexEntries(group.entries, context) + "</section>";
    }

    private indexEntries(entries: IndexEntry[], context: RenderContext): string {
        let html: string = "<ul>";
        for (const entry of entries) {
            html += "<li><span class=\"index-term\">" + PageFrame.escapeText(entry.term) + "</span>";
            let number: number = 0;
            for (const anchor of entry.anchors) {
                number++;
                html += " <a href=\"" + PageFrame.escapeAttribute(this.indexHref(anchor, context)) + "\">" + number + "</a>";
            }
            html += this.indexSee(entry.see, "see") + this.indexSee(entry.seeAlso, "seealso");
            if (entry.children.length > 0) {
                html += this.indexEntries(entry.children, context);
            }
            html += "</li>";
        }
        return html + "</ul>";
    }

    private indexSee(references: IndexSeeRef[], key: string): string {
        let html: string = "";
        for (const reference of references) {
            html += " <em class=\"index-" + key + "\">" + PageFrame.escapeText(Messages.get(this.uiLang, key)) + "</em> " + PageFrame.escapeText(reference.term);
        }
        return html;
    }

    private indexHref(anchor: IndexAnchorRef, context: RenderContext): string {
        if (this.single || anchor.file === context.page.fileName) {
            return "#" + anchor.target;
        }
        return encodeURIComponent(anchor.file) + "#" + anchor.target;
    }

    private mathml(element: XMLElement): string {
        const tag: string = DocBookWriter.local(element.getName());
        let attributes: string = "";
        for (const attribute of element.getAttributes()) {
            const name: string = attribute.getName();
            if (name !== "xmlns" && !name.startsWith("xmlns:")) {
                attributes += " " + name + "=\"" + PageFrame.escapeAttribute(attribute.getValue()) + "\"";
            }
        }
        let inner: string = "";
        for (const node of element.getContent()) {
            const type: number = node.getNodeType();
            if (type === Constants.ELEMENT_NODE) {
                inner += this.mathml(node as XMLElement);
            } else if (type === Constants.TEXT_NODE) {
                inner += PageFrame.escapeText((node as TextNode).getValue());
            }
        }
        return "<" + tag + attributes + ">" + inner + "</" + tag + ">";
    }
}
