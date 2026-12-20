'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {ID,TYPE}=require('./app-native-match-fixture.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='0c589a5a7313f3b7516027eb65bab33ce93caeb7',TITLE='#1172 approved read-only parking fixture diagnostic once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_FIXTURE_DIAG_'+code);};
const sql=`SELECT 
 CASE WHEN (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='${MARK}' AND auth_only=1)=1
 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')
 AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1 THEN 1 ELSE 0 END AS scope,
 CASE WHEN (SELECT count(*) FROM practices WHERE practice_id='${ID}')=1 THEN 1 ELSE 0 END AS present,
 COALESCE((SELECT enabled=1 FROM practices WHERE practice_id='${ID}'),0) AS published,
 COALESCE((SELECT version FROM practices WHERE practice_id='${ID}'),-1) AS version,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation='${TYPE}') AS origin,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation='schedule.add') AS additions,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation='schedule.edit') AS edit,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation IN ('schedule.confirm','schedule.auto')) AS confirm,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation='parking.configure') AS configure,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation LIKE 'parking.%' AND operation<>'parking.configure') AS otherParking,
 (SELECT count(*) FROM operation_audit WHERE target_id='${ID}' AND operation IN ('schedule.confirm','schedule.auto') AND operation_id=(SELECT confirm_operation_id FROM practices WHERE practice_id='${ID}')) AS publicationLinked,
 (SELECT count(*) FROM operation_audit q WHERE q.target_id='${ID}' AND q.operation LIKE 'parking.%' AND q.rowid<(SELECT a.rowid FROM operation_audit a WHERE a.target_id='${ID}' AND a.operation IN ('schedule.confirm','schedule.auto') ORDER BY a.rowid LIMIT 1)) AS parkingBeforePublish,
 (SELECT count(*) FROM practice_parking_requests WHERE practice_id='${ID}') AS requests`;
const countKeys=['origin','additions','edit','confirm','configure','otherParking','publicationLinked','parkingBeforePublish','requests'];
function classify(x){
 if(x?.scope!==1||x.present!==1)fail('SCOPE_OR_FIXTURE_UNAVAILABLE');
 if(!Number.isSafeInteger(x.version)||x.version<1||![0,1].includes(x.published)||countKeys.some(k=>!Number.isSafeInteger(x[k])||x[k]<0))fail('SHAPE');
 return [
  x.origin!==1||x.additions!==0?'CREATION_HISTORY_SHAPE':null,
  x.published!==1?'NOT_PUBLISHED':null,
  x.confirm!==1?'PUBLICATION_HISTORY_SHAPE':null,
  x.publicationLinked!==1?'PUBLICATION_LINK_MISMATCH':null,
  x.edit>1?'MULTIPLE_EDITS':null,
  x.otherParking>0?'OTHER_PARKING_OPERATIONS':null,
  x.parkingBeforePublish>0?'PARKING_BEFORE_PUBLICATION':null,
  x.requests>0?'PARKING_REQUESTS_PRESENT':null,
  x.version!==1+x.confirm+x.edit+x.configure+x.otherParking?'SCHEDULE_VERSION_MISMATCH':null
 ].filter(Boolean);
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
 const reasons=classify(result[0].results[0]);
 report('ZS_PARKING_FIXTURE_DIAG_RESULT '+(reasons.length?reasons.join(','):'NOT_DISTINGUISHED'));
 return reasons;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_FIXTURE_DIAG_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_FIXTURE_DIAG_FAILED');process.exitCode=1;});
module.exports={sql,run,readScope,classify,REPO,PARENT,TITLE};
