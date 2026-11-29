// Post-commit candidate. NOT connected to any real provider or scheduled sender.
// Only the newly committed, server-authenticated write may invoke it. No scans,
// retrospective delivery, user-supplied recipients, or automatic retries.
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const sub=x=>typeof x==='string'&&/^U[a-f0-9]{32}$/i.test(x);
const arr=async(db,ss)=>{const r=await db.batch(ss);if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))throw Error('ENTRY_NOTICE_DB');return r.map(x=>x.results)};
const currentSql=`SELECT o.actor_member_id,o.at_raw,o.before_json,o.after_json,o.response_json,a.owner_member_id,a.status,a.version,a.tournament_id,t.name FROM app_entry_operations o JOIN app_entry_applications a USING(application_id) JOIN app_entry_tournaments t USING(tournament_id) WHERE o.operation_id=? AND a.application_id=? AND a.version=? AND json_extract(o.response_json,'$.version')=a.version AND json_extract(o.response_json,'$.status')=a.status`;
const adminsSql=`SELECT m.member_id,m.line_user_id,s.version AS preference_version FROM members m JOIN app_entry_notice_settings s ON s.target='admin:'||m.member_id WHERE m.active=1 AND m.is_admin=1 AND s.enabled=1 AND COALESCE((SELECT enabled FROM app_entry_notice_settings WHERE target='global'),1)=1 ORDER BY m.member_id LIMIT 101`;
const ownerSql=`SELECT member_id,line_user_id,0 AS preference_version FROM members WHERE member_id=? AND active=1`;
const kindOf=(row)=>{
 const before=JSON.parse(row.before_json),after=JSON.parse(row.after_json),action=after.action;
 if(action==='submit'&&row.status==='pending')return 'application';
 if(action==='approve'&&row.status==='approved'||action==='reject'&&row.status==='rejected')return 'decision';
 if(!['association_edit','edit'].includes(action)||row.status!=='approved'&&row.status!=='pending'||action==='edit'&&row.actor_member_id===row.owner_member_id)return null;
 const a=before.application;if(!a)return null;
 const oldPlayers=(before.players??[]).map(p=>p.member_id?{memberId:p.member_id}:{memberId:null,name:p.external_name,affiliation:p.external_affiliation,gender:p.external_gender,consent:p.external_consent===1,registrationStatus:p.external_registration_status??null,registrationYear:p.external_registration_year??null});
 const oldRank=a.final_rank??a.approved_rank??a.requested_rank;
 return oldRank!==after.rank||a.category_id!==after.categoryId||JSON.stringify(oldPlayers)!==JSON.stringify(after.players)||JSON.stringify(JSON.parse(a.answers_json))!==JSON.stringify(after.answers)||a.fee_yen!==after.feeYen?'decision':null;
};
async function current(db,event){
 const [rows]=await arr(db,[q(db,currentSql,event.operationId,event.applicationId,event.version)]);const row=rows[0];
 if(!row||row.at_raw!==event.at)return null;const kind=kindOf(row);if(!kind)return null;
 const [confirmed,people]=await arr(db,[q(db,currentSql,event.operationId,event.applicationId,event.version),kind==='application'?q(db,adminsSql):q(db,ownerSql,row.owner_member_id)]);
 if(!confirmed.length||confirmed[0].at_raw!==event.at||kindOf(confirmed[0])!==kind)return null;
 if(people.length>100||people.some(p=>!id(p.member_id)||!sub(p.line_user_id))||new Set(people.map(p=>p.line_user_id)).size!==people.length)throw Error('ENTRY_NOTICE_RECIPIENTS');
 return {kind,row,people};
}
export async function entryRecruitmentOpen(db,now=new Date()){
 const at=now.toISOString(),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const [r]=await arr(db,[q(db,'SELECT EXISTS(SELECT 1 FROM app_entry_tournaments WHERE published=1 AND recruitment_open=1 AND event_date>=? AND (recruitment_deadline IS NULL OR recruitment_deadline>?)) AS open',today,at)]);
 if(![0,1].includes(r[0]?.open))throw Error('ENTRY_RECRUITMENT_STATE');return r[0].open===1;
}
// transport functions are injected by the future approved LINE adapter. A
// successful profile request is NOT evidence of friendship. true means an
// independently confirmed, current positive follow status; unknown is skipped.
export async function deliverEntryNotice({db,event,enabled=false,liffId,verifyFollower,readQuota,send,clock=()=>new Date()}={}){
 if(!event||!id(event.operationId)||!id(event.applicationId)||!Number.isSafeInteger(event.version)||event.version<1||typeof event.at!=='string')return 'skipped';
 let claimId=null,finished=false;
 const finish=async(status,reason,count=0)=>{if(!claimId)return status;await arr(db,[q(db,"UPDATE app_entry_notice_delivery SET status=?,reason=?,recipient_count=?,finished_at_raw=? WHERE operation_id=? AND claim_id=? AND status='processing'",status,reason,count,clock().toISOString(),event.operationId,claimId)]);finished=true;return status};
 try{
  const plan=await current(db,event);if(!plan)return 'skipped';
  const candidate=crypto.randomUUID();const [,rows]=await arr(db,[q(db,"INSERT OR IGNORE INTO app_entry_notice_delivery(operation_id,claim_id,kind,status,reason,at_raw) VALUES(?,?,?,'processing','送信結果未確定',?)",event.operationId,candidate,plan.kind,clock().toISOString()),q(db,'SELECT claim_id FROM app_entry_notice_delivery WHERE operation_id=?',event.operationId)]);
  if(rows[0]?.claim_id!==candidate)return 'skipped';claimId=candidate;
  if(enabled!==true||!/^\d{10}-[A-Za-z0-9]{8}$/.test(liffId??'')||typeof verifyFollower!=='function'||typeof readQuota!=='function'||typeof send!=='function')return await finish('skipped','自動配信停止中・条件未確認');
  if(!plan.people.length)return await finish('skipped','対象者なし・設定OFF');
  const confirmed=[];for(const p of plan.people){try{if(await verifyFollower(p.line_user_id)===true)confirmed.push(p)}catch{/* unknown is not a positive follow */}}
  if(!confirmed.length)return await finish('skipped','フォロー未確認');
  const quota=await readQuota();if(!Number.isSafeInteger(quota?.limit)||!Number.isSafeInteger(quota?.used)||quota.limit<0||quota.used<0||quota.limit-quota.used<confirmed.length)return await finish('skipped','無料枠不足・未確認');
  // Recheck source/version and membership/preferences after provider calls.
  const fresh=await current(db,event);if(!fresh||fresh.kind!==plan.kind)return await finish('skipped','申請状態変更');
  const recipients=confirmed.filter(p=>fresh.people.some(x=>x.member_id===p.member_id&&x.line_user_id===p.line_user_id&&x.preference_version===p.preference_version));
  if(!recipients.length)return await finish('skipped','対象者変更');
  const action=JSON.parse(fresh.row.after_json).action;const statusLabel=action==='approve'?'承認されました':action==='reject'?'却下されました':'更新されました';
  const text=(fresh.kind==='application'?'大会エントリー申請が届きました。':'大会エントリーが'+statusLabel+'。')+'\n大会：'+fresh.row.name+'\n詳細は大会画面で確認してください。\nhttps://liff.line.me/'+liffId+'?entry=tournamentEntry&tournamentId='+encodeURIComponent(fresh.row.tournament_id);
  // No other player details, dates of birth, LINE IDs or rejection reason in messages/logs.
  let status;try{status=await send({to:recipients.map(p=>p.line_user_id),messages:[{type:'text',text}],retryKey:claimId})}catch{status='unknown'}
  if(!['accepted','failed','unknown'].includes(status))status='unknown';
  return await finish(status,status==='accepted'?'API受付成功':status==='failed'?'API受付失敗':'送信結果不明・自動再送なし',recipients.length);
 }catch{if(claimId&&!finished)try{return await finish('unknown','配信処理結果不明・自動再送なし')}catch{}return 'unknown'}
}
