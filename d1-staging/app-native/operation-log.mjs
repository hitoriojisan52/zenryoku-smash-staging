/** Read-only developer operation history. BFF supplies the live developer
 * session fence. Never expose raw receipts, credentials, identifiers or tokens. */
import {ScheduleWriteError} from './schedule-add.mjs';
import {effectiveDutySql} from './effective-role.mjs';
const deny=code=>{throw new ScheduleWriteError(code);};
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))deny('invalid_input');};
const userSql="SELECT m.member_id,m.display_name,m.active,CASE WHEN m.is_admin=1 AND EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id AND d.elevated=1) THEN 'developer' WHEN m.is_admin=1 THEN 'admin' WHEN ";
const userRows=db=>userSql+effectiveDutySql(db.pinAuthorityEnabled===true)+" THEN 'duty' ELSE 'member' END AS role FROM members m UNION ALL SELECT h.member_id,h.display_name,0,'withdrawn' FROM withdrawal_history h WHERE h.state='completed' AND NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=h.member_id)";
async function snapshot(db,stmts){let b;try{b=await db.batch(stmts);}catch{deny('unavailable');}if(!Array.isArray(b)||b.length!==stmts.length||b.some(v=>v?.success!==true||!Array.isArray(v.results)))deny('unavailable');return b.map(v=>v.results);}
const title=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,100):'';
const role={developer:'開発者',admin:'管理者',duty:'当番担当',member:'メンバー',withdrawn:'退会済み'};
const statuses={attend:'参加',undecided:'未定',absent:'欠席',pending:'承認待ち',approved:'承認済み',rejected:'却下済み',withdrawn:'取消'};
export async function readOperationUsers({db,body}={}){
 exact(body,[]);
 const [r]=await snapshot(db,[q(db,"SELECT u.*, (SELECT MAX(timestamp_raw) FROM operation_audit a WHERE a.actor_member_id=u.member_id) AS latest FROM ("+userRows(db)+") u ORDER BY u.active DESC,u.display_name,u.member_id LIMIT 1001")]);
 if(r.length>1000||r.some(u=>!idOk(u.member_id)||!Object.hasOwn(role,u.role)))deny('unavailable');
 return {ok:true,data:{users:r.map(u=>({memberId:u.member_id,name:title(u.display_name),role:role[u.role],lastAt:u.latest||null}))}};
}
const labels={'setup.admin':'初期管理者登録','setup.opening':'初期残高登録','schedule.add':'練習日程登録','schedule.confirm':'練習日程確定','schedule.edit':'練習日程修正','schedule.delete':'練習日程削除','schedule.auto':'練習日程自動公開','member.apply':'利用申請','member.manage.decide':'利用申請審査','member.manage.edit':'利用者情報修正','member.manage.role':'利用者権限変更','member.manage.withdraw':'退会','attendance.submit':'参加連絡','attendance.auto_absent':'未定から欠席へ自動変更','participant.change':'参加者情報変更','visitor.request':'ビジター申請','visitor.decide':'ビジター審査','visitor.modify':'ビジター申請修正','payment':'集金チェック','category':'参加区分変更','adjustment':'当日補正','expense':'当日支出','cash.save':'現金確認','ledger.change':'収支変更','match.change':'対戦表操作','match.share.issue':'対戦表閲覧QR発行','match.share.revoke':'対戦表閲覧QR無効化','receipt.claim':'領収書保存処理','receipt.attach':'領収書登録','developer.enroll':'開発者初回登録','developer.self_role':'権限切替','developer.pin_change':'パスフレーズ変更','stage.fixture.match.v1':'検証用対戦表準備'};
const actions={add:'追加',edit:'修正',delete:'削除',confirm:'確定',unlock:'確定解除',create:'登録',approve:'承認',reject:'却下',restore:'復旧',adminEdit:'修正',next:'次の試合へ',start:'開始',undo:'取り消し'};
function describe(a){
 let v={};try{v=JSON.parse(a.result_json)||{};}catch{}const s=v.response||{},before=v.before||{},after=v.after||{};
 let label=labels[a.operation]||'その他の業務操作',detail=[];
 if(a.operation==='developer.pin_change'||a.operation==='developer.enroll')return {label,detail:[]};
 if(a.operation==='developer.self_role'){if(role[s.from]&&role[s.to])detail.push(role[s.from]+' → '+role[s.to]);return {label,detail};}
 if(a.operation==='attendance.submit'||a.operation==='participant.change'){
  if(a.operation==='participant.change')label='参加者'+(actions[s.action]||'変更');
  if(statuses[s.attendanceStatus])detail.push(statuses[s.attendanceStatus]);else if(typeof s.attending==='boolean'&&s.action!=='delete')detail.push(s.attending?'参加':'欠席');
 }else if(a.operation==='visitor.decide'){label='ビジター'+(s.status==='approved'?'承認':s.status==='rejected'?'却下':'審査');}
 else if(a.operation==='visitor.modify'&&s.status==='withdrawn')label='ビジター申請取消';
 else if(a.operation==='ledger.change'){label='収支'+(actions[s.action]||'変更');for(const [k,n] of [['income_yen','集金額'],['expense_yen','支出額']])if(Number.isSafeInteger(before[k])&&Number.isSafeInteger(after[k])&&before[k]!==after[k])detail.push(n+'：'+before[k].toLocaleString('ja-JP')+'円 → '+after[k].toLocaleString('ja-JP')+'円');}
 else if(a.operation==='payment'&&typeof s.completed==='boolean')detail.push(s.completed?'集金完了':'集金チェック解除');
 if(a.practice_date&&a.place)detail.unshift(title(a.practice_date).replaceAll('-','/')+' '+title(a.place));
 const name=title(a.visitor_name||a.participant_name||a.target_member_name);
 if(name)detail.unshift(name);
 if(a.operation==='ledger.change'){const item=title(after.label||before.label||a.ledger_label);if(item)detail.unshift(item);}
 return {label,detail:detail.slice(0,5)};
}
export async function readOperationHistory({db,body}={}){
 exact(body,['memberId','before']);if(!idOk(body.memberId)||body.before!==null&&(!body.before||Object.keys(body.before).length!==2||typeof body.before.at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(body.before.at)||!Number.isSafeInteger(body.before.row)||body.before.row<1))deny('invalid_input');
 const c=body.before;
 const base="SELECT a.rowid AS seq,a.operation,a.timestamp_raw,a.result_json,p.practice_date,p.place,v.name AS visitor_name,pm.display_name AS participant_name,tm.display_name AS target_member_name,l.label AS ledger_label FROM operation_audit a LEFT JOIN practices p ON p.practice_id=CASE WHEN json_valid(a.result_json) THEN COALESCE(json_extract(a.result_json,'$.response.practiceId'),CASE WHEN a.operation LIKE 'schedule.%' THEN a.target_id END) END LEFT JOIN visitor_requests v ON a.operation LIKE 'visitor.%' AND v.request_id=a.target_id LEFT JOIN members pm ON a.operation IN ('participant.change','payment','category') AND pm.member_id=CASE WHEN json_valid(a.result_json) THEN json_extract(a.result_json,'$.response.participantId') END LEFT JOIN members tm ON a.operation LIKE 'member.manage.%' AND tm.member_id=a.target_id LEFT JOIN ledger_rows l ON a.operation='ledger.change' AND l.row_id=a.target_id WHERE a.actor_member_id=?";
 const [u,rows]=await snapshot(db,[q(db,'SELECT * FROM ('+userRows(db)+') WHERE member_id=?',body.memberId),q(db,base+(c?' AND (a.timestamp_raw<? OR (a.timestamp_raw=? AND a.rowid<?))':'')+' ORDER BY a.timestamp_raw DESC,a.rowid DESC LIMIT 51',body.memberId,...(c?[c.at,c.at,c.row]:[]))]);
 if(u.length!==1)deny('not_found');
 const shown=rows.slice(0,50),last=shown.at(-1);
 return {ok:true,data:{name:title(u[0].display_name),role:role[u[0].role]||'',records:shown.map(a=>({at:a.timestamp_raw,...describe(a)})),next:rows.length>50&&last?{at:last.timestamp_raw,row:last.seq}:null}};
}
