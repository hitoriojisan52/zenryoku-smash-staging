# T01 業務測定の独立診断（#731 / #1286）

2026-12-31 JST。#1282 app draft 72c84b4967dedf789a391c51720087a926efce3b を固定し、既存の隔離専用環境でのみ業務処理のCPU/壁時計時間を切り分ける。第7回 run 52852804787 は期待版のcanary CPU 2ms、認証challenge CPU 13msで厳格停止。業務リクエスト0。旧要求・コメントの再送禁止。認証の性能証明ではなく、既定の全21実測ゲート（CPU<8ms、wall<=15s）は変更しない。

- 過去7版・配備履歴、固定ログ、DB schema/marker、旧認証・session・window・未完了upload行を事前照合。旧データの削除・変更なし。
- 固定7版の後に隔離専用Workerを1版だけ追加、ルート/公開/外部LINE/本番なし。実版GET canaryを観測ログで確認。未知の応答は停止。既知旧版の場合のみ別traceのcanary。送信側も実観測と照合。
- 固定済み第7版BFFを同一の架空SQLiteにロードし、実認証challenge/exchange/sessionで架空adminセッション生成。新規job内の秘密で暗号/CSRF/役割を照合。秘密、生のcookie/subjectは記録しない。
- 実版確認直後、既存隔離D1へ新規架空4行（browser/challenge/session/window）のみ一括INSERT。固定catalog、marker、旧全対象行、件数、衝突・外部キーを同一batchの前後で確認。失敗時は全体取消。ACK不明時に再送しない。新規セッションのみ利用、正常なwindow touch以外の変更は拒否。
- 79固定業務リクエストの認証・認可・CSRF・アップロード完全SHA/読戻しを照合、各CPU<8ms、wall<=15s。対象Worker/DB、無料枠、排他、使い捨て、期限、既存証跡を確認。new uploadはr8限定。auth経路は隔離Workerから除外し、認証性能の証拠とはしない。
- ローカル架空データ: 実BFF 79処理、誤cookie/CSRF、auth経路拒否、51 SQL文/論理4 INSERT、旧行・schemaの変化検出、遅延失敗時の取消、重複、ACK不明拒否を確認。模擬テレメトリは実測に数えない。
- draft CIでは固定artifact生成を行い、実行PINが未設定なら本番の隔離実行も拒否。生成artifact SHAと独立評価を固定してから実行経路のみ統合。通常検証、本番配備、実DB/LINE、設定変更、新規リソース、追加課金は禁止。
- 結果は businessDiagnosticPassed / authPerformanceEvidence:false / releaseGatePassed:false / full21CasePassed:false と明示。診断が合格しても #1282 は本体統合不可。認証および全21の品質基準を満たす別対策を継続。

## 固定初版証跡
- PR #1305 head 0de502d7b51b764139d3848360fc10455edda69c、独立評価是正後 P0/P1/P2=0、CI 3/3（offline run 52856137478 job 163625763025、execute skipped）。
- artifact 18284293622：ZIP SHA-256 d38182484196dc5114b0762f2d774bcb43748e60bf71c6d7a07a89ce523861d2、JSON 728e2d84d3cb5092707169f3ef3e2a37c902953798bfc6ccf0a22327e10cd62d、実版 source 50be726c6750b40ad2c9a4670ff3251120458cfe4318a9caa468c44c91d00418、setup source 662df9868786b1f8f2bac2f17ceb3e5768af2ef72fef41c60cbbe2220ae25750。取得ZIPを独立に再ハッシュ、JSON及び両sourceを照合、fixture 251 statements。
- 旧定義同名内部名trigger・偽造canary証跡・期限切れseed・重複traceの拒否を追加。実行経路のみの固定、認証性能/全21品質合格ではない。
