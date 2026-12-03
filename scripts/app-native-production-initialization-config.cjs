'use strict';
// Presence/format only: never report Secret values, LINE user IDs, token
// fingerprints or upstream content. This does not prove actual credentials.
const valid=v=>typeof v==='string'&&v.length>0;
const status=(value,test)=>!valid(value)?'missing':test(value)?'present':'invalid';
const token=v=>/^\S{20,500}$/.test(v);
const jsonObject=v=>{if(v.length>100000)return false;try{const x=JSON.parse(v);return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length>0}catch{return false}};
const yes=v=>v==='true';
const names=Object.freeze({
 ZS_APP_PROD_ACCOUNT_ID:v=>/^[a-f0-9]{32}$/.test(v)&&v!=='5817f07a73dbb56011012074ce1b11c5',
 ZS_APP_PROD_BOOTSTRAP_TOKEN:token,
 ZS_APP_PROD_ANALYTICS_TOKEN:token,
 ZS_APP_PROD_KEY_SEED:v=>/^[A-Za-z0-9_-]{43,128}$/.test(v),
 ZS_APP_PROD_GAS_CLASPRC_JSON:jsonObject,
 // Names proposed for the later closed upload; absent here never blocks
 // the infrastructure inspection or triggers a request to disclose values.
 ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET:v=>/^\S{16,128}$/.test(v),
 ZS_APP_PROD_OWNER_LINE_USER_ID:v=>/^U[0-9a-f]{32}$/i.test(v),
 ZS_APP_PROD_TARGET_MANIFEST:jsonObject,
 ZS_APP_PROD_FREE_CONFIRMED:yes,
 ZS_APP_PROD_SCOPE_CONFIRMED:yes,
 ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:yes,
 ZS_APP_PROD_ZONE_READ_TOKEN:token
});
function configurationStatus(env={}){
 return Object.fromEntries(Object.entries(names).map(([name,test])=>[name,status(env[name],test)]));
}
// This operation never reads production resources or prints values. Only
// three remaining private input names are injected into this isolated job.
const remaining=Object.freeze(['ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET','ZS_APP_PROD_OWNER_LINE_USER_ID','ZS_APP_PROD_TARGET_MANIFEST']);
async function runConfigOnly({env,event,proveMain,githubFetcher=fetch,clock=Date.now}={}){
 const {authorizeAutomatic,operations}=require('./app-native-production-initialization-auto.cjs');
 const req=await authorizeAutomatic({env,event,operation:operations.config,proveMain,fetcher:githubFetcher,clock});
 const status=Object.fromEntries(remaining.map(k=>[k,names[k]? (typeof env[k]!=='string'||!env[k].length?'missing':names[k](env[k])?'present':'invalid'):'invalid']));
 return {revision:req.revision,requestId:req.requestId,runId:req.runId,status,externalEnvironmentOperations:0,deploymentAllowed:false};
}
async function configMain(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),{createMainProof}=require('./app-native-production-initialization-inspect.cjs');
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)throw Error('PRODUCTION_INIT_CONFIG_NO_GO_SCOPE');
 const event=JSON.parse(fs.readFileSync(p,'utf8'));
 const result=await runConfigOnly({env,event,proveMain:createMainProof(execFileSync)});
 console.log('PRODUCTION_INIT_CONFIG_ONLY '+JSON.stringify(result));
}
if(require.main===module&&process.env.GITHUB_EVENT_NAME==='issue_comment')configMain().catch(e=>{console.error(/^(PRODUCTION_INIT_AUTO_NO_GO_|PRODUCTION_INIT_CONFIG_NO_GO_)[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_INIT_CONFIG_NO_GO_UNKNOWN');process.exitCode=1});
else if(require.main===module){
 // The only CLI output is fixed field names and three fixed status strings.
 if(process.env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.GITHUB_JOB!=='preflight'||process.env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-preflight'||process.env.GITHUB_SHA!==process.env.ZS_APP_PROD_EXPECTED_SHA||!/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA||'')){
  console.error('PRODUCTION_INIT_CONFIG_NO_GO_SCOPE');process.exitCode=1;
 }else console.log('PRODUCTION_INIT_CONFIG_STATUS '+JSON.stringify(configurationStatus(process.env)));
}
module.exports={configurationStatus,runConfigOnly};
