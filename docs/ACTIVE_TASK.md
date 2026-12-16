# 現在の開発作業（既存標準アプリのD1移行）

- **#1144 権限切替画面再開 GEN1**：[本人承認・範囲](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1144)、基準main `4bf88fbc521671f872dec4479142547c6f52c93b`、専用枝 `task/1144-role-screen`。現行開発者資格/PIN/master・同じ本人ロック/版/期限/監査/所属保護を再利用、LIFF session/CSRF/fresh proofを追加し開始tokenをsession/経路に束縛。LINE従来コマンド維持、画面とLINEの新規開始は旧pendingを置換、別経路確定拒否。BFF候補・固定環境Workerルート/単独LINEリンク・旧画面構造再利用・別SDK close shell・共通CSSを追加。資格拡大なし、secret画面で外部SDK/保存なし。初回業務CIの新規route監査棚卸し不足を監査仕様・固定回帰に追記して是正。単独LINE固定環境・グループ/再配信拒否の架空回帰を追加。最新CI/実生成UI回帰/独立評価/独立保全/配備は未完。旧#999/#1005/本番・権限拡大なし。Draft保持。

[整理直前の固定索引][active-before]に全承認・対象SHA・状態・保護条件・証跡を原文のまま保存。各項目の行番号を手がかりに原記録を参照し、未統合PRと最新Issueの承認・次の操作を照合する。

- **#1140 GEN14 ACK済みV17通常配備再開**：[元#62](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/49697310135) upload ACK後REST reset=0停止、deploy intentなし。[復旧方針承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1140#issuecomment-7756732355)。固定app `bf3bdb4eafad8deccbf20e8d8d374951d386c628` を変更せず、専用branch `task/1140-retained-resume` で既存workflowの `v16_ordinary_resume` 限定経路、元owner/permit/run/job/ACK/停止ログ・完全inventory/全binding/schema/Cron/asset/moduleを再照合、upload0/deploy1、別承認rollback元履歴照合。旧条件（reset=0停止含む）維持、旧permit再使用禁止。CI・独立評価・独立復元後main統合、実本番は別承認。
- **#1140 GEN8以降 本番通常更新契約**：検証済QR修正main `614d0f79ff8f0c1b794ad8d61e9a4c033a9c5c60`、[本人4/4](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1140#issuecomment-7755409964)、[本人開発承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1140#issuecomment-7755541886)。専用branch `task/1140-v16-ordinary-retain`、既存通常本番workflowのowner/環境/排他/実測quota/REST/単回permit/非再送を維持。V16以降の4 benefit flags、2026/12/17 00:00 JST報酬開始、既存DB/schema/3Cron/全binding/資産・秘密を維持しrevisionのみ更新。旧初回V16移行・保持復旧契約不変。別承認切戻しの不変版再照合を追加。本番操作なし。最新CI・独立評価・独立保全・統合を確認してから対象版固定、別途本番承認。
- **#1140 閲覧QR本番環境判定 GEN1**：[障害・本人承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1140)、[専用PR #1141](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1141)、基準main `9b8636d775b95f6866f4a53d77472f4005c69809`。共通runtime-identityの固定origin判定をQR発行で再利用し、環境間・第三者URLを拒否。認証/CSRF/権限/8時間/上限/監査/同一操作ID/秘匿/UI/DB/本番・既存ゲート不変。初回CIで架空日程直接有効化と索引不足を検出し、既存日程確定関数と本索引へ是正。既存本番生成テストで未作成・両環境・再照合・期限/秘匿を回帰、既存BFF回帰も実施。最新CI/独立Codex評価/最終差分独立保全・統合/検証配備前。#1121固定V16/本番操作/実データ非変更。次は最新headの検証・指摘是正・統合可能性照合。

- **#1121 GEN60**：#1139 GEN59全CI 3/3成功、Codex再評価P1 4935818439（source job終了後の遅延有効化）。保持V16専用rollbackのみ、失敗した復旧run/job/元upload/audit/別本人approval・permitに追加の不変owner観測記録IDを固定し、実配備hash・時刻・版・対象・時系列を二重の安定した本番読取で照合。実job終了時刻の改変禁止。既存通常rollback/前進境界/無料枠/非再送不変、遅延時も別本番承認必須。実本番操作なし。最新CI/独立再評価・保全・統合/検証配備を確認するまで未完成。

- **#1121 GEN59**：GEN58 #1139 の固定基準から、旧#60 uploadと新規retained activationの別run証跡を検証する専用rollback契約を追加。既存v16_rollbackの別kind・本人approval/permit・元監査・新run/job/intent/ACKまたは明示失敗・全履歴・両不変版・schema/strict V15 settings・quota/REST/非再送。従来の同一run rollback契約は不変。実行は別承認、実本番未変更。最新CI・独立評価・独立保全・統合/検証配備を確認するまで未完成。

- **#1121 GEN58**：GEN57本人承認 7747178860、監査証跡 7747134809（#60 POST deployment failure HTTP500）、#27 readback 49624731450 で V15 active/V16 retained を確認。main 0a04f5fed6b68b6ad97662bf21c12ffe9a71832c 起点、PR #1139 / task/1121-v16-retained-activation。固定V16を再uploadせず専用の別承認・単回permit・環境・排他・実測quota/reserve・REST・履歴と不変コード/設定/schema照合・境界・非再送を維持する候補。実本番操作は未承認・未実行。CI/独立品質評価、復旧後のV15切戻し経路適合、統合・検証配備が残る。元の#60等の再送禁止は不変。

- **#1121 GEN52**：#25 run49622452740で固定V15稼働・V16保持の暫定観測、33/34一致、唯一共通settingsが非稼働V16の完全集合と一致。GEN51 [診断・限定案](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7746519626)、[本人限定承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7746551691)。#60固定読取専用の純粋検証のみ、両不変版・delta・全履歴・他ゲート一致を条件にV15 active時共通settings V15/V16完全一致を区別、V16 active時はV16必須。混在/欠落/第三版/他不一致拒否。settingsVersion/activeVersion区別、既存後置照合/認可/REST・quota/非再送維持。providerResultFinal=false/schemaRechecked=false/retryAllowed=false/deploymentAllowed=false。実本番変異/SQL/LINE/再配備/切戻しなし。CI/独立評価/保全後統合、別単回本人操作後の読取まで稼働未確定。

- **#1121 GEN47**：#22 run49618927538、offline/認可/実測quota/REST前置/固定V15/V16識別・全GET完了、VERIFY_OBSERVATIONでENTRY_1121_READBACK。稼働版未確定、#60/#19/#22再送禁止。安全判定・API順序/上限・権限は不変、取得済情報の各固定条件を匿名MATCH/MISMATCHに分離し、暫定inventoryと完全合格を明確に区別する候補。設定が非稼働版と一致する場合も合格に変更しない。別単回許可/本人操作確認後のみ読取。承認7745270586、実本番変異/SQL/LINE/再配備/切戻し禁止。

- **#1121 GEN45**：読取専用復旧 #19 run49617425453 failure、offline成功・D1/Worker実測PASS後にUNKNOWN停止。稼働版未確定、#60/#19再送禁止。#1121数字入り固定エラーコードのログ欠落を修正、静的工程名のみ追加（安全判定・API・権限・再送条件不変）。専用PR #1136、既存読取承認7745270586維持。CI/独立評価/独立保全後に統合、実行は別の単回許可・本人操作可否確認後。実本番書込/LINE/SQL/再配備/切戻し禁止。

- **#1121 GEN41**：#60 upload ACK後deploy結果不明、再送禁止（7745245847）。読取専用復旧承認7745270586、専用branch task/1121-v16-result-readback。既存readback限定モードで固定source run/job/owner記録/ログ/稼働V15・V16の履歴・不変コード・bindings・設定/3CronをGET照合、既存quota/REST/Environment/単回/排他維持、SQL0/LINE0/変異0。独立評価/CI/保全後統合、本人操作可否確認まで継続。実稼働未確定。

- **#1121 GEN36**：GEN35 `8ba56194bc7d87e05bd2fb8e836c44bb78d9de25` CI2/2・独立評価0・8/8復元合格。固定V15 #59証跡と上記app SHAを基準に、既存production-normal-closedの排他的選択肢 v16_update/v16_rollback、別kind/構造化本人承認/permit/Environment/旧全権限・quota・REST・排他、別run sourceログからの復旧、匿名sample catalog前提（raw履歴1001件未満、24初期slot、選択可1以上、実画像bytes非取得）を接続する候補。build日時は固定app SHAのcommitter時刻、更新/復帰の専用許可・旧許可拒否を模擬回帰。旧#1091経路保持、実本番操作/permit発行なし。最新版CI/独立評価/保全未完。本番開始境界・実素材未確認・別承認必須。

- **#1121 GEN35**：#1134 c15ca57f のCI2/2成功（49600100248/49600100237）・独立保全7/7復元一致。Codex P2 4933650185：開始境界以降の配備結果が合格し得る。実配備created_on厳密未満を要求し、遅延読戻しと期限後の旧版復帰を保持。既存共有実行sequenceへの明示1121オフライン接続、60秒request窓と固定開始境界、各phase認可・70%/reserve・REST・非再送を維持。架空成功・拒否・未知・期限の回帰を追加。CLI/live権限未接続。d1d268c4 は独立再評価0・source/UI回帰成功、全CI終結待ち。別runで現行版/旧版・履歴・source intent/ACK commitmentsから不変版復帰planを再構築するoffline契約を追加、期限後に実際に切替が起きた場合も通常成功と区別し復帰のみ可能。再upload禁止・別承認必須、実行器のsource run/job/本人承認実照合は後続。最新CI・独立再評価・保全・限定接続は未完。実本番操作なし。

- **#1121 GEN34 V16候補（未統合）**：[本人承認7743231108](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7743231108)、具体案7743123776、GEN32 #16本番匿名読取成功7741497982（39同期記録・7未リンク・Cron6/6、再送禁止）。main `a09fcc915fd044384dc7c36a277610f2a4553067`、実本番V15 b6ea18d1 / #59、production管理ref ff560791維持。専用枝 `task/1121-v16-production-offline`・draft #1134：旧本番生成を不変とし、承認済大会当番/履歴/通知/ランク/称号の新しい限定生成候補、4設定＋revisionの差分、固定JST境界、別module名の実bundle候補と架空回帰。旧実行器は新module拒否。実行器への接続・V15厳密前提・素材前提・独立評価・復帰契約・保全・全CI未完。本番反映/実読取/設定変更は別承認、既存安全条件維持、正式開始日未確定。

- **#1121 GEN29**：v5本人4/4実機合格7740547867、#1091実本番run49239302010 / job151483135118 success 12/14 17:04 JST、実V15 b6ea18d1・14 versions/13 deployments・3Cron・本人合格7692185538（production ref ff560791不変）。旧V14診断の固定前提は陳腐化、#13の停止詳細は未確定。専用枝 `task/1121-entry-inspect-v15` で現行証跡pinのみ更新、旧permit不可。V14→V15の実同期コード/DB/設定変更なし、SQL/Cron/権限/70%/reserve/排他は維持。CI/独立評価/保全・再調査未完。実本番書込/LINE/配備禁止。
- **#1121 GEN27 読取診断**：#13 run49571869493 terminal failure、共用INVENTORYエラーでDB/版一覧を区別できない（実SQL/Cron未実施）。既存固定件数・対象・認可・quota不変、匿名件数/ページ情報・段階別エラーのみ改善。旧permit消費済・再送禁止。候補枝 `task/1121-entry-inspect-inventory`、CI/評価/保全/新規実行未完。v5 #1131 CI4/4、main adb67dc6、検証配備49572551481進行。
- **#1121 GEN26 v5**：本人承認 [7739327144](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7739327144)、本番読取 #13 許可7739351952（本番変異なし）。専用枝 `task/1121-my-smash-v5` の承認済みUI差分：固定%幅、初期全折畳み/遅延取得、次段階1%以上のみ挑戦中、上位/0%/未集計はその他、対戦実績と月別活動入替。既存128称号/権限/集計維持。CI/独立保全/検証配備未完、読取終結前main統合禁止。
- **#1121 一括業務改修 GEN8**：[統括Issue・最新承認・証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121)。GEN7 #1124 main `ed9666f2eaa82cd43d0bca58d6849ea37f687ef0` 検証配備成功 [run49456567516](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/49456567516)、[実機結果](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7723601919) 8/9 OK、履歴確認不可1。GEN8 [本人承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7723597286)：大会出場5枚・当番2枚別、正式開始境界・過去遡及なし、通知新規操作のみ、サンプル既存資産。専用枝 `task/1121-gen8-entry-benefits`：非遡及SQL、通知対象共通化、検証限定の正確な設定群と独立停止/開始境界保全、旧本番生成の制限維持。実フラグ・実LINE送信・実報酬・本番変更なし。CI/独立評価/検証配備は別判定。混在対戦実績候補 `task/1121-mixed-match-activity` は後続、称号・マイ☆スマッシュ残。[独立保全](https://chatgpt.com/space/page_c949deda5af88191bef1abb1b88dd523)。 GEN9 [実機追記](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7724534203)：9項目正常、大会履歴はデータなし未確認。#1125通常検証配備49466030383成功、実通知・実報酬の有効化は別。後続候補は同一専用枝で混在対戦・N/R/SR/UR種類数の読取基盤・称号件数分母修正と回帰。称号全体・正式UI・実有効化は未完。 GEN11：本人v3画面承認7726527934。既存候補#1126に活動記録/月別/対戦集計3カード/通算称号3区分2行/練習履歴の実ソース差分を追加。次回予定・大会履歴・残数の本人限定読取・ページング・既存カレンダー外部連携と生成導線も候補実装。獲得人数と全称号閾値は後続未完。統合・配備不可、既存安全条件維持。初回v3 UI単体候補 f71c7687 CI4/4。本人読取追加2cda1872は業務CIで旧挿入位置fixture不一致、正本HTMLを使う導線試験と旧停止条件を是正、カレンダーfallbackクリック時の再検査追加。実生成Chromiumは後続。 GEN12：8081f735 CI5/5成功、承認済大会参加31称号・現役人数を単一集約SQLで実装、報酬書込不変。その他称号・全現役人数/正式生成ブラウザ・最新CI/独立評価/保全は未完、draft維持。 承認案の対戦/ペア/相手/当番/シャトル/大会当番の名称・閾値を復元し64＋大会31、活動系現役獲得人数の既存条件を再利用した単一集約を実装。対戦の本人異なる相手はHMACキーの集合・部分未確定維持。 活動集約のSQLite行プロトタイプ差をtest側で是正、既存ガチャ/図鑑の現役獲得人数を単一集約SQLで追加。実生成ブラウザ4幅の回帰追加。未確認名称・新図鑑条件・対戦全会員人数は未完、draft維持。 GEN12後続：全承認閾値（通常97＋大会31）候補、NR80半数/全種は40/80、旧固定10/30維持、名称未復元26案はnamePendingで識別（正式承認前統合不可）。対戦3指標の全現役獲得人数・SR/UR実マスタ到達性、最新実生成CI/独立評価/保全未完。 GEN13：本人27名称/図鑑条件承認7727920580を確定、45bf5ed9 CI5/5・実生成320/390/680/920成功確認。対戦現役集約は同一revision一回検証・全会員一括、48練習/2MiB上限超過は未集計として本人ページ処理に戻す（本番実測未確認、長期超過対策は残課題）。最新CI/独立評価/保全/配備未完。 GEN13是正：48練習一括は実session fence込み50SQL上限に抵触し得るため撤回。4練習/要求の本人セッション束縛AES-GCM継続cursor（15分、128現役/1000練習上限）、manifest・現役・出欠・revision変更で拒否、集約完了のみ本人進捗/匿名人数。既存続きボタン・上限明示・無書込。最新CI/独立評価・負荷・独立保全未完。 さらに初回タイトル取得と対戦集約初回を別要求に分離、他の集計を継続要求で再計算しない。BFFの既存本文制限はtitlesのみ16384（cursor16000/厳密body検証）、他経路不変。 SR/UR/LR到達性は既存検証配備witness内の実抽選pool条件と同じSQLで3種の匿名集計値のみ取得（追加SELECT1、既存quota計測/停止維持）。架空SQLiteでadmin.pools同値を検証、実数は配備結果待ち。 独立評価03e08cdf P2 #4926149467：全履歴manifest毎ページの二次読取を是正。初/最終のみ全manifest、途中は4練習keyset+開始時のSHA256ページ指紋(128bit)+現役digest、終了full SHA256。120現役/1000練習上限・16000 cursor維持、fixtureで全読取2回/小4回・処理済頁の変更は最終拒否。再CI/再独立評価/差分保全要。 GEN14：#1126 CI5/5・Codex再評価0・独立保全済、main 625412d9・検証配備49497266920成功7728743524、SR14/UR4/LR2。GEN15：実機9/10 OK・大会出場履歴のみ未確認（7730599384）、v4本人承認7730634267。称号更新を共通見出し右端へ、募集/申請ボタンと生成挿入・準備中表示のみ撤去、履歴/他導線/権限・称号128・実データ不変。専用枝task/1121-my-smash-v4、実生成4幅回帰追加、最新CI/保全/配備未完。
  - GEN17：本人v4報告 [7732010739](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1121#issuecomment-7732010739) 2項目OK（対象配備版未照合）、#1127 CI5/5・main `ee4d45de0bb3fa59106416e2d1dfcbd460140568` 統合、通常検証配備 [49520888938](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/49520888938) 実行中。別枝 `task/1121-entry-benefits-activation`・draft [#1128](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1128)：本人承認済み非遡及条件の初回3binding追加のoffline限定preflight・exact readback・回帰を保存。実行器未結合、実有効化/実通知/報酬/本番/実データ変異なし。先行差分の[独立保全](https://docs.google.com/document/d/1MXWFxqROdnaiZneSz8SwTJDZV5hPhSwXTQ6twK6VvTI) 読戻し一致。次：必要回帰、現行既存実行ゲートを維持した限定結合・実対象人数/開始境界・個別実行承認・独立評価。#731実Cron/7名調査と本番別承認を維持。
  - GEN18：#1128既存候補を継続。初回3bindingの限定実行器・既存Workflow環境変数・実匿名対象数SQL・70%既存ゲート・単回upload・前後全binding/Cron不変検査を結合する候補。実行許可はソース上null（未承認）、通常配備はkeep_bindings、承認済み固定親/件名/有効期間/匿名対象数の別記録がない限り停止。旧許可の流用・実フラグ/実通知/報酬/本番操作なし。新規workflowなし。最新CI・独立評価・差分保全・実行承認未完、draft維持。
  - GEN19：GEN18 CI2/2成功、独立評価でP2 1件（集計SQLのSELECT直後改行が既存queryの厳密なSELECT空白チェックに不適合）。SQL側のみ修正、guard本体無変更、queryを既存module exportへ追加して架空SQLite・subprocess stubで実query/CLI検証（旧改行・末尾セミコロン拒否、正規SQL通過）。実許可null・実配備/実通知/報酬/本番未実施を維持。修正後CI・独立再評価・保全を照合する。
  - GEN20：本人実有効化承認7733397611保存。GEN19 CI2/2・Codex再評価指摘0・独立保全済。固定許可nullの候補を通常配備できるよう、既存ordinary updateの正規read-only witnessに検証限定・初回未有効時のみの匿名5集計を追加。欠測は明示し通常更新は停止させない（実有効化は欠測時停止）。通常配備で匿名対象数確認後に正式開始境界・固定許可を確定。実通知試験・実データ追加・本番変更禁止。新Workflowなし。修正版CI/独立評価後に通常統合。
  - GEN21：#1128 main dd2a06c94f64e7b85a109aec2ef1b27a6add5494、通常検証配備49530763368 / 152495276664 success、20:39:33 JST匿名現役14/管理者4/申請通知ON0/無効ID0/現行申請者1、20:41:20 witness complete。本人個別承認7733397611を根拠に検証のみの初回固定3binding設定差分。実行窓12/15 22:20–23:50 JST（終了排他）、報酬正式開始境界12/16 00:00 JST、以降に開催日終了した適格出場のみ、通知は反映成功後の新規操作のみ。申請通知対象0は個別設定のまま変更しない。実行時同一counts・70%/reserve・親SHA/指定merge件名/attempt1・排他・実表面確認。未確認/期限切れ/結果不明で停止、再送・実送信試験・実データ追加・本番禁止。新規Workflowなし。設定PRのCI/独立評価・保全後のみ通常mergeで固定初回実行。 初回PRのCIでruntime witness単独変更が既存stageのPR/push path対象外と判明したため、依存実行ファイルを両側の対象へ追加し、専用回帰テストはPR側に追加。未起動を合格扱いせず、起動専用変更ではなく今後の実行依存差分に対する既存CI/通常配備経路の欠落を是正。
  - GEN25：GEN22実有効化成功7736902924、GEN23本人8/8実機合格7738002380。本人本番匿名読取専用承認7738622576（本番書込/LINE通信/強制同期/配備禁止）。#731 7738104084のV14診断SQLを既存production-normal-readbackの排他的entry_menu_inspectへ限定接続する候補。固定V14/対象DB/版hash/配備hash/3Cron、同一main/owner/attempt1/保護Environment/時限・実行番号固定permit、70%+reserve、REST保護、匿名SELECT1回/30分Analytics1回、結果不明非再送。旧scope・旧permit不変。CI/独立評価/保全・実行未完。

- **#731 一括本番リリース GEN7（現行）**：[PR #1114](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1114)・[PR #1116](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1116) 統合済。承認アプリ `7147b37f4ad6320e75c633fa38dbf4849846ea18`、#58 実行器 `2337e235dde3ced56a69436fd19f598013e12489`、production 管理ref `ff560791bba6e1bfb81ba0072b078c9dd2845b39` を保持。承認7677862294・7678768896、permit7679140313消費済。#58 [実行](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/49155464246)で本番V14・3 Cronの設定成功、#74 DB・#55/#56 LINE準備維持。V14 hash `918663fb291fe7ee502bb6d0963f5b14022c03bd065e818c8702dbdc7ac24e8f`。#57/#58の再送・再upload禁止。次は#731既存担当が認証済み読取実機（大会管理・当番TODO・会計／領収書）と実Cron・自動同期の未確認項目を照合し、その後に統括がproduction管理整合を既存ゲートで判断。排他・実測70%/reserve・REST・単回認可・実データ保護を維持。#1091、通知／報酬／自動ランク有効化は別。 [成功の一次記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7679277492)・[直前の原文](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/2337e235dde3ced56a69436fd19f598013e12489/docs/ACTIVE_TASK.md#L3)
- **#1091 出場試合数の表示**：[ドラフトPR #1115](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1115)、機能評価済みhead `2dd5da1f83ef3ab4845330ffa677a93957727baf`。統括が最終CI・排他・検証配備を判断。本番対象外。

- **#731 LINE大会帯表示期間**：承認7670119674。main #1113まで反映。CI・検証配備・実機を照合。本番は個別承認。（固定索引 L5）
- **#731 追加4項目**：承認7667905756。main #1112まで反映。追加項目の実機・検証同期証跡を照合。（固定索引 L7）
- **#731 検証LINE募集連動候補**：方針承認7665749062。実LINE登録済みと検証同期有効化を区別。現行実Cron/増分は未確認。（固定索引 L8）
- **#731 LINE V14/V15 検証準備優先**：指示7665583614、REV4承認7630520655。限定の初回設定経路を通常配備から分離。（固定索引 L10）
- **#1104 当番TODO**：承認7666427680。正額のみ緑・領収書の独立読取と検索予算保護。Issueはクローズ済み。旧実機NGと後続判断はIssueで照合。（固定索引 L12）
- **#731 開発者メニュー空白解消**：承認7665274572。現行配置・権限を維持。配備・評価の証跡を照合。（固定索引 L14）
- **#731 個人ランク一括更新**：承認7658719408。既存ランク版・監査を維持。CI/評価/保全/配備はIssue。（固定索引 L15）
- **#731 実機指摘・管理機能整理12項目**：承認7655583246。ドラフト #1102。現行承認・権限・復旧を維持し、検証・本人受入を照合。（固定索引 L16）
- **#731 PDF一本化・資料削除追加改修**：承認7651028870。PDF公開・旧原本の扱いと最新配備を照合。（固定索引 L18）
- **#1094 本番領収書プロトコル不整合・再発防止**：最新方針7651171123。#33再実行禁止。復旧地点の再照合・独立評価・個別承認を先行。（固定索引 L20）
- **#731 REV4 実機指摘追加改修**：承認7646985025。#1096。追加差分のみ実機再受入。既存公開休止を維持。（固定索引 L22）
- **#731 GEN20 検証限定有効化**：承認7622895724。専用枝の検証限定HTTP・公開休止と本番境界を維持。（固定索引 L24）
- **#517/#1078 V13限定復旧（#53）**：承認7616212242。#1090、#53固定版ACKの証跡と最新復旧状態をIssueで照合。旧許可再利用・失敗時再送禁止。（固定索引 L26）
- **#1078 試合形式混在時の参加機会**：7613886559／7615741811。混在時の公平性の実機証跡と受入版を照合。（固定索引 L28）
- **#1078 固定組とシングルスの競合防止**：実機7612946032、承認7613066400。保存競合防止と固定組制約を維持。（固定索引 L30）
- **#1078 固定ペア・トリオ候補の絞り込み**：実機7609921370、承認7609937984。既存固定候補・解除の証跡を参照。（固定索引 L32）
- **#1078 本番V12再報告・空きコート修正**：承認7594941183／7595341651、#1086。成立最大面数と既存操作順維持。（固定索引 L34）
- **#1078 V12 一回限定読取余裕**：承認7593257854。単回#52用の特例を通常実行へ流用しない。（固定索引 L37）
- **#1078/#789 #50 認可停止の最小改善**：停止証跡7591978948。run照合と既存非再送を維持。（固定索引 L40）
- **#1078/#789 通常本番配備の変更前停止復旧**：承認7590404734。#49はD1ゲートで変更前停止。再開時の既存クォータ・単回許可・非再送を維持。（固定索引 L42）
- **#731 大会エントリー再設計**：承認7579937027。REV4の最新承認・検証実績は上記 #731 を優先。（固定索引 L44）
- **#1078 対戦表画面下部見切れ改善**：受入7587915290・承認7587962401。最新レイアウト承認は上記参照。（固定索引 L46）
- **#1078 シングルス設定の配置整列**：承認7585262168。修正後の受入・後続をIssueで照合。（固定索引 L48）
- **#1078 対戦表シングルス混在・公平性 GEN3**：GEN3 固定枝・CI・独立評価の履歴を参照。最新受入は上記。（固定索引 L50）
- **#789 C方式 GEN4・公開通常配備の既存runner結合候補**：#1076 mainへの既存runner接続証跡。通常実行は最新D方式を照合。（固定索引 L52）
- **#789 C方式・通常本番配備AI代理起動**：承認7578413602／7573878012。#1012の候補を固定版参照。（固定索引 L54）
- **#517 #47 V11未配備版復旧**：承認7570638126。#47停止・V11版の状態を照合し、承認済み範囲を厳守。（固定索引 L56）
- **#517 正式リリース後 N/R 初期登録限定有効化**：V10配備・受入7569209331／7569255847。承認7569406329のオフライン候補。本番・初期登録は別承認。（固定索引 L58）
- **#517/#789 公開済み通常本番更新**：承認7567940377、#1072。本番候補は最新承認・対象版を固定。（固定索引 L60）
- **#963 Googleカレンダー連携への一本化**：承認7559805173。#1071の現況と #1069／#1070の既存判断を照合。（固定索引 L62）
- **#517 検証Worker通常配備による復旧**：承認7556488334、#1067。読取証拠・通常復旧ゲートを確認。（固定索引 L64）
- **#517/#1066 検証Worker配備後の読取復旧候補**：#1066の読取復旧証跡。実変異前に元版・排他を照合。（固定索引 L65）
- **#517/#963 V9受入一括検証**：承認7555098152。V9既存受入範囲と別承認タスクを維持。（固定索引 L66）
- **#517 本番N/R初期マスタ不足**：承認7553684252、#1065。初期マスタの確定証跡を照合。（固定索引 L68）
- **#517 V9正式公開後の受入改善**：V9/APAC・初期32名/Cron・公開/LINE切替の証跡。現行承認は最新D方式も照合。（固定索引 L70）
- **#517/#789 初回公開のAI設定経路**：承認7548754815／7549125639、共通方針7548969323。初回経路の証跡を保持。（固定索引 L72）
- **#517 正式公開前LINE切替・復旧**：初期32名受入7543719609。旧GAS停止・LINE切替の証跡を照合。（固定索引 L74）
- **#517 V9/APAC・初期登録の実績（再実行不要）**：APAC実移行7533155922、V9配備7540213328。再実行不要。（固定索引 L75）
- **GEN65 #517/#981 無料枠・本番受入の必要十分化（承認7515230481）**：承認7515230481。実測中心・真正NO_DATAの経路限定・既存停止条件維持。（固定索引 L77）
- **本番移行 #517（GEN63/64実績）**：main 44406cde (#1041)、production bedbc67。固定本番版・個別承認を照合。（固定索引 L79）
- **欠測復旧 #981/#745**：GEN65方針。観測の詳細は継続ポリシーと固定履歴を参照。（固定索引 L80）

- **詳細な固定履歴（旧索引の全内容）**：[GEN62統合済 mainのACTIVE_TASK](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/44406cde7395c996e7df5db1b834a913c26c6b8f/docs/ACTIVE_TASK.md)。GEN62以前の全行、D方式GEN1〜38、旧PROD-RESUME/WORKFLOW-QUOTA-RECOVERYの完了・未統合/停止・基準SHA・承認・証跡をここから復元できる。履歴の状態を現在地と扱わない。タスク名と関連語句は下記索引および固定版で検索する。

- **#914 小規模A試行**：補足文言のみ。専用 [#1120](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/1120) で検証。#1091との排他、本番個別承認を維持。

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

[active-before]: https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/2337e235dde3ced56a69436fd19f598013e12489/docs/ACTIVE_TASK.md
