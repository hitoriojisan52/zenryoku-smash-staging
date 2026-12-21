'use strict';
const fs=require('node:fs');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='0f19ae5e981c9f6ebac7aebdd6db71967ef59222',TITLE='#1172 approved parking rejection location once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_REJECTION_LOCATION_'+code);};
const vm=require('node:vm');
const allowedOps=new Map([['schedule.add','SCHEDULE_ADD'],['schedule.edit','SCHEDULE_EDIT'],['schedule.confirm','SCHEDULE_CONFIRM'],['schedule.participation-lock','PARTICIPATION_LOCK'],['parking.configure','PARKING_CONFIGURE'],['parking.set-open','PARKING_SET_OPEN']]);
function scopedVerifier(){
 const filename=require.resolve('./stage-parking-history-witness.cjs'),seen=(s,n)=>s.split(n).length===2;
 let source=fs.readFileSync(filename,'utf8');
 const edits=[
  [' for(const p of states){',' for(const p of states){\n  observe(p?.date,null);'],
  ['  const fixtureCreated=p.id','  observe(p.date,"schedule.add");\n  const fixtureCreated=p.id'],
  ["   if(w===undefined)continue;","   if(w===undefined)continue;\n   observe(p.date,'schedule.edit');"],
  ['  const configCount=p.ops','  observe(p.date,null);\n  const configCount=p.ops'],
  ['   const a=ops[i]','   observe(p.date,ops[i]?.op);\n   const a=ops[i]'],
  ['  if(configs!==configCount','  observe(p.date,null);\n  if(configs!==configCount'],
  [' if(totalVerifiedParkingOps!==row.parking_operations)',' observe(null,null);\n if(totalVerifiedParkingOps!==row.parking_operations)']
 ];
 for(const [before,after] of edits){if(!seen(source,before))fail('WITNESS_LAYOUT');source=source.replace(before,after);}
 const mod={exports:Object.create(null)};
 let location=null;
 const observe=(date,op)=>{location=typeof date==='string'&&/^(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)?{date,op:allowedOps.get(op)??'UNDETERMINED'}:null;};
 vm.runInNewContext(source,{module:mod,Buffer,observe,require:n=>{
  if(n==='node:crypto'||n==='./app-native-match-fixture.cjs')return require(n);
  fail('WITNESS_MODULE');
 }},{filename,timeout:1000});
 return {run(rows,key,seed){try{mod.exports.verifyRehearsalSnapshot(rows,key,seed);return {status:'MATCH'};}
 catch(e){if(typeof e?.message!=='string'||!/^ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_[A-Z_]+$/.test(e.message))fail('WITNESS_EXECUTION');return location?{status:'REJECTION',...location}:{status:'NO_LOCALIZED_REJECTION'};}}};
}
function guardedSql(){
 const witness=require('./stage-parking-history-witness.cjs').rehearsalSql;
 if(!witness.startsWith('SELECT ')||witness.includes(';'))fail('SQL_SCOPE');
 return "SELECT snapshot.* FROM ("+witness+") snapshot"
 +" WHERE (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='"+MARK+"' AND auth_only=1)=1"
 +" AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')"
 +" AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1";
}
function classify(row,seed){
 const key=crypto.createHmac('sha256',seed).update('zs-app-stage-audit-v1').digest('hex');
 return scopedVerifier().run([row],key,seed);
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
 if(typeof seed!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(seed)||seed===d1||seed===worker)fail('TARGET');
 return {account,id,d1,worker,seed};
}
function assertMain(sha){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:65536,timeout:15000}).trim();
 if(git('rev-parse','HEAD')!==sha||git('rev-parse','HEAD^')!==PARENT||git('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_MOVED');
 const pinned=PARENT+':scripts/stage-parking-history-witness.cjs';
 if(git('rev-parse',pinned)!==git('hash-object','scripts/stage-parking-history-witness.cjs'))fail('WITNESS_MOVED');
}
async function run({env,event,fetcher=fetch,checkMain=assertMain,report=console.log}){
 const {account,id,d1,worker,seed}=readScope(env,event);
 checkMain(env.GITHUB_SHA);
 const sql=guardedSql();
 scopedVerifier();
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
 const outcome=classify(result[0].results[0],seed);
 report('ZS_PARKING_WITNESS_LOCATION_RESULT '+JSON.stringify(outcome));
 return outcome;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_REJECTION_LOCATION_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_REJECTION_LOCATION_FAILED');process.exitCode=1;});
module.exports={guardedSql,scopedVerifier,run,readScope,classify,REPO,PARENT,TITLE};
