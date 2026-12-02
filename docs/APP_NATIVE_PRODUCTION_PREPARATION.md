# 本番専用構成の準備（オフライン限定、2026-12-01）

承認: [#517 ユーザー実機4/4・構築準備](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7313803413)。CP95再利用。実環境作成/設定/反映/本人登録/実データ/切替は未承認。

- `scripts/app-native-production-target.cjs` は非秘密の対象識別情報だけを受け取る純粋な準備モジュール。実環境から確認した保護対象一覧と本番のAccount/DB UUID/Origin/LINE Login・Messaging/Full・Tall LIFF/領収書GAS・Driveの重複を拒否し、既存2 LINEチャネルを保護する。実在のIDを確認したわけではない。未取得や未照合の一覧は合格と扱わない。設定名は候補であり資源作成なし。
- 同一mainからWorker HTTP/Cronの完全一致origin/専用marker・専用revision、2 client transportのorigin、marker SQLを厳密な置換点で生成する。stage用の固定ガードと既存ソースは変更しない。変更点に不一致があれば生成拒否。stageの1000円/架空管理者初期化関数を本番候補から除去。既定exportは全fetch 503、scheduled拒否、候補の内部handlerもexportしない。大会関連の過去結果照会を含む公開を止める。本番大会機能は休止。これは配備可能な完成版ではない。候補は実サービスで使用禁止。
- `node tests/check-app-native-production-target.cjs`：架空manifest・実ソースから対象衝突/不正origin/旧LINE/欠測/ソース変更/初期条件/HTTPとCron閉鎖を検証する。既存stageテストの置換ではない。
- 空DB候補は既存の実SQLを順に適用し、本番marker、通常業務の表/trigger一覧、符号付き集金migration、外部キー、整合性、業務行0、非個人初期設定のみを架空SQLiteで照合する。大会entry schemaと旧カードcatalog seedは含めない（採用済みN/R更新・本番公開状態は別判定）。既存オフラインCIで実行し、実環境には接続しない。
- 本番初期化候補: 生成BFFも本番origin・revision・Login channel完全一致を要求。setup mode未指定は拒否、activeのみ既存OIDC本人/CSRF/単回登録・明示0円、recoveryは本人の読取照会のみ。実SQL・mock LINEで拒否/登録/結果不明を検証。既定Worker exportは閉鎖のまま。
- 次: 初期化候補CI確認・初期化専用Worker公開経路、非個人カタログ、LINE/LIFF・GAS/Driveの本番接続、検証専用権限や通知の境界、既存全導線/復旧、独立GitHub Environmentの明示承認・最新SHA・排他・無料枠と対象の実メタデータ照合を実装する。実本番を承認するまでは配備workflowを追加/起動しない。検証用資源への配備は#745 QUOTA_GUARD維持。

## 2026-12-02 空資源の構築承認と安全再開

- #517 comment-7314791237 は独立本番アカウントの空Worker/D1作成・GitHub連携準備に限る。実DDL、実初期登録、配備・公開、LINE、費用追加は対象外。#789 comment-7315694150 即時適用。CP98から再開。既存main/旧環境変更なし。#745の共有枠停止を維持。
- 公式Worker管理API（Beta）で未配備Workerを作成し、workers.dev / previewをfalse指定。D1は名称だけの新規作成。実APIの可用性は未検証。アカウントのWorker/D1全件一覧を欠測なしで照合し、どちらか既存ならinspectのみ。POSTの応答不明時は停止し再送しない。SQL、コード配備、既存資源変更、課金APIは実行しない。作成成功時も実DB空状態は後続の別途許可済み読取確認が必要。
- Environment: app-native-business-production（main限定。既存Environmentは変更しない）。Secrets: ZS_APP_PROD_ACCOUNT_ID、ZS_APP_PROD_BOOTSTRAP_TOKEN（団体アカウント限定、Workers Scripts Edit + D1 Edit、短期の空資源作成用。後続はWorker個別権限へ移し期限切れ/失効）。Variables: ZS_APP_PROD_FREE_CONFIRMED=true、ZS_APP_PROD_SCOPE_CONFIRMED=true（本人確認後のみ）。値をチャット/公開記録に貼らない。無料プラン実確認、アカウントの一致、既存資源なしを本人と照合する。
- manual-only workflow候補はmainに統合しCI成功、Environment設定と対象確認後のみ利用可。初回はinspect、既存/欠測/結果不明なしを照合してcreateを一度だけ。main SHA照合、再実行拒否、排他、公開なし。実稼働・実スキーマは別承認。既存ステージへの配備はQUOTA_GUARD維持。

## 2026-12-02 本番ブランドURL（ユーザー承認済み）

- #517 comment-7317170293：利用者向け本番リンクに個人名を含めない。当初候補 `https://app.zensuma.workers.dev`（後続で廃止）（取得可否未確認）。現行同一origin Workerを採用し、本番GitHub Pages組織新設・独自ドメイン購入は不要。既存リポジトリ/Pages/検証環境は維持。D1名は従来どおり。旧本番候補originは使用しない。
- 公式 https://developers.cloudflare.com/api/resources/workers/subresources/subdomains/methods/get/ と update/ のGET/PUTを既存bootstrap tokenで利用。新規団体アカウントのWorker/D1全件0・最新main・個別承認を確認した場合だけ、指定subdomainが異なれば1回PUTし、結果とGET一致を確認する。欠測・取得不可・結果不明は停止、他名自動取得・再送なし。当初候補Worker app（後続で廃止）の公開/previewはfalse。既存資源は変更しない。旧承認コードは拒否。実行前のinspect成功証跡 run46685497610 を保全。新しいコードで実作成の直前にも全件と対象版を再確認する。
- 本番候補のoriginは完全一致で制限し、旧URL/他ホスト/個人名のURL拒否を回帰。LINE/LIFF・QR/共有URL・領収書等の全導線は本番接続時に同一originと既存仕様を照合する。実公開、実DDL、実データ、実LINE設定は別承認。Cloudflareのworkers.devは個人・趣味用途向け（公式 https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ ）。本サークルは無料優先で採用、業務重要度が変われば別途検討。

## 2026-12-02 環境名の確定

- #517 comment-7317550142：本番Worker `zenryoku-smash-app-prd`、候補origin `https://zenryoku-smash-app-prd.zensuma.workers.dev` のみ許容。旧 app origin、stg origin、旧承認コードは拒否。作成承認コード `20261202-prd-empty-only`。D1名/Environment/Secrets/Variablesは従来どおり。サブドメイン取得可否・実作成は未確認。公開無効・既存資源変更なし。
- 検証Worker `zenryoku-smash-app-stg` への将来改名は #797 に保留。現行検証URLと既存の固定ガードは維持し、無料枠/全導線/復旧/切替承認を別途確認する。

## CP103 初回作成の安全停止と未登録分岐

- run46692312399/job142802767724 は最新main・模擬検査・空一覧（各0）成功後、初回subdomain GETで METADATA_UNAVAILABLE。BRAND_SET_INTENT/WORKER_CREATE_INTENT/D1_CREATE_INTENT なし、書込未実行。実際のHTTP status/codeは旧診断では不明。
- 公式 https://developers.cloudflare.com/workers/observability/errors/ の10007（Workerまたはworkers.dev subdomainが未登録）に限り、アカウントsubdomain GETの400/404・success=false・単独code10007を明示未登録扱いとする。作成前の全件0/承認/最新main、PUT一回、GET完全一致、再一覧の条件は維持。403/5xx/通信不明/他code/混在/PUT後の欠測は停止。診断にはmethod/operation/status/数値codeのみを出し秘密/生応答/URL/IDは出さない。旧実行は書込前停止のため新mainの初回dispatch可、未知の書込結果の再送は禁止。既存stage変更なし。

## CP104 作成結果の読取照合（再作成禁止）

- run46693414024/job142806737944: subdomain GET 404/10007、PUT成功・GET一致、BRAND_READY（確定origin）、Worker POST/GET一致・未配備/公開無効、D1 POST正常応答・形式検査成功後に最終一覧 IN​​VENTORY_INCOMPLETE。D1の再作成禁止。実SQL/公開/配備なし。Pages run46693149508成功。
- 公式一覧APIでは result_info 各項目は任意。完全性が確認できない一覧は全件数と扱わず、読取専用inspectに限り候補の個別GETを照合する。名前/ID/Worker未配備・公開無効、brand、D1 num_tables（欠測null）を確認。実SQLなし。ページの数値診断のみ公開、ID/秘密を出力しない。createの厳格条件は維持し、Actionsからcreateを除外・job条件で拒否する。確認済み対象の個別存在と全件完全性を区別する。

## CP105/106 本番構造のみ承認・適用候補

- CP105 run46694379686/job142810203960 成功、全件照合/brand/closed Worker/DB個別確認 true、D1 num_tables=0。作成禁止継続。ユーザー承認 #517 comment-7318158607 は本番D1構造と必須非個人seedのみ。
- CP106: 実ソースSQLと既存符号付き集金移行を架空SQLiteで適用し完成した59表/既存trigger/indexと許容8表の31静的seedを抽出。完成DDLを空SQLiteへ再生し完全一致・FK/整合性、再適用拒否、中途失敗rollbackを検証。実DBは単一REST batchで空前提を同一取引内で検査、業務行なし。D1公式query/batch/transactions/limits仕様準拠。既存47 GAS_ONLY、大会entry休止、実管理者/残高/日程/旧データ/catalog登録、Worker配備/公開/LINE変更なし。
- manual-only schema workflow、専用Environment、最新main、初回、共有排他、既知stageアカウント拒否、全件1/1、閉鎖WorkerとbrandとDB個別照合、実0表、実sqlite_master空確認。既存quota preflightを本番アカウントだけで実行、既存70%厳格枠・50k reads/2k writes保守予約（推定）・欠測停止。Analytics専用secretが未設定ならbootstrap tokenで試行（権限不足/NO_DATAなら停止、無断拡権なし）。結果不明時apply再実行禁止、inspectのみ。実行はユーザー手動dispatch。実D1適用未実施。

- CP106自己レビュー：REST JSONオブジェクトのキー順差を正規化して照合し、実応答のrows_read/written累積を保守予約内で検査。超過時は追加操作停止し読取復旧へ。欠測や結果不明を成功扱いしない。

## CP108/109 — 新設本番D1のAnalytics欠測・一回限り読取試験

- [CP108](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7318838854)：本番schema初回run46699289935（workflow ID437261375/run_number=1/attempt1）はoffline成功、閉鎖Worker、brand、0表確認後、NO_DATAで停止。DDL_INTENTなし、D1 queryなし。専用Analytics Secret登録済み。Pages同SHA成功。
- [個別承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7318933457)：同一workflowの次回run_number=2/attempt1限定 `probe-apply`、承認コード `20261202-prd-probe-then-schema`。既存Environment/権限・共通排他・最新main・全件/個別対象/閉鎖Worker/0表の条件を維持。Analytics実測がある場合は試験を省略。厳密なNO_DATAの場合だけ `SELECT 1 AS quota_probe` 1回、固定結果・rows_read 0〜1・rows_written=0を確認し、Analyticsを1回だけ再取得。欠測を0扱いせず、結果不明・権限拒否・予算超過・UTC日変更・版違い等はDDL前停止。実測と既存70%・保守予約・空schema・最新mainの全条件を満たす場合のみ既承認DDLを適用。再試験・旧run再実行禁止。run 2が消費済みならprobe-applyは不可。後日の通常applyは実測成立・非書込/対象状態の照合後に限る。結果不明のDDLはinspectのみ。
- 本変更は本番専用の一度限りの回復経路であり、検証や通常apply/inspectのNO_DATA停止・旧47 API GAS_ONLY・既存環境・実データ・管理者/残高・公開・配備・LINE・課金には変更なし。実行はCI/独立保存/main照合後。Cloudflare公式 https://developers.cloudflare.com/d1/observability/metrics-analytics/ （SQL到達時の集計）。

## CP111/112 — 本番構造の実照合成功と初期化限定経路の候補

- [CP111](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7319351753)：run46703211178/job142842153247 成功（2026-12-02 02:26 JST）、実集計0/0取得後、59表・162構造・31非個人seed・業務行0を照合。実852 reads/378 writes、予約内。構造再適用・probe再試験・資源再作成禁止。Worker未配備・公開なし。
- CP112オフライン候補：既存閉鎖workerを変更せず、初期設定に必要な10 path/methodの専用生成worker・BFF・画面を準備。完全一致origin/revision/Login channel/production marker、明示setupフラグ、active/recovery、既存の本人認証・CSRF・原子的初期化/監査/結果照合を再利用。生成BFFは許可済み本人のfingerprint以外のOIDC session発行・利用も拒否。通常業務、LIFF、通知、定時処理、大会、旧環境、未知flag/routeは拒否、recoveryは初期設定書込を拒否。0円を明示する本番初期設定UIを生成し、検証画面は変更しない。実SQLite・mock LINEで候補を検証。実接続/配備/公開を可能にするworkflowは未追加。
- 残：本番専用LINEチャネル・本人fingerprintの安全な取得方法とアクセス制限/認証開始の負荷対策、実接続情報・個別承認・最新SHA・無料枠・配備/閉鎖復旧ゲート、非個人カタログ。これらが成立するまで候補の配備禁止。実本人/残高登録、実LINE設定、一般公開・切替は別承認。旧47 GAS_ONLY・旧Sheets非移行・#745停止維持。

## CP113 — 本番LINE本人照合・初期化前のアクセス制限（オフライン限定）

- [ユーザー承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7319626500)：接続準備・本人照合・アクセス制限/負荷対策の設計実装検証のみ。実配備・実管理者/残高登録・既存LINE変更・公開は別承認。
- LINE Developers公式 https://developers.line.biz/ja/docs/line-login/getting-started/ 、 https://developers.line.biz/ja/docs/messaging-api/getting-user-ids/ ：本番Loginチャネル基本設定の「あなたのユーザーID」を本人が確認（Business IDと本人LINEが連携済みの場合）。Login/Messagingは本番の同一provider、既存provider・channelは再利用しない。Web app、callbackは https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/v1/auth/callback の完全一致。未確認metadataは合格としない。実IDは未取得。生ID・メールをチャット、公開Issue/PR、通常ログへ出さず、専用秘密設定に直接保存し、将来の専用配備プロセス内だけで prepareInitialIdentity を使いSHA-256へ変換する。本人のLINE認証は実配備後に必ず確認し、hash一致前にセッション発行しない。新しいID取得用公開アプリは不要。
- Cloudflare Accessの無料プランで本番Workerの本番hostnameのみ一時保護する候補（公式 https://developers.cloudflare.com/workers/configuration/cloudflare-access/ 、 https://www.cloudflare.com/ja-jp/products/access/ ）。実アカウントのプラン・設定可否未確認、有料契約・他Workerへの一括設定禁止。管理者1人のメールallowlist、短期セッション、preview無効、他ルートなし、バイパスなし。生成workerは信頼済みplatform ctx.access.getIdentity() のemail fingerprint完全一致、実行期限最大1800秒、mandatory rate binding (候補20/60秒、単一固定key) をD1/LINE通信前に確認。ヘッダ偽装、identity欠測/不一致、期限外、rate欠測/異常は停止。rate limitはlocation単位・eventual consistencyでありアカウント全体の正確なquotaではない（公式 https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ ）。従来の70%・実測・予約・排他・無料プラン確認を別途維持する。初期設定中のみ、一般運用にAccessを課さない。実設定・実アクセス未実施。追加の秘密は本番専用環境のみ、raw ID/mailをworkerへ渡さない。
- 配備には実対象manifest/保護provider一覧の本人確認、Accessポリシー・rate binding・期限・無料枠・closed rollbackの実行ゲート、個別承認が必要。設定手順をまとめてから実作業を依頼。現行stage/通常業務/旧47 GAS_ONLY/旧データ非移行/大会休止/CP111構造完了を維持。既定closed workerと本番schema workflowを変更しない。

## CP114 — 旧公式アカウント流用・初期開発者1件（最新指示優先）

- [流用指示](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7320493496)・[初期開発者個別承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7320670924)。旧公式アカウント・Messaging API/providerを維持し、同一provider内の新Login/LIFFを優先。移行告知に伴う一定の利用影響は許容。CP113の全旧provider/channel再利用拒否はこの1件に限り変更。旧アプリデータは移行しない。実LINE IDは公開文書/ソース/ログに出さない。
- 対象manifestの明示legacyLine（旧GAS公式アカウントとして確認したMessaging channel/provider/basic bot ID、限定承認コード）と保護一覧の一致時のみMessaging例外。既知検証/旧Login IDsは拒否、他資源の分離を維持。LINE本人照合は指定旧providerのみ許容。実対象ID/metadata未確認のため稼働不可。既定worker閉鎖・送信/cron/大会停止を維持。
- 切替候補は旧Webhook・新Webhook・旧新menu・対象botの実照合、旧新の書込/送信停止、復旧スナップショット、無料枠、個別承認を要求する純粋なオフライン計画。実切替/告知/復旧の実行器は未実装。新側書込があれば無条件の旧運用復帰は禁止、照合後に判断。実メニュー切替API/個別メニュー割当・旧GAS停止方法の実調査は残る。
- 指定本人の初期管理者→ready→本人LIFF→開発者候補1件を登録。parameterized SQL候補は本人hash・初期管理者member_id・active単一admin・新鮮なLIFF/session/browser・退会履歴なし・既存開発者0を検査し、1行追加を原子的に確認。pendingのみ（elevated=0/phrase=NULL/version=0）。本人の既存phrase/PIN登録・既存監査は維持。実登録は承認済みだが本番接続・配備・実本人認証・開始情報・実行ゲート未成立、実SQL未実施。他の初期登録は本人が新アプリから行う。旧47 GAS_ONLY、無料枠、CP111構造、既存環境保護を維持。

## CP115 — 旧公式アカウント実画面照合・対象固定

- [実画面報告](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7321067414)：旧「全力☆スマッシュ 練習連絡」Messaging API channel 2012596717、provider 2005805063、bot basic ID @983lkprz。ユーザー提示画面の照合であり、実API再取得ではない。旧GAS webhook有効・再送OFF・エラー統計OFF・グループ参加OFF・応答メッセージON・あいさつOFF・privacy policy URLなし。旧Webhook完全URL・メール・個人ID・秘密は公開記録へ複製しない。
- 上記3識別子を固定した限定例外のみ許可。旧Messagingは保護一覧必須、Loginの再利用は禁止、stage ID/その他保護資源は維持。旧providerを保護一覧に含める。切替計画は応答メッセージ停止確認（重複防止）と復旧時の元設定読戻しを追加。旧運用の実設定変更なし。実APIの独立照合、正確な元設定・menu/個別割当・送信停止、最新main/排他/無料枠・個別切替承認は別途必要。
- 次のユーザー作業は同一providerの既存チャネル一覧で新本番Loginの有無を確認し、不足時のみ新規Web app Login作成・LIFF準備。既存Login/LIFF・Webhook・応答設定を変更しない。配備・初期管理者/開発者の実登録は未実施、承認済みの指定本人1件を維持。実IDは公開しない。CP111構造再適用禁止。


## 2026-12-02 本番 Full LIFF 1件統一（ユーザー承認）

- 最新確定V8以降（通常V10）の参加者一覧は共通Full `entry=participants`。旧CPのTall必須記述を置換。新本番Login 2012934945 / Full LIFF `2012934945-MPGHJQwN` はユーザー提示画面確認済み（ID prefixからLogin識別）。旧検証Tallは保持。新本番Tallを作成しない。
- 本番対象manifestは `fullLiffId` 1件のみ、旧Tall項目・不一致・保護対象再利用を拒否。本番候補生成時だけ共通V10レイアウトを再利用し `ZS-D1-PRD` / `zs-prd-v10` の分離カタログ24件＋登録1件を生成。生成worker/BFF/LINE Messagingは専用moduleへ結線。実配備は引き続き禁止。Tall高速閲覧は本番で無効、LINE文字入力の参加者一覧も本番Fullへ。大会休止維持。
- 同期は完全一致25定義・alias、選択画像、現行権限と隠し導線の再照合を要求。旧/未知リンク、部分カタログ、結果不明を自動上書き/再送しない。旧公式アカウントの個別割当移行は切替時の別承認・復旧スナップショットを要する。検証コード、既存CI/配備、DB構造・47 GAS_ONLY・既存資源保護は維持。
- 生成候補の実行に必要な本番配備/閉鎖復旧実行器・本番Access等の確認・秘密設定・領収書/GAS・非個人catalog・正式切替は未完。生成した `production-auth.generated.mjs` / `production-line-messaging.generated.mjs` / `production-rich-menu.generated.mjs` / `production-rich-menu-tabs.generated.mjs` は専用実行器で結線を検証し、未承認実行禁止。試験は架空manifest、既存Node/SQLite回帰内の実生成moduleと模擬LINEで行う。


## 2026-12-02 本番操作性維持・Access/追加認証不要（GEN3承認）

- ユーザー明示承認：検証受入済み操作性/認証/安全を踏襲、支払い情報登録・Zero Trust/Access・利用者入力の追加認証/許可コードは導入しない。CP113のAccess依存・メールfingerprint要件および代替専用キー案を本節で置換。通常検証runtime不変。
- 本番初期化生成候補は既存LINE OIDC/本人hash/CSRF/認証session/原子的登録/監査/0円/結果照会・recoveryを維持。旧未配備画面の許可コード欄も除去し、認証済み本人・CSRF確認後のみ既存内部bootstrap Secretをサーバー内で利用。ブラウザからのbootstrap headerを拒否。秘密・メール・個人IDを露出させない。
- 最大30分の明示時間窓、限定route/method、対象origin/revision/marker、rate binding、既定closed/cron拒否は維持。Accessの前段防御はなく、未認証auth/start等はD1消費があり得る。既存70%・実測・予約・NO_DATA停止・排他、Freeでのrate binding確認を配備前ゲートで維持。初期化終了後の閉鎖/回復、実配備・公開・切替は別承認。CP111再適用なし、旧47 GAS_ONLY、実データ非移行、大会休止、既存Full LIFF1件維持。


## 2026-12-02 GEN4 本番領収書保存先（最新承認）

- ユーザーは非公開別置き案を撤回し、既存「全力IT」配下の検証同等共有条件を明示承認。新規作成した空の本番専用フォルダのみマイドライブ直下から移動、親/旧/検証共有設定不変。実metadataで親・検証・本番のACL role構成（リンク限定 anyone:reader＋owner/writer）一致。新本番フォルダのリンクIDを公開GitHubに追加しない。初回本人OAuth承認時だけ親直下の名前と固定SHA-256で対象を照合・pin、以後追加探索なし。既存署名・ACL pin・結果照合・データ保護・画面仕様を再利用。追加認証なし。
- 専用生成 `scripts/app-native-production-receipt.cjs` と手動限定 `app-native-production-receipt.yml` を準備。既存Google OAuthを既存staging-gas Environmentから新規standalone専用GAS作成にのみ使用、旧script/deploymentを保護。production Environmentの独立 `ZS_APP_PROD_KEY_SEED` から本番領収書キーを導出、公開commitmentだけ渡す。既存Secret値を移送・表示しない。新規script/deployment作成は個別の手動承認、対象タイトル重複・不明結果・最新版不一致時停止。未認可・未bootstrapの補助GASは閉鎖。本人OAuth実行・本番Worker接続・署名probeは後続。新規課金なし。


## GEN5 — 本番の個人アカウント依存排除（最新ユーザー承認）

- GEN4 run46906546712で個人名義に新規作成した閉鎖GASは本番不採用。既存の配備所有者は移管不可（Google公式 https://developers.google.com/apps-script/concepts/deployments ）。本人OAuth/接続/seed bootstrapは行わず、再作成・旧承認実行禁止。廃止処理は別途対象を照合して実施。本番団体アカウントで新規専用GAS/配備を作成。既存検証GAS・親フォルダ共有・旧データ不変。
- 新本番領収書フォルダは全力IT直下、空・個人owner確認済み。団体専用アカウントへ新フォルダのみ所有権移管、親の既存共有条件は維持。移管先の承諾が不可欠（Google公式 https://support.google.com/drive/answer/2494892 ）。連携APIはfolder共有/所有権移管非対応。移管後の実metadataで継承principal/役割を確認して既存ACL guardを最小適応するまでは生成・作成を停止。個人の継承アクセスと本番実行依存を区別。
- 新workflowは本番Environmentの `ZS_APP_PROD_GAS_CLASPRC_JSON` と既存production seedのみ。旧staging-gas Secretを利用しない。認証済みGoogleアカウントのfingerprintをclasp show-authorized-userで検査し、旧タイトル/既存IDに書込まず、新規団体専用名で作成。内部領収書キーの導出domainをv2に分離、旧閉鎖endpointへの鍵投入禁止。追加ユーザー認証なし。現段階は所有権移管・実ACL確認待ちで実作成禁止。既存無料枠/配備ゲート・CP111・Full1・47 GAS_ONLY維持。


### GEN5 所有権移管・実配置確認（2026-12-03）

- ユーザー操作後にDrive実metadataで新本番子の団体owner、元全力IT直下、link-only reader・既存2 user writer、空、同名shortcutなしを確認。親には団体writerが増え、検証子にも継承（旧リンク/既存roleは維持）。AIによる旧親/検証の権限操作なし。旧検証GASは厳密3 principal/旧fingerprintを要求するため、継承ACL変更により領収書関連が拒否される可能性がある（実通信未実施）。旧検証への変更は別管理。親ACLを無断で戻さない。
- 本番生成のみ4 principal（link reader、owner1、writer2）、親子principal一致・独立role pin・団体所有者照合へ適応。ファイル閲覧/廃棄も団体owner照合を既存ACL応答内で行う。API追加アクセスなし。実フォルダ確認による生成停止条件解消、実団体OAuth/API/新規閉鎖GAS配備は次工程。旧個人名義GAS不採用、旧v1承認/キー流用禁止。既存検証ソースは不変。


### GEN5 団体GAS作成・初回本人承認報告／署名接続候補（2026-12-03）

- run46921466279（exact main 1094cab、attempt1）団体認証者・新規専用GAS・ソース/配備版一致成功。ユーザーは団体GAS `authorizeNativeReceiptProduction` 完了を報告。本人操作報告であり実署名probe未確認。既存個人名義GASは不採用・閉鎖保留。
- 作成専用workflowを接続専用に置換、旧作成承認を廃止。既存団体OAuthで対象唯一・v2配備・HEAD/実配備版を再取得して照合後のみ、既存Worker側 receipt-gas-store.mjs を再利用して本番seed v2からの署名キーを1回bootstrapし能力probe。Drive領収書書込/削除・Worker/D1操作なし。結果不明は再送禁止、inspect承認コードは署名probeのみ。実接続は手動、最新SHA/初回/共有排他維持、URL/秘密をログ出力しない。今後のWorker配備実行器も同じv2鍵/専用対象照合を再利用。旧47 GAS_ONLY、CP111、Full1、無料枠、個別配備承認維持。


## GEN6 初期限定Workerの配備パッケージ（オフライン）

- #826 main d34bbe5、団体GAS署名接続 run46925184659 成功。既存生成BFF/画面/Full専用moduleを相対パスを保持して結線する package builder。実コードgraphを一時フォルダでimportする回帰、既存初期化テストを再利用。初期限定bindingのみ、D1/本番Login/同一origin/版/本人hash、独立seedから内部鍵導出、Accessやユーザー入力追加鍵なし、30分窓、rate候補20/60秒・namespace51701、通常業務/LIFF/通知/領収書/大会/cron無効。閉鎖artifactは全HTTP503・cron拒否・binding0。Cloudflare公式 https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/ 、 https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ 。Free実適用・namespace衝突・API応答未確認。
- 純粋状態判定：最新版・対象/排他・Free・preview/route/cron・CP111実schema・本人/LINE/領収書照合・実quota 70%/50k reads/2k writes予約・5分以内/UTC日一致で未配備→公開route閉鎖のまま限定版upload候補。閉鎖は公開停止を優先、実書込の取り消しではない。未知状態はinspect、再送禁止。**API実行器/配備版照合/route公開と閉鎖実行・秘密設定/実quota/実環境承認は未完成。現時点で配備不可。** 旧47 GAS_ONLY、CP111再適用禁止、Full1、旧LINE/検証/実データ保護を維持。カードcatalogは採用済80の実bytes検証と正規監査経路を再利用、テスト会員/偽監査を持ち込まない。


### GEN6 配備transport候補（#827依存、オフラインのみ）

- 公式 https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/update/ （multipart PUT）、https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/content/methods/get/ （content/v2）、https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/subdomain/methods/create/ （公開停止POST）に従い専用transport候補を追加。既存prod account/worker/DB名/brand/59表metadata、一覧完全性、route/cron/preview、最新main、実D1 quota、承認済み状態を再確認。route metadata欠測は停止。初期限定uploadは公開offのみ、設定・秘密名・実コード読戻し、結果不明は非再送。閉鎖は既知版の公開停止→完全閉鎖artifactの順。実秘密値の読戻しはできないため本人認証実機で別確認。旧stage/LINE/D1書込なし。
- **このmoduleは未接続で実行禁止。** 実APIの応答形、token権限、Worker利用量、実schema/owner/LINE/receipt証拠からの状態生成、アップロード時の公開off保証、配備版/公開経路、承認済み環境workflowは未完成。依存#827 CI合格/統合後に差分を最新mainに適用、模擬API回帰を実行。新たなdispatch/本番実操作なし。


### GEN6 初期限定配備preflight（オフライン候補）

- Cloudflare公式 https://developers.cloudflare.com/workers/platform/limits/ と https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/ ：Free Worker 100,000 requests/day UTC、GraphQL workersInvocationsAdaptive sum.requests。account全体/日付内を集計し、script絞込みなし・1 aggregate厳密・空group/不明/エラー停止。初期化候補は既存70%厳格方針と1000 requests保守予約（推定）を用いる。新たな実通信で欠測を埋めない。Analyticsは遅延/推定があり実請求値・厳密上限を保証しない。rate制限もlocation単位。
- 閉鎖配備の結線候補：既存target/transport・CP111 schema readback・本番seed/本人/LINE/領収書証拠・実quota・exact main/承認/共有排他を一度ずつ使用。依存callbackは実証拠/Environment排他を構成するadapterが必要（架空booleanを実証拠と扱わない）。初期設定時間窓は30分。実workflow/entrypoint・公開/閉鎖の運用結線、実metadata/API形/無料枠は未検証。実配備不可。本番LINE秘密/本人IDの値は直接秘密設定、既存OAuthとseed再利用、個人依存/旧環境変更なし。


### GEN9 — 本番配備前の読取限定・単回実行許可（候補）

- #828修正head b35c085のPR CI [offline](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46995496761) / [continuity](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46995496822) 2/2成功、main 15759e5へ統合。CI未起動は既存PR同headを一度だけ閉じて再オープンすることで回復。起動目的のコミット、旧head再試行なし。
- preflightは既存CP111の実SQLite計画を1回構築し、59表件数/8非個人seedとschema SQLの完全一致・固定順序3 batch、同一UTC日の正確な2 Analyticsを1回ずつ許可する。任意テーブルの行読取、任意GraphQL/GET、probe、DDL、外部変更を遮断。D1 quota観測以前のWorker quota証拠は拒否。実環境での応答・無料枠は未確認。
- 新しい実行許可adapter候補はユーザー個別承認後に#517へ記録する非秘密の厳密JSON（revision/workflowId/runNumber/operation/approval/targetHash/validUntil）と専用GitHub Actions手動run・attempt1・exact main/runner/Environment・GitHub REST run metadataを照合する。targetHashはaccount/Worker immutable ID/DB UUIDのみのSHA-256で個人情報なし。期限・run番号・操作固定・同run内単回consume、結果不明時に同許可を再使用できない構成。実際のWorkflow/共有排他/許可発行・consumeをtransport直前へ結線するまでは本番操作禁止。現時点で許可発行・権限追加・配備Workflow追加なし。コメント所有者属性は人間の承認そのものを証明しないため、実許可記録は最新の明示ユーザー承認に基づく。一般利用者への追加キー入力なし。


### GEN10 — 実読取の準備・変異直前の許可必須化

- #831 [offline](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46996475732) / [continuity](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46996475737) exact head 4e80586 CI2/2成功、main b4d0803統合。既存read-only workflowで設定名ごとの存在/形式（present/missing/invalid）だけを記録、Secret値/個人ID/receipt URL等は非出力。LINE secret/owner ID/private manifest名は後続候補で、未設定判明時も必要性を精査してまとめて案内。Zone tokenは経路欠測時のみ別承認候補。設定presenceは認証成功・権限実証・本人確認の代替ではない。
- 実対象照合成功後のaccount/Worker ID/DB UUIDの非秘密commitmentを記録し、後続の個別承認に結び付ける。transportのdeploy/closeはauthorizeMutation必須、実変異直前にoperation/実対象を渡す。同一transportでは変異1回限り、失敗/不明でも再送禁止。公開停止と閉鎖artifact置換は別操作/別許可。将来の実行器でGEN9 createExecutionGuard.consumeと結線するまで実行禁止。実配備・公開・LINE/GAS・実D1書込・許可発行なし。
