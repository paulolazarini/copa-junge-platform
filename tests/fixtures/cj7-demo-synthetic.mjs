import {readFileSync} from 'node:fs';
import {DEMO_DEFINITIONS} from '../../services/cj7-demo-stats.mjs';

// Synthetic measurements for tests only. Never imported by the application.
export const faceitFixture = JSON.parse(readFileSync(new URL('../../data/cj7-stats.json',import.meta.url)));
export const completeSteam = '76561199999999999';
export function demoFixture(mapIndex = 1, matchIndex = 0) {
  const match = faceitFixture.matches[matchIndex];
  const map = match.maps.find(m=>m.index === mapIndex);
  const roster = new Map(faceitFixture.roster.map(p=>[p.id,p]));
  return {schemaVersion:1, edition:faceitFixture.edition, source:'demo', updatedAt:'2026-10-20T12:00:00Z', maps:[{
    matchId:match.matchId, mapIndex:map.index, map:map.name, round:match.round, validation:'validated',
    definitions:{...DEMO_DEFINITIONS,blindThresholdSeconds:0},
    provenance:{demoSha256:'a'.repeat(64),parser:'synthetic-test-only',parserVersion:'0-fixture',
      extractedAt:'2026-10-20T10:00:00Z',validatedAt:'2026-10-20T11:00:00Z'},
    players:[...map.players.map(p=>({steamId64:p.playerId,enemiesFlashed:0,utilityDamage:0,
      reference:{kills:p.kills,deaths:p.deaths,assists:p.assists},
      headToHead:map.players.filter(other=>roster.get(other.playerId).team !== roster.get(p.playerId).team)
        .map(other=>({opponentSteamId64:other.playerId,kills:0,deaths:0}))})),
      {steamId64:completeSteam,nickname:'QGZERA',enemiesFlashed:999,utilityDamage:999,headToHead:null}],
  }]};
}
