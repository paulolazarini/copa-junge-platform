import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {CJ7_GROUP_MATCHES, emptyPickem} from '../modules/pickem-core.mjs';
import {pickemResultFeedback, rankPickemEntries} from '../modules/pickem-results.mjs';
const registry = createRequire(import.meta.url)('../modules/cj7-match-results.js');
const fixture = id => CJ7_GROUP_MATCHES.find(match => match.id === id);
const feedback = (id,chosen,source = registry) => pickemResultFeedback({type:'group',fixture:fixture(id),chosen,registry:source});

test('completed official BO2 results evaluate draw and away victory in home–away orientation', () => {
  assert.equal(feedback('r1-1','draw').state,'correct');
  assert.equal(feedback('r1-1','draw').label,'Correto');
  assert.equal(feedback('r1-2','jubalecsttv').state,'correct');
  const wrong = feedback('r1-2','lbasqueira');
  assert.equal(wrong.state,'incorrect');
  assert.equal(wrong.label,'Incorreto');
  assert.equal(wrong.detail,'Resultado correto: PINA 0–2 NATUS VINTCHERE');
  assert.equal(feedback('r1-1','imb4').detail,'Resultado correto: SEMXOCAH 1–1 GNUS GLADIATORS');
  assert.deepEqual(registry.officiallyClosedRounds,[1, 2, 3, 4, 5, 6]);
});

test('R2-1 feedback follows the recorded away win', () => {
  assert.equal(feedback('r2-1','daftzera').state,'correct');
  assert.equal(feedback('r2-1','jubalecsttv').state,'incorrect');
  assert.deepEqual(registry.officiallyClosedRounds,[1, 2, 3, 4, 5, 6]);
});

test('R2-2 draw corrects a LUMINOIA 2–0 pick', () => {
  assert.equal(feedback('r2-2','draw').state,'correct');
  assert.deepEqual(feedback('r2-2','umone1'), {
    state:'incorrect',label:'Incorreto',detail:'Resultado correto: GNUS GLADIATORS 1–1 LUMINOIA',
  });
  assert.deepEqual(registry.officiallyClosedRounds,[1, 2, 3, 4, 5, 6]);
});

test('R2-3 draw corrects an imb4 2–0 pick', () => {
  assert.equal(feedback('r2-3','draw').state,'correct');
  assert.deepEqual(feedback('r2-3','imb4'), {
    state:'incorrect',label:'Incorreto',detail:'Resultado correto: SEMXOCAH 1–1 PINA',
  });
  assert.deepEqual(registry.officiallyClosedRounds,[1, 2, 3, 4, 5, 6]);
});

test('valid unselected results remain neutral and all unplayed fixtures await official results', () => {
  for (const chosen of [null,undefined,'invalid']) {
    const result = feedback('r1-1',chosen);
    assert.equal(result.state,'unpicked');
    assert.equal(result.label,'Resultado oficial');
    assert.equal(result.detail,'SEMXOCAH 1–1 GNUS GLADIATORS');
  }
  for (const match of CJ7_GROUP_MATCHES.filter(match => !registry.resultForFixture(match))) {
    assert.deepEqual(feedback(match.id,match.home),{state:'pending',label:'Aguardando resultado oficial',detail:''});
  }
});

test('cancelled, partial, invalid or unavailable registry data never assigns an error', () => {
  const original = registry.matches[0];
  for (const result of [null,{...original,status:'cancelled'},{...original,status:'pending'},{...original,status:'in_progress'},
    {...original,maps:original.maps.slice(0,1)},{...original,maps:[original.maps[0],original.maps[0]]},
    {...original,edition:'COPA_JUNGE_6'},{...original,maps:[{...original.maps[0],teamAScore:-1},original.maps[1]]}]) {
    const source = {...registry,resultForFixture:() => result};
    assert.equal(feedback('r1-1','imb4',source).state,'pending');
  }
  assert.equal(pickemResultFeedback({type:'group',fixture:{...fixture('r1-1'),home:'iagolas',away:'imb4'},chosen:'draw',registry}).state,'pending');
});

test('an unavailable or malformed registry fails closed with a distinct neutral message', () => {
  for (const source of [null,undefined,{}, {...registry,resultForFixture:true}, {...registry,isValidResult:null}, {...registry,seriesScore:1}]) {
    assert.deepEqual(pickemResultFeedback({type:'group',fixture:fixture('r1-1'),chosen:'draw',registry:source}),{state:'unavailable',label:'Resultado oficial indisponível',detail:''});
  }
});

test('home sweep is read from both completed maps; evaluating does not mutate picks', () => {
  const raw = registry.matches[0];
  const result = {...raw,maps:raw.maps.map(map => ({...map,teamAScore:13,teamBScore:7}))};
  const source = {...registry,resultForFixture:() => result};
  const picks = emptyPickem(); picks.group['r1-1']='imb4';
  const snapshot = JSON.stringify(picks);
  assert.equal(feedback('r1-1',picks.group['r1-1'],source).state,'correct');
  assert.equal(feedback('r1-1','iagolas',source).detail,'Resultado correto: SEMXOCAH 2–0 GNUS GLADIATORS');
  assert.equal(JSON.stringify(picks),snapshot);
});

test('both semifinals and champion stay pending without an official playoff outcome contract', () => {
  for (const [type,id] of [['playoff','semifinal1'],['playoff','semifinal2'],['champion','final']]) {
    const result = pickemResultFeedback({type,fixture:{id,home:'imb4',away:'iagolas'},chosen:'imb4',registry});
    assert.deepEqual(result,{state:'pending',label:'Aguardando resultado oficial',detail:''});
  }
});

test('ranking counts one per completed confrontation and breaks ties alphabetically without mutating entries', () => {
  const entries = [
    {username:'Zeca',picks:{group:{'r1-1':'draw','r1-2':'lbasqueira','r1-3':'umone1'},playoffs:{champion:'imb4'}}},
    {username:'Bruna',picks:{group:{'r1-1':'imb4','r1-2':'jubalecsttv'}}},
    {username:'Ana',picks:{group:{'r1-1':'draw','r1-2':'jubalecsttv'}}},
    {username:'Zero',picks:{group:{'r1-1':null,'r1-2':'invalid'},playoffs:{semifinal1:'imb4',semifinal2:'iagolas',champion:'imb4'}}},
  ];
  const snapshot = JSON.stringify(entries);
  assert.deepEqual(rankPickemEntries(entries,registry).map(({username,correctCount}) => [username,correctCount]),[['Ana',2],['Bruna',1],['Zeca',1],['Zero',0]]);
  assert.equal(JSON.stringify(entries),snapshot);
  assert.deepEqual(rankPickemEntries(entries,null).map(({username,correctCount}) => [username,correctCount]),[['Ana',0],['Bruna',0],['Zeca',0],['Zero',0]]);
});

// Synthetic completed BO2 fixtures exercise future rounds without changing the
// reviewed official registry. Its real validator and score conversion are reused.
function syntheticGroupRegistry(fixtures = CJ7_GROUP_MATCHES) {
  const matches = fixtures.map(match => ({
    ...registry.matches[0],id:match.id,round:match.round,teamA:match.home,teamB:match.away,
    maps:registry.matches[0].maps.map(map => ({...map,teamAScore:13,teamBScore:7})),
  }));
  assert.ok(matches.every(result => registry.isValidResult(result)));
  return {
    ...registry,matches,
    resultForFixture:fixture => matches.find(result => result.id === fixture.id && result.teamA === fixture.home && result.teamB === fixture.away) || null,
  };
}

test('each group round permits three correct confrontations; two rounds yield six and the complete stage fifteen', () => {
  const officialSnapshot = JSON.stringify(registry.matches);
  const entry = {username:'Teste sintético',picks:{group:Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,match.home]))}};
  for (let round=1;round<=5;round++) {
    const source = syntheticGroupRegistry(CJ7_GROUP_MATCHES.filter(match => match.round === round));
    assert.equal(rankPickemEntries([entry],source)[0].correctCount,3,`rodada ${round}`);
  }
  assert.equal(rankPickemEntries([entry],syntheticGroupRegistry(CJ7_GROUP_MATCHES.filter(match => match.round <= 2)))[0].correctCount,6);
  assert.equal(rankPickemEntries([entry],syntheticGroupRegistry())[0].correctCount,15);
  assert.equal(JSON.stringify(registry.matches),officialSnapshot);
  assert.equal(registry.matches.length,17);
});

test('pending, invalid, cancelled, absent and extra IDs or positions cannot inflate the fifteen-confrontation count', () => {
  const source = syntheticGroupRegistry();
  source.matches[0].status = 'pending';
  source.matches[1].maps = source.matches[1].maps.slice(0,1);
  source.matches[2].status = 'cancelled';
  source.matches.splice(3,1);
  const group = Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,match.home]));
  group[CJ7_GROUP_MATCHES[4].id] = null;
  group[CJ7_GROUP_MATCHES[5].id] = 'invalid-team';
  const baseline = {username:'Teste sintético',picks:{group}};
  assert.equal(rankPickemEntries([baseline],source)[0].correctCount,9);
  const extra = {
    ...baseline,picks:{...baseline.picks,
      group:{...group,'r6-1':'imb4','extra-fixture':'iagolas'},
      group_standings:['imb4','iagolas','lbasqueira','jubalecsttv','umone1','daftzera'],
      playoffs:{semifinal1:'imb4',semifinal2:'iagolas',champion:'imb4'},
    },
    group_standings:['imb4','iagolas','lbasqueira','jubalecsttv','umone1','daftzera'],
  };
  assert.equal(rankPickemEntries([extra],source)[0].correctCount,9);
});
