'use strict';
// GEN17 candidate. Only the reviewed manual Environment workflow may use
// this entrypoint. Every external mutation has its own exact, run-bound permit.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const r=require('./app-native-production-initialization-runner.cjs');
const operations=Object.freeze({
 'closed-version-create':r.createConfirmedClosedVersionExecutor,
 'closed-version-deploy':r.createConfirmedClosedActivationExecutor,
 'publish-initialization':r.createConfirmedPublicationExecutor,
 'close-route':r.createConfirmedRouteCloseExecutor,
 'replace-closed':r.createConfirmedReplacementExecutor
});
const fail=()=>{throw Error('PRODUCTION_INIT_WORKFLOW_NO_GO_SCOPE')};
function choose(env,event){
 if(!env||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_JOB!=='execute'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA||!Object.hasOwn(operations,event?.inputs?.operation)||event.inputs.approval!==env.ZS_APP_PROD_INITIALIZATION_APPROVAL)fail();
 const op=event.inputs.operation;
 if(!/^[1-9][0-9]*$/.test(event.inputs.approval_record||'')||['closed-version-deploy','publish-initialization','replace-closed'].includes(op)&&!/^[1-9][0-9]*$/.test(event.inputs.witness_record||'')||op==='publish-initialization'&&(event.inputs.owner_ready!=='true'||!/^[1-9][0-9]*$/.test(event.inputs.closure_record||'')))fail();
 return operations[op];
}
async function main(){
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail();
 const event=JSON.parse(fs.readFileSync(p,'utf8')),factory=choose(env,event);
 // Diagnostics contain fixed phase names and aggregate counters only.
 // Never print exceptions from upstream HTTP, credentials, private manifest,
 // content, binding values or raw resource IDs.
 const allowed=new Set(['PLAN','TARGET','QUOTA','QUOTA_STOP','READ_METRICS','VERIFIED','PREFLIGHT_VERIFIED','VERSION_INVENTORY_STATUS','NEVER_DEPLOYED_SURFACE_VERIFIED','VERSION_ONLY_INTENT','VERSION_ONLY_ACK','CLOSED_VERSION_VERIFIED','CONFIRMED_METADATA_VERIFIED','CLOSED_ACTIVATION_INTENT','CLOSED_ACTIVATION_ACK','CLOSED_ACTIVATION_VERIFIED','INITIALIZATION_PUBLICATION_INTENT','INITIALIZATION_PUBLICATION_ACK','INITIALIZATION_PUBLICATION_VERIFIED','CLOSE_ROUTE_INTENT','WORKERS_DEV_ROUTE_CLOSED','CLOSED_REPLACEMENT_INTENT','CLOSED_REPLACEMENT_VERIFIED']);
 const report=(name)=>{if(allowed.has(name))console.log('PRODUCTION_INIT_PHASE '+name)};
 const result=await factory({env,event,read:p=>fs.readFileSync(p,'utf8'),proveMain:createMainProof(execFileSync),report})();
 // All runner returns are deliberately non-secret commitments or fixed
 // state flags. Only creation/activation outputs are needed as witnesses.
 const safe={state:result.state,targetHash:result.targetHash,window:result.window,versionWitness:result.versionWitness,activationWitness:result.activationWitness,publicationAllowed:result.publicationAllowed,generalReleaseAllowed:result.generalReleaseAllowed,registrationVerified:result.registrationVerified,routeMutationPerformed:result.routeMutationPerformed};
 console.log('PRODUCTION_INITIALIZATION_RESULT '+JSON.stringify(safe));
}
if(require.main===module)main().catch(e=>{console.error(/^PRODUCTION_[A-Z_]+_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_INIT_WORKFLOW_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={choose};
