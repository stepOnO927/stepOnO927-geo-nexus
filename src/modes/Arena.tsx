import React,{useEffect,useMemo,useRef,useState} from "react";
import { TopBar,useLang,Loading } from "../ui/common";
import { MapView,type MapCtx } from "../ui/MapView";
import { useLand } from "../ui/useData";
import { BY_ID,META } from "../core/data";
import type { LonLat } from "../core/geo";
import { navigate } from "../router";
import { arenaAction, arenaModeReady, arenaProfile, arenaTimeLeft, arenaResult, storeArenaProfile, savedArenaRoom, saveArenaRoom, type ArenaMode,type ArenaState,type ArenaCatalog,type ArenaBoardRow } from "../core/arena";
const MODES: ArenaMode[]=["capital","street","scenic"];
const MODE_LABEL:Record<ArenaMode,[string,string]>={capital:["首都定位对决","CAPITAL DUEL"],street:["街景寻址","STREET FINDER"],scenic:["绝美风景寻址","SCENIC WORLD"]};
const MAX_SCORES=5000;
const TEAMS=[["蓝队","BLUE"],["红队","RED"]] as const;
const msg=(e:unknown)=>e instanceof Error?e.message:String(e);
function CountrySelect({value,onChange}:{value:string;onChange:(v:string)=>void}){const {L,lang}=useLang();const cs=useMemo(()=>(META?.countries||[]).slice().sort((a,b)=>(lang==="zh"?a.zh:a.en).localeCompare(lang==="zh"?b.zh:b.en)),[lang]);return <select value={value} onChange={e=>onChange(e.target.value)} aria-label={L("国家/地区","Country or region")}><option value="">{L("不公开国家/地区","No country / region")}</option>{cs.map(c=><option key={c.id} value={c.id}>{lang==="zh"?c.zh:c.en}</option>)}</select>}
function CountryName({id}:{id:string|null}){const {lang}=useLang();const c=id?BY_ID[id]:null;return <>{c?(lang==="zh"?c.zh:c.en):"—"}</>}
function ModeName({mode}:{mode:ArenaMode}){const {L}=useLang();return <>{L(...MODE_LABEL[mode])}</>}
const makeLink=(code:string)=>location.origin+location.pathname+"#/online?room="+encodeURIComponent(code);

export default function Arena({invite=""}:{invite?:string}){
  const {L}=useLang(),[profile,setProfile]=useState(arenaProfile),[room,setRoom]=useState<ArenaState|null>(null);
  const [catalog,setCatalog]=useState<ArenaCatalog|null>(null),[err,setErr]=useState(""),[busy,setBusy]=useState(false);
  const [mode,setMode]=useState<ArenaMode>("capital"),[size,setSize]=useState(1),[rounds,setRounds]=useState(5),[seconds,setSeconds]=useState(90);
  const [ranked,setRanked]=useState(false),[joinCode,setJoinCode]=useState(invite.toUpperCase()),[resume,setResume]=useState(savedArenaRoom),[copied,setCopied]=useState(false);
  const [offset,setOffset]=useState(0),[now,setNow]=useState(Date.now()),[connected,setConnected]=useState(true);
  const latest=useRef<ArenaState|null>(null),busyRef=useRef(false),mounted=useRef(true);
  function accept(st:ArenaState,receivedAt=Date.now()){
    if(!mounted.current)return;
    if(latest.current&&latest.current.code===st.code&&Date.parse(st.serverNow)<Date.parse(latest.current.serverNow))return;
    latest.current=st;setRoom(st);setOffset(Date.parse(st.serverNow)-receivedAt);setConnected(true);
    if(st.phase!=="finished"&&st.phase!=="cancelled"){saveArenaRoom(st.code);setResume(st.code);}else{saveArenaRoom("");setResume("");}
  }
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
  useEffect(()=>{let stop=false;const run=()=>arenaAction<ArenaCatalog>("catalog").then(c=>{if(!stop){setCatalog(c);setConnected(true)}}).catch(e=>{if(!stop){setErr(msg(e));setConnected(false)}});run();const id=setInterval(run,20000);return()=>{stop=true;clearInterval(id)}},[]);
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),150);return()=>clearInterval(id)},[]);
  async function request(action:string,payload:Record<string,unknown>={}){
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setErr("");
    try{const st=await arenaAction<ArenaState>(action,payload);if(action==="leave"){latest.current=null;setRoom(null);saveArenaRoom("");setResume("");}else accept(st);}
    catch(e){setErr(msg(e));}
    finally{busyRef.current=false;setBusy(false)}
  }
  const currentCode=room?.code;
  const phase=room?.phase;
  useEffect(()=>{
    if(!currentCode||phase==="finished"||phase==="cancelled")return;
    let stopped=false,polling=false;
    async function poll(){
      if(polling||busyRef.current||stopped)return;polling=true;
      try{const st=await arenaAction<ArenaState>("get",{code:currentCode});if(!stopped&&!busyRef.current){accept(st);setConnected(true);setErr("");}}
      catch(e){if(!stopped){setConnected(false);setErr(msg(e));}}
      finally{polling=false;}
    }
    const int=setInterval(poll,700);return()=>{stopped=true;clearInterval(int)};
  },[currentCode,phase]);
  function identity(){const p=storeArenaProfile(profile.name,profile.country);setProfile(p);return p}
  function clearRoom(){latest.current=null;setRoom(null);setErr("");setCopied(false);saveArenaRoom("");setResume("")}
  function copyInvite(){if(!room)return;navigator.clipboard?.writeText(makeLink(room.code)).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),2200)}).catch(()=>setErr(L("请手动复制房间码","Copy the room code manually")))}
  const warning=err?<p className="arena-error" role="alert">{err}</p>:null;
  if(!room)return <div className="screen"><TopBar code="NET" title="GEO//ARENA"/><div className="arena-page">
    <div className="arena-heading"><div><h1>{L("联机定位竞技场","ONLINE LOCATION ARENA")}</h1><p>{L("每回合 5000 分 · 全球真实定位 · 首人锁定后最多 15 秒","5,000 points per round · Real locations · First lock gives others at most 15s")}</p></div><button className="btn" onClick={()=>navigate("/arena-boards")}>{L("国家榜 / 全球榜","Country / global ranks")} ↗</button></div>
    {!connected&&<p className="arena-error">{L("服务器连接中断。请检查网络或稍后重试。","Server connection unavailable. Check your network and retry.")}</p>}
    <section className="arena-panel"><h2>{L("玩家资料","PLAYER PROFILE")}</h2><div className="arena-form">
      <label>{L("公开昵称","Nickname")}<input maxLength={20} value={profile.name} placeholder="Player" onChange={e=>setProfile(p=>({...p,name:e.target.value}))}/></label>
      <label>{L("参赛地区（自选）","Represented country (optional)")}<CountrySelect value={profile.country} onChange={country=>setProfile(p=>({...p,country}))}/></label>
    </div><label className="arena-checkbox"><input type="checkbox" checked={ranked} onChange={e=>setRanked(e.target.checked)}/>{L("参加公开积分榜：同意公开昵称、所选国家及本场成绩（不上传其他存档）。","Join public rankings: publish nickname, chosen country and match score only.")}</label></section>
    {resume&&<div className="arena-resume"><b>{L("发现上次房间","Previous room")}: {resume}</b><button className="btn primary" disabled={busy} onClick={()=>request("get",{code:resume})}>{L("恢复连接","RECONNECT")}</button><button className="btn ghost" disabled={busy} onClick={()=>request("leave",{code:resume})}>{L("退出旧房间","LEAVE")}</button></div>}
    <section className="arena-panel"><h2>{L("选择竞技模式","SELECT MATCH MODE")}</h2>
      <div className="arena-mode-grid">{MODES.map(m=><button key={m} className={"arena-mode "+(mode===m?"selected":"")} onClick={()=>setMode(m)}><b><ModeName mode={m}/></b><span>{m==="capital"?L("找到指定首都","Pin the named capital"):m==="street"?L("根据真实街道照片定位","Locate a real street photograph"):L("根据摄影精选找地点","Find a curated landscape")}</span><small>{catalog?m==="scenic"?catalog[m]+"/1000":catalog[m]+L(" 个地点"," locations"):L("检查题库中…","Checking catalogue…")}{catalog&&!arenaModeReady(catalog,m,rounds)?L(" · 尚未就绪"," · not ready"):""}</small></button>)}</div>
      <div className="arena-form">
        <label>{L("对战人数","TEAM SIZE")}<select value={size} onChange={e=>setSize(+e.target.value)}><option value={1}>1 vs 1</option><option value={2}>2 vs 2</option></select></label>
        <label>{L("回合数","ROUNDS")}<select value={rounds} onChange={e=>setRounds(+e.target.value)}>{[5,10,20].map(n=><option key={n}>{n}</option>)}</select></label>
        <label>{L("每轮初始限时","INITIAL TIME")}<select value={seconds} onChange={e=>setSeconds(+e.target.value)}>{[60,90,120].map(n=><option key={n}>{n}</option>)}</select></label>
      </div>
      <div className="row wrap"><button className="btn primary big" disabled={busy||!arenaModeReady(catalog,mode,rounds)} onClick={()=>request("create",{...identity(),mode,teamSize:size,rounds,seconds,ranked})}>{busy?L("连接中…","CONNECTING…"):L("创建私人房间","CREATE PRIVATE ROOM")} ▸</button><button className="btn big" disabled={busy||!arenaModeReady(catalog,mode,rounds)} onClick={()=>request("quick",{...identity(),mode,teamSize:size,rounds,seconds,ranked})}>{L("公开快速匹配","QUICK MATCH")}</button></div>
    </section>
    <section className="arena-panel"><h2>{L("加入朋友房间","JOIN A FRIEND")}</h2><form className="row wrap" onSubmit={e=>{e.preventDefault();request("join",{...identity(),code:joinCode,rankedConsent:ranked})}}><input aria-label={L("房间码","Room code")} value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g,"").slice(0,6))} placeholder="A1B2C3" maxLength={6}/><button className="btn primary" disabled={busy||joinCode.length!==6}>{L("加入","JOIN")}</button></form>
    <p className="fine">{L("排位房间需要先勾选公开积分榜同意项。","Ranked rooms require consent to public rankings.")}</p></section>
    {warning}<button className="btn ghost" onClick={()=>navigate("/online-quiz")}>{L("原版在线知识对战（选择题）","Legacy online quiz duels")} ↗</button>
  </div></div>;
  const me=room.members.find(x=>x.me),teams=[0,1].map(t=>room.members.filter(x=>x.team===t));
  const allReady=room.members.length===room.teamSize*2&&room.members.every(x=>x.ready)&&teams.every(t=>t.length===room.teamSize);
  if(room.phase==="cancelled")return <div className="screen"><TopBar code="NET" title="GEO//ARENA"/><div className="arena-page"><h1>{L("房主已关闭房间","Room closed by host")}</h1><button className="btn" onClick={clearRoom}>{L("返回大厅","BACK")}</button></div></div>;
  if(room.phase==="lobby")return <div className="screen"><TopBar code="NET" title="GEO//ARENA"/><div className="arena-page">
    <div className="arena-heading"><div><h1>{room.teamSize}V{room.teamSize} · <ModeName mode={room.mode}/></h1><p>{room.rounds} {L("回合","rounds")} · {room.seconds}s · {(room.ranked?L("排位房间","Ranked"):L("友谊赛","Casual"))+" · "+(room.publicRoom?L("公开匹配","Public matchmaking"):L("私人房间","Private room"))}</p></div><div className="arena-code"><small>{L("房间码","ROOM CODE")}</small><b>{room.code}</b><button className="btn sm" onClick={copyInvite}>{copied?L("已复制","COPIED"):L("复制邀请链接","COPY INVITE")}</button></div></div>
    <div className="arena-teams">{teams.map((members,i)=><section className={"arena-team team-"+i} key={i}><h2>{L(...TEAMS[i])} <small>{members.length}/{room.teamSize}</small></h2>
      {Array.from({length:room.teamSize},(_,index)=>{const p=members[index];return p?<div className="arena-slot" key={p.id}><span>{p.name}{p.host?" ♛":""}{p.me?L(" (你)"," (you)"):""}</span><small><CountryName id={p.country}/> · {p.ready?L("已准备","READY"):L("未准备","NOT READY")}</small></div>:<div className="arena-slot empty" key={"open:"+index}>{L("等待玩家","Waiting for player…")}</div>})}
      <button className="btn" disabled={busy||me?.team===i||members.length>=room.teamSize} onClick={()=>request("team",{code:room.code,team:i})}>{L("加入此队","SWITCH TO TEAM")}</button></section>)}</div>
    <div className="row wrap"><button className="btn primary big" disabled={busy} onClick={()=>request("ready",{code:room.code,ready:!me?.ready})}>{me?.ready?L("取消准备","UNREADY"):L("准备","READY")}</button>
      {me?.host&&<button className="btn big" disabled={busy||!allReady} onClick={()=>request("start",{code:room.code})}>{L("开始比赛","START MATCH")} ▸</button>}
      <button className="btn ghost" disabled={busy} onClick={()=>request("leave",{code:room.code})}>{L("离开房间","LEAVE")}</button></div>
    <p className="fine">{L("所有席位坐满且全员准备，房主才能开始。分享房间码即可在不同设备上加入。","Fill both teams and ready up. The host starts once everybody is ready.")}</p>{warning}
  </div></div>;
  if(room.phase==="finished"){const verdict=arenaResult(room.teamScores,me?.team||0,room.winnerTeam);return <div className="screen"><TopBar code="NET" title="GEO//ARENA"/><div className="arena-page">
    <div className="arena-final"><h1>{verdict==="win"?L("胜利","VICTORY"):verdict==="loss"?L("惜败","DEFEAT"):L("平局","DRAW")}</h1><p><ModeName mode={room.mode}/> · {room.rounds} {L("回合","rounds")}</p><div className="arena-final-score"><b>{room.teamScores[0]}</b><span>:</span><b>{room.teamScores[1]}</b></div><small>{room.winnerTeam!==null?L("比赛因一支队伍全部弃权结束","Match ended by team forfeit"):L("每队理论满分","Maximum per team")+" "+room.rounds*room.teamSize*MAX_SCORES}</small></div>
    <div className="arena-teams">{teams.map((members,i)=><section className={"arena-team team-"+i} key={i}><h2>{L(...TEAMS[i])}</h2>{members.map(p=><div className="arena-slot" key={p.id}><span>{p.name}</span><b>{p.total}</b></div>)}</section>)}</div>
    <p className="fine">{room.ranked?L("本场已由服务器记录至公开排行榜。","This ranked match is recorded by the server."):L("友谊赛不会计入国家榜。","Casual room scores are not added to rankings.")}</p><div className="row wrap"><button className="btn primary" onClick={clearRoom}>{L("返回大厅","PLAY AGAIN")}</button><button className="btn" onClick={()=>navigate("/arena-boards")}>{L("查看国家榜","VIEW RANKS")}</button></div>
  </div></div>}
  const countdown=arenaTimeLeft(room.phase==="reveal"?room.revealUntil:room.deadline,offset,now);
  return <ArenaMatch room={room} countdown={countdown} busy={busy} connected={connected} error={warning} leave={()=>{if(window.confirm(L("确定退出？你将被记为弃权。","Leave and forfeit your place?")))request("leave",{code:room.code})}} submit={ll=>request("pick",{code:room.code,round:room.round,lon:ll[0],lat:ll[1]})}/>;
}

function ArenaMatch({room,countdown,busy,connected,error,leave,submit}:{room:ArenaState;countdown:number;busy:boolean;connected:boolean;error:React.ReactNode;leave:()=>void;submit:(ll:LonLat)=>void}){
  const {L,lang}=useLang(),data=useLand(),[mark,setMark]=useState<LonLat|null>(null),[imgErr,setImgErr]=useState(false);
  const [showImage,setShowImage]=useState(true),[photoZoom,setPhotoZoom]=useState(1);
  const me=room.members.find(x=>x.me),reveal=room.phase==="reveal",prompt=room.prompt;
  const sphere=useMemo(()=>({type:"Sphere"}),[]);
  useEffect(()=>{setMark(null);setImgErr(false);setShowImage(true);setPhotoZoom(1)},[room.round]);
  const focus=useMemo(()=>reveal&&prompt?.target?{type:"MultiPoint",coordinates:[prompt.target,...(room.scores||[]).flatMap(s=>s.pick?[s.pick]:[]),[prompt.target[0]-1,prompt.target[1]-0.8],[prompt.target[0]+1,prompt.target[1]+0.8]]}:null,[reveal,room.round,prompt?.target?.join(","),room.scores?.map(x=>x.pick?.join(",")).join(";")]);
  const canPick=!reveal&&!me?.locked&&!me?.forfeited&&!busy&&countdown>0&&connected;
  if(!data||!prompt)return <><TopBar code="NET" title="GEO//ARENA"/><Loading/></>;
  return <div className="screen arena-match"><TopBar code="NET" title={room.code+" · "+room.teamSize+"V"+room.teamSize}/>
    <div className="arena-match-top"><div className="arena-side team-0"><b>{room.teamScores[0]}</b>{room.members.filter(x=>x.team===0).map(p=><small key={p.id}>{p.name} {p.forfeited?L("弃权","FF"):p.locked?"✓":"…"} {p.total}</small>)}</div>
      <div className={"arena-timer "+(!reveal&&countdown<=15?"urgent":"")}><small>{L("回合","ROUND")} {room.round}/{room.rounds}</small><b>{countdown}s</b><small>{reveal?L("下一轮","NEXT ROUND"):room.firstLockedAt?L("首人已锁定","FIRST LOCK"):L("定位中","LOCATING")}</small></div>
      <div className="arena-side team-1"><b>{room.teamScores[1]}</b>{room.members.filter(x=>x.team===1).map(p=><small key={p.id}>{p.name} {p.forfeited?L("弃权","FF"):p.locked?"✓":"…"} {p.total}</small>)}</div></div>
    {room.mode==="capital"?<div className="arena-prompt"><small>{L("寻找这座首都","FIND THIS CAPITAL")}</small><h1>{lang==="zh"?prompt.titleZh:prompt.titleEn}</h1></div>:<div className="arena-prompt"><div className="row wrap"><b><ModeName mode={room.mode}/></b><button className="btn sm" onClick={()=>setShowImage(x=>!x)}>{showImage?L("收起照片","HIDE PHOTO"):L("展开照片","SHOW PHOTO")}</button>{showImage&&<><button className="btn sm" disabled={photoZoom<=1} onClick={()=>setPhotoZoom(z=>Math.max(1,z-0.5))}>−</button><button className="btn sm" disabled={photoZoom>=3} onClick={()=>setPhotoZoom(z=>Math.min(3,z+0.5))}>+</button><span className="mono">{photoZoom}×</span></>}</div>{reveal&&<h2>{lang==="zh"?prompt.titleZh:prompt.titleEn}</h2>}</div>}
    <div className={"arena-game-grid "+(room.mode!=="capital"&&showImage?"with-photo":"")}>
      {room.mode!=="capital"&&showImage&&<figure className="arena-photo">{imgErr?<div className="arena-photo-error"><p>{L("照片加载失败。可以重试，无法定位可等待本轮结束。","Image failed. Retry or wait for the round to end.")}</p><button className="btn" onClick={()=>setImgErr(false)}>{L("重试","RETRY")}</button></div>:<div className={"arena-photo-window "+(photoZoom>1?"zoomed":"")}><img key={room.round} style={{width:photoZoom*100+"%"}} src={prompt.image||""} alt={L("定位题照片","Location photograph")} onError={()=>setImgErr(true)} referrerPolicy="no-referrer"/></div>}<figcaption>{prompt.author} · {prompt.licenseUrl?<a href={prompt.licenseUrl} target="_blank" rel="noreferrer">{prompt.license}</a>:prompt.license}{reveal&&prompt.source&&<> · <a href={prompt.source} target="_blank" rel="noreferrer">{L("图片来源","Source")}</a></>}</figcaption></figure>}
      <div className="arena-map"><MapView fitTo={sphere} rotate={[-11,0]} maxZoom={1200} onPick={ll=>canPick&&setMark(ll)} crosshair resetKey={room.round} focus={focus} ariaLabel={L("点击地图确认位置","Place your location on the map")}>
        {ctx=><ArenaLayer ctx={ctx} land={data.land} mark={mark} room={room}/>}
      </MapView></div>
    </div>
    {!connected&&<p className="arena-error">{L("暂时断线；正在重新连接，服务器计时不会暂停。","Disconnected; reconnecting. The server timer continues.")}</p>}{error}
    {reveal?<div className="arena-reveals">{(room.scores||[]).map(p=><div className={"arena-reveal team-"+p.team} key={p.id}><span>{p.name}</span><b>{p.score} / 5000</b><small>{p.distanceKm===null?L("超时 / 未锁定","No guess"):p.distanceKm<1?(p.distanceKm*1000).toFixed(1)+" m":p.distanceKm.toFixed(1)+" km"}</small></div>)}</div>:
    <div className="arena-confirm"><span>{me?.forfeited?L("你已弃权","You forfeited"):me?.locked?L("已锁定，等待其他玩家…","Location locked — waiting for others…"):mark?L("已放置标记，可以确认","Marker placed — ready to lock"):L("先点击地图放置你的标记","Place a marker on the map")}</span><button className="btn primary big" disabled={!mark||!canPick} onClick={()=>mark&&submit(mark)}>{me?.locked?L("已锁定","LOCKED"):busy?L("提交中…","SUBMITTING…"):L("确认定位","LOCK GUESS")}</button><button className="btn ghost" disabled={busy||me?.forfeited} onClick={leave}>{L("弃权退出","FORFEIT")}</button></div>}
  </div>;
}
function ArenaLayer({ctx,land,mark,room}:{ctx:MapCtx;land:any;mark:LonLat|null;room:ArenaState}){
  const ld=useMemo(()=>ctx.path(land),[ctx.key,land]),sp=useMemo(()=>ctx.path({type:"Sphere"}),[ctx.key]);
  const reveal=room.phase==="reveal",target=reveal?room.prompt?.target:null;
  const pin=(ll:LonLat,cls:string,key:string)=>{const p=ctx.proj(ll);if(!p)return null;return <g key={key} className={"arena-pin "+cls} transform={"translate("+p[0]+","+p[1]+") scale("+1/ctx.k+")"}><circle r="9"/><circle r="3"/></g>};
  return <g><path d={sp} className="sphere"/><path d={ld} className="land"/>
    {reveal&&target&&room.scores?.map(p=>p.pick?<g key={p.id}><path className={"arena-distance team-"+p.team} d={ctx.path({type:"LineString",coordinates:[p.pick,target]})}/>{pin(p.pick,"team-"+p.team,p.id)}</g>:null)}
    {target&&pin(target,"target","answer")}{!reveal&&mark&&pin(mark,"aim","me")}
  </g>;
}

export function ArenaBoards(){
  const {L,lang}=useLang(),[kind,setKind]=useState<"country"|"player">("country"),[mode,setMode]=useState<ArenaMode|"all">("all"),[country,setCountry]=useState(""),[rows,setRows]=useState<ArenaBoardRow[]|null>(null),[error,setError]=useState("");
  useEffect(()=>{let live=true;setRows(null);setError("");arenaAction<ArenaBoardRow[]>("board",{kind,mode,country:kind==="player"?country:""}).then(r=>live&&setRows(r)).catch(e=>live&&setError(msg(e)));return()=>{live=false}},[kind,mode,country]);
  return <div className="screen"><TopBar code="RANK" title={L("定位竞技排行榜","ARENA RANKINGS")}/><div className="arena-page">
    <div className="arena-heading"><div><h1>{L("国家榜 / 全球榜","COUNTRY & GLOBAL RANKINGS")}</h1><p>{L("仅统计真实玩家完成的排位定位比赛。按累计得分排序，显示胜场与平均得分率。","Completed ranked location matches only. Ranked by accumulated points with wins and average score rate.")}</p></div><button className="btn" onClick={()=>navigate("/online")}>{L("开始对战","PLAY ARENA")}</button></div>
    <div className="row wrap"><button className={"btn "+(kind==="country"?"primary":"")} onClick={()=>setKind("country")}>{L("国家榜","COUNTRIES")}</button><button className={"btn "+(kind==="player"?"primary":"")} onClick={()=>setKind("player")}>{L("玩家榜","PLAYERS")}</button><select aria-label={L("模式","Mode")} value={mode} onChange={e=>setMode(e.target.value as ArenaMode|"all")}><option value="all">{L("全部模式","ALL MODES")}</option>{MODES.map(m=><option key={m} value={m}>{L(...MODE_LABEL[m])}</option>)}</select>{kind==="player"&&<CountrySelect value={country} onChange={setCountry}/>}</div>
    {error?<p className="arena-error">{error}</p>:rows===null?<Loading/>:rows.length===0?<p className="arena-panel">{L("暂时还没有排位成绩。创建排位房间并完成一场比赛后就会出现。","No ranked results yet. Finish a ranked room to populate the board.")}</p>:<div className="arena-board-scroll"><table className="arena-board"><thead><tr><th>#</th><th>{kind==="country"?L("国家","COUNTRY"):L("玩家","PLAYER")}</th>{kind==="player"&&<th>{L("国家","COUNTRY")}</th>}<th>{L("参赛人次","PLAYER GAMES")}</th><th>{L("胜场","WINS")}</th><th>{L("平均分率","AVG SCORE")}</th><th>{L("总积分","POINTS")}</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td>{i+1}</td><td><b>{kind==="country"?(lang==="zh"?r.zh:r.en):r.name}</b></td>{kind==="player"&&<td><CountryName id={r.country}/></td>}<td>{r.games}</td><td>{r.wins}</td><td>{Number(r.accuracy).toFixed(1)}%</td><td><b>{Number(r.points).toLocaleString()}</b></td></tr>)}</tbody></table></div>}
    <p className="fine">{L("国家归属由玩家自己选择，不通过 IP 或真实位置推断；排行榜不包含未同意公开的友谊赛。","Country representation is self-selected, never inferred from IP. Casual matches are not public.")}</p>
    <button className="btn ghost" onClick={()=>navigate("/boards")}>{L("经典模式排行榜","Classic mode leaderboards")}</button>
  </div></div>;
}
