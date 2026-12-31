'use strict';
// Only the same existing validation Worker; no D1 or LINE calls, no secret
// outputs. The existing ordinary stage gate remains responsible for upload.
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',NAME='zenryoku-smash-app-native-business-stage',ORIGIN='https://'+NAME+'.hitori-ojisan-52.workers.dev',BINDING='APP_NATIVE_ENTRY_TRANSFER_COMPUTE',CLASS='EntryTransferCompute',TAG='zs-entry-transfer-compute-v1';
const fail=(kind='INVARIANT')=>{throw Error('ZS_APP_STAGE_NO_GO_ENTRY_TRANSFER_DO_SURFACE_'+kind);};
const id=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const binding=Object.freeze({name:BINDING,type:'durable_object_namespace',class_name:CLASS});
function bindingState(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('BINDINGS_SHAPE');const matched=b.filter(x=>x.name===BINDING);
 if(!matched.length)return null;const [m]=matched;if(matched.length!==1||m.type!==binding.type||m.class_name!==CLASS||m.script_name!=null&&m.script_name!==NAME||m.dispatch_namespace!=null||m.environment!=null&&m.environment!=='production'||m.namespace_id!=null&&!id(m.namespace_id))fail('BINDING_IDENTITY');return m;
}
function namespaceState(surface,list){
 if(!Array.isArray(list)||list.length>=100||new Set(list.map(x=>x?.id)).size!==list.length||list.some(x=>!id(x?.id)))fail('NAMESPACE_INVENTORY');
 const b=bindingState(surface),matches=list.filter(x=>x.script===NAME||x.class===CLASS&&x.script===NAME);
 if(!b){if(matches.length)fail('ORPHAN_NAMESPACE');return null;}
 if(matches.length!==1||matches[0].class!==CLASS||matches[0].script!==NAME||matches[0].use_sqlite!==true||b.namespace_id!=null&&b.namespace_id!==matches[0].id)fail('NAMESPACE_IDENTITY');return matches[0].id;
}
async function listNamespaces(c,fetcher=fetch){
 if(c.origin!==ORIGIN||c.account!==ACCOUNT||typeof c.workerToken!=='string'||!c.workerToken)fail('TARGET');
 if(typeof c.doMetadataToken!=='string'||!/^\S{20,500}$/.test(c.doMetadataToken)||[c.workerToken,c.d1Token,c.lineSecret,c.seed,c.analyticsToken].includes(c.doMetadataToken))fail('NAMESPACE_CREDENTIAL');
 let r,v;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/durable_objects/namespaces?page=1&per_page=100',{method:'GET',headers:{authorization:'Bearer '+c.doMetadataToken,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(15000)});}catch{fail('NAMESPACE_TRANSPORT');}
 if(r.status===401||r.status===403)fail('NAMESPACE_ACCESS');
 if(!r.ok||r.redirected!==false)fail('NAMESPACE_HTTP');
 try{v=await r.json();}catch{fail('NAMESPACE_RESPONSE');}
 if(v?.success!==true||v.errors!=null&&(!Array.isArray(v.errors)||v.errors.length))fail('NAMESPACE_REJECTED');
 const i=v?.result_info;
 if(!Array.isArray(v.result)||i?.page!==1||i.per_page!==100||i.count!==v.result.length||i.total_count!==v.result.length||v.result.length>=100)fail('NAMESPACE_PAGINATION');return v.result;
}
async function prepare(c,surface,fetcher=fetch){const ns=namespaceState(surface,await listNamespaces(c,fetcher));return Object.freeze({mode:ns?'keep':'create',priorNamespace:ns});}
// Entry-enabled code cannot be uploaded without a previously proved binding or a
// create plan. This also fails closed if the ordinary-scope classifier changes.
function requireUploadPlan(entryEnabled,surface,plan){if(entryEnabled&&!bindingState(surface)&&(!plan||plan.mode!=='create'||plan.priorNamespace!==null))fail('PREFLIGHT_REQUIRED');}
function addMetadata(meta,plan){if(!plan||!['create','keep'].includes(plan.mode)||!Array.isArray(meta.keep_bindings)||!meta.keep_bindings.includes('durable_object_namespace'))fail();if(plan.mode==='keep'){if(!id(plan.priorNamespace))fail();return meta;}if(plan.priorNamespace!==null||meta.bindings!==undefined||meta.migrations!==undefined)fail();return {...meta,bindings:[binding],migrations:{new_tag:TAG,new_sqlite_classes:[CLASS]}};}
async function verify(c,surface,plan,fetcher=fetch){const n=namespaceState(surface,await listNamespaces(c,fetcher));if(!n||plan.mode==='keep'&&n!==plan.priorNamespace)fail();const r=await fetcher(c.origin+'/d1-app/v1/health',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false||r.headers.get('x-zs-entry-transfer-do')!=='active'||r.headers.get('x-zs-q29-source-revision')!==process.env.GITHUB_SHA||r.headers.get('x-zs-q29-ledger-mode')!=='certified')fail();const j=await r.json();if(j?.ok!==true||j.service!=='business-stage-schedule'||j.d1!==true||j.businessEnabled!==false)fail();return n;}
module.exports={ACCOUNT,NAME,ORIGIN,BINDING,CLASS,TAG,binding,bindingState,namespaceState,listNamespaces,prepare,requireUploadPlan,addMetadata,verify};
