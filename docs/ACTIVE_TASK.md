# 現在の開発作業（既存標準アプリのD1移行）

- **PROD-RESUME-20261202 GEN129（通常稼働候補）** — #517 7439324403 初期登録独立照合完了、7439382763 個別承認、基準60aec423。専用 `feat/prod-normal-candidate-gen129`。既存本番生成ソース・ready/marker・初期化経路拒否・正常業務導線・領収書本番scope・既存UI資材変換をオフライン候補で検証。公開default/cron拒否維持、実行器/本番pack未完成、全業務・本番依存設定/実workerd/独立品質評価/配備安全条件は別判定。初期登録再実施/実secret削除/実書込/LINE切替/公開禁止。旧47 GAS_ONLY・旧データ非移行。

- **PROD-RESUME-20261202 GEN128（事後GET停止・オフライン改善）** — #517 7438945372、run47526153377/run2 failure、基準6bff9215。管理GET19/19・通常quota 2905/34/42、SQL送信・応答/metrics形通過後REST_READ_FAILED。登録一致/実read数未記録、旧permit退役・再送禁止。専用 `fix/prod-registration-postcheck-gen128` で固定SQL検証済み集計を暫定証跡として出力、後段GETのphase/HTTP/transport/rate/停止を非機密分類。既存ゲート不変、最終成功と区別。新規個別承認7439016802受領、前回失敗run2と新承認recordに束縛するv2単回permit、旧v1拒否。CI・独立保全・main照合後のみ統合、本人manual待ち。残存5secret削除/配備/公開/書込禁止。

- **PROD-RESUME-20261202 GEN127（初期登録独立照合候補）** — #517 GEN126実証7438794545・承認7437364241、基準7b3abec7、専用 `fix/prod-registration-evidence-gen127`。run47525230071 success、#4閉鎖コード稼働/外部閉鎖/残存secret5確定、旧run再送禁止。既存GET閉鎖/target証拠再利用、正常実測D1/Worker quota・同一token REST直前/事後測定、固定SELECT 1batch/2048read/0write、本人一致・setup ready・開始日2026-12-05/0円・監査を集計のみ出力。個人値/秘密非出力、単回新permit/本人manual/共有排他。CI・独立保全・最新main別判定。残存secret削除・再配備・公開・書込禁止。

- **PROD-RESUME-20261202 GEN126（run15事後GET診断候補）** — #517 個別承認7437364241、GEN125 7437310180、基準f8a26550、専用 `fix/prod-closure-diagnostic-gen126`。run47515119335/run15 attempt1 failure、旧permit再送禁止。固定対象・#2/#3版pin・元配備pin・#4内容/稼働版・全閉鎖・settings/secret名型件数（既知名のみ、値非出力）を既存管理REST実測と最大20 GETで照合。新workflow本人初回manual/別permit/最新main/共有排他、旧run11経路退役のまま。CI/独立保全/実行時照合は別判定。D1初期登録結果は承認済み、閉鎖確認後に固定SELECT・予算・0writeの別候補。再配備/公開/削除/業務書込禁止。

- **PROD-RESUME-20261202 GEN116（run11事後GET診断）** — #517 個別承認7435542734、GEN115 7435402569、対象run47499890319/run11/基準fc2fcf30。現main22633391、専用 `fix/prod-run11-read-diagnostic-gen116`。既存診断の固定prior/approvalを今回へ更新、workflow ID固定、旧run/旧permit/別run/期限切れ/改変拒否回帰。#2 pin/閉鎖/全inventory/GET上限20・共有排他不変。#3作成時刻下限は過去不明結果も検出するため維持。CI・独立保全・main照合後の新permitで本人手動起動のみ。本番配備/公開/削除/SQL/実データ書込禁止。

- **PROD-RESUME-20261202 GEN115（multipartの公式SDK整合）** — 直接workerd架空pack74modules/1154333bytes/292952gzip・CI47502171394/job145618414560 success（変更前のpart名に基づく実runtime起動）。公式Wrangler公開create-worker-upload-formはpart名/filenameとも完全module path、本番uploadFormはfilenameのみbasename。階層保持・名前一致へ変更、標準送信guardもname/type/size/本文照合、wire roundtrip回帰。原因候補の具体的差異解消であり10021根本原因確定・cloud配備成功ではない。業務/秘密/権限/予算/閉鎖・保持#2 pin変更なし。PR953継続、再検証/独立保全後統合、実環境診断は別承認。旧permit再利用不可。

- **PROD-RESUME-20261202 GEN115（10021・直接workerd検証）** — #517 GEN114引継ぎ7435128629を再利用、PR953継続・基準fc2fcf30。Miniflare設定API変更を公開changelogで確認。既存multipart架空pack検証を公開workerd Cap’n Proto schemaの直接起動（unix socket・internet allow=[]・子環境資格情報なし）に置換。モジュール名/bytes/compatibility date保持。実cloud validationとは区別、配備/SQL/LINE/外部呼出なし。実環境事後照合・新規配備は別承認。CI/独立保全後判断。

- **PROD-RESUME-20261202 GEN114（run11 validation 10021・実runtime検証）** — #517 7435019714、run47499890319/job145611295575 failure、D1 478/0、HTTP400/10021（実送信・拒否確認）、事後inventory未確認。基準fc2fcf30、専用 `test/prod-runtime-validation-gen114`。旧run/permit退役、一般公開停止。検証環境はbundle単一module、本番は複数module multipart、保持版#2の生成ソースと現main差分はwitnessのみ。既存架空入力から正確なmultipartを作り直し、同じWrangler toolchainのlocal workerdでmodule graph起動・閉鎖を検証。Cloudflare実配備とは区別、外部認証/SQL/Worker実呼出/本番操作なし。CI/独立保全後のみ判断、実環境診断・新規配備は別承認。監視停止。

- **PROD-RESUME-20261202 GEN112（実診断成功・非配備確定）** — #517 7434756985、run47498167600 success、17GET、残存#2のみ/配備0/公開・preview false、D1書込0。旧run10/許可退役。基準05412e3c、専用 `fix/prod-upload-outcome-gen112`。安全ゲートは維持し標準PUTの拒否・応答不正の非秘密数値コードと送信直前停止/HTTP403/HTTP200拒否/通信例外回帰を追加。旧ログでは根本原因確定不能、新時間窓・配備/公開は別承認/本人ready前停止。CI・独立保全後統合判断。監視停止維持。

- **PROD-RESUME-20261202 GEN111（run10結果不明・管理GET診断）** — #517 7434485031、個別承認7434499974、基準67be4a57、専用 `fix/prod-upload-unknown-gen111`。run47496201417失敗、D1 478/0、PUT intent後ACKなし。送信前停止/HTTP/応答不明の区別未確定、再送禁止。既存REST budget/対象pin/旧#2照合・完全版/配備/route/zone/Pages inventory、GETのみ20回以内。#2のみ/#3未配備/#3配備の分類、公開・成功witness生成なし、最新main/owner/個別permit/共有排他。CI・独立保全後のみ統合、現物診断まで配備/公開停止。旧47 GAS_ONLY、監視停止維持。

- **PROD-RESUME-20261202 GEN107（標準非公開配備の手動入口候補）** — 基準8e328bb6、専用 `fix/prod-standard-dispatch-gen107`、#517 7433775067。既存標準実行器・個別permit/owner_ready/次回公開と閉鎖permit・証跡を手動Environment workflowへ結線。通常NO_DATA・初回限定例外・60call/期限/排他・旧47 GAS_ONLY維持。候補CI・独立保全・品質評価・最新main照合後のみ統合判断。実本番配備/permit発行/初期化窓開始なし、本人準備と個別承認前停止。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。

- **PROD-RESUME-20261202 GEN106（実読取成功・後段候補追従）** — #517 7433671103、run47490898528成功478/0、schema/空業務/残存#2/閉鎖事後確認、D1 observed/Worker NO_DATA。基準46e6c128、専用 `fix/prod-standard-proof-order-gen106`。#947後段候補と#948順序改善を選別結合、標準mutation dispatch無効維持。本番個別承認/本人ready前停止。CI/保全は別判定。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。

- **PROD-RESUME-20261202 GEN105（第2読取の送信前停止・証明順序改善）** — #517 7433398748、run47489040886 failure、batch1 HTTP200/schema確認通過、batch2未送信。基準f8e20d56、専用 `fix/prod-initial-read-proof-order-gen105`。短期REST計測をremote proofの後に取得、同期local/期限/残量・固定SQL条件維持、時間経過回帰と限定診断。旧run再送不可、実環境再確認/個別承認待ち、#947未統合・標準mutation無効。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。

- **PROD-RESUME-20261202 GEN102（初回限定読取の結果不明・診断改善）** — #517 7432677328、run47484034160 failure、基準edef9051、専用 `fix/prod-initial-read-diagnostics-gen102`。実送信有無未確定・再送禁止。初回限定SQL前の同token明示REST測定/対象再照合と非機密段階ログ、未知結果・通常条件・固定SQL/予算/事後確認維持。オフライン候補、実環境操作未承認、標準mutation無効、#945後段候補保全。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。

- **PROD-RESUME-20261202 GEN101（初回限定NO_DATA読取候補）** — #517 GEN100 7432352926、ユーザー承認7432438681。基準 `6cf13565`、専用 `fix/prod-standard-initial-read-gen101`。両NO_DATAの実証run47481753652を再利用、固定残存#2/閉鎖/既存metadata/Pages/実測部分reserve・新規単回read-only permit・管理REST予算・2batch/2048read/0write、初回限定計画を維持。通常read/通常quota/既存例外は不変。時限窓開始なし・標準mutation未解禁。CI/独立保全/現物読取/実配備は別判定。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。

- **PROD-RESUME-20261202 GEN99（#943 非時限の現況確認候補）** — GEN98 head `1dce322f`、同一専用branch。既存retained GET・通常quota/NO_DATA・bounded schemaの読取専用化。ユーザー即時対応可能報告あり（現在の会話限定、実本番個別承認とは別）。時限permit/初期化窓を開始せず、現況読取の新個別permit/実行は未承認・未実施。新標準mutationのmanual選択肢を未公開に戻し、新規公開は読取専用経路のみ。CI/独立保全/統合判断は別判定。旧空Worker前提preflight再送なし。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。

- **PROD-RESUME-20261202 GEN98（#943 標準実行器・公開/閉鎖候補）** — 基準GEN97 head `bc2fa637`、同一専用branch。標準操作の既存認可/metadata/通常quota/CP111 schema・残存版pin・管理REST・HMAC一体証跡、既存公開/閉鎖処理へ接続。即時対応の時間制限付き操作は開始前停止、owner_readyと公開/閉鎖個別permit先行照合。手動workflow候補のみ、Draft未統合。保護閉鎖は期限後も可、新規初期化窓の再発行/再配備は別途現物/個別承認。CI/保全/独立評価は別判定。本番変更/許可発行/旧実証再送なし、監視paused。[仕様](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。
- **PROD-RESUME-20261202 GEN97（標準配備候補・残存#2保持）** — GEN85 A/B/C承認7428431833、GEN96成功7430628084/引継ぎ7431136339。基準 `232717bf`、専用 `fix/prod-standard-retained-gen97`。既存transportの標準PUT/対象・route・binding/内容照合を再利用し、残存#2→#2/#3・閉鎖・単回・通常quota・準備後30分窓を追加。候補模擬回帰、実行器/permit/公開閉鎖witness結線・CI/独立評価/保全は別判定。本番実行不可、旧Draft929/937保全、旧47 GAS_ONLY・非移行、監視paused維持。[候補](APP_NATIVE_PRODUCTION_STANDARD_GEN97.md)。
- **GEN95（固定初期版のbindings明示証拠候補）** — GEN94 run47469607662成功、bindingsのみ欠落、コード完全一致・配備/secret空。#517 GEN95 7430575530。基準432ddcfe、専用 test/stage-standard-binding-proof-gen95。欠落は空扱いせず、同一版ID/番号の公式別GET resources.bindings明示空配列のみ代替証拠。その他既存条件維持、最大32管理call・fresh quota・排他・最新main・固定資源・旧run再送なし。標準PUT未実施、候補CI/保全/最新main確認後のみ統合、実環境未実行、本番不変。

- **GEN94（固定初期版の読取分類・承認済）** — #517 comment7430398943、GEN93 run47468446882 は全zone/routes照合通過後 VERSION_READBACK 停止、標準PUT未開始。基準4b992e5e、専用 test/stage-standard-version-read-gen94。既存固定seedのみ、既存2資格情報、管理GET最大6、旧失敗run/初回manual/最新main/共有排他、固定項目の一致/欠落/null/型不正/不一致のみ、原文非出力。配備/SQL/Worker実行/削除/権限変更なし。CI/独立保全/最新main後のみ統合し本人手動診断を一回。診断成功≠配備成功。旧run再送禁止・本番保護。

- **GEN93（標準配備・残存検証資源限定候補）** — #517 GEN92 7429788861のユーザー承認。固定main eeed12a6、専用 test/stage-standard-retained-gen93、旧run47463925793のseed e35dc951-f3bf-4a14-bb03-4e653471ce4f保持。新規作成/seed再実行/削除なし。全Worker metadata読取、全zone/route読取、固定Worker Editorを分離。旧実行再送不可、専用初回manual、全閉鎖/版/配備照合、fresh quota・排他・最新main・一回PUT・事後照合候補。CI/独立保全/権限仕様確認後にのみ統合・本人設定案内。実環境未実行・本番不変。

- **GEN89（標準配備検証の設定参照修正）** — GEN88の本人Secret登録画面を確認。既存stage workflowと同じ `vars.ZS_APP_STAGE_ACCOUNT_ID` を利用し、誤ったsecrets参照を修正。既存設定や権限変更なし。専用PR939、回帰CI/独立保全/最新main照合後のみ統合。旧SHAでの手動実行は不可、実環境未実行。

- **PROD-RESUME-20261202 GEN88（標準配備の独立検証候補）** — #517 GEN85/87承認。基準 bed1dbe7、専用 test/stage-standard-deployment-compatibility-gen88。検証用固定新規Workerのみ、閉鎖/無データ、通常quota、共有排他、既存資源/本番/旧PR保護。標準API挙動の確認のみ、旧拒否結合試験の代用不可。候補CI/独立保全/最新main確認後に本人短期Token設定、manual一回。実配備未実施。 [仕様](STAGE_STANDARD_DEPLOY_PROBE.md)。

- **PROD-RESUME-20261202 GEN71（残存1版保持・読取照合）** — #517 comment7419487755承認。GEN69 run47390321741/job145241637299: 83ea84a8… ACK/読戻し成功、dadafe73… DELETE HTTP409、後状態未確認。旧run/permit再送禁止。既存読取診断run3 attempt1でGEN69実証snapshot/管理API再測定を再利用、17GET以内、残存2番版のみ・全内容/対象/閉鎖/配備0を再照合、削除/配備/SQLなし。PR929既存候補は保持（旧2版前提のためそのまま起動不可）、現物証跡確定後に差分だけ検討。通常安全条件・個別permit・無料枠・Worker本体/D1/GAS/LINE削除禁止維持。CI/独立保全後のみ統合、監視停止。

- **PROD-RESUME-20261202 GEN69（管理REST再測定）** — #517 comment7419222187承認。GEN67 run47388237337: r1199/t1, q1200/w300 globalSingle=true、D1両header欠落。固定D1 metadata GETを同一bootstrap tokenのWorker一覧実測前後で挟む。事前実測は送信時消費し失効持越し禁止、後段実測/同一policy不成立は停止。DELETE直前は対象版内容GETと新規残量実測、500ms以内かつt内、余裕10/最大60/429停止/非再送。旧run1/2/3・permit不可、修正版run4 attempt1のみ別permit。通常配備ゲート/Worker本体/D1/GAS/LINE不変、実削除未実施。CI/独立保全・最新main照合後のみ統合、監視停止。

- **PROD-RESUME-20261202 GEN67（読取診断・REST枠同定）** — GEN66 run47387437471/job145231464503: GET1 HTTP200/REST_LIMIT_MEASURED、GET2 D1 list HTTP200/REST_LIMIT_MISSING、REST_LIMIT_UNKNOWN。削除intent/ACKなし。単一1200/300実測policy条件の不成立理由は不明、欠測を許可しない。既存GEN63読取専用診断のrate/policy数値・一致判定のみ追加し、既存同一枠gate/最大14 GET/排他/対象照合を維持。削除run1/2/3・permit再送禁止。診断run2 attempt1のみ、旧失敗run照合。削除・Worker本体/D1/GAS/LINE/通常ゲート変更なし。CI/保全後に診断を実施し根拠なき変更を避ける。監視停止。

- **PROD-RESUME-20261202 GEN66（同一管理REST枠）** — #517 comment7418885665承認。GEN64 run47385502316はGET2でREST_LIMIT_UNKNOWN、削除前停止。公式D1管理REST共通制限に従い、同一bootstrap tokenの実測1200/300単一policy・直前/30秒以内/リセット前・固定D1 metadata GETのみ欠測の保守控除を許容。異常書式/個別枠/別token/期限切れ/429は停止。DELETE前は直前Worker版GET実測を再確認。既存GEN51/57版inventory verifierを再利用。最大60/余裕10/対象/排他/通常配備ゲート維持。旧run1/2とpermitは使用不可、修正版run3 attempt1だけを新規permitに束縛。実削除未実施、CI/保全/自己レビュー後のみ統合。監視停止、Worker本体削除禁止。

- **PROD-RESUME-20261202 GEN64（GEN63実診断修正）** — run47384411214/job145220821848: 最初のworker-list HTTP200、success=true、errors=null、REST rate header解析可。GEN62のerrors=[]限定判定が原因、run47383151026はDELETE_INTENT前停止。nullと空配列のみ明示的正常扱い、その他異常拒否・全対象検証は不変。固定段階ログ追加。既存削除workflowの旧run1/permitは使用不可、修正版のrun2 attempt1だけを新規permit/旧失敗run照合・現物完全確認の下で候補化。CI/独立保全/自己レビュー必須。対象2版以外・Worker本体・通常ゲート・D1/GAS/LINE/旧運用変更禁止。監視停止。削除未実施。

- **PROD-RESUME-20261202 GEN63（#931・読取専用原因切分け）** — GEN62 run47383151026は事前確認REST_READ_FAILED、削除intentなし。旧単回run再送禁止。基準b7807a81、専用 `fix/prod-version-reset-readonly-gen63-20261205`。同一snapshotと既存対象pinを再利用、管理GET最大14・固定段階名/HTTP status/JSON envelope/rate header分類のみ記録。Worker/D1実行・SQL・削除・配備・公開なし。本人main初回manual・共有排他・旧失敗run照合。CI/独立差分保全/自己レビュー後のみ統合。診断結果により原因を確定し、旧runは再送しない。PR929保留、監視停止、既存通常安全ゲート維持。

- **PROD-RESUME-20261202 GEN62（単回管理API・候補）** — #517 comment7418121851の承認済み2版のみ。基準99646f27、専用 `fix/prod-version-reset-gen62-20261205`。旧PR929保留。既存対象pin、両version commitment/digest/窓、閉鎖/未配備/全inventory、管理REST実残量、単回owner手動/個別permit/最新main/共有排他、各ACK/読戻しを維持する候補。Worker実行・D1 SQL・Worker本体削除・配備・公開・旧run再送なし。CI/独立保全/レビュー/実行時照合は別判定。削除後legacyが残れば初回配備不可。現物削除未実施、通常ゲート不変、監視停止維持。

- **PROD-RESUME-20261202 GEN52** — GEN51実読取成功 comment7411039403・read-only evidence7411084479。未配備1版/配備0/閉鎖、元run4失敗を成功扱いせず、専用認証済み証跡・旧版期限完全終了・直後run5・旧版全生成内容digest/全binding・fresh D1・Worker限定例外・空DB・個別permitを条件とする非破壊版追加。旧版保持/活性化禁止、新版の通常v2 witnessで後続。legacy一覧掲載後の配備0確認と公式include=modulesを適用。既存通常復旧/公開/本番個別承認不変。CI/保全/統合後にのみ実行、監視停止。

- **PROD-RESUME-20261202 GEN51** — #517 GEN50 run47330156965 ACK後停止、承認7410912408。固定失敗runに限るGET専用照合を作成、現行初版/配備/公開/復旧permit条件は変更しない。旧版再送禁止。単一版/時刻/閉鎖/配備0/対象/全zone/Pages/固定binding/原本モジュールとdigestの確認。生成コード・秘密の同一性と成功witnessは未確定、活性化不可。CI・保全後に読取のみ1回、復旧方法は実証拠から決定。監視停止。

- **PROD-RESUME-20261202 GEN47（独立評価B・限定公開境界候補）** — 基準 `06f3648c`、専用 `fix/prod-publication-boundary-gen47-20261204`。#517 comment7410120026 の評価を再利用。公開PATCH前900秒/30分窓・個別permit・実測/欠測ゲートを不変。ACK+全公開読戻し+最新mainの後に900秒を下回った場合、確認済み公開・登録見送り・保護閉鎖要の専用固定状態を返し、再送しない。既存close-routeの個別承認・期限後閉鎖・置換手順を維持。900/899/期限終了の模擬HTTP回帰追加。既存初期化アプリの実際の認証期限を延長しない。候補CI・独立差分保存・差分評価・最新main/排他照合後にのみ統合判断。実配備・実データ・本番permit発行なし。モニタリング停止維持。次はCI、必要修正、差分評価、非公開初版の既存個別permit準備。正式公開は別ゲート。初期設定UXは別候補。

- **PROD-RESUME-20261202 GEN45（#921自己レビュー改善）** — GEN43候補を再利用。期限経過後に初版成功証跡を記録する場合、復旧だけに限定して受付、元run成功時刻は元の30分窓内、同一workflow ID/直後run番号/同一main/対象/HMAC/本人permitを厳格照合。通常activate/publishの証跡期限は緩和しない。旧版を再活性化しない。実環境変更なし。独立AI起動不可は未評価と明記。

- **PROD-RESUME-20261202 GEN44（#921最終自己レビュー）** — GEN43承認済候補の計画と実行経路の差を解消。本番初期化の確認済み実行器はWorker実測が存在しても同一の限定2batch（2048read計画/0write、完全schema・seed・空業務DB照合）を使用。通常の実測D1/Worker予算ゲート、NO_DATA専用例外、既存permit/対象/期限/排他を維持。従来の他用途の通常schema経路は不変。実測ありの一貫回帰追加。独立評価未実施、実配備なし、監視停止維持。

- **PROD-RESUME-20261202 GEN43（#921候補）** — GEN42承認 comment7408973608。失効済未配備の同一main初版に対し、新しい個別recover-closed-version permit＋成功済み初版HMAC/完全inventory/期限/DB空・D1実測/Pages0を照合し、deploy=false新規版を1回だけ追加する候補。旧版保持、復旧版v2 witnessは旧版hashを束縛、後続は2件完全inventoryから新版のみ選択。既存1版経路・通常ゲート維持。実配備なし、CI/回帰/独立評価が必要。モニタリング停止維持。

- **PROD-RESUME-20261202 GEN41（#921 統合回帰）** — 実D1通常reserve＋Worker真正NO_DATAの候補を、架空対象pin・metadata境界のfixture、実permit guard・SQLite・模擬HTTPで一貫検証。版作成→非公開配備→公開→期限経過後保護閉鎖→閉鎖コード置換、Pages存在、activate/publish期限不足・再送拒否。欠測を固定状態でログに残す。未配備の失効版から新たな初回版を作り直す処理は現行単一初版条件では不可。既存版/資源の削除・再作成、条件緩和は禁止。将来必要な場合は読取照合と新しい復旧仕様・個別承認が必要。独立AI評価未実施。本番変更なし・監視停止維持。

- **PROD-RESUME-20261202 GEN40（#921 Worker-only候補）** — 実診断run47305773623でD1通常reserve通過、WorkerだけNO_DATA。承認済み初回限定Worker計画予算を、実D1通常ゲート・固定対象・閉鎖状態・Pages0・既存個別permit・期限/最新mainと結線する候補。通常・D1 NO_DATA・legacy経路を変更しない。欠測を0にしない。版作成/activate/publish候補の実行器に限定、実配備未承認。CI/独立評価・実機・全体予算/期限復旧確認が必要。

- **PROD-RESUME-20261202 GEN40（#921）** — #924統合済みmain `4b35464c` を合流し重複読取処理・試験はmain版を採用。GEN37認証・予算候補4ファイルのblobを維持。実読取run47304121876/job144942698160成功、478read/0write、両NO_DATA、空業務DB・schema一致、未配備維持（#517 comment7407157548）。旧permit/SQL再実行禁止。配備ゲートの結線・日予算保証と期限切れ復旧・独立評価未完。モニタリング停止維持。

- **PROD-RESUME-20261202 GEN38（初回限定読取実行・監視予約停止）** — #921 GEN35/36の読取ライブラリを再利用した独立候補。既存manual Environment workflowに `initial-read-evidence` / `production-initialization-read-evidence` の専用単回permitを追加。真正NO_DATA・隔離・最新main・固定過去run・限定SQL・0write・2048計画/応答制限を満たす場合のみ実読取。通常quotaゲート、既存配備操作、既存schema/認証は変更しない。実行前に個別permit・CI/保全/排他を確認。旧run/特例再使用禁止、結果不明非再送。本番変異不可。ユーザー指示で予約停止、直接チャット継続。

- **PROD-RESUME-20261202 GEN33** — Pages Read 設定完了報告 #517 comment7405952518。公式Pages APIのper_page上限10に修正、初回限定NO_DATA検討用の読取診断では真正D1 NO_DATAの時のみWorker analyticsを一度確認して停止。通常collectQuota/SQL/本番変異gateは変更なし。CI・独立保全・main確認後、既存読取経路で新しい診断を一度実証。#921は別候補、日予算/例外結線未完成。

- **PROD-RESUME-20261202 GEN27（独立読取診断）** — 基準 `98bedaf7`、専用 `fix/prod-pages-isolation-preflight-20261204`。初回限定NO_DATA承認7404491283に必要なPages全件0の読取専用照合。既存token、固定GET一回、異常・欠測・権限拒否で停止。通常quota/本番変異/権限変更なし。CI/保全後のみ既存#789承認済読取経路で実確認。#921認証候補とは分離。

- **PROD-RESUME-20261202 GEN24（初回NO_DATA対策・承認済）** — [#517 承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7403681240)、基準 `a0c4fa0d`、専用 `fix/prod-bootstrap-no-data-gen24-20261204`。GEN22初版失敗・読取診断NO_DATA、旧run/permit/特例再使用禁止。現行Workflowの固定quota停止コード欠落を修正・漏えい防止回帰追加（ゲート変更なし）。限定公開時の認証前D1読取・拠点別rate limitでは全体1000 requests保証不可、現行30分窓と閉鎖・本人認証を維持した別段階の実行量制約/隔離証拠が未成立。本番変異は停止、候補CI/独立保全・実行方式の検討継続。一般公開/切替/名簿登録/課金/権限拡大なし。

- **MONTHLY-GROUP-FLEX-20261204 GEN1（承認済・25日グループ配信カード化）** — [PR #919](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/919)、基準 `f245a7b7`、専用 `fix/monthly-group-flex-20261204`。既存LINE共有のSkyカード＋短い全員メンション、月別日程/参加連絡CTA、30件ごと分割・単一push。個別通知・配信条件/無料枠/監査・旧原本/本番/実データ不変。候補実装とmock回帰保存、初回継続CI索引不足を本追記で補正。残りCI・独立保全/読戻し・最新main/排他・通常fresh quota/NO_DATA/90%/reserve・配備結果、25日定時実機受入を別判定。任意送信・時刻操作なし。詳細はPR最新証跡。

- **FINAL-UI-RESIDUAL-20261204 GEN3（承認済・合流候補）** — [Issue #910](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/910)／[Draft #911](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/911)＋[Draft #916](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/916)、基準 `dcf7d08e`（#914 GEN3復旧配備・ユーザー4/4受入済）。専用 `fix/final-ui-residual-910-gen3-20261204` に既存候補の実差分を合流。参加連絡内一覧Sky、日程コピー/共有・代理参加の成功通知、26画面ID回帰、LINE共有カード注意文のみ削除。旧候補を上書きしない。最新候補CI/独立評価/保全・担当排他・通常fresh quota/NO_DATA/90%/reserve・実配備・実機は別判定。旧原本・本番・実業務データ・#914既存成果不変。[分類・残存点検](FINAL_UI_RESIDUAL_20261204.md)。

- **AUDIT-ACCESS-20261204 GEN3（配備後検証修正）** — [#914](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/914)、基準 `38952a00`、専用 `feat/audit-access-20261204`。操作ログ一覧/詳細の既存全幅CSSへ統合、5分単調集約・本人/現役条件・既存監査MAX fallback・foreground marker・署名LINE候補。GEN2 main bfeab02f / run47259269065: DDL追加・Worker ACK済、POST_UPLOAD_SURFACE_AND_SCHEMAのSCHEMA_WITNESS_INVALIDで停止。再DDL/旧起動再送禁止。GEN3は許可済テーブル検証と非空行形状の修正のみ、CI/独立保全後の新規通常コード配備・全witnessを確認。GEN2 foreground既存session fallback/LINE raw gate修正、固定親・初回main push・UTC12/04限定の厳格70%/NO_DATA・排他・最新main・bookmark・DDL先行/flag後/全witness候補。実D1/本番/旧47不変。GEN1 CI3/4（PDF cleanup ENOTEMPTY）、GEN2 CI/ブラウザ/独立評価/保全/配備別判定。[作業記録](AUDIT_ACCESS_20261204.md)。

- **FRIENDSHIP-REFRESH-20261204 GEN4（#906 追加承認済）** — 基準 `1e4bc7f`、`fix/friendship-refresh-906`。#907実機4/4受入済。不明多発の原因は初回大会有効化でLIFF友だち照会bot bindingを意図的に除外していたこと。新独立 `APP_NATIVE_LINE_FRIENDSHIP_BOT_ID` は既存Messaging botとの一致を必須とし、証跡なしに有効化しない。通常LIFF exchange・Tallの検証済同一token経路で7日/不明15分cooldown・既存30日有効期限・非同期観測・管理者詳細の不明理由。大会休止/送信条件/フォロー任意/実データ/本番/旧原本維持。ユーザー画像で検証Login 2012771887 のLinked LINE Official Accountが未設定→`@657ovvkn / 全力☆スマッシュ D1検証` に設定済みを確認。GEN5ではMessaging 2012782629の既存bot・同一basic ID・現Webhookを実行時の読取で照合、既存通常quota/排他・最新main、固定親 `1e4bc7f`・件名 `approved-member-friendship-20261204: #906 linked validation bot only`・UTC12/04・初回main pushで独立bindingのみ追加、全設定読戻し/全Worker witness必須。GEN4 CI4/4・独立保全済。GEN5 CI・保全・配備・実機は別判定。異なるbot/欠測/既存設定/期限/親不一致は拒否、未知結果再送禁止。

- **FRIENDSHIP-ROSTER-20261204 GEN3（承認済）** — [#906](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/906)、[PR #907](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/907)、基準 `1e6efa27`、GEN2 `a2cfcc8b` CI4/4・Drive差分13件読戻し一致。#898復旧run47242203950成功・V12_READY/全Worker witness確認記録あり。共通LINE処理はV12 postback維持のまま観測独立化、索引両差分維持。大会公開休止、通知手動設定/配信条件、旧原本/本番/DB構造不変。追従後CI・独立保全・通常配備fresh quota/NO_DATA/90%/排他/最新main照合後のみ統合。実機は対象版配備成功後。

- **#898 GEN4 復旧候補 2026/12/04** — main `8fce01d4fea40ed317c374c29d6c077c29a8a87d`、初回run47234140621/job144709616569 09:13:59 JST NO_DATA、Worker/LINE変異step未開始。旧permit退役。固定親・新件名 `approved-attendance-menu-resume-20261204: #898 V12 pre-action recovery`、当日UTC限定、前回job全結果と現run単一性をread-only照合・実行ID束縛。既存厳格70%/NO_DATA/排他/最新main/全Worker witness/旧LINE保護を維持。候補CI・独立保全・実枠回復未確認。自動再開再登録なし、旧実行再送禁止。V12業務実装変更なし。

- **ATTENDANCE-MENU-IMAGE-20261204 GEN1 (#898)** — ユーザー「LINEリッチメニュー画像を進めて下さい」「後続を進めて下さい」、基準 `5b27dc73`、専用 `feat/attendance-menu-image-898-20261204`。通常閉鎖V12 24定義/6画像/24alias、V10既存動作・参加連絡・Sky・5tap・個別同期維持、V11大会休止/旧版保持。GEN2候補、実LINE未実行。本番生成器は厳格置換点を適応し本番V10契約維持。専用固定親 `5b27dc73`・件名 `approved-attendance-menu-image-20261204: #898 V12 validation menu only`・初回main push/UTC 12/04限定、通常無料枠/排他/最新main・他flag拒否・既存全Worker witness後に実inventory・6画像実描画・24定義/画像ハッシュ/24alias検証、通常個別同期。旧20261130 marker/未知結果再送/一括リンク/default/削除/本番/業務データ禁止。候補CIと独立保全・最新main/実枠を確認するまで統合・配備禁止。期限切れ/親変更は新許可候補を別判定。#894ユーザー実機確認済み。

- **#899 GEN7（新規一回限り90%超過・通常コード更新承認）** — ユーザー「では今回もリセットを待たずに実行してください」。#903 GEN6 CI2/2・独立保存済を再利用。基準main `fb52c361`、候補 `d4d9ce75` を更新。旧#902 read-only特例は消費済、再送禁止。今回固定親/固定件名/初回main push/UTC12/03限定/通常コードのみ、fresh quota/NO_DATA/共有排他、20万読取予算・30k終盤余裕・490万上限/70k writes、D1 SELECT/metricsのみ、既存全witness保持。既存PDF asset準備とWorker PUTを一回のみ、最新main照合/特別flag拒否/ACKと全検査分離。新CI・独立実差分・最新main/排他確認後に統合、実行時fresh gate不通過なら停止。追加特例なし、本番/業務データ不変、ユーザー実機は全成功と対象版一致後のみ。09:10予約pausedで重複防止。

- **#899 GEN6（復旧版証明失敗・特例消費済）** — [Issue #899](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/899)、main `fb52c361`。GEN5 run47168265273/job144475383455 02:59:44 JST `POST_UPLOAD_VERSION_NOT_PROVEN`、fresh read4,629,809/write3,238、D1追加233 reads/0 writes、PUT/PDF upload未到達。config()がGITHUB_SHAとnew Date().toISOString()をbundleへ埋込むため再ビルドの完全一致は原理的に不適切（実際のAPI個別失敗条件は旧ログで未分類）。旧90%特例消費済・再送/再発行禁止。候補は固定失敗分類と原本upload bytes SHA256 request/ACKを保存、架空回帰。通常90%・既存全witness・公式上限・実データ保護は維持。次は日次枠リセット後のfresh gateで候補を通常配備する方針、同一旧runの再送ではない。候補CI/独立保全/最新main・排他・対象版確認後のみ統合。実機は全配備成功後に既定4項目。原本digestによる将来の再配備不要復旧は別途未実証。

- **#899 GEN5（今回限り90%超過承認）** — #902基準`fc3f83d0`、main `91100d2a`、#745実測run47166877642/job144469286267 2026/12/04 02:50 JST read4,629,809/write3,238、pending0。旧実配備追加130,701 reads。UTC12/03限定、#901基準親・固定squash題・初回main push・通常範囲・fresh Analytics・共有排他、200k読取予備枠・4.9M安全上限・70k書込基準維持、D1 SELECTのみ/metadata欠測停止。Cloudflare versions?include=modulesの100% active版・旧run作成時刻・単一module完全バイト一致、前後active版固定、既存全witnessを使用。PDF upload session/Worker PUTは禁止、結果不明・不一致・期限切れ時は停止。候補CI・独立保全・実版照合別判定。再送・本番・業務データ・通常90%/他特例変更なし。完了条件は全witness成功・対象版一致、実機4項目は別。旧09:10予約は並行禁止。

- **MANAGEMENT-HEADER-ROSTER-20261204 GEN4（承認済・配備後検査復旧）** — [Issue #899](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/899)、基準 `91100d2a`、専用 `fix/stage-post-upload-witness-899`。#901 Worker47162621048/job144454964226 は upload後の通知確認まで成功し未分類例外で停止。Pages成功、旧整合性エラー解消。固定段階・安全な例外種別・upload ACK/全witness完了分離と固定公開静的GETの通信例外限定1回再試行候補（POST/書込/HTTP不一致再送禁止）。実行前4,483,682 reads、追加読み取りで90%超過懸念。現在枠/実配信版未確認、旧run再実行禁止。#877は更新前停止用で流用不可。次は候補CI・独立差分保全、既存更新済みWorkerの読取専用照合設計と実行時fresh quota/排他。全witness成功/対象版一致後のみ実機。実データ/本番不変。

- **MANAGEMENT-HEADER-ROSTER-20261204 GEN1（承認済）** — [Issue #899](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/899)、基準 `7533e2d5`、専用 `fix/management-header-roster-899`。運用管理配下タイトル同行・出欠右端、既存寸法/業務維持、実Chromium回帰、独立保存・通常安全ゲート・検証配備・実機は別判定。承認と次の一手はIssue最新証跡。

- **MENU-PROXY-ATTENDANCE-20261204 GEN1（承認済）** — [Issue #896](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/896)、基準 `5d9f1da9`、専用 `feat/menu-proxy-attendance-896`。メニュー導線統一・開発者限定未回答代理登録・参加連絡名称・管理参加者一覧の共通化。候補バックエンド/画面/回帰/独立保全/安全ゲート/検証配備は別判定。旧原本・実データ・本番不変。承認と次の一手はIssue最新コメント。

- **MATCH-TITLE-20261204 GEN1（承認済・実機不要）** — [Issue #894](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/894)、基準 `a865a052`、専用 `fix/match-title-894-20261204`。対戦表閲覧/操作/QR閲覧「全スマ対戦表」、同行操作群の実ブラウザ検証、通常検証配備成功後クローズ。#892実機5/5受入済み、旧原本/業務/本番不変。

- **FINAL-UI-WIDTH-20261203 GEN1（承認済）** — [Issue #892](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/892)、基準 `65bf2199`、専用 `fix/final-ui-width-892-20261203`。残余幅/月ナビ/回答見出し追加。#886実機5/5維持、承認・CI・独立差分保全・配備・実機はIssue最新証跡、次は候補回帰と通常安全ゲート。旧原本/業務/本番不変。

- **FINAL-UI-20261203 GEN1（承認済）** — [Issue #886](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/886)、基準 `cf9b067b`、専用 `fix/final-ui-886-20261203`。共通通知領域・Sky画面ID対応・利用申請/検証権限画面の更新/閉じる配置の候補。#890進捗・既存安全条件を保持。静的確認/候補CI/ブラウザ/独立評価/保全/実配備・実機を別判定。次は候補回帰、全画面残差の確認・修正。実データ/本番不変。

作業再開時は最新 main、担当する Issue/PR、同じ版のCI・検証配備、独立チェックポイントを照合する。このファイルは並行タスクの索引。詳細は各リンク先に保存し、過去の未確認状態を現状と取り違えない。

## 作業再開

- **RECEIPT-PROGRESS-20261203 GEN1（承認済）** — [Issue #889](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/889)、基準 `7ffb0472`、専用 `feat/receipt-progress-20261203`。#887実機所感を受け、既存処理中dialogの準備/保存/検証済ticket後添付/応答後画面反映を可視化。新規popup/通信/DB/GAS/会計変更なし。UI表示例外は業務に影響させず、失敗/不明時にバー消去→既存警告、操作排他・reduced motion保持。3導線と実ブラウザ回帰追加。#886共通UI担当と競合連絡済。CI/独立保全/最新main/共有枠・排他/統合/配備・実機は別判定。次は候補CIと指摘修正、最終UIとの合流確認。#887 GAS高速化は7ffb0472実配備成功・体感差小、実秒未計測。

- **RECEIPT-PERF-20261203 GEN2（承認済・移行前最終確認と分離）** — [Issue #887](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/887)、[Draft PR #888](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/888)、基準 `d4cd497f`（#885統合）、専用 `perf/receipt-upload-20261203`。GEN1 `570509a9` GAS/業務CI成功、継続CIは索引追記漏れで失敗。GEN2で索引修正・同一読戻しの重複SHA省略（3→2）・同サイズ破損拒否/非再送回帰。Drive読戻し12リクエスト維持・5→4波、任意添付全体は34回維持・14→12波（単ページ・コード算出）。#886 UI最終点検と本番担当に競合注意を伝達、共通UI/会計/DB/権限/本番生成物変更なし。候補CI・実時間効果・独立評価・最新main照合・配備排他は別判定。最終確認の対象版を無断変更せず、Draftのままオフライン検証。次はCI結果と独立保全・最終点検との合流確認、安全条件のもと検証GAS反映。実機は成功後。

- **RECEIPT-REGISTRATION-RECOVERY-20261203 GEN3** — Issue #838、承認済。基準 `ddd37d10be0032708f66b6df6c7b8087da59b1a9`、作業 `fix/receipt-registration-recovery-20261203`。任意添付の通信期限不整合修正候補（stage 50秒 / attach 30秒、60秒証跡期限不変）、失敗理由の許可リスト伝達、共通警告→通知、収支ダイアログ内通知。未検証・未配備、実障害原因の確証なし。CI・独立評価・実環境ログ照合・安全条件確認後にのみ統合。#882有効化再実行禁止。GEN1 CI 4系統成功、GEN2追加回帰：共通実警告UI・通信期限・原因伝達・outer Worker正経路。GEN2正経路成功・テスト分離/元スタイルの期待値不備でCI失敗、GEN3修正済・CI未確認。

- **RECEIPT-OPTIONAL GEN20**：#872/#874実配備成功、#882 CI2/2、main `ebe851d8` 初回有効化起動済（結果別判定）。[固定履歴](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/ebe851d8c5dd61b619f3812d50ad003137fb6bf4/docs/ACTIVE_TASK.md)、Issue #838、独立Drive 1VZRL5s5bTy2dkSbzN8F4jFfhN4vo8fy6GVLNM_0moR0。実機は有効化成功後。
- **QUOTA-OBSERVATION-ON-DEMAND**：#745 最新承認7375198736、独立観測30分/15分制限廃止、5分は参考、要求ID単回・排他・配備内実測ゲート維持。CI/統合は別判定。

- **FINANCE-RECOVERY-20261203 GEN31 (#872)**: GEN30 CI2/2成功。実有効化前レビューでcash_auditsを末尾に追加していたためstrict snapshot順序エラーが必ず発生する不具合を発見。共通inventory helperで正順・既存8表保持、9表finance digest/cash変更のSQLite回帰追加。#874 GEN12 CI4/4、共通script統合時に本修正を維持。実配備なし。最新CI別確認。

- **FINANCE-RECOVERY-20261203 GEN30 (#872)**: source proof update to successful actual flag-off Worker 47057218094/job144084100845 (#873, SHA57105a6f), current main 39422c386, old 47055372957 no longer eligible. Exact fixed proof module local Node mocked 12/12; candidate CI and latest main/strict quota/forecast/exclusion pending. Keep #874 separate; no remote execution or real closure. See FINANCE_UNKNOWN_RECOVERY_20261203.md and Issue #838.

- **TITLE-UNIFY-20261203 DONE（検証）**：[#833 実機7/7](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/833#issuecomment-7363623167)、CI4/4、#839 Worker/Pages配備成功、2026/12/03 09:48受入。20px/26px・ガチャ/確認popup除外。本番別承認。
- **ORDINARY-RECOVERY-20261203 GEN9（承認済）**：基準 `51107b52`、[#840](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/840)。祖先版・限定差分・全先行未変異証明。通常90%/NO_DATA/排他/特例保護維持。GEN8 CI3/3、最新版CI・実復旧別判定。#833は受入済み。

| タスク | 最新の引継ぎ・次の作業 |
| --- | --- |
| 操作履歴統合 [#834](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/834) | AUDIT-UNIFIED-20261203 GEN6 基準 a339220c。#852 7a161bbd Worker/Pages・実D1 16 source witness成功、ユーザー実機受入。追加2点承認済：全本人操作sourceの最終操作日時、直近1/7日間追加（初期30日・全期間維持）。既存分割SQL/権限/receipt.close保護・DB/本番不変。架空SQLite/Chromium、実D1 source別MAX witness、通常quota/排他/配備・実機は別判定。[詳細](UNIFIED_AUDIT_HISTORY_20261203.md)。 |
| 大会エントリー [#731](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731) | #787 STEP4実機4/4、#790 `a3e71b8` 公開停止配備成功、#791 `128bc8c` 名称維持Pages成功・Worker後続確認。12/1指示で休止、本番移行後再開。CP91・[確定仕様](TOURNAMENT_ENTRY_SPEC.md)。 |
| D1無料枠 [#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) | CP82/#783、#792統合、#753旧Draft自動統合禁止。[詳細・未完候補](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/68c989020866865ee26051406f5a242343aa4366/docs/ACTIVE_TASK.md)。 |
| 開発無料枠ルール | [最新承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-7374182090)：実測中心、完全予測UNKNOWN単独停止廃止、残10%以下は実行/延期報告・追加確認不要。既存70/90・固定reserve・NO_DATA/排他維持。 |
| 共有無料枠・自律確認 | QUOTA-CONTINUITY-FOLLOWUP-20261203 GEN12、#865/#870実観測、#873実配備-7.24%、#875証跡統合。実測増分/履歴/欠測の統合判定候補。完全予測・実自動復旧は別判定、70/90/NO_DATA/排他維持。 |
| 日程・個別フォロー [#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517) | #782 の個別フォロー履歴集約を維持。12/1の対象2名のAPI受付と本人受信を確認済み。他1名の到達、グループ、月次は未確認。日程25日自動確定・各未確認実機項目はIssueと前版履歴を参照。 |
| マイ☆スマッシュ [#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663) | A案採用。N/R素材は別作業 Draft #685 で継続。#700 は差分検証専用。既存カードID・所持/履歴・確率を維持し、本人による初回80種更新の実施状況を確認してから結合。 [確定仕様](MY_SMASH_SPEC.md) |
| 集金管理の障害分離 [#857](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/857) | RECEIPT-FAULT-ISOLATION-20261203 GEN2、基準 833c35ad（#856並行本番候補保持）、PR [#858](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/858)。GEN1 b6c7fcf V8限定16/16、継続CI成功・業務CI reverse edit未登録NG。GEN2追加変換を厳密逆変換に登録、旧版一致保護維持、失敗時の古い金額を非表示。実ログ起点未特定。実データ・本番・会計/認証/journal保護不変。GEN1独立実差分読戻し済。GEN2 CI、横断点検・独立評価、共有無料枠/排他/配備・実機は別判定。 |
| 領収書管理 | #741/#742 検証有効化、画面確認済み。実ファイル整理は個別承認。自律開発の初回試行で、権限失効通知時に領収書管理を閉じ、一括整理の後続送信を止め、ページ追加・一括整理・照合後のキーボードフォーカスを改善。評価・検証証跡は[試行PR #788](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/788)を参照。分類・結果不明時の照合・一括停止を保持。[確定仕様](RECEIPT_MANAGEMENT_SPEC.md) |
| 領収書保存失敗復旧 [#838](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/838) | GEN29 会計復旧候補 #862検証13→16・flag/snapshot/custody確認後public witness失敗。#868外側導線修正統合、Worker 47047856082成功。実機終了後review空・home unknown、ユーザー2回upload報告。GEN24本人端末記録最大5件のread-only個別照合、exact terminalのみ解除、開始記録不一致は保護、会計journal識別。GEN24 #869配備成功、実機会計journal残存確定。ユーザー後続承認。GEN26 同一operation_idのimmutable終了証跡、admin・5分署名照合・原子的競合・元操作者不明維持、架空ledger再送/先行commit検証候補。未接続/実DDLなし。GEN26 CI3/4、架空other行ID誤りを修正。GEN27 全6writer再送拒否・OR REPLACE保護、stage-only外側/BFF/端末照合/確認UI/監査候補、flag off。GEN27 CI3/4、監査route順序誤り修正。GEN28 exact overlay/業務witness/HMAC/匿名gate/端末fresh snapshot・実browser取消追加。GEN28 CI4/4、#871 main68c98902・通常Worker 47055372957/Pages47055371087開始、flag off。GEN29先行run成功固定・一回限りmerge/run、厳格無料枠+500000/1000、Time Travel、cash含む業務snapshot、16保持＋3追加・公開拒否の専用有効化候補。CI/先行配備成功まで統合禁止。実機は別。DDL再実行禁止、実終了/本番別承認。 [固定版詳細](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/ff04906bbf40d55c336bfa975ce3251961d3424c/docs/ACTIVE_TASK.md)。 |
| 検証領収書ACL恒久対策 [#829](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/829) | STAGE-RECEIPT-ACL-FIX-20261203、GEN3、基準 `15759e5`（#828統合追従）、専用 `fix/stage-receipt-acl-20261203`。ユーザー2026/12/03承認。既存ACL digestから保管所有者のみ移行、現ACLの安全条件と実効権限、ファイル共有の逸脱拒否、署名済み限定理由。既存本番生成物の完全一致を維持。本番/実データ/共有操作禁止。候補CI・無料枠・排他・配備は別判定。詳細Issue #829。 |
| Actions自動起動 / 本番事前確認 [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789) | PROD-RESUME-20261202 GEN18。GEN14実metadata成功、GEN15/16閉鎖候補、GEN17 5工程Workflow候補 #867、結線CI2/2、最終版独立17ファイル読戻し。GEN18 [初期化限定配備・公開・閉鎖承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7370062891)。最新main fbadc8daへ非競合差分追従。旧70%/NO_DATA、CP111再適用禁止、旧特例消費済・異常追跡保留、個別実行permit・閉鎖準備・実枠・CI必須。一般公開/旧LINE切替/未承認実データ対象外。実操作なし。 [GEN17記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7369871244)。 |
| AI自律開発 [#785](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/785) | 開発と独立評価、担当交代、並行作業の方針と実績はPRと[継続ポリシー](DEVELOPMENT_CONTINUITY_POLICY.md)を参照。手動指示/自動再開予約の[競合防止承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789#issuecomment-7375576104)。 |
| 参加連絡・日程確認 | #807 `a53c7f8` CI4/4・Worker/Pages成功・実機8/8、#809 `bbaac27f` CI4/4・配備成功・実機4/4。DONE（検証）。[確認・完了記録](ATTENDANCE_CALENDAR_20261202.md)。本番別承認。 |

| 多人数対応・横断UI改善 | #815 `f932fd22` CI4/4、独立保全済。[詳細・配備記録](MULTIUSER_UI_20261202.md)。 |
| 多人数対応 第3段階 | #816 / `0d057afe` main統合、候補CI4/4、Worker 46812678075・Pages 46812675861成功。独立保全10/10。実機FBに基づく後続改修は次行。 |

| 多人数対応 第4段階・実機FB | #817/#818 `416b3718` CI・Worker/Pages成功、ユーザー実機OK。集金フッター14px・当日補正10.5px維持、後続配備別判定。[記録](MULTIUSER_UI_20261202.md)。 |

## 完了済み（実機済みは再試験不要）

- **利用者情報一覧 DONE（検証）**：#812 `db281d11` CI4/4・配備・実機7/7済。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/812#issuecomment-7334350554)。

- **参加者一覧統一 DONE（検証）**：#811 `9ac10a72` CI4/4・配備・実機6/6済。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/811#issuecomment-7334309360)。

- 初期管理者、日程、本人出欠、参加者、対戦表、会計、領収書PNG/PDF、権限通知、LINEリッチメニュー等の個別実機は業務Issue #517 の済証跡を参照。画面確認、書込、定時処理、本番の完成判定は別。
- 完了済みの基盤・既存ブラウザ回帰・復旧ゲートを再利用し、現行業務の具体的な未確認点を優先する。[機能完成計画](FEATURE_DELIVERY_PLAN.md)

## 本番構築準備（2026-12-01 承認）

- 本番GEN2〜10の確定判断・実差分・証跡は[短縮前の固定版](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/47e6b3d5937e69e9fc4a88c43f33552bbbd0c833/docs/ACTIVE_TASK.md)に保全。最新GEN18の条件を優先し、団体GAS署名接続済・CP111再適用禁止・Full1/Accessなし・旧47 GAS_ONLY・本番個別承認を維持。

- 本番CP96〜115全履歴は固定版索引・[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)・[本番専用構成](APP_NATIVE_PRODUCTION_PREPARATION.md)参照。CP111 run46703211178：59表/162構造/31非個人seed/業務行0、再適用/再試験/再作成禁止。旧公式アカウント流用・指定初期開発者1件登録承認済、旧47 GAS_ONLY・旧運用保護。Accessなし・Full1、実登録/公開/切替/告知別承認。

## 未完了・次の作業

- 大会エントリーの公開停止を優先。次に #745 の未統合成果との照合・性能改善、全体最適化、通常業務の総合受入、本番環境構築・本番移行準備。大会の正式保存/募集/申請/通知/報酬/印刷は再開まで保留。実本番・実データ・LINE設定/切替は個別承認。配備待ち時は[操作案内](DEPLOYMENT_AND_USER_ACTIONS.md)に従う。
- Draft #753/#685/#700/#662/#624/#42/#96/#100/#102 は関連差分を照合し、所有者の並行成果を保護する。

## 懸念（No-Go）・履歴・仕様

- [2026-12-03 #851統合時の索引全文（固定版）](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/51107b5298b6b860d32c60507208ccaddcb11ac5/docs/ACTIVE_TASK.md)：短縮した旧詳細・CP96〜115・受入証跡を保全。

- [仕様優先順位](SPEC_PRIORITY_POLICY.md)・[承認境界](DEVELOPMENT_CONTINUITY_POLICY.md)・[配備とユーザー作業](DEPLOYMENT_AND_USER_ACTIONS.md)が優先。GitHubを正本とし、独立保全、旧47 API GAS_ONLY、旧Sheets/Form非移行、認証/権限/監査、結果不明時の非再送、無料枠・排他・最新main照合を維持。実データ・本番・旧環境・切替の個別承認を維持。
- [2026-12-01 CP88までの索引と履歴の全文](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/61b741cda25fce2957e991190723054cb14e261a/docs/ACTIVE_TASK.md)にはCP参照、配備結果、未確認点をそのまま保存。ローカルでは `git show 61b741c:docs/ACTIVE_TASK.md` で参照。[SESSION_HANDOFF.md](SESSION_HANDOFF.md)の該当節、[第1〜124工程の保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)も利用できる。

- **リリース前品質改善 RELEASE-QA-20261202**：最小400dp必須・ユーザー承認済み。第1候補/残作業は [点検記録](RELEASE_QA_20261202.md)。統合/CI/検証配備は別確認。画像完成済み・大会休止・本番個別承認維持。

- **QUOTA-GITHUB-READ-DIAGNOSTIC-20261203 GEN3 DONE**：#878〜880、main `47e6b3d5`、18:13 JST実測成功 run47073805687/job144139685095。旧slot例外終了、再送禁止。[実証記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-7373379154)、[GEN1〜3固定履歴](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/47e6b3d5937e69e9fc4a88c43f33552bbbd0c833/docs/ACTIVE_TASK.md)、独立Drive `1jm2dGeE4qzKd04Bm8TgumyywhJZn22q6Ndeo1ka6KRI`。後続#872/#874配備優先。

- **MANAGEMENT-HEADER-ROSTER-20261204 GEN3（承認済・配備復旧）** — [#899](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/899) #900 main `f710a941`、Worker47159151290 前置MEMBER_STATE_INCONSISTENT（4集計違反）、Pages成功。代理登録の正当な起源・監査種別・自動欠席整合性検査修正、架空実API/SQLite回帰、独立保全後に通常配備。専用 `fix/proxy-attendance-witness-899`、本番・実データ・権限・安全ゲート不変。最新証跡はIssue参照。
