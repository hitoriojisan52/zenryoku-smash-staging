# Q29 T01 / #1309: 旧隔離DBの限定追加定義移行（2026-12-31）
- #731 / #1309 10:07 JST PO承認 comment8240156074。#1311（1f7fab43471eb89087b95469ba88d10be1f25dca）最新main親の統合候補 CI8/8、局所独立0。#1282・#1310原draft、通常検証・本番V32は保全。実測8ms未満・wall15秒以内・全21シナリオの基準は変更しない。
- r10 run52867347048 offline 163663838089 success / execute 163664405553 failure。初回資料begin HTTP200、CPU21ms、wall631ms、以降停止・非再送。固定ログ71行 SHA1867374302814dd508e013fb1a0a7ed7b4bf1caf819eaf8b959c6fad5d2894c7、旧10版・12架空seed行及び3組のuploadセット/ファイルを保全。旧成功応答を新実測として扱わない。
- 専用隔離環境だけ、旧upload21→22/全catalog209→210を正確に照合。旧全catalog SHA6e85c21b9ed09efc38505f1a5eb5634fc125b95ebb0693fadd2a64dace7cff2e、新37128732279901e7d88c4511ba39b4c8209a2659ed9065d90ca0318a92cc6b3c。原子batchで旧schema・marker・全固定count・27行証跡・9空証跡・FKの前後照合、ただ一件のCREATE TRIGGER追加。既存行の更新・削除・seed作成・version配備・LINE・設定変更を許容しない。結果不明時の再送禁止、復旧は別固定証跡で判断。
- 旧10世代のversion/module/expiry/配置/履歴/実telemetryを保持。厳格な既存owner/イベント/main/PR1311固定CI8/8/単回/排他Environment/アクセス/無料枠を維持。Dot代行の明示。transportは正確なprivate固定D1 URLと固定SELECT2バッチ＋再構築した一件DDL planのみ。送信前にtransportを永久閉鎖。actual contextはGitHub入口のfrozen authorize結果だけ。mockはCI内のみ。
- 架空85 SQL / 253918B、旧行・他DDL完全不変、改ざん、後段rollback、unknown ACK、再実行拒否。実ローカルworkerd D1 bindingで読取4022/DDL物理書込1/業務書込0。完全mockは旧10 source実バイトと13ケース（gate、baseline、route、paid、quota-late、history、expiry、trace、catalog race、row race、rollback、unknown）合格。正式CI・独立評価後に限定実行条件を判断する。実環境操作・本番配備・通常検証未実施。移行成功だけでは性能ゲート合格ではない。
- 以後、#1311の固定成果の実bundle・性能・回帰を照合後、新世代の旧証跡保全・架空専用計測経路を準備する。既存許可再利用なし。

## 11:21 JST PO効率化方針を適用（#1309 comment8241565039）
- #1311固定実ソースの全21/426ローカル試験、Node CPU約26%削減・DB7→4、独立判断を根拠に、軽微な追加性能実験の形式化は保留。別々の実行を増やさず、既存の#1312検証済みDDL経路とr10診断器を同じ保護Workflow内に集約する。旧#1312固定版は履歴保全、旧r10コマンドは再送不可。
- Exact DDL ACKのみ次のdistinct固定操作に進める。新Worker bundle SHA276c77045811f684a0360423a7d4bf41b602efe8a43be9ca08a81043379a9022（#1311ソース86入力、固定r11 wrapper SHA04bc17788a3b7e1c4b01ba75f9da7bfdf614a1157e15b7691e8bf6da7072803e）。旧10世代・12 seed・3組upload保全、新r11のみ。専用架空認証seedは既存方式を再利用、古い成功リクエスト再送なし。
- 既存r10 runner/adapterを新r11固定suffixで再利用。旧9 / 新10世代のexact readiness、seedは全行・全catalog保全（compact JSON配列による同一1行の完全照合、旧r10の既定分岐保持）。59 SQL/246334B、実ローカルD1 seed読取3704/物理11/論理4。旧単一DDL試験 4022 read/DDL1/business0、全13拒否/成功mock再利用、集約mockで79実ソース業務呼出・DDL/版/seed結果不明・初回CPU超過で1件停止・非再送を確認。
- これは単回の隔離性能診断であり、実性能合格・全21実測・通常検証・本番配備ではない。実測CPU<8ms、wall≤15s、既存排他/無料枠/承認/非再送を維持。正式CIと差分評価の合格に限り次工程へ。

## 11:31 JST r11実行結果・限定再開
- run52886101651 offline163726543970成功 / execute163727032181停止。実隔離DDL ACK：定義1、業務0、読4032/物理1、旧行witness80da941bb8e7d5c5d9473d8f4e524d0d6f140a1193552011f96b07dc8ba25270、plan d1f26b156403fb1b68133281c0ebd86cf2a08d1eed68a01edb7b1abc4ce83947。新version e09178ca-9aa3-4a61-be7e-e2489a3e1873 ACK後 T01_PROVIDER_FIXED_DEPLOYMENT_HISTORY。READY/seed/app呼出なし、性能は未実測。成功済みDDL再送禁止。
- [Cloudflare List Worker Deployments API](https://developers.cloudflare.com/api/workers/deployments/methods/list/) の既定per_page=10、最大100。11件目で全履歴照合が不一致となった可能性が高い（実レスポンス未確認）。技術/外部API取得仕様と10→11境界試験不足を原因候補として、page=1&per_page=100を明示し、結果数・全ID・現在100%配備・取得メタデータ（存在時）を厳格照合する。旧履歴の削除や照合緩和はしない。
- [Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) の既存秘密値は読戻しできない。受理版の旧ジョブ生成秘密も取得不能・期限切れとなるため、旧11版を保持し、全既存版完全照合・新catalog210/既存全証跡一致・受理版無呼出を確認した後だけ、同一固定sourceの別の期限付き新規版/新秘密/架空seed4を準備し、r11 operationの初回診断を一度実行する。旧DDL・旧r11呼出・旧version再送なし。条件不成立は停止・非再送。
- 既存Workflow/既存診断器への最小差分。追加の別Workflow・DDL経路は作らない。CPU<8ms/wall≤15s/全21の品質要件は不変。旧版期限02:42:22 UTCより前に起動しない。通常検証・本番・実DB・LINEは変更しない。
