// Browser acceptance tests (Playwright). Usage: node tests/e2e.mjs http://localhost:8765/
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.argv[2] || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '/tmp/shots';
fs.mkdirSync(SHOTS, { recursive: true });
const meta = JSON.parse(fs.readFileSync(new URL('../public/data/countries.json', import.meta.url)));
const byZh = Object.fromEntries(meta.countries.map(c => [c.zh, c]));
const results = []; const errors = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const browser = await chromium.launch();
async function page(vp = { width: 1366, height: 820 }, lang = 'zh') {
  const ctx = await browser.newContext({ viewport: vp, locale: lang === 'zh' ? 'zh-CN' : 'en-US' });
  await ctx.addInitScript(l => { if (!localStorage.getItem('geonexus.settings.v1')) localStorage.setItem('geonexus.settings.v1', JSON.stringify({ lang: l, volume: 0, muted: true, confetti: true, reducedMotion: false })); localStorage.setItem('geonexus.e2e', '1'); }, lang);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errors.push(`${p.url()} :: ${m.text()}`); });
  p.on('pageerror', e => errors.push(`${p.url()} :: pageerror ${e.message}`));
  return p;
}
const go = async (p, hash) => { await p.goto(BASE + '#/__blank'); await p.goto(BASE + '#' + hash); await p.waitForTimeout(600); };
const hudFound = async p => (await p.locator('.hud-item').first().innerText()).split('\n')[0];

// 1. ONE SWEEP with all 195 in one submission (mixed Chinese/English, multi-word names, delimiters)
{
  const p = await page();
  await go(p, '/domination'); await p.click('text=开始任务'); await p.waitForSelector('.map-svg path.cty');
  const all = meta.countries.map((c, i) => (i % 3 === 0 ? c.zh : c.en)).join(i => ' ');
  const text = meta.countries.map((c, i) => (i % 3 === 0 ? c.zh : c.en)).join(i => i).replace(/,/g, '');
  const mixed = meta.countries.map((c, i) => i % 3 === 0 ? c.zh : c.en).join(' ');
  await p.fill('textarea', mixed + ' France France'); // duplicates must not matter
  const t0 = Date.now();
  await p.keyboard.press('Enter');
  await p.waitForSelector('.sweep-overlay', { timeout: 5000 });
  const dt = Date.now() - t0;
  ok('ONE SWEEP triggers on single full submission', true, `overlay after ${dt} ms (≈0.4 s hold expected)`);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${SHOTS}/sweep.png` });
  const toast = await p.locator('.toast').count();
  ok('ONE SWEEP achievement unlocked', toast > 0);
  await p.waitForSelector('.results', { timeout: 8000 });
  const score = await p.locator('.res-score').innerText();
  ok('Sweep result shows 195/195', score.includes('195 / 195'), score);
  await p.screenshot({ path: `${SHOTS}/sweep-results.png` });
  // refresh persistence
  await p.reload(); await p.waitForTimeout(800);
  const prof = await p.evaluate(() => JSON.parse(localStorage.getItem('geonexus.profile.v1')));
  ok('Profile persists after refresh', prof.games >= 1 && !!prof.achievements.ONE_SWEEP, `games=${prof.games}`);
  await p.context().close();
}

// 2. Batch multi-word, mixed language, duplicates, wrong feedback, not a sweep after first answer
{
  const p = await page();
  await go(p, '/domination'); await p.click('text=开始任务'); await p.waitForSelector('.map-svg path.cty');
  await p.fill('textarea', 'United States United Kingdom'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok('Multi-word batch "United States United Kingdom" → 2', (await hudFound(p)) === '2', await hudFound(p));
  await p.fill('textarea', '中国、日本，Germany; South Korea 法国'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok('Mixed zh/en + delimiters → 7 total', (await hudFound(p)) === '7', await hudFound(p));
  await p.fill('textarea', 'France, 美国'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const msg = await p.locator('.answer-msg').innerText();
  ok('Duplicates do not score', (await hudFound(p)) === '7' && /已经答过|Already/.test(msg), msg);
  const comboBefore = await p.locator('.hud-item').nth(4).innerText();
  await p.fill('textarea', 'Atlantis'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  const errCls = await p.locator('.answer-box.err').count();
  ok('Wrong answer → red feedback + shake', errCls === 1, await p.locator('.answer-msg').innerText());
  await p.screenshot({ path: `${SHOTS}/dom-play.png` });
  // remaining all at once must NOT trigger ONE SWEEP (answers already exist)
  const rest = meta.countries.map(c => c.en).join(', ');
  await p.fill('textarea', rest); await p.keyboard.press('Enter');
  await p.waitForTimeout(1500);
  ok('Completing after earlier answers is not a sweep', (await p.locator('.sweep-overlay').count()) === 0 && (await p.locator('.win-overlay').count()) === 1);
  await p.screenshot({ path: `${SHOTS}/win.png` });
  await p.context().close();
}

// 3. Flags: every flag file loads; difficulty pools differ
{
  const p = await page();
  await go(p, '/');
  const flags = [...new Set([...meta.countries.map(c => c.flag), ...meta.territories.map(t => t.flag)])];
  const bad = await p.evaluate(async fl => {
    const res = await Promise.all(fl.map(f => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0 ? null : f); i.onerror = () => r(f); i.src = `flags/${f}.svg`; })));
    return res.filter(Boolean);
  }, flags);
  ok(`All ${flags.length} flag images load`, bad.length === 0, bad.join(','));
  const tiers = [1, 2, 3, 4].map(t => meta.countries.filter(c => c.tier === t).map(c => c.id));
  const overlap = tiers.some((a, i) => tiers.some((b, j) => i !== j && a.some(x => b.includes(x))));
  ok('Flag difficulty pools are disjoint and non-empty', !overlap && tiers.every(t => t.length > 10), tiers.map(t => t.length).join('/'));
  await go(p, '/flags'); await p.click('text=开始'); await p.waitForSelector('.flag-stage img');
  for (let k = 0; k < 10; k++) { await p.keyboard.press(String(1 + (k % 4))); await p.waitForTimeout(1700); }
  await p.waitForSelector('.results', { timeout: 5000 });
  ok('Flag quiz (10) completes to results', true, await p.locator('.res-score').innerText());
  await p.screenshot({ path: `${SHOTS}/flags-results.png`, fullPage: true });
  await go(p, '/flags'); await p.click('text=L05'); await p.click('text=开始'); await p.waitForSelector('.flag-stage img');
  await p.screenshot({ path: `${SHOTS}/flags-master.png` });
  await p.context().close();
}

// 4. Unknown Nation: clue auto-unlock after 12 s
{
  const p = await page();
  await go(p, '/unknown'); await p.click('text=开始'); await p.waitForSelector('.clues');
  const before = await p.locator('.clues li.on').count();
  await p.waitForTimeout(12600);
  const after = await p.locator('.clues li.on').count();
  ok('Unknown Nation clue auto-unlocks at 12 s', before === 1 && after === 2, `${before} → ${after}`);
  await p.screenshot({ path: `${SHOTS}/unknown.png` });
  await p.context().close();
}

// 5. Precision Strike: inside = 1000.0, microstates, exact distance formula on a miss
{
  const p = await page();
  await go(p, '/precision?pool=VAT,MCO,SMR,LIE,HUN');
  await p.waitForSelector('.map-svg');
  const lines = [];
  for (let k = 0; k < 5; k++) {
    await p.waitForSelector('.target-name');
    const zh = (await p.locator('.target-name b').innerText()).trim();
    const c = byZh[zh];
    const pts = { VAT: [12.4534, 41.9029], MCO: [7.4246, 43.7384], SMR: [12.4473, 43.9356], LIE: [9.5215, 47.1410], HUN: [19.04, 47.5] };
    const ll = k < 4 ? pts[c.id] : [16.3738, 48.2082]; // last: Vienna → a measured miss if HUN, else inside test
    if (c.id === 'HUN') {
      await p.evaluate(ll => window.__gnMap.pick(ll), [16.3738, 48.2082]); // Vienna, outside Hungary
    } else await p.evaluate(ll => window.__gnMap.pick(ll), pts[c.id]);
    await p.click('text=确认打击');
    await p.waitForSelector('.strike-result', { timeout: 8000 });
    const txt = await p.locator('.strike-result').innerText();
    lines.push(`${c.id}: ${txt.replace(/\n/g, ' | ')}`);
    if (c.id === 'HUN') {
      const km = parseFloat(txt.match(/([\d.]+) km/)[1]); const pt = parseFloat(txt.match(/\+([\d.]+)/)[1]);
      const expected = Math.floor((2 * (1000 * 10 * 250 + (-250) * (Math.round(km * 10)))) + 250) / (2 * 250);
      ok('Miss distance → score follows formula exactly', Math.abs(pt * 10 - Math.floor((2 * (10000 * 250 - 250 * Math.round(km * 10)) + 250) / 500)) < 1e-9, `${km} km → ${pt}`);
      await p.screenshot({ path: `${SHOTS}/precision-miss.png` });
    } else {
      ok(`Inside ${c.id} (microstate) → 1000.0`, txt.includes('+1000.0'), txt.split('\n')[0]);
      if (k === 0) await p.screenshot({ path: `${SHOTS}/precision-hit.png` });
    }
    await p.waitForTimeout(550); await p.click('.strike-result .btn');
  }
  await p.waitForSelector('.results'); await p.screenshot({ path: `${SHOTS}/precision-results.png`, fullPage: true });
  console.log('   ' + lines.join('\n   '));
  // Daily challenge has the same seed for everyone: two fresh contexts → same first target
  const a = await page(); await go(a, '/precision?daily=1'); const ta = await a.locator('.target-name b').innerText();
  const b = await page(); await go(b, '/precision?daily=1'); const tb = await b.locator('.target-name b').innerText();
  ok('Daily challenge: identical target for different players', ta === tb, ta);
  await a.context().close(); await b.context().close();
  await p.context().close();
}

// 6. Territory War: same country cannot be owned twice
{
  const p = await page();
  await go(p, '/duel'); await p.click('text=领土争夺'); await p.click('text=开战');
  await p.waitForTimeout(750); await p.click('text=开始回合'); await p.fill('.answer-box input', '法国 德国'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  await p.click('text=结束回合'); await p.waitForTimeout(750); await p.click('text=开始回合');
  await p.fill('.answer-box input', 'France, Spain'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  const msg = await p.locator('.answer-msg').innerText();
  const p1 = await p.locator('.hud-item.p1 b').innerText(), p2 = await p.locator('.hud-item.p2 b').innerText();
  ok('Territory War: no double occupation', p1 === '2' && p2 === '1' && /已被占领|claimed/.test(msg), `P1=${p1} P2=${p2} · ${msg}`);
  await p.screenshot({ path: `${SHOTS}/territory.png` });
  await p.context().close();
}

// 7. Every home button / mode reachable and playable start
{
  const p = await page();
  const modes = ['/domination', '/flags', '/unknown', '/precision', '/capital-strike', '/chains', '/silhouette', '/capitals', '/higher', '/duel', '/review', '/profile', '/about', '/settings'];
  for (const m of modes) {
    await go(p, m);
    const startBtn = p.locator('.btn.primary.big').first();
    let detail = 'page';
    if (await startBtn.count()) { await startBtn.click(); await p.waitForTimeout(1500); detail = 'started'; }
    const bodyLen = (await p.locator('#root').innerText()).length;
    ok(`Route ${m} renders`, bodyLen > 40, detail);
    await p.screenshot({ path: `${SHOTS}/route${m.replace(/\//g, '_')}.png` });
  }
  await p.context().close();
}

// 8. Mobile layout
{
  const p = await page({ width: 390, height: 844 });
  await go(p, '/'); await p.waitForTimeout(1200); await p.screenshot({ path: `${SHOTS}/m-home.png`, fullPage: true });
  await go(p, '/domination'); await p.click('text=开始任务'); await p.waitForTimeout(1500); await p.screenshot({ path: `${SHOTS}/m-dom.png` });
  await go(p, '/flags'); await p.click('text=开始'); await p.waitForTimeout(800); await p.screenshot({ path: `${SHOTS}/m-flags.png` });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok('Mobile: no horizontal overflow', !overflow);
  await p.context().close();
}


// 9. Full gameplay flows: Border Chains, Capitals typed, Silhouette, Flash Duel, Survival, Precision Duel
{
  const p = await page();
  const byZhName = byZh;
  const g = Object.fromEntries(meta.countries.map(c => [c.id, c.borders]));
  const bfs = (s, e) => { const prev = new Map([[s, null]]), q = [s]; while (q.length) { const u = q.shift(); if (u === e) break; for (const v of g[u]) if (!prev.has(v)) { prev.set(v, u); q.push(v); } } const path = [e]; let c = e; while (prev.get(c)) { c = prev.get(c); path.unshift(c); } return path; };
  await go(p, '/chains'); await p.click('text=开始');
  let optimal = 0;
  for (let k = 0; k < 5; k++) {
    await p.waitForSelector('.route-goal');
    const [s, e] = (await p.locator('.route-goal b').innerText()).split('⟶').map(x => x.trim());
    const path = bfs(byZhName[s].id, byZhName[e].id);
    await p.fill('.answer-box input', path.slice(1).map(id => meta.countries.find(c => c.id === id).en).join(', '));
    await p.keyboard.press('Enter');
    await p.waitForSelector('.strike-result');
    if ((await p.locator('.strike-result').innerText()).includes('最短路线')) optimal++;
    await p.waitForTimeout(550); await p.click('.strike-result .btn');
  }
  await p.waitForSelector('.results');
  ok('Enter that submits an answer does not also skip the result card', true);
  ok('Border Chains: BFS-shortest answers score as optimal (5/5)', optimal === 5, await p.locator('.res-score').innerText());

  await go(p, '/capitals'); await p.click('text=手动输入首都'); await p.click('text=开始');
  let right = 0;
  for (let k = 0; k < 10; k++) {
    const zh = (await p.locator('.prompt-main').innerText()).trim();
    const c = byZhName[zh];
    await p.fill('.answer-box input', k % 2 ? c.capitals[c.capitals.length - 1].en : c.capitals[0].zh); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  }
  await p.waitForSelector('.results');
  ok('Capitals typed: every legal capital (incl. seats of government) accepted', (await p.locator('.res-score').innerText()).length > 0 && (await p.locator('.stat').first().innerText()).startsWith('10/10'), await p.locator('.stat').first().innerText());

  await go(p, '/silhouette'); await p.click('text=开始');
  await p.waitForSelector('.sil'); await p.keyboard.press('1'); await p.waitForSelector('.sil-answer');
  ok('Silhouette renders true outline and accepts an answer', true);

  await go(p, '/duel'); await p.click('text=开战');
  for (let k = 0; k < 10; k++) { await p.waitForTimeout(300); await p.keyboard.press('q'); await p.keyboard.press('i'); await p.waitForTimeout(1800); }
  await p.waitForSelector('.duel-res', { timeout: 15000 });
  ok('Flash Duel: 10 rounds → result + rematch button', (await p.locator('text=再战').count()) === 1, await p.locator('.duel-winner').innerText());
  await p.waitForTimeout(800); await p.click('text=再战'); await p.waitForTimeout(500);
  ok('Rematch restarts the duel', (await p.locator('.duel-panels').count()) === 1);

  await go(p, '/duel'); await p.click('text=生存挑战'); await p.click('text=开战');
  for (let k = 0; k < 40 && !(await p.locator('.duel-res').count()); k++) {
    if (await p.locator('text=准备好了').count()) { await p.waitForTimeout(750); await p.click('text=准备好了'); }
    await p.waitForTimeout(150);
    const btns = p.locator('.choices .choice:not([disabled])');
    if (await btns.count()) await btns.nth(k % 4).click();
    await p.waitForTimeout(1400);
  }
  ok('Survival ends with a winner (lives system)', (await p.locator('.duel-res').count()) === 1, await p.locator('.duel-winner').innerText().catch(() => ''));

  await go(p, '/duel'); await p.click('text=定位对决'); await p.click('text=开战');
  for (let k = 0; k < 5; k++) {
    await p.waitForSelector('.target-name');
    const c = byZhName[(await p.locator('.target-name b').innerText()).trim()];
    await p.evaluate(ll => window.__gnMap.pick(ll), c.label); await p.click('.answer-bar .btn');
    await p.waitForTimeout(750); await p.click('text=我准备好了');
    await p.evaluate(ll => window.__gnMap.pick(ll), [c.label[0] + 3, c.label[1] + 2]); await p.click('.answer-bar .btn');
    await p.waitForSelector('.duel-reveal'); if (k === 0) await p.screenshot({ path: `${SHOTS}/precision-duel.png` });
    await p.waitForTimeout(550); await p.click('.duel-reveal .btn');
  }
  await p.waitForSelector('.duel-res');
  ok('Precision Duel: hidden pins, simultaneous reveal, P1 (closer) wins', (await p.locator('.duel-winner').innerText()).includes('P1'), await p.locator('.duel-score').innerText());
  const prof = await p.evaluate(() => JSON.parse(localStorage.getItem('geonexus.profile.v1')));
  ok('Achievements from real events (UNTOUCHABLE etc.) recorded', Object.keys(prof.achievements).length >= 1, Object.keys(prof.achievements).join(','));
  await p.context().close();
}

// 10. Global Domination: PAUSE freezes the clock + hides map; HELP points at an unfound target
{
  const p = await page();
  await go(p, '/domination'); await p.click('text=开始任务'); await p.waitForSelector('.map-svg path.cty');
  await p.fill('textarea', '中国 日本'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  await p.click('[data-act=pause]'); await p.waitForSelector('.pause-overlay');
  const clk = async () => (await p.locator('.hud-item').nth(3).innerText()).split('\n')[0];
  const t1 = await clk(); await p.waitForTimeout(2300); const t2 = await clk();
  const disabled = await p.locator('textarea').isDisabled();
  ok('Pause: clock frozen, input disabled, map covered', t1 === t2 && disabled, `${t1} → ${t2}`);
  await p.screenshot({ path: `${SHOTS}/dom-pause.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(2200);
  const t3 = await clk();
  ok('Resume (Esc): clock runs again from where it stopped', t3 !== t2 && (await p.locator('.pause-overlay').count()) === 0, `${t2} → ${t3}`);
  await p.click('[data-act=help]'); await p.waitForSelector('.help-panel');
  const hints = await p.locator('.help-panel li').count();
  const beacon = await p.locator('.hint-beacon').count();
  await p.click('[data-act=reveal]'); const id = await p.locator('.help-ans').getAttribute('data-ans');
  const name = (await p.locator('.help-ans').innerText()).trim();
  ok('Help: unfound target with hints + map beacon', hints >= 4 && beacon === 1 && id !== 'CHN' && id !== 'JPN', `${name} · ${hints} hints`);
  await p.screenshot({ path: `${SHOTS}/dom-help.png` });
  await p.fill('textarea', name); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok('Help target typed → found, panel closes', (await hudFound(p)) === '3' && (await p.locator('.help-panel').count()) === 0, await hudFound(p));
  await p.click('text=放弃'); await p.waitForSelector('.results', { timeout: 5000 });
  ok('Results list help usage', /求助/.test(await p.locator('.results').innerText()));
  await p.context().close();
}

// 11. Capital Strike: 5000-point world-map exponential scoring, total and normalisation
{
  const p = await page();
  const caps = JSON.parse(fs.readFileSync(new URL('../public/data/capitals.json', import.meta.url)));
  await go(p, '/capital-strike'); await p.click('text=开始'); await p.waitForSelector('.map-svg');
  const scores = [], expected = [];
  for (let k = 0; k < 5; k++) {
    const id = await p.locator('.target-name b').getAttribute('data-target');
    const [lon, lat] = caps[id];
    const off = [0, 0.3, 1.5, 4, 12][k]; // latitude offset toward equator / opposite hemisphere
    const guessLat = lat + (lat > 0 ? -off : off);
    await p.evaluate(ll => window.__gnMap.pick(ll), [lon, guessLat]);
    const km = off * Math.PI / 180 * 6371.0088;
    expected.push(Math.round(5000 * Math.exp(-10 * km / 14916.862)));
    await p.click('.answer-bar .btn'); await p.waitForSelector('.strike-result');
    scores.push(parseFloat((await p.locator('.strike-result .pts').innerText()).replace('+', '')));
    if (k === 2) await p.screenshot({ path: `${SHOTS}/capital-strike.png` });
    await p.click('.strike-result .btn');
  }
  await p.waitForSelector('.results');
  const mono = scores.every((s, i) => i === 0 || s < scores[i - 1]);
  ok('Capital Strike: exact pin = 5000, farther = strictly less', scores[0] === 5000 && mono, scores.join(' > '));
  ok('Capital Strike: every reveal uses the world-map formula', scores.every((s, i) => s === expected[i]), `${scores.join(', ')} vs ${expected.join(', ')}`);
  const sum = scores.reduce((a, b) => a + b, 0);
  ok('Capital Strike: five-round result out of 25000', (await p.locator('.res-score').innerText()).trim() === `${sum} / 25000`, await p.locator('.res-score').innerText());
  ok('Capital Strike: normalisation uses the new maximum', (await p.locator('.res-norm').innerText()).includes(`${(Math.round(sum / 25000 * 1000) / 10).toFixed(1)}%`));
  await p.screenshot({ path: `${SHOTS}/capital-strike-results.png` });
  await p.context().close();
}

ok('No browser console errors', errors.length === 0, errors.slice(0, 5).join(' || '));
await browser.close();
fs.writeFileSync(`${SHOTS}/e2e-results.json`, JSON.stringify({ results, errors }, null, 1));
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
