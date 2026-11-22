# 第62工程：新アプリ日程公開・立替メタ・領収書参照の原子性 — 完全架空オフライン
記録日: 2026-11-22。第61工程（Issue #319 A・#318 B承認、PR #330統合）に続く、**実環境へ適用しない研究/契約試験**。

## 現GAS業務ソースからREAD ONLY照合したルール
- `gas-staging/コード.gs` `scheduleData_/scheduleRows_/scheduleChange_`: 新規日程は当日以降/同日1件、`PR-...`固定ID、`place`1–100字、備考200字以内、料金の時間区分は2/3/4（開始終了の実時間とは独立）、時刻は正規化し終了>開始。追加時は未公開(`enabled=false`)、版1。公開前編集は版CAS、公開後編集禁止、関連データ・削除アーカイブ残存なら編集禁止。
- 同 `scheduleChange_(confirm)`: 後日に**確定済み収支行**があれば公開を拒否。公開と同時に`P-<practiceId>`の未確定会計行を0円・固定IDで**1件**だけ作る。既存行がある場合はdate/kind/place/practiceId整合を確認。将来の開催日を公開しても集金・収支確定は開催日前には不可。確定済み残高の変更禁止、日付→kind→rowIdで計算する既存順序を保持。
- 同 `scheduleDeletePlan_/scheduleDeleteExecute_`: 削除は連動する出欠/集金/現金/試合/共有/ビジターと削除アーカイブを前提とする。今回の架空候補では **delete未実装でfail-closed**。現GASでの削除動作を禁止する変更ではない。
- 同 `mutateLedger_`: 立替精算は`item`/立替者`payee`/正の支出金額を要求し、表示名`立替精算：費目（立替者）`、集金額0。その他は表示名＋集金額/支出のどちらか1円以上。古い精算日に後日の確定済み会計行がある場合は拒否。今回の架空試験はaddのメタ範囲のみで、edit/delete/confirmはPhase59/60の別試験を維持。
- 同 `receiptUpload_/receiptDownload_`: 添付は`practice`か`reimbursement`行のみ、確定済み不可、行版一致、1.5MB以内、PDF/PNG/JPEG/WebP拡張子・MIME・先頭バイト一致。添付先の保存親フォルダは現行**検証環境限定の事前承認済みDrive構成**を使用。別領域へ無断移設/ACL変更/公開リンク作成禁止。既存領収書の置換時も旧証拠を安易に削除しない。今回の架空候補は**ファイル実体を扱わない**。
- 既存のサーバー側業務`requireDuty_`/操作ID監査/版/ScriptLock/残高計算と第61工程の権限epoch/セッションを保護。

## 完全架空の成果物と合否
- [仮想単一DBモデル](../d1-staging/phase62/fictional-schedule-receipt-schema.sql) と [サーバー演算候補](../d1-staging/phase62/fictional_schedule_receipt.py)、[回帰](../tests/check-d1-phase62-schedule-receipt-offline.py) は、古い`0002_business_skeleton`を**空のテスト足場のみ**にするPhase61架空ローカルSQLiteに、別名`p62_*`の実データ0件から作成する。原則：`BEGIN IMMEDIATE`で本人・admin/当番・epoch・操作IDとpayload/版/金額・日程・監査を同一ファイルで判定、エラーは全rollback。
- 日程追加→未公開→確定時の1架空収支行、二重日程ID/日付拒否、未来日/過去日/時間区分、公開後の編集拒否、後日確定済み会計行の保護。監査INSERT失敗で日程と会計行が両方戻る。
- 正の立替精算額・費目/立替者、その他収支、同日収支順、確定済み残高保護、添付可能な行kind・版・偽造ストレージ証跡/ファイルメタ/置換時の旧ファイル参照履歴、監査障害時に紐付けと保存メタが同時にrollback。
- 8並列同一操作IDに対し1回のみ公開し、残り7回は**保存結果のREAD ONLY照合**。未知のPOSTが成功したと推測して自動再送する実装はなし。
- 原料となるGoogle Drive領収書・実PDF/写真、実フォルダ権限、ストレージAPI、Cloudflare D1 native binding、実OIDC・ブラウザー・端末を**一切実行/操作していない**。

## 実装前に判断を必要とする外部ストレージ境界（未決）
現行検証GASは既存の承認済みDriveフォルダとOAuth上で保存/取得する。一方、将来のWorker+D1中心の運用には、ファイル実体を **Google Driveで引き続き扱う** のか、**Cloudflare R2等の別ストレージへ新規保存する** のかを別途設計・選択する必要がある。変更には公開範囲/アカウント権限/費用/失敗時の再照合/残存旧領収書/バックアップ・削除方針が影響する。**この第62工程はどちらも選択/適用していない**。特に、外部ファイル保存とD1行更新を1つのDBトランザクションで完全原子化できたと主張しない。後続は「準備→D1 CASで参照公開→未参照ファイルのみ安全な手動掃除/照合」の二段階設計と権限監査が必要。

## No-Go
旧Sheets/Forms/古いGoogle DriveファイルからD1への移送0、47業務API GAS_ONLY、既存Worker/GAS/元2D1/実LINE/LIFF/検証画面/本番の変更0。実管理者・実残高・実LINE認証・実Cloudflare migration・本番/業務API切替は別途明示承認。Phase61の#318=Bに従い退会中断用HMAC追加保持もなし。
