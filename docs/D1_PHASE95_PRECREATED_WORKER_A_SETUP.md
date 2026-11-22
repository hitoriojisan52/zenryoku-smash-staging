# 第95工程 — 方式A：新規専用Worker1件＋Individual Workers Admin の安全な初期設定と検査

決定：2026/11/23、ユーザーが第94工程の選択肢 **A** を明示選択。起点 main `b216bbbac6b784e5a2aabdce2b05dc2d887debf4`、追跡 [Issue #426](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/426)／親 [#419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)。**既存Secrets全件の変更や権限の拡大を許可したわけではない。** 許可範囲は、新規専用Worker1件と、そのWorkerだけの新規短期専用TokenをGitHubの**新規専用Secret**に登録する初回設定に限る。

## 1. ユーザーに必要な初回操作（ソースの手動貼り付けは不要）

**まず、この第95工程のPR CI成功・main統合を確認してから実施する。** 現時点ではこちらからCloudflare Worker/TokenまたはGitHub Secretを直接作成する手段がない。秘密値をチャットへ送らない。

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) → アカウント `5817f07a73dbb56011012074ce1b11c5` → **Workers & Pages → Create application / Create Worker**。既存Workerを編集・改名せず、**新規1件だけ**、名前を正確に `zenryoku-smash-p94-native-cron-fixture-stage` と入力し、Cloudflareの標準Hello World初期コードで **Deploy**。GitHub接続、ドメイン、Routes、D1/他Binding、Secrets、Cron Triggersを**追加しない**。もし同名が既にあれば作成/編集をせず、その状況だけ報告。
2. Cloudflare → **Manage Account → Account API Tokens（または My Profile → API Tokens）→ Create Token**。名前例 `zenryoku-p95-individual-admin-temporary`。権限種別を **Individual Workers**、対象を **Specified Workers: zenryoku-smash-p94-native-cron-fixture-stage の1件のみ**、Roleを **Admin** にする。**Workers product全体Admin/Editor、既存Worker、D1書込・その他の権限は付与しない**。UIで「指定Workerのみ」の選択がない場合は、全体Adminで代用せず操作を停止して表示された選択肢だけ報告する。短期利用後はCloudflare側でこの専用Tokenを失効/削除する。Token値はChatGPTに提示しない。
3. [GitHub 検証用Environment](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments) → `d1-staging` → **Environment secrets → Add secret**。Nameに **`D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN`**、Secret欄に直前に作成した**新規Tokenの値**を直接貼り、保存。既存の `D1_STAGE_API_TOKEN` / `D1_PHASE45_SCOPED_WORKER_TOKEN`、未設定 `D1_PHASE93_NEW_WORKER_ADMIN_TOKEN` は**絶対に変更しない**。
4. 同じ `d1-staging` の **Environment variables → Add variable**。Name = **`D1_PHASE95_PREFLIGHT_ENABLED`**、Value = **`true`** で保存。あくまで「GETのみの事前検査」の有効化であり、**実deploy・Cron登録を許可する変数ではない**。既存の他のEnvironment変数を変えない。
5. Cloudflare Worker一覧に**新規名1件のみ**、GitHub側に専用Secretの**名前のみ**と上記variableが`true`で存在することを確認する。**「Worker作成済み／専用Secret登録済み／preflight variable=true」**の3点だけ返信。Tokenの文字列・スクリーンショット内の機密情報は送らない。

公式：[Worker限定ロール](https://developers.cloudflare.com/workers/authorization/workers/)／[Individual Adminで削除可能](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/delete/)／[Worker CronのUTC設定](https://developers.cloudflare.com/workers/configuration/cron-triggers/)。

## 2. 既にGitHubへ実装したread-only検査
- [Phase95専用スクリプト](../scripts/d1-phase95-precreated-worker-readonly.cjs)は **Cloudflare GET 4件だけ**：指定Workerのsource・設定bindings・schedules・secrets。GitHubのrepo/main/push/Account ID/run ID、opt-in/新Tokenが全て一致しない限り**リモートへアクセスしない**。403・404、未知のソース、既存Binding/Secret/Cron、API結果の閲覧不可は全てNo-Go。取得したSourceやSecret値はログ出力しない。
- [CI](../.github/workflows/d1-phase95-individual-admin-gate.yml)はPRでoffline mockと47 GAS_ONLY/会計/退会回帰だけを行う。main pushでも追加の `D1_PHASE95_PREFLIGHT_ENABLED=true` と **新しい専用Secretが存在する場合のみ** Cloudflare GET検査する。**HTTPステータスがCI successでも、remote step skippedは実証に数えない**。
- 今回のREAD ONLY GET成功では、指定Workerの作成者本人性、Routes/Custom Domains、Tokenの厳密なWorker限定・DELETE可否、実D1 native/Cronを証明できない。元2実D1の不変性は第93工程で実証済みだが、今回実検査は未実施。後続の実RunnerでWorker deployment version・Routes/Custom Domainsの別READ ONLY inventoryとallowlist、削除権限、2 run-ID D1所有権を追加してから新Workerにだけ配備する。
- **今回のCIは新Workerを作成も、script/cronを更新も、D1を作成も削除もしない**。事前作成Workerはユーザーがセットアップ完了の返信後に初めて検証対象となる。未実施は未実施と記録。

## 3. 次工程の実Cron/Worker native 接続（ユーザー完了報告後）
1. 新Worker単独・元全WorkerREAD ONLY、元2実D1 READ ONLY、疑義があれば変更せず停止。
2. **この専用Workerのみ**、新run-IDのSYN架空D1だけにD1Database.batch()のSQLを結び付け、UTC Cron `scheduled()`の実発火を監査heartbeatで確認。実HTTP外部APIは503、実LINE/OIDC/Webhook接続0。
3. 監査失敗rollback、日程CAS/収支確定順/25日JST境界、別run-ID D1へのバックアップ/復元照合、Workerと2D1の削除およびcron/bindings/Secrets残存0、元2実D1/既存Worker不変を**各々実API証跡で区別**。実Cronが発火しなければ成功扱いしない。
4. Cloudflare専用Token失効、GitHub専用Secretとpreflight Variableの削除/無効化は後片付けの仕上げ。既存Secret/本番は不変更。実機・本番への反映は別のユーザー承認まで禁止。

### 不変条件
旧Sheets/Form→D1移送0、47業務APIすべてGAS_ONLY、元2 D1/業務Worker/GAS/LINE/LIFF/実会員・管理者・残高/元Secrets・本番の変更0。保護PR #42/#96/#100/#102、Issue #219/#227/#419は維持する。GitHub CI、Cloudflare実Workers、D1、Pages、実LINE/実機・本番の成否を混同しない。
