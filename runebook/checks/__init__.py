"""Everything that can be decided without judgment about an article, decided in one pass."""

from collections.abc import Iterable

from runebook.catalog import Article, Catalog, load_catalog
from runebook.checks.figures import check_figures
from runebook.checks.prose import check_prose
from runebook.design_system import DesignSystem
from runebook.issues import Issue
from runebook.markdown import Document
from runebook.project import Project


def check_article(article: Article, catalog: Catalog, design_system: DesignSystem, project: Project) -> list[Issue]:
    document = Document(article.file.read_text(encoding="utf-8"))
    path = project.relative(article.file)
    return sorted(
        [
            *check_prose(document, article, catalog, path, project.relative(project.catalog)),
            *check_figures(document, design_system, path),
        ]
    )


def check_project(project: Project, slugs: Iterable[str] = ()) -> tuple[Catalog | None, list[Issue]]:
    """Checks the catalog and the named articles, or all of them."""
    catalog, issues = load_catalog(project)
    if catalog is None:
        return None, issues
    unknown = [slug for slug in slugs if slug not in catalog.by_slug]
    issues = [Issue(project.relative(project.catalog), 1, "catalog", f"no article '{slug}'") for slug in unknown]
    design_system = DesignSystem(project.design_system)
    for article in catalog.articles:
        if not slugs or article.slug in slugs:
            issues += check_article(article, catalog, design_system, project)
    return catalog, issues
