'use strict';
const fs=require('node:fs');
const os=require('node:os'),path=require('node:path');
const crypto=require('node:crypto');
const {rehearsalSql,verifyRehearsalSnapshot}=require('./stage-parking-history-witness.cjs');
const {execFileSync}=require('node:child_process');
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='ff1c79ef0df62003f2d56150a08a2df4ca25e429',TITLE='#1172 approved parking witness compare once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const fail=code=>{throw Error('ZS_PARKING_WITNESS_COMPARE_'+code);};
const OLD='0cbfd29f274dc7821ebb182b57a98be825593c52';
const prefix='ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_';
function oldVerifier(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-old-witness-'));
 const files=['stage-parking-history-witness.cjs','app-native-match-fixture.cjs'];
 try{
  for(const file of files)fs.writeFileSync(path.join(dir,file),execFileSync('git',['show',OLD+':scripts/'+file],{maxBuffer:262144,timeout:10000}));
  return require(path.join(dir,files[0]));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
function pairedSql(previous){
 if(!previous?.rehearsalSql.startsWith('SELECT ')||!rehearsalSql.startsWith('SELECT '))fail('SQL_SCOPE');
 const json=key=>`json_object('requests',${key}.requests,'parking_operations',${key}.parking_operations,'audit_cursor',${key}.audit_cursor,'modified',${key}.modified,'states',${key}.states)`;
 return `SELECT ${json('prior')} AS prior,${json('candidate')} AS candidate
 FROM (${previous.rehearsalSql}) prior CROSS JOIN (${rehearsalSql}) candidate
 WHERE (SELECT count(*) FROM zs_app_business_stage_guard WHERE marker='${MARK}' AND auth_only=1)=1
 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main')
 AND (SELECT count(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1`;
}
function classify(previous,row,seed){
 if(!row||typeof row.prior!=='string'||typeof row.candidate!=='string'||row.prior.length>800000||row.candidate.length>800000)fail('SNAPSHOT');
 const prior=JSON.parse(row.prior),candidate=JSON.parse(row.candidate);
 if(prior.audit_cursor!==candidate.audit_cursor||prior.modified!==candidate.modified||prior.requests!==candidate.requests||prior.parking_operations!==candidate.parking_operations)fail('SNAPSHOT');
 const key=crypto.createHmac('sha256',seed).update('zs-app-stage-audit-v1').digest('hex');
 function outcome(fn,snapshot,line){
  try{fn([snapshot],key,seed);return 'MATCH';}
  catch(e){
   if(e?.message===prefix+'RECEIPT'){
    const site=String(e.stack??'').split('\n').find(x=>x.includes('at verifyRehearsalSnapshot ')&&x.includes('stage-parking-history-witness.cjs:'));
    return site?.includes('stage-parking-history-witness.cjs:'+line+':')?'CREATION_MISMATCH':'OTHER_REJECTION';
   }
   if(typeof e?.message==='string'&&e.message.startsWith(prefix))return 'OTHER_REJECTION';
   return 'UNCLASSIFIED';
  }
 }
 return 'OLD_'+outcome(previous.verifyRehearsalSnapshot,prior,112)+' NEW_'+outcome(verifyRehearsalSnapshot,candidate,142);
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
 const previous=oldVerifier(),sql=pairedSql(previous);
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
 const outcome=classify(previous,result[0].results[0],seed);
 report('ZS_PARKING_WITNESS_COMPARE_RESULT '+outcome);
 return outcome;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_PARKING_WITNESS_COMPARE_[A-Z_]+$/.test(e?.message)?e.message:'ZS_PARKING_WITNESS_COMPARE_FAILED');process.exitCode=1;});
module.exports={pairedSql,oldVerifier,run,readScope,classify,REPO,PARENT,TITLE};
