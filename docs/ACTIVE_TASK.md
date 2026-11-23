# 現在の開発作業（業務機能完成優先）

更新：2026-11-23。GitHubの直近統合main `83ead58c738b9e16ea313ee1dac8135e783d2a5c`（[PR #518](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/518)、PR CI 5/5成功、main Pages・既存Worker Builds成功。**D1業務API/LIFF実機の成功ではない**）。

## 完了済み

- 第1〜124工程を[機能完成優先計画](FEATURE_DELIVERY_PLAN.md)へ再編。旧ACTIVE_TASK全文は[同一blob保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)、過去履歴は[SESSION_HANDOFF](SESSION_HANDOFF.md)に保持。旧Sheets移行工程を再開しない。
- D1`schedule.list`のisolated native prepared SELECTと架空SQL/Nodeテストをmainへ統合済み。47 API GAS_ONLY不変。

## 追加で統合済み

- [PR #519](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/519)：認証付き日程参照、受付前の管理者日程作成 native D1 batch＋監査・READ ONLY照合。PR CI 4/4成功→main `4e549f15a89b55deb6956a5feed1545598ee0344`、main Pages/既存Worker Builds成功。**既存Workerへは未接続、実D1・LIFF実機未確認**。

## 実装中

- [日程機能 #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)：PR #520で管理者確定→P収支行→監査の原子化候補をmainへ統合。続けてLINE B「日程確認」の当日以降・月見出し・未公開も表示するテキスト生成候補を新設。**Webhookへの実接続はまだ行わない**。

- 機能Issue [#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)：`feat/d1-app-native-schedule-confirm-20261123`。管理者の**日程確定→P収支行→version CAS→操作監査**を同一D1 batchにする実業務コードと候補DDL/SQLite回帰を作成中。既存Worker/実D1への導入なし。成果・残リスクは[機能記録](D1_APP_NATIVE_SCHEDULE_FUNCTION.md)参照。PR CIは確認後記録。
- 次に初期管理者/初期openingのBFF・単一D1原子化と実日程API、25日受付・LINE B・画面を繋ぐ。架空の新連番工程・工程別CIは増やさない。

## 未完了

- 本人nonce/PKCE・同一origin session/権限失効とnative D1業務書込結合、公開UI、リアルLINE/LIFF実機・実D1・GAS比較性能、本番承認。今回の単独ソース・mock成功を業務機能完成と判定しない。
- 第124独立Cloudflare nativeは[Issue #514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514)で限定承認済みだが、専用新Worker/短期限定Token/SecretとGET-only preflightのユーザー初回設定待ち。手順は[D1_PHASE124_NEW_ISOLATED_NATIVE_SETUP](D1_PHASE124_NEW_ISOLATED_NATIVE_SETUP.md)。この承認は新業務APIの配備を含まない。

## 懸念

- **No-Go**：旧Sheets・旧フォームからD1への移送0件。既存47業務API全`GAS_ONLY`。既存2実D1、業務Worker/GAS/LINE/LIFF/URL/Secrets、実本人・管理者・初期残高・本番は無断変更禁止。旧Phase95〜99退役危険workflow不再実行。未統合PR #42/#96/#100/#102を保護。
- 初期管理者/残高の親Issue [#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)／[#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)、日程25日実接続[#419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)、業務結合[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)はopen維持。

## 作業再開

- 当該ブランチのPRで既存共通CI＋管理者確定SQLの実データを使わないNode/SQLite回帰を確認。失敗なら実装・テストを修正し、全必須ゲート成功後に限り検証main統合。実D1/LINE/実機は作業範囲を明示承認した後にのみ操作する。
