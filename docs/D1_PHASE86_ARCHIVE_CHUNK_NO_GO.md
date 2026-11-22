# 第86工程：日程・試合削除アーカイブの分割証拠と監査照合（完全架空／READ ONLY No-Go）

基準：2026/11/23 検証main `43e6b2c56020f878d64af09279648e5bbf85895d`、[Issue #402](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/402)、第85工程[READ ONLYゲート](D1_PHASE85_DELETE_PREIMAGE_READONLY_NO_GO.md)。

## 現行GASの実コード・承認済みD1仕様

- `scheduleArchivePrepare_` と `matchDeleteExecute_` は、snapshotの `JSON.stringify` を最大12,000文字ずつ分割。各チャンクを `operationId, practiceId, archivedAt, archivedBy, chunkIndex, chunkCount, snapshotChunk, status` の8項目で保存する。
- 初回チャンクだけ `prepared`、**2行目以降のstatusは空文字**。アーカイブ保存後 `SpreadsheetApp.flush()` を行う。全削除の最後に先頭チャンクのみ `completed` に更新する。よって「全チャンクがcompletedでないから破損」という誤った新条件は導入しない。
- 現GASの試合削除はリンク失効→試合版・操作履歴・セッションの物理削除→先頭チャンクcompleted→`audit_`。**audit_失敗をcatch/logして削除結果を維持し得る**。
- 新D1の[確定試合削除仕様](D1_APPROVED_LEGACY_MATCH_DELETE_POLICY.md)では、物理削除・完全アーカイブ・管理者の明示的復旧・閲覧リンクの無断再有効化禁止に加え、[承認済みB：試合操作と監査の一括ロールバック](D1_APPROVED_OPERATION_MATCH_ATOMIC_POLICY.md)を保持する。**現GASの監査失敗時動作をD1で無断踏襲することは不可**。外部リンク失効と実DB書込みは原子的にならないため、まだ実装Goではない。

## 今回追加した架空のREAD ONLY構造検査

- [diagnostic](../d1-staging/phase86/read_only_archive_chunk_contract.py) は既存20表schemaを使うSQLite `:memory:` のみ対象。日程ID・operationIdは `SYN-` 限定し、**SELECTとPRAGMAのみ**で現時点の合否情報を計算する。
- `practice_delete_archive_chunks` と `match_delete_archive_chunks` の操作ID単位で、チャンク通番1..N、同一chunk_count、上限3,000、first-only status、アーカイブ時刻/actor一致、欠落/空チャンク、JSONの結合可否、`schema:1`、practiceId、GAS互換snapshotの必須フィールド・targetsの8タブ/3タブ対応を検査。
- 同じoperationIdのアーカイブが複数日程へ混入していないか、`operation_audit` がoperationId・操作者・対象と一致するかを、**非FK関係として診断**する。ただし監査レコードが存在しても、WORM・監査時刻・認証・結果不明時の一回限り実行を証明しない。
- `structural_parity_only=true` は**架空JSON構造の同値だけ**。`prepared` は手動監査復旧待ち。全値が一致しても `real_go=false` / `restore_go=false` / `delete_go=false` / `pii_access=false`。
- [test](../tests/check-d1-phase86-archive-chunks-offline.py) は2チャンクの正常・prepared・チャンク欠落・status誤配置・JSON破損・別practice混入・監査actor/target不一致・監査欠損・別日程snapshot・ファイルDB拒否・query_onlyでの変更なしを架空検証する。[専用CI](../.github/workflows/d1-phase86-archive-chunk-offline.yml) はPhase85〜74・47 GAS_ONLY・会計確定順/退会回帰を含む。

## 未解決とNo-Go

1. GASの`JSON.stringify`/UTF-16分割と新DB文字列のロスレス保存、古いSHA不一致版、元行番号・各行cells・外部リンクの実体について**現実の同一性は未証明**。今回の `json.loads` 可否を実復元可能と誤認しない。
2. `operation_audit`・4非FKアーカイブは実FKで保護されず、PII・権限・WORM・鍵epoch/独立監査・保管年限・復旧責任/失効証拠が未証明。D1だけではGoogle Driveや共有リンクの外部副作用を一括巻き戻せない。
3. 現GASの既存47 APIは `GAS_ONLY`、旧Sheets/FormからD1移行は**0件（実移送禁止）**、元2実D1・実業務Worker/GAS/Google Drive/LINE/LIFF・本人/管理者/残高・Secrets/本番は変更しない。保護PR #42/#96/#100/#102、親Issue #219/#227、未公開日程判断 #384維持。
4. 実D1 delete/recovery、既存アーカイブ公開、実データ移行・本番変更はユーザー別事前承認。架空検証・オフラインCIは実環境/実機成功の証拠ではない。

**次工程候補**：9表preimageに含まれる元行番号・試合状態JSON/UTF-16チャンク・閲覧リンク失効証跡の全量READ ONLY同値契約の整理。個人情報・本番・実削除は未承認のまま。

## 第86工程初回PRコードheadのオフラインCI

[PR #403](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/403) head `708a53617d20aced29b6e31305358792f679c392` の4/4 completed/success：[Phase86専用 #45042448343](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042448343)（Phase85〜74、47 GAS_ONLY、会計確定順・退会を含む）、[D1 schema #45042448284](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042448284)、[continuity #45042448277](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042448277)、[spec #45042448249](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042448249)。docs追記後のheadに関してはCIを再照合する。実D1・Worker/GAS/Pages/LINE/実機・本番成功ではない。

## 第86工程最終CI・検証main統合確定

[実装PR #403](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/403) は最終head `e8d76fdde59a04f6c957b0bd7677fc1094ba5ae1` で4/4 CI success：[Phase86 #45042531850](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042531850)、[D1 schema #45042531845](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042531845)、[continuity #45042531875](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042531875)、[spec #45042531831](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45042531831)。検証main `2f00755b727ec9e30060b21ff81c27549a296df5` へsquash統合済み。[Issue #402](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/402) closed。次のREAD ONLY小工程は[Issue #404](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/404)。GitHubと実D1/実Worker/GAS/Pages/実機・本番の確認は区別し、実サービスの動作成功をここでは主張しない。
