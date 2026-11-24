# 現在の開発作業（業務機能完成優先）

更新：2026-11-24。実Cloudflare #19成功、PR #531統合・5 CI成功・Pages配信成功（main 9c336333）。

## 完了済み
- 2026/11/24 [Actions #19](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45295310935) 実Cloudflare両job success。`ZS_NATIVE_PUBLIC_WITNESS: workers_dev=ENABLED, health=NATIVE_HEALTH_ONLY, http=200`、`ZS_NATIVE_SYNTHETIC_WORKER_D1_PROBE_PASS: setup/add/confirm/lookup/list`。PR #530 main f213e6b0075c3984e63afb7c2beef6d302b09d98・Pages #45295161678 success。架空管理者・1000円・日程とP行／監査を新独立D1で登録済み。既存環境・47 GAS_ONLY・実LINE/本番不変。
- [業務機能完成計画](FEATURE_DELIVERY_PLAN.md)・[独立環境の復旧履歴](D1_APP_NATIVE_INTEGRATION_SETUP.md)・[SESSION_HANDOFF](SESSION_HANDOFF.md)を参照。過去のACTIVE_TASKの記述はGit履歴に保持。新D1の架空接続のための `probe`、旧deploy/recover/resume、Re-runは完了済みとして禁止。専用D1は非空。初期設定の再依頼なし。

## 未完了（#219/#227/#517）
- `d1-staging/app-native/auth-bff.mjs` と候補auth schemaを追加。LINE公式authorization code/PKCE/nonce、D1単回CAS、暗号化した短期セッション、同一origin・CSRF、現役会員/管理者の再照合、同一D1 batch内のsession失効ガード、日程list/add/confirm/lookupを同じHTTP境界に接続。業務APIは別フラグ初期disabled。認証確認用の同一originブラウザ画面とWorker entryを用意（既存運用UIは未結合）。未配備で既存Workerにimportなし。実LINEではなくmock provider＋実SQLiteの回帰を既存CIで行う。
- 2026/11/24 ユーザーは専用継続開発Worker/D1構築と検証用LINE実本人認証を明示承認。新環境の作成・設定はまだ未実施。**#19の架空データ入り環境を流用しない**。別用途#514の承認を流用しない。まず実本人認証のみ、実管理者・実残高登録、LIFF設定変更、既存47切替、Cron本登録、本番は別承認。初期管理者/初期残高の実画面、結果不明read-only、LINE B・25日Cron・各業務機能は未完了。

## 懸念（No-Go／保護）
- 旧Sheets/フォーム→D1業務移行0件。47 API全GAS_ONLY維持。既存2 D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets・実会員/実残高・本番変更禁止。退役第95〜99 workflow再実行禁止。
- 保護PR #42/#96/#100/#102保持。Issue #219/#227/#419/#514/#517未完了。最新CI/PR/Pagesと実機は区別する。

## 作業再開
- [新アプリ専用環境の初回設定](APP_NATIVE_BUSINESS_STAGE_SETUP.md) を追加。別専用Worker/D1、LINE開発中チャネル、GitHub Environment、単回手動deploy。CI/main統合後にユーザー初回操作を案内する。既存環境を変更しない。実LINE本人認証・実管理者/残高は未実施。
