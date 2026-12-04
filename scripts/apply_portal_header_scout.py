import re

PORTAL_HEADER_HTML = """<header class="portal-header">
  <div class="shell portal-bar">
    <a class="portal-brand" href="/" aria-label="Copa Junge · início"><img class="portal-logo" src="/assets/CJL-logo-color-s1.png" onerror="this.src='/assets/images/CJL-logo-color-s1.png'; this.onerror=null;" alt="CJ"><span><strong class="font-display">Copa Junge</strong><span class="portal-kicker">A casa dos bagres</span></span></a>
    <div class="portal-season-control"><label><span class="sr-only">Temporada</span><select id="portal-season" class="input" onchange="window.location.href='/?season='+this.value"><option value="SEASON_2" selected>Season 2</option><option value="SEASON_1">Season 1</option><option value="COPA_JUNGE_6">Copa Junge 6</option><option value="CJ5">Copa Junge 5</option><option value="SEASON_0">Season 0</option><option value="COPA_JUNGE_7">Copa Junge 7</option></select></label><span id="portal-season-status" class="portal-status">Ativa</span></div>
    <nav class="portal-utilities" aria-label="Ferramentas"><a href="/scout" style="color:var(--color-faceit-orange, #FF5500); font-weight:700;">Scout CJ7</a><a href="/player" onclick="if(window.PlayerProfile){event.preventDefault();window.PlayerProfile.openModal('umone1');}">Perfil de Jogador</a>
      <button class="text-button" id="auth-nav-btn" type="button" onclick="openAuthModal()">Entrar</button>
      <div id="user-nav-chip" style="display:none; align-items:center; gap:6px; background:rgba(255,85,0,0.1); border:1px solid rgba(255,85,0,0.3); padding:4px 10px; border-radius:20px; font-size:11px; color:var(--lime);">
        <span style="width:6px; height:6px; border-radius:50%; background:var(--lime);"></span>
        <span id="user-nav-email"></span>
        <button type="button" onclick="logoutSupabase()" style="background:none; border:none; color:var(--muted); cursor:pointer; font-size:11px; padding:0 2px;" title="Sair da conta">✕</button>
      </div>
    </nav>
  </div>
  <nav class="shell portal-nav" aria-label="Áreas da competição">
    <button type="button" class="portal-tab" data-portal-tab="ranking" aria-pressed="false" onclick="window.location.href='/?tab=ranking'">Ranking</button>
    <button type="button" class="portal-tab" data-portal-tab="destaques" aria-pressed="false" onclick="window.location.href='/?tab=destaques'">Destaques</button>
    <button type="button" class="portal-tab" data-portal-tab="global-stats" aria-pressed="false" onclick="window.location.href='/?tab=global-stats'">Stats Globais</button>
    <button type="button" class="portal-tab" disabled title="Módulo em desenvolvimento">Grupos &amp; Playoffs</button>
    <button type="button" class="portal-tab" disabled title="Módulo em desenvolvimento">Partidas &amp; Clipes</button>
    <button type="button" class="portal-tab" data-portal-tab="pickem" aria-pressed="false" onclick="window.location.href='/?tab=pickem'">Pick’em</button>
    <button type="button" class="portal-tab" data-portal-tab="draft" aria-pressed="false" onclick="window.location.href='/?tab=draft'">Simulador de Draft</button>
    <button type="button" class="portal-tab" data-portal-tab="community" aria-pressed="false" onclick="window.location.href='/?tab=community'">Tendências</button>
  </nav>
</header>"""

HERO_BAR_HTML = """<main class="shell">
  <section class="hero">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px; margin-bottom:14px;">
      <div class="brand-group">
        <span class="brand-badge">CJ7 Scout</span>
        <h1 class="brand-title" style="margin:0;">Dossiê Completo dos Jogadores</h1>
      </div>
      <div class="header-actions">
        <a href="/" class="nav-btn">🎲 Simulador Draft</a>
        <button class="nav-btn primary" onclick="openMapTeamPlanner()">🗺️ Map Pool & Equipes</button>
      </div>
    </div>"""

AUTH_AND_SEASON_JS = """
// Sincronização de Temporadas & Autenticação Supabase
const AUTH_SESSION_KEY = 'cj7_supabase_auth_session';
let currentAuthUser = null;

function checkAuthNav() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (raw) {
      const session = JSON.parse(raw);
      if (session?.user) {
        currentAuthUser = session.user;
      }
    }
  } catch (e) {}
  updateAuthNav();
}

function updateAuthNav() {
  const authBtn = document.getElementById('auth-nav-btn');
  const userChip = document.getElementById('user-nav-chip');
  const userEmail = document.getElementById('user-nav-email');
  if (!authBtn || !userChip || !userEmail) return;

  if (currentAuthUser) {
    authBtn.style.display = 'none';
    userChip.style.display = 'inline-flex';
    userEmail.textContent = currentAuthUser.email ? currentAuthUser.email.split('@')[0] : 'Conta';
  } else {
    authBtn.style.display = 'inline-block';
    userChip.style.display = 'none';
  }
}

function logoutSupabase() {
  currentAuthUser = null;
  try { localStorage.removeItem(AUTH_SESSION_KEY); } catch (e) {}
  updateAuthNav();
}

function openAuthModal() {
  window.location.href = '/?auth=true';
}

async function loadPortalSeasons() {
  try {
    const res = await fetch('/api/seasons');
    if (!res.ok) return;
    const json = await res.json();
    if (json.success && json.seasons) {
      const sel = document.getElementById('portal-season');
      const statusSpan = document.getElementById('portal-season-status');
      if (!sel) return;
      sel.innerHTML = '';
      const list = Object.entries(json.seasons).sort((a,b) => (a[1].order ?? 99) - (b[1].order ?? 99));
      for (const [key, s] of list) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = s.name;
        if (s.status === 'active' && !sel.value) {
          opt.selected = true;
          if (statusSpan) {
            statusSpan.textContent = 'Ativa';
            statusSpan.className = 'portal-status';
          }
        }
        sel.appendChild(opt);
      }
    }
  } catch (err) {}
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    checkAuthNav();
    loadPortalSeasons();
  });
} else {
  checkAuthNav();
  loadPortalSeasons();
}
"""

def process_file(path):
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # Add design system links in head if missing
    if "styles/design-system.css" not in content:
        content = content.replace("</head>", '<link rel="icon" href="/assets/favicon.ico">\n<link rel="stylesheet" href="/styles/design-system.css">\n<link rel="stylesheet" href="/styles/dashboard.css">\n</head>')
        print(f"Added CSS links to {path}")

    # Replace any header with PORTAL_HEADER_HTML
    content = re.sub(r'<header class=\"(?:topbar|header|portal-header)\">.*?</header>', PORTAL_HEADER_HTML, content, flags=re.DOTALL)
    print(f"Replaced header in {path}")

    # Remove any extra rules-dialog before main
    content = re.sub(r'<dialog id=\"rules-dialog\".*?</dialog>', '', content, flags=re.DOTALL)

    # Ensure hero bar has Scout badge, title and buttons
    if 'Dossiê Completo dos Jogadores' not in content:
        content = content.replace('<main class="shell">\n  <section class="hero">', HERO_BAR_HTML)
        print(f"Added hero bar in {path}")

    # Ensure script at the bottom
    if "loadPortalSeasons" not in content:
        content = content.replace("</body>", f"<script>\n{AUTH_AND_SEASON_JS}\n</script>\n</body>")
        print(f"Added JS to {path}")

    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Done: {path}")

process_file("/Users/paulolazarini/Desktop/simulador-cj/scout.html")
process_file("/Users/paulolazarini/Desktop/simulador-cj/scout/index.html")
