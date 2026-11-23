'use strict';
const assert=require('node:assert/strict');
(async()=>{
 const {formatLineScheduleReply:f}=await import('../d1-staging/app-native/schedule-line-b.mjs');
 const now=new Date('2026-11-23T15:30:00Z');
 const s=(date,enabled,place='架空体育館')=>({
   practiceId:'PR-private',date,place,startTime:'09:00',endTime:'12:00',
   enabled,version:123,remark:'internal',operationId:'SECRET'
 });
 const out=f([s('2026-12-01',true),s('2026-11-24',false)],{now});
 assert.match(out,/■2026年11月/);
 assert.match(out,/24日（火） 09:00～12:00/);
 assert.match(out,/架空体育館 【受付前】/);
 assert.match(out,/■2026年12月/);
 assert.match(out,/1日（火） 09:00～12:00/);
 assert.equal((out.match(/【受付前】/g)||[]).length,1);
 for(const secret of ['PR-private','123','internal','SECRET'])assert.ok(!out.includes(secret));
 assert.equal(f([],{now}),'現在、未開催の練習日程はありません。');
 for(const rows of [
   [s('2026-11-23',true)], [s('2026-11-24',false),s('2026-11-24',true)],
   [s('2026-02-30',true)], [{...s('2026-11-24',true),place:'invalid\nplace'}],
   [{...s('2026-11-24',true),enabled:'true'}],
   [{...s('2026-11-24',true),startTime:'18:00',endTime:'12:00'}]
 ])assert.throws(()=>f(rows,{now}),/schedule_reply_unavailable/);
 assert.throws(()=>f([s('2026-11-24',false,'架'.repeat(100))],{now,maxLength:100}),/schedule_reply_unavailable/);
 const live=require('node:fs').readFileSync(require('node:path').join(
  __dirname,'../cloudflare-worker/worker.js'),'utf8');
 assert.doesNotMatch(live,/schedule-line-b|formatLineScheduleReply/);
 console.log('app-native LINE B schedule formatter: date/month/pending/no PII PASS (offline)');
})().catch(e=>{console.error(e);process.exitCode=1;});
