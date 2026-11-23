#!/usr/bin/env node
// Phase124 synthetic-only security and fake native Worker tests.
// This file makes ZERO Cloudflare calls and uses no secrets or real data.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';

const require=createRequire(import.meta.url);
const gate=require('../scripts/d1-phase124-isolated-readonly-preflight.cjs');
const runner=require('../scripts/d1-phase124-isolated-native-runner.cjs');
await gate.selfTest();
await runner.selfTest();

const worker=await import(pathToFileURL(resolve('d1-staging/phase124/isolated-native-worker.mjs')));
const key='SYN_P124_'.padEnd(50,'X');
const marker='ZS_PHASE124_NEW_ISOLATED_NATIVE_ONLY_20261123';
assert.equal(worker.MARKER,marker);
const state={version:0,guard:[],audit:[]};
let bookmarkVersion=0;
class FakeSession{
  constructor(db,bookmark) {
    assert.ok(bookmark==='first-primary'||
      /^SYN-P124-BOOKMARK-\d+$/.test(bookmark),'FAKE_BOOKMARK_INVALID');
    this.db=db;
    this.at=bookmarkVersion;
  }
  prepare(sql) {
    return {
      sql,params:[],
      bind(...params) {return {...this,params};},
      first: async()=>{
        if(sql.startsWith('SELECT version'))return {version:state.version};
        if(sql.startsWith('SELECT COUNT(*)')&&sql.includes('p124_audit'))
          return {n:state.audit.length};
        if(sql.startsWith('SELECT COUNT(*)')&&sql.includes('p124_guard'))
          return {n:state.guard.length};
        throw Error('SYN_UNEXPECTED_READ_SQL');
      }
    };
  }
  async batch(stmts) {
    assert.equal(stmts.length,3,'SYN_BATCH_BOUNDARY');
    const previous=JSON.parse(JSON.stringify(state));
    try{
      assert.match(stmts[0].sql,/^UPDATE p124_state/);
      const changed=state.version===0?1:0;
      if(changed)state.version++;
      assert.match(stmts[1].sql,/^INSERT INTO p124_guard/);
      if(stmts[1].sql.includes("'SYN-P124-FAULT'")||changed!==1)
        throw Error('SYN_SQLITE_CHECK_ROLLBACK');
      state.guard.push({op:'SYN-P124-NATIVE-CAS-ONE',changed:1});
      assert.match(stmts[2].sql,/^INSERT INTO p124_audit/);
      state.audit.push({op:'SYN-P124-NATIVE-CAS-ONE',version:state.version});
      bookmarkVersion=state.version;
      return [{success:true},{success:true},{success:true}];
    }catch(e){
      Object.assign(state,previous);
      throw e;
    }
  }
  getBookmark(){return 'SYN-P124-BOOKMARK-'+String(bookmarkVersion);}
}
const db={
  prepare(sql){return new FakeSession(this,'first-primary').prepare(sql);},
  async batch(stmts){return new FakeSession(this,'first-primary').batch(stmts);},
  withSession(bookmark){return new FakeSession(this,bookmark);}
};
const env={P124_SYN_PROBE_MODE:'SYN_P124_FICTIONAL_D1_ONLY',
  P124_RUN_DB:db,P124_RUN_PROBE_KEY:key};
function make(method,route,token=key) {
  return new Request('https://new.fixture.invalid'+route,{
    method,headers:{'x-zs-p124-probe':token}
  });
}
async function send(method,route,token=key){
  const res=await worker.default.fetch(make(method,route,token),env);
  let value=null;try{value=await res.json();}catch{}
  return {status:res.status,value};
}
assert.equal((await send('GET','/__p124/read','invalid')).status,503);
assert.equal((await send('GET','/api/member/status')).status,503);
assert.equal((await send('GET','/__p124/read?bookmark=../../etc')).status,503);
let v=await send('GET','/__p124/read');
assert.equal(v.status,200);
assert.equal(v.value.version,0);
assert.equal(v.value.writeAllowed,false);
assert.equal(v.value.retryAllowed,false);
let f=await send('POST','/__p124/fault');
assert.equal(f.status,409);
assert.equal(state.version,0);
assert.equal(state.audit.length,0);
assert.equal(state.guard.length,0);
const race=await Promise.all(Array.from({length:8},()=>send('POST','/__p124/cas')));
assert.equal(race.filter(x=>x.status===200).length,1);
assert.equal(race.filter(x=>x.status===409).length,7);
assert.deepEqual(state,{version:1,
  guard:[{op:'SYN-P124-NATIVE-CAS-ONE',changed:1}],
  audit:[{op:'SYN-P124-NATIVE-CAS-ONE',version:1}]});
v=await send('GET','/__p124/read');
assert.equal(v.status,200);
assert.equal(v.value.version,1);
assert.equal(v.value.auditCount,1);
assert.equal(v.value.guardCount,1);
assert.equal(v.value.writeAllowed,false);
const bookmark=v.value.bookmark;
assert.equal((await send('GET','/__p124/read?bookmark='+bookmark)).value.version,1);
assert.equal((await send('POST','/__p124/cas')).status,409);
assert.equal(state.version,1);
// Safety static gate: never deploy from pull_request or push.
const yml=readFileSync(resolve('.github/workflows/d1-phase124-new-isolated-native.yml'),'utf8');
assert.match(yml,/workflow_dispatch:/);
assert.match(yml,/github\.event_name == 'workflow_dispatch'/);
assert.match(yml,/D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN/);
assert.match(yml,/D1_PHASE124_NATIVE_ENABLED/);
assert.match(yml,/D1_PHASE124_ROUTES_CONFIRMED_EMPTY/);
const legacy=['d1-phase95-individual-admin-gate.yml',
  'd1-phase96-one-worker-native-cron.yml','d1-phase97-postdeploy-readonly.yml',
  'd1-phase98-resume-and-cleanup.yml','d1-phase99-postdelete-recovery.yml'];
for(const name of legacy){
  const source=readFileSync(resolve('.github/workflows',name),'utf8');
  assert.match(source,/if:\s*\$\{\{ false \}\}/);
}
console.log('SYN_P124_FAKE_NATIVE_BATCH_ROLLBACK_8_CAS_BOOKMARK_PASS');
console.log('SYN_P124_NO_REAL_API_ROUTES_NO_EXTERNAL_NETWORK_PASS');
console.log('SYN_P124_MANUAL_ONLY_NEW_SCOPED_SECRET_AND_RETIRED_WORKFLOW_GUARDS_PASS');
