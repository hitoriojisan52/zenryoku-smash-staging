/* Dedicated D1 UI error taxonomy. No raw upstream values, stack or IDs. */
(function(w){
 'use strict';
 const categories=Object.freeze({
  MATCH_COURTS_REQUIRED:['COURTS','コート選択エラー','使用するコートを1つ以上選択してください。'],
  invalid_input:['INPUT','入力内容エラー','入力内容を確認してください。'],
  unauthorized:['AUTH','LINE本人認証エラー','LINEから開き直してください。'],
  LINE_TOKEN_INVALID:['AUTH','LINE本人認証エラー','LINEから開き直してください。'],
  forbidden:['PERMISSION','操作権限エラー','利用権限を確認してください。'],
  forbidden_csrf:['SESSION','セッション確認エラー','LINEから開き直してください。'],
  forbidden_origin:['ORIGIN','接続元エラー','LINEの正規のメニューから開き直してください。'],
  GUEST_LINK_INVALID:['LINK','閲覧リンクエラー','閲覧リンクが無効です。担当者から新しいQRをご案内ください。'],
  not_found:['NOT-FOUND','対象データなしエラー','更新して対象データを確認してください。'],
  conflict:['CONFLICT','更新条件エラー','最新の内容と操作条件を確認してください。'],
  VERSION_CONFLICT:['CONFLICT','更新条件エラー','他の操作で内容が変わった可能性があります。更新してください。'],
  setup_incomplete:['SETUP','初期設定エラー','管理者に連絡してください。'],
  authentication_state_changed:['SESSION','セッション確認エラー','LINEから開き直してください。'],
  D1_OPERATION_UNKNOWN:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。確認できない場合は管理者に連絡してください。'],
  result_unknown:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。'],
  OPERATION_UNKNOWN:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。'],
  OPERATION_UNCONFIRMED:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。'],
  APPLIED_REFRESH_FAILED:['REFRESH','保存後読込エラー','保存済みの可能性があります。再送せず更新してください。'],
  REQUEST_TIMEOUT:['TIMEOUT','通信タイムアウトエラー','更新して最新の状態を確認してください。'],
  NETWORK_ERROR:['NETWORK','通信エラー','通信状態を確認し、更新してください。'],
  LINE_VERIFY_CONNECT_FAILED:['NETWORK','認証通信エラー','LINEから開き直してください。'],
  unavailable:['SERVER','サーバー処理エラー','管理者に連絡してください。保存操作の場合は再送せず更新してください。'],
  D1_READ_INVALID:['READ','データ取得エラー','更新して取得結果を確認してください。'],
  D1_UNSUPPORTED:['UNAVAILABLE','利用条件エラー','利用権限または機能の提供状況を確認してください。'],
  json_required:['INPUT','通信形式エラー','画面を開き直してください。'],
  method_not_allowed:['METHOD','操作経路エラー','画面を開き直してください。']
 });
 const ledger=Object.freeze({
  LEDGER_FIELDS:['FIELDS','収支入力形式エラー','収支の入力項目を確認してください。'],
  LEDGER_DATE_FORMAT:['DATE','収支日付エラー','日付を正しく入力してください。'],
  LEDGER_DATE_FUTURE:['FUTURE','収支日付エラー（未来日）','未来日の収支は登録・変更できません。日本時間の本日以前を指定してください。'],
  LEDGER_LABEL:['LABEL','収支費目エラー','費目名・立替者の入力内容を確認してください。'],
  LEDGER_AMOUNT:['AMOUNT','収支金額エラー','集金額または支出額を1円以上の整数で入力してください。'],
  LEDGER_KIND:['KIND','収支区分エラー','登録区分を確認してください。'],
  LEDGER_ID:['ID','収支識別エラー','画面を開き直して管理者に連絡してください。'],
  LEDGER_VERSION:['VERSION','収支更新競合エラー','更新して最新の収支行を確認してください。'],
  LEDGER_OPENING_DATE:['OPENING','開始残高日付エラー','開始残高より前の日付は登録できません。'],
  LEDGER_CONFIRMED_BALANCE:['BALANCE','確定残高保護エラー','確定済み収支の残金が変わるため操作できません。管理者に連絡してください。'],
  LEDGER_CONFIRM_ORDER:['ORDER','収支確定順序エラー','先行する未確定の収支があります。確定順序を確認してください。'],
  LEDGER_UNLOCK_ORDER:['UNLOCK','収支確定解除順序エラー','後続の確定済み収支があります。解除順序を確認してください。'],
  LEDGER_LOCKED:['LOCK','収支確定済みエラー','確定済みまたは保護対象の収支は変更できません。'],
  LEDGER_STATE:['STATE','収支整合性エラー','最新の収支を確認して管理者に連絡してください。']
 });
 const collection=Object.freeze({
  COLLECTION_FUTURE:['DATE','集金：開催日前エラー','開催日当日以降に集金操作を行ってください。'],
  COLLECTION_PRIOR:['ORDER','集金：先行日程未確定エラー','前の練習日の収支を確認してください。'],
  COLLECTION_CONFIRMED:['LOCK','集金：収支確定済みエラー','この日程の収支は確定済みです。'],
  COLLECTION_VERSION:['VERSION','集金：更新競合エラー','他の操作で内容が変わりました。「更新」で最新の状態を確認してください。'],
  COLLECTION_AMOUNT:['AMOUNT','集金：金額条件エラー','集金額と当日補正の合計がマイナスになるため操作できません。金額を確認してください。'],
  COLLECTION_LEDGER:['LEDGER','集金：帳簿整合性エラー','帳簿の整合性または更新条件を確認できません。再操作せず管理者に連絡してください。'],
  COLLECTION_OPERATION:['OPERATION','集金：操作照合エラー','操作の内容が一致しません。再操作せず更新してください。'],
  COLLECTION_ROSTER:['ROSTER','集金：参加者情報エラー','参加者・集金記録に不整合があります。更新しても解消しない場合は管理者に連絡してください。']
 });
 const match=Object.freeze({
  MATCH_INVALID_ROSTER:['ROSTER','参加者情報エラー','参加者情報に不整合があります。更新しても解消しない場合は管理者に連絡してください。'],
  MATCH_INVALID_COURTS:['COURTS','コート設定エラー','使用コートは1～4面の範囲で、重複なく1つ以上選択してください。'],
  MATCH_INVALID_GROUP:['GROUP','固定ペア・トリオ設定エラー','異なる2～3名を選択してください。既に他の固定グループに所属している参加者は重複して登録できません。'],
  MATCH_INVALID_LOOKAHEAD:['LOOKAHEAD','先行生成数エラー','先行生成数は1～10の整数で指定してください。'],
  MATCH_GROUP_INFEASIBLE:['GROUP-FEASIBILITY','固定ペア・トリオ成立条件エラー','この固定ペア・トリオを追加すると対戦可能な2チームを構成できません。参加者の組み合わせを見直してください。設定は変更していません。'],
  MATCH_NO_FEASIBLE_MATCH:['FEASIBILITY','対戦表生成条件エラー','対戦可能な2チームを構成できません。参加可能人数・除外状態・固定ペア・トリオ・使用コートを確認してください。対戦表は変更していません。'],
  MATCH_NO_NEXT_ROUND:['NEXT','次の試合なしエラー','次の試合がありません。参加状態と設定を確認して対戦表を再生成してください。'],
  MATCH_LINEUP_PARTICIPANT:['LINEUP-PARTICIPANT','試合開始条件エラー','除外・欠席中の参加者が予定試合に含まれています。参加状態を戻すか、対戦表を再生成してください。'],
  MATCH_LINEUP_COURT:['LINEUP-COURT','試合開始条件エラー','使用停止中のコートが予定試合に含まれています。コート設定を戻すか、対戦表を再生成してください。'],
  MATCH_LINEUP_GROUP:['LINEUP-GROUP','試合開始条件エラー','固定ペア・トリオの現在の設定と予定試合の組み合わせが一致しません。設定を戻すか、対戦表を再生成してください。'],
  MATCH_LINEUP_DUPLICATE:['LINEUP-DUPLICATE','試合開始条件エラー','同じ参加者が複数のチームに割り当てられています。対戦表を再生成してください。'],
  MATCH_INVALID_LINEUP:['LINEUP','試合開始条件エラー','予定試合と現在の参加状態・コート・固定ペア・トリオ設定が一致しません。設定を戻すか、対戦表を再生成してください。'],
  MATCH_INVALID_STATE:['STATE','試合進行状態エラー','現在の試合進行状態ではこの操作を実行できません。更新して状態を確認してください。'],
  MATCH_VERSION_CONFLICT:['VERSION','対戦表更新競合エラー','別の操作で対戦表または設定が更新されました。更新して最新の状態を確認してください。'],
  MATCH_UNDO_NOT_ALLOWED:['UNDO','前に戻る操作エラー','戻せる操作がないか、対象が変わっています。更新して確認してください。'],
  MATCH_OP_ID_REUSE:['OPERATION','操作照合エラー','同じ操作の内容が一致しません。再操作せず更新して確認してください。'],
  MATCH_BAD_REQUEST:['INPUT','対戦表入力エラー','選択内容を確認してください。'],
  MATCH_NOT_FOUND:['NOT-FOUND','参加者情報なしエラー','対象の参加者が見つかりません。更新してください。'],
  MATCH_NOT_CREATED:['NOT-CREATED','対戦表未作成エラー','対戦表を作成してから設定してください。'],
  MATCH_ALREADY_CREATED:['CREATED','対戦表作成済みエラー','対戦表は既に作成されています。更新して確認してください。']
 });
 const groups=Object.freeze({ledger:['FIN','全体収支'],payment:['PAY','集金'],category:['PAY','参加区分'],adjustment:['PAY','当日補正'],expense:['PAY','支出'],cash:['CASH','現金確認'],receipt:['REC','領収書'],schedule:['SCH','練習日程'],attendance:['ATT','参加連絡'],participant:['PT','参加者管理'],visitor:['VIS','ビジター'],member:['MEM','会員管理'],match:['MATCH','対戦表'],overview:['HOME','集金管理'],auth:['AUTH','LINE本人認証'],session:['AUTH','LINE本人認証']});
 const actions=Object.freeze({add:'ADD',edit:'EDIT',delete:'DELETE',confirm:'CONFIRM',unlock:'UNLOCK'});
 const scopes=Object.freeze({MANAGEMENT:['UI','運用管理'],MATCH:['MATCH','対戦表'],REGISTRATION:['REG','利用申請'],ATTENDANCE:['ATT','参加連絡']});
 const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
 function details(e,scope='MANAGEMENT'){
  const path=typeof e?.apiPath==='string'?/^\/api\/([a-z]+)(?:\/[a-z/-]+)?$/.exec(e.apiPath):null;
  const g=path&&own(groups,path[1])?groups[path[1]]:own(scopes,scope)?scopes[scope]:scopes.MANAGEMENT;
  const action=path?.[1]==='ledger'&&own(actions,e?.apiAction)?'-'+actions[e.apiAction]:'';
  const special=['PAY','HOME','CASH'].includes(g[0])&&own(collection,e?.detail)&&['invalid_input','conflict'].includes(e.code)?collection[e.detail]:g[0]==='FIN'&&own(ledger,e?.detail)&&['invalid_input','conflict'].includes(e.code)?ledger[e.detail]:g[0]==='MATCH'&&own(match,e?.detail)&&['invalid_input','conflict'].includes(e.code)?match[e.detail]:g[0]==='MATCH'&&own(match,e?.code)?match[e.code]:null;
  const status=Number(e?.status),raw=String(e?.message||'');
  const fallback=status===400?categories.invalid_input:status===401?categories.unauthorized:status===403?categories.forbidden:status===404?categories.not_found:status===409?categories.conflict:status>=500?categories.unavailable:/Failed to fetch|NetworkError|Load failed|fetch failed|通信に失敗|ネットワーク/i.test(raw)?categories.NETWORK_ERROR:e?.name==='TimeoutError'||e?.name==='AbortError'?categories.REQUEST_TIMEOUT:['GENERAL','処理エラー','操作を完了できませんでした。管理者に連絡してください。'];
  const row=special||(own(categories,e?.code)?categories[e.code]:fallback);
  const code='ZS-'+g[0]+action+'-'+row[0];
  const title=special?row[1]:g[1]+'：'+row[1]; // code remains internal only
  return {title,message:row[2],code};
 }
 w.SMD1Errors=Object.freeze({details});
})(window);
