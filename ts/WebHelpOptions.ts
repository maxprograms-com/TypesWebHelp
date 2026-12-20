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

export interface WebHelpOptions {
    mapPath: string;
    outputDir: string;
    css?: string;
    catalog?: string;
    ditaval?: string;
    lang?: string;
    docLang?: string;
    single?: boolean;
    clean?: boolean;
}

export interface WebHelpResult {
    entryFile: string;
    pages: string[];
    messages: string[];
}
