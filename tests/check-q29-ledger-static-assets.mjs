import assert from 'node:assert/strict';
import {stageLedgerFetch as stage,ledgerNamespaceSql as inv} from '../d1-staging/app-native/stage-ledger-rollout.mjs';
import {productionLedgerFetch as prod,productionLedgerScheduled as cron} from '../d1-staging/app-native/production-ledger-rollout.mjs';
import {ledgerIntegrityDefinitions} from '../d1-staging/app-native/ledger-integrity.mjs';
const oldStage=stage;
import {handleBusinessStage} from '../d1-staging/app-native/business-stage-worker.mjs';
const stageOrigin='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',prodOrigin='https://zenryoku-smash-app-prd.zensuma.workers.dev',rev='a'.repeat(40);
const assets={'d1-sky-premium.css':'body{}','fixture.js':'void 0','sky-premium-icons.webp':'AA==','smash-nr-v2-N-01.webp':'AA==','private.html':'not eligible','private.pdf':'not eligible'};
const exact=ledgerIntegrityDefinitions.map(([name,sql])=>({name,sql,type:name==='app_native_ledger_integrity'?'table':name.startsWith('tr_')?'trigger':'index'}));
const stageEnv={APP_NATIVE_BFF_ORIGIN:stageOrigin,ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:'k'.repeat(48),PHASE39_BOOTSTRAP_SUB_SHA256:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'k'.repeat(48),APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:'9000000001-AbCd1234',LINE_LOGIN_CHANNEL_ID:'9000000001',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true',APP_NATIVE_MY_SMASH_ENABLED:'true'};
const prodEnv={APP_NATIVE_BFF_ORIGIN:prodOrigin,ZS_APP_PRODUCTION_REVISION:rev,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false'};
function fake({mode='exact',marker=true,ready=true}={}){const reads=[],writes=[];const db={prepare(sql){return {bind(...v){return {first(...args){reads.push([sql,v,args]);return {marker: marker?v[0]:'bad'}},all(){reads.push([sql,v]);throw Error('unexpected')}}},first(){reads.push([sql]);return {generation:ready?2:1}},all(){reads.push([sql]);assert.equal(sql,inv);return {success:mode!=='error',results:mode==='exact'?exact:mode==='legacy'?[]:mode==='partial'?exact.slice(1):[]}}}},batch(){writes.push(1);throw Error('unexpected write')}};return {db,reads,writes}}
const options={legacyAssets:assets,entryStageValidation:true,entryStageMenuValidation:true,entryStageBenefitsValidation:true};
const mk=(base,path,method='GET')=>new Request(base+path,{method});
for(const [path,expected] of [['/d1-app/d1-sky-premium.css',200],['/d1-app/liff/fixture.js?v=abc',200],['/d1-app/sky-premium-icons.webp',200],['/d1-app/liff/smash-nr-v2-N-01.webp',200]]) {
 const a=fake(),b=fake(),req=mk(stageOrigin,path); const handler=(r,e)=>handleBusinessStage(r,e,options);
 const x=await oldStage(req,{...stageEnv,APP_NATIVE_BFF_DB:a.db},handler,{revision:rev});const y=await stage(req,{...stageEnv,APP_NATIVE_BFF_DB:b.db},handler,{revision:rev},assets);
 console.log(path,x.status,y.status,a.reads.length,b.reads.length);assert.equal(x.status,expected);assert.equal(y.status,x.status);assert.equal(await y.text(),await x.text());assert.deepEqual([...y.headers],[...x.headers]);assert.ok(a.reads.some(r=>r[0]===inv));assert.ok(!b.reads.some(r=>r[0]===inv));assert.deepEqual(a.reads.filter(r=>r[0]!==inv),b.reads);assert.deepEqual(b.writes,[]);
}
for(const [scope,origin,env,call] of [['stage',stageOrigin,stageEnv,(r,e,h)=>stage(r,e,h,{revision:rev},assets)],['production',prodOrigin,prodEnv,(r,e,h)=>prod(r,e,h,rev,assets)]]){
 for(const p of ['/d1-app/liff/private.html','/d1-app/v1/ledger/read','/d1-app/liff/private.pdf','/d1-app/unknown.js','/d1-app/liff/fixture.js?token=unknown','/d1-app/liff/smash-sample-managed-S-0000000000000000.jpg']){
  const f=fake({mode:'partial'});let invoked=0;const res=await call(mk(origin,p),{...env,APP_NATIVE_BFF_DB:f.db},()=>{invoked++;return new Response('unsafe')});assert.equal(res.status,503,p);assert.equal(invoked,0);assert.equal(f.reads[0][0],inv);
 }
 for(const method of ['POST','HEAD']) {const f=fake({mode:'partial'});const res=await call(mk(origin,'/d1-app/liff/fixture.js',method),{...env,APP_NATIVE_BFF_DB:f.db},()=>new Response('unsafe'));assert.equal(res.status,503);assert.equal(f.reads[0][0],inv)}
 for(const attack of [db=>db.prepare('SELECT * FROM members').all(),db=>db.prepare('DELETE FROM ledger_rows').run(),db=>db.batch([]),db=>db.prepare("SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2").run()]){const f=fake();const res=await call(mk(origin,'/d1-app/liff/fixture.js'),{...env,APP_NATIVE_BFF_DB:f.db},(r,e)=>{attack(e.APP_NATIVE_BFF_DB);return new Response('unsafe')});assert.equal(res.status,503);assert.deepEqual(f.writes,[]);assert.deepEqual(f.reads,[])}
 const wrong=fake();assert.equal((await call(mk('https://wrong.example','/d1-app/liff/fixture.js'),{...env,APP_NATIVE_BFF_DB:wrong.db},()=>new Response('unsafe'))).status,503);assert.deepEqual(wrong.reads,[]);
 const certified=fake();let flag=null;await call(mk(origin,'/d1-app/v1/collection/view'),{...env,APP_NATIVE_BFF_DB:certified.db},(r,e)=>{flag=e.APP_NATIVE_LEDGER_INTEGRITY_V1;return new Response('ok')});assert.equal(flag,'true');assert.equal(certified.reads[0][0],inv);
}
const f=fake({mode:'partial'});await assert.rejects(cron({}, {...prodEnv,APP_NATIVE_BFF_DB:f.db},()=>{throw Error('must not run')},rev));assert.equal(f.reads[0][0],inv);
for(const flags of [{APP_NATIVE_DEVELOPER_ENABLED:'true'},{APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true'}]){
 const f=fake();await stage(mk(stageOrigin,'/d1-app/liff/fixture.js'),{...stageEnv,...flags,APP_NATIVE_BFF_DB:f.db},()=>new Response('ok'),{revision:rev},assets);assert.equal(f.reads[0][0],inv);
}
for(const patch of [{marker:false},{ready:false}]){
 const f=fake(patch),g=fake(patch),request=mk(stageOrigin,'/d1-app/liff/fixture.js'),h=(r,e)=>handleBusinessStage(r,e,options);const before=await stage(request,{...stageEnv,APP_NATIVE_BFF_DB:g.db},h,{revision:rev}),after=await stage(request,{...stageEnv,APP_NATIVE_BFF_DB:f.db},h,{revision:rev},assets);assert.equal(after.status,before.status);assert.equal(await after.text(),await before.text());
}
console.log('PASS exact static asset equivalent, origin, scope, wrong method/path/query, missing dynamic overlay, deny business read/write and scheduled guard retained');

// Approved public menu scope: exact six build-owned files, not LIFF state,
// API, authenticated context, unknown routes or arbitrary DB statements.
import * as stageMiniMenu from '../d1-staging/app-native/miniapp-menu.mjs';
import {isLedgerIndependentPublicMenu,ledgerIdleProbeTick,tryLedgerIdleProbe} from '../d1-staging/app-native/stage-ledger-rollout.mjs';
import {entryMenuVisibilitySql} from '../d1-staging/app-native/tournament-entry-notice.mjs';
import {ENTRY_MENU_CRON,ENTRY_MENU_IDLE_PROOF,entryMenuIdleSql,reconcileEntryMenus} from '../d1-staging/app-native/tournament-entry-menu-sync.mjs';
const menuAssets={'miniapp-menu.html':'<!doctype html><title>fixture</title>','miniapp-menu.css':'body{}','miniapp-menu.js':'void 0','miniapp-menu-logo.webp':'AA==','miniapp-reward-profile.svg':'<svg/>','miniapp-reward-gacha.svg':'<svg/>'};
const menuPaths=['/d1-app/miniapp-menu',...['menu.css','menu.js','logo.webp','reward-profile.svg','reward-gacha.svg'].map(p=>'/d1-app/miniapp-menu/'+p)];
const menuStageEnv={...stageEnv,APP_NATIVE_LINE_CHANNEL_SECRET:'1'.repeat(32),APP_NATIVE_AUTH_KEY_HEX:'2'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'3'.repeat(64)};
const menuHandler=(r,e)=>handleBusinessStage(r,e,{...options,miniMenu:{...stageMiniMenu,assets:menuAssets}});
for(const p of menuPaths){
 const a=fake(),b=fake({mode:'partial'}),request=mk(stageOrigin,p);
 const x=await stage(request,{...menuStageEnv,APP_NATIVE_BFF_DB:a.db},menuHandler,{revision:rev},assets);
 const y=await stage(request,{...menuStageEnv,APP_NATIVE_BFF_DB:b.db},menuHandler,{revision:rev},assets,menuAssets);
 assert.equal(x.status,200,p);assert.equal(y.status,200,p);assert.deepEqual([...y.headers],[...x.headers]);assert.deepEqual(new Uint8Array(await y.arrayBuffer()),new Uint8Array(await x.arrayBuffer()));assert.deepEqual(b.reads,a.reads.filter(r=>r[0]!==inv));assert.equal(b.reads.length,2);assert.deepEqual(b.writes,[]);
 for(const patch of [{marker:false},{ready:false}]){
  const f=fake(patch),g=fake(patch),before=await stage(request,{...menuStageEnv,APP_NATIVE_BFF_DB:f.db},menuHandler,{revision:rev},assets),after=await stage(request,{...menuStageEnv,APP_NATIVE_BFF_DB:g.db},menuHandler,{revision:rev},assets,menuAssets);
  assert.equal(before.status,after.status,p);assert.deepEqual(new Uint8Array(await before.arrayBuffer()),new Uint8Array(await after.arrayBuffer()));assert.deepEqual(g.writes,[]);
 }
}
for(const [p,method] of [['/d1-app/miniapp-menu?liff.state=x','GET'],['/d1-app/miniapp-menu#fragment','GET'],['/d1-app/miniapp-menu?','GET'],['/d1-app/miniapp-menu#','GET'],['/d1-app/miniapp-menu/menu%2Ecss','GET'],['/d1-app/miniapp-menu%2Fmenu.css','GET'],['/d1-app/miniapp-menu/menu.css?v=x','GET'],['/d1-app/miniapp-menu/','GET'],['/d1-app/miniapp-menu/unknown.svg','GET'],['/d1-app/v1/miniapp-menu/context','GET'],['/d1-app/v1/miniapp-menu/summary','GET'],['/d1-app/miniapp-menu','POST'],['/d1-app/miniapp-menu','HEAD']]){
 const r=mk(stageOrigin,p,method),f=fake({mode:'partial'});assert.equal(isLedgerIndependentPublicMenu(r,menuAssets),false);
 assert.equal((await stage(r,{...menuStageEnv,APP_NATIVE_BFF_DB:f.db},menuHandler,{revision:rev},assets,menuAssets)).status,503,p);assert.equal(f.reads[0][0],inv);
}
assert.equal(isLedgerIndependentPublicMenu(mk(stageOrigin,menuPaths[0]),{}),false);
console.log('PASS stage exact six public menu files, unchanged body/headers, marker/ready and nonpublic boundaries');

// Hourly complete check on the existing Cron; no new scheduling or write.
// The actual A48 epoch, menu visibility and active-member progress must prove
// idle. Tests inject only fabricated local D1 results; provider calls fail.
const day=Date.parse('2027-01-01T15:00:00Z'); // JST midnight
const tick=n=>({cron:ENTRY_MENU_CRON,scheduledTime:day+n*300000});
assert.equal(Array.from({length:288},(_,n)=>tick(n)).filter(x=>ledgerIdleProbeTick(x,x.scheduledTime+1)).length,264);
for(const x of [undefined,{},tick(0),tick(12),tick(24),{cron:'0 15 * * *',scheduledTime:day+300000},{cron:ENTRY_MENU_CRON,scheduledTime:String(day+300000)},{cron:ENTRY_MENU_CRON,scheduledTime:day+300001},{cron:ENTRY_MENU_CRON,scheduledTime:NaN},{cron:ENTRY_MENU_CRON,scheduledTime:-300000},{cron:ENTRY_MENU_CRON,scheduledTime:8640000000000001}])assert.equal(ledgerIdleProbeTick(x,Number(x?.scheduledTime)+1),false);
for(const now of [day,NaN,Infinity,day+600000,day+900000])assert.equal(ledgerIdleProbeTick(tick(1),now),false);
assert.equal(ledgerIdleProbeTick(tick(1),day+599999),true);
const actualNow=Date.now;Date.now=()=>day+300001;
try{
const goodIdle={generation:1000002000030,desired:0,pending:0,lease_until_ms:0,blocked_until_ms:0};
const markerSql="SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1",readySql="SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2";
const menuCronEnv={...prodEnv,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'};
let externalCalls=0;
const external=()=>{externalCalls++;throw Error('no provider')};
function probeFixture({idle=[goodIdle],visible=[{visible:0}],mode='exact',marker=true,ready=true,readError=false}={}){
 const reads=[],writes=[];
 function statement(sql,values=[]){return {sql,values,bind(...v){return statement(sql,v)},async first(){reads.push(sql);if(sql===markerSql)return {marker:marker?values[0]:'bad'};if(sql===readySql)return {generation:ready?2:1};throw Error('wrong first')},async all(){reads.push(sql);assert.equal(sql,inv);return {success:true,results:mode==='exact'?exact:mode==='partial'?exact.slice(1):[]}},run(){writes.push(sql);throw Error('wrong write')}}}
 const db={prepare:sql=>statement(sql),async batch(ss){return ss.map(s=>{if(![entryMenuVisibilitySql,entryMenuIdleSql].includes(s.sql)){writes.push(s.sql);throw Error('wrong batch')}reads.push(s.sql);if(readError)throw Error('fixture failure');return {success:true,results:s.sql===entryMenuVisibilitySql?visible:idle}})}};
 return {db,reads,writes};
}
const probe=async(c,e,o)=>{
 const db=e.APP_NATIVE_BFF_DB;
 if((await db.prepare(markerSql).bind('ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1').first())?.marker!=='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1'||(await db.prepare(readySql).first())?.generation!==2)throw Error('fixture gates');
 return reconcileEntryMenus({env:e,clock:()=>new Date(day+300000),menuReady:()=>true,stageCatalogEpoch:2,probeOnly:o.entryMenuIdleProbe,fetchImpl:o.fetchImpl,issueToken:external,syncUser:external});
};
const oldFull=async(c,e)=>{assert.equal(e.APP_NATIVE_LEDGER_INTEGRITY_V1,'true');return {full:true};};
for(const mode of ['exact','partial']){
 const f=probeFixture({mode}),result=await cron(tick(1),{...menuCronEnv,APP_NATIVE_BFF_DB:f.db},oldFull,rev,probe);
 assert.deepEqual(result,ENTRY_MENU_IDLE_PROOF);assert.deepEqual(f.reads,[markerSql,readySql,entryMenuVisibilitySql,entryMenuIdleSql]);assert.deepEqual(f.writes,[]);
}
for(const x of [tick(0),tick(12),tick(24),{cron:ENTRY_MENU_CRON,scheduledTime:'bad'},{cron:'0 15 * * *',scheduledTime:day}]){
 const f=probeFixture();assert.deepEqual(await cron(x,{...menuCronEnv,APP_NATIVE_BFF_DB:f.db},oldFull,rev,probe),{full:true});assert.deepEqual(f.reads,[inv]);
 const g=probeFixture({mode:'partial'});await assert.rejects(cron(x,{...menuCronEnv,APP_NATIVE_BFF_DB:g.db},oldFull,rev,probe));assert.deepEqual(g.reads,[inv]);
}
const badIdle=[
 ...[false,null,undefined,'0',1].map(pending=>[{...goodIdle,pending}]),
 ...['1000002000030',0,1000001000030].map(generation=>[{...goodIdle,generation}]),
 ...[-1,null,'0'].map(lease_until_ms=>[{...goodIdle,lease_until_ms}]),
 ...[-1,null,'0'].map(blocked_until_ms=>[{...goodIdle,blocked_until_ms}]),
 ...[1,'0'].map(desired=>[{...goodIdle,desired}]),[],[goodIdle,goodIdle]
];
for(const patch of [...badIdle.map(idle=>({idle})),...[[{visible:1}],[{visible:false}],[{visible:'0'}],[],[{visible:0},{visible:0}]].map(visible=>({visible})),{marker:false},{ready:false},{readError:true}]){
 const f=probeFixture(patch);assert.deepEqual(await cron(tick(1),{...menuCronEnv,APP_NATIVE_BFF_DB:f.db},oldFull,rev,probe),{full:true});assert.equal(f.reads.at(-1),inv);assert.deepEqual(f.writes,[]);
 const g=probeFixture({...patch,mode:'partial'});await assert.rejects(cron(tick(1),{...menuCronEnv,APP_NATIVE_BFF_DB:g.db},oldFull,rev,probe));assert.equal(g.reads.at(-1),inv);assert.deepEqual(g.writes,[]);
}
for(const attack of [e=>e.APP_NATIVE_BFF_DB.prepare('SELECT * FROM members').all(),e=>e.APP_NATIVE_BFF_DB.prepare('DELETE FROM ledger_rows').run(),e=>e.APP_NATIVE_BFF_DB.batch([]),e=>e.APP_NATIVE_BFF_DB.batch([{}]),e=>e.APP_NATIVE_BFF_DB.prepare(entryMenuVisibilitySql).bind('2027-01-02','2027-01-03','2027-01-02','2027-01-02'),()=>ENTRY_MENU_IDLE_PROOF,(e,o)=>o.fetchImpl('https://fixture.invalid')]){
 const f=probeFixture();assert.equal(await tryLedgerIdleProbe(tick(1),{...menuCronEnv,APP_NATIVE_BFF_DB:f.db},'production',(c,e,o)=>attack(e,o)),null);assert.deepEqual(f.writes,[]);assert.deepEqual(f.reads,[]);
}
assert.equal(externalCalls,0);
// A proof completed after the next scheduled slot never bypasses the gate.
const crossing=probeFixture();assert.equal(await tryLedgerIdleProbe(tick(1),{...menuCronEnv,APP_NATIVE_BFF_DB:crossing.db},'production',async(c,e,o)=>{const r=await probe(c,e,o);Date.now=()=>day+600000;return r;}),null);
assert.deepEqual(crossing.writes,[]);
console.log('PASS hourly complete check, strict idle proof, all malformed/changed/unknown cases fall back, no writes/provider/replay');
}finally{Date.now=actualNow;}
