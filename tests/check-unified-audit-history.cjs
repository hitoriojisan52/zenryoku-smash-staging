// Candidate regression. Run with Node 22; no network, credentials or real D1.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
(async()=>{
 const {buildAuditV2Query,projectAuditV2,auditEntrySchemaQuery,auditEntrySchemaState}=await import('../d1-staging/app-native/developer-audit.mjs');
 const db=new DatabaseSync(':memory:');
 const sql=[
 'CREATE TABLE members(member_id TEXT PRIMARY KEY,display_name TEXT,name_kana TEXT,active INTEGER,is_admin INTEGER,line_user_id TEXT)',
 'CREATE TABLE app_developer_accounts(member_id TEXT,elevated INTEGER)',
 'CREATE TABLE duty_teams(team_id TEXT,active INTEGER)',
 'CREATE TABLE team_memberships(team_id TEXT,member_id TEXT,active INTEGER)',
 'CREATE TABLE withdrawal_history(member_id TEXT,display_name TEXT,state TEXT)',
 'CREATE TABLE practices(practice_id TEXT,practice_date TEXT,place TEXT)',
 'CREATE TABLE visitor_requests(request_id TEXT,name TEXT)',
 'CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,display_name TEXT)',
 'CREATE TABLE ledger_rows(row_id TEXT,label TEXT)',
 'CREATE TABLE operation_audit(operation TEXT,actor_member_id TEXT,timestamp_raw TEXT,target_id TEXT,result_json TEXT)',
 'CREATE TABLE app_smash_operations(member_id TEXT,kind TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_smash_admin_operations(actor_member_id TEXT,kind TEXT,at_raw TEXT,response_json TEXT,after_json TEXT)',
 'CREATE TABLE app_tournament_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_entry_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT,after_json TEXT)',
 'CREATE TABLE app_entry_profile_operations(actor_member_id TEXT,at_raw TEXT,member_id TEXT)',
 'CREATE TABLE app_entry_tournament_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_entry_rank_operations(actor_member_id TEXT,at_raw TEXT,member_id TEXT)',
 'CREATE TABLE app_entry_notice_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_entry_document_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_smash_ticket_journal(member_id TEXT,at_raw TEXT,kind TEXT,delta INTEGER)',
 'CREATE TABLE app_notification_runs(started_at TEXT,state TEXT,entries_json TEXT)',
 'CREATE TABLE app_entry_notice_delivery(at_raw TEXT,status TEXT,recipient_count INTEGER)',
 'CREATE TABLE app_entry_schedule_notice_delivery(at_raw TEXT,status TEXT,recipient_count INTEGER)'
 ];for(const s of sql)db.exec(s);
 const at='2026-12-03T00:00:00.000Z',now=new Date('2026-12-03T08:00:00Z');
 db.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('MEM-1','架空太郎','カクウタロウ',1,1,'secret-line-id');
 db.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('MEM-2','架空次郎','カクウジロウ',1,1,'secret-other-line-id');
 db.prepare('INSERT INTO practices VALUES(?,?,?)').run('PR-1','2026-12-03','架空会場');
 const insert=db.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?)');
 for(let i=0;i<52;i++)insert.run('payment','MEM-1',at,'P-'+i,JSON.stringify({requestHash:'secret-hash',response:{practiceId:'PR-1',completed:i%2===0}}));
 insert.run('attendance.auto_absent',null,at,'P-1','{}');
 insert.run('member.apply',null,at,'REQ-1','{}');
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',at,JSON.stringify({rarity:'UR',cardId:'secret-card-id',balance:4}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',at,JSON.stringify({stopped:true}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-2','exchange',at,JSON.stringify({exchanged:3}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',at,JSON.stringify({cancelled:true}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','profile',at,JSON.stringify({autoInitialized:true,version:1}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','profile',at,JSON.stringify({automaticFirstCard:true,awarded:5}));
 db.prepare('INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?)').run('MEM-1',at,'draw',-1);
 db.prepare('INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?)').run('MEM-1',at,'practice',3);
 db.prepare('INSERT INTO app_notification_runs VALUES(?,?,?)').run(at,'done',JSON.stringify([{status:'accepted',names:['secret-name']},{status:'unknown'}]));
 const request={version:2,scope:'member',memberId:'MEM-1',period:'30',group:'all',before:null};
 const run=b=>{const query=buildAuditV2Query({},b,now);return db.prepare(query.sql).all(...query.args);};
 const page1=run(request);assert.equal(page1.length,51);
 const last=page1[49],page2=run({...request,before:{at:last.timestamp_raw,source:last.source,cursor:last.cursor}});
 assert.equal(page2.length,5);assert.equal(new Set([...page1.slice(0,50),...page2].map(x=>x.source+':'+x.cursor)).size,55);
 const projected=[...page1.slice(0,50),...page2].map(projectAuditV2);
 assert.equal(projected.filter(x=>x.label==='集金チェック変更').length,52);
 assert.equal(projected.filter(x=>x.label==='ガチャ実行').length,1);
 assert.equal(projected.filter(x=>x.label.includes('停止')).length,1);
 assert.equal(projected.filter(x=>x.label.includes('取消')).length,1);
 assert(!JSON.stringify(projected).includes('secret-'));
 assert.equal(run({...request,group:'smash'}).length,3);
 assert.equal(run({...request,scope:'all',memberId:null,group:'smash'}).length,4);
 const system=run({...request,scope:'system',memberId:null}).map(projectAuditV2);
 assert.equal(system.length,4);assert(system.every(x=>x.actor==='自動処理'));assert(system.some(x=>x.label==='マイカード自動作成'));assert(!JSON.stringify(system).includes('secret-name'));
 const registration=run({...request,scope:'all',memberId:null,group:'member'}).map(projectAuditV2);assert.equal(registration.length,1);assert.equal(registration[0].actor,'登録前の申請者');
 assert.throws(()=>buildAuditV2Query({}, {...request,before:{at:'',source:'core',cursor:1}},now));
 assert.throws(()=>buildAuditV2Query({}, {...request,group:'x'},now));
 const entryTables=db.prepare(auditEntrySchemaQuery()).all();assert.equal(auditEntrySchemaState(entryTables),true);assert.equal(auditEntrySchemaState([]),false);assert.throws(()=>auditEntrySchemaState(entryTables.slice(1)));
 const smashOnly=buildAuditV2Query({}, {...request,group:'smash'},now);assert(!smashOnly.tables.includes('operation_audit'));assert(!smashOnly.tables.some(x=>x.startsWith('app_entry_')));
 const sysTournament=buildAuditV2Query({}, {...request,scope:'system',memberId:null,group:'tournament'},now);assert.equal(sysTournament.sql,null);
 // Use the exact approved empty production definitions offline; no live DB or write credentials.
 const plan=require('../scripts/app-native-production-schema.cjs').buildPlan(),real=new DatabaseSync(':memory:');
 for(const type of ['table','index','trigger'])for(const obj of plan.expected.objects.filter(x=>x.type===type))real.exec(obj.sql);
 assert.equal(auditEntrySchemaState(real.prepare(auditEntrySchemaQuery()).all()),false);
 for(const scope of ['member','all','system'])for(const group of ['all','smash','tournament','notification','other']){const req={...request,scope,memberId:scope==='member'?'MEM-1':null,group};const query=buildAuditV2Query({},req,now,false);if(query.sql){assert(!query.tables.some(x=>x.startsWith('app_entry_')));assert.equal(real.prepare(query.sql).all(...query.args).length,0);}}
 // Adding the real entry schema to the same offline DB proves optional stage compatibility.
 real.exec(fs.readFileSync('d1-staging/app-native/tournament-entry-schema-candidate.sql','utf8'));
 real.exec('BEGIN');real.exec(require('../scripts/tournament-entry-deployment-witness.cjs').migrationSql());real.exec('COMMIT');
 assert.equal(auditEntrySchemaState(real.prepare(auditEntrySchemaQuery()).all()),true);
 for(const scope of ['member','all','system']){const q=buildAuditV2Query({}, {...request,scope,memberId:scope==='member'?'MEM-1':null},now,true);assert.equal(real.prepare(q.sql).all(...q.args).length,0);}
 real.close();
 const ui=fs.readFileSync('d1-staging/app-native/d1-audit-ui.js','utf8');
 const body=ui.slice(ui.indexOf(' function jstDay('),ui.indexOf(' function renderHistory('));
 const group=new Function(body+';return groupRecords;')();
 const payment=(at,key='MEM-1|payment|PR-1')=>({at,groupKey:key,label:'集金チェック変更'});
 assert.equal(group([payment(at),payment(at)]).length,1);
 assert.equal(group([payment(at),{at,label:'収支確定'},payment(at)]).length,3);
 assert.equal(group([payment(at),payment(at,'MEM-2|payment|PR-1')]).length,2);
 assert.equal(group([payment(at),payment(at,'MEM-1|payment|PR-2')]).length,2);
 assert.equal(group([payment(at),payment('2026-12-02T23:54:59.000Z')]).length,2);
 assert.equal(group([payment('2026-12-03T15:00:00.000Z'),payment('2026-12-03T14:59:59.000Z')]).length,2);
 console.log('unified audit candidate regression PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
