'use strict';
// Single-use stage diagnosis. Never output row contents, SQL text or credentials.
const {checkQuota}=require('./d1-quota-preflight.cjs');
const MARK='ZS_APP_NATIVE_BUSINESS_STAGE_20261124',DBNAME='zenryoku-smash-app-native-business-stage-d1',BUDGET=20000,READ_STOP=4900000,WRITE_STOP=98000;
const LABELS=['state','members','pools','lr','cards','samples','managed','initialization'];
const fail=x=>{throw Error('SMASH_ADMIN_INSPECT_'+x);};
function classify(s){s=typeof s==='string'?s:'';return /free tier daily row (read|write) limit/i.test(s)?'DAILY_QUOTA':/overloaded|CPU time limit|memory limit|resources consumed/i.test(s)?'RESOURCE_LIMIT':/no such (column|table)|syntax error|SQLITE_ERROR|parser stack|expression tree|too many terms|malformed JSON/i.test(s)?'SQL_ERROR':/timed out|timeout/i.test(s)?'TIMEOUT':/unauthorized|forbidden|permission/i.test(s)?'ACCESS_DENIED':'UNCLASSIFIED';}
// Never expose raw Cloudflare error messages or SQL.
function sqlDetail(s){
 return /parser stack overflow/i.test(s)?'PARSER_STACK':/expression tree|too many terms/i.test(s)?'EXPRESSION_LIMIT':/no such column/i.test(s)?'MISSING_COLUMN':/no such table/i.test(s)?'MISSING_TABLE':/syntax error/i.test(s)?'SYNTAX':/malformed JSON|malformed json/i.test(s)?'INVALID_JSON':/SQLITE_ERROR/i.test(s)?'SQLITE_OTHER':'UNCLASSIFIED';
}
function scope(e,marker='approved-smash-admin-pool-fix-inspect-20261201'){return e.GITHUB_REPOSITORY==='hitoriojisan52/zenryoku-smash-staging'&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.ZS_SMASH_ADMIN_INSPECT===marker&&e.ZS_APP_STAGE_READY==='true';}
async function inspect(env,{fetcher=fetch,now=new Date(),log=console.log,quota=checkQuota,statements}={}){
 if(!scope(env))fail('SCOPE');
 const account=env.ZS_APP_STAGE_ACCOUNT_ID,id=env.ZS_APP_STAGE_DB_ID,token=env.ZS_APP_STAGE_D1_TOKEN,analytics=env.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(!/^[0-9a-f]{32}$/i.test(account||'')||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')||!/^\S{20,500}$/.test(token||'')||token===analytics)fail('CONFIG');
 const usage=await quota({account,token:analytics,fetcher,now:now.getTime()});
 log('SMASH_ADMIN_INSPECT_QUOTA '+JSON.stringify(usage));
 // User-approved exception for this single read-only incident diagnosis only.
 // Other deployment/usage checks keep their existing limits. Analytics may lag.
 if(!Number.isSafeInteger(usage.rowsRead)||usage.rowsRead<0||!Number.isSafeInteger(usage.rowsWritten)||usage.rowsWritten<0)fail('QUOTA_SHAPE');
 if(usage.rowsRead+BUDGET>=READ_STOP||usage.rowsWritten>=WRITE_STOP){log('SMASH_ADMIN_INSPECT_STOP RESERVE');return {status:'reserve'};}
 const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+id;
 const request=async(label,sql,params=[])=>{
  let r,b;try{r=await fetcher(base+(sql===null?'':'/query'),{method:sql===null?'GET':'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},signal:AbortSignal.timeout(15000),...(sql===null?{}:{body:JSON.stringify({sql,params})})});b=await r.json();}catch{log('SMASH_ADMIN_INSPECT_FAILURE '+label+' TRANSPORT');fail('TRANSPORT');}
  if(!r.ok||r.redirected||b?.success!==true){const message=Array.isArray(b?.errors)?b.errors.map(x=>x?.message).join(' '):'';const reason=classify(message),detail=sqlDetail(message);log('SMASH_ADMIN_INSPECT_FAILURE '+label+' '+reason+' '+detail);throw Object.assign(Error('SMASH_ADMIN_INSPECT_REMOTE'),{knownSqlError:!r.redirected&&r.status===400&&reason==='SQL_ERROR'});}
  return b.result;
 };
 const meta=await request('identity',null);if(meta?.uuid!==id||meta?.name!==DBNAME)fail('IDENTITY');
 let used=0;
 const query=async(label,sql,params=[])=>{
  if((!sql.startsWith('SELECT ')&&!sql.startsWith('WITH diagnostic_rows AS MATERIALIZED ('))||sql.includes(';'))fail('NOT_READ_ONLY');
  const result=await request(label,sql,params),row=result?.[0]?.results?.[0],m=result?.[0]?.meta;
  if(!Array.isArray(result)||result.length!==1||result[0]?.success!==true||result[0]?.results?.length!==1||!Number.isSafeInteger(m?.rows_read)||m.rows_read<0||m?.rows_written!==0||!row)fail('RESULT_SHAPE');
  used+=m.rows_read;
  // Cumulative stop after each completed query, not a hard per-query bound.
  if(used>BUDGET||usage.rowsRead+used>=READ_STOP){log('SMASH_ADMIN_INSPECT_STOP BUDGET '+used);fail('BUDGET');}
  return {row,read:m.rows_read};
 };
 const guard=await query('guard',"SELECT (SELECT COUNT(*) FROM zs_app_business_stage_guard WHERE marker=? AND auth_only=1) AS stage,(SELECT COUNT(*) FROM pragma_table_list('zs_app_native_integration_guard') WHERE schema='main' AND name='zs_app_native_integration_guard' COLLATE BINARY) AS synthetic",[MARK]);
 if(guard.row.stage!==1||guard.row.synthetic!==0)fail('GUARD');
 if(!statements){const {mySmashAdminReadStatements}=await import('../d1-staging/app-native/my-smash-admin.mjs');const capture={prepare(sql){return {bind(...params){return {sql,params};}};}};statements=mySmashAdminReadStatements(capture,{mySmashImageEnabled:true,mySmashManagedEnabled:true,mySmashSamplesEnabled:true,mySmashAutoInitEnabled:true,now});}
 if(!Array.isArray(statements)||statements.length!==LABELS.length)fail('STATEMENTS');
 const results=[];
 for(let i=0;i<LABELS.length;i++){
  const label=LABELS[i],s=statements[i];
  if(typeof s?.sql!=='string'||!Array.isArray(s.params)||(!s.sql.startsWith('SELECT ')&&!s.sql.startsWith('WITH pending AS ('))||s.sql.includes(';'))fail('SQL_SCOPE');
  const validSample=x=>"(("+x+" GLOB 'S[0-9][0-9]' AND "+x+" BETWEEN 'S01' AND 'S24') OR (length("+x+")=18 AND substr("+x+",1,2)='S-' AND substr("+x+",3) NOT GLOB '*[^0-9a-f]*'))";
  const columns=label==='state'?', MAX(nrVersion) AS nrVersion,MAX(poolReady) AS poolReady':label==='samples'?", SUM(CASE WHEN sample_id IS NULL OR slot_id IS NULL OR NOT "+validSample('sample_id')+" OR NOT "+validSample('slot_id')+" OR typeof(version)<>'integer' OR version<1 OR version>9007199254740991 OR typeof(display_name)<>'text' OR display_name='' OR selectable NOT IN (0,1) OR uploaded NOT IN (0,1) THEN 1 ELSE 0 END) AS invalid":'';
  let row,read;
  if(label==='state'){
   // The state row contains only operational settings, not member identifiers or names.
   // Execute the exact production SELECT without a diagnostic CTE around it.
   try{const exact=await query('state_exact',s.sql,s.params);row={n:1,nrVersion:exact.row.nrVersion,poolReady:exact.row.poolReady};read=exact.read;}
   catch(e){
    if(!e?.knownSqlError)throw e;
    // Different fixed SELECTs, not a retry: isolate the readiness expression.
    const {mySmashPoolReady}=await import('../d1-staging/app-native/my-smash-store.mjs');
    const needle='('+mySmashPoolReady+') AS poolReady';
    if(s.sql.split(needle).length!==2||s.params.length!==0)fail('STATE_PROBE_SCOPE');
    const base=await query('state_without_pool',s.sql.replace(needle,'NULL AS poolReady'),[]);
    if(!Number.isSafeInteger(base.row.nrVersion))fail('STATE_PROBE_SHAPE');
    log('SMASH_ADMIN_INSPECT_RESULT '+JSON.stringify({label:'state_without_pool',nrVersion:base.row.nrVersion,read:base.read}));
    const pool=await query('state_pool_only','SELECT ('+mySmashPoolReady+') AS poolReady',[]);
    if(![0,1].includes(pool.row.poolReady))fail('STATE_PROBE_SHAPE');
    log('SMASH_ADMIN_INSPECT_RESULT '+JSON.stringify({label:'state_pool_only',poolReady:pool.row.poolReady,read:pool.read}));
    // Never report a successful production read if the exact SELECT failed.
    fail('STATE_EXACT_FAILED');
   }
   if(![0,1].includes(row.poolReady)||![0,1,2].includes(row.nrVersion))fail('STATE_PROBE_SHAPE');
  }else({row,read}=await query(label,'WITH diagnostic_rows AS MATERIALIZED ('+s.sql+') SELECT COUNT(*) AS n'+columns+' FROM diagnostic_rows',s.params));
  if(!Number.isSafeInteger(row.n)||row.n<0)fail('COUNT');
  const result={label,n:row.n,read,...(label==='state'?{nrVersion:row.nrVersion,poolReady:row.poolReady}:{}),...(label==='samples'?{invalid:row.invalid}:{})};
  if(Object.entries(result).some(([k,v])=>k!=='label'&&v!==null&&!Number.isSafeInteger(v)))fail('AGGREGATE');
  log('SMASH_ADMIN_INSPECT_RESULT '+JSON.stringify(result));results.push(result);
  if(label==='state'&&row.n!==1||label==='members'&&row.n>1000||label==='lr'&&row.n>100||label==='cards'&&row.n>180||label==='samples'&&(row.n<1||row.n>100||row.invalid!==0)||label==='initialization'&&row.n>1000)fail('DATA_SHAPE_'+label.toUpperCase());
 }
 return {status:'ok',results,used};
}
// Fixed incident window around the screenshot timestamp (UTC). Aggregate Worker outcomes,
// not HTTP status codes or a route-specific trace. Only Analytics read permission is supplied.
const RUNTIME_MARK='approved-smash-runtime-inspect-20261130',WORKER='zenryoku-smash-app-native-business-stage',START='2026-11-30T13:58:00Z',END='2026-11-30T14:04:00Z';
async function inspectRuntime(env,{fetcher=fetch}={}){
 if(!scope(env,RUNTIME_MARK))fail('SCOPE');
 const account=env.ZS_APP_STAGE_ACCOUNT_ID,token=env.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(!/^[a-f0-9]{32}$/i.test(account||'')||!/^\S{20,500}$/.test(token||''))fail('CONFIG');
 const query='query SmashWorkerIncident($accountTag: string!) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:20,filter:{scriptName:"'+WORKER+'",datetime_geq:"'+START+'",datetime_lt:"'+END+'"}) { dimensions { scriptName status } sum { requests errors subrequests } quantiles { cpuTimeP50 cpuTimeP99 } } } } }';
 let r,b;try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account}}),signal:AbortSignal.timeout(15000)});}catch{fail('RUNTIME_TRANSPORT');}
 if(r?.status===401||r?.status===403)fail('RUNTIME_ACCESS');
 if(r?.status===429)fail('RUNTIME_RATE_LIMIT');
 if(r?.ok!==true||r.redirected!==false)fail('RUNTIME_UNAVAILABLE');
 try{b=await r.json();}catch{fail('RUNTIME_SHAPE');}
 const accounts=b?.data?.viewer?.accounts,rows=accounts?.[0]?.workersInvocationsAdaptive;
 if((b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))||!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(rows)||rows.length>=20)fail('RUNTIME_SHAPE');
 const statuses=new Set(['success','clientDisconnected','scriptThrewException','exceededResources','internalError']),seen=new Set(),out=[];
 for(const row of rows){
  const d=row?.dimensions,s=row?.sum,q=row?.quantiles;
  if(d?.scriptName!==WORKER||!statuses.has(d?.status)||seen.has(d.status)||![s?.requests,s?.errors,s?.subrequests].every(x=>Number.isFinite(x)&&x>=0)||![q?.cpuTimeP50,q?.cpuTimeP99].every(x=>x===null||Number.isFinite(x)&&x>=0))fail('RUNTIME_SHAPE');
  seen.add(d.status);out.push({status:d.status,requests:s.requests,errors:s.errors,subrequests:s.subrequests,cpuTimeP50Us:q.cpuTimeP50,cpuTimeP99Us:q.cpuTimeP99});
 }
 return {start:START,end:END,state:out.length?'observed':'no_data',outcomes:out};
}
if(require.main===module){
 const e=process.env;
 (e.ZS_SMASH_ADMIN_INSPECT===RUNTIME_MARK?inspectRuntime(e).then(r=>console.log('SMASH_ADMIN_RUNTIME_RESULT '+JSON.stringify(r))):inspect(e)).catch(e=>{console.error(/^SMASH_ADMIN_INSPECT_[A-Z_]+$/.test(e?.message||'')?e.message:'SMASH_ADMIN_INSPECT_UNKNOWN');process.exitCode=1;});
}
module.exports={inspect,classify,sqlDetail,scope,inspectRuntime};
