"""What ends up in the pages."""

import json
import re

import pytest

from conftest import ARTICLE
from runebook.build import build_site
from runebook.checks import check_project


@pytest.fixture
def build(workspace):
    def run(article: str = ARTICLE) -> str:
        workspace.write_article(article)
        catalog, issues = check_project(workspace)
        assert issues == []
        build_site(catalog, workspace)
        return (workspace.output / "articles/first/index.html").read_text(encoding="utf-8")

    return run


def test_metadata_comes_from_the_catalog(build):
    page = build()
    assert '<h1 class="rb-article__title">The first one</h1>' in page
    assert '<meta name="description" content="What the first one says.">' in page
    assert '<link rel="canonical" href="https://example.com/Runebook/articles/first/">' in page


def test_every_local_address_exists(build, workspace):
    build()
    for page in workspace.output.rglob("*.html"):
        for address in re.findall(r'(?:href|src|data-rig|data-index)="/Runebook/([^"?#]*)', page.read_text(encoding="utf-8")):
            target = workspace.output / address
            assert (target / "index.html" if address.endswith("/") or not address else target).is_file(), address


def test_a_repost_credits_and_links_the_original(build, workspace):
    build()
    page = (workspace.output / "articles/second/index.html").read_text(encoding="utf-8")
    assert "Written by Ada and Grace" in page
    assert 'href="https://example.org/post"' in page


def test_a_page_loads_only_the_components_it_uses(build):
    assert "ui-cwc" not in build()
    page = build(f'{ARTICLE}\n<figure class="rb-fig">\n<div class="ui-cwc">x</div>\n<figcaption>x</figcaption>\n</figure>\n')
    assert re.search(r'<link rel="stylesheet" href="/Runebook/assets/ui-cwc\.\w+\.css">', page)


def test_a_figure_keeps_its_blank_lines_and_scopes_its_style(build):
    page = build(
        f'{ARTICLE}\n<figure class="rb-fig">\n<style>.a {{ gap: 0 }}</style>\n\n<p class="a">x</p>\n\n    <p>y</p>\n'
        "<figcaption>x</figcaption>\n</figure>\n"
    )
    assert '<style>[data-figure="1"] {.a { gap: 0 }}</style>' in page
    assert "<pre><code>" not in page


def test_two_figures_can_use_the_same_animation_name(build):
    figure = (
        '<figure class="rb-fig" aria-label="x">\n<style>.go { animation: go 1s }\n'
        '@keyframes go { to { opacity: 1 } }</style>\n<p class="go">x</p>\n</figure>\n'
    )
    page = build(f"{ARTICLE}\n{figure}\n{figure}")
    for number in (1, 2):
        keyframes = f"@keyframes figure-{number}-go {{ to {{ opacity: 1 }} }}"
        assert f'<style>{keyframes}[data-figure="{number}"] {{.go {{ animation: figure-{number}-go 1s }}' in page


def test_code_is_highlighted_and_marked(build):
    page = build(f'{ARTICLE}\n```python title="a.py" mark="2"\ndef f():\n    return "<b>"\n```\n')
    assert page.count('data-marked="true"') == 1
    assert "&lt;b&gt;" in page


def test_a_diff_marks_every_changed_line(build):
    page = build(f"{ARTICLE}\n```diff\n kept\n-old\n+new\n```\n")
    assert re.findall(r'data-diff="(\w+)"', page) == ["removed", "added"]


def test_links_to_articles_become_addresses(build):
    assert 'href="/Runebook/articles/second/#a-section"' in build(f"{ARTICLE}\n[x](second.md#a-section)\n")


def test_search_covers_articles_and_topics(build, workspace):
    build()
    index = json.loads(next(workspace.output.glob("assets/search.*.json")).read_text(encoding="utf-8"))
    assert [item["name"] for item in index["Articles"]] == ["The first one", "The second one"]
    assert [item["hint"] for item in index["Topics"]] == ["1 article", "2 articles"]
