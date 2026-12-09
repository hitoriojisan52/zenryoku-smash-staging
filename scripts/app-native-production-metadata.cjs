'use strict';
// GEN14: production-only recovery from verified prior metadata; no stage or legacy reread. No SQL, analytics, GAS
// execution, source pull, signed probe, file content or environment mutation.
const {createHash}=require('node:crypto'),{spec}=require('./app-native-production-target.cjs');
const {target:receiptTarget,assertProductionGoogleAccount}=require('./app-native-production-receipt.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {readRecordedEvidence,prepareConfirmedPrivateManifest}=require('./app-native-production-initialization-runner.cjs');
const {digest,hashInventory,validateHashInventory,inventoryCommitment,kind}=require('./app-native-production-protected.cjs');
const {createMainProof}=require('./ai-approved-actions.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,issue=789,approvalId=7368353279;
const workflow='.github/workflows/app-native-production-metadata.yml';
const stageAccount='5817f07a73dbb56011012074ce1b11c5',stageOrigin='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const stageTitle='全力☆スマッシュ 領収書専用補助GAS（独立検証20261124）';
const targetHash='de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667';
// Independently checked exact Drive folder and parent; preserve the former
// case-insensitive collision rule without emitting the folder identifier.
const folderCollisionHash='88a397115cb7f9db650f732075bbed8fa4d5b1c21aabfdb04fae5416b4e68153';
const approvalAt="2026-12-03T05:04:54Z";
const approvalBody="【GEN14 技術実行記録（ユーザーGEN13環境構築継続承認7368244004の範囲）】run47039594576 attempt1 completed/failure。legacy_gas job144024278451 success・6 deployment hash、stage job144024474800 success・前回inventory commitment d720bd68f80a0e3f4c41a181f551c8b27b67ba104e317d60e6762136b37860f8一致、stage GAS hash一致。legacy jobログ『Skip output legacy_inventory since it may contain secret』、production job144024596027 RECEIPT_STAGE_COLLISION_PROOF停止。誤判定によりjob間JSON受け渡し欠落が原因。旧run/旧承認再送禁止。既存の成功jobログの型別hashのみを正本化し、固定run/job/対象commitmentで照合、検証/旧GASの再読取を省略するproduction-only metadataの新規一回技術実行（GEN13承認内）を行う。欠測を実通信前に拒否。団体GAS既存metadata/フォルダ、Worker/D1 metadata GETと既存本人ID形式のみに限定、manifestメモリ内組立。生ID/認証情報出力禁止、D1 SQL/Analytics/旧特例再利用・GAS実行・実配備・公開・権限/Secrets変更・業務データ変更なし。既存保護・最新main/排他・個別配備gate維持。最大3回改善の3回目、失敗時は原因記録し再送しない。";
const fail=c=>{throw Error('PRODUCTION_METADATA_NO_GO_'+c)};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v),hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v),hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const gasId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{30,180}$/.test(v),pos=v=>Number.isSafeInteger(v)&&v>0,tokenOk=v=>typeof v==='string'&&/^\S{20,500}$/.test(v);
const command=revision=>'ZS_PROD_METADATA_V1 '+approvalId+' '+revision,title=id=>'ZS production metadata '+approvalId+' request '+id;
function validateEvent(env,event,now){
 const revision=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),c=event?.comment,id=c?.id,age=now-Date.parse(c?.created_at);
 if(!sha(revision)||!pos(runId)||!pos(id)||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repoId)||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='production'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||env.ZS_META_APPROVAL!==String(approvalId))fail('EXECUTION');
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
 const previous=all.find(x=>x.id===47038285534);
 if(!previous||previous.display_title!=='ZS production metadata 7367792584 request 7368112501'||previous.head_sha!=='7260cbf37f99a40df07ae01344d90fd4600c6a73'||previous.status!=='completed'||previous.conclusion!=='failure'||previous.run_attempt!==1||previous.repository?.id!==repoId||previous.head_repository?.id!==repoId||previous.event!=='issue_comment'||previous.head_branch!=='main')fail('PREVIOUS_RUN');
 const recovery=all.find(x=>x.id===47039594576);
 if(!recovery||recovery.display_title!=='ZS production metadata 7368244004 request 7368300433'||recovery.head_sha!=='794dce557e31fa923293b77e8e0c3497a3d69a31'||recovery.status!=='completed'||recovery.conclusion!=='failure'||recovery.run_attempt!==1||recovery.repository?.id!==repoId||recovery.head_repository?.id!==repoId||recovery.event!=='issue_comment'||recovery.head_branch!=='main')fail('PREVIOUS_RECOVERY');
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
async function readProductionMetadata({env,fetcher=fetch,state='undeployed'}){
 if(!['undeployed','closed-deployed','closed-apac-pair','public-apac-pair'].includes(state))fail('PROD_CONFIG');
 const a=env.ZS_APP_PROD_ACCOUNT_ID,t=env.ZS_APP_PROD_BOOTSTRAP_TOKEN;
 if(!hex32(a)||a===stageAccount||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true')fail('PROD_CONFIG');
 const w=one(await cfGet(a,t,'/workers/workers?page=1&per_page=100',fetcher)),dbs=await cfGet(a,t,'/d1/database?page=1&per_page=100',fetcher);
 let d;
 if(state==='closed-apac-pair'||state==='public-apac-pair'){
  const rows=dbs.result,i=dbs.result_info;
  if(!Array.isArray(rows)||rows.length!==2||i?.page!==1||i.count!==2||i.total_count!==2||i.total_pages!==undefined&&i.total_pages!==1||
    !rows.some(x=>x?.name===spec.database+'-apac'&&x.uuid==='8c1b5f39-966a-441b-87ba-e57d07ab44a7'))fail('PROD_INVENTORY');
  d=rows.find(x=>x?.name===spec.database&&x.uuid==='f53689ca-9164-4255-9164-6be17cd031e2');
 }else d=one(dbs);
 if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid))fail('PROD_TARGET');
 const target={accountId:a,workerId:w.id,databaseId:d.uuid};
 if(targetCommitment(target)!==targetHash)fail('PROD_TARGET');
 const actual=(await cfGet(a,t,'/workers/workers/'+w.id,fetcher)).result;
 const deploymentOk=state==='undeployed'?actual?.deployed_on===null:typeof actual?.deployed_on==='string'&&Number.isFinite(Date.parse(actual.deployed_on))&&actual.observability?.enabled===false&&actual.logpush===false;
 if(actual?.id!==w.id||actual.name!==spec.worker||!deploymentOk||actual.subdomain?.enabled!==(state==='public-apac-pair')||actual.subdomain?.previews_enabled!==false)fail('PROD_CLOSURE');
 const status=v=>v===false?'disabled':v===true?'enabled':'unknown';
 return {target,observability:status(actual.observability?.enabled),logpush:status(actual.logpush)};
}
function findScript(list,name,category='GAS_PROJECT'){
 if(!Array.isArray(list)||list.length<1||list.length>500||list.some(x=>!gasId(x?.id)||typeof x.name!=='string')||new Set(list.map(x=>x.id)).size!==list.length)fail('GAS_INVENTORY');
 const a=list.filter(x=>x.name===name);if(a.length!==1)fail(category+(a.length===0?'_MISSING':'_AMBIGUOUS'));return a[0].id;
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
 const stageScript=findScript(scripts,stageTitle,'GAS_STAGE_PROJECT'),retiredScript=findScript(scripts,receiptTarget.retiredTitle,'GAS_RETIRED_PROJECT');
 // A container-bound legacy project need not appear in the standalone
 // script listing. Its exact configured script AND deployment IDs are
 // checked against the direct read of that project; never search for it.
 if(new Set([stageScript,retiredScript,legacyScriptId]).size!==3)fail('LEGACY_PROJECT');
 const old=deploymentIds(legacy),stageId=dedicatedDeployment(stage,'native-stage-receipt-v1'),retiredIds=deploymentIds(retired);
 if(!old.includes(legacyId)||!retired.some(x=>Number.isInteger(x.versionNumber)&&x.versionNumber>0)||old.includes(stageId)||retiredIds.includes(stageId)||retiredIds.some(id=>old.includes(id)))fail('LEGACY_DEPLOYMENT');
 return {hashes:[...new Set([...old,...deploymentIds(stage),...retiredIds].map(v=>digest('receiptDeploymentIds',v)))].sort(),stageHash:digest('receiptDeploymentIds',stageId)};
}
// Pure comparator: tests may supply fixture pins; the CLI below always uses
// the independently confirmed real pins, never input/environment pins.

 // Only typed hash evidence from exact successful jobs. No raw identifiers,
 // secrets or owner hash. This is a historical snapshot, not a new live check.
const priorSnapshot={"stage":{"kind":"zs-protected-sha256-v1","hashes":{"accountIds":["7cd30d10a78646f87e0ba28f9afeaffec0cbea8fb4d8832cdc91e8cd8418c66c"],"databaseIds":["9361ea3cabd13efc2fc911d6d685d7d358d09bd27cb3ce787a3d9811a4023c5d"],"origins":["0dacb7e24a5e4a987a0a10cc7d9e5c0c79b6f252fd209040ea5a4b2933e19719","aab9406299569b7719dab529f5ab06af930a7064eb9de892e201cffb8a99ae28","b6a5eb6a49d0d2570d195b945a9503747577588fe1f0c043032bfb66463f94ec"],"channelIds":["362563a837df052483516c4044cec4e2f196e57c8351ede54defdce101b9c76f","a3149d2bed08ba094a8da50b211fccc9589949763cb4619ed824beda0d03422d","c78d9f3c9c27971f91af1531a859fd5461cbdafca6e3067a394d654d437ddbf6","e780ee8386ce21eaa4693dc7a04e2bf3e34982230160a174e40a867adf29fe43"],"liffIds":["0b19f9896439521cc1c3ee406f9a20df84c1f947a3c6f6847c4d3fbf779de8ce","904f11d5170d50cdc78cd11557be7976d1f543fba385cde346fc0ef056bda6b5","9bea756583f25fdb8a7254b49054d945822f02a2f8525f3774d4cda5e0aaff35","a9e856aa25d345a781aca47c96c603790bf113cc3eb1b36aa2483226c8451fe0","b8e063e59a00ac11c34563c57c00890c8aa24155b233483837d3695bbffbcd7c","c635987ff3cff8294cca7d0d6bfcdf640e978912d09d4af158314df3ea02c41f"],"receiptDeploymentIds":["faa22577e8561249ea61b9bd566715c74899925d003dbb9311a90fcbb4668238"],"receiptFolderIds":["29f4e88d419761bd78822a28fa015a7cdb329358b1d9aa2ead479c953bafe246","2b60ccc537d0d78a2f930df4734dbca8abae616e5cecca1dd39077dc30a2eb99"]}},"legacy":{"hashes":["48d90d3df35cce108af5076f9b97580f93c38dac2c6dc6ccd8dc866d204560bf","91d48666511b1026f81c32f8356cc48e2368496c0c29af0362d7925fce653fcb","94aa12501e451c8aa05152fdff5ac51aec041cedd4de8c8514e0fd1ded45c69e","a696d02a8399ad226b6b4c3a2b6f93d99834a85d76d4a6a89744c252743f7a57","b72f1f012eb58c0a375a9f96b8441f622b249d692a6554ab8c286e2d478ddaa4","faa22577e8561249ea61b9bd566715c74899925d003dbb9311a90fcbb4668238"],"stageHash":"faa22577e8561249ea61b9bd566715c74899925d003dbb9311a90fcbb4668238"}};
const priorStageCommitment='d720bd68f80a0e3f4c41a181f551c8b27b67ba104e317d60e6762136b37860f8';
function mergeProtectedEvidence(stage,legacy){
 const inv=validateHashInventory(stage),raw=legacy?.hashes;
 if(!Array.isArray(raw)||raw.length<3||raw.length>100||raw.some(v=>!hex(v))||new Set(raw).size!==raw.length||!hex(legacy.stageHash)||!raw.includes(legacy.stageHash)||inv.hashes.receiptDeploymentIds.length!==1||inv.hashes.receiptDeploymentIds[0]!==legacy.stageHash)fail('RECEIPT_STAGE_COLLISION_PROOF');
 return validateHashInventory({kind,hashes:{...inv.hashes,receiptDeploymentIds:[...new Set([...inv.hashes.receiptDeploymentIds,...raw])].sort()}});
}
function verifyPriorSnapshot(jobs){
 const expected=[[144024278451,'legacy_gas','success'],[144024474800,'stage','success'],[144024596027,'production','failure']];
 if(jobs?.total_count!==3||!Array.isArray(jobs.jobs)||jobs.jobs.length!==3||!expected.every(([id,name,conclusion])=>jobs.jobs.filter(j=>j.id===id&&j.name===name&&j.conclusion===conclusion&&j.status==='completed'&&j.run_id===47039594576&&j.head_sha==='794dce557e31fa923293b77e8e0c3497a3d69a31').length===1))fail('PRIOR_JOB_PROOF');
 if(inventoryCommitment(priorSnapshot.stage)!==priorStageCommitment||priorSnapshot.legacy.hashes.length!==6)fail('PRIOR_SNAPSHOT');
 mergeProtectedEvidence(priorSnapshot.stage,priorSnapshot.legacy);
 return structuredClone(priorSnapshot);
}
async function readPriorSnapshot({token,fetcher=fetch}){
 if(!tokenOk(token))fail('TOKEN');
 let value;try{
  const r=await fetcher('https://api.github.com/repos/'+repo+'/actions/runs/47039594576/jobs?per_page=100',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers.get('link'))fail('PRIOR_JOB_READ');
  value=await r.json();
 }catch{fail('PRIOR_JOB_READ')}
 return verifyPriorSnapshot(value);
}
function assemblePrivateMetadata({revision,production,receipt,result,ownerLineUserId,historical}){
 if(result?.deploymentAllowed!==false||result.receiptMetadataVerified!==true||result.receiptFolderMetadataVerified!==true||historical?.lineConsoleEvidenceVerified!==true||historical.lineAuthenticationVerified!==false)fail('MANIFEST_EVIDENCE');
 const line={loginChannelId:'2012934945',messagingChannelId:'2012596717',loginProviderId:'2005805063',messagingProviderId:'2005805063',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']};
 const privateTarget=prepareConfirmedPrivateManifest({revision,target:production.target,receipt:{deploymentId:receipt.receiptId,folderId:receipt.folderId},protectedInventory:result.protectedInventory,line,ownerLineUserId});
 return {privateTarget,line};
}
function preparePrivateMetadata(input){
 const {privateTarget}=assemblePrivateMetadata(input);
 return {privateManifestPrepared:true,privateManifestPersisted:false,manifestHash:createHash('sha256').update(JSON.stringify(privateTarget),'utf8').digest('hex')};

}

function compareWithPins({stage,legacy,production,receiptId,historical},pins){
 if(!hex(pins?.targetHash)||!hex(pins?.folderCollisionHash))fail('PINS');
 const protectedInventory=mergeProtectedEvidence(stage,legacy);
 const hashes=protectedInventory.hashes;
 if(!gasId(receiptId)||historical?.receiptHistoryVerified!==true||historical.receiptCurrentDeploymentVerified!==false||historical.lineConsoleEvidenceVerified!==true||historical.lineAuthenticationVerified!==false||historical.deploymentAllowed!==false||targetCommitment(production.target)!==pins.targetHash)fail('PROD_EVIDENCE');
 const observed={accountIds:digest('accountIds',production.target.accountId),databaseIds:digest('databaseIds',production.target.databaseId),origins:digest('origins',spec.origin),channelIds:digest('channelIds','2012934945'),liffIds:digest('liffIds','2012934945-MPGHJQwN'),receiptDeploymentIds:digest('receiptDeploymentIds',receiptId),receiptFolderIds:pins.folderCollisionHash};
 for(const [k,v] of Object.entries(observed))if(hashes[k].includes(v))fail('TARGET_COLLISION');
 return {protectedInventory,inventoryHash:inventoryCommitment(protectedInventory),receiptDeploymentHash:observed.receiptDeploymentIds};
}
function compareMetadata(input){
 if(typeof input.folderId!=='string'||createHash('sha256').update(input.folderId,'utf8').digest('hex')!==receiptTarget.folderHash||digest('receiptFolderIds',input.folderId)!==folderCollisionHash)fail('DRIVE_FOLDER_TARGET');
 const r=compareWithPins(input,{targetHash,folderCollisionHash});
 return {...r,receiptFolderHash:receiptTarget.folderHash,folderCollisionHash,targetHash,observability:input.production.observability,logpush:input.production.logpush,recordedLineEvidence:true,lineAuthenticationVerified:false,receiptMetadataVerified:true,receiptFolderMetadataVerified:true,receiptLiveProbePerformed:false,d1SqlOperations:0,analyticsOperations:0,externalWrites:0,deploymentAllowed:false};
}
// Exactly the already-used clasp metadata commands. Ephemeral separate HOME;
// secrets, raw identifiers and any command output never enter logs/job outputs.
async function withClasp(env,credential,verifyAccount,work,exactUnlistedScriptId=null){
 const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
 if(typeof credential!=='string'||!credential||credential.length>100000||!env.RUNNER_TEMP)fail('GAS_CONFIG');
 try{JSON.parse(credential)}catch{fail('GAS_CONFIG')}
 const home=fs.mkdtempSync(path.join(env.RUNNER_TEMP,'zs-metadata-'));
 try{
  const authPath=path.join(home,'.clasprc.json');fs.chmodSync(home,0o700);fs.writeFileSync(authPath,credential,{mode:0o600,flag:'wx'});
  const childEnv={PATH:env.PATH||'',HOME:home,LANG:'C.UTF-8',CI:'true'};
  const call=(args,cwd=home)=>{try{return JSON.parse(execFileSync('clasp',args,{cwd,env:childEnv,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000,maxBuffer:2*1024*1024}))}catch{fail('GAS_METADATA_READ')}};
  const account=call(['show-authorized-user','--json']);verifyAccount(account);
  const scripts=call(['--json','list-scripts']);
  const deployments=id=>{
   if(!gasId(id)||!Array.isArray(scripts)||(!scripts.some(x=>x.id===id)&&id!==exactUnlistedScriptId))fail('GAS_PROJECT_SCOPE');
   const cwd=fs.mkdtempSync(path.join(home,'project-'));
   fs.writeFileSync(path.join(cwd,'.clasp.json'),JSON.stringify({scriptId:id,rootDir:'.'}),{mode:0o600,flag:'wx'});
   return call(['--json','list-deployments'],cwd);
  };
  const refreshedCredential=()=>{try{return JSON.parse(fs.readFileSync(authPath,'utf8'))}catch{fail('GAS_CONFIG')}};
  return await work({account,scripts,deployments,refreshedCredential});
 }finally{fs.rmSync(home,{recursive:true,force:true})}
}
function verifyLegacyAccount(account){
 if(account?.loggedIn!==true||typeof account.email!=='string'||!account.email.includes('@')||createHash('sha256').update(account.email.trim().toLowerCase()).digest('hex')===receiptTarget.accountHash)fail('LEGACY_ACCOUNT');
}
function readLegacyGas(env){
 const legacyScriptId=env.GAS_STAGE_SCRIPT_ID,legacyId=env.GAS_STAGE_DEPLOYMENT_ID;
 if(!gasId(legacyScriptId)||!gasId(legacyId))fail('LEGACY_CONFIG');
 return withClasp(env,env.GAS_STAGE_CLASPRC_JSON,verifyLegacyAccount,({account,scripts,deployments})=>{
 const stageScript=findScript(scripts,stageTitle,'GAS_STAGE_PROJECT'),retiredScript=findScript(scripts,receiptTarget.retiredTitle,'GAS_RETIRED_PROJECT');
 if(new Set([stageScript,retiredScript,legacyScriptId]).size!==3)fail('LEGACY_PROJECT');
 return legacyInventory({account,scripts,legacy:deployments(legacyScriptId),stage:deployments(stageScript),retired:deployments(retiredScript),legacyId,legacyScriptId});
},legacyScriptId)}

// Use the already refreshed credential in the isolated clasp HOME. Do not
// request new scopes, print a token or attempt a second OAuth login.
function readClaspAccessToken(store){
 if(!store||typeof store!=='object'||Array.isArray(store))fail('DRIVE_AUTH_FORMAT');
 const auth=store.tokens?.default??(store.token&&store.oauth2ClientSettings?store.token:store);
 if(!auth||typeof auth.access_token!=='string'||!/^\S{20,4096}$/.test(auth.access_token)||auth.token_type!==undefined&&String(auth.token_type).toLowerCase()!=='bearer')fail('DRIVE_AUTH_UNAVAILABLE');
 return auth.access_token;
}
function verifyFolderMetadataWithPins(value,pins){
 if(!hex(pins?.exactHash)||!hex(pins?.collisionHash))fail('DRIVE_PIN');
 if(value?.nextPageToken||value?.incompleteSearch===true||value?.incompleteSearch!==undefined&&value.incompleteSearch!==false||!Array.isArray(value?.files)||value.files.length!==1)fail('DRIVE_FOLDER_INVENTORY');
 const f=value.files[0];
 if(typeof f?.id!=='string'||!/^[A-Za-z0-9_-]{10,200}$/.test(f.id)||f.name!==receiptTarget.name||f.mimeType!=='application/vnd.google-apps.folder'||f.trashed!==false||!Array.isArray(f.parents)||f.parents.length!==1||f.parents[0]!==receiptTarget.parent||createHash('sha256').update(f.id,'utf8').digest('hex')!==pins.exactHash||digest('receiptFolderIds',f.id)!==pins.collisionHash)fail('DRIVE_FOLDER_TARGET');
 return f.id;
}
async function readFolderMetadata({store,fetcher=fetch}){
 const token=readClaspAccessToken(store);
 // Exact parent/name/mime and no file content or permissions read.
 const q="'"+receiptTarget.parent+"' in parents and name = '"+receiptTarget.name+"' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
 const query=new URLSearchParams({q,fields:'nextPageToken,incompleteSearch,files(id,name,mimeType,parents,trashed)',pageSize:'2'});
 let v;try{
  const r=await fetcher('https://www.googleapis.com/drive/v3/files?'+query.toString(),{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)fail('DRIVE_METADATA_READ');
  v=await r.json();
 }catch{fail('DRIVE_METADATA_READ')}
 return verifyFolderMetadataWithPins(v,{exactHash:receiptTarget.folderHash,collisionHash:folderCollisionHash});
}

function readProductionGas(env){return withClasp(env,env.ZS_APP_PROD_GAS_CLASPRC_JSON,assertProductionGoogleAccount,async({scripts,deployments,refreshedCredential})=>{
 const receiptId=dedicatedDeployment(deployments(findScript(scripts,receiptTarget.title,'GAS_PROD_PROJECT')),receiptTarget.marker);
 const folderId=await readFolderMetadata({store:refreshedCredential()});
 return {receiptId,folderId};
})}
// GEN14 successful metadata commitment. Rebuild only from the independently
// pinned production identity, current dedicated GAS and folder metadata,
// and the historical stage/legacy job witnesses. Never load a manifest Secret.
const confirmedVersionEvidence=Object.freeze({
 inventoryHash:'7dc1951627bff750e14a52b4925dbadc19a9b4b9b460a03e467448b23786a280',
 receiptDeploymentHash:'ae007da9b6e5fa1f25b384b851f4d330e47707e657866f6361e6b0e4f7da7433',
 targetHash,receiptFolderHash:receiptTarget.folderHash,folderCollisionHash
});
function verifyVersionMetadata(result){
 if(!result||Object.entries(confirmedVersionEvidence).some(([k,v])=>result[k]!==v)||inventoryCommitment(validateHashInventory(result.protectedInventory))!==confirmedVersionEvidence.inventoryHash||
 result.observability!=='disabled'||result.logpush!=='disabled'||result.recordedLineEvidence!==true||result.lineAuthenticationVerified!==false||result.receiptMetadataVerified!==true||result.receiptFolderMetadataVerified!==true||result.receiptLiveProbePerformed!==false||result.deploymentAllowed!==false||result.externalWrites!==0||result.d1SqlOperations!==0||result.analyticsOperations!==0)fail('VERSION_METADATA_CHANGED');
 return true;
}
async function supplyVersionInputs({env,read,proveMain,verifyPreparation,fetcher=fetch,githubFetcher=fetch,state='undeployed'}={}){
 if(!env||!sha(env.GITHUB_SHA)||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA||typeof read!=='function'||typeof proveMain!=='function'||typeof verifyPreparation!=='function'||typeof fetcher!=='function'||typeof githubFetcher!=='function'||!/^U[0-9a-f]{32}$/i.test(env.ZS_APP_PROD_OWNER_LINE_USER_ID||''))fail('VERSION_CONFIG');
 if(await verifyPreparation()!==true||await proveMain(env.GITHUB_SHA)!==true)fail('VERSION_PREPARATION');
 const {stage,legacy}=await readPriorSnapshot({token:env.GITHUB_TOKEN,fetcher:githubFetcher});
 const historical=await readRecordedEvidence({token:env.GITHUB_TOKEN,read,fetcher:githubFetcher});
 if(await proveMain(env.GITHUB_SHA)!==true)fail('MAIN_CHANGED');
 const production=await readProductionMetadata({env,fetcher,state});
 const receipt=await readProductionGas(env);
 const result=compareMetadata({stage,legacy,production,...receipt,historical});
 verifyVersionMetadata(result);
 const {privateTarget,line}=assemblePrivateMetadata({revision:env.GITHUB_SHA,production,receipt,result,ownerLineUserId:env.ZS_APP_PROD_OWNER_LINE_USER_ID,historical});
 if(await proveMain(env.GITHUB_SHA)!==true)fail('MAIN_CHANGED');
 // Never persist or log this object. Historical signed capability and
 // present metadata are not a live GAS probe or LINE user authentication.
 return {privateTarget,expectedTarget:production.target,line,receiptMetadataVerified:true,receiptHistoryVerified:true,receiptLiveProbePerformed:false,lineConsoleEvidenceVerified:true,lineAuthenticationVerified:false};
}
// Protective route closure must not depend on LINE, GAS, analytics or D1 SQL.
// Resolve only the pinned infrastructure identity; transport rechecks it.
async function readProductionIdentityForClose({env,fetcher=fetch}={}){
 const a=env?.ZS_APP_PROD_ACCOUNT_ID,t=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN;
 if(!hex32(a)||a===stageAccount||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true')fail('PROD_CONFIG');
 const w=one(await cfGet(a,t,'/workers/workers?page=1&per_page=100',fetcher)),d=one(await cfGet(a,t,'/d1/database?page=1&per_page=100',fetcher));
 if(w?.name!==spec.worker||!hex32(w.id)||d?.name!==spec.database||!uuid(d.uuid))fail('PROD_TARGET');
 const target={accountId:a,workerId:w.id,databaseId:d.uuid};
 if(targetCommitment(target)!==targetHash)fail('PROD_TARGET');
 return target;
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env;
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1024*1024)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),proveMain=createMainProof(execFileSync),req=await authorize({env,event,proveMain});
 const read=p=>fs.readFileSync(p,'utf8');
 const {stage,legacy}=await readPriorSnapshot({token:env.GITHUB_TOKEN});
 const historical=await readRecordedEvidence({token:env.GITHUB_TOKEN,read});
 if(!/^U[0-9a-f]{32}$/i.test(env.ZS_APP_PROD_OWNER_LINE_USER_ID||''))fail('OWNER_CONFIG');
 if(!proveMain(req.revision))fail('MAIN_CHANGED');
 const production=await readProductionMetadata({env}),receipt=await readProductionGas(env);
 const result=compareMetadata({stage,legacy,production,...receipt,historical});
 const manifest=preparePrivateMetadata({revision:req.revision,production,receipt,result,ownerLineUserId:env.ZS_APP_PROD_OWNER_LINE_USER_ID,historical});
 if(!proveMain(req.revision))fail('MAIN_CHANGED');
 console.log('PRODUCTION_METADATA_VERIFIED '+JSON.stringify({revision:req.revision,requestId:req.requestId,runId:req.runId,priorRunId:47039594576,stageMetadataReused:true,legacyMetadataReused:true,...result,...manifest}));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_(?:METADATA|PROTECTED|INIT_RUNNER|RECEIPT)_NO_GO_[A-Za-z0-9_]+$/.test(e?.message||'')?e.message:'PRODUCTION_METADATA_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={validateEvent,verifyAuthorization,authorize,stageInventory,readStageMetadata,readProductionMetadata,findScript,deploymentIds,dedicatedDeployment,legacyInventory,compareWithPins,compareMetadata,readClaspAccessToken,verifyFolderMetadataWithPins,readFolderMetadata,readProductionGas,mergeProtectedEvidence,verifyPriorSnapshot,readPriorSnapshot,preparePrivateMetadata,verifyVersionMetadata,supplyVersionInputs,readProductionIdentityForClose,command,title,approvalAt,approvalBody};
