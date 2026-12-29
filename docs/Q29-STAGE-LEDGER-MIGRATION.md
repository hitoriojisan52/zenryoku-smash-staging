# Q29 S01/A01 検証専用移行・互換復旧経路候補（2026-12-30 JST）
承認 02:09 JST: 検証用移行・復旧経路の実装・架空試験・CI・独立レビュー1回。#1261 [承認前の独立評価](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1261#issuecomment-8193384379)、PR #1278 修正版 tree 57e5314414314ee675bd87edc561002e0f8284c0。今回の本番・検証DB読み書き・DDL、GitHub main統合、実環境設定/配備/LINEは未承認。実行例は今後の個別承認のための設計であって、起動指示ではない。

## 承認後の順序（この候補は未実行）
1. 必須CI・独立品質評価・最新main/競合/固定対象照合後、別承認で既存の通常検証配備に統合される。通常配備は現台帳の旧方式を維持し、既存の会計・駐車場・削除アーカイブ・領収書・報酬・DB/無料枠の全証跡を厳密に検証する。新しい検証専用bridgeは完全に不在のledger overlayで旧方式を使用、健康応答のヘッダに固定source revision/ledger modeを返す。古いリクエストが移行中に後から送るbatchは同一batch内の「overlayなし」条件で拒否。bridge前の旧Workerも全稼働切替・静定後に進むが、静定時間だけに依存しない。移行完了と同時に閉じたwrite_openを強制するトリガーを作成し、旧Workerから遅着した直接台帳更新も原子的に拒否する。新方式は同一batch内で世代/定義照合、書込許可open、更新、全証明、認証/closeまで完結させる。新規Worker・設定変更・実LINE通知なし。既存の通常配備条件を緩和しない。
2. 別承認で対象検証D1・Worker、実稼働version/deployment UUID、固定mainと直近の成功したstage workflow run、オフライン・架空試験/品質証跡、復旧互換版、利用量を照合。固定runのstage実行job/成功ステップ、実stage公開healthのrevision/legacy表示、現行D1 binding、100%稼働版、stage配備完了2分以上静定が必須。GitHub owner本人の期限30分以内・未編集の専用許可コメントと手動初回run、Environment承認、既存stage排他、同一SHAの過去実行なしを照合。過去permitは再使用不可。
3. `q29-stage-ledger-install.yml` の固定検証専用workflow。PRのCIは純オフラインのみ、push自動起動なし、実行は別承認後に手動。D1名・UUID・binding、無料枠70%reserve、既存の成功stage証跡を確認。実D1の EXPLAIN QUERY PLAN により候補の UPDATE FROM と主キー探索を非変異確認。台帳は128行ずつ読み、行順/整数/連鎖残高/日程対応を独立に確認。実値・氏名・ID・SQL値のログなし。Time Travel復旧ポイントは取得前に固定したISO時刻を指定し、同一時刻の再取得で完全一致を確認して時刻とbookmark digestのみ記録。別承認の復元時は保持期間と同一時刻/digestを再確認する。DDL送信直前に無料枠を再取得し、観測60秒以内・同日・予約余裕を厳密に照合。REST bindは文字列のみ、キー番順位と数値countは明示CAST。
4. 1回の REST batch 内で「overlay不在」「以前の台帳行数」「関係」「既存台帳行の全列一致」を照合、候補DDL（台帳世代table、3トリガー、2部分index、監査照合用index）だけ追加し、移行前全行とDDL後の全列/行数/関係が一致する証明、既存ledger/collection witness SQLをそのまま実行してから初回認証（世代0）を確定。一行でも不整合、競合、監査不一致、制約/DDL失敗で全batch rollback。監査照合に使う operation_audit(operation,target_id,actor_member_id) indexは旧監査の意味/履歴を変更せず、巨大な監査履歴の全件再走査を抑えるもの（追加索引の読書き量は無料枠で確認）。既存業務行更新/削除は0。旧snapshotの512KB制限は用いない。DDLと認証成功が検証アプリだけの有効化シグナル、設定変更・再配備不要。検証専用bridgeのみ有効。production側 flagは既定OFFかつ別承認。
5. 移行後の exact schema/認証、残高・関連日程・監査/集金照合、実稼働version一致、公開healthのcertified表示、D1返却metricsを確認して初めて完了。実機で会計月切替・収入・支出・立替/領収書・確定/解除・集金・参加区分/当日補正・日程/報酬関連の影響を検証。実DBの架空テストデータ追加/削除も別承認。結果不明を成功扱いしない。

## 互換復旧（非破壊）
- DDL前の拒否・rollbackでoverlayなしを確認できた場合は旧方式の検証版を維持。自動再送や同一SHA/permitの実行再試行はしない。対応方式の是正・新固定版・新承認を用いる。
- 結果不明時は `q29-stage-ledger-recovery-inspect.yml` 専用の別許可で、対象・稼働版・overlay完全一致と認証済世代/healthを読取確認する。書込み、DDL/backup/復元、設定変更、再配備は行わない。旧方式のままなら UNCHANGED_LEGACY_NO_RETRY、既に認証済なら CERTIFIED_RETAIN_COMPATIBLE_VERSION、部分/不一致/dirty/誤binding/稼働版ずれは STOP。成功済の移行を再適用しない。履歴の推測や自動再認証なし。
- データ認証済の状態で旧512KB上限の版へ直接切戻さない。既存通常配備・version証跡を利用し、認証済方式と既存データ互換性のある固定Workerへの復旧候補（または別承認の補正）だけを検証。実際の回復・切戻し配備は個別承認、他の業務更新がある時点の旧バックアップ全体復元は不可。未確認のdirtyは財務/報酬判定を安全拒否し、過去の成功操作ID照会は維持。巨大な特定操作の既存アーカイブ上限は別の互換対策を必要とし、上限緩和や履歴削除は行わない。

## 入力・承認（例、実値は後で確認）
Workflowは expected_sha, stage_run_id, expected_deployment, expected_version, permit_record のみ。許可本文:
`Q29-STAGE-LEDGER-INSTALL-V1 main=<固定main> stageRun=<既存検証配備run> deployment=<検証稼働deployment UUID> version=<検証稼働version UUID>`
結果不明に限る読取り診断は別workflow・別コメント:
`Q29-STAGE-LEDGER-RECOVERY-INSPECT-V1 main=<固定main> stageRun=<既存検証配備run> deployment=<検証稼働deployment UUID> version=<検証稼働version UUID>`
#1261のowner本人が投稿した固定comment idを入力。操作は1回だけ、同一SHAの過去runがあれば停止。GitHub権限・D1既存Environment利用。権限拡張やSecrets/Tokenの表示は禁止。

## 架空試験・容量
- tests/check-q29-stage-ledger-migration.cjs: 実SQLite、完全架空API応答、対象版/owner/permit改変・期限・同一SHA過去run・quota不足/直前悪化/古い観測/別版/復旧点不一致拒否、DDL途中失敗 rollback、初回preimageと競合、既存台帳行不変、旧モードとbridge前の直接書込の同時拒否・先行更新rollback、新モード・Cron、dirty型/部分schema停止、成功応答消失で実行1回のみ、復旧判定の4条件に書込みなし。5,001既存行・正当な架空監査履歴、旧512KB超過、原子的移行plan 3,505,327 B/68 statementsで全旧行一致、月読込み復旧を検証。元S01全試験の既存成果維持。
- 候補runnerは1回の保守的な実行予算（最大100万read、2.5万writeを確保、4MiBのREST要求、200文、各32KiB SQL/100 bind、初回10,000行上限、対象表の容量推定・実metrics）を持つ。これは運用全体台帳の上限ではなく、過剰実行前停止と別計画検討のための移行runの上限。別の実行予算/手法は未承認で変更しない。Cloudflare D1公式 https://developers.cloudflare.com/d1/platform/limits/ 、https://developers.cloudflare.com/d1/observability/find-expensive-queries/ 。実環境のメタ計上、REST batchのサイズ/時間、Worker CPU、無料枠は未測定であり、架空試験と区別。
- 全てのWorkflow/CIは未承認 main 統合前のドラフトで安全に検証。ユーザーの承認を得ない実行は禁止。

## 独立評価の是正（02:09承認の1回目）
- P0 0 / P1 2 / P2 1。送信直前の無料枠鮮度・REST bind型と数値比較・固定復旧時刻の再照合を修正。bridge前遅着の残存可能性も閉じた書込許可で防御。上記の架空回帰に合格、修正版CIと別承認の独立評価が必要。実環境は未操作。
