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
  gacha_stopped:['STOPPED','ガチャ停止中','現在ガチャが停止中、または再開条件を満たしていません。更新して稼働状況を確認してください。'],
  insufficient_tickets:['TICKETS','チケット不足','ガチャに必要なチケットが不足しています。更新して残数を確認してください。'],
  conflict:['CONFLICT','操作条件を確認できません','対象の状態または保存条件が変わった可能性があります。更新しても解消しない場合は管理者に連絡してください。'],
  VERSION_CONFLICT:['CONFLICT','更新条件エラー','他の操作で内容が変わった可能性があります。更新してください。'],
  setup_incomplete:['SETUP','初期設定エラー','管理者に連絡してください。'],
  authentication_state_changed:['SESSION','セッション確認エラー','LINEから開き直してください。'],
  FINANCE_PENDING_UNKNOWN:['FINANCE-PENDING','会計操作の保存結果不明','領収書とは別の会計操作が未確認です。再登録せず、運用管理の領収書管理で端末の記録を確認してください。'],
  FINANCE_PENDING_INVALID:['FINANCE-INVALID','端末の会計操作記録エラー','端末の会計操作記録を判定できません。データを消去せず管理者に連絡してください。'],
  D1_OPERATION_UNKNOWN:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。確認できない場合は管理者に連絡してください。'],
  result_unknown:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。'],
  OPERATION_UNKNOWN:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。'],
  OPERATION_UNCONFIRMED:['UNKNOWN','保存結果不明エラー','再送せず「更新」で結果を確認してください。'],
  APPLIED_REFRESH_FAILED:['REFRESH','保存後読込エラー','保存済みの可能性があります。再送せず更新してください。'],
  RECEIPT_SHARING:["SHARING","保存先の共有設定","領収書保存先の共有設定を確認してください。"],
  RECEIPT_TARGET:["TARGET","保存先の確認","領収書保存先を確認できません。"],
  RECEIPT_PERMISSION:["PERMISSION","保存先の権限","領収書保存先への必要なアクセス権限がありません。"],
  RECEIPT_CHECK:["CHECK","保存先の確認","領収書保存先の確認に失敗しました。"],
  RECEIPT_OPTIONAL_RESERVATION:["RESERVATION","保存準備の確認","領収書の保存準備を確認できませんでした。収支表を更新してください。"],
  RECEIPT_OPTIONAL_EXPIRED:["EXPIRED","保存処理の時間超過","領収書の処理期限を超えました。収支表を更新してください。"],
  RECEIPT_OPTIONAL_STORE:["STORE","保存処理の確認","領収書ファイルの保存処理を確認できませんでした。管理者に連絡してください。"],
  RECEIPT_OPTIONAL_VERIFY:["VERIFY","ファイルの確認","保存した領収書ファイルを確認できませんでした。管理者に連絡してください。"],
  RECEIPT_OPTIONAL_ACK:["ACK","添付結果の確認","領収書の添付結果を確認できません。再送せず収支表を更新してください。"],
  RECEIPT_OPTIONAL_RESPONSE:["RESPONSE","通信結果の確認","領収書の処理結果を確認できませんでした。再送せず収支表を更新してください。"],
  RECEIPT_OPTIONAL_FINANCE:["FINANCE","会計処理の確認","会計操作の確認が必要なため、領収書の添付を中止しました。"],
  RECEIPT_OPTIONAL_FILE:["FILE","ファイルの確認","選択した領収書ファイルを読み込めませんでした。"],
  RECEIPT_OPTIONAL_ROW:["ROW","添付先の確認","領収書を添付する収支行を確認できませんでした。収支表を更新してください。"],
  RECEIPT_PREFLIGHT_STOP:['PREFLIGHT','領収書の保存前確認エラー','今回の領収書保存は開始していません。保存先または未確定の領収書を確認してください。'],
  RECEIPT_CLOSED_UNKNOWN:['CLOSED-UNKNOWN','復旧処理終了','保存結果不明のまま復旧処理を終了しました。元の操作は再送せず、更新して収支と領収書の状態を確認してください。'],
  RECEIPT_NOT_SAVED:['NOT-SAVED','領収書未保存確定','領収書は保存されていません。保存先を確認してから再登録できます。'],
  RECEIPT_AFTER_LEDGER_TARGET:['PARTIAL','収支保存済み・領収書未確認','収支は保存済みですが領収書の登録先を確認できません。収支を再登録せず収支表を更新してください。'],
  RECEIPT_AFTER_LEDGER_UNKNOWN:['PARTIAL','収支保存済み・領収書結果不明','収支は保存済みですが領収書の保存結果が不明です。収支・領収書を再登録せず更新で確認してください。'],
  RECEIPT_AFTER_LEDGER_FAILED:['PARTIAL','収支保存済み・領収書添付不可','収支は保存済みですが領収書の添付が拒否されました。収支を再登録せず、収支表を更新してから対象行の修正で添付してください。'],
  pin_locked:['PIN','認証試行制限','認証の試行回数が上限に達しました。時間をおいて再確認してください。'],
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
  LEDGER_RECEIPT_PENDING:['RECEIPT-PENDING','領収書の未確定記録による収支変更停止','この操作は未確定領収書のある収支行またはその残高に影響するため、収支の保存を開始していません。領収書管理で照合してください。'],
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
  MATCH_ALREADY_CREATED:['CREATED','対戦表作成済みエラー','対戦表は既に作成されています。更新して確認してください。'],
  MATCH_DATA_UNVERIFIED:['DATA','対戦表情報確認エラー','保存済みの対戦表または共有情報の整合性を確認できません。管理者に連絡してください。'],
  MATCH_CAPACITY:['CAPACITY','対戦表保存上限','対戦表の保存可能な容量を超えています。管理者に連絡してください。'],
  MATCH_SHARE_LIMIT:['LIMIT','共有リンク発行上限','同じ日程の共有リンクを1時間以内に10回発行しています。時間をおいてください。'],
  MATCH_SHARE_EXPIRED:['EXPIRED','共有リンク無効','共有リンクは失効または期限切れです。更新して確認してください。'],
  MATCH_RESTORE_ROSTER:['ROSTER','対戦表復旧条件エラー','削除時と現在の参加者情報が一致しないため復旧できません。'],
  MATCH_RESTORE_EXISTING:['EXISTS','対戦表復旧条件エラー','既存の対戦表または試合履歴があるため復旧できません。'],
  MATCH_RESTORE_UNAVAILABLE:['RESTORE','対戦表復旧対象外','この履歴の復旧条件を満たしていません。削除履歴を更新して確認してください。']
 });
 const businessReasons=Object.freeze({"MANUAL_LINE_ID":["LINE-ID","LINEユーザーID入力エラー","Uで始まる33文字のLINEユーザーIDを入力してください。友だち検索用IDは登録できません。"],"MANUAL_IDENTITY":["IDENTITY","本人照合未確認","移行先と同じLINEプロバイダーの本人ID・氏名を照合し、確認欄にチェックしてください。"],"MANUAL_MEMBER_EXISTS":["DUPLICATE","利用者登録済み","このLINEユーザーIDは既に登録されています。利用者一覧を確認してください。"],"MANUAL_REQUEST_EXISTS":["REQUEST","利用申請履歴あり","このLINEユーザーIDには利用申請履歴があります。利用申請一覧を確認してください。"],"VISITOR_NAME":["NAME","ビジター氏名入力エラー","氏名を60文字以内で正しく入力してください。"],"VISITOR_KANA":["KANA","ビジター氏名カナ入力エラー","氏名カナを入力する場合はカタカナで入力してください。"],"PARTICIPATION_MEMO":["MEMO","備考入力エラー","備考は改行などの制御文字を含めず200文字以内で入力してください。"],"VISITOR_CONTACT":["CONTACT","連絡事項入力エラー","連絡事項を500文字以内で入力してください。"],"NOTICE_GROUP_NAME":["NAME","配信グループ名入力エラー","グループ名を100文字以内で正しく入力してください。"],"SMASH_CARD_CHANGED":["CARD","カード状態変更","カードの状態または編集対象が変わりました。更新して選び直してください。"],"SMASH_REWARDS_PENDING":["REWARD","チケット実績確認中","チケット実績の処理が終わっていません。更新して確認してください。"],"SMASH_STATE_CHANGED":["STATE","カード状態変更","カードの停止状態が変更されています。更新してください。"],"SMASH_PROGRAM_STATE":["PROGRAM","チケット制度の状態エラー","現在のチケット制度の状態ではこの操作はできません。管理設定を更新してください。"],"SMASH_REFRESH_CONDITIONS":["CATALOG","カード刷新条件エラー","ガチャ停止・旧カタログ・管理カードの条件を満たしていないか設定が変更されています。管理設定を更新してください。"],"FINANCE_CONFIRMED":["LOCK","収支確定済み","この収支は確定済みのため、この操作はできません。必要な場合は管理者に確定解除を相談してください。"],"FINANCE_STATE":["LEDGER","収支情報の確認が必要","日程と収支の対応関係を確認できません。操作せず管理者に連絡してください。"],"ARCHIVE_IN_PROGRESS":["ARCHIVE","対戦表の処理中","対戦表の削除・保存処理が完了していません。更新しても解消しない場合は管理者に連絡してください。"],"VERSION_CHANGED":["VERSION","更新競合","別の操作で内容が変更されたか、対象の版が一致しません。更新して最新の内容を確認してください。"],"OPERATION_MISMATCH":["OPERATION","操作照合エラー","前回と操作内容が一致しません。再送せず、更新して保存結果を確認してください。"],"UNDECIDED_TODAY":["DATE","未定を選択できません","開催日当日は未定を選べません。参加または欠席を選択してください。"],"PARTICIPANT_STATE":["ROSTER","参加者・集金情報の不整合","申請・参加者・集金の記録が一致しません。管理者に連絡してください。"],"PAID_CATEGORY":["PAID","集金済みの参加区分","集金済みのため参加区分を変更できません。当番担当に相談してください。"],"DUTY_CATEGORY":["DUTY","参加区分の権限不足","当番担当区分への変更・解除には当番担当または管理者の権限が必要です。"],"PARTICIPANT_PAID_DELETE":["CONFLICT","集金済みの回答は削除できません","当番担当の集金状況を確認してください。"],"VISITOR_DELETE_ROUTE":["ROUTE","ビジターの削除不可","参加者一覧からビジターを削除できません。ビジター管理で審査・却下してください。"],"VISITOR_STATE":["STATE","ビジター申請状態の変更","申請が既に処理されたか、この状態では操作できません。更新して審査状態を確認してください。"],"PAST_PRACTICE":["DATE","開催日経過","開催日を過ぎたため、申請の追加・修正・取消はできません。"],"SCHEDULE_DUPLICATE":["DUPLICATE","日程重複","同じ開催日の日程が既に登録されているか、登録対象が既に使用されています。日程一覧を更新してください。"],"SCHEDULE_DATE":["DATE","開催日エラー","開催日は正しい日付で、本日以降を指定してください。"],"SCHEDULE_TEXT":["TEXT","開催場所・備考エラー","開催場所は必須・100文字以内、備考は200文字以内です。"],"SCHEDULE_TIME":["TIME","開催時間エラー","終了時刻を開始時刻より後にし、時間区分を2・3・4時間から選択してください。"],"SCHEDULE_ALREADY_PUBLISHED":["PUBLISHED","日程確定済み","この日程は既に受付確定済みです。日程一覧を更新してください。"],"SCHEDULE_EDIT_CONDITIONS":["EDIT","日程修正条件エラー","未確定・本日以降の日程のみ修正できます。同じ開催日の登録、関連データ、最新の状態を確認してください。"],"SCHEDULE_DELETE_LOCKED":["LOCK","日程削除不可","確定済み収支または保護対象の収支があるため削除できません。管理者に相談してください。"],"MEMBER_NAME":["NAME","氏名入力エラー","氏名を30文字以内で正しく入力してください。"],"MEMBER_KANA":["KANA","氏名カナ入力エラー","氏名カナを全角カタカナで60文字以内で入力してください。"],"MEMBER_KANA_OPTIONAL":["KANA","氏名カナ入力エラー","カナを入力する場合は全角カタカナで60文字以内にしてください。"],"MEMBER_REQUEST_STATE":["STATE","利用申請状態エラー","承認待ちの利用申請のみ審査できます。更新して申請状態を確認してください。"],"MEMBER_DEVELOPER_PROTECTED":["PROTECTED","開発者保護","開発者の権限変更・退会は利用者管理から実行できません。"],"MEMBER_SELF_ROLE":["SELF","自身の権限変更不可","利用者管理から自分の権限を変更することはできません。"],"MEMBER_WITHDRAW_PROTECTED":["PROTECTED","退会条件エラー","自身または管理者を退会させることはできません。"],"RECEIPT_ROW":["ROW","領収書添付対象エラー","領収書を添付できる練習日収支または立替精算行を確認してください。"],"NOTICE_GROUP_MISSING":["GROUP","配信先未登録","配信グループを登録してからグループ通知を有効にしてください。"],"TOURNAMENT_DUPLICATE":["DUPLICATE","大会実績重複","同じ開催日・大会名称の実績が既にあります。"],"TOURNAMENT_STALE":["VERSION","大会実績更新競合","更新して最新の大会実績を確認してください。"],"TOURNAMENT_CANCELLED":["CANCEL","大会実績操作取消済み","この保存操作は取り消されています。更新してください。"],"TOURNAMENT_MEMBER_CHANGED":["MEMBER","当番担当者変更","選択した利用者の状態が変わりました。更新して選択し直してください。"]});
 const groups=Object.freeze({ledger:['FIN','全体収支'],payment:['PAY','集金'],category:['PAY','参加区分'],adjustment:['PAY','当日補正'],expense:['PAY','支出'],cash:['CASH','現金確認'],receipt:['REC','領収書'],schedule:['SCH','練習日程'],attendance:['ATT','参加連絡'],participant:['PT','参加者管理'],visitor:['VIS','ビジター'],member:['MEM','会員管理'],match:['MATCH','対戦表'],overview:['HOME','集金管理'],'my-smash':['SMASH','マイ☆スマッシュ'],notification:['NOTICE','LINE通知'],tournament:['TOURNAMENT','大会当番実績'],developer:['DEV','開発者'],auth:['AUTH','LINE本人認証'],session:['AUTH','LINE本人認証']});
 const actions=Object.freeze({add:'ADD',edit:'EDIT',delete:'DELETE',confirm:'CONFIRM',unlock:'UNLOCK'});
 const scopes=Object.freeze({MANAGEMENT:['UI','運用管理'],MATCH:['MATCH','対戦表'],REGISTRATION:['REG','利用申請'],ATTENDANCE:['ATT','参加連絡']});
 const own=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
 function details(e,scope='MANAGEMENT'){
  const path=typeof e?.apiPath==='string'?/^\/api\/([a-z-]+)(?:\/[a-z/-]+)?$/.exec(e.apiPath):null;
  const g=path&&own(groups,path[1])?groups[path[1]]:own(scopes,scope)?scopes[scope]:scopes.MANAGEMENT;
  const action=path?.[1]==='ledger'&&own(actions,e?.apiAction)?'-'+actions[e.apiAction]:'';
  const special=e?.code==='RECEIPT_PREFLIGHT_STOP'&&e?.detail==='RECEIPT_PENDING'?['RECEIPT-PENDING','領収書の確認が必要','今回の保存は開始していません。対象行の未確定領収書を管理者が照合してください。']:['invalid_input','conflict','forbidden'].includes(e?.code)&&own(businessReasons,e?.detail)?businessReasons[e.detail]:['PAY','HOME','CASH'].includes(g[0])&&own(collection,e?.detail)&&['invalid_input','conflict'].includes(e.code)?collection[e.detail]:g[0]==='FIN'&&own(ledger,e?.detail)&&['invalid_input','conflict'].includes(e.code)?ledger[e.detail]:g[0]==='MATCH'&&own(match,e?.detail)&&['invalid_input','conflict'].includes(e.code)?match[e.detail]:g[0]==='MATCH'&&own(match,e?.code)?match[e.code]:null;
  const status=Number(e?.status),raw=String(e?.message||'');
  const fallback=status===400?categories.invalid_input:status===401?categories.unauthorized:status===403?categories.forbidden:status===404?categories.not_found:status===409?categories.conflict:status>=500?categories.unavailable:/Failed to fetch|NetworkError|Load failed|fetch failed|通信に失敗|ネットワーク/i.test(raw)?categories.NETWORK_ERROR:e?.name==='TimeoutError'||e?.name==='AbortError'?categories.REQUEST_TIMEOUT:['GENERAL','処理エラー','操作を完了できませんでした。管理者に連絡してください。'];
  const row=e?.appliedButRefreshFailed===true?categories.APPLIED_REFRESH_FAILED:special||(own(categories,e?.code)?categories[e.code]:fallback);
  const code='ZS-'+g[0]+action+'-'+row[0];
  const title=special||String(e?.code||'').startsWith('RECEIPT_AFTER_LEDGER_')?row[1]:g[1]+'：'+row[1]; // code remains internal only
  return {title,message:row[2],code};
 }
 // A rejected HTTP response may explain a business condition, but never
 // clears a pending operation journal. Transport/receipt failures remain unknown.
 function rejectedMessage(e){return [400,401,403,404,409].includes(e?.status)&&own(categories,e?.code)?details(e).message:'';}
 w.SMD1Errors=Object.freeze({details,rejectedMessage});
})(window);
