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

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export class I18n {
    private readonly resources: Record<string, Record<string, string>>;

    constructor(resourcesFile: string) {
        const data: string = readFileSync(resourcesFile, "utf8");
        this.resources = JSON.parse(data);
    }

    static load(baseDir: string, baseName: string, lang: string): I18n {
        const primaryPath: string = resolve(baseDir, baseName + "_" + lang + ".json");
        if (existsSync(primaryPath)) {
            return new I18n(primaryPath);
        }
        const fallbackPath: string = resolve(baseDir, baseName + "_en.json");
        return new I18n(fallbackPath);
    }

    getString(group: string, key: string): string {
        const groupStrings: Record<string, string> | undefined = this.resources[group];
        if (groupStrings !== undefined) {
            const value: string | undefined = groupStrings[key];
            if (value !== undefined) {
                return value;
            }
        }
        return "!" + key + "!";
    }

    format(text: string, params: string[]): string {
        let result: string = text;
        for (let index: number = 0; index < params.length; index++) {
            result = result.replace("{" + index.toString() + "}", params[index]);
        }
        return result;
    }
}
