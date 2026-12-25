const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../dist/odds.js'),'utf8'));
const {extensionOdds,createTransitous,httpOddsSource}=globalThis.KurtOdds;
const golden=require('./golden.json');
const data=path.join(__dirname,'../../frontend/public/data/odds');
const read=file=>JSON.parse(fs.readFileSync(path.join(data,file),'utf8'));
const odds={
  index:async()=>read('index-v2.json'),
  train:async(type,number)=>fs.existsSync(path.join(data,`trains/${type}-${number}.json`))?read(`trains/${type}-${number}.json`):null,
};
const transitous={
  route:async url=>{
    const u=new URL(url);
    return Response.json(u.pathname==='/api/v1/geocode'?golden.geocode[u.searchParams.get('text')]||[]:golden.plan);
  },
  down:async()=>new Response('',{status:404}),
  none:async()=>{throw new Error('Transitous must not be called without a start station');},
};
for(const c of golden.cases) test(`matches POST /api/ext/odds with Transitous ${c.transitous}`,async()=>{
  const tr=createTransitous({fetch:transitous[c.transitous],storage:null,cacheStorage:null});
  assert.deepEqual(await extensionOdds(c.body,{odds,tr}),c.expected);
});
test('on-time chance comes only on request and never beats the late odds',async()=>{
  let shown=0;
  for(const c of golden.cases){
    const tr=createTransitous({fetch:transitous[c.transitous],storage:null,cacheStorage:null});
    const {results}=await extensionOdds({...c.body,on_time:true,on_time_scope:'weekday'},{odds,tr});
    for(const [i,r] of results.entries()){
      const {on_time,on_time_runs,on_time_n,on_time_scope,on_time_late,on_time_late_runs,on_time_late_scope,...rest}=r;
      assert.deepEqual(rest,c.expected.results[i]);
      if(r.p20===null){assert.equal(on_time,undefined);continue;}
      shown++;
      assert.ok(on_time>0&&on_time<=1-r.p20,`${r.train}: ${on_time} vs ${r.p20}`);
      assert.ok(on_time_runs>=0&&on_time_runs<=r.n-r.late);
    }
  }
  assert.ok(shown>0);
  // ICE 785 to München Hbf, recomputed from trains/ICE-785.json so a data refresh keeps this test valid.
  // Rows: [station, eva, name, weekday, n, cancelled, ge5 … ge120, first, last]; a cancelled run counts as late,
  // the late band is the bucket of the median late run without cancellations and needs 10 late runs.
  const rows=read('trains/ICE-785.json').rows.filter(r=>r[0]==='muenchen');
  const typeRate=read('index-v2.json').type_rates.ICE.ge5;
  const sum=rs=>rs.reduce((t,r)=>t.map((v,i)=>v+r[i+4]),Array(11).fill(0)); // [n, cancelled, ge5 … ge120]
  const shrink=(k,n,p)=>(k+50*p)/(n+50);
  const band=([,cancelled,...ge])=>{
    const late=ge.map(v=>v-cancelled), buckets=[5,10,15,20,30,45,60,90,120];
    if(late[0]<10) return [null,late[0]];
    const low=late.findIndex(v=>v<=late[0]/2), high=late.findIndex(v=>v<late[0]/2);
    return [[low===-1?120:buckets[low-1],high===-1?null:buckets[high]],late[0]];
  };
  const all=sum(rows), allRate=shrink(all[2],all[0],typeRate);
  const expect=(day,scope)=>{
    const end=scope==='all'?all:sum(rows.filter(r=>r[3]===day));
    const p=scope==='all'?allRate:shrink(end[2],end[0],allRate);
    const own=band(end), [late,lateRuns]=own[0]||scope==='all'?own:band(all);
    return ['ICE 785',1-p,end[0]-end[2],end[0],scope,late,lateRuns,own[0]?scope:'all'];
  };
  const c=golden.cases[1]; // Saturday 2026-11-21
  const tr=createTransitous({fetch:transitous[c.transitous],storage:null,cacheStorage:null});
  const first=async(extra)=>(await extensionOdds({...c.body,on_time:true,...extra},{odds,tr})).results[0];
  const pick=r=>[r.train,r.on_time,r.on_time_runs,r.on_time_n,r.on_time_scope,r.on_time_late,r.on_time_late_runs,r.on_time_late_scope];
  const check=(got,want)=>{ // on_time is rounded to 4 places with ties to even
    assert.ok(Math.abs(got[1]-want[1])<0.0001,`${got[1]} vs ${want[1]}`);
    assert.deepEqual([...got.slice(0,1),...got.slice(2)],[...want.slice(0,1),...want.slice(2)]);
  };
  check(pick(await first({on_time_scope:'weekday'})),expect(5,'weekday'));
  check(pick(await first({})),expect(null,'all'));
  const sunday={connections:[{dep:'10:00',arr:'14:00',trains:['ICE 785'],date:'2026-11-22'}],on_time_scope:'weekday'};
  check(pick(await first(sunday)),expect(6,'weekday'));
  await assert.rejects(extensionOdds({...c.body,on_time:true,on_time_scope:'monday'},{odds,tr}));
  const route=await first({on_time_scope:'route'});
  assert.deepEqual([route.on_time_route_fallback,route.on_time_scope,route.on_time],[true,'all',(await first({})).on_time]);
});
test('an unreachable site gives no odds and does not throw',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>{throw new TypeError('fetch failed');};
  try {
    const tr=createTransitous({storage:null,cacheStorage:null});
    const body=golden.cases[0].body;
    const response=await extensionOdds(body,{odds:httpOddsSource('https://kurt.invalid/data'),tr});
    assert.equal(response.results.length,body.connections.length);
    assert.ok(response.results.every(r=>r.p20===null && r.basis==='none' && !r.kurt));
    assert.equal(response.kurt,null);
  } finally { globalThis.fetch=original; }
});

test('default site is kurtfaehrt.de and localhost is only an optional permission',()=>{
  const origin='https://kurtfaehrt.de';
  const manifest=require('../manifest.json');
  assert.ok(manifest.host_permissions.includes(origin+'/*'));
  for(const host of ['http://127.0.0.1/*','http://localhost/*']) {
    assert.ok(!manifest.host_permissions.includes(host));
    assert.ok(manifest.optional_host_permissions.includes(host));
  }
  for(const name of ['sw.js','content.js','options.js','popup.js','options.html']) {
    assert.ok(fs.readFileSync(path.join(__dirname,'../src',name),'utf8').includes(origin),name);
  }
});

test('saved legacy default migrates once while custom origins stay unchanged',async()=>{
  for(const legacy of ['https://65-108-33-75.sslip.io','https://kurt-34y.pages.dev']) {
  let server=legacy, writes=0;
  const context=vm.createContext({
    AbortController, importScripts(){},
    chrome:{
      declarativeNetRequest:{updateSessionRules:async()=>{}},
      runtime:{id:'test',getManifest:()=>({version:'1'}),onMessage:{addListener(){}},onInstalled:{addListener(){}}},
      tabs:{TAB_ID_NONE:-1,onRemoved:{addListener(){}}},
      storage:{sync:{
        get:async defaults=>({...defaults,server}),
        set:async value=>{server=value.server;writes++;},
      },onChanged:{addListener(){}}},
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/sw.js'),'utf8'),context);
  assert.equal((await vm.runInContext('settings()',context)).server,'https://kurtfaehrt.de');
  await vm.runInContext('settings()',context);
  assert.equal(writes,1);
  for(const custom of ['https://custom.example','http://localhost:5710',legacy+'/']) {
    server=custom;
    assert.equal((await vm.runInContext('settings()',context)).server,custom);
  }
  assert.equal(writes,1);
  }
});

test('ungranted synced server falls back without changing the saved origin; off means no requests',async()=>{
  let agreed=false, enabled=true, granted=false, requested, signal, listener, changed;
  const saved='http://localhost:5710';
  const context=vm.createContext({URL, AbortController, setTimeout, clearTimeout, importScripts(){},
    KurtOdds:{httpOddsSource:(server,init)=>{requested=server;signal=init.signal;return {index:async()=>({meta:{}})};}},
    chrome:{
      permissions:{contains:async()=>granted},
      declarativeNetRequest:{updateSessionRules:async()=>{}},
      runtime:{id:'test',getManifest:()=>({version:'1'}),onMessage:{addListener(fn){listener=fn;}},onInstalled:{addListener(){}}},
      tabs:{TAB_ID_NONE:-1,onRemoved:{addListener(){}}},
      storage:{onChanged:{addListener(fn){changed=fn;}},local:{get:async()=>({consent:agreed,enabled})},sync:{get:async defaults=>({...defaults,server:saved}),set:async()=>assert.fail('must retain saved origin')}},
    }});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/sw.js'),'utf8'),context);
  const send=()=>new Promise(resolve=>listener({type:'health'},{},resolve));
  assert.equal((await send()).consent,false);
  assert.equal(requested,undefined,'no request before the user agrees');
  agreed=true;
  assert.equal((await send()).fallback,true);
  assert.equal(requested,'https://kurtfaehrt.de/data');
  granted=true;
  assert.equal((await send()).fallback,false);
  assert.equal(requested,saved+'/data');
  enabled=false;
  changed({enabled:{newValue:false}},'local');
  assert.equal(signal.aborted,true,'switching off cancels running requests');
  requested=undefined;
  assert.equal((await send()).ok,false);
  assert.equal(requested,undefined);
});

test('train files load concurrently',{timeout:2000},async()=>{
  const body=golden.cases[0].body;
  const started=new Set();
  let release;
  const barrier=new Promise(resolve=>{release=resolve;});
  const trains=new Set(body.connections.map(c=>c.trains.at(-1).replace(/(?<=[A-Za-z])(?=\d)/g,' ')).filter(t=>/^ICE /.test(t) && read('index-v2.json').numbers[t.split(' ')[1]]?.includes('ICE')));
  assert.ok(trains.size>1);
  const work=extensionOdds({...body,from:null},{tr:{},odds:{...odds,train:async(type,number)=>{
    started.add(type+' '+number);
    if(started.size===trains.size) release();
    await barrier;
    return odds.train(type,number);
  }}});
  const response=await work;
  assert.equal(response.results.length,body.connections.length);
  assert.ok(response.results.some(r=>r.p20!==null));
});

test('a failed train file leaves successful cards usable',async()=>{
  const body={...golden.cases[0].body,from:null};
  const response=await extensionOdds(body,{tr:{},odds:{...odds,train:async(type,number)=>{
    if(number==='599') throw new Error('file timed out');
    return odds.train(type,number);
  }}});
  assert.equal(response.results[0].p20,null);
  assert.ok(response.results.some(r=>r.p20!==null));
});
test('route scope boards where Transitous puts the last train, also after a regional feeder',async()=>{
  const plan=JSON.parse(JSON.stringify(golden.plan));
  plan.itineraries[0].legs[0].routeShortName='RE 1';
  const tr=createTransitous({fetch:async url=>Response.json(new URL(url).pathname==='/api/v1/geocode'?golden.geocode[new URL(url).searchParams.get('text')]||[]:plan),storage:null,cacheStorage:null});
  const rows=[[4,40,0,12,9,6,4,2,1,1,0,0]];
  const routed={...odds,route:async key=>key==='fulda'?{muenchen:{trains:2,rows}}:null};
  const body={...golden.cases[0].body,connections:[{dep:'06:00',arr:'12:00',trains:['RE 1','ICE 599']}],on_time:true,on_time_scope:'route'};
  const [r]=(await extensionOdds(body,{odds:routed,tr})).results;
  assert.deepEqual([r.basis,r.on_time_scope,r.on_time_n,r.on_time_route?.from],['last_train','route',40,'Fulda']);
});

test('an excluded card gets no odds and is never the pick or a backup',async()=>{
  const tr=createTransitous({fetch:transitous.none,storage:null,cacheStorage:null});
  // Every recorded run counts as late (ge5 … ge120 = n), so ICE 785 always has pick-worthy odds.
  const late={...odds,train:async(...a)=>{
    const file=await odds.train(...a);
    return file && {...file,rows:file.rows.map(r=>r.map((v,i)=>i>=6&&i<=14?r[4]:v))};
  }};
  const run=(...connections)=>extensionOdds({to:'München Hbf',date:'2026-11-14',connections},{odds:late,tr});
  const booked={dep:'08:00',arr:'12:00',trains:['ICE 785']}, backup={dep:'08:30',arr:'12:10',trains:['ICE 99999']};
  assert.equal((await run(booked,backup)).kurt,0);
  for(const flagged of [{...backup,excluded:true},{...backup,trains:['FlixTrain 1238','ICE 99999']},{...backup,trains:[],excluded:true}]) assert.equal((await run(booked,flagged)).kurt,null);
  const {kurt,results:[flagged]}=await run({...booked,excluded:true},backup);
  assert.deepEqual([kurt,flagged.i,flagged.p20,flagged.basis],[null,0,null,'none']);
  await assert.rejects(run({...booked,excluded:'yes'}),/Invalid odds request/);
});

// Real index, made-up similar-train files: only Hamburg Hbf → München Hbf (12:00) has enough runs.
const similar=(extra={})=>({...odds,
  train:async()=>assert.fail('number odds must not load in the new timetable'),
  similarMeta:async()=>({date_from:'2025-11-01',date_to:'2026-10-31',rate:0.3,type_rates:{ICE:0.3}}),
  similar:async key=>key==='hamburg'?{muenchen:{IC:[[360,...Array(7).fill(20),...Array(7).fill(12)]]}}:null,...extra});
const offline=()=>createTransitous({fetch:transitous.down,storage:null,cacheStorage:null});
const direct={dep:'06:00',arr:'12:00',trains:['ICE 1'],changes:0}, later={...direct,dep:'06:30',trains:['ICE 2']};
const trip=(extra,connections=[direct,later])=>({from:'Hamburg Hbf',to:'München Hbf',date:'2026-12-14',connections,...extra});

test('new-timetable badges use similar trains and need one clear station',async()=>{
  const run=(...a)=>extensionOdds(trip(...a),{odds:similar(),tr:offline()});
  const {kurt,results:[first]}=await run({on_time:true,on_time_scope:'route'});
  assert.deepEqual([kurt,first.kurt_tie,first.basis,first.n,first.late,first.p60,first.on_time],[0,true,'similar',140,null,null,undefined]);
  const [other]=(await run({},[{...direct,trains:['ICE 9999']}])).results;
  assert.deepEqual([other.p20,other.n],[first.p20,first.n]);
  // Without Transitous the change station is unknown.
  for(const [connection,reason] of [[{...direct,trains:['ICE 1','ICE 2']},'lookup'],[{...direct,trains:['RE 1','ICE 2']},'changes'],[{...direct,changes:1},'changes'],[{...direct,changes:2,trains:['ICE 1','ICE 2']},'changes']]) {
    const [r]=(await run({on_time:true},[connection])).results;
    assert.deepEqual([r.p20,r.basis,r.no_odds,r.on_time],[null,'none',reason,undefined]);
  }
  for(const names of [{from:'Hamburg'},{from:null},{to:'München'}]) {
    const response=await run(names);
    assert.deepEqual([response.kurt,response.results[0].p20,response.results[0].no_odds],[null,null,'station'],JSON.stringify(names));
  }
  assert.equal((await run({to:'München',to_eva:'8000261'})).results[0].basis,'similar');
  // A card that doesn't say it's direct may hide a change; a 26-hour trip on 12 December arrives in the new timetable.
  assert.equal((await run({},[{...direct,changes:null}])).results[0].p20,null);
  const long=(await run({date:'2026-12-12'},[{dep:'08:00',arr:'10:00',duration:1560,changes:1,trains:['ICE 1','ICE 2']}])).results[0];
  assert.deepEqual([long.weekday,long.p20,long.no_odds],['Sunday',null,'lookup']);
  // 23 h 30 min over the spring clock change: 08:00 to 08:30 the next day.
  assert.equal((await run({date:'2027-03-27'},[{...direct,dep:'08:00',arr:'08:30',duration:1410}])).results[0].weekday,'Sunday');
  // 20 minutes in the repeated hour of the autumn clock change: 02:50 to 02:10 the same Sunday.
  assert.equal((await run({date:'2027-10-31'},[{...direct,dep:'02:50',arr:'02:10',duration:20}])).results[0].weekday,'Sunday');
  // An arrival in the skipped spring hour has no instant, yet doesn't break the batch.
  assert.equal((await run({date:'2027-03-27'},[{...direct,dep:'08:00',arr:'02:30'}])).results[0].weekday,'Sunday');
  const [missing]=(await extensionOdds(trip({}),{odds:similar({similar:async()=>null}),tr:offline()})).results;
  assert.deepEqual([missing.p20,missing.basis],[null,'none']);
});

test('the boarding station comes from the same trip on Transitous, never from another day',async()=>{
  const plan=day=>({itineraries:[{startTime:`${day}T05:00:00Z`,legs:[{tripId:'a',routeShortName:'ICE 1',from:{name:'Hamburg Hbf'},to:{name:'München Hbf'},
    scheduledStartTime:`${day}T05:00:00Z`,scheduledEndTime:`${day}T11:00:00Z`}]}]});
  const run=async(day,connections)=>{
    const tr=createTransitous({storage:null,cacheStorage:null,fetch:async url=>Response.json(new URL(url).pathname==='/api/v1/geocode'?golden.geocode['Hamburg Hbf']:plan(day))});
    return (await extensionOdds(trip({from:'Hamburg',to:'München',date:day},connections),{odds:similar(),tr})).results.at(-1);
  };
  assert.equal((await run('2026-12-14',[direct])).basis,'similar');
  assert.equal((await run('2026-12-14',[{...direct,changes:null}])).basis,'similar');
  assert.equal((await run('2026-12-14',[direct,{...direct,date:'2026-12-15'}])).no_odds,'station');
});

test('one change gives the app’s number when Transitous has the same trains and times',async()=>{
  const {getPicks}=await import('../../frontend/src/core/picks.ts');
  // The golden route (ICE 591 to Fulda, ICE 599 on to München) in the new timetable, on another Friday.
  let plan=JSON.parse(JSON.stringify(golden.plan).replaceAll('2026-11-20','2027-01-15'));
  let plans=0;
  const tr=()=>createTransitous({storage:null,cacheStorage:null,fetch:async url=>{
    const u=new URL(url);
    if(u.pathname!=='/api/v1/geocode') plans++;
    return Response.json(u.pathname==='/api/v1/geocode'?golden.geocode[u.searchParams.get('text')]:plan);
  }});
  const rows=late=>({IC:[[360,...Array(7).fill(20),...Array(7).fill(late)],[540,...Array(7).fill(20),...Array(7).fill(late)]]});
  const source=similar({similar:async key=>key==='fulda'?{muenchen:rows(12)}:null,
    similarMiss:async key=>key==='hamburg'?{fulda:{IC:[[360,100,60,40,30,20,10,5]]}}:null,
    similarMissMeta:async()=>({type_rates:{ICE:[0.5,0.4,0.35,0.3,0.2,0.1]}})});
  const {picks}=await getPicks({tr:tr(),odds:source,now:new Date('2027-01-14T12:00:00Z')},{from:'Hamburg Hbf',to:'München Hbf',date:'2027-01-15',time:'06:00'});
  const app=picks.find(p=>p.changes===1), clock=t=>new Date(t).toLocaleTimeString('de-DE',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'});
  const card={dep:clock(app.dep),arr:clock(app.arr),trains:app.legs.map(l=>l.train),changes:1};
  const run=async connection=>(await extensionOdds(trip({date:'2027-01-15'},[connection]),{odds:source,tr:tr()})).results[0];
  const before=plans, got=await run(card);
  assert.equal(plans-before,1);
  assert.ok(app.odds.p20>0);
  assert.deepEqual([got.p20,got.n,got.change,got.basis],[app.odds.p20,app.odds.n,app.odds.change,'similar']);
  for(const other of [{trains:['ICE 1',card.trains[1]]},{arr:'23:59'}]) {
    const r=await run({...card,...other});
    assert.deepEqual([r.p20,r.no_odds],[null,'lookup']);
  }
  // A trip with another arrival, listed first, doesn't hide the right one.
  const same=plan.itineraries.find(it=>it.legs.filter(l=>l.tripId).map(l=>l.tripId).join()===app.legs.map(l=>l.trip_id).join());
  const other=JSON.parse(JSON.stringify(same)), [one,two]=other.legs.filter(l=>l.tripId), end=two.scheduledEndTime;
  plan={...plan,itineraries:[other,...plan.itineraries]};
  one.tripId+='x'; two.scheduledEndTime='2027-01-15T22:00:00Z';
  assert.equal((await run(card)).p20,app.odds.p20);
  // The two trains also meet at another station: no number, since the card doesn't say where to change.
  two.scheduledEndTime=end; one.to.name=two.from.name='Kassel-Wilhelmshöhe';
  const either=await run(card);
  assert.deepEqual([either.p20,either.no_odds],[null,'station']);
});

test('a page with trips on both sides of the timetable change gets no pick',async()=>{
  const late={...similar(),train:async(...a)=>{
    const file=await odds.train(...a);
    return file && {...file,rows:file.rows.map(r=>r.map((v,i)=>i>=6&&i<=14?r[4]:v))};
  }};
  const old={dep:'08:00',arr:'12:00',trains:['ICE 785'],date:'2026-12-11'};
  const run=connections=>extensionOdds(trip({date:'2026-12-11'},connections),{odds:late,tr:offline()});
  const next=[{...direct,date:'2026-12-14'},{...later,date:'2026-12-14'}];
  const mixed=await run([old,{...old,dep:'08:30',trains:['ICE 99999']},...next]);
  assert.deepEqual(mixed.results.map(r=>r.basis),['history','none','similar','similar']);
  assert.equal(mixed.kurt,null);
  assert.equal((await run(next)).kurt,0);
});
