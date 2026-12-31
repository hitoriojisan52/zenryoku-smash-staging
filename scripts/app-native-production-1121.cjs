'use strict';
// #1121: offline source candidate only. No runtime entry, remote transport,
// permit, deployment, or mutation is supplied by this module.
const {prepareOfflineEntryMenuSources}=require('./app-native-production-entry-menu.cjs');
const {base}=require('./app-native-production-normal.cjs');
const {entryRewardActivationAt}=require('../d1-staging/app-native/tournament-entry-release-policy.cjs');
const fail=code=>{throw Error('PRODUCTION_1121_OFFLINE_NO_GO_'+code)};
const replace=(s,a,b)=>{if(typeof s!=='string'||s.split(a).length!==2)fail('SOURCE_DRIFT');return s.replace(a,b)};
const benefitNames=Object.freeze(['APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM','APP_NATIVE_MY_SMASH_SAMPLES_ENABLED']);
function proposedBindings(activationAt){
 if(!entryRewardActivationAt(activationAt)||!activationAt.endsWith('T15:00:00.000Z'))fail('ACTIVATION_BOUNDARY');
 return Object.freeze(Object.fromEntries(benefitNames.map((k,i)=>[k,i===2?activationAt:'true'])));
}
// A delta, not a replacement for the existing exact predecessor verifier.
// That verifier must independently establish all prior bindings, version,
// schema and asset pins before any future use of this proposal.
function proposeV16BindingDelta(verifiedPrior,priorRevision,nextRevision,activationAt){
 const valid=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
 const flags=proposedBindings(activationAt);
 if(!valid(priorRevision)||!valid(nextRevision)||priorRevision===nextRevision||
   !Array.isArray(verifiedPrior)||verifiedPrior.length+benefitNames.length>64||
   verifiedPrior.some(b=>!b||typeof b.name!=='string'||!b.name||Object.hasOwn(flags,b.name))||
   new Set(verifiedPrior.map(b=>b.name)).size!==verifiedPrior.length)fail('BINDING_SCOPE');
 const rev=verifiedPrior.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION');
 if(rev?.type!=='plain_text'||rev.text!==priorRevision)fail('BINDING_REVISION');
 const additions=Object.entries(flags).map(([name,text])=>Object.freeze({name,type:'plain_text',text}));
 return Object.freeze({changes:Object.freeze([Object.freeze({name:rev.name,type:'plain_text',text:nextRevision}),...additions]),priorRevision,nextRevision,activationAt,remoteAuthorized:false,deploymentAllowed:false});
}
function prepareOffline1121Sources(input,read,activationAt){
 const flags=proposedBindings(activationAt),g=prepareOfflineEntryMenuSources(input,read);
 const group='const production1121BenefitsReady=env=>Object.entries('+JSON.stringify(flags)+').every(([k,v])=>env?.[k]===v)&&'+JSON.stringify(['APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_STORE_ENABLED','APP_NATIVE_MY_SMASH_MANAGED_ENABLED','APP_NATIVE_MY_SMASH_IMAGE_ENABLED','APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED','ZS_APP_PRODUCTION_CRON_ENABLED'])+".every(k=>env?.[k]==='true');\n";
 let runtimeIdentity=replace(g.runtimeIdentity,'export function productionEntryCoreReady(env){',group+'export function productionEntryCoreReady(env){');
 runtimeIdentity=replace(runtimeIdentity,"export function productionEntryCoreReady(env){\n return runtimeProductionLineIdentityMatches(env)&&env.ZS_APP_STAGE_MEMBER_ENABLED", "export function productionEntryCoreReady(env){\n return production1121BenefitsReady(env)&&runtimeProductionLineIdentityMatches(env)&&env.ZS_APP_STAGE_MEMBER_ENABLED");
 // Only the exact two new entry boolean keys may pass the prior allowlist.
 runtimeIdentity=replace(runtimeIdentity,"||k==='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED'||productionEntryMenuPair(env)", "||k==='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED'||production1121BenefitsReady(env)&&"+JSON.stringify(benefitNames.slice(0,2))+".includes(k)||productionEntryMenuPair(env)");
 const oldRoutes="['list','profiles','profile','rank','tournament','application','lookup','export','document-read','document-save','association-list','association-detail']";
 const approvedRoutes="['list','profiles','profile','rank','notice','tournament','duty','application','lookup','export','history','document-read','document-save','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','upload-cancel','association-list','association-detail']";
 let worker=replace(g.worker,oldRoutes,approvedRoutes);
 worker=replace(worker,'export const initialReleaseReady=env=>{','export const initialReleaseReady=env=>{\n if(!productionEntryMenuReady(env))return false;');
 // Only the existing daily cron may keep the approved reward group. Other
 // non-menu scheduled events retain their old fenced environment.
 worker=replace(worker,"if(!stageMenu)env={...entryReleaseEnvironment(env),APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'false',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'};", "if(!stageMenu&&controller.cron!==BUSINESS_STAGE_CRON)env={...entryReleaseEnvironment(env),APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'false',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'false'};");
 let auth=replace(g.auth,oldRoutes,approvedRoutes);
 auth=replace(auth,"['profile','tournament','application','rank','document'].includes(body.kind)","['profile','tournament','application','rank','document','notice','duty'].includes(body.kind)");
 auth=replace(auth,'entryTitlesEnabled:false','entryTitlesEnabled:entryEnabled(env,c)');
 auth=replace(auth,'const entryDutyIntegrated=()=>false;','const entryDutyIntegrated=(env,c)=>entryEnabled(env,c)&&tournamentEnabled(env,c);');
 auth=replace(auth,"if(new URLSearchParams(url.search).get('view')==='history')return redirect(selection.path);\n   if(selection.management&&m.is_admin!==1)deny(403,'forbidden');","if(selection.management&&m.is_admin!==1)deny(403,'forbidden');");
 // Restore the actual accepted shared implementations, not a second copy.
 const navigation=read(base+'tournament-entry-navigation.mjs'),entryNative=read(base+'tournament-entry-native.mjs');
 if(!worker.includes("fetch:()=>reply(503")||!worker.includes("scheduled:()=>{throw Error('PRODUCTION_NOT_APPROVED')"))fail('CLOSED_DEFAULT');
 return Object.freeze({...g,worker,auth,runtimeIdentity,navigation,entryNative,releaseAllowed:false,deploymentAllowed:false});
}
// Only counts; no display names, asset bytes, member or card identifiers.
const legacySlots=Array.from({length:24},(_,i)=>"'S"+String(i+1).padStart(2,'0')+"'");
// Bound the raw history scan as well as the returned current slots. A full
// limit is incomplete, never interpreted as a valid truncated catalog.
const sampleCatalogQuery=Object.freeze({sql:"WITH bounded AS MATERIALIZED (SELECT slot_id,version,selectable FROM app_smash_sample_catalog ORDER BY rowid LIMIT 1001), ranked AS (SELECT slot_id,selectable,ROW_NUMBER() OVER(PARTITION BY slot_id ORDER BY version DESC) AS rn FROM bounded) SELECT (SELECT COUNT(*) FROM bounded) AS scanned, COUNT(*) AS slots, COALESCE(SUM(CASE WHEN slot_id IN ("+legacySlots.join(',')+") THEN 1 ELSE 0 END),0) AS staticSlots, COALESCE(SUM(selectable),0) AS selectable FROM ranked WHERE rn=1",params:Object.freeze([])});
function verifySampleCatalog(body){
 const r=body?.result?.[1],x=r?.results?.[0];
 if(body?.success!==true||!(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)||body.result?.length!==2||r?.success!==true||
  !Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta.rows_read>2048||r.meta.rows_written!==0||
  !Array.isArray(r.results)||r.results.length!==1||!x||Object.keys(x).sort().join(',')!=='scanned,selectable,slots,staticSlots'||
  !Number.isSafeInteger(x.scanned)||x.scanned>=1001||x.scanned<x.slots||!Number.isSafeInteger(x.slots)||x.slots<24||x.slots>100||x.staticSlots!==24||!Number.isSafeInteger(x.selectable)||x.selectable<1||x.selectable>x.slots)fail('SAMPLE_CATALOG');
 return Object.freeze({...x,rowsRead:r.meta.rows_read,rowsWritten:0});
}
module.exports={prepareOffline1121Sources,proposedBindings,proposeV16BindingDelta,sampleCatalogQuery,verifySampleCatalog};

