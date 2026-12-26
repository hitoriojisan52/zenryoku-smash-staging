import assert from 'node:assert/strict';
import {runStagePracticeRewardTick} from '../d1-staging/app-native/stage-practice-reward-schedule.mjs';
import {ENTRY_MENU_CRON} from '../d1-staging/app-native/tournament-entry-menu-sync.mjs';
const event={cron:ENTRY_MENU_CRON,scheduledTime:Date.parse('2026-12-19T15:00:00Z')};
let reads=0,writes=0;
const db={prepare(sql){reads++;if(sql.includes('stage_guard'))return {bind:()=>({first:async()=>({marker:'ZS_APP_NATIVE_BUSINESS_STAGE_20261124'})})};return {first:async()=>({generation:2})};}};
const env={APP_NATIVE_BFF_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',ZS_APP_STAGE_PRACTICE_REWARDS_ENABLED:'true',ZS_APP_STAGE_CRON_ENABLED:'true',ZS_APP_STAGE_AUTH_ONLY:'true',ZS_APP_STAGE_SETUP_ONLY:'true',ZS_APP_STAGE_MEMBER_ENABLED:'true',APP_NATIVE_MY_SMASH_ENABLED:'true',APP_NATIVE_MY_SMASH_STORE_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'true',PHASE39_BOOTSTRAP_KEY:'x'.repeat(32),PHASE39_BOOTSTRAP_SUB_SHA256:'a'.repeat(64),APP_NATIVE_AUDIT_HMAC_KEY:'s'.repeat(32),APP_NATIVE_BFF_DB:db};
const opt={clock:()=>new Date(event.scheduledTime+1000),settle:async(target,window)=>{assert.equal(target,db);assert.equal(window.fromDate,'2026-12-18');assert.equal(window.throughDate,'2026-12-19');writes++;return {ok:true};}};
for(const patch of [{ZS_APP_STAGE_PRACTICE_REWARDS_ENABLED:undefined},{APP_NATIVE_BFF_ORIGIN:'https://fictional.invalid'},{APP_NATIVE_DB:{}},{ZS_APP_NATIVE_SYNTHETIC_ONLY:'true'},{APP_NATIVE_BUSINESS_ENABLED:'true'}])assert.deepEqual(await runStagePracticeRewardTick(event,{...env,...patch},opt),{skipped:true});
for(const patch of [{cron:'0 15 * * *'},{scheduledTime:event.scheduledTime-3600000},{scheduledTime:event.scheduledTime+300000}])assert.deepEqual(await runStagePracticeRewardTick({...event,...patch},env,opt),{skipped:true});
// All other 287 scheduled five-minute timestamps must skip before D1,
 // even when their clocks are valid (not merely because the lag was invalid).
for(let i=1;i<288;i++){
 const other={...event,scheduledTime:event.scheduledTime+i*300000};
 assert.deepEqual(await runStagePracticeRewardTick(other,env,{...opt,clock:()=>new Date(other.scheduledTime+1000)}),{skipped:true});
}
assert.deepEqual(await runStagePracticeRewardTick(event,env,{...opt,clock:()=>new Date(event.scheduledTime+900001)}),{skipped:true});
assert.equal(reads,0);
assert.deepEqual(await runStagePracticeRewardTick(event,env,opt),{ok:true});
assert.equal(reads,2);assert.equal(writes,1);
const noMark={prepare:()=>({bind:()=>({first:async()=>null})})};
assert.deepEqual(await runStagePracticeRewardTick(event,{...env,APP_NATIVE_BFF_DB:noMark},opt),{skipped:true});
assert.equal(writes,1);
console.log('#1172 scheduled rewards: explicit verification-only scope, exact tick, live binding separation, stage readiness, JST boundaries PASS');

const {runProductionPracticeRewardTick}=await import('../d1-staging/app-native/production-practice-reward-schedule.mjs');
assert.deepEqual(await runProductionPracticeRewardTick(event,env,opt),{skipped:true});assert.equal(writes,1);
