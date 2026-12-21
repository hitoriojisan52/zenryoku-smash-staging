'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib'),os=require('node:os'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const m=require('../scripts/stage-v8-encrypted-backup-once.cjs');
const sha='a'.repeat(40),id='12345678-1234-1234-1234-123456789012',account='b'.repeat(32),seed='s'.repeat(43),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-synthetic-'));
const env={GITHUB_REPOSITORY:m.REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,ZS_APP_STAGE_READY:'true',ZS_APP_STAGE_ORIGIN:'https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev',ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:'d'.repeat(40),ZS_APP_STAGE_WORKER_TOKEN:'w'.repeat(40),ZS_APP_STAGE_KEY_SEED:seed,ZS_APP_STAGE_ANALYTICS_TOKEN:'a'.repeat(40),RUNNER_TEMP:tmp,GITHUB_OUTPUT:path.join(tmp,'github-output')};fs.writeFileSync(env.GITHUB_OUTPUT,'');
const event={repository:{full_name:m.REPO},ref:env.GITHUB_REF,before:m.PARENT,after:sha,head_commit:{message:m.TITLE}};
const dump="CREATE TABLE zs_app_business_stage_guard(marker,auth_only);INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);CREATE TABLE app_setup_state(singleton_key,state,generation);INSERT INTO app_setup_state VALUES('app','ready',2);CREATE TABLE practices(practice_id,parking_enabled,parking_open,parking_confirmed,parking_revision,version,practice_date,place,start_time,end_time,hours,remark,enabled,confirm_operation_id,participation_locked);CREATE TABLE practice_parking_requests(practice_id);CREATE TABLE members(member_id,line_user_id);CREATE TABLE operation_audit(operation_id,operation,actor_member_id,target_id,timestamp_raw,result_json);CREATE TABLE attendances(practice_id);CREATE TABLE cash_audits(practice_id);CREATE TABLE ledger_rows(practice_id);INSERT INTO operation_audit VALUES('SYNTHETIC_VALUE_NOT_FOR_LOGS','other',NULL,NULL,'2099-01-01','{}');";
const db=new DatabaseSync(':memory:');db.exec(dump);
const read=s=>db.prepare(s).all(),schema=read(m.schemaSql),tables=m.tablesOf(schema),counts=m.checkedCounts(read(m.countsSql(tables)),tables),audit=read(m.auditSql);
const source={schema,tables,counts,audit};
assert.equal(m.restore(dump,source,seed).integrity,true);
assert.equal(m.restore(dump,{...source,audit:[{...audit[0],rid:'99'}]},seed).auditRowidMatches,false);
assert.equal(m.restore(dump,{...source,audit:[{...audit[0],rid:'99'}]},seed).auditOrderMatches,true);
assert.throws(()=>m.tablesOf([...schema,{type:'table',name:'bad;drop',tbl_name:'bad;drop',sql:'CREATE TABLE bad(x)'}]),/SCHEMA/);
assert.throws(()=>m.scope({...env,GITHUB_RUN_ATTEMPT:'2'},event),/ONE_TIME_SCOPE/);
assert.throws(()=>m.scope(env,{...event,before:'0'.repeat(40)}),/ONE_TIME_SCOPE/);
assert.throws(()=>m.scope({...env,ZS_APP_STAGE_D1_TOKEN:env.ZS_APP_STAGE_WORKER_TOKEN},event),/TARGET/);
for(const s of ['http://x.r2.cloudflarestorage.com/export','https://evil.example/export','https://x.r2.cloudflarestorage.com.evil.example/','https://x.r2.cloudflarestorage.com@evil.example/'])assert.throws(()=>m.signedURL(s),/SIGNED_URL/);
const kp=crypto.generateKeyPairSync('rsa',{modulusLength:3072}),payload={synthetic:'SYNTHETIC_VALUE_NOT_FOR_LOGS'};
payload.random=crypto.randomBytes(600).toString('base64');
const parts=[];const n=m.sealParts(payload,kp.publicKey.export({type:'spki',format:'pem'}),false,(i,x)=>parts.push(JSON.parse(x)),128);
assert.ok(n>1);assert.equal(n,parts.length);
const enc=parts[0],key=crypto.privateDecrypt({key:kp.privateKey,padding:crypto.constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(enc.wrapped,'base64'));
function open(part,index,tag){const d=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(part.iv,'base64'));d.setAAD(Buffer.from([m.FORMAT,part.fingerprint,part.packageId,index,part.count].join('|')));d.setAuthTag(tag);return Buffer.concat([d.update(Buffer.from(part.ciphertext,'base64')),d.final()]);}
assert.deepEqual(JSON.parse(zlib.gunzipSync(Buffer.concat(parts.map(p=>open(p,p.index,Buffer.from(p.tag,'base64')))))),payload);
const tampered=Buffer.from(enc.tag,'base64');tampered[0]^=1;assert.throws(()=>open(enc,enc.index,tampered));assert.throws(()=>open(enc,enc.index+1,Buffer.from(enc.tag,'base64')));
assert.ok(!JSON.stringify(parts).includes(payload.synthetic));
assert.equal(m.partName(1),'zs-stage-backup-v8-part-001.enc.json');
assert.throws(()=>m.partName(26),/PART_SCOPE/);
const bookmark='synthetic-bookmark-1234',calls=[],logs=[];let wrongIdentity=false,oversize=false,missingSize=false;
const ok=result=>({ok:true,redirected:false,json:async()=>({success:true,result})});
async function mock(url,options){const u=String(url),body=options.body&&JSON.parse(options.body);calls.push({u,body});
 if(u.endsWith('/settings'))return ok({bindings:[{name:'APP_NATIVE_BFF_DB',type:'d1',id}]});
 if(u.endsWith('/'+id))return ok({name:wrongIdentity?'wrong-db':'zenryoku-smash-app-native-business-stage-d1',uuid:id,...(oversize?{file_size:129*1024*1024}:missingSize?{}:{file_size:17*1024*1024})});
 if(u.endsWith('/bookmark'))return ok({bookmark});
 if(u.endsWith('/query')){assert.ok(body.sql.startsWith('SELECT '));return ok([{success:true,results:read(body.sql),meta:{rows_written:0,rows_read:1}}]);}
 if(u.endsWith('/export'))return body.current_bookmark?ok({at_bookmark:bookmark,type:'export',success:true,status:'complete',result:{signed_url:'https://sample.r2.cloudflarestorage.com/export?synthetic=secret'}}):ok({at_bookmark:bookmark,type:'export',success:true,status:'active'});
 if(u.startsWith('https://sample.r2.cloudflarestorage.com/')){assert.equal(options.headers,undefined);return {ok:true,redirected:false,body:[Buffer.from(dump)]};}
 throw Error('UNEXPECTED');
}
(async()=>{try{
 const args={env,event,fetcher:mock,checkMain:()=>{},quota:async()=>({rowsRead:1,rowsWritten:0}),wait:async()=>{},report:x=>logs.push(x)};
 wrongIdentity=true;await assert.rejects(m.run(args),/DB_IDENTITY/);wrongIdentity=false;
 oversize=true;await assert.rejects(m.run(args),/DB_SIZE_BOUND/);oversize=false;
 missingSize=true;await assert.rejects(m.run({...args,quota:async()=>({rowsRead:3499999,rowsWritten:0})}),/QUOTA/);missingSize=false;
 assert.equal(calls.filter(x=>x.u.endsWith('/export')).length,0);
 const result=await m.run(args);assert.equal(result.stable,true);assert.equal(result.restored.integrity,true);
 const exports=calls.filter(x=>x.u.endsWith('/export'));assert.equal(exports.length,2);assert.equal(exports[1].body.current_bookmark,bookmark);
 const output=fs.readFileSync(path.join(tmp,'zs-stage-backup-v8-parts',m.partName(1)),'utf8');assert.equal(JSON.parse(output).fingerprint,m.FINGERPRINT);assert.equal(fs.readFileSync(env.GITHUB_OUTPUT,'utf8'),'parts=1\n');assert.match(logs.join(' '),/ZS_STAGE_BACKUP_DB_SIZE_BYTES 17825792/);
 assert.ok(!output.includes(payload.synthetic));assert.ok(!logs.join('').includes(payload.synthetic));assert.ok(!logs.join('').includes('synthetic=secret'));
 await assert.rejects(m.run(args),/OUTPUT/);
 console.log('Stage V8 encrypted backup synthetic scope, quota, continuation, restore, rowid divergence, ciphertext and log guards PASS');
 }finally{db.close();fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
