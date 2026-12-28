# #1267 GEN6 — 通常報酬の限定精算準備（2026-12-28 JST）

## 根拠・承認
- [実測 #9](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52222914668) V30 固定・SELECT1・rowsRead21893/rowsWritten0。48名中 18名が通常 source 差分のみ。旧5回ボーナス不整合・未知源泉・正規会計確定証跡欠落/重複・その他 0。以前の3回差額3枚は通過1名分に限る。18名分の方向・枚数は未測定。
- [実ソース照合・方針](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8139033802)、[13:25 PO承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8139068399)：実装・架空試験・CI・独立品質評価1回まで。**main統合、検証/本番配備、実DB読取・書込・付与は別承認。** #9 permit消費済、再利用不可。

## 実装候補
- 既存の `mySmashRewardPending` / `settleMySmashRewards` の同一 source-based CTE（practice/duty/shuttle/visitor、正規確定/削除、会計・対象資格）を再利用。対応していない source・会計証跡・旧ボーナス・非整数/異常な source net を拒否。1人40 source、全補正1000 journal行、通常は既存の ±3/±2 のみ、旧5回ボーナスは補正後の正味練習数から更新（最大絶対24）。既存受領証/台帳を改変しない。
- 本番**読み取りのみ**新規 workflow `production-practice-reward-recovery-preview-once.yml` は固定V30（#83）、既存 production metadata/owner/Environment/REST/排他/無料枠/単回POST SELECT の transport をそのまま再利用。専用種別 `zs-prod-practice-reward-recovery-preview-permit-v1`、開発承認記録8139068399、新規本人permit/dispatch/Environment承認で初めて読取可。旧診断permitは受け付けない。実行前にDotで別承認を確認し、対象と期限を固定する。
- 集計は対象人数、源泉別通常補正の追加・取消合計/件数、旧5回ボーナス補正の追加・取消合計/件数、補正後負残高人数、補正後3回差額予測（人数/総枚数/最大枚数）。個別名・ID・日程・個人値を出力しない。SQL内一時JSONのみ。3回切替・実付与は行わない。
- 書込候補 `correctionPlan` は実行経路を持たない。別途承認後の実行候補は、独立評価済みの固定本番版・本人許可・最新プレビュー・HMACを用いた許可固有の復旧操作ID・排他/無料枠を条件とする。**現時点ではネットワーク接続・CLI・書込workflowなし。** 原子的D1 batchの1)同一集計再評価と旧式・異常・再利用拒否、2)同一before-imageで通常明細と旧式ボーナスを追加journalのみで反映、3)総書込み件数照合、4)再集計で旧式全件整合、対象/除外/将来差額一致を強制。結果不明時は再送しない。実行前に集計を本人に提示し、取消・負残高影響も明示する。補正後の3回式差額は改めて厳密に照合し、既存 #1268 migration writer／互換復旧版を再利用する。
- 00:00 JST通常自動補正、通常本人精算・確定/削除時精算は変更しない。日次補正は直近2日・正数のみのため過去の全件一致は保証しない。会計、利用者情報、カード、LINE、アプリ本体のコード/設定不変。適合しない源泉は推測で変更しない。

## オフライン試験
- SQLite実DDL：通常の両符号・旧5回の閾値をまたぐ増減、除外対象不変、通常精算との源泉別net/残高同値、過去journal全件不変、全件原子、同じ許可/計画の再実行拒否、集計変化・対象環境誤り・正規証跡欠落/重複・未知源泉・異常netでロールバック、40/41境界、100/101人境界、厳密な出力形状。架空例の補正 +17/-3、旧ボーナス +3/-3、3回差額9枚は**架空値**。
- 既存本番 mock transport で新旧permit分離、固定V30 target/version/DB/4既存フラグ、quota、REST、通信不明/不正集計/rowsWritten>0/読取上限、SELECT1のみ、書込経路未接続を検証。実D1の消費量・実補正結果は未測定。CI・独立評価はGitHub PRを参照。

### 13:44 JST 独立レビュー是正
固定HEAD 2fb2486… はCI 4/4合格、独立評価 P2 1件（summary 8139307598 / 指摘 5070411101）：visitor source の先頭練習IDが正規でも、3要素JSON等の非正規形が補正可能になっていた。既存 source CTE はそのまま、事前集計・原子的batch共通の source 差分検査で厳密な2要素JSON配列・両方非空文字列・SQLite json_array の完全一致を必須とした。形式不正8種、同じ人数/金額/件数での事前取得後の不正化、原子的guard拒否/台帳不変、正規2要素旧visitor sourceの通常取消を架空SQLiteで再現・回帰。いずれも実DB操作なし。修正版CI・再独立評価の結果はPRに記録する。

## GEN7 — 実行経路の限定整備（14:32 JST 承認）
- #1275 の独立再評価指摘0、CI4/4、診断専用統合 main 25e9114693a4652ef5848f2860b9710c25ecf751。 [単回読取 #3](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52231800354) の確定記録 [8140317648](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8140317648)：V30、48名/18名通常差分・22源泉 +64 枚、取消0、旧5回bonus差0、負残高0、他原因0。通常補正後3回式の予測 +15枚/5名、最大3。SELECT1、36,219 rowsRead/0 rowsWritten。前回の書込候補「未接続」の記載はGEN6時点。
- [PO実装承認8140352725](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1267#issuecomment-8140352725)。別の手動 workflow `production-practice-reward-recovery-execute-once.yml` は既存固定V30・本番Environment・owner/attempt1・main/実行番号/専用種別/未編集期限付きpermit・REST/無料枠/共有排他を流用し、固定成功preview run/記録の出所も照合する。**実行は未承認**。統合後も本人による別承認記録（「通常チケット64枚の本番限定補正を承認する」、previewRun52231800354、revision固定）と新本人permit、dispatch、Environment承認が揃う場合のみ。旧read許可・開発承認だけ・新規任意集計・実行番号の再利用不可。
- 実際の対象V30で固定集計全項目を同一 atomic D1 batch 内で再評価し、変化があれば全体を拒否する。22行の正数のみのjournal追加、直後件数照合、補正後全対象の旧式正常・15枚予測一致を4 statement / 1 POSTで強制。HMAC復旧操作IDは固定preview run・記録・SHA・集計に結び、同previewで新許可が発行されても重複を防止。既存journalや会計、ユーザー情報、アプリ、LINE、3回式切替には変更なし。個別値は出さない。失敗/結果不明時は再送禁止。通常ユーザー画面の本人精算や日次正数処理は変更しない。集計が変化していれば実行せず新方針と承認を検討する。
- 三つの既存500,000行読み取り相当を保守的上限1,500,000、物理書込上限1,000（論理追加22固定、索引計上含む）として、最新実測・50,000 read/2,000 write reserveを送信前に確認し、応答でも上限と厳密なガード結果を照合。個数は本番予測や架空D1消費実測ではない。既存rate・version・target・authの送信前後照合、INTENT後不明は非再送。
- 回帰：48名の架空SQLiteで**同一集計を再現する架空データのみ**、18名22件64枚/後15枚、旧台帳保全、本人精算とのnet同値、並行済み精算/参加状況変化の原子的拒否、同計画の二重実行拒否。固定経路のmock: 旧許可/別実行承認欠落/異なるrevision/改変/preview失敗/合計違い/未許可seed/無料枠/対象変更/通信不明・部分応答/guard不合格/物理行上限拒否、exact batch 1、read経路はSELECTのまま。成功・不明を区別し、再読取も行わない。
