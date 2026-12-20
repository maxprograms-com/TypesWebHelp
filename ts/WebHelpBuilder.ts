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

import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { Assets } from "./Assets.js";
import { CssProcessor } from "./CssProcessor.js";
import { DitacRunner } from "./DitacRunner.js";
import { Emitter } from "./Emitter.js";
import { Html5Writer } from "./Html5Writer.js";
import { ModelLoader } from "./ModelLoader.js";
import type { PageModel } from "./PageModel.js";
import { ShellWriter } from "./ShellWriter.js";
import type { WebHelpOptions, WebHelpResult } from "./WebHelpOptions.js";

export class WebHelpBuilder {

    private options: WebHelpOptions;
    private listener: ((message: string) => void) | undefined;
    private emitters: Emitter[] = [];

    constructor(options: WebHelpOptions, listener?: (message: string) => void) {
        this.options = options;
        this.listener = listener;
    }

    addEmitter(emitter: Emitter): void {
        this.emitters.push(emitter);
    }

    build(): WebHelpResult {
        const mapPath: string = resolve(this.options.mapPath);
        const outputDir: string = resolve(this.options.outputDir);
        if (!existsSync(mapPath)) {
            throw new Error("DITA map not found: " + mapPath);
        }
        const cssPath: string | undefined = this.options.css === undefined ? undefined : resolve(this.options.css);
        if (cssPath !== undefined && !existsSync(cssPath)) {
            throw new Error("CSS file not found: " + cssPath);
        }
        const uiLang: string = this.options.lang ?? WebHelpBuilder.systemLanguage();
        const workDir: string = mkdtempSync(join(tmpdir(), "typeswebhelp-"));
        try {
            this.report("Processing " + mapPath);
            const messages: string[] = new DitacRunner({ ...this.options, mapPath: mapPath, lang: uiLang }, workDir).run();
            const model: PageModel = new ModelLoader(workDir, mapPath, uiLang, this.options.docLang).load();
            mkdirSync(outputDir, { recursive: true });
            const single: boolean = this.options.single === true;
            if (this.options.clean === true) {
                for (const name of ["topics", "img", "toc.js", basename(mapPath, extname(mapPath)) + ".html"]) {
                    rmSync(join(outputDir, name), { recursive: true, force: true });
                }
            }
            rmSync(join(outputDir, "assets"), { recursive: true, force: true });
            const assetsDir: string = join(outputDir, "assets");
            mkdirSync(assetsDir, { recursive: true });
            const resources: string = join(workDir, "img");
            if (existsSync(resources)) {
                cpSync(resources, join(outputDir, "img"), { recursive: true, force: true });
            }
            copyFileSync(Assets.cssPath(), join(assetsDir, "webhelp.css"));
            if (cssPath !== undefined) {
                new CssProcessor(assetsDir, messages).process(cssPath, "custom.css");
            }
            const shellName: string = basename(mapPath, extname(mapPath)) + ".html";
            const hasCustomCss: boolean = cssPath !== undefined;
            if (single) {
                const singleFile: string = join(outputDir, shellName);
                writeFileSync(singleFile, new Html5Writer(model, uiLang, shellName, hasCustomCss, true).writeSingle(), "utf8");
                this.report("HTML file written to " + singleFile);
                return { entryFile: singleFile, pages: [singleFile], messages: messages };
            }
            rmSync(join(outputDir, "topics"), { recursive: true, force: true });
            const topicsDir: string = join(outputDir, "topics");
            mkdirSync(topicsDir, { recursive: true });
            writeFileSync(join(assetsDir, "webhelp.js"), Assets.SCRIPT, "utf8");
            const writer: Html5Writer = new Html5Writer(model, uiLang, shellName, hasCustomCss);
            const pages: string[] = [];
            for (const page of model.pages) {
                if (page.isEmpty() && page !== model.home) {
                    continue;
                }
                const file: string = join(topicsDir, page.fileName);
                writeFileSync(file, writer.write(page), "utf8");
                pages.push(file);
            }
            const shell: ShellWriter = new ShellWriter(model, uiLang, hasCustomCss);
            const entryFile: string = join(outputDir, shellName);
            writeFileSync(entryFile, shell.writeShell(), "utf8");
            writeFileSync(join(outputDir, "toc.js"), shell.writeToc(), "utf8");
            for (const emitter of this.emitters) {
                emitter.emit(model, outputDir);
            }
            this.report("Web help written to " + entryFile);
            return { entryFile: entryFile, pages: pages, messages: messages };
        } finally {
            rmSync(workDir, { recursive: true, force: true });
        }
    }

    private report(message: string): void {
        if (this.listener !== undefined) {
            this.listener(message);
        }
    }

    private static systemLanguage(): string {
        const locale: string = Intl.DateTimeFormat().resolvedOptions().locale;
        const dash: number = locale.indexOf("-");
        return dash < 0 ? locale : locale.slice(0, dash);
    }
}
