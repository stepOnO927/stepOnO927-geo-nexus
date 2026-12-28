// Isolated browser integration test: mock only the RPC transport, exercise the actual UI.
// Live database transactions are tested independently in tests/arena_db.sql.
import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.argv[2]||"http://localhost:8765/";
const browser=await chromium.launch({headless:true});
const contexts=[],errors=[];
const stamp=()=>new Date().toISOString();
let room=null;
const catalogue={capital:195,street:202,scenic:1068};
function snapshot(token){
 return {...room,serverNow:stamp(),members:room.members.map(m=>({id:m.id,name:m.name,country:m.country||null,team:m.team,ready:m.ready,host:m.host,me:m.token===token,locked:m.locked,forfeited:false,total:m.total}))};
}
function request(action,token,p){
 if(action==="catalog")return catalogue;
 if(action==="board")return p.kind==="country"?[{country:"CHN",zh:"中国",en:"China",games:1,wins:1,accuracy:90,points:22500}]:[];
 if(action==="create"||action==="quick"&&!room){
  room={code:"ABC123",mode:p.mode,phase:"lobby",teamSize:p.teamSize,rounds:p.rounds,round:1,seconds:p.seconds,ranked:p.ranked,publicRoom:action==="quick",winnerTeam:null,deadline:null,revealUntil:null,firstLockedAt:null,prompt:null,scores:null,teamScores:[0,0],members:[{token,id:"host",name:p.name,team:0,host:true,ready:false,locked:false,total:0}]};
  return snapshot(token);
 }
 if(action==="join"||action==="quick"){
  if(!room.members.some(m=>m.token===token))room.members.push({token,id:"p"+room.members.length,name:p.name,team:room.members.length%2,host:false,ready:false,locked:false,total:0});
 }else if(action==="ready"){room.members.find(m=>m.token===token).ready=p.ready;}
 else if(action==="start"){
  room.phase="playing";room.deadline=new Date(Date.now()+90000).toISOString();
  room.prompt={mode:room.mode,titleZh:room.mode==="capital"?"巴黎":null,titleEn:room.mode==="capital"?"Paris":null,image:room.mode==="capital"?null:"https://thumb.wikimedia.org/test/arena.jpg",author:room.mode==="capital"?null:"Test mock photographer",license:room.mode==="capital"?null:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/",source:null,target:null};
 }else if(action==="pick"){
  const m=room.members.find(m=>m.token===token);m.locked=true;m.pick=[p.lon,p.lat];
  if(!room.firstLockedAt){room.firstLockedAt=stamp();room.deadline=new Date(Date.now()+15000).toISOString()}
  if(room.members.every(m=>m.locked)){
   room.phase="reveal";room.revealUntil=new Date(Date.now()+8000).toISOString();room.prompt.target=[2.35,48.85];
   room.prompt.titleZh="巴黎";room.prompt.titleEn="Paris";room.prompt.source="https://commons.wikimedia.org/wiki/File:Mock";
   room.scores=room.members.map(m=>({id:m.id,name:m.name,team:m.team,pick:m.pick,distanceKm:m.team===0?0:500,score:m.team===0?5000:3576}));
   room.teamScores=[room.teamSize*5000,room.teamSize*3576];room.members.forEach(m=>m.total=m.team===0?5000:3576);
  }
 }else if(action==="leave"){return {left:true}}
 return snapshot(token);
}
async function player(name){
 const ctx=await browser.newContext({locale:"zh-CN",viewport:{width:1366,height:900}});contexts.push(ctx);
 await ctx.addInitScript(()=>{localStorage.setItem("geonexus.e2e","1");localStorage.setItem("geonexus.settings.v1",JSON.stringify({lang:"zh",volume:0,muted:true,confetti:false,reducedMotion:true}));});
 await ctx.route("**/rest/v1/rpc/gn_arena_action",async route=>{
  const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"apikey,content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
  if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
  const {p_action,p_token,p_payload}=route.request().postDataJSON();
  try{await route.fulfill({status:200,headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(request(p_action,p_token,p_payload))});}
  catch(e){await route.fulfill({status:400,headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({message:String(e)})});}
 });
 await ctx.route("https://thumb.wikimedia.org/test/arena.jpg",r=>r.fulfill({status:200,contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800"><rect width="1280" height="800" fill="green"/></svg>'}));
 const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
 await p.goto(base+"#/online");await p.getByRole("heading",{name:"联机定位竞技场"}).waitFor();
 await p.getByRole("textbox",{name:"公开昵称",exact:true}).fill(name);
 return p;
}
async function ready(p){await p.getByRole("button",{name:"准备",exact:true}).click()}
async function doPick(p,point){
 await p.waitForFunction(()=>typeof window.__gnMap?.pick==="function");
 await p.evaluate(ll=>window.__gnMap.pick(ll),point);
 await p.getByRole("button",{name:"确认定位"}).click();
}
try{
 const a=await player("A"),b=await player("B");
 await a.getByRole("button",{name:"创建私人房间"}).click();await a.getByText("ABC123",{exact:true}).waitFor();
 await b.getByLabel("房间码").fill("ABC123");await b.getByRole("button",{name:"加入",exact:true}).click();await b.getByText("ABC123",{exact:true}).waitFor();
 await ready(a);await ready(b);
 const start=a.getByRole("button",{name:"开始比赛"});await start.waitFor();await start.click();
 await a.getByRole("heading",{name:"巴黎"}).waitFor();await b.getByRole("heading",{name:"巴黎"}).waitFor();
 await doPick(a,[2.35,48.85]);await b.getByText("首人已锁定",{exact:true}).waitFor();
 assert.ok(Number((await b.locator(".arena-timer b").innerText()).replace("s",""))<=15);
 await doPick(b,[10,48]);await a.locator(".arena-reveals").waitFor();
 assert.match(await a.locator(".arena-reveals").innerText(),/5000 \/ 5000/);
 await a.goto(base+"#/arena-boards");await a.getByRole("heading",{name:"国家榜 / 全球榜"}).waitFor();
 await a.getByText("中国",{exact:true}).waitFor();assert.match(await a.locator(".arena-board").innerText(),/22,500|22500/);
 console.log("PASS 1v1 lobby, 15-second lock, reveal, country rankings");
 await Promise.all([a.context().close(),b.context().close()]);
 room=null;
 const p=[await player("C"),await player("D"),await player("E"),await player("F")];
 await p[0].getByRole("button",{name:/绝美风景寻址/}).click();
 await p[0].getByLabel("对战人数").selectOption("2");
 await p[0].getByRole("button",{name:"公开快速匹配"}).click();
 for(const guest of p.slice(1)){
   await guest.getByRole("button",{name:/绝美风景寻址/}).click();
   await guest.getByLabel("对战人数").selectOption("2");
   await guest.getByRole("button",{name:"公开快速匹配"}).click();
 }
 await p[0].waitForFunction(()=>document.querySelectorAll(".arena-slot:not(.empty)").length===4);
 for(const page of p)await ready(page);
 await p[0].getByRole("button",{name:"开始比赛"}).click();
 for(const page of p)await page.locator(".arena-photo img").waitFor();
 await doPick(p[0],[2.35,48.85]);await p[3].getByText("首人已锁定",{exact:true}).waitFor();
 for(const page of p.slice(1))await doPick(page,[10,48]);
 await p[0].waitForFunction(()=>document.querySelectorAll(".arena-reveal").length===4);
 assert.match(await p[0].locator(".arena-reveals").innerText(),/5000 \/ 5000/);
 assert.deepEqual(errors,[]);
 console.log("PASS 2v2 public matchmaking, photo prompt, four-pick reveal");
}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close()}
