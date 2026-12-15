// User decision 2026-12-01: initial release excludes unfinished tournament entry.
 // Keep the approved core binding and schema unchanged; this is a source-level
 // publication fence, not a configuration migration. The approved stage
 // validation is a separate HTTP-only, build-selected exception.
const ENTRY_RELEASE_PAUSED=true;
const ENTRY_STAGE_VALIDATION=true;
const benefitKeys=Object.freeze(['APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED','APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM']);
function entryRewardActivationAt(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return null;
 const d=new Date(value);return Number.isFinite(d.getTime())&&d.toISOString()===value?value:null;
}
const withoutBenefits=env=>Object.fromEntries(Object.entries(env).filter(([k])=>!benefitKeys.includes(k)));
const entryStageValidationAllowed=(env,options,isProduction,isWebhook)=>ENTRY_STAGE_VALIDATION&&options?.entryStageValidation===true&&isProduction===false&&isWebhook===false&&env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&env.APP_NATIVE_BFF_ENABLED==='true'&&env.APP_NATIVE_BUSINESS_ENABLED==='false'&&env.ZS_APP_STAGE_AUTH_ONLY==='true'&&env.ZS_APP_STAGE_SETUP_ONLY==='true'&&env.ZS_APP_STAGE_MEMBER_ENABLED==='true'&&env.APP_NATIVE_LIFF_ENABLED==='true'&&env.LINE_LOGIN_CHANNEL_ID==='2012771887'&&env.APP_NATIVE_LIFF_ID==='2012771887-50YzlwL5'&&env.APP_NATIVE_MESSAGING_CHANNEL_ID==='2012782629'&&/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9-]+\.workers\.dev$/.test(env.APP_NATIVE_BFF_ORIGIN||'')&&env.APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED===undefined&&env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM===undefined&&Object.keys(env).every(k=>!k.startsWith('ZS_APP_PRODUCTION_')||env[k]===undefined)&&Object.keys(env).every(k=>!/^APP_NATIVE_TOURNAMENT_ENTRY.*ENABLED$/.test(k)||k==='APP_NATIVE_TOURNAMENT_ENTRY_ENABLED'||env[k]===undefined||env[k]==='false');
// Separate, build-selected stage menu exception. The original HTTP-only
// predicate still rejects either menu flag; only the exact pair can opt in.
// This cannot enable notifications, rewards, another channel or production.
const entryStageMenuValidationOnly=(env,options,isProduction)=>{
 if(options?.entryStageMenuValidation!==true||isProduction!==false||env?.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED!=='true'||env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED!=='true'||env.ZS_APP_STAGE_MESSAGING_ENABLED!=='true'||env.ZS_APP_STAGE_CRON_ENABLED!=='true')return false;
 const safe={...env};delete safe.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED;delete safe.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED;
 return entryStageValidationAllowed(safe,options,isProduction,false);
};
// The original core/menu exceptions stay narrow. A separate stage build
// selection and the exact three bindings are required for approved benefits.
// No production build or unknown/incomplete binding group can opt in.
const entryStageBenefitsValidationAllowed=(env,options,isProduction)=>{
 if(options?.entryStageBenefitsValidation!==true||isProduction!==false||!['true','false'].includes(env?.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED)||!['true','false'].includes(env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED)||!entryRewardActivationAt(env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM)||env.ZS_APP_STAGE_MESSAGING_ENABLED!=='true'||env.ZS_APP_STAGE_CRON_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_STORE_ENABLED!=='true')return false;
 const safe=withoutBenefits(env);
 return entryStageValidationAllowed(safe,options,false,false)||entryStageMenuValidationOnly(safe,options,false);
};
const entryStageMenuValidationAllowed=(env,options,isProduction)=>{
 if(env?.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM!==undefined||benefitKeys.slice(0,2).some(k=>env?.[k]==='true')){
  if(!entryStageBenefitsValidationAllowed(env,options,isProduction))return false;
  return entryStageMenuValidationOnly(withoutBenefits(env),options,isProduction);
 }
 return entryStageMenuValidationOnly(env,options,isProduction);
};
const entryReleasePaused=(env,options={})=>env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&(options.entryReleasePaused??ENTRY_RELEASE_PAUSED)===true;
// The caller explicitly permits only friendship observation on the already enabled staging core.
// Production generation uses the default false and retains the entire publication fence.
const entryReleaseEnvironment=(env,observeFriendship=false)=>({...env,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'false',APP_NATIVE_TOURNAMENT_ENTRY_RELEASE_PAUSED:'true',APP_NATIVE_LINE_FRIENDSHIP_OBSERVATION_ENABLED:observeFriendship===true&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'?'true':'false'});
const ENTRY_PAUSED_HTML='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>大会エントリー｜全力☆スマッシュ</title><main><h1>大会エントリー</h1><p role="status">大会エントリー機能は準備中です。</p><p>LINEの閉じる操作で元の画面へお戻りください。</p><button type="button" disabled>大会登録</button> <button type="button" disabled>大会募集・申請状況</button> <button type="button" disabled>大会参加履歴</button></main></html>';
module.exports={ENTRY_RELEASE_PAUSED,ENTRY_STAGE_VALIDATION,entryRewardActivationAt,benefitKeys,entryStageBenefitsValidationAllowed,entryStageValidationAllowed,entryStageMenuValidationAllowed,entryReleasePaused,entryReleaseEnvironment,ENTRY_PAUSED_HTML};
