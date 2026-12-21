'use strict';
// Fixed stage-only one-time backup; plaintext and credentials stay in memory.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {execFileSync}=require('node:child_process'),{DatabaseSync}=require('node:sqlite');
const REPO='hitoriojisan52/zenryoku-smash-staging', PARENT='f0565d32f3bca70e8d07105eb138594bb552da35',TITLE='#1172 approved encrypted stage backup capacity once';
const NAME='zenryoku-smash-app-native-business-stage',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const PUBLIC="-----BEGIN PUBLIC KEY-----\nMIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAxi84aic7rOR7lbh8yknc\nHjZsJrnozWEvUlw3ww3lifinzCfVsUDWU1Hk82gLvSvpGuUyTVV7lMyq1IgaCZ1s\nT+dAkJ1nfCT6GrEqYoKOIbC/kk8+6rm82Wyq22vVc4IXbtY1NsEENbOpuFGxb39b\notYEtavvJL0Iuv1vYce0H5m8l5lrLmE+/1DTpinWtfiH8sI8oXZVELXGc7/3M2tw\n6oW4Xpo4UINqE0aR8A8GZjc9wzjor0gOBMfrOF2UuMsPuBsGnbfoKiDXXuV/Ypwu\nVU+FoNkd/eP+yBrZF7sjfbUW472zxkSb+SMYgLgvoDnuLryl82PP8k/5wfXeWqiQ\njDhXZ2chiVxjD5TOF7nT/DjjYYbXeW1PLr4m0xcII//qbL5fJjaelnGkkLM9a5mb\ncxuSlCl/1JInMe8EE8xAVQI8po6vvB22uHrgOgSI8wmdiC4wzbDMxvnQzzOk2BKh\nwmMab52P0l1ZV/QHkFVG4QXssfjaymRP/pgKLfq0y6j5AgMBAAE=\n-----END PUBLIC KEY-----\n";
const FINGERPRINT='dae42d7b0ee2f03be8c65ded23113da199e079ac346d33eff0e8316c37e12ca7';
const FORMAT='ZS_STAGE_BACKUP_V2',DB_LIMIT=128*1024*1024,LIMIT=256*1024*1024,PACKED_LIMIT=272*1024*1024,PART_BYTES=11*1024*1024,MAX_PARTS=25,MAX_ROWS=50000,RESERVE=600000;
const fail=c=>{throw Error('ZS_STAGE_BACKUP_'+c);};
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),json=JSON.stringify,b64=x=>x.toString('base64');
const name=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(s);
function ident(s){if(!name(s))fail('SCHEMA_NAME');return '"'+s+'"';}
// gzip prior to encryption; each indexed part is independently authenticated.
function sealParts(payload,pub=PUBLIC,strict=true,emit,partBytes=PART_BYTES){
 if(typeof emit!=='function'||!Number.isSafeInteger(partBytes)||partBytes<128||partBytes>PART_BYTES)fail('PART_SCOPE');
 const p=crypto.createPublicKey(pub),fingerprint=hash(p.export({type:'spki',format:'der'}));
 if(p.asymmetricKeyType!=='rsa'||p.asymmetricKeyDetails.modulusLength<3072||(strict&&fingerprint!==FINGERPRINT))fail('KEY');
 const packed=zlib.gzipSync(Buffer.from(json(payload)),{level:6});const count=Math.ceil(packed.length/partBytes);
 if(packed.length>PACKED_LIMIT||count<1||count>MAX_PARTS)fail('PACKED_BOUND');
 const key=crypto.randomBytes(32),packageId=crypto.randomBytes(16).toString('hex');
 try{
  const wrapped=b64(crypto.publicEncrypt({key:p,padding:crypto.constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key));
  for(let index=1;index<=count;index++){
   const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);
   c.setAAD(Buffer.from([FORMAT,fingerprint,packageId,index,count].join('|')));
   const ciphertext=Buffer.concat([c.update(packed.subarray((index-1)*partBytes,index*partBytes)),c.final()]);
   const part=json({format:FORMAT,fingerprint,packageId,index,count,wrapped,iv:b64(iv),tag:b64(c.getAuthTag()),ciphertext:b64(ciphertext)});
   if(Buffer.byteLength(part)>16*1024*1024)fail('PART_BOUND');
   emit(index,part);
  }
  return count;
 }finally{key.fill(0);packed.fill(0);}
}
function partName(index){if(!Number.isSafeInteger(index)||index<1||index>MAX_PARTS)fail('PART_SCOPE');return 'zs-stage-backup-v8-part-'+String(index).padStart(3,'0')+'.enc.json';}
function scope(env,event){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||event?.repository?.full_name!==REPO||event.ref!=='refs/heads/main'||event.before!==PARENT||event.head_commit?.message?.split('\n')[0]!==TITLE||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||event.after!==env.GITHUB_SHA)fail('ONE_TIME_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1,ZS_APP_STAGE_WORKER_TOKEN:worker,ZS_APP_STAGE_KEY_SEED:seed,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||env.ZS_APP_STAGE_ORIGIN!=='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'||!/^[a-f0-9]{32}$/i.test(account||'')||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')||new Set([d1,worker,seed,analytics]).size!==4||[d1,worker,analytics].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t))||typeof seed!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(seed))fail('TARGET');
 return {account,id,d1,worker,seed,analytics};
}
function assertMain(sha){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:65536,timeout:15000}).trim();
 if(git('rev-parse','HEAD')!==sha||git('rev-parse','HEAD^')!==PARENT||git('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_MOVED');
 const changed=git('diff','--name-only','HEAD^','HEAD').split('\n').sort();
 if(json(changed)!==json(['.github/workflows/stage-v8-encrypted-backup-once.yml','docs/ACTIVE_TASK.md','scripts/stage-v8-encrypted-backup-once.cjs','tests/check-stage-v8-encrypted-backup-once.cjs'].sort()))fail('DIFF_SCOPE');
 for(const p of ['scripts/stage-parking-history-witness.cjs','scripts/app-native-match-fixture.cjs','scripts/d1-quota-preflight.cjs','scripts/stage-parking-recovery-evidence-once.cjs'])if(git('rev-parse',PARENT+':'+p)!==git('hash-object',p))fail('WITNESS_MOVED');
}
const schemaSql="SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' ORDER BY type,name";
const markerSql="SELECT (SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='"+MARK+"' AND auth_only=1) AS marker,(SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2) AS ready,(SELECT COUNT(*) FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main') AS production";
const columnSql="SELECT m.name AS tbl,p.name AS col FROM sqlite_schema m, pragma_table_xinfo(m.name) p WHERE m.type='table' AND substr(m.name,1,7)<>'sqlite_' AND m.name<>'_cf_KV' ORDER BY m.name,p.cid";
function precisionSql(tables,columns){
 if(!Array.isArray(columns)||columns.length>3000||columns.some(x=>!tables.includes(x.tbl)||!name(x.col)))fail('COLUMN_SCOPE');
 return 'SELECT '+tables.map((t,i)=>{const cols=columns.filter(x=>x.tbl===t).map(x=>ident(x.col));if(!cols.length)fail('COLUMN_SCOPE');return '(SELECT EXISTS(SELECT 1 FROM '+ident(t)+' WHERE '+cols.map(c=>"typeof("+c+")='integer' AND ("+c+">9007199254740991 OR "+c+"< -9007199254740991)").map(x=>'('+x+')').join(' OR ')+')) AS c'+i;}).join(',');
}
const auditSql="SELECT CAST(rowid AS TEXT) AS rid,operation_id FROM operation_audit ORDER BY rowid LIMIT 10001";
function marker(rows){if(rows.length!==1||rows[0].marker!==1||rows[0].ready!==1||rows[0].production!==0)fail('MARKER');}
function tablesOf(schema){if(!Array.isArray(schema)||schema.length>1000||schema.some(x=>!x||!name(x.name)||!name(x.tbl_name)||typeof x.sql!=='string'||!['table','index','trigger','view'].includes(x.type)))fail('SCHEMA');
 const tables=schema.filter(x=>x.type==='table').map(x=>x.name);
 if(tables.length>100||new Set(tables).size!==tables.length||!['operation_audit','practices','zs_app_business_stage_guard','app_setup_state','practice_parking_requests'].every(x=>tables.includes(x))||schema.some(x=>x.type==='table'&&/^\s*CREATE\s+VIRTUAL\s+TABLE/i.test(x.sql)))fail('SCHEMA');
 return tables;}
function countsSql(tables){return 'SELECT '+tables.map((t,i)=>'(SELECT COUNT(*) FROM (SELECT 1 FROM '+ident(t)+' LIMIT 5001)) AS c'+i).join(',');}
function checkedCounts(rows,tables){if(rows.length!==1)fail('ROW_BOUND');const values=tables.map((_,i)=>rows[0]['c'+i]);if(values.some(n=>!Number.isSafeInteger(n)||n<0||n>5000)||values.reduce((a,b)=>a+b,0)>MAX_ROWS)fail('ROW_BOUND');return rows[0];}
function audit(rows){if(!Array.isArray(rows)||rows.length>10000||rows.some(x=>!/^[0-9]{1,19}$/.test(x.rid)||typeof x.operation_id!=='string'||x.operation_id.length>160))fail('AUDIT_BOUND');return rows;}
function restore(sql,source,seed){
 const db=new DatabaseSync(':memory:',{allowExtension:false,enableForeignKeyConstraints:false});
 try{db.exec(sql);
 if(db.prepare('PRAGMA integrity_check').all().some(r=>Object.values(r)[0]!=='ok')||db.prepare('PRAGMA foreign_key_check').all().length)fail('INTEGRITY');
 const read=s=>db.prepare(s).all();
 marker(read(markerSql));const schema=read(schemaSql);tablesOf(schema);
 const counts=checkedCounts(read(countsSql(source.tables)),source.tables),a=audit(read(auditSql));
 const {guardedSql,classify}=require('./stage-parking-recovery-evidence-once.cjs');const rows=read(guardedSql());if(rows.length!==1)fail('LOCAL_SCOPE');
 const classification=classify(rows[0],seed),dependencies={};
 for(const t of source.tables){const cols=db.prepare('PRAGMA table_info('+ident(t)+')').all().map(x=>x.name);
 const link=cols.includes('practice_id')?'practice_id':cols.includes('target_id')?'target_id':null;
 if(link)dependencies[t]=db.prepare('SELECT p.practice_id, EXISTS(SELECT 1 FROM '+ident(t)+' x WHERE x.'+ident(link)+'=p.practice_id) AS linked FROM practices p ORDER BY p.practice_id').all();}
 return {integrity:true,schemaMatches:json(schema.map(x=>[x.type,x.name,x.tbl_name,x.sql]))===json(source.schema.map(x=>[x.type,x.name,x.tbl_name,x.sql])),countsMatch:source.tables.every((_,i)=>counts['c'+i]===source.counts['c'+i]),auditOrderMatches:json(a.map(x=>x.operation_id))===json(source.audit.map(x=>x.operation_id)),auditRowidMatches:json(a.map(x=>[x.rid,x.operation_id]))===json(source.audit.map(x=>[x.rid,x.operation_id])),classification,dependencies};
 }finally{db.close();}
}
function signedURL(value){let u;try{u=new URL(value);}catch{fail('SIGNED_URL');}if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!u.hostname.endsWith('.r2.cloudflarestorage.com'))fail('SIGNED_URL');return u;}
async function run({env,event,fetcher=fetch,checkMain=assertMain,quota=require('./d1-quota-preflight.cjs').requireOrdinaryQuota,wait=ms=>new Promise(r=>setTimeout(r,ms)),report=console.log,write=fs.writeFileSync}){
 const {account,id,d1,worker,seed,analytics}=scope(env,event);checkMain(env.GITHUB_SHA);
 if(hash(crypto.createPublicKey(PUBLIC).export({type:'spki',format:'der'}))!==FINGERPRINT)fail('KEY');
 const api='https://api.cloudflare.com/client/v4/accounts/'+account,dp='/d1/database/'+id,out=path.join(env.RUNNER_TEMP||'','zs-stage-backup-v8-parts');
 if(!path.isAbsolute(env.RUNNER_TEMP||'')||fs.existsSync(out)||!path.isAbsolute(env.GITHUB_OUTPUT||'')||!fs.statSync(env.GITHUB_OUTPUT).isFile())fail('OUTPUT');
 async function request(route,token,body){let res,data;try{res=await fetcher(api+route,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+token,accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},redirect:'manual',signal:AbortSignal.timeout(20000),...(body===undefined?{}:{body:json(body)})});data=await res.json();}catch{fail('REMOTE_UNCONFIRMED');}if(!res.ok||res.redirected||data?.success!==true)fail('REMOTE_UNCONFIRMED');return data.result;}
 const db=await request(dp,d1);
 // API file_size is optional; preserve identity and actual row/quota/download bounds.
 if(db?.name!==NAME+'-d1'||db.uuid!==id)fail('DB_IDENTITY');
 if(Number.isSafeInteger(db.file_size)&&db.file_size>=0){report('ZS_STAGE_BACKUP_DB_SIZE_BYTES '+db.file_size);if(db.file_size>DB_LIMIT)fail('DB_SIZE_BOUND');}
 const settings=await request('/workers/scripts/'+NAME+'/settings',worker),b=settings?.bindings?.filter(x=>x.name==='APP_NATIVE_BFF_DB');
 if(b?.length!==1||b[0].type!=='d1'||b[0].id!==id||settings.bindings.some(x=>x.name==='APP_NATIVE_DB'))fail('DB_BINDING');
 let usage;try{usage=await quota({account,token:analytics,env},()=>{});}catch{fail('QUOTA');}
 if(!Number.isSafeInteger(usage?.rowsRead)||usage.rowsRead+RESERVE>=3500000||!Number.isSafeInteger(usage.rowsWritten)||usage.rowsWritten>=70000)fail('QUOTA');
 let read=0;
 async function query(sql){if(!sql.startsWith('SELECT ')||sql.includes(';')||sql.length>90000||read>=RESERVE-MAX_ROWS)fail('READ_SCOPE');const r=await request(dp+'/query',d1,{sql,params:[]});if(r?.length!==1||r[0]?.success!==true||!Array.isArray(r[0].results)||r[0]?.meta?.rows_written!==0||!Number.isSafeInteger(r[0]?.meta?.rows_read)||r[0].meta.rows_read<0)fail('READ_RESULT');read+=r[0].meta.rows_read;if(read>=RESERVE-MAX_ROWS)fail('READ_QUOTA');return r[0].results;}
 marker(await query(markerSql));
 const before=await request(dp+'/time_travel/bookmark',d1);
 const isBookmark=x=>typeof x==='string'&&/^[-A-Za-z0-9_]{10,200}$/.test(x);
 if(!isBookmark(before?.bookmark))fail('BOOKMARK');
 const schema=await query(schemaSql),tables=tablesOf(schema),counts=checkedCounts(await query(countsSql(tables)),tables);
 const precision=await query(precisionSql(tables,await query(columnSql)));if(precision.length!==1||tables.some((_,i)=>precision[0]['c'+i]!==0))fail('INTEGER_PRECISION');
 const a=audit(await query(auditSql));if(a.length!==counts['c'+tables.indexOf('operation_audit')])fail('AUDIT_BOUND');
 checkMain(env.GITHUB_SHA);
 let s=await request(dp+'/export',d1,{output_format:'polling',dump_options:{compatibility:'d1'}});const bookmark=s?.at_bookmark;
 if(!isBookmark(bookmark))fail('EXPORT_BOOKMARK');
 for(let i=0;s?.status==='active'&&i<30;i++){if(s.type!=='export'||s.success!==true||s.at_bookmark!==bookmark)fail('EXPORT_STATUS');await wait(2000);s=await request(dp+'/export',d1,{output_format:'polling',current_bookmark:bookmark});}
 if(s?.status!=='complete'||s.type!=='export'||s.success!==true||s.at_bookmark!==bookmark)fail('EXPORT_STATUS');
 let res;try{res=await fetcher(signedURL(s.result?.signed_url),{redirect:'manual',signal:AbortSignal.timeout(30000)});}catch{fail('DOWNLOAD');}
 if(!res.ok||res.redirected||!res.body)fail('DOWNLOAD');
 const chunks=[];let size=0;for await(const c of res.body){size+=c.length;if(size>LIMIT)fail('DUMP_BOUND');chunks.push(Buffer.from(c));}if(!size)fail('DUMP_BOUND');
 const dump=Buffer.concat(chunks),source={schema,tables,counts,audit:a,bookmarkBefore:before.bookmark,exportBookmark:bookmark,sourceSha:env.GITHUB_SHA,createdAt:new Date().toISOString()};
 let restored,postBookmark;
 try{const post=await request(dp+'/time_travel/bookmark',d1);postBookmark=post?.bookmark;restored=restore(new TextDecoder('utf-8',{fatal:true}).decode(dump),source,seed);}catch{restored={integrity:false};}
 const stable=before.bookmark===bookmark&&bookmark===postBookmark;
 const payload={format:FORMAT,dump:b64(dump),dumpSha256:hash(dump),source,postBookmark,stable,restored};
 fs.mkdirSync(out,{mode:0o700});
 const parts=sealParts(payload,PUBLIC,true,(i,data)=>write(path.join(out,partName(i)),data,{flag:'wx',mode:0o600}));
 fs.appendFileSync(env.GITHUB_OUTPUT,'parts='+parts+'\n');
 report('ZS_STAGE_BACKUP_ENCRYPTED_CREATED '+parts);
 report('ZS_STAGE_BACKUP_LOCAL_RESULT '+json({stable,integrity:restored.integrity===true,schemaMatches:restored.schemaMatches===true,countsMatch:restored.countsMatch===true,auditOrderMatches:restored.auditOrderMatches===true,auditRowidMatches:restored.auditRowidMatches===true,classificationComplete:!!restored.classification}));
 return {stable,restored};
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_STAGE_BACKUP_[A-Z_]+$/.test(e?.message)?e.message:'ZS_STAGE_BACKUP_FAILED');process.exitCode=1;});
module.exports={sealParts,partName,scope,tablesOf,restore,signedURL,run,FORMAT,FINGERPRINT,schemaSql,markerSql,auditSql,countsSql,checkedCounts,REPO,PARENT,TITLE};
