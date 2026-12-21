'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {verifyRehearsalSnapshot}=require('../scripts/stage-parking-history-witness.cjs');
const fixture=require('../scripts/app-native-match-fixture.cjs');
const key='8'.repeat(64),subject='U'+'7'.repeat(32),actor='SYNTHETIC-ADMIN',seed='s'.repeat(43),at='2026-12-20T08:00:00.000Z';
const hash=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
const attrs=x=>[x.date,x.place,x.startTime,x.endTime,x.hours,x.remark], date='2026-12-31';
const before={date,place:fixture.PLACE,startTime:'13:00',endTime:'16:00',hours:3,remark:fixture.MEMO,parkingEnabled:false};
const after={...before,place:'Synthetic changed venue',parkingEnabled:true};
const pub='AUTO-'+crypto.createHash('sha256').update('schedule.auto|'+fixture.ID+'|1').digest('hex');
const editWitness={confirmedOperationId:pub,before,after,hash:hash(['schedule.edit.confirmed.v1',subject,fixture.ID,2,pub,...attrs(before),false,...attrs(after),true])};
const add={id:fixture.OP,op:fixture.TYPE,actor:null,at,receipt:JSON.stringify(fixture.record(seed,date))};
const publish={id:pub,op:'schedule.auto',actor:null,at,receipt:JSON.stringify({requestHash:hash(['schedule.auto',fixture.ID,1]),expectedVersion:1,response:{practiceId:fixture.ID,action:'auto_confirm',version:2,ledgerCreated:true}})};
const edit={id:'SYNTHETIC-EDIT-01',op:'schedule.edit',actor,subject,at,receipt:JSON.stringify({requestHash:hash(['schedule.edit',subject,fixture.ID,2,...attrs(after),{parkingEnabled:true}]),expectedVersion:2,response:{practiceId:fixture.ID,action:'edit',version:3},editWitness})};
const p={id:fixture.ID,enabled:1,open:1,confirmed:0,revision:1,version:3,date,place:after.place,start:after.startTime,end:after.endTime,hours:3,remark:after.remark,published:1,publishId:pub,locked:0,ops:[add,publish,edit]};
const run=(state,more={})=>verifyRehearsalSnapshot([{requests:0,parking_operations:0,audit_cursor:3,modified:1,states:JSON.stringify([state]),...more}],key,seed);
assert.deepEqual(run(p),{verified:1,configureThrough:0});
assert.throws(()=>run({...p,place:'Forged place'}),/_PUBLISHED_EDIT$/);
assert.throws(()=>run({...p,revision:2}),/_STATE_MISMATCH$/);
for(const mutate of [r=>r.editWitness.hash='0'.repeat(64),r=>r.editWitness.confirmedOperationId='ALTERED-PUBLICATION-01',r=>r.editWitness.before.parkingEnabled=true]){
 const r=JSON.parse(edit.receipt);mutate(r);
 assert.throws(()=>run({...p,ops:[add,publish,{...edit,receipt:JSON.stringify(r)}]}),/_PUBLISHED_EDIT$/);
}
assert.throws(()=>run(p,{requests:1}),/_REQUESTS_OR_SNAPSHOT$/);
console.log('Published schedule edit witness: signed baseline transition and tamper rejection passed');
