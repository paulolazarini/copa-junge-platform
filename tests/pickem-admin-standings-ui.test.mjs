import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {CJ7_TEAMS, isValidPlayoffSeeds, teamName} from '../modules/pickem-core.mjs';
import {validateOfficialGroupStandings, resolveOfficialGroupStandings} from '../modules/pickem-official-standings.mjs';
const source = readFileSync(new URL('../modules/pickem.js',import.meta.url),'utf8');
const six = CJ7_TEAMS.map(team => team.id);

function admin(settings, draft = []) {
  const calls=[];
  const context = {
    settings,adminSeedDraft:draft,verifiedAdminUserId:'admin',sessionUser:() => ({id:'admin'}),
    playoffSeeds:() => settings.playoff_seeds,resolveOfficialGroupStandings,validateOfficialGroupStandings,
    PLAYOFF_RELEASE_NOT_BEFORE:0,CJ7_GROUP_MATCHES:[{scheduledAt:'2026-11-23T21:00:00-03:00'}],CJ7_TEAMS,
    teamName,esc:String,dateTime:String,saving:false,adminSeedError:'',adminSeedMessage:'',
    isValidPlayoffSeeds,verifyAdminSession:async()=>true,readPickemSession:()=>({}),renderInto(){},
    getClient:() => ({
      setGroupStandings:async value => {calls.push(['six',[...value]]);return {...settings,playoff_seeds:value.slice(0,4),group_standings:value};},
      setPlayoffSeeds:async value => {calls.push(['four',[...value]]);return {...settings,playoff_seeds:value};},
    }),
    currentUserId:'admin',savedEntry:null,picks:{},settingsLoaded:false,
    restorePickemWithPendingTieOrder:()=>({picks:{},pending:false,draftStored:false}),
  };
  vm.runInNewContext(source.slice(source.indexOf('function adminSeedsMarkup()'),source.indexOf('function ownFormMarkup()')),context);
  vm.runInNewContext(source.slice(source.indexOf('async function publishPlayoffSeeds('),source.indexOf('async function shareImage(')),context);
  return {context,calls,markup:()=>context.adminSeedsMarkup(),publish:values=>context.publishPlayoffSeeds({querySelector:selector=>({value:values[Number(selector.match(/"(\d+)"/)[1])-1] || ''})})};
}

test('admin six-position form never guesses fifth and sixth from the four seeds', () => {
  const h=admin({playoff_seeds:six.slice(0,4),group_standings:null,group_standings_supported:true});
  const html=h.markup();
  assert.equal((html.match(/data-pickem-seed=/g)||[]).length,6);
  for (const rank of [5,6]) {
    const select=html.match(new RegExp(`data-pickem-seed="${rank}"[\\s\\S]*?</select>`))[0];
    assert.doesNotMatch(select,/selected/);
  }
  assert.match(html,/Publicar classificação completa/);
});

test('legacy capability leaves fifth and sixth disabled and labels the four-seed action explicitly', () => {
  const h=admin({playoff_seeds:six.slice(0,4),group_standings:null,group_standings_supported:false},six);
  const html=h.markup();
  for(const rank of [5,6]) assert.match(html,new RegExp(`data-pickem-seed="${rank}" disabled`));
  assert.match(html,/Publicar quatro classificados/);
  assert.match(html,/Somente os quatro classificados podem ser publicados/);
});

test('six positions publish atomically through the new client method; duplicates block publication', async()=>{
  const h=admin({playoff_seeds:null,group_standings:null,group_standings_supported:true});
  await h.publish([six[0],six[0],...six.slice(2)]);
  assert.equal(h.calls.length,0);
  assert.match(h.context.adminSeedError,/seis times diferentes/);
  await h.publish(six);
  assert.deepEqual(h.calls,[['six',six]]);
  assert.match(h.context.adminSeedMessage,/seis posições oficiais/);
  const afterPublish = h.markup();
  for (const rank of [5,6]) {
    const select = afterPublish.match(new RegExp(`data-pickem-seed="${rank}"[\\s\\S]*?</select>`))[0];
    assert.doesNotMatch(select,/data-pickem-seed="[56]" disabled/);
    assert.match(select,new RegExp(`value="${six[rank-1]}" selected`));
  }
  assert.match(afterPublish,/Publicar classificação completa/);
});

test('legacy publishing calls only the explicit four-seed method and never claims six were saved',async()=>{
  const h=admin({playoff_seeds:null,group_standings:null,group_standings_supported:false});
  await h.publish(six);
  assert.deepEqual(h.calls,[['four',six.slice(0,4)]]);
  assert.match(h.context.adminSeedMessage,/5º e 6º não foram salvos/);
});
