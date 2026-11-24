# 新アプリD1・完全独立実結合（2026/11/24承認） — 初回設定と実検証

2026/11/24のユーザー明示承認範囲：
**新規・独立・空の検証Worker 1件＋D1 1件を用意し、架空の本人・日程・残高のみでCloudflare Worker native D1の更新・読取を検証する**。
既存の2 D1、業務Worker、GAS、LINE、LIFF、URL/ID/Secrets、本番・実本人/管理者/実残高、運用切替、Cron本登録は**対象外**。47業務APIはGAS_ONLY。旧Google Sheets/フォームからの投入はゼロ。

本ページの設定を完了するまでは、GitHubへのコード統合のみ。Cloudflareの新資源・設定が作成された事実は未確認。
[開発中の日程機能](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)／[現在作業](ACTIVE_TASK.md)

## 1. 作る資源（対象名は固定し、既存と混同しない）

| 対象 | 名前/制限 |
| --- | --- |
| 新規Worker | **zenryoku-smash-app-native-integration-stage** — Hello World 1件、他のWorkerと別。既存Workerの改名/複製/設定変更をしない |
| 新規D1 | **zenryoku-smash-app-native-integration-stage-d1** — 新規・空1件のみ。既存D1を複製・export/importしない |
| 新GitHub Environment | **app-native-integration** — 既存\`d1-staging\` EnvironmentのTokenやVariableを流用/書き換えない |
| Worker binding | **APP_NATIVE_DB** に上記**新規D1のUUIDだけ**を結合。GitHub手動\`deploy\`実行時に追加 |
| Workerコード | \`d1-staging/app-native-integration/worker.mjs\` — ハードコードされた架空subject・架空1000円・架空会場のみ。署名済み実LINE利用不可 |
| 動作入口 | \`/__zs-native/health\` と**専用Secret認証必須**の \`setup/list/add/confirm/lookup-add/lookup-confirm\`。Cron・通常業務APIなし |
| 現行システム | 変更しない。既存47 API全\`GAS_ONLY\` |

既存Worker/D1の権限やルートを侵さないため、**まずユーザーが2件の新規資源を作成し、それぞれ専用Tokenを発行**する。チャット/Issue/PRへのToken・初期金額・実LINE ID貼付は禁止。

## 2. 初回ユーザー操作（必要理由・手順・確認）

### A. Cloudflareで2件を新規作成する

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) の今まで使っている対象アカウントを開き、**Workers & Pages → Create → Worker**で、上記の**固定Worker名**を入力。標準の **Hello World** をそのまま **Deploy**。**既存\`zenryoku-smash-staging-api\`は触らない**。もし同名が既にあれば編集・上書きせず報告。
2. 作成した**新Workerのみ**を開き、**Settings → Domains & Routes / Bindings / Triggers / Variables and Secrets** を確認。**Custom Domains=0、Routes=0、Bindings=0、Cron=0、Secrets=0** が必要。自動作成される\`workers.dev\`のURLは許容。ここではBindingsとCronを追加しない。
3. **Storage & databases → D1 SQL Database → Create database**から**新規・空**のD1を上記固定名で1件作成。既存の\`zenryoku-smash-staging-d1\`などを選択しない。
4. D1詳細画面の **Database ID (UUID)**、Cloudflareアカウント概要の **Account ID** を確認（どちらもGitHub Variableとして入力する値）。これらをチャットに送信する必要はない。既存2 D1のUUIDとは絶対に異なることを確認。

### B. 新しいAPI Tokenを用意する

[Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens)で既存Tokenを更新/再利用せず、**新しく別々に2件**作成する。

- **Worker用Token：** 新Worker \`zenryoku-smash-app-native-integration-stage\` **1件だけ**の **Individual Workers / Specified Workers / Editor（デプロイ・Secret設定可能な権限）**。別Worker・全WorkersへのEditor/Adminを付けない。特定Workerへの権限選択が使えない場合は、広い権限で代替せず報告。
- **D1用Token：** 対象のCloudflareアカウントだけに制限した**D1 Edit**（新規D1のSQL適用に必要）。CloudflareのD1権限はアカウント範囲になる場合があるため、GitHub実行側は名前・UUIDの完全一致と**新規空DB**をチェックしてからSQLを適用する。必要最小限の有効期限にする。Cloudflare UIに権限が見当たらなければ報告。

専用の**probe token**も1件、43文字以上の**ランダムな英数字・\`-\`・\`_\`のみ**で生成する（パスワード管理アプリ等の乱数生成機能を利用）。この値はGitHub Secretにだけ設定し、LINE/既存Cloudflare Secretを流用しない。Worker内部の監査用HMACキーはデプロイ時にこの値から用途分離して自動生成する。

### C. GitHubに専用設定を登録

[GitHub Environment一覧](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments)
→ **New environment** → 名前を **\`app-native-integration\`** → **Configure environment**。

**Environment variables**（\`Add variable\`）：

| 変数名 | 値 |
| --- | --- |
| \`ZS_APP_NATIVE_ACCOUNT_ID\` | 上記Cloudflare **Account ID**（32桁英数字） |
| \`ZS_APP_NATIVE_DB_ID\` | **今回新規に作成したD1のDatabase ID**（UUID） |
| \`ZS_APP_NATIVE_ROUTES_EMPTY\` | **false**（初期値。新WorkerのRoutes等の0件確認後、\`deploy\`前だけ\`true\`） |
| \`ZS_APP_NATIVE_DEPLOY_ENABLED\` | **false**（初期値。GET専用preflight成功を確認後、\`deploy\`前だけ\`true\`） |
| \`ZS_APP_NATIVE_WORKER_ORIGIN\` | 新Workerの**https://...workers.dev** のベースURL（末尾スラッシュなし）。\`probe\`でのみ利用 |

**Environment secrets**（\`Add secret\`）：

| Secret名 | 内容（チャットには貼らない） |
| --- | --- |
| \`ZS_APP_NATIVE_WORKER_TOKEN\` | 上記の専用Worker Editor API Token |
| \`ZS_APP_NATIVE_D1_TOKEN\` | 上記の専用D1 Edit API Token |
| \`ZS_APP_NATIVE_PROBE_TOKEN\` | 新たに生成した専用43文字以上のランダム値 |

保存後も既存の\`d1-staging\`、\`GAS_STAGE_*\`、\`D1_STAGE_*\`、Worker Secretsを変更しない。

## 3. 手動GitHub Actions実行順

[専用Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/d1-app-native-integration.yml) → **Run workflow** → Branch **main** → modeを順番に選択する。

1. **preflight（初回）**：**読取専用**で、指定された新D1の名前とUUID、既存新Workerのメタデータ、D1の空テーブル数を検査する。既存環境には問い合わせない。新資源/SQL/Secretの変更なし。\`ZS_NATIVE_PREFLIGHT_PASS\` を確認。
2. **deploy**：新Workerの Routes=0 / Custom Domains=0 / Cron=0 / Bindings=0 / Secrets=0 を再確認。GH Variables **\`ZS_APP_NATIVE_ROUTES_EMPTY=true\`** と **\`ZS_APP_NATIVE_DEPLOY_ENABLED=true\`** に変更。もう一度専用Actionsで mode **deploy** を手動実行。正確に一致した**新規・空D1**のみに候補SQLを順次適用し、**新Workerだけ**にnative D1 bindingと専用Secretsを反映する。既存Worker/D1へは一切実行しない。
3. **probe**：WorkerのD1接続確認後、専用Actionsで mode **probe** を手動実行。専用Token認証で架空初期管理者・**1000円の架空初期残高**→架空日程add→P行を伴うconfirm→結果のread-only照合→日程再読取を行う。\`ZS_NATIVE_SYNTHETIC_WORKER_D1_PROBE_PASS\` の表示を確認する。**この1000円は架空専用D1以外には投入しない**。

**重要：** \`deploy\`でSQLが途中失敗した場合、D1は一部のテーブルだけ出来ている可能性がある。**再実行しない**。対象D1の名前/UUIDと失敗ステップだけ報告し、読取で状況を確認して安全な復旧方針を決める。\`probe\`で書込後応答不明なら、同じ操作のPOSTを**自動/手動再送しない**。専用read-only lookupを使って確認する。Cronは一切登録せず、25日自動処理は引き続き未稼働。

## 4. この設定後の報告と後続

ユーザーの初回報告は、**「新Worker/D1作成済み／Worker Routes・Custom Domains・Bindings・Cron・Secrets=0件確認／GH新Environmentに3 Secretsと5 Variables保存／preflightの結果（成功か失敗ステージ名）」**で十分。Token、UUID、Account ID、実個人情報を貼らない。

ChatGPTが続けること：失敗時の原因分析とGitHubコード修正、GitHub Actions/Cloudflare実native記録確認、真正LINEのnonce/PKCE/HttpOnly session・権限/初期管理者UIの新実装、既存47 APIとの**承認前GAS_ONLY維持**、実業務結合の検証。現状の承認は**この架空実接続だけ**。本番/実LINE/実管理者/実残高/正式Cron切替は改めて個別承認。

[Cloudflare Wrangler D1 execute](https://developers.cloudflare.com/workers/wrangler/commands/d1/)／[Workers権限](https://developers.cloudflare.com/workers/authorization/workers/)／[GitHub ActionsのWorkerデプロイ](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

### 2026/11/24 改善：新Workerの4項目をActions側で自動GET確認

[preflightの実ログ](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45219697867)では新Worker/D1名、D1 UUID、**空D1と空Bindingsのみ**確認済み。新たに`preflight`と`deploy`の両方へ**対象新Worker限定**のCloudflare GETを追加し、Routes、Custom Domains、Cron Triggers、Secretsが全て0であることを**SQL適用前**に自動検査する。既存2 D1や業務Workerには問い合わせない。

Workerの既存**Individual Workers Editor**で取得できなければ安全停止し、広い権限を要求しない。`ZS_INTEGRATION_NO_GO_*_READ_UNAVAILABLE`、`*_NOT_PROVEN_EMPTY`等のステージだけを報告する。この場合のみ新Workerのダッシュボード画面で該当0件の証拠を確認して別途対処を判断する。GitHubの`ZS_APP_NATIVE_ROUTES_EMPTY=true`は自己申告フラグであり**GETで0件と確認できた証拠の代わりにはしない**。

**GitHub Actionsの`workflow_dispatch`（mode=deploy）の起動そのものは、現在のChatGPT GitHub連携に操作機能がないためユーザーが一度押す必要がある。** Code/PRの統合によるpushから自動デプロイを発動させる変更は禁止。

### 2026/11/24 — 実deploy #5：専用Worker限定権限ではCustom Domains GET不可

[実Actions #5](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45223189481) は ZS_INTEGRATION_NO_GO_CUSTOM_DOMAINS_READ_UNAVAILABLE で停止した。**D1 SQL実行・Worker更新より前の、読取専用4点確認でのNo-Go**。D1のスキーマ/架空業務データはこの実行では変更されていない。

原因候補はCloudflareの**アカウント単位のCustom Domains/Worker scripts一覧API**と、既存**指定Worker 1件のIndividual Workers Editor API Token**の権限範囲不一致。利用中Tokenを全Worker編集可能に拡大しない。

修正した専用runnerは以下の順で安全確認する。
1. **Cron schedules・Secrets**：新Workerに紐付くCloudflare API GETで厳密に0件が必須。APIが失敗／不明なら絶対停止。手動代替不可。
2. **Custom Domains**：既存一覧GETに加え、単一Workerスコープに対応する新しい /workers/workers metadata GETの references.domains で0件を検証。GET不能時のみ手動確認へ。
3. **Routes**：Worker scripts一覧GETで0件を検証。GET不能/レスポンスにroutes情報なしの場合のみ手動確認へ。
4. APIが**非空・ID不一致・不正レスポンスを返した場合は手動チェックで上書き禁止**。

### 手動確認の限定代替（画面証跡＋明示フラグ）

- ユーザーは [Cloudflare Dashboard](https://dash.cloudflare.com/) → **新Worker zenryoku-smash-app-native-integration-stage** → **Settings → Domains & Routes** 画面を開き、**Custom Domains=0、Routes=0** で、workers.dev 標準URL以外のドメイン設定がないことを確認。新Worker名と0件の表示が分かる画面をチャットで提示する。既存Worker/ID/Tokenの画像は不要。
- ChatGPTが画面と今回対象を照合した後に限り、[GitHub Environment](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments) → app-native-integration の Environment variable ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED に **true** を新規登録する。
- 未設定/falseでは、APIが0件を証明できない場合、**引き続きSQL適用前に停止する**。trueでもCron・SecretsのAPI照合とD1新規名/UUID/空DB/Worker空binding検査は省略しない。判明している非空結果も絶対停止。
- 初回画面証跡を得てフラグを登録するまでdeployを再実行しない。実行後のActionsログ ZS_NATIVE_WORKER_SURFACE_PASS に GETまたはMANUALLY_VERIFIED を区別して表示。**No-Goの原因解決前に新API Tokenを作成・拡権しない**。


### 2026/11/24 実deploy #7：新D1の6段階SQL適用後、Worker uploadで停止

[Actions #7](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45227173052) の実ログ：
- ZS_NATIVE_WORKER_SURFACE_PASS: cron/secrets GET; domains=MANUALLY_VERIFIED,routes=MANUALLY_VERIFIED。
- その後 ZS_INTEGRATION_NO_GO_WRANGLER_deploy。既存runnerはSQL 6ファイルを wrangler d1 execute --remote で逐次実行し、エラーがあれば即時停止するため、**6ファイルのコマンドがエラー終了しなかったこと**は確認できる。ただし実D1内の各テーブル／トリガー／レコードおよびWorkerの実配信状態は未照合。架空の初期管理者・1000円・日程のPOSTは**未実施**。
- Wrangler deploy のstderrは元runnerが機密保護のため抑止しており、失敗の真因は未確定。Cloudflare Worker単体Editor Tokenとダッシュボード初回配備に関連する既知の [Wrangler issue #16390](https://github.com/cloudflare/workers-sdk/issues/16390) は類似事例だが、今回の原因と断定しない。Token権限を広げたり、既存D1/Workerへ操作するのは禁止。

**重要**：新D1はすでに空ではない可能性が非常に高い。この状態で旧 deploy、preflight、probe、Actionsの Re-run jobs は**実行しない**。途中失敗後にSchemaファイルを再適用するとCREATE TABLEやALTER TABLEが衝突する。新D1を削除・リセットする必要もない。

専用の mode=diagnose を追加する。mainの **手動workflow_dispatch** のみ、次を行う：
1. Cloudflare APIのGETだけで今回の固定新D1のname/UUIDと固定新Workerのsettings/Bindingsを読む。
2. 固定新D1にだけSQL **SELECT** を行い、必要な6テーブル、専用ガード行1、監査・版保護の主な3トリガー、業務データ行0を検証する。実データ内容・Secretsは取得しない。
3. wrangler deploy --dry-run による**ローカルビルドのみ**（実Workerへのアップロードなし）。
4. 診断状態を ZS_NATIVE_POSTFAIL_DIAG_PASS 等の機密を含まないカテゴリだけでGitHubログへ出力する。部分適用/不明/データ行ありは停止し、自動再実行・自動修正しない。

この診断が成功しても本物のdeploy成功は意味しない。コードや既存権限を修正するかは診断結果を見て判断し、現有トークンの拡権をデフォルトの解決策にはしない。

### 2026/11/24 — 実D1読取診断 #9 成功／新Workerだけの段階的続行

[実Cloudflare Actions #9](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45289420564) の `diagnose` は、**新D1の必要6テーブル／専用Guard行1／主な保護トリガー3／業務データ行0／Worker Bindings ZERO／ローカルWorker dry-run PASS** を出力。D1には架空初期管理者・残高・日程は未登録。診断はSELECT/GET/ローカルビルドだけで、既存環境・新環境の変更なし。

前回の `deploy` 再実行は**禁止のまま**。新たに専用 `resume` モードを用意する（このモードの手動実行はPRがmainに統合され、オフラインCI成功を確認した後だけ）：

1. 既存新D1のUUIDと名前を再照合し、前記6テーブル・専用Guard行・3トリガー・業務データ0を全て再読取検証。
2. 既存新WorkerのBindings空、Cron/Secrets空、既確認のCustom Domains/Routes空を再検査。設定済み専用Environmentの手動証跡フラグを確認。
3. 固定バージョン `wrangler@4.166.0` でローカル `--dry-run` を通した後、**固定新Workerだけ**へコードと正確な新D1 bindingをアップロード（新D1へのSQL実行／バックアップ復元／削除一切なし）。
4. アップロード成功とD1 bindingのUUID照合後にだけ専用Probe Tokenと監査Secretを新Workerへ格納。成功時 `ZS_NATIVE_RESUME_DEPLOY_PASS`。まだ架空データを作らない。
5. 失敗時はprovider stderrを生ログ掲載せず、権限範囲・metadata・build等のカテゴリを表示する。**Workerが部分配備された可能性があるため、resumeも再実行禁止**。ダッシュボード/GETで現在値を確認してから復旧。

Cloudflareの [workers-sdk #16531](https://github.com/cloudflare/workers-sdk/pull/16531) ではWorker限定Tokenによる関係のないRoutes/Custom Domains読取を避ける修正が2026/11/02に統合済み。固定の `wrangler@4.166.0` にはその後の修正が含まれる。ただし実 #7 の真因がそれかは不明で、権限拡大しない。


### 2026/11/24 — 実resume #13 の失敗と読み取り専用の次の診断

[実Actions #13](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45291431436)：`offline-safety`成功、`resume`の新Worker Cron/Secrets GET・専用ドメイン/Routes手動証拠確認を通過。その後 `ZS_INTEGRATION_NO_GO_WRANGLER_deploy_UNCLASSIFIED` で停止した。

- 新D1へのSQL再適用・初期管理者登録・残高操作は**なし**。ただしWorkerのアップロードが部分的に成功していたかはログだけで確定できない。専用Secretsの更新処理はWrangler成功後なので**未実行**。
- `resume`/`deploy`/`probe`/`Re-run jobs` の実行は禁止。Cloudflare権限を広げず、旧Worker・旧D1には触れない。
- 既存 `diagnose` を拡張。固定新WorkerのBindingsの状態を `ZERO` / `EXPECTED_D1_ONLY` / `UNEXPECTED` で識別し、固定のworkers.dev originの `/__zs-native/health` へ**GETのみ**を行い、配信中コードが独立native Workerか旧Hello Worldかを分類する。結果に応じて安全停止し、Secrets・D1/Workerを変更しない。
- `wrangler`失敗の今後の記録は stdout/stderr両方を**限定したエラー分類とホワイトリストのAPIコード**にのみ変換。秘密値・APIレスポンス全文・本番IDは出力しない。今回の未取得の具体原因を推測で成功や確定原因とはしない。
- [Cloudflare Workers SDK #16390](https://github.com/cloudflare/workers-sdk/issues/16390) のような指定Worker Tokenの問題やCloudflare API 10013は類似事例であり、#13の実原因は**未確定**。D1を初期化しない。強いアカウント全Worker権限をデフォルトで要求しない。

**次のユーザー操作**：本変更PRのmain統合とオフラインCI成功を確認した後、[専用GitHub Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/d1-app-native-integration.yml)でBranch `main`、mode `diagnose`を一度だけ手動実行。結果の状態に合わせてGitHub側に復旧案を作成する。再び`resume`を押すことは禁止。


## 2026/11/24 最新：実診断 #15 → Worker限定直接アップロード

**2026/11/24 最新（PR #528統合後の実診断 #15）**：[Actions #15](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45293356511) は `ZS_NATIVE_POSTFAIL_DIAG_PASS`、新D1必要6表・Guard1・Trigger3・業務行0、Worker Binding ZERO、public_health NOT_NATIVE_HEALTH、local bundle PASS、書込なし。Wrangler経由の旧deploy/resumeは退役。D1 SQLを再適用せず、専用Worker限定の公式Script Upload APIへ切替える（1回のPUTにD1/架空フラグ/2 Secretsを含める）。現在はコードとCIの確認段階。main統合・CI成功確認後のみ新mode `recover` を手動1回実施し、`ZS_NATIVE_DIRECT_RECOVERY_PASS` を確認。`probe` は復旧確認後に限定。失敗・結果不明時は再実行せず読取診断。既存環境・47 GAS_ONLY・本番不変更。

公式仕様：[Script Upload API](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/update/)、[multipart metadata](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/)。専用Workerの固定URLへの1回のPUTのみ。事前にD1 UUID・6表・guard・trigger・業務行とsetup stateが空、Worker binding/secret/cron/routes/domainsの空を再照合。ローカルbundleのみWranglerを使用。配備後に設定の4 bindings、2 secret名とpublic healthをGETで照合する。Tokenや変数を変更しない。過去の `preflight/deploy/resume` は現行workflowから除外しrunnerも拒否、Re-runは禁止。手動 `recover` 成功を確認するまで `probe` 不可。probeもDB非空なら事前停止し再送を防止。


## 2026/11/24 最新：#17のアップロード後の公開経路確認

**2026/11/24 最新：実recover #17のアップロード完了・公開healthのみ失敗**：[Actions #17](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45294559867) の停止 `ZS_INTEGRATION_NO_GO_RECOVERY_HEALTH_NOT_VERIFIED` はコードPUT・4 bindings・2 secret名確認後に発生。D1 SQL/業務書込なし。**recover・旧deploy/resume/preflight・Re-runを禁止**。既存配備を保持して workers.dev のGETと公開health GET（HTTP状態のみ）を確認。現行 `probe` は指定Workerの4 bindings/2 secret名、標準workers.dev ENABLED、native health、新D1名UUID/6表・guard/trigger・全業務行/初期化状態0を照合後に限り、既承認の架空業務E2Eを単回実施する。公開設定が無効/不明/health不一致なら書込前に停止。独立Workerの公開設定を自動変更しない。PR CI/main確認後の次ユーザー操作は `probe` 一回のみ。既存環境・47 GAS_ONLY・本番不変更。実業務結合は未実施。
[Cloudflare GET Worker Script Subdomain](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/subdomain/methods/get/) は指定Worker限定Editorでも許可。`ZS_NATIVE_PUBLIC_WITNESS` は `workers_dev=ENABLED/DISABLED/UNKNOWN/UNAVAILABLE`、health分類、HTTPステータスのみ。既存URL/コード/Secretsを更新しない。`probe` は全確認が通れば従来の架空初期管理者/残高/日程E2Eを実施、そうでなければ安全停止。停止後は再実行しない。


## 2026/11/24 完了：独立架空業務E2E #19

2026/11/24 [Actions #19](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45295310935) 実Cloudflare両job success。`ZS_NATIVE_PUBLIC_WITNESS: workers_dev=ENABLED, health=NATIVE_HEALTH_ONLY, http=200`、`ZS_NATIVE_SYNTHETIC_WORKER_D1_PROBE_PASS: setup/add/confirm/lookup/list`。PR #530 main f213e6b0075c3984e63afb7c2beef6d302b09d98・Pages #45295161678 success。架空管理者・1000円・日程とP行／監査を新独立D1で登録済み。既存環境・47 GAS_ONLY・実LINE/本番不変。
本環境は架空検証専用として保持する。初期setupやprobeを再実行しない。現行workflowの書込モードを退役。実LINE本人認証・新規業務DBはこの環境と分離して個別承認。履歴の古い手動操作指示は失効。
