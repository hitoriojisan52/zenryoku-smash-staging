'use strict';
// Explicit retained Mini App + V4 catalog selection. No remote client, new
// environment variable, setting mutation, or independent release authority.
const activeMarker='ZS_PROD_V4_CATALOG_ACTIVE_20261224';
const legacyMarker='ZS_PROD_V4_CATALOG_LEGACY_20261224';
const modes=Object.freeze(['retain-v4','retain-v4-legacy']);
const isV4Mode=m=>modes.includes(m);
const fail=()=>{throw Error('PRODUCTION_V4_RELEASE_SCOPE')};
const prior=Object.freeze({activeNumber:25,priorRevision:'db4dd9053263263af72848e6697080649afa7bf3',priorVersionHash:'8ba572a7f7632c2e83717ebf640d9582945e5c6c6ef6896c42b2f716e9dc8fb1',priorDeploymentHash:'4ff015727189935f436d9da6589144c1b0bf089bc0f35bb145a0e9abb55c51b4',priorPackageDigest:'90a99a377844a82f80fc61e3160a0a72eaf15864f781998c338a5470f030cb47'});
const firstPrior=p=>Object.entries(prior).every(([k,v])=>p?.[k]===v);
function v4PermitScope(p,{publicMode,connected,operation,parkingContinuity,resumeApprovalId}={}){
 if(!isV4Mode(p?.miniappLinkTransition)||!publicMode||!connected||operation!=='v16_ordinary'||!parkingContinuity||resumeApprovalId!==undefined||!Number.isSafeInteger(p.activeNumber)||p.activeNumber<25||
  (p.activeNumber===25&&(!firstPrior(p)||p.miniappLinkTransition!=='retain-v4')))fail();
 return p.miniappLinkTransition;
}
function modeFromCode(code){
 if(typeof code!=='string'&&!Buffer.isBuffer(code))fail();
 const a=code.includes(activeMarker),b=code.includes(legacyMarker);
 if(a&&b)fail();
 return a?'retain-v4':b?'retain-v4-legacy':null;
}
function verifyV4PackageTransition({mode,priorCode,nextCode,pins}){
 const before=modeFromCode(priorCode),after=modeFromCode(nextCode);
 if(!isV4Mode(mode)){if(before!==null||after!==null)fail();return true;}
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
module.exports={isV4Mode,v4PermitScope,verifyV4PackageTransition,verifyRegistration,modeFromCode,registration,prior,activeMarker,legacyMarker};
