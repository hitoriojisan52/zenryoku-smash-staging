# 現在の開発作業（全力☆スマッシュ）

確認日: 2026-12-27 JST / 担当: Dot / 作業世代: #1262 GEN3（F4 毎日00:00 JST負荷対策）
本番 V29 ／ `345778a341e39fbfcce895538067f83b269675ef` ／ [#79 自動稼働照合合格](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/51962748483) ／ 本番実機確認待ち。直前V28。V29で業務DB・LINE設定変更なし、自動報酬補正はOFF。基準mainは `8aa44512850459fa58d4cbe4e193f1177724d0fc`。productionは旧管理refであり稼働版の根拠ではない。自動同期禁止。

## 未完了
- [#1261 基盤改善](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1261)・[#1262 機能改修](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1262)：PR #1263/#1264統合、CI・独立品質評価・検証配備合格、F1/F2/F3/F6実機確認、F4/F5は自動試験結果に基づきユーザー受入。V29本番コード反映成功。F4の本番作動は別承認のため未完了。実機確認とF4以外の完了処理を次に行う。
- [#1265 F4本番有効化・限定負荷診断](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1265) main統合済み、CI・独立レビュー・検証配備合格。本番読み取り診断 #80 run51974934989/job160699285620 は単回成功、負荷判定STOP（実測3281行、5分周期推計11,226,528行/日）。書込・upload・deploy・設定更新0、許可使用済み、再実行禁止。F4 OFF・V29維持。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1262#issuecomment-8097903603)。
- #1262 GEN3：本人 12/27 01:43 JST「1日1回(00:00)の実装・試験を承認します。」既存5分Cronは保持、F4のみJST 00:00のscheduledTimeで実行、15分遅延上限、他287周期のD1読み取り0。前2完了日を対象（1回の欠測を翌日に救済、承認済み開始時刻以降のみ）、同時実行・二重付与・監査・資格・16/17候補・結果不明非再送維持。既存の即時付与、DB定義、LINE、他定期処理不変。旧診断を新承認へ流用しない。新診断のcadenceと厳格照合を追加し、旧測定値に対する日次の単純推計38,981行、書込側の読み取り4倍余裕込み推計153,221行（測定ではない）＋既存の別枠50,000行予備、350万/7万/7万上限不変。実DB読み取り・独立レビュー・ドラフト解除/検証配備・本番反映有効化は別途承認。次はドラフトPR・既存回帰CI。独立保全 [Drive](https://docs.google.com/document/d/1F4b89iRj-RsGplZ8uFZdehoAB9K-NFaBqTCw89ZrPOE)。
- #797 保留、未統合成果は自動取り込みしない。#1172等の既存課題は各Issueから最新方針を照合する。
- #958 未公開配備の既存記録・#959追加完了は旧索引参照。履歴を再実行しない。
- 承認範囲: 実装・架空データの回帰試験・品質評価・是正・ドラフトPRまで。検証配備を起動するmain統合、検証配備、本番反映、実データ操作・LINE実通信は別承認。利用量は取得不能、厳格節約。重要な独立評価は必要時に利用枠の個別承認を得る。

## 完了済み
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

