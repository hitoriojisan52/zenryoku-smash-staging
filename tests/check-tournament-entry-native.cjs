// Fictional SQLite adapter for D1 batch semantics. No live Worker/D1 or LINE.
const {DatabaseSync}=require('node:sqlite');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
(async()=>{
const api=await import('../d1-staging/app-native/tournament-entry-native.mjs');const db0=new DatabaseSync(':memory:');db0.exec(`PRAGMA foreign_keys=ON; CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);INSERT INTO app_setup_state VALUES('app','ready',2);`);db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));db0.exec('BEGIN');db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-category-claims-migration-candidate.sql'),'utf8'));db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-schedules-migration-candidate.sql'),'utf8'));db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-document-migration-candidate.sql'),'utf8'));db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/tournament-entry-guidance-notice-migration-candidate.sql'),'utf8'));db0.exec('COMMIT');
const subjects={admin:'U'+'a'.repeat(32),alice:'U'+'b'.repeat(32),bob:'U'+'c'.repeat(32),other:'U'+'d'.repeat(32),inactive:'U'+'e'.repeat(32)};for(const [m,s] of Object.entries(subjects))db0.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run(m,s,+(m!=='inactive'),+(m==='admin'),m,m);
let lose=false, failAudit=false, raceDocument=false,raceSchedule=false,raceRank=false,raceDuty=false;const db={prepare(sql){return {bind(...v){return {sql,first:async()=>db0.prepare(sql).get(...v)??null,run(){if(failAudit&&/INSERT INTO app_entry_.*operations/.test(sql))throw Error('audit failure');const st=db0.prepare(sql);return /^\s*(SELECT|WITH)/i.test(sql)?st.all(...v):(st.run(...v),[]);}};}};},async batch(ss){if(raceDuty&&ss.some(s=>/INSERT INTO app_tournament_operations/.test(s.sql))){raceDuty=false;db0.exec("UPDATE app_entry_tournaments SET version=version+1 WHERE tournament_id='dutyCup'");}if(raceRank&&ss.some(s=>/INSERT INTO app_entry_profile_operations/.test(s.sql))){raceRank=false;db0.exec("UPDATE app_entry_rank_operations SET version=version+1 WHERE member_id='other' AND rank_kind='singles' AND version=(SELECT MAX(version) FROM app_entry_rank_operations WHERE member_id='other' AND rank_kind='singles')");}if(raceSchedule&&ss.some(s=>/INSERT INTO app_entry_tournament_operations/.test(s.sql))){raceSchedule=false;db0.exec("UPDATE app_entry_applications SET version=version+1 WHERE application_id='timedApp'");}if(raceDocument&&ss.some(s=>/INSERT INTO app_entry_document_operations/.test(s.sql))){raceDocument=false;db0.exec("UPDATE members SET display_name='架空の変更名' WHERE member_id='alice'");}db0.exec('BEGIN');let r;try{r=ss.map(s=>({success:true,results:s.run()}));db0.exec('COMMIT');}catch(e){db0.exec('ROLLBACK');throw e;}if(lose&&ss.some(s=>/INSERT INTO app_entry_.*operations/.test(s.sql))){lose=false;throw Error('lost reply');}return r;}};
const now=new Date('2026-11-29T07:00:00.000Z');const key='test-key-only-'.repeat(4);let n=0;const op=()=>`fictional-op-${++n}`;const call=(f,m,body,time=now)=>api[f]({db,verifiedLineSubject:subjects[m],body,auditHmacKey:key,now:time});const reject=(f,m,b,code,detail)=>assert.rejects(call(f,m,b),e=>e.code===code&&(!detail||e.detail===detail));
const profile=(m,g,birthDate='2000-11-30',expectedVersion=0)=>({operationId:op(),memberId:m,expectedVersion,gender:g,birthDate,associationYears:[{year:2026,status:'registered'}]});
await reject('saveEntryProfile','alice',profile('alice','female'),'forbidden');await reject('saveEntryProfile','admin',profile('inactive','male'),'forbidden');await reject('saveEntryProfile','admin',profile('alice','female','2026-02-30'),'invalid_input');const p=profile('alice','female');assert.equal((await call('saveEntryProfile','admin',p)).version,1);assert.equal((await call('saveEntryProfile','admin',p)).version,1);await call('saveEntryProfile','admin',profile('bob','male'));await reject('saveEntryProfile','admin',profile('alice','female'),'conflict','ENTRY_STALE');const profiles=await call('readEntryProfiles','admin',{});assert.equal(profiles.members.find(m=>m.memberId==='alice').age,25);await reject('readEntryProfiles','alice',{},'forbidden');
const tournament={operationId:op(),tournamentId:'cup1',expectedVersion:0,name:'架空大会',eventDate:'2027-01-10',venue:'架空会場',recruitmentOpen:false,recruitmentDeadline:'2026-12-01T14:59:00.000Z',associationDeadline:'2026-12-10',categories:[{id:'mixed',name:'混合ダブルス',playerCount:2,genderRule:'mixed_pair',ranks:['2部','3部']},{id:'single',name:'シングルス',playerCount:1,genderRule:'any',ranks:[]}]};await reject('saveEntryTournament','alice',tournament,'forbidden');await call('saveEntryTournament','admin',tournament);assert.equal((await call('readEntryTournaments','alice',{})).tournaments.length,0);await call('saveEntryTournament','admin',{...tournament,operationId:op(),expectedVersion:1,recruitmentOpen:true});
const app={operationId:op(),applicationId:'entry1',tournamentId:'cup1',expectedVersion:0,ownerMemberId:'alice',categoryId:'mixed',action:'submit',rank:'3部',players:[{memberId:'alice'},{memberId:'bob'}],reason:'',memo:'内部メモ',ackExternalDuplicate:false};await reject('changeEntryApplication','other',app,'forbidden');await assert.rejects(call('changeEntryApplication','alice',app,new Date('2026-12-01T14:59:00.000Z')),e=>e.code==='forbidden');assert.equal((await call('changeEntryApplication','alice',app)).status,'pending');assert.equal((await call('changeEntryApplication','alice',app)).version,1);let other=await call('readEntryTournaments','other',{});assert.equal(other.tournaments[0].pendingCount,1);assert.equal(other.tournaments[0].applications.length,0);assert(!JSON.stringify(other).includes('内部メモ'));
await reject('changeEntryApplication','bob',{...app,operationId:op(),applicationId:'entry2',ownerMemberId:'bob',categoryId:'single',rank:null,players:[{memberId:'bob'}]},'conflict','ENTRY_DUPLICATE_OR_COUNT');const approve={...app,operationId:op(),action:'approve',expectedVersion:1,rank:'2部'};await reject('changeEntryApplication','alice',approve,'forbidden');lose=true;assert.equal((await call('changeEntryApplication','admin',approve)).status,'approved');assert.equal((await call('lookupEntryOperation','admin',{operationId:approve.operationId,kind:'application'})).found,true);other=await call('readEntryTournaments','other',{});assert.equal(other.tournaments[0].approved[0].rank,'2部');assert.equal(other.tournaments[0].applications.length,0);let own=(await call('readEntryTournaments','alice',{})).tournaments[0].applications[0];assert.equal(own.requestedRank,'3部');assert.equal(own.approvedRank,'2部');await reject('changeEntryApplication','admin',{...approve,operationId:op(),expectedVersion:2,action:'association_edit',rank:'3部'},'invalid_input','ENTRY_REASON_REQUIRED');await call('changeEntryApplication','admin',{...approve,operationId:op(),expectedVersion:2,action:'association_edit',rank:'3部',reason:'協会審査により変更'});own=(await call('readEntryTournaments','alice',{})).tournaments[0].applications[0];assert.equal(own.finalRank,'3部');assert.equal(own.approvedRank,'2部');assert.equal(own.reasons[0].reason,'協会審査により変更');
await call('saveEntryTournament','admin',{...tournament,operationId:op(),expectedVersion:2,recruitmentOpen:false});other=await call('readEntryTournaments','other',{});assert.equal(other.tournaments[0].accepting,false);assert.equal(other.tournaments[0].approved.length,1);const ext={...app,operationId:op(),applicationId:'entry3',ownerMemberId:'other',categoryId:'single',rank:null,players:[{memberId:null,name:'外部選手',affiliation:'架空クラブ',gender:null,consent:true}],action:'approve'};await reject('changeEntryApplication','other',{...ext,action:'submit'},'forbidden');await reject('changeEntryApplication','admin',{...ext,players:[{...ext.players[0],consent:false}]},'invalid_input','ENTRY_EXTERNAL_CONSENT');failAudit=true;await reject('changeEntryApplication','admin',ext,'result_unknown');failAudit=false;assert.equal(db0.prepare("SELECT COUNT(*) AS n FROM app_entry_applications WHERE application_id='entry3'").get().n,0);assert.equal((await call('changeEntryApplication','admin',ext)).status,'approved');assert.equal(db0.prepare('SELECT COUNT(*) AS n FROM members').get().n,5);await reject('changeEntryApplication','admin',{...ext,operationId:op(),applicationId:'entry4'},'conflict','ENTRY_EXTERNAL_REVIEW');await call('changeEntryApplication','admin',{...ext,operationId:op(),applicationId:'entry4',ackExternalDuplicate:true});
const rejectEntry={...approve,operationId:op(),expectedVersion:3,action:'reject',reason:'架空の却下理由'};await call('changeEntryApplication','admin',rejectEntry);assert.equal(db0.prepare("SELECT COUNT(*) AS n FROM app_entry_player_claims WHERE application_id='entry1'").get().n,0);await reject('changeEntryApplication','admin',{...approve,operationId:op(),expectedVersion:4,action:'edit'},'conflict','ENTRY_TERMINAL');await call('changeEntryApplication','admin',{...approve,operationId:op(),applicationId:'entry5',expectedVersion:0,action:'approve'});
const after=new Date('2027-01-11T00:00:00.000Z');other=await call('readEntryTournaments','other',{},after);assert.equal(other.tournaments[0].approved.length,0);assert(!JSON.stringify(other).includes('協会審査により変更'));await reject('readEntryTournaments','inactive',{},'forbidden');// Pure input/fee checks, including integer yen and unknown values (not zero).
const fieldApi=await import('../d1-staging/app-native/tournament-entry-fields.mjs');const fdef=(id,type,scope='player',required=true,choices=[])=>({id,label:id,type,scope,required,maxLength:20,choices});
const defs=fieldApi.normalizeFields([fdef('age','number'),fdef('date','date','team'),fdef('class','choice','player',false,['null','学生'])]);
const vals=fieldApi.normalizeAnswers(defs,{team:{date:'2028-02-29'},players:[{age:20,class:'学生'},{age:30.5,class:null}]},2);assert.equal(vals.players[1].age,30.5);assert.throws(()=>fieldApi.normalizeAnswers(defs,{team:{date:'2027-02-29'},players:[{age:20}]},1));assert.throws(()=>fieldApi.normalizeAnswers(defs,{team:{date:'2028-02-29'},players:[{age:'20'}]},1));
const noticeFee={mode:'notice',text:'学生 500円／一般 1000円',externalRegistrationYear:null};assert.deepEqual(fieldApi.normalizeFee(noticeFee,defs),noticeFee);assert.throws(()=>fieldApi.normalizeFee({...noticeFee,text:'x'.repeat(1001)},defs));assert.throws(()=>fieldApi.normalizeFee({...noticeFee,externalRegistrationYear:2026.5},defs));assert.throws(()=>fieldApi.normalizeFee({...noticeFee,amount:500},defs));assert.equal(fieldApi.externalRegistrationYear({mode:'association',year:2026}),2026);assert.equal(fieldApi.externalRegistrationYear(noticeFee),null);

// New category metadata, answers, fixed/fee guidance/no new charges/legacy snapshot preservation, and rank projection.
const rankCat={id:'s',name:'シングルス',playerCount:1,genderRule:'any',ranks:['2部','3部','4部'],fields:[{id:'school',label:'学校名',scope:'player',type:'text',required:true,maxLength:6,choices:[]},{id:'class',label:'区分',scope:'player',type:'choice',required:true,maxLength:20,choices:['学生','一般']},{id:'team',label:'チーム名',scope:'team',type:'text',required:false,maxLength:8,choices:[]}],fee:noticeFee};
const makeCup=async (tid,eventDate,cat)=>call('saveEntryTournament','admin',{...tournament,operationId:op(),tournamentId:tid,eventDate,recruitmentDeadline:null,associationDeadline:null,expectedVersion:0,recruitmentOpen:true,categories:[cat]});
const makeApp=(tid,aid,cat,player,answers,rank='3部')=>({operationId:op(),applicationId:aid,tournamentId:tid,expectedVersion:0,ownerMemberId:'alice',categoryId:cat,action:'approve',rank,players:[player],reason:'',memo:'',ackExternalDuplicate:false,answers});
await makeCup('rank1','2027-01-10',rankCat);const answers={team:{team:'全力'},players:[{school:'架空学校',class:'学生'}]};const entry=makeApp('rank1','rankapp1','s',{memberId:'alice'},answers);
await reject('changeEntryApplication','admin',{...entry,answers:{team:{},players:[{school:'長すぎる学校の名前',class:'学生'}]}},'invalid_input','ENTRY_FIELDS');
await reject('changeEntryApplication','admin',{...entry,answers:{team:{},players:[{school:'架空',class:'偽選択'}]}},'invalid_input','ENTRY_FIELDS');
await reject('changeEntryApplication','admin',{...entry,answers:{team:{},players:[{school:'架空',class:'学生',private:'x'}]}},'invalid_input','ENTRY_FIELDS');
await call('changeEntryApplication','admin',entry);assert.equal(db0.prepare("SELECT fee_yen FROM app_entry_applications WHERE application_id='rankapp1'").get().fee_yen,null);assert.equal((await call('readEntryProfiles','admin',{})).members.find(m=>m.memberId==='alice').ranks.singles.source,'unset');
let rankAt=async time=>(await call('readEntryProfiles','admin',{},time)).members.find(m=>m.memberId==='alice').ranks.singles;
let current=await rankAt(after);assert.equal(current.rank,'3部');assert.equal(current.tournamentId,'rank1');
const adjust={operationId:op(),memberId:'alice',rankKind:'singles',rank:'2部',reason:'次回ランク調整',basis:current.basis};await assert.rejects(call('saveEntryRank','alice',adjust,after),e=>e.code==='forbidden');await call('saveEntryRank','admin',adjust,after);assert.equal((await rankAt(after)).rank,'2部');assert.equal((await rankAt(after)).source,'manual');assert.equal((await call('saveEntryRank','admin',adjust,after)).version,1);
await assert.rejects(call('saveEntryRank','admin',{...adjust,operationId:op()},after),e=>e.code==='conflict');
await call('changeEntryApplication','admin',{...entry,operationId:op(),expectedVersion:1,action:'association_edit',rank:'4部',reason:'過去の出場ランク訂正'},new Date('2027-01-12T00:00:00Z'));assert.equal((await rankAt(new Date('2027-01-12T01:00:00Z'))).rank,'2部');assert.equal(db0.prepare("SELECT final_rank FROM app_entry_applications WHERE application_id='rankapp1'").get().final_rank,'4部');
await makeCup('rank2','2027-02-01',rankCat);await call('changeEntryApplication','admin',makeApp('rank2','rankapp2','s',{memberId:'alice'},answers,'4部'));assert.equal((await rankAt(new Date('2027-02-01T12:00:00Z'))).rank,'2部');assert.equal((await rankAt(new Date('2027-02-02T00:00:00Z'))).rank,'4部');
await reject('saveEntryTournament','admin',{...tournament,operationId:op(),tournamentId:'invalidkind',categories:[{...rankCat,rankKind:'doubles'}]},'invalid_input','ENTRY_RANK_KIND');
// Auto rank classification is independent of client-supplied rankKind; legacy
// event classification and original receipt hashes survive normal edits.
for(const [name,playerCount,genderRule,want] of [['男子シングルス',1,'male','singles'],['ＷＳ 1部',1,'female','singles'],['女子ダブルス',2,'female','doubles'],['MD',2,'male','doubles'],['混合ダブルス',2,'mixed_pair','none'],['トリプルダブルス',3,'trio_2m1f','none'],['団体戦ダブルス',2,'male','none'],['交流種目',2,'male','none'],['ダブルス',2,'any','none'],['シングルス',2,'male','none']])assert.equal(api.automaticEntryRankKind({name,playerCount,genderRule}),want,name);
assert.equal(db0.prepare("SELECT rank_kind FROM app_entry_categories WHERE tournament_id='rank1'").get().rank_kind,'singles');
const femaleD={id:'d',name:'女子ダブルス',playerCount:2,genderRule:'female',ranks:['3部'],rankKind:'none'};
await makeCup('autod','2027-02-03',femaleD);assert.equal(db0.prepare("SELECT rank_kind FROM app_entry_categories WHERE tournament_id='autod'").get().rank_kind,'doubles');
const autoDApp={...makeApp('autod','autodapp','d',{memberId:'alice'},{team:{},players:[{},{}]}),players:[{memberId:'alice'},{memberId:null,name:'架空女子選手',affiliation:'架空',gender:'female',consent:true}]};await call('changeEntryApplication','admin',autoDApp);const ranksFor=async time=>(await call('readEntryProfiles','admin',{},time)).members.find(m=>m.memberId==='alice').ranks;assert.equal((await ranksFor(new Date('2027-02-03T12:00:00Z'))).doubles.source,'unset');assert.equal((await ranksFor(new Date('2027-02-04T00:00:00Z'))).doubles.rank,'3部');assert.equal((await ranksFor(new Date('2027-02-04T00:00:00Z'))).singles.rank,'4部');
const legacyRankCat={id:'legacy',name:'男子シングルス',playerCount:1,genderRule:'male',ranks:['3部']};
await makeCup('legacyrank','2027-02-04',legacyRankCat);
const legacyRankReceipt=db0.prepare("SELECT request_hash,after_json FROM app_entry_tournament_operations WHERE tournament_id='legacyrank'").get();
// Simulate a pre-change category classification and pre-change operation record.
db0.prepare("UPDATE app_entry_categories SET rank_kind='none' WHERE tournament_id='legacyrank'").run();
const legacyRankApp={...makeApp('legacyrank','legacyrankapp','legacy',{memberId:'bob'},{team:{},players:[{}]}),ownerMemberId:'bob'};await call('changeEntryApplication','admin',legacyRankApp);
const oldEdit={...tournament,tournamentId:'legacyrank',eventDate:'2027-02-04',expectedVersion:1,operationId:op(),recruitmentOpen:false,recruitmentDeadline:null,associationDeadline:null,categories:[legacyRankCat]};
await call('saveEntryTournament','admin',oldEdit);assert.equal(db0.prepare("SELECT rank_kind FROM app_entry_categories WHERE tournament_id='legacyrank'").get().rank_kind,'none');assert.deepEqual(await call('saveEntryTournament','admin',oldEdit),{operationId:oldEdit.operationId,tournamentId:'legacyrank',version:2});
assert.deepEqual(db0.prepare("SELECT request_hash,after_json FROM app_entry_tournament_operations WHERE tournament_id='legacyrank' AND rowid=(SELECT MIN(rowid) FROM app_entry_tournament_operations WHERE tournament_id='legacyrank')").get(),legacyRankReceipt);

const assocCat={id:'assoc',name:'個人',playerCount:1,genderRule:'any',ranks:[],fee:{mode:'notice',text:'登録済600円／未登録1100円',externalRegistrationYear:2026}};await makeCup('assoc1','2027-03-01',assocCat);
const empty={team:{},players:[{}]};db0.prepare('DELETE FROM app_entry_association_years WHERE member_id=?').run('alice');await call('changeEntryApplication','admin',makeApp('assoc1','assocapp1','assoc',{memberId:'alice'},empty,null));assert.equal(db0.prepare("SELECT fee_yen FROM app_entry_applications WHERE application_id='assocapp1'").get().fee_yen,null);
const externalPlayer={memberId:null,name:'外部選手甲',affiliation:'架空',gender:null,consent:true};const extFee=makeApp('assoc1','assocapp2','assoc',externalPlayer,empty,null);await reject('changeEntryApplication','admin',{...extFee,players:[{...externalPlayer,registrationStatus:'not_registered',registrationYear:2025}]},'invalid_input','ENTRY_EXTERNAL_REGISTRATION');
await call('changeEntryApplication','admin',extFee);assert.equal(db0.prepare("SELECT fee_yen FROM app_entry_applications WHERE application_id='assocapp2'").get().fee_yen,null);
await call('changeEntryApplication','admin',{...extFee,operationId:op(),expectedVersion:1,action:'association_edit',reason:'登録区分確認',players:[{...externalPlayer,registrationStatus:'not_registered',registrationYear:2026}]});
// Legacy category data and fee snapshots stay unchanged, including after edits.
const oldFee={unit:'person',mode:'fixed',amount:800};const legacyCat={id:'old',name:'旧大会種目',playerCount:1,genderRule:'any',ranks:[],fee:oldFee};
await assert.rejects(makeCup('oldnew','2027-03-02',legacyCat),e=>e.detail==='ENTRY_FEE_NOTICE_ONLY');
await makeCup('legacyfee','2027-03-02',{...legacyCat,fee:null});db0.prepare("UPDATE app_entry_categories SET fee_json=? WHERE tournament_id='legacyfee'").run(JSON.stringify(oldFee));
const legacyApp=makeApp('legacyfee','oldfeeapp','old',{memberId:'alice'},empty,null);await call('changeEntryApplication','admin',legacyApp);assert.equal(db0.prepare("SELECT fee_yen FROM app_entry_applications WHERE application_id='oldfeeapp'").get().fee_yen,null);
// Model an existing pre-change fee snapshot (fixture only).
db0.prepare("UPDATE app_entry_applications SET fee_yen=800 WHERE application_id='oldfeeapp'").run();
const oldRecord=db0.prepare("SELECT after_json FROM app_entry_operations WHERE operation_id=?").get(legacyApp.operationId).after_json;
const legacyEdit={...legacyApp,operationId:op(),expectedVersion:1,action:'association_edit',reason:'備考訂正',memo:'修正'};await call('changeEntryApplication','admin',legacyEdit);assert.equal(db0.prepare("SELECT fee_yen FROM app_entry_applications WHERE application_id='oldfeeapp'").get().fee_yen,800);assert.equal(db0.prepare("SELECT after_json FROM app_entry_operations WHERE operation_id=?").get(legacyApp.operationId).after_json,oldRecord);assert.equal(JSON.parse(db0.prepare("SELECT after_json FROM app_entry_operations WHERE operation_id=?").get(legacyEdit.operationId).after_json).feeYen,800);
const legacySave={...tournament,operationId:op(),tournamentId:'legacyfee',eventDate:'2027-03-02',expectedVersion:1,recruitmentOpen:false,recruitmentDeadline:null,associationDeadline:null,categories:[legacyCat]};await call('saveEntryTournament','admin',legacySave);assert.equal(db0.prepare("SELECT fee_json FROM app_entry_categories WHERE tournament_id='legacyfee'").get().fee_json,JSON.stringify(oldFee));await call('saveEntryTournament','admin',legacySave);

const noLeak=await call('readEntryTournaments','other',{});assert(!JSON.stringify(noLeak).includes('架空学校'));assert(!JSON.stringify(noLeak.tournaments.find(t=>t.tournamentId==='assoc1')).includes('registrationStatus'));
// Tournament notification preferences: global ON, per-admin OFF, no ordinary member access.
const pref=async()=>call('readEntryProfiles','admin',{});let notice=await pref();assert.deepEqual(notice.entryNotice,{enabled:true,version:0});assert.deepEqual(notice.members.find(m=>m.memberId==='admin').entryNotice,{enabled:false,version:0});assert.equal(notice.members.find(m=>m.memberId==='alice').entryNotice,undefined);
const setNotice=(memberId,enabled,expectedVersion)=>({operationId:op(),memberId,enabled,expectedVersion});
await reject('saveEntryNotice','alice',setNotice(null,false,0),'forbidden');await reject('saveEntryNotice','admin',setNotice('alice',true,0),'forbidden');
db0.exec("UPDATE members SET is_admin=1 WHERE member_id='alice'");const optIn=setNotice('alice',true,0);await call('saveEntryNotice','admin',optIn);assert.equal((await call('saveEntryNotice','admin',optIn)).version,1);
assert.deepEqual((await pref()).members.find(m=>m.memberId==='alice').entryNotice,{enabled:true,version:1});
await reject('saveEntryNotice','admin',setNotice('alice',false,0),'conflict','ENTRY_STALE');
const globalOff=setNotice(null,false,0);await call('saveEntryNotice','admin',globalOff);assert.deepEqual((await pref()).entryNotice,{enabled:false,version:1});assert.equal((await call('lookupEntryOperation','admin',{operationId:globalOff.operationId,kind:'notice'})).found,true);
db0.exec("UPDATE members SET is_admin=0 WHERE member_id='alice'; UPDATE members SET is_admin=1 WHERE member_id='alice'");assert.deepEqual((await pref()).members.find(m=>m.memberId==='alice').entryNotice,{enabled:false,version:2});await reject('saveEntryNotice','admin',setNotice('alice',true,1),'conflict','ENTRY_STALE');
await call('saveEntryNotice','admin',setNotice('alice',true,2));db0.exec("UPDATE members SET active=0 WHERE member_id='alice'; UPDATE members SET active=1 WHERE member_id='alice'");assert.deepEqual((await pref()).members.find(m=>m.memberId==='alice').entryNotice,{enabled:false,version:4});
// Notification planning and delivery use committed receipts only, synthetic provider.
const {deliverEntryNotice,entryRecruitmentOpen,entryMenuVisible}=await import('../d1-staging/app-native/tournament-entry-notice.mjs');
assert.equal(await entryRecruitmentOpen(db,new Date('2026-11-29T07:00:00.000Z')),true);assert.equal(await entryRecruitmentOpen(db,new Date('2027-04-01T00:00:00.000Z')),false);
// Multiple openings, last closure, unpublished and exact JST deadline.
const menuDb0=new DatabaseSync(':memory:');menuDb0.exec('CREATE TABLE app_entry_tournaments(tournament_id INTEGER PRIMARY KEY,published INTEGER,recruitment_open INTEGER,event_date TEXT,recruitment_deadline TEXT); CREATE TABLE app_entry_schedule_overrides(tournament_id INTEGER,event_date TEXT); CREATE VIEW app_entry_schedule_options AS SELECT tournament_id,event_date,recruitment_deadline,NULL AS association_deadline_at FROM app_entry_tournaments;');const menuDb={prepare(sql){return{bind(...v){return{run:()=>menuDb0.prepare(sql).all(...v)}}}},async batch(ss){return ss.map(s=>({success:true,results:s.run()}))}};
assert.equal(await entryRecruitmentOpen(menuDb,now),false);menuDb0.exec("INSERT INTO app_entry_tournaments(published,recruitment_open,event_date,recruitment_deadline) VALUES(0,1,'2027-01-01',NULL),(1,0,'2027-01-01',NULL),(1,1,'2026-11-28',NULL)");assert.equal(await entryRecruitmentOpen(menuDb,now),false);
menuDb0.exec("INSERT INTO app_entry_tournaments(published,recruitment_open,event_date,recruitment_deadline) VALUES(1,1,'2027-01-01','2026-11-29T07:00:01.000Z'),(1,1,'2027-01-02','2026-11-29T07:00:02.000Z')");assert.equal(await entryRecruitmentOpen(menuDb,now),true);assert.equal(await entryRecruitmentOpen(menuDb,new Date('2026-11-29T07:00:01.000Z')),true);assert.equal(await entryRecruitmentOpen(menuDb,new Date('2026-11-29T07:00:02.000Z')),false);menuDb0.exec("UPDATE app_entry_tournaments SET recruitment_open=1,recruitment_deadline=NULL WHERE event_date='2027-01-02'");assert.equal(await entryRecruitmentOpen(menuDb,now),true);menuDb0.exec("UPDATE app_entry_tournaments SET recruitment_open=0");assert.equal(await entryRecruitmentOpen(menuDb,now),false);

// Band visibility is independent of intake; the latest effective date is exclusive.
menuDb0.exec("DELETE FROM app_entry_tournaments");
assert.equal(await entryMenuVisible(menuDb,now),false);
menuDb0.exec("INSERT INTO app_entry_tournaments(published,recruitment_open,event_date,recruitment_deadline) VALUES(0,0,'2027-01-03',NULL),(1,1,'2026-11-28',NULL),(1,1,'2026-11-29',NULL)");
assert.equal(await entryMenuVisible(menuDb,now),false);
menuDb0.exec("INSERT INTO app_entry_tournaments(published,recruitment_open,event_date,recruitment_deadline) VALUES(1,1,'2027-01-01','2026-11-29T07:00:01.000Z'),(1,0,'2027-01-02',NULL)");
assert.equal(await entryMenuVisible(menuDb,now),true);
assert.equal(await entryMenuVisible(menuDb,new Date('2026-11-29T07:00:02.000Z')),true);
menuDb0.exec("UPDATE app_entry_tournaments SET recruitment_open=0");
assert.equal(await entryRecruitmentOpen(menuDb,now),false);
assert.equal(await entryMenuVisible(menuDb,now),true);
assert.equal(await entryMenuVisible(menuDb,new Date('2026-12-31T15:00:00.000Z')),true);
assert.equal(await entryMenuVisible(menuDb,new Date('2027-01-01T14:59:59.999Z')),true);
assert.equal(await entryMenuVisible(menuDb,new Date('2027-01-01T15:00:00.000Z')),false);
menuDb0.exec("UPDATE app_entry_tournaments SET published=0");
assert.equal(await entryMenuVisible(menuDb,now),false);

await call('saveEntryNotice','admin',setNotice(null,true,1));await call('saveEntryNotice','admin',setNotice('admin',true,0));
await makeCup('noticeCup','2027-03-01',{id:'single',name:'個人',playerCount:1,genderRule:'any',ranks:['2部','3部']});
let callbacks=0,deliveries=[],lastEvent,friend=true,quota={limit:200,used:0},sendStatus='accepted',gate=true;
const transport={liffId:'1234567890-Abcd1234',verifyFollower:async()=>friend,readQuota:async()=>quota,send:async p=>{deliveries.push(p);if(sendStatus==='throw')throw Error('lost reply');return sendStatus},clock:()=>now};
const fire=event=>deliverEntryNotice({db,event,enabled:gate,...transport});const apply=async (m,b,hook=true)=>api.changeEntryApplication({db,verifiedLineSubject:subjects[m],body:b,auditHmacKey:key,now,onEntryCommitted:hook?async e=>{callbacks++;lastEvent=e;await fire(e)}:undefined});
const noticeApp={...makeApp('noticeCup','noticeApp','single',{memberId:'bob'},empty,'3部'),ownerMemberId:'bob',action:'submit'};const noticeWithMessage={...noticeApp,message:'架空申請メッセージ',memo:'非公開メモ'};
await assert.rejects(apply('bob',{...noticeWithMessage,message:'x'.repeat(501)}),e=>e.code==='invalid_input');
await apply('bob',noticeWithMessage);assert.equal(callbacks,1);assert.equal(deliveries.length,1);assert.deepEqual(deliveries[0].to,[subjects.admin]);assert(deliveries[0].messages[0].text.includes('tournamentId=noticeCup'));assert(deliveries[0].messages[0].text.endsWith('メッセージ：\n架空申請メッセージ'));assert(!deliveries[0].messages[0].text.includes('非公開メモ'));assert.equal(JSON.parse(db0.prepare('SELECT after_json FROM app_entry_operations WHERE operation_id=?').get(noticeApp.operationId).after_json).message,'架空申請メッセージ');
await apply('bob',noticeWithMessage);await assert.rejects(apply('bob',{...noticeWithMessage,message:'違う内容'}),e=>e.code==='conflict');assert.equal(callbacks,1);assert.equal(await fire(lastEvent),'skipped');assert.equal(deliveries.length,1);
const nApprove={...noticeApp,operationId:op(),action:'approve',expectedVersion:1,rank:'2部'};await apply('admin',{...nApprove,message:'架空承認メッセージ'});assert.deepEqual(deliveries[1].to,[subjects.bob]);assert.equal(deliveries.length,2);assert(deliveries[1].messages[0].text.endsWith('メッセージ：\n架空承認メッセージ'));await assert.rejects(apply('admin',{...nApprove,operationId:op(),action:'association_edit',expectedVersion:2,reason:'理由',message:'許可しない'}),e=>e.code==='invalid_input');
await apply('admin',{...nApprove,operationId:op(),action:'association_edit',expectedVersion:2,reason:'同一ランク'});assert.equal(deliveries.length,2);
await apply('admin',{...nApprove,operationId:op(),action:'association_edit',expectedVersion:3,rank:'3部',reason:'協会審査'});assert.equal(deliveries.length,3);assert(deliveries[2].messages[0].text.includes('更新されました'));assert(!deliveries[2].messages[0].text.includes('協会審査'));
friend=null;const nReject={...nApprove,operationId:op(),action:'reject',expectedVersion:4,reason:'却下'};await apply('admin',nReject);assert.equal(deliveries.length,3);assert.equal(db0.prepare('SELECT status FROM app_entry_notice_delivery WHERE operation_id=?').get(nReject.operationId).status,'skipped');
friend=true;quota={limit:200,used:200};const second={...noticeApp,operationId:op(),applicationId:'noticeApp2'};await apply('bob',second);assert.equal(deliveries.length,3);assert.equal(db0.prepare('SELECT status FROM app_entry_notice_delivery WHERE operation_id=?').get(second.operationId).status,'skipped');
quota={limit:200,used:0};sendStatus='throw';const secondApprove={...second,operationId:op(),action:'approve',expectedVersion:1};await apply('admin',secondApprove);assert.equal(deliveries.length,4);assert.equal(db0.prepare('SELECT status FROM app_entry_notice_delivery WHERE operation_id=?').get(secondApprove.operationId).status,'unknown');assert.equal(await fire(lastEvent),'skipped');assert.equal(deliveries.length,4);assert.equal(db0.prepare("SELECT status FROM app_entry_applications WHERE application_id='noticeApp2'").get().status,'approved');
// A disabled gate records skip; enabling it later must never replay that event.
gate=false;const end={...secondApprove,operationId:op(),action:'reject',expectedVersion:2,reason:'取り消し'};await apply('admin',end);gate=true;assert.equal(await fire(lastEvent),'skipped');assert.equal(deliveries.length,4);
// A lost DB reply is recovered by receipt, but must never invoke the notification hook.
const third={...noticeApp,operationId:op(),applicationId:'noticeApp3'};const oldCallbacks=callbacks;lose=true;assert.equal((await apply('bob',third)).status,'pending');assert.equal(callbacks,oldCallbacks);
// Actual free adapter uses only the existing quota/token helper and Messaging API; mock transport.
const free=await import('../d1-staging/app-native/tournament-entry-line.mjs');
const freeEnv={APP_NATIVE_BFF_DB:db,APP_NATIVE_AUDIT_HMAC_KEY:key,APP_NATIVE_TOURNAMENT_ENTRY_ENABLED:'true',APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:'U'+'f'.repeat(32),APP_NATIVE_LIFF_ID:'1234567890-Abcd1234'};
await free.observeEntryWebhook(freeEnv,{type:'follow',mode:'active',source:{type:'user',userId:subjects.admin},timestamp:now.getTime()},now);
await makeCup('freeCup','2027-03-01',{id:'single',name:'個人',playerCount:1,genderRule:'any',ranks:['2部','3部']});
let pushes=0,quotaLimit=200;
const freeOptions={messagingReady:()=>true,clock:()=>now,readQuota:async()=>({limit:quotaLimit,used:199}),issueToken:async()=> 'fictional-provider-token',fetchImpl:async(url,opts)=>{pushes++;assert.equal(url,'https://api.line.me/v2/bot/message/push');assert.equal(JSON.parse(opts.body).to,subjects.admin);assert(opts.headers['X-Line-Retry-Key']);return new Response('{}',{status:200});}};
const freeApp={...makeApp('freeCup','freeApp','single',{memberId:'bob'},empty,'3部'),ownerMemberId:'bob',action:'submit'};
const freeApply=(b)=>api.changeEntryApplication({db,verifiedLineSubject:subjects.bob,body:b,auditHmacKey:key,now,onEntryCommitted:e=>free.sendFreeEntryNotice(freeEnv,e,freeOptions)});
await freeApply(freeApp);assert.equal(pushes,1);await freeApply(freeApp);assert.equal(pushes,1);
await makeCup('freeCup2','2027-03-02',{id:'single',name:'個人',playerCount:1,genderRule:'any',ranks:['2部','3部']});
quotaLimit=5000;await freeApply({...freeApp,operationId:op(),applicationId:'freeApp2',tournamentId:'freeCup2'});assert.equal(pushes,1);
// Export approved-only data with the latest eligible profile, never internal memo/LINE ID.
const {readEntryExport}=await import('../d1-staging/app-native/tournament-entry-export.mjs');
const exportCall=(m,tid,year=2026)=>readEntryExport({db,verifiedLineSubject:subjects[m],body:{tournamentId:tid,associationYear:year},now});
await assert.rejects(exportCall('bob','assoc1'),e=>e.code==='forbidden');
let exportData=await exportCall('admin','assoc1');assert.equal(exportData.applications.length,2);
assert.equal(exportData.applications.find(x=>x.applicationId==='assocapp1').players[0].associationStatus,'registered');
assert.equal(exportData.applications.find(x=>x.applicationId==='assocapp2').players[0].associationStatus,'not_registered');
assert(!JSON.stringify(exportData).includes(subjects.alice));assert(!JSON.stringify(exportData).includes('memo'));
const pv=(await pref()).members.find(m=>m.memberId==='alice');
await call('saveEntryProfile','admin',{operationId:op(),memberId:'alice',expectedVersion:pv.version,gender:'female',birthDate:'2001-02-03',associationYears:[{year:2026,status:'not_registered'}]});
exportData=await exportCall('admin','assoc1');assert.equal(exportData.applications.find(x=>x.applicationId==='assocapp1').players[0].birthDate,null);assert.equal(exportData.applications.find(x=>x.applicationId==='assocapp1').players[0].associationStatus,'registered');assert.equal((await exportCall('admin','assoc1',2027)).applications[0].players[0].associationStatus,'registered');
const profileNow=(await pref()).members.find(m=>m.memberId==='alice'),oldYears=db0.prepare('SELECT * FROM app_entry_association_years WHERE member_id=?').all('alice');const profileNoYear={operationId:op(),memberId:'alice',expectedVersion:profileNow.version,gender:'female',birthDate:profileNow.birthDate};assert.equal((await call('saveEntryProfile','admin',profileNoYear)).version,profileNow.version+1);assert.equal((await call('saveEntryProfile','admin',profileNoYear)).version,profileNow.version+1);assert.deepEqual(db0.prepare('SELECT * FROM app_entry_association_years WHERE member_id=?').all('alice'),oldYears);
assert.equal((await exportCall('admin','freeCup2')).applications.length,0); // pending only
// Authentic trio composition, distinct from singles/same-sex doubles rank.
const tka={id:'entry-tka-role',label:'出場順（TKA）',scope:'player',type:'choice',required:true,maxLength:1,choices:['T','K','A']};const trio={id:'trio',name:'トリダブ',playerCount:3,genderRule:'trio_2m1f',ranks:['A','B'],fields:[{id:'team',label:'トリオ名',scope:'team',type:'text',required:true,maxLength:6,choices:[]},tka]};
await makeCup('trioCup','2027-03-03',trio);
const trioPlayers=[{memberId:'alice'},{memberId:'bob'},{memberId:null,name:'架空外部選手',affiliation:'架空',gender:null,consent:true}];
const trioApp={...makeApp('trioCup','trioApp','trio',trioPlayers[0],{team:{team:'全力組'},players:['T','K','A'].map(v=>({'entry-tka-role':v}))},'A'),players:trioPlayers};
// External gender is not required; retain field/TKA and all other guards below.
await reject('changeEntryApplication','admin',{...trioApp,answers:{team:{team:'七文字以上の名前'},players:['T','K','A'].map(v=>({'entry-tka-role':v}))}},'invalid_input','ENTRY_FIELDS');
await reject('changeEntryApplication','admin',{...trioApp,answers:{...trioApp.answers,players:['T','T','A'].map(v=>({'entry-tka-role':v}))}},'invalid_input','ENTRY_TKA');await reject('changeEntryApplication','admin',{...trioApp,answers:{...trioApp.answers,players:[{}, {}, {}]}},'invalid_input','ENTRY_TKA');
await call('changeEntryApplication','admin',trioApp);
assert.equal((await exportCall('admin','trioCup')).applications[0].players.length,3);
// History: participant/owner scope, current/manual rank, age and registration
// filters, target application status, anonymous withdrawn partner, no public history.
db0.exec("UPDATE members SET is_admin=0 WHERE member_id='alice'");
const histAt=new Date('2027-02-02T00:00:00.000Z');
const history=(m,b,time=histAt)=>call('readEntryHistory',m,b,time);
const mine=await history('alice',{mode:'mine'});assert(mine.records.some(x=>x.applicationId==='rankapp2'&&x.participant&&x.rank==='4部'));assert(!mine.records.some(x=>x.tournamentId==='trioCup'));
assert(!JSON.stringify(mine).includes(subjects.alice));assert(!JSON.stringify(mine).includes('birthDate'));
await assert.rejects(history('alice',{mode:'detail',memberId:'bob'}),e=>e.code==='forbidden');await assert.rejects(history('bob',{mode:'search'}),e=>e.code==='forbidden');await assert.rejects(history('bob',{mode:'mine',memberId:'alice'}),e=>e.code==='invalid_input');
const search=(b,time=histAt)=>history('admin',{mode:'search',...b},time);
let found=await search({singlesRank:'4部',gender:'female',ageOn:'2027-02-02',minAge:25,maxAge:25,associationYear:2026,associationStatus:'not_registered',pastSinglesRank:'4部'});assert.deepEqual(found.members.map(x=>x.memberId),['alice']);
found=await search({targetTournamentId:'freeCup2',targetStatus:'pending'});assert(found.members.some(x=>x.memberId==='bob'));assert(!found.members.some(x=>x.memberId==='alice'));
found=await search({targetTournamentId:'freeCup2',targetStatus:'not_applied'});assert(found.members.some(x=>x.memberId==='alice'));
const otherRank=(await call('readEntryProfiles','admin',{},histAt)).members.find(x=>x.memberId==='other').ranks.singles;await assert.rejects(call('saveEntryRank','admin',{operationId:op(),memberId:'other',rankKind:'singles',rank:'候補ランク',reason:'初期登録',basis:otherRank.basis},histAt),e=>e.code==='invalid_input');await call('saveEntryRank','admin',{operationId:op(),memberId:'other',rankKind:'singles',rank:'5部',reason:'初期登録',basis:otherRank.basis},histAt);db0.prepare("UPDATE app_entry_rank_operations SET rank='候補ランク' WHERE member_id='other' AND rank_kind='singles'").run();found=await search({query:'other',singlesRank:'候補ランク'});assert(found.members.some(x=>x.memberId==='other'&&x.pastCount===0)); // no past event needed
found=await search({tournamentId:'rank2',from:'2027-02-01',to:'2027-02-01',discipline:'シングルス'});assert.deepEqual(found.members.map(x=>x.memberId),['alice']);
await assert.rejects(search({targetStatus:'approved'}),e=>e.code==='invalid_input');await assert.rejects(search({targetTournamentId:'missing',targetStatus:'not_applied'}),e=>e.code==='not_found');
const past=await history('admin',{mode:'detail',memberId:'alice'});assert.equal(past.records.length,mine.records.length);assert(!JSON.stringify(past).includes(subjects.alice));
// Former member names are not returned even if a historical player row remains.
const later=new Date('2027-03-04T00:00:00Z');const before=await history('alice',{mode:'mine'},later);assert(before.records.find(x=>x.applicationId==='trioApp').players.some(x=>x.name==='bob'));db0.exec("UPDATE members SET active=0 WHERE member_id='bob'");const anon=await history('alice',{mode:'mine'},later);assert(anon.records.find(x=>x.applicationId==='trioApp').players.some(x=>x.name==='退会済み'));assert(!anon.records.find(x=>x.applicationId==='trioApp').players.some(x=>x.name==='bob'));db0.exec("UPDATE members SET active=1 WHERE member_id='bob'");
found=await search({partnerMemberId:'bob',tournamentId:'trioCup'},later);assert.deepEqual(found.members.map(x=>x.memberId),['alice']);
for(let i=0;i<28;i++)db0.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('paged-'+String(i).padStart(2,'0'),'U'+(100+i).toString(16).padStart(32,'0'),1,0,'ページ検証','ページケンショウ');const p1=await search({query:'ページ検証'});const p2=await search({query:'ページ検証',afterMemberId:p1.next});assert.equal(p1.members.length,25);assert.equal(p2.members.length,3);assert.equal(p2.next,null);assert.equal(new Set([...p1.members,...p2.members].map(x=>x.memberId)).size,28);
// Shared layout and immutable prepared file. ZIP fixture contains only fictional XML.
const arc=await import('../d1-staging/app-native/tournament-entry-archive.mjs');
const doc=(f,m,body)=>arc[f]({db,verifiedLineSubject:subjects[m],body,auditHmacKey:key,now});
const layout={version:1,identity:JSON.stringify([['xl/workbook.xml',23,123]]),mappings:[{sheet:'入力',cell:'A1',source:'manual'},{sheet:'入力',cell:'B1',category:'シングルス',sourceLabel:'選手1：氏名',step:1,capacity:2,required:true}]};
const ls={mode:'layout',operationId:op(),expectedVersion:0,settings:layout};
await assert.rejects(doc('saveEntryDocument','alice',ls),e=>e.code==='forbidden');
await assert.rejects(doc('saveEntryDocument','admin',{...ls,settings:{...layout,mappings:[{...layout.mappings[0],value:'PRIVATE'}]}}),e=>e.code==='invalid_input');
const l1=await doc('saveEntryDocument','admin',ls);assert.equal(l1.version,1);assert.deepEqual(await doc('saveEntryDocument','admin',ls),l1);assert.deepEqual((await doc('readEntryDocument','admin',{mode:'layout',templateHash:l1.templateHash})).settings,layout);
await assert.rejects(doc('saveEntryDocument','admin',{...ls,operationId:op()}),e=>e.code==='conflict');
assert.equal((await doc('saveEntryDocument','admin',{...ls,operationId:op(),expectedVersion:1})).version,2);
// Generate a tiny stored ZIP32 in the fixture; real XLSX bytes are tested in browser regression.
function fixtureZip(extra=[]){const parts=[],central=[];let offset=0;for(const name of ['[Content_Types].xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml',...extra]){const n=Buffer.from(name),v=Buffer.from('<fixture/>'),a=Buffer.alloc(30),c=Buffer.alloc(46);a.writeUInt32LE(0x04034b50);a.writeUInt16LE(20,4);a.writeUInt32LE(v.length,18);a.writeUInt32LE(v.length,22);a.writeUInt16LE(n.length,26);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(v.length,20);c.writeUInt32LE(v.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);parts.push(a,n,v);central.push(c,n);offset+=a.length+n.length+v.length;}const dir=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(central.length/2,8);end.writeUInt16LE(central.length/2,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...parts,dir,end]).toString('base64');}
let source=await exportCall('admin','assoc1'),copy={mode:'copy',operationId:op(),expectedVersion:0,tournamentId:'assoc1',associationYear:2026,snapshotHash:await arc.entrySnapshotHash(source),fileBase64:fixtureZip()};
await assert.rejects(doc('saveEntryDocument','admin',{...copy,fileBase64:fixtureZip(['xl/vbaProject.bin'])}),e=>e.code==='invalid_input');
await assert.rejects(doc('saveEntryDocument','admin',{...copy,snapshotHash:'0'.repeat(64)}),e=>e.code==='conflict');
raceDocument=true;await assert.rejects(doc('saveEntryDocument','admin',copy),e=>e.code==='result_unknown');assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_submission_copies').get().n,0);db0.exec("UPDATE members SET display_name='alice' WHERE member_id='alice'");
failAudit=true;await assert.rejects(doc('saveEntryDocument','admin',{...copy,operationId:op()}),e=>e.code==='result_unknown');failAudit=false;assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_submission_copies').get().n,0);
lose=true;const c1=await doc('saveEntryDocument','admin',{...copy,operationId:op()});assert.equal(c1.version,1);assert.equal((await call('lookupEntryOperation','admin',{kind:'document',operationId:c1.operationId})).found,true);
const saved=await doc('readEntryDocument','admin',{mode:'copy',tournamentId:'assoc1',version:1});assert.equal(saved.fileBase64,copy.fileBase64);assert.equal(saved.contentHash,c1.contentHash);await assert.rejects(doc('readEntryDocument','bob',{mode:'copy',tournamentId:'assoc1',version:1}),e=>e.code==='forbidden');
const listing=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(listing.copies.length,1);assert(!JSON.stringify(listing).includes(copy.fileBase64));db0.exec("UPDATE members SET display_name='後日の変更' WHERE member_id='alice'");await assert.rejects(doc('saveEntryDocument','admin',{...copy,expectedVersion:1,operationId:op()}),e=>e.code==='conflict');assert.deepEqual(await doc('readEntryDocument','admin',{mode:'copy',tournamentId:'assoc1',version:1}),saved);assert.throws(()=>db0.exec("UPDATE app_entry_submission_copies SET file_base64='AAAA'"));
console.log('PASS: shared layout version/replay/no manual values, stale snapshot/race rollback, archive immutable bytes, lost reply lookup, private retrieval');
// Original storage, exact-byte linkage, append-only manual submission record,
// and stale comparison after application/profile or template changes.
const original={mode:'original',operationId:op(),expectedVersion:0,tournamentId:'assoc1',fileBase64:fixtureZip()};
await assert.rejects(doc('saveEntryDocument','bob',original),e=>e.code==='forbidden');
await assert.rejects(doc('saveEntryDocument','admin',{...original,fileBase64:fixtureZip(['xl/externalLinks/externalLink1.xml'])}),e=>e.code==='invalid_input');
failAudit=true;await assert.rejects(doc('saveEntryDocument','admin',original),e=>e.code==='result_unknown');failAudit=false;
assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_originals').get().n,0);
lose=true;const o1=await doc('saveEntryDocument','admin',original);assert.equal(o1.version,1);assert.deepEqual(await doc('saveEntryDocument','admin',original),o1);
assert.equal((await call('lookupEntryOperation','admin',{kind:'document',operationId:original.operationId})).found,true);
await assert.rejects(doc('saveEntryDocument','admin',{...original,operationId:op(),expectedVersion:1}),e=>e.detail==='ENTRY_ORIGINAL_EXISTS');
await assert.rejects(doc('readEntryDocument','alice',{mode:'original',tournamentId:'assoc1',version:1}),e=>e.code==='forbidden');
await assert.rejects(doc('readEntryDocument','alice',{mode:'original-list',tournamentId:'assoc1'}),e=>e.code==='forbidden');
const oldOriginal=await doc('readEntryDocument','admin',{mode:'original',tournamentId:'assoc1',version:1});assert.equal(oldOriginal.fileBase64,original.fileBase64);assert.equal(oldOriginal.contentHash,o1.contentHash);
assert(!JSON.stringify(await doc('readEntryDocument','admin',{mode:'original-list',tournamentId:'assoc1'})).includes(original.fileBase64));
assert.throws(()=>db0.exec("UPDATE app_entry_originals SET file_base64='AAAA'"));assert.throws(()=>db0.exec('DELETE FROM app_entry_originals'));
const updated=await exportCall('admin','assoc1'),copy2={...copy,operationId:op(),expectedVersion:1,snapshotHash:await arc.entrySnapshotHash(updated),originalVersion:1,originalHash:o1.contentHash};
await assert.rejects(doc('saveEntryDocument','admin',{...copy2,originalHash:'0'.repeat(64)}),e=>e.code==='conflict');
const c2=await doc('saveEntryDocument','admin',copy2);assert.equal(c2.version,2);assert.equal(c2.originalVersion,1);
let ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.copies[0].comparison,'current');assert.equal(ls2.copies[0].originalVersion,1);assert.equal(ls2.latestSubmittedVersion,0);assert.equal(ls2.copies[0].submittedAt,null);
const mark={mode:'submitted',operationId:op(),expectedVersion:0,tournamentId:'assoc1',copyVersion:2,contentHash:c2.contentHash};
await assert.rejects(doc('saveEntryDocument','bob',mark),e=>e.code==='forbidden');
await assert.rejects(doc('saveEntryDocument','admin',{...mark,contentHash:'1'.repeat(64)}),e=>e.code==='conflict');
failAudit=true;await assert.rejects(doc('saveEntryDocument','admin',mark),e=>e.code==='result_unknown');failAudit=false;assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_submission_marks').get().n,0);
lose=true;const m2=await doc('saveEntryDocument','admin',mark);assert.equal(m2.version,2);assert.deepEqual(await doc('saveEntryDocument','admin',mark),m2);
assert.equal((await call('lookupEntryOperation','admin',{kind:'document',operationId:mark.operationId})).found,true);
await assert.rejects(doc('saveEntryDocument','admin',{...mark,operationId:op()}),e=>e.code==='conflict');await assert.rejects(doc('saveEntryDocument','admin',{...mark,operationId:op(),copyVersion:1,expectedVersion:1,contentHash:c1.contentHash}),e=>e.code==='conflict');
assert.throws(()=>db0.exec('DELETE FROM app_entry_submission_marks'));assert.throws(()=>db0.exec('UPDATE app_entry_copy_originals SET original_version=2'));
ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.latestSubmittedVersion,2);assert.equal(ls2.copies[0].submittedAt,now.toISOString());assert.equal(ls2.copies[0].comparison,'current');
const o2=await doc('saveEntryDocument','admin',{...original,operationId:op(),expectedVersion:1,fileBase64:fixtureZip(['xl/styles.xml'])});assert.equal(o2.version,2);
ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.copies[0].comparison,'changed');assert.equal(ls2.latestOriginalVersion,2);assert.deepEqual(await doc('readEntryDocument','admin',{mode:'original',tournamentId:'assoc1',version:1}),oldOriginal);
const c3=await doc('saveEntryDocument','admin',{...copy2,operationId:op(),expectedVersion:2,originalVersion:2,originalHash:o2.contentHash});
ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.copies[0].comparison,'current');assert.equal(ls2.copies[1].comparison,'changed');assert.equal(ls2.latestSubmittedVersion,2);
await doc('saveEntryDocument','admin',{...mark,operationId:op(),expectedVersion:1,copyVersion:3,contentHash:c3.contentHash});
db0.exec("UPDATE members SET display_name='更なる架空修正' WHERE member_id='alice'");ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.latestSubmittedVersion,3);assert.equal(ls2.copies[0].comparison,'changed');assert.equal(ls2.copies[1].submittedAt,now.toISOString());assert.deepEqual(await doc('readEntryDocument','admin',{mode:'copy',tournamentId:'assoc1',version:1}),saved);
// A correction appends history instead of deleting an existing submission record.
const correction={mode:'submission-correction',operationId:op(),expectedVersion:2,tournamentId:'assoc1',copyVersion:3,contentHash:c3.contentHash,reason:'提出した版を誤って記録'};
await assert.rejects(doc('saveEntryDocument','bob',correction),e=>e.code==='forbidden');
await assert.rejects(doc('saveEntryDocument','admin',{...correction,reason:'  '}),e=>e.detail==='ENTRY_REASON_REQUIRED');
await assert.rejects(doc('saveEntryDocument','admin',{...correction,expectedVersion:1}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(doc('saveEntryDocument','admin',{...correction,contentHash:'0'.repeat(64)}),e=>e.detail==='ENTRY_STALE');
const beforeCorrection=db0.prepare('SELECT * FROM app_entry_submission_copies ORDER BY version').all();
failAudit=true;await assert.rejects(doc('saveEntryDocument','admin',correction),e=>e.code==='result_unknown');failAudit=false;
assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_submission_marks').get().n,2);
lose=true;const corrected=await doc('saveEntryDocument','admin',correction);assert.equal(corrected.submissionRevision,3);assert.deepEqual(await doc('saveEntryDocument','admin',correction),corrected);
assert.equal((await call('lookupEntryOperation','admin',{kind:'document',operationId:correction.operationId})).found,true);
ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.latestSubmittedVersion,2);assert.equal(ls2.submissionRevision,3);assert.equal(ls2.copies[0].submittedAt,null);assert.equal(ls2.copies[0].correctionReason,correction.reason);assert.deepEqual(ls2.submissionHistory.map(x=>x.action),['corrected','submitted','submitted']);
await assert.rejects(doc('saveEntryDocument','admin',{...correction,operationId:op(),expectedVersion:3}),e=>e.detail==='ENTRY_STALE');
await assert.rejects(doc('saveEntryDocument','admin',{...mark,operationId:op(),expectedVersion:2,copyVersion:3,contentHash:c3.contentHash}),e=>e.detail==='ENTRY_STALE');
const remark=await doc('saveEntryDocument','admin',{...mark,operationId:op(),expectedVersion:3,copyVersion:3,contentHash:c3.contentHash});assert.equal(remark.submissionRevision,4);
ls2=await doc('readEntryDocument','admin',{mode:'list',tournamentId:'assoc1'});assert.equal(ls2.latestSubmittedVersion,3);assert.deepEqual(ls2.submissionHistory.map(x=>x.action),['submitted','corrected','submitted','submitted']);
assert.deepEqual(db0.prepare('SELECT * FROM app_entry_submission_copies ORDER BY version').all(),beforeCorrection);assert.throws(()=>db0.exec("UPDATE app_entry_submission_marks SET reason='changed'"));
console.log('PASS: append-only submission correction, reason, role, stale version, audit rollback, replay, latest fallback, re-record and immutable copies');
// The PDF is kept separately from Excel originals, as opaque exact bytes.
const makePdf=size=>{const b=Buffer.alloc(size,65);b.write('%PDF-1.7\n');b.write('\n%%EOF\n',size-7);return b.toString('base64');};
const pdfRaw=makePdf(1048576),pdfOriginal={mode:'guidance-original',operationId:op(),expectedVersion:0,tournamentId:'assoc1',fileBase64:pdfRaw};
await assert.rejects(doc('saveEntryDocument','alice',pdfOriginal),e=>e.code==='forbidden');
for(const invalid of [original.fileBase64,Buffer.from('%PDF-1.7\ntruncated').toString('base64'),makePdf(1048577)])await assert.rejects(doc('saveEntryDocument','admin',{...pdfOriginal,operationId:op(),fileBase64:invalid}),e=>e.code==='invalid_input');
failAudit=true;await assert.rejects(doc('saveEntryDocument','admin',pdfOriginal),e=>e.code==='result_unknown');failAudit=false;assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_guidance_originals').get().n,0);
lose=true;const pdf1=await doc('saveEntryDocument','admin',pdfOriginal);assert.equal(pdf1.version,1);assert.deepEqual(await doc('saveEntryDocument','admin',pdfOriginal),pdf1);
await assert.rejects(doc('saveEntryDocument','admin',{...pdfOriginal,operationId:op(),expectedVersion:1}),e=>e.detail==='ENTRY_ORIGINAL_EXISTS');
await assert.rejects(doc('readEntryDocument','bob',{mode:'guidance-original-list',tournamentId:'assoc1'}),e=>e.code==='forbidden');await assert.rejects(doc('readEntryDocument','bob',{mode:'guidance-original',tournamentId:'assoc1',version:1}),e=>e.code==='forbidden');
const pdfList=await doc('readEntryDocument','admin',{mode:'guidance-original-list',tournamentId:'assoc1'});assert.equal(pdfList.originals.length,1);assert(!JSON.stringify(pdfList).includes(pdfRaw));assert.equal(pdfList.originals[0].contentHash,pdf1.contentHash);
const pdf2=await doc('saveEntryDocument','admin',{...pdfOriginal,operationId:op(),expectedVersion:1,fileBase64:Buffer.from('%PDF-1.7\n% second fictional guidance\n%%EOF\n').toString('base64')});assert.equal(pdf2.version,2);
assert.equal((await doc('readEntryDocument','admin',{mode:'guidance-original',tournamentId:'assoc1',version:1})).fileBase64,pdfRaw);assert.equal((await doc('readEntryDocument','admin',{mode:'original',tournamentId:'assoc1',version:1})).fileBase64,original.fileBase64);
assert.throws(()=>db0.exec('DELETE FROM app_entry_guidance_originals'));assert.throws(()=>db0.exec("UPDATE app_entry_guidance_originals SET file_base64='AAAA'"));
assert.equal((await call('lookupEntryOperation','admin',{kind:'document',operationId:pdfOriginal.operationId})).found,true);
console.log('PASS PDF original: exact bytes, separate versions, role, signature/size, stale/duplicate, lost reply, audit rollback and immutable history');
const withOriginals={...tournament,tournamentId:'register-with-originals',operationId:op(),originals:{guidance:pdfRaw,template:original.fileBase64}};
await reject('saveEntryTournament','alice',withOriginals,'forbidden');
await reject('saveEntryTournament','admin',{...withOriginals,originals:{guidance:original.fileBase64}},'invalid_input');
await reject('saveEntryTournament','admin',{...withOriginals,originals:{guidance:makePdf(1048577)}},'invalid_input');
failAudit=true;await reject('saveEntryTournament','admin',withOriginals,'result_unknown');failAudit=false;
assert.equal(db0.prepare('SELECT COUNT(*) n FROM app_entry_tournaments WHERE tournament_id=?').get(withOriginals.tournamentId).n,0);
for(const table of ['app_entry_originals','app_entry_guidance_originals'])assert.equal(db0.prepare('SELECT COUNT(*) n FROM '+table+' WHERE tournament_id=?').get(withOriginals.tournamentId).n,0);
lose=true;const savedOriginals=await call('saveEntryTournament','admin',withOriginals);assert.equal(savedOriginals.originals.length,2);assert.deepEqual(await call('saveEntryTournament','admin',withOriginals),savedOriginals);
assert.equal((await call('lookupEntryOperation','admin',{kind:'tournament',operationId:withOriginals.operationId})).found,true);
assert.equal((await doc('readEntryDocument','admin',{mode:'guidance-original',tournamentId:withOriginals.tournamentId,version:1})).fileBase64,pdfRaw);
assert.equal((await doc('readEntryDocument','admin',{mode:'original',tournamentId:withOriginals.tournamentId,version:1})).fileBase64,original.fileBase64);
assert(!JSON.stringify(savedOriginals).includes(pdfRaw));
await reject('saveEntryTournament','admin',{...withOriginals,originals:{guidance:original.fileBase64}},'invalid_input');
await reject('saveEntryTournament','admin',{...withOriginals,operationId:op(),expectedVersion:1},'invalid_input');
console.log('PASS registration: selected original PDFs/XLSX atomic create, exact bytes, rollback, lost reply, admin, no raw bytes in receipt, edit cannot overwrite');

db0.exec("UPDATE members SET display_name='後日の変更' WHERE member_id='alice'");
console.log('PASS: original exact bytes and provenance, admin-only, lost replies, audit rollback, manual submission marks and stale profile/template comparisons, immutable prior copies');

console.log('PASS: elapsed-only history, admin search and private member history, current/past rank, age, association, target status, anonymized former partner');
console.log('PASS: approved-only export, current profile, registration year, admin authorization, trio gender and name-length constraints');
console.log('PASS: free LINE adapter actual committed-receipt flow, provider payload, no replay, non-free quota refusal');
console.log('PASS: recruitment state at date boundary, opt-in recipients, owner-only decision, no-op edits, unknown follower/quota, lost provider reply, disabled/no retroactive, commit receipt replay');
console.log('PASS: entry notification global and recipient defaults, admin-only update, replay/lookup, stale version, demotion and withdrawal reset');
console.log('PASS: dynamic fields validation, fee guidance/no new charges/legacy snapshot preservation, no private answer leak, rank elapsed-day/explicit category, manual authority and replay, stale basis, old correction versus manual and later tournament');
// Unified profile/rank operation: one public receipt, both ranks, old values retained, rollback.
{
 const at=new Date('2028-02-01T00:00:00Z'),read=async()=>(await call('readEntryProfiles','admin',{},at)).members.find(m=>m.memberId==='other');
 const before=await read(),payload={operationId:op(),memberId:'other',expectedVersion:before.version,gender:before.gender,birthDate:before.birthDate,rankChanges:[{rankKind:'singles',rank:'2部',basis:before.ranks.singles.basis},{rankKind:'doubles',rank:'4部',basis:before.ranks.doubles.basis}]};
 await assert.rejects(call('saveEntryProfile','alice',payload,at),e=>e.code==='forbidden');
 await assert.rejects(call('saveEntryProfile','admin',{...payload,rankChanges:[{...payload.rankChanges[0],rank:'6部'}]},at),e=>e.code==='invalid_input');
 await assert.rejects(call('saveEntryProfile','admin',{...payload,rankChanges:[payload.rankChanges[0],payload.rankChanges[0]]},at),e=>e.code==='invalid_input');
 await assert.rejects(call('saveEntryProfile','admin',{...payload,rankChanges:[payload.rankChanges[0],{...payload.rankChanges[1],basis:{manualVersion:99,event:null}}]},at),e=>e.code==='conflict');
 assert.deepEqual(await read(),before);
 lose=true;const result=await call('saveEntryProfile','admin',payload,at);assert.deepEqual(result.rankVersions,{singles:before.ranks.singles.basis.manualVersion+1,doubles:before.ranks.doubles.basis.manualVersion+1});assert.deepEqual(await call('saveEntryProfile','admin',payload,at),result);
 const after=await read();assert.equal(after.ranks.singles.rank,'2部');assert.equal(after.ranks.doubles.rank,'4部');assert.deepEqual(after.associationYears,before.associationYears);
 const lookup=await call('lookupEntryOperation','admin',{kind:'profile',operationId:payload.operationId},at);assert.equal(lookup.found,true);assert.deepEqual(lookup.result,result);
 const clear={operationId:op(),memberId:'other',expectedVersion:after.version,gender:after.gender,birthDate:after.birthDate,rankChanges:[{rankKind:'singles',rank:null,basis:after.ranks.singles.basis}]};
 db0.exec("CREATE TEMP TRIGGER reject_unified_profile BEFORE INSERT ON app_entry_profile_operations BEGIN SELECT RAISE(ABORT,'fixture'); END");
 await assert.rejects(call('saveEntryProfile','admin',clear,at),e=>e.code==='result_unknown');db0.exec('DROP TRIGGER reject_unified_profile');assert.deepEqual(await read(),after);
 raceRank=true;await assert.rejects(call('saveEntryProfile','admin',{...clear,operationId:op()},at),e=>e.code==='result_unknown');const raced=await read();assert.equal(raced.version,after.version);assert.equal(raced.ranks.singles.rank,after.ranks.singles.rank);assert.deepEqual(raced.ranks.doubles,after.ranks.doubles);
 await call('saveEntryProfile','admin',{...clear,operationId:op(),rankChanges:[{...clear.rankChanges[0],basis:raced.ranks.singles.basis}]},at);const cleared=await read();assert.equal(cleared.ranks.singles.rank,null);assert.deepEqual(cleared.ranks.doubles,after.ranks.doubles);
}
console.log('PASS: profile authorization/version/age, draft visibility, deadline, ownership, pending privacy, cross-category claims, approval/rank history, lost receipt, closed roster, proxy, external consent/duplicate, audit rollback, terminal/reapplication, past privacy, inactive member');
// 11/30: date-only association deadline guard, preserving legacy close and receipts.
const genderCats=[{id:'men',name:'男子ダブルス',playerCount:2,genderRule:'male',ranks:[]},{id:'women',name:'女子ダブルス',playerCount:2,genderRule:'female',ranks:[]},{id:'mix',name:'混合ダブルス',playerCount:2,genderRule:'mixed_pair',ranks:[]},{id:'any',name:'指定なし',playerCount:1,genderRule:'any',ranks:[]}];
const latest={...tournament,operationId:op(),tournamentId:'deadline-gender',expectedVersion:0,associationDeadline:'2026-12-10',recruitmentDeadline:'2026-12-10T14:59:00.000Z',recruitmentOpen:true,categories:genderCats};
await reject('saveEntryTournament','admin',{...latest,operationId:op(),recruitmentDeadline:'2026-12-10T15:00:00.000Z'},'invalid_input','ENTRY_ASSOCIATION_DEADLINE');
await reject('saveEntryTournament','admin',{...latest,operationId:op(),recruitmentDeadline:null},'invalid_input','ENTRY_ASSOCIATION_DEADLINE');
assert.equal((await call('saveEntryTournament','admin',latest)).version,1);
const gendersAtEnd={alice:'female',bob:'male',other:null};
for(const [m,g] of Object.entries(gendersAtEnd)){const profileRow=db0.prepare('SELECT gender FROM app_entry_member_profiles WHERE member_id=?').get(m);assert.equal(profileRow?.gender??null,g);}
for(const [m,want] of [['admin',['any','men','mix','women']],['alice',['any','mix','women']],['bob',['any','men','mix']],['other',['any','men','mix','women']]]){
 const result=await call('readEntryTournaments',m,{});const e=result.tournaments.find(t=>t.tournamentId===latest.tournamentId);assert(e);assert.deepEqual(e.eligibleCategoryIds.sort(),want);assert.equal(e.categories.length,4);assert(!JSON.stringify(result.availableMembers).includes('gender'));assert(!JSON.stringify(result).includes('actor_gender'));
}
// Existing invalid values are not rewritten by merely closing recruitment.
db0.prepare('UPDATE app_entry_tournaments SET recruitment_deadline=? WHERE tournament_id=?').run('2026-12-11T00:00:00.000Z',latest.tournamentId);
assert.equal((await call('saveEntryTournament','admin',latest)).version,1); // receipt replay
const invalid={...latest,operationId:op(),expectedVersion:1,recruitmentDeadline:'2026-12-11T00:00:00.000Z'};
await reject('saveEntryTournament','admin',invalid,'invalid_input','ENTRY_ASSOCIATION_DEADLINE');
assert.equal((await call('saveEntryTournament','admin',{...invalid,operationId:op(),recruitmentOpen:false})).version,2);
assert.equal(db0.prepare('SELECT recruitment_deadline FROM app_entry_tournaments WHERE tournament_id=?').get(latest.tournamentId).recruitment_deadline,invalid.recruitmentDeadline);
console.log('PASS: JST association date limit, legacy closing and receipt replay, gender eligible categories without disclosure');
// Category claims migration integration, through the actual API.
const multiCup={...tournament,operationId:op(),tournamentId:'multiCup',expectedVersion:0,eventDate:'2027-04-01',recruitmentOpen:true,associationDeadline:null,recruitmentDeadline:null,multipleCategoriesAllowed:true,categories:[{id:'s',name:'シングルス',playerCount:1,genderRule:'any',ranks:['3部']},{id:'d',name:'女子ダブルス',playerCount:2,genderRule:'female',ranks:['2部']}]};
await reject('saveEntryTournament','alice',multiCup,'forbidden');await call('saveEntryTournament','admin',multiCup);assert.equal((await call('saveEntryTournament','admin',multiCup)).version,1);
const multiS={...makeApp('multiCup','multiS','s',{memberId:'alice'},{team:{},players:[{}]}),action:'submit'};
const multiD={...makeApp('multiCup','multiD','d',{memberId:'alice'},{team:{},players:[{},{}]},'2部'),players:[{memberId:'alice'},{memberId:null,name:'架空の女子選手',affiliation:'架空',gender:'female',consent:true}],action:'submit'};
await call('changeEntryApplication','alice',multiS);await call('changeEntryApplication','admin',{...multiD,ownerMemberId:'admin'});assert.equal((await call('readEntryTournaments','alice',{})).tournaments.find(t=>t.tournamentId==='multiCup').applications[0].overlappingCategories,false);await call('changeEntryApplication','admin',{...multiD,ownerMemberId:'admin',expectedVersion:1,action:'reject',reason:'架空代行取消',operationId:op()});multiD.operationId=op();multiD.applicationId='multiD2';await call('changeEntryApplication','alice',multiD);
await reject('changeEntryApplication','alice',{...multiS,operationId:op(),applicationId:'multiDup'},'conflict','ENTRY_DUPLICATE_OR_COUNT');
await reject('saveEntryTournament','admin',{...multiCup,operationId:op(),expectedVersion:1,multipleCategoriesAllowed:false},'conflict','ENTRY_MULTIPLE_CATEGORIES_EXIST');
const byRole=async m=>(await call('readEntryTournaments',m,{})).tournaments.find(t=>t.tournamentId==='multiCup');assert.equal((await byRole('alice')).applications.filter(x=>x.overlappingCategories).length,2);assert.equal((await byRole('admin')).applications.filter(x=>x.overlappingCategories).length,2);assert.equal((await byRole('other')).applications.length,0);assert.equal((await byRole('other')).pendingCount,2);
await call('changeEntryApplication','admin',{...multiS,action:'approve',expectedVersion:1,operationId:op()});await call('changeEntryApplication','admin',{...multiD,action:'approve',expectedVersion:1,operationId:op()});
const multiAt=new Date('2027-04-02T00:00:00Z');const multiHist=await call('readEntryHistory','alice',{mode:'mine'},multiAt);assert.equal(multiHist.records.filter(r=>r.tournamentId==='multiCup').length,2);const beforeMulti=await call('readEntryHistory','admin',{mode:'search',query:'後日の変更'},new Date('2027-04-01T00:00:00Z'));const afterMulti=await call('readEntryHistory','admin',{mode:'search',query:'後日の変更'},multiAt);assert.equal(afterMulti.members[0].pastCount,beforeMulti.members[0].pastCount+1);
await call('changeEntryApplication','admin',{...multiD,action:'reject',expectedVersion:2,operationId:op(),reason:'架空の種目取消'});assert.equal((await byRole('alice')).applications.filter(x=>x.overlappingCategories).length,0);await call('saveEntryTournament','admin',{...multiCup,operationId:op(),expectedVersion:1,multipleCategoriesAllowed:false});assert.equal((await byRole('alice')).multipleCategoriesAllowed,false);
console.log('PASS multi-category API: opt-in, duplicate denial, overlap privacy, restriction guard, two history rows/one tournament, release and restriction restoration');
// Effective rank-specific date drives actual history, current rank and Excel age.
const slot=(categoryId,rankKey,values={})=>({categoryId,rankKey,eventDate:null,venue:null,recruitmentDeadline:null,associationDeadlineAt:null,...values});
const timed={...tournament,operationId:op(),tournamentId:'timedCup',expectedVersion:0,eventDate:'2028-01-01',recruitmentOpen:true,associationDeadline:'2027-12-20',associationDeadlineAt:'2027-12-20T11:00:00.000Z',recruitmentDeadline:'2027-12-20T10:00:00.000Z',categories:[{id:'s',name:'シングルス',playerCount:1,genderRule:'any',ranks:['2部','3部']}],scheduleOverrides:[slot('s','',{eventDate:'2028-01-02',venue:'第2会場'}),slot('s','3部',{eventDate:'2028-12-01',venue:'第3会場',recruitmentDeadline:'2027-12-20T10:30:00.000Z'})]};
await reject('saveEntryTournament','alice',timed,'forbidden');await reject('saveEntryTournament','admin',{...timed,operationId:op(),recruitmentDeadline:'2027-12-20T11:01:00.000Z'},'invalid_input','ENTRY_ASSOCIATION_DEADLINE');
await reject('saveEntryTournament','admin',{...timed,operationId:op(),scheduleOverrides:[slot('s','未知',{eventDate:'2028-01-02'})]},'invalid_input','ENTRY_SCHEDULE');
await reject('saveEntryTournament','admin',{...timed,operationId:op(),scheduleOverrides:[slot('s','3部',{recruitmentDeadline:'2027-12-20T11:01:00.000Z'})]},'invalid_input','ENTRY_ASSOCIATION_DEADLINE');
await call('saveEntryTournament','admin',timed);assert.equal((await call('saveEntryTournament','admin',timed)).version,1);
const opts=db0.prepare("SELECT rank_key,event_date,venue,association_deadline_at FROM app_entry_schedule_options WHERE tournament_id='timedCup' ORDER BY rank_key").all();assert.deepEqual(opts.map(x=>[x.rank_key,x.event_date,x.venue,x.association_deadline_at]),[['2部','2028-01-02','第2会場','2027-12-20T11:00:00.000Z'],['3部','2028-12-01','第3会場','2027-12-20T11:00:00.000Z']]);
assert.throws(()=>db0.exec("INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date) VALUES('timedCup','s','未知','2028-01-02')"));
const timedApp=makeApp('timedCup','timedApp','s',{memberId:'alice'},{team:{},players:[{}]},'2部');
const closeTime=new Date('2027-12-20T10:00:00.000Z');
await assert.rejects(call('changeEntryApplication','alice',{...timedApp,action:'submit'},closeTime),e=>e.code==='forbidden');
const visible=(await call('readEntryTournaments','alice',{},closeTime)).tournaments.find(t=>t.tournamentId==='timedCup');assert.equal(visible.accepting,true);assert.deepEqual(visible.categories[0].options.map(o=>o.accepting),[false,true]);assert(!Object.hasOwn(visible,'scheduleOverrides'));
await call('changeEntryApplication','alice',{...timedApp,action:'submit'},new Date('2027-12-20T09:59:59.999Z'));
await assert.rejects(call('changeEntryApplication','alice',{...timedApp,operationId:op(),expectedVersion:1,action:'edit',rank:'3部'},closeTime),e=>e.code==='forbidden');
await call('changeEntryApplication','admin',{...timedApp,operationId:op(),expectedVersion:1,action:'approve',rank:'3部'},closeTime);
const postpone={...timed,operationId:op(),expectedVersion:1,scheduleOverrides:[timed.scheduleOverrides[0],{...timed.scheduleOverrides[1],eventDate:'2028-12-02',venue:'延期会場'}]};
await assert.rejects(call('saveEntryTournament','admin',postpone,closeTime),e=>e.detail==='ENTRY_REASON_REQUIRED');
raceSchedule=true;await assert.rejects(call('saveEntryTournament','admin',{...postpone,operationId:op(),scheduleChangeReason:'架空の競合'},closeTime),e=>e.code==='result_unknown');assert.equal(db0.prepare("SELECT version FROM app_entry_tournaments WHERE tournament_id='timedCup'").get().version,1);assert.equal(db0.prepare("SELECT event_date FROM app_entry_application_schedule WHERE application_id='timedApp'").get().event_date,'2028-12-01');
const postponeWithReason={...postpone,scheduleChangeReason:'協会の会場都合により延期'};assert.equal((await call('saveEntryTournament','admin',postponeWithReason,closeTime)).version,2);assert.equal((await call('saveEntryTournament','admin',postponeWithReason,closeTime)).version,2);
const audit=JSON.parse(db0.prepare('SELECT after_json FROM app_entry_tournament_operations WHERE operation_id=?').get(postpone.operationId).after_json);assert.equal(audit.scheduleChangeReason,'協会の会場都合により延期');
// Restore date before the event for the rest of this test; after elapsed it must be immutable.
await call('saveEntryTournament','admin',{...timed,operationId:op(),expectedVersion:2,scheduleChangeReason:'協会の再案内'},closeTime);
await assert.rejects(call('saveEntryTournament','admin',{...postponeWithReason,operationId:op(),expectedVersion:3},new Date('2028-12-01T15:00:00.000Z')),e=>e.detail==='ENTRY_SCHEDULE_ELAPSED');
const almost=new Date('2028-12-01T14:59:59.999Z'),elapsed=new Date('2028-12-01T15:00:00.000Z');
assert(!(await call('readEntryHistory','alice',{mode:'mine'},almost)).records.some(x=>x.tournamentId==='timedCup'));
const record=(await call('readEntryHistory','alice',{mode:'mine'},elapsed)).records.find(x=>x.tournamentId==='timedCup');assert.equal(record.eventDate,'2028-12-01');assert.equal(record.venue,'第3会場');assert.equal(record.rank,'3部');
const projected=(await call('readEntryProfiles','admin',{},elapsed)).members.find(m=>m.memberId==='alice').ranks.singles;assert.equal(projected.tournamentId,'timedCup');assert.equal(projected.eventDate,'2028-12-01');
const {readEntryExport:timedExport}=await import('../d1-staging/app-native/tournament-entry-export.mjs');const x=await timedExport({db,verifiedLineSubject:subjects.admin,body:{tournamentId:'timedCup',associationYear:2028},now:elapsed});assert.equal(x.applications[0].eventDate,'2028-12-01');assert.equal(x.applications[0].venue,'第3会場');assert.equal(x.applications[0].players[0].age,api.ageOn(db0.prepare("SELECT birth_date FROM app_entry_member_profiles WHERE member_id='alice'").get().birth_date,'2028-12-01'));
console.log('PASS effective rank date: fallback, final-rank override, exact JST elapsed boundary, rank/history/export age');
// Schedule notices are derived from a committed tournament receipt, not browser recipients.
const guidance='https://ichikawabad.cloudfree.jp/fixture.pdf',sc={...tournament,operationId:op(),tournamentId:'noticeScheduleCup',expectedVersion:0,eventDate:'2027-03-15',recruitmentDeadline:null,associationDeadline:null,recruitmentOpen:true,multipleCategoriesAllowed:true,categories:['one','two','three'].map(id=>({id,name:'シングルス'+id,playerCount:1,genderRule:'any',ranks:[]})),eligibilityNotice:'市内在住者・在勤者（架空要項）',guidanceUrl:guidance};
await reject('saveEntryTournament','admin',{...sc,guidanceUrl:'https://example.com/a.pdf'},'invalid_input','ENTRY_GUIDANCE_URL');await reject('saveEntryTournament','admin',{...sc,guidanceUrl:'https://ichikawabad.cloudfree.jp/a.pdf?token=fixture'},'invalid_input','ENTRY_GUIDANCE_URL');await call('saveEntryTournament','admin',sc);
const projectedGuidance=(await call('readEntryTournaments','alice',{})).tournaments.find(t=>t.tournamentId===sc.tournamentId);assert(!('eligibilityNotice' in projectedGuidance));assert.equal(projectedGuidance.guidanceUrl,guidance);
for(const [cat,owner] of [['one','alice'],['two','alice'],['three','bob']])await call('changeEntryApplication',owner,{...makeApp(sc.tournamentId,'ns-'+cat,cat,{memberId:owner},empty,null),ownerMemberId:owner,action:'submit'});
const actual=async(b,overrides={})=>api.saveEntryTournament({db,verifiedLineSubject:subjects.admin,body:b,auditHmacKey:key,now,onEntryTournamentCommitted:async e=>{scheduleEvents.push(e);await deliverEntryNotice({db,event:e,enabled:true,liffId:transport.liffId,verifyFollower:async()=>true,readQuota:async()=>({limit:200,used:0}),send:async p=>{scheduleSends.push(p);return 'accepted'},clock:()=>now,...overrides})}});
const scheduleEvents=[],scheduleSends=[],edit1={...sc,operationId:op(),expectedVersion:1,scheduleOverrides:[slot('one','',{eventDate:'2027-03-16'}),slot('two','',{venue:'変更会場'})],scheduleChangeReason:'会場都合'};
await actual(edit1);assert.equal(scheduleSends.length,1);assert.deepEqual(scheduleSends[0].to,[subjects.alice]);assert(scheduleSends[0].messages[0].text.includes('開催日・会場が変更'));assert(!scheduleSends[0].messages[0].text.includes('会場都合'));assert.equal(scheduleEvents[0].affectedCount,2);assert.equal(db0.prepare('SELECT recipient_count FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit1.operationId).recipient_count,1);
await actual(edit1);assert.equal(scheduleEvents.length,1);assert.equal(await deliverEntryNotice({db,event:scheduleEvents[0],enabled:true,...transport}), 'skipped');assert.equal(scheduleSends.length,1);
const nochange={...edit1,operationId:op(),expectedVersion:2,eligibilityNotice:'資格を補足'};await actual(nochange);assert.equal(scheduleSends.length,1);assert.equal(scheduleEvents.at(-1).affectedCount,0);
const edit2={...edit1,operationId:op(),expectedVersion:3,scheduleOverrides:[slot('one','',{eventDate:'2027-03-17'}),slot('two','',{venue:'変更会場'})]};await actual(edit2,{verifyFollower:async()=>null});assert.equal(db0.prepare('SELECT status FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit2.operationId).status,'skipped');assert.equal(scheduleSends.length,1);
const edit3={...edit2,operationId:op(),expectedVersion:4,scheduleOverrides:[slot('one','',{eventDate:'2027-03-18'}),slot('two','',{venue:'変更会場'})]};await actual(edit3,{readQuota:async()=>({limit:200,used:200})});assert.equal(db0.prepare('SELECT status FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit3.operationId).status,'skipped');
const edit4={...edit3,operationId:op(),expectedVersion:5,scheduleOverrides:[slot('one','',{eventDate:'2027-03-19'}),slot('two','',{venue:'変更会場'})]};await actual(edit4,{send:async()=>{throw Error('provider reply lost')}});assert.equal(db0.prepare('SELECT status FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit4.operationId).status,'unknown');assert.equal(await deliverEntryNotice({db,event:scheduleEvents.at(-1),enabled:true,...transport}),'skipped');
const edit5={...edit4,operationId:op(),expectedVersion:6,scheduleOverrides:[slot('one','',{eventDate:'2027-03-20'}),slot('two','',{venue:'変更会場'})]};await actual(edit5,{clock:()=>new Date(now.getTime()+120001)});assert(!db0.prepare('SELECT status FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit5.operationId));
const edit6={...edit5,operationId:op(),expectedVersion:7,scheduleOverrides:[slot('one','',{eventDate:'2027-03-21'}),slot('two','',{venue:'変更会場'})]};await actual(edit6,{readQuota:async()=>{db0.exec("UPDATE app_entry_applications SET version=version+1 WHERE application_id='ns-one'");return {limit:200,used:0}}});assert.equal(db0.prepare('SELECT status FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit6.operationId).status,'skipped');assert.equal(scheduleSends.length,1);
const batchFollower=await import('../d1-staging/app-native/line-friendship.mjs');await free.observeEntryWebhook(freeEnv,{type:'follow',mode:'active',source:{type:'user',userId:subjects.alice},timestamp:now.getTime()},now);assert.deepEqual(await batchFollower.entryFollowersConfirmed(freeEnv,[subjects.alice,subjects.bob],now),[subjects.alice]);assert.deepEqual(await batchFollower.entryFollowersConfirmed(freeEnv,[subjects.alice,subjects.alice],now),[]);assert.deepEqual(await batchFollower.entryFollowersConfirmed(freeEnv,[subjects.alice],new Date(now.getTime()+batchFollower.ENTRY_FRIENDSHIP_MAX_AGE+1)),[]);
let schedulePushes=0;const edit7={...edit6,operationId:op(),expectedVersion:8,scheduleOverrides:[slot('one','',{eventDate:'2027-03-22'}),slot('two','',{venue:'変更会場'})]};await api.saveEntryTournament({db,verifiedLineSubject:subjects.admin,body:edit7,auditHmacKey:key,now,onEntryTournamentCommitted:e=>free.sendFreeEntryNotice(freeEnv,e,{...freeOptions,readQuota:async()=>({limit:200,used:199}),fetchImpl:async(url,o)=>{schedulePushes++;assert.equal(url,'https://api.line.me/v2/bot/message/push');assert.equal(JSON.parse(o.body).to,subjects.alice);assert(o.headers['X-Line-Retry-Key']);return new Response('{}',{status:200})}})});assert.equal(schedulePushes,1);assert.equal(db0.prepare('SELECT status FROM app_entry_schedule_notice_delivery WHERE operation_id=?').get(edit7.operationId).status,'accepted');
console.log('PASS schedule notice: committed affected applicants only, distinct owner, no-op, follower/quota refusal, unknown nonretry, stale and concurrent application version; validated guidance projection');
// Scope member list payloads before returning them from D1, not only in JS.
// A growing set of unrelated closed events must not add rows to the payload.
const beforeScope=await call('readEntryTournaments','alice',{});
const oldBatch=db.batch;let captured=[];db.batch=async ss=>{const rows=await oldBatch(ss);captured=rows.map(r=>r.results.length);return rows;};
await call('readEntryTournaments','alice',{});const beforeCounts=captured.slice();
const insertCup=db0.prepare("INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue,published) VALUES(?,?,'2025-01-01','架空会場',1)");
const insertCat=db0.prepare("INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES(?,'s','シングルス',1)");
const insertApp=db0.prepare("INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES(?,?,'s','bob','approved')");
const insertPlayer=db0.prepare("INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES(?,?,1,'bob')");
const insertReason=db0.prepare("INSERT INTO app_entry_operations(operation_id,application_id,actor_member_id,request_hash,at_raw,before_json,after_json,response_json,reason) VALUES(?,?,'admin','fixture','2025-01-01T00:00:00.000Z','{}','{\"action\":\"edit\",\"status\":\"approved\"}','{\"_entryWriteVersion\":2}','他人の非公開理由')");
db0.exec('BEGIN');for(let i=0;i<200;i++){const tid='scope-old-'+i,aid=tid+'-app';insertCup.run(tid,tid);insertCat.run(tid);insertApp.run(aid,tid);insertPlayer.run(aid,tid);for(let k=0;k<3;k++)insertReason.run(aid+'-'+k,aid);}db0.exec('COMMIT');
assert.deepEqual(await call('readEntryTournaments','alice',{}),beforeScope);assert.deepEqual(captured,beforeCounts);assert(!JSON.stringify(beforeScope).includes('他人の非公開理由'));
// An older common date may still have a future rank-specific slot; it must
// remain visible. Past own applications and approved partner applications
// likewise must not disappear. The existing admin view retains all rows.
db0.exec("INSERT INTO app_entry_schedule_overrides(tournament_id,category_id,rank_key,event_date) VALUES('scope-old-0','s','','2027-01-01')");
const scopeLater=(await call('readEntryTournaments','alice',{})).tournaments.find(t=>t.tournamentId==='scope-old-0');assert(scopeLater);assert.equal(scopeLater.approved.length,1);assert.equal(scopeLater.applications.length,0);assert(!JSON.stringify(scopeLater).includes('他人の非公開理由'));
const adminScope=(await call('readEntryTournaments','admin',{})).tournaments;assert.equal(adminScope.filter(t=>t.tournamentId.startsWith('scope-old-')).length,200);assert.equal(adminScope.find(t=>t.tournamentId==='scope-old-1').applications[0].reasons.length,3);
db.batch=oldBatch;
for(const index of ['app_entry_application_owner','app_entry_application_tournament','app_entry_operation_application','app_entry_published_date','app_entry_override_date'])assert(db0.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name=?").get(index));
assert(db0.prepare('EXPLAIN QUERY PLAN SELECT reason FROM app_entry_operations WHERE application_id=? ORDER BY at_raw,operation_id').all('scope-old-1-app').some(r=>r.detail.includes('app_entry_operation_application')));
console.log('PASS member list scope: 200 unrelated past applications / 600 reasons excluded before transport, future override visible, admin retained, indexed correction lookup');
// Mixed team conditions reuse the category definition; no new database tables.
const composition={id:'entry-team-composition',label:'男女構成',scope:'team',type:'choice',required:false,maxLength:80,choices:['男子2人・女子2人']};
const individualRanks={id:'entry-team-singles-rank',label:'個人戦シングルスランク',scope:'player',type:'choice',required:true,maxLength:50,choices:['2部','3部','未設定']};
const specialTeam={id:'team4',name:'架空混成団体戦',playerCount:4,genderRule:'any',ranks:[],fields:[composition,individualRanks]};
assert.throws(()=>fieldApi.validateTeamDefinition(fieldApi.normalizeFields(specialTeam.fields),5,'any'),e=>e.detail==='ENTRY_TEAM_COMPOSITION');
assert.throws(()=>fieldApi.validateTeamDefinition(fieldApi.normalizeFields(specialTeam.fields),4,'male'),e=>e.detail==='ENTRY_TEAM_COMPOSITION');
assert.throws(()=>fieldApi.normalizeFields([{...composition,choices:['男子0人・女子4人']}]),e=>e.detail==='ENTRY_TEAM_COMPOSITION');
const tReq={...tournament,operationId:op(),tournamentId:'teamCup',eventDate:'2027-04-03',recruitmentDeadline:null,associationDeadline:null,expectedVersion:0,recruitmentOpen:true,categories:[specialTeam]};
await reject('saveEntryTournament','admin',{...tReq,categories:[{...specialTeam,playerCount:5}]},'invalid_input','ENTRY_TEAM_COMPOSITION');
await call('saveEntryTournament','admin',tReq);
const teamPlayers=[{memberId:'alice'},{memberId:'bob'},{memberId:null,name:'架空チーム外部女',affiliation:'架空',gender:null,consent:true},{memberId:null,name:'架空チーム外部男',affiliation:'架空',gender:null,consent:true}];
const teamAnswers={team:{},players:['2部','3部','未設定','2部'].map(v=>({'entry-team-singles-rank':v}))};
const teamApp={...makeApp('teamCup','teamApp','team4',teamPlayers[0],teamAnswers,null),players:teamPlayers};
// A legacy composition field remains readable; external players exempt the application from gender validation.
await reject('changeEntryApplication','admin',{...teamApp,answers:{...teamAnswers,team:{'entry-team-composition':'男子2人・女子2人'}}},'invalid_input','ENTRY_FIELDS');
await reject('changeEntryApplication','admin',{...teamApp,answers:{...teamAnswers,players:[{},...teamAnswers.players.slice(1)]}},'invalid_input','ENTRY_FIELDS');
await reject('changeEntryApplication','admin',{...teamApp,answers:{...teamAnswers,players:[{'entry-team-singles-rank':'1部'},...teamAnswers.players.slice(1)]}},'invalid_input','ENTRY_FIELDS');
await call('changeEntryApplication','admin',teamApp);
const teamOutput=(await exportCall('admin','teamCup')).applications[0];assert.deepEqual(teamOutput.players.map(p=>p.fields['entry-team-singles-rank']),['2部','3部','未設定','2部']);assert(!Object.hasOwn(teamOutput.teamFields,'entry-team-composition'));assert.equal(db0.prepare('SELECT rank_kind FROM app_entry_categories WHERE tournament_id=?').get('teamCup').rank_kind,'none');
const savedTeam=(await call('readEntryTournaments','alice',{})).tournaments.find(t=>t.tournamentId==='teamCup');assert.deepEqual(savedTeam.categories[0].fields,specialTeam.fields);assert(!JSON.stringify(savedTeam.applications[0].answers).includes('entry-team-composition'));
await reject('saveEntryTournament','admin',{...tReq,operationId:op(),expectedVersion:1,categories:[{...specialTeam,fields:[{...composition,choices:['男子1人・女子3人']},individualRanks]}]},'conflict','ENTRY_EXISTING_APPLICATIONS');
console.log('PASS custom team: external gender exemption, rank declarations, rejection of tampered config and missing ranks, export and existing application guard');
// #731: all-known gender mismatch is still rejected; one unknown member exempts the whole application.
const mdRedesign={id:'md',name:'男子ダブルス',playerCount:2,genderRule:'male',ranks:[],fields:[]};
await makeCup('genderRedesignCup','2027-04-04',mdRedesign);
const genderApp={...makeApp('genderRedesignCup','genderRedesignApp','md',{memberId:'alice'},{team:{},players:[{},{}]},null),players:[{memberId:'alice'},{memberId:'bob'}]};
await reject('changeEntryApplication','admin',genderApp,'invalid_input','ENTRY_GENDER');
await reject('changeEntryApplication','admin',{...genderApp,players:[{memberId:'alice'},{memberId:'alice'}]},'conflict','ENTRY_DUPLICATE_OR_COUNT');
await reject('changeEntryApplication','admin',{...genderApp,players:[{memberId:'alice'},{memberId:'inactive'}]},'invalid_input','ENTRY_MEMBER_CHANGED');
assert.equal((await call('changeEntryApplication','admin',{...genderApp,players:[{memberId:'alice'},{memberId:'other'}]})).status,'approved');
console.log('PASS #731 gender: known mismatch rejects, unknown member allowed, duplicate and inactive member still reject');
// #1121: existing real schemas, no new DDL. Plans do not enter the actual
// duty or credit ledger. A confirmed actual uses the old atomic writer.
{
 const {saveEntryDuty,changeTournament,lookupTournament,entryDutyListStatement,projectEntryDuties}=await import('../d1-staging/app-native/tournament-native.mjs');
 db0.exec(fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/my-smash-candidate.sql'),'utf8'));
 const cup=await makeCup('dutyCup','2027-05-02',{id:'single',name:'男子シングルス',playerCount:1,genderRule:'male',ranks:[],fields:[]});
 const keyAt=new Date('2027-05-03T00:00:00Z'),beforeDay=new Date('2027-05-02T14:59:59Z');
 const ctx=(body,time=now,who='admin',enabled=true)=>({db,verifiedLineSubject:subjects[who],body,now:time,auditHmacKey:key,entryDutyEnabled:enabled});
 const duty=(revision,phase,ids,extra={})=>({operationId:op(),tournamentId:'dutyCup',expectedVersion:cup.version,expectedDutyRevision:revision,phase,memberIds:ids,memo:'',...extra});
 const plan=duty(0,'planned',['alice','bob'],{memo:'架空予定'});
 const count=table=>db0.prepare('SELECT COUNT(*) n FROM '+table).get().n;
 const bal=id=>db0.prepare("SELECT COALESCE(SUM(delta),0) n FROM app_smash_ticket_journal WHERE member_id=?").get(id).n;
 await assert.rejects(saveEntryDuty(ctx(plan,now,'alice')),e=>e.code==='forbidden');
 await assert.rejects(saveEntryDuty(ctx(plan,now,'admin',false)),e=>e.code==='forbidden');
 await assert.rejects(saveEntryDuty(ctx(duty(0,'planned',['inactive']))),e=>e.code==='conflict');
 await assert.rejects(saveEntryDuty(ctx(duty(0,'confirmed',['alice']),beforeDay)),e=>e.code==='conflict');
 const planned=await saveEntryDuty(ctx(plan));assert.equal(planned.dutyRevision,1);
 assert.deepEqual(await saveEntryDuty(ctx(plan)),planned);
 assert.equal(count('app_tournament_events'),0);assert.equal(count('app_tournament_assignments'),0);assert.equal(count('app_smash_ticket_journal'),0);
 const adminList=await api.readEntryTournaments(ctx({}));assert.equal(adminList.entryDutyAvailable,true);
 assert.deepEqual(adminList.tournaments.find(t=>t.tournamentId==='dutyCup').duty,{phase:'planned',revision:1,memberIds:['alice','bob'],memo:'架空予定',actualDate:null});
 assert.equal(adminList.tournaments.find(t=>t.tournamentId==='dutyCup').canDeleteRelated,false);
 const memberList=await api.readEntryTournaments(ctx({},now,'alice'));assert(!JSON.stringify(memberList).includes('架空予定'));assert(memberList.tournaments.every(t=>!Object.hasOwn(t,'duty')));
 const preview=await api.readEntryTournaments(ctx({mode:'delete-preview',tournamentId:'dutyCup'}));assert.equal(preview.canDelete,false);
 await assert.rejects(saveEntryDuty(ctx(duty(0,'planned',[]))),e=>e.code==='conflict');
 db0.exec("UPDATE app_smash_ticket_program SET state='active'; INSERT INTO app_smash_eligibility_events VALUES('alice',1,'2027-05-01T00:00:00.000Z',1),('bob',1,'2027-05-01T00:00:00.000Z',0)");
 const actual=duty(1,'confirmed',['alice','bob'],{memo:'実績'});
 await assert.rejects(saveEntryDuty(ctx(actual,beforeDay)),e=>e.code==='conflict');
 assert.equal(count('app_smash_ticket_journal'),0);
 lose=true;const confirmed=await saveEntryDuty(ctx(actual,keyAt));assert.equal(confirmed.dutyRevision,2);
 assert.equal(count('app_tournament_events'),1);assert.equal(count('app_tournament_assignments'),2);assert.equal(bal('alice'),2);assert.equal(bal('bob'),0);
 assert.deepEqual(await saveEntryDuty(ctx(actual,keyAt)),confirmed);assert.equal(bal('alice'),2);
 assert.deepEqual((await api.lookupEntryOperation(ctx({operationId:actual.operationId,kind:'duty'},keyAt,'admin',false))).result,confirmed);
 await assert.rejects(api.lookupEntryOperation(ctx({operationId:actual.operationId,kind:'duty'},keyAt,'alice')),e=>e.code==='forbidden');
 await assert.rejects(api.lookupEntryOperation(ctx({operationId:actual.operationId,kind:'tournament'},keyAt)),e=>e.code==='conflict');
 const event=db0.prepare('SELECT * FROM app_tournament_events').get();
 assert.equal(event.event_date,'2027-05-02');assert.match(event.event_id,/^TE-ENTRY-[a-f0-9]{64}$/);
 await assert.rejects(changeTournament(ctx({operationId:op(),action:'save',eventId:event.event_id,expectedVersion:1,date:event.event_date,name:event.name,memo:'',memberIds:['alice']},keyAt)),e=>e.code==='forbidden');
 await assert.rejects(lookupTournament(ctx({operationId:op(),eventId:event.event_id,version:2,deleted:false,cancel:true},keyAt)),e=>e.code==='forbidden');
 db0.exec("INSERT INTO app_smash_eligibility_events VALUES('bob',2,'2027-05-03T00:01:00.000Z',1)");
 await saveEntryDuty(ctx(duty(2,'confirmed',['bob']),new Date('2027-05-03T01:00:00Z')));assert.equal(bal('alice'),0);assert.equal(bal('bob'),0);
 await saveEntryDuty(ctx(duty(3,'confirmed',[]),new Date('2027-05-03T01:01:00Z')));assert.equal(count('app_tournament_assignments'),0);
 const after=await api.readEntryTournaments(ctx({},keyAt));const row=after.tournaments.find(t=>t.tournamentId==='dutyCup');
 assert.equal(row.duty.phase,'confirmed');assert.equal(row.duty.revision,4);assert.deepEqual(row.duty.memberIds,[]);assert.equal(row.canDeleteRelated,false);
 await assert.rejects(saveEntryDuty(ctx(duty(4,'planned',['alice']),now)),e=>e.code==='conflict');
 const raced=duty(4,'confirmed',['alice']);raceDuty=true;await assert.rejects(saveEntryDuty(ctx(raced,keyAt)),e=>e.code==='conflict'&&e.detail==='TOURNAMENT_STALE');assert.equal(count('app_tournament_assignments'),0);assert.equal(bal('alice'),0);assert.deepEqual(await api.lookupEntryOperation(ctx({operationId:raced.operationId,kind:'duty'},keyAt)),{found:false});
 const oldWitness=require('../scripts/app-native-business-stage.cjs').tournamentWitnessSql();assert.equal(db0.prepare(oldWitness).get().bad,0);
 console.log('PASS #1121 entry duty: plan/no credit, JST elapsed boundary, actual credit/replay, signed correction, privacy, retired route and old ledger witness');
}
{
 const first={...tournament,tournamentId:'closed-publication1262',operationId:op(),expectedVersion:0,recruitmentOpen:false,eventDate:'2026-12-02',recruitmentDeadline:'2026-12-01T00:00:00.000Z',associationDeadline:'2026-12-01'};
 await call('saveEntryTournament','admin',first);
 const body={operationId:op(),tournamentId:first.tournamentId,expectedVersion:1,publicationOnly:true};
 const before=new Date('2026-11-30T23:59:59.999Z'),boundary=new Date('2026-12-01T00:00:00.000Z');
 await assert.rejects(call('saveEntryTournament','admin',body,before),e=>e.code==='conflict');
 await assert.rejects(call('saveEntryTournament','alice',body,boundary),e=>e.code==='forbidden');
 failAudit=true;await assert.rejects(call('saveEntryTournament','admin',body,boundary),e=>e.code==='result_unknown');failAudit=false;
 assert.equal(db0.prepare('SELECT published FROM app_entry_tournaments WHERE tournament_id=?').get(first.tournamentId).published,0);
 lose=true;const saved=await call('saveEntryTournament','admin',body,boundary);
 assert.equal(saved.published,true);assert.equal(saved.recruitmentOpen,false);assert.equal(saved.version,2);
 assert.deepEqual(await call('saveEntryTournament','admin',body,boundary),saved);
 const row=(await call('readEntryTournaments','other',{},boundary)).tournaments.find(t=>t.tournamentId===first.tournamentId);
 assert.equal(row.published,true);assert.equal(row.accepting,false);
 await assert.rejects(call('saveEntryTournament','admin',{...body,operationId:op(),expectedVersion:2},boundary),e=>e.code==='conflict');
 const noDeadline={...first,tournamentId:'no-deadline1262',operationId:op(),recruitmentDeadline:null,associationDeadline:null};
 await call('saveEntryTournament','admin',noDeadline);
 await assert.rejects(call('saveEntryTournament','admin',{...body,operationId:op(),tournamentId:noDeadline.tournamentId},boundary),e=>e.code==='conflict');
 const sameDay={...first,tournamentId:'same-day1262',operationId:op(),eventDate:'2026-12-02'};
 await call('saveEntryTournament','admin',sameDay);
 assert.equal((await call('saveEntryTournament','admin',{...body,operationId:op(),tournamentId:sameDay.tournamentId},new Date('2026-12-02T00:00:00.000Z'))).published,true);
 const past={...first,tournamentId:'past-day1262',operationId:op()};await call('saveEntryTournament','admin',past);
 await assert.rejects(call('saveEntryTournament','admin',{...body,operationId:op(),tournamentId:past.tournamentId},new Date('2026-12-03T00:00:00.000Z')),e=>e.code==='conflict');
 console.log('PASS #1262 initial publication-only: deadline boundary, no deadlines, final-day, role, rollback, lost response and no reopening');
}
})().catch(e=>{console.error(e);process.exitCode=1});
