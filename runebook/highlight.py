"""Turns a fenced code block into AUI's CodeBlock markup. All highlighting happens at build time."""

import re
from dataclasses import dataclass, field
from html import escape

from pygments.lexers import get_lexer_by_name
from pygments.token import Comment, Generic, Keyword, Name, Number, Operator, String, Token
from pygments.util import ClassNotFound

# The first match wins, so the narrower token types come first.
_TOKEN_CLASSES = (
    (Comment, "com"),
    (String, "str"),
    (Number, "num"),
    (Keyword.Constant, "lit"),
    (Keyword, "kw"),
    (Operator.Word, "kw"),
    (Name.Tag, "key"),
    (Name.Attribute, "key"),
    (Name.Variable, "var"),
    (Name.Function, "fn"),
    (Name.Decorator, "fn"),
)
_DIFF_STATES = {Generic.Inserted: "added", Generic.Deleted: "removed"}
_NUMBERED_FROM = 5  # shorter blocks read better without line numbers

_COPY_BUTTON = (
    '<button type="button" class="ui-codec__copy" aria-label="Copy code" title="Copy code">'
    '<svg class="ui-codec__copy-icon" viewBox="0 0 16 16" aria-hidden="true">'
    '<rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2"></rect>'
    '<path d="M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25"></path></svg>'
    '<svg class="ui-codec__copy-done" viewBox="0 0 16 16" aria-hidden="true">'
    '<path d="M3.5 8.4 6.6 11.3 12.5 4.9"></path></svg></button>'
)


@dataclass(frozen=True)
class FenceInfo:
    """What follows the opening fence: ```python title="agent.py" mark="3,7-9"."""

    language: str
    title: str = ""
    marked: frozenset[int] = frozenset()
    unknown: tuple[str, ...] = field(default=())

    @classmethod
    def parse(cls, info: str) -> "FenceInfo":
        language, _, rest = info.strip().partition(" ")
        attributes = dict(re.findall(r'(\w+)="([^"]*)"', rest))
        leftover = re.sub(r'\w+="[^"]*"', "", rest).split()
        marked: set[int] = set()
        for part in filter(None, attributes.pop("mark", "").split(",")):
            match = re.fullmatch(r"\s*(\d+)(?:-(\d+))?\s*", part)
            if match:
                marked.update(range(int(match[1]), int(match[2] or match[1]) + 1))
            else:
                leftover.append(f'mark="{part}"')
        return cls(language, attributes.pop("title", ""), frozenset(marked), (*leftover, *attributes))


def is_known_language(language: str) -> bool:
    try:
        get_lexer_by_name(language)
    except ClassNotFound:
        return False
    return True


def render_code(code: str, info: FenceInfo) -> str:
    lines = _highlight_lines(code.rstrip("\n"), info.language or "text")
    numbered = bool(info.title) and len(lines) >= _NUMBERED_FROM and info.language != "diff"
    label = escape(info.title or info.language or "text")
    rows = "".join(
        _render_line(number, text, state, numbered, number in info.marked)
        for number, (text, state) in enumerate(lines, start=1)
    )
    attributes = f' data-numbers="true" style="--ui-codec-digits: {len(str(len(lines)))}"' if numbered else ""
    return (
        f'<figure class="ui-codec"{attributes}>'
        f'<figcaption class="ui-codec__head"><span class="ui-codec__label">{label}</span>{_COPY_BUTTON}</figcaption>'
        f'<div class="ui-codec__scroll" tabindex="0" role="region" aria-label="{label}">'
        f'<pre class="ui-codec__pre"><code class="ui-codec__code">{rows}</code></pre></div></figure>\n'
    )


def _render_line(number: int, text: str, state: str | None, numbered: bool, marked: bool) -> str:
    attributes = (' data-marked="true"' if marked else "") + (f' data-diff="{state}"' if state else "")
    gutter = f'<span class="ui-codec__ln" aria-hidden="true">{number}</span>' if numbered else ""
    return f'<span class="ui-codec__line"{attributes}>{gutter}<span class="ui-codec__text">{text}</span></span>'


def _highlight_lines(code: str, language: str) -> list[tuple[str, str | None]]:
    """One (html, diff state) pair per line. Tokens that span lines are split at the breaks."""
    # Some lexers only recognize a line that ends with a newline, so there is one more, dropped below.
    tokens = list(get_lexer_by_name(language, stripnl=False, ensurenl=False).get_tokens(code + "\n"))
    lines: list[tuple[str, str | None]] = [("", None)]
    for index, (kind, value) in enumerate(tokens):
        following = tokens[index + 1][1] if index + 1 < len(tokens) else ""
        css = "fn" if kind in Name and following.startswith("(") else _css_class(kind)
        for position, piece in enumerate(value.split("\n")):
            if position:
                lines.append(("", None))
            if piece:
                html, state = lines[-1]
                text = escape(piece, quote=False)
                html += f'<span class="ui-codec__t-{css}">{text}</span>' if css else text
                lines[-1] = (html, _DIFF_STATES.get(kind, state))
    return lines[:-1]


def _css_class(kind: type[Token]) -> str | None:
    return next((css for parent, css in _TOKEN_CLASSES if kind in parent), None)
