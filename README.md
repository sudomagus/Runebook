# Runebook

Articles on AI engineering by sudomagus, at **https://sudomagus.github.io/Runebook/**.

The site is made of one YAML catalog and a folder of Markdown files. A small Python tool checks them and builds static pages into `dist/`, and a push to `main` publishes that folder.

The design system is not part of this repository. Without it the tool can’t check, preview or build the site, and the tests can’t run.

## Write an article

You need [uv](https://docs.astral.sh/uv/getting-started/installation/). It installs everything else on first use.

With [Claude Code](https://claude.com/claude-code), type `/show-me write an article about prompt caching`. The [show-me skill](.claude/skills/show-me/SKILL.md) finds the picture the reader is missing, writes the text around it and runs the check. By hand:

1. Add an entry to [`runebook.yaml`](runebook.yaml). It holds the title, description, categories, date and reading time.
2. Write `articles/<slug>.md`, starting with the first paragraph. Nothing from the catalog is repeated there.
3. Check it, then look at it:

```sh
uv run runebook check my-article   # format only, well under a second
uv run runebook serve              # http://localhost:8000/Runebook/, rebuilt when a file changes
```

4. Test and build it, then commit `dist/` together with the article. Only what is in `dist/` gets published:

```sh
uv run pytest && uv run runebook build
```

### The catalog

| Field | |
|---|---|
| `file` | The Markdown file. Its name is the article's address. |
| `title`, `description` | Shown on the page, in lists, in search and in link previews. |
| `categories` | One or more ids from the top of the file. The first one gives the color. |
| `date` | The site sorts by it. |
| `reading_time` | In minutes. The check tells you the right number. |
| `repost` | For somebody else's article: `authors`, `source`, `url` and `published`. |

### What Markdown can do

Standard Markdown with tables, `##` and `###` headings, and:

- **Code:** ```` ```python title="agent.py" mark="3,6-7" ```` adds a file name and highlights lines. `diff` colors what changed.
- **Diagrams:** ```` ```mermaid title="How a request flows" ```` draws a diagram in the site's colors, with the title as its caption.
- **HTML figures:** `<figure class="rb-fig" aria-label="…">…</figure>`, drawn with the design system. `uv run runebook components` lists its ready-made figures, and adding a name prints the markup to copy. A `<style>` inside a figure only affects that figure, and can animate it. HTML anywhere else is an error.
- **Links between articles:** `[the other one](my-article.md)`.

### What the check covers

Missing or wrong catalog fields, facts repeated between the two files, heading order, empty sections, code fences, broken local links, unbalanced HTML, unknown design system classes and tokens, fixed colors, elements too wide for a phone, and pictures without a description. Each problem is one line with its place and its fix:

```
articles/my-article.md:31  design  #f00 is a fixed color. Use a token such as var(--aui-blue), it also works in the dark
```

It does not draw Mermaid diagrams or follow links to other sites, so look at those in the preview.

## How it is built

```
runebook.yaml      the site, its categories and its articles
articles/          one Markdown file per article
design-system/     AUI: tokens, font, and one folder per component (not in the repository)
theme/             templates, CSS and JavaScript of the site
runebook/          the tool
├── catalog.py       reads and validates runebook.yaml
├── markdown.py      parses an article once, for the checks and the build
├── highlight.py     colors code at build time
├── design_system.py finds the components a page uses
├── styles.py        keeps only the CSS a page can match
├── checks/          one module for prose, one for figures
├── build.py         writes dist/
└── serve.py         previews it
dist/              the finished site, which GitHub publishes as it is
.claude/skills/    the show-me skill
tests/
```

To keep pages fast, code is highlighted at build time, each page carries the CSS it can match and nothing else, the likeliest next pages are fetched and drawn before the click, Mermaid loads only when a diagram comes near the screen, and the mascot only where it is visible. File names contain a hash of their content.

Run the tests with `uv run pytest`.

To reuse it for your own site, add a design system of your own in `design-system/`, change `site` and `categories` in `runebook.yaml`, replace the articles, the name and the logo in `theme/templates/`, and set the repository's Pages source to GitHub Actions.

## License

The code is under the [MIT license](LICENSE). The articles are © sudomagus. Work by others is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
