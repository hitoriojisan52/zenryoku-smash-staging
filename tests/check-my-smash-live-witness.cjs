'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {smashLiveWitnessSql,smashCatalogExpected}=require('../scripts/app-native-business-stage.cjs');
 const {changeMySmashAdmin}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const {saveMySmashProfile,drawMySmash,cancelMySmashOperation}=await import('../d1-staging/app-native/my-smash-store.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-marks-candidate.sql','d1-staging/app-native/my-smash-catalog-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32);sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-A','架空',?,1,1)").run(sub);
 sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 const bad=()=>sql.prepare(smashLiveWitnessSql()).get().bad;assert.equal(bad(),0);assert.equal(smashCatalogExpected().length,37);
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');try{const out=ss.map(({s,v})=>{const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const ctx=body=>({db,session:{source:'liff',sub,memberBinding:'M-A'},body,mySmashImageEnabled:true,auditHmacKey:'a'.repeat(64),now:new Date('2026-11-26T10:00:00Z')});
 let ver=1;const change=async(action,extra={})=>{await changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver++,action,...extra}));assert.equal(bad(),0);};
 await change('formal',{memberId:'M-A',enabled:true});await change('start');
 await saveMySmashProfile(ctx({operationId:randomUUID(),expectedVersion:0,consent:'accepted',ownerEnabled:true,displayName:'架空',sampleId:'S01',imageAction:'upload',jpegBase64:require('./check-my-smash-image.cjs').sample}));assert.equal(bad(),0);
 await change('resume');await change('grant',{memberId:'M-A',amount:3,reason:'架空テスト'});
 const won=await drawMySmash(ctx({operationId:randomUUID()}));assert.ok(won.cardId);assert.equal(bad(),0);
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
 await change('retire',{confirm:'retire'});assert.equal(bad(),0);
 console.log('My Smash live integrity: pristine -> real candidate admin/profile/draw/retire, corrupted inventory/image/orphan journal rejected (SQLite only)');
 }finally{sql.close();}
};
