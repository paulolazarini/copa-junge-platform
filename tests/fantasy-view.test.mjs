import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { updateMarketTeams, replaceFantasyHtml, roundStatusMessage, fantasyRoundLocked, getMarketPlayerStatus } from '../modules/fantasy-view.js';
import { loadFantasySeasons } from '../services/fantasy.js';

const fixture = JSON.parse(await readFile(new URL('../data/fantasy-cj7-v3.json',import.meta.url)));
globalThis.Option=class { constructor(text,value='') { this.text=text; this.value=value; } };
let optionsWrites=0;
const select={value:'',options:[new Option('Todos os times','')],replaceChildren(...options) { this.options=options; optionsWrites++; }};
updateMarketTeams(select,fixture.players);
assert.equal(select.options.length,7);
assert.deepEqual(new Set(select.options.slice(1).map(option => option.value)),new Set(fixture.players.map(player => player.real_team)));
select.value='SEMXOCAH';
updateMarketTeams(select,fixture.players.map(player => ({...player,price:player.price+1})));
assert.equal(select.value,'SEMXOCAH'); assert.equal(optionsWrites,1);
updateMarketTeams(select,fixture.players.filter(player => player.real_team!=='SEMXOCAH'));
assert.equal(select.value,'');
delete globalThis.Option;

assert.equal(roundStatusMessage('EM_APURACAO'),'Em apuração. Nenhum ponto provisório publicado.');
assert.equal(roundStatusMessage('FECHADA'),'Mercado fechado. Nenhum ponto publicado.');
assert.equal(roundStatusMessage('ABERTA'),'');
assert.equal(fantasyRoundLocked({status:'FECHADA',lock_version:0,locked_at:null}),false);
assert.equal(fantasyRoundLocked({status:'FECHADA',lock_version:1,locked_at:null}),true);
assert.equal(fantasyRoundLocked({status:'EM_APURACAO',lock_version:0,locked_at:null}),true);

const document={activeElement:null};
let htmlWrites=0;
const element={ownerDocument:document,contains:active => active!=null,querySelectorAll:() => [],set innerHTML(_) { htmlWrites++; },focus() { document.activeElement=this; }};
replaceFantasyHtml(element,'<form>criar time</form>');
const input={name:'username',tagName:'INPUT',dataset:{},value:'rascunho-ensaio'};
document.activeElement=input;
assert.equal(replaceFantasyHtml(element,'<form>criar time</form>'),false);
assert.equal(htmlWrites,1); assert.equal(input.value,'rascunho-ensaio'); assert.equal(document.activeElement,input);
document.activeElement={dataset:{action:'buy',player:'rhandreco'}};
const sell={disabled:false,dataset:{action:'sell',player:'rhandreco'},focus() { document.activeElement=this; }};
element.querySelectorAll=selector => selector==='details'?[]:[sell];
replaceFantasyHtml(element,'<button>vender</button>');
assert.equal(document.activeElement,sell);

const originalFetch=globalThis.fetch;
let requested;
const seasons=[{key:'COPA_JUNGE_7',name:'Copa Junge 7',status:'active',type:'tournament',order:0}];
globalThis.fetch=async url => { requested=String(url); return {ok:true,json:async () => seasons}; };
for (const origin of ['http://localhost:43123','https://www.copajunge.games']) {
  assert.deepEqual((await loadFantasySeasons(origin)).map(season => season.key),['COPA_JUNGE_7']);
  assert.equal(requested,`${origin}/data/portal-seasons.json`);
}
globalThis.fetch=async () => ({ok:false,status:503,statusText:'Indisponível',json:async () => ({})});
assert.deepEqual(await loadFantasySeasons('http://localhost:43123'),[]);
globalThis.fetch=originalFetch;

// Validação de saldo em pastucas e disponibilidade de compra no mercado Fantasy
const sampleTeam = { id: 'team-1', username: 'antigravity', balance: 18.5 };
const expensivePlayer = { player_key: 'rhandreco', nickname: 'rhandreco', price: 40.6, eligible: true };
const affordablePlayer = { player_key: 'pauletovski', nickname: 'Pauletovski', price: 15.0, eligible: true };
const exactPlayer = { player_key: 'player_exact', nickname: 'ExactPlayer', price: 18.5, eligible: true };
const eliminatedPlayer = { player_key: 'eliminated_guy', nickname: 'EliminatedGuy', price: 10.0, eligible: false };

// 1. Saldo insuficiente desabilita botão de compra
const unaffordableStatus = getMarketPlayerStatus({
  team: sampleTeam,
  roster: [],
  player: expensivePlayer,
  isOpen: true,
  busy: false,
});
assert.equal(unaffordableStatus.canAfford, false);
assert.equal(unaffordableStatus.disabled, true);
assert.equal(unaffordableStatus.owned, false);
assert.match(unaffordableStatus.reason, /Saldo insuficiente/);

// 2. Saldo suficiente habilita botão de compra
const affordableStatus = getMarketPlayerStatus({
  team: sampleTeam,
  roster: [],
  player: affordablePlayer,
  isOpen: true,
  busy: false,
});
assert.equal(affordableStatus.canAfford, true);
assert.equal(affordableStatus.disabled, false);
assert.equal(affordableStatus.owned, false);
assert.match(affordableStatus.reason, /Comprar Pauletovski/);

// 3. Saldo exatamente igual habilita botão de compra
const exactStatus = getMarketPlayerStatus({
  team: sampleTeam,
  roster: [],
  player: exactPlayer,
  isOpen: true,
  busy: false,
});
assert.equal(exactStatus.canAfford, true);
assert.equal(exactStatus.disabled, false);

// 4. Jogador já no elenco tem ação de venda habilitada
const ownedStatus = getMarketPlayerStatus({
  team: sampleTeam,
  roster: [{ player_key: 'rhandreco' }],
  player: expensivePlayer,
  isOpen: true,
  busy: false,
});
assert.equal(ownedStatus.owned, true);
assert.equal(ownedStatus.disabled, false);
assert.match(ownedStatus.reason, /Vender por/);

// 5. Elenco cheio (5 jogadores) desabilita compra de novo jogador
const fullRosterStatus = getMarketPlayerStatus({
  team: { ...sampleTeam, balance: 90 },
  roster: [{ player_key: 'p1' }, { player_key: 'p2' }, { player_key: 'p3' }, { player_key: 'p4' }, { player_key: 'p5' }],
  player: affordablePlayer,
  isOpen: true,
  busy: false,
});
assert.equal(fullRosterStatus.rosterFull, true);
assert.equal(fullRosterStatus.disabled, true);
assert.match(fullRosterStatus.reason, /Elenco completo/);

// 6. Jogador eliminado desabilita compra
const eliminatedStatus = getMarketPlayerStatus({
  team: { ...sampleTeam, balance: 90 },
  roster: [],
  player: eliminatedPlayer,
  isOpen: true,
  busy: false,
});
assert.equal(eliminatedStatus.isEligible, false);
assert.equal(eliminatedStatus.disabled, true);
assert.match(eliminatedStatus.reason, /eliminado/);

// 7. Mercado fechado desabilita ações
const closedStatus = getMarketPlayerStatus({
  team: sampleTeam,
  roster: [],
  player: affordablePlayer,
  isOpen: false,
  busy: false,
});
assert.equal(closedStatus.disabled, true);
assert.match(closedStatus.reason, /Mercado fechado/);

console.log('PASS: seis times reais, seleção persistente, rascunho/foco preservados e catálogo do portal sem StatsCJ.');
