'use strict';
// Read-only infrastructure preflight; never deploy or publish, even on success.
// The remaining LINE, receipt target and production approval are separate gates.
const {validateContext,createTransport}=require('./app-native-production-initialization-transport.cjs');
const {collectQuota,verifyCombinedQuota,createSchemaInspector}=require('./app-native-production-initialization-preflight.cjs');
const {schemaSql}=require('./app-native-production-schema.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-initialization-preflight.yml';
const approval='production-initialization-preflight',environment='app-native-business-production';
const fail=c=>{throw Error('PRODUCTION_INIT_INSPECT_NO_GO_'+c)};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
function validateExecution(env,event){
 const context=validateContext(env,'inspect');
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_JOB!=='preflight'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==context.revision||!/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID||'')||env.ZS_APP_PROD_EXECUTION_ENVIRONMENT!==environment||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval)fail('EXECUTION');
 if(event?.repository?.full_name!==repo||!['main','refs/heads/main'].includes(event?.ref)||event?.inputs?.expected_sha!==context.revision||event?.inputs?.approval!==approval)fail('EVENT');
 if(!/^\S{20,500}$/.test(env.ZS_APP_PROD_ANALYTICS_TOKEN||''))fail('ANALYTICS_CONFIG');
 return context;
}
// The caller and workflow are trusted only after exact checkout and current main.
function createMainProof(execFileSync){
 return revision=>{
  if(!/^[a-f0-9]{40}$/.test(revision||''))return false;
  const git=args=>execFileSync('git',args,{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim();
  try{
   const origin=git(['remote','get-url','origin']);
   if(!['https://github.com/'+repo,'https://github.com/'+repo+'.git'].includes(origin))return false;
   return git(['rev-parse','HEAD'])===revision&&git(['ls-remote','origin','refs/heads/main'])===revision+'\trefs/heads/main';
  }catch{return false}
 };
}
// Defense in depth: read-only Cloudflare operations only. Even a downstream
// regression cannot send PUT/PATCH/DELETE, a probe or arbitrary SQL here.
function createReadOnlyFetch(account,fetcher=fetch){
 if(!hex32(account)||typeof fetcher!=='function')fail('FETCH_CONFIG');
 const root='https://api.cloudflare.com/client/v4/',accountRoot=root+'accounts/'+account+'/';
 let databaseId=null;
 const bindDatabase=id=>{if(!uuid(id)||databaseId!==null)fail('DB_SCOPE');databaseId=id};
 const read=async(url,o={})=>{
  if(typeof url!=='string'||o.redirect!=='manual')fail('FETCH_SCOPE');
  const method=o.method,zone=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
  if(method==='GET'&&(url.startsWith(accountRoot)||url===zone)&&o.body===undefined)return fetcher(url,o);
  if(method!=='POST'||typeof o.body!=='string')fail('MUTATION_FORBIDDEN');
  let b;try{b=JSON.parse(o.body)}catch{fail('READ_BODY')}
  if(url===root+'graphql'){
   const q=b?.query;
   if(typeof q!=='string'||!/^query (EntryQuota|ProductionWorkerQuota)\(/.test(q)||/\bmutation\b/i.test(q)||b.variables?.accountTag!==account)fail('GRAPHQL_SCOPE');
   return fetcher(url,o);
  }
  if(databaseId!==null&&url===accountRoot+'d1/database/'+databaseId+'/query'){
   if(!Array.isArray(b?.batch)||b.batch.length<1||b.batch.length>59||b.batch.some(x=>!Array.isArray(x?.params)||x.params.length!==0||typeof x.sql!=='string'||!(x.sql===schemaSql||/^SELECT COUNT\(\*\) AS n FROM "[A-Za-z_][A-Za-z0-9_]*"$/.test(x.sql)||/^SELECT \* FROM "[A-Za-z_][A-Za-z0-9_]*" ORDER BY rowid$/.test(x.sql))))fail('SQL_SCOPE');
   return fetcher(url,o);
  }
  fail('FETCH_SCOPE');
 };
 return {read,bindDatabase};
}
async function runInfrastructurePreflight({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{},transportFactory=createTransport,quotaCollector=collectQuota,schemaFactory=createSchemaInspector}={}){
 const context=validateExecution(env,event);
 if(typeof proveMain!=='function'||!await proveMain(context.revision))fail('MAIN_CHANGED');
 const gate=createReadOnlyFetch(context.account,fetcher);
 const transport=transportFactory(env,'inspect',{fetcher:gate.read,proveMain,now:clock,report});
 const surface=await transport.surface();
 if(!hex32(surface?.workerId)||!uuid(surface.databaseId)||surface.empty!==true||surface.publicEnabled!==false||surface.previewEnabled!==false||surface.routesEmpty!==true||surface.cronEmpty!==true)fail('TARGET');
 gate.bindDatabase(surface.databaseId);
 report('TARGET_VERIFIED');
 const quota=await quotaCollector({account:context.account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,clock});
 verifyCombinedQuota(quota,clock());
 report('QUOTA_VERIFIED',{day:quota.d1.day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
 const inspect=schemaFactory({env,fetcher:gate.read,proveMain,clock,report});
 if((await inspect({quota:quota.d1,databaseId:surface.databaseId}))?.state!=='verified')fail('SCHEMA_UNVERIFIED');
 verifyCombinedQuota(quota,clock());
 if(!await proveMain(context.revision))fail('MAIN_CHANGED');
 // This is not a release receipt and never authorizes mutation.
 const result={state:'infrastructure-verified-only',revision:context.revision,deploymentAllowed:false};
 report('INFRASTRUCTURE_VERIFIED_ONLY',result);
 return result;
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process');
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail('EVENT');
 let event;try{event=JSON.parse(fs.readFileSync(p,'utf8'))}catch{fail('EVENT')}
 await runInfrastructurePreflight({env,event,proveMain:createMainProof(execFileSync),report:(name,value)=>console.log('PRODUCTION_INIT_INSPECT_'+name+(value?' '+JSON.stringify(value):''))});
}
if(require.main===module)main().catch(e=>{const code=e?.message;console.error(/^(PRODUCTION_INIT_(INSPECT|TRANSPORT|PREFLIGHT|PACKAGE)_NO_GO_|PRODUCTION_SCHEMA_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(code||'')?code:'PRODUCTION_INIT_INSPECT_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={validateExecution,createMainProof,createReadOnlyFetch,runInfrastructurePreflight,approval,environment,workflow};
