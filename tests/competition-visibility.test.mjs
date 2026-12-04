import test from 'node:test';
import assert from 'node:assert/strict';
import {CJ_LEAGUE_PUBLIC_ENABLED,isPublicSeason,publicPortalTab,publicCompetitionUrl} from '../modules/competition-visibility.mjs';

test('public league visibility flag filters sources without changing Copa editions', () => {
  for (const n of [0,1,2]) assert.equal(isPublicSeason({key:`SEASON_${n}`,type:'league'}),CJ_LEAGUE_PUBLIC_ENABLED);
  for (let n=1;n<=7;n++) assert.equal(isPublicSeason({key:`COPA_JUNGE_${n}`,type:'tournament'}),true);
});
test('legacy and mixed league URLs resolve once to a safe Copa state', () => {
  for (const query of ['tab=ranking','tab=destaques&season=COPA_JUNGE_6','tab=global-stats','season=SEASON_2&tab=cj7','view=ranking','view=clips','view=destaques']) {
    const input = `https://example.com/?${query}&source=keep#round`;
    const url = publicCompetitionUrl(input);
    assert.equal(url.searchParams.get('source'),'keep');
    assert.equal(url.hash,'#round');
    if (!CJ_LEAGUE_PUBLIC_ENABLED) {
      assert.equal(url.searchParams.get('season'),'COPA_JUNGE_7');
      assert.equal(url.searchParams.get('tab'),'cj7');
    }
    assert.equal(publicCompetitionUrl(url.href).href,url.href);
  }
  assert.equal(publicPortalTab('ranking'),CJ_LEAGUE_PUBLIC_ENABLED ? 'ranking' : 'cj7');
  const copa = 'https://example.com/?tab=matches&season=COPA_JUNGE_6&view=maps#round';
  assert.equal(publicCompetitionUrl(copa).href,copa);
});
