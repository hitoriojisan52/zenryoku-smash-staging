'use strict';
// Fixed one-time parking schema on the existing validation database, #1172.
// No production endpoint, arbitrary SQL, remote retry, Worker upload or feature flag.
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {NAME,DBNAME,proveDb}=require('./app-native-business-stage.cjs');
const {executeActivation}=require('./receipt-management-deployment.cjs');
const {requireOrdinaryQuota}=require('./d1-quota-preflight.cjs');
const {inspectParkingSchema,namespaceSql,ddl}=require('./stage-parking-schema-shape.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER=357278270;
const TARGET='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const APPROVAL='parking-schema-1172-staging-only', sha=/^[a-f0-9]{40}$/;
const fail=code=>{throw Error('ZS_PARKING_STAGE_'+code);};
const present="SELECT 1 FROM sqlite_schema WHERE name GLOB 'practice_parking_*' UNION ALL SELECT 1 FROM pragma_table_info('practices') WHERE name GLOB 'parking_*'";
const defaults="NOT EXISTS(SELECT 1 FROM practices WHERE parking_enabled<>0 OR parking_open<>0 OR parking_confirmed<>0 OR parking_revision<>0) AND NOT EXISTS(SELECT 1 FROM practice_parking_requests)";
const guard=sql=>({sql:"SELECT CASE WHEN ("+sql+") THEN 1 ELSE json_extract('ZS_PARKING_STAGE_GUARD_FAILED','$.ok') END AS authorized",params:[]});
const plan=()=>[guard("EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2) AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main') AND NOT EXISTS("+present+")"),...ddl.map(sql=>({sql,params:[]})),guard(defaults)];
function authorize(env,e){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_ACTOR_ID!==String(OWNER)||
  e?.sender?.id!==OWNER||e?.repository?.full_name!==REPO||!['main','refs/heads/main'].includes(e?.ref)||!sha.test(env.GITHUB_SHA||'')||e?.inputs?.expected_main_sha!==env.GITHUB_SHA||e.inputs.approval!==APPROVAL)fail('OWNER_SCOPE');
 const {ZS_APP_STAGE_ORIGIN:origin,ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1Token,ZS_APP_STAGE_WORKER_TOKEN:workerToken,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||origin!==TARGET||!(/^[a-f0-9]{32}$/i.test(account||''))||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||''))||
  [d1Token,workerToken,analytics].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t))||new Set([d1Token,workerToken,analytics]).size!==3)fail('TARGET');
 return {origin,account,id,d1Token,workerToken,analytics,prefix:'/accounts/'+account+'/workers/scripts/'+NAME};
}
function fixedMain(expected){
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 if(git('rev-parse','HEAD')!==expected||git('ls-remote','origin','refs/heads/main')!==expected+'\trefs/heads/main')fail('MAIN_MOVED');
}
async function apply({env,event,fetcher=fetch,assertMain=fixedMain,now=()=>new Date(),log=console.log}={}){
 const c=authorize(env,event),path='/d1/database/'+c.id;
 const root='https://api.cloudflare.com/client/v4/accounts/'+c.account;
 async function request(route,token,sql){
  let res,data;
  try{res=await fetcher(root+route,{method:sql?'POST':'GET',headers:{authorization:'Bearer '+token,accept:'application/json',...(sql?{'content-type':'application/json'}:{})},redirect:'manual',signal:AbortSignal.timeout(15000),...(sql?{body:JSON.stringify({sql,params:[]})}:{})});data=await res.json();}catch{fail('READ_UNKNOWN');}
  if(!res.ok||res.redirected||data?.success!==true)fail('READ_UNKNOWN');
  return data.result;
 }
 const read=async sql=>{
  if(!sql.startsWith('SELECT ')||sql.includes(';'))fail('INVALID_READ');
  const data=await request(path+'/query',c.d1Token,sql);
  if(data?.length!==1||data[0]?.success!==true||!Array.isArray(data[0].results))fail('READ_INVALID');
  return data[0].results;
 };
 const count=async sql=>{const a=await read(sql);if(a.length!==1||!Number.isSafeInteger(a[0]?.n)||a[0].n<0)fail('COUNT');return a[0].n;};
 const settings=async()=>{const r=await request('/workers/scripts/'+NAME+'/settings',c.workerToken),db=r?.bindings?.filter(x=>x.name==='APP_NATIVE_BFF_DB'),other=r?.bindings?.filter(x=>x.name==='APP_NATIVE_DB');if(db?.length!==1||db[0].type!=='d1'||db[0].id!==c.id||other?.length!==0)fail('BINDING');};
 const counts=()=>Promise.all([count('SELECT COUNT(*) AS n FROM (SELECT 1 FROM practices LIMIT 1001)'),count('SELECT COUNT(*) AS n FROM (SELECT 1 FROM attendances LIMIT 50001)')]);
 assertMain(env.GITHUB_SHA);
 await proveDb(c,fetcher);
 await settings();
 const q=await requireOrdinaryQuota({account:c.account,token:c.analytics,fetcher},log);
 if(q.rowsRead+160000>=3500000||q.rowsWritten+1100>=70000)fail('RESERVE');
 const beforeShape=inspectParkingSchema(await read(namespaceSql));
 if(beforeShape.present){log('ZS_PARKING_STAGE_ALREADY_PRESENT_NO_WRITE');return {changed:false};}
 const before=await counts();if(before[0]>1000||before[1]>50000)fail('BOUNDS');
 const at=now().toISOString(),point=await request(path+'/time_travel/bookmark',c.d1Token);
 if(typeof point?.bookmark!=='string'||!/^[-A-Za-z0-9_]{10,200}$/.test(point.bookmark))fail('RECOVERY_POINT');
 log('ZS_PARKING_STAGE_RESTORE_TIME: '+at+' bookmark-digest '+createHash('sha256').update(point.bookmark).digest('hex'));
 assertMain(env.GITHUB_SHA);
 log('ZS_PARKING_STAGE_DDL_DISPATCH_ONCE');
 try{await executeActivation(c,plan(),fetcher);}catch{fail('DDL_RESULT_UNKNOWN_NO_RETRY');}
 const after=(await counts());
 if(!inspectParkingSchema(await read(namespaceSql)).present||await count('SELECT CASE WHEN '+defaults+' THEN 0 ELSE 1 END AS n')||after.some((v,i)=>v!==before[i]))fail('POSTCHECK_NO_RETRY');
 await settings();
 log('ZS_PARKING_STAGE_READY: '+DBNAME+'; defaults OFF, empty requests, existing row counts unchanged, no Worker upload');
 return {changed:true};
}
if(require.main===module)Promise.resolve().then(()=>apply({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{
 console.error(/^ZS_(?:PARKING_STAGE|APP_STAGE_QUOTA_PREFLIGHT|APP_STAGE_NO_GO)_?[A-Z_]+$/.test(e?.message||'')?e.message:'ZS_PARKING_STAGE_STOP_NO_RETRY');
 process.exitCode=1;
});
module.exports={authorize,plan,apply,APPROVAL};
