// Run with installed Playwright on NODE_PATH. A local server must be running on port 8765.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const base = 'http://127.0.0.1:8765';
const player = (nickname, position, pot, matchesPlayed) => ({playerId: nickname, nickname, position, pot, matchesPlayed,
  rankingPoints: 1100 - position * 10, peakRankingPoints:1200, wins:5, losses:matchesPlayed-5,
  winRate:50, kd:1.2, adr:80, headshotPercentage:40, rating:1.1, status:'paid', currentStreak:2});
const players = [player('Alpha',1,1,10), player('Bravo',2,2,9), player('Charlie',3,3,20), player('Delta',4,4,10), player('Echo',5,5,12)];
const seasons = {ACTIVE:{name:'Temporada ativa',status:'active',type:'league',order:0}, FINISHED:{name:'Copa finalizada',status:'finished',type:'tournament',order:1}, EMPTY:{name:'Temporada vazia',status:'finished',type:'league',order:2}};
const distribution = {de_mirage:30,de_inferno:20,de_nuke:15,de_ancient:12,de_anubis:10,de_dust2:8,de_overpass:5};
const heatmap = Array.from({length:7}, (_, day) => Array.from({length:24}, (_, hour) => day === 2 && hour === 20 ? 10 : 0));

(async () => {
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://www.statscj.com/api/**', async route => {
      const url = new URL(route.request().url()), season = url.searchParams.get('season');
      let data;
      if (url.pathname === '/api/seasons') data = {success:true,seasons};
      if (url.pathname.endsWith('hub-stats')) data = {success:true,data:season === 'EMPTY' ? [] : season === 'FINISHED' ? [player('Finished',1,5,10)] : players};
      if (url.pathname.endsWith('map-stats')) data = {success:true,data:{mapDistribution:distribution,totalMatches:100}};
      if (url.pathname.endsWith('schedule-stats')) data = {success:true,data:{heatmap}};
      await route.fulfill({json:data});
    });
    await page.goto(base);
    await page.locator('#ranking-body tr').nth(4).waitFor();
    assert.equal(await page.locator('.portal-podium-card').count(),3);
    assert.equal(await page.locator('.podium-1st .portal-player').innerText(),'Alpha');
    assert.equal(await page.locator('#ranking-body td.numeric').first().evaluate(cell => getComputedStyle(cell).fontVariantNumeric),'tabular-nums');
    assert.equal(await page.locator('.portal-header').evaluate(header => getComputedStyle(header).position),'sticky');
    await page.getByRole('searchbox', {name:'Buscar por nickname'}).fill(' bRa ');
    assert.equal(await page.locator('#ranking-body tr').count(),1);
    assert.match(await page.locator('#ranking-body').innerText(),/Bravo/);
    await page.locator('#ranking-regular').check();
    assert.equal(await page.locator('#ranking-empty').isVisible(),true);
    await page.locator('#ranking-search').fill('');
    assert.equal(await page.locator('#ranking-body tr').count(),4,'10 matches qualify, 9 do not');
    await page.locator('#ranking-pot').selectOption('5');
    assert.equal(await page.locator('#ranking-body tr').count(),1);
    assert.match(await page.locator('#ranking-body').innerText(),/Echo/);
    await page.locator('#ranking-pot').selectOption('');
    await page.locator('#ranking-regular').uncheck();
    await page.locator('[data-sort="rankingPoints"]').click();
    assert.match(await page.locator('#ranking-body tr').first().innerText(),/Echo/);
    assert.equal(await page.locator('[data-sort="rankingPoints"]').evaluate(button => button.parentElement.getAttribute('aria-sort')),'ascending');
    await page.locator('[data-sort="rankingPoints"]').click();
    assert.match(await page.locator('#ranking-body tr').first().innerText(),/Alpha/);
    await page.locator('[data-sort="nickname"]').click();
    assert.match(await page.locator('#ranking-body tr').first().innerText(),/Alpha/);
    await page.locator('[data-portal-tab="global-stats"]').click();
    assert.equal(await page.locator('.portal-map').count(),7);
    assert.match(await page.locator('.portal-map').first().innerText(),/Mais jogado[\s\S]*30,0%/i);
    assert.match(await page.locator('.portal-map').last().innerText(),/Menos jogado[\s\S]*5,0%/i);

    assert.equal(await page.locator('.heatmap-cell').count(),168);
    assert.equal(await page.getByRole('button',{name:'Quarta, 20h: 10 partidas'}).count(),1);
    await page.screenshot({path:'/private/tmp/cj-dashboard-stats-desktop.png',fullPage:true});
    await page.locator('#portal-season').selectOption('FINISHED');
    await page.locator('[data-portal-tab="ranking"]').click();
    await page.getByRole('link',{name:'Finished',exact:true}).first().waitFor();
    assert.equal(await page.locator('#portal-season-status').innerText(),'Finalizada');
    await page.reload();
    await page.getByRole('link',{name:'Finished',exact:true}).first().waitFor();
    assert.equal(await page.locator('#portal-season').inputValue(),'FINISHED','Season survives reload');
    await page.locator('#portal-season').selectOption('EMPTY');
    await page.waitForFunction(() => document.querySelector('#portal-ranking').getAttribute('aria-busy') === 'false');
    assert.equal(await page.locator('#ranking-empty').isVisible(),true);
    assert.equal(await page.locator('.portal-podium-card').count(),0);
    await page.locator('#portal-season').selectOption('ACTIVE');
    await page.locator('#ranking-body tr').nth(4).waitFor();
    await page.locator('[data-portal-tab="draft"]').click();
    assert.equal(await page.locator('#legacy-shell').isVisible(),true);
    await page.locator('#action-btn').click();
    await page.locator('.player-card:not(:disabled)').first().click();
    const count = await page.locator('#pick-counter').innerText();
    assert.equal(count,'1 / 24');
    await page.locator('[data-portal-tab="ranking"]').click();
    assert.equal(await page.locator('#turn-dock').isVisible(),false);
    await page.locator('[data-portal-tab="draft"]').click();
    assert.equal(await page.locator('#pick-counter').innerText(),count,'Draft survives tab navigation');
    await page.locator('[data-portal-tab="ranking"]').click();
    await page.screenshot({path:'/private/tmp/cj-dashboard-ranking-desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,'No page overflow on mobile');
    await page.screenshot({path:'/private/tmp/cj-dashboard-ranking-mobile.png',fullPage:true});
    await page.locator('[data-portal-tab="global-stats"]').click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await page.screenshot({path:'/private/tmp/cj-dashboard-stats-mobile.png',fullPage:true});
    assert.deepEqual(errors,[],'No runtime errors');
    await context.close();
    console.log('PASS: podium, filters, sorting, seasons, maps, heatmap, responsive layout and draft preservation.');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
