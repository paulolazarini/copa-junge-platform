import os
import re

files = [
    'index.html',
    'scout.html',
    'scout/index.html',
    'player/index.html',
    'match.html',
    'ranking-oficial.html',
    'wrapped.html',
    'admin.html',
]

print("=== AUDITORIA DE HEADERS E DESIGN SYSTEM ===")
for f in files:
    if not os.path.exists(f):
        print(f"MISSING: {f}")
        continue
    with open(f, 'r', encoding='utf-8') as fh:
        content = fh.read()

    header_match = re.search(r'<header[^>]*class=["\']([^"\']+)["\']', content)
    h_class = header_match.group(1) if header_match else "NENHUM HEADER"
    has_portal_header = "portal-header" in h_class
    has_ds_css = "styles/design-system.css" in content
    has_dash_css = "styles/dashboard.css" in content
    has_cjl_logo = "CJL-logo-color-s1.png" in content
    has_auth_btn = "auth-nav-btn" in content
    has_season_picker = "portal-season" in content

    print(f"\n[{f}]")
    print(f"  Header class: {h_class}")
    print(f"  portal-header: {has_portal_header}")
    print(f"  design-system.css: {has_ds_css} | dashboard.css: {has_dash_css}")
    print(f"  logo: {has_cjl_logo} | auth_btn: {has_auth_btn} | season_picker: {has_season_picker}")
