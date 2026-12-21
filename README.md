# TypesWebHelp

[![npm version](https://img.shields.io/npm/v/typeswebhelp)](https://www.npmjs.com/package/typeswebhelp)[![npm license](https://img.shields.io/npm/l/typeswebhelp)](LICENSE)
[![TypeScript](https://img.shields.io/badge/implementation-native%20TypeScript-3178c6)](https://www.typescriptlang.org/)

TypesWebHelp generates static web help from DITA maps and DocBook documents. The output is plain HTML, CSS and JavaScript: a table of contents on the left, the content on the right and full-text search, with no server and no runtime dependencies. It works when opened from the file system and when published on any web server.

- **[Quick Start](#quick-start)**
- **[Features](#features)**
- **[Installation](#installation)**
- **[Usage](#usage)**
- **[Input Formats](#input-formats)**
- **[Output](#output)**
- **[Styling](#styling)**
- **[Languages](#languages)**
- **[Search](#search)**
- **[Using TypesWebHelp as a Library](#using-typeswebhelp-as-a-library)**
- **[Related Projects](#related-projects)**
- **[Support](#support)**

## Quick Start

After [installing](#installation) TypesWebHelp, generate the web help for a DITA map or a DocBook file:

```bash
typeswebhelp manual.ditamap -o out
typeswebhelp manual.xml -o out
```

Open `out/manual.html` in a browser. The format of the input is detected automatically.

To get a single HTML file instead of a page for each topic or chapter:

```bash
typeswebhelp manual.ditamap -o out --single
```

## Features

- **Two input formats**: DITA 1.0 to 1.3 maps, including LwDITA topics, and DocBook 4.1.2 to 4.5 and 5.0 to 5.2. See [Input Formats](#input-formats).
- **Navigation**: a collapsible table of contents with a resizable panel, a home button and links between pages. DocBook sections are numbered.
- **Search**: full-text search, built when the help is generated, that runs in the browser without a server. See [Search](#search).
- **Single file**: with `--single` the whole document is written as one HTML file with its own table of contents.
- **Light and dark modes**: the default stylesheet follows the browser setting, including the icons that are SVG images.
- **Generated lists**: index, glossary and, for DITA, lists of figures, tables, examples and equations.
- **Your own CSS**: add a stylesheet that is applied after the default one.
- **Localized interface**: the labels of the interface are available in 50 languages, including right-to-left scripts. See [Languages](#languages).
- **Library**: a class that other programs can call instead of the command line. See [Using TypesWebHelp as a Library](#using-typeswebhelp-as-a-library).

## Installation

TypesWebHelp requires Node.js 24.24 or newer.

### Option 1: Install globally with npm

```bash
npm install -g typeswebhelp
```

Then run:

```bash
typeswebhelp <input-file> -o <output-dir> [options]
```

### Option 2: Clone and build from source

```bash
git clone https://github.com/maxprograms-com/TypesWebHelp.git
cd TypesWebHelp
npm install
npm run build
```

Then run:

```bash
node ./dist/typeswebhelp.js <input-file> -o <output-dir> [options]
```

## Usage

Run `typeswebhelp` without arguments and the program prints this help text:

```text
Usage:
  typeswebhelp <input-file> -o <output-dir> [options]

Required:
  <input-file>              DITA map or DocBook file to generate the web help from
  -o, --output-dir <dir>    Folder where the web help is written

Options:
  --css <file>              CSS file applied to the generated pages
  -c, --catalog <file>      XML catalog file
  -v, --ditaval <file>      DITAVAL file for conditional processing (DITA)
  --format <dita|docbook>   Input format (default: detected from the input file)
  --chunk-level <n>         Levels of chapters and sections that become pages
                            (DocBook, default: 2)
  -l, --lang <lang>         Language of the help
  --single                  Generate a single HTML file instead of a page per topic
  --clean                   Remove previous files from the output folder
  --no-search               Do not generate search
  -h, --help                Show this help message
```

## Input Formats

TypesWebHelp reads the root element of the input file to decide how to process it. Use `--format` only when the detection is wrong.

### DITA

DITA maps and topics are processed with [TypesDitac](https://github.com/maxprograms-com/TypesDitac), including DITAVAL conditional processing, keys, conref and relationship tables. Each topic becomes a page, in the order and nesting of the map. The index and the glossary are generated when the map asks for them.

### DocBook

DocBook 4.1.2 to 4.5 and DocBook 5.0 to 5.2 documents are supported. Books, articles, parts, chapters, appendices and the other components are processed, with `xi:include` expanded before the pages are created.

- **Pages**: chapters and sections become pages. `--chunk-level` sets how many levels are split: with the default of `2`, each chapter and each section directly inside it get their own page, and deeper sections stay in the page of their parent. The first page shows the title, authors, release information, abstract and legal notices of the document.
- **Numbering**: chapters are numbered `1`, `2`, `3`, appendices `A`, `B`, `C` and sections `1.1`, `1.1.1`. The numbers appear in the headings and in the table of contents.
- **Cross-references**: `xref`, `link` and `olink` become links between pages. An `olink` whose target is not in the document is shown as plain text and reported in `messages`.
- **Content**: lists, tables (CALS and HTML), figures, images, MathML, equations, admonitions, footnotes, glossaries, bibliographies and index terms are supported.
- **Index**: when the document has index terms, an index page is generated, grouped by letter and linked to the place of each term.

Not supported: `set` documents (generate the help for each book separately), lists of figures and tables, and audio or video objects.

The DocBook DTDs and schemas used for parsing are included in the package, in the `catalog` folder. Use `--catalog` to supply your own catalog.

## Output

For an input file called `manual.xml`, the output folder contains:

```text
out/
  manual.html      the help: table of contents, search and the page viewer
  toc.js           the table of contents
  topics/          one HTML page for each topic, chapter or section
  img/             the images used by the pages
  assets/          the stylesheet and the script of the help
  search/          the search data
```

The pages are plain files, so the folder can be opened directly, zipped, or copied to a web server.

With `--single`, the output folder contains `manual.html`, `img/` and `assets/`. Search is not generated in this mode.

Files from earlier runs are overwritten. Use `--clean` to remove the old ones first, for example when topics were deleted from the source.

## Styling

The default stylesheet is `assets/webhelp.css` in the output folder. To change the look, pass your own file with `--css`:

```bash
typeswebhelp manual.ditamap -o out --css corporate.css
```

The file is written to `assets/custom.css` and is loaded after the default stylesheet, so it only needs the rules that change. The default colors and sizes are CSS variables declared in `:root`, which makes them easy to override:

| Variable | Used for |
| -------- | -------- |
| `--accent` | links and the selected item of the table of contents |
| `--heading` | headings and block titles |
| `--bg`, `--fg`, `--muted` | page background, text and secondary text |
| `--border` | lines and borders |
| `--code-bg` | code blocks |
| `--note-bg`, `--note-border` | notes and other admonitions |

## Languages

The language of the interface labels (the tabs, "Related links", the note labels and the search texts) is chosen in this order:

1. the `--lang` option
2. the `xml:lang` or `lang` attribute of the root element of the input
3. English

The same language is used as the default language of the content, for pages that do not declare their own.

The labels are in the [i18n](i18n/) folder, one JSON file for each language: `typeswebhelp_<language>.json`. To add a language, copy `typeswebhelp_en.json` and translate the values. A missing language or a missing key falls back to English.

## Search

The search data is created when the help is generated. The browser only looks the words up, so searching needs no server and works from the file system.

- The text of each page is split into words using the rules of its language. Accents and case are ignored, so `configuracion` finds `configuración`.
- Chinese and Japanese text is indexed by pairs of characters.
- A query matches the beginning of words, and every word of the query must be present. Matches in a title rank above matches in the text.
- The search data is divided into small files that the browser loads only when a query needs them.
- Related links, generated lists and the index are not searched.

Use `--no-search` to generate the help without search.

## Using TypesWebHelp as a Library

The package exports `WebHelpBuilder`, so other programs can generate web help without the command line. The builder is synchronous and writes nothing to the console:

```typescript
import { WebHelpBuilder, WebHelpResult } from "typeswebhelp";

const builder: WebHelpBuilder = new WebHelpBuilder({
    mapPath: "/docs/manual.xml",
    outputDir: "/docs/out",
    css: "/docs/corporate.css",
    lang: "fr",
    chunkLevel: 3,
    clean: true
});
const result: WebHelpResult = builder.build();
console.log(result.entryFile);
```

`WebHelpOptions` has the same settings as the command line:

| Option | Type | Description |
| ------ | ---- | ----------- |
| `mapPath` | string | DITA map or DocBook file (required) |
| `outputDir` | string | Output folder (required) |
| `format` | `"dita"` or `"docbook"` | Input format (default: detected) |
| `chunkLevel` | number | Levels of DocBook sections that become pages (default `2`) |
| `css` | string | Custom CSS file |
| `catalog` | string | XML catalog file |
| `ditaval` | string | DITAVAL file (DITA) |
| `lang` | string | Language of the help |
| `single` | boolean | Generate a single HTML file |
| `clean` | boolean | Remove previous files first |
| `search` | boolean | Generate search (default `true`) |

`build()` returns a `WebHelpResult`:

| Field | Description |
| ----- | ----------- |
| `entryFile` | the HTML file to open: the help, or the single HTML file |
| `pages` | the generated page files |
| `messages` | warnings found while processing the input |

`build()` throws an `Error` when the input or the CSS file does not exist, or when the input cannot be processed.

## Related Projects

- **[TypesDitac](https://github.com/maxprograms-com/TypesDitac)** processes DITA maps and topics. TypesWebHelp turns its result into web help.
- **[TypesXML](https://github.com/maxprograms-com/TypesXML)** parses the XML files.
- **[CSSPager](https://github.com/maxprograms-com/CSSPager)** generates PDF from XML and CSS, for the print version of the same documents.

## Support

Report problems and request features using GitHub Issues. For support, write to [tech@maxprograms.com](mailto:tech@maxprograms.com) or visit the [Maxprograms support page](https://maxprograms.com/support/index.html).

## Project Layout

- `ts/`: source files
- `dist/`: compiled JavaScript and declarations (`npm run build`)
- `resources/`: the default stylesheet and script
- `i18n/`: the translations of the interface labels
- `catalog/`: the DocBook DTDs and schemas

---

## Legal

TypesWebHelp is Copyright © 2026 Maxprograms. It is licensed under the Eclipse Public License 1.0. See the [LICENSE](LICENSE) file for details.
