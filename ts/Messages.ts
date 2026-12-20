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
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DiagnosticLog } from "typesditac";
import { I18n } from "./I18n.js";

export class Messages {

    private static readonly SHARED: Map<string, string> = new Map<string, string>([
        ["contents", "tableOfContents"],
        ["glossary", "glossary"],
        ["figurelist", "listOfFigures"],
        ["tablelist", "listOfTables"],
        ["examplelist", "listOfExamples"],
        ["equationlist", "listOfEquations"],
        ["indexlist", "index"],
        ["symbols", "symbols"],
        ["see", "see"],
        ["seealso", "seeAlso"]
    ]);

    private static readonly OWN_DIRECTORY: string = join(dirname(fileURLToPath(import.meta.url)), "..", "i18n");

    private static readonly OWN_CACHE: Map<string, I18n> = new Map<string, I18n>();
    private static readonly CACHE: Map<string, I18n> = new Map<string, I18n>();

    static get(lang: string, key: string): string {
        const shared: string | undefined = Messages.SHARED.get(key);
        if (shared !== undefined) {
            const value: string = Messages.i18n(lang).getString("GeneratedListTopicBuilder", shared);
            if (!value.startsWith("!")) {
                return value;
            }
            return Messages.i18n("en").getString("GeneratedListTopicBuilder", shared);
        }
        return Messages.own(lang, key) ?? Messages.own("en", key) ?? key;
    }

    static has(key: string): boolean {
        return Messages.SHARED.has(key) || Messages.own("en", key) !== undefined;
    }

    private static own(lang: string, key: string): string | undefined {
        const value: string = Messages.load(Messages.OWN_CACHE, Messages.OWN_DIRECTORY, "typeswebhelp", lang).getString("Messages", key);
        return value.startsWith("!") ? undefined : value;
    }

    private static i18n(lang: string): I18n {
        return Messages.load(Messages.CACHE, DiagnosticLog.I18N_DIRECTORY, "typesditac", lang);
    }

    private static load(cache: Map<string, I18n>, directory: string, prefix: string, lang: string): I18n {
        const code: string = Messages.resolve(lang, directory, prefix);
        const key: string = directory + "|" + code;
        let i18n: I18n | undefined = cache.get(key);
        if (i18n === undefined) {
            i18n = I18n.load(directory, prefix, code);
            cache.set(key, i18n);
        }
        return i18n;
    }

    private static resolve(lang: string, directory: string, prefix: string): string {
        const normalized: string = lang.replace("_", "-");
        const primary: string = normalized.split("-")[0].toLowerCase();
        const candidates: string[] = [normalized, primary];
        if (/^zh-(tw|hk|mo|hant)/i.test(normalized)) {
            candidates.unshift("zh-Hant");
        } else if (/^sr-latn/i.test(normalized)) {
            candidates.unshift("sr-Latn");
        }
        for (const candidate of candidates) {
            if (existsSync(join(directory, prefix + "_" + candidate + ".json"))) {
                return candidate;
            }
        }
        return "en";
    }
}
