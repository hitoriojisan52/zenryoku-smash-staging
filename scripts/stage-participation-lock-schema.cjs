'use strict';
// #1154 only. No SQL input, Worker upload, production credentials or retry.
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {NAME,DBNAME,proveDb}=require('./app-native-business-stage.cjs');
const {requireOrdinaryQuota}=require('./d1-quota-preflight.cjs');
const {executeActivation}=require('./receipt-management-deployment.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging';
const MARK='approved-1154-stage-participation-lock-schema:';
const DDL='ALTER TABLE practices ADD COLUMN participation_locked INTEGER NOT NULL DEFAULT 0 CHECK (participation_locked IN (0, 1))';
const nonexist="NOT EXISTS(SELECT 1 FROM pragma_table_info('practices') WHERE name='participation_locked')";
const present="(SELECT COUNT(*) FROM pragma_table_info('practices') WHERE name='participation_locked' AND type='INTEGER' AND \"notnull\"=1 AND dflt_value='0')=1";
const guard=(sql)=>({sql:"SELECT CASE WHEN "+sql+" THEN 1 ELSE json_extract('ZS_STAGE_LOCK_SCHEMA_GUARD_FAILED','$.x') END AS authorized",params:[]});
const plan=()=>[guard(nonexist+" AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)=1"),{sql:DDL,params:[]},guard(present)];
const fail=code=>{throw Error('ZS_STAGE_LOCK_SCHEMA_'+code);};
function authorize(env,event){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||
    env.GITHUB_ACTOR_ID!=='357278270'||event?.sender?.id!==357278270||event?.repository?.full_name!==REPO||
    event?.ref!==env.GITHUB_REF||!/^[0-9a-f]{40}$/.test(env.GITHUB_SHA||'')||event.after!==env.GITHUB_SHA||
    event.head_commit?.id!==env.GITHUB_SHA||event.head_commit?.message?.split('\n')[0]!==MARK+' #1154 [stage-only]'||
    !/^[0-9a-f]{40}$/.test(event.before||'')||/^0+$/.test(event.before)||event.before===event.after)fail('AUTHORIZATION');
 const {ZS_APP_STAGE_ORIGIN:origin,ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,
  ZS_APP_STAGE_WORKER_TOKEN:workerToken,ZS_APP_STAGE_D1_TOKEN:d1Token,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||!new RegExp('^https://'+NAME+'\\.[a-z0-9-]+\\.workers\\.dev$').test(origin||'')||
    !/^[0-9a-f]{32}$/i.test(account||'')||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')||
    ![workerToken,d1Token,analytics].every(x=>typeof x==='string'&&/^\S{20,500}$/.test(x))||
    new Set([workerToken,d1Token,analytics]).size!==3)fail('TARGET');
 return {origin,account,id,workerToken,d1Token,analytics};
}
async function apply({env,event,fetcher=fetch,assertMain,log=console.log}){
 const c=authorize(env,event);
 const root='https://api.cloudflare.com/client/v4/accounts/'+c.account;
 async function request(path,token,sql){
  let response,body;
  try{
   response=await fetcher(root+path,{method:sql?'POST':'GET',redirect:'manual',
    headers:{authorization:'Bearer '+token,accept:'application/json',...(sql?{'content-type':'application/json'}:{})},
    ...(sql?{body:JSON.stringify({sql,params:[]})}:{}),signal:AbortSignal.timeout(15000)});
   body=await response.json();
  }catch{fail('READ_UNKNOWN');}
  if(!response.ok||response.redirected||body?.success!==true)fail('READ_UNKNOWN');
  return body.result;
 }
 const db='/d1/database/'+c.id;
 async function witness(sql){
  const r=await request(db+'/query',c.d1Token,sql),n=r?.[0]?.results?.[0]?.n;
  if(r?.length!==1||r[0]?.success!==true||r[0]?.results?.length!==1||!Number.isSafeInteger(n)||n<0)fail('READ_UNKNOWN');
  return n;
 }
 function verifyBinding(settings){
  const bindings=settings?.bindings?.filter(x=>x.name==='APP_NATIVE_BFF_DB');
  if(bindings?.length!==1||bindings[0].type!=='d1'||bindings[0].id!==c.id)fail('BINDING');
 }
 assertMain(env.GITHUB_SHA,event.before);
 await proveDb(c,fetcher);
 const worker='/workers/scripts/'+NAME+'/settings';
 verifyBinding(await request(worker,c.workerToken));
 const q=await requireOrdinaryQuota({account:c.account,token:c.analytics,fetcher},log);
 if(q.rowsRead+160000>=3500000||q.rowsWritten+1100>=70000)fail('RESERVE');
 if(await witness("SELECT COUNT(*) AS n FROM pragma_table_info('practices') WHERE name='participation_locked'"))fail('ALREADY_PRESENT_READ_ONLY');
 // Count via the smallest available SQLite index; never retrieve member records.
 const visits='SELECT COUNT(*) AS n FROM (SELECT 1 FROM attendances LIMIT 50001)';
 const practices='SELECT COUNT(*) AS n FROM (SELECT 1 FROM practices LIMIT 1001)';
 const before=[await witness(practices),await witness(visits)];
 if(before[0]>1000||before[1]>50000)fail('WITNESS_BUDGET');
 const point=await request(db+'/time_travel/bookmark',c.d1Token);
 if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark))fail('RECOVERY_POINT');
 // Retain the restoration point only in the runner log; no automatic restore.
 log('ZS_STAGE_LOCK_SCHEMA_BOOKMARK '+point.bookmark);
 assertMain(env.GITHUB_SHA,event.before);
 log('ZS_STAGE_LOCK_SCHEMA_DISPATCH');
 try{await executeActivation(c,plan(),fetcher);}catch{fail('DDL_RESULT_UNKNOWN_NO_RETRY');}
 const changed=await witness("SELECT COUNT(*) AS n FROM practices WHERE participation_locked<>0 OR participation_locked IS NULL");
 if(changed!==0||await witness(practices)!==before[0]||await witness(visits)!==before[1])fail('POSTCHECK_NO_RETRY');
 verifyBinding(await request(worker,c.workerToken));
 log('ZS_STAGE_LOCK_SCHEMA_VERIFIED '+DBNAME+'; existing practice and attendance counts unchanged; all OFF; no Worker upload');
}
function assertCurrentMain(sha,before){
 const capture=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:15000}).trim();
 if(capture('rev-parse','HEAD')!==sha||capture('rev-parse','HEAD^1')!==before||
    capture('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_DRIFT');
 const files=capture('diff','--name-only','--no-renames',before,sha).split('\n').sort();
 const allowed=['.github/workflows/app-native-business-stage.yml','docs/ACTIVE_TASK.md','docs/SESSION_HANDOFF.md','scripts/stage-participation-lock-schema.cjs','tests/check-stage-participation-lock-schema.cjs'].sort();
 if(files.join('\n')!==allowed.join('\n'))fail('DIFF_SCOPE');
}
if(require.main===module)Promise.resolve().then(()=>apply({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),assertMain:assertCurrentMain})).catch(e=>{
 console.error(/^ZS_(?:STAGE_LOCK_SCHEMA|APP_STAGE_QUOTA_PREFLIGHT)_[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_STAGE_LOCK_SCHEMA_STOP_NO_RETRY');
 process.exitCode=1;
});
module.exports={authorize,apply,plan,DDL,MARK};
