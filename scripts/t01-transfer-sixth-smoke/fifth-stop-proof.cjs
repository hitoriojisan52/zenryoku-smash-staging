'use strict';
const {F,window,stopped,version,telemetry}=require('../t01-transfer-fifth-diagnose/proof.cjs'),fourth=require('../t01-transfer-begin-smoke/fourth-stop-proof.cjs'),second=require('../t01-transfer-history/second-stop-proof.cjs'),h=require('../t01-provider-execution.cjs'),crypto=require('node:crypto');
const DIAG=Object.freeze({main:'a3e99f255d1443c5b11d2b0c7c36f05fc58bc527',run:52847615204,offline:163596888519,job:163597014543,permit:8235810909,workflow:474925772,oldWitness:'a34482bf93ee75579d50ae45431c84bafdb8d0385c9223eb895b9c88c5b28347'});
const fail=x=>{throw Error('T01_FIFTH_PROOF_'+x)},hash=x=>crypto.createHash('sha256').update(x).digest('hex'),prior=Object.freeze([...fourth.prior,{version:F.version,deployment:F.deployment}]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function diagLog(log){
 const events=log.split(/\r?\n/).map(x=>/^\S+ T01_FIFTH_DIAG (.*)$/.exec(x)).filter(Boolean).map(x=>JSON.parse(x[1]));
 if(events.length!==2||!same(events[0],{phase:'FIFTH_STOP_PROVEN',run:F.run,previousRequestResend:false}))fail('DIAG_LOG');
 const x=events[1];if(x.phase!=='FIFTH_READ_RESULT'||x.kind!=='PRIOR_VERSION_REFUSED'||x.count!==1||x.version!==fourth.FOURTH.version||x.cpuMs!==1||x.wallMs!==2||x.newAuthRows!==0||x.oldAuthRows!==3||x.oldUploadRows!==2||x.currentOldShapeWitnessSha256!==DIAG.oldWitness||x.fixedFixtureBusinessCountsMatch!==true||x.historicalByteEqualityProven!==false||x.rowsRead!==48||x.rowsWritten!==0||x.appRequests!==0||x.versionWrites!==0||x.retryAllowed!==false)fail('DIAG_RESULT');
 return true;
}
function verifyTelemetry(t){const r=telemetry(t);if(r.kind!=='PRIOR_VERSION_REFUSED'||r.count!==1||r.version!==fourth.FOURTH.version||r.cpuMs!==1||r.wallMs!==2)fail('TELEMETRY');return true;}
function verifyBaseline(b,actual=true){const r=fourth.verifyBaseline(b);if(actual&&hash(JSON.stringify(r))!==DIAG.oldWitness)fail('OLD_WITNESS');return r;}
function verifyHistory(x,newVersion){const history=prior.slice().reverse();if(newVersion){if(prior.some(v=>v.version===newVersion))fail('NEW_VERSION');const id=h.verifyDeployment({deployments:[x?.deployments?.[0]]},newVersion);history.unshift({version:newVersion,deployment:id});}return h.verifyFixedDeploymentHistory(x,history);}
function verifyInventory(r,newVersion){return second.verifyVersionInventory(r,[...prior.map(v=>v.version),...(newVersion?[newVersion]:[])]);}
module.exports={F,DIAG,window,prior,stopped,version,diagLog,verifyTelemetry,verifyBaseline,verifyHistory,verifyInventory};
