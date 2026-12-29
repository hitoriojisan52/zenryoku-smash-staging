// Optional future production connection. No default activation or new cron.
// The build identity, production DB marker, approved start binding and
// existing program controls must all match before even one business read.
import {PRODUCTION_NORMAL_RUNTIME,runtimeStatusEnvironment,runtimeStatusCronEnabled} from './runtime-identity.mjs';
import {settleDeferredPracticeRewards,dailyPracticeRewardWindow} from './my-smash-rewards.mjs';
import {ENTRY_MENU_CRON} from './tournament-entry-menu-sync.mjs';
const marker='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1';
const exactTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
export async function runProductionPracticeRewardTick(controller,env,{clock=()=>new Date(),settle=settleDeferredPracticeRewards}={}){
 if(!PRODUCTION_NORMAL_RUNTIME||controller?.cron!==ENTRY_MENU_CRON||runtimeStatusEnvironment(env)!=='production'||!runtimeStatusCronEnabled(env)||
    env?.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='true'||env.APP_NATIVE_SETUP_ENABLED!=='false'||
    env.ZS_APP_STAGE_AUTH_ONLY!==undefined||env.ZS_APP_STAGE_AUTOMATED_PROVISION!==undefined||env.ZS_APP_STAGE_SETUP_ONLY!==undefined||
    env.APP_NATIVE_DB||!env.APP_NATIVE_BFF_DB||env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||
    !['APP_NATIVE_MY_SMASH_MEMBER_PUBLIC_ENABLED','APP_NATIVE_MY_SMASH_ENABLED','APP_NATIVE_MY_SMASH_STORE_ENABLED','APP_NATIVE_MY_SMASH_MANAGED_ENABLED','APP_NATIVE_MY_SMASH_MUTATIONS_ENABLED'].every(k=>env[k]==='true'))return {skipped:true};
 const start=env.APP_NATIVE_PRACTICE_REWARDS_FROM;
 const now=clock(),tick=controller.scheduledTime,lag=now.getTime()-tick;
 const window=dailyPracticeRewardWindow(tick);
 if(!exactTime(start)||!window||Date.parse(start)>tick||!Number.isFinite(lag)||lag<0||lag>900000)return {skipped:true};
 const db=env.APP_NATIVE_BFF_DB;
 try{
  const row=await db.prepare('SELECT marker FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1').bind(marker).first();
  if(row?.marker!==marker)return {skipped:true};
  const ready=await db.prepare("SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2").first();
  if(ready?.generation!==2)return {skipped:true};
  const result=await settle(env.APP_NATIVE_LEDGER_INTEGRITY_V1==='true'?{ledgerIntegrityV1:true,prepare:s=>db.prepare(s),batch:s=>db.batch(s)}:db,{now,...window,notBefore:start});
  if(['checked','settled','already','missingProof'].every(k=>Number.isSafeInteger(result?.[k])&&result[k]>=0))console.info('ZS_APP_PRODUCTION_PRACTICE_REWARD_COUNTS',JSON.stringify({checked:result.checked,settled:result.settled,already:result.already,missingProof:result.missingProof}));
  return result;
 }catch{console.warn('ZS_APP_PRODUCTION_PRACTICE_REWARD_UNKNOWN');return {unknown:true};}
}
