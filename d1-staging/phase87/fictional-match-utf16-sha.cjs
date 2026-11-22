'use strict';
/**
 * Phase87: fictional-only, pure JS READ ONLY match revision content checks.
 * ECMAScript .length/.slice operate on UTF-16 code units, as in current GAS.
 * This does not read Google Sheets, Cloudflare D1 or actual user content.
 */
const crypto = require('node:crypto');
const MAX_CHARS = 30000;
const MAX_CHUNKS = 30;
const SHA = /^[a-f0-9]{64}$/i;
const sha256 = txt => crypto.createHash('sha256').update(txt, 'utf8').digest('hex');

function fictionalRows(json, pid, revision='SYN-REV') {
  if (typeof json !== 'string' || !pid.startsWith('SYN-')) throw Error('FICTIONAL_ONLY');
  const parts = [];
  for (let i=0;i<json.length;i+=MAX_CHARS) parts.push(json.slice(i,i+MAX_CHARS));
  if (!parts.length) parts.push('');
  const hash = sha256(json);
  return parts.map((part,i)=>({
    revision_id:revision, practice_id:pid, stage:'ready',
    state_json_chunk:part, sha256:hash, operation_id:'SYN-OP',
    created_at_raw:'SYN-TIME', chunk_index:i+1, chunk_total:parts.length
  }));
}

function inspectFictionalRevision({practiceId, activeRevisionId, rows, originalJson}) {
  if (typeof practiceId !== 'string' || !practiceId.startsWith('SYN-') ||
      typeof activeRevisionId !== 'string' || !activeRevisionId.startsWith('SYN-') ||
      !Array.isArray(rows) || (originalJson !== undefined && typeof originalJson !== 'string')) {
    throw Error('FICTIONAL_ONLY');
  }
  const issues = new Set();
  const all = rows.filter(r=>r && r.revision_id===activeRevisionId);
  if (!all.length) issues.add('ACTIVE_REVISION_NOT_FOUND');
  const declared = new Set(all.map(r=>r.chunk_total));
  if (declared.size !== 1 || [...declared].some(x=>!Number.isInteger(x)||x<1||x>MAX_CHUNKS) ||
      all.length!==[...declared][0]) issues.add('CHUNK_COUNT_INCONSISTENT');
  const indices = all.map(r=>r.chunk_index);
  if (new Set(indices).size!==indices.length ||
      indices.some(i=>!Number.isInteger(i)||i<1||i>MAX_CHUNKS) ||
      indices.length && !indices.every(i=>i<=[...declared][0])) {
    issues.add('CHUNK_INDEX_INVALID');
  }
  const ordered=all.slice().sort((a,b)=>a.chunk_index-b.chunk_index);
  if (!ordered.every((r,i)=>r.chunk_index===i+1)) issues.add('CHUNK_SEQUENCE_INCOMPLETE');
  const hashes=new Set(all.map(r=>r.sha256));
  if (hashes.size!==1 || [...hashes].some(x=>typeof x!=='string'||!SHA.test(x)))
    issues.add('HASH_METADATA_INVALID');
  if (all.some(r=>r.practice_id!==practiceId || r.stage!=='ready' ||
     typeof r.operation_id!=='string' || !r.operation_id.startsWith('SYN-')))
    issues.add('REVISION_OWNER_STAGE_OR_OPERATION_INVALID');
  if (all.some((r,i)=>typeof r.state_json_chunk!=='string' ||
       r.state_json_chunk.length>MAX_CHARS ||
       (r.chunk_index!==all.length && r.state_json_chunk.length!==MAX_CHARS)))
    issues.add('UTF16_BOUNDARY_OR_CHUNK_LENGTH_INVALID');
  if (ordered.length && !issues.has('CHUNK_SEQUENCE_INCOMPLETE') &&
      ordered.every(x=>typeof x.state_json_chunk==='string')) {
    const assembled = ordered.map(r=>r.state_json_chunk).join('');
    if (sha256(assembled)!==ordered[0].sha256) issues.add('SHA256_MISMATCH');
    if (originalJson !== undefined && assembled!==originalJson)
      issues.add('ORIGINAL_UTF16_CODE_UNITS_DIFFER');
    try { JSON.parse(assembled); } catch (_) { issues.add('JSON_ORIGINAL_DECODE_FAILURE'); }
  }
  // A matching synthetic hash is never a proof of GAS's actual values or
  // authoritative restored match progress, nor of atomic audit/PII controls.
  issues.add('REAL_GAS_SHA46_AND_SOURCE_ORDER_UNVERIFIED');
  issues.add('D1_ATOMIC_MATCH_AUDIT_UNVERIFIED');
  return {
    fictional_only:true, read_only:true, real_go:false, restore_go:false,
    delete_go:false, pii_access:false, chunk_count:all.length,
    findings:[...issues].sort()
  };
}
module.exports = {MAX_CHARS,MAX_CHUNKS,fictionalRows,inspectFictionalRevision};
