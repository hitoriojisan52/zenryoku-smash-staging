'use strict';
// #1094: separately authorized single recovery; not the read-only inspect runner.
// No Drive file, Worker, D1, LINE, bootstrap, sharing or key mutation.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {target,prepareProductionReceipt,prepareProductionReceiptProtocolV2Candidate,assertProductionGoogleAccount,commitment,receiptKey}=require('./app-native-production-receipt.cjs');
const {digest}=require('./app-native-production-protected.cjs');
const {connectReceipt}=require('./app-native-production-receipt-connect.cjs');
const approval='20261212-prd-receipt-v2-1094',repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52';
const deploymentHash='ae007da9b6e5fa1f25b384b851f4d330e47707e657866f6361e6b0e4f7da7433';
const fail=c=>{throw Error('PRODUCTION_RECEIPT_RECOVERY_'+c)};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{30,180}$/.test(x);
const version=x=>Number.isSafeInteger(x)&&x>0;
const exactDeployment=(v,e)=>v&&v.deploymentId===e.deploymentId&&v.description===target.marker&&v.versionNumber===e.versionNumber;
function authorize(env){
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!=='1459765623'||env.GITHUB_ACTOR!==owner||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_TRIGGERING_ACTOR!==owner||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_RUN_NUMBER!=='5'||env.GITHUB_JOB!=='recover-v2'||env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/app-native-production-receipt.yml@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||!/^[0-9a-f]{40}$/.test(env.GITHUB_SHA||'')||env.RECEIPT_EXPECTED_SHA!==env.GITHUB_SHA||env.RECEIPT_HELPER_APPROVAL!==approval)fail('AUTHORIZATION');
 return true;
}
function selectDeployment(list,pin=deploymentHash){
 if(!Array.isArray(list)||list.some(d=>!d||!id(d.deploymentId)))fail('INVENTORY');
 const a=list.filter(d=>version(d.versionNumber));
 if(a.length!==1||a[0].description!==target.marker||digest('receiptDeploymentIds',a[0].deploymentId)!==pin)fail('DEPLOYMENT_TARGET');
 return {deploymentId:a[0].deploymentId,description:a[0].description,versionNumber:a[0].versionNumber};
}
async function recover({ops,report=()=>{}}){
 // Any exception terminates; no automatic retry or rollback.
 await ops.main();
 const old=await ops.inventory();
 if(!id(old?.deploymentId)||!version(old.versionNumber)||old.description!==target.marker)fail('PRIOR');
 await ops.readHead('legacy');await ops.readVersion(old.versionNumber,'legacy');
 await ops.probe('inspect',old.deploymentId);
 await ops.main();
 if(!exactDeployment(await ops.inventory(),old))fail('PRIOR_DRIFT');
 report('PRODUCTION_RECEIPT_RECOVERY_PUSH_INTENT');
 try{await ops.push()}catch{fail('PUSH_RESULT_UNKNOWN_NO_RETRY')}
 report('PRODUCTION_RECEIPT_RECOVERY_PUSH_ACK');
 await ops.readHead('candidate');
 if(!exactDeployment(await ops.inventory(),old))fail('PRE_ACTIVATION_DRIFT');
 await ops.readVersion(old.versionNumber,'legacy');
 await ops.main();
 await ops.readHead('candidate');
 report('PRODUCTION_RECEIPT_RECOVERY_DEPLOY_INTENT');
 let next;try{next=await ops.activate(old.deploymentId)}catch{fail('DEPLOY_RESULT_UNKNOWN_NO_RETRY')}
 if(!id(next?.deploymentId)||next.deploymentId!==old.deploymentId||next.description!==target.marker||!version(next.versionNumber)||next.versionNumber<=old.versionNumber)fail('DEPLOY_ACK_UNKNOWN_NO_RETRY');
 report('PRODUCTION_RECEIPT_RECOVERY_DEPLOY_ACK old='+old.versionNumber+' new='+next.versionNumber);
 if(!exactDeployment(await ops.inventory(),next))fail('DEPLOY_READBACK');
 await ops.readVersion(next.versionNumber,'candidate');await ops.readHead('candidate');
 await ops.probe('inspect-v2',next.deploymentId);
 report('PRODUCTION_RECEIPT_RECOVERY_VERIFIED old='+old.versionNumber+' new='+next.versionNumber+' sameDeployment=true');
 return {oldVersion:old.versionNumber,newVersion:next.versionNumber,sameDeployment:true};
}
function makeOps(env,root,work,home){
 const source=fs.readFileSync(path.join(root,'gas-native-receipt-stage/Code.gs'),'utf8'),manifest=fs.readFileSync(path.join(root,'gas-native-receipt-stage/appsscript.json'),'utf8');
 const key=receiptKey(env.ZS_APP_PROD_KEY_SEED),commit=commitment(env.ZS_APP_PROD_KEY_SEED);
 delete env.ZS_APP_PROD_KEY_SEED;
 const render=g=>({code:g.code.replace('__RECEIPT_BOOTSTRAP_COMMITMENT__',commit),manifest:JSON.parse(g.manifest)});
 const artifacts={legacy:render(prepareProductionReceipt(source,manifest)),candidate:render(prepareProductionReceiptProtocolV2Candidate(source,manifest))};
 if(artifacts.legacy.code===artifacts.candidate.code)fail('CANDIDATE');
 const run=(bin,args,opts={})=>{
  const out=spawnSync(bin,args,{cwd:opts.cwd||work,env:opts.env||{PATH:env.PATH,HOME:home,TMPDIR:home,CI:'true'},encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
  if(out.error||out.status!==0)fail(opts.code||'COMMAND_FAILED');
  return out.stdout;
 };
 const clasp=(args,code)=>run('clasp',args,{code});
 const json=(s,code)=>{try{return JSON.parse(s)}catch{fail(code)}};
 const main=()=>{
  const opts={cwd:root,env,code:'MAIN_READ'};
  if(run('git',['rev-parse','HEAD'],opts).trim()!==env.GITHUB_SHA||run('git',['ls-remote','origin','refs/heads/main'],opts).trim()!==env.GITHUB_SHA+'\trefs/heads/main')fail('MAIN_CHANGED');
 };
 const inventory=()=>selectDeployment(json(clasp(['--json','list-deployments'],'LIST_DEPLOYMENTS'),'DEPLOYMENT_JSON'));
 const verifyFiles=kind=>{
  const wanted=artifacts[kind],names=fs.readdirSync(work).filter(n=>!n.startsWith('.')).sort();
  if(!wanted||JSON.stringify(names)!=='["Code.js","appsscript.json"]'||fs.readFileSync(path.join(work,'Code.js'),'utf8').trim()!==wanted.code.trim())fail('SOURCE_DRIFT');
  try{require('node:assert/strict').deepEqual(JSON.parse(fs.readFileSync(path.join(work,'appsscript.json'),'utf8')),wanted.manifest)}catch{fail('MANIFEST_DRIFT')}
 };
 const readHead=kind=>{clasp(['pull'],'HEAD_PULL');verifyFiles(kind)};
 const readVersion=(v,kind)=>{if(!version(v))fail('VERSION');clasp(['pull','--versionNumber',String(v)],'VERSION_PULL');verifyFiles(kind)};
 const push=()=>{
  fs.writeFileSync(path.join(work,'Code.js'),artifacts.candidate.code,{mode:0o600});
  clasp(['push','--force'],'PUSH');
 };
 const activate=deploymentId=>{
  if(!id(deploymentId)||digest('receiptDeploymentIds',deploymentId)!==deploymentHash)fail('DEPLOYMENT_TARGET');
  return json(clasp(['--json','create-deployment','--deploymentId',deploymentId,'--description',target.marker],'DEPLOY'),'DEPLOY_JSON');
 };
 const probe=async(mode,deploymentId)=>{
  if(!id(deploymentId)||digest('receiptDeploymentIds',deploymentId)!==deploymentHash)fail('DEPLOYMENT_TARGET');
  const {createReceiptGasStore}=await import('../d1-staging/app-native/receipt-gas-store.mjs');
  return connectReceipt({store:createReceiptGasStore({url:'https://script.google.com/macros/s/'+deploymentId+'/exec',key}),mode,report:console.log});
 };
 main();
 assertProductionGoogleAccount(json(clasp(['show-authorized-user','--json'],'GOOGLE_ACCOUNT'),'GOOGLE_ACCOUNT_JSON'));
 const scripts=json(clasp(['--json','list-scripts'],'LIST_SCRIPTS'),'SCRIPT_JSON');
 if(!Array.isArray(scripts)||scripts.some(s=>!s||!id(s.id)||typeof s.name!=='string'))fail('SCRIPT_INVENTORY');
 const matches=scripts.filter(s=>s.name===target.title);
 if(matches.length!==1)fail('SCRIPT_TARGET');
 fs.writeFileSync(path.join(work,'.clasp.json'),JSON.stringify({scriptId:matches[0].id,rootDir:'.'}),{mode:0o600,flag:'wx'});
 return {main,inventory,readHead,readVersion,push,activate,probe};
}
async function cli(){
 const env=process.env;authorize(env);
 if(!env.ZS_APP_PROD_GAS_CLASPRC_JSON||!env.RUNNER_TEMP||!env.GITHUB_WORKSPACE)fail('CONFIG');
 let cred;try{cred=JSON.parse(env.ZS_APP_PROD_GAS_CLASPRC_JSON)}catch{fail('CREDENTIAL_FORMAT')}
 if(!cred||typeof cred!=='object'||Array.isArray(cred))fail('CREDENTIAL_FORMAT');
 const tmp=fs.mkdtempSync(path.join(env.RUNNER_TEMP,'receipt1094-')),home=path.join(tmp,'home'),work=path.join(tmp,'work');
 try{
  fs.mkdirSync(home,{mode:0o700});fs.mkdirSync(work,{mode:0o700});
  fs.writeFileSync(path.join(home,'.clasprc.json'),env.ZS_APP_PROD_GAS_CLASPRC_JSON,{mode:0o600,flag:'wx'});
  delete env.ZS_APP_PROD_GAS_CLASPRC_JSON;
  await recover({ops:makeOps(env,env.GITHUB_WORKSPACE,work,home),report:console.log});
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
if(require.main===module)cli().catch(e=>{console.error(/^PRODUCTION_RECEIPT_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_RECEIPT_RECOVERY_STOP_NO_RETRY');process.exitCode=1});
module.exports={authorize,selectDeployment,recover};
