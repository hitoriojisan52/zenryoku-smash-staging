'use strict';
// Pure, offline metadata proposal. Caller must pass authenticated results of
// the existing whole production readback and separately execute its gates.
const {createHash}=require('node:crypto');
const hash=v=>createHash('sha256').update(v).digest('hex'),fail=s=>{throw Error('T01_PRODUCTION_DO_'+s)};
const BINDING='APP_NATIVE_ENTRY_TRANSFER_COMPUTE', CLASS='EntryTransferCompute', WORKER='zenryoku-smash-app-prd', TAG='zs-entry-transfer-compute-v1';
const id=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x),revision=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const isSecret=b=>b.type==='secret_text';
function parseNamespaceInventory(body){
 const a=body?.result,i=body?.result_info;
 if(body?.success!==true||body.errors!=null&&(!Array.isArray(body.errors)||body.errors.length)||!Array.isArray(a)||i?.page!==1||i.per_page!==100||i.count!==a.length||i.total_count!==a.length||a.length>=100||a.some(v=>!id(v?.id))||new Set(a.map(v=>v.id)).size!==a.length)fail('NAMESPACE_PAGINATION');
 return a;
}
function namespaceState(inventory,bindings,mode){
 if(!Array.isArray(inventory)||inventory.length>=100||inventory.some(v=>!id(v?.id))||new Set(inventory.map(v=>v.id)).size!==inventory.length||!Array.isArray(bindings)||new Set(bindings.map(v=>v.name)).size!==bindings.length)fail('SHAPE');
 const existing=inventory.filter(v=>v.script===WORKER), matches=bindings.filter(v=>v.type==='durable_object_namespace'||v.name===BINDING);
 if(mode==='before'){if(existing.length||matches.length)fail('ORPHAN');return null;}
 if(existing.length!==1||existing[0].class!==CLASS||existing[0].use_sqlite!==true)fail('NAMESPACE');
 if(mode==='registered'){if(matches.length)fail('EARLY_BINDING');return existing[0].id;}
 if(mode!=='active'||matches.length!==1||matches[0].name!==BINDING||matches[0].type!=='durable_object_namespace'||matches[0].class_name!==CLASS||Object.hasOwn(matches[0],'namespace_id')&&matches[0].namespace_id!==existing[0].id||matches[0].script_name!=null&&matches[0].script_name!==WORKER||matches[0].environment!=null&&matches[0].environment!=='production'||matches[0].dispatch_namespace!=null)fail('BINDING');
 return existing[0].id;
}
function proposal({mode,inventory,bindings,main,priorCode,priorDigest,candidateCode,sourceRevision,targetRevision,metadata}={}){
 if(typeof priorCode!=='string'||hash(priorCode)!==priorDigest||!priorCode.includes('Q29_PRODUCTION_LEDGER_BRIDGE_V1')||!priorCode.includes('x-zs-q29-ledger-mode')||!revision(sourceRevision)||!revision(targetRevision)||typeof main!=='string'||!main.endsWith('.mjs')||metadata?.main_module!==main||metadata.keep_assets!==true||metadata.migrations!==undefined||metadata.exports!==undefined||metadata.bindings!==undefined)fail('SOURCE_SCOPE');
 const ns=namespaceState(inventory,bindings,mode==='register'?'before':mode==='retain'?'active':'registered');
 const current=bindings.find(b=>b.name==='ZS_APP_PRODUCTION_REVISION');
 if(current?.type!=='plain_text'||current.text!==sourceRevision||bindings.some(b=>isSecret(b)&&('text' in b||'value' in b)))fail('SOURCE_BINDINGS');
 let code,next,migrations;
 if(mode==='register'){
  if(sourceRevision!==targetRevision||candidateCode!==undefined||(priorCode.includes(CLASS)||priorCode.includes('T01RegistrationBase')))fail('REGISTER_SCOPE');
  code=priorCode+"\nimport {DurableObject as T01RegistrationBase} from 'cloudflare:workers';\nexport class EntryTransferCompute extends T01RegistrationBase {fetch(){return new Response(null,{status:503});}}\n";
  next=bindings;migrations={new_tag:TAG,new_sqlite_classes:[CLASS]};
 }else if(mode==='activate'||mode==='retain'){
  if(sourceRevision===targetRevision||typeof candidateCode!=='string'||!candidateCode.includes(CLASS)||!candidateCode.includes('entry-transfer-apac-ne-v1')||!candidateCode.includes('apac-ne')||!candidateCode.includes('Q29_PRODUCTION_LEDGER_BRIDGE_V1'))fail('ACTIVATE_SCOPE');
  code=candidateCode;next=[...bindings.filter(b=>b.name!==BINDING).map(b=>b.name==='ZS_APP_PRODUCTION_REVISION'?{...b,text:targetRevision}:b),{name:BINDING,type:'durable_object_namespace',class_name:CLASS}];
 }else fail('MODE');
 const outgoing=next.map(b=>isSecret(b)?{name:b.name,type:'inherit',old_name:b.name}:b);
 return Object.freeze({mode,code,digest:hash(code),namespace:ns,metadata:{...metadata,bindings:outgoing,...(migrations?{migrations}:{})},retryAllowed:false,remoteAuthorized:false,deploymentAllowed:false});
}
module.exports={proposal,namespaceState,parseNamespaceInventory,BINDING,CLASS,WORKER,TAG};
