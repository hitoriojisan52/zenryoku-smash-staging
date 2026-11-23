# 第110工程：初期設定の再起動後READ ONLY照合（完全架空SQLite）

起点：2026/11/23 main `de88613f9093f831f789a75929c674d46dd5448a`、第109工程の[実装PR #465](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/465)／[引き継ぎ§291](SESSION_HANDOFF.md)、[Issue #467](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/467)。

## 目的と非変更範囲

第109工程の原子的Writerは架空コミット・操作ID/HMAC・session失効まで模擬したが、通信断後の新しい画面から**READ ONLYで登録結果の完全性を再照合**する独立候補はなかった。特にoperation監査だけを読むと、架空business witnessやreceipt欠損でも誤って「保存済み」と表示する恐れがある。

新[Phase110 READ ONLY Python候補](../d1-staging/phase110/restart-audit-reconcile-offline.py)は、既存Phase108+109の**一時SQLiteだけ**にmode=ro/query_onlyで接続する。Phase108のセッション・ブラウザー・CSRF・期限・現行role epoch・history_complete単一SELECTを実行したあと、同じSQLite読取トランザクションで全operation/receiptと架空admin/opening witnessを整合照合する。同期した状態を承認なしに新しいPOSTへつなげない。

## 照合契約

- 旧operationId、操作種別、期待世代、**元と同一の入力**、server側架空HMAC鍵を必要とする。新IDを採番しない。
- 第108の現行session/owner/role/CSRF/historyを満たし、世代0/1/2とrevision、全監査件数、操作順、receiptのowner/対象/世代、admin witness、opening witnessの金額/日付を突合する。opening日時・金額は現役の架空witnessからHMAC再計算して検証。adminの氏名入力はwitnessに保存しないため、**そのadmin操作のHMAC確認には呼出側の元入力が必要**。
- 全条件が一致すれば `{"status":"committed","writeAllowed":false,"retryAllowed":false}`。欠落/不明/権限失効/異内容/別操作ID/SQLエラーは `manual_review`。内部のtoken・名前・本人hash・金額・操作IDは応答に出さない。
- SQLite read-onlyフラグは実Cloudflare D1の同一スナップショット/署名認証/ネットワーク認可を保証しない。これは**実BFF/API/会員・残高の登録ではない**。

## 安全性と検証の境界

[専用オフライン回帰](../tests/check-d1-phase110-restart-audit-reconcile.py)で架空のadmin→再認証→明示2028-02-29/0円opening、応答喪失3回、別session・expired・CSRF・HMAC・異なるoperationId、receipt・履歴・admin/opening witnessの欠落/内容破損・epoch/role不整合とREAD ONLY不変を検証。専用[GitHub CI](../.github/workflows/d1-phase110-offline-restart-audit.yml)はPhase108/109、Phase101〜107、39/41/44〜48、47 GAS_ONLY、会計確定順・退会・25日ルールを回帰する。

**絶対No-Go**：47業務API全GAS_ONLY、旧Sheets/Form→D1移送0・禁止、既存2実D1/業務Worker/GAS/LINE/LIFF/Secrets/本番無変更。実LINE OIDC nonce/PKCE・Host-only Secure HttpOnly Cookie/CSRF、実D1 native CAS/atomic/backup/restore、実管理者・実opening・真正JST25日Cron・本番/切替は個別の事前承認。退役第95〜99のlive Cloudflare fixture workflowsは再有効化しない。未統合保護PR #42/#96/#100/#102、親Issues #219/#227/#419を維持。

なお本検証は**現行第109WriterのAPIに自動で接続されていない**。将来の統合前に両者の整合性チェックをサーバー側で強制し、結果不明の確認には真正本人認証済みのREAD ONLY APIと手動監査を設計する必要がある。実施前にユーザー判断が必要。
