import test from 'node:test';
import assert from 'node:assert/strict';
import {setStatsPlayerExpanded} from '../modules/cj7-stats-disclosure.mjs';

function fixture(){
  const calls=[],attributes=new Map([['aria-controls','detail-steam']]);
  const scroller={scrollLeft:966};
  const title={focus:options=>calls.push(['title-focus',options]),scrollIntoView:options=>calls.push(['title-scroll',options])};
  const button={dataset:{playerName:'LEON1D4S'},setAttribute:(key,value)=>attributes.set(key,value),focus:options=>calls.push(['button-focus',options]),scrollIntoView:options=>calls.push(['button-scroll',options])};
  const detail={hidden:true,closest:selector=>{assert.equal(selector,'.stats-scroll');return scroller;},querySelector:selector=>{assert.equal(selector,'[data-detail-title]');return title;}};
  return {calls,attributes,scroller,title,button,detail};
}

test('opening from the rightmost column reveals the left-aligned detail and moves focus inside',()=>{
  const f=fixture();setStatsPlayerExpanded(f.button,f.detail,true);
  assert.equal(f.detail.hidden,false);assert.equal(f.scroller.scrollLeft,0);
  assert.equal(f.attributes.get('aria-expanded'),'true');
  assert.equal(f.attributes.get('aria-label'),'Recolher detalhes de LEON1D4S');
  assert.equal(f.attributes.get('aria-controls'),'detail-steam');
  assert.deepEqual(f.calls,[['title-focus',{preventScroll:true}],['title-scroll',{block:'start',inline:'nearest',behavior:'instant'}]]);
});

test('closing restores the original disclosure focus and lets the browser reveal its column',()=>{
  const f=fixture();f.detail.hidden=false;setStatsPlayerExpanded(f.button,f.detail,false);
  assert.equal(f.detail.hidden,true);assert.equal(f.attributes.get('aria-expanded'),'false');
  assert.equal(f.attributes.get('aria-label'),'Mostrar detalhes de LEON1D4S');
  assert.deepEqual(f.calls,[['button-focus',{preventScroll:true}],['button-scroll',{block:'nearest',inline:'nearest',behavior:'instant'}]]);
});

test('opening and closing repeatedly preserves stable controls and expanded state',()=>{
  const f=fixture();
  for(let i=0;i<3;i++){
    f.scroller.scrollLeft=966;setStatsPlayerExpanded(f.button,f.detail,true);assert.equal(f.scroller.scrollLeft,0);
    setStatsPlayerExpanded(f.button,f.detail,false);assert.equal(f.detail.hidden,true);
  }
  assert.equal(f.attributes.get('aria-controls'),'detail-steam');
  assert.doesNotThrow(()=>setStatsPlayerExpanded(null,null,true));
});
