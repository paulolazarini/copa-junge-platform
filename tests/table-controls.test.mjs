import test from 'node:test';
import assert from 'node:assert/strict';
import {sortControlContent} from '../modules/table-controls.mjs';
import {renderUserRanking} from '../modules/fantasy-user-ranking.mjs';
import {renderPopularityTable} from '../modules/fantasy-players.mjs';

test('control labels and subtitles remain text, even with HTML or attribute payloads',()=>{
 const html=sortControlContent('<img src=x onerror=alert(1)>','" onclick="alert(1)');
 assert.ok(!html.includes('<img'));
 assert.ok(!html.includes(' onclick="'));
 assert.match(html,/&lt;img/);
 assert.match(html,/aria-hidden="true"/);
});
test('plain position label, canonical rank and aria-sort survive shared presentation',()=>{
 const row={username:'Nome',official_position:1,official_points:0,official_patrimony:90,partial_position:null,round_points:null,partial_points:null,estimated_patrimony:null,estimated_variation:null};
 const data={schema_version:1,season:'CJ7',server_now:'2026-10-19T17:00:00Z',round_number:1,partial:null,rows:[row]};
 const html=renderUserRanking(data,'official',{key:'points',direction:'desc'});
 assert.match(html,/aria-sort="descending"><button class="cj-sort-button"[^>]*data-ranking-sort="points"/);
 assert.match(html,/class="cj-control-label">#<\/span>/);
 assert.ok(!html.includes('&lt;span'));
 assert.match(html,/data-ranking-emphasis="1"/);
});
test('static popularity columns do not acquire sort or expand actions',()=>{
 const html=renderPopularityTable({status:'ready',roundNumber:1,validLineups:1,rows:[{position:1,nickname:'Nome',picked:1,selectedPercent:100}]});
 assert.ok(!/<button|<summary|aria-sort|aria-expanded/.test(html));
});
