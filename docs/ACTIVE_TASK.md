# 現在の開発作業（既存標準アプリのD1移行）

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN39（#981/#517）** — #981承認7473069676、GEN38本番readback47756182382 success、#517 7472762482現行Version6確定、旧更新/読戻しpermit消費済。今後のsource run>8向けに別kind v2の未編集owner証跡/新規個別承認/単回permitを固定run・旧permit/approval・唯一witness・対象・revision・予算・時系列で照合。旧v1は消費済permit番号に限定、通常実測経路・NO_DATA厳格判定・60CF API/固定catalog1回reported<=2048/write0・共有排他/owner/main/attempt1/閉鎖/非再送を維持。20回帰候補、CI・独立評価・保全待ち。実環境操作/新permitなし。Workflows/DO実測障害・全account上界未証明は別残課題、公開/本番実行/権限変更なし。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN37（#981/#517）** — 通常非公開run47751453628/#8/permit7472019144消費済、両NO_DATA個別承認・履歴・設定・固定catalog2回（236+236 read/0 write）通過。PUT intentとHTTP200 ACK検査・post bracket通過を固定ソース順序から確認。事後GitHub_READ停止、新版/閉鎖/コード/スキーマ最終未照合、再送・別更新禁止。sole witness #981 comment7472167837。GitHub読取失敗の固定stage/status/分類とACK・bracketを安全判定/通信数不変で記録する候補、6異常形状＋PUT後停止/非再送回帰。既存readbackの実測gate維持。欠測継続時はGET-only観測の独立承認が必要、SQL/Worker呼出/PUTなし。CI・独立保全待ち、実環境操作・新permitなし。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN36（#981/#517）** — 通常非公開run47746226720/#7/permit7471291837消費済。実INDIVIDUALLY_APPROVED_UNKNOWN・履歴通過、versions total_pages省略/total_count4・deployments3完全を実証。固定版/閉鎖面通過後ORDINARY_SETTINGS、SQL/asset/PUT前停止。過去GEN133/136実ログで固定版runtime date/cache・settings date/bindings・worker obs/logpush確認。公式version runtimeでempty flags省略、script settingsは異なる契約。固定同版runtimeとscript settings/workerの明示証拠を照合し、未記載のみ代替、明示矛盾/null/不明拒否、cache false/date必須・obs/logpush独立worker false維持。設定shape固定分類をログ、同じ実応答形（履歴・routes・両NO_DATA）複合回帰追加、API追加なし。旧run再送禁止、実環境未更新、新個別承認/permitなし。CI/保全待ち。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN35（#981/#517）** — 本番通常非公開更新run47742786259/#6/permit7470494249消費済。実INDIVIDUALLY_APPROVED_UNKNOWN通過、D1/Worker NO_DATA、固定prior pin通過後ORDINARY_INVENTORY_INCOMPLETE、SQL/asset/PUT前停止。公式deployment一覧は非page API、旧GEN136確認の同契約を再利用。version正の完全性（total_count一致またはpage/count/total_pages）必須、deployment省略metadataは独立完全versionに連続1対1の既存履歴suffix（最古保持版除外）を証明する場合のみ、明示矛盾/欠落/複数traffic拒否。既存pin/前後履歴/閉鎖等維持。停止時shape数値のみログ、CI/保全待ち、旧run再送禁止、新規個別承認/ユーザー可否確認まで本番実行なし。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN33（#981/#517）** — ユーザー上界未証明時の報告・個別承認方式指示 #517 comment7470234276。GEN32 run47736571341両NO_DATA/閉鎖証拠。#989のbounded raw512 catalog・推定advisory・回帰を最新mainに再利用。通常閉鎖更新に独立kindの固定run・未編集approval/permit・リスク記録/診断証拠を検証する限定経路を追加。厳密NO_DATAだけを明示UNKNOWNとして扱い、実測70%/reserve、その他エラー停止、固定3 SQL/報告rows<=2048各/書込0、1 PUT/6 asset buckets/60 API、閉鎖と独立空面をSQL前後に確認、公開・権限・費用・業務変更なし。通常・読戻し実測gate不変。上界未証明の絶対70%保証なし、実行前に個別リスク承認・独立評価・ユーザー作業可否確認。新permit/実環境操作なし。CI待ち。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN32（#981/#517）** — 実診断run47736571341/permit7469947224消費済、3job成功、routes=NULL、完全空zones/Pages・非公開/preview off、REST11 GET＋GraphQL2、D1/Worker両NO_DATA、SQL0・配備なし。既存承認のprobeはWorker実測＋事前上界必須のため不可。通常閉鎖更新の同じnull応答拒否を先行互換修正（独立空zones/Pages/domains/Cron等は維持、既存post verifierと一致、70%/認証/排他不変）、実環境未実行。利用量欠測の解除は別条件、旧run再送禁止。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN31（#981/#517）** — 本番読取診断run47735826636/permit7469813771消費済み、offline/authorize成功、observe146355719051 CLOSURE停止、analytics未到達、SQL/配備なし。公式scripts.list routes optional/nullableと既存閉鎖確認実装を照合。原因候補（生応答未記録）に限定し、読取診断のみ省略/nullを独立完全空zones・domains・Pages・Cron・固定閉鎖条件付きで扱う。明示route/未知型拒否、停止理由/形状の固定コードを追加。通常配備gate不変。CI・保全後に新規単回許可をユーザー作業可否確認後発行。旧run再送禁止。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN30（#981/#517、PR #990）** — 独立評価6214768995 P1/P2を修正。共有queue参加を秘密なしの事前owner/permit認証成功後のobserve jobに限定し、参加後に再認証。既存厳密計測器・GraphQL fenceを使用して実測/余裕不足/厳密NO_DATAを独立記録、既存配備gateは不変。SQL/配備/公開なし、実行許可なし。実計測器のHTTP模擬回帰を追加、CI待ち。旧run5再送不可、ユーザー作業可否確認前に時限permit発行禁止。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN29（#981/#517、PR #990）** — 本番通常非公開更新run5 D1 NO_DATA（消費済、再送禁止）を受け、固定対象の新しい読取観測経路を独立PR化。既存owner/main/attempt1・未編集単回permit/runNumber・既存共有排他・閉鎖対象GET・固定D1/Worker GraphQLを再利用。SQL/Worker呼出/配備/公開は不可。計測値は観測のみで絶対上界・現行版・配備許可ではない。GEN28の条件付きprobe候補と#989は独立保全、事前上界未成立。模擬44チェック、診断CI初回成功、継続管理CIの索引不足を本追記で修正。独立品質評価最大中・新CI・統合・owner実行未完、時限permit未発行、ユーザー作業前に可否確認。実機不要。詳細はPR #990 / Issue #981。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN22（#981/#517）** — GEN21 witness/100件境界から既存readback Workflowの明示ordinary_readback(既定false)・同じ共有queue/Environmentへ別個の未編集owner読取permitを結線。終端source run/旧permit/旧approval/intent時刻・hash pinsを照合、原本ログから唯一witnessを転記照合する責任は統括。原本ログ自動検証は未実施。旧permit期限切れ・main更新後も新読取認証、固定GET/計測/catalog SELECTのみ・mutation拒否、旧/新状態と再照合、retryAllowed=false。5回帰追加、実読取wrapper全経路/別認証の更新流用拒否/再claim拒否/既存readback Workflow fence検査へ補強。CI待ち。未統合・実行許可未発行・実環境未操作。理論上界/実応答完全性は別残課題。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN21（#981/#517）** — #988 GEN20 Codex review6213896554 P2×2、実行認証/排他/既存保護合格、live NO-GO。更新前の99上限は維持、事後専用観測で100完全履歴を許容、事前proofを発行しない。単回PUT直前に対象/版/配備/全履歴/秘密値除外binding/コード/資産/schema/時刻のhash witnessを記録、独立readback用のpresent-state検証（旧状態/新状態、再送不可）実装。別承認読取transport結線は次、実配備・許可発行なし。追加境界/復旧回帰CI待ち。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN20（#981/#517）** — #988 GEN19 CI2/2 success、26/26追加ケース。通常候補を既存normal-closed Workflowの明示boolean入力（既定false）と同一deploy_closed job/Environment/共有排他/owner/main/attempt1/権限に接続するPR候補。旧run4/旧permitは既存検査を維持、通常は独立した未編集approval+permit/固定runNumber/target/prior pin必須。PR draft・未統合、owner許可未発行・本番実行なし。追加mode/Workflow gateテスト、CI待ち。実測不能時の理論上界はGEN2-4既存方式維持、全account消費・並行/通常・固定reserve・原子的消費の証拠不足のため既存欠測停止を維持。通常閉鎖更新の既存実測経路は特殊Workflow/DO観測非依存。独立評価最大中、実環境未確認。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN19（#981/#517）** — #988 GEN18 CI2/2成功。既存workflow ID442113753の単調固有runNumber/attempt1/実run/owner/main/固定対象、別個の未編集owner approval+permit（期限1h・prior版/配備hash+revision一致、旧permit拒否）を通常候補に追加。全実行履歴の再取得/削除依存なし。既存private metadata供給・bundleを結線、実5CFメタデータ呼出を60上限に合算しDB一覧を再利用。通常CLIは未有効化・承認発行なし、実環境無操作。追加26ケース、CI待ち。理論上界の完全アカウント証明・共有排他実行との結線・公開更新/独立評価は未完。過去消費済み隔離再送禁止。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN18（#981/#517）** — GEN17 #988 CI2/2、実Node 9/9 provider模擬・旧回帰/workerd成功。既存資産転送/REST bracket/単回閉鎖PUT/GEN16前後照合を実HTTP形readerと結合、全analytics/GET/SQL/asset/PUT/前後照合で同一60-call上限。公式List Workers同型のpost-SQL完全Worker一覧を再利用し3重複GET削減。全post予算を先に確保、server bucket数が不足枠なら転送・PUT前停止。7全経路mock追加、CI待ち。通常CLI未接続、承認・共有排他・永続単回消費・理論上界証拠未完成。実Cloudflare操作なし。配備履歴result_info省略は引続き停止、証明なしに緩和しない。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN17（#981/#517）** — GEN16 #987統合 main 1fb07bae、CI3/3。通常閉鎖候補の実API形read-only readerを既存GET/厳密D1+Worker計測/同token REST bracket/固定catalog SELECTへ結線。固定対象commitment、準備観測の単回再利用、直前/後再取得、完全履歴、欠測/通信不明停止、最大60 read calls・3 catalog queries。Workflow/DO観測・業務データ・書込なし。9 provider模擬ケース追加、CI待ち。通常CLI/権威ある承認・排他/全体HTTP予算(資産転送・PUT含む)/理論上界証拠は未接続、実配備なし。GEN224消費済み隔離は再送禁止。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN16（#981/#517）** — #987 GEN15 Codex review6212728094（条件付き合格、通常本番NO-GO）。通常版/配備履歴の完全ページ明示必須（省略時停止、初回固定判定不変）。前/PUT直前/後の対象・閉鎖面・設定・binding/秘密名・正確な固定catalog SELECT結果/書込0の検査を候補に接続。初期件数制約を通常更新に持ち込まない。21拒否回帰追加、CI待ち。実読取アダプター・共有排他/永続消費/承認・理論上界・公開更新は未完成、fixtureは実証明でない。実行/権限変更なし。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN15（#981/#517）** — GEN14共通単回配備シーケンスCI2/2成功（47691620017/47691619976）。GEN136実証済みprovider _headers形を通常の版読戻しに追加し、共通PDF設定との完全一致のみ許容。未知追加module、設定競合、コード/headers不一致・証拠欠落拒否。初回#5判定維持。追加正常2/異常7、CI待ち。#987未統合・通常実行器の本番認証/対象読取/理論上界・独立評価未完。実配備/権限変更なし。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN14（#981/#517）** — #987 GEN13 offline/continuity CI2/2成功。既存初回閉鎖実行器の資産転送→配備直前照合→PUT→読戻しを単回共通シーケンス化、旧認証/初回版/SQL/REST/予算条件不変。通常候補は同シーケンスで転送前・PUT前に現行履歴/全設定/6秘密名/スキーマ確認、競合・期限・結果不明で非再送、動的版/設定読戻し。通常CLI未有効化、実行許可なし。追加10ケース・既存全回帰CI待ち。GEN224固定隔離未使用確認・追加実行消費済み、再送禁止。理論上界証拠/実行器認証・実配備/独立評価未完。

- **WORKFLOW-QUOTA-RECOVERY-20261207 GEN13（#981/#517）** — GEN12通常閉鎖更新の動的版履歴候補を最新main ec84b731へ追従、現行版/全履歴証明、既存全6秘密のstrict inherit（領収書鍵含む）、既存非秘密設定保持・revisionのみ更新、動的版と実module/資産/設定の読戻しを既存初回検査と共用。remoteAuthorized:false、初回固定#4→#5・本番権限・現行ゲート不変。Node回帰追加、CI/独立評価・実行器結線・理論上界の実証は未完。GEN224実読取未使用確認・計測CODE拒否、追加起動消費済み・再送禁止。詳細 #517 GEN224 7463315260。

- **PROD-RESUME-20261202 GEN222 / WORKFLOW-QUOTA-RECOVERY-20261207（#517/#981）** — #985統合main cbac0af8、追加起動47689964827 number34は固定記録・ローカル成功、計測METRIC_STATEで書込前停止。固定消費記録7463024740 BOUND、再送禁止。#986読取専用診断に拒否理由enum追加、従来許可判定709/709一致・14/14診断mock。現資源未使用は再照合未実施。実応答不一致の具体条件不明、許可緩和なし。Drive実差分保全・CI/統合後に既存readinessの読取照合、通常本番更新GEN12/理論上界結線は別。詳細 #517 7463237824、#981 7463238318。

- **PROD-RESUME-20261202 GEN218 / 初回欠測・回復起動（#517/#981）** — 追加承認7462365924。旧失敗47680486976/未使用照合47683238112固定。全履歴2件（旧失敗・現在のowner/main/attempt1）に限定、旧run再送禁止。HTTP200完全1エラー・既知サービス文言・未知コード/異常path/競合分類拒否、欠測リスクと厳密障害証明を区別。同run Billing403/最新固定資源空/70%reserve/DO初回/100step/40call・非公開・非再送維持。PR実行if:false、独立評価最大中待ち。実環境未実行。

- **PROD-RESUME-20261202 GEN216 / 初回失敗の読取照合（#517/#981）** — main 1866ed1a1b3159f938e9d3450c69bb5f6fd63b73、run47680486976 failure、初期化前イベント0、原因コードがCLIで隠蔽。初回の再送・履歴削除は禁止。既存readinessの任意reconcile inputで同一固定対象・最新main・既存共有排他・D1/Worker予算下、Workflow/DO全空、Worker版一覧・D1 schema COUNT SELECTのみ照合。Billing追加なし、厳密SERVICE_UNAVAILABLE一致は診断booleanのみ、許可発行なし。CLI固定内部コードの可視化。実環境照合未実施、初回再実行の追加許可なし。独立評価最大中、通常保護維持。

- **PROD-RESUME-20261202 GEN214 / 初回限定実行器（#517 / #981）** — #976 GEN213独立評価A1/B1（中相当）を受け、汎用内部エラー/500/未知混在を拒否、初回不成立時Billing GETなし、通常診断維持。修正版46c0f0a4e8e6ecb1b6b4a60c80a4870c4f4e227cのNode/V8 62/62、CI3/3、固定bundle/local 34calls/36steps、結合回帰成功。独立評価済みの指摘に対する限定修正・自己回帰であり新規独立評価ではない。既存承認7461350109/7458316307/7456507011を厳格適用。初回owner/main/attempt1/Free明示・artifact成功・既存Environment/共有排他・実行器の全履歴単回/対象/最新main/実応答/予算ゲートを保持する有効化候補。実配備・実機未実施。追加承認不要、実行可能段階でownerによる新規dispatch1回のみ。旧固定候補とGEN207受入は別。恒久推定別、通知停止維持、本番/実データ/権限/費用変更なし。

- **PROD-RESUME-20261202 GEN213 / 初回限定Workflowサービス障害対応（#517 / #981）** — ユーザー追加承認 #517 comment7461350109。固定隔離資源1回、HTTP200完全SERVICE_UNAVAILABLEの明確な応答のみ、既存Billing403・D1/Worker70%・DO初回・固定100steps/40call・最新main/排他/非再送を維持。通常診断は実行許可なし。最新mainの診断分類をPR976実行器へ結線し、擬似証明注入を廃止。Node自己回帰51/51、既存readiness/permit/REST回帰PASS、固定候補b32284049b6507fe6909f29d224b99ca45aed1c6不変。独立評価最大中・未実施、CI/実配備別判定、initialize if:false。Drive実ソース保全、次は対象SHAのCIと独立評価、初回有効化の条件照合。恒久推定方式は別、通知停止維持。本番/実データ/権限/費用変更なし。

- **PROD-RESUME-20261202 / GEN202独立レビュー後続** — #517、PR976 GEN202 abd1ee383f0f18e3015ac6f1a75c6a941cb7eff9、PR972固定 b32284049b6507fe6909f29d224b99ca45aed1c6。独立品質・UX評価で、初回例外の認証失敗混同とWorkflow定義読戻しの公式応答差を指摘。初回例外を原因確認まで停止し、診断は401/403・不正/部分応答を区別。固定Workflowの完全なinstance一覧で未起動を確認。GEN202の成果物を照合しローカルmock回帰成功。実行job if:false、専用の読取診断で原因特定が必要。隔離シナリオと当番担当・管理者・LINE実機の受入を区別する。

- **PROD-RESUME-20261202 GEN202 / 非公開単回Workflow実行器の結線・再起動防止** — #517 承認7458316307。GEN201実行器/固定bundle SHA・同run artifact照合・D1単回fence/実行結果postimage結線、mock/実local成功。GEN202はGitHub workflow_dispatch全履歴が現在の1件のみ・owner/main/初回/同版を確認してからCloudflare処理を許可する候補を追加。実行job if:false維持、既存通常基準/本番保護不変。独立評価と実環境のREST/権限/Free制限は未確認。PR972/976 draft、固定候補不変。

- **PROD-RESUME-20261202 GEN200 / 初回Workflow限定安全判定とREST候補** — #517 承認7458316307。固定隔離環境のGEN199確認済みエラー組のみ許容し欠測を0にしない。初回固定REST定義/instance/終端確認候補、異常系mock、通常基準維持。実行器への結線・独立評価・実配備は未完。initialize if:false、PR972固定候補維持。

- **PROD-RESUME-20261202 GEN192 / 初回限定隔離検証** — #517 承認7456507011。実診断47642517676成功・D1/Worker余裕・DO全3 NO_DATA、未配備画面確認。初回だけの全件空namespace＋全3欠測、固定対象・40呼出以内・再使用禁止・配備前後照合を追加。欠測を0としない。通常安全基準維持。実行job無効、実初期化・配備なし。独立評価、実接続権限・REST契約・CIを残す。

- **PROD-RESUME-20261202 GEN185 / 隔離実行器候補** — #517 作成成功7455512445、PR972 GEN184 b32284049b6507fe6909f29d224b99ca45aed1c6全CI5/5。未統合アプリのmainへの先行統合を避け、固定SHAの架空fixture・Worker bundleをsecret-free jobで生成、同run artifact hashとメモリ再現、main側固定ID実行器を分離。初期化専用live jobはif:falseで未有効化、DO初回deploy=true・固定ID/厳密版/active100%/SQLite namespace照合の実行器候補を追加。Worker/D1 fresh quota、独立random秘密（永続化なし）、外部通信なし。版一覧・DO一覧のページ完全性、DO ID突合を追加し、private実呼出し手段と独立品質評価未成立のためjobはif:false維持。実秘密は後続実呼出しでgateのみ安全に引き継ぐ方式を別途検討し、pepper回転禁止。実初期化・配備未実施、本番/既存環境不変。

- **PROD-RESUME-20261202 GEN203 / 独立評価後の読取専用診断** — #517 独立品質・UX評価7458701094、PR976修正版43384e7579b5cee415b736c22b7fff98fb2c4e66はdraft・実行job if:false維持。PR979は診断のみ分離し401/403・不正/部分応答・固定原因分類・公式Settings.enabledを判別、必要時1追加読取。欠測を0にせずapprovedCauseVerified=false、実配備不可。CI成功後mainからownerの新規読取dispatch1回、観測後に例外適合を再判定。通常基準・本番保護・権限・固定候補は不変。実機受入は別途。

- **PROD-RESUME-20261202 GEN198 / Workflow単回検証の実行条件確認** — #517 承認7457038499、PR976 GEN197 72931687995815bf1857a7060d69bfa6ed3c4e7f、実ローカルWorkflows 34呼出/36ステップ/17集計/外部0・公開fetch閉鎖。既存の読取診断に完全なWorkflow/DO一覧、step-start推計、既存tokenの公式billable/usage読取を追加。欠測・拒否・不完全・storage未証明で停止、測定値ゼロ推定や新規権限なし。main owner初回dispatch/共有排他、GET・固定GraphQLのみ。本体/配備/実資源変更なし。残: 実枠観測、固定REST起動・結果照合結合、独立評価、単回実配備。

- **PROD-RESUME-20261202 GEN189 / 隔離実行条件の読取専用診断** — #517、PR972/976 draft維持。GEN188の固定候補・実行器を維持し、作成済み固定IDのみ未配備/非公開を確認する読取専用workflowを分離。既存D1/Workerアカウント集計＋DO invocation/periodic/SQL storage観測、欠測・異常・70%余裕の区別。推計であり課金実測、全storage、Free/権限/実配備許可とはみなさない。owner/main/初回dispatch、既存Environment・共有排他、PRはoffline。GETと固定GraphQL queryのみ。本番・既存環境・実資源変更なし。CIと独立保全を確認し、読取専用PRのみ統合後に手動単発観測を案内。既存空資源の再作成禁止。

- **PROD-RESUME-20261202 GEN183 / 隔離空資源の作成実行器** — #517 承認7453754223。実接続run47634225409、Worker HTTP200/success true/errors null/9件、D1 HTTP200/4件、D1 quota 2026-12-06 18:39 JST 62読取/5書込/70%内。Worker正常nullだけ適合、9/4再現回帰。初回offline CIでD1診断コードの数字を固定コード正規表現が拒否したため、数字許容に修正。別専用workflowはowner/main/初回dispatch/Free確認チェック/共有排他/最新main/新鮮D1・Worker観測/100 Worker・10 D1上限/名前不存在を必須、固定名の非公開空Workerと空D1だけ一度作成・各不変ID独立GET、結果不明・既存名で停止し非再送、削除/初期化SQL/配備/課金/本番/既存資源変更なし。ユーザーはFree確認後の新規workflow起動のみ。実作成後のempty schema・初期化/DO/配備・独立評価は別判定。PR972 draft維持、main追従必要。

- **PROD-RESUME-20261202 GEN182 / 隔離接続復旧** — #517。PR973統合54e6ea96、ユーザーmain限定/bypass無効完了報告。run47632999387 offline成功、read-only job146029646567 `ISOLATED_PREFLIGHT_RESPONSE` 停止。API応答の具体原因未特定、トークン再発行不要。endpoint別固定型/件数/数値エラーコードの診断、成功かつ完全paginationの場合のみ空errors省略を許容、独立D1/quota観測、auth/429/transport即停止を追加。書込/作成なし。実観測未完、PR972本体draft、main追従必要。本番/既存資源保護維持。

- **PROD-RESUME-20261202 GEN180 / 隔離検証・読取接続** — #517 承認7453754223、PR972 GEN179 925c794d3566ae7bb79992a32309f11808cab5b7 全CI5/5。ユーザー専用Environment/secret/var登録画像確認（値・完全変数名・有効性は未確認）。短期検証account専用token、main限定ブランチ保護を案内。独立した読取専用workflow候補（main dispatch初回のみ、既存stage排他、PRは秘密なし、対象account固定、GET inventory/GraphQL quotaのみ）。実資源作成・本番変更なし。main統合/実行/Free plan/権限・独立評価・配備は別判定。PR972本体を先に統合しない。

- **PROD-RESUME-20261202 GEN138** — #517。GEN136非公開通常版5コード/headers完成7443951137、限定初期開発者登録承認7443992603/7320670924。GEN137 PR969/main b8f3ba30…・専用登録/架空CI5/5・Drive保全、統合後ブラウザ既存警告fixture失敗2回（7444193407）。GEN138はcloseイベント完了を待つfixture修正と限定版単一bundle/strict inherit既存6secret/keep_assets worker-first/版のみPOST・厳密readback/閉鎖状態のみ元版復元contractをoffline検証。live実行器・通常quota/NO_DATA/排他/単回permit・独立評価/配備/本人実機/再閉鎖未完。既存5/旧3版・60表/初期登録保護、初期化/一般公開/通常業務/旧LINE/外部送信/Cron/実残高/secret削除禁止。

## 作業再開・索引の利用
GitHubを正本とし、最新main・関連Issue/PR・CI/配備・独立保全を照合。状態は固定版時点であり完了扱いしない。肥大化した旧索引（全33,161文字・全作業の詳細・GEN24〜128等）は[変更前mainの固定版](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/60aec42399da0e7cbf5dd19047f96561f3885519/docs/ACTIVE_TASK.md)に完全保持。以下は再開用の名称/関連番号索引のみ。各案件の詳細は固定版から復元し、最新承認を確認。

- MONTHLY-GROUP-FLEX-20261204 GEN1（承認済・25日グループ配信カード化） — #919。詳細は固定版・関連Issue/PRを照合。
- FINAL-UI-RESIDUAL-20261204 GEN3（承認済・合流候補） — #910 #911 #916 #914。詳細は固定版・関連Issue/PRを照合。
- AUDIT-ACCESS-20261204 GEN3（配備後検証修正） — #914。詳細は固定版・関連Issue/PRを照合。
- FRIENDSHIP-REFRESH-20261204 GEN4（#906 追加承認済） — #906 #907。詳細は固定版・関連Issue/PRを照合。
- FRIENDSHIP-ROSTER-20261204 GEN3（承認済） — #906 #907 #898。詳細は固定版・関連Issue/PRを照合。
- #898 GEN4 復旧候補 2026/12/04 — #898。詳細は固定版・関連Issue/PRを照合。
- ATTENDANCE-MENU-IMAGE-20261204 GEN1 (#898) — #898 #894。詳細は固定版・関連Issue/PRを照合。
- #899 GEN7（新規一回限り90%超過・通常コード更新承認） — #899 #903 #902。詳細は固定版・関連Issue/PRを照合。
- #899 GEN6（復旧版証明失敗・特例消費済） — #899。詳細は固定版・関連Issue/PRを照合。
- #899 GEN5（今回限り90%超過承認） — #899 #902 #745 #901。詳細は固定版・関連Issue/PRを照合。
- MANAGEMENT-HEADER-ROSTER-20261204 GEN4（承認済・配備後検査復旧） — #899 #901 #877。詳細は固定版・関連Issue/PRを照合。
- MANAGEMENT-HEADER-ROSTER-20261204 GEN1（承認済） — #899。詳細は固定版・関連Issue/PRを照合。
- MENU-PROXY-ATTENDANCE-20261204 GEN1（承認済） — #896。詳細は固定版・関連Issue/PRを照合。
- MATCH-TITLE-20261204 GEN1（承認済・実機不要） — #894 #892。詳細は固定版・関連Issue/PRを照合。
- FINAL-UI-WIDTH-20261203 GEN1（承認済） — #892 #886。詳細は固定版・関連Issue/PRを照合。
- FINAL-UI-20261203 GEN1（承認済） — #886 #890。詳細は固定版・関連Issue/PRを照合。
- RECEIPT-PROGRESS-20261203 GEN1（承認済） — #889 #887 #886。詳細は固定版・関連Issue/PRを照合。
- RECEIPT-PERF-20261203 GEN2（承認済・移行前最終確認と分離） — #887 #888 #885 #886。詳細は固定版・関連Issue/PRを照合。
- RECEIPT-REGISTRATION-RECOVERY-20261203 GEN3 — #838 #882。詳細は固定版・関連Issue/PRを照合。
- RECEIPT-OPTIONAL GEN20 — #872 #874 #882 #838。詳細は固定版・関連Issue/PRを照合。
- QUOTA-OBSERVATION-ON-DEMAND：#745 最新承認7375198736、独立観測30分/15分制限廃止、5分は参考、要求ID単回・排他・配備内実測ゲート維持。CI/統合は別判定。
- FINANCE-RECOVERY-20261203 GEN31 (#872) — #872 #874。詳細は固定版・関連Issue/PRを照合。
- FINANCE-RECOVERY-20261203 GEN30 (#872) — #872 #873 #874 #838。詳細は固定版・関連Issue/PRを照合。
- TITLE-UNIFY-20261203 DONE（検証）：#833 実機7/7、CI4/4、#839 Worker/Pages配備成功、2026/12/03 09:48受入。20px/26px・ガチャ/確認popup除外。本番別承認。
- ORDINARY-RECOVERY-20261203 GEN9（承認済）：基準 51107b52、#840。祖先版・限定差分・全先行未変異証明。通常90%/NO_DATA/排他/特例保護維持。GEN8 CI3/3、最新版CI・実復旧別判定。#833は受入済み。
- 操作履歴統合 #834 — #834 #852。詳細は固定版・関連Issue/PRを照合。
- 大会エントリー #731 — #731 #787 #790 #791。詳細は固定版・関連Issue/PRを照合。
-  D1無料枠 #745：CP82/#783、#792統合、#753旧Draft自動統合禁止。詳細・未完候補。 
-  開発無料枠ルール：最新承認：実測中心、完全予測UNKNOWN単独停止廃止、残10%以下は実行/延期報告・追加確認不要。既存70/90・固定reserve・NO_DATA/排他維持。 
- 共有無料枠・自律確認 — #865 #870 #873 #875。詳細は固定版・関連Issue/PRを照合。
-  日程・個別フォロー #517：#782 の個別フォロー履歴集約を維持。12/1の対象2名のAPI受付と本人受信を確認済み。他1名の到達、グループ、月次は未確認。日程25日自動確定・各未確認実機項目はIssueと前版履歴を参照。 
- マイ☆スマッシュ #663 — #663 #685 #700。詳細は固定版・関連Issue/PRを照合。
- 集金管理の障害分離 #857 — #857 #856 #858。詳細は固定版・関連Issue/PRを照合。
- 領収書管理 — #741 #742 #788。詳細は固定版・関連Issue/PRを照合。
- 領収書保存失敗復旧 #838 — #838 #862 #868 #869 #871。詳細は固定版・関連Issue/PRを照合。
- 検証領収書ACL恒久対策 #829 — #829 #828。詳細は固定版・関連Issue/PRを照合。
- Actions自動起動 / 本番事前確認 #789 — #789 #867。詳細は固定版・関連Issue/PRを照合。
-  AI自律開発 #785：開発と独立評価、担当交代、並行作業の方針と実績はPRと[継続ポリシー](DEVELOPMENT_CONTINUITY_POLICY.md)を参照。手動指示/自動再開予約の競合防止承認。 
- 参加連絡・日程確認 — #807 #809。詳細は固定版・関連Issue/PRを照合。
-  多人数対応・横断UI改善：#815 f932fd22 CI4/4、独立保全済。[詳細・配備記録](MULTIUSER_UI_20261202.md)。 
-  多人数対応 第3段階：#816 / 0d057afe main統合、候補CI4/4、Worker 46812678075・Pages 46812675861成功。独立保全10/10。実機FBに基づく後続改修は次行。 
-  多人数対応 第4段階・実機FB：#817/#818 416b3718 CI・Worker/Pages成功、ユーザー実機OK。集金フッター14px・当日補正10.5px維持、後続配備別判定。[記録](MULTIUSER_UI_20261202.md)。 
- 利用者情報一覧 DONE（検証）：#812 db281d11 CI4/4・配備・実機7/7済。証跡。
- 参加者一覧統一 DONE（検証）：#811 9ac10a72 CI4/4・配備・実機6/6済。証跡。
- リリース前品質改善 RELEASE-QA-20261202：最小400dp必須・ユーザー承認済み。第1候補/残作業は [点検記録](RELEASE_QA_20261202.md)。統合/CI/検証配備は別確認。画像完成済み・大会休止・本番個別承認維持。
- QUOTA-GITHUB-READ-DIAGNOSTIC-20261203 GEN3 DONE — #878 #872 #874。詳細は固定版・関連Issue/PRを照合。
- MANAGEMENT-HEADER-ROSTER-20261204 GEN3（承認済・配備復旧） — #899 #900。詳細は固定版・関連Issue/PRを照合。

## 懸念（No-Go）・保護条件・参照
[仕様優先順位](SPEC_PRIORITY_POLICY.md)・[継続](DEVELOPMENT_CONTINUITY_POLICY.md)・[配備とユーザー作業](DEPLOYMENT_AND_USER_ACTIONS.md)・[機能完成計画](FEATURE_DELIVERY_PLAN.md)・[本番構成](APP_NATIVE_PRODUCTION_PREPARATION.md)・[SESSION_HANDOFF](SESSION_HANDOFF.md)。旧47 GAS_ONLY、旧Sheets/Form非移行、認証・権限・監査・会計・無料枠/NO_DATA/排他、個別本番承認、結果不明非再送、独立保全。大会entry休止、旧Draft #753/#685/#700/#662/#624/#42/#96/#100/#102保護。過去履歴を勝手に再実行しない。

## 完了済み
初期登録独立照合（#517 7439324403）。その他の検証実機済み履歴は固定版と該当Issueの受入証跡を参照し、完了済み作業を再実行しない。

## 未完了
PR #958 通常稼働版の非公開配備機構・総合検証。PR #959の本番追加は完了、再実行不要。ユーザーの既存承認・個別承認条件を保持する。その他は上記名称索引から最新状態を照合。
