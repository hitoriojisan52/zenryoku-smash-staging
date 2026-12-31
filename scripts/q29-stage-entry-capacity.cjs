'use strict';
// Fixed validation-only candidate. No automatic DB restore, upload, LINE, or retry.
const fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const w=require('./tournament-entry-deployment-witness.cjs'),{activeVersion}=require('./tournament-entry-stage-upgrade.cjs'),{verifyRun}=require('./q29-stage-ledger-migration.cjs');
const {Q29_STAGE_ORIGIN:ORIGIN}=require('../d1-staging/app-native/stage-ledger-rollout.mjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER=357278270,ISSUE=731,NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1';
const INSTALL='.github/workflows/q29-stage-entry-capacity-install.yml',INSPECT='.github/workflows/q29-stage-entry-capacity-inspect.yml';
const fail=s=>{throw Error('T01_STAGE_'+s);},hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const sha=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s),uid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s),num=s=>typeof s==='string'&&/^[1-9][0-9]{0,14}$/.test(s),token=s=>typeof s==='string'&&/^\S{20,500}$/.test(s);
const MAX_READ=500000,MAX_WRITE=10000,MAX_DB_BYTES=400000000,MAX_BATCH=4*1024*1024,MAX_STATEMENTS=300,MAX_FILES=400,MAX_RAW=262144000;
const q=(sql,...params)=>({sql,params:params.map(v=>typeof v==='string'?v:Number.isSafeInteger(v)?String(v):fail('PARAM'))});
const guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('T01_STAGE_GUARD','$.abort') END AS authorized",...params);
const anchor="(SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_production_guard')) AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1";
function schemaGuard(version){
 const expected=w.expectedEntrySchema(version);
 return guard("NOT EXISTS(SELECT type,name,tbl_name,CASE WHEN substr(trim(sql),-1)=';' THEN substr(trim(sql),1,length(trim(sql))-1) ELSE trim(sql) END FROM sqlite_master WHERE name GLOB 'app_entry_*' AND type IN ('table','index','trigger','view') EXCEPT SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]') FROM json_each(?)) AND (SELECT COUNT(*) FROM sqlite_master WHERE name GLOB 'app_entry_*' AND type IN ('table','index','trigger','view'))=CAST(? AS INTEGER)",JSON.stringify(expected),expected.length);
}
function statements(){
 const d=new DatabaseSync(':memory:');try{
 d.exec('PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER)');
 d.exec(fs.readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));d.exec(w.migrationSql());
 let rest=fs.readFileSync(w.capacityMigrationFile,'utf8'),out=[];
 while(rest.trim()){const p=d.prepare(rest),s=p.sourceSQL;if(!s||!rest.startsWith(s)||!s.trimEnd().endsWith(';')||!/^CREATE (TABLE|VIEW|INDEX|TRIGGER) app_entry_capacity_/i.test(s.replace(/^(?:\s|--[^\n]*(?:\n|$))+/,'').trim()))fail('DDL_SCOPE');p.run();out.push(q(s.trim()));rest=rest.slice(s.length);}
 if(out.length!==28||w.entrySchemaState(s=>d.prepare(s).all())!=='capacity')fail('DDL_SCHEMA');return out;
 }finally{d.close();}
}
const files=Object.freeze([['guidance','app_entry_guidance_originals'],['original','app_entry_originals'],['copy','app_entry_submission_copies']]);
const metaTables=Object.freeze([...files.map(([k,t])=>[t,k==='copy'?'tournament_id,version,operation_id,association_year,snapshot_hash,content_hash,size_bytes,application_count':'tournament_id,version,operation_id,content_hash,size_bytes',k==='copy'?200:100]),
 ['app_entry_copy_originals','tournament_id,copy_version,original_version',200],['app_entry_submission_marks','tournament_id,copy_version,revision,action,reason,operation_id',1000],['app_entry_document_operations','operation_id,actor_member_id,request_hash,response_json,at_raw',2000],['app_entry_tournament_operations','*',2000],['app_entry_tournaments','*',200],['app_entry_categories','*',1000],['app_entry_schedule_overrides','*',1000],['app_entry_applications','*',1000],['app_entry_players','*',3000],['app_entry_player_claims','*',3000],['app_entry_shared_layouts','*',500]]);
const relations=[w.rewardMismatchSql,w.currentClaimsMismatchSql,w.scheduleMismatchSql,
 ...['app_entry_originals','app_entry_guidance_originals','app_entry_submission_copies','app_entry_copy_originals','app_entry_submission_marks','app_entry_shared_layouts'].map(t=>"SELECT COUNT(*) bad FROM pragma_foreign_key_check('"+t+"')")];
const relationGuards=()=>relations.map(s=>guard('(SELECT bad FROM ('+s+'))=0'));
const one=(rs)=>{if(!Array.isArray(rs)||rs.length!==1||!rs[0])fail('READ_SHAPE');return rs[0]};
const approved=rs=>{if(one(rs).authorized!==1)fail('GUARD');};
async function inspectSchema(read,version){
 const cache=new Map();for(let i=0;i<12;i++){
  let missing=null;try{w.inspectEntryDeployment(sql=>{if(!cache.has(sql)){missing=sql;throw Error('missing');}return cache.get(sql);},{expect:'ready',version});return;}catch(e){if(!missing)throw e;}
  cache.set(missing,(await read([q(missing)]))[0]);
 }fail('WITNESS_CAP');
}
function checkedCount(row,limit){if(!Number.isSafeInteger(row?.n)||row.n<0||row.n>limit)fail('ROW_CAP');return row.n;}
function rowGuard(table,columns,rows,last,selectCount){
 // Compare exact SQLite JSON values within the transaction; no archive body
 // or private values are put in the logs, stored as artifact, or printed.
 const col=columns==='*'?Object.keys(rows[0]??{}).filter(k=>k!=='rid'):columns.split(',');
 if(!rows.length)return guard('(SELECT COUNT(*) FROM '+table+')=CAST(? AS INTEGER)',selectCount);
 if(col.some(k=>!/^[a-z_]+$/.test(k)))fail('COLUMN');
 const data=JSON.stringify(rows.map(r=>[r.rid,...col.map(k=>r[k])]));
 if(Buffer.byteLength(data)>80000)fail('GUARD_SIZE');
 const actual='SELECT json_array(rowid,'+col.join(',')+') FROM '+table+' WHERE rowid>CAST(? AS INTEGER) AND rowid<=CAST(? AS INTEGER)';
 return guard('NOT EXISTS('+actual+' EXCEPT SELECT json(value) FROM json_each(?)) AND (SELECT COUNT(*) FROM '+table+' WHERE rowid>CAST(? AS INTEGER) AND rowid<=CAST(? AS INTEGER))=CAST(? AS INTEGER)',last,rows.at(-1).rid,data,last,rows.at(-1).rid,rows.length);
}
async function snapshot(read,version){
 await inspectSchema(read,version);
 const state=await read([guard(anchor),schemaGuard(version),...relationGuards()]);state.forEach(approved);
 const guards=[],dig=crypto.createHash('sha256');let raw=0,count=0;
 for(const [table,columns,limit] of metaTables){
  const n=checkedCount(one((await read([q('SELECT COUNT(*) n FROM (SELECT 1 FROM '+table+' LIMIT '+(limit+1)+')')]))[0]),limit);
  guards.push(guard('(SELECT COUNT(*) FROM '+table+')=CAST(? AS INTEGER)',n));let last=0,done=0;
  while(done<n){
   const rows=(await read([q('SELECT rowid rid,'+columns+' FROM '+table+' WHERE rowid>CAST(? AS INTEGER) ORDER BY rowid LIMIT 16',last)]))[0];
   if(!rows.length||rows.length>16||done+rows.length>n||rows.some((r,i)=>!Number.isSafeInteger(r.rid)||r.rid<=(i?rows[i-1].rid:last)))fail('PAGE');
   // Large receipt rows are handled one by one, never an over-limit query parameter.
   for(const r of rows)dig.update(JSON.stringify([table,r])+'\n');
   if(Buffer.byteLength(JSON.stringify(rows))<=70000){guards.push(rowGuard(table,columns,rows,last,n));last=rows.at(-1).rid;}else for(const r of rows){guards.push(rowGuard(table,columns,[r],last,n));last=r.rid;}
   done+=rows.length;
  }
 }
 for(const [kind,table] of files){
  const rows=(await read([q('SELECT operation_id,size_bytes,content_hash,0 part_count FROM '+table+' ORDER BY operation_id')]))[0];
  if(!Array.isArray(rows)||rows.length>(kind==='copy'?200:100))fail('FILES');
  for(const r of rows){
   const p=(await read([q('SELECT 0 part_no,file_base64 data FROM '+table+' WHERE operation_id=?',r.operation_id)]))[0];
   w.verifyCapacityArchiveFile({...r,kind},p);raw+=r.size_bytes;count++;dig.update(JSON.stringify([kind,r])+'\n');
   if(count>MAX_FILES||raw>MAX_RAW)fail('FILES');
  }
 }
 if(version==='capacity'){
  const all=(await read([q('SELECT kind,operation_id,size_bytes,content_hash,part_count FROM app_entry_capacity_versions ORDER BY kind,operation_id')]))[0];
  for(const r of all){const parts=(await read([q('SELECT part_no,data FROM app_entry_capacity_parts WHERE operation_id=? ORDER BY part_no',r.operation_id)]))[0];w.verifyCapacityArchiveFile(r,parts);raw+=r.size_bytes;count++;if(count>MAX_FILES||raw>MAX_RAW)fail('FILES');}
  // All new relation rows must reference real versions, including recovered files.
  const [link,mark,operation,parts]=await read([q("SELECT COUNT(*) bad FROM app_entry_capacity_copy_links l WHERE NOT EXISTS(SELECT 1 FROM app_entry_capacity_copies c WHERE c.tournament_id=l.tournament_id AND c.version=l.copy_version AND c.part_count>0) OR NOT EXISTS(SELECT 1 FROM app_entry_capacity_originals o WHERE o.tournament_id=l.tournament_id AND o.version=l.original_version)"),q("SELECT COUNT(*) bad FROM app_entry_capacity_mark_rows m WHERE NOT EXISTS(SELECT 1 FROM app_entry_capacity_copies c WHERE c.tournament_id=m.tournament_id AND c.version=m.copy_version)"),q("SELECT COUNT(*) bad FROM app_entry_capacity_versions v WHERE NOT EXISTS(SELECT 1 FROM app_entry_document_operations o WHERE o.operation_id=v.operation_id)"),q("SELECT COUNT(*) bad FROM app_entry_capacity_parts p WHERE NOT EXISTS(SELECT 1 FROM app_entry_capacity_versions v WHERE v.operation_id=p.operation_id)")]);
  if([link,mark,operation,parts].some(x=>one(x).bad!==0))fail('RELATIONS');
 }
 return {guards,digest:dig.digest('hex'),count,raw};
}
async function prepare(read){
 const before=await snapshot(read,'current'),start=[guard(anchor),schemaGuard('current'),...before.guards,...relationGuards()],end=[schemaGuard('capacity'),...before.guards,...relationGuards(),guard('(SELECT COUNT(*) FROM app_entry_capacity_versions)=0 AND (SELECT COUNT(*) FROM app_entry_capacity_parts)=0 AND (SELECT COUNT(*) FROM app_entry_capacity_copy_links)=0 AND (SELECT COUNT(*) FROM app_entry_capacity_mark_rows)=0')];
 const plan=[...start,...statements(),...end];
 if(plan.length>MAX_STATEMENTS||Buffer.byteLength(JSON.stringify({batch:plan}))>MAX_BATCH||plan.some(s=>Buffer.byteLength(s.sql)>100000||s.params.length>100||s.params.some(v=>Buffer.byteLength(v)>100000)))fail('BATCH_CAPACITY');
 return {before,plan,digest:hash(JSON.stringify(plan))};
}
function authorize(env,event){
 const i=event?.inputs??{},required=['expected_sha','stage_run_id','expected_deployment','expected_version','permit_record'];
 const work=[INSTALL,INSPECT].find(x=>env.GITHUB_WORKFLOW_REF===REPO+'/'+x+'@refs/heads/main');
 if(!work||Object.keys(i).sort().join()!==required.sort().join()||!sha(i.expected_sha)||!uid(i.expected_deployment)||!uid(i.expected_version)||!num(i.stage_run_id)||!num(i.permit_record)||env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_ACTOR_ID!==String(OWNER)||!num(env.GITHUB_RUN_ID)||env.GITHUB_SHA!==i.expected_sha||event?.sender?.id!==OWNER||event?.repository?.full_name!==REPO||!['main','refs/heads/main'].includes(event?.ref))fail('OWNER_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1Token,ZS_APP_STAGE_WORKER_TOKEN:workerToken,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,GH_TOKEN:gh}=env;
 if(env.ZS_APP_STAGE_ORIGIN!==ORIGIN||env.ZS_APP_STAGE_READY!=='true'||!(/^[a-f0-9]{32}$/.test(account||''))||!uid(id)||![d1Token,workerToken,analytics,gh].every(token)||new Set([d1Token,workerToken,analytics,gh]).size!==4)fail('TARGET');
 return {account,id,d1Token,workerToken,analytics,gh,inputs:i,runId:env.GITHUB_RUN_ID,workflow:work,mode:work===INSTALL?'install':'inspect'};
}
const permitText=(i,mode)=>'Q29-T01-STAGE-'+(mode==='install'?'INSTALL':'RECOVERY-INSPECT')+'-V1 main='+i.expected_sha+' stageRun='+i.stage_run_id+' deployment='+i.expected_deployment+' version='+i.expected_version;
function verifyPermit(c,comment,now){const at=Date.parse(comment?.created_at);if(comment?.id!==Number(c.inputs.permit_record)||comment?.user?.id!==OWNER||comment.issue_url!=='https://api.github.com/repos/'+REPO+'/issues/'+ISSUE||comment.body!==permitText(c.inputs,c.mode)||!Number.isFinite(at)||comment.updated_at!==comment.created_at||now-at<0||now-at>30*60000)fail('PERMIT');}
function fixedMain(expected){const git=(...args)=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();if(git('rev-parse','HEAD')!==expected||git('ls-remote','origin','refs/heads/main')!==expected+'\trefs/heads/main')fail('MAIN_MOVED');}
async function run({env,event,fetcher=fetch,assertMain=fixedMain,quota=require('./d1-quota-preflight.cjs').checkQuota,clock=()=>new Date(),report=console.log}={}){
 const c=authorize(env,event),i=c.inputs,base='https://api.cloudflare.com/client/v4/accounts/'+c.account,rest='/d1/database/'+c.id,worker='/workers/scripts/'+NAME,github='https://api.github.com/repos/'+REPO+'/';
 let usedRead=0,usedWrite=0,attempt=false;
 async function get(url,key){let res,b;try{res=await fetcher(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+key,accept:'application/json'},signal:AbortSignal.timeout(15000)});b=await res.json();}catch{fail('READ_UNKNOWN');}if(!res?.ok||res.redirected!==false||b?.success===false)fail('READ_UNKNOWN');return url.startsWith(base)?b.result:b;}
 const gh=p=>get(github+p,c.gh),cf=(p,t=c.workerToken)=>get(base+p,t);
 const day=clock().toISOString().slice(0,10);
 function fresh(r){const age=clock().getTime()-Date.parse(r?.observedAt);if(!r?.withinReserve||r.day!==day||clock().toISOString().slice(0,10)!==day||!Number.isFinite(age)||age<0||age>60000||!Number.isSafeInteger(r.rowsRead)||r.rowsRead<0||!Number.isSafeInteger(r.rowsWritten)||r.rowsWritten<0||r.rowsRead+MAX_READ>=3500000||r.rowsWritten+MAX_WRITE>=70000)fail('QUOTA');return r;}
 let reserved;
 async function batch(plan,write=false){if(write&&(attempt||c.mode!=='install'))fail('NO_RETRY');if(!reserved||usedRead>=MAX_READ||usedWrite>=MAX_WRITE||clock().toISOString().slice(0,10)!==day)fail('QUOTA');if(write)attempt=true;
  let r,b;try{r=await fetcher(base+rest+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)});b=await r.json();}catch{fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');}
  if(!r?.ok||r.redirected!==false||b?.success!==true||b?.errors?.length||!Array.isArray(b.result)||b.result.length!==plan.length)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');
  for(const [k,x] of b.result.entries()){if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0||(!write&&x.meta.rows_written!==0)||plan[k].sql.startsWith('SELECT CASE WHEN (')&&x.results[0]?.authorized!==1)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');usedRead+=x.meta.rows_read;usedWrite+=x.meta.rows_written;}
  if(usedRead>MAX_READ||usedWrite>MAX_WRITE)fail(write?'RESULT_UNKNOWN_NO_RETRY':'QUOTA');return b.result.map(x=>x.results);
 }
 const read=plan=>{if(plan.some(p=>!(/^SELECT |^WITH manifest AS /.test(p.sql))||p.sql.includes(';')&&p.sql!==schemaGuard('current').sql))fail('READ_ONLY');return batch(plan);};
 async function surface(){
  const d=activeVersion(await cf(worker+'/deployments'));if(d.version!==i.expected_version||d.deployment!==i.expected_deployment)fail('ACTIVE_VERSION');
  const s=await cf(worker+'/settings'),b=s?.bindings;if(!Array.isArray(b)||b.filter(x=>x.name==='APP_NATIVE_BFF_DB'&&x.type==='d1'&&(x.id??x.database_id)===c.id).length!==1||b.filter(x=>x.name==='APP_NATIVE_BFF_DB').length!==1||b.some(x=>x.name==='APP_NATIVE_DB'||x.name.startsWith('ZS_APP_PRODUCTION_'))||!w.entryStageCoreFromSurface({settings:s}))fail('BINDING');
  const h=await fetcher(ORIGIN+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!h?.ok||h.redirected!==false||h.headers.get('x-zs-q29-source-revision')!==i.expected_sha||h.headers.get('x-zs-q29-ledger-mode')!=='certified')fail('HEALTH');const body=await h.json();if(body?.ok!==true||body.service!=='business-stage-schedule'||body.d1!==true||body.businessEnabled!==false||body.scheduleEnabled!==true)fail('HEALTH');
  return hash(JSON.stringify([d,b.map(x=>[x.name,x.type,x.id??x.database_id??x.text??null]).sort()]));
 }
 assertMain(i.expected_sha);
 const initial=await gh('issues/comments/'+i.permit_record);verifyPermit(c,initial,clock().getTime());const stage=await gh('actions/runs/'+i.stage_run_id),current=await gh('actions/runs/'+c.runId),jobs=await gh('actions/runs/'+i.stage_run_id+'/jobs?filter=latest&per_page=100'),prior=await gh('actions/workflows/'+c.workflow.split('/').at(-1)+'/runs?branch=main&event=workflow_dispatch&head_sha='+i.expected_sha+'&per_page=100');
 verifyRun(c,stage,jobs,current,prior);const complete=Date.parse(stage.updated_at);if(!Number.isFinite(complete)||clock().getTime()-complete<120000||Date.parse(initial.created_at)<complete)fail('STAGE_SETTLE');
 const db=await cf(rest,c.d1Token);if(db?.name!==DBNAME||db.uuid!==c.id||!Number.isSafeInteger(db.file_size)||db.file_size<0||db.file_size>MAX_DB_BYTES)fail('DB_ID_OR_SIZE');
 const sig=await surface();reserved=fresh(await quota({account:c.account,token:c.analytics,fetcher,now:clock().getTime()}));
 if(c.mode==='inspect'){
  let version;try{const [inv]=await read([q(w.namespaceSql)]);version=w.entrySchemaState(()=>inv);if(!['current','capacity'].includes(version))fail('RECOVERY_SCOPE');const info=await snapshot(read,version);if(await surface()!==sig)fail('SURFACE_CHANGED');assertMain(i.expected_sha);const summary={classification:version==='current'?'UNCHANGED_LEGACY_NO_RETRY':'CAPACITY_RETAIN_COMPATIBLE_VERSION',count:info.count,raw:info.raw,rowsRead:usedRead,rowsWritten:0,retryAllowed:false};report('T01_STAGE_RECOVERY_RESULT '+JSON.stringify(summary));return summary;}catch{fail('RECOVERY_STOP_NO_RETRY');}
 }
 const p=await prepare(read);
 const at=clock().toISOString(),pointPath=rest+'/time_travel/bookmark?timestamp='+encodeURIComponent(at),point=await cf(pointPath,c.d1Token),again=await cf(pointPath,c.d1Token);if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark)||again?.bookmark!==point.bookmark)fail('RESTORE_POINT');
 report('T01_STAGE_RESTORE_POINT '+JSON.stringify({at,digest:hash(point.bookmark)}));
 assertMain(i.expected_sha);verifyPermit(c,await gh('issues/comments/'+i.permit_record),clock().getTime());if(await surface()!==sig)fail('SURFACE_CHANGED');reserved=fresh(await quota({account:c.account,token:c.analytics,fetcher,now:clock().getTime()}));assertMain(i.expected_sha);fresh(reserved);if(usedRead>=MAX_READ/2)fail('QUOTA');
 report('T01_STAGE_INSTALL_INTENT_ONCE '+JSON.stringify({files:p.before.count,raw:p.before.raw,plan:p.digest,statements:p.plan.length}));
 await batch(p.plan,true);
 try{const post=await snapshot(read,'capacity');if(post.digest!==p.before.digest||post.raw!==p.before.raw||post.count!==p.before.count||await surface()!==sig)fail('POSTCHECK');assertMain(i.expected_sha);const summary={classification:'CAPACITY_INSTALLED_RETAIN_COMPATIBLE_VERSION',files:post.count,raw:post.raw,rowsRead:usedRead,rowsWritten:usedWrite,retryAllowed:false};report('T01_STAGE_INSTALL_COMPLETE '+JSON.stringify(summary));return summary;}catch{fail('RESULT_UNKNOWN_NO_RETRY');}
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^T01_STAGE_[A-Z_]+$/.test(e?.message||'')?e.message:'T01_STAGE_STOP_NO_RETRY');process.exitCode=1;});
module.exports={q,guard,anchor,schemaGuard,statements,snapshot,prepare,authorize,verifyPermit,permitText,run,INSTALL,INSPECT,MAX_READ,MAX_WRITE};
