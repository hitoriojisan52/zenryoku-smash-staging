'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {saveMySmashProfile,drawMySmash,exchangeMySmash,lookupMySmashOperation,cancelMySmashOperation}=await import('../d1-staging/app-native/my-smash-store.mjs');
 const {readMySmashWallet}=await import('../d1-staging/app-native/my-smash-wallet.mjs');
 const {readMySmashImage}=await import('../d1-staging/app-native/my-smash-image-read.mjs');
 const {sample}=require('./check-my-smash-image.cjs');
 const sql=new DatabaseSync(':memory:');
 try{
 sql.exec('PRAGMA foreign_keys=ON');
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
 for(const [id,s] of [['M-A',sub],['M-B',other]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,id,s);
 let failWrite=false,lostReply=false,failImage=false,raceDraw=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){
  if(raceDraw&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_inventory'))){raceDraw=false;sql.exec("UPDATE ledger_rows SET label='uncertified change' WHERE row_id='OPEN'");}
  sql.exec('BEGIN');let out;
  try{out=ss.map(({s,v})=>{if(failWrite&&s.startsWith('INSERT INTO app_smash_inventory')||failImage&&s.startsWith('INSERT INTO app_smash_profile_images'))throw Error('fixture rollback');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}
  if(lostReply&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_operations'))){lostReply=false;throw Error('lost response');}
  return out;
 }};
 const sess={source:'liff',sub,memberBinding:'M-A'},otherSess={source:'liff',sub:other,memberBinding:'M-B'};
 const ctx=(body,session=sess)=>({db,session,body,auditHmacKey:'a'.repeat(64),now:new Date('2026-11-26T10:00:00Z')});
 const count=()=>sql.prepare("SELECT COALESCE(SUM(delta),0) AS n FROM app_smash_ticket_journal WHERE member_id='M-A'").get().n;
 sql.exec("UPDATE members SET name_kana='カクウホンニン' WHERE member_id='M-A'");
 const profile={operationId:randomUUID(),expectedVersion:0,consent:'accepted',ownerEnabled:true,displayName:'架空本人',sampleId:'S01',effect:'glow',creatorVisible:true};
 sql.exec("UPDATE app_smash_publication SET scope='all'; UPDATE app_smash_ticket_program SET state='active'");
 await assert.rejects(saveMySmashProfile(ctx(profile)),/forbidden/);assert.equal(count(),0);
 sql.exec("UPDATE app_smash_program_epoch SET activated_at='2026-11-26T00:00:00.000Z'");
 assert.equal((await saveMySmashProfile(ctx(profile))).awarded,5);assert.equal(count(),5);
 assert.equal((await saveMySmashProfile(ctx(profile))).awarded,5);assert.equal(count(),5);
 await assert.rejects(saveMySmashProfile(ctx({...profile,displayName:'変更'})),/conflict/);
 await saveMySmashProfile(ctx({...profile,operationId:randomUUID(),expectedVersion:1,ownerEnabled:false}));
 await assert.rejects(drawMySmash(ctx({operationId:randomUUID()})),/forbidden/);
 assert.equal((await saveMySmashProfile(ctx({...profile,operationId:randomUUID(),expectedVersion:2}))).awarded,0);
 assert.equal(count(),5);
 const card=sql.prepare('INSERT INTO app_smash_cards VALUES(?,?,?,1)');
 for(const [r,n] of [['N',24],['R',12]])for(let i=0;i<n;i++)card.run(r+'-'+i,r,null);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM app_smash_cards WHERE owner_member_id='M-A'").get().n,2);card.run('LR-1','LR',null);
 for(const row of sql.prepare("SELECT card_id FROM app_smash_cards WHERE rarity IN ('N','R','LR')").all())sql.prepare('INSERT INTO app_smash_card_content VALUES(?,?,?)').run(row.card_id,'架空'+row.card_id,'art-'+row.card_id);
 sql.exec("UPDATE app_smash_draw_control SET state='running',reason='none'");
 let wallet=await readMySmashWallet(ctx({offset:0}));assert.match(wallet.viewerKey,/^[a-f0-9]{64}$/);assert.equal(wallet.balance,5);assert.equal(wallet.profile.name,'架空本人');assert.equal(wallet.profile.effect,'glow');assert.equal(wallet.profile.creatorKana,'カクウホンニン');assert.equal(wallet.profile.creatorVisible,true);assert.equal(wallet.cards.length,36);assert.equal(wallet.catalogOwned,0);assert.equal(wallet.history[0].kind,'first_card');
 const cancelled={operationId:randomUUID()};
 assert.equal((await cancelMySmashOperation(ctx({...cancelled,kind:'draw'}))).result.cancelled,true);await assert.rejects(drawMySmash(ctx(cancelled)),/conflict/);assert.equal(count(),5);
 const {ledgerIntegrityCandidateSql,prepareInitialLedgerCertification}=await import('../d1-staging/app-native/ledger-integrity.mjs');
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 sql.exec(ledgerIntegrityCandidateSql);db.ledgerIntegrityV1=true;
 await db.batch((await prepareInitialLedgerCertification(db)).statements);
 const draw={operationId:randomUUID()};
 failWrite=true;await assert.rejects(drawMySmash(ctx(draw)),/result_unknown/);failWrite=false;
 assert.equal(count(),5);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_smash_inventory').get().n,0);
 lostReply=true;const won=await drawMySmash(ctx(draw));assert.equal(count(),4);
 assert.deepEqual(await drawMySmash(ctx(draw)),won);assert.equal(count(),4);
 assert.equal((await lookupMySmashOperation(ctx(draw))).found,true);
 assert.deepEqual((await cancelMySmashOperation(ctx({...draw,kind:'draw'}))).result,won);assert.equal(count(),4);
 assert.equal((await lookupMySmashOperation(ctx(draw,otherSess))).found,false);
 const invalidated={operationId:randomUUID()};
 raceDraw=true;await assert.rejects(drawMySmash(ctx(invalidated)),/result_unknown/);
 assert.equal((await lookupMySmashOperation(ctx(invalidated))).found,false);assert.equal(count(),4);
 await assert.rejects(drawMySmash(ctx({operationId:randomUUID()})),/conflict/);assert.equal(count(),4);
 // Prior successful receipts remain queryable after an integrity failure.
 assert.deepEqual(await drawMySmash(ctx(draw)),won);
 // Resume the existing default-off legacy fixture only, not a deployed rollback.
 db.ledgerIntegrityV1=false;
 const sr=sql.prepare("SELECT card_id FROM app_smash_cards WHERE owner_member_id='M-A' AND rarity='SR'").get().card_id;
 sql.prepare("INSERT INTO app_smash_inventory VALUES('M-B',?,1)").run(sr);
 const peer=await readMySmashWallet(ctx({offset:0},otherSess));assert.notEqual(peer.viewerKey,wallet.viewerKey);assert.equal(peer.cards.find(x=>x.cardId===sr).name,'架空本人');assert.equal(peer.cards.find(x=>x.cardId===sr).effect,'glow');assert.equal(peer.cards.find(x=>x.cardId===sr).creatorKana,'カクウホンニン');assert.doesNotMatch(JSON.stringify(peer),/M-A|line_user_id/);
 await saveMySmashProfile(ctx({...profile,operationId:randomUUID(),expectedVersion:3,consent:'withdrawn',ownerEnabled:false,creatorVisible:false}));
 const memorial=(await readMySmashWallet(ctx({offset:0},otherSess))).cards.find(x=>x.cardId===sr);assert.equal(memorial.name,'記念カード');assert.equal(memorial.artKey,null);
 assert.equal(sql.prepare("SELECT state FROM app_smash_draw_control").get().state,'paused');
 await saveMySmashProfile(ctx({...profile,operationId:randomUUID(),expectedVersion:4}));assert.equal(count(),4);
 assert.equal(sql.prepare("SELECT state FROM app_smash_draw_control").get().state,'paused');
 // Explicit fixture-only restart after eligibility restoration. The real
 // restart must pass the developer admin operation and pool gate.
 sql.exec("UPDATE app_smash_draw_control SET state='running',reason='none'");
 sql.prepare("INSERT INTO app_smash_inventory VALUES('M-A','N-0',7) ON CONFLICT(member_id,card_id) DO UPDATE SET quantity=7").run();
 const exchange={operationId:randomUUID(),cards:[{cardId:'N-0',quantity:3}]};
 const exchangeResult=await exchangeMySmash(ctx(exchange));assert.equal(exchangeResult.balance,5);assert.deepEqual(exchangeResult.exchangedCards,exchange.cards);assert.equal(count(),5);
 const quantity=()=>sql.prepare("SELECT quantity FROM app_smash_inventory WHERE member_id='M-A' AND card_id='N-0'").get().quantity;assert.equal(quantity(),4);
 assert.equal((await exchangeMySmash(ctx(exchange))).balance,5);assert.equal(count(),5);assert.equal(quantity(),4);
 const second={...exchange,operationId:randomUUID()};assert.equal((await exchangeMySmash(ctx(second))).balance,6);assert.equal(quantity(),1);assert.equal(count(),6);assert.equal((await exchangeMySmash(ctx(second))).balance,6);assert.equal(quantity(),1);
 await assert.rejects(exchangeMySmash(ctx({...exchange,operationId:randomUUID()})),/invalid_input/);
 sql.exec("UPDATE app_smash_cards SET enabled=0 WHERE rarity='UR'");
 const stopped=await drawMySmash(ctx({operationId:randomUUID()}));assert.equal(stopped.reason,'pool_empty');assert.equal(count(),6);
 sql.exec("UPDATE app_smash_cards SET enabled=1 WHERE rarity='UR'");
 await assert.rejects(drawMySmash(ctx({operationId:randomUUID()})),/gacha_stopped/);
 assert.throws(()=>sql.exec("DELETE FROM app_smash_ticket_journal"),/IMMUTABLE/);
 // Image schema is separate; existing feature-off wallet/profile were exercised before application.
 sql.exec(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/my-smash-image-candidate.sql'),'utf8'));
 const ic=(body,session=sess)=>({...ctx(body,session),mySmashImageEnabled:true});
 const upload={...profile,operationId:randomUUID(),expectedVersion:5,imageAction:'upload',jpegBase64:sample};
 await assert.rejects(saveMySmashProfile(ctx(upload)),/invalid_input/);
 failImage=true;await assert.rejects(saveMySmashProfile(ic(upload)),/result_unknown/);failImage=false;
 assert.equal(sql.prepare("SELECT version FROM app_smash_profiles WHERE member_id='M-A'").get().version,5);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_smash_profile_images").get().n,0);
 lostReply=true;const saved=await saveMySmashProfile(ic(upload));assert.equal(saved.version,6);assert.equal(saved.awarded,0);assert.deepEqual(await saveMySmashProfile(ic(upload)),saved);assert.equal(count(),6);
 const own=await readMySmashImage(ic({own:true}));assert.equal(own.image.width,3);assert.equal(own.image.height,2);
 assert.deepEqual(await readMySmashImage(ic({cardId:sr},otherSess)),own);
 const unowned=sql.prepare("SELECT c.card_id FROM app_smash_cards c WHERE c.owner_member_id='M-A' AND c.rarity IN ('SR','UR') AND NOT EXISTS(SELECT 1 FROM app_smash_inventory i WHERE i.member_id='M-A' AND i.card_id=c.card_id)").get().card_id;
 assert.equal((await readMySmashImage(ic({cardId:unowned}))).image,null);
 assert.equal((await readMySmashImage(ic({own:true},otherSess))).image,null);
 assert.equal((await readMySmashWallet(ic({offset:0},otherSess))).cards.find(x=>x.cardId===sr).hasImage,true);
 assert.equal((await readMySmashWallet(ic({offset:0}))).profile.hasImage,true);
 await saveMySmashProfile(ic({...profile,operationId:randomUUID(),expectedVersion:6,imageAction:'keep',consent:'withdrawn',ownerEnabled:false,creatorVisible:false}));
 assert.equal((await readMySmashImage(ic({cardId:sr},otherSess))).image,null);assert.equal((await readMySmashImage(ic({own:true}))).image,null);
 assert.equal((await readMySmashWallet(ic({offset:0},otherSess))).cards.find(x=>x.cardId===sr).hasImage,false);assert.equal((await readMySmashWallet(ic({offset:0},otherSess))).cards.find(x=>x.cardId===sr).creatorKana,undefined);
 await saveMySmashProfile(ic({...profile,operationId:randomUUID(),expectedVersion:7,imageAction:'sample'}));
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_smash_profile_images").get().n,0);
 assert.equal((await readMySmashWallet(ic({offset:0},otherSess))).cards.find(x=>x.cardId===sr).hasImage,false);
 assert.equal(count(),6);
 // A legacy profile write after a prior opt-in cannot accidentally expose the member's kana.
 const {effect:oldEffect,creatorVisible:oldVisibility,...legacy}=profile;
 await saveMySmashProfile(ctx({...legacy,operationId:randomUUID(),expectedVersion:8}));const legacyPeer=await readMySmashWallet(ctx({offset:0},otherSess));assert.equal(legacyPeer.cards.find(x=>x.cardId===sr).creatorKana,undefined);assert.equal(legacyPeer.cards.find(x=>x.cardId===sr).effect,'none');assert.equal(count(),6);
 // #1259: test every rarity deterministically, including personal SR/old
 // UR and the independently managed UR. Names never appear in player results.
 const {buildAuditV2Query,projectAuditV2,auditReadWitnessSql}=await import('../d1-staging/app-native/developer-audit.mjs');
 const rawReceipt=op=>JSON.parse(sql.prepare('SELECT response_json FROM app_smash_operations WHERE member_id=? AND operation_id=?').get('M-A',op).response_json);
 assert.equal(rawReceipt(profile.operationId).auditProfileCurrent,true);
 assert.ok(!JSON.stringify(rawReceipt(profile.operationId)).includes(profile.displayName));
 assert.ok(!Object.hasOwn(await saveMySmashProfile(ctx({...legacy,operationId:randomUUID(),expectedVersion:9})),'auditProfileCurrent'));
 const drawExact=async(roll,managed=false)=>{
  const original=crypto.getRandomValues;let n=0;const op=randomUUID(),arg={...ctx({operationId:op}),mySmashManagedEnabled:managed};
  crypto.getRandomValues=a=>{a[0]=n++===0?roll:0;return a;};
  try{const result=await drawMySmash(arg);assert.equal(n,2);assert.ok(!Object.hasOwn(result,'auditCardName'));
   assert.deepEqual(await drawMySmash(arg),result);assert.equal(n,2);
   assert.deepEqual((await lookupMySmashOperation(arg)).result,result);
   assert.deepEqual((await cancelMySmashOperation({...arg,body:{operationId:op,kind:'draw'}})).result,result);
   return {op,result,raw:rawReceipt(op)};
  }finally{crypto.getRandomValues=original;}
 };
 sql.exec("UPDATE app_smash_draw_control SET state='running',reason='none'");
 const samples=[];
 for(const [roll,rarity] of [[0,'N'],[5000,'R'],[8000,'SR'],[9500,'UR'],[9900,'LR']]){
  const x=await drawExact(roll);assert.equal(x.result.rarity,rarity);samples.push(x);
  if(['N','R','LR'].includes(rarity)){
   assert.equal(x.raw.auditCardName,'架空'+x.result.cardId);sql.prepare("UPDATE app_smash_card_content SET display_name=? WHERE card_id=?").run('改名後'+rarity,x.result.cardId);
  }else {assert.ok(!Object.hasOwn(x.raw,'auditCardName'));assert.ok(!JSON.stringify(x.raw).includes('架空本人'));}
 }
 assert.equal(count(),1);
 const personalBeforeManaged=buildAuditV2Query({}, {version:2,scope:'member',memberId:'M-A',period:'all',group:'smash',before:null},new Date('2026-11-26T11:00:00Z'),false,{store:true,managed:false}).queries.find(x=>x.source==='smash');
 const oldUrBefore=sql.prepare(personalBeforeManaged.sql).all(...personalBeforeManaged.args).find(x=>JSON.parse(x.result_json).cardId===samples.find(y=>y.result.rarity==='UR').result.cardId);
 assert.equal(oldUrBefore.audit_card_name,null);assert.equal(oldUrBefore.audit_card_name_current,'架空本人');
 sql.exec(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/my-smash-managed-card-candidate.sql'),'utf8'));
 const ur=samples.find(x=>x.result.rarity==='UR').result.cardId;
 sql.prepare("INSERT INTO app_smash_managed_card_content(card_id,display_name,art_key,effect,version) VALUES(?,?,?,'none',1)").run(ur,'独立管理UR','S01');
 sql.prepare("INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?,?,?,?)").run(randomUUID(),'M-A','a'.repeat(64),'managedUr','2026-11-26T10:00:00.000Z','{}','{}',JSON.stringify({cardId:ur}));
 const independent=await drawExact(9500,true);assert.equal(independent.result.cardId,ur);assert.equal(independent.raw.auditCardName,'独立管理UR');assert.equal(count(),0);
 sql.prepare("UPDATE app_smash_managed_card_content SET display_name=? WHERE card_id=?").run('独立管理UR改名後',ur);
 const {queries}=buildAuditV2Query({}, {version:2,scope:'member',memberId:'M-A',period:'all',group:'smash',before:null},new Date('2026-11-26T11:00:00Z'),false,{store:true,managed:true});
 const qry=queries.find(x=>x.source==='smash');assert.ok(qry.sql.length<5000);
 const rows=()=>sql.prepare(qry.sql).all(...qry.args);
 const rowBy=op=>{const cursor=sql.prepare('SELECT rowid FROM app_smash_operations WHERE member_id=? AND operation_id=?').get('M-A',op).rowid;return rows().find(x=>x.cursor===cursor);};
 const detailBy=op=>projectAuditV2(rowBy(op)).details;
 for(const x of samples.filter(x=>['N','R','LR'].includes(x.result.rarity)))assert.ok(detailBy(x.op).includes('カード名：'+x.raw.auditCardName));
 const personal=samples.find(x=>x.result.rarity==='SR');
 assert.ok(detailBy(personal.op).includes('カード名（現在）：架空本人'));
 assert.ok(detailBy(profile.operationId).includes('カード名（現在）：架空本人'));
 assert.ok(detailBy(independent.op).includes('カード名：独立管理UR'));
 // An old UR now managed independently is a current-name fallback, never
 // a reconstruction of its personal-era name.
 assert.ok(detailBy(samples.find(x=>x.result.rarity==='UR').op).includes('カード名（現在）：独立管理UR改名後'));
 const legacyProfileId=randomUUID();sql.prepare("INSERT INTO app_smash_operations VALUES(?,?,?,?,?,?)").run('M-A',legacyProfileId,'profile','a'.repeat(64),'2026-11-26T10:00:00.000Z',JSON.stringify({version:1}));
 assert.ok(!detailBy(legacyProfileId).some(x=>x.startsWith('カード名')));
 const oldDrawId=randomUUID();sql.prepare("INSERT INTO app_smash_operations VALUES(?,?,?,?,?,?)").run('M-A',oldDrawId,'draw','a'.repeat(64),'2026-11-26T10:00:00.000Z',JSON.stringify({cardId:samples[0].result.cardId,rarity:'N'}));
 assert.ok(detailBy(oldDrawId).includes('カード名（現在）：改名後N'));
 sql.prepare("UPDATE app_smash_profiles SET display_name=? WHERE member_id='M-A'").run('改名後個人');
 assert.ok(detailBy(personal.op).includes('カード名（現在）：改名後個人'));
 assert.ok(!JSON.stringify(rawReceipt(profile.operationId)).includes('改名後個人'));
 sql.exec("UPDATE app_smash_profiles SET consent='withdrawn',owner_enabled=0 WHERE member_id='M-A'");
 for(const op of [personal.op,profile.operationId])assert.ok(!detailBy(op).some(x=>x.startsWith('カード名')));
 assert.ok(detailBy(independent.op).includes('カード名：独立管理UR'));
 sql.exec("UPDATE app_smash_profiles SET consent='accepted' WHERE member_id='M-A'; UPDATE members SET active=0 WHERE member_id='M-A'");
 assert.ok(!detailBy(personal.op).some(x=>x.startsWith('カード名')));
 assert.ok(detailBy(independent.op).includes('カード名：独立管理UR'));
 for(const x of rows()){const projected=projectAuditV2(x);assert.ok(!JSON.stringify(projected).includes('auditCardName')&&!JSON.stringify(projected).includes('cardId'));}
 const witness=auditReadWitnessSql(new Date('2026-11-26T11:00:00Z'),false,{store:true,managed:true}).find(x=>x.source==='smash');
 const result=sql.prepare(witness.sql).get();assert.equal(result.invalid_n,0);assert.equal(result.n,result.unique_n);
 console.log('#1259 card audit names: all rarities, current personal only, independent snapshots, replay, withdrawal and legacy fallbacks PASS');
 console.log('My Smash image candidate: atomic profile+image, rollback/replay, own/owned authorization, consent withdrawal, explicit sample replacement PASS (SQLite only)');
 console.log('My Smash atomic profile/initial credit, draw/replay/lost reply/rollback, exchange and sticky pause PASS (SQLite only)');
 }finally{sql.close();}
};
