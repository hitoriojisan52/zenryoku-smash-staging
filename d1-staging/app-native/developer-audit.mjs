/* Developer-only business audit projection. Never return raw audit JSON,
 * HMACs, LINE identities, secret inputs, contact notes or authentication data. */
import {developerAuthorized,developerFence} from './developer-authority.mjs';
import {effectiveDutySql} from './effective-role.mjs';
import {ScheduleWriteError} from './schedule-add.mjs';
import {combineLastAccess} from './member-last-access.mjs';
import {independentAuditCardNameSql,currentAuditCardNameSql} from './my-smash-store.mjs';
const fail=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const labels=Object.freeze({
 'setup.admin':'初期管理者登録','setup.opening':'初期残高登録','schedule.add':'練習日程追加','schedule.edit':'練習日程修正','schedule.participation-lock':'参加者ロック変更','schedule.confirm':'練習日程確定','schedule.delete':'練習日程削除','schedule.auto':'日程自動確定','parking.configure':'駐車場利用設定','parking.set-open':'駐車場希望受付の変更','parking.confirm':'駐車場利用者確定',
 'attendance.submit':'参加連絡','attendance.proxy':'参加者追加（代理回答）','participant.change':'参加者管理','visitor.request':'ビジター申請','visitor.admin-add':'管理者ビジター追加','visitor.decide':'ビジター審査','visitor.modify':'ビジター申請変更',
 'payment':'集金チェック変更','category':'集金区分変更','adjustment':'当日補正','expense':'当日支出','cash.save':'現金確認保存','ledger.change':'全体収支管理','finance.close':'会計操作の復旧終了','receipt.optional.stage':'任意領収書の保存準備','receipt.optional.ready':'任意領収書の保存準備完了（未添付）','receipt.claim':'領収書登録準備','receipt.attach':'領収書添付','receipt.abort':'領収書未保存確定','receipt.close':'領収書復旧処理終了','receipt.trash.claim':'旧領収書の削除準備','receipt.trash.done':'旧領収書の削除確認','match.change':'対戦表操作','match.share.issue':'閲覧リンク発行','match.share.revoke':'閲覧リンク解除',
 'member.apply':'利用申請','member.manage.decide':'利用申請審査','member.manage.manual_register':'本番環境移行ツール・利用者登録','member.manage.edit':'利用者修正','member.manage.role':'利用者権限変更','member.manage.withdraw':'退会処理','developer.enroll':'開発者初回登録','developer.self_role':'自身の権限切替','developer.pin_change':'パスフレーズ変更','notification.setting':'LINE通知設定変更'
});
const actionLabels=Object.freeze({add:'追加',create:'作成',edit:'修正',delete:'削除',confirm:'確定',unlock:'確定解除',approve:'承認',reject:'却下',restore:'復旧',start:'試合開始',next:'次の試合',advance:'次の試合',lookahead:'先読み試合数変更',status:'参加者状態変更',singles:'シングルス設定変更',numberDisplay:'項番表示変更',undo:'取り消し',finish:'終了',groups:'固定グループ変更',courts:'コート変更',regenerate:'再作成',pending:'承認待ち',approved:'承認済み',rejected:'却下済み',withdrawn:'申請取消',attend:'参加',undecided:'未定',absent:'欠席',member:'メンバー',student:'学生',visitor:'ビジター',shuttle:'シャトル担当',duty:'当番担当',admin:'管理者',developer:'開発者'});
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
async function read(db,sub,stmt,detail){const id=await authority(db,sub);let b;try{b=await db.batch([developerFence(db,sub,id),stmt]);}catch(e){if(e?.code==='forbidden'||e?.code==='unauthorized')throw e;fail('unavailable',detail);}if(!Array.isArray(b)||b.length!==2||b.some(v=>v?.success!==true)||!Array.isArray(b[1].results))fail('unavailable',detail);return b[1].results;}
export async function readAuditMembers({db,verifiedLineSubject:sub,body,developerEnabled,lastAccessEnabled=false}={}){
 if(!developerEnabled||!body||Object.keys(body).length)fail(developerEnabled?'invalid_input':'forbidden');
 const entryPresent=auditEntrySchemaState(await read(db,sub,q(db,auditEntrySchemaQuery()),'AUDIT_SCHEMA_READ'));
 const sources=buildAuditLastOperationQueries(entryPresent);
 const memberSql="SELECT u.member_id,u.display_name,u.name_kana,u.role,u.active"+(lastAccessEnabled?",a.last_access_at":"")+" FROM ("+memberSource(db)+") u"+(lastAccessEnabled?" LEFT JOIN app_member_last_access a ON a.member_id=u.member_id":"")+" ORDER BY u.active DESC,u.name_kana,u.display_name,u.member_id LIMIT 1001";
 const id=await authority(db,sub);let batch;
 try{batch=await db.batch([developerFence(db,sub,id),q(db,memberSql),...sources.map(s=>q(db,s.sql))]);}catch(e){if(e?.code==='forbidden'||e?.code==='unauthorized')throw e;fail('unavailable','AUDIT_HISTORY_READ');}
 if(!Array.isArray(batch)||batch.length!==sources.length+2||batch.some(x=>x?.success!==true||!Array.isArray(x.results))||batch[0].results[0]?.authorized!==1)fail('unavailable','AUDIT_HISTORY_READ');
 const members=batch[1].results;
 if(members.length>1000||members.some(x=>!idOk(x.member_id)||!text(x.display_name))||new Set(members.map(x=>x.member_id)).size!==members.length)fail('unavailable','AUDIT_ROW_SHAPE');
 const latest=mergeAuditLastOperations(sources,batch.slice(2).map(x=>x.results));
 try{return {ok:true,data:{members:members.map(x=>({memberId:x.member_id,name:x.display_name,nameKana:x.name_kana||'',role:x.role,active:x.active===1,lastAt:latest.get(x.member_id)||null,...(lastAccessEnabled?combineLastAccess(latest.get(x.member_id),x.last_access_at):{})}))}};}catch{fail('unavailable','AUDIT_ROW_SHAPE');}
}
function selfCategoryChange(v){
 const t=v?.attendanceTransition,allowed=['member','student','shuttle','duty'];
 if(t?.categoryChanged!==true)return '';
 if(allowed.includes(t.categoryFrom)&&allowed.includes(t.categoryTo)&&t.categoryFrom!==t.categoryTo&&v?.response?.category===t.categoryTo)return category(t.categoryFrom)+'→'+category(t.categoryTo);
 return '区分';
}
function selfAttendanceChange(v){
 const a=v?.response,t=v?.attendanceTransition,states=['attend','undecided','absent'];
 if(a?.action!=='edit'||!t||!states.includes(a.attendanceStatus))return '';
 if(states.includes(t.from)&&t.from!==a.attendanceStatus)return category(t.from)+'→'+category(a.attendanceStatus);
 const fields=[...(t.memoChanged===true?['備考']:[]),...(t.categoryChanged===true?[selfCategoryChange(v)]:[])];
 return fields.join('・');
}
function describe(x){
 let v;try{v=JSON.parse(x.result_json);}catch{v={};}
 const a=v?.response||{},before=v?.before||{},after=v?.after||{};
 let label=labels[x.operation]||'記録済み業務操作',details=[];
 const push=(k,val)=>{if(val)details.push(k+'：'+val);};
 if(x.operation==='finance.close'){push('状態',v?.status==='closed_unknown'?'保存結果不明のまま終了':'終了記録の照合が必要');push('元の操作',labels[v?.mode]||'会計操作');push('元の操作者','未確認');}
 if(x.operation==='receipt.close')push('状態',v?.protocol===1&&v?.status==='closed_unknown'?'保存結果不明のまま終了':'終了記録の照合が必要');
 if(x.operation==='developer.pin_change'||x.operation==='developer.enroll')return {at:time(x.timestamp_raw),label,details:[]};
 if(x.operation==='notification.setting'){push('通知区分',a.kind==='group'?'グループ':a.kind==='follow'?'個別フォロー':a.kind==='application'?'利用申請':a.kind==='visitor'?'ビジター申請':'');push('設定',typeof a.enabled==='boolean'?(a.enabled?'ON':'OFF'):'');}
 if(x.operation==='developer.self_role'){const from=category(a.from),to=category(a.to);if(from&&to)details.push(from+' → '+to);}
 if(['attendance.submit','attendance.proxy','participant.change'].includes(x.operation)){const status=category(a.attendanceStatus)||(typeof a.attending==='boolean'?(a.attending?'参加':'欠席'):'');if(a.action==='delete')label='参加者回答削除';else {const change=x.operation==='attendance.submit'?selfAttendanceChange(v):'';if(change)push('変更',change);else push('出欠',status);if(x.operation==='attendance.submit'&&a.action==='edit'&&['attend','undecided','absent'].includes(v?.attendanceTransition?.from)&&['attend','undecided','absent'].includes(a.attendanceStatus)&&v.attendanceTransition.from!==a.attendanceStatus){const c=selfCategoryChange(v);if(c&&c!=='区分')push('区分',c);}}}
 if(x.operation==='parking.configure'&&typeof a.enabled==='boolean')push('設定',a.enabled?'ON':'OFF');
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
export async function readAuditHistory({db,verifiedLineSubject:sub,body:b,developerEnabled,mySmashStoreEnabled=false,mySmashManagedEnabled=false,now=new Date()}={}){
 if(!developerEnabled)fail('forbidden');
 if(b?.version===2)return readAuditHistoryV2({db,sub,b,now,cardNames:{store:mySmashStoreEnabled===true,managed:mySmashManagedEnabled===true}});
 if(!b||Object.keys(b).length!==4||!idOk(b.memberId)||!['30','all'].includes(b.period)||!['all','attendance','visitor','finance','schedule','match','member','developer'].includes(b.group)||!(b.before===null||Number.isSafeInteger(b.before)&&b.before>0))fail('invalid_input');
 const groups={attendance:['attendance.submit','attendance.proxy','participant.change'],visitor:['visitor.request','visitor.admin-add','visitor.decide','visitor.modify'],finance:['payment','category','adjustment','expense','cash.save','ledger.change','finance.close','receipt.optional.stage','receipt.optional.ready','receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done'],schedule:['schedule.add','schedule.edit','schedule.participation-lock','schedule.confirm','schedule.delete','schedule.auto','parking.configure','parking.set-open','parking.confirm'],match:['match.change','match.share.issue','match.share.revoke'],member:['member.apply','member.manage.manual_register','member.manage.decide','member.manage.edit','member.manage.role','member.manage.withdraw','notification.setting'],developer:['developer.enroll','developer.self_role','developer.pin_change']};
 const ops=groups[b.group]||[],cutoff=b.period==='30'?new Date(now.getTime()-30*86400000).toISOString():'';
 const rows=await read(db,sub,q(db,"SELECT o.rowid AS cursor,o.operation,o.timestamp_raw,o.result_json,p.practice_date,p.place,COALESCE(v.name,t.display_name,att.display_name) AS target_name,l.label AS ledger_label FROM operation_audit o LEFT JOIN practices p ON p.practice_id=json_extract(o.result_json,'$.response.practiceId') OR (o.operation LIKE 'schedule.%' AND p.practice_id=o.target_id) LEFT JOIN visitor_requests v ON o.operation LIKE 'visitor.%' AND v.request_id=o.target_id LEFT JOIN members t ON t.member_id=json_extract(o.result_json,'$.response.participantId') OR (o.operation LIKE 'member.manage.%' AND t.member_id=o.target_id) LEFT JOIN attendances att ON att.practice_id=json_extract(o.result_json,'$.response.practiceId') AND att.participant_id=json_extract(o.result_json,'$.response.participantId') LEFT JOIN ledger_rows l ON o.operation='ledger.change' AND l.row_id=o.target_id WHERE o.actor_member_id=? AND EXISTS(SELECT 1 FROM (" +memberSource(db)+") u WHERE u.member_id=o.actor_member_id) AND o.timestamp_raw>=? AND (? IS NULL OR o.rowid<?)"+(ops.length?" AND o.operation IN ("+ops.map(()=>'?').join(',')+")":"")+" ORDER BY o.rowid DESC LIMIT 51",b.memberId,cutoff,b.before,b.before,...ops));
 const page=rows.slice(0,50);if(page.some(x=>!Number.isSafeInteger(x.cursor)||!time(x.timestamp_raw)))fail('unavailable');
 return {ok:true,data:{entries:page.map(describe),next:rows.length>50?page.at(-1).cursor:null}};
}


/* AUDIT-UNIFIED-20261203 #834: v2 read-only candidate. Each source has a
 * stable namespace/cursor, and a narrow display projection. No new writes.
 * v1 remains available for an already-open old Pages client. */
const coreGroupsV2=Object.freeze({
 attendance:['attendance.submit','attendance.proxy','participant.change','attendance.auto_absent'],
 visitor:['visitor.request','visitor.admin-add','visitor.decide','visitor.modify'],
 finance:['payment','category','adjustment','expense','cash.save','ledger.change','finance.close','receipt.optional.stage','receipt.optional.ready','receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done','setup.opening'],
 schedule:['schedule.add','schedule.edit','schedule.participation-lock','schedule.confirm','schedule.delete','schedule.auto','parking.configure','parking.set-open','parking.confirm'],
 match:['match.change','match.share.issue','match.share.revoke','match.restore'],
 member:['member.apply','member.manage.manual_register','member.manage.decide','member.manage.edit','member.manage.role','member.manage.withdraw','setup.admin'],
 developer:['developer.enroll','developer.self_role','developer.pin_change'],
 notification:['notification.setting','notification.business.claim','notification.business.result']
});
const extraLabelsV2=Object.freeze({
 'attendance.auto_absent':'自動欠席処理','match.restore':'対戦表復旧',
 'notification.business.claim':'通知送信準備','notification.business.result':'通知送信結果'
});
const statusV2=Object.freeze({accepted:'LINE API受付済み',failed:'失敗',unknown:'結果不明',processing:'処理中・結果未確認',queued:'送信待ち',skipped:'対象外・未送信',running:'処理中',done:'処理完了'});
const smashAdminLabelsV2=Object.freeze({grant:'チケット手動付与',grantAll:'チケット全員一括付与',practiceBonusV3Member:'練習参加ボーナス移行',practiceBonusV3:'練習参加3回ボーナス切替',publication:'公開範囲設定',initializeMembers:'カード初期化',start:'チケット運用開始',retire:'チケット運用廃止',pause:'ガチャ停止',resume:'ガチャ再開',formal:'開発者管理設定',stop:'利用停止設定',urEnabled:'UR排出設定',editProfile:'マイカード管理',editCard:'カード編集',lrConfigure:'LR排出設定',lr:'LR追加',sampleManage:'サンプル管理',managedSr:'SRカード設定',managedUr:'URカード設定',managedUrAll:'URカード一括設定',managedFixed:'固定カード編集',managedUrAuto:'URカード自動作成',nrCatalogRefresh:'N/Rカタログ更新'});
const ticketLabelsV2=Object.freeze({first_card:'初回チケット付与',practice:'練習参加チケット',duty:'当番チケット',shuttle:'シャトル担当チケット',practice_bonus:'参加ボーナス',visitor:'ビジター紹介チケット',tournament:'大会当番チケット',tournament_entry:'大会参加チケット',practice_adjust:'練習実績訂正',duty_adjust:'当番実績訂正',shuttle_adjust:'シャトル実績訂正',visitor_adjust:'ビジター実績訂正',practice_bonus_adjust:'参加ボーナス訂正'});
const fromResponseV2=(...keys)=>"json_object("+keys.flatMap(k=>["'"+k+"'","json_extract(o.response_json,'$."+k+"')"]).join(',')+")";
const sourceV2=(id,table,group,actor,at,operation,target,json,extra='1')=>({id,table,group,actor,at,operation,target,json,extra});
const sourcesV2=Object.freeze([
 sourceV2('core','operation_audit',null,'o.actor_member_id','o.timestamp_raw','o.operation','o.target_id','o.result_json'),
 sourceV2('smash','app_smash_operations','smash','o.member_id','o.at_raw','o.kind','NULL',fromResponseV2('rarity','stopped','cancelled','exchanged','awarded','reason'),"COALESCE(json_extract(o.response_json,'$.automaticFirstCard'),0)=0 AND COALESCE(json_extract(o.response_json,'$.autoInitialized'),0)=0"),
 sourceV2('smashInit','app_smash_operations','smash','NULL','o.at_raw',"'profile.init'",'o.member_id',"'{}'","json_extract(o.response_json,'$.autoInitialized')=1"),
 sourceV2('smashAdmin','app_smash_admin_operations','smash','o.actor_member_id','o.at_raw','o.kind',"COALESCE(json_extract(o.after_json,'$.detail.memberId'),json_extract(o.after_json,'$.detail.ownerMemberId'))","json_object('cancelled',json_extract(o.response_json,'$.cancelled'),'amount',json_extract(o.after_json,'$.detail.amount'),'count',json_extract(o.after_json,'$.detail.count'),'total',json_extract(o.after_json,'$.detail.total'),'cancelKind',json_extract(o.response_json,'$.cancelKind'))"),
 sourceV2('tournament','app_tournament_operations','tournament','o.actor_member_id','o.at_raw',"'tournament'",'NULL',fromResponseV2('deleted','cancelled','version')),
 sourceV2('entryApplication','app_entry_operations','tournament','o.actor_member_id','o.at_raw',"'entry.application'",'NULL',"json_object('status',json_extract(o.response_json,'$.status'),'action',json_extract(o.after_json,'$.action'))"),
 sourceV2('entryProfile','app_entry_profile_operations','tournament','o.actor_member_id','o.at_raw',"'entry.profile'",'o.member_id',"'{}'"),
 sourceV2('entryTournament','app_entry_tournament_operations','tournament','o.actor_member_id','o.at_raw',"CASE WHEN json_extract(o.response_json,'$.kind')='duty' THEN 'entry.duty.plan' ELSE 'entry.tournament' END",'NULL',fromResponseV2('deleted','version','kind','phase','dutyRevision'),"COALESCE(json_extract(o.response_json,'$.kind'),'')<>'duty' OR json_extract(o.response_json,'$.phase')='planned'"),
 sourceV2('entryRank','app_entry_rank_operations','tournament','o.actor_member_id','o.at_raw',"'entry.rank'",'o.member_id',"'{}'"),
 sourceV2('entryNotice','app_entry_notice_operations','notification','o.actor_member_id','o.at_raw',"'entry.notice'",'NULL',fromResponseV2('enabled')),
 sourceV2('entryDocument','app_entry_document_operations','tournament','o.actor_member_id','o.at_raw',"'entry.document'",'NULL',fromResponseV2('mode')),
 sourceV2('ticket','app_smash_ticket_journal','smash','NULL','o.at_raw','o.kind','o.member_id',"json_object('delta',o.delta,'source',CASE WHEN o.kind IN ('visitor','visitor_adjust') THEN CASE WHEN json_valid(o.source_id) THEN json_extract(o.source_id,'$[0]') ELSE NULL END ELSE o.source_id END)","o.kind NOT IN ('draw','exchange','manual')"),
 sourceV2('noticeRun','app_notification_runs','notification','NULL','o.started_at',"'notification.run'",'NULL',"json_object('state',o.state,'entries',json(o.entries_json))"),
 sourceV2('entryDelivery','app_entry_notice_delivery','notification','NULL','o.at_raw',"'entry.delivery'",'NULL',"json_object('status',o.status,'count',o.recipient_count)"),
 sourceV2('entryScheduleDelivery','app_entry_schedule_notice_delivery','notification','NULL','o.at_raw',"'entry.schedule.delivery'",'NULL',"json_object('status',o.status,'count',o.recipient_count)")
]);
const v2Groups=['all',...Object.keys(coreGroupsV2),'smash','tournament','other'];
function validV2(b){
 return b&&Object.keys(b).length===6&&b.version===2&&['member','all','system'].includes(b.scope)&&
 (b.scope==='member'?idOk(b.memberId):b.memberId===null)&&['1','7','30','all'].includes(b.period)&&v2Groups.includes(b.group)&&
 (b.before===null||b.before&&Object.keys(b.before).length===3&&time(b.before.at)===b.before.at&&b.before.at!==''&&sourcesV2.some(s=>s.id===b.before.source)&&Number.isSafeInteger(b.before.cursor)&&b.before.cursor>0);
}
const optionalEntrySourcesV2=sourcesV2.filter(s=>s.table.startsWith('app_entry_'));
const entryTableNamesV2=[...new Set(optionalEntrySourcesV2.map(s=>s.table))];
// Single catalog read, not virtual PRAGMA table functions in a prepared batch.
export function auditEntrySchemaQuery(){return "SELECT name FROM sqlite_master WHERE type='table' AND name COLLATE BINARY IN ("+entryTableNamesV2.map(name=>"'"+name+"'").join(',')+") ORDER BY name";}
export function auditEntrySchemaState(rows){const names=new Set(rows.map(r=>r.name));if(rows.length!==names.size||[...names].some(n=>!entryTableNamesV2.includes(n)))fail('unavailable','AUDIT_SCHEMA_STATE');if(names.size===0)return false;if(names.size===entryTableNamesV2.length)return true;
 if(names.size===entryTableNamesV2.length-1&&!names.has('app_entry_schedule_notice_delivery')&&entryTableNamesV2.filter(n=>n!=='app_entry_schedule_notice_delivery').every(n=>names.has(n)))return 'legacy';
 fail('unavailable','AUDIT_SCHEMA_STATE');}
// Use the same actor sources and automatic/duplicate exclusions as personal
// history. No per-member queries, UNION, writes or additional DB structures.
export function buildAuditLastOperationQueries(entryPresent){
 return sourcesV2.filter(s=>s.actor!=='NULL'&&(entryPresent||!s.table.startsWith('app_entry_'))).map(s=>({
  source:s.id,sql:"SELECT "+s.actor+" AS member_id,MAX("+s.at+") AS last_at FROM "+s.table+" o WHERE "+s.actor+" IS NOT NULL AND ("+s.extra+") GROUP BY "+s.actor+" LIMIT 1001"
 }));
}
export function mergeAuditLastOperations(queries,parts){
 if(!Array.isArray(parts)||parts.length!==queries.length)fail('unavailable','AUDIT_ROW_SHAPE');
 const latest=new Map();
 for(const part of parts){
  if(!Array.isArray(part)||part.length>1000||part.some(x=>!idOk(x.member_id)||!time(x.last_at))||new Set(part.map(x=>x.member_id)).size!==part.length)fail('unavailable','AUDIT_ROW_SHAPE');
  for(const x of part){const prev=latest.get(x.member_id);if(!prev||Date.parse(x.last_at)>Date.parse(prev))latest.set(x.member_id,x.last_at);}
 }
 return latest;
}
export function auditLastOperationWitnessSql(entryPresent){
 return buildAuditLastOperationQueries(entryPresent).map(q=>({source:q.source,sql:"SELECT COUNT(*) AS n,COUNT(DISTINCT member_id) AS unique_n,COALESCE(SUM(CASE WHEN member_id IS NULL OR last_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%S',last_at) IS NULL THEN 1 ELSE 0 END),0) AS invalid_n FROM ("+q.sql+")"}));
}
export function buildAuditV2Query(db,b,now=new Date(),entryPresent=true,cardNames={}){
 if(!validV2(b))fail('invalid_input');
 const cutoff=b.period==='all'?'':new Date(now.getTime()-Number(b.period)*86400000).toISOString();
 const before=b.before||{at:null,source:null,cursor:null};
 const ops=coreGroupsV2[b.group]||[],allCore=Object.values(coreGroupsV2).flat();
 const chosen=sourcesV2.filter(s=>(entryPresent||!s.table.startsWith('app_entry_'))&&(entryPresent!=='legacy'||s.id!=='entryScheduleDelivery')&&(s.id==='core'?(b.group==='all'||b.group==='other'||ops.length>0):(b.group==='all'||s.group===b.group))&&
 (s.actor!=='NULL'||b.scope==='system')&&(s.actor==='NULL'||s.id==='core'||b.scope!=='system'));
 // A legitimate empty scope (e.g. system+tournament with no auto writer) is not a SQL error.
 if(!chosen.length)return {queries:[],tables:[]};
 const quoted=a=>a.map(x=>"'"+x+"'").join(',');
 // D1 applies expression/parser limits per statement. Do not reintroduce
 // a multi-source UNION just because unrestricted SQLite accepts it.
 const queries=chosen.map(s=>{
  const actorCondition=s.id==='core'?(b.scope==='system'?"o.actor_member_id IS NULL AND o.operation<>'member.apply'":b.scope==='all'?"(o.actor_member_id IS NOT NULL OR o.operation='member.apply')":"o.actor_member_id=a.member_id"):(b.scope==='system'?s.actor+' IS NULL':b.scope==='member'?s.actor+'=a.member_id':s.actor+' IS NOT NULL');
  const groupCondition=s.id!=='core'||b.group==='all'?'1':b.group==='other'?'o.operation NOT IN ('+quoted(allCore)+')':ops.length?'o.operation IN ('+quoted(ops)+')':'0';
  const cursorCondition=!b.before?'1':s.id===before.source?"("+s.at+",o.rowid)<(a.before_at,a.before_cursor)":s.id<before.source?s.at+"<=a.before_at":s.at+"<a.before_at";
  const names=s.id==='smash'&&cardNames.store===true,managed=names&&cardNames.managed===true;
  const core=s.id==='core',target=['ticket','smashInit','smashAdmin','entryProfile','entryRank'].includes(s.id);
  const select="SELECT '"+s.id+"' AS source,o.rowid AS cursor,"+s.at+" AS timestamp_raw,"+s.actor+" AS actor_member_id,"+s.operation+" AS operation,"+s.target+" AS target_id,"+(names?fromResponseV2('rarity','stopped','cancelled','exchanged','awarded','reason','cardId','auditCardName','auditProfileCurrent'):s.json)+" AS result_json FROM args a CROSS JOIN "+s.table+" o WHERE "+actorCondition+" AND "+s.at+">=a.cutoff AND "+cursorCondition+" AND ("+s.extra+") AND ("+groupCondition+") ORDER BY "+s.at+" DESC,o.rowid DESC LIMIT 51";
  const actorName="COALESCE((SELECT m.display_name FROM members m WHERE m.member_id=o.actor_member_id),(SELECT h.display_name FROM withdrawal_history h WHERE h.member_id=o.actor_member_id AND h.state='completed' ORDER BY h.rowid DESC LIMIT 1))";
  const targetName="COALESCE((SELECT m.display_name FROM members m WHERE m.member_id=o.target_id),(SELECT h.display_name FROM withdrawal_history h WHERE h.member_id=o.target_id AND h.state='completed' ORDER BY h.rowid DESC LIMIT 1))";
  const projection=core?"p.practice_date,p.place,COALESCE(v.name,t.display_name,att.display_name) AS target_name,l.label AS ledger_label,"+
  "receipt_start.operation_id AS receipt_start_id,receipt_end.operation_id AS receipt_end_id,receipt_end.operation AS receipt_end_operation,receipt_end.target_id AS receipt_end_target,receipt_end.actor_member_id AS receipt_end_actor,receipt_end.timestamp_raw AS receipt_end_at,receipt_end.result_json AS receipt_end_json":"NULL AS practice_date,NULL AS place,"+(target?targetName:"NULL")+" AS target_name,NULL AS ledger_label,NULL AS receipt_start_id,NULL AS receipt_end_id,NULL AS receipt_end_operation,NULL AS receipt_end_target,NULL AS receipt_end_actor,NULL AS receipt_end_at,NULL AS receipt_end_json";
  const joins=core?(
  "LEFT JOIN operation_audit receipt_start ON o.source='core' AND o.operation IN ('receipt.claim','receipt.trash.claim') AND receipt_start.rowid=o.cursor "+
  "LEFT JOIN operation_audit receipt_end ON receipt_end.operation_id=json_extract(receipt_start.result_json,'$.terminalId') "+
  "LEFT JOIN practices p ON o.source='core' AND p.practice_id=COALESCE(json_extract(o.result_json,'$.response.practiceId'),CASE WHEN o.operation LIKE 'schedule.%' THEN o.target_id END) "+
  "LEFT JOIN visitor_requests v ON o.source='core' AND o.operation LIKE 'visitor.%' AND v.request_id=o.target_id "+
  "LEFT JOIN members t ON o.source='core' AND t.member_id=COALESCE(CASE WHEN o.operation LIKE 'member.manage.%' THEN o.target_id END,json_extract(o.result_json,'$.response.participantId')) "+
  "LEFT JOIN attendances att ON o.source='core' AND att.practice_id=json_extract(o.result_json,'$.response.practiceId') AND att.participant_id=json_extract(o.result_json,'$.response.participantId') "+
  "LEFT JOIN ledger_rows l ON o.source='core' AND o.operation='ledger.change' AND l.row_id=o.target_id ") : "";
  // Only the bounded page is joined to card data. For personal cards the
  // current owner must be active and consent accepted in this same fenced DB
  // read. Old logs are not rewritten; current names are explicitly labeled.
  const successful="COALESCE(json_extract(o.result_json,'$.cancelled'),0)=0 AND COALESCE(json_extract(o.result_json,'$.stopped'),0)=0";
  const currentProfile="o.operation='profile' AND "+successful+" AND json_extract(o.result_json,'$.auditProfileCurrent')=1";
  const cardJoins=names?" LEFT JOIN app_smash_cards c ON o.operation='draw' AND "+successful+" AND c.card_id=json_extract(o.result_json,'$.cardId') AND c.rarity=json_extract(o.result_json,'$.rarity')"+
   " LEFT JOIN app_smash_card_content f ON f.card_id=c.card_id"+(managed?" LEFT JOIN app_smash_managed_card_content a ON a.card_id=c.card_id":"")+
   " LEFT JOIN app_smash_profiles p ON p.member_id=CASE WHEN "+currentProfile+" THEN o.actor_member_id ELSE c.owner_member_id END"+
   " LEFT JOIN members m ON m.member_id=p.member_id":"";
  const snap="json_extract(o.result_json,'$.auditCardName')";
  const cardProjection=names?",CASE WHEN c.card_id IS NOT NULL AND ("+independentAuditCardNameSql(managed)+") IS NOT NULL THEN "+snap+" ELSE NULL END AS audit_card_name,"+
   "CASE WHEN c.card_id IS NOT NULL AND "+snap+" IS NULL THEN "+currentAuditCardNameSql(managed)+" WHEN "+currentProfile+" AND m.active=1 AND p.consent='accepted' THEN p.display_name ELSE NULL END AS audit_card_name_current":"";
  const sql="WITH args AS (SELECT ? AS member_id,? AS cutoff,? AS before_at,? AS before_source,? AS before_cursor), page AS ("+select+") SELECT o.*,"+actorName+" AS actor_name,"+projection+cardProjection+" FROM page o "+joins+cardJoins+" ORDER BY o.timestamp_raw DESC,o.cursor DESC LIMIT 51";
  return {source:s.id,sql,args:[b.memberId,cutoff,before.at,before.source,before.cursor]};
 });
 return {queries,tables:[...new Set(chosen.map(s=>s.table))]};
}
// Source-local top 51 suffices for exact global top 51. Match SQLite BINARY
// order, not localeCompare or Date.parse (fractional timestamps).
export function mergeAuditV2Rows(queries,parts){
 if(!Array.isArray(parts)||parts.length!==queries.length)fail('unavailable','AUDIT_ROW_SHAPE');
 const rows=[];
 for(let i=0;i<queries.length;i++){
  const part=parts[i];if(!Array.isArray(part)||part.length>51||part.some(x=>x.source!==queries[i].source||!Number.isSafeInteger(x.cursor)||x.cursor<=0||!time(x.timestamp_raw)))fail('unavailable','AUDIT_ROW_SHAPE');
  if(new Set(part.map(x=>x.cursor)).size!==part.length)fail('unavailable','AUDIT_ROW_SHAPE');
  rows.push(...part);
 }
 const desc=(x,y)=>x===y?0:x>y?-1:1;
 return rows.sort((x,y)=>desc(x.timestamp_raw,y.timestamp_raw)||desc(x.source,y.source)||desc(x.cursor,y.cursor)).slice(0,51);
}
// Display-only matching of immutable history; never authorizes a recovery.
function receiptAuditState(x,c){
 if(!x.receipt_start_id)return null;
 if(!x.receipt_end_id)return 'unknown';
 let t;try{t=JSON.parse(x.receipt_end_json);}catch{return 'inconsistent';}
 if(!t||typeof t!=='object'||Array.isArray(t)||x.receipt_end_target!==x.target_id||t.claimId!==x.receipt_start_id)return 'inconsistent';
 const sameActor=x.actor_member_id!==null&&x.receipt_end_actor===x.actor_member_id;
 if(x.operation==='receipt.trash.claim')return x.receipt_end_operation==='receipt.trash.done'&&t.status==='trashed'?'recorded':'inconsistent';
 if(x.receipt_end_operation==='receipt.attach'&&sameActor&&(t.response?.receiptAttached===true||t.response?.receiptAttached===1))return 'recorded';
 const sameRequest=c.requestHash!=null&&c.marker!=null&&t.requestHash===c.requestHash&&t.marker===c.marker;
 if(x.receipt_end_operation==='receipt.abort'&&sameActor&&c.protocol===2&&t.protocol===2&&t.status==='not_saved'&&sameRequest)return 'not_saved';
 const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 if(x.receipt_end_operation==='receipt.close'&&c.protocol===undefined&&t.protocol===1&&t.status==='closed_unknown'&&t.originalActor===x.actor_member_id&&typeof x.receipt_end_actor==='string'&&x.receipt_end_actor.length>0&&sameRequest&&x.receipt_end_id===c.terminalId&&t.version===c.version&&t.oldFileId===c.oldFileId&&t.reason==='ADMIN_CLOSE_NO_FILE_OBSERVED'&&hex(t.proofMac)&&hex(t.resultHash)&&Number.isFinite(Date.parse(x.receipt_end_at))&&Date.parse(x.receipt_end_at)>=Date.parse(x.timestamp_raw))return 'closed_unknown';
 return 'inconsistent';
}
export function projectAuditV2(x){
 let v;try{v=JSON.parse(x.result_json);}catch{fail('unavailable');}
 if(!v||typeof v!=='object'||Array.isArray(v))fail('unavailable');
 const actor=x.actor_member_id===null?(x.source==='core'&&x.operation==='member.apply'?'登録前の申請者':'自動処理'):text(x.actor_name)||'履歴上の利用者';
 const source=x.source,op=x.operation,a=v?.response||{},details=[];
 const push=(k,val)=>{if(val!==''&&val!==undefined&&val!==null)details.push(k+'：'+val);};
 const status=k=>Object.hasOwn(statusV2,k)?statusV2[k]:'状態未確認';
 let label,groupKey=null,counts=null,match=null;
 const actorKey=idOk(x.actor_member_id)?x.actor_member_id:null;
 const grouping=(key)=>{if(actorKey)groupKey=actorKey+'|'+key;};
 if(source==='core'){
  const base=describe(x);label=extraLabelsV2[op]||base.label;details.push(...base.details);
  if(v?.cancelled===true||a.cancelled===true){label+='（取消）';}
  else if(op==='payment'&&idOk(a.practiceId)){grouping('payment|'+a.practiceId);counts=a.completed===true?'完了':a.completed===false?'解除':null;}
  else if(op==='attendance.submit')grouping('attendance.submit');
  else if(op==='participant.change'&&a.action==='edit'&&idOk(a.practiceId))grouping('participant.change|'+a.practiceId);
  else if(op==='match.change'&&idOk(a.practiceId)&&a.practiceId===x.target_id&&['create','start','advance','next','finish','regenerate','lookahead','status','courts','groups','singles'].includes(a.action)&&Number.isSafeInteger(a.sessionVersion)&&a.sessionVersion>0&&Number.isSafeInteger(a.settingsVersion)&&a.settingsVersion>0){
   // Version pair is display-only; the immutable audit and permissions are unchanged.
   // 'next' is the legacy audit label, 'advance' is the actual current API action.
   grouping('match.session|'+a.practiceId);
   if(groupKey){match={action:a.action,s:a.sessionVersion,t:a.settingsVersion};counts=category(a.action)||null;}
  }
  if(op==='match.change'&&Object.hasOwn({restore:1,delete:1,undo:1},a.action)){
   label=({restore:'対戦表復旧',delete:'対戦表削除',undo:'対戦表取り消し'})[a.action]+(v?.cancelled===true||a.cancelled===true?'（取消）':'');
  }
  if(op==='attendance.auto_absent')push('出欠','欠席');
  if(op==='receipt.claim'||op==='receipt.trash.claim'){const states={unknown:'完了記録なし・結果未確定',recorded:'完了記録あり',not_saved:'未保存終了記録あり',closed_unknown:'保存結果不明のまま復旧終了記録あり',inconsistent:'完了記録の照合が必要'};const state=receiptAuditState(x,v);push('状態',Object.hasOwn(states,state)?states[state]:'完了状態未確認');}
  if(op==='ledger.change'){const ledgerLabels={confirm:'全体収支確定',unlock:'全体収支確定解除',add:'全体収支追加',edit:'全体収支修正',delete:'全体収支削除'};if(Object.hasOwn(ledgerLabels,a.action))label=ledgerLabels[a.action];}
  if(op==='notification.business.claim'||op==='notification.business.result'){push('送信状態',status(v?.entry?.status));const k=v?.entry?.kind,kinds={application:'利用申請',visitor:'ビジター申請',decision:'ビジター審査結果'};push('通知区分',Object.hasOwn(kinds,k)?kinds[k]:'');if(Number.isSafeInteger(v?.entry?.count)&&v.entry.count>=0)push('対象',v.entry.count+'名');}
 }else if(source==='smash'){
  label=op==='draw'?'ガチャ実行':op==='exchange'?'カード交換':op==='profile'?'マイカード設定':'マイ☆スマッシュ操作';
  if(v?.cancelled===1||v?.cancelled===true)label+='（取消）';
  else if(op==='draw'&&(v?.stopped===1||v?.stopped===true)){label='ガチャ停止（抽選なし）';const reasons={no_admin:'必要な管理者設定なし',pool_empty:'排出対象なし',invalid_pool:'排出設定要確認'};if(Object.hasOwn(reasons,v?.reason))push('理由',reasons[v.reason]);}
  else if(op==='draw'&&['N','R','SR','UR','LR'].includes(v?.rarity)){push('獲得',v.rarity+'カード');const name=text(x.audit_card_name),current=text(x.audit_card_name_current);if(name&&name.length<=40)push('カード名',name);else if(current&&current.length<=40)push('カード名（現在）',current);push('チケット','−1枚');grouping('smash.draw');counts=v.rarity;}
  else if(op==='profile'){const current=text(x.audit_card_name_current);if(current&&current.length<=40)push('カード名（現在）',current);}
  else if(op==='exchange'&&v?.exchanged===3){push('交換','カード3枚 → チケット1枚');}
  else if(op==='draw'||op==='exchange'){label+='（結果未確認）';}
 }else if(source==='smashInit'){
  label='マイカード自動作成';push('対象',text(x.target_name));
 }else if(source==='smashAdmin'){
  label=Object.hasOwn(smashAdminLabelsV2,op)?smashAdminLabelsV2[op]:'マイ☆スマッシュ管理';
  if(op==='cancel'||v?.cancelled===1||v?.cancelled===true){if(op==='cancel'&&Object.hasOwn(smashAdminLabelsV2,v?.cancelKind))label=smashAdminLabelsV2[v.cancelKind];label+='（取消）';}
  else if(op==='grant'&&Number.isSafeInteger(v?.amount))push('付与',v.amount+'枚');
  else if(op==='grantAll'&&Number.isSafeInteger(v?.count)&&Number.isSafeInteger(v?.amount)&&Number.isSafeInteger(v?.total))push('付与',v.count+'人 × '+v.amount+'枚（合計 '+v.total+'枚）');
  push('対象',text(x.target_name));
 }else if(source==='tournament'||source==='entryTournament'){
  label=source==='tournament'?'大会当番実績':'大会情報';
  if(op==='entry.duty.plan'){label='大会当番予定'+(v?.dutyRevision===1?'登録':'修正');}
  else label+=v?.cancelled===1||v?.cancelled===true?'（取消）':v?.deleted===1||v?.deleted===true?'削除':v?.version===1?'登録':'修正';
 }else if(source==='entryApplication'){
  label='大会エントリー';push('状態',category(v?.status));const entryActions={submit:'申請',association_edit:'協会登録修正',withdraw:'申請取消',cancel:'申請取消'};push('操作',Object.hasOwn(entryActions,v?.action)?entryActions[v.action]:category(v?.action));
 }else if(source==='entryProfile'||source==='entryRank'){
  label=source==='entryProfile'?'大会利用者情報変更':'大会ランク設定';push('対象',text(x.target_name));
 }else if(source==='entryNotice'){
  label='大会通知設定';if(v?.enabled===0||v?.enabled===1)push('設定',v.enabled?'ON':'OFF');
 }else if(source==='entryDocument'){
  label='大会書類管理';const mode=v?.mode;const modes={layout:'共通レイアウト設定','registration-layout':'大会レイアウト設定',original:'原本保存','guidance-original':'案内原本保存',copy:'申込書保存',submitted:'提出済み','submission-correction':'提出記録訂正'};if(Object.hasOwn(modes,mode))push('操作',modes[mode]);
 }else if(source==='ticket'){
  label=Object.hasOwn(ticketLabelsV2,op)?ticketLabelsV2[op]:'チケット自動調整';push('対象',text(x.target_name));
  if(Number.isSafeInteger(v?.delta)){push('増減',(v.delta>0?'+':'')+v.delta+'枚');if(idOk(v?.source)&&time(x.timestamp_raw)&&Object.hasOwn(ticketLabelsV2,op)){groupKey='system|ticket|'+op+'|'+v.source+'|'+x.timestamp_raw;counts=v.delta>0?'付与':'減算';}}
 }else if(source==='noticeRun'){
  label='定時LINE通知';push('処理状態',status(v?.state));
  if(Array.isArray(v?.entries)){
   const countsByState={};const kinds={group:'受付開始',follow:'個別フォロー',run:'実行'};
   for(const entry of v.entries){const name=Object.hasOwn(kinds,entry?.kind)?kinds[entry.kind]:'通知';const k=name+'・'+status(entry?.status);countsByState[k]=(countsByState[k]||0)+1;}
   for(const [k,n] of Object.entries(countsByState))push(k,n+'件');
  }
 }else if(source==='entryDelivery'||source==='entryScheduleDelivery'){
  label=source==='entryDelivery'?'大会申請・審査通知':'大会日程変更通知';push('送信状態',status(v?.status));
  if(Number.isSafeInteger(v?.count)&&v.count>=0)push('対象',v.count+'名');
 }else fail('unavailable');
 return {at:time(x.timestamp_raw),actor,label,details,groupKey,counts,...(match?{match}:{})};
}
async function readAuditHistoryV2({db,sub,b,now,cardNames}){
 if(!validV2(b))fail('invalid_input');
 // A production initialization schema can intentionally omit every entry table. A paused feature with existing tables still exposes its existing audit records.
 const needEntry=['all','tournament','notification'].includes(b.group);
 const entryPresent=needEntry?auditEntrySchemaState(await read(db,sub,q(db,auditEntrySchemaQuery()),'AUDIT_SCHEMA_READ')):true;
 const {queries}=buildAuditV2Query(db,b,now,entryPresent,cardNames);
 // One fenced batch. No partial page or cursor after any source failure.
 // At most 10 actor or 6 automatic sources, below Free query budget.
 const id=await authority(db,sub);let batch;
 try{batch=await db.batch([developerFence(db,sub,id),...queries.map(x=>q(db,x.sql,...x.args))]);}catch(e){if(e?.code==='forbidden'||e?.code==='unauthorized')throw e;fail('unavailable','AUDIT_HISTORY_READ');}
 if(!Array.isArray(batch)||batch.length!==queries.length+1||batch.some(x=>x?.success!==true||!Array.isArray(x.results))||batch[0].results[0]?.authorized!==1)fail('unavailable','AUDIT_HISTORY_READ');
 const rows=mergeAuditV2Rows(queries,batch.slice(1).map(x=>x.results));
 const page=rows.slice(0,50),last=page.at(-1);let entries;try{entries=page.map(projectAuditV2);}catch{fail('unavailable','AUDIT_ROW_PROJECTION');}
 return {ok:true,data:{version:2,entryHistoryAvailable:needEntry?entryPresent!==false:null,entryHistoryPartial:needEntry&&entryPresent==='legacy',entries,next:rows.length>50?{at:last.timestamp_raw,source:last.source,cursor:last.cursor}:null}};
}

// Exact first-page SELECT wrapped in an aggregate: no raw row data leaves D1.
export function auditReadWitnessSql(now=new Date(),entryPresent=false,cardNames={}){
 const actor=buildAuditV2Query({}, {version:2,scope:'all',memberId:null,period:'30',group:'all',before:null},now,entryPresent,cardNames);
 const system=buildAuditV2Query({}, {version:2,scope:'system',memberId:null,period:'30',group:'all',before:null},now,entryPresent,cardNames);
 return [...actor.queries,...system.queries].map(query=>{
  let index=0;const sql=query.sql.replace(/\?/g,()=>{const value=query.args[index++];if(value===null)return 'NULL';if(typeof value==='string'&&time(value))return "'"+value+"'";fail('unavailable','AUDIT_WITNESS_ARGUMENT');});
  if(index!==query.args.length)fail('unavailable','AUDIT_WITNESS_ARGUMENT');
  return {source:query.source,sql:"SELECT COUNT(*) AS n,COUNT(DISTINCT cursor) AS unique_n,COALESCE(SUM(CASE WHEN cursor<=0 OR timestamp_raw IS NULL OR strftime('%Y-%m-%dT%H:%M:%S',timestamp_raw) IS NULL OR CASE WHEN json_valid(result_json) THEN json_type(result_json)<>'object' ELSE 1 END THEN 1 ELSE 0 END),0) AS invalid_n,COALESCE(SUM(LENGTH(COALESCE(actor_name,''))+LENGTH(COALESCE(target_name,''))+LENGTH(COALESCE(place,''))+LENGTH(COALESCE(practice_date,''))+LENGTH(COALESCE(ledger_label,''))+LENGTH(COALESCE(receipt_end_id,''))+LENGTH(COALESCE(receipt_end_json,''))" +(query.source==='smash'&&cardNames.store===true?"+LENGTH(COALESCE(audit_card_name,''))+LENGTH(COALESCE(audit_card_name_current,''))":"")+"),0) AS projection_shape FROM ("+sql+")"};
 });
}
