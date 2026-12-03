# #838 第2段階候補（OFFLINE ONLY）
**実配備・main統合禁止。** #839第1段階検証配備済み。既存1件の署名診断は unknown/none/none、未保存の証明ではない。legacy解除なし。
- 新しい RV2- + receipt.drive.v2 ドメインHMAC marker と protocol:2 で旧v1の形式から分離。旧routeはRV2を拒否。元claimのrequestHashと元行版・添付を再計算・照合。既存の署名transportと権限を維持。
- 全体排他、永続予約・読戻し、read-only前確認、確定拒否・読戻し、HMAC証明。POST開始以降の例外、欠測はunknown。拒否の再照合は署名証明のみ。v2 fenceを期限で削除しない。容量枯渇は外部送信前に停止、GC別設計。
- 新 receipt.abort 終端は元監査と不可分に照合。金額・行版・既存添付を変更しない。10→13 triggerは架空SQLite候補。SQLはHMAC検証の代替ではない。
- protocol.cjs/migration.cjs は未接続の再利用候補。実GAS/Worker/D1、実DDL・実データ操作なし。既存v1には適用不可。次：実署名route・meta検証・write直前照合・v2 read/find、容量/鍵/ロール、upload/lookup/review/management、同版abortと成功履歴のcustody、archive、端末journal、#835監査統合調整、exact migration gate/配備順/後方互換、既存47 GAS_ONLY・本番生成物同一、全回帰。SQLだけの先行適用禁止。保存済未添付は別の厳密な復旧経路が必要。実業務データ変更は別承認。

## GEN4 actual signed adapter candidate
実GAS sourceのV2専用probe/create/proof actionとWorker署名transportを接続し、共通POST/検証を再利用。本番生成物byte同一を確認。v1 createはRV2 marker拒否、read/find/trashは両方対応。予約・確定拒否・開始・完了は永続保持、300KB安全容量上限、前送信の限定ACL/対象/権限拒否のみ証明。署名応答再取得はread-only。実D1/runtime有効化なし。次はWorker claim/abort・custody・端末journal・正確なDDL/配備ゲート。

## GEN5 runtime wiring candidate
実Worker upload/lookup・端末journal・監査HMAC・receipt custody・review/management・配備witnessに接続。実行は検証固有の APP_NATIVE_RECEIPT_RECOVERY_V2=true と10→13の正確なschema確認が前提。binding未設定。実DDL/実データ操作なし。配備script migration/activation/allowlist・異常終了時保護・実配備順・並行監査#835の最終整合は残る。統合禁止。
