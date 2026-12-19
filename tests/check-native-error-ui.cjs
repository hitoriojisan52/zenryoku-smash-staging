'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const assets=require('../scripts/app-native-legacy-assets.cjs').legacyAssets(path.resolve(__dirname,'..'));
// Native management extensions are still bundled into the same shared stylesheet.
const extension=require('node:fs').readFileSync(path.resolve(__dirname,'../d1-staging/app-native/d1-management-extension.css'),'utf8');
assert.ok(extension.includes('#d1ManualMemberDialog')&&extension.includes('#d1TournamentDialog'));
assert.ok(assets['stage-ui.css'].includes(extension));
assert.equal(Object.hasOwn(assets,'d1-management-extension.css'),false);
const src=assets['stage-ui.js'],start=src.indexOf('/* Dedicated D1 UI error taxonomy.'),end=src.indexOf('})(window);',start)+'})(window);'.length,window={};
assert.ok(start>=0&&end>start);vm.runInNewContext(src.slice(start,end),{window});
// Generated D1 pages must delegate exclusively to the shared taxonomy.
for(const name of ['stage-ui.js','match-confirm.js']){
 const script=assets[name];
 assert.doesNotMatch(script,/\bfunction legacy(?:Match)?ErrorDetails\b/,name);
 assert.equal([...script.matchAll(/\bfunction errorDetails\s*\(/g)].length,1,name);
 new vm.Script(script,{filename:name});
}
assert.match(assets['stage-ui.js'],/function errorDetails\(e\)\{return w\.SMD1Errors\.details\(e\); \}/);
assert.match(assets['match-confirm.js'],/function errorDetails\(error, labelForId\) \{return global\.SMD1Errors\.details\(error,'MATCH'\);\}/);
// The old Pages functions remain in the source, but D1 has no reference to them.
for(const [name,old,scope] of [['registration.js','safeError','REGISTRATION'],['guest.js','guestErrorText_','MATCH']]){
 assert.doesNotMatch(assets[name],new RegExp('\\b'+old+'\\b'),name);
 assert.ok(assets[name].includes("window.SMD1Errors.details(e,'"+scope+"')"),name);
 new vm.Script(assets[name],{filename:name});
}
const d=window.SMD1Errors.details;
assert.match(d({code:'OPERATION_UNCONFIRMED'},'REGISTRATION').message,/再送せず/);
assert.match(d({code:'GUEST_LINK_INVALID'},'MATCH').message,/新しいQR/);
assert.equal(d({code:'invalid_input',detail:'LEDGER_DATE_FUTURE',apiPath:'/api/ledger/change',apiAction:'add'}).code,'ZS-FIN-ADD-FUTURE');
assert.match(d({code:'invalid_input',detail:'LEDGER_AMOUNT',apiPath:'/api/ledger/change',apiAction:'edit'}).title,/収支金額エラー/);
assert.equal(d({code:'D1_OPERATION_UNKNOWN',status:503,apiPath:'/api/ledger/change',apiAction:'add'}).code,'ZS-FIN-ADD-UNKNOWN');
assert.match(d({code:'D1_OPERATION_UNKNOWN'}).message,/再送せず/);
for(const [path,detail,word,code] of [
 ['/api/visitor/decide','FINANCE_CONFIRMED','収支は確定済み','conflict'],
 ['/api/visitor/decide','VERSION_CHANGED','版が一致','conflict'],
 ['/api/attendance/submit','UNDECIDED_TODAY','開催日当日','invalid_input'],
 ['/api/participant/change','VISITOR_DELETE_ROUTE','ビジター管理','forbidden'],
 ['/api/schedule/add','SCHEDULE_DUPLICATE','同じ開催日','conflict'],
 ['/api/schedule/confirm','SCHEDULE_ALREADY_PUBLISHED','受付確定済み','conflict'],
 ['/api/member/manage/withdraw','MEMBER_WITHDRAW_PROTECTED','管理者を退会','forbidden'],
 ['/api/member/apply','MEMBER_KANA','全角カタカナ','invalid_input'],
 ['/api/receipt/upload','FINANCE_CONFIRMED','収支は確定済み','conflict'],
 ['/api/notification/change','NOTICE_GROUP_MISSING','配信グループ','conflict'],
 ['/api/tournament/change','TOURNAMENT_DUPLICATE','大会名称','conflict']
]){const item=d({apiPath:path,detail,code,message:'private raw value'});assert.ok(item.message.includes(word),detail);assert.doesNotMatch(JSON.stringify(item),/private raw value/);}
assert.match(d({code:'conflict'}).message,/可能性/);
assert.match(d({appliedButRefreshFailed:true,code:'forbidden',apiPath:'/api/member/manage/edit'}).message,/保存済みの可能性.*再送せず/);
for(const [detail,word,code,path] of [
 ['MANUAL_LINE_ID','33文字','invalid_input','developer/manual-member-register'],
 ['MANUAL_IDENTITY','本人ID','invalid_input','developer/manual-member-register'],
 ['MANUAL_MEMBER_EXISTS','既に登録','conflict','developer/manual-member-register'],
 ['MANUAL_REQUEST_EXISTS','利用申請履歴','conflict','developer/manual-member-register'],
 ['VISITOR_NAME','60文字','invalid_input','visitor/request'],
 ['VISITOR_KANA','カタカナ','invalid_input','visitor/modify'],
 ['VISITOR_CONTACT','500文字','invalid_input','visitor/decide'],
 ['NOTICE_GROUP_NAME','100文字','invalid_input','developer/group-config-save'],
 ['SMASH_CARD_CHANGED','編集対象','conflict','my-smash/managed/save']
])assert.match(d({code,detail,apiPath:'/api/'+path}).message,new RegExp(word));
for(const code of ['RECEIPT_AFTER_LEDGER_TARGET','RECEIPT_AFTER_LEDGER_UNKNOWN','RECEIPT_AFTER_LEDGER_FAILED']){
 const item=d({code,apiPath:'/api/receipt/upload',message:'raw private'});assert.match(item.message,/収支は保存済み/);assert.doesNotMatch(JSON.stringify(item),/raw private/);
}
assert.match(assets['live.js'],/code:warning,apiPath:'\/api\/receipt\/upload'/);
assert.match(assets['stage-ui.js'],/if\(processing\|\|errorDialog.open\)throw/);
assert.match(assets['stage-ui.js'],/if\(errorDialog.open\|\|processing\)return/);
assert.match(d({code:'conflict',detail:'MATCH_SHARE_LIMIT',apiPath:'/api/match/share'}).message,/1時間以内に10回/);
assert.match(d({code:'conflict',detail:'MATCH_RESTORE_ROSTER',apiPath:'/api/match/restore'}).message,/参加者情報が一致しない/);
assert.match(window.SMD1Errors.rejectedMessage({code:'insufficient_tickets',status:409,apiPath:'/api/my-smash/draw'}),/チケットが不足/);
assert.match(window.SMD1Errors.rejectedMessage({code:'conflict',detail:'SMASH_REWARDS_PENDING',status:409,apiPath:'/api/my-smash/draw'}),/チケット実績/);
assert.equal(window.SMD1Errors.rejectedMessage({code:'result_unknown',status:503,message:'private raw'}),'');
assert.match(assets['visitor-approval.js'],/pendingConfirmed=new Set/);
assert.match(assets['d1-visitor-admin-review.js'],/pendingConfirmed=new Set/);
assert.match(assets['visitor-approval.js'],/収支・参加者一覧は変更されません/);
assert.match(assets['d1-visitor-admin-review.js'],/収支・参加者一覧は変更されません/);
for(const [detail,word] of [['MATCH_GROUP_INFEASIBLE','2チーム'],['MATCH_LINEUP_GROUP','組み合わせ'],['MATCH_LINEUP_PARTICIPANT','除外・欠席中'],['MATCH_LINEUP_COURT','使用停止中'],['MATCH_NO_NEXT_ROUND','次の試合がありません'],['MATCH_INVALID_LOOKAHEAD','1～10'],['MATCH_VERSION_CONFLICT','別の操作']]){
 const error=d({code:'conflict',detail,apiPath:'/api/match/change',message:'secret participant ID'});assert.ok(error.message.includes(word));assert.doesNotMatch(JSON.stringify(error),/secret participant ID/);
}
assert.match(d({code:'MATCH_INVALID_GROUP'},'MATCH').message,/異なる2～3名/);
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
for(const id of ['d1ManualMemberSave','d1GroupConfigSave','d1TournamentSave','d1TournamentConfirmOk'])assert.match(button('live.html',id),/btn-green/,id);
for(const id of ['smashProfileSave','smashManagedUrSave','smashAdminResume','smashAdminStart','smashAdminScopeSave','smashAdminGrant','smashAdminSampleSave','smashAdminCardSave','smashManagedFixedSave','smashAdminLRSave','smashManagedConfirmOk','smashAdminOk','smashGachaOk'])assert.match(button('my-smash-gacha.html',id),/btn-green/,id);
for(const id of ['smashGachaRefresh','smashAdminRefresh','smashAuditRefresh','smashManagedUrRefresh','smashManagedFixedRefresh','smashDraw'])assert.match(button('my-smash-gacha.html',id),/btn-blue/,id);
assert.match(button('my-smash-gacha.html','smashAdminRetire'),/btn-danger/);
assert.match(button('registration.html','registrationSubmit'),/btn-green/);
assert.match(button('registration.html','registrationRefresh'),/btn-blue/);
assert.match(button('attendance.html','attendanceReload'),/btn-blue/);
assert.match(assets['live.js'],/btn-outline';button.textContent='確定解除'/);
assert.match(assets['live.js'],/setAttribute\('data-popup-kind',act==='delete'\?'danger':'confirm'\)/);
assert.match(assets['visitor-approval.js'],/setAttribute\('data-popup-kind',action==='reject'\?'danger':'confirm'\)/);
assert.match(assets['match-confirm.js'],/isError\?'error':danger\?'danger':'confirm'/);
for(const name of ['stage-ui.js','match-confirm.js','registration.js','d1-attendance.js','guest.js'])assert.match(assets[name],/SMD1Errors/);
// Assert the actual shared runtime message, not a string in an unreachable old function.
for(const [detail,reason] of [['MATCH_LINEUP_PARTICIPANT','除外・欠席'],['MATCH_LINEUP_COURT','使用停止中のコート'],['MATCH_LINEUP_GROUP','固定ペア・トリオ'],['MATCH_LINEUP_DUPLICATE','複数のチーム'],['MATCH_INVALID_LINEUP','予定試合']]){
 const item=d({apiPath:'/api/match/change',code:'conflict',detail,message:'private raw value'},'MATCH');
 assert.equal(item.title,'試合開始条件エラー');
 assert.match(item.message,new RegExp(reason));
 assert.doesNotMatch(item.title+' '+item.message,/ZS-MATCH-LINEUP|private raw value/);
 assert.match(item.code,/^ZS-MATCH-LINEUP/);
}
assert.match(assets['registration.js'],/registrationErrorTitle.*textContent=detail.title/);
for(const name of ['stage-ui.js','match-confirm.js','registration.js','d1-attendance.js','guest.js'])new vm.Script(assets[name],{filename:name});
assert.match(button('live.html','d1TournamentOpen'),/hidden disabled/);assert.match(assets['live.html'],/id="manageAdminSection"[\s\S]*?id="d1TournamentOpen"[\s\S]*?id="manageAccess"/);assert.match(assets['live.html'],/id="d1TournamentDialog"[^>]*data-popup-kind="screen"/);assert.match(assets['live.js'],/SMD1TournamentUI\?\.setup\(S.actor\)/);new vm.Script(assets['d1-tournament-ui.js']);assert.match(assets['d1-tournament-ui.js'],/btn-danger/);
assert.match(assets['live.html'],/id="d1TournamentOpen"[^>]*><span class="sky-legacy-symbol">🏆 <\/span>大会当番実績<\/button>/);assert.doesNotMatch(assets['live.html'],/🏆 大会当番担当実績管理/);
const tour=assets['live.html'].split('<dialog id="d1TournamentDialog"')[1].split('</dialog>')[0];
assert.match(tour,/(?:🏆 |🏆 <\/span>)大会当番実績/);assert.match(assets['live.html'],/<dialog id="d1TournamentConfirm" data-popup-kind="confirm" aria-labelledby="d1TournamentConfirmTitle">/);assert.doesNotMatch(tour,/id="d1TournamentConfirm"/);
assert.match(tour,/id="d1TournamentStatus"[\s\S]*id="d1TournamentYear"[\s\S]*id="d1TournamentRefresh"[\s\S]*id="d1TournamentList"[\s\S]*<details id="d1TournamentFormSection"/);
assert.match(tour,/placeholder="例：○季バドミントン大会、○季団体戦"/);assert.match(tour,/備考（任意）/);assert.match(tour,/<span class="payout-date-field"><input id="d1TournamentDate"[^>]*type="date" lang="ja" required><small id="d1TournamentWeekday" class="weekday-hint" aria-live="polite"><\/small><\/span>/);assert.match(assets['stage-ui.css'],/\.payout-date-field \.weekday-hint\{\s*position:absolute/);assert.doesNotMatch(tour,/id="d1TournamentMemo"[^>]*required/);
assert.doesNotMatch(assets['d1-tournament-ui.js'],/チケット|✅|⚠️|❌/);
assert.match(assets['stage-ui.css'],/#d1TournamentDialog \.stage-date-refresh-row\{display:flex;align-items:center;flex-wrap:nowrap!important/);
const fmt={window:{}};vm.runInNewContext(assets['date-format.js'],fmt);assert.equal(fmt.window.SMDate.practiceLabel({date:'2026-12-05',startTime:'9:00',endTime:'13:00',place:'曽谷公民館'}),'2026/12/05(土)09:00～13:00@曽谷公民館');
for(const name of ['live.html','visitor.html'])assert.match(assets[name],/<textarea id="visitorRequestNote"[^>]*maxlength="500"/);
assert.match(assets['live.js'],/window\.SMDate\.practiceLabel\(p\),p\.practiceId/);
assert.doesNotMatch(assets['live.html'],/9:00-13:00/);
console.log('Native shared error taxonomy, red modal borders, fixed safe reason codes and unknown-write protection PASS');

// Explicit label semantics across every generated business page and
// actual shared capture handler; no state reset / synthetic dismissal.
const labels=(page)=>Object.fromEntries([...assets[page].matchAll(/<button\b([^>]*)>(?:<span class="sky-legacy-symbol">([^<]*)<\/span>)?([^<]*)<\/button>/gu)].map(m=>[(/\bid="([^"]+)"/.exec(m[1])||[])[1]||'',(m[2]||'')+m[3]]));
const l=labels('live.html'),m=labels('match.html'),reg=labels('registration.html'),att=labels('attendance.html'),guest=labels('guest.html');
for(const id of ['refresh','stageRegistrationRefresh','memberAccessRefresh','visitorMineRefresh','visitorAdminRefresh','attendanceReload','participantReload','scheduleReload','d1ArchiveRefresh','d1ReceiptReviewRefresh','d1MatchArchiveRefresh'])assert.equal(l[id],'🔄 更新',id);
for(const id of ['closeManage','stageRegistrationClose','memberAccessClose','cashClose','participantClose','scheduleClose','closeLedger','receiptPreviewClose','d1ArchiveClose','d1ReceiptReviewClose','d1MatchArchiveClose'])assert.equal(l[id],'✕ 閉じる',id);
for(const id of ['stageErrorOkay','closeModal'])assert.equal(l[id],'閉じる',id);
assert.equal(l.saveCategory,'変更する');assert.equal(l.cashReset,'枚数をリセット');assert.equal(l.scheduleAdd,'＋ 日程追加');assert.equal(l.newLedgerRow,'＋');
assert.equal(m.finishMatch,'🛑 進行終了');assert.equal(m.regenerateMatch,'🔄 再生成');assert.equal(m.deleteMatch,'対戦表削除');assert.equal(m.undoMatch,'↩️ 前に戻る');assert.equal(l.matchManage,'🏸 対戦表操作');
assert.equal(m.matchClose,'✕ 閉じる');assert.equal(labels('match-view.html').matchClose,'✕ 閉じる');assert.match(assets['match-view.html'],/data-match-mode="view"/);assert.doesNotMatch(assets['match.html'],/<a[^>]*>戻る<\/a>/);assert.match(assets['match.html'],/id="accessQrButton"[\s\S]*?id="matchClose"/);assert.equal(m.refreshMatch,'🔄 更新');assert.equal(m.accessShareClose,'✕ 閉じる');assert.equal(reg.registrationClose,'✕ 閉じる');assert.equal(att.attendanceClose,'✕ 閉じる');
assert.equal(reg.registrationErrorClose,'閉じる');assert.equal(guest.guestErrorClose,'閉じる');
assert.equal(guest.guestRefresh,'🔄 更新');assert.equal(att.attendanceReload,'🔄 更新');
assert.match(assets['match.js'],/main\.textContent='📋 対戦表作成'/u);assert.match(assets['match.js'],/main\.textContent='🏸 試合開始'/u);assert.match(assets['match.js'],/main\.textContent='⏭️ 次の試合へ'/u);assert.match(button('match.html','regenerateMatch'),/btn-blue/);
assert.match(assets['live.js'],/cashSave'\)\.disabled=invalid\|\|legacy\|\|!valid\|\|S\.pending\.size>0/);assert.doesNotMatch(assets['live.js'],/cashSnapshot\.auditDate>today\(\)/);
assert.match(assets['live.html'],/id="cashStatus"[\s\S]*?id="cashDisabledReason"[\s\S]*?<div class="cash-summary">/);
assert.match(assets['match.html'],/<div class="stage-message-region"[^>]*>[\s\S]*?id="matchCourtWarning"[\s\S]*?id="matchAvailabilityMessage"[\s\S]*?id="matchInlineError"[\s\S]*?<\/div>\s*<section/);assert.ok(assets['match.html'].indexOf('id="matchCourtWarning"')<assets['match.html'].indexOf('id="matchPractice"'));
for(const name of ['live.html','registration.html','guest.html','match.html','attendance.html'])assert.match(assets[name],/<script src="d1-ui-interaction.js"><\/script>/);
{
 const events={},make=(text,excluded=false)=>({textContent:text,hidden:false,children:[],closest:s=>excluded&&s.includes('alertdialog')?{}:null});
 const old=make('旧エラー'),newer=make('別画面エラー'),popup=make('ポップアップ本文',true),warning=make('警告'),nested=make('操作付き通知');nested.children=[{}];
 const transientSuccess=make('保存完了'),transientWarning=make('一時警告'),transientInfo=make('一時案内'),processing=make('処理中'),persistent=make('継続制約');
 const doc={addEventListener(t,fn,capture){assert.equal(capture,true);events[t]=fn;},querySelectorAll(s){if(s==='.stage-system-message.stage-system-message--error')return [old,newer,popup,nested];assert.match(s,/#attendanceStatus.*#visitorPageStatus.*#schedulePageStatus.*#matchCourtWarning/);assert.doesNotMatch(s,/processing|confirmLockReason|collectionLockReason|matchAvailabilityMessage/);return [transientSuccess,transientWarning,transientInfo,popup,nested];}};
 vm.runInNewContext(assets['d1-ui-interaction.js'],{document:doc,window:{}});
 const control={closest(s){return s.startsWith('button,')?this:null;}},disabled={closest(s){return s.includes(':disabled')?this:s.startsWith('button,')?this:null;}},errorClose={closest(s){return s.includes('alertdialog')?this:s.startsWith('button,')?this:null;}},background={closest(){return null;}};
 const fire=(type,target,extra={})=>events[type]({type,target,isTrusted:true,...extra});
 fire('click',control,{isTrusted:false});fire('click',disabled);fire('click',errorClose);fire('click',background);fire('keydown',control,{key:'Tab'});
 assert.equal(old.textContent,'旧エラー');assert.equal(transientSuccess.textContent,'保存完了');
 fire('pointerdown',control);assert.equal(transientSuccess.textContent,'保存完了');assert.equal(old.textContent,'');assert.equal(newer.textContent,'');assert.equal(old.hidden,false);assert.equal(popup.textContent,'ポップアップ本文');assert.equal(warning.textContent,'警告');assert.equal(nested.textContent,'操作付き通知');
 fire('click',control);assert.equal(transientSuccess.textContent,'');assert.equal(transientWarning.textContent,'');assert.equal(transientInfo.textContent,'');assert.equal(processing.textContent,'処理中');assert.equal(persistent.textContent,'継続制約');
 old.textContent='今回の操作で新たに発生したエラー';assert.ok(old.textContent);
 for(const type of ['input','change','click','keydown']){old.textContent='再発';fire(type,control,{key:'Enter'});assert.equal(old.textContent,'');}
 const dialog={closest(s){return s==='dialog[open]'?this:null;}};old.textContent='再表示前';fire('cancel',dialog);assert.equal(old.textContent,'');
 // No focus, timer, observer, API or pending journal is involved.
 assert.equal(Object.hasOwn(events,'focusin'),false);assert.doesNotMatch(assets['d1-ui-interaction.js'],/localStorage|fetch\(|setTimeout|setInterval|MutationObserver|\.disabled\s*=/);
}
// Feature icons share the approved sprite. Exact title matching prevents suffix collisions.
{
 const sky=require('../scripts/sky-premium-art.cjs');
 const titles={'📁 領収書管理':'ledger','領収書の保存状況確認':'ledger','🖥️ システム稼働状況':'settings','📨 フォロー通知予定':'attendance','📨 配信グループ名':'settings','📝 手動利用者登録':'visitorAdmin','👥 全ビジター申請':'visitorAdmin','🏸 試合削除履歴':'match','試合の削除履歴':'match','📋 日程削除履歴':'settings','⚙ 運用管理メニュー':'settings','利用者情報':'access','🔐 開発者の初回登録':'access'};
 for(const [title,key] of Object.entries(titles)){
  const html='<h2>'+title+'</h2>',decorated=sky.decorate('live.html',html);
  assert.ok(decorated.includes('data-sky-icon="'+key+'"'),title);
  assert.equal(decorated.replace(/<[^>]+>/g,''),title);
  assert.equal(sky.decorate('live.html',decorated),decorated);
 }
 assert.equal(sky.decorate('live.html','<h2>確認</h2>'),'<h2>確認</h2>');
 assert.equal(sky.decorate('other.html','<h2>領収書管理</h2>'),'<h2>領収書管理</h2>');
 const live=assets['live.html'];
 // #731: the approved consolidated visitor administration replaces the former
 // developer-only duplicate; retain actual theme assertions on all live screens.
 assert.doesNotMatch(live,/id="d1AllVisitor(?:Dialog|Open|Search)"/);
 for(const [id,key] of Object.entries({d1ReceiptReviewDialog:'ledger',d1SystemStatusDialog:'settings',d1NoticeHistory:'attendance',d1FollowPlanDialog:'attendance',d1GroupConfigDialog:'settings',d1ManualMemberDialog:'visitorAdmin',visitorAdminDialog:'visitorAdmin',d1PersonalInfoDialog:'access',d1MatchArchiveDialog:'match',d1ArchiveDialog:'settings',manageDialog:'settings'})){
  const dialog=live.match(new RegExp('<dialog\\b[^>]*id="'+id+'"[\\s\\S]*?<\\/dialog>'))?.[0];
  assert.ok(dialog&&new RegExp('<h2\\b[^>]*data-sky-icon="'+key+'"').test(dialog),id);
 }
 for(const [id,key] of Object.entries({d1ArchiveOpen:'settings',d1SystemStatusOpen:'settings',d1FollowPlanOpen:'attendance',d1GroupConfigOpen:'settings',d1ManualMemberOpen:'visitorAdmin',d1DeveloperEnrollOpen:'access'})){
  const button=live.match(new RegExp('<button\\b[^>]*id="'+id+'"[^>]*>'))?.[0];
  assert.ok(button&&button.includes('data-sky-icon="'+key+'"'),id);
 }
}
console.log('Native semantic button prefixes and trusted next-operation inline error dismissal PASS');

// Reviewed completed notices only; gacha persistent errors/result fences are not dismissed.
assert.match(assets['my-smash-gacha.html'],/<body\b[^>]*data-d1-notice-policy="transient-only"/);
assert.equal([...assets['my-smash-gacha.html'].matchAll(/<script src="d1-ui-interaction.js"><\/script>/g)].length,1);
{
 const events={},success={textContent:'保存しました。',children:[],closest:()=>null},persistentError={textContent:'保存結果不明。再実行しないでください。',children:[],closest:()=>null};
 const doc={body:{dataset:{d1NoticePolicy:'transient-only'}},addEventListener(t,fn){events[t]=fn;},querySelectorAll(s){assert.notEqual(s,'.stage-system-message.stage-system-message--error');for(const id of ['d1TournamentStatus','d1ManualMemberStatus','smashGachaStatus','smashAdminStatus','smashManagedUrStatus','smashManagedFixedStatus'])assert.ok(s.includes('#'+id));assert.doesNotMatch(s,/smashImageStatus|d1GroupConfigStatus|processing/);return [success];}};
 vm.runInNewContext(assets['d1-ui-interaction.js'],{document:doc,window:{}});
 const control={closest(s){return s.startsWith('button,')?this:null;}},fire=(type,isTrusted=true)=>events[type]({type,target:control,isTrusted});
 fire('click',false);fire('pointerdown');assert.equal(success.textContent,'保存しました。');fire('click');assert.equal(success.textContent,'');assert.match(persistentError.textContent,/再実行しない/);
}
console.log('Reviewed business and gacha success-only notification dismissal PASS');

// Status is above the related diagnostic or unresolved-write actions.
for(const [status,action] of [['smashAdminStatus','smashRevealDemo'],['smashManagedUrStatus','smashManagedUrResolve'],['smashManagedFixedStatus','smashManagedFixedResolve']]){
 const html=assets['my-smash-gacha.html'];assert.ok(html.indexOf('id="'+status+'"')>=0&&html.indexOf('id="'+status+'"')<html.indexOf('id="'+action+'"'),status);
}


 // #1078: evaluate the actual generated warning functions, with synthetic roster.
 // Fixed trios occupy a single team slot, and all three members play together.
 {
  const js=assets['match.js'],begin=js.indexOf('function nativeSinglesPools_('),end=js.indexOf('function changeSinglesControl_(',begin);
  assert.ok(begin>=0&&end>begin);
  const warning={textContent:'',hidden:true},S={view:{participants:[],session:{}}};
  const context={S,$:id=>{assert.equal(id,'matchSinglesWarning');return warning;}};
  vm.runInNewContext(js.slice(begin,end)+'\nthis.warn=nativeSinglesWarning_;',context);
  const check=(n,singles,groups,courts,expected,excluded=[])=>{
   S.view.participants=Array.from({length:n},(_,i)=>({participationId:'P'+i}));
   const cfg={enabledCourts:courts,singlesIds:singles.map(i=>'P'+i),excludedIds:excluded.map(i=>'P'+i),fixedGroups:groups.map((g,i)=>({groupId:'G'+i,participationIds:g.map(j=>'P'+j)}))};
   context.warn(cfg);
   assert.equal(warning.textContent.includes('全コートを使用した場合にプレイ回数に差が生じます'),expected,JSON.stringify(cfg));
  };
  check(7,[0,1],[[2,3,4],[5,6]],[1,2],false);
  check(8,[0,1],[[2,3,4],[5,6,7]],[1,2],false);
  check(7,[0,1,2],[],[1,2],true);
  check(29,[0,1,2,3,4,5,6],[],[1,2,3],false);
  check(10,[0,1],[[2,3,4],[5,6]],[1,2],true);
  check(10,[0,1],[[2,3,4],[5,6]],[1],false);
  check(7,[0,1],[[2,3,4],[5,6]],[1,2],false,[2]);
 }
