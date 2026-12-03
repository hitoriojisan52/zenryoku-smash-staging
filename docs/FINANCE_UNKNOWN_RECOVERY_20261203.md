# 会計操作保存結果不明の安全復旧（#838 GEN26）
2026-12-03 ユーザー実機：#869の端末診断に会計操作記録残存。領収書一覧0、2回アップロード申告。操作種別/実保存結果未確認。
ユーザー承認：会計操作の照合、確定済自動復旧、管理者終了、元操作永久再送禁止、更新・監査。実データの終了と本番は別承認。
## GEN27
GEN26 CI 3/4：架空その他収支ID形式不一致（R-ではなくO-）。既存入力制限保持。全6writerの再送拒否、INSERT/UPDATE OR REPLACE保護、stage限定外側Worker/BFF、端末証跡保持と明示確認UI、監査表示の候補を追加。専用flagは未設定。D1構造と配備ゲートの結合、現行CI/実環境/実機は別判定。
## GEN28
GEN27 CI3/4: audit route inventory ordering only. GEN28 sorted inventory, exact 0→3 schema plan/rollback/no-retry, setup/audit HMAC witness, outer anonymous gate, client exact target+terminal+fresh snapshot, Chromium confirm/cancel. First rollout keeps flag off; no DDL execution path yet. Separate first-attempt stage activation after successful code-only rollout.
## GEN29
GEN28 CI4/4, #871 merge 68c98902, flag-off Worker 47055372957 / Pages 47055371087. Dedicated one-time activation branch, proven prior successful Worker job, no intervening stage run, explicit fresh-main and strict quota with conservative additional 500000 reads/1000 writes, Time Travel, snapshot including cash, exact 0→3 finance guards and 16 existing receipt guards retained, binding and anonymous 401. Do not merge activation until latest CI and prior deployment success. No actual closure or production.
## 不変条件
- 既存6種の会計writerは操作IDを原子的な監査INSERTとNOT EXISTSで保護。元IDを新規finance.close監査で占有する。先行commitを優先、他人/別操作/不整合は拒否。元操作を再送しない。終了は未保存証明ではない。
- 旧finance journalにmemberIdが無いため元操作者はnull、終了者のみ実認証管理者。本人・開発者制御はBFFとDB batchで再確認する。照合proofは対象・終了者・時刻をHMAC結合、5分。画面に生IDやproofを表示しない。
- immutable INSERT/UPDATE/DELETE guardsの完全一致必須。結果不明時は照合のみ、無条件再送禁止。会計・現金・収支・領収書・残高の行を変更しない。
- GEN26はオフライン候補。実schema変更・route公開・flag有効化なし。続き：実6writerの競合/原子性回帰、outer/BFF stage-only権限、audit projection/全体schema witness、端末exact照合・UI、配備計画/strict quota/Time Travel、fresh main/排他、実機。実データ終了は個別承認。

## GEN30 — successor flag-off deployment proof
The previous source 47055372957 is superseded by actual stage Worker run 47057218094 / job144084100845, source main 57105a6f8cf3838ea16642ef2e54d4f9302d97ac (#873), workflow428600337. Exact five job outcomes and required successful steps 4/11/12 observed. Main 39422c386ddc47ec1c29ee6c6120f60ab0f4977c is 4 commits ahead, only quota evidence/report/tests and ACTIVE_TASK changes. Updated fixed proof and rejection fixtures; local Node 12/12 mocked GitHub metadata checks on exact candidate module (length5991 checksum598705436). CI pending; runtime metadata, no intervening run, actual current-main, fresh strict quota and exclusion remain mandatory. No merge, activation, real record closure or production.

## GEN31 — actual snapshot inventory fix
GEN30 CI2/2 succeeded, but inspection of the real activation path found cash_audits appended after withdrawal_history, always rejected by the strict sorted digest before DDL. Move cash_audits into lexical order via the same exported inventory helper used by activation; preserve the original receipt-only inventory and strict digest validation. Add real SQLite fixture for previous rejection and cash-only change affecting only the finance digest. No gate or business data change. Full CI pending; #874 shared-script merge preview must include this fix. No live activation.
