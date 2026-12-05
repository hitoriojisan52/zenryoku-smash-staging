# GEN97 — 本番標準配備・残存版保持（オフライン候補）
基準 232717bfc7a4755bc0ba0e3a06f958aee3beb754。承認 #517 7428273169 / 7428431833、実証 7430628084、引継ぎ 7431136339。PR929/937を保全し、現行のtransport/target/permission/receipt/LINE/schema/pack/strict quotaを再利用する。既存workflowは変更しない。

## 候補と未完
- 現行の標準uploadForm、対象・route・zone・cron照合、verifyContent、verifyBindings、assertInitializationWindowを利用する新しいstandard transport。残存#2のversion hashと番号、完全なinventory、配備0、閉鎖を直前確認。標準PUT一回で#3を追加配備、旧版を保持し内容・binding・全公開面・100% deploymentを読戻す。同一版のbindingが欠落した場合はGEN95の別公式APIの正証拠のみを許容し、null/不一致は拒否。D1 id/database_idの矛盾を拒否。Secret値は読めないため名前/typeのみ。旧版再構築・削除・再DDL・公開なし。
- 事前準備と残存版の読取を済ませた後でpackの30分窓を開始する。既存25分create/15分publish等を維持。期限の延長、公開承認の省略なし。現行の通常quotaを適用する。旧操作専用NO_DATA例外を転用しない。
- 本候補はtransport/模擬HTTP回帰のみ。既存のprepareClosedDeploymentに標準候補を結線し、実パッケージ生成と既存schema/LINE/receipt/quota callbackを再利用する回帰を追加。実行器・個別permit・実環境preflight adapter（CP111 schema/空業務、LINE本人・receipt、quota、対象、排他、最新main、管理REST上限）との結線、同一版の公開・閉鎖witness、実際の初期化窓開始/失効/回復の一貫検証、独立評価、CI/保全、実行時現物照合と個別承認が残る。未接続の新候補を呼ぶworkflowを作らない。従来の実行器/例外/旧PRは変更しない。
- GEN95成功はbinding0の専用検証のみ。本番の非空D1/ratelimit/Secret bindingとLINE/会計・実利用導線を保証しない。本番実行No-Go。旧47 GAS_ONLY・旧Sheets/Form非移行・実資源/既存版/CP111保護・非再送・共有排他・通常NO_DATA停止・追加費用なしを維持。

自己レビュー1回：既存テストの同名変数を除去、配備時刻の秒精度を既存窓に整合、deployed_on/created_onの型を明示。通常quotaの独立確認、既存preflight実pack生成・準備後窓の回帰追加。

## GEN98 — 本人準備の先行確認・実行器候補（未dispatch）
- 既存createExecutorにstandard-closed-upload候補を接続。確認済みtarget/残存#2 pin、receipt/LINE準備、空Pages、通常D1/Worker quota、既存本番限定2batch schema inspector、標準transport、単回consumeを再利用。旧例外/旧実行器変更なし。RESTは固定60回以内、PUT前同credential明示実測reserve。
- 最新ユーザー指示：即時操作が必要な時間制限付き工程は開始前停止。owner_readyと、次回公開・その次回閉鎖の同target/版/workflow/run番号の別個のpermitを事前照合。30分窓・閉鎖35分以上の許可有効期間を事前確認。今回はpermit発行・実行・初期化窓開始なし。
- 同一標準配備runのHMAC証跡を生成。旧版作成/activationの二run証跡を捏造しない。後段公開・閉鎖証跡読取/実行器、期限失効後の非破壊再開、workflow選択肢は未接続。既存dispatch可能操作は不変。架空SQLite/HTTP回帰、CI・独立保全・独立評価は別判定。

### GEN98 後段接続候補
標準配備の同一run証跡を別型として認証、事前承認済公開/閉鎖record IDをHMACに含め、公開時は予定runと両recordの一致・最新main・同一版/配備/設定・通常quota・本人ready・閉鎖readinessを確認。既存publish/close-route/replace-closedを再利用し、標準inventory(#2/#3)と既存15分残条件を結線。閉鎖は期限後にも可能。手動専用workflowに標準候補を追加するがDraft未統合のため本番で起動不可。実行permitを発行しない。期限切れ後の新規初期化窓開始は再承認/読取照合が別途必要、非破壊復旧の実行器は未完成。旧操作専用NO_DATA例外を標準配備/標準公開へ流用しない。

### 最終自己レビュー（GEN98）
期限失効後の保護閉鎖を妨げないよう、標準配備成功runが元の時間窓内に完了したことを照合した場合に限り、元HMAC証跡の事後記録を保護用replace-closedだけで許容する。公開・再初期化には使えない。閉鎖artifactの標準PUT後、#2/#3保持・新#4・最新100%配備・過去deployment ID保持も明示確認。公式配備一覧の先頭がactive（https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/list/）。Worker版の自動保持期限に注意、独立Drive実ソース保全は別。今回のユーザー追加指示：即時の本人作業が必要な場合は、時間制限付きpermit発行/初期化窓開始より前に停止して準備と操作手順を提示。自動予約起動なし。新規初期化窓の再発行・再配備は別途現物確認と個別承認が必要。

## GEN99 — 時間窓なしの現況確認候補
GEN98までの実装は本番の固定残存版/配備0/通常quota実測を時限mutation permitの実行開始時にしか再確認できなかった。旧read-only preflightはempty Workerを要求するため既存#2に適用不可。本人対応可能の報告と本番変更個別承認は区別する。
新設候補 standard-read-evidence は既存manual Environment/共有排他/最新main/別個の読取permit、既存metadata/standard retained GET検証/空Pages/同一残存版pin/通常quotaに限定。ローカルpackage検査のみ、初期化窓を開始/公開/Worker invokeしない。既存collectInitialQuotaEvidenceでD1/Workerの真正NO_DATAを型別報告し、どちらか欠測時はSQLも行わずblocked（成功runは診断成功のみ、配備許可なし）。両方実測かつ通常reserve成立時だけ既存本番限定2batch/2048read/0write schema/空業務行検査を行う。read-only permit消費不可、mutation不可、readiness ownerフラグ不要、後続の実配備ではfresh同条件を再照合。既存秘密/権限/無料枠ゲート変更なし。実行はまだ未承認・未実施。Cloudflare公式Upload Worker API、deployment list先頭active、global API rate 1200/5minも確認。独立AI起動不可時は自己レビューとCIに限定。

### GEN99 統合範囲の限定
本番現況をまだ取得できない状態で新標準配備を実行可能にしない。既存標準mutation実装とオフライン回帰は保存したまま、manual workflow/chooseの新規追加はstandard-read-evidenceだけに限定する。standard-closed-uploadは選択肢にも実行器選択mapにも存在しないことを回帰確認。現況確認後に必要な改善・個別本番承認を別判断し、標準実行の解禁は別差分とする。既存legacy選択肢/実行条件は変更しない。統合は開発成果・読取経路のみ、Cloudflare/GAS/LINE/DB実操作なし。新しい読取実行にも個別の承認済permitが必要で、自動dispatchしない。

## GEN101 — 承認済み初回限定欠測対策の第1段階
GEN100実行47481753652は対象・残存#2・閉鎖/metadata確認成功、両NO_DATAでSQL0。ユーザー承認 #517 comment7432438681。新規 `standard-initial-read-evidence` は同じ固定対象のconfirmed adapter、単回owner read-only permit、正常部分の70%/reserve、真正NO_DATAのみ、実測なしを数値0扱いせず、同一日/5分以内と既存初回計画予算の確認、既存の固定2batch/2048read/0write、事後の残存版/閉鎖/Pages再確認。管理REST60回上限・同一bootstrapの実測reserveと期限をSQL直前に照合し、不明/超過/失敗は停止する。既存通常standard-read-evidenceは従来のNO_DATA停止を維持。新標準配備のdispatch無効、旧例外・通常ゲート・旧47 GAS_ONLY不変。時限初期化window/Worker invoke/DB書込なし。次は実読取の個別許可、現物結果を受けて標準非公開配備・公開の限定予算経路を完成・検証する。実際の初回配備・公開の許可は別にする。

## GEN102 — run7結果不明の切り分け・予算証明の鮮度改善
実結果run47484034160/job145561420472 #517 7432677328。metadata確認後 INITIAL_SQL_UNKNOWN_NO_RETRY、旧ログはSQL実送信前の管理REST停止とHTTP/通信/応答失敗を区別しない。実送信有無/実読取量/現況未確定、原因断定不可、run7/permit再使用・未知結果再送禁止。本候補では初回限定readだけ、固定Worker一覧GETで対象/閉鎖/完全inventoryと同一bootstrapの明示測定を各固定SQLの直前に確認し、既存60回上限・reserve・時刻・policy整合・同一日・固定body fence・2batch/2048/0write/事後照合を維持。直前測定が欠測ならSQL送信前停止、測定値を0としない。送信前証明・停止・送信意図・HTTP status（許可された数値のみ）を分離し、通信例外や非成功応答では従来同様結果不明/非再送。旧通常経路・旧例外・新標準mutation dispatch無効を維持。これはrun7の実結果を解明したものではない。新規実環境の読取・再確認は不明結果の安全な整理と個別承認に基づく。配備/公開/時限permitなし。#945後段候補は未統合保全、現物確認なしに解禁しない。

## GEN105 — run8 第2固定SQL送信前停止・証明順序改善
実run47489040886/job145577320743 #517 7433398748、batch1 HTTP200/schema検証通過、batch2 reserve確認後precheck stop・未送信。旧run/permit退役、業務空行/事後照合未成立、実第1行数未報告、原因はreset期限経過が有力だが断定不可。#946でGET後のremote owner/最新main/run確認が計測鮮度を失わせ得る。remote proofを最終固定Worker inventory GET直前に完了、同じread-only guardのlocal proof（15秒以内、期限/operation/target/dispatch identityを再検証、remote証明の代替不可）とquotaをGET後・SQL直前に同期検証。既存REST 30秒/reset/残量/60calls/同token/直前1件/2batch/body fence/2048/0write/最新main/事後閉鎖の条件を緩和しない。短いtと実時計経過を再現する回帰、実際に失効なら送信前停止、固定reason、検証済みbatch集計のみを出力。再測定/再送/待機ループなし。通常経路/旧例外/標準mutation dispatch無効維持。#947候補への同順序改善は別途選別・回帰。新規実本番操作/permitなし、実環境読取成功は未証明。

## GEN106 — 現物読取成功・後段候補への順序改善
run47490898528/job145583149713 exact main46e6c128、#517 7433671103、2026/12/05 15:49 JST。第1 396/0・第2 82/0、合計478/0、schema/empty business/retained #2/closed surface事後確認成功、D1 observed/Worker NO_DATA、accountQuotaVerified=false。実配備/公開許可ではない。#947後段候補を#948の成功済reader/guard/証跡/固定body fenceに追従。標準専用のSQL remote proof→直前REST GET→local scope/期限/quota→固定SQL、PUT/PATCHは全remote消費proof・最新main・exact form/body照合後のREST GETと同期local/期限/quota/windowを必須にする。通常経路/旧例外/保護閉鎖/無料枠/60call/2batch/2048/0write/47 GAS_ONLY不変。短いtと時刻進行の後段結合回帰を追加。標準mutation dispatchは引き続き無効、個別本番承認・本人ready前停止。実読取成功を配備成功扱いしない。実環境の追加SQL/配備/公開なし。

## GEN107 — 標準非公開配備の手動入口候補
#517 comment7433775067、基準8e328bb6。GEN106 run9を再実行せず、既存標準実行器を manual workflow の standard-closed-upload に結線。publication_record追加、owner_ready、相互に異なる単回配備/公開/閉鎖の3記録、witness_recordなし、owner/対象main/attempt1/Environment/排他を入口でも確認。実行器の個別permit、予定run順、期限、直前quota/固定SQL/REST/閉鎖照合は不変。出力は既存HMAC証跡の固定キーと型、run/版/期限/許可ID・result一致を検査して非機密項目だけ返す。HMACは既存runnerが生成、後段が実packと照合する。旧経路にpublication_recordを流用不可。回帰候補追加、CI/保全/品質評価/統合は別判定。本番操作/時限permit発行なし。実非公開配備・限定公開・閉鎖・実管理者/残高には別個の承認、本人対応可能性の確認が先。旧47 GAS_ONLY・非移行維持。
