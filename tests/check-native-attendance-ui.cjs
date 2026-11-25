'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'d1-staging/app-native/d1-attendance.js'),'utf8'),assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(root);
 assert.doesNotMatch(assets['attendance.html'],/live\.html|src="live\.js|manageDialog/);
 const nodes={};for(const m of assets['attendance.html'].matchAll(/id="([^"]+)"/g))nodes[m[1]]={hidden:false,disabled:false,value:'',textContent:'',handlers:{},addEventListener(name,fn){this.handlers[name]=fn;},replaceChildren(...children){this.children=children;}};
 const calls=[],nav=[],sub='M-fictional',pr='PR-fictional-one';let locked=false,version=null,answer=true,memo='',failWrite=false,failRead=false,gate=null;
 const call=async(p,b)=>{
  calls.push([p,b]);assert.ok(['/api/session','/api/attendance/mine','/api/attendance/submit'].includes(p));
  if(p==='/api/session')return {role:'member',memberId:sub,participationAvailable:true};
  if(p==='/api/attendance/mine'){
   if(gate)await gate;if(failRead)throw Error('read failure');
   return {memberName:'架空本人',practices:[{practiceId:pr,date:'2026-12-31',place:'体育館',startTime:'09:00',endTime:'12:00'}],answers:[{practiceId:pr,attending:answer,registered:version!==null,memo,version,locked,reportedAt:version===null?null:'2026-11-25T00:00:00Z',lastReportedAt:null}]};
  }
  assert.equal(b.practiceId,pr);assert.equal(b.expectedVersion,version);version=version===null?0:version+1;answer=b.attending;memo=b.memo;
  if(failWrite)throw Error('lost response');return {operationId:b.operationId,practiceId:pr,participantId:sub,version,reportedAt:'2026-11-25T00:00:00Z'};
 };
 let done;gate=new Promise(r=>{done=r;});let sdkClose=0;
 const window={SMD1Transport:{call},SMDate:{date:x=>x,dateTimeJst:x=>x,practiceLabel:p=>p.date+' '+p.startTime+'～'+p.endTime+' '+p.place},liff:{isInClient:()=>true,init:async()=>{throw Error('must not reinitialize')},closeWindow:()=>sdkClose++},close:()=>nav.push('window.close')};
 vm.runInNewContext(source,{window,document:{getElementById:id=>nodes[id],body:{dataset:{liffId:'12345-abcdef'}}},Option:function(text,value){this.text=text;this.value=value;},location:{replace:p=>nav.push(p)},crypto:{randomUUID:()=> 'OP-fictional-000001'},setTimeout,clearTimeout});
 const flush=()=>new Promise(r=>setImmediate(r));const $=id=>nodes[id];const event={preventDefault(){}};
 assert.equal($('attendanceSave').disabled,true);assert.equal($('attendanceClose').disabled,true);done();gate=null;await flush();
 assert.equal($('attendanceForm').hidden,false);assert.equal($('attendanceName').textContent,'氏名：架空本人');assert.equal($('attendanceSave').disabled,true);assert.equal($('attendancePractice').value,'');assert.equal($('attendanceSummary').textContent,'回答状況　0/1件回答済み');assert.equal($('attendancePractice').children[0].text,'選択してください');assert.equal($('attendancePractice').children[1].text,'2026-12-31 09:00～12:00 体育館');
 $('attendancePractice').value=pr;$('attendancePractice').handlers.change();assert.equal($('attendanceSave').disabled,false);assert.equal($('attendanceAnswerStatus').textContent,'未回答');
 $('attendanceAttending').value='absent';$('attendanceMemo').value='架空備考';await $('attendanceForm').handlers.submit(event);
 assert.equal(version,0);assert.equal(answer,false);assert.equal($('attendanceSummary').textContent,'回答状況　1/1件回答済み');assert.equal($('attendanceAnswerStatus').textContent,'回答済み：欠席');assert.match($('attendanceStatus').className,/success/);
 locked=true;await $('attendanceReload').handlers.click();assert.equal($('attendanceSave').disabled,true);const n=calls.length;await $('attendanceForm').handlers.submit(event);assert.equal(calls.length,n);
 locked=false;await $('attendanceReload').handlers.click();failWrite=true;$('attendanceAttending').value='attend';await $('attendanceForm').handlers.submit(event);
 assert.equal(version,1);assert.equal($('attendanceSave').disabled,true);assert.match($('attendanceStatus').className,/error/);const n2=calls.length;await $('attendanceForm').handlers.submit(event);assert.equal(calls.length,n2);
 failWrite=false;await $('attendanceReload').handlers.click();assert.equal($('attendanceSave').disabled,false);
 failRead=true;await $('attendanceReload').handlers.click();assert.equal($('attendanceSave').disabled,true);
 await $('attendanceClose').handlers.click();assert.equal(sdkClose,1);assert.deepEqual(nav,[]);assert.equal($('attendanceForm').hidden,true);
 const browser={};vm.runInNewContext(assets['d1-live-transport.js'],{window:browser,location:{protocol:'https:',hostname:'zenryoku-smash-app-native-business-stage.example.workers.dev',pathname:'/d1-app/liff/attendance.html'}});
 assert.ok(browser.SMD1Transport);await assert.rejects(()=>browser.SMD1Transport.call('/api/overview'),/この画面では利用できない/);
 console.log('Standalone attendance: independent UI, identity read, save/lock/unknown/reload, no management, LIFF close PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
