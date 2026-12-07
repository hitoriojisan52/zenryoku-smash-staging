'use strict';
// GEN10: one owner-approved recovery of the exact already-initialized fixture.
// No initializer, migrations, resource creation, alternate target or retry.
const {createHash,randomBytes}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
const {prepare,verifyUpdated,verifyReferences}=require('./shared-role-isolated-recovery-plan.cjs');
const {createLimitedHttpsRoute,referencesMatch}=require('./shared-role-isolated-recovery-route.cjs');
const {summarize}=require('./shared-role-isolated-reference-audit.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {checkWorkerAnalytics}=require('./shared-worker-analytics.cjs');
const {parseMetric,parseStorage}=require('./shared-role-isolated-runtime-audit.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',WORKFLOW='.github/workflows/shared-role-isolated-recovery.yml',APPROVAL=7480181749;
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',WORKER='5d5a776ed15e45bdbff8d7c4ad6d5ca7',DB='d8155e91-46bc-4399-9a40-4a4b01065df8';
const NAME='zenryoku-smash-shared-role-isolated',OLD='83037b52-4343-467e-9e9c-8dd2960aa656',REV='3403486d08899f038a6e99536c022ff48a0a8f06';
const BASE='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT,W=BASE+'/workers/workers/'+WORKER,V=W+'/versions',D=BASE+'/d1/database/'+DB,A=BASE+'/workers/scripts/'+NAME+'/deployments',N=BASE+'/workers/durable_objects/namespaces?page=1&per_page=100',G='https://api.cloudflare.com/client/v4/graphql',S=BASE+'/workers/subdomain';
const INVENTORY="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const MARK='ZS_SHARED_ROLE_ISOLATED_20261206',INVENTORY_DIGEST='b16cb2a0770d27e935a6413eec2593f0c1acdef1ab563c919a19fcaa9234e45b';
const stop=x=>{throw Error('GEN10_RECOVERY_'+x)};
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const same=(x,y)=>x&&Object.keys(x).length===Object.keys(y).length&&Object.entries(y).every(([k,v])=>x[k]===v);
const proof=new WeakSet();
const approvalText='GEN10の残存試験に限り、提示された条件でDO利用量欠測・ストレージ余裕不明のリスク許容を承認します。その他の安全条件を維持し、必要最小限の開発と検証を継続してください。';
async function authorize(e,fetcher=fetch){
 const rev=e.GITHUB_SHA,id=Number(e.GITHUB_RUN_ID),root='https://api.github.com/repos/'+REPO;
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_RUN_NUMBER!=='1'||e.GITHUB_JOB!=='recover'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||!uint(id)||id===0||String(id)!==e.GITHUB_RUN_ID||e.ZS_ISOLATED_FREE_CONFIRMED!=='true'||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT||!/^\S{20,500}$/.test(e.GITHUB_TOKEN||''))stop('EXECUTION');
 const read=async(p,auth=false)=>{
  let r,b;try{r=await fetcher(root+p,{method:'GET',redirect:'error',cache:'no-store',headers:{accept:'application/vnd.github+json',...(auth?{authorization:'Bearer '+e.GITHUB_TOKEN}:{})},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||r.headers.get('retry-after')!==null||/rel="next"/.test(r.headers.get('link')||''))stop('PERMIT');b=await r.json()}catch{stop('PERMIT')}return b;
 };
 const c=await read('/issues/comments/'+APPROVAL);
 if(c?.id!==APPROVAL||c.user?.id!==357278270||c.author_association!=='OWNER'||c.issue_url!==root+'/issues/517'||c.minimized===true||!c.body?.includes('ユーザー原文『'+approvalText+'』対象7479886828。'))stop('APPROVAL');
 const h=await read('/actions/workflows/shared-role-isolated-recovery.yml/runs?event=workflow_dispatch&per_page=100',true),x=h?.workflow_runs?.[0];
 if(h?.total_count!==1||h.workflow_runs?.length!==1||x?.id!==id||x.run_number!==1||x.run_attempt!==1||x.status!=='in_progress'||x.event!=='workflow_dispatch'||x.head_branch!=='main'||x.head_sha!==rev||x.path!==WORKFLOW||x.repository?.id!==1459765623||x.repository?.full_name!==REPO||x.head_repository?.id!==1459765623||x.actor?.id!==357278270||x.triggering_actor?.id!==357278270)stop('RUN_PROOF');
 const permit=Object.freeze({rev,id,approval:APPROVAL});proof.add(permit);return permit;
}
function checkDo(inv,periodic,storage){
 if(!['NO_DATA','MEASURED_ESTIMATE'].includes(inv?.state)||!['NO_DATA','MEASURED_ESTIMATE'].includes(periodic?.state)||!['NO_DATA','OBSERVED_NAMESPACE_MAXIMA'].includes(storage?.state))stop('DO_UNKNOWN');
 // A missing metric cannot mask another measured metric's exhaustion.
 const ir=inv.state==='MEASURED_ESTIMATE'?inv.requests:0,ws=periodic.state==='MEASURED_ESTIMATE'?periodic.inboundWebsocketMsgCount:0;
 if(!uint(ir)||!uint(ws)||!uint(ir+ws)||ir+ws+100>=70000)stop('DO_RESERVE');
 if(periodic.state==='MEASURED_ESTIMATE'&&(!Number.isFinite(periodic.duration)||periodic.duration<0||periodic.duration+100>=9100||!uint(periodic.rowsRead)||periodic.rowsRead+10000>=3500000||!uint(periodic.rowsWritten)||periodic.rowsWritten+1000>=70000))stop('DO_RESERVE');
 if(storage.state==='OBSERVED_NAMESPACE_MAXIMA'&&(!uint(storage.bytes)||storage.bytes>=3500000000))stop('DO_STORAGE_RESERVE');
 return {invocations:inv.state,periodic:periodic.state,storage:storage.state,usageZeroProven:false,storageHeadroomProven:false,limitedApproval:APPROVAL};
}
function quotaFresh(q,w,now){
 const at=Date.parse(q?.observedAt),wt=Date.parse(w?.periodEnd),day=new Date(now).toISOString().slice(0,10);
 if(q?.withinReserve!==true||q.day!==day||!uint(q.rowsRead)||!uint(q.rowsWritten)||q.rowsRead+50000>=3500000||q.rowsWritten+2000>=70000||w?.state!=='MEASURED_ESTIMATE'||!uint(w.requests)||w.requests+100>=70000||w.periodStart!==day+'T00:00:00.000Z'||!Number.isFinite(at)||!Number.isFinite(wt)||now<at||now<wt||now-at>300000||now-wt>300000)stop('QUOTA');
}
function inventoryDigest(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>600||rows.some(x=>!x||Object.keys(x).sort().join(',')!=='name,sql,tbl_name,type'||!['table','trigger','index','view'].includes(x.type)||![x.name,x.tbl_name,x.sql].every(v=>typeof v==='string'))||new Set(rows.map(x=>x.type+':'+x.name)).size!==rows.length)stop('INVENTORY');
 return createHash('sha256').update(JSON.stringify(rows.map(({type,name,tbl_name,sql})=>({type,name,tbl_name,sql})).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0))).digest('hex');
}
function provider(token,fetcher){
 if(!/^\S{20,500}$/.test(token||''))stop('CONFIG');
 let blocked=null,writes=0,opened=false,closed=false;
 const guarded=async(url,o)=>{
  if(blocked)throw blocked;
  const method=o?.method;
  const get=[W,V+'?page=1&per_page=100',D,A,N,S].includes(url)||typeof url==='string'&&url.startsWith(V+'/')&&/^[a-f0-9-]{36}\?include=modules$/.test(url.slice(V.length+1));
  if(!(method==='GET'&&get||method==='POST'&&(url===G||url===D+'/query'||url===V+'?deploy=true')||method==='PATCH'&&url===W))stop('REQUEST_SCOPE');
  if(url===V+'?deploy=true'){if(++writes!==1)stop('VERSION_REUSE');}
  if(method==='PATCH'){const b=JSON.parse(o.body);if(Object.keys(b).join(',')!=='subdomain'||Object.keys(b.subdomain).sort().join(',')!=='enabled,previews_enabled'||b.subdomain.previews_enabled!==false||typeof b.subdomain.enabled!=='boolean')stop('ROUTE_SCOPE');if(b.subdomain.enabled){if(opened||closed||writes!==1)stop('ROUTE_REUSE');opened=true}else{if(!opened||closed)stop('ROUTE_REUSE');closed=true}}
  const r=await fetcher(url,o);
  if(r?.status===429||r?.headers?.get('retry-after')!=null)blocked=Error('ISOLATED_INIT_HTTPS_RATE_LIMIT');
  if([401,403].includes(r?.status))blocked=Error('ISOLATED_INIT_HTTPS_ACCESS_DENIED');
  if(blocked)throw blocked;return r;
 };
 const req=async(method,url,body=null)=>{
  const r=await guarded(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)stop('PROVIDER');
  let b;try{b=await r.json()}catch{stop('JSON')}
  if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))stop('ENVELOPE');
  return b;
 };
 return {guarded,req};
}
async function doObservation(p,token,now){
 const end=new Date(now).toISOString(),start=end.slice(0,10)+'T00:00:00.000Z';if(start===end)stop('DO_UNKNOWN');
 const read=async(key,fields,limit)=>{
  const query='query GEN10DO($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { '+key+'(limit:'+limit+',filter:{datetime_geq:$start,datetime_lt:$end}) { '+fields+' } } } }';
  const r=await p.guarded(G,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:ACCOUNT,start,end}}),signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)stop('DO_TRANSPORT');return r.json();
 };
 const i='durableObjectsInvocationsAdaptiveGroups',j='durableObjectsPeriodicGroups',k='durableObjectsSqlStorageGroups';
 const inv=parseMetric(await read(i,'sum { requests }',1),i,['requests']);if(!['NO_DATA','MEASURED_ESTIMATE'].includes(inv.state))stop('DO_UNKNOWN');if(inv.state==='MEASURED_ESTIMATE'&&inv.requests+100>=70000)stop('DO_RESERVE');
 const periodic=parseMetric(await read(j,'sum { duration rowsRead rowsWritten inboundWebsocketMsgCount }',1),j,['duration','rowsRead','rowsWritten','inboundWebsocketMsgCount']);checkDo(inv,periodic,{state:'NO_DATA'});
 const storage=parseStorage(await read(k,'dimensions { namespaceId } max { storedBytes }',1000));
 return checkDo(inv,periodic,storage);
}
async function execute({permit,token,current,load,fetcher=fetch,clock=Date.now,emit=()=>{}}){
 if(!permit||!proof.delete(permit)||typeof current!=='function'||typeof load!=='function')stop('PERMIT');
 const checkCurrent=async()=>{if(await current(permit.rev)!==true)stop('MAIN_CHANGED')};
 const p=provider(token,fetcher),read=async url=>(await p.req('GET',url)).result;
 const list=async url=>{const b=await p.req('GET',url);return {rows:b.result,info:b.result_info}};
 const old=load('shared-role-isolated-live.cjs'),scenario=load('shared-role-isolated-scenario-core.cjs'),transport=load('shared-role-isolated-private-transport.cjs');
 await checkCurrent();
 const q=await checkQuota({account:ACCOUNT,token,fetcher:p.guarded,now:clock()});
 const wq=await checkWorkerAnalytics({account:ACCOUNT,token,fetcher:p.guarded,now:clock()});quotaFresh(q,wq,clock());
 const at=clock(),doBefore=await doObservation(p,token,at);
 const fresh=()=>{const t=clock();quotaFresh(q,wq,t);if(t<at||t-at>300000||new Date(t).toISOString().slice(0,10)!==q.day)stop('DO_STALE')};
 emit({kind:'PREFLIGHT',do:doBefore,d1Read:q.rowsRead,d1Written:q.rowsWritten,workerRequests:wq.requests});
 const getInput=async(id,initial)=>{
  const worker=await read(W),database=await read(D),ns=await list(N),version=await read(V+'/'+id+'?include=modules'),deployment=await read(A);
  const versions=initial?await list(V+'?page=1&per_page=100'):{};
  return {worker,database,namespaces:ns.rows,namespaceInfo:ns.info,version,deployment,versions:versions.rows,versionInfo:versions.info};
 };
 const input=await getInput(OLD,true),sub=await read(S);
 if(typeof sub?.subdomain!=='string'||!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(sub.subdomain))stop('ORIGIN');
 const origin='https://'+NAME+'.'+sub.subdomain+'.workers.dev';
 if(!Buffer.from(input.version?.modules?.[0]?.content_base64||'','base64').toString('utf8').includes(origin))stop('ORIGIN');
 let used=0;
 const query=async sql=>{
  fresh();const b=await p.req('POST',D+'/query',sql),rows=b.result;
  if(!Array.isArray(rows)||rows.length!==sql.batch.length||rows.some(r=>r?.success!==true||!Array.isArray(r.results)||!uint(r.meta?.rows_read)||r.meta?.rows_written!==0))stop('D1_READBACK');
  for(const r of rows){used+=r.meta.rows_read;if(!uint(used)||used>=50000)stop('D1_READ_BUDGET')}return rows;
 };
 const state=await query({batch:[{sql:INVENTORY,params:[]},{sql:old.stateSql,params:[MARK,REV]}]});
 if(inventoryDigest(state[0].results)!==INVENTORY_DIGEST||state[1].results.length!==1||!same(state[1].results[0],old.expectedState))stop('INITIAL_STATE');
 await checkCurrent();fresh();
 const gate=randomBytes(32).toString('hex'),plan=prepare({...input,gate,now:clock()});
 emit({kind:'RECOVERY_VERSION_INTENT',oldVersion:OLD});
 const ack=await p.req('POST',V+'?deploy=true',plan.body),id=ack.result?.id;
 if(!uuid(id)||id===OLD)stop('VERSION_ACK');
 emit({kind:'RECOVERY_VERSION_ACK',version:id});
 const updated=await getInput(id,false);
 if(verifyUpdated({...updated,gate,now:clock()},{id,window:plan.window}).namespace!==plan.namespace)stop('NAMESPACE_CHANGED');
 const active=async(enabled)=>{
  await checkCurrent();fresh();
  const worker=await read(W),s=summarize(worker);
  if(!s.otherTargetChecks||!referencesMatch(worker,plan.namespace)||worker.subdomain?.enabled!==enabled||worker.subdomain?.previews_enabled!==false)stop('TARGET_STATE');
  const a=await read(A),vs=a?.deployments;
  if(!Array.isArray(vs)||vs.length!==1||!Array.isArray(vs[0]?.versions)||vs[0].versions.length!==1||vs[0].versions[0]?.version_id!==id||vs[0].versions[0]?.percentage!==100)stop('ACTIVE_VERSION');
  return true;
 };
 emit({kind:'RECOVERY_VERSION_VERIFIED',version:id,namespaceUnchanged:true});
 const route=createLimitedHttpsRoute({namespace:plan.namespace,clock,emit,request:async(method,url,body)=>(await p.req(method,url,body)).result,proveActive:async()=>{await checkCurrent();fresh();const a=await read(A),vs=a?.deployments;return Array.isArray(vs)&&vs.length===1&&Array.isArray(vs[0]?.versions)&&vs[0].versions.length===1&&vs[0].versions[0]?.version_id===id&&vs[0].versions[0]?.percentage===100}});
 const result=await route({window:plan.window,run:()=>transport.withLimitedHttpsTransport({origin,revision:REV,gate,window:plan.window,clock,fetcher,proveTarget:()=>active(true)})});
 if(result.routeClosedVerified!==true||result.calls!==34||result.checks?.length!==11||!same(result.counters,{200:23,403:7,404:1,409:2,429:1})||await active(false)!==true)stop('RUNTIME_RESULT');
 const post=await query({batch:[{sql:scenario.runtimePostimageSql,params:[]}]});
 if(post[0].results.length!==1||scenario.verifyRuntimePostimage(post[0].results[0])!==true)stop('POSTIMAGE');
 const doAfter=await doObservation(p,token,clock());await checkCurrent();fresh();
 const done={version:id,namespaceUnchanged:true,routeClosedVerified:true,postimageVerified:true,calls:result.calls,checks:result.checks.length,managementReadRows:used,doBefore,doAfter,additionalUseAllowed:false};
 emit({kind:'RECOVERY_VERIFIED',...done});return done;
}
async function test(){
 const assert=require('node:assert/strict'),none={state:'NO_DATA'},i={state:'MEASURED_ESTIMATE',requests:1},j={state:'MEASURED_ESTIMATE',duration:1,rowsRead:1,rowsWritten:1,inboundWebsocketMsgCount:1},s={state:'OBSERVED_NAMESPACE_MAXIMA',bytes:100};
 assert.equal(checkDo(none,none,none).usageZeroProven,false);assert.equal(checkDo(i,j,s).limitedApproval,APPROVAL);
 for(const args of [[{...i,requests:70000},none,none],[none,{...j,rowsWritten:70000},none],[none,{...j,inboundWebsocketMsgCount:70000},none],[none,none,{...s,bytes:3500000000}],[{state:'GRAPHQL_ERROR'},none,none],[none,{state:'UNKNOWN'},none]])assert.throws(()=>checkDo(...args),/GEN10_RECOVERY_DO_/);
 const t=Date.parse('2026-12-07T10:50:00Z'),q={withinReserve:true,day:'2026-12-07',observedAt:new Date(t).toISOString(),rowsRead:1,rowsWritten:1},w={state:'MEASURED_ESTIMATE',requests:1,periodStart:'2026-12-07T00:00:00.000Z',periodEnd:q.observedAt};
 quotaFresh(q,w,t);assert.throws(()=>quotaFresh(q,w,t+300001),/QUOTA/);assert.throws(()=>quotaFresh({...q,rowsWritten:69000},w,t),/QUOTA/);
 let n=0;const f=provider('x'.repeat(32),async()=>{n++;return new Response(null,{status:429})});await assert.rejects(()=>f.req('GET',W),/RATE_LIMIT/);await assert.rejects(()=>f.req('GET',W),/RATE_LIMIT/);assert.equal(n,1);
 await assert.rejects(()=>execute({permit:{},token:'x'.repeat(32)}),/PERMIT/);
 const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:REPO,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_ACTOR_ID:'357278270',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_NUMBER:'1',GITHUB_JOB:'recover',GITHUB_WORKFLOW_REF:REPO+'/'+WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:'a'.repeat(40),GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'12345',ZS_ISOLATED_FREE_CONFIRMED:'true',ZS_ISOLATED_ACCOUNT_ID:ACCOUNT,GITHUB_TOKEN:'x'.repeat(32)};
 const root='https://api.github.com/repos/'+REPO,comment={id:APPROVAL,user:{id:357278270},author_association:'OWNER',issue_url:root+'/issues/517',body:'ユーザー原文『'+approvalText+'』対象7479886828。'},run={id:12345,run_number:1,run_attempt:1,status:'in_progress',event:'workflow_dispatch',head_branch:'main',head_sha:env.GITHUB_SHA,path:WORKFLOW,repository:{id:1459765623,full_name:REPO},head_repository:{id:1459765623},actor:{id:357278270},triggering_actor:{id:357278270}};
 const mock=async u=>Response.json(u.includes('/issues/comments/')?comment:{total_count:1,workflow_runs:[run]});
 const permit=await authorize(env,mock);await assert.rejects(()=>execute({permit,token:'x'.repeat(32),current:async()=>false,load:()=>({})}),/MAIN_CHANGED/);await assert.rejects(()=>execute({permit,token:'x'.repeat(32),current:async()=>true,load:()=>({})}),/PERMIT/);
 await assert.rejects(()=>authorize({...env,GITHUB_RUN_ATTEMPT:'2'},mock),/EXECUTION/);
 await assert.rejects(()=>authorize(env,async u=>Response.json(u.includes('/issues/comments/')?comment:{total_count:2,workflow_runs:[run,run]})),/RUN_PROOF/);
 console.log('GEN10 recovery quota/owner/one-run/stop offline PASS');
}
if(require.main===module)(async()=>{
 if(process.argv[2]==='--offline-test')return test();
 if(process.argv.length!==2)stop('ARGS');
 const e=process.env,root=path.resolve(e.GITHUB_WORKSPACE||'.'),candidate=path.join(root,'candidate');
 const git=(cwd,args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim();
 const current=rev=>git(root,['rev-parse','HEAD'])===rev&&git(root,['ls-remote','origin','refs/heads/main'])===rev+'\trefs/heads/main'&&git(candidate,['rev-parse','HEAD'])===REV;
 const permit=await authorize(e);
 const r=await execute({permit,token:e.ZS_ISOLATED_PROVISION_TOKEN,current,load:n=>require(path.join(candidate,'scripts',n)),emit:x=>console.log('GEN10_RECOVERY_EVENT '+JSON.stringify(x))});
 console.log('GEN10_RECOVERY_RESULT '+JSON.stringify(r));
})().catch(e=>{const s=String(e?.message||'');console.error(/^(GEN10_RECOVERY_|ISOLATED_PRIVATE_|ISOLATED_INIT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(s)?s:'GEN10_RECOVERY_UNKNOWN_RECONCILE');process.exitCode=1});
