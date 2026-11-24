'use strict';
const assert=require('node:assert/strict');
(async()=>{
  const {addAppNativeSchedule:add,lookupAppNativeScheduleAdd:lookup,
    ScheduleWriteError,SCHEDULE_ADD_SQL,SCHEDULE_ADD_AUDIT_SQL}=
      await import('../d1-staging/app-native/schedule-add.mjs');
  const SUB='U'+'b'.repeat(32),OTHER='U'+'c'.repeat(32);
  const date=new Date('2026-11-23T15:30:00Z');
  const body={
    operationId:'OP-schedule-create-001',practiceId:'PR-abcdefgh1234',
    date:'2026-11-24',place:'架空体育館',startTime:'09:00',
    endTime:'12:00',hours:3,remark:''
  };
  const key='synthetic-audit-key-not-a-credential'.repeat(2);
  class FakeDB {
    constructor(){
      this.rows=[];this.audits=new Map();this.state='ready';
      this.admin=true;this.failAudit=false;this.loseResponse=false;
      this.queryLog=[];this.batches=0;
    }
    prepare(sql){
      const db=this;
      return {
        sql,
        bind(...args){
          db.queryLog.push({sql,args});
          return {sql,args,async first(){return db.first(sql,args);}};
        },
        async first(){return db.first(sql,[]);}
      };
    }
    async first(sql,args){
      if(sql.startsWith('SELECT member_id FROM members'))
        return this.admin && args[0]===SUB?{member_id:'M-admin'}:null;
      if(sql.startsWith('SELECT operation,actor_member_id'))
        return this.audits.get(args[0])??null;
      if(sql.startsWith('SELECT generation FROM app_setup_state'))
        return this.state==='ready'?{generation:2}:null;
      if(sql.startsWith('SELECT 1 AS found FROM practices'))return this.rows.some(x=>x.id===args[0]||x.when===args[1])?{found:1}:null;
      throw Error('unexpected SELECT '+sql);
    }
    async batch(statements){
      this.batches++;
      const snapshot={rows:structuredClone(this.rows),
        audits:new Map(this.audits)};
      const results=[];
      try {
        for(const q of statements){
          if(q.sql===SCHEDULE_ADD_SQL){
            const [id,when,place,start,end,hours,remark,actor,sub]=q.args;
            if(!this.admin || this.state!=='ready') {results.push({success:true,meta:{changes:0}});continue;}
            if(actor!=='M-admin'||sub!==SUB)throw Error('unauthorized');
            if(this.rows.some(x=>x.id===id||x.when===when))
              throw Error('UNIQUE constraint');
            this.rows.push({id,when,place,start,end,hours,remark,actor,sub,enabled:0,version:1});
            results.push({success:true,meta:{changes:1}});
          }else if(q.sql===SCHEDULE_ADD_AUDIT_SQL){
            if(this.failAudit)throw Error('audit storage failure');
            const [opId,actor,at,id,record,idCheck,whenCheck,actorCheck]=q.args;
            if(!this.admin||this.state!=='ready'){results.push({success:true,meta:{changes:0}});continue;}
            if(this.audits.has(opId))throw Error('duplicate operation');
            if(actor!==actorCheck||!this.rows.some(x=>x.id===idCheck&&x.when===whenCheck))
              throw Error('audit relationship');
            this.audits.set(opId,{operation:'schedule.add',
              actor_member_id:actor,target_id:id,result_json:record});
            results.push({success:true,meta:{changes:1}});
          }else throw Error('unexpected SQL');
        }
      }catch(e){this.rows=snapshot.rows;this.audits=snapshot.audits;throw e;}
      if(this.loseResponse)throw Error('postcommit response lost');
      return results;
    }
  }
  const props=(db,b=body,sub=SUB)=>({
    db,verifiedLineSubject:sub,body:b,now:date,auditHmacKey:key
  });
  const err=async(p,code)=>assert.rejects(add(p),
    e=>e instanceof ScheduleWriteError&&e.code===code);
  const db=new FakeDB();
  const first=await add(props(db));
  assert.deepEqual(first,{ok:true,data:{practiceId:body.practiceId,action:'add',version:1}});
  assert.deepEqual(db.rows.map(x=>[x.id,x.enabled,x.version]),[[body.practiceId,0,1]]);
  assert.equal(db.audits.size,1);
  assert.equal(db.batches,1);
  assert.equal(db.queryLog[0].args[0],SUB);
  const replay=await add(props(db));
  assert.equal(replay.replayed,true);assert.equal(db.batches,1);
  const seen=await lookup({db,verifiedLineSubject:SUB,
    body:{operationId:body.operationId,practiceId:body.practiceId}});
  assert.equal(seen.data.status,'committed');
  assert.deepEqual(seen.data.result,first.data);
  assert.equal((await lookup({db,verifiedLineSubject:SUB,
    body:{operationId:'OP-unknown-identifier',practiceId:body.practiceId}})).data.status,'unknown');
  assert.equal((await lookup({db,verifiedLineSubject:SUB,
    body:{operationId:body.operationId,practiceId:'PR-different333'}})).data.status,'unknown');
  await err(props(db,{...body,place:'別の場所'}),'conflict');
  await err(props(new FakeDB(),{...body,role:'admin'}),'invalid_input');
  await err(props(new FakeDB(),{...body,enabled:true}),'invalid_input');
  for(const patch of [
    {date:'2026-11-23'},{date:'2026-02-30'},
    {startTime:'13:00',endTime:'09:00'}, {hours:5},{place:''},
    {remark:'x'.repeat(201)}, {practiceId:'bad'},{operationId:'a'}
  ])await err(props(new FakeDB(),{...body,...patch}),'invalid_input');
  await err(props(new FakeDB(),body,OTHER),'forbidden');
  const blocked=new FakeDB();blocked.admin=false;
  await err(props(blocked),'forbidden');
  assert.equal(blocked.rows.length,0);
  const unready=new FakeDB();unready.state='admin_ready';
  await err(props(unready),'setup_incomplete');
  const badAudit=new FakeDB();badAudit.failAudit=true;
  await err(props(badAudit),'result_unknown');
  assert.deepEqual(badAudit.rows,[]);assert.equal(badAudit.audits.size,0);
  const unknown=new FakeDB();unknown.loseResponse=true;
  await err(props(unknown),'result_unknown');
  assert.equal(unknown.rows.length,1,'commit may happen before response failure');
  assert.equal(unknown.audits.size,1);
  const recovered=await lookup({db:unknown,verifiedLineSubject:SUB,
    body:{operationId:body.operationId,practiceId:body.practiceId}});
  assert.equal(recovered.data.status,'committed');
  const otherDate=new FakeDB();await add(props(otherDate));
  await err(props(otherDate,{...body,operationId:'OP-new-creation-002',
    practiceId:'PR-different-2',date:body.date}),'conflict');
  assert.equal(otherDate.rows.length,1,'date UNIQUE rolls back');
  assert.equal(otherDate.audits.size,1,'failed operation has no audit');
  const noAccess=new FakeDB();noAccess.admin=false;
  await assert.rejects(lookup({db:noAccess,verifiedLineSubject:SUB,
    body:{operationId:body.operationId,practiceId:body.practiceId}}),
    e=>e.code==='forbidden');
  await assert.rejects(lookup({db,verifiedLineSubject:SUB,
    body:{operationId:body.operationId,practiceId:body.practiceId,role:'admin'}}),
    e=>e.code==='invalid_input');
  const live=require('node:fs').readFileSync(require('node:path').join(
    __dirname,'../cloudflare-worker/worker.js'),'utf8');
  assert.doesNotMatch(live,/app-native\/schedule-add|SCHEDULE_ADD_SQL/);
  console.log('APP_NATIVE schedule.add D1 batch idempotency/rollback/recovery tests PASS (offline mock; not deployed)');
})().catch(e=>{console.error(e);process.exitCode=1;});
