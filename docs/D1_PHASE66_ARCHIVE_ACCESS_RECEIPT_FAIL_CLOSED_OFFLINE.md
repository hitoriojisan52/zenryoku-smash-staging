# 第66工程：削除アーカイブの権限と領収書参照 fail-closed — 完全架空オフライン

2026/11/22。Issue [#342](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/342)。基準main `7f790bdd4edf8402e480224187de18bbb0e34702`。第65工程の実装は**独立した架空SQLiteのみ**。旧運用業務・本番の新しい動作を確定しない。

## 対象と既存仕様
- 旧GASの `scheduleDeletePlan_/ArchivePrepare_/Execute_` には8関連タブの削除前snapshot、公開停止、確定済み収支・後続残高保護がある。第65工程では架空単一DB内の原子性を確認した。
- ユーザー承認 #333=A：既存Google Driveの受領済み領収書・ACLを保持。Issue [#341](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/341) の保存対象と閲覧方針A/Bは**未判断**。参照IDの一部しか扱えないケースでの自動削除・自動復元・開放URLは設けない。
- 新D1は**旧Google Sheets/Formから0件移行**。47現行APIは **GAS_ONLY**。実認証、実会員/管理者、残高、実Drive/D1、Workers本体、LINE/LIFF、本番は変更しない。

## 本工程で追加する安全側の検証ルール（本番採用未決定）
1. `inspect_archive_read_only` の結果は管理者のみ。現在の本人BFFセッション＋fence＋管理者権限を同一read transactionで検証。現在の当番担当には削除操作可能性があっても、PIIを含み得る過去アーカイブの件数閲覧権限を自動付与しない。返すのはSHA一致、対象ID、件数だけで、snapshot/名前/Drive参照値を返さない。降格した管理者の旧セッションでは拒否。
2. 対象会計行の `receipt_ref`、`p62_retained_receipt_history`、`p62_fake_prepared_receipt`、`p63_receipt_intent`、`p65_related.receipt_history_shadow` のいずれかが存在すれば、#341の判断と設計までは `preview` と `execute` を**fail closed**。全て架空の参照であり、実Google Driveファイルを検索/削除するものではない。
3. 拒否時には対象日程・元会計行・関連行・アーカイブ・監査を不変更。許可される添付なしケースではPhase65原子snapshot、確定済み残高拒否、同一operationId 8並列1件成功/残り結果照合の回帰を維持。

## 証拠と限界
- 候補：`d1-staging/phase65/fictional_schedule_delete.py`（架空環境のみ）。
- 回帰：`tests/check-d1-phase65-schedule-delete-offline.py` に第66工程の管理者/当番/降格/代替管理者と、4種類の添付参照に対する削除拒否テストを追加。`.github/workflows/d1-phase65-delete-offline.yml` から既存Phase65/64～59と47 GAS_ONLY/会計確定順/退会を再実行。
- **本番実装ではない**：正式なarchive schema、暗号化、個人情報保持範囲/監査閲覧権限、実DriveとD1の二系統復旧、原資料削除/復元、retention policy、実Cloudflare native transactions、物理通信断/実ブラウザー/LINE本人を未確認。
- Issue #341 のA/B判断は明示的なユーザー指示があるまで保留。旧Drive既存ACL・ファイル実体はそのまま。固定保存期限・自動削除を勝手に導入しない。

## 合格・停止条件
オフライン専用CI、仕様/継続/47 GAS_ONLY、旧会計/退会・当該架空回帰が成功すれば検証mainへ統合可能。Phase66成功を実D1・実Worker・実LINE/実残高成功と表示しない。CIが失敗した場合はPR上で修正し、検証mainへ統合しない。
