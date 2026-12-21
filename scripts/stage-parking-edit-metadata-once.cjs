'use strict';
const fs=require('node:fs');
const fixture=require('./app-native-match-fixture.cjs');
const {execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='6850f67d7097ce2b260d1cf0ca020802e30bec08',TITLE='#1172 approved parking edit metadata once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_EDIT_METADATA_'+code);};
// Candidate ids are used only in SQLite. The API returns one fixed label.
const sql=`SELECT * FROM (
 WITH candidates AS MATERIALIZED (
  SELECT p.practice_id AS id FROM practices p
  WHERE (p.parking_enabled IS NOT 0 OR p.parking_open IS NOT 0 OR p.parking_confirmed IS NOT 0 OR p.parking_revision IS NOT 0)
   AND (SELECT a.operation FROM operation_audit a WHERE a.target_id=p.practice_id
        AND (a.operation='schedule.add' OR (p.practice_id='${fixture.ID}' AND a.operation='${fixture.TYPE}'))
        ORDER BY a.rowid LIMIT 1)='schedule.add'
  LIMIT 2
 )
 SELECT CASE
 WHEN (SELECT count(*) FROM candidates)=0 THEN 'NO_CANDIDATE'
 WHEN (SELECT count(*) FROM candidates)<>1 THEN 'AMBIGUOUS'
 WHEN NOT EXISTS(SELECT 1 FROM operation_audit a JOIN candidates c ON a.target_id=c.id WHERE a.operation='schedule.edit') THEN 'NO_EDIT'
 WHEN NOT EXISTS(SELECT 1 FROM operation_audit a JOIN candidates c ON a.target_id=c.id
      WHERE a.operation='schedule.edit' AND CASE WHEN json_valid(a.result_json) THEN json_type(a.result_json,'$.editWitness.before')='object' ELSE 0 END) THEN 'EDIT_NO_BEFORE'
 WHEN EXISTS(SELECT 1 FROM operation_audit a JOIN candidates c ON a.target_id=c.id
      WHERE a.operation='schedule.edit' AND COALESCE(CASE WHEN json_valid(a.result_json) THEN json_type(a.result_json,'$.editWitness.before')='object' ELSE 0 END,0)=0) THEN 'EDIT_SOME_BEFORE'
 ELSE 'EDIT_ALL_BEFORE' END AS outcome
 ) WHERE (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='${MARK}' AND auth_only=1)=1
 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')
 AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1`;
const outcomes=new Set(['NO_CANDIDATE','AMBIGUOUS','NO_EDIT','EDIT_NO_BEFORE','EDIT_SOME_BEFORE','EDIT_ALL_BEFORE']);
function classify(row){
 if(!row||Object.keys(row).length!==1||!outcomes.has(row.outcome))fail('RESULT_SHAPE');
 return row.outcome;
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
 report('ZS_PARKING_EDIT_METADATA_RESULT '+outcome);
 return outcome;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_EDIT_METADATA_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_EDIT_METADATA_FAILED');process.exitCode=1;});
module.exports={sql,run,readScope,classify,REPO,PARENT,TITLE};
