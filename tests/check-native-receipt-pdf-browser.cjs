'use strict';
// Actual headless Chromium + real pinned PDF.js library + same-origin CSP.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {loadPdfAssets,PREFIX,stagePdfAssets,inspectPdfAssets}=require('../scripts/native-receipt-pdf-assets.cjs');
const assets=loadPdfAssets(),viewer=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/native-receipt-preview.js'),'utf8');
function fixture(){
 const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 5 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 6 0 R >>'];
 for(const body of ['1 0 0 rg 10 10 180 180 re f','0 0 1 rg 10 10 180 180 re f'])parts.push('<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream');
 let s='%PDF-1.4\n',offsets=[0];for(let i=0;i<parts.length;i++){offsets.push(s.length);s+=(i+1)+' 0 obj\n'+parts[i]+'\nendobj\n';}const x=s.length;
 s+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
 return Buffer.from(s);
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,ms=20000){const start=Date.now();while(Date.now()-start<ms){const v=await f();if(v)return v;await delay(100);}throw Error('PDF_BROWSER_TIMEOUT');}
(async()=>{
 const crypto=require('node:crypto'),name='zenryoku-smash-app-native-business-stage',c={account:'a'.repeat(32),workerToken:'fictional-worker-token'};
 let manifest,requests=0;
 const staged=await stagePdfAssets(c,name,async(url,o)=>{
  requests++;assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
  if(requests===1){
   assert.ok(url.endsWith('/workers/scripts/'+name+'/assets-upload-session'));assert.equal(o.headers.authorization,'Bearer '+c.workerToken);
   manifest=JSON.parse(o.body).manifest;
   assert.ok(Object.keys(manifest).every(p=>p.startsWith('/d1-app/'+PREFIX)));assert.ok(!Object.keys(manifest).some(p=>p.includes('/v1/')));
   const hashes=[...new Set(Object.values(manifest).map(v=>v.hash))];return Response.json({success:true,result:{jwt:'aaa.bbb.ccc',buckets:[hashes]}});
  }
  assert.ok(url.endsWith('/workers/assets/upload?base64=true'));assert.equal(o.headers.authorization,'Bearer aaa.bbb.ccc');
  for(const [hash,blob] of o.body.entries()){const p=Object.keys(manifest).find(p=>manifest[p].hash===hash),name=p.slice('/d1-app/'.length),v=assets[name],bytes=typeof v==='string'?Buffer.from(v):Buffer.from(v.base64,'base64');assert.equal(await blob.text(),bytes.toString('base64'));assert.equal(manifest[p].size,bytes.length);}
  return Response.json({success:true,result:{jwt:'ddd.eee.fff'}},{status:201});
 },assets);assert.equal(staged.jwt,'ddd.eee.fff');assert.equal(staged.config.run_worker_first,false);assert.equal(requests,2);
 await assert.rejects(()=>stagePdfAssets(c,name,async()=>{throw Error('must not send');},{'v1/auth/session':'private'}));
 const ready=await inspectPdfAssets('https://example.invalid',async(url,o)=>{const v=assets[new URL(url).pathname.slice('/d1-app/'.length)];return new Response(typeof v==='string'?v:Buffer.from(v.base64,'base64'),{headers:{'cache-control':'public, immutable','x-content-type-options':'nosniff','content-security-policy':"connect-src 'self'"}});},assets);assert.equal(ready,true);
 console.log('PDF asset manifest scope, upload token isolation and public byte witness: PASS');
 // Reuse the browser already started for PDF verification to exercise the
 // actual delivered ledger form and edit handlers (native form validation).
 const generated=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(path.resolve(__dirname,'..'));
 const form=generated['live.html'].match(/<dialog id="ledgerEditDialog"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
 assert.ok(form);
 const dialogs=['stageBusyDialog','stageErrorDialog','reimbursementDialog'].map(id=>{const start=generated['live.html'].indexOf('<dialog id="'+id+'"');assert.ok(start>=0,id);return generated['live.html'].slice(start,generated['live.html'].indexOf('</dialog>',start)+9);}).join('');
 const source=generated['live.js'],first=source.indexOf('function syncPayoutWeekday_('),last=source.indexOf('async function submitReimbursement(',first);
 assert.ok(first>=0&&last>first);
 const listStart=source.indexOf('function nativeLedgerItemLabel_('),listEnd=source.indexOf('async function ledgerAction(',listStart);
 assert.ok(listStart>=0&&listEnd>listStart);
 const ledgerListRunner=`
const $=id=>document.getElementById(id),S={actor:{role:'admin'}},today=()=> '2026-12-06',yen=x=>String(x);
const fixture={date:'2026-12-05',income:0,expense:0,balance:1000,status:'open',version:1};
const practice={date:'2026-12-05',place:'曽谷公民館',startTime:'09:00',endTime:'13:00',hours:4};
const ledger={rows:[{...fixture,rowId:'P-fictional',kind:'practice',label:'旧練習ラベル',practice},{...fixture,rowId:'R-fictional',kind:'reimbursement',label:'立替精算：領収書検証（架空テスト）',item:'領収書検証',payee:'架空テスト',receiptFileId:'attached'},{...fixture,rowId:'O-fictional',kind:'other',label:'その他収入'}],carried:1000,closingBalance:1000,availableMonths:['2026-12']};
const call=async()=>ledger,renderNativeMonths_=()=>{},ledgerAction=()=>{},viewReceipt_=id=>{window.clickedReceipt=id;};
`+source.slice(listStart,listEnd)+`
loadLedger().then(()=>{window.ledgerListReady=true;});
`;
 const ledgerListHtml='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/stage-ui.css"><body class="stage-ui"><div id="ledgerDialog"><select id="ledgerMonth"><option value="2026-12">2026-12</option></select><button id="prevMonth"></button><button id="nextMonth"></button><table class="ledger-table"><tbody id="ledgerBody"></tbody></table><p id="ledgerTotal"></p></div><script src="/date-format.js"></script><script src="/ledger-list-test.js"></script></body>';
 const ledgerRunner=`
const $=id=>document.getElementById(id);
const S={actor:{role:'admin',ledgerAvailable:true,receiptAvailable:true}};
const writes=[];
let seq=0;
const today=()=> '2026-11-25',uuid=()=> 'fictional-op-'+(++seq),dialog=id=>{if(!$(id).open)$(id).showModal();},close=id=>$(id).close();
const guard=async fn=>SMStageUX.run('保存中…',fn),gateEdit=()=>{},call=async(p,b)=>{writes.push({p,b});return {rowId:b.rowId,version:2};};
const attachAfterLedgerSave_=async()=>true,toast=()=>{},loadLedger=async()=>{},reload=async()=>{},prepareReceiptFile_=async()=>null;
const M={normalizeName:s=>s.trim()};
window.SMDate={date:s=>s};
`+source.slice(first,last)+`
$('ledgerEditForm').addEventListener('submit',submitEditor);
$('ledgerKind').addEventListener('change',updateEditorKind);
for(const id of ['ledgerEditIncome','ledgerEditExpense'])$(id).addEventListener('input',updateLedgerAmountValidity_);
window.ledgerTest={
 openOther(){openEditor({rowId:'O-fictional',kind:'other',version:1,date:today(),label:'架空収支',income:100,expense:0});},
 openReimbursement(){openEditor({rowId:'R-fictional',kind:'reimbursement',version:1,date:today(),item:'架空費目',payee:'架空氏名',expense:100});},
 addOther(){openEditor(null,'other');},
 inspect(){return {valid:$('ledgerEditForm').checkValidity(),inactive:$('ledgerReimbursementAmount').disabled,zero:$('ledgerReimbursementAmount').value,income:$('ledgerEditIncome').value,expense:$('ledgerEditExpense').value,writes:[...writes],open:$('ledgerEditDialog').open,error:$('stageErrorDialog').open,errorTitle:$('stageErrorTitle').textContent,invalid:[...$('ledgerEditForm').querySelectorAll(':invalid')].map(x=>x.id)};},
 editIncome(value){$('ledgerEditIncome').value=String(value);$('ledgerEditIncome').dispatchEvent(new Event('input'));},
 click(){ $('submitLedgerEdit').click(); }
};
`;
 const html='<!doctype html><meta charset="utf-8"><div id="receiptPdfStatus"></div><div id="receiptPreviewPdf"><button id="receiptPdfPrev"></button><span id="receiptPdfPage"></span><button id="receiptPdfNext"></button><div id="receiptPdfCanvas"></div></div><script src="/viewer.js"></script><script src="/run.js"></script>'+form+dialogs+'<script src="/stage-ui.js"></script><script src="/d1-ui-interaction.js"></script><script src="/ledger.js"></script>';
 const runner='window.testState="loading";fetch("/fixture.pdf").then(r=>r.arrayBuffer()).then(b=>SMReceiptPdf.open(new Uint8Array(b))).then(()=>{window.testState="done";}).catch(()=>{window.testState="failed";});';
 const visitorMock="window.visitorTest={calls:[],closed:false,unknown:false};window.liff={isInClient:()=>true,closeWindow:()=>{visitorTest.closed=true}};\nconst p={practiceId:'PR-fictional',date:'2099-12-31',place:'架空体育館',startTime:'09:00',endTime:'12:00',enabled:true};\nlet rows=[{...p,requestId:'VR-approved',name:'架空承認済',nameKana:'',memo:'',requestedAt:'2026-11-25T00:00:00Z',status:'approved',attending:true,version:1}];\nwindow.SMD1Transport={call:async(path,body)=>{\n visitorTest.calls.push([path,body]);\n if(path==='/api/session')return {role:'member',memberId:'M-fictional',participationAvailable:true};\n if(path==='/api/visitor/practices')return {practices:[p]};\n if(path==='/api/visitor/mine'||path==='/api/visitor/admin-list')return {practices:[p],requests:rows,confirmedPracticeIds:[]};\n if(path==='/api/visitor/request'){\n  if(visitorTest.unknown)throw Object.assign(Error('unknown'),{code:'D1_OPERATION_UNKNOWN',status:503});\n  rows.push({...p,...body,requestContactNote:body.contactNote||'',contactNote:'',requestedAt:'2026-11-25T00:00:00Z',status:'pending',version:0});\n  return {...body,status:'pending',version:0,notificationStatus:'accepted'};\n }\n if(path==='/api/visitor/decide'){\n  const row=rows.find(r=>r.requestId===body.requestId);if(!row||row.version!==body.expectedVersion)throw Error('fictional mismatch');\n  Object.assign(row,{status:body.action==='approve'?'approved':'rejected',attending:body.action==='approve',contactNote:body.contactNote,version:row.version+1});return {...row,notificationStatus:'accepted'};\n }\n if(path==='/api/visitor/modify'){\n  const row=rows.find(r=>r.requestId===body.requestId);\n  if(!row||row.version!==body.expectedVersion)throw Error('fictional mismatch');\n  Object.assign(row,body,{status:body.action==='delete'?'withdrawn':row.status,version:row.version+1});\n  if(body.action==='delete')rows=rows.filter(r=>r!==row);\n  return row;\n }\n throw Error('unexpected api');\n}};";
 const visitorHtml=generated['visitor.html'].replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" async><\/script>/,'').replace(/src="d1-live-transport\.js\?v=[^"]+"/,'src="/visitor-mock.js"');
 const standaloneAdminHtml=generated['visitor-admin.html'].replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" async><\/script>/,'').replace(/src="d1-live-transport\.js\?v=[^"]+"/,'src="/visitor-admin-mock.js"');
 const standaloneAdminMock=visitorMock.replace("role:'member'","role:'admin'").replace("confirmedPracticeIds:[]","confirmedPracticeIds:visitorTest.confirmed||[]").replace("Object.assign(row,{status:body.action", "if(visitorTest.confirmed?.includes(row.practiceId)&&body.action==='approve')throw Object.assign(Error('denied'),{status:409,code:'conflict',detail:'FINANCE_CONFIRMED',apiPath:'/api/visitor/decide'});Object.assign(row,{status:body.action")+
  "\nrows=Array.from({length:14},(_,i)=>({...p,requestId:'VR-ADMIN-'+i,name:'架空管理'+i,nameKana:'カクウ',memo:'備考',requestedAt:'2026-11-25T00:00:00Z',status:'pending',version:0}));\nvisitorTest.setConfirmed=()=>{const today=SMDate.todayJst(),a={...p,date:today,practiceId:'PR-confirmed-today'},b={...p,date:'2000-01-01',practiceId:'PR-confirmed-past'};visitorTest.confirmed=[a.practiceId,b.practiceId];rows.push({...a,requestId:'VR-confirmed-today',name:'架空本日未承認',nameKana:'',memo:'',requestedAt:'2026-11-25T00:00:00Z',status:'pending',version:0},{...b,requestId:'VR-confirmed-past',name:'架空過去未承認',nameKana:'',memo:'',requestedAt:'2026-11-25T00:00:00Z',status:'pending',version:0},{...b,requestId:'VR-confirmed-approved',name:'架空過去承認済',nameKana:'',memo:'',requestedAt:'2026-11-25T00:00:00Z',status:'approved',attending:true,version:1});};";
 const visitorAdminDialogs=['visitorDialog','visitorAdminDialog','visitorAdminAddConfirm','visitorDecisionDialog','visitorMineEditDialog','visitorMineDeleteDialog','stageBusyDialog','stageErrorDialog'].map(id=>{const start=generated['live.html'].indexOf('<dialog id="'+id+'"');assert.ok(start>=0,id);return generated['live.html'].slice(start,generated['live.html'].indexOf('</dialog>',start)+9);}).join('');
 const visitorAdminHtml='<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/stage-ui.css"><body class="stage-ui"><button id="visitorAdminMenu">管理</button><dialog id="manageDialog"></dialog>'+visitorAdminDialogs+'<script src="/visitor-mock.js"></script><script src="/date-format.js"></script><script src="/stage-ui.js"></script><script src="/d1-ui-interaction.js"></script><script src="/visitor-approval.js"></script><script src="/visitor-admin-boot.js"></script></body>';
 const visitorAdminBoot=`window.SMStageRead={open:async(id,label,fn)=>{const d=document.getElementById(id);if(!d.open)d.showModal();await fn(()=>true)}};
 (async()=>{await SMD1Transport.call('/api/visitor/request',{requestId:'VR-pending',name:'架空管理対象',nameKana:'カクウ',memo:'備考あり',practiceId:'PR-fictional',requestedByName:'架空申請者'});SMVisitor.setup({api:SMD1Transport.call,actor:{role:'admin'}});await SMVisitor.loadMine();await SMVisitor.loadAdmin();document.getElementById('visitorAdminDialog').showModal();window.visitorAdminReady=true;})();`;
 const attendanceMock=`window.attendanceTest={calls:[],closed:false};
window.liff={isInClient:()=>true,init:async config=>{attendanceTest.sdkInit=config;throw Error('child must not init');},openWindow:opts=>{attendanceTest.calendarOpened=opts;throw Error('child must not use openWindow');},closeWindow:()=>{attendanceTest.closed=true}};
const dates=[{practiceId:'PR-fictional-one',date:'2099-12-28',place:'架空体育館',startTime:'09:00',endTime:'13:00',hours:4,remark:'部内戦開催日'},{practiceId:'PR-fictional-two',date:'2099-12-31',place:'架空公民館',startTime:'13:00',endTime:'17:00',hours:4}];
const answers=dates.map((p,i)=>({practiceId:p.practiceId,attending:i===0,registered:i!==0,attendanceStatus:i===0?'unanswered':'absent',canChooseUndecided:true,category:i===0?'member':'duty',feeByCategory:{member:800},categoryLocked:i!==0,memo:'',version:i===0?null:0,locked:false,reportedAt:null,lastReportedAt:null}));
window.SMD1Transport={call:async(path,body)=>{
 attendanceTest.calls.push([path,body]);
 if(path==='/api/session')return {role:'member',memberId:'M-fictional',participationAvailable:true};
 if(path==='/api/participant/view'){if(attendanceTest.holdRoster)await new Promise(r=>{attendanceTest.releaseRoster=r;});return {readOnly:true,practices:dates,practiceId:body.practiceId||dates[0].practiceId,participants:[{name:'架空参加者',category:'member',attendanceStatus:'attend',number:1,memo:'架空備考'},{name:'架空未定者',category:'member',attendanceStatus:'undecided'},{name:'架空欠席者',category:'member',attendanceStatus:'absent'}]};}
 if(path==='/api/attendance/schedule'){
  if(attendanceTest.holdCalendar)await new Promise(r=>{attendanceTest.releaseCalendar=r;});
  if(attendanceTest.failCalendar)throw Object.assign(Error('fictional calendar failure'),{code:'unavailable',status:503});
  return {readOnly:true,currentMonth:'2099-12',asOf:'2099-12-25T04:00:00Z',schedules:[{date:'2099-12-20',place:'架空終了会場',startTime:'09:00',endTime:'13:00',hours:4,remark:'終了済み日程'},...dates.map(({date,place,startTime,endTime,hours,remark})=>({date,place,startTime,endTime,hours,remark:remark||''})),{date:'2100-02-01',place:'架空将来会場',startTime:'09:00',endTime:'12:00',hours:3,remark:''}]};
 }
 if(path==='/api/attendance/mine'&&attendanceTest.failRead)throw Object.assign(Error('fictional read failure'),{code:'unavailable',status:503});
 if(path==='/api/attendance/mine')return {memberName:'架空本人',today:'2099-12-25',practices:dates.map(p=>({...p})),answers:answers.map(a=>({...a}))};
 if(path==='/api/attendance/submit'){
  if(attendanceTest.refuse)throw Object.assign(Error('fictional refusal'),{code:'conflict',detail:'FINANCE_CONFIRMED',status:409,apiPath:path});
  const a=answers.find(a=>a.practiceId===body.practiceId);if(!a||a.version!==body.expectedVersion)throw Error('fixture version');
  Object.assign(a,{registered:true,attending:body.attending,attendanceStatus:body.attendanceStatus,category:body.category??a.category,memo:body.memo,version:a.version===null?0:a.version+1,reportedAt:'2026-11-25T00:00:00Z'});
  if(attendanceTest.failAfterSave)attendanceTest.failRead=true;
  return {...body,participantId:'M-fictional',version:a.version,reportedAt:a.reportedAt};
 }
 throw Error('unexpected API');
}};`;
 const attendanceHtml=generated['attendance.html'].replace('data-liff-id=""','data-liff-id="1234567890-Abcdefgh"').replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" async><\/script>/,'').replace(/src="d1-live-transport\.js(?:\?v=[^"]+)?"/,'src="/attendance-mock.js"');
 const rosterDialog=generated['live.html'].match(/<dialog id="participantDialog"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
 const rosterStart=source.indexOf('function participantDates_(){'),rosterEnd=source.indexOf('function participantEditData_(){',rosterStart);
 const rosterEditor=generated['live.html'].match(/<dialog id="participantEditDialog"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
 const rosterConfirm=generated['live.html'].match(/<dialog id="d1ProxyAttendanceConfirm"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
 assert.ok(rosterDialog&&rosterEditor&&rosterConfirm&&rosterStart>=0&&rosterEnd>rosterStart);
 const rosterAdminHtml='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/stage-ui.css"><link rel="stylesheet" href="/d1-sky-premium.css"><body class="stage-ui" data-sky-theme="premium-sport">'+rosterDialog+rosterEditor+rosterConfirm+'<script src="/date-format.js"></script><script src="/d1-local-ui.js"></script><script src="/d1-proxy-attendance.js"></script><script src="/roster-admin-test.js"></script></body>';
 const rosterAdminRunner=`
 const $=id=>document.getElementById(id),today=()=> '2099-12-25',PM={},PM_CATEGORIES={member:'メンバー',visitor:'ビジター'};
 const practices=[{practiceId:'PR-roster-one',date:'2099-12-28',place:'架空体育館',startTime:'09:00',endTime:'13:00'},{practiceId:'PR-roster-two',date:'2099-12-31',place:'架空体育館',startTime:'09:00',endTime:'13:00'}];
 const S={overview:{practices,confirmedPracticeIds:[]}},gateEdit=()=>{},close=()=>{};
 const rosterTest=window.rosterTest={calls:[],busy:false,locked:false,candidateReads:0};
 const rows=[{participantId:'P1',name:'架空参加者',category:'member',attendanceStatus:'attend',attending:true,number:1,memo:'架空備考',registeredAt:'2026-11-25T00:00:00Z',updatedAt:'2026-11-26T00:00:00Z',version:0},{participantId:'PV-2',name:'架空ビジター',category:'visitor',attendanceStatus:'attend',attending:true,number:12,version:0},{participantId:'P3',name:'架空未定者',category:'member',attendanceStatus:'undecided',attending:false,version:0},{participantId:'P4',name:'架空欠席者',category:'member',attendanceStatus:'absent',attending:false,version:0}];
 const call=async(path,body)=>{rosterTest.calls.push([path,body]);if(path!=='/api/participant/list')throw Error('unexpected path');return {practices,practiceId:body.practiceId||practices[0].practiceId,confirmedPracticeIds:[],participants:body.practiceId===practices[1].practiceId?rows.slice(2):rows,financeLocked:rosterTest.locked,matchLocked:false,readOnly:false};};
 async function readScreen_(id,label,load,done){rosterTest.busy=true;const dialog=$(id);if(!dialog.open)dialog.showModal();try{await load(()=>true);if(done)done();}finally{rosterTest.busy=false;}}
 const confirmParticipantDelete_=p=>{rosterTest.del=p.participantId;};
 let candidates=[{memberId:'M-unanswered',name:'佐藤未回答',nameKana:'サトウミカイトウ',canChooseDuty:false}];
 window.SMD1Transport={call:async(path,body)=>{
  if(path.endsWith('add-candidates')){rosterTest.candidateReads++;return {practiceId:body.practiceId,practices:practices.map(p=>({...p,version:1})),members:candidates,canChooseUndecided:true};}
  candidates=[];rows.push({participantId:body.participantId,name:'佐藤登録済み',nameKana:'サトウトウロクズミ',category:body.category,attendanceStatus:body.attendanceStatus,attending:body.attendanceStatus==='attend',version:0});
  return {...body,version:0};
 }};
 window.SMD1ProxyAttendance.setup({role:'duty',participationAvailable:true});
`+source.slice(rosterStart,rosterEnd)+`
 $('participantPractice').addEventListener('change',switchParticipantDate_);
 $('participantReload').addEventListener('click',()=>readScreen_('participantDialog','',isCurrent=>loadParticipants_(isCurrent)));
 $('participantClose').addEventListener('click',()=>$('participantDialog').close());
 rosterTest.open=()=>openParticipantManager_();rosterTest.open();
`;
 const matchMock=`window.matchTest={calls:[],closed:false};
window.liff={isInClient:()=>true,closeWindow:()=>{matchTest.closed=true}};
let people=Array.from({length:4},(_,i)=>({participationId:'P'+(i+1),number:i+1,displayName:'架空'+(i+1)}));matchTest.setCount=n=>{people=Array.from({length:n},(_,i)=>({participationId:'P'+(i+1),number:i+1,displayName:'架空'+(i+1)}));};
const practice={practiceId:'PR-fictional-match',date:'2099-12-30',place:'架空会場',startTime:'09:00',endTime:'13:00'},otherPractice={...practice,practiceId:'PR-fictional-other',date:'2099-12-31'};let session=null;
matchTest.failSingles=false;matchTest.setFinished=()=>{session.sessionState='finished';session.sessionVersion++;};
const rounds=[{roundNumber:1,state:'planned',courts:[]},{roundNumber:2,state:'planned',courts:[]}];
matchTest.setAppearanceRounds=(states,regenerated=false)=>{
 const singles={courtNumber:1,teamA:['P1'],teamB:['P2']};
 const doubles={courtNumber:1,teamA:['P1','P3'],teamB:['P4','P5']};
 const trio={courtNumber:1,teamA:['P3','P4','P6'],teamB:['P5','P7']};
 // Include a repeated ID in the second court to check round-level deduplication.
 const secondCourt={courtNumber:2,teamA:['P6'],teamB:['P8']};
 session.rounds=states.map((state,i)=>({roundNumber:i+1,state,courts:[[singles],[doubles],[trio,secondCourt],[doubles],[regenerated?singles:trio]][i]}));
 session.sessionState=states.includes('running')?'running':states.some(s=>s==='completed')?'finished':'ready';
 session.currentRound=states.indexOf('running')+1;
};
const view=()=>({practiceId:practice.practiceId,participants:people,session,visibleRounds:session?session.rounds.filter(r=>r.state==='running'||r.state==='planned'):[]});
window.SMD1Transport={call:async(path,body)=>{matchTest.calls.push([path,body]);if(path==='/api/session')return {role:'admin',matchAvailable:true,guestShareAvailable:true};
if(path==='/api/match/practices')return {practices:[practice,otherPractice]};
if(path==='/api/match/get')return body.practiceId===otherPractice.practiceId?{practiceId:otherPractice.practiceId,participants:people,session:null,visibleRounds:[]}:view();
if(path==='/api/match/delete'){session=null;return view();}
if(path==='/api/match/change'&&matchTest.nextAppearance?.action===body.action){
 const {states,regenerated}=matchTest.nextAppearance;delete matchTest.nextAppearance;
 matchTest.setAppearanceRounds(states,regenerated);
 session.sessionVersion++;
 session.undoHistory=body.action==='advance'?[{operationId:body.operationId}]:[];
 return view();
}
if(path==='/api/match/create'){matchTest.created=body;session={sessionState:'ready',sessionVersion:1,settingsVersion:1,settings:{enabledCourts:body.enabledCourts,lookaheadCount:body.lookaheadCount,excludedIds:body.excludedIds,fixedGroups:body.fixedGroups,...(body.singlesIds?{singlesIds:body.singlesIds}:{})},rounds:JSON.parse(JSON.stringify(rounds)),undoHistory:[]};if(body.singlesIds?.length>=2)session.rounds.forEach(r=>{r.courts=[{courtNumber:1,teamA:[body.singlesIds[0]],teamB:[body.singlesIds[1]]}];});return view();}
if(path==='/api/match/change'){if(body.action==='groups'){if(body.fixedGroups.some(g=>g.participationIds.length===3)&&people.length===4)throw Object.assign(Error('private diagnostic'),{status:400,code:'invalid_input',detail:'MATCH_GROUP_INFEASIBLE',apiPath:path});session.settings.fixedGroups=body.fixedGroups;session.settingsVersion++;}else if(body.action==='singles'){if(matchTest.failSingles){matchTest.failSingles=false;throw Object.assign(Error('private diagnostic'),{status:409,code:'VERSION_CONFLICT',apiPath:path});}if(body.removeConflictingGroups||body.singlesIds.some(id=>session.settings.fixedGroups.some(g=>g.participationIds.includes(id))))throw Error('unexpected singles conflict');session.settings.singlesIds=body.singlesIds;session.settingsVersion++;}else if(body.action==='status'){session.settings.excludedIds=body.status==='exclude'?[...new Set([...session.settings.excludedIds,body.participationId])]:session.settings.excludedIds.filter(id=>id!==body.participationId);session.settingsVersion++;}else if(body.action==='courts'){session.settings.enabledCourts=body.enabledCourts;session.settingsVersion++;}else if(body.action==='start'){session.sessionState='running';session.currentRound=1;session.rounds[0].state='running';session.sessionVersion++;}else throw Error('unexpected action');return view();}
throw Error('unexpected path '+path);}};`;
 const matchFixture=page=>generated[page].replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" async><\/script>/,'').replace(/src="d1-live-transport\.js(?:\?v=[^"]+)?"/,'src="/match-mock.js"');
 const monthHelper=source.slice(source.indexOf('function setNativeMonth_('),source.indexOf('function ledgerLoadingRow_('));
 assert.ok(monthHelper.includes('function renderNativeMonths_'));
 const monthRunner="const $=id=>document.getElementById(id);"+monthHelper+`
 window.monthTest={show(months,selected){renderNativeMonths_('months','prev','next',months,selected);},move(step){return moveNativeMonth_('months',step)},snapshot(){return {month:$('months').value,options:[...$('months').options].map(o=>o.value),prev:$('prev').disabled,next:$('next').disabled}}};
 `;
 const skyArt=require('../scripts/sky-premium-art.cjs');
 const skyTabs=await import('../d1-staging/app-native/rich-menu-tabs.mjs');
 const skyMenus=skyTabs.tabbedTiles('1234567890-FullTest','1234567890-TallTest',8);
 const rev4Menus=Object.fromEntries([14,15].flatMap(version=>Object.entries(skyTabs.tabbedTiles('1234567890-FullTest','1234567890-TallTest',version)).map(([key,v])=>[version+'/'+key,v])));
 const skyPreviews=Object.fromEntries(Object.entries({...skyMenus,...rev4Menus}).map(([k,v])=>[k,skyArt.skyMenuHtml(v)]));
 // #731 REV4: exact generated page and real common scripts/styles. Only the
 // auth and business transport use fictional in-memory replies on loopback.
 const {entryPageHtml}=await import('../d1-staging/app-native/tournament-entry-navigation.mjs');
 const entryNonce='fixture-entry-731-rev4';
 const entryHtml=entryPageHtml(generated['tournament-entry.html'],entryNonce,'1234567890-FullTest').replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" async><\/script>/,'');
 const entryPdf=fixture(),entryPdfHash=crypto.createHash('sha256').update(entryPdf).digest('hex');
 const entryDocs=[{kind:'guidance',version:1,name:'旧要項.pdf',sizeBytes:entryPdf.length,contentHash:entryPdfHash}];
 const entryCat=(id,name,playerCount,accepting)=>({id,name,playerCount,genderRule:'male',ranks:[],fields:id==='MD'?[{id:'entry-note',label:'備考',scope:'team',type:'text',required:false,maxLength:200,choices:[]}]:[],fee:null,rankKind:'none',options:[{rankKey:'',eventDate:'2099-01-10',venue:'架空体育館',accepting,recruitmentDeadline:'2099-01-01T00:00:00.000Z',associationDeadlineAt:'2099-01-02T00:00:00.000Z'}]});
 const entryCats=[entryCat('MD','男子ダブルス',2,true),entryCat('MS','男子シングルス',1,false)];
 const entryApps=[{applicationId:'own-pending',ownerMemberId:'fixture-entry',categoryId:'MD',status:'pending',version:1,accepting:true,players:[{memberId:'fixture-entry',name:'架空本人'},{memberId:'other',name:'架空選手'}],answers:{team:{},players:[{},{}]},eventDate:'2099-01-10',venue:'架空体育館'},{applicationId:'other-approved',categoryId:'MD',status:'approved',version:2,accepting:false,players:[{name:'架空ペア本人'},{name:'架空代表者'}],eventDate:'2099-01-10',venue:'架空体育館'}];
 let entryRole='member',entryVersion=1,entryDeleted=false,entryAccepting=true,entryGuidanceUrl=null,entryCommonDeadline='2099-01-01T00:00:00.000Z';const entryWrites=[],entryActionWrites=[],entryAdminApps=[],entryDeleteWrites=[],entryExportApplications=[],entryDutyWrites=[];let entryHistoryFixture=false,entryDutyFixture={phase:null,revision:0,memberIds:[],memo:'',actualDate:null};
 const entryTournament=()=>({tournamentId:'fixture-cup',version:entryVersion,name:'架空大会',published:true,simpleRegistration:true,canDelete:false,canDeleteRelated:entryRole==='admin',eventDate:'2099-01-10',venue:'架空体育館',recruitmentOpen:entryAccepting,accepting:entryAccepting,recruitmentDeadline:entryCommonDeadline,associationDeadline:'2099-01-02',associationDeadlineAt:'2099-01-02T00:00:00.000Z',eligibilityNotice:'架空共通案内',multipleCategoriesAllowed:false,scheduleOverrides:[],categories:entryCats,documents:entryDocs,applications:entryRole==='admin'?entryAdminApps:entryApps,...(entryRole==='admin'&&entryHistoryFixture?{duty:entryDutyFixture}:{})});
 const entryPastTournament=()=>({...entryTournament(),tournamentId:'fixture-past',name:'架空開催済大会',eventDate:'2026-11-01',recruitmentOpen:false,accepting:false,categories:entryCats.map(c=>({...c,options:c.options.map(o=>({...o,eventDate:'2026-11-01',accepting:false}))})),applications:[],duty:{phase:'confirmed',revision:1,memberIds:['other'],memo:'',actualDate:'2026-11-01'}});
 function entryReply(res,data,status=200){res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(status===200?{ok:true,data}:{ok:false,error:'invalid_input'}));}
 // #1144 standalone authority screen with the actual renderer, generated CSS
 // and same-origin CSP. This HTTP fixture does not perform real role changes.
 const roleNonce='fictionalRoleNonce123456',roleHtml=(await import('../d1-staging/app-native/developer-role-screen.mjs')).renderDeveloperRoleScreen(roleNonce);
 const roleFixture={role:'developer',mode:'ok',lockedUntil:0,calls:[]};
 const server=http.createServer((req,res)=>{
  const n=req.url.slice('/d1-app/'.length);
  res.setHeader('content-security-policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; font-src 'self' blob: data:; img-src 'self' data: blob:");
  if(req.url.split('?')[0]==='/role-screen-test'){
   res.setHeader('content-security-policy',"default-src 'none'; script-src 'self' 'nonce-"+roleNonce+"'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
   res.setHeader('content-type','text/html');
   const initialHidden='<script nonce="'+roleNonce+'">window.__roleHidden=true;Object.defineProperty(document,"hidden",{configurable:true,get:()=>window.__roleHidden});</script>';
   return res.end(req.url.endsWith('?hidden=1')?roleHtml.replace('<script src="d1-ui-interaction.js"',initialHidden+'<script src="d1-ui-interaction.js"'):roleHtml);
  }
  if(req.url==='/d1-app/liff/role-switch-close.html'){res.setHeader('content-type','text/html');return res.end('<p>架空の閉じる導線</p>');}
  if(req.url==='/d1-app/v1/developer/role-switch'){
   let raw='';req.on('data',b=>raw+=b.toString());req.on('end',()=>{try{
    const body=JSON.parse(raw);if(req.method!=='POST'||req.headers['x-csrf-token']!=='fictional-token')return entryReply(res,null,403);
    roleFixture.calls.push(body.action);const now=Math.floor(Date.now()/1000);
    if(roleFixture.mode==='denied')return entryReply(res,null,403);
    if(body.action==='status')return entryReply(res,{code:'ready',role:roleFixture.role,lockedUntil:roleFixture.lockedUntil});
    if(body.action==='begin')return entryReply(res,{code:'pending',role:roleFixture.role,target:body.target,ticket:'a'.repeat(64),expiresAt:now+180});
    if(body.action!=='confirm'||body.ticket!=='a'.repeat(64)||body.secret!=='12345678')return entryReply(res,null,400);
    if(roleFixture.mode==='wrong')return entryReply(res,{code:'credential_mismatch',remaining:4,text:'❌ パスフレーズが一致しません'});
    if(roleFixture.mode==='expired')return entryReply(res,{code:'expired',text:'有効期限が切れました'});
    if(roleFixture.mode==='locked'){roleFixture.lockedUntil=now+900;return entryReply(res,{code:'locked',lockedUntil:roleFixture.lockedUntil,text:'⚠️ 15分間ロック'});}
    roleFixture.role='member';
    if(roleFixture.mode==='unknown')return entryReply(res,null,503);
    return entryReply(res,{code:'changed',changed:true,role:'member',version:2,text:'✅ 変更しました'});
   }catch{return entryReply(res,null,400);}});return;
  }
  if(req.url.split('?')[0]==='/entry-rev4-test'){
   res.setHeader('content-security-policy',"default-src 'none'; script-src 'self' 'nonce-"+entryNonce+"'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; font-src 'self' blob: data:;");
   res.setHeader('content-type','text/html');return res.end(entryHtml);
  }
  if(req.url==='/d1-app/v1/auth/session')return entryReply(res,{authenticated:true,active:true,admin:entryRole==='admin',memberId:'fixture-entry',csrfToken:'fictional-token',tournamentEntryAvailable:true});
  if(req.url.startsWith('/d1-app/v1/tournament-entry/')){
   let raw='';req.on('data',b=>raw+=b.toString());req.on('end',()=>{try{
    const route=req.url.split('/').at(-1),body=JSON.parse(raw);
    if(req.method!=='POST'||req.headers['x-csrf-token']!=='fictional-token')return entryReply(res,null,400);
    if(route==='list'&&!Object.keys(body).length)return entryReply(res,{isAdmin:entryRole==='admin',actorMemberId:'fixture-entry',today:'2026-12-12',availableMembers:[{memberId:'fixture-entry',name:'架空本人',maleEligible:true},{memberId:'other',name:'架空選手',maleEligible:true}],...(entryRole==='admin'&&entryHistoryFixture?{entryDutyAvailable:true}:{}),tournaments:entryDeleted?[]:[entryTournament(),...(entryRole==='admin'&&entryHistoryFixture?[entryPastTournament()]:[])]});
    if(route==='duty'&&entryRole==='admin'&&entryHistoryFixture&&body.tournamentId==='fixture-cup'&&body.expectedVersion===entryVersion&&body.expectedDutyRevision===entryDutyFixture.revision&&body.phase==='planned'){entryDutyWrites.push(body);entryDutyFixture={phase:body.phase,revision:entryDutyFixture.revision+1,memberIds:body.memberIds,memo:body.memo,actualDate:null};return entryReply(res,{kind:'duty',operationId:body.operationId,tournamentId:body.tournamentId,dutyRevision:entryDutyFixture.revision,phase:body.phase});}
    if(route==='list'&&entryRole==='admin'&&body.mode==='delete-preview'&&body.tournamentId==='fixture-cup'&&!entryDeleted)return entryReply(res,{actorMemberId:'fixture-entry',tournamentId:'fixture-cup',version:entryVersion,relatedBasis:'fictional-delete-basis',canDelete:true,applicationCount:entryAdminApps.length,copyCount:2});
    if(route==='tournament'&&entryRole==='admin'&&body.action==='delete'&&body.expectedVersion===entryVersion&&body.relatedBasis==='fictional-delete-basis'&&!entryDeleted){entryDeleteWrites.push(body);entryDeleted=true;return entryReply(res,{version:++entryVersion,deleted:true});}
    if(route==='list'&&body.mode==='public-roster'&&body.tournamentId==='fixture-cup')return entryReply(res,{actorMemberId:'fixture-entry',tournamentId:'fixture-cup',name:'架空大会',past:false,eligibilityNotice:'架空共通案内',recruitmentDeadline:entryTournament().recruitmentDeadline,categories:entryCats,documents:entryDocs,guidanceUrl:entryGuidanceUrl,approved:[{categoryId:'MD',rank:'10部',players:[{name:'架空10部',kana:'非表示カナ'}]},{categoryId:'MD',rank:'2部',players:[{name:'架空2部'},{name:'架空相手'}]}]});
    if((route==='list'&&body.mode==='public-document'||route==='document-read'&&entryRole==='admin'&&body.mode==='guidance-original')&&body.tournamentId==='fixture-cup'&&body.version===1&&!entryDeleted)return entryReply(res,{actorMemberId:'fixture-entry',fileBase64:entryPdf.toString('base64'),contentHash:entryPdfHash,sizeBytes:entryPdf.length});
    if(route==='export'&&entryRole==='admin'&&body.tournamentId==='fixture-cup')return entryReply(res,{tournamentId:'fixture-cup',version:entryVersion,applications:entryExportApplications});
    if(route==='association-list'&&entryRole==='admin')return entryReply(res,{events:[{title:'架空候補大会',dates:['2099-01-10'],venue:'架空体育館',token:'fictional-association-token',requiresReview:false}]});
    if(route==='association-detail'&&entryRole==='admin'&&body.token==='fictional-association-token')return entryReply(res,{event:{title:'架空候補大会',dates:['2099-01-10'],venue:'架空体育館',requiresReview:false},files:[{kind:'guidance',url:'https://ichikawabad.cloudfree.jp/fictional.pdf',sha256:entryPdfHash,base64:entryPdf.toString('base64')}],warnings:['協会締切年は発行日と開催日から特定しました。原本と照合してください。']});
    if(route==='application'&&entryRole==='member'&&body.action==='withdraw'&&body.applicationId==='own-pending'&&body.expectedVersion===1&&body.selfService===true){entryWrites.push(body);entryApps[0].status='withdrawn';return entryReply(res,{version:2});}
    if(route==='application'&&entryRole==='member'&&body.action==='submit'&&body.selfService===true){entryActionWrites.push(body);return entryReply(res,{version:1});}
    if(route==='application'&&entryRole==='admin'&&['approve','reject'].includes(body.action)){const a=entryAdminApps.find(x=>x.applicationId===body.applicationId&&x.version===body.expectedVersion&&x.status==='pending');if(!a)return entryReply(res,null,400);entryActionWrites.push(body);a.status=body.action==='approve'?'approved':'rejected';a.version++;return entryReply(res,{version:a.version});}
    if(route==='tournament'&&entryRole==='admin'&&body.expectedVersion===entryVersion&&body.documentRenames?.length===1&&!body.attachments&&body.documentRenames[0].version===1){entryWrites.push(body);entryDocs[0].name=body.documentRenames[0].name;return entryReply(res,{version:++entryVersion});}
    if(route==='tournament'&&entryRole==='admin'&&body.expectedVersion===entryVersion&&body.documentRemovals?.length===1&&body.documentRemovals[0].kind==='guidance'&&body.documentRemovals[0].version===1&&!body.attachments&&!body.documentRenames&&entryDocs.length===1){entryWrites.push(body);entryDocs.splice(0,1);return entryReply(res,{version:++entryVersion});}
    return entryReply(res,null,400);
   }catch{return entryReply(res,null,400);}});return;
  }
  if(req.url==='/native-layout-visitor-test'||req.url==='/native-layout-participant-test'||req.url==='/native-layout-notice-test'){
   res.setHeader('content-type','text/html');
   if(req.url==='/native-layout-participant-test')return res.end(generated['participants.html'].replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,''));
   const dialog=generated['live.html'].match(req.url==='/native-layout-notice-test'?/<dialog id="d1NoticeHistory"[^>]*>[\s\S]*?<\/dialog>/:/<dialog id="visitorAdminDialog"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
   assert.ok(dialog);
   const visitor=req.url==='/native-layout-visitor-test';return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/stage-ui.css">'+(visitor?'<link rel="stylesheet" href="/d1-sky-premium.css"><body class="stage-ui" data-sky-theme="premium-sport">':'<body class="stage-ui">')+dialog+'</body>');
  }
  if(req.url.startsWith('/sky-menu-preview/')){const k=req.url.slice('/sky-menu-preview/'.length);if(!Object.hasOwn(skyPreviews,k)){res.statusCode=404;return res.end();}res.setHeader('content-type','text/html');return res.end(skyPreviews[k]);}
  if(req.url.startsWith('/sky-select-state/')){
   const name=req.url.slice('/sky-select-state/'.length);
   if(!['live.html','registration.html','attendance.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html','guest.html','my-smash.html','my-smash-gacha.html'].includes(name)) {res.statusCode=404;return res.end();}
   res.setHeader('content-type','text/html');return res.end(generated[name].replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/(href|src)="(?!https?:|\/)([^"]+)"/g,'$1="/$2"'));
  }
  if(req.url==='/sky-schedule-layout-test'){res.setHeader('content-type','text/html');return res.end(generated['schedule-master.html'].replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,''));}
  if(req.url==='/sky-layout-test'){res.setHeader('content-type','text/html');return res.end(generated['live.html'].replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,''));}
  if(req.url==='/ledger-list-test'){res.setHeader('content-type','text/html');return res.end(ledgerListHtml);}
  if(req.url==='/ledger-list-test.js'){res.setHeader('content-type','text/javascript');return res.end(ledgerListRunner);}
  if(req.url==='/'){res.setHeader('content-type','text/html');return res.end(html);}
  if(req.url==='/month-test'){res.setHeader('content-type','text/html');return res.end('<!doctype html><select id="months"></select><button id="prev">前月</button><button id="next">翌月</button><script src="/month-test.js"></script>');}
  if(req.url==='/month-test.js'){res.setHeader('content-type','text/javascript');return res.end(monthRunner);}
  if(req.url==='/match-view-test'||req.url==='/match-manage-test'){res.setHeader('content-type','text/html');return res.end(matchFixture(req.url==='/match-view-test'?'match-view.html':'match.html'));}
  if(req.url==='/match-mock.js'){res.setHeader('content-type','text/javascript');return res.end(matchMock);}
  if(req.url==='/d1-app/liff/live.html'||req.url==='/d1-app/liff/live.html?screen=adminManagement'){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>management return destination</title>');}
  if(req.url==='/participant-standalone-test'){res.setHeader('content-type','text/html');return res.end(generated['participants.html'].replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js" async><\/script>/,'').replace(/src="d1-live-transport\.js(?:\?v=[^"]+)?"/,'src="/attendance-mock.js"'));}
   if(req.url==='/participant-tall-test'){res.setHeader('content-type','text/html');return res.end(generated['participants-tall.html'].replace(/<script src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js"><\/script>/,'').replace(/src="d1-participant-tall\.js(?:\?v=[^"]+)?"/,'src="/attendance-mock.js"'));}
   if(req.url==='/roster-admin-test'||/^\/roster-admin-test\?layout=(360|400|680)$/.test(req.url)){res.setHeader('content-type','text/html');return res.end(rosterAdminHtml);}
   if(req.url==='/roster-admin-test.js'){res.setHeader('content-type','text/javascript');return res.end(rosterAdminRunner);}
  if(req.url==='/attendance-test'){res.setHeader('content-type','text/html');return res.end(attendanceHtml);}
  if(req.url==='/attendance-mock.js'){res.setHeader('content-type','text/javascript');return res.end(attendanceMock);}
  if(req.url==='/visitor-test'){res.setHeader('content-type','text/html');return res.end(visitorHtml);}
  if(req.url==='/visitor-mock.js'){res.setHeader('content-type','text/javascript');return res.end(visitorMock);}
  if(req.url==='/standalone-admin-test'){res.setHeader('content-type','text/html');return res.end(standaloneAdminHtml);}
  if(req.url==='/visitor-admin-mock.js'){res.setHeader('content-type','text/javascript');return res.end(standaloneAdminMock);}
  if(req.url==='/visitor-admin-test'){res.setHeader('content-type','text/html');return res.end(visitorAdminHtml);}
  if(req.url==='/visitor-admin-boot.js'){res.setHeader('content-type','text/javascript');return res.end(visitorAdminBoot);}
  const nativeName=req.url.split('?')[0].slice(1);
  if(nativeName==='sky-premium-icons.webp'){res.setHeader('content-type','image/webp');return res.end(Buffer.from(generated[nativeName],'base64'));}

  if(req.url!=='/stage-ui.js'&&req.url!=='/d1-ui-interaction.js'&&Object.hasOwn(generated,nativeName)&&!nativeName.endsWith('.html')){
   res.setHeader('content-type',nativeName.endsWith('.css')?'text/css':'text/javascript');return res.end(generated[nativeName]);
  }
  if(req.url==='/viewer.js'||req.url==='/run.js'){res.setHeader('content-type','text/javascript');return res.end(req.url==='/viewer.js'?viewer:runner);}
  if(req.url==='/d1-ui-interaction.js'){res.setHeader('content-type','text/javascript');return res.end(generated['d1-ui-interaction.js']);}
  if(req.url==='/stage-ui.js'){res.setHeader('content-type','text/javascript');return res.end(generated['stage-ui.js']);}
  if(req.url==='/ledger.js'){res.setHeader('content-type','text/javascript');return res.end(ledgerRunner);}
  if(req.url==='/fixture.pdf'){res.setHeader('content-type','application/pdf');return res.end(fixture());}
  if(Object.hasOwn(assets,n)){const a=assets[n];res.setHeader('content-type',typeof a==='string'?'text/javascript':a.type);res.setHeader('content-security-policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'");return res.end(typeof a==='string'?a:Buffer.from(a.base64,'base64'));}
  res.statusCode=404;res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const profile=fs.mkdtempSync(path.join(os.tmpdir(),'zs-pdf-browser-'));
 const chrome=cp.spawn(process.env.CHROME_PATH||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port+'/'],{stdio:['ignore','ignore','pipe']});
 let port,stderr='';chrome.stderr.on('data',s=>{stderr+=s.toString();const m=/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderr);if(m)port=Number(m[1]);});let ws;
 try{
  // Chrome writes DevToolsActivePort in the fresh isolated profile even if
  // its stderr banner is delayed or omitted. Do not weaken any browser assertion.
  await until(()=>{
   if(chrome.exitCode!==null||chrome.signalCode!==null)throw Error('CHROMIUM_EXITED_BEFORE_DEVTOOLS');
   if(!port){try{const value=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];if(/^\d{1,5}$/.test(value)&&Number(value)>0&&Number(value)<=65535)port=Number(value);}catch{}}
   return port;
  },40000);
  const targets=await until(async()=>{try{const response=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)});if(!response.ok)return false;const rows=await response.json();return Array.isArray(rows)&&rows.some(x=>x.type==='page'&&x.webSocketDebuggerUrl)?rows:false;}catch{return false;}},10000);
  ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let seq=0;const pending=new Map();ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){pending.get(v.id)(v);pending.delete(v.id);}};
  async function evalInPage(expression){const id=++seq;const result=await new Promise(r=>{pending.set(id,r);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));});if(result.error||result.result?.exceptionDetails)throw Error('BROWSER_EVALUATION');return result.result.result.value;}
  await until(()=>evalInPage('window.testState==="done"||window.testState==="failed"'));
  const state=()=>evalInPage('(()=>{const c=document.querySelector("#receiptPdfCanvas canvas");return {label:document.querySelector("#receiptPdfPage").textContent,status:document.querySelector("#receiptPdfStatus").textContent,pixel:c?Array.from(c.getContext("2d").getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data):null};})()');
  const a=await state();assert.equal(a.label,'1 / 2',JSON.stringify(a));assert.ok(a.pixel[0]>240&&a.pixel[2]<20);assert.equal(a.status,'');
  await evalInPage('document.querySelector("#receiptPdfNext").click()');await until(async()=>((await state()).label==='2 / 2'));
  const b=await state();assert.ok(b.pixel[2]>240&&b.pixel[0]<20);
  await evalInPage('SMReceiptPdf.clear()');assert.equal((await state()).pixel,null);
  console.log('Actual Chromium PDF.js two-page canvas, colors, navigation and close: PASS');
  {const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width:400,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);assert.equal(await evalInPage('innerWidth'),400);console.log('Release QA: functional ledger/visitor/attendance/roster/match fixtures start at exact 400 CSS px');}
  await evalInPage('ledgerTest.openOther()');
  assert.equal(await evalInPage('document.getElementById("ledgerEditTitle").textContent'),'📊 収支を修正');assert.equal(await evalInPage('document.getElementById("ledgerEditDescription").textContent'),'収支の内容を修正してください。');
  const old=await evalInPage('(()=>{const a=document.getElementById("ledgerReimbursementAmount"),f=document.getElementById("ledgerEditForm");f.noValidate=false;a.value="0";a.disabled=false;const invalid=ledgerTest.inspect();ledgerTest.click();a.disabled=true;a.value="";f.noValidate=true;return invalid;})()');
  assert.equal(old.zero,'0');assert.equal(old.valid,false);assert.ok(old.invalid.includes('ledgerReimbursementAmount'));
  assert.equal((await evalInPage('ledgerTest.inspect()')).writes.length,0,'old behavior prevents submit');
  const fixed=await evalInPage('ledgerTest.inspect()');assert.equal(fixed.inactive,true);assert.equal(fixed.zero,'');assert.equal(fixed.valid,true);assert.equal(fixed.income,'100');assert.equal(fixed.expense,'0');
  await evalInPage('ledgerTest.editIncome(200)');
  // Dispatch actual browser pointer input, not a synthetic DOM click.
  const point=await evalInPage('(()=>{const b=document.getElementById("submitLedgerEdit");b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  for(const type of ['mousePressed','mouseReleased']){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Input.dispatchMouseEvent',params:{type,...point,button:'left',clickCount:1}}));});assert.ok(!response.error);
  }
  await until(async()=>((await evalInPage('ledgerTest.inspect()')).writes.length===1));
  const edit=await evalInPage('ledgerTest.inspect()');assert.equal(edit.writes[0].p,'/api/ledger/change');
  assert.equal(edit.writes[0].b.action,'edit');assert.equal(edit.writes[0].b.expectedVersion,1);assert.equal(edit.writes[0].b.income,200);assert.equal(edit.writes[0].b.expense,0);assert.equal(edit.open,false);
  await evalInPage('ledgerTest.openReimbursement()');
  const reimburse=await evalInPage('ledgerTest.inspect()');assert.equal(reimburse.inactive,false);assert.equal(reimburse.valid,true);
  await evalInPage('document.getElementById("ledgerReimbursementAmount").value="0";ledgerTest.click()');
  const invalid=await evalInPage('ledgerTest.inspect()');assert.equal(invalid.valid,false);assert.equal(invalid.writes.length,1);assert.equal(invalid.error,false);assert.equal(invalid.open,true);
  assert.equal(await evalInPage('document.activeElement.id'),'ledgerReimbursementAmount');
  assert.ok(await evalInPage('document.getElementById("ledgerReimbursementAmount").validity.rangeUnderflow'));
  assert.ok(await evalInPage('document.getElementById("ledgerReimbursementAmount").validationMessage.length>0'));
  await evalInPage('document.getElementById("ledgerReimbursementAmount").value="250";ledgerTest.click()');
  await until(async()=>((await evalInPage('ledgerTest.inspect()')).writes.length===2));
  const r=await evalInPage('ledgerTest.inspect()');assert.equal(r.writes[1].b.amount,250);assert.equal(r.writes[1].b.action,'edit');
  await evalInPage('ledgerTest.addOther();document.getElementById("ledgerEditLabel").value="架空追加"');
  assert.equal(await evalInPage('document.getElementById("ledgerEditTitle").textContent'),'📊 収支を追加');assert.equal(await evalInPage('document.getElementById("ledgerEditDescription").textContent'),'登録区分を選択して、収支の内容を入力してください。');
  const fresh=await evalInPage('ledgerTest.inspect()');assert.equal(fresh.income,'');assert.equal(fresh.expense,'');assert.equal(fresh.zero,'');
  await evalInPage('document.getElementById("ledgerEditLabel").value="";ledgerTest.click()');
  const missing=await evalInPage('ledgerTest.inspect()');assert.equal(missing.error,false);assert.equal(missing.writes.length,2);
  await evalInPage('SMStageUX.showError(Object.assign(Error("架空入力不備"),{formField:"ledgerEditLabel"}))');
  assert.equal(await evalInPage('document.getElementById("ledgerEditLabel-input-error").textContent'),'架空入力不備');
  assert.equal(await evalInPage('document.getElementById("stageErrorDialog").open'),false);
  assert.equal(await evalInPage('document.activeElement.id'),'ledgerEditLabel');
  assert.ok(await evalInPage('document.getElementById("ledgerEditLabel").validity.valueMissing'));
  await evalInPage('document.getElementById("ledgerEditLabel").value="架空追加";ledgerTest.click()');
  const blank=await evalInPage('ledgerTest.inspect()');assert.equal(blank.writes.length,2);assert.equal(blank.error,false);assert.equal(blank.open,true);
  assert.equal(await evalInPage('document.activeElement.id'),'ledgerEditExpense');
  assert.equal(await evalInPage('document.getElementById("ledgerEditExpense").validationMessage'),'集金額または支出額を1円以上入力してください');
  await evalInPage('ledgerTest.editIncome(100);ledgerTest.click()');
  await until(async()=>((await evalInPage('ledgerTest.inspect()')).writes.length===3));
  assert.equal((await evalInPage('ledgerTest.inspect()')).writes[2].b.action,'add');
  const placeholders=await evalInPage('(["ledgerEditIncome","ledgerEditExpense","ledgerReimbursementAmount","reimbursementAmount"].map(id=>document.getElementById(id).placeholder))');assert.deepEqual(placeholders,['0','0','0','0']);
  console.log('Actual Chromium ledger form: pointer submit, field-local native validation/no popup/no write, correction, blank defaults and saved edit values PASS');
  await evalInPage('location.href="/visitor-test";true');
  await until(async()=>{try{return await evalInPage('!!window.visitorTest&&!document.getElementById("visitorContent").hidden');}catch{return false;}});
  assert.equal(await evalInPage('document.querySelectorAll("#visitorMineCards article").length'),1);
  assert.equal(await evalInPage('getComputedStyle(document.getElementById("visitorMineCards")).maxHeight'),'none');
  assert.equal(await evalInPage('getComputedStyle(document.getElementById("visitorMineCards")).overflowY'),'visible');
  assert.equal(await evalInPage('document.querySelectorAll("#visitorMineCards .participant-card-memo").length'),0);
  assert.equal(await evalInPage('getComputedStyle(document.querySelector("#visitorMineCards .participant-btn-edit")).backgroundColor'),'rgb(25, 118, 210)');
  assert.equal(await evalInPage('document.getElementById("visitorPageRefresh")===null&&document.querySelectorAll("#visitorMineRefresh").length===1'),true);
  assert.equal(await evalInPage('document.getElementById("visitorName").placeholder'), '全力太郎');
  assert.equal(await evalInPage('document.getElementById("visitorKana").placeholder'), 'ゼンリョクタロウ');
  assert.equal(await evalInPage('document.getElementById("visitorMemo").placeholder'), '経験有無、連絡経路など');
  await evalInPage('document.getElementById("visitorNewFormSection").open=true;document.getElementById("visitorName").value="架空申請";document.getElementById("visitorKana").value="ひらがな";document.getElementById("visitorSubmit").click()');
  await until(()=>evalInPage('document.getElementById("visitorKana").validity.customError&&document.activeElement.id==="visitorKana"'));
  assert.match(await evalInPage('document.getElementById("visitorKana").validationMessage'),/カタカナ/);
  assert.equal(await evalInPage('!document.getElementById("visitorKana-input-error")&&!document.getElementById("stageErrorDialog").open'),true);
  assert.equal(await evalInPage('!document.getElementById("visitorConfirmDialog").open&&visitorTest.calls.every(x=>x[0]!=="/api/visitor/request")'),true);
  await evalInPage('(()=>{const f=document.getElementById("visitorKana");f.value="ｶｸｳ";f.dispatchEvent(new Event("input",{bubbles:true}));})()');
  assert.equal(await evalInPage('document.getElementById("visitorKana").validity.valid'),true);
  await evalInPage('document.getElementById("visitorNewFormSection").open=true;document.getElementById("visitorName").value="架空申請";document.getElementById("visitorSubmit").click()');
  assert.equal(await evalInPage('document.getElementById("visitorConfirmDialog").open'),true);
  assert.equal(await evalInPage('document.getElementById("visitorRequestNote").maxLength'),500);
  assert.equal(await evalInPage('document.getElementById("visitorPractice").selectedOptions[0].textContent'),'2099/12/31(木)09:00～12:00@架空体育館');
  await evalInPage('document.getElementById("visitorRequestNote").value="あ".repeat(501);document.getElementById("visitorConfirmSave").click()');
  assert.equal(await evalInPage('document.getElementById("visitorRequestNote").validity.customError&&document.getElementById("visitorConfirmDialog").open&&visitorTest.calls.every(x=>x[0]!=="/api/visitor/request")'),true);
  await evalInPage('document.getElementById("visitorRequestNote").value="初参加の連絡";document.getElementById("visitorConfirmSave").click()');
  await until(()=>evalInPage('document.querySelectorAll("#visitorMineCards article").length===2&&!SMStageUX.isBusy()'));
  assert.equal(await evalInPage('visitorTest.calls.find(x=>x[0]==="/api/visitor/request")[1].contactNote'),'初参加の連絡');
  assert.match(await evalInPage('document.getElementById("visitorMineCards").textContent'),/申請時の連絡事項：初参加の連絡/);
  await evalInPage('document.querySelector("#visitorMineCards article .participant-btn-edit").click()');
  assert.equal(await evalInPage('document.getElementById("visitorMineEditDialog").open'),true);
  assert.equal(await evalInPage('!document.getElementById("visitorMineEditDialog").textContent.includes("出欠は参加者一覧と同様に変更できます。")'),true);
  await evalInPage('document.getElementById("visitorMineEditKana").value="ひらがな";document.getElementById("visitorMineEditSave").click()');
  await until(()=>evalInPage('document.getElementById("visitorMineEditKana").validity.customError&&document.activeElement.id==="visitorMineEditKana"'));
  assert.equal(await evalInPage('!document.getElementById("visitorMineEditKana-input-error")&&!document.getElementById("stageErrorDialog").open&&visitorTest.calls.every(x=>x[0]!=="/api/visitor/modify")'),true);
  await evalInPage('(()=>{const f=document.getElementById("visitorMineEditKana");f.value="";f.dispatchEvent(new Event("input",{bubbles:true}));})()');
  assert.equal(await evalInPage('document.getElementById("visitorMineEditKana").validity.valid'),true);
  await evalInPage('document.getElementById("visitorMineEditMemo").value="架空修正";document.getElementById("visitorMineEditSave").click()');
  await until(()=>evalInPage('document.getElementById("visitorMineCards").textContent.includes("架空修正")&&!SMStageUX.isBusy()'));
  await evalInPage('[...document.querySelectorAll("#visitorMineCards article")].find(a=>a.textContent.includes("架空申請")).querySelector(".participant-btn-edit").click()');
  assert.equal(await evalInPage('document.getElementById("visitorMineEditDialog").open&&document.getElementById("visitorMineEditAttendance").disabled'),true);
  await evalInPage('document.getElementById("visitorMineEditMemo").value="承認前修正";document.getElementById("visitorMineEditSave").click()');
  await until(()=>evalInPage('document.getElementById("visitorMineCards").textContent.includes("承認前修正")&&!SMStageUX.isBusy()'));
  await evalInPage('[...document.querySelectorAll("#visitorMineCards .participant-btn-delete")].find(b=>!b.disabled).click()');
  assert.equal(await evalInPage('document.getElementById("visitorMineDeleteDialog").open'),true);
  await evalInPage('document.getElementById("visitorMineDeleteSave").click()');
  await until(()=>evalInPage('document.querySelectorAll("#visitorMineCards article").length===1&&!SMStageUX.isBusy()'));
  const calls=await evalInPage('visitorTest.calls');
  assert.deepEqual(calls.filter(x=>x[0]==='/api/visitor/modify').map(x=>x[1].action),['edit','edit','delete']);
  assert.ok(calls.every(x=>['/api/session','/api/visitor/practices','/api/visitor/mine','/api/visitor/request','/api/visitor/modify'].includes(x[0])));
  await evalInPage('document.getElementById("visitorClose").click()');
  assert.equal(await evalInPage('visitorTest.closed&&document.getElementById("visitorContent").hidden'),true);
  console.log('Actual Chromium standalone visitor: shared owner list, application, approved edit, pending delete, restricted calls and LINE close PASS');
  await evalInPage('location.href="/visitor-admin-test";true');
  await until(async()=>{try{return await evalInPage('window.visitorAdminReady===true');}catch{return false;}});
  assert.equal(await evalInPage('(()=>{const card=(id)=>[...document.querySelectorAll("#"+id+" article")].find(a=>a.textContent.includes("架空管理対象"));const a=card("visitorMineCards"),b=card("visitorAdminCards");return a.querySelector(".participant-card-title").outerHTML===b.querySelector(".participant-card-title").outerHTML&&a.querySelector(".participant-card-info").outerHTML===b.querySelector(".participant-card-info").outerHTML&&b.textContent.includes("氏名カナ：カクウ")&&b.textContent.includes("備考あり")&&b.textContent.includes("承認待ち")})()'),true);
  assert.equal(await evalInPage('getComputedStyle([...document.querySelectorAll("#visitorAdminCards article")].find(a=>a.textContent.includes("架空管理対象")).querySelector(".participant-btn-edit")).backgroundColor'),'rgb(25, 118, 210)');
  await evalInPage('[...document.querySelectorAll("#visitorAdminCards article")].find(a=>a.textContent.includes("架空管理対象")).querySelector(".participant-btn-edit").click()');
  assert.equal(await evalInPage('document.getElementById("visitorMineEditDialog").open&&document.getElementById("visitorMineEditAttendance").disabled'),true);
  await evalInPage('document.getElementById("visitorMineEditKana").value="漢字";document.getElementById("visitorMineEditSave").click()');
  await until(()=>evalInPage('document.getElementById("visitorMineEditKana").validity.customError&&document.activeElement.id==="visitorMineEditKana"'));
  assert.equal(await evalInPage('visitorTest.calls.every(x=>x[0]!=="/api/visitor/modify")&&!document.getElementById("stageErrorDialog").open'),true);
  await evalInPage('(()=>{const f=document.getElementById("visitorMineEditKana");f.value="カクウ";f.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await evalInPage('document.getElementById("visitorMineEditMemo").value="管理者修正";document.getElementById("visitorMineEditSave").click()');
  await until(()=>evalInPage('document.getElementById("visitorAdminCards").textContent.includes("管理者修正")&&!SMStageUX.isBusy()'));
  assert.equal(await evalInPage('visitorTest.calls.find(x=>x[0]==="/api/visitor/modify")[1].action'),'adminEdit');
  await evalInPage('[...document.querySelectorAll("#visitorAdminCards article")].find(a=>a.textContent.includes("架空管理対象")).querySelector("button.btn-green").click()');
  assert.equal(await evalInPage('document.getElementById("visitorDecisionDialog").open'),true);
  await evalInPage('document.getElementById("visitorDecisionNote").value="受付でお待ちください";document.getElementById("visitorDecisionConfirm").click()');
  await until(()=>evalInPage('document.getElementById("visitorAdminStatus").textContent.includes("LINE通知")&&!SMStageUX.isBusy()'));
  assert.equal(await evalInPage('visitorTest.calls.find(x=>x[0]==="/api/visitor/decide")[1].contactNote'),'受付でお待ちください');
  assert.equal(await evalInPage('document.getElementById("visitorAdminCards").textContent.includes("受付でお待ちください")'),true);
  console.log('Actual Chromium shared visitor cards, blue edit, optional kana, admin edit and review contact note PASS');
  await evalInPage('location.href="/standalone-admin-test";true');
  await until(async()=>{try{return await evalInPage('document.querySelectorAll("#visitorAdminCards article").length===14&&!document.getElementById("visitorAdminRefresh").disabled');}catch{return false;}});
  const adminLayout=await evalInPage('(()=>{const m=document.getElementById("visitorAdminDialog"),l=document.getElementById("visitorAdminCards");return {mainMax:getComputedStyle(m).maxHeight,listMax:getComputedStyle(l).maxHeight,listOverflow:getComputedStyle(l).overflowY,listHeight:l.clientHeight,scrollHeight:l.scrollHeight,viewport:innerHeight,documentHeight:document.scrollingElement.scrollHeight}})()');
  assert.equal(adminLayout.mainMax,'none');assert.equal(adminLayout.listMax,'none');assert.equal(adminLayout.listOverflow,'visible');assert.ok(adminLayout.listHeight>=adminLayout.scrollHeight-1);assert.ok(adminLayout.documentHeight>adminLayout.viewport);
  await evalInPage('document.querySelector("#visitorAdminCards article:last-child").scrollIntoView({block:"end"});true');
  assert.equal(await evalInPage('(()=>{const a=document.querySelector("#visitorAdminCards article:last-child").getBoundingClientRect();return a.bottom<=innerHeight+1&&a.top>=0})()'),true);
  await evalInPage('document.getElementById("visitorAdminRefresh").click()');
  await until(()=>evalInPage('!document.getElementById("visitorAdminRefresh").disabled&&document.querySelectorAll("#visitorAdminCards article").length===14'));
  assert.equal(await evalInPage('visitorTest.calls.filter(x=>x[0]==="/api/visitor/admin-list").length'),2);
  await evalInPage('visitorTest.setConfirmed();document.getElementById("visitorAdminRefresh").click()');
  await until(()=>evalInPage('!document.getElementById("visitorAdminRefresh").disabled&&[...document.getElementById("visitorAdminPractice").options].some(x=>x.value==="PR-confirmed-past")'));
  const selectConfirmed=async id=>{await evalInPage('(()=>{const s=document.getElementById("visitorAdminPractice");s.value='+JSON.stringify(id)+';s.dispatchEvent(new Event("change",{bubbles:true}));})()');};
  await selectConfirmed("PR-confirmed-today");
  await evalInPage('document.querySelector("#visitorAdminCards article button.btn-green").click()');
  await until(()=>evalInPage('document.getElementById("visitorDecisionDialog").open'));
  await evalInPage('document.getElementById("visitorDecisionConfirm").click()');
  await until(()=>evalInPage('document.getElementById("stageErrorDialog").open'));
  assert.match(await evalInPage('document.getElementById("stageErrorMessage").textContent'),/収支は確定済み/);
  await evalInPage('new Promise(resolve=>{const d=document.getElementById("stageErrorDialog");d.addEventListener("close",()=>resolve(true),{once:true});document.getElementById("stageErrorOkay").click();})');
  await until(()=>evalInPage('!SMStageUX.isBusy()&&!document.getElementById("stageErrorDialog").open'));
  await selectConfirmed("PR-confirmed-past");
  const reviewButtons=await evalInPage('(()=>{const cards=[...document.querySelectorAll("#visitorAdminCards article")],pending=cards.find(x=>x.textContent.includes("架空過去未承認")),approved=cards.find(x=>x.textContent.includes("架空過去承認済"));return {approve:pending.querySelector("button.btn-green").disabled,reject:pending.querySelector("button.btn-danger").disabled,approvedReject:approved.querySelector("button.btn-danger").disabled};})()');
  assert.deepEqual(reviewButtons,{approve:true,reject:false,approvedReject:true});
  await evalInPage('[...document.querySelectorAll("#visitorAdminCards article")].find(x=>x.textContent.includes("架空過去未承認")).querySelector("button.btn-danger").click()');
  await until(()=>evalInPage('document.getElementById("visitorDecisionDialog").open'));
  assert.match(await evalInPage('document.getElementById("visitorDecisionText").textContent'),/収支・参加者一覧は変更されません/);
  await evalInPage('document.getElementById("visitorDecisionConfirm").click()');
  await until(()=>evalInPage('document.getElementById("stageErrorDialog").open||(!SMStageUX.isBusy()&&document.getElementById("visitorAdminStatus").textContent.includes("審査結果"))'));
  const confirmedResult=await evalInPage('({error:document.getElementById("stageErrorDialog").open?document.getElementById("stageErrorMessage").textContent:null,status:document.getElementById("visitorAdminStatus").textContent,options:[...document.getElementById("visitorAdminPractice").options].map(x=>x.value),requests:visitorTest.calls.filter(x=>x[0]==="/api/visitor/decide").map(x=>({action:x[1].action,requestId:x[1].requestId}))})');
  assert.equal(confirmedResult.error,null,JSON.stringify(confirmedResult));
  assert.ok(!confirmedResult.options.includes("PR-confirmed-past"),JSON.stringify(confirmedResult));
  assert.equal(await evalInPage('visitorTest.calls.filter(x=>x[0]==="/api/visitor/decide"&&x[1].action==="reject"&&x[1].requestId==="VR-confirmed-past").length'),1);
  console.log('Standalone confirmed visitor: approval reason dialog, past pending-only rejection and option removal PASS');
  await evalInPage('document.getElementById("visitorAdminPageClose").click()');assert.equal(await evalInPage('visitorTest.closed'),true);
  console.log('Actual Chromium independent visitor admin: no dialog height cap, document scrolling to last card, refresh and close PASS');
  await evalInPage('location.href="/attendance-test";true');
  await until(async()=>{try{return await evalInPage('!!window.attendanceTest&&document.querySelectorAll(".attendance-card").length===2&&!document.getElementById("attendanceForm").hidden');}catch{return false;}});
  assert.equal(await evalInPage('document.getElementById("attendanceSummary").textContent'),'📊 回答状況　1/2件回答済み');
  assert.equal(await evalInPage('document.getElementById("attendanceUrgent").hidden'),false);assert.equal(await evalInPage('document.getElementById("attendanceUrgent").textContent'),'開催日まで3日以内の未回答が1件あります。');
  assert.match(await evalInPage('document.querySelector(".attendance-time").textContent'),/9:00～13:00\(4h\)/);
  const refreshLayout=await evalInPage('(()=>{const n=document.getElementById("attendanceClose"),b=document.getElementById("attendanceReload"),row=n.parentElement,r=row.getBoundingClientRect(),a=n.getBoundingClientRect(),c=b.getBoundingClientRect();return {sameRow:row===b.parentElement,display:getComputedStyle(row).display,dy:Math.abs((a.top+a.bottom-c.top-c.bottom)/2),right:Math.abs(r.right-a.right),ordered:c.right<=a.left+1,type:b.type,enabled:!b.disabled}})()');
  assert.equal(refreshLayout.sameRow,true);assert.equal(refreshLayout.display,'flex');assert.ok(refreshLayout.dy<=2);assert.ok(refreshLayout.right<=2);assert.equal(refreshLayout.ordered,true);assert.equal(refreshLayout.type,'button');assert.equal(refreshLayout.enabled,true);
  await evalInPage('document.getElementById("attendanceReload").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.querySelectorAll(".attendance-card").length===2'));
  assert.equal(await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/attendance/mine").length'),2);
  assert.equal(await evalInPage('document.getElementById("attendanceEditor").hidden'),true);
  await until(()=>evalInPage('!document.querySelector(".attendance-card-header").disabled'));
  await evalInPage('document.querySelector(".attendance-card-header").click()');
  assert.deepEqual(await evalInPage('[...document.querySelectorAll(".attendance-choice")].map(b=>b.id)'),['attendanceAttend','attendanceMaybe','attendanceAbsent']);
  const attendanceLayout=await evalInPage('(()=>{const b=document.getElementById("attendanceAttend"),e=document.getElementById("attendanceEditor"),h=document.querySelector(".attendance-card-header");return {height:b.getBoundingClientRect().height,minHeight:getComputedStyle(b).minHeight,display:getComputedStyle(b).display,editorHidden:e.hidden,editorDisplay:getComputedStyle(e).display,headerDisabled:h.disabled,headerExpanded:h.getAttribute("aria-expanded"),css:[...document.styleSheets].map(x=>x.href)}})()');assert.ok(attendanceLayout.height>=60,JSON.stringify(attendanceLayout));
  assert.equal(await evalInPage('document.getElementById("attendanceEditor").closest(".attendance-card").classList.contains("is-open")'),true);
  const cardBorder=()=>evalInPage('getComputedStyle(document.querySelector(".attendance-card.is-open")).borderTopColor');
  assert.equal(await cardBorder(),'rgb(220, 229, 238)');
  const before=await evalInPage('attendanceTest.calls.length');
  assert.deepEqual(await evalInPage('[...document.querySelectorAll(".attendance-choice")].map(b=>b.getAttribute("aria-pressed"))'),['false','false','false']);
  assert.equal(await evalInPage('document.getElementById("attendanceSave").disabled'),true);
  await evalInPage('document.getElementById("attendanceSave").click();document.getElementById("attendanceForm").dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}))');
  assert.equal(await evalInPage('attendanceTest.calls.length'),before);
  await evalInPage('document.getElementById("attendanceAttend").click()');assert.equal(await evalInPage('document.getElementById("attendanceSave").disabled'),false);
  const choiceColors=async id=>evalInPage('(()=>{const s=getComputedStyle(document.getElementById('+JSON.stringify(id)+'));return [s.color,s.backgroundColor,s.borderTopColor]})()');
  assert.deepEqual(await choiceColors('attendanceAttend'),['rgb(34, 102, 50)','rgb(229, 244, 232)','rgb(46, 125, 50)']);assert.equal(await cardBorder(),'rgb(46, 125, 50)');
  await evalInPage('document.getElementById("attendanceAbsent").click()');
  assert.deepEqual(await choiceColors('attendanceAbsent'),['rgb(163, 36, 36)','rgb(252, 232, 232)','rgb(198, 40, 40)']);assert.equal(await cardBorder(),'rgb(198, 40, 40)');
  assert.deepEqual(await choiceColors('attendanceAttend'),['rgb(89, 107, 123)','rgb(255, 255, 255)','rgb(220, 227, 235)']);
  assert.equal(await evalInPage('getComputedStyle(document.querySelector(".attendance-badge.absent")).color'),'rgb(163, 36, 36)');
  assert.equal(await evalInPage('getComputedStyle(document.querySelector(".attendance-badge.unanswered")).color'),'rgb(89, 107, 123)');
  await evalInPage('document.getElementById("attendanceCancel").click();document.querySelector(".attendance-card-header").click()');assert.equal(await cardBorder(),'rgb(220, 229, 238)');
  assert.deepEqual(await evalInPage('[...document.querySelectorAll(".attendance-choice")].map(b=>b.getAttribute("aria-pressed"))'),['false','false','false']);
  assert.equal(await evalInPage('document.getElementById("attendanceSave").disabled'),true);
  await evalInPage('document.getElementById("attendanceAttend").click();document.getElementById("attendanceCategory").value="student";document.getElementById("attendanceMaybe").click();document.getElementById("attendanceMemo").value="予定確認中"');
  assert.deepEqual(await choiceColors('attendanceMaybe'),['rgb(18, 88, 158)','rgb(230, 241, 252)','rgb(25, 118, 210)']);assert.equal(await cardBorder(),'rgb(25, 118, 210)');
  assert.equal(await evalInPage('attendanceTest.calls.length'),before);
  assert.equal(await evalInPage('document.getElementById("attendanceMaybe").getAttribute("aria-pressed")'),'true');
  assert.equal(await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/participant/view").length'),0);
  const nameRowLayout=await evalInPage('(()=>{const a=document.getElementById("attendanceParticipants"),n=document.getElementById("attendanceName"),r=n.parentElement,b=document.getElementById("attendanceClose"),ar=a.getBoundingClientRect(),nr=n.getBoundingClientRect(),rr=r.getBoundingClientRect(),s=getComputedStyle(b);return {sameRow:a.parentElement===r,ordered:n.nextElementSibling===a&&nr.right<=ar.left+1,right:Math.abs(ar.right-rr.right),dy:Math.abs((ar.top+ar.bottom-nr.top-nr.bottom)/2),closeEnabled:!b.disabled,closeOpacity:s.opacity,closeBorder:s.borderTopColor}})()');
  assert.equal(nameRowLayout.sameRow,true);assert.equal(nameRowLayout.ordered,true);assert.ok(nameRowLayout.right<=2,JSON.stringify(nameRowLayout));assert.ok(nameRowLayout.dy<=2,JSON.stringify(nameRowLayout));assert.equal(nameRowLayout.closeEnabled,true);assert.equal(nameRowLayout.closeOpacity,'1');assert.equal(nameRowLayout.closeBorder,'rgb(170, 200, 220)');
  const calendarStart=await evalInPage('attendanceTest.calls.length');
  await evalInPage('document.getElementById("attendanceCalendarToggle").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.querySelectorAll(".attendance-calendar-card").length===3'));
  assert.equal(await evalInPage('document.getElementById("attendanceSummary").textContent'),'📅 日程確認');
  assert.equal(await evalInPage('document.querySelector(".registration-description").textContent'),'日程を選択をして、参加予定を連絡してください。');
  assert.equal(await evalInPage('(()=>{const p=document.getElementById("attendanceProgress"),u=document.getElementById("attendanceUrgent"),m=document.getElementById("attendanceUndecided"),c=document.querySelector(".attendance-calendar-card.is-ended");return p.hidden&&u.hidden&&m.hidden&&c.textContent.includes("終了")&&getComputedStyle(c).backgroundColor==="rgb(233, 238, 242)"&&!c.querySelector(".attendance-calendar-link")&&[...document.querySelectorAll(".attendance-calendar-card:not(.is-ended)")].every(card=>!!card.querySelector("a.attendance-calendar-link[href]"))&&document.querySelectorAll(".attendance-calendar-link").length===document.querySelectorAll(".attendance-calendar-card:not(.is-ended)").length&&document.getElementById("attendanceEditor").hidden})()'),true);
  assert.equal(await evalInPage('document.querySelector(".attendance-calendar-link").textContent'),"📅 Googleカレンダー連携");
  assert.equal(await evalInPage('document.querySelectorAll("#attendanceCalendarSettings,#attendanceCalendarRemember,#attendanceCalendarApply,#attendanceCalendarExternal,.attendance-calendar-providers").length'),0);
  assert.equal(await evalInPage('attendanceTest.sdkInit===undefined&&attendanceTest.calendarOpened===undefined'),true);
  for(const width of [320,360,400]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   assert.equal(await evalInPage('(()=>{const cards=[...document.querySelectorAll(".attendance-calendar-card:not(.is-ended)")];return cards.length>0&&cards.every(c=>{const row=c.lastElementChild,b=row.querySelector("a.attendance-calendar-link"),r=row.getBoundingClientRect(),x=b.getBoundingClientRect();return x.width>0&&x.left>=r.left-1&&x.right<=r.right+1&&b.scrollWidth<=b.clientWidth+1&&r.right<=innerWidth+1;})})()'),true,'Google calendar button fits '+width+'px');
  }
  // Exercise the real anchor click and intercept only at document bubble, so
  // no Google account, external network, or actual calendar registration is used.
  await evalInPage('localStorage.setItem("zs-attendance-calendar-provider-v1","galaxy");window.calendarOldLink=document.querySelector(".attendance-calendar-link");document.addEventListener("click",e=>{if(e.target===calendarOldLink){attendanceTest.calendarNative={allowed:!e.defaultPrevented,url:e.target.href,target:e.target.target,rel:e.target.rel,referrer:e.target.referrerPolicy};e.preventDefault()}},{once:true});calendarOldLink.click()');
  assert.equal(await evalInPage('attendanceTest.calendarNative.allowed&&attendanceTest.calendarNative.target==="_blank"&&attendanceTest.calendarNative.rel==="noopener noreferrer"&&attendanceTest.calendarNative.referrer==="no-referrer"&&attendanceTest.calendarNative.url.startsWith("https://calendar.google.com/calendar/render?")'),true);
  assert.equal(await evalInPage('localStorage.getItem("zs-attendance-calendar-provider-v1")'),"galaxy");
  await evalInPage('localStorage.removeItem("zs-attendance-calendar-provider-v1")');
  assert.equal(await evalInPage('attendanceTest.sdkInit===undefined&&attendanceTest.calendarOpened===undefined'),true);
  assert.equal(await evalInPage('attendanceTest.calls.length'),calendarStart+1);
  assert.equal(await evalInPage('document.getElementById("attendanceCalendarMonth").value'),'2099-12');assert.equal(await evalInPage('document.getElementById("attendanceCalendarPrev").disabled'),true);
  await evalInPage('document.getElementById("attendanceCalendarNext").click()');assert.equal(await evalInPage('!calendarOldLink.hasAttribute("href")&&calendarOldLink.getAttribute("aria-disabled")==="true"'),true);assert.equal(await evalInPage('document.getElementById("attendanceCalendarMonth").value'),'2100-01');assert.match(await evalInPage('document.getElementById("attendanceCards").textContent'),/ありません/);
  await evalInPage('document.getElementById("attendanceCalendarNext").click()');assert.equal(await evalInPage('document.getElementById("attendanceCalendarMonth").value'),'2100-02');assert.equal(await evalInPage('document.getElementById("attendanceCalendarNext").disabled'),true);
  await evalInPage('document.getElementById("attendanceCalendarMonth").value="2099-12";document.getElementById("attendanceCalendarMonth").dispatchEvent(new Event("change"))');assert.equal(await evalInPage('document.querySelectorAll(".attendance-calendar-card").length'),3);
  assert.equal(await evalInPage('attendanceTest.calls.length'),calendarStart+1);
  await evalInPage('document.getElementById("attendanceCalendarMonth").value="2100-02";document.getElementById("attendanceCalendarMonth").dispatchEvent(new Event("change"));document.getElementById("attendanceReload").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled'));assert.equal(await evalInPage('document.getElementById("attendanceCalendarMonth").value'),'2100-02');
  await evalInPage('attendanceTest.failCalendar=true;document.getElementById("attendanceReload").click()');await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.getElementById("attendanceStatus").textContent.includes("取得できませんでした")'));
  assert.equal(await evalInPage('document.getElementById("attendanceCards").children.length'),0);assert.equal(await evalInPage('document.getElementById("attendanceCalendarToggle").disabled'),false);
  await evalInPage('attendanceTest.failCalendar=false;document.getElementById("attendanceReload").click()');await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.querySelectorAll(".attendance-calendar-card").length===1'));
  await evalInPage('document.getElementById("attendanceCalendarToggle").click()');
  assert.equal(await evalInPage('document.getElementById("attendanceSummary").textContent'),'📊 回答状況　1/2件回答済み');assert.equal(await evalInPage('document.getElementById("attendanceMemo").value'),'予定確認中');assert.equal(await evalInPage('document.getElementById("attendanceMaybe").getAttribute("aria-pressed")'),'true');
  assert.equal(await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/attendance/submit").length'),0);
  console.log('Actual Chromium attendance calendar: name row, close contrast, month edges, empty month, read-only ended card, local navigation, refresh error, preserved draft PASS');
  await evalInPage('document.getElementById("attendanceParticipants").click()');
  await until(()=>evalInPage('!document.getElementById("participantViewShell").hidden&&document.getElementById("participantViewCards").textContent.includes("架空参加者")'));
  assert.equal(await evalInPage('document.getElementById("attendancePageShell").hidden'),true);
  // The embedded viewer is an independent screen, not the attendance h1.
  const embeddedHeading=await evalInPage('(()=>{const h=document.querySelector("#participantViewShell header h1"),s=getComputedStyle(h),before=getComputedStyle(h,"::before"),after=getComputedStyle(h,"::after");return {icon:h.dataset.skyIcon,legacy:h.querySelectorAll(".sky-legacy-symbol").length,color:s.color,style:s.fontStyle,weight:Number(s.fontWeight),font:s.fontSize,sprite:before.backgroundImage.includes("sky-premium-icons.webp"),speed:after.content!=="none"&&after.backgroundImage!=="none"};})()');
  assert.ok(embeddedHeading.icon==='participants'&&embeddedHeading.legacy===1&&embeddedHeading.color==='rgb(18, 84, 132)'&&embeddedHeading.style==='italic'&&embeddedHeading.weight>=700&&embeddedHeading.font==='20px'&&embeddedHeading.sprite&&embeddedHeading.speed,JSON.stringify(embeddedHeading));
  assert.equal(await evalInPage('(()=>{const a=getComputedStyle(document.getElementById("attendanceClose")),b=getComputedStyle(document.getElementById("participantViewClose"));return ["color","backgroundImage","borderTopColor","borderRadius","boxShadow"].every(k=>a[k]===b[k])})()'),true,'attendance close must use the same visual style as participant close');
   assert.equal(await evalInPage('Array.from(document.querySelectorAll("#participantViewTabs button")).map(b=>b.firstChild.textContent).join(",")'),'全件,参加,未定,欠席');
   assert.equal(await evalInPage('document.querySelector("#participantViewTabs button[aria-pressed=true]").firstChild.textContent'),'参加');
   assert.equal(await evalInPage('document.querySelectorAll("#participantViewCards .participant-card-item").length'),1);
   assert.equal(await evalInPage('(()=>{const bs=document.querySelectorAll("#participantViewTabs button");return getComputedStyle(bs[1]).color==="rgb(255, 255, 255)"&&getComputedStyle(bs[1]).backgroundImage!==getComputedStyle(bs[0]).backgroundImage})()'),true);
   const rosterCalls=await evalInPage('attendanceTest.calls.length');
   await evalInPage('document.querySelectorAll("#participantViewTabs button")[2].click()');
   assert.equal(await evalInPage('document.getElementById("participantViewCards").textContent.includes("架空未定者")'),true);
   assert.equal(await evalInPage('attendanceTest.calls.length'),rosterCalls);
  await evalInPage('document.getElementById("participantViewPractice").value="PR-fictional-two";document.getElementById("participantViewPractice").dispatchEvent(new Event("change"))');
  await until(()=>evalInPage('!document.getElementById("participantViewRefresh").disabled&&attendanceTest.calls.filter(x=>x[0]==="/api/participant/view").length===2'));
   assert.equal(await evalInPage('document.querySelector("#participantViewTabs button[aria-pressed=true]").firstChild.textContent'),'参加');
   await evalInPage('document.querySelectorAll("#participantViewTabs button")[3].click();document.getElementById("participantViewRefresh").click()');
   await until(()=>evalInPage('!document.getElementById("participantViewRefresh").disabled&&document.getElementById("participantViewCards").textContent.includes("架空欠席者")'));
   assert.equal(await evalInPage('document.querySelector("#participantViewTabs button[aria-pressed=true]").firstChild.textContent'),'欠席');
  await evalInPage('document.getElementById("participantViewClose").click()');
  assert.equal(await evalInPage('!document.getElementById("attendancePageShell").hidden&&document.getElementById("participantViewShell").hidden&&!attendanceTest.closed&&document.getElementById("participantViewCards").textContent===""'),true);
  assert.equal(await evalInPage('document.getElementById("attendanceMemo").value'),'予定確認中');
  assert.equal(await evalInPage('document.getElementById("attendanceMaybe").getAttribute("aria-pressed")'),'true');
  assert.equal(await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/attendance/submit").length'),0);
  await evalInPage('attendanceTest.holdRoster=true;document.getElementById("attendanceParticipants").click()');
  await until(()=>evalInPage('typeof attendanceTest.releaseRoster==="function"'));
  await evalInPage('document.getElementById("participantViewClose").click();attendanceTest.holdRoster=false;attendanceTest.releaseRoster()');
  assert.equal(await evalInPage('document.getElementById("participantViewShell").hidden&&document.getElementById("participantViewCards").textContent===""'),true);
  await evalInPage('document.getElementById("attendanceParticipants").click()');
  await until(()=>evalInPage('document.getElementById("participantViewCards").textContent.includes("架空参加者")'));
  await evalInPage('document.getElementById("participantViewClose").click()');
  assert.equal(await evalInPage('!attendanceTest.closed&&document.getElementById("attendanceMemo").value==="予定確認中"'),true);
  console.log('Attendance embedded read-only roster: same LIFF, date change, close to preserved draft, delayed response discarded, no writes PASS');
  const preSave=await evalInPage('(()=>{const b=document.getElementById("attendanceSave"),f=document.getElementById("attendanceForm");window.attendanceSubmitEvents=0;window.attendanceScriptErrors=[];window.addEventListener("error",e=>attendanceScriptErrors.push(e.message));window.addEventListener("unhandledrejection",e=>attendanceScriptErrors.push(String(e.reason)));f.addEventListener("submit",()=>attendanceSubmitEvents++);return {disabled:b.disabled,type:b.type,form:b.form?.id,valid:f.checkValidity(),secure:isSecureContext,uuid:typeof crypto.randomUUID,invalid:[...f.querySelectorAll(":invalid")].map(x=>x.id)}})()');
  await evalInPage('document.getElementById("attendanceSave").click()');
  try{await until(()=>evalInPage('document.getElementById("attendanceSummary").textContent.includes("2/2件回答済み")&&document.getElementById("attendanceEditor").hidden'),3000);}catch(e){
   const result=await evalInPage('({calls:attendanceTest.calls,summary:document.getElementById("attendanceSummary").textContent,status:document.getElementById("attendanceStatus").textContent,editorHidden:document.getElementById("attendanceEditor").hidden,submitEvents:attendanceSubmitEvents,errors:attendanceScriptErrors})');
   assert.fail(JSON.stringify({preSave,result}));
  }
  assert.equal(await evalInPage('document.getElementById("attendanceUndecided").textContent'),'未定が1件あります。開催日当日に欠席に変更されます。');
  assert.equal(await evalInPage('getComputedStyle(document.querySelector(".attendance-badge.undecided")).color'),'rgb(18, 88, 158)');
  assert.equal(await evalInPage('getComputedStyle(document.getElementById("attendanceUndecided")).color'),'rgb(116, 82, 23)');
  assert.equal(await evalInPage('getComputedStyle(document.getElementById("attendanceUrgent")).color'),await evalInPage('getComputedStyle(document.getElementById("attendanceUndecided")).color'));
  assert.equal(await evalInPage('(()=>{const u=document.getElementById("attendanceUrgent"),p=document.getElementById("attendanceProgress"),m=document.getElementById("attendanceUndecided");return p.nextElementSibling===u&&u.nextElementSibling===m&&getComputedStyle(m,"::before").content.includes("⚠️")})()'),true);
  console.log('Actual Chromium attendance colors: green attend, blue undecided, red absent, neutral unanswered, yellow deadline warning PASS');
  assert.equal(await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/attendance/submit")[0][1].attendanceStatus'),'undecided');assert.equal(await evalInPage('Object.hasOwn(attendanceTest.calls.filter(x=>x[0]==="/api/attendance/submit")[0][1],"category")'),false);
  await evalInPage('document.querySelector(".attendance-card-header").click()');
  assert.equal(await evalInPage('document.getElementById("attendanceMemo").value'),'予定確認中');assert.equal(await evalInPage('document.getElementById("attendanceCategory").value'),'');assert.equal(await evalInPage('document.getElementById("attendanceCategory").disabled'),true);
  assert.equal(await evalInPage('document.getElementById("attendanceMaybe").getAttribute("aria-pressed")'),'true');
  await evalInPage('document.getElementById("attendanceAttend").click();document.getElementById("attendanceSave").click()');
  await until(()=>evalInPage('!!document.querySelector(".attendance-card-response .participant-card-category")&&!document.getElementById("attendanceReload").disabled'));
  const categoryLayout=await evalInPage('(()=>{const t=document.querySelector(".attendance-card-response .participant-card-category"),b=t.parentElement.querySelector(".attendance-badge"),r=t.getBoundingClientRect(),s=b.getBoundingClientRect(),fee=t.parentElement.querySelector(".participation-fee");return {below:r.top>=s.bottom,aligned:Math.abs((r.left+r.right-s.left-s.right)/2)<=2,text:t.textContent,fee:fee?.textContent,feeBelow:fee?.getBoundingClientRect().top>=r.bottom}})()');
  assert.deepEqual(categoryLayout,{below:true,aligned:true,text:'メンバー',fee:'(800円)',feeBelow:true});
  await evalInPage('attendanceTest.refuse=true;document.querySelector(".attendance-card-header").click();document.getElementById("attendanceAbsent").click();document.getElementById("attendanceSave").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.getElementById("attendanceStatus").textContent.includes("収支は確定済み")'));
  assert.equal(await evalInPage('document.getElementById("attendanceSave").disabled'),true);
  await evalInPage('attendanceTest.refuse=false;document.getElementById("attendanceReload").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.getElementById("attendanceEditor").hidden'));
  await evalInPage('attendanceTest.failAfterSave=true;document.querySelector(".attendance-card-header").click();document.getElementById("attendanceAbsent").click();document.getElementById("attendanceSave").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.getElementById("attendanceStatus").textContent.includes("保存済みですが一覧の更新に失敗")'));
  assert.equal(await evalInPage('document.getElementById("attendanceSave").disabled'),true);
  const submitted=await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/attendance/submit").length');
  await evalInPage('document.getElementById("attendanceSave").click();attendanceTest.failAfterSave=false;attendanceTest.failRead=false;document.getElementById("attendanceReload").click()');
  await until(()=>evalInPage('!document.getElementById("attendanceReload").disabled&&document.getElementById("attendanceEditor").hidden'));
  assert.equal(await evalInPage('attendanceTest.calls.filter(x=>x[0]==="/api/attendance/submit").length'),submitted);
  console.log('Attendance known rejection versus committed refresh failure, refresh-only recovery PASS');
  await evalInPage('document.getElementById("attendanceClose").click()');
  assert.equal(await evalInPage('attendanceTest.closed&&document.getElementById("attendanceForm").hidden'),true);
  assert.equal(await evalInPage('document.getElementById("attendanceUrgent").hidden'),true);
  console.log('Actual Chromium attendance cards: local selection, touch-sized choices, explicit save, undecided progress, reopen and LINE close PASS');
  await evalInPage('location.href="/attendance-test";true');
  await until(async()=>{try{return await evalInPage('!!window.attendanceTest&&!document.getElementById("attendanceReload").disabled&&!document.getElementById("attendanceForm").hidden');}catch{return false;}});
  await evalInPage('attendanceTest.holdCalendar=true;document.getElementById("attendanceCalendarToggle").click()');await until(()=>evalInPage('typeof attendanceTest.releaseCalendar==="function"'));
  assert.equal(await evalInPage('document.getElementById("attendanceReload").disabled&&!document.getElementById("attendanceClose").disabled'),true);
  await evalInPage('document.getElementById("attendanceClose").click();attendanceTest.releaseCalendar()');await until(()=>evalInPage('attendanceTest.closed&&document.getElementById("attendanceForm").hidden'));
  assert.equal(await evalInPage('document.querySelectorAll(".attendance-calendar-card").length'),0);console.log('Actual Chromium close while calendar reads: delayed result ignored PASS');
  await evalInPage('location.href="/participant-standalone-test";true');
  await until(async()=>{try{return await evalInPage('!!window.attendanceTest&&!!document.getElementById("participantViewCards")&&document.getElementById("participantViewCards").textContent.includes("架空参加者")');}catch{return false;}});
  await evalInPage('document.getElementById("participantViewClose").click()');
  assert.equal(await evalInPage('attendanceTest.closed&&document.getElementById("participantViewCards").textContent===""'),true);
  console.log('Standalone roster still closes LINE window PASS');
   await evalInPage('location.href="/participant-tall-test";true');
   await until(async()=>{try{return await evalInPage('location.pathname==="/participant-tall-test"&&!!window.attendanceTest&&document.getElementById("participantViewCards").textContent.includes("架空参加者")');}catch{return false;}});
   assert.equal(await evalInPage('document.querySelector("#participantViewTabs button[aria-pressed=true]").firstChild.textContent'),'参加');
   await evalInPage('document.querySelectorAll("#participantViewTabs button")[2].click()');
   assert.equal(await evalInPage('document.getElementById("participantViewCards").textContent.includes("架空未定者")'),true);
   await evalInPage('document.getElementById("participantViewClose").click()');assert.equal(await evalInPage('attendanceTest.closed'),true);
   await evalInPage('location.href="/roster-admin-test";true');
   await until(async()=>{try{return await evalInPage('location.pathname==="/roster-admin-test"&&!!window.rosterTest&&!rosterTest.busy&&document.querySelectorAll("#participantCards .participant-card-item").length===4');}catch{return false;}});
   assert.equal(await evalInPage('Array.from(document.querySelectorAll("#participantTabs button")).map(b=>b.firstChild.textContent).join(",")'),'全件,参加,未定,欠席');
   assert.equal(await evalInPage('document.querySelector("#participantTabs button[aria-pressed=true]").firstChild.textContent'),'全件');
   assert.equal(await evalInPage('document.querySelector("#participantCards .participant-card-number").textContent'),'1.');
   assert.equal(await evalInPage('document.querySelectorAll("#participantCards .participant-btn-delete")[1].disabled'),true);
   assert.equal(await evalInPage('getComputedStyle(document.querySelector("#participantTabs button[aria-pressed=true]")).color'),'rgb(255, 255, 255)');
   await evalInPage('document.querySelector("#participantCards summary").click()');await until(()=>evalInPage('!!document.querySelector("#participantCards details[open] #participantEditForm")'));assert.equal(await evalInPage('document.getElementById("participantMemo").value'),'架空備考');
   const adminRosterCalls=await evalInPage('rosterTest.calls.length');
   await evalInPage('document.querySelectorAll("#participantTabs button")[2].click()');assert.equal(await evalInPage('document.getElementById("participantCards").textContent.includes("架空未定者")'),true);assert.equal(await evalInPage('rosterTest.calls.length'),adminRosterCalls);
   await evalInPage('document.getElementById("participantReload").click()');await until(()=>evalInPage('!rosterTest.busy'));assert.equal(await evalInPage('document.querySelector("#participantTabs button[aria-pressed=true]").firstChild.textContent'),'未定');
   await evalInPage('document.getElementById("participantPractice").value="PR-roster-two";document.getElementById("participantPractice").dispatchEvent(new Event("change"))');
   await until(()=>evalInPage('!rosterTest.busy&&document.querySelector("#participantTabs button[aria-pressed=true]")?.firstChild.textContent==="全件"'));
   await evalInPage('document.querySelectorAll("#participantTabs button")[1].click()');
   assert.equal(await evalInPage('document.getElementById("participantCards").textContent'),'該当する回答はありません。');
   await evalInPage('document.querySelectorAll("#participantTabs button")[3].click();rosterTest.locked=true;document.getElementById("participantReload").click()');await until(()=>evalInPage('!rosterTest.busy'));
   assert.equal(await evalInPage('document.querySelector("#participantTabs button[aria-pressed=true]").firstChild.textContent'),'欠席');assert.equal(await evalInPage('Array.from(document.querySelectorAll("#participantCards .participant-card-buttons button")).every(b=>b.disabled)'),true);
   await evalInPage('(async()=>{rosterTest.locked=false;const d=document.getElementById("participantDialog"),closed=new Promise(r=>d.addEventListener("close",r,{once:true}));document.getElementById("participantClose").click();await closed;rosterTest.open();return true;})()');await until(()=>evalInPage('!rosterTest.busy&&document.querySelector("#participantTabs button[aria-pressed=true]")?.firstChild.textContent==="全件"'));
   assert.equal(await evalInPage(`(async()=>{
    const by=id=>document.getElementById(id),add=by('d1ProxyAttendanceOpen'),kana=by('participantTabsKana');
    const visible=e=>e.getBoundingClientRect().width>0;
    for(let n=0;n<10&&add.textContent.trim()!=='追加(1)';n++)await new Promise(r=>setTimeout(r,20));
    if(add.textContent.trim()!=='追加(1)'||add.hasAttribute('data-sky-icon')||add.getAttribute('aria-pressed')!=='false'||new Set([...kana.children].map(b=>b.offsetTop)).size!==2)return false;
    const reads=rosterTest.candidateReads;kana.children[3].click();
    if(kana.children[3].getAttribute('aria-pressed')!=='true'||getComputedStyle(kana.children[3]).backgroundColor!==getComputedStyle(by('participantTabs').children[0]).backgroundColor)return false;
    add.click();await new Promise(r=>setTimeout(r,0));
    if(rosterTest.candidateReads!==reads||add.getAttribute('aria-pressed')!=='true'||![...by('participantTabs').children].every(b=>b.getAttribute('aria-pressed')==='false'&&visible(b)))return false;
    by('d1ProxyAttendanceCards').querySelector('button').click();
    by('d1ProxyAttendanceForm').querySelector('[data-proxy-choice="attend"]').click();
    by('d1ProxyAttendanceSave').click();by('d1ProxyAttendanceConfirmOk').click();await new Promise(r=>setTimeout(r,0));
    const updated=[...by('participantTabs').children];
    if(rosterTest.candidateReads!==reads+1||add.textContent.trim()!=='追加(0)'||updated.length!==4||!updated.every(b=>b.getAttribute('aria-pressed')==='false'&&visible(b))||add.getAttribute('aria-pressed')!=='true'||by('d1ProxyAttendanceCards').querySelector('article'))return false;
    updated[1].click();
    return add.getAttribute('aria-pressed')==='false'&&by('participantTabs').children[1].getAttribute('aria-pressed')==='true'&&by('participantCards').textContent.includes('佐藤登録済み');
   })()`),true,'add mode, kana, real refresh, then attendance selection');
   console.log('Unified roster actual Chromium: embedded/standalone/Tall/management, default/filter/no fetch/refresh/date/zero/locked edit/visitor delete/reopen PASS');
  // Do not accept the just-departed fixture while Chromium is navigating.
  // The old view may already satisfy the ready predicate before the new
  // management document exists. A fresh document and completed initial read
  // are required; the assertions below still independently check visibility.
  const navigateMatchFixture=async(pathname,mode)=>{
   await evalInPage('window.__matchFixtureDeparting=true;location.href='+JSON.stringify(pathname)+';true');
   await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(pathname)+'&&document.body.dataset.matchMode==='+JSON.stringify(mode)+'&&!window.__matchFixtureDeparting&&!!window.matchTest&&matchTest.calls.some(c=>c[0]==="/api/match/get")&&document.getElementById("matchHeader").textContent==="対戦表未作成"&&!document.querySelector("main").inert&&!document.getElementById("refreshMatch").disabled');}catch{return false;}});
  };
  await navigateMatchFixture('/match-view-test','view');
  assert.equal(await evalInPage('document.body.dataset.matchMode'),'view');assert.equal(await evalInPage('document.getElementById("matchAvailabilityMessage").classList.contains("stage-system-message--neutral")'),true);
  assert.equal(await evalInPage('getComputedStyle(document.getElementById("matchControls")).display'),'none');
  assert.equal(await evalInPage('document.getElementById("accessQrHeader").hidden'),false);
  await evalInPage('document.getElementById("matchClose").click()');assert.equal(await evalInPage('matchTest.closed'),true);
  await navigateMatchFixture('/match-manage-test','management');
  assert.equal(await evalInPage('document.body.dataset.matchMode'),'management');
  assert.equal(await evalInPage('document.getElementById("matchControls").hidden'),false);
  assert.equal(await evalInPage('document.getElementById("mainMatchAction").disabled'),false);
  assert.equal(await evalInPage('document.querySelectorAll("#courtChips input:checked").length'),3);
  assert.equal(await evalInPage('document.querySelectorAll("#courtChips input:disabled").length'),4);
  assert.equal(await evalInPage('["lookahead","saveLookahead","saveCourts","groupMember1","groupMember2","groupMember3","addFixedGroup"].every(id=>document.getElementById(id).disabled)&&document.getElementById("matchPeople").children.length===0&&document.getElementById("currentGroups").children.length===0&&!document.getElementById("matchSettingsHint").hidden'),true);
  assert.equal(await evalInPage('document.getElementById("matchCourtWarning").parentElement===document.getElementById("matchInlineError").parentElement'),true);
  assert.equal(await evalInPage('document.getElementById("matchCourtWarning").hidden'),true);
  assert.equal(await evalInPage('document.getElementById("mainMatchAction").textContent'),'📋 対戦表作成');
  await evalInPage('document.getElementById("mainMatchAction").click()');
  await until(()=>evalInPage('!!matchTest.created&&!document.querySelector("main").inert'));
  assert.deepEqual(await evalInPage('matchTest.created.enabledCourts'),[1]);
  assert.equal(await evalInPage('document.getElementById("matchCourtWarning").hidden'),false);
  assert.equal(await evalInPage('document.getElementById("matchHeader").textContent'),'試合開始前');
  assert.equal(await evalInPage('document.getElementById("mainMatchAction").textContent'),'🏸 試合開始');
  assert.equal(await evalInPage('document.getElementById("matchPeople").children.length===4&&document.getElementById("matchSettingsHint").hidden&&!document.getElementById("groupMember1").disabled'),true);
  assert.equal(await evalInPage('getComputedStyle(document.getElementById("regenerateMatch")).backgroundColor'),'rgb(25, 118, 210)');
  const groupChoices=()=>evalInPage('["groupMember1","groupMember2","groupMember3"].map(id=>{const s=document.getElementById(id);return {value:s.value,options:[...s.options].map(o=>o.value),disabled:s.disabled}})');
  const pickGroup=async(i,value)=>evalInPage('(()=>{const s=document.getElementById("groupMember"+'+i+');s.value='+JSON.stringify(value)+';s.dispatchEvent(new Event("change",{bubbles:true}));return s.value})()');
  const checkChoices=async(values,options)=>{const rows=await groupChoices();assert.deepEqual(rows.map(r=>r.value),values);assert.deepEqual(rows.map(r=>r.options),options);};
  const allGroups=['','P1','P2','P3','P4'];
  await checkChoices(['','',''],[allGroups,allGroups,allGroups]);
  const callsBefore=await evalInPage('matchTest.calls.length');
  assert.equal(await pickGroup(1,'P1'),'P1');
  await checkChoices(['P1','',''],[allGroups,['','P2','P3','P4'],['','P2','P3','P4']]);
  await pickGroup(2,'P2');
  await checkChoices(['P1','P2',''],[['','P1','P3','P4'],['','P2','P3','P4'],['','P3','P4']]);
  await pickGroup(1,'P4');
  await checkChoices(['P4','P2',''],[['','P1','P3','P4'],['','P1','P2','P3'],['','P1','P3']]);
  await pickGroup(2,'');
  await checkChoices(['P4','',''],[allGroups,['','P1','P2','P3'],['','P1','P2','P3']]);
  assert.equal(await evalInPage('matchTest.calls.length'),callsBefore);
  // Explicit refresh and a different practice must discard uncommitted choices.
  await evalInPage('document.getElementById("refreshMatch").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&!document.getElementById("refreshMatch").disabled'));
  await checkChoices(['','',''],[allGroups,allGroups,allGroups]);
  await pickGroup(3,'P3');
  await evalInPage('(()=>{const s=document.getElementById("matchPractice");s.value="PR-fictional-other";s.dispatchEvent(new Event("change",{bubbles:true}))})()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("matchHeader").textContent==="対戦表未作成"'));
  assert.ok((await groupChoices()).every(r=>r.disabled&&r.value===''));
  await evalInPage('(()=>{const s=document.getElementById("matchPractice");s.value="PR-fictional-match";s.dispatchEvent(new Event("change",{bubbles:true}))})()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("matchHeader").textContent==="試合開始前"'));
  await checkChoices(['','',''],[allGroups,allGroups,allGroups]);
  await pickGroup(1,'P1');await pickGroup(2,'P2');await pickGroup(3,'P3');
  await evalInPage('document.getElementById("addFixedGroup").click()');
  await until(()=>evalInPage('!document.getElementById("matchConfirmOverlay").hidden'));
  assert.match(await evalInPage('document.getElementById("matchConfirmMessage").textContent'),/2チームを構成できません/);
  assert.doesNotMatch(await evalInPage('document.getElementById("matchInlineError").textContent'),/private diagnostic/);
  assert.equal(await evalInPage('document.getElementById("currentGroups").children.length'),0);
  await evalInPage('document.getElementById("matchConfirmOk").click()');await until(()=>evalInPage('!document.querySelector("main").inert'));
  await pickGroup(1,'');await pickGroup(2,'');await pickGroup(3,'');await pickGroup(1,'P1');await pickGroup(2,'P2');await evalInPage('document.getElementById("addFixedGroup").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===1'));
  await checkChoices(['','',''],Array.from({length:3},()=>['','P3','P4']));
  await evalInPage('document.querySelector("#currentGroups button").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===0'));
  await checkChoices(['','',''],[allGroups,allGroups,allGroups]);
  await pickGroup(1,'P1');await pickGroup(2,'P2');await evalInPage('document.getElementById("addFixedGroup").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===1'));
  console.log('Actual Chromium #1078 fixed-group options: peer filtering, retained selection, cancel/change, refresh/date isolation, existing group, release and add PASS');
  await evalInPage('document.getElementById("mainMatchAction").click()');await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("mainMatchAction").textContent==="⏭️ 次の試合へ"'));
  await evalInPage('document.getElementById("matchClose").click()');await until(()=>evalInPage('location.pathname==="/d1-app/liff/live.html"&&location.hash==="#manage"'));
  console.log('Actual Chromium match view hides all management controls for admin, QR retained, LINE close and management return PASS');
  // Newly approved UI locks all settings until creation. Default 3 courts
  // are adjusted only if necessary; after creation the operator may choose 2.
  const openMatchFixture=()=>navigateMatchFixture('/match-manage-test','management');
  const refreshMatchFixture=async count=>{await evalInPage('matchTest.setCount('+count+');document.getElementById("refreshMatch").click()');await until(()=>evalInPage('!document.querySelector("main").inert&&!document.getElementById("refreshMatch").disabled'));};
  const createMatchFixture=async()=>{await evalInPage('document.getElementById("mainMatchAction").click()');await until(()=>evalInPage('!!matchTest.created&&!document.querySelector("main").inert'));};
  // #1078 layout: use rendered rows, including disabled precreation selects.
  const verifySinglesLayout=async(expectedRows,locked)=>{
   await evalInPage('document.getElementById("participantSettings").open=true;true');
   const originalNames=await evalInPage('[...document.querySelectorAll("#matchPeople .match-person-name")].map(n=>n.textContent)');
   assert.equal(originalNames.length,expectedRows);
   await evalInPage('(()=>{const names=[...document.querySelectorAll("#matchPeople .match-person-name")];names.forEach((n,i)=>n.textContent=i%2===0?"1 架空1":"2 架空の非常に長い氏名長谷川健太郎長谷川健太郎");return true})()');
   for(const width of [320,360,400]){
    const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
    const layout=await evalInPage(`(()=>{const rows=[...document.querySelectorAll("#matchPeople .match-person")];return rows.map(r=>{const n=r.querySelector(".match-person-name"),s=r.querySelector("select"),l=r.querySelector(".match-singles-label"),c=r.querySelector(".match-singles-check"),a=n.getBoundingClientRect(),b=s.getBoundingClientRect(),d=l.getBoundingClientRect(),e=c.getBoundingClientRect(),f=r.getBoundingClientRect();return {selectX:b.left,checkX:e.left,selectWidth:b.width,disabled:s.disabled,selectHeight:b.height,checkWidth:e.width,gap:d.left-b.right,rowWidth:f.width,rowScroll:r.scrollWidth,rowClient:r.clientWidth,fit:b.width>=83&&b.height===28&&e.width>=18&&a.right<=b.left+1&&b.right<=d.left+1&&d.left-b.right<=8&&d.right<=f.right+1&&f.right<=innerWidth+1&&Math.abs((b.top+b.bottom-e.top-e.bottom)/2)<=2&&r.scrollWidth<=r.clientWidth+1};})})()`);
    assert.equal(layout.length,expectedRows);assert.ok(layout.every(x=>x.fit&&x.disabled===locked&&Math.abs(x.selectX-layout[0].selectX)<=1&&Math.abs(x.checkX-layout[0].checkX)<=1),'Aligned match controls at '+width+'px: '+JSON.stringify(layout));
    const badges=await evalInPage(`(()=>{
     const rows=[...document.querySelectorAll('#matchPeople .match-person')];
     const luminance=rgb=>rgb.match(/[\\d.]+/g).slice(0,3).map(Number).map(v=>v/255)
      .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
      .reduce((total,v,i)=>total+v*[0.2126,0.7152,0.0722][i],0);
     return rows.map((row,i)=>{
      const badge=row.querySelector('.match-person-appearances');
      const nameNode=row.querySelector('.match-person-name'),name=nameNode.getBoundingClientRect();
      const text=document.createRange();text.selectNodeContents(nameNode);
      const count=badge.getBoundingClientRect(),select=row.querySelector('select').getBoundingClientRect();
      const {color,backgroundColor}=getComputedStyle(badge);
      const [dark,light]=[luminance(color),luminance(backgroundColor)].sort((a,b)=>a-b);
      return {left:count.left,right:count.right,contrast:(light+0.05)/(dark+0.05),
       fits:(i%2===1||text.getClientRects().length===1)&&count.left>=name.right&&select.left-count.right>0&&select.left-count.right<=8&&
        Math.abs((count.top+count.bottom-select.top-select.bottom)/2)<=1&&badge.scrollWidth<=badge.clientWidth+1,
       passive:badge.tagName==='SPAN'&&badge.tabIndex===-1&&!badge.hasAttribute('role')&&backgroundColor.startsWith('rgb(')};
     });
    })()`);
    assert.ok(badges.every(b=>b.fits&&b.passive&&b.contrast>=4.5&&Math.abs(b.left-badges[0].left)<=1&&Math.abs(b.right-badges[0].right)<=1),
     'Aligned passive match badges with readable contrast at '+width+'px: '+JSON.stringify(badges));
   }
   await evalInPage('(()=>{const names='+JSON.stringify(originalNames)+';document.querySelectorAll("#matchPeople .match-person-name").forEach((n,i)=>n.textContent=names[i]);return true})()');
  };
  await openMatchFixture();await refreshMatchFixture(12);
  assert.equal(await evalInPage('document.querySelectorAll("#courtChips input:disabled").length'),4);
  await createMatchFixture();assert.deepEqual(await evalInPage('matchTest.created.enabledCourts'),[1,2,3]);assert.equal(await evalInPage('document.getElementById("matchCourtWarning").hidden'),true);
  assert.equal(await evalInPage('document.querySelector("#courtChips input[value=\\"4\\"]").disabled'),true);
  await evalInPage('document.querySelector("#courtChips input[value=\\"3\\"]").click();document.getElementById("saveCourts").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.querySelectorAll("#courtChips input:checked").length===2'));
  assert.equal(await evalInPage('document.getElementById("matchCourtWarning").hidden'),true);
  // #1078: actual generated management screen, not a script-free shell.
  const verifyMatchViewport=async()=>{
   // The preceding save displays a transient toast; do not confuse its overlay with viewport clipping.
   await until(()=>evalInPage('!document.getElementById("matchToast").classList.contains("visible")'));
   for(const [width,height] of [[320,640],[400,480],[920,810],[1160,980],[360,320]]){
    const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
    for(const [court,people,groups] of [[false,false,false],[true,false,false],[false,true,false],[false,false,true],[true,true,false],[true,false,true],[false,true,true],[true,true,true]]){
     const result=await evalInPage(`(async()=>{const $=id=>document.getElementById(id),main=document.querySelector("main.match-container"),panels=main.querySelector(".match-settings-panels"),body=$("matchBody"),controls=$("matchControls"),a=$("mainMatchAction"),b=main.querySelector(".match-secondary"),c=$("courtSettings"),p=$("participantSettings"),g=$("fixedGroupSettings");c.open=${court};p.open=${people};g.open=${groups};window.scrollTo(0,0);main.scrollTop=0;panels.scrollTop=0;body.scrollTop=0;await new Promise(r=>setTimeout(r,150));const rect=e=>e.getBoundingClientRect(),inside=e=>{const r=rect(e);return r.width>0&&r.height>0&&r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1;},reach=e=>{e.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});const r=rect(e),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return {ok:inside(e)&&(hit===e||e.contains(hit)),bounds:[r.left,r.top,r.right,r.bottom],hit:hit?.tagName+':'+hit?.id+':'+hit?.className,panelScroll:[panels.scrollTop,panels.scrollHeight,panels.clientHeight],mainScroll:[main.scrollTop,main.scrollHeight,main.clientHeight]};};const order=a.nextElementSibling===b&&b.nextElementSibling===panels&&panels.firstElementChild===c&&c.nextElementSibling===p&&p.nextElementSibling===g;const fit=rect(main).bottom<=innerHeight+1&&rect(body).height>=64&&getComputedStyle(panels).overflowY==="visible"&&getComputedStyle(c.querySelector(".match-settings-body")).overflowY==="visible"&&$("lookahead").parentElement===$("saveLookahead").parentElement&&$("lookahead").parentElement.nextElementSibling===$("matchParticipantNumbers").closest(".settings-row")&&$("matchParticipantNumbers").closest(".settings-row").nextElementSibling===$("deleteMatch").parentElement&&$("deleteMatch").parentElement===c.querySelector(".match-settings-body").lastElementChild&&$("matchWeightedFairness").closest("label")?.parentElement===$("deleteMatch").parentElement&&(!c.open||(rect($("matchParticipantNumbers").closest(".settings-row")).top-rect($("lookahead").parentElement).bottom>=7.5&&rect($("deleteMatch").parentElement).top-rect($("matchParticipantNumbers").closest(".settings-row")).bottom>=7.5&&rect($("matchWeightedFairness")).right<=rect($("deleteMatch")).left&&Math.abs((rect($("matchWeightedFairness")).top+rect($("matchWeightedFairness")).bottom-rect($("deleteMatch")).top-rect($("deleteMatch")).bottom)/2)<=2))&&[a,$("undoMatch"),$("finishMatch"),$("regenerateMatch")].every(e=>!["fixed","sticky"].includes(getComputedStyle(e).position));const reachable=[a,$("undoMatch"),$("finishMatch"),$("regenerateMatch"),c.querySelector("summary"),p.querySelector("summary"),g.querySelector("summary"),...(c.open?[$("saveCourts"),$("saveLookahead"),$("matchParticipantNumbers"),$("matchWeightedFairness"),$("deleteMatch")]:[]),...(g.open?[$("addFixedGroup")]:[])].map(e=>[e.id||e.textContent,reach(e)]);return {order,fit,reachable,pageWidth:document.documentElement.scrollWidth,mainHeight:rect(main).height,bodyHeight:rect(body).height,panelHeight:rect(panels).height,controlsHeight:rect(controls).height};})()`);
     assert.ok(result.order&&result.fit&&result.pageWidth<=width+1&&result.reachable.every(x=>x[1].ok),'Match viewport '+width+'x'+height+' '+court+'/'+people+' '+JSON.stringify(result));
    }
   }
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width:400,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   await evalInPage('document.getElementById("courtSettings").open=false;document.getElementById("participantSettings").open=false;document.getElementById("fixedGroupSettings").open=false;document.querySelector("main").scrollTop=0;window.scrollTo(0,0);true');
   console.log('Actual Chromium match viewport: unchanged order, 5 viewport sizes, all 8 three-panel requests, bottom controls reachable PASS');
  };
  await verifySinglesLayout(12,false);
  await verifyMatchViewport();
  // #1091: normal match management entry, generated scripts and SKY theme.
  await openMatchFixture();await refreshMatchFixture(8);await createMatchFixture();
  await evalInPage('document.querySelector("#participantSettings summary").click()');
  const appearances=()=>evalInPage('[...document.querySelectorAll("#matchPeople .match-person-appearances")].map(n=>n.textContent)');
  const zero=Array(8).fill('0/0試合');
  assert.deepEqual(await appearances(),zero);
  const expectCounts=async(total,counts)=>assert.deepEqual(await appearances(),counts.map(count=>count+'/'+total+'試合'));
  const applyRounds=async (states,regenerated=false)=>{
   await evalInPage('matchTest.setAppearanceRounds('+JSON.stringify(states)+','+regenerated+');document.getElementById("refreshMatch").click()');
   await until(()=>evalInPage('!document.querySelector("main").inert&&!document.getElementById("refreshMatch").disabled'));
  };
  const progress=async (action,id,states,{confirm=false,regenerated=false}={})=>{
   const next=JSON.stringify({action,states,regenerated});
   await evalInPage('matchTest.nextAppearance='+next+';document.getElementById('+JSON.stringify(id)+').click()');
   if(confirm){
    await until(()=>evalInPage('!document.getElementById("matchConfirmOverlay").hidden'));
    await evalInPage('document.getElementById("matchConfirmOk").click()');
   }
   await until(()=>evalInPage('!matchTest.nextAppearance&&!document.querySelector("main").inert'));
  };
  await applyRounds(['planned','planned','planned']);
  await progress('start','mainMatchAction',['running','planned','planned']);
  await expectCounts(1,[1,1,0,0,0,0,0,0]);
  await progress('advance','mainMatchAction',['completed','running','planned']);
  await expectCounts(2,[2,1,1,1,1,0,0,0]);
  await verifySinglesLayout(8,false);
  await progress('undo','undoMatch',['running','planned','planned']);
  await expectCounts(1,[1,1,0,0,0,0,0,0]);
  await applyRounds(['completed','completed','running','planned']);
  await expectCounts(3,[2,1,2,2,2,1,1,1]);
  await applyRounds(['completed','completed','completed','running','planned']);
  const mixed=[3,1,3,3,3,1,1,1];
  await expectCounts(4,mixed);
  await pickGroup(1,'P3');await pickGroup(2,'P4');await pickGroup(3,'P6');
  await evalInPage('document.getElementById("addFixedGroup").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===1'));
  await expectCounts(4,mixed);
  await evalInPage('(()=>{const s=document.querySelector("#matchPeople .match-person select");s.value="exclude";s.dispatchEvent(new Event("change"));})()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.querySelector("#matchPeople .match-person").dataset.status==="exclude"'));
  await expectCounts(4,mixed);
  await verifySinglesLayout(8,false);
  await progress('regenerate','regenerateMatch',['completed','completed','completed','running','planned'],{confirm:true,regenerated:true});
  await expectCounts(4,mixed);
  await evalInPage('(()=>{const s=document.querySelector("#matchPeople .match-person select");s.value="include";s.dispatchEvent(new Event("change"));})()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.querySelector("#matchPeople .match-person").dataset.status==="include"'));
  await expectCounts(4,mixed);
  await progress('finish','finishMatch',['completed','completed','completed','completed','not_played'],{confirm:true});
  await expectCounts(4,mixed);
  await evalInPage('document.getElementById("deleteMatch").click()');
  await until(()=>evalInPage('!document.getElementById("matchConfirmOverlay").hidden'));
  await evalInPage('document.getElementById("matchConfirmOk").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("mainMatchAction").dataset.command==="create"'));
  assert.deepEqual(await appearances(),[]);
  await createMatchFixture();
  await until(()=>evalInPage('document.getElementById("matchHeader").textContent==="試合開始前"'));
  assert.deepEqual(await appearances(),zero);
  console.log('Actual Chromium #1091 started rounds, singles/doubles/trio, multiple courts, start/advance/undo/regenerate/finish, excluded and reset PASS');
  // #1078 registered fixed members cannot switch to singles; transient dropdown choices can.
  await openMatchFixture();await refreshMatchFixture(12);await createMatchFixture();
  await evalInPage('document.getElementById("fixedGroupSettings").open=true;document.getElementById("participantSettings").open=true;true');
  const singleStates=()=>evalInPage('[...document.querySelectorAll("#matchPeople .match-singles-check")].map(c=>({disabled:c.disabled,checked:c.checked}))');
  const singleClick=i=>evalInPage('document.querySelectorAll("#matchPeople .match-singles-check")['+i+'].click()');
  const idle=()=>until(()=>evalInPage('!document.querySelector("main").inert'));
  const expectDisabled=async expected=>assert.deepEqual((await singleStates()).flatMap((c,i)=>c.disabled?[i]:[]),expected);
  const expectChecked=async expected=>assert.deepEqual((await singleStates()).flatMap((c,i)=>c.checked?[i]:[]),expected);
  await expectDisabled([]);
  await pickGroup(1,'P1');await pickGroup(2,'P2');
  await expectDisabled([]);
  await singleClick(0);await idle();await expectChecked([0]);
  assert.ok((await groupChoices()).every(r=>r.value===''&&!r.options.includes('P1')));
  assert.deepEqual(await evalInPage('matchTest.calls.filter(c=>c[0]==="/api/match/change").at(-1)[1].singlesIds'),['P1']);
  assert.equal(await evalInPage('Object.hasOwn(matchTest.calls.filter(c=>c[0]==="/api/match/change").at(-1)[1],"removeConflictingGroups")'),false);
  await singleClick(0);await idle();await expectChecked([]);
  await pickGroup(1,'P1');await pickGroup(2,'P2');await evalInPage('document.getElementById("addFixedGroup").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===1'));
  await expectDisabled([0,1]);
  await pickGroup(1,'P3');await pickGroup(2,'P4');await pickGroup(3,'P5');
  await expectDisabled([0,1]);
  await evalInPage('document.getElementById("addFixedGroup").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===2'));
  await expectDisabled([0,1,2,3,4]);
  const beforeBlocked=await evalInPage('matchTest.calls.length');
  // A disabled input must also reject a synthetic change event.
  await evalInPage('(()=>{const s=document.querySelector("#matchPeople .match-singles-check");s.click();s.checked=true;s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
  assert.equal(await evalInPage('matchTest.calls.length'),beforeBlocked);await expectChecked([]);
  assert.equal(await evalInPage('document.getElementById("matchConfirmOverlay").hidden'),true);
  await evalInPage('document.querySelector("#currentGroups button").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===1'));
  await expectDisabled([2,3,4]);
  await pickGroup(1,'P1');await pickGroup(2,'P6');
  await evalInPage('matchTest.failSingles=true;true');await singleClick(0);
  await until(()=>evalInPage('!document.getElementById("matchConfirmOverlay").hidden'));
  await expectChecked([]);await expectDisabled([2,3,4]);
  assert.equal(await evalInPage('document.getElementById("currentGroups").children.length'),1);
  await evalInPage('document.getElementById("matchConfirmOk").click()');await idle();
  await pickGroup(1,'P1');await pickGroup(2,'P6');await singleClick(0);await idle();await expectChecked([0]);
  assert.ok((await groupChoices()).every(r=>r.value===''&&!r.options.includes('P1')));
  assert.equal(await evalInPage('document.getElementById("currentGroups").children.length'),1);
  await evalInPage('document.querySelector("#currentGroups button").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("currentGroups").children.length===0'));
  await expectDisabled([]);
  await evalInPage('(()=>{const s=document.querySelectorAll("#matchPeople .match-person select")[5];s.value="exclude";s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');await idle();await expectDisabled([5]);
  await evalInPage('matchTest.setFinished();document.getElementById("refreshMatch").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.getElementById("matchHeader").textContent==="対戦表の進行は終了しました"'));
  await expectDisabled(Array.from({length:12},(_,i)=>i));
  console.log('Actual Chromium #1078 fixed singles lock: pair/trio, unsaved selections, reset, blocked synthetic change, release, rejected version, excluded and finished PASS');
  await openMatchFixture();await refreshMatchFixture(2);
  assert.equal(await evalInPage('document.getElementById("mainMatchAction").disabled&&document.getElementById("matchAvailabilityMessage").textContent.includes("参加者は現在2名")&&document.getElementById("matchAvailabilityMessage").parentElement===document.getElementById("matchInlineError").parentElement'),true);
  assert.equal(await evalInPage('document.querySelectorAll("#matchPeople .match-singles-check").length'),2);
  await verifySinglesLayout(2,true);
  await evalInPage('document.getElementById("participantSettings").open=true;document.querySelector("#matchPeople .match-singles-check").click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.querySelectorAll("#matchPeople .match-singles-check:checked").length===1'));
  assert.equal(await evalInPage('document.getElementById("mainMatchAction").disabled&&document.getElementById("matchSinglesWarning").textContent.includes("1名")'),true);
  await evalInPage('document.querySelectorAll("#matchPeople .match-singles-check")[1].click()');
  await until(()=>evalInPage('!document.querySelector("main").inert&&document.querySelectorAll("#matchPeople .match-singles-check:checked").length===2'));
  assert.equal(await evalInPage('document.getElementById("mainMatchAction").disabled'),false);
  await createMatchFixture();assert.deepEqual(await evalInPage('matchTest.created.singlesIds'),['P1','P2']);assert.ok((await groupChoices()).every(r=>r.options.length===1&&r.options[0]===''&&r.value===''));assert.deepEqual(await evalInPage('matchTest.created.enabledCourts'),[1]);assert.equal(await evalInPage('document.getElementById("matchBody").textContent.includes("シングルス")'),true);
  console.log('Actual Chromium native match: precreation settings locked except 2–3-person singles setup; created roster controls, group infeasibility, valid pair, icons, blue regeneration, and two-person singles creation PASS');
  await evalInPage('location.href="/ledger-list-test";true');
  await until(async()=>{try{return await evalInPage('window.ledgerListReady===true');}catch{return false;}});
  assert.deepEqual(await evalInPage('[...document.querySelectorAll(".native-ledger-item")].map(n=>n.textContent)'),['前月繰越','練習開催：曽谷公民館(4h)','立替精算：領収書検証','項目：その他収入']);
  assert.equal(await evalInPage('document.querySelector(".native-ledger-receipt .receipt-ledger-link").textContent.trim()'),'🧾 領収書');
  assert.equal(await evalInPage('document.querySelector(".native-ledger-receipt").closest("td").cellIndex'),5);
  await evalInPage('document.querySelector(".native-ledger-receipt .receipt-ledger-link").click()');assert.equal(await evalInPage('window.clickedReceipt'),'R-fictional');
  console.log('Actual Chromium ledger item labels: practice master, reimbursement item, other, separate receipt link PASS');
  await evalInPage('location.href="/month-test";true');
  await until(async()=>{try{return await evalInPage('!!window.monthTest');}catch{return false;}});
  await evalInPage('monthTest.show(["2026-08","2026-12"],"2026-11")');
  assert.deepEqual(await evalInPage('monthTest.snapshot()'),{month:'2026-11',options:['2026-08','2026-11','2026-12'],prev:false,next:false});
  assert.equal(await evalInPage('monthTest.move(-1)'),true);
  await evalInPage('monthTest.show(["2026-08","2026-12"],"2026-08")');
  assert.deepEqual(await evalInPage('monthTest.snapshot()'),{month:'2026-08',options:['2026-08','2026-12'],prev:true,next:false});
  assert.equal(await evalInPage('monthTest.move(-1)'),false);assert.equal(await evalInPage('monthTest.move(1)'),true);
  await evalInPage('monthTest.show(["2026-08","2026-12"],"2026-12")');
  assert.equal(await evalInPage('monthTest.snapshot().next'),true);
  await evalInPage('monthTest.show([],"2026-11")');assert.deepEqual(await evalInPage('monthTest.snapshot()'),{month:'2026-11',options:['2026-11'],prev:true,next:true});
  console.log('Actual Chromium populated month navigation skips gaps, bounds, empty initial and select options PASS');
  // Render the exact generated markup and styles at mobile widths.
  for(const width of [360,400,420,800]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:740,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   for(const [route,root,select,refresh] of [['visitor','visitorAdminDialog','visitorAdminPractice','visitorAdminRefresh'],['participant','participantViewShell','participantViewPractice','participantViewRefresh'],['notice','d1NoticeHistory','d1NoticeMonth','d1NoticeRefresh']]){
    await evalInPage('location.href="/native-layout-'+route+'-test";true');
    await until(async()=>{try{return await evalInPage('location.pathname==="/native-layout-'+route+'-test"&&document.readyState==="complete"&&!!document.getElementById("'+root+'")');}catch{return false;}});
    const geometry=await evalInPage(`(()=>{const root=document.getElementById("${root}"),s=document.getElementById("${select}"),b=document.getElementById("${refresh}");if(root.tagName==='DIALOG'&&!root.open)root.showModal();if(s.tagName==='SELECT')s.replaceChildren(new Option('2026/11/28(土)09:00～13:00@架空体育館長い名称','1'));else s.value='2026-11';const row=s.parentElement.getBoundingClientRect(),a=s.getBoundingClientRect(),z=b.getBoundingClientRect(),r=root.getBoundingClientRect();return {width:innerWidth,root:r.width,left:r.left,right:r.right,select:a.width,ordered:a.right<=z.left+1,sameLine:Math.abs((a.top+a.bottom-z.top-z.bottom)/2)<=1,rightAligned:Math.abs(z.right-row.right)<=1,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
    assert.equal(geometry.width,width);assert.ok(geometry.root>=(route==='visitor'?Math.min(width-16,920):Math.min(width-12,route==='participant'?680:500))-1,JSON.stringify(geometry));assert.ok(geometry.left>=0&&geometry.right<=width+1&&geometry.select>150,JSON.stringify(geometry));assert.ok(geometry.ordered&&geometry.sameLine&&geometry.rightAligned&&!geometry.overflow,JSON.stringify(geometry));
   }
  }
  console.log('Actual Chromium roster and notification history layouts: 360/400/420/800px, widened shell, adjacent right refresh, no overflow PASS');
  for(const width of [400,420,800,1100]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:740,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   await evalInPage('location.href="/sky-layout-test";true');
   await until(async()=>{try{return await evalInPage('location.pathname==="/sky-layout-test"&&document.readyState==="complete"');}catch{return false;}});
   const single=await evalInPage('(()=>{const list=document.getElementById("list"),c=document.createElement("div");c.className="participant-card";c.textContent="架空参加者1人";list.replaceChildren(c);const full=Math.abs(list.getBoundingClientRect().width-c.getBoundingClientRect().width)<=1;c.remove();return full;})()');
   assert.equal(single,true,"single collection card fills the same column at "+width+"px");
   const g=await evalInPage('(()=>{const list=document.getElementById("list");for(let i=0;i<4;i++){const c=document.createElement("div");c.className="participant-card";c.textContent="架空参加者"+i;list.append(c);}const r=[...list.children].slice(-4).map(e=>e.getBoundingClientRect());const d=document.getElementById("cashDialog");d.showModal();const a=d.querySelector(".cash-summary").getBoundingClientRect(),b=d.querySelector(".cash-denominations").getBoundingClientRect();return {w:innerWidth,rosterSide:r[1].left>r[0].left+10&&Math.abs(r[0].top-r[1].top)<2,cashSide:b.left>=a.right&&Math.abs(a.top-b.top)<3,dialogRight:d.getBoundingClientRect().right,scroll:document.documentElement.scrollWidth};})()');
   assert.equal(g.w,width);assert.equal(g.rosterSide,false,JSON.stringify(g));assert.equal(g.cashSide,width>=720,JSON.stringify(g));assert.ok(g.dialogRight<=width+1&&g.scroll<=width,JSON.stringify(g));
   const checks=await evalInPage('(()=>{document.getElementById("cashDialog").close();const home=document.querySelector("h1[data-sky-icon]"),view=document.getElementById("homeReceiptView"),register=document.getElementById("receiptBtn"),amount=document.getElementById("expense");const ledger=document.getElementById("ledgerDialog");ledger.showModal();const table=ledger.querySelector(".ledger-table");const result={title:home&&home.textContent.trim(),receiptOrder:!!(view.compareDocumentPosition(register)&4)&&!!(register.compareDocumentPosition(amount)&4),table:getComputedStyle(table).display};ledger.close();return result;})()');
   assert.equal(checks.title,'集金管理');assert.ok(checks.receiptOrder);assert.equal(checks.table,width>=680?'table':'block',JSON.stringify(checks));
   const money=await evalInPage('(()=>{const $=id=>document.getElementById(id),size=id=>getComputedStyle($(id)).fontSize;const ids=["income","expenseDisplay","balance","adjustmentDisplay"],before=ids.map(id=>$(id).textContent);["集金額：50,000円 / 50,000円","支出：12,000円","残金：38,000円","当日補正：(+0円)"].forEach((s,i)=>$(ids[i]).textContent=s);const result={income:size("income"),expense:size("expenseDisplay"),balance:size("balance"),adjustment:size("adjustmentDisplay"),label:getComputedStyle(document.querySelector(".expense-box > label")).fontSize,overflow:document.documentElement.scrollWidth>innerWidth};ids.forEach((id,i)=>$(id).textContent=before[i]);return result;})()');
   assert.equal(money.income,'14px',JSON.stringify(money));assert.equal(money.expense,money.income);assert.equal(money.balance,money.income);assert.equal(money.label,money.income);assert.equal(money.adjustment,'10.5px');assert.equal(money.overflow,false,JSON.stringify(money));


  }
  console.log('Sky responsive information density: real generated home/cash DOM at 400/420/800/1100px, single-column roster and two-column cash, no page overflow PASS');
  // Verify actual painted pixels in the top gutter, not merely CSS declarations.
  // Exercise the real generated dialogs, including narrow phones.
  for(const width of [360,400,420,800,1100]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:740,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   await evalInPage('location.href="/sky-layout-test";true');
   await until(async()=>{try{return await evalInPage('location.pathname==="/sky-layout-test"&&document.readyState==="complete"');}catch{return false;}});
   for(const dialogId of ['d1SystemStatusDialog','d1NoticeHistory']){
    const mask=await evalInPage(`(()=>{const d=document.getElementById("${dialogId}"),h=d.querySelector(".stage-dialog-toolbar"),close=h.querySelector(".stage-dialog-top-close");const filler=document.createElement("div");filler.id="stickyMaskFixture";filler.style.cssText="height:1600px;min-height:1600px;background:#b50050";h.after(filler);d.showModal();const initial=h.getBoundingClientRect().top;d.scrollTop=200;const a=h.getBoundingClientRect(),b=d.getBoundingClientRect(),c=close.getBoundingClientRect(),s=getComputedStyle(h),pad=parseFloat(getComputedStyle(d).paddingTop);return {scroll:d.scrollTop,fixed:Math.abs(a.top-initial)<=1,gap:a.top-b.top,pad,bg:s.backgroundColor,shadow:s.boxShadow,close:document.elementFromPoint((c.left+c.right)/2,(c.top+c.bottom)/2)===close,x:Math.round((a.left+a.right)/2),y:Math.round((a.top+b.top)/2)};})()`);
    assert.ok(mask.scroll>=190&&mask.fixed&&mask.gap>2&&mask.gap<=32&&mask.pad<=31&&mask.close,JSON.stringify(mask));
    assert.equal(mask.bg,'rgb(255, 255, 255)');assert.equal(mask.shadow,'rgb(255, 255, 255) 0px -16px 0px 16px');
    const shotId=++seq;const shot=await new Promise(resolve=>{pending.set(shotId,resolve);ws.send(JSON.stringify({id:shotId,method:'Page.captureScreenshot',params:{format:'png',clip:{x:mask.x,y:mask.y,width:1,height:1,scale:1}}}));});assert.ok(!shot.error&&shot.result?.data);
    const pixel=await evalInPage('new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>{const c=document.createElement("canvas");c.width=c.height=1;const ctx=c.getContext("2d");ctx.drawImage(i,0,0);resolve(Array.from(ctx.getImageData(0,0,1,1).data));};i.onerror=reject;i.src='+JSON.stringify('data:image/png;base64,'+shot.result.data)+';})');
    assert.deepEqual(pixel,[255,255,255,255],JSON.stringify({width,dialogId,mask,pixel}));
    await evalInPage('document.getElementById('+JSON.stringify(dialogId)+').close();document.getElementById("stickyMaskFixture").remove();true');
   }
  }
  console.log('Sky sticky dialog top gutter: real Chromium painted white, fixed header and Close hit target at 360/400/420/800/1100px PASS');
  // Actual standalone visitor cards with three admin actions. Test both fold
  // width and wide tablet, not just the outer shell or a fabricated button.
  // Preserve the existing compact 30px stage-ui button-height contract.
  for(const width of [400,420,680,800,1100]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:740,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   await evalInPage('location.href="/standalone-admin-test";true');
   await until(async()=>{try{return await evalInPage('location.pathname==="/standalone-admin-test"&&document.querySelectorAll("#visitorAdminCards article").length===14&&!document.getElementById("visitorAdminRefresh").disabled');}catch{return false;}});
   const geo=await evalInPage('(()=>{const list=document.getElementById("visitorAdminCards"),c=list.querySelector("article"),info=c.querySelector(".participant-card-info"),act=c.querySelector(".participant-card-buttons");info.append(Object.assign(document.createElement("p"),{textContent:"架空の長い連絡事項です。".repeat(8)}));const r=c.getBoundingClientRect(),s=list.children[1].getBoundingClientRect(),i=info.getBoundingClientRect(),a=act.getBoundingClientRect(),buttons=[...act.querySelectorAll("button")].map(b=>b.getBoundingClientRect());return {width:innerWidth,list:list.clientWidth,side:s.left>r.left+10&&Math.abs(r.top-s.top)<2,stack:a.top>=i.bottom-1,fullInfo:i.width>=r.width-25,buttons:buttons.length,fit:buttons.every(b=>b.left>=r.left&&b.right<=r.right+1&&b.height>=29),rects:buttons.map(b=>[b.left,b.right,b.height]),card:[r.left,r.right],overflow:document.documentElement.scrollWidth>innerWidth,scrolling:getComputedStyle(list).overflowY};})()');
   assert.equal(geo.side,false,JSON.stringify(geo));assert.equal(geo.buttons,3);assert.ok(geo.fit&&!geo.overflow&&geo.scrolling==='visible',JSON.stringify(geo));assert.ok(geo.stack&&geo.fullInfo,JSON.stringify(geo));if(width>=680)assert.ok(geo.list>=Math.min(width-60,880),JSON.stringify(geo));
   // Verify actual standalone roster/schedule markup and CSS with representative
   // long content, independent of live credentials and external API.
   for(const [url,listId,cardClass] of [['/native-layout-participant-test','participantViewCards','participant-card-item'],['/sky-schedule-layout-test','scheduleList','schedule-card']]){
    await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"&&!!document.getElementById('+JSON.stringify(listId)+')');}catch{return false;}});
    const layout=await evalInPage(`(()=>{const list=document.getElementById("${listId}");list.hidden=false;for(let i=0;i<4;i++){const c=document.createElement("article");c.className="${cardClass}";c.textContent="架空の長い名前と開催情報"+i;list.append(c);}const r=list.children[0].getBoundingClientRect(),b=list.children[1].getBoundingClientRect();return {side:b.left>r.left+10&&Math.abs(b.top-r.top)<2,width:r.width,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
    assert.equal(layout.side,false,JSON.stringify(layout));assert.ok(!layout.overflow&&layout.width>=250,JSON.stringify(layout));
   }
  }
  console.log('Sky roster layouts: actual admin cards/actions and standalone participant/schedule shells at 420/680/800/1100px PASS');
  // Actual management-dialog and standalone HTML: compact right-aligned actions,
  // shared refresh/close header and mocked SDK call, no real LINE message.
  {
   for(const width of [320,360,400,680,920]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:740,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   for(const url of ['/sky-layout-test','/sky-schedule-layout-test']){
    await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"');}catch{return false;}});
    const geo=await evalInPage(`(async()=>{const $=id=>document.getElementById(id),d=$("scheduleDialog");if(d.tagName==="DIALOG"){const script=document.createElement("script");script.src="/dialog-close.js";await new Promise((ok,no)=>{script.onload=ok;script.onerror=no;document.head.append(script);});d.showModal();}const a=$("scheduleAdd"),c=$("scheduleCopy"),b=$("scheduleLineShare"),r=$("scheduleReload"),close=$(d.tagName==="DIALOG"?"scheduleClose":"schedulePageClose"),t=b.parentElement.getBoundingClientRect(),buttons=[a,c,b],rects=buttons.map(x=>x.getBoundingClientRect()),rr=r.getBoundingClientRect(),cr=close.getBoundingClientRect();return {order:a.nextElementSibling===c&&c.nextElementSibling===b&&b.nextElementSibling===null,compact:buttons.every((x,i)=>getComputedStyle(x).flexGrow==="0"&&rects[i].width>0&&rects[i].width<t.width-2),right:rects.every((v,i)=>v.left>=t.left-1&&v.right<=t.right+1&&Math.abs(Math.max(...rects.filter(q=>Math.abs(q.top-v.top)<3).map(q=>q.right))-t.right)<=2),header:r.parentElement===close.parentElement&&r.nextElementSibling===close&&rr.width>0&&cr.width>0&&rr.right<=cr.left+1&&Math.abs(rr.top+rr.height/2-cr.top-cr.height/2)<=3&&rr.left>=0&&cr.right<=innerWidth+1,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
    assert.ok(geo.order&&geo.compact&&geo.right&&geo.header&&!geo.overflow,JSON.stringify({url,width,geo}));
    if(width!==360)continue;
    const result=await evalInPage(`(async()=>{document.body.dataset.liffId="12345678-fictional";let sent=null;const d=document.getElementById("scheduleDialog");if(d.tagName==="DIALOG"){const stage=document.createElement("script");stage.src="/stage-ui.js";await new Promise((ok,no)=>{stage.onload=ok;stage.onerror=no;document.head.append(stage);});}else window.SMStageUX={isBusy:()=>false};window.liff={init:async()=>{},isInClient:()=>true,isLoggedIn:()=>true,isApiAvailable:()=>true,shareTargetPicker:async m=>{sent=m;return {status:"success"};}};const script=document.createElement("script");script.src="/d1-local-ui.js";await new Promise((ok,no)=>{script.onload=ok;script.onerror=no;document.head.append(script);});window.SMD1LocalUI.bindScheduleShare(()=>true);window.SMD1LocalUI.scheduleShareReady(true);document.getElementById("scheduleLineShare").click();for(let i=0;i<20&&!sent;i++)await new Promise(ok=>setTimeout(ok,10));return {uri:sent?.[0].contents.footer.contents[0].action.uri,disabled:document.getElementById("scheduleLineShare").disabled};})()`);
    assert.equal(result.uri,'https://liff.line.me/12345678-fictional?entry=attendance');assert.equal(result.disabled,false);
    // Exercise the actual notice-clearing listener with trusted Chromium input.
    // Keep the uncertain share warning, even when the user performs a new action.
    const noticeCheck=await evalInPage(`(async()=>{const $=id=>document.getElementById(id),d=$("scheduleDialog"),n=$("schedulePageStatus")||$("scheduleCopyStatus"),load=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src="/"+src;s.onload=ok;s.onerror=no;document.head.append(s);});await load("d1-ui-interaction.js");const b=document.createElement("button");b.type="button";b.id="qaNoticeAction";b.textContent="検査操作";d.append(b);return {success:n.classList.contains("stage-system-message--success"),region:d.tagName==="DIALOG"?n.parentElement.classList.contains("stage-message-region"):!!(n.compareDocumentPosition($("scheduleMonth"))&Node.DOCUMENT_POSITION_FOLLOWING)};})()`);
    assert.deepEqual(noticeCheck,{success:true,region:true});
    const trustedNoticeClick=async()=>{const point=await evalInPage('(()=>{const b=document.getElementById("qaNoticeAction");b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');for(const type of ['mousePressed','mouseReleased']){const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Input.dispatchMouseEvent',params:{type,...point,button:'left',clickCount:1}}));});assert.ok(!response.error);}};
    await trustedNoticeClick();
    assert.equal(await evalInPage('(document.getElementById("schedulePageStatus")||document.getElementById("scheduleCopyStatus")).textContent'),'');
    await evalInPage('window.liff.shareTargetPicker=async()=>{throw Error("fictional uncertain share")};document.getElementById("scheduleLineShare").click()');
    await until(()=>evalInPage('(document.getElementById("schedulePageStatus")||document.getElementById("scheduleCopyStatus")).textContent.includes("共有結果を確認できません")'));
    await trustedNoticeClick();
    assert.ok(await evalInPage('(document.getElementById("schedulePageStatus")||document.getElementById("scheduleCopyStatus")).textContent.includes("共有結果を確認できません")'));
    await evalInPage('(()=>{const month=document.getElementById("scheduleMonth");month.replaceChildren(new Option("2099-12","2099-12"));month.value="2099-12";month.disabled=false;Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.qaCopied=text;}}});SMD1LocalUI.schedule([{date:"2099-12-25",startTime:"09:00",endTime:"13:00",place:"架空体育館"}],"2099-12");document.getElementById("scheduleCopy").click();})()');
    await until(()=>evalInPage('(document.getElementById("schedulePageStatus")||document.getElementById("scheduleCopyStatus")).textContent.includes("日程をコピーしました")'));
    assert.ok(await evalInPage('window.qaCopied.includes("架空体育館")'));
    await trustedNoticeClick();
    assert.equal(await evalInPage('(document.getElementById("schedulePageStatus")||document.getElementById("scheduleCopyStatus")).textContent'),'');
   }
   }
  }
  console.log('Schedule: actual management and standalone DOM, compact actions/header at 320/360/680/920px and mocked SDK send PASS');
  // Real generated developer menu and form, with mock transport only.
  await evalInPage('location.href="/sky-layout-test";true');
  await until(async()=>{try{return await evalInPage('location.pathname==="/sky-layout-test"&&document.readyState==="complete"');}catch{return false;}});
  const manualUI=await evalInPage(`(async()=>{
   const $=id=>document.getElementById(id),open=$("d1ManualMemberOpen"),d=$("d1ManualMemberDialog"),f=$("d1ManualMemberForm"),save=$("d1ManualMemberSave"),status=$("d1ManualMemberStatus"),calls=[];
   let mode="success";
   window.SMD1Transport={call:async(path,body)=>{calls.push([path,body]);if(path.endsWith("-lookup"))return {status:mode==="committed"?"committed":"none"};if(mode==="unknown")throw Error();return {status:"approved",role:"member",operationId:body.operationId};}};
   const script=document.createElement("script");script.src="/d1-manual-member.js";await new Promise((ok,no)=>{script.onload=ok;script.onerror=no;document.head.append(script);});
   const ui=window.SMD1ManualMember;ui.setup({developerAvailable:false,memberManagementAvailable:true});const denied=open.hidden&&open.disabled;
   ui.setup({developerAvailable:true,memberManagementAvailable:true});$("manageDialog").showModal();const group=$("d1GroupConfigOpen");group.hidden=false;group.disabled=false;const gr=group.getBoundingClientRect(),mr=open.getBoundingClientRect(),adjacent=group.nextElementSibling===open&&Math.abs(gr.top-mr.top)<2&&gr.right<=mr.left&&mr.right<=innerWidth;open.click();await new Promise(r=>setTimeout(r,0));
   const invalid=save.disabled,rect=d.getBoundingClientRect(),fits=rect.left>=0&&rect.right<=innerWidth;
   const fill=(kana="")=>{$("d1ManualMemberLine").value="U"+"e7".repeat(16);$("d1ManualMemberName").value="架空 太郎";$("d1ManualMemberKana").value=kana;f.dispatchEvent(new Event("input",{bubbles:true}));};
   fill();const confirmationRequired=save.disabled;$("d1ManualMemberConfirm").checked=true;f.dispatchEvent(new Event("change",{bubbles:true}));const enabled=!save.disabled;
   save.click();await new Promise(r=>setTimeout(r,0));const success=status.className.includes("success")&&$("d1ManualMemberLine").value===""&&save.disabled;
   const sent=calls.find(x=>x[0].endsWith("-register"))?.[1];mode="unknown";fill("カクウタロウ");$("d1ManualMemberConfirm").checked=true;f.dispatchEvent(new Event("change",{bubbles:true}));save.click();await new Promise(r=>setTimeout(r,0));const uncertain=save.disabled&&status.className.includes("error");
   mode="committed";$("d1ManualMemberLookup").click();await new Promise(r=>setTimeout(r,0));const recovered=status.className.includes("success")&&$("d1ManualMemberLine").value==="";
   $("d1ManualMemberClose").click();const returns=!d.open&&$("manageDialog").open;
   return {denied,invalid,fits,adjacent,confirmationRequired,enabled,success,uncertain,recovered,returns,optionalKana:sent?.nameKana===""&&calls.filter(x=>x[0].endsWith("-register"))[1]?.[1].nameKana==="カクウタロウ",normalized:sent?.displayName==="架空太郎"&&sent?.identityConfirmed===true,registerCalls:calls.filter(x=>x[0].endsWith("-register")).length};
  })()`);
  assert.deepEqual(manualUI,{denied:true,invalid:true,fits:true,adjacent:true,confirmationRequired:true,enabled:true,success:true,uncertain:true,recovered:true,returns:true,optionalKana:true,normalized:true,registerCalls:2});
  console.log('Manual member registration: generated 360px developer form, role visibility, identity confirmation, success/reset, unknown/lookup and close PASS');

  const proxyUI=await evalInPage(`(async()=>{
   const $=id=>document.getElementById(id),prefix='d1ProxyAttendance',open=$(prefix+'Open'),d=$('participantDialog'),pick=$('participantPractice'),list=$(prefix+'Cards'),save=$(prefix+'Save'),status=$(prefix+'Status'),search=$('participantTabsSearch'),form=$(prefix+'Form'),calls=[];
   const day={practiceId:'PR-proxy-fictional',date:'2099-12-25',startTime:'09:00',endTime:'13:00',place:'架空体育館',version:2};
   let members=[{memberId:'M-proxy-one',name:'架空太郎',nameKana:'カクウタロウ',canChooseDuty:false},{memberId:'M-proxy-two',name:'架空花子',nameKana:'カクウハナコ',canChooseDuty:true}],mode='success';
   window.SMStageUX={isBusy:()=>false};
   window.SMD1Transport={call:async(path,body)=>{calls.push([path,body]);if(path.endsWith('-candidates'))return {practiceId:body.practiceId,practices:[day],members:body.practiceId?members:[],canChooseUndecided:!!body.practiceId,recovered:mode==='recovered'};if(mode==='unknown')throw Error();members=members.filter(m=>m.memberId!==body.participantId);return {...body,version:0};}};
   const load=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src='/'+src;s.onload=ok;s.onerror=no;document.head.append(s);});
   await load('date-format.js');await load('d1-local-ui.js');await load('d1-proxy-attendance.js');const ui=window.SMD1ProxyAttendance;
   let current='';const sync=()=>ui.sync({practiceId:current,available:!!current,refresh:sync,reload:async()=>{}});
   ui.setup({role:'member',participationAvailable:true});sync();const denied=open.disabled;
   ui.setup({role:'duty',participationAvailable:true});d.showModal();sync();open.click();await new Promise(r=>setTimeout(r,0));
   const blank=open.disabled&&list.children.length===0&&d.open&&calls.length===0;
   pick.replaceChildren(new Option(day.place,day.practiceId));pick.value=current=day.practiceId;sync();open.click();await new Promise(r=>setTimeout(r,0));
   const kana=list.textContent.includes('カクウタロウ')&&list.textContent.includes('カクウハナコ');
   search.value='かくうたろう';search.dispatchEvent(new Event('input'));const filtered=list.querySelectorAll('article').length===1&&list.textContent.includes('架空太郎');
   list.querySelector('button').click();const explicit=save.disabled&&!form.hidden;
   form.querySelector('[data-proxy-choice="attend"]').click();const noDuty=!Array.from($(prefix+'Category').options).some(o=>o.value==='duty');
   form.querySelector('[data-proxy-choice="undecided"]').click();save.click();const confirmation=$(prefix+'Confirm').open;$(prefix+'ConfirmOk').click();await new Promise(r=>setTimeout(r,0));
   const expectedEmpty=!list.textContent.includes('架空太郎');search.value='';search.dispatchEvent(new Event('input'));const registered=status.className.includes('success')&&expectedEmpty&&list.textContent.includes('架空花子')&&open.getAttribute('aria-pressed')==='true';
   const sent=calls.find(x=>x[0].endsWith('/add'))?.[1];list.querySelector('button').click();form.querySelector('[data-proxy-choice="attend"]').click();const duty=Array.from($(prefix+'Category').options).some(o=>o.value==='duty');
   mode='unknown';save.click();$(prefix+'ConfirmOk').click();await new Promise(r=>setTimeout(r,0));const uncertain=save.disabled&&status.className.includes('error')&&list.children.length===0;
   mode='recovered';members=[];$('participantReload').click();sync();await new Promise(r=>setTimeout(r,0));const recovered=status.className.includes('success')&&!list.querySelector('article');
   // close events are queued by the browser. Drain the real controller close
   // before the following independent notice fixture opens the same dialog.
   const closed=new Promise(resolve=>d.addEventListener('close',resolve,{once:true}));
   d.close();await closed;const returns=!d.open&&$('manageDialog').open;
   return {denied,blank,kana,filtered,explicit,noDuty,duty,confirmation,registered,uncertain,recovered,returns,sent:sent?.attendanceStatus==='undecided'&&sent?.participantId==='M-proxy-one'&&sent?.practiceVersion===2,adds:calls.filter(x=>x[0].endsWith('/add')).length};
  })()`);
  assert.deepEqual(proxyUI,{denied:true,blank:true,kana:true,filtered:true,explicit:true,noDuty:true,duty:true,confirmation:true,registered:true,uncertain:true,recovered:true,returns:true,sent:true,adds:2});
  console.log('Managed proxy attendance: actual generated browser, blank date, kana/search, explicit answer/category, confirm, success/removal, unknown/lookup, role visibility PASS');
  // Controller behavior above is retained; trusted-input fixture isolates the
  // shared notice policy from further API calls and registration state changes.
  await evalInPage(`(async()=>{const d=document.getElementById("participantDialog"),n=document.getElementById("d1ProxyAttendanceStatus"),s=document.createElement("script");s.src="/d1-ui-interaction.js";await new Promise((ok,no)=>{s.onload=ok;s.onerror=no;document.head.append(s);});d.showModal();document.getElementById("d1ProxyAttendancePanel").hidden=false;const b=document.createElement("button");b.type="button";b.id="qaProxyNoticeAction";b.textContent="検査操作";d.append(b);n.hidden=false;n.removeAttribute("data-sky-transient");n.className="stage-system-message stage-system-message--success";n.textContent="架空登録完了";})()`);
  const trustedProxyNoticeClick=async()=>{const point=await evalInPage('(()=>{const b=document.getElementById("qaProxyNoticeAction");b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');for(const type of ['mousePressed','mouseReleased']){const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Input.dispatchMouseEvent',params:{type,...point,button:'left',clickCount:1}}));});assert.ok(!response.error);}};
  await trustedProxyNoticeClick();
  assert.equal(await evalInPage('document.getElementById("d1ProxyAttendanceStatus").textContent'),'');
  await evalInPage('(()=>{const n=document.getElementById("d1ProxyAttendanceStatus");n.removeAttribute("data-sky-transient");n.className="stage-system-message stage-system-message--warning";n.textContent="架空登録済み・一覧更新失敗";})()');
  await trustedProxyNoticeClick();
  assert.equal(await evalInPage('document.getElementById("d1ProxyAttendanceStatus").textContent'),'架空登録済み・一覧更新失敗');
  await evalInPage('document.getElementById("qaProxyNoticeAction").remove();document.getElementById("d1ProxyAttendancePanel").hidden=true;document.getElementById("participantDialog").close()');
  // Fixed baseline inventory: #899 screen IDs minus the approved duplicate visitor screen.
  const requiredScreenIds=['manageDialog','stageRegistrationDialog','stageRolePreviewDialog','memberAccessDialog','cashDialog','visitorDialog','visitorAdminDialog','participantDialog','scheduleDialog','parkingDialog','ledgerDialog','receiptPreviewDialog','d1ArchiveDialog','d1ReceiptReviewDialog','d1MatchArchiveDialog','d1ArchiveHub','d1ManualMemberDialog','d1AuditDialog','d1AuditHistoryDialog','d1LineQuotaDialog','d1SystemStatusDialog','d1NoticeHistory','d1FollowPlanDialog','d1GroupConfigDialog','d1TournamentDialog','d1PersonalInfoDialog'];
  // Shared select availability colors, actual generated markup/styles across all
  // entry routes (including management dialog and standalone pages, and dark gacha).
  for(const width of [360,400]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   const pages=['live.html','registration.html','attendance.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html','guest.html','my-smash.html','my-smash-gacha.html'];
   let checked=0;
   for(const name of pages){
    const url='/sky-select-state/'+name;
    await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"');}catch{return false;}});
    assert.equal(await evalInPage("innerWidth"),width);
    // Use the actual generated styles, including the legacy cascade and the
    // screen toolbar constructed from original heading/control nodes.
    if(generated[name].includes('dialog-close.js')){
     await evalInPage(`new Promise((ok,no)=>{const s=document.createElement('script');s.src='/dialog-close.js';s.onload=ok;s.onerror=no;document.head.append(s);})`);
    }
    const titles=await evalInPage(`(()=>[...document.querySelectorAll('h1,.stage-dialog-toolbar>h2')].map(e=>{const s=getComputedStyle(e);return {tag:e.tagName,label:e.textContent.trim(),font:s.fontSize,line:s.lineHeight};}))()`);
    assert.ok(titles.some(t=>t.tag==='H1'),name+' primary title missing');
    if(['match.html','match-view.html','guest.html'].includes(name)){
     assert.equal(await evalInPage('document.title'),'全スマ対戦表');
     const matchHeading=await evalInPage(`(()=>{const h=document.querySelector('h1'),copy=h.cloneNode(true);copy.querySelectorAll('.sky-legacy-symbol').forEach(n=>n.remove());const qr=document.getElementById('accessQrHeader');if(qr)qr.hidden=false;const box=h.getBoundingClientRect(),buttons=[...h.parentElement.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {id:b.id,left:r.left,right:r.right,top:r.top,bottom:r.bottom};});return {label:copy.textContent.trim(),icon:h.dataset.skyIcon,box:{left:box.left,right:box.right,top:box.top,bottom:box.bottom},buttons};})()`);
     assert.equal(matchHeading.label,'全スマ対戦表');assert.equal(matchHeading.icon,'match');
     assert.deepEqual(matchHeading.buttons.map(b=>b.id),name==='guest.html'?['guestRefresh']:['accessQrButton','matchClose']);
     assert.ok(matchHeading.buttons.every(b=>b.left>=matchHeading.box.right-1&&b.right<=width+1&&b.top<matchHeading.box.bottom&&b.bottom>matchHeading.box.top),JSON.stringify({name,width,matchHeading}));
    }
    if(name==='my-smash-gacha.html'){
     assert.ok(titles.some(t=>t.tag==='H1'&&Math.abs(parseFloat(t.font)-Math.min(21,Math.max(10,width*.031)))<.1),JSON.stringify({name,width,titles}));
    }else{
     assert.ok(titles.every(t=>t.font==='20px'&&t.line==='26px'),JSON.stringify({name,width,titles}));
     if(name==='live.html'){
     assert.ok(titles.filter(t=>t.tag==='H2').length>=11,JSON.stringify(titles));
     const report=await evalInPage(`(()=>{const out=[];for(const d of document.querySelectorAll('dialog[data-popup-kind="screen"]')){const h=d.querySelector('h2'),s=getComputedStyle(h),before=getComputedStyle(h,'::before'),after=getComputedStyle(h,'::after');out.push({id:d.id,icon:h.dataset.skyIcon||'',color:s.color,style:s.fontStyle,weight:s.fontWeight,speed:after.content!=='none'&&after.backgroundImage!=='none',sprite:before.backgroundImage!=='none',toolbar:!!h.closest('.stage-dialog-toolbar')});}return out;})()`);
     // Do not allow a missing screen to pass merely because a minimum count
     // remains. Every existing ordinary screen ID must retain its own heading.
     assert.deepEqual(report.map(t=>t.id).sort(),requiredScreenIds.slice().sort(),JSON.stringify(report));
     assert.ok(report.every(t=>t.icon&&t.color==='rgb(18, 84, 132)'&&t.style==='italic'&&Number(t.weight)>=700&&t.speed&&t.sprite&&t.toolbar),JSON.stringify(report));
     await evalInPage(`new Promise((ok,no)=>{const s=document.createElement('script');s.src='/stage-ui.js';s.onload=ok;s.onerror=no;document.head.append(s);})`);
     const placement=await evalInPage(`(async()=>{const d=document.getElementById('participantDialog'),home=document.getElementById('stageHomeMessageRegion'),h=d.querySelector('.stage-dialog-toolbar'),status=document.getElementById('participantNotice');d.showModal();const region=SMStageUX.messageRegion(d);SMStageUX.showWarningNotice('架空警告');const p=SMStageUX.showError(Error('架空エラー'));document.getElementById('stageErrorOkay').click();await p;const result={same:region===SMStageUX.messageRegion(d),status:status.parentElement===region,warn:!!region.querySelector('.stage-inline-warning'),red:!!region.querySelector('.stage-inline-error'),outside:!h.contains(region)&&h.compareDocumentPosition(region)&Node.DOCUMENT_POSITION_FOLLOWING,buttons:[...h.querySelectorAll('button')].at(-1)?.id==='participantClose'};d.close();SMStageUX.showWarningNotice('架空ホーム警告');result.home=!!home.querySelector('.stage-inline-warning');return result;})()`);
     assert.deepEqual(placement,{same:true,status:true,warn:true,red:true,outside:4,buttons:true,home:true});
    }
    }
    console.log('Sky actual title styles: '+name+' '+width+'px '+JSON.stringify(titles));
    const result=await evalInPage(`(()=>{const controls=[...document.querySelectorAll("select")],errors=[];for(const e of controls){
      const before=e.disabled,aria=e.getAttribute("aria-disabled"),value=e.value,options=e.options.length;
      const read=()=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,fg:s.color,scheme:s.colorScheme};};
      e.disabled=false;e.removeAttribute("aria-disabled");const active=read(),effective=e.matches(":disabled");
      e.disabled=true;const disabled=read();
      e.disabled=false;e.setAttribute("aria-disabled","true");const ariaDisabled=read();
      e.disabled=before;if(aria===null)e.removeAttribute("aria-disabled");else e.setAttribute("aria-disabled",aria);
      const restored=read(),wasDisabled=e.matches(":disabled")||aria==="true";
      if(active.bg!==(effective?"rgb(232, 237, 242)":"rgb(255, 255, 255)")||disabled.bg!=="rgb(232, 237, 242)"||ariaDisabled.bg!=="rgb(232, 237, 242)"||restored.bg!==(wasDisabled?"rgb(232, 237, 242)":"rgb(255, 255, 255)")||active.scheme!=="light"||disabled.scheme!=="light"||e.value!==value||e.options.length!==options)errors.push({id:e.id,active,disabled,ariaDisabled,restored,wasDisabled});
     }return {count:controls.length,errors};})()`);
    assert.deepEqual(result.errors,[],JSON.stringify({name,result}));checked+=result.count;
    const widths=await evalInPage(`(()=>{const $=id=>document.getElementById(id),errors=[],seen=[];function reveal(e){for(let n=e;n;n=n.parentElement){n.hidden=false;if(n.tagName==='DETAILS')n.open=true;}}function check(ids,labels){const first=$(ids[0]);if(!first){errors.push(['missing',ids[0]]);return;}const row=first.parentElement,d=first.closest('dialog');reveal(first);if(d&&!d.open)d.showModal();const r=row.getBoundingClientRect(),st=getComputedStyle(row),left=r.left+parseFloat(st.borderLeftWidth)+parseFloat(st.paddingLeft),right=r.right-parseFloat(st.borderRightWidth)-parseFloat(st.paddingRight);const cells=ids.map(id=>$(id)),rects=cells.map(e=>e.getBoundingClientRect());if(cells.some(e=>e.parentElement!==row)||rects.some(x=>x.width<=0||x.left<left-2||x.right>right+2))errors.push(['bounds',ids,rects.map(x=>[x.left,x.right]),left,right]);if(Math.abs(Math.max(...rects.map(x=>x.right))-right)>2)errors.push(['unused width',ids,right,rects.map(x=>x.right)]);for(let i=1;i<rects.length;i++)if(rects[i].top<rects[i-1].bottom-2&&rects[i].left<rects[i-1].right-1)errors.push(['overlap',ids]);if(labels&&labels.some(([id,label])=>$(id).textContent.trim()!==label))errors.push(['month label',ids]);seen.push(ids[0]);if(d&&d.open)d.close();}
     const page=${JSON.stringify(name)};
     if(page==='live.html'){check(['scheduleMonth','schedulePrevMonth','scheduleNextMonth'],[['schedulePrevMonth','‹ 前月'],['scheduleNextMonth','翌月 ›']]);check(['ledgerMonth','prevMonth','nextMonth','newLedgerRow'],[['prevMonth','‹ 前月'],['nextMonth','翌月 ›']]);check(['d1AuditPeriod','d1AuditGroup']);check(['d1NoticeMonth','d1NoticeRefresh']);check(['d1TournamentYear','d1TournamentRefresh']);check(['visitorAdminPractice','visitorAdminRefresh']);check(['participantPractice']);}
     if(page==='schedule-master.html')check(['scheduleMonth','schedulePrevMonth','scheduleNextMonth'],[['schedulePrevMonth','‹ 前月'],['scheduleNextMonth','翌月 ›']]);
     if(page==='attendance.html')check(['attendanceCalendarMonth','attendanceCalendarPrev','attendanceCalendarNext'],[['attendanceCalendarPrev','‹ 前月'],['attendanceCalendarNext','次月 ›']]);
     if(page==='visitor.html')check(['visitorMinePractice','visitorMineRefresh']);
     if(page==='visitor-admin.html')check(['visitorAdminPractice','visitorAdminRefresh']);
     if(page==='participants.html'||page==='participants-tall.html')check(['participantViewPractice','participantViewRefresh']);
     if(page==='match.html'){check(['matchPeopleState']);check(['groupMember1','groupMember2','groupMember3','addFixedGroup']);}
     if(page==='my-smash.html')check(['smashYear','smashReload']);
     if(page==='my-smash-gacha.html'){check(['smashAuditTarget','smashAuditRefresh']);check(['smashManagedFixedFilter','smashManagedFixedRefresh']);}
     return {seen,errors};})()`);
    assert.deepEqual(widths.errors,[],JSON.stringify({name,width,widths}));if(widths.seen.length)console.log('Sky selector remaining width '+name+' '+width+'px '+widths.seen.join(',')+' PASS');

    if(['live.html','schedule-master.html','visitor.html','visitor-admin.html','match.html','my-smash-gacha.html'].includes(name))assert.ok(result.count>0,name);
   }
   assert.ok(checked>=30,checked);console.log('Sky select states: exact '+width+' CSS px, actual generated pages, '+checked+' select controls, active white/disabled gray and restored value/state PASS');
  }
  // Read-only fixture: actual generated header/selector layout, including initial member dialog before data arrives.
  for(const width of [360,400,680]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   for(const name of ['live.html','registration.html','attendance.html','my-smash.html','my-smash-gacha.html']){
    const url='/sky-select-state/'+name;await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"');}catch{return false;}});
    const result=await evalInPage(`(async()=>{const $=id=>document.getElementById(id),issues=[];function check(a,c){const x=$(a),y=$(c),r=x.getBoundingClientRect(),s=y.getBoundingClientRect();if(x.parentElement!==y.parentElement||r.width<=0||s.width<=0||r.right>s.left+1||r.left< -1||s.right>innerWidth+1||Math.abs(r.top+r.height/2-s.top-s.height/2)>3)issues.push([a,c]);}function expose(id){for(let n=$(id);n;n=n.parentElement){n.hidden=false;if(n.tagName==='DETAILS')n.open=true;}}
     const name=${JSON.stringify(name)};if(name==='live.html'){const script=document.createElement('script');script.src='/dialog-close.js';await new Promise((ok,no)=>{script.onload=ok;script.onerror=no;document.head.append(script);});for(const key of ['d1Archive','d1MatchArchive','d1LineQuota','d1SystemStatus','d1FollowPlan','d1GroupConfig','memberAccess']){const d=$(key+'Close').closest('dialog');d.showModal();check(key+'Refresh',key+'Close');d.close();}const roster=$('participantClose').closest('dialog');roster.showModal();check('participantReload','participantClose');check('participantTabsSearch','d1ProxyAttendanceOpen');roster.close();}
     else if(name==='registration.html')check('registrationRefresh','registrationClose');else if(name==='attendance.html')check('attendanceReload','attendanceClose');else if(name==='my-smash.html'){expose('smashTitlesRefresh');const r=$('smashTitlesRefresh').getBoundingClientRect(),s=$('smashTitlesDetails').getBoundingClientRect();if(r.width<=0||r.right<s.right-2||r.width>=s.width)issues.push(['smashTitlesRefresh']);}
     else {expose('smashAuditRefresh');check('smashGachaRefresh','smashClose');check('smashAuditTarget','smashAuditRefresh');}
     const compact={"attendance.html":["attendanceParticipants","attendanceReload","attendanceClose"],"my-smash.html":["smashClose","smashReload","smashTitlesRefresh"],"my-smash-gacha.html":["smashGachaRefresh","smashClose","smashAuditRefresh"]}[name]||[];
     for(const id of compact){expose(id);const b=$(id),h=b.getBoundingClientRect().height;if(getComputedStyle(b).minHeight!=='30px'||h<29||h>31)issues.push(['compact',id,h,getComputedStyle(b).minHeight]);}
     if(name==='attendance.html'){expose('attendanceAttend');if(getComputedStyle($('attendanceAttend')).minHeight!=='76px')issues.push(['attendance-choice']);}
     if(name==='my-smash-gacha.html'){expose('smashDraw');if($('smashDraw').getBoundingClientRect().height<100)issues.push(['special-gacha-trigger']);}
     if(document.documentElement.scrollWidth>innerWidth)issues.push(['overflow']);return issues;})()`);
    assert.deepEqual(result,[],JSON.stringify({name,width,result}));
   }
  }
  console.log('D1 toolbar layout: initial screen/header and selector order at 360/400/680px PASS');
  // #899 actual generated management header and roster geometry.
  for(const width of [360,400,680]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   for(const name of ['live.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html']){
    const url='/sky-select-state/'+name;await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"');}catch{return false;}});
    const result=await evalInPage(`(async()=>{
     const load=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src='/'+src;s.onload=ok;s.onerror=no;document.head.append(s);});
     const next=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
     const page=${JSON.stringify(name)};
     if(page==='live.html')await load('dialog-close.js');
     await load('d1-sky-header-fit.js');
     const issues=[],seen=[];
     function inspect(bar){
      const h=bar.querySelector(':scope > h1,:scope > h2'),buttons=[...bar.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0&&b.getBoundingClientRect().height>0);
      const r=h.getBoundingClientRect(),p=bar.getBoundingClientRect(),key=bar.closest('dialog')?.id||page;
      if(!buttons.length){issues.push({key,reason:'missing visible toolbar buttons'});return;}
      const f=parseFloat(getComputedStyle(h).fontSize);
      const metrics={key,mode:bar.dataset.skyFitHeader,font:f,titleWidth:h.clientWidth,scrollWidth:h.scrollWidth,barWidth:bar.clientWidth,buttons:buttons.map(b=>({id:b.id,w:b.offsetWidth,h:b.offsetHeight}))};
      if(bar.dataset.skyFitHeader!=='line'||f<12||f>20||h.scrollWidth>h.clientWidth+1||getComputedStyle(h).whiteSpace!=='nowrap'||buttons.some(b=>{const x=b.getBoundingClientRect();return x.left<r.right-1||x.right>p.right+1||Math.abs((x.top+x.bottom-r.top-r.bottom)/2)>4;}))issues.push(metrics);
      seen.push(metrics);
     }
     if(page==='live.html'){
      for(const d of document.querySelectorAll('dialog[data-popup-kind="screen"]')){
       const bar=d.querySelector(':scope > .stage-dialog-toolbar');if(!bar||d.hidden){issues.push({key:d.id,reason:'missing or hidden screen toolbar'});continue;}
       if(!d.open)d.showModal();await next();inspect(bar);d.close();
      }
     }else{
      const qr=document.getElementById('accessQrHeader');if(qr)qr.hidden=false;
      await next();inspect(document.querySelector('[data-sky-fit-header]'));
     }
     return {issues,seen};
    })()`);
    assert.ok(result.seen.length>0,name);assert.deepEqual(result.issues,[],JSON.stringify({width,name,result}));
    if(name==='live.html')assert.deepEqual(result.seen.map(x=>x.key).sort(),requiredScreenIds.slice().sort(),JSON.stringify(result.seen));
    console.log('Management title one-row '+width+' '+name+' '+result.seen.map(x=>x.key+':'+x.font).join(',')+' PASS');
   }
  }
  for(const width of [360,400,680]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:800,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   // Match this viewport's fresh document, not a roster from the prior evaluation.
   const rosterUrl='/roster-admin-test?layout='+width;
   const navId=++seq,nav=await new Promise(resolve=>{pending.set(navId,resolve);ws.send(JSON.stringify({id:navId,method:'Page.navigate',params:{url:'http://127.0.0.1:'+server.address().port+rosterUrl}}));});
   assert.ok(!nav.error&&nav.result?.loaderId&&!nav.result.errorText,'Expected a fresh roster document at '+width+'px');
   try {
    await until(async()=>{try{return await evalInPage(`location.pathname+location.search===${JSON.stringify(rosterUrl)}&&document.readyState==='complete'&&innerWidth===${width}&&!!window.rosterTest&&!rosterTest.busy&&document.querySelectorAll("#participantCards .participant-card-item").length===4&&!!document.querySelector("#participantCards summary")`);}catch{return false;}});
   } catch (error) {
    throw new Error('Participant roster fixture not ready at '+width+'px',{cause:error});
   }
   await evalInPage('document.querySelector("#participantCards summary").click()');
   await until(()=>evalInPage('!!document.querySelector("#participantCards #participantEditForm")'));
   const editorLayout=await evalInPage(`(()=>{
    const f=document.getElementById('participantEditForm'),m=f.querySelector('#participantMemo').getBoundingClientRect(),dates=f.querySelector('.participant-card-details').getBoundingClientRect();
    const buttons=[...f.querySelectorAll('.modal-actions button')],boxes=buttons.map(b=>b.getBoundingClientRect()),border=f.closest('.participant-card-item').getBoundingClientRect();
    return {under:dates.top>=m.bottom&&Math.abs(dates.left-m.left)<=1,labels:buttons.map(b=>b.textContent),inside:boxes.every(r=>r.left>=border.left&&r.right<=border.right&&Math.abs(r.top-boxes[0].top)<=1)};
   })()`);
   assert.deepEqual(editorLayout,{under:true,labels:['削除','キャンセル','保存する'],inside:true},JSON.stringify({width,editorLayout}));
   const result=await evalInPage(`(()=>{
    document.querySelector('#participantTabs button').click();
    const list=document.getElementById('participantCards'),names=['架','架空非常に長い氏名の参加者','架空未定','架空欠席者'];
    const cards=[...list.querySelectorAll('.participant-card-item')];cards.forEach((card,i)=>{card.querySelector('.participant-card-name').textContent=names[i];card.querySelector('.participant-card-kana').textContent='カクウテストカナ';});
    function measures(){return [...list.querySelectorAll('.participant-card-item')].map(c=>{const chip=c.querySelector('.participant-card-attendance'),r=chip.getBoundingClientRect(),card=c.getBoundingClientRect();return {right:Math.round(card.right-r.right),label:chip.textContent,inside:r.left>=card.left&&r.right<=card.right};});}
    const closed=measures(),rem=()=>parseFloat(getComputedStyle(document.documentElement).fontSize);
    const measureMemo=c=>{
     const note=c.querySelector('.participant-card-memo'),kana=c.querySelector('.participant-card-kana'),nr=note.getBoundingClientRect(),kr=kana.getBoundingClientRect(),name=c.querySelector('.participant-card-name').getBoundingClientRect(),style=getComputedStyle(note);
     return note.previousElementSibling===kana&&nr.top>=kr.bottom-1&&Math.abs(nr.left-name.left)<=1&&note.childElementCount===0&&note.scrollWidth<=note.clientWidth+1&&style.color==='rgb(198, 40, 40)'&&style.fontSize==='12px'&&style.fontWeight==='400';
    };
    const nameOffsets=els=>els.map(c=>Math.round(c.querySelector('.participant-card-name').getBoundingClientRect().left-c.querySelector('.participant-card-person').getBoundingClientRect().left));
    const adminOffsets=nameOffsets(cards),adminMemo=measureMemo(cards[0])&&!cards[1].querySelector('.participant-card-memo');
    const adminWidth=adminOffsets[0]>0&&adminOffsets[0]<2*rem();
    const widthBefore=list.style.getPropertyValue('--roster-number-width');
    [...document.querySelectorAll('#participantTabs button')].find(b=>b.firstChild.textContent==='欠席').click();
    const filterStable=list.style.getPropertyValue('--roster-number-width')===widthBefore&&nameOffsets([...list.querySelectorAll('.participant-card-item')])[0]===adminOffsets[0];
    document.querySelector('#participantTabs button').click();
    for(const d of list.querySelectorAll('details'))d.open=true;const opened=measures();
    const viewer=document.createElement('div');viewer.id='participantViewCards';list.parentElement.append(viewer);
    const people=['attend','undecided','absent'].map((state,i)=>({name:names[i],nameKana:'カクウカナ',attendanceStatus:state,number:i===0?12:undefined,memo:i===0?'<strong>'+('長い備考'.repeat(24))+'</strong>':''}));
    window.SMD1LocalUI.sizeParticipantNumbers(viewer,people);for(const p of people)viewer.append(window.SMD1LocalUI.participantCard(p,'メンバー'));
    const view=[...viewer.children].map(c=>Math.round(c.getBoundingClientRect().right-c.querySelector('.participant-card-attendance').getBoundingClientRect().right));
    const viewOffsets=nameOffsets([...viewer.children]),viewMemo=measureMemo(viewer.firstElementChild)&&!viewer.children[1].querySelector('.participant-card-memo');
    return {closed,opened,view,adminOffsets,adminMemo,adminWidth,filterStable,viewOffsets,viewMemo};
   })()`);
   assert.equal(result.closed.length,4);assert.deepEqual(new Set(result.closed.map(x=>x.label)),new Set(['参加','未定','欠席']));
   for(const rows of [result.closed,result.opened]){assert.ok(rows.every(x=>x.inside));assert.ok(Math.max(...rows.map(x=>x.right))-Math.min(...rows.map(x=>x.right))<=1,JSON.stringify(result));}
   assert.ok(result.adminMemo&&result.adminWidth&&result.filterStable&&result.viewMemo,JSON.stringify(result));
   assert.ok(new Set(result.adminOffsets).size===1&&new Set(result.viewOffsets).size===1&&result.adminOffsets[0]===result.viewOffsets[0],JSON.stringify(result));
   assert.ok(Math.max(...result.view)-Math.min(...result.view)<=1,JSON.stringify(result));console.log('Participant card right-edge '+width+'px actual management/opened/shared viewer PASS');
  }

  // Read-only layout smoke for the complete generated release-page inventory.
  // Script-free markup intentionally tests layout shells, not real auth or workflow.
  // A shortened viewport models reduced usable height, not an actual IME.
  for(const height of [800,480]){
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width:400,height,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   const pages=['live.html','registration.html','attendance.html','visitor.html','visitor-admin.html','schedule-master.html','participants.html','participants-tall.html','match.html','match-view.html','guest.html','my-smash.html','my-smash-gacha.html'];
   let count=0,skipped=[];
   for(const name of pages){
    const url='/sky-select-state/'+name;await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"');}catch{return false;}});
    assert.equal(await evalInPage('innerWidth'),400);assert.equal(await evalInPage('innerHeight'),height);
    const result=await evalInPage('(()=>{const issues=[],skipped=[],seen=[];const fit=r=>r.left>=-1&&r.right<=innerWidth+1;const inspect=(root,label)=>{const r=root.getBoundingClientRect();if(!fit(r))issues.push([label,"bounds",r.left,r.right]);if(root.tagName==="DIALOG"&&(r.top< -1||r.bottom>innerHeight+1))issues.push([label,"height",r.top,r.bottom]);};if(document.documentElement.scrollWidth>innerWidth+1)issues.push(["page","overflow",document.documentElement.scrollWidth]);for(const d of document.querySelectorAll("dialog[id]")){if(d.hidden||d.closest("[hidden]")||["d1TournamentDialog","d1TournamentConfirm"].includes(d.id)){skipped.push(d.id);continue;}if(d.open)d.close();d.showModal();const r=d.getBoundingClientRect();if(!r.width||!r.height){skipped.push(d.id);d.close();continue;}seen.push(d.id);inspect(d,d.id);for(const b of d.querySelectorAll("button,input:not([type=hidden]),select,textarea,summary")){const v=b.getBoundingClientRect();if(v.width&&v.height&&!fit(v))issues.push([d.id,b.id||b.tagName,"control bounds",v.left,v.right]);}d.close();}return {issues,skipped,seen};})()');
    assert.deepEqual(result.issues,[],JSON.stringify({name,height,result}));count+=result.seen.length;skipped.push(...result.skipped.map(x=>name+':'+x));
   }
   assert.ok(count>0);console.log('Release QA exact 400x'+height+' CSS px: 13 generated page shells, '+count+' rendered dialog shells; hidden/paused/zero geometry skipped '+JSON.stringify(skipped)+' PASS');
  }
  // The initially hidden gacha dialog must be tested through its actual
  // controller, not counted as a visible static shell. No real draw or art I/O.
  for(const height of [800,480]){
   const command=async(method,params)=>{const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});assert.ok(!response.error,JSON.stringify(response.error));};
   await command('Emulation.setDeviceMetricsOverride',{width:400,height,deviceScaleFactor:1,mobile:false});
   await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   const url='/sky-select-state/my-smash-gacha.html';await evalInPage('location.href='+JSON.stringify(url)+';true');
   await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"');}catch{return false;}});
   const result=await evalInPage('(async()=>{const $=id=>document.getElementById(id),load=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src="/"+src;s.onload=ok;s.onerror=no;document.head.append(s);}),wait=async f=>{for(let i=0;i<80;i++){if(f())return true;await new Promise(r=>setTimeout(r,25));}return false;};const issues=[];const check=(v,m)=>{if(!v)issues.push(m);};$("smashGacha").hidden=false;const d=$("smashReveal"),tap=$("smashRevealTap"),skip=$("smashSkip"),art=$("smashRevealArt"),card=d.querySelector(".smash-reveal-card");const fit=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1;};const reach=e=>{e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect(),x=(r.left+r.right)/2,y=Math.max(1,Math.min(innerHeight-1,(r.top+r.bottom)/2)),hit=document.elementFromPoint(x,y);return fit(e)&&r.top<innerHeight&&r.bottom>0&&(hit===e||e.contains(hit));};const canvas=document.createElement("canvas");canvas.width=canvas.height=320;const ctx=canvas.getContext("2d");ctx.fillStyle="#2577ba";ctx.fillRect(0,0,320,320);const uri=canvas.toDataURL("image/jpeg"),base64=uri.split(",")[1];let calls=0;window.SMD1MySmashArt={image(){const im=new Image();im.src=uri;return im;}};await load("d1-my-smash-uniform-logo.js");await load("d1-my-smash-court.js");await load("d1-my-smash-reveal.js");const reveal=SMD1MySmashReveal.create({changed(){},call:async(path,body)=>{calls++;if(path!=="image/read"||body.cardId!=="QA-PRIVATE"||body.viewerKey!=="fixture")throw Error("unexpected request");if(calls===1)throw Error("fixture image unavailable");return {image:{base64,bytes:atob(base64).length}};}});reveal.controls(false);check(innerWidth===400&&matchMedia("(prefers-reduced-motion: reduce)").matches,"viewport/motion");for(const rarity of ["N","R","SR","UR","LR"]){const name="架空カード名称".repeat(5);reveal.show({rarity,name,artKey:"fixture",creatorKana:"カクウソウサクシャ"});check(d.open&&!tap.hidden&&fit(d)&&reach(tap),rarity+" waiting");tap.click();check(!$("smashRevealResult").hidden&&$("smashRevealRarity").textContent===rarity&&$("smashRevealText").textContent===name&&fit(card),rarity+" result");check(reach(skip)&&skip.textContent==="閉じる",rarity+" close reach");skip.click();check(!d.open&&d.hidden&&!reveal.active()&&!art.childNodes.length,rarity+" close cleanup");}check(calls===0,"fixed art no API");reveal.show({rarity:"UR",name:"架空登録画像",cardId:"QA-PRIVATE",viewerKey:"fixture",hasImage:true});skip.click();check(await wait(()=>!!art.querySelector("button")),"image failure/retry");check(!art.querySelector("img")&&art.textContent.includes("画像を取得できませんでした"),"never substitute default art");art.querySelector("button")?.click();check(await wait(()=>!!art.querySelector("img")),"retry recovered");check(calls===2&&fit(card)&&reach(skip),"private image result and close");skip.click();check(!d.open&&!reveal.active()&&!art.childNodes.length,"private close cleanup");return {issues,calls,width:innerWidth,height:innerHeight};})()');
   assert.deepEqual(result,{issues:[],calls:2,width:400,height},JSON.stringify(result));
   await command('Emulation.setEmulatedMedia',{features:[]});
   console.log('Release QA gacha reveal actual controller at 400x'+height+' CSS px: five rarities waiting/result/close, long names, private image fail/retry, no draw or fallback art PASS');
  }
  // Tournament UI: reuse this Chromium and generated asset server instead of
  // creating another workflow/browser install. Exercise real session transport,
  // shared confirmation and fixture writes; no live LINE or D1 requests.
  {
   const command=async(method,params)=>{const id=++seq;const result=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});assert.ok(!result.error,JSON.stringify(result.error));};
   for(const width of [360,400,680]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
    const url='/entry-rev4-test?view=events&width='+width;
    await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.search.includes("width='+width+'")&&document.querySelector(".entry-rank-card")!==null');}catch{return false;}});
    const result=await evalInPage('(()=>{const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],title=q(".app-header h1"),summary=q(".entry-member-roster");return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,tabs:all("#tabs button").map(b=>b.textContent),ranks:all(".entry-rank-card h3").map(h=>h.textContent),apply:all(".member-entry-card button").filter(b=>b.textContent==="参加申請").length,kana:summary.textContent.includes("非表示カナ"),icon:getComputedStyle(title,"::before").backgroundImage,doc:q(".member-entry-panel details button")?.textContent};})()');
    assert.equal(result.width,width);assert.equal(result.overflow,false,JSON.stringify(result));assert.deepEqual(result.tabs,['大会エントリー']);assert.deepEqual(result.ranks,['2部','10部']);assert.equal(result.apply,1);assert.equal(result.kana,false);assert.match(result.icon,/sky-premium-icons\.webp/);assert.equal(result.doc,'旧要項.pdf');
   }
   await evalInPage('window.liff={isInClient:()=>true,openWindow:v=>{window.entryExternal=v;}};document.querySelector(".entry-file-list button").click();true');
   await until(()=>evalInPage('!!document.querySelector("#entryDocumentViewer canvas")'));
   assert.equal(await evalInPage('(()=>{const d=document.querySelector("#entryDocumentViewer"),b=[...d.querySelectorAll("button")];return d.open&&b.some(x=>x.textContent==="外部ブラウザで開く")&&!b.some(x=>x.textContent==="ダウンロード")})()'),true);
   await evalInPage('[...document.querySelectorAll("#entryDocumentViewer button")].find(x=>x.textContent==="外部ブラウザで開く").click();true');
   const opened=await evalInPage('window.entryExternal');assert.equal(opened.external,true);assert.equal(new URL(opened.url).pathname,'/d1-app/liff/tournament-entry.html');assert.equal(new URL(opened.url).searchParams.get('tournamentId'),'fixture-cup');assert.equal(new URL(opened.url).searchParams.get('view'),'events');
   await evalInPage('[...document.querySelectorAll("#entryDocumentViewer button")].find(x=>x.textContent==="次のページ").click();true');await until(()=>evalInPage('document.querySelector("#entryDocumentViewer").textContent.includes("2 / 2")'));
   await evalInPage('document.querySelector("#entryDocumentViewer .entry-heading button").click();true');await until(()=>evalInPage('!document.querySelector("#entryDocumentViewer")'));
   await evalInPage('window.liff={isInClient:()=>false};document.querySelector(".entry-file-list button").click();true');await until(()=>evalInPage('!!document.querySelector("#entryDocumentViewer canvas")'));
   assert.equal(await evalInPage('[...document.querySelectorAll("#entryDocumentViewer button")].some(x=>x.textContent==="ダウンロード")'),true);
   await evalInPage('document.querySelector("#entryDocumentViewer .entry-heading button").click();true');await until(()=>evalInPage('!document.querySelector("#entryDocumentViewer")'));
   console.log('PASS actual PDF document canvas, simulated LIFF external navigation and ordinary-browser download control');
   await evalInPage('document.querySelector(".entry-own-status summary").click()');
   assert.equal(await evalInPage('document.querySelector(".entry-own-status").textContent.includes("架空ペア本人・架空代表者")'),true);
   const ownDelete='[...document.querySelectorAll(".entry-own-status button")].find(b=>b.textContent==="削除")';
   await evalInPage(ownDelete+'.click()');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   const confirmGeometry=await evalInPage('(()=>{const d=document.querySelector("#d1SharedConfirm"),a=d.querySelector(".btn-outline").getBoundingClientRect(),b=d.querySelector(".btn-danger").getBoundingClientRect(),row=d.querySelector(".modal-actions").getBoundingClientRect();return {gap:b.left-a.right,left:a.left,right:b.right,rowRight:row.right,heightA:a.height,heightB:b.height,sameLine:Math.abs(a.top-b.top)<2}})()');assert.ok(confirmGeometry.gap>=0&&confirmGeometry.gap<=8&&confirmGeometry.heightA>=44&&confirmGeometry.heightB>=44&&confirmGeometry.sameLine&&Math.abs(confirmGeometry.right-confirmGeometry.rowRight)<2,JSON.stringify(confirmGeometry));await evalInPage('document.querySelector("#d1SharedConfirm .btn-outline").click()');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryWrites.length,0);
   await evalInPage(ownDelete+'.click()');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await evalInPage('document.querySelector("#d1SharedConfirm .btn-danger").click()');
   await until(()=>evalInPage('document.querySelector("#message").textContent.includes("保存しました")&&!!document.querySelector(".entry-own-status")'));
   assert.equal(entryWrites.length,1);assert.equal(entryWrites[0].expectedVersion,1);assert.equal(await evalInPage('document.querySelector(".entry-own-status").textContent.includes("架空ペア本人・架空代表者")&&!document.querySelector(".entry-own-status").textContent.includes("架空本人")'),true);
   const entryClick=(label,root='document')=>evalInPage('([...'+root+'.querySelectorAll("button")].find(b=>b.textContent==='+JSON.stringify(label)+')).click();true');
   await entryClick('参加申請');await until(()=>evalInPage('!!document.querySelector(".member-entry-panel .form")'));
   const form='document.querySelector(".member-entry-panel .form")';
   assert.equal(await evalInPage('!!document.querySelector("#entryOperationDialog[open] .form")&&document.querySelector("#entryOperationDialog").contains(document.querySelector("#message"))'),true);
   assert.equal(await evalInPage('(()=>{const d=document.querySelector("#entryOperationDialog"),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1})()'),true);
   await evalInPage('(()=>{const f='+form+',s=f.querySelectorAll("select[aria-label=選手を選択]")[1];s.value="external";s.dispatchEvent(new Event("change"));const name=s.closest("fieldset").querySelector("input[type=text]");name.value="架空外部選手";name.dispatchEvent(new Event("input",{bubbles:true}));return true;})()');
   assert.equal(await evalInPage(form+'.textContent.includes("フリガナ（任意）")||'+form+'.textContent.includes("了承を得た")'),false);
   assert.equal(await evalInPage('(()=>{const f='+form+',n=[...f.querySelectorAll("label")].find(l=>l.textContent.trim().startsWith("備考")),p=f.querySelector("fieldset:last-of-type");if(!n||!p||!(p.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING))return false;const i=n.querySelector("input,textarea");i.value="架空備考";i.dispatchEvent(new Event("input",{bubbles:true}));return true;})()'),true);
   await entryClick('申請する',form);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   assert.equal(await evalInPage('document.querySelector("#d1SharedConfirm").textContent.includes("本人から大会申込・氏名共有の了承")'),true);
   await entryClick('キャンセル','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryActionWrites.length,0);
   await entryClick('申請する',form);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   await evalInPage('document.querySelector("#d1SharedConfirm textarea").value="架空申請メッセージ";document.querySelector("#d1SharedConfirm .btn-green").click();true');
   await until(()=>evalInPage('!document.querySelector(".member-entry-panel .form")&&document.querySelector("#message").textContent.includes("保存しました")'));
   assert.equal(entryActionWrites.length,1);assert.equal(entryActionWrites[0].players[1].consent,true);assert.equal(entryActionWrites[0].message,'架空申請メッセージ');assert.equal(entryActionWrites[0].memo,'');assert.equal(entryActionWrites[0].answers.team['entry-note'],'架空備考');assert.equal(entryActionWrites[0].ackExternalDuplicate,false);
   entryRole='admin';await command('Emulation.setDeviceMetricsOverride',{width:400,height:844,deviceScaleFactor:1,mobile:false});await evalInPage('location.href="/entry-rev4-test?view=manage&returnTo=management";true');
   await until(async()=>{try{return await evalInPage('!!document.querySelector(".entry-admin-panel")');}catch{return false;}});
   assert.equal(await evalInPage('document.querySelector(".entry-tournament-heading").contains(document.querySelector("#entryRegister"))'),true);
   const clickText=(label,root='document')=>evalInPage('([...'+root+'.querySelectorAll("button")].find(b=>b.textContent==='+JSON.stringify(label)+')).click();true');
   assert.equal(await evalInPage('(()=>{const rows=[...document.querySelectorAll(".entry-admin-panel .admin-grid")];return rows.length===2&&rows.every(r=>{const b=[...r.querySelectorAll(":scope > button")],w=b.map(x=>x.getBoundingClientRect().width);return w.every(x=>x>0&&Math.abs(x-w[0])<2)&&Math.abs(b.at(-1).getBoundingClientRect().right-r.getBoundingClientRect().right)<2})})()'),true);
   await clickText('申請出力');await until(()=>evalInPage('!!document.querySelector("#entryOperationDialog[open] .entry-tabs [aria-selected=true]")'));
   assert.deepEqual(await evalInPage('[...document.querySelectorAll("#entryOperationDialog .entry-tabs [role=tab]")].map(x=>x.textContent)'),['男子ダブルス','男子シングルス']);
   assert.equal(await evalInPage('document.querySelector("#entryOperationDialog .entry-tabs [aria-selected=true]").classList.contains("btn-blue")'),true);
   await clickText('男子シングルス','document.querySelector("#entryOperationDialog .entry-tabs")');
   assert.equal(await evalInPage('(()=>{const t=document.querySelector("#entryOperationDialog .entry-tabs [aria-selected=true]");return t.textContent==="男子シングルス"&&t.classList.contains("btn-blue")&&!document.querySelector("#entryOperationDialog").textContent.includes("Excel出力")})()'),true);
   await clickText('✕ 閉じる','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")'));
   await clickText('＋ 大会登録');await until(()=>evalInPage('!!document.querySelector("#entryOperationDialog[open] .simple-entry-wizard")'));
   await clickText('協会HPから候補を取得','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('[...document.querySelectorAll("#entryOperationDialog button")].some(x=>x.textContent==="要項・種目を取得")'));
   await clickText('要項・種目を取得','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('[...document.querySelectorAll("#entryOperationDialog .entry-file-list button")].some(x=>x.textContent==="大会要項.pdf")'));
   assert.equal(await evalInPage('!document.querySelector("#entryOperationDialog").textContent.includes("協会締切年は発行日と開催日")'),true);
   await clickText('削除','document.querySelector("#entryOperationDialog .entry-file-list")');
   assert.equal(await evalInPage('document.querySelector("#entryOperationDialog .entry-file-list").textContent.includes("添付資料なし")'),true);
   await clickText('選択','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('document.querySelector("#entryOperationDialog [data-category=MD]")!==null'));
   await clickText('男子ダブルス','document.querySelector("#entryOperationDialog .simple-species-grid")');await clickText('男子シングルス','document.querySelector("#entryOperationDialog .simple-species-grid")');await clickText('次へ','document.querySelector("#entryOperationDialog")');
   assert.equal(await evalInPage('[...document.querySelectorAll("#entryOperationDialog label")].find(x=>x.textContent==="会場").querySelector("input").value'), '架空体育館');
   await clickText('男子シングルス','document.querySelector("#entryOperationDialog .equal-species")');
   assert.equal(await evalInPage('[...document.querySelectorAll("#entryOperationDialog label")].find(x=>x.textContent==="会場").querySelector("input").value'), '架空体育館');
   await clickText('次へ','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('document.querySelector("#entryOperationDialog").textContent.includes("STEP 3 / 4")'));assert.equal(await evalInPage('document.querySelector("#entryOperationDialog").textContent.includes("資料 0 / 6件")&&!document.querySelector("#entryOperationDialog").textContent.includes("協会HPの大会要項")&&document.querySelector("#entryOperationDialog input[type=file]").accept===".pdf,application/pdf"'),true);
   await clickText('✕ 閉じる','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await clickText('キャンセル','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(await evalInPage('!!document.querySelector("#entryOperationDialog[open]")'),true);
   await clickText('✕ 閉じる','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await evalInPage('document.querySelector("#d1SharedConfirm .btn-danger").click();true');await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")'));assert.equal(entryWrites.length,1);
   console.log('PASS candidate attachment button, year warning suppression, common venue across species, dirty modal cancel/close, equal management buttons and formal export names');
   await clickText('大会修正');await until(()=>evalInPage('!!document.querySelector(".simple-entry-wizard")'));
   const wiz='document.querySelector(".simple-entry-wizard")';
   assert.equal(await evalInPage('!!document.querySelector("#entryOperationDialog[open] .simple-entry-wizard")'),true);
   await clickText('次へ',wiz);await clickText('次へ',wiz);
   await until(()=>evalInPage('!!document.querySelector(".simple-entry-wizard [aria-label=協会申込締切]")'));
   assert.equal(await evalInPage('document.querySelector(".simple-entry-wizard [aria-label=協会申込締切]").parentElement.textContent.includes("2099/01/02")'),true);
   await clickText('旧要項.pdf',wiz);await until(()=>evalInPage('!!document.querySelector("#entryDocumentViewer canvas")'));assert.equal(await evalInPage('!!document.querySelector("#entryOperationDialog[open]")'),true);await clickText('✕ 閉じる','document.querySelector("#entryDocumentViewer")');await until(()=>evalInPage('!document.querySelector("#entryDocumentViewer")'));
   await clickText('名称変更',wiz);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   const changeName=n=>evalInPage('(()=>{const i=document.querySelector("#d1SharedConfirm input");i.value='+JSON.stringify(n)+';i.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#d1SharedConfirm .btn-green").click();return true;})()');
   await changeName('誤.xlsx');assert.equal(await evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'),true);assert.equal(entryWrites.length,1);
   await changeName('正式要項.pdf');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));
   await clickText('次へ',wiz);assert.equal(await evalInPage(wiz+'.textContent.includes("正式要項.pdf")'),true);assert.equal(await evalInPage('document.documentElement.scrollWidth<=innerWidth+1'),true);
   await clickText('保存',wiz);await until(()=>evalInPage('document.querySelector("#message").textContent.includes("保存しました")'));
   assert.equal(entryWrites.length,2);assert.deepEqual(entryWrites[1].documentRenames,[{kind:'guidance',version:1,name:'正式要項.pdf'}]);assert.equal(entryWrites[1].attachments,undefined);assert.equal(entryDocs[0].name,'正式要項.pdf');
   await clickText('大会修正');await until(()=>evalInPage('!!document.querySelector(".simple-entry-wizard")'));await clickText('次へ',wiz);await clickText('次へ',wiz);
   await clickText('削除',wiz);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await clickText('キャンセル','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryWrites.length,2);assert.equal(await evalInPage(wiz+'.textContent.includes("正式要項.pdf")'),true);
   await clickText('削除',wiz);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await clickText('削除','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryWrites.length,2);assert.equal(await evalInPage(wiz+'.textContent.includes("資料 0 / 6件")'),true);
   await clickText('次へ',wiz);assert.equal(await evalInPage(wiz+'.textContent.includes("大会資料なし")'),false);await clickText('保存',wiz);await until(()=>evalInPage('!document.querySelector(".simple-entry-wizard")&&document.querySelector("#message").textContent.includes("保存しました")'));assert.equal(entryWrites.length,3);assert.deepEqual(entryWrites[2].documentRemovals,[{kind:'guidance',version:1}]);assert.equal(entryDocs.length,0);
   console.log('PASS PDF-only candidate and persisted removal, cancel, exact save payload and modal state');
   // #731: actual generated HTML/CSS + offline LINE picker + configured-field CSV.
   for(const width of [360,400,680]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
    const geo=await evalInPage('(()=>{const s=document.querySelector("#entryLineShare"),b=document.querySelector("#entryRegister"),a=s.getBoundingClientRect(),r=b.getBoundingClientRect();return {order:s.nextElementSibling===b,green:s.classList.contains("btn-green"),blue:b.classList.contains("btn-blue"),enabled:!s.disabled,fits:a.left>=0&&r.right<=innerWidth&&a.right<=r.left&&Math.abs(a.top-r.top)<2,overflow:document.documentElement.scrollWidth>innerWidth+1}})()');
    for(const k of ['order','green','blue','enabled','fits'])assert.equal(geo[k],true,JSON.stringify({width,k,geo}));assert.equal(geo.overflow,false);
   }
   await evalInPage('window.shareCalls=[];window.shareMode="success";window.liff={init:async x=>{window.shareInit=x},isInClient:()=>true,isLoggedIn:()=>true,isApiAvailable:k=>k==="shareTargetPicker"&&window.shareMode!=="unavailable",shareTargetPicker:async (m,o)=>{window.shareCalls.push([m,o]);if(window.shareMode==="error")throw Error("unknown");return window.shareMode==="success"?{status:"success"}:undefined}};true');
   for(const [mode,message] of [['success','LINEで共有しました。'],['cancel','共有の送信結果は確認されていません。'],['error','共有結果を確認できません。LINEのトークを確認してください。'],['unavailable','LINE共有を利用できません。LINEから開き直すか、共有機能の設定を確認してください。']]){
    await evalInPage('window.shareMode='+JSON.stringify(mode)+';document.querySelector("#entryLineShare").click();true');
    await until(()=>evalInPage('document.querySelector("#message").textContent==='+JSON.stringify(message)+'&&!document.querySelector("#entryLineShare").disabled'));
   }
   const shared=await evalInPage('({calls:window.shareCalls,init:window.shareInit})');
   assert.equal(shared.calls.length,3);assert.deepEqual(shared.init,{liffId:'1234567890-FullTest'});for(const [m,o] of shared.calls){assert.deepEqual(o,{isMultiple:true});assert.equal(m[0].contents.footer.contents[0].action.uri,'https://liff.line.me/1234567890-FullTest?entry=tournamentEntry&tournamentId=fixture-cup&view=events');assert.equal(m[0].contents.body.contents[1].text,'架空大会');}
   // Common cutoff is not authoritative: effective slot deadlines may extend it.
   for(const common of [null,'2000-01-01T00:00:00.000Z']){
    entryCommonDeadline=common;await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!document.querySelector("#entryRefresh").disabled&&!document.querySelector("#entryLineShare").disabled'));
    await evalInPage('window.shareMode="success";document.querySelector("#entryLineShare").click();true');await until(()=>evalInPage('document.querySelector("#message").textContent==="LINEで共有しました。"&&!document.querySelector("#entryLineShare").disabled'));
    assert.match(await evalInPage('window.shareCalls.at(-1)[0][0].contents.body.contents[3].text'),/2099/);
   }
   const savedDeadline=entryCats[0].options[0].recruitmentDeadline;entryCats[0].options[0].recruitmentDeadline=null;await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!document.querySelector("#entryRefresh").disabled&&!document.querySelector("#entryLineShare").disabled'));
   await evalInPage('document.querySelector("#entryLineShare").click();true');await until(()=>evalInPage('document.querySelector("#message").textContent==="LINEで共有しました。"&&!document.querySelector("#entryLineShare").disabled'));assert.match(await evalInPage('window.shareCalls.at(-1)[0][0].contents.body.contents[3].text'),/大会画面でご確認/);
   entryCats[0].options[0].recruitmentDeadline=savedDeadline;entryCommonDeadline=savedDeadline;await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!document.querySelector("#entryRefresh").disabled&&!document.querySelector("#entryLineShare").disabled'));
   // Opening and closing an operation modal while init is pending must retire that click.
   const priorShares=await evalInPage('window.shareCalls.length');
   await evalInPage('window.liff.init=()=>new Promise(r=>{window.finishShareInit=r});document.querySelector("#entryLineShare").click();true');await until(()=>evalInPage('typeof window.finishShareInit==="function"'));
   await entryClick('大会修正');await until(()=>evalInPage('!!document.querySelector("#entryOperationDialog[open]")'));await entryClick('✕ 閉じる','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")'));
   await evalInPage('window.finishShareInit();true');await until(()=>evalInPage('!document.querySelector("#entryLineShare").disabled'));assert.equal(await evalInPage('window.shareCalls.length'),priorShares);
   await evalInPage('window.liff.init=async()=>{};true');
   entryAccepting=false;await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('document.querySelector("#entryLineShare").disabled&&!document.querySelector("#entryRefresh").disabled'));entryAccepting=true;
   const secondCat=entryCats.pop();entryExportApplications.push({categoryId:'MD',rank:null,teamFields:{'entry-note':'=1+1'},players:[{name:'架空選手',kana:'非表示カナ',age:30,fields:{}},{name:'架空相手',age:31,fields:{}}],eventDate:'2099-01-10',venue:'出力対象外会場'});
   await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!document.querySelector("#entryRefresh").disabled&&!document.querySelector("#entryLineShare").disabled'));
   await evalInPage('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async s=>{window.entryCopied=s}}});true');
   await entryClick('申請出力');await until(()=>evalInPage('!!document.querySelector("#entryOperationDialog .admin-export-table")'));
   assert.equal(await evalInPage('!!document.querySelector("#entryOperationDialog .entry-tabs")'),false);
   assert.deepEqual(await evalInPage('[...document.querySelectorAll("#entryOperationDialog th")].map(x=>x.textContent)'),['種目','名前1','名前2','備考']);
   await entryClick('一括コピー','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('typeof window.entryCopied==="string"'));
   assert.equal(await evalInPage('window.entryCopied'),"種目,名前1,名前2,備考\r\n男子ダブルス,架空選手,架空相手,'=1+1");
   await entryClick('✕ 閉じる','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")'));
   await entryClick('大会修正');await until(()=>evalInPage('!!document.querySelector(".simple-entry-wizard")'));await entryClick('次へ',wiz);assert.equal(await evalInPage('!!document.querySelector(".simple-entry-wizard .equal-species")'),false);await entryClick('✕ 閉じる',wiz);await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")'));
   await entryClick('大会エントリー','document.querySelector("#tabs")');await until(()=>evalInPage('!!document.querySelector(".entry-rank-card")'));assert.equal(await evalInPage('!!document.querySelector(".entry-roster-tabs")||[...document.querySelectorAll(".member-entry-panel summary")].some(s=>s.textContent==="大会資料")||!!document.querySelector("#entryLineShare")'),false);
   entryGuidanceUrl='https://ichikawabad.cloudfree.jp/fictional.pdf';await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!!document.querySelector(".member-entry-panel details a")'));assert.equal(await evalInPage('document.querySelector(".member-entry-panel details a").textContent'),'協会HPの大会要項');
   const csv=await evalInPage(String.raw`(async()=>{const m=await import('/d1-tournament-entry-export.js'),c={id:'TD-AM',playerCount:3,ranks:['1部'],fields:[{id:'entry-tka-role'},{id:'entry-age'},{id:'entry-team-name'},{id:'entry-note'}]},p=(name,age,role)=>({name,age,fields:{'entry-tka-role':role}}),rows=m.simpleEntryRows({applications:[{categoryId:c.id,rank:'1部',teamFields:{'entry-team-name':'A,B','entry-note':'引用"文\n改行'},players:[p('A選手',null,'A'),p('T選手',32,'T'),p('K選手',33,'K')]}]},c);return {rows,csv:m.simpleEntryCsv(rows)}})()`);
   assert.deepEqual(csv.rows,[['種目','ランク','チーム名','名前T','名前K','名前A','年齢T','年齢K','年齢A','備考'],['トリダブ(AM)','1部','A,B','T選手','K選手','A選手','32','33','','引用"文\n改行']]);
   assert.equal(csv.csv,'種目,ランク,チーム名,名前T,名前K,名前A,年齢T,年齢K,年齢A,備考\r\nトリダブ(AM),1部,"A,B",T選手,K選手,A選手,32,33,,"引用""文\n改行"');
   entryCats.push(secondCat);entryExportApplications.splice(0);entryGuidanceUrl=null;await entryClick('大会管理','document.querySelector("#tabs")');await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!!document.querySelector(".entry-admin-panel")&&!document.querySelector("#entryRefresh").disabled'));
   console.log('PASS #731 actual generated browser: shared button geometry 360/400/680, mock LINE success/cancel/unknown/unavailable, inactive share, single species three screens, documents absent/link-only, configured CSV/TKA/escaping/formula guard');
   // #1121: exact generated assets, admin-only linked plan and independent history.
   entryHistoryFixture=true;await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!![...document.querySelectorAll(".entry-admin-panel button")].find(b=>b.textContent==="大会当番"&&!b.disabled)'));
   const managementStyle=await evalInPage('(()=>{const s=getComputedStyle(document.querySelector(".entry-tournament-heading h2"));return [s.fontSize,s.fontWeight,s.color,s.lineHeight]})()');
   for(const width of [320,360,400,680]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
    const geo=await evalInPage('(()=>{const row=document.querySelector(".entry-admin-panel .admin-grid"),bs=[...row.querySelectorAll(":scope > button")],r=bs.map(b=>b.getBoundingClientRect()),reg=document.querySelector("#entryRegister"),h=reg.nextElementSibling;return {labels:bs.map(b=>b.textContent),equal:r.every(x=>Math.abs(x.width-r[0].width)<2&&Math.abs(x.top-r[0].top)<2),history:h?.textContent,order:reg.getBoundingClientRect().right<=h.getBoundingClientRect().left+1,overflow:document.documentElement.scrollWidth>innerWidth+1}})()');
    assert.deepEqual(geo.labels,['大会修正','代行申請','大会当番']);assert(geo.equal&&geo.order&&!geo.overflow,JSON.stringify({width,geo}));assert.equal(geo.history,'大会履歴');
   }
   await clickText('大会当番');await until(()=>evalInPage('!!document.querySelector("#entryOperationDialog[open] .entry-duty-choices")'));
   await evalInPage('document.querySelector("#entryOperationDialog .entry-duty-choices input").click();true');
   await clickText('登録','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await clickText('キャンセル','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryDutyWrites.length,0);
   await clickText('登録','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));await evalInPage('document.querySelector("#d1SharedConfirm .btn-green").click();true');await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")&&document.querySelector(".entry-admin-panel").textContent.includes("大会当番：1名")'));assert.equal(entryDutyWrites.length,1);assert.equal(entryDutyWrites[0].phase,'planned');assert.equal(entryDutyWrites[0].expectedDutyRevision,0);
   await clickText('大会履歴');await until(()=>evalInPage('document.querySelector("#app").textContent.includes("架空開催済大会")'));
   assert.equal(await evalInPage('document.querySelector("#app").textContent.includes("架空大会")'),false);assert.equal(await evalInPage('[...document.querySelectorAll("button")].filter(b=>b.textContent.includes("更新")&&!b.hidden).length'),1);
   const histStyle=await evalInPage('(()=>{const h=[...document.querySelectorAll("#app h2")].find(x=>x.textContent==="大会履歴"),s=getComputedStyle(h);return [s.fontSize,s.fontWeight,s.color,s.lineHeight]})()');assert.deepEqual(histStyle,managementStyle);
   await evalInPage('(()=>{const s=document.querySelector("#app select");s.value="2026";s.dispatchEvent(new Event("change",{bubbles:true}));document.querySelector("#entryRefresh").click();return true})()');await until(()=>evalInPage('!document.querySelector("#entryRefresh").disabled&&document.querySelector("#app select")?.value==="2026"'));
   await clickText('大会詳細・実績修正');await until(()=>evalInPage('!!document.querySelector(".entry-tournament-heading")&&document.querySelector(".entry-admin-panel select").value==="fixture-past"'));
   await clickText('大会当番');await until(()=>evalInPage('!!document.querySelector("#entryOperationDialog[open] .entry-duty-choices")'));await clickText('✕ 閉じる','document.querySelector("#entryOperationDialog")');await until(()=>evalInPage('!document.querySelector("#entryOperationDialog")'));assert.equal(entryDutyWrites.length,1);
   await evalInPage('(()=>{const s=document.querySelector(".entry-admin-panel select");s.value="fixture-cup";s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');await until(()=>evalInPage('document.querySelector(".entry-admin-panel select").value==="fixture-cup"'));entryHistoryFixture=false;await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('!document.querySelector("#entryRefresh").disabled'));
   console.log('PASS #1121 generated three-column duty editor, shared confirmation, independent elapsed history, year refresh and common heading');

   const pendingFixture=(id,person)=>({applicationId:id,ownerMemberId:'other',categoryId:'MD',status:'pending',version:1,accepting:true,requestedRank:null,players:[{memberId:'other',name:'架空選手'},{memberId:null,name:person,kana:'カクウ',affiliation:'架空所属',gender:null,consent:true}],answers:{team:{},players:[{},{}]},memo:'保持する備考',eventDate:'2099-01-10',venue:'架空体育館'});
   entryAdminApps.push(pendingFixture('review-one','架空外部A'),pendingFixture('review-two','架空外部A'),{...pendingFixture('approved-before','架空外部B'),status:'approved'});
   await evalInPage('document.querySelector("#entryRefresh").click();true');await until(()=>evalInPage('document.querySelectorAll(".admin-reviews .record").length===2'));
   assert.equal(await evalInPage('document.querySelector(".admin-reviews").textContent.includes("カクウ")||document.querySelector(".admin-reviews").textContent.includes("承認待ち（")'),false);
   assert.equal(await evalInPage('document.querySelector(".admin-reviews .record .entry-actions").querySelectorAll("button").length'),3);
   const first='document.querySelector(".admin-reviews .record")';
   await entryClick('承認',first);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   assert.equal(await evalInPage('document.querySelector("#d1SharedConfirm").textContent.includes("重複候補")'),true);
   await entryClick('キャンセル','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryActionWrites.length,1);
   await entryClick('承認',first);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   await evalInPage('document.querySelector("#d1SharedConfirm textarea").value="架空承認メッセージ";document.querySelector("#d1SharedConfirm .btn-green").click();true');
   await until(()=>evalInPage('document.querySelectorAll(".admin-reviews .record").length===1'));assert.equal(entryActionWrites.length,2);assert.equal(entryActionWrites[1].ackExternalDuplicate,true);assert.equal(entryActionWrites[1].message,'架空承認メッセージ');assert.equal(entryActionWrites[1].players[1].kana,'カクウ');assert.equal(entryActionWrites[1].memo,'保持する備考');
   await entryClick('却下',first);await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   await evalInPage('document.querySelector("#d1SharedConfirm .btn-danger").click();true');assert.equal(await evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'),true);assert.equal(entryActionWrites.length,2);
   await evalInPage('document.querySelector("#d1SharedConfirm input").value="架空監査理由";document.querySelector("#d1SharedConfirm textarea").value="架空却下メッセージ";document.querySelector("#d1SharedConfirm .btn-danger").click();true');
   await until(()=>evalInPage('document.querySelector(".admin-reviews").textContent.includes("承認待ちの申請はありません。")'));assert.equal(entryActionWrites.length,3);assert.equal(entryActionWrites[2].reason,'架空監査理由');assert.equal(entryActionWrites[2].message,'架空却下メッセージ');assert.deepEqual(entryActionWrites[2].players,[]);
   assert.equal(await evalInPage('document.documentElement.scrollWidth<=innerWidth+1'),true);
   await entryClick('大会削除');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   assert.equal(await evalInPage('document.querySelector("#d1SharedConfirm").textContent.includes("2件")'),true);
   await entryClick('キャンセル','document.querySelector("#d1SharedConfirm")');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")'));assert.equal(entryDeleteWrites.length,0);
   await entryClick('大会削除');await until(()=>evalInPage('!!document.querySelector("#d1SharedConfirm[open]")'));
   await evalInPage('document.querySelector("#d1SharedConfirm .btn-danger").click();true');await until(()=>evalInPage('!document.querySelector("#d1SharedConfirm")&&document.querySelector(".entry-admin-panel").textContent.includes("大会登録から")&&document.querySelector("#message").textContent.includes("保存しました")&&!document.querySelector("#entryRefresh").disabled'));
   assert.equal(entryDeleteWrites.length,1);assert.equal(entryDeleteWrites[0].relatedBasis,'fictional-delete-basis');assert.equal(entryDeleteWrites[0].expectedVersion,3);
   console.log('Actual generated tournament REV4 Chromium: related delete preview, cancel, confirm, version and empty state PASS');
   console.log('Actual generated tournament REV4 Chromium: external consent cancel/accept, optional message separated from memo, pending-only cards, duplicate confirmation, approved edit preserved, reject audit reason PASS');
   await evalInPage('document.querySelector("#entryClose").click();true');await until(async()=>{try{return await evalInPage('location.pathname==="/d1-app/liff/live.html"&&location.search==="?screen=adminManagement"');}catch{return false;}});
   assert.match(generated['live.html'],/<button id="d1EntryManageOpen"[^>]*hidden[^>]*disabled[^>]*data-sky-icon="smash"[^>]*>大会管理<\/button>/);assert.ok(generated['live.js'].includes('/d1-app/liff/tournament-entry.html?view=manage&returnTo=management'));
   console.log('Actual generated tournament REV4 Chromium: 360/400/680 widths, sprite, role tabs, numeric ranks, redacted own status, withdrawal cancel/confirm, JST deadline, stored rename validation and payload, fixed management return PASS');
  }
  // Both application sprite delivery and all six distinct V8 image layouts.
  await evalInPage('location.href="/sky-layout-test";true');
  await until(async()=>{try{return await evalInPage('location.pathname==="/sky-layout-test"&&document.readyState==="complete"');}catch{return false;}});
  // Actual generated full-width ordinary personal-info screen, with existing permission,
  // dirty state and close/clear handling. Only fictional records.
  {
   const personalSetup=require('../scripts/tournament-entry-personal-info-ui.cjs').setupEntryPersonalInfo;
   const setup='('+personalSetup.toString()+')';
   const setMetrics=async width=>{const id=++seq;const r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:844,deviceScaleFactor:1,mobile:false}}));});assert.ok(!r.error);};
   for(const width of [360,400,680]){
    await setMetrics(width);
    const result=await evalInPage(`(async()=>{const d=document.getElementById('d1PersonalInfoDialog'),open=document.getElementById('d1PersonalInfoOpen');window.personalFixtureCalls=0;const call=async()=>{personalFixtureCalls++;return {actorMemberId:'fictional-dev',members:[{memberId:'fictional-m',name:'架空選手',nameKana:'カクウ',version:1,gender:null,birthDate:null,associationYears:[],ranks:{singles:{rank:null,source:'unset',basis:{manualVersion:0,event:null}},doubles:{rank:null,source:'unset',basis:{manualVersion:0,event:null}}}}]}};const setup=${setup};setup({developerAvailable:false,tournamentEntryAvailable:true,memberId:'fictional-dev'},call);const denied=open.hidden&&open.disabled&&!d.open;setup({developerAvailable:true,tournamentEntryAvailable:true,memberId:'fictional-dev'},call);open.click();await new Promise(r=>setTimeout(r,30));const a=d.getBoundingClientRect(),h=d.querySelector('.stage-dialog-toolbar'),controls=[...h.querySelectorAll('button')].map(b=>b.id),title=h.querySelector('h2');const v={denied,width:a.width,viewport:innerWidth,overflow:d.scrollWidth>d.clientWidth+1,controls,icon:title.dataset.skyIcon,loaded:!!d.querySelector('[data-personal-member]'),calls:personalFixtureCalls};const card=d.querySelector('[data-personal-member]'),tabs=d.querySelector('.member-roster-kana');if(card&&tabs){const selected=tabs.querySelector('[aria-pressed=true]');v.cardBorder=getComputedStyle(card).borderTopWidth;v.selected=selected?.classList.contains('btn-blue')&&getComputedStyle(selected).color==='rgb(255, 255, 255)';tabs.querySelector('[aria-label="か行"]').click();const matched=tabs.querySelector('[aria-pressed=true]')?.textContent==='か'&&!card.hidden;tabs.querySelector('[aria-label="あ行"]').click();v.changed=matched&&tabs.querySelector('[aria-pressed=true]')?.textContent==='あ'&&card.hidden;tabs.querySelector('[aria-label="全件"]').click();v.visible=!card.hidden;card.open=true;const fields=card.querySelector('.entry-member-fields'),labels=[...fields.querySelectorAll('label')],selects=labels.slice(-2).map(l=>l.querySelector('select')),update=fields.querySelector('.modal-actions button');v.rankLabels=labels.map(l=>l.querySelector('input,select')?.getAttribute('aria-label'));v.rankOptions=selects.map(s=>[...s.options].map(o=>o.textContent));v.updateCount=fields.querySelectorAll('button').length;v.updateLast=fields.lastElementChild.contains(update);v.updateDisabled=update.disabled;v.rankFits=selects.every(s=>{const b=s.getBoundingClientRect();return b.width>0&&b.left>=a.left&&b.right<=a.right+1});v.expandedOverflow=d.scrollWidth>d.clientWidth+1;selects[0].value='3部';selects[0].dispatchEvent(new Event('change'));v.updateEnabled=!update.disabled;v.updateBlue=update.classList.contains('btn-blue');selects[0].value='';selects[0].dispatchEvent(new Event('change'));v.updateReverted=update.disabled;}document.getElementById('d1PersonalInfoClose').click();await new Promise(r=>setTimeout(r,30));v.cleared=!d.open&&!d.querySelector('[data-personal-member]');setup(null,call);const receipt=document.getElementById('d1ReceiptReviewDialog');receipt.showModal();const rr=receipt.getBoundingClientRect();v.receiptWidth=rr.width;v.receiptFits=rr.left>=0&&rr.right<=innerWidth+1;receipt.close();const menu=document.getElementById('d1NoticeOpen');let heading=menu.previousElementSibling;while(heading&&!heading.classList.contains('manage-section-heading'))heading=heading.previousElementSibling;v.menu=heading?.textContent.includes('開発者メニュー');v.noDuplicate=!document.getElementById('d1AllVisitorOpen')&&!document.getElementById('d1AllVisitorDialog');return v;})()`);
    assert.equal(result.denied,true);assert.ok(result.width>=width-18&&result.width<=width,JSON.stringify(result));assert.equal(result.overflow,false);assert.deepEqual(result.controls,['d1PersonalInfoRefresh','d1PersonalInfoClose']);assert.equal(result.icon,'access');assert.equal(result.loaded,true);assert.equal(result.calls,1);assert.equal(result.cleared,true);assert.equal(result.cardBorder,'1px');assert.equal(result.selected,true);assert.equal(result.changed,true);assert.equal(result.visible,true);assert.deepEqual(result.rankLabels,['性別','生年月日','協会登録年度','協会登録有無','シングルス個人ランク','ダブルス個人ランク']);assert.deepEqual(result.rankOptions,Array.from({length:2},()=>['未設定','1部','2部','3部','4部','5部']));assert.equal(result.updateCount,1);for(const k of ['updateLast','updateDisabled','rankFits','updateEnabled','updateBlue','updateReverted'])assert.equal(result[k],true,k);assert.equal(result.expandedOverflow,false);assert.ok(result.receiptWidth>=width-18&&result.receiptFits,JSON.stringify(result));assert.equal(result.menu,true);assert.equal(result.noDuplicate,true);
   }
   console.log('REV4 actual generated personal info ordinary screen: 360/400/680 width, shared icon/toolbar, permission, fictional load and close clear PASS');
   // #1144 attributes on the actual generated dialog, including the JST
   // fiscal-year/birthday boundary and all five chips at phone widths.
   for(const width of [320,390]){
    await setMetrics(width);
    const v=await evalInPage(`(async()=>{
     const RealDate=Date;let at='2027-03-31T14:59:59Z';window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[at]))}static now(){return new RealDate(at).getTime()}};
     const d=document.getElementById('d1PersonalInfoDialog'),open=document.getElementById('d1PersonalInfoOpen'),setup=${setup},r=rank=>({rank,source:rank?'manual':'unset',basis:{manualVersion:0,event:null}});
     const row=(id,gender,birthDate,associationYears,s,d)=>({memberId:id,name:'架空'+id,nameKana:'カクウ',version:1,gender,birthDate,associationYears,ranks:{singles:r(s),doubles:r(d)}});
     const rows=[row('a','male','1990-04-01',[{year:2026,status:'registered'},{year:2027,status:'unset'}],'4部','4部'),row('b','female','1990-01-01',[{year:2026,status:'registered'},{year:2027,status:'not_registered'}],null,null),row('c',null,null,[],null,null)];
     const call=async()=>({actorMemberId:'fictional-dev',members:structuredClone(rows)}),c=id=>d.querySelector('[data-personal-member="'+id+'"]'),chips=id=>[...c(id).querySelectorAll('.entry-member-attribute')],labels=id=>chips(id).map(n=>n.textContent),tag=id=>c(id).querySelector('.entry-member-role').textContent;
     try{setup({developerAvailable:true,tournamentEntryAvailable:true,memberId:'fictional-dev'},call);open.click();await new Promise(r=>setTimeout(r,30));const nodes=chips('a'),line=c('a').querySelector('.entry-member-attributes'),bounds=d.getBoundingClientRect();
      const result={before:labels('a'),next:labels('b'),empty:labels('c'),statusB:tag('b'),sameRow:new Set(nodes.map(n=>Math.round(n.getBoundingClientRect().top))).size===1,lineFits:line.scrollWidth<=line.clientWidth+1&&nodes.every(n=>n.getBoundingClientRect().right<=bounds.right+1),overflow:d.scrollWidth>d.clientWidth+1,colors:nodes.map(n=>getComputedStyle(n).backgroundColor),gray:getComputedStyle(chips('b').at(-1)).backgroundColor};
      const only=d.querySelector('.member-roster-tools input[type=checkbox]');only.click();result.beforeFilter=[c('a').hidden,c('b').hidden,c('c').hidden];only.click();
      at='2027-03-31T15:00:00Z';document.getElementById('d1PersonalInfoRefresh').click();await new Promise(r=>setTimeout(r,30));result.after=labels('a');result.afterStatus=tag('a');result.nextAfter=labels('b');d.querySelector('.member-roster-tools input[type=checkbox]').click();result.afterFilter=[c('a').hidden,c('b').hidden,c('c').hidden];return result;
     }finally{document.getElementById('d1PersonalInfoClose').click();await new Promise(r=>setTimeout(r,30));setup(null,call);window.Date=RealDate}
    })()`);
    assert.deepEqual(v.before,['男性','36歳','2026年度○','S4','D4']);assert.deepEqual(v.next,['女性','37歳','2027年度×']);assert.deepEqual(v.empty,[]);assert.equal(v.statusB,'設定済み');assert.equal(v.sameRow,true);assert.equal(v.lineFits,true);assert.equal(v.overflow,false);assert.equal(new Set(v.colors).size,5);assert.equal(v.gray,'rgb(230, 232, 235)');assert.deepEqual(v.beforeFilter,[true,true,false]);assert.deepEqual(v.after,['男性','37歳','S4','D4']);assert.equal(v.afterStatus,'未設定あり');assert.deepEqual(v.nextAfter,v.next);assert.deepEqual(v.afterFilter,[false,true,false]);
   }
   console.log('#1144 actual generated personal attributes: 320/390 one row, five colors, rank optional, JST April 1 and birthday PASS');

  }
  // #731: actual generated menu CSS, all existing IDs and visibility states; no business operations.
  {
   const ids=['d1AuditOpen','d1NoticeOpen','d1DeveloperPinOpen','d1DeveloperMasterOpen','d1PerfOpen','d1ReceiptReviewOpen','d1PersonalInfoOpen','d1LineQuotaOpen','d1SystemStatusOpen','d1GroupConfigOpen','d1ManualMemberOpen'];
   for(const width of [360,400,680]){
    const id=++seq;const metrics=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:844,deviceScaleFactor:1,mobile:false}}));});assert.ok(!metrics.error);
    const result=await evalInPage(`(()=>{const ids=${JSON.stringify(ids)},d=document.getElementById('manageDialog'),heading=document.getElementById('d1DeveloperHeading'),enroll=document.getElementById('d1DeveloperEnrollOpen'),buttons=ids.map(id=>document.getElementById(id));if(!heading||!enroll||buttons.some(b=>!b))return {missing:true};const grid=heading.parentElement,original=[heading,enroll,...buttons].map(b=>[b,b.hidden,b.disabled]),wasOpen=d.open;const parentOrder=buttons.every(b=>b.parentElement===grid)&&buttons.every((b,i)=>i===0||!!(buttons[i-1].compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING));const scenarios=[['d1DeveloperMasterOpen'],['d1DeveloperPinOpen'],['d1DeveloperMasterOpen','d1PersonalInfoOpen'],['d1DeveloperMasterOpen','d1ReceiptReviewOpen'],['d1DeveloperPinOpen','d1NoticeOpen','d1LineQuotaOpen'],ids];const checks=[];try{if(!wasOpen)d.showModal();heading.hidden=false;for(const hidden of scenarios){enroll.hidden=true;buttons.forEach(b=>{b.hidden=hidden.includes(b.id);b.disabled=b.hidden});const visible=buttons.filter(b=>!b.hidden),bounds=visible.map(b=>b.getBoundingClientRect());const compact=bounds.every((r,i)=>r.width>0&&r.height>0&&(i%2===0?Math.abs(r.left-bounds[0].left)<1:i>0&&r.left>bounds[i-1].left&&Math.abs(r.top-bounds[i-1].top)<1)&&(i<2||i%2!==0||r.top>bounds[i-2].top));const hiddenGone=buttons.filter(b=>b.hidden).every(b=>b.getClientRects().length===0&&b.disabled);const columns=visible.every(b=>getComputedStyle(b).gridColumnStart==='auto'&&getComputedStyle(b).gridColumnEnd==='auto');const icons=visible.every(b=>!!b.dataset.skyIcon&&getComputedStyle(b,'::before').backgroundImage.includes('sky-premium-icons.webp'));checks.push({count:visible.length,compact,hiddenGone,columns,icons,visible:visible.map(b=>b.id)});}enroll.hidden=false;buttons.forEach(b=>{b.hidden=true;b.disabled=true});const e=enroll.getBoundingClientRect(),g=grid.getBoundingClientRect();const enrollmentFull=e.width>=g.width-2&&getComputedStyle(enroll).gridColumnEnd==='-1';return {parentOrder,checks,enrollmentFull};}finally{for(const [b,h,disabled] of original){b.hidden=h;if('disabled' in b)b.disabled=disabled;}if(!wasOpen)d.close();}})()`);
    assert.equal(result.parentOrder,true,JSON.stringify(result));assert.equal(result.enrollmentFull,true,JSON.stringify(result));assert.equal(result.checks[0].count,10);assert.equal(result.checks[0].visible[6],'d1LineQuotaOpen');for(const c of result.checks)for(const k of ['compact','hiddenGone','columns','icons'])assert.equal(c[k],true,JSON.stringify({width,k,c}));
   }
   console.log('Developer menu actual generated Chromium: 360/400/680 widths, compact order, six visibility combinations, hidden controls, icons and full-width enrollment PASS');
  }
  const appArt=await evalInPage('new Promise(resolve=>{const image=new Image();image.onload=()=>{const c=document.createElement("canvas");c.width=image.naturalWidth;c.height=image.naturalHeight;const ctx=c.getContext("2d");ctx.drawImage(image,0,0);const transparent=Array.from({length:12},(_,i)=>ctx.getImageData((i%4)*192+1,Math.floor(i/4)*192+1,1,1).data[3]);const pixels=ctx.getImageData(0,0,c.width,c.height).data;let opaque=0;for(let j=3;j<pixels.length;j+=4)if(pixels[j]===255)opaque++;const icon=getComputedStyle(document.querySelector("h1"),"::before"),button=getComputedStyle(document.querySelector("#cashCounter"),"::before");resolve({w:image.naturalWidth,h:image.naturalHeight,icon:icon.backgroundImage,bg:icon.backgroundColor,buttonBg:button.backgroundColor,transparent,opaque,menu:document.querySelector("#cashCounter").textContent});};image.onerror=()=>resolve(null);image.src="/sky-premium-icons.webp"})');
  assert.ok(appArt&&appArt.w===768&&appArt.h===576&&appArt.icon.includes("sky-premium-icons.webp")&&appArt.menu.includes("現金確認")&&appArt.bg==="rgba(0, 0, 0, 0)"&&appArt.buttonBg==="rgba(0, 0, 0, 0)"&&appArt.transparent.every(a=>a===0)&&appArt.opaque>50000,JSON.stringify(appArt));
  {
   const id=++seq;const response=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width:1200,height:810,deviceScaleFactor:1,mobile:false}}));});assert.ok(!response.error);
   const distinct=new Map();for(const [k,v] of Object.entries(skyMenus))if(!distinct.has(skyTabs.tabbedImageKey(k)))distinct.set(skyTabs.tabbedImageKey(k),[k,v]);
   assert.equal(distinct.size,6);
   const rev4Distinct=new Map();for(const [key,v] of Object.entries(rev4Menus)){const [version,k]=key.split('/'),group=version+'/'+skyTabs.tabbedImageKey(k);if(!rev4Distinct.has(group))rev4Distinct.set(group,[key,v]);else assert.equal(skyPreviews[key],skyPreviews[rev4Distinct.get(group)[0]]);}
   assert.equal(rev4Distinct.size,12);
   for(const [k,tiles] of [...distinct.values(),...rev4Distinct.values()]){
    const url='/sky-menu-preview/'+k;await evalInPage('location.href='+JSON.stringify(url)+';true');
    await until(async()=>{try{return await evalInPage('location.pathname==='+JSON.stringify(url)+'&&document.readyState==="complete"&&document.querySelectorAll(".tile").length==='+tiles.length);}catch{return false;}});
    const result=await evalInPage('(()=>[...document.querySelectorAll(".tile")].map(t=>{const r=t.getBoundingClientRect(),p=t.querySelector(".panel"),l=t.querySelector(".label"),a=t.querySelector(".art"),b=l.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,label:l.textContent,fit:b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom&&p.scrollWidth<=p.clientWidth+1,art:!!a,src:a?getComputedStyle(a).backgroundImage.startsWith("url(\\\"data:image/webp;base64,"):false};}))()');
    assert.equal(result.length,tiles.length);
    for(let i=0;i<tiles.length;i++){const t=tiles[i],v=result[i];assert.deepEqual({x:v.x,y:v.y,width:v.width,height:v.height},t.bounds);assert.equal(v.label,t.label);assert.ok(v.fit,JSON.stringify(v));assert.equal(v.art,!t.tab);if(v.art)assert.ok(v.src);}
   }
  }
  console.log('Sky generated sprite: 768x576 asset, application header, six V8 and twelve REV4 V14/V15 preview layouts and exact labels/bounds PASS');
  // #1144 role switch: real rendered HTML, generated theme assets, strict CSP,
  // fictional authenticated status, normal/cancel/conflict/recovery UI paths.
  {
   const storageBefore=await evalInPage("JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage).sort()])");
   const statusBefore=roleFixture.calls.filter(x=>x==='status').length;
   await evalInPage("location.href='/role-screen-test?hidden=1';true");
   const get=(expr)=>evalInPage("(()=>{const q=id=>document.getElementById(id);return ("+expr+");})()");
   const wait=(expr)=>until(async()=>{try{return await get(expr)}catch{return false}});
   const exec=(script)=>evalInPage("(()=>{const q=id=>document.getElementById(id);"+script+";return true;})()");
   await wait("location.pathname==='/role-screen-test'&&window.__roleHidden===true&&q('role')?.textContent==='確認中'&&document.readyState==='complete'");
   assert.equal(roleFixture.calls.filter(x=>x==='status').length,statusBefore,'hidden startup must not issue status');
   await exec("window.__roleHidden=false;document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pageshow'))");
   await wait("location.pathname==='/role-screen-test'&&q('role')?.textContent==='開発者'&&!q('target').disabled");
   assert.equal(roleFixture.calls.filter(x=>x==='status').length,statusBefore+1,'first visible startup must resume exactly once');
   console.log('#1144 LIFF initially hidden then visible: status read resumes once PASS');
   const begin=async()=>{await exec("q('target').value='member';q('target').dispatchEvent(new Event('change'));q('begin').click()");await wait("!q('challenge').hidden&&!q('secret').disabled");assert.equal(await get("q('confirm').disabled"),true);};
   const confirm=async(mode)=>{roleFixture.mode=mode;await exec("q('secret').value='12345678';q('secret').dispatchEvent(new Event('input'));q('confirm').click()");await wait("q('secret').value===''&&!q('refresh').disabled");};
   const refresh=async()=>{roleFixture.mode='ok';await exec("q('refresh').click()");await wait("!q('target').disabled");};
   // stage-ui v0.16.63 final generated cascade: ordinary buttons >=30px,
   // inputs/selects >=28px. Preserve actual shared compact controls.
   for(const width of [320,390,680]){
    const id=++seq;const r=await new Promise(resolve=>{pending.set(id,resolve);ws.send(JSON.stringify({id,method:'Emulation.setDeviceMetricsOverride',params:{width,height:844,deviceScaleFactor:1,mobile:false}}));});assert.ok(!r.error);
    const readyGeometry=await get("({viewport:innerWidth,scroll:document.documentElement.scrollWidth,controls:['refresh','close','target','begin'].map(id=>{const r=q(id).getBoundingClientRect();return {id,left:r.left,right:r.right,height:r.height}})})");assert.ok(readyGeometry.scroll<=readyGeometry.viewport+1&&readyGeometry.controls.every(r=>r.left>=0&&r.right<=readyGeometry.viewport+1&&r.height>=(r.id==='target'?28:30)),JSON.stringify(readyGeometry));
    assert.equal(await get("document.querySelector('h1').dataset.skyIcon==='access'&&getComputedStyle(document.querySelector('h1'),'::before').backgroundImage.includes('sky-premium-icons.webp')&&getComputedStyle(document.querySelector('h1')).fontSize==='20px'"),true);
    await begin();
    const challengeGeometry=await get("({viewport:innerWidth,neutral:q('message').classList.contains('stage-system-message--neutral'),controls:['secret','cancel','confirm'].map(id=>{const r=q(id).getBoundingClientRect();return {id,left:r.left,right:r.right,height:r.height}})})");assert.ok(challengeGeometry.neutral&&challengeGeometry.controls.every(r=>r.left>=0&&r.right<=challengeGeometry.viewport+1&&r.height>=(r.id==='secret'?28:30)),JSON.stringify(challengeGeometry));
    await exec("q('secret').value='12345678';q('secret').dispatchEvent(new Event('input'));q('cancel').click()");
    assert.equal(await get("q('challenge').hidden&&q('secret').value===''&&q('begin').disabled"),true);
   }
   await begin();await confirm('wrong');assert.equal(await get("!q('challenge').hidden&&q('message').classList.contains('stage-system-message--warning')"),true);
   await confirm('expired');assert.equal(await get("q('challenge').hidden&&q('target').disabled"),true);
   await refresh();await begin();await confirm('locked');assert.equal(await get("q('challenge').hidden&&q('target').disabled&&q('message').textContent.includes('15分')"),true);
   roleFixture.lockedUntil=0;await refresh();await begin();await confirm('unknown');assert.equal(await get("q('begin').disabled&&q('message').textContent.includes('再送せず')"),true);
   const attempted=roleFixture.calls.filter(x=>x==='confirm').length;
   await refresh();assert.equal(await get("q('role').textContent==='メンバー'&&q('message').textContent.includes('再送せず')"),true);assert.equal(roleFixture.calls.filter(x=>x==='confirm').length,attempted);
   roleFixture.role='developer';await refresh();await begin();await confirm('ok');assert.equal(await get("q('role').textContent==='メンバー'&&q('message').classList.contains('stage-system-message--success')&&q('begin').disabled"),true);
   roleFixture.mode='denied';await exec("q('refresh').click()");await wait("!q('reauthRow').hidden&&q('switcher').hidden");
   assert.equal(await get("q('message').classList.contains('stage-system-message--error')&&q('secret').value===''"),true);
   assert.equal(await evalInPage("JSON.stringify([Object.entries(localStorage).sort(),Object.entries(sessionStorage).sort()])"),storageBefore);
   await exec("q('close').click()");await until(async()=>{try{return await evalInPage("location.pathname==='/d1-app/liff/role-switch-close.html'")}catch{return false}});
   console.log('#1144 actual role screen 320/390/680, theme/controls, cancel, wrong/expired/lock, unknown/no resend/readback, success, denied, close PASS');
  }





 }finally{if(ws)ws.close();chrome.kill('SIGKILL');server.close();await delay(300);fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
