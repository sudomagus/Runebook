"""The one shape every check reports in."""

from dataclasses import dataclass


@dataclass(frozen=True, order=True)
class Issue:
    path: str
    line: int
    code: str
    message: str

    def __str__(self) -> str:
        return f"{self.path}:{self.line}  {self.code}  {self.message}"
