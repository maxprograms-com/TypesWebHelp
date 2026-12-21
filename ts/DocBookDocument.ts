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

import { XMLElement } from "typesxml";
import { Page, PageModel } from "./PageModel.js";

export class DocBookTarget {

    readonly page: Page;
    readonly element: XMLElement;

    constructor(page: Page, element: XMLElement) {
        this.page = page;
        this.element = element;
    }
}

export class DocBookDocument {

    readonly model: PageModel;
    readonly root: XMLElement;
    readonly baseDir: string;
    readonly info: XMLElement | undefined;
    readonly pageOf: Map<XMLElement, Page>;
    readonly targets: Map<string, DocBookTarget>;
    readonly indexAnchors: Map<XMLElement, string>;
    readonly indexPage: Page | undefined;
    readonly numbers: Map<XMLElement, string>;

    constructor(model: PageModel, root: XMLElement, baseDir: string, info: XMLElement | undefined, pageOf: Map<XMLElement, Page>,
        targets: Map<string, DocBookTarget>, indexAnchors: Map<XMLElement, string>, indexPage: Page | undefined, numbers: Map<XMLElement, string>) {
        this.numbers = numbers;
        this.model = model;
        this.root = root;
        this.baseDir = baseDir;
        this.info = info;
        this.pageOf = pageOf;
        this.targets = targets;
        this.indexAnchors = indexAnchors;
        this.indexPage = indexPage;
    }
}
