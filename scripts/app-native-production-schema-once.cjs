'use strict';
// One fixed schema-catalog query on the approved, never-deployed target.
// Normal D1/Worker preflight, deploy, DDL and previous probe are unchanged.
const {authorizeSchemaOnce,permit,recordId}=require('./app-native-production-schema-once-auth.cjs');
const {createTransport}=require('./app-native-production-initialization-transport.cjs');
const {createReadOnlyFetch,createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {verifyQuota}=require('./app-native-production-initialization-package.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const fail=c=>{throw Error('PRODUCTION_SCHEMA_ONCE_NO_GO_'+c)};
const hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v),uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const day=t=>new Date(t).toISOString().slice(0,10);
function catalogMatches(rows,plan){
 if(!Array.isArray(rows)||rows.length>=256||rows.some(r=>!r||Object.keys(r).length!==4||!['type','name','tbl_name','sql'].every(k=>Object.hasOwn(r,k))||!['table','index','trigger','view'].includes(r.type)||typeof r.name!=='string'||typeof r.tbl_name!=='string'||r.sql!==null&&typeof r.sql!=='string')||new Set(rows.map(r=>r.type+'\0'+r.name)).size!==rows.length)fail('CATALOG_INCOMPLETE');
 const canonical=xs=>xs.map(({type,name,tbl_name,sql})=>({type,name,tbl_name,sql})).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 const visible=rows.filter(r=>!r.name.startsWith('sqlite_')&&r.name!=='_cf_KV'&&r.sql!==null);
 if(plan?.expected?.tables?.length!==59||plan.expected.objects?.length!==162||JSON.stringify(canonical(visible))!==JSON.stringify(canonical(plan.expected.objects)))fail('SCHEMA_MISMATCH');
 return {tables:59,objects:162};
}
async function runSchemaOnce({env,event,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const cap=await authorizeSchemaOnce({env,event,proveMain,fetcher:githubFetcher,clock});
 if(!hex32(env.ZS_APP_PROD_ACCOUNT_ID)||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||![env.ZS_APP_PROD_ANALYTICS_TOKEN,env.ZS_APP_PROD_ZONE_READ_TOKEN].every(v=>/^\S{20,500}$/.test(v||'')))fail('CONFIG');
 const account=env.ZS_APP_PROD_ACCOUNT_ID,plan=buildPlan(),gate=createReadOnlyFetch(account,fetcher,plan);
 if(plan.expected.tables.length!==59||plan.expected.objects.length!==162)fail('PLAN_CHANGED');
 const transport=createTransport(env,'inspect',{fetcher:gate.read,proveMain,now:clock,report,readOnlyAuthorization:cap});
 const s=await transport.surface();
 if(!hex32(s.workerId)||!uuid(s.databaseId)||s.evidence!=='never-deployed-version-inventory'||s.empty!==true||s.publicEnabled!==false||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true||s.settings!==null||s.secrets!==null)fail('TARGET_SURFACE');
 const target={accountId:account,workerId:s.workerId,databaseId:s.databaseId};
 if(targetCommitment(target)!==permit.targetHash)fail('TARGET_HASH');
 report('TARGET_VERIFIED',{targetHash:permit.targetHash,deploymentAllowed:false});
 const firstDay=day(clock()),quotaArgs={account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,now:clock()};
 let snapshot;
 try{snapshot=await checkQuota(quotaArgs)}catch(e){if(e?.message!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')throw e;}
 if(snapshot){verifyQuota(snapshot,clock());report('ORDINARY_QUOTA_AVAILABLE',{day:snapshot.day,rowsRead:snapshot.rowsRead,rowsWritten:snapshot.rowsWritten,exceptionUsed:false});return {state:'ordinary-quota-available',exceptionUsed:false,deploymentAllowed:false}}
 // Free-plan and scope assertions are pre-existing explicit configuration.
 // A simple unsorted sqlite_master scan has no business table or index reads,
 // and SQLite stops at LIMIT 256. 512 is a conservative expected-read guard,
 // NOT a provider-guaranteed billing cap. Free plan rejects excess requests.
 if(day(clock())!==firstDay||!await cap.consume(target)||day(clock())!==firstDay)fail('STALE');
 report('READ_INTENT',{approvalRecord:recordId,runId:cap.runId,limit:256,maxExpectedRowsRead:512,accountUsage:'unknown',deploymentAllowed:false});
 let r,b;
 try{
  r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+s.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN,'content-type':'application/json'},body:JSON.stringify({batch:[{sql:permit.sql,params:[]}]}),signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false)fail('READ_RESULT_UNKNOWN_NO_RETRY');b=await r.json();
 }catch{fail('READ_RESULT_UNKNOWN_NO_RETRY')}
 const q=b?.result?.[0],m=q?.meta;
 if(b?.success!==true||!Array.isArray(b.result)||b.result.length!==1||q?.success!==true||!Number.isSafeInteger(m?.rows_read)||m.rows_read<0||!Number.isSafeInteger(m.rows_written)||m.rows_written<0)fail('READ_RESULT_UNKNOWN_NO_RETRY');
 report('READ_METRICS',{rowsRead:m.rows_read,rowsWritten:m.rows_written,accountUsage:'unknown'});
 if(m.rows_written!==0||m.rows_read>permit.maxExpectedRowsRead)fail('READ_BUDGET');
 const count=catalogMatches(q.results,plan);
 if(day(clock())!==firstDay||!await proveMain(cap.revision))fail('STALE');
 const result={state:'schema-metadata-verified-only',revision:cap.revision,targetHash:permit.targetHash,...count,rowsRead:m.rows_read,rowsWritten:m.rows_written,accountQuotaVerified:false,businessRowsVerified:false,exceptionUsed:true,deploymentAllowed:false};
 report('SCHEMA_METADATA_VERIFIED_ONLY',result);
 // One follow-up Analytics read, never another SQL. Delayed data is not zero.
 const afterGate=createReadOnlyFetch(account,fetcher,plan);
 try{
  const q=await checkQuota({account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:afterGate.read,now:clock()});
  verifyQuota(q,clock());report('POST_READ_QUOTA_AVAILABLE',{day:q.day,rowsRead:q.rowsRead,rowsWritten:q.rowsWritten,deploymentAllowed:false});
 }catch(e){const code=e?.message;report('POST_READ_QUOTA_NOT_VERIFIED',{code:/^(ZS_APP_STAGE_QUOTA_PREFLIGHT_|PRODUCTION_INIT_PACKAGE_NO_GO_)[A-Z_]+$/.test(code||'')?code:'UNKNOWN',deploymentAllowed:false});}
 return result;
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail('EVENT');
 let event;try{event=JSON.parse(fs.readFileSync(p,'utf8'))}catch{fail('EVENT')}
 await runSchemaOnce({env,event,proveMain:createMainProof(execFileSync),report:(name,value)=>console.log('PRODUCTION_SCHEMA_ONCE_'+name+(value?' '+JSON.stringify(value):''))});
}
if(require.main===module)main().catch(e=>{const code=e?.message;console.error(/^(PRODUCTION_SCHEMA_ONCE_NO_GO_|PRODUCTION_INIT_(TRANSPORT|INSPECT|PACKAGE)_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(code||'')?code:'PRODUCTION_SCHEMA_ONCE_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={runSchemaOnce,catalogMatches};
