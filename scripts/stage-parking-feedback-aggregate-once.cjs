'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='230ffd4ed7e150ca6a19bbf07d655b84383a8901',TITLE='#1221 approved parking feedback aggregate once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_FEEDBACK_AGGREGATE_'+code);};
const {requireOrdinaryQuota}=require('./d1-quota-preflight.cjs');
// One bounded query returns date-level aggregate metadata only, not participant identifiers or receipts.
function guardedSql(){
 return `SELECT COALESCE((SELECT json_group_array(json_object('date',date,'requests',requests,'pending',pending,'allowed',allowed,'denied',denied,'confirmed',confirmed,'hasConfirmHistory',has_confirm_history,'hasConfigureHistory',has_configure_history,'hasOpenHistory',has_open_history,'practices',practices))
 FROM (SELECT p.practice_date AS date,COUNT(*) AS requests,SUM(r.decision='pending') AS pending,SUM(r.decision='allowed') AS allowed,SUM(r.decision='denied') AS denied,MAX(p.parking_confirmed) AS confirmed,
 MAX(EXISTS(SELECT 1 FROM operation_audit a WHERE a.target_id=p.practice_id AND a.operation='parking.confirm')) AS has_confirm_history,
 MAX(EXISTS(SELECT 1 FROM operation_audit a WHERE a.target_id=p.practice_id AND a.operation='parking.configure')) AS has_configure_history,
 MAX(EXISTS(SELECT 1 FROM operation_audit a WHERE a.target_id=p.practice_id AND a.operation='parking.set-open')) AS has_open_history,
 COUNT(DISTINCT p.practice_id) AS practices
 FROM practice_parking_requests r JOIN practices p ON p.practice_id=r.practice_id GROUP BY p.practice_date ORDER BY p.practice_date LIMIT 21)), '[]') AS dates,
 (SELECT COUNT(*) FROM practice_parking_requests) AS total
 WHERE (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='${MARK}' AND auth_only=1)=1
 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')
 AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1`;
}
function classify(row){
 if(!row||!Number.isSafeInteger(row.total)||row.total<0||typeof row.dates!=='string'||row.dates.length>12000)fail('BOUNDS');
 let dates;try{dates=JSON.parse(row.dates);}catch{fail('BOUNDS');}
 if(!Array.isArray(dates)||dates.length>20||new Set(dates.map(d=>d?.date)).size!==dates.length)fail('BOUNDS');
 const keys=['date','requests','pending','allowed','denied','confirmed','hasConfirmHistory','hasConfigureHistory','hasOpenHistory','practices'];
 const out=dates.map(d=>{
  if(!d||Object.keys(d).length!==keys.length||!keys.every(k=>Object.hasOwn(d,k))||typeof d.date!=='string'||!/^(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d.date))fail('BOUNDS');
  for(const k of ['requests','pending','allowed','denied','practices'])if(!Number.isSafeInteger(d[k])||d[k]<0)fail('BOUNDS');
  for(const k of ['confirmed','hasConfirmHistory','hasConfigureHistory','hasOpenHistory'])if(![0,1].includes(d[k]))fail('BOUNDS');
  if(d.requests!==d.pending+d.allowed+d.denied||d.practices<1||d.practices>d.requests)fail('COUNTS');
  return Object.fromEntries(keys.map(k=>[k,d[k]]));
 });
 if(out.reduce((sum,d)=>sum+d.requests,0)!==row.total)fail('COUNTS');
 return {dates:out,total:row.total};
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
 for(const path of ['scripts/stage-parking-history-witness.cjs','scripts/app-native-match-fixture.cjs','scripts/d1-quota-preflight.cjs']){
  if(git('rev-parse',PARENT+':'+path)!==git('hash-object',path))fail('WITNESS_MOVED');
 }
}
async function run({env,event,fetcher=fetch,checkMain=assertMain,quota=requireOrdinaryQuota,report=console.log}){
 const {account,id,d1,worker}=readScope(env,event);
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
 const outcome=classify(result[0].results[0]);
 report('ZS_PARKING_FEEDBACK_AGGREGATE_RESULT '+JSON.stringify(outcome));
 return outcome;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_FEEDBACK_AGGREGATE_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_FEEDBACK_AGGREGATE_FAILED');process.exitCode=1;});
module.exports={guardedSql,run,readScope,classify,REPO,PARENT,TITLE};
