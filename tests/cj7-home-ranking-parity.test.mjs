import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cj7RankingRows, loadCj7Ranking, DEFAULT_RANKING_FILTERS} from '../src/lib/stats/ranking.mjs';
import {statsRows} from '../services/cj7-stats.mjs';
import {TABLE_PRIMARY_METRICS, format} from '../src/lib/stats/present.mjs';

const read = p => JSON.parse(readFileSync(new URL('../public' + p, import.meta.url)));
const src = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

test('Home "Classificação geral de jogadores" e /stats usam a mesma função compartilhada', () => {
  assert.match(src('components/home/HomeDashboard.tsx'), /Classificação geral de jogadores[\s\S]*<CJ7Ranking \/>/);
  assert.doesNotMatch(src('components/home/HomeDashboard.tsx'), /RankingTable/);
  assert.match(src('components/home/CJ7Ranking.tsx'), /cj7RankingRows\(/);
  assert.match(src('components/stats/StatsApp.tsx'), /cj7RankingRows\(data, f\)/);
});

test('Home e /stats?season=COPA_JUNGE_7 produzem stats idênticas (temporada atual)', async () => {
  const {dataset} = await loadCj7Ranking(async u => read(u));
  assert.equal(dataset.edition, 'COPA_JUNGE_7');
  const f = {...DEFAULT_RANKING_FILTERS};
  const statsView = statsRows(dataset, f);
  const homeView = cj7RankingRows(dataset);
  assert.equal(homeView.length, 30);
  const cells = rows => rows.map(r => [r.id, ...TABLE_PRIMARY_METRICS.map(k => format(r, k))]);
  assert.deepEqual(cells(homeView), cells(statsView));
  for (const sort of TABLE_PRIMARY_METRICS) {
    const g = {...f, sort};
    assert.deepEqual(cells(cj7RankingRows(dataset, g)), cells(statsRows(dataset, g)));
  }
});

test('Ticket 1/7: Home Portal aplica Hero modular, Hub lado a lado com prévia de picks dos Playoffs/Grupos, Bento 4 cards e Standings com coluna Status', () => {
  const dash = src('components/home/HomeDashboard.tsx');
  const hub = src('components/home/HomeHub.tsx');
  const standings = src('components/home/StandingsTable.tsx');

  // 1. Hero Banner Modular com gradiente radial, shell e CTAs canônicos
  assert.match(dash, /className="shell\b/);
  assert.match(dash, /radial-gradient\(circle at top right, rgba\(255, 85, 0, 0\.18\), transparent 60%\)/);
  assert.match(dash, /className="btn-primary\b/);
  assert.match(dash, /className="btn-secondary\b/);

  // 2. Hub do Usuário lado a lado (Pick'em à esquerda + Pastola à direita com campinho e prévia real dos picks)
  assert.match(hub, /lg:grid-cols-2[\s\S]*data-testid="home-hub"/);
  assert.match(hub, /testid="hub-pickem"/);
  assert.match(hub, /testid="hub-pastola"/);
  assert.match(hub, /po\.semifinal1[\s\S]*po\.semifinal2[\s\S]*po\.champion/);
  assert.match(hub, /Editar meus picks/);

  // 3. Bento Grid 4 cards com tabular-nums e dados reais
  assert.match(dash, /Partidas Disputadas/);
  assert.match(dash, /Rounds Jogados/);
  assert.match(dash, /Kills Confirmadas/);
  assert.match(dash, /Média Geral de ADR/);
  assert.match(dash, /tabular-nums/);

  // 4. Grid 8+4 e StandingsTable com coluna Status min-w-[155px] e chips sem quebra de linha
  assert.match(dash, /lg:col-span-8/);
  assert.match(dash, /lg:col-span-4/);
  assert.match(standings, /min-w-\[155px\]/);
  assert.match(standings, /whitespace-nowrap/);
  assert.match(standings, /chip chip-cyan/);

  // 5. Banner Drafter & Simulador
  assert.match(dash, /Simulador Tático &amp; Drafter da CJ7/);
});

test('Ticket 2/7: Classificação & Playoffs (/classificacao) possui coluna Status min-w-[155px], tabular-nums e árvore conectada dos Playoffs sem mocks', () => {
  const gp = src('components/home/GruposPlayoffs.tsx');
  const standings = src('components/home/StandingsTable.tsx');

  // 1. Tabela de Classificação com coluna Status min-w-[155px], whitespace-nowrap, tabular-nums e chips
  assert.match(standings, /min-w-\[155px\]/);
  assert.match(standings, /whitespace-nowrap/);
  assert.match(standings, /tabular-nums/);
  assert.match(standings, /playoffs-row/);
  assert.match(standings, /eliminated-row/);
  assert.match(standings, /Playoffs \(Seed \{row\.positionStart\}\)/);

  // 2. Chaveamento conectado dos Playoffs (Semifinais MD3 -> Grande Final MD3 -> Campeão) com dados reais
  assert.match(gp, /data-testid="playoffs-connected-tree"/);
  assert.match(gp, /cj7Standings\(\)/);
  assert.match(gp, /CJ7_PLAYOFFS/);
  assert.match(gp, /CAMPEÃO DA CJ7/);
  assert.match(gp, /btn-primary/);
  assert.match(gp, /btn-secondary/);
});

test('Ticket 3/7: Partidas & Rodadas (/partidas) aplica sub-abas por rodada + Playoffs, team-shield-box, chips canônicos, parciais de mapas e zero emojis', () => {
  const mv = src('components/home/MatchesView.tsx');
  const pe = src('components/home/PartidasExtras.tsx');

  // 1. Sub-abas de rodadas R1-R5 + Playoffs
  assert.match(mv, /className="sub-nav-bar"/);
  assert.match(mv, /sub-tab-btn/);
  assert.match(mv, /Playoffs \(MD3\)/);

  // 2. Cards de confrontos com team-shield-box, chips canônicos, tabular-nums e parciais M1 · M2
  assert.match(mv, /className="match-card"/);
  assert.match(mv, /className="team-shield-box"/);
  assert.match(mv, /chip chip-green[\s\S]*Homologado/);
  assert.match(mv, /chip chip-orange[\s\S]*Agendado/);
  assert.match(mv, /tabular-nums/);
  assert.match(mv, /M\$\{idx \+ 1\}/);

  // 3. Zero emojis e preservação de MatchOdds e PartidasClips
  assert.doesNotMatch(mv, /🎬/);
  assert.doesNotMatch(pe, /⭐|⏳/);
  assert.match(mv, /<MatchOdds\b/);
  assert.match(mv, /<PartidasClips\b/);
});

test('Ticket 5/7: Página de Time (/times) aplica pin-hero-card, sub-abas elenco/mapas/h2h, tabular-nums e zero emojis', () => {
  const td = src('components/times/TeamDossier.tsx');
  const to = src('components/home/TeamsOverview.tsx');
  const tc = src('components/times/TeamClips.tsx');

  // 1. Hero do Time (.pin-hero-card) com pin-img-frame, chips canônicos, título font-display e métricas rápidas
  assert.match(td, /className="pin-hero-card/);
  assert.match(td, /className="pin-img-frame"/);
  assert.match(td, /Pin Oficial CJ7/);
  assert.match(td, /font-display/);
  assert.match(td, /Capitão:/);
  assert.match(td, /Pontos:/);
  assert.match(td, /Campanha:/);
  assert.match(td, /Saldo de Rounds:/);
  assert.match(td, /Aproveitamento:/);

  // 2. Sub-abas com min-height 44px e white-space nowrap
  assert.match(td, /className="sub-nav-bar"/);
  assert.match(td, /sub-tab-btn/);
  assert.match(td, /Elenco Oficial \(5 Atletas\)/);
  assert.match(td, /Desempenho por Mapa/);
  assert.match(td, /Confrontos Diretos \(H2H\)/);

  // 3. Elenco oficial: cards dos 5 atletas com Rtg, KD, ADR, HS e tabular-nums
  assert.match(td, /data-testid="team-tab-elenco"/);
  assert.match(td, /card-item/);
  assert.match(td, /Rtg/);
  assert.match(td, /KD/);
  assert.match(td, /ADR/);
  assert.match(td, /HS/);
  assert.match(td, /tabular-nums/);

  // 4. Desempenho por Mapa: Win Rate em font-display + tabular-nums e barra proporcional
  assert.match(td, /data-testid="team-tab-mapas"/);
  assert.match(td, /font-display text-\[34px\] leading-none tabular-nums/);
  assert.match(td, /Win Rate/);
  assert.match(td, /rounded-full bg-\[#1F1F2E\]/);

  // 5. H2H: stats-table com min-w-[155px], whitespace-nowrap e chips de resultado
  assert.match(td, /data-testid="team-tab-h2h"/);
  assert.match(td, /stats-table/);
  assert.match(td, /min-w-\[155px\] whitespace-nowrap/);
  assert.match(td, /chip chip-green/);
  assert.match(td, /chip chip-cyan/);
  assert.match(td, /chip chip-red/);

  // 6. Zero emojis em TeamDossier e TeamsOverview
  assert.doesNotMatch(td, /[\u{10000}-\u{10ffff}]/u);
  assert.doesNotMatch(to, /[\u{10000}-\u{10ffff}]/u);
  assert.doesNotMatch(tc, /[\u{10000}-\u{10ffff}]/u);
});

test('Ticket 6/7: Histórico & Hall of Fame (/historico) aplica hist-hero-card, hist-podium-stage assimétrico, hist-teams-grid, stats-table e zero emojis', () => {
  const ha = readFileSync(new URL('../src/components/historico/HistoryApp.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

  // 1. Hero do Histórico (.hist-hero-card com gradiente atmosférico)
  assert.match(ha, /className="hist-hero-card/);
  assert.match(css, /\.hist-hero-card\s*\{[^}]*radial-gradient/);

  // 2. Seletor de edições canônico com sub-nav-bar e sub-tab-btn
  assert.match(ha, /className="sub-nav-bar flex-wrap"/);
  assert.match(ha, /sub-tab-btn/);

  // 3. Palco Campeão & Vice (.hist-podium-stage com 1.35fr / 1fr e slots is-champion / is-runnerup)
  assert.match(ha, /className=\{`hist-podium-stage/);
  assert.match(ha, /hist-podium-slot is-champion/);
  assert.match(ha, /hist-podium-slot is-runnerup/);
  assert.match(ha, /hist-podium-crest/);
  assert.match(ha, /hist-lineup-chips/);
  assert.match(css, /\.hist-podium-stage\s*\{[^}]*grid-template-columns:\s*1\.35fr 1fr/);
  assert.match(css, /\.hist-podium-slot\.is-champion/);
  assert.match(css, /\.hist-podium-slot\.is-runnerup/);

  // 4. Times & Formações (.hist-teams-grid, .hist-team-card, .hist-roster-list, .is-cap)
  assert.match(ha, /className="hist-teams-grid"/);
  assert.match(ha, /className="hist-team-card"/);
  assert.match(ha, /className="hist-roster-list"/);
  assert.match(ha, /hist-roster-player is-cap/);
  assert.match(css, /\.hist-teams-grid/);
  assert.match(css, /\.hist-roster-player\.is-cap/);

  // 5. Hall of Fame Geral: stats-table, tabular-nums e chips sem quebra de linha
  assert.match(ha, /Quadro Histórico de Medalhas/);
  assert.match(ha, /className="stats-table w-full min-w-\[640px\] text-\[13px\]"/);
  assert.match(ha, /chip chip-yellow whitespace-nowrap/);
  assert.match(ha, /tabular-nums/);

  // 6. Zero emojis no componente inteiro (substituídos por ícones reais SVG)
  assert.doesNotMatch(ha, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);

  // 7. Acessibilidade e prefers-reduced-motion
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.hist-podium-slot/);
  assert.match(css, /\.sub-tab-btn:focus-visible\s*\{[^}]*outline:/);
});

test('Ticket 7/7: Estatísticas Individuais & Comparador 1v1 (/stats) aplica shell, stats-coverage-hud, h2h-drawer, tabular-nums e zero emojis', () => {
  const sa = readFileSync(new URL('../src/components/stats/StatsApp.tsx', import.meta.url), 'utf8');
  const hud = readFileSync(new URL('../src/components/ui/hud-coverage-card.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

  // 1. Container canônico .shell (substitui container mx-auto px-4) e .hud-title-bar
  assert.match(sa, /className="stats-app shell py-6"/);
  assert.match(sa, /className="stats-header hud-title-bar mb-6"/);
  assert.match(sa, /Telemetria Oficial · Copa Junge 7/);
  assert.match(sa, /Telemetria Ativa/);

  // 2. HUD de Cobertura (.stats-coverage-hud com gradiente ciano e tabular-nums)
  assert.match(sa, /<HudCoverageCard/);
  assert.match(hud, /className="hud-metric-number font-display tabular-nums"/);
  assert.match(css, /\.stats-coverage-hud\s*\{[^}]*radial-gradient\(circle at top right,\s*rgba\(14,\s*165,\s*233,\s*0\.14\),\s*transparent 58%\)/);

  // 3. Comparador Head-to-Head 1v1 (.h2h-drawer, matchup e telemetria vertical proporcional)
  assert.match(sa, /className="h2h-drawer"/);
  assert.match(sa, /COMPARADOR HEAD-TO-HEAD 1V1/);
  assert.match(sa, /highlight-cyan/);
  assert.match(sa, /highlight-orange/);
  assert.match(sa, /RATING CJ7/);
  assert.match(sa, /ADR \(DANO MÉDIO\)/);
  assert.match(sa, /HEADSHOT %/);
  assert.match(sa, /K\/D RATIO/);
  assert.match(sa, /telemetry-bar-wrap/);
  assert.match(sa, /bar-left/);
  assert.match(sa, /bar-right/);

  // 4. Tabela de Estatísticas (.stats-table, tabular-nums, optical alignment)
  assert.match(sa, /className="stats-table"/);
  assert.match(sa, /tabular-nums/);
  assert.match(sa, /className="cj-icon cj-icon-chevron-down cj-control-icon"/);

  // 5. Zero emojis no componente e no card HUD
  assert.doesNotMatch(sa, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{25A0}-\u{25FF}]/u);
  assert.doesNotMatch(hud, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{25A0}-\u{25FF}]/u);

  // 6. Acessibilidade e prefers-reduced-motion
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.h2h-drawer/);
  assert.match(css, /\.h2h-drawer\s*\{[^}]*box-shadow:\s*0 8px 32px rgba\(0,\s*0,\s*0,\s*0\.4\)/);
});




