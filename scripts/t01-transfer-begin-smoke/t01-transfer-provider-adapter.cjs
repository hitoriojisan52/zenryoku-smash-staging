'use strict';
// PDF-smoke adapter. Only the dedicated protected provider job may inject
// transport, scope verification and credentials. No CLI or default network.
const {WORKER,ORIGIN,GROUP,snapshotPlan,runTransfer}=require('./t01-transfer-runner.cjs');
const {freshPdfBase}=require('./fresh-pdf-plan.cjs');
const {fixture}=require('../../candidate/scripts/t01-stage-load-evidence.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const LIMITS=Object.freeze({calls:82,worker:100,logBytes:16*1024*1024,telemetryQueries:88,readRows:100000,writeRows:5000});
const fail=x=>{throw Error('T01_SMOKE_'+x+'_NO_RETRY')};
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const same=(x,y)=>stable(x)===stable(y);
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const waitDefault=ms=>new Promise(r=>setTimeout(r,ms));
function telemetryQuery(from,to){
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||to-from>900000)fail('WINDOW');
 return {queryId:'t01-transfer-smoke-invocations',dry:true,view:'events',limit:40,timeframe:{from,to},parameters:{datasets:['cloudflare-workers'],filterCombination:'and',filters:[{key:'$metadata.service',operation:'eq',type:'string',value:WORKER},{key:'$metadata.type',operation:'eq',type:'string',value:'cf-worker-event'}],limit:40}};
}
function extract(result,pins,expected,known,onRefusal=()=>{}){
 if(result?.run?.accountId!==ACCOUNT||result.run.dry!==true||result.run.status!=='COMPLETED'||result.statistics?.abr_level!==undefined&&result.statistics.abr_level!==1||!Array.isArray(result.events?.events)||result.events.count!==result.events.events.length||result.events.events.length>34)fail('TELEMETRY_RESULT');
 const wanted=new Map(expected.map(x=>[x.traceId,x])),seen=new Set(),out=[];
 for(const r of result.events.events){
  const w=r.$workers,req=w?.event?.request,trace=req?.headers?.['x-zs-t01-trace'],res=w?.event?.response;
  if(r.dataset!=='cloudflare-workers'||r.$metadata?.service!==WORKER||r.$metadata?.type!=='cf-worker-event'||w?.scriptName!==WORKER||w?.scriptVersion?.id!==pins.version||w?.eventType!=='fetch'||w?.truncated===true||w?.preview||!hex(trace,16)||seen.has(trace))fail('TRACE_SCOPE');
  seen.add(trace);const x=wanted.get(trace)||known.get(trace);
  if(!x||req.url!==ORIGIN+x.path||req.method!==x.method||res?.status!==x.status||w.outcome!=='ok'||!Number.isFinite(w.cpuTimeMs)||w.cpuTimeMs<0||!Number.isFinite(w.wallTimeMs)||w.wallTimeMs<0)fail('TRACE_SCOPE');if(w.cpuTimeMs>=8||w.wallTimeMs>15000){onRefusal({phase:'TRACE_LIMIT_REFUSED',correlation:trace,version:pins.version,path:x.path,status:res.status,cpuMs:w.cpuTimeMs,wallMs:w.wallTimeMs});fail('TRACE_LIMIT');}
  if(wanted.has(trace))out.push({scriptName:WORKER,scriptVersion:{id:pins.version},outcome:w.outcome,cpuTimeMs:w.cpuTimeMs,wallTimeMs:w.wallTimeMs,event:{request:{url:req.url,method:req.method,headers:{'x-zs-t01-trace':trace}},response:{status:res.status}}});
 }
 return out;
}
async function boundedBody(r,max=200000){
 const reader=r.body?.getReader();if(!reader)fail('BODY');const chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)fail('BODY_SIZE');chunks.push(Buffer.from(value));}}
 catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}catch{fail('BODY_PARSE');}
}
function expectedSmoke(scope,fixtures){
 const p=freshPdfBase(scope,fixtures);
 const actions=[...p.actions[0].prepare,p.actions[0].final,...p.actions[1].read];
 if(actions.length!==79)fail('PLAN');
 return actions.map(a=>({path:'/d1-app/v1/tournament-entry/'+a.route,body:a.body,role:a.role??'admin'}));
}
async function executeSmoke({scope,pins,gate,expires,proxy,proveBoundary,readSnapshot,observe,clock=Date.now,wait=waitDefault,fixtures=fixture(),emit=()=>{}}){
 if(scope?.isolated!==true||scope.noOutboundLine!==true||scope.year!==2027||!/^t01-fiction-[a-z0-9]{12}$/.test(scope.fixtureId??'')||pins?.worker!==WORKER||pins.origin!==ORIGIN||!hex(pins.revision,40)||![pins.database,pins.version,pins.deployment].every(uuid)||!hex(gate,64)||!Number.isSafeInteger(expires)||expires<=clock()||expires>clock()+900000||typeof proxy?.env?.T01_TARGET?.fetch!=='function'||[proveBoundary,readSnapshot,observe,clock,wait,emit].some(x=>typeof x!=='function'))fail('SCOPE');
 const fixtureRevision=scope.fixtureRevision??pins.revision;if(!hex(fixtureRevision,40))fail('FIXTURE_REVISION');
 let sent=0,reads=0,logs=0,rawBytes=0,observations=0,validUntil=0,lastGroup=0,stopped=false;const traces=new Map(),known=new Map(),plan=expectedSmoke(scope,fixtures),checkpoint=snapshotPlan(scope.fixtureId);
 const boundary=async state=>{
  if(stopped||clock()+15000>=expires||sent>LIMITS.calls||logs>LIMITS.telemetryQueries||rawBytes>LIMITS.logBytes||state.mode!=='pdf-smoke'||state.plannedCalls!==LIMITS.calls||state.calls!==sent||state.fixtureId!==scope.fixtureId||!same(state.pins,pins))fail('BOUNDARY_SCOPE');
  const x=await proveBoundary({pins,fixtureId:scope.fixtureId,fixtureRevision,expires,sent,reads,logs,rawBytes});
  if(x?.verified!==true||x.account!==ACCOUNT||x.worker!==WORKER||x.databaseId!==pins.database||x.revision!==pins.revision||x.version!==pins.version||x.deployment!==pins.deployment||x.workersDev!==false||x.previewUrls!==false||x.routes!==0||x.crons!==0||x.outboundBindings!==0||x.exclusive!==true||x.quota!==true||x.sampled!==false||x.firstUse!==true||x.noProduction!==true||x.preservation!==true||x.observationBudgetPass!==true||!Number.isSafeInteger(x.validUntil)||x.validUntil<=clock()||x.validUntil>Math.min(expires,clock()+90000))fail('BOUNDARY_PROOF');
  validUntil=x.validUntil;return x;
 };
 const request=async a=>{
  if(stopped||sent>=LIMITS.calls||clock()>=validUntil||clock()+15000>=expires||a.role!=='admin'||!hex(a.traceId,16)||traces.has(a.traceId))fail('REQUEST_SCOPE');
  const i=sent,p=i<3?null:plan[i-3];
  if(i===0&&(a.path!=='/d1-app/v1/auth/liff/challenge'||a.method!=='POST'||!same(a.body,{}))||i===1&&(a.path!=='/d1-app/v1/auth/liff/exchange'||a.method!=='POST'||Object.keys(a.body??{}).sort().join()!=='accessToken,challenge,idToken'||typeof a.body.challenge!=='string'||a.body.idToken!=='fictional.admin.signature'||a.body.accessToken!=='fictional-t01-admin-access-only')||i===2&&(a.path!=='/d1-app/v1/auth/session'||a.method!=='GET'||a.body!==undefined)||i>=3&&(a.path!==p.path||a.method!=='POST'||a.role!==p.role||!same(a.body,p.body)))fail('FIXED_PLAN');
  if(Object.keys(a.headers??{}).some(k=>!['cookie','x-csrf-token'].includes(k)))fail('HEADERS');
  const h=new Headers(a.headers);h.set('authorization','Bearer '+gate);h.set('origin',ORIGIN);h.set('sec-fetch-site','same-origin');h.set('x-zs-request','1');h.set('x-zs-t01-trace',a.traceId);h.set('content-type','application/json');
  const body=a.body===undefined?undefined:JSON.stringify(a.body);
  if(body!==undefined&&Buffer.byteLength(body)>120000)fail('REQUEST_SIZE');
  sent++;emit({phase:'APP_DISPATCH_INTENT',number:sent,path:a.path,method:a.method,correlation:a.traceId});const row={path:a.path,method:a.method,at:clock(),status:null};traces.set(a.traceId,row);
  try{
   const r=await proxy.env.T01_TARGET.fetch(ORIGIN+a.path,{method:a.method,headers:h,redirect:'manual',...(body!==undefined?{body}:{})});
   if(r.redirected!==false||r.headers.get('x-zs-t01-trace')!==a.traceId||r.status!==200){emit({phase:'APP_RESPONSE_REFUSED',number:sent,path:a.path,status:Number.isInteger(r.status)?r.status:null,traceMatched:r.headers.get('x-zs-t01-trace')===a.traceId,retryAllowed:false});fail('ACK');}
   const j=await boundedBody(r);
   // The verified LIFF exchange returns precisely {ok:true}; its successful
   // session cookie and following role/session route are checked by the runner.
   // No data-less acknowledgement is accepted on any other application route.
   const exchange=i===1&&a.path==='/d1-app/v1/auth/liff/exchange';
   if(j?.ok!==true||exchange&&(Object.keys(j).length!==1||Object.keys(j)[0]!=='ok')||!exchange&&(!j.data||typeof j.data!=='object'||Array.isArray(j.data)))fail('ACK_BODY');
   const verifiedData=exchange?{}:j.data;
   row.status=r.status;emit({phase:'APP_RESPONSE',number:sent,path:a.path,method:a.method,status:r.status,tracePresent:true});return {traceId:a.traceId,status:r.status,data:verifiedData,code:j.error,...(i<3?{cookies:r.headers.getSetCookie()}: {})};
  }catch(e){stopped=true;throw e;}
 };
 const measureGroup=async(expected,{pins:pin,group})=>{
  if(stopped||!same(pin,pins)||!Array.isArray(expected)||!expected.length||expected.length>GROUP||group!==lastGroup+1||new Set(expected.map(x=>x.traceId)).size!==expected.length||expected.some(x=>{const t=traces.get(x.traceId);return !t||known.has(x.traceId)||t.status!==x.status||t.path!==x.path||t.method!==x.method;}))fail('GROUP_SCOPE');
  lastGroup=group;const from=Math.min(...expected.map(x=>traces.get(x.traceId).at))-1000;
  // Poll only missing archival evidence, not failed invocations or app requests.
  for(const delay of [0,15000,20000,30000]){
   if(delay)await wait(delay);
   if(clock()+5000>=expires||++logs>LIMITS.telemetryQueries||rawBytes>=LIMITS.logBytes)fail('TRACE_WINDOW');
   const r=await observe(telemetryQuery(from,clock()+1),{remainingBytes:LIMITS.logBytes-rawBytes});
   if(!Number.isSafeInteger(r?.bytes)||r.bytes<=0||r.bytes>LIMITS.logBytes-rawBytes)fail('OBSERVATION_BYTES');
   rawBytes+=r.bytes;
   const events=extract(r.result,pins,expected,known,emit);
   if(events.length===expected.length){
    for(const x of expected){known.set(x.traceId,{path:x.path,method:x.method,status:x.status});observations++;}
    for(const t of events)emit({phase:'TRACE',correlation:t.event.request.headers['x-zs-t01-trace'],version:pins.version,path:new URL(t.event.request.url).pathname,status:t.event.response.status,cpuMs:t.cpuTimeMs,wallMs:t.wallTimeMs});
    return events;
   }
  }
  fail('TELEMETRY_MISSING');
 };
 const readFixed=async (p,s)=>{
  if(stopped||++reads>3||clock()>=validUntil||!same(p,checkpoint)||!same(s,{account:ACCOUNT,databaseId:pins.database,revision:fixtureRevision,fixtureId:scope.fixtureId}))fail('READ_SCOPE');
  return readSnapshot(p,s);
 };
 try{
  const result=await runTransfer({scope,pins,request,measureGroup,readFixed,checkBoundary:boundary,clock,fixtures,mode:'pdf-smoke'});
  if(result.pdfSmokePassed!==true||result.full21CasePassed!==false||result.calls!==LIMITS.calls||observations!==LIMITS.calls||sent!==LIMITS.calls||result.snapshots!==reads||result.groups!==lastGroup||result.maxCpuMs>=8||!hex(result.businessWitnessSha256,64))fail('RESULT');
  return {pdfSmokePassed:true,full21CasePassed:false,providerEvidence:true,businessWitnessSha256:result.businessWitnessSha256,requests:sent,telemetryQueries:logs,telemetryBytes:rawBytes,snapshots:reads,maxCpuMs:result.maxCpuMs,maxWallMs:Math.max(...result.evidence.map(x=>x.wallTimeMs)),retryAllowed:false};
 }catch(e){const code=/^T01_(?:TRANSFER|SMOKE)_[A-Z_]+_NO_RETRY$/.test(e?.message??'')?e.message:'T01_SMOKE_UNKNOWN_NO_RETRY';emit({phase:'SMOKE_STOP',code,dispatches:sent,snapshots:reads,groups:lastGroup,observed:observations,telemetryQueries:logs,retryAllowed:false});throw e;}finally{stopped=true;}
}
module.exports={LIMITS,telemetryQuery,extract,expectedSmoke,executeSmoke};
