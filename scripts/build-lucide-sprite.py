#!/usr/bin/env python3
"""Build the site's small, pinned Lucide sprite from the checked-in source SVGs."""

from __future__ import annotations

import html
import xml.etree.ElementTree as ET
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/icons/lucide"
OUTPUT = ROOT / "assets/icons/lucide.svg"
ICON_NAMES = (
    "bell",
    "chart-column",
    "chevron-down",
    "clipboard-list",
    "messages-square",
    "shield",
    "target",
    "git-branch",
    "list-checks",
    "rotate-ccw-clock",
    "swords",
    "trophy",
    "user-round",
    "users-round",
)
SVG_NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG_NS)


def local_name(tag: str) -> str:
    return tag.split("}", 1)[-1]


def serialize_element(element: ET.Element) -> str:
    """Serialize SVG elements without an ``ns0`` prefix."""
    tag = local_name(element.tag)
    attributes = "".join(
        f' {html.escape(local_name(name), quote=True)}="{html.escape(value, quote=True)}"'
        for name, value in element.attrib.items()
    )
    if not list(element) and not (element.text or "").strip():
        return f"<{tag}{attributes} />"
    body = html.escape(element.text or "")
    body += "".join(serialize_element(child) for child in element)
    return f"<{tag}{attributes}>{body}</{tag}>"


def build() -> None:
    symbols = []
    for name in ICON_NAMES:
        source_path = SOURCE / f"{name}.svg"
        root = ET.parse(source_path).getroot()
        view_box = root.attrib.get("viewBox")
        if not view_box:
            raise ValueError(f"{source_path} must define viewBox")
        attrs = {
            key: value
            for key, value in root.attrib.items()
            if local_name(key) not in {"xmlns", "width", "height", "viewBox"}
        }
        attr_text = "".join(
            f' {html.escape(local_name(key), quote=True)}="{html.escape(value, quote=True)}"'
            for key, value in attrs.items()
        )
        body = "".join(serialize_element(child) for child in root)
        symbols.append(
            f'<symbol id="cj-icon-{name}" viewBox="{html.escape(view_box, quote=True)}"{attr_text}>{body}</symbol>'
        )

    OUTPUT.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true">\n'
        + "\n".join(symbols)
        + "\n</svg>\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    build()
