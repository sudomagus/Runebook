"""Checks on the HTML figures of an article: sound markup, AUI classes and tokens, no dead controls."""

import re
from collections.abc import Iterator
from html.parser import HTMLParser

import tinycss2

from runebook.design_system import DesignSystem
from runebook.issues import Issue
from runebook.markdown import Document

FIGURE_BYTES_MAX = 40_000
PHONE_WIDTH = 340  # what is left of a 390px phone after the page gutters
VOID = set("area br col hr img path circle rect line polyline polygon ellipse use stop".split())
FORBIDDEN = {
    **dict.fromkeys(("script", "iframe", "object", "embed", "link", "meta", "base"), "is not allowed in an article"),
    **dict.fromkeys(
        ("button", "input", "select", "textarea", "form"),
        "does nothing in an article. Remove it, or use a <span>",
    ),
    **dict.fromkeys(("h1", "h2"), "belongs to the article. Use <h3> or a <p> in a figure"),
}
_COLOR = re.compile(r"#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch|oklab|lab|lch|hwb)a?\(", re.I)
_WHITE = re.compile(r"#(?:fff|ffffff)\b", re.I)
_TOKEN = re.compile(r"var\((--(?:aui|space|control|icon|focus|duration|ease|font)-[a-z0-9-]+)")
_WIDTH = re.compile(r"(?<![-\w])(?:min-)?width:\s*(\d+)px")


def check_figures(document: Document, design_system: DesignSystem, path: str) -> Iterator[Issue]:
    for token in document.of_type("figure"):
        line = token.map[0] + 1
        figure = _Figure(design_system)
        figure.feed(token.content)
        figure.finish()
        size = len(token.content.encode())
        if size > FIGURE_BYTES_MAX:
            figure.report("size", f"{size // 1000} KB of HTML, the limit is {FIGURE_BYTES_MAX // 1000}. Show less", 1)
        for offset, code, message in figure.problems:
            yield Issue(path, line + offset - 1, code, message)


class _Figure(HTMLParser):
    """Walks one figure and collects (line in the figure, code, message)."""

    def __init__(self, design_system: DesignSystem):
        super().__init__()
        self.design_system = design_system
        self.problems: list[tuple[int, str, str]] = []
        self.open: list[tuple[str, int, bool]] = []  # tag, line, hidden from screen readers
        self.described = False
        self.ids: set[str] = set()

    def report(self, code: str, message: str, line: int | None = None) -> None:
        self.problems.append((line or self.getpos()[0], code, message))

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {name: value or "" for name, value in attrs}
        self._check_tag(tag, attributes)
        self._check_classes(tag, attributes.get("class", "").split())
        for name, value in attributes.items():
            self._check_attribute(tag, name, value)
        if tag not in VOID:
            hidden = attributes.get("aria-hidden") == "true" or bool(self.open and self.open[-1][2])
            self.open.append((tag, self.getpos()[0], hidden))

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.open.pop()

    def handle_endtag(self, tag: str) -> None:
        if tag in VOID:
            return
        if not self.open or self.open[-1][0] != tag:
            expected = f", expected </{self.open[-1][0]}> from line {self.open[-1][1]} of the figure" if self.open else ""
            self.report("html", f"</{tag}> does not match{expected}")
            while self.open and self.open[-1][0] != tag:
                self.open.pop()
        if self.open:
            self.open.pop()

    def handle_data(self, data: str) -> None:
        inside = {tag for tag, *_ in self.open}
        if "style" in inside:
            self._check_stylesheet(data)
        elif "figcaption" in inside:
            self.described |= bool(data.strip())

    def finish(self) -> None:
        self.close()
        for tag, line, _ in self.open:
            closing = "</figure> must start its own line" if tag == "figure" else f"<{tag}> is never closed"
            self.report("html", closing, line)
        if not self.described:
            self.report("access", 'say what the figure shows: <figure class="rb-fig" aria-label="…">, or a <figcaption>', 1)

    def _check_tag(self, tag: str, attributes: dict[str, str]) -> None:
        if tag in FORBIDDEN:
            self.report("html", f"<{tag}> {FORBIDDEN[tag]}")
        if tag == "figure":
            self.described |= bool(attributes.get("aria-label", "").strip())
            if "rb-fig" not in attributes.get("class", "").split():
                self.report("html", 'write the tag as <figure class="rb-fig">')
        if tag == "style" and attributes:
            self.report("html", "write <style> without attributes")
        hidden = attributes.get("aria-hidden") == "true" or bool(self.open and self.open[-1][2])
        if tag == "svg" and not hidden and not attributes.get("aria-label"):
            self.report("access", 'give the <svg> role="img" and an aria-label, or aria-hidden="true" if it is decoration')
        if tag == "img" and "alt" not in attributes:
            self.report("access", "give the <img> an alt text")
        if (anchor := attributes.get("id")) is not None:
            if anchor in self.ids:
                self.report("html", f'id="{anchor}" is used twice')
            self.ids.add(anchor)

    def _check_classes(self, tag: str, classes: list[str]) -> None:
        for name in classes:
            if name.startswith("ui-") and name not in self.design_system.figure_classes:
                self.report("design", f"AUI has no class '{name}' for figures. List them with: runebook components")
            elif name in ("stage", "aui-stage", "stage__look") or "-demo" in name:
                self.report("design", f"'{name}' only lays out AUI's own preview, leave it out")

    def _check_attribute(self, tag: str, name: str, value: str) -> None:
        if name.startswith("on") or value.strip().lower().startswith("javascript:"):
            self.report("html", f"{name}=… runs a script, figures are static")
        elif name in ("src", "srcset", "data") or (name == "href" and tag != "a"):
            if re.match(r"(https?:)?//", value):
                self.report("html", f"{value} loads from another site, keep figures self-contained")
        elif name in ("style", "fill", "stroke", "stop-color", "color", "background"):
            self._check_values(value, self.getpos()[0])

    def _check_values(self, css: str, line: int) -> None:
        if color := _COLOR.search(_WHITE.sub("", css)):
            self.report("design", f"{color[0]} is a fixed color. Use a token such as var(--aui-blue), it also works in the dark", line)
        for token in _TOKEN.findall(css):
            if token not in self.design_system.tokens:
                self.report("design", f"AUI has no token '{token}'", line)
        for width in _WIDTH.findall(css):
            if int(width) > PHONE_WIDTH:
                self.report("layout", f"{width}px is wider than a phone. Use max-width, or width: 100%", line)

    def _check_stylesheet(self, css: str) -> None:
        start = self.getpos()[0]
        for rule in tinycss2.parse_stylesheet(css, skip_comments=True, skip_whitespace=True):
            line = start + rule.source_line - 1
            if rule.type == "error":
                self.report("html", f"CSS: {rule.message}", line)
            elif rule.type == "at-rule" and rule.lower_at_keyword not in ("media", "container", "supports", "keyframes"):
                self.report("design", f"@{rule.at_keyword} does not work in a figure's <style>", line)
            elif rule.type == "qualified-rule" and "ui-" in tinycss2.serialize(rule.prelude):
                self.report("design", "never restyle an AUI part, set its data-* attributes instead", line)
        for number, row in enumerate(css.split("\n")):
            self._check_values(row, start + number)
