# 現在の開発作業（全力☆スマッシュ）

確認日: 2026-12-30 JST / 担当: Dot / 作業ID: Q29-S01-A01
本番稼働 V32、app revision `8fb832ea73510d73788f62fc028f142928381cd1`、versionHash `ec1a7ab848b7ba5355dc4af6fb9e07f863f6c1d43e84174a853ccc7fac89dc11`、deploymentHash `0b33e52b18f38e7081bbd4e3ba1fc403c45d59926a9f8d5b7d8c7dfe6159990d`。配備・移行実行時 main `7bc71324c42a853b8fb4b854b8ee78187311ffd8`。最新mainはGit refを都度照合（この文書更新は配備対象外）。production旧管理ref `ff560791bba6e1bfb81ba0072b078c9dd2845b39` は稼働根拠ではない。 [本番配備#86](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52689079129)、[本番台帳移行#5](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52690369233)、[PO実機受入 17:29 JST](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1261#issuecomment-8215025096)、[独立保全](https://docs.google.com/document/d/10vCCyHaBWe1AtCwvjzJeFWVGUyYU98fBB-i7xLId3-U)。F4 00:00 JSTを維持。追加実環境読取なし。

## 未完了
- **#731 22:13 JST 実機2.2秒（取得2.1/準備0.1並行/描画0.1）**。目標1〜2秒（協会HP約1秒）。#1329 main c4eeb84f415ab2c6fc8ffb7c800f667625152b64 [検証52965634829](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52965634829) WITNESS_COMPLETE、DO同namespace active、154計173408読取/書込0、無料枠内。取得遅延に対し、同じ認証POST/同じ完全SHA検証済みPDFをprivate Accept指定時だけ4byte metadata長＋既存JSONメタ（版/サイズ/hash/一般actor、1024B以下）＋raw bytes（2MiB以下）で返す。no-store/nosniff/CSP同一、公開URL/PII headerなし、エラーJSON・旧版JSON・非PDF従来。最大架空PDF応答の非圧縮サイズ2,796,353→2,097,270B（約25%減）、D1往復5維持、実機改善幅未確認。client bounded＋SHA/版/actor照合、破損/長さ/過大時body cancel/認証失効・CSRF・role前後変化を既存試験で検証。ローカルBFF/native/client回帰合格、実ブラウザ・固定CIと独立評価後通常検証配備・PO実機再計測。DB移行済み再実行禁止、本番未承認不変、追加費用なし。
- #731 #1328/1329 実機2.6秒→2.2秒、D1往復8→5、検証配備と既存安全条件は[前固定main](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/c4eeb84f415ab2c6fc8ffb7c800f667625152b64/docs/ACTIVE_TASK.md)と[#731証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8254511488)に保持。
- #1309/#731 旧21条件429対・隔離Worker4ms/DO51ms合格、通常検証#1324・13資料7,202,087 bytes保全の移行#1325、および#1326直接読取の固定証跡は[前固定main](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/8406547056336847fae4f2f2f870c5ebbc2dbabc/docs/ACTIVE_TASK.md)に保持。既存試験・移行を再実行しない。
- #1327 容量導入後初回の通常検証停止（WITH開始）をSELECT派生表で是正し既存読取専用条件維持。固定CI3/3・独立0。詳細は上記固定mainと[#731証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8251302219)。
- #731 #1326/1327旧証跡・#1328までの段階別修正は[固定main](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/72dfa6382282e6198d643d05199d8d7412e643a7/docs/ACTIVE_TASK.md)参照。
- #731旧診断・#1311固定CI8/8・架空全21/426・旧r9/r10/r11/r12証跡は[直前の固定main](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/e25ff1fc1dfc1e4fde0a0f153479d01a6c911bbe/docs/ACTIVE_TASK.md)と[#1309](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1309)へ。#1282/#1310 draft保全、旧DDL・版・操作の再送禁止。
- **#1286 自律開発運用移行**：[最新包括承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1286)、[優先規定](DEVELOPMENT_CONTINUITY_POLICY.md#autonomy-20261231)、[全数棚卸し](AUTONOMY_GATE_INVENTORY_20261231.md)。PO 2026-12-31 00:01 承認、恒久Dot設定保存済み。基準main 5092fed074dcdabcea90b5c38568bd314e5e2c74。正本規定・既存CIの47架空判定・独立評価0・CI2/2、#1287文書/非変異CIのみmain登録 9ce21e92e50eb27a0aeab80eb12d7ec5f2f0c3bf 済み。アクティブタスクで実証を継続。本番V32既存稼働版は変更なし。#731 T01 #1285自動起動成功、D1 Analytics認証拒否のため実測未完。既存同account Analytics利用実績確認。#1288 main 5d067c69522e0b3da66b144e1b0e3d128ee73ecc 登録、CI4/4・独立評価0。固定metadata-only check run52781236732 は available=false、providerCalls0、execute skipped。2026-12-31 00:35 JST PO承認後、隔離Environmentに別のAccount Analytics Read-only secret登録済。既存Provision tokenの失効・消失を確認し、PO 00:58承認で同一権限無期限再発行、isolated secretのみ差替え済。#1289 main bf3999c092b76b248bdc04f107de9f5de6dba3a4、CI3/3・独立評価0。metadata positive run52786652968、実測run52786778640はGraphQL D1/Worker利用量確認通過、FREE_LOG_PLANでACCESS拒否、変異開始前停止・非再送。PO 01:04 承認で専用読取tokenにWorkers Observability Read/Zone Read/Workers Routes Readのみ追加、既存書込み権限は変更なし。次は固定停止証跡＋全事前読取V2→陽性同一main時のみ単回実測V2。現行無料枠・排他・認証の実質的条件不変更。#1282本体は未統合。A/Bの停止は当該工程のみ、C/Dの自主停止・工程承認は廃止。未承認後続を開始しない。
- #1261はQ29の親Issueとしてopenを維持。S01/A01は本番受入・文書整理で終了。その他Q29（A02/A03/B01/B02/B03/C01/C02）は対象承認を各Issueで確認。本体T01 #731は別途承認済み進行中。
- #1261はopen、#1262・#1267は受入済。#797保留、旧PRの無断統合禁止。#731 T01別件、#1172等は各Issueの最新承認を参照。旧#958/#959等は下記固定索引から追跡。
- 承認済み作業は自律継続するが、旧GEN8その他の消費済許可や旧ワークフローを再実行しない。既存owner/Environment/固定permit/排他/無料枠維持。結果不明の再送禁止。

- #731 旧世代/第4回・第5回準備の固定証跡は [直前チェックポイント](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/43ecdeb65932e29e147be2e70cb0e05aa56c1466/docs/ACTIVE_TASK.md) および #1301 に保持。再実行禁止。

## 完了済み
- Q29 S01/A01（2026-12-30）：S01：#1278・#1279・#1280の既存CI/独立評価合格、検証移行26行保全と実機合格、本番移行既存9行/残高/日程/監査/集金保全、復旧点2026-12-30T05:56:25.035Z、認証済世代 revision0、健康・無料枠合格。D1物理書込925はDDL・索引・初期認証を含み既存業務行の変更・削除0。PO本番閲覧受入合格。再UPLOAD・移行再実行・旧V31直接切戻しは禁止。互換復旧は別承認。LINE・設定変更なし。 [本番配備#86](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52689079129)、[本番台帳移行#5](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52690369233)、[PO実機受入 17:29 JST](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1261#issuecomment-8215025096)、[独立保全](https://docs.google.com/document/d/10vCCyHaBWe1AtCwvjzJeFWVGUyYU98fBB-i7xLId3-U)。[旧復旧工程の固定記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/7bc71324c42a853b8fb4b854b8ee78187311ffd8/docs/ACTIVE_TASK.md)。
- #1267 GEN8：PR #1277統合、V31実稼働・3回式移行・実機受入・Issue完了。旧V30直接切戻し不可。互換復旧候補56e3f6e87de7834b2b3247b7eb5b9c1a0212f39fは別承認。64枚/15枚の証跡、旧許可消費、[独立保全](https://docs.google.com/document/d/1SCv5GZmZuw6ttPH3dYm1b44IuhkmP0L0w3Aqd9lRooU)に保存。旧未完記録は[固定旧索引](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/d470ac9b3bf29b6bfc5169a12ac5d7225de92cf3/docs/ACTIVE_TASK.md)参照。
- #1261/#1262：V30実機受入、後続V31に置換済。F4初回Cron集計観測済（個別補正件数未観測）、再実行禁止。
- #1259/#1201、PR #1260、2026-12-26 V28 検証・本番・実機受入合格、Issueクローズ。 [受入](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1259#issuecomment-8075274417)、[保全](https://docs.google.com/document/d/1eodnZWkmGc3CX_qA30Bg-hRcjCSrMVJOSDpJhuhMGTo)。個人由来カード過去名を保全しない（現行名のみ）、3導線のカレンダー・会計/監査保護維持。
- #1249 V27、#1221 V25/V26、#1170/#1172 V8/V24等の完了・例外は固定索引および該当Issueを参照。A48段階同期は全員の割当未確認。旧実行許可の再利用禁止。
- 初期登録独立照合 #517 7439324403。下記の旧索引に証跡所在地を保持。

## 懸念（No-Go）
[仕様優先順位](SPEC_PRIORITY_POLICY.md)・[継続](DEVELOPMENT_CONTINUITY_POLICY.md)・[配備とユーザー作業](DEPLOYMENT_AND_USER_ACTIONS.md)・[機能完成計画](FEATURE_DELIVERY_PLAN.md)・[本番構成](APP_NATIVE_PRODUCTION_PREPARATION.md)・[SESSION_HANDOFF.md](SESSION_HANDOFF.md)。旧47 GAS_ONLY、旧Sheets/Form非移行、認証・権限・監査・会計・無料枠70/90/固定reserve/NO_DATA/排他、個別承認、結果不明非再送、独立保全。旧Draft #753/#685/#700/#662/#624/#42/#96/#100/#102保護。大会entry休止等の旧状態は最新承認との照合が必要。未照合・権限/排他不明を成功として扱わない。

## 作業再開・索引の利用
GitHubを正本とする。短縮前の全記録（JS文字列長38,976）は[固定main](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/6c4b712bf113f9be619b63964da2ae07c342e7cb/docs/ACTIVE_TASK.md)に保持。従前の[固定索引](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/60aec42399da0e7cbf5dd19047f96561f3885519/docs/ACTIVE_TASK.md)と既存アーカイブは変更しない。各案件は最新Issue/PR・CI・承認を照合し、過去の担当・許可は再使用しない。

- MONTHLY-GROUP-FLEX-20261204 GEN1（承認済・25日グループ配信カード化） — #919。
- FINAL-UI-RESIDUAL-20261204 GEN3（承認済・合流候補） — #910 #911 #916 #914。
- AUDIT-ACCESS-20261204 GEN3（配備後検証修正） — #914。
- FRIENDSHIP-REFRESH-20261204 GEN4（#906 追加承認済） — #906 #907。
- FRIENDSHIP-ROSTER-20261204 GEN3（承認済） — #906 #907 #898。
- #898 GEN4 復旧候補 2026/12/04 — #898。
- ATTENDANCE-MENU-IMAGE-20261204 GEN1 (#898) — #898 #894。
- #899 GEN7（新規一回限り90%超過・通常コード更新承認） — #899 #903 #902。
- #899 GEN6（復旧版証明失敗・特例消費済） — #899。
- #899 GEN5（今回限り90%超過承認） — #899 #902 #745 #901。
- MANAGEMENT-HEADER-ROSTER-20261204 GEN4（承認済・配備後検査復旧） — #899 #901 #877。
- MANAGEMENT-HEADER-ROSTER-20261204 GEN1（承認済） — #899。
- MENU-PROXY-ATTENDANCE-20261204 GEN1（承認済） — #896。
- MATCH-TITLE-20261204 GEN1（承認済・実機不要） — #894 #892。
- FINAL-UI-WIDTH-20261203 GEN1（承認済） — #892 #886。
- FINAL-UI-20261203 GEN1（承認済） — #886 #890。
- RECEIPT-PROGRESS-20261203 GEN1（承認済） — #889 #887 #886。
- RECEIPT-PERF-20261203 GEN2（承認済・移行前最終確認と分離） — #887 #888 #885 #886。
- RECEIPT-REGISTRATION-RECOVERY-20261203 GEN3 — #838 #882。
- RECEIPT-OPTIONAL GEN20 — #872 #874 #882 #838。
- QUOTA-OBSERVATION-ON-DEMAND：#745 最新承認7375198736、独立観測30分/15分制限廃止、5分は参考、要求ID単回・排他・配備内実測ゲート維持。CI/統合は別判定。
- FINANCE-RECOVERY-20261203 GEN31 (#872) — #872 #874。
- FINANCE-RECOVERY-20261203 GEN30 (#872) — #872 #873 #874 #838。
- TITLE-UNIFY-20261203 DONE（検証）：#833 実機7/7、CI4/4、#839 Worker/Pages配備成功、2026/12/03 09:48受入。20px/26px・ガチャ/確認popup除外。本番別承認。
- ORDINARY-RECOVERY-20261203 GEN9（承認済）：基準 51107b52、#840。祖先版・限定差分・全先行未変異証明。通常90%/NO_DATA/排他/特例保護維持。GEN8 CI3/3、最新版CI・実復旧別判定。#833は受入済み。
- 操作履歴統合 #834 — #834 #852。
- 大会エントリー #731 — #731 #787 #790 #791。
-  D1無料枠 #745：CP82/#783、#792統合、#753旧Draft自動統合禁止。詳細・未完候補。 
-  開発無料枠ルール：最新承認：実測中心、完全予測UNKNOWN単独停止廃止、残10%以下は実行/延期報告・追加確認不要。既存70/90・固定reserve/排他維持、NO_DATAはGEN65最新承認の対象別適正化。 
- 共有無料枠・自律確認 — #865 #870 #873 #875。
-  日程・個別フォロー #517：#782 の個別フォロー履歴集約を維持。12/1の対象2名のAPI受付と本人受信を確認済み。他1名の到達、グループ、月次は未確認。日程25日自動確定・各未確認実機項目はIssueと前版履歴を参照。 
- マイ☆スマッシュ #663 — #663 #685 #700。
- 集金管理の障害分離 #857 — #857 #856 #858。
- 領収書管理 — #741 #742 #788。
- 領収書保存失敗復旧 #838 — #838 #862 #868 #869 #871。
- 検証領収書ACL恒久対策 #829 — #829 #828。
- Actions自動起動 / 本番事前確認 #789 — #789 #867。
-  AI自律開発 #785：開発と独立評価、担当交代、並行作業の方針と実績はPRと[継続ポリシー](DEVELOPMENT_CONTINUITY_POLICY.md)を参照。手動指示/自動再開予約の競合防止承認。 
- 参加連絡・日程確認 — #807 #809。
-  多人数対応・横断UI改善：#815 f932fd22 CI4/4、独立保全済。[詳細・配備記録](MULTIUSER_UI_20261202.md)。 
-  多人数対応 第3段階：#816 / 0d057afe main統合、候補CI4/4、Worker 46812678075・Pages 46812675861成功。独立保全10/10。実機FBに基づく後続改修は次行。 
-  多人数対応 第4段階・実機FB：#817/#818 416b3718 CI・Worker/Pages成功、ユーザー実機OK。集金フッター14px・当日補正10.5px維持、後続配備別判定。[記録](MULTIUSER_UI_20261202.md)。 
- 利用者情報一覧 DONE（検証）：#812 db281d11 CI4/4・配備・実機7/7済。証跡。
- 参加者一覧統一 DONE（検証）：#811 9ac10a72 CI4/4・配備・実機6/6済。証跡。
- リリース前品質改善 RELEASE-QA-20261202：最小400dp必須・ユーザー承認済み。第1候補/残作業は [点検記録](RELEASE_QA_20261202.md)。統合/CI/検証配備は別確認。画像完成済み・大会休止・本番個別承認維持。
- QUOTA-GITHUB-READ-DIAGNOSTIC-20261203 GEN3 DONE — #878 #872 #874。
- MANAGEMENT-HEADER-ROSTER-20261204 GEN3（承認済・配備復旧） — #899 #900。





