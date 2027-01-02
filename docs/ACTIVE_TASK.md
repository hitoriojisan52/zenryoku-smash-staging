# 現在の開発作業（全力☆スマッシュ）

確認日: 2027-01-02 16:55 JST / 担当: Dot / 作業ID: Q29-A03 / #745

本番稼働 V36（15:52 JST自動照合合格）、app revision `6918f3fb42b951d42d4ccc865c4d4716e75016a5`、versionHash `bfb09e737e9960ffeb83757158749500ba82501cc8e63d8c19b642d8b64fc1a8`、deploymentHash `e4f71fea4a86022edca9ed5f0ddb09c3497f4463bbbaa714369d4ef6e2e65c7d`。配備実行main `7a7423be6aececf42c188f9c9f9c298254ea6ed5`、production旧管理ref `ff560791bba6e1bfb81ba0072b078c9dd2845b39` は稼働根拠ではない。[本番配備 #96](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/53261561485)・[正本証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8301225386)。F4 00:00 JST維持、LINE・業務データ・設定変更なし。#95の2索引追加は成功・消費済、再実行禁止。

## 未完了
- **#745 全体最適化・D1消費削減（開発中）**：[PO包括承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8286436038)・[1/2 12:32 #1343/1345/1346](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8297893846)。V36固定検証版・CI・独立評価・PO検証実機受入済。業務本番実機閲覧はPO16:08受入合格（#745 comment8301459570）。D1当日15:52時点253,461読取/302書込、Worker382、許容判定PASS（開発・診断・配備含む）。定常V36効果未測定。1/3 09:20 JST 既存Analytics等で観測、JST09時区切り・業務/開発・実測/推定を区別。目標は無操作1〜3万、通常10万、練習50万、イベント100万行以内/日。#745は早期クローズしない。
- **#745 直近実測に基づく追加最適化（開発中・#1348）**：POの即時確認指示後の本番APAC Analytics直近30分60.17k読、入口35.02k/78・日程22.84k/33（96.2%）、日次324.63k/5M、440書込。短時間・実機確認含む、対象率未測定。[観測](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8301885194)。日程表示用projectionはvisitor/practices・proxy候補一覧に限定（従来WHERE/権限/本人/出力/依存表エラー保全、状態・書込経路は旧方式）。架空比較visitor 42→6/562→110/1086→214、proxy60→24/392→320/735→621、異常例同値。PO 16:47:11 [限定リスク受容](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8302080031)：厳密GET auth/sessionのみ認証済み会計状態1行証明、旧/異常/不明はfull fallback。架空457→1、トリガー/索引外部破損時のauth表示残リスクのみ受容、本人認証・権限・会計実処理・業務更新・health・未知・毎時/F4完全検査維持。#1348同梱の架空auth BFF LIFF/OIDC short/long・失効・拘束・異常・foreground、日程・既存A/B回帰PASS。正式CI/独立評価・是正から安全な検証配備へ継続。本番操作直前別途最終承認、実DB構造/LINE変更なし。1/3 09:20 Analytics観測で定常効果を確認。旧許可再使用禁止。
- **Muse連携**：PO承認済みと明記され出典・対象・条件が確認できる連携記録のみ正本の指示として扱う。GitHub Issue/PRで重要な進捗・中断理由・再開条件・PO判断事項を記録し、Drive概要と区別。未承認の意見は参考情報、本番直前Dot最終承認は省略しない。
- **#1309 全体配置性能比較 完了**：ユーザーは検証双方1秒未満、完了承認（1/1 16:45 JST）。[記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1309#issuecomment-8276245401)。本番設定/再配備なし。
- #731/#1309旧世代・配置・隔離・移行・容量導入の固定成果は[前チェックポイント](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/a2c8208659e598b2116b5de78e9a3614459fadae/docs/ACTIVE_TASK.md)および[#731](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731)に保持。旧PRと消費済み許可の再実行禁止。
- **#1286 自律開発運用移行**：[包括承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1286)、[優先規定](DEVELOPMENT_CONTINUITY_POLICY.md#autonomy-20261231)、[棚卸し](AUTONOMY_GATE_INVENTORY_20261231.md)。Dot恒久設定・文書/非変異CI #1287 の47架空判定と独立評価合格。実際の各案件で自律継続を実証。本番V32変更なし。過去の隔離credential/metadata/失敗/改善履歴は[固定main](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/c258d0b701d36864d86cac85be8466b6eaeaeea8/docs/ACTIVE_TASK.md)参照。A/B実質安全は維持、C/D自主停止・重複承認のみ廃止。未承認後続を開始しない。 1/1 11:19 POがEnvironmentの正規代理も指示： [代理方針記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1286#issuecomment-8271010656)。固定版の明示承認、通常のネイティブレビュー、代理明記、既存reviewer・保護・強制承認を維持、未実証なら本人操作を案内。
- #1261はQ29の親Issueとしてopenを維持。S01/A01は本番受入・文書整理で終了。その他Q29（A02/A03/B01/B02/B03/C01/C02）は対象承認を各Issueで確認。本体T01 #731は受入完了。
- #1261はopen、#1262・#1267は受入済。#797保留、旧PRの無断統合禁止。#731 T01受入完了、#1172等は各Issueの最新承認を参照。旧#958/#959等は下記固定索引から追跡。
- 承認済み作業は自律継続するが、旧GEN8その他の消費済許可や旧ワークフローを再実行しない。既存owner/Environment/固定permit/排他/無料枠維持。結果不明の再送禁止。

## 完了済み
- **#1344 管理・CI・検証witness最適化完了（1/2 16:15 JST）**：旧独立評価対象差分同一、最新CI4/4合格、main c63423a、[stage WITNESS_COMPLETE](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/53264035494)、159,990読/0書込、旧161,573読/0書込（観測時点差あり）。既存保護・無料枠判定合格、アプリ本番再配備なし。 [証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8301660843)。
- **#745 #1343/#1345/#1346 V36本番自動照合完了（1/2 15:52 JST）**：#94 V35先行配備・実機受入後、#95 2索引限定追加（319→321、復旧点、業務行変更なし）、#96 同索引維持・コードのみ配備。各直前Dot最終承認およびnative Environment正規代理実施。#96 DB・設定書込0、health/schema/認証拒否/無料枠合格。結果不明非再送・旧permit消費済。固定V36本番実機閲覧PO受入合格（16:08 JST）。詳細は[本番証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-8301225386)、[前チェックポイント](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/7a7423be6aececf42c188f9c9f9c298254ea6ed5/docs/ACTIVE_TASK.md)。
- **#731 V34本番配備・移行・実機受入完了（1/1 13:40 JST）**：#1338 CI5/5独立0、#92 V33未登録証明、#93 PO操作直前13:15:50承認・Environment正規代理、V33直接登録/V34稼働・DB原子的移行・無料枠PASS。復旧点2027-01-01T04:26:37.682Z、既存3資料972963 bytes照合一致、75物理書込/1回、設定書込0。PO 大会PDFは検証同等、移行クローズ承認。[実機受入](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8273240107)。旧版・許可再送禁止、互換V33以降の復旧は別承認。[検証実機0.8秒](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8260368762)・[本番証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8273090490)・[独立保全](https://drive.google.com/file/d/1vyroB0cGYLwmO4-IZnKR3D3MaTYxvvFI/view)。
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





