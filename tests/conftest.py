"""A tiny project to test against: the real theme and design system, with its own catalog and articles."""

from pathlib import Path

import pytest

from runebook.project import Project

ROOT = Path(__file__).parents[1]

CATALOG = """\
site:
  title: Runebook
  author: sudomagus
  url: https://example.com/Runebook/
  tagline: A tagline.
  repost_tagline: Another tagline.
categories:
  agents: {name: Agents, hue: green, mascot: connecting, description: About agents.}
  evals: {name: Evals, hue: red, mascot: testing, description: About evals.}
articles:
  - file: articles/first.md
    title: The first one
    description: What the first one says.
    categories: [agents, evals]
    date: 2026-01-02
    reading_time: 1
  - file: articles/second.md
    title: The second one
    description: What the second one says.
    categories: [evals]
    date: 2026-01-01
    repost:
      authors: [Ada, Grace]
      source: example.org
      url: https://example.org/post
      published: 2025-01-01
"""
ARTICLE = "An opening paragraph.\n\n## A section\n\nSome text.\n"


class Workspace(Project):
    """A project whose files a test can rewrite."""

    def write_article(self, text: str, slug: str = "first") -> None:
        (self.articles / f"{slug}.md").write_text(text, encoding="utf-8")

    def edit_catalog(self, old: str, new: str) -> None:
        text = self.catalog.read_text(encoding="utf-8")
        assert old in text
        self.catalog.write_text(text.replace(old, new, 1), encoding="utf-8")


@pytest.fixture
def workspace(tmp_path: Path) -> Workspace:
    for name in ("theme", "design-system"):
        (tmp_path / name).symlink_to(ROOT / name)
    (tmp_path / "articles").mkdir()
    (tmp_path / "runebook.yaml").write_text(CATALOG, encoding="utf-8")
    workspace = Workspace(tmp_path)
    workspace.write_article(ARTICLE)
    workspace.write_article(ARTICLE, "second")
    return workspace
