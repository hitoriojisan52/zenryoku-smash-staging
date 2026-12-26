'use strict';
// Optional, separately owner-approved version binding. No live transport here.
// Absence is the historical OFF state; retained starts may not be altered.
const bindingName='APP_NATIVE_PRACTICE_REWARDS_FROM';
const keys=Object.freeze(['practiceRewardsTransition','practiceRewardsFrom','practiceRewardsProbeRunId','practiceRewardsProbeJobId','practiceRewardsProbeDigest']);
const fail=()=>{throw Error('PRODUCTION_PRACTICE_REWARDS_SCOPE')};
const canonicalStart=x=>typeof x==='string'&&Number.isSafeInteger(Date.parse(x))&&new Date(x).toISOString()===x&&Date.parse(x)%300000===0;
function fields(scope){return Object.fromEntries(keys.filter(k=>Object.hasOwn(scope||{},k)).map(k=>[k,scope[k]]));}
function validate(p,{retained,operation,parkingContinuity,miniappTransition}={}){
 const f=fields(p);if(!Object.keys(f).length)return f;
 if(!retained||!parkingContinuity||miniappTransition!=='retain-a48'||!['v16_ordinary','v16_ordinary_resume','v16_ordinary_rollback'].includes(operation)||!Number.isSafeInteger(p.activeNumber)||p.activeNumber<29||!['probe','enable','retain','disable'].includes(f.practiceRewardsTransition))fail();
 const mode=f.practiceRewardsTransition;
 if(mode==='probe'){if(Object.keys(f).length!==1||operation!=='v16_ordinary')fail();return f;}
 if(!canonicalStart(f.practiceRewardsFrom)||mode==='enable'&&(Object.keys(f).length!==5||![f.practiceRewardsProbeRunId,f.practiceRewardsProbeJobId].every(n=>Number.isSafeInteger(n)&&n>0)||!/^[a-f0-9]{64}$/.test(f.practiceRewardsProbeDigest||''))||mode!=='enable'&&Object.keys(f).length!==2)fail();
 if(mode!=='enable'&&p.activeNumber<30)fail();
 return f;
}
function checkWindow(scope,operation,until,now){
 if(scope?.practiceRewardsTransition==='enable'&&operation!=='v16_ordinary_rollback'&&(!Number.isSafeInteger(now)||!Number.isSafeInteger(until)||Date.parse(scope.practiceRewardsFrom)<=Math.max(now,until)+900000))fail();
}
function bindingPlan(old,pins,{retained,now}={}){
 const f=validate(pins,{retained,operation:'v16_ordinary',parkingContinuity:!!pins?.parkingSchemaDigest,miniappTransition:pins?.miniappLinkTransition});
 const present=old.filter(b=>b.name===bindingName),mode=f.practiceRewardsTransition;
 if(!mode||mode==='probe'){if(present.length)fail();return {old:[],next:[],delta:0,changed:false};}
 const binding={name:bindingName,type:'plain_text',text:f.practiceRewardsFrom};
 if(mode==='enable'?present.length!==0:present.length!==1||present[0].type!==binding.type||present[0].text!==binding.text)fail();
 // For a forward activation, the immutable candidate must be created before
 // the effective start; historical rollback reconstruction uses creation time.
 if(mode==='enable'&&(!Number.isSafeInteger(now)||Date.parse(f.practiceRewardsFrom)<=now+60000))fail();
 return {old:mode==='enable'?[]:[binding],next:mode==='disable'?[]:[binding],delta:mode==='enable'?1:mode==='disable'?-1:0,changed:mode!=='retain'};
}
module.exports={bindingName,fields,validate,checkWindow,bindingPlan};

const crypto=require('node:crypto');
const uint=n=>Number.isSafeInteger(n)&&n>=0;
const digest=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
// A measurement is not a guarantee of future D1/Worker consumption. Use a
// deliberately conservative envelope of 16 candidate checks at the single
// daily midnight tick, plus a fourfold sample allowance for pending/proof/
// mutation/bonus work. This is an estimate, not a measured write-path bound.
// Keep the existing independent 50,000-row reserve and exact proof gates.
const dailyCadence='daily-jst-midnight-v1';
const estimatedDailyReads=(baseline,sample)=>baseline+16*sample*4;
function measureProbe(body,{d1,worker,sourceRevision,sourceVersionHash,sourceDeploymentHash,revision}={}){
 if(body?.success!==true||!Array.isArray(body.result)||body.result.length!==4||body.errors?.length||body.result.some(x=>x?.success!==true||!Array.isArray(x.results)||x.results.length!==1||!uint(x.meta?.rows_read)||x.meta?.rows_written!==0||!Number.isFinite(x.meta?.duration)||x.meta.duration<0))fail();
 const [marker,setup,lookup,sample]=body.result;
 const a=marker.results[0],b=setup.results[0],c=lookup.results[0],d=sample.results[0];
 const exact=(v,ks)=>v&&Object.keys(v).sort().join(',')===ks.slice().sort().join(',');
 if(!exact(a,['matched'])||a.matched!==1||!exact(b,['matched'])||b.matched!==1||!exact(c,['candidates','proved'])||!uint(c.candidates)||c.candidates>17||!uint(c.proved)||c.proved>c.candidates||!exact(d,['pending','sampled'])||![0,1].includes(d.pending)||![0,1].includes(d.sampled)||d.sampled===0&&d.pending!==0||!uint(d1?.rowsRead)||!uint(d1?.rowsWritten)||!uint(worker?.requests))fail();
 const baselineRows=marker.meta.rows_read+setup.meta.rows_read+lookup.meta.rows_read,sampleRows=sample.meta.rows_read;
 const estimate=estimatedDailyReads(baselineRows,sampleRows);
 const passed=d.sampled===1&&c.candidates<=16&&c.proved===c.candidates&&uint(estimate)&&d1.rowsRead+estimate+50000<3500000&&d1.rowsWritten+2000<70000&&worker.requests+1000<70000;
 return Object.freeze({state:'practice-rewards-read-probe-verified',cadence:dailyCadence,revision,sourceRevision,sourceVersionHash,sourceDeploymentHash,baselineRows,sampleRows,estimatedDailyReadRows:estimate,rowsRead:baselineRows+sampleRows,rowsWritten:0,readBatches:1,candidates:c.candidates,proved:c.proved,sampled:d.sampled,pending:d.pending,durationMs:Math.ceil(body.result.reduce((n,x)=>n+x.meta.duration,0)),accountReadRows:d1.rowsRead,accountWriteRows:d1.rowsWritten,accountWorkerRequests:worker.requests,decision:passed?'PASS':'STOP',versionUploads:0,deploymentPosts:0,configurationWrites:0,retryAllowed:false});
}
function verifyProbeReceipt(v,scope){
 const required=['state','cadence','revision','sourceRevision','sourceVersionHash','sourceDeploymentHash','baselineRows','sampleRows','estimatedDailyReadRows','rowsRead','rowsWritten','readBatches','candidates','proved','sampled','pending','durationMs','accountReadRows','accountWriteRows','accountWorkerRequests','decision','versionUploads','deploymentPosts','configurationWrites','retryAllowed'];
 if(!v||Object.keys(v).sort().join(',')!==required.sort().join(',')||v.state!=='practice-rewards-read-probe-verified'||v.cadence!==dailyCadence||v.revision!==scope.revision||v.sourceRevision!==scope.priorRevision||v.sourceVersionHash!==scope.priorVersionHash||v.sourceDeploymentHash!==scope.priorDeploymentHash||v.decision!=='PASS'||v.sampled!==1||v.candidates!==v.proved||v.candidates>16||![v.baselineRows,v.sampleRows,v.estimatedDailyReadRows,v.rowsRead,v.candidates,v.proved,v.durationMs,v.accountReadRows,v.accountWriteRows,v.accountWorkerRequests].every(uint)||v.estimatedDailyReadRows!==estimatedDailyReads(v.baselineRows,v.sampleRows)||v.rowsRead!==v.baselineRows+v.sampleRows||v.accountReadRows+v.estimatedDailyReadRows+50000>=3500000||v.accountWriteRows+2000>=70000||v.accountWorkerRequests+1000>=70000||![0,1].includes(v.pending)||v.rowsWritten!==0||v.readBatches!==1||v.versionUploads!==0||v.deploymentPosts!==0||v.configurationWrites!==0||v.retryAllowed!==false||digest(v)!==scope.practiceRewardsProbeDigest)fail();
 return v;
}
module.exports={...module.exports,measureProbe,verifyProbeReceipt,digest};
