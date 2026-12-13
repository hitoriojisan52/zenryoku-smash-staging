# 現在の開発作業（既存標準アプリのD1移行）

- **#731 一括本番リリース GEN3（本人方針承認 2026/12/13 20:25 JST）**：前段 [7670689742](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7670689742)、基準main `ae2392af8d1fed3112d282a5263f0a168256cd1b`、専用 `fix/731-prod-entry-gen3` PR #1114 draft。既設#1094 178 catalog/友だち3定義を保持、検証SQL5件の最終構造由来の追加75定義・seed1・前後exact guard（78文）オフライン候補。既存receipt/finance fixture回帰追加、途中失敗/部分/再実行拒否・既存全表保持。CI/独立評価・完全結合未完。DB候補7e40508 CI3/3・Codex指摘0（7671420064）。本番限定core・V14/V15 Full LIFF・5分同期のオフライン生成候補を既存PR内で追加（既存V12/通知/友だち・旧URL互換・手動ランク維持、履歴/大会通知/自動ランク/称号報酬を非公開）。core/REV4 runtime候補222dddd CI3/3成功。既存V12 transportと登録処理を再利用したV14/V15各24定義/72POST固定オフライン候補、旧V12/登録/default/webhook/alias保護、旧403例外禁止、画像hash/readbackと実SKY PNG回帰、既存Wranglerによる別main moduleのoffline bundle・既存upload拒否・binding/Cron差分候補を追加。6910f62登録/bundle候補はCI前半・実PNG・実Wrangler候補成功、旧テストのPDF計数器共有で最終工程失敗（49118669649）。新fixture計数器を分離（是正1回）、旧assert維持。再CI49119125830は追加preflight testの同名変数で構文エラー。追加test block scope分離・JS構文解析成功（是正2回）。固定SHA Codex完了指摘0（7673692668）。既存public snapshot/binding/version検証再利用のoffline preflight（既設178/追加後253 exact catalog、旧code/Cron・追加DB保持の復旧形、4flags+revision・pin hash、実行権限なし）を追加。同PR合流後の現候補CI/独立評価・正式実行器接続・復旧実証・全結合未完。本番default観測403の場合は別承認なし停止。既存共通UI/業務/安全ゲート/旧版/実機受入維持。本番・実DB・LINE設定・公開・費用変更なし、実行別承認。独立差分 [保全](https://chatgpt.com/space/page_0edfb81f0f808191af1380086edc9ca3)。

- **#731 LINE大会帯表示期間**：本人承認 [7670119674](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7670119674)、案/旧実機7/7 7669963439、基準main `b6bdd232288a713d986d35c7c5f950d5432b5c65`、専用 `task/731-menu-until-event-20261213`。公開済みかつ実効開催日>JSTtodayの大会が1件以上なら表示、募集終了でも維持、全開催日当日以降/募集前/削除済は非表示。既存受付判定とは分離、直接/定期/直前再照合統一、既存V14/V15・5分周期・権限・非再送・安全条件維持。追加4項目4/4 7668423862、旧LINE7/7合格。実Cron経路別/増分未計測。CI・独立評価・独立保全・通常検証配備・追加差分実機はIssue/PRで照合。並行機能との一括本番方針7669886781、個別本番未承認、公開休止/通知/報酬/DDL/費用変更なし。以下旧表示仕様・旧実機待ちは履歴。

- **#731 追加4項目**：本人承認 [7667905756](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7667905756)、案7667810186、基準main `f5b0adc70e9b999d48cdeac322429421a06da245`、専用 `task/731-share-single-category-csv-20261213`。緑LINE共有→青大会登録、募集中選択大会の本人共有固定LIFF、1種目切替非表示、資料/リンクなし非表示、種目・設定時ランク/チーム名・名前・設定時年齢/備考のCSV。既存認証/管理者/受付済のみ/未保存/結果不明・共通テーマ・旧履歴を維持。PR1110検証同期設定有効化済（run49072405733、7666972509）、通常更新で維持、実Cron/増分/実機未確認。本番・実送信・通知/報酬・DDL・費用変更なし。CI・独立評価・保全・検証配備はIssue/PRで照合。
- **#731 検証LINE募集連動候補**：方針承認7665749062、基準main `b38b46b865c49ac55e6150aa1bc5e27ed9fcbb1d`（PR1103実登録成功、並行#1104の最新成果を保持）、専用 `task/731-rich-menu-sync-stage-20261213`。CI5/5・Codex7666320197主要指摘なしのHTTP/Webhook/Cron限定境界を引継ぎ、通常stage buildに限定opt-inを接続（既存flag未設定なら副作用なし）、正確な2flag＋既存2Cron/追加5分Cronの組のみ通常stage配備で保持し、部分状態拒否、旧core初回・本番生成の厳格性維持。実登録結果と固定版有効化認可・実LINE照合・初回設定経路/負荷/切戻しは後続、未有効化。 初回有効化候補は既存main push・固定parent/UTC日/件名・実登録run49069106516/job150938744042成功をGitHub読取と実LINE定義/alias/全画像hashで再照合、70%実測、旧版/旧Cronを保存して5分Cron単回追加→ACK/読戻し後のみ2flag upload、失敗/不明時非再送、旧版/旧Cron復旧は別認可。実機と実Cron稼働/増分利用量は未確認。既存利用者への割当は新flag後のみ。実行承認前は特別件名で統合禁止。 初回有効化の固定親は最新main、登録証跡の固定SHAは1f0f85694f4ccee23a0cfab34cea86ddb6b9d9f1のまま分離する。 実登録run49069106516成功（14:06 JST、48定義/12画像/48alias、linked0、default不変）。最新CIの画像模擬renderer非決定性を是正。既存blocked_untilを直接/定期同期で共有、401/403/Retry-After停止、書込直前のlink再照合を追加（業務/DDL変更なし）。

- **#731 LINE V14/V15 検証準備優先**：本人2026/12/13指示 [7665583614](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7665583614)、REV4承認7630520655。基準main `b2feaac46bb0dbd8b308030f99fb22134997a563`、PR1103旧head `559a6877f487467665897bbf057e4ab7d1c4dc76` の2実ファイルを非重複確認して継承。閉/開48定義・12画像・旧catalog/alias保全・個別同期架空回帰。通常配備で実LINE操作を起動しない。現行HTTP限定例外/同期停止維持、固定版の検証LINE実設定・同期有効化は個別承認/既存安全経路が必要。開発者メニュー受入済、#1104是正統合維持。本番・通知・報酬・実データ・DDL・費用・安全条件変更なし。 方針承認7665749062、最新基準main 396708542c23ec2cf5b4c7a3ab82b9163ed767b5、#1109非重複保持。既存main push経路の単回V14/V15準備限定接続を候補化。固定parent/subject/UTC日/初回/既存workflow/他マーカー排他・最新main/旧カタログ/画像/alias照合、既存70%ゲート。実行承認前は特別題名で統合禁止。自動同期の有効化は別差分・別実行認可、現行休止を維持。

- **#1104 当番TODO**：【2026/12/13 最新本人承認 7666427680】支出は正額のみ緑、0円は保存歴に関係なく黄/収支確定後灰/解除黄（後払い立替精算運用）。従来0円入力・同値省略復元、正額→0円通常保存維持。支出監査検索/特別保存廃止。Codex原因調査7666309881（実D1初回例外未取得）を受け、領収書は既存receiptRecoveryPendingFree直接読取・独立スナップショット/認証フェンス、署名カーソルを最適化に限定、固定失敗分類・障害時反復抑止・基幹保護。基準 `1f0f85694f4ccee23a0cfab34cea86ddb6b9d9f1`、専用 `fix/1104-simple-todo-evidence`、実機NG維持。本番/実LINE/DDL/実データ変更なし。以下旧0円判定は履歴。2026/12/13 本人承認（Issue #1104）。基準 `007566445867a9eb00fa237f8c2b56b0ec2b5cd9`、PR #1106 初回 `b01fa3493d7f67ddef0cf2c73eb5a2e0bc2d4543`。14px太字・2×2・進捗確認専用、既存フィルター維持、確定時未達を灰色/対象外（実人数・金額不変）、解除再判定、結果不明保護、支出0円の保存証拠は既存監査、支出は同一版の読取証拠を再利用。Codex初回P2 2件（領収書claimの独立鮮度、明示0円）是正候補：署名付き監査rowidアンカーで差分確認、初期未記録0円は空欄/0プレースホルダー・既存入力で明示保存、金額・権限・既存会計維持。基準 `ccca2c2dbac996ef89795c887af27b0b64b86a27`、専用 `fix/1104-duty-todo-review`、CI・再独立評価・独立保全・検証配備はIssue #1104。実D1増分は未測定（SQLite rowid検索計画を確認する試験追加）。共通テーマ/生成処理/既存集金操作・会計・権限・認証・排他・旧GAS・領収書任意・安全ゲート維持、追加DB構造・実データ・本番/LINE/費用変更なし。初回判定9ケース・CI業務/スキーマ3系統成功、継続性の索引追記不足を是正。初回独立保全 [7差分読戻し一致](https://chatgpt.com/space/page_5db5f36bda34819192c5dc14c74d890a)。先行#731 main `e2e15c28` 非重複のため追従。最新CI/実生成狭幅/品質評価/保全・通常検証配備/本人受入はIssue/PR。LINE遅刻連絡は別タスク。GEN6本人実機NG 7665620555（集金データ全体が読取不可）：GEN5配備成功だが認証済業務読取未確認。基準 b2feaac46bb0dbd8b308030f99fb22134997a563、専用 fix/1104-overview-isolation。基幹overviewを独立させ、TODO監査は別の認証/会計版照合済読取に隔離、失敗時のみ要確認・同日程自動更新で補助検索を抑止し手動更新で復旧。原因ログ未取得、追加D1読取量未測定。会計/権限/DB構造/書込/旧GAS/LINE/本番不変。実機再受入まで本番保留。

- **#731 開発者メニュー空白解消**：本人承認 [7665274572](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7665274572)、案7665207980、基準main `3207a82289c76e448f48a01b92b65588dc22f8e5`。後続4ボタンの列固定のみ撤去、既存2列/順序/アイコン/初回登録全幅/権限/操作維持。実生成Chromium狭幅・表示組合せ回帰、旧受入11/11・7/7維持、#1104統合維持。CI/評価/保全/配備はIssue/PR。実DB/LINE/本番/費用/安全条件変更なし。
- **#731 個人ランク一括更新**：本人承認 [7658719408](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7658719408)、案7658695140、基準main `007566445867a9eb00fa237f8c2b56b0ec2b5cd9`、専用 `task/731-personal-rank-unified-20261213`。協会登録直下S/D未設定・1〜5部、変更理由・専用保存廃止、更新1回の原子batch、既存ランク版/大会basis/監査/結果照会・旧値保持。旧受入11/11維持、DDL/実データ/実LINE/本番/費用/安全条件変更なし。CI・独立評価・保全・配備はIssue/PR。
- **#731 実機指摘・管理機能整理12項目**：一括本人承認 [7655583246](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7655583246)、案7654971623・7655464145、基準main `fb07799246525db471950cc39400c133b5ede452`、専用 `task/731-device-management-followup-20261213`。大会選手初期値/確認ボタン配置/STEP4統一/緑登録/登録確認、全ビジター申請廃止と開発者限定削除引継ぎ、領収書全幅、個人情報カード・選択タブ・年度別協会登録、個人ランク・LINE通知履歴移管/開発者権限。共通テーマ・既存データ/版/監査・通知設定/権限保護・非再送・公開休止維持。検証配備と本人受入はIssue/PR。DDL/実データ/本番/実LINE/費用変更なし。

- **#731 PDF一本化・資料削除追加改修**：本人承認 [7651028870](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7651028870)、案7650996342、基準main `0c82442a7b87bf441e917a467b74a8afccf4fce7`、専用 `task/731-pdf-only-followup-20261212`。PDFのみ公開添付、Excel出力導線除外・協会Excel解析維持、選択タブ/関連ボタン、資料除外・保存原本/版/監査保持。実装候補・CI/独立評価/保全・配備・本人受入はIssue/PRに記録。公開休止・実LINE/通知/報酬/実データ/本番/費用/権限/安全ゲート不変。

- **#1094 本番領収書プロトコル不整合・再発防止**：本人復旧承認7646790710、PR #1095 main `5ad9285f50e8d6665420d66729d3d595684ba720`、GEN2 CI/独立評価/保全済。#5 run48946407118 push ACK・同一GAS版1→2 ACK後readback不一致停止、#6 run48946754912 実配備/旧・V2・close署名probe全成功（技術復旧）。本人読取4項目正常・Drive可視0/0、旧個別操作未保存の確証なし。本人承認7647396221：別の正当な未添付/未確定収支に単回添付（実機可否確認、旧再送/削除/金額変更なし）・通常配備互換性改修検証、本番別承認。GEN3 専用 `fix/1094-receipt-compatibility`、通常public/closed更新前に既存署名probe3件を再利用、実Worker binding profile/旧・新版GAS VM結合を既存CI、異常時外部変異なしを回帰。旧readback/保護閉鎖/初回専用経路・既存権限/予算/非再送維持、UI/実データ/本番設定変更なし。GEN3 eac1c924 CI3/3 success・127+113回帰・Codex7647538026指摘0・独立6patch一致。#731 main c61c7583 追従、索引の他担当記録保持。最新統合候補再検証、実機受入待ち。#731独立。 GEN4 本人実機NG 7647828435、V13実配備catalog166に旧10 receipt triggersのみ、必須16+optional3/finance3不足。本人追加承認7647904612。旧証跡固定のまま既存検証定義から178-object候補・原子18 statement計画（2 DROP/14 CREATE/2 guard）・通常public配備既存catalog照合を更新。実DB反映未承認、実環境読取/復旧点/関連利用量・単回実行経路/CI/独立評価未確認。 GEN8–10：PR1097統合main `0c82442a7b87bf441e917a467b74a8afccf4fce7`、独立評価・全CI・独立復元成功7650823662。本人実DB反映承認7650860978。#33 run48970206885 はGAS3署名・D1実測・V13/APAC・事前snapshot成功後 `RECOVERY_POINT_MISMATCH` / not-sent、DDL未送信7650993264、旧permit再利用禁止。復旧地点の取得方式を調査、実機未再開。別PR1098は計画digestの回帰証跡出力のみ、#32 offline成功（48969845848）、通常offline48969845862成功。GEN11本人方式承認7651171123：current前後一致維持、時刻指定一致に代えて正確なcurrent bookmarkを既存seedの別用途HMAC鍵/AES-256-GCMで暗号化・復号照合、run/対象/計画/時刻/前後catalog/会計監査集約をAADに固定、変異前stdout書込ACK必須。生値/秘密出力なし、復号・復旧は別認可、ログ保全/鍵更新時の旧鍵・Time Travel保持期間に依存。SQL/業務/無料枠/権限/排他/非再送不変、#33再実行禁止。最新状態はIssue #1094。

- **#731 REV4 実機指摘追加改修**：本人承認 [7646985025](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7646985025)、追加案7646855515、基準main `e5d72e88f0df210b7eb7cb4cdb86bf675858db60`（PR1093統合・検証配備成功7646397923）。専用 `task/731-rev4-device-followup-20261212`、draft PR #1096。原文/正常年推定説明除外、資料の認証済閲覧・LINE代替、会場候補・整列・改行・正式種目名・操作modal、既存原本/版/保存保護・公開休止を維持。実生成Chromium・既存回帰・独立評価・独立保全・通常配備の最新証跡はIssue #731/PR #1096。初期差分保存 https://chatgpt.com/space/page_12ee68887b348191a8cd06e499baadbb 。未合格統合禁止。既存本番/実LINE/通知/報酬/実データ/DDL/費用/権限別承認維持。配備後のみ実機受入。 並行#1094のmain 5ad9285f50e8d6665420d66729d3d595684ba720 追従（他担当記録保持、業務差分なし）。

- **#731 GEN20 検証限定有効化**：本人承認7622895724、GEN19配備成功7622481790。基準main `d8578b9f448f4b1d0119413320101c9201317add`、専用 `fix/731-stage-entry-validation`。共通公開休止true、本番・実通知/報酬/LINEメニュー不変、検証生成HTTPのみ既存identity/core/権限を照合して許可。Webhook/scheduled休止維持、副作用フラグ混入拒否。既存CI/独立評価/差分保全→通常検証配備→実機確認。新Workflow/DDL/環境/権限/費用変更なし。最新状態はIssue #731。

- **#517/#1078 V13限定復旧（#53）**：本人承認 [7616212242](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7616212242)、停止証跡7616088785。基準main/production `ff560791bba6e1bfb81ba0072b078c9dd2845b39`、専用 `fix/517-v13-recover53-20261211`、draft PR #1090。#53 attempt1のACK版のみ再利用、旧V12/履歴・旧承認/permit・全job・固定ログ・コード/asset/binding・N/R retain/DB/公開面の前後照合。既存owner dispatch/Environment/単回#54/通常70%・reserve・REST reset>0・共有排他・非再送維持。upload0、切替POST最大1、設定/DB変異なし。既存24/24受入・品質証跡を再利用し復旧差分のみCI/独立評価/保全。初回差分独立保全 https://chatgpt.com/space/page_fb2b676b5d0c8191bca350ac273dd1ff （4patch読戻し一致）。復旧候補CI/独立評価未完、main未統合・本番追加変異なし。実行前に最新状態と本人作業可否確認、失敗時再送なし。#731・出場数可視化対象外。

- **#1078 試合形式混在時の参加機会**：実機19/19合格と追加報告 [7613886559](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1078#issuecomment-7613886559)。基準 `bbd3cea9493a9d52be23c28f8a3c1ab42d86d720`、専用 `fix/1078-mixed-trio-fairness`。12人2面・単3人/固定トリオ1組/ペア1組/自由4人で30ラウンド単0を再現。成立最大面数内で参加者別回数、公平性同点時の形式・対戦組合せを評価。自動回帰、今回限りの高推論独立評価、CI、独立保全・通常検証配備はIssue/PRを正本とする。本番別承認。

- **#1078 固定組とシングルスの競合防止**：本人実機追加6/6（累計13/13）7612946032、追加承認7613066400。基準main `7af2bb80e98270acec2ca0e8ceae2a7389daf161`、専用 `fix/1078-fixed-singles-lock`。登録済固定ペア/トリオ全構成員のシングルス非活性・解除後再活性、未確定選択中は活性、シングルス保存成功時既存renderで3欄リセット。競合確認による自動解除の管理UI経路を廃止、最新設定/権限/画面世代/版を再確認して競合操作を拒否。API/DB/エンジン/旧GAS/UI配置不変、既存エラー復旧維持。実Chromiumでペア・トリオ/未確定選択/成功リセット/拒否/解除/除外/終了回帰、品質評価・独立保全・通常検証配備、追加差分のみ本人受入。本番別承認、#731独立。

- **#1078 固定ペア・トリオ候補の絞り込み**：本人実機7/7合格7609921370、追加承認7609937984。基準main `fe03c49d157225f754171e6c1118cad37d658972`、専用 `fix/1078-fixed-group-options`。native生成JSで登録済全固定組・他欄選択者・シングルス除外、自欄選択維持、変更/取消/登録/解除/再読込/日程切替を回帰。画面構成・マッチング・サーバー重複検証・権限・API/DB/旧GAS不変。既存Chromium回帰、品質評価、独立保全後に通常検証配備、追加差分のみ本人受入。#731非干渉・現行無料枠/排他維持、本番別承認。

- **#1078 本番V12再報告・空きコート修正**：本人指示7594941183、調査7594385707。基準main `7c31564a9eddc742239cef9af4b4f3f5b3cd53b4`、専用 `fix/1078-full-court-mixed`。混在時に成立可能な最大面数の候補だけを採用し、既存公平性評価をその中で維持。固定組/除外/単独fallback/既生成・完了・進行中保持/旧GAS不変。架空29名/S7/3面の再現、全990試合・最大成立面数、構造的に両立しない7名/S3/2面は差10（30試合で全稼働時の数学的下限）、その他公平性維持。本人承認7595341651：コート/参加者・シングルス/固定ペアの3分割、先行生成数と同じ行の右端に削除、主/副操作の既存順序・配置維持（新規固定化なし）、一覧のみスクロール・短画面の到達性、公平性両立不能警告、共通UI提示ルール正本反映。PR #1086で差分検証・独立評価・検証配備、並行#731・関連資源の安全条件維持。本番別承認。


- **#1078 V12 一回限定読取余裕**：本人承認7593257854/具体案7593227495、#51実測4407208/5931・変更前停止7592993308。基準main `d973dfe3d38e53a668071a90933e977adc7d865c`、専用 `fix/1078-v12-read-headroom`。既存通常public dispatchの次#52、V11固定pins、本人新単回permit/approval・UTC2026-12-10のみD1 read ceiling475万/固定reserve5万（470万未満）。書込70%+2000・Worker70%+1000・鮮度・真正NO_DATA/拒否/不正/REST/非再送/共有排他/Environment不変。既存計測を全段階で再利用、追加照会/Workflowなし。通常70%および他用途/#731/リセット後は不変。CI/独立評価/復元後統合、再開は本人可否確認、実測上限超過なら停止。承認済本番個別承認維持。


- **#1078/#789 #50 認可停止の最小改善**：#50前変異停止7591978948、基準main `c897c1b708dde634ee090024333607ad0cfb108a`、専用 `fix/789-ordinary-run-proof-report`。既存通常dispatchのrun照合15条件・エラー・拒否/非再送を完全維持、取得済REST応答の不一致項目名と固定状態のみ報告。追加API/再読込/新Workflow/診断専用起動なし。異常7条件回帰、CI・独立評価・差分保全後の通常復旧準備。#50の具体的な実行時不一致は未確定、無料枠未到達、本番変更なし。#731独立。

- **#1078/#789 通常本番配備の変更前停止復旧**：本人承認7590404734、#49認可/代理起動成功・D1ゲートで変更前停止7590174486、固定main/production `162728c91edb653bbf58422a84f885671dac9bb5`。専用 `fix/789-ordinary-prechange-resume`。既存通常dispatchに同ref/直前失敗run・旧permit/approval・全job・完全ログの変更前quota停止証明＋新単回認可/本人Environment/実稼働版照合のみ追加。既存70/90/reserve、NO_DATA/拒否/異常/非再送を維持、同じ実測から数値・停止を出力、追加照会・新Workflowなし。業務runtime不変、CI/独立評価/保全後に通常本番再開。#731独立、#981終了維持。

- **#731 大会エントリー再設計**：2026/12/10本人承認7579937027、[GEN11](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7590325764)。専用 `feat/731-entry-redesign-20261210`、基準main `162728c91edb653bbf58422a84f885671dac9bb5`、GEN11 `1813c2df06afdc7f043c7b21da1c12afd128d5c2`。4STEP・応募/審査・資料複数添付/版保全・年齢/性別・通知・V13帯候補。旧業務/公開休止・実データ/LINE/本番別承認維持。GEN11ローカル14系統保存・19項目native・主要画面3系統・LINE関連回帰成功。独立保全 libfile_5b2dd8a547a481918ab1d687469574f0 / libfile_3d4ab87288a881918acbc93e574810d7。最新main結合候補→既存CI・独立評価・検証配備、実機確認。公開有効化・V13実登録未実施。最新詳細はIssue #731。

- **#1078 対戦表画面下部見切れ改善**：業務9/9・配置1/1受入済（7587915290）、最新承認7587962401で操作ボタン・設定の順序を維持。基準main `cd12ebfa3fe412074ad32081cd5b779601cd4e26`、専用 `feat/1078-match-viewport`。native管理画面の高さ・広幅余白・設定/対戦表スクロール・短い画面の到達性のみCSS調整。既存実Chromiumで5画面寸法×4設定開閉、順序・全操作到達を検証。業務JS/API/DB/旧GAS/閲覧画面不変。CI・独立保全・通常検証配備→見切れのみ本人確認、本番別承認、#731独立、#789引継ぎ維持。

- **#1078 シングルス設定の配置整列**：本人実機9/9 OK・追加要望7583198742、承認7585262168。基準main `e314f08264f967bc845d797145d965bd384c6bde`、専用 `feat/1078-singles-layout`。native生成CSSの氏名可変幅・状態select83px・シングルス列右固定。既存ブラウザ回帰320/360/400px、作成前・作成済み、長短氏名で座標・横溢れ・disabledを確認。業務JS/API/DB/旧GAS不変。CI・差分保全・通常検証配備後に配置のみ本人確認。本番別承認、#731と独立、#789 C方式は本番承認後。

- **#1078 対戦表シングルス混在・公平性 GEN3**：2026/12/10本人承認、専用 `feat/1078-singles-mixed-match`、基準main `1eb55eec3ec81dba495e5da1974c789a753379cb`。初回GEN2 `35bb178789ce2479329e6e3ebf67ffc4c8fc8a45` 独立保全（Drive 1ivePLAHk52Zx71sMDf0lfsrf6LvF4tykNbjy0HmBiQQ、7ファイル差分復元一致）。nativeエンジン・API・管理/一般/QR表示、2–3名作成前設定・1名fallback・固定組競合・版/undo保護、旧GAS挙動維持、計算候補上限適正化と既存CIへ混在試験追加。[checkpoint](match-singles-1078-checkpoint.md)・[改善記録](match-singles-1078-fairness-adjustment.md)・[GEN3](match-singles-1078-gen3.md)。独立評価/CI/最新差分保全/統合・実配備は未完。#517/#789/#963/#731とは別作業、既存稼働環境/データ/ゲート不変。本番別承認。次：CI・評価・最新main競合照合・検証通常配備・本人受入。

- **#789 C方式 GEN4・公開通常配備の既存runner結合候補**：承認7578413602/7573878012、#1076 main 293c00443d8ceb9f7792ef74cfc423f64e6e179e・CI2/2/独立指摘0、統合記録7580014486。現行production push job/owner/独立Environmentを変更せず、既存read-only証跡選択→固定public-ordinary用途→同じ単回認可・公開通常runnerへ結合する候補。検証実ログ48362626216/job148514340816の既存witness形式確認、同SHA stage/受入維持、管理変更のみで不要な検証配備を強制しない（配備対象は正当な業務更新）。GitHub API GET、固定job署名済みログ1回の限定読取・token非転送・非再送、mutable証跡再照合。新規Workflow/権限/追加費用なし。初回CI 48505841523 継続性成功/48505841513 失敗（旧Workflowステップ数固定テスト）。既存初回・新通常の用途別ステップ/資格情報分離を個別検証する回帰へ修正。修正後CI/独立評価・実動作未確認。本番/production更新/Environment承認代替は別承認、現行ゲート維持。#731並行可。

- **#789 C方式・通常本番配備AI代理起動**：承認7578413602、7573878012。基準main e5e169bbc0eafcaf8450d67a4e4c5dee4fb72f32、production bedbc67e635d4c30c442a9744777e0e9e0295eaa。PR #1076（draft）、初回実装61986f13cfe1f5c951802a141ffc710039799f5a。#1012のstageログ証跡と既存push検証を再利用し、公開済み通常更新・N/R retain・現行7job・対象SHA/前稼働版/検証受入・期限/Environment審査を照合する非認可候補と回帰（2許容証跡/29拒否ケース）。既存配備処理のCI 48494595664 成功、継続CI 48494595794 は同一PR索引追記欠落で失敗、本追記で修正。実行選択・Workflow・本番/権限は未変更、deploymentAllowed=false。CI再確認・独立評価・差分保全後、既存runnerとの最小接続、非変異実証、独立認可の実現性検証へ。本人手動/Environment審査維持、実配備は別個承認、#731並行開発可。旧候補#1012保存。

- **#517 #47 V11未配備版復旧**：承認7570638126、障害証跡7570500871、基準main899c77d8。既存V11 ACK 91ef1fc26bd63fe60181a891d7d48dea2b80e2b0455b6b03e5c80f4978abb818、package4ef467dbb075d151a95f5899cda6ff6656cddc8d48b01102718b0a4ab6377d1d。既存版の厳密inventory・active V10・全binding/コード/タグ/schema/公開面/Cron/secret・作成時刻を確認する純粋復旧契約。新規uploadなし。既存通常activationと読戻しを再利用。既存public runnerに#47固定source/新用途認可（#48のみ）・既存版読戻し→100%切替・実測quota/REST/非再送を接続。CI/独立評価・独立保全・実環境照合は未完、旧permit消費済、再送禁止。実登録・開始なし。

- **#517 正式リリース後 N/R 初期登録限定有効化**：正式V10 7569334989、配備・受入7569209331/7569255847、方針7569371043・承認7569406329、基準main5627e0d4。既存公開通常実行器の単回owner/Environment・固定SHA・厳格実測quota/REST・immutable upload→読戻し→100%切替→読戻し・非再送を再利用。用途別JSON kind（nr-enable/retain、approval/permit分離）に限定し、enableは#46 V10固定pinsからAPP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED=trueだけ追加、retainは明示許可と有効な前版を必須。従来通常許可は無flag baseline維持、任意設定・既存flag改変拒否。新Workflowなし。初期登録/プログラム開始/本番配備は別承認、今回オフライン候補のみ。CI・独立評価・差分保全・統合前再照合が残る。

- **#517/#789 公開済み通常本番更新**：方針7567872615、本人継続指示7567940377、#1072受入7567775040、基準main 3a7d81c2b80fbe74e9b4203d8eacf03ba11e9807、production bedbc67e。既存本番用bundle生成・immutable version/strict inherit/既存asset再利用・読戻し・100%切替/コード切戻しの検証関数に、公開ON/preview OFF/Cron2本・同じAPAC DB/全binding（revisionのみ変更）・secret名/既存61表166objectsの純粋検証を追加。初回構築・閉鎖/旧許可・既存安全条件は不変。架空回帰・既存CI/独立評価/保全を先行。P2修正後CI/独立再評価合格。既存normal-executionに2回の固定POST（未配備version作成→ACK/読戻し→100%切替→ACK/読戻し）・厳格実測quota/REST bracket・認可callback・前後health/匿名拒否・非再送のオフラインsequence追加。既存owner/Environment/単回permit・排他・固定build・限定transport・既存Workflowのpublic mode接続候補を実装。前回認証token正規表現の誤記を修正し、実runnerの架空provider通し回帰（build/metadata外部I/Oのみfixture、正常・異常・非再送）追加。最新CI/独立評価未確定、実環境/AI起動未確認。N/R flag有効化・本番反映・production更新・実データ変更は別承認、旧V9を維持。切戻し後の非直線履歴は別途照合が必要。新規Workflowなし。

- **#963 Googleカレンダー連携への一本化**：本人承認7559805173、基準main 42e7b58505b7cc4e45b5cc88baee012e5d32d09f。#1069 Google/設定/終了除外受入、ICS外部ブラウザ再認証/DLは要件未達、#1070架空Galaxy/Android直接起動2方式実機NG（予期せぬエラー）7559701994。現行Google HTTPS eventedit・LIFF SDK事前init/openWindow・明示代替リンク・日時JST/会場/備考・終了済非表示・既存認証維持。表示名「Googleカレンダー連携」、各日程1クリック、連携先選択/記憶/ICS導線と#1070の一時probe/route/メニューを撤去、旧localStorageは読書きしない。回帰で1クリック/旧値無視/SDK未完・失敗/期限・古い導線/狭幅/廃止route拒否。CI・独立評価・保全・通常検証配備→変更箇所のみ本人確認。業務データ/API/DB構造/LINE設定変更なし、本番別承認。

- **#517 検証Worker通常配備による復旧**：本人承認7556488334。#1067読取復旧run48337146754は原本version ID/時刻/main_module通過、module count不一致で停止、DB read233/write0、追加PUTなし。基準main 102a6e5d4d5f25af6123b924b457333d94627069、既存通常コード配備へ切替。通常更新のACK直後のメタデータ確認を10秒待機してから初回実行（再試行なし）、不一致秘匿分類、直前main照合追加。既存全witness/70・90基準/reserve/NO_DATA/排他不変。#1067旧permit再利用なし。本番/DB/LINE設定変更なし。CI・独立評価・保全・新規通常配備後に実機、失敗時に旧run再送禁止。
- **#517/#1066 検証Worker配備後の読取復旧候補**：base 364a592bd033167071af9135845ceab915f30fc2、run48333073017/job148407722947 は原本digest REQUEST=ACK 228f810db3e7a184e7aa7afd750772d497842141b3597cf0dda9c9dac1080fcd、POST_UPLOAD_SURFACE_AND_SCHEMA停止（7555822168）。再送禁止。既存#899読取専用経路に当該ACK専用の新規固定対象・普通70%内reserve・期限/単回/親SHA/同一main・原本バイト照合を追加する候補。旧特例/permit非再使用、Worker PUT/PDF upload/DDL/LINE設定/実データ/本番変更なし。必要CI・独立評価・独立保全・実行前確認までdraft、本番V9不変。実行失敗/版不一致時は再送せず停止。実機は既存必須witness成功後のみ。
- **#517/#963 V9受入一括検証**：追加改善・#1066検証配備・#963保留解除本人承認7555098152。基準main f465111e、前候補5889906 CI4/4・Codex再評価0・独立保全済。#1066へ#963 GEN2固定31346b4の既存5ファイル差分を結合（3画面資産+仕様はblob再利用、テストは最新title回帰維持）。稼働状況はruntime-identity固定本番識別とproduction cronを参照、検証判定もidentity一致、不一致は未確認、実トリガー/実行とは分離。参照表示のみ、通知/業務/権限変更なし。グループ通知は既存配信グループ名/登録状態読取が先、登録ONは別承認。全結合CI・独立評価・保全・main/検証実配備後に本人確認をまとめる。#1065も一括本番候補。V9本番配備/実データ・通知登録・開始は個別承認、旧permit再使用なし。#981保留/#789別管理。

- **#517 本番N/R初期マスタ不足**：本人報告7553510569、改善承認7553684252。#1065はmain f465111e・検証実配備成功48312346877、閉じる本人OK、本人が既存補完・LINE共有設定有効化済み。V9 N0/R0/SR35/UR4/LR3、プログラム未開始。既存production schema 59表のseed allowlistはsingleton群・sample24のみ、N/R固定マスタなし。既存N50/R30・80画像、管理者専用nrCatalogRefreshの現行API/認可/feature flag/atomic batch/lookupを再利用し、空・未開始・epoch未設定・停止・旧編集/抽選履歴なしに限定した明示initialization modeを追加。旧36種更新のhash/履歴条件は維持。本当に空だったbefore.rows=[]とinitialization=trueを監査し、旧マスタ仮投入・履歴偽造なし。既存SR/UR/LR、個人情報、所持/チケット・会計・権限を不変、プログラム自動開始なし。架空DBの権限、flag、部分/開始済み拒否、失敗rollback、lost reply/replay、正確80種・開始条件を回帰。既存初回構築workflow/permitは再使用しない。本番NR_REFRESH flagは現行公開計画の既定外のため、実環境読取と一括通常配備の具体経路・個別承認が残る。本番データ・配備・開始未承認。CI/独立評価/独立保全未確定、#517 OPEN、#981保留、#789分離。

- **#517 V9正式公開後の受入改善**：V9本番配備/APAC/初期32名/Cron・公開入口/LINE切替完了（7551184225、7551229761）。非開発者LINE認証400は本人が本番ログインチャネルを公開し正常確認、7552249862で完了。残3件同コメントで検証改修承認。PR #1065（基準99da1973、初回279c8a0）：利用申請Native生成時のSDK除去によるclose欠落を修正、close専用SDKを復活、同一origin BFF/既存認証を維持、CSP接続先self維持。初期登録日時は既存setup.admin監査を読取補完、DB書込なし。初回CIの固定日付期待値・同PR引継ぎ更新欠落を修正。最新候補のCI/独立評価/独立保全/統合/検証配備は未完。マイスマッシュは既存initializeMembers（未作成カード等を補完、最大5人）の再利用、対象実状態未確認・本番実データ補完別承認。練習日程共有は本番LIFF shareTargetPicker設定確認を優先、同意/設定は本人操作・別承認。本番V9/production/既存実データ・認証権限・安全ゲート維持、#44/#45再実行・旧permit再使用なし。#517最終受入未完、#981保留、#789別管理。次：CI失敗修正、必要評価・保全、検証配備。本番変更は別承認。

- **#517/#789 初回公開のAI設定経路**：本人承認7548754815・7549125639、共通方針7548969323。V9/APAC/32名/#42を再利用、旧#43 permit不使用。固定Cron2本・ProductionのみONの前後V9/DB/bindings/route照合・単回/非再送をオフライン候補化。固定surface実行器/既存Workflow独立modeを候補化（owner/単回/Environment/排他/REST実測維持、未取得日次値のみ初回限定、health/匿名拒否2回、CF2変更上限）。LINEは既存cutover jobに初回publish限定（先行surface実run・health/匿名拒否・本人実機証跡、旧hook/hash・固定catalog、明示new URL test→PUT→最大1分伝播→設定先test→default、2変異/2test・非再送）。実行許可未発行、最新CI/独立評価/実環境・復旧経路確認は未完。実設定変更なし。利用量取得改善・再配備・汎用管理機構なし。

- **#517 正式公開前LINE切替・復旧**：初期32名受入7543719609、旧設定7544076905・旧GAS停止7544336550、方針7544385432・承認7544452085。既存LINE jobのみ、固定V9/既存25catalog/alias/7画像・旧Manager保全、read-only inspect、registration default 1回、復旧は旧Webhook・閉鎖/Cron停止を別個承認・確認後に新default解除と25件限定batch unlink、進捗照会、結果不明非再送。旧URLはhashのみ。実LINE/公開/CF/D1/通知/再配備なし。CI・独立評価・独立保全後に統合、実行は別承認。P2 4853459206：LINE公式仕様上、タブ切替によりbatch succeededでも個別リンク残存可。batch_completed/batch_pending/batch_statusとcandidateLinksVerified:false/reconciliationRequired:trueを分離し、個別リンク解除完了を宣言しない。対象25件のリンク残存は別承認の対象限定照合・復旧、エイリアス削除・無差別解除・自動再送なし。架空タブ競合・全status回帰を追加。未実証：実API、個別リンク全件観測、公開時無料枠/運用開始設定/正式版記録。
- **#517 V9/APAC・初期登録の実績（再実行不要）**：APAC実移行7533155922、V9配備7540213328、実機受入7540328203、初期32名受入7543719609、登録独立照合7542731457、LINE #42成功7545983409。#36〜39版/設定照合・全DB差分・登録アンカー・旧V8/ENAM保持を実証。#21〜38の失敗・消費済permit・旧readbackは再利用不可。復旧・移行の全記録（#38/#37/#35/#34、GEN70/69/68/67）は[変更前mainの固定索引](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/a95228cdb19203960d74bd647381920b047dea52/docs/ACTIVE_TASK.md)で保存済み。旧DBへの無条件切戻し禁止。現在の公開・LINE切替・利用量未取得条件は上記最新承認参照。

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
