'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {readMySmashAdmin,changeMySmashAdmin,lookupMySmashAdmin}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const {saveMySmashProfile}=await import('../d1-staging/app-native/my-smash-store.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32),ordinary='U'+'b'.repeat(32);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-A','架空開発者',?,1,1),('M-B','架空一般',?,1,0)").run(sub,ordinary);
 sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 let lost=false,rollback=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');let out;try{out=ss.map(({s,v})=>{if(rollback&&s.startsWith('INSERT INTO app_smash_admin_operations SELECT'))throw Error('fixture failure');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lost&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_admin_operations SELECT'))){lost=false;throw Error('lost response');}return out;}};
 const ctx=(body,session={source:'liff',sub,memberBinding:'M-A'})=>({db,session,body,auditHmacKey:'b'.repeat(64),now:new Date('2026-11-26T10:00:00Z')});
 const other={source:'liff',sub:ordinary,memberBinding:'M-B'};
 const read=()=>readMySmashAdmin(ctx({}));
 let ver=1;const change=async(action,extra={})=>{const b={operationId:randomUUID(),expectedVersion:ver,action,...extra};const result=await changeMySmashAdmin(ctx(b));ver++;assert.equal(result.version,ver);assert.deepEqual(await changeMySmashAdmin(ctx(b)),result);return b;};
 await assert.rejects(readMySmashAdmin(ctx({},other)),/forbidden/);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:1,action:'start'},other)),/forbidden/);
 assert.equal((await read()).state.program,'inactive');
 const add=sql.prepare('INSERT INTO app_smash_cards VALUES(?,?,NULL,1)'),content=sql.prepare('INSERT INTO app_smash_card_content VALUES(?,?,?)');
 for(const [r,n] of [['N',24],['R',12]])for(let i=0;i<n;i++){const id=r+'-'+i;add.run(id,r);content.run(id,'架空'+id,'art-'+id);}
 await change('lr',{name:'全力代表ハラ',artKey:'LR-ART-INITIAL'});
 await change('formal',{memberId:'M-A',enabled:true});
 await change('start');
 assert.equal((await read()).state.drawState,'paused');
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'resume'})),/gacha_stopped/);
 await saveMySmashProfile(ctx({operationId:randomUUID(),expectedVersion:0,consent:'accepted',ownerEnabled:true,displayName:'架空',sampleId:'S01'}));
 assert.equal((await read()).state.poolReady,1);await change('resume');assert.equal((await read()).state.drawState,'running');
 lost=true;const grant=await change('grant',{memberId:'M-A',amount:3,reason:'架空テスト'});
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').balance,8);
 assert.equal((await lookupMySmashAdmin(ctx({operationId:grant.operationId}))).found,true);
 const cancel={operationId:randomUUID(),expectedVersion:ver,action:'pause'};
 assert.equal((await lookupMySmashAdmin(ctx({operationId:cancel.operationId,cancel:true}))).result.cancelled,true);
 await assert.rejects(changeMySmashAdmin(ctx(cancel)),/conflict/);
 rollback=true;await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'grant',memberId:'M-A',amount:9,reason:'rollback'})),/result_unknown/);rollback=false;
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').balance,8);
 await change('stop',{memberId:'M-A',enabled:true,profileVersion:1});assert.equal((await read()).state.drawState,'paused');
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'grant',memberId:'M-A',amount:1,reason:'拒否'})),/result_unknown/);
 await change('stop',{memberId:'M-A',enabled:false,profileVersion:2});assert.equal((await read()).state.drawState,'paused');await change('resume');
 await change('publication',{scope:'limited',memberIds:['M-B']});assert.equal((await read()).members.find(x=>x.memberId==='M-B').limited,true);
 await change('retire',{confirm:'retire'});assert.equal((await read()).state.program,'retired');assert.equal((await read()).state.drawState,'paused');
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'start'})),/conflict/);
 assert.throws(()=>sql.exec("DELETE FROM app_smash_admin_operations"),/IMMUTABLE/);
 console.log('My Smash admin candidate: real authority, explicit start/retire, sticky stop/restart, formal designation, manual credit replay, lost reply/rollback, scope PASS (SQLite only)');
 }finally{sql.close();}
};
