/**
 * Phase106 OFFLINE ONLY: restart-after-ambiguous-setup READ-ONLY interlock.
 *
 * Nothing here issues a credential, operation ID, save request, or D1 write.
 * The caller-supplied callbacks are a SYNTHETIC server boundary, NOT a
 * production adapter. Real auth/lookup/transaction integration needs
 * separate approval and cannot be made safe merely by importing this file.
 *
 * A fresh browser has NO prior in-memory Phase46 ticket. A stale setup-state
 * read must never re-authorize a duplicate admin/opening write. A complete,
 * server-owned operation registry is mandatory even if status says generation0.
 */

const ORIGIN='https://restart.fixture.invalid';
const OP=/^[A-Za-z0-9_-]{12,80}$/;
const EPOCH=/^[A-Za-z0-9_-]{12,80}$/;
const err=(status)=>Object.assign(new Error('phase106_offline_no_go'),{status});
const stateShape=(x)=>{
  if(!x||typeof x!=='object'||Array.isArray(x))return null;
  if(x.state==='uninitialized'&&x.generation===0)return Object.freeze({state:x.state,generation:0});
  if(x.state==='admin_ready'&&x.generation===1)return Object.freeze({state:x.state,generation:1});
  if(x.state==='ready'&&x.generation===2)return Object.freeze({state:x.state,generation:2});
  return null;
};
function parseStatus(response){
  if(!response||typeof response!=='object'||Array.isArray(response))throw err(503);
  if(response.httpStatus!==200){
    if(response.httpStatus===401)throw err(401);
    if(response.httpStatus===403)throw err(403);
    if(response.httpStatus===409)throw err(409);
    throw err(503);
  }
  const parsed=stateShape(response.body);
  if(!parsed)throw err(503);
  return parsed;
}
function parseRegistry(registry,expected){
  if(!registry||Array.isArray(registry)||typeof registry!=='object'||
     registry.historyComplete!==true||!Number.isSafeInteger(registry.revision)||
     registry.revision<1||!EPOCH.test(registry.authorityEpoch||'')||
     !Array.isArray(registry.operations)||registry.operations.length>2||
     registry.state!==expected.state||registry.generation!==expected.generation)
    throw err(409);
  const ids=new Set(),types=new Set(),operations=[];
  for(const entry of registry.operations){
    if(!entry||typeof entry!=='object'||Array.isArray(entry)||
       !OP.test(entry.operationId||'')||
       !['setup.admin','setup.opening'].includes(entry.operation)||
       entry.expectedGeneration!==(entry.operation==='setup.admin'?0:1)||
       !['committed','pending','unknown','manual_review'].includes(entry.result)||
       ids.has(entry.operationId)||types.has(entry.operation))
      throw err(409);
    ids.add(entry.operationId);types.add(entry.operation);
    operations.push(Object.freeze({operation:entry.operation,
      operationId:entry.operationId,expectedGeneration:entry.expectedGeneration,
      result:entry.result}));
  }
  operations.sort((a,b)=>a.expectedGeneration-b.expectedGeneration);
  return Object.freeze({state:registry.state,generation:registry.generation,
    revision:registry.revision,authorityEpoch:registry.authorityEpoch,
    operations:Object.freeze(operations)});
}
function equivalent(a,b){
  return a.state===b.state&&a.generation===b.generation&&
    a.revision===b.revision&&a.authorityEpoch===b.authorityEpoch&&
    a.operations.length===b.operations.length&&
    a.operations.every((x,i)=>{
      const y=b.operations[i];
      return x.operation===y.operation&&x.operationId===y.operationId&&
        x.expectedGeneration===y.expectedGeneration&&x.result===y.result;
    });
}
function decide(state,registry){
  const records=registry.operations;
  if(records.some(o=>o.result!=='committed'))throw err(409);
  const names=records.map(o=>o.operation);
  if(state.generation===0&&names.length===0)return 'preview_admin_only';
  if(state.generation===1&&names.length===1&&names[0]==='setup.admin')
    return 'preview_opening_only';
  if(state.generation===2&&names.length===2&&names[0]==='setup.admin'&&
     names[1]==='setup.opening')return 'completed_read_only';
  throw err(409);
}
function response(code,mode,state=null){
  const body=Object.freeze({
    mode,writeAllowed:false,requiresServerWriteAuthorization:true,
    ...(state&&code===200?{state:state.state,generation:state.generation}:{})
  });
  return Object.freeze({httpStatus:code,headers:Object.freeze({
    'cache-control':'no-store','referrer-policy':'no-referrer',
    'x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'
  }),body});
}
export function createPhase106OfflineRestartInterlock({
  offlineOnly,fixtureOrigin,readVerifiedStatus,readServerRegistry
}={}){
  if(offlineOnly!==true||fixtureOrigin!==ORIGIN||
     typeof readVerifiedStatus!=='function'||typeof readServerRegistry!=='function')
    throw err(503);
  // No public request/subject/operationId parameter: the injected server
  // adapter must derive authorization from the current validated session.
  async function sample(){
    let result,registry;
    try{result=await readVerifiedStatus();}catch{throw err(503);}
    const status=parseStatus(result);
    try{registry=await readServerRegistry();}catch{throw err(503);}
    return {status,registry:parseRegistry(registry,status)};
  }
  return Object.freeze({
    async reviewAfterRestart(){
      try{
        const first=await sample();
        const second=await sample();
        if(first.status.state!==second.status.state||
           first.status.generation!==second.status.generation||
           !equivalent(first.registry,second.registry))throw err(409);
        const mode=decide(second.status,second.registry);
        // A 200 only permits displaying a candidate READ-ONLY state.
        // Actual writers must independently revalidate everything and CAS.
        return response(200,mode,second.status);
      }catch(error){
        const code=[401,403,409].includes(error?.status)?error.status:503;
        return response(code,code===401?'reauth_required':
          code===403?'access_denied':'manual_review');
      }
    }
  });
}
