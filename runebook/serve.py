"""Serves the site locally under its real base path and rebuilds it when a source has changed."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock

from runebook.build import build_site
from runebook.checks import check_project
from runebook.project import Project


class _Site:
    """Builds on demand: before a page is sent, never in the background."""

    def __init__(self, project: Project):
        self.project = project
        self.built_from = None
        self.base = "/"
        self.lock = Lock()

    def refresh(self) -> None:
        with self.lock:
            sources = self._newest_change()
            if sources == self.built_from:
                return
            catalog, issues = check_project(self.project)
            print(*issues, sep="\n") if issues else None
            if catalog:  # show the page even with issues, that is often how to understand them
                build_site(catalog, self.project)
                self.base = catalog.site.base_path
            self.built_from = sources

    def _newest_change(self) -> tuple[int, int]:
        project = self.project
        folders = (project.articles, project.theme, project.design_system)
        times = [path.stat().st_mtime_ns for folder in folders for path in folder.rglob("*")]
        return len(times), max(*times, project.catalog.stat().st_mtime_ns)


class _Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, site: _Site, **kwargs):
        self.site = site
        super().__init__(*args, directory=str(site.project.output), **kwargs)

    def do_GET(self) -> None:
        path = self.path.split("?")[0]
        if path.endswith("/"):
            self.site.refresh()
        if not path.startswith(self.site.base):
            self.send_response(302)
            self.send_header("Location", self.site.base)
            self.end_headers()
            return
        self.path = self.path[len(self.site.base) - 1 :]
        super().do_GET()

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args) -> None:
        pass


def serve(project: Project, port: int) -> None:
    site = _Site(project)
    site.refresh()
    with ThreadingHTTPServer(("127.0.0.1", port), partial(_Handler, site=site)) as server:
        print(f"http://localhost:{port}{site.base}  (Ctrl+C to stop)", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
