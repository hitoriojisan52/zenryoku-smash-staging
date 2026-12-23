'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='e8dfd2b82f3dadc6f2f1e35042799a6c4ebc0a98',TITLE='#1221 approved parking archive location once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_ARCHIVE_LOCATION_'+code);};
const {archivedParkingSql}=require('./stage-parking-history-witness.cjs');
const {requireOrdinaryQuota}=require('./d1-quota-preflight.cjs');
const crypto=require('node:crypto');
const witness=require('./stage-parking-history-witness.cjs');
const stage=require('./app-native-business-stage.cjs');
// Fixed source at e8dfd2b8 includes all actual security checks. This helper
// never changes the validator and never emits IDs, receipts, values, keys or raw errors.
const marks=new Map([[280,'BOUNDS'],[282,'BOUNDS'],[283,'JSON'],[284,'BOUNDS'],[287,'ARCHIVE_BOUNDS'],[292,'ARCHIVE_METADATA_OR_REMAINS'],[294,'ARCHIVE_JSON'],[297,'DATE_VERSION_OR_FINANCE'],[299,'ELIGIBLE_ID_SHAPE'],[304,'OPERATION_METADATA_OR_ORDER'],[307,'RECEIPT_SHAPE'],[311,'CONFIGURE_SIGNATURE'],[314,'RECEPTION_SIGNATURE'],[319,'CONFIRM_COUNT'],[324,'CONFIRM_SINGLETON_SIGNATURE'],[325,'OPERATION_OR_RESPONSE_SHAPE'],[329,'CONFIRM_COUNT'],[336,'BOUNDS'],[338,'BOUNDS'],[339,'JSON'],[340,'BOUNDS'],[342,'RECORD_SHAPE'],[343,'DUPLICATE_OPERATION'],[345,'TARGET_COUNT_OR_ARCHIVE_SCOPE'],[350,'ARCHIVE_JSON_OR_MISSING'],[351,'DATE_SCOPE_OR_DUPLICATE'],[353,'JAN10_OPERATION_SCOPE'],[357,'PROOF_COVERAGE']]);
function check(row,key){
 try{witness.verifyArchivedParking([row],key,stage.verifyScheduleArchiveRows);return 'MATCH';}
 catch(e){
  if(['ZS_APP_STAGE_NO_GO_SCHEDULE_ARCHIVE_NOT_FOUND','ZS_APP_STAGE_NO_GO_SCHEDULE_ARCHIVE_INCONSISTENT','ZS_APP_STAGE_NO_GO_SCHEDULE_ARCHIVE_INVALID_JSON','ZS_APP_STAGE_NO_GO_SCHEDULE_ARCHIVE_HASH_OR_RECEIPT','ZS_APP_STAGE_NO_GO_SCHEDULE_AUTO_ARCHIVE_MISMATCH','ZS_APP_STAGE_NO_GO_SCHEDULE_AUTO_AUDIT_INVALID'].includes(e?.message))return 'DELETION_ARCHIVE_INTEGRITY';
  if(e?.message!=='ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_DELETED_ARCHIVE')return 'UNCLASSIFIED';
  const stack=String(e.stack??'').split('\n').find(x=>/at (?:Object\.)?verifyArchivedParking(?:One)? \(/.test(x)&&x.includes('stage-parking-history-witness.cjs:'));
  return marks.get(Number(stack?.match(/stage-parking-history-witness\.cjs:(\d+):/)?.[1]))??'UNCLASSIFIED';
 }
}
function classify(row,seed){
 const key=crypto.createHmac('sha256',seed).update('zs-app-stage-audit-v1').digest('hex');
 const global=check(row,key);
 if(!row||!Number.isSafeInteger(row.n)||row.n<0||row.n>20||typeof row.ops!=='string'||row.ops.length>100000||typeof row.archives!=='string'||row.archives.length>650000)return {global,groups:[],bounded:false};
 let records,chunks;try{records=JSON.parse(row.ops);chunks=JSON.parse(row.archives);}catch{return {global,groups:[],bounded:false};}
 if(!Array.isArray(records)||records.length!==row.n||!Array.isArray(chunks)||chunks.length>43||records.some(r=>!r||typeof r.target!=='string')||chunks.some(c=>!c||typeof c.practice_id!=='string'))return {global,groups:[],bounded:false};
 const targets=[...new Set(records.map(x=>x.target))];
 const groups=targets.map(target=>{
  const a=records.filter(x=>x.target===target),c=chunks.filter(x=>x.practice_id===target);
  let date='UNKNOWN';try{const d=JSON.parse(c.map(x=>x.snapshot_chunk).join('')).practice.practice_date; if(['2026-12-26','2027-01-10'].includes(d))date=d;else date='OUTSIDE_APPROVED_SCOPE';}catch{}
  const n=a.length;
  const confirms=a.filter(x=>x.op==='parking.confirm').length,configures=a.filter(x=>x.op==='parking.configure').length,reopens=a.filter(x=>x.op==='parking.set-open').length;
  return {date,confirms,configures,reopens,other:n-confirms-configures-reopens,chunks:c.length,proof:check({n,ops:JSON.stringify(a),archives:JSON.stringify(c)},key)};
 });
 return {global,groups,bounded:true};
}


function guardedSql(){
 if(!archivedParkingSql.startsWith('SELECT ')||archivedParkingSql.includes(';'))fail('SQL_SCOPE');
 return "SELECT snapshot.* FROM ("+archivedParkingSql+") snapshot"
 +" WHERE (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='"+MARK+"' AND auth_only=1)=1"
 +" AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')"
 +" AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1";
}
function readScope(env,event){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||
    event?.repository?.full_name!==REPO||event?.ref!=='refs/heads/main'||event?.before!==PARENT||event?.head_commit?.message?.split('\n')[0]!==TITLE||
    !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||event?.after!==env.GITHUB_SHA)fail('ONE_TIME_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1,ZS_APP_STAGE_WORKER_TOKEN:worker}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||env.ZS_APP_STAGE_ORIGIN!=='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'||
    !/^[a-f0-9]{32}$/i.test(account||'')||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')||d1===worker||
    [d1,worker].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t)))fail('TARGET');
 const seed=env.ZS_APP_STAGE_KEY_SEED;
 if(typeof seed!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(seed)||[d1,worker,env.ZS_APP_STAGE_ANALYTICS_TOKEN].includes(seed))fail('TARGET');
 return {account,id,d1,worker,seed};
}
function assertMain(sha){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:65536,timeout:15000}).trim();
 if(git('rev-parse','HEAD')!==sha||git('rev-parse','HEAD^')!==PARENT||git('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_MOVED');
 for(const path of ['scripts/stage-parking-history-witness.cjs','scripts/app-native-business-stage.cjs','scripts/app-native-match-fixture.cjs','scripts/d1-quota-preflight.cjs']){
  if(git('rev-parse',PARENT+':'+path)!==git('hash-object',path))fail('WITNESS_MOVED');
 }
}
async function run({env,event,fetcher=fetch,checkMain=assertMain,quota=requireOrdinaryQuota,report=console.log}){
 const {account,id,d1,worker,seed}=readScope(env,event);
 checkMain(env.GITHUB_SHA);
 const sql=guardedSql();
 const api='https://api.cloudflare.com/client/v4/accounts/'+account,path='/d1/database/'+id;
 async function request(path,token,readQuery=false){
  let res,data;
  try{res=await fetcher(api+path,{method:readQuery?'POST':'GET',headers:{authorization:'Bearer '+token,accept:'application/json',...(readQuery?{'content-type':'application/json'}:{})},redirect:'manual',signal:AbortSignal.timeout(15000),...(readQuery?{body:JSON.stringify({sql,params:[]})}:{})});data=await res.json();}catch{fail('READ_UNCONFIRMED');}
  if(!res.ok||res.redirected||data?.success!==true)fail('READ_UNCONFIRMED');
  return data.result;
 }
 const db=await request(path,d1);
 if(db?.name!==DBNAME||db.uuid!==id)fail('DB_NAME_UUID');
 const settings=await request('/workers/scripts/'+NAME+'/settings',worker);
 const binding=settings?.bindings?.filter(b=>b.name==='APP_NATIVE_BFF_DB');
 if(binding?.length!==1||binding[0].type!=='d1'||binding[0].id!==id||settings.bindings.some(b=>b.name==='APP_NATIVE_DB'))fail('DB_BINDING');
 if(!sql.startsWith('SELECT ')||sql.includes(';'))fail('SQL_SCOPE');
 const analytics=env.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(typeof analytics!=='string'||!/^\S{20,500}$/.test(analytics)||[d1,worker].includes(analytics))fail('QUOTA');
 try{await quota({account,token:analytics,env},()=>{});}catch{fail('QUOTA');}
 checkMain(env.GITHUB_SHA);
 const result=await request(path+'/query',d1,true);
 if(result?.length!==1||result[0]?.success!==true||result[0].results?.length!==1||typeof result[0]?.meta?.rows_written!=='number'||result[0].meta.rows_written!==0)fail('READ_RESULT');
 checkMain(env.GITHUB_SHA);
 const outcome=classify(result[0].results[0],seed);
 report('ZS_PARKING_ARCHIVE_LOCATION_RESULT '+JSON.stringify(outcome));
 return outcome;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_ARCHIVE_LOCATION_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_ARCHIVE_LOCATION_FAILED');process.exitCode=1;});
module.exports={guardedSql,run,readScope,classify,REPO,PARENT,TITLE};
