# #838 第2段階（V2確定拒否）
**以下GEN3〜5の隔離試作時の制限は履歴。GEN6以降は承認済み検証配備のみ、全安全ゲート通過時に実行可。本番・実データ復旧は禁止。** #839第1段階検証配備済み。既存1件の署名診断は unknown/none/none、未保存の証明ではない。legacy解除なし。
- 新しい RV2- + receipt.drive.v2 ドメインHMAC marker と protocol:2 で旧v1の形式から分離。旧routeはRV2を拒否。元claimのrequestHashと元行版・添付を再計算・照合。既存の署名transportと権限を維持。
- 全体排他、永続予約・読戻し、read-only前確認、確定拒否・読戻し、HMAC証明。POST開始以降の例外、欠測はunknown。拒否の再照合は署名証明のみ。v2 fenceを期限で削除しない。容量枯渇は外部送信前に停止、GC別設計。
- 新 receipt.abort 終端は元監査と不可分に照合。金額・行版・既存添付を変更しない。10→13 triggerは架空SQLite候補。SQLはHMAC検証の代替ではない。
- protocol.cjs/migration.cjs は未接続の再利用候補。実GAS/Worker/D1、実DDL・実データ操作なし。既存v1には適用不可。次：実署名route・meta検証・write直前照合・v2 read/find、容量/鍵/ロール、upload/lookup/review/management、同版abortと成功履歴のcustody、archive、端末journal、#835監査統合調整、exact migration gate/配備順/後方互換、既存47 GAS_ONLY・本番生成物同一、全回帰。SQLだけの先行適用禁止。保存済未添付は別の厳密な復旧経路が必要。実業務データ変更は別承認。

## GEN4 actual signed adapter candidate
実GAS sourceのV2専用probe/create/proof actionとWorker署名transportを接続し、共通POST/検証を再利用。本番生成物byte同一を確認。v1 createはRV2 marker拒否、read/find/trashは両方対応。予約・確定拒否・開始・完了は永続保持、300KB安全容量上限、前送信の限定ACL/対象/権限拒否のみ証明。署名応答再取得はread-only。実D1/runtime有効化なし。次はWorker claim/abort・custody・端末journal・正確なDDL/配備ゲート。

## GEN5 runtime wiring candidate
実Worker upload/lookup・端末journal・監査HMAC・receipt custody・review/management・配備witnessに接続。実行は検証固有の APP_NATIVE_RECEIPT_RECOVERY_V2=true と10→13の正確なschema確認が前提。binding未設定。実DDL/実データ操作なし。配備script migration/activation/allowlist・異常終了時保護・実配備順・並行監査#835の最終整合は残る。統合禁止。

## GEN6 deployment and parallel audit candidate
現行10 trigger完全一致・署名v2 readiness・旧V1履歴保持・Time Travel point・既存厳格70%/NO_DATAと追加予約・最新main照合・一回の原子DDL・13 trigger/業務snapshot照合・専用bindingの候補。#835監査表示へ未保存終了記録の区分追加（UIは署名証明そのものではない）。実操作未実施。配備は全CI・自己レビュー・最新main/排他/予算確認後のみ。旧pending解除なし。保存済未添付の実データ復旧は別承認。

## GEN7 統合・配備判定（2026-12-03）
GEN6 `2b4bc90425ee1e62fa4ce3bfb327887ffd68f125` CI6/6成功、実ソース架空DB/署名GAS/Chromium、原子DDL/rollback、#835履歴整合。実機・実配備とは区別。検証専用の一回限りactivationのみ（最新main、厳格70%/NO_DATA、予約余裕、署名V2 probe、10→13完全一致、Time Travel bookmark、業務snapshot一致、専用binding）。既存データ変更・旧pending解除・本番反映は行わない。保存済未添付は別途厳密な復旧経路と別承認。実配備の成否は実ログで確認する。

## GEN9 pre-DDL stop recovery
#842 integrated 1aec7dad; GAS/Pages success; Worker run47009166072/job143922905300 failed at RECEIPT_RECOVERY_MAIN_CHANGED before DDL, quota 352793 reads/231 writes within reserve. Retire original activation marker; new resume marker requires exact original run/job/log positive evidence bound to fresh run/SHA before any remote action. Fresh exact 10 triggers, no V2 history, flag absent, signed v2, latest main, quota and transactional checks unchanged. No old-run rerun, actual data repair, or prod. #840 ordinary recovery remains separate.

## GEN10 positive recovery isolated candidate
Stage V2 only, original actor lookup completes same original intended upload with signed positive file evidence, script lock, complete trash-inclusive search twice, current ACL, independent content digest, exact prior custody and pending claim CAS. No external write, no new authority, no V1 resolution. Actual data changes separately approved; no merge/deploy while #845 result unknown. Normal production GAS bytes identical. Capacity warning/retention remain separate; no expiry of uncertain fences.

## GEN11 real-device failure / approved scope isolation
#847 stage deploy succeeded; user reported legacy pending1 and ledger result unknown. Global receipt journal blocked other rows; editor always issued ledger change before attachment; pending trigger rejects same-row/downstream balance mutations, batch hid rejection as unknown. Stage-only row journal preserving legacy, explicit ledger read bounded lookup, unchanged reimbursement + file uses original version, pre-write pending reason on affected rows, error taxonomy. Keep actual unknown finance journal. Admin closure requires permanent external marker tombstone under same script lock, no file deletion, distinct explicit close (not not_saved), immutable actual-admin audit, exact row/claim CAS, late-discovered file protected, schema/witness/audit/UI. No actual data changes. Closure not implemented in this slice.

## GEN12 legacy close candidate (not enabled)
Explicit legacy unknown closure, permanent old GAS marker freeze under script lock, signed closed_unknown (not non-save), no file write/delete. D1 13→16 exact atomic candidate and admin-attributed immutable receipt.close; original actor lookup returns same terminal, late marker quarantine maintained. Real runtime candidate and fictional regression added. No route exposed, no real DDL or data changes. Remaining: admin UI/transport close path, unified audit and setup witness integration, terminal/ledger journal handling, deployment activation gate and current main alignment. GEN13 adds a default-off BFF candidate with exact stage scope, management/V2/explicit close flags, existing developer/session/CSRF protection, live administrator before and after action and result_unknown on post-write auth loss. Negative HTTP/gate regressions added; positive authenticated HTTP and full integration remain. No flag configured, no activation, no actual-data operation. Stage only; production GAS generator byte identical.

## GEN16 stage activation candidate
GEN15 CI5/5. Exact 13→16 deployment witness/allowlist, strict reserve and latest-main check, signed permanent fence readiness, immutable custody and original existing data snapshot, explicit dedicated marker (not used yet), no implicit activation or actual closure. Browser regressions cover disabled/ineligible/cancel/revocation/lost response and explicit fresh confirmation. CI and deployment remain separate; do not use the activation marker until tested and GAS capability observed. No production/actual claim mutation.

## GEN17 integrated candidate
GEN16 CI5/5; merge latest main without overwriting #858 fault isolation or production preparation. Added real authenticated BFF HTTP test with isolated SQLite clone and signed fictional GAS, exact 16-trigger migration, matching terminal lookup, commit-then-session-revocation returns unknown without duplicate remote call. No actual data, DDL, activation or production change. Final CI and staged deployment remain separate.
