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

import { TypesDitacCommand } from "typesditac";
import type { WebHelpOptions } from "./WebHelpOptions.js";

export class DitacRunner {

    private options: WebHelpOptions;
    private workDir: string;

    constructor(options: WebHelpOptions, workDir: string) {
        this.options = options;
        this.workDir = workDir;
    }

    run(): string[] {
        const args: string[] = [this.options.mapPath, "--output-dir", this.workDir, "--chunking", "topic", "--media", "screen"];
        if (this.options.catalog !== undefined) {
            args.push("--catalog", this.options.catalog);
        }
        if (this.options.ditaval !== undefined) {
            args.push("--ditaval", this.options.ditaval);
        }
        if (this.options.lang !== undefined) {
            args.push("--lang", this.options.lang);
        }
        if (this.options.docLang !== undefined) {
            args.push("--doc-lang", this.options.docLang);
        }
        const messages: string[] = [];
        const originalLog: typeof console.log = console.log;
        const originalError: typeof console.error = console.error;
        console.log = (): void => { };
        console.error = (...parts: unknown[]): void => {
            messages.push(parts.map((part: unknown): string => String(part)).join(" "));
        };
        try {
            TypesDitacCommand.run(args);
        } catch (error: unknown) {
            const text: string = error instanceof Error ? error.message : String(error);
            const details: string = messages.join("\n");
            throw new Error(details.includes(text) ? details : (details.length > 0 ? details + "\n" : "") + text);
        } finally {
            console.log = originalLog;
            console.error = originalError;
        }
        return messages;
    }
}
