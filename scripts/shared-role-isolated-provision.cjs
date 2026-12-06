'use strict';
// Pure first-provision request contract; deliberately no network or CLI entry.
// A future authorized runner must acquire the existing shared exclusion and
// fresh quota, attest account/plan, and reconcile every ambiguous response.
const crypto=require('node:crypto');
const {NAME,DBNAME}=require('./shared-role-isolated-preflight.cjs');
const stop=x=>{throw Error('SHARED_ISOLATED_PROVISION_NO_GO_'+x)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const revisionOk=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const base='https://api.cloudflare.com/client/v4/accounts/';
const budget=Object.freeze({reads:50000,writes:2000});
const tags=['zs-shared-role-isolated-20261206'];
function preflight({account,revision,quota,now,workers,databases}={}){
 if(!hex(account)||!revisionOk(revision)||!Number.isFinite(now))stop('SCOPE');
 const at=Date.parse(quota?.observedAt),day=new Date(now).toISOString().slice(0,10);
 if(!Number.isFinite(at)||at>now||now-at>300000||quota.day!==day||new Date(at).toISOString().slice(0,10)!==day||quota.withinReserve!==true||![quota.rowsRead,quota.rowsWritten].every(x=>Number.isSafeInteger(x)&&x>=0))stop('QUOTA_UNKNOWN');
 if(quota.rowsRead+budget.reads>=3500000||quota.rowsWritten+budget.writes>=70000)stop('QUOTA_RESERVE');
 // Complete bounded inventories, not search hits or a 404. Caller must prove
 // pagination completeness with API result_info; do not invent attestation.
 const normalize=(o,idKey,ok)=>{
  if(o?.complete!==true||!Array.isArray(o.rows)||o.rows.length>1000||o.rows.some(x=>!ok(x?.[idKey])||typeof x.name!=='string'||!x.name))stop('INVENTORY');
  const a=o.rows.map(x=>({id:x[idKey],name:x.name})).sort((a,b)=>a.id.localeCompare(b.id));
  if(new Set(a.map(x=>x.id)).size!==a.length||new Set(a.map(x=>x.name)).size!==a.length)stop('INVENTORY_DUPLICATE');
  return a;
 };
 const w=normalize(workers,'id',hex),d=normalize(databases,'uuid',uuid);
 if(w.some(x=>x.name===NAME)||d.some(x=>x.name===DBNAME))stop('ALREADY_EXISTS_RECONCILE');
 // This proof is a local request candidate, NOT a lock or live permit.
 const expected={account,revision,day,observedAt:quota.observedAt,workerInventoryDigest:digest(w),databaseInventoryDigest:digest(d),workerIds:w.map(x=>x.id),databaseIds:d.map(x=>x.id)};
 return {expected,proofDigest:digest(expected),budget,worker:{method:'POST',url:base+account+'/workers/workers',body:{name:NAME,logpush:false,observability:{enabled:false,logs:{enabled:false,persist:false,invocation_logs:false},traces:{enabled:false,persist:false}},subdomain:{enabled:false,previews_enabled:false},tags:[...tags],tail_consumers:[]}},database:{method:'POST',url:base+account+'/d1/database',body:{name:DBNAME}},deploymentAllowed:false};
}
function verifyPlan(plan){
 const e=plan?.expected;
 if(plan?.deploymentAllowed!==false||!e||!hex(e.account)||!revisionOk(e.revision)||plan.proofDigest!==digest(e)||!Array.isArray(e.workerIds)||!Array.isArray(e.databaseIds))stop('PLAN');
 return e;
}
function verifyWorker(plan,worker){
 const e=verifyPlan(plan);
 if(!hex(worker?.id)||worker.name!==NAME||e.workerIds.includes(worker.id)||worker.deployed_on!==null||worker.logpush!==false||worker.observability?.enabled!==false||worker.observability?.logs?.enabled!==false||worker.observability?.traces?.enabled!==false||worker.subdomain?.enabled!==false||worker.subdomain?.previews_enabled!==false||!Array.isArray(worker.tail_consumers)||worker.tail_consumers.length||JSON.stringify(worker.tags)!==JSON.stringify(tags))stop('WORKER_SURFACE');
 const refs=worker.references;
 if(!refs||Object.keys(refs).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(refs).some(x=>!Array.isArray(x)||x.length))stop('WORKER_REFERENCES');
 return worker.id;
}
function verifyDatabase(plan,db){
 const e=verifyPlan(plan);
 if(!uuid(db?.uuid)||db.name!==DBNAME||e.databaseIds.includes(db.uuid))stop('DB_ID');
 return db.uuid;
}
function verifyCreated(plan,worker,db){
 const e=verifyPlan(plan),workerId=verifyWorker(plan,worker),databaseId=verifyDatabase(plan,db);
 // Confirm exact empty schema via a subsequent read and reconcile creation
 // timestamps / account / immutable IDs from an actual independent GET.
 // Creation response alone does not prove isolation or permit initialization.
 return {workerId,databaseId,revision:e.revision,createdSurfaceMatched:true,emptySchemaProven:false,deploymentAllowed:false};
}
module.exports={preflight,verifyCreated,verifyWorker,verifyDatabase,budget,NAME,DBNAME};
