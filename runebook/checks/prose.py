"""Checks on the Markdown of an article: structure, code fences, links and repeated facts."""

import re
from collections.abc import Iterator

from markdown_it.token import Token

from runebook.catalog import Article, Catalog
from runebook.highlight import FenceInfo, is_known_language
from runebook.issues import Issue
from runebook.markdown import Document, article_link, plain_text, slugify

MERMAID_TYPES = (
    "flowchart graph sequenceDiagram stateDiagram-v2 stateDiagram classDiagram erDiagram "
    "gantt pie quadrantChart timeline mindmap xychart-beta"
).split()
CODE_LINE_MAX = 100
READING_TIME_TOLERANCE = 1
_TAG = re.compile(r"</?[a-z][a-z0-9-]*(?:\s[^<>]*)?/?>")
_PLACEHOLDER = re.compile(r"\b(?:TODO|TBD|FIXME|XXX)\b|lorem ipsum", re.I)


def check_prose(document: Document, article: Article, catalog: Catalog, path: str, catalog_path: str) -> Iterator[Issue]:
    def issue(line: int, code: str, message: str) -> Issue:
        return Issue(path, line, code, message)

    if re.match(r"---\n.*?\n---\n", document.source, re.S):
        yield issue(1, "duplicate", f"remove the front matter, {catalog_path} holds all metadata")
        return
    if not document.tokens:
        yield issue(1, "structure", "the article is empty")
        return

    yield from _check_structure(document, article, issue, catalog_path)
    for token in document.of_type("fence"):
        yield from _check_fence(token, issue)
    for token in document.of_type("inline"):
        yield from _check_inline(token, document, article, catalog, issue)
    if article.repost is None and abs(document.reading_time - article.reading_time) > READING_TIME_TOLERANCE:
        yield Issue(catalog_path, article.line, "reading-time",
                    f"article '{article.slug}': set reading_time to {document.reading_time}")


def _check_structure(document: Document, article: Article, issue, catalog_path: str) -> Iterator[Issue]:
    first = document.tokens[0]
    if first.type != "paragraph_open":
        if article.repost is None:  # a repost opens with the card that links to the original
            yield issue(first.map[0] + 1, "structure", "open with a paragraph, the page already shows the title")
    elif _same(plain_text(document.tokens[1]), article.description):
        yield issue(1, "duplicate", f"the first paragraph repeats the description in {catalog_path}")

    headings, level, seen = document.headings, 1, set()
    for heading in headings:
        if heading.level == 1:
            yield issue(heading.line, "duplicate", f"no '#' headings, the title comes from {catalog_path}. Use '##'")
        elif heading.level > 3:
            yield issue(heading.line, "structure", "use only '##' and '###' headings")
        elif heading.level > level + 1:
            yield issue(heading.line, "structure", "a '###' heading needs a '##' heading above it")
        if _same(heading.text, article.title):
            yield issue(heading.line, "duplicate", "this heading repeats the title")
        if heading.id in seen:
            yield issue(heading.line, "structure", f"another heading already has the anchor #{heading.id}")
        seen.add(heading.id)
        level = heading.level
    if not any(heading.level == 2 for heading in headings):
        yield issue(1, "structure", "add at least one '##' section")

    for index, token in enumerate(document.tokens):
        if token.type == "heading_close":
            after = document.tokens[index + 1] if index + 1 < len(document.tokens) else None
            opening = document.tokens[index - 2]
            if after is None or (after.type == "heading_open" and after.tag <= opening.tag):
                yield issue(opening.map[0] + 1, "structure", "this section is empty")


def _check_fence(token: Token, issue) -> Iterator[Issue]:
    line = token.map[0] + 1
    info = FenceInfo.parse(token.info)
    rows = token.content.rstrip("\n").split("\n")
    if info.unknown:
        yield issue(line, "code", f'only title="…" and mark="2,4-6" may follow the language, not {info.unknown[0]}')
    if not token.content.strip():
        yield issue(line, "code", "this code block is empty")
    elif info.language == "mermaid":
        kind = next((row.split()[0] for row in rows if row.strip() and not row.strip().startswith("%%")), "")
        if kind not in MERMAID_TYPES:
            yield issue(line, "code", f"a Mermaid block must start with its type, such as {MERMAID_TYPES[0]}")
        if not info.title:
            yield issue(line, "code", 'say what the diagram shows: ```mermaid title="…"')
        if "%%{init" in token.content or re.search(r"^\s*(style|classDef|linkStyle)\s", token.content, re.M):
            yield issue(line, "design", "leave Mermaid's colors alone, the site themes every diagram")
        return
    elif not info.language:
        yield issue(line, "code", "name the language after ```, or use text")
    elif not is_known_language(info.language):
        yield issue(line, "code", f"unknown language '{info.language}'")
    if info.marked and max(info.marked) > len(rows):
        yield issue(line, "code", f"mark points past the last line ({len(rows)})")
    for number, row in enumerate(rows, start=1):
        if len(row) > CODE_LINE_MAX:
            yield issue(line + number, "code", f"{len(row)} characters, wrap code at {CODE_LINE_MAX}")


def _check_inline(token: Token, document: Document, article: Article, catalog: Catalog, issue) -> Iterator[Issue]:
    line = token.map[0] + 1 if token.map else 1
    for child in token.children or []:
        if child.type == "softbreak":
            line += 1
        elif child.type == "text":
            if tag := _TAG.search(child.content):
                yield issue(line, "html", f"{tag[0]} is shown as text. HTML only works inside <figure class=\"rb-fig\">")
            if placeholder := _PLACEHOLDER.search(child.content):
                yield issue(line, "content", f"'{placeholder[0]}' is still in the text")
        elif child.type == "image":
            if not child.content.strip():
                yield issue(line, "access", "describe the image between the brackets: ![…](…)")
            yield from _check_target(child.attrs["src"], line, document, article, catalog, issue)
        elif child.type == "link_open":
            yield from _check_target(child.attrs["href"], line, document, article, catalog, issue)


def _check_target(
    target: str, line: int, document: Document, article: Article, catalog: Catalog, issue
) -> Iterator[Issue]:
    if target.startswith(("https://", "mailto:")):
        return
    if target.startswith("http://"):
        yield issue(line, "link", f"use https for {target}")
    elif target.startswith("#"):
        if target[1:] not in {heading.id for heading in document.headings}:
            yield issue(line, "link", f"no section here has the anchor {target}")
    elif match := article_link(target):
        if match[1] not in catalog.by_slug:
            yield issue(line, "link", f"{target} is not an article in the catalog")
    elif not (article.file.parent / target).is_file():
        yield issue(line, "link", f"{target} does not exist")


def _same(a: str, b: str) -> bool:
    return slugify(a) == slugify(b)
