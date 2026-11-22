# 第72工程：結果不明添付の管理者レビューを不変監査に記録（完全架空）

2026/11/22。起点の検証main `d01876409d8ce5118e53ba88c815b854a7583d39`、[Issue #360](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/360)。第71工程の現管理者READ ONLY分類を前提に、**「調査した事実の不可変保存」と「操作の許可」を明確に分離**する新アプリ将来用の架空候補。今回も実Cloudflare D1のmigrationではない。Google Drive・GAS・業務Worker・LINE・LIFF・実会員/実管理者/実残高・本番は不変更。

## 既存保護と変更するところ

- 継承：[#341=A](D1_APPROVED_DELETED_PRACTICE_ARCHIVE_POLICY.md) の新アプリ日程削除前preimage/領収書参照IDをimmutableで保持し、現在管理者のみREAD ONLY。#333=AのDrive実ファイル/ACL不変更、#318=B・#319=A、Phase69〜71のstable anchor/immutable terminal/history、元47業務API `GAS_ONLY`と会計確定順/退会/当番権限を維持。
- 新設：`d1-staging/phase72/fictional-admin-review-ledger.sql` は架空DBにのみ `p72_admin_review_event` テーブルを追加。別のreview operation ID（PK）・元upload operation ID（FK）・対象日程/安定ledger anchor・管理者ID・現fence版・セッション結合値の**要約SHA**・外部証拠を含む**サーバー観測要約SHA**・安全分類と結果JSON・**監査event SHA**のみを記録。生cookie/token/ファイルbytes/外部URLは保存しない。DBトリガはレビュー更新/削除を禁止し、挿入時のactive admin/fence/元アップロード操作とanchorの一致を検査する。
- `review_preview` は現役管理者session/fence/roleと日程/ledger/operationの一致を架空D1 read transactionで確認。第71分類を**同一読み取りトランザクション内で再利用**し、外部模擬DriveとD1/operation/claim/監査ステージ/参照/保存証拠のスナップショット要約SHAを返す（ファイルID等は返さない）。`recording_authorized=false`、`upload_retry_authorized=false`、`deletion_authorized=false`。
- `record_review` は先のpreviewと一致するexpected SHA/分類だけを受け、**新たに** `BEGIN IMMEDIATE` 内で現在の管理者権限・session/fence・同一対象・現外部証拠・元監査状態を検証し直し、まだ一致する場合だけ**新しい監査イベントを一つ**commitする。監査挿入が失敗した場合は丸ごとrollback。元の `p70_upload` pending/observed/attached、`p70_external_upload_claim`、`p70_stage_event`、Phase69/70領収書・会計行・削除アーカイブ・外部ファイルを一切更新しない。
- 同じreview IDで同一管理者・現session epoch・対象・同じサーバー証拠なら**1件保存＋再送時READ ONLY同値照合**。別の人/版/対象/証拠/時点で使い回したIDは**拒否**。別review IDで別管理者が同じ元添付を調査した場合は、独立した不変監査履歴を保存する。古い監査イベントはあとから外部が消え/変造しても履歴として保持するが、**同じIDの古い証拠を新しい許可として再利用させない**。
- 現在管理者だけが `read_review_count` でイベントSHA・要約JSON・許可falseを検証し件数のみ閲覧可能。各監査の管理者ID・session SHA・元ファイル情報/operation IDは一般表示しない。

## 正しいNo-Go分類と外部２システムの限界

| 調査結果 | 監査へ保存できる事実 | 実操作可否 |
|---|---|---|
| `HOLD_NO_EXTERNAL_CLAIM` | 準備だけの状態の調査時点 | **再POST/削除許可なし** |
| `HOLD_EXTERNAL_UNKNOWN` | claim済み・外部結果が確認不能 | **外部不存在と断言せず再POST禁止** |
| `HOLD_EXTERNAL_UNAVAILABLE` | 外部システム調査不能 | 保留・再試行禁止 |
| `HOLD_EXTERNAL_MISMATCH` | 親/ACL/bytes/hash等が一致しない | 調査証跡のみ、ファイル修正/権限変更しない |
| `HOLD_INTERNAL_INTEGRITY` / `HOLD_LEDGER_CAS_OR_ARCHIVE` | 内部監査・会計版/状態が不整合 | 取引/削除禁止 |
| `VERIFIED_PENDING/OBSERVED/ATTACHED/ARCHIVED` | その読取時点で証拠が一致したことのみ | 記録による自動継続はない。必要なら既存Phase70の独立認証/CAS経路が再検証 |

**全レビューで** `deletion_authorized=false` / `upload_retry_authorized=false` / `automatic_resume_authorized=false`。一度限りのclaimを消す・公開URLを発行する・Drive再POST/自動復旧/固定保管期間を導入する権限は与えない。

外部DriveとアプリD1は独立しており、DB transaction内でDriveの行を照合したとしても**両システムを原子化できない**。観測後すぐ外部ファイルが変更されるTOCTOUは残る。要約SHAはこの架空DB内の事故/整合性照合用であり、実システムではサーバー秘密鍵によるHMAC、鍵ローテーション/アクセス制御/監査と独立の改ざん防止が別途必要。生成した架空SHAに本番での証拠・真正性を断定する意味はない。

## ソース・回帰・本番No-Go

- [架空候補schema](../d1-staging/phase72/fictional-admin-review-ledger.sql)、[調査記録モデル](../d1-staging/phase72/fictional_admin_review_audit.py)、[専用回帰](../tests/check-d1-phase72-admin-review-audit-offline.py)、[CI](../.github/workflows/d1-phase72-admin-review-offline.yml)。第71既存分類に `_existing_tx` 内部引数を追加して同じREAD ONLY分類を監査書込トランザクションで再使用。既存単独READ ONLY APIは変更しない。
- テスト：claim前/後・外部欠損・外部ACL改変・別管理者・一般会員・現管理者降格/fence失効/異なる対象・8並列同review IDの1新規＋7照合・外部証拠変更後同ID再送拒否・監査書込障害rollback・SQL不変トリガ・archive後READ ONLY監査・元イベント/操作/会計/Drive不変を確認。さらにPhase71〜59、47 GAS_ONLY、会計確定順/退会を専用CIに含める。
- 旧Sheets/Form→D1移行0、現47 API `GAS_ONLY`。元2実D1、業務Worker/GAS、実Google Drive/LINE/LIFF/実会員/実管理者/実残高・本番/実機不変更。実native D1・実Drive接続やbackup/PII暗号化/正式認証/実権限・本番反映は別事前承認。
- 次の段階で必要なものは、外部Driveの証拠取得権限/監査ログ、マニュアル判断基準、法令・個人情報保護、バックアップ/復元と実nativeの不整合シナリオの審査。**実外部の不存在が確認できたように見えても、現時点で二度目のPOSTを許す設計にはしない。**

CI成功時のみ検証mainへ統合。Pages成功とWorker/実D1/実Google Drive/LINE実機の動作成功は別々に記録する。
