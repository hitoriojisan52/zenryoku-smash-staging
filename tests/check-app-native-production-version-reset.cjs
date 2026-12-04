'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createReset,createClient,createAuthorization,remaining,createRestBudget,versionHash}=require('../scripts/app-native-production-version-reset.cjs');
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
   return {success:true,errors:opts.nullErrors?null:[]};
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
 let now=1796100000*1000;
 const clock=()=>now;
 const runRequest=opts.transport?createClient({account,token:'t'.repeat(24),zoneToken:'z'.repeat(24),clock,expectedPins:pins,fetcher:async(url,o)=>{
  const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/';
  const path=url.startsWith(prefix)?url.slice(prefix.length):url.slice(root.length);
  const isD1=path==='d1/database?page=1&per_page=100'||path==='d1/database/'+db;
  now+=isD1?1100:50;
  const result=await request({method:o.method,path});
  const headers=isD1?new Headers():new Headers({ratelimit:'"default";r=1199;t=1','ratelimit-policy':'"default";q=1200;w=300'});
  return {ok:true,status:200,redirected:false,headers,json:async()=>result};
 }}):request;
 const execute=createReset({account,request:runRequest,authorize:async()=>{auth++;if(opts.authFail===auth)throw Error('permit');return opts.authFalse!==auth},clock,expectedTarget:opts.badTarget?'0'.repeat(64):target,expectedPins:pins});
 return {execute,writes,getCalls:()=>calls};
}

async function authorizationTests(){
 const revision='4'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-version-reset.yml',owner='hitoriojisan52',now=1796100000000;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_NUMBER:'4',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_ACTOR_ID:'357278270',GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,GITHUB_RUN_ID:'123',ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'g'.repeat(24)};
 const event={repository:{id:1459765623},sender:{id:357278270,login:owner},ref:'main',inputs:{expected_sha:revision,permit_record:'456'}};
 const permit={kind:'zs-prod-version-reset-permit-v1',approvalRecord:7419222187,revision,workflowId:441160028,runNumber:4,targetHash:'de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667',versionHashes:['0874bd2d6e1f342a49ce6b092e2cb9bb01c10529f197d402db9cd0829cfc3d41','b68fd417ef74fa27ef5e5560c5943986d73d166f930925c06cdad4711116be98'],validUntil:new Date(now+120000).toISOString()};
 const comment={id:456,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:357278270,login:owner,type:'User'},created_at:new Date(now-1000).toISOString(),updated_at:new Date(now-1000).toISOString(),body:JSON.stringify(permit)};
 const run={id:123,workflow_id:441160028,run_number:4,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:357278270},repository:{id:1459765623},head_repository:{id:1459765623}};
 const response=x=>({ok:true,redirected:false,json:async()=>x});
 const originalPrior={id:47383151026,workflow_id:441160028,run_number:1,run_attempt:1,head_sha:'b7807a81d73b5e0f84fd19f2998c14a961515222',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:{id:357278270},repository:{id:1459765623}};
 const originalPrior2={...originalPrior,id:47385502316,run_number:2,head_sha:'b97952640bde9eef5a03b7f42db18cbc5d61fd5a'};
 const originalPrior3={...originalPrior,id:47387437471,run_number:3,head_sha:'91fd77c0cb70e9cd8160ccdce122fa8191017d65'};
 let c=comment,r=run,main=true,prior=originalPrior,prior2=originalPrior2,prior3=originalPrior3;
 const fetcher=async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');if(url.endsWith('/issues/comments/456'))return response(c);if(url.endsWith('/actions/runs/123'))return response(r);if(url.endsWith('/actions/runs/47383151026'))return response(prior);if(url.endsWith('/actions/runs/47385502316'))return response(prior2);if(url.endsWith('/actions/runs/47387437471'))return response(prior3);throw Error('unexpected');};
 const args={env,event,proveMain:async()=>main,fetcher,clock:()=>now};
 const auth=await createAuthorization(args);assert.equal(await auth(),true);
 prior={...originalPrior,conclusion:'success'};await assert.rejects(auth,/PRIOR_RUN/);prior=originalPrior;
 prior2={...originalPrior2,conclusion:'success'};await assert.rejects(auth,/PRIOR_RUN/);prior2=originalPrior2;
 prior3={...originalPrior3,conclusion:'success'};await assert.rejects(auth,/PRIOR_RUN/);prior3=originalPrior3;
 for(const bad of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_RUN_NUMBER:'1'},{GITHUB_RUN_NUMBER:'2'},{GITHUB_RUN_NUMBER:'3'},{GITHUB_RUN_NUMBER:'5'},{GITHUB_ACTOR_ID:'123'},{GITHUB_REF:'refs/heads/other'}])await assert.rejects(()=>createAuthorization({...args,env:{...env,...bad}}));
 for(const changed of [{...permit,runNumber:1},{...permit,runNumber:2},{...permit,runNumber:3},{...permit,versionHashes:['0'.repeat(64),permit.versionHashes[1]]},{...permit,validUntil:new Date(now-1).toISOString()},{...permit,validUntil:new Date(now+7200000).toISOString()},{...permit,revision:'5'.repeat(40)}]){
  c={...comment,body:JSON.stringify(changed)};await assert.rejects(auth);
 }
 c={...comment,updated_at:new Date(now).toISOString()};await assert.rejects(auth);
 c=comment;r={...run,conclusion:'success',status:'completed'};await assert.rejects(auth);
 r=run;main=false;await assert.rejects(auth);
 main=true;c={...comment,body:JSON.stringify({...permit,validUntil:new Date(now+180000).toISOString()})};await assert.rejects(auth,/PERMIT_CHANGED/);
}


function restBudgetTests(){
 let now=100000,logs=[];
 const mk=(rate,policy)=>new Headers({...rate==null?{}:{ratelimit:rate},...policy==null?{}:{'ratelimit-policy':policy}});
 const header=mk('"default";r=1199;t=1','"default";q=1200;w=300');
 const d1='d1/database?page=1&per_page=100',wl='workers/workers?page=1&per_page=100',path=wp+'/versions/'+ids[0],vr=path+'?include=modules';
 const b=()=>createRestBudget({clock:()=>now,report:n=>logs.push(n)});
 const after=(x,calls,path,headers=header,credential='bootstrap',method='GET')=>x.after({headers,credential,calls,method,path});
 const before=x=>x.beforeD1({credential:'bootstrap',calls:2,path:d1});
 const finish=x=>x.finishD1({credential:'bootstrap',calls:3});
 let x=b();after(x,1,wl);before(x);now+=1100;after(x,2,d1,mk(null,null));after(x,3,wl);finish(x);
 assert.ok(logs.includes('REST_LIMIT_GLOBAL_BRACKET_VERIFIED_3'));
 x=b();after(x,1,wl);assert.throws(()=>after(x,2,d1,mk(null,null)),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);before(x);assert.throws(()=>after(x,2,d1,mk('bad',null)),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl,mk('"default";r=1199;t=1',null));assert.throws(()=>before(x),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);before(x);assert.throws(()=>after(x,2,d1,mk(null,'"other";q=1200;w=300')),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);assert.throws(()=>x.beforeD1({credential:'zone',calls:2,path:d1}),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);assert.throws(()=>after(x,2,wl,mk(null,null)),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);now+=1000;assert.throws(()=>before(x),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);before(x);after(x,2,d1,mk(null,null));assert.throws(()=>finish(x),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);before(x);after(x,2,d1,mk(null,null));after(x,3,wl,mk('"other";r=1199;t=1','"other";q=1200;w=300'));assert.throws(()=>finish(x),/REST_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);before(x);after(x,2,d1,mk(null,null));assert.throws(()=>after(x,3,wl,mk('"default";r=60;t=1','"default";q=1200;w=300')),/REST_LIMIT/);
 x=b();after(x,1,vr);x.beforeDelete({credential:'bootstrap',calls:2,path});assert.ok(logs.includes('REST_DELETE_LIMIT_VERIFIED_2'));
 assert.throws(()=>x.beforeDelete({credential:'bootstrap',calls:2,path}),/REST_DELETE_LIMIT_UNKNOWN/);
 x=b();after(x,1,vr);now+=1000;assert.throws(()=>x.beforeDelete({credential:'bootstrap',calls:2,path}),/REST_DELETE_LIMIT_UNKNOWN/);
 x=b();after(x,1,vr);assert.throws(()=>x.beforeDelete({credential:'bootstrap',calls:2,path:wp+'/versions/'+ids[1]}),/REST_DELETE_LIMIT_UNKNOWN/);
 x=b();after(x,1,wl);assert.throws(()=>x.beforeDelete({credential:'bootstrap',calls:2,path}),/REST_DELETE_LIMIT_UNKNOWN/);
 assert.equal(remaining(' "default" ; t=30 ; r=100 '),100);
 assert.throws(()=>remaining('"default";r=100;t=30,"default";r=100;t=30'));
 assert.throws(()=>remaining('"default";r=100;r=90;t=30'));
}

(async()=>{
 restBudgetTests();
 await authorizationTests();
 const success=fixture();assert.equal((await success.execute()).state,'versions-deleted-initial-surface-candidate');
 assert.deepEqual(success.writes,ids.map(id=>wp+'/versions/'+id));assert.ok(success.getCalls()<=60);
 await assert.rejects(success.execute);assert.equal(success.writes.length,2);
 const integrated=fixture({transport:true});assert.equal((await integrated.execute()).state,'versions-deleted-initial-surface-candidate');assert.equal(integrated.getCalls(),54);assert.equal(integrated.writes.length,2);
 const integratedLegacy=fixture({transport:true,legacy:true});assert.equal((await integratedLegacy.execute()).state,'versions-deleted-legacy-present');assert.equal(integratedLegacy.getCalls(),55);
 const integratedUnknown=fixture({transport:true,failDelete:1});await assert.rejects(integratedUnknown.execute,/DELETE_RESULT_UNKNOWN/);assert.equal(integratedUnknown.writes.length,1);await assert.rejects(integratedUnknown.execute);assert.equal(integratedUnknown.writes.length,1);
 console.log('GEN69 integrated transport/reset: 54/55 REST calls; reset boundary and no resend PASS');
 const nullAck=fixture({nullErrors:true});assert.equal((await nullAck.execute()).versions,0);assert.equal(nullAck.writes.length,2);
 const legacy=fixture({legacy:true});assert.equal((await legacy.execute()).state,'versions-deleted-legacy-present');
 for(const o of [{active:true},{public:true},{deployed:true},{extra:true},{incomplete:true},{badDigest:true},{badTarget:true},{authFail:1},{authFail:2},{authFalse:1},{authFalse:2}]){
  const f=fixture(o);await assert.rejects(f.execute);assert.equal(f.writes.length,0);
 }
 for(const o of [{failDelete:1},{badReadback:true},{authFail:3},{authFalse:3}]){
  const f=fixture(o);await assert.rejects(f.execute);assert.equal(f.writes.length,1);await assert.rejects(f.execute);assert.equal(f.writes.length,1);
 }
 const f=fixture({failDelete:2});await assert.rejects(f.execute);assert.equal(f.writes.length,2);
 assert.equal(remaining('"default";r=100;t=30'),100);assert.equal(remaining('"default";r=100;t=30, "burst";r=90;t=5'),90);
 assert.throws(()=>remaining(null));assert.throws(()=>remaining('bad'));
 const header=new Headers({ratelimit:'"default";r=1199;t=1','ratelimit-policy':'"default";q=1200;w=300'});
 const workerList='workers/workers?page=1&per_page=100';
 const callLog=[];
 let now=1796100000000,mode='ok';
 const fetcher=async(url,o)=>{
  const path=url.split('/accounts/'+account+'/')[1];
  callLog.push({path,method:o.method});
  const d1=path==='d1/database?page=1&per_page=100';
  if(d1)now+=1100;
  const b=path===workerList?arr([{id:worker,name:spec.worker}]):d1?arr([{uuid:db,name:spec.database}]):{success:true,errors:[]};
  const h=d1?new Headers():header;
  return {ok:!(mode==='post429'&&callLog.length===3),status:mode==='post429'&&callLog.length===3?429:200,redirected:false,headers:h,json:async()=>b};
 };
 const client=()=>createClient({account,token:'t'.repeat(24),zoneToken:'z'.repeat(24),fetcher,expectedPins:pins,clock:()=>now});
 for(const p of [{method:'DELETE',path:wp},{method:'POST',path:'d1/database/'+db+'/query'},{path:'workers/scripts/unapproved/settings'},{method:'DELETE',path:wp+'/versions/33333333-3333-4333-8333-333333333333'}]){
  await assert.rejects(()=>client()(p));assert.equal(callLog.length,0);
 }
 let c=client();await c({path:'d1/database?page=1&per_page=100'});assert.deepEqual(callLog.map(x=>x.path),[workerList,'d1/database?page=1&per_page=100',workerList]);
 await c({path:wp+'/versions/'+ids[0]+'?include=modules'});await c({method:'DELETE',path:wp+'/versions/'+ids[0]});
 assert.equal(callLog.filter(x=>x.method==='DELETE').length,1);
 await assert.rejects(()=>c({method:'DELETE',path:wp+'/versions/'+ids[0]}));assert.equal(callLog.filter(x=>x.method==='DELETE').length,1);
 callLog.length=0;mode='post429';c=client();await assert.rejects(()=>c({path:'d1/database?page=1&per_page=100'}),/REST_LIMIT/);await assert.rejects(()=>c({path:workerList}),/REST_REPEAT/);assert.equal(callLog.length,3);
 callLog.length=0;mode='ok';c=client();await c({path:workerList});await assert.rejects(()=>c({method:'DELETE',path:wp+'/versions/'+ids[0]}),/REST_DELETE_LIMIT_UNKNOWN/);assert.equal(callLog.length,1);
 // Exact live response envelope regression and malformed/error responses.
 for(const errors of [null,[],[{code:1000}],false,{},undefined]){
  const response={success:true,errors,result:[]};
  const c=createClient({account,token:'t'.repeat(24),zoneToken:'z'.repeat(24),fetcher:async()=>({ok:true,status:200,redirected:false,headers:new Headers({ratelimit:'"default";r=100;t=30'}),json:async()=>response})});
  if(errors===null||Array.isArray(errors)&&errors.length===0)assert.equal((await c({path:'workers/workers?page=1&per_page=100'})).success,true);
  else await assert.rejects(()=>c({path:'workers/workers?page=1&per_page=100'}),/REST_READ_FAILED/);
 }
 const limited=createClient({account,token:'t'.repeat(24),zoneToken:'z'.repeat(24),fetcher:async()=>({ok:false,status:429,redirected:false})});
 await assert.rejects(()=>limited({path:'workers/workers?page=1&per_page=100'}),/REST_LIMIT/);
 console.log('GEN62 offline version reset fixture checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
