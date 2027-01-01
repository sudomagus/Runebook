"""Loads runebook.yaml, the single source for everything about an article except its text.

Loading and validating are one step: `load_catalog` returns what it could read plus
the list of issues, each with the line in the YAML file that caused it.
"""

import datetime as dt
import re
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import yaml

from runebook.issues import Issue
from runebook.project import Project

HUES = ("orange", "green", "red", "purple", "blue", "yellow")
MASCOT_POSES = (
    "idle listening thinking researching coding teaching asking done stuck sleeping planning "
    "orchestrating connecting testing debugging shipping memorizing waiting locked offline"
).split()
TITLE_MAX = 70
DESCRIPTION_MAX = 170


@dataclass(frozen=True)
class Site:
    title: str
    author: str
    url: str
    tagline: str
    repost_tagline: str

    @property
    def base_path(self) -> str:
        """The path the site is served under, with a slash at both ends."""
        return urlsplit(self.url).path.rstrip("/") + "/"


@dataclass(frozen=True)
class Category:
    id: str
    name: str
    hue: str
    mascot: str
    description: str


@dataclass(frozen=True)
class Repost:
    authors: tuple[str, ...]
    source: str
    url: str
    published: dt.date

    @property
    def byline(self) -> str:
        *rest, last = self.authors
        return f"{', '.join(rest)} and {last}" if rest else last


@dataclass(frozen=True)
class Article:
    file: Path
    title: str
    description: str
    categories: tuple[Category, ...]
    date: dt.date
    reading_time: int | None
    repost: Repost | None
    line: int

    @property
    def slug(self) -> str:
        return self.file.stem

    @property
    def topic(self) -> Category:
        """The first category gives the article its color."""
        return self.categories[0]


@dataclass(frozen=True)
class Catalog:
    site: Site
    categories: tuple[Category, ...]
    articles: tuple[Article, ...]  # newest first

    @cached_property
    def by_slug(self) -> dict[str, Article]:
        return {article.slug: article for article in self.articles}

    @property
    def used_categories(self) -> list[Category]:
        return [c for c in self.categories if any(c in a.categories for a in self.articles)]


class _Mapping(dict):
    """A dict that remembers the line of each key, so issues can point at it."""

    line: int = 1
    lines: dict[str, int]


class _Loader(yaml.SafeLoader):
    pass


def _construct_mapping(loader: _Loader, node: yaml.MappingNode) -> _Mapping:
    mapping = _Mapping()
    mapping.line = node.start_mark.line + 1
    mapping.lines = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node)
        if key in mapping:
            raise yaml.constructor.ConstructorError(
                None, None, f"duplicate key '{key}'", key_node.start_mark
            )
        mapping[key] = loader.construct_object(value_node, deep=True)
        mapping.lines[key] = key_node.start_mark.line + 1
    return mapping


_Loader.add_constructor("tag:yaml.org,2002:map", _construct_mapping)


class _Fields:
    """Reads typed fields from one YAML mapping and records what is wrong with them."""

    def __init__(self, data: Any, where: str, path: str, issues: list[Issue]):
        self.where, self.path, self.issues = where, path, issues
        self.data = data if isinstance(data, _Mapping) else _Mapping()
        self.seen: set[str] = set()
        if not isinstance(data, _Mapping):
            self.data.lines = {}
            self.fail(f"{where} must be a mapping of keys to values")

    def line(self, key: str | None = None) -> int:
        return self.data.lines.get(key, self.data.line)

    def fail(self, message: str, key: str | None = None) -> None:
        self.issues.append(Issue(self.path, self.line(key), "catalog", message))

    def get(self, key: str, kind: type, *, required: bool = True) -> Any:
        self.seen.add(key)
        value = self.data.get(key)
        if value is None:
            if required:
                self.fail(f"{self.where}: '{key}' is missing", key)
            return None
        if type(value) is not kind or value in ("", []):
            expected = {str: "text", int: "a whole number", dt.date: "a date like 2027-01-31",
                        list: "a list", _Mapping: "a mapping"}[kind]
            self.fail(f"{self.where}: '{key}' must be {expected}", key)
            return None
        return value.strip() if kind is str else value

    def text(self, key: str, *, max_length: int | None = None) -> str:
        value = self.get(key, str) or ""
        if max_length and len(value) > max_length:
            self.fail(f"{self.where}: '{key}' has {len(value)} characters, the limit is {max_length}", key)
        return value

    def choice(self, key: str, options: tuple[str, ...] | list[str]) -> str:
        value = self.text(key)
        if value and value not in options:
            self.fail(f"{self.where}: '{key}' must be one of {', '.join(options)}", key)
        return value

    def url(self, key: str) -> str:
        value = self.text(key)
        if value and not re.match(r"https://[^\s/]+\.[^\s]+$", value):
            self.fail(f"{self.where}: '{key}' must be a full https:// address", key)
        return value

    def texts(self, key: str) -> list[str]:
        values = self.get(key, list) or []
        if not all(isinstance(value, str) and value.strip() for value in values):
            self.fail(f"{self.where}: every entry of '{key}' must be text", key)
            return []
        return values

    def done(self) -> None:
        for key in self.data.keys() - self.seen:
            self.fail(f"{self.where}: unknown key '{key}'", key)


def load_catalog(project: Project) -> tuple[Catalog | None, list[Issue]]:
    """Reads the catalog. It is None when there are issues, so nobody builds on half of one."""
    path = project.relative(project.catalog)
    issues: list[Issue] = []
    try:
        data = yaml.load(project.catalog.read_text(encoding="utf-8"), _Loader)
    except OSError:
        return None, [Issue(path, 1, "catalog", "file not found")]
    except yaml.YAMLError as error:
        mark = getattr(error, "problem_mark", None)
        line = mark.line + 1 if mark else 1
        return None, [Issue(path, line, "catalog", f"not valid YAML: {getattr(error, 'problem', error)}")]

    top = _Fields(data, "catalog", path, issues)
    site = _read_site(_Fields(top.get("site", _Mapping), "site", path, issues))
    raw_categories = top.get("categories", _Mapping) or {}
    categories = {
        key: _read_category(key, _Fields(value, f"category '{key}'", path, issues))
        for key, value in raw_categories.items()
    }
    articles = [
        _read_article(_Fields(entry, f"article {n}", path, issues), project, categories)
        for n, entry in enumerate(top.get("articles", list) or [], start=1)
    ]
    top.done()
    _check_files(articles, project, path, issues)
    if issues:
        return None, sorted(issues)
    newest_first = sorted(articles, key=lambda article: article.date, reverse=True)
    return Catalog(site, tuple(categories.values()), tuple(newest_first)), []


def _read_site(fields: _Fields) -> Site:
    site = Site(
        title=fields.text("title"),
        author=fields.text("author"),
        url=fields.url("url"),
        tagline=fields.text("tagline"),
        repost_tagline=fields.text("repost_tagline"),
    )
    fields.done()
    return site


def _read_category(key: str, fields: _Fields) -> Category:
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", str(key)):
        fields.fail(f"category '{key}': the key must be lowercase words joined by hyphens")
    category = Category(
        id=str(key),
        name=fields.text("name"),
        hue=fields.choice("hue", HUES),
        mascot=fields.choice("mascot", MASCOT_POSES),
        description=fields.text("description"),
    )
    fields.done()
    return category


def _read_article(fields: _Fields, project: Project, categories: dict[str, Category]) -> Article:
    file = fields.text("file")
    fields.where = f"article '{Path(file).stem}'" if file else fields.where
    if file and not re.fullmatch(r"articles/[a-z0-9]+(-[a-z0-9]+)*\.md", file):
        fields.fail(f"{fields.where}: 'file' must look like articles/my-article.md", "file")
    names = fields.texts("categories")
    for name in names:
        if name not in categories:
            fields.fail(f"{fields.where}: category '{name}' is not listed under categories", "categories")
    raw_repost = fields.get("repost", _Mapping, required=False)
    repost = raw_repost and _read_repost(
        _Fields(raw_repost, f"{fields.where} repost", fields.path, fields.issues)
    )
    # An original must state its reading time. For a repost it is the time the original takes, if known.
    reading_time = fields.get("reading_time", int, required=not repost)
    if reading_time is not None and reading_time < 1:
        fields.fail(f"{fields.where}: 'reading_time' must be at least 1", "reading_time")
    article = Article(
        file=project.root / file,
        title=fields.text("title", max_length=TITLE_MAX),
        description=fields.text("description", max_length=DESCRIPTION_MAX),
        categories=tuple(categories[name] for name in dict.fromkeys(names) if name in categories),
        date=fields.get("date", dt.date) or dt.date.min,
        reading_time=reading_time,
        repost=repost,
        line=fields.line("reading_time"),
    )
    fields.done()
    return article


def _read_repost(fields: _Fields) -> Repost:
    repost = Repost(
        authors=tuple(fields.texts("authors")),
        source=fields.text("source"),
        url=fields.url("url"),
        published=fields.get("published", dt.date) or dt.date.min,
    )
    fields.done()
    return repost


def _check_files(articles: list[Article], project: Project, path: str, issues: list[Issue]) -> None:
    """Every entry needs its file, and every file needs exactly one entry."""
    listed: set[Path] = set()
    for article in articles:
        if article.file == project.root:
            continue
        name = project.relative(article.file)
        if article.file in listed:
            issues.append(Issue(path, article.line, "catalog", f"{name} is listed twice"))
        elif not article.file.is_file():
            issues.append(Issue(path, article.line, "catalog", f"{name} does not exist"))
        listed.add(article.file)
    for file in sorted(set(project.articles.glob("*.md")) - listed):
        issues.append(Issue(project.relative(file), 1, "catalog", f"not listed in {path}"))
