/* Developer-only business audit projection. Never return raw audit JSON,
 * HMACs, LINE identities, secret inputs, contact notes or authentication data. */
import {developerAuthorized,developerFence} from './developer-authority.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {ScheduleWriteError} from './schedule-add.mjs';
const fail=code=>{throw new ScheduleWriteError(code);};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const labels=Object.freeze({
 'setup.admin':'初期管理者登録','setup.opening':'初期残高登録','schedule.add':'練習日程追加','schedule.edit':'練習日程修正','schedule.confirm':'練習日程確定','schedule.delete':'練習日程削除','schedule.auto':'日程自動確定',
 'attendance.submit':'参加連絡','participant.change':'参加者管理','visitor.request':'ビジター申請','visitor.decide':'ビジター審査','visitor.modify':'ビジター申請変更',
 'payment':'集金チェック変更','category':'集金区分変更','adjustment':'当日補正','expense':'当日支出','cash.save':'現金確認保存','ledger.change':'全体収支管理','receipt.claim':'領収書登録準備','receipt.attach':'領収書添付','receipt.trash.claim':'旧領収書の削除準備','receipt.trash.done':'旧領収書の削除確認','match.change':'対戦表操作','match.share.issue':'閲覧リンク発行','match.share.revoke':'閲覧リンク解除',
 'member.apply':'利用申請','member.manage.decide':'利用申請審査','member.manage.manual_register':'本番環境移行ツール・利用者登録','member.manage.edit':'利用者修正','member.manage.role':'利用者権限変更','member.manage.withdraw':'退会処理','developer.enroll':'開発者初回登録','developer.self_role':'自身の権限切替','developer.pin_change':'パスフレーズ変更','notification.setting':'LINE通知設定変更'
});
const actionLabels=Object.freeze({add:'追加',create:'作成',edit:'修正',delete:'削除',confirm:'確定',unlock:'確定解除',approve:'承認',reject:'却下',restore:'復旧',start:'試合開始',next:'次の試合',undo:'取り消し',finish:'終了',groups:'固定グループ変更',courts:'コート変更',regenerate:'再作成',pending:'承認待ち',approved:'承認済み',rejected:'却下済み',withdrawn:'申請取消',attend:'参加',undecided:'未定',absent:'欠席',member:'メンバー',student:'学生',visitor:'ビジター',shuttle:'シャトル担当',duty:'当番担当',admin:'管理者',developer:'開発者'});
const text=v=>typeof v==='string'&&v.length<=120&&!/[\u0000-\u001f\u007f]/.test(v)?v:'';
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)?v:'';
const time=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v))?v:'';
const yen=v=>Number.isSafeInteger(v)?v.toLocaleString('ja-JP')+'円':'';
const category=x=>Object.hasOwn(actionLabels,x)?actionLabels[x]:'';
const memberSource=db=>"SELECT m.member_id,m.display_name,m.name_kana,CASE WHEN d.elevated=1 AND m.is_admin=1 THEN 'developer' WHEN m.is_admin=1 THEN 'admin' WHEN "+effectiveDutySql(db.pinAuthorityEnabled===true)+" THEN 'duty' ELSE 'member' END AS role,m.active AS active FROM members m LEFT JOIN app_developer_accounts d ON d.member_id=m.member_id UNION ALL SELECT h.member_id,h.display_name,'' AS name_kana,'withdrawn' AS role,0 AS active FROM withdrawal_history h WHERE h.state='completed' AND NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=h.member_id) AND h.rowid=(SELECT MAX(x.rowid) FROM withdrawal_history x WHERE x.member_id=h.member_id AND x.state='completed')";
async function authority(db,sub){
 const m=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',sub).first();
 if(!m||!await developerAuthorized(db,sub,m.member_id))fail('forbidden');return m.member_id;
}
async function read(db,sub,stmt){const id=await authority(db,sub);let b;try{b=await db.batch([developerFence(db,sub,id),stmt]);}catch{fail('unavailable');}if(!Array.isArray(b)||b.length!==2||b.some(v=>v?.success!==true)||!Array.isArray(b[1].results))fail('unavailable');return b[1].results;}
export async function readAuditMembers({db,verifiedLineSubject:sub,body,developerEnabled}={}){
 if(!developerEnabled||!body||Object.keys(body).length)fail(developerEnabled?'invalid_input':'forbidden');
 const members=await read(db,sub,q(db,"SELECT u.member_id,u.display_name,u.name_kana,u.role,u.active,(SELECT MAX(o.timestamp_raw) FROM operation_audit o WHERE o.actor_member_id=u.member_id) AS last_at FROM (" +memberSource(db)+") u ORDER BY u.active DESC,u.name_kana,u.display_name,u.member_id LIMIT 1001"));
 if(members.length>1000||members.some(x=>!idOk(x.member_id)||!text(x.display_name)))fail('unavailable');
 return {ok:true,data:{members:members.map(x=>({memberId:x.member_id,name:x.display_name,nameKana:x.name_kana||'',role:x.role,active:x.active===1,lastAt:time(x.last_at)||null}))}};
}
function describe(x){
 let v;try{v=JSON.parse(x.result_json);}catch{v={};}
 const a=v?.response||{},before=v?.before||{},after=v?.after||{};
 let label=labels[x.operation]||'記録済み業務操作',details=[];
 const push=(k,val)=>{if(val)details.push(k+'：'+val);};
 if(x.operation==='developer.pin_change'||x.operation==='developer.enroll')return {at:time(x.timestamp_raw),label,details:[]};
 if(x.operation==='notification.setting'){push('通知区分',a.kind==='group'?'グループ':a.kind==='follow'?'個別フォロー':a.kind==='application'?'利用申請':a.kind==='visitor'?'ビジター申請':'');push('設定',typeof a.enabled==='boolean'?(a.enabled?'ON':'OFF'):'');}
 if(x.operation==='developer.self_role'){const from=category(a.from),to=category(a.to);if(from&&to)details.push(from+' → '+to);}
 if(['attendance.submit','participant.change'].includes(x.operation)){const status=category(a.attendanceStatus)||(typeof a.attending==='boolean'?(a.attending?'参加':'欠席'):'');if(a.action==='delete')label='参加者回答削除';else push('出欠',status);}
 if(x.operation==='visitor.decide'||x.operation==='visitor.modify')push('状態',category(a.status));
 if(x.operation==='ledger.change'||x.operation==='match.change')push('操作',category(a.action));
 if(x.operation==='ledger.change'){
  for(const [k,n] of [['income_yen','収入'],['expense_yen','支出']]){const old=yen(before[k]),next=yen(after[k]);if(old&&next&&old!==next)push(n,old+' → '+next);else if(next)push(n,next);}
 }
 if(['payment','category','adjustment','expense','cash.save'].includes(x.operation)){
  if(typeof a.completed==='boolean')push('集金',a.completed?'完了':'未完了');
  push('区分',category(a.category));if(x.operation==='adjustment')push('補正額',yen(a.adjustment));if(x.operation==='expense')push('支出額',yen(a.expense));if(x.operation==='cash.save')push('現金合計',yen(a.actual));
 }
 // Only business names from explicit relational columns, never audit secrets or arbitrary notes.
 const d=date(x.practice_date)||date(a.auditDate)||date(after.ledger_date)||date(before.ledger_date);if(d)push('開催日・日付',d.replaceAll('-','/'));
 push('会場',text(x.place));push('対象',text(x.target_name));if(x.operation==='ledger.change')push('費目',text(after.item)||text(before.item)||text(x.ledger_label));
 return {at:time(x.timestamp_raw),label,details};
}
export async function readAuditHistory({db,verifiedLineSubject:sub,body:b,developerEnabled,now=new Date()}={}){
 if(!developerEnabled)fail('forbidden');
 if(!b||Object.keys(b).length!==4||!idOk(b.memberId)||!['30','all'].includes(b.period)||!['all','attendance','visitor','finance','schedule','match','member','developer'].includes(b.group)||!(b.before===null||Number.isSafeInteger(b.before)&&b.before>0))fail('invalid_input');
 const groups={attendance:['attendance.submit','participant.change'],visitor:['visitor.request','visitor.decide','visitor.modify'],finance:['payment','category','adjustment','expense','cash.save','ledger.change','receipt.claim','receipt.attach','receipt.trash.claim','receipt.trash.done'],schedule:['schedule.add','schedule.edit','schedule.confirm','schedule.delete','schedule.auto'],match:['match.change','match.share.issue','match.share.revoke'],member:['member.apply','member.manage.manual_register','member.manage.decide','member.manage.edit','member.manage.role','member.manage.withdraw','notification.setting'],developer:['developer.enroll','developer.self_role','developer.pin_change']};
 const ops=groups[b.group]||[],cutoff=b.period==='30'?new Date(now.getTime()-30*86400000).toISOString():'';
 const rows=await read(db,sub,q(db,"SELECT o.rowid AS cursor,o.operation,o.timestamp_raw,o.result_json,p.practice_date,p.place,COALESCE(v.name,t.display_name,att.display_name) AS target_name,l.label AS ledger_label FROM operation_audit o LEFT JOIN practices p ON p.practice_id=json_extract(o.result_json,'$.response.practiceId') OR (o.operation LIKE 'schedule.%' AND p.practice_id=o.target_id) LEFT JOIN visitor_requests v ON o.operation LIKE 'visitor.%' AND v.request_id=o.target_id LEFT JOIN members t ON t.member_id=json_extract(o.result_json,'$.response.participantId') OR (o.operation LIKE 'member.manage.%' AND t.member_id=o.target_id) LEFT JOIN attendances att ON att.practice_id=json_extract(o.result_json,'$.response.practiceId') AND att.participant_id=json_extract(o.result_json,'$.response.participantId') LEFT JOIN ledger_rows l ON o.operation='ledger.change' AND l.row_id=o.target_id WHERE o.actor_member_id=? AND EXISTS(SELECT 1 FROM (" +memberSource(db)+") u WHERE u.member_id=o.actor_member_id) AND o.timestamp_raw>=? AND (? IS NULL OR o.rowid<?)"+(ops.length?" AND o.operation IN ("+ops.map(()=>'?').join(',')+")":"")+" ORDER BY o.rowid DESC LIMIT 51",b.memberId,cutoff,b.before,b.before,...ops));
 const page=rows.slice(0,50);if(page.some(x=>!Number.isSafeInteger(x.cursor)||!time(x.timestamp_raw)))fail('unavailable');
 return {ok:true,data:{entries:page.map(describe),next:rows.length>50?page.at(-1).cursor:null}};
}
