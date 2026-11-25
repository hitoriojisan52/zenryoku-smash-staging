'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(path.resolve(__dirname,'..'));
const src=assets['stage-ui.js'],start=src.indexOf('/* Dedicated D1 UI error taxonomy.'),end=src.indexOf('})(window);',start)+'})(window);'.length,window={};
assert.ok(start>=0&&end>start);vm.runInNewContext(src.slice(start,end),{window});
const d=window.SMD1Errors.details;
assert.equal(d({code:'invalid_input',detail:'LEDGER_DATE_FUTURE',apiPath:'/api/ledger/change',apiAction:'add'}).code,'ZS-FIN-ADD-FUTURE');
assert.match(d({code:'invalid_input',detail:'LEDGER_AMOUNT',apiPath:'/api/ledger/change',apiAction:'edit'}).title,/収支金額エラー/);
assert.equal(d({code:'D1_OPERATION_UNKNOWN',status:503,apiPath:'/api/ledger/change',apiAction:'add'}).code,'ZS-FIN-ADD-UNKNOWN');
assert.match(d({code:'D1_OPERATION_UNKNOWN'}).message,/再送せず/);
assert.equal(d({status:403,code:'forbidden_csrf',apiPath:'/api/member/apply'}).code,'ZS-MEM-SESSION');
assert.doesNotMatch(JSON.stringify(d({code:'secret-token',detail:'private SQL',message:'private raw value',apiPath:'/api/secret-token'})),/secret-token|private SQL|private raw/);
assert.match(assets['stage-ui.css'],/data-popup-kind="error".*border:2px solid #c62828/);
assert.match(assets['stage-ui.css'],/data-popup-kind="confirm".*border:2px solid #1976d2/);
assert.match(assets['stage-ui.css'],/data-popup-kind="danger".*data-popup-kind="warning".*border:2px solid #d69e00/);
assert.equal(d({code:'invalid_input',detail:'LEDGER_DATE_FUTURE',apiPath:'/api/ledger/change',apiAction:'add'}).title,'収支日付エラー（未来日）');
assert.doesNotMatch(d({code:'D1_OPERATION_UNKNOWN'}).title,/ZS-/);
assert.match(assets['stage-ui.js'],/inlineError\(item.message\)/);
assert.match(assets['match-confirm.js'],/inline.textContent = details.message/);
assert.match(assets['registration.js'],/setStatus\('error',message\)/);
for(const name of ['live.html','registration.html','guest.html','match.html','attendance.html']){
 for(const x of assets[name].matchAll(/<dialog\b[^>]*>/g))assert.match(x[0],/data-popup-kind="(?:screen|edit|confirm|danger|warning|error|busy|info)"/,name);
 for(const x of assets[name].matchAll(/<p id="(?:stageErrorMessage|registrationErrorMessage|guestErrorText)"[^>]*>/g))assert.doesNotMatch(x[0],/stage-system-message/,name);
}
const button=(page,id)=>[...assets[page].matchAll(/<button\b[^>]*>/g)].find(m=>m[0].includes('id="'+id+'"'))?.[0]||'';
for(const id of ['receiptBtn','visitorDecisionConfirm','d1MatchRestoreExecute'])assert.match(button('live.html',id),/btn-green/);
assert.match(button('live.html','cashReset'),/btn-danger/);
assert.match(button('registration.html','registrationSubmit'),/btn-green/);
assert.match(button('registration.html','registrationRefresh'),/btn-blue/);
assert.match(button('attendance.html','attendanceReload'),/btn-blue/);
assert.match(assets['live.js'],/btn-outline';button.textContent='確定解除'/);
assert.match(assets['live.js'],/setAttribute\('data-popup-kind',act==='delete'\?'danger':'confirm'\)/);
assert.match(assets['visitor-approval.js'],/setAttribute\('data-popup-kind',action==='reject'\?'danger':'confirm'\)/);
assert.match(assets['match-confirm.js'],/isError\?'error':danger\?'danger':'confirm'/);
for(const name of ['stage-ui.js','match-confirm.js','registration.js','d1-attendance.js','guest.js'])assert.match(assets[name],/SMD1Errors/);
assert.match(assets['match-confirm.js'],/対戦表：試合開始条件エラー/);assert.doesNotMatch(assets['match-confirm.js'],/ZS-MATCH-LINEUP/);
assert.match(assets['registration.js'],/registrationErrorTitle.*textContent=detail.title/);
for(const name of ['stage-ui.js','match-confirm.js','registration.js','d1-attendance.js','guest.js'])new vm.Script(assets[name],{filename:name});
console.log('Native shared error taxonomy, red modal borders, fixed safe reason codes and unknown-write protection PASS');

// Explicit label semantics across every generated business page and
// actual shared capture handler; no state reset / synthetic dismissal.
const labels=(page)=>Object.fromEntries([...assets[page].matchAll(/<button\b([^>]*)>([^<]*)<\/button>/gu)].map(m=>[(/\bid="([^"]+)"/.exec(m[1])||[])[1]||'',m[2]]));
const l=labels('live.html'),m=labels('match.html'),reg=labels('registration.html'),att=labels('attendance.html'),guest=labels('guest.html');
for(const id of ['refresh','stageRegistrationRefresh','memberAccessRefresh','visitorMineRefresh','visitorAdminRefresh','attendanceReload','participantReload','scheduleReload','d1ArchiveRefresh','d1ReceiptReviewRefresh','d1MatchArchiveRefresh'])assert.equal(l[id],'🔄 更新',id);
for(const id of ['closeManage','stageRegistrationClose','memberAccessClose','cashClose','participantClose','scheduleClose','closeLedger','receiptPreviewClose','d1ArchiveClose','d1ReceiptReviewClose','d1MatchArchiveClose'])assert.equal(l[id],'✕ 閉じる',id);
for(const id of ['stageErrorOkay','closeModal'])assert.equal(l[id],'閉じる',id);
assert.equal(l.saveCategory,'変更する');assert.equal(l.cashReset,'枚数をリセット');assert.equal(l.scheduleAdd,'＋ 日程追加');assert.equal(l.newLedgerRow,'＋');
assert.equal(m.finishMatch,'進行終了');assert.equal(m.regenerateMatch,'再生成');assert.equal(m.deleteMatch,'対戦表削除');assert.equal(m.undoMatch,'前に戻る');
assert.equal(m.refreshMatch,'🔄 更新');assert.equal(m.accessShareClose,'✕ 閉じる');assert.equal(reg.registrationClose,'✕ 閉じる');assert.equal(att.attendanceClose,'✕ 閉じる');
assert.equal(reg.registrationErrorClose,'閉じる');assert.equal(guest.guestErrorClose,'閉じる');
assert.equal(guest.guestRefresh,'🔄 更新');assert.equal(att.attendanceReload,'🔄 更新');
assert.doesNotMatch(assets['match.js'],/main\.textContent='(?:📋|🏸|⏭)/u);
for(const name of ['live.html','registration.html','guest.html','match.html','attendance.html'])assert.match(assets[name],/<script src="d1-ui-interaction.js"><\/script>/);
{
 const events={},make=(text,excluded=false)=>({textContent:text,hidden:false,children:[],closest:s=>excluded&&s.includes('alertdialog')?{}:null});
 const old=make('旧エラー'),newer=make('別画面エラー'),popup=make('ポップアップ本文',true),warning=make('警告'),nested=make('操作付き通知');nested.children=[{}];
 const doc={addEventListener(t,fn,capture){assert.equal(capture,true);events[t]=fn;},querySelectorAll(s){assert.equal(s,'.stage-system-message.stage-system-message--error');return [old,newer,popup,nested];}};
 vm.runInNewContext(assets['d1-ui-interaction.js'],{document:doc,window:{}});
 const control={closest(s){return s.startsWith('button,')?this:null;}},disabled={closest(s){return s.includes(':disabled')?this:s.startsWith('button,')?this:null;}},errorClose={closest(s){return s.includes('alertdialog')?this:s.startsWith('button,')?this:null;}},background={closest(){return null;}};
 const fire=(type,target,extra={})=>events[type]({type,target,isTrusted:true,...extra});
 fire('click',control,{isTrusted:false});fire('click',disabled);fire('click',errorClose);fire('click',background);fire('keydown',control,{key:'Tab'});
 assert.equal(old.textContent,'旧エラー');
 fire('pointerdown',control);assert.equal(old.textContent,'');assert.equal(newer.textContent,'');assert.equal(old.hidden,false);assert.equal(popup.textContent,'ポップアップ本文');assert.equal(warning.textContent,'警告');assert.equal(nested.textContent,'操作付き通知');
 old.textContent='今回の操作で新たに発生したエラー';assert.ok(old.textContent);
 for(const type of ['input','change','click','keydown']){old.textContent='再発';fire(type,control,{key:'Enter'});assert.equal(old.textContent,'');}
 const dialog={closest(s){return s==='dialog[open]'?this:null;}};old.textContent='再表示前';fire('cancel',dialog);assert.equal(old.textContent,'');
 // No focus, timer, observer, API or pending journal is involved.
 assert.equal(Object.hasOwn(events,'focusin'),false);assert.doesNotMatch(assets['d1-ui-interaction.js'],/localStorage|fetch\(|setTimeout|setInterval|MutationObserver|\.disabled\s*=/);
}
console.log('Native semantic button prefixes and trusted next-operation inline error dismissal PASS');
// All six shared kana fields request the native bubble, not an inline
// system error. A correction or close/reset releases only our custom error.
{
 const ids=['registrationKana','stageRegistrationKana','visitorKana','visitorMineEditKana','participantKana','memberAccessEditKanaV1657'];
 const fields=Object.fromEntries(ids.map(id=>[id,{id,disabled:false,message:'',reports:0,closest:s=>s==='form,dialog[open]'?{}:null,setCustomValidity(v){this.message=v;},reportValidity(){this.reports++;return !this.message;}}]));
 const events={},w={},doc={getElementById:id=>fields[id],addEventListener(t,fn){events[t]=fn;},querySelectorAll(){return [];}};
 vm.runInNewContext(assets['d1-ui-interaction.js'],{document:doc,window:w});
 for(const field of Object.values(fields)){
  assert.equal(w.SMD1FormValidation.show(field.id,'氏名カナはカタカナで入力してください。'),true);
  assert.match(field.message,/カタカナ/);assert.equal(field.reports,1);
  events.input({type:'input',target:field,isTrusted:false});assert.equal(field.message,'');
  w.SMD1FormValidation.show(field.id,'形式エラー');events.close({target:{contains:x=>x===field}});assert.equal(field.message,'');
 }
}
assert.match(assets['visitor-approval.js'],/氏名カナ：/);
for(const name of ['live.html','visitor.html'])assert.doesNotMatch(assets[name],/出欠は参加者一覧と同様に変更できます/);
console.log('Native kana validation bubbles across all shared forms and visitor card label PASS');
