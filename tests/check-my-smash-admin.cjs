'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite'),{randomUUID}=require('node:crypto');
module.exports=async function(){
 const {readMySmashAdmin,readMySmashAdminInventory,changeMySmashAdmin,lookupMySmashAdmin}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const {saveMySmashProfile}=await import('../d1-staging/app-native/my-smash-store.mjs');
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32),ordinary='U'+'b'.repeat(32);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-A','架空開発者',?,1,1),('M-B','架空一般',?,1,0)").run(sub,ordinary);
 sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 let lost=false,rollback=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');let out;try{out=ss.map(({s,v})=>{if(rollback&&s.startsWith('INSERT INTO app_smash_admin_operations SELECT'))throw Error('fixture failure');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lost&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_admin_operations SELECT'))){lost=false;throw Error('lost response');}return out;}};
 const ctx=(body,session={source:'liff',sub,memberBinding:'M-A'})=>({db,session,body,mySmashImageEnabled:true,auditHmacKey:'b'.repeat(64),now:new Date('2026-11-26T10:00:00Z')});
 const other={source:'liff',sub:ordinary,memberBinding:'M-B'};
 const read=()=>readMySmashAdmin(ctx({}));
 let ver=1;const change=async(action,extra={})=>{const b={operationId:randomUUID(),expectedVersion:ver,action,...extra};const result=await changeMySmashAdmin(ctx(b));ver++;assert.equal(result.version,ver);assert.deepEqual(await changeMySmashAdmin(ctx(b)),result);return b;};
 await assert.rejects(readMySmashAdmin(ctx({},other)),/forbidden/);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:1,action:'start'},other)),/forbidden/);
 assert.equal((await read()).state.program,'inactive');
 const audit=(mode,target='',offset=0,session=undefined)=>readMySmashAdminInventory(ctx({mode,target,offset},session));
 assert.equal((await audit('member')).rows.length,0);await assert.rejects(audit('member','',0,other),/forbidden/);
 const add=sql.prepare('INSERT INTO app_smash_cards VALUES(?,?,NULL,1)'),content=sql.prepare('INSERT INTO app_smash_card_content VALUES(?,?,?)');
 for(const [r,n] of [['N',24],['R',12]])for(let i=0;i<n;i++){const id=r+'-'+i;add.run(id,r);content.run(id,'架空'+id,'art-'+id);}
 await change('lr',{name:'全力代表ハラ',artKey:'LR-ART-INITIAL'});
 const formal=await change('formal',{memberId:'M-A',enabled:true});
 await change('start');
 assert.equal((await read()).state.drawState,'paused');
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'resume'})),/gacha_stopped/);
 await saveMySmashProfile(ctx({operationId:randomUUID(),expectedVersion:0,consent:'accepted',ownerEnabled:true,displayName:'架空',sampleId:'S01'}));
 assert.equal((await read()).state.poolReady,1);await change('resume');assert.equal((await read()).state.drawState,'running');
 lost=true;const grant=await change('grant',{memberId:'M-A',amount:3,reason:'架空テスト'});
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').balance,8);
 const history=await audit('history','M-A');assert.equal(history.rows.find(x=>x.kind==='manual').reason,'架空テスト');assert.equal(history.rows.find(x=>x.kind==='manual').delta,3);assert.equal(history.rows.find(x=>x.kind==='manual').actor,'架空開発者');
 sql.exec("INSERT INTO app_smash_inventory VALUES('M-A','N-0',3),('M-B','N-0',1),('M-B','R-0',2)");
 const inv=await audit('member','M-A');assert.equal(inv.rows.length,1);assert.equal(inv.rows[0].quantity,3);assert.equal(inv.rows[0].memberName,'架空開発者');assert.equal((await audit('card','N-0')).rows.length,2);assert.equal((await audit('member','M-B')).rows.length,2);assert.equal((await audit('card','R-0')).rows[0].quantity,2);
 assert.equal((await audit('card','',50)).choices,null);assert.doesNotMatch(JSON.stringify(inv),/line_user_id|U[a-f0-9]{32}/);
 await assert.rejects(audit('bad'),/invalid_input/);await assert.rejects(audit('member','',10001),/invalid_input/);
 assert.equal((await lookupMySmashAdmin(ctx({operationId:grant.operationId}))).found,true);
 const cancel={operationId:randomUUID(),expectedVersion:ver,action:'pause'};
 assert.equal((await lookupMySmashAdmin(ctx({operationId:cancel.operationId,cancel:true}))).result.cancelled,true);
 await assert.rejects(changeMySmashAdmin(ctx(cancel)),/conflict/);
 rollback=true;await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'grant',memberId:'M-A',amount:9,reason:'rollback'})),/result_unknown/);rollback=false;
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').balance,8);
 // Developer editing must preserve owner choice, eligibility and tickets.
 await assert.rejects(changeMySmashAdmin({...ctx({operationId:randomUUID(),expectedVersion:ver,action:'publication',scope:'all',memberIds:[]}),mySmashValidationOnly:true}),/forbidden/);
 await assert.rejects(changeMySmashAdmin({...ctx({operationId:randomUUID(),expectedVersion:ver,action:'retire',confirm:'retire'}),mySmashValidationOnly:true}),/forbidden/);
 await change('publication',{scope:'all',memberIds:[]});
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'editProfile',memberId:'M-B',profileVersion:1,name:'架空修正',sampleId:'S02',imageAction:'keep'})),/forbidden/);
 await saveMySmashProfile(ctx({operationId:randomUUID(),expectedVersion:0,consent:'accepted',ownerEnabled:false,displayName:'架空本人',sampleId:'S01'},other));
 const edit={memberId:'M-B',profileVersion:1,name:'架空修正',sampleId:'S02',imageAction:'upload',jpegBase64:require('./check-my-smash-image.cjs').sample};await change('editProfile',edit);
 let edited=(await read()).members.find(x=>x.memberId==='M-B');assert.equal(edited.cardName,'架空修正');assert.equal(edited.ownerEnabled,false);assert.equal(edited.consent,'accepted');assert.equal(edited.hasImage,true);assert.equal(edited.balance,0);assert.equal(edited.profileVersion,2);
 assert.doesNotMatch(sql.prepare("SELECT before_json FROM app_smash_admin_operations WHERE kind='editProfile'").get().before_json,/jpegBase64|\/9j\//);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'editProfile',...edit})),/conflict/);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'editProfile',memberId:'M-B',profileVersion:2,name:'架空改名',sampleId:'S03',imageAction:'sample',consent:'accepted'})),/invalid_input/);
 await change('editProfile',{memberId:'M-B',profileVersion:2,name:'架空再修正',sampleId:'S03',imageAction:'sample'});assert.equal((await read()).members.find(x=>x.memberId==='M-B').hasImage,false);
 await saveMySmashProfile(ctx({operationId:randomUUID(),expectedVersion:3,consent:'withdrawn',ownerEnabled:false,displayName:'架空再修正',sampleId:'S03'},other));
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'editProfile',memberId:'M-B',profileVersion:4,name:'拒否',sampleId:'S03',imageAction:'keep'})),/forbidden/);
 assert.equal((await read()).members.find(x=>x.memberId==='M-B').cardName,null);
 const unified=(body,session)=>({...ctx(body,session),mySmashManagedEnabled:true});
 // Old committed designation is replayable; new designation and admin re-enable are retired.
 assert.deepEqual(await changeMySmashAdmin(unified(formal)),(await lookupMySmashAdmin(ctx({operationId:formal.operationId}))).result);
 await assert.rejects(changeMySmashAdmin(unified({operationId:randomUUID(),expectedVersion:ver,action:'formal',memberId:'M-A',enabled:false})),/forbidden/);
 const legacyStop=await change('stop',{memberId:'M-A',enabled:true,profileVersion:1});assert.equal((await read()).state.drawState,'paused');
 assert.equal((await readMySmashAdmin(unified({}))).members.find(x=>x.memberId==='M-A').ownerEnabled,false);
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'grant',memberId:'M-A',amount:1,reason:'拒否'})),/result_unknown/);
 await assert.rejects(changeMySmashAdmin(unified({operationId:randomUUID(),expectedVersion:ver,action:'stop',memberId:'M-A',enabled:false,profileVersion:2})),/forbidden/);
 const on={operationId:randomUUID(),expectedVersion:2,consent:'accepted',ownerEnabled:true,displayName:'架空',sampleId:'S01'};
 await assert.rejects(saveMySmashProfile(unified(on)),/forbidden/);
 const resume={...on,resumeStopped:true};
 assert.equal((await saveMySmashProfile(unified(resume))).awarded,0);
 assert.equal((await saveMySmashProfile(unified(resume))).awarded,0);
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').ownerEnabled,true);
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').developerStopped,false);
 const off={operationId:randomUUID(),expectedVersion:ver,action:'stop',memberId:'M-A',enabled:true,profileVersion:3};
 const stopped=await changeMySmashAdmin(unified(off));ver++;
 assert.deepEqual(await changeMySmashAdmin(unified(off)),stopped);
 const after=(await read()).members.find(x=>x.memberId==='M-A');
 assert.equal(after.ownerEnabled,false);assert.equal(after.developerStopped,false);assert.equal(after.balance,8);
 assert.equal((await read()).state.drawState,'paused');
 assert.equal(sql.prepare("SELECT eligible FROM app_smash_eligibility_events WHERE member_id='M-A' ORDER BY revision DESC LIMIT 1").get().eligible,0);
 assert.equal((await saveMySmashProfile(unified({...on,operationId:randomUUID(),expectedVersion:4}))).awarded,0);
 assert.equal((await read()).members.find(x=>x.memberId==='M-A').balance,8);
 await change('resume');
 await change('publication',{scope:'limited',memberIds:['M-B']});assert.equal((await read()).members.find(x=>x.memberId==='M-B').limited,true);
 await change('retire',{confirm:'retire'});assert.equal((await read()).state.program,'retired');assert.equal((await read()).state.drawState,'paused');
 await assert.rejects(changeMySmashAdmin(ctx({operationId:randomUUID(),expectedVersion:ver,action:'start'})),/conflict/);
 assert.throws(()=>sql.exec("DELETE FROM app_smash_admin_operations"),/IMMUTABLE/);
 console.log('My Smash admin candidate: real authority, explicit start/retire, sticky stop/restart, formal designation, manual credit replay, lost reply/rollback, scope PASS (SQLite only)');
 }finally{sql.close();}

 // Exact empty-production-like catalog case, using original build-verified image bytes.
 await checkNrReceiptScalar();
 await checkInitialNrCatalog();
};
async function checkInitialNrCatalog(){
 const {readMySmashAdmin,changeMySmashAdmin,lookupMySmashAdmin}=await import('../d1-staging/app-native/my-smash-admin.mjs');
 const {NR_CATALOG}=await import('../d1-staging/app-native/my-smash-nr-catalog-v2.mjs');
 const {refreshedCatalogMatches}=require('../scripts/my-smash-nr-witness.cjs');
 const assets=require('../scripts/my-smash-nr-art.cjs').loadNrArt(path.resolve(__dirname,'..'));
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 try{
 for(const p of ['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/app-native/my-smash-candidate.sql','d1-staging/app-native/developer-candidate.sql','d1-staging/app-native/my-smash-publication-candidate.sql','d1-staging/app-native/my-smash-store-candidate.sql','d1-staging/app-native/my-smash-image-candidate.sql','d1-staging/app-native/my-smash-managed-card-candidate.sql'])sql.exec(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
 const sub='U'+'a'.repeat(32);
 sql.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('M-A','架空開発者',?,1,1)").run(sub);
 sql.prepare("INSERT INTO app_developer_accounts VALUES('M-A',?,1,1)").run('a'.repeat(64));
 sql.exec("INSERT INTO app_smash_profiles VALUES('M-A','accepted',1,0,'架空本人','S01',1); INSERT INTO app_smash_cards VALUES('SR-EXIST','SR','M-A',1),('UR-EXIST','UR','M-A',1),('LR-EXIST','LR',NULL,1); INSERT INTO app_smash_card_content VALUES('LR-EXIST','架空LR','LR-ART-INITIAL'); INSERT INTO app_smash_inventory VALUES('M-A','SR-EXIST',2);");
 let lost=false,rollback=false;
 const db={prepare(s){const bind=(...v)=>({s,v,first:async()=>sql.prepare(s).get(...v)||null});return {...bind(),bind};},async batch(ss){sql.exec('BEGIN');let out;try{out=ss.map(({s,v})=>{if(rollback&&s.startsWith('INSERT INTO app_smash_card_content'))throw Error('fixture failure');const st=sql.prepare(s);return {success:true,results:st.columns().length?st.all(...v):(st.run(...v),[])};});sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lost&&ss.some(x=>x.s.startsWith('INSERT INTO app_smash_admin_operations('))){lost=false;throw Error('lost response');}return out;}};
 const ctx=(body,session={source:'liff',sub,memberBinding:'M-A'})=>({db,session,body,mySmashImageEnabled:true,mySmashManagedEnabled:true,mySmashNrRefreshAssets:assets,auditHmacKey:'b'.repeat(64),now:new Date('2026-12-09T00:00:00Z')});
 const read=()=>readMySmashAdmin(ctx({}));
 const b={action:'nrCatalogRefresh',operationId:randomUUID(),expectedVersion:1,expectedDrawVersion:1,initialization:true};
 const rows=()=>sql.prepare("SELECT c.card_id,c.rarity,c.owner_member_id,c.enabled,f.display_name,f.art_key FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) WHERE c.rarity IN ('N','R') ORDER BY c.card_id").all();
 const preserved=()=>JSON.stringify({cards:sql.prepare("SELECT * FROM app_smash_cards WHERE rarity NOT IN ('N','R') ORDER BY card_id").all(),content:sql.prepare("SELECT * FROM app_smash_card_content WHERE card_id='LR-EXIST'").all(),profiles:sql.prepare('SELECT * FROM app_smash_profiles').all(),inventory:sql.prepare('SELECT * FROM app_smash_inventory').all(),tickets:sql.prepare('SELECT * FROM app_smash_ticket_journal').all(),program:sql.prepare('SELECT * FROM app_smash_ticket_program').all(),epoch:sql.prepare('SELECT * FROM app_smash_program_epoch').all(),draw:sql.prepare('SELECT * FROM app_smash_draw_control').all()});
 const before=preserved();
 assert.deepEqual((await read()).nrRefresh,{ready:true,reason:'initialize',initialization:true});
 await assert.rejects(changeMySmashAdmin({...ctx(b),mySmashNrRefreshAssets:null}),/forbidden/);
 await assert.rejects(changeMySmashAdmin(ctx(b,{source:'liff',sub:'U'+'b'.repeat(32),memberBinding:'M-A'})),/forbidden/);
 const {initialization,...legacy}=b;await assert.rejects(changeMySmashAdmin(ctx(legacy)),/conflict/);
 await assert.rejects(changeMySmashAdmin(ctx({...b,expectedVersion:2})),/conflict/);
 sql.exec("INSERT INTO app_smash_cards VALUES('N-01','N',NULL,0)");
 assert.equal((await read()).nrRefresh.ready,false);await assert.rejects(changeMySmashAdmin(ctx(b)),/conflict/);
 sql.exec("DELETE FROM app_smash_cards WHERE card_id='N-01'; UPDATE app_smash_ticket_program SET state='active'");
 assert.equal((await read()).nrRefresh.ready,false);await assert.rejects(changeMySmashAdmin(ctx(b)),/conflict/);
 sql.exec("UPDATE app_smash_ticket_program SET state='inactive'");
 rollback=true;await assert.rejects(changeMySmashAdmin(ctx(b)),/result_unknown/);rollback=false;
 assert.equal(rows().length,0);assert.equal(preserved(),before);
 assert.equal((await lookupMySmashAdmin(ctx({operationId:b.operationId}))).found,false);
 lost=true;const result=await changeMySmashAdmin(ctx(b));
 assert.equal(result.initialization,true);assert.equal(result.N,50);assert.equal(result.R,30);
 assert.equal(preserved(),before);assert.equal(rows().length,80);
 assert.deepEqual(await changeMySmashAdmin(ctx(b)),result);
 assert.deepEqual((await lookupMySmashAdmin(ctx({operationId:b.operationId}))).result,result);
 const state=await read();assert.equal(state.state.nrVersion,2);assert.equal(state.state.program,'inactive');assert.equal(state.state.drawState,'paused');assert.equal(state.pools.N,50);assert.equal(state.pools.R,30);
 assert.deepEqual(state.nrRefresh,{ready:false,reason:'applied'});
 await assert.rejects(changeMySmashAdmin(ctx({...b,operationId:randomUUID(),expectedVersion:2})),/conflict/);
 const audit=sql.prepare("SELECT operation_id,kind,before_json,after_json,response_json FROM app_smash_admin_operations WHERE kind='nrCatalogRefresh'").all();
 assert.equal(audit.length,1);assert.deepEqual(JSON.parse(audit[0].before_json).rows,[]);
 assert.equal(refreshedCatalogMatches(rows(),audit,()=>{throw Error('no legacy history');},NR_CATALOG,assets),true);
 const bad={...audit[0],before_json:JSON.stringify({...JSON.parse(audit[0].before_json),initialization:false})};
 assert.equal(refreshedCatalogMatches(rows(),[bad],()=>true,NR_CATALOG,assets),false);
 // The existing explicit start is now allowed; initialization itself issued no tickets.
 const start=await changeMySmashAdmin(ctx({action:'start',operationId:randomUUID(),expectedVersion:2}));assert.equal(start.version,3);assert.equal((await read()).state.program,'active');assert.equal((await read()).state.drawState,'paused');
 console.log('Empty N/R catalog initialization: complete 80, explicit mode, authority/flag, partial/active denial, rollback, lost reply/replay, immutable true initial receipt and existing program start PASS (SQLite only)');
 }finally{sql.close();}
}

// #745: retain the former CASE short-circuit, even on deliberately malformed
// fictional receipt rows that cannot be inserted into the normal checked table.
async function checkNrReceiptScalar(){
 const {nrCatalogReceiptCountSql,nrCatalogVersionSql}=await import('../d1-staging/app-native/my-smash-nr-catalog-state.mjs');
 const d=new DatabaseSync(':memory:');try{
 d.exec('CREATE TABLE app_smash_admin_operations(kind TEXT,response_json TEXT,after_json TEXT)');
 const add=d.prepare('INSERT INTO app_smash_admin_operations VALUES(?,?,?)');
 const valid={action:'nrCatalogRefresh',N:50,R:30},good={catalog:Array(80).fill(0),drawState:'paused'};
 const legacy="(CASE WHEN "+nrCatalogReceiptCountSql+"=0 THEN 1 WHEN "+nrCatalogReceiptCountSql+"=1 AND EXISTS(SELECT 1 FROM app_smash_admin_operations o WHERE o.kind='nrCatalogRefresh' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND json_extract(o.response_json,'$.action')='nrCatalogRefresh' AND json_extract(o.response_json,'$.N')=50 AND json_extract(o.response_json,'$.R')=30 AND json_type(o.after_json,'$.catalog')='array' AND json_array_length(o.after_json,'$.catalog')=80 AND json_extract(o.after_json,'$.drawState')='paused') THEN 2 ELSE 0 END)";
 const row=(r=valid,a=good,kind='nrCatalogRefresh')=>[kind,typeof r==='object'&&r!==null?JSON.stringify(r):r,typeof a==='object'&&a!==null?JSON.stringify(a):a];
 const v=row(),broken=row(valid,'{"broken"'),badResp=row('{bad',good),wrong=row({action:'wrong',N:50,R:30},'{bad'),c=row({...valid,cancelled:1},'{bad');
 const cases=[[],[v],[broken],[v,broken],[broken,v],[broken,broken],[v,v],[wrong],[wrong,v],[c],[c,v],[badResp],[row(valid,null)],[row(valid,{...good,drawState:'running'})],[row({...valid,N:'50'})],[row({...valid,cancelled:'0'})],[row(valid,{...good,catalog:Array(79).fill(0)})],[row(valid,{...good,catalog:{length:80}})],[row({...valid,cancelled:null})],[row(valid,good,'managedSr')]];
 const get=s=>{try{return d.prepare('SELECT '+s+' AS v').get().v;}catch(e){return 'ERROR:'+e.message;}};
 for(let i=0;i<cases.length;i++){d.exec('DELETE FROM app_smash_admin_operations');for(const x of cases[i])add.run(...x);assert.equal(get(nrCatalogVersionSql),get(legacy),'receipt shape '+i);}
 console.log('NR catalog receipt scalar: 20 exact old/new cases, malformed-after duplicate short circuit PASS');
 }finally{d.close();}
}
