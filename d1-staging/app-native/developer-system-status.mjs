/** Developer-only read projection. No configuration mutation or provider calls. */
import {notificationEnabled,notificationSendEnabled,notificationFollowSendEnabled,applicationNotificationSendEnabled,readAdminNoticeSetting,adminRecipientEnabledSql,notificationGroupTarget} from './notifications.mjs';
import {messagingReady} from './line-messaging.mjs';
import {runtimeStatusEnvironment,runtimeStatusCronEnabled} from './runtime-identity.mjs';
import {mySmashPoolReady,mySmashPoolQuery} from './my-smash-store.mjs';
import {autoMemberPendingSql} from './my-smash-member-init.mjs';
import {entryRewardActivationAt} from './tournament-entry-rewards.mjs';
const first=async(db,sql,...args)=>{const q=db.prepare(sql);const r=await (args.length?q.bind(...args):q).first();if(!r)throw Error('unavailable');return r;};
const bool=v=>v===0||v===1;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const stamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):null;
// Expected JST slot, not evidence that the provider has registered a trigger.
function nextSlot(now,hour,monthly=false){
 const local=new Date(now.getTime()+9*3600000);local.setUTCHours(hour,0,0,0);if(monthly)local.setUTCDate(25);
 if(local.getTime()-9*3600000<=now.getTime()){if(monthly)local.setUTCMonth(local.getUTCMonth()+1);else local.setUTCDate(local.getUTCDate()+1);}
 return stamp(new Date(local.getTime()-9*3600000).toISOString())+'（予定）';
}
export async function readSystemStatus({db,env,features,now,buildInfo}){
 const items=[];
 const add=(key,label,state,reason)=>items.push({key,label,state,reason});
 const configured=(key,label,enabled,reason='サーバーの業務機能が有効です。実際の操作結果は別途確認してください。')=>add(key,label,enabled?'configured':'stopped',enabled?reason:'サーバー側の機能が無効です。');
 const environment=runtimeStatusEnvironment(env),cron=runtimeStatusCronEnabled(env);
 add('environment','稼働環境',environment==='unknown'?'unknown':'configured',environment==='production'?'本番環境の識別情報が一致しています。':environment==='stage'?'専用D1検証環境の識別情報が一致しています。':'環境の識別情報が不足、または一致しません。');
 add('worker','Worker応答','healthy','この稼働状況APIが応答しました。他のAPIや外部サービスの正常性は保証しません。');
 try{const r=await first(db,'SELECT 1 AS ok');if(r.ok!==1)throw Error();add('database','D1接続','healthy','読取クエリの応答を確認しました。書込や全テーブルの正常性は未確認です。');}catch{add('database','D1接続','error','読取クエリに失敗しました。');}
 const revision=typeof buildInfo?.revision==='string'&&/^[a-f0-9]{40}$/.test(buildInfo.revision)?buildInfo.revision:null,built=stamp(buildInfo?.builtAt);
 add('version','稼働版・ビルド日時',revision&&built?'configured':'unknown',revision&&built?'コミット '+revision.slice(0,12)+'。ビルド '+built+'。実際の配備完了時刻は未確認。':'稼働版を特定できるビルド情報がありません。');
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
 add('line','LINE連携設定',messaging?'configured':'warning',messaging?'Messaging API設定あり。実通信は未確認です。':'Messaging API設定を確認できません。');
 const scheduledReason=!notify?'通知機能が無効です。':!scheduled?'サーバー側の定時配信許可が停止中です。':limited?'日付・対象者限定の検証設定です。':'配信許可あり。定時トリガーの登録・実行はこの画面では未確認です。';
 if(!scheduled||limited){add('follow','開催3日前の個別フォロー通知',scheduled?'limited':'stopped',scheduledReason);}
 else try{
  const row=await first(db,"SELECT COUNT(*) AS n FROM members m WHERE m.active=1 AND COALESCE((SELECT follow_enabled FROM app_notification_preferences f WHERE f.member_id=m.member_id),1)=1 AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=m.member_id) AND NOT EXISTS(SELECT 1 FROM participant_action_archive a WHERE a.participant_id=m.member_id AND a.status<>'completed')");
  if(!count(row.n))throw Error('unavailable');add('follow','開催3日前の個別フォロー通知',row.n?'configured':'stopped',row.n?scheduledReason+' 個別設定ONの有効会員 '+row.n+'名。':'個別設定ONの有効会員がいません。');
 }catch{add('follow','開催3日前の個別フォロー通知','unknown','個別設定を確認できません。');}
 try{
  const row=notify?await first(db,"SELECT group_enabled AS enabled FROM app_notification_settings WHERE singleton_key='notifications'"):null;
  if(row&&!bool(row.enabled))throw Error('unavailable');
  const groupReady=notify&&!limited&&!!await notificationGroupTarget(env,db),groupAllowed=groupSend||groupReady&&scheduled;
  const reasons=[!groupAllowed?(scheduled?'グループ配信許可は停止中です。':scheduledReason):limited?'限定検証中はグループ配信不可。':'',row?.enabled===0?'グループ設定OFF。':'',!groupReady?'配信先未設定または限定検証中。':''].filter(Boolean);
  add('group','毎月25日のグループ受付開始通知',reasons.length?'stopped':'configured',reasons.join(' ')||scheduledReason);
 }catch{add('group','毎月25日のグループ受付開始通知','unknown','グループ設定を確認できません。');}
 if(notify&&scheduled&&cron&&!limited)try{
  const r=await first(db,"SELECT (SELECT started_at FROM app_notification_runs ORDER BY run_date DESC LIMIT 1) AS at,(SELECT state FROM app_notification_runs ORDER BY run_date DESC LIMIT 1) AS state,(SELECT run_date FROM app_notification_runs ORDER BY run_date DESC LIMIT 1) AS day,(SELECT COUNT(*) FROM json_each((SELECT entries_json FROM app_notification_runs ORDER BY run_date DESC LIMIT 1)) WHERE json_extract(value,'$.status') IN ('failed','unknown','processing','queued')) AS issues");
  const at=stamp(r.at);if(r.at!==null&&(!at||!['running','done'].includes(r.state)||!count(r.issues)))throw Error();
  const expected=new Date(now.getTime()+9*3600000),todayDue=expected.getUTCHours()>12||expected.getUTCHours()===12&&expected.getUTCMinutes()>=10;if(!todayDue)expected.setUTCDate(expected.getUTCDate()-1);
  const stale=!!at&&r.day<expected.toISOString().slice(0,10),missingToday=!at&&todayDue;
  add('noticeRun','定時通知の最終実行記録',!at?(missingToday?'warning':'unknown'):stale||r.state!=='done'||r.issues!==0?'warning':'healthy',(at?'最終開始 '+at+'。'+(r.state==='done'?'実行記録完了。':'実行記録未完了。')+'未確定・失敗等 '+r.issues+'件。':'実行記録なし。')+(missingToday?' 本日の配信予定時間を過ぎています。定時処理を確認してください。':stale?' 直近予定日の記録なし。':'')+' 次回 '+nextSlot(now,12)+'。LINE到達は未確認。');
 }catch{add('noticeRun','定時通知の最終実行記録','unknown','実行記録を確認できません。');}
 else add('noticeRun','定時通知の最終実行記録','stopped','通常の定時配信設定が無効または限定検証中です。');
 for(const [key,label,hour,monthly] of [['follow','開催3日前の個別フォロー通知',12,false],['group','毎月25日のグループ受付開始通知',12,true]]){const item=items.find(x=>x.key===key);if(item?.state==='configured'){if(!cron){item.state='stopped';item.reason+=' 定時処理設定OFF。';}else item.reason+=' 次回 '+nextSlot(now,hour,monthly)+'。';}}
 for(const [key,label,op,enabled] of [['scheduleAuto','日程自動確定','schedule.auto',features.schedule],['absenceAuto','未定回答の自動欠席化','attendance.auto_absent',features.participation]]){
  if(!enabled||!cron){add(key,label,'stopped','定時処理のサーバー設定が無効です。');continue;}
  try{const row=await first(db,"SELECT MAX(timestamp_raw) AS at FROM operation_audit WHERE operation='"+op+"'");
   const at=row.at===null?'処理対象の監査記録なし':typeof row.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(row.at)&&Number.isFinite(Date.parse(row.at))?'最終業務記録 '+new Date(row.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'記録日時不明';
   add(key,label,'configured','定時処理許可あり。'+at+'。次回 '+nextSlot(now,0,key==='scheduleAuto')+'。対象なしの実行記録・トリガー登録は未確認。');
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
 const entry=features.members===true&&features.participation===true&&env.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true';
 configured('entry','大会エントリー',entry);
 configured('entryTitles','大会実績・称号',entry&&features.smash,'大会実績に基づく称号の読取が有効です。');
 configured('entryRanks','大会個人ランク',entry,'大会実績・管理者補正の業務機能が有効です。更新実績は未確認です。');
 const entrySend=entry&&env.APP_NATIVE_TOURNAMENT_ENTRY_SEND_ENABLED==='true'&&messaging;
 for(const [kind,key,label] of [['application','entryApplication','大会申請通知'],['decision','entryDecision','大会審査結果・重要修正通知']]){
  if(!entrySend){add(key,label,'stopped','大会通知の配信設定が無効です。');continue;}
  try{
   const r=await first(db,"SELECT (SELECT COALESCE((SELECT enabled FROM app_entry_notice_settings WHERE target='global'),1)) AS enabled,(SELECT COUNT(*) FROM members m JOIN app_entry_notice_settings s ON s.target='admin:'||m.member_id WHERE m.active=1 AND m.is_admin=1 AND s.enabled=1) AS n,(SELECT status FROM app_entry_notice_delivery WHERE kind=? ORDER BY at_raw DESC LIMIT 1) AS last,(SELECT at_raw FROM app_entry_notice_delivery WHERE kind=? ORDER BY at_raw DESC LIMIT 1) AS at",kind,kind);
   if(!bool(r.enabled)||!count(r.n)||r.last!==null&&!['processing','accepted','failed','unknown','skipped'].includes(r.last))throw Error();
   const on=kind==='decision'||r.enabled===1&&r.n>0;
   const result={processing:'処理中・結果未確定',accepted:'API受付成功',failed:'API受付失敗',unknown:'結果不明',skipped:'見送り'}[r.last];
   add(key,label,!on?'stopped':['failed','unknown','processing'].includes(r.last)?'warning':'configured',(kind==='application'?'管理者共通 '+(r.enabled?'ON':'OFF')+'・個別ON '+r.n+'名。':'申請者本人向け。')+'フォロー確認・無料枠条件あり。'+(result?' 最終記録 '+(stamp(r.at)||'日時不明')+' '+result+'。':' 配信記録なし。'));
  }catch{add(key,label,'unknown','大会通知の設定・記録を確認できません。');}
 }
 const menu=entry&&cron&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED==='true'&&messaging;
 if(!menu)add('entryMenu','大会リッチメニュー自動同期','stopped','自動同期設定が無効です。');
 else try{
  // One read-only aggregate of the current generation; no member IDs or provider calls.
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const r=await first(db,`SELECT s.desired,s.blocked_until_ms,
   EXISTS(SELECT 1 FROM app_entry_tournaments t JOIN app_entry_schedule_options o USING(tournament_id) WHERE t.published=1 AND o.event_date>?) AS expected,
   (SELECT json_group_object(state,n) FROM (
    SELECT CASE
     WHEN NOT (typeof(m.line_user_id)='text' AND length(m.line_user_id)=33 AND length(CAST(m.line_user_id AS BLOB))=33 AND substr(m.line_user_id,1,1) IN ('U','u') AND lower(substr(m.line_user_id,2)) NOT GLOB '*[^0-9a-f]*') THEN 'invalid_subject'
     WHEN p.member_id IS NULL THEN 'pending'
     WHEN p.status IN ('linked','unchanged') THEN 'recorded_sync'
     WHEN p.status='unlinked' THEN 'unlinked'
     WHEN p.status='preserved_unknown' THEN 'preserved_unknown'
     WHEN p.status='unknown' AND p.attempts=1 THEN 'retry_pending'
     WHEN p.status='unknown' AND p.attempts>=2 THEN 'retry_exhausted'
     ELSE 'unclassified' END AS state,COUNT(*) AS n
    FROM members m LEFT JOIN app_entry_menu_progress p ON p.member_id=m.member_id AND p.generation=s.generation
    WHERE m.active=1 GROUP BY state
   )) AS counts FROM app_entry_menu_sync s WHERE s.singleton_key='entry'`,today);
  if(!bool(r.desired)||!bool(r.expected)||!count(r.blocked_until_ms))throw Error();
  const counts=JSON.parse(r.counts),keys=['recorded_sync','pending','retry_pending','unlinked','preserved_unknown','invalid_subject','retry_exhausted','unclassified'];
  if(!counts||typeof counts!=='object'||Array.isArray(counts)||Object.entries(counts).some(([k,n])=>!keys.includes(k)||!count(n)))throw Error();
  const n=k=>counts[k]??0,blocked=r.blocked_until_ms>now.getTime();
  const attention=n('preserved_unknown')+n('invalid_subject')+n('retry_exhausted')+n('unclassified');
  const waiting=n('pending')+n('retry_pending');
  const reasons=['5分間隔の予定／期待：'+(r.expected?'大会メニュー':'通常メニュー'),
   '記録上の同期先：'+(r.desired?'大会メニュー':'通常メニュー')+(r.expected!==r.desired?'（切替待ち）':'')+'。人数は記録上の同期世代。',
   '同期記録あり '+n('recorded_sync')+'名 ／ 処理待ち '+n('pending')+'名',
   '再試行待ち '+n('retry_pending')+'名 ／ 未リンク '+n('unlinked')+'名',
   '保護による保留 '+n('preserved_unknown')+'名 ／ 無効ID '+n('invalid_subject')+'名',
   '再試行上限 '+n('retry_exhausted')+'名 ／ 状態不明 '+n('unclassified')+'名',
   '最終実行・成功：確認できる記録なし','実Cron起動・実LINE表示：未確認'];
  if(blocked)reasons.push('制限による待機中。無条件再試行は行いません。');
  reasons.push(attention||blocked?'対応：保留・無効ID・上限等の理由を確認。':waiting||r.expected!==r.desired?'対応：処理待ち。次回の同期記録を確認。':'対応：同期記録上の要確認項目なし。');
  add('entryMenu','大会リッチメニュー自動同期',attention||blocked?'warning':'configured',reasons.join('\n'));
 }catch{add('entryMenu','大会リッチメニュー自動同期','unknown','同期記録を確認できません。');}
 const rewards=entry&&cron&&env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_ENABLED==='true'&&features.smash&&features.smashStore;
 if(!rewards)add('entryRewards','大会出場チケット自動付与','stopped','自動付与設定が無効です。');
 else if(!entryRewardActivationAt(env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM))add('entryRewards','大会出場チケット自動付与','warning','正式開始日時が未設定または不正のため付与を停止します。');
 else if(now.toISOString()<env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM)add('entryRewards','大会出場チケット自動付与','configured','開始予定 '+stamp(env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM)+'。開始前は付与しません。');
 else try{const r=await first(db,'SELECT MAX(awarded_at) AS at FROM app_entry_reward_receipts');add('entryRewards','大会出場チケット自動付与','configured','対象：'+stamp(env.APP_NATIVE_TOURNAMENT_ENTRY_REWARDS_FROM)+' 以降に開催日終了。過去分遡及なし。次回 '+nextSlot(now,0)+'。'+(stamp(r.at)?'最終付与 '+stamp(r.at)+'。':'付与記録なし。')+'実行自体は未確認。');}catch{add('entryRewards','大会出場チケット自動付与','unknown','付与記録を確認できません。');}
 configured('smash','マイ☆スマッシュ',features.smash,features.smashPublic?'登録済み現役会員に公開。':'利用範囲はサーバーの公開条件に従います。');
 if(!features.smash||!features.smashStore||!features.smashWrites){
  add('gacha','ガチャ','stopped','ガチャの書込機能が無効です。');add('tickets','チケット新規獲得','stopped','チケットの書込機能が無効です。');
 }else try{
  const row=await first(db,"SELECT d.state AS draw,d.reason AS reason,p.state AS program,CASE WHEN "+mySmashPoolReady+" THEN 1 ELSE 0 END AS pool FROM app_smash_draw_control d JOIN app_smash_ticket_program p USING(singleton_key) WHERE d.singleton_key='smash'");
  if(!['running','paused'].includes(row.draw)||!['active','inactive','retired'].includes(row.program)||!bool(row.pool))throw Error('unavailable');
  const running=row.program==='active'&&row.draw==='running'&&row.pool===1;
  add('gacha','ガチャ',running?'configured':row.program==='active'&&!row.pool&&row.reason!=='manual'?'warning':'stopped',row.program!=='active'?(row.program==='inactive'?'チケット制度は未開始です。':'チケット制度は廃止済みです。'):row.draw==='paused'&&row.reason==='manual'?'開発者による一時停止中です。':!row.pool?'排出対象・配分条件が成立していません。':row.draw==='paused'?(row.reason==='manual'?'開発者による一時停止中です。':'一時停止中です。開発者による再開が必要です。'):'抽選条件成立。本人の排出資格・残高を抽選時に確認します。');
  add('tickets','チケット新規獲得',row.program==='active'?'configured':'stopped',row.program==='active'?'制度稼働中。本人の排出資格等を付与時に確認します。':row.program==='inactive'?'制度未開始。':'制度廃止済み。');
  try{const p=await first(db,"SELECT COUNT(*) AS total,COALESCE(SUM(rarity='N'),0) AS n,COALESCE(SUM(rarity='R'),0) AS r,COALESCE(SUM(rarity='SR'),0) AS sr,COALESCE(SUM(rarity='UR'),0) AS ur,COALESCE(SUM(rarity='LR'),0) AS lr,COALESCE(SUM(CASE WHEN rarity='LR' THEN weight ELSE 0 END),0) AS weight FROM ("+mySmashPoolQuery+")");
   if(![p.total,p.n,p.r,p.sr,p.ur,p.lr].every(count)||p.total!==p.n+p.r+p.sr+p.ur+p.lr)throw Error();
   add('pool','排出カード・配分条件',row.pool?'configured':'warning','N '+p.n+' / R '+p.r+' / SR '+p.sr+' / UR '+p.ur+' / LR '+p.lr+'。LR内配分合計 '+(Number.isFinite(p.weight)?p.weight:'不明')+'。'+(row.pool?'既存抽選条件成立。':'既存抽選条件不成立。'));
  }catch{add('pool','排出カード・配分条件','unknown','排出対象数を確認できません。');}
  if(features.smashManaged)try{
   const p=await first(db,"SELECT COUNT(*) AS n,COALESCE(SUM(CASE WHEN a.sha256 IS NOT NULL THEN 1 ELSE 0 END),0) AS uploaded FROM app_smash_cards c JOIN app_smash_managed_card_content a USING(card_id) WHERE c.enabled=1");
   if(!count(p.n)||!count(p.uploaded)||p.uploaded>p.n)throw Error();
   add('images','管理カードの登録画像','configured','有効な管理カード '+p.n+'枚、個別画像登録 '+p.uploaded+'枚。未登録はサンプル・固定画像を使用する場合があります。実画像の表示は未確認です。');
  }catch{add('images','管理カードの登録画像','unknown','画像登録状況を確認できません。');}
  if(features.smashPublic&&features.smashManaged)try{
   const p=await first(db,'SELECT COUNT(*) AS n,COALESCE(SUM(sr),0) AS sr,COALESCE(SUM(ur),0) AS ur,COALESCE(SUM(reward),0) AS reward FROM ('+autoMemberPendingSql+')',now.toISOString());
   if(![p.n,p.sr,p.ur,p.reward].every(count)||p.n>1000)throw Error();
   add('cardInit','会員カード・初回チケット補完',p.n?'warning':'configured','補完対象 '+p.n+'名（SR '+p.sr+'、UR '+p.ur+'、初回チケット '+p.reward+'）。補完は既存の承認済み操作でのみ実施。');
  }catch{add('cardInit','会員カード・初回チケット補完','unknown','補完対象を確認できません。');}
 }catch{add('gacha','ガチャ','unknown','ガチャ稼働状態を確認できません。');add('tickets','チケット新規獲得','unknown','チケット制度を確認できません。');}
 configured('cards','排出カード管理',features.smash&&features.smashStore&&features.smashWrites&&features.smashManaged);
 configured('samples','サンプルイラスト管理',features.smash&&features.smashStore&&features.smashWrites&&features.smashSamples);
 add('rejoin','退会者の再加入','excluded','復元は行いません。新規利用申請・新規会員登録となります。');
 return {checkedAt:now.toISOString(),items};
}
