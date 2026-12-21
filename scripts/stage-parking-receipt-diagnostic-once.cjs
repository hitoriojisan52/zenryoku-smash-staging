'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {ID}=require('./app-native-match-fixture.cjs');
const {rehearsalSql}=require('./stage-parking-history-witness.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='5fb8bf83a0050684c50829aff5e2b485bc760731',TITLE='#1172 approved parking receipt diagnostic once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_RECEIPT_DIAGNOSTIC_'+code);};
const sql=`SELECT CASE WHEN (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='${MARK}' AND auth_only=1)=1
 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')
 AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1 THEN (
 WITH snapshot AS (${rehearsalSql}), expanded AS (
   SELECT json_extract(s.value,'$.id')= '${ID}' AS fixture,
          json_extract(s.value,'$.id') AS practice_id,
          json_extract(a.value,'$.op') AS op,
          json_extract(a.value,'$.actor') AS actor,
          json_extract(a.value,'$.id') AS op_id,
          json_extract(a.value,'$.at') AS at,
          json_extract(a.value,'$.receipt') AS receipt,
          CASE WHEN json_valid(json_extract(a.value,'$.receipt')) THEN json_extract(a.value,'$.receipt') ELSE '{}' END AS parsed
   FROM snapshot, json_each(snapshot.states) s, json_each(s.value,'$.ops') a
 )
 SELECT CASE
   WHEN requests<>0 OR modified NOT BETWEEN 1 AND 20 THEN 'HISTORY_OUTSIDE_EXPECTED_SCOPE'
   WHEN EXISTS(SELECT 1 FROM expanded WHERE op LIKE 'parking.%' AND op<>'parking.configure') THEN 'UNEXPECTED_PARKING_OPERATION'
   WHEN EXISTS(SELECT 1 FROM expanded WHERE op='parking.configure' AND (
      actor IS NULL OR length(actor) NOT BETWEEN 3 AND 100 OR op_id IS NULL OR length(op_id) NOT BETWEEN 12 AND 80
      OR at IS NULL OR length(at)<>24 OR receipt IS NULL OR length(receipt)>4096 OR NOT json_valid(receipt)
   )) THEN 'CONFIGURE_RECORD_SHAPE'
   WHEN EXISTS(SELECT 1 FROM expanded WHERE op='parking.configure' AND (
      json_extract(parsed,'$.response.practiceId') IS NOT practice_id OR json_extract(parsed,'$.response.operationId') IS NOT op_id
      OR json_extract(parsed,'$.response.action') IS NOT 'configure'
      OR coalesce(json_type(parsed,'$.response.enabled'),'') NOT IN ('true','false')
   )) THEN 'CONFIGURE_RESPONSE_FIELDS'
   WHEN EXISTS(SELECT 1 FROM expanded WHERE op='schedule.add' AND (
      json_extract(parsed,'$.response.practiceId') IS NOT practice_id OR json_extract(parsed,'$.response.action') IS NOT 'add'
      OR json_extract(parsed,'$.response.version') IS NOT 1
   )) THEN 'CREATION_RESPONSE_FIELDS'
   WHEN EXISTS(SELECT 1 FROM expanded WHERE op='parking.configure' AND fixture=0) THEN 'SHAPE_OK_INCLUDES_ORDINARY_CONFIGURE'
   WHEN EXISTS(SELECT 1 FROM expanded WHERE op='parking.configure' AND fixture=1) THEN 'SHAPE_OK_FIXTURE_CONFIGURE_ONLY'
   ELSE 'SHAPE_OK_NO_CONFIGURE' END FROM snapshot
 ) ELSE 'SCOPE_UNAVAILABLE' END AS outcome`;
function classify(x){
 if(!['HISTORY_OUTSIDE_EXPECTED_SCOPE','UNEXPECTED_PARKING_OPERATION','CONFIGURE_RECORD_SHAPE','CONFIGURE_RESPONSE_FIELDS','CREATION_RESPONSE_FIELDS','SHAPE_OK_INCLUDES_ORDINARY_CONFIGURE','SHAPE_OK_FIXTURE_CONFIGURE_ONLY','SHAPE_OK_NO_CONFIGURE'].includes(x?.outcome))fail('SCOPE_OR_RESULT');
 return x.outcome;
}
function readScope(env,event){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||
    event?.repository?.full_name!==REPO||event?.ref!=='refs/heads/main'||event?.before!==PARENT||event?.head_commit?.message?.split('\n')[0]!==TITLE||
    !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||event?.after!==env.GITHUB_SHA)fail('ONE_TIME_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1,ZS_APP_STAGE_WORKER_TOKEN:worker}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||env.ZS_APP_STAGE_ORIGIN!=='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'||
    !/^[a-f0-9]{32}$/i.test(account||'')||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')||d1===worker||
    [d1,worker].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t)))fail('TARGET');
 return {account,id,d1,worker};
}
function assertMain(sha){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:65536,timeout:15000}).trim();
 if(git('rev-parse','HEAD')!==sha||git('rev-parse','HEAD^')!==PARENT||git('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_MOVED');
}
async function run({env,event,fetcher=fetch,checkMain=assertMain,report=console.log}){
 const {account,id,d1,worker}=readScope(env,event);
 checkMain(env.GITHUB_SHA);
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
 const result=await request(path+'/query',d1,true);
 if(result?.length!==1||result[0]?.success!==true||result[0].results?.length!==1||typeof result[0]?.meta?.rows_written!=='number'||result[0].meta.rows_written!==0)fail('READ_RESULT');
 checkMain(env.GITHUB_SHA);
 const outcome=classify(result[0].results[0]);
 report('ZS_PARKING_RECEIPT_DIAGNOSTIC_RESULT '+outcome);
 return outcome;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_RECEIPT_DIAGNOSTIC_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_RECEIPT_DIAGNOSTIC_FAILED');process.exitCode=1;});
module.exports={sql,run,readScope,classify,REPO,PARENT,TITLE};
