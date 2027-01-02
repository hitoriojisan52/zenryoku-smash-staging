// Verification-only bridge. Production builds never import this module.
// Exact, atomic installation of the certified overlay is the sole activation
// signal. No exposed toggle, user parameter, configuration mutation, or write.
import {ledgerEpoch,ledgerGuard,ledgerIntegrityDefinitions} from './ledger-integrity.mjs';
import {ENTRY_MENU_CRON,ENTRY_MENU_IDLE_PROOF,entryMenuIdleSql} from './tournament-entry-menu-sync.mjs';
import {entryMenuVisibilitySql} from './tournament-entry-notice.mjs';
import {dailyPracticeRewardWindow} from './my-smash-rewards.mjs';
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
// Six fixed, build-owned public menu files only. No personalized page,
// query/fragment, session, challenge, launch, image or business endpoint.
const publicMenuAssets=new Map([
 ['/d1-app/miniapp-menu','miniapp-menu.html'],
 ['/d1-app/miniapp-menu/menu.css','miniapp-menu.css'],
 ['/d1-app/miniapp-menu/menu.js','miniapp-menu.js'],
 ['/d1-app/miniapp-menu/logo.webp','miniapp-menu-logo.webp'],
 ['/d1-app/miniapp-menu/reward-profile.svg','miniapp-reward-profile.svg'],
 ['/d1-app/miniapp-menu/reward-gacha.svg','miniapp-reward-gacha.svg']
]);
export function isLedgerIndependentPublicMenu(req,assets){
 if(req.method!=='GET'||!assets||typeof assets!=='object')return false;
 const u=new URL(req.url),key=publicMenuAssets.get(u.pathname);
 return !!key&&u.href===u.origin+u.pathname&&Object.hasOwn(assets,key)&&typeof assets[key]==='string'&&assets[key].length>0;
}
// Keep the existing origin/marker/ready gates inside the ordinary handler.
// The handler is not handed the D1 statement object or a transactional API:
// even a future accidental asset-route fallthrough cannot read business rows
// or execute any business write. There is no replay or fallback after a read.
const readySql="SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2";
export function ledgerIndependentAssetEnvironment(env,scope,{publicMenu=false}={}){
 const db=env.APP_NATIVE_BFF_DB;
 const markerSql=scope==='stage'?'SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1':scope==='production'?'SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1':null;
 const marker=scope==='stage'?'ZS_APP_NATIVE_BUSINESS_STAGE_20261124':scope==='production'?'ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1':null;
 if(!markerSql||!marker)fail();
 const limited=Object.freeze({prepare(sql){
  if(sql===markerSql)return Object.freeze({bind(value,...rest){if(value!==marker||rest.length)fail();return Object.freeze({first(...args){if(args.length)fail();return db.prepare(markerSql).bind(marker).first();}});}});
  if(sql===readySql)return Object.freeze({first(...args){if(args.length)fail();return db.prepare(readySql).first();}});
  fail();
 },...(publicMenu?{batch(){fail();}}:{})});
 return {...env,APP_NATIVE_BFF_DB:limited};
}
// One complete catalog check at minute 00 of every hour (JST and UTC).
// Keep the old full bridge for unrelated, malformed, midnight or uncertain
// events. A failed scheduled event has no detection-time guarantee.
export function ledgerIdleProbeTick(controller,now=Date.now()){
 if(controller?.cron!==ENTRY_MENU_CRON)return false;
 const tick=controller.scheduledTime;
 return Number.isSafeInteger(now)&&now>=0&&Number.isFinite(new Date(now).getTime())&&Number.isSafeInteger(tick)&&tick>=0&&Number.isFinite(new Date(tick).getTime())&&now>=tick&&now-tick<300000&&tick%300000===0&&tick%3600000!==0&&dailyPracticeRewardWindow(tick)===null;
}
// The read-only probe can issue precisely these four SELECTs in order.
// It cannot get a raw D1 statement, a write method or a business-row read.
// Unknown or malformed evidence returns to the full bridge; no write or
// external operation has occurred to replay. The ordinary path rechecks.
export async function tryLedgerIdleProbe(controller,env,scope,probe){
 if(typeof probe!=='function'||!ledgerIdleProbeTick(controller))return null;
 const db=env.APP_NATIVE_BFF_DB,markerSql=scope==='stage'?'SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1':scope==='production'?'SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1':null,
 marker=scope==='stage'?'ZS_APP_NATIVE_BUSINESS_STAGE_20261124':scope==='production'?'ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1':null;
 if(!markerSql||!marker)fail();
 const order=[markerSql,readySql,entryMenuVisibilitySql,entryMenuIdleSql],bound=new WeakMap();
 let step=0;
 const advance=sql=>{if(order[step]!==sql)fail();step++;};
 const exactDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00.000Z'))&&new Date(s+'T00:00:00.000Z').toISOString().slice(0,10)===s;
 const readonly=Object.freeze({
  prepare(sql){
   if(sql===markerSql)return Object.freeze({bind(value,...rest){if(value!==marker||rest.length)fail();return Object.freeze({async first(...args){if(args.length)fail();advance(sql);const row=await db.prepare(sql).bind(marker).first();if(row?.marker!==marker)fail();return row;}});}});
   if(sql===readySql)return Object.freeze({async first(...args){if(args.length)fail();advance(sql);const row=await db.prepare(sql).first();if(row?.generation!==2)fail();return row;}});
   if(sql!==entryMenuVisibilitySql&&sql!==entryMenuIdleSql)fail();
   return Object.freeze({bind(...values){
    if(sql===entryMenuVisibilitySql?(values.length!==4||!exactDate(values[0])||!values.every(v=>v===values[0])):values.length!==0)fail();
    const statement=Object.freeze({});bound.set(statement,{sql,values});return statement;
   }});
  },
  async batch(statements){
   if(!Array.isArray(statements)||statements.length!==1||!bound.has(statements[0]))fail();
   const statement=statements[0],{sql,values}=bound.get(statement);bound.delete(statement);advance(sql);
   const rows=await db.batch([db.prepare(sql).bind(...values)]);
   if(sql===entryMenuVisibilitySql&&(!Array.isArray(rows)||rows.length!==1||rows[0]?.success!==true||!Array.isArray(rows[0].results)||rows[0].results.length!==1||![0,1].includes(rows[0].results[0]?.visible)))fail();
   return rows;
  }
 });
 try{
  const result=await probe(controller,{...env,APP_NATIVE_BFF_DB:readonly},{entryMenuIdleProbe:true,fetchImpl:()=>{throw Error('Q29_IDLE_PROBE_EXTERNAL_DENIED');}});
  return result===ENTRY_MENU_IDLE_PROOF&&step===order.length&&ledgerIdleProbeTick(controller)?result:null;
 }catch{return null;}
}
// #745: PO accepted the narrowly scoped auth/session residual risk on
// 2027-01-02. This reads only the current certified state; it does NOT prove
// the ledger trigger/index definitions. All other routes, actual ledger
// operations and the existing hourly/F4 scheduled checks retain full proof.
// No cross-request cache. Legacy, dirty, absent or malformed state falls back
// before dispatch; the handler runs once only.
export const ledgerAuthSessionCertificateSql="SELECT singleton,revision,certified_revision,write_open FROM app_native_ledger_integrity WHERE singleton=1";
export async function tryLedgerAuthSessionEnvironment(req,env){
 const u=new URL(req.url),origin=req.headers.get('origin'),site=req.headers.get('sec-fetch-site');
 if(req.method!=='GET'||u.href!==env.APP_NATIVE_BFF_ORIGIN+'/d1-app/v1/auth/session'||req.headers.get('x-zs-request')!=='1'||(origin&&origin!==u.origin)||(site&&site!=='same-origin'))return null;
 const db=env.APP_NATIVE_BFF_DB;
 try{
  const r=await db.prepare(ledgerAuthSessionCertificateSql).all(),a=r?.results,x=a?.[0];
  if(r?.success!==true||!Array.isArray(a)||a.length!==1||!x||Object.keys(x).sort().join()!=='certified_revision,revision,singleton,write_open'||x.singleton!==1||!Number.isSafeInteger(x.revision)||x.revision<0||x.certified_revision!==x.revision||x.write_open!==0)return null;
 }catch{return null;}
 return {...env,APP_NATIVE_LEDGER_INTEGRITY_V1:'true',APP_NATIVE_BFF_DB:{ledgerIntegrityV1:true,prepare:sql=>db.prepare(sql),batch:statements=>db.batch(statements)}};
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
export async function stageLedgerFetch(req,env,handler,buildInfo,assets,menuAssets){
 const u=new URL(req.url);
 // Do not probe a D1 for other hosts or invalid requests.
 if(u.origin!==Q29_STAGE_ORIGIN||env?.APP_NATIVE_BFF_ORIGIN!==Q29_STAGE_ORIGIN)return new Response(null,{status:503});
 try{
  assertStageLedgerScope(env);
  // Older developer configurations must retain their original catalog checks.
  const dev=env.APP_NATIVE_DEVELOPER_ENABLED==='true',pin=env.APP_NATIVE_DEVELOPER_PIN_ENABLED==='true',master=env.APP_NATIVE_DEVELOPER_MASTER_ENABLED==='true';
  if(!(dev&&!pin)&&!(pin&&!master)){
   if(isLedgerIndependentAsset(req,assets))return await handler(req,ledgerIndependentAssetEnvironment(env,'stage'));
   if(env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_LIFF_ENABLED==='true'&&typeof env.APP_NATIVE_LIFF_ID==='string'&&env.APP_NATIVE_LIFF_ID.startsWith(env.LINE_LOGIN_CHANNEL_ID+'-')&&isLedgerIndependentPublicMenu(req,menuAssets))return await handler(req,ledgerIndependentAssetEnvironment(env,'stage',{publicMenu:true}));
   const auth=await tryLedgerAuthSessionEnvironment(req,env);
   if(auth)return await handler(req,auth);
  }
  const s=await stageLedgerEnvironment(env),health=req.method==='GET'&&u.pathname==='/d1-app/v1/health'&&!u.search;
  if(health&&s.mode==='certified')await ledgerEpoch(s.env.APP_NATIVE_BFF_DB);
  const result=await handler(req,s.env);
  if(!health||result.status!==200||!(/^[a-f0-9]{40}$/.test(buildInfo?.revision||'')))return result;
  const h=new Headers(result.headers);h.set('x-zs-q29-ledger-mode',s.mode);h.set('x-zs-q29-source-revision',buildInfo.revision);
  return new Response(result.body,{status:result.status,headers:h});
 }catch{return new Response(JSON.stringify({ok:false,error:'unavailable'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});}
}
export async function stageLedgerScheduled(controller,env,handler,probe){
 if(env?.ZS_APP_STAGE_CRON_ENABLED!=='true')return handler(controller,env);
 assertStageLedgerScope(env);
 const idle=await tryLedgerIdleProbe(controller,env,'stage',probe);
 if(idle)return idle;
 const s=await stageLedgerEnvironment(env);
 return handler(controller,s.env);
}
