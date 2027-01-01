"""Where things live. Every other module asks here instead of building paths itself."""

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Project:
    root: Path

    @property
    def catalog(self) -> Path:
        return self.root / "runebook.yaml"

    @property
    def articles(self) -> Path:
        return self.root / "articles"

    @property
    def design_system(self) -> Path:
        return self.root / "design-system"

    @property
    def theme(self) -> Path:
        return self.root / "theme"

    @property
    def output(self) -> Path:
        return self.root / "dist"

    def relative(self, path: Path) -> str:
        return path.relative_to(self.root).as_posix()
