# 開発中の作業（機能優先・2026/11/23）

- **起点**：検証main `2ee5630e63dcc0e85cf6d07dc333f58024e4f343`。第1〜124工程の棚卸しと機能別再編は [FEATURE_DELIVERY_PLAN](FEATURE_DELIVERY_PLAN.md) を正本とし、旧35万字の当時記録は [保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)、累積証跡は [SESSION_HANDOFF](SESSION_HANDOFF.md) に保持。
- **着手中**：`feat/feature-first-roadmap-and-schedule-read-20261123`。D1新アプリ版 `schedule.list` の**実D1 prepared queryを呼ぶ孤立アダプター**、サーバー会員確認、未公開日程含む当日以降の順序/項目、架空SQLite＋mock回帰を既存Phase38 CIへ追加。PR/CI/検証環境結果は後続の実証で追記。現Workerルートへの接続はまだ行わない。
- **直近の次作業**：PR CIを確認し不具合修正後、レビュー済みの安全な差分だけ検証mainへ統合。次は初期管理者/実本人BFFと日程D1業務APIの**画面・API・DB結合**を優先する。第101〜123と同型の架空監査検証・新工程専用CIを増設しない。
- **承認待ち（並走しても実環境を触らない）**：Issue [#514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514) 第124**完全独立**Cloudflare Worker/D1手動preflightはユーザー初期設定待ち。詳細は [専用手順](D1_PHASE124_NEW_ISOLATED_NATIVE_SETUP.md)。未実施を成功扱いしない。
- **機能Issue**：[初期管理者/開始残高 #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)、[独立接続/結果不明 #227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)、[日程25日 #419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)、[#514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514)、[日程D1業務結合 #517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)。未統合の保護PR [#42](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/42)/[#96](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/96)/[#100](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/100)/[#102](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/102)は変更しない。
- **不変ゲート**：旧Sheets/フォームのD1移行なし。47 APIすべて`GAS_ONLY`。既存2 D1、業務Worker/GAS/LIFF/LINE/Secrets/実本人・実管理者/実残高・本番不変更。第95〜99の退役実Cloudflare workflowは再起動しない。真正LINE・D1実業務/実機・本番は未完了、実環境は承認範囲限定。

## 完了済み

- 第1〜124工程の成果を機能別に棚卸し、旧ACTIVE_TASK全文を同一blobで保存。日程参照アダプター・架空回帰をGitHub PR #518へ保存。CI・実機結果はPRにある実測のみを採用する。

## 未完了

- 日程D1参照の真正LINE認証/BFF接続、実D1 native、管理者登録・25日公開・会計原子性、画面/実機結合は未完了。初期管理者とopeningも実業務として未完成。

## 懸念

- No-Go：47業務APIはGAS_ONLY、旧Google Sheets/Form→D1移送禁止、未承認の既存Worker/2 D1/実本人・実会計/本番変更禁止。承認済み第124独立Worker/D1の初回設定も未完了。

## 作業再開

- GitHub PR #518 の最新版CIを照合し、赤の原因だけを修正後、安全ゲート合格のときに限り検証main統合。次はIssue #517のD1業務結合を進める。詳細はSESSION_HANDOFF.mdとFEATURE_DELIVERY_PLAN.mdを参照。
