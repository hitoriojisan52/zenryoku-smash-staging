'use strict';
/** Phase88: run actual GAS functions in a sandboxed fictional VM, not a mock of matchLoad_. */
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {compileActualGAS,fakeSpreadsheet}=require('../d1-staging/phase88/actual-gas-matchload-offline.cjs');
const {fictionalRows,inspectFictionalRevision}=require('../d1-staging/phase87/fictional-match-utf16-sha.cjs');

const PID='SYN-P88';
const REV='SYN-REV';
const GAS=compileActualGAS();
const hash=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');

function fake(rows,session=[PID,REV,1,1,'SYN-TIME']){
 const tab=rows.map(r=>[
   r.revision_id,r.practice_id,r.stage,r.state_json_chunk,
   r.sha256,r.operation_id,r.created_at_raw,r.chunk_index,r.chunk_total,
 ]);
 return fakeSpreadsheet({'試合セッション':session?[session]:[], '試合版管理':tab});
}
function outcome(ss) {
 try { return {ok:true,value:GAS.load(ss,PID)}; }
 catch(e) {return {ok:false,code:e.code||e.message};}
}
function shouldBlock(rows,session=undefined) {
 const actual=outcome(fake(rows,session));
 assert.equal(actual.ok,false,'actual GAS unexpectedly accepted corrupt archive');
 assert.equal(actual.code,'STORAGE_INCOMPLETE',actual.code);
}
function run(){
 assert.equal(GAS.compiledActualFunctions,true);
 assert.equal(GAS.real_go,false);
 assert.equal(GAS.maxChunkChars,30000);
 assert.equal(GAS.maxChunks,30);

 // Exactly the same UTF-16 slice boundary: high and low surrogate straddle
 // the boundary. Joining full JSON before hashing must match real GAS.
 const json=JSON.stringify({payload:'x'.repeat(29987)+'😀'});
 const original=fictionalRows(json,PID,REV);
 assert.equal(original.length,2);
 assert.equal(original[0].state_json_chunk.length,30000);
 assert.equal(GAS.hash(json),hash(json));
 const good=outcome(fake(original));
 assert(good.ok,good.code);
 assert.equal(JSON.stringify(good.value),json);
 const candidate=inspectFictionalRevision({
   practiceId:PID,activeRevisionId:REV,rows:original,originalJson:json
 });
 assert.equal(candidate.real_go,false);
 assert(!candidate.findings.includes('SHA256_MISMATCH'));

 // Historical 7-column single revision (no chunkIndex / chunkTotal) is
 // explicitly supported by current matchLoad_. Do not ban it in new code.
 const legacy=JSON.stringify({state:'legacy-synthetic'});
 const old7=[REV,PID,'ready',legacy,hash(legacy),'SYN-OP','SYN-TIME'];
 const legacySheet=fakeSpreadsheet({
   '試合セッション':[[PID,REV,1,1,'SYN-TIME']],
   '試合版管理':[old7],
 });
 assert.equal(JSON.stringify(GAS.load(legacySheet,PID)),legacy);

 // A ready revision must have exact count, stage, practice, SHA and JSON.
 let bad=structuredClone(original);
 bad[0].sha256='0'.repeat(64);
 shouldBlock(bad);
 bad=structuredClone(original);
 bad[1].state_json_chunk=bad[1].state_json_chunk.replace('😀','X');
 shouldBlock(bad);
 bad=structuredClone(original);
 bad[1].stage='staging';
 shouldBlock(bad);
 bad=structuredClone(original);
 bad[1].practice_id='SYN-OTHER';
 shouldBlock(bad);
 bad=structuredClone(original);
 bad[1].chunk_index=1;
 shouldBlock(bad);
 bad=structuredClone(original);
 bad.pop();
 shouldBlock(bad);
 bad=structuredClone(original);
 bad[0].chunk_total=31;
 shouldBlock(bad);
 assert.equal(outcome(fake(original,[PID,'SYN-MISSING',1,1,'SYN-TIME'])).code,
              'STORAGE_INCOMPLETE');

 const malformed='{"bad":}';
 const broken=fictionalRows(malformed,PID,REV);
 shouldBlock(broken);
 const duplicateSessions=fakeSpreadsheet({
   '試合セッション':[[PID,REV,1,1,'SYN-TIME'],[PID,REV,1,1,'SYN-TIME']],
   '試合版管理':original.map(r=>[
     r.revision_id,r.practice_id,r.stage,r.state_json_chunk,
     r.sha256,r.operation_id,r.created_at_raw,r.chunk_index,r.chunk_total
   ]),
 });
 assert.equal(outcome(duplicateSessions).code,'STORAGE_INCOMPLETE');

 // Important *actual* GAS behavior: str_(row[3]).trim() is applied to
 // each chunk at load. A chunk boundary at an unescaped space inside a
 // JSON string loses that space and fails SHA even with a correct digest.
 // New candidate retains bytes, so this is a compatibility gap, NOT a
 // reason to silently relax GAS safeguards or "repair" historical SHA.
 const whitespaceJson=JSON.stringify({payload:'x'.repeat(29987)+' '+'z'});
 const spaced=fictionalRows(whitespaceJson,PID,REV);
 assert.equal(spaced[0].state_json_chunk.endsWith(' '),true);
 const candidateWithSpace=inspectFictionalRevision({
   practiceId:PID,activeRevisionId:REV,rows:spaced,originalJson:whitespaceJson
 });
 assert(!candidateWithSpace.findings.includes('SHA256_MISMATCH'));
 assert.equal(outcome(fake(spaced)).code,'STORAGE_INCOMPLETE');

 assert.throws(()=>GAS.load(fake(original),'REAL-ID'),/FICTIONAL_ONLY/);
 console.log('PHASE88_ACTUAL_GAS_MATCHLOAD_VM_30000_UTF16_SURROGATE_SHA_PASS');
 console.log('PHASE88_GAS_SEVEN_COLUMN_LEGACY_STAGE_COUNT_AUDIT_NO_GO_PASS');
 console.log('PHASE88_GAS_CHUNK_BOUNDARY_WHITESPACE_TRIM_DIVERGENCE_DETECTED');
 console.log('PHASE88_NO_REAL_SHEETS_D1_GAS_WORKER_OR_PRODUCTION');
}
run();
