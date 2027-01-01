"""Writes files under names that contain a hash of their content, so browsers can cache them for good."""

import hashlib
from pathlib import Path, PurePosixPath


class Assets:
    def __init__(self, output: Path, base_path: str):
        self.folder = output / "assets"
        self.url = f"{base_path}assets/"
        self.folder.mkdir(parents=True)

    def add(self, name: str, content: str | bytes) -> str:
        """Stores one file and returns its address on the site."""
        data = content.encode() if isinstance(content, str) else content
        path = PurePosixPath(name)
        hashed = f"{path.stem}.{hashlib.sha256(data).hexdigest()[:10]}{path.suffix}"
        (self.folder / hashed).write_bytes(data)
        return self.url + hashed
