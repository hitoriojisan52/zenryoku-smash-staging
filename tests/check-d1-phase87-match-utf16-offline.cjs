'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../gas-staging/コード.gs'),'utf8');
const model=require('../d1-staging/phase87/fictional-match-utf16-sha.cjs');

function check(rows,originalJson) {
 return model.inspectFictionalRevision({
   practiceId:'SYN-P87',activeRevisionId:'SYN-REV',rows,originalJson
 });
}
function finding(result,name) {assert(result.findings.includes(name),name+' absent');}
function run(){
 for(const marker of [
   'var MATCH_CHUNK_CHARS = 30000;',
   'var MATCH_MAX_CHUNKS = 30;',
   'function matchHash_(txt){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,txt)',
   'for(var n=0;n<json.length;n+=MATCH_CHUNK_CHARS)chunks.push(json.slice(n,n+MATCH_CHUNK_CHARS));',
   "if(matchHash_(json)!==str_(versions[0][4]))",
   "if(matchHash_(readback)!==sha)",
   "if(str_(row[1])!==practiceId||str_(row[2])!=='ready'||",
 ]) assert(source.includes(marker),'GAS code drift: '+marker);
 assert.equal(model.MAX_CHARS,30000);
 assert.equal(model.MAX_CHUNKS,30);

 // 12 UTF-16 units of prefix, then 29,987 x's put the emoji's high
 // surrogate at index 29,999 and low surrogate in the next GAS chunk.
 const value=JSON.stringify({payload:'x'.repeat(29987)+'😀'});
 const rows=model.fictionalRows(value,'SYN-P87');
 assert.equal(rows.length,2);
 assert.equal(rows[0].state_json_chunk.length,30000);
 assert.equal(rows[0].state_json_chunk.charCodeAt(29999)>=0xD800,true);
 assert.equal(rows[1].state_json_chunk.charCodeAt(0)>=0xDC00,true);
 assert.equal(rows.map(r=>r.state_json_chunk).join(''),value);
 assert.equal(rows[0].sha256,crypto.createHash('sha256').update(value,'utf8').digest('hex'));
 const clean=check(rows,value);
 assert.equal(clean.chunk_count,2);
 assert.equal(clean.real_go,false);
 assert.equal(clean.restore_go,false);
 assert.equal(clean.delete_go,false);
 assert.equal(clean.pii_access,false);
 assert(!clean.findings.includes('SHA256_MISMATCH'));
 assert(!clean.findings.includes('ORIGINAL_UTF16_CODE_UNITS_DIFFER'));

 // Hashing separately in UTF-8 would replace the split surrogate halves.
 const wrongHash=crypto.createHash('sha256').update(rows[0].state_json_chunk,'utf8')
  .update(rows[1].state_json_chunk,'utf8').digest('hex');
 assert.notEqual(rows[0].sha256,wrongHash);

 let corrupt=structuredClone(rows);
 corrupt[0].sha256='0'.repeat(64);
 finding(check(corrupt,value),'HASH_METADATA_INVALID');

 corrupt=structuredClone(rows);
 corrupt.forEach(r=>r.sha256='0'.repeat(64));
 finding(check(corrupt,value),'SHA256_MISMATCH');

 corrupt=structuredClone(rows);
 corrupt[1].state_json_chunk='x'+corrupt[1].state_json_chunk.slice(1);
 finding(check(corrupt,value),'SHA256_MISMATCH');

 corrupt=structuredClone(rows);
 corrupt.pop();
 finding(check(corrupt,value),'CHUNK_COUNT_INCONSISTENT');

 corrupt=structuredClone(rows);
 corrupt[1].chunk_index=1;
 finding(check(corrupt,value),'CHUNK_INDEX_INVALID');

 corrupt=structuredClone(rows);
 corrupt[1].stage='staging';
 finding(check(corrupt,value),'REVISION_OWNER_STAGE_OR_OPERATION_INVALID');

 corrupt=structuredClone(rows);
 corrupt[1].practice_id='SYN-WRONG';
 finding(check(corrupt,value),'REVISION_OWNER_STAGE_OR_OPERATION_INVALID');

 corrupt=structuredClone(rows);
 corrupt[0].chunk_total=3;
 finding(check(corrupt,value),'CHUNK_COUNT_INCONSISTENT');

 corrupt=structuredClone(rows);
 corrupt[0].state_json_chunk='BAD'+corrupt[0].state_json_chunk;
 finding(check(corrupt,value),'UTF16_BOUNDARY_OR_CHUNK_LENGTH_INVALID');

 const missing=check([],value);
 finding(missing,'ACTIVE_REVISION_NOT_FOUND');
 assert.equal(missing.real_go,false);

 // Re-serializing normalized or semantically identical JSON loses bytes.
 const exact=JSON.stringify({message:'é'});
 const unicodeVariant=JSON.stringify({message:'e\u0301'});
 const unicodeRows=model.fictionalRows(unicodeVariant,'SYN-P87');
 finding(check(unicodeRows,exact),'ORIGINAL_UTF16_CODE_UNITS_DIFFER');

 const invalid=model.fictionalRows('{"broken":}','SYN-P87');
 finding(check(invalid),'JSON_ORIGINAL_DECODE_FAILURE');

 const data=String(clean);
 assert(!data.includes(value.slice(0,48)));
 assert.throws(()=>model.inspectFictionalRevision({
   practiceId:'REAL-P',activeRevisionId:'SYN-REV',rows:[]}),/FICTIONAL_ONLY/);

 console.log('PHASE87_GAS_30000_UTF16_SPLIT_SURROGATE_SHA256_PASS');
 console.log('PHASE87_SHA_TAMPER_STAGE_INDEX_REVISION_AND_JSON_NO_GO_PASS');
 console.log('PHASE87_ORIGINAL_UNICODE_CODEUNIT_EQUALITY_AND_REAL_GO_FALSE_PASS');
}
run();
