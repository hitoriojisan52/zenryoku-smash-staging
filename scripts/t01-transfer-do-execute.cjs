'use strict';
// Adapter for the existing audited PDF and dependent segment runners. No API
// client, secrets acquisition or public routes. Only protected caller may
// supply fixed proxy, actual provider observation, quota and D1 callbacks.
const {createHash,randomBytes}=require('node:crypto'),{performance}=require('node:perf_hooks');
const original=require('./t01-transfer-history/t01-transfer-runner.cjs');
const legacy=require('../candidate/scripts/t01-isolated-runner.cjs');
const {telemetryQuery}=require('./t01-transfer-business-tenth/t01-transfer-cold-provider.cjs');
const {pairedTelemetry}=require('./t01-transfer-do-telemetry.cjs');
const {FIXTURE,FIXTURE_REVISION,CANDIDATE,WORKER,ACCOUNT}=require('./t01-transfer-do-plan.cjs');
const ORIGIN='https://t01-capacity-isolated.invalid',READINESS='/d1-app/v1/t01-compute/readiness';
const order=Object.freeze(['pdf-save-read','split-seed-and-save','six-save','read-public-six-boundary','xlsx-split-read-race']),counts=Object.freeze([82,94,95,83,72]);
const fail=x=>{throw Error('T01_DO_EXEC_'+x+'_NO_RETRY')};
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v),same=(a,b)=>stable(a)===stable(b),hash=x=>createHash('sha256').update(stable(x)).digest('hex');
const waitDefault=ms=>new Promise(r=>setTimeout(r,ms));
const posts=new Set(['auth/liff/challenge','auth/liff/exchange',...['tournament','document-save','document-manifest','document-chunk','upload-begin','upload-chunk','upload-verify','upload-seal','upload-status','list','application','export'].map(x=>'tournament-entry/'+x)]);
async function readBody(r,max=200000){
 const reader=r.body?.getReader();if(!reader)fail('BODY');let size=0;const c=[];try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>max)fail('BODY_SIZE');c.push(Buffer.from(x.value));}}catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(c)));}catch{fail('BODY_JSON');}
}
// The same read-only query is reused. Do not make a second HTTP/DO call if
// observations are late or unknown. A pair must be complete for every trace.
async function collect({expected,pins,known,observed,observe,from,expires,clock,wait,metrics,emit}){
 for(const delay of [0,15000,20000,30000]){
  if(delay)await wait(delay);
  if(clock()+5000>=expires||++metrics.queries>88||metrics.bytes>=32*1024*1024)fail('OBS_WINDOW');
  const r=await observe(telemetryQuery(from,clock()+1),{remainingBytes:32*1024*1024-metrics.bytes});
  if(!Number.isSafeInteger(r?.bytes)||r.bytes<=0||metrics.bytes+r.bytes>32*1024*1024)fail('OBS_BYTES');
  metrics.bytes+=r.bytes;
  const {front,proof}=pairedTelemetry(r.result,pins,expected,known,observed);
  if(front.length===expected.length){
   for(const x of expected)known.set(x.traceId,x);
   for(const e of proof)emit({phase:'TRACE_PAIR',...e});
   return {front,proof};
  }
 }
 fail('OBS_MISSING');
}
async function verifyReadiness({proxy,pins,gate,expires,observe,check,clock=Date.now,wait=waitDefault,emit=()=>{}}){
 if(pins?.worker!==WORKER||pins.origin!==ORIGIN||pins.revision!==CANDIDATE||!hex(gate,64)||typeof check!=='function'||await check()!==true||clock()+15000>=expires)fail('READINESS_SCOPE');
 const traceId=randomBytes(8).toString('hex'),at=clock(),t=performance.now();
 emit({phase:'DO_READINESS_INTENT',correlation:traceId});
 const r=await proxy.env.T01_TARGET.fetch(ORIGIN+READINESS,{method:'GET',headers:{authorization:'Bearer '+gate,origin:ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','x-zs-t01-trace':traceId},redirect:'manual'});
 const objectId=r.headers.get('x-zs-t01-compute-id');
 if(r.redirected!==false||r.status!==200||r.headers.get('x-zs-t01-trace')!==traceId||!hex(objectId,64))fail('READINESS_ACK');
 if(r.body){const reader=r.body.getReader();try{const chunk=await reader.read();if(!chunk.done){void reader.cancel().catch(()=>{});fail('READINESS_BODY');}}finally{reader.releaseLock();}}
 const endToEndMs=performance.now()-t;if(endToEndMs>15000)fail('READINESS_TIME');
 const fixed=Object.freeze({...pins,objectId}),known=new Map(),observed=new Map(),metrics={queries:0,bytes:0};
 const result=await collect({expected:[{traceId,path:READINESS,method:'GET',status:200,endToEndMs}],pins:fixed,known,observed,observe,from:at-1000,expires,clock,wait,metrics,emit});
 emit({phase:'DO_READINESS_PROVEN',objectId,version:pins.version,retryAllowed:false});
 return {pins:fixed,known,observed,metrics,proof:result.proof[0]};
}
async function executeSegment({proxy,ready,gate,expires,observe,proveBoundary,readSnapshot,index,priorSnapshotSha256=null,completed=[],resumeFinalRead=false,clock=Date.now,wait=waitDefault,emit=()=>{}}){
 const pins=ready?.pins;
 if(!Number.isSafeInteger(index)||index<0||index>=order.length||!same(completed,order.slice(0,index))||(index===0?priorSnapshotSha256!==null:!hex(priorSnapshotSha256,64))||!pins||pins.worker!==WORKER||pins.origin!==ORIGIN||pins.revision!==CANDIDATE||!hex(pins.objectId,64)||!hex(gate,64)||!(ready.known instanceof Map)||!(ready.observed instanceof Map)||!ready.metrics||typeof proveBoundary!=='function'||typeof readSnapshot!=='function')fail('SEGMENT_SCOPE');
 if(resumeFinalRead&&index!==4)fail('RESUME_SCOPE');
 const count=resumeFinalRead?28:counts[index],scope={fixtureId:FIXTURE,fixtureRevision:FIXTURE_REVISION,year:2027,isolated:true,noOutboundLine:true},runner=index===0?original:require('./t01-transfer-do-segment-runner.cjs'),known=ready.known,observed=ready.observed,metrics=ready.metrics,traces=new Map(),proofs=[];
 let validUntil=0,sent=0,reads=0,lastGroup=0,lastSnapshot=null,closed=false;
 const boundary=async state=>{
  if(closed||clock()+15000>=expires||state.calls!==sent||state.plannedCalls!==count||state.fixtureId!==FIXTURE||!same(state.pins,pins))fail('BOUNDARY_SCOPE');
  const x=await proveBoundary({pins,fixtureId:FIXTURE,fixtureRevision:FIXTURE_REVISION,expires,sent,reads,logs:metrics.queries,rawBytes:metrics.bytes});
  if(x?.verified!==true||x.account!==ACCOUNT||x.worker!==WORKER||x.databaseId!==pins.database||x.version!==pins.version||x.deployment!==pins.deployment||x.revision!==CANDIDATE||x.firstUse!==true||x.preservation!==true||x.noProduction!==true||x.exclusive!==true||x.quota!==true||x.sampled!==false||x.observationBudgetPass!==true||!Number.isFinite(x.validUntil)||x.validUntil<=clock())fail('BOUNDARY_ACK');
  validUntil=x.validUntil;return x;
 };
 const request=async a=>{
  const route=a.path?.startsWith('/d1-app/v1/')?a.path.slice('/d1-app/v1/'.length):'';
  if(closed||sent>=count||clock()>=validUntil||clock()+15000>=expires||!['admin','member'].includes(a.role)||!hex(a.traceId,16)||known.has(a.traceId)||traces.has(a.traceId)||Object.keys(a.headers??{}).some(x=>!['cookie','x-csrf-token'].includes(x))||!(a.method==='POST'&&posts.has(route)||a.method==='GET'&&route==='auth/session'&&a.body===undefined))fail('REQUEST_SCOPE');
  if(route==='auth/liff/challenge'&&!same(a.body,{})||route==='auth/liff/exchange'&&(Object.keys(a.body??{}).sort().join()!=='accessToken,challenge,idToken'||typeof a.body.challenge!=='string'||a.body.idToken!=='fictional.'+a.role+'.signature'||a.body.accessToken!=='fictional-t01-'+a.role+'-access-only'))fail('AUTH_SCOPE');
  const body=a.body===undefined?undefined:JSON.stringify(a.body);if(body!==undefined&&Buffer.byteLength(body)>120000)fail('REQUEST_SIZE');
  const h=new Headers(a.headers);for(const [k,v] of Object.entries({authorization:'Bearer '+gate,origin:ORIGIN,'sec-fetch-site':'same-origin','x-zs-request':'1','x-zs-t01-trace':a.traceId,'content-type':'application/json'}))h.set(k,v);
  sent++;const row={traceId:a.traceId,path:a.path,method:a.method,at:clock(),status:null,endToEndMs:null};traces.set(a.traceId,row);const t=performance.now();
  emit({phase:'APP_DISPATCH_INTENT',segment:order[index],number:sent,path:a.path,method:a.method,correlation:a.traceId});
  try{
   const r=await proxy.env.T01_TARGET.fetch(ORIGIN+a.path,{method:a.method,headers:h,redirect:'manual',...(body!==undefined?{body}:{})});
   if(r.redirected!==false||r.headers.get('x-zs-t01-trace')!==a.traceId||![200,400,409].includes(r.status))fail('APP_ACK');
   const j=await readBody(r),exchange=route==='auth/liff/exchange',data=exchange&&r.status===200?{}:j.data;
   row.endToEndMs=performance.now()-t;row.status=r.status;
   if(row.endToEndMs>15000||r.status===200&&(j.ok!==true||exchange&&!same(j,{ok:true})||!exchange&&(!data||typeof data!=='object'||Array.isArray(data)))||r.status!==200&&(j.ok!==false||j.error!==(r.status===409?'conflict':'invalid_input')))fail('APP_ACK_BODY');
   return {traceId:a.traceId,status:r.status,data,code:j.error,cookies:r.headers.getSetCookie()};
  }catch(e){closed=true;throw e;}
 };
 const measureGroup=async(expected,{pins:pin,group})=>{
  if(closed||!same(pin,pins)||group!==lastGroup+1||!Array.isArray(expected)||!expected.length||expected.length>16||new Set(expected.map(x=>x.traceId)).size!==expected.length||expected.some(x=>{const t=traces.get(x.traceId);return !t||known.has(x.traceId)||t.status!==x.status||t.path!==x.path||t.method!==x.method;}))fail('GROUP_SCOPE');
  lastGroup=group;const enriched=expected.map(x=>({...x,endToEndMs:traces.get(x.traceId).endToEndMs})),from=Math.min(...expected.map(x=>traces.get(x.traceId).at))-1000;
  const r=await collect({expected:enriched,pins,known,observed,observe,from,expires,clock,wait,metrics,emit});proofs.push(...r.proof);return r.front;
 };
 const plan=runner.snapshotPlan(FIXTURE),racePlan=[...plan,legacy.racePartPlan(FIXTURE)];
 const readFixed=async(p,s)=>{
  if(closed||++reads>21||clock()>=validUntil||!same(s,{account:ACCOUNT,databaseId:pins.database,revision:FIXTURE_REVISION,fixtureId:FIXTURE})||!same(p,plan)&&!(index===4&&same(p,racePlan)))fail('READ_SCOPE');
  const r=await readSnapshot(p,s);const {racePart,...r0}=r;lastSnapshot=runner.checkedSnapshot(r0,FIXTURE,FIXTURE_REVISION);return r;
 };
 try{
  const r=await runner.runTransfer({scope,pins,request,measureGroup,readFixed,checkBoundary:boundary,clock,mode:index===0?'pdf-smoke':'segment',...(index?{segmentId:order[index],priorSnapshotSha256,completedSegments:completed,resumeFinalRead}:{})});
  if(r.calls!==count||sent!==count||proofs.length!==count||r.groups!==lastGroup||r.snapshots!==reads||!lastSnapshot||r.maxCpuMs>=8||index===0&&r.pdfSmokePassed!==true||index>0&&r.segmentPassed!==true||index===4&&r.raceSingleCommit!==true)fail('RESULT');
  const witness=hash(lastSnapshot);if(index&&witness!==r.businessWitnessSha256)fail('WITNESS');
  return {segment:order[index],requests:sent,groups:lastGroup,snapshots:reads,businessWitnessSha256:witness,maxWorkerCpuMs:Math.max(...proofs.map(x=>x.workerCpuMs)),maxDoCpuMs:Math.max(...proofs.map(x=>x.doCpuMs)),maxEndToEndMs:Math.max(...proofs.map(x=>x.endToEndMs)),pairedTelemetryPassed:true,requiresVerifiedProvider:true,full21CasePassed:false,retryAllowed:false,telemetryQueries:metrics.queries,telemetryBytes:metrics.bytes};
 }finally{closed=true;}
}
module.exports={order,counts,verifyReadiness,executeSegment};
