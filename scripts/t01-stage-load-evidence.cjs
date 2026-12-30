'use strict';
// Offline fixture and evidence contract. No cookies, tokens, fetch, DB, or
// published test route. Execute later via private isolated authenticated actions
// only with separate explicit test approval; never use production.
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const ORIGIN='https://t01-capacity-isolated.invalid';
const NAME='zenryoku-smash-t01-capacity-isolated';
const fail=x=>{throw Error('T01_PEAK_'+x)};
const hash=b=>createHash('sha256').update(b).digest('hex');
function bytes(n,salt){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 4 0 R >>','<< /Length 0 >>\nstream\nendstream'];
 let prefix='%PDF-1.4\n% T01 fictional '+salt+'\n',offsets=[0];
 for(const [i,obj] of objects.entries()){offsets.push(Buffer.byteLength(prefix));prefix+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';}
 const tail=pos=>'xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+String(pos).padStart(10,'0')+'\n%%EOF\n';
 const padding=n-Buffer.byteLength(prefix)-Buffer.byteLength(tail(0));if(padding<2)fail('SIZE');
 return Buffer.from(prefix+'%'+' '.repeat(padding-2)+'\n'+tail(Buffer.byteLength(prefix)+padding));
}
function archive(n,split=false){
 // Stored ZIP32 with exact boundary, no active content, external reference,
 // personal data, executable files or nested arbitrary payload.
 const py=`import io,zipfile,sys
n=int(sys.argv[1]);split=sys.argv[2]=='1'
def pkg(entries):
 b=io.BytesIO()
 with zipfile.ZipFile(b,'w',compression=zipfile.ZIP_STORED) as z:
  for k,v in entries:z.writestr(zipfile.ZipInfo(k,(2026,1,1,0,0,0)),v)
 return b.getvalue()
def xlsx(padding):
 ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 rows=''.join(f'<row r="{i}"><c r="A{i}"/><c r="B{i}"/></row>' for i in range(1,5))
 return pkg([('[Content_Types].xml',b'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),('xl/workbook.xml',f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="Fixture" sheetId="1" r:id="rId1"/></sheets></workbook>'.encode()),('xl/_rels/workbook.xml.rels',f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'.encode()),('xl/worksheets/sheet1.xml',f'<worksheet xmlns="{ns}"><sheetData>{rows}</sheetData></worksheet>'.encode()),('xl/media/padding.bin',b'x'*padding)])
def make(p):
 if not split:return xlsx(p)
 return pkg([('entry-1.xlsx',xlsx(p)),('entry-2.xlsx',xlsx(0))])
base=make(0)
sys.stdout.buffer.write(make(n-len(base)))`;
 const r=spawnSync('python3',['-c',py,String(n),split?'1':'0'],{maxBuffer:2200000,timeout:10000});
 if(r.status!==0||r.stdout.length!==n)fail('FIXTURE');return r.stdout;
}
function fixture(){
 const pdfMax=bytes(2097152,'max'),pdfOver=bytes(2097153,'over'),six=Array.from({length:6},(_,i)=>bytes(524288,'six-'+i)),over=six.slice();over[5]=bytes(524289,'over-six');
 const xl=archive(1048576),xlOver=archive(1048577),zip=archive(1048576,true),zipOver=archive(1048577,true);
 return {pdfMax,pdfOver,six,over,xl,xlOver,zip,zipOver,manifest:{pdfMax:hash(pdfMax),six:six.map(hash),xl:hash(xl),zip:hash(zip)}};
}
// Mandatory actual endpoint observations. "rejected" is a known 4xx with
// stable business error, never a timeout or ambiguous result. Concurrency
// is two distinct operation IDs against the same expected version.
const CASES=Object.freeze([
 ['pdf-max-save','tournament',200],['pdf-max-read','document-read',200],['pdf-publish','tournament',200],['pdf-max-member-read','list',200],
 ['pdf-plus-one','tournament',400],['six-max-save','tournament',200],
 ['six-max-read-1','document-read',200],['six-max-read-2','document-read',200],['six-max-read-3','document-read',200],['six-max-read-4','document-read',200],['six-max-read-5','document-read',200],['six-max-read-6','document-read',200],
 ['six-plus-one','tournament',400],['xlsx-max-save','document-save',200],['xlsx-max-read','document-read',200],['xlsx-plus-one','document-save',400],
 ['split-zip-max-save','document-save',200],['split-zip-max-read','document-read',200],['split-zip-plus-one','document-save',400],
 ['concurrent-winner','tournament',200],['concurrent-loser','tournament',409]
]);
const digest=(v)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ray=v=>typeof v==='string'&&/^[a-f0-9]{16}$/.test(v);
// Fixed test-only action plan. No existing tournament, real member, or
// publication is selected by this module. The fixed public PDF case explicitly
// opens the fictional event to members, so it requires *disposable fictional*
// fixtures in a separately authorized isolated validation deployment with
// no outbound LINE capability; on the shared ordinary stage the tournament
// hook may enqueue menu synchronization even for a closed edit.
function peakPlan({fixtureId,year,pins,isolated,noOutboundLine},f=fixture()){
 if(!/^t01-fiction-[a-z0-9]{12}$/.test(fixtureId??'')||!Number.isInteger(year)||year<2027||year>2099||pins?.origin!==ORIGIN||isolated!==true||noOutboundLine!==true)fail('PLAN_SCOPE');
 const tid=fixtureId, op=x=>tid+'-'+x, category={id:'MS',name:'男子シングルス',playerCount:1,genderRule:'male',ranks:[],fields:[]};
 const base={tournamentId:tid,name:'T01 架空負荷試験',eventDate:year+'-12-20',venue:'架空',recruitmentOpen:false,multipleCategoriesAllowed:false,recruitmentDeadline:year+'-11-01T14:59:00.000Z',associationDeadline:year+'-11-02',associationDeadlineAt:year+'-11-02T14:59:00.000Z',categories:[category],scheduleOverrides:[{categoryId:'MS',rankKey:'',eventDate:year+'-12-20',venue:'架空',recruitmentDeadline:null,associationDeadlineAt:null}]};
 const file=(n,b)=>({kind:'guidance',name:n+'.pdf',replaceVersion:null,fileBase64:b.toString('base64')});
 const save=(label,ver,attachments)=>({name:label,route:'tournament',body:{...base,operationId:op(label),expectedVersion:ver,attachments,...(ver===0?{registration:{mode:'simple-v1',reviewed:true,layout:null,skipExcel:true}}:{})}});
 const get=(name,mode,version)=>({name,route:'document-read',body:{mode,tournamentId:tid,version}});
 const doc=(name,expected,fileBase64,mode='original',more={})=>({name,route:'document-save',body:{mode,operationId:op(name),expectedVersion:expected,tournamentId:tid,fileBase64:fileBase64.toString('base64'),...more}});
 const target=(a,suffix)=>({...a,body:{...a.body,tournamentId:tid+suffix}});
 const actions=[save('pdf-max-save',0,[file('max',f.pdfMax)]),get('pdf-max-read','guidance-original',1),{name:'pdf-publish',route:'tournament',body:{...base,operationId:op('pdf-publish'),expectedVersion:1,recruitmentOpen:true}},{name:'pdf-max-member-read',route:'list',role:'member',body:{mode:'public-document',kind:'guidance',version:1,tournamentId:tid}},save('pdf-plus-one',2,[file('over',f.pdfOver)]),target(save('six-max-save',0,f.six.map((b,i)=>file('six'+i,b))),'-six'),...f.six.map((_,i)=>{const a=get('six-max-read-'+(i+1),'guidance-original',i+1);return {...a,body:{...a.body,tournamentId:tid+'-six'}};}),target(save('six-plus-one',0,f.over.map((b,i)=>file('over'+i,b))),'-over'),doc('xlsx-max-save',0,f.xl),get('xlsx-max-read','original',1),doc('xlsx-plus-one',1,f.xlOver)];
 // Capacity is measured on a second, pre-seeded fictional split-layout
 // fixture. A genuine existing export snapshot is mandatory; never invent
 // snapshotHash or submit a real tournament's data. Caller must obtain the
 // fixed fictional proof in the separate isolated environment.
 const split=(proof)=>{if(proof?.tournamentId!==tid+'-split'||proof.fictional!==true||proof.splitCount!==2||proof.originalVersion!==1||proof.registrationVersion!==1||proof.originalHash!==f.manifest.xl||!digest(proof.snapshotHash))fail('SPLIT_PROOF');
  const b={associationYear:year,snapshotHash:proof.snapshotHash,originalVersion:1,originalHash:proof.originalHash,registrationVersion:1,splitCount:2,splitTemplateHash:proof.originalHash};
  return [doc('split-zip-max-save',0,f.zip,'copy',b),get('split-zip-max-read','copy',1),doc('split-zip-plus-one',1,f.zipOver,'copy',b)].map(a=>({...a,body:{...a.body,tournamentId:proof.tournamentId}}));};
 // Two distinct operations at exactly the same version, with valid small
 // additions; do not retry the ambiguous loser or guess which succeeded.
 const concurrent=[save('concurrent-a',0,[file('race-a',bytes(512,'race-a'))]),save('concurrent-b',0,[file('race-b',bytes(512,'race-b'))])].map(a=>({...a,body:{...a.body,tournamentId:tid+'-race'}}));
 return {fixtureId:tid,actions,split,concurrent,manifest:f.manifest,remoteAuthorized:false,retryAllowed:false};
}
// Paired with independently obtained provider invocation evidence. No
// quantile substitution, no missing CPU, no raw logs. Same validator is
// called immediately after each action and again for the final evidence.
const expectedHashes=f=>({'pdf-max-read':f.manifest.pdfMax,'pdf-max-member-read':f.manifest.pdfMax,'xlsx-max-read':f.manifest.xl,'split-zip-max-read':f.manifest.zip,...Object.fromEntries(f.manifest.six.map((h,i)=>['six-max-read-'+(i+1),h]))});
const readRoute=route=>route==='document-read'||route==='list';
const pinsValid=p=>p?.origin===ORIGIN&&p.worker===NAME&&/^[0-9a-f]{40}$/.test(p.revision??'')&&[p.deployment,p.version].every(v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v));
const canonicalRay=v=>v;
function validateCase(x,pins,hashes,seen){
 const expected=CASES.find(c=>c[0]===x?.name);if(!expected)fail('CASE');
 const [name,route,status]=expected,role=name==='pdf-max-member-read'?'member':'admin';
 if(!ray(x.ray)||seen.has(canonicalRay(x.ray))||x.worker!==NAME||x.version!==pins.version||x.method!=='POST'||x.path!=='/d1-app/v1/tournament-entry/'+route||x.status!==status||x.outcome!=='ok'||!Number.isFinite(x.cpuTimeMs)||x.cpuTimeMs<0||x.cpuTimeMs>=8||!Number.isFinite(x.wallTimeMs)||x.wallTimeMs<0||x.wallTimeMs>15000||x.knownResult!==true||x.role!==role)fail('INVOCATION');
 if(status!==200&&(x.noMutation!==true||x.code!==(status===409?'conflict':'invalid_input')))fail('REFUSAL');
 if(Object.hasOwn(hashes,name)&&(!digest(x.contentHash)||x.contentHash!==hashes[name]))fail('READBACK');
 if(status===200&&!readRoute(route)&&x.receiptMatched!==true)fail('RECEIPT');
 seen.add(canonicalRay(x.ray));return true;
}
function verifyPeakEvidence(e,pins,f=fixture()){
 if(!e||!pins||pins.origin!==ORIGIN||pins.worker!==NAME||e.origin!==ORIGIN||e.worker!==NAME||e.revision!==pins.revision||!/^[0-9a-f]{40}$/.test(pins.revision??'')||e.deployment!==pins.deployment||e.version!==pins.version||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pins.deployment??'')||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pins.version??'')||!['cloudflare-real-time-invocation','cloudflare-workers-invocation-log'].includes(e.provider)||e.sampled!==false||e.noLine!==true||e.noProduction!==true||e.noRealPersonalData!==true||e.preservation!==true||e.quotaBefore!==true||e.quotaAfter!==true||e.concurrentDistinctOps!==true||e.concurrentSameVersion!==true||e.raceSingleCommit!==true||!Array.isArray(e.cases)||e.cases.length!==CASES.length)fail('SCOPE');
 const seen=new Set(),hashes=expectedHashes(f);let max=0;
 for(const [name] of CASES){const rows=e.cases.filter(x=>x.name===name);if(rows.length!==1)fail('CASE');validateCase(rows[0],pins,hashes,seen);max=Math.max(max,rows[0].cpuTimeMs);}
 return {cases:seen.size,maxCpuMs:max,realWorkerEvidence:true,retryAllowed:false};
}
// Recovery classification is pure and requires independently obtained
// read-only evidence of exactly the already-issued fictional pair. A missing
// receipt alone is not proof that no write happened. Never resubmit the pair.
// A 503 remains NO-GO even if a separate inspection proves one commit.
function classifyRace({fixtureId,operations,statuses,proof}){
 if(!/^t01-fiction-[a-z0-9]{12}-race$/.test(fixtureId??'')||!Array.isArray(operations)||operations.length!==2||new Set(operations).size!==2||!operations.every(x=>typeof x==='string'&&[fixtureId.slice(0,-5)+'-concurrent-a',fixtureId.slice(0,-5)+'-concurrent-b'].includes(x))||!Array.isArray(statuses)||statuses.length!==2||statuses.filter(s=>s===200).length!==1||!statuses.some(s=>s===409||s===503)||!proof||proof.fixtureId!==fixtureId||proof.beforeVersion!==0||proof.afterVersion!==1||proof.tournamentCount!==1||proof.attachmentCount!==1||proof.receiptCount!==1||proof.inFlight!==false||proof.samePair!==true||proof.noResend!==true||proof.unrelatedUnchanged!==true)return {classification:'RACE_UNRESOLVED_STOP',retryAllowed:false};
 const winner=operations[statuses.indexOf(200)],loser=operations[1-statuses.indexOf(200)];
 if(proof.receiptOperation!==winner||proof.loserReceiptAbsent!==true||proof.winnerHashMatched!==true||statuses.includes(409)&&proof.winnerReceiptMatched!==true||proof.loserArchiveAbsent!==true||proof.loserOperation!==loser)return {classification:'RACE_UNRESOLVED_STOP',retryAllowed:false};
 return {classification:statuses.includes(503)?'RACE_SINGLE_COMMIT_UNKNOWN_RESPONSE_NO_RETRY':'RACE_SINGLE_COMMIT_CONFIRMED',retryAllowed:false};
}
// No default network transport or public test route. Future separate owner
// approval must independently prove isolation and existing authenticated
// admin/member sessions. Session role is corroborated by transport, not a
// caller-provided request header or new authorization bypass.
async function runPeak({scope,pins,splitProof,invoke,verifyIsolation,finish,readback,raceReadback,fixtures=fixture(),traceSource='cloudflare-real-time-invocation'}){
 if(!['cloudflare-real-time-invocation','cloudflare-workers-invocation-log'].includes(traceSource)||!pinsValid(pins)||typeof invoke!=='function'||typeof verifyIsolation!=='function'||typeof finish!=='function'||typeof readback!=='function'||typeof raceReadback!=='function'||scope?.isolated!==true||scope?.noOutboundLine!==true)fail('TRANSPORT');
 const p=peakPlan({...scope,pins},fixtures),start=await verifyIsolation(pins,p.fixtureId);
 if(start?.verified!==true||start.origin!==ORIGIN||start.version!==pins.version||start.deployment!==pins.deployment||start.noOutboundLine!==true||start.newFixtureIds!==true||start.quota!==true||start.memberSessionVerified!==true||start.adminSessionVerified!==true||start.publicationIsolated!==true)fail('PREFLIGHT');
 const cases=[],seen=new Set(),hashes=expectedHashes(fixtures);
 const execute=async(a,{race=false}={})=>{
  const role=a.role??'admin',x=await invoke({route:a.route,role,body:a.body});
  if(!x||!Number.isInteger(x.status)||!x.data&&x.status===200||!x.trace||x.trace.event?.response?.status!==x.status||x.verifiedRole!==role)fail('RESULT_UNKNOWN_NO_RETRY');
  const trace=invocationEvidence(x.trace,{ray:x.ray,version:pins.version,route:a.route});if(!trace)fail('TRACE_INCOMPLETE_NO_RETRY');
  if(trace.cpuTimeMs>=8||trace.wallTimeMs>15000||seen.has(canonicalRay(trace.ray)))fail('RESOURCE_OR_TRACE_STOP_NO_RETRY');
  const name=race?(x.status===200?'concurrent-winner':'concurrent-loser'):a.name,expected=CASES.find(c=>c[0]===name);
  if(!expected||x.status!==expected[2]&&!(race&&x.status===503&&x.code==='result_unknown'))fail('CASE_STOP_NO_RETRY');
  // Racing requests are dispatched together; neither response may trigger
  // a readback before BOTH settle. A late 200 must not cause an automatic
  // read after its peer already returned 503 or any unknown result.
  if(race){
   if(x.status===200&&x.data.operationId!==a.body.operationId)fail('RECEIPT');
   if(x.status===409&&x.code!=='conflict')fail('REFUSAL');
   seen.add(canonicalRay(trace.ray));
   return {...trace,name,role,knownResult:x.status!==503,...(x.status===200?{winnerData:x.data}:{code:x.code})};
  }
  const evidence={...trace,name,role,knownResult:true};
  if(x.status===200&&readRoute(a.route)){
   if(typeof x.data.fileBase64!=='string')fail('READBACK');
   const b=Buffer.from(x.data.fileBase64,'base64');if(b.toString('base64')!==x.data.fileBase64)fail('READBACK');evidence.contentHash=hash(b);
  }else if(x.status===200){if(x.data.operationId!==a.body.operationId)fail('RECEIPT');evidence.receiptMatched=(await readback(a,x.data))===true;}
  else {evidence.code=x.code;if(x.code!==(expected[2]===409?'conflict':'invalid_input'))fail('REFUSAL');evidence.noMutation=(await readback(a,null))===true;}
  // Immediate validation prevents the next request on mismatch.
  validateCase(evidence,pins,hashes,seen);
  return evidence;
 };
 for(const a of [...p.actions,...p.split(splitProof)])cases.push(await execute(a));
 const competing=await Promise.allSettled(p.concurrent.map(a=>execute(a,{race:true})));
 if(competing.some(r=>r.status!=='fulfilled'))fail('CONCURRENT_UNKNOWN_NO_RETRY');
 const results=competing.map(r=>r.value),statuses=results.map(x=>x.status),operations=p.concurrent.map(a=>a.body.operationId),raceId=p.fixtureId+'-race';
 if(statuses.includes(503))return {classification:'RACE_UNKNOWN_RESPONSE_STOP',realWorkerEvidence:false,retryAllowed:false,requiresSeparateReadOnlyInspection:true,fixtureId:raceId,operations,statuses};
 if(statuses.filter(x=>x===200).length!==1||statuses.filter(x=>x===409).length!==1)fail('CONCURRENT_STOP_NO_RETRY');
 // Exactly one read-only proof, only after both known responses settle.
 // Its exact single-commit/receipt/archive witness replaces per-request
 // readbacks; no additional race reads are dispatched.
 const raceProof=await raceReadback({fixtureId:raceId,operations,statuses,winnerData:results.find(x=>x.status===200).winnerData});
 if(classifyRace({fixtureId:raceId,operations,statuses,proof:raceProof}).classification!=='RACE_SINGLE_COMMIT_CONFIRMED')fail('CONCURRENT_WITNESS');
 const raceEvidence=results.map(({winnerData,...x})=>({...x,...(x.status===200?{receiptMatched:true}:{noMutation:true})}));
 const raceRays=new Set();for(const x of raceEvidence)validateCase(x,pins,hashes,raceRays);
 cases.push(...raceEvidence);
 const end=await finish(pins,p.fixtureId);
 if(end?.verified!==true||end.origin!==ORIGIN||end.version!==pins.version||end.deployment!==pins.deployment||end.noOutboundLine!==true||end.preservation!==true||end.quota!==true||end.sampled!==false)fail('POSTCHECK');
 return verifyPeakEvidence({...pins,provider:traceSource,sampled:false,noLine:true,noProduction:true,noRealPersonalData:true,preservation:true,quotaBefore:true,quotaAfter:true,concurrentDistinctOps:true,concurrentSameVersion:true,raceSingleCommit:true,cases},pins,fixtures);
}
// Convert an independently captured, single live tail invocation to an
// allowlisted evidence object. Do not store/display the request headers,
// cookies, body or other events. Missing CPU/version/private correlation ID is an inconclusive
// result; never substitute elapsed time or aggregate percentiles.
function invocationEvidence(event,{ray:expectedRay,version,route}){
 if(!ray(expectedRay)||!CASES.some(x=>x[1]===route))fail('TRACE_SCOPE');
 const req=event?.event?.request,res=event?.event?.response;
 const requestRay=req?.headers?.['x-zs-t01-trace'];
 if(!/^[a-f0-9]{16}$/.test(expectedRay)||requestRay!==expectedRay)return null;
 let u;try{u=new URL(req.url);}catch{fail('TRACE_SCOPE');}
 if(u.origin!==ORIGIN||u.pathname!=='/d1-app/v1/tournament-entry/'+route||u.search||req.method!=='POST'||event.scriptName!==NAME||event.scriptVersion?.id!==version||event.outcome!=='ok'||!Number.isFinite(event.cpuTimeMs)||event.cpuTimeMs<0||!Number.isFinite(event.wallTimeMs)||event.wallTimeMs<0||!Number.isInteger(res?.status))fail('TRACE_INCOMPLETE');
 return {worker:NAME,version,ray:expectedRay,path:u.pathname,method:'POST',status:res.status,outcome:event.outcome,cpuTimeMs:event.cpuTimeMs,wallTimeMs:event.wallTimeMs};
}
module.exports={ORIGIN,NAME,CASES,fixture,peakPlan,runPeak,verifyPeakEvidence,invocationEvidence,classifyRace};
