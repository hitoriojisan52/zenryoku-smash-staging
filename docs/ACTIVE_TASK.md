# 現在の開発作業（既存標準アプリのD1移行）

- **PROD-RESUME-20261202 GEN207 / 最終独立確認受領・限定B対応** — PR980 review6211659194、GEN206 A解消/新Aなし。実診断47669345038 HTTP200 SERVICE_UNAVAILABLE再現、D1 2399/5 Worker11推計、Workflow/DO空、書込不可、再診断連打終了。GEN206確定SHAを維持して限定B差分を検証：復旧IDの別HMAC、内部監査キーの専用namespaceを候補SQLで保護、降格後の読取/確定権限の案内。追加監査3行+索引・資格前受付/取消のD1実消費を次候補の予算/実測に含める（固定PR972/976は変更しない）。実DB/本番/LINE不変、PR980 draft、独立確認済みAと今回の自己回帰を区別。Cloudflare原因未確定、通常欠測停止維持。

- **PROD-RESUME-20261202 GEN206 / 画面をまたぐPIN結果不明対策候補** — PR980独立再評価6211473684。GEN205 A2解消、新A1（新文書で結果不明消失）に対し既存監査を使用した本人別受付→一回claim→同一terminal IDの確定/取消の原子排他、statusで新文書も保留を復元、明示結果確定で未適用を原子確定。秘密保存なし、通常更新は読取のみ、実DB未変更。前景復帰再照会・通知/フォーカス改善。初回CI変数名重複修正、新認証セッションからの照合・claim競合・遅延commit対取消の実SQLite試験、監査日本語ラベル追加。固定PR972/976不変、GEN203 No-Go、PR980 draft、CIと独立確認・実配備条件未成立。

- **PROD-RESUME-20261202 GEN205 / 独立評価指摘修正候補** — PR980 Codex review6211301622（A2/B3/C1）。固定PR972/976不変、GEN203 SERVICE_UNAVAILABLE No-Go維持。既存5分証明の排他期限をstatusで通知・専用失効403、一般期限とのmin、画面世代と復帰予約・秘密消去、確定/不明案内を保持、PIN変更の既存監査IDによる本人限定読取照合（同一画面内の非秘密UUIDのみ、DB/権限変更なし）、現資格/権限の再読取、確定したcredential拒否の区別、右上更新案内/フォーカス。架空HTTP/DOM/Chromium追加回帰。旧legacy retirement厳密レスポンス比較も期限含め検証、HTTP status/エラー整合拒否、他権限変更後もPIN未確定案内を別保持。PR980 draft/実配備禁止、CIと修正差分独立評価・実環境条件を確認する。

- **PROD-RESUME-20261202 GEN204 / 再認証UX改善候補** — #517 独立評価7458701094、GEN203実診断47660724489 offline/audit成功、D1 62/5・Worker 10推計・Workflow/DO空、STEP_START SERVICE_UNAVAILABLE（原因未確定）で書込不可、billing/Settings未実行。PR972固定 b32284049b6507fe6909f29d224b99ca45aed1c6 とPR976を変更せず別候補。セッション失効・403原因区別・秘密消去・既存LIFF再認証・成功後読込失敗/再送禁止、当番/管理者切替画面の模擬回帰追加。実LINE/実権限・本番・安全条件不変。実環境検証は安全停止、受入未完。

- **PROD-RESUME-20261202 GEN184 / 隔離新規資源作成成功・初期化候補** — #517 comment7455512445。run47635757300 offline/create-empty成功、非公開WorkerとD1の新規ID取得・独立GET一致。再作成禁止。D1空schema未証明、実初期化/DO/配備未実施。固定IDの初期化候補はfresh quota・対象metadata・empty schema・非公開Workerを照合し、REST文字列パラメータ化とローカル再現、単回batch・ACK/metadata/postimage確認を行う。mainへの実行workflow接続は未実施。PR972 draft維持、既存環境/本番変更なし。

- **PROD-RESUME-20261202 GEN165 / 共通パスフレーズ権限切替** — #517 承認7444837096・追加7450423567。旧限定登録PR971保留・旧安全停止、Version5/初期登録/60表保護。draft PR972、GEN141–144架空DB/KDF/DO/4権限/正式資格分離、GEN145 master限定の最後の管理者本人自己降格/復帰・PIN変更のoffline候補。詳細 [SHARED_ROLE_AUTHORITY_20261206.md](SHARED_ROLE_AUTHORITY_20261206.md)。GEN149認可fail-closed・GEN150隔離BFF候補・GEN151監査回帰全CI5/5、GEN152旧登録保全/原子的投影/旧書込停止、GEN153保全済旧登録と共通本人切替のoffline候補。GEN154通常BFF trusted mode全CI5/5、GEN155専用UI/fresh LIFF固定entry全CI5/5、GEN156共通Sky/LINE返信全CI5/5、GEN157外Worker/署名済LINE/rich menu全CI5/5、GEN158設定入口/閉じる/実Chromium全CI5/5、GEN159定期処理/通知共有認可全CI5/5、GEN160厳密DDL batch・SQLite DO export/実Wrangler stage package全CI5/5、GEN161確定拒否監査全CI5/5、GEN162検証専用schema照合全CI5/5、GEN163既存stage read-only観測全CI5/5、GEN164単回REST移行要求/結果不明照合全CI5/5、GEN165旧binding保全・厳密版inherit/DO/asset metadata候補・inspect接続。実観測/旧Worker drain・実移行器接続/Free実証/独立評価/配備未完。旧47 GAS_ONLY/本番/LINE切替/実データ保護維持。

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
