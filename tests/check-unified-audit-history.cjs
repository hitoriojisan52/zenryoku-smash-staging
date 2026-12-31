// Candidate regression. Run with Node 22; no network, credentials or real D1.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
(async()=>{
 const {buildAuditV2Query,projectAuditV2,auditEntrySchemaQuery,auditEntrySchemaState,auditReadWitnessSql,readAuditHistory,mergeAuditV2Rows,readAuditMembers,buildAuditLastOperationQueries,mergeAuditLastOperations,auditLastOperationWitnessSql}=await import('../d1-staging/app-native/developer-audit.mjs');
 for(const [op,label] of [['parking.configure','駐車場利用設定'],['parking.set-open','駐車場希望受付の変更'],['parking.confirm','駐車場利用者確定']]){
  const view=projectAuditV2({source:'core',operation:op,actor_member_id:'MEM-1',actor_name:'架空',practice_date:'2026-12-03',target_id:'PR-1',timestamp_raw:'2026-12-03T00:00:00.000Z',result_json:JSON.stringify({requestHash:'secret-hash',response:{practiceId:'PR-1',enabled:true,selectedIds:['secret-selection']}})});
  assert.equal(view.label,label);assert.ok(!/secret-(?:hash|selection)/.test(JSON.stringify(view)));
  if(op==='parking.configure')assert.ok(view.details.includes('設定：ON'));
 }
 const db=new DatabaseSync(':memory:');
 const sql=[
 'CREATE TABLE members(member_id TEXT PRIMARY KEY,display_name TEXT,name_kana TEXT,active INTEGER,is_admin INTEGER,line_user_id TEXT)',
 'CREATE TABLE app_developer_accounts(member_id TEXT,elevated INTEGER,role_version INTEGER,phrase_hash TEXT)',
 'CREATE TABLE duty_teams(team_id TEXT,active INTEGER)',
 'CREATE TABLE team_memberships(team_id TEXT,member_id TEXT,active INTEGER)',
 'CREATE TABLE withdrawal_history(member_id TEXT,display_name TEXT,state TEXT)',
 'CREATE TABLE practices(practice_id TEXT,practice_date TEXT,place TEXT)',
 'CREATE TABLE visitor_requests(request_id TEXT,name TEXT)',
 'CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,display_name TEXT)',
 'CREATE TABLE ledger_rows(row_id TEXT,label TEXT)',
 'CREATE TABLE operation_audit(operation TEXT,actor_member_id TEXT,timestamp_raw TEXT,target_id TEXT,result_json TEXT,operation_id TEXT UNIQUE)',
 'CREATE TABLE app_smash_operations(member_id TEXT,kind TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_smash_admin_operations(actor_member_id TEXT,kind TEXT,at_raw TEXT,response_json TEXT,after_json TEXT)',
 'CREATE TABLE app_tournament_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_entry_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT,after_json TEXT)',
 'CREATE TABLE app_entry_profile_operations(actor_member_id TEXT,at_raw TEXT,member_id TEXT)',
 'CREATE TABLE app_entry_tournament_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_entry_rank_operations(actor_member_id TEXT,at_raw TEXT,member_id TEXT)',
 'CREATE TABLE app_entry_notice_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_entry_document_operations(actor_member_id TEXT,at_raw TEXT,response_json TEXT)',
 'CREATE TABLE app_smash_ticket_journal(member_id TEXT,at_raw TEXT,kind TEXT,delta INTEGER,source_id TEXT)',
 'CREATE TABLE app_notification_runs(started_at TEXT,state TEXT,entries_json TEXT)',
 'CREATE TABLE app_entry_notice_delivery(at_raw TEXT,status TEXT,recipient_count INTEGER)',
 'CREATE TABLE app_entry_schedule_notice_delivery(at_raw TEXT,status TEXT,recipient_count INTEGER)'
 ];for(const s of sql)db.exec(s);
 const at='2026-12-03T00:00:00.000Z',now=new Date('2026-12-03T08:00:00Z');
 db.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('MEM-1','架空太郎','カクウタロウ',1,1,'secret-line-id');
 db.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('MEM-2','架空次郎','カクウジロウ',1,1,'secret-other-line-id');
 db.prepare('INSERT INTO practices VALUES(?,?,?)').run('PR-1','2026-12-03','架空会場');
 const insert=db.prepare('INSERT INTO operation_audit(operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?)');
 for(let i=0;i<52;i++)insert.run('payment','MEM-1',at,'P-'+i,JSON.stringify({requestHash:'secret-hash',response:{practiceId:'PR-1',completed:i%2===0}}));
 insert.run('attendance.auto_absent',null,at,'P-1','{}');
 insert.run('member.apply',null,at,'REQ-1','{}');
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',at,JSON.stringify({rarity:'UR',cardId:'secret-card-id',balance:4}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',at,JSON.stringify({stopped:true}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-2','exchange',at,JSON.stringify({exchanged:3}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',at,JSON.stringify({cancelled:true}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','profile',at,JSON.stringify({autoInitialized:true,version:1}));
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','profile',at,JSON.stringify({automaticFirstCard:true,awarded:5}));
 db.prepare('INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?,?)').run('MEM-1',at,'draw',-1,'CARD-1');
 db.prepare('INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?,?)').run('MEM-1',at,'practice',3,'PR-1');
 db.prepare('INSERT INTO app_notification_runs VALUES(?,?,?)').run(at,'done',JSON.stringify([{status:'accepted',names:['secret-name']},{status:'unknown'}]));
 const request={version:2,scope:'member',memberId:'MEM-1',period:'30',group:'all',before:null};
 const runPlan=(database,plan)=>mergeAuditV2Rows(plan.queries,plan.queries.map(q=>database.prepare(q.sql).all(...q.args)));
 const run=b=>runPlan(db,buildAuditV2Query({},b,now));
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
 const entryTables=db.prepare(auditEntrySchemaQuery()).all();assert(!auditEntrySchemaQuery().includes('pragma_'));assert.equal(auditEntrySchemaState(entryTables.filter(x=>x.name!=='app_entry_schedule_notice_delivery')),'legacy');assert.equal(auditEntrySchemaState(entryTables),true);assert.equal(auditEntrySchemaState([]),false);assert.throws(()=>auditEntrySchemaState(entryTables.filter(x=>x.name!=='app_entry_operations')));
 const smashOnly=buildAuditV2Query({}, {...request,group:'smash'},now);assert(!smashOnly.tables.includes('operation_audit'));assert(!smashOnly.tables.some(x=>x.startsWith('app_entry_')));
 const sysTournament=buildAuditV2Query({}, {...request,scope:'system',memberId:null,group:'tournament'},now);assert.deepEqual(sysTournament.queries,[]);
 // Use the exact approved empty production definitions offline; no live DB or write credentials.
 const plan=require('../scripts/app-native-production-schema.cjs').buildPlan(),real=new DatabaseSync(':memory:');
 for(const type of ['table','index','trigger'])for(const obj of plan.expected.objects.filter(x=>x.type===type))real.exec(obj.sql);
 assert.equal(auditEntrySchemaState(real.prepare(auditEntrySchemaQuery()).all()),false);
 for(const scope of ['member','all','system'])for(const group of ['all','smash','tournament','notification','other']){const req={...request,scope,memberId:scope==='member'?'MEM-1':null,group};const query=buildAuditV2Query({},req,now,false);assert(!query.tables.some(x=>x.startsWith('app_entry_')));assert.equal(runPlan(real,query).length,0);}
 // Adding the real entry schema to the same offline DB proves optional stage compatibility.
 real.exec(fs.readFileSync('d1-staging/app-native/tournament-entry-schema-candidate.sql','utf8'));
 assert.equal(auditEntrySchemaState(real.prepare(auditEntrySchemaQuery()).all()),'legacy');
 const legacyQ=buildAuditV2Query({}, {...request,scope:'all',memberId:null},now,'legacy');assert(!legacyQ.tables.includes('app_entry_schedule_notice_delivery'));assert.equal(runPlan(real,legacyQ).length,0);
 real.exec('BEGIN');real.exec(require('../scripts/tournament-entry-deployment-witness.cjs').migrationSql());real.exec('COMMIT');
 assert.equal(auditEntrySchemaState(real.prepare(auditEntrySchemaQuery()).all()),true);
 for(const scope of ['member','all','system']){const q=buildAuditV2Query({}, {...request,scope,memberId:scope==='member'?'MEM-1':null},now,true);assert.equal(runPlan(real,q).length,0);}
 for(const w of auditLastOperationWitnessSql(true)){const x=real.prepare(w.sql).get();assert.equal(x.n,0);assert.equal(x.invalid_n,0);}
 const witnesses=auditReadWitnessSql(now,true);assert.equal(witnesses.length,16);
 for(const w of witnesses){const empty=real.prepare(w.sql).get();assert.equal(empty.n,0);assert.equal(empty.invalid_n,0);}
 real.close();
 for(const w of witnesses){const value=db.prepare(w.sql).get();assert(value.n<=51);assert.equal(value.unique_n,value.n);assert.equal(value.invalid_n,0);assert(w.sql.length<5000);assert(!w.sql.includes(' UNION ALL '));}
 // Verify merge against an independent full UNION ordering oracle and ensure
 // source-local limits/cursors across different source IDs and timestamps.
 const all={...request,scope:'all',memberId:null};
 const p=buildAuditV2Query({},all,now);assert.equal(p.queries.length,10);assert(p.queries.every(x=>x.sql.length<4500&&x.args.length===5&&!x.sql.includes(' UNION ALL ')));
 const extra=db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)');
 for(let i=0;i<120;i++)extra.run('MEM-1','draw',i%3===0?'2026-12-03T00:00:00.001Z':at,JSON.stringify({rarity:'R'}));
 const oracleSql="SELECT 'core' AS source,rowid AS cursor,timestamp_raw FROM operation_audit WHERE actor_member_id IS NOT NULL OR operation='member.apply' UNION ALL SELECT 'smash',rowid,at_raw FROM app_smash_operations WHERE COALESCE(json_extract(response_json,'$.automaticFirstCard'),0)=0 AND COALESCE(json_extract(response_json,'$.autoInitialized'),0)=0 ORDER BY timestamp_raw DESC,source DESC,cursor DESC";
 const expected=db.prepare(oracleSql).all(),actual=[];let before=null;
 for(let n=0;n<10;n++){const rows=run({...all,before});actual.push(...rows.slice(0,50).map(({source,cursor,timestamp_raw})=>({source,cursor,timestamp_raw})));if(rows.length<=50)break;const last=rows[49];before={at:last.timestamp_raw,source:last.source,cursor:last.cursor};}
 assert.deepEqual(actual,expected.map(({source,cursor,timestamp_raw})=>({source,cursor,timestamp_raw})));
 db.prepare("DELETE FROM app_smash_operations WHERE json_extract(response_json,'$.rarity')='R'").run();
 assert.throws(()=>mergeAuditV2Rows([{source:'core'}],[[{source:'smash',cursor:1,timestamp_raw:at}]]),{detail:'AUDIT_ROW_SHAPE'});
 assert.throws(()=>mergeAuditV2Rows([{source:'core'}],[[{source:'core',cursor:1,timestamp_raw:at},{source:'core',cursor:1,timestamp_raw:at}]]),{detail:'AUDIT_ROW_SHAPE'});
 const sub='U'+'a'.repeat(32);db.prepare('UPDATE members SET line_user_id=? WHERE member_id=?').run(sub,'MEM-1');
 db.prepare('INSERT INTO app_developer_accounts VALUES(?,?,?,?)').run('MEM-1',1,1,'b'.repeat(64));
 const adapter={prepare(sql){return {bind(...args){return {sql,args,first:async()=>db.prepare(sql).get(...args)||null};}};},async batch(stmts){return stmts.map(({sql,args})=>({success:true,results:db.prepare(sql).all(...args)}));}};
 const args={db:adapter,verifiedLineSubject:sub,body:{...request,scope:'all',memberId:null},developerEnabled:true,now};
 const api=await readAuditHistory(args);assert.equal(api.data.version,2);assert.equal(api.data.entries.length,50);assert.equal(api.data.entryHistoryAvailable,true);assert(!JSON.stringify(api).includes(sub));
 await assert.rejects(()=>readAuditHistory({...args,verifiedLineSubject:'U'+'c'.repeat(32)}),{code:'forbidden'});
 const denied={...adapter,async batch(){throw Error('raw secret error');}};
 await assert.rejects(()=>readAuditHistory({...args,db:denied}),{code:'unavailable',detail:'AUDIT_SCHEMA_READ'});
 const partial={...adapter,async batch(stmts){const res=await adapter.batch(stmts);if(stmts.length>2)res[2]={success:false,results:[]};return res;}};
 await assert.rejects(()=>readAuditHistory({...args,db:partial}),{code:'unavailable',detail:'AUDIT_HISTORY_READ'});
 const revoked={...adapter,async batch(stmts){const res=await adapter.batch(stmts);if(stmts.length>2)res[0]={success:true,results:[{authorized:0}]};return res;}};
 await assert.rejects(()=>readAuditHistory({...args,db:revoked}),{code:'unavailable',detail:'AUDIT_HISTORY_READ'});
 db.exec('DROP TABLE app_entry_schedule_notice_delivery');const legacyApi=await readAuditHistory(args);assert.equal(legacyApi.data.entryHistoryPartial,true);assert.equal(legacyApi.data.entries.length,50);
 db.exec('CREATE TABLE app_entry_schedule_notice_delivery(at_raw TEXT,status TEXT,recipient_count INTEGER)');
 // #1259: the real developer-only page projection, not a second API. Current
 // names use the live consent/active flags; only independent snapshots survive.
 db.exec("SAVEPOINT card_audit1259");
 try{
  db.exec("CREATE TABLE app_smash_cards(card_id TEXT PRIMARY KEY,rarity TEXT,owner_member_id TEXT);CREATE TABLE app_smash_card_content(card_id TEXT PRIMARY KEY,display_name TEXT);CREATE TABLE app_smash_managed_card_content(card_id TEXT PRIMARY KEY,display_name TEXT);CREATE TABLE app_smash_profiles(member_id TEXT PRIMARY KEY,display_name TEXT,consent TEXT);");
  db.exec("INSERT INTO app_smash_cards VALUES('SR-PRIVATE-ID','SR','MEM-2'),('UR-INDEPENDENT-ID','UR','MEM-2'),('FIXED-ID','N',NULL),('UR-LEGACY-ID','UR','MEM-2');INSERT INTO app_smash_profiles VALUES('MEM-2','架空個人名','accepted');INSERT INTO app_smash_card_content VALUES('FIXED-ID','固定現在名');INSERT INTO app_smash_managed_card_content VALUES('UR-INDEPENDENT-ID','独立管理現在名');");
  db.prepare('INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?)').run('MEM-1','managedUr',at,JSON.stringify({cardId:'UR-INDEPENDENT-ID'}),'{}');
  const r=db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)'),when='2026-12-03T07:59:00.000Z';
  for(const v of [{rarity:'SR',cardId:'SR-PRIVATE-ID'},{rarity:'UR',cardId:'UR-LEGACY-ID'},{rarity:'UR',cardId:'UR-INDEPENDENT-ID',auditCardName:'独立管理当時名'},{rarity:'N',cardId:'FIXED-ID',auditCardName:'固定当時名'},{rarity:'N',cardId:'FIXED-ID'},{stopped:true,rarity:'SR',cardId:'SR-PRIVATE-ID'},{cancelled:true,cardId:'SR-PRIVATE-ID',rarity:'SR'}])r.run('MEM-2','draw',when,JSON.stringify(v));
  r.run('MEM-2','profile',when,JSON.stringify({version:2,auditProfileCurrent:true}));
  const q={...args,mySmashStoreEnabled:true,mySmashManagedEnabled:true,body:{...request,scope:'member',memberId:'MEM-2',group:'smash'}};
  const current=await readAuditHistory(q),flat=current.data.entries.flatMap(x=>x.details);
  assert.equal(flat.filter(x=>x==='カード名（現在）：架空個人名').length,3);
  assert.ok(flat.includes('カード名：固定当時名')&&flat.includes('カード名：独立管理当時名')&&flat.includes('カード名（現在）：固定現在名'));
  assert.ok(!JSON.stringify(current).match(/SR-PRIVATE-ID|FIXED-ID|UR-INDEPENDENT-ID|auditCardName|auditProfileCurrent/));
  db.exec("UPDATE app_smash_profiles SET display_name='名称変更後' WHERE member_id='MEM-2'");
  const renamed=await readAuditHistory(q);assert.ok(!JSON.stringify(renamed).includes('架空個人名'));assert.ok(JSON.stringify(renamed).includes('名称変更後'));
  db.exec("UPDATE app_smash_profiles SET consent='withdrawn' WHERE member_id='MEM-2'");
  const redacted=await readAuditHistory(q);assert.ok(!JSON.stringify(redacted).includes('名称変更後'));assert.ok(JSON.stringify(redacted).includes('独立管理当時名'));
  db.exec("UPDATE app_smash_profiles SET consent='accepted' WHERE member_id='MEM-2';UPDATE members SET active=0 WHERE member_id='MEM-2'");
  const retired=await readAuditHistory(q);assert.ok(!JSON.stringify(retired).includes('名称変更後'));
  await assert.rejects(()=>readAuditHistory({...q,developerEnabled:false}),{code:'forbidden'});
  await assert.rejects(()=>readAuditHistory({...q,verifiedLineSubject:'U'+'c'.repeat(32)}),{code:'forbidden'});
  console.log('#1259 developer API: authenticated projection, card privacy, fixed snapshots, current fallback and no raw identifiers PASS');
 }finally{db.exec('ROLLBACK TO card_audit1259; RELEASE card_audit1259');}

 // Exact 24h / 168h / 30d boundary, across actor and automatic sources.
 for(const days of [1,7,30]){
  const boundary=new Date(now.getTime()-days*86400000).toISOString(),older=new Date(Date.parse(boundary)-1).toISOString();
  const add=db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)');
  add.run('MEM-2','draw',boundary,'{}');add.run('MEM-2','draw',older,'{}');
  const req={...request,scope:'member',memberId:'MEM-2',period:String(days),group:'smash'};
  const rr=await readAuditHistory({...args,body:req});assert(rr.data.entries.some(x=>x.at===boundary));assert(!rr.data.entries.some(x=>x.at===older));
  const allRows=await readAuditHistory({...args,body:{...req,period:'all'}});assert(allRows.data.entries.some(x=>x.at===older));
  const jr=db.prepare('INSERT INTO app_notification_runs VALUES(?,?,?)');jr.run(boundary,'done','[]');jr.run(older,'done','[]');
  const sysRows=run({...req,scope:'system',memberId:null,group:'notification'});assert(sysRows.some(x=>x.timestamp_raw===boundary));assert(!sysRows.some(x=>x.timestamp_raw===older));
  db.prepare('DELETE FROM app_smash_operations WHERE member_id=? AND at_raw IN (?,?)').run('MEM-2',boundary,older);db.prepare('DELETE FROM app_notification_runs WHERE started_at IN (?,?)').run(boundary,older);
 }
 await assert.rejects(()=>readAuditHistory({...args,body:{...args.body,period:'2'}}),{code:'invalid_input'});
 // Latest operation uses only actor receipts, including inactive/withdrawn
 // identities; automatic initialization/grants/notifications do not count.
 const earlier='2026-12-03T01:00:00.000Z',later='2026-12-03T02:00:00.000Z',automatic='2026-12-03T03:00:00.000Z';
 db.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('MEM-3','架空三郎','カクウサブロウ',1,0,'secret-third');
 db.prepare('INSERT INTO withdrawal_history VALUES(?,?,?)').run('MEM-4','架空退会者','completed');
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','draw',earlier,'{}');
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-1','profile',automatic,'{"autoInitialized":true}');
 db.prepare('INSERT INTO app_smash_operations VALUES(?,?,?,?)').run('MEM-3','profile',automatic,'{"automaticFirstCard":true}');
 db.prepare('INSERT INTO app_smash_ticket_journal VALUES(?,?,?,?,?)').run('MEM-3',automatic,'practice',3,'PR-1');
 db.prepare('INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?)').run('MEM-2','managedSr',later,'{}','{"detail":{"memberId":"MEM-3"}}');
 db.prepare('INSERT INTO app_entry_rank_operations VALUES(?,?,?)').run('MEM-1',later,'MEM-3');
 db.prepare('INSERT INTO app_tournament_operations VALUES(?,?,?)').run('MEM-4',earlier,'{}');
 const memArgs={...args,body:{}};
 const latest=(await readAuditMembers(memArgs)).data.members;
 const get=id=>latest.find(x=>x.memberId===id);
 assert.equal(get('MEM-1').lastAt,later);assert.equal(get('MEM-2').lastAt,later);assert.equal(get('MEM-3').lastAt,null);assert.equal(get('MEM-4').lastAt,earlier);assert.equal(get('MEM-4').role,'withdrawn');
 assert(!JSON.stringify(latest).includes('secret-'));
 // Access storage is a separate, gated candidate, using server time and real SQLite.
 const {lastAccessSql,combineLastAccess,accessStatement,lastAccessEnabled}=await import('../d1-staging/app-native/member-last-access.mjs');
 db.exec(fs.readFileSync('d1-staging/app-native/member-last-access-candidate.sql','utf8'));
 const base=Math.floor(Date.parse('2026-12-03T04:00:00Z')/1000),access= db.prepare(lastAccessSql);
 assert.equal(Number(access.run(base,sub,'MEM-1','MEM-1').changes),1);
 assert.equal(Number(access.run(base+299,sub,'MEM-1','MEM-1').changes),0);
 assert.equal(Number(access.run(base+300,sub,'MEM-1','MEM-1').changes),1);
 assert.equal(Number(access.run(base+100,sub,'MEM-1','MEM-1').changes),0);
 assert.equal(Number(access.run(base+600,sub,'MEM-2','MEM-2').changes),0);
 assert.equal(Number(access.run(base+600,'U'+'f'.repeat(32),null,null).changes),0);
 db.prepare('UPDATE members SET active=0 WHERE member_id=?').run('MEM-1');
 assert.equal(Number(access.run(base+600,sub,null,null).changes),0);
 db.prepare('UPDATE members SET active=1 WHERE member_id=?').run('MEM-1');
 assert.equal(Number(access.run(base+600,sub,null,null).changes),1);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_member_last_access').get().n,1);
 assert.equal(lastAccessEnabled({APP_NATIVE_LAST_ACCESS_ENABLED:'true'}),false);
 assert.equal(accessStatement(adapter,sub,'MEM-2',new Date('invalid')),null);
 const observed=(await readAuditMembers({...memArgs,lastAccessEnabled:true})).data.members;
 const seen=id=>observed.find(x=>x.memberId===id);
 assert.equal(seen('MEM-1').lastAt,later);assert.equal(seen('MEM-1').lastAccessAt,new Date((base+600)*1000).toISOString());assert.equal(seen('MEM-1').lastAccessSource,'access');
 assert.equal(seen('MEM-2').lastAccessAt,later);assert.equal(seen('MEM-2').lastAccessSource,'operation');assert.equal(seen('MEM-3').lastAccessAt,null);assert.equal(seen('MEM-4').lastAccessAt,earlier);
 assert.equal(combineLastAccess(later,base-10000).lastAccessAt,later);
 assert.throws(()=>combineLastAccess(null,-1));assert(!JSON.stringify(observed).includes(sub));
 const planLast=buildAuditLastOperationQueries(true);assert.equal(planLast.length,10);assert.equal(buildAuditLastOperationQueries(false).length,4);assert.equal(buildAuditLastOperationQueries('legacy').length,10);
 for(const w of auditLastOperationWitnessSql(true)){const x=db.prepare(w.sql).get();assert.equal(x.unique_n,x.n);assert.equal(x.invalid_n,0);assert(!w.sql.includes(' UNION ALL '));}
 await assert.rejects(()=>readAuditMembers({...memArgs,db:partial}),{code:'unavailable',detail:'AUDIT_HISTORY_READ'});await assert.rejects(()=>readAuditMembers({...memArgs,db:revoked}),{code:'unavailable',detail:'AUDIT_HISTORY_READ'});await assert.rejects(()=>readAuditMembers({...memArgs,verifiedLineSubject:'U'+'c'.repeat(32)}),{code:'forbidden'});
 assert.throws(()=>mergeAuditLastOperations([{source:'core'}],[[{member_id:'MEM-1',last_at:'bad'}]]),{detail:'AUDIT_ROW_SHAPE'});
 db.exec('DROP TABLE app_entry_schedule_notice_delivery');assert.equal((await readAuditMembers(memArgs)).data.members.find(x=>x.memberId==='MEM-1').lastAt,later);
 db.exec('CREATE TABLE app_entry_schedule_notice_delivery(at_raw TEXT,status TEXT,recipient_count INTEGER)');


 db.prepare('DELETE FROM app_entry_rank_operations').run();db.prepare('DELETE FROM app_smash_admin_operations').run();db.prepare('DELETE FROM app_tournament_operations').run();db.prepare('DELETE FROM app_smash_operations WHERE at_raw IN (?,?)').run(earlier,automatic);db.prepare('DELETE FROM app_smash_ticket_journal WHERE at_raw=?').run(automatic);db.prepare("DELETE FROM members WHERE member_id='MEM-3'").run();db.prepare('DELETE FROM withdrawal_history').run();
 console.log('audit latest operation (all actor sources), 1/7/30-day boundaries, authorized batch and witnesses PASS');
 console.log('audit authenticated fictional handler, legacy catalog, safe diagnostic and aggregate witness PASS');
 // All source projections and claims: fabricated data only; raw IDs/hash/file contents never returned.
 const project=(source,operation,result_json,actor_member_id='MEM-1',extra={})=>projectAuditV2({source,operation,result_json:JSON.stringify(result_json),actor_member_id,actor_name:'架空太郎',timestamp_raw:at,...extra});
 const projections=[
 ['core','receipt.optional.stage',{fileId:'secret-optional-file',ticket:'secret-ticket'},'任意領収書の保存準備'],
 ['core','receipt.optional.ready',{fileId:'secret-optional-file',ticket:'secret-ticket'},'任意領収書の保存準備完了（未添付）'],
 ['smashAdmin','managedUrAll',{},'URカード一括設定'],
 ['smashAdmin','managedFixed',{},'固定カード編集'],
 ['smashAdmin','cancel',{cancelKind:'managedUr'},'URカード設定（取消）'],
 ['smash','draw',{stopped:true,reason:'pool_empty'},'ガチャ停止（抽選なし）'],
 ['smashInit','profile.init',{},'マイカード自動作成'],
 ['tournament','tournament',{deleted:true},'大会当番実績削除'],
 ['entryApplication','entry.application',{status:'pending',action:'submit'},'大会エントリー'],
 ['entryProfile','entry.profile',{},'大会利用者情報変更'],
 ['entryTournament','entry.tournament',{version:1},'大会情報登録'],
 ['entryTournament','entry.duty.plan',{kind:'duty',phase:'planned',dutyRevision:1},'大会当番予定登録'],
 ['entryTournament','entry.duty.plan',{kind:'duty',phase:'planned',dutyRevision:2},'大会当番予定修正'],
 ['entryRank','entry.rank',{},'大会ランク設定'],
 ['entryNotice','entry.notice',{enabled:1},'大会通知設定'],
 ['entryDocument','entry.document',{mode:'guidance-original'},'大会書類管理'],
 ['ticket','practice',{delta:3,source:'PR-1'},'練習参加チケット'],
 ['noticeRun','notification.run',{state:'done',entries:[{kind:'follow',status:'unknown'}]},'定時LINE通知'],
 ['entryDelivery','entry.delivery',{status:'failed',count:2},'大会申請・審査通知'],
 ['entryScheduleDelivery','entry.schedule.delivery',{status:'accepted',count:3},'大会日程変更通知']
 ];for(const [source,op,body,label] of projections){const p=project(source,op,{...body,secret:'secret-projection'});assert.equal(p.label,label);assert(!JSON.stringify(p).includes('secret-projection'));assert(!JSON.stringify(p).includes('secret-optional-file'));assert(!JSON.stringify(p).includes('secret-ticket'));}
 // #1121: actual query projects plan once, confirmed actual once via legacy ledger.
 const entryDutyAudit=db.prepare('INSERT INTO app_entry_tournament_operations VALUES(?,?,?)');
 entryDutyAudit.run('MEM-1',at,JSON.stringify({kind:'duty',phase:'planned',dutyRevision:1,secret:'secret-duty'}));
 entryDutyAudit.run('MEM-1',at,JSON.stringify({kind:'duty',phase:'confirmed',dutyRevision:2,secret:'secret-duty'}));
 db.prepare('INSERT INTO app_tournament_operations VALUES(?,?,?)').run('MEM-1',at,JSON.stringify({version:1}));
 const dutyAudit=run({...request,group:'tournament'}).map(projectAuditV2);
 assert.equal(dutyAudit.filter(x=>x.label==='大会当番予定登録').length,1);
 assert.equal(dutyAudit.filter(x=>x.label==='大会当番実績登録').length,1);
 assert.equal(dutyAudit.length,2);assert(!JSON.stringify(dutyAudit).includes('secret-duty'));
 db.prepare('DELETE FROM app_entry_tournament_operations').run();db.prepare('DELETE FROM app_tournament_operations').run();
 assert(project('entryDocument','entry.document',{mode:'registration-layout'}).details.includes('操作：大会レイアウト設定'));
 assert(project('entryApplication','entry.application',{status:'pending',action:'submit'}).details.includes('操作：申請'));
 assert(project('smash','draw',{stopped:true,reason:'pool_empty'}).details.includes('理由：排出対象なし'));
 const grant=project('ticket','practice',{delta:3,source:'PR-1'},null);assert(grant.groupKey&&grant.counts==='付与');assert.notEqual(grant.groupKey,project('ticket','practice',{delta:3,source:'PR-2'},null).groupKey);
 const claim=db.prepare('INSERT INTO operation_audit(operation,actor_member_id,timestamp_raw,target_id,result_json,operation_id) VALUES(?,?,?,?,?,?)');
 claim.run('receipt.claim','MEM-1',at,'ROW-1',JSON.stringify({terminalId:'RA-TEST-1',requestHash:'secret-claim'}),'CLAIM-1');
 claim.run('receipt.claim','MEM-1',at,'ROW-2',JSON.stringify({terminalId:'RA-TEST-2'}),'CLAIM-2');
 claim.run('receipt.attach','MEM-1',at,'ROW-2',JSON.stringify({claimId:'CLAIM-2',response:{receiptAttached:true},fileId:'secret-file'}),'RA-TEST-2');
 claim.run('receipt.claim','MEM-1',at,'ROW-3',JSON.stringify({terminalId:'RA-TEST-3'}),'CLAIM-3');
 claim.run('receipt.attach','MEM-2',at,'ROW-3',JSON.stringify({claimId:'CLAIM-3',response:{receiptAttached:true}}),'RA-TEST-3');
 claim.run('receipt.claim','MEM-1',at,'ROW-4',JSON.stringify({protocol:2,terminalId:'RA-TEST-4',requestHash:'fictional-hash',marker:'fictional-marker'}),'CLAIM-4');
 claim.run('receipt.abort','MEM-1',at,'ROW-4',JSON.stringify({protocol:2,status:'not_saved',claimId:'CLAIM-4',requestHash:'fictional-hash',marker:'fictional-marker',proofMac:'secret-proof'}),'RA-TEST-4');
 for(const [i,originalActor] of [[5,'MEM-1'],[6,'MEM-2']]){
  const c={terminalId:'RA-TEST-'+i,requestHash:'legacy-hash',marker:'legacy-marker',version:1,oldFileId:null};
  claim.run('receipt.claim','MEM-1',at,'ROW-'+i,JSON.stringify(c),'CLAIM-'+i);
  claim.run('receipt.close','MEM-2',at,'ROW-'+i,JSON.stringify({protocol:1,status:'closed_unknown',claimId:'CLAIM-'+i,originalActor,requestHash:c.requestHash,marker:c.marker,version:c.version,oldFileId:null,reason:'ADMIN_CLOSE_NO_FILE_OBSERVED',proofMac:'a'.repeat(64),resultHash:'b'.repeat(64)}),c.terminalId);
 }
 const claimRows=run({...request,group:'finance',before:null});const claimStates=claimRows.filter(x=>x.operation==='receipt.claim').map(projectAuditV2).flatMap(x=>x.details);
 assert.ok(JSON.stringify(claimStates).includes('未保存終了記録あり'));assert.ok(claimRows.some(x=>x.operation==='receipt.abort'));assert.ok(!JSON.stringify(claimRows.map(projectAuditV2)).includes('secret-proof'));
 const closureState=i=>projectAuditV2(claimRows.find(x=>x.operation==='receipt.claim'&&x.target_id==='ROW-'+i)).details;
 assert.ok(closureState(5).includes('状態：保存結果不明のまま復旧終了記録あり'));
 assert.ok(closureState(6).includes('状態：完了記録の照合が必要'));
 const closeRows=run({...request,scope:'all',memberId:null,group:'finance',before:null}).filter(x=>x.operation==='receipt.close');
 assert.equal(closeRows.length,2);
 const closeDisplay=closeRows.map(projectAuditV2);assert.ok(closeDisplay.every(x=>x.actor==='架空次郎'&&x.label==='領収書復旧処理終了'));
 assert.ok(!JSON.stringify(closeDisplay).includes('a'.repeat(64)));
 // Claims use later rowids at the same time, so all 3 are on the first page.
 assert(claimStates.includes('状態：完了記録なし・結果未確定'));assert(claimStates.includes('状態：完了記録あり'));assert(claimStates.includes('状態：完了記録の照合が必要'));assert(!JSON.stringify(claimRows.map(projectAuditV2)).includes('secret-'));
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
 // #1121: group only the exact contiguous version pair, same actor/practice/day.
 const mk=(when,action,s,t,actor='MEM-1',id='PR-1')=>project('core','match.change',{response:{practiceId:id,action,sessionVersion:s,settingsVersion:t,revisionId:'secret-revision'}},actor,{target_id:id,timestamp_raw:when});
 const create=mk('2026-12-03T00:00:00.000Z','create',1,1),start=mk('2026-12-03T00:01:00.000Z','start',2,1),next=mk('2026-12-03T00:30:00.000Z','advance',3,1),settings=mk('2026-12-03T00:40:00.000Z','singles',3,2),look=mk('2026-12-03T00:41:00.000Z','lookahead',4,3);
 assert.equal(next.label,'対戦表操作');assert(next.details.includes('操作：次の試合'));assert.deepEqual(next.match,{action:'advance',s:3,t:1});assert(!JSON.stringify(next).includes('secret-revision'));
 assert.equal(group([look,settings,next,start,create]).length,1);
 assert.equal(group([look,next,start,create]).length,2); // hidden intervening setting
 assert.equal(group([next,{...start,groupKey:'MEM-2|match.session|PR-1'},create]).length,3);
 assert.equal(group([next,{...start,groupKey:'MEM-1|match.session|PR-2'}]).length,2);
 const removed=mk('2026-12-03T01:00:00.000Z','delete',0,0),restored=mk('2026-12-03T01:01:00.000Z','restore',5,4),undone=mk('2026-12-03T01:02:00.000Z','undo',6,5);
 assert.equal(removed.label,'対戦表削除');assert.equal(restored.label,'対戦表復旧');assert.equal(undone.label,'対戦表取り消し');assert([removed,restored,undone].every(x=>!x.match&&!x.groupKey));
 assert.equal(group([undone,restored,removed,look,settings,next,start,create]).length,4);
 const again=mk('2026-12-03T02:00:00.000Z','create',5,4);
 assert.equal(group([again,look]).length,2);assert.equal(group([mk('2026-12-03T15:00:00.000Z','advance',3,1),start]).length,2);
 assert.equal(mk(at,'advance',null,1).groupKey,null);assert.equal(mk(at,'roster',4,3).groupKey,null);
 assert.equal(project('core','match.change',{cancelled:true,response:{practiceId:'PR-1',action:'advance',sessionVersion:3,settingsVersion:1}},'MEM-1',{target_id:'PR-1'}).groupKey,null);
 // #896: candidate list/receipt lookup are reads; add writes attendance.proxy
 // atomically with the actual developer actor and practice|participant target.
 insert.run('attendance.proxy','MEM-1',at,'PR-1|MEM-2',JSON.stringify({requestHash:'secret-hash',response:{practiceId:'PR-1',participantId:'MEM-2',actorMemberId:'MEM-1',attendanceStatus:'attend',attending:true,version:0,category:'member'}}));
 const proxy=run({...request,group:'attendance',before:null}).filter(x=>x.operation==='attendance.proxy').map(projectAuditV2);
 assert.equal(proxy.length,1);assert.equal(proxy[0].actor,'架空太郎');assert.equal(proxy[0].label,'参加者追加（代理回答）');assert(!JSON.stringify(proxy).includes('secret-hash'));
 assert.equal(run({...request,memberId:'MEM-2',group:'attendance',before:null}).filter(x=>x.operation==='attendance.proxy').length,0);
 // #1267: actual filtered audit query includes the new route, with actor and
 // target resolved through relational columns, never exposing private receipt data.
 db.prepare('INSERT INTO visitor_requests VALUES(?,?)').run('VR-DIRECT-1267','架空ビジター');
 insert.run('visitor.admin-add','MEM-1',at,'VR-DIRECT-1267',JSON.stringify({requestHash:'secret-direct-hash',response:{practiceId:'PR-1',participantId:'PERSON-1267',status:'approved',operationId:'secret-direct-op'}}));
 const direct=run({...request,group:'visitor',before:null}).filter(x=>x.operation==='visitor.admin-add').map(projectAuditV2);
 assert.equal(direct.length,1);assert.equal(direct[0].actor,'架空太郎');assert.equal(direct[0].label,'管理者ビジター追加');assert(direct[0].details.includes('対象：架空ビジター'));assert(!JSON.stringify(direct).includes('secret-direct'));
 assert.equal(run({...request,memberId:'MEM-2',group:'visitor',before:null}).filter(x=>x.operation==='visitor.admin-add').length,0);
 const bulkGrant=db.prepare('INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?)');
 bulkGrant.run('MEM-1','grantAll',at,'{}',JSON.stringify({detail:{count:2,amount:3,total:6,token:'secret-grant'}}));
 const bulk=run({...request,group:'smash',before:null}).filter(x=>x.operation==='grantAll').map(projectAuditV2);
 assert.equal(bulk.length,1);assert.equal(bulk[0].label,'チケット全員一括付与');assert(bulk[0].details.includes('付与：2人 × 3枚（合計 6枚）'));assert(!JSON.stringify(bulk).includes('secret-grant'));
 console.log('unified audit candidate regression PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});

// Fixed review baseline for all native route literals / explicit writer sets.
// A new or altered API must be classified in the audit specification before this
// test is updated. This is a static tripwire, not a proof of runtime coverage.
{
 const fs=require('node:fs'),assert=require('node:assert/strict');
 const auth=fs.readFileSync('d1-staging/app-native/auth-bff.mjs','utf8'),entry=fs.readFileSync('d1-staging/app-native/tournament-entry-routes.mjs','utf8');
 const routeLiterals=s=>[...new Set([...s.matchAll(/\bP\+'([^']+)'/g)].map(m=>m[1]))].sort();
 const writes=s=>s.split('\n').filter(l=>/^const \w*Writes=new Set\(/.test(l)||/^const writes=new Set\(/.test(l)).map(l=>l.trim()).sort();
 const expected={
  "routes": [
    "adjustment",
    "attendance/lookup",
    "attendance/mine",
    "attendance/schedule",
    "attendance/submit",
    "auth/callback",
    "auth/liff/challenge",
    "auth/liff/exchange",
    "auth/logout",
    "auth/session",
    "auth/start",
    "cash/get",
    "cash/save",
    "category",
    "collection/lookup",
    "developer/audit-history",
    "developer/audit-members",
    "developer/enroll",
    "developer/group-config",
    "developer/group-config-save",
    "developer/line-quota",
    "developer/manual-member-lookup",
    "developer/manual-member-register",
    "developer/passphrase-change",
    "developer/passphrase-status",
    "developer/pin-change",
    "developer/role-switch",
    "developer/system-status",
    "expense",
    "finance/recovery-close",
    "finance/recovery-inspect",
    "internal/provision-test",
    "ledger",
    "ledger/change",
    "ledger/lookup",
    "match/archive-list",
    "match/change",
    "match/create",
    "match/delete",
    "match/get",
    "match/guest",
    "match/operation",
    "match/practices",
    "match/restore",
    "match/restore-preview",
    "match/share",
    "match/share/revoke",
    "member/apply",
    "member/manage/",
    "member/manage/decide",
    "member/manage/list",
    "member/manage/lookup",
    "member/manage/role",
    "member/manage/withdraw",
    "member/status",
    "miniapp-menu/", // Identity/session, navigation and read-only summaries; no business operation.
    "my-smash/",
    "my-smash/activity",
    "my-smash/admin/change",
    "my-smash/admin/read",
    "my-smash/image/read",
    "my-smash/managed/",
    "my-smash/managed/save",
    "my-smash/mark",
    "my-smash/matches",
    "my-smash/profile",
    "my-smash/titles",
    "notification/follow-plan",
    "notification/history",
    "notification/settings",
    "overview",
    "parking/change", // Writes an atomic parking.* audit receipt.
    "parking/list", // Authorized read only.
    "parking/lookup", // Existing receipt readback only.
    "participant/add",
    "participant/add-candidates",
    "participant/add-lookup",
    "participant/change",
    "participant/list",
    "participant/lookup",
    "participant/view",
    "participant/view-fast",
    "payment",
    "receipt/get",
    "receipt/lookup",
    "receipt/manage-list",
    "receipt/manage-preview",
    "receipt/manage-reconcile",
    "receipt/manage-trash",
    "receipt/optional-attach",
    "receipt/optional-stage",
    "receipt/preflight",
    "receipt/review-close",
    "receipt/review-inspect",
    "receipt/review-list",
    "receipt/upload",
    "schedule/add",
    "schedule/archive-list",
    "schedule/confirm",
    "schedule/delete",
    "schedule/delete-preview",
    "schedule/edit",
    "schedule/inquiry",
    "schedule/list",
    "schedule/lookup-add",
    "schedule/lookup-confirm",
    "schedule/lookup-delete",
    "schedule/lookup-edit",
    "schedule/lookup-participation-lock",
    "schedule/participation-lock",
    "setup/admin",
    "setup/lookup",
    "setup/opening",
    "setup/status",
    "tournament/change",
    "tournament/list",
    "tournament/lookup",
    "visitor/admin-add", // Admin direct registration commits visitor.admin-add audit atomically.
    "visitor/admin-list",
    "visitor/decide",
    "visitor/lookup",
    "visitor/mine",
    "visitor/modify",
    "visitor/practices",
    "visitor/request"
  ],
  "writeSets": [
    "const collectionWrites=new Set(['payment','category','adjustment','expense','cash/save'].map(x=>P+x));",
    "const matchWrites=new Set(['match/create','match/change','match/delete','match/restore','match/share','match/share/revoke'].map(x=>P+x));",
    "const memberWrites=new Set([P+'member/apply',...['decide','edit','role','withdraw'].map(a=>P+'member/manage/'+a)]);",
    "const mySmashWrites=new Set(['profile','draw','exchange','cancel','settle','admin/change','admin/lookup','managed/save','managed/lookup','mark'].map(p=>P+'my-smash/'+p));",
    "const participationWrites=new Set(['parking/change','attendance/submit','participant/change','visitor/request','visitor/admin-add','visitor/decide','visitor/modify'].map(x=>P+x));",
    "const receiptManagementWrites=new Set([P+'receipt/manage-trash',P+'receipt/manage-reconcile']);"
  ],
  "entryWriteSets": [
    "const writes=new Set(['upload-begin','upload-chunk','upload-verify','upload-seal','upload-cancel','document-save','profile','rank','notice','tournament','application','duty']);"
  ]
};
 assert.deepEqual(routeLiterals(auth),expected.routes,'Native route changed: verify audit projection or documented exclusion');
 assert.deepEqual(writes(auth),expected.writeSets,'Native writer set changed: review audit coverage');
 assert.deepEqual(writes(entry),expected.entryWriteSets,'Entry writer set changed: review audit coverage');
 // The five upload writes are explicitly transient staging, not separate
 // canonical business operations. They retain actor/manifest receipts and
 // are committed or canceled before terminal transient data cleanup; the
 // final tournament/document-save routes retain existing audit projection.
 // Raw chunks and hash-state tail bytes must never enter developer audit.
 const transferSource=fs.readFileSync('d1-staging/app-native/tournament-entry-upload.mjs','utf8');
 assert.match(transferSource,/INSERT INTO app_entry_upload_sets/);
 assert.match(transferSource,/app_entry_tournament_operations/);
 assert.match(transferSource,/app_entry_document_operations/);
 const auditSource=fs.readFileSync('d1-staging/app-native/developer-audit.mjs','utf8');
 assert.doesNotMatch(auditSource,/app_entry_upload_(?:chunks|proofs)/);

 console.log('audit route inventory guard PASS: '+expected.routes.length+' route literals / '+expected.writeSets.length+' native writer sets / '+expected.entryWriteSets.length+' entry writer set');
}

