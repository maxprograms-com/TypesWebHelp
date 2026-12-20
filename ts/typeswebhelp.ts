#!/usr/bin/env node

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

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { WebHelpBuilder } from "./WebHelpBuilder.js";
import type { WebHelpResult } from "./WebHelpOptions.js";

export class TypesWebHelpCommand {

    static run(args: string[]): void {
        const { values, positionals } = parseArgs({
            args,
            options: {
                "output-dir": { type: "string", short: "o" },
                css: { type: "string" },
                catalog: { type: "string", short: "c" },
                ditaval: { type: "string", short: "v" },
                lang: { type: "string", short: "l" },
                single: { type: "boolean" },
                clean: { type: "boolean" },
                "no-search": { type: "boolean" },
                help: { type: "boolean", short: "h" }
            },
            allowPositionals: true
        });
        if (values.help === true || positionals.length === 0) {
            TypesWebHelpCommand.usage();
            return;
        }
        if (positionals.length > 1) {
            console.error("Only one DITAMAP file may be specified");
            process.exitCode = 1;
            return;
        }
        const outputDir: string | undefined = values["output-dir"];
        if (outputDir === undefined) {
            console.error("The output folder is required: use -o <output-dir>");
            process.exitCode = 1;
            return;
        }
        try {
            const builder: WebHelpBuilder = new WebHelpBuilder({
                mapPath: positionals[0],
                outputDir: outputDir,
                css: values.css,
                catalog: values.catalog,
                ditaval: values.ditaval,
                lang: values.lang,
                single: values.single,
                clean: values.clean,
                search: values["no-search"] !== true
            });
            const result: WebHelpResult = builder.build();
            for (const message of result.messages) {
                console.error(message);
            }
            console.log((values.single === true ? "HTML file written to " : "Web help written to ") + result.entryFile);
        } catch (error: unknown) {
            console.error(error instanceof Error ? error.message : String(error));
            process.exitCode = 1;
        }
    }

    private static usage(): void {
        console.log("Usage:\n" +
            "  typeswebhelp <map.ditamap> -o <output-dir> [options]\n\n" +
            "Required:\n" +
            "  <map.ditamap>             DITA map to generate the web help from\n" +
            "  -o, --output-dir <dir>    Folder where the web help is written\n\n" +
            "Options:\n" +
            "  --css <file>              CSS file applied to the generated pages\n" +
            "  -c, --catalog <file>      XML catalog file\n" +
            "  -v, --ditaval <file>      DITAVAL file for conditional processing\n" +
            "  -l, --lang <lang>         Language of the help\n" +
            "  --single                  Generate a single HTML file instead of a page per topic\n" +
            "  --clean                   Remove previous files from the output folder\n" +
            "  --no-search               Do not generate search\n" +
            "  -h, --help                Show this help message\n");
    }
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    TypesWebHelpCommand.run(process.argv.slice(2));
}
