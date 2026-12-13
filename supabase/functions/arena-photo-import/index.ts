// GEO//NEXUS: authorized, resumable import of real Commons photographs.
// Deploy with an ARENA_IMPORT_SECRET (or an ephemeral hash for the one-time seed).
// No public client can call the importer; it uses the service-role key only on the server.
const EPHEMERAL_HASH = "";
const sources: Record<string,string[]> = {
  scenic: [
    'deepcategory:"Featured pictures of landscapes" filetype:bitmap',
    'deepcategory:"Quality images of landscapes" filetype:bitmap',
    'deepcategory:"Featured pictures of bodies of water" filetype:bitmap',
    'deepcategory:"Featured pictures of mountains" filetype:bitmap',
    'deepcategory:"Featured pictures of landforms" filetype:bitmap',
    'deepcategory:"Quality images of mountains" filetype:bitmap',
    'deepcategory:"Quality images of forests" filetype:bitmap',
    'deepcategory:"Quality images of coasts" filetype:bitmap',
  ],
  street: [
    'deepcategory:"Quality images of streets" filetype:bitmap',
    'deepcategory:"Quality images of roads" filetype:bitmap',
    'deepcategory:"Featured pictures of streets" filetype:bitmap',
    'deepcategory:"Quality images of urban areas" filetype:bitmap',
    'deepcategory:"Quality images of villages" filetype:bitmap',
  ],
};
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,"0")).join("");
function clean(s:unknown):string {
  return String(s||"").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim().slice(0,700);
}
function licenseUrl(license:string, url:string):string|null {
  if (/^CC BY(?:-SA)? [1-4]\.[05]$/i.test(license) && /^https?:\/\/creativecommons\.org\/licenses\/by(?:-sa)?\//i.test(url)) return url.replace(/^http:/,"https:");
  if (/^CC0(?: 1\.0)?$/i.test(license)) return "https://creativecommons.org/publicdomain/zero/1.0/";
  if (/^(Public domain|PD)$/i.test(license)) return "https://creativecommons.org/publicdomain/mark/1.0/";
  return null;
}
function parsePage(page:any,mode:string) {
  const ii=page.imageinfo?.[0], coord=page.coordinates?.find((x:any)=>x.primary!==undefined)||page.coordinates?.[0];
  if (!ii || !coord || (coord.globe && coord.globe!=="earth") || !Number.isFinite(coord.lat)||!Number.isFinite(coord.lon)||
      Math.abs(coord.lat)>90||Math.abs(coord.lon)>180||(coord.lat===0&&coord.lon===0)) return null;
  if (!["image/jpeg","image/png"].includes(ii.mime)||ii.width<1200||ii.height<675||ii.width/ii.height<1.05||ii.width/ii.height>4.5||!ii.sha1) return null;
  if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(String(ii.thumburl||""))||!String(ii.descriptionurl||"").startsWith("https://commons.wikimedia.org/")) return null;
  const ext=ii.extmetadata||{}, l=clean(ext.LicenseShortName?.value), u=licenseUrl(l,clean(ext.LicenseUrl?.value));
  const author=clean(ext.Attribution?.value || ext.Artist?.value);
  if(!u||!author) return null;
  const title=clean(page.title).replace(/^File:/,"").replace(/\.[^.]+$/,"");
  if(!title||/\b(?:map|diagram|drawing|aerial|satellite|photomontage|illustration|render|painting|screenshot)\b/i.test(title)) return null;
  if(mode==="street"&&/\b(?:skyline|interior|portrait|close-up|macro|roof|bird.?s.eye)\b/i.test(title)) return null;
  return {id:"commons:"+page.pageid,mode,lon:coord.lon,lat:coord.lat,title_zh:title,title_en:title,image_url:ii.thumburl,source_url:ii.descriptionurl,
    author,license:l,license_url:u,sha1:ii.sha1};
}
Deno.serve(async req=>{
  if(req.method!=="POST")return json({error:"POST only"},405);
  const token=req.headers.get("x-arena-import-token")||"", configured=Deno.env.get("ARENA_IMPORT_SECRET");
  const want=configured?await hash(configured):EPHEMERAL_HASH;
  if(token.length<32||want.length!==64||await hash(token)!==want)return json({error:"Unauthorized"},401);
  try{
    const body=await req.json(), mode=String(body.mode||""), index=Number(body.source||0);
    if(!sources[mode]||!Number.isInteger(index)||index<0||index>=sources[mode].length)return json({error:"Invalid source"},400);
    const pages=Math.max(1,Math.min(8,Number(body.pages||5)|0));
    let offset=Math.max(0,Number(body.offset||0)|0), cursor:Record<string,string>={}, done=false,totalInserted=0,examined=0, counts:any={};
    if(body.cursor&&typeof body.cursor==="object")for(const [k,v] of Object.entries(body.cursor)){if(["continue","cocontinue","gsroffset","iicontinue"].includes(k))cursor[k]=String(v).slice(0,250); }
    const supabase=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if(!supabase||!key)throw Error("Service environment missing");
    for(let i=0;i<pages&&!done;i++){
      const q=new URLSearchParams({
        action:"query",generator:"search",gsrnamespace:"6",gsrsearch:sources[mode][index],gsrlimit:"50",gsroffset:String(offset),
        prop:"coordinates|imageinfo",coprimary:"all",colimit:"max",iiprop:"url|mime|size|sha1|extmetadata",iiurlwidth:"1280",
        iiextmetadatafilter:"LicenseShortName|LicenseUrl|Artist|Attribution",format:"json",formatversion:"2",maxlag:"5",
      });
      for(const [k,v] of Object.entries(cursor))q.set(k,v);
      const r=await fetch("https://commons.wikimedia.org/w/api.php?"+q,{headers:{"User-Agent":"GEO-NEXUS/2.0 (https://github.com/stepOnO927/stepOnO927-geo-nexus; geotagged picture catalogue)","Accept":"application/json"},signal:AbortSignal.timeout(17000)});
      if(!r.ok)throw Error("Commons HTTP "+r.status);
      const data=await r.json();if(data.error)throw Error(clean(data.error.info||data.error.code));
      const candidates=data.query?.pages||[];examined+=candidates.length;
      const rows=candidates.map((p:any)=>parsePage(p,mode)).filter(Boolean);
      const rpc=await fetch(supabase+"/rest/v1/rpc/gn_arena_import",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_rows:rows})});
      if(!rpc.ok)throw Error("Import RPC "+rpc.status+" "+(await rpc.text()).slice(0,500));
      counts=await rpc.json();totalInserted+=Number(counts.inserted||0);
      const next=data.continue;
      done=!next||Object.keys(next).length===0||JSON.stringify(cursor)===JSON.stringify(next);
      cursor=next||{};if(next?.gsroffset!=null)offset=Number(next.gsroffset);
      if((mode==="scenic"&&counts.scenic>=1000)||(mode==="street"&&counts.street>=200))done=true;
      if(!done)await new Promise(r=>setTimeout(r,300));
    }
    return json({mode,source:index,nextOffset:offset,cursor,done,examined,inserted:totalInserted,scenic:counts.scenic||0,street:counts.street||0});
  }catch(e){return json({error:String(e instanceof Error?e.message:e).slice(0,900)},502);}
});
