// Fictional SQLite adapter for D1 batch semantics. No live Worker/D1 or LINE.
const {DatabaseSync}=require('node:sqlite');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
(async()=>{
const api=await import('../d1-staging/app-native/tournament-entry-native.mjs');const db0=new DatabaseSync(':memory:');db0.exec(`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);`);db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));db0.exec('BEGIN');db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-category-claims-migration-candidate.sql'),'utf8'));db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schedules-migration-candidate.sql'),'utf8'));db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-document-migration-candidate.sql'),'utf8'));db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-guidance-notice-migration-candidate.sql'),'utf8'));db0.exec('COMMIT');
const subjects={admin:'U'+'a'.repeat(32),alice:'U'+'b'.repeat(32),bob:'U'+'c'.repeat(32),other:'U'+'d'.repeat(32),inactive:'U'+'e'.repeat(32)};for(const [m,s] of Object.entries(subjects))db0.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run(m,s,+(m!=='inactive'),+(m==='admin'),m,m);
let lose=false, failAudit=false, raceDocument=false,raceSchedule=false,raceDelete=false;const db={prepare(sql){return {bind(...v){return {sql,first:async()=>db0.prepare(sql).get(...v)??null,run(){if(failAudit&&/INSERT INTO app_entry_.*operations/.test(sql))throw Error('audit failure');const st=db0.prepare(sql);return /^\s*(SELECT|WITH)/i.test(sql)?st.all(...v):(st.run(...v),[]);}};}};},async batch(ss){if(raceDelete&&ss.some(s=>/INSERT INTO app_entry_tournament_operations/.test(s.sql))){raceDelete=false;db0.exec("UPDATE app_entry_applications SET version=version+1 WHERE application_id='split-app-0'");}if(raceSchedule&&ss.some(s=>/INSERT INTO app_entry_tournament_operations/.test(s.sql))){raceSchedule=false;db0.exec("UPDATE app_entry_applications SET version=version+1 WHERE application_id='timedApp'");}if(raceDocument&&ss.some(s=>/INSERT INTO app_entry_document_operations/.test(s.sql))){raceDocument=false;db0.exec("UPDATE members SET display_name='架空の変更名' WHERE member_id='alice'");}db0.exec('BEGIN');let r;try{r=ss.map(s=>({success:true,results:s.run()}));db0.exec('COMMIT');}catch(e){db0.exec('ROLLBACK');throw e;}if(lose&&ss.some(s=>/INSERT INTO app_entry_.*operations/.test(s.sql))){lose=false;throw Error('lost reply');}return r;}};
const now=new Date('2026-11-29T07:00:00.000Z');const key='test-key-only-'.repeat(4);let n=0;const op=()=>`fictional-op-${++n}`;const call=(f,m,body,time=now)=>api[f]({db,verifiedLineSubject:subjects[m],body,auditHmacKey:key,now:time});const reject=(f,m,b,code,detail)=>assert.rejects(call(f,m,b),e=>e.code===code&&(!detail||e.detail===detail));
const archive=await import('../d1-staging/app-native/tournament-entry-archive.mjs');
const {entryRoutes,entryErrorDetails}=await import('../d1-staging/app-native/tournament-entry-routes.mjs');const route=entryRoutes('/d1-app/v1/').get('/d1-app/v1/tournament-entry/tournament');const publicSave=(body,role='admin')=>route.run({db,verifiedLineSubject:subjects[role],body,auditHmacKey:key,now});
// Seed historical registrations through the original internal contract, not the public route.
const legacyFixture=async(body,role='admin')=>({data:await api.saveEntryTournament({db,verifiedLineSubject:subjects[role],body,auditHmacKey:key,now,requireRegistrationReview:true})});assert(entryErrorDetails.includes('ENTRY_REGISTRATION_REVIEW')&&entryErrorDetails.includes('ENTRY_REGISTRATION_LAYOUT'));
// CI uses a purpose-built synthetic workbook; a supplied real original is optional.
const synthetic=()=>{const {spawnSync}=require('node:child_process');const r=spawnSync('python3',['-c',`import io,zipfile,sys
b=io.BytesIO(); ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'; rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_DEFLATED) as z:
 z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
 z.writestr('xl/workbook.xml',f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="架空一般" sheetId="1" r:id="rId1"/></sheets></workbook>')
 z.writestr('xl/_rels/workbook.xml.rels',f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
 z.writestr('xl/sharedStrings.xml',f'<sst xmlns="{ns}"><si><t>T(TOP)</t></si><si><r><t>K</t></r><r><t>(KEEP)</t></r></si></sst>')
 def role(i):
  return f'<c r="H{i}" t="s"><v>{(i-24)%3}</v></c>' if (i-24)%3<2 else f'<c r="H{i}" t="inlineStr"><is><t>A(ANCHOR)</t></is></c>'
 rows='<row r="1"><c r="P1"><f>1+1</f><v>2</v></c></row><row r="23"><c r="O23" t="inlineStr"><is><t>氏名</t></is></c></row>'+''.join(f'<row r="{i}">{role(i)}<c r="I{i}" s="1"/><c r="L{i}" s="1"/><c r="O{i}" s="1"/><c r="P{i}" s="1"/><c r="Q{i}" s="1"/></row>' for i in range(24,36))
 z.writestr('xl/worksheets/sheet1.xml',f'<worksheet xmlns="{ns}"><sheetData>{rows}</sheetData><mergeCells count="1"><mergeCell ref="P24:Q24"/></mergeCells></worksheet>')
sys.stdout.buffer.write(b.getvalue())`]);if(r.status!==0)throw Error(String(r.stderr));return r.stdout;};
const bytes=process.argv[2]?fs.readFileSync(process.argv[2]):synthetic();const hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const layout={version:1,templateHash:hash,rows:[{sheet:process.argv[2]?'申込用紙MSLD・TD-AM一般':'架空一般',cell:'O24',categoryId:'single',source:'player|1|name',step:1,capacity:12,required:true}],common:[]};
// Independent Worker role checks: shared/rich strings and inline strings in
// synthetic and actual workbooks. Correct roles survive, slot bypass does not.
const tka={id:'entry-tka-role',label:'出場順（TKA）',scope:'player',type:'choice',required:true,maxLength:1,choices:['T','K','A']};
const trio={id:'td',name:'男子トリダブ',playerCount:3,genderRule:'male',ranks:[],fields:[tka]};
const fixedRows=['T','K','A'].map((role,i)=>({sheet:layout.rows[0].sheet,cell:'I'+(24+i),categoryId:trio.id,source:'role|'+role+'|name',step:3,capacity:4,required:true}));
const fixed={version:1,templateHash:hash,rows:fixedRows,common:[]};
const {validateRegistrationWorkbook}=await import('../d1-staging/app-native/tournament-entry-originals.mjs');
const checkLayout=l=>validateRegistrationWorkbook(bytes.toString('base64'),api.normalizeEntryRegistrationLayout(l,[trio]));
await checkLayout(fixed);
await assert.rejects(checkLayout({...fixed,rows:fixedRows.map((m,i)=>({...m,source:'role|'+['K','T','A'][i]+'|name'}))}),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');
await assert.rejects(checkLayout({...fixed,rows:[...fixedRows.map((m,i)=>({...m,source:'player|'+(i+1)+'|name'})),...fixedRows.map((m,i)=>({...m,cell:'L'+(24+i),source:'field|'+(i+1)+'|entry-tka-role'}))]}),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');
for(const change of [{capacity:3},{step:4},{cell:'I28'}])assert.throws(()=>api.normalizeEntryRegistrationLayout({...fixed,rows:fixedRows.map((m,i)=>i?m:{...m,...change})},[trio]),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');
console.log('registration role anchors: printed TKA match, swapped roles, slot bypass and inconsistent block refusal OK');
const base={operationId:op(),tournamentId:'wizard-test',expectedVersion:0,name:'架空大会',eventDate:'2027-01-10',venue:'架空会場',recruitmentOpen:false,recruitmentDeadline:'2026-12-01T14:59:00.000Z',associationDeadline:'2026-12-10',categories:[{id:'single',name:'男子シングルス',playerCount:1,genderRule:'male',ranks:[]}],originals:{template:bytes.toString('base64')},registration:{reviewed:true,layout}};
await reject('saveEntryTournament','alice',base,'forbidden');
const {registration:unused,...legacy}=base;await assert.rejects(publicSave(legacy),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');await assert.rejects(publicSave({...base,registration:{reviewed:true,layout:null}}),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');await assert.rejects(publicSave(base),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');await assert.rejects(publicSave(base,'alice'),e=>e.code==='forbidden');
await reject('saveEntryTournament','admin',{...base,recruitmentOpen:true},'invalid_input','ENTRY_REGISTRATION_REVIEW');
await reject('saveEntryTournament','admin',{...base,recruitmentDeadline:'2026-12-10T15:00:00.000Z'},'invalid_input','ENTRY_REGISTRATION_REVIEW');
await reject('saveEntryTournament','admin',{...base,registration:{...base.registration,reviewed:false}},'invalid_input','ENTRY_REGISTRATION_REVIEW');
await reject('saveEntryTournament','admin',{...base,registration:{reviewed:true,layout:{...layout,templateHash:'0'.repeat(64)}}},'invalid_input','ENTRY_REGISTRATION_LAYOUT');
await reject('saveEntryTournament','admin',{...base,registration:{reviewed:true,layout:{...layout,rows:[...layout.rows,...layout.rows]}}},'invalid_input','ENTRY_REGISTRATION_LAYOUT');
for(const cell of ['O23','P1','Z999',...(!process.argv[2]?['Q24']:[])]){const bad={...layout,rows:[{...layout.rows[0],cell}]};await reject('saveEntryTournament','admin',{...base,registration:{reviewed:true,layout:bad}},'invalid_input','ENTRY_REGISTRATION_LAYOUT');}
failAudit=true;await reject('saveEntryTournament','admin',base,'result_unknown');failAudit=false;
for(const table of ['app_entry_tournaments','app_entry_originals','app_entry_shared_layouts','app_entry_document_operations'])assert.equal(db0.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
let notifications=0;lose=true;const r=await api.saveEntryTournament({db,verifiedLineSubject:subjects.admin,body:base,auditHmacKey:key,now,onEntryTournamentCommitted:()=>{notifications++;}});assert.equal(r.version,1);assert.equal(notifications,0);assert.equal(r.registrationLayout.templateHash,hash);assert.deepEqual(await call('saveEntryTournament','admin',base),r);
for(const table of ['app_entry_tournaments','app_entry_originals','app_entry_shared_layouts'])assert.equal(db0.prepare('SELECT count(*) n FROM '+table).get().n,1,table);
assert.equal(db0.prepare('SELECT recruitment_open FROM app_entry_tournaments').get().recruitment_open,0);
const args={db,body:{mode:'registration-layout',tournamentId:base.tournamentId},auditHmacKey:key,now};
const result=await archive.readEntryDocument({...args,verifiedLineSubject:subjects.admin});assert.deepEqual(result.settings.rows,layout.rows);await assert.rejects(archive.readEntryDocument({...args,verifiedLineSubject:subjects.alice}),e=>e.code==='forbidden');
const edit={mode:'registration-layout',operationId:op(),expectedVersion:1,tournamentId:base.tournamentId,tournamentVersion:1,reviewed:true,layout,templateBase64:bytes.toString('base64')};
const editCall=(body,role='admin')=>archive.saveEntryDocument({db,verifiedLineSubject:subjects[role],body,auditHmacKey:key,now});
await assert.rejects(editCall(edit,'alice'),e=>e.code==='forbidden');
await assert.rejects(editCall({...edit,reviewed:false}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');
await assert.rejects(editCall({...edit,tournamentVersion:2}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(editCall({...edit,layout:{...layout,rows:[{...layout.rows[0],cell:'O23'}]}}),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');
const changed=await editCall(edit);assert.equal(changed.version,2);assert.deepEqual(await editCall(edit),changed);await assert.rejects(editCall({...edit,operationId:op()}),e=>e.detail==='ENTRY_STALE');assert.equal((await archive.readEntryDocument({...args,verifiedLineSubject:subjects.admin})).version,2);assert.equal(db0.prepare('SELECT count(*) n FROM app_entry_shared_layouts').get().n,2);
console.log('registration layout re-edit: admin, review, stale version, fixed cell, exact replay, preserved prior version OK');
// Legacy receipt replay is still exact and does not start a fresh registration.
const oldBody={...legacy,tournamentId:'legacy-cup',operationId:op()};const oldResult=await call('saveEntryTournament','admin',oldBody);assert.deepEqual((await publicSave(oldBody)).data,oldResult);await assert.rejects(publicSave({...oldBody,name:'changed'}),e=>e.code==='conflict');
const manual={...base,tournamentId:'manual-cup',operationId:op(),registration:{reviewed:true,layout:null}};delete manual.originals;const manualResult=(await legacyFixture(manual)).data;assert.equal(manualResult.version,1);assert.equal(db0.prepare("SELECT recruitment_open FROM app_entry_tournaments WHERE tournament_id='manual-cup'").get().recruitment_open,0);
console.log('registration transaction: permission, deadline, review, overlap, template hash, rollback, lost reply, replay, closed status, admin-only layout OK');
const equal={...manual,tournamentId:'same-deadline',operationId:op(),recruitmentDeadline:'2026-12-10T08:00:00.000Z',associationDeadlineAt:'2026-12-10T08:00:00.000Z'};await assert.rejects(legacyFixture({...equal,recruitmentDeadline:'2026-12-10T08:01:00.000Z'}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');assert.equal((await legacyFixture(equal)).data.version,1);await assert.rejects(legacyFixture({...equal,tournamentId:'invalid-slot',operationId:op(),scheduleOverrides:[{categoryId:'single',rankKey:'',eventDate:null,venue:null,recruitmentDeadline:'2026-12-10T08:01:00.000Z',associationDeadlineAt:null}]}),e=>e.detail==='ENTRY_ASSOCIATION_DEADLINE');console.log('same deadline accepted, one minute later and invalid override rejected');
const rankedCategories=[{...base.categories[0],ranks:['2部','3部']}],sheet=layout.rows[0].sheet;
const blocks=[{id:'b2a',categoryId:'single',rankKey:'2部',sheet,first:'O24',last:'Q26',step:1},{id:'b2b',categoryId:'single',rankKey:'2部',sheet,first:'O27',last:'Q29',step:1},{id:'b3',categoryId:'single',rankKey:'3部',sheet,first:'O30',last:'Q35',step:1}];
const blockRows=blocks.map((b,i)=>({...layout.rows[0],blockId:b.id,cell:b.first,capacity:i===2?6:3}));
const v2={version:2,templateHash:hash,blocks,rows:blockRows,common:[]};
const multiBody={...base,tournamentId:'ranked-cup',operationId:op(),categories:rankedCategories,registration:{reviewed:true,layout:v2}};
for(const bad of [{...v2,blocks:blocks.slice(0,2),rows:blockRows.slice(0,2)},{...v2,blocks:blocks.map((b,i)=>i===1?{...b,first:'O25',last:'Q27'}:b)},{...v2,blocks:blocks.map((b,i)=>i===1?{...b,rankKey:''}:b)},{...v2,rows:blockRows.map((r,i)=>i===1?{...r,cell:'O24'}:r)},{...v2,common:[{sheet,cell:'P25',key:'clubName'}]}])await assert.rejects(legacyFixture({...multiBody,registration:{reviewed:true,layout:bad}}),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');
const multiSaved=(await legacyFixture(multiBody)).data;assert.equal(multiSaved.registrationLayout.version,1);const multiRead=await archive.readEntryDocument({db,body:{mode:'registration-layout',tournamentId:'ranked-cup'},auditHmacKey:key,now,verifiedLineSubject:subjects.admin});assert.equal(multiRead.settings.version,2);assert.deepEqual(multiRead.settings.blocks,blocks);
const skipBody={...base,tournamentId:'explicit-skip-cup',operationId:op(),registration:{reviewed:true,layout:null,skipExcel:true}};assert.equal((await legacyFixture(skipBody)).data.excelNotConfigured,true);assert.deepEqual((await legacyFixture(skipBody)).data,(await legacyFixture(skipBody)).data);await assert.rejects(legacyFixture({...skipBody,registration:{reviewed:true,layout,skipExcel:true}}),e=>e.detail==='ENTRY_REGISTRATION_LAYOUT');
assert.equal(db0.prepare('SELECT count(*) n FROM app_entry_originals WHERE tournament_id=?').get('explicit-skip-cup').n,1);
for(const old of [base,manual,equal,multiBody,skipBody]){await assert.rejects(publicSave({...old,tournamentId:'fresh-'+old.tournamentId,operationId:op()}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');assert.deepEqual((await publicSave(old)).data,(await legacyFixture(old)).data);}
assert.equal(db0.prepare("SELECT count(*) n FROM app_entry_tournaments WHERE tournament_id LIKE 'fresh-%'").get().n,0);
console.log('PASS public new registration requires simple-v1; five exact historical receipt replays and legacy edit retained');
console.log('registration v2: multi-block/rank coverage, overlap/bounds rejection, explicit skip with original retained OK');


// A divided export is one immutable archive version, never a sequence of
// partial saves. The server verifies current required part count, ZIP envelope
// and each XLSX structure, but (like single XLSX) not the values of every cell.
const {spawnSync}=require('node:child_process');
function splitFixture(names=['entry-1.xlsx','entry-2.xlsx'],content=bytes){const r=spawnSync('python3',['-c',`import io,zipfile,sys,json
buf=io.BytesIO(); raw=sys.stdin.buffer.read()
with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_STORED) as z:
 for name in json.loads(sys.argv[1]): z.writestr(name,raw)
sys.stdout.buffer.write(buf.getvalue())`,JSON.stringify(names)],{input:content,maxBuffer:1048576});assert.equal(r.status,0,String(r.stderr));return r.stdout;}
for(let i=0;i<7;i++){await call('changeEntryApplication','admin',{operationId:op(),applicationId:'split-app-'+i,tournamentId:'ranked-cup',expectedVersion:0,ownerMemberId:'alice',categoryId:'single',action:'approve',rank:'2部',players:[{memberId:null,name:'架空選手'+i,affiliation:'架空所属',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false});}
const {readEntryExport}=await import('../d1-staging/app-native/tournament-entry-export.mjs');
const snap=await readEntryExport({db,verifiedLineSubject:subjects.admin,body:{tournamentId:'ranked-cup',associationYear:2027},now});assert.equal(snap.applications.length,7);
const split=splitFixture(),copy={mode:'copy',operationId:op(),expectedVersion:0,tournamentId:'ranked-cup',associationYear:2027,snapshotHash:await archive.entrySnapshotHash(snap),fileBase64:split.toString('base64'),originalVersion:1,originalHash:hash,registrationVersion:1,splitCount:2,splitTemplateHash:hash};
const {preparedSubmissionBytes,submissionBytes}=await import('../d1-staging/app-native/tournament-entry-originals.mjs');assert.deepEqual(Buffer.from(preparedSubmissionBytes(copy.fileBase64,2)),split);assert.throws(()=>submissionBytes(copy.fileBase64));
const badCRC=Buffer.from(split);badCRC[30+badCRC.readUInt16LE(26)+badCRC.readUInt16LE(28)+10]^=1;
for(const bad of [splitFixture(['entry-1.xlsx','entry-3.xlsx']),splitFixture(['entry-1.xlsx','entry-2.xlsx','entry-3.xlsx']),splitFixture(['entry-1.xlsx','../entry-2.xlsx']),splitFixture(undefined,Buffer.from('not xlsx')),badCRC])assert.throws(()=>preparedSubmissionBytes(bad.toString('base64'),2));
await assert.rejects(editCall(copy,'alice'),e=>e.code==='forbidden');
for(const bad of [{splitCount:3,fileBase64:splitFixture(['entry-1.xlsx','entry-2.xlsx','entry-3.xlsx']).toString('base64')},{splitTemplateHash:'0'.repeat(64)},{registrationVersion:0},{snapshotHash:'0'.repeat(64)}])await assert.rejects(editCall({...copy,...bad}),e=>['invalid_input','conflict'].includes(e.code));
const {splitCount:omitted,splitTemplateHash:omittedHash,...partial}=copy;await assert.rejects(editCall({...partial,fileBase64:bytes.toString('base64')}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');
failAudit=true;await assert.rejects(editCall(copy),e=>e.code==='result_unknown');failAudit=false;assert.equal(db0.prepare('SELECT count(*) n FROM app_entry_submission_copies').get().n,0);
lose=true;const c=await editCall(copy);assert.equal(c.splitCount,2);assert.equal(c.version,1);assert.deepEqual(await editCall(copy),c);assert.equal(db0.prepare('SELECT count(*) n FROM app_entry_submission_copies').get().n,1);
const read=(body,role='admin')=>archive.readEntryDocument({db,verifiedLineSubject:subjects[role],body,now});
const copyRead=await read({mode:'copy',tournamentId:'ranked-cup',version:1});assert.equal(copyRead.splitCount,2);assert.equal(copyRead.fileBase64,copy.fileBase64);await assert.rejects(read({mode:'copy',tournamentId:'ranked-cup',version:1},'alice'),e=>e.code==='forbidden');
const list=await read({mode:'list',tournamentId:'ranked-cup'});assert.equal(list.copies[0].splitCount,2);assert.equal(list.copies[0].applicationCount,7);assert.equal(list.copies[0].comparison,'current');assert(!JSON.stringify(list).includes(copy.fileBase64));
const mark={mode:'submitted',operationId:op(),expectedVersion:0,tournamentId:'ranked-cup',copyVersion:1,contentHash:c.contentHash};await assert.rejects(editCall(mark),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');await assert.rejects(editCall({...mark,allPartsSubmitted:1}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');await assert.rejects(editCall({...mark,allPartsSubmitted:2},'alice'),e=>e.code==='forbidden');
const submitted=await editCall({...mark,allPartsSubmitted:2});assert.equal(submitted.submissionRevision,1);assert.deepEqual(await editCall({...mark,allPartsSubmitted:2}),submitted);
await editCall({mode:'submission-correction',operationId:op(),expectedVersion:1,tournamentId:'ranked-cup',copyVersion:1,contentHash:c.contentHash,reason:'架空の訂正'});assert.equal((await read({mode:'list',tournamentId:'ranked-cup'})).latestSubmittedVersion,0);
await editCall({mode:'registration-layout',operationId:op(),expectedVersion:1,tournamentId:'ranked-cup',tournamentVersion:1,reviewed:true,layout:v2,templateBase64:bytes.toString('base64')});assert.equal((await read({mode:'list',tournamentId:'ranked-cup'})).copies[0].comparison,'changed');assert.deepEqual(await read({mode:'copy',tournamentId:'ranked-cup',version:1}),copyRead);
await assert.rejects(editCall({...copy,expectedVersion:1,operationId:op()}),e=>e.detail==='ENTRY_STALE');
// Preserve optional original archiving: the exact template hash is still
// matched to the registered layout even when no original version is linked.
const {originalVersion:unusedVersion,originalHash:unusedHash,...unlinked}=copy;
const c2=await editCall({...unlinked,registrationVersion:2,expectedVersion:1,operationId:op()});assert.equal(c2.version,2);assert.equal(c2.splitCount,2);assert.equal((await read({mode:'list',tournamentId:'ranked-cup'})).copies[0].originalVersion,null);
console.log('split archive: exact count, invalid ZIP, partial-copy refusal, authorization, rollback/replay, atomic bytes, all-part mark/correction, stale layout, unlinked original OK');
// Erroneous registration deletion: keep original, audit and receipt, hide the
// tombstone from lists, forbid edits/recreation/applications/document writes.
const deletion={operationId:op(),tournamentId:base.tournamentId,expectedVersion:1,action:'delete'};
await assert.rejects(publicSave(deletion,'alice'),e=>e.code==='forbidden');
await assert.rejects(publicSave({...deletion,expectedVersion:2}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(publicSave({...deletion,tournamentId:'ranked-cup'}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
const openBody={...manual,tournamentId:'open-delete-test',operationId:op()};await legacyFixture(openBody);const {registration:oldReview,...openLegacy}=openBody;await publicSave({...openLegacy,operationId:op(),expectedVersion:1,recruitmentOpen:true});await assert.rejects(publicSave({...deletion,tournamentId:openBody.tournamentId,expectedVersion:2}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
assert((await call('readEntryTournaments','admin',{})).tournaments.find(t=>t.tournamentId===base.tournamentId).canDelete);
failAudit=true;await assert.rejects(publicSave(deletion),e=>e.code==='result_unknown');failAudit=false;assert.equal(db0.prepare('SELECT version FROM app_entry_tournaments WHERE tournament_id=?').get(base.tournamentId).version,1);
lose=true;const deleted=(await publicSave(deletion)).data;assert.equal(deleted.deleted,true);assert.deepEqual((await publicSave(deletion)).data,deleted);assert.equal((await call('lookupEntryOperation','admin',{kind:'tournament',operationId:deletion.operationId})).result.deleted,true);
assert(!(await call('readEntryTournaments','admin',{})).tournaments.some(t=>t.tournamentId===base.tournamentId));assert(!(await call('readEntryTournaments','alice',{})).tournaments.some(t=>t.tournamentId===base.tournamentId));
assert.equal(db0.prepare('SELECT count(*) n FROM app_entry_originals WHERE tournament_id=?').get(base.tournamentId).n,1);assert.equal((await read({mode:'original',tournamentId:base.tournamentId,version:1})).fileBase64,base.originals.template);
await assert.rejects(publicSave({...base,operationId:op()}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
const {registration:dropReview,originals:dropOriginal,...editDeleted}=base;await assert.rejects(publicSave({...editDeleted,operationId:op(),expectedVersion:2}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
await assert.rejects(editCall({...edit,operationId:op(),expectedVersion:2,tournamentVersion:2}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
await assert.rejects(readEntryExport({db,verifiedLineSubject:subjects.admin,body:{tournamentId:base.tournamentId,associationYear:2027},now}),e=>e.code==='not_found');
await reject('changeEntryApplication','admin',{operationId:op(),applicationId:'deleted-app',tournamentId:base.tournamentId,expectedVersion:0,ownerMemberId:'alice',categoryId:'single',action:'approve',rank:null,players:[{memberId:null,name:'架空選手',affiliation:'架空',gender:'male',consent:true}],reason:'',memo:'',ackExternalDuplicate:false},'not_found');
console.log('deletion: administrator only, protected open/applications, stale version, rollback, lost reply/replay, audit/original retention and resurrection/write refusal OK');


// #731: simple registration uses the actual public route and the same atomic
// original/operation storage; no transfer mapping is created.
const simpleCategory=(id,name,playerCount,genderRule,ranks=[],fields=[])=>({id,name,playerCount,genderRule,ranks,fields});
const simpleCats=[simpleCategory('MD','男子ダブルス',2,'male'),simpleCategory('TD-XM','男子2女子1トリダブ',3,'trio_2m1f',['1部','2部','3部','4部','5部'],[tka,{id:'entry-age',label:'年齢',scope:'player',type:'number',required:false,maxLength:3,choices:[]},{id:'entry-team-name',label:'チーム名',scope:'team',type:'text',required:true,maxLength:10,choices:[]}]),simpleCategory('TEAM','チーム',6,'any')];
const simpleSchedules=simpleCats.map((c,i)=>({categoryId:c.id,rankKey:'',eventDate:'2027-05-'+String(i+10),venue:'架空会場'+(i+1),recruitmentDeadline:null,associationDeadlineAt:null}));
const simple={operationId:op(),tournamentId:'simple-v1-cup',expectedVersion:0,name:'架空簡易大会',eventDate:'2027-05-10',venue:'架空会場1',recruitmentOpen:false,multipleCategoriesAllowed:false,recruitmentDeadline:'2027-04-01T14:59:00.000Z',associationDeadline:'2027-04-02',associationDeadlineAt:'2027-04-02T14:59:00.000Z',categories:simpleCats,scheduleOverrides:simpleSchedules,eligibilityNotice:'架空案内',registration:{mode:'simple-v1',reviewed:true,layout:null,skipExcel:true},originals:{template:bytes.toString('base64'),guidance:Buffer.from('%PDF-1.4\n% fictional\n%%EOF\n').toString('base64')}};
await assert.rejects(publicSave(simple,'alice'),e=>e.code==='forbidden');
const badSimple=[{recruitmentOpen:true},{multipleCategoriesAllowed:true},{categories:[]},{categories:[...simpleCats,simpleCategory('MS','男子シングルス',1,'male')]},{scheduleOverrides:simpleSchedules.slice(0,2)},{eventDate:'2027-05-11'},{venue:'架空会場2'},{categories:simpleCats.map(c=>c.id==='TEAM'?{...c,playerCount:3}:c)},{categories:simpleCats.map(c=>c.id==='MD'?{...c,ranks:['2部']}:c)},{categories:simpleCats.map(c=>c.id==='TD-XM'?{...c,fields:[]}:c)},{categories:simpleCats.map(c=>c.id==='MD'?{...c,id:'TD-AF'}:c)},{registration:{...simple.registration,layout}},{registration:{...simple.registration,skipExcel:false}},{registration:{...simple.registration,mode:'unknown'}},{registration:{...simple.registration,templateBase64:base.originals.template}},{recruitmentDeadline:'2027-04-02T15:00:00.000Z'}];
for(const bad of badSimple)await assert.rejects(publicSave({...simple,...bad}),e=>e.code==='invalid_input');
const countSimple=table=>db0.prepare('SELECT count(*) n FROM '+table+' WHERE tournament_id=?').get(simple.tournamentId).n;
await assert.rejects(publicSave(simple),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
// Seed an already-existing historical Excel original via the internal legacy fixture.
failAudit=true;await assert.rejects(legacyFixture(simple),e=>e.code==='result_unknown');failAudit=false;
for(const table of ['app_entry_tournaments','app_entry_categories','app_entry_originals','app_entry_guidance_originals','app_entry_schedule_overrides'])assert.equal(countSimple(table),0,table);
lose=true;const simpleReceipt=(await legacyFixture(simple)).data;assert.equal(simpleReceipt.version,1);assert.deepEqual((await publicSave(simple)).data,simpleReceipt);assert.equal((await call('lookupEntryOperation','admin',{kind:'tournament',operationId:simple.operationId})).result.version,1);
assert.equal(countSimple('app_entry_originals'),1);assert.equal(countSimple('app_entry_guidance_originals'),1);assert.equal(countSimple('app_entry_categories'),3);assert.equal(countSimple('app_entry_schedule_overrides'),3);assert.equal(simpleReceipt.registrationLayout,undefined);
assert.equal(db0.prepare('SELECT recruitment_open FROM app_entry_tournaments WHERE tournament_id=?').get(simple.tournamentId).recruitment_open,0);
assert.equal(db0.prepare('SELECT file_base64 FROM app_entry_originals WHERE tournament_id=?').get(simple.tournamentId).file_base64,simple.originals.template);assert.equal(db0.prepare('SELECT file_base64 FROM app_entry_guidance_originals WHERE tournament_id=?').get(simple.tournamentId).file_base64,simple.originals.guidance);
const simpleRead=(await call('readEntryTournaments','admin',{})).tournaments.find(t=>t.tournamentId===simple.tournamentId);assert.equal(simpleRead.accepting,false);assert.deepEqual(simpleRead.categories.map(c=>c.id).sort(),['MD','TD-XM','TEAM'].sort());assert.equal(simpleRead.categories.find(c=>c.id==='TD-XM').options[0].eventDate,'2027-05-11');assert.equal(simpleRead.categories.find(c=>c.id==='TEAM').playerCount,6);assert(!(await call('readEntryTournaments','alice',{})).tournaments.some(t=>t.tournamentId===simple.tournamentId));
console.log('simple-v1: admin-only, 16 invalid requests, rollback, lost-reply recovery, original retention, no mapping, 3 category schedules, closed draft projection OK');

// Public roster modes: published only, per-event privacy, documents and dates.
const rosterCall=(m,body,time=now)=>call('readEntryTournaments',m,body,time);
await assert.rejects(rosterCall('alice',{mode:'public-roster',tournamentId:simple.tournamentId}),e=>e.code==='not_found');
await assert.rejects(rosterCall('alice',{mode:'public-document',tournamentId:simple.tournamentId,kind:'guidance',version:1}),e=>e.code==='not_found');
const {registration:unusedSimpleRegistration,originals:unusedSimpleOriginals,...simpleEdit}=simple;
await publicSave({...simpleEdit,operationId:op(),expectedVersion:1,recruitmentOpen:true});
// Fictional members include known and unset genders. Never transport birthdays.
db0.prepare('INSERT OR REPLACE INTO app_entry_member_profiles(member_id,gender,birth_date,version) VALUES(?,?,?,1)').run('alice','female','1990-01-01');
db0.prepare('INSERT OR REPLACE INTO app_entry_member_profiles(member_id,gender,birth_date,version) VALUES(?,?,?,1)').run('bob','male','1991-01-01');
db0.prepare('UPDATE members SET name_kana=? WHERE member_id=?').run('アリス','alice');
const trioRequest={operationId:op(),applicationId:'public-trio',tournamentId:simple.tournamentId,expectedVersion:0,ownerMemberId:'alice',categoryId:'TD-XM',action:'approve',rank:'3部',players:[{memberId:'alice'},{memberId:'other'},{memberId:null,name:'架空外部選手',kana:'かくう がいぶせんしゅ',affiliation:'',gender:null,consent:true}],reason:'',memo:'非公開メモ',ackExternalDuplicate:false,answers:{team:{'entry-team-name':'架空チーム'},players:[{'entry-tka-role':'T','entry-age':null},{'entry-tka-role':'K','entry-age':null},{'entry-tka-role':'A','entry-age':35}]}};
for(const age of [-1,131,1.5])await reject('changeEntryApplication','admin',{...trioRequest,answers:{...trioRequest.answers,players:[...trioRequest.answers.players.slice(0,2),{'entry-tka-role':'A','entry-age':age}]}},'invalid_input','ENTRY_FIELDS');
await reject('changeEntryApplication','admin',{...trioRequest,answers:{...trioRequest.answers,players:[{'entry-tka-role':'T','entry-age':30},...trioRequest.answers.players.slice(1)]}},'invalid_input','ENTRY_FIELDS');
await call('changeEntryApplication','admin',trioRequest);
await call('changeEntryApplication','admin',{operationId:op(),applicationId:'private-pending',tournamentId:simple.tournamentId,expectedVersion:0,ownerMemberId:'bob',categoryId:'MD',action:'submit',rank:null,players:[{memberId:'bob'},{memberId:null,name:'非公開選手',affiliation:'',gender:null,consent:true}],reason:'',memo:'非公開保留',ackExternalDuplicate:false,answers:{team:{},players:[{},{}]}});
const publicBody={mode:'public-roster',tournamentId:simple.tournamentId};const r0=await rosterCall('bob',publicBody);assert.equal(r0.past,false);assert.equal(r0.approved.length,1);assert.equal(r0.pendingCounts.MD,1);assert.equal(r0.approved[0].teamName,'架空チーム');assert.deepEqual(r0.approved[0].players.map(p=>[p.name,p.kana,p.role]),[['alice','アリス','T'],['other','other','K'],['架空外部選手','カクウガイブセンシュ','A']]);assert(!/非公開|birth_date|birthDate|memberId|entry-age|application_id|memo|gender/.test(JSON.stringify(r0)));assert.equal(r0.documents.length,1);
await assert.rejects(rosterCall('bob',{mode:'public-document',tournamentId:simple.tournamentId,kind:'template',version:1}),e=>e.code==='not_found');await assert.rejects(rosterCall('inactive',publicBody),e=>e.code==='forbidden');await assert.rejects(rosterCall('bob',{...publicBody,extra:1}),e=>e.code==='invalid_input');await assert.rejects(rosterCall('bob',{mode:'public-document',tournamentId:simple.tournamentId,kind:'submission',version:1}),e=>e.code==='invalid_input');
const beforeLast=new Date('2027-05-12T14:59:59Z'),afterLast=new Date('2027-05-12T15:00:00Z');assert.equal((await rosterCall('bob',publicBody,beforeLast)).past,false);assert.equal((await rosterCall('bob',publicBody,afterLast)).past,true);assert(!(await rosterCall('bob',{mode:'past-index'},beforeLast)).events.some(t=>t.tournamentId===simple.tournamentId));assert((await rosterCall('bob',{mode:'past-index'},afterLast)).events.some(t=>t.tournamentId===simple.tournamentId));assert.equal((await rosterCall('bob',publicBody,afterLast)).approved.length,1);assert.equal((await rosterCall('bob',publicBody,afterLast)).approved[0].teamName,'架空チーム');
// Simulate a legacy stale answer after its field was disabled; no private answer may be projected.
const teamFields=db0.prepare('SELECT fields_json FROM app_entry_categories WHERE tournament_id=? AND category_id=?').get(simple.tournamentId,'TD-XM').fields_json;
try{db0.prepare('UPDATE app_entry_categories SET fields_json=? WHERE tournament_id=? AND category_id=?').run(JSON.stringify(JSON.parse(teamFields).filter(f=>f.id!=='entry-team-name')),simple.tournamentId,'TD-XM');for(const time of [beforeLast,afterLast]){const hidden=await rosterCall('bob',publicBody,time);assert(!Object.hasOwn(hidden.approved[0],'teamName'));assert(!JSON.stringify(hidden).includes('架空チーム'));}}finally{db0.prepare('UPDATE app_entry_categories SET fields_json=? WHERE tournament_id=? AND category_id=?').run(teamFields,simple.tournamentId,'TD-XM');}
assert(!r0.categories.some(c=>c.options.some(o=>o.eventDate==='2027-05-09')));
const candidates=(await rosterCall('bob',{})).availableMembers;assert.deepEqual(candidates.find(p=>p.memberId==='alice'),{memberId:'alice',name:'alice',kana:'アリス',maleEligible:false,femaleEligible:true});assert.equal(candidates.find(p=>p.memberId==='other').maleEligible,true);assert.equal(candidates.find(p=>p.memberId==='other').femaleEligible,true);assert(!JSON.stringify(candidates).includes('1990-01-01'));
const memberOwn=(await rosterCall('alice',{})).tournaments.find(t=>t.tournamentId===simple.tournamentId).applications.find(a=>a.applicationId==='public-trio');assert.equal(memberOwn.players[2].kana,'カクウガイブセンシュ');const exportPublic=(await readEntryExport({db,verifiedLineSubject:subjects.admin,body:{tournamentId:simple.tournamentId,associationYear:2027},now})).applications.find(a=>a.applicationId==='public-trio');assert.equal(exportPublic.players[2].kana,'カクウガイブセンシュ');assert.equal(exportPublic.players[2].age,35);assert.equal(exportPublic.players[0].age,37);
console.log('PASS public roster: published-only, active member, grouped approved only, pending count, TKA and kana, private fields absent, age validation, original access, final JST day boundary, candidate flags');

// Management and self-service separation. Admin review gets computed age only,
// general submissions cannot read other applications or use admin privileges.
const adminList=await rosterCall('admin',{}),adminEvent=adminList.tournaments.find(t=>t.tournamentId===simple.tournamentId),adminTrio=adminEvent.applications.find(a=>a.applicationId==='public-trio');
assert(adminEvent.simpleRegistration);assert.deepEqual(adminTrio.players.map(p=>p.age),[37,null,35]);assert(!JSON.stringify(adminTrio).includes('1990-01-01'));assert(!Object.hasOwn(memberOwn.players[0],'age'));assert.equal(exportPublic.players[0].birthDate,null);
assert(!Object.hasOwn(adminEvent.applications.find(a=>a.applicationId==='private-pending').players[0],'age'));
const selfReq={operationId:op(),applicationId:'self-admin',tournamentId:simple.tournamentId,expectedVersion:0,ownerMemberId:'admin',categoryId:'TEAM',action:'submit',rank:null,players:[{memberId:'admin'},...Array.from({length:5},(_,i)=>({memberId:null,name:'架空自己選手'+i,affiliation:'',gender:null,consent:true}))],reason:'',memo:'',ackExternalDuplicate:false,answers:{team:{},players:Array.from({length:6},()=>({}))},selfService:true};
const cutoff=new Date('2027-04-01T15:00:00Z');
await assert.rejects(call('changeEntryApplication','admin',selfReq,cutoff),e=>e.code==='forbidden');
await reject('changeEntryApplication','admin',{...selfReq,action:'approve'},'forbidden');await reject('changeEntryApplication','admin',{...selfReq,ownerMemberId:'bob'},'forbidden');
assert.equal((await call('changeEntryApplication','admin',selfReq)).status,'pending');
await reject('changeEntryApplication','alice',{...trioRequest,operationId:op(),expectedVersion:1,action:'reject',reason:'架空'},'forbidden');
const tclose={...simpleEdit,operationId:op(),expectedVersion:2,recruitmentOpen:false};await publicSave(tclose);const ended=(await rosterCall('admin',{})).tournaments.find(t=>t.tournamentId===simple.tournamentId);assert(!ended.accepting&&!ended.canDelete&&ended.applications.length===3);await reject('changeEntryApplication','admin',{...selfReq,operationId:op(),expectedVersion:1,action:'edit'},'forbidden');await publicSave({...tclose,operationId:op(),expectedVersion:3,recruitmentOpen:true});assert((await rosterCall('admin',{})).tournaments.find(t=>t.tournamentId===simple.tournamentId).accepting);
console.log('PASS management: age-only projection, self-service deadline/owner/admin action guard, admin close/reopen with existing entries retained');
// New-style editing is constrained by the same category/schedule rules as creation.
const editBase={...simpleEdit,expectedVersion:4,recruitmentOpen:true,operationId:op()};
const movedSchedules=editBase.scheduleOverrides.map(x=>x.categoryId==='MD'?{...x,venue:'架空変更会場'}:x);
const moved={...editBase,venue:'架空変更会場',scheduleOverrides:movedSchedules};
await assert.rejects(publicSave(moved),e=>e.detail==='ENTRY_REASON_REQUIRED');
await assert.rejects(publicSave({...moved,scheduleChangeReason:'架空変更',multipleCategoriesAllowed:true}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');
const movedResult=(await publicSave({...moved,scheduleChangeReason:'架空変更'})).data;assert.equal(movedResult.version,5);assert.deepEqual((await publicSave({...moved,scheduleChangeReason:'架空変更'})).data,movedResult);
const beforeDocs=db0.prepare('SELECT content_hash FROM app_entry_originals WHERE tournament_id=?').all(simple.tournamentId);assert.equal(beforeDocs.length,1);
const fresh={...simple,tournamentId:'edit-fresh',operationId:op()};await assert.rejects(publicSave(fresh),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');await legacyFixture(fresh);const {registration:discardRegistration,originals:discardOriginals,...freshEdit}=fresh;
const fewer={...freshEdit,expectedVersion:1,operationId:op(),categories:[simpleCats[0]],scheduleOverrides:[simpleSchedules[0]]};
await assert.rejects(publicSave({...fewer,categories:[{...fewer.categories[0],name:'任意の種目'}]}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');
await assert.rejects(publicSave({...fewer,scheduleOverrides:[]}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');
const edited=(await publicSave(fewer)).data;assert.equal(edited.version,2);assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_categories WHERE tournament_id=?').get(fresh.tournamentId).n,1);assert.deepEqual(db0.prepare('SELECT content_hash FROM app_entry_originals WHERE tournament_id=?').all(fresh.tournamentId),beforeDocs);
console.log('PASS simple edit: fixed shape, existing claims, required schedule reason, exact replay, draft category changes, original retention');


// Multiple same-kind documents: explicitly shared version manifest, old private
// archive versions never leak; no partial transaction or historical overwrite.
const pdf=n=>Buffer.from('%PDF-1.4\n% fictional '+n+'\n%%EOF\n').toString('base64');
const doc=(name,n,replaceVersion=null)=>({kind:'guidance',name,replaceVersion,fileBase64:pdf(n)});
const {originals:skipOriginals,...plain}=simple;
const multiDocs={...plain,tournamentId:'multiple-docs',operationId:op(),attachments:[doc('大会要項.pdf',1),doc('会場案内.pdf',2)]};
await assert.rejects(publicSave({...multiDocs,attachments:[{kind:'template',name:'申込書.xlsx',replaceVersion:null,fileBase64:simple.originals.template}]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
await assert.rejects(publicSave(multiDocs,'alice'),e=>e.code==='forbidden');
for(const changes of [[doc('../test.pdf',1)],[doc('bad.xlsx',1)],[doc('a.pdf',1,1)],[doc('a.pdf',1),doc('b.pdf',1)],Array.from({length:7},(_,i)=>doc('a'+i+'.pdf',i))])await assert.rejects(publicSave({...multiDocs,attachments:changes}),e=>['invalid_input','conflict'].includes(e.code));
await assert.rejects(publicSave({...multiDocs,originals:simple.originals}),e=>e.code==='invalid_input');
const largePdf=Buffer.from('%PDF-1.4\n'+' '.repeat(800000)+'\n%%EOF\n').toString('base64');await assert.rejects(publicSave({...multiDocs,attachments:[{...doc('large1.pdf',1),fileBase64:largePdf},{...doc('large2.pdf',2),fileBase64:largePdf}]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
failAudit=true;await assert.rejects(publicSave(multiDocs),e=>e.code==='result_unknown');failAudit=false;
assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_tournaments WHERE tournament_id=?').get(multiDocs.tournamentId).n,0);
lose=true;const initial=(await publicSave(multiDocs)).data;assert.equal(initial.publicDocuments.length,2);assert.deepEqual((await publicSave(multiDocs)).data,initial);
const {registration:unusedMultiReg,attachments:unusedMultiDocs,...multiEdit}=multiDocs;
const docsBody={mode:'public-roster',tournamentId:multiDocs.tournamentId};await assert.rejects(rosterCall('bob',docsBody),e=>e.code==='not_found');
assert.equal((await rosterCall('admin',{})).tournaments.find(t=>t.tournamentId===multiDocs.tournamentId).documents.length,2);
await publicSave({...multiEdit,operationId:op(),expectedVersion:1,recruitmentOpen:true});
const getDoc=(kind,version,m='bob')=>rosterCall(m,{mode:'public-document',tournamentId:multiDocs.tournamentId,kind,version});
assert.equal((await getDoc('guidance',1)).fileBase64,pdf(1));assert.equal((await getDoc('guidance',2)).fileBase64,pdf(2));
// Old archive can hold a private extra original; it must not replace the public list.
await editCall({mode:'guidance-original',operationId:op(),expectedVersion:2,tournamentId:multiDocs.tournamentId,fileBase64:pdf(3)});
await assert.rejects(getDoc('guidance',3),e=>e.code==='not_found');assert.equal((await rosterCall('bob',docsBody)).documents.length,2);
const change={...multiEdit,operationId:op(),expectedVersion:2,recruitmentOpen:true,attachments:[doc('変更後要項.pdf',4,1),doc('注意事項.pdf',5)]};
await assert.rejects(publicSave({...change,attachments:[doc('不正差替.pdf',4,3)]}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(publicSave({...change,attachments:[doc('重複.pdf',2)]}),e=>e.detail==='ENTRY_ORIGINAL_EXISTS');
await assert.rejects(publicSave({...change,attachments:[doc('重複1.pdf',4,1),doc('重複2.pdf',5,1)]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
failAudit=true;await assert.rejects(publicSave(change),e=>e.code==='result_unknown');failAudit=false;assert.equal((await getDoc('guidance',1)).fileBase64,pdf(1));
lose=true;const changedDocs=(await publicSave(change)).data;assert.equal(changedDocs.version,3);assert.deepEqual((await publicSave(change)).data,changedDocs);assert.equal(changedDocs.publicDocuments.length,3);
const publicDocs=(await rosterCall('bob',docsBody)).documents;assert.deepEqual(publicDocs.filter(d=>d.kind==='guidance').map(d=>[d.version,d.name]),[[4,'変更後要項.pdf'],[2,'会場案内.pdf'],[5,'注意事項.pdf']]);
await assert.rejects(getDoc('guidance',1),e=>e.code==='not_found');await assert.rejects(getDoc('guidance',3),e=>e.code==='not_found');assert.equal((await getDoc('guidance',4)).fileBase64,pdf(4));assert.equal((await getDoc('guidance',2)).fileBase64,pdf(2));assert.equal((await getDoc('guidance',5)).fileBase64,pdf(5));await assert.rejects(getDoc('guidance',4,'inactive'),e=>e.code==='forbidden');
assert.deepEqual(db0.prepare('SELECT version,file_base64 FROM app_entry_guidance_originals WHERE tournament_id=? ORDER BY version').all(multiDocs.tournamentId).map(x=>[x.version,x.file_base64]),Array.from({length:5},(_,i)=>[i+1,pdf(i+1)]));
await assert.rejects(publicSave({...change,operationId:op()}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(publicSave({...multiEdit,operationId:op(),expectedVersion:3,recruitmentOpen:true,attachments:[doc('追加1.pdf',6),doc('追加2.pdf',7),doc('追加3.pdf',8),doc('追加4.pdf',9)]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
await publicSave({...multiEdit,operationId:op(),expectedVersion:3,recruitmentOpen:false});assert.deepEqual((await rosterCall('bob',docsBody)).documents,publicDocs);
assert.deepEqual((await rosterCall('bob',docsBody,new Date('2027-06-01T00:00:00Z'))).documents,publicDocs);
await assert.rejects(publicSave({...multiEdit,tournamentId:'legacy-cup',expectedVersion:1,operationId:op(),attachments:[doc('非対応.pdf',6)]}),e=>e.detail==='ENTRY_REGISTRATION_REVIEW');
console.log('PASS multi-attachment manifest: same-kind creation, private archive exclusion, replace/add, immutable old versions, role/limit/stale, rollback/lost reply/replay, closed/past access');
const rename={...multiEdit,operationId:op(),expectedVersion:4,recruitmentOpen:false,documentRenames:[{kind:'guidance',version:4,name:'正式要項.pdf'}]};
await assert.rejects(publicSave(rename,'alice'),e=>e.code==='forbidden');
for(const [version,name,detail] of [[3,'private.pdf','ENTRY_STALE'],[1,'old.pdf','ENTRY_STALE'],[4,'会場案内.pdf','ENTRY_DOCUMENT_LIMIT'],[4,'bad.xlsx','ENTRY_DOCUMENT_LIMIT'],[4,'bad.PDF','ENTRY_DOCUMENT_LIMIT'],[4,'../bad.pdf','ENTRY_DOCUMENT_LIMIT'],[4,'bad?.pdf','ENTRY_DOCUMENT_LIMIT']])await assert.rejects(publicSave({...rename,documentRenames:[{kind:'guidance',version,name}]}),e=>e.detail===detail);
await assert.rejects(publicSave({...rename,attachments:[doc('差替.pdf',6,4)]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
await assert.rejects(publicSave({...rename,documentRenames:[...rename.documentRenames,...rename.documentRenames]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
failAudit=true;await assert.rejects(publicSave(rename),e=>e.code==='result_unknown');failAudit=false;assert.deepEqual((await rosterCall('bob',docsBody)).documents,publicDocs);
const origRows=db0.prepare('SELECT * FROM app_entry_guidance_originals WHERE tournament_id=? ORDER BY version').all(multiDocs.tournamentId);
const docOps=db0.prepare('SELECT COUNT(*) n FROM app_entry_document_operations').get().n;
lose=true;const renamed=(await publicSave(rename)).data;assert.equal(renamed.version,5);assert.deepEqual((await publicSave(rename)).data,renamed);
assert.deepEqual(db0.prepare('SELECT * FROM app_entry_guidance_originals WHERE tournament_id=? ORDER BY version').all(multiDocs.tournamentId),origRows);assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_document_operations').get().n,docOps);
const changedNames=(await rosterCall('bob',docsBody)).documents;assert.deepEqual(changedNames.map(d=>({...d})),publicDocs.map(d=>({...d,...(d.kind==='guidance'&&d.version===4?{name:'正式要項.pdf'}:{})})));
assert.equal((await getDoc('guidance',4)).fileBase64,pdf(4));
await assert.rejects(publicSave({...rename,operationId:op()}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(publicSave({...rename,documentRenames:[{kind:'guidance',version:4,name:'別名.pdf'}]}),e=>e.code==='conflict');
const audit=db0.prepare('SELECT before_json,after_json FROM app_entry_tournament_operations WHERE operation_id=?').get(rename.operationId);assert.deepEqual(JSON.parse(audit.before_json).documentNames,[{kind:'guidance',version:4,name:'変更後要項.pdf'}]);assert.deepEqual(JSON.parse(audit.after_json).documentRenames,[{kind:'guidance',version:4,previousName:'変更後要項.pdf',name:'正式要項.pdf'}]);
console.log('PASS REV4 metadata-only document rename: authorization, private/version/conflict/extension/duplicate rejection, rollback and replay, unchanged original bytes/versions, public label and audit');
const removal={...multiEdit,operationId:op(),expectedVersion:5,recruitmentOpen:false,documentRemovals:[{kind:'guidance',version:4}]};
await assert.rejects(publicSave(removal,'alice'),e=>e.code==='forbidden');
for(const v of [1,3,99])await assert.rejects(publicSave({...removal,documentRemovals:[{kind:'guidance',version:v}]}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(publicSave({...removal,documentRemovals:[...removal.documentRemovals,...removal.documentRemovals]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
await assert.rejects(publicSave({...removal,documentRenames:[{kind:'guidance',version:4,name:'競合.pdf'}]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
await assert.rejects(publicSave({...removal,attachments:[doc('差替.pdf',6,4)]}),e=>e.detail==='ENTRY_DOCUMENT_LIMIT');
failAudit=true;await assert.rejects(publicSave(removal),e=>e.code==='result_unknown');failAudit=false;
assert.equal((await getDoc('guidance',4)).fileBase64,pdf(4));
lose=true;const removed=(await publicSave(removal)).data;assert.equal(removed.version,6);assert.deepEqual((await publicSave(removal)).data,removed);
assert.deepEqual((await rosterCall('bob',docsBody)).documents,changedNames.filter(d=>d.version!==4));
await assert.rejects(getDoc('guidance',4),e=>e.code==='not_found');
assert.deepEqual(db0.prepare('SELECT * FROM app_entry_guidance_originals WHERE tournament_id=? ORDER BY version').all(multiDocs.tournamentId),origRows);
assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_document_operations').get().n,docOps);
const removalAudit=db0.prepare('SELECT before_json,after_json FROM app_entry_tournament_operations WHERE operation_id=?').get(removal.operationId);
assert.equal(JSON.parse(removalAudit.before_json).removedDocuments[0].contentHash,JSON.parse(removalAudit.after_json).documentRemovals[0].contentHash);
await assert.rejects(publicSave({...removal,operationId:op()}),e=>e.detail==='ENTRY_STALE');
console.log('PASS PDF removal: manifest only, authorization, stale/duplicate/conflicting operations, rollback, replay, original retention and audit');

// Personal data is projected only in the developer route. The role flag is
// supplied by the session-fenced BFF, not the request body.
const routes=entryRoutes('/d1-app/v1/');
const personalRoute=routes.get('/d1-app/v1/tournament-entry/profiles'),profileRoute=routes.get('/d1-app/v1/tournament-entry/profile'),lookupRoute=routes.get('/d1-app/v1/tournament-entry/lookup');
const personalCall=(route,body,authorized=false,role='admin')=>route.run({db,verifiedLineSubject:subjects[role],body,auditHmacKey:key,now,entryPersonalAuthorized:authorized});
assert.equal(personalRoute.developer,true);assert.equal(profileRoute.developer,true);assert.equal(routes.get('/d1-app/v1/tournament-entry/notice').developer,false);
const rows=await db.batch(api.entryProfileStatements(db,now));assert(rows[0].results.every(x=>!Object.hasOwn(x,'gender')&&!Object.hasOwn(x,'birth_date')));
const projection=api.projectEntryProfiles(rows.map(r=>r.results),now);assert(projection.members.every(m=>!Object.hasOwn(m,'gender')&&!Object.hasOwn(m,'birthDate')&&!Object.hasOwn(m,'age')));assert(projection.members.every(m=>m.ranks&&Array.isArray(m.associationYears)));assert.equal(projection.entryNotice.enabled,true);
await assert.rejects(personalCall(personalRoute,{}),e=>e.code==='forbidden');await assert.rejects(personalCall(personalRoute,{entryPersonalAuthorized:true}),e=>e.code==='forbidden');await assert.rejects(personalCall(personalRoute,{},true,'alice'),e=>e.code==='forbidden');
const pp=(await personalCall(personalRoute,{},true)).data;assert.equal(pp.actorMemberId,'admin');const alice=pp.members.find(m=>m.memberId==='alice');assert.equal(alice.birthDate,'1990-01-01');assert.equal(alice.gender,'female');
const pb={operationId:op(),memberId:'alice',expectedVersion:alice.version,gender:'female',birthDate:'1990-02-01'};const before=db0.prepare('SELECT * FROM app_entry_member_profiles WHERE member_id=?').get('alice');await assert.rejects(personalCall(profileRoute,pb),e=>e.code==='forbidden');assert.deepEqual(db0.prepare('SELECT * FROM app_entry_member_profiles WHERE member_id=?').get('alice'),before);
await assert.rejects(personalCall(profileRoute,{...pb,birthDate:'2026-02-30'},true),e=>e.code==='invalid_input');const oldYears=db0.prepare('SELECT * FROM app_entry_association_years WHERE member_id=?').all('alice');lose=true;const updated=(await personalCall(profileRoute,pb,true)).data;assert.equal(updated.version,alice.version+1);assert.deepEqual((await personalCall(profileRoute,pb,true)).data,updated);await assert.rejects(personalCall(profileRoute,{...pb,operationId:op()},true),e=>e.code==='conflict');assert.deepEqual(db0.prepare('SELECT * FROM app_entry_association_years WHERE member_id=?').all('alice'),oldYears);
const lookup={kind:'profile',operationId:pb.operationId};await assert.rejects(personalCall(lookupRoute,lookup),e=>e.code==='forbidden');assert.deepEqual((await personalCall(lookupRoute,lookup,true)).data.result,updated);
const reloaded=(await personalCall(personalRoute,{},true)).data.members.find(m=>m.memberId==='alice');assert.equal(reloaded.birthDate,'1990-02-01');assert.equal(reloaded.version,updated.version);
console.log('PASS developer personal API: redacted normal projection, denied admin/spoof/member, authorized read/write, stale and invalid date, lost reply replay/lookup, unrelated years preserved');


// REV4 related deletion: actual immutable copy, application and layout fixture;
// preview fences related writes and preserves old empty-delete compatibility.
{
 const tid='ranked-cup',preview=(m='admin',time=now)=>call('readEntryTournaments',m,{mode:'delete-preview',tournamentId:tid},time);
 await assert.rejects(preview('alice'),e=>e.code==='forbidden');
 const p=await preview();assert.equal(p.canDelete,true);assert.equal(p.applicationCount,7);assert.equal(p.copyCount,2);assert.equal(typeof p.relatedBasis,'string');
 const elapsed=await preview('admin',new Date('2027-01-10T07:00:00.000Z'));assert.equal(elapsed.canDelete,false);assert.equal(elapsed.relatedBasis,null);
 const oldCopies=db0.prepare('SELECT * FROM app_entry_submission_copies WHERE tournament_id=? ORDER BY version').all(tid),beforeOriginal=db0.prepare('SELECT * FROM app_entry_originals WHERE tournament_id=?').all(tid);
 const request={action:'delete',operationId:op(),tournamentId:tid,expectedVersion:p.version,relatedBasis:p.relatedBasis};
 await assert.rejects(publicSave(request,'alice'),e=>e.code==='forbidden');
 await assert.rejects(publicSave({...request,relatedBasis:'[]'}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
 db0.exec("UPDATE app_entry_applications SET version=version+1 WHERE application_id='split-app-0'");
 await assert.rejects(publicSave(request),e=>e.detail==='ENTRY_DELETE_PROTECTED');
 const fresh=await preview();assert.notEqual(fresh.relatedBasis,p.relatedBasis);
 raceDelete=true;await assert.rejects(publicSave({...request,operationId:op(),relatedBasis:fresh.relatedBasis}),e=>e.code==='result_unknown');
 const latest=await preview();assert.equal(latest.version,p.version);assert.notEqual(latest.relatedBasis,fresh.relatedBasis);
 const before=db0.prepare('SELECT * FROM app_entry_applications WHERE tournament_id=? ORDER BY application_id').all(tid);assert.equal(before.length,7);
 const body={...request,operationId:op(),relatedBasis:latest.relatedBasis};
 failAudit=true;await assert.rejects(publicSave(body),e=>e.code==='result_unknown');failAudit=false;assert.equal((await preview()).version,p.version);
 lose=true;const result=(await publicSave(body)).data;assert.equal(result.deleted,true);assert.deepEqual((await publicSave(body)).data,result);
 for(const m of ['admin','alice','other'])assert(!(await call('readEntryTournaments',m,{})).tournaments.some(t=>t.tournamentId===tid));
 for(const mode of ['list','registration-layout','original-list','guidance-original-list'])await assert.rejects(read({mode,tournamentId:tid}),e=>e.code==='not_found');
 for(const mode of ['original','copy'])await assert.rejects(read({mode,tournamentId:tid,version:1}),e=>e.code==='not_found');
 assert.deepEqual(await read({mode:'layout',templateHash:await api.entryRegistrationLayoutKey(tid)}),{version:0,settings:null});
 await assert.rejects(readEntryExport({db,verifiedLineSubject:subjects.admin,body:{tournamentId:tid,associationYear:2027},now}),e=>e.code==='not_found');
 await assert.rejects(rosterCall('alice',{mode:'public-roster',tournamentId:tid}),e=>e.code==='not_found');
 assert.deepEqual(db0.prepare('SELECT * FROM app_entry_applications WHERE tournament_id=? ORDER BY application_id').all(tid),before);assert.deepEqual(db0.prepare('SELECT * FROM app_entry_originals WHERE tournament_id=?').all(tid),beforeOriginal);
 assert.deepEqual(db0.prepare('SELECT * FROM app_entry_submission_copies WHERE tournament_id=? ORDER BY version').all(tid),oldCopies);
 const otherTid='simple-v1-cup',other=await call('readEntryTournaments','admin',{mode:'delete-preview',tournamentId:otherTid});assert.equal(other.canDelete,true);
 const rewardBasis=db0.prepare("SELECT a.version,strftime('%Y-%m-%dT%H:%M:%fZ',s.event_date||' 00:00:00','+1 day','-9 hours') ended FROM app_entry_applications a JOIN app_entry_application_schedule s USING(application_id,tournament_id,category_id) WHERE a.application_id='public-trio'").get();
 db0.prepare('INSERT INTO app_entry_reward_receipts VALUES(?,?,?,?,?,?,?)').run(otherTid,'alice','public-trio',rewardBasis.version,rewardBasis.ended,rewardBasis.ended,'fictional-reward');
 assert.equal((await call('readEntryTournaments','admin',{mode:'delete-preview',tournamentId:otherTid})).canDelete,false);
 await assert.rejects(publicSave({action:'delete',operationId:op(),tournamentId:otherTid,expectedVersion:other.version,relatedBasis:other.relatedBasis}),e=>e.detail==='ENTRY_DELETE_PROTECTED');
 assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_reward_receipts WHERE tournament_id=?').get(otherTid).n,1);
 console.log('PASS REV4 preview-bound related delete: permissions, stale related state, elapsed/awarded protection, atomic tombstone, replay, hidden data, immutable evidence');
}
const capacityTest=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'check-tournament-entry-capacity.cjs')],{stdio:'inherit'});assert.equal(capacityTest.status,0,'T01 capacity regression');
for(const test of ['check-t01-transfer-sha.mjs','check-t01-transfer-proof.mjs','check-t01-transfer-native.mjs','check-t01-transfer-client.cjs','check-t01-transfer-adapter.cjs','check-t01-transfer-plan.cjs','check-t01-transfer-bff.cjs']){const result=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,test)],{stdio:'inherit'});assert.equal(result.status,0,test);}
if(process.env.CI==='true'){const browserTest=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'check-t01-capacity-browser.cjs')],{stdio:'inherit',timeout:120000});assert.equal(browserTest.status,0,'T01 browser regression');}
})().catch(e=>{console.error(e);process.exitCode=1;});

