#!/usr/bin/env node
'use strict';
/**
 * Phase82 OFFLINE ONLY. Executes REAL current visitor-approval.js with a fake
 * DOM and synthetic data. No window.fetch, browser storage, LINE, Google or D1.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const js=fs.readFileSync(path.join(root,'visitor-approval.js'),'utf8');
const gas=fs.readFileSync(path.join(root,'gas-staging/コード.gs'),'utf8');
const live=fs.readFileSync(path.join(root,'live.js'),'utf8');
const routes=JSON.parse(fs.readFileSync(
  path.join(root,'d1-staging/phase38/api-domain-map.json'),'utf8'));

assert.ok(js.includes('const options=[...unique].sort('));
assert.ok(js.includes('oldA?1:-1'));
assert.ok(js.includes('oldA?b[1].date.localeCompare(a[1].date):a[1].date.localeCompare(b[1].date)'));
assert.ok(js.includes('a[1].startTime.localeCompare(b[1].startTime)||a[0].localeCompare(b[0])'));
assert.ok(js.includes('p.date<today&&confirmed.has(p.practiceId)'));
assert.ok(js.includes('unique.has(p.practiceId)'));
assert.ok(js.includes('for(const r of rows)'));
assert.ok(gas.includes("var dates=practices_(ss),attendees=sheetRows_(ss,'出欠回答');"));
assert.ok(gas.includes('function visitorMine_(ss,member)'));
assert.ok(gas.includes('function visitorAdminList_(ss,member)'));
assert.ok(live.includes('function validateVisitorPractices_(value)'));
assert.ok(live.includes('return value.practices.slice().sort('));
assert.equal(routes.routes.length,47);
assert.ok(routes.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));

class Node {
 constructor(name='div'){
  this.tagName=name;this.className='';this.children=[];this.listeners={};
  this.textContent='';this.value='';this.disabled=false;this.hidden=false;this.open=false;
 }
 append(...xs){this.children.push(...xs)}
 replaceChildren(...xs){this.children=[...xs]}
 setAttribute(k,v){this[k]=String(v)}
 addEventListener(name,fn){this.listeners[name]=fn}
 showModal(){this.open=true}
 close(){this.open=false}
}
const nodes={};
const document={
 getElementById:id=>nodes[id]||(nodes[id]=new Node(id)),
 createElement:tag=>new Node(tag)
};
const today='2026-11-22';
const SMDate={
 todayJst:()=>today,
 date:s=>s,
 dateTimeJst:s=>s,
 practiceLabel:p=>p.date+' '+p.place
};
let mine,admin;
const server=async url=>{
 if(url==='/api/visitor/mine')return mine;
 if(url==='/api/visitor/admin-list')return admin;
 throw Error('unexpected external path');
};
const w={SMDate,SMStageUX:{run:async(_label,fn)=>fn(),showError:async()=>{}}};
vm.runInNewContext(js,{window:w,document,Date,Intl,console},{filename:'visitor-approval.js'});

const makePractice=(practiceId,date,startTime='18:00')=>({
 practiceId,date,startTime,endTime:'21:00',place:'架空会場'
});
const makeRequest=(requestId,practiceId,date,status='pending',owner='SYN-OWNER')=>({
 requestId,practiceId,date,place:'架空会場',name:'架空ビジター',
 nameKana:'かくう',memo:'',status,version:1,
 requestedAt:'2026-11-21 12:00:00',requestedByMemberId:owner
});
const practices=[
 makePractice('SYN-LATE','2026-12-04','09:00'),
 makePractice('SYN-PAST','2026-11-20'),
 makePractice('SYN-SOON','2026-11-23','18:00'),
 makePractice('SYN-CONFIRMED-PAST','2026-11-19'),
 makePractice('SYN-TODAY','2026-11-22','09:00'),
 makePractice('SYN-SAME-DAY-Z','2026-11-23','18:00'),
 makePractice('SYN-SAME-DAY-A','2026-11-23','18:00')
];
const requests=[
 makeRequest('SYN-REQUEST-HISTORY','SYN-ORPHAN-HISTORY','2026-11-18'),
 makeRequest('SYN-REQUEST-PAST','SYN-PAST','2026-11-20'),
 makeRequest('SYN-REQUEST-MISSING-DATE','SYN-MISSING-DATE',''),
 makeRequest('SYN-REQUEST-FUTURE','SYN-SOON','2026-11-23')
];
const expected=[
 'SYN-TODAY','SYN-SAME-DAY-A','SYN-SAME-DAY-Z','SYN-SOON',
 'SYN-LATE','SYN-PAST','SYN-ORPHAN-HISTORY'
];
function optionIds(id){return nodes[id].children.map(n=>n.value)}
async function check(){
 mine={requests,practices,confirmedPracticeIds:['SYN-CONFIRMED-PAST']};
 admin={requests:requests.concat([makeRequest('SYN-ADMIN-OTHER','SYN-LATE','2026-12-04','approved','SYN-OTHER')]),
  practices,confirmedPracticeIds:['SYN-CONFIRMED-PAST']};
 w.SMVisitor.setup({api:server,actor:{role:'admin'}});
 await w.SMVisitor.loadMine();
 assert.deepEqual(optionIds('visitorMinePractice'),expected);
 assert.equal(nodes.visitorMinePractice.value,'SYN-TODAY');
 assert.ok(!optionIds('visitorMinePractice').includes('SYN-CONFIRMED-PAST'));
 assert.ok(!optionIds('visitorMinePractice').includes('SYN-MISSING-DATE'));
 await w.SMVisitor.loadAdmin();
 assert.deepEqual(optionIds('visitorAdminPractice'),expected);
 assert.equal(nodes.visitorAdminPractice.value,'SYN-TODAY');

 // Changes in *raw GAS/D1 response array order* do not affect the rendered
 // dropdown: UI deliberately sorts future asc / historical desc.
 mine={...mine,practices:[...practices].reverse(),requests:[...requests].reverse()};
 admin={...admin,practices:[...practices].reverse(),requests:[...admin.requests].reverse()};
 await w.SMVisitor.loadMine();
 await w.SMVisitor.loadAdmin();
 assert.deepEqual(optionIds('visitorMinePractice'),expected);
 assert.deepEqual(optionIds('visitorAdminPractice'),expected);

 // Confirmation only hides dates in the PAST, not future; selecting a
 // previously chosen eligible date remains allowed across refresh.
 nodes.visitorMinePractice.value='SYN-PAST';
 mine={...mine,confirmedPracticeIds:['SYN-CONFIRMED-PAST','SYN-PAST','SYN-SOON']};
 await w.SMVisitor.loadMine();
 assert.ok(!optionIds('visitorMinePractice').includes('SYN-PAST'));
 assert.ok(optionIds('visitorMinePractice').includes('SYN-SOON'));
 assert.equal(nodes.visitorMinePractice.value,'SYN-TODAY');

 // When the future list is empty, the UI prepends an empty placeholder;
 // all visible past dates remain descending, and no form is auto-selected.
 mine={requests:[requests[0]],practices:[practices[1]],confirmedPracticeIds:[]};
 await w.SMVisitor.loadMine();
 assert.deepEqual(optionIds('visitorMinePractice'),[
   '', 'SYN-PAST','SYN-ORPHAN-HISTORY'
 ]);
 assert.equal(nodes.visitorMinePractice.value,'');
 assert.equal(nodes.visitorMinePractice.disabled,false);

 // Unresolved deleted-date history with date='' cannot be displayed in
 // this selector; it must NOT be invented from a legacy Sheet or fake date.
 mine={requests:[requests[2]],practices:[],confirmedPracticeIds:[]};
 await w.SMVisitor.loadMine();
 assert.deepEqual(optionIds('visitorMinePractice'),['']);
 assert.equal(nodes.visitorMinePractice.disabled,true);

 // Admin action must be role-gated in the existing UI; server must still
 // independently enforce real LINE identity/role in future.
 w.SMVisitor.setup({api:server,actor:{role:'member'}});
 await assert.rejects(()=>w.SMVisitor.loadAdmin(),/管理者のみ閲覧/);
 const doc=fs.readFileSync(path.join(root,'docs/D1_PHASE82_VISITOR_UI_ORDER_READONLY.md'),'utf8');
 for(const term of ['Issue #391','47 API','GAS_ONLY','旧Sheets','未公開','現行UI',
  '過去','日付順','削除','No-Go','本番','実D1']){
  assert.ok(doc.includes(term),'missing boundary in doc: '+term);
 }
 console.log('PHASE82_CURRENT_VISITOR_UI_SORTS_INDEPENDENT_OF_BACKEND_ARRAY_ORDER_PASS');
 console.log('PHASE82_HISTORIC_REQUEST_UNION_CONFIRMED_PAST_AND_NULL_DATE_PASS');
 console.log('PHASE82_CURRENT_SERVER_MEMBER_SCOPE_UI_ADMIN_ROLE_AND_47_GAS_ONLY_PASS');
 console.log('PHASE82_NO_REAL_GOOGLE_D1_WORKER_LINE_LIFF_OR_PRODUCTION');
}
check().catch(e=>{console.error(e);process.exitCode=1});
