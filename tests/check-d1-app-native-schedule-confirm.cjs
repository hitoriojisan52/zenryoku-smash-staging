'use strict';
const assert=require('node:assert/strict');
(async()=>{
 const {confirmAppNativeSchedule:confirm,lookupAppNativeScheduleConfirm:lookup}=
  await import('../d1-staging/app-native/schedule-confirm.mjs');
 const {CONFIRM_LEDGER_SQL,CONFIRM_PRACTICE_SQL,CONFIRM_AUDIT_SQL}=
  await import('../d1-staging/app-native/schedule-confirm.mjs');
 const USER='U'+'b'.repeat(32),NOW=new Date('2026-11-23T15:00:00Z');
 const KEY='synthetic-confirm-hmac-key-1234567890abcd';
 const input={practiceId:'PR-aaaaaaaabbbb',expectedVersion:1,
   operationId:'OP-confirm-000001'};
 class D1{
  constructor(){this.admin=true;this.ready=true;this.failedAudit=false;
   this.lostAck=false;this.batchCount=0;this.ledger=[];this.audits=new Map();
   this.practice={date:'2026-11-24',enabled:0,version:1,confirm_operation_id:null};}
  prepare(sql){
   const that=this;
   const q=(params)=>({sql,params,
    async first(){return that.first(sql,params);}});
   return {sql,bind(...params){return q(params);},
    async first(){return that.first(sql,[]);}};
  }
  async first(sql,params){
   if(sql.startsWith('SELECT member_id FROM members'))
    return this.admin&&params[0]===USER?{member_id:'M-admin'}:null;
   if(sql.startsWith('SELECT operation,actor_member_id'))
    return this.audits.get(params[0])??null;
   if(sql.startsWith('SELECT practice_date,enabled,version FROM practices'))
    return {practice_date:this.practice.date,enabled:this.practice.enabled,
      version:this.practice.version};
   if(sql.includes('l.publish_operation_id,l.ledger_date')){
    const l=this.ledger[0];
    return !l?null:{practice_date:this.practice.date,
      enabled:this.practice.enabled,version:this.practice.version,
      confirm_operation_id:this.practice.confirm_operation_id,
      publish_operation_id:l.publish_operation_id,
      ledger_date:l.date,kind:'practice',status:'open',
      created_by_member_id:'M-admin'};
   }
   throw Error('unexpected SELECT '+sql.slice(0,60));
  }
  async batch(qs){
   this.batchCount++;
   const prior={practice:structuredClone(this.practice),
     ledger:structuredClone(this.ledger),audits:new Map(this.audits)};
   try{
    const changes=[];
    for(const q of qs){
     if(q.sql===CONFIRM_LEDGER_SQL){
      const [actor,opId,actor2,subject,pid,version,today]=q.params;
      if(this.ready&&this.admin&&actor==='M-admin'&&actor2===actor&&
        subject===USER&&version===this.practice.version&&
        this.practice.enabled===0&&this.practice.date>=today&&
        !this.ledger.length){
         this.ledger.push({id:'P-'+pid,date:this.practice.date,
           publish_operation_id:opId});
         changes.push({success:true,meta:{changes:1}});
      }else changes.push({success:true,meta:{changes:0}});
     }else if(q.sql===CONFIRM_PRACTICE_SQL){
      const [opId,pid,version,actor,subject,opCheck]=q.params;
      if(this.admin&&this.ready&&subject===USER&&actor==='M-admin'&&
        opId===opCheck&&this.practice.enabled===0&&
        this.practice.version===version&&
        this.ledger[0]?.publish_operation_id===opId){
        this.practice.enabled=1;this.practice.version++;
        this.practice.confirm_operation_id=opId;
        changes.push({success:true,meta:{changes:1}});
      }else changes.push({success:true,meta:{changes:0}});
     }else if(q.sql===CONFIRM_AUDIT_SQL){
      if(this.failedAudit)throw Error('audit disk failed');
      const [id,actor,stamp,target,resultJson]=q.params;
      if(this.practice.enabled!==1||this.practice.confirm_operation_id!==id||
         this.ledger[0]?.publish_operation_id!==id||this.audits.has(id))
       throw Error('audit assertion failed');
      this.audits.set(id,{operation:'schedule.confirm',
       actor_member_id:actor,target_id:target,result_json:resultJson});
      changes.push({success:true,meta:{changes:1}});
     }else throw Error('unknown query');
    }
    if(this.lostAck)throw Object.assign(Error('ACK lost'),{postcommit:true});
    return changes;
   }catch(e){
    if(!e.postcommit){
     this.practice=prior.practice;this.ledger=prior.ledger;
     this.audits=prior.audits;
    }
    throw e;
   }
  }
 }
 const args=(db,body=input,sub=USER)=>({db,verifiedLineSubject:sub,
  body,auditHmacKey:KEY,now:NOW});
 const denied=async(p,code)=>assert.rejects(confirm(p),e=>e.code===code);
 const db=new D1();
 const first=await confirm(args(db));
 assert.equal(first.data.version,2);assert.equal(first.data.ledgerCreated,true);
 assert.equal(db.practice.enabled,1);assert.equal(db.ledger.length,1);
 assert.equal(db.audits.size,1);assert.equal(db.batchCount,1);
 const repeat=await confirm(args(db));
 assert.equal(repeat.replayed,true);assert.equal(db.batchCount,1);
 const proof=await lookup({db,verifiedLineSubject:USER,body:input});
 assert.equal(proof.data.status,'committed');
 assert.equal((await lookup({db,verifiedLineSubject:USER,
    body:{...input,operationId:'OP-no-such-00001'}})).data.status,'unknown');
 await denied(args(db,{...input,expectedVersion:2}),'conflict');
 await denied(args(new D1(),{...input,role:'admin'}),'invalid_input');
 await denied(args(new D1(),input,'U'+'c'.repeat(32)),'forbidden');
 const blocked=new D1();blocked.admin=false;
 await denied(args(blocked),'forbidden');
 const stale=new D1();stale.practice.version=2;
 await denied(args(stale),'conflict');
 const bad=new D1();bad.failedAudit=true;
 await denied(args(bad),'result_unknown');
 assert.equal(bad.ledger.length,0);assert.equal(bad.practice.enabled,0);
 const lost=new D1();lost.lostAck=true;
 await denied(args(lost),'result_unknown');
 assert.equal(lost.practice.enabled,1);
 assert.equal((await lookup({db:lost,verifiedLineSubject:USER,body:input}))
  .data.status,'committed');
 const tampered=new D1();await confirm(args(tampered));
 tampered.ledger[0].publish_operation_id='different';
 assert.equal((await lookup({db:tampered,verifiedLineSubject:USER,body:input}))
  .data.status,'unknown','audit must be corroborated by practice+ledger');
 const main=require('node:fs').readFileSync(require('node:path').join(
  __dirname,'../cloudflare-worker/worker.js'),'utf8');
 assert.doesNotMatch(main,/schedule-confirm|CONFIRM_LEDGER_SQL/);
 console.log('APP_NATIVE schedule.confirm auth/idempotency/batch/unknown-result JS PASS (mock only)');
})().catch(e=>{console.error(e);process.exitCode=1;});
