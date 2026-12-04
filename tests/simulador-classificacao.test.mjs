import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  lockAnnouncement,
  officialMapFromRegistry,
  persistable,
  projectSimulation,
  seriesStatus,
  shareSearch,
  shareText,
  simulationFromSearch,
} from "../src/lib/simulador/projection.mjs";

const require = createRequire(import.meta.url);
const registry = require("../modules/cj7-match-results.js");

const PINA_SWEEP = {
  "r3-1": "lbasqueira",
  "r4-1": "lbasqueira",
  "r4-2": "draw",
  "r4-3": "draw",
  "r5-1": "draw",
  "r5-2": "draw",
  "r5-3": "lbasqueira",
};

test("resultados oficiais projetam a tabela atual e deixam a rodada 3 aberta", () => {
  const official = officialMapFromRegistry(registry);
  assert.equal(official["r1-1"].winner, "draw");
  assert.equal(official["r1-1"].scoreLabel, "1–1");
  assert.equal(official["r1-1"].maps[0].name, "Anubis");
  assert.equal(official["r1-1"].maps[0].teamAScore, 8);
  assert.equal(official["r1-2"].winner, "jubalecsttv");
  assert.equal(official["r1-2"].scoreLabel, "0–2");
  assert.equal(official["r1-3"].winner, "draw");
  assert.equal(official["r2-1"].winner, "daftzera");
  assert.equal(official["r2-2"].winner, "draw");
  assert.equal(official["r2-3"].winner, "draw");
  assert.equal(official["r3-1"], undefined);
  assert.equal(official["r3-2"].winner, "iagolas");
  assert.equal(official["r3-2"].scoreLabel, "2–0");
  assert.equal(official["r3-3"].winner, "imb4");
  assert.equal(official["r3-3"].scoreLabel, "2–0");

  const view = projectSimulation({ group: { "r1-2": "lbasqueira" } }, official);
  assert.deepEqual(view.standings.map(row => [row.positionLabel, row.id, row.points, row.roundDiff, row.qualifies]), [
    ["1º", "iagolas", 4, 14, "in"],
    ["2º", "imb4", 4, -2, "in"],
    ["3º", "daftzera", 3, 1, "in"],
    ["4º", "umone1", 2, -6, "in"],
    ["5º", "jubalecsttv", 2, -12, "out"],
    ["6º", "lbasqueira", 1, 5, "out"],
  ]);
  assert.equal(view.standings.every(row => row.tieStatus === "none"), true);
  assert.deepEqual(view.standings.map(row => row.tieCriterion), ["rd", "rd", null, "rd", "rd", null]);
  assert.equal(seriesStatus(view.group), "2 de 9 séries definidas.");
  assert.equal(view.pendingTies.length, 0);
  assert.deepEqual(view.semis.map(match => [match.home, match.away]), [
    ["imb4", "daftzera"],
    ["iagolas", "umone1"],
  ]);
  assert.deepEqual(view.discarded, ["r1-2"]);
  assert.equal(view.group["r1-2"], "jubalecsttv");
  assert.equal(view.firstOpenRound, 3);
  assert.equal(view.rounds[0].official, true);
  assert.equal(view.rounds[1].official, true);
  assert.equal(view.rounds[2].official, false);
});

test("empate sem saldo de rounds atravessa o corte e não classifica o bloco", () => {
  const official = officialMapFromRegistry(registry);
  const noMaps = Object.fromEntries(Object.entries(official).map(([id, item]) => [id, { winner: item.winner, scoreLabel: item.scoreLabel }]));
  const view = projectSimulation({ group: {} }, noMaps);
  const tied = view.standings.filter(row => row.points === 2);
  assert.deepEqual(tied.map(row => row.id).sort(), ["jubalecsttv", "umone1"]);
  assert.equal(tied.every(row => row.positionLabel === "4º–5º" && row.qualifies === "indefinite" && row.tieStatus === "pending" && row.roundDiff == null), true);
  assert.equal(view.standings[2].id, "daftzera");
  assert.equal(view.standings[2].qualifies, "in");
  assert.equal(view.semis[0].home, null);
  assert.equal(view.semis[0].away, "daftzera");
  assert.equal(view.semis[0].homeName, "classificado indefinido");
  assert.equal(view.semis[1].home, null);
  assert.equal(view.semis[1].away, null);
  assert.equal(view.semis[1].awayName, "classificado indefinido");
  assert.equal(view.pendingTies.some(block => block.crossesCutoff && block.points === 2), true);

  const ordered = projectSimulation({
    group: {},
    ties: [{ points: 2, teams: ["umone1", "jubalecsttv"] }, { points: 4, teams: ["iagolas", "imb4"] }],
  }, noMaps);
  assert.deepEqual(ordered.standings.slice(3, 5).map(row => [row.positionLabel, row.id, row.qualifies, row.tieSource]), [
    ["4º", "umone1", "in", "simulation"],
    ["5º", "jubalecsttv", "out", "simulation"],
  ]);
  assert.equal(ordered.pendingTies.length, 0);
  assert.deepEqual(ordered.semis.map(match => [match.home, match.away]), [
    ["imb4", "daftzera"],
    ["iagolas", "umone1"],
  ]);
  assert.match(shareText(view), /4º–5º/);
  assert.match(shareText(view), /classificado indefinido/);
  assert.match(shareText(view), /corte para os playoffs neste empate/);
  assert.match(shareText(ordered), /ordem da simulação/);
});

test("a ordem da simulação sai quando o bloco empatado muda", () => {
  const official = officialMapFromRegistry(registry);
  const noMaps = Object.fromEntries(Object.entries(official).map(([id, item]) => [id, { winner: item.winner, scoreLabel: item.scoreLabel }]));
  const stored = { group: { "r3-2": "draw" }, ties: [{ points: 2, teams: ["iagolas", "umone1", "jubalecsttv", "imb4"] }] };
  const view = projectSimulation(stored, noMaps);
  assert.equal(view.appliedTies.length, 0);
  assert.equal(persistable(stored, noMaps).ties.length, 0);
});

test("resultado oficial novo trava o jogo e descarta o palpite daquela série", () => {
  const official = officialMapFromRegistry(registry);
  const stored = {
    group: { "r3-1": "umone1", "r4-1": "lbasqueira", "r4-2": "imb4" },
    semis: { semifinal2: "daftzera" },
    champion: "daftzera",
  };
  const before = projectSimulation(stored, official);
  assert.equal(before.group["r3-1"], "umone1");

  const withOne = { ...official, "r3-1": { winner: "lbasqueira", scoreLabel: "2–0" } };
  const after = projectSimulation(stored, withOne);
  assert.equal(after.group["r3-1"], "lbasqueira");
  assert.deepEqual(after.discarded, ["r3-1"]);
  assert.equal(after.rounds[2].official, true);
  assert.equal(after.rounds[2].matches[0].locked, true);

  const saved = persistable(stored, withOne);
  assert.equal(saved.group["r3-1"], undefined);
  assert.equal(saved.group["r4-1"], "lbasqueira");
  assert.equal(saved.group["r4-2"], "imb4");

  const closedRound = {
    ...withOne,
    "r4-1": { winner: "daftzera", scoreLabel: "0–2" },
    "r4-2": { winner: "umone1", scoreLabel: "0–2" },
    "r4-3": { winner: "jubalecsttv", scoreLabel: "0–2" },
  };
  const locked = projectSimulation(stored, closedRound);
  assert.equal(locked.rounds[3].official, true);
  assert.deepEqual(locked.discarded, ["r3-1", "r4-1", "r4-2"]);
  assert.equal(persistable(stored, closedRound).group["r4-1"], undefined);
  assert.equal(locked.semis[1].home, "daftzera");
  assert.equal(locked.semisPicks.semifinal2, "daftzera");
  assert.equal(locked.champion, null);
});

test("palpite de semi ou campeão fora do cruzamento novo é descartado", () => {
  const official = officialMapFromRegistry(registry);
  const stored = {
    group: PINA_SWEEP,
    semis: { semifinal1: "imb4", semifinal2: "lbasqueira" },
    champion: "lbasqueira",
  };
  const kept = projectSimulation(stored, official);
  assert.deepEqual([kept.semis[0].home, kept.semis[0].away], ["imb4", "iagolas"]);
  assert.deepEqual([kept.semis[1].home, kept.semis[1].away], ["lbasqueira", "daftzera"]);
  assert.equal(kept.semisPicks.semifinal1, "imb4");
  assert.equal(kept.semisPicks.semifinal2, "lbasqueira");
  assert.equal(kept.champion, "lbasqueira");

  const bad = {
    group: PINA_SWEEP,
    semis: { semifinal1: "jubalecsttv", semifinal2: "umone1" },
    champion: "jubalecsttv",
  };
  const shifted = projectSimulation(bad, official);
  assert.equal(shifted.semisPicks.semifinal1, undefined);
  assert.equal(shifted.semisPicks.semifinal2, undefined);
  assert.equal(shifted.champion, null);
  assert.deepEqual(persistable(bad, official).semis, {});
  assert.equal(persistable(bad, official).champion, null);
});

test("texto compartilhado leva a tabela, o corte e o campeão", () => {
  const official = officialMapFromRegistry(registry);
  const view = projectSimulation({
    group: PINA_SWEEP,
    semis: { semifinal1: "imb4", semifinal2: "lbasqueira" },
    champion: "lbasqueira",
  }, official);
  const text = shareText(view);
  assert.match(text, /1º PINA — 7 pts/);
  assert.match(text, /— corte para os playoffs —/);
  assert.match(text, /3º GNUS GLADIATORS/);
  assert.match(text, /Semifinal 1 \(2º x 3º\): SEMXOCAH x GNUS GLADIATORS · SEMXOCAH/);
  assert.match(text, /Campeão: PINA/);
  assert.match(text, /Pick'em oficial/);
  assert.match(text, /https:\/\/www\.copajunge\.games\/simulador\?season=COPA_JUNGE_7/);
});

test("o placar oficial sai de seriesScore, sem contar os mapas de novo", () => {
  const fake = {
    resultForFixture(match) {
      if (match.id !== "r3-1") return null;
      return { teamA: "lbasqueira", teamB: "umone1" };
    },
    seriesScore() {
      return { teamA: 1, teamB: 1 };
    },
  };
  const official = officialMapFromRegistry(fake);
  assert.deepEqual(official["r3-1"], { winner: "draw", scoreLabel: "1–1" });
  assert.equal(Object.keys(official).length, 1);
});

test("o link leva os nove palpites das rodadas abertas e a ordem manual", () => {
  const official = officialMapFromRegistry(registry);
  const noMaps = Object.fromEntries(Object.entries(official).map(([id, item]) => [id, { winner: item.winner, scoreLabel: item.scoreLabel }]));
  const ordered = {
    group: {},
    ties: [{ points: 2, teams: ["umone1", "jubalecsttv"] }, { points: 4, teams: ["iagolas", "imb4"] }],
  };
  const orderedUrl = new URL(shareSearch(ordered, noMaps));
  assert.equal(orderedUrl.searchParams.get("g").split(",").length, 9);
  assert.equal(orderedUrl.searchParams.get("o"), "4:iagolas.imb4,2:umone1.jubalecsttv");
  const restored = projectSimulation(simulationFromSearch(orderedUrl.searchParams), noMaps);
  assert.equal(restored.standings[0].id, "iagolas");
  assert.equal(restored.standings[0].tieSource, "simulation");

  const picked = { group: { "r1-2": "lbasqueira", "r3-1": "lbasqueira", "r4-2": "draw" } };
  const url = new URL(shareSearch(picked, official));
  const slots = url.searchParams.get("g").split(",");
  assert.equal(slots.length, 9);
  assert.equal(slots[0], "r3-1:lbasqueira");
  assert.equal(slots[1], "r3-2:-");
  assert.ok(slots.includes("r4-2:draw"));
  assert.equal(slots.some(slot => slot.startsWith("r1-")), false);
  assert.equal(url.searchParams.get("o"), null);
  const view = projectSimulation(simulationFromSearch(url.searchParams), official);
  assert.equal(view.group["r3-1"], "lbasqueira");
  assert.equal(view.group["r1-2"], "jubalecsttv");
  assert.equal(seriesStatus(view.group), "4 de 9 séries definidas.");
  assert.equal(seriesStatus(projectSimulation({ group: PINA_SWEEP }, official).group), "Projeção completa.");
  assert.equal(
    lockAnnouncement(["r3-1", "r3-2", "r4-1"]),
    "A rodada 3 entrou com o resultado oficial. O palpite dessa rodada foi substituído. A rodada 4 entrou com o resultado oficial. O palpite dessa rodada foi substituído.",
  );
  assert.equal(lockAnnouncement(["r1-2"]), "");
});

test("palpite simulado não altera o saldo oficial nem o confronto direto", () => {
  const official = officialMapFromRegistry(registry);
  const before = projectSimulation({ group: {} }, official);
  const after = projectSimulation({ group: PINA_SWEEP }, official);
  for (const id of ["daftzera", "iagolas", "jubalecsttv", "umone1", "imb4", "lbasqueira"]) {
    const earlier = before.standings.find(row => row.id === id);
    const later = after.standings.find(row => row.id === id);
    assert.equal(later.roundDiff, earlier.roundDiff);
    assert.equal(later.rdKnown, true);
  }
  assert.deepEqual(after.standings.filter(row => row.points === 4).map(row => [row.id, row.tieCriterion, row.qualifies]), [
    ["daftzera", "rd", "in"],
    ["umone1", "rd", "out"],
    ["jubalecsttv", "rd", "out"],
  ]);
  assert.equal(after.pendingTies.length, 0);
  assert.equal(after.standings.some(row => row.tieCriterion === "h2h"), false);
});

test("empate que o RD oficial não separa cruza o corte sem marcar vaga", () => {
  const level = {
    winner: "draw",
    scoreLabel: "1–1",
    maps: [{ teamAScore: 13, teamBScore: 7 }, { teamAScore: 7, teamBScore: 13 }],
  };
  const official = {
    "r1-1": {
      winner: "draw",
      scoreLabel: "1–1",
      maps: [{ teamAScore: 13, teamBScore: 5 }, { teamAScore: 5, teamBScore: 12 }],
    },
    "r1-2": level,
    "r1-3": level,
    "r2-1": level,
    "r2-2": level,
    "r2-3": level,
  };
  const view = projectSimulation({ group: {} }, official);
  assert.equal(view.standings[0].id, "imb4");
  assert.equal(view.standings[0].qualifies, "in");
  assert.equal(view.standings[0].tieCriterion, "rd");
  const pending = view.standings.filter(row => row.tieStatus === "pending");
  assert.deepEqual(pending.map(row => row.id), ["jubalecsttv", "daftzera", "lbasqueira", "umone1"]);
  assert.equal(pending.every(row => row.positionLabel === "2º–5º" && row.qualifies === "indefinite" && row.crossesCutoff), true);
  assert.equal(view.standings.at(-1).id, "iagolas");
  assert.equal(view.standings.at(-1).qualifies, "out");
  assert.equal(view.semis[0].homeName, "classificado indefinido");
  assert.equal(view.semis[1].awayName, "classificado indefinido");

  const swept = projectSimulation({ group: { "r3-1": "lbasqueira" } }, official);
  assert.equal(swept.standings.find(row => row.id === "lbasqueira").roundDiff, 0);
  assert.equal(swept.standings.find(row => row.id === "lbasqueira").tieCriterion, null);
  assert.equal(swept.pendingTies.some(block => block.crossesCutoff), true);

  const ordered = projectSimulation({
    group: {},
    ties: [{ points: 2, teams: ["jubalecsttv", "daftzera", "lbasqueira", "umone1"] }],
  }, official);
  assert.deepEqual(ordered.standings.slice(1, 5).map(row => [row.id, row.qualifies, row.tieSource]), [
    ["jubalecsttv", "in", "simulation"],
    ["daftzera", "in", "simulation"],
    ["lbasqueira", "in", "simulation"],
    ["umone1", "out", "simulation"],
  ]);
  assert.equal(ordered.semis[0].home, "jubalecsttv");
  assert.equal(ordered.semis[1].away, "lbasqueira");
  const link = new URL(shareSearch({ group: {}, ties: ordered.appliedTies }, official));
  assert.equal(link.searchParams.get("o"), "2:jubalecsttv.daftzera.lbasqueira.umone1");
  assert.equal(persistable({ group: {} }, official).ties.length, 0);
});

test("placar dos dois mapas entra no saldo e o palpite sem placar não entra", () => {
  const official = officialMapFromRegistry(registry);
  const maps = [{ teamAScore: 13, teamBScore: 0 }, { teamAScore: 13, teamBScore: 0 }];
  const scored = projectSimulation({ scores: { "r3-1": maps } }, official);
  assert.equal(scored.group["r3-1"], "lbasqueira");
  const pina = scored.standings.find(row => row.id === "lbasqueira");
  const luminoia = scored.standings.find(row => row.id === "umone1");
  assert.equal(pina.points, 3);
  assert.equal(pina.roundDiff, 31);
  assert.equal(luminoia.points, 2);
  assert.equal(luminoia.roundDiff, -32);
  assert.deepEqual(scored.rounds.find(item => item.round === 3).matches.find(item => item.id === "r3-1").scores, maps);

  const guessOnly = projectSimulation({ group: { "r3-1": "lbasqueira" } }, official);
  assert.equal(guessOnly.standings.find(row => row.id === "lbasqueira").roundDiff, 5);
  assert.equal(guessOnly.standings.find(row => row.id === "umone1").roundDiff, -6);
  assert.equal(guessOnly.rounds.find(item => item.round === 3).matches.find(item => item.id === "r3-1").scores, null);
  assert.equal(new URL(shareSearch({ group: { "r3-1": "lbasqueira" } }, official)).searchParams.get("m"), null);

  const url = new URL(shareSearch({ scores: { "r3-1": maps } }, official));
  assert.match(url.searchParams.get("m"), /r3-1:13-0\.13-0/);
  const restored = projectSimulation(simulationFromSearch(url.searchParams), official);
  assert.equal(restored.group["r3-1"], "lbasqueira");
  assert.equal(restored.standings.find(row => row.id === "lbasqueira").roundDiff, 31);

  const invalid = projectSimulation({
    group: { "r3-1": "lbasqueira" },
    scores: { "r3-1": [{ teamAScore: 13, teamBScore: 13 }, { teamAScore: 13, teamBScore: 1 }] },
  }, official);
  assert.equal(invalid.group["r3-1"], "lbasqueira");
  assert.equal(invalid.standings.find(row => row.id === "lbasqueira").roundDiff, 5);

  const saved = persistable({ scores: { "r1-2": maps, "r3-1": maps } }, official);
  assert.equal(saved.scores["r1-2"], undefined);
  assert.deepEqual(saved.scores["r3-1"], maps);
  assert.equal(saved.group["r3-1"], "lbasqueira");
  assert.equal(saved.group["r1-2"], undefined);
  assert.deepEqual(persistable({}, official).scores, {});
});

test("empate com placar específico separa o saldo que o rádio deixa junto", () => {
  const level = {
    winner: "draw",
    scoreLabel: "1–1",
    maps: [{ teamAScore: 13, teamBScore: 7 }, { teamAScore: 7, teamBScore: 13 }],
  };
  const official = {
    "r1-1": {
      winner: "draw",
      scoreLabel: "1–1",
      maps: [{ teamAScore: 13, teamBScore: 5 }, { teamAScore: 5, teamBScore: 12 }],
    },
    "r1-2": level,
    "r1-3": level,
    "r2-1": level,
    "r2-2": level,
    "r2-3": level,
  };
  const maps = [{ teamAScore: 13, teamBScore: 5 }, { teamAScore: 11, teamBScore: 13 }];
  const scored = projectSimulation({ scores: { "r3-1": maps } }, official);
  assert.equal(scored.group["r3-1"], "draw");
  const pina = scored.standings.find(row => row.id === "lbasqueira");
  const luminoia = scored.standings.find(row => row.id === "umone1");
  assert.equal(pina.points, 3);
  assert.equal(luminoia.points, 3);
  assert.equal(pina.roundDiff, 6);
  assert.equal(luminoia.roundDiff, -6);
  assert.equal(pina.tieCriterion, "rd");
  assert.equal(luminoia.tieCriterion, "rd");
  assert.equal(scored.pendingTies.some(block => block.points === 3), false);

  const radio = projectSimulation({ group: { "r3-1": "draw" } }, official);
  assert.equal(radio.standings.find(row => row.id === "lbasqueira").roundDiff, 0);
  assert.equal(radio.standings.find(row => row.id === "umone1").roundDiff, 0);
  assert.equal(radio.pendingTies.some(block => block.points === 3), true);
});
