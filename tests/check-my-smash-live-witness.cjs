'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {smashLiveWitnessSql,smashCatalogExpected,smashCatalogWitnessSql,smashFixedCatalogEditSql,smashFixedCatalogMatches}=require('../scripts/app-native-business-stage.cjs');
 const {changeMySmashAdmin,readMySmashAdmin,readMySmashAdminInventory}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const {saveMySmashProfile,drawMySmash,exchangeMySmash,cancelMySmashOperation}=await import('../d1-staging/app-native/my-smash-store.mjs');
 const {readMySmashImage}=await import('../d1-staging/app-native/my-smash-image-read.mjs');
 const {readMySmashWallet}=await import('../d1-staging/app-native/my-smash-wallet.mjs');
 const {changeMySmashMark}=await import('../d1-staging/app-native/my-smash-marks.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-marks-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32);sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-A','架空',?,1,1)").run(sub);
 sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 const bad=()=>sql.prepare(smashLiveWitnessSql()).get().bad;assert.equal(bad(),0);assert.equal(smashCatalogExpected().length,37);
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');try{const out=ss.map(({s,v})=>{const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const ctx=body=>({db,session:{source:'liff',sub,memberBinding:'M-A'},body,mySmashImageEnabled:true,auditHmacKey:'a'.repeat(64),now:new Date('2026-11-26T10:00:00Z')});
 let ver=1;const change=async(action,extra={})=>{await changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver++,action,...extra}));assert.equal(bad(),0);};
 const fixed=()=>smashFixedCatalogMatches(sql.prepare(smashCatalogWitnessSql().replace(' ORDER BY'," WHERE c.rarity IN ('N','R') ORDER BY")).all(),sql.prepare(smashFixedCatalogEditSql()).all());
 assert.equal(fixed(),true);
 await change('editCard',{cardId:'N-01',name:'架空カード改名',artKey:'N-02'});assert.equal(fixed(),true);
 await change('editCard',{cardId:'N-01',name:'架空再編集',artKey:'N-03'});assert.equal(fixed(),true);
 await change('editCard',{cardId:'LR-INITIAL',name:'架空LR修正',artKey:'LR-ART-INITIAL'});assert.equal(fixed(),true);
 await change('lrConfigure',{mode:'add',name:'架空追加LR',artKey:'S01',weights:[{cardId:'LR-INITIAL',weight:80},{cardId:'NEW',weight:20}]});assert.equal(bad(),0);
 const added=sql.prepare("SELECT card_id FROM app_smash_cards WHERE rarity='LR' AND enabled=1 AND card_id<>'LR-INITIAL'").get().card_id;
 const {mySmashPoolQuery}=await import('../d1-staging/app-native/my-smash-store.mjs');const lr=()=>sql.prepare("SELECT card_id,weight FROM ("+mySmashPoolQuery+") WHERE rarity='LR' ORDER BY card_id").all();
 assert.equal(lr().find(x=>x.card_id==='LR-INITIAL').weight,80);assert.equal(lr().find(x=>x.card_id===added).weight,20);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'lrConfigure',mode:'weights',weights:[{cardId:'LR-INITIAL',weight:100}]})),/invalid_input/);
 await change('lrConfigure',{mode:'weights',weights:[{cardId:'LR-INITIAL',weight:60},{cardId:added,weight:40}]});assert.equal(bad(),0);assert.equal(lr().find(x=>x.card_id===added).weight,40);
 await change('lrConfigure',{mode:'remove',cardId:added,weights:[{cardId:'LR-INITIAL',weight:100}]});assert.equal(bad(),0);assert.equal(sql.prepare("SELECT enabled FROM app_smash_cards WHERE card_id=?").get(added).enabled,0);assert.equal(lr().length,1);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'lrConfigure',mode:'remove',cardId:'LR-INITIAL',weights:[{cardId:added,weight:100}]})),/conflict/);
 sql.exec("SAVEPOINT lr_mismatch; UPDATE app_smash_cards SET enabled=1 WHERE card_id='"+added+"'");assert.ok(bad()>0);sql.exec('ROLLBACK TO lr_mismatch; RELEASE lr_mismatch');assert.equal(bad(),0);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'editCard',cardId:'N-01',name:'拒否',artKey:'R-01'})),/invalid_input/);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'lr',name:'拒否',artKey:'LR-ART-NOT-AVAILABLE'})),/invalid_input/);
 sql.exec("SAVEPOINT catalog_corrupt;UPDATE app_smash_card_content SET display_name='直接改変' WHERE card_id='N-01'");assert.equal(fixed(),false);sql.exec("ROLLBACK TO catalog_corrupt;RELEASE catalog_corrupt");assert.equal(fixed(),true);
 // Synthetic refresh receipt replay, using fictional bytes only, never release assets.
 {
  const {NR_CATALOG}=await import('../d1-staging/app-native/my-smash-nr-catalog-v2.mjs');
  const {refreshedCatalogMatches}=require('../scripts/my-smash-nr-witness.cjs');
  const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
  const rows=NR_CATALOG.map(c=>({card_id:c.cardId,rarity:c.rarity,owner_member_id:null,enabled:1,display_name:c.name,art_key:c.artKey}));
  const before=sql.prepare(smashCatalogWitnessSql().replace(' ORDER BY'," WHERE c.rarity IN ('N','R') ORDER BY")).all().map(x=>({cardId:x.card_id,rarity:x.rarity,name:x.display_name,artKey:x.art_key}));
  const assets=Object.fromEntries(NR_CATALOG.map(c=>['smash-nr-v2-'+c.cardId+'.webp',Buffer.from('fictional-'+c.cardId).toString('base64')]));
  const old=sql.prepare(smashFixedCatalogEditSql()).all(),operationId=randomUUID();
  const refresh={kind:'nrCatalogRefresh',operation_id:operationId,before_json:JSON.stringify({version:ver,drawVersion:1,rows:before}),after_json:JSON.stringify({drawState:'paused',catalog:NR_CATALOG.map(c=>({cardId:c.cardId,rarity:c.rarity,name:c.name,artKey:c.artKey,sha256:hash('fictional-'+c.cardId)}))}),response_json:JSON.stringify({operationId,action:'nrCatalogRefresh',version:ver+1,N:50,R:30})};
  const match=(rs,ed,as=assets)=>refreshedCatalogMatches(rs,ed,smashFixedCatalogMatches,NR_CATALOG,as);
  assert.equal(match(rows,[...old,refresh]),true);
  assert.equal(match(rows.slice(1),[...old,refresh]),false);
  assert.equal(match(rows,[...old,refresh,refresh]),false);
  assert.equal(match(rows,[...old,refresh,old[0]]),false);
  assert.equal(match(rows,[...old,{...refresh,before_json:JSON.stringify({version:ver,drawVersion:1,rows:before.map((x,i)=>i?x:{...x,name:'改変'})})}]),false);
  assert.equal(match(rows,[...old,refresh],{...assets,'smash-nr-v2-N-01.webp':Buffer.from('wrong').toString('base64')}),false);
  assert.equal(smashFixedCatalogMatches(rows,[...old,refresh]),false); // fictional receipt does not match actual release bytes
 }
 await change('formal',{memberId:'M-A',enabled:true});await change('start');
 await saveMySmashProfile(ctx({operationId:randomUUID(),expectedVersion:0,consent:'accepted',ownerEnabled:true,displayName:'架空',sampleId:'S01',imageAction:'upload',jpegBase64:require('./check-my-smash-image.cjs').sample}));assert.equal(bad(),0);
 await change('resume');await change('grant',{memberId:'M-A',amount:3,reason:'架空テスト <b>理由</b>'});
 const ownHistory=(await readMySmashWallet(ctx({offset:0}))).history;
 assert.deepEqual(ownHistory[0],{kind:'manual',delta:3,at:'2026-11-26T10:00:00.000Z',reason:'架空テスト <b>理由</b>'});
 assert.equal(ownHistory[1].kind,'first_card');assert.equal(Object.hasOwn(ownHistory[1],'reason'),false);
 // A different member's valid grant receipt must not become the reason for this journal row.
 sql.exec('SAVEPOINT wrong_grant_target');sql.exec('DROP TRIGGER tr_smash_admin_operations_update');
 sql.exec("UPDATE app_smash_admin_operations SET after_json=json_set(after_json,'$.detail.memberId','M-OTHER') WHERE kind='grant'");
 await assert.rejects(readMySmashWallet(ctx({offset:0})),/unavailable/);
 sql.exec('ROLLBACK TO wrong_grant_target; RELEASE wrong_grant_target');
 assert.equal((await readMySmashWallet(ctx({offset:0}))).history[0].reason,'架空テスト <b>理由</b>');
 const won=await drawMySmash(ctx({operationId:randomUUID()}));assert.ok(won.cardId);assert.equal(bad(),0);
 // Deterministic fictional draw only; deployed RNG is unchanged.
 await change('grant',{memberId:'M-A',amount:12,reason:'架空交換検証'});
 const rng=globalThis.crypto.getRandomValues;let call=0;
 try{
  globalThis.crypto.getRandomValues=arr=>{arr[0]=call++%2===0?0:Math.floor((call-1)/12);return arr;};
  for(let i=0;i<12;i++)await drawMySmash(ctx({operationId:randomUUID()}));
 }finally{globalThis.crypto.getRandomValues=rng;}
 const recent=(await readMySmashWallet(ctx({offset:0})));assert.ok(recent.history.some(x=>x.kind==='manual'&&x.reason==='架空テスト <b>理由</b>'));assert.ok(recent.history.length<=20&&recent.nextOffset===null);assert.ok(recent.history.every(x=>!Object.hasOwn(x,'memberId')&&!Object.hasOwn(x,'operationId')&&!Object.hasOwn(x,'actor')));await assert.rejects(readMySmashWallet(ctx({offset:13})),/invalid_input/);
 const inventory=sql.prepare("SELECT card_id,quantity FROM app_smash_inventory WHERE member_id='M-A' AND quantity>=6 ORDER BY card_id").all();assert.ok(inventory.length>=2);
 const cards=[{cardId:inventory[0].card_id,quantity:3}],exchange={operationId:randomUUID(),cards};
 const exchanged=await exchangeMySmash(ctx(exchange));assert.deepEqual(exchanged.exchangedCards,cards);assert.deepEqual(await exchangeMySmash(ctx(exchange)),exchanged);assert.equal(bad(),0);
 const markCtx={...ctx({cardId:cards[0].cardId,expectedVersion:0,action:'acknowledge'}),mySmashMarksEnabled:true};assert.equal((await changeMySmashMark(markCtx)).isNew,false);assert.equal(bad(),0);
 sql.exec('SAVEPOINT wrong_card');sql.prepare('UPDATE app_smash_inventory SET quantity=quantity+1 WHERE member_id=? AND card_id=?').run('M-A',inventory[0].card_id);sql.prepare('UPDATE app_smash_inventory SET quantity=quantity-1 WHERE member_id=? AND card_id=?').run('M-A',inventory[1].card_id);assert.ok(bad()>0);sql.exec('ROLLBACK TO wrong_card; RELEASE wrong_card');assert.equal(bad(),0);
 sql.exec('SAVEPOINT missing_exchange_detail');sql.exec('DROP TRIGGER tr_smash_operations_update');sql.prepare("UPDATE app_smash_operations SET response_json=json_remove(response_json,'$.exchangedCards') WHERE operation_id=?").run(exchange.operationId);assert.ok(bad()>0);sql.exec('ROLLBACK TO missing_exchange_detail; RELEASE missing_exchange_detail');assert.equal(bad(),0);
 // Existing authenticated read rejects a syntactically valid but incorrect digest.
 assert.ok((await readMySmashImage(ctx({own:true}))).image);
 sql.exec('SAVEPOINT wrong_digest');sql.exec("UPDATE app_smash_profile_images SET sha256=printf('%064d',0)");await assert.rejects(readMySmashImage(ctx({own:true})),/unavailable/);sql.exec('ROLLBACK TO wrong_digest; RELEASE wrong_digest');assert.ok((await readMySmashImage(ctx({own:true}))).image);
 await cancelMySmashOperation(ctx({operationId:randomUUID(),kind:'draw'}));assert.equal(bad(),0);
 // The witness must reject corruption, not merely accept a nonempty schema.
 // Deliberately remove the immutable trigger only inside a rolled-back SQLite savepoint.
 // Missing journal side of an otherwise successful grant must fail the reverse witness.
 sql.exec('SAVEPOINT missing_grant');sql.exec('DROP TRIGGER tr_smash_journal_delete');sql.exec("DELETE FROM app_smash_ticket_journal WHERE kind='manual'");assert.ok(bad()>0);sql.exec('ROLLBACK TO missing_grant; RELEASE missing_grant');assert.equal(bad(),0);
 // A stopped/cancelled receipt may never carry a debit. Simulate malformed receipt in isolation.
 sql.exec('SAVEPOINT cancelled_draw');sql.exec('DROP TRIGGER tr_smash_operations_update');sql.exec("UPDATE app_smash_operations SET response_json=json_set(response_json,'$.cancelled',json('true')) WHERE kind='draw' AND json_extract(response_json,'$.cardId') IS NOT NULL");assert.ok(bad()>0);sql.exec('ROLLBACK TO cancelled_draw; RELEASE cancelled_draw');assert.equal(bad(),0);

 sql.exec('SAVEPOINT bad_inventory');sql.exec('UPDATE app_smash_inventory SET quantity=quantity+1');assert.ok(bad()>0);sql.exec('ROLLBACK TO bad_inventory; RELEASE bad_inventory');
 sql.exec('SAVEPOINT bad_image');sql.exec("UPDATE app_smash_profile_images SET sha256=printf('%064d',1)||'x' WHERE 0");sql.exec("UPDATE app_smash_profile_images SET sha256=replace(sha256,substr(sha256,1,1),'x')");assert.ok(bad()>0);sql.exec('ROLLBACK TO bad_image; RELEASE bad_image');
 sql.exec('SAVEPOINT bad_journal');sql.exec("INSERT INTO app_smash_ticket_journal VALUES('ORPHAN','M-A','draw','N-01',-1,'2026-11-26T10:00:00Z')");assert.ok(bad()>0);sql.exec('ROLLBACK TO bad_journal; RELEASE bad_journal');
 // Exercise the same one-time admin entry with a fictional trusted build map.
 // These bytes are deliberately not artwork and never pass the release loader.
 await change('pause');
 sql.exec(fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/my-smash-managed-card-candidate.sql'),'utf8'));
 const {NR_CATALOG}=await import('../d1-staging/app-native/my-smash-nr-catalog-v2.mjs');
 const fakeAssets=Object.fromEntries(NR_CATALOG.map(c=>['smash-nr-v2-'+c.cardId+'.webp',Buffer.from('RIFF0000WEBPfictional-'+c.cardId+'-test').toString('base64')]));
 const control=sql.prepare("SELECT version FROM app_smash_draw_control WHERE singleton_key='smash'").get();
 const refreshBody={operationId:randomUUID(),expectedVersion:ver,expectedDrawVersion:control.version,action:'nrCatalogRefresh'};
 const nrCtx={...ctx(refreshBody),mySmashManagedEnabled:true,mySmashNrRefreshAssets:fakeAssets};
 const readRefresh=assets=>readMySmashAdmin({...ctx({}),mySmashManagedEnabled:true,mySmashNrRefreshAssets:assets});
 assert.equal(Object.hasOwn(await readRefresh(null),'nrRefresh'),false);
 assert.deepEqual((await readRefresh({})).nrRefresh,{ready:false,reason:'assets'});
 assert.deepEqual((await readRefresh(fakeAssets)).nrRefresh,{ready:true,reason:'ready'});
 await assert.rejects(changeMySmashAdmin(ctx(refreshBody)),/forbidden/);
 await assert.rejects(changeMySmashAdmin({...nrCtx,mySmashNrRefreshAssets:{}}),/unavailable/);
 await assert.rejects(changeMySmashAdmin({...nrCtx,body:{...refreshBody,expectedDrawVersion:control.version+1}}),/conflict/);
 sql.exec("INSERT INTO app_smash_managed_card_content(card_id,display_name,art_key,effect,version) VALUES('N-01','既存編集','S01','none',1)");
 assert.deepEqual((await readRefresh(fakeAssets)).nrRefresh,{ready:false,reason:'overrides'});
 await assert.rejects(changeMySmashAdmin(nrCtx),/conflict/);
 sql.exec("DELETE FROM app_smash_managed_card_content WHERE card_id='N-01'"); // fictional fixture only
 const snapshot=()=>['app_smash_inventory','app_smash_ticket_journal','app_smash_operations','app_smash_card_marks'].map(t=>JSON.stringify(sql.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()));
 const beforeNr=snapshot();
 const {readMySmashGameMetrics,mySmashTitles}=await import('../d1-staging/app-native/my-smash-titles.mjs');
 const {mySmashPoolReady,mySmashTitlePoolCountsSql}=await import('../d1-staging/app-native/my-smash-store.mjs');
 const {validateDrawPools,RARITIES,RATE_BASIS_POINTS}=await import('../d1-staging/app-native/my-smash-gacha-policy.mjs');
 const gameBefore=await readMySmashGameMetrics(db,'M-A');
 const walletBefore=await readMySmashWallet(ctx({offset:0}));
 assert.equal(gameBefore.catalogTotal,36);assert.deepEqual([gameBefore.catalogNTotal,gameBefore.catalogRTotal],[24,12]);assert.equal(gameBefore.catalogOwned,walletBefore.catalogOwned);
 const earnedBefore=mySmashTitles(gameBefore);

 const resultNr=await changeMySmashAdmin(nrCtx);assert.equal(resultNr.N,50);assert.equal(resultNr.R,30);ver++;
 assert.deepEqual(await changeMySmashAdmin(nrCtx),resultNr);assert.deepEqual(snapshot(),beforeNr);
 assert.deepEqual((await readRefresh(fakeAssets)).nrRefresh,{ready:false,reason:'applied'});
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_smash_cards WHERE rarity IN ('N','R')").get().n,80);
 assert.equal(sql.prepare("SELECT state FROM app_smash_draw_control").get().state,'paused');
 const walletAfter=await readMySmashWallet(ctx({offset:0}));
 assert.equal(walletAfter.catalogTotal,80);assert.equal(walletAfter.catalogOwned,walletBefore.catalogOwned);
 assert.equal(walletAfter.balance,walletBefore.balance);assert.equal(walletAfter.nextBonus,walletBefore.nextBonus);
 assert.equal(walletAfter.cards.filter(c=>c.rarity==='N').length,50);assert.equal(walletAfter.cards.filter(c=>c.rarity==='R').length,30);
 assert.equal(walletAfter.cards.find(c=>c.cardId==='N-50').quantity,0);assert.equal(walletAfter.cards.find(c=>c.cardId==='R-30').quantity,0);
 const gameAfter=await readMySmashGameMetrics(db,'M-A');
 assert.deepEqual(gameAfter,{...gameBefore,catalogTotal:80,catalogNTotal:50,catalogRTotal:30,nrVersion:2});
 const earnedAfter=mySmashTitles(gameAfter);
 assert.deepEqual(earnedAfter.filter(t=>!t.metric.startsWith('catalog')),earnedBefore.filter(t=>!t.metric.startsWith('catalog')));
 for(const [id,before,after] of [['catalog-half',18,40],['catalog-full',36,80],['catalog-N-full',24,50],['catalog-R-full',12,30]]){assert.equal(earnedBefore.find(t=>t.id===id).threshold,before);assert.equal(earnedAfter.find(t=>t.id===id).threshold,after);}
 assert.equal(earnedAfter.find(t=>t.id==='catalogOwned-10').progress,gameAfter.catalogOwned);
 const adminAfter=await readMySmashAdmin({...ctx({}),mySmashManagedEnabled:true});
 assert.equal(adminAfter.pools.N,50);assert.equal(adminAfter.pools.R,30);
 const countPool=sql.prepare(mySmashTitlePoolCountsSql).get();for(const [k,r] of [['sr','SR'],['ur','UR'],['lr','LR']])assert.equal(countPool[k],adminAfter.pools[r]);assert.equal(countPool.total,Object.values(adminAfter.pools).reduce((n,x)=>n+x,0));assert.equal(adminAfter.state.poolReady,1);
 // A readiness check must generate the bounded card pool once, even as eligibility rules grow.
 const readyPlan=sql.prepare('EXPLAIN QUERY PLAN SELECT ('+mySmashPoolReady+') AS ready').all().map(r=>r.detail);
 assert.equal(readyPlan.filter(d=>d==='MATERIALIZE zs_ready_pool').length,1);
 assert.equal(readyPlan.filter(d=>/^(SCAN|SEARCH) zs_ready_pool(?: |$)/.test(d)).length,1);
 assert.equal(readyPlan.filter(d=>d==='MATERIALIZE zs_ready_counts').length,1);
 assert.equal(readyPlan.filter(d=>d==='MATERIALIZE zs_ready_catalog').length,1);
 const witnessPlan=sql.prepare('EXPLAIN QUERY PLAN '+smashLiveWitnessSql(true)).all().map(r=>r.detail);
 for(const name of ['zs_lr_snapshot','zs_draw_counts','zs_exchange_counts'])assert.equal(witnessPlan.filter(d=>d==='MATERIALIZE '+name).length,1);
 assert.ok(Buffer.byteLength(smashLiveWitnessSql(true))<32768);
 assert.ok(witnessPlan.filter(d=>d.includes('SEARCH o USING INDEX sqlite_autoindex_app_smash_operations_1 (member_id=? AND operation_id=?)')).length>=2);
 for(const rarity of RARITIES){
  sql.exec('SAVEPOINT missing_rarity');
  try{sql.prepare('UPDATE app_smash_cards SET enabled=0 WHERE rarity=?').run(rarity);assert.equal(sql.prepare('SELECT ('+mySmashPoolReady+') AS ready').get().ready,0);}
  finally{sql.exec('ROLLBACK TO missing_rarity; RELEASE missing_rarity');}
 }
 assert.equal(sql.prepare('SELECT ('+mySmashPoolReady+') AS ready').get().ready,1);
 assert.equal(adminAfter.cards.filter(c=>c.rarity==='N'||c.rarity==='R').length,80);
 const {readManagedCard,saveManagedCard}=await import('../d1-staging/app-native/my-smash-managed-card.mjs');
 const managedList=await readManagedCard(ctx({mode:'all'}));
 assert.equal(managedList.cards.filter(c=>c.rarity==='N'||c.rarity==='R').length,80);
 const poolRows=sql.prepare(mySmashPoolQuery).all(),pools=Object.fromEntries(RARITIES.map(r=>[r,poolRows.filter(c=>c.rarity===r).map(c=>({cardId:c.card_id,rarity:c.rarity,weight:c.weight}))]));
 validateDrawPools(pools,2);assert.throws(()=>validateDrawPools(pools,1),/invalid_state/);
 assert.deepEqual(RATE_BASIS_POINTS,{N:5000,R:3000,SR:1500,UR:400,LR:100});
 // Equal counts are not sufficient: an unexpected ID must also disable resume.
 const corrupted={...pools,N:pools.N.map(c=>c.cardId==='N-49'?{...c,cardId:'N-99'}:c)};
 assert.throws(()=>validateDrawPools(corrupted,2),/invalid_state/);
 sql.exec("SAVEPOINT bad_nr_id; UPDATE app_smash_cards SET enabled=0 WHERE card_id='N-49'; INSERT INTO app_smash_cards VALUES('N-99','N',NULL,1); INSERT INTO app_smash_card_content VALUES('N-99','架空不正ID','NR2-N-49')");
 assert.equal(sql.prepare('SELECT ('+mySmashPoolReady+') AS ready').get().ready,0);
 sql.exec('ROLLBACK TO bad_nr_id; RELEASE bad_nr_id');assert.equal(sql.prepare('SELECT ('+mySmashPoolReady+') AS ready').get().ready,1);
 // Normal authenticated managed-card editing retains the new static artwork.
 const newCard=await readManagedCard(ctx({mode:'fixed',cardId:'N-50'}));
 assert.equal(newCard.artKey,'NR2-N-50');
 const edit=await saveManagedCard(ctx({mode:'fixed',cardId:'N-50',operationId:randomUUID(),expectedVersion:ver,cardVersion:newCard.version,name:'架空N50編集',artKey:newCard.artKey,effect:'none',imageAction:'keep'}));
 assert.equal(edit.cardId,'N-50');ver++;
 assert.equal((await readManagedCard(ctx({mode:'fixed',cardId:'N-50'}))).name,'架空N50編集');
 await change('resume');
 // Draw the last N and R card deterministically, including a duplicate exchange.
 // The deployed RNG is untouched; the fixture restores it even on failure.
 const rng2=globalThis.crypto.getRandomValues;
 try{
  for(const [roll,index,expected] of [[0,49,'N-50'],[0,49,'N-50'],[0,49,'N-50'],[0,49,'N-50'],[5000,29,'R-30']]){
   let pos=0;globalThis.crypto.getRandomValues=arr=>{arr[0]=pos++===0?roll:index;return arr;};
   const body={operationId:randomUUID()},result=await drawMySmash(ctx(body));assert.equal(result.cardId,expected);
   assert.deepEqual(await drawMySmash(ctx(body)),result);
  }
 }finally{globalThis.crypto.getRandomValues=rng2;}
 const gained=await readMySmashWallet({...ctx({offset:0}),mySmashManagedEnabled:true});
 assert.equal(gained.catalogOwned,walletBefore.catalogOwned+2);assert.equal(gained.balance,walletBefore.balance-5);
 assert.equal(gained.cards.find(c=>c.cardId==='N-50').quantity,4);
 assert.equal(gained.cards.find(c=>c.cardId==='N-50').name,'架空N50編集');
 const gameGained=await readMySmashGameMetrics(db,'M-A');
 assert.equal(gameGained.draws,gameBefore.draws+5);assert.equal(gameGained.lr,gameBefore.lr);
 assert.equal(gameGained.catalogOwned,gained.catalogOwned);assert.equal(gameGained.catalogNOwned+gameGained.catalogROwned,gameGained.catalogOwned);assert.equal(gameGained.catalog,gameBefore.catalog);
 const inventoryNew=await readMySmashAdminInventory({...ctx({mode:'card',target:'N-50',offset:0}),mySmashManagedEnabled:true});
 assert.equal(inventoryNew.rows[0].quantity,4);assert.equal(inventoryNew.rows[0].cardName,'架空N50編集');
 assert.equal(inventoryNew.choices.filter(c=>c.rarity==='N'||c.rarity==='R').length,80);
 const newExchange={operationId:randomUUID(),cards:[{cardId:'N-50',quantity:3}]};
 const exchangedNew=await exchangeMySmash(ctx(newExchange));assert.deepEqual(await exchangeMySmash(ctx(newExchange)),exchangedNew);
 const exchangedWallet=await readMySmashWallet(ctx({offset:0}));
 assert.equal(exchangedWallet.balance,gained.balance+1);assert.equal(exchangedWallet.catalogOwned,gained.catalogOwned);
 assert.equal(exchangedWallet.cards.find(c=>c.cardId==='N-50').quantity,1);
 assert.deepEqual(await readMySmashGameMetrics(db,'M-A'),gameGained);
 assert.equal(bad(),0);
 await change('pause');
 console.log('NR80: actual SQLite pool readiness, N50/R30 draw and replay, exchange, management, lifetime counters and legacy titles PASS');
 assert.equal(bad(),0);
 await assert.rejects(changeMySmashAdmin({...nrCtx,body:{...refreshBody,operationId:randomUUID(),expectedVersion:ver}}),/conflict/);
 await change('retire',{confirm:'retire'});assert.equal(bad(),0);
 console.log('My Smash live integrity: real candidate admin/profile/draw/exchange/mark/retire, exact card quantity, image read digest, corrupted receipts and journal rejected (SQLite only)');
 }finally{sql.close();}
};
