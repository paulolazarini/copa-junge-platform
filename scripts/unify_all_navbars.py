import os
import re

BASE_DIR = "/Users/paulolazarini/Desktop/simulador-cj"

PORTAL_HEADER_TEMPLATE = """<header class="portal-header">
  <div class="shell portal-bar">
    <a class="portal-brand" href="/" aria-label="Copa Junge · início"><img class="portal-logo" src="/assets/CJL-logo-color-s1.png" onerror="this.src='/assets/images/CJL-logo-color-s1.png'; this.onerror=null;" alt="CJ"><span><strong class="font-display">Copa Junge</strong><span class="portal-kicker">A casa dos bagres</span></span></a>
    <div class="portal-season-control"><label><span class="sr-only">Temporada</span><select id="portal-season" class="input" onchange="window.location.href='/?season='+this.value"><option value="SEASON_2" selected>Season 2</option><option value="SEASON_1">Season 1</option><option value="COPA_JUNGE_6">Copa Junge 6</option><option value="CJ5">Copa Junge 5</option><option value="SEASON_0">Season 0</option><option value="COPA_JUNGE_7">Copa Junge 7</option></select></label><span id="portal-season-status" class="portal-status">Ativa</span></div>
    <nav class="portal-utilities" aria-label="Ferramentas">
      <a href="/scout"{scout_style}>Scout CJ7</a>
      <a href="/player"{player_style} onclick="if(window.PlayerProfile){event.preventDefault();window.PlayerProfile.openModal('umone1');}">Perfil de Jogador</a>
      <button class="text-button" id="auth-nav-btn" type="button" onclick="if(typeof openAuthModal==='function')openAuthModal();else window.location.href='/?auth=true';">Entrar</button>
      <div id="user-nav-chip" style="display:none; align-items:center; gap:6px; background:rgba(255,85,0,0.1); border:1px solid rgba(255,85,0,0.3); padding:4px 10px; border-radius:20px; font-size:11px; color:var(--lime);">
        <span style="width:6px; height:6px; border-radius:50%; background:var(--lime);"></span>
        <span id="user-nav-email"></span>
        <button type="button" onclick="if(typeof logoutSupabase==='function')logoutSupabase();else{try{localStorage.removeItem('cj7_supabase_auth_session');location.reload();}catch(e){}}" style="background:none; border:none; color:var(--muted); cursor:pointer; font-size:11px; padding:0 2px;" title="Sair da conta">✕</button>
      </div>
    </nav>
  </div>
  <nav class="shell portal-nav" aria-label="Áreas da competição">
    <button type="button" class="portal-tab" data-portal-tab="ranking" aria-pressed="{is_ranking}" onclick="window.location.href='/?tab=ranking'">Ranking</button>
    <button type="button" class="portal-tab" data-portal-tab="destaques" aria-pressed="{is_destaques}" onclick="window.location.href='/?tab=destaques'">Destaques</button>
    <button type="button" class="portal-tab" data-portal-tab="global-stats" aria-pressed="{is_global_stats}" onclick="window.location.href='/?tab=global-stats'">Stats Globais</button>
    <button type="button" class="portal-tab" data-portal-tab="ranking-oficial" aria-pressed="{is_ranking_oficial}" onclick="window.location.href='/ranking-oficial'">Ranking Oficial</button>
    <button type="button" class="portal-tab" data-portal-tab="wrapped" aria-pressed="{is_wrapped}" onclick="window.location.href='/wrapped'">CJ Wrapped 🎁</button>
    <button type="button" class="portal-tab" data-portal-tab="pickem" aria-pressed="{is_pickem}" onclick="window.location.href='/?tab=pickem'">Pick’em</button>
    <button type="button" class="portal-tab" data-portal-tab="draft" aria-pressed="{is_draft}" onclick="window.location.href='/?tab=draft'">Simulador de Draft</button>
    <button type="button" class="portal-tab" data-portal-tab="community" aria-pressed="{is_community}" onclick="window.location.href='/?tab=community'">Tendências</button>
  </nav>
</header>"""

CSS_INJECTION = """<link rel="icon" href="/assets/favicon.ico">
<link rel="stylesheet" href="/styles/design-system.css">
<link rel="stylesheet" href="/styles/dashboard.css">
"""

def make_header(active_page=""):
    scout_s = ' style="color:var(--color-faceit-orange, #FF5500); font-weight:700;"' if active_page == 'scout' else ''
    player_s = ' style="color:var(--color-faceit-orange, #FF5500); font-weight:700;"' if active_page == 'player' else ''
    
    hdr = PORTAL_HEADER_TEMPLATE
    replacements = {
        "{scout_style}": scout_s,
        "{player_style}": player_s,
        "{is_ranking}": "true" if active_page == "ranking" else "false",
        "{is_destaques}": "true" if active_page == "destaques" else "false",
        "{is_global_stats}": "true" if active_page == "global-stats" else "false",
        "{is_ranking_oficial}": "true" if active_page == "ranking-oficial" else "false",
        "{is_wrapped}": "true" if active_page == "wrapped" else "false",
        "{is_pickem}": "true" if active_page == "pickem" else "false",
        "{is_draft}": "true" if active_page == "draft" else "false",
        "{is_community}": "true" if active_page == "community" else "false",
    }
    for k, v in replacements.items():
        hdr = hdr.replace(k, v)
    return hdr

# 2. Update player/index.html
def update_player():
    path = os.path.join(BASE_DIR, "player/index.html")
    with open(path, "r", encoding="utf-8") as f:
        html = f.read()

    if "styles/dashboard.css" not in html:
        html = html.replace('<link rel="stylesheet" href="/styles/design-system.css">', f'{CSS_INJECTION}')

    # Replace old header
    old_h = re.search(r'<header[^>]*>.*?</header>', html, re.DOTALL)
    if old_h:
        header_markup = make_header("player")
        html = html[:old_h.start()] + header_markup + html[old_h.end():]

    # Ensure player selector is inside main container if lost
    if '<select id="player-selector"' not in html:
        subbar = """
    <div class="mb-6 flex items-center justify-between gap-4 p-4 rounded-xl border border-[#2D2D3D] bg-[#13131A]">
      <div class="flex items-center gap-3">
        <span class="text-xs font-bold uppercase tracking-wider text-gray-400">Selecionar Atleta:</span>
        <select id="player-selector" class="input">
          <option value="">Carregando atletas...</option>
        </select>
      </div>
      <a href="/" class="btn-secondary text-xs px-3 py-1.5 border border-[#2D2D3D] rounded-lg text-gray-300 hover:text-white hover:bg-[#1F1F2E] transition-colors">← Voltar ao Ranking</a>
    </div>
"""
        html = html.replace('<main class="max-w-6xl mx-auto px-4 py-8">', f'<main class="max-w-6xl mx-auto px-4 py-8">\n{subbar}')

    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    print("player/index.html updated!")

# 3. Update ranking-oficial.html, match.html, wrapped.html, admin.html
def update_other_screens():
    screens = {
        "match.html": "match",
        "ranking-oficial.html": "ranking-oficial",
        "wrapped.html": "wrapped",
        "admin.html": "admin",
        "scout.html": "scout",
        "scout/index.html": "scout"
    }

    for rel_path, tag in screens.items():
        full_p = os.path.join(BASE_DIR, rel_path)
        if not os.path.exists(full_p):
            continue
        with open(full_p, "r", encoding="utf-8") as f:
            html = f.read()

        if "styles/design-system.css" not in html or "styles/dashboard.css" not in html:
            html = html.replace("</head>", f"{CSS_INJECTION}\n</head>")

        old_h = re.search(r'<header class=["\'](?:portal-header|header|topbar)[^"\']*["\']>.*?</header>', html, re.DOTALL)
        if old_h:
            header_markup = make_header(tag)
            html = html[:old_h.start()] + header_markup + html[old_h.end():]

        with open(full_p, "w", encoding="utf-8") as f:
            f.write(html)
        print(f"{rel_path} updated!")

update_player()
update_other_screens()
print("All screens updated with unified navbar successfully!")
