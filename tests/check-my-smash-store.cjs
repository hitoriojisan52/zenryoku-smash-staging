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
 let failWrite=false,lostReply=false,failImage=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){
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
 const draw={operationId:randomUUID()};
 failWrite=true;await assert.rejects(drawMySmash(ctx(draw)),/result_unknown/);failWrite=false;
 assert.equal(count(),5);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM app_smash_inventory').get().n,0);
 lostReply=true;const won=await drawMySmash(ctx(draw));assert.equal(count(),4);
 assert.deepEqual(await drawMySmash(ctx(draw)),won);assert.equal(count(),4);
 assert.equal((await lookupMySmashOperation(ctx(draw))).found,true);
 assert.deepEqual((await cancelMySmashOperation(ctx({...draw,kind:'draw'}))).result,won);assert.equal(count(),4);
 assert.equal((await lookupMySmashOperation(ctx(draw,otherSess))).found,false);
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
 console.log('My Smash image candidate: atomic profile+image, rollback/replay, own/owned authorization, consent withdrawal, explicit sample replacement PASS (SQLite only)');
 console.log('My Smash atomic profile/initial credit, draw/replay/lost reply/rollback, exchange and sticky pause PASS (SQLite only)');
 }finally{sql.close();}
};
