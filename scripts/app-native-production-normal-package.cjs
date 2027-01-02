'use strict';
// GEN129: pure/offline package preparation. No Cloudflare/GAS/LINE client,
// no credentials, no remote writes. Exact target and origin pin are reused.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process'),{gzipSync}=require('node:zlib');
const {prepareNormalSources,prepareInitialReleaseSources,convertNormalAssets,base}=require('./app-native-production-normal.cjs');
const {validateProductionTarget}=require('./app-native-production-target.cjs');
const {prepareBuildAssets,buildAssetDeclarations}=require('./app-native-build-assets.cjs');
const {nrDeliveryEtags}=require('./my-smash-nr-delivery.cjs');
const {loadPdfAssets,assetConfig,PREFIX}=require('./native-receipt-pdf-assets.cjs');
const {receiptKey}=require('./app-native-production-receipt.cjs');
const fail=c=>{throw Error('PRODUCTION_NORMAL_PACKAGE_NO_GO_'+c)};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const moduleName='d1-staging/app-native/production-normal.bundle.mjs';
const initialReleaseModuleName='d1-staging/app-native/production-initial-release.candidate.mjs';
// Separate from the two modules accepted by existing live executors.
const entryReleaseModuleName='d1-staging/app-native/production-entry.offline-candidate.mjs';
// #1121 separate offline identity; no existing live upload contract accepts it.
const entry1121ModuleName='d1-staging/app-native/production-entry-1121.offline-candidate.mjs';
const miniappConnectionModuleName='d1-staging/app-native/production-miniapp-link.offline-candidate.mjs';
const closedFlag='ZS_APP_PRODUCTION_RELEASE_ENABLED';
const expectedRetained=Object.freeze(['PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256']);
const assetBinding='APP_NATIVE_PDF_ASSETS';
const pdfConfig=Object.freeze({...assetConfig,run_worker_first:true});
function publicBindingPlan(input,{lastAccessSchemaVerified=false}={}){
 const t=validateProductionTarget(input);
 const plain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false',APP_NATIVE_BFF_ORIGIN:t.origin,LINE_LOGIN_CHANNEL_ID:t.loginChannelId,ZS_APP_PRODUCTION_REVISION:t.revision,[closedFlag]:'false',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:t.fullLiffId,ZS_APP_STAGE_MEMBER_ENABLED:'true',ZS_APP_STAGE_DELETE_ENABLED:'true',ZS_APP_STAGE_GUEST_ENABLED:'true',ZS_APP_STAGE_RECEIPT_ENABLED:'true',APP_NATIVE_RECEIPT_GAS_URL:t.receiptUrl,APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED:'true',APP_NATIVE_RECEIPT_RECOVERY_V2:'true',APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED:'true',APP_NATIVE_RECEIPT_OPTIONAL_ENABLED:'true',APP_NATIVE_FINANCE_RECOVERY_ENABLED:'true',APP_NATIVE_LONG_SESSION_ENABLED:'true',APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',APP_NATIVE_LAST_ACCESS_ENABLED:lastAccessSchemaVerified===true?'true':'false',APP_NATIVE_NOTIFICATION_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENABLED:'true'};
 const bindings=[{name:'APP_NATIVE_BFF_DB',type:'d1',id:t.databaseId},{name:assetBinding,type:'assets'},...Object.entries(plain).map(([name,text])=>({name,type:'plain_text',text}))];
 return {bindings,expectedRetained,releaseAllowed:false,deploymentAllowed:false,missingActivationScope:['developer-enrollment',...(lastAccessSchemaVerified===true?[]:['last-access-schema']),'my-smash','messaging-cutover','notification-send','cron','tournament-entry']};
}
// GEN44 offline desired connection settings. Do not emit an executable
// publication plan or secret value; the deployed binding plan remains closed.
// The two bot identities must be independently observed before execution.
function initialReleaseConnectionPlan(input,{messagingBotId,linkedBotId}={}){
 const target=validateProductionTarget(input);
 if(!/^U[0-9a-f]{32}$/i.test(messagingBotId||'')||messagingBotId!==linkedBotId)fail('FRIENDSHIP_LINK');
 const plain={APP_NATIVE_MESSAGING_CHANNEL_ID:target.messagingChannelId,APP_NATIVE_MESSAGING_BOT_ID:messagingBotId,APP_NATIVE_LINE_FRIENDSHIP_BOT_ID:linkedBotId,APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true',APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:'true',ZS_APP_PRODUCTION_MESSAGING_ENABLED:'true',ZS_APP_PRODUCTION_MENU_ENABLED:'true',ZS_APP_PRODUCTION_CRON_ENABLED:'true',APP_NATIVE_NOTIFICATION_FOLLOW_SEND_ENABLED:'true',APP_NATIVE_NOTIFICATION_APPLICATION_SEND_ENABLED:'true',...Object.fromEntries(['MEMBER_PUBLIC_ENABLED','ENABLED','STORE_ENABLED','IMAGE_ENABLED','MANAGED_ENABLED','MUTATIONS_ENABLED','VALIDATION_ONLY'].map(k=>['APP_NATIVE_MY_SMASH_'+k,'true']))};
 return Object.freeze({desiredPlain:Object.freeze(plain),requiredSecretNames:Object.freeze(['APP_NATIVE_MESSAGING_SECRET']),releaseFlagRequired:'true',webhook:target.origin+'/d1-app/v1/line/webhook',callback:target.callback,fullEndpoint:target.fullEndpoint,cron:Object.freeze(['0 15 * * *','0-9 3 * * *']),requiredEvidence:Object.freeze(['version-7-pin','friendship-schema-exact','initial-registration-preserved','production-line-identity-and-independent-bot-link','closed-and-rollback-ready','separate-publication-approval']),deploymentAllowed:false,publicationAllowed:false});
}
// Offline binding delta only. No secret values, API body, transport or
// permission. All existing settings stay under the old exact binding verifier.
function offlineEntryReleaseConnectionPlan(input,{messagingBotId,linkedBotId}={}){
 const existing=initialReleaseConnectionPlan(input,{messagingBotId,linkedBotId});
 const entryFlags=Object.freeze({APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'false',APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED:'true'});
 return Object.freeze({entryFlags,cron:Object.freeze([...existing.cron,'*/5 * * * *']),requiredEvidence:Object.freeze(['fixed-source-and-active-version','exact-additive-entry-schema','V12-and-registration-preserved','V14-and-V15-exact-definitions-aliases-image-hashes','production-line-identity-and-independent-bot-link','separate-cron-and-publication-approval','old-version-and-menu-rollback-ready']),remoteAuthorized:false,deploymentAllowed:false,publicationAllowed:false,retryAllowed:false});
}
function bindingPlan(input,{seed,lineSecret,lastAccessSchemaVerified=false}={}){
 const publicPlan=publicBindingPlan(input,{lastAccessSchemaVerified});
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')||!/^\S{16,128}$/.test(lineSecret||'')||seed===lineSecret)fail('CONFIG');
 const derive=s=>crypto.createHmac('sha256',seed).update('zs-app-production-'+s+'-v1').digest('hex');
 // Never rotate the audit or encryption keys: exact initialization derivation.
 // This is a closed candidate; no Messaging, Cron, notification sends, entry,
 // setup/initialization secret bindings or public-release activation.
 const secrets={APP_NATIVE_LINE_CHANNEL_SECRET:lineSecret,APP_NATIVE_AUTH_KEY_HEX:derive('auth-encryption'),APP_NATIVE_AUDIT_HMAC_KEY:derive('audit'),APP_NATIVE_RECEIPT_GAS_KEY:receiptKey(seed)};
 const bindings=[...publicPlan.bindings,...Object.entries(secrets).map(([name,text])=>({name,type:'secret_text',text}))];
 if(bindings.length+expectedRetained.length>64||new Set(bindings.map(b=>b.name)).size!==bindings.length||bindings.some(b=>expectedRetained.includes(b.name)))fail('BINDINGS');
 return {...publicPlan,bindings};
}
// The known PDF library keeps the existing Workers Static Assets architecture.
// No session token or upload is created here. Public assets contain only
// pinned upstream library bytes. The final nonpublic transport must verify
// the complete manifest and public routes separately.
function pdfPlan(assets){
 if(!assets||Object.keys(assets).length<100||Object.keys(assets).length>1000)fail('PDF_ASSETS');
 const manifest={};
 for(const [name,v] of Object.entries(assets)){
  if(!name.startsWith(PREFIX)||!(/^(build\/pdf(?:\.worker|\.renderer)?\.mjs|LICENSE|web\/(?:cmaps|standard_fonts|wasm|iccs)\/[A-Za-z0-9_.-]+)$/.test(name.slice(PREFIX.length))))fail('PDF_PATH');
  const bytes=typeof v==='string'?Buffer.from(v):Buffer.from(v.base64,'base64');
  const type=typeof v==='string'?(/LICENSE/.test(name)?'text/plain':'text/javascript'):v.type;
  if(!bytes.length||bytes.length>20*1024*1024)fail('PDF_SIZE');
  const digest=hash(bytes.toString('base64')+path.extname(name).slice(1)).slice(0,32);
  manifest['/d1-app/'+name]={hash:digest,size:bytes.length,type};
 }
 return {manifest,config:pdfConfig,count:Object.keys(manifest).length,digest:hash(JSON.stringify(Object.entries(manifest).sort())),uploadAllowed:false};
}
function materializeBundle(options){return buildBundle(options,false);}
 // Build the exact initial-release candidate with the existing pinned toolchain.
 // Deliberately incompatible with the existing closed upload contract.
 function materializeInitialReleaseBundle(options){return buildBundle(options,true);}
 // This builder is called only by offline regression. The different main
 // module name is rejected by the current production upload contracts.
 function materializeOfflineEntryReleaseBundle(options){return buildBundle(options,true,true);}
 function materializeOffline1121Bundle(options,activationAt){
 require('./app-native-production-1121.cjs').proposedBindings(activationAt);
 return Object.freeze({...buildBundle(options,true,true,activationAt),activationAt});
}
// Build with the standard toolchain, but never hand this identity to an uploader.
function materializeOfflineMiniappConnectionBundle(options,activationAt){
 require('./app-native-production-1121.cjs').proposedBindings(activationAt);
 return buildBundle(options,true,true,activationAt,true);
}
// Only an explicit, independently checked publication transition selects this build.
function materializeMiniappRetainBundle(options,activationAt,miniappLinkTransition){
 const v4=require('./app-native-production-menu-v4-release-policy.cjs').isV4Mode(miniappLinkTransition);
 if(!v4&&!['enable','retain'].includes(miniappLinkTransition))fail('MINIAPP_LINK_TRANSITION');
 require('./app-native-production-1121.cjs').proposedBindings(activationAt);
 const a48=require('./app-native-production-menu-v4-release-policy.cjs').isA48Mode(miniappLinkTransition);
 const pack=buildBundle(options,true,true,activationAt,true,true,a48?(miniappLinkTransition==='retain-a48'?'a48-active':'a48-v4'):v4?miniappLinkTransition==='retain-v4':null,v4);
 return Object.freeze({...pack,activationAt,miniappLinkTransition});
}
// T01 offline only: not accepted by normal live upload contract.
function materializeProductionT01Bundle(options,activationAt){
 require('./app-native-production-1121.cjs').proposedBindings(activationAt);
 return Object.freeze({...buildBundle(options,true,true,activationAt,true,true,'a48-active',true,'offline'),activationAt,miniappLinkTransition:'retain-a48',publicationAllowed:false});
}
// Explicit OFFLINE V4 candidate only. No ordinary production execution caller.
function materializeProductionV4CandidateBundle(options,activationAt,active){
 if(typeof active!=='boolean')fail('V4_CANDIDATE_SCOPE');
 require('./app-native-production-1121.cjs').proposedBindings(activationAt);
 const pack=buildBundle(options,true,true,activationAt,true,true,active);
 return Object.freeze({...pack,activationAt,v4Active:active,publicationAllowed:false});
}
// Offline-only A48 candidate; separate module identity is not uploadable.
function materializeProductionA48CandidateBundle(options,activationAt,active){
 if(typeof active!=='boolean')fail('A48_CANDIDATE_SCOPE');
 require('./app-native-production-1121.cjs').proposedBindings(activationAt);
 const pack=buildBundle(options,true,true,activationAt,true,true,active?'a48-active':'a48-v4');
 return Object.freeze({...pack,activationAt,a48Active:active,publicationAllowed:false});
}
function renderWorkerEntry({initialRelease,miniappConnection=false,ledgerBridge=false,menuAssets,childOverrides,assets,initialOverrides,tags,t,builtAt,pdf}){
 // In nonpublic form even a direct request is closed before DB/LINE access.
 // No release flag is ever supplied by the current workflow.
 const imports=initialRelease?"handleProductionBusiness,handleProductionScheduledCandidate,initialReleaseReady":"handleProductionBusiness";
 const original="import {"+imports+"} from './d1-staging/app-native/production-normal.generated.mjs';\n"+
  (initialRelease?"import {runProductionPracticeRewardTick} from './d1-staging/app-native/production-practice-reward-schedule.mjs';\n":'')+
  (miniappConnection?"import {publicMenuEnabled,PUBLIC_MENU_CHANNEL} from './d1-staging/app-native/miniapp-public-surface.generated.mjs';\n"+
    "import {PRODUCTION_NORMAL_RUNTIME} from './d1-staging/app-native/runtime-identity.mjs';\n"+
    "import * as menu from './d1-staging/app-native/miniapp-menu.mjs';\n"+
    'const menuAssets='+JSON.stringify(menuAssets)+';\n'+
    'const miniappChildOverrides='+JSON.stringify(childOverrides)+';\n':'')+
  buildAssetDeclarations(assets,initialOverrides,tags,{revision:t.revision,builtAt})+
  "const closed=()=>new Response(JSON.stringify({ok:false,error:'production_not_approved'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});\n"+
  'const pdfPaths=new Set('+JSON.stringify(Object.keys(pdf.manifest).sort())+');\n'+
  'const target='+JSON.stringify({origin:t.origin,revision:t.revision,login:t.loginChannelId})+';\n'+
  "export default {async fetch(req,env,ctx){if(env?.ZS_APP_PRODUCTION_RELEASE_ENABLED!=='true')return closed();const u=new URL(req.url);if(u.origin!==target.origin||env.APP_NATIVE_BFF_ORIGIN!==target.origin||env.ZS_APP_PRODUCTION_REVISION!==target.revision||env.LINE_LOGIN_CHANNEL_ID!==target.login||env.APP_NATIVE_SETUP_ENABLED!=='false')return closed();"+(initialRelease?"if(!initialReleaseReady(env))return closed();":"")+"if(pdfPaths.has(u.pathname)){if(!['GET','HEAD'].includes(req.method)||u.search||!env.APP_NATIVE_PDF_ASSETS?.fetch)return closed();return env.APP_NATIVE_PDF_ASSETS.fetch(req);}"+(miniappConnection?"const miniappActive=publicMenuEnabled(env,u.origin,{production:PRODUCTION_NORMAL_RUNTIME,releaseReady:true});if(miniappActive)return handleProductionBusiness(req,env,{legacyAssets:{...legacyAssets,...miniappChildOverrides},miniMenu:{...menu,MENU_CHANNEL:PUBLIC_MENU_CHANNEL,publicReleaseReady:true,assets:menuAssets},nrInitialAssetOverrides,nrImageEtags,buildInfo,waitUntil:ctx.waitUntil.bind(ctx)});":"")+"return handleProductionBusiness(req,env,{legacyAssets,nrInitialAssetOverrides,nrImageEtags,buildInfo,waitUntil:ctx.waitUntil.bind(ctx)});},scheduled:"+(initialRelease?"async(controller,env,options={})=>{if(!initialReleaseReady(env))throw Error('PRODUCTION_NOT_APPROVED');if(options.entryMenuIdleProbe===true)return handleProductionScheduledCandidate(controller,env,options);try{await runProductionPracticeRewardTick(controller,env);}catch{console.warn('ZS_APP_PRODUCTION_PRACTICE_REWARD_UNKNOWN');}return handleProductionScheduledCandidate(controller,env);}":"()=>{throw Error('PRODUCTION_NOT_APPROVED')}")+"};\n";
 if(!ledgerBridge)return original;
 if(!initialRelease||!miniappConnection)fail('LEDGER_BRIDGE_SCOPE');
 const old='export default {async fetch';
 if(original.split(old).length!==2)fail('LEDGER_BRIDGE_SOURCE_DRIFT');
 // Preserve the existing complete production fetch/Cron and readiness gates.
 // The outer bridge repeats the production identity gate before its DB lookup.
 return "import {productionLedgerFetch,productionLedgerScheduled} from './d1-staging/app-native/production-ledger-rollout.mjs';\n"+
 original.replace(old,'const originalEntry={async fetch')+
 "export default {async fetch(req,env,ctx){if(!initialReleaseReady(env)||new URL(req.url).origin!==target.origin||env.ZS_APP_PRODUCTION_REVISION!==target.revision)return closed();if(pdfPaths.has(new URL(req.url).pathname))return originalEntry.fetch(req,env,ctx);return productionLedgerFetch(req,env,(r,e)=>originalEntry.fetch(r,e,ctx),target.revision,legacyAssets,publicMenuEnabled(env,target.origin,{production:PRODUCTION_NORMAL_RUNTIME,releaseReady:true})?menuAssets:undefined);},async scheduled(controller,env){if(!initialReleaseReady(env))throw Error('PRODUCTION_NOT_APPROVED');return productionLedgerScheduled(controller,env,(c,e)=>originalEntry.scheduled(c,e),target.revision,(c,e,o)=>originalEntry.scheduled(c,e,o));}};\n";
}
function buildBundle({input,root,dir,runtimeDir,builtAt,pdfDist},initialRelease,entryRelease=false,activationAt=null,miniappConnection=false,miniappRetain=false,v4Candidate=null,v4Ordinary=false,t01Transfer=false){
 if(t01Transfer!==false&&(!initialRelease||!entryRelease||!miniappConnection||!miniappRetain||v4Candidate!=='a48-active'||!v4Ordinary||t01Transfer!=='offline'))fail('T01_TRANSFER_SCOPE');
 if(!path.isAbsolute(root)||!path.isAbsolute(dir)||!path.isAbsolute(runtimeDir)||!Number.isFinite(Date.parse(builtAt))||new Date(builtAt).toISOString()!==builtAt)fail('BUILD_CONFIG');
 const read=p=>fs.readFileSync(path.join(root,p),'utf8'),g=typeof v4Candidate==='string'?require('./app-native-production-menu-a48-sync-candidate.cjs').prepareProductionA48Sources(input,read,activationAt,v4Candidate==='a48-active'):v4Candidate!==null?require('./app-native-production-menu-v4-sync-candidate.cjs').prepareProductionV4Sources(input,read,activationAt,v4Candidate):miniappConnection?require('./app-native-miniapp-public-auth-offline.cjs').preparePublicSources(input,read,activationAt):activationAt!==null?require('./app-native-production-1121.cjs').prepareOffline1121Sources(input,read,activationAt):(entryRelease?require('./app-native-production-entry-menu.cjs').prepareOfflineEntryMenuSources:initialRelease?prepareInitialReleaseSources:prepareNormalSources)(input,read),t=g.target;
 const sourceRoot=path.join(dir,'src'),out=path.join(dir,'out');
 fs.mkdirSync(sourceRoot,{recursive:false});fs.cpSync(path.join(root,'d1-staging'),path.join(sourceRoot,'d1-staging'),{recursive:true});
 const gen={'production-normal.generated.mjs':g.worker,'production-auth.generated.mjs':g.auth,'production-rich-menu-tabs.generated.mjs':g.tabs,'production-rich-menu.generated.mjs':g.menus,'production-line-messaging.generated.mjs':g.messaging,'line-messaging.mjs':g.messagingAlias,'runtime-identity.mjs':g.runtimeIdentity};
 if(g.a48EpochSource)gen['tournament-entry-menu-sync.mjs']=g.a48EpochSource;
 if(entryRelease)Object.assign(gen,{'line-friendship.mjs':g.friendship,'tournament-entry-navigation.mjs':g.navigation,'tournament-entry-native.mjs':g.entryNative});
 if(miniappConnection)gen['miniapp-public-surface.generated.mjs']=read('scripts/app-native-miniapp-public-surface.mjs');
 for(const [p,s] of Object.entries(gen))fs.writeFileSync(path.join(sourceRoot,base,p),s);
 const nr=prepareBuildAssets(root),assets=convertNormalAssets(g,nr.assets),tags=nrDeliveryEtags(assets);
 const miniapp=miniappConnection?require('./app-native-miniapp-public-assets-offline.cjs'):null;
 const menuAssets=miniapp?.candidateMenuAssets(root);
 const projected=miniapp?.candidateChildAssets(assets);
 const childOverrides=projected&&Object.fromEntries(Object.entries(projected).filter(([name,v])=>assets[name]!==v));
 const pdf=pdfPlan(loadPdfAssets(pdfDist));
 const entry=path.join(sourceRoot,'entry.mjs');
 const generated=renderWorkerEntry({initialRelease,miniappConnection,ledgerBridge:v4Candidate!==null,menuAssets,childOverrides,assets,initialOverrides:nr.initialOverrides,tags,t,builtAt,pdf});
 fs.writeFileSync(entry,t01Transfer==='offline'?require('./production-t01-render-transfer.cjs').wrapProductionTransfer(generated,'active'):generated);
 const conf=path.join(dir,'wrangler.json');
 fs.writeFileSync(conf,JSON.stringify({name:t.workerName,main:entry,compatibility_date:'2026-11-24',workers_dev:false}));
 const cli=path.join(runtimeDir,'node_modules','.bin','wrangler');fs.accessSync(cli,fs.constants.X_OK);
 const run=spawnSync(cli,['deploy','--dry-run','--config',conf,'--outdir',out],{cwd:sourceRoot,env:{PATH:process.env.PATH||'',HOME:dir,CI:'true',WRANGLER_SEND_METRICS:'false'},encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});
 if(run.error||run.status!==0){console.error(String(run.stderr||'').slice(-2000));fail('OFFLINE_BUILD')}
 const files=fs.readdirSync(out).filter(x=>/\.(?:js|mjs)$/.test(x));
 if(files.length!==1)fail('BUNDLE_MODULE_COUNT');
 const source=fs.readFileSync(path.join(out,files[0]),'utf8');
 const bytes=Buffer.byteLength(source);
 if(!bytes||bytes>64*1024*1024)fail('BUNDLE_SIZE');
 if(!source.includes(closedFlag)||!source.includes('production_not_approved')||!source.includes('PRODUCTION_NOT_APPROVED'))fail('BUNDLE_FENCE');
 const main=t01Transfer==='offline'?'d1-staging/app-native/production-t01.offline-candidate.mjs':typeof v4Candidate==='string'&&!v4Ordinary?'d1-staging/app-native/production-menu-a48.offline-candidate.mjs':v4Candidate!==null&&!v4Ordinary?'d1-staging/app-native/production-menu-v4.offline-candidate.mjs':miniappConnection&&!miniappRetain?miniappConnectionModuleName:activationAt!==null?entry1121ModuleName:entryRelease?entryReleaseModuleName:initialRelease?initialReleaseModuleName:moduleName;
 return {main,modules:{[main]:source},digest:hash(source),bytes,gzipBytes:gzipSync(source).length,pdf,assets:Object.keys(assets).length,nrOptimized:nr.optimized,releaseAllowed:false,deploymentAllowed:false};
}
module.exports={materializeProductionT01Bundle,publicBindingPlan,initialReleaseConnectionPlan,offlineEntryReleaseConnectionPlan,bindingPlan,materializeBundle,materializeInitialReleaseBundle,materializeOfflineEntryReleaseBundle,materializeOffline1121Bundle,materializeOfflineMiniappConnectionBundle,materializeMiniappRetainBundle,materializeProductionV4CandidateBundle,materializeProductionA48CandidateBundle,renderWorkerEntry,miniappConnectionModuleName,entry1121ModuleName,pdfPlan,expectedRetained,closedFlag,moduleName,initialReleaseModuleName,entryReleaseModuleName,assetBinding,pdfConfig};
