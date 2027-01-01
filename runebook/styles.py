"""Cuts a stylesheet down to the rules one page can match, so it is small enough to send inside the page.

A selector stays when every class and data attribute it asks for appears in the page or in its scripts.
Anything less certain, such as what is inside :not() or :is(), counts as a match.
"""

import re
from collections.abc import Iterable

import tinycss2
from rcssmin import cssmin

_WORD = re.compile(r"[A-Za-z_][\w-]*|\d+")
_SCRIPT = re.compile(r"<script\b.*?</script>", re.S)
_CAPITAL = re.compile(r"(?<!^)(?=[A-Z])")


def page_css(css: str, markup: str, scripts: Iterable[str]) -> str:
    """`scripts` are the sources that run on the page, since they add classes and attributes of their own."""
    words = set(_WORD.findall(_SCRIPT.sub("", markup)))
    for script in scripts:
        found = _WORD.findall(script)
        words.update(found, (f"data-{_CAPITAL.sub('-', word).lower()}" for word in found))  # dataset.someName
    rules = _matching(tinycss2.parse_stylesheet(css, skip_comments=True, skip_whitespace=True), words)
    animations = set(_WORD.findall("\n".join(text for name, text in rules if name is None)))
    return cssmin("\n".join(text for name, text in rules if name is None or name in animations))


def _matching(rules: list, words: set[str]) -> list[tuple[str | None, str]]:
    """The rules to keep. Keyframes come with their name, to drop those that nothing plays."""
    kept: list[tuple[str | None, str]] = []
    for rule in rules:
        if rule.type == "error":
            raise ValueError(f"line {rule.source_line} of the site's CSS: {rule.message}")
        if rule.type == "qualified-rule":
            selectors = [selector for selector in _split(rule.prelude) if _can_match(selector, words)]
            if selectors:
                prelude = ",".join(tinycss2.serialize(selector) for selector in selectors)
                kept.append((None, f"{prelude}{{{tinycss2.serialize(rule.content)}}}"))
        elif rule.at_keyword in ("media", "supports"):
            inner = tinycss2.parse_rule_list(rule.content, skip_comments=True, skip_whitespace=True)
            head = f"@{rule.at_keyword}{tinycss2.serialize(rule.prelude)}"
            nested = _matching(inner, words)
            kept += [(name, text) for name, text in nested if name]
            if block := "\n".join(text for name, text in nested if name is None):
                kept.append((None, f"{head}{{{block}}}"))
        elif rule.at_keyword == "keyframes":
            kept.append((tinycss2.serialize(rule.prelude).strip(), rule.serialize()))
        else:
            kept.append((None, rule.serialize()))
    return kept


def _split(prelude: list) -> list[list]:
    """A selector list, cut at its top-level commas."""
    selectors: list[list] = [[]]
    for token in prelude:
        if token.type == "literal" and token.value == ",":
            selectors.append([])
        else:
            selectors[-1].append(token)
    return selectors


def _can_match(selector: list, words: set[str]) -> bool:
    for before, token in zip([None, *selector], selector, strict=False):
        if token.type == "ident" and before is not None and before.type == "literal" and before.value == ".":
            if token.value not in words:
                return False
        elif token.type == "[] block":
            parts = [part for part in token.content if part.type in ("ident", "string")]
            if parts and parts[0].value.startswith("data-"):
                if not {word for part in parts for word in _WORD.findall(part.value)} <= words:
                    return False
    return True
