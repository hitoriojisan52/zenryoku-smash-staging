// T01: no live DB, network, LINE or external files. Actual handler entry points.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
(async()=>{
const api=await import('../d1-staging/app-native/tournament-entry-native.mjs'),archive=await import('../d1-staging/app-native/tournament-entry-archive.mjs'),format=await import('../d1-staging/app-native/tournament-entry-originals.mjs'),{readEntryExport}=await import('../d1-staging/app-native/tournament-entry-export.mjs');
const sql=new DatabaseSync(':memory:'),dir=path.join(__dirname,'../d1-staging/app-native'),script=name=>fs.readFileSync(path.join(dir,'tournament-entry-'+name+'.sql'),'utf8');
sql.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);");
sql.exec(script('schema-candidate'));for(const m of ['category-claims','schedules','document','guidance-notice'])sql.exec(script(m+'-migration-candidate'));
const users={admin:'U'+'a'.repeat(32),member:'U'+'b'.repeat(32),inactive:'U'+'c'.repeat(32)};for(const [id,s] of Object.entries(users))sql.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run(id,s,Number(id!=='inactive'),Number(id==='admin'),id,id);
let failPart=false,lost=false,stale=false,number=0,raceBarrier=null;const op=()=>('capacity-operation-'+(++number)),now=new Date('2026-11-29T07:00:00Z'),auditHmacKey='fixture-only-secret-'.repeat(4);
const db={prepare(text){return {bind(...v){return {text,async first(){return sql.prepare(text).get(...v)??null},run(){if(failPart&&text.startsWith('INSERT INTO app_entry_capacity_parts')&&v[1]===1)throw Error('fictional mid-file failure');const st=sql.prepare(text);if(/^\s*(SELECT|WITH)/i.test(text))return st.all(...v).map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v instanceof Uint8Array?Array.from(v):v])));st.run(...v);return []}}}}},async batch(st){if(raceBarrier&&st.some(s=>s.text.startsWith('INSERT INTO app_entry_tournament_operations'))){const bar=raceBarrier;if(++bar.arrived===2){raceBarrier=null;bar.release();}await bar.promise;}if(stale&&st.some(s=>s.text.startsWith('INSERT INTO app_entry_tournament_operations'))){stale=false;sql.exec("UPDATE app_entry_tournaments SET version=version+1 WHERE tournament_id='capacity-cup'")}sql.exec('BEGIN');try{const r=st.map(s=>({success:true,results:s.run()}));sql.exec('COMMIT');if(lost&&st.some(s=>s.text.startsWith('INSERT INTO app_entry_document_operations'))){lost=false;throw Error('lost response');}return r}catch(e){if(sql.isTransaction)sql.exec('ROLLBACK');throw e}}};
const args=(body,user='admin')=>({db,body,verifiedLineSubject:users[user],now,auditHmacKey}),tournament=(body,user)=>api.saveEntryTournament({...args(body,user),requireRegistrationReview:true,requireSimpleRegistration:true}),adminSave=(body,user)=>archive.saveEntryDocument(args(body,user)),adminRead=(body,user)=>archive.readEntryDocument(args(body,user)),publicRead=(body,user='member')=>api.readEntryTournaments(args(body,user));
const pdf=(size,salt=0)=>{const header=Buffer.from('%PDF-1.4\n%fiction '+salt+'\n'),tail=Buffer.from('\n%%EOF\n');return Buffer.concat([header,Buffer.alloc(size-header.length-tail.length,32),tail]).toString('base64');};
const file=(name,size,salt=0,replaceVersion=null)=>({kind:'guidance',name,replaceVersion,fileBase64:pdf(size,salt)});
const simple={operationId:op(),tournamentId:'capacity-cup',expectedVersion:0,name:'架空大会',eventDate:'2027-05-10',venue:'架空会場',recruitmentOpen:false,multipleCategoriesAllowed:false,recruitmentDeadline:'2027-04-01T14:59:00.000Z',associationDeadline:'2027-04-02',associationDeadlineAt:'2027-04-02T14:59:00.000Z',categories:[{id:'MS',name:'男子シングルス',playerCount:1,genderRule:'male',ranks:[],fields:[]}],scheduleOverrides:[{categoryId:'MS',rankKey:'',eventDate:'2027-05-10',venue:'架空会場',recruitmentDeadline:null,associationDeadlineAt:null}],registration:{mode:'simple-v1',reviewed:true,layout:null,skipExcel:true}};
function xl(n){const r=spawnSync('python3',['-c',`import io,zipfile,sys
b=io.BytesIO()
with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_STORED) as z:
 for p in ['[Content_Types].xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml']: z.writestr(p,'<x/>')
 z.writestr('xl/media/padding.bin',b'')
base=b.getvalue();n=int(sys.argv[1]);b=io.BytesIO()
with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_STORED) as z:
 for p in ['[Content_Types].xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml']: z.writestr(p,'<x/>')
 z.writestr('xl/media/padding.bin',b'x'*(n-len(base)))
sys.stdout.buffer.write(b.getvalue())`,String(n)],{maxBuffer:2100000});assert.equal(r.status,0,String(r.stderr));assert.equal(r.stdout.length,n);return r.stdout.toString('base64');}
const initial={...simple,attachments:[file('旧要項.pdf',64)]};
assert.equal((await tournament(initial)).version,1);const {registration,attachments,...editBase}=initial;
assert.equal((await tournament({...editBase,operationId:op(),expectedVersion:1,recruitmentOpen:true})).version,2);
const old=await publicRead({mode:'public-document',tournamentId:simple.tournamentId,kind:'guidance',version:1});
assert.equal(old.fileBase64,initial.attachments[0].fileBase64);
const getCount=table=>sql.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
const legacySnapshot=()=>JSON.stringify(['app_entry_guidance_originals','app_entry_originals','app_entry_submission_copies','app_entry_copy_originals','app_entry_submission_marks'].map(t=>sql.prepare('SELECT * FROM '+t+' ORDER BY tournament_id').all()));
assert.equal((await publicRead({},'admin')).documentCapacityV2,undefined);
const edit=(version,attachments)=>({...editBase,operationId:op(),expectedVersion:version,recruitmentOpen:true,attachments});
await assert.rejects(tournament(edit(2,[file('大容量.pdf',2097152)])),e=>e.code==='invalid_input');
const oldOriginal=await adminSave({mode:'original',operationId:op(),expectedVersion:0,tournamentId:simple.tournamentId,fileBase64:xl(2048)});
await api.changeEntryApplication(args({operationId:op(),applicationId:'cap-application',tournamentId:simple.tournamentId,expectedVersion:0,ownerMemberId:'member',categoryId:'MS',action:'approve',rank:null,players:[{memberId:null,name:'架空選手',affiliation:'架空所属',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false}));
const snapshot=await readEntryExport(args({tournamentId:simple.tournamentId,associationYear:2027}));assert.equal(snapshot.warnings.length,0);
const oldCopyRaw=xl(4096);const oldCopy=await adminSave({mode:'copy',operationId:op(),expectedVersion:0,tournamentId:simple.tournamentId,associationYear:2027,snapshotHash:await archive.entrySnapshotHash(snapshot),fileBase64:oldCopyRaw,originalVersion:1,originalHash:oldOriginal.contentHash});
assert.equal((await adminSave({mode:'submitted',operationId:op(),expectedVersion:0,tournamentId:simple.tournamentId,copyVersion:1,contentHash:oldCopy.contentHash})).submissionRevision,1);
const prior=legacySnapshot();
sql.exec("CREATE TABLE zs_app_business_stage_guard(marker TEXT,auth_only INTEGER);INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);CREATE TABLE app_smash_ticket_journal(kind TEXT,member_id TEXT,source_id TEXT,operation_id TEXT,delta INTEGER,at_raw TEXT)");
const migration=require('../scripts/q29-stage-entry-capacity.cjs');
// Exercise the actual current -> capacity-upload atomic stage plan on a copy
// of this populated legacy fixture. Leave the original for historical writer
// and receipt compatibility tests before its later upload-schema transition.
const migrationDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'t01-stage-migration-'));
try{
 const migrationFile=path.join(migrationDir,'fixture.sqlite');
 sql.exec("VACUUM INTO '"+migrationFile.replace(/'/g,"''")+"'");
 const migrationDb=new DatabaseSync(migrationFile);
 try{
  migrationDb.exec('PRAGMA foreign_keys=ON');
  const migrationRead=async plan=>plan.map(p=>migrationDb.prepare(p.sql).all(...p.params));
  const oldTables=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'app_entry_*' ORDER BY name").all().map(r=>r.name);
  const historical=db=>JSON.stringify(oldTables.map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()));
  const oldData=historical(sql);assert.equal(historical(migrationDb),oldData);
  const stagePlan=await migration.prepare(migrationRead);
  assert.equal(stagePlan.version,'current');
  migrationDb.exec('BEGIN');
  try{for(const p of stagePlan.plan){const st=migrationDb.prepare(p.sql);st.columns().length?st.all(...p.params):st.run(...p.params);}migrationDb.exec('COMMIT');}
  catch(e){if(migrationDb.isTransaction)migrationDb.exec('ROLLBACK');throw e;}
  const after=await migration.snapshot(migrationRead,'capacity-upload','current',{digestOnly:true});
  assert.equal(after.digest,stagePlan.before.digest);assert.equal(after.count,stagePlan.before.count);assert.equal(after.raw,stagePlan.before.raw);
  assert.equal(historical(migrationDb),oldData);
  assert.equal(migrationDb.prepare('PRAGMA foreign_key_check').all().length,0);
  assert.equal(require('../scripts/tournament-entry-deployment-witness.cjs').entrySchemaState(q=>migrationDb.prepare(q).all()),'capacity-upload');
 }finally{migrationDb.close();}
}finally{fs.rmSync(migrationDir,{recursive:true,force:true});}
sql.exec(script('capacity-migration-candidate'));
assert.equal(legacySnapshot(),prior);const witness=require('../scripts/tournament-entry-deployment-witness.cjs');assert.equal(witness.entrySchemaState(q=>sql.prepare(q).all()),'capacity');assert.equal((await format.capacityDb(db)).entryCapacity,true);assert.equal((await publicRead({},'admin')).documentCapacityV2,true);
assert.equal((await publicRead({mode:'public-document',tournamentId:simple.tournamentId,kind:'guidance',version:1})).fileBase64,old.fileBase64);
assert.deepEqual(await tournament(initial),await tournament(initial)); // original receipt replay
for(const n of [2097151,2097152])assert.equal(format.guidanceBytes(pdf(n)).length,n);assert.throws(()=>format.guidanceBytes(pdf(2097153)),e=>e.code==='invalid_input');
const tooLarge=edit(2,[file('大容量.pdf',2097152,1),file('別要項.pdf',1048577,2)]);
await assert.rejects(tournament(tooLarge),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
const max=edit(2,[file('大容量.pdf',2097152,1),file('別要項.pdf',1048576,2)]);
assert.equal(JSON.stringify(max).length<4600000,true);
await assert.rejects(tournament(max,'member'),e=>e.code==='forbidden');
failPart=true;await assert.rejects(tournament(max),e=>e.code==='result_unknown');failPart=false;assert.equal(getCount('app_entry_capacity_versions'),0);assert.equal(getCount('app_entry_capacity_parts'),0);
lost=true;const receipt=await tournament(max);assert.equal(receipt.version,3);assert.deepEqual(await tournament(max),receipt);assert.equal(getCount('app_entry_capacity_versions'),2);assert.equal(getCount('app_entry_capacity_parts'),14);
assert.equal((await publicRead({mode:'public-document',tournamentId:simple.tournamentId,kind:'guidance',version:2})).fileBase64,max.attachments[0].fileBase64);
assert.equal((await adminRead({mode:'guidance-original',tournamentId:simple.tournamentId,version:3})).fileBase64,max.attachments[1].fileBase64);
await assert.rejects(adminRead({mode:'guidance-original',tournamentId:simple.tournamentId,version:2},'member'),e=>e.code==='forbidden');
await assert.rejects(publicRead({mode:'public-document',tournamentId:simple.tournamentId,kind:'guidance',version:2},'inactive'),e=>e.code==='forbidden');
assert.equal((await adminRead({mode:'guidance-original-list',tournamentId:simple.tournamentId})).originals.length,3);
await assert.rejects(tournament(edit(2,[file('競合.pdf',100,3)])),e=>e.detail==='ENTRY_STALE');
const manifest=await tournament(edit(3,[file('大容量改版.pdf',2097151,4,2)]));
assert.equal(manifest.publicDocuments.length,3);await assert.rejects(publicRead({mode:'public-document',tournamentId:simple.tournamentId,kind:'guidance',version:2}),e=>e.code==='not_found');
assert.equal((await adminRead({mode:'guidance-original',tournamentId:simple.tournamentId,version:2})).fileBase64,max.attachments[0].fileBase64);
assert.equal(legacySnapshot(),prior);

for(const n of [1048575,1048576])assert.equal(format.submissionBytes(xl(n)).length,n);assert.throws(()=>format.submissionBytes(xl(1048577)),e=>e.code==='invalid_input');
const original={mode:'original',operationId:op(),expectedVersion:1,tournamentId:simple.tournamentId,fileBase64:xl(1048576)};
const o=await adminSave(original);assert.equal(o.sizeBytes,1048576);assert.equal((await adminRead({mode:'original',tournamentId:simple.tournamentId,version:2})).fileBase64,original.fileBase64);
const freshSnapshot=await readEntryExport(args({tournamentId:simple.tournamentId,associationYear:2027}));const copy={mode:'copy',operationId:op(),expectedVersion:1,tournamentId:simple.tournamentId,associationYear:2027,snapshotHash:await archive.entrySnapshotHash(freshSnapshot),fileBase64:xl(1048575),originalVersion:2,originalHash:o.contentHash};
const c=await adminSave(copy);assert.equal(c.version,2);assert.equal((await adminRead({mode:'copy',tournamentId:simple.tournamentId,version:2})).fileBase64,copy.fileBase64);assert.equal((await adminRead({mode:'copy',tournamentId:simple.tournamentId,version:1})).fileBase64,oldCopyRaw);
const mark={mode:'submitted',operationId:op(),expectedVersion:1,tournamentId:simple.tournamentId,copyVersion:2,contentHash:c.contentHash};
const marked=await adminSave(mark);assert.equal(marked.submissionRevision,2);
const list=await adminRead({mode:'list',tournamentId:simple.tournamentId});assert.equal(list.latestSubmittedVersion,2);assert.equal(list.copies[0].originalVersion,2);assert.equal(list.copies[0].comparison,'current');assert(!JSON.stringify(list).includes('fileBase64'));
await adminSave({mode:'submission-correction',operationId:op(),expectedVersion:2,tournamentId:simple.tournamentId,copyVersion:2,contentHash:c.contentHash,reason:'架空の訂正'});
assert.equal((await adminRead({mode:'list',tournamentId:simple.tournamentId})).latestSubmittedVersion,1);
await adminSave({mode:'submission-correction',operationId:op(),expectedVersion:3,tournamentId:simple.tournamentId,copyVersion:1,contentHash:oldCopy.contentHash,reason:'旧版の架空訂正'});assert.equal((await adminRead({mode:'list',tournamentId:simple.tournamentId})).latestSubmittedVersion,0);
assert.equal(legacySnapshot(),prior);
assert.throws(()=>sql.exec('UPDATE app_entry_capacity_parts SET data=data'),/IMMUTABLE/);
assert.throws(()=>sql.exec("INSERT INTO app_entry_guidance_originals SELECT * FROM app_entry_guidance_originals LIMIT 1"),/LEGACY_WRITER/);
assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);
assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
const newRows=getCount('app_entry_capacity_versions'),parts=getCount('app_entry_capacity_parts');
const backupFile=path.join(require('node:os').tmpdir(),'t01-'+process.pid+'.sqlite');try{sql.exec("VACUUM INTO '"+backupFile.replace(/'/g,"''")+"'");const restored=new DatabaseSync(backupFile);assert.equal(restored.prepare('SELECT count(*) n FROM app_entry_capacity_versions').get().n,newRows);assert.equal(restored.prepare('SELECT count(*) n FROM app_entry_capacity_parts').get().n,parts);assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');restored.close();}finally{fs.rmSync(backupFile,{force:true})}
// Exact isolated peak plan through the real route handlers (offline only).
const peak=require('../scripts/t01-stage-load-evidence.cjs');
const generated=peak.fixture(),peakPlan=peak.peakPlan({fixtureId:'t01-fiction-abcdef123456',year:2027,pins:{origin:peak.ORIGIN},isolated:true,noOutboundLine:true},generated);
const routeMap=(await import('../d1-staging/app-native/tournament-entry-routes.mjs')).entryRoutes('/d1-app/v1/');
const executePeak=a=>routeMap.get('/d1-app/v1/tournament-entry/'+a.route).run(args(a.body,a.role??'admin'));
const peakHashes={'pdf-max-read':generated.manifest.pdfMax,'pdf-max-member-read':generated.manifest.pdfMax,'xlsx-max-read':generated.manifest.xl,...Object.fromEntries(generated.manifest.six.map((h,i)=>['six-max-read-'+(i+1),h]))};
for(const a of peakPlan.actions){
 if(a.name.includes('plus-one'))await assert.rejects(executePeak(a),e=>e.code==='invalid_input',a.name);
 else {const result=(await executePeak(a)).data;if(a.route==='document-read'||a.route==='list')assert.equal(createHash('sha256').update(Buffer.from(result.fileBase64,'base64')).digest('hex'),peakHashes[a.name],a.name);else assert.equal(result.operationId,a.body.operationId);}
}
const raced=await Promise.allSettled(peakPlan.concurrent.map(executePeak));assert.equal(raced.filter(r=>r.status==='fulfilled').length,1);assert.equal(raced.filter(r=>r.status==='rejected'&&r.reason.code==='conflict').length,1);
// Force both requests past pre-read and up to the atomic write batch.
const second=peak.peakPlan({fixtureId:'t01-fiction-123456abcdef',year:2027,pins:{origin:peak.ORIGIN},isolated:true,noOutboundLine:true},generated);
let release;const barrier=new Promise(r=>release=r);raceBarrier={arrived:0,release,promise:barrier};
const trulyRaced=await Promise.allSettled(second.concurrent.map(executePeak));assert.equal(trulyRaced.filter(r=>r.status==='fulfilled').length,1);assert.equal(trulyRaced.filter(r=>r.status==='rejected'&&r.reason.code==='result_unknown').length,1);
const raceId=second.fixtureId+'-race',ops=second.concurrent.map(a=>a.body.operationId),statuses=trulyRaced.map(r=>r.status==='fulfilled'?200:503),winner=ops[statuses.indexOf(200)],loser=ops[1-statuses.indexOf(200)],rRows=sql.prepare('SELECT operation_id FROM app_entry_tournament_operations WHERE tournament_id=?').all(raceId),vRows=sql.prepare('SELECT content_hash FROM app_entry_capacity_versions WHERE tournament_id=?').all(raceId),eRows=sql.prepare('SELECT version FROM app_entry_tournaments WHERE tournament_id=?').all(raceId);
const winHash=createHash('sha256').update(Buffer.from(second.concurrent[statuses.indexOf(200)].body.attachments[0].fileBase64,'base64')).digest('hex');
const rProof={fixtureId:raceId,beforeVersion:0,afterVersion:eRows[0].version,tournamentCount:eRows.length,attachmentCount:vRows.length,receiptCount:rRows.length,inFlight:false,samePair:true,noResend:true,unrelatedUnchanged:true,receiptOperation:rRows[0].operation_id,loserOperation:loser,loserReceiptAbsent:!rRows.some(r=>r.operation_id===loser),winnerHashMatched:vRows[0].content_hash===winHash,loserArchiveAbsent:vRows.length===1};
assert.equal(rProof.receiptOperation,winner);assert.equal(peak.classifyRace({fixtureId:raceId,operations:ops,statuses,proof:rProof}).classification,'RACE_SINGLE_COMMIT_UNKNOWN_RESPONSE_NO_RETRY');
const splitTid=peakPlan.fixtureId+'-split',splitBase={...peakPlan.actions[0].body,tournamentId:splitTid,operationId:op()};delete splitBase.attachments;
assert.equal((await tournament(splitBase)).version,1);
const splitOriginal=await adminSave({mode:'original',operationId:op(),expectedVersion:0,tournamentId:splitTid,fileBase64:generated.xl.toString('base64')});
const splitLayout={version:1,templateHash:splitOriginal.contentHash,rows:[{sheet:'Fixture',cell:'A1',categoryId:'MS',source:'player|1|name',step:1,capacity:1,required:true}],common:[]};
assert.equal((await adminSave({mode:'registration-layout',operationId:op(),expectedVersion:0,tournamentId:splitTid,tournamentVersion:1,reviewed:true,layout:splitLayout,templateBase64:generated.xl.toString('base64')})).version,1);
for(let i=0;i<2;i++)await api.changeEntryApplication(args({operationId:op(),applicationId:splitTid+'-app-'+i,tournamentId:splitTid,expectedVersion:0,ownerMemberId:'member',categoryId:'MS',action:'approve',rank:null,players:[{memberId:null,name:'架空選手'+i,affiliation:'架空所属',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false}));
const splitSnap=await readEntryExport(args({tournamentId:splitTid,associationYear:2027}));assert.equal(splitSnap.applications.length,2);
const splitActions=peakPlan.split({tournamentId:splitTid,fictional:true,splitCount:2,originalVersion:1,registrationVersion:1,originalHash:splitOriginal.contentHash,snapshotHash:await archive.entrySnapshotHash(splitSnap)});
assert.equal((await executePeak(splitActions[0])).data.sizeBytes,1048576);assert.equal(createHash('sha256').update(Buffer.from((await executePeak(splitActions[1])).data.fileBase64,'base64')).digest('hex'),generated.manifest.zip);await assert.rejects(executePeak(splitActions[2]),e=>e.code==='invalid_input');
console.log('PASS T01 peak route plan: actual fictional PDF/6-file/XLSX/split-ZIP boundary and competing version');

// Corruption is visible even if exact schema is subsequently restored. This is
// deliberately a local fictional tamper simulation, not an operational recipe.
const meta=sql.prepare("SELECT * FROM app_entry_capacity_versions WHERE kind='guidance' AND version=2").get();
const pieces=()=>sql.prepare('SELECT part_no,data FROM app_entry_capacity_parts WHERE operation_id=? ORDER BY part_no').all(meta.operation_id);
assert.equal(witness.verifyCapacityArchiveFile(meta,pieces()),true);
const oldMeta=sql.prepare("SELECT 'guidance' kind,size_bytes,content_hash,0 part_count,file_base64 FROM app_entry_guidance_originals LIMIT 1").get();
assert.equal(witness.verifyCapacityArchiveFile(oldMeta,[{part_no:0,data:oldMeta.file_base64}]),true);
assert.equal(witness.inspectEntryDeployment(q=>sql.prepare(q).all(),{expect:'ready',version:'capacity'}),'ready');
const trigger=sql.prepare("SELECT sql FROM sqlite_master WHERE name='app_entry_capacity_parts_no_update'").get().sql;
sql.exec('DROP TRIGGER app_entry_capacity_parts_no_update');
sql.exec("UPDATE app_entry_capacity_parts SET data='A'||substr(data,2) WHERE operation_id=(SELECT operation_id FROM app_entry_capacity_versions WHERE kind='guidance' AND version=2) AND part_no=0");
sql.exec(trigger);
assert.throws(()=>witness.verifyCapacityArchiveFile(meta,pieces()),/CAPACITY_FILE/);
assert.equal((await format.capacityDb(db)).entryCapacity,true);
await assert.rejects(adminRead({mode:'guidance-original',tournamentId:simple.tournamentId,version:2}),e=>e.code==='unavailable');
const target=sql.prepare("SELECT operation_id FROM app_entry_capacity_versions WHERE kind='guidance' AND version=2").get().operation_id;
const deleteTrigger=sql.prepare("SELECT sql FROM sqlite_master WHERE name='app_entry_capacity_parts_no_delete'").get().sql;sql.exec('DROP TRIGGER app_entry_capacity_parts_no_delete');sql.prepare('DELETE FROM app_entry_capacity_parts WHERE operation_id=? AND part_no=0').run(target);
await assert.rejects(adminRead({mode:'guidance-original',tournamentId:simple.tournamentId,version:2}),e=>e.code==='unavailable'); // partial exact schema refusal
sql.exec(deleteTrigger);assert.throws(()=>witness.inspectEntryDeployment(q=>sql.prepare(q).all(),{expect:'ready',version:'capacity'}),/CAPACITY_PARTS/);assert.equal((await format.capacityDb(db)).entryCapacity,true);await assert.rejects(adminRead({mode:'guidance-original',tournamentId:simple.tournamentId,version:2}),e=>e.code==='unavailable');
// Independent metadata-only budget fixture. Bytes are deliberately not stored:
// this tests the SQL budget fence without allocating hundreds of MB.
const budget=new DatabaseSync(':memory:');
try{
 budget.exec("PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);INSERT INTO members VALUES('admin','Ufictional',1,1,'架空','架空')");
 budget.exec(script('schema-candidate'));for(const m of ['category-claims','schedules','document','guidance-notice','capacity'])budget.exec(script(m+'-migration-candidate'));
 const sample=sql.prepare('SELECT * FROM app_entry_tournaments WHERE tournament_id=?').get(simple.tournamentId);
 for(let i=0;i<20;i++){const row={...sample,tournament_id:'cap-'+i};budget.prepare('INSERT INTO app_entry_tournaments('+Object.keys(row).join(',')+') VALUES('+Object.keys(row).map(()=>'?').join(',')+')').run(...Object.values(row))}
 const add=(kind,tournament,version,n)=>{const id='budget-'+kind+'-'+tournament+'-'+version;budget.prepare('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)').run(id,'admin','a'.repeat(64),api.encodeEntryReceipt({}),'2026-12-30T00:00:00Z');budget.prepare('INSERT INTO app_entry_capacity_versions VALUES(?,?,?,?,?,?,?,?,?,?)').run(kind,tournament,version,id,'a'.repeat(64),n,Math.ceil(n/262143),null,null,null)};
 for(let i=0;i<99;i++)add('guidance','cap-'+Math.floor(i/10),i%10+1,2097152);
 for(let i=0;i<51;i++)add('original','cap-'+Math.floor(i/10),i%10+1,1048576);
 add('original','cap-5',2,1048575); // 250MiB - 1
 const count=()=>budget.prepare('SELECT COALESCE(SUM(size_bytes),0) total FROM app_entry_capacity_versions').get().total;
 assert.equal(count(),format.capacityStorageBudget-1);
 format.checkCapacityStorage([{total:count()}],1);
 assert.throws(()=>format.checkCapacityStorage([{total:count()}],2),e=>e.detail==='ENTRY_DOCUMENT_STORAGE_LIMIT');
 budget.exec('BEGIN');
 add('original','cap-5',3,1);
 assert.equal(count(),format.capacityStorageBudget);
 assert.throws(()=>add('original','cap-5',4,1),/ENTRY_DOCUMENT_STORAGE_LIMIT/);
 budget.exec('ROLLBACK');
 assert.equal(count(),format.capacityStorageBudget-1); // multi-file failure safely rolls back
 add('original','cap-5',3,1);
 assert.throws(()=>add('original','cap-5',4,1),/ENTRY_DOCUMENT_STORAGE_LIMIT/); // later concurrent transaction cannot overrun
 assert.equal(count(),format.capacityStorageBudget);
}finally{budget.close()}
// Existing capacity-only receipt lookup remains exact after transfer schema.
sql.exec(script('upload-migration-candidate'));assert.equal(witness.entrySchemaState(q=>sql.prepare(q).all()),'capacity-upload');
assert.deepEqual(await tournament(max),receipt);
const changedRaw={...max,name:'変更された再送'};await assert.rejects(tournament(changedRaw),e=>e.code==='conflict');
const newRaw={...max,operationId:op(),expectedVersion:999};await assert.rejects(tournament(newRaw),e=>e.code==='invalid_input');
console.log('PASS historical large raw receipt exact replay after staging migration; different body/new oversized raw rejected');
console.log('PASS T01 actual handlers: legacy replay and preservation, PDF and XLSX exact capacity, aggregate +1, authorization and manifest, transactional rollback/replay, copy link/mark and correction, DB seal, backup, partial schema fail-closed');
})().catch(e=>{console.error(e);process.exitCode=1});

