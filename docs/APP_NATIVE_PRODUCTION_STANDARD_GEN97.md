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

## GEN101 — 初回標準方式専用NO_DATA対策 第1段階
承認 #517 7432425907 / GEN100 run47481753652: retained #2・閉鎖・空Pages・metadata確認成功、両NO_DATA、SQL未実行。新規 `standard-initial-read-evidence` は旧run6の再送ではなく別個の操作/permit。通常 `standard-read-evidence`、legacy例外、通常運用gateを変更しない。真正NO_DATAを別型・同一UTC日・5分鮮度のoperation/target/revision-bound WeakMap proofに限定、計画予算（50k read/2k write/1k Worker requests未満）・隔離/最新main/本人単回guardを再確認、実測のある側は従来reserveを維持。欠測を0扱いしない。既存固定二batch/2048read以内/0write schema/空業務行のみ、実測REST余裕を同tokenで各SQL前に確認。read-only permitでmutation禁止。初期化窓/Worker invoke/配備/公開なし、診断結果は実行承認にならない。候補の非公開標準配備にも別scope proofを結線し、標準mutation dispatchは無効のまま。公開の新規NO_DATA scope/実運用の予算結合・独立評価・本番操作承認は現物読取結果を踏まえて別途完成させる。旧例外/旧run/permit再使用なし。個人情報・費用・権限・旧運用保護維持。

### GEN101 第2段階 — 限定公開候補への結線
新規 proof の `standard-publication` 内部scopeは既存 `publish-initialization` 個別permitのうち標準HMAC証跡/先行成功run/固定残存#2/公開・閉鎖record/閉鎖状態/完全2版inventory/単一100%配備/現行module/binding/設定照合に限定。実測と欠測を別扱い、通常旧公開経路のquota不変。公開前にも限定2batch現物確認・管理REST同token実測・15分残条件・本人ready・保護閉鎖準備。初回read/closed/upload/publishで管理REST最大60/各SQL・単回PUT/PATCH前fresh reserve、policyがある場合数値整合、欠測はゼロでなく停止。初回read後に残存/閉鎖状態を再確認。予算は正規操作計画（5 inspections/各2048、D1 read 35328/write 1152/Worker 226）、実日計・第三者を含む強制上限ではない。閉鎖は期限・quotaから独立、未知結果非再送。標準mutation dispatch未解禁、現物読取成功と別個の本番承認・本人準備後に判断。模擬確認のみで実配備・LINE本人認証成功とは扱わない。
