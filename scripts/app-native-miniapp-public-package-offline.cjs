'use strict';
// Local assembly only. The existing deployer never consumes this module map.
const fs=require('node:fs'),path=require('node:path');
const {preparePublicSources}=require('./app-native-miniapp-public-auth-offline.cjs');
const {candidateMenuAssets,candidateChildAssets}=require('./app-native-miniapp-public-assets-offline.cjs');
const {convertNormalAssets}=require('./app-native-production-normal.cjs');
const {prepareBuildAssets}=require('./app-native-build-assets.cjs');
const {nrDeliveryEtags}=require('./my-smash-nr-delivery.cjs');
function assembleFromPreparedAssets({root,input,activationAt,builtAt},{assets,initialOverrides}){
 if(!path.isAbsolute(root)||!Number.isFinite(Date.parse(builtAt)))throw Error('MINIAPP_PUBLIC_BUILD_INPUT');
 const read=p=>fs.readFileSync(path.join(root,p),'utf8'), g=preparePublicSources(input,read,activationAt);
 const ordinary=convertNormalAssets(g,assets), children=candidateChildAssets(ordinary), menu=candidateMenuAssets(root);
 const tags=nrDeliveryEtags(ordinary), info={revision:g.target.revision,builtAt};
 const modules={
  'production-auth.generated.mjs':g.auth,'production-normal.generated.mjs':g.worker,
  'production-rich-menu.generated.mjs':g.menus,'production-rich-menu-tabs.generated.mjs':g.tabs,
  'production-line-messaging.generated.mjs':g.messaging,'line-messaging.mjs':g.messagingAlias,
  'runtime-identity.mjs':g.runtimeIdentity,'line-friendship.mjs':g.friendship,
  'tournament-entry-navigation.mjs':g.navigation,'tournament-entry-native.mjs':g.entryNative,
  'miniapp-public-surface.generated.mjs':fs.readFileSync(path.join(__dirname,'app-native-miniapp-public-surface.mjs'),'utf8')
 };
 modules['miniapp-link-only.offline-fixture.mjs']=[
  "import {initialReleaseReady,handleProductionBusiness} from './production-normal.generated.mjs';",
  "import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';",
  "import {PUBLIC_MENU_CHANNEL,publicMenuEnabled} from './miniapp-public-surface.generated.mjs';",
  "import * as menu from './miniapp-menu.mjs';",
  'const standard='+JSON.stringify(ordinary)+';',
  'const changed='+JSON.stringify(Object.fromEntries(Object.entries(children).filter(([k,v])=>ordinary[k]!==v)))+';',
  'const menuAssets='+JSON.stringify(menu)+';',
  'const common='+JSON.stringify({nrInitialAssetOverrides:initialOverrides,nrImageEtags:tags,buildInfo:info})+';',
  'const target='+JSON.stringify({origin:g.target.origin,revision:g.target.revision,login:g.target.loginChannelId})+';',
  "const closed=()=>Response.json({ok:false,error:'production_not_approved'},{status:503,headers:{'cache-control':'no-store'}});",
  "export function fixtureOptions(req,env){const u=new URL(req.url);const releaseReady=env?.ZS_APP_PRODUCTION_RELEASE_ENABLED==='true'&&u.origin===target.origin&&env.APP_NATIVE_BFF_ORIGIN===target.origin&&env.ZS_APP_PRODUCTION_REVISION===target.revision&&env.LINE_LOGIN_CHANNEL_ID===target.login&&env.APP_NATIVE_SETUP_ENABLED==='false'&&initialReleaseReady(env);if(!releaseReady)return null;const active=publicMenuEnabled(env,u.origin,{production:PRODUCTION_NORMAL_RUNTIME,releaseReady});return active?{...common,legacyAssets:{...standard,...changed},miniMenu:{...menu,MENU_CHANNEL:PUBLIC_MENU_CHANNEL,publicReleaseReady:true,assets:menuAssets}}:{...common,legacyAssets:standard};}",
  // No default Worker export, deploy config, cron, upload metadata or remote path.
  "export async function fixtureFetch(req,env){const options=fixtureOptions(req,env);return options?handleProductionBusiness(req,env,options):closed();}"
 ].join('\n');
 return Object.freeze({moduleName:'miniapp-link-only.offline-fixture.mjs',modules:Object.freeze(modules),releaseAllowed:false,deploymentAllowed:false});
}
function assemblePublicCandidate(options){
 return assembleFromPreparedAssets(options,prepareBuildAssets(options.root));
}
module.exports={assemblePublicCandidate,assembleFromPreparedAssets};
