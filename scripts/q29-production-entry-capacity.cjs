'use strict';
// Offline fixed production planner. No provider credentials, execution,
// network, restore, LINE, or retry. Existing production gates own admission.
const {createHash}=require('node:crypto'),shared=require('./q29-stage-entry-capacity.cjs'),catalog=require('./production-t01-catalog.cjs'),{catalogPlan}=require('./q29-production-ledger-catalog.cjs');
const fail=s=>{throw Error('T01_PRODUCTION_CAPACITY_'+s)},hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const {guard,q,checkBatch}=shared,version='current';
let memo;
function planCatalog(){
 if(memo)return memo;
 const certified=catalogPlan();
 memo=catalog.plan(certified.after,certified.afterDigest,shared.statements(version));return memo;
}
const fenced=objects=>[...objects,...shared.fenceDefinitions(version).map(([type,name,tbl_name,sql])=>({type,name,tbl_name,sql}))].sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
const ledger=()=>guard("(SELECT COUNT(*) FROM app_native_ledger_integrity WHERE singleton=1 AND revision>=0 AND certified_revision=revision AND write_open=0)=1");
const guards=objects=>[...catalog.guardCatalog(objects,guard),ledger()];
function finish(batch){checkBatch(batch);return {plan:batch,digest:hash(batch),remoteAuthorized:false,retryAllowed:false};}
function makeFence(){const p=planCatalog();return finish([...guards(p.before),...shared.makeProductionFence(version),...guards(fenced(p.before))]);}
function clearFence(){const p=planCatalog();return finish([...guards(fenced(p.before)),...shared.clearProductionFence(version),...guards(p.before)]);}
async function prepare(read,{frozen=false}={}){
 const p=planCatalog();
 const before=frozen?fenced(p.before):p.before;
 catalog.verifyInventory(before,(await read([q(p.query)]))[0]);
 const staged=await shared.prepareProduction(read,version,{frozen});
 const batch=[...guards(before),...staged.plan,...guards(p.after)],result=finish(batch);
 return {...result,before:staged.before,version,afterDigest:p.afterDigest,beforeDigest:p.beforeDigest};
}
// Recovery/readback is classification only. Never rerun a prior migration.
async function observe(read,{prior=null,archive=false}={}){
 if(prior!==null&&(typeof prior.digest!=='string'||!/^[a-f0-9]{64}$/.test(prior.digest)||!Number.isSafeInteger(prior.count)||prior.count<0||!Number.isSafeInteger(prior.raw)||prior.raw<0))fail('PRIOR');
 const p=planCatalog(),actual=(await read([q(p.query)]))[0];
 let state;try{catalog.verifyInventory(p.after,actual);state='installed';}catch{try{catalog.verifyInventory(p.before,actual);state='not-installed';}catch{catalog.verifyInventory(fenced(p.before),actual);state='fenced-not-installed';}}
 const readback=archive||prior?await shared.snapshot(read,state==='installed'?'capacity-upload':version,version,{frozen:state==='fenced-not-installed',digestOnly:true,batchedReads:true}):null;
 const status=(await read([ledger()]))[0]?.[0]?.authorized===1;
 if(!status||prior&&(readback.digest!==prior.digest||readback.raw!==prior.raw||readback.count!==prior.count))fail('ARCHIVE_OR_LEDGER');
 return Object.freeze({state,...(readback?{digest:readback.digest,count:readback.count,raw:readback.raw}:{}),archivePreservationVerified:prior!==null,ledgerCertified:true,automaticRollbackAllowed:false,retryAllowed:false,remoteAuthorized:false});
}
async function inspect(read,prior){if(!prior)fail('PRIOR');return observe(read,{prior});}
module.exports={planCatalog,makeFence,clearFence,prepare,inspect,observe};
