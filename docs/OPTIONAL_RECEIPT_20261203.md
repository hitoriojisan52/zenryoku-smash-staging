# 任意領収書添付 — RECEIPT-OPTIONAL-20261203 GEN2 候補

承認: #838 comment-7370638052。基準 68c989020866865ee26051406f5a242343aa4366（#871 統合済）。#872 の会計復旧有効化・#873 の配備改善は独立。旧記録・既存16 guard・本番・実データ・配備を変更しない。

候補は receipt.mjs の非公開2段階adapter。stageの監査予約・成功証跡は非ロックの別名前空間。GAS V2の単回create、成功した応答と行版・本人・期限に束縛された不透明ticketを返す。attachは一度の通常検証後、既存claim+attach+ledger CASを同一batchに記録。途中で会計を編集でき、旧claimの結果不明復旧は呼ばない。最終DB応答喪失だけは not_confirmed として未添付を偽らない。既存添付と会計金額・残高を維持。新規 stage audit の改変・OR REPLACE 防止の3 triggerは候補定義のみ。

未完: 現行 receipt/upload の新規呼出との競合防止（旧クライアントを含む）、stage audit の管理・保存先孤立ファイル分類、GAS V2永久fence容量、BFF/Worker/端末/各会計UIの接続、旧pending安全分離、監査・配備witness・本番生成物互換、実guard配備計画。新規guardの完全性・異常系・実SQLite/Chromium/CIを確認するまで本候補を公開・有効化しない。通常配備・無料枠・排他・既存会計復旧gateは変更禁止。

追加回帰を既存 check-app-native-receipt.cjs に記載。実行結果は別記録。次は固定版実SQLite試験、指摘修正、上記結線と全導線回帰。実データの終了・ファイル削除・本番は別承認。

## GEN3 API/UI候補
基準 main 57105a6f8cf3838ea16642ef2e54d4f9302d97ac、GEN2のbusiness offline CI 47057673901/job144085031292で追加SQLite PASS。schema2件成功、continuityは索引更新漏れNG→修正。Stage-only明示flagがない限り新経路404、旧動作維持。flag時旧upload拒否、lookup read-only、任意添付の端末journal/自動照合なし。ファイル整形失敗でも会計保存を先行、注意トースト・既存添付保持。実機/有効化なし。旧pending非阻害化・新stage監査/孤立ファイル/永久fence容量・正確なDB guard配備/実環境witness・総合品質は未完。#872の先行会計復旧を上書きしない。

GEN3 CI: continuity/schema成功、business/phase38 は既存生成の一意置換文字列重複でNG（job144089213725/144089213230）。GEN4で新規warning branchのerror処理を構文同値のブロックに変え重複解消。既存変換・安全基準は保持。最新CIは別確認。

GEN4 CI: 3/4 success、業務run47059202287/job144090122664は新2経路の操作履歴棚卸しガードで停止。GEN5は監査分類・準備未添付表示・秘匿回帰・ルート棚卸しを追加。実配備なし。最新CIは別記録。

## GEN6 保護・有効化候補
GEN5 4/4 CI成功（47059731188/31213/31356/31190）。最新main a3fc42f99736e1ceb0b39df25fc64fabd8995fc8 に非競合追従。添付予約の全項目にHMAC seal、ready ticket照合共通化、D1実transaction時刻の期限guard、独立のexact 16+3 trigger・atomic migration plan（実行経路なし）、read-only witnessに準備未確認/未添付/添付済の区別と改竄拒否を追加。旧pending/旧会計journal・既存trigger・GAS/本番維持。永久V2 fence容量は既存probe/createで上限超過時に添付だけ停止、勝手に削除しない。未知ファイルは自動添付/削除/探索禁止、readyのみ証跡に分類。残：先行#872の配備完了・最新main/共有quota/排他、既存配備scriptへの安全な別段階接続・全体witness・実機、旧pendingの個別承認付き終端処理。GEN6はoffline候補。実データ操作なし。

## GEN7 独立指摘の取込
GEN6 CI4/4成功。独立評価 #838 comment-7371371272 / 846f5244の旧Worker locking claim競合・OR REPLACE防止を採用。overlay導入後は旧Workerの別ID新規claimも拒否し、既存claimを変更しない。新規claimは同じbatchの先行terminalと対応ready/有効期限を要求。既存trigger・署名stage/ready witness・exact activation維持。旧版稼働中にoverlayを先に入れると旧upload拒否となるため、drain・配備順序・復旧手順の証明は残。実データ・本番・実DDLなし。追加回帰/CI確認待ち。

## GEN8 配備読取検証・移行手順（候補）
GEN7 CI4/4 (47061002645/02557/02665/02672)。最新main39422c38との変更はquota/索引のみ、先行#872は同一script改修中。基準a3fc42f9を保持して#874へ独立候補保存、統合直前に最新mainと#872の差分照合必須。既存通常配備のexact schema/監査許可分類/署名witness/binding保持/匿名gateへ任意添付overlayを接続。flag/DDL不一致時は通常配備停止。実行workflow・有効化なし。
移行案：#872実有効化・配備成功、共有枠/排他/最新main/回復点→新版flag OFF配備→optional flag ONで旧upload拒否（guard未導入の間は添付だけ停止）→旧receipt/trash pendingゼロをatomic DDLで再確認→exact16+3 guard追加→DB/版/binding/監査/匿名gate/業務readback。途中失敗・結果不明は再送禁止。旧pendingは無断解除せず個別対応。既存GAS永久fence上限で添付だけ停止、実容量未計測・削除なし。残：初回限定実行器、#872競合解消、全導線UX、最新CI・配備・実機。

## GEN9 登録導線のブラウザ検証
GEN8 CI4/4（47062401181/01338/01234/01191）成功。実際の生成UIのform/guard/toast/upload/home eventをChromiumの実DOMで動作させる架空API試験を追加。ヘッダ立替精算・収支追加/修正・領収書だけの差替え・当日支出添付、ファイル未選択/変換失敗/保存失敗/最終応答喪失/旧flag OFF・真の会計失敗/読込失敗、黄色注意と再送防止を確認する。実バックエンドは既存SQLite/transport回帰を再利用。#872未統合、最新main39422c38、共有quota forecast欠測・先行証明未解消。新たな実配備/DDLなし。検証結果はCIで判定。

GEN9初回CI3/4、業務47064157665/job144106731637は追加ブラウザfixtureに実関数updateLedgerAmountValidity_の読込漏れ（header立替ループ通過後のledger submitでReferenceError）。GEN10で生成済み実入力検証関数をfixtureに組み込み再検証。本体変更なし。

GEN10 CI3/4、業務47064577015/job144108172372は架空画面で初期表示のupdateEditorKindを呼ばず、非表示一般収支入力のvalidityが残りaddのフォーム送信が止まった。GEN11で実関数をfixtureに組込み、必須項目と非表示入力の状態も検証。アプリ本体変更なし。GEN9/10ともヘッダの立替精算9ケース完走後に停止。最新CI別記録。先行#872へ最新配備証跡の依存連絡 comment-7371963693。

## GEN12 初回切替実行器（独立候補）
GEN11 CI4/4、job144109229363で生成画面3導線・exact guard/rollback/witness PASS。先行#872 GEN30 CI2/2も成功、未統合。実行器runOptionalActivationは既存stage runnerの検証済adapterのみ利用する候補。main/push/初回/対象channel/origin/既存ordinary scope、先行版証明、共有枠/排他、回復点、既存16+finance3の厳密定義・業務snapshot・旧pendingゼロ→flag単回→旧upload拒否/版確認→atomic DDL単回→exact 3追加・前後照合。結果不明時自動再送なし。実SQLite+架空外部adapterで中断/正常/再実行拒否回帰追加。先行#872の配備実績が未確定のため実workflowからの起動・固定先行run証明・実adapter接続は未実施。実配備・DDL・本番なし。共有予測欠測では起動しない。GEN12 CI別判定。

## GEN13 既存配備adapter接続候補
GEN12 CI4/4、job144114117263 実SQLite単回切替・結果不明非再送・全登録導線Chromium PASS。ユーザー「Githubエラーは無視してください。後続を進めて下さい。」＝エラー調査を本タスクの全工程停止理由にしない。実枠欠測を0扱いする承認ではない。既存stage scriptのrunOptionalReceiptStageでGEN12実行器を既存DB/Worker/bindings/schema/署名witness/Time Travel/実版/匿名gate・正本asset byte照合へ具体接続。既存16+finance3保持、cash含む業務snapshot、旧upload拒否、単一flag PUTとatomic DDLのみ。uploadの他activation混在拒否、surface digest（optional flag以外不変）と架空upload回帰追加。実先行#872未完了のためmainからの呼び出し、固定先行run証明・完全quota admission/workflow結線なし。実行許可は作らない。#872/#745の変更を上書きせず再照合して後続。実環境操作・実データ・本番なし。GEN13 CI未判定。

GEN13初回CI3/4、業務47067624558/job144118593596は追加試験の既存変数digestとの重複によるSyntaxError。GEN14で追加試験の変数名を独立化。本体差分なし、再検証。

## GEN15 先行配備証明の事前実装
GEN14 CI4/4、#872 GEN31 CI2/2成功。独立可能なread-only証明器を実装。#874の実mergeと通常flag OFFの成功Worker（固定run ID/SHA）、後続専用初回activation PRのmerge、main ancestry、同一workflowの厳密な2run区間、実remote job/手順成功を照合。混在marker、再実行、介入run、ページング欠測を拒否。実先行runが存在しないため正本のpinはnull、実起動なし。架空pinは試験専用、実proofには使わない。#872の先行有効化とflag OFF配備後、正当なpinを確定し、既存workflow/main/complete quota admissionに結線する。実配備・実データ・本番なし。最新CI別判定。

## GEN16 実adapterへの証明器直接接続
GEN15 CI4/4成功。runOptionalReceiptStageは呼出側からverifyRolloutを受け取らず、固定pinのverifyOptionalRolloutを内部で実行する。pin未確定では偽の成功callbackを与えても外部通信・quota確認前に停止する実bridge回帰を追加。main/workflow起動と実complete quota admission、実pinは先行実配備後の残工程。安全機構の調査は別担当、変更なし。実環境操作なし、CI別判定。
