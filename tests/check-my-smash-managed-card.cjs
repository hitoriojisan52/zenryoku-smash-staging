'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {readManagedCard,saveManagedCard}=await import('../d1-staging/app-native/my-smash-managed-card.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const dev='U'+'a'.repeat(32),admin='U'+'b'.repeat(32),member='U'+'c'.repeat(32);
 const add=sql.prepare('INSERT INTO members(member_id,display_name,name_kana,line_user_id,active,is_admin) VALUES(?,?,?,?,1,?)');
 add.run('M-A','架空開発','カイハツ',dev,1);add.run('M-B','架空管理','カンリ',admin,1);add.run('M-C','架空会員','カイイン',member,0);
 sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));sql.exec("UPDATE app_smash_publication SET scope='all'");
 let loss=false,rollback=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');let out;try{out=ss.map(({s,v})=>{if(rollback&&s.startsWith('INSERT INTO app_smash_admin_operations'))throw Error('fixture failure');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(loss&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_admin_operations'))){loss=false;throw Error('lost reply');}return out;}};
 const ctx=(body,who='M-A')=>({db,session:{source:'liff',sub:who==='M-A'?dev:who==='M-B'?admin:member,memberBinding:who},body,mySmashImageEnabled:true,auditHmacKey:'b'.repeat(64),now:new Date('2026-11-27T10:00:00Z')});
 const read=(mode,who,cardId)=>readManagedCard(ctx({mode,...(mode==='fixed'?{cardId}:{})},who));
 const request=(mode,expectedVersion,cardVersion,extra={})=>({mode,expectedVersion,cardVersion,operationId:randomUUID(),name:'架空カード',artKey:'S02',effect:'hologram',imageAction:'sample',...extra});
 await assert.rejects(read('ur','M-C'),/forbidden/);await assert.rejects(read('fixed','M-B','N-01'),/forbidden/);
 const initial=await read('ur','M-B');assert.equal(initial.name,'カンリ');assert.equal(initial.version,0);
 const ur=request('ur',1,0);await assert.rejects(saveManagedCard(ctx(ur,'M-C')),/forbidden/);
 loss=true;const saved=await saveManagedCard(ctx(ur,'M-B'));assert.deepEqual(await saveManagedCard(ctx(ur,'M-B')),saved);assert.equal(saved.version,2);assert.equal(saved.cardVersion,1);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM app_smash_cards WHERE rarity='UR'").get().n,1);assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM app_smash_profiles").get().n,0);assert.equal((await read('ur','M-B')).name,'架空カード');
 const fixed=request('fixed',2,0,{cardId:'N-01',imageAction:'upload',jpegBase64:require('./check-my-smash-image.cjs').sample});
 await assert.rejects(saveManagedCard(ctx(fixed,'M-B')),/forbidden/);await assert.rejects(saveManagedCard(ctx({...fixed,jpegBase64:'bad'})),/invalid_card_image/);
 rollback=true;await assert.rejects(saveManagedCard(ctx(fixed)),/result_unknown/);rollback=false;assert.equal((await read('fixed','M-A','N-01')).version,0);
 const savedFixed=await saveManagedCard(ctx(fixed));assert.equal(savedFixed.version,3);assert.equal((await read('fixed','M-A','N-01')).hasImage,true);
 assert.doesNotMatch(sql.prepare("SELECT before_json||after_json AS v FROM app_smash_admin_operations WHERE kind='managedFixed'").get().v,/jpegBase64|\/9j\//);
 await assert.rejects(saveManagedCard(ctx({...fixed,operationId:randomUUID()})),/conflict/);
 const keep=request('fixed',3,1,{cardId:'N-01',name:'改名',imageAction:'keep'});await saveManagedCard(ctx(keep));assert.equal((await read('fixed','M-A','N-01')).hasImage,true);
 await saveManagedCard(ctx(request('fixed',4,2,{cardId:'N-01'})));assert.equal((await read('fixed','M-A','N-01')).hasImage,false);
 sql.prepare("INSERT INTO app_smash_inventory VALUES('M-C',?,1)").run(saved.cardId);sql.exec("UPDATE members SET active=0 WHERE member_id='M-B'");await assert.rejects(read('ur','M-B'),/forbidden/);
 assert.equal(sql.prepare('SELECT quantity FROM app_smash_inventory WHERE card_id=?').get(saved.cardId).quantity,1);
 assert.equal(sql.prepare('SELECT display_name FROM app_smash_managed_card_content WHERE card_id=?').get(saved.cardId).display_name,'架空カード');
 console.log('Managed card candidate: admin UR, developer fixed, sample/upload/keep, immutable replay, stale version, rollback and retained inventory PASS (SQLite only)');
 }finally{sql.close();}
};
