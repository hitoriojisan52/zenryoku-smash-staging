# 第105工程：初期管理者登録後の再認証・初期残高結果不明時の安全な引き継ぎ（架空オフライン）

起点：2026/11/23 main `b05833576d9f32621729f7741e046d9bf65f2498`（第104工程PR #450・最終証跡PR #451）、[Issue #452](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/452)。第101/102初回UI、第103現行権限READ ONLY、第104同一オリジン架空BFF、第46操作ID監査結果照合、第47セッション再結合、第48手動監査の確定境界を維持する。

## 1. 第104で残った実務上のギャップ

初期管理者を作成した直後、初期Bootstrap許可・Cookie sessionが失効し、新しい管理者sessionへ再認証する必要があり得る。このときユーザーが**保存済み管理者をもう一度登録しない**こと、および初期残高の保存POSTでHTTP503/物理切断が起きたとき、**POST失敗を断定せず同じoperationIdだけを監査照合**することが必要。第101/102単調世代ガードと第103/104本人チェックが個別に成功しても、認証切替と結果不明をつなぐ異常系回帰が不足していた。

[第105工程の純架空連結テスト](../tests/check-d1-phase105-reauth-setup-handoff-offline.mjs)だけを追加し、**実Worker/LIFFの新認証入口や保存処理は作らない**。固定の架空LINE形式subject・43文字のダミーCookie/CSRF・架空の保存応答・Mapをテストプロセス内で使用。現実のLINE ID、キー、実金額・日付、旧Sheetsを取得/記録しない。

## 2. 検証したい振る舞い

1. 架空bootstrap sessionで`uninitialized/generation0`を状態確認し、氏名・全角カナを明示して管理者を1回だけ保存。架空サーバーは`admin_ready/1`となり旧sessionを失効する。
2. 旧Cookieで状態取得は401。それでも第102の画面は`post_write_recheck`で**読取再試行だけ**許し、操作ID発番や管理者POST再送は禁止。新sessionに旧CSRFを結合しても401、別subjectの新しいCookie+CSRFでも403。
3. **ユーザーが別途再認証したと仮定する架空操作**で同じ本人の新admin session + 対応する新CSRFへ切替えた場合だけ、新しい`admin_ready/1` READ ONLY状態が確認でき、初期残高の入力画面へ進む。自動入力/自動保存はしない。
4. 開始日と明示的な0円を入力してopeningを架空保存し、**サーバー側では確定したが応答がHTTP503**という結果不明を模擬。旧admin sessionは失効し、画面は`result_unknown`にとどまり、単なる状態再読込/新しい操作ID/POST再送を許さない。
5. 監査照合は**再認証後に開始**する。新sessionの正しい本人認証を前提に、保存時と同じ`setup.opening`とoperationIdを使ったREAD ONLY監査200`committed`のみ認める。続いてREAD ONLY`ready/2`を確認して完了へ進む。初期残高POST実行は計1回で、再認証が発生しても自動再送0件。
6. **安全な停止条件**：認証切れのまま照会を実行した場合、既存第46の401は`authorization_or_result_denied`、第101の画面は`manual_review`へ進む。後からセッションを差し替えても自動解除しない。第48の別途権限付き手動監査を経ずに再登録や解除を行ってはいけない。
7. 管理者セッションの有効期限を過ぎれば新旧ともにREAD ONLY状態を返さない。PII・CSRF・Cookie・監査HMACや金額の実値をレスポンスへ含めない。

## 3. 影響と未実装

**本工程は新しい本番機能ではなく、架空連結・回帰試験の追加。** 既存初回UI/Phase46の401時手動監査移行は変更せず、架空BFF/認証候補へも業務write routeは作らない。[Phase105専用CI](../.github/workflows/d1-phase105-offline-setup-session-handoff.yml)はPhase101〜104、44/45、39/41/46/47/48、47 GAS_ONLY、会計確定順、退会、25日安全回帰を完全オフライン実行する。

本番相当の再ログインボタン/LIFF画面遷移、同一オリジンの本物のLINE code/nonce/PKCE、HttpOnly Secure Cookieの配布・失効、Server-side操作レジストリ/監査照合とD1 CAS、結果不明のブラウザー再起動後復旧、Cloudflare native batch・backup/restore、画面上の安全な手動監査導線は**未実装/未検証**であり、今後の別承認が必要。

旧Sheets/Form→D1移送は禁止0件、現47業務API全GAS_ONLY、元2実D1・業務Worker/GAS/LINE/LIFF/既存URL/Secrets/実本人・実管理者・開始残高/本番を変更しない。退役済みPhase95〜99 Cloudflare実ジョブの再有効化禁止。保護PR #42/#96/#100/#102、未解決Issue #219/#227/#419の既存境界を維持。

## 4. チェックポイント

本資料作成時点では第105のコード/テスト/専用CIをGitHubブランチへ保存したのみ。**PR/CI成功/検証main統合/Pages/Workers Builds/実機を確認する前に成功扱いしない。** 実結果を得てからACTIVE_TASKとSESSION_HANDOFFに保存する。
