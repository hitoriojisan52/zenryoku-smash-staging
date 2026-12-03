'use strict';
// GEN12: approved one-shot, read-only metadata. No SQL, analytics, GAS
// execution, source pull, signed probe, file content or environment mutation.
const {createHash}=require('node:crypto'),{spec}=require('./app-native-production-target.cjs');
const {target:receiptTarget,assertProductionGoogleAccount}=require('./app-native-production-receipt.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {readRecordedEvidence}=require('./app-native-production-initialization-runner.cjs');
const {digest,hashInventory,validateHashInventory,inventoryCommitment,kind}=require('./app-native-production-protected.cjs');
const {createMainProof}=require('./ai-approved-actions.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,issue=789,approvalId=7367792584;
const workflow='.github/workflows/app-native-production-metadata.yml';
const stageAccount='5817f07a73dbb56011012074ce1b11c5',stageOrigin='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const stageTitle='全力☆スマッシュ 領収書専用補助GAS（独立検証20261124）';
const targetHash='de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667';
// Independently checked exact Drive folder and parent; preserve the former
// case-insensitive collision rule without emitting the folder identifier.
const folderCollisionHash='88a397115cb7f9db650f732075bbed8fa4d5b1c21aabfdb04fae5416b4e68153';
const approvalAt="2026-12-03T04:34:08Z";
const approvalBody="【GEN12 ユーザー明示承認】GEN11 comment-7367657060 の提案された対象資源の限定的なメタデータ取得およびハッシュ値による照合方式を承認。既存の安全条件を維持し、次のユーザー対応が必要な段階まで自律開発。既存認証による本番・検証・旧環境の確定資源metadata GET、GASのscript/deployment metadata、フォルダ照合、隔離した識別子のhash照合に限定。D1 SQL/Analytics、GAS再接続/再bootstrap/署名probe、実データ/権限/Secrets変更、新規費用、実配備・公開は対象外。旧特例消費済み・D1追跡保留・通常NO_DATA/70%維持。基準main 833c35ad1551ffb57335473cd0fcba85d2a1df09。実行は既存scope・対象・排他・exact main・単回条件の確認後。";
const fail=c=>{throw Error('PRODUCTION_METADATA_NO_GO_'+c)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v),hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const gasId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{30,180}$/.test(v),pos=v=>Number.isSafeInteger(v)&&v>0,tokenOk=v=>typeof v==='string'&&/^\S{20,500}$/.test(v);
const command=revision=>'ZS_PROD_METADATA_V1 '+approvalId+' '+revision,title=id=>'ZS production metadata '+approvalId+' request '+id;
function validateEvent(env,event,now){
 const revision=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),c=event?.comment,id=c?.id,age=now-Date.parse(c?.created_at);
 if(!sha(revision)||!pos(runId)||!pos(id)||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||!['stage','legacy_gas','production'].includes(env.GITHUB_JOB)||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||env.ZS_META_APPROVAL!==String(approvalId))fail('EXECUTION');
 if(event?.action!=='created'||event.repository?.id!==repoId||event.repository?.full_name!==repo||event.sender?.id!==ownerId||event.sender?.login!==owner||event.issue?.number!==issue||event.issue?.state!=='open'||event.issue?.pull_request!=null||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||c.body!==command(revision)||c.created_at!==c.updated_at||!Number.isFinite(age)||age<0||age>900000)fail('EVENT');
 return {revision,runId,requestId:id,created:c.created_at};
}
function verifyAuthorization({approval,comments,runs,req}){
 if(approval?.id!==approvalId||approval.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||approval.author_association!=='OWNER'||approval.user?.id!==ownerId||approval.user?.login!==owner||approval.created_at!==approvalAt||approval.updated_at!==approvalAt||approval.minimized===true||approval.body!==approvalBody)fail('APPROVAL');
 if(!Array.isArray(comments)||comments.length>=100||comments.some(c=>!pos(c?.id))||new Set(comments.map(c=>c.id)).size!==comments.length)fail('REQUEST_INVENTORY');
 const c=comments.find(x=>x.id===req.requestId);
 if(!c||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/'+issue||c.user?.id!==ownerId||c.user?.login!==owner||c.author_association!=='OWNER'||c.body!==command(req.revision)||c.created_at!==req.created||c.updated_at!==req.created||c.minimized===true)fail('REQUEST_CHANGED');
 if(comments.some(x=>x.id<req.requestId&&typeof x.body==='string'&&x.body.startsWith('ZS_PROD_METADATA_V1 '+approvalId+' ')))fail('REQUEST_REPEAT');
 const all=runs?.workflow_runs;
 if(!Array.isArray(all)||runs.total_count!==all.length||all.length<1||all.length>=100||all.some(x=>!pos(x?.id))||new Set(all.map(x=>x.id)).size!==all.length)fail('RUN_INVENTORY');
 const r=all.find(x=>x.id===req.runId);
 if(!r||r.display_title!==title(req.requestId)||r.head_sha!==req.revision||r.event!=='issue_comment'||r.head_branch!=='main'||r.run_attempt!==1||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path))fail('RUN_PROOF');
 if(all.some(x=>x.id<req.runId&&typeof x.display_title==='string'&&x.display_title.startsWith('ZS production metadata '+approvalId+' request ')))fail('RUN_REPEAT');
 return true;
}
async function authorize({env,event,proveMain,fetcher=fetch,clock=Date.now}){
 const req=validateEvent(env,event,clock());
 if(typeof proveMain!=='function'||await proveMain(req.revision)!==true||!tokenOk(env.GITHUB_TOKEN))fail('MAIN_OR_TOKEN');
 const read=async path=>{try{
  const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))fail('GITHUB_READ');return await r.json();
 }catch{fail('GITHUB_READ')}};
 verifyAuthorization({approval:await read('/issues/comments/'+approvalId),comments:await read('/issues/'+issue+'/comments?per_page=100&page=1'),runs:await read('/actions/workflows/app-native-production-metadata.yml/runs?per_page=100&page=1'),req});
 if(await proveMain(req.revision)!==true)fail('MAIN_CHANGED');validateEvent(env,event,clock());return req;
}
async function cfGet(account,token,path,fetcher){
 if(!hex32(account)||!tokenOk(token)||typeof fetcher!=='function')fail('CF_CONFIG');
 let b;try{
  const r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)fail('CF_READ');b=await r.json();
 }catch{fail('CF_READ')}
 if(b?.success!==true||!Object.hasOwn(b,'result'))fail('CF_READ');return b;
}
function validateStageConfig(env){
 if(env.ZS_APP_STAGE_ACCOUNT_ID!==stageAccount||!uuid(env.ZS_APP_STAGE_DB_ID)||env.ZS_APP_STAGE_ORIGIN!==stageOrigin||env.ZS_APP_STAGE_LINE_CHANNEL_ID!=='2012771887'||env.ZS_APP_STAGE_MESSAGING_CHANNEL_ID!=='2012782629')fail('STAGE_TARGET');
}
function stageInventory(env,settings,source){
 validateStageConfig(env);if(!Array.isArray(settings?.bindings))fail('STAGE_TARGET');
 const binding=(name,type,key)=>{
  const a=settings.bindings.filter(b=>b?.name===name);
  if(a.length!==1||a[0].type!==type||typeof a[0][key]!=='string')fail('STAGE_BINDING');return a[0][key];
 };
 const plain=n=>binding(n,'plain_text','text'),full=plain('APP_NATIVE_LIFF_ID'),tall=plain('APP_NATIVE_PARTICIPANT_TALL_LIFF_ID'),url=plain('APP_NATIVE_RECEIPT_GAS_URL');
 if(binding('APP_NATIVE_BFF_DB','d1','id')!==env.ZS_APP_STAGE_DB_ID||plain('APP_NATIVE_BFF_ORIGIN')!==stageOrigin||plain('LINE_LOGIN_CHANNEL_ID')!=='2012771887'||plain('APP_NATIVE_MESSAGING_CHANNEL_ID')!=='2012782629'||full!=='2012771887-50YzlwL5'||!/^2012771887-[A-Za-z0-9]{6,40}$/.test(tall)||tall===full||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(url))fail('STAGE_BINDING');
 if(typeof source!=='string')fail('STAGE_FOLDER');
 const folder=name=>{const a=[...source.matchAll(new RegExp("^var ZS_STAGE_RECEIPT_"+name+"_='([A-Za-z0-9_-]{10,200})';$","gm"))];if(a.length!==1)fail('STAGE_FOLDER');return a[0][1]};
 const child=folder('FOLDER'),parent=folder('PARENT');
 if(child===parent||parent!==receiptTarget.parent)fail('STAGE_FOLDER');
 return hashInventory({accountIds:[stageAccount],databaseIds:[env.ZS_APP_STAGE_DB_ID],origins:[stageOrigin,'https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev','https://zenryoku-smash-d1-phase41-setup-worker-stage.hitori-ojisan-52.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:[full,tall,'2012602642-3FKiOTVx','2012602642-XBSkXduO','2012602642-lKuGSb43','2012602642-R0wz2VVM'],receiptDeploymentIds:[url.split('/')[5]],receiptFolderIds:[child,parent]});
}
async function readStageMetadata({env,read,fetcher=fetch}){
 validateStageConfig(env);if(typeof read!=='function')fail('STAGE_TARGET');
 return stageInventory(env,(await cfGet(stageAccount,env.ZS_APP_STAGE_WORKER_TOKEN,'/workers/scripts/'+spec.stageWorker+'/settings',fetcher)).result,read('gas-native-receipt-stage/Code.gs'));
}
function one(b){if(!Array.isArray(b.result)||b.result.length!==1||b.result_info?.page!==1||b.result_info.count!==1||b.result_info.total_count!==1)fail('PROD_INVENTORY');return b.result[0]}
async function readProductionMetadata({env,fetcher=fetch}){
 const a=env.ZS_APP_PROD_ACCOUNT_ID,t=env.ZS_APP_PROD_BOOTSTRAP_TOKEN;
 if(!hex32(a)||a===stageAccount||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true')fail('PROD_CONFIG');
 const w=one(await cfGet(a,t,'/workers/workers?page=1&per_page=100',fetcher)),d=one(await cfGet(a,t,'/d1/database?page=1&per_page=100',fetcher));
 if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid))fail('PROD_TARGET');
 const target={accountId:a,workerId:w.id,databaseId:d.uuid};
 if(targetCommitment(target)!==targetHash)fail('PROD_TARGET');
 const actual=(await cfGet(a,t,'/workers/workers/'+w.id,fetcher)).result;
 if(actual?.id!==w.id||actual.name!==spec.worker||actual.deployed_on!==null||actual.subdomain?.enabled!==false||actual.subdomain?.previews_enabled!==false)fail('PROD_CLOSURE');
 const status=v=>v===false?'disabled':v===true?'enabled':'unknown';
 return {target,observability:status(actual.observability?.enabled),logpush:status(actual.logpush)};
}
function findScript(list,name){
 if(!Array.isArray(list)||list.length<1||list.length>500||list.some(x=>!gasId(x?.id)||typeof x.name!=='string')||new Set(list.map(x=>x.id)).size!==list.length)fail('GAS_INVENTORY');
 const a=list.filter(x=>x.name===name);if(a.length!==1)fail('GAS_PROJECT');return a[0].id;
}
function deploymentIds(list){
 if(!Array.isArray(list)||list.length<1||list.length>100||list.some(x=>!gasId(x?.deploymentId))||new Set(list.map(x=>x.deploymentId)).size!==list.length)fail('GAS_DEPLOYMENTS');return list.map(x=>x.deploymentId);
}
function dedicatedDeployment(list,description){
 deploymentIds(list);const a=list.filter(x=>Number.isInteger(x.versionNumber)&&x.versionNumber>0);
 if(a.length!==1||a[0].description!==description)fail('GAS_DEPLOYMENT_TARGET');return a[0].deploymentId;
}
function legacyInventory({account,scripts,legacy,stage,retired,legacyId,legacyScriptId}){
 if(account?.loggedIn!==true||typeof account.email!=='string'||!account.email.includes('@')||createHash('sha256').update(account.email.trim().toLowerCase()).digest('hex')===receiptTarget.accountHash||!gasId(legacyId)||!gasId(legacyScriptId))fail('LEGACY_ACCOUNT');
 const stageScript=findScript(scripts,stageTitle),retiredScript=findScript(scripts,receiptTarget.retiredTitle);
 if(new Set([stageScript,retiredScript,legacyScriptId]).size!==3||!scripts.some(x=>x.id===legacyScriptId))fail('LEGACY_PROJECT');
 const old=deploymentIds(legacy),stageId=dedicatedDeployment(stage,'native-stage-receipt-v1'),retiredIds=deploymentIds(retired);
 if(!old.includes(legacyId)||!retired.some(x=>Number.isInteger(x.versionNumber)&&x.versionNumber>0)||old.includes(stageId)||retiredIds.includes(stageId)||retiredIds.some(id=>old.includes(id)))fail('LEGACY_DEPLOYMENT');
 return {hashes:[...new Set([...old,...deploymentIds(stage),...retiredIds].map(v=>digest('receiptDeploymentIds',v)))].sort(),stageHash:digest('receiptDeploymentIds',stageId)};
}
// Pure comparator: tests may supply fixture pins; the CLI below always uses
// the independently confirmed real pins, never input/environment pins.
function compareWithPins({stage,legacy,production,receiptId,historical},pins){
 if(!hex(pins?.targetHash)||!hex(pins?.folderCollisionHash))fail('PINS');
 const inv=validateHashInventory(stage),raw=legacy?.hashes;
 if(!Array.isArray(raw)||raw.length<3||raw.length>100||raw.some(v=>!hex(v))||new Set(raw).size!==raw.length||!hex(legacy.stageHash)||!raw.includes(legacy.stageHash)||inv.hashes.receiptDeploymentIds.length!==1||inv.hashes.receiptDeploymentIds[0]!==legacy.stageHash)fail('RECEIPT_STAGE_COLLISION_PROOF');
 if(!gasId(receiptId)||historical?.receiptHistoryVerified!==true||historical.receiptCurrentDeploymentVerified!==false||historical.lineConsoleEvidenceVerified!==true||historical.lineAuthenticationVerified!==false||historical.deploymentAllowed!==false||targetCommitment(production.target)!==pins.targetHash)fail('PROD_EVIDENCE');
 const hashes={...inv.hashes,receiptDeploymentIds:[...new Set([...inv.hashes.receiptDeploymentIds,...raw])].sort()};
 const protectedInventory=validateHashInventory({kind,hashes}),observed={accountIds:digest('accountIds',production.target.accountId),databaseIds:digest('databaseIds',production.target.databaseId),origins:digest('origins',spec.origin),channelIds:digest('channelIds','2012934945'),liffIds:digest('liffIds','2012934945-MPGHJQwN'),receiptDeploymentIds:digest('receiptDeploymentIds',receiptId),receiptFolderIds:pins.folderCollisionHash};
 for(const [k,v] of Object.entries(observed))if(hashes[k].includes(v))fail('TARGET_COLLISION');
 return {protectedInventory,inventoryHash:inventoryCommitment(protectedInventory),receiptDeploymentHash:observed.receiptDeploymentIds};
}
function compareMetadata(input){
 const r=compareWithPins(input,{targetHash,folderCollisionHash});
 return {...r,receiptFolderHash:receiptTarget.folderHash,folderCollisionHash,targetHash,observability:input.production.observability,logpush:input.production.logpush,recordedLineEvidence:true,lineAuthenticationVerified:false,receiptMetadataVerified:true,receiptLiveProbePerformed:false,d1SqlOperations:0,analyticsOperations:0,externalWrites:0,deploymentAllowed:false};
}
// Exactly the already-used clasp metadata commands. Ephemeral separate HOME;
// secrets, raw identifiers and any command output never enter logs/job outputs.
function withClasp(env,credential,verifyAccount,work){
 const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
 if(typeof credential!=='string'||!credential||credential.length>100000||!env.RUNNER_TEMP)fail('GAS_CONFIG');
 try{JSON.parse(credential)}catch{fail('GAS_CONFIG')}
 const home=fs.mkdtempSync(path.join(env.RUNNER_TEMP,'zs-metadata-'));
 try{
  fs.chmodSync(home,0o700);fs.writeFileSync(path.join(home,'.clasprc.json'),credential,{mode:0o600,flag:'wx'});
  const childEnv={PATH:env.PATH||'',HOME:home,LANG:'C.UTF-8',CI:'true'};
  const call=(args,cwd=home)=>{try{return JSON.parse(execFileSync('clasp',args,{cwd,env:childEnv,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000,maxBuffer:2*1024*1024}))}catch{fail('GAS_METADATA_READ')}};
  const account=call(['show-authorized-user','--json']);verifyAccount(account);
  const scripts=call(['--json','list-scripts']);
  const deployments=id=>{
   if(!gasId(id)||!Array.isArray(scripts)||!scripts.some(x=>x.id===id))fail('GAS_PROJECT');
   const cwd=fs.mkdtempSync(path.join(home,'project-'));
   fs.writeFileSync(path.join(cwd,'.clasp.json'),JSON.stringify({scriptId:id,rootDir:'.'}),{mode:0o600,flag:'wx'});
   return call(['--json','list-deployments'],cwd);
  };
  return work({account,scripts,deployments});
 }finally{fs.rmSync(home,{recursive:true,force:true})}
}
function verifyLegacyAccount(account){
 if(account?.loggedIn!==true||typeof account.email!=='string'||!account.email.includes('@')||createHash('sha256').update(account.email.trim().toLowerCase()).digest('hex')===receiptTarget.accountHash)fail('LEGACY_ACCOUNT');
}
function readLegacyGas(env){
 const legacyScriptId=env.GAS_STAGE_SCRIPT_ID,legacyId=env.GAS_STAGE_DEPLOYMENT_ID;
 if(!gasId(legacyScriptId)||!gasId(legacyId))fail('LEGACY_CONFIG');
 return withClasp(env,env.GAS_STAGE_CLASPRC_JSON,verifyLegacyAccount,({account,scripts,deployments})=>{
 const stageScript=findScript(scripts,stageTitle),retiredScript=findScript(scripts,receiptTarget.retiredTitle);
 if(new Set([stageScript,retiredScript,legacyScriptId]).size!==3)fail('LEGACY_PROJECT');
 return legacyInventory({account,scripts,legacy:deployments(legacyScriptId),stage:deployments(stageScript),retired:deployments(retiredScript),legacyId,legacyScriptId});
})}
function readProductionGas(env){return withClasp(env,env.ZS_APP_PROD_GAS_CLASPRC_JSON,assertProductionGoogleAccount,({scripts,deployments})=>{
 return dedicatedDeployment(deployments(findScript(scripts,receiptTarget.title)),receiptTarget.marker);
})}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),proveMain=createMainProof(execFileSync),req=await authorize({env,event,proveMain});
 const read=p=>fs.readFileSync(p,'utf8'),output=(k,v)=>fs.appendFileSync(env.GITHUB_OUTPUT,k+'='+JSON.stringify(v)+'\n');
 if(env.GITHUB_JOB==='stage'){
  const result=await readStageMetadata({env,read});if(!proveMain(req.revision))fail('MAIN_CHANGED');output('stage_inventory',result);
  console.log('PRODUCTION_METADATA_STAGE_VERIFIED '+JSON.stringify({revision:req.revision,inventoryHash:inventoryCommitment(result),cloudflareGets:1,d1SqlOperations:0,externalWrites:0}));
 }else if(env.GITHUB_JOB==='legacy_gas'){
  const result=readLegacyGas(env);if(!proveMain(req.revision))fail('MAIN_CHANGED');output('legacy_inventory',result);
  console.log('PRODUCTION_METADATA_LEGACY_GAS_VERIFIED '+JSON.stringify({revision:req.revision,deploymentHashCount:result.hashes.length,externalWrites:0}));
 }else{
  const stage=JSON.parse(env.ZS_META_STAGE_INVENTORY||'null'),legacy=JSON.parse(env.ZS_META_LEGACY_INVENTORY||'null');validateHashInventory(stage);
  const historical=await readRecordedEvidence({token:env.GITHUB_TOKEN,read});if(!proveMain(req.revision))fail('MAIN_CHANGED');
  const production=await readProductionMetadata({env}),receiptId=readProductionGas(env);
  const result=compareMetadata({stage,legacy,production,receiptId,historical});if(!proveMain(req.revision))fail('MAIN_CHANGED');
  console.log('PRODUCTION_METADATA_VERIFIED '+JSON.stringify({revision:req.revision,requestId:req.requestId,runId:req.runId,...result}));
 }
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_(?:METADATA|PROTECTED|INIT_RUNNER|RECEIPT)_NO_GO_[A-Za-z0-9_]+$/.test(e?.message||'')?e.message:'PRODUCTION_METADATA_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={validateEvent,verifyAuthorization,authorize,stageInventory,readStageMetadata,readProductionMetadata,findScript,deploymentIds,dedicatedDeployment,legacyInventory,compareWithPins,compareMetadata,command,title,approvalAt,approvalBody};
