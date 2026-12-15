'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {pdfPlan,moduleName,pdfConfig}=require('../scripts/app-native-production-normal-package.cjs');
const {priorSecrets}=require('../scripts/app-native-production-normal-deployment.cjs');
const {targetHash,versionHash}=require('../scripts/app-native-production-version-reset.cjs');
const {inventoryState}=require('../scripts/app-native-production-closure-diagnostic.cjs');
const {deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
const {makePlan}=require('../scripts/app-native-production-last-access-schema.cjs');
const {authorization,mutationRate,serviceBudget,confirmBracket,recoveryNotBefore}=require('../scripts/app-native-production-normal-execution.cjs');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
Object.assign(input,{loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'}});
const {accountId:account,databaseId,revision}=input,workerId='d'.repeat(32),target={accountId:account,workerId,databaseId};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex'),id=n=>String(n).repeat(8)+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const assets=Object.fromEntries(Array.from({length:100},(_,i)=>['receipt-pdf-6.5.438/web/cmaps/fixture-'+i+'.bcmap',{type:'application/octet-stream',base64:Buffer.from('fixture-'+i).toString('base64')}]));
const source='export default {fetch:()=>new Response(null,{status:503})}';
const pack={main:moduleName,modules:{[moduleName]:source},bytes:Buffer.byteLength(source),digest:hash(source),pdf:pdfPlan(assets),releaseAllowed:false,deploymentAllowed:false};
const subject='U'+'a'.repeat(32),plan=makePlan(subject),now=Date.parse('2026-12-05T18:45:00Z'),date=new Date(now).toISOString(),day=date.slice(0,10);
function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const q of plan.original.batch)db.prepare(q.sql).all(...q.params);
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空',subject,'カクウ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-OP','2026-12-05T10:00:00Z');
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('ADMIN-OP','setup.admin','M-TEST','2026-12-05T10:00:00Z','app','{}');
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-TEST')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('OPEN-OP','setup.opening','M-TEST','2026-12-05T10:01:00Z','OPEN-TEST','{}');
 for(const q of plan.batches[1])db.prepare(q.sql).all(...q.params);
 return db;
}

const page=result=>({success:true,errors:[],result,result_info:{page:1,count:result.length,total_count:result.length,total_pages:1}}),envelope=result=>({success:true,errors:[],result});
const inv=ns=>page(ns.map(number=>({id:id(number),number,urls:[]}))),dp=(n,at)=>({id:id(n+3),strategy:'percentage',versions:[{version_id:id(n),percentage:100}],created_on:at});
const old=[dp(4,'2026-12-05T11:34:33Z'),dp(3,'2026-12-05T10:57:59Z')],next=[dp(5,date),...old],beforeV=inv([4,3,2]),beforeD=envelope({deployments:old});
const summary={state:'nonempty',count:5,known:priorSecrets.map(name=>({name,type:'secret_text'})),unknownCount:0};
const closed={state:'read-only-observation-needs-review',targetHash,activeVersion:4,versions:3,deployments:2,retainedContentVerified:true,initialContentVerified:true,closedCodeMatches:true,compatibilityMatches:true,bindingNamesMatch:true,publicEnabled:false,previewEnabled:false,rowsRead:0,rowsWritten:0,deploymentAllowed:false,publicationAllowed:false,versionBindings:summary,settingBindings:summary,secretBindings:summary};
const root='https://api.cloudflare.com/client/v4/accounts/'+account+'/',wp='workers/workers/'+workerId,sp='workers/scripts/'+spec.worker;
const headers={ratelimit:'"default";r=1100;t=60','ratelimit-policy':'"default";q=1200;w=300'};
const response=(b,status=200,h=headers)=>new Response(JSON.stringify(b),{status,headers:h});
const env={GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:'t'.repeat(32),ZS_APP_PROD_ZONE_READ_TOKEN:'z'.repeat(32),ZS_APP_PROD_ANALYTICS_TOKEN:'a'.repeat(32),ZS_APP_PROD_KEY_SEED:'s'.repeat(64),ZS_APP_PROD_GAS_CLASPRC_JSON:'{"fixture":true}',ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET:'l'.repeat(32),ZS_APP_PROD_OWNER_LINE_USER_ID:subject,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'g'.repeat(32)};
const authorize=async()=>true;authorize.assertLocal=()=>true;
// Test-only module injection: target-pin, metadata, and compiler separately
// verified elsewhere. Actual transport, quota, schema, assets, PUT and
// post-verification run unchanged, against a fictional provider.
const filename=require.resolve('../scripts/app-native-production-normal-execution.cjs'),mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));const real=mod.require.bind(mod);
const apacFixturePins=require('../scripts/app-native-production-release-surface.cjs').pins;
const publicSourceTarget={...target,databaseId:apacFixturePins.sourceDb};
const publicPriorRevision='c'.repeat(40),publicPriorCode='export default {fetch:()=>new Response("fixture prior")}';
const {initialReleaseModuleName,publicBindingPlan,initialReleaseConnectionPlan}=require('../scripts/app-native-production-normal-package.cjs');
const publicTargetInput={...input,databaseId:apacFixturePins.database};
const publicPack={...pack,main:initialReleaseModuleName,modules:{[initialReleaseModuleName]:source}};
const {entryReleaseModuleName}=require('../scripts/app-native-production-normal-package.cjs'),entryFixturePack={...pack,main:entryReleaseModuleName,modules:{[entryReleaseModuleName]:source}};
const publicPriorInput={...publicTargetInput,revision:publicPriorRevision};
const publicOldBindings=publicBindingPlan(publicPriorInput,{lastAccessSchemaVerified:true}).bindings.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b).concat(Object.entries(initialReleaseConnectionPlan(publicPriorInput,{messagingBotId:subject,linkedBotId:subject}).desiredPlain).map(([name,text])=>({name,type:'plain_text',text})),[...priorSecrets,'APP_NATIVE_RECEIPT_GAS_KEY','APP_NATIVE_MESSAGING_SECRET'].map(name=>({name,type:'secret_text'}))).sort((a,b)=>a.name.localeCompare(b.name));
const publicNewBindings=publicOldBindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:revision}:b);
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const bindingDigest=b=>hash(JSON.stringify(canon(b)));
const publicPriorId=id(9),publicNextId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaab',publicNewDeployment='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbba';
const publicHistory=Array.from({length:7},(_,i)=>({id:(100+i).toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',strategy:'percentage',versions:[{version_id:id(9-i),percentage:100}],created_on:new Date(now-(i+1)*1000).toISOString()}));
const publicPriorDigest=hash(publicPriorCode),publicPriorTag='zs-apac-title-'+hash(publicPriorDigest+'\n'+pack.pdf.digest+'\n'+bindingDigest(publicOldBindings)).slice(0,40);
mod.require=p=>{
 const r=real(p),o={method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN}};
 if(p==='./app-native-production-initialization-execution.cjs')return {...r,targetCommitment:t=>{if(t.databaseId===apacFixturePins.sourceDb){assert.deepEqual(t,publicSourceTarget);return targetHash}if(t.databaseId===apacFixturePins.database)return r.targetCommitment(t);assert.deepEqual(t,target);return targetHash}};
 if(p==='node:child_process')return {...r,execFileSync:(cmd,args,o)=>{
  // Only the credential-free compiler boundary is replaced; the complete
  // provider/authorization sequence is the actual production implementation.
  if(cmd==='git'){
   if(args[1].endsWith('/v14-match-accepted-source')){
    if(args[2]==='rev-parse'){assert.deepEqual(args.slice(2),['rev-parse','HEAD']);return revision}
    assert.deepEqual(args.slice(2),['status','--porcelain','--untracked-files=all']);return '';
   }
   assert.deepEqual(args.slice(2),['status','--porcelain','--untracked-files=all','--','d1-staging','scripts']);return '';
  }
  assert.equal(cmd,process.execPath);assert.equal(args[0],'-e');
  assert.ok(!Object.keys(o.env).some(k=>k.startsWith('ZS_APP_PROD_')||k==='GITHUB_TOKEN'));
  assert.deepEqual(JSON.parse(o.input).options.input,publicTargetInput);
  return JSON.stringify(args[1].includes('materializeOfflineEntryReleaseBundle')?entryFixturePack:publicPack);
 }};
 if(p==='./app-native-production-closure-diagnostic.cjs')return {...r,inventoryState:(v,d,c)=>inventoryState(v,d,c,versionHash(id(2)),versionHash(id(3)),deploymentCommitment(old[1].id)),inspectOnly:async({fetcher,onTarget})=>{
  for(let i=0;i<17;i++)await fetcher(root+'workers/workers?page=1&per_page=100',o);
  await fetcher(root+wp+'/versions?page=1&per_page=100',o);await fetcher(root+sp+'/deployments?page=1&per_page=100',o);onTarget({...target,activeVersionId:id(4)});return closed}};
 if(p==='./app-native-production-receipt-connect.cjs')return {...r,verifyNormalReceiptCompatibility:async({input,seed,report})=>{
  assert.equal(input.receiptDeploymentId,'fixture-production-gas-deployment');
  if(seed==='x'.repeat(64))throw Error('FIXTURE_RECEIPT_PROTOCOL_UNAVAILABLE');
  assert.equal(seed,env.ZS_APP_PROD_KEY_SEED);report('FIXTURE_RECEIPT_SIGNED_PROBE');return true;
 }};
 if(p==='./app-native-production-metadata.cjs')return {...r,supplyVersionInputs:async({env:metaEnv,fetcher,state})=>{
  for(const p of ['workers/workers?page=1&per_page=100','d1/database?page=1&per_page=100',wp])await fetcher(root+p,o);
  return {privateTarget:state==='public-apac-pair'?{...input,revision:metaEnv.GITHUB_SHA,databaseId:apacFixturePins.sourceDb}:metaEnv.GITHUB_SHA===revision?input:{...input,revision:metaEnv.GITHUB_SHA},expectedTarget:state==='public-apac-pair'?publicSourceTarget:target,receiptMetadataVerified:true,receiptHistoryVerified:true,receiptLiveProbePerformed:false,lineConsoleEvidenceVerified:true,lineAuthenticationVerified:false}}};
 if(p==='./app-native-production-normal-package.cjs')return {...r,materializeBundle:()=>({...pack,assets:187}),materializeInitialReleaseBundle:()=>({...pack,main:r.initialReleaseModuleName,modules:{[r.initialReleaseModuleName]:source},assets:187})};
 if(p==='./native-receipt-pdf-assets.cjs')return {...r,loadPdfAssets:()=>assets};
 return r;
};mod._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports.fixtureInitialReleaseRunner=options=>runOrdinaryUpdateCandidate(options,true);module.exports.fixtureInitialReleasePushAuthorization=createInitialReleasePushAuthorization;module.exports.fixturePublicProductionPushAuthorization=createPublicProductionPushAuthorization;module.exports.fixtureVerifyPublicPrechangeStopLog=verifyPublicPrechangeStopLog;module.exports.fixtureVerifyPublicRecovery53Log=verifyPublicRecovery53Log;module.exports.fixtureVerifyPublicPrechangeResume=verifyPublicPrechangeResume;module.exports.fixturePublicProductionPushClaim=a=>publicOrdinaryAuthorizations.get(a).claim();module.exports.fixtureInitialReleasePushClaim=a=>initialReleasePushAuthorizations.get(a).claim();module.exports.fixtureAuthorizedInitialReleasePushCandidate=runAuthorizedInitialReleasePushCandidate;module.exports.fixtureInitialReleaseRecoveryReader=createInitialReleaseRecoveryReader;module.exports.fixtureInitialReleaseReadbackAuthorization=initialReleaseReadbackAuthorization;module.exports.fixtureAuthorizedInitialReleaseReadback=runAuthorizedInitialReleaseReadback;module.exports.fixtureActivationSources=activationSources;module.exports.fixturePublicRecoveryAuthority=(a,p)=>{let used=false;publicOrdinaryAuthorizations.set(a,{claim:()=>{if(used)fail("ORDINARY_RUN_CONSUMED");used=true;return p}})};module.exports.fixtureEntryPublicClaim=a=>entryPublicAuthorizations.get(a).claim();module.exports.fixtureEntryPublicMutation=(a,phase,w)=>entryPublicAuthorizations.get(a).mutation(phase,w);module.exports.fixtureEntryPublicAuthority=(a,p,mutation)=>{let used=false;entryPublicAuthorizations.set(a,{claim:()=>{if(used)fail("ORDINARY_RUN_CONSUMED");used=true;return p},mutation})};module.exports.fixtureFriendshipAuthority=(a,p)=>{let used=false;initialFriendshipAuthorizations.set(a,{claim:()=>{if(used)fail("FRIENDSHIP_CONSUMED");used=true;return p}})};',filename);
assert.equal(require(filename).fixtureInitialReleaseRunner,undefined);
assert.equal(require(filename).fixtureInitialReleasePushAuthorization,undefined);
assert.equal(require(filename).fixtureAuthorizedInitialReleasePushCandidate,undefined);
async function simulate(mode){
 const db=fixture();let deployed=false,bindings=null,version=null,sql=0,bucketCount=0;const mutations=[],events=[];
 const w={id:workerId,name:spec.worker,deployed_on:'2026-12-05T11:34:33Z',subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false};
 try{
 const fetcher=async(url,o)=>{
  assert.equal(o.redirect,'manual');
  const p=url.slice(root.length);
  if(url==='https://api.cloudflare.com/client/v4/graphql'){
   const q=JSON.parse(o.body).query;
   return response({data:{viewer:{accounts:[q.includes('EntryQuota')?{d1AnalyticsAdaptiveGroups:mode==='no-data'?[]:[{dimensions:{date:day},sum:{rowsRead:2953,rowsWritten:37}}]}:{workersInvocationsAdaptive:[{sum:{requests:42}}]}]}}});
  }
  if(o.method==='GET'){
   if(url.includes('/zones?'))return response(page([]));
   assert.ok(url.startsWith(root));
   if(p==='workers/workers?page=1&per_page=100')return response(page([w]));
   if(p==='d1/database?page=1&per_page=100')return response(page([{name:spec.database,uuid:databaseId}]));
   if(p===wp)return response(envelope(w));
   if(p===sp+'/subdomain')return response(envelope(w.subdomain));
   if(p==='workers/domains?service='+encodeURIComponent(spec.worker))return response(envelope([]));
   if(p===sp+'/schedules')return response(envelope({schedules:[]}));
   if(p==='workers/scripts')return response(envelope([{id:spec.worker,routes:[]}]));
   if(p==='pages/projects?page=1&per_page=10')return response(page([]));
   if(p===wp+'/versions?page=1&per_page=100')return response(deployed?inv([5,4,3,2]):beforeV);
   if(p===sp+'/deployments?page=1&per_page=100')return response(deployed?envelope({deployments:next}):beforeD);
   if(p===wp+'/versions/'+id(5)+'?include=modules')return response(envelope(mode==='post-drift'?{...version,assets:{config:{...pdfConfig,run_worker_first:false}}}:version));
   if(p===sp+'/settings')return response(envelope({compatibility_date:'2026-11-24',bindings}));
   if(p===sp+'/secrets')return response(envelope(bindings.filter(b=>b.type==='secret_text')));
   throw Error('unexpected GET');
  }
  if(p==='d1/database/'+databaseId+'/query'){
   assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),{batch:plan.batches[2]});sql++;
   const result=plan.batches[2].map(q=>({success:true,results:db.prepare(q.sql).all(...q.params),meta:{rows_read:10,rows_written:0}}));
   if(mode==='schema-drift')result[0].results.pop();return response(envelope(result));
  }
  mutations.push([o.method,p]);
  if(p===sp+'/assets-upload-session'){
   const body=JSON.parse(o.body);assert.equal(Object.keys(body.manifest).length,100);
   const service={ratelimit:'"asset";r=3;t=30','ratelimit-policy':'"asset";q=5;w=60'};
   const hs=mode==='service-only'?service:mode==='multi-policy'?{ratelimit:headers.ratelimit+', '+service.ratelimit,'ratelimit-policy':headers['ratelimit-policy']+', '+service['ratelimit-policy']}:mode==='low-rate'?{...service,ratelimit:'"asset";r=2;t=30'}:mode==='global-low'?{ratelimit:'"default";r=69;t=30','ratelimit-policy':headers['ratelimit-policy']}:mode==='bucket-low'?service:mode==='partial-rate'?{ratelimit:service.ratelimit}:mode==='conflict-rate'?{ratelimit:'"default";r=100;t=30','ratelimit-policy':'"default";q=200;w=60'}:headers;
   const multi=['three-buckets','early-completion','last-incomplete','interim-unknown','interim-malformed'].includes(mode);
   const hashes=Object.values(body.manifest).slice(0,multi?3:1).map(x=>[x.hash]);
   return response(envelope({jwt:'fixture.session.token',buckets:hashes}),200,multi?{ratelimit:'"asset";r=179999;t=1','ratelimit-policy':'"asset";q=180000;w=300'}:hs);
  }
  if(p==='workers/assets/upload?base64=true'){
   assert.equal(o.headers.authorization,'Bearer fixture.session.token');assert.equal([...o.body.keys()].length,1);
   bucketCount++;
   if(['three-buckets','early-completion','last-incomplete','interim-unknown','interim-malformed'].includes(mode)){
    if(mode==='early-completion'&&bucketCount===1)return response(envelope({jwt:'fixture.complete.token'}),201,{});
    if(mode==='interim-unknown'&&bucketCount===2)throw Error('connection lost');
    if(mode==='interim-malformed'&&bucketCount===1)return response(envelope({unexpected:true}),202,{});
    if(bucketCount===1)return response(envelope(null),202,{});
    if(bucketCount===2)return response({success:true,errors:[]},202,{});
    if(mode==='last-incomplete')return response(envelope({}),202,{});
    return response(envelope({jwt:'fixture.complete.token'}),201,{});
   }
   if(mode==='asset-unknown')throw Error('connection lost');return response(envelope({jwt:'fixture.complete.token'}),201,mode==='bucket-low'?{ratelimit:'"asset";r=1;t=30','ratelimit-policy':'"asset";q=5;w=60'}:mode==='service-only'?{}:headers);
  }
  if(p===sp+'?bindings_inherit=strict'){
   assert.equal(o.method,'PUT');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);
   const metadata=JSON.parse(await o.body.get('metadata').text());assert.equal(metadata.assets.jwt,'fixture.complete.token');assert.equal(metadata.assets.config.run_worker_first,true);
   assert.equal(metadata.bindings.find(b=>b.name==='APP_NATIVE_LAST_ACCESS_ENABLED').text,'true');assert.equal(metadata.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'false');
   assert.equal(metadata.bindings.filter(b=>b.type==='inherit').length,5);
   bindings=metadata.bindings.map(b=>b.type==='inherit'||b.type==='secret_text'?{name:b.name,type:'secret_text'}:b);
   version={id:id(5),number:5,urls:[],created_on:date,main_module:pack.main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:metadata.annotations,modules:[{name:pack.main,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}],assets:{config:pdfConfig},bindings};
   if(mode==='put-unknown')throw Error('connection lost');deployed=true;return response(envelope({id:spec.worker,has_assets:true,cache_options:{enabled:false},startup_time_ms:40}));
  }
  throw Error('unexpected mutation');
 };
 const promise=mod.exports.run({env,authorize,proveMain:async()=>true,fetcher,clock:()=>now,report:(n,d)=>events.push([n,d])});
 if(['ok','service-only','multi-policy','three-buckets'].includes(mode)){
  const result=await promise;assert.equal(result.state,'normal-closed-deployment-verified');assert.equal(result.activeVersion,5);assert.equal(result.rowsWritten,0);assert.equal(result.publicEnabled,false);assert.equal(result.lastAccessSchemaVerified,true);assert.equal(sql,2);assert.ok(result.apiCalls<=60);assert.equal(mutations.length,mode==='three-buckets'?5:3);
 }else{
  await assert.rejects(()=>promise,mode==='no-data'?/NO_DATA/:mode==='schema-drift'?/CATALOG/:['asset-unknown','interim-unknown'].includes(mode)?/ASSET_RESULT_UNKNOWN_NO_RETRY/:['early-completion','interim-malformed'].includes(mode)?/ASSET_ACK/:mode==='last-incomplete'?/ASSET_COMPLETION/:mode==='put-unknown'?/UPLOAD_RESULT_UNKNOWN_NO_RETRY/:['low-rate','global-low','bucket-low'].includes(mode)?/REST_POLICY_RESERVE/:mode==='partial-rate'?/REST_POLICY_PARTIAL/:mode==='conflict-rate'?/REST_POLICY_GLOBAL_CONFLICT/:/VERSION_READBACK/);
  assert.equal(mutations.length,mode==='no-data'||mode==='schema-drift'?0:mode==='last-incomplete'?4:mode==='interim-unknown'?3:['asset-unknown','bucket-low','early-completion','interim-malformed'].includes(mode)?2:['low-rate','global-low','partial-rate','conflict-rate'].includes(mode)?1:3);
 }
 assert.doesNotMatch(JSON.stringify(events),/fixture\.session\.token|fixture\.complete\.token|U[a-f]{32}|M-TEST/);
 }finally{db.close()}
}
// GEN32: offline evidence only, no real review or permission granted.
async function productionPushFixture({runner=false,workerMissing=false,unifiedMissing=false,faultAfter=()=>false}={}){
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753,runNumber=70,runId=91000001,workflow='.github/workflows/app-native-production-normal-closed.yml',previousProductionRevision='e'.repeat(40),environmentId=12345;
 const who={id:ownerId,login:owner,type:'User'},repository={id:repositoryId,full_name:repo};
 const pins={revision,previousProductionRevision,workflowId,runNumber,targetHash,priorVersionHash:runner?versionHash(id(4)):'b'.repeat(64),priorDeploymentHash:runner?deploymentCommitment(old[0].id):'c'.repeat(64),priorRevision:runner?'c'.repeat(40):'d'.repeat(40)};
 const comment=(id,body,at)=>({id,body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:who,created_at:at,updated_at:at});
 const a=comment(91000002,{kind:'zs-prod-production-push-closed-approval-v1',...pins},new Date(now-180000).toISOString());
 const p=comment(91000003,{kind:'zs-prod-production-push-closed-permit-v1',approvalRecord:a.id,...pins,validUntil:new Date(now+600000).toISOString()},new Date(now-120000).toISOString());
 const job=(id,name,status,conclusion)=>({id,name,status,conclusion,run_id:runId,run_attempt:1,head_sha:revision});
 const name='app-native-business-production';
 const args={revision,previousProductionRevision,main:{name:'main',commit:{sha:revision}},production:{name:'production',protected:true,commit:{sha:revision}},protection:{allow_force_pushes:{enabled:false},allow_deletions:{enabled:false},enforce_admins:{enabled:true}},environment:{id:environmentId,name,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:who}]}]},branchRules:{total_count:2,branch_policies:[{name:'main',type:'branch'},{name:'production',type:'branch'}]},run:{id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'production',event:'push',path:workflow,status:'in_progress',conclusion:null,actor:who,triggering_actor:who,repository,head_repository:repository,created_at:new Date(now-60000).toISOString()},jobs:{total_count:3,jobs:[job(91000004,'offline','completed','success'),job(91000005,'deploy_production_candidate','in_progress',null),job(91000006,'deploy_closed','completed','skipped')]},reviews:[{state:'approved',user:who,environments:[{id:environmentId,name}]}],event:{repository,sender:who,ref:'refs/heads/production',before:previousProductionRevision,after:revision,created:false,deleted:false,forced:false},approval:a,permit:p,now};
 const verify=mod.exports.verifyProductionPushEvidence,result=verify(args);
 assert.equal(result.remoteAuthorized,false);assert.equal(result.deploymentAllowed,false);assert.equal(result.distinctHumanReviewerProven,false);
 const cases=[
 {main:{...args.main,commit:{sha:'f'.repeat(40)}}},{production:{...args.production,protected:false}},{protection:{...args.protection,enforce_admins:{enabled:false}}},{protection:{...args.protection,allow_force_pushes:{enabled:true}}},{event:{...args.event,created:true}},{event:{...args.event,forced:true}},{event:{...args.event,deleted:true}},{event:{...args.event,before:'f'.repeat(40)}},{event:{...args.event,ref:'refs/heads/main'}},{run:{...args.run,run_attempt:2}},{run:{...args.run,run_number:runNumber+1}},{run:{...args.run,head_branch:'main'}},{run:{...args.run,event:'workflow_dispatch'}},{run:{...args.run,actor:{id:999}}},{run:{...args.run,head_sha:'f'.repeat(40)}},{approval:{...a,updated_at:new Date(now).toISOString()}},{permit:{...p,body:JSON.stringify({...JSON.parse(p.body),kind:'zs-prod-ordinary-closed-permit-v1'})}},{permit:{...p,body:JSON.stringify({...JSON.parse(p.body),targetHash:'f'.repeat(64)})}},{permit:{...p,body:JSON.stringify({...JSON.parse(p.body),validUntil:new Date(now).toISOString()})}},{now:now+600000},{environment:{...args.environment,can_admins_bypass:true}},{environment:{...args.environment,protection_rules:[{type:'branch_policy'}]}},{environment:{...args.environment,protection_rules:[args.environment.protection_rules[0],{...args.environment.protection_rules[1],prevent_self_review:true}]}},{branchRules:{...args.branchRules,branch_policies:[{name:'*',type:'branch'},{name:'main',type:'branch'}]}},{reviews:[]},{reviews:[{...args.reviews[0],state:'rejected'}]},{reviews:[{...args.reviews[0],user:{...who,id:999}}]},{reviews:[{...args.reviews[0],environments:[{id:999,name}]}]},{reviews:args.reviews.concat(args.reviews)},{jobs:{...args.jobs,jobs:[{...args.jobs.jobs[0],conclusion:'failure'},args.jobs.jobs[1],args.jobs.jobs[2]]}},{jobs:{...args.jobs,jobs:[args.jobs.jobs[0],{...args.jobs.jobs[1],run_attempt:2},args.jobs.jobs[2]]}},{jobs:{...args.jobs,jobs:[args.jobs.jobs[0],{...args.jobs.jobs[1],name:'deploy_closed'},args.jobs.jobs[2]]}},{jobs:{...args.jobs,jobs:[args.jobs.jobs[0],args.jobs.jobs[1],{...args.jobs.jobs[2],conclusion:'success'}]}}
 ];
 for(const patch of cases)assert.throws(()=>verify({...args,...patch}),/PRODUCTION_PUSH_EVIDENCE/);
 console.log('GEN32 production push evidence fixture: 1 accepted, '+cases.length+' rejected; no live authorization');
 const effectiveRules=['deletion','non_fast_forward'].map(type=>({type,ruleset_id:222,ruleset_source_type:'Repository',ruleset_source:repo}));
 const native=verify({...args,protection:undefined,effectiveRules});
 assert.equal(native.nativeRulesObserved,true);assert.equal(native.branchProtectionDetailsVerified,false);assert.equal(native.bypassConfigurationVerified,false);assert.equal(native.remoteAuthorized,false);
 for(const rules of [[],effectiveRules.slice(0,1),effectiveRules.map(r=>({...r,ruleset_source:'other/repo'})),[{...effectiveRules[0],ruleset_id:333},effectiveRules[1]]])assert.throws(()=>verify({...args,protection:undefined,effectiveRules:rules}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verify({...args,effectiveRules}),/PRODUCTION_PUSH_EVIDENCE/);

 // #789: current seven-job public push, existing N/R enabled configuration
 // retained; never a runner capability, never an initial-release permit.
 const stageRunId=91001001,stageJobId=91001002,stagePath='.github/workflows/app-native-business-stage.yml',bundleDigest='1'.repeat(64),liveScriptDigest='2'.repeat(64);
 const accepted=comment(91001003,{kind:'zs-prod-proxy-stage-acceptance-v1',revision,stageRunId,stageJobId,bundleDigest,liveScriptDigest},new Date(now-240000).toISOString());
 const publicPins={...pins,priorPackageDigest:'3'.repeat(64),assetDigest:'4'.repeat(64),activeNumber:11,versionCount:10,deploymentCount:9,priorTagPrefix:'zs-public-update-',nrRefreshTransition:'retain',acceptanceRecord:accepted.id,stageRunId,stageJobId,bundleDigest,liveScriptDigest};
 const pa=comment(91001004,{kind:'zs-prod-public-push-nr-retain-approval-v1',...publicPins},a.created_at),pp=comment(91001005,{kind:'zs-prod-public-push-nr-retain-permit-v1',approvalRecord:pa.id,...publicPins,validUntil:JSON.parse(p.body).validUntil},p.created_at);
 const pj=[...args.jobs.jobs,...['prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'].map((n,i)=>job(91001010+i,n,'completed','skipped'))];
 const stageJob={id:stageJobId,run_id:stageRunId,head_sha:revision,run_attempt:1,name:'manual-new-business-stage-only',status:'completed',conclusion:'success',completed_at:new Date(now-360000).toISOString(),steps:['Verify current main before any remote action','Dedicated approved stage action'].map(name=>({name,status:'completed',conclusion:'success'}))};
 const stageLog={requestedJobId:stageJobId,content:['ZS_APP_STAGE_MODE: update-schedule','ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST: '+bundleDigest,'ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK: '+bundleDigest,'ZS_APP_STAGE_WORKER_UPLOAD_ACK','ZS_APP_STAGE_LIVE_SCRIPT_READY: '+liveScriptDigest,'ZS_APP_STAGE_WORKER_WITNESS_COMPLETE'].join('\n')};
 const publicArgs={...args,approval:pa,permit:pp,jobs:{total_count:7,jobs:pj},compareRequest:{base:previousProductionRevision,head:revision},compare:{status:'ahead',behind_by:0,ahead_by:2,base_commit:{sha:previousProductionRevision},merge_base_commit:{sha:previousProductionRevision}},stageWorkflow:{id:428600337,path:stagePath,state:'active'},stageRun:{id:stageRunId,workflow_id:428600337,head_sha:revision,head_branch:'main',event:'push',status:'completed',conclusion:'success',run_attempt:1,repository,head_repository:repository,path:stagePath,updated_at:new Date(now-300000).toISOString()},stageJob,stageLog,acceptance:accepted};
 const verifyPublic=mod.exports.verifyPublicProductionPushEvidence,publicResult=verifyPublic(publicArgs);
 assert.equal(publicResult.deploymentAllowed,false);assert.equal(publicResult.remoteAuthorized,false);assert.equal(publicResult.singleUseVerified,false);assert.equal(publicResult.quotaVerified,false);assert.equal(publicResult.distinctHumanReviewerProven,false);assert.equal(publicResult.nrRefreshTransition,'retain');
 assert.equal(verifyPublic({...publicArgs,protection:undefined,effectiveRules}).bypassConfigurationVerified,false);
 const publicCases=[
 {approval:a},{permit:p},{jobs:args.jobs},{jobs:{total_count:7,jobs:pj.map(j=>j.name==='prepare_line_menu'?{...j,conclusion:'success'}:j)}},{jobs:{total_count:7,jobs:pj.map(j=>j.name==='migrate_apac'?{...j,name:'prepare_line_menu'}:j)}},{reviews:[]},{environment:{...args.environment,can_admins_bypass:true}},{event:{...args.event,forced:true}},{run:{...args.run,run_attempt:2}},{compareRequest:{base:revision,head:revision}},{compare:{...publicArgs.compare,behind_by:1}},{stageWorkflow:{...publicArgs.stageWorkflow,id:123}},{stageRun:{...publicArgs.stageRun,head_sha:previousProductionRevision}},{stageRun:{...publicArgs.stageRun,event:'pull_request'}},{stageJob:{...stageJob,conclusion:'skipped'}},{stageLog:{...stageLog,requestedJobId:999}},{stageLog:{...stageLog,content:stageLog.content.replace('update-schedule','inspect-schedule-acceptance')}},{stageLog:{...stageLog,content:stageLog.content.replace('ZS_APP_STAGE_WORKER_WITNESS_COMPLETE','')}},{acceptance:{...accepted,updated_at:new Date(now).toISOString()}},{acceptance:{...accepted,body:JSON.stringify({...JSON.parse(accepted.body),bundleDigest:'5'.repeat(64)})}},{now:now+600000}
 ];
 for(const patch of publicCases)assert.throws(()=>verifyPublic({...publicArgs,...patch}),/PRODUCTION_PUSH_EVIDENCE/);
 for(const change of [{activeNumber:10,versionCount:9,deploymentCount:8},{nrRefreshTransition:'enable'},{priorTagPrefix:'zs-apac-title-'},{assetDigest:'x'},{versionCount:8},{stageRunId:999},{unknownQuotaApproved:true}]){
  assert.throws(()=>verifyPublic({...publicArgs,approval:{...pa,body:JSON.stringify({...JSON.parse(pa.body),...change})},permit:{...pp,body:JSON.stringify({...JSON.parse(pp.body),...change})}}),/PRODUCTION_PUSH_EVIDENCE/);
 }
 assert.throws(()=>verify(publicArgs),/PRODUCTION_PUSH_EVIDENCE/);
 console.log('#789 public production push evidence: 2 evidence-only accepted, '+(publicCases.length+8)+' rejected; no execution authority');
 // GEN38: distinct owner records for future initial-release closed updates;
 // this remains a non-authorizing candidate, not a new runtime mode.
 const initialApproval={...a,body:JSON.stringify({...JSON.parse(a.body),kind:'zs-prod-production-push-initial-release-closed-approval-v1'})};
 const initialPermit={...p,body:JSON.stringify({...JSON.parse(p.body),kind:'zs-prod-production-push-initial-release-closed-permit-v1'})};
 const policy={risk:'WORKER_ACCOUNT_DAILY_BOUND_UNPROVEN',d1MeasuredRequired:true,maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6};
 const missingApproval={...initialApproval,body:JSON.stringify({...JSON.parse(initialApproval.body),...policy,kind:'zs-prod-production-push-initial-release-worker-no-data-approval-v1'})};
 const missingPermit={...initialPermit,body:JSON.stringify({...JSON.parse(initialPermit.body),...policy,kind:'zs-prod-production-push-initial-release-worker-no-data-permit-v1'})};
 const verifyMissing=mod.exports.verifyProductionPushWorkerMissingEvidence;
 const missingArgs={...args,approval:missingApproval,permit:missingPermit};
 assert.equal(verifyMissing(missingArgs).initialReleaseWorkerMissingApproved,true);
 assert.equal(verifyMissing(missingArgs).deploymentAllowed,false);
 assert.throws(()=>verifyMissing({...missingArgs,approval:initialApproval}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyMissing({...missingArgs,permit:initialPermit}),/PRODUCTION_PUSH_EVIDENCE/);
 for(const patch of [{risk:'OTHER'},{d1MeasuredRequired:false},{maxWorkerPuts:2},{maxSqlCalls:4},{maxAssetBuckets:7},{maxReportedRowsReadPerCall:2049}])assert.throws(()=>verifyMissing({...missingArgs,permit:{...missingPermit,body:JSON.stringify({...JSON.parse(missingPermit.body),...patch})}}),/PRODUCTION_PUSH_EVIDENCE/);
 const unifiedPolicy={risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6};
 const unifiedApproval={...initialApproval,body:JSON.stringify({...JSON.parse(initialApproval.body),...unifiedPolicy,kind:'zs-prod-production-push-initial-release-unknown-quota-approval-v1'})};
 const unifiedPermit={...initialPermit,body:JSON.stringify({...JSON.parse(initialPermit.body),...unifiedPolicy,kind:'zs-prod-production-push-initial-release-unknown-quota-permit-v1'})};
 const verifyUnified=mod.exports.verifyProductionPushUnknownEvidence,unifiedArgs={...args,approval:unifiedApproval,permit:unifiedPermit};
 assert.equal(verifyUnified(unifiedArgs).initialReleaseUnknownQuotaApproved,true);
 assert.equal(verifyUnified(unifiedArgs).deploymentAllowed,false);
 for(const approval of [a,initialApproval,missingApproval])assert.throws(()=>verifyUnified({...unifiedArgs,approval}),/PRODUCTION_PUSH_EVIDENCE/);
 for(const patch of [{risk:'OTHER'},{maxWorkerPuts:2},{maxSqlCalls:4},{maxAssetBuckets:7},{maxReportedRowsReadPerCall:2049},{d1MeasuredRequired:false}])assert.throws(()=>verifyUnified({...unifiedArgs,permit:{...unifiedPermit,body:JSON.stringify({...JSON.parse(unifiedPermit.body),...patch})}}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyUnified({...unifiedArgs,run:{...args.run,run_number:12}}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyMissing(unifiedArgs),/PRODUCTION_PUSH_EVIDENCE/);
 const verifyInitial=mod.exports.verifyProductionPushInitialReleaseEvidence;
 assert.throws(()=>verifyInitial(unifiedArgs),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyInitial(missingArgs),/PRODUCTION_PUSH_EVIDENCE/);
 const initialArgs={...args,approval:initialApproval,permit:initialPermit};
 const initialResult=verifyInitial(initialArgs);
 assert.equal(initialResult.remoteAuthorized,false);assert.equal(initialResult.deploymentAllowed,false);assert.equal(initialResult.publicationAllowed,false);
 assert.equal(initialResult.priorRevision,pins.priorRevision);
 assert.throws(()=>verify(initialArgs),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyInitial(args),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyInitial({...initialArgs,approval:a}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyInitial({...initialArgs,permit:p}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyInitial({...initialArgs,permit:{...initialPermit,body:JSON.stringify({...JSON.parse(initialPermit.body),unknownQuotaApproved:true})}}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.throws(()=>verifyInitial({...initialArgs,now:now+600000}),/PRODUCTION_PUSH_EVIDENCE/);
 assert.equal(verifyInitial({...initialArgs,protection:undefined,effectiveRules}).bypassConfigurationVerified,false);
 const authEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/production',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_production_candidate',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/production',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber)};
 const since=encodeURIComponent(new Date(Date.parse(args.run.created_at)-3600000).toISOString());
 const paths=['/actions/runs/'+runId,'/issues/517/comments?since='+since+'&per_page=100','/issues/comments/'+a.id,'/branches/main','/branches/production','/rules/branches/production?per_page=100&page=1','/environments/app-native-business-production','/environments/app-native-business-production/deployment-branch-policies?per_page=100','/actions/runs/'+runId+'/approvals','/actions/runs/'+runId+'/attempts/1/jobs?per_page=100'];
 const values=[args.run,[{body:'unrelated'},a,p],a,args.main,args.production,effectiveRules,args.environment,args.branchRules,args.reviews,args.jobs];
 if(runner){
  const selectedApproval=unifiedMissing?unifiedApproval:workerMissing?missingApproval:initialApproval,selectedPermit=unifiedMissing?unifiedPermit:workerMissing?missingPermit:initialPermit;
  const proofValues=[args.run,[{body:'unrelated'},selectedApproval,selectedPermit],selectedApproval,...values.slice(3)];
  let githubCalls=0;
  const githubFetcher=async(url,o)=>{
   const n=paths.findIndex(x=>url==='https://api.github.com/repos/'+repo+x);githubCalls++;
   assert.ok(n>=0);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.body,undefined);
   if(n===1&&faultAfter())return new Response('{}',{status:403});
   return new Response(JSON.stringify(proofValues[n]));
  };
  const proveMain=async rev=>rev===revision;
  const auth=await mod.exports.fixtureInitialReleasePushAuthorization({env:authEnv,event:args.event,proveMain,fetcher:githubFetcher,clock:()=>now});
  return {auth,authEnv,githubFetcher,proveMain,pins,getGithubCalls:()=>githubCalls,runId,approvalId:initialApproval.id,permitId:initialPermit.id};
 }
 for(const mode of ['ok','bad-context','old-run','ambiguous','full-page','wrong-approval','unprotected','missing-rules','missing-bypass','no-review','403','429','retry-after','rate-zero','transport','redirect','json']){
  const calls=[],diagnostics=[],read=async(url,o)=>{
   const n=calls.length;calls.push(url);
   assert.equal(url,'https://api.github.com/repos/'+repo+paths[n]);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+authEnv.GITHUB_TOKEN);assert.equal(o.body,undefined);
   let value=values[n];
   if(n===0&&mode==='old-run')value={...value,created_at:new Date(now-3600000).toISOString()};
   if(n===1&&mode==='ambiguous')value=[a,p,{...p,id:p.id+1}];
   if(n===1&&mode==='full-page')value=Array(100).fill(p);
   if(n===2&&mode==='wrong-approval')value={...a,id:a.id+1};
   if(n===4&&mode==='unprotected')value={...args.production,protected:false};
   if(n===5&&mode==='missing-rules')value=effectiveRules.slice(0,1);
   if(n===6&&mode==='missing-bypass')value={...args.environment,can_admins_bypass:undefined};
   if(n===8&&mode==='no-review')value=[];
   if(n===2&&mode==='403')return new Response('not allowed',{status:403});
   if(n===2&&mode==='429')return new Response('limit',{status:429,headers:{'retry-after':'30'}});
   if(n===2&&mode==='retry-after')return new Response(JSON.stringify(value),{headers:{'retry-after':'30'}});
   if(n===2&&mode==='rate-zero')return new Response(JSON.stringify(value),{headers:{'x-ratelimit-remaining':'0'}});
   if(n===2&&mode==='transport')throw Error('untrusted network error');
   if(n===2&&mode==='redirect')return {ok:true,redirected:true,status:200};
   if(n===2&&mode==='json')return new Response('not json');
   return new Response(JSON.stringify(value));
  };
  const invoke=()=>mod.exports.observeProductionPushEvidence({env:mode==='bad-context'?{...authEnv,GITHUB_RUN_ATTEMPT:'2'}:authEnv,event:args.event,fetcher:read,clock:()=>now,report:(name,data)=>diagnostics.push([name,data])});
  if(mode==='ok'){const result=await invoke();assert.equal(result.nativeRulesObserved,true);assert.equal(result.bypassConfigurationVerified,false);assert.equal(result.remoteAuthorized,false);assert.equal(result.permitId,p.id);assert.equal(calls.length,10)}
  else{await assert.rejects(invoke,/PRODUCTION_NORMAL_EXECUTION_NO_GO_/);assert.equal(calls.length,mode==='bad-context'?0:mode==='old-run'?1:['ambiguous','full-page'].includes(mode)?2:mode==='unprotected'?5:['missing-rules','missing-bypass','no-review'].includes(mode)?10:3,mode)}
  if(['403','429','retry-after','rate-zero'].includes(mode)){const detail=diagnostics[0]?.[1];assert.equal(detail?.kind,['403','429'].includes(mode)?'HTTP':'LIMIT');assert.equal(detail?.status,['403','429'].includes(mode)?Number(mode):200);assert.equal(detail?.retryAfterPresent,['429','retry-after'].includes(mode))}
  assert.doesNotMatch(JSON.stringify(diagnostics),/fixture\.session\.token|untrusted network error/);
 }
 console.log('GEN34 production read-only evidence: 1 observed, 16 refused; setup bypass unverified, no authorization');
 // The exact same bounded GET reader is reused, with no mixed-purpose
 // selection and no fallback from a rejected initial-release record.
 for(const mode of ['initial-ok','initial-old','initial-mixed','observer-initial','initial-duplicate','initial-mismatched-approval']){
  const calls=[];
  const selected=mode==='initial-old'?[a,p]:mode==='initial-mixed'?[a,p,initialApproval,{...initialPermit,id:p.id+10}]:mode==='initial-duplicate'?[initialApproval,initialPermit,{...initialPermit,id:p.id+10}]:[initialApproval,initialPermit];
  const read=async(url,o)=>{
   const n=calls.length;calls.push(url);assert.equal(url,'https://api.github.com/repos/'+repo+paths[n]);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.body,undefined);
   const value=n===1?selected:n===2?(mode==='initial-mismatched-approval'?a:initialApproval):values[n];
   return new Response(JSON.stringify(value));
  };
  const invoke=()=> (mode==='observer-initial'?mod.exports.observeProductionPushEvidence:mod.exports.inspectProductionPushInitialReleaseEvidence)({env:authEnv,event:args.event,fetcher:read,clock:()=>now});
  if(mode==='initial-ok'){
   const observed=await invoke();assert.equal(observed.remoteAuthorized,false);assert.equal(observed.deploymentAllowed,false);assert.equal(observed.publicationAllowed,false);assert.equal(calls.length,10);
  }else{
   await assert.rejects(invoke,/PRODUCTION_NORMAL_EXECUTION_NO_GO_/);
   assert.equal(calls.length,mode==='initial-mismatched-approval'?10:2,mode);
  }
 }
 console.log('GEN38 initial-release evidence: distinct exact records, no mixed selection, bounded read-only requests');
 // The selector is read-only and emits a fixed route only after the complete
 // proof. The execution authorization remains separate and must revalidate.
 for(const mode of ['observe','initial-release','worker-missing','unified-missing','mixed','mixed-worker-missing','mixed-unified','missing','wrong-approval']){
  const calls=[];
  const rows=mode==='observe'?[a,p]:mode==='initial-release'||mode==='wrong-approval'?[initialApproval,initialPermit]:mode==='mixed'?[a,p,initialApproval,{...initialPermit,id:p.id+10}]:mode==='worker-missing'?[missingApproval,missingPermit]:mode==='mixed-worker-missing'?[initialApproval,initialPermit,{...missingPermit,id:p.id+10}]:mode==='unified-missing'?[unifiedApproval,unifiedPermit]:mode==='mixed-unified'?[missingApproval,missingPermit,{...unifiedPermit,id:p.id+11}]:[];
  const read=async(url,o)=>{
   const i=calls.length;calls.push(url);assert.equal(url,'https://api.github.com/repos/'+repo+paths[i]);assert.equal(o.method,'GET');assert.equal(o.body,undefined);
   return new Response(JSON.stringify(i===1?rows:i===2?(mode==='observe'||mode==='wrong-approval'?a:mode==='unified-missing'?unifiedApproval:mode==='worker-missing'?missingApproval:initialApproval):values[i]));
  };
  const select=()=>mod.exports.selectProductionPushMode({env:authEnv,event:args.event,fetcher:read,clock:()=>now});
  if(['observe','initial-release','worker-missing','unified-missing'].includes(mode)){
   const result=await select();assert.equal(result.mode,mode.endsWith('-missing')?'initial-release':mode);if(mode==='worker-missing')assert.equal(result.evidence.initialReleaseWorkerMissingApproved,true);if(mode==='unified-missing')assert.equal(result.evidence.initialReleaseUnknownQuotaApproved,true);assert.equal(result.evidence.remoteAuthorized,false);assert.equal(result.evidence.deploymentAllowed,false);assert.equal(calls.length,10);
  }else{await assert.rejects(select,/PRODUCTION_PUSH_EVIDENCE/);assert.equal(calls.length,mode==='wrong-approval'?10:2)}
 }
 console.log('GEN38 production push route selection: exact exclusive proof, no credentials or remote authority PASS');
 // #789: connect the existing protected production job to the existing
 // public runner, with real-shaped GitHub REST data and a signed log redirect.
 const publicExtraPaths=['/compare/'+previousProductionRevision+'...'+revision,'/actions/workflows/428600337','/actions/runs/'+stageRunId,'/actions/runs/'+stageRunId+'/attempts/1/jobs?per_page=100','/issues/comments/'+accepted.id,'/actions/jobs/'+stageJobId+'/logs'];
 const download='https://results-receiver.actions.githubusercontent.com/fixture?opaque=1';
 function publicRead(mode='ok'){
  const calls=[],valuesByPath=new Map(paths.map((p,i)=>[i===2?'/issues/comments/'+pa.id:p,i===1?[pa,pp]:i===2?pa:i===9?publicArgs.jobs:values[i]]));
  valuesByPath.set(publicExtraPaths[0],publicArgs.compare);valuesByPath.set(publicExtraPaths[1],publicArgs.stageWorkflow);valuesByPath.set(publicExtraPaths[2],publicArgs.stageRun);valuesByPath.set(publicExtraPaths[3],{total_count:1,jobs:[stageJob]});valuesByPath.set(publicExtraPaths[4],accepted);
  const fetcher=async(url,o)=>{
   calls.push(url);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.body,undefined);
   if(url===download){assert.equal(o.headers?.authorization,undefined);return new Response(mode==='bad-log'?'wrong log':stageLog.content)}
   assert.ok(url.startsWith('https://api.github.com/repos/'+repo));assert.equal(o.headers.authorization,'Bearer '+authEnv.GITHUB_TOKEN);
   const p=url.slice(('https://api.github.com/repos/'+repo).length);
   if(p===publicExtraPaths[5])return new Response(null,{status:302,headers:{location:mode==='bad-host'?'https://example.invalid/log':download}});
   assert.ok(valuesByPath.has(p),p);
   if(mode==='mixed'&&p===paths[1])return new Response(JSON.stringify([pa,pp,a,{...initialPermit,id:pp.id+100}]));
   if(mode==='bad-stage'&&p===publicExtraPaths[2])return new Response(JSON.stringify({...publicArgs.stageRun,head_sha:previousProductionRevision}));
   if(mode==='no-review'&&p===paths[8])return new Response('[]');
   if(mode==='revoked'&&p===publicExtraPaths[4])return new Response('{}',{status:404});
   if(mode==='rate'&&p===publicExtraPaths[4])return new Response('{}',{status:429});
   return new Response(JSON.stringify(valuesByPath.get(p)));
  };
  return {calls,fetcher,valuesByPath};
 }
 for(const mode of ['ok','mixed','bad-host','bad-log','bad-stage','no-review','revoked','rate']){
  const f=publicRead(mode),select=()=>mod.exports.selectProductionPushMode({env:authEnv,event:args.event,fetcher:f.fetcher,clock:()=>now});
  if(mode==='ok'){const result=await select();assert.equal(result.mode,'public-ordinary');assert.equal(result.evidence.remoteAuthorized,false);assert.equal(result.evidence.deploymentAllowed,false);assert.equal(result.evidence.environmentReviewObserved,true);assert.equal(f.calls.length,17)}
  else{await assert.rejects(select,/PRODUCTION_NORMAL_EXECUTION_NO_GO_/);assert.ok(!f.calls.some(x=>x==='https://example.invalid/log'))}
 }
 {
  let time=now;
  const f=publicRead(),auth=await mod.exports.fixturePublicProductionPushAuthorization({env:authEnv,event:args.event,proveMain:async r=>r===revision,fetcher:f.fetcher,clock:()=>time});
  assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);
  assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);
  const claim=mod.exports.fixturePublicProductionPushClaim(auth);assert.equal(claim.permitId,pp.id);assert.equal(claim.nrRefreshTransition,'retain');assert.equal(claim.activeNumber,11);
  assert.throws(()=>mod.exports.fixturePublicProductionPushClaim(auth),/CONSUMED/);
  time+=15001;assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);
  assert.equal(await auth(),true);assert.equal(f.calls.filter(x=>x===download).length,1);
  f.valuesByPath.set(publicExtraPaths[4],{...accepted,updated_at:new Date(now).toISOString()});
  await assert.rejects(auth,/PRODUCTION_PUSH_EVIDENCE/);const stopped=f.calls.length;await assert.rejects(auth,/TERMINAL/);assert.equal(f.calls.length,stopped);
 }
 {
  const f=publicRead(),auth=await mod.exports.fixturePublicProductionPushAuthorization({env:authEnv,event:args.event,proveMain:async r=>r===revision,fetcher:f.fetcher,clock:()=>now});
  // Prove the real existing public runner consumes the new authorization,
  // then stops at its configuration guard before any provider I/O.
  await assert.rejects(()=>mod.exports.runAuthorizedPublicOrdinaryCandidate({env:{...authEnv,ZS_APP_PROD_ACCOUNT_ID:'invalid'},authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('provider must not be called')},clock:()=>now}),/PUBLIC_CONFIG/);
  assert.throws(()=>mod.exports.fixturePublicProductionPushClaim(auth),/CONSUMED/);
 }
 console.log('#789 existing public runner binding: strict route/redirect/one-shot revalidation and configuration fail closed PASS');
 // Candidate fence is private; all calls below are fictional GitHub reads.
 // Reauthorization must observe a fresh identical full proof, never a
 // caller-supplied assertion or a reused observation permit.
 for(const mode of ['ok','expired','drift','revoked','checkout','rate','old-kind']){
  let time=now,round=0,calls=0,checkout=true,mainProofs=0;
  const read=async(url,o)=>{
   const n=calls++%10;assert.equal(url,'https://api.github.com/repos/'+repo+paths[n]);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.body,undefined);
   let value=n===1?(mode==='old-kind'?[a,p]:[initialApproval,initialPermit]):n===2?initialApproval:values[n];
   if(round&&n===1&&mode==='drift'){const changed={...initialPermit,body:JSON.stringify({...JSON.parse(initialPermit.body),validUntil:new Date(now+650000).toISOString()})};value=[initialApproval,changed]}
   if(round&&n===2&&mode==='revoked')return new Response('{}',{status:404});
   if(round&&n===2&&mode==='rate')return new Response('{}',{status:429});
   return new Response(JSON.stringify(value));
  };
  const auth=await mod.exports.fixtureInitialReleasePushAuthorization({env:authEnv,event:args.event,proveMain:async rev=>{mainProofs++;return checkout&&rev===revision},fetcher:read,clock:()=>time});
  assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);
  if(mode==='old-kind'){await assert.rejects(auth,/PRODUCTION_PUSH_EVIDENCE/);assert.equal(calls,2);continue}
  assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);assert.equal(calls,10);assert.equal(mainProofs,2);
  const claimed=mod.exports.fixtureInitialReleasePushClaim(auth);assert.equal(claimed.permitId,initialPermit.id);assert.equal(claimed.remoteAuthorized,false);
  assert.throws(()=>mod.exports.fixtureInitialReleasePushClaim(auth),/CONSUMED/);
  round=1;
  if(mode==='expired'){time=now+600000;assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/)}
  if(mode==='checkout')checkout=false;
  if(mode==='ok'){time=now+15001;assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);assert.equal(await auth(),true);assert.equal(calls,20);assert.equal(mainProofs,3);assert.throws(()=>mod.exports.fixtureInitialReleasePushClaim(auth),/CONSUMED/)}
  else{await assert.rejects(auth,/PRODUCTION_NORMAL_EXECUTION_NO_GO_/);const stop=calls;await assert.rejects(auth,/TERMINAL/);assert.equal(calls,stop);assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/)}
 }
 // Legacy authorization or an arbitrary caller cannot enter the private
 // initial-release wrapper, even with a fictional transport.
 await assert.rejects(()=>mod.exports.fixtureAuthorizedInitialReleasePushCandidate({env:authEnv,authorize,proveMain:async()=>true,fetcher:async()=>{throw Error('must not call transport')},githubFetcher:async()=>{throw Error('must not call GitHub')}}),/ORDINARY_RUNNER_NOT_ACTIVE/);
 console.log('GEN38 private single-use authorization: immutable proof, drift/expiry/revocation/checkout/rate/old-kind stops, no CLI activation');
}
// GEN17: actual read adapter against fictional provider. No live I/O.
// GEN19: exact immutable per-run approval, real GitHub response shape.
async function ordinaryAuthFixture(mode,{faultAfter=()=>false,report=()=>{}}={}){
 const recovering=mode.startsWith('public-nr-recover'),resuming=mode.startsWith('public-nr-retain-resume'),headroom=mode.startsWith('public-v12-headroom'),authNow=headroom?(mode==='public-v12-headroom-expired'?Date.parse('2026-12-11T00:01:00Z'):mode==='public-v12-headroom-cross-reset'?Date.parse('2026-12-10T23:55:00Z'):Date.parse('2026-12-10T17:00:00Z')):recovering?Date.parse('2026-12-10T01:00:00Z'):now;
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753,runNumber=headroom?(mode==='public-v12-headroom-other-run'?53:52):recovering?48:50,runId=90000101,permitId=90000102,approvalId=90000103,workflow='.github/workflows/app-native-production-normal-closed.yml';
 const authEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId),ordinary_closed_update:'true'},ref:'main'};
 const scope={revision,workflowId,runNumber,targetHash,priorVersionHash:versionHash(id(4)),priorDeploymentHash:deploymentCommitment(old[0].id),priorRevision:'c'.repeat(40)};
 const permit={kind:'zs-prod-ordinary-closed-permit-v1',approvalRecord:approvalId,...scope,validUntil:new Date(authNow+600000).toISOString()};
 const approval={kind:'zs-prod-ordinary-closed-approval-v1',...scope};
 const publicMode=mode.startsWith('public-');
 if(publicMode){
  event.inputs.ordinary_closed_update='false';event.inputs.ordinary_public_update='true';
  Object.assign(scope,{priorPackageDigest:publicPriorDigest,assetDigest:pack.pdf.digest,activeNumber:9,versionCount:8,deploymentCount:7,priorTagPrefix:'zs-apac-title-',previousProductionRevision:'b'.repeat(40),priorVersionHash:versionHash(publicPriorId),priorDeploymentHash:deploymentCommitment(publicHistory[0].id),priorRevision:publicPriorRevision});
  Object.assign(permit,scope,{kind:'zs-prod-ordinary-public-permit-v1'});Object.assign(approval,scope,{kind:'zs-prod-ordinary-public-approval-v1'});
  if(mode.startsWith('public-entry-retain')){
   Object.assign(scope,{priorTagPrefix:'zs-entry-offline-',activeNumber:14,versionCount:13,deploymentCount:12,previousProductionRevision:publicPriorRevision});
   if(mode==='public-entry-retain-old-number')Object.assign(scope,{activeNumber:13,versionCount:12,deploymentCount:11});
   if(mode==='public-entry-retain-ref')scope.previousProductionRevision='b'.repeat(40);
   if(mode==='public-entry-retain-tag')scope.priorTagPrefix='zs-public-update-';
   Object.assign(permit,scope,{kind:'zs-prod-ordinary-public-entry-retain-permit-v1'});Object.assign(approval,scope,{kind:'zs-prod-ordinary-public-entry-retain-approval-v1'});
   if(mode==='public-entry-retain-mixed')event.inputs.entry_recovery='true';
  }
  if(mode.startsWith('public-nr-')){
   Object.assign(scope,{priorRevision:'5627e0d04feb34682aa33b8eb2461ade51864228',priorVersionHash:'212028c57d2fdc22eeb762748fae05f1811d34435507eae8bbc48f330e15a6cc',priorDeploymentHash:'6b7bbcf74afc292493bd8cdef9c57d075555cfd49d5f93ea24ef08ea91a94017',priorPackageDigest:'2c53c5f9695e460201e2804dd98e24d2c8d4f0bf0277729672de6d606db89259',assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',activeNumber:10,versionCount:9,deploymentCount:8,priorTagPrefix:'zs-public-update-',previousProductionRevision:'bedbc67e635d4c30c442a9744777e0e9e0295eaa'});
   const retaining=mode.startsWith('public-nr-retain');
   if(retaining&&mode!=='public-nr-retain-early')Object.assign(scope,{activeNumber:11,versionCount:10,deploymentCount:9,priorRevision:'d'.repeat(40)});
   if(mode==='public-nr-prior-drift')scope.priorVersionHash='f'.repeat(64);
   const prefix='zs-prod-ordinary-public-nr-'+(recovering?'recover47':retaining?'retain':'enable');
   Object.assign(permit,scope,{kind:prefix+'-permit-v1'});Object.assign(approval,scope,{kind:mode==='public-nr-ordinary-approval'?'zs-prod-ordinary-public-approval-v1':prefix+'-approval-v1'});
   if(mode==='public-nr-unknown-kind')permit.kind='zs-prod-ordinary-public-nr-other-permit-v1';
   if(mode==='public-nr-extra-field')permit.nrRefreshTransition='enable';
   if(resuming){
    Object.assign(scope,{previousProductionRevision:revision,sourceRunId:90000201,sourceJobId:90000202,sourcePermitId:90000203});
    Object.assign(permit,scope,{kind:'zs-prod-ordinary-public-nr-retain-resume-permit-v1'});
    Object.assign(approval,scope,{kind:'zs-prod-ordinary-public-nr-retain-resume-approval-v1'});
   }
  }
 }
 if(headroom){
  Object.assign(scope,{"runNumber":52,"priorRevision":"899c77d86ec6e35aed7efa3fcc5a766a70399149","priorVersionHash":"91ef1fc26bd63fe60181a891d7d48dea2b80e2b0455b6b03e5c80f4978abb818","priorDeploymentHash":"2b463436115b7d400d8138269e86320aacc5fd7dca31e3f2c3dac4194c765b18","priorPackageDigest":"4ef467dbb075d151a95f5899cda6ff6656cddc8d48b01102718b0a4ab6377d1d","assetDigest":"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99","activeNumber":11,"versionCount":10,"deploymentCount":9,"priorTagPrefix":"zs-public-update-","previousProductionRevision":"162728c91edb653bbf58422a84f885671dac9bb5","headroomApproval":7593257854},{runNumber});
  if(mode==='public-v12-headroom-wrong-prior')scope.priorVersionHash='f'.repeat(64);
  if(mode==='public-v12-headroom-wrong-approval')scope.headroomApproval++;
  Object.assign(permit,scope,{kind:'zs-prod-ordinary-public-nr-retain-v12-headroom-permit-v1'});Object.assign(approval,scope,{kind:'zs-prod-ordinary-public-nr-retain-v12-headroom-approval-v1'});
 }
 const exception=mode.startsWith('runner-exception')||mode.startsWith('exception-');
 const risk={riskRecord:7470234276,evidenceRecord:7470076631,diagnosticRun:47736571341,risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6};
 if(exception){Object.assign(permit,{kind:'zs-prod-ordinary-closed-unknown-quota-permit-v1',...risk});Object.assign(approval,{kind:'zs-prod-ordinary-closed-unknown-quota-approval-v1',...risk})}
 const comment=(id,body,at)=>({id,body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:at,updated_at:at});
 let p=comment(permitId,permit,new Date(authNow-120000).toISOString()),a=comment(approvalId,approval,new Date(authNow-180000).toISOString()),r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:new Date(authNow-60000).toISOString()},time=authNow,main=true,calls=0;
 const setPermit=change=>p={...p,body:JSON.stringify({...permit,...change})};
 if(mode==='edited')p.updated_at=date;
 if(mode==='prior-drift')setPermit({priorVersionHash:'f'.repeat(64)});
 if(mode==='number')setPermit({runNumber:runNumber-1});
 if(mode==='wrong-target')setPermit({targetHash:'f'.repeat(64)});
 if(mode==='revision')setPermit({revision:'f'.repeat(40)});
 if(mode==='expiry')setPermit({validUntil:new Date(authNow).toISOString()});
 if(mode==='extra')setPermit({other:true});
 if(mode==='old-permit')setPermit({kind:'zs-prod-normal-closed-recovery-permit-v4'});
 if(mode==='public-old-permit')setPermit({kind:'zs-prod-ordinary-closed-permit-v1'});
 if(mode==='public-extra-mode')event.inputs.initial_release_surface='true';
 if(mode==='public-no-data')setPermit({kind:'zs-prod-ordinary-closed-unknown-quota-permit-v1'});
 if(mode==='public-count')setPermit({versionCount:9});
 if(mode==='public-replay')authEnv.GITHUB_RUN_ATTEMPT='2';
 if(mode==='approval-edited')a.updated_at=date;
 if(mode==='approval-missing')a=null;
 if(mode==='replay')authEnv.GITHUB_RUN_ATTEMPT='2';
 if(mode==='other-run')r.run_number++;
 if(mode==='public-run-status-waiting')r.status='waiting';
 if(mode==='public-run-status-missing')delete r.status;
 if(mode==='public-run-conclusion-empty')r.conclusion='';
 if(mode==='public-run-conclusion-missing')delete r.conclusion;
 if(mode==='public-run-head-repo')delete r.head_repository;
 if(mode==='public-run-untrusted-status')r.status='fixture-private-response';
 if(mode==='public-run-wrong-path')r.path='fixture-private-path';
 if(mode==='other-workflow')r.workflow_id++;
 if(mode==='other-actor')r.triggering_actor.id++;
 if(mode==='run-before-permit')r.created_at=new Date(authNow-240000).toISOString();
 if(mode==='wrong-repo')r.repository.full_name='another/repo';
 if(mode==='old-main')main=false;
 if(mode==='no-mode')delete event.inputs.ordinary_closed_update;
 const policy=comment(risk.riskRecord,'利用量の上界に関しては証明できない場合でもその旨をユーザーの報告することで、承認をもとに後続を実施可とする認識です。',new Date(authNow-240000).toISOString());
 const evidence={...comment(risk.evidenceRecord,'D1 NO_DATA 11:35:44.359 / Worker NO_DATA 11:35:44.704 JST SQL0・配備/公開0',new Date(authNow-300000).toISOString()),issue_url:'https://api.github.com/repos/'+repo+'/issues/981'};
 const diagnostic={...r,id:risk.diagnosticRun,workflow_id:443544390,run_number:6,head_sha:'9a9243bc1a4d5a6d98ac9112f9c05edb8fa70f88',status:'completed',conclusion:'success',updated_at:new Date(authNow-360000).toISOString()};
 if(mode==='exception-no-acceptance')a={...a,body:JSON.stringify({...approval,kind:'zs-prod-ordinary-closed-approval-v1'})};
 if(mode==='exception-edited-policy')policy.updated_at=date;
 if(mode==='exception-diagnostic-mismatch')diagnostic.conclusion='failure';
 if(mode==='exception-overbroad')setPermit({maxWorkerPuts:2});
 const recoveryRevision='899c77d86ec6e35aed7efa3fcc5a766a70399149';
 const recoverySource={...r,id:48438191997,run_number:47,head_sha:recoveryRevision,status:'completed',conclusion:mode==='public-nr-recover-source'?'success':'failure',updated_at:'2026-12-10T00:20:09Z'};
 const recoveryJobs=[[148782507129,'offline','success'],[148783682608,'deploy_closed','failure'],[148783685261,'migrate_apac','skipped'],[148783685961,'reserve_initial_developer','skipped'],[148783685993,'deploy_production_candidate','skipped'],[148783686075,'prepare_line_menu','skipped'],[148783686150,'publish_initial_surface','skipped']].map(([id,name,conclusion])=>({id,name,conclusion,status:'completed',run_id:48438191997,head_sha:recoveryRevision,run_attempt:1}));
 if(mode==='public-nr-recover-job')recoveryJobs[1].conclusion='success';
 const recoveryEvidence={...comment(7570500871,{},'2026-12-10T00:26:42Z'),body:mode==='public-nr-recover-evidence'?'wrong':[recoveryRevision,'91ef1fc26bd63fe60181a891d7d48dea2b80e2b0455b6b03e5c80f4978abb818','4ef467dbb075d151a95f5899cda6ff6656cddc8d48b01102718b0a4ab6377d1d',scope.assetDigest,'bytes7577172','approval7570265382/permit7570268580','PUBLIC_STOP_NO_RETRY phase CREATED_READBACK mutationAttempts1 retryAllowed=false','PUBLIC_DEPLOY_INTENT/ACKなし'].join(' ')};
 const recoveryPolicy={...comment(7570638126,{},'2026-12-10T00:33:30Z'),body:'アップロード済みVersion 11を再利用する復旧方針を承認します。'};
 const sourcePush=mode!=='public-nr-retain-resume-dispatch';
 const resumeSource={...r,id:90000201,run_number:runNumber-1,head_branch:sourcePush?'production':'main',event:sourcePush?'push':'workflow_dispatch',status:'completed',conclusion:'failure',created_at:new Date(authNow-900000).toISOString(),updated_at:new Date(authNow-600000).toISOString()};
 const {sourceRunId:ignoredRun,sourceJobId:ignoredJob,sourcePermitId:ignoredPermit,...oldScope}=scope;
 const oldKind=sourcePush?'zs-prod-public-push-nr-retain':'zs-prod-ordinary-public-nr-retain-resume';
 const oldFields={...oldScope,runNumber:runNumber-1,previousProductionRevision:sourcePush?'b'.repeat(40):revision,...(sourcePush?{nrRefreshTransition:'retain',acceptanceRecord:90000205,stageRunId:90000206,stageJobId:90000207,bundleDigest:'e'.repeat(64),liveScriptDigest:'d'.repeat(64)}:{sourceRunId:90000208,sourceJobId:90000209,sourcePermitId:90000210})};
 const oldApproval=comment(90000204,{kind:oldKind+'-approval-v1',...oldFields},new Date(authNow-1100000).toISOString()),oldPermit=comment(90000203,{kind:oldKind+'-permit-v1',approvalRecord:90000204,...oldFields,validUntil:new Date(authNow-400000).toISOString()},new Date(authNow-1000000).toISOString());
 const failedName=sourcePush?'deploy_production_candidate':'deploy_closed',failedStep=sourcePush?'Separately approved public ordinary update (revalidate before execution)':'One approved normal deployment with exact pre/post witnesses';
 const resumeJobs=['offline',failedName,...['deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'].filter(n=>n!==failedName)].map((name,i)=>({id:i===1?90000202:90000300+i,name,run_id:90000201,head_sha:revision,run_attempt:1,status:'completed',conclusion:i===0?'success':i===1?'failure':'skipped',steps:i===1?[{name:failedStep,status:'completed',conclusion:'failure'}]:[]}));
 const resumeLog=[...(sourcePush?['PRODUCTION_NORMAL_EXECUTION_PHASE PRODUCTION_PUSH_ROUTE_SELECTED {"mode":"public-ordinary"}']:[]),'PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_PACKAGE_VERIFIED {"revision":"'+revision+'"}',...(mode==='public-nr-retain-resume-mutated'?['PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_UPLOAD_INTENT {}']:[]),'PRODUCTION_INIT_PACKAGE_NO_GO_QUOTA','##[error]Process completed with exit code 1.'].join('\n');
 if(mode==='public-nr-retain-resume-old-success')resumeSource.conclusion='success';
 if(mode==='public-nr-retain-resume-old-attempt')resumeSource.run_attempt=2;
 if(mode==='public-nr-retain-resume-nonconsecutive')resumeSource.run_number--;
 if(mode==='public-nr-retain-resume-job-mismatch')resumeJobs[1].head_sha='f'.repeat(40);
 if(mode==='public-nr-retain-resume-old-permit-drift')oldPermit.body=JSON.stringify({...JSON.parse(oldPermit.body),priorVersionHash:'f'.repeat(64)});
 if(mode==='public-nr-retain-resume-revoked')oldApproval.updated_at=date;
 if(mode==='public-nr-retain-resume-wrong-ref')setPermit({previousProductionRevision:'b'.repeat(40)});
 const githubFetcher=async(url,o)=>{
  calls++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const path=url.split(repo)[1];
  if(resuming){
   if(path==='/actions/jobs/90000202/logs')return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/logs'}});
   if(url==='https://fixture.actions.githubusercontent.com/logs'){assert.equal(o.headers,undefined);return new Response(resumeLog)}
   const values={'/actions/runs/90000201':resumeSource,'/issues/comments/90000203':oldPermit,'/issues/comments/90000204':oldApproval,'/actions/runs/90000201/attempts/1/jobs?per_page=100':{total_count:resumeJobs.length,jobs:resumeJobs}};
   if(Object.hasOwn(values,path))return new Response(JSON.stringify(values[path]));
  }
  if(path==='/issues/comments/'+permitId){
   if(faultAfter()||mode==='github-read-403')return new Response('fixture untrusted body',{status:403,headers:{'x-ratelimit-remaining':'0'}});
   if(mode==='github-read-429')return new Response('fixture untrusted body',{status:429,headers:{'retry-after':'30'}});
   if(mode==='github-read-500')return new Response('fixture untrusted body',{status:500});
   if(mode==='github-read-json')return new Response('invalid JSON',{status:200});
   if(mode==='github-read-transport')throw Error('fixture untrusted exception');
   if(mode==='github-read-redirect')return {ok:true,redirected:true,status:200};
  }
  const v=recovering&&path==='/issues/comments/7570500871'?recoveryEvidence:recovering&&path==='/issues/comments/7570638126'?recoveryPolicy:recovering&&path==='/actions/runs/48438191997'?recoverySource:recovering&&path==='/actions/runs/48438191997/attempts/1/jobs?per_page=100'?{total_count:recoveryJobs.length,jobs:recoveryJobs}:path==='/branches/production'&&publicMode?{protected:!['public-nr-retain-resume-unprotected','public-entry-retain-unprotected'].includes(mode),commit:{sha:mode==='public-ref-drift'?'d'.repeat(40):scope.previousProductionRevision}}:path==='/issues/comments/'+permitId?p:path==='/issues/comments/'+approvalId?a:path==='/actions/runs/'+runId?r:path==='/issues/comments/'+risk.riskRecord?policy:path==='/issues/comments/'+risk.evidenceRecord?evidence:path==='/actions/runs/'+risk.diagnosticRun?diagnostic:null;
  return new Response(JSON.stringify(v),{status:v===null?404:200});
 };
 const diagnostics=[];
 const make=()=>(publicMode?mod.exports.publicOrdinaryAuthorization:mod.exports.ordinaryAuthorization)({env:authEnv,event,proveMain:async x=>main&&x===revision,fetcher:githubFetcher,clock:()=>time,report:(n,d)=>{diagnostics.push([n,d]);report(n,d)}});
 if(mode.startsWith('github-read-')){
  const auth=await make();
  await assert.rejects(auth,/GITHUB_READ/);assert.equal(calls,1);
  await assert.rejects(auth,/TERMINAL/);assert.equal(calls,1);
  const expected={
   'github-read-403':['HTTP',403,false,0],
   'github-read-429':['HTTP',429,true,null],
   'github-read-500':['HTTP',500,false,null],
   'github-read-json':['JSON',200,false,null],
   'github-read-transport':['TRANSPORT',null,false,null],
   'github-read-redirect':['REDIRECT',200,false,null]
  }[mode];
  assert.deepEqual(diagnostics,[['ORDINARY_GITHUB_READ_FAILURE',{stage:'WRITE_PERMIT',kind:expected[0],status:expected[1],retryAfterPresent:expected[2],rateLimitRemaining:expected[3]}]]);
  return;
 }
 if(mode.startsWith('public-run-')&&mode!=='public-runner'){
  const expected={
   'public-run-status-waiting':[['status'],'waiting','null'],
   'public-run-status-missing':[['status'],'missing','null'],
   'public-run-conclusion-empty':[['conclusion'],'in_progress','empty'],
   'public-run-conclusion-missing':[['conclusion'],'in_progress','missing'],
   'public-run-head-repo':[['head_repository_id'],'in_progress','null'],
   'public-run-untrusted-status':[['status'],'other','null'],
   'public-run-wrong-path':[['path'],'in_progress','null']
  }[mode];
  const auth=await make();await assert.rejects(auth,/ORDINARY_RUN/);
  assert.deepEqual(diagnostics,[['ORDINARY_RUN_MISMATCH',{fields:expected[0],status:expected[1],conclusion:expected[2]}]]);
  assert.equal(calls,3);await assert.rejects(auth,/TERMINAL/);assert.equal(calls,3);assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);return;
 }
 const accepted=['public-entry-retain','public-v12-headroom','public-nr-retain-resume','public-nr-retain-resume-dispatch','public-nr-recover','public-nr-enable','public-nr-retain','public-ok','public-runner','ok','changed-after-proof','local-stale','main-changed','runner','runner-prior-drift','runner-repeat','runner-metadata-drift','runner-exception'];
 if(!accepted.includes(mode)){await assert.rejects(async()=>{const auth=await make();await auth()});return}
 const auth=await make();assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);assert.equal(calls,resuming?10:recovering?8:publicMode?4:exception?6:3);
 if(headroom){const claimed=mod.exports.fixturePublicProductionPushClaim(auth);assert.equal(claimed.readPolicy,'v12-2026-12-10');assert.equal(claimed.activeNumber,11);assert.equal(claimed.unknownQuotaApproved,false);assert.throws(()=>mod.exports.fixturePublicProductionPushClaim(auth),/CONSUMED/);return}
 if(resuming){const claimed=mod.exports.fixturePublicProductionPushClaim(auth);assert.equal(claimed.nrRefreshTransition,'retain');assert.equal(claimed.previousProductionRevision,revision);assert.equal(claimed.unknownQuotaApproved,false);assert.throws(()=>mod.exports.fixturePublicProductionPushClaim(auth),/CONSUMED/);assert.equal(await auth(),true);assert.equal(calls,14);return}
 if(mode==='changed-after-proof'){setPermit({validUntil:new Date(authNow+700000).toISOString()});await assert.rejects(auth,/ORDINARY_PERMIT/);assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);return}
 if(mode==='local-stale'){time+=15001;assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);assert.equal(await auth(),true);return}
 if(mode==='main-changed'){main=false;await assert.rejects(auth,/MAIN_CHANGED/);main=true;await assert.rejects(auth,/TERMINAL/);return}
 if(mode.startsWith('runner')||mode==='public-runner'||mode==='public-entry-retain')return {auth,authEnv,githubFetcher,proveMain:async x=>main&&x===revision,scope};
}
async function recovery53AuthFixture(fault){
 const owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753,repo=owner+'/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-normal-closed.yml',runId=90005501,permitId=90005502,approvalId=90005503;
 const time=Date.parse('2026-12-11T10:00:00Z'),prior={"priorRevision":"7c31564a9eddc742239cef9af4b4f3f5b3cd53b4","priorVersionHash":"8ef8ef7117552bdc3f8d965366de5fb63187a44f82d18bf1d49277ea662e7882","priorDeploymentHash":"a82d13422a3cd854011af670d980a48860cc3869b9245edd4e2c6859257bdc76","priorPackageDigest":"0a82623eba55b1b8ecf235965ed6e5d0aaefdd26b1d5305d0a973008608b0a2d","assetDigest":"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99","activeNumber":12,"versionCount":11,"deploymentCount":10,"priorTagPrefix":"zs-public-update-","previousProductionRevision":"ff560791bba6e1bfb81ba0072b078c9dd2845b39"},recoveryRevision=prior.previousProductionRevision,scope={...prior,revision,workflowId,runNumber:54,targetHash};
 if(fault==='other-run')scope.runNumber=55;
 if(fault==='wrong-prior')scope.priorVersionHash='0'.repeat(64);
 const authEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:fault==='retry'?'2':'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(scope.runNumber),ZS_APP_PROD_EXPECTED_SHA:revision};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId),ordinary_public_update:'true'},ref:'main'};
 const comment=(id,body,at)=>({id,body:typeof body==='string'?body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:at,updated_at:at});
 const approval=comment(approvalId,{kind:'zs-prod-ordinary-public-nr-retain-recover53-approval-v1',...scope},'2026-12-11T09:55:00Z'),permit=comment(permitId,{kind:'zs-prod-ordinary-public-nr-retain-recover53-permit-v1',approvalRecord:approvalId,...scope,validUntil:'2026-12-11T10:30:00.000Z'},'2026-12-11T09:56:00Z');
 const run={id:runId,workflow_id:workflowId,run_number:scope.runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:'2026-12-11T09:57:00Z'};
 const source={...run,id:48753651565,run_number:53,head_sha:recoveryRevision,head_branch:'production',event:'push',status:'completed',conclusion:fault==='source-success'?'success':'failure',created_at:'2026-12-11T09:23:38Z',updated_at:'2026-12-11T09:28:15Z'};
 const oldScope={...prior,revision:recoveryRevision,workflowId,runNumber:53,targetHash,...{"previousProductionRevision":"162728c91edb653bbf58422a84f885671dac9bb5","nrRefreshTransition":"retain","acceptanceRecord":7615888238,"stageRunId":48742629797,"stageJobId":149839139141,"bundleDigest":"f440cb92567869b1144d7287a122806883226e856e4dd2671fefece6cb1e1f0b","liveScriptDigest":"8f3bbef14a103713760c98092582fe6253f67f7c1ab4665148a83a867614dee9"}};
 const oldA=comment(7615893386,{kind:'zs-prod-public-push-nr-retain-approval-v1',...oldScope},'2026-12-11T09:21:25Z'),oldP=comment(7615913751,{kind:'zs-prod-public-push-nr-retain-permit-v1',approvalRecord:7615893386,...oldScope,validUntil:'2026-12-11T10:16:25.000Z'},'2026-12-11T09:22:21Z');
 if(fault==='old-permit')oldP.body=JSON.stringify({...JSON.parse(oldP.body),priorVersionHash:'0'.repeat(64)});
 const policy=comment(7616212242,'V13限定復旧方針を承認します。既存の安全条件を維持し、再アップロードせず','2026-12-11T09:35:31Z');if(fault==='policy-edit')policy.updated_at='2026-12-11T09:36:00Z';
 const jobs=[[149875433735,"offline","success"],[149876970052,"deploy_production_candidate","failure"],[149876971890,"migrate_apac","skipped"],[149876972065,"publish_initial_surface","skipped"],[149876972587,"reserve_initial_developer","skipped"],[149876973908,"prepare_line_menu","skipped"],[149876972855,"deploy_closed","skipped"]].map(([id,name,conclusion])=>({id,name,conclusion,status:'completed',run_id:source.id,head_sha:source.head_sha,run_attempt:1,steps:name==='deploy_production_candidate'?[{name:'Separately approved public ordinary update (revalidate before execution)',status:'completed',conclusion:'failure'}]:[]}));
 if(fault==='job-drift')jobs[1].head_sha=revision;
 const logLines=["PRODUCTION_NORMAL_EXECUTION_PHASE PRODUCTION_PUSH_ROUTE_SELECTED {\"mode\":\"public-ordinary\",\"remoteAuthorized\":false,\"deploymentAllowed\":false,\"publicationAllowed\":false}","PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_PACKAGE_VERIFIED {\"revision\":\"ff560791bba6e1bfb81ba0072b078c9dd2845b39\",\"packageDigest\":\"adbb5021c17a08406cd30c16a65f7561ae6b319ff724228fc08dd9d1ee5054f5\",\"assetDigest\":\"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99\",\"bytes\":7601829}","PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_UPLOAD_INTENT {\"sourceVersionHash\":\"8ef8ef7117552bdc3f8d965366de5fb63187a44f82d18bf1d49277ea662e7882\",\"sourceDeploymentHash\":\"a82d13422a3cd854011af670d980a48860cc3869b9245edd4e2c6859257bdc76\",\"packageDigest\":\"adbb5021c17a08406cd30c16a65f7561ae6b319ff724228fc08dd9d1ee5054f5\",\"assetDigest\":\"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99\"}","PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_UPLOAD_ACK_NOT_FINAL {\"digest\":\"ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b\"}","PRODUCTION_NORMAL_EXECUTION_PHASE MUTATION_RATE_SHAPE {\"checks\":[{\"resetSeconds\":0,\"reasons\":[\"reset-not-positive\"]}]}","PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_STOP_NO_RETRY {\"phase\":\"UPLOAD\",\"mutationAttempts\":1,\"retryAllowed\":false}","PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE"];
 if(fault==='deploy-intent')logLines.splice(4,0,'PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_INTENT {}');
 if(fault==='wrong-ack')logLines[3]=logLines[3].replace('ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b','0'.repeat(64));
 if(fault==='duplicate-upload')logLines.splice(3,0,logLines[2]);
 if(fault==='wrong-rate')logLines[4]=logLines[4].replace('"resetSeconds":0','"resetSeconds":1');
 const log=logLines.join('\n');
 if(!fault){
  assert.equal(mod.exports.fixtureVerifyPublicRecovery53Log(log),true);
  const masked=logLines.map(l=>l.includes('{')?l.slice(0,l.indexOf('{'))+'***'+l.slice(l.indexOf('{')+1,-1)+'***':l).join('\n');
  assert.equal(mod.exports.fixtureVerifyPublicRecovery53Log(masked),true);
 }
 let downloads=0;
 const map=new Map([[ '/issues/comments/'+permitId,permit],['/issues/comments/'+approvalId,approval],['/actions/runs/'+runId,run],['/branches/production',{protected:fault!=='unprotected',commit:{sha:recoveryRevision}}],['/issues/comments/7616212242',policy],['/issues/comments/7615893386',oldA],['/issues/comments/7615913751',oldP],['/actions/runs/48753651565',source],['/actions/runs/48753651565/attempts/1/jobs?per_page=100',{total_count:jobs.length,jobs}]]);
 const fetcher=async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');if(url==='https://fixture.actions.githubusercontent.com/recovery53'){assert.equal(o.headers,undefined);downloads++;return new Response(log)}const path=url.split(repo)[1];if(path==='/actions/jobs/149876970052/logs')return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/recovery53'}});return new Response(JSON.stringify(map.get(path)||null),{status:map.has(path)?200:404})};
 const make=()=>mod.exports.publicOrdinaryAuthorization({env:authEnv,event,proveMain:async x=>x===revision,fetcher,clock:()=>time});
 if(fault){await assert.rejects(async()=>{const a=await make();await a()});return}
 const a=await make();assert.equal(await a(),true);const pin=mod.exports.fixturePublicProductionPushClaim(a);assert.equal(pin.nrRefreshTransition,'retain');assert.equal(pin.nrRecovery.versionHash,'ae8440f4f87008cabe62c962eaaa3dbfc6547e06ebdcd7625c988a9e6768546b');assert.equal(pin.nrRecovery.revision,recoveryRevision);assert.equal(pin.readPolicy,undefined);assert.throws(()=>mod.exports.fixturePublicProductionPushClaim(a),/CONSUMED/);assert.equal(await a(),true);assert.equal(downloads,1);
}

async function entryRecoveryEvidenceRegression(){
 const {verifyEntryRecoveryStopLog,readEntryRecoverySource}=require('../scripts/app-native-production-normal-execution.cjs'),repo='hitoriojisan52/zenryoku-smash-staging',ownerId=357278270,repositoryId=1459765623,runId=92000001,jobId=92000002,workflow='.github/workflows/app-native-production-normal-closed.yml';
 const scope={revision,priorVersionHash:'1'.repeat(64),priorDeploymentHash:'2'.repeat(64),assetDigest:'3'.repeat(64)},packageDigest='4'.repeat(64),version='5'.repeat(64),deployment='6'.repeat(64),start=now-10000,end=now;
 const line=(name,v)=>new Date(now-1000).toISOString()+' PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' '+JSON.stringify(v),pkg=line('PUBLIC_PACKAGE_VERIFIED',{revision,packageDigest,assetDigest:scope.assetDigest,bytes:1000});
 const payload={sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest,assetDigest:scope.assetDigest};
 const upload=line('PUBLIC_UPLOAD_INTENT',{...payload,intentAt:start+100}),ua=line('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:version}),deploy=line('PUBLIC_DEPLOY_INTENT',{...payload,intentAt:start+200}),da=line('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:deployment}),active=line('ENTRY_CODE_ACTIVATION_VERIFIED',{versionHash:version,deploymentHash:deployment,packageDigest,assetDigest:scope.assetDigest,cronConfigured:false}),cron=line('ENTRY_CRON_INTENT',{versionHash:version,deploymentHash:deployment,cronCount:3,intentAt:start+300}),ca=line('ENTRY_CRON_ACK_NOT_FINAL',{cronCount:3});
 const stop=(phase,n)=>line('PUBLIC_STOP_NO_RETRY',{phase,mutationAttempts:n,retryAllowed:false}),cs=state=>line('ENTRY_CRON_STOP_NO_RETRY',{state,codeActivationVerified:true,retryAllowed:false}),verify=xs=>verifyEntryRecoveryStopLog(xs.join('\n'),scope,{startedAt:start,endedAt:end});
 for(const [ls,expected] of [
  [[pkg,upload,stop('UPLOAD',1)],[null,null,null,null]],
  [[pkg,upload,ua,stop('CREATED_READBACK',1)],[version,null,null,null]],
  [[pkg,upload,ua,stop('DEPLOY',1)],[version,null,null,null]],
  [[pkg,upload,ua,deploy,stop('DEPLOY',2)],[version,start+200,null,null]],
  [[pkg,upload,ua,deploy,da,stop('FINAL_READBACK',2)],[version,start+200,deployment,null]],
  [[pkg,upload,ua,deploy,da,active,cs('not-sent')],[version,start+200,deployment,null]],
  [[pkg,upload,ua,deploy,da,active,cron,cs('sent-ack-unconfirmed')],[version,start+200,deployment,start+300]],
  [[pkg,upload,ua,deploy,da,active,cron,ca,cs('acknowledged-readback-incomplete')],[version,start+200,deployment,start+300]]
 ]){
  const v=verify(ls);assert.deepEqual([v.uploadAckHash,v.deployIntentAt,v.deployAckHash,v.cronIntentAt],expected);assert.equal(v.uploadIntentAt,start+100);assert.equal(v.packageDigest,packageDigest);assert.equal(v.retryAllowed,false);assert.equal(v.sourceIntentVerified,false);
 }
 for(const ls of [
  [pkg,upload], [pkg,upload,upload,stop('UPLOAD',1)], [pkg,upload,deploy,stop('DEPLOY',2)], [pkg,upload,ua,stop('FINAL_READBACK',1)], [pkg,upload,ua,deploy,da,active,ca,cs('acknowledged-readback-incomplete')], [pkg,upload,ua,deploy,da,active,cron,cs('not-sent')], [pkg,upload,ua,deploy,da,active,cron,ca,cs('sent-ack-unconfirmed')], [pkg,upload,stop('UPLOAD',2)], [pkg,upload,ua,stop('UPLOAD',1),'PRODUCTION_ENTRY_PUBLIC_RESULT {}'], [pkg,line('PUBLIC_UPLOAD_INTENT',{...payload,intentAt:end+1}),stop('UPLOAD',1)], [pkg,line('PUBLIC_UPLOAD_INTENT',{...payload,packageDigest:'0'.repeat(64),intentAt:start+100}),stop('UPLOAD',1)], [pkg,upload,stop('UPLOAD',1),ua]
 ])assert.throws(()=>verify(ls),/ENTRY_RECOVERY_LOG/);
 for(const fault of ['none','wrong-job','wrong-sha','source-success','wrong-owner','bad-log','bad-redirect']){
  const stamp=n=>new Date(n).toISOString(),run={id:runId,workflow_id:442113753,head_sha:fault==='wrong-sha'?'0'.repeat(40):revision,head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'completed',conclusion:fault==='source-success'?'success':'failure',actor:{id:fault==='wrong-owner'?1:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},path:workflow,created_at:stamp(start-1000),updated_at:stamp(end+1000)};
  const job={id:jobId,run_id:runId,head_sha:revision,name:fault==='wrong-job'?'offline':'deploy_closed',status:'completed',conclusion:'failure',run_attempt:1,started_at:stamp(start),completed_at:stamp(end)};
  let logReads=0;
  const get=async p=>{assert.ok(['/actions/runs/'+runId,'/actions/jobs/'+jobId].includes(p));return p.includes('/runs/')?run:job};
  const fetcher=async(u,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');if(u.startsWith('https://api.github.com/'))return new Response(null,{status:302,headers:{location:fault==='bad-redirect'?'https://wrong.invalid/log':'https://fixture.actions.githubusercontent.com/log'}});assert.equal(o.headers,undefined);logReads++;return new Response(fault==='bad-log'?'invalid':[pkg,upload,stop('UPLOAD',1)].join('\n'));};
  const read=()=>readEntryRecoverySource({scope,sourceRunId:runId,sourceJobId:jobId,get,fetcher,token:'g'.repeat(32)});
  if(fault==='none'){const v=await read();assert.equal(v.sourceJobVerified,true);assert.equal(v.sourceIntentVerified,false);assert.equal(v.sourceRunId,runId);assert.equal(v.sourceJobId,jobId);assert.match(v.sourceLogDigest,/^[a-f0-9]{64}$/);assert.equal(v.retryAllowed,false);assert.equal(logReads,1);}
  else{await assert.rejects(read);assert.equal(logReads,fault==='bad-log'?1:0);}
 }
 console.log('PRODUCTION_ENTRY_RECOVERY_SOURCE_OFFLINE: exact failed source job/log, timed intents, partial ACK and stop provenance; never a new permit PASS');
 const {entryPublicScope}=require('../scripts/app-native-production-normal-execution.cjs');
 const full=entryPublicScope(revision,60,{schemaRunId:93000001,schemaJobId:93000002,menu14RunId:93000003,menu14JobId:93000004,menu15RunId:93000005,menu15JobId:93000006,menu14Digest:'1'.repeat(64),menu15Digest:'2'.repeat(64)});
 const ids=[93000010,93000011,93000012,93000013],stamp=n=>new Date(n).toISOString();
 const mk=(id,body,at)=>({id,issue_url:'https://api.github.com/repos/'+repo+'/issues/731',author_association:'OWNER',user:{id:ownerId,login:'hitoriojisan52',type:'User'},created_at:stamp(at),updated_at:stamp(at),body:JSON.stringify(body)});
 const records=[mk(ids[0],{kind:'zs-prod-entry-public-permit-v1',approvalRecord:ids[1],publicationRecord:ids[2],cronRecord:ids[3],...full,validUntil:stamp(start+500)},start-2000),...['upload','publication','cron'].map((k,i)=>mk(ids[i+1],{kind:'zs-prod-entry-'+k+'-approval-v1',...full},start-3000))];
 const digest=rows=>require('node:crypto').createHash('sha256').update(JSON.stringify(rows.flatMap(c=>[c.body,c.created_at]))).digest('hex');
 const authIntent={revision,runId,runNumber:60,permitId:ids[0],approvalId:ids[1],publicationId:ids[2],cronId:ids[3],ownerRecordsDigest:digest(records)};
 const fullPkg=line('PUBLIC_PACKAGE_VERIFIED',{revision,packageDigest,assetDigest:full.assetDigest,bytes:1000});
 const fullUp=line('PUBLIC_UPLOAD_INTENT',{sourceVersionHash:full.priorVersionHash,sourceDeploymentHash:full.priorDeploymentHash,packageDigest,assetDigest:full.assetDigest,intentAt:start+100});
 for(const fault of ['none','missing','duplicate','late-marker','wrong-run','wrong-digest','edited','wrong-owner','wrong-kind','wrong-scope','expired-at-intent','same-id','wrong-run-number']){
  const rows=records.map(c=>({...c})),intent={...authIntent};
  if(fault==='wrong-run')intent.runId++;
  if(fault==='wrong-run-number')intent.runNumber++;
  if(fault==='wrong-digest')intent.ownerRecordsDigest='0'.repeat(64);
  if(fault==='edited')rows[1].updated_at=stamp(start-2500);
  if(fault==='wrong-owner')rows[2].user={...rows[2].user,id:1};
  if(fault==='wrong-kind')rows[2].body=JSON.stringify({...JSON.parse(rows[2].body),kind:'zs-prod-entry-upload-approval-v1'});
  if(fault==='wrong-scope')rows[3].body=JSON.stringify({...JSON.parse(rows[3].body),menu15Digest:'0'.repeat(64)});
  if(fault==='expired-at-intent')rows[0].body=JSON.stringify({...JSON.parse(rows[0].body),validUntil:stamp(start+50)});
  if(fault==='same-id')intent.cronId=intent.approvalId;
  if(['wrong-kind','wrong-scope','expired-at-intent'].includes(fault))intent.ownerRecordsDigest=digest(rows);
  const marker=line('ENTRY_PUBLIC_AUTHORIZED_INTENT',intent),log=(fault==='missing'?[fullPkg,fullUp,stop('UPLOAD',1)]:fault==='late-marker'?[fullPkg,marker,fullUp,stop('UPLOAD',1)]:[marker,...(fault==='duplicate'?[marker]:[]),fullPkg,fullUp,stop('UPLOAD',1)]).join('\n');
  const run={id:runId,workflow_id:442113753,run_number:60,head_sha:revision,head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'completed',conclusion:'failure',actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},path:workflow,created_at:stamp(start-1000),updated_at:stamp(end+1000)};
  const job={id:jobId,run_id:runId,head_sha:revision,name:'deploy_closed',status:'completed',conclusion:'failure',run_attempt:1,started_at:stamp(start),completed_at:stamp(end)};
  let ownerReads=0;const get=async p=>{if(p==='/actions/runs/'+runId)return run;if(p==='/actions/jobs/'+jobId)return job;const match=/^\/issues\/comments\/(\d+)$/.exec(p);assert.ok(match,p);ownerReads++;return rows.find(c=>c.id===Number(match[1]));};
  const fetcher=async(u,o)=>u.startsWith('https://api.github.com/')?new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/log'}}):new Response(log);
  const read=()=>readEntryRecoverySource({scope:full,sourceRunId:runId,sourceJobId:jobId,get,fetcher,token:'g'.repeat(32),verifyHistoricalOwner:true});
  if(fault==='none'){const v=await read();assert.equal(v.historicalOwnerRecordsVerified,true);assert.equal(v.sourceIntentVerified,true);assert.equal(v.sourcePermitId,ids[0]);assert.equal(v.remoteAuthorized,false);assert.equal(v.retryAllowed,false);assert.equal(v.newApprovalRequired,true);assert.equal(ownerReads,4);}
  else await assert.rejects(read,/ENTRY_RECOVERY_OWNER_EVIDENCE/);
 }
 console.log('PRODUCTION_ENTRY_HISTORICAL_OWNER_OFFLINE: consumed source approval/permit, exact authorized intent and timestamp/digest, no new grant PASS');
 // Separate recovery grant: old source approval is deliberately expired
 // at the new run, but source intent occurred before expiry.
 const {entryRecoveryMode,entryRecoveryScope,entryRecoveryAuthorization,runAuthorizedEntryRecoveryCandidate}=require('../scripts/app-native-production-normal-execution.cjs');
 await assert.rejects(()=>runAuthorizedEntryRecoveryCandidate({env,authorize:async()=>true,proveMain:async()=>true,fetcher:async()=>{throw Error('MUST_NOT_CALL_PROVIDER')}}),/PUBLIC_RUNNER_NOT_ACTIVE/);
 const currentId=93000020,currentNumber=61,newPermit=93000021,newApproval=93000022,atNow=end+5000,newRev='d'.repeat(40)===revision?'e'.repeat(40):'d'.repeat(40);
 const fullUa=line('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:version}),fullDeploy=line('PUBLIC_DEPLOY_INTENT',{sourceVersionHash:full.priorVersionHash,sourceDeploymentHash:full.priorDeploymentHash,packageDigest,assetDigest:full.assetDigest,intentAt:start+200}),fullDa=line('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:deployment});
 const recoveryLog=[line('ENTRY_PUBLIC_AUTHORIZED_INTENT',authIntent),fullPkg,fullUp,fullUa,fullDeploy,fullDa,stop('FINAL_READBACK',2)].join('\n');
 const scope2=entryRecoveryScope(newRev,currentNumber,{sourceConclusion:'failure',sourceRevision:revision,sourceRunId:runId,sourceJobId:jobId,sourceRunNumber:60,...Object.fromEntries(['schemaRunId','schemaJobId','menu14RunId','menu14JobId','menu15RunId','menu15JobId','menu14Digest','menu15Digest'].map(k=>[k,full[k]])),sourceLogDigest:require('node:crypto').createHash('sha256').update(recoveryLog).digest('hex'),sourceOwnerRecordsDigest:digest(records),sourcePackageDigest:packageDigest,activeVersionHash:version,activeDeploymentHash:deployment,catalogDigest:'7'.repeat(64),rosterDigest:'8'.repeat(64),cronCount:2,rosterCount:42});
 assert.equal(Object.hasOwn(scope2,'catalogDigest'),false);assert.equal(Object.hasOwn(scope2,'rosterDigest'),false);assert.equal(Object.hasOwn(scope2,'rosterCount'),false);
 const successLog=[line('ENTRY_PUBLIC_AUTHORIZED_INTENT',authIntent),fullPkg,fullUp,fullUa,fullDeploy,fullDa,line('ENTRY_CODE_ACTIVATION_VERIFIED',{versionHash:version,deploymentHash:deployment,packageDigest,assetDigest:full.assetDigest,cronConfigured:false}),cron,ca,'PRODUCTION_ENTRY_PUBLIC_RESULT '+JSON.stringify({state:'entry-code-and-cron-update-verified',revision,versionHash:version,deploymentHash:deployment,packageDigest,assetDigest:full.assetDigest,cronConfigured:true,cronCount:3,healthVerified:true,unauthenticatedRefused:true,configurationWrites:1,deploymentPosts:1,versionUploads:1,rowsWritten:0,retryAllowed:false})].join('\n');
 const successScope=entryRecoveryScope(newRev,currentNumber,{...scope2,sourceConclusion:'success',sourceLogDigest:require('node:crypto').createHash('sha256').update(successLog).digest('hex'),cronCount:3});
 assert.throws(()=>entryRecoveryScope(newRev,currentNumber,{...successScope,cronCount:2}));
 const baseEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:'hitoriojisan52',GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:newRev,GITHUB_SHA:newRev,ZS_APP_PROD_EXPECTED_SHA:newRev,GITHUB_RUN_ID:String(currentId),GITHUB_RUN_NUMBER:String(currentNumber)};
 const modes=['entry_public_update','ordinary_public_update','ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
 const {entryMenuRecoveryMode,entryMenuRecoveryScope,runAuthorizedEntryMenuRecovery}=require('../scripts/app-native-production-normal-execution.cjs');
 const menuEvent={inputs:{entry_menu_recovery:'restore',entry_recovery:'false',entry_line_catalog:'none',...Object.fromEntries(modes.map(k=>[k,'false']))}};
 assert.equal(entryMenuRecoveryMode(menuEvent),'restore');assert.equal(entryMenuRecoveryMode({inputs:{...menuEvent.inputs,entry_menu_recovery:'inspect'}}),'inspect');assert.equal(entryMenuRecoveryMode({} ),null);
 for(const k of [...modes,'entry_recovery'])assert.throws(()=>entryMenuRecoveryMode({inputs:{...menuEvent.inputs,[k]:'true'}}),/ENTRY_MENU_RECOVERY_MODE/);
 const mp={activeDeploymentHash:'7'.repeat(64),catalogDigest:'8'.repeat(64),rosterDigest:'9'.repeat(64),rosterCount:50,chunkStart:0,chunkCount:18};
 assert.equal(entryMenuRecoveryScope(newRev,currentNumber,mp,'restore').chunkCount,18);assert.equal(Object.hasOwn(entryMenuRecoveryScope(newRev,currentNumber,mp,'inspect'),'rosterDigest'),false);
 assert.throws(()=>entryMenuRecoveryScope(newRev,currentNumber,{...mp,chunkCount:19},'restore'));
 await assert.rejects(()=>runAuthorizedEntryMenuRecovery({env:baseEnv,authorize:async()=>true,proveMain:async()=>true,fetcher:async()=>{throw Error('MUST_NOT_CALL_PROVIDER')}}),/ENTRY_MENU_RECOVERY_RUNNER/);
 const recoveryEvent={inputs:{entry_recovery:'true',entry_line_catalog:'none',...Object.fromEntries(modes.map(k=>[k,'false']))}};
 assert.equal(entryRecoveryMode(recoveryEvent),true);
 assert.equal(entryRecoveryMode({inputs:{entry_recovery:'false'}}),false);assert.equal(entryRecoveryMode({}),false);
 assert.throws(()=>entryRecoveryMode({inputs:{...recoveryEvent.inputs,entry_recovery:'unexpected'}}),/ENTRY_RECOVERY_MODE/);
 for(const k of modes)assert.throws(()=>entryRecoveryMode({inputs:{...recoveryEvent.inputs,[k]:'true'}}),/ENTRY_RECOVERY_MODE/);
 assert.throws(()=>entryRecoveryMode({inputs:{...recoveryEvent.inputs,entry_line_catalog:'14'}}),/ENTRY_RECOVERY_MODE/);
 const wf=fs.readFileSync(require('node:path').resolve(__dirname,'../.github/workflows/app-native-production-normal-closed.yml'),'utf8');
 assert.match(wf,/entry_recovery:\s*\n[^]*?type: boolean\s*\n\s*default: false/);
 assert.equal(wf.split('      !inputs.entry_recovery &&\n').length-1,4);
 assert.match(wf,/\(!inputs.entry_recovery \|\| \(!inputs.entry_public_update && !inputs.ordinary_public_update && !inputs.ordinary_closed_update && !inputs.initial_release_version_upload && !inputs.initial_release_existing_version_deploy\)\)/);
 for(const fault of ['none','success','success-missing-result','success-wrong-result','success-wrong-conclusion','mixed','old-permit','old-purpose','wrong-source-digest','wrong-active','wrong-cron','new-expired','before-source-end','wrong-ref','wrong-run','edited','revoked','main-changed']){
  let revoked=false,tick=atNow,reads=0,logs=0;
  const event={repository:{id:repositoryId},sender:{id:ownerId,login:'hitoriojisan52'},ref:'main',inputs:{expected_sha:newRev,permit_record:String(fault==='old-permit'?ids[0]:newPermit),entry_recovery:'true',entry_line_catalog:'none',...Object.fromEntries(modes.map(k=>[k,'false']))}};
  if(fault==='mixed')event.inputs.entry_public_update='true';
  const successful=fault.startsWith('success'),sourceLog=successful?(fault==='success-missing-result'?successLog.split('\n').slice(0,-1).join('\n'):fault==='success-wrong-result'?successLog.replace('"healthVerified":true','"healthVerified":false'):successLog):recoveryLog;
  const s={...(successful?successScope:scope2),...(successful?{sourceLogDigest:require('node:crypto').createHash('sha256').update(sourceLog).digest('hex')}:{}),...(fault==='wrong-source-digest'?{sourceLogDigest:'0'.repeat(64)}:fault==='wrong-active'?{activeVersionHash:'9'.repeat(64)}:fault==='wrong-cron'?{cronCount:3}:{})};
  const a=mk(newApproval,{kind:'zs-prod-entry-code-cron-recovery-approval-v2',...s},fault==='before-source-end'?end:atNow-3000);
  const c=mk(newPermit,{kind:fault==='old-purpose'?'zs-prod-entry-recovery-permit-v1':'zs-prod-entry-code-cron-recovery-permit-v2',approvalRecord:newApproval,...s,validUntil:stamp(fault==='new-expired'?atNow-1:atNow+60000)},atNow-2000);
  if(fault==='edited')a.updated_at=stamp(atNow-1000);
  const sourceRun={id:runId,workflow_id:442113753,run_number:60,head_sha:revision,head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'completed',conclusion:successful&&fault!=='success-wrong-conclusion'?'success':'failure',actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},path:workflow,created_at:stamp(start-1000),updated_at:stamp(end+1000)};
  const sourceJob={id:jobId,run_id:runId,head_sha:revision,name:'deploy_closed',status:'completed',conclusion:successful?'success':'failure',run_attempt:1,started_at:stamp(start),completed_at:stamp(end)};
  const current={...sourceRun,id:currentId,run_number:fault==='wrong-run'?currentNumber+1:currentNumber,head_sha:newRev,status:'in_progress',conclusion:null,created_at:stamp(atNow-1000),updated_at:stamp(atNow)};
  const fetcher=async(url,o)=>{
   reads++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
   if(url.startsWith('https://fixture.actions.githubusercontent.com/')){logs++;return new Response(sourceLog)}
   const k=url.slice(('https://api.github.com/repos/'+repo).length);
   if(k==='/actions/jobs/'+jobId+'/logs')return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/log'}});
   if(k==='/actions/runs/'+runId)return Response.json(sourceRun);if(k==='/actions/jobs/'+jobId)return Response.json(sourceJob);if(k==='/actions/runs/'+currentId)return Response.json(current);
   if(k==='/branches/production')return Response.json({commit:{sha:fault==='wrong-ref'?'0'.repeat(40):scope2.previousProductionRevision},protected:true});
   const match=/^\/issues\/comments\/(\d+)$/.exec(k);assert.ok(match,k);const row=[...records,c,a].find(v=>v.id===Number(match[1]));assert.ok(row,k);
   return Response.json(revoked&&row.id===newApproval?{...row,updated_at:stamp(atNow+1)}:row);
  };
  const opts={env:baseEnv,event,proveMain:async v=>v===newRev&&fault!=='main-changed',fetcher,clock:()=>tick};
  if(fault==='mixed'){await assert.rejects(()=>entryRecoveryAuthorization(opts));assert.equal(reads,0);continue;}
  const auth=await entryRecoveryAuthorization(opts);assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);
  if(['none','success','revoked'].includes(fault)){
   assert.equal(await auth(),true);assert.equal(logs,1);assert.equal(auth.assertLocal(),true);
   await assert.rejects(()=>require('../scripts/app-native-production-normal-execution.cjs').runAuthorizedEntryPublicCandidate({env:baseEnv,authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('MUST_NOT_CALL_PROVIDER')}}),/PUBLIC_RUNNER_NOT_ACTIVE/);
   if(fault==='revoked'){revoked=true;await assert.rejects(auth);await assert.rejects(auth);}
   else{assert.equal(await auth(),true);assert.equal(logs,1);tick=atNow+16000;assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);}
  }else{await assert.rejects(auth);await assert.rejects(auth);}
 }
 console.log('PRODUCTION_ENTRY_RECOVERY_AUTH_OFFLINE: new exact run/owner/source/roster/active/cron pins, historical permit never reused, separate code/Cron mode PASS');


}
async function entryPublicAuthRegression(){
 const api=require('../scripts/app-native-production-normal-execution.cjs'),repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',schemaWorkflow='.github/workflows/app-native-production-last-access-schema.yml',runId=91000050,runNumber=60,permitId=91000051,approvalId=91000052,pubId=91000053,cronId=91000054;
 const scope=api.entryPublicScope(revision,runNumber,{schemaRunId:91000001,schemaJobId:91000002,menu14RunId:91000003,menu14JobId:91000004,menu15RunId:91000005,menu15JobId:91000006,menu14Digest:'1'.repeat(64),menu15Digest:'2'.repeat(64)});
 const stamp=n=>new Date(now+n).toISOString(),modes=['ordinary_public_update','ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
 const authEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber)};
 const schemaResult={state:'entry-schema-verified',version:13,tables:87,objectsBefore:178,objectsAfter:253,ddlBatches:1,accountingAuditPreserved:true,friendshipAndTicketJournalPreserved:true,bookmarkVerified:true,publicationAllowed:false,workerInvocations:0,deploymentPosts:0,retryAllowed:false};
 const menuResult=version=>({state:'entry-line-catalog-verified-not-public',catalogVersion:version,created:24,reused:0,aliasesCreated:24,mutationCount:72,catalogDigest:scope['menu'+version+'Digest'],images:6,imageGroupDigests:Object.fromEntries(Array.from({length:6},(_,i)=>['group'+i,String(i+1).repeat(64)])),linked:0,defaultChanged:false,webhookChanged:false,tokenIssues:1,cloudflareCalls:0,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
 const schemaLog='PRODUCTION_ENTRY_SCHEMA_PHASE DDL_INTENT '+JSON.stringify({statements:78,planDigest:scope.entryPlanDigest})+'\nPRODUCTION_ENTRY_SCHEMA_RESULT '+JSON.stringify(schemaResult);
 const menuLog=v=>'PRODUCTION_LINE_MENU_RESULT '+JSON.stringify(menuResult(v));
 for(const fault of ['none','mixed-mode','wrong-actor','old-permit','missing-publication','missing-cron','same-record','changed-ref','wrong-sha','wrong-job','bad-log','wrong-catalog','duplicate-log','expired','edited','log-redirect','revoked']){
  let time=now,calls=0,logs=0,revoked=false;
  const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId),entry_public_update:'true',entry_line_catalog:'none',...Object.fromEntries(modes.map(k=>[k,'false']))},ref:'main'};
  if(fault==='mixed-mode')event.inputs.ordinary_public_update='true';
  const record=(id,body,at)=>({id,issue_url:'https://api.github.com/repos/'+repo+'/issues/731',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:at,updated_at:at,body:JSON.stringify(body)});
  const run=(id,wf,file,complete)=>({id,workflow_id:wf,run_number:complete?59:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:file,status:complete?'completed':'in_progress',conclusion:complete?'success':null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:stamp(complete?-20000:-1000),updated_at:stamp(-10000)});
  const records=new Map([
   ['/issues/comments/'+permitId,record(permitId,{kind:fault==='old-permit'?'zs-prod-ordinary-public-nr-retain-permit-v1':'zs-prod-entry-public-permit-v1',approvalRecord:approvalId,publicationRecord:fault==='same-record'?approvalId:pubId,cronRecord:cronId,...scope,validUntil:stamp(fault==='expired'?-1:60000)},stamp(-2000))],
   ['/issues/comments/'+approvalId,record(approvalId,{kind:'zs-prod-entry-upload-approval-v1',...scope},stamp(-4000))],
   ['/issues/comments/'+pubId,record(pubId,{kind:fault==='missing-publication'?'zs-prod-entry-upload-approval-v1':'zs-prod-entry-publication-approval-v1',...scope},stamp(-3000))],
   ['/issues/comments/'+cronId,record(cronId,{kind:fault==='missing-cron'?'zs-prod-entry-upload-approval-v1':'zs-prod-entry-cron-approval-v1',...scope},stamp(-3000))],
   ['/actions/runs/'+runId,run(runId,442113753,workflow,false)],
   ['/branches/production',{commit:{sha:fault==='changed-ref'?'0'.repeat(40):scope.previousProductionRevision},protected:true}]
  ]),jobLogs=new Map();
  for(const kind of [0,14,15]){
   const n=kind===0?'schema':'menu'+kind,rid=scope[n+'RunId'],jid=scope[n+'JobId'],file=kind===0?schemaWorkflow:workflow,wf=kind===0?442091881:442113753;
   const item=run(rid,wf,file,true);if(fault==='wrong-sha'&&kind===14)item.head_sha='0'.repeat(40);records.set('/actions/runs/'+rid,item);
   records.set('/actions/jobs/'+jid,{id:jid,run_id:rid,head_sha:revision,name:fault==='wrong-job'&&kind===15?'offline':kind===0?'prepare_entry_schema':'prepare_line_menu',status:'completed',conclusion:'success',run_attempt:1});
   let log=kind===0?schemaLog:menuLog(kind);
   if(fault==='bad-log'&&kind===0)log=log.replace('"objectsAfter":253','"objectsAfter":252');
   if(fault==='wrong-catalog'&&kind===15)log=log.replace(scope.menu15Digest,'3'.repeat(64));
   if(fault==='duplicate-log'&&kind===14)log+='\n'+log;
   jobLogs.set(jid,log);
  }
  if(fault==='edited')records.get('/issues/comments/'+pubId).updated_at=stamp(-1000);
  const fetcher=async(url,o)=>{
   calls++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
   if(url.startsWith('https://fixture.actions.githubusercontent.com/')){assert.equal(o.headers,undefined);logs++;return new Response(jobLogs.get(Number(new URL(url).pathname.slice(1))));}
   assert.ok(url.startsWith('https://api.github.com/repos/'+repo));assert.equal(o.headers.authorization,'Bearer '+authEnv.GITHUB_TOKEN);
   const k=url.slice(('https://api.github.com/repos/'+repo).length),m=/^\/actions\/jobs\/(\d+)\/logs$/.exec(k);
   if(m)return new Response(null,{status:302,headers:{location:fault==='log-redirect'?'https://wrong.invalid/'+m[1]:'https://fixture.actions.githubusercontent.com/'+m[1]}});
   assert.ok(records.has(k),k);
   const result=records.get(k);if(revoked&&k==='/issues/comments/'+pubId)return Response.json({...result,updated_at:stamp(1)});
   return Response.json(result);
  };
  const opts={env:fault==='wrong-actor'?{...authEnv,GITHUB_ACTOR_ID:'1'}:authEnv,event,proveMain:async x=>x===revision,fetcher,clock:()=>time};
  if(['mixed-mode','wrong-actor'].includes(fault)){await assert.rejects(()=>api.entryPublicAuthorization(opts));assert.equal(calls,0);continue;}
  const auth=await api.entryPublicAuthorization(opts);
  assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);
  if(['none','revoked'].includes(fault)){
   assert.equal(await auth(),true);assert.equal(logs,3);
   await assert.rejects(()=>api.runAuthorizedPublicOrdinaryCandidate({env:authEnv,authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('OLD_RUNNER_MUST_NOT_CALL')}}),/PUBLIC_RUNNER_NOT_ACTIVE/);
   if(fault==='revoked'){revoked=true;await assert.rejects(auth);await assert.rejects(auth);}
   else{
    assert.equal(await auth(),true);assert.equal(logs,3);
    await assert.rejects(()=>api.runAuthorizedEntryPublicCandidate({env:{...authEnv,ZS_APP_PROD_ACCOUNT_ID:'invalid'},authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('NO_PROVIDER')}}),/PUBLIC_CONFIG/);
    await assert.rejects(()=>api.runAuthorizedEntryPublicCandidate({env:authEnv,authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('NO_PROVIDER')}}),/ORDINARY_RUN_CONSUMED/);
   }
  }else{await assert.rejects(auth);await assert.rejects(auth);}
 }
 console.log('PRODUCTION_ENTRY_PUBLIC_AUTH_FIXTURE: distinct immutable upload/publication permits, exact successful D1/V14/V15 run and log, old/mixed/replay/expiry/drift denial PASS');
}
async function entryResume57AuthRegression(){
 const api=mod.exports,repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',schemaWorkflow='.github/workflows/app-native-production-last-access-schema.yml',runId=9910058,runNumber=58;
 const scope=api.entryResume57Scope(revision,runNumber),old=api.entryPublicScope(scope.sourceRevision,57,scope),time=Date.parse('2026-12-13T19:25:00Z');
 const stamp=n=>new Date(time+n).toISOString(),modes=['ordinary_public_update','ordinary_closed_update','initial_release_surface','initial_release_line_cutover','initial_developer_reserve','apac_data_migration','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
 const ids=[9910059,9910060,9910061,9910062],oldIds=[7678450331,7678447943,7678448880,7678449581],base='https://api.github.com/repos/'+repo;
 const record=(id,body,at)=>({id,issue_url:base+'/issues/731',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:at,updated_at:at,body:JSON.stringify(body)});
 const oldRecords=[
  record(oldIds[0],{kind:'zs-prod-entry-public-permit-v1',approvalRecord:oldIds[1],publicationRecord:oldIds[2],cronRecord:oldIds[3],...old,validUntil:'2026-12-13T19:58:00.000Z'},'2026-12-13T19:07:29Z'),
  record(oldIds[1],{kind:'zs-prod-entry-upload-approval-v1',...old},'2026-12-13T19:07:20Z'),
  record(oldIds[2],{kind:'zs-prod-entry-publication-approval-v1',...old},'2026-12-13T19:07:24Z'),
  record(oldIds[3],{kind:'zs-prod-entry-cron-approval-v1',...old},'2026-12-13T19:07:26Z')];
 const digest=rs=>hash(JSON.stringify(rs.flatMap(c=>[c.body,c.created_at])));
 assert.equal(digest(oldRecords),scope.sourceOwnerRecordsDigest);
 const line=(n,v)=>'PRODUCTION_NORMAL_EXECUTION_PHASE '+n+' ***'+JSON.stringify(v).slice(1,-1)+'***';
 const intent={sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,intentAt:scope.sourceUploadIntentAt};
 const pkg={revision:scope.sourceRevision,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,bytes:scope.sourcePackageBytes};
 const sourceLog=[
  line('ENTRY_PUBLIC_AUTHORIZED_INTENT',{revision:scope.sourceRevision,runId:scope.sourceRunId,runNumber:57,permitId:oldIds[0],approvalId:oldIds[1],publicationId:oldIds[2],cronId:oldIds[3],ownerRecordsDigest:scope.sourceOwnerRecordsDigest}),
  line('PUBLIC_PACKAGE_VERIFIED',pkg),line('PUBLIC_UPLOAD_INTENT',intent),line('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:scope.createdVersionHash}),
  line('MUTATION_RATE_SHAPE',{state:'service-only',checks:[{remaining:179999,resetSeconds:0,quota:180000,windowSeconds:300,requiredReserve:2,reasons:['reset-not-positive']}]}),
  line('PUBLIC_STOP_NO_RETRY',{phase:'UPLOAD',mutationAttempts:1,retryAllowed:false}),'PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE'].join('\n');
 const run=(id,wf,file,rev,n,conclusion,created,updated)=>({id,workflow_id:wf,run_number:n,run_attempt:1,head_sha:rev,head_branch:'main',event:'workflow_dispatch',path:file,status:conclusion?'completed':'in_progress',conclusion,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:created,updated_at:updated});
 const job=(id,rid,rev,name,conclusion,started,completed)=>({id,run_id:rid,head_sha:rev,name,status:'completed',conclusion,run_attempt:1,started_at:started,completed_at:completed});
 const authEnv={...env,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(ids[0]),entry_public_update:'true',entry_line_catalog:'none',...Object.fromEntries(modes.map(k=>[k,'false']))},ref:'main'};
 assert.throws(()=>api.entryResume57Scope(scope.sourceRevision,58));
 assert.throws(()=>api.entryResume57Scope(revision,57));
 assert.throws(()=>api.entryResume57Scope(revision,59));
 const currentRecords=[
  record(ids[0],{kind:'zs-prod-entry-resume57-permit-v1',approvalRecord:ids[1],publicationRecord:ids[2],cronRecord:ids[3],...scope,validUntil:stamp(60000)},stamp(-2000)),
  record(ids[1],{kind:'zs-prod-entry-resume57-readback-approval-v1',...scope},stamp(-5000)),
  record(ids[2],{kind:'zs-prod-entry-resume57-deploy-approval-v1',...scope},stamp(-4000)),
  record(ids[3],{kind:'zs-prod-entry-resume57-cron-approval-v1',...scope},stamp(-3000))];
 const schemaResult={state:'entry-schema-verified',version:13,tables:87,objectsBefore:178,objectsAfter:253,ddlBatches:1,accountingAuditPreserved:true,friendshipAndTicketJournalPreserved:true,bookmarkVerified:true,publicationAllowed:false,workerInvocations:0,deploymentPosts:0,retryAllowed:false};
 const menuResult=v=>({state:'entry-line-catalog-verified-not-public',catalogVersion:v,created:24,reused:0,aliasesCreated:24,mutationCount:72,catalogDigest:scope['menu'+v+'Digest'],images:6,imageGroupDigests:Object.fromEntries(Array.from({length:6},(_,i)=>['group'+i,String(i+1).repeat(64)])),linked:0,defaultChanged:false,webhookChanged:false,tokenIssues:1,cloudflareCalls:0,publicationAllowed:false,deploymentAllowed:false,retryAllowed:false});
 for(const fault of ['none','bad-ack','bad-rate','deploy-intent','old-owner-edit','wrong-preparation','old-approval','wrong-permit','source-success']){
  const records=new Map(),logs=new Map();
  for(const c of [...oldRecords,...currentRecords])records.set('/issues/comments/'+c.id,JSON.parse(JSON.stringify(c)));
  records.set('/branches/production',{commit:{sha:scope.previousProductionRevision},protected:true});
  records.set('/actions/runs/'+runId,run(runId,442113753,workflow,revision,runNumber,null,stamp(-1000),stamp(0)));
  records.set('/actions/runs/'+scope.sourceRunId,run(scope.sourceRunId,442113753,workflow,scope.sourceRevision,57,fault==='source-success'?'success':'failure','2026-12-13T19:09:00Z','2026-12-13T19:13:50Z'));
  records.set('/actions/jobs/'+scope.sourceJobId,job(scope.sourceJobId,scope.sourceRunId,scope.sourceRevision,'deploy_closed','failure','2026-12-13T19:12:00Z','2026-12-13T19:13:49Z'));
  let log=sourceLog;
  if(fault==='bad-ack')log=log.replace(scope.createdVersionHash,'0'.repeat(64));
  if(fault==='bad-rate')log=log.replace('"resetSeconds":0','"resetSeconds":1');
  if(fault==='deploy-intent')log+='\n'+line('PUBLIC_DEPLOY_INTENT',intent);
  logs.set(scope.sourceJobId,log);
  if(fault==='old-owner-edit')records.get('/issues/comments/'+oldIds[1]).updated_at=stamp(-10000);
  if(fault==='old-approval')records.get('/issues/comments/'+ids[2]).body=oldRecords[2].body;
  if(fault==='wrong-permit')records.get('/issues/comments/'+ids[0]).body=currentRecords[0].body.replace(scope.createdVersionHash,'0'.repeat(64));
  for(const k of [0,14,15]){
   const n=k===0?'schema':'menu'+k,rid=scope[n+'RunId'],jid=scope[n+'JobId'],rev=fault==='wrong-preparation'&&k===15?revision:scope.sourceRevision;
   records.set('/actions/runs/'+rid,run(rid,k===0?442091881:442113753,k===0?schemaWorkflow:workflow,rev,k===0?74:k===14?55:56,'success','2026-12-13T18:00:00Z','2026-12-13T19:05:56Z'));
   records.set('/actions/jobs/'+jid,job(jid,rid,rev,k===0?'prepare_entry_schema':'prepare_line_menu','success','2026-12-13T18:01:00Z','2026-12-13T19:05:55Z'));
   logs.set(jid,k===0?'PRODUCTION_ENTRY_SCHEMA_PHASE DDL_INTENT '+JSON.stringify({statements:78,planDigest:scope.entryPlanDigest})+'\nPRODUCTION_ENTRY_SCHEMA_RESULT '+JSON.stringify(schemaResult):'PRODUCTION_LINE_MENU_RESULT '+JSON.stringify(menuResult(k)));
  }
  const fetcher=async(url,o)=>{
   assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
   if(url.startsWith('https://fixture.actions.githubusercontent.com/')){assert.equal(o.headers,undefined);return new Response(logs.get(Number(new URL(url).pathname.slice(1))))}
   assert.ok(url.startsWith(base));assert.equal(o.headers.authorization,'Bearer '+authEnv.GITHUB_TOKEN);
   const k=url.slice(base.length),m=/^\/actions\/jobs\/(\d+)\/logs$/.exec(k);
   if(m)return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/'+m[1]}});
   assert.ok(records.has(k),k);return Response.json(records.get(k));
  };
  const auth=await api.entryPublicAuthorization({env:authEnv,event,proveMain:async x=>x===revision,fetcher,clock:()=>time});
  if(fault!=='none'){await assert.rejects(auth);await assert.rejects(auth);continue}
  assert.equal(await auth(),true);
  const pin=api.fixtureEntryPublicClaim(auth);assert.equal(pin.resume57.uploadAckHash,scope.createdVersionHash);assert.equal(pin.sourceLogDigest,hash(sourceLog));
  assert.throws(()=>api.fixtureEntryPublicClaim(auth));
  const m={revision:scope.sourceRevision,sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest};
  await assert.rejects(()=>api.fixtureEntryPublicMutation(auth,'UPLOAD',m));
  await assert.rejects(()=>api.fixtureEntryPublicMutation(auth,'DEPLOY',{...m,revision}));
  assert.equal(await api.fixtureEntryPublicMutation(auth,'DEPLOY',m),true);
  await assert.rejects(()=>api.fixtureEntryPublicMutation(auth,'DEPLOY',m));
  assert.equal(await api.fixtureEntryPublicMutation(auth,'CRON',m),true);
  await assert.rejects(()=>api.fixtureEntryPublicMutation(auth,'CRON',m));
  const depHash='a'.repeat(64),resumeLog=[
   line('ENTRY_RESUME57_AUTHORIZED_INTENT',{revision,runId,runNumber,permitId:ids[0],approvalId:ids[1],publicationId:ids[2],cronId:ids[3],ownerRecordsDigest:digest(currentRecords),sourceRevision:scope.sourceRevision,sourceLogDigest:hash(sourceLog)}),
   line('PUBLIC_PACKAGE_VERIFIED',pkg),line('PUBLIC_EXISTING_VERSION_VERIFIED',{versionHash:scope.createdVersionHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest}),
   line('PUBLIC_DEPLOY_INTENT',{...intent,intentAt:time+100}),line('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:depHash}),
   line('ENTRY_CODE_ACTIVATION_VERIFIED',{versionHash:scope.createdVersionHash,deploymentHash:depHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,cronConfigured:false}),
   line('ENTRY_CRON_INTENT',{versionHash:scope.createdVersionHash,deploymentHash:depHash,cronCount:3,intentAt:time+1000}),line('ENTRY_CRON_ACK_NOT_FINAL',{cronCount:3}),
   'PRODUCTION_ENTRY_PUBLIC_RESULT '+JSON.stringify({state:'entry-code-and-cron-update-verified',revision:scope.sourceRevision,executionRevision:revision,recoveredExistingVersion:true,versionHash:scope.createdVersionHash,deploymentHash:depHash,packageDigest:scope.sourcePackageDigest,assetDigest:scope.assetDigest,cronConfigured:true,cronCount:3,healthVerified:true,unauthenticatedRefused:true,configurationWrites:1,deploymentPosts:1,versionUploads:0,rowsWritten:0,retryAllowed:false})].join('\n');
  const opts={startedAt:time,endedAt:time+2000,sourceConclusion:'success',resumeWitness:pin.resume57,executionRevision:revision};
  const v=api.verifyEntryRecoveryStopLog(resumeLog,old,opts);assert.equal(v.uploadAckHash,scope.createdVersionHash);assert.equal(v.deployAckHash,depHash);
  assert.throws(()=>api.verifyEntryRecoveryStopLog(resumeLog,old,{...opts,resumeWitness:null}));
  assert.throws(()=>api.verifyEntryRecoveryStopLog(resumeLog+'\n'+line('PUBLIC_UPLOAD_INTENT',intent),old,opts));
  assert.throws(()=>api.verifyEntryRecoveryStopLog(resumeLog.replace('"versionUploads":0','"versionUploads":1'),old,opts));
  // Exercise the actual combined historical read/owner validation too.
  const resumeJob=9910063;
  records.set('/actions/runs/'+runId,run(runId,442113753,workflow,revision,58,'success',stamp(-1000),stamp(3000)));
  records.set('/actions/jobs/'+resumeJob,job(resumeJob,runId,revision,'deploy_closed','success',stamp(0),stamp(2000)));
  logs.set(resumeJob,resumeLog);
  const combined=await api.readEntryRecoverySource({scope,sourceRunId:runId,sourceJobId:resumeJob,get:async p=>records.get(p),fetcher,token:authEnv.GITHUB_TOKEN,verifyHistoricalOwner:true,sourceConclusion:'success',resumeSource:true});
  assert.equal(combined.uploadAckHash,scope.createdVersionHash);assert.equal(combined.deployAckHash,depHash);assert.equal(combined.historicalOwnerRecordsVerified,true);assert.equal(combined.sourceOwnerRecordsDigest,digest(currentRecords));
  const rollbackScope=api.entryRecoveryScope(revision,59,{...scope,sourceRevision:revision,sourceApplicationRevision:scope.sourceRevision,sourceRunNumber:58,sourceRunId:runId,sourceJobId:resumeJob,sourceConclusion:'success',sourceLogDigest:hash(resumeLog),sourceOwnerRecordsDigest:digest(currentRecords),activeVersionHash:scope.createdVersionHash,activeDeploymentHash:depHash,cronCount:3});
  assert.equal(rollbackScope.sourceApplicationRevision,scope.sourceRevision);
  assert.throws(()=>api.entryRecoveryScope(revision,59,{...rollbackScope,sourceApplicationRevision:'0'.repeat(40)}));
 }
 console.log('PRODUCTION_ENTRY_RESUME57_AUTH_FIXTURE: exact historical masked ACK and owner provenance, same prepared revision, fresh #58 deploy/Cron-only permit, combined rollback witness PASS');
}
async function publicRunnerFixture(fault,recovering=false,entryMode=false){
 const connected=entryMode==='v14-update'||entryMode==='v14-rollback',rollback=entryMode==='v14-rollback';
 const retaining=entryMode==='retain'||connected,resume=entryMode==='resume',initial=entryMode===true||resume;
 const fixture=await ordinaryAuthFixture(retaining?'public-entry-retain':'public-runner');
 let {auth,authEnv,githubFetcher,proveMain}=fixture;
 const {scope}=fixture;
 let api=mod.exports;
 if(connected){
  const appPins={applicationRevision:revision,...Object.fromEntries(['priorRevision','priorVersionHash','priorDeploymentHash','priorPackageDigest','assetDigest','activeNumber','versionCount','deploymentCount','priorTagPrefix'].map(k=>[k,scope[k]])),previousProductionRevision:'a'.repeat(40)};
  const executor='f'.repeat(40),rollbackSource={sourceRunId:90000201,sourceJobId:90000202,sourceConclusion:fault==='source-failed'?'failure':'success',sourceExecutionRevision:'e'.repeat(40),
   sourceVersionHash:versionHash(publicNextId),sourceDeploymentHash:deploymentCommitment(publicNewDeployment),sourcePackageDigest:entryFixturePack.digest};
  const isolated=new Module(filename,module);isolated.filename=filename;isolated.paths=mod.paths;isolated.require=mod.require;
  const original=fs.readFileSync(filename,'utf8'),pinPattern=/const offlineV14MatchPins=Object\.freeze\(\{[\s\S]*?\n\}\);/;
  assert.match(original,pinPattern);
  isolated._compile(original.replace(pinPattern,'const offlineV14MatchPins=Object.freeze('+JSON.stringify(appPins)+');'),filename);
  api=isolated.exports;
  const controls=require('./fixture-production-v14-match-preparation.cjs').controls;
  const {options}=controls({...appPins,revision:executor},rollback?'rollback':'update',()=>now,fault,rollback?rollbackSource:{},true);
  proveMain=options.proveMain;githubFetcher=options.fetcher;
  authEnv={...authEnv,...options.env};
  auth=await api.connectedV14MatchAuthorization({...options,env:authEnv});
 }
 const recoveryRevision='e'.repeat(40),baseline=entryMode?[...publicOldBindings,{name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'}].sort((a,b)=>a.name.localeCompare(b.name)):publicOldBindings;
 const flags=require('../scripts/app-native-production-normal-package.cjs').offlineEntryReleaseConnectionPlan(publicTargetInput,{messagingBotId:subject,linkedBotId:subject}).entryFlags;
 const oldBindings=retaining?[...baseline.filter(b=>!Object.hasOwn(flags,b.name)),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name)):baseline;
 const newBindings=entryMode?[...oldBindings.filter(b=>!Object.hasOwn(flags,b.name)).map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:resume?recoveryRevision:revision}:b),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name)):recovering?publicOldBindings.map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:recoveryRevision}:b).concat({name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'}).sort((a,b)=>a.name.localeCompare(b.name)):publicNewBindings;
 if(recovering)mod.exports.fixturePublicRecoveryAuthority(auth,{...scope,nrRefreshTransition:'enable',nrRecovery:{revision:recoveryRevision,versionHash:versionHash(publicNextId),packageDigest:hash(source),assetDigest:pack.pdf.digest,bytes:Buffer.byteLength(source),from:now-1000,until:now}});
 const resumeWitness={revision:recoveryRevision,packageDigest:entryFixturePack.digest,assetDigest:entryFixturePack.pdf.digest,priorVersionHash:scope.priorVersionHash,priorDeploymentHash:scope.priorDeploymentHash,uploadIntentAt:now-1000,uploadAckHash:versionHash(publicNextId),deployIntentAt:null,deployAckHash:null,cronIntentAt:null,packageBytes:entryFixturePack.bytes,historicalOwnerRecordsVerified:true,sourceIntentVerified:true,sourceJobVerified:true,sourceConclusion:'failure',sourceRunEndedAt:now,sourceRunId:101,sourceJobId:102,sourceLogDigest:'1'.repeat(64),sourceOwnerRecordsDigest:'2'.repeat(64)};
 const resumeScope={sourceRevision:recoveryRevision,sourcePackageDigest:entryFixturePack.digest,sourcePackageBytes:entryFixturePack.bytes,createdVersionHash:resumeWitness.uploadAckHash,operation:'activate-acknowledged-entry-version-only',sourceRunId:101,sourceJobId:102,sourceLogDigest:resumeWitness.sourceLogDigest,sourceOwnerRecordsDigest:resumeWitness.sourceOwnerRecordsDigest,resume57:resumeWitness};
 const phases=[];if(initial)mod.exports.fixtureEntryPublicAuthority(auth,{...scope,nrRefreshTransition:'retain',...(resume?resumeScope:{})},async(phase,w)=>{phases.push(phase);assert.equal(w.packageDigest,entryFixturePack.digest);if(resume){assert.notEqual(phase,'UPLOAD');assert.equal(w.revision,recoveryRevision)}return !(fault==='deny-publication'&&phase==='DEPLOY'||fault==='deny-cron'&&phase==='CRON')});
 let uploaded=recovering||resume||rollback,deployed=rollback,restored=false,cronAdded=retaining,nextTag=resume||rollback?'zs-entry-offline-'+hash(entryFixturePack.digest+'\n'+pack.pdf.digest+'\n'+bindingDigest(newBindings)).slice(0,40):recovering?'zs-public-update-'+hash(hash(source)+'\n'+pack.pdf.digest+'\n'+bindingDigest(newBindings)).slice(0,40):null;const writes=[],sqls=[],probes=[],calls=[];
 const w={id:workerId,name:spec.worker,deployed_on:date,subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false};
 const schemaPlan=entryMode?require('../scripts/app-native-production-entry-schema.cjs').productionEntrySchemaPlan():require('../scripts/app-native-production-receipt-schema.cjs').productionReceiptSchemaPlan();
 const nextModule=entryMode?entryReleaseModuleName:initialReleaseModuleName,priorTag=entryMode?(retaining?'zs-entry-offline-':'zs-apac-title-')+hash(publicPriorDigest+'\n'+pack.pdf.digest+'\n'+bindingDigest(oldBindings)).slice(0,40):publicPriorTag;
 const priorNumber=retaining?14:9,nextNumber=priorNumber+1,priorModule=retaining?entryReleaseModuleName:initialReleaseModuleName;
 const earlierId=i=>i===0?publicPriorId:retaining?(200+i).toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa':id(9-i);
 const history=retaining?[publicHistory[0],...Array.from({length:11},(_,i)=>({id:(300+i).toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',strategy:'percentage',versions:[{version_id:earlierId(i+1),percentage:100}],created_on:new Date(now-(i+2)*1000).toISOString()}))]:publicHistory;
 const sourceDate=new Date(now-650).toISOString(),createdDate=new Date(now-750).toISOString(),rollbackId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
 const ver=(isNext)=>({id:isNext?publicNextId:publicPriorId,number:isNext?nextNumber:priorNumber,urls:[],created_on:isNext?(rollback?createdDate:date):new Date(now-2000).toISOString(),main_module:isNext?nextModule:priorModule,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':isNext?nextTag:priorTag},modules:[{name:isNext?nextModule:priorModule,content_type:'application/javascript+module',content_base64:Buffer.from(isNext?(resume&&fault==='resume-digest'?source+' altered':source):publicPriorCode).toString('base64')}],assets:{config:pdfConfig},resources:{bindings:isNext?newBindings:oldBindings}});
 const vs=()=>page([...(uploaded?[{id:publicNextId,number:nextNumber,urls:[]}]:[]),...Array.from({length:priorNumber-1},(_,i)=>({id:earlierId(i),number:priorNumber-i,urls:[]}))]);
 const ds=()=>envelope({deployments:[...(restored&&fault!=='rollback-readback'?[{id:rollbackId,strategy:'percentage',versions:[{version_id:publicPriorId,percentage:100}],created_on:date}]:[]),...(deployed?[{id:publicNewDeployment,strategy:'percentage',versions:[{version_id:publicNextId,percentage:100}],created_on:rollback?sourceDate:date}]:[]),...history]});
 const fetcher=async(url,o)=>{
  calls.push(url);assert.equal(o.redirect,'manual');
  if(url.startsWith(spec.origin+'/')){
   assert.equal(o.method,'GET');assert.equal(o.headers.authorization,undefined);probes.push(url);
   if(url.endsWith('/health'))return response({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:!(fault==='health'&&deployed)});
   assert.equal(url,spec.origin+'/d1-app/v1/auth/session');return response({ok:false,error:'unauthorized'},401);
  }
  if(url==='https://api.cloudflare.com/client/v4/graphql'){
   assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ANALYTICS_TOKEN);assert.equal(o.method,'POST');
   const q=JSON.parse(o.body).query;
   return response({data:{viewer:{accounts:[q.includes('EntryQuota')?{d1AnalyticsAdaptiveGroups:fault==='quota'?[]:[{dimensions:{date:day},sum:{rowsRead:2953,rowsWritten:37}}]}:{workersInvocationsAdaptive:[{sum:{requests:42}}]}]}}});
  }
  if(url.includes('/zones?')){assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ZONE_READ_TOKEN);return response(page([]))}
  assert.ok(url.startsWith(root));assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_BOOTSTRAP_TOKEN);
  const p=url.slice(root.length);
  if(o.method==='GET'){
   if(p==='workers/workers?page=1&per_page=100')return response(page([w]));
   if(p===wp)return response(envelope(w));
   if(p==='d1/database?page=1&per_page=100')return response(page([{name:spec.database,uuid:apacFixturePins.sourceDb},{name:spec.database+'-apac',uuid:apacFixturePins.database}]));
   if(p===wp+'/versions?page=1&per_page=100')return response(vs());
   if(p===sp+'/deployments?page=1&per_page=100')return response(ds());
   if(p===wp+'/versions/'+publicPriorId+'?include=modules'||p===sp+'/versions/'+publicPriorId)return response(envelope(ver(false)));
   if(uploaded&&(p===wp+'/versions/'+publicNextId+'?include=modules'||p===sp+'/versions/'+publicNextId))return response(envelope(ver(true)));
   if(p===sp+'/subdomain')return response(envelope({enabled:true,previews_enabled:false}));
   if(p==='workers/domains?service='+spec.worker)return response(envelope([]));
   if(p===sp+'/schedules')return response(envelope({schedules:fault==='drift'&&uploaded?[]:[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'},...(cronAdded?[{cron:fault==='cron-drift'?'* * * * *':'*/5 * * * *'}]:[])]}));
   if(p==='workers/scripts')return response(envelope([{id:spec.worker}]));
   if(p==='pages/projects?page=1&per_page=10')return response(page([]));
   if(p===sp+'/settings')return response(envelope({bindings:uploaded&&!restored?newBindings:oldBindings}));
   if(p===sp+'/secrets')return response(envelope(oldBindings.filter(b=>b.type==='secret_text')));
   throw Error('unexpected GET '+p);
  }
  if(p===sp+'/schedules'&&initial){assert.equal(o.method,'PUT');assert.equal(deployed,true);assert.equal(cronAdded,false);writes.push('cron');const schedules=JSON.parse(o.body);assert.deepEqual(schedules,[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'},{cron:'*/5 * * * *'}]);cronAdded=true;if(fault==='unknown-cron')throw Error('fixture unknown');return response(envelope({schedules:fault==='cron-ack'?schedules.slice(0,2):schedules}));}
  assert.equal(o.method,'POST');
  if(p==='d1/database/'+apacFixturePins.database+'/query'){
   assert.deepEqual(JSON.parse(o.body),{batch:[schemaPlan.query]});sqls.push(p);
   return response({success:true,errors:[],result:[{success:true,results:fault==='receipt-schema'?schemaPlan.before:schemaPlan.objects,meta:{rows_read:264,rows_written:0}}]});
  }
  if(p===sp+'/versions?bindings_inherit=strict'){
   assert.equal(recovering,false);assert.equal(resume,false);assert.equal(uploaded,false);assert.equal(deployed,false);writes.push('upload');
   const metadata=JSON.parse(await o.body.get('metadata').text());
   assert.equal(metadata.keep_assets,true);assert.equal(metadata.bindings.find(b=>b.name==='APP_NATIVE_BFF_DB').id,apacFixturePins.database);
   assert.equal(metadata.bindings.filter(b=>b.type==='inherit').length,7);
   assert.equal(metadata.main_module,nextModule);assert.equal(await o.body.get(nextModule).text(),source);
   nextTag=metadata.annotations['workers/tag'];uploaded=true;
   if(fault==='unknown-upload')throw Error('fixture unknown');
   return response(envelope({id:publicNextId,number:nextNumber}),201);
  }
  if(p===sp+'/deployments'){
   if(rollback){
    assert.equal(restored,false);assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:publicPriorId,percentage:100}]});
    restored=true;writes.push('rollback');
    if(fault==='unknown-rollback')throw Error('fixture unknown');
    return response(envelope({id:rollbackId}),201);
   }
   assert.equal(uploaded,true);assert.equal(deployed,false);writes.push('deploy');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:publicNextId,percentage:100}]});deployed=true;
   if(fault==='unknown-deploy')throw Error('fixture unknown');
   return response(envelope({id:publicNewDeployment}),201);
  }
  throw Error('unexpected mutation '+p);
 };
 const run=()=>(initial?api.runAuthorizedEntryPublicCandidate:api.runAuthorizedPublicOrdinaryCandidate)({env:fault==='receipt-protocol'?{...authEnv,ZS_APP_PROD_KEY_SEED:'x'.repeat(64)}:authEnv,authorize:auth,proveMain,fetcher,githubFetcher,clock:()=>now});
 if(connected){
  if(!fault||fault==='source-failed'){
   const r=await run();
   assert.equal(r.activeVersion,rollback?14:15);
   assert.equal(r.healthVerified,true);assert.equal(r.configurationWrites,0);assert.equal(r.rowsWritten,0);
   assert.equal(r.cronCount,3);assert.equal(r.versionUploads,rollback?0:1);assert.equal(r.deploymentPosts,1);
   assert.equal(r.executionRevision,authEnv.GITHUB_SHA);
  }else await assert.rejects(run);
  const expected=rollback?(!fault||['source-failed','unknown-rollback','rollback-readback'].includes(fault)?['rollback']:[]):
   (!fault||fault==='unknown-deploy'?['upload','deploy']:fault==='unknown-upload'?['upload']:[]);
  assert.deepEqual(writes,expected,entryMode+'/'+fault);
  const count=calls.length;await assert.rejects(run);assert.equal(calls.length,count);
  return;
 }
 if(fault==='receipt-protocol')await assert.rejects(run,/FIXTURE_RECEIPT_PROTOCOL_UNAVAILABLE/);else if(fault)await assert.rejects(run);else{
  const r=await run();assert.equal(r.state,retaining?'entry-ordinary-code-update-verified':initial?'entry-code-and-cron-update-verified':'public-code-update-verified');if(initial){assert.equal(r.cronConfigured,true);assert.equal(r.scheduledExecutionVerified,false);assert.equal(r.activationEvidence,undefined);assert.deepEqual(phases,resume?['DEPLOY','CRON']:['UPLOAD','DEPLOY','CRON']);assert.ok(r.apiCalls<=100);}assert.equal(r.activeVersion,nextNumber);if(retaining){assert.equal(r.cronCount,3);assert.equal(r.nrRefreshEnabled,true);assert.equal(r.cronConfigured,true);}assert.equal(r.healthVerified,true);assert.equal(r.rowsWritten,0);assert.equal(r.configurationWrites,initial?1:0);assert.equal(r.rowsRead,resume?792:initial?1056:recovering?528:792);assert.equal(r.versionUploads,recovering||resume?0:1);if(resume){assert.equal(r.revision,recoveryRevision);assert.equal(r.executionRevision,revision);assert.equal(r.recoveredExistingVersion,true);}if(recovering){assert.equal(r.nrRefreshEnabled,true);assert.equal(r.revision,recoveryRevision);assert.equal(r.executionRevision,revision);}assert.equal(r.apiCalls,calls.length-probes.length);assert.equal(probes.length,4);assert.equal(sqls.length,resume?3:initial?4:recovering?2:3);
 }
 assert.deepEqual(writes,resume?(['quota','drift','receipt-protocol','receipt-schema','resume-digest','deny-publication'].includes(fault)?[]:[null,'unknown-cron','cron-ack','cron-drift'].includes(fault)?['deploy','cron']:['deploy']):recovering?(['quota','drift','receipt-protocol','receipt-schema'].includes(fault)?[]:['deploy']):['quota','receipt-protocol','receipt-schema'].includes(fault)?[]:fault==='drift'||fault==='unknown-upload'||fault==='deny-publication'?['upload']:initial&&[null,'unknown-cron','cron-ack','cron-drift'].includes(fault)?['upload','deploy','cron']:['upload','deploy']);
 if(fault==='receipt-protocol')assert.equal(sqls.length,0);
 if(fault==='receipt-schema')assert.equal(sqls.length,1);
 const count=calls.length;await assert.rejects(run,/ORDINARY_RUN_CONSUMED/);assert.equal(calls.length,count);
}



 // Retained #1121 transport fixture. Only the test module's fixed source
 // pins, already-claimed authority and metadata/compiler boundaries are
 // substituted. Real provider fences, quotas, schema, sample catalogue,
 // inventory, readbacks, health and one-shot transport remain active.
 async function retained1121RunnerFixture(rollback,fault){
  const {pins:actual}=require('../scripts/app-native-production-1121-readback.cjs');
  const {entry1121ModuleName,offlineEntryReleaseConnectionPlan}=require('../scripts/app-native-production-normal-package.cjs');
  const {proposeV16BindingDelta,sampleCatalogQuery}=require('../scripts/app-native-production-1121.cjs');
  const {productionEntrySchemaPlan}=require('../scripts/app-native-production-entry-schema.cjs');
  const {retained1121Audit}=require('../scripts/app-native-production-normal-deployment.cjs');
  const execRev='f'.repeat(40),recoveryAt=Date.parse('2026-12-15T19:35:00Z'),priorId=publicPriorId,nextId=publicNextId,activeDeployment=publicHistory[0].id,forwardDeployment=publicNewDeployment,rollbackDeployment='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
  const late=rollback&&['late','late-missing','late-drift'].includes(fault);
  let time=late?Date.parse(actual.activationAt)+120000:Date.parse('2026-12-15T19:40:00Z'),switched=rollback,restored=false,authorized=0,claimCount=0;
  const iso=n=>new Date(n).toISOString(),versionId=n=>n===16?nextId:n===15?priorId:(200+15-n).toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const flags=offlineEntryReleaseConnectionPlan(publicTargetInput,{messagingBotId:subject,linkedBotId:subject}).entryFlags;
  const baseline=publicOldBindings.concat({name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'});
  const oldBindings=[...baseline.filter(b=>!Object.hasOwn(flags,b.name)),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name));
  const delta=proposeV16BindingDelta(oldBindings,publicPriorRevision,revision,actual.activationAt),newBindings=oldBindings.filter(b=>b.name!=='ZS_APP_PRODUCTION_REVISION').concat(delta.changes).sort((a,b)=>a.name.localeCompare(b.name));
  const sourcePins={...actual,applicationRevision:revision,priorRevision:publicPriorRevision,priorVersionHash:versionHash(priorId),priorDeploymentHash:deploymentCommitment(activeDeployment),createdVersionHash:versionHash(nextId),priorPackageDigest:publicPriorDigest,assetDigest:pack.pdf.digest,packageDigest:hash(source),packageBytes:Buffer.byteLength(source)};
  const oldDeps=Array.from({length:13},(_,i)=>({id:i===0?activeDeployment:(300+i).toString(16).padStart(8,'0')+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',strategy:'percentage',versions:[{version_id:versionId(15-i),percentage:100}],created_on:iso(actual.uploadIntentAt-100000-i*1000)}));
  const versionList=page(Array.from({length:15},(_,i)=>({id:versionId(16-i),number:16-i,urls:[]})));
  let deployAt=rollback?(late?Date.parse(actual.activationAt)+1000:recoveryAt+1000):null,restoreAt=null;
  const deployments=()=>envelope({deployments:[...(restored?[{id:rollbackDeployment,strategy:'percentage',versions:[{version_id:priorId,percentage:100}],created_on:iso(restoreAt)}]:[]),...(switched?[{id:forwardDeployment,strategy:'percentage',versions:[{version_id:nextId,percentage:100}],created_on:iso(deployAt)}]:[]),...oldDeps]});
  const view=isNext=>{
   const bindings=isNext?newBindings:oldBindings,main=isNext?entry1121ModuleName:entryReleaseModuleName,code=isNext?source:publicPriorCode;
   return {id:isNext?nextId:priorId,number:isNext?16:15,urls:[],created_on:iso(isNext?actual.uploadIntentAt+1000:actual.uploadIntentAt-100000),main_module:main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':'zs-entry-offline-'+hash(hash(code)+'\n'+pack.pdf.digest+'\n'+bindingDigest(bindings)).slice(0,40)},modules:[{name:main,content_type:'application/javascript+module',content_base64:Buffer.from(code).toString('base64')}],assets:{config:pdfConfig},resources:{bindings}};
  };
  const isoModule=new Module(filename,module);isoModule.filename=filename;isoModule.paths=mod.paths;
  isoModule.require=p=>p==='./app-native-production-1121-readback.cjs'?{...mod.require(p),pins:sourcePins}:mod.require(p);
  isoModule._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports.fixtureRetainedAuthority=(a,p,m)=>{let claimed=false;publicOrdinaryAuthorizations.set(a,{claim:()=>{if(claimed)fail("ORDINARY_RUN_CONSUMED");claimed=true;return p},mutation:m})};',filename);
  const api=isoModule.exports,fields=api.retained1121SourceFields(),auth=async()=>true;auth.assertLocal=()=>true;
  const scope={...sourcePins,...fields,...(rollback?{retainedApprovalId:900001,retainedPermitId:900002,sourceVersionHash:sourcePins.createdVersionHash,sourceDeploymentHash:deploymentCommitment(forwardDeployment),sourcePackageDigest:sourcePins.packageDigest}:{})};
  const grant={...sourcePins,connected:true,v14Operation:rollback?'v16_rollback':'v16_recover',revision:execRev,approvalScope:scope,runId:900003,approvalId:900004,permitId:900005,nrRefreshTransition:'retain',entryReleaseTransition:'retain',...(rollback?{sourceStartedAt:recoveryAt-1000,sourceIntentAt:recoveryAt,sourceEndedAt:recoveryAt+2000}:{})};
  if(late&&fault!=='late-missing'){
   grant.lateWitness=Object.freeze({deploymentHash:deploymentCommitment(forwardDeployment),versionHash:sourcePins.createdVersionHash,deployedAt:deployAt+(fault==='late-drift'?1:0),observedAt:time-3000,recordedAt:time-2000,approvedAt:time-1000,sourceEndedAt:grant.sourceEndedAt});
   scope.lateWitnessId=900006;
  }
  api.fixtureRetainedAuthority(auth,grant,async(phase,w)=>{authorized++;assert.equal(phase,'DEPLOY');assert.equal(w.createdVersionHash,sourcePins.createdVersionHash);return fault!=='deny'});
  const authEnv={...env,GITHUB_SHA:execRev,ZS_APP_PROD_EXPECTED_SHA:execRev},schemaPlan=productionEntrySchemaPlan();
  const worker={id:workerId,name:spec.worker,deployed_on:iso(actual.uploadIntentAt-100000),subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false};
  const posts=[],queries=[],probes=[],calls=[],reports=[];
  const fetcher=async(url,o)=>{
   calls.push(url);assert.equal(o.redirect,'manual');
   if(url.startsWith(spec.origin+'/')){
    assert.equal(o.method,'GET');assert.equal(o.headers.authorization,undefined);probes.push(url);
    if(url.endsWith('/health'))return response({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true});
    assert.equal(url,spec.origin+'/d1-app/v1/auth/session');return response({ok:false,error:'unauthorized'},401);
   }
   if(url==='https://api.cloudflare.com/client/v4/graphql'){
    assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ANALYTICS_TOKEN);
    const q=JSON.parse(o.body).query;
    return response({data:{viewer:{accounts:[q.includes('EntryQuota')?{d1AnalyticsAdaptiveGroups:fault==='quota'?[]:[{dimensions:{date:iso(time).slice(0,10)},sum:{rowsRead:2953,rowsWritten:37}}]}:{workersInvocationsAdaptive:[{sum:{requests:42}}]}]}}});
   }
   if(url.includes('/zones?')){assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ZONE_READ_TOKEN);return response(page([]))}
   assert.ok(url.startsWith(root));assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_BOOTSTRAP_TOKEN);const p=url.slice(root.length);
   if(o.method==='GET'){
    if(p==='workers/workers?page=1&per_page=100')return response(page([worker]));
    if(p===wp)return response(envelope(worker));
    if(p==='d1/database?page=1&per_page=100')return response(page([{name:spec.database,uuid:apacFixturePins.sourceDb},{name:spec.database+'-apac',uuid:apacFixturePins.database}]));
    if(p===wp+'/versions?page=1&per_page=100')return response(versionList);
    if(p===sp+'/deployments?page=1&per_page=100')return response(deployments());
    for(const isNext of [false,true])if(p===wp+'/versions/'+(isNext?nextId:priorId)+'?include=modules'||p===sp+'/versions/'+(isNext?nextId:priorId))return response(envelope(view(isNext)));
    if(p===sp+'/subdomain')return response(envelope(worker.subdomain));
    if(p==='workers/domains?service='+spec.worker)return response(envelope([]));
    if(p===sp+'/schedules')return response(envelope({schedules:['0 15 * * *','0-9 3 * * *','*/5 * * * *'].map(cron=>({cron}))}));
    if(p==='workers/scripts')return response(envelope([{id:spec.worker}]));
    if(p==='pages/projects?page=1&per_page=10')return response(page([]));
    if(p===sp+'/settings')return response(envelope({bindings:restored&&fault!=='rollback-settings'?oldBindings:newBindings}));
    if(p===sp+'/secrets')return response(envelope(oldBindings.filter(b=>b.type==='secret_text')));
    throw Error('unexpected retained GET '+p);
   }
   assert.equal(o.method,'POST');
   if(p==='d1/database/'+apacFixturePins.database+'/query'){
    const sample=!rollback&&!switched;
    assert.deepEqual(JSON.parse(o.body),{batch:[schemaPlan.query,...(sample?[sampleCatalogQuery]:[])]});queries.push(sample);
    return response({success:true,errors:[],result:[{success:true,results:schemaPlan.objects,meta:{rows_read:264,rows_written:0}},...(sample?[{success:true,results:[{scanned:24,slots:24,staticSlots:24,selectable:fault==='sample'?0:24}],meta:{rows_read:24,rows_written:0}}]:[])]});
   }
   assert.equal(p,sp+'/deployments');assert.equal(posts.length,0);
   assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:rollback?priorId:nextId,percentage:100}]});
   posts.push(p);time+=1000;
   if(rollback){restored=true;restoreAt=time}else{switched=true;deployAt=time}
   if(fault==='unknown')throw Error('fixture unknown');
   return response(envelope({id:fault==='ack'?id(1):rollback?rollbackDeployment:forwardDeployment}),201);
  };
  const run=()=>api.runAuthorizedPublicOrdinaryCandidate({env:authEnv,authorize:auth,proveMain:async r=>r===execRev,fetcher,githubFetcher:async()=>{throw Error('unexpected GitHub fetch')},clock:()=>time,report:(n,d)=>reports.push([n,d])});
  if(fault&&fault!=='late')await assert.rejects(run);else{
   const result=await run();assert.equal(result.activeVersion,rollback?15:16);assert.equal(result.versionUploads,0);assert.equal(result.deploymentPosts,1);
   assert.equal(result.configurationWrites,0);assert.equal(result.rowsWritten,0);assert.equal(result.healthVerified,true);
   assert.equal(result.apiCalls,calls.length-probes.length);assert.ok(result.apiCalls<=100);
   assert.deepEqual(queries,rollback?[false,false,false]:[true,false]);assert.equal(probes.length,rollback?2:4);
   assert.equal(authorized,rollback?0:1);
  }
  assert.equal(posts.length,['quota','sample','deny','late-missing','late-drift'].includes(fault)?0:1);
  if(!rollback&&posts.length)assert.equal(reports.filter(([n])=>n==='V16_RETAINED_DEPLOY_AUTHORIZED').length,1);
  const beforeCalls=calls.length;await assert.rejects(run,/ORDINARY_RUN_CONSUMED/);assert.equal(calls.length,beforeCalls);
 }

// Full shared production transport, fictional provider only. Replace the
// fixed V13 predecessor solely inside an isolated test Module; no production
// pin, CLI, permission or fallback changes are made.
async function entryRecoveryRunnerFixture(fault,cronCount){
 const {auth,authEnv,githubFetcher,proveMain,scope}=await ordinaryAuthFixture('public-runner');
 const isolated=new Module(filename,module);isolated.filename=filename;isolated.paths=mod.paths;isolated.require=mod.require;
 const priorPins={...Object.fromEntries(['priorRevision','priorVersionHash','priorDeploymentHash','priorPackageDigest','assetDigest','activeNumber','versionCount','deploymentCount','priorTagPrefix','previousProductionRevision'].map(k=>[k,scope[k]]))};
 const raw=fs.readFileSync(filename,'utf8'),marker=/const entryPublicPrior=Object\.freeze\(\{[^\n]+\}\);/;
 assert.equal((raw.match(new RegExp(marker.source,'g'))||[]).length,1);
 isolated._compile(raw.replace(marker,'const entryPublicPrior=Object.freeze('+JSON.stringify(priorPins)+');')+'\nmodule.exports.fixtureRecoveryAuthority=(a,p,mutation)=>{let used=false;entryRecoveryAuthorizations.set(a,{claim:()=>{if(used)fail("ENTRY_RECOVERY_CONSUMED");used=true;return p},mutation})};',filename);
 const oldBindings=[...publicOldBindings,{name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'}].sort((a,b)=>a.name.localeCompare(b.name));
 const flags=require('../scripts/app-native-production-normal-package.cjs').offlineEntryReleaseConnectionPlan(publicTargetInput,{messagingBotId:subject,linkedBotId:subject}).entryFlags;
 const newBindings=[...oldBindings.filter(b=>!Object.hasOwn(flags,b.name)).map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:revision}:b),...Object.entries(flags).map(([name,text])=>({name,type:'plain_text',text}))].sort((a,b)=>a.name.localeCompare(b.name));
 const oldTag=scope.priorTagPrefix+hash(publicPriorDigest+'\n'+pack.pdf.digest+'\n'+bindingDigest(oldBindings)).slice(0,40),newTag='zs-entry-offline-'+hash(hash(source)+'\n'+pack.pdf.digest+'\n'+bindingDigest(newBindings)).slice(0,40);
 const priorHash=versionHash(publicPriorId),activeHash=versionHash(publicNextId),depHash=deploymentCommitment(publicNewDeployment),rollbackId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
 const witness={revision,packageDigest:hash(source),assetDigest:pack.pdf.digest,priorVersionHash:priorHash,priorDeploymentHash:scope.priorDeploymentHash,packageBytes:Buffer.byteLength(source),uploadIntentAt:now-1000,uploadAckHash:activeHash,deployIntentAt:now,deployAckHash:depHash,cronIntentAt:cronCount===3?now:null,historicalOwnerRecordsVerified:true,sourceIntentVerified:true,sourceJobVerified:true,sourceRunId:101,sourceJobId:102,sourceLogDigest:'1'.repeat(64),sourceOwnerRecordsDigest:'2'.repeat(64)};
 const grant={revision,sourceRevision:revision,operation:'restore-v13-code-cron-only',sourceRunId:101,sourceJobId:102,sourceLogDigest:witness.sourceLogDigest,sourceOwnerRecordsDigest:witness.sourceOwnerRecordsDigest,sourcePackageDigest:witness.packageDigest,priorVersionHash:priorHash,priorDeploymentHash:scope.priorDeploymentHash,activeVersionHash:activeHash,activeDeploymentHash:depHash,assetDigest:pack.pdf.digest,cronCount,catalogDigest:'3'.repeat(64),rosterDigest:'4'.repeat(64),rosterCount:42,witness};
 const writes=[],calls=[],sqls=[],probes=[],phases=[],reports=[];
 isolated.exports.fixtureRecoveryAuthority(auth,grant,async(phase,p)=>{phases.push(phase);assert.equal(p.activeVersionHash,activeHash);return !(fault==='deny-cron'&&phase==='CRON'||fault==='deny-rollback'&&phase==='ROLLBACK')});
 let cron=cronCount===3,rolled=false;
 const w={id:workerId,name:spec.worker,deployed_on:date,subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false};
 const schemaPlan=require('../scripts/app-native-production-entry-schema.cjs').productionEntrySchemaPlan();
 const ver=next=>({id:next?publicNextId:publicPriorId,number:next?10:9,urls:[],created_on:next?date:new Date(now-2000).toISOString(),main_module:next?entryReleaseModuleName:initialReleaseModuleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':next?newTag:oldTag},modules:[{name:next?entryReleaseModuleName:initialReleaseModuleName,content_type:'application/javascript+module',content_base64:Buffer.from(next?(fault==='source-bytes'?source+' ':source):publicPriorCode).toString('base64')}],assets:{config:pdfConfig},resources:{bindings:next?newBindings:oldBindings}});
 const vs=page([{id:publicNextId,number:10,urls:[]},...Array.from({length:8},(_,i)=>({id:id(9-i),number:9-i,urls:[]}))]);
 const deployment=(id,version_id)=>({id,strategy:'percentage',versions:[{version_id,percentage:100}],created_on:date});
 const ds=()=>envelope({deployments:[...(rolled?[deployment(rollbackId,publicPriorId)]:[]),deployment(publicNewDeployment,publicNextId),...publicHistory]});
 const fetcher=async(url,o)=>{
  calls.push(url);assert.equal(o.redirect,'manual');
  if(url.startsWith(spec.origin+'/')){
   assert.equal(o.method,'GET');assert.equal(o.headers.authorization,undefined);probes.push(url);
   if(url.endsWith('/health'))return response({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:fault!=='health'});
   assert.equal(url,spec.origin+'/d1-app/v1/auth/session');return response({ok:false,error:'unauthorized'},401);
  }
  if(url==='https://api.cloudflare.com/client/v4/graphql'){
   assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ANALYTICS_TOKEN);assert.equal(o.method,'POST');
   const q=JSON.parse(o.body).query;return response({data:{viewer:{accounts:[q.includes('EntryQuota')?{d1AnalyticsAdaptiveGroups:fault==='quota'?[]:[{dimensions:{date:day},sum:{rowsRead:2953,rowsWritten:37}}]}:{workersInvocationsAdaptive:[{sum:{requests:42}}]}]}}});
  }
  if(url.includes('/zones?')){assert.equal(o.method,'GET');assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ZONE_READ_TOKEN);return response(page([]))}
  assert.ok(url.startsWith(root));assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_BOOTSTRAP_TOKEN);
  const p=url.slice(root.length);
  if(o.method==='GET'){
   if(p==='workers/workers?page=1&per_page=100')return response(page([w]));
   if(p===wp)return response(envelope(w));
   if(p==='d1/database?page=1&per_page=100')return response(page([{name:spec.database,uuid:apacFixturePins.sourceDb},{name:spec.database+'-apac',uuid:apacFixturePins.database}]));
   if(p===wp+'/versions?page=1&per_page=100')return response(vs);
   if(p===sp+'/deployments?page=1&per_page=100')return response(ds());
   if(p===wp+'/versions/'+publicPriorId+'?include=modules'||p===sp+'/versions/'+publicPriorId)return response(envelope(ver(false)));
   if(p===wp+'/versions/'+publicNextId+'?include=modules'||p===sp+'/versions/'+publicNextId)return response(envelope(ver(true)));
   if(p===sp+'/subdomain')return response(envelope(w.subdomain));
   if(p==='workers/domains?service='+spec.worker)return response(envelope([]));
   if(p===sp+'/schedules')return response(envelope({schedules:[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'},...(cron||fault==='cron-readback'&&writes.includes('cron')?[{cron:'*/5 * * * *'}]:[])]}));
   if(p==='workers/scripts')return response(envelope([{id:spec.worker}]));
   if(p==='pages/projects?page=1&per_page=10')return response(page([]));
   if(p===sp+'/settings')return response(envelope({bindings:rolled&&fault!=='rollback-readback'?oldBindings:newBindings}));
   if(p===sp+'/secrets')return response(envelope(oldBindings.filter(b=>b.type==='secret_text')));
   throw Error('unexpected recovery GET '+p);
  }
  if(p===sp+'/schedules'){
   assert.equal(o.method,'PUT');assert.equal(cron,true);assert.equal(rolled,false);writes.push('cron');
   assert.deepEqual(JSON.parse(o.body),[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]);cron=false;
   if(fault==='unknown-cron')throw Error('fixture unknown');return response(envelope({schedules:JSON.parse(o.body)}));
  }
  assert.equal(o.method,'POST');
  if(p==='d1/database/'+apacFixturePins.database+'/query'){
   assert.deepEqual(JSON.parse(o.body),{batch:[schemaPlan.query]});sqls.push(p);
   return response({success:true,errors:[],result:[{success:true,results:fault==='schema'?schemaPlan.before:schemaPlan.objects,meta:{rows_read:264,rows_written:0}}]});
  }
  if(p===sp+'/deployments'){
   assert.equal(cron,false);assert.equal(rolled,false);writes.push('rollback');assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:publicPriorId,percentage:100}]});rolled=true;
   if(fault==='unknown-rollback')throw Error('fixture unknown');return response(envelope({id:rollbackId}),201);
  }
  throw Error('unexpected recovery mutation '+p);
 };
 const run=()=>isolated.exports.runAuthorizedEntryRecoveryCandidate({env:authEnv,authorize:auth,proveMain,fetcher,githubFetcher,clock:()=>now,report:(n,v)=>reports.push({n,v})});
 if(!fault){
  const r=await run();assert.equal(r.state,'entry-code-cron-recovery-verified-menu-pending');assert.equal(r.activeVersion,9);assert.equal(r.completeRecoveryVerified,false);assert.equal(r.providerQuiescenceVerified,false);assert.equal(r.rowsWritten,0);assert.equal(r.versionUploads,0);assert.equal(r.configurationWrites,cronCount===3?1:0);assert.equal(r.rowsRead,cronCount===3?792:528);assert.equal(r.apiCalls,calls.length-probes.length);assert.ok(r.apiCalls<=100);assert.equal(probes.length,2);
 }else await assert.rejects(run);
 const expected=['source-bytes','quota','schema','deny-cron'].includes(fault)?[]:cronCount===3?['unknown-cron','cron-readback','deny-rollback'].includes(fault)?['cron']:['cron','rollback']:fault==='deny-rollback'?[]:['rollback'];
 assert.deepEqual(writes,expected,fault||'success');if(fault&&writes.length)assert.ok(reports.some(v=>v.n==='ENTRY_RECOVERY_STOP_NO_RETRY'));
 const count=calls.length;await assert.rejects(run,/ENTRY_RECOVERY_CONSUMED/);assert.equal(calls.length,count);
}

async function entryMenuRecoveryRunnerFixture(){
 const {loadGeneratedMenus}=require('../scripts/app-native-production-line-menu-execution.cjs'),{entryRollbackRosterDigest,entryRollbackCatalogDigest,rosterSql}=require('../scripts/app-native-production-entry-menu-rollback.cjs');
 const os=require('node:os'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-entry-menu-fixture-'));
 try{
  const {menus,tabs}=await loadGeneratedMenus(path.resolve(__dirname,'..'),dir,revision),reg='richmenu-'+'1'.repeat(32),records=[{...menus.productionMenuDefinitions(12).registration,richMenuId:reg}],aliases=[{richMenuAliasId:menus.registrationAlias,richMenuId:reg}],catalogs={};
  for(const n of [12,14,15]){catalogs[n]={};for(const [k,d] of Object.entries(menus.productionMenuDefinitions(n).tabs)){const id='richmenu-'+(records.length+1).toString(16).padStart(32,'0');records.push({...d,richMenuId:id});aliases.push({richMenuAliasId:tabs.tabAlias(k,n),richMenuId:id});catalogs[n][k]=id}}
  const catalogDigest=entryRollbackCatalogDigest({registration:reg,catalogs,ids:records.map(x=>x.richMenuId)}),people=[{member_id:'M-01',line_user_id:subject},{member_id:'M-02',line_user_id:'U'+'b'.repeat(32)}],rosterDigest=entryRollbackRosterDigest(people);
  const image=Buffer.alloc(128);image.set([137,80,78,71,13,10,26,10]);image.writeUInt32BE(1200,16);image.writeUInt32BE(810,20);
  for(const fault of ['inspect','restore','unknown-member','expired-lease','active-lease','quota','wrong-default','wrong-roster','wrong-version','unknown-write']){
   const {auth,authEnv,githubFetcher,proveMain,scope}=await ordinaryAuthFixture('public-runner'),isolated=new Module(filename,module);isolated.filename=filename;isolated.paths=mod.paths;isolated.require=mod.require;
   const priorPins=Object.fromEntries(['priorRevision','priorVersionHash','priorDeploymentHash','priorPackageDigest','assetDigest','activeNumber','versionCount','deploymentCount','priorTagPrefix','previousProductionRevision'].map(k=>[k,scope[k]]));
   isolated._compile(fs.readFileSync(filename,'utf8').replace(/const entryPublicPrior=Object\.freeze\(\{[^\n]+\}\);/,'const entryPublicPrior=Object.freeze('+JSON.stringify(priorPins)+');')+'\nmodule.exports.fixtureMenuAuthority=(a,p)=>{let used=false;entryMenuRecoveryGrants.set(a,{claim:()=>{if(used)fail("ENTRY_MENU_RECOVERY_CONSUMED");used=true;return p}})};',filename);
   const oldBindings=[...publicOldBindings,{name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'}].sort((a,b)=>a.name.localeCompare(b.name)),oldTag=scope.priorTagPrefix+hash(publicPriorDigest+'\n'+pack.pdf.digest+'\n'+bindingDigest(oldBindings)).slice(0,40),rollbackId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
   const mode=fault==='inspect'?'inspect':'restore',grant={mode,revision,activeVersionHash:versionHash(publicPriorId),activeDeploymentHash:deploymentCommitment(rollbackId),...(mode==='restore'?{rosterCount:people.length,rosterDigest:fault==='wrong-roster'?'0'.repeat(64):rosterDigest,catalogDigest,chunkStart:0,chunkCount:2}:{})};
   isolated.exports.fixtureMenuAuthority(auth,grant);
   const oldVersion={id:publicPriorId,number:9,urls:[],created_on:new Date(now-180000).toISOString(),main_module:initialReleaseModuleName,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':oldTag},modules:[{name:initialReleaseModuleName,content_type:'application/javascript+module',content_base64:Buffer.from(fault==='wrong-version'?publicPriorCode+' ':publicPriorCode).toString('base64')}],assets:{config:pdfConfig},resources:{bindings:oldBindings}};
   const w={id:workerId,name:spec.worker,deployed_on:date,subdomain:{enabled:true,previews_enabled:false},observability:{enabled:false},logpush:false};
   const vlist=page([{id:publicNextId,number:10,urls:[]},...Array.from({length:8},(_,i)=>({id:id(9-i),number:9-i,urls:[]}))]);
   const ds=envelope({deployments:[{id:rollbackId,strategy:'percentage',versions:[{version_id:publicPriorId,percentage:100}],created_on:new Date(now-120000).toISOString()},...publicHistory]});
   let posts=0,queries=0,cfWrites=0,tokenIssues=0;
   const key=tabs.tabKey('admin',true),current=new Map(people.map(x=>[x.line_user_id,catalogs[14][key]])),secret='e'.repeat(32),lineToken='l'.repeat(50),reports=[];
   const fetcher=async(url,o)=>{
    assert.equal(o.redirect,'manual');
    if(url==='https://api.line.me/oauth2/v3/token'){assert.equal(o.method,'POST');assert.equal(new URLSearchParams(o.body).get('client_secret'),secret);tokenIssues++;return Response.json({access_token:lineToken,token_type:'Bearer',expires_in:900})}
    if(url.startsWith('https://api.line.me/v2/bot/')||url.startsWith('https://api-data.line.me/v2/bot/')){
     const p=new URL(url).pathname;assert.equal(o.headers.authorization,'Bearer '+lineToken);
     if(o.method==='GET'){
      if(p==='/v2/bot/info')return Response.json({userId:subject,basicId:'@983lkprz'});
      if(p==='/v2/bot/channel/webhook/endpoint')return Response.json({endpoint:input.origin+'/d1-app/v1/line/webhook',active:true});
      if(p==='/v2/bot/richmenu/list')return Response.json({richmenus:records});
      if(p==='/v2/bot/richmenu/alias/list')return Response.json({aliases});
      if(p==='/v2/bot/user/all/richmenu')return fault==='wrong-default'?new Response(null,{status:403}):Response.json({richMenuId:reg});
      if(p.endsWith('/content'))return new Response(image);
      const sub=p.split('/')[4];assert.ok(current.has(sub));return Response.json({richMenuId:current.get(sub)});
     }
     assert.equal(o.method,'POST');const sub=p.split('/')[4],want=p.split('/').at(-1);assert.ok(current.has(sub));assert.equal(want,catalogs[12][key]);assert.notEqual(current.get(sub),want);posts++;current.set(sub,want);if(fault==='unknown-write')throw Error('fixture lost ACK');return Response.json({});
    }
    if(url==='https://api.cloudflare.com/client/v4/graphql'){assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_ANALYTICS_TOKEN);assert.match(JSON.parse(o.body).query,/EntryQuota/);return response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:fault==='quota'?[]:[{dimensions:{date:day},sum:{rowsRead:2953,rowsWritten:37}}]}]}}})}
    assert.ok(url.startsWith(root));assert.equal(o.headers.authorization,'Bearer '+authEnv.ZS_APP_PROD_BOOTSTRAP_TOKEN);const p=url.slice(root.length);
    if(o.method==='GET'){
     if(p==='workers/workers?page=1&per_page=100')return response(page([w]));
     if(p===wp)return response(envelope(w));
     if(p==='d1/database?page=1&per_page=100')return response(page([{name:spec.database,uuid:apacFixturePins.sourceDb},{name:spec.database+'-apac',uuid:apacFixturePins.database}]));
     if(p===wp+'/versions?page=1&per_page=100')return response(vlist);
     if(p===sp+'/deployments?page=1&per_page=100')return response(ds);
     if(p===wp+'/versions/'+publicPriorId+'?include=modules'||p===sp+'/versions/'+publicPriorId)return response(envelope(oldVersion));
     if(p===sp+'/schedules')return response(envelope({schedules:[{cron:'0 15 * * *'},{cron:'0-9 3 * * *'}]}));
     throw Error('unexpected menu recovery GET '+p);
    }
    if(o.method==='POST'&&p==='d1/database/'+apacFixturePins.database+'/query'){
     queries++;const q=JSON.parse(o.body).batch;assert.equal(q.length,1);const {sql,params}=q[0];assert.match(sql,/^SELECT /);let rows;
     if(sql.includes('AS unknown_members FROM app_entry_menu_sync')){assert.deepEqual(params,[]);rows=[{lease_id:['active-lease','expired-lease'].includes(fault)?'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa':null,lease_until_ms:fault==='active-lease'?now+1:fault==='expired-lease'?now-1000:0,blocked_until_ms:0,unknown_members:JSON.stringify(fault==='unknown-member'?[people[1].member_id]:[])}]}
     else if(sql===rosterSql){assert.deepEqual(params,[]);rows=people}
     else{assert.match(sql,/ AS role, .* AS hidden FROM members m WHERE m.member_id=\? AND m.line_user_id=\?$/);assert.equal(people.find(x=>x.line_user_id===params[1])?.member_id,params[0]);rows=[{role:'admin',hidden:1}]}
     return response({success:true,errors:[],result:[{success:true,results:rows,meta:{rows_read:rows.length,rows_written:0}}]});
    }
    cfWrites++;throw Error('unexpected recovery mutation '+p);
   };
   const run=()=>isolated.exports.runAuthorizedEntryMenuRecovery({env:{...authEnv,ZS_APP_PROD_MESSAGING_SECRET:secret},authorize:auth,proveMain,fetcher,githubFetcher,clock:()=>now,report:(n,v)=>reports.push({n,v})});
   if(['inspect','restore','unknown-member','expired-lease'].includes(fault)){
    const v=await run();assert.equal(v.rosterVerified,fault==='restore'||fault==='expired-lease');assert.equal(v.providerQuiescenceVerified,false);assert.equal(v.completeRecoveryVerified,false);assert.equal(v.rosterDigest,rosterDigest);assert.equal(v.catalogDigest,catalogDigest);assert.equal(v.queryCalls,queries);assert.equal(v.rowsWritten,0);assert.equal(v.postAttempts,fault==='inspect'?0:fault==='unknown-member'?1:2);assert.equal(tokenIssues,1);
   }else await assert.rejects(run);
   assert.equal(cfWrites,0);assert.equal(posts,['restore','expired-lease'].includes(fault)?2:['unknown-member','unknown-write'].includes(fault)?1:0,fault);
   const before=queries;await assert.rejects(run,/ENTRY_MENU_RECOVERY_CONSUMED/);assert.equal(queries,before);
  }
  console.log('PRODUCTION_ENTRY_MENU_RECOVERY_RUNNER_FIXTURE: actual bounded transport, inspection/restore, isolated unknown subject, lease, quota, default and unknown ACK PASS');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}

// GEN45 exact successful source, immutable new approval and single-run permit.
// All GitHub responses are fixtures; the source commitments are nonsecret.
async function friendshipAuthorizationFixture(){
 const evidence={"kind":"zs-prod-initial-release-success-witness-v1","sourceRunId":47963666799,"sourceJobId":147132653071,"sourceRunNumber":13,"sourcePermitId":7502084825,"sourceApprovalId":7502079413,"soleIntentCount":1,"authorizedIntentCount":1,"witness":{"kind":"zs-initial-candidate-closed-put-witness-v1","targetHash":"de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667","revision":"bedbc67e635d4c30c442a9744777e0e9e0295eaa","priorRevision":"04990ae6ba6dbbfca6740d7357cc5f82d9c18b60","priorVersionHash":"542d5e704d7709aed39ed9ce65ada15f45a78aa3885031c6b227bf739533b10a","priorDeploymentHash":"bf704d733d9f2117724c37ab92151ba4b41ffa8f563c978769aae3e0a4ffd6c3","priorNumber":6,"versionCount":5,"deploymentCount":4,"versionHistory":"c725b76f6f8a39dc62efe95b0f26adbd1680e0ed3b4503833b551f8c33dbc14c","deploymentHistory":"3be0ca0a7654e50b526b0bb28759a0608b769215706181f27ee2dd1ce88ff5bb","priorBindingsHash":"2adb3265f9040a3aae4d9993ae81c50b2299c187db6e53df1bd9eb13fde9eacb","bindingsHash":"97a97e825283188ef333601dba4d001ee428125704885735aa0356b5618ac788","packageDigest":"dc8a300146a452a2e683f91c995e2ff191a8b2ef18584574281a15a39107cf82","packageBytes":7563017,"assetDigest":"4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99","schemaDigest":"5a6e26d340186a8fa46bf284f5d44031e5e280ac33d091c09006b7942f89e4d5","notBefore":1796693935722},"authorizationIntent":{"kind":"zs-prod-initial-release-authorized-intent-v1","sourceRunId":47963666799,"sourceRunNumber":13,"sourcePermitId":7502084825,"sourceApprovalId":7502079413,"sourceRevision":"bedbc67e635d4c30c442a9744777e0e9e0295eaa","targetHash":"de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667","witnessDigest":"134d8c6f95648b5e10843b99ed2c84992c623b91f6edbe0d408b413a0ff67670"},"result":{"priorNumber":6,"newNumber":7,"versionCount":6,"deploymentCount":5,"remoteAuthorized":false,"publicationAllowed":false,"releaseAllowed":false,"apiCalls":56,"rowsRead":708,"rowsWritten":0,"assetBuckets":0,"quotaMode":"INDIVIDUALLY_APPROVED_UNKNOWN","accountQuotaVerified":false,"accountUpperBoundProven":false}};
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442091881,runNumber=100,runId=91000010,permitId=91000011,approvalId=91000012,workflow='.github/workflows/app-native-production-last-access-schema.yml';
 const at=Date.parse('2026-12-08T02:05:00Z'),rev='e'.repeat(40),plan=require('../scripts/app-native-production-last-access-schema.cjs').makeInitialFriendshipPlan(subject);
 const authEnv={...env,GITHUB_SHA:rev,ZS_APP_PROD_EXPECTED_SHA:rev,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'add_schema',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:rev,permit_record:String(permitId),initial_friendship:'true'},ref:'main'};
 const scope={revision:rev,workflowId,runNumber,targetHash,sourceRunId:47963666799,evidenceRecord:7502619680,witnessDigest:evidence.authorizationIntent.witnessDigest,planDigest:plan.digest,maxSqlBatches:3,maxDdlBatches:1,maxDdlObjects:3,maxReportedRowsReadPerBatch:2048,maxReportedRowsWrittenPerBatch:32,maxWorkerPuts:0,measuredD1Required:true,workerQuotaPolicy:'NON_CONSUMING_WORKER_NO_DATA_ONLY'};
 const p={kind:'zs-prod-initial-friendship-schema-permit-v2',approvalRecord:approvalId,...scope,validUntil:'2026-12-08T02:30:00.000Z'},a={kind:'zs-prod-initial-friendship-schema-approval-v2',...scope};
 const comment=(id,body,time)=>({id,body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:time,updated_at:time});
 const run=(id,wf,n,revision,branch,ev,file)=>({id,workflow_id:wf,run_number:n,run_attempt:1,head_sha:revision,head_branch:branch,event:ev,path:file,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:'2026-12-08T02:00:00Z'});
 const current=run(runId,workflowId,runNumber,rev,'main','workflow_dispatch',workflow),source={...run(47963666799,442113753,13,evidence.witness.revision,'production','push','.github/workflows/app-native-production-normal-closed.yml'),status:'completed',conclusion:'success',created_at:'2026-12-08T01:34:17Z',updated_at:'2026-12-08T01:39:13Z'};
 const job={id:147132653071,run_id:47963666799,run_attempt:1,head_sha:evidence.witness.revision,name:'deploy_production_candidate',status:'completed',conclusion:'success'};
 const paths=['/issues/comments/'+permitId,'/issues/comments/'+approvalId,'/issues/comments/7502619680','/actions/runs/'+runId,'/actions/runs/47963666799','/actions/runs/47963666799/attempts/1/jobs?per_page=100'];
 const rows=[comment(permitId,p,'2026-12-08T01:59:00Z'),comment(approvalId,a,'2026-12-08T01:58:00Z'),comment(7502619680,evidence,'2026-12-08T01:56:39Z'),current,source,{total_count:3,jobs:[{...job,id:147132095390,name:'offline'},{...job,id:147132655274,name:'deploy_closed',conclusion:'skipped'},job]}];
 for(const mode of ['ok','old-kind','gen45-kind','wrong-policy','wrong-plan','overbroad','wrong-approval','old-evidence','changed-witness','source-failed','job-failed','job-attempt-omitted','job-attempt-wrong','job-list-incomplete','job-head-wrong','replay','wrong-run','expired','denied','revoked']){
  let seen=0,revoked=false;
  const fetcher=async(url,o)=>{
   assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');const i=paths.indexOf(url.split(repo)[1]);assert.ok(i>=0);seen++;
   let x=structuredClone(rows[i]);
   if(i===0&&mode==='old-kind')x.body=JSON.stringify({...p,kind:'zs-prod-last-access-schema-permit-v1'});
   if(i===0&&mode==='gen45-kind')x.body=JSON.stringify({...p,kind:'zs-prod-initial-friendship-schema-permit-v1'});
   if(i===0&&mode==='wrong-policy')x.body=JSON.stringify({...p,workerQuotaPolicy:'ANY_MISSING'});
   if(i===0&&mode==='wrong-plan')x.body=JSON.stringify({...p,planDigest:'f'.repeat(64)});
   if(i===0&&mode==='overbroad')x.body=JSON.stringify({...p,maxDdlObjects:4});
   if(i===0&&mode==='expired')x.body=JSON.stringify({...p,validUntil:'2026-12-08T02:04:00.000Z'});
   if(i===1&&mode==='wrong-approval')x.body=JSON.stringify({...a,measuredD1Required:false});
   if(i===1&&revoked)x.updated_at='2026-12-08T02:05:00Z';
   if(i===2&&mode==='old-evidence')x.updated_at='2026-12-08T02:05:00Z';
   if(i===2&&mode==='changed-witness')x.body=JSON.stringify({...evidence,witness:{...evidence.witness,packageDigest:'f'.repeat(64)}});
   if(i===3&&mode==='wrong-run')x.run_number++;
   if(i===4&&mode==='source-failed')x.conclusion='failure';
   if(i===5&&mode==='job-failed')x.jobs[2].conclusion='failure';
   if(i===5&&mode==='job-attempt-omitted')for(const j of x.jobs)delete j.run_attempt;
   if(i===5&&mode==='job-attempt-wrong')x.jobs[2].run_attempt=2;
   if(i===5&&mode==='job-list-incomplete')x.jobs.pop();
   if(i===5&&mode==='job-head-wrong')x.jobs[2].head_sha='f'.repeat(40);
   return new Response(JSON.stringify(x),{status:mode==='denied'?403:200});
  };
  const make=()=>mod.exports.initialFriendshipAuthorization({env:{...authEnv,GITHUB_RUN_ATTEMPT:mode==='replay'?'2':'1'},event,proveMain:async x=>x===rev,fetcher,clock:()=>at});
  if(mode==='ok'||mode==='job-attempt-omitted'||mode==='revoked'){
   const auth=await make();assert.throws(()=>auth.assertLocal(),/LOCAL_PROOF/);assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);
   if(mode==='revoked'){revoked=true;await assert.rejects(auth);const stop=seen;await assert.rejects(auth,/TERMINAL/);assert.equal(seen,stop)}
  }else await assert.rejects(async()=> (await make())());
 }
 assert.equal(mod.exports.initialFriendshipMode({inputs:{initial_friendship:'false'}}),false);
 assert.throws(()=>mod.exports.initialFriendshipMode({inputs:{initial_friendship:'yes'}}),/FRIENDSHIP_MODE/);
 await assert.rejects(()=>mod.exports.runAuthorizedInitialFriendship({env:authEnv,authorize,proveMain:async()=>true,fetcher:async()=>{throw Error('must not call transport')}}),/FRIENDSHIP_AUTHORITY/);
 // GEN52: fixed successful DDL source, distinct fresh upload permit.
 const ur=Date.parse('2026-12-08T05:00:00Z'),uploadRun=91000020,uploadPermit=91000021,uploadApproval=91000022,uploadWorkflow='.github/workflows/app-native-production-normal-closed.yml';
 const uploadEnv={...authEnv,GITHUB_JOB:'deploy_closed',GITHUB_WORKFLOW_REF:repo+'/'+uploadWorkflow+'@refs/heads/main',GITHUB_RUN_ID:String(uploadRun)};
 const uploadEvent={...event,inputs:{expected_sha:rev,permit_record:String(uploadPermit),initial_release_version_upload:'true'}};
 const vHash='25bdd6dfe032d9c0b0aa567d8c5cf3ec332e944354fe4280edbd159e17f21d2f',dHash='cea6a58b4f87f12531713f15e294e7ce7d7eba007d79814416305b99b32da553';
 const uploadScope={revision:rev,workflowId:442113753,runNumber,targetHash,sourceRunId:47978789376,evidenceRecord:7504800571,sourceRevision:evidence.witness.revision,witnessDigest:evidence.authorizationIntent.witnessDigest,priorVersionHash:vHash,priorDeploymentHash:dHash,maxVersionUploads:1,maxSqlBatches:2,maxWorkerPuts:0,maxLineTokenIssues:1,measuredD1Required:true,workerQuotaPolicy:'NON_CONSUMING_WORKER_NO_DATA_ONLY',publicationAllowed:false};
 const up={kind:'zs-prod-initial-release-version-upload-permit-v2',approvalRecord:uploadApproval,...uploadScope,validUntil:'2026-12-08T05:15:00.000Z'},ua={kind:'zs-prod-initial-release-version-upload-approval-v2',...uploadScope};
 const uploadCurrent={...run(uploadRun,442113753,runNumber,rev,'main','workflow_dispatch',uploadWorkflow),created_at:'2026-12-08T04:59:00Z'};
 const ddlRun={...run(47978789376,442091881,20,'2ca215bcba374aabb886af0c32eabb13e75ce7c1','main','workflow_dispatch',workflow),status:'completed',conclusion:'success',updated_at:'2026-12-08T03:29:26Z'};
 const ddlJob={id:147182815320,run_id:ddlRun.id,run_attempt:1,head_sha:ddlRun.head_sha,name:'add_schema',status:'completed',conclusion:'success'};
 const ddlEvidence={...comment(7504800571,{},'2026-12-08T03:30:16Z'),body:['run47978789376 #20 attempt1','final initial-friendship-schema-verified','tables60→61/objects163→166','registrationPreserved=true/newTableEmpty=true',vHash,dHash,evidence.witness.revision].join(' ')};
 const uploadPaths=['/issues/comments/'+uploadPermit,'/issues/comments/'+uploadApproval,'/actions/runs/'+uploadRun,'/issues/comments/7504800571','/issues/comments/7502619680','/actions/runs/47978789376','/actions/runs/47978789376/attempts/1/jobs?per_page=100'];
 const uploadRows=[comment(uploadPermit,up,'2026-12-08T04:58:00Z'),comment(uploadApproval,ua,'2026-12-08T04:57:00Z'),uploadCurrent,ddlEvidence,rows[2],ddlRun,{total_count:2,jobs:[ddlJob,{...ddlJob,id:147182753998,name:'offline'}]}];
 for(const mode of ['ok','old-kind','old-upload-kind','old-approval-kind','wrong-quota','overbroad','expired','wrong-run','replay','ddl-failure','ddl-job-failure','ddl-evidence-drift','witness-drift','revoked','missing-secret']){
  let revoked=false,seen=0;
  const fetcher=async(url,o)=>{
   assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
   const i=uploadPaths.indexOf(url.split(repo)[1]);assert.ok(i>=0);seen++;const x=structuredClone(uploadRows[i]);
   if(i===0&&mode==='old-kind')x.body=JSON.stringify({...up,kind:'zs-prod-initial-friendship-schema-permit-v2'});
   if(i===0&&mode==='old-upload-kind'){const {workerQuotaPolicy,...old}=up;x.body=JSON.stringify({...old,kind:'zs-prod-initial-release-version-upload-permit-v1',measuredWorkerRequired:true});}
   if(i===1&&mode==='old-approval-kind')x.body=JSON.stringify({...ua,kind:'zs-prod-initial-release-version-upload-approval-v1'});
   if(i===0&&mode==='wrong-quota')x.body=JSON.stringify({...up,workerQuotaPolicy:'ALLOW_ANY_UNKNOWN'});
   if(i===0&&mode==='overbroad')x.body=JSON.stringify({...up,maxVersionUploads:2});
   if(i===0&&mode==='expired')x.body=JSON.stringify({...up,validUntil:'2026-12-08T04:59:30.000Z'});
   if(i===1&&revoked)x.updated_at='2026-12-08T04:59:00Z';
   if(i===2&&mode==='wrong-run')x.run_number++;
   if(i===3&&mode==='ddl-evidence-drift')x.body='not verified';
   if(i===4&&mode==='witness-drift')x.body=JSON.stringify({...evidence,witness:{...evidence.witness,packageDigest:'f'.repeat(64)}});
   if(i===5&&mode==='ddl-failure')x.conclusion='failure';
   if(i===6&&mode==='ddl-job-failure')x.jobs[0].conclusion='failure';
   return Response.json(x);
  };
  const make=()=>mod.exports.initialReleaseUploadAuthorization({env:{...uploadEnv,GITHUB_RUN_ATTEMPT:mode==='replay'?'2':'1'},event:uploadEvent,proveMain:async x=>x===rev,fetcher,clock:()=>ur});
  if(['ok','revoked','missing-secret'].includes(mode)){
   const auth=await make();assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);
   if(mode==='revoked'){revoked=true;await assert.rejects(auth);const stop=seen;await assert.rejects(auth,/TERMINAL/);assert.equal(seen,stop)}
   if(mode==='missing-secret'){
    await assert.rejects(()=>mod.exports.runAuthorizedInitialReleaseVersionUpload({env:uploadEnv,authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('must not reach provider')},clock:()=>ur}),/RELEASE_UPLOAD_LINE_CONFIG/);
    await assert.rejects(()=>mod.exports.runAuthorizedInitialReleaseVersionUpload({env:uploadEnv,authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('must not reach provider')},clock:()=>ur}),/RELEASE_UPLOAD_CONSUMED/);
   }
  }else await assert.rejects(async()=> (await make())());
 }
 // GEN61: exact distinct activation authority, both successful receipts,
 // pinned production branch, and expiry/revocation before a provider call.
 const ar=Date.parse('2026-12-08T09:30:00Z'),actRun=91000030,actPermit=91000031,actApproval=91000032,actN=20;
 const actEnv={...uploadEnv,GITHUB_RUN_ID:String(actRun),GITHUB_RUN_NUMBER:String(actN)},actEvent={...uploadEvent,inputs:{expected_sha:rev,permit_record:String(actPermit),initial_release_existing_version_deploy:'true'}};
 const actScope=mod.exports.existingReleaseScope(rev,actN),actKind='zs-prod-initial-release-existing-version-deploy';
 const ap={kind:actKind+'-permit-v2',approvalRecord:actApproval,...actScope,validUntil:'2026-12-08T09:45:00.000Z'},aa={kind:actKind+'-approval-v2',...actScope};
 const actCurrent={...run(actRun,442113753,actN,rev,'main','workflow_dispatch',uploadWorkflow),created_at:'2026-12-08T09:29:00Z'};
 const actResponses=new Map([['/issues/comments/'+actPermit,comment(actPermit,ap,'2026-12-08T09:28:00Z')],['/issues/comments/'+actApproval,comment(actApproval,aa,'2026-12-08T09:27:00Z')],['/actions/runs/'+actRun,actCurrent],...uploadPaths.slice(3).map((p,i)=>[p,uploadRows[i+3]]),['/git/ref/heads/production',{ref:'refs/heads/production',object:{type:'commit',sha:actScope.productionRevision}}]]);
 for(const source of mod.exports.fixtureActivationSources){
  actResponses.set('/issues/comments/'+source.record,{...comment(source.record,{},'2026-12-08T09:26:00Z'),body:source.markers.join(' ')});
  actResponses.set('/actions/runs/'+source.run,{...run(source.run,442113753,source.number,source.revision,'main','workflow_dispatch',uploadWorkflow),status:'completed',conclusion:'success',updated_at:'2026-12-08T09:25:00Z'});
  actResponses.set('/actions/runs/'+source.run+'/attempts/1/jobs?per_page=100',{total_count:source.jobs.length,jobs:source.jobs.map(([id,name,conclusion])=>({id,name,conclusion,status:'completed',run_id:source.run,head_sha:source.revision,run_attempt:1}))});
 }
 for(const mode of ['ok','old-permit','old-activation-permit','wrong-policy','wrong-limit','expired','source-failed','line-evidence','line-job','production-drift','replay','mixed','revoked']){
  let at=ar,revoked=false;
  const fetcher=async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');const p=url.split(repo)[1],x=structuredClone(actResponses.get(p));assert.ok(x,p);
   if(p==='/issues/comments/'+actPermit){if(mode==='old-permit')x.body=JSON.stringify(up);if(mode==='old-activation-permit')x.body=JSON.stringify({...ap,kind:actKind+'-permit-v1'});if(mode==='wrong-policy')x.body=JSON.stringify({...ap,workerQuotaPolicy:'ANY_NO_DATA'});if(mode==='wrong-limit')x.body=JSON.stringify({...ap,maxDeploymentPosts:2});if(mode==='expired')x.body=JSON.stringify({...ap,validUntil:'2026-12-08T09:29:30.000Z'});}
   if(p==='/issues/comments/'+actApproval&&revoked)x.updated_at='2026-12-08T09:29:00Z';
   if(p==='/actions/runs/47994715721'&&mode==='source-failed')x.conclusion='failure';
   if(p==='/issues/comments/7511655634'&&mode==='line-evidence')x.body='not verified';
   if(p==='/actions/runs/48023809125/attempts/1/jobs?per_page=100'&&mode==='line-job')x.jobs[1].conclusion='failure';
   if(p==='/git/ref/heads/production'&&mode==='production-drift')x.object.sha='f'.repeat(40);
   return Response.json(x);
  };
  const make=()=>mod.exports.initialReleaseUploadAuthorization({env:{...actEnv,GITHUB_RUN_ATTEMPT:mode==='replay'?'2':'1'},event:mode==='mixed'?{...actEvent,inputs:{...actEvent.inputs,initial_release_version_upload:'true'}}:actEvent,proveMain:async x=>x===rev,fetcher,clock:()=>at});
  if(['ok','revoked'].includes(mode)){const a=await make();assert.equal(await a(),true);assert.equal(a.assertLocal(),true);
   await assert.rejects(()=>mod.exports.runAuthorizedInitialReleaseVersionUpload({env:actEnv,authorize:a,proveMain:async()=>true,fetcher:async()=>{throw Error('must not reach provider')}}),/RELEASE_UPLOAD_AUTHORITY/);
   if(mode==='revoked'){revoked=true;at+=13000;await assert.rejects(a);await assert.rejects(a);}
  }else await assert.rejects(async()=> (await make())());
 }
 console.log('GEN61 activation authorization: distinct permit, exact V8/menu sources, production pin, mode/expiry/revocation/limit rejection PASS');
 console.log('GEN53 dedicated upload authorization v2: fixed successful DDL and closed witness, old kinds/wrong policy/scope/expiry/replay/revocation/missing credential denied PASS');
 console.log('GEN45 exact friendship authorization: fixed successful source, new immutable approval/permit, replay/expiry/drift/denial/revocation refusal PASS');
}
async function releaseUploadTransportFixture(){
 // Exercise the actual scoped reader with a fictional target commitment,
 // not the real target, and the production implementation's real helpers.
 const dep=require('../scripts/app-native-production-normal-deployment.cjs'),pkg=require('../scripts/app-native-production-normal-package.cjs'),schemaLib=require('../scripts/app-native-production-last-access-schema.cjs');
 const fakeTargetHash=require('../scripts/app-native-production-initialization-execution.cjs').targetCommitment(target);
 const localMod=new Module(filename,module);localMod.filename=filename;localMod.paths=Module._nodeModulePaths(path.dirname(filename));const localRequire=localMod.require.bind(localMod);
 localMod.require=p=>p==='./app-native-production-version-reset.cjs'?{...localRequire(p),targetHash:fakeTargetHash}:localRequire(p);
 localMod._compile(fs.readFileSync(filename,'utf8').replace('const activationPins=Object.freeze(', 'let activationPins=Object.freeze(')+'\nmodule.exports.fixtureSetActivationPins=p=>activationPins=Object.freeze({...p});module.exports.fixtureActivation=({input,workerId,witness,authorize,fetcher,clock,report,ownerSubject,token,zoneToken,analytics})=>{initialReleaseActivationAuthorizations.set(authorize,{});const proof={};ordinaryMetadataProofs.set(proof,{input,workerId,authorize,fetcher,start:clock(),calls:5,database:{name:spec.database,uuid:input.databaseId},used:false});const ctx=createOrdinaryContext({input,workerId,priorRevision:witness.priorRevision,priorVersionHash:witness.priorVersionHash,priorDeploymentHash:witness.priorDeploymentHash,metadataProof:proof,recoveryWitness:witness,activationSubject:ownerSubject,token,zoneToken,analytics,authorize,fetcher,clock,report},true);return ()=>ctx.reader.activateExistingRelease();};module.exports.fixtureReleaseUpload=({input,workerId,witness,authorize,fetcher,clock,report,ownerSubject,token,zoneToken,analytics,messagingSecret,loginSecret,expectedVersionHash,expectedDeploymentHash})=>{initialReleaseUploadAuthorizations.set(authorize,{});const proof={};ordinaryMetadataProofs.set(proof,{input,workerId,authorize,fetcher,start:clock(),calls:5,database:{name:spec.database,uuid:input.databaseId},used:false});const ctx=createOrdinaryContext({input,workerId,priorRevision:witness.priorRevision,priorVersionHash:witness.priorVersionHash,priorDeploymentHash:witness.priorDeploymentHash,metadataProof:proof,recoveryWitness:witness,releaseUploadSubject:ownerSubject,token,zoneToken,analytics,authorize,fetcher,clock,report},true);return ()=>ctx.reader.uploadReleaseVersion({verifyLine:()=>verifyReleaseLineIdentity({input,messagingSecret,loginSecret,fetcher,authorize}),messagingSecret,loginSecret,expectedVersionHash,expectedDeploymentHash});};',filename);
 const priorRevision='c'.repeat(40),closedPack={...pack,main:pkg.initialReleaseModuleName,modules:{[pkg.initialReleaseModuleName]:source}};
 const plain=rev=>pkg.publicBindingPlan({...input,revision:rev},{lastAccessSchemaVerified:true}).bindings.concat([...priorSecrets,'APP_NATIVE_RECEIPT_GAS_KEY'].map(name=>({name,type:'secret_text'})));
 const deployment=n=>({id:'d000000'+n+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',strategy:'percentage',versions:[{version_id:id(n),percentage:100}],created_on:new Date(now-(7-n)*1000).toISOString()});
 const oldVersions=inv([6,5,4,3,2]),oldDeployments=page({deployments:[deployment(6),deployment(5),deployment(4),deployment(3)]});
 // Deployment list pagination describes deployments rather than wrapper.
 oldDeployments.result_info={page:1,count:4,total_count:4,total_pages:1};
 const closedVersions=inv([7,6,5,4,3,2]),closedDeployments={...page({deployments:[deployment(7),...oldDeployments.result.deployments]}),result_info:{page:1,count:5,total_count:5,total_pages:1}};
 const prior=dep.verifyOrdinaryPrior({versions:oldVersions,deployments:oldDeployments,priorId:id(6),priorRevision,now});
 const upload=dep.prepareInitialReleaseClosedUpload({input,prior,priorBindings:plain(priorRevision),priorSecretList:plain(priorRevision).filter(b=>b.type==='secret_text'),lastAccessSchemaVerified:true,pack:closedPack,assetJwt:'fixture.complete.token'});
 const ordinary=schemaLib.ordinarySchemaPlan(),schemaDigest=schemaLib.verifyOrdinarySchema(envelope([{success:true,results:ordinary.objects,meta:{rows_read:163,rows_written:0}}])).catalogDigest;
 const witness=dep.initialReleaseClosedRecoveryWitness({upload,pack:closedPack,targetHash:fakeTargetHash,revision,schemaDigest,notBefore:now});
 const closedVersion={id:id(7),number:7,urls:[],created_on:date,main_module:closedPack.main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:{'workers/tag':upload.tag},modules:[{name:closedPack.main,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}],assets:{config:pdfConfig},bindings:plain(revision)};
 const settings={compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},observability:{enabled:false},logpush:false};
 const worker={id:workerId,name:spec.worker,deployed_on:date,subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false};
 const friendshipPlan=schemaLib.makeInitialFriendshipPlan(subject);
 let activationFixture=null;
 for(const mode of ['ok','no-data','d1-no-data','d1-high','worker-high','worker-403','worker-429','worker-malformed','worker-transport','wrong-bot','line-rate','unknown','post-drift','activate-ok','activate-no-data','activate-d1-no-data','activate-d1-high','activate-worker-high','activate-worker-403','activate-worker-429','activate-worker-malformed','activate-worker-transport','activate-no-data-domain-drift','activate-no-data-script-drift','activate-no-data-post-drift','activate-unknown','activate-post-drift','activate-pre-drift','activate-ack-id']){
  const activating=mode.startsWith('activate-');
  const db=fixture();for(const q of friendshipPlan.batches[1])db.prepare(q.sql).all(...q.params);
  let sql=0,posts=0,lineTokens=0,lineReads=0,createdVersion=activating?structuredClone(activationFixture):null,activeDeployment=null,at=now+1000,domainReads=0,scriptReads=0;const events=[];
  const quotaMode=activating?mode.slice('activate-'.length):mode;
  const auth=async()=>true;auth.assertLocal=()=>true;
  const fetcher=async(url,o)=>{
   if(url==='https://api.line.me/oauth2/v3/token'){
    assert.equal(o.method,'POST');lineTokens++;
    assert.equal(new URLSearchParams(o.body).get('client_id'),input.messagingChannelId);
    return mode==='line-rate'?new Response(null,{status:429}):Response.json({access_token:'x'.repeat(60),token_type:'Bearer',expires_in:900});
   }
   if(url==='https://api.line.me/v2/bot/info'){
    lineReads++;assert.equal(o.method,'GET');return Response.json({basicId:mode==='wrong-bot'?'@wrong':input.legacyLine.botBasicId,userId:'U'+'b'.repeat(32)});
   }
   if(url==='https://api.cloudflare.com/client/v4/graphql'){
    const isD1=JSON.parse(o.body).query.includes('EntryQuota');
    if(!isD1){
     if(quotaMode==='worker-403')return new Response(null,{status:403});
     if(quotaMode==='worker-429')return new Response(null,{status:429});
     if(quotaMode==='worker-transport')throw Error('fixture analytics transport');
    }
    return response({data:{viewer:{accounts:[isD1?{d1AnalyticsAdaptiveGroups:quotaMode==='d1-no-data'?[]:[{dimensions:{date:day},sum:{rowsRead:quotaMode==='d1-high'?3500000:708,rowsWritten:0}}]}:{workersInvocationsAdaptive:quotaMode.startsWith('no-data')?[]:quotaMode==='worker-malformed'?[{sum:{requests:null}}]:[{sum:{requests:quotaMode==='worker-high'?70000:42}}]}]}}});
   }
   if(url===root+'d1/database/'+databaseId+'/query'){
    sql++;assert.deepEqual(JSON.parse(o.body),{batch:friendshipPlan.batches[2]});
    return response(envelope(friendshipPlan.batches[2].map(q=>({success:true,results:db.prepare(q.sql).all(...q.params).map(r=>({...r})),meta:{rows_read:236,rows_written:0}}))));
   }
   if(url===root+sp+'/deployments'&&activating){
    posts++;assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:id(8),percentage:100}]});
    if(mode==='activate-unknown')throw Error('fixture unknown');
    activeDeployment=deployment(8);return response(envelope({id:mode==='activate-ack-id'?id(9):activeDeployment.id}));
   }
   if(url===root+sp+'/versions?bindings_inherit=strict'){
    assert.equal(activating,false);
    posts++;assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);
    const meta=JSON.parse(await o.body.get('metadata').text());
    assert.equal(meta.keep_assets,true);assert.equal(meta.bindings.filter(b=>b.type==='inherit').length,6);
    assert.equal(meta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'true');
    if(mode==='unknown')throw Error('fixture connection lost');
    createdVersion={...closedVersion,id:id(8),number:8,created_on:new Date(at).toISOString(),annotations:meta.annotations,bindings:meta.bindings.map(b=>b.type==='inherit'||b.type==='secret_text'?{name:b.name,type:'secret_text'}:b)};
    return response(envelope({id:id(8),number:8}));
   }
   assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.body,undefined);
   if(url.includes('/zones?'))return response(page([]));
   const p=url.slice(root.length),latest=createdVersion??closedVersion;
   if(p==='workers/workers?page=1&per_page=100')return response(page([worker]));
   if(p===wp+'/versions?page=1&per_page=100')return response(createdVersion?inv([8,7,6,5,4,3,2]):closedVersions);
   if(p===sp+'/deployments?page=1&per_page=100')return response(activeDeployment?{...envelope({deployments:[activeDeployment,...closedDeployments.result.deployments]}),result_info:{page:1,count:6,total_count:6,total_pages:1}}:closedDeployments);
   if(p===wp+'/versions/'+id(7)+'?include=modules')return response(envelope(closedVersion));
   if(p===wp+'/versions/'+id(8)+'?include=modules'&&createdVersion)return response(envelope(createdVersion));
   if(p===sp+'/versions/'+id(7))return response(envelope({id:id(7),number:7,resources:{bindings:closedVersion.bindings}}));
   if(p===sp+'/subdomain')return response(envelope(mode==='post-drift'&&createdVersion||['activate-post-drift','activate-no-data-post-drift'].includes(mode)&&activeDeployment||mode==='activate-pre-drift'?{enabled:true,previews_enabled:false}:worker.subdomain));
   if(p==='workers/domains?service='+encodeURIComponent(spec.worker))return response(envelope(++domainReads===2&&mode==='activate-no-data-domain-drift'?[{hostname:'fixture.invalid'}]:[]));
   if(p===sp+'/schedules')return response(envelope({schedules:[]}));
   if(p==='workers/scripts')return response(envelope([{id:spec.worker,routes:[]},...(++scriptReads===2&&mode==='activate-no-data-script-drift'?[{id:'unexpected-worker'}]:[])]));
   if(p==='pages/projects?page=1&per_page=10')return response(page([]));
   if(p===sp+'/settings')return response(envelope({...settings,bindings:latest.bindings}));
   if(p===sp+'/secrets')return response(envelope(latest.bindings.filter(b=>b.type==='secret_text')));
   throw Error('unexpected fixture GET '+p);
  };
  try{
   if(activating){
    localMod.exports.fixtureSetActivationPins({activeNumber:7,createdNumber:8,activeVersionHash:versionHash(id(7)),createdVersionHash:versionHash(id(8)),activeDeploymentHash:deploymentCommitment(deployment(7).id),versionCount:7,deploymentCount:5,packageDigest:witness.packageDigest,assetDigest:witness.assetDigest});
    const execute=localMod.exports.fixtureActivation({input:{...input,revision:'e'.repeat(40)},workerId,witness,authorize:auth,fetcher,clock:()=>at,report:(n,d)=>events.push([n,d]),ownerSubject:subject,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN});
    if(['activate-ok','activate-no-data'].includes(mode)){const r=await execute();assert.equal(r.quotaMode,mode==='activate-ok'?'MEASURED':'CLOSED_EXISTING_VERSION_WORKER_NO_DATA');assert.equal(r.accountQuotaVerified,mode==='activate-ok');assert.equal(r.accountUpperBoundProven,false);const q=events.find(([n])=>n==='EXISTING_RELEASE_QUOTA_EVIDENCE')?.[1];assert.equal(q.mode,r.quotaMode);if(mode==='activate-no-data'){assert.equal(q.worker.state,'NO_DATA');assert.equal(Object.hasOwn(q.worker,'requests'),false);assert.equal(domainReads,3);assert.equal(scriptReads,3);}assert.equal(r.activeVersion,8);assert.equal(r.deploymentPosts,1);assert.equal(r.versionUploads,0);assert.equal(r.sqlBatches,2);assert.equal(r.rowsWritten,0);assert.equal(r.publicationAllowed,false);assert.equal(posts,1);assert.equal(sql,2);assert.ok(r.apiCalls<=60);}
    else{await assert.rejects(execute);const pre=['activate-pre-drift','activate-no-data-domain-drift','activate-no-data-script-drift'].includes(mode)||quotaMode.startsWith('d1-')||quotaMode.startsWith('worker-');assert.equal(posts,pre?0:1);if(quotaMode.startsWith('d1-')||quotaMode.startsWith('worker-'))assert.equal(sql,0);}
    assert.equal(lineTokens,0);assert.equal(lineReads,0);const stop=posts;await assert.rejects(execute,/ORDINARY_READER_REPEAT/);assert.equal(posts,stop);continue;
   }
   const execute=localMod.exports.fixtureReleaseUpload({input:{...input,revision:'e'.repeat(40)},workerId,witness,authorize:auth,fetcher,clock:()=>at,report:(n,d)=>events.push([n,d]),ownerSubject:subject,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,messagingSecret:'1'.repeat(32),loginSecret:'2'.repeat(32),expectedVersionHash:versionHash(id(7)),expectedDeploymentHash:deploymentCommitment(deployment(7).id)});
   if(['ok','no-data'].includes(mode)){const result=await execute();assert.equal(result.quotaMode,mode==='ok'?'MEASURED':'NON_CONSUMING_WORKER_NO_DATA');assert.equal(result.accountQuotaVerified,mode==='ok');assert.equal(result.accountUpperBoundProven,false);const q=events.find(([n])=>n==='RELEASE_UPLOAD_QUOTA_EVIDENCE')?.[1];assert.equal(q.mode,result.quotaMode);assert.equal(q.accountQuotaVerified,result.accountQuotaVerified);if(mode==='no-data'){assert.equal(q.worker.state,'NO_DATA');assert.equal(Object.hasOwn(q.worker,'requests'),false);}assert.equal(result.state,'release-version-created-not-deployed');assert.equal(result.activeVersion,7);assert.equal(result.createdVersion,8);assert.equal(result.sqlBatches,2);assert.equal(result.workerPuts,0);assert.equal(result.publicationAllowed,false);assert.equal(posts,1);assert.equal(sql,2);assert.equal(lineTokens,1);assert.equal(lineReads,1);assert.ok(result.apiCalls<=60);if(mode==='ok')activationFixture=structuredClone(createdVersion);}
   else{await assert.rejects(execute);const quotaFailure=['d1-no-data','d1-high','worker-high','worker-403','worker-429','worker-malformed','worker-transport'].includes(mode);assert.equal(posts,quotaFailure||['wrong-bot','line-rate'].includes(mode)?0:1);if(quotaFailure){assert.equal(sql,0);assert.equal(lineTokens,0);assert.equal(lineReads,0);}}
   const stop=posts;await assert.rejects(execute,/ORDINARY_READER_REPEAT/);assert.equal(posts,stop);
   assert.ok(events.every(([,d])=>!JSON.stringify(d).includes('1'.repeat(32))));
  }finally{db.close()}
 }
 console.log('GEN53 scoped upload transport: measured or genuine Worker NO_DATA, one Version POST/two SELECT batches, D1 missing/high/Worker high/HTTP/malformed/transport denied, LINE/unknown/closure stop, no retry PASS');
}
async function observeOrdinary(mode,initialRelease=false){
 const selectedPack=initialRelease?{...pack,main:require('../scripts/app-native-production-normal-package.cjs').initialReleaseModuleName,modules:{[require('../scripts/app-native-production-normal-package.cjs').initialReleaseModuleName]:source}}:pack;
 const {ordinarySchemaPlan}=require('../scripts/app-native-production-last-access-schema.cjs');
 const {publicBindingPlan}=require('../scripts/app-native-production-normal-package.cjs');
 const {pdfConfig}=require('../scripts/app-native-production-normal-package.cjs');
 const priorRevision='c'.repeat(40), priorId=id(4), schema=ordinarySchemaPlan();
 const expected=rev=>publicBindingPlan({...input,revision:rev},{lastAccessSchemaVerified:true}).bindings.concat([...priorSecrets,'APP_NATIVE_RECEIPT_GAS_KEY'].map(name=>({name,type:'secret_text'})));
 const w={id:workerId,name:spec.worker,deployed_on:'2026-12-05T11:34:33Z',subdomain:{enabled:false,previews_enabled:false},observability:{enabled:false},logpush:false};
 const ds=items=>({...envelope({deployments:items}),result_info:{page:1,count:items.length,total_count:items.length,total_pages:1}});
 let post=false,at=now,calls=0,sql=0,graph=0,versionReads=0,workerReads=0,authorizations=0,sessions=0,bucketCalls=0,puts=0,ordinaryVersion=null,witness=null,denyWrite=false;
 const workerMissingMode=mode.startsWith('authorized-initial-worker-missing-');
 const unifiedMode=mode.startsWith('authorized-initial-unified-'),unifiedRecovery=mode.startsWith('recovery-initial-auth-unified-');
 const authorizedMode=mode.startsWith('authorized-'),exceptionMode=mode.startsWith('authorized-exception-'),providerShape=mode==='authorized-exception-provider-shape'||mode.startsWith('runner-settings-');
 const friendshipMode=mode.startsWith('recovery-initial-friendship-'),friendshipDb=friendshipMode?fixture():null;
 const recoveryMode=mode.startsWith('recovery-'),reusableRecovery=mode.startsWith('recovery-reusable-'),unknownRecovery=mode.startsWith('recovery-unknown-')||reusableRecovery;
 const runnerMode=mode.startsWith('runner-')||authorizedMode||recoveryMode;const bucketPlan=mode==='runner-six-buckets'?6:mode==='runner-five-buckets'?5:3;
 const auth=async()=>{authorizations++;if(denyWrite)throw Error('fixture original write permit expired');return true};auth.assertLocal=()=>true;
 const fetcher=async(url,o)=>{
  calls++;
  if(url==='https://api.cloudflare.com/client/v4/graphql'){
   assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_ANALYTICS_TOKEN);graph++;
   const q=JSON.parse(o.body).query;
   assert.ok(q.includes('EntryQuota')||q.includes('ProductionWorkerQuota'));
   const isD1=q.includes('EntryQuota');
   if(friendshipMode&&denyWrite){
    const suffix=mode.split('-friendship-')[1];
    if(isD1&&suffix==='missing')return response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[]}]}}});
    if(isD1&&suffix==='d1-high')return response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:day},sum:{rowsRead:3450000,rowsWritten:37}}]}]}}});
    if(!isD1&&suffix==='worker-missing')return response({data:{viewer:{accounts:[{workersInvocationsAdaptive:[]}]}}});
    if(!isD1&&suffix==='worker-high')return response({data:{viewer:{accounts:[{workersInvocationsAdaptive:[{sum:{requests:69000}}]}]}}});
    if(!isD1&&suffix==='worker-denied')return response({},403);
    if(!isD1&&suffix==='worker-rate')return response({},429);
    if(!isD1&&suffix==='worker-malformed')return response({data:{viewer:{accounts:[]}}});
    if(!isD1&&suffix==='worker-transport')throw Error('connection lost');
   }
   if(unifiedMode||unifiedRecovery&&denyWrite){
    if((isD1&&mode.endsWith('-d1-denied'))||(!isD1&&mode.endsWith('-worker-denied')))return response({},403);
    if(!isD1&&mode.endsWith('-rate'))return response({},429);
    if(!isD1&&mode.endsWith('-malformed'))return response({data:{viewer:{accounts:[]}}});
    if(!isD1&&mode.endsWith('-transport'))throw Error('connection lost');
    const suffix=mode.split('-unified-')[1];
    const missingD1=['both','d1','worker-high','worker-denied','rate','malformed','transport','rows','write','prior','revoked-before-sql','revoked-after-sql','evidence-after-sql'].includes(suffix);
    const missingWorker=['both','worker','d1-high','rows','write','prior','revoked-before-sql','revoked-after-sql','evidence-after-sql'].includes(suffix);
    return response({data:{viewer:{accounts:[isD1?{d1AnalyticsAdaptiveGroups:missingD1?[]:[{dimensions:{date:day},sum:{rowsRead:suffix==='d1-high'?3450000:2953,rowsWritten:37}}]}:{workersInvocationsAdaptive:missingWorker?[]:[{sum:{requests:suffix==='worker-high'?69000:42}}]}]}}});
   }
   if(workerMissingMode&&!isD1&&mode.endsWith('-denied'))return response({},403);
   if(workerMissingMode&&!isD1&&mode.endsWith('-rate'))return response({},429);
   if(workerMissingMode&&!isD1&&mode.endsWith('-malformed'))return response({data:{viewer:{accounts:[]}}});
   if(workerMissingMode&&!isD1&&mode.endsWith('-transport'))throw Error('connection lost');
   if(unknownRecovery&&denyWrite&&mode==='recovery-unknown-denied')return response({},403);
   if(unknownRecovery&&denyWrite&&mode==='recovery-unknown-rate')return response({},429);
   if(unknownRecovery&&denyWrite&&mode==='recovery-unknown-malformed')return response({data:{viewer:{accounts:[]}}});
   if(unknownRecovery&&denyWrite&&mode==='recovery-unknown-high'&&isD1)return response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{dimensions:{date:day},sum:{rowsRead:3450000,rowsWritten:37}}]}]}}});
   if(exceptionMode&&((isD1&&mode==='authorized-exception-denied')||(!isD1&&mode==='authorized-exception-worker-denied')))return response({},403);
   if(exceptionMode&&mode==='authorized-exception-rate')return response({},429);
   if(exceptionMode&&mode==='authorized-exception-malformed')return response({data:{viewer:{accounts:[]}}});
   const dMissing=mode==='authorized-initial-worker-missing-d1'||mode==='recovery-initial-no-data'&&denyWrite||unknownRecovery&&denyWrite&&mode!=='recovery-reusable-measured'&&mode!=='recovery-reusable-worker-missing'||['no-data','runner-no-data','authorized-initial-no-data','authorized-exception-both','authorized-exception-d1','authorized-exception-worker-high','authorized-exception-worker-denied','authorized-exception-provider-shape'].includes(mode);
   const wMissing=workerMissingMode&&!mode.endsWith('-measured')&&!mode.endsWith('-high')||unknownRecovery&&denyWrite&&mode!=='recovery-reusable-measured'&&mode!=='recovery-reusable-d1-missing'||['authorized-exception-both','authorized-exception-worker','authorized-exception-provider-shape'].includes(mode);
   return response({data:{viewer:{accounts:[isD1?{d1AnalyticsAdaptiveGroups:dMissing?[]:[{dimensions:{date:day},sum:{rowsRead:['authorized-exception-d1-high','authorized-initial-worker-missing-d1-high'].includes(mode)?3450000:2953,rowsWritten:37}}]}:{workersInvocationsAdaptive:wMissing?[]:[{sum:{requests:['authorized-exception-worker-high','authorized-initial-worker-missing-high'].includes(mode)?69000:42}}]}]}}});
  }
  if(recoveryMode&&denyWrite&&o.method!=='GET'&&url!=='https://api.cloudflare.com/client/v4/graphql'&&url!==root+'d1/database/'+databaseId+'/query')throw Error('recovery attempted mutation');
  if(runnerMode&&url===root+sp+'/assets-upload-session'){
   assert.equal(o.method,'POST');sessions++;assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);
   const hashes=Object.values(JSON.parse(o.body).manifest).slice(0,bucketPlan).map(x=>[x.hash]);
   return response(envelope({jwt:'fixture.session.token',buckets:hashes}));
  }
  if(runnerMode&&url===root+'workers/assets/upload?base64=true'){
   assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer fixture.session.token');bucketCalls++;
   if(mode==='runner-asset-unknown')throw Error('connection lost');
   return bucketCalls===bucketPlan?response(envelope({jwt:'fixture.complete.token'}),201):response(envelope(null),202);
  }
  if(runnerMode&&url===root+sp+'?bindings_inherit=strict'){
   assert.equal(o.method,'PUT');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);puts++;
   const meta=JSON.parse(await o.body.get('metadata').text());assert.equal(meta.bindings.filter(b=>b.type==='inherit').length,6);assert.equal(meta.assets.jwt,'fixture.complete.token');
   assert.equal(meta.main_module,selectedPack.main);assert.equal(meta.bindings.find(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED').text,'false');
   ordinaryVersion={id:id(5),number:5,urls:[],created_on:date,main_module:selectedPack.main,compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},annotations:meta.annotations,modules:[{name:selectedPack.main,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}],assets:{config:pdfConfig},bindings:expected(revision)};
   post=!['recovery-prior','recovery-initial-prior','recovery-initial-auth-prior','recovery-initial-auth-unified-prior'].includes(mode);if(recoveryMode){denyWrite=true;if(mode!=='recovery-expired')throw Error('connection lost');}
   if(['runner-put-unknown','authorized-initial-put-unknown'].includes(mode))throw Error('connection lost');
   return response(envelope({id:spec.worker,has_assets:true,cache_options:{enabled:false}}));
  }
  if(o.method==='POST'&&friendshipMode&&denyWrite){
   assert.equal(url,root+'d1/database/'+databaseId+'/query');assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);
   const plan=require('../scripts/app-native-production-last-access-schema.cjs').makeInitialFriendshipPlan(subject),idx=sql-2;
   assert.deepEqual(JSON.parse(o.body),{batch:plan.batches[idx]});sql++;
   if(idx===1&&mode.endsWith('-unknown'))throw Error('connection lost');
   friendshipDb.exec('BEGIN IMMEDIATE');try{const results=plan.batches[idx].map(q=>({success:true,results:friendshipDb.prepare(q.sql).all(...q.params).map(r=>({...r})),meta:{rows_read:236,rows_written:0}}));friendshipDb.exec('COMMIT');return response(envelope(results))}catch(e){friendshipDb.exec('ROLLBACK');throw e}
  }
  if(o.method==='POST'){
   assert.equal(url,root+'d1/database/'+databaseId+'/query');assert.deepEqual(JSON.parse(o.body),{batch:[schema.query]});assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);sql++;
   if(mode==='unknown-sql')throw Error('connection lost');
   return response(envelope([{success:true,results:mode==='bad-schema'?schema.objects.slice(1):schema.objects,meta:{rows_read:denyWrite&&((unknownRecovery&&mode==='recovery-unknown-rows')||(unifiedRecovery&&mode.endsWith('-rows')))?2049:163,rows_written:denyWrite&&((unknownRecovery&&mode==='recovery-unknown-write')||(unifiedRecovery&&mode.endsWith('-write')))?1:0}}]));
  }
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.body,undefined);
  if(url.includes('/zones?')){assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_ZONE_READ_TOKEN);return response(page(mode==='runner-routes-null-zone'?[{}]:[]))}
  assert.ok(url.startsWith(root));assert.equal(o.headers.authorization,'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN);
  const p=url.slice(root.length),bindings=expected(post?revision:priorRevision);
  if(p==='workers/workers?page=1&per_page=100'){workerReads++;return response(page([mode==='open-surface'?{...w,logpush:true}:w]))}
  if(p==='d1/database?page=1&per_page=100')return response(page([{name:spec.database,uuid:mode==='bad-target'||mode==='authorized-metadata-drift'?id(9):databaseId}]));
  if(p===wp)return response(envelope(mode==='open-surface'?{...w,logpush:true}:w));
  if(p===sp+'/subdomain')return response(envelope(w.subdomain));
  if(p==='workers/domains?service='+encodeURIComponent(spec.worker))return response(envelope([]));
  if(p===sp+'/schedules')return response(envelope({schedules:[]}));
  if(p==='workers/scripts')return response(envelope([{id:spec.worker,...(mode==='runner-routes-omitted'?{}:{routes:(mode.includes('routes-null')||providerShape)?null:mode==='runner-routes-present'?[{}]:mode==='runner-routes-malformed'?false:[]})}]));
  if(p==='pages/projects?page=1&per_page=10')return response(page(mode==='runner-routes-null-pages'?[{}]:[]));
  if(p===wp+'/versions?page=1&per_page=100'){const v=post?inv([5,4,3,2]):['authorized-prior-drift','authorized-initial-prior-drift'].includes(mode)?inv([5,3,2]):beforeV;return response(providerShape?{...v,result_info:{page:1,count:v.result.length,total_count:v.result.length,per_page:100}}:mode==='runner-inventory-provider-shape'?{...v,result_info:{total_count:v.result.length}}:v)}
  if(p===sp+'/deployments?page=1&per_page=100')return response(mode==='missing-page'?envelope({deployments:old.slice(0,1)}):mode==='runner-inventory-provider-shape'?envelope({deployments:post?next:old}):ds(post?next:old));
  if(p===sp+'/versions/'+(post?id(5):priorId)){versionReads++;const runtime={compatibility_date:mode==='runner-settings-runtime-date'?'2026-11-25':'2026-11-24',...(mode==='runner-settings-runtime-cache-missing'?{}:{cache_options:{enabled:mode==='runner-settings-runtime-cache-enabled'}}),...(mode==='runner-settings-runtime-flags'?{compatibility_flags:['nodejs_compat']}:mode==='runner-settings-runtime-flags-null'?{compatibility_flags:null}:{})};return response(envelope({id:post?id(5):priorId,number:post?5:4,resources:{bindings,...(providerShape?{script_runtime:runtime}:{})}}))}
  if(p===wp+'/versions/'+id(5)+'?include=modules'){versionReads++;if(runnerMode){const v=['runner-post-drift','recovery-initial-code-drift'].includes(mode)?{...ordinaryVersion,modules:[]}:ordinaryVersion;return response(envelope(v))}return response(envelope({id:id(5),number:5,modules:[],...(mode==='alternative'?{}:{bindings})}))}
  if(p===sp+'/settings'){const settings={compatibility_date:'2026-11-24',compatibility_flags:[],cache_options:{enabled:false},observability:{enabled:false},logpush:false,bindings};if(providerShape){delete settings.compatibility_flags;delete settings.cache_options;if(mode==='runner-settings-worker-source'){delete settings.observability;delete settings.logpush;delete settings.compatibility_date}if(mode==='runner-settings-explicit-cache')settings.cache_options={enabled:true};if(mode==='runner-settings-explicit-flags')settings.compatibility_flags=['nodejs_compat'];if(mode==='runner-settings-explicit-observability')settings.observability={enabled:true};if(mode==='runner-settings-explicit-logpush')settings.logpush=true;if(mode==='runner-settings-null')settings.cache_options=null}return response(envelope(settings))}
  if(p===sp+'/secrets')return response(envelope(bindings.filter(b=>b.type==='secret_text')));
  throw Error('unexpected read');
 };
 if(recoveryMode&&initialRelease&&!mode.startsWith('recovery-initial-auth-')&&!friendshipMode){
  await assert.rejects(()=>mod.exports.fixtureInitialReleaseRunner({input,workerId,priorId,priorRevision,pack:selectedPack,assets,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:auth,fetcher,clock:()=>at,report:(n,x)=>{if(n==='INITIAL_RELEASE_CLOSED_UPLOAD_INTENT')witness=x}}),/UPLOAD_RESULT_UNKNOWN_NO_RETRY/);
  assert.equal(witness.kind,'zs-initial-candidate-closed-put-witness-v1');assert.equal(puts,1);assert.equal(sql,2);assert.equal(denyWrite,true);
  const startCalls=calls,startSessions=sessions,startBuckets=bucketCalls;
  at=now+7200000;
  const readAuth=async()=>true;readAuth.assertLocal=()=>true;
  const opts={input,workerId,priorRevision,priorVersionHash:witness.priorVersionHash,priorDeploymentHash:witness.priorDeploymentHash,recoveryWitness:witness,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:readAuth,fetcher,clock:()=>at};
  assert.throws(()=>mod.exports.createOrdinaryObservationReader(opts),/RECOVERY_WITNESS/);
  assert.throws(()=>mod.exports.fixtureInitialReleaseRecoveryReader({...opts,priorVersionHash:'f'.repeat(64)}),/INITIAL_RELEASE_READBACK_PIN/);
  assert.throws(()=>mod.exports.fixtureInitialReleaseRecoveryReader({...opts,recoveryWitness:{...witness,kind:'zs-normal-closed-put-witness-v1'}}),/RECOVERY_WITNESS/);
  assert.equal(calls,startCalls);
  const reader=mod.exports.fixtureInitialReleaseRecoveryReader(opts);
  if(mode==='recovery-initial-no-data')await assert.rejects(()=>reader.recover(),/NO_DATA/);
  else if(mode==='recovery-initial-code-drift')await assert.rejects(()=>reader.recover(),/RECOVERY_CODE/);
  else{
   const r=await reader.recover();assert.equal(r.state,post?'updated-state-observed':'prior-state-observed-no-retry');assert.equal(r.sourceRevision,revision);assert.equal(r.readOnly,true);assert.equal(r.rowsWritten,0);assert.equal(r.retryAllowed,false);assert.equal(r.deploymentAllowed,false);assert.equal(r.publicationAllowed,false);assert.equal(r.apiCalls,calls-startCalls);assert.ok(r.apiCalls<=60);assert.equal(sql,3);
  }
  const stop=calls;await assert.rejects(()=>reader.recover(),/ORDINARY_READER_REPEAT/);assert.equal(calls,stop);assert.equal(puts,1);assert.equal(sessions,startSessions);assert.equal(bucketCalls,startBuckets);return;
 }
 if(recoveryMode){
  await assert.rejects(()=>(initialRelease?mod.exports.fixtureInitialReleaseRunner:mod.exports.runOrdinaryClosedCandidate)({input,workerId,priorId,priorRevision,pack:selectedPack,assets,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:auth,fetcher,clock:()=>at,report:(n,x)=>{if(n===(initialRelease?'INITIAL_RELEASE_CLOSED_UPLOAD_INTENT':'ORDINARY_CLOSED_UPLOAD_INTENT'))witness=x}}));
  assert.ok(witness);assert.equal(puts,1);assert.equal(sql,2);
  if(friendshipMode){
   at=now+7200000;const rev='e'.repeat(40),authEnv={...env,GITHUB_SHA:rev,ZS_APP_PROD_EXPECTED_SHA:rev},a=async()=>true;a.assertLocal=()=>true;
   const plan=require('../scripts/app-native-production-last-access-schema.cjs').makeInitialFriendshipPlan(subject);
   const pin={revision:rev,witness,planDigest:plan.digest};
   mod.exports.fixtureFriendshipAuthority(a,pin);
   const run=()=>mod.exports.runAuthorizedInitialFriendship({env:authEnv,authorize:a,proveMain:async x=>x===rev,fetcher,githubFetcher:async()=>{throw Error('fixture GitHub unexpected')},clock:()=>at});
   try{
    const suffix=mode.split('-friendship-')[1];
    if(['missing','d1-high','worker-high','worker-denied','worker-rate','worker-malformed','worker-transport'].includes(suffix)){
     await assert.rejects(run,suffix==='missing'?/NO_DATA/:suffix==='d1-high'?/NO_GO_QUOTA/:suffix==='worker-high'?/WORKER_RESERVE/:suffix==='worker-denied'?/WORKER_ANALYTICS_HTTP/:suffix==='worker-rate'?/REST_RETRY_AFTER|WORKER_ANALYTICS_UNAVAILABLE/:suffix==='worker-malformed'?/WORKER_ANALYTICS_UNKNOWN/:/WORKER_ANALYTICS_UNAVAILABLE/);
     assert.equal(sql,2);assert.equal(friendshipDb.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'app_entry_friendship%'").get().n,0);
    }
    else if(mode.endsWith('-unknown')){await assert.rejects(run,/FRIENDSHIP_DDL_RESULT_UNKNOWN_NO_RETRY/);assert.equal(sql,4)}
    else{const result=await run();assert.equal(result.state,'initial-friendship-schema-verified');assert.equal(result.activeVersion,5);assert.equal(result.sqlBatches,3);assert.equal(result.workerPuts,0);assert.equal(result.rowsWritten,0);assert.equal(result.publicationAllowed,false);assert.equal(result.quotaMode,suffix==='worker-missing'?'NON_CONSUMING_WORKER_NO_DATA':'MEASURED');assert.equal(result.accountQuotaVerified,suffix!=='worker-missing');assert.equal(result.accountUpperBoundProven,false);assert.equal(sql,5);assert.ok(result.apiCalls<=60);assert.equal(friendshipDb.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'app_entry_friendship%'").get().n,3)}
    assert.equal(puts,1);const stop=calls;await assert.rejects(run,/FRIENDSHIP_CONSUMED/);assert.equal(calls,stop);
   }finally{friendshipDb.close()}return;
  }
  const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753,rbId=442284342,runNumber=unknownRecovery&&!reusableRecovery?8:99,runId=90000901,permitId=unknownRecovery&&!reusableRecovery?7472689050:90000902,sourceId=unknownRecovery&&!reusableRecovery?47751453628:90000903,sourcePermit=unknownRecovery&&!reusableRecovery?7472019144:90000904,approvalId=90000905,rb='.github/workflows/app-native-production-normal-readback.yml',wf='.github/workflows/app-native-production-normal-closed.yml';
  // Later reconciliation uses a different current revision and fresh permit.
  at=now+7200000;const rev='e'.repeat(40);
  const authEnv={...env,GITHUB_SHA:rev,ZS_APP_PROD_EXPECTED_SHA:rev,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+rb+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber)};
  const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:rev,permit_record:String(permitId),ordinary_readback:initialRelease?'false':'true',...(initialRelease?{initial_release_readback:'true'}:{})},ref:'main'};
  const sourceScope={revision,workflowId,runNumber:unknownRecovery&&!reusableRecovery?8:50,targetHash,priorVersionHash:witness.priorVersionHash,priorDeploymentHash:witness.priorDeploymentHash,priorRevision};
  const sourceP={kind:'zs-prod-ordinary-closed-permit-v1',approvalRecord:approvalId,...sourceScope,validUntil:new Date(now+600000).toISOString()},sourceA={kind:'zs-prod-ordinary-closed-approval-v1',...sourceScope};
  const p={kind:'zs-prod-ordinary-readback-permit-v1',revision:rev,workflowId:rbId,runNumber,sourceRunId:sourceId,sourcePermitId:sourcePermit,witness,validUntil:new Date(at+600000).toISOString()};
  if(unknownRecovery){
   const policy={riskRecord:7470234276,evidenceRecord:7470076631,diagnosticRun:47736571341,risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:3,maxReportedRowsReadPerCall:2048,maxWorkerPuts:1,maxAssetBuckets:6};
   Object.assign(sourceP,{kind:'zs-prod-ordinary-closed-unknown-quota-permit-v1',...policy});Object.assign(sourceA,{kind:'zs-prod-ordinary-closed-unknown-quota-approval-v1',...policy});
   Object.assign(p,{kind:'zs-prod-ordinary-readback-unknown-quota-permit-v1',riskRecord:7472270251,evidenceRecord:7472167837,risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:1,maxReportedRowsReadPerCall:2048,maxWorkerPuts:0,maxAssetBuckets:0});
   if(mode==='recovery-unknown-overbroad')p.maxSqlCalls=2;
   if(mode==='recovery-unknown-witness')p.witness={...witness,packageDigest:'f'.repeat(64)};
   if(mode==='recovery-unknown-source')p.sourceRunId++;
   if(mode==='recovery-unknown-unapproved'){p.kind='zs-prod-ordinary-readback-permit-v1';for(const k of ['riskRecord','evidenceRecord','risk','maxSqlCalls','maxReportedRowsReadPerCall','maxWorkerPuts','maxAssetBuckets'])delete p[k]}
  }
  if(reusableRecovery){
   Object.assign(p,{kind:'zs-prod-ordinary-readback-unknown-quota-permit-v2',approvalRecord:90000906,evidenceRecord:90000907});
   delete p.riskRecord;
   if(mode==='recovery-reusable-old-source')p.sourceRunId=47751453628;
   if(mode==='recovery-reusable-alias')p.approvalRecord=p.evidenceRecord;
   if(mode==='recovery-reusable-overbroad')p.maxWorkerPuts=1;
   if(mode==='recovery-reusable-no-approval')delete p.approvalRecord;
   if(mode==='recovery-reusable-tampered-permit')p.witness={...witness,assetDigest:'f'.repeat(64)};
  }
  if(mode==='recovery-wrong-witness')p.witness={...witness,priorVersionHash:'f'.repeat(64)};
  const comment=(id,body,time)=>({id,body:JSON.stringify(body),issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:new Date(time).toISOString(),updated_at:new Date(time).toISOString()});
  const record=(id,workflow_id,number,head_sha,path,time)=>({id,workflow_id,run_number:number,run_attempt:1,head_sha,head_branch:'main',event:'workflow_dispatch',path,status:'in_progress',conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:new Date(time).toISOString()});
  const current=record(runId,rbId,runNumber,rev,rb,at-10000),original={...record(sourceId,workflowId,unknownRecovery&&!reusableRecovery?8:50,revision,wf,now-10000),status:'completed',conclusion:'failure',updated_at:new Date(now+10000).toISOString()};
  const responses=new Map([['/issues/comments/'+permitId,comment(permitId,p,at-20000)],['/issues/comments/'+sourcePermit,comment(sourcePermit,sourceP,now-120000)],['/issues/comments/'+approvalId,comment(approvalId,sourceA,now-180000)],['/actions/runs/'+runId,current],['/actions/runs/'+sourceId,original]]);
  if(unknownRecovery){
   const policy={...comment(7472270251,'',now+30000),body:'ユーザー原文「承認します。作業を継続して下さい。」 #8 run47751453628の読取り専用確認 固定catalog SELECT最大1回'};
   const evidence={...comment(7472167837,'',now+20000),issue_url:'https://api.github.com/repos/'+repo+'/issues/981',body:'sole witness\n\x60\x60\x60json\n'+JSON.stringify(witness)+'\n\x60\x60\x60'};
   if(mode==='recovery-unknown-edited')policy.updated_at=new Date(now+40000).toISOString();
   if(mode==='recovery-unknown-evidence-edited')evidence.updated_at=new Date(now+40000).toISOString();
   responses.set('/issues/comments/7472270251',policy);responses.set('/issues/comments/7472167837',evidence);
  }
  if(reusableRecovery){
   const pins={sourceRunId:sourceId,sourceRunNumber:50,sourcePermitId:sourcePermit,sourceApprovalId:approvalId};
   const authorizationIntent={kind:'zs-prod-ordinary-authorized-intent-v1',...pins,sourceRevision:revision,targetHash,witnessDigest:hash(JSON.stringify(witness))};
   const ev={kind:'zs-prod-ordinary-readback-source-witness-v2',...pins,soleIntentCount:1,authorizedIntentCount:1,witness,authorizationIntent};
   if(mode==='recovery-reusable-missing-intent')delete ev.authorizationIntent;
   if(mode==='recovery-reusable-other-permit')authorizationIntent.sourcePermitId++;
   if(mode==='recovery-reusable-other-approval')authorizationIntent.sourceApprovalId++;
   if(mode==='recovery-reusable-intent-hash')authorizationIntent.witnessDigest='f'.repeat(64);
   if(mode==='recovery-reusable-multiple-auth-intents')ev.authorizedIntentCount=2;
   const ap={kind:'zs-prod-ordinary-readback-unknown-quota-approval-v2',revision:rev,workflowId:rbId,runNumber,...pins,sourceRevision:revision,targetHash,evidenceRecord:90000907,risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:1,maxReportedRowsReadPerCall:2048,maxWorkerPuts:0,maxAssetBuckets:0};
   if(mode==='recovery-reusable-wrong-approval')ap.runNumber--;
   if(mode==='recovery-reusable-wrong-source-approval')ap.sourceApprovalId++;
   if(mode==='recovery-reusable-wrong-evidence')ev.sourceRunId++;
   if(mode==='recovery-reusable-multiple-intents')ev.soleIntentCount=2;
   if(mode==='recovery-reusable-tampered-evidence')ev.witness={...witness,packageDigest:'f'.repeat(64)};
   const ec=comment(90000907,ev,now+20000),ac=comment(90000906,ap,now+30000);
   if(mode==='recovery-reusable-edited')ac.updated_at=new Date(now+40000).toISOString();
   if(mode==='recovery-reusable-evidence-edited')ec.updated_at=new Date(now+40000).toISOString();
   if(mode==='recovery-reusable-stale-approval')ac.created_at=ac.updated_at=new Date(now+5000).toISOString();
   if(mode==='recovery-reusable-nonowner')ac.author_association='MEMBER';
   if(mode==='recovery-reusable-cross-issue')ec.issue_url='https://api.github.com/repos/'+repo+'/issues/981';
   responses.set('/issues/comments/90000907',ec);responses.set('/issues/comments/90000906',ac);
   if(mode==='recovery-reusable-source-success')original.conclusion='success';
  }
  if(initialRelease){
   const pins={sourceRunId:sourceId,sourceRunNumber:50,sourcePermitId:sourcePermit,sourceApprovalId:approvalId};
   Object.assign(original,{head_branch:'production',event:'push'});
   const ps={...sourceScope,previousProductionRevision:'f'.repeat(40)};
   const sp={kind:'zs-prod-production-push-initial-release-closed-permit-v1',approvalRecord:approvalId,...ps,validUntil:new Date(now+600000).toISOString()};
   const sa={kind:'zs-prod-production-push-initial-release-closed-approval-v1',...ps};
   Object.assign(p,{kind:'zs-prod-initial-release-readback-permit-v1',approvalRecord:90000906,evidenceRecord:90000907});
   const ev={kind:'zs-prod-initial-release-readback-source-witness-v1',...pins,soleIntentCount:1,authorizedIntentCount:1,witness,authorizationIntent:{kind:'zs-prod-initial-release-authorized-intent-v1',...pins,sourceRevision:revision,targetHash,witnessDigest:hash(JSON.stringify(witness))}};
   const ap={kind:'zs-prod-initial-release-readback-approval-v1',revision:rev,workflowId:rbId,runNumber,...pins,sourceRevision:revision,targetHash,evidenceRecord:90000907};
   if(unifiedRecovery){
    const limits={risk:'ACCOUNT_DAILY_BOUND_UNPROVEN',maxSqlCalls:1,maxReportedRowsReadPerCall:2048,maxWorkerPuts:0,maxAssetBuckets:0};
    const sourceLimits={...limits,maxSqlCalls:3,maxWorkerPuts:1,maxAssetBuckets:6};
    Object.assign(sp,{kind:'zs-prod-production-push-initial-release-unknown-quota-permit-v1',...sourceLimits});Object.assign(sa,{kind:'zs-prod-production-push-initial-release-unknown-quota-approval-v1',...sourceLimits});
    Object.assign(p,{kind:'zs-prod-initial-release-readback-unknown-quota-permit-v1',...limits});Object.assign(ap,{kind:'zs-prod-initial-release-readback-unknown-quota-approval-v1',...limits});
    if(mode.endsWith('-wrong-source'))original.conclusion='success';
    if(mode.endsWith('-wrong-intent'))ev.authorizationIntent.witnessDigest='f'.repeat(64);
    if(mode.endsWith('-overbroad'))p.maxWorkerPuts=1;
    if(mode.endsWith('-wrong-approval'))ap.kind='zs-prod-initial-release-readback-approval-v1';
   }
   if(mode==='recovery-initial-auth-wrong-source')original.conclusion='success';
   if(mode==='recovery-initial-auth-old-permit')sp.kind='zs-prod-ordinary-closed-permit-v1';
   if(mode==='recovery-initial-auth-wrong-intent')ev.authorizationIntent.witnessDigest='f'.repeat(64);
   if(mode==='recovery-initial-auth-overbroad')p.maxWorkerPuts=1;
   responses.set('/issues/comments/'+permitId,comment(permitId,p,at-20000));
   responses.set('/issues/comments/'+sourcePermit,comment(sourcePermit,sp,now-120000));
   responses.set('/issues/comments/'+approvalId,comment(approvalId,sa,now-180000));
   responses.set('/issues/comments/90000907',comment(90000907,ev,now+20000));
   responses.set('/issues/comments/90000906',comment(90000906,ap,now+30000));
  }
  if(mode==='recovery-wrong-source')original.conclusion='success';
  let authorizedOnce=false;
  const initialRevoked=['recovery-initial-auth-revoked-before-sql','recovery-initial-auth-revoked-after-sql','recovery-initial-auth-evidence-after-sql'].includes(mode)||unifiedRecovery&&['revoked-before-sql','revoked-after-sql','evidence-after-sql'].some(x=>mode.endsWith(x));
  const revokedMode=initialRevoked||mode==='recovery-reusable-revoked-before-sql'||mode==='recovery-reusable-revoked-after-sql'||mode==='recovery-reusable-evidence-after-sql';
  const gf=async(url,o)=>{
   assert.equal(o.method,'GET');const key=url.split(repo)[1];let x=responses.get(key);
   if(authorizedOnce&&mode.endsWith('-revoked-before-sql')&&key==='/issues/comments/90000906'&&graph>=4&&sql===2)x={...x,updated_at:new Date(at).toISOString()};
   if(authorizedOnce&&mode.endsWith('-revoked-after-sql')&&key==='/issues/comments/90000906'&&sql===3)x=null;
   if(authorizedOnce&&mode.endsWith('-evidence-after-sql')&&key==='/issues/comments/90000907'&&sql===3)x={...x,body:'{}'};
   return new Response(JSON.stringify(x??{}),{status:x?200:404});
  };
  const proveMain=async x=>x===rev,authorization=await (initialRelease?mod.exports.fixtureInitialReleaseReadbackAuthorization:mod.exports.ordinaryReadbackAuthorization)({env:authEnv,event,proveMain,fetcher:gf,clock:()=>at});
  const end=calls;
  if(initialRelease&&!initialRevoked&&(!unifiedRecovery&&!['recovery-initial-auth-ok','recovery-initial-auth-prior'].includes(mode)||unifiedRecovery&&['wrong-source','wrong-intent','overbroad','wrong-approval'].some(x=>mode.endsWith(x)))){await assert.rejects(authorization);assert.equal(calls,end);return}
  if(['recovery-wrong-witness','recovery-wrong-source','recovery-unknown-overbroad','recovery-unknown-witness','recovery-unknown-source','recovery-unknown-edited','recovery-unknown-evidence-edited'].includes(mode)||reusableRecovery&&!revokedMode&&!['recovery-reusable-ok','recovery-reusable-measured','recovery-reusable-worker-missing','recovery-reusable-d1-missing'].includes(mode)){await assert.rejects(authorization);assert.equal(calls,end);return}
  assert.equal(await authorization(),true);authorizedOnce=true;
  // The actual independently authorized wrapper uses the current revision
  // for metadata only, not for the original package witness.
  const run=()=>(initialRelease?mod.exports.fixtureAuthorizedInitialReleaseReadback:mod.exports.runAuthorizedOrdinaryReadback)({env:authEnv,authorize:authorization,proveMain,fetcher,githubFetcher:gf,clock:()=>at});
  if(revokedMode){
   await assert.rejects(run,/READBACK_REUSABLE_REVOKED|GITHUB_READ/);assert.equal(puts,1);
   assert.equal(sql,mode.endsWith('-revoked-before-sql')?2:3);
   const stop=calls;await assert.rejects(run,/TERMINAL/);assert.equal(calls,stop);return;
  }
  if(unknownRecovery&&['recovery-unknown-denied','recovery-unknown-rate','recovery-unknown-malformed','recovery-unknown-high','recovery-unknown-unapproved','recovery-unknown-rows','recovery-unknown-write'].includes(mode)){
   await assert.rejects(run);assert.equal(puts,1);assert.equal(sql,mode==='recovery-unknown-rows'||mode==='recovery-unknown-write'?3:2);const stop=calls;await assert.rejects(run,/READBACK_CONSUMED/);assert.equal(calls,stop);return;
  }
  if(unifiedRecovery&&['d1-high','worker-high','d1-denied','worker-denied','rate','malformed','transport','rows','write'].some(x=>mode.endsWith(x))){await assert.rejects(run);assert.equal(puts,1);assert.equal(sql,mode.endsWith('-rows')||mode.endsWith('-write')?3:2);const stop=calls;await assert.rejects(run,/READBACK_CONSUMED/);assert.equal(calls,stop);return;}
  const result=await run();if(unknownRecovery||unifiedRecovery){const measured=mode==='recovery-reusable-measured'||mode==='recovery-initial-auth-unified-measured';assert.equal(result.quotaMode,measured?'MEASURED':'INDIVIDUALLY_APPROVED_UNKNOWN');assert.equal(result.accountQuotaVerified,measured);assert.equal(result.accountUpperBoundProven,false);assert.equal(result.rowsWritten,0)}
  assert.equal(result.state,post?'updated-state-observed':'prior-state-observed-no-retry');assert.equal(result.sourceRevision,revision);assert.equal(result.sourceRunId,sourceId);assert.equal(result.retryAllowed,false);assert.equal(result.deploymentAllowed,false);assert.equal(puts,1);assert.equal(sql,3);assert.equal(result.apiCalls,calls-end);assert.ok(result.apiCalls<=60);
  const endRecovery=calls;await assert.rejects(run,/READBACK_CONSUMED/);assert.equal(calls,endRecovery);
  await assert.rejects(()=>mod.exports.runOrdinaryClosedCandidate({input,workerId,priorId,priorRevision,pack,assets,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:authorization,fetcher,clock:()=>at}),/ORDINARY_RUNNER_NOT_ACTIVE/);assert.equal(puts,1);assert.equal(calls,endRecovery);
  return;
 }
 if(authorizedMode&&initialRelease){
  const reports=[];
  const f=await productionPushFixture({runner:true,workerMissing:workerMissingMode,unifiedMissing:unifiedMode,faultAfter:()=>mode==='authorized-initial-post-github-read'&&post});
  const run=()=>mod.exports.fixtureAuthorizedInitialReleasePushCandidate({env:f.authEnv,authorize:f.auth,proveMain:f.proveMain,fetcher,githubFetcher:f.githubFetcher,clock:()=>at,report:(n,x)=>reports.push([n,x])});
  // The new authority never works with the old ordinary runner.
  await assert.rejects(()=>mod.exports.runOrdinaryClosedCandidate({input,workerId,priorId,priorRevision,pack,assets,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:f.auth,fetcher,clock:()=>at}),/ORDINARY_RUNNER_NOT_ACTIVE/);assert.equal(calls,0);
  if(['authorized-initial-ok','authorized-initial-repeat','authorized-initial-worker-missing-ok','authorized-initial-worker-missing-measured'].includes(mode)||unifiedMode&&['both','d1','worker','measured'].includes(mode.split('-unified-')[1])){
   const result=await run();assert.equal(result.newNumber,5);assert.equal(result.apiCalls,calls);assert.ok(calls<=60);assert.equal(result.rowsWritten,0);assert.equal(result.publicationAllowed,false);assert.equal(result.releaseAllowed,false);assert.equal(puts,1);assert.equal(sql,3);if(workerMissingMode||unifiedMode){assert.equal(result.quotaMode,mode.endsWith('-measured')?'MEASURED':'INDIVIDUALLY_APPROVED_UNKNOWN');assert.equal(result.accountQuotaVerified,mode.endsWith('-measured'));assert.equal(result.accountUpperBoundProven,false);assert.equal(graph,2);}
  }else if(unifiedMode){await assert.rejects(run);assert.equal(sessions,0);assert.equal(puts,0);assert.equal(sql,0);assert.equal(graph,mode.endsWith('-d1-high')||mode.endsWith('-d1-denied')?1:2);}
  else if(workerMissingMode){await assert.rejects(run);assert.equal(sessions,0);assert.equal(puts,0);assert.equal(sql,0);assert.equal(graph,mode.includes('-d1')?1:2);}
  else if(mode==='authorized-initial-no-data'){await assert.rejects(run,/NO_DATA/);assert.equal(sessions,0);assert.equal(puts,0);assert.equal(sql,0);}
  else if(mode==='authorized-initial-prior-drift'){await assert.rejects(run,/ORDINARY_PRIOR_PIN/);assert.equal(sessions,0);assert.equal(puts,0);assert.equal(sql,0);}
  else if(mode==='authorized-initial-put-unknown'){await assert.rejects(run,/UPLOAD_RESULT_UNKNOWN_NO_RETRY/);assert.equal(puts,1);assert.equal(sql,2);}
  else if(mode==='authorized-initial-post-github-read'){await assert.rejects(run,/GITHUB_READ/);assert.equal(puts,1);assert.equal(sql,2);}
  else throw Error('unknown initial-release fixture');
  const intents=reports.filter(x=>x[0]==='INITIAL_RELEASE_CLOSED_UPLOAD_INTENT'),bound=reports.filter(x=>x[0]==='INITIAL_RELEASE_CLOSED_UPLOAD_AUTHORIZED_INTENT');
  assert.equal(intents.length,puts);assert.equal(bound.length,puts);assert.equal(reports.filter(x=>x[0]==='ORDINARY_CLOSED_UPLOAD_INTENT').length,0);
  if(puts){
   const witness=intents[0][1];assert.equal(witness.kind,'zs-initial-candidate-closed-put-witness-v1');
   assert.deepEqual(bound[0][1],{kind:'zs-prod-initial-release-authorized-intent-v1',sourceRunId:f.runId,sourceRunNumber:f.pins.runNumber,sourcePermitId:f.permitId,sourceApprovalId:f.approvalId,sourceRevision:revision,targetHash,witnessDigest:hash(JSON.stringify(witness))});
   assert.ok(reports.indexOf(bound[0])<reports.indexOf(intents[0]));
  }
  const end=calls;await assert.rejects(run,/INITIAL_RELEASE_PUSH_(CONSUMED|TERMINAL)/);assert.equal(calls,end);assert.ok(calls<=60);
  return;
 }
 if(authorizedMode){
  const reports=[];
  const {auth:verified,authEnv,githubFetcher,proveMain}=await ordinaryAuthFixture(exceptionMode?'runner-exception':'runner',{faultAfter:()=>mode==='authorized-post-github-read'&&post,report:(n,d)=>reports.push([n,d])});
  const run=()=>mod.exports.runAuthorizedOrdinaryCandidate({env:authEnv,authorize:verified,proveMain,fetcher,githubFetcher,clock:()=>at,report:(n,d)=>reports.push([n,d])});
  if(['authorized-ok','authorized-repeat','authorized-exception-both','authorized-exception-d1','authorized-exception-worker','authorized-exception-measured','authorized-exception-provider-shape'].includes(mode)){
   const result=await run();assert.equal(result.newNumber,5);assert.equal(result.apiCalls,calls);assert.equal(result.rowsWritten,0);assert.equal(puts,1);assert.equal(sql,3);assert.ok(calls<=60);
   if(exceptionMode){const measured=mode==='authorized-exception-measured';assert.equal(result.accountQuotaVerified,measured);assert.equal(result.accountUpperBoundProven,false);assert.equal(result.quotaMode,measured?'MEASURED':'INDIVIDUALLY_APPROVED_UNKNOWN');const e=reports.find(x=>x[0]==='ORDINARY_QUOTA_EVIDENCE')?.[1];assert.equal(e.accountQuotaVerified,measured);if(e.d1.state==='NO_DATA')assert.ok(!Object.hasOwn(e.d1,'rowsRead'));if(e.worker.state==='NO_DATA')assert.ok(!Object.hasOwn(e.worker,'requests'));assert.equal(graph,2);const end=calls;await assert.rejects(run,/ORDINARY_RUN_CONSUMED/);assert.equal(calls,end)}
   const intent=reports.filter(x=>x[0]==='ORDINARY_CLOSED_UPLOAD_INTENT'),bound=reports.filter(x=>x[0]==='ORDINARY_CLOSED_UPLOAD_AUTHORIZED_INTENT');
   assert.equal(intent.length,1);assert.equal(bound.length,1);assert.deepEqual(bound[0][1],{kind:'zs-prod-ordinary-authorized-intent-v1',sourceRunId:90000101,sourceRunNumber:50,sourcePermitId:90000102,sourceApprovalId:90000103,sourceRevision:revision,targetHash,witnessDigest:hash(JSON.stringify(intent[0][1]))});
   assert.ok(reports.indexOf(bound[0])<reports.indexOf(intent[0]));
   if(mode==='authorized-repeat'){const end=calls;await assert.rejects(run,/ORDINARY_RUN_CONSUMED/);assert.equal(calls,end)}
  }else if(mode==='authorized-post-github-read'){
   await assert.rejects(run,/GITHUB_READ/);assert.equal(puts,1);assert.equal(sql,2);assert.equal(sessions,1);
   const names=reports.map(x=>x[0]),intent=names.indexOf('ORDINARY_CLOSED_UPLOAD_INTENT'),ack=names.indexOf('ORDINARY_CLOSED_UPLOAD_ACK_NOT_FINAL'),bracket=names.indexOf('ORDINARY_CLOSED_UPLOAD_BRACKET_VERIFIED'),error=names.indexOf('ORDINARY_GITHUB_READ_FAILURE');
   assert.ok(intent>=0&&intent<ack&&ack<bracket&&bracket<error);
   assert.equal(reports[bracket][1].finalReadbackVerified,false);
   assert.equal(reports[error][1].stage,'WRITE_PERMIT');assert.equal(reports[error][1].status,403);
   const end=calls;await assert.rejects(run,/TERMINAL/);assert.equal(calls,end);assert.equal(puts,1);
  }else{await assert.rejects(run);assert.equal(sessions,0);assert.equal(puts,0);assert.equal(sql,0)}
  return;
 }
 if(runnerMode){
  const reports=[];
  const run=()=>(initialRelease?mod.exports.fixtureInitialReleaseRunner:mod.exports.runOrdinaryClosedCandidate)({input,workerId,priorId,priorRevision,pack:selectedPack,assets,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:auth,fetcher,clock:()=>at,report:(n,x)=>reports.push([n,x])});
  if(['runner-ok','runner-five-buckets','runner-routes-null','runner-routes-omitted','runner-inventory-provider-shape','runner-settings-provider','runner-settings-worker-source'].includes(mode)){
   const result=await run();assert.equal(result.newNumber,5);assert.equal(result.apiCalls,calls);assert.equal(result.rowsRead,489);assert.equal(result.rowsWritten,0);assert.equal(result.remoteAuthorized,false);assert.equal(result.releaseAllowed,false);assert.equal(sessions,1);assert.equal(bucketCalls,bucketPlan);assert.equal(puts,1);assert.equal(sql,3);assert.ok(calls<=60);
  }else if(mode.startsWith('runner-settings-')){
   await assert.rejects(run,/ORDINARY_SETTINGS/);assert.equal(sql,0);assert.equal(sessions,0);assert.equal(bucketCalls,0);assert.equal(puts,0);assert.ok(calls<=60);
  }else if(mode.startsWith('runner-routes-')){
   await assert.rejects(run);assert.equal(sessions,0);assert.equal(bucketCalls,0);assert.equal(puts,0);assert.ok(calls<=60);
  }else{
   await assert.rejects(run,mode==='runner-six-buckets'?/HTTP_BUDGET/:mode==='runner-no-data'?/NO_DATA/:mode==='runner-asset-unknown'?/ASSET_RESULT_UNKNOWN_NO_RETRY/:mode==='runner-put-unknown'?/UPLOAD_RESULT_UNKNOWN_NO_RETRY/:/VERSION_READBACK/);
   assert.ok(calls<=60);assert.equal(sessions,mode==='runner-no-data'?0:1);assert.equal(puts,['runner-put-unknown','runner-post-drift'].includes(mode)?1:0);
   if(mode==='runner-six-buckets'||mode==='runner-no-data')assert.equal(bucketCalls,0);
   if(mode==='runner-asset-unknown')assert.equal(bucketCalls,1);
   if(mode==='runner-put-unknown')assert.equal(sql,2);
  }
  if(initialRelease){const intents=reports.filter(x=>x[0]==='INITIAL_RELEASE_CLOSED_UPLOAD_INTENT');assert.equal(intents.length,puts);assert.equal(reports.filter(x=>x[0]==='ORDINARY_CLOSED_UPLOAD_INTENT').length,0);if(puts)assert.equal(intents[0][1].kind,'zs-initial-candidate-closed-put-witness-v1');}
  return;
 }
 const reader=mod.exports.createOrdinaryObservationReader({input,workerId,priorId,priorRevision,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken:env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics:env.ZS_APP_PROD_ANALYTICS_TOKEN,authorize:auth,fetcher,clock:()=>at});
 if(['ok','alternative','stale'].includes(mode)){
  const proof=await reader.prepare();assert.equal(proof.priorNumber,4);const first=calls;
  if(mode==='stale'){at+=300001;await assert.rejects(reader.readPrior);assert.equal(calls,first);return}
  const x=await reader.readPrior();assert.equal(calls,first);assert.equal(x.database.uuid,databaseId);
  await reader.readPrior();post=true;const y=await reader.readAfter();assert.equal(y.version.number,5);assert.ok(Array.isArray(y.bindings));
  assert.equal(sql,3);assert.equal(graph,2);assert.ok(workerReads>=6);assert.equal(versionReads,mode==='alternative'?4:3);
  assert.equal(reader.stats().calls,calls);assert.equal(reader.stats().remoteAuthorized,false);assert.ok(calls<=51);assert.ok(authorizations>0);
  const end=calls;await assert.rejects(reader.readAfter,/ORDINARY_READER_REPEAT/);assert.equal(calls,end);
 }else{
  await assert.rejects(reader.prepare);const end=calls;await assert.rejects(reader.prepare,/ORDINARY_READER_REPEAT/);assert.equal(calls,end);
  if(mode==='no-data'){assert.equal(graph,1);assert.equal(sql,0)}
  if(mode==='bad-target'||mode==='missing-page')assert.equal(sql,0);
 }
}
(async()=>{
 await productionPushFixture();
 // #789: authentic failed-run evidence, no new mutation authority by itself.
 {
  const verify=mod.exports.fixtureVerifyPublicPrechangeStopLog,fixtureRevision='a'.repeat(40);
  const pkg='PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_PACKAGE_VERIFIED {"revision":"'+fixtureRevision+'"}';
  const stop='PRODUCTION_INIT_PACKAGE_NO_GO_QUOTA',end='##[error]Process completed with exit code 1.';
  const log=[pkg,stop,end].join('\n');
  assert.equal(verify(log,fixtureRevision),true);
  for(const s of [[stop,pkg,end],[pkg,stop],[pkg,stop,stop,end],[pkg,'PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_UPLOAD_INTENT {}',stop,end],[pkg,'PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_ACK_NOT_FINAL {}',stop,end],[pkg,'PRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_STOP_NO_RETRY {}',stop,end],[pkg,'PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_ANALYTICS_HTTP',end]].map(a=>a.join('\n')))assert.throws(()=>verify(s,fixtureRevision),/PUBLIC_RESUME_LOG/);
  assert.throws(()=>verify(log,'b'.repeat(40)),/PUBLIC_RESUME_LOG/);
  const diagnostics=[],calls=[];
  const shared=require('../scripts/app-native-production-measured-quota.cjs'),t=Date.parse(date),d={day,observedAt:date,rowsRead:3450000,rowsWritten:0,withinReserve:true};
  await assert.rejects(()=>shared.collectQuota({account,token:'t'.repeat(48),clock:()=>t,readD1:async()=>{calls.push('d1');return d},readWorker:async()=>{calls.push('worker');throw Error('unexpected')},report:(n,v)=>diagnostics.push([n,v])}),/NO_GO_QUOTA/);
  assert.deepEqual(calls,['d1']);assert.equal(diagnostics.length,1);assert.equal(diagnostics[0][0],'PUBLIC_D1_QUOTA_MEASURED');assert.equal(diagnostics[0][1].rowsRead,3450000);assert.equal(diagnostics[0][1].decision,'STOP');assert.equal(diagnostics[0][1].readReserve,50000);
 }
 // #1078: actual shared measurement path; no extra calls, default unchanged.
 {
  const shared=require('../scripts/app-native-production-measured-quota.cjs'),at=Date.parse('2026-12-10T17:00:00Z'),observedAt=new Date(at).toISOString(),day='2026-12-10',policy='v12-2026-12-10';
  const d1={day,observedAt,rowsRead:4407208,rowsWritten:5931,withinReserve:false},worker={day,observedAt,requests:100,withinReserve:true};
  const log=[],calls=[],args={account,token:'t'.repeat(48),clock:()=>at,readPolicy:policy,readD1:async()=>{calls.push('d1');return d1},readWorker:async()=>{calls.push('worker');return worker},report:(n,v)=>log.push([n,v])};
  assert.deepEqual(await shared.collectQuota(args),{d1,worker});assert.deepEqual(calls,['d1','worker']);assert.equal(log[0][1].readCeiling,4750000);
  assert.throws(()=>shared.verifyCombinedQuota({d1,worker},at),/NO_GO_QUOTA/);
  assert.equal(shared.verifyCombinedQuota({d1:{...d1,rowsRead:4699999},worker},at,policy),true);
  for(const change of [{rowsRead:4700000},{rowsRead:5000000},{rowsWritten:68000},{withinReserve:true},{withinReserve:undefined},{rowsRead:null},{rowsRead:-1},{day:'2026-12-09'},{observedAt:new Date(at-300001).toISOString()}])assert.throws(()=>shared.verifyCombinedQuota({d1:{...d1,...change},worker},at,policy),/NO_GO_QUOTA/);
  for(const w of [{...worker,requests:69000},{...worker,withinReserve:false},{...worker,requests:null}])assert.throws(()=>shared.verifyCombinedQuota({d1,worker:w},at,policy),/WORKER_RESERVE/);
  assert.throws(()=>shared.verifyCombinedQuota({d1,worker},Date.parse('2026-12-11T00:00:00Z'),policy),/NO_GO_QUOTA/);
  assert.throws(()=>shared.verifyCombinedQuota({d1,worker},at,'other'),/NO_GO_QUOTA/);
  await assert.rejects(()=>shared.collectQuota({...args,readD1:async()=>{throw Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')}}),/NO_DATA/);
  await assert.rejects(()=>shared.collectQuota({...args,readWorker:async()=>{throw Error('PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')}}),/NO_DATA/);
 }
 // D-mode measured quota is a single implementation, not an initialization exception.
 {
  const shared=require('../scripts/app-native-production-measured-quota.cjs');
  const legacy=require('../scripts/app-native-production-initialization-preflight.cjs');
  const initialPackage=require('../scripts/app-native-production-initialization-package.cjs');
  for(const k of ['checkWorkerQuota','verifyCombinedQuota','collectQuota'])assert.equal(shared[k],legacy[k]);
  assert.equal(shared.verifyQuota,initialPackage.verifyQuota);
  const measuredAt=Date.parse(date);
  const d1={day,observedAt:date,rowsRead:10,rowsWritten:2,withinReserve:true};
  const worker={day,observedAt:date,requests:0,withinReserve:true};
  const calls=[],args={account,token:'t'.repeat(48),clock:()=>measuredAt,readD1:async()=>{calls.push('d1');return d1},readWorker:async()=>{calls.push('worker');return worker}};
  assert.deepEqual(await shared.collectQuota(args),{d1,worker});
  assert.deepEqual(calls,['d1','worker']);calls.length=0;
  await assert.rejects(()=>shared.collectQuota({...args,readD1:async()=>{calls.push('d1');return {...d1,rowsRead:3450000}}}),/PRODUCTION_INIT_PACKAGE_NO_GO_QUOTA/);
  assert.deepEqual(calls,['d1']);calls.length=0;
  await assert.rejects(()=>shared.collectQuota({...args,readWorker:async()=>{calls.push('worker');throw Error('PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')}}),/WORKER_NO_DATA/);
  assert.deepEqual(calls,['d1','worker']);
  assert.throws(()=>shared.verifyCombinedQuota({d1,worker:{...worker,requests:69000}},measuredAt),/WORKER_RESERVE/);
  assert.throws(()=>shared.verifyCombinedQuota({d1,worker:{day,state:'NO_DATA',observedAt:date}},measuredAt),/WORKER_RESERVE/);
  assert.throws(()=>shared.verifyCombinedQuota({d1:{...d1,rowsWritten:68000},worker},measuredAt),/NO_GO_QUOTA/);
  assert.throws(()=>shared.verifyCombinedQuota({d1,worker:{...worker,observedAt:new Date(measuredAt-300001).toISOString()}},measuredAt),/WORKER_RESERVE/);
 }
 for(const mode of ['ok','alternative','stale','no-data','bad-target','missing-page','bad-schema','open-surface','unknown-sql'])await observeOrdinary(mode);
 console.log('GEN17 fixed-target ordinary reader: 9/9, exact SELECT, no Workflow/DO queries, non-resend PASS');
 for(const mode of ['runner-ok','runner-five-buckets','runner-six-buckets','runner-no-data','runner-asset-unknown','runner-put-unknown','runner-post-drift'])await observeOrdinary(mode);
 console.log('GEN18 complete ordinary candidate: 7/7, unified 60-call budget, exact PUT/readback and non-resend PASS');
 for(const mode of ['runner-ok','runner-five-buckets','runner-six-buckets','runner-no-data','runner-asset-unknown','runner-put-unknown','runner-post-drift'])await observeOrdinary(mode,true);
 console.log('GEN33 initial-release closed transport fixture 7/7: existing measured quota, same 60-call budget, distinct intent and no retry PASS');
 for(const mode of ['authorized-initial-ok','authorized-initial-repeat','authorized-initial-no-data','authorized-initial-prior-drift','authorized-initial-put-unknown','authorized-initial-post-github-read'])await observeOrdinary(mode,true);
 console.log('GEN38 authenticated private initial-release wrapper: six fictional lifecycle paths, distinct intent, measured quota, prior drift and terminal no retry PASS');
 for(const suffix of ['ok','measured','d1','d1-high','high','denied','rate','malformed','transport'])await observeOrdinary('authorized-initial-worker-missing-'+suffix,true);
 console.log('GEN40 Worker-only NO_DATA: distinct approval, measured D1 required, no write on high/denied/rate/malformed/transport, no replay PASS');
 for(const suffix of ['both','d1','worker','measured','d1-high','worker-high','d1-denied','worker-denied','rate','malformed','transport'])await observeOrdinary('authorized-initial-unified-'+suffix,true);
 console.log('GEN42 unified NO_DATA closed update: 11 lifecycle cases, exact distinct grants, measured reserve and fail-closed errors, non-replay PASS');
 for(const mode of ['runner-routes-null','runner-routes-omitted','runner-routes-null-zone','runner-routes-null-pages','runner-routes-present','runner-routes-malformed'])await observeOrdinary(mode);
 console.log('GEN32 ordinary route shape: 6/6, independent empty zones/pages and no mutation on drift PASS');
 await observeOrdinary('runner-inventory-provider-shape');
 console.log('GEN35 full runner: provider optional metadata, exact history and pre/post verification PASS');
 for(const mode of ['runner-settings-provider','runner-settings-worker-source','runner-settings-runtime-date','runner-settings-runtime-cache-missing','runner-settings-runtime-cache-enabled','runner-settings-runtime-flags','runner-settings-runtime-flags-null','runner-settings-explicit-cache','runner-settings-explicit-flags','runner-settings-explicit-observability','runner-settings-explicit-logpush','runner-settings-null','authorized-exception-provider-shape'])await observeOrdinary(mode);
 console.log('GEN36 combined provider shapes: 3 valid incl actual authorization with both NO_DATA, 10 fail-before-SQL conflicts or incomplete evidence PASS');
 for(const mode of ['ok','edited','prior-drift','number','wrong-target','revision','expiry','extra','old-permit','approval-edited','approval-missing','replay','other-run','other-workflow','other-actor','run-before-permit','wrong-repo','old-main','no-mode','changed-after-proof','local-stale','main-changed'])await ordinaryAuthFixture(mode);
 for(const mode of ['authorized-ok','authorized-repeat','authorized-prior-drift','authorized-metadata-drift'])await observeOrdinary(mode);
 console.log('GEN19 ordinary per-run approval/metadata: 26/26, immutable run scope, prior pins, shared 60-call budget and no replay PASS');
 for(const mode of ['github-read-403','github-read-429','github-read-500','github-read-json','github-read-transport','github-read-redirect'])await ordinaryAuthFixture(mode);
 await observeOrdinary('authorized-post-github-read');
 console.log('GEN37: six sanitized GitHub failure shapes and one post-ACK authorization failure, no retry and no second PUT PASS');
 for(const mode of ['exception-no-acceptance','exception-edited-policy','exception-diagnostic-mismatch','exception-overbroad'])await ordinaryAuthFixture(mode);
 for(const mode of ['authorized-exception-both','authorized-exception-d1','authorized-exception-worker','authorized-exception-measured','authorized-exception-d1-high','authorized-exception-worker-high','authorized-exception-denied','authorized-exception-worker-denied','authorized-exception-rate','authorized-exception-malformed'])await observeOrdinary(mode);
 console.log('GEN33 individually approved UNKNOWN: 14/14, typed missing only, known reserve/denial/rate/malformed stop, no fake metrics or replay PASS');
 // GEN20: explicit mode only, same existing credentialed job and fence.
 const {ordinaryMode}=mod.exports;
 assert.equal(ordinaryMode({inputs:{ordinary_closed_update:'true'}}),true);
 assert.equal(ordinaryMode({inputs:{ordinary_closed_update:'false'}}),false);
 assert.equal(ordinaryMode({inputs:{}}),false);
 for(const v of [true,false,'TRUE','1','',null,{},1])assert.throws(()=>ordinaryMode({inputs:{ordinary_closed_update:v}}),/ORDINARY_MODE/);
 const y=fs.readFileSync(path.join(__dirname,'../.github/workflows/app-native-production-normal-closed.yml'),'utf8');
 assert.match(y,/ordinary_closed_update:[\s\S]*?type: boolean\s+default: false/);
 assert.match(y,/concurrency:\s+group: app-native-business-production\s+cancel-in-progress: false/);
 assert.match(y,/deploy_closed:\s+needs: offline/);
 assert.ok(y.includes("github.ref == 'refs/heads/main'")&&y.includes("github.run_attempt == '1'")&&y.includes("github.event.sender.id == 357278270")&&y.includes("inputs.expected_sha == github.sha"));
 assert.match(y,/environment: app-native-business-production/);
 assert.match(y,/permissions:\s+contents: read\s+actions: read\s+issues: read/);
 assert.equal((y.match(/^\s+run: node scripts\/app-native-production-normal-execution\.cjs\s*$/gm)||[]).length,1);
 assert.equal((y.match(/^\s+run: node scripts\/app-native-production-normal-execution\.cjs --select-production-push\s*$/gm)||[]).length,1);
 assert.equal((y.match(/^\s+run: node scripts\/app-native-production-normal-execution\.cjs --execute-initial-release-production-push\s*$/gm)||[]).length,1);
 assert.equal((y.match(/^\s+run: node scripts\/app-native-production-normal-execution\.cjs --execute-public-production-push\s*$/gm)||[]).length,1);
 assert.equal((y.match(/run: node scripts\/app-native-production-normal-execution\.cjs/g)||[]).length,4);
 const activationMode=mod.exports.initialReleaseActivationMode;
 assert.equal(activationMode({inputs:{}}),false);assert.equal(activationMode({inputs:{initial_release_existing_version_deploy:'true'}}),true);
 for(const k of ['ordinary_closed_update','initial_release_version_upload','initial_release_line_menu_prepare','initial_release_line_menu_inspect'])assert.throws(()=>activationMode({inputs:{initial_release_existing_version_deploy:'true',[k]:'true'}}),/EXISTING_RELEASE_MODE/);
 assert.throws(()=>activationMode({inputs:{initial_release_existing_version_deploy:true}}));
 await assert.rejects(()=>mod.exports.runAuthorizedExistingReleaseActivation({env:{},authorize:async()=>true,proveMain:async()=>true,fetcher:async()=>{throw Error('must not reach provider')}}),/EXISTING_RELEASE_AUTHORITY/);
 assert.match(y,/initial_release_existing_version_deploy:[\s\S]*?type: boolean\s+default: false/);
 const uploadMode=mod.exports.initialReleaseUploadMode;
 assert.equal(uploadMode({inputs:{}}),false);assert.equal(uploadMode({inputs:{initial_release_version_upload:'true'}}),true);
 for(const inputs of [{initial_release_version_upload:'true',ordinary_closed_update:'true'},{initial_release_version_upload:'yes'},{initial_release_version_upload:true}])assert.throws(()=>uploadMode({inputs}),/RELEASE_UPLOAD_MODE/);
 await assert.rejects(()=>mod.exports.runAuthorizedInitialReleaseVersionUpload({env:{},authorize:async()=>true,proveMain:async()=>true,fetcher:async()=>{throw Error('must not reach provider')}}),/RELEASE_UPLOAD_AUTHORITY/);
 assert.match(y,/initial_release_version_upload:[\s\S]*?type: boolean\s+default: false/);
 assert.ok(y.includes('!(inputs.ordinary_closed_update && inputs.initial_release_version_upload)'));
 assert.ok(y.includes("(inputs.initial_release_version_upload || inputs.entry_menu_recovery == 'inspect' || inputs.entry_menu_recovery == 'restore') && secrets.ZS_APP_PROD_MESSAGING_SECRET || ''"));
 console.log('GEN52 exclusive upload mode and existing owner environment fences PASS');
 console.log('GEN20 explicit mode and unchanged shared production workflow fences PASS');
 for(const mode of ['recovery-unknown','recovery-expired','recovery-prior','recovery-wrong-witness','recovery-wrong-source'])await observeOrdinary(mode);
 const readbackYml=fs.readFileSync(path.join(__dirname,'../.github/workflows/app-native-production-normal-readback.yml'),'utf8');
 assert.match(readbackYml,/ordinary_readback:[\s\S]*?type: boolean\s+default: false/);
 assert.match(readbackYml,/initial_release_readback:[\s\S]*?type: boolean\s+default: false/);
 assert.ok(readbackYml.includes('!(inputs.ordinary_readback && inputs.initial_release_readback)'));
 assert.ok(readbackYml.includes("'app-native-business-production'")&&readbackYml.includes("cancel-in-progress: false")&&readbackYml.includes("github.run_attempt == '1'")&&readbackYml.includes("github.event.sender.id == 357278270")&&readbackYml.includes("environment: app-native-business-production")&&readbackYml.includes("diagnose:\n    needs: offline"));
 assert.match(readbackYml,/permissions:\s+contents: read\s+actions: read\s+issues: read/);
 console.log('GEN22 separate recovery authorization and read-only transport: 5/5 PASS');
 for(const mode of ['recovery-initial-updated','recovery-initial-prior','recovery-initial-no-data','recovery-initial-code-drift'])await observeOrdinary(mode,true);
 console.log('GEN38 initial-release read-only recovery: updated/prior, NO_DATA, code drift, cross-kind/pin refusal, no mutation or retry PASS');
 for(const mode of ['ok','prior','wrong-source','old-permit','wrong-intent','overbroad','revoked-before-sql','revoked-after-sql','evidence-after-sql'])await observeOrdinary('recovery-initial-auth-'+mode,true);
 for(const suffix of ['both','d1','worker','measured','prior','d1-high','worker-high','d1-denied','worker-denied','rate','malformed','transport','rows','write','wrong-source','wrong-intent','overbroad','wrong-approval','revoked-before-sql','revoked-after-sql','evidence-after-sql'])await observeOrdinary('recovery-initial-auth-unified-'+suffix,true);
 console.log('GEN42 unified NO_DATA readback: 21 lifecycle cases, separate source/approval, one catalog/no PUT, fail-closed errors/revocation/non-replay PASS');
 await friendshipAuthorizationFixture();
 await releaseUploadTransportFixture();
 for(const suffix of ['ok','worker-missing','missing','d1-high','worker-high','worker-denied','worker-rate','worker-malformed','worker-transport','unknown'])await observeOrdinary('recovery-initial-friendship-'+suffix,true);
 console.log('GEN47 initial friendship adapter: measured D1, strict Worker NO_DATA only, exact 3 batches, unchanged active version, unknown DDL no retry PASS');
 console.log('GEN38 initial-release readback: separate source authorization, mid-run revocation, no repeat PASS');
 const readbackMode=mod.exports.normalReadbackMode;
 for(const [inputs,expected] of [[{},'legacy'],[{ordinary_readback:'true'},'ordinary'],[{initial_release_readback:'true',ordinary_readback:'false'},'initial-release'],[{ordinary_readback:'false',initial_release_readback:'false'},'legacy']])assert.equal(readbackMode({inputs}),expected);
 for(const inputs of [{ordinary_readback:'true',initial_release_readback:'true'},{initial_release_readback:true},{initial_release_readback:'yes'},{ordinary_readback:null}])assert.throws(()=>readbackMode({inputs}),/READBACK_MODE/);
 const readbackCli=fs.readFileSync(path.join(__dirname,'../scripts/app-native-production-normal-readback.cjs'),'utf8');
 assert.ok(readbackCli.includes('candidate.normalReadbackMode(event)')&&readbackCli.includes('[candidate.initialReleaseReadbackAuthorization,candidate.runAuthorizedInitialReleaseReadback]'));
 console.log('GEN38 existing readback CLI explicit exclusive selection PASS');
 for(const mode of ['recovery-unknown-ok','recovery-unknown-overbroad','recovery-unknown-witness','recovery-unknown-source','recovery-unknown-edited','recovery-unknown-evidence-edited','recovery-unknown-denied','recovery-unknown-rate','recovery-unknown-malformed','recovery-unknown-high','recovery-unknown-unapproved','recovery-unknown-rows','recovery-unknown-write'])await observeOrdinary(mode);
 console.log('GEN38 #8 separate readback permit: 13/13, strict missing evidence only, exact witness, one catalog SELECT, no mutation/replay PASS');
 for(const mode of ['ok','measured','worker-missing','d1-missing','old-source','alias','overbroad','no-approval','tampered-permit','wrong-approval','wrong-source-approval','wrong-evidence','multiple-intents','tampered-evidence','edited','evidence-edited','stale-approval','nonowner','cross-issue','source-success'])await observeOrdinary('recovery-reusable-'+mode);
 console.log('GEN39 reusable readback: 20/20, fresh owner approval and sole witness, future source pins, strict scope/no replay PASS');
 for(const mode of ['missing-intent','other-permit','other-approval','intent-hash','multiple-auth-intents','revoked-before-sql','revoked-after-sql','evidence-after-sql'])await observeOrdinary('recovery-reusable-'+mode);
 console.log('GEN39 review fixes: 8/8 authorized intent provenance and mid-run revocation, plus authenticated update log assertions PASS');
 for(const mode of ['ok','no-data','schema-drift','asset-unknown','put-unknown','post-drift','service-only','multi-policy','low-rate','global-low','bucket-low','partial-rate','conflict-rate','three-buckets','early-completion','last-incomplete','interim-unknown','interim-malformed'])await simulate(mode);
  const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47533653066,runId=90000001,runNumber=4,permitId=90000002,workflowId=442113753,workflow='.github/workflows/app-native-production-normal-closed.yml';
 const now=Date.parse('2026-12-05T18:45:00Z'),created='2026-12-05T18:44:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:442091881,run_number:6,run_attempt:1,head_sha:'6d545249c0d176e7394c924c704aafd06191eff2',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T15:01:16Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-normal-closed-recovery-permit-v4',approvalRecord:7439382763,policyApprovalRecord:7441419524,priorRun,failedRun:47535664319,failureRecord:7440375075,secondFailedRun:47542058670,secondFailureRecord:7441355383,thirdFailedRun:47548607284,thirdFailureRecord:7442341796,notBefore:recoveryNotBefore,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T19:00:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 const a={...c,id:7439382763,created_at:'2026-12-05T14:15:00Z',updated_at:'2026-12-05T14:15:00Z',body:'GEN129の通常稼働版の開発・検証・品質改善・成果保存、および安全条件成立後の本番非公開配備を承認します。'};
 const f={...p,id:47535664319,workflow_id:442113753,run_number:1,head_sha:'7dfed42a399d9a664bfb9900d4c3e4960c15f487',conclusion:'failure',updated_at:'2026-12-05T15:22:34Z'};
 const e={...a,id:7440375075,body:'PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE ASSET_SESSION_ACK/BUCKET_INTENT/CLOSED_UPLOAD_INTENTなし'};
 const f2={...f,id:47542058670,run_number:2,head_sha:'dd824019ea756c9744ff739697fd7665b2853e9a',updated_at:'2026-12-05T16:28:17Z'};
 const e2={...e,id:7441355383,body:'PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE ASSET_SESSION_ACK/BUCKET_INTENT/CLOSED_UPLOAD_INTENTなし'};
 const a2record={...a,id:7441419524,created_at:'2026-12-05T16:34:00Z',updated_at:'2026-12-05T16:34:00Z',body:'GEN131の個別サービスAPIの安全判定の適正化を承認します。全体API・D1・Worker無料枠の既存安全基準を維持し、非公開配備まで自律的に進めてください。'};
 const f3={...f,id:47548607284,run_number:3,head_sha:'e23c8606bd1f75255ddb2c5a74d2eac0fa20680f',updated_at:'2026-12-05T17:36:17Z'};
 const e3={...e,id:7442341796,created_at:'2026-12-05T17:37:00Z',updated_at:'2026-12-05T17:37:00Z',body:'PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ASSET_ACK bucket2/3 INTENTなし、CLOSED_UPLOAD_INTENTなし'};
 let prior=p,current=r,record=c,approval=a,failed=f,secondFailed=f2,policyApproval=a2record,thirdFailed=f3;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/issues/comments/7439382763')?approval:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:u.endsWith('/actions/runs/47535664319')?failed:u.endsWith('/issues/comments/7440375075')?e:u.endsWith('/actions/runs/47542058670')?secondFailed:u.endsWith('/issues/comments/7441355383')?e2:u.endsWith('/issues/comments/7441419524')?policyApproval:u.endsWith('/actions/runs/47548607284')?thirdFailed:u.endsWith('/issues/comments/7442341796')?e3:u.endsWith('/actions/workflows/app-native-production-normal-closed.yml')?{id:workflowId,path:workflow,state:'active'}:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 const early=await authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>Date.parse(recoveryNotBefore)-1});
 await assert.rejects(()=>early(),/OLD_SESSION_NOT_EXPIRED/);
 failed={...f,conclusion:'success'};await assert.rejects(async()=> (await make())(),/FAILED_RUN_PROOF/);failed=f;
 secondFailed={...f2,conclusion:'success'};await assert.rejects(async()=> (await make())(),/SECOND_FAILED_RUN_OR_APPROVAL/);secondFailed=f2;
 policyApproval={...a2record,updated_at:'2026-12-05T16:35:00Z'};await assert.rejects(async()=> (await make())(),/SECOND_FAILED_RUN_OR_APPROVAL/);policyApproval=a2record;
 thirdFailed={...f3,conclusion:'success'};await assert.rejects(async()=> (await make())(),/THIRD_FAILED_RUN_PROOF/);thirdFailed=f3;
 const sample={name:'default',remaining:100},h=(r,p)=>new Headers({ratelimit:r,'ratelimit-policy':p});
 assert.equal(mutationRate(h('"asset";r=100;t=30','"asset";q=200;w=60'),sample),'service-only');
 assert.throws(()=>mutationRate(h('"asset";r=69;t=30','"asset";q=200;w=60'),sample),/REST_POLICY_RESERVE/);
 assert.throws(()=>mutationRate(h('"asset";r=100;t=70','"asset";q=200;w=60'),sample),/REST_POLICY_RESERVE/);
 assert.throws(()=>mutationRate(h('"asset";r=100;t=30','"asset";q=1200;w=300'),sample),/REST_POLICY_GLOBAL_CONFLICT/);
 const budget=serviceBudget(6);assert.equal(budget.remaining(),7);
 budget.observe([{name:'fixture',remaining:8,quota:8,window:60}]);
 for(let i=0;i<6;i++){budget.consume('asset-bucket');budget.observe([{name:'fixture',remaining:8,quota:8,window:60}]);}
 assert.equal(budget.remaining(),1);budget.consume('worker-put');assert.equal(budget.remaining(),0);assert.throws(()=>budget.consume('worker-put'),/REST_PLAN/);
 const zero=serviceBudget(0);zero.observe([{name:'fixture',remaining:2,quota:5,window:60}]);zero.consume('worker-put');assert.equal(zero.remaining(),0);
 const short=serviceBudget(6);assert.throws(()=>short.observe([{name:'fixture',remaining:7,quota:8,window:60}]),/REST_POLICY_RESERVE/);
 const drift=serviceBudget(1);drift.observe([{name:'fixture',remaining:3,quota:5,window:60}]);assert.throws(()=>drift.observe([{name:'fixture',remaining:3,quota:6,window:60}]),/REST_POLICY_SERVICE_CONFLICT/);
 const debit=serviceBudget(1);debit.observe([{name:'fixture',remaining:3,quota:5,window:60}]);debit.consume('asset-bucket');assert.throws(()=>debit.observe([{name:'fixture',remaining:1,quota:5,window:60}]),/REST_POLICY_RESERVE/);
 assert.equal(mutationRate(h('"asset";r=3;t=30','"asset";q=5;w=60'),sample,()=>{},2),'service-only');
 assert.throws(()=>mutationRate(h('"default";r=69;t=30','"default";q=1200;w=300'),sample,()=>{},2),/REST_POLICY_RESERVE/);
 // GEN131: diagnose actual bounded numeric policy shape without changing
 // reserve or logging the raw provider policy name.
 const observed=[];const observe=(n,d)=>observed.push({n,d});
 assert.throws(()=>mutationRate(h('"private-service-name";r=4;t=25','"private-service-name";q=5;w=60'),sample,observe),/REST_POLICY_RESERVE/);
 assert.deepEqual(observed.at(-1).d.checks,[{scope:'service',remaining:4,resetSeconds:25,quota:5,windowSeconds:60,requiredReserve:70,reasons:['remaining-below-reserve']}]);
 assert.throws(()=>mutationRate(h('"private-service-name";r=100;t=70','"private-service-name";q=80;w=60'),sample,observe),/REST_POLICY_RESERVE/);
 assert.deepEqual(observed.at(-1).d.checks[0].reasons,['remaining-exceeds-quota','reset-exceeds-window']);
 assert.throws(()=>mutationRate(h('"private-service-name";r=100;t=0','"private-service-name";q=200;w=60'),sample,observe),/REST_POLICY_RESERVE/);
 assert.deepEqual(observed.at(-1).d.checks[0].reasons,['reset-not-positive']);
 assert.throws(()=>mutationRate(h('"private-service-name";r=100;t=30','"another-private-name";q=200;w=60'),sample,observe),/REST_POLICY_RESERVE/);
 assert.equal(observed.at(-1).d.checks[0].reasons[0],'policy-name-unmatched');
 assert.throws(()=>mutationRate(new Headers({ratelimit:'"private-service-name";r=100;t=30'}),sample,observe),/REST_POLICY_PARTIAL/);
 assert.equal(observed.at(-1).d.reason,'policy-header-missing');
 assert.throws(()=>mutationRate(new Headers({'retry-after':'10'}),sample,observe),/REST_RETRY_AFTER/);
 assert.equal(observed.at(-1).d.reason,'retry-after-present');
 assert.doesNotMatch(JSON.stringify(observed),/private-service-name|another-private-name/);
  assert.throws(()=>confirmBracket(sample,{name:'different',remaining:100}),/REST_RATE/);
 assert.throws(()=>confirmBracket(sample,{name:'default',remaining:69}),/REST_RATE/);
 approval={...a,updated_at:'2026-12-05T14:16:00Z'};await assert.rejects(async()=> (await make())(),/APPROVAL/);approval=a;
 prior={...p,conclusion:'failure'};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 record={...c,body:JSON.stringify({...permit,kind:'zs-prod-registration-evidence-permit-v1',approvalRecord:7437364241,priorRun:47525230071})};await assert.rejects(async()=> (await make())(),/PERMIT/);record=c;
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:442113754};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T13:49:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T19:01:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT/);

  record={...c,body:JSON.stringify({...permit,kind:'zs-prod-upload-diagnostic-permit-v1'})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 record=c;const a2=await make();assert.throws(()=>a2.assertLocal(),/LOCAL_PROOF/);await a2();assert.equal(a2.assertLocal(),true);
 

 for(const mode of ['public-nr-retain-resume','public-nr-retain-resume-dispatch','public-nr-retain-resume-mutated','public-nr-retain-resume-old-success','public-nr-retain-resume-old-attempt','public-nr-retain-resume-nonconsecutive','public-nr-retain-resume-job-mismatch','public-nr-retain-resume-old-permit-drift','public-nr-retain-resume-revoked','public-nr-retain-resume-wrong-ref','public-nr-retain-resume-unprotected'])await ordinaryAuthFixture(mode);
 console.log('#789 prechange resume authorization: valid push/dispatch, mutated/invalid evidence rejected, fresh permit & strict quota preserved');
 for(const mode of ['public-v12-headroom','public-v12-headroom-other-run','public-v12-headroom-wrong-prior','public-v12-headroom-wrong-approval','public-v12-headroom-expired','public-v12-headroom-cross-reset'])await ordinaryAuthFixture(mode);
 console.log('#1078 single V12 headroom permit: fixed pins/run/day/approval and one claim');
 for(const mode of ['public-run-status-waiting','public-run-status-missing','public-run-conclusion-empty','public-run-conclusion-missing','public-run-head-repo','public-run-untrusted-status','public-run-wrong-path'])await ordinaryAuthFixture(mode);
 console.log('#789 run mismatch report: 7 denied shapes, no extra reads or raw response');
 for(const fault of [null,'other-run','wrong-prior','retry','source-success','old-permit','policy-edit','job-drift','deploy-intent','wrong-ack','duplicate-upload','wrong-rate','unprotected'])await recovery53AuthFixture(fault);
  for(const mode of ['public-ok','public-old-permit','public-extra-mode','public-no-data','public-count','public-replay','public-ref-drift','public-nr-enable','public-nr-retain','public-nr-retain-early','public-nr-prior-drift','public-nr-ordinary-approval','public-nr-unknown-kind','public-nr-extra-field','public-nr-recover','public-nr-recover-source','public-nr-recover-job','public-nr-recover-evidence'])await ordinaryAuthFixture(mode);
 assert.throws(()=>mod.exports.publicOrdinaryMode({inputs:{ordinary_public_update:'true',ordinary_closed_update:'true'}}),/PUBLIC_MODE/);
 await assert.rejects(()=>mod.exports.runAuthorizedPublicOrdinaryCandidate({env,authorize,proveMain:async()=>true,fetcher:async()=>{throw Error('unexpected transport')}}),/PUBLIC_RUNNER_NOT_ACTIVE/);
 for(const fault of [null,'quota','drift','unknown-upload','unknown-deploy','health'])await publicRunnerFixture(fault);
 await publicRunnerFixture('receipt-protocol');
 await publicRunnerFixture('receipt-schema');
 for(const fault of [null,'quota','drift','unknown-deploy','health'])await publicRunnerFixture(fault,true);
 await entryRecoveryEvidenceRegression();
 await entryPublicAuthRegression();
 await entryResume57AuthRegression();
 for(const fault of [null,'quota','receipt-schema','drift','resume-digest','unknown-deploy','deny-publication','health','deny-cron','unknown-cron','cron-ack','cron-drift'])await publicRunnerFixture(fault,false,'resume');
 for(const fault of [null,'quota','receipt-schema','drift','unknown-upload','unknown-deploy','deny-publication','health','deny-cron','unknown-cron','cron-ack','cron-drift'])await publicRunnerFixture(fault,false,true);
 for(const cronCount of [2,3])for(const fault of [null,'quota','schema','source-bytes','deny-cron','deny-rollback','unknown-cron','unknown-rollback','cron-readback','rollback-readback','health']){
  if(cronCount===2&&['deny-cron','unknown-cron','cron-readback'].includes(fault))continue;
  await entryRecoveryRunnerFixture(fault,cronCount);
 }
 await entryMenuRecoveryRunnerFixture();
 for(const mode of ['public-entry-retain-old-number','public-entry-retain-ref','public-entry-retain-tag','public-entry-retain-mixed','public-entry-retain-unprotected'])await ordinaryAuthFixture(mode);
 for(const fault of [null,'quota','receipt-schema','drift','unknown-upload','unknown-deploy','health'])await publicRunnerFixture(fault,false,'retain');
 for(const fault of [null,'quota','unknown-upload','unknown-deploy'])await publicRunnerFixture(fault,false,'v14-update');
 for(const fault of [null,'source-failed','quota','cron-drift','unknown-rollback','rollback-readback'])await publicRunnerFixture(fault,false,'v14-rollback');
 for(const fault of [null,'quota','sample','deny','unknown','ack'])await retained1121RunnerFixture(false,fault);
 for(const fault of [null,'quota','unknown','rollback-settings','late','late-missing','late-drift'])await retained1121RunnerFixture(true,fault);
 console.log('PRODUCTION_1091_V14_CONNECTED_RUNNER: protected dispatch and actual scoped runner with fictional provider, separate V14 rollback, no retry/configuration writes PASS');
 console.log('PRODUCTION_ENTRY_ORDINARY_RUNNER_FIXTURE: ordinary protected ref/permit, fixed retained entry bindings and Cron, no configuration writes PASS');
 console.log('PRODUCTION_ENTRY_RECOVERY_RUNNER_FIXTURE: full bounded transport, exact source bytes, Cron/code readback, no retry and no D1 writes PASS');
 console.log('PRODUCTION_ENTRY_PUBLIC_RUNNER_FIXTURE: actual shared transport and fixed entry bundle/SQL, separate publication denial and unknown-stop PASS');
 console.log('Public ordinary scoped provider runner: success and five stop/no-retry cases; exact SQL/HTTP/immutable mutations PASS');
 console.log('Public ordinary owner authorization: exact public permit, separate mode/ref, replay and legacy exception rejection PASS');
 console.log('GEN129 normal executor simulated HTTP lifecycle: success, no-data, schema drift, unknown asset/PUT, post-drift, owner permit PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
