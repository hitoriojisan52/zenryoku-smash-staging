'use strict';
// Offline candidate only. No provider API, public URL, new Worker, or retry.
// Workflows may replay code outside step.do, including after a lost callback
// result. Every actual handler call first consumes its unique D1 fence.
const {fixedScenario,runtimePostimageSql,verifyRuntimePostimage}=require('./shared-role-isolated-scenario-core.cjs');
const NAME='zs-shared-role-isolated-first-use',INSTANCE='zs-shared-role-first-use-v1';
const ORIGIN='https://shared-role-isolated.invalid',MAX_CALLS=40,CALLS=34,WINDOW_MS=120000;
const REVISION='b32284049b6507fe6909f29d224b99ca45aed1c6';
const DDL="CREATE TABLE zs_isolated_workflow_fence (slot INTEGER PRIMARY KEY CHECK(slot=1), instance_id TEXT NOT NULL CHECK(instance_id='zs-shared-role-first-use-v1'), revision TEXT NOT NULL CHECK(revision='b32284049b6507fe6909f29d224b99ca45aed1c6'), deadline_ms INTEGER NOT NULL CHECK(deadline_ms>0), next_step INTEGER NOT NULL CHECK(next_step BETWEEN -34 AND 35), state TEXT NOT NULL CHECK(state IN ('armed','running','completed')))";
const ARM="INSERT INTO zs_isolated_workflow_fence(slot,instance_id,revision,deadline_ms,next_step,state) VALUES(1,?,?,?,0,'armed')";
const READ="SELECT instance_id,revision,deadline_ms,next_step,state FROM zs_isolated_workflow_fence WHERE slot=1";
const stepConfig=Object.freeze({retries:{limit:0,delay:1000,backoff:'constant'},timeout:'15 seconds'});
const routes=new Map(['auth/liff/challenge','auth/liff/exchange','auth/session','auth/logout','shared-role/status','shared-role/setup','shared-role/begin','shared-role/confirm','shared-role/pin-status','shared-role/pin-change'].map(x=>[x,x==='auth/session'?'GET':'POST']));
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===ks.split(',').sort().join(',');
const check=(v,code)=>{if(!v)throw Error('ISOLATED_WORKFLOW_'+code)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const b64=x=>{let s='';for(let i=0;i<x.length;i++)s+=String.fromCharCode(x[i]);return btoa(s)};
const unb64=(s,max)=>{check(typeof s==='string'&&s.length<=Math.ceil(max/3)*4&&/^[A-Za-z0-9+/]*={0,2}$/.test(s),'ENCODING');const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0));check(a.length<=max,'ENCODING');return a};
async function keyFor(gate){
 const raw=Uint8Array.from(gate.match(/../g),x=>parseInt(x,16));
 try{const k=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey']);return await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:encoder.encode(REVISION+':'+INSTANCE),info:encoder.encode('isolated-workflow-fictional-continuation-v1')},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}finally{raw.fill(0)}
}
async function encodeResponse(response,key,aad){
 check(response&&Number.isInteger(response.status)&&response.status>=200&&response.status<500&&(response.status<300||response.status>=400),'STATUS');
 const cookies=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():response.headers.getAll('Set-Cookie');
 const type=response.headers.get('content-type');
 check(Array.isArray(cookies)&&cookies.length<=4&&cookies.every(x=>typeof x==='string'&&encoder.encode(x).length<=2048)&&(!type||encoder.encode(type).length<=128),'HEADERS');
 const declared=response.headers.get('content-length');
 check(declared===null||/^\d+$/.test(declared)&&Number(declared)<=16384,'BODY');
 let parts=[],size=0;
 if(response.body){const reader=response.body.getReader();try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;check(size<=16384,'BODY');parts.push(value)}}catch(e){void reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength}
 // Only encrypted fictional response state is kept in the Workflow step
 // cache. No raw cookies, challenge, authorization, PIN, or body in evidence.
 const plain=encoder.encode(JSON.stringify({status:response.status,cookies,type,body:b64(bytes)}));
 check(plain.length<=32768,'BODY');
 const iv=crypto.getRandomValues(new Uint8Array(12));
 try{const enc=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,plain);return {iv:b64(iv),cipher:b64(new Uint8Array(enc))}}finally{plain.fill(0);bytes.fill(0)}
}
async function decodeResponse(record,key,aad){
 check(exact(record,'iv,cipher'),'CACHE');
 const iv=unb64(record.iv,12);check(iv.length===12,'CACHE');
 const ciphertext=unb64(record.cipher,32784);
 const bytes=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,ciphertext));
 try{
  const x=JSON.parse(decoder.decode(bytes));check(exact(x,'status,cookies,type,body')&&Number.isInteger(x.status)&&x.status>=200&&x.status<500&&(x.status<300||x.status>=400)&&Array.isArray(x.cookies)&&x.cookies.length<=4,'CACHE');
  const h=new Headers();if(x.type)h.set('content-type',x.type);for(const v of x.cookies)h.append('set-cookie',v);
  const body=unb64(x.body,16384);const res=new Response([204,205].includes(x.status)?null:body,{status:x.status,headers:h});
  // Workerd versions exposing getAll instead of getSetCookie still return
  // the same explicit allowlisted synthetic cookies to the shared scenario.
  if(typeof res.headers.getSetCookie!=='function')Object.defineProperty(res.headers,'getSetCookie',{value:()=>x.cookies.slice()});
  return res;
 }finally{bytes.fill(0)}
}
async function runWorkflow({event,step,env,invoke,nonRetryable,clock=Date.now}){
 check(event?.instanceId===INSTANCE&&event.workflowName===NAME&&event.schedule==null&&exact(event.payload,'revision')&&event.payload.revision===REVISION,'EVENT');
 check(env?.ISOLATED_REVISION===REVISION&&hex(env.ISOLATED_GATE_KEY)&&typeof env.ISOLATED_DB?.prepare==='function'&&typeof invoke==='function'&&typeof nonRetryable==='function','ENV');
 const db=env.ISOLATED_DB;
 const perform=(name,fn)=>step.do(name,stepConfig,async()=>{try{return await fn()}catch{throw nonRetryable('ISOLATED_WORKFLOW_RECONCILE')}});
 const one=async(sql,...args)=>{const row=await db.prepare(sql).bind(...args).first();check(row?.slot===1,'FENCE');return true};
 const now=()=>{const t=clock();check(Number.isSafeInteger(t)&&t>0,'CLOCK');return t};
 const deadline=await perform('consume-single-permit',async()=>{
  const t=now();
  const row=await db.prepare("UPDATE zs_isolated_workflow_fence SET state='running',next_step=1 WHERE slot=1 AND instance_id=? AND revision=? AND state='armed' AND next_step=0 AND deadline_ms>? AND deadline_ms<=? RETURNING deadline_ms").bind(INSTANCE,REVISION,t,t+WINDOW_MS).first();
  check(Number.isSafeInteger(row?.deadline_ms)&&row.deadline_ms>t,'PERMIT');return row.deadline_ms;
 });
 check(Number.isSafeInteger(deadline),'PERMIT_CACHE');
 const fresh=()=>{const t=now();check(t<deadline&&deadline-t<=WINDOW_MS,'DEADLINE');return t};
 const key=await keyFor(env.ISOLATED_GATE_KEY);let count=0;
 const report=await fixedScenario(async(route,{body,headers={},wrongGate=false}={})=>{
  const method=routes.get(route);check(method&&++count<=CALLS&&count<=MAX_CALLS&&typeof wrongGate==='boolean','ROUTE');
  const index=count,h=new Headers(headers);
  check([...h.keys()].every(k=>['cookie','x-csrf-token'].includes(k))&&[...h.values()].every(v=>encoder.encode(v).length<=2048),'HEADER_SCOPE');
  check(method!=='GET'||body===undefined,'METHOD');
  const encoded=method==='POST'?JSON.stringify(body??{}):null;check(encoded===null||encoder.encode(encoded).length<=8192,'REQUEST');
  const aad=encoder.encode(JSON.stringify([INSTANCE,REVISION,index,route,method,encoded,[...h.entries()],wrongGate]));
  const record=await perform('fixed-call-'+String(index).padStart(2,'0'),async()=>{
   const t=fresh();
   await one("UPDATE zs_isolated_workflow_fence SET next_step=? WHERE slot=1 AND instance_id=? AND revision=? AND state='running' AND next_step=? AND deadline_ms=? AND deadline_ms>? RETURNING slot",-index,INSTANCE,REVISION,index,deadline,t);
   const gate=env.ISOLATED_GATE_KEY;
   h.set('authorization','Bearer '+(wrongGate?(gate[0]==='0'?'1':'0')+gate.slice(1):gate));
   h.set('origin',ORIGIN);h.set('sec-fetch-site','same-origin');h.set('x-zs-request','1');
   if(method==='POST')h.set('content-type','application/json');
   // Invoke only the pinned isolated handler; no network or public URL.
   const r=await invoke(new Request(ORIGIN+'/d1-app/v1/'+route,{method,headers:h,...(method==='POST'?{body:encoded}:{})}));
   const sealed=await encodeResponse(r,key,aad);
   await one("UPDATE zs_isolated_workflow_fence SET next_step=? WHERE slot=1 AND instance_id=? AND revision=? AND state='running' AND next_step=? AND deadline_ms=? AND deadline_ms>? RETURNING slot",index+1,INSTANCE,REVISION,-index,deadline,fresh());
   return sealed;
  });
  // Cache replay is read-only. Lost step result after D1 advance cannot
  // call the handler again because reservation expects the previous index.
  return decodeResponse(record,key,aad);
 });
 check(count===CALLS&&report.checks.length===11&&report.counters[200]===23&&report.counters[403]===7&&report.counters[404]===1&&report.counters[409]===2&&report.counters[429]===1,'COUNTERS');
 return perform('verify-and-seal',async()=>{
  fresh();verifyRuntimePostimage(await db.prepare(runtimePostimageSql).first());
  await one("UPDATE zs_isolated_workflow_fence SET state='completed' WHERE slot=1 AND instance_id=? AND revision=? AND state='running' AND next_step=35 AND deadline_ms=? AND deadline_ms>? RETURNING slot",INSTANCE,REVISION,deadline,fresh());
  return {calls:count,checks:report.checks.length,counters:report.counters,postimageVerified:true,oneShotConsumed:true,additionalUseAllowed:false};
 });
}
module.exports={runWorkflow,NAME,INSTANCE,REVISION,DDL,ARM,READ,CALLS,WINDOW_MS,stepConfig};
