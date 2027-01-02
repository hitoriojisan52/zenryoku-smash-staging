'use strict';
// Fixed validation-only candidate. No automatic DB restore, upload, LINE, or retry.
const fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const w=require('./tournament-entry-deployment-witness.cjs'),{activeVersion}=require('./tournament-entry-stage-upgrade.cjs'),{verifyRun}=require('./q29-stage-ledger-migration.cjs');
const {Q29_STAGE_ORIGIN:ORIGIN}=require('../d1-staging/app-native/stage-ledger-rollout.mjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER=357278270,ISSUE=731,NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const INSTALL='.github/workflows/q29-stage-entry-capacity-install.yml',INSPECT='.github/workflows/q29-stage-entry-capacity-inspect.yml';
const indexMode=mode=>['read-index-install','read-index-inspect'].includes(mode);
const indexPrefix=mode=>'Q29-A03-STAGE-READ-INDEX-'+(mode==='read-index-inspect'?'INSPECT':'INSTALL')+'-V1';
const runLabel=mode=>indexMode(mode)?'Q29 A03 stage '+mode+' ':'T01 stage '+mode+' ';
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
const oldVersion=v=>['current','capacity'].includes(v);
const tables=v=>w.expectedEntrySchema(v).filter(x=>x[0]==='table').map(x=>x[1]).sort();
// Only exact known archive tables. BEFORE INSERT also fences INSERT OR REPLACE
// independent of recursive_triggers. Never modify application schema or rows.
const FENCE_PREFIX='zs_t01_archive_fence_';
function fenceDefinitions(v){if(!oldVersion(v))fail('FENCE_VERSION');return tables(v).flatMap(t=>['INSERT','UPDATE','DELETE'].map(op=>{if(!/^app_entry_[a-z_0-9]+$/.test(t))fail('FENCE_TABLE');const name=FENCE_PREFIX+t+'_'+op.toLowerCase();return ['trigger',name,t,"CREATE TRIGGER "+name+" BEFORE "+op+" ON "+t+" BEGIN SELECT RAISE(ABORT,'T01_ARCHIVE_FROZEN'); END"];}));}
function fenceGuard(v=null){const rows=v===null?[]:fenceDefinitions(v);return guard("NOT EXISTS(SELECT type,name,tbl_name,trim(sql) FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*' EXCEPT SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]') FROM json_each(?)) AND (SELECT COUNT(*) FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*')=CAST(? AS INTEGER)",JSON.stringify(rows),rows.length);}
const makeFenceFor=(v,a)=>[guard(a),schemaGuard(v),fenceGuard(),...relationGuards(v),...fenceDefinitions(v).map(r=>q(r[3])),fenceGuard(v)];
const dropFence=v=>fenceDefinitions(v).map(r=>q("DROP TRIGGER "+r[1]));
const clearFenceFor=(v,a)=>[guard(a),schemaGuard(v),fenceGuard(v),...dropFence(v),fenceGuard()];
const makeFence=v=>makeFenceFor(v,anchor),clearFence=v=>clearFenceFor(v,anchor);
const omitted={app_entry_guidance_originals:'file_base64',app_entry_originals:'file_base64',app_entry_submission_copies:'file_base64',app_entry_capacity_parts:'data'};
function offline(v){const d=new DatabaseSync(':memory:');d.exec('PRAGMA foreign_keys=ON;CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER)');d.exec(fs.readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8'));d.exec(w.migrationSql());if(v==='capacity'||v==='capacity-upload')d.exec(fs.readFileSync(w.capacityMigrationFile,'utf8'));if(v==='capacity-upload')d.exec(fs.readFileSync(w.uploadMigrationFile,'utf8'));return d;}
function statements(v){if(!oldVersion(v))fail('VERSION');const d=offline(v),out=[];try{for(const file of [...(v==='current'?[w.capacityMigrationFile]:[]),w.uploadMigrationFile]){let rest=fs.readFileSync(file,'utf8');while(rest.trim()){const p=d.prepare(rest),sql=p.sourceSQL;if(!sql||!rest.startsWith(sql)||!sql.trimEnd().endsWith(';')||!/^CREATE (TABLE|VIEW|INDEX|TRIGGER) app_entry_(capacity|upload)_/.test(sql.replace(/^(?:\s|--[^\n]*(?:\n|$))+/,'').trim()))fail('DDL');p.run();out.push(q(sql.trim()));rest=rest.slice(sql.length);}}if(out.length!==(v==='current'?50:22)||w.entrySchemaState(x=>d.prepare(x).all())!=='capacity-upload')fail('DDL_SCHEMA');return out;}finally{d.close();}}
async function witness(read,v){const cache=new Map();for(let i=0;i<20;i++){let missing;try{w.inspectEntryDeployment(sql=>{if(!cache.has(sql)){missing=sql;throw Error('missing');}return cache.get(sql)},{expect:'ready',version:v});return;}catch(e){if(!missing)throw e;}cache.set(missing,(await read([q(missing)]))[0]);}fail('WITNESS');}
const one=x=>{if(!Array.isArray(x)||x.length!==1||!x[0])fail('SHAPE');return x[0];};
const relationSql=[w.rewardMismatchSql,w.currentClaimsMismatchSql,w.scheduleMismatchSql,
 ...['app_entry_originals','app_entry_guidance_originals','app_entry_submission_copies','app_entry_copy_originals','app_entry_submission_marks','app_entry_shared_layouts'].map(t=>"SELECT COUNT(*) bad FROM pragma_foreign_key_check('"+t+"')")];
const capacityRelationSql=[
 "SELECT COUNT(*) bad FROM app_entry_capacity_copy_links l WHERE NOT EXISTS(SELECT 1 FROM app_entry_capacity_copies c WHERE c.tournament_id=l.tournament_id AND c.version=l.copy_version AND c.part_count>0) OR NOT EXISTS(SELECT 1 FROM app_entry_capacity_originals o WHERE o.tournament_id=l.tournament_id AND o.version=l.original_version)",
 "SELECT COUNT(*) bad FROM app_entry_capacity_mark_rows m WHERE NOT EXISTS(SELECT 1 FROM app_entry_capacity_copies c WHERE c.tournament_id=m.tournament_id AND c.version=m.copy_version)",
 "SELECT COUNT(*) bad FROM app_entry_capacity_versions v WHERE NOT EXISTS(SELECT 1 FROM app_entry_document_operations o WHERE o.operation_id=v.operation_id)",
 "SELECT COUNT(*) bad FROM app_entry_capacity_parts p WHERE NOT EXISTS(SELECT 1 FROM app_entry_capacity_versions v WHERE v.operation_id=p.operation_id)"];
const relationGuards=v=>[...relationSql,...(v==='current'?[]:capacityRelationSql)].map(x=>guard('(SELECT bad FROM ('+x+'))=0'));

const exactRowGuard=(t,c,rows,previous)=>{const last=rows.at(-1)[0],actual='SELECT json_array(rowid,'+c.join(',')+') FROM '+t+' WHERE rowid>CAST(? AS INTEGER) AND rowid<=CAST(? AS INTEGER)';return guard('NOT EXISTS('+actual+' EXCEPT SELECT json(value) FROM json_each(?)) AND (SELECT COUNT(*) FROM '+t+' WHERE rowid>CAST(? AS INTEGER) AND rowid<=CAST(? AS INTEGER))=CAST(? AS INTEGER)',previous,last,JSON.stringify(rows),previous,last,rows.length);};
async function snapshot(read,v,base=v,{frozen=false,digestOnly=false,batchedReads=false}={}){if(!oldVersion(base)||!['current','capacity','capacity-upload'].includes(v))fail('VERSION');await witness(read,v);if(one((await read([fenceGuard(frozen?base:null)]))[0]).authorized!==1)fail('ARCHIVE_FENCE_STATE');for(const r of await read(relationGuards(v)))if(one(r).authorized!==1)fail('RELATION');const d=offline(base),h=crypto.createHash('sha256'),guards=[],rawGuards=[];let files=0,bytes=0;const ddlCount=base==='current'?50:22,maxGuards=Math.floor((300-ddlCount-4-relationGuards(base).length-relationGuards('capacity-upload').length-(frozen?fenceDefinitions(base).length+1:0))/2);const bound=extra=>{if(guards.length+extra>maxGuards)fail('BATCH_CAP_EARLY');};
try{const tableList=tables(base),countQuery=t=>q('SELECT COUNT(*) n FROM (SELECT 1 FROM '+t+' LIMIT 5001)'),counts=batchedReads?await read(tableList.map(countQuery)):null;
if(batchedReads&&(!Array.isArray(counts)||counts.length!==tableList.length))fail('COUNT_BATCH');
const countsByTable=new Map(),manifestKinds=new Map([['app_entry_guidance_originals','guidance'],['app_entry_originals','original'],['app_entry_submission_copies','copy'],...(base==='capacity'?[['app_entry_capacity_versions','split']]:[])]),expectedManifest=new Map();
const manifestFields=(kind,r)=>[r.operation_id,r.size_bytes,r.content_hash,kind==='split'?r.part_count:0,...(kind==='split'?[r.kind]:[])];
if(batchedReads){
 let n=0;for(const [ti,t] of tableList.entries()){const count=one(counts[ti]).n;if(!Number.isSafeInteger(count)||count<0||count>5000)fail('ROW_CAP');if(manifestKinds.has(t)){n+=count;expectedManifest.set(t,new Map());}}
 if(n>MAX_FILES)fail('FILE_CAP');
}
for(const [ti,t] of tableList.entries()){const cols=d.prepare('PRAGMA table_info('+t+')').all().map(x=>x.name).filter(x=>x!==omitted[t]);if(cols.some(x=>!/^[a-z_][a-z_0-9]*$/.test(x)))fail('COLUMN');const count=one(batchedReads?counts[ti]:(await read([countQuery(t)]))[0]).n;if(!Number.isSafeInteger(count)||count<0||count>5000)fail('ROW_CAP');countsByTable.set(t,count);if(!frozen&&!digestOnly)bound(1+Math.ceil(count/16));guards.push(guard('(SELECT COUNT(*) FROM '+t+')=CAST(? AS INTEGER)',count));h.update(JSON.stringify([t,count])+'\n');let last=0,done=0;
while(done<count){const rows=(await read([q('SELECT rowid rid,'+cols.join(',')+' FROM '+t+' WHERE rowid>CAST(? AS INTEGER) ORDER BY rowid LIMIT 16',last)]))[0];if(!rows.length||done+rows.length>count||batchedReads&&rows.length!==Math.min(16,count-done)||rows.some((x,i)=>!Number.isSafeInteger(x.rid)||x.rid<=(i?rows[i-1].rid:last)))fail('PAGE');if(batchedReads&&expectedManifest.has(t)){const expected=expectedManifest.get(t),kind=manifestKinds.get(t);for(const r of rows){if(typeof r.operation_id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(r.operation_id)||expected.has(r.operation_id))fail('MANIFEST_BATCH');expected.set(r.operation_id,manifestFields(kind,r));}}const a=rows.map(x=>[x.rid,...cols.map(k=>x[k])]);for(const row of a)h.update(JSON.stringify(row)+'\n');if(frozen||digestOnly){last=a.at(-1)[0];done+=a.length;continue;}let section=[];for(const row of a){if(section.length&&Buffer.byteLength(JSON.stringify([...section,row]))>70000){bound(1);guards.push(exactRowGuard(t,cols,section,last));last=section.at(-1)[0];section=[];}if(Buffer.byteLength(JSON.stringify(row))>70000)fail('ROW_SIZE');section.push(row);}if(section.length){bound(1);guards.push(exactRowGuard(t,cols,section,last));last=section.at(-1)[0];}done+=a.length;}
}
const manifests=[['guidance','app_entry_guidance_originals'],['original','app_entry_originals'],['copy','app_entry_submission_copies'],...(base==='capacity'?[['split','app_entry_capacity_versions']]:[])],manifestQuery=([kind,t])=>{const op=batchedReads?"CASE WHEN typeof(operation_id)='text' AND length(CAST(operation_id AS BLOB)) BETWEEN 1 AND 100 AND operation_id NOT GLOB '*[^A-Za-z0-9_-]*' THEN operation_id ELSE NULL END AS operation_id":'operation_id';return q('SELECT '+(kind==='split'?'kind,':'')+op+',size_bytes,content_hash,'+(kind==='split'?'part_count':'0 part_count')+' FROM '+t+' ORDER BY '+(batchedReads?t+'.operation_id':'operation_id'));};
if(batchedReads&&manifests.reduce((n,[,t])=>n+countsByTable.get(t),0)>MAX_FILES)fail('FILE_CAP');
const combined=batchedReads?await read(manifests.map(manifestQuery)):null;
if(batchedReads&&(!Array.isArray(combined)||combined.length!==manifests.length))fail('MANIFEST_BATCH');
for(const [mi,[kind,t]] of manifests.entries()){const rows=batchedReads?combined[mi]:(await read([manifestQuery([kind,t])]))[0];if(batchedReads){const expected=expectedManifest.get(t);if(!Array.isArray(rows)||rows.length!==countsByTable.get(t)||rows.length!==expected.size||rows.some((r,i)=>!r||typeof r.operation_id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(r.operation_id)||Object.keys(r).sort().join(',')!==(kind==='split'?'content_hash,kind,operation_id,part_count,size_bytes':'content_hash,operation_id,part_count,size_bytes')||kind!=='split'&&r.part_count!==0||i>0&&rows[i-1].operation_id>=r.operation_id||!expected.has(r.operation_id)||JSON.stringify(expected.get(r.operation_id))!==JSON.stringify(manifestFields(kind,r))))fail('MANIFEST_BATCH');}for(const r of rows){const parts=(await read([q(kind==='split'?'SELECT part_no,data FROM app_entry_capacity_parts WHERE operation_id=? ORDER BY part_no':'SELECT 0 part_no,file_base64 data FROM '+t+' WHERE operation_id=?',r.operation_id)]))[0];w.verifyCapacityArchiveFile({...r,kind:kind==='split'?r.kind:kind},parts);
 // INSERT OR REPLACE can bypass a DELETE trigger when recursive triggers
 // are disabled. For direct migration compare every raw byte before the
 // CREATE-only DDL in the same batch. For large archives install a separate
 // verified BEFORE INSERT/UPDATE/DELETE fence, then verify it pre/post.
 if(!frozen&&!digestOnly){for(const part of parts){const raw=part.data,condition=kind==='split'?' FROM '+t.replace('versions','parts')+' WHERE operation_id=? AND part_no=CAST(? AS INTEGER)':' FROM '+t+' WHERE operation_id=?',key=kind==='split'?[r.operation_id,part.part_no]:[r.operation_id],column=kind==='split'?'data':'file_base64';rawGuards.push(guard('(SELECT length('+column+')'+condition+')=CAST(? AS INTEGER)',...key,raw.length));for(let i=0;i<raw.length;i+=60000)rawGuards.push(guard('(SELECT substr('+column+',CAST(? AS INTEGER),CAST(? AS INTEGER))'+condition+')=?',i+1,Math.min(60000,raw.length-i),...key,raw.slice(i,i+60000)));if(rawGuards.length>300||Buffer.byteLength(JSON.stringify(rawGuards))>4*1024*1024)fail('RAW_BATCH_CAP_FENCE_REQUIRED');}}
 files++;bytes+=r.size_bytes;if(files>400||bytes>262144000)fail('FILE_CAP');h.update(JSON.stringify([t,r])+'\n');}}
if(frozen&&one((await read([fenceGuard(base)]))[0]).authorized!==1)fail('ARCHIVE_FENCE_STATE');return {guards,rawGuards,digest:h.digest('hex'),count:files,raw:bytes};}finally{d.close();}}
function newTables(v){return tables('capacity-upload').filter(t=>!tables(v).includes(t));}
const checkBatch=batch=>{if(batch.length>300||Buffer.byteLength(JSON.stringify({batch}))>4*1024*1024||batch.some(x=>Buffer.byteLength(x.sql)>100000||x.params.length>100||x.params.some(p=>Buffer.byteLength(p)>100000)))fail('BATCH_CAP');};
async function prepareForAnchor(read,v,{frozen=false,batchedReads=false}={},a=anchor){if(v===undefined){const [inv]=await read([q(w.namespaceSql)]);v=w.entrySchemaState(()=>inv);}if(!oldVersion(v))fail('VERSION');const before=await snapshot(read,v,v,{frozen,batchedReads});const empty=guard(newTables(v).map(t=>'(SELECT COUNT(*) FROM '+t+')=0').join(' AND ')),lock=[fenceGuard(frozen?v:null)];
 const batch=[guard(a),schemaGuard(v),...lock,...relationGuards(v),...before.guards,...before.rawGuards,...statements(v),schemaGuard('capacity-upload'),...lock,...before.guards,...relationGuards('capacity-upload'),empty,...(frozen?[...dropFence(v),fenceGuard()]:[])];checkBatch(batch);return {before,plan:batch,digest:hash(JSON.stringify(batch)),newTables:newTables(v),version:v};}
const prepare=(read,v,options)=>prepareForAnchor(read,v,options,anchor);
// Separate fixed production anchor from the already reviewed ledger path;
// no changes to the stage admission, execution, or permitted transports.
const prodAnchor=require('./q29-stage-ledger-migration.cjs').productionAnchor;
const prepareProduction=(read,v,options)=>prepareForAnchor(read,v,{...options,batchedReads:true},prodAnchor);
const makeProductionFence=v=>makeFenceFor(v,prodAnchor),clearProductionFence=v=>clearFenceFor(v,prodAnchor);
function authorize(env,event){
 const work=[INSTALL,INSPECT].find(x=>env.GITHUB_WORKFLOW_REF===REPO+'/'+x+'@refs/heads/main');
 // Keep the historical #731 permits and event path unchanged; the new fixed
 // operations use distinct scopes, cannot dispatch arbitrary SQL or archive DDL.
 const idx=work===INSTALL&&event?.issue?.number===745&&['read-index-install','read-index-inspect'].find(mode=>typeof event?.comment?.body==='string'&&event.comment.body.startsWith(indexPrefix(mode)+' main='));
 const mode=idx||(work===INSTALL?'install':'inspect'),issue=indexMode(mode)?745:ISSUE;
 const prefix=indexMode(mode)?indexPrefix(mode):'Q29-T01-STAGE-'+(mode==='install'?'INSTALL':'RECOVERY-INSPECT')+'-V2';
 const m=typeof event?.comment?.body==='string'&&event.comment.body.match(new RegExp('^'+prefix+' main=([0-9a-f]{40}) stageRun=([1-9][0-9]{0,14}) deployment=([a-f0-9-]{36}) version=([a-f0-9-]{36}) agent=Dot$'));
 const i=m?{expected_sha:m[1],stage_run_id:m[2],expected_deployment:m[3],expected_version:m[4],permit_record:String(event.comment.id)}:{},required=['expected_sha','stage_run_id','expected_deployment','expected_version','permit_record'];

 if(!work||Object.keys(i).sort().join()!==required.sort().join()||!sha(i.expected_sha)||!uid(i.expected_deployment)||!uid(i.expected_version)||!num(i.stage_run_id)||!num(i.permit_record)||env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='issue_comment'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_ACTOR_ID!==String(OWNER)||!num(env.GITHUB_RUN_ID)||env.GITHUB_SHA!==i.expected_sha||event?.sender?.id!==OWNER||event?.repository?.full_name!==REPO||event?.action!=='created'||event?.repository?.id!==1459765623||event?.issue?.number!==issue||event.issue.state!=='open'||event.issue.pull_request||event.comment?.user?.id!==OWNER||event.comment?.author_association!=='OWNER')fail('OWNER_SCOPE');
 if(indexMode(mode)&&(env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||env.GITHUB_REPOSITORY_ID!=='1459765623'||env.GITHUB_JOB!=='apply'))fail('INDEX_EXECUTION_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1Token,ZS_APP_STAGE_WORKER_TOKEN:workerToken,ZS_APP_STAGE_DO_METADATA_TOKEN:doMetadataToken,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,GH_TOKEN:gh}=env;
 if(env.ZS_APP_STAGE_ORIGIN!==ORIGIN||env.ZS_APP_STAGE_READY!=='true'||account!==ACCOUNT||!uid(id)||![d1Token,workerToken,doMetadataToken,analytics,gh].every(token)||new Set([d1Token,workerToken,doMetadataToken,analytics,gh]).size!==5)fail('TARGET');
 return {account,id,d1Token,workerToken,doMetadataToken,analytics,gh,inputs:i,runId:env.GITHUB_RUN_ID,workflow:work,mode};
}
const permitText=(i,mode)=>(indexMode(mode)?indexPrefix(mode):'Q29-T01-STAGE-'+(mode==='install'?'INSTALL':'RECOVERY-INSPECT')+'-V2')+' main='+i.expected_sha+' stageRun='+i.stage_run_id+' deployment='+i.expected_deployment+' version='+i.expected_version+' agent=Dot';
function verifyPermit(c,comment,now){const at=Date.parse(comment?.created_at);if(comment?.id!==Number(c.inputs.permit_record)||comment?.user?.id!==OWNER||comment.issue_url!=='https://api.github.com/repos/'+REPO+'/issues/'+(indexMode(c.mode)?745:ISSUE)||indexMode(c.mode)&&comment.author_association!=='OWNER'||comment.body!==permitText(c.inputs,c.mode)||!Number.isFinite(at)||comment.updated_at!==comment.created_at||now-at<0||now-at>30*60000)fail('PERMIT');}
function fixedMain(expected){const git=(...args)=>cp.execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();if(git('rev-parse','HEAD')!==expected||git('ls-remote','origin','refs/heads/main')!==expected+'\trefs/heads/main')fail('MAIN_MOVED');}
async function run({env,event,fetcher=fetch,assertMain=fixedMain,quota=require('./d1-quota-preflight.cjs').checkQuota,clock=()=>new Date(),report=console.log}={}){
 const c=authorize(env,event),i=c.inputs,base='https://api.cloudflare.com/client/v4/accounts/'+c.account,rest='/d1/database/'+c.id,worker='/workers/scripts/'+NAME,github='https://api.github.com/repos/'+REPO+'/';
 let usedRead=0,usedWrite=0,attempt=false,fenceAttempt=false,cleanupAttempt=false,stageRevision=i.expected_sha;
 async function get(url,key,full=false){let res,b;try{res=await fetcher(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+key,accept:'application/json'},signal:AbortSignal.timeout(15000)});b=await res.json();}catch{fail('READ_UNKNOWN');}if(!res?.ok||res.redirected!==false||b?.success===false||indexMode(c.mode)&&url.startsWith(base)&&b?.success!==true)fail('READ_UNKNOWN');return url.startsWith(base)&&!full?b.result:b;}
 const gh=p=>get(github+p,c.gh),cf=(p,t=c.workerToken)=>get(base+p,t);
 const day=clock().toISOString().slice(0,10);
 function fresh(r){const age=clock().getTime()-Date.parse(r?.observedAt);if(!r?.withinReserve||r.day!==day||clock().toISOString().slice(0,10)!==day||!Number.isFinite(age)||age<0||age>60000||!Number.isSafeInteger(r.rowsRead)||r.rowsRead<0||!Number.isSafeInteger(r.rowsWritten)||r.rowsWritten<0||r.rowsRead+MAX_READ>=3500000||r.rowsWritten+MAX_WRITE>=70000)fail('QUOTA');return r;}
 let reserved;
 async function batch(plan,phase=null,raw=false){const write=phase!==null;if(write&&((c.mode!=='install'&&!(c.mode==='read-index-install'&&phase==='install'))||!['fence','install','cleanup'].includes(phase)||phase==='fence'&&(fenceAttempt||attempt||cleanupAttempt)||phase==='install'&&(attempt||cleanupAttempt)||phase==='cleanup'&&(!fenceAttempt||attempt||cleanupAttempt)))fail('NO_RETRY');if(write)checkBatch(plan);if(!reserved||usedRead>=MAX_READ||usedWrite>=MAX_WRITE||clock().toISOString().slice(0,10)!==day)fail('QUOTA');if(!write&&clock().getTime()-Date.parse(reserved.observedAt)>60000)reserved=fresh(await quota({account:c.account,token:c.analytics,fetcher,now:clock().getTime()}));if(phase==='fence')fenceAttempt=true;if(phase==='install')attempt=true;if(phase==='cleanup')cleanupAttempt=true;
  let r,b;try{r=await fetcher(base+rest+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch:plan}),signal:AbortSignal.timeout(30000)});b=await r.json();}catch{fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');}
  if(!r?.ok||r.redirected!==false||b?.success!==true||b?.errors?.length||indexMode(c.mode)&&!(b.errors==null||Array.isArray(b.errors)&&b.errors.length===0)||!Array.isArray(b.result)||b.result.length!==plan.length)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');
  for(const [k,x] of b.result.entries()){if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0||(!write&&x.meta.rows_written!==0)||plan[k].sql.endsWith('END AS authorized')&&x.results[0]?.authorized!==1)fail(write?'RESULT_UNKNOWN_NO_RETRY':'READ_UNKNOWN');usedRead+=x.meta.rows_read;usedWrite+=x.meta.rows_written;}
  if(usedRead>MAX_READ||usedWrite>MAX_WRITE)fail(write?'RESULT_UNKNOWN_NO_RETRY':'QUOTA');return raw?b:b.result.map(x=>x.results);
 }
 const read=(plan,raw=false)=>{if(plan.some(p=>!(/^SELECT |^WITH manifest AS /.test(p.sql))||p.sql.includes(';')&&p.sql!==schemaGuard('current').sql))fail('READ_ONLY');return batch(plan,null,raw);};
 async function surface(){
  const d=activeVersion(await cf(worker+'/deployments'));if(d.version!==i.expected_version||d.deployment!==i.expected_deployment)fail('ACTIVE_VERSION');
  const s=await cf(worker+'/settings'),b=s?.bindings;if(!Array.isArray(b)||b.filter(x=>x.name==='APP_NATIVE_BFF_DB'&&x.type==='d1'&&(x.id??x.database_id)===c.id).length!==1||b.filter(x=>x.name==='APP_NATIVE_BFF_DB').length!==1||b.some(x=>x.name==='APP_NATIVE_DB'||x.name.startsWith('ZS_APP_PRODUCTION_'))||!w.entryStageCoreFromSurface({settings:s}))fail('BINDING');
  const dos=b.filter(x=>x.name==='APP_NATIVE_ENTRY_TRANSFER_COMPUTE');if(dos.length!==1||dos[0].type!=='durable_object_namespace'||dos[0].class_name!=='EntryTransferCompute'||dos[0].script_name&&dos[0].script_name!==NAME||dos[0].namespace_id!==undefined&&!(/^[a-f0-9]{32}$/.test(dos[0].namespace_id)))fail('DO_SELF_BINDING');
  const inventory=await get(base+'/workers/durable_objects/namespaces?page=1&per_page=100',c.doMetadataToken,true);const ns=inventory?.result;if(inventory?.success!==true||!Array.isArray(ns)||inventory.result_info?.page!==1||inventory.result_info?.per_page!==100||inventory.result_info?.count!==ns.length||inventory.result_info?.total_count!==ns.length||ns.length>=100)fail('DO_NAMESPACE_PAGE');const self=ns.filter(x=>x.script===NAME&&x.class==='EntryTransferCompute');if(self.length!==1||!(/^[a-f0-9]{32}$/.test(self[0].id))||dos[0].namespace_id!==undefined&&self[0].id!==dos[0].namespace_id||self[0].use_sqlite!==true)fail('DO_NAMESPACE');
  const h=await fetcher(ORIGIN+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!h?.ok||h.redirected!==false||h.headers.get('x-zs-q29-source-revision')!==stageRevision||h.headers.get('x-zs-q29-ledger-mode')!=='certified'||h.headers.get('x-zs-entry-transfer-do')!=='active')fail('HEALTH');const body=await h.json();if(body?.ok!==true||body.service!=='business-stage-schedule'||body.d1!==true||body.businessEnabled!==false||body.scheduleEnabled!==true)fail('HEALTH');
  return hash(JSON.stringify([d,self[0].id,b.map(x=>[x.name,x.type,x.id??x.database_id??x.text??x.namespace_id??null]).sort()]));
 }
 assertMain(i.expected_sha);
 const initial=await gh('issues/comments/'+i.permit_record);verifyPermit(c,initial,clock().getTime());const stage=await gh('actions/runs/'+i.stage_run_id),current=await gh('actions/runs/'+c.runId),jobs=await gh('actions/runs/'+i.stage_run_id+'/jobs?filter=latest&per_page=100'),prior=await gh('actions/workflows/'+c.workflow.split('/').at(-1)+'/runs?branch=main&event=issue_comment&head_sha='+i.expected_sha+'&per_page=100');
 const priorMatching=prior?.workflow_runs?.filter(x=>typeof x.display_title==='string'&&x.display_title.startsWith(runLabel(c.mode)));
 if(!Array.isArray(prior?.workflow_runs)||prior.total_count!==prior.workflow_runs.length||!Array.isArray(priorMatching)||priorMatching.length!==1||priorMatching[0].id!==current.id||current.event!=='issue_comment'||current.display_title!==runLabel(c.mode)+i.permit_record)fail('PRIOR_ATTEMPT');
 // Same proven existing stage/run guard, with event type verified above and normalized solely for the shared function.
 // Reuse a successful deployed app only for one migration-only successor.
 // Verify exact ancestry and all changed files; don't trigger a needless Worker
 // upload just to change the migration script or its tests.
 if(indexMode(c.mode)&&(stage.head_sha!==i.expected_sha||current?.status!=='in_progress'||current?.conclusion!==null||current?.repository?.id!==1459765623||current?.head_repository?.id!==1459765623||stage?.repository?.id!==1459765623||stage?.head_repository?.id!==1459765623))fail('INDEX_STAGE_REVISION');
 if(stage.head_sha!==i.expected_sha){
  const allowed=new Set(['scripts/q29-stage-entry-capacity.cjs','tests/check-q29-stage-entry-capacity.cjs','docs/ACTIVE_TASK.md']);
  if(!sha(stage.head_sha))fail('STAGE_REVISION');
  const diff=await gh('compare/'+stage.head_sha+'...'+i.expected_sha);
  if(diff?.status!=='ahead'||diff.ahead_by!==1||diff.behind_by!==0||diff.total_commits!==1||diff.base_commit?.sha!==stage.head_sha||diff.merge_base_commit?.sha!==stage.head_sha||!Array.isArray(diff.files)||!diff.files.length||diff.files.length>allowed.size||new Set(diff.files.map(f=>f.filename)).size!==diff.files.length||diff.files.some(f=>!allowed.has(f.filename)||f.status!=='modified'||f.previous_filename))fail('STAGE_REVISION');
  stageRevision=stage.head_sha;
 }
 verifyRun(c,{...stage,head_sha:stageRevision===i.expected_sha?stage.head_sha:i.expected_sha},jobs,{...current,event:'workflow_dispatch'},{total_count:1,workflow_runs:priorMatching});const complete=Date.parse(stage.updated_at);if(!Number.isFinite(complete)||clock().getTime()-complete<120000||Date.parse(initial.created_at)<complete)fail('STAGE_SETTLE');
 const db=await cf(rest,c.d1Token);if(db?.name!==DBNAME||db.uuid!==c.id||!Number.isSafeInteger(db.file_size)||db.file_size<0||db.file_size>MAX_DB_BYTES)fail('DB_ID_OR_SIZE');
 const sig=await surface();reserved=fresh(await quota({account:c.account,token:c.analytics,fetcher,now:clock().getTime()}));
 if(c.mode==='inspect'){
  let version;try{const [inv]=await read([q(w.namespaceSql)]);version=w.entrySchemaState(()=>inv);if(!['current','capacity','capacity-upload'].includes(version))fail('RECOVERY_SCOPE');const [fences]=await read([q("SELECT type,name,tbl_name,trim(sql) sql FROM sqlite_master WHERE name GLOB 'zs_t01_archive_fence_*' ORDER BY name LIMIT 301")]);const frozen=fences.length!==0;if(frozen&&(!oldVersion(version)||JSON.stringify(fences.map(x=>[x.type,x.name,x.tbl_name,x.sql]))!==JSON.stringify(fenceDefinitions(version).sort((x,y)=>x[1]<y[1]?-1:x[1]>y[1]?1:0)))){if(await surface()!==sig)fail('SURFACE_CHANGED');assertMain(i.expected_sha);const summary={classification:'ARCHIVE_FENCE_UNRECOGNIZED_NO_RETRY',definitionCount:fences.length,rowsRead:usedRead,rowsWritten:0,retryAllowed:false};report('T01_STAGE_RECOVERY_RESULT '+JSON.stringify(summary));return summary;}const info=await snapshot(read,version,version==='capacity-upload'?'capacity':version,{digestOnly:true,frozen});if(await surface()!==sig)fail('SURFACE_CHANGED');assertMain(i.expected_sha);const summary={classification:frozen?'ARCHIVE_FENCE_RETAINED_NO_RETRY':version==='capacity-upload'?'CAPACITY_UPLOAD_RETAIN_COMPATIBLE_VERSION':'INCOMPLETE_SCHEMA_NO_RETRY',count:info.count,raw:info.raw,rowsRead:usedRead,rowsWritten:0,retryAllowed:false};report('T01_STAGE_RECOVERY_RESULT '+JSON.stringify(summary));return summary;}catch{fail('RECOVERY_STOP_NO_RETRY');}
 }
 // Q29 A03: only the fixed two-index additive overlay, using exactly the
 // verified stage schema. Unlike the archive migration, no business data or
 // archive bytes enter this one DDL plan and no fence/cleanup write exists.
 if(indexMode(c.mode)){
  const planner=require('./q29-read-index-catalog.cjs'),rawQuery=planner.productionRawQuery();
  if(rawQuery.sql!=='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512'||rawQuery.params.length!==0)fail('INDEX_READ_SCOPE');
  async function inventory(withCounts=false){
   const raw=await read([q(rawQuery.sql),...(withCounts?[q(planner.countSql)]:[]),guard(planner.stageIndexAnchor)],true);
   // Carry the actual catalog statement result/metrics into the existing exact
   // verifier; never normalize a live inventory into an expected schema.
   const catalog={success:raw.success,errors:raw.errors,result:[raw.result[0]]};
   return {catalog,counts:withCounts?one(raw.result[1].results):null};
  }
  if(c.mode==='read-index-inspect'){
   const before=await inventory();let classification;
   try{planner.verifyStageCatalog(before.catalog,'absent');classification='READ_INDEX_ABSENT_NO_RETRY';}
   catch{try{planner.verifyStageCatalog(before.catalog,'installed');classification='READ_INDEX_INSTALLED_RETAIN';}catch{fail('INDEX_CATALOG_UNKNOWN_NO_RETRY');}}
   if(await surface()!==sig)fail('SURFACE_CHANGED');assertMain(i.expected_sha);
   const summary={classification,rowsRead:usedRead,rowsWritten:0,retryAllowed:false};report('Q29_STAGE_READ_INDEX_INSPECT '+JSON.stringify(summary));return summary;
  }
  const pre=await inventory(true);planner.verifyStageCatalog(pre.catalog,'absent');const p=planner.stagePlan(pre.counts);
  if(p.reserve.reads+usedRead>=MAX_READ||p.reserve.writes+usedWrite>=MAX_WRITE)fail('INDEX_BUDGET');
  const at=clock().toISOString(),pointPath=rest+'/time_travel/bookmark?timestamp='+encodeURIComponent(at),point=await cf(pointPath,c.d1Token),again=await cf(pointPath,c.d1Token);
  if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark)||again?.bookmark!==point.bookmark)fail('RESTORE_POINT');
  report('Q29_STAGE_READ_INDEX_RESTORE_POINT '+JSON.stringify({at,digest:hash(point.bookmark)}));
  await beforeWrite();
  if(p.reserve.reads+usedRead>=MAX_READ||p.reserve.writes+usedWrite>=MAX_WRITE||reserved.rowsRead+p.reserve.reads>=3500000||reserved.rowsWritten+p.reserve.writes>=70000)fail('INDEX_BUDGET');
  report('Q29_STAGE_READ_INDEX_INSTALL_INTENT_ONCE '+JSON.stringify({plan:p.digest,beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,statements:p.plan.length,reserve:p.reserve}));
  await batch(p.plan,'install');
  try{
   const after=await inventory();planner.verifyStageCatalog(after.catalog,'installed');
   if(await surface()!==sig)fail('SURFACE_CHANGED');assertMain(i.expected_sha);
   const summary={classification:'READ_INDEX_INSTALLED_RETAIN',beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,rowsRead:usedRead,rowsWritten:usedWrite,retryAllowed:false};report('Q29_STAGE_READ_INDEX_INSTALL_COMPLETE '+JSON.stringify(summary));return summary;
  }catch{fail('RESULT_UNKNOWN_NO_RETRY');}
 }
 // Same-SHA initial installs keep the original compact direct path. The
 // independently checked migration-only successor is the large-archive route.
 const useFence=stageRevision!==i.expected_sha;
 let p,v,fenceReady=false;
 if(!useFence)p=await prepare(read);
 else {const [inv]=await read([q(w.namespaceSql)]);v=w.entrySchemaState(()=>inv);if(!oldVersion(v))fail('VERSION');await witness(read,v);checkBatch(makeFence(v));}
 const at=clock().toISOString(),pointPath=rest+'/time_travel/bookmark?timestamp='+encodeURIComponent(at),point=await cf(pointPath,c.d1Token),again=await cf(pointPath,c.d1Token);if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark)||again?.bookmark!==point.bookmark)fail('RESTORE_POINT');
 report('T01_STAGE_RESTORE_POINT '+JSON.stringify({at,digest:hash(point.bookmark)}));
 async function beforeWrite({cleanup=false}={}){assertMain(i.expected_sha);verifyPermit(c,await gh('issues/comments/'+i.permit_record),clock().getTime());if(await surface()!==sig)fail('SURFACE_CHANGED');reserved=fresh(await quota({account:c.account,token:c.analytics,fetcher,now:clock().getTime()}));assertMain(i.expected_sha);fresh(reserved);if(!cleanup&&usedRead>=MAX_READ/2)fail('QUOTA');}
 if(useFence){
  await beforeWrite();report('T01_STAGE_ARCHIVE_FENCE_INTENT_ONCE '+JSON.stringify({definitions:fenceDefinitions(v).length}));
  await batch(makeFence(v),'fence');fenceReady=true;report('T01_STAGE_ARCHIVE_FENCE_ACK');
  try{p=await prepare(read,v,{frozen:true});await beforeWrite();}
  catch(e){
   // No install attempt has been dispatched. Undo only our exact proven
   // triggers while the original schema is intact; this is not a retry.
   if(fenceReady&&!attempt){try{await beforeWrite({cleanup:true});await batch(clearFence(v),'cleanup');report('T01_STAGE_ARCHIVE_FENCE_CLEARED_PREINSTALL');}catch{fail('FENCE_RETAINED_NO_RETRY');}}
   throw e;
  }
 } else await beforeWrite();
 report('T01_STAGE_INSTALL_INTENT_ONCE '+JSON.stringify({files:p.before.count,raw:p.before.raw,plan:p.digest,statements:p.plan.length}));
 await batch(p.plan,'install');
 try{const post=await snapshot(read,'capacity-upload',p.version,{digestOnly:true});if(post.digest!==p.before.digest||post.raw!==p.before.raw||post.count!==p.before.count||await surface()!==sig)fail('POSTCHECK');assertMain(i.expected_sha);const summary={classification:'CAPACITY_UPLOAD_INSTALLED_RETAIN_COMPATIBLE_VERSION',files:post.count,raw:post.raw,rowsRead:usedRead,rowsWritten:usedWrite,retryAllowed:false};report('T01_STAGE_INSTALL_COMPLETE '+JSON.stringify(summary));return summary;}catch{fail('RESULT_UNKNOWN_NO_RETRY');}
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^T01_STAGE_[A-Z_]+$/.test(e?.message||'')?e.message:'T01_STAGE_STOP_NO_RETRY');process.exitCode=1;});
module.exports={prepareProduction,makeProductionFence,clearProductionFence,checkBatch,q,guard,anchor,schemaGuard,statements,fenceDefinitions,fenceGuard,makeFence,clearFence,snapshot,prepare,authorize,verifyPermit,permitText,run,INSTALL,INSPECT,MAX_READ,MAX_WRITE};

