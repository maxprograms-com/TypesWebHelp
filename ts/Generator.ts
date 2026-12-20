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

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export class Generator {

    private static content: string | undefined;

    static meta(): string {
        if (Generator.content === undefined) {
            const file: string = join(dirname(fileURLToPath(import.meta.url)), "..", "package.json");
            const info: { productName: string, version: string } = JSON.parse(readFileSync(file, "utf8"));
            Generator.content = info.productName + " " + info.version;
        }
        return "<meta name=\"generator\" content=\"" + Generator.content.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + "\">\n";
    }
}
