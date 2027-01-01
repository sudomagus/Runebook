"""Reads the vendored AUI design system: which components exist, and the CSS each one needs.

A component is a folder under design-system/components. Its classes share one prefix
(`ui-cwc`, `ui-cwc__row`), and that prefix is how a page finds the stylesheets it needs.
"""

import re
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

_CLASS = re.compile(r"\.(ui-[a-z]+(?:__[a-z0-9-]+|--[a-z0-9-]+)*)")
_PREFIX_IN_MARKUP = re.compile(r"\bui-[a-z]+")


@dataclass(frozen=True)
class Component:
    name: str
    folder: Path

    @cached_property
    def css(self) -> str:
        return (self.folder / f"{self.name}.css").read_text(encoding="utf-8")

    @cached_property
    def classes(self) -> set[str]:
        return set(_CLASS.findall(self.css))

    @cached_property
    def figure_classes(self) -> set[str]:
        """Classes an article may use: the styled ones, and unstyled ones the example relies on."""
        in_example = re.findall(r"ui-[a-z]+(?:__[a-z0-9-]+)*", self.example.read_text(encoding="utf-8"))
        return self.classes | set(in_example)

    @cached_property
    def prefix(self) -> str:
        """`ui-cwc` for ContextWindow: the first class its stylesheet styles."""
        return _CLASS.search(self.css)[1].split("__")[0]

    @property
    def example(self) -> Path:
        return self.folder / "example.html"

    @property
    def is_figure(self) -> bool:
        """Components with an example can be used in articles. The rest only style the site."""
        return self.example.exists()

    @cached_property
    def readme(self) -> str:
        return (self.folder / "README.md").read_text(encoding="utf-8")

    @property
    def summary(self) -> str:
        return self.readme.split("\n\n")[1]


class DesignSystem:
    def __init__(self, folder: Path):
        self.folder = folder
        self.tokens_css = (folder / "tokens.css").read_text(encoding="utf-8")
        self.components = [
            Component(path.name, path) for path in sorted((folder / "components").iterdir()) if path.is_dir()
        ]

    @cached_property
    def tokens(self) -> set[str]:
        return set(re.findall(r"(--[a-z0-9-]+)\s*:", self.tokens_css))

    @cached_property
    def figure_classes(self) -> set[str]:
        return set().union(*(c.figure_classes for c in self.components if c.is_figure))

    def used_in(self, markup: str) -> list[Component]:
        """The components whose classes appear in some HTML, template or script."""
        prefixes = set(_PREFIX_IN_MARKUP.findall(markup))
        return [component for component in self.components if component.prefix in prefixes]
