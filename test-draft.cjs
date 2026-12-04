// Run: node test-draft.cjs
// Logic checks with a minimal DOM stub; these do not replace visual/browser QA.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
// Keep these checks offline even when the delivered HTML has a live public configuration.
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace(/const SUPABASE_CONFIG = \{[^}]*\};/, "const SUPABASE_CONFIG = {url:'',publishableKey:''};");
const nodes = new Map();
function node(id = '') {
    if (nodes.has(id)) return nodes.get(id);
    const classes = new Set();
    const item = {
        innerHTML: '', textContent: '', value: '', hidden: false, disabled: false,
        style: {}, attributes: {}, children: [], dataset: {},
        classList: {add: name => classes.add(name), remove: name => classes.delete(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name)},
        querySelector: selector => node(id + selector), querySelectorAll: () => [],
        setAttribute(name, value) { this.attributes[name] = String(value); },
        removeAttribute(name) { delete this.attributes[name]; },
        insertAdjacentHTML(_position, value) { this.innerHTML += value; },
        append(...children) { this.children.push(...children); },
        remove() {}, focus() {}, close() {}, showModal() {}, scrollIntoView() {}, select() {},
    };
    nodes.set(id, item);
    return item;
}
const math = Object.create(Math);
math.random = () => 0;
const context = vm.createContext({
    document: { body:node('body'), getElementById: node, querySelectorAll: () => [], querySelector: node, createElement: tag => node('element-' + tag + '-' + nodes.size) },
    Math: math, Date, Set, Number, String,
    ResizeObserver: class { observe() {} },
    setTimeout: () => 1, clearTimeout() {},
    crypto: require('node:crypto').webcrypto,
    btoa: value => Buffer.from(value, 'binary').toString('base64'), atob: value => Buffer.from(value, 'base64').toString('binary'),
    URL, URLSearchParams, Intl, AbortController,
    location:{hash:'', pathname:'/', search:''}, history:{replaceState(_state,_title,url) { const parsed = new URL(url,'https://simulador-cj7.vercel.app'); context.location.search=parsed.search; context.location.hash=parsed.hash; }}, window:{addEventListener() {}}, navigator:{},
});
vm.runInContext(script, context);
const run = code => vm.runInContext(code, context);
const state = code => JSON.parse(run(`JSON.stringify(${code})`));
const original = fs.readFileSync(path.join(__dirname, 'original.html'), 'utf8');
const originalData = original.match(/    const captainsData = [\s\S]*?(?=    let teams =)/)[0];
const expectedRoster = JSON.parse(vm.runInNewContext(originalData + '; JSON.stringify({captainsData, playersData})'));
const drawWeights = [13,13,17.4,17.4,17.4,21.7];
expectedRoster.captainsData.forEach((cap, id) => cap.drawWeight = drawWeights[id]);
// PR Comunidade from CJ Stats - Comunidade Final.pdf, in the original ID order.
[1154,1140,1127,1138,1146,1103].forEach((pr, id) => expectedRoster.captainsData[id].pr = pr / 1000);
[1594,1421,1409,1423,1387,1255,1259,986,1144,1143,1128,1107,1071,1010,972,955,953,888,887,883,885,866,858,846].forEach((pr, id) => expectedRoster.playersData[id].pr = pr / 1000);
expectedRoster.playersData[5].name = 'Snoop-D0gg';
expectedRoster.playersData[6].name = 'Roxu__';
expectedRoster.playersData[5].pote = 2;
expectedRoster.playersData[6].pote = 1;
expectedRoster.playersData[7].name = 'L1TTLE-xddd';
const expectedData = JSON.stringify(expectedRoster);
assert.deepEqual(state('({captainsData, playersData})'), expectedRoster, 'Community PRs and pot swap applied; IDs and draw weights preserved');
assert.match(node('pool-1').innerHTML, /Escolher Roxu__, PR 1\.259, Pote 1/);
assert.match(node('pool-potao').innerHTML, /Escolher Snoop-D0gg, PR 1\.255, Pote 2/);
assert.match(node('pool-potao').innerHTML, /Escolher L1TTLE-xddd, PR 0\.986, Pote 2/);
const potaoIds = [...node('pool-potao').innerHTML.matchAll(/id="p-card-(\d+)"/g)].map(match => Number(match[1]));
assert.deepEqual(potaoIds, [5,8,9,10,11,12,13,7,14,15,16,17], 'Potão follows descending PR while preserving player IDs');
assert.match(node('pool-potao').innerHTML, /id="p-card-7" onclick="pickPlayer\(7\)"/);
assert.deepEqual([...node('pool-potao').innerHTML.matchAll(/class="player-index">(\d+)</g)].map(match => Number(match[1])), [7,8,9,10,11,12,13,14,15,16,17,18], 'New pots follow community ranking');
assert.equal(node('teams').innerHTML.match(/Chance de começar no sorteio/g).length, 6);
assert.equal(run('playersData.some(canPick)'), false, 'No picks before start');
run('pickPlayer(0); pickPlayer(-1)');
assert.equal(run('playersData.some(p => p.chosen)'), false);

function checkFloatingTeam() {
    const activeId = run('turnOrder[currentTurnIndex]');
    const chosen = state('draftPicks').filter(pick => pick.team === activeId).map(pick => expectedRoster.playersData[pick.player].name);
    const slots = [...node('floating-picks').innerHTML.matchAll(/class="floating-player">([^<]*)</g)].map(match => match[1]);
    assert.equal(node('floating-captain').textContent, expectedRoster.captainsData[activeId].name);
    assert.deepEqual(slots.slice(0, chosen.length), chosen, 'Dock shows this captain\'s picks in chronological order');
    assert.deepEqual(slots.slice(chosen.length), ['Escolhendo', ...Array(3-chosen.length).fill('—')]);
    assert.equal(chosen.length, run('currentRound') - 1);
    assert.equal(node('floating-picks').innerHTML.match(/class="floating-pick current"/g).length, 1);
    assert.ok(node('floating-picks').innerHTML.includes(`<small>${chosen.length + 1}ª escolha</small><span class="floating-player">Escolhendo</span>`));
    for (const name of chosen) assert.ok(node('turn-captain-btn').attributes['aria-label'].includes(name), 'Chosen names are accessible');
}

run("setOrderMode('manual'); moveCaptain(0, 5)");
assert.deepEqual(state('manualOrder'), [5, 1, 2, 3, 4, 0]);
assert.equal(run('new Set(manualOrder).size'), 6);
assert.equal(node('manual-position-0').value, '5');
assert.equal(node('action-btn').textContent, 'Iniciar ordem manual');
run('moveCaptain(3, 1); moveCaptain(-1, 0); moveCaptain(2, 90)');
assert.deepEqual(state('manualOrder'), [5, 3, 2, 1, 4, 0]);
run('initDraft()');
assert.deepEqual(state('turnOrder'), [5, 3, 2, 1, 4, 0], 'Manual order used exactly');
assert.equal(node('draft-setup').hidden, true);
assert.equal(run('currentRound'), 1);
assert.equal(run('canPick(playersData[6])'), true, 'Roxu is eligible in round 1');
assert.equal(run('canPick(playersData[5])'), false, 'Snoop waits for Potão');
run('initDraft(); setOrderMode("pr"); moveCaptain(0, 1)');
assert.equal(run('orderMode'), 'manual', 'Order cannot change after start');
const roundOneOrder = state('turnOrder');
for (let pick = 0; pick < 24; pick++) {
    checkFloatingTeam();
    const round = run('currentRound');
    const activeId = run('turnOrder[currentTurnIndex]');
    if (round === 3 && pick === 12) {
        assert.equal(run('canPick(playersData[5])'), true, 'Snoop is eligible in Potão');
        assert.equal(run('canPick(playersData[6])'), false, 'Roxu was already picked from Pote 1');
    }
    const permitted = state('playersData.map((p, i) => canPick(p) ? i : -1).filter(i => i >= 0)');
    assert.equal(permitted.length, round === 1 || round === 2 ? 6 - pick % 6 : 24 - pick);
    const idx = permitted[0];
    const prBefore = run(`teams[${activeId}].currentPRSum`);
    const playerPR = run(`playersData[${idx}].pr`);
    const invalidIdx = run('playersData.findIndex(p => !p.chosen && !canPick(p))');
    if (invalidIdx >= 0) run(`pickPlayer(${invalidIdx})`);
    assert.equal(run(`teams[${activeId}].currentPRSum`), prBefore, 'Blocked pot cannot be selected');
    run(`pickPlayer(${idx})`);
    assert.ok(Math.abs(run(`teams[${activeId}].currentPRSum`) - prBefore - playerPR) < 1e-10);
    const afterPick = state('teams.map(t => t.players.length)');
    run(`pickPlayer(${idx})`);
    assert.deepEqual(state('teams.map(t => t.players.length)'), afterPick, 'No repeated pick');
    if ((pick + 1) % 6 === 0 && pick < 23) {
        assert.deepEqual(state('turnOrder'), state('[...teams].sort((a,b) => a.currentPRSum-b.currentPRSum).map(t=>t.id)'), 'Later rounds ordered by total PR');
    }
}
assert.equal(roundOneOrder.length, 6);
assert.equal(run('currentRound'), 5);
assert.equal(node('floating-picks').innerHTML, '', 'Completed draft clears the dock roster');
const completed = state('completedSimulation');
assert.equal(run('isValidSimulation(completedSimulation)'), true);
assert.equal(completed.version, 'cj7-v4');
const legacySimulation = {
    id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', version:'cj7-v1', mode:'manual', initial_order:[5,3,2,1,4,0],
    picks:[{team:5,player:0},{team:3,player:1},{team:2,player:2},{team:1,player:3},{team:4,player:4},{team:0,player:5},{team:0,player:18},{team:4,player:19},{team:1,player:20},{team:2,player:21},{team:3,player:22},{team:5,player:23},{team:0,player:6},{team:4,player:7},{team:2,player:8},{team:1,player:9},{team:3,player:10},{team:5,player:11},{team:1,player:12},{team:3,player:13},{team:2,player:14},{team:0,player:15},{team:4,player:16},{team:5,player:17}]
};
assert.equal(run(`isValidSimulation(${JSON.stringify(legacySimulation)})`), true, 'Historical rules remain valid');
const v2Simulation = {
    ...legacySimulation, id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version:'cj7-v2',
    picks:[...legacySimulation.picks.slice(0,18), {team:4,player:12},{team:1,player:13},{team:3,player:14},{team:2,player:15},{team:0,player:16},{team:5,player:17}]
};
assert.equal(run(`isValidSimulation(${JSON.stringify(v2Simulation)})`), true, 'PR 996 historical rules remain valid');
const v3Simulation = {
    ...legacySimulation, id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc', version:'cj7-v3',
    picks:[...legacySimulation.picks.slice(0,8),{team:2,player:20},{team:3,player:21},{team:1,player:22},{team:5,player:23},{team:0,player:6},{team:4,player:7},{team:1,player:8},{team:2,player:9},{team:3,player:10},{team:5,player:11},{team:4,player:12},{team:3,player:13},{team:0,player:14},{team:2,player:15},{team:1,player:16},{team:5,player:17}]
};
assert.equal(run(`isValidSimulation(${JSON.stringify(v3Simulation)})`), true, 'Community PR drafts with original pots remain valid');
assert.equal(run(`isValidSimulation(${JSON.stringify({...v3Simulation,version:'cj7-v4'})})`), false, 'Original pots cannot claim new pot rules');
for (const simulation of [legacySimulation, v2Simulation, v3Simulation]) {
    const snapshot = JSON.stringify(simulation);
    run(`renderResult(${snapshot})`);
    assert.equal(JSON.stringify(simulation), snapshot, 'Old compositions and metadata are immutable');
    const resultCards = node('result-grid').innerHTML.match(/<article[\s\S]*?<\/article>/g);
    for (const [id, card] of resultCards.entries()) {
        const picks = simulation.picks.filter(pick => pick.team === id);
        const sum = (Math.round(expectedRoster.captainsData[id].pr * 1000) + picks.reduce((total, pick) => total + Math.round(expectedRoster.playersData[pick.player].pr * 1000), 0)) / 1000;
        assert.ok(card.includes(`<strong>${sum.toFixed(3)}</strong>`), 'Old teams show the current PR total');
        for (const pick of picks) {
            const player = expectedRoster.playersData[pick.player];
            assert.ok(card.includes(`${player.name}</span><span>${player.pr.toFixed(3)}</span>`), 'Old picks retain identity and show current name/PR');
        }
        assert.equal(card.match(/player-row/g).length, 5, 'No old team member added or removed');
    }
    assert.deepEqual(JSON.parse(run(`JSON.stringify(decodeResult(${JSON.stringify(Buffer.from(snapshot).toString('base64url'))}))`)), simulation, 'All three historical link versions remain readable');
}
run('renderResult(completedSimulation)');
assert.equal(run(`isValidSimulation(${JSON.stringify({...legacySimulation,version:'cj7-v2'})})`), false, 'Old picks cannot use new rules');
assert.equal(run(`isValidSimulation(${JSON.stringify({...completed,version:'cj7-v1'})})`), false, 'New picks cannot use old rules');
assert.equal(run(`isValidSimulation(${JSON.stringify({...completed,version:'cj7-v2'})})`), false, 'Community picks cannot use PR 996 historical rules');
assert.equal(run(`isValidSimulation(${JSON.stringify({...completed,version:'cj7-v3'})})`), false, 'New pot picks cannot use original pot rules');
assert.equal(run(`isValidSimulation(${JSON.stringify({...completed,version:'unknown'})})`), false);
fs.writeFileSync('/tmp/cj7-test-legacy-simulation.json', JSON.stringify(legacySimulation));
fs.writeFileSync('/tmp/cj7-test-v2-simulation.json', JSON.stringify(v2Simulation));
fs.writeFileSync('/tmp/cj7-test-v3-simulation.json', JSON.stringify(v3Simulation));
fs.writeFileSync('/tmp/cj7-test-simulation.json', JSON.stringify(completed));
assert.equal(node('result-panel').hidden, false);
assert.equal(node('.dashboard').hidden, true);
assert.equal(node('result-grid').innerHTML.match(/result-card/g).length, 6);
assert.equal(node('teams-nav').href, '#result-panel');
assert.equal(node('result-grid').innerHTML.match(/player-row/g).length, 30);
const link = run('resultLink(completedSimulation)');
assert.equal(new URL(link).origin, 'https://simulador-cj7.vercel.app');
assert.ok(link.length < 65, 'Share URL stays compact');
assert.equal(new URL(link).hash, '');
const shortToken = new URL(link).searchParams.get('s');
assert.equal(shortToken.length, 22);
assert.equal(run(`simulationIdFromLink(${JSON.stringify(shortToken)})`), completed.id);
assert.throws(() => run('simulationIdFromLink("invalid")'));
assert.throws(() => run('simulationIdFromLink("AAAAAAAAAAAAAAAAAAAAAB")'), 'Non-canonical compact UUID rejected');
const token = Buffer.from(JSON.stringify(completed)).toString('base64url');
assert.equal(node('share-result-btn').disabled, true, 'Sharing disabled until persistence succeeds');
assert.equal(node('share-link-field').hidden, true);
assert.deepEqual(JSON.parse(run(`JSON.stringify(decodeResult(${JSON.stringify(token)}))`)), completed);
assert.throws(() => run('decodeResult("!!invalid")'));
const bad = structuredClone(completed);
bad.picks[1].player = bad.picks[0].player;
assert.equal(run(`isValidSimulation(${JSON.stringify(bad)})`), false);
bad.picks[1].player = completed.picks[1].player;
bad.picks[0].team = (bad.picks[0].team + 1) % 6;
assert.equal(run(`isValidSimulation(${JSON.stringify(bad)})`), false);
assert.equal(run('isValidSimulation(null)'), false);

assert.equal(run('playersData.every(p => p.chosen)'), true);
assert.equal(run('playersData.some(canPick)'), false);
assert.equal(node('pick-counter').textContent, '24 / 24');
assert.equal(node('draft-progress').style.width, '100%');
for (const team of state('teams')) {
    assert.equal(team.players.length, 4);
    assert.deepEqual(team.players.map(p => p.pote).slice(0,2), [1,5]);
    assert.ok(team.players.slice(2).every(p => p.pote >= 2 && p.pote <= 4));
}
run('pickPlayer(0); resetDraft()');
assert.equal(run('currentRound'), 0);
assert.equal(run('playersData.some(p => p.chosen)'), false);
assert.equal(run('orderMode'), 'pr');
assert.equal(node('draft-setup').hidden, false);
assert.equal(node('action-btn').hidden, false);
assert.equal(node('pick-counter').textContent, '0 / 24');
assert.equal(node('floating-picks').innerHTML, '', 'Reset clears previous picks');
run('initDraft()');
assert.deepEqual(state('turnOrder'), [0,1,2,3,4,5], 'Zero random ticket selects the first remaining captain');
// Sweep uniform first tickets: each interval must match the supplied proportional weight.
const totalWeight = drawWeights.reduce((sum, weight) => sum + weight, 0);
const firstCounts = [0,0,0,0,0,0];
for (let ticket = 0; ticket < 999; ticket++) {
    let calls = 0;
    math.random = () => calls++ === 0 ? (ticket + 0.5) / 999 : 0;
    run('resetDraft(); initDraft()');
    const order = state('turnOrder');
    firstCounts[order[0]]++;
    assert.equal(new Set(order).size, 6, 'Every captain appears exactly once');
}
assert.deepEqual(firstCounts, [130,130,174,174,174,217], 'First-choice probabilities match corrected ratios');
drawWeights.forEach((weight, id) => assert.equal(run(`formatFrequency(${weight}, ${totalWeight})`), ['13%','13%','17,4%','17,4%','17,4%','21,7%'][id]));
let draws = [0.999, 0.23, 0, 0, 0, 0];
math.random = () => draws.shift();
run('resetDraft(); initDraft()');
assert.deepEqual(state('turnOrder'), [5,1,0,2,3,4], 'Subsequent draws reweight only the remaining captains');
math.random = () => 0;
run('resetDraft(); setOrderMode("manual"); manualOrder = [0,0,2,3,4,5]; initDraft()');
assert.equal(run('currentRound'), 0, 'Invalid manual order cannot start');
run('manualOrder = [0,1,2,3,4,9]; initDraft()');
assert.equal(run('currentRound'), 0, 'Unknown captain cannot start');
// Verify search and pot filtering against DOM-shaped player/section nodes.
const sourcePlayers = JSON.parse(expectedData).playersData;
const sections = ['1', '5', 'potao'].map(pool => {
    const section = node('filter-section-' + pool);
    section.dataset = {pool};
    section.querySelectorAll = () => sourcePlayers.map((p, idx) => ({p, idx})).filter(({p, idx}) => {
        const actualPool = p.pote === 1 ? '1' : p.pote === 5 ? '5' : 'potao';
        return actualPool === pool && !node(`p-card-${idx}`).hidden;
    }).map(({idx}) => node(`p-card-${idx}`));
    return section;
});
context.document.querySelectorAll = selector => selector === '.pool-section' ? sections : [];
run('resetDraft()');
node('player-search').value = '  LEON1D4S  ';
run('applyFilters()');
assert.equal(node('p-card-2').hidden, false, 'Case-insensitive trimmed search');
assert.equal(node('p-card-0').hidden, true);
assert.equal(sections[0].hidden, false);
assert.equal(sections[1].hidden, true);
assert.equal(node('empty-results').hidden, true);
run("filterPool('5')");
assert.equal(node('empty-results').hidden, false, 'Empty result shown for unmatched pot');
node('player-search').value = '';
run('applyFilters()');
assert.equal(sections[1].hidden, false);
assert.equal(sections[0].hidden, true);
run("filterPool('all')");
assert.equal(sections.every(section => !section.hidden), true);
node('player-search').value = 'no-such-player';
run('applyFilters()');
assert.equal(node('empty-results').hidden, false);
assert.ok(html.includes('prefers-reduced-motion: reduce'));

// Rewind at round boundaries and within rounds; reuse the original draw without re-randomizing.
for (const checkpoint of [23,18,12,6,5,1,0]) {
    run(`resetDraft(); setOrderMode('manual'); manualOrder = ${JSON.stringify(completed.initial_order)}; initDraft()`);
    for (const pick of completed.picks) run(`pickPlayer(${pick.player})`);
    const originalId = run('completedSimulation.id');
    const originalHistory = state('historyEntries');
    run(`restoreDraft(${checkpoint})`);
    assert.equal(run('currentRound'), Math.floor(checkpoint / 6) + 1);
    assert.equal(run('currentTurnIndex'), checkpoint % 6);
    assert.deepEqual(state('initialOrder'), completed.initial_order, 'Rewind keeps the original draw');
    assert.deepEqual(state('draftPicks'), completed.picks.slice(0,checkpoint));
    assert.equal(run('playersData.filter(p => p.chosen).length'), checkpoint);
    assert.deepEqual(state('historyEntries'), originalHistory.filter(entry => entry.afterPicks <= checkpoint), 'Rewind keeps original history timestamps and discards future steps');
    for (const team of state('teams')) {
        const expected = JSON.parse(expectedData).captainsData[team.id].pr + completed.picks.slice(0,checkpoint).filter(p=>p.team===team.id).reduce((sum,p)=>sum+sourcePlayers[p.player].pr,0);
        assert.ok(Math.abs(expected-team.currentPRSum) < 1e-10, 'PR restored');
    }
    assert.equal(node('result-panel').hidden, true);
    assert.equal(node('turn-dock').hidden, false);
    assert.equal(node('floating-captain').textContent, run('teams[turnOrder[currentTurnIndex]].captain'));
    checkFloatingTeam();
    assert.equal(node('floating-undo-btn').disabled, checkpoint===0);
    assert.equal(node('share-result-btn').disabled, true);
    for (const pick of completed.picks.slice(checkpoint)) run(`pickPlayer(${pick.player})`);
    assert.equal(run('isValidSimulation(completedSimulation)'), true);
    assert.notEqual(run('completedSimulation.id'), originalId, 'Re-completing is a new immutable result');
    assert.equal(node('turn-dock').hidden, true);
}
run('resetDraft(); initDraft(); pickPlayer(0)');
const originalOrder = state('initialOrder');
run('undoLastPick()');
assert.equal(run('draftPicks.length'), 0);
assert.deepEqual(state('initialOrder'), originalOrder);
assert.equal(node('floating-captain').textContent, run('teams[turnOrder[0]].captain'));
checkFloatingTeam();
run('restoreDraft(-1); restoreDraft(90); undoLastPick()');
assert.equal(run('draftPicks.length'), 0);
run("showView('stats')");
assert.equal(node('turn-dock').hidden, true, 'Dock hidden outside draft');
run("showView('draft')");
assert.equal(node('turn-dock').hidden, false);
checkFloatingTeam();
run('resetDraft()');
assert.equal(node('turn-dock').hidden, true);


async function integrationChecks() {
    let writes = 0;
    let requestedMode;
    context.fetch = async (_url, options) => {
        if (options.method !== 'POST') return {ok:true,status:200,json:async () => [completed]};
        if (_url.includes('/rpc/')) {
            requestedMode = JSON.parse(options.body).p_mode;
            assert.equal('p_version' in JSON.parse(options.body), false, 'Trends request the combined sample without a version filter');
            return {ok:true, status:200, json:async () => ({total:2, players:[{team:0,player:0,count:1}], formations:[{team:0, players:[0,18,6,7], count:1}]})};
        }
        writes++;
        assert.equal(options.headers.apikey, 'sb_publishable_testfixture');
        assert.equal('Authorization' in options.headers, false, 'Publishable key is sent only in apikey');
        const body = JSON.parse(options.body);
        assert.equal(body.version, 'cj7-v4', 'Save declares the rules used by this draft');
        assert.equal('created_at' in body, false, 'Database controls creation time');
        return {ok:true, status:201, json:async () => [body]};
    };
    run(`completedSimulation = ${JSON.stringify(completed)}; SUPABASE_CONFIG.url = 'https://fixture.supabase.co'; SUPABASE_CONFIG.publishableKey = 'sb_publishable_testfixture';`);
    await Promise.all([run('saveSimulation()'), run('saveSimulation()')]);
    assert.equal(writes, 1, 'One save despite overlapping calls');
    assert.equal(run('savedSimulationId'), completed.id);
    assert.equal(node('share-result-btn').disabled, false);
    assert.equal(node('copy-link-btn').disabled, false);
    assert.equal(node('result-link').value, link);
    await run('saveSimulation()');
    assert.equal(writes, 1, 'Re-saving result does not write again');
    const historicalToken = Buffer.from(JSON.stringify(legacySimulation)).toString('base64url');
    const saveFixtureFetch = context.fetch;
    context.location.hash = '#s=' + historicalToken;
    await run('openSharedResult()');
    assert.deepEqual(state('completedSimulation'), legacySimulation, 'Historical links preserve their rule version');
    assert.match(node('result-grid').innerHTML, /L1TTLE-xddd<\/span><span>0\.986<\/span>/);
    const historicalTeam = node('result-grid').innerHTML.match(/Time JubalecsTTV([\s\S]*?)<\/article>/)[1];
    assert.match(historicalTeam, /5\.355/, 'Historical team total uses current PR without changing picks');
    const sameHistoricalPicksWithWrongVersion = {...legacySimulation,version:'cj7-v2'};
    context.fetch = async () => ({ok:true,status:200,json:async()=>[sameHistoricalPicksWithWrongVersion]});
    await run('openSharedResult()');
    assert.equal(node('share-result-btn').disabled, true, 'Stored version must match historical payload');
    context.fetch = saveFixtureFetch;
    context.location.hash = '#s=' + token;
    await run('openSharedResult()');
    assert.equal(run('sharedView'), true);
    assert.equal(node('turn-dock').hidden, true);
    assert.equal(node('floating-picks').innerHTML, '', 'Shared results never show an active roster');
    await run('saveSimulation()');
    assert.equal(writes, 1, 'Opening shared result is read-only');

    assert.equal(node('result-link').value, link, 'Legacy links re-share as compact links');

    const differingLegacy = {...completed, mode:'pr'};
    context.location.hash = '#s=' + Buffer.from(JSON.stringify(differingLegacy)).toString('base64url');
    await run('openSharedResult()');
    assert.equal(node('share-result-btn').disabled, true, 'Legacy payload must match its stored record before shortening');
    context.location.hash = '#s=' + token;
    await run('openSharedResult()');

    context.location.hash = '';
    context.location.search = '?s=' + shortToken;
    await run('openSharedResult()');
    assert.deepEqual(state('completedSimulation'), completed, 'Compact link loads exact stored draft');
    assert.equal(run('savedSimulationId'), completed.id);
    assert.equal(node('share-result-btn').disabled, false);
    assert.equal(writes, 1, 'Opening compact link never writes');
    run('undoLastPick(); restoreDraft(0)');
    assert.equal(run('sharedView'), true, 'Shared results cannot be rewound');
    assert.equal(node('result-undo-btn').hidden, true);
    const fixtureFetch = context.fetch;
    context.fetch = async (_url,options) => options.method === 'POST' ? fixtureFetch(_url,options) : {ok:true,status:200,json:async()=>[]};
    await run('openSharedResult()');
    assert.match(node('toast').textContent, /Não foi possível abrir/);
    context.fetch = fixtureFetch;
    context.location.search = '?s=invalid';
    await run('openSharedResult()');
    assert.match(node('toast').textContent, /Não foi possível abrir/);
    context.location.search = '?s=' + shortToken;
    await run('openSharedResult()');

    node('stats-captain').value = '0';
    await run('loadStats()');
    assert.equal(requestedMode, 'all', 'Default trends filter requests all modes');
    await run("setStatsMode('pr')");
    assert.equal(requestedMode, 'pr', 'Switching to PR mode updates requested mode');
    assert.equal(node('stats-total').textContent, '2');
    assert.equal(node('stats-content').hidden, false);
    assert.equal(node('likely-teams-overview').hidden, false);
    assert.ok(html.indexOf('id="likely-teams-overview"') < html.indexOf('class="stats-controls"'), 'Overview appears above the captain/filter toolbar');
    assert.match(node('probability-list').innerHTML, /50%/);
    assert.match(node('formations-grid').innerHTML, /50%/);
    assert.equal(node('probability-list').innerHTML.match(/probability-row/g).length, 24);
    assert.match(node('probability-list').innerHTML, /0%/);

    const topFormations = completed.initial_order.map(team => ({team,players:completed.picks.filter(pick=>pick.team===team).map(pick=>pick.player),count:3}));
    const lowerFormations = topFormations.map(item => ({team:item.team,players:[0,18,6,7],count:1}));
    run(`statsData = ${JSON.stringify({total:4,players:[],formations:[...lowerFormations,...topFormations]})}; renderStats()`);
    const overview = node('likely-teams-grid').innerHTML;
    assert.equal(overview.match(/data-captain=/g).length,6, 'All captains are visible in one overview');
    assert.equal(overview.match(/75%/g).length,6, 'Highest complete-formation frequency selected, regardless of input ordering');
    for (const formation of topFormations) {
        const card = overview.match(new RegExp('data-captain="'+formation.team+'">([\\s\\S]*?)</article>'))[1];
        for (const id of formation.players) assert.ok(card.includes(sourcePlayers[id].name), 'Overview uses the observed complete lineup');
        assert.match(card,/3 de 4 drafts/);
    }
    node('stats-captain').value = '4';
    run('renderStats()');
    assert.equal(node('likely-teams-grid').innerHTML,overview, 'Captain detail selection does not hide the other teams');
    assert.ok(node('probability-title').textContent.includes(JSON.parse(expectedData).captainsData[4].name));
    const tiedFormations = [...topFormations,...lowerFormations].map(item => item.team===1 ? {...item,count:2} : item);
    run(`statsData = ${JSON.stringify({total:4,players:[],formations:tiedFormations})}; renderStats()`);
    const tiedCard = node('likely-teams-grid').innerHTML.match(/data-captain="1">([\s\S]*?)<\/article>/)[1];
    assert.match(tiedCard,/50%/);
    assert.match(tiedCard,/Empatado no topo/);
    run('statsData = {total:4,players:[],formations:[null,{team:0,players:[1,1,2,3],count:4}]}; renderStats()');
    assert.equal(node('likely-teams-grid').innerHTML.match(/Ainda não há/g).length,6, 'Invalid lineups are never displayed as predictions');
    node('stats-captain').value = '0';

    run('statsData = {total:0,players:[],formations:[]}; renderStats()');
    assert.equal(node('stats-content').hidden, true);
    assert.equal(node('stats-total').textContent, '0');
    assert.equal(node('likely-teams-overview').hidden, true, 'Empty/loading/error states hide the overview as well as details');
    run(`resetDraft(); completedSimulation = ${JSON.stringify(completed)}; savedSimulationId = null;`);
    context.fetch = async () => { throw new Error('offline fixture'); };
    await run('saveSimulation()');
    assert.equal(node('retry-save').hidden, false);
    assert.equal(run('savedSimulationId'), null);
    assert.equal(node('result-link').value, '', 'No unusable link shown after save failure');
    assert.equal(node('share-result-btn').disabled, true);
    assert.equal(node('share-link-field').hidden, true);
    await run('loadStats()');
    assert.equal(node('stats-content').hidden, true);
    assert.match(node('stats-empty-title').textContent, /Não foi possível/);
    assert.equal(node('likely-teams-overview').hidden, true);

    context.location.search = '';
    context.location.hash = '#s=' + token;
    await run('openSharedResult()');
    assert.deepEqual(state('completedSimulation'), completed, 'Legacy payload still readable with database offline');
    assert.equal(node('result-panel').hidden, false);
    assert.equal(node('share-result-btn').disabled, true, 'Offline legacy result does not produce a broken compact link');

    run('savedSimulationId = completedSimulation.id; updateResultSharing()');
    let copied;
    context.navigator.clipboard = {writeText:async value => {copied = value;}};
    await run('shareResult()');
    assert.equal(copied, link, 'Native share fallback copies result link');
    let shared = false;
    context.navigator.share = async data => { shared = true; assert.equal(data.url, link); };
    await run('shareResult()');
    assert.equal(shared, true);
    let resolveSave;
    context.fetch = () => new Promise(resolve => {resolveSave = resolve;});
    run(`resetDraft(); setOrderMode('manual'); manualOrder = ${JSON.stringify(completed.initial_order)}; initDraft()`);
    for (const pick of completed.picks) run(`pickPlayer(${pick.player})`);
    assert.equal(typeof resolveSave, 'function');
    run('undoLastPick()');
    assert.equal(run('draftPicks.length'), 23);
    resolveSave({ok:true,status:201,json:async()=>[]});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(run('completedSimulation'), null, 'In-flight save cannot replace a rewound draft');
    assert.equal(run('savedSimulationId'), null);
    assert.equal(node('result-panel').hidden, true);
    assert.equal(node('turn-dock').hidden, false);
    run('resetDraft()');
    assert.equal(run('sharedView'), false);
    assert.equal(node('result-panel').hidden, true);
    assert.equal(node('.dashboard').hidden, false);
    assert.equal(node('draft-view').hidden, false);
    assert.equal(node('teams-nav').href, '#equipes');
    assert.ok(html.includes("querySelectorAll('.filter-button[data-pool]')"));
    assert.ok(html.includes('viewport-fit=cover'));
    assert.ok(html.includes('min-height: 44px'));
    assert.ok(html.includes('safe-area-inset-bottom'));
    assert.ok(html.includes('.search input, .manual-position select, .stats-controls select, .result-link { font-size: 16px; }'));
    console.log('PASS: community PRs and names; preserved player IDs/draw weights; Roxu Pote 1 and Snoop Potão; v1/v2/v3 teams with current PRs; v4 draft rules; manual order; result cards; compact share URLs; legacy links; invalid/unavailable links; floating captain and four choice slots; undo/checkpoint rollback; one save per draft; read-only shared view; frequencies and complete lineups; six-captain top overview; ties; zero sample; save/read failures; native sharing/copy fallback; reset; mobile CSS contracts. This check does not perform visual validation.');
}
integrationChecks().catch(error => { console.error(error); process.exitCode = 1; });
