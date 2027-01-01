"""The command line: check, build, serve, components."""

import argparse
import sys
import time
from pathlib import Path

from runebook.build import build_site
from runebook.checks import check_project
from runebook.design_system import DesignSystem
from runebook.project import Project
from runebook.serve import serve


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="runebook", description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="project folder (default: the current one)")
    commands = parser.add_subparsers(required=True)

    check = commands.add_parser("check", help="check the catalog and the articles")
    check.add_argument("slugs", nargs="*", metavar="slug", help="only these articles")
    check.set_defaults(run=_check)

    build = commands.add_parser("build", help="check, then build the site into dist/")
    build.set_defaults(run=_build)

    preview = commands.add_parser("serve", help="preview the site, rebuilt when a file changes")
    preview.add_argument("--port", type=int, default=8000)
    preview.set_defaults(run=_serve)

    components = commands.add_parser("components", help="list the design system's figures, or show some")
    components.add_argument("names", nargs="*", metavar="name", help="print the states and the markup of these")
    components.set_defaults(run=_components)

    args = parser.parse_args(argv)
    return args.run(args, Project(args.root.resolve()))


def _check(args: argparse.Namespace, project: Project) -> int:
    started = time.perf_counter()
    catalog, issues = check_project(project, args.slugs)
    for issue in issues:
        print(issue)
    if issues:
        print(f"\n{len(issues)} to fix", file=sys.stderr)
        return 1
    count = len(args.slugs) or len(catalog.articles)
    print(f"Format is ready: {count} checked in {time.perf_counter() - started:.2f}s. Now review the content.")
    return 0


def _build(args: argparse.Namespace, project: Project) -> int:
    catalog, issues = check_project(project)
    if issues:
        print(*issues, sep="\n")
        return 1
    print(f"Built {len(catalog.articles)} articles into {project.relative(build_site(catalog, project))}/")
    return 0


def _serve(args: argparse.Namespace, project: Project) -> int:
    serve(project, args.port)
    return 0


def _components(args: argparse.Namespace, project: Project) -> int:
    figures = {c.name: c for c in DesignSystem(project.design_system).components if c.is_figure}
    if not args.names:
        for component in figures.values():
            print(f"{component.name:<18} {component.summary}")
        return 0
    for name in args.names:
        if name not in figures:
            print(f"No component '{name}'. Choose from: {', '.join(figures)}", file=sys.stderr)
            return 1
        print(figures[name].readme)
        print("## Markup\n")
        print(figures[name].example.read_text(encoding="utf-8"))
    return 0
