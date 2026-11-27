'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
module.exports=async function(){
 const {assertMySmashAccess,mySmashRead,mayDiscoverMySmash,mySmashMemberPublicEnabled}=await import('../d1-staging/app-native/my-smash-read.mjs');
 const sql=new DatabaseSync(':memory:');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
 for(const [id,s] of [['M-A',sub],['M-B',other]])sql.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,1,1)').run(id,id,s);
 sql.exec("INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,kind,status,version) VALUES('OPEN','2025-01-01','opening',0,'opening','confirmed',1); INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at) VALUES('app','ready','M-A','OPEN',2,'OP-SYN-opening','2025-01-01T00:00:00Z')");
 sql.prepare('INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,?,1,1)').run('M-A','a'.repeat(64));
 let afterBatch=null;
 const db={prepare(s){const bind=(...v)=>({first:async()=>sql.prepare(s).get(...v)||null,all:async()=>({success:true,results:sql.prepare(s).all(...v)})});return {...bind(),bind};},async batch(ss){const r=await Promise.all(ss.map(s=>s.all()));if(afterBatch)afterBatch(ss.length);return r;}};
 const a={source:'liff',sub,memberBinding:'M-A'},b={source:'liff',sub:other,memberBinding:'M-B'};
 const matches=mySmashRead('matches'),read=mySmashRead('activity'),ctx=s=>({db,session:s,body:{year:2026,before:null},now:new Date('2026-11-26T10:00:00Z')});
 await assertMySmashAccess(db,a);await assert.rejects(assertMySmashAccess(db,b),/forbidden/);
 const stage={APP_NATIVE_LIFF_ID:'2012771887-50YzlwL5',APP_NATIVE_MESSAGING_CHANNEL_ID:'2012782629',...Object.fromEntries(['MEMBER_PUBLIC_ENABLED','ENABLED','STORE_ENABLED','IMAGE_ENABLED','MANAGED_ENABLED','MUTATIONS_ENABLED','VALIDATION_ONLY'].map(x=>['APP_NATIVE_MY_SMASH_'+x,'true']))};assert.equal(mySmashMemberPublicEnabled(stage),true);for(const key of Object.keys(stage))assert.equal(mySmashMemberPublicEnabled({...stage,[key]:'false'}),false);
 const publicB={...b,mySmashMemberPublic:true};assert.equal(await mayDiscoverMySmash(db,other),false);assert.equal(await mayDiscoverMySmash(db,other,true),true);assert.equal(await mayDiscoverMySmash(db,'U'+'f'.repeat(32),true),false);assert.equal((await read(ctx(publicB))).data.totals.practices,0);await assert.rejects(read(ctx({...publicB,memberBinding:'M-A'})),/forbidden/);await assert.rejects(read(ctx({...publicB,source:'oidc'})),/forbidden/);
 sql.exec("INSERT INTO app_smash_publication_members VALUES('M-B')");await assert.rejects(read(ctx(publicB)),/forbidden/);assert.equal(await mayDiscoverMySmash(db,other,true),false);sql.exec("DELETE FROM app_smash_publication_members; UPDATE app_smash_publication SET version=2");await assert.rejects(read(ctx(publicB)),/forbidden/);sql.exec("UPDATE app_smash_publication SET version=1");
 afterBatch=n=>{if(n>1){sql.exec("UPDATE app_smash_publication SET version=2");afterBatch=null;}};await assert.rejects(read(ctx(publicB)),/forbidden/);sql.exec("UPDATE app_smash_publication SET version=1");
 assert.equal((await read(ctx(a))).data.totals.practices,0);
 const mx={...ctx(a),auditHmacKey:'b'.repeat(64)},first=(await matches(mx)).data;assert.match(first.peerRevision,/^[a-f0-9]{64}$/);assert.equal(Object.hasOwn(first,'activeDigest'),false);
 const next={...mx,body:{year:2026,before:'2026-11-01',peerRevision:first.peerRevision}};assert.equal((await matches(next)).data.peerRevision,first.peerRevision);await assert.rejects(matches({...next,body:{year:2026,before:'2026-11-01'}}),/invalid_input/);
 sql.exec("UPDATE members SET display_name='架空改名' WHERE member_id='M-B'");await assert.rejects(matches(next),/conflict/);assert.notEqual((await matches(mx)).data.peerRevision,first.peerRevision);
 await assert.rejects(read(ctx({...a,source:'oidc'})),/forbidden/);
 await assert.rejects(read(ctx({...a,memberBinding:'M-B'})),/forbidden/);
 sql.exec("UPDATE app_smash_publication SET scope='limited'; INSERT INTO app_smash_publication_members VALUES('M-B')");
 await assertMySmashAccess(db,a);await assertMySmashAccess(db,b);
 sql.exec("DELETE FROM app_smash_publication_members");
 await assert.rejects(read(ctx(b)),/forbidden/);
 sql.exec("UPDATE app_smash_publication SET scope='all'");
 assert.equal((await read(ctx(b))).data.totals.practices,0);
 afterBatch=n=>{if(n>1){sql.exec("UPDATE app_smash_publication SET scope='developer'");afterBatch=null;}};
 await assert.rejects(read(ctx(b)),/forbidden/);
 sql.exec("UPDATE members SET active=0 WHERE member_id='M-B'; UPDATE app_smash_publication SET scope='all'");
 await assert.rejects(read(ctx(b)),/forbidden/);await assert.rejects(read(ctx(publicB)),/forbidden/);assert.equal(await mayDiscoverMySmash(db,other,true),false);
 console.log('My Smash hidden read: publication scopes, bound LIFF, independent ordinary admin, withdrawal and scope change fail closed PASS (SQLite only)');
 }finally{sql.close();}
};
