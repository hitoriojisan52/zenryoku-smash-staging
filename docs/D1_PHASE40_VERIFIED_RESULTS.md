# D1第40工程 — Cloudflare実接続・バックアップ復元・排他制御の実測結果（確定チェックポイント）

確定日: 2026/11/22。関連 Issue [#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) ／ 続き [第41工程 Issue #227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)。

**最優先の確定仕様**：[旧Google Sheets・フォームの業務レコード移行ゼロ](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。本書の対象は架空検証D1/独立Workerのみ。本番、実管理者/実残高、LIFFや47 GAS_ONLY業務経路を一切切替えない。

## GitHub記録

- [Phase40専用検証 PR #223](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/223)：専用スクリプト/CIと安全手順、PR offline/spec/continuity 3/3成功 → main `007b771578b7e63ab9929a1710f0f891d47c9944`。
- [PR #224](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/224)：Cloudflareステートメントごとの成否判定、失敗段階だけを表示する秘匿診断と失敗経緯の文書更新、PR offline/continuity 2/2成功 → main `a1b35d2026500a8505261ee1ba93b7dbd60c46f1`。
- [PR #225](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/225)：異常系バッチの2番目の負整数CHECK違反を `INSERT OR IGNORE`（違反を無視し得る）からstrict `INSERT` に修正。PR offline/continuity 2/2成功 → main `52bfff283bde091f6210405b80faf4fb4633a358`。
- [PR #226](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/226)：既存独立native fixture Workerの実D1検査を再起動し、復元証跡をACTIVE_TASK/SESSION_HANDOFFへ保存。PR native offline/spec/schema/continuity 4/4成功 → main `292e8661b096dacd59dd3182e5247c4c7bedc5c3`。

## Cloudflare実D1のバックアップ・復元（REST/SQL）

[成功したmain run #44944021980](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44944021980) の `offline-gates` と `real-synthetic-export-restore` は **completed/success**。実ジョブログに

- `PHASE40_REMOTE_PASS: backup, fresh D1 restore, exact snapshot, CAS 1 winner, failed batch rollback`
- `PHASE40_TEMP_RESTORE_DATABASE_CLEANED: source fixture and original retained`

を確認。元の `zenryoku-smash-staging-d1` は読み取り専用。独立した架空fixture `zenryoku-smash-d1-atomic-fixture-stage` の、既存業務20表と分離した `z_phase40_backup_probe` に架空2行を登録。**この表だけをremote export**して、元2DBと名前/UUIDが異なる一時新設 `zenryoku-smash-d1-phase40-restore-stage` にremote restore。値2行の完全一致、同じ行に対する二本のCASが1勝1敗、strict負整数CHECK違反を含む二文REST batchで第一文も完全rollback、元20業務表・元D1 0行の不変を確認。作成した一時復元DBは同一プロセスがUUID/名称を再照合して削除し、元2DB構成に復帰。

- 初回 [#44943604461](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44943604461) は失敗。原因未特定のまま成功扱いせず、一時DB削除を確認。
- 2回目 [#44943829035](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44943829035) は `INVALID_BATCH_ROLLBACK` で失敗。**制約違反を無視するテストSQL**であり、DBに欠陥があると断定せず修正。こちらも一時DB削除成功。
- 3回目 [#44944021980](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44944021980) は全PASS（上記）。今回の一時SQLファイルはRunner一時領域のみで、**長期保管されたバックアップではない**。元fixtureには架空probe2行が残り、実会員・実収支・旧Sheetsデータは0件。

## Worker native binding・実HTTP同時制御

[成功したmain run #44944238647](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44944238647) の `offline` と `deploy-native-fixture-worker` は **completed/success**。専用の `zenryoku-smash-d1-atomic-fixture-worker-stage` に限定して所有権チェック・デプロイ・一時認証を検証。

実ジョブログには以下を確認。

- `PREDEPLOY_READ_ONLY_PASS` / `PASS: ownership checked for Phase15 Worker only (ours)`：元D1と別架空fixtureの同定
- `NATIVE_D1_WORKER_PASS`：実Workerの `D1Database.batch()` 全rollback/commit、冪等リプレイ、CAS
- `PHASE16_REAL_CONCURRENT_PASS`：異なる2競合は1件のみ成功、同じoperationId再送一度、古いversion拒否
- `PHASE17_APPROVED_BB_REAL_PASS`：監査失敗時rollback、試合版更新と監査を一括commit
- `PHASE19_GENERATED_MATCH_REAL_PASS`：完全架空試合のSHA/チャンク/保存・削除・復元/監査障害
- `PHASE20_LEGACY_PHYSICAL_REAL_PASS`：以前実装した架空試合履歴の全アーカイブ/リンク無効化/rollback
- `FINAL_READ_ONLY_CHECK_PASS: OLD_D1_20_TABLES_ZERO_ROWS; NEW_D1_GENERATED_FIXTURES_ONLY`：元検証D1には業務行なし

上記は独立 **fixture Worker** の業務模擬テストであり、**Phase39の初期管理者/初期opening APIそのものをCloudflareへ公開・配線した証明ではない**。実LINE idTokenによる本人認証の実測・本番業務API切替は未実施。

## デプロイ・不変条件・残課題

main `52bfff283bde091f6210405b80faf4fb4633a358`、`292e8661b096dacd59dd3182e5247c4c7bedc5c3` で GitHub Pages build/deploy/report、既存 `zenryoku-smash-staging-api` のWorker Buildsはともに completed/success。既存Workerの業務コード/APIやGASには手を付けておらず、**ビルド成功は新D1 APIや実LINE動作の証拠ではない**。

**未完了：** Phase38/39候補SQLの独立空DBへの実適用と初期管理者・初期openingの**実API** E2E、本人LINE/初期管理者権限の実証、初期残高画面・結果不明後のoperationId照合、長期バックアップ・暗号化・RPO/RTO/復旧手順、実機性能、本番別承認。これは [Issue #227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227) へ分割し、Issue #219 は閉じない。

禁止：旧Google Sheets/フォーム/旧検証台帳のレコード移行、初期残高を自動0円確定すること、実LINE subject/実会計データの無断登録、既存47 GAS_ONLYの変更、未統合PR #42/#96/#100/#102の無断採用、本番反映。ユーザー操作は現時点不要。
