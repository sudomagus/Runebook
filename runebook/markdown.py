"""Parses an article once. The checks read the tokens, the build renders them."""

import math
import re
from collections.abc import Callable
from dataclasses import dataclass
from functools import cached_property
from html import escape, unescape

import tinycss2
from markdown_it import MarkdownIt
from markdown_it.renderer import RendererHTML
from markdown_it.rules_block import StateBlock
from markdown_it.token import Token

from runebook.highlight import FenceInfo, render_code

WORDS_PER_MINUTE = 220
_KEYFRAMES = re.compile(r"@keyframes\s+([\w-]+)")
_ANIMATION = re.compile(r"@keyframes\s+[\w-]+|\banimation(?:-name)?\s*:[^;}\"]*")
_ARTICLE_LINK = re.compile(r"(?:\./)?([a-z0-9-]+)\.md(#[\w-]+)?$")


@dataclass(frozen=True)
class Heading:
    id: str
    text: str
    level: int
    line: int


def slugify(text: str) -> str:
    words = re.findall(r"[a-z0-9]+", re.sub(r"['’]", "", text.lower()))
    return "-".join(words) or "section"


def _figure_block(state: StateBlock, start: int, end: int, silent: bool) -> bool:
    """Takes everything from `<figure` to `</figure>` as one block of HTML.

    Plain CommonMark ends an HTML block at the first blank line, which breaks figures
    in ways that are hard to see. Here both tags only have to start their line.
    """

    def text(line: int) -> str:
        return state.src[state.bMarks[line] : state.eMarks[line]]

    if not re.match(r"<figure[\s>]", text(start)):
        return False
    if silent:
        return True
    stop = next((line for line in range(start, end) if text(line).startswith("</figure>")), end - 1)
    token = state.push("figure", "", 0)
    token.map = [start, stop + 1]
    token.content = state.getLines(start, stop + 1, 0, True)
    state.line = stop + 1
    return True


def _parser() -> MarkdownIt:
    # Raw HTML is off on purpose: a figure is the only way to put HTML in an article.
    parser = MarkdownIt("commonmark", {"html": False}).enable(["table", "strikethrough"])
    parser.block.ruler.before("fence", "figure", _figure_block, {"alt": ["paragraph"]})
    return parser


_PARSER = _parser()


class Document:
    """One article's Markdown, parsed."""

    def __init__(self, source: str):
        self.source = source
        self.tokens = _PARSER.parse(source)

    @cached_property
    def headings(self) -> list[Heading]:
        return [
            Heading(slugify(text), text, int(token.tag[1]), token.map[0] + 1)
            for index, token in enumerate(self.tokens)
            if token.type == "heading_open"
            for text in [plain_text(self.tokens[index + 1])]
        ]

    def of_type(self, kind: str) -> list[Token]:
        return [token for token in self.tokens if token.type == kind]

    @cached_property
    def reading_time(self) -> int:
        """Minutes for the prose alone. Code and figures are looked at, not read word by word."""
        words = sum(len(plain_text(token).split()) for token in self.of_type("inline"))
        return max(1, math.ceil(words / WORDS_PER_MINUTE))

    def render(self, resolve: Callable[[str], str]) -> str:
        """The article as HTML. `resolve` turns a link or image path into its address on the site."""
        renderer = _Renderer(_PARSER.renderer, resolve)
        return renderer.render(self.tokens, _PARSER.options, {})


def plain_text(token: Token) -> str:
    """The words of an inline token, without markup."""
    return "".join(
        " " if child.type == "softbreak" else child.content
        for child in token.children or []
        if child.type in ("text", "code_inline", "softbreak")
    )


def article_link(href: str) -> re.Match | None:
    """Matches a link to another article, written as the name of its file."""
    return _ARTICLE_LINK.match(href)


def _rename_animation(html: str, old: str, new: str) -> str:
    """Renames @keyframes and its uses. Their names are global to a page, whatever the scope of the style."""
    word = re.compile(rf"(?<![\w-]){re.escape(old)}(?![\w-])")
    return _ANIMATION.sub(lambda match: word.sub(new, match[0]), html)


def _scoped_style(scope: str, css: str) -> str:
    """Nests the rules under the figure. @keyframes can't be nested, so they stay outside."""
    rules = tinycss2.parse_stylesheet(css)
    keyframes = [rule for rule in rules if rule.type == "at-rule" and rule.lower_at_keyword == "keyframes"]
    nested = [rule for rule in rules if rule not in keyframes]
    return f"<style>{tinycss2.serialize(keyframes)}[{scope}] {{{tinycss2.serialize(nested)}}}</style>"


class _Renderer(RendererHTML):
    """The stock renderer with AUI code blocks, anchored headings, figures and resolved links."""

    def __init__(self, stock: RendererHTML, resolve: Callable[[str], str]):
        super().__init__()
        self.resolve = resolve
        self.figures = 0

    def figure(self, tokens, index, options, env) -> str:
        """Numbers the figure and scopes its <style> to it, so two figures can't affect each other."""
        self.figures += 1
        scope = f'data-figure="{self.figures}"'
        html = re.sub(r"^<figure", f"<figure {scope}", tokens[index].content)
        for name in set(_KEYFRAMES.findall(html)):
            html = _rename_animation(html, name, f"figure-{self.figures}-{name}")
        return re.sub(r"<style>(.*?)</style>", lambda match: _scoped_style(scope, match[1]), html, flags=re.S)

    def fence(self, tokens, index, options, env) -> str:
        token = tokens[index]
        info = FenceInfo.parse(unescape(token.info))
        if info.language == "mermaid":
            caption = f"<figcaption>{escape(info.title)}</figcaption>" if info.title else ""
            return (
                f'<figure class="rb-fig rb-mermaid"><pre class="rb-mermaid__source">{escape(token.content)}</pre>'
                f"{caption}</figure>\n"
            )
        return render_code(token.content, info)

    def heading_open(self, tokens, index, options, env) -> str:
        return f'<{tokens[index].tag} id="{slugify(plain_text(tokens[index + 1]))}">'

    def heading_close(self, tokens, index, options, env) -> str:
        anchor = slugify(plain_text(tokens[index - 1]))
        return f'<a class="rb-anchor" href="#{anchor}" aria-label="Link to this section">#</a></{tokens[index].tag}>\n'

    def table_open(self, tokens, index, options, env) -> str:
        return '<div class="rb-table" tabindex="0" role="region" aria-label="Table"><table>\n'

    def table_close(self, tokens, index, options, env) -> str:
        return "</table></div>\n"

    def link_open(self, tokens, index, options, env) -> str:
        token = tokens[index]
        token = token.copy(attrs={**token.attrs, "href": self.resolve(token.attrs["href"])})
        return f"<a{self.renderAttrs(token)}>"

    def image(self, tokens, index, options, env) -> str:
        token = tokens[index]
        alt = escape(token.content)
        return f'<img src="{escape(self.resolve(token.attrs["src"]))}" alt="{alt}" loading="lazy" decoding="async">'
