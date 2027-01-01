// Verification-only bridge. Production builds never import this module.
// Exact, atomic installation of the certified overlay is the sole activation
// signal. No exposed toggle, user parameter, configuration mutation, or write.
import {ledgerEpoch,ledgerGuard,ledgerIntegrityDefinitions} from './ledger-integrity.mjs';
export const Q29_STAGE_ORIGIN='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
export const ledgerNamespaceSql="SELECT type,name,sql FROM sqlite_master WHERE name='app_native_ledger_integrity' OR name GLOB 'tr_native_ledger_epoch_*' OR name IN ('ix_native_ledger_first_open','ix_native_ledger_last_confirmed','ix_native_ledger_audit_lookup') ORDER BY name";
export const ledgerAbsentSql="NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name='app_native_ledger_integrity' OR name GLOB 'tr_native_ledger_epoch_*' OR name IN ('ix_native_ledger_first_open','ix_native_ledger_last_confirmed','ix_native_ledger_audit_lookup'))";
const fail=()=>{throw Error('Q29_STAGE_LEDGER_SCOPE');};
export function inspectLedgerOverlay(rows){
 if(!Array.isArray(rows))fail();
 if(!rows.length)return false;
 const defs=new Map(ledgerIntegrityDefinitions);
 if(rows.length!==defs.size||new Set(rows.map(x=>x.name)).size!==defs.size||rows.some(x=>!defs.has(x.name)||x.sql!==defs.get(x.name)||x.type!==(x.name==='app_native_ledger_integrity'?'table':x.name.startsWith('tr_')?'trigger':'index')))fail();
 return true;
}
function assertStageLedgerScope(env){
 if(!env||env.APP_NATIVE_BFF_ORIGIN!==Q29_STAGE_ORIGIN||env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||env.ZS_APP_STAGE_AUTH_ONLY!=='true'||env.APP_NATIVE_DB||!env.APP_NATIVE_BFF_DB||env.APP_NATIVE_LEDGER_INTEGRITY_V1!==undefined)fail();
}
// Exact, build-owned immutable assets only. HTML, private/database images,
// arbitrary user paths and every method except GET keep the original bridge.
export function isLedgerIndependentAsset(req,assets){
 if(req.method!=='GET'||!assets||typeof assets!=='object')return false;
 const u=new URL(req.url),match=/^\/d1-app\/(?:liff\/)?([a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:js|css|webp))$/.exec(u.pathname);
 return !!match&&Object.hasOwn(assets,match[1])&&typeof assets[match[1]]==='string'&&(!u.search||/^\?v=[A-Za-z0-9_-]{1,200}$/.test(u.search));
}
// Keep the existing origin/marker/ready gates inside the ordinary handler.
// The handler is not handed the D1 statement object or a transactional API:
// even a future accidental asset-route fallthrough cannot read business rows
// or execute any business write. There is no replay or fallback after a read.
const readySql="SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2";
export function ledgerIndependentAssetEnvironment(env,scope){
 const db=env.APP_NATIVE_BFF_DB;
 const markerSql=scope==='stage'?'SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1':scope==='production'?'SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1':null;
 const marker=scope==='stage'?'ZS_APP_NATIVE_BUSINESS_STAGE_20261124':scope==='production'?'ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1':null;
 if(!markerSql||!marker)fail();
 const limited=Object.freeze({prepare(sql){
  if(sql===markerSql)return Object.freeze({bind(value,...rest){if(value!==marker||rest.length)fail();return Object.freeze({first(...args){if(args.length)fail();return db.prepare(markerSql).bind(marker).first();}});}});
  if(sql===readySql)return Object.freeze({first(...args){if(args.length)fail();return db.prepare(readySql).first();}});
  fail();
 }});
 return {...env,APP_NATIVE_BFF_DB:limited};
}
export async function stageLedgerEnvironment(env){
 assertStageLedgerScope(env);
 const db=env.APP_NATIVE_BFF_DB,inventory=await db.prepare(ledgerNamespaceSql).all();
 if(inventory?.success!==true)fail();
 const enabled=inspectLedgerOverlay(inventory.results);
 const wrapped={ledgerIntegrityV1:enabled,prepare:s=>db.prepare(s),async batch(statements){
  if(enabled)return db.batch(statements);
  // A request prepared in legacy mode may not commit after activation.
  const guard=ledgerGuard(db,ledgerAbsentSql),res=await db.batch([guard,...statements]);
  if(!Array.isArray(res)||res.length!==statements.length+1||res[0]?.success!==true||res[0]?.results?.[0]?.authorized!==1)fail();
  return res.slice(1);
 }};
 // Dirty state retains the enabled mode. Existing financial fences reject
 // mutations; known completed operation receipts remain resolvable.
 return {env:{...env,APP_NATIVE_BFF_DB:wrapped,...(enabled?{APP_NATIVE_LEDGER_INTEGRITY_V1:'true'}:{})},mode:enabled?'certified':'legacy'};
}
export async function stageLedgerFetch(req,env,handler,buildInfo,assets){
 const u=new URL(req.url);
 // Do not probe a D1 for other hosts or invalid requests.
 if(u.origin!==Q29_STAGE_ORIGIN||env?.APP_NATIVE_BFF_ORIGIN!==Q29_STAGE_ORIGIN)return new Response(null,{status:503});
 try{
  assertStageLedgerScope(env);
  // Older developer configurations must retain their original catalog checks.
  const dev=env.APP_NATIVE_DEVELOPER_ENABLED==='true',pin=env.APP_NATIVE_DEVELOPER_PIN_ENABLED==='true',master=env.APP_NATIVE_DEVELOPER_MASTER_ENABLED==='true';
  if(!(dev&&!pin)&&!(pin&&!master)&&isLedgerIndependentAsset(req,assets))return await handler(req,ledgerIndependentAssetEnvironment(env,'stage'));
  const s=await stageLedgerEnvironment(env),health=req.method==='GET'&&u.pathname==='/d1-app/v1/health'&&!u.search;
  if(health&&s.mode==='certified')await ledgerEpoch(s.env.APP_NATIVE_BFF_DB);
  const result=await handler(req,s.env);
  if(!health||result.status!==200||!(/^[a-f0-9]{40}$/.test(buildInfo?.revision||'')))return result;
  const h=new Headers(result.headers);h.set('x-zs-q29-ledger-mode',s.mode);h.set('x-zs-q29-source-revision',buildInfo.revision);
  return new Response(result.body,{status:result.status,headers:h});
 }catch{return new Response(JSON.stringify({ok:false,error:'unavailable'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});}
}
export async function stageLedgerScheduled(controller,env,handler){
 if(env?.ZS_APP_STAGE_CRON_ENABLED!=='true')return handler(controller,env);
 const s=await stageLedgerEnvironment(env);
 return handler(controller,s.env);
}
