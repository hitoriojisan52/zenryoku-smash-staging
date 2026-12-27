'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {guardedSql,MAX_READ}=require('./stage-bonus-migration-diagnostic-once.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {bonusV3GlobalSql,bonusV3GlobalId,practiceBonusEverySql}=require('../d1-staging/app-native/my-smash-bonus-rule.mjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',OWNER='hitoriojisan52',OWNER_ID='357278270',REPO_ID='1459765623';
const PARENT='d979d8d53da582935976a6b2e17c18027ed5bf67',TITLE='#1267 approved stage zero bonus activation once',FILE='.github/workflows/stage-bonus-activate-zero-once.yml';
const APPROVAL='8126166896',DIAG='8125902267',DIAG_RUN='52141693750';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',ORIGIN='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
// This is an explicitly authorized infrastructure operation, not a LIFF
// member action. Never invent/impersonate a member or record their LINE ID.
const ACTOR='SYSTEM-STAGE-BONUS-V3',OP=bonusV3GlobalId,MAX_WRITE=100;
const EXPECTED=Object.freeze({ready:1,eligible:14,excluded:0,inactiveHistory:6,blocked:0,pending:0,zero:14,eligibleBlocked:0,excludedResidual:0,tickets:0,maxDelta:0});
const fail=c=>{throw Error('ZS_STAGE_BONUS_ZERO_'+c);};
function readScope(env,event){
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REPOSITORY_ID!==REPO_ID||env.GITHUB_ACTOR!==OWNER||env.GITHUB_ACTOR_ID!==OWNER_ID||env.GITHUB_TRIGGERING_ACTOR!==OWNER||env.GITHUB_JOB!=='activate-zero-once'||env.GITHUB_WORKFLOW_REF!==REPO+'/'+FILE+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||event?.repository?.full_name!==REPO||String(event?.repository?.id)!==REPO_ID||event?.sender?.login!==OWNER||String(event?.sender?.id)!==OWNER_ID||event?.ref!=='refs/heads/main'||event?.before!==PARENT||event?.head_commit?.message?.split('\n')[0]!==TITLE||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||event?.after!==env.GITHUB_SHA||!/^\d{1,30}$/.test(env.GITHUB_RUN_ID||''))fail('ONE_TIME_OWNER_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1,ZS_APP_STAGE_WORKER_TOKEN:worker,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics,ZS_APP_STAGE_KEY_SEED:seed}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||env.ZS_APP_STAGE_ORIGIN!==ORIGIN||!/^[a-f0-9]{32}$/i.test(account||'')||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')||new Set([d1,worker,analytics,seed]).size!==4||[d1,worker,analytics].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t))||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||''))fail('TARGET');
 return {account,id,d1,worker,analytics,seed};
}
function assertMain(sha){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:65536,timeout:15000}).trim();
 if(git('rev-parse','HEAD')!==sha||git('rev-parse','HEAD^')!==PARENT||git('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_MOVED');
 for(const path of ['scripts/stage-bonus-migration-diagnostic-once.cjs','d1-staging/app-native/my-smash-rewards.mjs','d1-staging/app-native/my-smash-bonus-rule.mjs','scripts/d1-quota-preflight.cjs'])if(git('rev-parse',PARENT+':'+path)!==git('hash-object',path))fail('PINNED_SOURCE_MOVED');
}
const one=()=>({sql:"SELECT CASE WHEN changes()=1 THEN 1 ELSE json_extract('ZS_STAGE_BONUS_ZERO_WRITE_COUNT','$.ok') END AS authorized",params:[]});
const versionFence="(SELECT COUNT(*) FROM app_smash_admin_control a WHERE a.singleton_key='smash' AND a.version=1+(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0))=1";
const actorFence="NOT EXISTS(SELECT 1 FROM members WHERE member_id='"+ACTOR+"') AND NOT EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id='"+ACTOR+"')";
const validEligible="m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0";
function plan({at,requestHash,runId}){
 if(typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at||!/^[a-f0-9]{64}$/.test(requestHash||'')||!/^\d{1,30}$/.test(runId||''))fail('PLAN');
 const source=guardedSql();if(!source.startsWith('SELECT ')||source.includes(';')||(source.match(/\?/g)||[]).length!==1)fail('SOURCE');
 const matches=Object.entries(EXPECTED).map(([k,v])=>k+'='+v).join(' AND ');
 const q=(sql,...params)=>({sql,params});
 const detail=JSON.stringify({detail:{permitRecord:APPROVAL,excludedResiduals:[],authority:'github-owner-approved-stage-system',diagnosticRecord:DIAG,diagnosticRun:DIAG_RUN,activationRun:runId,eligible:14,tickets:0}});
 return [
  // The actual same bounded diagnostic snapshot is evaluated inside the
  // same D1 transaction as both writes. No pre-read/write race.
  q("SELECT CASE WHEN ("+matches+") AND "+versionFence+" AND "+actorFence+" THEN 1 ELSE json_extract('ZS_STAGE_BONUS_ZERO_GUARD','$.ok') END AS authorized FROM ("+source+")",at),
  q("INSERT INTO app_smash_admin_operations SELECT ?,?,?,'practiceBonusV3',?,json_object('bonusEvery',5,'eligible',14,'tickets',0),?,json_object('operationId',?,'action','practiceBonusV3','version',version+1,'bonusEvery',3) FROM app_smash_admin_control WHERE singleton_key='smash' AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?)",OP,ACTOR,requestHash,at,detail,OP,OP),
  one(),
  q("UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND EXISTS(SELECT 1 FROM app_smash_admin_operations a WHERE a.operation_id=? AND a.actor_member_id=? AND a.request_hash=? AND a.at_raw=? AND json_extract(a.response_json,'$.version')=app_smash_admin_control.version+1)",OP,ACTOR,requestHash,at),
  one(),
  q("SELECT CASE WHEN "+bonusV3GlobalSql+" AND "+versionFence+" AND "+actorFence+" AND (SELECT COUNT(*) FROM app_smash_admin_operations a JOIN app_smash_admin_control c ON c.singleton_key='smash' WHERE a.operation_id=? AND a.actor_member_id=? AND a.request_hash=? AND a.at_raw=? AND a.after_json=? AND json_extract(a.response_json,'$.version')=c.version)=1 AND (SELECT COUNT(*) FROM members m JOIN app_smash_profiles p USING(member_id) WHERE "+validEligible+" AND "+practiceBonusEverySql('m.member_id')+"=3)=14 THEN 1 ELSE json_extract('ZS_STAGE_BONUS_ZERO_WITNESS','$.ok') END AS authorized,(SELECT version FROM app_smash_admin_control WHERE singleton_key='smash') AS version,14 AS eligible,3 AS bonusEvery,0 AS tickets",OP,ACTOR,requestHash,at,detail)
 ];
}
function resultSummary(result){
 if(!Array.isArray(result)||result.length!==6||result.some(x=>x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0))fail('RESULT_UNKNOWN_NO_RETRY');
 for(const i of [0,2,4,5])if(result[i].meta.rows_written!==0||result[i].results.length!==1||result[i].results[0].authorized!==1)fail('RESULT_UNKNOWN_NO_RETRY');
 for(const i of [1,3])if(result[i].meta.rows_written<1||result[i].results.length!==0)fail('RESULT_UNKNOWN_NO_RETRY');
 const final=result[5].results[0],keys=['authorized','version','eligible','bonusEvery','tickets'];
 if(Object.keys(final).length!==keys.length||keys.some(k=>!Object.hasOwn(final,k))||!Number.isSafeInteger(final.version)||final.version<2||final.eligible!==14||final.bonusEvery!==3||final.tickets!==0)fail('RESULT_UNKNOWN_NO_RETRY');
 const rowsRead=result.reduce((sum,x)=>sum+x.meta.rows_read,0),rowsWritten=result.reduce((sum,x)=>sum+x.meta.rows_written,0);
 if(!Number.isSafeInteger(rowsRead)||rowsRead>MAX_READ||!Number.isSafeInteger(rowsWritten)||rowsWritten>MAX_WRITE)fail('RESULT_UNKNOWN_NO_RETRY');
 return {version:final.version,eligible:14,bonusEvery:3,tickets:0,rowsRead,rowsWritten,businessWrites:2};
}
async function run({env,event,fetcher=fetch,checkMain=assertMain,quota=checkQuota,report=console.log,clock=()=>new Date()}){
 const {account,id,d1,worker,analytics,seed}=readScope(env,event);checkMain(env.GITHUB_SHA);
 const api='https://api.cloudflare.com/client/v4/accounts/'+account,path='/d1/database/'+id;
 async function get(p,token){let r,b;try{r=await fetcher(api+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});b=await r.json();}catch{fail('TARGET_UNCONFIRMED');}if(!r.ok||r.redirected!==false||b?.success!==true)fail('TARGET_UNCONFIRMED');return b.result;}
 const db=await get(path,d1);if(db?.name!==DBNAME||db.uuid!==id)fail('DB_NAME_UUID');
 const settings=await get('/workers/scripts/'+NAME+'/settings',worker),binding=settings?.bindings?.filter(b=>b.name==='APP_NATIVE_BFF_DB');
 if(binding?.length!==1||binding[0].type!=='d1'||binding[0].id!==id||settings.bindings.some(b=>b.name==='APP_NATIVE_DB'))fail('DB_BINDING');
 const now=clock(),at=now.toISOString();let q;try{q=await quota({account,token:analytics,fetcher,now:now.getTime()});}catch{fail('QUOTA');}
 if(!q?.withinReserve||q.day!==at.slice(0,10)||![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0)||q.rowsRead+MAX_READ>=3500000||q.rowsWritten+MAX_WRITE>=70000)fail('QUOTA');
 const key=crypto.createHmac('sha256',seed).update('zs-app-stage-audit-v1').digest('hex');
 const requestHash=crypto.createHmac('sha256',key).update(JSON.stringify(['practice-bonus-v3-stage-zero',ACTOR,APPROVAL,DIAG,env.GITHUB_SHA,env.GITHUB_RUN_ID])).digest('hex');
 const batch=plan({at,requestHash,runId:env.GITHUB_RUN_ID});
 if(batch.some(x=>Buffer.byteLength(x.sql)>32768||x.sql.includes(';')))fail('SQL_SCOPE');
 checkMain(env.GITHUB_SHA);if(clock().toISOString().slice(0,10)!==q.day)fail('QUOTA_DAY_CHANGED');
 report('ZS_STAGE_BONUS_ZERO_BATCH_INTENT');
 let res,data;try{res=await fetcher(api+path+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+d1,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(30000)});data=await res.json();}catch{fail('RESULT_UNKNOWN_NO_RETRY');}
 if(!res.ok||res.redirected!==false||data?.success!==true)fail('RESULT_UNKNOWN_NO_RETRY');
 const summary=resultSummary(data.result);
 checkMain(env.GITHUB_SHA);
 const out={...summary,observedAt:at,accountRowsReadBefore:q.rowsRead,accountRowsWrittenBefore:q.rowsWritten};
 report('ZS_STAGE_BONUS_ZERO_RESULT '+JSON.stringify(out));return out;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_STAGE_BONUS_ZERO_[A-Z_]+$/.test(e?.message)?e.message:'ZS_STAGE_BONUS_ZERO_FAILED_NO_RETRY');process.exitCode=1;});
module.exports={plan,resultSummary,readScope,run,REPO,OWNER,OWNER_ID,REPO_ID,PARENT,TITLE,FILE,ACTOR,OP,APPROVAL,MAX_READ,MAX_WRITE};
