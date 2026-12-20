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
import { join } from "node:path";
import { DiagnosticLog, I18n } from "typesditac";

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

    private static readonly OWN: Record<string, Record<string, string>> = {
        en: {
            search: "Search", related: "Related links", toggle: "Show or hide the contents", home: "Home page",
            note: "Note", tip: "Tip", important: "Important", remember: "Remember", restriction: "Restriction",
            attention: "Attention", caution: "Caution", danger: "Danger", warning: "Warning", fastpath: "Fast path", other: "Note"
        },
        es: {
            search: "Buscar", related: "Enlaces relacionados", toggle: "Mostrar u ocultar el contenido", home: "Página de inicio",
            note: "Nota", tip: "Consejo", important: "Importante", remember: "Recordar", restriction: "Restricción",
            attention: "Atención", caution: "Precaución", danger: "Peligro", warning: "Advertencia", fastpath: "Vía rápida", other: "Nota"
        },
        fr: {
            search: "Rechercher", related: "Liens connexes", toggle: "Afficher ou masquer le sommaire", home: "Page d'accueil",
            note: "Remarque", tip: "Astuce", important: "Important", remember: "À retenir", restriction: "Restriction",
            attention: "Attention", caution: "Précaution", danger: "Danger", warning: "Avertissement", fastpath: "Accès rapide", other: "Remarque"
        },
        de: {
            search: "Suchen", related: "Verwandte Links", toggle: "Inhalt ein- oder ausblenden", home: "Startseite",
            note: "Hinweis", tip: "Tipp", important: "Wichtig", remember: "Merken", restriction: "Einschränkung",
            attention: "Achtung", caution: "Vorsicht", danger: "Gefahr", warning: "Warnung", fastpath: "Schnellzugriff", other: "Hinweis"
        }
    };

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
        const code: string = lang.split(/[-_]/)[0].toLowerCase();
        return Messages.OWN[code]?.[key] ?? Messages.OWN["en"][key] ?? key;
    }

    static has(key: string): boolean {
        return Messages.SHARED.has(key) || Messages.OWN["en"][key] !== undefined;
    }

    private static i18n(lang: string): I18n {
        const code: string = Messages.resolve(lang);
        let i18n: I18n | undefined = Messages.CACHE.get(code);
        if (i18n === undefined) {
            i18n = I18n.load(DiagnosticLog.I18N_DIRECTORY, "typesditac", code);
            Messages.CACHE.set(code, i18n);
        }
        return i18n;
    }

    private static resolve(lang: string): string {
        const normalized: string = lang.replace("_", "-");
        const primary: string = normalized.split("-")[0].toLowerCase();
        const candidates: string[] = [normalized, primary];
        if (/^zh-(tw|hk|mo|hant)/i.test(normalized)) {
            candidates.unshift("zh-Hant");
        } else if (/^sr-latn/i.test(normalized)) {
            candidates.unshift("sr-Latn");
        }
        for (const candidate of candidates) {
            if (existsSync(join(DiagnosticLog.I18N_DIRECTORY, "typesditac_" + candidate + ".json"))) {
                return candidate;
            }
        }
        return "en";
    }
}
