'use strict';
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {checkQuota}=require('./d1-quota-preflight.cjs');
// The fixed parent and exact title consume this approval once on first main push.
// No migration writer, workflow dispatch, or business API is exposed here.
const REPO='hitoriojisan52/zenryoku-smash-staging',PARENT='e72a69b2923412c465cd8d76e5c05de298251af2',TITLE='#1267 approved stage bonus diagnosis once';
const NAME='zenryoku-smash-app-native-business-stage',DBNAME=NAME+'-d1',MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124';
const MAX_READ=500000,MAX_ELIGIBLE=100,MAX_JOURNAL=10000;
const fail=code=>{throw Error('ZS_STAGE_BONUS_DIAG_'+code);};
// Reuse the actual read-only reconciliation SQL, not a second reward algorithm.
// The adapter merely captures the prepared SELECT; no D1/session or writer exists.
function sourceProbe(){
 const {mySmashRewardPending}=require('../d1-staging/app-native/my-smash-rewards.mjs');
 const plan=mySmashRewardPending({prepare(sql){return {bind(...params){return {sql,params};}};}},'M-FIXTURE','2026-12-27T00:00:00.000Z');
 const prefix='WITH params(member_id,at_raw) AS (VALUES(?,?)), ';
 if(!plan.sql.startsWith(prefix)||!plan.sql.endsWith(' AS pending')||(plan.sql.match(/\?/g)||[]).length!==2||plan.sql.includes(';')||plan.params.length!==2)fail('PROBE_LAYOUT');
 // The exact current confirmed ledger receipt criterion used by migrationPreview;
 // reuse the source states returned by the canonical reconciliation CTE.
 const unproved="EXISTS(SELECT 1 FROM states s JOIN practices p ON p.practice_id=s.practice_id JOIN ledger_rows l ON l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id WHERE s.state='final' AND COALESCE((SELECT n FROM confirmation_proof c WHERE c.target_id=l.row_id AND c.version=l.version),0)<>1)";
 return "(SELECT json_array(pending,unproved) FROM ("+plan.sql.replace(prefix,"WITH params(member_id,at_raw) AS (VALUES(x.member_id,?)), ")+", "+unproved+" AS unproved))";
}
function guardedSql(){
 // Limits on input cardinality fail closed before running per-member source
 // probes. The per-run rows_read cap is checked against actual returned meta.
 const count=(table,max)=>"(SELECT COUNT(*) FROM (SELECT 1 FROM "+table+" LIMIT "+(max+1)+"))";
 const limits=[['members',150],['app_smash_profiles',150],['app_smash_admin_operations',10000],['app_smash_ticket_journal',MAX_JOURNAL],['practices',500],['attendances',5000],['payments',5000],['ledger_rows',1500],['visitor_requests',1000],['operation_audit',10000],['practice_delete_archive_chunks',500],['app_smash_eligibility_events',3000],['withdrawal_history',500]];
 const sizes=limits.map(([t,n])=>count(t,n)+" AS "+t).join(', ');
 const bounds=limits.map(([t,n])=>t+'<='+n).join(' AND ');
 const eligibleCount="(SELECT COUNT(*) FROM members m JOIN app_smash_profiles p USING(member_id) WHERE m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0)";
 // Conservative work-envelope for the correlated source probes. Not a D1
 // rows_read guarantee: use the actual metadata after the single query too.
 const work="eligible*(attendances+payments+practices+ledger_rows+visitor_requests+app_smash_ticket_journal+app_smash_eligibility_events+practice_delete_archive_chunks+withdrawal_history)<=300000";
 const scope="(SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker='"+MARK+"' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main') AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1 AND (SELECT COUNT(*) FROM app_smash_ticket_program t JOIN app_smash_program_epoch e USING(singleton_key) WHERE t.singleton_key='smash' AND t.state='active' AND e.activated_at IS NOT NULL)=1 AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id='SMASH-PRACTICE-BONUS-V3' OR operation_id LIKE 'SMASH-PRACTICE-BONUS-V3:%' OR kind IN ('practiceBonusV3','practiceBonusV3Member'))";
 return `SELECT * FROM (
 WITH sizes AS MATERIALIZED (SELECT ${sizes},${eligibleCount} AS eligible),
 ready AS MATERIALIZED (SELECT 1 AS ok FROM sizes WHERE ${scope} AND ${bounds} AND eligible<=${MAX_ELIGIBLE} AND ${work}),
 confirmation_proof AS MATERIALIZED (SELECT target_id,json_extract(result_json,'$.response.version') AS version,COUNT(*) AS n FROM operation_audit WHERE EXISTS(SELECT 1 FROM ready) AND operation='ledger.change' AND json_extract(result_json,'$.response.action')='confirm' GROUP BY target_id,version),
 nets AS MATERIALIZED (SELECT member_id,SUM(CASE WHEN kind IN ('practice','practice_adjust') THEN delta ELSE 0 END) AS p,SUM(CASE WHEN kind IN ('practice_bonus','practice_bonus_adjust') THEN delta ELSE 0 END) AS b FROM app_smash_ticket_journal WHERE EXISTS(SELECT 1 FROM ready) GROUP BY member_id),
 ids AS (SELECT member_id FROM members WHERE active=1 AND EXISTS(SELECT 1 FROM ready) UNION SELECT member_id FROM nets),
 cohort AS MATERIALIZED (SELECT ids.member_id,COALESCE(n.p,0) AS p,COALESCE(n.b,0) AS b,COALESCE(m.active=1,0) AS active,COALESCE(m.active=1 AND sp.consent='accepted' AND sp.owner_enabled=1 AND sp.developer_stopped=0,0) AS eligible FROM ids LEFT JOIN nets n USING(member_id) LEFT JOIN members m USING(member_id) LEFT JOIN app_smash_profiles sp USING(member_id)),
 facts AS MATERIALIZED (SELECT x.*,CASE WHEN eligible=1 THEN ${sourceProbe()} ELSE '[0,0]' END AS proof FROM cohort x),
 classified AS MATERIALIZED (SELECT *, (p/9)*3-b AS delta,CASE WHEN p<0 OR p%3<>0 OR b<0 OR b%3<>0 OR b>(p/9)*3 OR (active=1 AND b<>(p/15)*3) OR (eligible=1 AND (json_extract(proof,'$[0]') IS NOT 0 OR json_extract(proof,'$[1]') IS NOT 0)) THEN 1 ELSE 0 END AS blocked FROM facts)
 SELECT (SELECT COUNT(*) FROM ready) AS ready,COALESCE(SUM(eligible),0) AS eligible,COALESCE(SUM(active=1 AND eligible=0),0) AS excluded,
 COALESCE(SUM(active=0),0) AS inactiveHistory,COALESCE(SUM(blocked),0) AS blocked,
 COALESCE(SUM(eligible=1 AND blocked=0 AND delta>0),0) AS pending,
 COALESCE(SUM(eligible=1 AND blocked=0 AND delta=0),0) AS zero,
 COALESCE(SUM(eligible=1 AND blocked=1),0) AS eligibleBlocked,
 COALESCE(SUM(active=1 AND eligible=0 AND blocked=0 AND delta>0),0) AS excludedResidual,
 COALESCE(SUM(CASE WHEN eligible=1 AND blocked=0 AND delta>0 THEN delta ELSE 0 END),0) AS tickets,
 COALESCE(MAX(CASE WHEN eligible=1 AND blocked=0 THEN delta ELSE 0 END),0) AS maxDelta
 FROM classified)`;
}
const keys=['ready','eligible','excluded','inactiveHistory','blocked','pending','zero','eligibleBlocked','excludedResidual','tickets','maxDelta'];
function classify(row){
 if(!row||Object.keys(row).length!==keys.length||keys.some(k=>!Number.isSafeInteger(row[k])||row[k]<0)||row.ready!==1)fail('SCOPE_OR_BOUNDS');
 if(row.eligible>MAX_ELIGIBLE||row.eligible+row.excluded>150||row.inactiveHistory>MAX_JOURNAL+150||row.eligible!==row.pending+row.zero+row.eligibleBlocked||row.eligibleBlocked>row.blocked||row.blocked>row.eligible+row.excluded+row.inactiveHistory||row.excludedResidual>row.excluded||row.tickets>MAX_JOURNAL*3||row.tickets%3||row.maxDelta%3||row.tickets<3*row.pending||row.maxDelta>row.tickets||row.maxDelta*row.pending<row.tickets||(row.pending===0)!==(row.tickets===0))fail('COUNTS');
 return Object.fromEntries(keys.map(k=>[k,row[k]]));
}
function readScope(env,event){
 if(env.GITHUB_REPOSITORY!==REPO||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||event?.repository?.full_name!==REPO||event?.ref!=='refs/heads/main'||event?.before!==PARENT||event?.head_commit?.message?.split('\n')[0]!==TITLE||! /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||event?.after!==env.GITHUB_SHA)fail('ONE_TIME_SCOPE');
 const {ZS_APP_STAGE_ACCOUNT_ID:account,ZS_APP_STAGE_DB_ID:id,ZS_APP_STAGE_D1_TOKEN:d1,ZS_APP_STAGE_WORKER_TOKEN:worker,ZS_APP_STAGE_ANALYTICS_TOKEN:analytics}=env;
 if(env.ZS_APP_STAGE_READY!=='true'||env.ZS_APP_STAGE_ORIGIN!=='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev'||! /^[a-f0-9]{32}$/i.test(account||'')||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')||new Set([d1,worker,analytics]).size!==3||[d1,worker,analytics].some(t=>typeof t!=='string'||!/^\S{20,500}$/.test(t)))fail('TARGET');
 return {account,id,d1,worker,analytics};
}
function assertMain(sha){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:65536,timeout:15000}).trim();
 if(git('rev-parse','HEAD')!==sha||git('rev-parse','HEAD^')!==PARENT||git('ls-remote','origin','refs/heads/main')!==sha+'\trefs/heads/main')fail('MAIN_MOVED');
 for(const path of ['d1-staging/app-native/my-smash-rewards.mjs','d1-staging/app-native/my-smash-bonus-rule.mjs','scripts/d1-quota-preflight.cjs'])if(git('rev-parse',PARENT+':'+path)!==git('hash-object',path))fail('PRIOR_SOURCE_MOVED');
}
async function run({env,event,fetcher=fetch,checkMain=assertMain,quota=checkQuota,report=console.log,clock=()=>new Date()}){
 const {account,id,d1,worker,analytics}=readScope(env,event);checkMain(env.GITHUB_SHA);
 const sql=guardedSql(),now=clock(),instant=now.toISOString();
 if(!sql.startsWith('SELECT ')||sql.includes(';')||Buffer.byteLength(sql)>32768||(sql.match(/\?/g)||[]).length!==1)fail('SQL_SCOPE');
 const api='https://api.cloudflare.com/client/v4/accounts/'+account,path='/d1/database/'+id;
 async function request(path,token,readQuery=false){
  let res,data;try{res=await fetcher(api+path,{method:readQuery?'POST':'GET',headers:{authorization:'Bearer '+token,accept:'application/json',...(readQuery?{'content-type':'application/json'}:{})},redirect:'manual',signal:AbortSignal.timeout(15000),...(readQuery?{body:JSON.stringify({sql,params:[instant]})}:{})});data=await res.json();}catch{fail('READ_UNCONFIRMED');}
  if(!res.ok||res.redirected!==false||data?.success!==true)fail('READ_UNCONFIRMED');return data.result;
 }
 const db=await request(path,d1);if(db?.name!==DBNAME||db.uuid!==id)fail('DB_NAME_UUID');
 const settings=await request('/workers/scripts/'+NAME+'/settings',worker),binding=settings?.bindings?.filter(b=>b.name==='APP_NATIVE_BFF_DB');
 if(binding?.length!==1||binding[0].type!=='d1'||binding[0].id!==id||settings.bindings.some(b=>b.name==='APP_NATIVE_DB'))fail('DB_BINDING');
 let q;try{q=await quota({account,token:analytics,fetcher,now:now.getTime()});}catch{fail('QUOTA');}
 if(!q?.withinReserve||q.day!==instant.slice(0,10)||![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0)||q.rowsRead+MAX_READ>=3500000||q.rowsWritten>=70000)fail('QUOTA');
 checkMain(env.GITHUB_SHA);if(clock().toISOString().slice(0,10)!==q.day)fail('QUOTA_DAY_CHANGED');
 const result=await request(path+'/query',d1,true),meta=result?.[0]?.meta;
 if(result?.length!==1||result[0]?.success!==true||result[0].results?.length!==1||meta?.rows_written!==0||!Number.isSafeInteger(meta.rows_read)||meta.rows_read<1||meta.rows_read>MAX_READ)fail('READ_RESULT');
 checkMain(env.GITHUB_SHA);
 const outcome=classify(result[0].results[0]);
 const summary={...outcome,observedAt:instant,rowsRead:meta.rows_read,rowsWritten:0,accountRowsReadBefore:q.rowsRead,accountRowsWrittenBefore:q.rowsWritten};
 report('ZS_STAGE_BONUS_DIAG_RESULT '+JSON.stringify(summary));return summary;
}
if(require.main===module)Promise.resolve().then(()=>run({env:process.env,event:JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'))})).catch(e=>{console.error(/^ZS_STAGE_BONUS_DIAG_[A-Z_]+$/.test(e?.message)?e.message:'ZS_STAGE_BONUS_DIAG_FAILED');process.exitCode=1;});
module.exports={guardedSql,sourceProbe,classify,run,readScope,REPO,PARENT,TITLE,MAX_READ};
