import test from 'node:test';
import assert from 'node:assert/strict';
import {historyEditionIdFromSeasonKey, portalSeasonLabel, portalSeasonTab, portalSeasonDestination} from '../modules/portal-editions.mjs';
import {CJ_LEAGUE_PUBLIC_ENABLED} from '../modules/competition-visibility.mjs';

test('edition titles preserve IDs and describe existing league seasons', () => {
  for (const number of [2, 1, 0]) assert.equal(portalSeasonLabel({key:`SEASON_${number}`,name:`Season ${number}`}), `CJ League ${number}`);
  assert.equal(portalSeasonLabel({key:'COPA_JUNGE_7',name:'Copa Junge 7'}), 'Copa Junge 7');
});

test('restoring league navigation cannot retain a CJ7 screen', () => {
  for (const tab of ['community','draft','pickem','cj7','times','matches']) assert.equal(portalSeasonTab({key:'SEASON_2',type:'league'},tab),CJ_LEAGUE_PUBLIC_ENABLED ? 'ranking' : 'cj7');
  assert.equal(portalSeasonTab({key:'SEASON_1',type:'league'},'destaques'),CJ_LEAGUE_PUBLIC_ENABLED ? 'destaques' : 'cj7');
  assert.equal(portalSeasonTab({key:'COPA_JUNGE_6',type:'tournament'},'pickem'),'grupos-playoffs');
  assert.equal(portalSeasonTab({key:'COPA_JUNGE_7',type:'tournament'},'community'),'community');
});

test('secondary route edition changes retain unrelated query and hash', () => {
  const href = 'https://example.com/stats?tab=times&ed=cj7&season=COPA_JUNGE_7&view=maps&utm_source=test#details';
  for (const [season,path,tab,ed] of [
    [{key:'COPA_JUNGE_3',type:'tournament'},'/historico',null,'cj3'],
    [{key:'SEASON_2',type:'league'},'/',CJ_LEAGUE_PUBLIC_ENABLED ? 'ranking' : 'cj7',null],
    [{key:'COPA_JUNGE_7',type:'tournament'},'/','cj7',null],
  ]) {
    const url = portalSeasonDestination(href,season);
    assert.equal(url.pathname,path);
    assert.equal(url.searchParams.get('tab'),tab);
    assert.equal(url.searchParams.get('ed'),ed);
    assert.equal(url.searchParams.get('view'),'maps');
    assert.equal(url.searchParams.get('utm_source'),'test');
    assert.equal(url.hash,'#details');
    assert.equal(url.searchParams.get('season'),!CJ_LEAGUE_PUBLIC_ENABLED && season.type === 'league' ? 'COPA_JUNGE_7' : season.key);
  }
});

test('CJ1 through CJ6 resolve to the historical archive while CJ7 stays current', () => {
  for (const number of [1, 2, 3, 4, 5, 6]) {
    assert.equal(historyEditionIdFromSeasonKey(`COPA_JUNGE_${number}`), `cj${number}`);
  }
  assert.equal(historyEditionIdFromSeasonKey('COPA_JUNGE_7'), '');

  for (const pathname of ['/', '/classificacao', '/partidas']) {
    for (const number of [5, 6]) {
      const url = portalSeasonDestination(
        `https://example.com${pathname}?tab=matches&ed=cj7&season=COPA_JUNGE_7&utm_source=history#round`,
        {key:`COPA_JUNGE_${number}`,type:'tournament'},
      );
      assert.equal(url.pathname, '/historico');
      assert.equal(url.searchParams.get('ed'), `cj${number}`);
      assert.equal(url.searchParams.get('season'), `COPA_JUNGE_${number}`);
      assert.equal(url.searchParams.get('tab'), null);
      assert.equal(url.searchParams.get('utm_source'), 'history');
      assert.equal(url.hash, '#round');
    }
  }
});
