# D1 第124工程：新規完全独立Worker/D1 nativeの承認Aと手動ゲート・初期設定

2026/11/23。ユーザー承認：第123結果確認後、**A：新規・完全独立・破棄可能な架空Cloudflare Worker/D1に限定した実native検証**。既存2実D1、業務Worker/GAS/LINE/LIFF、実本人/管理者/実残高/本番変更禁止。[Issue #514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514)、第123最終引継ぎ§312、旧Sheets/Form非移行、47 API `GAS_ONLY`。第95〜99の終了済みfixture・Token/Secretsを**再使用も再稼働もしない**。

## 1. 今回の新規資源と隔離対象

| 区分 | 固定名・許容範囲 |
| --- | --- |
| 新規Worker | `zenryoku-smash-p124-native-isolated-stage` **この1件のみ**。Cloudflare標準Hello Worldでユーザーが空Workerとして事前作成 |
| 新規D1 | 実行毎のGitHub run-ID専用 `zenryoku-smash-p124-<RUN_ID>-native` と `...-restore` の**新規2件のみ**。作成UUIDと名前を照合し、成功時は両件削除 |
| 新規Worker権限 | **Individual Workers / Specified Workers** の対象Worker1件だけに、短期の**Admin**（検証後に新Worker自身を削除するため）。他Workerや全WorkerのAdmin/Editor不可 |
| 新規GitHub Secret | `d1-staging` Environment Secret：`D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN`。新Tokenの値をここだけに入力 |
| 新規GitHub Variables | `D1_PHASE124_PREFLIGHT_ENABLED=true`、`D1_PHASE124_ROUTES_CONFIRMED_EMPTY=false`、`D1_PHASE124_NATIVE_ENABLED=false`（初期状態）。既存変数上書きなし |
| 既存D1接続資格情報 | 既存 `D1_STAGE_ACCOUNT_ID`/ `D1_STAGE_DATABASE_ID`/ `D1_STAGE_API_TOKEN` は**読み取りと新規run-ID D1操作の境界判定に限定**。値を変更・チャット貼付しない |

## 2. ユーザー初回操作（最初にPR CI/main成功を確認してから）

1. [Cloudflare Dashboard](https://dash.cloudflare.com/)の**対象アカウント** → **Workers & Pages → Create application / Create Worker**で新規Worker `zenryoku-smash-p124-native-isolated-stage` を**Hello World初期コードのまま**作成しDeploy。既存Worker、以前の`zenryoku-smash-p94-...`等を改名・復活させない。GitHub連携、D1/その他bindings、Secrets、Cron、Routes、Custom Domains、Triggerは付けない。同名が先に存在すれば**編集せず停止して報告**。
2. 作成したWorkerの**Settings → Domains & Routes、Bindings、Triggers、Variables/Secrets**を開き、**新規Workerだけ**についてCustom Domains/Routes=0、D1/全Binding=0、Cron=0、Secrets=0を確認する。通常の標準`workers.dev` URL自体は問題ない。他のWorker/既存データは見たり変更したりしない。
3. Cloudflare → **Account API Tokens / My Profile → API Tokens → Create Token**。名前例 `zenryoku-p124-single-worker-short-lived`。権限 `Individual Workers` → `Specified Workers` → `zenryoku-smash-p124-native-isolated-stage` 1件のみ → `Admin`。Worker全体AdminやD1権限を**この新Tokenへ追加しない**。この指定選択肢が見当たらなければ広い権限で代替せず報告。既存Tokenの再有効化禁止。
4. [GitHub Environment一覧](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments) → `d1-staging` → **Environment secrets → Add secret**。`Name=D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN`、`Secret=新Tokenそのもの`を設定して保存（画面内だけに入力）。既存Secret/Tokenを更新・削除しない。
5. 同じEnvironmentの**Variables**で `D1_PHASE124_PREFLIGHT_ENABLED` に `true`、`D1_PHASE124_ROUTES_CONFIRMED_EMPTY` に **`false`**、`D1_PHASE124_NATIVE_ENABLED` に **`false`** を登録する。まずはGET専用事前検査だけ許す。まだ実nativeは起動させない。
6. [専用GitHub Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/d1-phase124-new-isolated-native.yml) → **Run workflow** → Branch `main` → mode `preflight` → **Run workflow** を1回だけ押す。`phase124-offline-only`と`phase124-new-cloudflare-only`が成功し、`P124_READ_ONLY_PREFLIGHT_PASS`・`safeToDeploy:false`が表示されることを確認。**これは実D1試験ではない**。
7. 次に「新Worker作成済み／Routes・Custom Domains=0、Bindings/Cron/Secrets=0／専用Secretと3 Variables設定済み／preflight Action結果（successまたは失敗stageのみ）」を報告。**Tokenの値、原本ID、LINE ID、秘密値の入った画面画像は送らない**。

> 初期設定後、ChatGPTは実装CI・Userのread-only報告を再確認してから、`D1_PHASE124_ROUTES_CONFIRMED_EMPTY=true` と `D1_PHASE124_NATIVE_ENABLED=true` への変更が必要か案内する。実nativeの実行は[同専用Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/d1-phase124-new-isolated-native.yml)の mode `native` を**手動で起動した場合だけ**。本人・実会計・他環境の認証情報は求めない。

## 3. 読取専用・実nativeの厳格な停止条件

- PR/push時の新[Workflow](../.github/workflows/d1-phase124-new-isolated-native.yml)は**オフラインのみ**。実Cloudflare jobは `workflow_dispatch`+mainでしか起動しない。新GET preflightは別Secretのtokenと`D1_PHASE124_PREFLIGHT_ENABLED=true`、固定repo/ref/event/account/run-ID、1件のHello World source・Bindings0・Cron0・Secrets0を確認。未知source/権限不足/HTTP403は安全停止。preflightが成功しても`safeToDeploy:false`（管理画面のRoutes/Custom Domains=0はGET 4 APIだけでは証明できない）。
- 実nativeの追加ゲート：`P124_MODE=native`、`D1_PHASE124_NATIVE_ENABLED=true`、`D1_PHASE124_ROUTES_CONFIRMED_EMPTY=true`（**ユーザーの管理画面目視証言でありAPIの独立証明ではない**）、従来の既存D1 credential保持。どれか未充足ならCloudflare操作せずNo-Go。
- [新専用runner](../scripts/d1-phase124-isolated-native-runner.cjs)は作成/削除/SQL対象をrun-ID新D1のUUID・名前に固定。既存2D1はアカウント一覧のREADと**既定のSELECTだけ**で前後同値を照合。元実D1を削除・移行・UPDATEするAPIは許可しない。新Workerは厳格なsource/Binding/Secrets/Cron/版を認証してから限定配備し、[架空native Worker](../d1-staging/phase124/isolated-native-worker.mjs)に新DBのみBinding。
- [使い捨て3表SQL](../d1-staging/phase124/synthetic-native-schema.sql)で実`D1DatabaseSession.batch()`の`UPDATE WHERE version=0` + `changes()` CHECK barrier + 監査を、8並列**1成功7拒否**・途中CHECK異常は全rollbackで試験。`withSession("first-primary")`と返却bookmarkによる再読取（存在すれば）を検証。**replica遅延やLINE本番認証を実証したことにはならない**。読み出しは常に`writeAllowed:false,retryAllowed:false`、結果不明で再POSTしない。
- 短期ランダムprobe keyがない外部アクセスは503。業務API/会員/会計/LINE/GAS/ドメイン/Custom Routeは扱わず、今回新規作成したWorkerの`workers.dev` URLにのみ接続。鍵は新Workerの一時変数として検証中のみ存在し、GitHub/ログ/チャットに残さない。
- 成功時は**新Worker削除と公開404×2回を先に確認**し、その後新D1をexport→別の新D1へrestore、3表全行同値照合、所有UUID一致時に新D1×2件削除、元2D1の事前事後不変/残存2件を確認。Worker削除が不明な場合、Bindingが残ったD1を無理に消さずに停止してマニュアル審査。pre-deploy中止で元Hello World Workerが完全に未変更・Binding0ならD1を安全削除してWorkerを残し再試行可能。再実行は**前回の残置資源・token/Routes状態を再確認した新run-IDでのみ**。
- 完了後にCloudflare側の**今回新Tokenだけ**を失効/削除、GitHubの**新Secretと3新Variablesだけ**を削除する。第100工程既に終了したToken/Secretsや既存のD1/GAS/Worker/LINE設定を触らない。

## 4. 独立に実測できないこととNo-Go

- 今回の専用実nativeはPhase121〜123の7表/署名/本人issuer全部を現実のBFFへ配備するものではない。3表の最小原子性とSESSION bookmarkの新D1・新Worker限定のプローブに過ぎない。真正LINE OIDC/HttpOnly Cookie/CSRF/現在ロールの線形化、監査・HMAC不変発行索引、結果不明時の実管理者復旧、実opening円・日付、47 APIの移管、本番は未承認・未実装。
- Cloudflare公式：[Workers限定権限](https://developers.cloudflare.com/workers/authorization/workers/)／[D1 Database batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)／[read replication Sessions](https://developers.cloudflare.com/d1/best-practices/read-replication/)／[Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)。`withSession("first-primary")`とbookmarkは順次整合性であり、全ユーザー一律の線形化保証や応答欠落後の未知コミット確定を直接証明しない。Time Travelの元DBへの復元は**本工程では行わず**、別の新DBへのexport/restoreだけ実施する。
- **PR/offline CI成功・GitHub Pages/既存Worker Buildsを実native成功と報告しない**。実Cloudflare接続成功の根拠は手動Actions jobで実行されたステップと所有UUID/残存0検証を持つ個別ログ。失敗/skipなら安全停止、関係ない本番反映や権限拡大はしない。
