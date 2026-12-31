'use strict';
// #1309 offline actual-source auth primitive regression. SQLite and
// mocked LINE only; full stage/production generator and Worker tests remain required.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto'),{DatabaseSync}=require('node:sqlite'),{pathToFileURL}=require('url');
const os=require('os'),root=path.resolve(__dirname,'..'),source=path.join(root,'d1-staging/app-native');
const read=(p)=>fs.readFileSync(p,'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-auth-1309-'));
const s=read(path.join(source,'auth-bff.mjs'));
const part=(a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i,'source drift: '+a);return s.slice(i,j)};
for(const f of ['long-session.mjs','liff-identity.mjs'])fs.copyFileSync(path.join(source,f),path.join(temp,f));
fs.writeFileSync(path.join(temp,'local-session-extract.mjs'),[
 "import {touchLongSession,longSessionFence,planLongIssue,commitLongIssue,readTouchedLongSession,entrySessionFingerprint,prepareEntrySessionTouch,verifyEntrySessionPost,IDLE,MAX} from './long-session.mjs';",
 part("const P=","function config(env,request){"),
 part("async function key(c){","async function provider(fetchImpl,path,params){"),
 "import {verifyLiffIdentity} from './liff-identity.mjs'; const queueMemberFriendship=async()=>{};",
 part("async function startLiff(req,c,clock","async function entryRequestProof(req){"),
 part("async function entryRequestProof(req){","const memberRoutes="),
 part("function entryUploadBeginDb(c,s,role,clock,requestProof){","async function dispatchEntryBff("),
 "function prepareEntryRole(db,s){return db.prepare(\"SELECT is_admin FROM members WHERE member_id=? AND line_user_id=? AND active=1\").bind(s.memberBinding,s.sub)}",
 "export {session,encrypt,digest,csrfFor,sessionBoundDb,startLiff,exchangeLiff,entryRequestProof,entryUploadBeginDb,verifyEntrySessionPost};"
].join('\n'));
const H=x=>crypto.createHash('sha256').update(x).digest('hex'),fp=(key,sub)=>crypto.createHmac('sha256',key).update('zs-app-session-window-v1:'+sub).digest('hex');
const epoch=1798680000,raw='a'.repeat(43),browser='b'.repeat(43),sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32),
 sh=H(raw),bh=H(browser),keyHex='b'.repeat(64),auditKey='c'.repeat(64),csrf=crypto.createHash('sha256').update('zs-app-csrf-v1:'+raw).digest('base64url');
const req=(cookieRaw=raw,cookieBrowser=browser,token=csrf)=>new Request('https://fictional.invalid/d1-app/v1/auth/session',{headers:{cookie:'__Host-zs_app_session='+cookieRaw+'; __Host-zs_app_browser='+cookieBrowser,'x-csrf-token':token}});
const schema=read(path.join(source,'auth-schema-candidate.sql'))+read(path.join(source,'liff-auth-schema-candidate.sql'))+read(path.join(source,'long-session-candidate.sql'))+`
CREATE TABLE members(member_id TEXT PRIMARY KEY NOT NULL,display_name TEXT NOT NULL,line_user_id TEXT NOT NULL UNIQUE,active INTEGER NOT NULL CHECK(active IN(0,1)),is_admin INTEGER NOT NULL CHECK(is_admin IN(0,1)),name_kana TEXT NOT NULL DEFAULT '');
ALTER TABLE app_auth_sessions ADD COLUMN member_binding TEXT NOT NULL DEFAULT '!legacy';
ALTER TABLE app_liff_sessions ADD COLUMN member_binding TEXT NOT NULL DEFAULT '!legacy';
INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('A','fiction','${sub}',1,1),('B','fiction','${other}',1,0);
`;
async function setup(w,mode='liff-long'){
 const sql=new DatabaseSync(':memory:');sql.exec(schema);let calls=0,reads=0,writes=0,now=epoch,hook=null,batchHook=null,freshHook=null,freshReads=0,freshFires=0,touchFires=0;
 const db={prepare(q){const bound=(...v)=>({q,read:sql.prepare(q).columns().length>0,async first(){calls++;reads++;if(q.includes('w.last_used_at=? AND w.subject_fingerprint=?')){freshReads++;if(freshHook){const f=freshHook;freshHook=null;freshFires++;await f()}if(hook){const f=hook;hook=null;touchFires++;f()}}return sql.prepare(q).get(...v)??null},async all(){reads++;return {success:true,results:sql.prepare(q).all(...v)}},async run(){calls++;writes++;if(hook&&q.startsWith('UPDATE app_session_windows SET last_used_at=')){const f=hook;hook=null;touchFires++;f()}return {success:true,results:[],meta:{changes:Number(sql.prepare(q).run(...v).changes)}}}});return {...bound(),bind:bound}},async batch(ss){calls++;if(batchHook){const f=batchHook;batchHook=null;f()}sql.exec('BEGIN IMMEDIATE');try{const out=[];for(const s of ss){if(s.read)out.push(await s.all());else{out.push(await s.run());calls--}}sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
 const c={db,keyHex,auditKey,requestCrypto:{},longSessionEnabled:mode.endsWith('long'),membersEnabled:true,liffId:'fixture',clientId:'1234567890',origin:'https://fictional.invalid',url:new URL('https://fictional.invalid/d1-app/v1/auth/liff/challenge')};
 const cipher=await w.encrypt(c,sub,'session:'+sh+':'+bh),ciphertext=cipher.iv+'.'+cipher.ciphertext;
 sql.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(bh,epoch+3e6);
 const oidc=mode.startsWith('oidc'),table=oidc?'app_auth_sessions':'app_liff_sessions';
 if(oidc){sql.prepare("INSERT INTO app_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)").run('1'.repeat(64),bh,'2'.repeat(64),'fiction','fiction',epoch+900);
 sql.prepare("INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?)").run(sh,'1'.repeat(64),bh,ciphertext,H(csrf),epoch+900,'A')}
 else {sql.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run('1'.repeat(64),bh,epoch+900);
 sql.prepare("INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)").run(sh,'1'.repeat(64),bh,'2'.repeat(64),ciphertext,H(csrf),epoch+900,'A')}
 if(c.longSessionEnabled)sql.prepare('INSERT INTO app_session_windows VALUES(?,?,?,?,?,?)').run(bh,sh,oidc?'oidc':'liff',fp(auditKey,sub),epoch-100,epoch-10);
 const snapshot=()=>({calls,reads,writes});
 return {sql,c,table,snapshot,clock:()=>new Date(now*1000),advance:n=>now+=n,setHook:f=>hook=f,setBatchHook:f=>batchHook=f,setFreshHook:f=>freshHook=f,counters:()=>({freshReads,freshFires,touchFires})};
}
const mutations=[
 ['repeat',()=>{}],['csrf-header',()=>{},()=>req(raw,browser,'x')],['csrf-hash',x=>x.sql.prepare('UPDATE '+x.table+' SET csrf_hash=?').run('f'.repeat(64))],
 ['ciphertext-invalid',x=>x.sql.prepare('UPDATE '+x.table+" SET subject_ciphertext='bad.bad'").run()],
 ['ciphertext-same-reencrypted',async(x,w)=>{const e=await w.encrypt(x.c,sub,'session:'+sh+':'+bh);x.sql.prepare('UPDATE '+x.table+' SET subject_ciphertext=?').run(e.iv+'.'+e.ciphertext)}],
 ['ciphertext-other',async(x,w)=>{const e=await w.encrypt(x.c,other,'session:'+sh+':'+bh);x.sql.prepare('UPDATE '+x.table+' SET subject_ciphertext=?').run(e.iv+'.'+e.ciphertext)}],
 ['session-revoked',x=>x.sql.prepare('UPDATE '+x.table+' SET revoked_at=?').run(epoch)],
 ['browser-revoked',x=>x.sql.prepare('UPDATE app_auth_browsers SET revoked_at=?').run(epoch)],
 ['binding-legacy',x=>x.sql.prepare('UPDATE '+x.table+" SET member_binding='!legacy'").run()],
 ['binding-other',x=>x.sql.prepare('UPDATE '+x.table+" SET member_binding='B'").run()],
 ['member-remapped',x=>x.sql.prepare("UPDATE members SET line_user_id=? WHERE member_id='A'").run('U'+'c'.repeat(32))],
 ['approved-empty',x=>x.sql.prepare('UPDATE '+x.table+" SET member_binding=''").run(),null,true],
 ['unapproved-empty',x=>x.sql.prepare('UPDATE '+x.table+" SET member_binding=''").run()],
 ['raw-cookie-changed',()=>{},()=>req('z'.repeat(43),browser)],
 ['browser-cookie-changed',()=>{},()=>req(raw,'z'.repeat(43))],
 ['key-changed',x=>x.c.keyHex='f'.repeat(64)],
 ['audit-key-changed',x=>x.c.auditKey='f'.repeat(64)],
 ['new-request-context',x=>{x.c.requestCrypto={}}],
 ['time-passed',x=>x.advance(901)],
 ['role-changed',x=>x.sql.exec("UPDATE members SET is_admin=0 WHERE member_id='A'")],
 ['window-idle',x=>x.advance(604801)],
 ['window-absolute',x=>x.advance(2592000)],
 ['window-fingerprint',x=>x.sql.prepare('UPDATE app_session_windows SET subject_fingerprint=?').run('f'.repeat(64))],
 ['window-source',x=>x.sql.exec("UPDATE app_session_windows SET source=CASE source WHEN 'liff' THEN 'oidc' ELSE 'liff' END")],
 ['window-future',x=>x.sql.prepare('UPDATE app_session_windows SET last_used_at=?').run(epoch+60)],
 ['race-revocation',x=>x.setHook(()=>x.sql.prepare('UPDATE '+x.table+' SET revoked_at=?').run(epoch))],
 ['race-member',x=>x.setHook(()=>x.sql.prepare("UPDATE members SET line_user_id=? WHERE member_id='A'").run('U'+'c'.repeat(32)))],
 ['race-window-rotation',x=>x.setHook(()=>x.sql.prepare('UPDATE app_session_windows SET session_hash=?').run('f'.repeat(64)))]
];
async function check(w,mode,test){
 const x=await setup(w,mode);try{
  await w.session(req(),x.c,x.clock,true);const before=x.snapshot();
  await test[1](x,w);let result;
  try{const s=await w.session(test[2]?.()??req(),x.c,x.clock,true,test[3]??false);result={ok:true,source:s.source,memberBinding:s.memberBinding,expiresAt:s.expiresAt,subIsExpected:s.sub===sub}}
  catch(e){result={ok:false,status:e.status,code:e.code}}
  if(test[0].startsWith('race-'))assert.equal(x.counters().touchFires,1,test[0]+' hook must fire');
  return {result,delta:Object.fromEntries(Object.entries(x.snapshot()).map(([k,v])=>[k,v-before[k]])),last:x.sql.prepare('SELECT last_used_at FROM app_session_windows').get()?.last_used_at??null};
 }finally{x.sql.close()}
}
function bodyReq(body,bc){
 return new Request('https://fictional.invalid/d1-app/v1/auth/liff/exchange',{method:'POST',headers:{origin:'https://fictional.invalid','sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json',...(bc?{cookie:bc}:{})},body:JSON.stringify(body)});
}
const cookie=(r,n)=>r.headers.getSetCookie().find(x=>x.startsWith(n+'='))?.split(';')[0];
const fakeFetch=(fault='')=>async (u,o)=>{
 const url=new URL(u),isId=o.method==='POST',isProfile=url.pathname==='/v2/profile';
 if(fault==='provider-error')return new Response('{}',{status:500});
 if(isId)return Response.json({iss:'https://access.line.me',aud:fault==='wrong-channel'?'9999999999':'1234567890',sub,iat:epoch-1,exp:epoch+900});
 if(isProfile)return Response.json({userId:fault==='wrong-subject'?other:sub});
 return Response.json({client_id:'1234567890',expires_in:900,scope:'profile'});
};
async function issue(w,mode,fault){
 const x=await setup(w,mode);
 try{
 const existing=fault!=='fresh'&&fault!=='other-browser-token';
 const ctx=()=>({...x.c,requestCrypto:{}});
 const c1=ctx(),ch=await w.startLiff(bodyReq({},existing?'__Host-zs_app_browser='+browser:null),c1,x.clock),challenge=(await ch.json()).data.challenge,bc=cookie(ch,'__Host-zs_app_browser');
 assert.equal(ch.status,200);
 const creds={challenge,idToken:'aaa.bbb.ccc',accessToken:'fictional-access-token-000000'};
 if(fault==='other-browser-token'){
  const h=crypto.createHmac('sha256',auditKey).update('zs-liff-access-v1:'+creds.accessToken).digest('hex');
  x.sql.prepare('UPDATE app_liff_sessions SET access_hash=?').run(h);
 }
 if(fault==='window-race')x.setBatchHook(()=>x.sql.prepare('UPDATE app_session_windows SET last_used_at=?').run(epoch-5));
 if(fault==='browser-race')x.setBatchHook(()=>x.sql.prepare('UPDATE app_auth_browsers SET revoked_at=? WHERE browser_hash=?').run(epoch,bh));
 const before=x.snapshot();let success=false,status=null,staleRefused=false;
 try{const r=await w.exchangeLiff(bodyReq(creds,bc),ctx(),x.clock,fakeFetch(fault),{},null,null);success=r.status===200;status=r.status;
 const sc=cookie(r,'__Host-zs_app_session');if(success){
 const check=await w.session(new Request('https://fictional.invalid',{headers:{cookie:bc+'; '+sc}}),ctx(),x.clock,false);
 assert.equal(check.sub,sub);assert.equal(check.memberBinding,'A');
 if(existing){try{await w.session(req(),ctx(),x.clock,false)}catch{staleRefused=true}}
 if(fault==='replay'){try{await w.exchangeLiff(bodyReq(creds,bc),ctx(),x.clock,fakeFetch(),{},null,null);assert.fail('replay allowed')}catch(e){assert.equal(e.status,401)}}
 }}
 catch(e){status=e.status??0;if(!e.status)throw e;}
 return {success,status,staleRefused,completed:x.sql.prepare('SELECT count(*) n FROM app_liff_challenges WHERE completed_at IS NOT NULL').get().n,windows:x.sql.prepare('SELECT started_at,last_used_at,source,session_hash=? AS original FROM app_session_windows ORDER BY started_at,source').all(sh),calls:x.snapshot().calls-before.calls};
 }finally{x.sql.close()}
}
(async()=>{
 const w=await import(pathToFileURL(path.join(temp,'local-session-extract.mjs')).href);let n=0;
 const alwaysOk=new Set(['repeat','ciphertext-same-reencrypted','approved-empty','role-changed','new-request-context']);
 for(const mode of ['liff-long','oidc-long','liff-short','oidc-short'])for(const test of mutations){
 if(mode.endsWith('short')&&(/^(window|race)/).test(test[0]))continue;
 const r=await check(w,mode,test),ok=alwaysOk.has(test[0])||test[0]==='time-passed'&&mode.endsWith('long')||test[0]==='audit-key-changed'&&mode.endsWith('short');
 assert.equal(r.result.ok,ok,mode+' '+test[0]);
 if(!ok)assert.ok([401,403].includes(r.result.status),mode+' '+test[0]);
 if(test[0]==='repeat')assert.deepEqual(r.delta,mode.endsWith('long')?{calls:1,reads:1,writes:0}:{calls:2,reads:2,writes:0});
 n++;
 }
 const x=await setup(w,'liff-short');try{
 const e=await w.encrypt(x.c,sub,'session:'+sh+':'+bh);
 x.sql.prepare("INSERT INTO app_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)").run('4'.repeat(64),bh,'5'.repeat(64),'fiction','fiction',epoch+900);
 x.sql.prepare("INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?)").run(sh,'4'.repeat(64),bh,e.iv+'.'+e.ciphertext,H(csrf),epoch+900,'A');
 assert.equal((await w.session(req(),x.c,x.clock,true)).source,'oidc');
 x.sql.prepare('UPDATE app_auth_sessions SET csrf_hash=?').run('f'.repeat(64));
 await assert.rejects(()=>w.session(req(),x.c,x.clock,true),e=>e.status===401);
 x.sql.prepare('UPDATE app_auth_sessions SET revoked_at=?').run(epoch);
 assert.equal((await w.session(req(),x.c,x.clock,true)).source,'liff');
 }finally{x.sql.close()}
 for(const fault of ['revoked','binding','window']){
 const y=await setup(w);try{
 y.sql.exec('CREATE TABLE business_stub(id TEXT PRIMARY KEY)');
 const actor=await w.session(req(),y.c,y.clock,true),bound=w.sessionBoundDb(y.c,actor,y.clock);
 if(fault==='revoked')y.sql.prepare('UPDATE app_liff_sessions SET revoked_at=?').run(epoch);
 if(fault==='binding')y.sql.exec("UPDATE app_liff_sessions SET member_binding='B'");
 if(fault==='window')y.sql.exec("UPDATE app_session_windows SET source='oidc'");
 await assert.rejects(()=>bound.batch([bound.prepare("INSERT INTO business_stub VALUES('fiction')").bind()]));
 assert.equal(y.sql.prepare('SELECT count(*) n FROM business_stub').get().n,0);
 }finally{y.sql.close()}
 }
 // Revalidate from the primary row immediately before the fresh SELECT, not
 // the earlier authorization snapshot. Each hook must physically execute.
 const freshFaults=[
 ['session-revoked',x=>x.sql.prepare('UPDATE '+x.table+' SET revoked_at=?').run(epoch),false],
 ['browser-revoked',x=>x.sql.prepare('UPDATE app_auth_browsers SET revoked_at=?').run(epoch),false],
 ['member-remapped',x=>x.sql.prepare("UPDATE members SET line_user_id=? WHERE member_id='A'").run('U'+'c'.repeat(32)),false],
 ['binding-changed',x=>x.sql.prepare('UPDATE '+x.table+" SET member_binding='B'").run(),false],
 ['window-rotated',x=>x.sql.prepare('UPDATE app_session_windows SET session_hash=?').run('f'.repeat(64)),false],
 ['window-source',x=>x.sql.exec("UPDATE app_session_windows SET source=CASE source WHEN 'liff' THEN 'oidc' ELSE 'liff' END"),false],
 ['fingerprint-changed',x=>x.sql.prepare('UPDATE app_session_windows SET subject_fingerprint=?').run('f'.repeat(64)),false],
 ['csrf-changed',x=>x.sql.prepare('UPDATE '+x.table+' SET csrf_hash=?').run('f'.repeat(64)),false],
 ['cipher-invalid',x=>x.sql.exec('UPDATE '+x.table+" SET subject_ciphertext='bad.bad'"),false],
 ['cipher-valid-reencrypt',async x=>{const e=await w.encrypt(x.c,sub,'session:'+sh+':'+bh);x.sql.prepare('UPDATE '+x.table+' SET subject_ciphertext=?').run(e.iv+'.'+e.ciphertext)},true],
 ['browser-expiry',x=>x.sql.prepare('UPDATE app_auth_browsers SET expires_at=?').run(epoch),false],
 ['window-future',x=>x.sql.prepare('UPDATE app_session_windows SET last_used_at=?').run(epoch+60),false],
 ['role-changed',x=>x.sql.exec("UPDATE members SET is_admin=0 WHERE member_id='A'"),true],
 ['read-error',()=>{throw Error('fictional primary read failed')},false]
 ];
 let freshCases=0;
 for(const mode of ['liff-long','oidc-long'])for(const [name,mutate,allowed] of freshFaults){
  const z=await setup(w,mode);try{
   await w.session(req(),z.c,z.clock,true);
   const initial=z.snapshot();z.setFreshHook(()=>mutate(z));
   let actor=null,err=null;try{actor=await w.session(req(),z.c,z.clock,true)}catch(e){err=e}
   assert.equal(z.counters().freshFires,1,name+' hook did not run');
   assert.equal(!!actor,allowed,name);
   if(name==='read-error'){assert.match(err.message,/fictional primary read failed/);assert.equal(z.snapshot().writes,initial.writes);assert.equal(z.snapshot().calls,initial.calls+1)}
   if(name==='role-changed'){assert.equal(z.sql.prepare("SELECT is_admin FROM members WHERE member_id='A'").get().is_admin,0);assert.equal(Object.hasOwn(actor,'role'),false)}
   if(name==='cipher-valid-reencrypt')assert.equal(z.snapshot().writes,initial.writes+1,'cipher change must force fresh decrypt/touch');
   freshCases++;
  }finally{z.sql.close()}
 }
 for(const mode of ['liff-long','oidc-long']){
  const z=await setup(w,mode);try{
   await w.session(req(),z.c,z.clock,true);const initial=z.snapshot();z.advance(1);
   const actor=await w.session(req(),z.c,z.clock,true);assert.equal(actor.memberBinding,'A');
   assert.equal(z.counters().freshReads,0);assert.equal(z.snapshot().writes,initial.writes+1);
   assert.equal(z.sql.prepare('SELECT last_used_at FROM app_session_windows').get().last_used_at,epoch+1);
   const after=z.snapshot();await w.session(req(),z.c,z.clock,true);assert.equal(z.snapshot().calls,after.calls+1);assert.equal(z.snapshot().writes,after.writes);
  }finally{z.sql.close()}
 }
 console.log('PASS '+freshCases+' actual pre-SELECT mutation/error hooks and next-second fallback');
 let exchanges=0;
 for(const mode of ['liff-long','liff-short'])for(const fault of ['fresh','refresh','replay','wrong-channel','wrong-subject','provider-error','other-browser-token','browser-race',...(mode.endsWith('long')?['window-race']:[])]){
 const r=await issue(w,mode,fault);
 if(['fresh','refresh','replay'].includes(fault)){assert.equal(r.success,true,mode+' '+fault);assert.equal(r.completed,1);if(fault!=='fresh'&&mode.endsWith('long'))assert.equal(r.staleRefused,true)}
 else{assert.equal(r.success,false,mode+' '+fault);assert.equal(r.completed,0)}
 if(mode.endsWith('long')){
  if(fault==='fresh')assert.deepEqual(r.windows.map(w=>[w.started_at,w.source,w.original]),[[epoch-100,'liff',1],[epoch,'liff',0]]);
  if(['refresh','replay'].includes(fault))assert.deepEqual(r.windows.map(w=>[w.started_at,w.source,w.original]),[[epoch-100,'liff',0]]);
  if(fault==='window-race')assert.deepEqual(r.windows.map(w=>[w.started_at,w.last_used_at,w.source,w.original]),[[epoch-100,epoch-5,'liff',1]]);
 }
 if(fault==='refresh')assert.equal(r.calls,mode.endsWith('long')?6:7);
 exchanges++;
 }
 let fastCases=0;
 const bad=[
 ['role',z=>z.sql.exec("UPDATE members SET is_admin=0 WHERE member_id='A'")],
 ['member',z=>z.sql.prepare("UPDATE members SET line_user_id=? WHERE member_id='A'").run('U'+'c'.repeat(32))],
 ['session revoked',z=>z.sql.prepare('UPDATE '+z.table+' SET revoked_at=?').run(epoch)],
 ['browser revoked',z=>z.sql.prepare('UPDATE app_auth_browsers SET revoked_at=?').run(epoch)],
 ['browser expiry',z=>z.sql.prepare('UPDATE app_auth_browsers SET expires_at=?').run(epoch)],
 ['source',z=>z.sql.exec("UPDATE app_session_windows SET source=CASE source WHEN 'liff' THEN 'oidc' ELSE 'liff' END")],
 ['window',z=>z.sql.prepare('UPDATE app_session_windows SET session_hash=?').run('f'.repeat(64))],
 ['binding',z=>z.sql.exec("UPDATE "+z.table+" SET member_binding='B'")],
 ['cipher',z=>z.sql.exec("UPDATE "+z.table+" SET subject_ciphertext='bad.bad'")],
 ['csrf',z=>z.sql.prepare('UPDATE '+z.table+' SET csrf_hash=?').run('f'.repeat(64))],
 ['future idle',z=>z.sql.prepare('UPDATE app_session_windows SET last_used_at=?').run(epoch+1)]
 ];
 for(const mode of ['liff-long','oidc-long']){
  for(const stage of ['before-atomic','before-post']){
   for(const [name,mutate] of bad){
    const z=await setup(w,mode);try{
     z.sql.exec('CREATE TABLE business_stub(id TEXT PRIMARY KEY)');
     const requestProof=await w.entryRequestProof(req()),actor=await w.session(req(),z.c,z.clock,true,false,requestProof,true);
     assert.equal(actor.entryRoleObservation.is_admin,1);
     assert.equal(z.snapshot().writes,0,'defer must not mutate yet');
     const db=w.entryUploadBeginDb(z.c,actor,1,z.clock,requestProof);
     let injected=0;if(stage==='before-atomic'){
      z.setBatchHook(()=>{mutate(z);injected++});
      await assert.rejects(()=>db.batch([db.prepare("INSERT INTO business_stub VALUES('fiction')").bind()]));
      assert.equal(z.sql.prepare('SELECT count(*) n FROM business_stub').get().n,0);
     }else{
      await db.batch([db.prepare("INSERT INTO business_stub VALUES('fiction')").bind()]);
      assert.equal(z.sql.prepare('SELECT count(*) n FROM business_stub').get().n,1);
      z.setFreshHook(()=>{mutate(z);injected++});
      assert.equal(await w.verifyEntrySessionPost(z.c,actor,requestProof,1,epoch),false,name);
      assert.equal(z.sql.prepare('SELECT count(*) n FROM business_stub').get().n,1);
     }
     assert.equal(injected,1,name+' mutation fired');
     fastCases++;
    }finally{z.sql.close()}
   }
  }
  const z=await setup(w,mode);try{
   z.sql.exec('CREATE TABLE business_stub(id TEXT PRIMARY KEY)');
   const p=await w.entryRequestProof(req()),actor=await w.session(req(),z.c,z.clock,true,false,p,true),db=w.entryUploadBeginDb(z.c,actor,1,z.clock,p);
   await db.batch([db.prepare("INSERT INTO business_stub VALUES('fiction')").bind()]);
   const before=z.snapshot();
   assert.equal(await w.verifyEntrySessionPost(z.c,actor,p,1,epoch),true);
   assert.equal(z.snapshot().writes,before.writes);
   z.setFreshHook(()=>{throw Error('fictional post-primary lost')});
   await assert.rejects(()=>w.verifyEntrySessionPost(z.c,actor,p,1,epoch),/fictional post-primary lost/);
   assert.equal(z.snapshot().writes,before.writes);
   assert.equal(z.sql.prepare('SELECT count(*) n FROM business_stub').get().n,1);
  }finally{z.sql.close()}
 }
 console.log('PASS '+fastCases+' actual source deferred-touch/strict post-role cases');
 console.log('PASS '+n+' session cases; OIDC precedence; 3 atomic business fence failures; '+exchanges+' exchange cases with mocked LINE');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
