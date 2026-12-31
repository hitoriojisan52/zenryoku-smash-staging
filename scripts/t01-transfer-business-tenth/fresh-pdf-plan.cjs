'use strict';
// Pure single fresh operation; no network or mutation. All original PDF bytes,
// expected version and route order remain identical to the fixed semantic case.
const {createHash}=require('node:crypto'),{fixedPlan}=require('../../candidate/scripts/t01-transfer-plan.cjs');
const fail=x=>{throw Error('T01_SMOKE_FRESH_'+x+'_NO_RETRY')},hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function freshPdfBase(scope,fixtures){
 const suffix=scope.operationSuffix??'r10';if(!['r10','r11'].includes(suffix))fail('GENERATION');
 const p=fixedPlan(scope,fixtures),oldId=scope.fixtureId+'-pdf-max-save',freshId=oldId+'-'+suffix,a=p.actions[0];
 if(a.name!=='pdf-max-save'||a.final.body.operationId!==oldId||a.final.body.uploadId!==oldId||a.prepare[0].body.uploadId!==oldId||p.actions[1].name!=='pdf-max-read')fail('PLAN');
 const replace=x=>typeof x==='string'?x===oldId?freshId:x:Array.isArray(x)?x.map(replace):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,replace(v)])):x;
 const next=replace(a);if(next.final.body.operationId!==freshId||next.final.body.uploadId!==freshId||next.prepare.some(x=>x.body.uploadId!==freshId)||JSON.stringify(next).includes('"'+oldId+'"'))fail('OPERATION');
 p.actions[0]=next;return p;
}
function snapshotDigest(u,f){return hash([[u.upload_id,u.actor_member_id,u.target_id,u.purpose,u.expected_version,u.manifest_hash,u.created_at,u.expires_at,'open'],[f.upload_id,f.file_no,f.kind,f.size_bytes,f.expected_hash,f.chunk_count]]);}
function removeSnapshot(rows,baseline,state){
 const old=baseline?.uploadId;if(typeof old!=='string'||!['open','expired'].includes(state)||!rows||!Array.isArray(rows.uploads)||!Array.isArray(rows.uploadFiles))fail('SNAPSHOT');
 const sets=rows.uploads.filter(x=>x.upload_id===old),files=rows.uploadFiles.filter(x=>x.upload_id===old);
 if(sets.length!==1||files.length!==1||sets[0].state!==state||snapshotDigest(sets[0],files[0])!==baseline.snapshotDigest||['uploadChunks','uploadProofs','uploadSeals'].some(k=>!Array.isArray(rows[k])||rows[k].some(x=>x.upload_id===old)))fail('OLD_PRESERVATION');
 return {...rows,uploads:rows.uploads.filter(x=>x.upload_id!==old),uploadFiles:rows.uploadFiles.filter(x=>x.upload_id!==old)};
}
function projectSnapshot(rows,baseline,state){const former=removeSnapshot(rows,baseline,"expired");if(baseline.tenthUploadId===undefined)return removeSnapshot(former,{uploadId:baseline.ninthUploadId,snapshotDigest:baseline.ninthSnapshotDigest},state);const ninth=removeSnapshot(former,{uploadId:baseline.ninthUploadId,snapshotDigest:baseline.ninthSnapshotDigest},"expired");return removeSnapshot(ninth,{uploadId:baseline.tenthUploadId,snapshotDigest:baseline.tenthSnapshotDigest},state);}
module.exports={freshPdfBase,snapshotDigest,projectSnapshot};
