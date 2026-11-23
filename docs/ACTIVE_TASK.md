# 現在の開発作業（業務機能完成優先）

更新：2026-11-24。GitHub正本に保存。検証用最新mainはPR #521統合`63948e64c3ddeb3eb054fecb744b51a8f6ae0811`。Pages配信成功。**D1業務API/実LINE/LIFF実機の成功ではない**。

## 完了済み
- 第1〜124工程の機能別棚卸しと[完成計画](FEATURE_DELIVERY_PLAN.md)。旧全文は[保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)、履歴は[SESSION_HANDOFF](SESSION_HANDOFF.md)に保持。
- [PR #518](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/518)：計画整理／日程D1読取候補。
- [PR #519](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/519)：真正LINE verify付き日程read候補・管理者日程add／監査・結果不明read-only。
- [PR #520](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/520)：管理者の日程confirmとP収支行・version CAS・監査を同一D1 batchに実装候補。
- [PR #521](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/521)：LINE Bの日程月別・受付前表示候補。**PR #519〜#521はすべてオフラインCI成功・main統合、既存WorkerへのAPI接続・実D1/実機は未実施**。

## 実装中（機能Issue #517）
- 25日JSTから翌月末まで（それ以前は当月末まで）の日程を一件ずつ**会計・日程・監査原子化**する`schedule-auto.mjs`／独立`scheduled()`専用エントリと回帰を作成。通常HTTP/LINEからCron呼出し不可・フラグ初期disabled・現47 API不変。PR CI/統合の事実は確認後追記。
- 次は本人nonce/PKCE・同一origin Session/CSRF/権限失効と、初期管理者／明示opening画面から日程追加・確定を安全に結合する。単独アダプターの架空CIを業務完成と判定しない。

## 未完了
- 初期管理者・実本人/LIFF、初期残高実登録、新規D1/Workerでの実業務検証、25日Cron Trigger登録、LINE B Webhook結合、既存画面と会計/参加/試合の実機E2E、GAS比較性能、本番承認。
- [Issue #514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514)は第124の**別用途の独立Cloudflare native検証**として限定承認済みだが、初回Worker/Token/Secret/GET-only preflight設定待ち。その承認を業務用D1/Workerの新規配備へ流用しない。

## 懸念（No-Go／ユーザー承認条件）
- 旧Sheets/フォームからD1へ移送しない。47業務API全`GAS_ONLY`を維持。既存2実D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets・実会員/実金額/本番を無断変更しない。
- 第95〜99退役危険workflow再実行なし。保護PR #42/#96/#100/#102は閉鎖/強制統合せず保持。親Issue [#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)・[#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)・[#419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)・[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)の未完了を保護。

## 作業再開
- 新実装PRの既存共通CIと該当Node/SQLite回帰を確認。全必須成功時にのみ検証用main統合。実D1/LINE/実機・新業務用Worker/triggerの作成・設定は別途対象・範囲の明示承認後。
