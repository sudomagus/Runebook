"""What the check accepts, and the one line it prints for each kind of mistake."""

import pytest

from conftest import ARTICLE, ROOT
from runebook.checks import check_project
from runebook.design_system import DesignSystem
from runebook.project import Project


def messages(workspace) -> str:
    return "\n".join(map(str, check_project(workspace)[1]))


def figure(content: str, caption: str = "<figcaption>What to see.</figcaption>") -> str:
    return f'{ARTICLE}\n<figure class="rb-fig">\n{content}\n{caption}\n</figure>\n'


def test_the_published_articles_are_ready():
    assert check_project(Project(ROOT))[1] == []


def test_a_sound_project_has_no_issues(workspace):
    assert messages(workspace) == ""


@pytest.mark.parametrize("component", [c for c in DesignSystem(ROOT / "design-system").components if c.is_figure], ids=lambda c: c.name)
def test_every_component_example_passes(workspace, component):
    workspace.write_article(figure(component.example.read_text(encoding="utf-8")))
    assert messages(workspace) == ""


@pytest.mark.parametrize(
    ("old", "new", "expected"),
    [
        ("title: The first one", "titel: The first one", "title"),
        ("categories: [evals]", "categories: [nope]", "nope"),
        ("date: 2026-01-02", "date: soon", "date"),
        ("articles/second.md", "articles/missing.md", "missing.md"),
        ("articles/second.md", "articles/first.md", "first"),
        ("    reading_time: 1\n", "", "reading_time"),
        ("reading_time: 1", "reading_time: 9", "set reading_time to 1"),
        ("hue: green", "hue: pink", "must be one of orange"),
        ("url: https://example.org/post", "url: example.org", "url"),
        ("articles:", "articles: [", "runebook.yaml"),
    ],
)
def test_catalog_mistakes(workspace, old, new, expected):
    workspace.edit_catalog(old, new)
    assert expected in messages(workspace)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("", "the article is empty"),
        (f"---\ntitle: x\n---\n{ARTICLE}", "remove the front matter"),
        (f"# The first one\n\n{ARTICLE}", "no '#' headings"),
        ("What the first one says.\n\n## A section\n\nText.\n", "repeats the description"),
        ("Just text.\n", "add at least one '##' section"),
        (f"{ARTICLE}\n## Empty\n", "this section is empty"),
        (f"{ARTICLE}\n## A section\n\nAgain.\n", "already has the anchor #a-section"),
        (f"{ARTICLE}\n```\ncode\n```\n", "name the language"),
        (f'{ARTICLE}\n```python mark="9"\ncode\n```\n', "past the last line"),
        (f"{ARTICLE}\n```mermaid\nflowchart LR\n  A-->B\n```\n", "say what the diagram shows"),
        (f"{ARTICLE}\n[x](missing.md)\n", "not an article in the catalog"),
        (f"{ARTICLE}\n[x](#nowhere)\n", "no section here"),
        (f"{ARTICLE}\n<div>hello</div>\n", "HTML only works inside"),
        (f"{ARTICLE}\nTODO: finish.\n", "'TODO' is still in the text"),
    ],
)
def test_prose_mistakes(workspace, text, expected):
    workspace.write_article(text)
    assert expected in messages(workspace)


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        ("<div><p>x</div>", "</div> does not match"),
        ('<div style="color: #f00">x</div>', "#f00 is a fixed color"),
        ('<div style="color: var(--aui-nope)">x</div>', "no token '--aui-nope'"),
        ('<div class="ui-nopec">x</div>', "no class 'ui-nopec'"),
        ("<style>.ui-crdc { padding: 0 }</style>", "never restyle an AUI part"),
        ('<div style="width: 600px">x</div>', "wider than a phone"),
        ("<script>1</script>", "<script> is not allowed"),
        ("<button>x</button>", "<button> does nothing"),
        ('<div onclick="x()">x</div>', "figures are static"),
        ("<svg></svg>", "aria-label"),
    ],
)
def test_figure_mistakes(workspace, content, expected):
    workspace.write_article(figure(content))
    assert expected in messages(workspace)


def test_a_figure_needs_a_description(workspace):
    undescribed = figure("<p>x</p>", caption="")
    workspace.write_article(undescribed)
    assert "say what the figure shows" in messages(workspace)
    workspace.write_article(undescribed.replace('class="rb-fig"', 'class="rb-fig" aria-label="An x"'))
    assert messages(workspace) == ""


def test_an_issue_points_at_its_line(workspace):
    workspace.write_article(figure('<p>fine</p>\n<p style="color: red; background: #123456">x</p>'))
    line = workspace.articles.joinpath("first.md").read_text().split("\n").index('<p style="color: red; background: #123456">x</p>') + 1
    assert messages(workspace).startswith(f"articles/first.md:{line}  design")
