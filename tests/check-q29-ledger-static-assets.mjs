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
