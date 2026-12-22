#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const gas=read('gas-staging/コード.gs'),ui=read('live.js'),html=read('live.html'),worker=read('cloudflare-worker/worker.js');
let n=0;const ok=(condition,message)=>{assert.ok(condition,message);n++};
function fails(fn,code){assert.throws(fn,e=>!!e&&e.smCode===code,code+' expected');n++;}
new Function(gas);new Function(ui);n+=2;
const start=gas.indexOf('/* v0.16.38a:'),end=gas.indexOf('function overview_(',start);
ok(start>=0&&end>start,'new schedule module must be present in GAS');
const text=gas.slice(start,end);
const str_=v=>String(v??'').trim(),fail_=(code,message)=>{const e=new Error(message);e.smCode=code;throw e};
const today_=()=> '2026-11-18', bool_=v=>v===true||v==='TRUE'||v==='true';
const iso_=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
 !Number.isNaN(new Date(s+'T00:00:00Z').getTime())&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const ledgerDate_=v=>Object.prototype.toString.call(v)==='[object Date]'?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(v):str_(v);
const safeCell_=v=>/^[=+@]/.test(String(v))?"'"+v:String(v);
const expectVersion_=(v,exp)=>{if(v!==Number(exp))fail_('CONFLICT','stale version');};
let scheduleRows=[
 ['TEST-20261116',new Date('2026-11-15T15:00:00Z'),'検証用体育館','19:00','21:00',2,true,'',0]
];
let writes=[],referenceMap={};
const sheet={
 appendRow(r){scheduleRows.push([...r]);writes.push('schedule.append');},
 deleteRow(n){scheduleRows.splice(n-2,1);writes.push('schedule.delete');},
 getRange(row,col,height,width){
  return {setValues(rows){
   ok(col===1&&height===1&&width===9,'schedule writes exactly nine cells in one row');
   scheduleRows[row-2]=[...rows[0]];writes.push('schedule.update');
  }};
 }
};
const sheetRows_=(ss,name)=>{
 if(name==='練習日程')return scheduleRows.map(r=>[...r]);
 return (referenceMap[name]||[]).map(r=>[...r]);
};
const sheet_=(ss,name)=>{
 if(name==='練習日程')return sheet;
 const rows=name==='試合セッション'?matchReferences.map(id=>[id]):(referenceMap[name]||[]);
 return {getLastRow:()=>rows.length+1,getRange:(row,col,height,width)=>({getValues:()=>
  rows.slice(row-2,row-2+height).map(r=>r.slice(col-1,col-1+width))})};
};
let matchReferences=[];
const ss={
 getSheetByName(name){
  if(name==='試合セッション')return {
   getLastRow:()=>matchReferences.length+1,
   getRange:(row,col,height,width)=>({getValues:()=>{
    ok(row===2&&col===1&&height===matchReferences.length&&width===1,
      'match practice references read from the real A-column layout');
    return matchReferences.map(x=>[x]);
   }})
  };
  return null;
 }
};
const Utilities={formatDate(d,tz,fmt){
 ok(tz==='Asia/Tokyo'&&fmt==='HH:mm','time canonicalization uses JST');
 return '09:00';
}};
let ledgerRecords=[{date:'2026-11-01',label:'引継',rowId:'OPENING',kind:'opening',
 practiceId:'',status:'confirmed',income:0,expense:0,balance:10000,version:1}];
const ledgerReads=()=>ledgerRecords.map(row=>({...row}));
const balanceRecalc=(rows,old)=>{
 rows.sort((a,b)=>a.date.localeCompare(b.date)||a.rowId.localeCompare(b.rowId));
 let balance=0;
 for(const row of rows){
  if(row.kind==='opening'){balance=row.balance;continue;}
  balance+=row.income-row.expense;row.balance=balance;
 }
 for(const previous of old.filter(row=>row.status==='confirmed')){
  const matching=rows.find(r=>r.rowId===previous.rowId);
  if(!matching||matching.balance!==previous.balance)fail_('CONFLICT','確定済み残高の変更');
 }
};
const ledgerWrite=(_ss,rows)=>{ledgerRecords=rows.map(row=>({...row}));writes.push('ledger.write');};
const funcs=new Function('str_','fail_','today_','bool_','iso_','ledgerDate_','safeCell_','expectVersion_',
 'sheetRows_','sheet_','Utilities','entries_','balanceRecalc_','writeLedger_',
 text+'\nreturn {scheduleList_,scheduleChange_,scheduleRows_,scheduleData_,scheduleDeleteTargets_};')(
 str_,fail_,today_,bool_,iso_,ledgerDate_,safeCell_,expectVersion_,sheetRows_,sheet_,Utilities,
 ledgerReads,balanceRecalc,ledgerWrite
);
const member={role:'admin'},list=()=>funcs.scheduleList_(ss,member,{}).data.schedules;
ok(list().length===0,'legacy master lists only today or later');
const add=(id,date,overrides={})=>funcs.scheduleChange_(ss,member,{
 action:'add',practiceId:id,date,place:'曽谷公民館',startTime:'9:00',endTime:'13:00',hours:4,
 remark:'',...overrides
}).data;
const id='PR-test-create-00000001';
const first=add(id,'2026/11/22',{remark:'練習確認'});
ok(first.version===1&&first.action==='add'&&first.practiceId===id,'fixed-id addition returns version');
ok(scheduleRows.length===2&&scheduleRows[1][6]===false,'new practice is not public before confirmation');
ok(list()[0].date==='2026-11-22'&&list()[0].remark==='練習確認','list shows nonconfirmed practice and remark');
fails(()=>add(id,'2026-11-23'),'BAD_REQUEST');
fails(()=>add('PR-test-create-00000002','2026-11-22'),'CONFLICT');
fails(()=>add('PR-test-create-00000002','2026-11-17'),'BAD_REQUEST');
const feeCategory=funcs.scheduleData_({date:'2026-11-24',place:'曽谷公民館',
 startTime:'09:00',endTime:'11:30',hours:3,remark:''});
ok(feeCategory.hours===3&&feeCategory.endTime==='11:30','2.5-hour practice accepts 3-hour fee category');
fails(()=>add('PR-test-create-00000002','2026-11-24',{hours:5}),'BAD_REQUEST');
fails(()=>add('PR-test-create-00000002','2026-11-24',{startTime:'13:00',endTime:'12:30',hours:3}),'BAD_REQUEST');
fails(()=>add('PR-test-create-00000002','2026-11-24',{startTime:'25:00'}),'BAD_REQUEST');
fails(()=>add('PR-test-create-00000002','2026-11-24',{place:''}),'BAD_REQUEST');
const edited=funcs.scheduleChange_(ss,member,{
 action:'edit',practiceId:id,expectedVersion:1,date:'2026-11-23',
 place:'北方小学校',startTime:'17:00',endTime:'19:00',hours:2,remark:'候補日'
}).data;
ok(edited.version===2&&list()[0].date==='2026-11-23'&&list()[0].hours===2,
 'edit keeps fixed ID and increments version');
fails(()=>funcs.scheduleChange_(ss,member,{action:'delete',practiceId:id,expectedVersion:1}),'CONFLICT');
referenceMap['出欠回答']=[[id,'person-1',null,null,null,false]];
fails(()=>funcs.scheduleChange_(ss,member,{action:'edit',practiceId:id,expectedVersion:2,
 date:'2026-11-24',place:'曽谷公民館',startTime:'09:00',endTime:'13:00',hours:4}),'CONFLICT');
referenceMap={};
matchReferences=[id];
ok(funcs.scheduleDeleteTargets_(ss,id)['試合セッション'].length===1,'match references are included in deletion plan');
matchReferences=[];
const confirmed=funcs.scheduleChange_(ss,member,{action:'confirm',practiceId:id,expectedVersion:2}).data;
ok(confirmed.version===3&&list()[0].enabled===true&&confirmed.ledgerCreated===true,
 'confirmation publishes existing row and creates matching ledger');
ok(ledgerRecords.filter(r=>r.rowId==='P-'+id).length===1&&
 ledgerRecords.find(r=>r.rowId==='P-'+id).date==='2026-11-23'&&
 ledgerRecords.find(r=>r.rowId==='P-'+id).status==='open',
 'published practice immediately creates one OPEN provisional future ledger row');
ok(gas.includes("if(action==='delete')return scheduleDeleteExecute_(ss,member,payload,existing)"),'delete confirmed schedules via guarded cascade');
fails(()=>funcs.scheduleChange_(ss,member,{action:'edit',practiceId:id,expectedVersion:3}),'FORBIDDEN');
const id2='PR-test-create-00000003';
const created=add(id2,'2026-11-24',{place:'=HYPERLINK("unsafe")'});
ok(scheduleRows[2][2].startsWith("'"),'spreadsheet formula injection prevented in place');
ok(list().length===2,'unconfirmed date can be listed; deletion verified separately');
ok(writes.filter(x=>x==='schedule.append').length===2,'two additions append only practice rows');
ok(writes.filter(x=>x==='ledger.write').length===1,
 'only schedule confirmation creates the linked ledger row once');
ok(!writes.some(x=>/payment|attendee/.test(x)),
 'publication does not change any attendance or payment record');
for(const bad of ['setPayment_(','cashSave_(']){
 ok(!text.includes(bad),'schedule module cannot mutate finance: '+bad);
}
ok(gas.includes("'練習日程':['practiceId','date','place','startTime','endTime','hours','enabled','remark','version']"),
 'practice schema includes legacy remarks and optimistic version');
ok(gas.includes("['overview','ledger.list','cash.get','schedule.list','schedule.delete.preview','participant.list']"),
 'schedule read requires duty/admin role');
ok(gas.includes("'schedule.change'")&&gas.includes("auditExisting_(ss,opId,op,member)"),
 'schedule writes protected by existing script lock and op audit');
ok(worker.includes("'/api/schedule/list':'schedule.list'")&&worker.includes("'/api/schedule/change':'schedule.change'"),
 'Worker protects schedule routes using existing authentication');
for(const key of ['scheduleDialog','scheduleAdd','scheduleWeekday','scheduleList','scheduleEditDialog',
 'scheduleDate','scheduleTimeSlot','scheduleHours','schedulePlace','scheduleRemark',
 'scheduleActionDialog','scheduleActionSubmit']){
 ok(html.includes('id="'+key+'"'),'legacy schedule component: '+key);
}
ok(!html.includes('id="scheduleFormSync"'),'old Google Form sync button removed');
ok(!html.includes('確定すると新システムの日程一覧に反映します'),'old explanatory sentence removed');
ok(html.includes('id="scheduleDate" class="dialog-input" type="date"'),'native calendar input');
ok(html.includes('id="scheduleWeekday"'),'selected weekday shown');
ok(html.includes('id="scheduleHours" class="dialog-select"')&&html.includes('時間区分'),
 'fee category label replaces actual practice duration');
ok(!html.includes('部内戦候補日 など'),'remark placeholder removed');
ok(ui.includes("'/api/schedule/list'")&&ui.includes("'/api/schedule/change'"),'UI calls schedule APIs');
ok(ui.includes("SC.rows=d.schedules.slice()"),'schedule UI uses server result, not demo data');
const cardSource=ui.slice(ui.indexOf('function renderScheduleMaster_(){'),ui.indexOf('async function loadScheduleMaster_('));
const makeScheduleNode=tag=>({
 tag,children:[],attributes:{},
 append(...children){this.children.push(...children);},
 replaceChildren(){this.children=[];},
 addEventListener(){},setAttribute(k,v){this.attributes[k]=v;},style:{},
});
const scheduleList=makeScheduleNode('list');
const renderScheduleCard=new Function('$','SC','document','D1_STANDARD_PATH','S','D1_TRANSPORT','scheduleDateLabel_','scheduleMoment_','scheduleBeforeStart_','paintScheduleToggle_',cardSource+'\nreturn renderScheduleMaster_();');
const scheduleRow={date:'2026-12-19',startTime:'09:00',endTime:'13:00',hours:4,place:'体育館',enabled:true,parkingEnabled:true,parkingOpen:false,parkingConfirmed:true,participationLocked:true};
const fakeScheduleDocument={createElement:makeScheduleNode};
const readScheduleCard=(role,ended=false,started=false,uncertain=false)=>{
 renderScheduleCard(()=>scheduleList,{rows:[scheduleRow],parkingUncertain:uncertain},fakeScheduleDocument,true,{actor:{role,scheduleDeleteAvailable:true}},{pending:()=>false},date=>date,()=>ended?0:Infinity,()=>!started&&!ended,(b,on)=>b.setAttribute('aria-pressed',String(on)));
 return scheduleList.children[0].children;
};
const adminCard=readScheduleCard('admin');
ok(adminCard[1].children[1].children.map(x=>x.textContent).join('/')==='駐車場管理/受付終了/確定済','parking followed by two explicit states');
ok(adminCard[1].children[1].children.slice(1).every(x=>x.className.includes('confirmed')),'closed and confirmed are green');
ok(readScheduleCard('admin',false,false,true)[1].children[1].children.slice(1).every(x=>x.className.includes('pending')&&x.textContent.includes('不明')),'uncertain result never green');
ok(adminCard[2].children[0].children[0].textContent==='参加者ロック'&&adminCard[2].children[0].children[1].attributes['aria-pressed']==='true','lock left of operation group');
ok(adminCard[2].children[1].children.map(x=>x.textContent).join('/')==='修正/削除/確定済'&&!adminCard[2].children[1].children[0].disabled,'confirmed edit before start, actions grouped');
ok(readScheduleCard('admin',false,true)[2].children[1].children[0].disabled,'confirmed edit disabled after start');
const endedCard=readScheduleCard('admin',true);
ok(endedCard[1].children.length===2&&endedCard[1].children[1].children[0].disabled&&endedCard[2].children.length===1&&endedCard[2].children[0].children.every(x=>x.disabled),'ended practice hides lock and disables actions');
ok(readScheduleCard('member')[1].children.length===1,'management controls hidden for non-admin');
ok(ui.includes("S.updateEpoch++"),'schedule change invalidates stale overview reads');
ok(ui.includes("'前回確認後に帳簿残金が変わりました'"),'cash warning shortened');
ok(!ui.includes('前回の現金確認後に帳簿残金が変更されています。内容を確認してください。'),
 'unnecessary cash follow-up removed');
ok(html.includes('white-space:nowrap;overflow:hidden;text-overflow:ellipsis'),
 'cash warning fits one line without overlap');
scheduleRows.push(['PR-test-today-00001','2026-11-18','曽谷公民館','09:00','11:30',3,false,'',1]);
ok(list().some(x=>x.date===today_()),'schedule list includes TODAY exactly');
ok(!list().some(x=>x.date<'2026-11-18'),'past dates still excluded');
console.log('PASS '+n+'/'+n+' legacy-v7 schedule, cash wording, auth, and financial isolation');


// Exercise the real editor functions without backend calls. This also
// protects the serialized schedule payload shared by both generated routes.
{
 const element=(tag,text='',cls='')=>({tag,textContent:text,className:cls,children:[],attributes:{},listeners:{},
  append(...items){this.children.push(...items);},
  replaceChildren(...items){this.children=items;},
  setAttribute(k,v){this.attributes[k]=v;},
  addEventListener(k,f){this.listeners[k]=f;},
  querySelectorAll(tag){return this.children.filter(x=>x.tag===tag);}
 });
 const fields={scheduleGui:element('div'),scheduleDate:{value:'2028-02-20'},scheduleWeekday:element('small'),scheduleTimeSlot:{value:'09:00-11:30'},
   scheduleHours:{value:'4'},schedulePlace:{value:'架空会場',options:[{value:'曽谷公民館',dataset:{}},{value:'架空会場',dataset:{custom:'1'}}]},scheduleRemark:{value:'架空の備考'},scheduleEditSubmit:{disabled:false}};
 const flatten=n=>[n,...(n.children||[]).flatMap(flatten)], start=ui.indexOf('function buildScheduleGui_('),end=ui.indexOf('function openScheduleEditor_',start);
 const validateStart=ui.indexOf('function scheduleFormPayload_()'),validateEnd=ui.indexOf('function renderScheduleMaster_',validateStart);
 const test=new Function('$','document','window','today','Option','scheduleDateValid_','updateScheduleWeekday_',ui.slice(start,end)+ui.slice(validateStart,validateEnd)+String.fromCharCode(10)+'return {buildScheduleGui_,scheduleFormPayload_};');
 const api=test(id=>fields[id]??flatten(fields.scheduleGui).find(x=>x.id===id),{createElement:element},{SMDate:{date:x=>x}},()=> '2028-02-20',function(text,value){return {text,value}},()=>true,()=>{});
 api.buildScheduleGui_({});
 const tag=k=>flatten(fields.scheduleGui).find(x=>x.id===k);
 const payload=()=>api.scheduleFormPayload_();
 assert.equal(payload().hours,4);assert.equal(payload().place,'架空会場');
 const e=tag('scheduleGuiEndMinute');e.value='00';e.listeners.change();assert.equal(payload().hours,2);
 e.value='30';e.listeners.change();assert.equal(payload().hours,3);assert.equal(payload().endTime,'11:30');
 flatten(fields.scheduleGui).find(x=>x.tag==='button'&&x.textContent==='4時間').listeners.click();
 assert.match(html,/id="scheduleDate"[^>]*type="date"/);
 fields.scheduleDate.value='2028-02-29';
 assert.equal(payload().hours,4);assert.equal(payload().date,'2028-02-29');
 const other=tag('scheduleOtherPlace');other.value='  新会場  ';assert.equal(payload().place,'新会場');other.value=' ';assert.throws(payload,/開催場所/);
 tag('scheduleGuiEndHour').value='08';tag('scheduleGuiEndHour').listeners.change();assert.equal(fields.scheduleEditSubmit.disabled,true);assert.throws(payload,/終了時刻/);
 console.log('#1172 schedule GUI: leap date, preserved stored rate, time-based suggestions and custom venue');
}

// #1221: exercise the actual parking manager, not just its card renderer.
// Save/readback, reopen and unknown result use the existing two reads only.
(async()=>{
 const nodes={};
 const element=tag=>({tag,children:[],attributes:{},handlers:{},textContent:'',open:false,disabled:false,
  append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},
  addEventListener(k,f){this.handlers[k]=f},setAttribute(k,v){this.attributes[k]=v}
 });
 for(const id of ['parkingPractice','parkingRefresh','parkingClose','parkingStatus','parkingRequests','parkingDialog'])nodes[id]=element(id);
 const id='PR-v4-card-state',base={practiceId:id,date:'2027-01-30',startTime:'09:00',endTime:'12:00',place:'架空会場',version:2,enabled:true,parkingEnabled:true};
 const SC={rows:[{...base,parkingOpen:true,parkingConfirmed:false},{...base,practiceId:'PR-other',parkingOpen:false,parkingConfirmed:true}],parkingUncertain:false};
 let open=1,confirmed=0,revision=1,pending=false,lose=false,failList=false,readCount=0,writes=0,renders=0,errors=0;
 const call=async(path,body)=>{
  if(path==='/api/schedule/list'){readCount++;return {schedules:[{...base,parkingOpen:!!open,parkingConfirmed:!!confirmed}],parkingPending:pending}}
  if(path==='/api/parking/list'){readCount++;if(failList)throw Error('read failed');return {practiceId:id,practices:[{...base,open,confirmed,revision}],requests:[],eligibleToken:'a'.repeat(64),parkingPending:pending}}
  assert.equal(path,'/api/parking/change');assert.equal(body.practiceId,id);assert.equal(body.expectedRevision,revision);writes++;
  if(lose){pending=true;throw Object.assign(Error('unknown'),{status:503})}
  revision++;
  if(body.action==='confirm'){open=0;confirmed=1}
  else{open=Number(body.open);if(open)confirmed=0}
  return {operationId:body.operationId,practiceId:id,action:body.action};
 };
 const begin=ui.indexOf('function reconcileScheduleParkingCard_('),end=ui.indexOf('function renderScheduleMaster_',begin);
 assert.ok(begin>=0&&end>begin);
 const manager=new Function('$','SC','document','S','D1_TRANSPORT','scheduleDateValid_','today','scheduleDateLabel_','call','Option','uuid','window','paintScheduleToggle_','dialog','close','renderScheduleMaster_',ui.slice(begin,end)+'\nreturn createScheduleParkingManager_();')(
  id=>nodes[id],SC,{createElement:element},{actor:{role:'admin'}},{pending:()=>pending},()=>true,()=> '2026-12-22',x=>x,call,function(text,value){return {text,value}},()=> 'OP-v4-test-'+writes,{SMStageUX:{showError:async()=>{errors++}}},(b,on)=>{b.textContent=on?'ON':'OFF';b.setAttribute('aria-pressed',String(on))},()=>{nodes.parkingDialog.open=true},()=>{nodes.parkingDialog.open=false},()=>{renders++}
 );
 const flush=()=>new Promise(r=>setImmediate(r)),flatten=n=>[n,...(n.children||[]).flatMap(flatten)],button=label=>flatten(nodes.parkingRequests).find(x=>x.tag==='button'&&x.textContent===label);
 const state=()=>[SC.rows[0].parkingOpen,SC.rows[0].parkingConfirmed];
 manager.open(id);await flush();assert.deepEqual(state(),[true,false]);assert.equal(readCount,2);
 await button('確定').handlers.click();assert.deepEqual(state(),[false,true]);assert.equal(readCount,4);
 await button('OFF').handlers.click();assert.deepEqual(state(),[true,false]);assert.equal(readCount,6);
 await button('確定').handlers.click();assert.deepEqual(state(),[false,true]);assert.equal(readCount,8);
 lose=true;await button('OFF').handlers.click();assert.deepEqual(state(),[undefined,undefined]);assert.equal(readCount,10);
 assert.equal(button('OFF').disabled,true);assert.equal(errors,1);
 await button('OFF').handlers.click();assert.equal(writes,4,'no unknown result resend');
 pending=false;lose=false;failList=true;await nodes.parkingRefresh.handlers.click();await flush();
 assert.deepEqual(state(),[undefined,undefined]);assert.match(nodes.parkingStatus.textContent,/読み込めません/);
 assert.deepEqual([SC.rows[1].parkingOpen,SC.rows[1].parkingConfirmed],[false,true],'other date untouched');
 assert.ok(renders>=6);console.log('#1221 parking card save/readback/unknown/failed read, no extra requests and other date isolation PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
