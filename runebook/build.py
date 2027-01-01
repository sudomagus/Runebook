"""Builds the static site: one page for the library, one per article, and only the CSS each page uses."""

import json
import shutil
from dataclasses import dataclass
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined
from markupsafe import Markup
from rjsmin import jsmin

from runebook.assets import Assets
from runebook.catalog import Article, Catalog
from runebook.design_system import DesignSystem
from runebook.markdown import Document, article_link
from runebook.project import Project
from runebook.styles import page_css

SITE_CSS = ("base", "shell", "library", "article", "search")
STYLES = "/*styles*/"  # where base.html wants the CSS, which depends on the rest of the page


@dataclass(frozen=True)
class Neighbor:
    label: str
    article: Article


def build_site(catalog: Catalog, project: Project) -> Path:
    """Builds into a fresh folder and returns it."""
    shutil.rmtree(project.output, ignore_errors=True)
    project.output.mkdir()
    _Builder(catalog, project).build()
    return project.output


class _Builder:
    def __init__(self, catalog: Catalog, project: Project):
        self.catalog = catalog
        self.project = project
        self.base = catalog.site.base_path
        self.assets = Assets(project.output, self.base)
        self.design_system = DesignSystem(project.design_system)
        self.templates = self._load_templates()

    def build(self) -> None:
        self._page(
            "index.html",
            "library.html",
            scripts=("library", "mascot-player"),
            library_js=self._inline_script("library"),
            mascot_js=self._script("mascot"),
            player_js=self._script("mascot-player"),
        )
        self._page("404.html", "404.html")
        for article in self.catalog.articles:
            self._article_page(article)
        (self.project.output / ".nojekyll").touch()

    def _load_templates(self) -> Environment:
        folder = self.project.theme / "templates"
        templates = Environment(
            loader=FileSystemLoader(folder), autoescape=True, undefined=StrictUndefined, trim_blocks=True, lstrip_blocks=True
        )
        templates.filters["short_date"] = lambda date: f"{date.day} {date:%b %Y}"
        templates.filters["long_date"] = lambda date: f"{date.day} {date:%B %Y}"
        font = self._file(self.project.design_system / "fonts/inter-latin-wght-normal.woff2")
        sources = [path.read_text(encoding="utf-8") for path in (*folder.glob("*.html"), *self._js_folder.glob("*.js"))]
        self.site_components = self.design_system.used_in("\n".join(sources))
        self.site_css = self._site_css(font)
        templates.globals.update(
            site=self.catalog.site,
            base=self.base,
            catalog=self.catalog,
            article_url=self._article_url,
            font_url=font,
            styles=STYLES,
            theme_js=self._inline_script("theme"),
            site_js=self._script("site"),
            search_url=self.assets.add("search.json", self._search_index()),
            icon_url=self._file(self.project.theme / "favicon.svg"),
        )
        return templates

    def _page(self, target: str, template: str, scripts: tuple[str, ...] = (), component_css: str = "", **values) -> None:
        """`scripts` are the ones only this page runs, which can use classes that its HTML doesn't."""
        path = self.project.output / target
        path.parent.mkdir(parents=True, exist_ok=True)
        page = self.templates.get_template(template).render(**values)
        sources = [(self._js_folder / f"{name}.js").read_text(encoding="utf-8") for name in ("theme", "site", *scripts)]
        css = page_css(f"{self.site_css}\n{component_css}", page, sources)
        path.write_text(page.replace(STYLES, css, 1), encoding="utf-8")

    def _article_page(self, article: Article) -> None:
        document = Document(article.file.read_text(encoding="utf-8"))
        body = document.render(lambda target: self._resolve(target, article))
        components = [c for c in self.design_system.used_in(body) if c not in self.site_components]
        self._page(
            f"articles/{article.slug}/index.html",
            "article.html",
            scripts=("article",),
            article=article,
            body=Markup(body),
            headings=[heading for heading in document.headings if heading.level == 2],
            neighbors=self._neighbors(article),
            component_css="\n".join(component.css for component in components),
            article_js=self._script("article"),
        )

    def _neighbors(self, article: Article) -> list[Neighbor]:
        """The older and the newer article, and from the oldest one a way back to the latest."""
        articles = self.catalog.articles
        at = articles.index(article)
        found = []
        if at + 1 < len(articles):
            found.append(Neighbor("Up next", articles[at + 1]))
        if at > 0:
            found.append(Neighbor("Newer", articles[at - 1]))
        if at + 1 == len(articles) and at > 1:
            found.append(Neighbor("Latest", articles[0]))
        return found

    def _article_url(self, article: Article) -> str:
        return f"{self.base}articles/{article.slug}/"

    def _resolve(self, target: str, article: Article) -> str:
        """Links between articles are written as file names, and local files move to the assets folder."""
        if target.startswith(("https://", "mailto:", "#")):
            return target
        if match := article_link(target):
            return self._article_url(self.catalog.by_slug[match[1]]) + (match[2] or "")
        return self._file(article.file.parent / target)

    def _site_css(self, font_url: str) -> str:
        tokens = self.design_system.tokens_css.replace("fonts/inter-latin-wght-normal.woff2", font_url)
        components = [component.css for component in self.site_components]
        theme = [(self.project.theme / f"css/{name}.css").read_text(encoding="utf-8") for name in SITE_CSS]
        return "\n".join([tokens, theme[0], *components, *theme[1:]])

    def _search_index(self) -> str:
        articles = [
            {
                "name": article.title,
                "hint": f"Repost, {article.repost.byline}" if article.repost else article.topic.name,
                "url": self._article_url(article),
                "text": " ".join(
                    [article.title, article.description, *(category.name for category in article.categories)]
                    + (["repost", article.repost.byline, article.repost.source] if article.repost else [])
                ).lower(),
            }
            for article in self.catalog.articles
        ]
        counts = {c: sum(c in article.categories for article in self.catalog.articles) for c in self.catalog.used_categories}
        topics = [
            {
                "name": category.name,
                "hint": f"{count} article{'' if count == 1 else 's'}",
                "url": f"{self.base}?topic={category.id}",
                "text": category.name.lower(),
            }
            for category, count in counts.items()
        ]
        return json.dumps({"Articles": articles, "Topics": topics}, ensure_ascii=False, separators=(",", ":"))

    @property
    def _js_folder(self) -> Path:
        return self.project.theme / "js"

    def _file(self, path: Path) -> str:
        return self.assets.add(path.name, path.read_bytes())

    def _script(self, name: str) -> str:
        return self.assets.add(f"{name}.js", jsmin((self._js_folder / f"{name}.js").read_text(encoding="utf-8")))

    def _inline_script(self, name: str) -> Markup:
        return Markup(jsmin((self._js_folder / f"{name}.js").read_text(encoding="utf-8")))
