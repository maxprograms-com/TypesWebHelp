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

    static readonly SCRIPT: string = String.raw`(function () {
    "use strict";

    var toc = window.WebHelpToc || [];
    var home = window.WebHelpHome || "";
    var tree = document.getElementById("toc");
    var frame = document.getElementById("frame");
    var sidebar = document.getElementById("sidebar");
    var splitter = document.getElementById("splitter");
    var items = [];
    var selected = null;
    var current = "";

    function pageOf(path) {
        var index = path.indexOf("#");
        return index < 0 ? path : path.substring(0, index);
    }

    function isValid(path) {
        return /^topics\/[^:\\]*$/.test(path) && path.indexOf("..") < 0;
    }

    function toggleItem(li) {
        var collapsed = li.classList.toggle("collapsed");
        li.setAttribute("aria-expanded", collapsed ? "false" : "true");
    }

    function build(nodes, parent, level) {
        for (var i = 0; i < nodes.length; i++) {
            var node = nodes[i];
            var li = document.createElement("li");
            li.setAttribute("role", "treeitem");
            li.setAttribute("aria-level", String(level));
            var row = document.createElement("div");
            row.className = "toc-row";
            var hasChildren = node.c && node.c.length > 0;
            if (hasChildren) {
                var toggle = document.createElement("button");
                toggle.type = "button";
                toggle.className = "toc-toggle";
                toggle.setAttribute("aria-label", "Toggle");
                li.className = "collapsed";
                li.setAttribute("aria-expanded", "false");
                toggle.addEventListener("click", toggleItem.bind(null, li));
                row.appendChild(toggle);
            } else {
                var spacer = document.createElement("span");
                spacer.className = "toc-spacer";
                row.appendChild(spacer);
            }
            var link = document.createElement("a");
            link.href = node.h;
            link.textContent = node.t;
            link.addEventListener("click", function (event) {
                event.preventDefault();
                show(this.getAttribute("href"));
            });
            row.appendChild(link);
            li.appendChild(row);
            items.push({ node: node, li: li, link: link });
            if (hasChildren) {
                var group = document.createElement("ul");
                group.setAttribute("role", "group");
                build(node.c, group, level + 1);
                li.appendChild(group);
            }
            parent.appendChild(li);
        }
    }

    function select(path) {
        var page = pageOf(path);
        var best = null;
        for (var i = 0; i < items.length; i++) {
            if (pageOf(items[i].node.h) === page) {
                if (items[i].node.h === path) {
                    best = items[i];
                    break;
                }
                if (best === null) {
                    best = items[i];
                }
            }
        }
        current = page;
        if (selected !== null) {
            selected.link.removeAttribute("aria-current");
        }
        selected = best;
        if (best === null) {
            return;
        }
        best.link.setAttribute("aria-current", "page");
        var parent = best.li.parentNode;
        while (parent !== null && parent !== tree) {
            if (parent.tagName === "LI") {
                parent.classList.remove("collapsed");
                parent.setAttribute("aria-expanded", "true");
            }
            parent = parent.parentNode;
        }
        best.link.scrollIntoView({ block: "nearest" });
        document.getElementById("doc-title").textContent = best.node.t;
    }

    function updateHash(path) {
        try {
            history.replaceState(null, "", "#" + path);
        } catch (error) {
            location.hash = path;
        }
    }

    function show(path) {
        if (!isValid(path)) {
            return;
        }
        frame.src = path;
        select(path);
        updateHash(path);
    }

    function setWidth(pixels) {
        var maximum = window.innerWidth * 0.7;
        sidebar.style.width = Math.max(160, Math.min(maximum, pixels)) + "px";
    }

    function activateTab(tab) {
        var tabs = document.querySelectorAll("#tabs [role=tab]");
        for (var i = 0; i < tabs.length; i++) {
            var active = tabs[i] === tab;
            tabs[i].setAttribute("aria-selected", active ? "true" : "false");
            document.getElementById(tabs[i].getAttribute("aria-controls")).hidden = !active;
        }
    }

    build(toc, tree, 1);

    window.addEventListener("message", function (event) {
        var data = event.data;
        if (data && typeof data.webhelpPage === "string" && isValid(data.webhelpPage)) {
            select(data.webhelpPage);
            if (pageOf(decodeURIComponent(location.hash.substring(1))) !== pageOf(decodeURIComponent(data.webhelpPage))) {
                updateHash(data.webhelpPage);
            }
        }
    });

    window.addEventListener("hashchange", function () {
        var path = location.hash.substring(1);
        if (path.length > 0 && pageOf(path) !== current) {
            show(path);
        }
    });

    splitter.addEventListener("pointerdown", function (event) {
        event.preventDefault();
        splitter.setPointerCapture(event.pointerId);
        document.body.classList.add("dragging");
    });
    splitter.addEventListener("pointermove", function (event) {
        if (splitter.hasPointerCapture(event.pointerId)) {
            setWidth(event.clientX);
        }
    });
    var release = function (event) {
        if (splitter.hasPointerCapture(event.pointerId)) {
            splitter.releasePointerCapture(event.pointerId);
        }
        document.body.classList.remove("dragging");
    };
    splitter.addEventListener("pointerup", release);
    splitter.addEventListener("pointercancel", release);
    splitter.addEventListener("keydown", function (event) {
        if (event.key === "ArrowLeft") {
            setWidth(sidebar.offsetWidth - 20);
        } else if (event.key === "ArrowRight") {
            setWidth(sidebar.offsetWidth + 20);
        }
    });

    document.getElementById("toggle").addEventListener("click", function () {
        var hidden = document.body.classList.toggle("sidebar-hidden");
        this.setAttribute("aria-expanded", hidden ? "false" : "true");
    });

    document.getElementById("home").addEventListener("click", function () {
        if (home) {
            show(home);
        }
    });

    var tabs = document.querySelectorAll("#tabs [role=tab]");
    for (var t = 0; t < tabs.length; t++) {
        tabs[t].addEventListener("click", function () {
            activateTab(this);
        });
    }

    var initial = decodeURIComponent(location.hash.substring(1));
    show(isValid(initial) ? initial : home);
})();
`;
}
