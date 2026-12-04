#!/usr/bin/env python3
"""Baixa os ícones Icons8 da família ios7 em formato PNG e gera assets locais e catálogo JSON."""

import urllib.request
import ssl
from pathlib import Path
import json

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

ROOT = Path(__file__).resolve().parents[1]
ICONS_DIR = ROOT / "assets/icons/icons8"
ICONS_DIR.mkdir(parents=True, exist_ok=True)

ICONS_MAP = {
    "trophy": {"id": "2073", "name": "Trophy"},
    "swords": {"id": "59335", "name": "Battle"},
    "git-branch": {"id": "34973", "name": "Tournament"},
    "list-checks": {"id": "3979", "name": "Checklist"},
    "users-round": {"id": "11168", "name": "People"},
    "user-round": {"id": "23264", "name": "User"},
    "rotate-ccw-clock": {"id": "58761", "name": "Activity History"},
    "chevron-down": {"id": "40026", "name": "Chevron Down"},
    "bell": {"id": "11642", "name": "Notification"},
    "chart-column": {"id": "15", "name": "Bar Chart"},
    "clipboard-list": {"id": "11698", "name": "Clipboard"},
    "messages-square": {"id": "11167", "name": "Comments"},
    "shield": {"id": "852", "name": "Shield"},
    "target": {"id": "1304", "name": "Target"},
    "star": {"id": "104", "name": "Star"},
    "star-filled": {"id": "39070", "name": "Star Filled"},
    "swap": {"id": "24864", "name": "Swap"},
    "more": {"id": "12579", "name": "More"}
}

catalog = {}

for name, meta in ICONS_MAP.items():
    icon_id = meta["id"]
    png_url = f"https://img.icons8.com/?id={icon_id}&format=png&size=48"
    local_path = ICONS_DIR / f"{name}.png"
    
    print(f"Baixando {name} (ID {icon_id})...")
    req = urllib.request.Request(
        png_url,
        headers={"User-Agent": "Mozilla/5.0 (CopaJunge-CJ008/1.0)"}
    )
    with urllib.request.urlopen(req, context=ctx) as resp, open(local_path, "wb") as f:
        f.write(resp.read())
        
    catalog[name] = {
        "id": icon_id,
        "name": meta["name"],
        "platform": "ios7",
        "url": png_url,
        "local": f"/assets/icons/icons8/{name}.png"
    }

with open(ROOT / "assets/icons/icons8/catalog.json", "w", encoding="utf-8") as f:
    json.dump({"platform": "ios7", "icons": catalog}, f, indent=2)

print("Icons8 assets prontos com sucesso!")
