'use strict';
// #517 GEN9 partial success. One management GET; never invoke the Worker,
// query D1, access DO, open a route, retry, or grant any execution permission.
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const ID='5d5a776ed15e45bdbff8d7c4ad6d5ca7';
const NAME='zenryoku-smash-shared-role-isolated';
const KEYS=['dispatch_namespace_outbounds','domains','durable_objects','queues','workers'];
const URL='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/workers/'+ID;
const stop=x=>{throw Error('ISOLATED_REFERENCE_AUDIT_'+x)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const namespaceId=x=>typeof x==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(x);
function summarize(w){
 if(!obj(w)||w.id!==ID||w.name!==NAME)stop('IDENTITY');
 const r=w.references, valid=obj(r);
 const counts=Object.fromEntries(KEYS.map(k=>[k,valid&&Array.isArray(r[k])?Math.min(r[k].length,1001):null]));
 const unknownKeyCount=valid?Math.min(Object.keys(r).filter(k=>!KEYS.includes(k)).length,1001):null;
 const doRows=valid&&Array.isArray(r.durable_objects)&&r.durable_objects.length<=1000?r.durable_objects:null;
 const self=doRows===null?null:doRows.filter(x=>obj(x)&&x.worker_id===ID&&x.worker_name===NAME&&namespaceId(x.namespace_id));
 const closed=w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false;
 const otherTargetChecks=Number.isFinite(Date.parse(w.deployed_on))&&w.logpush===false&&w.observability?.enabled===false&&w.observability?.logs?.enabled===false&&w.observability?.traces?.enabled===false&&Array.isArray(w.tail_consumers)&&w.tail_consumers.length===0&&JSON.stringify(w.tags)===JSON.stringify(['zs-shared-role-isolated-20261206']);
 const complete=valid&&unknownKeyCount===0&&KEYS.every(k=>counts[k]!==null&&counts[k]<=1000);
 const oldReferencesPass=complete&&KEYS.every(k=>counts[k]===0);
 // A matching worker ID/name is a candidate self reference, not namespace
 // ownership or authorization proof. No raw metadata, IDs or names are logged.
 return {readOnly:true,managementGetCount:1,routeClosed:closed,otherTargetChecks,referenceObject:valid,unknownKeyCount,counts,oldReferencesPass,
  doSelfCandidateCount:self===null?null:self.length,
  doNonSelfOrMalformedCount:self===null?null:doRows.length-self.length,
  doDistinctSelfNamespaceCount:self===null?null:new Set(self.map(x=>x.namespace_id)).size,
  onlySelfReferenceCandidate:complete&&counts.durable_objects===1&&self?.length===1&&KEYS.filter(k=>k!=='durable_objects').every(k=>counts[k]===0),
  deploymentAllowed:false,runtimeAllowed:false};
}
async function audit({account,token,fetcher=fetch}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token))stop('CONFIG');
 let r;
 try{r=await fetcher(URL,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});}catch{stop('UNAVAILABLE')}
 if(r?.status===429||r?.headers?.get('retry-after')!=null)stop('RATE_LIMIT');
 if(r?.status===401||r?.status===403)stop('ACCESS_DENIED');
 if(r?.ok!==true||r.redirected!==false)stop('HTTP');
 let b;try{b=await r.json()}catch{stop('JSON')}
 if(b?.success!==true||!(b.errors===undefined||b.errors===null||Array.isArray(b.errors)&&b.errors.length===0))stop('ENVELOPE');
 return summarize(b.result);
}
async function test(){
 const assert=require('node:assert/strict');
 const w={id:ID,name:NAME,deployed_on:'2026-12-07T10:37:30Z',subdomain:{enabled:false,previews_enabled:false},logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:Object.fromEntries(KEYS.map(k=>[k,[]]))};
 const row={worker_id:ID,worker_name:NAME,namespace_id:'a'.repeat(32),namespace_name:'never-log-this'};
 const copy=()=>structuredClone(w);
 let calls=0;
 const go=x=>audit({account:ACCOUNT,token:'t'.repeat(32),fetcher:async(u,o)=>{calls++;assert.equal(u,URL);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');return Response.json({success:true,errors:null,result:x})}});
 let x=await go(w);assert.equal(x.oldReferencesPass,true);assert.equal(x.routeClosed,true);assert.equal(x.runtimeAllowed,false);assert.equal(calls,1);
 let v=copy();v.references.durable_objects=[row];x=await go(v);assert.equal(x.onlySelfReferenceCandidate,true);assert.equal(x.oldReferencesPass,false);assert.equal(x.doSelfCandidateCount,1);assert.equal(JSON.stringify(x).includes(row.namespace_name),false);assert.equal(JSON.stringify(x).includes(row.namespace_id),false);
 for(const change of [q=>q.references.durable_objects=[{...row,worker_id:'foreign'}],q=>q.references.durable_objects=[{...row,worker_name:'foreign'}],q=>q.references.durable_objects=[{...row,namespace_id:null}],q=>q.references.durable_objects=[row,row],q=>{q.references.durable_objects=[row];q.references.domains=[{}]},q=>{q.references.durable_objects=[row];q.references.other=[]},q=>delete q.references.queues,q=>q.references=null]){
  v=copy();change(v);x=await go(v);assert.equal(x.onlySelfReferenceCandidate,false);assert.equal(x.runtimeAllowed,false);
 }
 v=copy();v.subdomain.enabled=true;assert.equal((await go(v)).routeClosed,false);
 v=copy();v.id='foreign';await assert.rejects(()=>go(v),/IDENTITY/);
 for(const [status,expected] of [[401,'ACCESS_DENIED'],[403,'ACCESS_DENIED'],[429,'RATE_LIMIT'],[500,'HTTP']]){
  let n=0;await assert.rejects(()=>audit({account:ACCOUNT,token:'t'.repeat(32),fetcher:async()=>{n++;return new Response(null,{status})}}),new RegExp(expected));assert.equal(n,1);
 }
 await assert.rejects(()=>audit({account:'foreign',token:'t'.repeat(32),fetcher:async()=>assert.fail('unexpected request')}),/CONFIG/);
 console.log('GEN9 reference audit offline PASS (one GET, no secret/raw output, malformed and foreign references remain unapproved)');
}
if(require.main===module)(async()=>{
 if(process.argv[2]==='--offline-test')return test();
 if(process.argv.length!==2)stop('ARGS');
 const e=process.env;
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='audit'||e.GITHUB_WORKFLOW_REF!=='hitoriojisan52/zenryoku-smash-staging/.github/workflows/shared-role-isolated-runtime-audit.yml@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||!/^[a-f0-9]{40}$/.test(e.GITHUB_SHA||''))stop('EXECUTION');
 const x=await audit({account:e.ZS_ISOLATED_ACCOUNT_ID,token:e.ZS_ISOLATED_PROVISION_TOKEN});
 console.log('ISOLATED_REFERENCE_AUDIT_RESULT '+JSON.stringify(x));
 if(!x.routeClosed||!x.otherTargetChecks)stop('TARGET_STATE');
})().catch(e=>{const s=String(e?.message||'');console.error(/^ISOLATED_REFERENCE_AUDIT_[A-Z_]+$/.test(s)?s:'ISOLATED_REFERENCE_AUDIT_UNKNOWN');process.exitCode=1});
module.exports={audit,summarize};
