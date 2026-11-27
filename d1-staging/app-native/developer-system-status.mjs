/** Developer-only read projection. No configuration mutation or provider calls. */
import {notificationEnabled,notificationSendEnabled,notificationFollowSendEnabled,applicationNotificationSendEnabled,readAdminNoticeSetting,adminRecipientEnabledSql,notificationFollowReadinessSql,validNotificationFollowReadiness} from './notifications.mjs';
import {appNativeNowJst} from './schedule-add.mjs';
import {messagingReady} from './line-messaging.mjs';
import {mySmashPoolReady} from './my-smash-store.mjs';
const first=async(db,sql)=>{const r=await db.prepare(sql).first();if(!r)throw Error('unavailable');return r;};
const bool=v=>v===0||v===1;
const count=v=>Number.isSafeInteger(v)&&v>=0;
export async function readSystemStatus({db,env,features,now}){
 const items=[];
 const add=(key,label,state,reason)=>items.push({key,label,state,reason});
 const configured=(key,label,enabled,reason='サーバーの業務機能が有効です。実際の操作結果は別途確認してください。')=>add(key,label,enabled?'configured':'stopped',enabled?reason:'サーバー側の機能が無効です。');
 const notify=notificationEnabled(env),messaging=messagingReady(env),scheduled=notificationFollowSendEnabled(env),groupSend=notificationSendEnabled(env),limited=env.APP_NATIVE_NOTIFICATION_VALIDATION_DAY!==undefined;
 for(const [kind,label,send] of [['application','利用申請通知',applicationNotificationSendEnabled(env)],['visitor','ビジター申請通知',messaging]]){
  if(!features.members||(kind==='visitor'&&!features.participation)||!notify||!messaging||!send){add(kind,label,'stopped',!notify?'通知機能が無効です。':!messaging?'LINE配信設定を確認できません。':!features.members?'会員機能が無効です。':kind==='visitor'&&!features.participation?'ビジター管理機能が無効です。':'サーバー側の配信許可が停止中です。');continue;}
  try{
   const shared=await readAdminNoticeSetting(db,kind);
   const row=await first(db,"SELECT COUNT(*) AS n FROM members m WHERE m.active=1 AND m.is_admin=1 AND "+adminRecipientEnabledSql(kind)+"=1");
   if(!count(row.n))throw Error('unavailable');
   add(kind,label,!shared.enabled?'stopped':row.n===0?'stopped':'configured',!shared.enabled?'管理者共通設定がOFFです。':row.n===0?'受信ONの現役管理者がいません。':'共通ON・個別受信ONの管理者 '+row.n+'名。配信時に利用枠等を確認します。');
  }catch{add(kind,label,'unknown','通知設定を確認できません。');}
 }
 configured('visitorDecision','ビジター審査結果通知',features.members&&features.participation&&notify&&messaging,'申請者への審査結果通知。配信時に利用条件を確認します。');
 const scheduledReason=!notify?'通知機能が無効です。':!scheduled?'サーバー側の定時配信許可が停止中です。':limited?'日付・対象者限定の検証設定です。':'配信許可あり。定時トリガーの登録・実行はこの画面では未確認です。';
 if(!scheduled||limited){add('follow','開催3日前の個別フォロー通知',scheduled?'limited':'stopped',scheduledReason);}
 else try{
  const row=await first(db,"SELECT COUNT(*) AS n FROM members m WHERE m.active=1 AND COALESCE((SELECT follow_enabled FROM app_notification_preferences f WHERE f.member_id=m.member_id),1)=1 AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND NOT EXISTS(SELECT 1 FROM participant_action_archive a WHERE a.participant_id=m.member_id AND a.status<>'completed')");
  if(!count(row.n))throw Error('unavailable');add('follow','開催3日前の個別フォロー通知',row.n?'configured':'stopped',row.n?scheduledReason+' 個別設定ONの有効会員 '+row.n+'名。':'個別設定ONの有効会員がいません。');
 }catch{add('follow','開催3日前の個別フォロー通知','unknown','個別設定を確認できません。');}
 // Preview is intentionally read-only, even with the delivery flag OFF.
 // Show aggregate dates/people, not identities or message contents.
 if(notify&&features.members&&features.participation&&!limited){
  try{
   const result=await db.prepare(notificationFollowReadinessSql(appNativeNowJst(now))).all();
   if(result?.success!==true||!validNotificationFollowReadiness(result.results))throw Error('unavailable');
   const entries=result.results;
   add('followPreview','個別フォロー配信予定（7日間）',scheduled?'configured':'stopped',(!scheduled?'配信停止中・対象見込み。':'配信対象見込み。')+(entries.length?entries.map(x=>x.sendDate.replaceAll('-','/')+'：'+x.recipients+'名').join('、'):'対象期間の受付中日程なし。')+' 未回答・設定ONの会員を集計。実際の送信時に再確認します。');
  }catch{add('followPreview','個別フォロー配信予定（7日間）','unknown','配信対象見込みを取得できません。');}
 }
 try{
  const row=notify?await first(db,"SELECT group_enabled AS enabled FROM app_notification_settings WHERE singleton_key='notifications'"):null;
  if(row&&!bool(row.enabled))throw Error('unavailable');
  const groupReady=!limited&&/^C[0-9a-f]{32}$/i.test(env.APP_NATIVE_NOTIFICATION_GROUP_ID||'');
  const reasons=[!groupSend?(scheduled?'グループ配信許可は停止中です。':scheduledReason):limited?'限定検証中はグループ配信不可。':'',row?.enabled===0?'グループ設定OFF。':'',!groupReady?'配信先未設定または限定検証中。':''].filter(Boolean);
  add('group','毎月25日のグループ受付開始通知',reasons.length?'stopped':'configured',reasons.join(' ')||scheduledReason);
 }catch{add('group','毎月25日のグループ受付開始通知','unknown','グループ設定を確認できません。');}
 for(const [key,label,op,enabled] of [['scheduleAuto','日程自動公開','schedule.auto',features.schedule],['absenceAuto','未定回答の自動欠席化','attendance.auto_absent',features.participation]]){
  if(!enabled||env.ZS_APP_STAGE_CRON_ENABLED!=='true'){add(key,label,'stopped','定時処理のサーバー設定が無効です。');continue;}
  try{const row=await first(db,"SELECT MAX(timestamp_raw) AS at FROM operation_audit WHERE operation='"+op+"'");
   const at=row.at===null?'処理対象の監査記録なし':typeof row.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(row.at)&&Number.isFinite(Date.parse(row.at))?'最終業務記録 '+new Date(row.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'記録日時不明';
   add(key,label,'configured','定時処理許可あり。'+at+'。トリガーの実行自体は未確認。');
  }catch{add(key,label,'unknown','定時処理の記録を確認できません。');}
 }
 configured('membership','利用申請・会員管理',features.members);
 configured('attendance','参加連絡・参加者・ビジター管理',features.participation);
 configured('collection','集金・現金確認',features.collection);
 configured('ledger','全体収支管理',features.ledger);
 configured('receipt','領収書',features.receipt);
 configured('match','対戦表',features.match);
 configured('guest','対戦表の共有リンク',features.guest);
 configured('tournament','大会当番実績',features.tournament);
 configured('smash','マイ☆スマッシュ',features.smash,features.smashPublic?'登録済み現役会員に公開。':'利用範囲はサーバーの公開条件に従います。');
 if(!features.smash||!features.smashStore||!features.smashWrites){
  add('gacha','ガチャ','stopped','ガチャの書込機能が無効です。');add('tickets','チケット新規獲得','stopped','チケットの書込機能が無効です。');
 }else try{
  const row=await first(db,"SELECT d.state AS draw,d.reason AS reason,p.state AS program,CASE WHEN "+mySmashPoolReady+" THEN 1 ELSE 0 END AS pool FROM app_smash_draw_control d JOIN app_smash_ticket_program p USING(singleton_key) WHERE d.singleton_key='smash'");
  if(!['running','paused'].includes(row.draw)||!['active','inactive','retired'].includes(row.program)||!bool(row.pool))throw Error('unavailable');
  const running=row.program==='active'&&row.draw==='running'&&row.pool===1;
  add('gacha','ガチャ',running?'configured':'stopped',row.program!=='active'?'チケット制度が未開始または廃止済みです。':!row.pool?'排出対象・配分条件が成立していません。':row.draw==='paused'?(row.reason==='manual'?'開発者による一時停止中です。':'一時停止中です。開発者による再開が必要です。'):'抽選条件成立。本人の排出資格・残高を抽選時に確認します。');
  add('tickets','チケット新規獲得',row.program==='active'?'configured':'stopped',row.program==='active'?'制度稼働中。本人の排出資格等を付与時に確認します。':'制度が未開始または廃止済みです。');
 }catch{add('gacha','ガチャ','unknown','ガチャ稼働状態を確認できません。');add('tickets','チケット新規獲得','unknown','チケット制度を確認できません。');}
 configured('cards','排出カード管理',features.smash&&features.smashStore&&features.smashWrites&&features.smashManaged);
 configured('samples','サンプルイラスト管理',features.smash&&features.smashStore&&features.smashWrites&&features.smashSamples);
 add('rejoin','退会者の再加入','excluded','復元は行いません。新規利用申請・新規会員登録となります。');
 return {checkedAt:now.toISOString(),items};
}
