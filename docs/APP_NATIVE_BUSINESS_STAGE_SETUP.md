# 新アプリ継続開発環境 — LINE本人認証のみ（2026/11/24承認）

ユーザー承認：専用新Worker/D1を各1件構築し、専用検証LINEで実本人認証を確認する。旧環境・#19架空検証環境・既存LIFF/LINE・実管理者・実残高・本番・47 GAS_ONLYは変更禁止。旧Sheets移行0件。実会員登録なし。認証セッションのみ新D1に暗号化して保存。LINEチャネルは開発中のまま、テスター限定。業務API・Cronは停止。

## 最新状態：初回配備成功・実LINE認証待ち

[Actions #2](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45329958167) (2026/11/24, main 377de0dc) は deploy・両job success。`ZS_APP_STAGE_PREFLIGHT_PASS`、`ZS_APP_STAGE_SCHEMA_PASS`、`ZS_APP_STAGE_UPLOAD_ACK`、`ZS_APP_STAGE_AUTH_ONLY_READY` を確認。専用新D1の26表・業務/認証初期0行・Worker native D1 health・正確なBindings/Secrets名確認済み。実LINEログイン未実施。Pages配信も成功。
**下記初回設定は完了済み。deploy/Re-run・Token再作成は不要。** 次は[認証確認画面](https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev/d1-app/)を通常ブラウザで開き、LINEログイン、緑色の本人認証完了・会員未登録表示、再読込で認証維持、ログアウト→未認証表示、再ログインを確認する。既存LIFFを変更しない。実管理者・残高登録は未承認。

## 初回設定（履歴・新規作成時のみ）

### Cloudflare

[ダッシュボード](https://dash.cloudflare.com/) の対象アカウントで新規作成する。同名が存在すれば上書きせず報告。

- Worker: `zenryoku-smash-app-native-business-stage`（Hello WorldをDeploy）。Settings → Domains & Routesで標準workers.devが有効、Custom Domains/Routesなし。Bindings/Triggers/Variables and Secretsなし。既存Workerは変更しない。
- D1: `zenryoku-smash-app-native-business-stage-d1`（空、新規作成のみ）。Database IDとAccount IDを控える。既存DBからコピーしない。
- **Token作成の正本導線（2026/11/24公式確認）**：[Account API Tokensを直接開く](https://dash.cloudflare.com/?to=%2F%3Aaccount%2Fapi-tokens) → 対象アカウント → Manage Account → Account API Tokens → Create Token。Worker用は Scope = Specified Workers → 対象Worker1件 → Editor。D1用は同じAccount API Tokens入口から Account / D1 / Edit。D1権限は対象アカウント範囲であり個別DB限定と誤説明しない。Worker用にプロフィール `/profile/api-tokens` のAccount policy画面へ誘導しない。新規作成時だけ案内し、既存の成功済みTokenは再発行・拡権しない。現行画面のラベルを公式資料と照合し、不明なUI項目は推測しない。[Worker個別権限公式](https://developers.cloudflare.com/workers/authorization/workers/)・[Account token公式](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/)・[D1 token公式](https://developers.cloudflare.com/d1/tutorials/import-to-d1-with-rest-api/)。

### LINE Developers

[LINE Developers Console](https://developers.line.biz/console/)で既存と同じProviderの下に**新規LINE Loginチャネル**を作成（アプリタイプWeb、任意名例「全力☆スマッシュ 新アプリ検証」）。開発中のまま（公開しない）。チャネルAdmin/TesterのLINEアカウントだけで検証する。既存チャネルやLIFFは変更しない。
LINEログイン設定 → コールバックURLには、新Workerの実際のworkers.dev URL + `/d1-app/v1/auth/callback` を1件登録。例：`https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev/d1-app/v1/auth/callback`。
Basic settingsのChannel IDとChannel secretを確認。メール/プロフィールの追加スコープ、Messaging API、LIFF作成不要。新チャネルのID/secretだけ使用する。

### GitHub

[Environment一覧](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments) → New environment → `app-native-business-stage`。既存Environmentは変更しない。

| Variables | 設定値 |
|---|---|
| ZS_APP_STAGE_ACCOUNT_ID | 対象Cloudflare Account ID |
| ZS_APP_STAGE_DB_ID | 新D1 UUID |
| ZS_APP_STAGE_ORIGIN | 新Workerのhttps://...workers.dev（末尾 / なし） |
| ZS_APP_STAGE_LINE_CHANNEL_ID | 新LINE Login Channel ID |
| ZS_APP_STAGE_READY | true（上記新資源、ルートなし、開発中LINEチャネル確認後） |

| Secrets | 設定値（チャット/Issueに貼らない） |
|---|---|
| ZS_APP_STAGE_WORKER_TOKEN | 新Worker限定Editor Token |
| ZS_APP_STAGE_D1_TOKEN | 新D1用の対象アカウントD1 Edit Token |
| ZS_APP_STAGE_LINE_SECRET | 新LINE Login Channel secret |
| ZS_APP_STAGE_KEY_SEED | 新規ランダム43文字以上の英数字・-・_（パスワード管理アプリ等で生成） |

## 一回の手動実行

[専用Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/app-native-business-stage.yml) → Run workflow → Branch main → mode deploy を**一回だけ**実行。固定名/UUID、空D1、Worker限定GET、標準workers.dev、ルート/ドメイン無し（スコープ上読取不可なら手動証跡）、ローカルbundleを検査してから専用D1に候補DDLを適用、既に成功実績のある公式multipart PUTで新Workerのみ配備。4つの認証用表＋既存候補業務表、専用ガード。業務・認証レコードは初期0件。すべての業務HTTP経路を閉じる。ログはカテゴリのみ、Providerの生ログやSecretsは出さない。成功コード ZS_APP_STAGE_AUTH_ONLY_READY。
失敗時は **deployやRe-runを再実行せず** 結果画面を報告。inspectはGET/SELECTのみ、必要時に案内する。成功時も、実機確認は結果確認後に案内。LINE認証の画面URLは新Worker origin + /d1-app/。旧LIFF変更なし。

[LINE公式ログイン](https://developers.line.biz/ja/docs/line-login/integrate-line-login/) / [Cloudflare Upload API](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/update/)。

## 2026/11/24 実機の認証画面エラー

初回画面が `unavailable`。初回deployはD1 healthまで確認したがHTML/認証API未検証。実公開GET [Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45332335143) で health=true、page HTTP200 HTML_OK、未認証session HTTP401 unauthorized、業務経路 HTTP404 not_found を確認。公開URLにqueryがあると認証画面handlerがunavailableを返すことをソースで確認（今回の原因は未確定）。次はユーザーが正確なURLをコピーしてChromeの通常タブから開く。inspectの手動実行は現時点不要。 必要時のみ既存Actionsの `inspect` を使用。専用Worker/DBのGET/SELECTと公開HTML、未認証session API（401期待）、停止中業務API（404期待）をGETで確認。`ZS_APP_STAGE_PUBLIC_AUTH_WITNESS` はHTTP・定型分類のみ（本文/認証値非出力）。auth/start・LINE接続・SQL更新・再配備は行わない。エラー時も再実行せず結果報告。

## 実機LINE自動ログインエラー（2026/11/24）
通常Chromeで画面表示成功。LINE押下後のLINEダイアログエラーは原因未確定。[公式自動ログイン失敗時の対応](https://developers.line.biz/ja/docs/line-login/how-to-handle-auto-login-failure/)に従いブラウザ認証を選べるリンクを追加。旧deployは退役。mainのupdate-authは新専用Workerの既存D1/plain_text/secret_text bindingを保持したコード更新のみ、SQL書込・鍵変更なし。公開画面に代替リンクがあることまで確認。新規LINEチャネルの開発中、Web、Callback完全一致、Admin/TesterのLINE連携を確認。既存LINE/LIFFは変更しない。

## LINE認可戻り先の修正（2026/11/24）
#7配備成功。LINE権限400後にユーザーがビジネスID連携を変更し、ログイン後 `invalid_input`。LINE公式query応答、RFC6749 opaque code・追加パラメータ・エラー応答に対応。重複state/code/error拒否、ブラウザcookie・state単回消費・PKCE・nonce検証維持。エラーは固定日本語＋確認コードのみ、raw URLやtokenは表示/記録しない。update-authの新revision確認後に認証画面から新規ログイン。既存環境・Token・SQL変更なし。


## 最新：2026/11/24 ブラウザ実LINE本人認証成功

2026/11/24 ユーザー実機：専用Workerの[Actions #9](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45337809506)（main 35ff9e0d、callback-v2）実更新成功、既存Binding/Secrets保持、SQL更新なし。通常LINE自動ログインは `unauthorized`、Chromeブラウザ認証（disable_auto_login=true）は緑色「LINE本人認証が完了しました。会員登録は行っていません。」・ログアウトボタン表示成功。LINE実本人認証、暗号化D1セッション発行・取得、未登録判定の結合を実機確認。自動経路の失敗原因は未確定（Cookie欠落等は仮説）。state/browser/PKCE/nonce/単回消費を弱めず、実機の再読込・再訪問・ログアウト・ブラウザ再ログインを確認する。現セッションは最大15分。再配備・設定変更不要。初期管理者/残高登録・既存LIFF/本番・47 API切替は別承認。
旧初回配備・障害対策の手動実行指示は再実行しない。実機再訪問・ログアウトは未確認。

## 専用認証コード更新の自動化（2026/11/24）
既存 `app-native-business-stage.yml` を再利用。main の auth-bff.mjs / business-stage-worker.mjs 更新に限り、既存offline CI成功後に `update-auth` のみ自動実行。PR・他branch・再実行・初回deploy/SQL更新は不可。専用Environmentの必須承認がある場合は維持。現main照合・固定Worker/D1/空の業務表/marker・既存bindingとSecret名の前後一致・公開認証画面/未認証401/日程と初期設定404を確認。認証画面に本人識別SHA256を表示する候補を追加するが実登録は不可。手動inspectは調査時のみ。結果不明時は再実行せず読取確認。2026/11/24 PR #538のmain 43e4101c push [Actions #45341277783](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45341277783) は両job success。AUTH_CODE_UPLOAD_ACK（既存binding保持、SQL更新なし）、AUTH_ONLY_READY（業務表0行、native D1 health）、PUBLIC_AUTH_WITNESS（identityPreparation=true, setupClosed=true, page HTTP200, session HTTP401, schedule HTTP404, ok=true）をログで確認。Pages #45341276571成功。認証後の本人識別コード表示の実機確認は未実施。次の確認は既存認証画面でブラウザ認証後にコードとコピーボタンが表示されることのみ（コードのチャット転記禁止）。登録実行・setup有効化・追加Secret/Bindingは別承認。


## 2026/11/24 初期設定の個別承認
ユーザー実機3/3成功（認証緑・本人識別コード・コピー）。専用検証D1の本人初期管理者と明示入力した架空残高を承認。実残高、本番、既存環境・LIFF・47切替は対象外。初期設定専用モードは元の固定marker・認証・CSRF・本人指定SHA256＋一時鍵を維持し、日程等は404。端末内生成の許可コード（本人識別SHA256＋独立256-bit乱数）を専用Environmentの新規Secret `ZS_APP_STAGE_SETUP_APPROVAL` に登録する。チャット、ログ、公開リポジトリへ値を記載しない。既存Secretを変更しない。初期設定の有効化は1回限り `enable-setup`、空業務表・既存bindings/Secretsを照合しCloudflare multipartで4つの新bindingのみ追加、SQL更新なし。現時点は未実行。登録後の再配備は既存空DB前提のupdate-authで行わず、後続業務用の状態照合を実装する。公開入口のGETのみ既知 `?utm_source=chatgpt.com` を除去し、callback/APIのquery制約は維持。

最新の端末実機報告（同日）：Vivaldi（端末既定ブラウザ）で認証・識別コード・コピー全成功、ChromeでLINE認証エラー。Chromeを成功経路として案内しない。Vivaldiを初期登録に使用し、原因は未確定のためLINE/LIFF/認証保護の変更なし。既存設定に触れず新Secret 1件のみ設定する。手動workflow起動は依頼せず、Secret設定報告後に後続の実装差分による一度限りの自動有効化を優先する。

2026/11/24 ユーザーより `ZS_APP_STAGE_SETUP_APPROVAL` 登録完了報告。初期設定画面の操作案内改善と共に、承認済みmain pushの `advance-setup` を実装。既存auth-only binding・業務空でのみ初期設定を有効化。既にsetup bindingがある場合は再uploadせず、単一SELECTで初期状態・初期管理者1件・初期残高1件・監査の一致を確認する（氏名・LINE ID・金額・日付・鍵は出力しない）。他業務表は空、予定APIは閉鎖。実配備結果はActionsを参照。次はVivaldiの本人操作で登録。
2026/11/24 最新ユーザー指示：初期設定画面の状態確認が動作せず、専用初期設定のユーザー操作は不要。検証用データは開発側で設定。本番開始値0円、日程等マスタ空、本人のみ管理者（本番操作は別承認）。専用stageでは手動setup経路を閉鎖、既存Secretで指定済み本人の24時間以内の成功OIDC証跡を対象識別にのみ利用し、別のデプロイ権限HMACで既存native setup SQLを一度だけ呼ぶ。期限切れCookieを認証に利用しない。本人ID/鍵をログ出力しない。架空表示名と1000円、ready後の登録経路閉鎖、部分失敗は読み取り確認。実行結果はActionsで確認する。
