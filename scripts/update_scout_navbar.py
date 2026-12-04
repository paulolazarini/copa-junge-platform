import os
import re

TOPBAR_CSS = """/* TOPBAR (Identico ao index.html) */
.topbar {
  border-bottom: 1px solid var(--line);
  background: rgba(15, 17, 21, 0.95);
  backdrop-filter: blur(16px);
  position: sticky;
  top: 0;
  z-index: 100;
}
.topbar-inner { min-height: 88px; display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.brand { display: flex; align-items: center; gap: 18px; text-decoration: none; color: inherit; }
.brand-word { color: var(--coral); font-size: 34px; font-weight: 900; letter-spacing: -3px; line-height: 1; }
.brand-caption { border-left: 1px solid var(--line); padding-left: 18px; font-size: 11px; font-weight: 600; letter-spacing: 1.8px; line-height: 1.7; text-transform: uppercase; }
.brand-caption span { display: block; color: var(--muted); letter-spacing: 1px; font-size: 10px; }
.topnav { display: flex; align-items: center; gap: 28px; color: var(--muted); font-size: 13px; }
.topnav a { text-decoration: none; color: inherit; transition: color .18s; }
.topnav a:hover { color: var(--text); }
.text-button { border: 1px solid var(--line); background: transparent; border-radius: 8px; padding: 10px 16px; font-size: 12px; font-weight: 600; transition: background .18s, border-color .18s; cursor: pointer; color: inherit; font-family: inherit; }
.text-button:hover { background: var(--raised); border-color: var(--muted); }

/* Dialog Styles */
dialog#rules-dialog {
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text);
  padding: 28px;
  width: min(540px, calc(100% - 32px));
  box-shadow: var(--shadow-lg);
  margin: auto;
}
dialog#rules-dialog::backdrop {
  background: rgba(0,0,0,.7);
  backdrop-filter: blur(4px);
}
dialog#rules-dialog .dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 18px;
}
dialog#rules-dialog .dialog-actions {
  margin-top: 24px;
  text-align: right;
}
dialog#rules-dialog ol {
  padding-left: 20px;
  margin: 14px 0;
}
dialog#rules-dialog li {
  margin-bottom: 8px;
}

@media (max-width: 800px) {
  .topnav a { display: none; }
}
@media (max-width: 560px) {
  .topbar-inner { min-height: 74px; gap: 12px; }
  .brand { gap: 12px; }
  .brand-word { font-size: 30px; }
  .brand-caption { padding-left: 12px; font-size: 9px; letter-spacing: 1.1px; }
  .brand-caption span { font-size: 8px; letter-spacing: .7px; }
  .topnav { gap: 0; }
  .topnav .text-button { font-size: 10px; padding: 9px 11px; min-height: 44px; }
}
@media (max-width: 360px) {
  .brand-caption { font-size: 8px; padding-left: 8px; }
  .brand { gap: 8px; }
  .brand-caption span { font-size: 7px; }
  .topnav .text-button { padding: 8px; }
}
"""

TOPBAR_HTML = """<header class="topbar">
  <div class="shell topbar-inner">
    <a class="brand" href="/" aria-label="CJ7 — início">
      <span class="brand-word">CJ7</span>
      <span class="brand-caption">Copa Junge<span>Edição 07 · Draft oficial</span></span>
    </a>
    <nav class="topnav" aria-label="Navegação principal">
      <a id="players-nav" href="/#jogadores">Jogadores</a><a id="teams-nav" href="/#equipes">Equipes</a><a href="/#tendencias">Tendências</a><a href="/scout" style="color:var(--coral); font-weight:700;">Scout CJ7</a>
      <button class="text-button" id="auth-nav-btn" type="button" onclick="openAuthModal()">Entrar</button>
      <div id="user-nav-chip" style="display:none; align-items:center; gap:6px; background:rgba(212,245,138,0.1); border:1px solid rgba(212,245,138,0.3); padding:4px 10px; border-radius:20px; font-size:11px; color:var(--lime);">
        <span style="width:6px; height:6px; border-radius:50%; background:var(--lime);"></span>
        <span id="user-nav-email"></span>
        <button type="button" onclick="logoutSupabase()" style="background:none; border:none; color:var(--muted); cursor:pointer; font-size:11px; padding:0 2px;" title="Sair da conta">✕</button>
      </div>
      <button class="text-button" type="button" onclick="document.getElementById('rules-dialog').showModal()">Como funciona</button>
    </nav>
  </div>
</header>

<dialog id="rules-dialog" aria-labelledby="rules-title">
  <div class="dialog-header">
    <h2 id="rules-title">Como funciona</h2>
    <form method="dialog"><button class="text-button" type="submit">Fechar</button></form>
  </div>
  <p>Cada equipe começa com um capitão e escolhe quatro jogadores para completar seu elenco.</p>
  <ol>
    <li><strong>Rodada 1 · Pote 1.</strong> Escolha entre sorteio ponderado pelo PR do capitão, favorecendo os menores valores, ou uma ordem definida manualmente.</li>
    <li><strong>Rodada 2 · Pote 5.</strong> A menor soma de PR tem a primeira escolha.</li>
    <li><strong>Rodadas 3 e 4 · Potão.</strong> Escolha entre os potes 2, 3 e 4. A ordem é recalculada por menor soma de PR no início de cada rodada.</li>
  </ol>
  <p>PR é o valor usado para equilibrar as equipes. Cada jogador pode ser escolhido apenas uma vez.</p>
  <form method="dialog" class="dialog-actions"><button class="nav-btn primary" type="submit" style="padding:10px 18px;">Entendi, vamos jogar</button></form>
</dialog>"""

HERO_HEADER_SUBBAR = """<main class="shell">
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

AUTH_JS = """
// Supabase Auth Integration (Unificado com index.html)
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', checkAuthNav);
} else {
  checkAuthNav();
}
"""

def update_file(path):
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # 1. Insert TOPBAR_CSS right after /* HEADER */ comment or before .brand-group
    if "/* TOPBAR (Identico ao index.html) */" not in content:
        content = content.replace("/* HEADER */", f"/* HEADER */\n{TOPBAR_CSS}")

    # 2. Replace <header class="header">...</header>
    old_header_pattern = re.compile(r'<header class="header">.*?</header>', re.DOTALL)
    if old_header_pattern.search(content):
        content = old_header_pattern.sub(TOPBAR_HTML, content)
        print(f"Replaced old header in {path}")

    # 3. Insert subbar in hero
    old_hero = '<main class="shell">\n  <section class="hero">'
    if old_hero in content and 'Dossiê Completo dos Jogadores' not in content[content.find(old_hero):content.find(old_hero)+500]:
        content = content.replace(old_hero, HERO_HEADER_SUBBAR)
        print(f"Added hero subbar in {path}")

    # 4. Insert AUTH_JS before </body>
    if "const AUTH_SESSION_KEY" not in content:
        content = content.replace("</body>", f"<script>\n{AUTH_JS}\n</script>\n</body>")
        print(f"Added auth js in {path}")

    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Successfully updated {path}")

update_file("/Users/paulolazarini/Desktop/simulador-cj/scout.html")
update_file("/Users/paulolazarini/Desktop/simulador-cj/scout/index.html")
