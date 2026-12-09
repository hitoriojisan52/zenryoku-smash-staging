# 現在の開発作業（既存標準アプリのD1移行）

- **#517/#789 初回公開のAI設定経路**：本人承認7548754815・7549125639、共通方針7548969323。V9/APAC/32名/#42を再利用、旧#43 permit不使用。固定Cron2本・ProductionのみONの前後V9/DB/bindings/route照合・単回/非再送をオフライン候補化。既存API/認可/rate/Environment/排他と実行経路への結合、今回限定欠測条件のAPI経路適用、LINE Webhook/default切替・復旧、独立評価/実環境確認は未完。実設定変更なし。利用量取得改善・再配備・汎用管理機構なし。

- **#517 正式公開前LINE切替・復旧**：初期32名受入7543719609、旧設定7544076905・旧GAS停止7544336550、方針7544385432・承認7544452085。既存LINE jobのみ、固定V9/既存25catalog/alias/7画像・旧Manager保全、read-only inspect、registration default 1回、復旧は旧Webhook・閉鎖/Cron停止を別個承認・確認後に新default解除と25件限定batch unlink、進捗照会、結果不明非再送。旧URLはhashのみ。実LINE/公開/CF/D1/通知/再配備なし。CI・独立評価・独立保全後に統合、実行は別承認。P2 4853459206：LINE公式仕様上、タブ切替によりbatch succeededでも個別リンク残存可。batch_completed/batch_pending/batch_statusとcandidateLinksVerified:false/reconciliationRequired:trueを分離し、個別リンク解除完了を宣言しない。対象25件のリンク残存は別承認の対象限定照合・復旧、エイリアス削除・無差別解除・自動再送なし。架空タブ競合・全status回帰を追加。未実証：実API、個別リンク全件観測、公開時無料枠/運用開始設定/正式版記録。
- **#517 本番V9初期開発者登録予約**：V9閉鎖配備成功7540213328・実機6/6受入7540328203、正式公開前の手動登録方針7540664575、予約限定メンテナンス承認7540863260、APAC app_developer_accounts 0件本人報告7540967009。PR #1061、基準6825f740、旧head912a79dのCI初回は索引未更新と既存テストの旧APAC job終端固定による誤検査、実DB未更新。既存initialDeveloperPlan/暗号化済みfresh LIFF subject/本人300秒/単一初期管理者・監査HMAC・原子batch/全61表前後差分、既存Workflow別mode・owner/固定permit・共有排他/環境承認・固定V9/APAC/閉鎖・D1実測/reserve・REST bracket・結果不明非再送。旧mode検査を弱めずjob境界を分離、予約jobも独立検査。V9再配備・旧DB・既存会員/業務・LINE全体切替・正式公開・新Workflow/secretなし。候補CI・独立評価・独立保全後統合。本人fresh LIFF操作と閉鎖後実行時の期限条件・一時開放承認、単回permit・本人作業可否を確定するまで本番更新不可。31名は既存アプリ手動登録。

- **#517 #38 設定照合停止対策**：#38 run48224043223、head040bd5ae0ff612e5926928c40bbc89f7f8e491a9、BOOKMARKS/PRIOR通過、CANDIDATE_CREATED_BINDINGS停止、DEPLOYMENT_INTENT/POSTなし、旧permit7539684642消費済。個別V8/V9・コード/タグ・bindings/secret名・履歴合格、共通settingsが旧版一致せず。V9一致か第三状態か未確定。具体案7539831967・承認7539961886。#39固定deploy v4のみ、#37/#38変異前停止証拠と両承認・#36作成済V9の固定証拠を照合。GEN60同様、配備前settings=検証済V8またはV9全一致、配備後V9のみ、混在/第三値/欠落/追加/不正型拒否。分類のみ出力。#38の全件照合未到達、両DB前後全件/同一run bookmark/4096 read・0write/前半2048/既存API・無料枠・認可・排他・非再送・閉鎖維持。残工程横断点検：旧版履歴/個別version/secret名/設定の厳密照合、配備後ACK/hash/100%稼働履歴/前後DB照合、既存120 API/metadata60・変異後32 reserve、既存rate/認可期限。未知結果の旧reconcileは#39新baselineとrun番号に非対応、非再送維持、必要時別途承認済範囲確認の上読取専用照合を設計。実環境未検証。公開/LINE/旧DB削除/費用/予約なし。

- **#517 #37 閉鎖配備前停止・DB保全確認**：#36実V9作成成功7539297551/固定証拠7539277359、#37 run48221593355はpackage/asset/QUOTA合格後BOOKMARKS DB_CHANGED、DEPLOYMENT_INTENTなし。旧permit7539339078消費済。Cloudflare公式Time Travel仕様では内部checkpoint等で書込なしにbookmark進行可。実原因未確定。具体案7539457731・承認7539476394。#38固定deploy v3許可のみ、#37変異前停止のowner記録とrun、#36 V9証拠・hash、既存認可/排他を照合。別run bookmark一致のみを現時点両DB全61表166objects/60行型順序/FK/登録アンカー・配備前後全行一致に置換、同一run内両bookmark固定維持。固定66 SELECT各DB前後1、4096 read/0write維持、前半2048以内で後半分確保、既存120/60 API・無料枠/変異直前rate/非再送/閉鎖・旧版保持。旧モード・reconcile不変。#36全行hashなし、両DB同一変化の過去否定不可、新基準承認済。実環境未検証、CI/独立評価・保全後統合、本人可否確認後新permit。公開/LINE/旧DB削除/費用/予約なし。

- **#517 #35 登録済みデータ確認**：7537167981実証、D1/Worker NO_DATA・REST欠測継続成功、旧61表60行/FK/670read/0write合格後REGISTRATION停止。原因候補は初期登録直後1/1/1/2/友だち空の固定条件、GEN66実機7516219564/7516383674後に不適合。具体条件7537191205・承認7537347152。V9作成・閉鎖配備共通の固定3 SELECTでsetup/本人有効管理者/初期残高/対象登録監査各1/友だち参照整合性を確認、全60行一致・bookmark・既存read/write予算・認可/非再送維持。初回専用処理は不変。失敗時固定booleanのみ、実データ非出力。旧permit7536982966消費済、新permit registrationPolicyRecord7537347152、run>35。実不一致列・#32同原因未確定、実環境未検証。公開・LINE・旧DB削除・費用・予約なし。

- **#517 残工程一括再発防止**：#34 REST欠測継続実証、D1 NO_DATA停止7536208053、旧permit7535882089消費済。照合7536368614・一括承認7536391441。Version9作成/閉鎖配備/結果不明read-only照合を同一既存Workflowの別kind固定permitに限定。真正D1/Worker NO_DATAのみ許容・既知実測70/90・reserve維持、作成固定66文2DB/報告50000read/0write、配備APAC登録前後3文各1/報告4096read/0write、照合GETのみ。PR1056共通rate/変異直前70/500ms・単回/非再送、旧V8保持、作成成功run/owner証拠/実V9 digest/hash/builtAt/両bookmark hash/閉鎖を照合。実環境未検証、#32原因未確定。旧permit/旧経路無条件流用なし。公開・LINE・費用・予約なし。

- **#517 APAC接続・名称一括反映**：#29実移行成功7533155922、設計7533226105、個別承認7533247001。旧V8/ENAM保持、候補source fdded946固定、APAC binding/revision以外の設定差分禁止、既存version upload/readback/deployment経路再利用。オフライン候補生成・実構成差分照合契約と異常系、固定source checkout/tree・既存型付き両DB照合/両bookmark・登録・閉鎖・無料枠・新単回許可・新Version uploadのみを既存migrate_apac routeに接続。PR1052 CI/独立評価合格・main44ba2296、#30実package生成/asset digest一致→作成前停止7533871602（UPLOAD_INTENTなし）。停止原因未確定。追加通信なしの固定段階/理由記録、既存REST安全記録再利用、版履歴は既存検証契約に合わせresult比較、旧run/permit再使用不可。新run前にCI/独立評価・保全・main統合・本人可否確認。 #31 TARGET_ROWS REST_LIMIT_UNKNOWNで作成前停止7534471549、改善案7534494495・承認7534514351。固定66文/DBの読取り一括化（30→6呼出見込）、既存schema/型付き全件/FK/登録/残量70・鮮度500ms維持、正常対象の欠落headerのみ全run1 GET再取得・完全新sample必須・旧sample流用/SQL/POST再送なし。CI/独立評価・保全後統合。PR1054 main e8a48b45、#32 SOURCE_ROWS UNKNOWNで作成前停止7534823270（quota/prior/bookmarks合格、UPLOAD_INTENTなし）。一括化で加わった既存登録/構造検証固定エラーが診断allowlistから漏れているため追加、メトリクス/全行・FK/登録成功の境界を固定項目で記録。照合・閾値変更なし。PR1055 main7b06983b、#33初回Worker一覧GET HTTP200/利用制限header欠落で作成前停止7535086634。同一固定GETへの既承認の再取得適用漏れを是正しmetadata/fresh全run共通1回、実60 metadata/120 total上限、完全新sample・現行閾値維持。#32原因そのもの未確定、実Version未作成、配備段階は作成hash確定後、production不変。旧DB削除・正式公開・LINE切替・費用・予約なし。 REST欠測抜本見直し承認7535234424・具体条件7535277655。固定読取の正常HTTP200欠落のみ120総/60metadata予算内継続、既知残量保守控除、D1前後の追加Worker-list GET省略、実変異直前の完全新sample/70/500ms・無料枠・認可/非再送維持、直後真正欠測は読戻しのみ継続し明示。PR1056を再利用、旧head評価は流用しない。

- **GEN70 #517 #27空確認後REST一括移行**：#27 run48105895126 empty/旧60行/閉鎖・版・両bookmark安定、7524507992。新方式承認7532365522。既存schema localBatch/guard・最終61表166objects・型付き読取を再利用、rowid保持、厳格型変換、FK有効+defer、unique先行/trigger後作成、空guard・全構造/全行guard・local再現・rollback/再送拒否試験、600文/500KB/100KB/100params、固定新permit・#27証跡、対象新DBのみ1POST、旧DB読取、現行無料枠/排他/閉鎖、結果不明再送禁止。Wrangler廃止。実移行未実施、旧DB削除・接続/名称変更・LINE・公開・費用・予約なし。

- **GEN70 #517 #26 SQLエラー後の現況照合**：run48102911578/job147608055472、227文・外側制御文0・局所全照合成功・全事前ゲート通過→IMPORT_INTENT→SQL分類→結果不明、7523143427。#25成功済みの読取専用実装を再利用、#26失敗run/承認7522309905/新permit v2固定。再送禁止・実DB照合未実施。次の移行方式は既存実証済みの固定DDL/REST batchを候補に、型・順序・trigger副作用・FK・原子性・消費見込みを精査、具体案承認後のみ。既存無料枠/本人承認/排他/閉鎖維持。本番接続/名称変更・削除・公開・費用・予約なし。

- **GEN70 #517 #25空確認後の再移行**：#25 run48095658353 実照合empty、旧60行/閉鎖/版/両bookmark安定、記録7522246144。再移行個別承認7522309905、改善案7522279941。#24結果不明の再送ではなく新固定permit/reconcileRun&record/実空再確認。標準Wrangler固定版を再利用、外側BEGIN/COMMITのみ安全除去、trigger/文字列維持、100KB文制限・補正後再復元完全照合、固定CLI失敗分類、既存無料枠/排他/本人承認維持。実移行未実施、旧DB削除・接続/名称変更・LINE・公開・費用・予約なし。

- **GEN70 #517 #24結果不明・読取専用照合**：run48091835340/job147569177681、EXPORT_COMPLETE/DUMP_LOCAL_VERIFIED/IMPORT_INTENT→IMPORT_RESULT_UNKNOWN_NO_RETRY、証跡7521782274。copy再送・旧permit・初期化禁止。既存migrate_apacを固定2DBの読取専用照合に限定、Wrangler実行経路除去、別kind/失敗run固定/新permit・既存本人承認/排他、実行時の全行型順序/構造/FK/両bookmark/閉鎖/Version8/D1枠確認。結果が完全一致以外なら接続不可、結果不明は停止。CI/独立評価/保全後に統合。実照合未実施、旧DB削除・接続/名称変更・LINE・公開・費用・予約なし。

- **GEN70 #517 APAC実export成功・pre-import復旧**：#23 run48088212294/job147556454900、EXPORT_COMPLETE/DUMP_LOCAL_VERIFIED成功、IMPORT_INTENTなし、停止記録7521229953。実61表166objects・全行型/順序・FK/integrityのローカル照合成功。pre-import既存ヘルパの固定エラーが汎用化され原因未確定。既存8工程の固定診断・異常系回帰のみ、追加通信/安全緩和/実データ出力なし。新候補CI/独立評価/独立保全後に統合、本人可否確認後のみ新permit。#23再実行・旧permit再利用禁止。実移行・接続先変更・本番名称反映・LINE・公開未完、旧DB削除/費用/予約なし。

- **GEN70 #517 APAC実移行停止・復旧**：#21 run48078601093/job147521937759、EXPORT_INTENT後 STOP_NO_RETRY、IMPORT_INTENTなし、結果7519818220。実データ移行未完、旧permit再利用禁止。#1046で秘匿固定診断と異常系テストのみ追加、既存の完全比較・owner認可・排他・無料枠・非再送を保持。CI/独立評価/独立保全後に統合、実行前に新単回許可と本人作業可否確認。接続先変更・本番名称反映・旧DB削除・LINE・正式公開・費用・予約なし。

- **GEN69 #517 本番D1実データ移行**：APAC実配置7518424745、実施条件7518528800、移行承認7518565699。既存production V8/旧D1を維持、既存normal-closed Workflowの固定モードに限定。標準Wranglerによる元DB export→ローカル型/順序/全行・catalog照合→空APACのみimport→全行/構造・FK/旧版/閉鎖照合。既存Environment/排他/owner単回permit、D1正常実測、秘密非出力。候補のCI/独立評価/保全前は実行不可。実データ移行後も接続先変更は別承認。追加費用/旧DB削除/LINE全体切替/正式公開/予約なし。

- **GEN68 #517 APAC本番D1移行準備**：承認7517575528、地域実測7517544540（検証APAC/本番ENAM、Worker P50 130/821ms）。[実施条件](APP_NATIVE_PRODUCTION_D1_APAC_MIGRATION.md)。既存標準export/import優先、実DB/実データ/接続変更は個別承認。架空61表/166objects論理復元・binding差分を既存CIで検証、実移行は未実証。#1043名称main fdded946統合済、本番Version8/旧DB保持。次はCI/独立評価→新DB作成条件の承認→実配置→実移行承認→接続変更別承認。正式公開/費用/旧DB削除/予約なし。

- **GEN67 #517 本番名称・性能改善**：承認7516461423、GEN66本番health成功7516008266・14/15受入/残高復元/再閉鎖7516219564、現金確認は日程登録で活性化7516383674（画面読込/金種保存は未確認）。名称はnative共通生成のLIFF通常10画面/認証入口のHTML titleのみ統一、旧GAS/Pages・対戦表3導線の確定短縮名称「全スマ対戦表」・休止/エラー表示維持。初回CIの既存対戦表タイトル契約違反を修正。性能は検証の既知成功run47773865975 ce98a051と本番bedbc67 V8を比較。共通セッション/DB往復、配置/通信時間は実測待ち、既存通信時間の計測UI・Cloudflare Metrics優先。追加計測基盤/DB再構築なし。名称候補CI/品質評価/検証配備後に本番別承認。正式公開/LINE切替/費用/予約なし。

- **GEN65 #517/#981 無料枠・本番受入の必要十分化（承認7515230481）**：GEN63 #20 run48036179897成功7513618979、Version8 active、GEN64 #7 run48041659708成功7514413956 D1 3378/5・Worker NO_DATA、閉鎖維持。本人画面7514823605で本番/preview OFF・追加routeなし・Zero Trust不使用。登録済利用者アクセス7515024905、本番受入テストデータ許容7515230481。欠測復旧調査・独自予測追加開発終了、既存型判定/実測/既知超過/拒否・異常/排他/非再送維持。助言コードのNO_DATA後続を既存承認済み操作方針へ変更（remoteAuthorized=false維持）。既存実行器・業務コード・実環境は不変。Version8はメニュー同期/操作起因通知フラグ有効、Webhook/Cron未接続だけではLINE変更なしと断定不可。既存コード・版・環境を再利用し、直接標準UI/既存実行経路の適否、誤通知/個人リンク・再閉鎖を確認。具体的な代替実行条件/LINE影響の判断が残る。main基準44406cde、production bedbc67、#971維持、追加費用/正式公開/予約なし。CI・保全・統合前は候補。

- **本番移行 #517（GEN63/64実績）**：main 44406cde (#1041)、production bedbc67。Version8 hash 119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c / deployment 586ce0396b1ca5b21e9beb3ced531acdf94d3bc1fd32b8bc167866f0063942f2、run48036179897・[実証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7513618979)・[独立保全](https://docs.google.com/document/d/1uzpBbnAB2A1vvqQrVuPdFaeStKqh6iaYV_Gx-NUWKAw/edit)。初期登録・61表/166objects・LINE25menu/25alias/7画像群完了、再作成不要。旧default403未観測。前回permit消費済・再送禁止。実稼働版の開放・本人認証・正式公開未完。通常配備の標準化/チャット内完結 #789/#1020 未実証。共通権限/パスフレーズ・隔離検証 #1010/#1012/#1005/#999 は本番後に再評価、#971/#947/#945 等は停止・無条件統合不可。大会entry休止、47 GAS_ONLY、旧データ非移行、実データ保護維持。
- **欠測復旧 #981/#745**：GEN65により取得復旧・理論予算の追加開発を終了する方針。既存成果/未統合PRを保持、実業務に必要なもののみ再評価。実ゲートの代替成立まで既存条件維持。
- **詳細な固定履歴（旧索引の全内容）**：[GEN62統合済 mainのACTIVE_TASK](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/44406cde7395c996e7df5db1b834a913c26c6b8f/docs/ACTIVE_TASK.md)。GEN62以前の全行、D方式GEN1〜38、旧PROD-RESUME/WORKFLOW-QUOTA-RECOVERYの完了・未統合/停止・基準SHA・承認・証跡をここから復元できる。履歴の状態を現在地と扱わない。タスク名と関連語句は下記索引および固定版で検索する。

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
-  開発無料枠ルール：最新承認：実測中心、完全予測UNKNOWN単独停止廃止、残10%以下は実行/延期報告・追加確認不要。既存70/90・固定reserve/排他維持、NO_DATAはGEN65最新承認の対象別適正化。 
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
