# 現在の開発作業（業務機能完成優先）

更新：2026-11-24。GitHub PR #532 main 377de0dc、5 CI成功、Pages成功、新アプリ専用の実配備 #2成功。

## 完了済み
- [Actions #2](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45329958167) (2026/11/24, main 377de0dc) は deploy・両job success。`ZS_APP_STAGE_PREFLIGHT_PASS`、`ZS_APP_STAGE_SCHEMA_PASS`、`ZS_APP_STAGE_UPLOAD_ACK`、`ZS_APP_STAGE_AUTH_ONLY_READY` を確認。専用新D1の26表・業務/認証初期0行・Worker native D1 health・正確なBindings/Secrets名確認済み。実LINEログイン未実施。Pages配信も成功。
- 2026/11/24 [Actions #19](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45295310935) 実Cloudflare両job success。`ZS_NATIVE_PUBLIC_WITNESS: workers_dev=ENABLED, health=NATIVE_HEALTH_ONLY, http=200`、`ZS_NATIVE_SYNTHETIC_WORKER_D1_PROBE_PASS: setup/add/confirm/lookup/list`。PR #530 main f213e6b0075c3984e63afb7c2beef6d302b09d98・Pages #45295161678 success。架空管理者・1000円・日程とP行／監査を新独立D1で登録済み。既存環境・47 GAS_ONLY・実LINE/本番不変。
- [業務機能完成計画](FEATURE_DELIVERY_PLAN.md)・[独立環境の復旧履歴](D1_APP_NATIVE_INTEGRATION_SETUP.md)・[SESSION_HANDOFF](SESSION_HANDOFF.md)を参照。過去のACTIVE_TASKの記述はGit履歴に保持。新D1の架空接続のための `probe`、旧deploy/recover/resume、Re-runは完了済みとして禁止。専用D1は非空。初期設定の再依頼なし。

## 未完了（#219/#227/#517）
- `d1-staging/app-native/auth-bff.mjs` と候補auth schemaを追加。LINE公式authorization code/PKCE/nonce、D1単回CAS、暗号化した短期セッション、同一origin・CSRF、現役会員/管理者の再照合、同一D1 batch内のsession失効ガード、日程list/add/confirm/lookupを同じHTTP境界に接続。業務APIは別フラグ初期disabled。認証確認用の同一originブラウザ画面とWorker entryを用意（既存運用UIは未結合）。専用Workerに認証のみ配備済み。業務経路停止、既存Workerにimportなし。mock provider＋実SQLite回帰成功。
- 2026/11/24 ユーザーは専用継続開発Worker/D1構築と検証用LINE実本人認証を明示承認。新環境の作成・初回配備は完了済み。**#19の架空データ入り環境を流用しない**。別用途#514の承認を流用しない。まず実本人認証のみ、実管理者・実残高登録、LIFF設定変更、既存47切替、Cron本登録、本番は別承認。初期管理者/初期残高の実画面、結果不明read-only、LINE B・25日Cron・各業務機能は未完了。

## 懸念（No-Go／保護）
- 旧Sheets/フォーム→D1業務移行0件。47 API全GAS_ONLY維持。既存2 D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets・実会員/実残高・本番変更禁止。退役第95〜99 workflow再実行禁止。
- 保護PR #42/#96/#100/#102保持。Issue #219/#227/#419/#514/#517未完了。最新CI/PR/Pagesと実機は区別する。

## 作業再開
- 最新実機：LINE開発中権限400→ユーザーが現ビジネスIDへLINE連携→ログイン後Worker `invalid_input`。#7実更新成功、旧権限拒否とは別の戻り先エラー。旧callbackがcodeの文字種・query名を独自制限。RFC6749のopaque code・LINE公式成功/エラー形式へ修正し、state/browser/nonce/PKCE/単回消費を維持。失敗時固定日本語画面・非機密確認コード、実配備revision markerを追加。今回の直接原因未確定。CI/main後に既存update-authを一回、Chromeの新規ログインを確認。実管理者・残高・既存環境変更なし。
- 最新実機：通常ChromeでHTML・未認証メッセージ表示成功。LINEでログイン押下後、LINEのダイアログ「正常に処理できませんでした」。原因未確定。公式に従い通常自動ログインを維持し `disable_auto_login=true` のブラウザ認証リンクを追加。stateを英数字43桁へ制限。新専用Workerの既存binding/SecretをCloudflare keep_bindingsで保持する `update-auth`（SQL書込なし）を追加、旧初回deployを退役。実LINEチャネルのWeb/Callback/Tester条件もユーザー確認が必要。CI/main後のみ一回update-auth。既存環境・実管理者/残高変更なし。
- 2026/11/24 ユーザー実機で認証画面が `{"ok":false,"error":"unavailable"}`。LINEログイン前。#2はhealth/DB成功のみで画面未検証。既存inspectに公開HTML、未認証session拒否、業務経路停止のGET確認を追加。実画面原因は未確定。新規SQL/再配備/Token変更なし。実公開GET [Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45332335143) で health=true、page HTTP200 HTML_OK、未認証session HTTP401 unauthorized、業務経路 HTTP404 not_found を確認。公開URLにqueryがあると認証画面handlerがunavailableを返すことをソースで確認（今回の原因は未確定）。次はユーザーが正確なURLをコピーしてChromeの通常タブから開く。inspectの手動実行は現時点不要。PR #533 はCI3件成功・main統合済み。
- [新アプリ専用環境](APP_NATIVE_BUSINESS_STAGE_SETUP.md) 初回設定・配備完了。次はユーザーが[認証確認画面](https://zenryoku-smash-app-native-business-stage.hitori-ojisan-52.workers.dev/d1-app/)でLINE実本人認証、再読込、ログアウト・再ログインを確認。Token再作成・deploy再実行なし。実管理者/残高は別承認。
