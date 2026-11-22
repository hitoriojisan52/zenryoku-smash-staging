#!/usr/bin/env node
// Phase52 SYNTHETIC OFFLINE only. No Cloudflare, real HTTP, LINE or real money.
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createPhase50OfflineAuditBff} from '../d1-staging/phase50/bff-audit-fence-offline.mjs';

const root=resolve(import.meta.dirname,'..');
const app=readFileSync(join(root,'d1-staging/migrations/0002_business_skeleton.sql'),'utf8');
const schema=readFileSync(join(root,'d1-staging/phase51/single-d1-authority-candidate.sql'),'utf8');
const queries=JSON.parse(readFileSync(join(root,'d1-staging/phase51/single-d1-review-queries.json'),'utf8'));
const origin='https://audit.fixture.invalid';
const key='PHASE52_FAKE_HMAC_SECRET_NOT_DEPLOYABLE_123456';
const subject='U'+'a'.repeat(32),subject2='U'+'b'.repeat(32);
const member='MEMBER_FAKE_52_01',other='MEMBER_FAKE_52_02';
const actor='ACTOR_FAKE_52_00001',epoch='EPOCH_FAKE_52_00001',sessionId='SESSION_FAKE_52_00001';
const cookie='S'.repeat(43),browser='B'.repeat(43),csrf='C'.repeat(43);
const sha=s=>createHash('sha256').update(s).digest('hex');
const h=s=>createHmac('sha256',key).update(s).digest('hex');
const scope=h('scope\n'+subject+'\nsetup.opening');
const binding=h('binding\n'+subject+'\n'+actor+'\n'+epoch);
const sessionHash=h('session\n'+sessionId);
const cookieHash=sha(cookie),browserHash=sha(browser),csrfHash=sha(csrf);
const caseRef='CASE_FAKE_PHASE52_CASE01',inspectionRef='INSPECT_FAKE_PHASE52_REC0001';

function fixture(file){
  let db=new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL');
  db.exec(app);db.exec(schema);
  const ins=db.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)');
  ins.run(member,'架空管理者甲',subject,1,1);
  ins.run(other,'架空管理者乙',subject2,1,1);
  db.prepare('INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)').run(member,scope,binding,1,'active');
  db.prepare('INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)').run(other,'a'.repeat(64),'b'.repeat(64),1,'active');
  db.prepare('INSERT INTO p51_bff_session(session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)').run(
    sessionHash,cookieHash,member,scope,browserHash,csrfHash,1,2000);
  db.prepare('INSERT INTO p51_manual_case VALUES(?,?,?,?,?,?,?)').run(
    caseRef,scope,'setup.opening',binding,1,'manual_review',900);
  const params=(ref=inspectionRef)=>({
    inspection_ref:ref,case_ref:caseRef,scope,operation:'setup.opening',
    binding,revision:1,session_hash:sessionHash,cookie_hash:cookieHash,
    browser_hash:browserHash,csrf_hash:csrfHash,finding:'unresolved',now:1000
  });
  const insert=()=>db.prepare(queries.insertInspection).run(params()).changes;
  let before=()=>{},after=()=>{},now=1000;
  const store={
    atomicAuthorityFence:true,
    async acknowledgeAtomic(fields){
      before();
      const p={inspection_ref:fields.inspectionRef,case_ref:fields.caseRef,
        scope:fields.scope,operation:fields.operation,binding:fields.binding,
        revision:fields.revision,session_hash:fields.sessionHash,
        cookie_hash:fields.cookieHash,browser_hash:fields.browserHash,
        csrf_hash:fields.csrfHash,now:fields.now};
      const result=db.prepare(queries.acknowledgeInspection).run(p);
      const event=db.prepare('SELECT count(*) AS n FROM p51_inspection_event WHERE inspection_ref=?').get(fields.inspectionRef);
      after();
      return {changed:result.changes,auditInserted:result.changes===1&&event.n===1?1:0};
    }
  };
  const bff=createPhase50OfflineAuditBff({
    offlineOnly:true,origin,hmacKey:key,authorityBoundary:'same-atomic-fixture',
    now:()=>now,store,
    async verifySession({sessionToken,browserToken}){
      const query='SELECT m.line_user_id,s.expires_at,s.revoked_at,s.csrf_hash FROM p51_bff_session s JOIN members m ON m.member_id=s.member_id WHERE s.cookie_hash=? AND s.browser_hash=?';
      const row=db.prepare(query).get(sha(sessionToken),sha(browserToken));
      return row?{subject:row.line_user_id,sessionId,expiresAt:row.expires_at,
        revoked:row.revoked_at!==null,csrfHash:row.csrf_hash}:null;
    },
    async authorize({subject:who,operation}){
      if(operation!=='setup.opening')return null;
      const query='SELECT m.active,m.is_admin,f.status,f.revision,f.owner_scope_hmac,f.actor_binding_hmac FROM members m JOIN p51_authority_fence f ON f.member_id=m.member_id WHERE m.line_user_id=?';
      const row=db.prepare(query).get(who);
      if(!row||row.owner_scope_hmac!==scope||row.actor_binding_hmac!==binding)return null;
      return {allowed:row.active===1&&row.is_admin===1&&row.status==='active',
        actorKey:actor,epoch,role:row.is_admin===1?'admin':'member',
        revision:row.revision,authoritySource:'same-atomic-fixture'};
    }
  });
  const makeRequest=(over={})=>{
    const headers=new Headers({origin,'sec-fetch-site':'same-origin',
      'content-type':'application/json','x-csrf-token':csrf,
      cookie:'__Host-zs_p45_browser='+browser+'; __Host-zs_p45_session='+cookie});
    for(const [k,v] of Object.entries(over.headers||{})){
      if(v===null)headers.delete(k);else headers.set(k,v);
    }
    const body=over.body??{operation:'setup.opening',caseRef,inspectionRef,confirm:true};
    return new Request(over.url??origin+'/api/audit/manual/acknowledge',
      {method:'POST',headers,body:JSON.stringify(body)});
  };
  const post=async(over={})=>{
    const response=await bff.acknowledge(makeRequest(over));
    assert.equal(response.headers.get('cache-control'),'no-store');
    const raw=await response.text();
    for(const sensitive of [subject,cookie,browser,csrf,sessionHash,
      'amountYen','openingDate','operationId'])
      assert.ok(!raw.includes(sensitive),'exposed: '+sensitive);
    return {code:response.status,body:JSON.parse(raw)};
  };
  return {insert,post,
    count:()=>db.prepare('SELECT count(*) AS n FROM p51_inspection_event').get().n,
    ackAt:()=>db.prepare('SELECT acknowledged_at AS at FROM p51_inspection WHERE inspection_ref=?').get(inspectionRef)?.at??null,
    roleDown:()=>db.prepare('UPDATE members SET is_admin=0 WHERE member_id=?').run(member),
    setBefore:f=>{before=f;},setAfter:f=>{after=f;},
    reopen:()=>{db.close();db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON');},
    close:()=>db.close(),get db(){return db;},setNow:v=>{now=v;}
  };
}
const temp=mkdtempSync(join(tmpdir(),'phase52-fixture-'));
try{
  {
    const f=fixture(join(temp,'success.sqlite'));assert.equal(f.insert(),1);
    const result=await f.post();
    assert.equal(result.code,200);
    assert.deepEqual(result.body,{status:'review_recorded',writeAllowed:false,
      canRetryWrite:false,canCreateOperationId:false,
      action:'external_manual_resolution_required'});
    assert.equal(f.count(),1);assert.equal((await f.post()).code,409);
    f.reopen();assert.equal(f.count(),1);assert.equal((await f.post()).code,409);
    f.close();
  }
  {
    const f=fixture(join(temp,'deny.sqlite'));assert.equal(f.insert(),1);
    assert.equal((await f.post({headers:{origin:'https://evil.invalid'}})).code,403);
    assert.equal((await f.post({headers:{'x-csrf-token':'X'.repeat(43)}})).code,403);
    assert.equal((await f.post({headers:{cookie:null}})).code,401);
    assert.equal((await f.post({body:{operation:'setup.opening',caseRef,inspectionRef,
      confirm:true,operationId:'FORGED_OPERATION_ID_52'}})).code,400);
    assert.equal(f.count(),0);assert.equal(f.ackAt(),null);f.close();
  }
  {
    const f=fixture(join(temp,'pre_role.sqlite'));assert.equal(f.insert(),1);
    f.roleDown();
    assert.ok([401,403,409].includes((await f.post()).code));
    assert.equal(f.count(),0);assert.equal(f.ackAt(),null);f.close();
  }
  {
    const f=fixture(join(temp,'mid_role.sqlite'));assert.equal(f.insert(),1);
    f.setBefore(()=>f.roleDown());
    assert.equal((await f.post()).code,409);
    assert.equal(f.count(),0);assert.equal(f.ackAt(),null);f.close();
  }
  {
    const f=fixture(join(temp,'after_role.sqlite'));assert.equal(f.insert(),1);
    f.setAfter(()=>f.roleDown());
    assert.ok([401,403].includes((await f.post()).code));
    assert.equal(f.count(),1);assert.equal(f.ackAt(),1000);f.close();
  }
  {
    const f=fixture(join(temp,'reply_lost.sqlite'));assert.equal(f.insert(),1);
    f.setAfter(()=>{throw Error('synthetic_response_lost')});
    assert.equal((await f.post()).code,503);
    assert.equal(f.count(),1);assert.equal(f.ackAt(),1000);
    f.setAfter(()=>{});assert.equal((await f.post()).code,409);f.close();
  }
  {
    const f=fixture(join(temp,'audit_failure.sqlite'));assert.equal(f.insert(),1);
    f.db.exec("CREATE TRIGGER p52_fail_event BEFORE INSERT ON p51_inspection_event BEGIN SELECT RAISE(ABORT,'synthetic_event_failure'); END");
    assert.equal((await f.post()).code,503);
    assert.equal(f.count(),0);assert.equal(f.ackAt(),null);
    f.db.exec('DROP TRIGGER p52_fail_event');
    assert.equal((await f.post()).code,200);assert.equal(f.count(),1);f.close();
  }
  {
    const f=fixture(join(temp,'parallel.sqlite'));assert.equal(f.insert(),1);
    const outcomes=await Promise.all(Array.from({length:8},()=>f.post()));
    assert.equal(outcomes.filter(x=>x.code===200).length,1);
    assert.equal(outcomes.filter(x=>x.code===409).length,7);
    assert.equal(f.count(),1);f.close();
  }
}finally{rmSync(temp,{recursive:true,force:true});}
console.log('PHASE52_OFFLINE_BFF_SQLITE_COOKIE_CSRF_AUTHORITY_BINDING_PASS');
console.log('PHASE52_REVOKE_RACE_AUDIT_ROLLBACK_AND_UNKNOWN_REPLY_PASS');
console.log('PHASE52_EIGHT_CONCURRENT_SINGLE_WINNER_AND_RESTART_PASS');
console.log('PHASE52_NO_REAL_LINE_D1_WORKER_GAS_LIFF_OR_PRODUCTION');
