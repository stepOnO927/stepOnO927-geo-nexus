-- GEO//NEXUS Arena v2. New private tables; does not replace the existing duel/score API.
-- All mutating paths use one room row lock and a high-entropy device session capability.
create schema if not exists gn_arena;
revoke all on schema gn_arena from public, anon, authenticated;
create table if not exists gn_arena.countries (
  id text primary key check (id ~ '^[A-Z]{3}$'), zh text not null, en text not null
);
create table if not exists gn_arena.locations (
  id text primary key, mode text not null check(mode in ('capital','scenic','street')),
  lon double precision not null check(lon between -180 and 180),
  lat double precision not null check(lat between -90 and 90),
  title_zh text not null, title_en text not null,
  country text references gn_arena.countries(id),
  image_url text, source_url text, author text, license text, license_url text, sha1 text unique,
  check (mode = 'capital' or (image_url is not null and (image_url like 'https://upload.wikimedia.org/%' or image_url like 'https://thumb.wikimedia.org/%') and source_url is not null and source_url like 'https://commons.wikimedia.org/%' and author is not null and license is not null and license_url is not null and sha1 is not null))
);
create index if not exists gn_arena_location_mode on gn_arena.locations(mode);
create table if not exists gn_arena.rooms (
  code text primary key, host_hash text not null, mode text not null check(mode in ('capital','street','scenic')),
  team_size integer not null check(team_size in (1,2)), rounds integer not null check(rounds in (5,10,20)),
  seconds integer not null check(seconds in (60,90,120)), phase text not null default 'lobby' check(phase in ('lobby','playing','reveal','finished','cancelled')),
  round_no integer not null default 1, deadline timestamptz, reveal_until timestamptz,
  first_locked_at timestamptz, created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default clock_timestamp() + interval '6 hours',
  ranked boolean not null default false, recorded boolean not null default false, winner_team integer check(winner_team in (0,1)), public_room boolean not null default false
);
create table if not exists gn_arena.members (
  code text references gn_arena.rooms on delete cascade, token_hash text not null, public_id text not null,
  name text not null, country text references gn_arena.countries(id), team integer not null check(team in (0,1)),
  ready boolean not null default false, forfeited boolean not null default false, joined_at timestamptz not null default clock_timestamp(),
  primary key(code,token_hash), unique(code,public_id)
);
create table if not exists gn_arena.targets (
  code text references gn_arena.rooms on delete cascade, round_no integer not null,
  location_id text references gn_arena.locations, primary key(code,round_no), unique(code,location_id)
);
create table if not exists gn_arena.picks (
  code text not null, round_no integer not null, token_hash text not null,
  lon double precision not null check(lon between -180 and 180),
  lat double precision not null check(lat between -90 and 90),
  distance_km double precision not null, score integer not null check(score between 0 and 5000),
  picked_at timestamptz not null default clock_timestamp(),
  primary key(code,round_no,token_hash),
  foreign key(code,token_hash) references gn_arena.members(code,token_hash),
  foreign key(code,round_no) references gn_arena.targets(code,round_no)
);
create table if not exists gn_arena.results (
  code text references gn_arena.rooms on delete cascade, token_hash text not null, public_id text not null,
  name text not null, country text references gn_arena.countries(id), mode text not null,
  score integer not null, possible integer not null, won boolean not null, draw boolean not null,
  at timestamptz not null default clock_timestamp(), primary key(code,token_hash)
);
alter table gn_arena.countries enable row level security;
alter table gn_arena.locations enable row level security;
alter table gn_arena.rooms enable row level security;
alter table gn_arena.members enable row level security;
alter table gn_arena.targets enable row level security;
alter table gn_arena.picks enable row level security;
alter table gn_arena.results enable row level security;
revoke all on all tables in schema gn_arena from public, anon, authenticated;
-- only this stable 5k world scale, not the legacy 1000-point curve
create or replace function gn_arena.distance_km(lon1 double precision, lat1 double precision, lon2 double precision, lat2 double precision)
returns double precision language sql immutable strict set search_path='' as $$
 select 2 * 6371.0088 * asin(sqrt(least(1.0, greatest(0.0,
   power(sin(radians(lat2-lat1)/2),2) + cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lon2-lon1)/2),2)
 ))));
$$;
create or replace function gn_arena.points(d double precision)
returns integer language sql immutable strict set search_path='' as $$
 select case when d <= 0.14916862 then 5000 else round(5000 * exp(-10*d/14916.862))::integer end;
$$;
-- Finalization is idempotent; rankings contain only points earned from actual picks.
create or replace function gn_arena.finish(p_code text, p_winner integer default null)
returns void language plpgsql set search_path='' as $$
declare r gn_arena.rooms%rowtype; a integer; b integer;
begin
  select * into r from gn_arena.rooms where code=p_code;
  if r.phase in ('finished','cancelled') then return; end if;
  select coalesce(sum(p.score) filter(where m.team=0),0),coalesce(sum(p.score) filter(where m.team=1),0) into a,b
  from gn_arena.picks p join gn_arena.members m using(code,token_hash) where p.code=r.code;
  if r.ranked and not r.recorded then
    insert into gn_arena.results(code,token_hash,public_id,name,country,mode,score,possible,won,draw)
    select m.code,m.token_hash,m.public_id,m.name,m.country,r.mode,coalesce(sum(p.score),0)::integer,r.rounds*5000,
      case when p_winner is not null then m.team=p_winner when m.team=0 then a>b else b>a end,p_winner is null and a=b
    from gn_arena.members m left join gn_arena.picks p using(code,token_hash)
    where m.code=r.code group by m.code,m.token_hash,m.public_id,m.name,m.country,m.team
    on conflict (code,token_hash) do nothing;
  end if;
  update gn_arena.rooms set phase='finished',recorded=true,deadline=null,reveal_until=null,winner_team=p_winner where code=r.code;
end;
$$;
-- Called only after room row is locked. One server clock is authoritative.
create or replace function gn_arena.advance(p_code text, p_now timestamptz)
returns void language plpgsql set search_path='' as $$
declare r gn_arena.rooms%rowtype; n integer; locked integer; a integer; b integer;
begin
  select * into r from gn_arena.rooms where code=p_code;
  if r.phase in ('playing','reveal') then
    select count(*) filter(where team=0),count(*) filter(where team=1) into a,b from gn_arena.members where code=r.code and not forfeited;
    if a=0 and b=0 then update gn_arena.rooms set phase='cancelled' where code=r.code; return;
    elsif a=0 then perform gn_arena.finish(r.code,1); return;
    elsif b=0 then perform gn_arena.finish(r.code,0); return; end if;
  end if;
  if r.phase='playing' then
    select count(*) into n from gn_arena.members where code=r.code and not forfeited;
    select count(*) into locked from gn_arena.picks p join gn_arena.members m using(code,token_hash) where p.code=r.code and p.round_no=r.round_no and not m.forfeited;
    if p_now >= r.deadline or locked=n then
      update gn_arena.rooms set phase='reveal', reveal_until=p_now+interval '8 seconds' where code=r.code;
    end if;
  elsif r.phase='reveal' and p_now>=r.reveal_until then
    if r.round_no<r.rounds then
      update gn_arena.rooms set phase='playing',round_no=round_no+1,deadline=p_now+make_interval(secs=>r.seconds),
        first_locked_at=null,reveal_until=null where code=r.code;
    else perform gn_arena.finish(r.code,null); end if;
  end if;
end;
$$;
-- Hide answers, other players' coordinates and their scores until reveal.
create or replace function gn_arena.state(p_code text,p_hash text)
returns jsonb language plpgsql set search_path='' as $$
declare r gn_arena.rooms%rowtype; loc gn_arena.locations%rowtype; me gn_arena.members%rowtype; reveal boolean; members_json jsonb; prompt jsonb; scores jsonb; summary jsonb;
begin
  select * into r from gn_arena.rooms where code=p_code;
  select * into me from gn_arena.members where code=p_code and token_hash=p_hash;
  if me.token_hash is null then raise exception 'Not a room member'; end if;
  reveal:=r.phase in ('reveal','finished');
  select coalesce(jsonb_agg(jsonb_build_object('id',m.public_id,'name',m.name,'country',m.country,'team',m.team,'ready',m.ready,
    'host',m.token_hash=r.host_hash,'me',m.token_hash=p_hash,'forfeited',m.forfeited,
    'locked',exists(select 1 from gn_arena.picks p where p.code=r.code and p.round_no=r.round_no and p.token_hash=m.token_hash),
    'total',coalesce((select sum(p.score) from gn_arena.picks p where p.code=r.code and p.token_hash=m.token_hash and (reveal or p.round_no<r.round_no)),0)) order by m.team,m.joined_at),'[]'::jsonb) into members_json
  from gn_arena.members m where m.code=r.code;
  if r.phase in ('playing','reveal') then
    select l.* into loc from gn_arena.targets t join gn_arena.locations l on l.id=t.location_id where t.code=r.code and t.round_no=r.round_no;
    prompt:=jsonb_build_object('mode',r.mode,'titleZh',case when r.mode='capital' or reveal then loc.title_zh else null end,
      'titleEn',case when r.mode='capital' or reveal then loc.title_en else null end,
      'image',loc.image_url,'author',loc.author,'license',loc.license,'licenseUrl',loc.license_url,
      'source',case when reveal then loc.source_url else null end,
      'target',case when reveal then jsonb_build_array(loc.lon,loc.lat) else null end);
  end if;
  if reveal then
    select coalesce(jsonb_agg(jsonb_build_object('id',m.public_id,'name',m.name,'team',m.team,'pick',case when p.token_hash is not null then jsonb_build_array(p.lon,p.lat) else null end,
      'distanceKm',p.distance_km,'score',coalesce(p.score,0)) order by m.team,m.joined_at),'[]'::jsonb) into scores
    from gn_arena.members m left join gn_arena.picks p on p.code=m.code and p.token_hash=m.token_hash and p.round_no=r.round_no where m.code=r.code;
  end if;
  select jsonb_build_array(coalesce(sum(p.score) filter(where m.team=0),0),coalesce(sum(p.score) filter(where m.team=1),0)) into summary
  from gn_arena.picks p join gn_arena.members m using(code,token_hash) where p.code=r.code and (reveal or p.round_no<r.round_no);
  return jsonb_build_object('code',r.code,'mode',r.mode,'phase',r.phase,'teamSize',r.team_size,'rounds',r.rounds,'round',r.round_no,
    'seconds',r.seconds,'ranked',r.ranked,'publicRoom',r.public_room,'winnerTeam',r.winner_team,'serverNow',clock_timestamp(),'deadline',r.deadline,
    'revealUntil',r.reveal_until,'firstLockedAt',r.first_locked_at,'members',members_json,'prompt',prompt,'scores',scores,'teamScores',summary);
end;
$$;
create or replace function gn_arena.dispatch(p_action text,p_token text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare h text; r gn_arena.rooms%rowtype; m gn_arena.members%rowtype; loc gn_arena.locations%rowtype;
  c text; md text; nm text; co text; n integer; sz integer; sec integer; tm integer; ln double precision; lt double precision; d double precision;
  existing_code text; p_now timestamptz; wanted text; board jsonb; all_ready boolean; counts jsonb; is_ranked boolean;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Invalid session'; end if;
  h:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  p_now:=clock_timestamp();
  if p_action='catalog' then
    select jsonb_build_object('capital',count(*) filter(where mode='capital'),'street',count(*) filter(where mode='street'),'scenic',count(*) filter(where mode='scenic')) into counts from gn_arena.locations;
    return counts;
  elsif p_action='board' then
    md:=coalesce(p_payload->>'mode','all');
    if md not in ('capital','scenic','street','all') then raise exception 'Invalid board mode'; end if;
    if p_payload->>'kind'='country' then
      select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into board from (
        select cc.id as country,cc.zh,cc.en,count(*) as games,count(*) filter(where rr.won) wins,
          round(100.0*avg(rr.score::numeric/rr.possible),2) accuracy,sum(rr.score) points
        from gn_arena.results rr join gn_arena.countries cc on cc.id=rr.country
        where md='all' or rr.mode=md group by cc.id,cc.zh,cc.en order by points desc, wins desc,cc.id limit 100
      ) x;
    else
      wanted:=nullif(p_payload->>'country','');
      select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into board from (
        select (array_agg(rr.name order by rr.at desc))[1] as name,(array_agg(rr.country order by rr.at desc))[1] as country,
          count(*) as games,count(*) filter(where rr.won) wins,
          round(100.0*avg(rr.score::numeric/rr.possible),2) accuracy,sum(rr.score) points
        from gn_arena.results rr where (md='all' or rr.mode=md) and (wanted is null or rr.country=wanted)
        group by rr.token_hash order by points desc,wins desc limit 100
      ) x;
    end if;
    return board;
  end if;
  c:=upper(trim(coalesce(p_payload->>'code','')));
  nm:=left(trim(regexp_replace(coalesce(p_payload->>'name','Player'),'[[:cntrl:]<>]','','g')),20);
  if nm='' then nm:='Player'; end if;
  co:=nullif(upper(coalesce(p_payload->>'country','')),'');
  if co is not null and not exists(select 1 from gn_arena.countries where id=co) then raise exception 'Invalid country'; end if;
  if p_action in ('create','quick') then
    md:=p_payload->>'mode'; sz:=coalesce((p_payload->>'teamSize')::integer,1); n:=coalesce((p_payload->>'rounds')::integer,5);
    sec:=coalesce((p_payload->>'seconds')::integer,90); is_ranked:=coalesce((p_payload->>'ranked')::boolean,false);
    if md is null or md not in ('capital','street','scenic') or sz not in (1,2) or n not in (5,10,20) or sec not in (60,90,120) then raise exception 'Invalid room settings'; end if;
    -- catalog minimums prevent falsely advertising an incomplete photo deck
    if (select count(*) from gn_arena.locations where mode=md) < (case when md='scenic' then 1000 when md='street' then greatest(n,50) else n end) then raise exception 'This location deck is not ready'; end if;
    perform pg_advisory_xact_lock(hashtextextended(h,0));
    select rm.code into existing_code from gn_arena.rooms rm join gn_arena.members mm on mm.code=rm.code where mm.token_hash=h and not mm.forfeited and rm.phase in ('lobby','playing','reveal') and rm.expires_at>p_now order by rm.created_at desc limit 1;
    if existing_code is not null then raise exception 'Leave or resume your active room before creating another'; end if;
    if p_action='quick' then
      -- Serialise compatible public queues so two simultaneous arrivals cannot create separate rooms.
      perform pg_advisory_xact_lock(hashtextextended('arena-queue:'||md||':'||sz||':'||n||':'||sec||':'||is_ranked,0));
      select rm.code into existing_code from gn_arena.rooms rm where rm.public_room and rm.phase='lobby' and rm.mode=md and rm.team_size=sz and rm.rounds=n and rm.seconds=sec and rm.ranked=is_ranked and rm.expires_at>p_now and (select count(*) from gn_arena.members mm where mm.code=rm.code)<2*sz order by rm.created_at limit 1 for update of rm;
      if existing_code is not null then
        return gn_arena.dispatch('join',p_token,p_payload||jsonb_build_object('code',existing_code,'rankedConsent',is_ranked));
      end if;
    end if;
    loop
      c:=upper(left(replace(gen_random_uuid()::text,'-',''),6));
      insert into gn_arena.rooms(code,host_hash,mode,team_size,rounds,seconds,ranked,public_room) values(c,h,md,sz,n,sec,is_ranked,p_action='quick') on conflict do nothing;
      exit when found;
    end loop;
    insert into gn_arena.members(code,token_hash,public_id,name,country,team) values(c,h,gen_random_uuid()::text,nm,co,0);
    return gn_arena.state(c,h);
  end if;
  if c !~ '^[A-F0-9]{6}$' then raise exception 'Invalid room code'; end if;
  select * into r from gn_arena.rooms where code=c for update;
  p_now:=clock_timestamp(); -- evaluate deadline after obtaining the row lock, never before it
  if r.code is null or r.expires_at<=p_now then raise exception 'Room not found or expired'; end if;
  select * into m from gn_arena.members where code=c and token_hash=h;
  if p_action='join' then
    if m.token_hash is not null then perform gn_arena.advance(c,p_now); return gn_arena.state(c,h); end if;
    if r.phase<>'lobby' then raise exception 'Match has already started'; end if;
    if r.ranked and not coalesce((p_payload->>'rankedConsent')::boolean,false) then raise exception 'This is a ranked room: confirm that your nickname, country (if selected) and score may be published'; end if;
    if (select count(*) from gn_arena.members where code=c)>=2*r.team_size then raise exception 'Room is full'; end if;
    -- cannot use the same device/session in multiple live rooms
    perform pg_advisory_xact_lock(hashtextextended(h,0));
    if exists(select 1 from gn_arena.rooms rm join gn_arena.members mm on mm.code=rm.code where mm.token_hash=h and not mm.forfeited and rm.phase in ('lobby','playing','reveal') and rm.expires_at>p_now) then raise exception 'Leave or resume your active room before joining another'; end if;
    select x.team into tm from (select v.team,count(m2.team) n from (values(0),(1)) v(team)
      left join gn_arena.members m2 on m2.code=c and m2.team=v.team group by v.team) x order by x.n,x.team limit 1;
    insert into gn_arena.members(code,token_hash,public_id,name,country,team) values(c,h,gen_random_uuid()::text,nm,co,tm);
    return gn_arena.state(c,h);
  end if;
  if m.token_hash is null then raise exception 'Not a room member'; end if;
  perform gn_arena.advance(c,p_now);
  select * into r from gn_arena.rooms where code=c;
  if p_action='get' then return gn_arena.state(c,h);
  elsif p_action='leave' then
    if r.phase='lobby' then
      if h=r.host_hash then update gn_arena.rooms set phase='cancelled' where code=c;
      else delete from gn_arena.members where code=c and token_hash=h; end if;
    elsif r.phase in ('playing','reveal') then
      update gn_arena.members set forfeited=true where code=c and token_hash=h;
      perform gn_arena.advance(c,p_now);
    end if;
    return jsonb_build_object('left',true);
  elsif p_action='team' then
    if r.phase<>'lobby' then raise exception 'Match already started'; end if;
    tm:=(p_payload->>'team')::integer;
    if tm is null or tm not in(0,1) then raise exception 'Invalid team'; end if;
    if tm<>m.team then
      if (select count(*) from gn_arena.members where code=c and team=tm)>=r.team_size then raise exception 'Team is full'; end if;
      update gn_arena.members set team=tm,ready=false where code=c and token_hash=h;
    end if;
  elsif p_action='ready' then
    if r.phase<>'lobby' then raise exception 'Match already started'; end if;
    update gn_arena.members set ready=coalesce((p_payload->>'ready')::boolean,false) where code=c and token_hash=h;
  elsif p_action='start' then
    if r.phase<>'lobby' or r.host_hash<>h then raise exception 'Only the host can start'; end if;
    select count(*)=2*r.team_size and bool_and(ready) and count(*) filter(where team=0)=r.team_size and count(*) filter(where team=1)=r.team_size into all_ready from gn_arena.members where code=c;
    if not coalesce(all_ready,false) then raise exception 'Both teams must be full and ready'; end if;
    insert into gn_arena.targets(code,round_no,location_id)
    select c,row_number() over()::integer,id from (select id from gn_arena.locations where mode=r.mode order by random() limit r.rounds) sampled;
    if (select count(*) from gn_arena.targets where code=c)<>r.rounds then raise exception 'Not enough unique locations'; end if;
    update gn_arena.rooms set phase='playing',round_no=1,deadline=p_now+make_interval(secs=>r.seconds),first_locked_at=null where code=c;
  elsif p_action='pick' then
    if m.forfeited or r.phase<>'playing' or p_now>=r.deadline or coalesce((p_payload->>'round')::integer,0)<>r.round_no then raise exception 'Round closed'; end if;
    ln:=(p_payload->>'lon')::double precision; lt:=(p_payload->>'lat')::double precision;
    if ln is null or lt is null or not (ln between -180 and 180 and lt between -90 and 90) then raise exception 'Invalid coordinates'; end if;
    if exists(select 1 from gn_arena.picks where code=c and round_no=r.round_no and token_hash=h) then return gn_arena.state(c,h); end if;
    select l.* into loc from gn_arena.targets t join gn_arena.locations l on l.id=t.location_id where t.code=c and t.round_no=r.round_no;
    d:=gn_arena.distance_km(ln,lt,loc.lon,loc.lat);
    insert into gn_arena.picks(code,round_no,token_hash,lon,lat,distance_km,score) values(c,r.round_no,h,ln,lt,d,gn_arena.points(d));
    -- 1v1: first player starts 15 s. 2v2: first player starts the shared 15 s for everyone still aiming.
    if r.first_locked_at is null then
      update gn_arena.rooms set first_locked_at=p_now,deadline=least(deadline,p_now+interval '15 seconds') where code=c;
    end if;
    perform gn_arena.advance(c,p_now);
  else raise exception 'Invalid action'; end if;
  return gn_arena.state(c,h);
end;
$$;
create or replace function public.gn_arena_action(p_action text,p_token text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select gn_arena.dispatch(p_action,p_token,p_payload);
$$;
revoke all on all functions in schema gn_arena from public, anon, authenticated;
revoke all on function public.gn_arena_action(text,text,jsonb) from public,anon,authenticated;
grant usage on schema gn_arena to anon,authenticated;
grant execute on function gn_arena.dispatch(text,text,jsonb) to anon,authenticated;
grant execute on function public.gn_arena_action(text,text,jsonb) to anon,authenticated;
-- Backend service-role import RPC: only service_role may use it; no browser key is privileged.
create or replace function public.gn_arena_import(p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  insert into gn_arena.locations(id,mode,lon,lat,title_zh,title_en,image_url,source_url,author,license,license_url,sha1)
  select id,mode,lon,lat,title_zh,title_en,image_url,source_url,author,license,license_url,sha1
  from jsonb_to_recordset(p_rows) as x(id text,mode text,lon double precision,lat double precision,title_zh text,title_en text,image_url text,source_url text,author text,license text,license_url text,sha1 text)
  where mode in ('scenic','street') and length(sha1)>10
  on conflict do nothing;
  get diagnostics n=row_count;
  return jsonb_build_object('inserted',n,'scenic',(select count(*) from gn_arena.locations where mode='scenic'),'street',(select count(*) from gn_arena.locations where mode='street'));
end;
$$;
revoke all on function public.gn_arena_import(jsonb) from public,anon,authenticated;
grant usage on schema gn_arena to service_role;
grant insert,select on gn_arena.locations to service_role;
grant execute on function public.gn_arena_import(jsonb) to service_role;

-- Data: repository's 195 primary capitals and country names (Natural Earth coordinates).
insert into gn_arena.countries(id,zh,en) values
('AFG','阿富汗','Afghanistan'),
('AGO','安哥拉','Angola'),
('ALB','阿尔巴尼亚','Albania'),
('AND','安道尔','Andorra'),
('ARE','阿联酋','United Arab Emirates'),
('ARG','阿根廷','Argentina'),
('ARM','亚美尼亚','Armenia'),
('ATG','安提瓜和巴布达','Antigua and Barbuda'),
('AUS','澳大利亚','Australia'),
('AUT','奥地利','Austria'),
('AZE','阿塞拜疆','Azerbaijan'),
('BDI','布隆迪','Burundi'),
('BEL','比利时','Belgium'),
('BEN','贝宁','Benin'),
('BFA','布基纳法索','Burkina Faso'),
('BGD','孟加拉国','Bangladesh'),
('BGR','保加利亚','Bulgaria'),
('BHR','巴林','Bahrain'),
('BHS','巴哈马','Bahamas'),
('BIH','波黑','Bosnia and Herzegovina'),
('BLR','白俄罗斯','Belarus'),
('BLZ','伯利兹','Belize'),
('BOL','玻利维亚','Bolivia'),
('BRA','巴西','Brazil'),
('BRB','巴巴多斯','Barbados'),
('BRN','文莱','Brunei'),
('BTN','不丹','Bhutan'),
('BWA','博茨瓦纳','Botswana'),
('CAF','中非','Central African Republic'),
('CAN','加拿大','Canada'),
('CHE','瑞士','Switzerland'),
('CHL','智利','Chile'),
('CHN','中国','China'),
('CIV','科特迪瓦','Ivory Coast'),
('CMR','喀麦隆','Cameroon'),
('COD','刚果（金）','DR Congo'),
('COG','刚果（布）','Congo'),
('COL','哥伦比亚','Colombia'),
('COM','科摩罗','Comoros'),
('CPV','佛得角','Cape Verde'),
('CRI','哥斯达黎加','Costa Rica'),
('CUB','古巴','Cuba'),
('CYP','塞浦路斯','Cyprus'),
('CZE','捷克','Czechia'),
('DEU','德国','Germany'),
('DJI','吉布提','Djibouti'),
('DMA','多米尼克','Dominica'),
('DNK','丹麦','Denmark'),
('DOM','多米尼加','Dominican Republic'),
('DZA','阿尔及利亚','Algeria'),
('ECU','厄瓜多尔','Ecuador'),
('EGY','埃及','Egypt'),
('ERI','厄立特里亚','Eritrea'),
('ESP','西班牙','Spain'),
('EST','爱沙尼亚','Estonia'),
('ETH','埃塞俄比亚','Ethiopia'),
('FIN','芬兰','Finland'),
('FJI','斐济','Fiji'),
('FRA','法国','France'),
('FSM','密克罗尼西亚联邦','Micronesia'),
('GAB','加蓬','Gabon'),
('GBR','英国','United Kingdom'),
('GEO','格鲁吉亚','Georgia'),
('GHA','加纳','Ghana'),
('GIN','几内亚','Guinea'),
('GMB','冈比亚','Gambia'),
('GNB','几内亚比绍','Guinea-Bissau'),
('GNQ','赤道几内亚','Equatorial Guinea'),
('GRC','希腊','Greece'),
('GRD','格林纳达','Grenada'),
('GTM','危地马拉','Guatemala'),
('GUY','圭亚那','Guyana'),
('HND','洪都拉斯','Honduras'),
('HRV','克罗地亚','Croatia'),
('HTI','海地','Haiti'),
('HUN','匈牙利','Hungary'),
('IDN','印度尼西亚','Indonesia'),
('IND','印度','India'),
('IRL','爱尔兰','Ireland'),
('IRN','伊朗','Iran'),
('IRQ','伊拉克','Iraq'),
('ISL','冰岛','Iceland'),
('ISR','以色列','Israel'),
('ITA','意大利','Italy'),
('JAM','牙买加','Jamaica'),
('JOR','约旦','Jordan'),
('JPN','日本','Japan'),
('KAZ','哈萨克斯坦','Kazakhstan'),
('KEN','肯尼亚','Kenya'),
('KGZ','吉尔吉斯斯坦','Kyrgyzstan'),
('KHM','柬埔寨','Cambodia'),
('KIR','基里巴斯','Kiribati'),
('KNA','圣基茨和尼维斯','Saint Kitts and Nevis'),
('KOR','韩国','South Korea'),
('KWT','科威特','Kuwait'),
('LAO','老挝','Laos'),
('LBN','黎巴嫩','Lebanon'),
('LBR','利比里亚','Liberia'),
('LBY','利比亚','Libya'),
('LCA','圣卢西亚','Saint Lucia'),
('LIE','列支敦士登','Liechtenstein'),
('LKA','斯里兰卡','Sri Lanka'),
('LSO','莱索托','Lesotho'),
('LTU','立陶宛','Lithuania'),
('LUX','卢森堡','Luxembourg'),
('LVA','拉脱维亚','Latvia'),
('MAR','摩洛哥','Morocco'),
('MCO','摩纳哥','Monaco'),
('MDA','摩尔多瓦','Moldova'),
('MDG','马达加斯加','Madagascar'),
('MDV','马尔代夫','Maldives'),
('MEX','墨西哥','Mexico'),
('MHL','马绍尔群岛','Marshall Islands'),
('MKD','北马其顿','North Macedonia'),
('MLI','马里','Mali'),
('MLT','马耳他','Malta'),
('MMR','缅甸','Myanmar'),
('MNE','黑山','Montenegro'),
('MNG','蒙古','Mongolia'),
('MOZ','莫桑比克','Mozambique'),
('MRT','毛里塔尼亚','Mauritania'),
('MUS','毛里求斯','Mauritius'),
('MWI','马拉维','Malawi'),
('MYS','马来西亚','Malaysia'),
('NAM','纳米比亚','Namibia'),
('NER','尼日尔','Niger'),
('NGA','尼日利亚','Nigeria'),
('NIC','尼加拉瓜','Nicaragua'),
('NLD','荷兰','Netherlands'),
('NOR','挪威','Norway'),
('NPL','尼泊尔','Nepal'),
('NRU','瑙鲁','Nauru'),
('NZL','新西兰','New Zealand'),
('OMN','阿曼','Oman'),
('PAK','巴基斯坦','Pakistan'),
('PAN','巴拿马','Panama'),
('PER','秘鲁','Peru'),
('PHL','菲律宾','Philippines'),
('PLW','帕劳','Palau'),
('PNG','巴布亚新几内亚','Papua New Guinea'),
('POL','波兰','Poland'),
('PRK','朝鲜','North Korea'),
('PRT','葡萄牙','Portugal'),
('PRY','巴拉圭','Paraguay'),
('PSE','巴勒斯坦','Palestine'),
('QAT','卡塔尔','Qatar'),
('ROU','罗马尼亚','Romania'),
('RUS','俄罗斯','Russia'),
('RWA','卢旺达','Rwanda'),
('SAU','沙特阿拉伯','Saudi Arabia'),
('SDN','苏丹','Sudan'),
('SEN','塞内加尔','Senegal'),
('SGP','新加坡','Singapore'),
('SLB','所罗门群岛','Solomon Islands'),
('SLE','塞拉利昂','Sierra Leone'),
('SLV','萨尔瓦多','El Salvador'),
('SMR','圣马力诺','San Marino'),
('SOM','索马里','Somalia'),
('SRB','塞尔维亚','Serbia'),
('SSD','南苏丹','South Sudan'),
('STP','圣多美和普林西比','São Tomé and Príncipe'),
('SUR','苏里南','Suriname'),
('SVK','斯洛伐克','Slovakia'),
('SVN','斯洛文尼亚','Slovenia'),
('SWE','瑞典','Sweden'),
('SWZ','斯威士兰','Eswatini'),
('SYC','塞舌尔','Seychelles'),
('SYR','叙利亚','Syria'),
('TCD','乍得','Chad'),
('TGO','多哥','Togo'),
('THA','泰国','Thailand'),
('TJK','塔吉克斯坦','Tajikistan'),
('TKM','土库曼斯坦','Turkmenistan'),
('TLS','东帝汶','Timor-Leste'),
('TON','汤加','Tonga'),
('TTO','特立尼达和多巴哥','Trinidad and Tobago'),
('TUN','突尼斯','Tunisia'),
('TUR','土耳其','Türkiye'),
('TUV','图瓦卢','Tuvalu'),
('TZA','坦桑尼亚','Tanzania'),
('UGA','乌干达','Uganda'),
('UKR','乌克兰','Ukraine'),
('URY','乌拉圭','Uruguay'),
('USA','美国','United States'),
('UZB','乌兹别克斯坦','Uzbekistan'),
('VAT','梵蒂冈','Vatican City'),
('VCT','圣文森特和格林纳丁斯','Saint Vincent and the Grenadines'),
('VEN','委内瑞拉','Venezuela'),
('VNM','越南','Vietnam'),
('VUT','瓦努阿图','Vanuatu'),
('WSM','萨摩亚','Samoa'),
('YEM','也门','Yemen'),
('ZAF','南非','South Africa'),
('ZMB','赞比亚','Zambia'),
('ZWE','津巴布韦','Zimbabwe')
on conflict (id) do update set zh=excluded.zh,en=excluded.en;
insert into gn_arena.locations(id,mode,lon,lat,title_zh,title_en,country) values
('capital:AFG','capital',69.1813,34.5186,'喀布尔','Kabul','AFG'),
('capital:AGO','capital',13.2325,-8.8363,'罗安达','Luanda','AGO'),
('capital:ALB','capital',19.8189,41.3275,'地拉那','Tirana','ALB'),
('capital:AND','capital',1.5165,42.5,'安道尔城','Andorra la Vella','AND'),
('capital:ARE','capital',54.3666,24.4667,'阿布扎比','Abu Dhabi','ARE'),
('capital:ARG','capital',-58.3995,-34.6006,'布宜诺斯艾利斯','Buenos Aires','ARG'),
('capital:ARM','capital',44.5116,40.1831,'埃里温','Yerevan','ARM'),
('capital:ATG','capital',-61.85,17.118,'圣约翰','Saint John''s','ATG'),
('capital:AUS','capital',149.129,-35.283,'堪培拉','Canberra','AUS'),
('capital:AUT','capital',16.3647,48.202,'维也纳','Vienna','AUT'),
('capital:AZE','capital',49.8603,40.3972,'巴库','Baku','AZE'),
('capital:BDI','capital',29.8436,-3.426,'基特加','Gitega','BDI'),
('capital:BEL','capital',4.3314,50.8353,'布鲁塞尔','Brussels','BEL'),
('capital:BEN','capital',2.6166,6.4833,'波多诺伏','Porto-Novo','BEN'),
('capital:BFA','capital',-1.5267,12.3723,'瓦加杜古','Ouagadougou','BFA'),
('capital:BGD','capital',90.4066,23.725,'达卡','Dhaka','BGD'),
('capital:BGR','capital',23.3147,42.6853,'索菲亚','Sofia','BGR'),
('capital:BHR','capital',50.5831,26.2361,'麦纳麦','Manama','BHR'),
('capital:BHS','capital',-77.35,25.0834,'拿骚','Nassau','BHS'),
('capital:BIH','capital',18.383,43.85,'萨拉热窝','Sarajevo','BIH'),
('capital:BLR','capital',27.5647,53.9019,'明斯克','Minsk','BLR'),
('capital:BLZ','capital',-88.7671,17.252,'贝尔莫潘','Belmopan','BLZ'),
('capital:BOL','capital',-65.2595,-19.041,'苏克雷','Sucre','BOL'),
('capital:BRA','capital',-47.918,-15.7814,'巴西利亚','Brasília','BRA'),
('capital:BRB','capital',-59.6165,13.102,'布里奇顿','Bridgetown','BRB'),
('capital:BRN','capital',114.9333,4.8833,'斯里巴加湾市','Bandar Seri Begawan','BRN'),
('capital:BTN','capital',89.639,27.473,'廷布','Thimphu','BTN'),
('capital:BWA','capital',25.9119,-24.6463,'哈博罗内','Gaborone','BWA'),
('capital:CAF','capital',18.5583,4.3666,'班吉','Bangui','CAF'),
('capital:CAN','capital',-75.702,45.4186,'渥太华','Ottawa','CAN'),
('capital:CHE','capital',7.467,46.9167,'伯尔尼','Bern','CHE'),
('capital:CHL','capital',-70.669,-33.4481,'圣地亚哥','Santiago','CHL'),
('capital:CHN','capital',116.3863,39.9308,'北京','Beijing','CHN'),
('capital:CIV','capital',-5.2755,6.8184,'亚穆苏克罗','Yamoussoukro','CIV'),
('capital:CMR','capital',11.5147,3.8686,'雅温得','Yaoundé','CMR'),
('capital:COD','capital',15.313,-4.3278,'金沙萨','Kinshasa','COD'),
('capital:COG','capital',15.2827,-4.2572,'布拉柴维尔','Brazzaville','COG'),
('capital:COL','capital',-74.0853,4.5984,'波哥大','Bogotá','COL'),
('capital:COM','capital',43.2402,-11.7042,'莫罗尼','Moroni','COM'),
('capital:CPV','capital',-23.5167,14.9167,'普拉亚','Praia','CPV'),
('capital:CRI','capital',-84.086,9.937,'圣何塞','San José','CRI'),
('capital:CUB','capital',-82.3661,23.1339,'哈瓦那','Havana','CUB'),
('capital:CYP','capital',33.3666,35.1667,'尼科西亚','Nicosia','CYP'),
('capital:CZE','capital',14.464,50.0853,'布拉格','Prague','CZE'),
('capital:DEU','capital',13.3996,52.5238,'柏林','Berlin','DEU'),
('capital:DJI','capital',43.148,11.595,'吉布提市','Djibouti','DJI'),
('capital:DMA','capital',-61.387,15.301,'罗索','Roseau','DMA'),
('capital:DNK','capital',12.5615,55.6805,'哥本哈根','Copenhagen','DNK'),
('capital:DOM','capital',-69.902,18.472,'圣多明各','Santo Domingo','DOM'),
('capital:DZA','capital',3.0486,36.765,'阿尔及尔','Algiers','DZA'),
('capital:ECU','capital',-78.502,-0.213,'基多','Quito','ECU'),
('capital:EGY','capital',31.248,30.0519,'开罗','Cairo','EGY'),
('capital:ERI','capital',38.9333,15.3333,'阿斯马拉','Asmara','ERI'),
('capital:ESP','capital',-3.6853,40.402,'马德里','Madrid','ESP'),
('capital:EST','capital',24.728,59.4339,'塔林','Tallinn','EST'),
('capital:ETH','capital',38.6981,9.0353,'亚的斯亚贝巴','Addis Ababa','ETH'),
('capital:FIN','capital',24.9322,60.1775,'赫尔辛基','Helsinki','FIN'),
('capital:FJI','capital',178.4417,-18.133,'苏瓦','Suva','FJI'),
('capital:FRA','capital',2.3314,48.8686,'巴黎','Paris','FRA'),
('capital:FSM','capital',158.15,6.9166,'帕利基尔','Palikir','FSM'),
('capital:GAB','capital',9.458,0.3854,'利伯维尔','Libreville','GAB'),
('capital:GBR','capital',-0.1187,51.5019,'伦敦','London','GBR'),
('capital:GEO','capital',44.7888,41.727,'第比利斯','Tbilisi','GEO'),
('capital:GHA','capital',-0.2187,5.552,'阿克拉','Accra','GHA'),
('capital:GIN','capital',-13.6822,9.5335,'科纳克里','Conakry','GIN'),
('capital:GMB','capital',-16.5917,13.4539,'班珠尔','Banjul','GMB'),
('capital:GNB','capital',-15.5984,11.865,'比绍','Bissau','GNB'),
('capital:GNQ','capital',10.8167,1.5833,'和平城','Ciudad de la Paz','GNQ'),
('capital:GRC','capital',23.7314,37.9853,'雅典','Athens','GRC'),
('capital:GRD','capital',-61.7416,12.0526,'圣乔治','St. George''s','GRD'),
('capital:GTM','capital',-90.5289,14.6231,'危地马拉城','Guatemala City','GTM'),
('capital:GUY','capital',-58.167,6.802,'乔治敦','Georgetown','GUY'),
('capital:HND','capital',-87.2195,14.104,'特古西加尔巴','Tegucigalpa','HND'),
('capital:HRV','capital',16,45.8,'萨格勒布','Zagreb','HRV'),
('capital:HTI','capital',-72.338,18.543,'太子港','Port-au-Prince','HTI'),
('capital:HUN','capital',19.0814,47.502,'布达佩斯','Budapest','HUN'),
('capital:IDN','capital',106.8275,-6.1725,'雅加达','Jakarta','IDN'),
('capital:IND','capital',77.2,28.6,'新德里','New Delhi','IND'),
('capital:IRL','capital',-6.2509,53.335,'都柏林','Dublin','IRL'),
('capital:IRN','capital',51.4224,35.6739,'德黑兰','Tehran','IRN'),
('capital:IRQ','capital',44.3919,33.3406,'巴格达','Baghdad','IRQ'),
('capital:ISL','capital',-21.95,64.15,'雷克雅未克','Reykjavik','ISL'),
('capital:ISR','capital',35.2066,31.7784,'耶路撒冷','Jerusalem','ISR'),
('capital:ITA','capital',12.4813,41.8979,'罗马','Rome','ITA'),
('capital:JAM','capital',-76.7674,17.9771,'金斯敦','Kingston','JAM'),
('capital:JOR','capital',35.9314,31.952,'安曼','Amman','JOR'),
('capital:JPN','capital',139.7495,35.687,'东京','Tokyo','JPN'),
('capital:KAZ','capital',71.4278,51.1811,'阿斯塔纳','Astana','KAZ'),
('capital:KEN','capital',36.8147,-1.2814,'内罗毕','Nairobi','KEN'),
('capital:KGZ','capital',74.5833,42.875,'比什凯克','Bishkek','KGZ'),
('capital:KHM','capital',104.9147,11.552,'金边','Phnom Penh','KHM'),
('capital:KIR','capital',173.0176,1.3382,'南塔拉瓦','South Tarawa','KIR'),
('capital:KNA','capital',-62.717,17.302,'巴斯特尔','Basseterre','KNA'),
('capital:KOR','capital',126.9978,37.5683,'首尔','Seoul','KOR'),
('capital:KWT','capital',47.9764,29.3717,'科威特城','Kuwait City','KWT'),
('capital:LAO','capital',102.6,17.9667,'万象','Vientiane','LAO'),
('capital:LBN','capital',35.5078,33.8739,'贝鲁特','Beirut','LBN'),
('capital:LBR','capital',-10.7997,6.3146,'蒙罗维亚','Monrovia','LBR'),
('capital:LBY','capital',13.18,32.8925,'的黎波里','Tripoli','LBY'),
('capital:LCA','capital',-61,14.002,'卡斯特里','Castries','LCA'),
('capital:LIE','capital',9.5167,47.1337,'瓦杜兹','Vaduz','LIE'),
('capital:LKA','capital',79.95,6.9,'斯里贾亚瓦德纳普拉科特','Sri Jayawardenepura Kotte','LKA'),
('capital:LSO','capital',27.4833,-29.3167,'马塞卢','Maseru','LSO'),
('capital:LTU','capital',25.3166,54.6834,'维尔纽斯','Vilnius','LTU'),
('capital:LUX','capital',6.13,49.6117,'卢森堡市','Luxembourg','LUX'),
('capital:LVA','capital',24.1,56.95,'里加','Riga','LVA'),
('capital:MAR','capital',-6.8364,34.0253,'拉巴特','Rabat','MAR'),
('capital:MCO','capital',7.4069,43.7396,'摩纳哥','Monaco','MCO'),
('capital:MDA','capital',28.8577,47.005,'基希讷乌','Chișinău','MDA'),
('capital:MDG','capital',47.5147,-18.9147,'塔那那利佛','Antananarivo','MDG'),
('capital:MDV','capital',73.4999,4.1667,'马累','Malé','MDV'),
('capital:MEX','capital',-99.1329,19.4444,'墨西哥城','Mexico City','MEX'),
('capital:MHL','capital',171.38,7.103,'马朱罗','Majuro','MHL'),
('capital:MKD','capital',21.4335,42,'斯科普里','Skopje','MKD'),
('capital:MLI','capital',-8.002,12.652,'巴马科','Bamako','MLI'),
('capital:MLT','capital',14.5147,35.8997,'瓦莱塔','Valletta','MLT'),
('capital:MMR','capital',96.1167,19.7685,'内比都','Naypyidaw','MMR'),
('capital:MNE','capital',19.2663,42.466,'波德戈里察','Podgorica','MNE'),
('capital:MNG','capital',106.9147,47.9186,'乌兰巴托','Ulaanbaatar','MNG'),
('capital:MOZ','capital',32.5872,-25.9533,'马普托','Maputo','MOZ'),
('capital:MRT','capital',-15.9753,18.0864,'努瓦克肖特','Nouakchott','MRT'),
('capital:MUS','capital',57.5,-20.1666,'路易港','Port Louis','MUS'),
('capital:MWI','capital',33.7833,-13.9833,'利隆圭','Lilongwe','MWI'),
('capital:MYS','capital',101.698,3.1686,'吉隆坡','Kuala Lumpur','MYS'),
('capital:NAM','capital',17.0835,-22.57,'温得和克','Windhoek','NAM'),
('capital:NER','capital',2.1147,13.5187,'尼亚美','Niamey','NER'),
('capital:NGA','capital',7.5314,9.0853,'阿布贾','Abuja','NGA'),
('capital:NIC','capital',-86.2704,12.155,'马那瓜','Managua','NIC'),
('capital:NLD','capital',4.9147,52.3519,'阿姆斯特丹','Amsterdam','NLD'),
('capital:NOR','capital',10.748,59.9186,'奥斯陆','Oslo','NOR'),
('capital:NPL','capital',85.3147,27.7186,'加德满都','Kathmandu','NPL'),
('capital:NRU','capital',166.9209,-0.5477,'亚伦','Yaren','NRU'),
('capital:NZL','capital',174.7833,-41.3,'惠灵顿','Wellington','NZL'),
('capital:OMN','capital',58.5933,23.6133,'马斯喀特','Muscat','OMN'),
('capital:PAK','capital',73.1647,33.7019,'伊斯兰堡','Islamabad','PAK'),
('capital:PAN','capital',-79.535,8.97,'巴拿马城','Panama City','PAN'),
('capital:PER','capital',-77.052,-12.0461,'利马','Lima','PER'),
('capital:PHL','capital',120.9803,14.6061,'马尼拉','Manila','PHL'),
('capital:PLW','capital',134.6265,7.4874,'恩吉鲁穆德','Ngerulmud','PLW'),
('capital:PNG','capital',147.1925,-9.4647,'莫尔斯比港','Port Moresby','PNG'),
('capital:POL','capital',20.9981,52.2519,'华沙','Warsaw','POL'),
('capital:PRK','capital',125.7527,39.0214,'平壤','Pyongyang','PRK'),
('capital:PRT','capital',-9.1468,38.7247,'里斯本','Lisbon','PRT'),
('capital:PRY','capital',-57.6435,-25.2945,'亚松森','Asunción','PRY'),
('capital:PSE','capital',35.2137,31.7683,'东耶路撒冷','East Jerusalem','PSE'),
('capital:QAT','capital',51.533,25.2866,'多哈','Doha','QAT'),
('capital:ROU','capital',26.098,44.4353,'布加勒斯特','Bucharest','ROU'),
('capital:RUS','capital',37.6136,55.7541,'莫斯科','Moscow','RUS'),
('capital:RWA','capital',30.0586,-1.9516,'基加利','Kigali','RWA'),
('capital:SAU','capital',46.7708,24.6428,'利雅得','Riyadh','SAU'),
('capital:SDN','capital',32.5322,15.59,'喀土穆','Khartoum','SDN'),
('capital:SEN','capital',-17.4751,14.7178,'达喀尔','Dakar','SEN'),
('capital:SGP','capital',103.8539,1.295,'新加坡','Singapore','SGP'),
('capital:SLB','capital',159.9498,-9.438,'霍尼亚拉','Honiara','SLB'),
('capital:SLE','capital',-13.2362,8.472,'弗里敦','Freetown','SLE'),
('capital:SLV','capital',-89.205,13.7119,'圣萨尔瓦多','San Salvador','SLV'),
('capital:SMR','capital',12.4418,43.9361,'圣马力诺市','City of San Marino','SMR'),
('capital:SOM','capital',45.3647,2.0686,'摩加迪沙','Mogadishu','SOM'),
('capital:SRB','capital',20.466,44.8206,'贝尔格莱德','Belgrade','SRB'),
('capital:SSD','capital',31.58,4.83,'朱巴','Juba','SSD'),
('capital:STP','capital',6.7333,0.3334,'圣多美','São Tomé','STP'),
('capital:SUR','capital',-55.167,5.835,'帕拉马里博','Paramaribo','SUR'),
('capital:SVK','capital',17.117,48.15,'布拉迪斯拉发','Bratislava','SVK'),
('capital:SVN','capital',14.515,46.0553,'卢布尔雅那','Ljubljana','SVN'),
('capital:SWE','capital',18.0954,59.3527,'斯德哥尔摩','Stockholm','SWE'),
('capital:SWZ','capital',31.1333,-26.3167,'姆巴巴内','Mbabane','SWZ'),
('capital:SYC','capital',55.45,-4.6166,'维多利亚','Victoria','SYC'),
('capital:SYR','capital',36.2981,33.502,'大马士革','Damascus','SYR'),
('capital:TCD','capital',15.0472,12.115,'恩贾梅纳','N''Djamena','TCD'),
('capital:TGO','capital',1.2208,6.1339,'洛美','Lomé','TGO'),
('capital:THA','capital',100.5147,13.7519,'曼谷','Bangkok','THA'),
('capital:TJK','capital',68.7739,38.56,'杜尚别','Dushanbe','TJK'),
('capital:TKM','capital',58.3833,37.95,'阿什哈巴德','Ashgabat','TKM'),
('capital:TLS','capital',125.5795,-8.5594,'帝力','Dili','TLS'),
('capital:TON','capital',-175.2206,-21.1385,'努库阿洛法','Nuku''alofa','TON'),
('capital:TTO','capital',-61.517,10.652,'西班牙港','Port of Spain','TTO'),
('capital:TUN','capital',10.1797,36.8028,'突尼斯市','Tunis','TUN'),
('capital:TUR','capital',32.8624,39.9292,'安卡拉','Ankara','TUR'),
('capital:TUV','capital',179.2166,-8.5167,'富纳富提','Funafuti','TUV'),
('capital:TZA','capital',35.75,-6.1833,'多多马','Dodoma','TZA'),
('capital:UGA','capital',32.5814,0.3186,'坎帕拉','Kampala','UGA'),
('capital:UKR','capital',30.5147,50.4353,'基辅','Kyiv','UKR'),
('capital:URY','capital',-56.173,-34.8561,'蒙得维的亚','Montevideo','URY'),
('capital:USA','capital',-77.0114,38.9015,'华盛顿','Washington, D.C.','USA'),
('capital:UZB','capital',69.293,41.3136,'塔什干','Tashkent','UZB'),
('capital:VAT','capital',12.4534,41.9033,'梵蒂冈城','Vatican City','VAT'),
('capital:VCT','capital',-61.2121,13.1483,'金斯敦','Kingstown','VCT'),
('capital:VEN','capital',-66.919,10.5029,'加拉加斯','Caracas','VEN'),
('capital:VNM','capital',105.8481,21.0353,'河内','Hanoi','VNM'),
('capital:VUT','capital',168.3166,-17.7334,'维拉港','Port Vila','VUT'),
('capital:WSM','capital',-171.7386,-13.8415,'阿皮亚','Apia','WSM'),
('capital:YEM','capital',44.2046,15.3567,'萨那','Sana''a','YEM'),
('capital:ZAF','capital',28.2275,-25.705,'比勒陀利亚','Pretoria','ZAF'),
('capital:ZMB','capital',28.2814,-15.4147,'卢萨卡','Lusaka','ZMB'),
('capital:ZWE','capital',31.0428,-17.8158,'哈拉雷','Harare','ZWE')
on conflict (id) do update set lon=excluded.lon,lat=excluded.lat,title_zh=excluded.title_zh,title_en=excluded.title_en,country=excluded.country;
