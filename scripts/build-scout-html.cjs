const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '..', 'scout-cj7.json');
const scoutData = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

const htmlContent = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>CJ7 — Scout & Dossiê Tático dos Jogadores</title>
<meta name="description" content="Central de Scout, estatísticas completas, arquétipos e comparador de picks para o draft da CJ7.">
<style>
:root {
  color-scheme: dark;
  --bg: #0f1115;
  --surface: #171a21;
  --raised: #20242e;
  --line: #2b313d;
  --line-strong: #3f4756;
  --text: #f3f5f8;
  --muted: #9aa2b0;
  --subtle: #636b78;
  --coral: #ff7d66;
  --lime: #d4f58a;
  --blue: #8ec5fc;
  --amber: #ffc078;
  --purple: #d1b3ff;
  --gold: #f6c445;
  --red: #ff6b6b;
  --green: #51cf66;
  --font: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  --shadow: 0 8px 24px rgba(0,0,0,0.35);
  --shadow-lg: 0 16px 40px rgba(0,0,0,0.55);
}

* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: var(--bg);
  color: var(--text);
  font-family: var(--font);
  font-size: 14px;
  line-height: 1.5;
  min-height: 100vh;
  padding-bottom: 80px;
}

a { color: inherit; text-decoration: none; }
button { font-family: inherit; cursor: pointer; border: none; background: none; }

.shell { width: min(1280px, calc(100% - 36px)); margin: 0 auto; }

/* HEADER */
.header {
  background: linear-gradient(180deg, rgba(23,26,33,0.95) 0%, rgba(15,17,21,0.95) 100%);
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  z-index: 100;
  backdrop-filter: blur(16px);
}
.header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0;
  gap: 16px;
  flex-wrap: wrap;
}
.brand-group {
  display: flex;
  align-items: center;
  gap: 12px;
}
.brand-badge {
  background: linear-gradient(135deg, var(--coral), #ff4d4d);
  color: #fff;
  font-weight: 800;
  font-size: 11px;
  padding: 4px 8px;
  border-radius: 6px;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.brand-title {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.3px;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  transition: all 0.15s ease;
}
.nav-btn:hover {
  background: var(--line);
  border-color: var(--line-strong);
}
.nav-btn.primary {
  background: var(--lime);
  color: #101214;
  font-weight: 700;
  border-color: var(--lime);
}
.nav-btn.primary:hover {
  filter: brightness(1.08);
}

/* HERO BANNER */
.hero {
  padding: 30px 0 20px;
}
.hero-title {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.5px;
  margin-bottom: 8px;
}
.hero-subtitle {
  color: var(--muted);
  font-size: 15px;
  max-width: 780px;
  margin-bottom: 24px;
}

/* STATS BAR */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 24px;
}
.kpi-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 14px 16px;
}
.kpi-label {
  font-size: 12px;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 4px;
}
.kpi-val {
  font-size: 22px;
  font-weight: 800;
  color: var(--text);
}
.kpi-sub {
  font-size: 11px;
  color: var(--subtle);
  margin-top: 2px;
}

/* CONTROLS & FILTERS */
.controls-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 16px;
  margin-bottom: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.search-row {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.search-input-wrap {
  flex: 1;
  min-width: 260px;
  position: relative;
}
.search-input {
  width: 100%;
  padding: 10px 14px 10px 38px;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--text);
  font-size: 14px;
  outline: none;
  transition: border-color 0.15s;
}
.search-input:focus {
  border-color: var(--lime);
}
.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted);
  pointer-events: none;
}

.filter-group-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--muted);
  margin-bottom: 6px;
  font-weight: 700;
}
.pill-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.pill {
  padding: 5px 11px;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
  transition: all 0.15s;
}
.pill:hover {
  color: var(--text);
  border-color: var(--line-strong);
}
.pill.active {
  background: var(--coral);
  color: #fff;
  border-color: var(--coral);
}
.pill.lime.active {
  background: var(--lime);
  color: #101214;
  border-color: var(--lime);
}
.pill.blue.active {
  background: var(--blue);
  color: #101214;
  border-color: var(--blue);
}

.search-row > .sort-select { width: auto; max-width: 100%; }

/* PLAYERS GRID */
.players-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 16px;
}

/* PLAYER CARD */
.player-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: relative;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.player-card:hover {
  border-color: var(--lime);
  transform: translateY(-3px);
  box-shadow: 0 12px 28px rgba(0,0,0,0.5);
}
.player-card.bargain {
  border-top: 3px solid var(--green);
}
.player-card.overpriced {
  border-top: 3px solid var(--coral);
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.player-profile {
  display: flex;
  align-items: center;
  gap: 12px;
}
.player-avatar {
  width: 52px;
  height: 52px;
  border-radius: 12px;
  object-fit: cover;
  background: var(--raised);
  border: 2px solid var(--line);
  flex-shrink: 0;
}
.player-names {
  display: flex;
  flex-direction: column;
}
.player-name {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.2px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.player-sub {
  font-size: 12px;
  color: var(--muted);
}
.badges-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}
.pote-badge {
  font-size: 11px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 6px;
  text-transform: uppercase;
}
.pote-1 { background: rgba(255,107,107,0.18); color: #ff6b6b; border: 1px solid rgba(255,107,107,0.35); }
.pote-2 { background: rgba(255,192,120,0.18); color: #ffc078; border: 1px solid rgba(255,192,120,0.35); }
.pote-3 { background: rgba(246,196,69,0.18); color: #f6c445; border: 1px solid rgba(246,196,69,0.35); }
.pote-4 { background: rgba(142,197,252,0.18); color: #8ec5fc; border: 1px solid rgba(142,197,252,0.35); }
.pote-5 { background: rgba(212,245,138,0.18); color: #d4f58a; border: 1px solid rgba(212,245,138,0.35); }
.pote-cap { background: rgba(209,179,255,0.18); color: #d1b3ff; border: 1px solid rgba(209,179,255,0.35); }

.archetype-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--raised);
  border: 1px solid var(--line);
  color: var(--text);
}

/* CORE STATS GRID */
.stats-table-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
  text-align: center;
}
.stat-box {
  padding: 10px 6px;
  border-right: 1px solid var(--line);
}
.stat-box:last-child {
  border-right: none;
}
.stat-title {
  font-size: 10px;
  text-transform: uppercase;
  color: var(--muted);
  letter-spacing: 0.5px;
  margin-bottom: 2px;
}
.stat-num {
  font-size: 15px;
  font-weight: 800;
  color: var(--text);
}
.stat-num.highlight {
  color: var(--lime);
}
.stat-num.coral {
  color: var(--coral);
}

/* TACTICAL METRICS */
.tactical-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  background: rgba(0,0,0,0.15);
  border-radius: 8px;
  padding: 8px 10px;
}
.tac-item {
  display: flex;
  flex-direction: column;
}
.tac-label {
  font-size: 10px;
  color: var(--muted);
}
.tac-val {
  font-size: 12px;
  font-weight: 700;
}

/* MAPS MINI RADAR */
.maps-preview-box {
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
}
.maps-header {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted);
  font-weight: 600;
  margin-bottom: 8px;
  text-transform: uppercase;
}
.maps-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}
.map-pill {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 5px 2px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 6px;
  font-size: 10px;
  cursor: pointer;
  transition: all 0.15s ease;
  user-select: none;
}
.map-pill:hover {
  transform: translateY(-2px);
  border-color: var(--lime);
  background: var(--raised);
  box-shadow: 0 4px 10px rgba(0,0,0,0.4);
}
.map-pill:active {
  transform: translateY(0);
}
.map-pill.strong {
  border-color: rgba(81, 207, 102, 0.4);
  background: rgba(81, 207, 102, 0.1);
}
.map-pill.weak {
  border-color: rgba(255, 107, 107, 0.4);
  background: rgba(255, 107, 107, 0.1);
}
.map-name-lbl {
  font-weight: 700;
  font-size: 9px;
  color: var(--muted);
}
.map-wr-lbl {
  font-weight: 800;
  font-size: 11px;
}

/* TAGS */
.tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.tag-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
}
.tag-good {
  background: rgba(81,207,102,0.14);
  color: #79d888;
  border: 1px solid rgba(81,207,102,0.25);
}
.tag-bad {
  background: rgba(255,107,107,0.14);
  color: #ff8e8e;
  border: 1px solid rgba(255,107,107,0.25);
}
.tag-bargain {
  background: rgba(212,245,138,0.2);
  color: var(--lime);
  border: 1px solid rgba(212,245,138,0.4);
  font-weight: 700;
}

/* PROVENANCE SECTION */
.provenance-section {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 18px 20px;
  margin-bottom: 24px;
}
.provenance-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.provenance-title-wrap {
  flex: 1;
  min-width: 260px;
}
.provenance-eyebrow {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--lime);
  letter-spacing: 0.8px;
  display: block;
  margin-bottom: 4px;
}
.provenance-title {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.4px;
  color: var(--text);
  margin-bottom: 4px;
}
.provenance-desc {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.4;
}
.provenance-controls-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.timeframe-filter-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.prov-timeframe-label {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--muted);
  letter-spacing: 0.5px;
}
.timeframe-filter-group {
  display: inline-flex;
  align-items: center;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 3px;
  gap: 3px;
}
.timeframe-btn {
  background: transparent;
  border: 1px solid transparent;
  color: var(--muted);
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}
.timeframe-btn:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.05);
}
.timeframe-btn.active {
  background: var(--raised);
  color: var(--lime);
  border-color: rgba(212, 245, 138, 0.35);
  box-shadow: 0 1px 4px rgba(0,0,0,0.3);
}
.provenance-total-badge {
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 16px;
  text-align: right;
}
.provenance-total-badge strong {
  display: block;
  font-size: 20px;
  color: var(--lime);
  font-weight: 800;
}
.provenance-total-badge span {
  font-size: 11px;
  color: var(--muted);
}
.provenance-cards-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}
@media (max-width: 768px) {
  .provenance-cards-grid { grid-template-columns: 1fr; }
}
.prov-card {
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.prov-card.cj { border-color: rgba(212,245,138,0.4); }
.prov-card.faceit { border-color: rgba(255,169,77,0.4); }
.prov-card.cs-normal { border-color: rgba(116,192,252,0.4); }
.prov-icon {
  font-size: 24px;
  line-height: 1;
}
.prov-info {
  flex: 1;
  min-width: 0;
}
.prov-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 2px;
}
.prov-count {
  font-size: 18px;
  font-weight: 800;
  color: var(--text);
  margin-bottom: 4px;
}
.prov-card.cj .prov-count { color: var(--lime); }
.prov-card.faceit .prov-count { color: #ffa94d; }
.prov-card.cs-normal .prov-count { color: #74c0fc; }
.prov-sub {
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}
.prov-note {
  font-size: 11px;
  color: var(--subtle);
  line-height: 1.3;
}
.provenance-bar-wrap {
  height: 8px;
  background: #171a21;
  border-radius: 4px;
  overflow: hidden;
  display: flex;
  border: 1px solid var(--line);
}
.prov-bar-segment { height: 100%; transition: width 0.3s; }
.prov-bar-cj { background: var(--lime); }
.prov-bar-faceit { background: #ffa94d; }
.prov-bar-cs { background: #74c0fc; }

/* PLAYER CARD PROVENANCE */
.provenance-player-row {
  background: rgba(0,0,0,0.18);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 7px 10px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.prov-lbl {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--muted);
  letter-spacing: 0.5px;
}
.prov-chips {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  align-items: center;
}
.prov-chip {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--muted);
}
.prov-chip strong {
  font-weight: 800;
}
.prov-chip.cj {
  border-color: rgba(212,245,138,0.3);
  color: var(--text);
}
.prov-chip.cj strong { color: var(--lime); }
.prov-chip.faceit {
  border-color: rgba(255,169,77,0.3);
  color: var(--text);
}
.prov-chip.faceit strong { color: #ffa94d; }
.prov-chip.cs {
  border-color: rgba(116,192,252,0.3);
  color: var(--text);
}
.prov-chip.cs strong { color: #74c0fc; }
.prov-chip.total {
  font-weight: 700;
  color: var(--text);
  margin-left: auto;
}

/* LINKS AND ACTIONS */
.card-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid var(--line);
  margin-top: auto;
}
.ext-links {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ext-btn {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 6px;
  border-radius: 4px;
  background: var(--raised);
  border: 1px solid var(--line);
  transition: all 0.15s;
}
.ext-btn:hover {
  color: var(--lime);
  border-color: var(--lime);
}
.compare-btn {
  padding: 5px 10px;
  background: var(--raised);
  border: 1px solid var(--coral);
  color: var(--coral);
  font-size: 11px;
  font-weight: 700;
  border-radius: 6px;
  transition: all 0.15s;
}
.compare-btn:hover, .compare-btn.active {
  background: var(--coral);
  color: #fff;
}

/* 1V1 COMPARISON DRAWER / MODAL */
#compare-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background: var(--surface);
  border-top: 2px solid var(--coral);
  box-shadow: var(--shadow-lg);
  padding: 12px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 1000;
  transform: translateY(120%);
  transition: transform 0.25s ease;
}
#compare-bar.show {
  transform: translateY(0);
}
.compare-bar-content {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
.compare-slots {
  display: flex;
  align-items: center;
  gap: 10px;
}
.slot-badge {
  padding: 6px 12px;
  background: var(--raised);
  border: 1px dashed var(--line-strong);
  border-radius: 8px;
  font-weight: 700;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.slot-badge.filled {
  border-style: solid;
  border-color: var(--coral);
  color: #fff;
}

/* DIALOG / MODAL */
dialog {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 16px;
  max-width: 860px;
  width: calc(100% - 32px);
  margin: auto;
  box-shadow: var(--shadow-lg);
  padding: 0;
  outline: none;
}
dialog::backdrop {
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(4px);
}
.modal-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.modal-body {
  padding: 20px;
  max-height: 80vh;
  overflow-y: auto;
}
.duel-matrix {
  width: 100%;
  border-collapse: collapse;
  margin-top: 14px;
}
.duel-matrix th, .duel-matrix td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  text-align: center;
}
.duel-matrix th {
  font-size: 11px;
  text-transform: uppercase;
  color: var(--muted);
  background: var(--raised);
}
.duel-matrix tr:last-child td {
  border-bottom: none;
}
.winner-cell {
  color: var(--lime);
  font-weight: 800;
}

/* DOSSIÊ TÁTICO INDIVIDUAL & RADAR */
#player-dossier-dialog {
  max-width: 960px;
}
.dossier-quick-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(212,245,138,0.12);
  border: 1px solid rgba(212,245,138,0.3);
  color: var(--lime);
  font-size: 11px;
  font-weight: 700;
  transition: all .15s ease;
  cursor: pointer;
}
.dossier-quick-btn:hover {
  background: rgba(212,245,138,0.25);
  border-color: var(--lime);
  transform: translateY(-1px);
}
.rivalry-card-box {
  font-size: 11px;
  color: var(--muted);
  display: flex;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  background: rgba(0,0,0,0.25);
  border: 1px solid var(--line);
  border-radius: 8px;
  flex-wrap: wrap;
}
.dossier-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
}
.dossier-player-info {
  display: flex;
  align-items: center;
  gap: 14px;
}
.dossier-avatar {
  width: 64px;
  height: 64px;
  border-radius: 14px;
  border: 2px solid var(--line);
  object-fit: cover;
  background: var(--surface);
  flex-shrink: 0;
}
.dossier-timeframe-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 4px 6px;
}
.dossier-timeframe-btn {
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  cursor: pointer;
  transition: all .15s ease;
  background: transparent;
  border: none;
}
.dossier-timeframe-btn.active {
  background: var(--raised);
  border: 1px solid rgba(212,245,138,0.35);
  color: var(--lime);
}
.dossier-section {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
}
.dossier-section-title {
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.radar-grid-layout {
  display: grid;
  grid-template-columns: 240px 1fr;
  gap: 20px;
  align-items: center;
}
.skill-meter-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 8px;
}
.skill-meter-row:last-child {
  margin-bottom: 0;
}
.skill-meter-labels {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
}
.skill-meter-track {
  height: 6px;
  background: rgba(255,255,255,0.06);
  border-radius: 3px;
  overflow: hidden;
}
.skill-meter-fill {
  height: 100%;
  border-radius: 3px;
  background: linear-gradient(90deg, #74c0fc, var(--lime));
  transition: width .3s ease;
}
.rivalry-grid-modal {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}
.rivalry-card {
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dossier-map-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.dossier-map-table th, .dossier-map-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
  text-align: center;
}
.dossier-map-table th {
  font-size: 10px;
  text-transform: uppercase;
  color: var(--muted);
  background: var(--raised);
}
.dossier-map-table tr:hover td {
  background: rgba(255,255,255,0.02);
}

@media (max-width: 768px) {
  .players-grid { grid-template-columns: 1fr; }
  .stats-table-grid { grid-template-columns: repeat(2, 1fr); }
  .stat-box { border-bottom: 1px solid var(--line); }
  .kpi-grid { grid-template-columns: repeat(2, 1fr); }
  .radar-grid-layout { grid-template-columns: 1fr; }
}
</style>
</head>
<body>

<header class="header">
  <div class="shell header-inner">
    <div class="brand-group">
      <span class="brand-badge">CJ7 Scout</span>
      <h1 class="brand-title">Dossiê Completo dos Jogadores</h1>
    </div>
    <div class="header-actions">
      <a href="/index.html" class="nav-btn">🎲 Simulador Draft</a>
      <button class="nav-btn primary" onclick="openMapTeamPlanner()">🗺️ Map Pool & Equipes</button>
    </div>
  </div>
</header>

<main class="shell">
  <section class="hero">
    <h2 class="hero-title">Inteligência Tática para o Pick da CJ7</h2>
    <p class="hero-subtitle">
      Dados consolidados da StatsCJ, Faceit e csstats.gg de todos os 30 atletas da liga. 
      Analise arquétipos, aproveitamento em duelos de abertura, clutches, histórico de carrascos/fregueses e winrate por mapa na rotação ativa da Faceit.
    </p>

    <!-- KPI ROW -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Atletas na CJ7</div>
        <div class="kpi-val" id="kpi-total">30</div>
        <div class="kpi-sub">6 Capitães + 24 Draftáveis</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Rating Médio Geral</div>
        <div class="kpi-val highlight" id="kpi-avg-rating">1.10</div>
        <div class="kpi-sub">StatsCJ Tournament History</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">ADR Médio da Liga</div>
        <div class="kpi-val" id="kpi-avg-adr">78.5</div>
        <div class="kpi-sub">Dano médio por round</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Maior Barganha do Pote</div>
        <div class="kpi-val coral" id="kpi-bargain">Mromanino</div>
        <div class="kpi-sub">PR baixo vs Rating alto</div>
      </div>
    </div>
  </section>

  <!-- CONTROLS & FILTERS -->
  <section class="controls-card">
    <div class="search-row">
      <div class="search-input-wrap">
        <span class="search-icon">🔍</span>
        <input type="text" id="search-input" class="search-input" placeholder="Buscar jogador por nick, steam ou características..." oninput="renderPlayers()">
      </div>
      <select id="sort-select" class="sort-select input" onchange="renderPlayers()">
        <option value="pr-desc">Ordenar por: PR do Simulador (Maior)</option>
        <option value="pr-asc">Ordenar por: PR do Simulador (Menor)</option>
        <option value="rating-desc">Ordenar por: StatsCJ Rating</option>
        <option value="adr-desc">Ordenar por: ADR (Dano/Round)</option>
        <option value="faceit-desc">Ordenar por: ELO Faceit</option>
        <option value="fk-desc">Ordenar por: Duelos de Abertura (First Kills)</option>
        <option value="clutch-desc">Ordenar por: Taxa de Clutches</option>
        <option value="bargain-desc">Ordenar por: Custo-Benefício (Barganha)</option>
      </select>
    </div>

    <!-- POTE FILTER -->
    <div>
      <div class="filter-group-label">Filtrar por Pote / Papel</div>
      <div class="pill-row" id="pote-filters">
        <button class="pill active" data-pote="all" onclick="setPoteFilter('all', this)">Todos (30)</button>
        <button class="pill" data-pote="captains" onclick="setPoteFilter('captains', this)">Capitães (6)</button>
        <button class="pill" data-pote="1" onclick="setPoteFilter('1', this)">Pote 1 (6)</button>
        <button class="pill" data-pote="2" onclick="setPoteFilter('2', this)">Pote 2 (3)</button>
        <button class="pill" data-pote="3" onclick="setPoteFilter('3', this)">Pote 3 (3)</button>
        <button class="pill" data-pote="4" onclick="setPoteFilter('4', this)">Pote 4 (6)</button>
        <button class="pill" data-pote="5" onclick="setPoteFilter('5', this)">Pote 5 (6)</button>
      </div>
    </div>

    <!-- ARCHETYPE FILTER -->
    <div>
      <div class="filter-group-label">Estilo de Jogo & Arquétipo</div>
      <div class="pill-row" id="archetype-filters">
        <button class="pill blue active" data-arch="all" onclick="setArchFilter('all', this)">Todos</button>
        <button class="pill blue" data-arch="Entry Fragger" onclick="setArchFilter('Entry Fragger', this)">🎯 Entry Fragger</button>
        <button class="pill blue" data-arch="Star Fragger" onclick="setArchFilter('Star Fragger', this)">⭐ Star Fragger</button>
        <button class="pill blue" data-arch="Clutcher / Âncora" onclick="setArchFilter('Clutcher / Âncora', this)">🛡️ Clutcher / Âncora</button>
        <button class="pill blue" data-arch="Suporte Utilitário" onclick="setArchFilter('Suporte Utilitário', this)">💡 Suporte Utilitário</button>
        <button class="pill blue" data-arch="Rifler / Coringa" onclick="setArchFilter('Rifler / Coringa', this)">⚡ Rifler / Coringa</button>
      </div>
    </div>

    <!-- MAP FILTER -->
    <div>
      <div class="filter-group-label">Especialista no Mapa (Rotação Competitiva Faceit)</div>
      <div class="pill-row" id="map-filters">
        <button class="pill lime active" data-map="all" onclick="setMapFilter('all', this)">Qualquer Mapa</button>
        <button class="pill lime" data-map="de_mirage" onclick="setMapFilter('de_mirage', this)">Mirage</button>
        <button class="pill lime" data-map="de_inferno" onclick="setMapFilter('de_inferno', this)">Inferno</button>
        <button class="pill lime" data-map="de_nuke" onclick="setMapFilter('de_nuke', this)">Nuke</button>
        <button class="pill lime" data-map="de_ancient" onclick="setMapFilter('de_ancient', this)">Ancient</button>
        <button class="pill lime" data-map="de_anubis" onclick="setMapFilter('de_anubis', this)">Anubis</button>
        <button class="pill lime" data-map="de_dust2" onclick="setMapFilter('de_dust2', this)">Dust II</button>
        <button class="pill lime" data-map="de_cache" onclick="setMapFilter('de_cache', this)">Cache</button>
      </div>
    </div>
  </section>

  <!-- ORIGEM E PROVENIÊNCIA DAS PARTIDAS -->
  <section class="provenance-section" aria-label="Origem dos dados das partidas">
    <div class="provenance-header">
      <div class="provenance-title-wrap">
        <span class="provenance-eyebrow" id="prov-eyebrow">Amostragem & Proveniência de Dados • Último 1 Ano (12 meses)</span>
        <h3 class="provenance-title" id="prov-title">Origem das Partidas Analisadas</h3>
        <p class="provenance-desc" id="prov-desc">Distribuição de todas as partidas catalogadas dos 30 atletas da liga nos últimos 12 meses, separadas entre os hubs proprietários da Copa Junge, a plataforma FaceIT e o CS normal oficial da Valve (Premier / MM).</p>
      </div>

      <div class="provenance-controls-wrap">
        <div class="timeframe-filter-box">
          <span class="prov-timeframe-label">Filtrar Período:</span>
          <div class="timeframe-filter-group" id="timeframe-selector" role="group" aria-label="Filtrar período de amostragem">
            <button type="button" class="timeframe-btn" data-timeframe="3m" onclick="switchTimeframe('3m')">3 Meses</button>
            <button type="button" class="timeframe-btn" data-timeframe="6m" onclick="switchTimeframe('6m')">6 Meses</button>
            <button type="button" class="timeframe-btn active" data-timeframe="1y" onclick="switchTimeframe('1y')">1 Ano</button>
          </div>
        </div>

        <div class="provenance-total-badge" id="prov-total-badge">
          <strong id="prov-total-count">${scoutData.metadata.provenanceSummary?.total?.toLocaleString('pt-BR') || '11.641'}</strong>
          <span id="prov-total-label">partidas no período</span>
        </div>
      </div>
    </div>

    <div class="provenance-cards-grid">
      <div class="prov-card cj">
        <div class="prov-icon">🏆</div>
        <div class="prov-info">
          <div class="prov-label">CJ Stats</div>
          <div class="prov-count" id="prov-cj-count">${scoutData.metadata.provenanceSummary?.cjStats?.toLocaleString('pt-BR') || '3.083'} <span class="prov-sub" id="prov-cj-sub">partidas (${scoutData.metadata.provenanceSummary?.percentages?.cjStats || '26.5%'})</span></div>
          <p class="prov-note" id="prov-cj-note">Hubs oficiais da Copa Junge disputados no período selecionado</p>
        </div>
      </div>
      <div class="prov-card faceit">
        <div class="prov-icon">🟠</div>
        <div class="prov-info">
          <div class="prov-label">FaceIT</div>
          <div class="prov-count" id="prov-faceit-count">${scoutData.metadata.provenanceSummary?.faceit?.toLocaleString('pt-BR') || '5.993'} <span class="prov-sub" id="prov-faceit-sub">partidas (${scoutData.metadata.provenanceSummary?.percentages?.faceit || '51.5%'})</span></div>
          <p class="prov-note" id="prov-faceit-note">Partidas competitivas na FaceIT no período (Ranked 5v5 e PUGs)</p>
        </div>
      </div>
      <div class="prov-card cs-normal">
        <div class="prov-icon">🎯</div>
        <div class="prov-info">
          <div class="prov-label">CS normal (Valve / CSStats)</div>
          <div class="prov-count" id="prov-cs-count">${scoutData.metadata.provenanceSummary?.csNormal?.toLocaleString('pt-BR') || '2.565'} <span class="prov-sub" id="prov-cs-sub">partidas (${scoutData.metadata.provenanceSummary?.percentages?.csNormal || '22.0%'})</span></div>
          <p class="prov-note" id="prov-cs-note">Matchmaking oficial da Valve e Premier no período (CS2)</p>
        </div>
      </div>
    </div>

    <!-- Segmented progress bar -->
    <div class="provenance-bar-wrap">
      <div class="prov-bar-segment prov-bar-cj" id="prov-bar-cj" style="width: ${scoutData.metadata.provenanceSummary?.percentages?.cjStats || '26.5%'}" title="CJ Stats: ${scoutData.metadata.provenanceSummary?.percentages?.cjStats || '26.5%'}"></div>
      <div class="prov-bar-segment prov-bar-faceit" id="prov-bar-faceit" style="width: ${scoutData.metadata.provenanceSummary?.percentages?.faceit || '51.5%'}" title="FaceIT: ${scoutData.metadata.provenanceSummary?.percentages?.faceit || '51.5%'}"></div>
      <div class="prov-bar-segment prov-bar-cs" id="prov-bar-cs" style="width: ${scoutData.metadata.provenanceSummary?.percentages?.csNormal || '22.0%'}" title="CS normal: ${scoutData.metadata.provenanceSummary?.percentages?.csNormal || '22.0%'}"></div>
    </div>
  </section>

  <!-- PLAYERS CARDS CONTAINER -->
  <section class="players-grid" id="players-container"></section>
</main>

<!-- COMPARISON BOTTOM BAR -->
<div id="compare-bar">
  <div class="compare-bar-content">
    <strong style="font-size:15px; color:var(--coral);">⚔️ Comparador 1v1 (Tira-Teima)</strong>
    <div class="compare-slots">
      <div class="slot-badge" id="slot-1">Escolha o Jogador 1</div>
      <span style="color:var(--muted); font-weight:700;">VS</span>
      <div class="slot-badge" id="slot-2">Escolha o Jogador 2</div>
    </div>
  </div>
  <div style="display:flex; gap:8px;">
    <button class="nav-btn" onclick="clearComparison()">Limpar</button>
    <button class="nav-btn primary" id="btn-compare-now" onclick="openComparisonModal()" disabled>Comparar Lado a Lado</button>
  </div>
</div>

<!-- 1V1 COMPARISON MODAL DIALOG -->
<dialog id="compare-dialog">
  <div class="modal-head">
    <h3 style="font-size:17px; font-weight:800;">⚔️ Tira-Teima de Picks: Duelo Estatístico Lado a Lado</h3>
    <button class="nav-btn" onclick="document.getElementById('compare-dialog').close()">Fechar ✕</button>
  </div>
  <div class="modal-body" id="compare-modal-content"></div>
</dialog>

<!-- TEAM MAP POOL / PLANNER DIALOG -->
<dialog id="team-dialog">
  <div class="modal-head">
    <h3 style="font-size:17px; font-weight:800;">🗺️ Avaliador de Balanço do Elenco e Map Pool</h3>
    <button class="nav-btn" onclick="document.getElementById('team-dialog').close()">Fechar ✕</button>
  </div>
  <div class="modal-body" id="team-modal-content">
    <p style="color:var(--muted); margin-bottom:16px;">
      Simule uma equipe de 5 atletas para analisar a distribuição de arquétipos, potência de fogo e os melhores mapas de veto/pick.
    </p>
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-bottom:20px;" id="team-slots-select"></div>
    <div id="team-analysis-result"></div>
  </div>
</dialog>

<!-- INDIVIDUAL PLAYER MAP STATS DIALOG -->
<dialog id="player-map-dialog">
  <div class="modal-head">
    <h3 style="font-size:17px; font-weight:800;" id="player-map-dialog-title">🗺️ Estatísticas Individuais no Mapa</h3>
    <button class="nav-btn" onclick="document.getElementById('player-map-dialog').close()">Fechar ✕</button>
  </div>
  <div class="modal-body" id="player-map-modal-content"></div>
</dialog>

<!-- INDIVIDUAL PLAYER DOSSIER MODAL DIALOG -->
<dialog id="player-dossier-dialog" aria-labelledby="player-dossier-title">
  <div class="modal-head">
    <div style="display:flex; align-items:center; gap:10px;">
      <span style="font-size:20px;">📋</span>
      <div>
        <h3 style="font-size:18px; font-weight:800; margin:0;" id="player-dossier-title">Dossiê Tático Individual</h3>
        <span id="player-dossier-sub" style="font-size:12px; color:var(--muted);">Raio-X tático, arquétipo, radar de habilidades, rivalidades e distribuição de mapas</span>
      </div>
    </div>
    <button class="nav-btn" type="button" onclick="closePlayerDossier()">Fechar ✕</button>
  </div>
  <div class="modal-body" id="player-dossier-content"></div>
</dialog>

<script>
// Embedded scout database
const SCOUT_DATABASE = ${JSON.stringify(scoutData, null, 2)};
const participants = SCOUT_DATABASE.participants;

const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%231b2029'/%3E%3Ccircle cx='32' cy='24' r='11' fill='%23555e70'/%3E%3Cpath d='M16 52c0-8 7.2-14 16-14s16 6 16 14z' fill='%23555e70'/%3E%3C/svg%3E";

let currentPoteFilter = 'all';
let currentArchFilter = 'all';
let currentMapFilter = 'all';
let comparisonPicks = [];

function setPoteFilter(val, btn) {
  currentPoteFilter = val;
  document.querySelectorAll('#pote-filters .pill').forEach(el => el.classList.remove('active'));
  btn.classList.add('active');
  renderPlayers();
}

function setArchFilter(val, btn) {
  currentArchFilter = val;
  document.querySelectorAll('#archetype-filters .pill').forEach(el => el.classList.remove('active'));
  btn.classList.add('active');
  renderPlayers();
}

function setMapFilter(val, btn) {
  currentMapFilter = val;
  document.querySelectorAll('#map-filters .pill').forEach(el => el.classList.remove('active'));
  btn.classList.add('active');
  renderPlayers();
}

let currentTimeframe = '1y';
let activeDossierPlayer = null;

function switchTimeframe(tf) {
  currentTimeframe = tf;
  document.querySelectorAll('#timeframe-selector .timeframe-btn, .dossier-timeframe-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-timeframe') === tf);
  });

  const provData = (SCOUT_DATABASE.metadata.provenanceByTimeframe && SCOUT_DATABASE.metadata.provenanceByTimeframe[tf]) || SCOUT_DATABASE.metadata.provenanceSummary;

  const tfTitles = {
    '3m': {
      eyebrow: 'Amostragem & Proveniência de Dados • Últimos 3 Meses (90 dias)',
      title: 'Origem das Partidas nos Últimos 3 Meses',
      desc: 'Distribuição das partidas catalogadas dos 30 atletas da liga nos últimos 90 dias, separadas entre os hubs proprietários da Copa Junge, a plataforma FaceIT e o CS normal oficial da Valve (Premier / MM).',
      badgeLabel: 'partidas em 3 meses',
      cjNote: 'Hubs oficiais da Copa Junge disputados nos últimos 3 meses',
      faceitNote: 'Partidas competitivas na FaceIT nos últimos 3 meses (Ranked 5v5 e PUGs)',
      csNote: 'Matchmaking oficial da Valve e Premier nos últimos 3 meses (CS2)'
    },
    '6m': {
      eyebrow: 'Amostragem & Proveniência de Dados • Últimos 6 Meses (180 dias)',
      title: 'Origem das Partidas nos Últimos 6 Meses',
      desc: 'Distribuição das partidas catalogadas dos 30 atletas da liga nos últimos 180 dias, separadas entre os hubs proprietários da Copa Junge, a plataforma FaceIT e o CS normal oficial da Valve (Premier / MM).',
      badgeLabel: 'partidas em 6 meses',
      cjNote: 'Hubs oficiais da Copa Junge disputados nos últimos 6 meses',
      faceitNote: 'Partidas competitivas na FaceIT nos últimos 6 meses (Ranked 5v5 e PUGs)',
      csNote: 'Matchmaking oficial da Valve e Premier nos últimos 6 meses (CS2)'
    },
    '1y': {
      eyebrow: 'Amostragem & Proveniência de Dados • Último 1 Ano (12 meses)',
      title: 'Origem das Partidas no Último 1 Ano',
      desc: 'Distribuição de todas as partidas catalogadas dos 30 atletas da liga nos últimos 12 meses, separadas entre os hubs proprietários da Copa Junge, a plataforma FaceIT e o CS normal oficial da Valve (Premier / MM).',
      badgeLabel: 'partidas no último ano',
      cjNote: 'Hubs oficiais da Copa Junge disputados no último ano (CJ5, CJ6, Seasons 1 e 2)',
      faceitNote: 'Partidas competitivas na FaceIT nos últimos 12 meses (Ranked 5v5 e PUGs)',
      csNote: 'Matchmaking oficial da Valve e Premier nos últimos 12 meses (CS2)'
    }
  };

  const tInfo = tfTitles[tf] || tfTitles['1y'];
  const eyebrowEl = document.getElementById('prov-eyebrow');
  if (eyebrowEl) eyebrowEl.textContent = tInfo.eyebrow;

  const titleEl = document.getElementById('prov-title');
  if (titleEl) titleEl.textContent = tInfo.title;

  const descEl = document.getElementById('prov-desc');
  if (descEl) descEl.textContent = tInfo.desc;

  const totalEl = document.getElementById('prov-total-count');
  if (totalEl) totalEl.textContent = provData.total.toLocaleString('pt-BR');

  const badgeLblEl = document.getElementById('prov-total-label');
  if (badgeLblEl) badgeLblEl.textContent = tInfo.badgeLabel;

  const cjCountEl = document.getElementById('prov-cj-count');
  if (cjCountEl) cjCountEl.innerHTML = provData.cjStats.toLocaleString('pt-BR') + ' <span class="prov-sub">partidas (' + provData.percentages.cjStats + ')</span>';

  const cjNoteEl = document.getElementById('prov-cj-note');
  if (cjNoteEl) cjNoteEl.textContent = tInfo.cjNote;

  const faceitCountEl = document.getElementById('prov-faceit-count');
  if (faceitCountEl) faceitCountEl.innerHTML = provData.faceit.toLocaleString('pt-BR') + ' <span class="prov-sub">partidas (' + provData.percentages.faceit + ')</span>';

  const faceitNoteEl = document.getElementById('prov-faceit-note');
  if (faceitNoteEl) faceitNoteEl.textContent = tInfo.faceitNote;

  const csCountEl = document.getElementById('prov-cs-count');
  if (csCountEl) csCountEl.innerHTML = provData.csNormal.toLocaleString('pt-BR') + ' <span class="prov-sub">partidas (' + provData.percentages.csNormal + ')</span>';

  const csNoteEl = document.getElementById('prov-cs-note');
  if (csNoteEl) csNoteEl.textContent = tInfo.csNote;

  const barCj = document.getElementById('prov-bar-cj');
  if (barCj) {
    barCj.style.width = provData.percentages.cjStats;
    barCj.title = 'CJ Stats: ' + provData.percentages.cjStats;
  }

  const barFaceit = document.getElementById('prov-bar-faceit');
  if (barFaceit) {
    barFaceit.style.width = provData.percentages.faceit;
    barFaceit.title = 'FaceIT: ' + provData.percentages.faceit;
  }

  const barCs = document.getElementById('prov-bar-cs');
  if (barCs) {
    barCs.style.width = provData.percentages.csNormal;
    barCs.title = 'CS normal: ' + provData.percentages.csNormal;
  }

  // Update hero KPI values for selected timeframe
  let sumRating = 0;
  let sumAdr = 0;
  let topBargainName = '';
  let topBargainDiff = -999;

  participants.forEach(p => {
    const st = getPlayerStats(p, tf);
    sumRating += (st.statsCJ.rating || 0);
    sumAdr += (st.statsCJ.adr || 0);
    if (st.costBenefit.diff > topBargainDiff) {
      topBargainDiff = st.costBenefit.diff;
      topBargainName = p.name;
    }
  });

  const kpiRatingEl = document.getElementById('kpi-avg-rating');
  if (kpiRatingEl) kpiRatingEl.textContent = (sumRating / participants.length).toFixed(2);

  const kpiAdrEl = document.getElementById('kpi-avg-adr');
  if (kpiAdrEl) kpiAdrEl.textContent = (sumAdr / participants.length).toFixed(1);

  const kpiBargainEl = document.getElementById('kpi-bargain');
  if (kpiBargainEl && topBargainName) kpiBargainEl.textContent = topBargainName;

  renderPlayers();
  if (activeDossierPlayer) {
    renderPlayerDossier(activeDossierPlayer, tf);
  }
  if (comparisonPicks.length === 2) updateComparisonModal();
  recalculateTeam();
}

function getPlayerStats(player, tf = currentTimeframe) {
  if (player.statsByTimeframe && player.statsByTimeframe[tf]) {
    return player.statsByTimeframe[tf];
  }
  return player;
}

function updateComparisonModal() {
  const dialog = document.getElementById('compare-dialog');
  if (dialog && dialog.open && comparisonPicks.length === 2) {
    openComparisonModal();
  }
}

function renderPlayers() {
  const query = (document.getElementById('search-input').value || '').toLowerCase().trim();
  const sort = document.getElementById('sort-select').value;
  const container = document.getElementById('players-container');

  let list = participants.filter(p => {
    const curStats = getPlayerStats(p);

    // Search filter
    const matchesSearch = !query || 
      p.name.toLowerCase().includes(query) || 
      (curStats.playstyle.archetype && curStats.playstyle.archetype.toLowerCase().includes(query)) ||
      (curStats.playstyle.strengths && curStats.playstyle.strengths.some(s => s.toLowerCase().includes(query)));
    if (!matchesSearch) return false;

    // Pote filter
    if (currentPoteFilter === 'captains' && p.role !== 'captain') return false;
    if (['1','2','3','4','5'].includes(currentPoteFilter) && (p.role === 'captain' || String(p.pote) !== currentPoteFilter)) return false;

    // Archetype filter
    if (currentArchFilter !== 'all' && curStats.playstyle.archetype !== currentArchFilter) return false;

    // Map filter
    if (currentMapFilter !== 'all') {
      const mapStat = curStats.maps[currentMapFilter];
      const minMatches = currentTimeframe === '3m' ? 1 : 2;
      if (!mapStat || mapStat.matches < minMatches || mapStat.winRate < 50) return false;
    }

    return true;
  });

  // Sorting based on active timeframe stats
  list.sort((a, b) => {
    const aStats = getPlayerStats(a);
    const bStats = getPlayerStats(b);

    switch(sort) {
      case 'pr-desc': return b.simulatorPR - a.simulatorPR;
      case 'pr-asc': return a.simulatorPR - b.simulatorPR;
      case 'rating-desc': return (bStats.statsCJ.rating || 0) - (aStats.statsCJ.rating || 0);
      case 'adr-desc': return (bStats.statsCJ.adr || 0) - (aStats.statsCJ.adr || 0);
      case 'faceit-desc': return (b.faceit.elo || 0) - (a.faceit.elo || 0);
      case 'fk-desc': return (bStats.tactical.firstKillRate || 0) - (aStats.tactical.firstKillRate || 0);
      case 'clutch-desc': return (bStats.tactical.clutchRate || 0) - (aStats.tactical.clutchRate || 0);
      case 'bargain-desc': return bStats.costBenefit.diff - aStats.costBenefit.diff;
      default: return b.simulatorPR - a.simulatorPR;
    }
  });

  if (list.length === 0) {
    container.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:48px; color:var(--muted); background:var(--surface); border-radius:12px;">Nenhum jogador corresponde aos filtros selecionados.</div>';
    return;
  }

  container.innerHTML = list.map(p => {
    const curStats = getPlayerStats(p);
    const isSelectedForCompare = comparisonPicks.includes(p.name);
    const poteLabel = p.role === 'captain' ? 'Capitão' : 'Pote ' + p.pote;
    const poteClass = p.role === 'captain' ? 'pote-cap' : 'pote-' + p.pote;
    const isBargain = curStats.costBenefit.diff >= 0.08;
    const isOverpriced = curStats.costBenefit.diff <= -0.08;
    const cardBorderClass = isBargain ? 'bargain' : (isOverpriced ? 'overpriced' : '');

    const pProv = (p.provenanceByTimeframe && p.provenanceByTimeframe[currentTimeframe]) || p.matchProvenance;
    const totalDisputed = pProv ? pProv.total : (curStats.mapPoolSummary?.totalMatches || curStats.statsCJ.matchesPlayed);

    // Maps pills
    const mapsHtml = Object.values(curStats.maps).map(m => {
      const minReq = currentTimeframe === '3m' ? 1 : 2;
      const isStrong = m.matches >= minReq && m.winRate >= 55;
      const isWeak = m.matches >= minReq && m.winRate <= 40;
      const cls = isStrong ? 'strong' : (isWeak ? 'weak' : '');
      const pctOfSample = totalDisputed > 0 ? Math.round((m.matches / totalDisputed) * 100) : 0;
      return \`<div class="map-pill \${cls}" onclick="event.stopPropagation(); openPlayerMapModal('\${p.name}', '\${m.id}')" role="button" tabindex="0" title="\${m.name}: \${m.matches} partidas (\${m.wins}V - \${m.losses}D · \${m.winRate}%) · \${pctOfSample}% da amostragem total (\${m.matches}/\${totalDisputed})">
        <span class="map-name-lbl">\${m.short}</span>
        <span class="map-wr-lbl" style="color:\${m.matches === 0 ? 'var(--subtle)' : (m.winRate >= 50 ? 'var(--green)' : 'var(--coral)')};">\${m.matches > 0 ? m.winRate + '%' : '—'}</span>
      </div>\`;
    }).join('');

    return \`
    <div class="player-card \${cardBorderClass}" onclick="openPlayerDossier('\${p.name}')" role="button" tabindex="0" title="Clique para abrir o Dossiê Tático Completo de \${p.name}">
      <div class="card-top">
        <div class="player-profile">
          <img src="\${p.avatar || DEFAULT_AVATAR}" alt="\${p.name}" class="player-avatar" onerror="this.onerror=null; this.src=DEFAULT_AVATAR;">
          <div class="player-names">
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="player-name">\${p.name}</span>
              <button type="button" class="dossier-quick-btn" onclick="event.stopPropagation(); openPlayerDossier('\${p.name}')" title="Abrir Dossiê Tático Individual">📋 Dossiê</button>
            </div>
            <span class="player-sub">Level \${p.faceit.level || '?'} · \${p.faceit.elo ? p.faceit.elo + ' ELO' : 'Faceit'}</span>
          </div>
        </div>
        <div class="badges-wrap">
          <span class="pote-badge \${poteClass}">\${poteLabel}</span>
          <span class="archetype-badge">\${curStats.playstyle.archetypeIcon} \${curStats.playstyle.archetype}</span>
        </div>
      </div>

      <!-- CORE STATS -->
      <div class="stats-table-grid">
        <div class="stat-box">
          <div class="stat-title">PR Sim.</div>
          <div class="stat-num">\${p.simulatorPR.toFixed(3)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-title">Rating</div>
          <div class="stat-num \${curStats.statsCJ.rating >= 1.15 ? 'highlight' : ''}">\${(curStats.statsCJ.rating || 0).toFixed(2)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-title">ADR</div>
          <div class="stat-num">\${(curStats.statsCJ.adr || 0).toFixed(1)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-title">K/D · Win%</div>
          <div class="stat-num">\${Number(curStats.statsCJ.kd || 0).toFixed(2)} · \${Number(curStats.statsCJ.winRate || 0).toFixed(1)}%</div>
        </div>
      </div>

      <!-- TACTICAL BREAKDOWN -->
      <div class="tactical-row">
        <div class="tac-item">
          <span class="tac-label">Aberturas (FK)</span>
          <span class="tac-val">\${curStats.tactical.firstKills} (\${Number(curStats.tactical.firstKillRate || 0).toFixed(1)}%)</span>
        </div>
        <div class="tac-item">
          <span class="tac-label">Clutches Vencidos</span>
          <span class="tac-val">\${curStats.tactical.clutchWins} (\${Number(curStats.tactical.clutchRate || 0).toFixed(1)}%)</span>
        </div>
        <div class="tac-item">
          <span class="tac-label">Streak Atual</span>
          <span class="tac-val" style="color:\${curStats.statsCJ.currentStreak > 0 ? 'var(--lime)' : (curStats.statsCJ.currentStreak < 0 ? 'var(--coral)' : 'var(--muted)')};">\${curStats.statsCJ.currentStreak > 0 ? ('🔥 +' + curStats.statsCJ.currentStreak + 'V') : (curStats.statsCJ.currentStreak < 0 ? ('❄️ ' + Math.abs(curStats.statsCJ.currentStreak) + 'D') : '0')} <small style="font-weight:400; color:var(--muted); font-size:10px;">(\${curStats.statsCJ.longestWinStreak}V max)</small></span>
        </div>
      </div>

      <!-- ACTIVE DUTY MAPS -->
      <div class="maps-preview-box">
        <div class="maps-header">
          <span>Map Pool · \${totalDisputed} partidas disputadas (Faceit + Valve + CJ)</span>
          <span>\${curStats.bestMap ? 'Forte: ' + curStats.bestMap.name : ''}</span>
        </div>
        <div class="maps-grid">\${mapsHtml}</div>
      </div>

      <!-- RIVALRIES -->
      \${p.nemesis.carrascoNickname || p.nemesis.patoNickname ? \`
      <div class="rivalry-card-box">
        \${p.nemesis.carrascoNickname ? (() => {
          const cCount = p.nemesis.carrascoCount || p.nemesis.carrascoWins;
          const cLossPct = cCount > 0 ? Math.round((p.nemesis.carrascoWins / cCount) * 100) : 0;
          return \`<span title="\${p.nemesis.carrascoWins} derrotas em \${cCount} confrontos (\${cLossPct}% vitórias do carrasco)">💀 Carrasco: <strong style="color:var(--coral);">\${p.nemesis.carrascoNickname}</strong> <span style="font-size:10px; color:var(--muted);">(\${p.nemesis.carrascoWins}D/\${cCount} · \${cLossPct}%)</span></span>\`;
        })() : '<span></span>'}
        \${p.nemesis.patoNickname ? (() => {
          const pCount = p.nemesis.patoCount || p.nemesis.patoWins;
          const pWinPct = pCount > 0 ? Math.round((p.nemesis.patoWins / pCount) * 100) : 0;
          return \`<span title="\${p.nemesis.patoWins} vitórias em \${pCount} confrontos (\${pWinPct}% vitórias do atleta)">🦆 Freguês: <strong style="color:var(--lime);">\${p.nemesis.patoNickname}</strong> <span style="font-size:10px; color:var(--muted);">(\${p.nemesis.patoWins}V/\${pCount} · \${pWinPct}%)</span></span>\`;
        })() : ''}
      </div>\` : ''}

      <!-- PROVENANCE OF MATCHES -->
      \${(() => {
        const tfShort = currentTimeframe === '3m' ? '3 Meses' : (currentTimeframe === '6m' ? '6 Meses' : '1 Ano');
        return \`
        <div class="provenance-player-row">
          <span class="prov-lbl">Amostragem (\${tfShort}):</span>
          <div class="prov-chips">
            <span class="prov-chip cj" title="Partidas nos hubs da Copa Junge (\${tfShort})">🏆 CJ: <strong>\${pProv ? pProv.cjStats : curStats.statsCJ.matchesPlayed}</strong></span>
            <span class="prov-chip faceit" title="Partidas competitivas na FaceIT (\${tfShort})">🟠 FaceIT: <strong>\${pProv ? pProv.faceit : 0}</strong></span>
            <span class="prov-chip cs" title="Partidas no CS normal/Premier (\${tfShort})">🎯 CS normal: <strong>\${pProv ? pProv.csNormal : 0}</strong></span>
            <span class="prov-chip total" title="Total geral de partidas disputadas no Map Pool (\${tfShort})">Total: <strong>\${totalDisputed}</strong> (mapas)</span>
          </div>
        </div>
        \`;
      })()}

      <!-- TAGS -->
      <div class="tags-row">
        \${isBargain ? '<span class="tag-badge tag-bargain">💎 Barganha no Pote</span>' : ''}
        \${curStats.playstyle.strengths.slice(0, 2).map(s => \`<span class="tag-badge tag-good">✓ \${s}</span>\`).join('')}
        \${curStats.playstyle.weaknesses.slice(0, 1).map(w => \`<span class="tag-badge tag-bad">! \${w}</span>\`).join('')}
      </div>

      <!-- LINKS & COMPARATOR -->
      <div class="card-bottom">
        <div class="ext-links">
          <a href="\${p.links.statscj}" target="_blank" class="ext-btn" onclick="event.stopPropagation()" title="Perfil no StatsCJ">📊 StatsCJ</a>
          <a href="\${p.links.faceit}" target="_blank" class="ext-btn" onclick="event.stopPropagation()" title="Perfil na Faceit">🟠 Faceit</a>
          \${p.links.csstats ? \`<a href="\${p.links.csstats}" target="_blank" class="ext-btn" onclick="event.stopPropagation()" title="CSStats.gg">📈 CSStats</a>\` : ''}
          \${p.links.steam ? \`<a href="\${p.links.steam}" target="_blank" class="ext-btn" onclick="event.stopPropagation()" title="Perfil Steam">🎮 Steam</a>\` : ''}
        </div>
        <button type="button" class="compare-btn \${isSelectedForCompare ? 'active' : ''}" onclick="event.stopPropagation(); toggleCompare('\${p.name}')">
          \${isSelectedForCompare ? '✓ No Duelo' : '+ Comparar 1v1'}
        </button>
      </div>
    </div>\`;
  }).join('');
}

// 1V1 COMPARISON LOGIC
function toggleCompare(name) {
  const idx = comparisonPicks.indexOf(name);
  if (idx >= 0) {
    comparisonPicks.splice(idx, 1);
  } else {
    if (comparisonPicks.length >= 2) {
      comparisonPicks.shift();
    }
    comparisonPicks.push(name);
  }
  updateCompareBar();
  renderPlayers();
}

function clearComparison() {
  comparisonPicks = [];
  updateCompareBar();
  renderPlayers();
}

function updateCompareBar() {
  const bar = document.getElementById('compare-bar');
  const slot1 = document.getElementById('slot-1');
  const slot2 = document.getElementById('slot-2');
  const btn = document.getElementById('btn-compare-now');

  if (comparisonPicks.length === 0) {
    bar.classList.remove('show');
    slot1.textContent = 'Escolha o Jogador 1';
    slot1.className = 'slot-badge';
    slot2.textContent = 'Escolha o Jogador 2';
    slot2.className = 'slot-badge';
    btn.disabled = true;
  } else if (comparisonPicks.length === 1) {
    bar.classList.add('show');
    slot1.textContent = comparisonPicks[0];
    slot1.className = 'slot-badge filled';
    slot2.textContent = 'Escolha o Jogador 2';
    slot2.className = 'slot-badge';
    btn.disabled = true;
  } else {
    bar.classList.add('show');
    slot1.textContent = comparisonPicks[0];
    slot1.className = 'slot-badge filled';
    slot2.textContent = comparisonPicks[1];
    slot2.className = 'slot-badge filled';
    btn.disabled = false;
  }
}

function openComparisonModal() {
  if (comparisonPicks.length < 2) return;
  const p1 = participants.find(p => p.name === comparisonPicks[0]);
  const p2 = participants.find(p => p.name === comparisonPicks[1]);
  if (!p1 || !p2) return;

  const p1Stats = getPlayerStats(p1);
  const p2Stats = getPlayerStats(p2);
  const tfName = currentTimeframe === '3m' ? '3 Meses' : (currentTimeframe === '6m' ? '6 Meses' : '1 Ano');

  const content = document.getElementById('compare-modal-content');

  // Calculate score advantage
  let p1Points = 0;
  let p2Points = 0;

  function cell(v1, v2, format = 'num', higherIsBetter = true) {
    let win1 = higherIsBetter ? v1 > v2 : v1 < v2;
    let win2 = higherIsBetter ? v2 > v1 : v2 < v1;
    if (win1) p1Points++;
    if (win2) p2Points++;
    return \`
      <td class="\${win1 ? 'winner-cell' : ''}">\${v1}</td>
      <td class="\${win2 ? 'winner-cell' : ''}">\${v2}</td>
    \`;
  }

  // Maps comparison rows
  const activeMaps = ['de_mirage', 'de_inferno', 'de_nuke', 'de_ancient', 'de_anubis', 'de_dust2', 'de_cache'];
  const mapsRows = activeMaps.map(mId => {
    const m1 = p1Stats.maps[mId] || { winRate: 0, matches: 0, name: mId };
    const m2 = p2Stats.maps[mId] || { winRate: 0, matches: 0, name: mId };
    const win1 = m1.winRate > m2.winRate;
    const win2 = m2.winRate > m1.winRate;
    return \`
      <tr>
        <td>\${m1.name}</td>
        <td class="\${win1 ? 'winner-cell' : ''}">\${m1.winRate}% (\${m1.matches}p)</td>
        <td class="\${win2 ? 'winner-cell' : ''}">\${m2.winRate}% (\${m2.matches}p)</td>
      </tr>
    \`;
  }).join('');

  content.innerHTML = \`
    <div style="display:flex; justify-content:space-around; align-items:center; margin-bottom:20px;">
      <div style="text-align:center;">
        <img src="\${p1.avatar || DEFAULT_AVATAR}" onerror="this.onerror=null; this.src=DEFAULT_AVATAR;" style="width:64px; height:64px; border-radius:14px; border:2px solid var(--line); object-fit:cover;">
        <h4 style="font-size:18px; margin-top:6px;">\${p1.name}</h4>
        <span style="font-size:12px; color:var(--muted);">\${p1.role === 'captain' ? 'Capitão' : 'Pote ' + p1.pote} · \${p1Stats.playstyle.archetype}</span>
      </div>
      <div style="text-align:center;">
        <div style="font-size:24px; font-weight:800; color:var(--coral);">VS</div>
        <span style="display:inline-block; margin-top:4px; font-size:10px; font-weight:700; color:var(--lime); background:var(--raised); border:1px solid rgba(212,245,138,0.3); padding:2px 8px; border-radius:12px;">\${tfName}</span>
      </div>
      <div style="text-align:center;">
        <img src="\${p2.avatar || DEFAULT_AVATAR}" onerror="this.onerror=null; this.src=DEFAULT_AVATAR;" style="width:64px; height:64px; border-radius:14px; border:2px solid var(--line); object-fit:cover;">
        <h4 style="font-size:18px; margin-top:6px;">\${p2.name}</h4>
        <span style="font-size:12px; color:var(--muted);">\${p2.role === 'captain' ? 'Capitão' : 'Pote ' + p2.pote} · \${p2Stats.playstyle.archetype}</span>
      </div>
    </div>

    <table class="duel-matrix">
      <thead>
        <tr>
          <th>Métrica Tática (\${tfName})</th>
          <th>\${p1.name}</th>
          <th>\${p2.name}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Rating StatsCJ</strong></td>
          \${cell(Number(p1Stats.statsCJ.rating || 0).toFixed(2), Number(p2Stats.statsCJ.rating || 0).toFixed(2))}
        </tr>
        <tr>
          <td><strong>ADR (Dano/Round)</strong></td>
          \${cell(Number(p1Stats.statsCJ.adr || 0).toFixed(1), Number(p2Stats.statsCJ.adr || 0).toFixed(1))}
        </tr>
        <tr>
          <td><strong>K/D Ratio</strong></td>
          \${cell(Number(p1Stats.statsCJ.kd || 0).toFixed(2), Number(p2Stats.statsCJ.kd || 0).toFixed(2))}
        </tr>
        <tr>
          <td><strong>ELO Faceit</strong></td>
          \${cell(p1.faceit.elo || 0, p2.faceit.elo || 0)}
        </tr>
        <tr>
          <td><strong>Duelos Abertura (First Kill %)</strong></td>
          \${cell(Number(p1Stats.tactical.firstKillRate || 0).toFixed(1) + '%', Number(p2Stats.tactical.firstKillRate || 0).toFixed(1) + '%')}
        </tr>
        <tr>
          <td><strong>Taxa de Clutch (%)</strong></td>
          \${cell(Number(p1Stats.tactical.clutchRate || 0).toFixed(1) + '%', Number(p2Stats.tactical.clutchRate || 0).toFixed(1) + '%')}
        </tr>
        <tr>
          <td><strong>Dano de Utilitária</strong></td>
          \${cell(p1Stats.tactical.utilityDamage, p2Stats.tactical.utilityDamage)}
        </tr>
        <tr>
          <td><strong>PR no Simulador</strong></td>
          \${cell(p1.simulatorPR, p2.simulatorPR)}
        </tr>
        <tr>
          <td><strong>Custo-Benefício (Diff)</strong></td>
          \${cell(p1Stats.costBenefit.diff, p2Stats.costBenefit.diff)}
        </tr>
        \${(() => {
          const prov1 = (p1.provenanceByTimeframe && p1.provenanceByTimeframe[currentTimeframe]) || p1.matchProvenance;
          const prov2 = (p2.provenanceByTimeframe && p2.provenanceByTimeframe[currentTimeframe]) || p2.matchProvenance;
          return \`
          <tr>
            <td><strong>Partidas CJ Stats (\${tfName})</strong></td>
            \${cell(prov1 ? prov1.cjStats : p1Stats.statsCJ.matchesPlayed, prov2 ? prov2.cjStats : p2Stats.statsCJ.matchesPlayed)}
          </tr>
          <tr>
            <td><strong>Partidas FaceIT (\${tfName})</strong></td>
            \${cell(prov1 ? prov1.faceit : 0, prov2 ? prov2.faceit : 0)}
          </tr>
          <tr>
            <td><strong>Partidas CS normal (\${tfName})</strong></td>
            \${cell(prov1 ? prov1.csNormal : 0, prov2 ? prov2.csNormal : 0)}
          </tr>
          <tr>
            <td><strong>Total no Período (\${tfName})</strong></td>
            \${cell(prov1 ? prov1.total : p1Stats.statsCJ.matchesPlayed, prov2 ? prov2.total : p2Stats.statsCJ.matchesPlayed)}
          </tr>
          \`;
        })()}
      </tbody>
    </table>

    <h4 style="margin:20px 0 8px; font-size:13px; text-transform:uppercase; color:var(--muted);">Confronto em Mapas (Active Duty • \${tfName})</h4>
    <table class="duel-matrix">
      <thead>
        <tr>
          <th>Mapa</th>
          <th>\${p1.name}</th>
          <th>\${p2.name}</th>
        </tr>
      </thead>
      <tbody>\${mapsRows}</tbody>
    </table>

    <div style="margin-top:20px; padding:14px; background:var(--raised); border-radius:10px; border-left:4px solid var(--lime);">
      <strong style="color:var(--lime);">💡 Veredito do Scout (\${tfName}):</strong>
      <p style="margin-top:4px; font-size:13px; color:var(--text);">
        Se o seu elenco necessita de <strong>abertura de espaço</strong>, escolha <strong>\${p1Stats.tactical.firstKillRate > p2Stats.tactical.firstKillRate ? p1.name : p2.name}</strong>.
        Para <strong>fechamento sob pressão e clutch</strong>, a recomendação é <strong>\${p1Stats.tactical.clutchRate > p2Stats.tactical.clutchRate ? p1.name : p2.name}</strong>.
        Em relação a <strong>custo-benefício no PR</strong>, a opção mais vantajosa é <strong>\${p1Stats.costBenefit.diff > p2Stats.costBenefit.diff ? p1.name : p2.name}</strong>.
      </p>
    </div>
  \`;

  document.getElementById('compare-dialog').showModal();
}

function openMapTeamPlanner() {
  const container = document.getElementById('team-slots-select');
  container.innerHTML = Array.from({length: 5}, (_, i) => {
    return \`
      <div>
        <label style="font-size:11px; color:var(--muted); font-weight:700;">Slot \${i+1} \${i === 0 ? '(Capitão)' : ''}</label>
        <select class="sort-select input" style="width:100%; margin-top:4px;" id="slot-select-\${i}" onchange="recalculateTeam()">
          <option value="">Selecione...</option>
          \${participants.map(p => \`<option value="\${p.name}">\${p.name} (\${p.role === 'captain' ? 'Cap' : 'P' + p.pote})</option>\`).join('')}
        </select>
      </div>
    \`;
  }).join('');
  recalculateTeam();
  document.getElementById('team-dialog').showModal();
}

function recalculateTeam() {
  const selected = [];
  for (let i = 0; i < 5; i++) {
    const val = document.getElementById('slot-select-' + i)?.value;
    if (val) {
      const p = participants.find(x => x.name === val);
      if (p) selected.push(p);
    }
  }

  const resEl = document.getElementById('team-analysis-result');
  if (selected.length === 0) {
    resEl.innerHTML = '<div style="color:var(--muted); padding:20px; text-align:center;">Selecione os atletas para visualizar a análise combinada.</div>';
    return;
  }

  const avgRating = (selected.reduce((a, b) => a + (getPlayerStats(b).statsCJ.rating || 0), 0) / selected.length).toFixed(2);
  const avgAdr = (selected.reduce((a, b) => a + (getPlayerStats(b).statsCJ.adr || 0), 0) / selected.length).toFixed(1);
  const sumPR = selected.reduce((a, b) => a + b.simulatorPR, 0).toFixed(3);

  // Map scores across all 7 Faceit competitive maps using active timeframe
  const activeMaps = ['de_mirage', 'de_inferno', 'de_nuke', 'de_ancient', 'de_anubis', 'de_dust2', 'de_cache'];
  const mapScores = activeMaps.map(mId => {
    let totalWinrate = 0;
    let count = 0;
    let name = mId;
    selected.forEach(p => {
      const st = getPlayerStats(p);
      if (st.maps[mId] && st.maps[mId].matches > 0) {
        totalWinrate += st.maps[mId].winRate;
        count++;
        name = st.maps[mId].name;
      } else if (st.maps[mId]) {
        name = st.maps[mId].name;
      }
    });
    const avgWr = count > 0 ? Math.round(totalWinrate / count) : 50;
    return { id: mId, name, avgWr };
  });

  mapScores.sort((a, b) => b.avgWr - a.avgWr);
  const bestMap = mapScores[0];
  const secondMap = mapScores[1];
  const banMap = mapScores[mapScores.length - 1];
  const secondBan = mapScores[mapScores.length - 2];

  // Role distribution & archetypes
  const archCounts = {};
  selected.forEach(p => {
    const st = getPlayerStats(p);
    const arch = st.playstyle.archetype || 'Rifler / Coringa';
    archCounts[arch] = (archCounts[arch] || 0) + 1;
  });

  const avgElo = Math.round(selected.reduce((a, b) => a + (b.faceit.elo || 0), 0) / selected.length);

  // Strategic diagnostics
  const diagnostics = [];
  if (!archCounts['Entry Fragger']) diagnostics.push('⚠️ Falta um Entry Fragger para garantir duelos de abertura nos bombs.');
  else diagnostics.push('🎯 ' + archCounts['Entry Fragger'] + 'x Entry Fragger (garantia de abertura de espaço).');

  if (!archCounts['Clutcher / Âncora']) diagnostics.push('⚠️ Falta um Clutcher/Âncora frio para fechar situações de 1v1 / 1v2.');
  else diagnostics.push('🛡️ ' + archCounts['Clutcher / Âncora'] + 'x Clutcher/Âncora para sustentar o fim de round.');

  if (archCounts['Suporte Utilitário']) diagnostics.push('💡 ' + archCounts['Suporte Utilitário'] + 'x Suporte (bom volume de flashes e dano de utilitárias).');
  if (archCounts['Star Fragger']) diagnostics.push('⭐ ' + archCounts['Star Fragger'] + 'x Star Fragger (alta potência de fogo e dano por round).');

  const teamCJMatches = selected.reduce((a, b) => {
    const prov = (b.provenanceByTimeframe && b.provenanceByTimeframe[currentTimeframe]) || b.matchProvenance;
    return a + (prov ? prov.cjStats : getPlayerStats(b).statsCJ.matchesPlayed);
  }, 0);
  const teamFaceitMatches = selected.reduce((a, b) => {
    const prov = (b.provenanceByTimeframe && b.provenanceByTimeframe[currentTimeframe]) || b.matchProvenance;
    return a + (prov ? prov.faceit : 0);
  }, 0);
  const teamCSNormalMatches = selected.reduce((a, b) => {
    const prov = (b.provenanceByTimeframe && b.provenanceByTimeframe[currentTimeframe]) || b.matchProvenance;
    return a + (prov ? prov.csNormal : 0);
  }, 0);
  const teamTotalMatches = teamCJMatches + teamFaceitMatches + teamCSNormalMatches;
  const tfTeamLabel = currentTimeframe === '3m' ? 'Últimos 3 Meses' : (currentTimeframe === '6m' ? 'Últimos 6 Meses' : 'Último 1 Ano');

  resEl.innerHTML = \`
    <div style="background:var(--raised); padding:16px; border-radius:12px; margin-top:16px; border:1px solid var(--line);">
      <h4 style="font-size:16px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
        <span>📊 Diagnóstico da Equipe (\${selected.length}/5 selecionados • \${tfTeamLabel})</span>
        <span style="font-size:12px; color:var(--lime); font-weight:700;">ELO Médio: \${avgElo}</span>
      </h4>

      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; text-align:center; margin-bottom:16px;">
        <div style="background:var(--surface); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:11px; color:var(--muted); text-transform:uppercase;">Soma de PR</div>
          <div style="font-size:18px; font-weight:800;">\${sumPR}</div>
        </div>
        <div style="background:var(--surface); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:11px; color:var(--muted); text-transform:uppercase;">Rating Médio (\${tfTeamLabel})</div>
          <div style="font-size:18px; font-weight:800; color:var(--lime);">\${avgRating}</div>
        </div>
        <div style="background:var(--surface); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:11px; color:var(--muted); text-transform:uppercase;">ADR Médio (\${tfTeamLabel})</div>
          <div style="font-size:18px; font-weight:800;">\${avgAdr}</div>
        </div>
      </div>

      <!-- AMOSTRA DE PARTIDAS DO TIME -->
      <div style="background:var(--surface); padding:12px; border-radius:8px; margin-bottom:14px; border:1px solid var(--line);">
        <div style="font-size:11px; text-transform:uppercase; color:var(--muted); font-weight:700; margin-bottom:8px;">Amostra de Partidas do Elenco (\${tfTeamLabel}: \${teamTotalMatches.toLocaleString('pt-BR')} partidas)</div>
        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; text-align:center;">
          <div style="background:var(--raised); padding:6px; border-radius:6px; border:1px solid var(--line);">
            <div style="font-size:10px; color:var(--muted);">CJ Stats</div>
            <div style="font-size:14px; font-weight:800; color:var(--lime);">\${teamCJMatches.toLocaleString('pt-BR')}</div>
          </div>
          <div style="background:var(--raised); padding:6px; border-radius:6px; border:1px solid var(--line);">
            <div style="font-size:10px; color:var(--muted);">FaceIT</div>
            <div style="font-size:14px; font-weight:800; color:#ffa94d;">\${teamFaceitMatches.toLocaleString('pt-BR')}</div>
          </div>
          <div style="background:var(--raised); padding:6px; border-radius:6px; border:1px solid var(--line);">
            <div style="font-size:10px; color:var(--muted);">CS normal</div>
            <div style="font-size:14px; font-weight:800; color:#74c0fc;">\${teamCSNormalMatches.toLocaleString('pt-BR')}</div>
          </div>
        </div>
      </div>

      <!-- FUNÇÕES E ARQUÉTIPOS -->
      <div style="background:var(--surface); padding:12px; border-radius:8px; margin-bottom:14px; border:1px solid var(--line);">
        <div style="font-size:11px; text-transform:uppercase; color:var(--muted); font-weight:700; margin-bottom:8px;">Distribuição de Funções & Balanço Tático</div>
        <div style="display:flex; flex-direction:column; gap:4px; font-size:12px;">
          \${diagnostics.map(d => \`<div>\${d}</div>\`).join('')}
        </div>
      </div>

      <!-- MAP POOL E VETOS -->
      <div style="background:var(--surface); padding:12px; border-radius:8px; border:1px solid var(--line); font-size:13px; line-height:1.6;">
        <div style="font-size:11px; text-transform:uppercase; color:var(--muted); font-weight:700; margin-bottom:8px;">Recomendações de Vetos & Picks (Faceit Active Duty • \${tfTeamLabel})</div>
        <div style="margin-bottom:4px;">🎯 <strong>Pick Prioritário #1:</strong> <span style="color:var(--lime); font-weight:800;">\${bestMap.name} (\${bestMap.avgWr}% WR médio)</span></div>
        <div style="margin-bottom:6px;">🎯 <strong>Pick Alternativo #2:</strong> <span style="color:var(--blue); font-weight:700;">\${secondMap.name} (\${secondMap.avgWr}% WR médio)</span></div>
        <div style="margin-bottom:4px;">🚫 <strong>Ban Prioritário #1:</strong> <span style="color:var(--coral); font-weight:800;">\${banMap.name} (\${banMap.avgWr}% WR médio)</span></div>
        <div>🚫 <strong>Ban Secundário #2:</strong> <span style="color:var(--amber); font-weight:700;">\${secondBan.name} (\${secondBan.avgWr}% WR médio)</span></div>
      </div>
    </div>
  \`;
}

// INDIVIDUAL PLAYER MAP MODAL
function openPlayerMapModal(playerName, mapId) {
  const player = participants.find(p => p.name === playerName);
  if (!player) return;
  const curStats = getPlayerStats(player, currentTimeframe);
  const prov = (player.provenanceByTimeframe && player.provenanceByTimeframe[currentTimeframe]) || player.matchProvenance;
  const totalProv = prov ? prov.total : (curStats.mapPoolSummary?.totalMatches || curStats.statsCJ.matchesPlayed);
  const mapData = (curStats.maps && curStats.maps[mapId]) || { name: mapId, short: mapId, matches: 0, wins: 0, losses: 0, winRate: 0, avgRating: 0, avgAdr: 0 };
  const tfName = currentTimeframe === '3m' ? 'Últimos 3 Meses' : (currentTimeframe === '6m' ? 'Últimos 6 Meses' : 'Último 1 Ano');

  const ratingDiff = (mapData.matches > 0 && curStats.statsCJ.rating > 0)
    ? (mapData.avgRating - curStats.statsCJ.rating).toFixed(2)
    : null;
  const adrDiff = (mapData.matches > 0 && curStats.statsCJ.adr > 0)
    ? (mapData.avgAdr - curStats.statsCJ.adr).toFixed(1)
    : null;

  let mapStatus = '⚪ Amostragem Neutra';
  let mapStatusColor = 'var(--muted)';
  let mapStatusBg = 'rgba(255,255,255,0.06)';
  if (mapData.matches >= (currentTimeframe === '3m' ? 1 : 2)) {
    if (mapData.winRate >= 55) {
      mapStatus = '🏆 Mapa Forte / Conforto';
      mapStatusColor = 'var(--lime)';
      mapStatusBg = 'rgba(212,245,138,0.15)';
    } else if (mapData.winRate <= 40) {
      mapStatus = '🚫 Zona de Risco / Veto';
      mapStatusColor = 'var(--coral)';
      mapStatusBg = 'rgba(255,107,107,0.15)';
    } else {
      mapStatus = '🟢 Desempenho Equilibrado';
      mapStatusColor = 'var(--blue)';
      mapStatusBg = 'rgba(142,197,252,0.15)';
    }
  }

  const activeDutyList = [
    { id: 'de_mirage', name: 'Mirage', short: 'MIR' },
    { id: 'de_inferno', name: 'Inferno', short: 'INF' },
    { id: 'de_nuke', name: 'Nuke', short: 'NUK' },
    { id: 'de_ancient', name: 'Ancient', short: 'ANC' },
    { id: 'de_anubis', name: 'Anubis', short: 'ANB' },
    { id: 'de_dust2', name: 'Dust II', short: 'D2' },
    { id: 'de_cache', name: 'Cache', short: 'CCH' }
  ];

  const mapSwitcherHtml = \`
    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:16px; padding-bottom:12px; border-bottom:1px solid var(--line);">
      <span style="font-size:11px; font-weight:700; color:var(--muted); align-self:center; margin-right:4px; text-transform:uppercase;">Alternar Mapa:</span>
      \${activeDutyList.map(m => {
        const isCurrent = m.id === mapId;
        const mInfo = curStats.maps[m.id] || { winRate: 0, matches: 0 };
        return \`
          <button type="button" onclick="openPlayerMapModal('\${playerName}', '\${m.id}')" style="padding:4px 8px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer; border:1px solid \${isCurrent ? 'var(--lime)' : 'var(--line)'}; background:\${isCurrent ? 'rgba(212,245,138,0.15)' : 'var(--raised)'}; color:\${isCurrent ? 'var(--lime)' : 'var(--muted)'}; transition:all .15s;">
            \${m.short} \${mInfo.matches > 0 ? '(' + mInfo.winRate + '%)' : '—'}
          </button>
        \`;
      }).join('')}
    </div>
  \`;

  const content = document.getElementById('player-map-modal-content');
  content.innerHTML = \`
    \${mapSwitcherHtml}

    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; background:var(--raised); border:1px solid var(--line); border-radius:12px; padding:16px; margin-bottom:16px;">
      <div style="display:flex; align-items:center; gap:12px;">
        <img src="\${player.avatar || DEFAULT_AVATAR}" onerror="this.onerror=null; this.src=DEFAULT_AVATAR;" style="width:52px; height:52px; border-radius:12px; object-fit:cover; border:2px solid var(--line);" alt="\${player.name}">
        <div>
          <div style="display:flex; align-items:center; gap:8px;">
            <h3 style="font-size:20px; font-weight:800; margin:0;">\${player.name}</h3>
            <span style="font-size:11px; font-weight:800; padding:2px 8px; border-radius:6px; background:\${player.role==='captain'?'rgba(212,245,138,0.2)':'rgba(116,192,252,0.15)'}; color:\${player.role==='captain'?'var(--lime)':'var(--blue)'};">
              \${player.role === 'captain' ? 'Capitão' : 'Pote ' + player.pote}
            </span>
          </div>
          <div style="font-size:12px; color:var(--muted); margin-top:3px;">
            Level \${player.faceit.level || '?'} · \${player.faceit.elo ? player.faceit.elo + ' ELO' : 'Faceit'} · \${curStats.playstyle.archetypeIcon} \${curStats.playstyle.archetype}
          </div>
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:22px; font-weight:900; color:var(--text); letter-spacing:-0.5px;">\${mapData.name}</div>
        <div style="display:inline-block; margin-top:3px; padding:3px 8px; border-radius:6px; font-size:11px; font-weight:800; background:\${mapStatusBg}; color:\${mapStatusColor}; border:1px solid \${mapStatusColor}40;">
          \${mapStatus}
        </div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; color:var(--muted); margin-bottom:12px; padding:0 4px;">
      <span>Amostragem ativa: <strong style="color:var(--lime);">\${tfName}</strong></span>
      <span>Faceit Active Duty Rotation</span>
    </div>

    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:10px; margin-bottom:16px;">
      <div style="background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:12px; text-align:center;">
        <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:var(--muted);">Taxa de Vitória</div>
        <div style="font-size:22px; font-weight:800; color:\${mapData.matches === 0 ? 'var(--subtle)' : (mapData.winRate >= 50 ? 'var(--green)' : 'var(--coral)')};">
          \${mapData.matches > 0 ? mapData.winRate + '%' : '—'}
        </div>
        <div style="font-size:11px; color:var(--muted); margin-top:2px;">
          \${mapData.wins}V - \${mapData.losses}D
        </div>
      </div>

      <div style="background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:12px; text-align:center;">
        <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:var(--muted);">Partidas no Mapa</div>
        <div style="font-size:22px; font-weight:800; color:var(--text);">\${mapData.matches}</div>
        <div style="font-size:11px; color:var(--muted); margin-top:2px;">
          \${totalProv > 0 ? Math.round((mapData.matches / totalProv) * 100) + '% da amostragem' : '0%'} (\${mapData.matches}/\${totalProv})
        </div>
      </div>

      <div style="background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:12px; text-align:center;">
        <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:var(--muted);">Rating no Mapa</div>
        <div style="font-size:22px; font-weight:800; color:\${mapData.avgRating >= 1.15 ? 'var(--lime)' : 'var(--text)'};">
          \${mapData.matches > 0 ? (mapData.avgRating || 0).toFixed(2) : '—'}
        </div>
        <div style="font-size:11px; color:\${ratingDiff !== null && Number(ratingDiff) >= 0 ? 'var(--green)' : (ratingDiff !== null ? 'var(--coral)' : 'var(--muted)')}; margin-top:2px;">
          \${ratingDiff !== null ? (Number(ratingDiff) >= 0 ? '+' + ratingDiff : ratingDiff) + ' vs geral' : 'Sem histórico'}
        </div>
      </div>

      <div style="background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:12px; text-align:center;">
        <div style="font-size:10px; font-weight:700; text-transform:uppercase; color:var(--muted);">ADR no Mapa</div>
        <div style="font-size:22px; font-weight:800; color:var(--text);">
          \${mapData.matches > 0 ? (mapData.avgAdr || 0).toFixed(1) : '—'}
        </div>
        <div style="font-size:11px; color:\${adrDiff !== null && Number(adrDiff) >= 0 ? 'var(--green)' : (adrDiff !== null ? 'var(--coral)' : 'var(--muted)')}; margin-top:2px;">
          \${adrDiff !== null ? (Number(adrDiff) >= 0 ? '+' + adrDiff : adrDiff) + ' vs geral' : 'Sem histórico'}
        </div>
      </div>
    </div>

    <div style="background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:14px; margin-bottom:16px;">
      <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
        <span>Aproveitamento: <strong>\${mapData.wins} vitórias</strong> / <strong>\${mapData.losses} derrotas</strong></span>
        <span style="font-weight:800; color:\${mapData.winRate >= 50 ? 'var(--green)' : 'var(--coral)'};">\${mapData.matches > 0 ? mapData.winRate + '%' : 'Sem jogos'}</span>
      </div>
      <div style="height:10px; background:#12151b; border-radius:5px; overflow:hidden; display:flex;">
        <div style="height:100%; width:\${mapData.matches > 0 ? mapData.winRate : 0}%; background:var(--green); transition:width .3s;"></div>
        <div style="height:100%; width:\${mapData.matches > 0 ? 100 - mapData.winRate : 0}%; background:var(--coral); transition:width .3s;"></div>
      </div>
    </div>

    <div style="background:var(--raised); border:1px solid var(--line); border-radius:10px; padding:14px; font-size:13px; line-height:1.5;">
      <strong style="color:var(--lime); display:block; margin-bottom:4px;">🎯 Parecer Tático no Mapa (\${mapData.name}):</strong>
      \${mapData.matches === 0 ? \`
        <span style="color:var(--muted);">\${player.name} ainda não possui partidas registradas na rotação competitiva de <strong>\${mapData.name}</strong> nesta amostragem (\${tfName}). Avalie se a equipe possui outros especialistas para cobrir este mapa.</span>
      \` : mapData.winRate >= 55 ? \`
        <span>Excelente opção de <strong>Pick Prioritário</strong>! \${player.name} tem um aproveitamento sólido de <strong>\${mapData.winRate}%</strong> em \${mapData.matches} partidas em <strong>\${mapData.name}</strong> com Rating \${(mapData.avgRating || 0).toFixed(2)}, trazendo conforto e segurança nas execuções táticas.</span>
      \` : mapData.winRate <= 40 ? \`
        <span>Alerta de <strong>Veto Recomendado</strong>. O histórico de \${player.name} em <strong>\${mapData.name}</strong> indica apenas <strong>\${mapData.winRate}%</strong> de vitórias em \${mapData.matches} partidas. Recomenda-se evitar o mapa no draft caso o adversário possua especialistas.</span>
      \` : \`
        <span>Desempenho regular em <strong>\${mapData.name}</strong> (\${mapData.winRate}% de vitórias em \${mapData.matches} jogos). O mapa pode ser considerado uma escolha flexível de confronto dependendo da sinergia dos companheiros de equipe.</span>
      \`}
    </div>
  \`;

  document.getElementById('player-map-dialog').showModal();
}

// INDIVIDUAL PLAYER DOSSIER MODAL LOGIC
function openPlayerDossier(playerName) {
  const player = participants.find(p => p.name.toLowerCase() === playerName.toLowerCase());
  if (!player) return;
  activeDossierPlayer = player;
  renderPlayerDossier(player, currentTimeframe);
  const dlg = document.getElementById('player-dossier-dialog');
  if (dlg && !dlg.open) dlg.showModal();
  try {
    history.replaceState(null, null, '#player=' + encodeURIComponent(player.name));
  } catch (e) {}
}

function closePlayerDossier() {
  activeDossierPlayer = null;
  const dlg = document.getElementById('player-dossier-dialog');
  if (dlg && dlg.open) dlg.close();
  if (window.location.hash.includes('player=')) {
    try {
      history.replaceState(null, null, window.location.pathname + window.location.search);
    } catch (e) {
      window.location.hash = '';
    }
  }
}

function renderPlayerDossier(player, tf = currentTimeframe) {
  const curStats = getPlayerStats(player, tf);
  const prov = (player.provenanceByTimeframe && player.provenanceByTimeframe[tf]) || player.matchProvenance;
  const tfName = tf === '3m' ? 'Últimos 3 Meses' : (tf === '6m' ? 'Últimos 6 Meses' : 'Último 1 Ano');
  const content = document.getElementById('player-dossier-content');
  if (!content) return;

  const titleEl = document.getElementById('player-dossier-title');
  if (titleEl) titleEl.textContent = 'Dossiê Tático · ' + player.name;
  const subEl = document.getElementById('player-dossier-sub');
  if (subEl) subEl.textContent = 'Raio-X tático individual, arquétipo, radar de habilidades, rivalidades e distribuição de mapas (' + tfName + ')';

  // Calculate Radar & Skill scores (normalized 35-98)
  const aimScore = Math.min(98, Math.max(35, Math.round(((curStats.statsCJ.headshotPercentage || 45) - 25) * 2.0)));
  const firepowerScore = Math.min(98, Math.max(35, Math.round(((curStats.statsCJ.adr || 70) - 50) * 1.9)));
  const entryScore = Math.min(98, Math.max(35, Math.round(((curStats.tactical.firstKillRate || 45) - 30) * 2.3)));
  const clutchScore = Math.min(98, Math.max(35, Math.round(((curStats.tactical.clutchRate || 20) - 5) * 2.8)));
  const supportScore = Math.min(98, Math.max(35, Math.round(((curStats.tactical.flashSuccesses / Math.max(1, curStats.statsCJ.matchesPlayed)) * 10) + ((curStats.tactical.utilityDamage / Math.max(1, curStats.statsCJ.matchesPlayed)) / 3.5))));
  const ratingScore = Math.min(98, Math.max(35, Math.round(((curStats.statsCJ.rating || 1.0) - 0.6) * 130)));

  const skills = [
    { name: 'Abertura (Entry)', score: entryScore, desc: Number(curStats.tactical.firstKillRate || 0).toFixed(1) + '% de First Kills', color: '#ff7d66' },
    { name: 'Mira (Aim / HS)', score: aimScore, desc: Number(curStats.statsCJ.headshotPercentage || 0).toFixed(1) + '% HS · K/D ' + Number(curStats.statsCJ.kd || 0).toFixed(2), color: '#8ec5fc' },
    { name: 'Potência (ADR)', score: firepowerScore, desc: Number(curStats.statsCJ.adr || 0).toFixed(1) + ' dano médio/round', color: '#ffc078' },
    { name: 'Regularidade', score: ratingScore, desc: 'Rating StatsCJ ' + Number(curStats.statsCJ.rating || 0).toFixed(2), color: 'var(--lime)' },
    { name: 'Frio no Clutch', score: clutchScore, desc: Number(curStats.tactical.clutchRate || 0).toFixed(1) + '% vitórias em clutch', color: '#d1b3ff' },
    { name: 'Suporte & Flashes', score: supportScore, desc: (curStats.tactical.utilityDamage || 0).toLocaleString('pt-BR') + ' dmg utilitária', color: '#51cf66' }
  ];

  // SVG Hexagon Radar calculation
  const cx = 110;
  const cy = 110;
  const rMax = 75;
  const levels = [0.25, 0.5, 0.75, 1.0];

  const gridHexagons = levels.map(lvl => {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3 - Math.PI / 2;
      const x = (cx + rMax * lvl * Math.cos(angle)).toFixed(1);
      const y = (cy + rMax * lvl * Math.sin(angle)).toFixed(1);
      pts.push(x + ',' + y);
    }
    return \`<polygon points="\${pts.join(' ')}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1" />\`;
  }).join('');

  const gridSpokes = [];
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3 - Math.PI / 2;
    const x = (cx + rMax * Math.cos(angle)).toFixed(1);
    const y = (cy + rMax * Math.sin(angle)).toFixed(1);
    gridSpokes.push(\`<line x1="\${cx}" y1="\${cy}" x2="\${x}" y2="\${y}" stroke="rgba(255,255,255,0.12)" stroke-width="1" />\`);
  }

  const polygonPoints = skills.map((s, i) => {
    const angle = i * Math.PI / 3 - Math.PI / 2;
    const dist = (s.score / 100) * rMax;
    const x = (cx + dist * Math.cos(angle)).toFixed(1);
    const y = (cy + dist * Math.sin(angle)).toFixed(1);
    return x + ',' + y;
  }).join(' ');

  const labelOffsets = [
    { text: 'Abertura', x: 110, y: 18, anchor: 'middle' },
    { text: 'Mira', x: 195, y: 65, anchor: 'start' },
    { text: 'ADR', x: 195, y: 165, anchor: 'start' },
    { text: 'Rating', x: 110, y: 202, anchor: 'middle' },
    { text: 'Clutch', x: 25, y: 165, anchor: 'end' },
    { text: 'Suporte', x: 25, y: 65, anchor: 'end' }
  ];

  const svgLabels = labelOffsets.map(l => {
    return \`<text x="\${l.x}" y="\${l.y}" text-anchor="\${l.anchor}" fill="var(--muted)" font-size="10" font-weight="700">\${l.text}</text>\`;
  }).join('');

  const svgRadar = \`
    <svg viewBox="0 0 220 220" style="width:100%; max-width:240px; height:auto; margin:0 auto; display:block;">
      \${gridHexagons}
      \${gridSpokes.join('')}
      <polygon points="\${polygonPoints}" fill="rgba(212,245,138,0.28)" stroke="var(--lime)" stroke-width="2.5" />
      \${skills.map((s, i) => {
        const angle = i * Math.PI / 3 - Math.PI / 2;
        const dist = (s.score / 100) * rMax;
        const x = (cx + dist * Math.cos(angle)).toFixed(1);
        const y = (cy + dist * Math.sin(angle)).toFixed(1);
        return \`<circle cx="\${x}" cy="\${y}" r="3.5" fill="var(--lime)" stroke="var(--surface)" stroke-width="1.5" />\`;
      }).join('')}
      \${svgLabels}
    </svg>
  \`;

  // Active duty maps table
  const activeDutyList = [
    { id: 'de_mirage', name: 'Mirage', short: 'MIR' },
    { id: 'de_inferno', name: 'Inferno', short: 'INF' },
    { id: 'de_nuke', name: 'Nuke', short: 'NUK' },
    { id: 'de_ancient', name: 'Ancient', short: 'ANC' },
    { id: 'de_anubis', name: 'Anubis', short: 'ANB' },
    { id: 'de_dust2', name: 'Dust II', short: 'D2' },
    { id: 'de_cache', name: 'Cache', short: 'CCH' }
  ];

  const mapsRows = activeDutyList.map(mInfo => {
    const m = (curStats.maps && curStats.maps[mInfo.id]) || { name: mInfo.name, short: mInfo.short, matches: 0, wins: 0, losses: 0, winRate: 0, avgRating: 0, avgAdr: 0 };
    const minMatches = tf === '3m' ? 1 : 2;
    let badgeClass = 'tag-badge';
    let badgeText = '⚪ Neutro';
    if (m.matches >= minMatches) {
      if (m.winRate >= 55) {
        badgeClass = 'tag-badge tag-good';
        badgeText = '🏆 Conforto';
      } else if (m.winRate <= 40) {
        badgeClass = 'tag-badge tag-bad';
        badgeText = '🚫 Veto';
      } else {
        badgeClass = 'tag-badge';
        badgeText = '🟢 Equilibrado';
      }
    }
    return \`
      <tr>
        <td style="text-align:left; font-weight:700;">
          <span style="display:inline-block; width:34px; padding:2px 4px; border-radius:4px; background:var(--raised); font-size:10px; text-align:center; margin-right:6px; color:var(--muted); border:1px solid var(--line);">\${mInfo.short}</span>
          \${mInfo.name}
        </td>
        <td><strong>\${m.matches}</strong></td>
        <td><span style="color:var(--green);">\${m.wins}V</span> - <span style="color:var(--coral);">\${m.losses}D</span></td>
        <td>
          <div style="display:flex; align-items:center; justify-content:center; gap:8px;">
            <div style="width:48px; height:6px; background:rgba(255,255,255,0.08); border-radius:3px; overflow:hidden;">
              <div style="width:\${m.matches > 0 ? m.winRate : 0}%; height:100%; background:\${m.winRate >= 50 ? 'var(--green)' : 'var(--coral)'};"></div>
            </div>
            <strong style="color:\${m.matches === 0 ? 'var(--subtle)' : (m.winRate >= 50 ? 'var(--green)' : 'var(--coral)')};">\${m.matches > 0 ? m.winRate + '%' : '—'}</strong>
          </div>
        </td>
        <td style="font-weight:700; color:\${m.avgRating >= 1.15 ? 'var(--lime)' : 'var(--text)'};">\${m.matches > 0 ? (m.avgRating || 0).toFixed(2) : '—'}</td>
        <td>\${m.matches > 0 ? (m.avgAdr || 0).toFixed(1) : '—'}</td>
        <td><span class="\${badgeClass}">\${badgeText}</span></td>
        <td>
          <button type="button" class="nav-btn" style="padding:2px 8px; font-size:11px;" onclick="openPlayerMapModal('\${player.name}', '\${mInfo.id}')">
            🔍 Raio-X
          </button>
        </td>
      </tr>
    \`;
  }).join('');

  // Rivalries calculations
  const carrascoCount = player.nemesis.carrascoCount || player.nemesis.carrascoWins || 0;
  const carrascoLossPct = carrascoCount > 0 ? Math.round((player.nemesis.carrascoWins / carrascoCount) * 100) : 0;
  const patoCount = player.nemesis.patoCount || player.nemesis.patoWins || 0;
  const patoWinPct = patoCount > 0 ? Math.round((player.nemesis.patoWins / patoCount) * 100) : 0;

  // Streaks format
  const streakText = curStats.statsCJ.currentStreak > 0
    ? '🔥 ' + curStats.statsCJ.currentStreak + ' vitórias seguidas'
    : (curStats.statsCJ.currentStreak < 0
      ? '❄️ ' + Math.abs(curStats.statsCJ.currentStreak) + ' derrotas seguidas'
      : 'Sequência neutra (0)');
  const longestStreakText = curStats.statsCJ.longestWinStreak + ' vitórias consecutivas';

  content.innerHTML = \`
    <!-- DOSSIER HERO BAR -->
    <div class="dossier-hero">
      <div class="dossier-player-info">
        <img src="\${player.avatar || DEFAULT_AVATAR}" onerror="this.onerror=null; this.src=DEFAULT_AVATAR;" alt="\${player.name}" class="dossier-avatar">
        <div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <h3 style="font-size:24px; font-weight:900; margin:0; letter-spacing:-0.5px;">\${player.name}</h3>
            <span class="pote-badge \${player.role === 'captain' ? 'pote-cap' : 'pote-' + player.pote}">
              \${player.role === 'captain' ? 'Capitão' : 'Pote ' + player.pote}
            </span>
            <span style="font-size:12px; font-weight:800; color:var(--text); background:var(--surface); border:1px solid var(--line); padding:3px 8px; border-radius:6px;">
              PR \${player.simulatorPR.toFixed(3)}
            </span>
          </div>
          <div style="display:flex; align-items:center; gap:10px; margin-top:5px; font-size:12px; color:var(--muted); flex-wrap:wrap;">
            <span style="color:#ffa94d; font-weight:700;">🟠 Faceit Level \${player.faceit.level || '?'} (\${player.faceit.elo ? player.faceit.elo + ' ELO' : '—'})</span>
            <span>•</span>
            <span style="color:var(--text);">\${curStats.playstyle.archetypeIcon} \${curStats.playstyle.archetype}</span>
            <span>•</span>
            <span style="color:var(--muted);">StatsCJ #\${curStats.statsCJ.position || '—'} (\${curStats.statsCJ.rankingPoints || '—'} pts)</span>
          </div>
        </div>
      </div>

      <!-- TIMEFRAME SELECTOR -->
      <div class="dossier-timeframe-wrap" role="group" aria-label="Alternar período no dossiê">
        <span style="font-size:10px; font-weight:800; text-transform:uppercase; color:var(--muted); padding:0 4px;">Período:</span>
        <button type="button" class="dossier-timeframe-btn \${tf === '3m' ? 'active' : ''}" data-timeframe="3m" onclick="switchTimeframe('3m')">3 Meses</button>
        <button type="button" class="dossier-timeframe-btn \${tf === '6m' ? 'active' : ''}" data-timeframe="6m" onclick="switchTimeframe('6m')">6 Meses</button>
        <button type="button" class="dossier-timeframe-btn \${tf === '1y' ? 'active' : ''}" data-timeframe="1y" onclick="switchTimeframe('1y')">1 Ano</button>
      </div>
    </div>

    <!-- TACTICAL SUMMARY & PROVENANCE -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:12px; margin-bottom:16px;">
      <div class="dossier-section" style="margin-bottom:0;">
        <div class="dossier-section-title">
          <span>🎯 Perfil de Atuação & Arquétipo</span>
          <span style="font-size:11px; font-weight:700; color:var(--lime);">\${curStats.costBenefit.status}</span>
        </div>
        <p style="font-size:13px; color:var(--text); line-height:1.5; margin-bottom:10px;">
          \${curStats.playstyle.archetypeDesc}
        </p>
        <div style="display:flex; gap:6px; flex-wrap:wrap; font-size:11px;">
          \${curStats.costBenefit.diff >= 0.08 ? '<span class="tag-badge tag-bargain">💎 Barganha no Pote (diff +' + curStats.costBenefit.diff.toFixed(3) + ')</span>' : ''}
          \${curStats.costBenefit.diff <= -0.08 ? '<span class="tag-badge tag-bad">⚠️ PR Inflado (diff ' + curStats.costBenefit.diff.toFixed(3) + ')</span>' : ''}
          \${Math.abs(curStats.costBenefit.diff) < 0.08 ? '<span class="tag-badge tag-good">⚖️ Preço Equilibrado (diff ' + (curStats.costBenefit.diff >= 0 ? '+' : '') + curStats.costBenefit.diff.toFixed(3) + ')</span>' : ''}
        </div>
      </div>

      <div class="dossier-section" style="margin-bottom:0;">
        <div class="dossier-section-title">
          <span>📊 Amostragem & Proveniência</span>
          <span style="font-size:11px; color:var(--muted); font-weight:700;">\${tfName}</span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; text-align:center; margin-bottom:8px;">
          <div style="background:var(--raised); padding:8px; border-radius:8px; border:1px solid var(--line);">
            <div style="font-size:10px; color:var(--muted);">🏆 CJ Stats</div>
            <div style="font-size:16px; font-weight:800; color:var(--lime);">\${(prov ? prov.cjStats : curStats.statsCJ.matchesPlayed).toLocaleString('pt-BR')}</div>
          </div>
          <div style="background:var(--raised); padding:8px; border-radius:8px; border:1px solid var(--line);">
            <div style="font-size:10px; color:var(--muted);">🟠 FaceIT</div>
            <div style="font-size:16px; font-weight:800; color:#ffa94d;">\${(prov ? prov.faceit : 0).toLocaleString('pt-BR')}</div>
          </div>
          <div style="background:var(--raised); padding:8px; border-radius:8px; border:1px solid var(--line);">
            <div style="font-size:10px; color:var(--muted);">🎯 CS normal</div>
            <div style="font-size:16px; font-weight:800; color:#74c0fc;">\${(prov ? prov.csNormal : 0).toLocaleString('pt-BR')}</div>
          </div>
        </div>
        <div style="font-size:11px; color:var(--muted); text-align:right;">
          Total avaliado no período: <strong style="color:var(--text);">\${(prov ? prov.total : curStats.statsCJ.matchesPlayed).toLocaleString('pt-BR')} partidas</strong>
        </div>
      </div>
    </div>

    <!-- CORE STATS 8-METRIC GRID -->
    <div class="dossier-section">
      <div class="dossier-section-title">
        <span>📈 Métricas Principais Consolidadas</span>
        <span style="font-size:11px; color:var(--muted); font-weight:700;">\${curStats.statsCJ.matchesPlayed} partidas disputadas (\${curStats.statsCJ.wins}V - \${curStats.statsCJ.losses}D)</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; text-align:center;">
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">Rating StatsCJ</div>
          <div style="font-size:20px; font-weight:900; color:\${curStats.statsCJ.rating >= 1.15 ? 'var(--lime)' : 'var(--text)'};">\${Number(curStats.statsCJ.rating || 0).toFixed(2)}</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">\${curStats.statsCJ.rating >= 1.15 ? 'Destaque de Impacto' : 'Aproveitamento geral'}</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">ADR (Dano/Round)</div>
          <div style="font-size:20px; font-weight:900; color:var(--text);">\${Number(curStats.statsCJ.adr || 0).toFixed(1)}</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">Dano médio causado</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">K/D Ratio</div>
          <div style="font-size:20px; font-weight:900; color:\${curStats.statsCJ.kd >= 1.10 ? 'var(--lime)' : (curStats.statsCJ.kd < 0.90 ? 'var(--coral)' : 'var(--text)')};">\${Number(curStats.statsCJ.kd || 0).toFixed(2)}</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">Abates / Mortes</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">Taxa de Vitória</div>
          <div style="font-size:20px; font-weight:900; color:\${curStats.statsCJ.winRate >= 50 ? 'var(--green)' : 'var(--coral)'};">\${Number(curStats.statsCJ.winRate || 0).toFixed(1)}%</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">\${curStats.statsCJ.wins}V · \${curStats.statsCJ.losses}D</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">KPR (Kills/Round)</div>
          <div style="font-size:20px; font-weight:900; color:var(--text);">\${Number(curStats.statsCJ.kr || (curStats.statsCJ.kills / 20) || 0).toFixed(2)}</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">Média: \${Number(curStats.statsCJ.kills || 0).toFixed(1)}K / jogo</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">Headshot %</div>
          <div style="font-size:20px; font-weight:900; color:var(--text);">\${Number(curStats.statsCJ.headshotPercentage || 0).toFixed(1)}%</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">Precisão na cabeça</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">Sequência Atual</div>
          <div style="font-size:15px; font-weight:800; color:\${curStats.statsCJ.currentStreak > 0 ? 'var(--lime)' : (curStats.statsCJ.currentStreak < 0 ? 'var(--coral)' : 'var(--muted)')};">\${streakText}</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">Recorde: \${longestStreakText}</div>
        </div>
        <div style="background:var(--raised); padding:10px; border-radius:8px; border:1px solid var(--line);">
          <div style="font-size:10px; color:var(--muted); text-transform:uppercase; font-weight:700;">Médias K / D / A</div>
          <div style="font-size:14px; font-weight:800; color:var(--text);">\${Number(curStats.statsCJ.kills || 0).toFixed(1)} / \${Number(curStats.statsCJ.deaths || 0).toFixed(1)} / \${Number(curStats.statsCJ.assists || 0).toFixed(1)}</div>
          <div style="font-size:10px; color:var(--muted); margin-top:2px;">Por partida jogada</div>
        </div>
      </div>
    </div>

    <!-- TACTICAL RADAR & ATTRIBUTES -->
    <div class="dossier-section">
      <div class="dossier-section-title">
        <span>⚡ Radar Tático & Diagnóstico de Atributos</span>
        <span style="font-size:11px; color:var(--lime); font-weight:700;">Hexágono de Performance Competitiva</span>
      </div>
      <div class="radar-grid-layout">
        <div>
          \${svgRadar}
        </div>
        <div>
          <div style="margin-bottom:12px;">
            \${skills.map(s => \`
              <div class="skill-meter-row">
                <div class="skill-meter-labels">
                  <span>\${s.name} <small style="font-weight:400; color:var(--muted); margin-left:4px;">(\${s.desc})</small></span>
                  <span style="color:\${s.color}; font-weight:800;">\${s.score}/100</span>
                </div>
                <div class="skill-meter-track">
                  <div class="skill-meter-fill" style="width:\${s.score}%; background:\${s.color};"></div>
                </div>
              </div>
            \`).join('')}
          </div>

          <div style="display:flex; flex-direction:column; gap:8px; margin-top:14px; padding-top:12px; border-top:1px solid var(--line);">
            <div>
              <strong style="font-size:11px; color:var(--green); text-transform:uppercase; display:block; margin-bottom:4px;">✓ Pontos Fortes Mapeados:</strong>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                \${curStats.playstyle.strengths && curStats.playstyle.strengths.length > 0 
                  ? curStats.playstyle.strengths.map(st => \`<span class="tag-badge tag-good">✓ \${st}</span>\`).join('')
                  : '<span style="font-size:12px; color:var(--muted);">Perfil consistente e equilibrado</span>'}
              </div>
            </div>
            <div>
              <strong style="font-size:11px; color:var(--coral); text-transform:uppercase; display:block; margin-bottom:4px;">! Pontos de Atenção & Risco:</strong>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                \${curStats.playstyle.weaknesses && curStats.playstyle.weaknesses.length > 0 
                  ? curStats.playstyle.weaknesses.map(wk => \`<span class="tag-badge tag-bad">! \${wk}</span>\`).join('')
                  : '<span class="tag-badge" style="background:rgba(255,255,255,0.06); color:var(--muted);">Nenhum ponto fraco crítico registrado</span>'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- TACTICAL DRILLDOWN: OPENINGS, CLUTCHES, UTILITIES -->
    <div class="dossier-section">
      <div class="dossier-section-title">
        <span>🎯 Impacto Tático: Duelos de Abertura, Clutches e Utilitárias</span>
        <span style="font-size:11px; color:var(--muted); font-weight:700;">Fundamentos de Round</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px;">
        <div style="background:var(--raised); border:1px solid var(--line); border-radius:10px; padding:12px;">
          <strong style="font-size:12px; color:var(--lime); display:block; margin-bottom:6px;">🚀 Duelos de Abertura (First Kills)</strong>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
            <span>Aproveitamento em duelos:</span>
            <strong style="color:var(--text);">\${curStats.tactical.firstKills} FK / \${curStats.tactical.firstDeaths} FD</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
            <span>Taxa de Vitória no Duelo:</span>
            <strong style="color:\${curStats.tactical.firstKillRate >= 50 ? 'var(--green)' : 'var(--coral)'};">\${Number(curStats.tactical.firstKillRate || 0).toFixed(1)}%</strong>
          </div>
          <div style="width:100%; height:8px; background:rgba(255,255,255,0.08); border-radius:4px; overflow:hidden; display:flex;">
            <div style="width:\${curStats.tactical.firstKillRate}%; height:100%; background:var(--lime);"></div>
            <div style="width:\${100 - curStats.tactical.firstKillRate}%; height:100%; background:var(--coral);"></div>
          </div>
        </div>

        <div style="background:var(--raised); border:1px solid var(--line); border-radius:10px; padding:12px;">
          <strong style="font-size:12px; color:var(--blue); display:block; margin-bottom:6px;">🛡️ Clutches & Fim de Round</strong>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
            <span>1v1 Clutches Vencidos:</span>
            <strong>\${curStats.tactical.clutch1v1} de \${curStats.tactical.clutch1v1Attempts} (\${curStats.tactical.clutch1v1Attempts > 0 ? Math.round((curStats.tactical.clutch1v1 / curStats.tactical.clutch1v1Attempts) * 100) : 0}%)</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
            <span>Total Clutches Vencidos:</span>
            <strong>\${curStats.tactical.clutchWins} de \${curStats.tactical.clutchAttempts} (\${Number(curStats.tactical.clutchRate || 0).toFixed(1)}%)</strong>
          </div>
          <div style="font-size:11px; color:var(--muted); margin-top:6px;">
            Capacidade de decisão sob pressão em situações de desvantagem numérica.
          </div>
        </div>

        <div style="background:var(--raised); border:1px solid var(--line); border-radius:10px; padding:12px;">
          <strong style="font-size:12px; color:#51cf66; display:block; margin-bottom:6px;">💡 Utilitárias & Destaques Especiais</strong>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
            <span>Dano com Granadas:</span>
            <strong>\${(curStats.tactical.utilityDamage || 0).toLocaleString('pt-BR')} dmg</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">
            <span>Flashes Eficientes:</span>
            <strong>\${curStats.tactical.flashSuccesses || 0} cegueiras</strong>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-top:6px; padding-top:6px; border-top:1px solid var(--line);">
            <span>Aces (Penta Kills): <strong style="color:var(--gold);">\${curStats.tactical.pentaKills || 0}</strong></span>
            <span>Facadas: <strong style="color:var(--coral);">\${curStats.tactical.knifeKills || 0}</strong></span>
          </div>
        </div>
      </div>
    </div>

    <!-- RIVALRIES & SYNERGIES (4 CARDS) -->
    <div class="dossier-section">
      <div class="dossier-section-title">
        <span>⚔️ Rivalidades & Sinergias (Histórico Direto)</span>
        <span style="font-size:11px; color:var(--muted); font-weight:700;">Confrontos Pessoais & Melhores Parceiros</span>
      </div>
      <div class="rivalry-grid-modal">
        <div class="rivalry-card">
          <div style="display:flex; align-items:center; gap:6px; font-size:11px; text-transform:uppercase; font-weight:800; color:var(--coral);">
            <span>💀</span> Carrasco Principal
          </div>
          \${player.nemesis.carrascoNickname ? \`
            <strong style="font-size:16px; color:var(--text); margin-top:2px;">\${player.nemesis.carrascoNickname}</strong>
            <div style="font-size:12px; color:var(--coral); font-weight:700; margin-top:2px;">
              \${player.nemesis.carrascoWins} derrotas em \${carrascoCount} jogos (\${carrascoLossPct}% derrotas)
            </div>
            <div style="font-size:11px; color:var(--muted); margin-top:2px;">
              Adversário contra quem este atleta tem o pior aproveitamento direto.
            </div>
          \` : '<div style="font-size:12px; color:var(--muted); margin-top:4px;">Nenhum carrasco mapeado.</div>'}
        </div>

        <div class="rivalry-card">
          <div style="display:flex; align-items:center; gap:6px; font-size:11px; text-transform:uppercase; font-weight:800; color:var(--lime);">
            <span>🦆</span> Freguês Favorito
          </div>
          \${player.nemesis.patoNickname ? \`
            <strong style="font-size:16px; color:var(--text); margin-top:2px;">\${player.nemesis.patoNickname}</strong>
            <div style="font-size:12px; color:var(--lime); font-weight:700; margin-top:2px;">
              \${player.nemesis.patoWins} vitórias em \${patoCount} jogos (\${patoWinPct}% vitórias)
            </div>
            <div style="font-size:11px; color:var(--muted); margin-top:2px;">
              Adversário contra quem este atleta tem o histórico mais dominante.
            </div>
          \` : '<div style="font-size:12px; color:var(--muted); margin-top:4px;">Nenhum freguês mapeado.</div>'}
        </div>

        <div class="rivalry-card">
          <div style="display:flex; align-items:center; gap:6px; font-size:11px; text-transform:uppercase; font-weight:800; color:var(--green);">
            <span>🍀</span> Amuleto da Sorte
          </div>
          \${player.nemesis.amuletoNickname ? \`
            <strong style="font-size:16px; color:var(--text); margin-top:2px;">\${player.nemesis.amuletoNickname}</strong>
            <div style="font-size:12px; color:var(--green); font-weight:700; margin-top:2px;">
              \${player.nemesis.amuletoWinRate}% de vitórias juntos
            </div>
            <div style="font-size:11px; color:var(--muted); margin-top:2px;">
              Melhor taxa de vitórias quando jogam na mesma equipe.
            </div>
          \` : '<div style="font-size:12px; color:var(--muted); margin-top:4px;">Nenhum amuleto mapeado.</div>'}
        </div>

        <div class="rivalry-card">
          <div style="display:flex; align-items:center; gap:6px; font-size:11px; text-transform:uppercase; font-weight:800; color:var(--amber);">
            <span>⚡</span> Kriptonita Tática
          </div>
          \${player.nemesis.kriptoniaNickname ? \`
            <strong style="font-size:16px; color:var(--text); margin-top:2px;">\${player.nemesis.kriptoniaNickname}</strong>
            <div style="font-size:12px; color:var(--amber); font-weight:700; margin-top:2px;">
              \${player.nemesis.kritoniaWinRate}% de vitórias juntos
            </div>
            <div style="font-size:11px; color:var(--muted); margin-top:2px;">
              Menor taxa de vitórias quando escalados no mesmo time.
            </div>
          \` : '<div style="font-size:12px; color:var(--muted); margin-top:4px;">Nenhuma kriptonita mapeada.</div>'}
        </div>
      </div>
    </div>

    <!-- MAP POOL FULL BREAKDOWN TABLE -->
    <div class="dossier-section">
      <div class="dossier-section-title">
        <span>🗺️ Distribuição de Mapas na Rotação Ativa (Faceit Active Duty)</span>
        <span style="font-size:11px; color:var(--lime); font-weight:700;">✓ 100% em sink com \${prov ? prov.total : curStats.statsCJ.matchesPlayed} partidas disputadas (Faceit + Valve + CJ)</span>
      </div>
      <div style="overflow-x:auto;">
        <table class="dossier-map-table">
          <thead>
            <tr>
              <th style="text-align:left;">Mapa</th>
              <th>Partidas</th>
              <th>V / D</th>
              <th>Winrate</th>
              <th>Rating</th>
              <th>ADR</th>
              <th>Status</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            \${mapsRows}
          </tbody>
          <tfoot>
            <tr style="border-top:2px solid var(--line-strong); font-weight:800; background:rgba(255,255,255,0.04);">
              <td style="text-align:left;">
                <span style="display:inline-block; padding:2px 6px; border-radius:4px; background:var(--raised); font-size:10px; color:var(--lime); margin-right:6px; border:1px solid rgba(212,245,138,0.3);">TOTAL</span>
                Consolidado (\${tfName})
              </td>
              <td><strong>\${prov ? prov.total : curStats.statsCJ.matchesPlayed}</strong></td>
              <td><span style="color:var(--green);">\${curStats.mapPoolSummary?.wins ?? Object.values(curStats.maps).reduce((a, b) => a + b.wins, 0)}V</span> - <span style="color:var(--coral);">\${curStats.mapPoolSummary?.losses ?? Object.values(curStats.maps).reduce((a, b) => a + b.losses, 0)}D</span></td>
              <td>
                <strong style="color:\${curStats.statsCJ.winRate >= 50 ? 'var(--green)' : 'var(--coral)'};">\${Number(curStats.statsCJ.winRate || 0).toFixed(1)}%</strong>
              </td>
              <td style="font-weight:700; color:\${curStats.statsCJ.rating >= 1.15 ? 'var(--lime)' : 'var(--text)'};">\${Number(curStats.statsCJ.rating || 0).toFixed(2)}</td>
              <td>\${Number(curStats.statsCJ.adr || 0).toFixed(1)}</td>
              <td><span class="tag-badge tag-good">✓ 100% Sincronizado</span></td>
              <td><span style="font-size:10px; color:var(--muted);">Total Disponível</span></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div style="font-size:12px; color:var(--muted); margin-top:8px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <span>✓ <strong>100% das partidas disputadas disponíveis</strong> (\${prov ? prov.total : curStats.statsCJ.matchesPlayed} partidas em \${tfName}: \${prov ? prov.cjStats : 0} CJ + \${prov ? prov.faceit : 0} FaceIT + \${prov ? prov.csNormal : 0} CS normal) estão equalizadas e sincronizadas entre os 7 mapas competitivos ativos.</span>
        <span style="color:var(--lime); font-weight:700;">\${curStats.mapPoolSummary?.wins ?? Object.values(curStats.maps).reduce((a, b) => a + b.wins, 0)} vitórias / \${curStats.mapPoolSummary?.losses ?? Object.values(curStats.maps).reduce((a, b) => a + b.losses, 0)} derrotas somadas</span>
      </div>
    </div>

    <!-- ANÁLISE TÁTICA & OTIMIZAÇÃO DE ESTILO DE JOGO (DOSSIÊ REVIEW) -->
    \${player.tacticalReview ? \`
    <div class="dossier-section" style="background:rgba(212,245,138,0.02); border:1px solid rgba(212,245,138,0.18); border-radius:12px; padding:16px; margin-bottom:16px;">
      <div class="dossier-section-title" style="color:var(--lime); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <span>🔍 Análise Tática & Otimização de Estilo de Jogo</span>
        <span style="font-size:11px; text-transform:none; font-weight:700; background:rgba(212,245,138,0.12); color:var(--lime); padding:3px 10px; border-radius:999px; border:1px solid rgba(212,245,138,0.3);">
          Raio-X Aprofundado
        </span>
      </div>

      <!-- VEREDITO -->
      <div style="margin-bottom:12px; padding:10px 14px; background:rgba(255,255,255,0.03); border-left:4px solid var(--lime); border-radius:4px;">
        <div style="font-size:10px; text-transform:uppercase; font-weight:800; color:var(--muted); letter-spacing:0.5px; margin-bottom:2px;">Veredito Tático</div>
        <div style="font-size:13px; font-weight:700; color:var(--text); line-height:1.4;">"\${player.tacticalReview.verdict}"</div>
      </div>

      <!-- DIAGNÓSTICO -->
      <div style="font-size:12px; color:var(--muted); line-height:1.6; margin-bottom:14px; text-align:justify; background:rgba(0,0,0,0.15); padding:10px 12px; border-radius:6px; border:1px solid var(--line);">
        \${player.tacticalReview.diagnosis}
      </div>

      <!-- PONTOS FORTES E GARGALOS (2 COLUNAS) -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:12px; margin-bottom:14px;">
        <!-- PONTOS FORTES -->
        <div style="background:rgba(46,204,113,0.04); border:1px solid rgba(46,204,113,0.2); border-radius:8px; padding:12px;">
          <div style="font-size:11px; font-weight:800; color:var(--green); text-transform:uppercase; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
            <span>🟢 Pontos Fortes & Vantagens</span>
          </div>
          <ul style="margin:0; padding-left:16px; font-size:12px; color:var(--text); line-height:1.5;">
            \${(player.tacticalReview.strengths || []).map(s => \`<li style="margin-bottom:4px;">\${s}</li>\`).join('')}
          </ul>
        </div>

        <!-- GARGALOS -->
        <div style="background:rgba(255,107,107,0.04); border:1px solid rgba(255,107,107,0.2); border-radius:8px; padding:12px;">
          <div style="font-size:11px; font-weight:800; color:var(--coral); text-transform:uppercase; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
            <span>🔴 Gargalos Críticos & Onde Perde Rounds</span>
          </div>
          <ul style="margin:0; padding-left:16px; font-size:12px; color:var(--text); line-height:1.5;">
            \${(player.tacticalReview.bottlenecks || []).map(b => \`<li style="margin-bottom:4px;">\${b}</li>\`).join('')}
          </ul>
        </div>
      </div>

      <!-- PLANO DE OTIMIZAÇÃO (AÇÕES PRÁTICAS) -->
      <div style="background:rgba(255,255,255,0.02); border:1px solid var(--line); border-radius:8px; padding:12px; margin-bottom:14px;">
        <div style="font-size:11px; font-weight:800; color:var(--lime); text-transform:uppercase; margin-bottom:8px;">
          🎯 Plano de Ação: Como Otimizar o Estilo de Jogo
        </div>
        <ol style="margin:0; padding-left:16px; font-size:12px; color:var(--text); line-height:1.6;">
          \${(player.tacticalReview.playstyleOptimization || []).map(opt => \`<li style="margin-bottom:4px;">\${opt}</li>\`).join('')}
        </ol>
      </div>

      <!-- MAP POOL ADVICE & CAPTAIN TIPS -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:12px;">
        <div style="background:rgba(255,255,255,0.02); border:1px solid var(--line); border-radius:8px; padding:10px 12px; font-size:12px;">
          <div style="font-weight:800; font-size:11px; color:var(--muted); text-transform:uppercase; margin-bottom:6px;">🗺️ Conselho de Vetos & Mapas</div>
          <div style="margin-bottom:4px;"><strong style="color:var(--green);">Melhores:</strong> \${player.tacticalReview.mapPoolAdvice?.best || '-'}</div>
          <div style="margin-bottom:4px;"><strong style="color:var(--coral);">Evitar:</strong> \${player.tacticalReview.mapPoolAdvice?.worst || '-'}</div>
          <div><strong style="color:var(--coral);">Veto Prioritário:</strong> <code style="background:rgba(255,107,107,0.15); color:var(--coral); padding:2px 6px; border-radius:4px; font-weight:700;">\${player.tacticalReview.mapPoolAdvice?.vetoPriority || '-'}</code></div>
        </div>

        <div style="background:rgba(255,255,255,0.02); border:1px solid var(--line); border-radius:8px; padding:10px 12px; font-size:12px;">
          <div style="font-weight:800; font-size:11px; color:var(--muted); text-transform:uppercase; margin-bottom:6px;">👑 Dica para o Capitão & Sinergia</div>
          <div style="color:var(--text); line-height:1.5;">\${player.tacticalReview.captainTips || '-'}</div>
        </div>
      </div>
    </div>
    \` : ''}

    <!-- EXTERNAL PROFILES & COMPARISON ACTIONS -->
    <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; padding-top:10px; border-top:1px solid var(--line);">
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <a href="\${player.links.statscj}" target="_blank" class="ext-btn" title="Perfil no StatsCJ">📊 Abrir StatsCJ</a>
        <a href="\${player.links.faceit}" target="_blank" class="ext-btn" title="Perfil na Faceit">🟠 Abrir Faceit</a>
        \${player.links.csstats ? \`<a href="\${player.links.csstats}" target="_blank" class="ext-btn" title="CSStats.gg">📈 Abrir CSStats</a>\` : ''}
        \${player.links.steam ? \`<a href="\${player.links.steam}" target="_blank" class="ext-btn" title="Perfil Steam">🎮 Abrir Steam</a>\` : ''}
      </div>
      <div style="display:flex; gap:8px;">
        <button type="button" class="nav-btn primary" onclick="toggleCompare('\${player.name}'); closePlayerDossier();">
          ⚔️ Selecionar para Comparador 1v1
        </button>
      </div>
    </div>
  \`;
}

// URL hash listener and backdrop clicks
function checkUrlHash() {
  const hash = window.location.hash;
  if (!hash) return;
  const match = hash.match(/player=([^&]+)/i) || hash.match(/dossie=([^&]+)/i) || hash.match(/^#([a-zA-Z0-9_\-]+)$/);
  if (match) {
    const pName = decodeURIComponent(match[1]);
    const found = participants.find(p => p.name.toLowerCase() === pName.toLowerCase());
    if (found) {
      setTimeout(() => openPlayerDossier(found.name), 100);
    }
  }
}

window.addEventListener('hashchange', checkUrlHash);

const dossierDialogEl = document.getElementById('player-dossier-dialog');
if (dossierDialogEl) {
  dossierDialogEl.addEventListener('click', (e) => {
    const rect = dossierDialogEl.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      closePlayerDossier();
    }
  });
}

// Initial render
renderPlayers();
checkUrlHash();
</script>
</body>
</html>
`;

const outputPath = path.join(__dirname, '..', 'scout.html');
fs.writeFileSync(outputPath, htmlContent);
console.log('scout.html gerado com sucesso em: ' + outputPath);

// Also create scout/index.html for clean URL routing
const scoutDir = path.join(__dirname, '..', 'scout');
if (!fs.existsSync(scoutDir)) {
  fs.mkdirSync(scoutDir, { recursive: true });
}
fs.writeFileSync(path.join(scoutDir, 'index.html'), htmlContent);
console.log('scout/index.html gerado com sucesso.');
