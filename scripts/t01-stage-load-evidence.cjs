'use strict';
// Offline fixture and evidence contract. No cookies, tokens, fetch, DB, or
// published test route. Execute later via normal authenticated stage actions
// only with separate explicit test approval; never use production.
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const ORIGIN='https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev';
const NAME='zenryoku-smash-app-native-business-stage';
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
 ['pdf-max-save','tournament',200],['pdf-max-read','document-read',200],
 ['pdf-plus-one','tournament',400],['six-max-save','tournament',200],
 ['six-max-read-1','document-read',200],['six-max-read-2','document-read',200],['six-max-read-3','document-read',200],['six-max-read-4','document-read',200],['six-max-read-5','document-read',200],['six-max-read-6','document-read',200],
 ['six-plus-one','tournament',400],['xlsx-max-save','document-save',200],['xlsx-max-read','document-read',200],['xlsx-plus-one','document-save',400],
 ['split-zip-max-save','document-save',200],['split-zip-max-read','document-read',200],['split-zip-plus-one','document-save',400],
 ['concurrent-winner','tournament',200],['concurrent-loser','tournament',409]
]);
const digest=(v)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ray=v=>typeof v==='string'&&/^[a-f0-9]{16,32}(?:-[A-Z]{3})?$/i.test(v);
// Fixed test-only action plan. No existing tournament, real member, or
// publication is selected by this module. It requires *disposable fictional*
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
 const actions=[save('pdf-max-save',0,[file('max',f.pdfMax)]),get('pdf-max-read','guidance-original',1),save('pdf-plus-one',1,[file('over',f.pdfOver)]),target(save('six-max-save',0,f.six.map((b,i)=>file('six'+i,b))),'-six'),...f.six.map((_,i)=>{const a=get('six-max-read-'+(i+1),'guidance-original',i+1);return {...a,body:{...a.body,tournamentId:tid+'-six'}};}),target(save('six-plus-one',0,f.over.map((b,i)=>file('over'+i,b))),'-over'),doc('xlsx-max-save',0,f.xl),get('xlsx-max-read','original',1),doc('xlsx-plus-one',1,f.xlOver)];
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
// quantile substitution, no sample with omitted/unknown CPU, no raw logs.
function verifyPeakEvidence(e,pins,f=fixture()){
 if(!e||!pins||pins.origin!==ORIGIN||pins.worker!==NAME||e.origin!==ORIGIN||e.worker!==NAME||e.revision!==pins.revision||!/^[0-9a-f]{40}$/.test(pins.revision??'')||e.deployment!==pins.deployment||e.version!==pins.version||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pins.deployment??'')||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pins.version??'')||e.provider!=='cloudflare-real-time-invocation'||e.sampled!==false||e.noLine!==true||e.noProduction!==true||e.noRealPersonalData!==true||e.preservation!==true||e.quotaBefore!==true||e.quotaAfter!==true||e.concurrentDistinctOps!==true||e.concurrentSameVersion!==true||!Array.isArray(e.cases)||e.cases.length!==CASES.length)fail('SCOPE');
 const seen=new Set();let max=0;
 const hashes={'pdf-max-read':f.manifest.pdfMax,'xlsx-max-read':f.manifest.xl,'split-zip-max-read':f.manifest.zip,...Object.fromEntries(f.manifest.six.map((h,i)=>['six-max-read-'+(i+1),h]))};
 for(const [name,route,status] of CASES){
  const rows=e.cases.filter(x=>x.name===name);if(rows.length!==1)fail('CASE');const x=rows[0];
  if(!ray(x.ray)||seen.has(x.ray)||x.worker!==NAME||x.version!==pins.version||x.method!=='POST'||x.path!=='/d1-app/v1/tournament-entry/'+route||x.status!==status||x.outcome!=='ok'||!Number.isFinite(x.cpuTimeMs)||x.cpuTimeMs<0||x.cpuTimeMs>=10||!Number.isFinite(x.wallTimeMs)||x.wallTimeMs<0||x.wallTimeMs>15000||x.knownResult!==true)fail('INVOCATION');
  if(status!==200&&(x.noMutation!==true||!['invalid_input','conflict'].includes(x.code)))fail('REFUSAL');
  if(Object.hasOwn(hashes,name)&&(!digest(x.contentHash)||x.contentHash!==hashes[name]))fail('READBACK');
  if(status===200&&route!=='document-read'&&x.receiptMatched!==true)fail('RECEIPT');
  seen.add(x.ray);max=Math.max(max,x.cpuTimeMs);
 }
 return {cases:seen.size,maxCpuMs:max,realWorkerEvidence:true,retryAllowed:false};
}

// Runner accepts only an explicitly separate transport (e.g. an approved
// same-origin authenticated test session on a disposable isolated stage).
// No network default, no test endpoint mounted, no credential export.
// verifyIsolation MUST independently prove environment and quota; caller
// booleans alone are not a permit. A failure or unknown result stops before
// any subsequent operation and no automatic cleanup/restore/retry occurs.
async function runPeak({scope,pins,splitProof,invoke,verifyIsolation,finish,readback,fixtures=fixture()}){
 if(typeof invoke!=='function'||typeof verifyIsolation!=='function'||typeof finish!=='function'||typeof readback!=='function'||scope?.isolated!==true||scope?.noOutboundLine!==true)fail('TRANSPORT');
 const p=peakPlan({...scope,pins},fixtures),start=await verifyIsolation(pins,p.fixtureId);
 if(start?.verified!==true||start.origin!==ORIGIN||start.version!==pins.version||start.deployment!==pins.deployment||start.noOutboundLine!==true||start.newFixtureIds!==true||start.quota!==true)fail('PREFLIGHT');
 const cases=[];
 const execute=async(a,expectedName=a.name)=>{
  // Each action generated by the fixed plan is dispatched at most once.
  const x=await invoke({route:a.route,body:a.body});
  if(!x||!Number.isInteger(x.status)||!x.data&&x.status===200||!x.trace||x.trace.event?.response?.status!==x.status)fail('RESULT_UNKNOWN_NO_RETRY');
  const trace=invocationEvidence(x.trace,{ray:x.ray,version:pins.version,route:a.route});if(!trace)fail('TRACE_INCOMPLETE_NO_RETRY');
  const evidence={...trace,name:expectedName,knownResult:true};
  if(x.status===200&&a.route==='document-read'){
   if(typeof x.data.fileBase64!=='string')fail('READBACK');
   const b=Buffer.from(x.data.fileBase64,'base64');if(b.toString('base64')!==x.data.fileBase64)fail('READBACK');evidence.contentHash=hash(b);
  }else if(x.status===200){if(x.data.operationId!==a.body.operationId)fail('RECEIPT');evidence.receiptMatched=(await readback(a,x.data))===true;if(!evidence.receiptMatched)fail('RECEIPT');}
  else {evidence.code=x.code;evidence.noMutation=(await readback(a,null))===true;if(!evidence.noMutation)fail('REFUSAL');}
  if(evidence.cpuTimeMs>=10||evidence.wallTimeMs>15000)fail('RESOURCE_STOP_NO_RETRY');
  return evidence;
 };
 for(const a of [...p.actions,...p.split(splitProof)]){
  const e=await execute(a),expected=CASES.find(x=>x[0]===a.name);
  if(!expected||e.status!==expected[2])fail('CASE_STOP_NO_RETRY');cases.push(e);
 }
 const competing=await Promise.allSettled(p.concurrent.map(a=>execute(a)));
 if(competing.some(r=>r.status!=='fulfilled'))fail('CONCURRENT_UNKNOWN_NO_RETRY');
 const results=competing.map(r=>r.value),win=results.filter(x=>x.status===200),lose=results.filter(x=>x.status===409);
 if(win.length!==1||lose.length!==1)fail('CONCURRENT_STOP_NO_RETRY');
 cases.push({...win[0],name:'concurrent-winner'},{...lose[0],name:'concurrent-loser'});
 const end=await finish(pins,p.fixtureId);
 if(end?.verified!==true||end.origin!==ORIGIN||end.version!==pins.version||end.deployment!==pins.deployment||end.noOutboundLine!==true||end.preservation!==true||end.quota!==true||end.sampled!==false)fail('POSTCHECK');
 return verifyPeakEvidence({...pins,provider:'cloudflare-real-time-invocation',sampled:false,noLine:true,noProduction:true,noRealPersonalData:true,preservation:true,quotaBefore:true,quotaAfter:true,concurrentDistinctOps:true,concurrentSameVersion:true,cases},pins,fixtures);
}
// Convert an independently captured, single live tail invocation to an
// allowlisted evidence object. Do not store/display the request headers,
// cookies, body or other events. Missing CPU/version/ray is an inconclusive
// result; never substitute elapsed time or aggregate percentiles.
function invocationEvidence(event,{ray:expectedRay,version,route}){
 if(!ray(expectedRay)||!CASES.some(x=>x[1]===route))fail('TRACE_SCOPE');
 const req=event?.event?.request,res=event?.event?.response;
 const requestRay=req?.headers?.['cf-ray'],responseRay=res?.headers?.['cf-ray'];
 if(![requestRay,responseRay].includes(expectedRay))return null;
 let u;try{u=new URL(req.url);}catch{fail('TRACE_SCOPE');}
 if(u.origin!==ORIGIN||u.pathname!=='/d1-app/v1/tournament-entry/'+route||u.search||req.method!=='POST'||event.scriptName!==NAME||event.scriptVersion?.id!==version||event.outcome!=='ok'||!Number.isFinite(event.cpuTimeMs)||event.cpuTimeMs<0||!Number.isFinite(event.wallTimeMs)||event.wallTimeMs<0||!Number.isInteger(res?.status))fail('TRACE_INCOMPLETE');
 return {worker:NAME,version,ray:expectedRay,path:u.pathname,method:'POST',status:res.status,outcome:event.outcome,cpuTimeMs:event.cpuTimeMs,wallTimeMs:event.wallTimeMs};
}
module.exports={ORIGIN,NAME,CASES,fixture,peakPlan,runPeak,verifyPeakEvidence,invocationEvidence};
