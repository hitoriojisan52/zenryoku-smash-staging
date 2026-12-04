'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createReset,createClient,remaining,versionHash}=require('../scripts/app-native-production-version-reset.cjs');
const {targetCommitment}=require('../scripts/app-native-production-initialization-execution.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const account='1'.repeat(32),worker='2'.repeat(32),db='12345678-1234-1234-1234-123456789012';
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
const main='d1-staging/app-native/production-initialization-worker.generated.mjs',bytes=Buffer.from('export default {}');
const digest=hash(JSON.stringify([[main,hash(bytes)]]));
const pins=ids.map((id,i)=>({hash:versionHash(id),digest,revision:'3'.repeat(40),number:i+1,from:1796000000+i*2000,until:1796001800+i*2000}));
const target=targetCommitment({accountId:account,workerId:worker,databaseId:db});
const wp='workers/workers/'+worker,sp='workers/scripts/'+spec.worker;
const arr=items=>({success:true,errors:[],result:items,result_info:{page:1,count:items.length,total_count:items.length,total_pages:1}});
const ok=result=>({success:true,errors:[],result});
function version(id,i){
 const p=pins[i],plain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_SETUP_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:spec.origin,LINE_LOGIN_CHANNEL_ID:'2012934945',ZS_APP_PRODUCTION_REVISION:p.revision,ZS_APP_PRODUCTION_SETUP_MODE:'active',ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PROD_INIT_FROM:String(p.from),ZS_APP_PROD_INIT_UNTIL:String(p.until)};
 return {id,number:p.number,urls:[],main_module:main,compatibility_date:'2026-11-24',cache_options:{enabled:false},created_on:new Date((p.from+10)*1000).toISOString(),bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id:db},...Object.entries(plain).map(([name,text])=>({name,type:'plain_text',text})),...['APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256'].map(name=>({name,type:'secret_text'})),{name:'ZS_APP_PROD_INIT_RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}],modules:[{name:main,content_type:'application/javascript+module',content_base64:bytes.toString('base64')}]};
}
function fixture(opts={}){
 let live=ids.slice(),writes=[],calls=0,auth=0;
 const request=async({method='GET',path})=>{
  calls++;
  if(method==='DELETE'){
   writes.push(path);
   if(opts.failDelete===writes.length)throw Error('fixture unknown');
   const id=path.split('/').at(-1);
   assert.equal(path,wp+'/versions/'+id);assert.ok(live.includes(id));
   live=live.filter(x=>x!==id);
   return {success:true,errors:[]};
  }
  if(path==='workers/workers?page=1&per_page=100')return arr([{id:worker,name:spec.worker}]);
  if(path==='d1/database?page=1&per_page=100')return arr([{uuid:db,name:spec.database}]);
  if(path===wp)return ok({id:worker,name:spec.worker,deployed_on:opts.active?'2026-12-01':null,subdomain:{enabled:!!opts.public,previews_enabled:false},observability:{enabled:false},logpush:false});
  if(path==='d1/database/'+db)return ok({uuid:db,name:spec.database,num_tables:59});
  if(path==='workers/subdomain')return ok({subdomain:spec.subdomain});
  if(path.startsWith('workers/domains?'))return ok([]);
  if(path===sp+'/schedules')return ok({schedules:[]});
  if(path==='workers/scripts')return ok(live.length||opts.legacy?[{id:spec.worker,routes:[]}]:[]);
  if(path.startsWith('zones?')||path.startsWith('pages/projects?'))return arr([]);
  if(path===wp+'/versions?page=1&per_page=100'){
   if(opts.badReadback&&writes.length===1)throw Error('fixture readback');
   const list=live.map(id=>({id,number:ids.indexOf(id)+1}));
   if(opts.extra)list.push({id:'33333333-3333-4333-8333-333333333333',number:3});
   const out=arr(list);if(opts.incomplete)delete out.result_info;return out;
  }
  if(path===sp+'/deployments?page=1&per_page=100')return ok({deployments:opts.deployed?[{}]:[]});
  if(path.startsWith(wp+'/versions/')){
   const id=path.split('/').at(-1).split('?')[0],v=version(id,ids.indexOf(id));
   if(opts.badDigest)v.modules[0].content_base64=Buffer.from('different').toString('base64');
   return ok(v);
  }
  throw Error('unexpected fixture path '+path);
 };
 const execute=createReset({account,request,authorize:async()=>{auth++;if(opts.authFail===auth)throw Error('permit');return true},clock:()=>1796100000*1000,expectedTarget:opts.badTarget?'0'.repeat(64):target,expectedPins:pins});
 return {execute,writes,getCalls:()=>calls};
}
(async()=>{
 const success=fixture();assert.equal((await success.execute()).state,'versions-deleted-initial-surface-candidate');
 assert.deepEqual(success.writes,ids.map(id=>wp+'/versions/'+id));assert.ok(success.getCalls()<=60);
 await assert.rejects(success.execute);assert.equal(success.writes.length,2);
 const legacy=fixture({legacy:true});assert.equal((await legacy.execute()).state,'versions-deleted-legacy-present');
 for(const o of [{active:true},{public:true},{deployed:true},{extra:true},{incomplete:true},{badDigest:true},{badTarget:true},{authFail:1},{authFail:2}]){
  const f=fixture(o);await assert.rejects(f.execute);assert.equal(f.writes.length,0);
 }
 for(const o of [{failDelete:1},{badReadback:true},{authFail:3}]){
  const f=fixture(o);await assert.rejects(f.execute);assert.equal(f.writes.length,1);await assert.rejects(f.execute);assert.equal(f.writes.length,1);
 }
 const f=fixture({failDelete:2});await assert.rejects(f.execute);assert.equal(f.writes.length,2);
 assert.equal(remaining('"default";r=100;t=30'),100);assert.equal(remaining('"default";r=100;t=30, "burst";r=90;t=5'),90);
 assert.throws(()=>remaining(null));assert.throws(()=>remaining('bad'));
 let n=0;const fetcher=async()=>{n++;return {ok:true,status:200,redirected:false,headers:new Headers({ratelimit:'"default";r=100;t=30'}),json:async()=>({success:true,errors:[]})}};
 const client=createClient({account,token:'t'.repeat(24),zoneToken:'z'.repeat(24),fetcher});
 await assert.rejects(()=>client({method:'DELETE',path:wp}));assert.equal(n,0);
 await assert.rejects(()=>client({method:'POST',path:'d1/database/'+db+'/query'}));assert.equal(n,0);
 await client({path:'workers/workers?page=1&per_page=100'});assert.equal(n,1);
 const limited=createClient({account,token:'t'.repeat(24),zoneToken:'z'.repeat(24),fetcher:async()=>({ok:false,status:429,redirected:false})});
 await assert.rejects(()=>limited({path:'workers/workers?page=1&per_page=100'}),/REST_LIMIT/);
 console.log('GEN62 offline version reset fixture checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
