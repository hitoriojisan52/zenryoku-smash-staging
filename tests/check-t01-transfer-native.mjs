import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {prepareEntryNamespaceProof,entryNamespaceExists} from '../d1-staging/app-native/tournament-entry-namespace-proof.mjs';
execFileSync(process.execPath,['--experimental-sqlite',fileURLToPath(new URL('../scripts/generate-t01-entry-namespace-proof.cjs',import.meta.url))],{stdio:'inherit'});
import {uploadBegin,uploadChunk,uploadVerify,uploadSeal,uploadStatus,loadUploadManifest,stagedCapacityInserts,uploadCommitStatements,readSealedUploadBytes,uploadChunkBytes} from '../d1-staging/app-native/tournament-entry-upload.mjs';
import {capacityDb} from '../d1-staging/app-native/tournament-entry-originals.mjs';
const require=createRequire(import.meta.url);
const cfg=require('../scripts/t01-transfer-isolated-fixture.cjs'),fixture=require('../scripts/t01-stage-load-evidence.cjs').fixture();
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');sqlite.exec(cfg.fixtureSql('t01-fiction-abcdefghijkl','a'.repeat(40)));
const sha=b=>createHash('sha256').update(b).digest('hex'),sub='U'+'a'.repeat(32),member='U'+'b'.repeat(32),key='fictional-test-key'.repeat(3),now=new Date('2026-12-31T03:00:00Z');
const query=(s,...a)=>sqlite.prepare(s).get(...a),run=(s,...a)=>sqlite.prepare(s).run(...a),rows=(s,...a)=>sqlite.prepare(s).all(...a);
let executed=[];
const db={prepare(s){return {bind(...v){return {s,v,first:async()=>query(s,...v)??null}}}},async batch(ss){sqlite.exec('BEGIN IMMEDIATE');try{const result=ss.map(({s,v})=>{executed.push(s);if(/^\s*(?:SELECT|WITH)\b/i.test(s))return {success:true,results:rows(s,...v)};run(s,...v);return {success:true,results:[]}});sqlite.exec('COMMIT');return result}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const args=(body,extra={})=>({db,verifiedLineSubject:sub,auditHmacKey:key,body,now,...extra});
import {saveEntryTournament,readEntryTransferDocument,readEntryTournaments} from '../d1-staging/app-native/tournament-entry-native.mjs';
const p=require('../scripts/t01-stage-load-evidence.cjs');
const plan=p.peakPlan({fixtureId:'t01-fiction-abcdefghijkl',year:2027,pins:{origin:p.ORIGIN},isolated:true,noOutboundLine:true});
const save=structuredClone(plan.actions[0].body),uploadId=save.operationId,field={fileNo:0,kind:'guidance',name:save.attachments[0].name,replaceVersion:null,sizeBytes:fixture.pdfMax.length,contentHash:sha(fixture.pdfMax),splitCount:null};
const begin=await uploadBegin(args({uploadId,tournamentId:save.tournamentId,expectedVersion:0,purpose:'tournament',files:[field]}));assert.equal(begin.files[0].chunkCount,25);
for(let i=0;i<25;i++)await uploadChunk(args({uploadId,fileNo:0,chunkNo:i,data:fixture.pdfMax.subarray(i*uploadChunkBytes,(i+1)*uploadChunkBytes).toString('base64')}));
for(let i=0;i<25;i++)await uploadVerify(args({uploadId,fileNo:0,chunkNo:i}));
await uploadSeal(args({uploadId,fileNo:0}));
save.uploadId=uploadId;delete save.attachments[0].fileBase64;save.attachments[0].fileRef={uploadId,fileNo:0,contentHash:field.contentHash};
const result=await saveEntryTournament(args(save,{requireRegistrationReview:true,requireSimpleRegistration:true}));assert.equal(result.version,1);
assert.deepEqual(await saveEntryTournament(args(save,{requireRegistrationReview:true,requireSimpleRegistration:true})),result);
const rejected=structuredClone(save);rejected.name+='改ざん';await assert.rejects(()=>saveEntryTournament(args(rejected,{requireRegistrationReview:true,requireSimpleRegistration:true})),e=>e.code==='conflict');
assert.equal((await uploadStatus(args({uploadId}))).state,'committed');
let b={mode:'guidance',tournamentId:save.tournamentId,version:1};
let m=await readEntryTransferDocument(args(b));assert.equal(m.sizeBytes,2097152);
async function read(b,m,extra={}){let out=[];for(let i=0;i<m.chunkCount;i++){let r=await readEntryTransferDocument(args({...b,chunkNo:i},{entryTransferChunk:true,...extra}));out.push(Buffer.from(r.data,'base64'));}return Buffer.concat(out);}
assert.equal(sha(await read(b,m)),field.contentHash);
 const adminDoc={mode:'guidance-original',tournamentId:b.tournamentId,version:1};
 const publicDoc={mode:'public-document',kind:'guidance',tournamentId:b.tournamentId,version:1};
 const verifyDirect=(r,f)=>{assert.equal(r.sizeBytes,f.length);assert.equal(r.contentHash,sha(f));assert.equal(sha(Buffer.from(r.fileBase64,'base64')),sha(f));};
 const adminPdf=await readEntryDocument(args(adminDoc));assert.equal(adminPdf.version,1);verifyDirect(adminPdf,fixture.pdfMax);
 await assert.rejects(()=>readEntryDocument(args(adminDoc,{verifiedLineSubject:member})),e=>e.code==='forbidden');
 await assert.rejects(()=>readEntryTournaments(args(publicDoc,{verifiedLineSubject:member})),e=>e.code==='not_found');

await assert.rejects(()=>readEntryTransferDocument(args(b,{verifiedLineSubject:member})),e=>e.code==='forbidden');
await assert.rejects(()=>readEntryTransferDocument(args({...b,mode:'public-guidance'},{verifiedLineSubject:member})),e=>e.code==='not_found');
const pub=structuredClone(plan.actions.find(x=>x.name==='pdf-publish').body);
await saveEntryTournament(args(pub,{requireRegistrationReview:true,requireSimpleRegistration:true}));
b={...b,mode:'public-guidance'};m=await readEntryTransferDocument(args(b,{verifiedLineSubject:member}));
assert.equal(sha(await read(b,m,{verifiedLineSubject:member})),field.contentHash);
const memberPdf=await readEntryTournaments(args(publicDoc,{verifiedLineSubject:member}));assert.equal(memberPdf.version,1);verifyDirect(memberPdf,fixture.pdfMax);
assert.equal(query('SELECT COUNT(*) AS n FROM app_entry_upload_chunks').n,0);
console.log('PASS actual tournament save: 2MiB, exact receipt replay, member denial/private then published read, SHA equality, terminal transient cleanup');
import {saveEntryDocument,entrySnapshotHash,readEntryDocument} from '../d1-staging/app-native/tournament-entry-archive.mjs';
import {changeEntryApplication} from '../d1-staging/app-native/tournament-entry-native.mjs';
import {readEntryExport} from '../d1-staging/app-native/tournament-entry-export.mjs';
async function transferDoc(body,file,purpose,kind,refKey='fileRef',splitCount=null){
 const uploadId=body.operationId,contentHash=sha(file);
 await uploadBegin(args({uploadId,tournamentId:body.tournamentId,expectedVersion:body.expectedVersion,purpose,files:[{fileNo:0,kind,contentHash,sizeBytes:file.length,splitCount}]}));
 for(let n=0;n<Math.ceil(file.length/uploadChunkBytes);n++)await uploadChunk(args({uploadId,fileNo:0,chunkNo:n,data:file.subarray(n*uploadChunkBytes,(n+1)*uploadChunkBytes).toString('base64')}));
 for(let i=0;i<Math.ceil(file.length/uploadChunkBytes);i++)await uploadVerify(args({uploadId,fileNo:0,chunkNo:i}));
 await uploadSeal(args({uploadId,fileNo:0}));const compact={...body,uploadId,[refKey]:{uploadId,fileNo:0,contentHash}};
 const result=await saveEntryDocument(args(compact));assert.deepEqual(await saveEntryDocument(args(compact)),result);assert.equal((await uploadStatus(args({uploadId}))).state,'committed');
 return result;
}
const id=save.tournamentId,splitId=id+'-split',base={...plan.actions[0].body,tournamentId:splitId,operationId:id+'-split-seed'};
delete base.attachments;
await saveEntryTournament(args(base,{requireRegistrationReview:true,requireSimpleRegistration:true}));
const original=await transferDoc({mode:'original',operationId:id+'-split-original',expectedVersion:0,tournamentId:splitId},fixture.xl,'document-original','original');
assert.equal(original.sizeBytes,1048576);
const layout={version:1,templateHash:original.contentHash,rows:[{sheet:'Fixture',cell:'A1',categoryId:'MS',source:'player|1|name',step:1,capacity:1,required:true}],common:[]};
await transferDoc({mode:'registration-layout',operationId:id+'-split-layout',expectedVersion:0,tournamentId:splitId,tournamentVersion:1,reviewed:true,layout},fixture.xl,'document-layout','original','templateRef');
for(let i=0;i<2;i++)await changeEntryApplication(args({operationId:id+'-split-apply-'+i,applicationId:splitId+'-app-'+i,tournamentId:splitId,expectedVersion:0,ownerMemberId:'T01-MEMBER',categoryId:'MS',action:'approve',rank:null,players:[{memberId:null,name:'架空選手'+i,affiliation:'架空所属',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false}));
const snap=await readEntryExport(args({tournamentId:splitId,associationYear:2027}));assert.equal(snap.applications.length,2);
const splitProof={tournamentId:splitId,fictional:true,splitCount:2,originalVersion:original.version,registrationVersion:1,originalHash:original.contentHash,snapshotHash:await entrySnapshotHash(snap)};
const zip=structuredClone(plan.split(splitProof)[0].body);delete zip.fileBase64;
const copy=await transferDoc(zip,fixture.zip,'document-copy','copy','fileRef',2);assert.equal(copy.sizeBytes,1048576);
for(const [mode,f] of [['original',fixture.xl],['copy',fixture.zip]]){
 const req={mode,tournamentId:splitId,version:1},meta=await readEntryTransferDocument(args(req));assert.equal(meta.sizeBytes,f.length);assert.equal(sha(await read(req,meta)),sha(f));const direct=await readEntryDocument(args(req));verifyDirect(direct,f);if(mode==='copy')assert.equal(direct.splitCount,2);if(mode==='copy')assert.equal(meta.splitCount,2);
 await assert.rejects(()=>readEntryTransferDocument(args(req,{verifiedLineSubject:member})),e=>e.code==='forbidden');
}
assert.equal(query('SELECT COUNT(*) AS n FROM app_entry_upload_chunks').n,0);
console.log('PASS actual archive routes: 1MiB XLSX, staged layout, exact export snapshot and split ZIP, same receipt replay, exact SHA readback, admin-only and transient cleanup.');

// Same canonical definitions, including count and both set directions.
// A bad namespace must abort before any subsequent business table read.
const failProof=()=>{throw Error('namespace refused');};
for(const kind of ['capacity','upload']){
 const proof=prepareEntryNamespaceProof(db,kind);
 assert.equal(entryNamespaceExists(rows(proof.s,...proof.v),kind,failProof),true);
 const definition=query("SELECT name,sql,tbl_name FROM sqlite_master WHERE type='trigger' AND name GLOB ? ORDER BY name LIMIT 1",'app_entry_'+kind+'_*');
 sqlite.exec('DROP TRIGGER '+definition.name+';CREATE TRIGGER '+definition.name+' BEFORE INSERT ON '+definition.tbl_name+' BEGIN SELECT 1; END');
 const altered=rows(proof.s,...proof.v);assert.throws(()=>entryNamespaceExists(altered,kind,failProof),/namespace refused/);
 executed=[];
 const badBody={uploadId:id+'-strict-'+kind,tournamentId:id,expectedVersion:2,purpose:'tournament',files:[field]};
 await assert.rejects(()=>uploadBegin(args(badBody)),e=>e.code==='unavailable');
 assert.equal(executed.some(q=>q.includes('FROM app_entry_upload_sets')||q.includes('FROM app_entry_upload_files')),false);
 assert.equal(query('SELECT COUNT(*) n FROM app_entry_upload_sets WHERE upload_id=?',badBody.uploadId).n,0);
 sqlite.exec('DROP TRIGGER '+definition.name+';'+definition.sql);
 assert.equal(entryNamespaceExists(rows(proof.s,...proof.v),kind,failProof),true);
 // Inject a synthetic duplicate+missing tuple into a substitute catalogue;
 // real sqlite_master does not allow duplicate objects but equality proof
 // must still reject the mathematical counterexample.
 const defs=JSON.parse(proof.v[0]);sqlite.exec('CREATE TEMP TABLE schema_proof_test(type TEXT,name TEXT,tbl_name TEXT,sql TEXT)');
 const q=sqlite.prepare('INSERT INTO schema_proof_test VALUES(?,?,?,?)');
 for(const x of [defs[0],...defs.slice(0,-1)])q.run(...x);
 const substitute=proof.s.replace("FROM sqlite_master WHERE name GLOB 'app_entry_"+kind+"_*'","FROM schema_proof_test");
 const dup=rows(substitute,...proof.v);assert.equal(dup[0].n,defs.length);assert.equal(dup[0].matched,0);
 sqlite.exec('DELETE FROM schema_proof_test');
 const empty=rows(substitute,...proof.v);assert.equal(entryNamespaceExists(empty,kind,failProof),false);
 sqlite.exec('DROP TABLE schema_proof_test');
}
// Synthetic pre-migration inline files. Seed fixture only, restore exact
// original seal before reading, preserving the namespace proof.
const legacySeal=query("SELECT sql FROM sqlite_master WHERE name='app_entry_capacity_seal_guidance_originals'").sql;
sqlite.exec('DROP TRIGGER app_entry_capacity_seal_guidance_originals');
const inline=[];
for(const residue of [1,2]){
 const file=Buffer.from(fixture.pdfMax.subarray(0,262143+residue));file.write('%%EOF',file.length-5);
 const op=splitId+'-legacy-'+residue;inline.push(file);
 run("INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)",op,'T01-ADMIN','a'.repeat(64),'{"_entryWriteVersion":2}',now.toISOString());
 run("INSERT INTO app_entry_guidance_originals VALUES(?,?,?,?,?,?)",splitId,residue,op,sha(file),file.toString('base64'),file.length);
}
sqlite.exec(legacySeal);
for(const residue of [1,2]){
 const req={mode:'guidance',tournamentId:splitId,version:residue},m=await readEntryTransferDocument(args(req)),f=inline[residue-1];
 assert.equal(sha(await read(req,m)),sha(f));
 const legacyPdf=await readEntryDocument(args({...req,mode:'guidance-original'}));assert.equal(legacyPdf.version,residue);verifyDirect(legacyPdf,f);
}
console.log('PASS direct authenticated reads: maximum PDF/XLSX/ZIP, public vs private, legacy inline final byte residues');
console.log('PASS strict namespace equality: exact, same-count altered, duplicate/missing, empty compatibility, no post-proof business read.');
