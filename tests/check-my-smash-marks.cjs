'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {changeMySmashMark}=await import('../d1-staging/app-native/my-smash-marks.mjs');
 const {readMySmashWallet}=await import('../d1-staging/app-native/my-smash-wallet.mjs');
 const sql=new DatabaseSync(':memory:');try{sql.exec('PRAGMA foreign_keys=ON');
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-marks-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const a='U'+'a'.repeat(32),b='U'+'b'.repeat(32);
 for(const [id,sub] of [['M-A',a],['M-B',b]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,id,sub);
 sql.exec("UPDATE app_smash_publication SET scope='all'; INSERT INTO app_smash_cards VALUES('N-01','N',NULL,1),('N-02','N',NULL,1); INSERT INTO app_smash_card_content VALUES('N-01','架空1','N-ART-01'),('N-02','架空2','N-ART-02'); INSERT INTO app_smash_inventory VALUES('M-A','N-01',2),('M-B','N-01',1)");
 let lost=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');let out;try{out=ss.map(({s,v})=>{const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lost&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_card_marks'))){lost=false;throw Error();}return out;}};
 const sa={source:'liff',sub:a,memberBinding:'M-A'},sb={source:'liff',sub:b,memberBinding:'M-B'},ctx=(body,session=sa)=>({db,session,body,mySmashMarksEnabled:true,auditHmacKey:'a'.repeat(64)});
 const card=async(session=sa)=> (await readMySmashWallet(ctx({offset:0},session))).cards.find(x=>x.cardId==='N-01');
 assert.equal((await card()).isNew,true);assert.equal((await card()).favorite,false);
 const first={cardId:'N-01',expectedVersion:0,action:'favorite',favorite:true};await assert.rejects(changeMySmashMark({...ctx(first),mySmashMarksEnabled:false}),/not_found/);
 const v=await changeMySmashMark(ctx(first));assert.equal(v.favorite,true);assert.equal(v.version,1);assert.equal(v.isNew,true);assert.equal((await card(sb)).favorite,false);
 await assert.rejects(changeMySmashMark(ctx({...first,cardId:'N-02'})),/not_found/);
 await assert.rejects(changeMySmashMark(ctx(first)),/conflict/);
 lost=true;await assert.rejects(changeMySmashMark(ctx({cardId:'N-01',expectedVersion:1,action:'acknowledge'})),/result_unknown/);assert.equal((await card()).isNew,false);assert.equal((await card()).favorite,true);assert.equal((await card()).markVersion,2);assert.equal((await card(sb)).isNew,true);
 await changeMySmashMark(ctx({...first,expectedVersion:2,favorite:false}));assert.equal((await card()).favorite,false);assert.equal((await card()).isNew,false);
 assert.equal(sql.prepare("SELECT quantity FROM app_smash_inventory WHERE member_id='M-A'").get().quantity,2);assert.equal(sql.prepare("SELECT COUNT(*) n FROM app_smash_ticket_journal").get().n,0);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-A'");await assert.rejects(changeMySmashMark(ctx({...first,expectedVersion:3})),/forbidden/);
 console.log('My Smash marks: own/owned scope, NEW acknowledgment, favorite CAS, lost reply readback, no inventory/ticket effect PASS (SQLite only)');
 }finally{sql.close();}
};
