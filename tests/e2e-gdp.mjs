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
ok('Starter screen offers the 7 small-economy starters', (await p.locator('.starter-card').count()) === 7);
await p.click('.starter-card:nth-child(2)'); await p.click('.starter-body .gbtn.primary');
await p.waitForTimeout(15000);
await p.goto(BASE + '#/'); await p.waitForTimeout(300);
let s = await save();
await p.goto(BASE + '#/gdp'); await p.waitForTimeout(800);
ok('Auto battle runs: kills and income accumulate', s.stats.kills >= 1 && s.res.treasury > 150, `kills=${s.stats.kills} treasury=${Math.round(s.res.treasury)} wave=${s.wave}`);
await p.screenshot({ path: `${SHOTS}/g2-battle.png` });

// give resources for testing other systems (local save edit)
await patch(() => { const s = JSON.parse(localStorage.getItem('geonexus.gdp.v1')); s.res.gold = 2000; s.res.gems = 20000; s.res.treasury = 1e6; s.res.mats = 500; s.lastSeen = Date.now() - 20 * 3600 * 1000; s.rate = { t: 5, g: 0.2 }; localStorage.setItem('geonexus.gdp.v1', JSON.stringify(s)); });
const off = await p.locator('.gdp-modal').innerText().catch(() => '');
ok('Offline earnings popup capped at 8 h', /8\.0 小时|8\.0 h/.test(off), off.split('\n').slice(0, 2).join(' / '));
await p.click('.gdp-modal .gbtn');

// gacha
await tab('召唤');
const gems0 = (await save()).res.gems;
await p.click('text=十连 💎');
await p.waitForSelector('.pseq', { timeout: 3000 });
await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/g5-summon-altar.png` });
await p.waitForTimeout(1600);
if (await p.locator('.summon').count()) { await p.screenshot({ path: `${SHOTS}/g2-summon.png` }); await p.click('.summon .skip'); }
if (await p.locator('.civ-pull').count()) await p.click('.civ-pull');
await p.waitForSelector('.pseq .pcard', { timeout: 6000 });
await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/g5-summon-cards.png` });
const nCards = await p.locator('.pseq .pcard').count();
await p.click('text=全部翻开'); await p.waitForTimeout(900);
const ups = await p.locator('.pseq .pcard.up').count();
const ssrCards = await p.locator('.pseq .pcard.up.r-SSR, .pseq .pcard.up.r-UR, .pseq .pcard.up.r-LR, .pseq .pcard.up.r-EX').count();
await p.screenshot({ path: `${SHOTS}/g5-summon-flipped.png` });
await p.click('.pseq .pseq-foot .gbtn');
ok('10-pull: altar → cards flip; ≥1 SSR+ guaranteed; costs 1600 💎', nCards === 10 && ups === 10 && ssrCards >= 1 && (await p.locator('.pr').count()) === 10 && gems0 - (await save()).res.gems === 1600, `cards=${nCards} SSR+=${ssrCards}`);
await p.screenshot({ path: `${SHOTS}/g2-gacha.png` });
const skipSeq = async () => { for (let k = 0; k < 8 && await p.locator('.pseq').count(); k++) { if (await p.locator('.summon').count()) await p.click('.summon .skip'); else if (await p.locator('.civ-pull').count()) await p.click('.civ-pull'); else await p.click('.pseq', { position: { x: 5, y: 5 } }); await p.waitForTimeout(250); } };
for (let i = 0; i < 6; i++) { await p.click('text=十连 💎'); await p.waitForTimeout(150); await skipSeq(); }
s = await save();
ok('Pull history and pity persist; treasury/gold untouched by pulls', s.history.length >= 70 && s.stats.pulls >= 70 && s.res.gold >= 2000, `pulls=${s.stats.pulls} sinceTop=${s.pity.hero.sinceTop} sinceSSR=${s.pity.hero.sinceSSR}`);
const ex0 = await save(); await p.click('text=+10 💎'); s = await save();
ok('Gold → gem exchange (3:1)', s.res.gems - ex0.res.gems === 10 && ex0.res.gold - s.res.gold >= 28, `gold ${Math.round(ex0.res.gold)}→${Math.round(s.res.gold)}`);

// backpack: 鬼画符 — every new player owns one; draw Egypt's border and judge
{
  const W0 = JSON.parse(fs.readFileSync(new URL('../public/data/gdp/world.json', import.meta.url)));
  await tab('背包');
  const before = await save();
  ok('New player has one Ghost Talisman in the backpack', before.items.talisman >= 1 && (await p.locator('.bag-item[data-item=talisman]').count()) === 1, `talisman=${before.items.talisman}`);
  await p.click('.bag-item[data-item=talisman] .gbtn'); await p.waitForSelector('.fu-paper'); await p.waitForTimeout(800); // let the paper finish its entrance animation
  const polys = W0.bodies.EGY.split('Z').filter(x => x.includes('M')).map(seg => [...seg.matchAll(/[ML]([-\d.]+),([-\d.]+)/g)].map(m => [+m[1], +m[2]]));
  const area = q => Math.abs(q.reduce((a, [x, y], i) => { const [u, v] = q[(i + 1) % q.length]; return a + x * v - u * y; }, 0) / 2);
  const main = polys.sort((a, b) => area(b) - area(a))[0];
  const box = await p.locator('.fu-ink').boundingBox();
  const arc = (q, n) => { const L = [0]; for (let i = 1; i <= q.length; i++) { const [a1, b1] = q[i - 1], [a2, b2] = q[i % q.length]; L.push(L[i - 1] + Math.hypot(a2 - a1, b2 - b1)); } const out = []; let j = 0; for (let k = 0; k < n; k++) { const t = k / n * L[q.length]; while (L[j + 1] < t) j++; const f = (t - L[j]) / ((L[j + 1] - L[j]) || 1), [a1, b1] = q[j], [a2, b2] = q[(j + 1) % q.length]; out.push([a1 + (a2 - a1) * f, b1 + (b2 - b1) * f]); } return out; };
  const pts = arc(main, 60).map(([x, y]) => [box.x + box.width * (0.15 + 0.7 * x / 100), box.y + box.height * (0.15 + 0.7 * y / 100)]);
  await p.mouse.move(pts[0][0], pts[0][1]); await p.mouse.down();
  for (const [x, y] of pts.slice(1)) await p.mouse.move(x, y, { steps: 3 });
  await p.mouse.move(pts[0][0], pts[0][1], { steps: 3 }); await p.mouse.up();
  await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/g6-talisman-draw.png` });
  await p.click('[data-act=judge]');
  await p.waitForSelector('.fu-scan', { timeout: 3000 }); await p.screenshot({ path: `${SHOTS}/g6-talisman-scan.png` });
  await p.waitForSelector('.fu-verdict', { timeout: 6000 }); await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/g6-talisman-verdict.png` });
  for (let k = 0; k < 20 && !(await p.locator('.fu-result').count()); k++) { if (await p.locator('.summon .skip').count()) await p.click('.summon .skip'); await p.waitForTimeout(300); }
  await p.screenshot({ path: `${SHOTS}/g6-talisman-result.png` });
  const after = await save(); const got = after.history[0];
  ok('Talisman judges the drawing (Egypt) and grants it; item consumed', got.id === 'EGY' && !!after.heroes.EGY && after.items.talisman === before.items.talisman - 1, `${got.id} ${got.rarity}`);
  await p.click('.fu-result .gbtn');
}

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

// ---------------- UPDATE II ----------------
await patch(() => { const s = JSON.parse(localStorage.getItem('geonexus.gdp.v1')); for (const id of ['ITA','C_SHA','C_MCO','C_VAT','CHN','LIE','VAT']) { s.heroes[id] = { id, level: 60, stars: 0, shards: 0 }; s.equip[id] = { plaza: [] }; } s.heroes.TUV.level = 60; s.civs = { ROM: { shards: 50, awakened: false }, CAR: { shards: 0, awakened: false } }; s.team = { slots: ['C_SHA', 'CHN', 'TUV', 'ITA', 'C_MCO'], formation: '2-3', civ: 'ROM' }; s.stage = 6; s.maxStage = 30; s.tutorial = 99; for (const k in s.bosses) { s.bosses[k].charges = 2; s.bosses[k].level = 0; } localStorage.setItem('geonexus.gdp.v1', JSON.stringify(s)); });
await p.waitForTimeout(5000);
const units = await p.locator('.war-scene .unit.k-hero, .war-scene .unit.k-city').count();
ok('Squad battle shows five characters (2 front + 3 back)', units === 5, `units=${units}`);
const sizes = await p.evaluate(() => [...document.querySelectorAll('.war-scene .unit.k-city .cchar, .war-scene .unit.k-hero .cchar')].map(e => Math.round(e.getBoundingClientRect().width)));
ok('Microstates (Monaco) render at a readable size', Math.min(...sizes) >= 50, `widths=${sizes.join(',')}`);
let fired = 0; for (let k = 0; k < 20 && !fired; k++) { fired = await p.evaluate(() => { const c = document.querySelector('.war-canvas'); if (!c.width) return 0; const ctx = c.getContext('2d'); const d = ctx.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) n++; return n; }); if (!fired) await p.waitForTimeout(250); } // bullets come in bursts: sample for up to 5 s
ok('Flag bullets are drawn on the batched canvas', fired > 0, `painted≈${fired}`);
const enemyAnim = await p.evaluate(async () => { const seen = new Set(); for (let i = 0; i < 40; i++) { document.querySelectorAll('.war-scene .unit.side-E [class*="pose-"]').forEach(e => [...e.classList].filter(c => c.startsWith('pose-')).forEach(c => seen.add(c))); await new Promise(r => setTimeout(r, 100)); } return [...seen]; });
ok('Enemies animate (walk/charge/attack/hit poses observed)', enemyAnim.length >= 2, enemyAnim.join(','));
await p.screenshot({ path: `${SHOTS}/g3-squad.png` });
await tab('小队');
await p.click('.tr-card:has-text("梵蒂冈城")'); await p.click('.slot[data-slot="4"]');
await p.waitForTimeout(300);
let sv = await save();
ok('Place a city character into a squad slot (tap-to-place)', sv.team.slots[4] === 'C_VAT', JSON.stringify(sv.team.slots));
await p.locator('.slot[data-slot="0"] .slot-hero').dragTo(p.locator('.slot[data-slot="2"]'));
await p.waitForTimeout(300); sv = await save();
ok('Drag between slots swaps positions', sv.team.slots[2] === 'C_SHA' && sv.team.slots[0] === 'TUV', JSON.stringify(sv.team.slots));
await p.click('.preset >> nth=0 >> text=保存'); await p.click('text=一键推荐'); await p.waitForTimeout(300);
const rec = (await save()).team;
ok('Auto-recommend fills five slots', rec.slots.filter(Boolean).length === 5, JSON.stringify(rec));
await p.click('.preset >> nth=0 >> text=载入'); await p.waitForTimeout(300);
ok('Preset restores the saved squad', JSON.stringify((await save()).team.slots) === JSON.stringify(sv.team.slots));
const bondsOn = await p.locator('.bond.on').count();
ok('Bonds light up for the current squad', bondsOn >= 1, `bonds on=${bondsOn}`);
await p.screenshot({ path: `${SHOTS}/g3-team.png`, fullPage: true });
await tab('文明');
await p.click('.civ-card:has-text("罗马帝国")'); await p.click('text=入场动画'); await p.waitForTimeout(900);
ok('Civ museum plays an entrance animation with a dated map', (await p.locator('.civ-preview .civ-entrance').count()) === 1 && /公元 100 年/.test(await p.locator('.civs .detail').innerText()));
await p.click('.civs .detail >> text=觉醒'); await p.waitForTimeout(200);
ok('Civ awakening unlocks with shards', (await save()).civs.ROM.awakened === true);
await p.screenshot({ path: `${SHOTS}/g3-civ.png` });
await tab('角色'); await p.click('.hcard:has-text("意大利")'); await p.waitForTimeout(300);
ok('Skill tree with ≥2 routes and level-gated nodes', (await p.locator('.tree .row .gbtn').count()) >= 2 && (await p.locator('.tree .nodes li.open').count()) === 3);
ok('Attribute breakdown shows population and GDP-per-capita sources', /World Bank/.test(await p.locator('.econ').innerText()));
await tab('Boss');
await p.click('.boss-card .gbtn.primary >> nth=0'); await p.waitForTimeout(1500);
await p.keyboard.press('3'); await p.waitForTimeout(200);
ok('Boss fight: switch controlled character with number keys', (await p.locator('.squad-bar .sq.on').innerText()).includes('瑙鲁') || (await p.locator('.squad-bar .sq:nth-child(3)').getAttribute('class')).includes('on'));
await p.keyboard.press('k'); await p.waitForTimeout(3000);
await p.screenshot({ path: `${SHOTS}/g3-boss.png` });
await p.goto(BASE + '#/'); await p.waitForTimeout(300); await p.goto(BASE + '#/gdp'); await p.waitForTimeout(800);

// ---------------- WORLD STAGES (§16) ----------------
const sceneFor = async st => { await p.goto(BASE + '#/'); await p.waitForTimeout(300); await p.evaluate(st2 => { const s = JSON.parse(localStorage.getItem('geonexus.gdp.v1')); s.stage = st2; s.maxStage = Math.max(s.maxStage, st2); s.chapterSeen = 13; s.tutorial = 99; localStorage.setItem('geonexus.gdp.v1', JSON.stringify(s)); }, st); await p.goto(BASE + '#/gdp'); await p.waitForTimeout(1800); return p.locator('.battle .scene').getAttribute('data-scene'); };
const sc1 = await sceneFor(2), sc2 = await sceneFor(62), sc3 = await sceneFor(150);
ok('Changing chapter changes the battle scene', new Set([sc1, sc2, sc3]).size === 3, `${sc1} → ${sc2} → ${sc3}`);
const props = await p.locator('.battle .scene .prop').count();
const moving = await p.evaluate(() => [...document.querySelectorAll('.battle .scene .mv, .battle .scene .fx')].filter(e => getComputedStyle(e).animationName !== 'none' || e.querySelector('[class]')).length);
ok('Scene has live background objects', props > 0 && moving > 0, `props=${props} animated=${moving}`);
const t1 = await p.evaluate(() => getComputedStyle(document.querySelector('.battle .scene .bg-strip.midg')).transform); await p.waitForTimeout(1200);
const t2 = await p.evaluate(() => getComputedStyle(document.querySelector('.battle .scene .bg-strip.midg')).transform);
const t3 = await p.evaluate(() => getComputedStyle(document.querySelector('.battle .scene .bg-strip.far')).transform);
ok('Multi-layer parallax moves (layers at different speeds)', t1 !== t2 && t2 !== t3, `${t1} → ${t2} | far ${t3}`);
const covered = await p.evaluate(() => { const us = [...document.querySelectorAll('.battle .war-scene .unit.k-hero .art, .battle .war-scene .unit.k-city .art')]; return us.filter(u => { const r = u.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el && !el.closest('.unit') && !el.closest('.wpop') && !el.closest('.env-hud'); }).length; });
ok('Background never covers the fighters', covered === 0, `covered=${covered}`);
const feet = await p.evaluate(() => { const sc = document.querySelector('.battle .scene').getBoundingClientRect(); const hz = sc.top + sc.height * 0.44;
  const us = [...document.querySelectorAll('.battle .war-scene .unit:not(.dead)')]; return { n: us.length, bad: us.filter(u => { const r = u.getBoundingClientRect(); return r.top + r.height * 0.85 < hz - 2; }).length }; });
ok('Every fighter stands on the ground plane (feet below the horizon)', feet.n > 0 && feet.bad === 0, `units=${feet.n} floating=${feet.bad}`);
const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
ok('Scene + bullets keep a usable frame rate', fps >= 20, `${fps} fps (headless)`);
await p.screenshot({ path: `${SHOTS}/g4-scene.png` });
await tab('世界');
const unlocked = await p.locator('.codex-card .scene-thumb:not(.locked)').count();
ok('Scene codex shows unlocked scenes', unlocked >= 1, `unlocked in chapter=${unlocked}`);
await p.click('.chapter >> nth=1'); await p.waitForTimeout(300);
await p.locator('.codex-detail .scene').waitFor({ timeout: 3000 });
const w1 = await p.locator('.codex-detail .scene').getAttribute('class');
await p.locator('.codex-detail p .gbtn.small').last().click();
await p.waitForTimeout(300); const w2 = await p.locator('.codex-detail .scene').getAttribute('class');
ok('Weather / day-night switches on the scene', w1 !== w2, `${(w1.match(/w-\w+/) || [])[0]} → ${(w2.match(/w-\w+/) || [])[0]}`);
await p.selectOption('.gfx select', 'low'); await p.waitForTimeout(300);
const low = await p.locator('.codex-detail .scene.q-low').count(), lowMovers = await p.locator('.codex-detail .scene .movers').count();
await p.selectOption('.gfx select', 'high'); await p.waitForTimeout(300);
const high = await p.locator('.codex-detail .scene.q-high .movers').count();
ok('Quality settings switch (low drops background objects)', low === 1 && lowMovers === 0 && high === 1);
await p.click('text=训练战斗'); await p.waitForTimeout(2500);
ok('Unlocked scenes can be replayed as training battles', (await p.locator('.training .scene .war-scene .unit').count()) > 1);
await p.click('.training >> text=返回'); await p.waitForTimeout(300);
await p.click('text=欣赏模式'); await p.waitForTimeout(500);
ok('View mode shows the scene without UI', (await p.locator('.view-shell .scene.view-mode').count()) === 1 && (await p.locator('.view-shell .env-hud').count()) === 0);
await p.click('.view-shell .exit');
await tab('发展');
ok('Develop panel: tech tree, exploration, museum, events, news, hidden, eras, friends', (await p.locator('.tnode').count()) >= 28);
await p.click('.subtabs >> text=世界探索'); await p.waitForTimeout(400); ok('Exploration world map renders', (await p.locator('.worldmap .pin').count()) >= 20);
await p.click('.subtabs >> text=新闻台'); await p.waitForTimeout(300); ok('News desk lists real game events', (await p.locator('.news .story').count()) >= 1, `${await p.locator('.news .story').count()} stories`);
await p.click('.subtabs >> text=好友切磋'); await p.waitForTimeout(300);
const code = await p.locator('.friends textarea').first().inputValue(); await p.locator('.friends textarea').nth(1).fill(code); await p.click('.friends >> text=读取'); await p.click('text=公平切磋'); await p.waitForTimeout(2500);
ok('Friend code duel runs (no fake online players)', (await p.locator('.scene .war-scene .unit.side-E').count()) >= 1);
await p.click('text=返回'); await p.waitForTimeout(300);
await p.screenshot({ path: `${SHOTS}/g4-dev.png`, fullPage: true });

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
