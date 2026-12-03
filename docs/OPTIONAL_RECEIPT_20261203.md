# 任意領収書添付 — RECEIPT-OPTIONAL-20261203 GEN2 候補

承認: #838 comment-7370638052。基準 68c989020866865ee26051406f5a242343aa4366（#871 統合済）。#872 の会計復旧有効化・#873 の配備改善は独立。旧記録・既存16 guard・本番・実データ・配備を変更しない。

候補は receipt.mjs の非公開2段階adapter。stageの監査予約・成功証跡は非ロックの別名前空間。GAS V2の単回create、成功した応答と行版・本人・期限に束縛された不透明ticketを返す。attachは一度の通常検証後、既存claim+attach+ledger CASを同一batchに記録。途中で会計を編集でき、旧claimの結果不明復旧は呼ばない。最終DB応答喪失だけは not_confirmed として未添付を偽らない。既存添付と会計金額・残高を維持。新規 stage audit の改変・OR REPLACE 防止の3 triggerは候補定義のみ。

未完: 現行 receipt/upload の新規呼出との競合防止（旧クライアントを含む）、stage audit の管理・保存先孤立ファイル分類、GAS V2永久fence容量、BFF/Worker/端末/各会計UIの接続、旧pending安全分離、監査・配備witness・本番生成物互換、実guard配備計画。新規guardの完全性・異常系・実SQLite/Chromium/CIを確認するまで本候補を公開・有効化しない。通常配備・無料枠・排他・既存会計復旧gateは変更禁止。

追加回帰を既存 check-app-native-receipt.cjs に記載。実行結果は別記録。次は固定版実SQLite試験、指摘修正、上記結線と全導線回帰。実データの終了・ファイル削除・本番は別承認。

## GEN3 API/UI候補
基準 main 57105a6f8cf3838ea16642ef2e54d4f9302d97ac、GEN2のbusiness offline CI 47057673901/job144085031292で追加SQLite PASS。schema2件成功、continuityは索引更新漏れNG→修正。Stage-only明示flagがない限り新経路404、旧動作維持。flag時旧upload拒否、lookup read-only、任意添付の端末journal/自動照合なし。ファイル整形失敗でも会計保存を先行、注意トースト・既存添付保持。実機/有効化なし。旧pending非阻害化・新stage監査/孤立ファイル/永久fence容量・正確なDB guard配備/実環境witness・総合品質は未完。#872の先行会計復旧を上書きしない。

GEN3 CI: continuity/schema成功、business/phase38 は既存生成の一意置換文字列重複でNG（job144089213725/144089213230）。GEN4で新規warning branchのerror処理を構文同値のブロックに変え重複解消。既存変換・安全基準は保持。最新CIは別確認。

GEN4 CI: 3/4 success、業務run47059202287/job144090122664は新2経路の操作履歴棚卸しガードで停止。GEN5は監査分類・準備未添付表示・秘匿回帰・ルート棚卸しを追加。実配備なし。最新CIは別記録。
