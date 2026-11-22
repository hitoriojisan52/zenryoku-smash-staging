# 第84工程：日程削除の全20候補テーブル従属性とpreimage不足（READ ONLY／No-Go）

起点：2026/11/23 main 5fc6f409a5047bb4bb4a1349575a48228ee51d45、[Issue #397](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/397)、第83工程PR #395/#396。

## 20テーブルと日程依存性：候補D1 schemaを直接調査

[d1-staging/migrations/0002_business_skeleton.sql](../d1-staging/migrations/0002_business_skeleton.sql) をSQLite :memory:へ読み、sqlite_master/PRAGMA foreign_key_list から直接抽出。旧SheetsのデータやPIIはコピーしない。

| 区分 | 候補D1表 | 現GAS削除との関係 |
| --- | --- | --- |
| 親（1） | practices | 練習日程の行 |
| 日程への直接FK（8） | attendances, ledger_rows, match_sessions, match_revision_chunks, match_operation_audit, guest_links, cash_audits, visitor_requests | 出欠回答、全体収支管理表、試合セッション、試合版管理、試合操作履歴、閲覧リンク、現金確認記録、ビジター申請 |
| 日程への間接FK（1） | payments → attendances → practices | 集金記録。**出欠回答より先に集金記録の子を保全・処理**する必要 |
| practice_idあり、実FKなし（4） | practice_delete_archive_chunks, participant_action_archive, match_delete_archive_chunks, visitor_decision_archive | 削除前preimage・参加者操作・試合削除・ビジター判断の証跡。無断削除禁止 |
| 操作監査（1） | operation_audit | target_idはFKではない。監査・冪等性を維持 |
| 日程FKなしのマスタ・履歴（5） | members, duty_teams, team_memberships, registration_requests, withdrawal_history | 日程削除と無関係に保存。本人・退会・管理者履歴を保護 |

合計20表。日程FKのない表を、無関係・削除してよいと解釈しない。operation_audit.target_idやアーカイブのpractice_idはFK制約がないため、孤立・重複・操作ID再利用は別の監査/アプリ制御が必要。

## 現GAS SCHEDULE_DELETE_TABS_ の8タブ照合

| GASのタブ | 候補D1 | 重要な保護 |
| --- | --- | --- |
| 出欠回答 | attendances | paymentsの複合FK親 |
| 集金記録 | payments | 出欠より先に保護・削除 |
| 現金確認記録 | cash_audits | 金銭確認の記録 |
| 試合セッション | match_sessions | 進行・ロック |
| 試合版管理 | match_revision_chunks | UTF-16 chunk/hashの保持 |
| 試合操作履歴 | match_operation_audit | 操作監査とactor |
| 閲覧リンク | guest_links | token_hash失効、外部共有 |
| ビジター申請 | visitor_requests | 本人別PIIと承認記録 |
| 追加の会計表 | ledger_rows | opening/confirmed行は削除拒否、balanceRecalc_で確定済み残高を維持、receipt_file_idは外部Drive参照 |

現GASは削除前に上記8タブ・会計・開催情報のpreimageをpreparedとして保存→flush後に関連行を逐次削除する。D1の実FK制約・外部WORM・Drive・結果不明時の照合は同一視できない。

## 第83工程の架空モデルとの差

- 第83工程が架空トランザクションで削除までモデル化した直接FK表はvisitor_requestsとledger_rowsの2表だけ。**残る直接FK6表と間接FK payments の計7表が未対応**。今回も削除実装ではなく依存性を確認するREAD ONLY工程。
- 架空SQLiteにattendancesとpaymentsを作ると、日程親の先行削除も、paymentsを残したattendancesの先行削除もFKで拒否される。これは実Cloudflare D1の実行・性能・rollbackの証明ではない。
- 履歴アーカイブ4表＋操作監査1表には日程FKがないため、削除してもDBの参照違反にはならない。**削除・復元・PII公開の権限を新規に付与してはいけない**。
- ledger_rows.receipt_file_idはDrive外部参照。match_revision_chunks.state_json_chunk、guest_links.token_hash、監査WORM・確定順・操作ID単回消費・退会後の本人履歴も独立した保護対象。

## テスト・No-Go

[専用テスト](../tests/check-d1-phase84-delete-dependency-inventory-offline.py)は現在のGASと候補schemaの実ソースを読み、20表/8直接FK/1間接FK/4非FKアーカイブ/8GASタブの同値を診断する。架空SQLiteのみでFKの拒否を検証。Phase83〜78、Phase77〜74、47 GAS_ONLY、会計確定順・退会もオフラインCIで回帰する。

**固定禁止**：旧Sheets/Form→D1移行0、現47業務API GAS_ONLY、元2実D1・業務Worker/GAS/Google Drive/LINE/LIFF・実本人/管理者/開始残高/Secrets/本番の接続・変更なし。未統合保護PR #42/#96/#100/#102、親Issue #219/#227、未公開日程判断 #384維持。実D1移行・実削除・実復旧・アーカイブ公開は別ユーザー事前承認。

## 第84工程 CI確定（2026/11/23）

[PR #398](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/398) 最終head `1bc33950025c4eb78195c8431471ce1ad8ab89ff`で [Phase84専用 #45041039162](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45041039162) と [継続性 #45041039113](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45041039113) **2/2 success**、検証main `fd6215ae1447c476cc9d20ce0e552d899be38be6`に統合。schema単独CIは未発火。実D1/Worker/GAS/LINE/実機/本番の検証ではない。
