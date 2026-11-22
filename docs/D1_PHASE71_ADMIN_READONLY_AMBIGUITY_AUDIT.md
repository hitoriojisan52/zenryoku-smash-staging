# 第71工程：外部添付の結果不明時・管理者READ ONLY調査（完全架空）

2026/11/22、起点検証main `03941dfe829d7165d4b7135a65cfb313e187d4e1`、[Issue #357](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/357)。第70工程の「外部ファイル保存前に唯一のclaimを記録し、結果不明なら再POSTしない」方式の後続。ユーザー承認[#341=A](D1_APPROVED_DELETED_PRACTICE_ARCHIVE_POLICY.md)と第69/70工程の新アプリ用stable anchor、immutable履歴、会計確定順を維持する。**本工程は架空SQLiteと別の架空Drive DBだけ。新しい実D1/Google Drive/既存GAS/業務Worker/LINE/LIFF、本番への変更・移行・デプロイはしない。**

## 調査の認証とプライバシー

- `inspect_unknown_receipt_read_only(app,drive,admin,auth,practice_id,ledger_row_id,operation_id)` は現時点のsession/fence、退会・無効化・管理者降格を検証する。**現役管理者のみ**、本人/権限が無効なら即拒否。当番担当や一般会員は閲覧不可。別の現役管理者が、当初アップロード者のclaimの有無・現時点の外部証拠を照合できる。ユーザーが指定した日程＋ledger anchor＋operationIdの三者が一致しない場合は、存在を列挙させず拒否。
- 架空アプリD1をread transactionで読み、別の架空Drive DBを `SELECT` のみで照合。出力は**判定・監査stage件数・claim有無・外部一致の真偽**のみ。旧/現LINE ID、管理者/登録者氏名、ファイルalias/参照ID、ファイル名、bytes、公開URL、PIIは返さない。
- read transactionが成功してもファイルの長期保全・外部Driveとの分散atomicは保証しない。外部を読んだ直後にACL/ファイル本体が変化するTOCTOUもあり得る。既存のPhase70 observe/attach は**再び**外部証拠と現セッション/会計版を検査する。

## 判定（すべて操作許可ではない）

| READ ONLY返却分類 | 意味・必須後続 |
| --- | --- |
| `HOLD_NO_EXTERNAL_CLAIM` | 準備したが外部要求のclaim未作成。調査は新規upload権限を付与しない |
| `HOLD_EXTERNAL_UNKNOWN` | 外部要求のclaim済みだが模擬外部ファイルを確認できない。**不存在と断定しない・再POSTしない・日程削除禁止** |
| `HOLD_EXTERNAL_UNAVAILABLE` | 外部ストレージ照合自体が使用不可。再POSTなし・保留 |
| `HOLD_EXTERNAL_MISMATCH` | 外部親・ACL・名称/MIME・SHA・bytesなどが事前証拠と不一致。操作/削除禁止 |
| `HOLD_INTERNAL_INTEGRITY` | immutable stage/claim/terminal/archiveが整合しない。操作/削除禁止 |
| `HOLD_LEDGER_CAS_OR_ARCHIVE` | 会計版・確認済み状態やanchor active条件が満たせない。操作/削除禁止 |
| `VERIFIED_PENDING` | 外部模擬Driveに正当なファイルを確認。**別の既存Phase70 observe/attach経路で、操作を実行する本人が再認証・CAS/証拠を再照合する必要あり** |
| `VERIFIED_OBSERVED` | 現時点の観測結果は正当、正式attachは別の再検証付き業務処理のみ |
| `VERIFIED_ATTACHED` | 添付のimmutable terminal/event/現在会計履歴まで整合。READ ONLY判定のみ |
| `VERIFIED_ARCHIVED` | 削除後のimmutable archive＋参照manifest/履歴SHAが一致。READ ONLY判定のみ |

**すべてのレスポンスで `deletion_authorized=false`、`upload_retry_authorized=false`、`automatic_resume_authorized=false`。** 単なるファイル不存在をもって外部claimを解除・上書き・取り消し・再POSTしない。アーカイブは一般公開/自動復元/期限消去をしない。

## 実装・回帰

- [第71工程READ ONLYモジュール](../d1-staging/phase71/fictional_admin_receipt_audit_readonly.py)：Phase70の既存一度限りclaim/状態CAS/外部親ACL/hash照合と第69のimmutable archive検証を**読み取り専用で再利用**。元コードの添付・日程削除処理や実DB schemaを変更しない。
- [専用テスト](../tests/check-d1-phase71-admin-receipt-audit-offline.py)：claim前、claim後の外部0件、通信応答のみ消失、verified pending/observed/attached/archived、外部親・ACL・mime/SHA/bytes・欠損、会計版変更、別管理者/一般/降格/fence失効、target/op不一致、８並列同時read、DB/Drive `total_changes`不変、操作禁止とimmutable stage/claim保持。
- [CI](../.github/workflows/d1-phase71-admin-audit-offline.yml)：第71専用テスト＋第70〜59のオフライン回帰、旧会計確定順/退会と現47 API `GAS_ONLY`、仕様優先/開発継続をPRで確認。

## まだ許されないこと・将来の判断

- 実Cloudflare native D1/GAS/Worker/Google Drive/LINE/LIFF・実本人/管理者/残高・旧Sheets/Formからの移行は0、デプロイ0、47 APIの`GAS_ONLY`切替なし。本番適用は個別事前承認。
- 実ファイルが確認できないclaimの**解除/再試行を許可する客観的な証拠**（外部監査ログ、二重保存確認方法、権限/バックアップ/長期管理、監査者分離、再送操作の責任）を確定するまでは、操作はHOLD。設計時点で無期限保管/自動削除・無制限公開を決めない。
- ストレージ障害や外部ファイル発見遅延、実Drive APIの権限、個人情報暗号化/長期バックアップ、実D1のatomic batch、実機・実LINE Web OIDCは別課題。**オフラインCI成功は実データ接続・実サービスの動作証拠ではない。**
- 親Issues #219/#227と保護PR #42/#96/#100/#102維持。第71工程に限っては**READ ONLY分類のみ**、請求額・集金額・残高・日程確定順を一切変更しない。

CI合格後にのみ検証mainへ統合し、GitHub Pages/実業務環境/実機を区別して引き継ぎへ記録する。
