# TypesWebHelp

[![npm version](https://img.shields.io/npm/v/typeswebhelp)](https://www.npmjs.com/package/typeswebhelp)[![npm license](https://img.shields.io/npm/l/typeswebhelp)](LICENSE)
[![TypeScript](https://img.shields.io/badge/implementation-native%20TypeScript-3178c6)](https://www.typescriptlang.org/)

TypesWebHelp generates static web help from a DITA map. The output is plain HTML, CSS and JavaScript: a table of contents on the left, the topic on the right and full-text search, with no server and no runtime dependencies. It works when opened from the file system and when published on any web server.

- **[Quick Start](#quick-start)**
- **[Features](#features)**
- **[Installation](#installation)**
- **[Usage](#usage)**
- **[Output](#output)**
- **[Styling](#styling)**
- **[Languages](#languages)**
- **[Search](#search)**
- **[Using TypesWebHelp as a Library](#using-typeswebhelp-as-a-library)**
- **[Related Projects](#related-projects)**
- **[Support](#support)**

## Quick Start

After [installing](#installation) TypesWebHelp, generate the web help for a map:

```bash
typeswebhelp manual.ditamap -o out
```

Open `out/manual.html` in a browser.

To get a single HTML file instead of a page for each topic:

```bash
typeswebhelp manual.ditamap -o out --single
```

## Features

- **Input**: DITA maps and topics, including DITAVAL conditional processing, keys, conref and relationship tables.
- **Navigation**: a collapsible table of contents with a resizable panel, a home button and links between topics.
- **Search**: full-text search, built when the help is generated, that runs in the browser without a server. See [Search](#search).
- **Single file**: with `--single` the whole map is written as one HTML file with its own table of contents.
- **Light and dark modes**: the default stylesheet follows the browser setting, including the icons that are SVG images.
- **Generated lists**: table of contents, index, glossary and lists of figures, tables, examples and equations.
- **Your own CSS**: add a stylesheet that is applied after the default one.
- **Localized interface**: the labels of the interface are available in 50 languages, including right-to-left scripts. See [Languages](#languages).
- **Library**: a class that other programs can call instead of the command line. See [Using TypesWebHelp as a Library](#using-typeswebhelp-as-a-library).

## Installation

TypesWebHelp requires Node.js 24.22 or newer.

### Option 1: Install globally with npm

```bash
npm install -g typeswebhelp
```

Then run:

```bash
typeswebhelp <map.ditamap> -o <output-dir> [options]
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
node ./dist/typeswebhelp.js <map.ditamap> -o <output-dir> [options]
```

## Usage

Run `typeswebhelp` without arguments and the program prints this help text:

```text
Usage:
  typeswebhelp <map.ditamap> -o <output-dir> [options]

Required:
  <map.ditamap>             DITA map to generate the web help from
  -o, --output-dir <dir>    Folder where the web help is written

Options:
  --css <file>              CSS file applied to the generated pages
  -c, --catalog <file>      XML catalog file
  -v, --ditaval <file>      DITAVAL file for conditional processing
  -l, --lang <lang>         Language of the help
  --single                  Generate a single HTML file instead of a page per topic
  --clean                   Remove previous files from the output folder
  --no-search               Do not generate search
  -h, --help                Show this help message
```

## Output

For a map called `manual.ditamap`, the output folder contains:

```text
out/
  manual.html      the help: table of contents, search and the topic viewer
  toc.js           the table of contents
  topics/          one HTML page for each topic
  img/             the images used by the topics
  assets/          the stylesheet and the script of the help
  search/          the search data
```

The pages are plain files, so the folder can be opened directly, zipped, or copied to a web server.

With `--single`, the output folder contains `manual.html`, `img/` and `assets/`. Search is not generated in this mode.

Files from earlier runs are overwritten. Use `--clean` to remove the old ones first, for example when topics were deleted from the map.

## Styling

The default stylesheet is `assets/webhelp.css` in the output folder. To change the look, pass your own file with `--css`:

```bash
typeswebhelp manual.ditamap -o out --css corporate.css
```

The file is written to `assets/custom.css` and is loaded after the default stylesheet, so it only needs the rules that change. The default colors and sizes are CSS variables declared in `:root`, which makes them easy to override.

## Languages

The language of the interface labels (the tabs, "Related links", the note labels and the search texts) is chosen in this order:

1. the `--lang` option
2. the `xml:lang` attribute of the map
3. English

The same language is used as the default language of the content, for topics that do not declare their own `xml:lang`.

The labels are in the [i18n](i18n/) folder, one JSON file for each language: `typeswebhelp_<language>.json`. To add a language, copy `typeswebhelp_en.json` and translate the values. A missing language or a missing key falls back to English.

## Search

The search data is created when the help is generated. The browser only looks the words up, so searching needs no server and works from the file system.

- The text of each topic is split into words using the rules of its language. Accents and case are ignored, so `configuracion` finds `configuración`.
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
    mapPath: "/docs/manual.ditamap",
    outputDir: "/docs/out",
    css: "/docs/corporate.css",
    lang: "fr",
    clean: true
});
const result: WebHelpResult = builder.build();
console.log(result.entryFile);
```

`WebHelpOptions` has the same settings as the command line:

| Option | Type | Description |
| ------ | ---- | ----------- |
| `mapPath` | string | DITA map (required) |
| `outputDir` | string | Output folder (required) |
| `css` | string | Custom CSS file |
| `catalog` | string | XML catalog file |
| `ditaval` | string | DITAVAL file |
| `lang` | string | Language of the help |
| `single` | boolean | Generate a single HTML file |
| `clean` | boolean | Remove previous files first |
| `search` | boolean | Generate search (default `true`) |

`build()` returns a `WebHelpResult`:

| Field | Description |
| ----- | ----------- |
| `entryFile` | the HTML file to open: the help, or the single HTML file |
| `pages` | the generated page files |
| `messages` | warnings found while processing the map |

`build()` throws an `Error` when the map or the CSS file does not exist, or when the map cannot be processed.

## Related Projects

- **[TypesDitac](https://github.com/maxprograms-com/TypesDitac)** processes the DITA map and its topics. TypesWebHelp turns its result into web help.
- **[TypesXML](https://github.com/maxprograms-com/TypesXML)** parses the XML files.
- **[CSSPager](https://github.com/maxprograms-com/CSSPager)** generates PDF from XML and CSS, for the print version of the same documents.

## Support

Report problems and request features using GitHub Issues. For support, write to [tech@maxprograms.com](mailto:tech@maxprograms.com) or visit the [Maxprograms support page](https://maxprograms.com/support/index.html).

## Project Layout

- `ts/`: source files
- `dist/`: compiled JavaScript and declarations (`npm run build`)
- `resources/`: the default stylesheet
- `i18n/`: the translations of the interface labels

---

## Legal

TypesWebHelp is Copyright © 2026 Maxprograms. It is licensed under the Eclipse Public License 1.0. See the [LICENSE](LICENSE) file for details.
