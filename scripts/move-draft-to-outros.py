#!/usr/bin/env python3
"""Move o link do Simulador CJ7 (Draft) do menu Comunidade para o menu Outros/CJ7."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

html_files = [
    "index.html",
    "player/index.html",
    "ranking-oficial.html",
    "fantasy/index.html",
    "original.html",
    "scout.html",
    "scout/index.html",
    "v.html",
    "v/index.html",
    "antes-compartilhamento.html",
    "historico.html",
    "admin.html",
    "stats/index.html",
    "design-system/index.html",
    "conta/index.html",
    "match.html",
    "preferencias.html",
    "rifas.html",
    "rifas/index.html",
    "times/index.html",
    "suporte/index.html",
    "wrapped.html",
    "apostuca/index.html",
]

DRAFT_LINK = '<a class="portal-menu-item" data-portal-tab="draft" href="/?tab=draft&amp;season=COPA_JUNGE_7">Simulador CJ7</a>'

modified_count = 0

for rel_path in html_files:
    file_path = ROOT / rel_path
    if not file_path.exists():
        continue
    content = file_path.read_text(encoding="utf-8")
    original = content

    # 1. Remover draft de portal-community-menu se estiver lá
    def remove_draft_from_community(match):
        block = match.group(0)
        # remove the draft link line or element
        block_cleaned = re.sub(
            r'\s*<a class="portal-menu-item"[^>]*data-portal-tab="draft"[^>]*>.*?</a>',
            '',
            block
        )
        return block_cleaned

    content = re.sub(
        r'<div[^>]*id="portal-community-menu"[^>]*>[\s\S]*?</div>',
        remove_draft_from_community,
        content
    )

    # 2. Inserir draft em portal-cj7-menu se não estiver lá
    def insert_draft_into_cj7(match):
        block = match.group(0)
        if 'data-portal-tab="draft"' in block:
            return block
        # Inserir após Hub CJ7 se existir, senão no início do painel
        hub_match = re.search(r'(<a[^>]*data-portal-tab="cj7"[^>]*>.*?</a>)', block)
        if hub_match:
            end_pos = hub_match.end()
            indent = "          "
            block = block[:end_pos] + f"\n{indent}{DRAFT_LINK}" + block[end_pos:]
        else:
            panel_tag_match = re.search(r'(<div[^>]*id="portal-cj7-menu"[^>]*>)', block)
            if panel_tag_match:
                end_pos = panel_tag_match.end()
                indent = "          "
                block = block[:end_pos] + f"\n{indent}{DRAFT_LINK}" + block[end_pos:]
        return block

    content = re.sub(
        r'<div[^>]*id="portal-cj7-menu"[^>]*>[\s\S]*?</div>',
        insert_draft_into_cj7,
        content
    )

    if content != original:
        file_path.write_text(content, encoding="utf-8")
        modified_count += 1
        print(f"Atualizado: {rel_path}")

print(f"Total de arquivos atualizados: {modified_count}")
