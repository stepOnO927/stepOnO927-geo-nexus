// Real hosted acceptance: the built frontend sends every RPC over HTTPS to geo-nexus.
// No request routing, fake server, clock acceleration, admin key or fabricated board rows.
// Uses casual private rooms only, so production rankings and public matchmaking are untouched.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {chromium} from "playwright";

const base = new URL(process.argv[2] || "http://localhost:8765/");
const endpoint = "https://yzrxwygsqnnyfnszbjnp.supabase.co/rest/v1/rpc/gn_arena_action";
const run = randomBytes(4).toString("hex");
const browser = await chromium.launch({headless:true});
const players = [], rooms = new Map(), pageErrors = [];
const timeout = 30_000;
let publicKey;
logStart();
function logStart(){console.log("LIVE QA run "+run+" (hosted private casual rooms)");}
const url = hash => new URL("#" + hash, base).href;
const btn = (p, name) => p.page.getByRole("button", {name, exact:true});
const codeLocator = p => p.page.locator(".arena-code b");
const me = s => s.members.find(m => m.me);
const roundUI = (p, round) => p.page.locator(".arena-timer").getByText("回合 " + round + "/5", {exact:true});
const log = message => console.log("LIVE " + message);
const variants = {capital:"首都定位对决",scenic:"绝美风景寻址",street:"街景寻址"};

function isRpc(response, action) {
  const request = response.request();
  if (request.url() !== endpoint || request.method() !== "POST") return false;
  return request.postDataJSON().p_action === action;
}
async function responseOf(p, action, predicate = () => true, wait = timeout) {
  const res = await p.page.waitForResponse(async r => {
    if (!isRpc(r, action)) return false;
    if (!r.ok()) return false;
    try { return predicate(await r.json()); } catch { return false; }
  }, {timeout:wait});
  assert.equal(res.fromServiceWorker(), false, "RPC must reach hosted service");
  publicKey ||= (await res.request().allHeaders()).apikey;
  assert.ok(publicKey, "frontend must send the public API key");
  return await res.json();
}
async function act(p, action, trigger) {
  const resPromise = responseOf(p, action);
  const [state] = await Promise.all([resPromise, trigger()]);
  return state;
}
const stateWhen = (p, predicate, wait) => responseOf(p, "get", predicate, wait);
async function player(suffix) {
  const ctx = await browser.newContext({locale:"zh-CN",viewport:{width:1366,height:900}});
  const page = await ctx.newPage();
  const name = "QA-" + run + "-" + suffix;
  const p = {ctx,page,name,code:null};
  players.push(p);
  await ctx.addInitScript(() => {
    if (!localStorage.getItem("geonexus.settings.v1")) {
      localStorage.setItem("geonexus.settings.v1",JSON.stringify({lang:"zh",volume:0,muted:true,confetti:false,reducedMotion:true}));
    }
  });
  page.on("pageerror", e => pageErrors.push(name + ": " + e.message));
  const catalogPromise = responseOf(p, "catalog");
  await page.goto(url("/online"),{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"联机定位竞技场"}).waitFor();
  const catalog = await catalogPromise;
  assert.ok(catalog.capital >= 195 && catalog.street >= 50 && catalog.scenic >= 1000, "hosted catalogue is incomplete");
  await page.getByRole("textbox",{name:"公开昵称",exact:true}).fill(name);
  return p;
}
async function direct(p, action, payload) {
  // Negative/cleanup cases also use genuine browser fetch and the same public capability.
  return p.page.evaluate(async ({endpoint,key,action,payload}) => {
    const token = localStorage.getItem("geonexus.arena.token.v2");
    const r = await fetch(endpoint,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({p_action:action,p_token:token,p_payload:payload}),signal:AbortSignal.timeout(10_000)});
    return {status:r.status,body:await r.json()};
  },{endpoint,key:publicKey,action,payload});
}
async function denied(p, action, payload, message) {
  const res = await direct(p,action,payload);
  assert.ok(res.status >= 400 && res.status < 500, action + " must be rejected");
  assert.match(res.body.message, message);
}
async function create(p, mode, size) {
  await p.page.getByRole("button",{name:new RegExp(variants[mode])}).click();
  await p.page.getByLabel("对战人数").selectOption(String(size));
  const s = await act(p,"create",()=>p.page.getByRole("button",{name:/创建私人房间/}).click());
  assert.match(s.code,/^[A-F0-9]{6}$/);
  p.code = s.code; rooms.set(s.code, [p]);
  assert.equal(s.mode,mode); assert.equal(s.teamSize,size);
  assert.equal(s.publicRoom,false); assert.equal(s.ranked,false);
  assert.equal(me(s).host,true);
  await codeLocator(p).waitFor();
  assert.equal(await codeLocator(p).innerText(),s.code);
  return s;
}
async function join(p, code, invite = false) {
  if (invite) await p.page.goto(url("/online?room=" + code),{waitUntil:"domcontentloaded"});
  await p.page.getByRole("textbox",{name:"公开昵称",exact:true}).fill(p.name);
  if (invite) assert.equal(await p.page.getByLabel("房间码").inputValue(),code);
  else await p.page.getByLabel("房间码").fill(code);
  const s = await act(p,"join",()=>btn(p,"加入").click());
  p.code = code; rooms.get(code).push(p);
  assert.equal(s.code,code); assert.equal(me(s).name,p.name); assert.equal(me(s).host,false);
  await codeLocator(p).waitFor();
  return s;
}
async function fillAndStart(ps, mode) {
  const host = ps[0];
  const expected = ps.length;
  await Promise.all(ps.map(p=>p.page.waitForFunction(n=>document.querySelectorAll(".arena-slot:not(.empty)").length===n,expected)));
  const start = host.page.getByRole("button",{name:/开始比赛/});
  assert.equal(await start.isDisabled(),true);
  assert.equal(await ps[1].page.getByRole("button",{name:/开始比赛/}).count(),0);
  await denied(ps[1],"start",{code:host.code},/Only the host/);
  await denied(host,"start",{code:host.code},/full and ready/);
  await Promise.all(ps.map(p=>act(p,"ready",()=>btn(p,"准备").click())));
  await host.page.waitForFunction(()=>{const b=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("开始比赛"));return b&&!b.disabled});
  const polls = ps.slice(1).map(p=>stateWhen(p,s=>s.phase==="playing"&&s.round===1));
  const [first,...rest] = await Promise.all([act(host,"start",()=>start.click()),...polls]);
  const states = [first,...rest];
  checkPlaying(states,1,mode);
  return states;
}
function checkPlaying(states, round, mode) {
  assert.equal(new Set(states.map(s=>s.code)).size,1);
  assert.equal(new Set(states.map(s=>me(s).id)).size,states.length,"clients must have distinct member identities");
  const first = states[0];
  for(const s of states){
    assert.equal(s.phase,"playing"); assert.equal(s.round,round); assert.equal(s.mode,mode);
    assert.equal(s.members.length,states.length);
    assert.equal(s.members.filter(m=>m.me).length,1);
    assert.deepEqual(s.prompt,first.prompt,"every client receives the same prompt");
    assert.equal(s.prompt.target,null,"answer leaked before reveal");
    assert.equal(s.prompt.source,null);
    assert.equal(s.scores,null,"guesses leaked before reveal");
    for(const m of s.members) assert.deepEqual(Object.keys(m).sort(),["country","forfeited","host","id","locked","me","name","ready","team","total"].sort());
    if(mode==="capital") assert.ok(s.prompt.titleZh);
    else {
      assert.equal(s.prompt.titleEn,null); assert.equal(s.prompt.titleZh,null);
      assert.match(s.prompt.image,/^https:\/\/(upload|thumb)\.wikimedia\.org\//);
      assert.ok(s.prompt.author && s.prompt.license && s.prompt.licenseUrl);
    }
  }
}
async function mapMark(p, x) {
  // Genuine pointer event on the actual rendered map; no __gnMap or test-only pick hook.
  const map = p.page.getByRole("application",{name:"点击地图确认位置"});
  await map.waitFor();
  await p.page.locator(".arena-map .land").waitFor();
  const box = await map.boundingBox();
  assert.ok(box && box.width>50 && box.height>50);
  await map.click({position:{x:Math.round(box.width*x),y:Math.round(box.height*.51)}});
  await p.page.locator(".arena-pin.aim").waitFor();
  const confirm=btn(p,"确认定位");
  await p.page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent==="确认定位"&&!b.disabled));
  assert.equal(await confirm.isEnabled(),true);
}
async function pick(p) {
  const resPromise = p.page.waitForResponse(r=>isRpc(r,"pick"), {timeout});
  const [res] = await Promise.all([resPromise,btn(p,"确认定位").click()]);
  assert.ok(res.ok(),"real pick returned HTTP "+res.status());
  const payload = res.request().postDataJSON().p_payload;
  const s = await res.json();
  return {s,point:[payload.lon,payload.lat],id:me(s).id};
}
function expectedScore(point,target) {
  const rad = v=>v*Math.PI/180;
  const [lon,lat]=point, [tlon,tlat]=target;
  const h=Math.sin(rad(tlat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(tlat))*Math.sin(rad(tlon-lon)/2)**2;
  const d=2*6371.0088*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  return {d,score:d<=0.14916862?5000:Math.round(5000*Math.exp(-10*d/14916.862))};
}
function verifyReveal(states, picks, previous, round) {
  const first = states[0], totals=previous.slice();
  assert.equal(first.round,round); assert.equal(first.phase,"reveal");
  assert.equal(first.scores.length,states.length);
  assert.ok(Array.isArray(first.prompt.target) && first.prompt.target.length===2);
  for(const s of states){
    assert.equal(s.phase,"reveal"); assert.equal(s.round,round); assert.deepEqual(s.prompt,first.prompt);
    assert.deepEqual(s.scores,first.scores); assert.deepEqual(s.teamScores,first.teamScores);
  }
  for (const row of first.scores) {
    const submitted=picks.find(p=>p.id===row.id);
    if(!submitted){assert.equal(row.pick,null);assert.equal(row.distanceKm,null);assert.equal(row.score,0);}
    else {
      // PostgREST serializes double precision with small decimal rounding; preserve a tight angular tolerance.
      assert.ok(row.pick.every((v,i)=>Math.abs(v-submitted.point[i])<1e-10),"revealed coordinates must match the submitted point");
      const {d,score}=expectedScore(row.pick,first.prompt.target);
      assert.ok(Math.abs(d-row.distanceKm)<0.000001);
      assert.equal(row.score,score,"server score must match independent great-circle calculation");
    }
    totals[row.team]+=row.score;
  }
  assert.deepEqual(first.teamScores,totals);
  for (const team of [0,1]) assert.equal(first.members.filter(x=>x.team===team).reduce((n,x)=>n+x.total,0),totals[team]);
  return totals;
}
async function playRound(ps, round, previous, {expire=false,photo=false}={}) {
  await Promise.all(ps.map(p=>roundUI(p,round).waitFor()));
  if(photo) {
    // Check a real photo loaded, not just an <img> node. A failed external host is a test failure.
    await Promise.all(ps.map(p=>p.page.waitForFunction(()=>{
      const img=document.querySelector(".arena-photo img");return img?.complete && img.naturalWidth>0;
    },null,{timeout:30_000})));
  }
  await Promise.all(ps.map((p,i)=>mapMark(p,.40+i*.065)));
  const first = await pick(ps[0]);
  assert.equal(first.s.phase,"playing");
  assert.equal(first.s.prompt.target,null); assert.equal(first.s.scores,null);
  assert.deepEqual(first.s.teamScores,previous,"locked guesses must not alter visible score before reveal");
  const shortened=(Date.parse(first.s.deadline)-Date.parse(first.s.firstLockedAt))/1000;
  assert.ok(shortened>0 && shortened<=15.001,"server must give other players at most 15 seconds");
  const otherStates=await Promise.all(ps.slice(1).map(p=>stateWhen(p,s=>s.round===round&&s.phase==="playing"&&s.firstLockedAt!==null)));
  for(const s of otherStates) {
    assert.equal(s.deadline,first.s.deadline); assert.equal(s.prompt.target,null); assert.equal(s.scores,null);
    assert.deepEqual(s.teamScores,previous);
    assert.equal(s.members.find(m=>m.id===first.id).locked,true);
  }
  await Promise.all(ps.slice(1).map(p=>p.page.getByText("首人已锁定",{exact:true}).waitFor()));
  for(const p of ps.slice(1)) assert.ok(parseInt(await p.page.locator(".arena-timer b").innerText(),10)<=15);
  await btn(ps[0],"已锁定").waitFor();
  assert.equal(await btn(ps[0],"已锁定").isDisabled(),true);
  const revealPromises=ps.map(p=>stateWhen(p,s=>s.round===round&&s.phase==="reveal",35_000));
  const remaining=expire?[]:await Promise.all(ps.slice(1).map(p=>pick(p)));
  const revealed=await Promise.all(revealPromises);
  const totals=verifyReveal(revealed,[first,...remaining],previous,round);
  if(photo) for(const s of revealed) assert.match(s.prompt.source,/^https:\/\/commons\.wikimedia\.org\//);
  await Promise.all(ps.map(p=>p.page.waitForFunction(n=>document.querySelectorAll(".arena-reveal").length===n,ps.length,{timeout:5000})));
  for(const p of ps) assert.equal(await p.page.locator(".arena-reveal").count(),ps.length);
  if(expire){
    await denied(ps[1],"pick",{code:ps[1].code,round,lon:0,lat:0},/Round closed/);
    await ps[1].page.getByText("超时 / 未锁定",{exact:true}).waitFor();
  }
  log("round=" + round + " players=" + ps.length + " timer=" + shortened + "s score=" + totals.join(":")+(expire?" timeout=0":""));
  return {totals,revealed};
}
async function nextRound(ps, round, mode) {
  const states=await Promise.all(ps.map(p=>stateWhen(p,s=>s.round===round&&s.phase==="playing",35_000)));
  checkPlaying(states,round,mode);
  return states;
}
async function finish(ps, totals) {
  const states=await Promise.all(ps.map(p=>stateWhen(p,s=>s.phase==="finished",35_000)));
  for(let i=0;i<ps.length;i++){
    const p=ps[i],s=states[i],team=me(s).team;
    assert.deepEqual(s.teamScores,totals); assert.equal(s.winnerTeam,null);
    const name=totals[0]===totals[1]?"平局":totals[team]>totals[1-team]?"胜利":"惜败";
    await p.page.getByRole("heading",{name,exact:true}).waitFor();
    assert.deepEqual((await p.page.locator(".arena-final-score b").allTextContents()).map(Number),totals);
    await p.page.getByText("友谊赛不会计入国家榜。",{exact:true}).waitFor();
  }
}
async function reconnect(p, id) {
  await p.page.reload({waitUntil:"domcontentloaded"});
  await p.page.getByText("发现上次房间",{exact:false}).waitFor();
  const s=await act(p,"get",()=>btn(p,"恢复连接").click());
  assert.equal(me(s).id,id); assert.equal(me(s).name,p.name); assert.equal(s.code,p.code);
  return s;
}
async function leave(p) {
  p.page.once("dialog",d=>d.accept());
  const res=await act(p,"leave",()=>btn(p,"弃权退出").click());
  assert.equal(res.left,true);
  await p.page.getByRole("heading",{name:"联机定位竞技场"}).waitFor();
}
async function assertCasualNotRanked(p) {
  await p.page.goto(url("/arena-boards"),{waitUntil:"domcontentloaded"});
  // The real board response may be empty or already contain legitimate players.
  await p.page.getByRole("heading",{name:"国家榜 / 全球榜"}).waitFor();
  await p.page.waitForFunction(()=>document.querySelector(".arena-board")||document.body.innerText.includes("暂时还没有排位成绩"));
  const rows=await act(p,"board",()=>btn(p,"玩家榜").click());
  assert.ok(Array.isArray(rows));
  assert.ok(!rows.some(r=>typeof r.name==="string"&&r.name.startsWith("QA-"+run)));
  log("public leaderboard read successfully; no test nickname in ranked results");
}
// Exercise the deployed Pages bundle separately from this PR's local build.
// After Arena replaces /online, the original duel moves to /online-quiz.
async function productionDuel() {
  const root = "https://stepono927.github.io/stepOnO927-geo-nexus/#/";
  const contexts = await Promise.all([0,1].map(()=>browser.newContext({locale:"zh-CN",serviceWorkers:"block"})));
  try {
    const pages = await Promise.all(contexts.map(c=>c.newPage()));
    const [host,guest] = pages;
    await Promise.all(pages.map(async page=>{
      page.on("pageerror",e=>pageErrors.push(e.message));
      await page.goto(root+"online",{waitUntil:"domcontentloaded"});
      await page.locator(".online-lobby, .arena-page").first().waitFor();
      if (!await page.locator(".online-lobby").count()) await page.goto(root+"online-quiz");
      await page.locator(".online-lobby").waitFor();
      assert.equal(await page.locator("[data-act=online-toggle]").isChecked(),false);
    }));
    const types = host.locator(".ws-types input");
    for(let i=1;i<await types.count();i++) await types.nth(i).uncheck();
    await types.first().check();
    await host.click("[data-act=create]");
    const code = await host.locator(".room-code").innerText();
    assert.match(code,/^[A-Z0-9]{4,6}$/);
    await guest.fill("[data-act=code]",code);
    await guest.locator("form:has([data-act=code]) button").click();
    await Promise.all(pages.map(p=>p.locator("[data-opp]").waitFor()));
    for(let i=1;i<=10;i++) {
      await Promise.all(pages.map(async (page,index)=>{
        const ack=page.waitForResponse(r=>r.url()===endpoint.replace("gn_arena_action","duel_progress")
          && r.request().method()==="POST" && r.request().postDataJSON().p_i===i && r.ok());
        await page.locator(".cl-opt:not([disabled])").nth(index).click();
        await ack;
        await page.locator(".cl-feedback button.primary").click();
      }));
    }
    const totals = await Promise.all(pages.map(p=>p.locator("[data-duel-result] + p").innerText()));
    assert.equal(totals[0],totals[1]);
    assert.match(totals[0],/\d+\s*·.*\d+/);
    log("PASS GitHub Pages private duel, two isolated clients, 10 questions each, identical final scores");
  } finally {
    await Promise.all(contexts.map(c=>c.close()));
  }
}

try {
  await productionDuel();
  const a=await player("A"),b=await player("B"),outsider=await player("X");
  const sa=await create(a,"capital",1); log("capital room created");
  await denied(outsider,"get",{code:sa.code},/Not a room member/);
  const sb=await join(b,sa.code,true);
  assert.notEqual(me(sa).id,me(sb).id);
  // A third session cannot join a full private 1v1.
  await denied(outsider,"join",{code:sa.code,name:outsider.name},/Room is full/);
  await fillAndStart([a,b],"capital");
  const resumed=await reconnect(b,me(sb).id);
  assert.equal(resumed.phase,"playing");assert.equal(resumed.round,1);
  let totals=[0,0];
  for(let round=1;round<=5;round++){
    if(round>1) await nextRound([a,b],round,"capital");
    if(round===2){
      // A real transport outage while the first clock keeps running.
      await b.ctx.setOffline(true);
      try {await b.page.getByText("暂时断线；正在重新连接，服务器计时不会暂停。",{exact:true}).waitFor({timeout:12_000});}
      finally {await b.ctx.setOffline(false);}
      const online=await stateWhen(b,s=>s.phase==="playing"&&s.round===2);
      assert.equal(me(online).id,me(sb).id);
      await b.page.getByText("暂时断线；正在重新连接，服务器计时不会暂停。",{exact:true}).waitFor({state:"hidden"});
    }
    ({totals}=await playRound([a,b],round,totals,{expire:round===3}));
  }
  await finish([a,b],totals);
  log("PASS capital private 1v1, invite link, auth, reconnect, offline recovery, five rounds, real timeout, consistent final result");
  await assertCasualNotRanked(a);

  // Four independently created browser contexts; verify 2v2 team balancing and shared reveal.
  const four=await Promise.all(["C","D","E","F"].map(player));
  const c=await create(four[0],"scenic",2); log("scenic room created");
  for(const p of four.slice(1)) await join(p,c.code);
  const s4=await fillAndStart(four,"scenic");
  for(const s of s4) assert.deepEqual([0,1].map(t=>s.members.filter(m=>m.team===t).length),[2,2]);
  const result=await playRound(four,1,[0,0],{photo:true});
  await nextRound(four,2,"scenic");
  // One teammate leaving must not end the game; both leaving must award a win.
  const team0=s4.filter(s=>me(s).team===0).map(s=>me(s).id);
  const leaving=four.filter((p,i)=>team0.includes(me(s4[i]).id));
  const staying=four.filter(p=>!leaving.includes(p));
  await leave(leaving[0]);
  const afterOne=await stateWhen(staying[0],s=>s.members.some(m=>m.id===team0[0]&&m.forfeited));
  assert.equal(afterOne.phase,"playing");assert.equal(afterOne.winnerTeam,null);
  const winners=staying.map(p=>stateWhen(p,s=>s.phase==="finished"));
  await leave(leaving[1]);
  for(const s of await Promise.all(winners)){assert.equal(s.winnerTeam,1);assert.deepEqual(s.teamScores,result.totals);}
  await Promise.all(staying.map(p=>p.page.getByRole("heading",{name:"胜利",exact:true}).waitFor()));
  log("PASS scenic 2v2, actual decoded photos, four picks, team totals, individual and team forfeit");

  const u=await player("G"),v=await player("H");
  const st=await create(u,"street",1); log("street room created");
  await join(v,st.code);
  await fillAndStart([u,v],"street");
  await playRound([u,v],1,[0,0],{photo:true});
  await nextRound([u,v],2,"street");
  const finished=stateWhen(v,s=>s.phase==="finished");
  await leave(u);
  assert.equal((await finished).winnerTeam,1);
  await v.page.getByRole("heading",{name:"胜利",exact:true}).waitFor();
  log("PASS street photo, reveal attribution and forfeit");
  assert.deepEqual(pageErrors,[]);
  log("PASS all real multiplayer acceptance checks");
} catch (error) {
  // Room codes and QA nicknames are enough to diagnose; never dump private capabilities.
  console.error("LIVE acceptance failed; QA run",run,"rooms",[...rooms.keys()].join(","));
  throw error;
} finally {
  // Best-effort forfeit/cancel only our own named, private test rooms, including on failure.
  // No public rankings are written. Room state remains subject to the normal six-hour expiry.
  for(const [code, members] of rooms){
    for(const p of members) {
      try {await p.ctx.setOffline(false); await direct(p,"leave",{code});}
      catch { /* a closed/offline client will expire normally */ }
    }
  }
  await Promise.all(players.map(p=>p.ctx.close()));
  await browser.close();
}
