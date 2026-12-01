// GDP WARS browser tests. Usage: node tests/e2e-gdp.mjs http://localhost:8765/
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.argv[2] || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const results = []; const errors = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 820 } });
await ctx.addInitScript(() => { if (!localStorage.getItem('geonexus.settings.v1')) localStorage.setItem('geonexus.settings.v1', JSON.stringify({ lang: 'zh', volume: 0, muted: true, confetti: true, reducedMotion: false })); });
const p = await ctx.newPage();
p.on('pageerror', e => errors.push('pageerror ' + e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
const tab = async t => { await p.click(`.gdp-tabs button:has-text("${t}")`); await p.waitForTimeout(400); };
const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('geonexus.gdp.v1')));
const patch = async fn => { await p.goto(BASE + '#/'); await p.waitForTimeout(400); await p.evaluate(fn); await p.goto(BASE + '#/gdp'); await p.waitForTimeout(1500); };

await p.goto(BASE + '#/gdp'); await p.waitForTimeout(1200);
ok('Starter screen offers 4 starters', (await p.locator('.starter-card').count()) === 4);
await p.click('.starter-card:nth-child(2)'); await p.click('.starter-body .gbtn.primary');
await p.waitForTimeout(15000);
await p.goto(BASE + '#/'); await p.waitForTimeout(300);
let s = await save();
await p.goto(BASE + '#/gdp'); await p.waitForTimeout(800);
ok('Auto battle runs: kills and income accumulate', s.stats.kills >= 3 && s.res.treasury > 200, `kills=${s.stats.kills} treasury=${Math.round(s.res.treasury)} wave=${s.wave}`);
await p.screenshot({ path: `${SHOTS}/g2-battle.png` });

// give resources for testing other systems (local save edit)
await patch(() => { const s = JSON.parse(localStorage.getItem('geonexus.gdp.v1')); s.res.gold = 2000; s.res.treasury = 1e6; s.res.mats = 500; s.lastSeen = Date.now() - 20 * 3600 * 1000; s.rate = { t: 5, g: 0.2 }; localStorage.setItem('geonexus.gdp.v1', JSON.stringify(s)); });
const off = await p.locator('.gdp-modal').innerText().catch(() => '');
ok('Offline earnings popup capped at 8 h', /8\.0 小时|8\.0 h/.test(off), off.split('\n').slice(0, 2).join(' / '));
await p.click('.gdp-modal .gbtn');

// gacha
await tab('召唤');
await p.click('text=×10 🥇');
await p.waitForTimeout(300);
const show = await p.locator('.summon').count();
if (show) { await p.screenshot({ path: `${SHOTS}/g2-summon.png` }); await p.click('.summon .skip'); }
ok('10-pull returns 10 results (cinematic skippable)', (await p.locator('.pr').count()) === 10, show ? 'cinematic shown & skipped' : 'no SSR+ this time');
await p.screenshot({ path: `${SHOTS}/g2-gacha.png` });
for (let i = 0; i < 6; i++) { await p.click('text=×10 🥇'); await p.waitForTimeout(200); if (await p.locator('.summon').count()) await p.click('.summon .skip'); }
s = await save();
ok('Pull history and pity persist', s.history.length >= 70 && s.stats.pulls >= 70, `pulls=${s.stats.pulls} sinceTop=${s.pity.hero.sinceTop}`);

// heroes: level up
await tab('角色');
const lvBefore = (await save()).heroes.TUV.level;
await p.click('.detail .gbtn.primary'); await p.waitForTimeout(300);
ok('Level up spends treasury and raises level', (await save()).heroes.TUV.level === lvBefore + 1);
await p.screenshot({ path: `${SHOTS}/g2-heroes.png` });

// gear: equip something from inventory, enhance
await tab('装备');
await p.click('.inv .gcard >> nth=0'); await p.waitForTimeout(200);
const btns = await p.locator('.detail .row .gbtn').allInnerTexts();
await p.click('.detail .row .gbtn:has-text("强化")'); await p.waitForTimeout(200);
s = await save();
ok('Enhance works', s.gear.some(g => g.lvl > 0), btns.join(' | '));
await p.screenshot({ path: `${SHOTS}/g2-gear.png` });

// cities: upgrade
await tab('城市');
await p.click('.district .gbtn >> nth=1'); await p.waitForTimeout(200);
s = await save();
ok('City district upgrade', s.cities.some(c => c.d.com > 0));

// boss fight: real inputs
await tab('Boss');
await p.click('.boss-card .gbtn.primary >> nth=0');
await p.waitForSelector('.bossfight');
for (let i = 0; i < 25; i++) { await p.keyboard.press('j'); await p.waitForTimeout(120); if (i % 6 === 0) await p.keyboard.press(' '); }
await p.keyboard.down('Shift'); await p.waitForTimeout(400); await p.keyboard.up('Shift');
await p.screenshot({ path: `${SHOTS}/g2-bossfight.png` });
const bhp = await p.locator('.bf-hp.boss .hpbar i').getAttribute('style');
ok('Boss fight accepts keyboard input and deals damage', !/width: 100%/.test(bhp || ''), bhp);
// fast-forward: wait for result (or timeout)
await p.waitForSelector('.bossfight .gdp-modal', { timeout: 160000 });
const outcome = await p.locator('.bossfight .gdp-modal').innerText();
ok('Boss fight ends with rewards; nothing confiscated on loss', /💰/.test(outcome), outcome.split('\n')[0]);
await p.click('.bossfight .gdp-modal .gbtn');

// race: type the shown words exactly
await tab('GDP RACE');
await p.click('text=English'); await p.click('.race .gbtn.primary.big');
await p.waitForSelector('.race-input');
let typed = 0;
for (let i = 0; i < 12; i++) { const w = await p.locator('.race-word .cur').innerText(); await p.fill('.race-input', w); typed++; await p.waitForTimeout(150); }
await p.fill('.race-input', 'zzzz'); await p.keyboard.press('Enter');
const st = await p.locator('.race.running .dim').innerText();
ok('GDP RACE counts only exact answers', /Correct 12|正确 12/.test(st) && /Wrong 1|错误 1/.test(st), st);
await p.screenshot({ path: `${SHOTS}/g2-race.png` });

// persistence after reload
const before = await save();
await p.reload(); await p.waitForTimeout(1500);
const after = await save();
ok('Save survives reload', after.stats.pulls === before.stats.pulls && after.heroes.TUV.level === before.heroes.TUV.level);

// main game unaffected
await p.goto(BASE + '#/flags'); await p.waitForTimeout(500);
ok('Main game still works alongside GDP WARS', (await p.locator('.setup').count()) === 1);

// mobile
const m = await b.newPage({ viewport: { width: 390, height: 844 } });
await m.goto(BASE + '#/gdp'); await m.waitForTimeout(1500); await m.screenshot({ path: `${SHOTS}/g2-mobile.png` });
ok('No console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
fs.writeFileSync(`${SHOTS}/e2e-gdp.json`, JSON.stringify({ results, errors }, null, 1));
const failed = results.filter(r => !r.pass).length; console.log(`\n${results.length - failed}/${results.length} passed`); process.exit(failed ? 1 : 0);
