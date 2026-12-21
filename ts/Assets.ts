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

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export class Assets {

    static cssPath(): string {
        return join(dirname(fileURLToPath(import.meta.url)), "..", "resources", "webhelp.css");
    }

    static findPath(): string {
        return join(dirname(fileURLToPath(import.meta.url)), "..", "resources", "find.js");
    }

    static scriptPath(): string {
        return join(dirname(fileURLToPath(import.meta.url)), "..", "resources", "webhelp.js");
    }
}
