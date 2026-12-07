'use strict';
const assert=require('node:assert/strict');
const {checkProxyCandidate}=require('../scripts/app-native-production-proxy-candidate.cjs');
function makeFixture(){
 const repository="hitoriojisan52/zenryoku-smash-staging",id=1459765623,owner="hitoriojisan52",ownerId=357278270,rev="a".repeat(40),before="b".repeat(40),targetHash="c".repeat(64),prior={revision:"d".repeat(40),versionHash:"e".repeat(64),deploymentHash:"f".repeat(64)},wf=".github/workflows/app-native-production-normal-closed.yml",stage=".github/workflows/app-native-business-stage.yml";
 const scope={revision:rev,previousRef:before,targetHash,priorRevision:prior.revision,priorVersionHash:prior.versionHash,priorDeploymentHash:prior.deploymentHash,workflowId:99,runNumber:12,acceptanceRecord:100,stageRunId:50,stageJobId:51,operation:"ordinary-closed-code-update",environment:"app-native-business-production"};
 const bundleDigest="1".repeat(64),liveScriptDigest="2".repeat(64),stageLog={requestedJobId:51,content:["2026-12-07T08:17:18.7149565Z   ZS_APP_STAGE_MODE: update-schedule","ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_REQUEST: "+bundleDigest,"ZS_APP_STAGE_WORKER_UPLOAD_DIGEST_ACK: "+bundleDigest,"ZS_APP_STAGE_WORKER_UPLOAD_ACK","ZS_APP_STAGE_LIVE_SCRIPT_READY: "+liveScriptDigest,"ZS_APP_STAGE_WORKER_WITNESS_COMPLETE"].join("\n")};
 const t=m=>`2026-12-07T12:${String(m).padStart(2,"0")}:00Z`,record=(id,m,body)=>({id,issue_url:"https://api.github.com/repos/"+repository+"/issues/517",author_association:"OWNER",user:{id:ownerId,login:owner,type:"User"},created_at:t(m),updated_at:t(m),minimized:false,body:JSON.stringify(body)});
 return {env:{GITHUB_ACTIONS:"true",RUNNER_ENVIRONMENT:"github-hosted",GITHUB_REPOSITORY:repository,GITHUB_REPOSITORY_ID:String(id),GITHUB_REF:"refs/heads/production",GITHUB_EVENT_NAME:"push",GITHUB_RUN_ATTEMPT:"1",GITHUB_JOB:"deploy_closed",GITHUB_WORKFLOW_REF:repository+"/"+wf+"@refs/heads/production",GITHUB_WORKFLOW_SHA:rev,GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_SHA:rev,GITHUB_RUN_ID:"60",GITHUB_RUN_NUMBER:"12"},event:{repository:{id,full_name:repository},sender:{id:ownerId,login:owner},ref:"refs/heads/production",before,after:rev,created:false,deleted:false,forced:false},workflow:{id:99,path:wf,state:"active"},run:{id:60,workflow_id:99,run_number:12,run_attempt:1,event:"push",head_branch:"production",head_sha:rev,status:"in_progress",conclusion:null,actor:{id:ownerId},triggering_actor:{id:ownerId},repository:{id},head_repository:{id},path:wf,created_at:t(5)},stageWorkflow:{id:49,path:stage,state:"active"},stageRun:{id:50,workflow_id:49,head_sha:rev,head_branch:"main",event:"push",status:"completed",conclusion:"success",run_attempt:1,repository:{id},head_repository:{id},path:stage,updated_at:t(1)},stageJob:{id:51,run_id:50,head_sha:rev,run_attempt:1,name:"manual-new-business-stage-only",status:"completed",conclusion:"success",completed_at:t(0),steps:["Verify current main before any remote action","Dedicated approved stage action"].map(name=>({name,status:"completed",conclusion:"success"}))},stageLog,refs:{checkout:rev,production:rev,productionRecheck:rev},compareRequest:{base:before,head:rev},compare:{status:"ahead",behind_by:0,ahead_by:2,base_commit:{sha:before},merge_base_commit:{sha:before}},targetHash,prior,acceptance:record(100,2,{kind:"zs-prod-proxy-stage-acceptance-v1",revision:rev,stageRunId:50,stageJobId:51,bundleDigest,liveScriptDigest}),approval:record(101,3,{kind:"zs-prod-proxy-release-approval-v1",...scope}),permit:record(102,4,{kind:"zs-prod-proxy-release-permit-v1",approvalRecord:101,...scope,validUntil:t(45)}),now:Date.parse(t(6))};
}
function cases(){
 return [
 ["main",x=>x.env.GITHUB_REF="refs/heads/main","EVENT"],
 ["manual",x=>x.env.GITHUB_EVENT_NAME="workflow_dispatch","EVENT"],
 ["foreign actor",x=>x.event.sender.id=9,"EVENT"],
 ["foreign repository",x=>x.event.repository.id=9,"EVENT"],
 ["ref creation",x=>x.event.created=true,"EVENT"],
 ["ref deletion",x=>x.event.deleted=true,"EVENT"],
 ["force",x=>x.event.forced=true,"EVENT"],
 ["same sha",x=>x.event.before=x.event.after,"TARGET"],
 ["wrong after",x=>x.event.after="d".repeat(40),"EVENT"],
 ["rerun",x=>x.run.run_attempt=2,"RUN"],
 ["wrong run number",x=>x.run.run_number=13,"RUN"],
 ["wrong run number consistent env",x=>{x.run.run_number=13;x.env.GITHUB_RUN_NUMBER="13"},"APPROVAL"],
 ["foreign triggering actor",x=>x.run.triggering_actor.id=99,"RUN"],
 ["wrong workflow",x=>x.workflow.path="other.yml","RUN"],
 ["old head",x=>x.refs.productionRecheck=x.event.before,"REF"],
 ["wrong checkout",x=>x.refs.checkout=x.event.before,"REF"],
 ["diverged",x=>x.compare.status="diverged","REF"],
 ["not ancestor",x=>x.compare.merge_base_commit.sha=x.env.GITHUB_SHA,"REF"],
 ["missing stage",x=>delete x.stageRun,"STAGE"],
 ["stage wrong sha",x=>x.stageRun.head_sha=x.event.before,"STAGE"],
 ["stage PR only",x=>x.stageRun.event="pull_request","STAGE"],
 ["stage job skipped",x=>x.stageJob.conclusion="skipped","STAGE"],
 ["stage job wrong run",x=>x.stageJob.run_id=52,"STAGE"],
 ["stage job wrong sha",x=>x.stageJob.head_sha=x.event.before,"STAGE"],
 ["stage job renamed",x=>x.stageJob.name="offline-safety","STAGE"],
 ["compare request wrong",x=>x.compareRequest.head=x.event.before,"REF"],
 ["compare request missing",x=>delete x.compareRequest,"REF"],
 ["read-only mode",x=>x.stageLog.content=x.stageLog.content.replace("update-schedule","inspect-match-fixture"),"STAGE_DEPLOYMENT"],
 ["read-only schedule",x=>x.stageLog.content=x.stageLog.content.replace("update-schedule","inspect-schedule-acceptance"),"STAGE_DEPLOYMENT"],
 ["missing log",x=>delete x.stageLog,"STAGE_DEPLOYMENT"],
 ["wrong log job",x=>x.stageLog.requestedJobId=52,"STAGE_DEPLOYMENT"],
 ["missing upload",x=>x.stageLog.content=x.stageLog.content.replace("ZS_APP_STAGE_WORKER_UPLOAD_ACK\n",""),"STAGE_DEPLOYMENT"],
 ["missing completion",x=>x.stageLog.content=x.stageLog.content.replace("ZS_APP_STAGE_WORKER_WITNESS_COMPLETE",""),"STAGE_DEPLOYMENT"],
 ["duplicate completion",x=>x.stageLog.content+="\nZS_APP_STAGE_WORKER_WITNESS_COMPLETE","STAGE_DEPLOYMENT"],
 ["different digest",x=>x.stageLog.content=x.stageLog.content.replace("ACK: "+"1".repeat(64),"ACK: "+"3".repeat(64)),"STAGE_DEPLOYMENT"],
 ["failed witness",x=>x.stageLog.content+="\nZS_APP_STAGE_WORKER_WITNESS_FAILURE: {}", "STAGE_DEPLOYMENT"],
 ["skipped deploy step",x=>x.stageJob.steps[1].conclusion="skipped","STAGE_DEPLOYMENT"],
 ["unbound digest",x=>{let p=JSON.parse(x.acceptance.body);p.bundleDigest="3".repeat(64);x.acceptance.body=JSON.stringify(p)},"ACCEPTANCE"],
 ["invalid minimized shape",x=>x.approval.minimized="false","APPROVAL"],
 ["prior witness missing",x=>delete x.prior,"PRIOR"],
 ["prior witness altered",x=>x.prior.versionHash="1".repeat(64),"APPROVAL"],
 ["missing approval",x=>delete x.approval,"APPROVAL"],
 ["edited approval",x=>x.approval.updated_at="2026-12-07T12:04:00Z","APPROVAL"],
 ["minimized approval",x=>x.approval.minimized=true,"APPROVAL"],
 ["wrong approver",x=>x.approval.user.id=5,"APPROVAL"],
 ["wrong issue",x=>x.approval.issue_url=x.approval.issue_url.replace("517","789"),"APPROVAL"],
 ["wrong acceptance record",x=>{let p=JSON.parse(x.acceptance.body);p.stageRunId=99;x.acceptance.body=JSON.stringify(p)},"ACCEPTANCE"],
 ["duplicate ids",x=>x.permit.id=x.approval.id,"RECORD_REUSE"],
 ["wrong env",x=>{let p=JSON.parse(x.approval.body);p.environment="stage";x.approval.body=JSON.stringify(p)},"APPROVAL"],
 ["wrong target",x=>x.targetHash="2".repeat(64),"APPROVAL"],
 ["unknown quota exception",x=>{let p=JSON.parse(x.permit.body);p.unknownQuotaApproved=true;x.permit.body=JSON.stringify(p)},"PERMIT"],
 ["old permit kind",x=>{let p=JSON.parse(x.permit.body);p.kind="zs-prod-ordinary-closed-permit-v1";x.permit.body=JSON.stringify(p)},"PERMIT"],
 ["wrong permit approval",x=>{let p=JSON.parse(x.permit.body);p.approvalRecord=999;x.permit.body=JSON.stringify(p)},"PERMIT"],
 ["expired",x=>x.now=Date.parse("2026-12-07T12:45:00Z"),"WINDOW"],
 ["late approval",x=>{x.approval.created_at=x.approval.updated_at="2026-12-07T12:08:00Z"},"WINDOW"],
 ["permit after push",x=>{x.permit.created_at=x.permit.updated_at="2026-12-07T12:06:00Z"},"WINDOW"],
 ["acceptance before deploy",x=>{x.acceptance.created_at=x.acceptance.updated_at="2026-12-07T11:59:00Z"},"WINDOW"],
 ["overlong permit",x=>{let p=JSON.parse(x.permit.body);p.validUntil="2026-12-07T14:00:00Z";x.permit.body=JSON.stringify(p)},"WINDOW"]
 ];
}
const result=checkProxyCandidate(makeFixture());
assert.equal(result.deploymentAllowed,false);assert.equal(result.environmentApprovalVerified,false);assert.equal(result.quotaVerified,false);assert.equal(result.singleUseVerified,false);
let n=1;for(const mode of [null,undefined]){const x=makeFixture();for(const key of ["approval","permit","acceptance"]){if(mode===undefined)delete x[key].minimized;else x[key].minimized=mode;}assert.equal(checkProxyCandidate(x).deploymentAllowed,false);n++;}
for(const [name,mut,code] of cases()){const x=makeFixture();mut(x);assert.throws(()=>checkProxyCandidate(x),{message:'PROXY_CANDIDATE_NO_GO_'+code},name);n++;}
console.log('Production proxy candidate: '+n+' offline scenarios PASS; execution prohibited');
