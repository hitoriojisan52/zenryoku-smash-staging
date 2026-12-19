'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {mySmashTitles,readMySmashTitles,readMySmashGameMetrics,readMySmashGameRows}=await import('../d1-staging/app-native/my-smash-titles.mjs');
 const v=mySmashTitles({practices:10,matches:500,pairs:30,venues:3,duty:5,shuttle:5,tournaments:1,visitors:5,draws:100,lr:1,catalog:18,catalogOwned:18,catalogTotal:36,catalogNTotal:24,catalogRTotal:12,catalogNOwned:12,catalogROwned:6});assert.equal(v.length,97);assert.ok(v.every(x=>!Object.hasOwn(x,'namePending')));assert.equal(new Set(v.map(x=>x.id)).size,97);assert.equal(v.find(x=>x.name==='幸運の持ち主').earned,true);assert.equal(v.find(x=>x.name==='全力スマッシャー').earned,false);assert.equal(v.find(x=>x.name==='ハーフコンプリート').earned,true);assert.equal(v.find(x=>x.name==='ナイスパートナー').condition,'10人の異なるメンバーとペアを組む');
 const sql=new DatabaseSync(':memory:');try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const a='U'+'a'.repeat(32),b='U'+'b'.repeat(32);for(const [id,sub] of [['M-A',a],['M-B',b]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,id,sub);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z'); UPDATE app_smash_publication SET scope='all'; INSERT INTO app_smash_cards VALUES('LR-INITIAL','LR',NULL,1),('N-01','N',NULL,1); INSERT INTO app_smash_inventory VALUES('M-A','N-01',2),('M-A','LR-INITIAL',1); INSERT INTO app_smash_ticket_journal VALUES('OP-DRAW','M-A','draw','LR-INITIAL',-1,'2026-11-26T00:00:00Z')");
 const db={prepare(s){const bind=(...v)=>({first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){return Promise.all(ss.map(x=>x.all()));}};
 const ctx=(id,sub,enabled=true)=>({db,session:{source:'liff',memberBinding:id,sub},body:{},now:new Date('2026-11-26T10:00:00Z'),mySmashStoreEnabled:enabled});
 const read=async(...args)=>(await readMySmashTitles(ctx(...args))).data.titles;
 assert.equal((await read('M-A',a)).find(x=>x.name==='幸運の持ち主').earned,true);assert.equal((await read('M-A',a)).find(x=>x.metric==='catalogOwned').progress,1);assert.equal((await read('M-B',b)).find(x=>x.name==='幸運の持ち主').earned,false);
 assert.equal((await read('M-A',a,false)).find(x=>x.metric==='draws').progress,null);
 assert.equal((await read('M-A',a)).find(x=>x.metric==='practices'&&x.threshold===1).earnedMembers,0);
 const initial=(await readMySmashTitles(ctx('M-A',a))).data;assert.equal(initial.matchTitlesComplete,false);assert.equal(initial.matchTitleCursor,'start');assert.equal(initial.titles.find(x=>x.metric==='matches').progress,null);
 const complete=(await readMySmashTitles({...ctx('M-A',a),body:{matchTitleCursor:'start'}})).data;assert.equal(complete.matchTitlesComplete,true);assert.equal(complete.matchTitles.find(x=>x.id==='matches-1').earnedMembers,0);assert.equal(complete.matchTitles.find(x=>x.id==='matches-1').progress,0);assert.equal(Object.hasOwn(complete,'titles'),false);
 await assert.rejects(readMySmashTitles({...ctx('M-A',a),body:{matchTitleCursor:'start',memberId:'M-B'}}),/invalid_input/);
 await assert.rejects(readMySmashTitles({...ctx('M-A',b),body:{matchTitleCursor:'start'}}),/forbidden/);
 await assert.rejects(read('M-A',b),/forbidden/);await assert.rejects(readMySmashTitles({...ctx('M-A',a),body:{memberId:'M-B'}}),/invalid_input/);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_smash_ticket_journal').get().n,1);
 // #1121: the per-rarity counts are distinct cards, not quantities or another member's inventory.
 sql.exec("INSERT INTO app_smash_cards VALUES('R-01','R',NULL,1),('R-02','R',NULL,1),('SR-A','SR','M-A',1),('SR-B','SR','M-B',1),('UR-A','UR','M-A',1),('UR-B','UR','M-B',0); INSERT INTO app_smash_inventory VALUES('M-A','R-01',3),('M-B','R-02',1),('M-A','SR-A',3),('M-A','SR-B',1),('M-A','UR-B',2),('M-B','UR-A',1)");
 const ga=await readMySmashGameMetrics(db,'M-A'),gb=await readMySmashGameMetrics(db,'M-B');
 const grouped=await readMySmashGameRows(db,'M-A');for(const {member_id,...v} of grouped)assert.deepEqual(v,member_id==='M-A'?ga:gb);
 assert.equal((await read('M-A',a)).find(x=>x.metric==='lr').earnedMembers,1);assert.equal((await read('M-A',a,false)).find(x=>x.metric==='lr').earnedMembers,undefined);
 assert.deepEqual([ga.catalogNOwned,ga.catalogROwned,ga.catalogOwned,ga.catalogNTotal,ga.catalogRTotal,ga.catalogTotal],[1,1,2,24,12,36]);
 assert.deepEqual([gb.catalogNOwned,gb.catalogROwned,gb.catalogOwned],[0,1,1]);
 // Lifetime ownership counts by card ID; disabling a previously obtained card does not erase it.
 assert.deepEqual([ga.srOwned,ga.urOwned,ga.lr],[2,1,1]);
 assert.deepEqual([gb.srOwned,gb.urOwned,gb.lr],[0,1,0]);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM app_smash_ticket_journal').get().n,1);
 console.log('My Smash titles: 30 thresholds, lifetime activity, draw/LR source, fixed catalog, no writes, owner scope PASS');
 }finally{sql.close();}
};
