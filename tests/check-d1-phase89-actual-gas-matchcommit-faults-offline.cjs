'use strict';
/** Actual GAS matchCommit_ executes inside a fictional in-process spreadsheet VM. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {fixture,ACTUAL_COMMIT,hash}=require('../d1-staging/phase89/actual-gas-matchcommit-failure-vm.cjs');
const {compileActualGAS}=require('../d1-staging/phase88/actual-gas-matchload-offline.cjs');
const PID='SYN-P89';
const NEW_REV='RV-SYN-NEW-REV';

function run(){
 const gas=fs.readFileSync(path.join(__dirname,'../gas-staging/コード.gs'),'utf8');
 assert(gas.includes(ACTUAL_COMMIT.trim()));
 assert(ACTUAL_COMMIT.includes("revisions.getRange(r,1,staged.length,9).setValues(staged);"));
 assert(ACTUAL_COMMIT.includes("revisions.getRange(r,3,chunks.length,1).setValues("));
 assert(ACTUAL_COMMIT.includes("sh.getRange(pointer.row,2).setValue(rev);"));
 assert(ACTUAL_COMMIT.includes("catch(err){console.error('match audit append failed; committed revision="));
 const values=['SYN-OLD'];
 const base=fixture();
 const start=base.snapshot();
 assert.equal(start['試合セッション'][0][1],'SYN-OLD-REV');
 assert.equal(start['試合操作履歴'].length,1);
 const done=base.commit();
 assert.equal(done.ok,true);
 const updated=base.snapshot();
 assert.equal(updated['試合セッション'][0][1],NEW_REV);
 assert.equal(updated['試合版管理'].length,2);
 assert.equal(updated['試合版管理'][1][2],'ready');
 assert.equal(updated['試合操作履歴'].length,2);
 assert.equal(updated['試合操作履歴'][1][0],'SYN-OP');
 assert.equal(updated['試合操作履歴'][1][6],NEW_REV);
 assert.deepEqual(base.report().steps,[
   'staging-write','after-staging-flush','readback','ready-write',
   'after-ready-flush','session-metadata-write','before-pointer-flush',
   'pointer-write','after-pointer-flush','audit-append',
 ]);
 assert.equal(base.report().real_go,false);
 assert.equal(base.report().pii_access,false);
 const gasLoader=compileActualGAS();
 const loaded=gasLoader.load({
  getSheetByName(name) {
   const values=updated[name];
   return {getLastRow:()=>1+values.length,getRange:(row,col,n,width)=>({
     getValues:()=>values.slice(row-2,row-2+n).map(v=>v.slice(col-1,col-1+width))
   })};
  }
 },PID);
 assert.equal(loaded.payload,'SYN-NEW');

 const failedBeforePointer=[
   'staging-write','after-staging-flush','readback','ready-write',
   'after-ready-flush','session-metadata-write','before-pointer-flush','pointer-write'
 ];
 for(const step of failedBeforePointer){
   const x=fixture({failure:step});
   const res=x.commit();
   assert.equal(res.ok,false,step);
   assert.equal(res.code,step);
   assert.equal(x.report().active_revision,'SYN-OLD-REV',step);
   assert.equal(x.report().audit_count,1,step);
   assert.equal(x.report().real_go,false);
   if(step==='staging-write') assert.equal(x.snapshot()['試合版管理'].length,1);
   if(step==='after-staging-flush'||step==='readback'||step==='ready-write')
      assert.equal(x.report().staged_count,1);
   if(step==='after-ready-flush'||step==='before-pointer-flush'||step==='pointer-write')
      assert.equal(x.report().ready_count,2);
 }

 // A late flush error leaves the *new* pointer in GAS with no audit.
 const late=fixture({failure:'after-pointer-flush'});
 assert.equal(late.commit().ok,false);
 assert.equal(late.report().active_revision,NEW_REV);
 assert.equal(late.report().audit_count,1);

 // Audit append errors are swallowed by real GAS; caller sees success.
 const audit=fixture({failure:'audit-append'});
 const a=audit.commit();
 assert.equal(a.ok,true);
 assert.equal(audit.report().active_revision,NEW_REV);
 assert.equal(audit.report().audit_count,1);
 assert.equal(audit.report().error_logged,true);
 assert.equal(audit.report().real_go,false);

 // No existing session uses appendRow as its commit marker.
 const first=fixture({existing:false});
 assert.equal(first.commit().ok,true);
 assert.equal(first.report().active_revision,NEW_REV);
 assert.equal(first.report().audit_count,1);
 const firstFail=fixture({existing:false,failure:'session-append'});
 assert.equal(firstFail.commit().ok,false);
 assert.equal(firstFail.report().active_revision,null);
 assert.equal(firstFail.report().ready_count,1);
 assert.equal(firstFail.report().audit_count,0);

 // A SHA-perfect original JSON can be rejected by the GAS *commit* readback
 // because str_ trims each Sheets cell independently at 30000 UTF16 units.
 const state={sessionVersion:2,settingsVersion:1,payload:'SYN-'};
 const prefix=JSON.stringify(state).indexOf('SYN-')+4;
 const n=30000-prefix-1;
 assert(n>0);
 state.payload='SYN-'+'x'.repeat(n)+' '+'z';
 const full=JSON.stringify(state);
 assert.equal(full.slice(0,30000).endsWith(' '),true);
 const blank=fixture();
 assert.equal(blank.commit(state).code,'STORAGE_INCOMPLETE');
 assert.equal(blank.report().active_revision,'SYN-OLD-REV');
 assert.equal(blank.report().staged_count,2); // two 30000-unit chunks were staged
 assert.equal(blank.report().audit_count,1);
 assert.equal(hash(full),compileActualGAS().hash(full));

 // Too large rejects BEFORE writing; must preserve old active revision.
 const large=fixture();
 const huge={sessionVersion:2,settingsVersion:1,payload:'SYN-'+'x'.repeat(30000*30+10)};
 const limit=large.commit(huge);
 assert.equal(limit.ok,false);
 assert.equal(limit.code,'STORAGE_LIMIT');
 assert.equal(large.report().active_revision,'SYN-OLD-REV');
 assert.equal(large.snapshot()['試合版管理'].length,1);
 assert.equal(large.report().audit_count,1);

 // Direct matchCommit_ is not the outer idempotency/role gate. Never infer
 // from this unit that actual endpoints accept duplicate user operation IDs.
 assert.equal(typeof ACTUAL_COMMIT,'string');
 assert(!String(base.report()).includes('SYN-OP'));
 console.log('PHASE89_ACTUAL_GAS_COMMIT_ORDER_AND_OLD_REVISION_PRESERVATION_PASS');
 console.log('PHASE89_SYNTHETIC_EIGHT_EARLY_FAILURE_AND_NEW_SESSION_PASS');
 console.log('PHASE89_GAS_LATE_POINTER_AND_SWALLOWED_AUDIT_FAILURE_DETECTED');
 console.log('PHASE89_GAS_UTF16_TRIM_READBACK_AND_CHUNK_LIMIT_NO_GO_PASS');
 console.log('PHASE89_NO_REAL_GAS_D1_WORKER_LINE_DRIVE_OR_PRODUCTION');
}
run();
