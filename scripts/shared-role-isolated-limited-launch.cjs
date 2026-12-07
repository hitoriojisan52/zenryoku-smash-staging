'use strict';
// One-time fictional isolation test. Reuse the existing reviewed first-use
// executor, fixed D1/Worker, private bindings and shared deployment lock.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',CANDIDATE='0521d61699954dfe3ad59603615d97e19b7c9556',RECEIPT=7478733998,APPROVAL='7478415415';
const WORKFLOW='.github/workflows/shared-role-isolated-limited-https.yml',ACCOUNT='5817f07a73dbb56011012074ce1b11c5',NAME='zenryoku-smash-shared-role-isolated';
const fail=c=>{throw Error('ISOLATED_INIT_HTTPS_'+c)};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const pos=s=>typeof s==='string'&&/^[1-9][0-9]*$/.test(s)&&Number.isSafeInteger(Number(s));
function scope(e,job){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_RUN_NUMBER!=='1'||e.GITHUB_JOB!==job||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||!/^[a-f0-9]{40}$/.test(e.GITHUB_SHA||'')||!pos(e.GITHUB_RUN_ID)||e.ZS_ISOLATED_FREE_CONFIRMED!=='true')fail('EXECUTION');
}
function receiptBody(e,bound){
 return 'ZS_ISOLATED_LIMITED_HTTPS_V1\napproval='+APPROVAL+'\nstate='+(bound?'BOUND':'RESERVED')+'\nmain='+e.GITHUB_SHA+'\ncandidate='+CANDIDATE+'\nrunNumber=1'+(bound?'\nrunId='+e.GITHUB_RUN_ID:'');
}
async function waitReceipt(e,fetcher=fetch,wait=()=>new Promise(r=>setTimeout(r,60000))){
 scope(e,'prepare');
 const root='https://api.github.com/repos/'+REPO+'/issues/';
 for(let i=0;i<3;i++){
  let r,b;try{r=await fetcher(root+'comments/'+RECEIPT,{method:'GET',redirect:'error',cache:'no-store',headers:{accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('RECEIPT');b=await r.json();}catch{fail('RECEIPT');}
  if(b?.id!==RECEIPT||b.user?.id!==357278270||b.author_association!=='OWNER'||b.issue_url!==root+'517'||b.minimized===true)fail('RECEIPT_IDENTITY');
  if(b.body===receiptBody(e,true))return true;
  if(i<2&&b.body===receiptBody(e,false)){await wait();continue;}
  fail('RECEIPT_MISMATCH');
 }
 fail('RECEIPT_MISMATCH');
}
function git(root,args){
 return execFileSync('git',['-C',root,...args],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim();
}
function proveCurrent(root,revision){
 try{return git(root,['rev-parse','HEAD'])===revision&&git(root,['ls-remote','origin','refs/heads/main'])===revision+'\trefs/heads/main'&&git(path.join(root,'candidate'),['rev-parse','HEAD'])===CANDIDATE;}catch{return false;}
}
const load=(root,name)=>require(path.join(root,'candidate','scripts',name));
async function artifactFor(root,runtimeDir,origin,dir){
 const sourceRoot=path.join(root,'candidate');
 if(git(sourceRoot,['rev-parse','HEAD'])!==CANDIDATE)fail('CANDIDATE');
 const fixture=await load(root,'shared-role-isolated-initialize.cjs').prepare(sourceRoot,CANDIDATE);
 const b=load(root,'shared-role-isolated-package.cjs').materializeIsolatedBundle({root:sourceRoot,dir,runtimeDir,revision:CANDIDATE,httpsOrigin:origin});
 if(b.limitedHttpsCandidate!==true||b.accessProtectedCandidate!==false||b.deploymentAllowed!==false||b.config.workers_dev!==false||b.config.preview_urls!==false||b.config.vars.ISOLATED_HTTPS_WINDOW!=='closed'||Object.hasOwn(b.config,'workflows'))fail('PACKAGE');
 const artifact={revision:CANDIDATE,fixture,bundle:{source:b.source,digest:b.digest,revision:CANDIDATE}};
 const raw=Buffer.from(JSON.stringify(artifact)),artifactDigest=sha(raw);
 load(root,'shared-role-isolated-live.cjs').validateArtifact(artifact,artifactDigest,raw,CANDIDATE,origin);
 return {artifact,raw,artifactDigest};
}
async function existingOrigin(token,fetcher=fetch){
 if(!/^\S{20,500}$/.test(token||''))fail('TOKEN');
 let r,b;try{
  r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/subdomain',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)fail('SUBDOMAIN');b=await r.json();
 }catch{fail('SUBDOMAIN');}
 const d=b?.result?.subdomain;
 if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)||typeof d!=='string'||!(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/).test(d))fail('SUBDOMAIN');
 return 'https://'+NAME+'.'+d+'.workers.dev';
}
async function run(e){
 scope(e,'initialize');
 const root=path.resolve(e.GITHUB_WORKSPACE||'.'),runtimeDir=e.ZS_OFFLINE_RUNTIME_DIR;
 if(!path.isAbsolute(runtimeDir||'')||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT||!proveCurrent(root,e.GITHUB_SHA))fail('MAIN');
 const live=load(root,'shared-role-isolated-live.cjs'),permit=await live.verifyLimitedDispatch({...e,ZS_ISOLATED_LIMITED_RECEIPT_ID:String(RECEIPT)},CANDIDATE);
 const token=e.ZS_ISOLATED_PROVISION_TOKEN,origin=await existingOrigin(token);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-limited-first-use-'));
 try{
  const a=await artifactFor(root,runtimeDir,origin,dir);
  if(!proveCurrent(root,e.GITHUB_SHA))fail('MAIN');
  console.log('ISOLATED_HTTPS_ARTIFACT '+JSON.stringify({revision:CANDIDATE,digest:a.artifactDigest,bundleDigest:a.artifact.bundle.digest,statements:a.artifact.fixture.statements}));
  const result=await live.run({...a,mainRevision:e.GITHUB_SHA,token,accountId:ACCOUNT,freeConfirmed:true,proveCurrent:rev=>proveCurrent(root,rev),limitedHttps:{revision:CANDIDATE,origin,fetcher:fetch},limitedPermit:permit,emit:x=>console.log('ISOLATED_HTTPS_EVENT '+JSON.stringify(x))});
  console.log('ISOLATED_HTTPS_RESULT '+JSON.stringify(result));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
async function check(root,runtimeDir){
 const assert=require('node:assert/strict');
 const e={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:REPO,GITHUB_REPOSITORY_ID:'1459765623',GITHUB_ACTOR_ID:'357278270',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_NUMBER:'1',GITHUB_JOB:'prepare',GITHUB_WORKFLOW_REF:REPO+'/'+WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:'a'.repeat(40),GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'12345',ZS_ISOLATED_FREE_CONFIRMED:'true'};
 const comment=body=>Response.json({id:RECEIPT,user:{id:357278270},author_association:'OWNER',issue_url:'https://api.github.com/repos/'+REPO+'/issues/517',body});
 let reads=0,waits=0;
 assert.equal(await waitReceipt(e,async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.headers.authorization,undefined);return comment(receiptBody(e,++reads===2));},async()=>{waits++;}),true);
 assert.equal(reads,2);assert.equal(waits,1);
 await assert.rejects(()=>waitReceipt({...e,GITHUB_RUN_NUMBER:'2'},async()=>{throw Error('must not read');}),/EXECUTION/);
 await assert.rejects(()=>waitReceipt(e,async()=>comment('old consumed permit')),/MISMATCH/);
 await assert.rejects(()=>existingOrigin('a'.repeat(40),async()=>new Response(null,{status:403})),/SUBDOMAIN/);
 const origin=await existingOrigin('a'.repeat(40),async(url,o)=>{assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/subdomain');assert.equal(o.method,'GET');return Response.json({success:true,errors:[],result:{subdomain:'fixture'}});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-limited-check-'));let mf,external=0;
 try{
  const a=await artifactFor(root,runtimeDir,origin,dir);
  const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtimeDir]}));
  const {secretNames,cls,scope,dummyDb}=load(root,'shared-role-isolated-package.cjs'),keys=Object.fromEntries(secretNames.map((k,i)=>[k,String(i+1).repeat(64)]));
  const now=Date.now(),window=now+':'+(now+120000);
  const opts=convertV4MiniflareOptions({name:'zs-gen9-local',modules:true,script:a.artifact.bundle.source,compatibilityDate:'2026-11-24',host:'127.0.0.1',port:0,upstream:origin,cf:false,unsafeRegisterWorker:false,bindings:{...keys,ISOLATED_REVISION:CANDIDATE,SHARED_CREDENTIAL_SCOPE:scope,ISOLATED_HTTPS_WINDOW:window},d1Databases:{ISOLATED_DB:dummyDb},durableObjects:{SHARED_CREDENTIAL_OBJECT:{className:cls,useSQLite:true}},resourcePersistencePath:path.join(dir,'state'),outboundService:async()=>{external++;return new Response(null,{status:503})}});
  mf=new Miniflare(opts);await mf.ready;
  const db=await mf.getD1Database('ISOLATED_DB'),ack=await db.batch(a.artifact.fixture.body.batch.map(x=>db.prepare(x.sql).bind(...x.params)));
  assert.equal(ack.length,a.artifact.fixture.statements);assert.ok(ack.every(x=>x.success===true));
  const result=await load(root,'shared-role-isolated-private-transport.cjs').withLimitedHttpsTransport({origin,revision:CANDIDATE,window,gate:keys.ISOLATED_GATE_KEY,proveTarget:async()=>true,fetcher:(url,o)=>mf.dispatchFetch(url,o)});
  const {runtimePostimageSql,verifyRuntimePostimage}=load(root,'shared-role-isolated-scenario-core.cjs');
  assert.equal(result.calls,34);assert.equal(verifyRuntimePostimage(await db.prepare(runtimePostimageSql).first()),true);assert.equal(external,0);
  console.log('GEN9 exact limited HTTPS artifact + actual local workerd/D1/SQLite DO + fixed 34 calls + postimage + zero outbound PASS '+JSON.stringify({candidate:CANDIDATE,digest:a.artifactDigest,statements:a.artifact.fixture.statements,calls:result.calls}));
 }finally{if(mf)await mf.dispose();fs.rmSync(dir,{recursive:true,force:true});}
}
if(require.main===module){(async()=>{
 const cmd=process.argv[2],e=process.env;
 if(cmd==='prepare'){await waitReceipt(e);console.log('ISOLATED_HTTPS_RECEIPT_BOUND');}
 else if(cmd==='run')await run(e);
 else if(cmd==='check')await check(path.resolve(__dirname,'..'),e.ZS_OFFLINE_RUNTIME_DIR);
 else fail('COMMAND');
})().catch(e=>{const s=String(e?.message||'');console.error(/^(ISOLATED_INIT_|ISOLATED_PRIVATE_|ISOLATED_FIRST_USE_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(s)?s:'ISOLATED_INIT_HTTPS_UNKNOWN_RECONCILE');process.exitCode=1});}
module.exports={waitReceipt,receiptBody,existingOrigin};
