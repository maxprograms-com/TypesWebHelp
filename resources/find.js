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

    function fold(character) {
        return character.normalize("NFD")
            .replace(/(?<![\p{Script=Hiragana}\p{Script=Katakana}])\p{M}/gu, "")
            .normalize("NFC")
            .toLowerCase()
            .replace(/\u00df/g, "ss");
    }

    function escape(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function pattern(terms) {
        var words = [];
        var pieces = [];
        for (var i = 0; i < terms.length; i++) {
            if (terms[i].exact) {
                pieces.push(escape(terms[i].text));
            } else {
                words.push(escape(terms[i].text));
            }
        }
        if (words.length > 0) {
            pieces.push("(?<![\\p{L}\\p{N}])(?:" + words.join("|") + ")[\\p{L}\\p{N}]*");
        }
        return new RegExp(pieces.join("|"), "gu");
    }

    function textNodes() {
        var nodes = [];
        var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            var node = walker.currentNode;
            var tag = node.parentNode.nodeName;
            if (tag !== "SCRIPT" && tag !== "STYLE" && node.nodeValue.trim().length > 0) {
                nodes.push(node);
            }
        }
        return nodes;
    }

    function locate(node, expression) {
        var folded = "";
        var origins = [];
        var value = node.nodeValue;
        for (var i = 0; i < value.length; i++) {
            var piece = fold(value.charAt(i));
            for (var j = 0; j < piece.length; j++) {
                origins.push(i);
            }
            folded += piece;
        }
        var ranges = [];
        expression.lastIndex = 0;
        var match;
        while ((match = expression.exec(folded)) !== null) {
            if (match[0].length === 0) {
                expression.lastIndex++;
                continue;
            }
            var start = origins[match.index];
            var end = origins[match.index + match[0].length - 1] + 1;
            ranges.push([start, end]);
        }
        return ranges;
    }

    function clear() {
        var marks = document.querySelectorAll("mark.search-hit");
        for (var i = 0; i < marks.length; i++) {
            var parent = marks[i].parentNode;
            parent.replaceChild(document.createTextNode(marks[i].textContent), marks[i]);
            parent.normalize();
        }
    }

    function highlight(terms) {
        clear();
        var expression = pattern(terms);
        var first = null;
        var nodes = textNodes();
        for (var n = 0; n < nodes.length; n++) {
            var ranges = locate(nodes[n], expression);
            var earliest = null;
            for (var r = ranges.length - 1; r >= 0; r--) {
                var range = document.createRange();
                range.setStart(nodes[n], ranges[r][0]);
                range.setEnd(nodes[n], ranges[r][1]);
                var mark = document.createElement("mark");
                mark.className = "search-hit";
                range.surroundContents(mark);
                earliest = mark;
            }
            if (first === null) {
                first = earliest;
            }
        }
        if (first !== null) {
            first.scrollIntoView({ block: "center" });
        }
    }

    window.addEventListener("message", function (event) {
        var terms = event.data && event.data.webhelpFind;
        if (Array.isArray(terms) && terms.length > 0) {
            highlight(terms);
        }
    });
})();
