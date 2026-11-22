// PHASE94_OFFLINE_PLANNER_ONLY. No Cloudflare or GitHub network calls.
// This is not an approval, deployment runner or proof of actual Cloudflare state.
const REPO='hitoriojisan52/zenryoku-smash-staging';
const ORIGINAL_D1=['zenryoku-smash-d1-atomic-fixture-stage','zenryoku-smash-staging-d1'];
const FIXED_WORKER='zenryoku-smash-p94-native-cron-fixture-stage';
const MODE=new Set(['PRECREATED_INDIVIDUAL_ADMIN','RUN_ID_PRODUCT_ADMIN']);
function deny(code){throw new Error('PHASE94_'+code);}
function exactKeys(obj,allowed,label){
 if(!obj||typeof obj!=='object'||Array.isArray(obj))deny(label+'_OBJECT_REQUIRED');
 const unexpected=Object.keys(obj).filter(x=>!allowed.includes(x));
 if(unexpected.length||allowed.some(x=>!Object.hasOwn(obj,x)))deny(label+'_KEYS_INVALID');
}
function names(items,label){
 if(!Array.isArray(items))deny(label+'_INVENTORY_REQUIRED');
 const set=new Set();
 for(const name of items){
  if(typeof name!=='string'||!/^[a-z][a-z0-9-]{1,99}$/.test(name))
   deny(label+'_NAME_INVALID');
  if(set.has(name))deny(label+'_DUPLICATE');
  set.add(name);
 }
 return [...set].sort();
}
function d1(items,label){
 if(!Array.isArray(items)||items.length!==2)deny(label+'_TWO_DATABASES_REQUIRED');
 const seenNames=new Set(),seenIds=new Set();
 for(const item of items){
  exactKeys(item,['name','id'],label+'_ROW');
  if(!ORIGINAL_D1.includes(item.name)||seenNames.has(item.name))
   deny(label+'_ORIGINAL_NAME_MISMATCH');
  if(typeof item.id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(item.id)||seenIds.has(item.id))
   deny(label+'_ID_INVALID');
  seenNames.add(item.name);seenIds.add(item.id);
 }
 if(ORIGINAL_D1.some(x=>!seenNames.has(x)))deny(label+'_ORIGINAL_SET_MISMATCH');
 return items.map(x=>({name:x.name,id:x.id})).sort((a,b)=>a.name.localeCompare(b.name));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function emptySecuritySurface(surface){
 exactKeys(surface,['bindings','routes','customDomains','secrets','schedules'],'WORKER_SURFACE');
 for(const [key,value] of Object.entries(surface))
  if(!Array.isArray(value)||value.length!==0)deny('WORKER_'+key.toUpperCase()+'_NOT_EMPTY');
}
export function planOfflineWorkerLifecycle(input){
 exactKeys(input,['repository','eventName','ref','environment','runId','mode',
  'workersBefore','originalD1Before','candidateWorkerSurface'],'INPUT');
 if(input.repository!==REPO||input.eventName!=='push'||
    input.ref!=='refs/heads/main'||input.environment!=='d1-staging')
  deny('TRUSTED_GITHUB_CONTEXT_REQUIRED');
 if(typeof input.runId!=='string'||!/^[1-9][0-9]{7,19}$/.test(input.runId))
  deny('RUN_ID_REQUIRED');
 if(!MODE.has(input.mode))deny('MODE_NOT_ALLOWED');
 const beforeWorkers=names(input.workersBefore,'BEFORE_WORKERS');
 if(beforeWorkers.length===0)deny('WORKER_BASELINE_REQUIRED');
 const beforeD1=d1(input.originalD1Before,'BEFORE_D1');
 const workerName=input.mode==='PRECREATED_INDIVIDUAL_ADMIN'
  ?FIXED_WORKER:'zenryoku-smash-p94-'+input.runId+'-cron';
 if(input.mode==='PRECREATED_INDIVIDUAL_ADMIN'){
  if(!beforeWorkers.includes(workerName))deny('PRECREATED_WORKER_MISSING');
  emptySecuritySurface(input.candidateWorkerSurface);
 }else{
  if(beforeWorkers.includes(workerName))deny('NEW_WORKER_COLLISION');
  if(input.candidateWorkerSurface!==null)deny('NONEXISTENT_WORKER_SURFACE_MUST_BE_NULL');
 }
 const expectedPostWorkers=beforeWorkers.filter(x=>x!==workerName);
 const expectedPostD1=beforeD1;
 return Object.freeze({
  status:'OFFLINE_PREVIEW_ONLY_NOT_AUTHORIZED_TO_DEPLOY',
  runId:input.runId,mode:input.mode,workerName,
  disposableD1Names:Object.freeze([
   'zenryoku-smash-p94-'+input.runId+'-native',
   'zenryoku-smash-p94-'+input.runId+'-restore']),
  expectedPostWorkers:Object.freeze(expectedPostWorkers),
  expectedPostD1:Object.freeze(expectedPostD1),
  requiresSeparateSecretApproval:true,
  realWorkerCronNativeTested:false
 });
}
export function checkOfflineCleanupClaim(plan,evidence){
 if(!plan||plan.status!=='OFFLINE_PREVIEW_ONLY_NOT_AUTHORIZED_TO_DEPLOY')
  deny('VALID_PLAN_REQUIRED');
 exactKeys(evidence,['workersAfter','d1After','remainingCronTargets',
  'remainingBindings','remainingSecrets','deletedWorkerName','deletedD1Names',
  'originalReadOnlySnapshotUnchanged'],'EVIDENCE');
 const workers=names(evidence.workersAfter,'AFTER_WORKERS');
 const databases=d1(evidence.d1After,'AFTER_D1');
 if(!same(workers,plan.expectedPostWorkers))deny('WORKER_RESIDUE_OR_BASELINE_CHANGED');
 if(!same(databases,plan.expectedPostD1))deny('D1_RESIDUE_OR_ORIGINAL_CHANGED');
 for(const k of ['remainingCronTargets','remainingBindings','remainingSecrets'])
  if(!Array.isArray(evidence[k])||evidence[k].length!==0)
   deny('RESOURCE_REFERENCES_REMAIN');
 if(evidence.deletedWorkerName!==plan.workerName)
  deny('DELETED_WORKER_OWNERSHIP_MISMATCH');
 if(!same(names(evidence.deletedD1Names,'DELETED_D1'),[...plan.disposableD1Names].sort()))
  deny('DELETED_D1_OWNERSHIP_MISMATCH');
 if(evidence.originalReadOnlySnapshotUnchanged!==true)
  deny('ORIGINAL_SNAPSHOT_NOT_PROVEN');
 return Object.freeze({status:'SYNTHETIC_CLEANUP_CLAIM_VALID_SHAPE_ONLY',
  runId:plan.runId,realCloudflareVerified:false});
}
