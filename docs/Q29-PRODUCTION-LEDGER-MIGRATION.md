# Q29 S01/A01 本番専用移行・互換復旧候補（2026-12-30 JST）

基準 main e3ef5c6b80e59e6e525850a899afe80881872fcc、本番 V31 / d470ac9b3bf29b6bfc5169a12ac5d7225de92cf3。検証用 #1278 / run 52604508772、移行 run 52618070019（26行完全一致、世代0、復旧点、DDL/index等を含む読8378/書823）、PO実機受入 https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1261#issuecomment-8201013170 。2026-12-30 06:51 JST の承認は実装・架空試験・ドラフトPR・CIまで。main統合、検証配備、本番アプリ配備、本番D1読み書き、LINE・設定、独立AI評価は別承認。V31と既存の報酬・LINE・会計・監査・日程・認証は変更しない。

## 順序と安全条件
1. 発行・稼働確認済みの既存A48/統合メニュー普通配備経路を再利用。最新版のV4/A48通常本番retainと、これにバイト同値のオフライン専用候補の生成に固定Q29 bridgeを組み込む。オフライン候補の専用モジュール名・既存アップロード拒否・公開不可条件は不変。現行のリリース許可・対象origin/revision/LINEのチェックを先に実行。PDFの既存静的経路を維持。別フラグや設定変更は不要。overlayが完全に不在のときだけ旧読書き、厳密な7定義の存在を新方式の信号とする。部分定義・不一致・世代異常は拒否。旧モードで準備された書込は同一batchの不在証明で拒否。旧Workerから遅着した台帳直接更新も移行と同時作成の閉じたwrite_openトリガーで失敗しbatchごとrollback。既存Cron・毎日00:00 JST報酬補正等を同一方式で包み、アプリの認証・権限・業務処理・LINE送信条件は変更しない。
2. 独立品質評価、main/検証配備、互換Workerの通常本番配備を別承認後に実施。既存の稼働版・配備run・ビジネス証跡、全体整合性・無料枠・旧V31の互換性を確認し、健康応答ヘッダ bridge marker/source revision/legacy を証明。配備段階で新DDLなし、通常配備の前後照合を変更しない。短時間の静定（成功run終了2分以上）後に移行する。
3. データ移行はさらに別の許可。既存本番Environmentおよび排他・無料枠、owner本人の未編集コメント（30分、該当revisionのみ）、GitHub hosted main初回dispatch、当該revisionの実行履歴、成功した本番配備runの固定job/step、検証で成功済みの固定run、正本main一致、100%単一version、version/deploymentのcommitment、元APAC正規DB・account/worker commitment・既存binding・本番healthを確認。既存認証や設定を変更しない。別環境、旧DB、未知の対象、差分・レート/無料枠不明では停止する。
4. 固定クエリで既存本番parking catalog全262定義を厳密に検証し、stageで成功済みの同一128行keyset読み取り、既存残高・会計/集金監査・関連日程を検証する。読取結果に個人識別子や実値を出力しない。D1のEXPLAINでUPDATE FROMが行ID索引探索であることを確認。大規模未確定残高区間の既存アーカイブ上限を緩和しないため、初回移行には未確定行のJSON総量256KB以内の保守的な余裕（既存512KBアーカイブの半分）を要求する。これは全台帳/日常登録の限界ではない。超過時は原因と該当処理の互換設計を別途検討し、削除・署名改変・上限緩和はしない。
5. 固定時刻Time Travel復旧点を二度取得し同一bookmark digestを確認（復元は行わない）。最新無料枠・実稼働対象・permit・mainを再確認。旧定義完全一致と未確定区間条件をもう一度同一batchに入れ、既存台帳全列/行数/残高/日程/監査と集金を照合、7個の既存承認済み定義だけ追加し初回世代を認証。前後の定義全件一致も同一batchに含める。既存業務行の更新削除0、部分commit不可、DBバックアップ全体の自動復元なし。
6. 成功後は正規APAC/同一稼働版・厳密な全269定義・認証済み世代/関連照合/health certified と無料枠を再確認。結果不明は同一許可や同一SHAを再送しない。別owner許可のinspect（同じrevisionの初回install結果照合に限り一回、SELECTのみ）で absent+legacy=UNCHANGED_LEGACY_NO_RETRY、exact+certified=CERTIFIED_RETAIN_COMPATIBLE_VERSION、その他STOP。部分定義の場合に書込み・再認証・復元を行わない。
7. 互換復旧: 認証前の正規旧版への切戻しは既存別承認経路のみ。認証後は通常のparking schema verifierを「完全な従来262定義」または「同じ262定義＋厳密なQ29 7定義」のみ受理するよう拡張。従来の承認済みparking digestに偽装せず全catalog digestを返し前後完全一致を要求。認証済み世代の一致・write_open=0も通常配備の前後に独立確認する。認証後の普通更新/復旧は、固定実ソース・package digest・version履歴の既存証明に加え、前版も候補版もQ29実装を持つことを確認する。従来版V31への直接切戻しは拒否。最初の認証済み版を保持し、必要に応じて固定互換版の前方修正を優先する。旧実行器は新catalog不一致で停止。復旧配備は別承認。現行V31を無条件に戻すこと・台帳を旧形式に戻すことは禁止。

## 実行入口（準備のみ）
q29-production-ledger.yml のPRはsecret-free架空SQLite/HTTPのみ。手動main dispatch mode, expected_sha, release_run, active_version, version_hash, deployment_hash, permit_record。本人コメントの厳密本文（実値は実際の成功証跡から確定して提示）:
Q29-PRODUCTION-LEDGER-INSTALL-V1 main=<固定main> releaseRun=<成功本番配備run> activeVersion=<version番号> versionHash=<commitment> deploymentHash=<commitment>
結果不明の限定診断は別承認で INSTALL を INSPECT に置換。他の変更・再送なし。実機受入は閲覧・画面遷移の確認を優先し、実本番の新規登録・修正・確定・チケット付与等は別承認。

## 無料枠と架空回帰
既存70%基準（350万read / 7万write / 7万Worker requests）＋既存reserveを維持。最大100万read・2.5万write・4MiB/200 SQLの保守的な移行run限界、60秒以内の最新quota、既存のRESTレート計測と前後bracket（Retry-After/不明/期限切れは拒否）、120 HTTP上限。長期の台帳サイズそのものを制限しない。既存V31配備証跡の2026-12-28 UTC 07:44時点は225,530 D1読、207書、269 Workerリクエスト（1日合計ではない）。追加schema確認は静的PDFを除きリクエスト/定期処理につき1回。約269 catalog行の走査と保守的に見積もるだけで、実D1課金計上ではない。1,000 requestなら約269,000行の追加概算で、旧全件照合の削減と照合する。実運用の利用量は別承認の通常配備・移行証跡で確認する。
架空回帰：完全な本番スキーマ、旧モード→certified、DDL途中rollback、旧遅着/他環境拒否、失われたACK、誤対象/誤稼働版/無料枠悪化/復旧点不一致、汚れ・部分schema/再送拒否、catalog完全一致、旧版rollback拒否、架空の正規会計更新。既存stage移行、Q29長期12条件、通常production deploy/recovery/A48生成回帰を再利用。実環境未実施。CI・固定独立評価の合格が必要。

## #85 アップロード後の安全停止と限定復旧（2026-12-30 JST）
#1279 main 8fb832ea73510d73788f62fc028f142928381cd1、検証配備52676649673（書込0）。本番 #85 run52682713643/job163041507385 は 1回のUPLOAD_ACK_NOT_FINAL 後、サービスのresetSeconds=0によりNO_GO_REST_POLICY_RESERVE。配備intentなし、付与・業務DB移行なし。ack versionHash ec1a7ab848b7ba5355dc4af6fb9e07f863f6c1d43e84174a853ccc7fac89dc11、package cd893702117b1ecfb30b2d9b93aa3ac1093c53e8e25a0fd82351292945fd07bc、9138548B、asset4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99。旧approval8210374700/permit8210412538消費済み。既存 ordinary-resume 証明にそのまま合致することを実ログのオフライン再生で確認（job実時刻は本番経路でREST再照合）。新規UPLOADは行わず次の#86だけを対象にする。復旧実行SHAとアプリのSHAを区別し、後続の既存Q29移行runnerは#86の本人成功run・deploy_closed job・current main固定・既知の候補versionHash・実測V32・固定アプリSHAによる健康応答およびbindings、deploymentHashを全て照合する。この固定候補を他runで受理しない。通常配備の同一SHA制約は不変。個々の復旧許可・本番D1移行許可は別、レート上限の緩和・実DB再送・LINE/設定変更なし。
