# 現在の開発作業（業務機能完成優先）

更新：2026-11-24。PR #542 main b2d2e8fd、CI 5/5、[自動初期登録 #45347142573](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45347142573) success、Pages #45347141671 success。

## 完了済み
- PR #542 実Cloudflare：本人指定の初期管理者1件・架空opening 1件（1000円）・対応監査2件整合・他業務表空、初期設定画面閉鎖。初期設定のユーザー操作完了。本人の登録後実機ログインは未確認。[Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219#issuecomment-7124894201)。
- 最新ユーザー指示：手動初期設定は不要、検証値・テストデータは開発側で自由設定。本番初期状態は0円・日程等マスタ空・本人のみ管理者（本番実行は別承認）。標準業務画面で以後登録。旧Sheets移行なし。状態確認画面は初期メッセージから動かない報告あり。手動画面を専用stageから閉鎖し、既存本人承認ハッシュと過去の成功OIDC証跡を対象識別にのみ利用、デプロイ側HMAC権限で架空名・1000円を自動登録する候補。既存セッションを延長/再利用してユーザー操作を偽装しない。実行結果未確認。
- ユーザーが初期設定許可コードの生成・専用Environment Secret `ZS_APP_STAGE_SETUP_APPROVAL` 登録完了を報告。コード値は取得・記録しない。承認済み初期設定への自動移行を準備（実有効化の成否はActions結果で確認する）。
- 2026/11/24 ユーザー実機：認証完了緑メッセージ・本人識別コード・コピー機能3/3成功。最新報告では端末の既定Vivaldiブラウザで成功、ChromeではLINE認証エラー。Chrome成功とした過去記録は当時の報告であり現状判定に使わない。原因未確定、Vivaldiで初期登録を進め、LIFF/自動認証・Chromeの回帰は後続で解消。専用検証D1に本人LINEを初期管理者として登録、画面明示入力の架空初期残高登録を個別承認。実際のサークル残高・既存環境・既存LIFF・本番・47切替は対象外。PR #539 main 1edb4bef、CI 5/5、Pages #45341654063成功。
- 2026/11/24 PR #538：専用認証コード自動update-authを既存Actionsに追加、PR CI 7/7成功（実ジョブはPRでskip）、main 43e4101cへ統合。push実Actions #45341277783 両job成功、`AUTH_CODE_UPLOAD_ACK`（Bindings/Secrets保持・SQL更新なし）、`AUTH_ONLY_READY`（業務空、native health）、`PUBLIC_AUTH_WITNESS`（HTML200、未認証401、日程404、setupClosed=true、identityPreparation=true）確認。更新後の実LINE確認は上記成功。ユーザーによる手動起動不要。既存環境・本番・実管理者/残高不変。
- 2026/11/24 ユーザー実機4/4成功：再読込、Chromeタブ閉じ再訪問、ログアウト、ブラウザ再ログイン。実LINEブラウザ認証・短期セッション基本動作確認済み。自動ログインは別課題。GitHub PR #537統合済み。
- 2026/11/24 ユーザー実機：専用Workerの[Actions #9](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45337809506)（main 35ff9e0d、callback-v2）実更新成功、既存Binding/Secrets保持、SQL更新なし。通常LINE自動ログインは `unauthorized`、Chromeブラウザ認証（disable_auto_login=true）は緑色「LINE本人認証が完了しました。会員登録は行っていません。」・ログアウトボタン表示成功。LINE実本人認証、暗号化D1セッション発行・取得、未登録判定の結合を実機確認。自動経路の失敗原因は未確定（Cookie欠落等は仮説）。state/browser/PKCE/nonce/単回消費を弱めず、実機の再読込・再訪問・ログアウト・ブラウザ再ログインも成功。現セッションは最大15分。再配備・設定変更不要。初期管理者/残高登録・既存LIFF/本番・47 API切替は別承認。
- [Actions #2](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45329958167) (2026/11/24, main 377de0dc) は deploy・両job success。`ZS_APP_STAGE_PREFLIGHT_PASS`、`ZS_APP_STAGE_SCHEMA_PASS`、`ZS_APP_STAGE_UPLOAD_ACK`、`ZS_APP_STAGE_AUTH_ONLY_READY` を確認。専用新D1の26表・業務/認証初期0行・Worker native D1 health・正確なBindings/Secrets名確認済み。初回配備時は実LINE未実施（最新実機結果は上記）。Pages配信も成功。
- 2026/11/24 [Actions #19](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45295310935) 実Cloudflare両job success。`ZS_NATIVE_PUBLIC_WITNESS: workers_dev=ENABLED, health=NATIVE_HEALTH_ONLY, http=200`、`ZS_NATIVE_SYNTHETIC_WORKER_D1_PROBE_PASS: setup/add/confirm/lookup/list`。PR #530 main f213e6b0075c3984e63afb7c2beef6d302b09d98・Pages #45295161678 success。架空管理者・1000円・日程とP行／監査を新独立D1で登録済み。既存環境・47 GAS_ONLY・実LINE/本番不変。
- [業務機能完成計画](FEATURE_DELIVERY_PLAN.md)・[独立環境の復旧履歴](D1_APP_NATIVE_INTEGRATION_SETUP.md)・[SESSION_HANDOFF](SESSION_HANDOFF.md)を参照。過去のACTIVE_TASKの記述はGit履歴に保持。新D1の架空接続のための `probe`、旧deploy/recover/resume、Re-runは完了済みとして禁止。専用D1は非空。初期設定の再依頼なし。

## 未完了（#219/#227/#517）
- `d1-staging/app-native/auth-bff.mjs` と候補auth schemaを追加。LINE公式authorization code/PKCE/nonce、D1単回CAS、暗号化した短期セッション、同一origin・CSRF、現役会員/管理者の再照合、同一D1 batch内のsession失効ガード、日程list/add/confirm/lookupを同じHTTP境界に接続。業務APIは別フラグ初期disabled。認証確認用の同一originブラウザ画面とWorker entryを用意（既存運用UIは未結合）。専用Workerに認証のみ配備済み。業務経路停止、既存Workerにimportなし。mock provider＋実SQLite回帰成功。
- 2026/11/24 ユーザーは専用継続開発Worker/D1構築と検証用LINE実本人認証を明示承認。新環境の作成・初回配備は完了済み。**#19の架空データ入り環境を流用しない**。別用途#514の承認を流用しない。本人認証と上記の専用検証初期登録のみ承認済み。実残高、LIFF設定変更、既存47切替、Cron本登録、本番は別承認。初期管理者/初期残高の実画面、結果不明read-only、LINE B・25日Cron・各業務機能は未完了。

## 懸念（No-Go／保護）
- 旧Sheets/フォーム→D1業務移行0件。47 API全GAS_ONLY維持。既存2 D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets・上記検証初期管理者以外の実会員/実残高・本番変更禁止。退役第95〜99 workflow再実行禁止。
- 保護PR #42/#96/#100/#102保持。Issue #219/#227/#419/#514/#517未完了。最新CI/PR/Pagesと実機は区別する。

## 作業再開
- 初期管理者/残高の既存Phase39 SQL・APIを、実LINEセッションBFFに接続する候補と初期設定画面を追加。指定subjectハッシュ＋一時鍵、現役管理者、同一origin/CSRF、単回操作監査・session fence・結果不明照合を保持。新専用stageのsetup経路は引き続き閉鎖、業務書込なし。実配備は認証画面の本人識別SHA256準備だけ（実LINE IDそのものは出さない）。認証画面準備は既存Actionsを利用したmain push自動update-authへ移行（専用Environment・初回attempt・現main・既存binding/Secrets・業務空・guard・setup閉鎖を維持）。PR #538で自動update-auth実配備成功。初期設定候補の画面再読込後の結果不明照合をPR #539で改善（操作ID/種別だけ保持、同一セッション本人照合、サーバー結果確認後のみロック解除。実画面は未公開・実登録なし）。本人識別コード・一時鍵はチャット/Issueに送信しない。自動ログイン原因は保留、追加環境不要。
- 次の作業：既存練習日程マスタのカード/会場6候補/曜日・時間区分/上部4色通知を基に新D1の管理者一覧・追加・手動確定・結果照合画面を結合するPR。専用stageのみ初期ready時に明示5 API allowlistを開く。既存47 GAS_ONLY、setup/他業務閉鎖。実配備・実機は別確認。修正・削除・25日自動・LINE B・標準ホーム統合は未完了。初期登録経路は退役。コード更新前後の整合確認は日程のみの登録済みデータも許容し、データを初期化しない。
- [新アプリ専用環境](APP_NATIVE_BUSINESS_STAGE_SETUP.md) に配備・障害解消履歴を保持。旧作業再開記述はGit履歴に保存。既存環境・実管理者/残高・本番不変。