#!/usr/bin/env python3
import os
import re

HEADER_TEMPLATE = """<header class="portal-header">
  <div class="shell portal-bar">
    <a class="portal-brand" href="/?tab=ranking" aria-label="Copa Junge · início"><img class="portal-logo" src="/assets/CJL-logo-color-s1.png" alt="CJ"><span><strong class="font-display">Copa Junge</strong><span class="portal-kicker">A casa dos bagres</span></span></a>
    <div class="portal-context-switcher" role="group" aria-label="Competição">
      <button class="portal-context-option" data-competition-context="league" type="button" aria-pressed="false">CJ League</button>
      <button class="portal-context-option" data-competition-context="tournament" type="button" aria-pressed="false">Copa Junge</button>
    </div>
    <div class="portal-season-control"><label><span class="sr-only">Temporada ou edição</span><select id="portal-season" class="input" disabled><option>Carregando temporadas…</option></select></label><span id="portal-season-status" class="portal-status">—</span></div>
    <nav class="portal-utilities" aria-label="Ferramentas">
      <div class="portal-menu">
        <button class="portal-menu-toggle" type="button" aria-expanded="false" aria-controls="portal-cj7-menu">CJ7 <span aria-hidden="true">▾</span></button>
        <div class="portal-menu-panel" id="portal-cj7-menu" hidden>
          <a class="portal-menu-item" data-portal-tab="cj7" href="/?tab=cj7">Hub CJ7</a>
          <a class="portal-menu-item" href="/scout">Scout CJ7</a>
          <a class="portal-menu-item" href="/ranking-oficial">Power Ranking</a>
        </div>
      </div>
      <div class="portal-menu">
        <button class="portal-menu-toggle" type="button" aria-expanded="false" aria-controls="portal-more-menu">Mais <span aria-hidden="true">▾</span></button>
        <div class="portal-menu-panel" id="portal-more-menu" hidden>
          <a class="portal-menu-item" data-portal-tab="cj6" href="/?tab=cj6">Hub CJ6</a>
          <a class="portal-menu-item" href="/player">Perfil de Jogador</a>
          <a class="portal-menu-item" href="/wrapped">Wrapped</a>
          <a class="portal-menu-item" href="/admin">Admin</a>
        </div>
      </div>
      <button class="text-button" id="auth-nav-btn" type="button" onclick="if(typeof openAuthModal==='function')openAuthModal();else{const url=new URL('/?auth=true',location.origin);const season=document.getElementById('portal-season')?.value;if(season)url.searchParams.set('season',season);location.href=url;}">Entrar</button>
      <div class="portal-user-chip" id="user-nav-chip" style="display:none; align-items:center; gap:6px; background:rgba(255,85,0,0.1); border:1px solid rgba(255,85,0,0.3); padding:4px 10px; border-radius:20px; font-size:11px; color:var(--status-success);">
        <span aria-hidden="true" style="width:6px; height:6px; border-radius:50%; background:var(--status-success);"></span>
        <span id="user-nav-email"></span>
        <button class="portal-logout" type="button" aria-label="Sair da conta" onclick="if(typeof logoutSupabase==='function')logoutSupabase();else{try{localStorage.removeItem('cj7_supabase_auth_session');location.reload();}catch(e){}}">✕</button>
      </div>
    </nav>
  </div>
  <nav class="shell portal-nav" aria-label="Áreas da competição">
    <div class="portal-nav-group portal-nav-group-league" role="group" aria-label="CJ League">
      <span class="portal-nav-label portal-nav-label-league" aria-hidden="true">CJ League</span>
      <a class="portal-tab" data-portal-tab="ranking" href="/?tab=ranking">Ranking</a>
      <a class="portal-tab" data-portal-tab="destaques" href="/?tab=destaques">Destaques</a>
      <a class="portal-tab" data-portal-tab="global-stats" href="/?tab=global-stats">Stats Globais</a>
      <a class="portal-tab" data-portal-tab="community" href="/?tab=community">Tendências</a>
    </div>
    <span class="portal-nav-divider" aria-hidden="true"></span>
    <div class="portal-nav-group portal-nav-group-tournament" role="group" aria-label="Copa Junge">
      <span class="portal-nav-label portal-nav-label-tournament" aria-hidden="true">Copa Junge</span>
      <a class="portal-tab" data-portal-tab="grupos-playoffs" href="/?tab=grupos-playoffs">Classificação &amp; Playoffs</a>
      <a class="portal-tab" data-portal-tab="matches" href="/?tab=matches">Partidas &amp; Clipes</a>
      <a class="portal-tab" data-portal-tab="pickem" href="/?tab=pickem">Pick’em CJ6</a>
      <a class="portal-tab" data-portal-tab="draft" href="/?tab=draft">Simulador de Draft</a>
    </div>
  </nav>
  <script type="module" src="/modules/portal-header.js"></script>
</header>"""

FILES = [
    "index.html",
    "admin.html",
    "match.html",
    "player/index.html",
    "ranking-oficial.html",
    "scout.html",
    "scout/index.html",
    "fantasy/index.html",
    "wrapped.html",
]

HEADER_PATTERN = re.compile(r'<header class="portal-header">.*?</header>', re.DOTALL)


def update_file(filepath):
    if not os.path.exists(filepath):
        raise FileNotFoundError(filepath)
    with open(filepath, encoding="utf-8") as source:
        content = source.read()
    updated, count = HEADER_PATTERN.subn(HEADER_TEMPLATE, content, count=1)
    if count != 1:
        raise ValueError(f"Expected one portal header in {filepath}; found {count}")
    if updated != content:
        with open(filepath, "w", encoding="utf-8") as target:
            target.write(updated)
        print(f"Updated header in {filepath}")
    else:
        print(f"Header already current in {filepath}")


for file in FILES:
    update_file(file)

print("Done unifying portal headers.")
