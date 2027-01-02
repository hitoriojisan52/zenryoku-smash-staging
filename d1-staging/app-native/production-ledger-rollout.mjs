// Fixed production-only bridge. An exact certified overlay is the sole
// activation signal; no settings changes, user toggles or migration API.
import {ledgerEpoch,ledgerGuard} from './ledger-integrity.mjs';
import {inspectLedgerOverlay,ledgerNamespaceSql,ledgerAbsentSql,isLedgerIndependentAsset,isLedgerIndependentPublicMenu,ledgerIndependentAssetEnvironment,tryLedgerIdleProbe,tryLedgerAuthSessionEnvironment} from './stage-ledger-rollout.mjs';
export const Q29_PRODUCTION_ORIGIN='https://zenryoku-smash-app-prd.zensuma.workers.dev';
const fail=()=>{throw Error('Q29_PRODUCTION_LEDGER_SCOPE');};
function assertProductionLedgerScope(env,revision){
 if(!/^[a-f0-9]{40}$/.test(revision??'')||env?.ZS_APP_PRODUCTION_REVISION!==revision||
    env.APP_NATIVE_BFF_ORIGIN!==Q29_PRODUCTION_ORIGIN||env.ZS_APP_PRODUCTION_RELEASE_ENABLED!=='true'||
    env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||env.APP_NATIVE_SETUP_ENABLED!=='false'||
    env.APP_NATIVE_DB||!env.APP_NATIVE_BFF_DB||env.APP_NATIVE_LEDGER_INTEGRITY_V1!==undefined||
    ['ZS_APP_STAGE_AUTH_ONLY','ZS_APP_STAGE_SETUP_ONLY','ZS_APP_STAGE_AUTOMATED_PROVISION','ZS_APP_STAGE_CRON_ENABLED','ZS_APP_NATIVE_SYNTHETIC_ONLY'].some(k=>env[k]!==undefined))fail();
}
export async function productionLedgerEnvironment(env,revision){
 assertProductionLedgerScope(env,revision);
 const db=env.APP_NATIVE_BFF_DB,inventory=await db.prepare(ledgerNamespaceSql).all();
 if(inventory?.success!==true)fail();
 const enabled=inspectLedgerOverlay(inventory.results);
 const wrapped={ledgerIntegrityV1:enabled,prepare:s=>db.prepare(s),async batch(statements){
  if(enabled)return db.batch(statements);
  const res=await db.batch([ledgerGuard(db,ledgerAbsentSql),...statements]);
  if(!Array.isArray(res)||res.length!==statements.length+1||res[0]?.success!==true||res[0]?.results?.[0]?.authorized!==1)fail();
  return res.slice(1);
 }};
 return {env:{...env,APP_NATIVE_BFF_DB:wrapped,...(enabled?{APP_NATIVE_LEDGER_INTEGRITY_V1:'true'}:{})},mode:enabled?'certified':'legacy'};
}
export async function productionLedgerFetch(req,env,handler,revision,assets,menuAssets){
 if(new URL(req.url).origin!==Q29_PRODUCTION_ORIGIN)return new Response(null,{status:503});
 try{
  assertProductionLedgerScope(env,revision);
  if(isLedgerIndependentAsset(req,assets))return await handler(req,ledgerIndependentAssetEnvironment(env,'production'));
  if(isLedgerIndependentPublicMenu(req,menuAssets))return await handler(req,ledgerIndependentAssetEnvironment(env,'production',{publicMenu:true}));
  const auth=await tryLedgerAuthSessionEnvironment(req,env);
  if(auth)return await handler(req,auth);
  const {env:ready,mode}=await productionLedgerEnvironment(env,revision),u=new URL(req.url),
   health=req.method==='GET'&&u.pathname==='/d1-app/v1/health'&&!u.search;
  if(health&&mode==='certified')await ledgerEpoch(ready.APP_NATIVE_BFF_DB);
  const result=await handler(req,ready);
  if(!health||result.status!==200)return result;
  const h=new Headers(result.headers);h.set('x-zs-q29-ledger-bridge','Q29_PRODUCTION_LEDGER_BRIDGE_V1');h.set('x-zs-q29-ledger-mode',mode);h.set('x-zs-q29-source-revision',revision);
  return new Response(result.body,{status:result.status,headers:h});
 }catch{return Response.json({ok:false,error:'unavailable'},{status:503,headers:{'cache-control':'no-store'}});}
}
export async function productionLedgerScheduled(controller,env,handler,revision,probe){
 assertProductionLedgerScope(env,revision);
 const idle=await tryLedgerIdleProbe(controller,env,'production',probe);
 if(idle)return idle;
 const ready=await productionLedgerEnvironment(env,revision);
 return handler(controller,ready.env);
}
