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

(function () {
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

    var pendingFind = null;

    frame.addEventListener("load", function () {
        if (pendingFind !== null && frame.contentWindow !== null) {
            frame.contentWindow.postMessage({ webhelpFind: pendingFind }, "*");
        }
        pendingFind = null;
    });

    function show(path, terms) {
        if (!isValid(path)) {
            return;
        }
        pendingFind = terms || null;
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

    function initSearch(index) {
        var buckets = 32;
        var limit = 100;
        var panel = document.getElementById("panel-search");
        var input = document.createElement("input");
        input.type = "search";
        input.id = "search-input";
        input.placeholder = index.labels.hint;
        input.setAttribute("aria-label", index.labels.search);
        var status = document.createElement("div");
        status.id = "search-status";
        status.setAttribute("aria-live", "polite");
        var list = document.createElement("ul");
        list.id = "search-results";
        panel.appendChild(input);
        panel.appendChild(status);
        panel.appendChild(list);
        var shards = {};
        var waiting = {};
        var serial = 0;
        var cjk = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}";
        var cjkParts = new RegExp("[" + cjk + "]+|[^" + cjk + "]+", "gu");
        var cjkRun = new RegExp("^[" + cjk + "]+$", "u");

        window.WebHelpSearchShard = function (bucket, data) {
            shards[bucket] = data;
            var callbacks = waiting[bucket] || [];
            delete waiting[bucket];
            for (var i = 0; i < callbacks.length; i++) {
                callbacks[i]();
            }
        };

        function load(bucket, callback) {
            if (shards[bucket]) {
                callback();
                return;
            }
            if (index.buckets.indexOf(bucket) < 0) {
                shards[bucket] = {};
                callback();
                return;
            }
            if (waiting[bucket]) {
                waiting[bucket].push(callback);
                return;
            }
            waiting[bucket] = [callback];
            var script = document.createElement("script");
            script.src = "search/s" + bucket + ".js";
            script.onerror = function () {
                window.WebHelpSearchShard(bucket, {});
            };
            document.head.appendChild(script);
        }

        function fold(text) {
            return text.normalize("NFD")
                .replace(/(?<![\p{Script=Hiragana}\p{Script=Katakana}])\p{M}/gu, "")
                .normalize("NFC")
                .toLowerCase()
                .replace(/\u00df/g, "ss");
        }

        function parse(query) {
            var result = [];
            var words = fold(query).split(/[^\p{L}\p{N}\p{M}'\u2019]+/u);
            for (var i = 0; i < words.length; i++) {
                var word = words[i].replace(/^['\u2019]+|['\u2019]+$/g, "");
                var parts = word.match(cjkParts) || [];
                for (var j = 0; j < parts.length; j++) {
                    var part = parts[j];
                    if (!cjkRun.test(part)) {
                        result.push({ text: part, exact: false });
                        continue;
                    }
                    var characters = Array.from(part);
                    if (characters.length === 1) {
                        result.push({ text: part, exact: false });
                        continue;
                    }
                    for (var k = 0; k < characters.length - 1; k++) {
                        result.push({ text: characters[k] + characters[k + 1], exact: true });
                    }
                }
            }
            return result;
        }

        function scoreTerm(term) {
            var scores = {};
            var shard = shards[term.text.codePointAt(0) % buckets] || {};
            var keys = term.exact ? (Object.prototype.hasOwnProperty.call(shard, term.text) ? [term.text] : []) : Object.keys(shard);
            for (var i = 0; i < keys.length; i++) {
                if (!term.exact && keys[i].indexOf(term.text) !== 0) {
                    continue;
                }
                var posting = shard[keys[i]];
                for (var b = 0; b < posting[0].length; b++) {
                    scores[posting[0][b]] = Math.max(scores[posting[0][b]] || 0, 1);
                }
                for (var t = 0; t < posting[1].length; t++) {
                    scores[posting[1][t]] = Math.max(scores[posting[1][t]] || 0, 10);
                }
            }
            return scores;
        }

        function combine(terms) {
            var total = null;
            for (var i = 0; i < terms.length; i++) {
                var scores = scoreTerm(terms[i]);
                if (total === null) {
                    total = scores;
                    continue;
                }
                var next = {};
                for (var page in total) {
                    if (Object.prototype.hasOwnProperty.call(scores, page)) {
                        next[page] = total[page] + scores[page];
                    }
                }
                total = next;
            }
            var hits = [];
            for (var key in total || {}) {
                hits.push({ page: Number(key), score: total[key] });
            }
            hits.sort(function (a, b) {
                return b.score - a.score || a.page - b.page;
            });
            return hits;
        }

        function render(hits) {
            list.textContent = "";
            if (hits.length === 0) {
                status.textContent = index.labels.none;
                return;
            }
            status.textContent = index.labels.results + ": " + hits.length;
            for (var i = 0; i < hits.length && i < limit; i++) {
                var page = index.pages[hits[i].page];
                var li = document.createElement("li");
                var link = document.createElement("a");
                link.href = page[0];
                link.textContent = page[1];
                link.addEventListener("click", function (event) {
                    event.preventDefault();
                    show(this.getAttribute("href"), parse(input.value));
                });
                li.appendChild(link);
                if (page[2]) {
                    var snippet = document.createElement("div");
                    snippet.className = "search-snippet";
                    snippet.textContent = page[2];
                    li.appendChild(snippet);
                }
                list.appendChild(li);
            }
        }

        function search() {
            var current = ++serial;
            var terms = parse(input.value);
            if (terms.length === 0) {
                list.textContent = "";
                status.textContent = "";
                return;
            }
            var pending = terms.length;
            for (var i = 0; i < terms.length; i++) {
                load(terms[i].text.codePointAt(0) % buckets, function () {
                    pending--;
                    if (pending === 0 && current === serial) {
                        render(combine(terms));
                    }
                });
            }
        }

        input.addEventListener("input", search);
        document.getElementById("tab-search").addEventListener("click", function () {
            input.focus();
        });
    }

    if (window.WebHelpSearchIndex) {
        initSearch(window.WebHelpSearchIndex);
    }

    var tabs = document.querySelectorAll("#tabs [role=tab]");
    for (var t = 0; t < tabs.length; t++) {
        tabs[t].addEventListener("click", function () {
            activateTab(this);
        });
    }

    var initial = decodeURIComponent(location.hash.substring(1));
    show(isValid(initial) ? initial : home);
})();
