// Imported by the dedicated validation builder only. Never a production entry.
import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';
import {settleDeferredPracticeRewards,dailyPracticeRewardWindow} from './my-smash-rewards.mjs';
import {setupEnabled} from './setup-session.mjs';
import {ENTRY_MENU_CRON} from './tournament-entry-menu-sync.mjs';
const stageOrigin='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const markerExpected='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
export async function runStagePracticeRewardTick(controller,env,{clock=()=>new Date(),settle=settleDeferredPracticeRewards}={}){
 if(PRODUCTION_NORMAL_RUNTIME||controller?.cron!==ENTRY_MENU_CRON||env?.ZS_APP_STAGE_PRACTICE_REWARDS_ENABLED!=='true')return {skipped:true};
 if(env.APP_NATIVE_BFF_ORIGIN!==stageOrigin||env.APP_NATIVE_BFF_ENABLED!=='true'||env.APP_NATIVE_BUSINESS_ENABLED!=='false'||
    env.ZS_APP_STAGE_CRON_ENABLED!=='true'||env.ZS_APP_STAGE_AUTH_ONLY!=='true'||env.ZS_APP_STAGE_SETUP_ONLY!=='true'||
    env.ZS_APP_STAGE_MEMBER_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_ENABLED!=='true'||env.APP_NATIVE_MY_SMASH_STORE_ENABLED!=='true'||
    env.ZS_APP_NATIVE_SYNTHETIC_ONLY==='true'||env.APP_NATIVE_DB||!env.APP_NATIVE_BFF_DB||!setupEnabled(env))return {skipped:true};
 const now=clock(),tick=controller.scheduledTime,lag=now.getTime()-tick;
 const window=dailyPracticeRewardWindow(tick);
 if(!window||!Number.isFinite(lag)||lag<0||lag>900000)return {skipped:true};
 const db=env.APP_NATIVE_BFF_DB;
 try{
  const marker=await db.prepare('SELECT marker FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1').bind(markerExpected).first();
  if(marker?.marker!==markerExpected)return {skipped:true};
  const ready=await db.prepare("SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2").first();
  if(ready?.generation!==2)return {skipped:true};
  return await settle(env.APP_NATIVE_LEDGER_INTEGRITY_V1==='true'?{ledgerIntegrityV1:true,prepare:s=>db.prepare(s),batch:s=>db.batch(s)}:db,{now,...window});
 }catch{console.warn('ZS_APP_STAGE_PRACTICE_REWARD_UNKNOWN');return {unknown:true};}
}
