'use strict';
// Explicit retained Mini App + V4 catalog selection. No remote client, new
// environment variable, setting mutation, or independent release authority.
const activeMarker='ZS_PROD_V4_CATALOG_ACTIVE_20261224';
const legacyMarker='ZS_PROD_V4_CATALOG_LEGACY_20261224';
const a48ActiveMarker='ZS_PROD_A48_CATALOG_ACTIVE_20261224';
const a48RollbackMarker='ZS_PROD_A48_CATALOG_ROLLBACK_V4_20261224';
const isA48Mode=m=>['retain-a48','retain-a48-v4'].includes(m);
const modes=Object.freeze(['retain-v4','retain-v4-legacy','retain-a48','retain-a48-v4']);
const isV4Mode=m=>modes.includes(m);
const fail=()=>{throw Error('PRODUCTION_V4_RELEASE_SCOPE')};
const prior=Object.freeze({activeNumber:25,priorRevision:'db4dd9053263263af72848e6697080649afa7bf3',priorVersionHash:'8ba572a7f7632c2e83717ebf640d9582945e5c6c6ef6896c42b2f716e9dc8fb1',priorDeploymentHash:'4ff015727189935f436d9da6589144c1b0bf089bc0f35bb145a0e9abb55c51b4',priorPackageDigest:'90a99a377844a82f80fc61e3160a0a72eaf15864f781998c338a5470f030cb47'});
const firstPrior=p=>Object.entries(prior).every(([k,v])=>p?.[k]===v);
const a48Prior=Object.freeze({activeNumber:26,priorRevision:'ba2efdad89330883d370081e993d896e9b80d29e',priorVersionHash:'b295fa2532bb4f60b199817ad41d8ea6acbcadcfabc2513a0bb582913e2640e1',priorDeploymentHash:'90c7ccc358886b5d59ca1b051e86a073436cb5a2214d8d27234194b4ab8bd5e3',priorPackageDigest:'18b7ccbd560ea8a69f9de503ab2a1bfe51322ae049b085819f65909ef577d668'});
const firstA48Prior=p=>Object.entries(a48Prior).every(([k,v])=>p?.[k]===v);
function v4PermitScope(p,{publicMode,connected,operation,parkingContinuity,resumeApprovalId}={}){
 // A48 reward-only recovery uses the exact source authorization, immutable
 // version and current inventory checks in the existing ordinary recovery.
 // Do not widen any older V4/A48 permit or arbitrary recovery mode.
 const rewardRecovery=operation!=='v16_ordinary'&&p?.miniappLinkTransition==='retain-a48'&&Object.keys(require('./app-native-production-practice-reward-policy.cjs').validate(p,{retained:publicMode&&connected,operation,parkingContinuity,miniappTransition:p?.miniappLinkTransition})).length>0;
 if(!isV4Mode(p?.miniappLinkTransition)||!publicMode||!connected||operation!=='v16_ordinary'&&!rewardRecovery||!parkingContinuity||resumeApprovalId!==undefined&&!rewardRecovery||!Number.isSafeInteger(p.activeNumber)||p.activeNumber<25||
  (p.activeNumber===25&&(!firstPrior(p)||p.miniappLinkTransition!=='retain-v4'))||isA48Mode(p.miniappLinkTransition)&&p.activeNumber===26&&(!firstA48Prior(p)||p.miniappLinkTransition!=='retain-a48'))fail();
 return p.miniappLinkTransition;
}
function modeFromCode(code){
 if(typeof code!=='string'&&!Buffer.isBuffer(code))fail();
 const a=code.includes(activeMarker),b=code.includes(legacyMarker);
 const c=code.includes(a48ActiveMarker),d=code.includes(a48RollbackMarker);
 if(a&&b||c&&d||(c||d)&&(!a||b))fail();
 return c?'retain-a48':d?'retain-a48-v4':a?'retain-v4':b?'retain-v4-legacy':null;
}
function verifyV4PackageTransition({mode,priorCode,nextCode,pins}){
 const before=modeFromCode(priorCode),after=modeFromCode(nextCode);
 if(!isV4Mode(mode)){if(before!==null||after!==null)fail();return true;}
 if(after!==mode)fail();
 if(isA48Mode(mode)){
  if(isA48Mode(before)){if(pins.activeNumber<27)fail();return true;}
  if(mode!=='retain-a48'||before!=='retain-v4'||!firstA48Prior({activeNumber:pins.activeNumber,priorRevision:pins.sourceRevision,priorVersionHash:pins.activeVersionHash,priorDeploymentHash:pins.activeDeploymentHash,priorPackageDigest:pins.packageDigest}))fail();
  return true;
 }
 // Do not silently downgrade to the older two-epoch generator after A48.
 if(isA48Mode(before))fail();
 if(after!==mode||before===null&&!(mode==='retain-v4'&&firstPrior({activeNumber:pins.activeNumber,priorRevision:pins.sourceRevision,priorVersionHash:pins.activeVersionHash,priorDeploymentHash:pins.activeDeploymentHash,priorPackageDigest:pins.packageDigest}))||before!==null&&pins.activeNumber<26)fail();
 return true;
}
const registration=Object.freeze({revision:'dab250c06f49ee1e99c0c6e927f00119e18d7ea7',run:51478477345,job:159085476165,workflowId:466199093,record:8015740466,workflow:'.github/workflows/app-native-production-v4-registration.yml'});
const identity=o=>o?.id===357278270&&o.login==='hitoriojisan52';
function verifyRegistration({run,job,record,log,approved}){
 const p=registration,at=Date.parse(run?.created_at),js=Date.parse(job?.started_at),je=Date.parse(job?.completed_at),end=Date.parse(run?.updated_at),saved=Date.parse(record?.created_at);
 if(run?.id!==p.run||run.workflow_id!==p.workflowId||run.run_number!==2||run.run_attempt!==1||run.head_sha!==p.revision||run.head_branch!=='main'||run.event!=='workflow_dispatch'||![p.workflow,p.workflow+'@main',p.workflow+'@refs/heads/main'].includes(run.path)||run.status!=='completed'||run.conclusion!=='success'||!identity(run.actor)||!identity(run.triggering_actor)||run.repository?.id!==1459765623||run.head_repository?.id!==1459765623||
  job?.id!==p.job||job.run_id!==p.run||job.name!=='register'||job.head_sha!==p.revision||job.status!=='completed'||job.conclusion!=='success'||(job.run_attempt!==undefined&&job.run_attempt!==1)||
  record?.id!==p.record||record.issue_url!=='https://api.github.com/repos/hitoriojisan52/zenryoku-smash-staging/issues/1221'||record.author_association!=='OWNER'||!identity(record.user)||record.user.type!=='User'||record.updated_at!==record.created_at||!record.body?.includes('画像48件厳密画素一致')||!record.body.includes('linked0/defaultChanged=false/publicationAllowed=false/retryAllowed=false')||
  ![at,js,je,end,saved,approved].every(Number.isFinite)||!(at<=js&&js<=je&&je<=end&&end<=saved&&saved<=approved))fail();
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const results=lines.filter(l=>l.startsWith('PRODUCTION_V4_REGISTRATION_RESULT '));
 let result;try{result=JSON.parse(results[0]?.slice('PRODUCTION_V4_REGISTRATION_RESULT '.length));}catch{fail();}
 const expected={versions:[16,17],created:48,aliasesCreated:48,posts:144,calls:222,linked:0,defaultChanged:false,publicationAllowed:false,retryAllowed:false,tokenIssues:1,lineReads:83,lineWrites:144,d1Queries:0,workerDeployments:0,settingWrites:0,cloudflareReads:12,restUnmeasured:0,mutationScope:'LINE_NEW_CATALOG_ONLY',accountQuotaMode:'NO_D1_OR_WORKER_USAGE'};
 if(results.length!==1||lines.filter(l=>l==='PRODUCTION_V4_REGISTRATION_PHASE PRODUCTION_STRICT_PIXEL_READBACK_MATCH').length!==48||lines.some(l=>l.includes('STOP_NO_RETRY'))||Object.keys(result??{}).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>JSON.stringify(result[k])!==JSON.stringify(v)))fail();
 return true;
}
const a48Registration=Object.freeze({revision:'fd6959f300fc322db1010c35f3a42f724c2f1ab7',run:51595431153,job:159471416829,workflowId:466854388,record:8035588466,workflow:'.github/workflows/app-native-production-a48-registration.yml'});
function verifyA48Registration({run,job,record,log,approved}){
 const p=a48Registration,at=Date.parse(run?.created_at),js=Date.parse(job?.started_at),je=Date.parse(job?.completed_at),end=Date.parse(run?.updated_at),saved=Date.parse(record?.created_at);
 if(run?.id!==p.run||run.workflow_id!==p.workflowId||run.run_number!==2||run.run_attempt!==1||run.head_sha!==p.revision||run.head_branch!=='main'||run.event!=='workflow_dispatch'||![p.workflow,p.workflow+'@main',p.workflow+'@refs/heads/main'].includes(run.path)||run.status!=='completed'||run.conclusion!=='success'||!identity(run.actor)||!identity(run.triggering_actor)||run.repository?.id!==1459765623||run.head_repository?.id!==1459765623||
 job?.id!==p.job||job.run_id!==p.run||job.name!=='register'||job.head_sha!==p.revision||job.status!=='completed'||job.conclusion!=='success'||(job.run_attempt!==undefined&&job.run_attempt!==1)||
 record?.id!==p.record||record.issue_url!=='https://api.github.com/repos/hitoriojisan52/zenryoku-smash-staging/issues/1249'||record.author_association!=='OWNER'||!identity(record.user)||record.user.type!=='User'||record.updated_at!==record.created_at||!record.body?.includes('全24厳密RGBA一致')||!record.body.includes('linked=0, defaultChanged=false, webhookChanged=false, publicationAllowed=false, retryAllowed=false')||
 ![at,js,je,end,saved,approved].every(Number.isFinite)||!(at<=js&&js<=je&&je<=end&&end<=saved&&saved<=approved))fail();
 if(typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024)fail();
 const lines=log.split(/\r?\n/).map(l=>l.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,''));
 const prefix='PRODUCTION_A48_REGISTRATION_RESULT ',results=lines.filter(l=>l.startsWith(prefix));
 let result;try{result=JSON.parse(results[0]?.slice(prefix.length));}catch{fail();}
 const expected={results:[18,19].map(version=>({version,created:12,aliasesCreated:12,imagesVerified:12,calls:63,posts:36})),versions:[18,19],created:24,aliasesCreated:24,imagesVerified:24,posts:72,calls:126,linked:0,defaultChanged:false,webhookChanged:false,publicationAllowed:false,tokenIssues:1,lineReads:59,lineWrites:72,d1Queries:0,workerDeployments:0,settingWrites:0,cloudflareReads:10,restUnmeasured:0,mutationScope:'LINE_NEW_CATALOG_ONLY',accountQuotaMode:'NO_D1_OR_WORKER_USAGE',retryAllowed:false};
 if(results.length!==1||lines.filter(l=>l==='PRODUCTION_A48_REGISTRATION_PHASE PRODUCTION_A48_STRICT_PIXEL_READBACK_MATCH').length!==24||lines.some(l=>l.includes('STOP_NO_RETRY'))||Object.keys(result??{}).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>JSON.stringify(result[k])!==JSON.stringify(v)))fail();
 return true;
}
module.exports={isV4Mode,isA48Mode,v4PermitScope,verifyV4PackageTransition,verifyRegistration,verifyA48Registration,modeFromCode,registration,a48Registration,prior,a48Prior,activeMarker,legacyMarker,a48ActiveMarker,a48RollbackMarker};
