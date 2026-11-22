# 第60工程：現GASの集金・当日補正・支出・収支変更と残高/監査原子性（架空検証のみ）

基準：検証main `4f7b1241cb642df41a2dfbba07055e0cc1df62c5`、2026-11-22、[Issue #326](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/326)、第59工程引継§212。**本資料のSQLはCloudflareへの適用を許可しない。**

## GitHub現行ソースをREAD ONLY照合して保護する条件

`gas-staging/コード.gs`：
- `member_` → `requireDuty_` → `dispatch_` の本人と現在権限確認。`setPayment_`、`changeMoney_`、`mutateLedger_`は既存ScriptLock・operationId・監査経路に乗る。
- `collectionState_`は、開催日が到来・有効な対象収支が存在し未確定・**直前の過去開催日の収支が確定済み**でなければ集金禁止。同日開催は別途日程が有効でも「直前の過去日」判定に従う。
- `setPayment_`：対象有効練習日の出席者だけ。集金記録`expectedVersion`一致・`completed`はboolean。変更前後の差額 × `fee_(category,hours)` を収支`income`に反映。集金行と収支行の更新に先行して確定済残高を確認。未登録集金行の版0→初回版1。
- `fee_`：会員800/学生400/ビジター1000/当番400/シャトル400円を基準に、時間区分2/3/4はそれぞれ6/8,7/8,1倍、100円単位切上げ。
- `changeMoney_`：当日補正は符号付き整数、`income`＝集金済参加費合計＋補正額。支出は負数禁止。双方とも現在収支行版に対してCAS。収支`income`が負数になる候補は`balanceRecalc_`で拒否。
- `mutateLedger_` `add/edit/delete`：追加は`reimbursement`または`other`だけ、明示IDと有効日付/金額/費目。既存のpractice/opening行を通常修正・削除しない。確定済みは変更禁止。遡及立替精算で後の日付に確定済行があれば拒否。`balanceRecalc_`は日付→kind→rowId順に残高を計算し、既に確定済みの行の残高を変える操作は拒否する。
- `participantChange_`、`receiptUpload_`、試合ロックは関連する別業務の制約として維持。**今回の架空モジュールが参加者削除・試合操作・領収書本体保存を実装したと解釈しない。**

## 新しい未適用・架空実装

[fictional_money_mutations.py](../d1-staging/phase60/fictional_money_mutations.py)は、第58`p58_`架空本人/role/sessionと第59`p59_`架空会計に追加して、独立した**新しい一時SQLite FILEのみ**に`p60_practice`、`p60_attendee`、`p60_payment`、`p60_adjustment`、`p60_money_receipt`を生成する。旧20シートのコピーも実D1 migrationも行わない。

- `BEGIN IMMEDIATE`で本人/当番/管理者権限とepoch、元operationId＋actor＋対象＋payload同値、直前開催日確定、対象の出欠/版/金額、確定済残高の不変性を**同一SQLiteの1トランザクション**で照合。収支行・集金行・補正行・監査・受領をCOMMITし、いずれか失敗したらすべてROLLBACK。
- 明示的な同一operationId＋actor＋payload再確認は記録済み結果のみ返し、重複更新しない。自動POST再送や「結果不明＝失敗」と断言する処理を作らない。業務操作IDのactor/内容のすり替えを拒否。
- `recompute_and_protect`は前行残高＋集金額−支出額を再計算し、将来の確定済み行の残金変化を拒否。日付/行区分順・整数安全域を保護し、残高が負になることは**従来どおり必ずしも禁止しない**。
- 今回の台帳研究対象は**金額・行存在・version・role/操作履歴の原子性のみ**。費目名、立替者、領収書の添付、当日参加者更新と試合の全実業務監査・データストレージはまだ完全なモデルではない。名称を格納しない現`p60_`仮モデルを最終業務DBと見なしてはいけない。

## 専用オフラインテスト

[テスト](../tests/check-d1-phase60-money-crossguards-offline.py)と[専用CI](../.github/workflows/d1-phase60-financial-crossguards-offline.yml)で、現GASの文字列から重要分岐を監視。金額と会員は**人工的な値のみ**。

- 同日・前日・未来日、直前未確定や自身確定、欠席/対象外の集金拒否、誤版/偽状態/未登録参加者拒否。
- 会員4時間800円、他の時間区分/カテゴリの切り上げ、支払済→補正負額（最終収入非負）→支出、非負金額/整数チェック。
- 遡及reimbursementと`other`行の確定済残高破壊拒否、対象行add/edit/delete、version競合、practiceの誤削除拒否。
- 監査受領INSERT失敗が集金行・収支行・監査すべてをROLLBACK。
- 8並列の同一IDは**1架空更新/7件読取結果再利用**、別IDの同一旧versionは**1更新/7件拒否**。当番停止/管理者降格した旧sessionは拒否。
- CIには第59〜51工程の架空role/会計/退会と、現47 GAS_ONLY・収支確定順・会員・試合回帰を追加実行。

## 停止条件とユーザー判断

- 旧Sheets/Form→D1データ移送0、既存47 API GAS_ONLY。実Cloudflare D1 migration/Worker/GAS/LIFF/LINE/Pages画面の変更なし。実初期管理者/実opening日付・残高/本番反映は別承認。
- [Issue #318](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/318)：退会時の仮名HMACの追加保存A/Bは未承認。
- [Issue #319](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/319)：一般会員を含むfence意味のA/Bは未承認。架空の`p58_`はユーザー選択を確定しない。
- 本候補を実運用DBに転用する前に、領収書の保存/削除に伴う監査証拠、参加者・試合の状態変化時の原子更新と、全日程の正当性検査を追加設計する。実Cloudflare native D1でのテスト・実LINE・実機・会計実数値は今回未検証。
