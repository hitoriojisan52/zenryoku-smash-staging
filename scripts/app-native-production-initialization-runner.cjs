'use strict';
// Prepared executor library only. No CLI, workflow, permit issuance, public
// enable, D1 mutation or fallback around missing analytics. A future reviewed
// caller must acquire the private target and independent LINE/receipt evidence.
const {createExecutionGuard,targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {validateProductionTarget,spec,prepareInitialIdentity}=require('./app-native-production-target.cjs');
const {createTransport}=require('./app-native-production-initialization-transport.cjs');
const {createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota,createSchemaInspector,prepareClosedDeployment}=require('./app-native-production-initialization-preflight.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const fail=c=>{throw Error('PRODUCTION_INIT_RUNNER_NO_GO_'+c)};
const ownerId='357278270',owner='hitoriojisan52';
const operation='closed-upload',approval='production-initialization-deploy';

 // The private manifest is assembled only in memory. No CLI, credential
 // discovery, network request, permit issuance or actual evidence is implied.
 // The caller still must acquire independent, authenticated source records.
const {createHash}=require('node:crypto');
const {target:receiptTarget}=require('./app-native-production-receipt.cjs');
const confirmedInfrastructureHash='de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667';
const exactKeys=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function buildPrivateManifest({revision,target,receipt,protectedInventory,line,ownerLineUserId}={},pins={}){
 if(!exactKeys(pins,['targetHash','receiptFolderHash'])||![pins.targetHash,pins.receiptFolderHash].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))||
    !target||targetCommitment(target)!==pins.targetHash)fail('MANIFEST_INFRASTRUCTURE');
 if(!exactKeys(receipt,['deploymentId','folderId'])||typeof receipt.folderId!=='string'||receipt.folderId.length>200||
    createHash('sha256').update(receipt.folderId,'utf8').digest('hex')!==pins.receiptFolderHash)fail('MANIFEST_RECEIPT');
 const privateTarget={
  revision,accountId:target.accountId,databaseId:target.databaseId,origin:spec.origin,
  loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',
  receiptDeploymentId:receipt.deploymentId,receiptFolderId:receipt.folderId,
  legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'},
  protected:structuredClone(protectedInventory)
 };
 validateProductionTarget(privateTarget);
 prepareInitialIdentity(privateTarget,line,{ownerLineUserId});
 return privateTarget;
}
// The real preparation entry point fixes the previously verified production
// target commitment and existing receipt-folder pin, never caller-supplied pins.
// Successful construction does not authenticate LINE or verify a GAS deployment.
function prepareConfirmedPrivateManifest(input){
 return buildPrivateManifest(input,{targetHash:confirmedInfrastructureHash,receiptFolderHash:receiptTarget.folderHash});
}

// Exact previously confirmed production identifiers. Never accept a different
// login, LIFF or legacy Messaging API channel as an initialization target.
function verifyPrivateInputs({env,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed}){
 const t=validateProductionTarget(privateTarget);
 const commitment=targetCommitment(expectedTarget);
 if(t.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||t.revision!==env.GITHUB_SHA||expectedTarget.accountId!==t.accountId||expectedTarget.databaseId!==t.databaseId||!t.legacyLine||t.loginChannelId!=='2012934945'||t.messagingChannelId!=='2012596717'||t.fullLiffId!=='2012934945-MPGHJQwN')fail('PRIVATE_TARGET');
 if(!/^U[0-9a-f]{32}$/i.test(ownerLineUserId||'')||!/^\S{16,128}$/.test(lineSecret||'')||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')||seed===lineSecret||!/^\S{20,500}$/.test(env.ZS_APP_PROD_ANALYTICS_TOKEN||''))fail('PRIVATE_CONFIG');
 return commitment;
}
function createClosedUploadExecutor({env,event,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed,read,proveMain,verifyLine,verifyReceipt,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{}}={}){
 if([read,proveMain,verifyLine,verifyReceipt,fetcher,githubFetcher,clock,report].some(v=>typeof v!=='function'))fail('DEPENDENCIES');
 if(env?.GITHUB_ACTOR_ID!==ownerId||env.GITHUB_ACTOR!==owner||event?.sender?.id!==Number(ownerId)||event.sender.login!==owner||event?.inputs?.operation!==operation||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval)fail('APPROVAL');
 const targetHash=verifyPrivateInputs({env,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed});
 // Private parameters are captured; no changes by the caller after creation.
 const target=Object.freeze({...expectedTarget}),input=JSON.parse(JSON.stringify(privateTarget));
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  const guard=await createExecutionGuard({env,event,proveMain,fetcher:githubFetcher,clock});
  const witness={operation,target};
  await guard.verify(witness);
  const plan=buildPlan(),gate=createReadOnlyFetch(input.accountId,fetcher,plan);
  gate.bindDatabase(target.databaseId);
  let authorized=false,putAttempted=false;
  const endpoint='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/workers/scripts/'+spec.worker;
  // Only transport GETs and one exact PUT after the actual permit is consumed.
  // The schema and analytics adapters have their own strict SELECT allowlist.
  const scopedFetch=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'){
    if(url===endpoint+'/content/v2'&&putAttempted)return fetcher(url,o);
    return gate.read(url,o);
   }
   if(o.method!=='PUT'||url!==endpoint||!authorized||putAttempted||!(o.body instanceof FormData))fail('HTTP_SCOPE');
   putAttempted=true;
   return fetcher(url,o);
  };
  const transport=createTransport(env,'deploy',{fetcher:scopedFetch,proveMain,now:clock,report,authorizeMutation:async a=>{
   if(a.operation!==operation||targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');
   await guard.consume(witness);authorized=true;return true;
  }});
  const checkedSurface=async()=>{
   const s=await transport.surface();
   if(targetCommitment({accountId:target.accountId,workerId:s.workerId,databaseId:s.databaseId})!==targetHash)fail('TARGET_CHANGED');
   return s;
  };
  const inspector=createSchemaInspector({env,fetcher:gate.read,proveMain,clock,report,plan});
  const result=await prepareClosedDeployment({env,privateTarget:input,ownerLineUserId,lineSecret,seed,read,proveMain,clock,report,
   transport:{surface:checkedSurface,uploadClosed:transport.uploadClosed},
   verifyExecution:async()=>guard.verify(witness),
   verifyLine:async({target:t})=>{
    const line=await verifyLine({target:t});
    prepareInitialIdentity(input,line,{ownerLineUserId});
    return line;
   },
   verifyReceipt:async({target:t})=>(await verifyReceipt({target:t}))===true,
   readQuota:()=>collectQuota({account:target.accountId,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,clock}),
   inspectSchema:inspector
  });
  if(!putAttempted||!authorized||result?.state!=='closed-upload-verified')fail('UPLOAD_UNCONFIRMED');
  return {...result,targetHash,deploymentAllowed:false,publicationAllowed:false};
 };
}
module.exports={verifyPrivateInputs,createClosedUploadExecutor,buildPrivateManifest,prepareConfirmedPrivateManifest};
