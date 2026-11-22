# 第85工程：日程削除の未対応7表preimage・非FK監査のREAD ONLYゲート（No-Go）

基準：2026/11/23 検証main `e06f6ba51cbaf2e55721a94c403aeb1d36a84517`、[Issue #400](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/400)、第84工程[全20表の確認](D1_PHASE84_FULL_DELETE_FK_INVENTORY_NO_GO.md)。

## 変更範囲・継続する既存仕様

現行 `gas-staging/コード.gs` の `scheduleDeletePlan_` はconfirmed/opening収支を拒否、`balanceRecalc_` で保持済み確定残高を保護する。`scheduleArchivePrepare_` は関連8タブ、会計・日程行のpreimageを分割してprepared保存し `SpreadsheetApp.flush()`、`scheduleDeleteExecute_` は日程を非公開化した後に関連行・親行を削除し、最後にcompletedにする。Google Sheets逐次処理とD1同一トランザクションは同一保証ではない。

現候補D1 schemaではGAS8タブに対応する次の順序でpreimageを保護する必要がある。GASの削除順を無断で変更する意味ではない。

| 安全な保全・削除参照依存順 | 旧GAS対象タブ | D1候補と停止理由 |
|---|---|---|
| 1 | 集金記録 | `payments` : `attendances` の複合FK子。出欠より先に保全 |
| 2 | 出欠回答 | `attendances` : 日程親FK。関連集金を未保全なら停止 |
| 3 | 現金確認記録 | `cash_audits` : 金額・確認時点・操作者・差異 |
| 4 | 試合操作履歴 | `match_operation_audit` : 履歴と操作ID・actor保護 |
| 5 | 試合版管理 | `match_revision_chunks` : revision、chunk_index/total、SHA-256、UTF-16 |
| 6 | 試合セッション | `match_sessions` : active_revisionの参照・進行ロック |
| 7 | 閲覧リンク | `guest_links` : token_hashの失効・外部共有リンク |
| 8 | ビジター申請 | `visitor_requests` : 個人情報・申請/承認・一般画面は自動復元しない |
| 9 | 会計表 | `ledger_rows` : opening/confirmed保護・外部Drive領収書参照 |

第83モデルは上記の `visitor_requests` と `ledger_rows` だけを架空処理対象とした。他の7表について保全がない段階で削除を許可してはならない。

## オフライン架空実装と診断規約

- [read_only_delete_preflight.py](../d1-staging/phase85/read_only_delete_preflight.py) は **SQLite :memory: 以外を例外で拒否**。対象日程IDも `SYN-` に限定する。実D1・現Worker・GAS・LINE・Google Driveに接続しない。
- `review_read_only` はSELECTとPRAGMAだけを実行し、削除・UPDATE・DDL・再POSTを含まない。戻り値はテーブル別件数と固定の停止理由だけ。氏名/生トークン/監査本文・snapshot payloadを出力しない。
- `fictional_manifest` は架空行から作る比較用のハッシュであり **アーカイブの実在・固定化・第三者証明・保存順序を証明しない**。アーカイブ証拠の署名・WORM・外部Drive・独立監査・operationId/CASと実LINE本人権限が未検証なら、見かけ上全行のハッシュが一致しても `real_go=false`／`delete_go=false`／`restore_go=false`／`pii_access=false`。
- payments→attendances→practicesのFK順序違反を架空SQLiteだけで拒否。試合チャンクの欠落/番号重複/不正SHA表記、active_revisionの消失、guest_links未失効、confirmed/opening会計と領収書外部参照を検出する。現実の試合UTF-16 hash同値とリンク外部失効は未証明として明示的No-Goのまま。
- `practice_delete_archive_chunks`、`participant_action_archive`、`match_delete_archive_chunks`、`visitor_decision_archive` の4表と `operation_audit.target_id` は **FKがない**。存在・同日程ID一致だけでは保全の完全性・改ざん防止・退会後の監査を保証しない。PII開示権限・WORM保持・アーカイブの復旧処理は今回実装しない。
- [Phase85テスト](../tests/check-d1-phase85-delete-preflight-offline.py) は候補20表SQLをそのままメモリで実行、架空7+2表全件、別日程混入防止、旧2表のみ保全時の残7不足、全ハッシュ一致でもNo-Go、query_only診断、変更によるハッシュ不一致、試合チャンク欠落/活性版欠損、FKの危険な親先行削除拒否、ファイルDB接続拒否、PIIを含まない出力を確認する。
- [専用CI](../.github/workflows/d1-phase85-delete-preimage-readonly-offline.yml) はPhase84〜74、47 GAS_ONLY、全体収支確定順・退会を同じPRで回帰する。成功ログは実D1/Worker/Pages/LIFF/実機・本番の動作証明にならない。

## 残る実移管停止条件

1. **認可と監査**：有効本人/現権限/operationId/単回消費・WORM監査、削除途中/結果不明・復旧操作の独立権限、アーカイブの保管先・保持方式・鍵・改ざん検知を確定・実証するまでNo-Go。
2. **FKと整合**：全9表の完全preimage、試合のactive pointerとUTF-16 SHAの実同値、出欠/集金の依存削除、確定順・収支残高が個々の記録でも不変である実証までNo-Go。
3. **外部副作用**：共有リンク失効・Drive領収書・個人情報・WORMはD1単体トランザクションでは一括rollbackできない。実障害注入とリカバリ証拠なしにGOとしない。
4. **仕様差と公開**：削除済みビジター履歴を一般画面に自動復活させない。未公開(enabled=false)の日程一覧表示の現行動作は[判断待ちIssue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)のまま。
5. **承認境界**：旧Sheets/Form移送は**0件・引き続き禁止**。現47業務APIは `GAS_ONLY`。元2実D1/業務Worker/GAS/Google Drive/LINE/LIFF・実管理者・実残高/日付・Secrets/本番・実機は不変更。実接続・実削除・復元・移行・公開はユーザー別承認制。保護PR #42/#96/#100/#102、親Issue #219/#227を維持。

第85工程は**READ ONLYで停止理由を検証する工程**であり、日程削除移管の完了ではない。

## 第85工程 PR初回headのオフラインCI実測

[PR #401](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/401) 初回実装head `82117d6c7dcaf9d4e9e0700c03a2cfb001abbf50`：
[Phase85専用 #45041857813](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45041857813)、
[D1 schema #45041857727](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45041857727)、
[continuity #45041857730](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45041857730) **3/3 completed/success**。Phase85専用CIはPhase84〜74、47 GAS_ONLY、会計確定順・退会のオフライン回帰を含む。Docs最終追記後のheadに別途CIを照合する。既存GAS/業務Worker/実D1/Google/LINE/LIFF/実機/本番を検証したという意味ではない。
