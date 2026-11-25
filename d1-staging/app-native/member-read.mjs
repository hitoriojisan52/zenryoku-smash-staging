/** Existing member.manage.list contract; read only, one session-fenced snapshot. */
import {appNativeCurrentAdmin,ScheduleWriteError} from './schedule-add.mjs';
const deny=code=>{throw new ScheduleWriteError(code);};
const subjectOk=x=>typeof x==='string'&&/^U[0-9a-f]{32}$/i.test(x);
export async function readAppNativeMemberManagement({db,verifiedLineSubject,body,membersEnabled=false,developerEnabled=false}={}){
 if(!body||Object.keys(body).length)deny('invalid_input');
 const actor=await appNativeCurrentAdmin(db,verifiedLineSubject);
 const guard="SELECT CASE WHEN EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) THEN 1 ELSE json_extract('MEMBER_ADMIN_CHANGED','$.ok') END AS authorized";
 let result;
 try{result=await db.batch([
  db.prepare(guard).bind(actor,verifiedLineSubject),
  db.prepare("SELECT m.member_id,m.display_name,m.name_kana,m.active,m.is_admin,m.line_user_id,CASE WHEN EXISTS(SELECT 1 FROM team_memberships tm JOIN duty_teams t ON t.team_id=tm.team_id WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1) THEN 1 ELSE 0 END AS duty,(SELECT CASE WHEN COUNT(*)=1 AND MAX(line_user_id)=m.line_user_id THEN MAX(requested_at_raw) ELSE NULL END FROM registration_requests WHERE status='approved' AND member_id=m.member_id) AS registered_at"+(developerEnabled?",EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id) AS role_protected":"")+" FROM members m ORDER BY m.name_kana,m.display_name,m.member_id"),
  db.prepare("SELECT request_id,display_name,name_kana,requested_at_raw FROM registration_requests WHERE status='pending' ORDER BY requested_at_raw,request_id"),
  db.prepare("SELECT h.member_id,h.display_name,h.withdrawn_at_raw,CASE WHEN h.state='completed' AND NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=h.member_id) THEN 'completed' ELSE 'processing' END AS state FROM withdrawal_history h ORDER BY h.withdrawn_at_raw,h.member_id")
 ]);}catch{deny('unavailable');}
 if(!Array.isArray(result)||result.length!==4||result.some(x=>x?.success!==true||!Array.isArray(x.results))||result[0].results[0]?.authorized!==1)deny('unavailable');
 const [members,pending,withdrawn]=result.slice(1).map(x=>x.results);
 if(members.some(m=>!m.member_id||typeof m.display_name!=='string'||typeof m.name_kana!=='string'||![0,1].includes(m.active)||![0,1].includes(m.is_admin)||![0,1].includes(m.duty))||pending.some(p=>!p.request_id||typeof p.display_name!=='string'||typeof p.name_kana!=='string')||withdrawn.some(h=>!h.member_id||typeof h.display_name!=='string'))deny('unavailable');
 return {ok:true,data:{readOnly:!membersEnabled,actorMemberId:actor,withdrawEnabled:membersEnabled,
 members:members.map(m=>({memberId:m.member_id,name:m.display_name,nameKana:m.name_kana,active:m.active===1,role:m.is_admin===1?'admin':m.duty===1?'duty':'member',lineUserId:subjectOk(m.line_user_id)?m.line_user_id:null,registeredAt:m.registered_at??null,...(developerEnabled?{roleProtected:m.role_protected===1}:{})})),
 pending:pending.map(p=>({requestId:p.request_id,name:p.display_name,nameKana:p.name_kana,requestedAt:p.requested_at_raw??null})),
 withdrawn:withdrawn.map(h=>({memberId:h.member_id,name:h.display_name,withdrawnAt:h.withdrawn_at_raw??null,state:h.state}))}};
}
