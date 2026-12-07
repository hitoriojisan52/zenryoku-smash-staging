'use strict';
// Offline-only proof contract for the approved D-mode push candidate.
// Never call from a live deploy entrypoint until separate integration review.
function checkProxyCandidate(input) {
  // Offline contract only. This result never grants an execution capability.
  const repository="hitoriojisan52/zenryoku-smash-staging", repositoryId=1459765623, ownerId=357278270, owner="hitoriojisan52";
  const reject=code=>{throw Error("PROXY_CANDIDATE_NO_GO_"+code)};
  const sha=s=>typeof s==="string"&&/^[0-9a-f]{40}$/.test(s)&&s!=="0".repeat(40);
  const hex=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
  const pos=x=>Number.isSafeInteger(x)&&x>0;
  const exact=(a,b)=>a!==null&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>Object.hasOwn(a,k)&&a[k]===v);
  const time=s=>typeof s==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s)?Date.parse(s):NaN;
  const {env,event,run,workflow,stageRun,stageJob,stageWorkflow,stageLog,compareRequest,compare,refs,approval,permit,acceptance,prior,targetHash,now}=input??{};
  const rev=env?.GITHUB_SHA,before=event?.before,branch="refs/heads/production";
  if(!Number.isFinite(now)||!hex(targetHash)||!sha(rev)||!sha(before)||before===rev)reject("TARGET");
  const wfPath=".github/workflows/app-native-production-normal-closed.yml";
  if(env?.GITHUB_ACTIONS!=="true"||env.RUNNER_ENVIRONMENT!=="github-hosted"||env.GITHUB_REPOSITORY!==repository||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!==branch||env.GITHUB_EVENT_NAME!=="push"||env.GITHUB_RUN_ATTEMPT!=="1"||env.GITHUB_JOB!=="deploy_closed"||env.GITHUB_WORKFLOW_REF!==repository+"/"+wfPath+"@"+branch||env.GITHUB_WORKFLOW_SHA!==rev||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||event?.repository?.id!==repositoryId||event.repository.full_name!==repository||event.sender?.id!==ownerId||event.sender.login!==owner||event.ref!==branch||event.after!==rev||event.created!==false||event.deleted!==false||event.forced!==false)reject("EVENT");
  if(workflow?.path!==wfPath||workflow.state!=="active"||!pos(workflow.id)||run?.workflow_id!==workflow.id||!pos(run.id)||String(run.id)!==env.GITHUB_RUN_ID||!pos(run.run_number)||String(run.run_number)!==env.GITHUB_RUN_NUMBER||run.run_attempt!==1||run.event!=="push"||run.head_branch!=="production"||run.head_sha!==rev||run.status!=="in_progress"||run.conclusion!==null||run.actor?.id!==ownerId||run.triggering_actor?.id!==ownerId||run.repository?.id!==repositoryId||run.head_repository?.id!==repositoryId||![wfPath,wfPath+"@production",wfPath+"@"+branch].includes(run.path))reject("RUN");
  if(refs?.checkout!==rev||refs.production!==rev||refs.productionRecheck!==rev||compareRequest?.base!==before||compareRequest.head!==rev||compare.status!=="ahead"||compare.behind_by!==0||!pos(compare.ahead_by)||compare.base_commit?.sha!==before||compare.merge_base_commit?.sha!==before)reject("REF");
  const stagePath=".github/workflows/app-native-business-stage.yml";
  if(stageWorkflow?.path!==stagePath||stageWorkflow.state!=="active"||!pos(stageWorkflow.id)||!pos(stageRun?.id)||stageRun.workflow_id!==stageWorkflow.id||stageRun.head_sha!==rev||stageRun.head_branch!=="main"||!["push","workflow_dispatch"].includes(stageRun.event)||stageRun.status!=="completed"||stageRun.conclusion!=="success"||stageRun.run_attempt!==1||stageRun.repository?.id!==repositoryId||stageRun.head_repository?.id!==repositoryId||![stagePath,stagePath+"@main",stagePath+"@refs/heads/main"].includes(stageRun.path)||!pos(stageJob?.id)||stageJob.run_id!==stageRun.id||stageJob.head_sha!==rev||stageJob.run_attempt!==1||stageJob.name!=="manual-new-business-stage-only"||stageJob.status!=="completed"||stageJob.conclusion!=="success")reject("STAGE");
  // The caller must fetch this exact job log through GitHub's authenticated job-log endpoint.
  // A job can succeed in read-only mode. Only the existing ordinary upload + complete
  // witness markers count here. This parser does not establish transport authenticity.
  const stageProof=readStageDeploymentLog(stageLog,stageJob);
  // Existing ordinary deployment witnesses are still mandatory at execution.
  // The expected previous state here must come from those validated readers.
  if(!sha(prior?.revision)||prior.revision===rev||!hex(prior.versionHash)||!hex(prior.deploymentHash))reject("PRIOR");
  const readRecord=(c,code)=>{
    if(!pos(c?.id)||c.issue_url!=="https://api.github.com/repos/"+repository+"/issues/517"||c.author_association!=="OWNER"||c.user?.id!==ownerId||c.user.login!==owner||c.user.type!=="User"||c.created_at!==c.updated_at||![false,null,undefined].includes(c.minimized)||typeof c.body!=="string"||c.body.length>2048||!Number.isFinite(time(c.created_at)))reject(code);
    try{return JSON.parse(c.body)}catch{reject(code)}
  };
  const a=readRecord(approval,"APPROVAL"),p=readRecord(permit,"PERMIT"),s=readRecord(acceptance,"ACCEPTANCE");
  if(new Set([approval.id,permit.id,acceptance.id]).size!==3)reject("RECORD_REUSE");
  if(!exact(s,{kind:"zs-prod-proxy-stage-acceptance-v1",revision:rev,stageRunId:stageRun.id,stageJobId:stageJob.id,bundleDigest:stageProof.bundleDigest,liveScriptDigest:stageProof.liveScriptDigest}))reject("ACCEPTANCE");
  const scope={revision:rev,previousRef:before,targetHash,priorRevision:prior.revision,priorVersionHash:prior.versionHash,priorDeploymentHash:prior.deploymentHash,workflowId:workflow.id,runNumber:run.run_number,acceptanceRecord:acceptance.id,stageRunId:stageRun.id,stageJobId:stageJob.id,operation:"ordinary-closed-code-update",environment:"app-native-business-production"};
  if(!exact(a,{kind:"zs-prod-proxy-release-approval-v1",...scope}))reject("APPROVAL");
  if(!exact(p,{kind:"zs-prod-proxy-release-permit-v1",approvalRecord:approval.id,...scope,validUntil:p?.validUntil}))reject("PERMIT");
  const times=[time(stageJob.completed_at),time(stageRun.updated_at),time(acceptance.created_at),time(approval.created_at),time(permit.created_at),time(run.created_at),now,time(p.validUntil)];
  if(!times.every(Number.isFinite)||times.some((v,i)=>i>0&&v<times[i-1])||times[7]<=now||times[7]-times[4]>3600000)reject("WINDOW");
  // Deliberately no boolean for quota, environment review, or deployment.
  // OWNER records are durable proxy evidence, not proof of independent human action.
  return Object.freeze({kind:"zs-prod-proxy-offline-candidate-v1",revision:rev,previousRef:before,runId:run.id,runNumber:run.run_number,approvalId:approval.id,permitId:permit.id,acceptanceId:acceptance.id,stageRunId:stageRun.id,stageJobId:stageJob.id,deploymentAllowed:false,environmentApprovalVerified:false,quotaVerified:false,singleUseVerified:false});
}
// Pure parser. Request metadata is kept outside the raw REST response. At live
// integration the trusted reader must bind the URL, job/run and response itself.
function readStageDeploymentLog(log,job){
  const fail=()=>{throw Error("PROXY_CANDIDATE_NO_GO_STAGE_DEPLOYMENT")};
  if(log?.requestedJobId!==job?.id||typeof log.content!=="string"||!log.content.length||log.content.length>2*1024*1024)fail();
  if(!Array.isArray(job.steps)||["Verify current main before any remote action","Dedicated approved stage action"].some(name=>job.steps.filter(x=>x.name===name).length!==1||!job.steps.some(x=>x.name===name&&x.status==="completed"&&x.conclusion==="success")))fail();
  const lines=log.content.split(/\r?\n/).map(line=>line.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,""));
  const modes=lines.filter(l=>/^\s*ZS_APP_STAGE_MODE: /.test(l));
  if(!modes.length||modes.some(l=>l.trim()!=="ZS_APP_STAGE_MODE: update-schedule"))fail();
  const marker=(prefix,regex)=>{
    const found=lines.map((line,index)=>({line,index})).filter(x=>x.line.startsWith(prefix));
    if(found.length!==1||!regex.test(found[0].line))fail();
    return found[0];
  };
  const req=marker("ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST:",/^ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST: [a-f0-9]{64}$/);
  const ack=marker("ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK:",/^ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK: [a-f0-9]{64}$/);
  const uploaded=marker("ZS_APP_STAGE_WORKER_UPLOAD_ACK",/^ZS_APP_STAGE_WORKER_UPLOAD_ACK$/);
  const script=marker("ZS_APP_STAGE_LIVE_SCRIPT_READY:",/^ZS_APP_STAGE_LIVE_SCRIPT_READY: [a-f0-9]{64}$/);
  const complete=marker("ZS_APP_STAGE_WORKER_WITNESS_COMPLETE",/^ZS_APP_STAGE_WORKER_WITNESS_COMPLETE$/);
  const digest=req.line.slice(-64);
  if(digest!==ack.line.slice(-64)||!(req.index<ack.index&&ack.index<uploaded.index&&uploaded.index<script.index&&script.index<complete.index)||lines.some(l=>l.startsWith("ZS_APP_STAGE_WORKER_WITNESS_FAILURE")))fail();
  return Object.freeze({bundleDigest:digest,liveScriptDigest:script.line.slice(-64)});
}
module.exports={checkProxyCandidate,readStageDeploymentLog};
