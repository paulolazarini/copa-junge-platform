import assert from 'node:assert/strict';
import { getEdition } from '../services/copa-history.js';
import { renderHistoricalEdition } from '../services/copa-history-presentation.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const GruposPlayoffs = require('../modules/grupos-playoffs.js');

for (const [id, expected] of [
  ['cj5', {champion: '9G', runnerUp: 'Tiltality', players: 54, teams: ['B8ados', 'Eternal F'], topTeam: '9G', final: '2–0'}],
  ['cj6', {champion: 'Pynarol', runnerUp: 'Jubentus', players: 55, teams: ['Jubentus', 'Barcelona de Guardakill'], topTeam: 'Qarabağre', final: '2–1'}]
]) {
  const edition = await getEdition(id);
  const html = renderHistoricalEdition(edition);
  assert.match(html, new RegExp(`data-edition="${id}"`));
  assert.ok(html.includes(expected.champion), `${id}: campeão presente`);
  assert.ok(html.includes(expected.runnerUp), `${id}: vice-campeão presente`);
  assert.ok(html.includes(expected.final), `${id}: placar da grande final presente`);
  assert.ok(html.includes(`${expected.players} jogadores`), `${id}: quantidade de registros individuais visível`);
  assert.ok(html.includes(expected.teams[0]) && html.includes(expected.teams[1]), `${id}: classificação contém equipes da edição`);
  assert.ok(html.includes('Estatísticas individuais') && html.includes('ADR') && html.includes('Clutches'), `${id}: estatísticas de planilha renderizadas`);
  assert.ok(html.includes(`<td>${expected.topTeam}</td>`), `${id}: equipe aparece como texto na tabela individual`);
  assert.ok(html.includes('Partidas e transmissões associadas'), `${id}: área de partidas e streams presente`);
  assert.ok(!html.includes('Demonstração') && !html.includes('Demonstração 01'), `${id}: não contém dados mockados`);
  assert.ok(!html.includes('NATUS VINTCHERE') && !html.includes('GNUS GLADIATORS'), `${id}: não vaza equipes da CJ7`);
}

const cj5 = await getEdition('cj5');
const cj5HTML = renderHistoricalEdition(cj5);
assert.ok(cj5HTML.includes('Reconstruído da planilha; placar e transmissão sem confirmação visual.'));
assert.ok(cj5HTML.includes('tJb2tcefyCQ'), 'VOD identificado para o confronto reconstruído fica acessível');
assert.ok(cj5HTML.includes('Mauz em Esports') && cj5HTML.includes('t0t0NATION'));

const cj6HTML = renderHistoricalEdition(await getEdition('cj6'));
assert.ok(cj6HTML.includes('Tiebreakers do Grupo B'));
assert.ok(cj6HTML.includes('VOD A') && cj6HTML.includes('VOD B'));
assert.ok(cj6HTML.includes('Destaques estatísticos') && cj6HTML.includes('nollan9'));

assert.throws(() => renderHistoricalEdition({id: 'cj7', name: 'Copa Junge 7'}), /só aceita dados da CJ5 ou CJ6/);
assert.equal(GruposPlayoffs.getTournamentData('COPA_JUNGE_5').name, 'Copa Junge 5');
assert.equal(GruposPlayoffs.getTournamentData('COPA_JUNGE_6').name, 'Copa Junge 6');
assert.equal(GruposPlayoffs.getTournamentData('UNKNOWN_SEASON').name, 'Temporada indisponível', 'Temporada desconhecida não pode herdar preview de CJ7');

console.log('✓ CJ5/CJ6: classificação, mata-mata, streams e estatísticas históricas renderizadas sem dados CJ7.');
