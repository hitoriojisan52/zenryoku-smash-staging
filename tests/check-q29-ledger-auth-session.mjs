import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,createHmac,createCipheriv} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stageLedgerFetch as stage,stageLedgerEnvironment as stageFull,ledgerNamespaceSql as inv,ledgerAuthSessionCertificateSql as cert} from '../d1-staging/app-native/stage-ledger-rollout.mjs';
import {productionLedgerFetch as prod,productionLedgerEnvironment as prodFull} from '../d1-staging/app-native/production-ledger-rollout.mjs';
import {ledgerIntegrityDefinitions} from '../d1-staging/app-native/ledger-integrity.mjs';
import {handleAppNativeBff} from '../d1-staging/app-native/auth-bff.mjs';
const stageOrigin='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',prodOrigin='https://zenryoku-smash-app-prd.zensuma.workers.dev',rev='a'.repeat(40);
const stageEnv={APP_NATIVE_BFF_ORIGIN:stageOrigin,ZS_APP_STAGE_AUTH_ONLY:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false'};
const prodEnv={APP_NATIVE_BFF_ORIGIN:prodOrigin,ZS_APP_PRODUCTION_REVISION:rev,ZS_APP_PRODUCTION_RELEASE_ENABLED:'true',APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'true',APP_NATIVE_SETUP_ENABLED:'false'};
const variants=[[stageOrigin,stageEnv,(r,e,h)=>stage(r,e,h,{revision:rev}),e=>stageFull(e)],[prodOrigin,prodEnv,(r,e,h)=>prod(r,e,h,rev),e=>prodFull(e,rev)]];
const path='/d1-app/v1/auth/session';
const exact=ledgerIntegrityDefinitions.map(([name,sql])=>({name,sql,type:name==='app_native_ledger_integrity'?'table':name.startsWith('tr_')?'trigger':'index'}));
const good={singleton:1,revision:4,certified_revision:4,write_open:0};
function fake({inventory=exact,rows=[good],error=false,unsuccessful=false}={}){
 const reads=[],db={prepare(sql){return {async all(){reads.push(sql);if(sql===cert){if(error)throw Error('missing');return {success:!unsuccessful,results:rows};}if(sql!==inv)throw Error('unexpected SQL');return {success:true,results:inventory};}}},batch(){throw Error('unexpected batch')}};
 return {db,reads};
}
const request=(o,p=path,method='GET',h={'x-zs-request':'1'})=>new Request(o+p,{method,headers:h});
for(const [o,e,call] of variants){
 let calls=0;const h=(_r,env)=>{calls++;assert.equal(env.APP_NATIVE_LEDGER_INTEGRITY_V1,'true');assert.equal(env.APP_NATIVE_BFF_DB.ledgerIntegrityV1,true);return new Response('ok');};
 const f=fake();assert.equal((await call(request(o),{...e,APP_NATIVE_BFF_DB:f.db},h)).status,200);assert.equal(calls,1);assert.deepEqual(f.reads,[cert]);
 // This is the explicitly accepted residual risk: a valid certificate row
 // cannot detect an altered/deleted trigger or index. Other routes still fail.
 const corrupt=fake({inventory:exact.slice(1)});assert.equal((await call(request(o),{...e,APP_NATIVE_BFF_DB:corrupt.db},h)).status,200);assert.deepEqual(corrupt.reads,[cert]);
 for(const [p,m,headers] of [['/d1-app/v1/ledger/read','GET'],['/d1-app/v1/ledger/change','POST'],['/d1-app/v1/attendance/mine','POST'],['/d1-app/v1/auth/liff/exchange','POST'],['/d1-app/v1/health','GET'],[path+'?x=1','GET'],[path+'?','GET'],[path+'#x','GET'],[path+'/','GET'],['/d1-app/v1/auth/%73ession','GET'],[path,'POST'],[path,'HEAD'],[path,'GET',{}],[path,'GET',{'x-zs-request':'1',origin:'https://wrong.invalid'}],[path,'GET',{'x-zs-request':'1','sec-fetch-site':'cross-site'}]]){
  const x=fake({inventory:exact.slice(1)}),req=request(o,p,m,headers);assert.equal((await call(req,{...e,APP_NATIVE_BFF_DB:x.db},()=>{throw Error('must not dispatch')})).status,503,p+' '+m);assert.deepEqual(x.reads,[inv],p+' '+m);
 }
 for(const input of [{rows:[]},{rows:[good,good]},{rows:[{...good,singleton:'1'}]},{rows:[{...good,revision:'4'}]},{rows:[{...good,revision:-1,certified_revision:-1}]},{rows:[{...good,revision:5}]},{rows:[{...good,write_open:1}]},{rows:[{...good,extra:1}]},{error:true},{unsuccessful:true}]){
  const x=fake(input);let count=0;const res=await call(request(o),{...e,APP_NATIVE_BFF_DB:x.db},(_r,env)=>{count++;assert.equal(env.APP_NATIVE_LEDGER_INTEGRITY_V1,'true');return new Response('fallback');});assert.equal(await res.text(),'fallback');assert.equal(count,1);assert.deepEqual(x.reads,[cert,inv]);
 }
 const old=fake({inventory:[],error:true});assert.equal((await call(request(o),{...e,APP_NATIVE_BFF_DB:old.db},(_r,env)=>{assert.equal(env.APP_NATIVE_LEDGER_INTEGRITY_V1,undefined);assert.equal(env.APP_NATIVE_BFF_DB.ledgerIntegrityV1,false);return new Response('legacy')})).status,200);assert.deepEqual(old.reads,[cert,inv]);
 const failure=fake();let attempts=0;
 assert.equal((await call(request(o),{...e,APP_NATIVE_BFF_DB:failure.db},()=>{attempts++;throw Error('auth handler error');})).status,503);
 assert.equal(attempts,1);assert.deepEqual(failure.reads,[cert]);
 const wrong=fake();assert.equal((await call(request('https://wrong.invalid'),{...e,APP_NATIVE_BFF_DB:wrong.db},h)).status,503);assert.deepEqual(wrong.reads,[]);
}
for(const flags of [{APP_NATIVE_DEVELOPER_ENABLED:'true'},{APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true'}]){
 const f=fake();await stage(request(stageOrigin),{...stageEnv,...flags,APP_NATIVE_BFF_DB:f.db},()=>new Response('ok'),{revision:rev});assert.deepEqual(f.reads,[inv]);
}
console.log('PASS strict auth/session certificate route, invalid and legacy full fallback, exact health/accounting/write/unknown fences, old stage developer gate, no dispatch retry');
// Actual BFF with synthetic authenticated sessions, not a mock authentication.
const read=name=>readFileSync(new URL('../d1-staging/app-native/'+name,import.meta.url),'utf8');
const H=s=>createHash('sha256').update(s).digest('hex'),epoch=1798680000,now=new Date(epoch*1000),raw='a'.repeat(43),browser='b'.repeat(43),subject='U'+'a'.repeat(32),sh=H(raw),bh=H(browser);
const keyHex='b'.repeat(64),auditKey='c'.repeat(64),csrf=createHash('sha256').update('zs-app-csrf-v1:'+raw).digest('base64url');
const iv=Buffer.alloc(12,7),c=createCipheriv('aes-256-gcm',Buffer.from(keyHex,'hex'),iv);c.setAAD(Buffer.from('session:'+sh+':'+bh));const ciphertext=iv.toString('base64url')+'.'+Buffer.concat([c.update(subject,'utf8'),c.final(),c.getAuthTag()]).toString('base64url');
function realFixture(mode,change='none'){
 const s=new DatabaseSync(':memory:');s.exec(read('auth-schema-candidate.sql')+read('liff-auth-schema-candidate.sql')+read('long-session-candidate.sql')+`
 CREATE TABLE members(member_id TEXT PRIMARY KEY,display_name TEXT,name_kana TEXT,line_user_id TEXT UNIQUE,active INTEGER,is_admin INTEGER);
 CREATE TABLE duty_teams(team_id TEXT PRIMARY KEY,active INTEGER);CREATE TABLE team_memberships(member_id TEXT,team_id TEXT,active INTEGER);
 ALTER TABLE app_auth_sessions ADD COLUMN member_binding TEXT NOT NULL DEFAULT '!legacy';
 ALTER TABLE app_liff_sessions ADD COLUMN member_binding TEXT NOT NULL DEFAULT '!legacy';
 CREATE TABLE ledger_rows(row_id TEXT PRIMARY KEY,kind TEXT,ledger_date TEXT,status TEXT);
 CREATE TABLE operation_audit(operation TEXT,target_id TEXT,actor_member_id TEXT);
 CREATE TABLE app_developer_pin_state(member_id TEXT PRIMARY KEY,duty_override INTEGER);
 CREATE TABLE app_member_last_access(member_id TEXT PRIMARY KEY,last_access_at INTEGER);
 `);
 for(const [_,ddl] of ledgerIntegrityDefinitions)s.exec(ddl);
 s.exec('INSERT INTO app_native_ledger_integrity VALUES(1,4,4,0)');
 s.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run('MEMBER-A','架空会員','カイイン',subject,change==='inactive'?0:1,0);
 s.prepare('INSERT INTO app_auth_browsers(browser_hash,expires_at) VALUES(?,?)').run(bh,epoch+3000000);
 const oidc=mode.startsWith('oidc'),table=oidc?'app_auth_sessions':'app_liff_sessions';
 if(oidc){
  s.prepare("INSERT INTO app_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)").run('1'.repeat(64),bh,'2'.repeat(64),'fiction','fiction',epoch+900);
  s.prepare("INSERT INTO app_auth_sessions(session_hash,state_hash,browser_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?)").run(sh,'1'.repeat(64),bh,ciphertext,H(csrf),epoch+900,'MEMBER-A');
 }else{
  s.prepare('INSERT INTO app_liff_challenges(challenge_hash,browser_hash,expires_at) VALUES(?,?,?)').run('1'.repeat(64),bh,epoch+900);
  s.prepare("INSERT INTO app_liff_sessions(session_hash,challenge_hash,browser_hash,access_hash,subject_ciphertext,csrf_hash,expires_at,member_binding) VALUES(?,?,?,?,?,?,?,?)").run(sh,'1'.repeat(64),bh,'2'.repeat(64),ciphertext,H(csrf),epoch+900,'MEMBER-A');
 }
 if(mode.endsWith('long'))s.prepare('INSERT INTO app_session_windows VALUES(?,?,?,?,?,?)').run(bh,sh,oidc?'oidc':'liff',createHmac('sha256',auditKey).update('zs-app-session-window-v1:'+subject).digest('hex'),epoch-100,epoch-10);
 if(change==='revoked')s.prepare('UPDATE '+table+' SET revoked_at=?').run(epoch-1);
 if(change==='binding')s.exec("UPDATE "+table+" SET member_binding='OTHER'");
 if(change==='cipher')s.exec("UPDATE "+table+" SET subject_ciphertext='bad.bad'");
 const traces=[];const db={prepare(q){const bound=(...v)=>({q,read:s.prepare(q).columns().length>0,async first(){traces.push(q);return s.prepare(q).get(...v)??null},async all(){traces.push(q);return {success:true,results:s.prepare(q).all(...v)}},async run(){traces.push(q);return {success:true,results:[],meta:{changes:Number(s.prepare(q).run(...v).changes)}}}});return {...bound(),bind:bound}},
 async batch(ss){s.exec('BEGIN IMMEDIATE');try{const out=[];for(const x of ss)out.push(await(x.read?x.all():x.run()));s.exec('COMMIT');return out;}catch(e){s.exec('ROLLBACK');throw e;}}};
 return {s,db,traces};
}
const bffEnv=mode=>({LINE_LOGIN_CHANNEL_ID:'1234567890',APP_NATIVE_LINE_CHANNEL_SECRET:'z'.repeat(32),APP_NATIVE_AUTH_KEY_HEX:keyHex,APP_NATIVE_AUDIT_HMAC_KEY:auditKey,APP_NATIVE_MEMBER_ENABLED:'true',APP_NATIVE_LIFF_ENABLED:'true',APP_NATIVE_LIFF_ID:'1234567890-abcdef',APP_NATIVE_PARTICIPATION_ENABLED:'true',APP_NATIVE_LONG_SESSION_ENABLED:mode.endsWith('long')?'true':'false'});
for(const [o,e,call,full] of variants)for(const mode of ['liff-short','oidc-short','liff-long','oidc-long'])for(const change of ['none','inactive','revoked','binding','cipher','missing-cookie','foreign-origin']){
 const a=realFixture(mode,change),b=realFixture(mode,change);
 try{
  const env1={...e,...bffEnv(mode),APP_NATIVE_BFF_DB:a.db},env2={...e,...bffEnv(mode),APP_NATIVE_BFF_DB:b.db};
  const headers={'x-zs-request':'1','x-zs-foreground':'1',...(change==='missing-cookie'?{}:{cookie:'__Host-zs_app_session='+raw+'; __Host-zs_app_browser='+browser}),...(change==='foreign-origin'?{origin:'https://wrong.invalid'}:{origin:o})};
  const noNetwork=()=>{throw Error('LINE must not be called')};
  const h=(r,env)=>handleAppNativeBff(r,env,{clock:()=>now,fetchImpl:noNetwork});
  const x=await h(request(o,path,'GET',headers),(await full(env1)).env),y=await call(request(o,path,'GET',headers),env2,h);
  const [xbody,ybody]=await Promise.all([x.text(),y.text()]);
  assert.equal(y.status,x.status,mode+' '+change);assert.equal(ybody,xbody);assert.deepEqual([...y.headers],[...x.headers]);
  assert.equal(x.status,change==='none'||change==='inactive'?200:change==='foreign-origin'?403:401,mode+' '+change+' '+xbody);
  assert.deepEqual(b.traces.slice(1),a.traces.slice(1));assert.equal(b.traces[0],change==='foreign-origin'?inv:cert);
  assert.deepEqual(b.s.prepare('SELECT * FROM app_session_windows ORDER BY browser_hash').all(),a.s.prepare('SELECT * FROM app_session_windows ORDER BY browser_hash').all());
  assert.deepEqual(b.s.prepare('SELECT * FROM app_native_ledger_integrity').all().map(x=>({...x})),[good]);assert.equal(b.s.prepare('SELECT COUNT(*) n FROM ledger_rows').get().n,0);
 }finally{a.s.close();b.s.close();}
}
console.log('PASS actual auth BFF: LIFF/OIDC short/long, active/inactive/revoked/binding/cipher/missing/origin, identical HTTP and auth SQL/session windows, no ledger write or external call');

 // Foreground observation uses the actual session-fenced queueLastAccess.
 // Stage's generated/business wrapper derives effective flags before the BFF;
 // emulate that existing flag derivation for both paths, without external LINE.
{
 const a=realFixture('liff-long'),b=realFixture('liff-long'),ta=[],tb=[];
 try{
 const flags={...bffEnv('liff-long'),LINE_LOGIN_CHANNEL_ID:'2012771887',APP_NATIVE_LIFF_ID:'2012771887-AbCd1234',APP_NATIVE_DEVELOPER_ENABLED:'true',APP_NATIVE_DEVELOPER_PIN_ENABLED:'true',APP_NATIVE_DEVELOPER_MASTER_ENABLED:'true',ZS_APP_STAGE_MESSAGING_ENABLED:'true',APP_NATIVE_LAST_ACCESS_ENABLED:'true'};
 const one={...stageEnv,...flags,APP_NATIVE_BFF_DB:a.db},two={...stageEnv,...flags,APP_NATIVE_BFF_DB:b.db};
 const req=request(stageOrigin,path,'GET',{'x-zs-request':'1','x-zs-foreground':'1',cookie:'__Host-zs_app_session='+raw+'; __Host-zs_app_browser='+browser,origin:stageOrigin});
 const handler=tasks=>(r,e)=>handleAppNativeBff(r,{...e,APP_NATIVE_BUSINESS_ENABLED:'true',ZS_APP_STAGE_SCHEDULE_UI:'true'},{clock:()=>now,waitUntil:x=>tasks.push(x),fetchImpl:()=>{throw Error('LINE forbidden')}});
 const x=await handler(ta)(req,(await stageFull(one)).env),y=await stage(req,two,handler(tb),{revision:rev});
 assert.equal(x.status,200);assert.equal(y.status,x.status);assert.equal(await y.text(),await x.text());
 await Promise.all([...ta,...tb]);assert.equal(ta.length,1);assert.equal(tb.length,1);
 const q='SELECT * FROM app_member_last_access';assert.deepEqual(b.s.prepare(q).all(),a.s.prepare(q).all());assert.equal(b.s.prepare(q).get().last_access_at,epoch);
 assert.deepEqual(b.traces.slice(1),a.traces.slice(1));assert.equal(b.traces[0],cert);
 assert.deepEqual(b.s.prepare('SELECT * FROM app_native_ledger_integrity').all().map(x=>({...x})),[good]);
 }finally{a.s.close();b.s.close();}
}
console.log('PASS existing foreground access write and session fences unchanged');
