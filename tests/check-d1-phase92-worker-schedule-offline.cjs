'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const schedule=require('../d1-staging/phase92/fictional-worker-schedule-controller.cjs');
const {windowEnd}=require('../d1-staging/phase91/schedule-window-and-visibility.cjs');

const at = (iso)=>Date.parse(iso);
const SYSTEM={serverVerified:true,active:true,internalScheduledEvent:true};
const ADMIN={serverVerified:true,active:true,role:'admin'};
const MEMBER={serverVerified:true,active:true,role:'member'};
const LINE={serverVerified:true,active:true,officialLineRequest:true};

function row(id,date,enabled=false,version=1){
  return {practiceId:'SYN-'+id,date,place:'架空の体育館',
   startTime:'18:00',endTime:'21:00',hours:3,
   enabled,remark:'',version};
}
function createFixture(rows) {
  const db=new Map(rows.map(r=>[r.practiceId,{...r}]));
  const ops=new Map(),ledgers=new Set(),audits=[];
  const fail=new Map(),calls=[];
  const adapter={
    async listSchedules(){return [...db.values()].map(r=>({...r}));},
    async publishAtomic(p){
      calls.push({mode:p.mode,id:p.practiceId,operationId:p.operationId});
      // This fake adapter is a serialized, fully atomic persistence witness.
      // Production must replace it with server-verified D1 transaction.
      await Promise.resolve();
      const prev=ops.get(p.operationId);
      if(prev){
        if(prev.id!==p.practiceId||prev.mode!==p.mode)
          return {ok:false,code:'OP_ID_REUSE'};
        return {ok:true,replayed:true};
      }
      const s=db.get(p.practiceId);
      if(!s)return {ok:false,code:'NOT_FOUND'};
      if(s.enabled)return {ok:true,alreadyPublished:true};
      if(s.version!==p.expectedVersion)return {ok:false,code:'VERSION_CONFLICT'};
      if(s.date<p.asOf||(p.mode==='auto'&&s.date>windowEnd(p.asOf)))
        return {ok:false,code:'OUTSIDE_ACCEPTANCE_WINDOW'};
      if(fail.has(s.practiceId)){
        const code=fail.get(s.practiceId);
        return {ok:false,code};
      }
      s.enabled=true;s.version++;
      ledgers.add('P-'+s.practiceId);
      audits.push({id:p.operationId,practice:p.practiceId});
      ops.set(p.operationId,{id:p.practiceId,mode:p.mode});
      return {ok:true};
    },
  };
  return {adapter,db,ops,ledgers,audits,fail,calls};
}
function expectReject(fn,rx){
 return assert.rejects(fn,rx);
}
async function run(){
 const f=createFixture([
   row('NOV','2026-11-30'),row('DEC','2026-12-05'),
   row('DEC-BLOCK','2026-12-07'),row('JAN','2027-01-02'),
   row('MANUAL','2027-02-03')
 ]);
 f.fail.set('SYN-DEC-BLOCK','LATER_CONFIRMED_LEDGER_LOCKED');
 const nov24=at('2026-11-24T14:55:00.000Z'); // 23:55 JST Nov24
 const nov25=at('2026-11-24T15:05:00.000Z'); // 00:05 JST Nov25
 const pre=await schedule.reconcile({instantMs:nov24,context:SYSTEM,adapter:f.adapter});
 assert.equal(pre.asOf,'2026-11-24');
 assert.equal(pre.considered,1);
 assert.equal(pre.confirmed,1);
 assert.equal(f.db.get('SYN-NOV').enabled,true);
 assert.equal(f.db.get('SYN-DEC').enabled,false);
 assert.equal(f.ledgers.size,1);
 assert.equal(f.audits.length,1);
 assert(!JSON.stringify(pre).includes('SYN-NOV'));

 const at25=await schedule.reconcile({instantMs:nov25,context:SYSTEM,adapter:f.adapter});
 assert.deepEqual({considered:at25.considered,confirmed:at25.confirmed,
                  blocked:at25.blocked},{considered:2,confirmed:1,blocked:1});
 assert.equal(at25.failures.LATER_CONFIRMED_LEDGER_LOCKED,1);
 assert.equal(f.db.get('SYN-DEC').enabled,true);
 assert.equal(f.db.get('SYN-DEC-BLOCK').enabled,false);
 assert.equal(f.db.get('SYN-JAN').enabled,false);
 assert.equal(f.ledgers.size,2);
 assert.equal(f.audits.length,2);
 assert(!JSON.stringify(at25).includes('SYN-DEC-BLOCK'));

 const line=await schedule.lineInquiry({instantMs:nov25,context:LINE,adapter:f.adapter});
 assert.deepEqual(line.dates.map(x=>x.practiceId),[
    'SYN-NOV','SYN-DEC','SYN-DEC-BLOCK','SYN-JAN','SYN-MANUAL'
 ]);
 assert.equal(line.dates[2].reception,'before_open');
 assert.equal(line.dates[1].reception,'open');
 assert(!JSON.stringify(line).includes('operationId'));
 assert(!JSON.stringify(line).includes('audit'));
 assert.deepEqual((await schedule.businessCalendar({
    instantMs:nov25,context:MEMBER,adapter:f.adapter,domain:'attendance'
 })).practiceIds,['SYN-NOV','SYN-DEC']);

 // Two overlapping cron invocations: the persistence adapter serializes
 // CAS/replay; exactly one finance/audit row per practice.
 const [x,y]=await Promise.all([
  schedule.reconcile({instantMs:nov25,context:SYSTEM,adapter:f.adapter}),
  schedule.reconcile({instantMs:nov25,context:SYSTEM,adapter:f.adapter})
 ]);
 assert.equal(x.blocked,1);
 assert.equal(y.blocked,1);
 assert.equal(f.ledgers.size,2);
 assert.equal(f.audits.length,2);

 // After day 25, a newly registered date must be caught by the server's
 // post-add hook, not by optimistic read-time visibility.
 f.db.set('SYN-LATE-ADD',row('LATE-ADD','2026-12-28'));
 const before=await schedule.businessCalendar({
   instantMs:nov25,context:MEMBER,adapter:f.adapter,domain:'attendance'
 });
 assert(!before.practiceIds.includes('SYN-LATE-ADD'));
 const caught=await schedule.afterAdminAddedSchedule({
   instantMs:nov25,context:ADMIN,adapter:f.adapter
 });
 assert.equal(caught.confirmed,1);
 assert.equal(caught.blocked,1); // still blocked previously registered date
 assert.equal(f.db.get('SYN-LATE-ADD').enabled,true);
 assert(f.ledgers.has('P-SYN-LATE-ADD'));
 assert.equal(f.audits.length,3);

 const manual=await schedule.manuallyConfirm({
   instantMs:nov25,context:ADMIN,adapter:f.adapter,
   practiceId:'SYN-MANUAL',expectedVersion:1,operationId:'SYN-MANUAL-OP'
 });
 assert.equal(manual.confirmed,true);
 assert(f.db.get('SYN-MANUAL').enabled);
 assert(f.ledgers.has('P-SYN-MANUAL'));
 assert.equal(f.audits.length,4);
 const retry=await schedule.manuallyConfirm({
   instantMs:nov25,context:ADMIN,adapter:f.adapter,
   practiceId:'SYN-MANUAL',expectedVersion:1,operationId:'SYN-MANUAL-OP'
 });
 assert.equal(retry.confirmed,true);
 assert.equal(f.audits.length,4);

 // Same token cannot authorize another schedule; fake storage refuses.
 const conflict=await schedule.manuallyConfirm({
   instantMs:nov25,context:ADMIN,adapter:f.adapter,
   practiceId:'SYN-JAN',expectedVersion:1,operationId:'SYN-MANUAL-OP'
 });
 assert.equal(conflict.confirmed,false);
 assert.equal(conflict.code,'OP_ID_REUSE');
 assert.equal(f.db.get('SYN-JAN').enabled,false);

 // One broken schedule must not prevent other eligible dates from opening.
 f.fail.delete('SYN-DEC-BLOCK');
 const repaired=await schedule.reconcile({instantMs:nov25,context:SYSTEM,adapter:f.adapter});
 assert.equal(repaired.confirmed,1);
 assert.equal(repaired.blocked,0);
 assert.equal(f.ledgers.size,5);
 assert.equal(f.audits.length,5);
 const follow=await schedule.reconcile({instantMs:nov25,context:SYSTEM,adapter:f.adapter});
 assert.equal(follow.considered,0);
 assert.equal(f.audits.length,5);

 for(const bad of [null,{}, {serverVerified:true,active:false},
                     {serverVerified:true,active:true,role:'member'}]){
    await expectReject(()=>schedule.reconcile({
      instantMs:nov25,context:bad,adapter:f.adapter}),/SERVER_IDENTITY_REQUIRED|TRUSTED_SCHEDULER_ONLY/);
 }
 await expectReject(()=>schedule.manuallyConfirm({
   instantMs:nov25,context:MEMBER,adapter:f.adapter,
   practiceId:'SYN-JAN',expectedVersion:1,operationId:'SYN-NEW'
 }),/ADMIN_PERMISSION_REQUIRED/);
 await expectReject(()=>schedule.afterAdminAddedSchedule({
   instantMs:nov25,context:MEMBER,adapter:f.adapter
 }),/ADMIN_PERMISSION_REQUIRED/);
 await expectReject(()=>schedule.lineInquiry({
   instantMs:nov25,context:MEMBER,adapter:f.adapter
 }),/OFFICIAL_LINE_SOURCE_REQUIRED/);
 await expectReject(()=>schedule.businessCalendar({
   instantMs:nov25,context:{serverVerified:true,active:true,role:'guest'},
   adapter:f.adapter,domain:'attendance'
 }),/MEMBER_PERMISSION_REQUIRED/);
 await expectReject(()=>schedule.reconcile({
   instantMs:nov25,context:SYSTEM,adapter:{}
 }),/UNVERIFIED_STORAGE_ADAPTER/);

 const source=fs.readFileSync(path.join(__dirname,
   '../d1-staging/phase92/fictional-worker-schedule-controller.cjs'),'utf8');
 for(const disallowed of [
   'fetch(', 'D1Database', 'DriveApp', 'GoogleApp', 'LINE_LOGIN_CHANNEL_ID',
   'wrangler', 'Cloudflare', 'new Response('
 ]) assert(!source.includes(disallowed),'external dependency '+disallowed);
 assert(!source.includes('console.log'),'PII or source data logged');

 const routes=JSON.parse(fs.readFileSync(path.join(__dirname,
  '../d1-staging/phase38/api-domain-map.json'),'utf8'));
 assert.equal(routes.routes.length,47);
 assert(routes.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));
 console.log('PHASE92_JST_25TH_CRON_MISSED_AND_AFTER_ADD_CATCHUP_PASS');
 console.log('PHASE92_PARTIAL_FAILURE_CAS_SINGLE_LEDGER_AND_AUDIT_PASS');
 console.log('PHASE92_ADMIN_MANUAL_AND_OFFICIAL_LINE_UNHELD_INQUIRY_PASS');
 console.log('PHASE92_NO_ROLE_SPOOF_NO_PII_NO_REAL_D1_OR_DEPLOYMENT_PASS');
}
run().catch(e=>{console.error(e);process.exitCode=1});
