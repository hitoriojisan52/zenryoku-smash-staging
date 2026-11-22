# 第45工程後続・固定検証Workerの最小権限セットアップ（ユーザー承認：2026-11-22）

## 目的と承認範囲

個人サークル「全力☆スマッシュ」の正式稼働前の**架空・独立**試験に限り、既存Workerや実データを汚さず、Cloudflare Worker native `D1Database.batch()` の CAS / 一意性 / 監査rollback と D1 export→別新D1復元を検証する。

ユーザー承認は**新規事前作成Worker1件＋そのWorker限定Editor権限の検証用Token**、および独立架空試験の範囲。**実LINE Web認証（OIDC nonce）、実管理者、実残高・日付、旧Google Sheets/Form移送、本番反映や47 APIのD1移管の許可ではない**。既存API 47件は `GAS_ONLY`、元2件のD1と既存Workerは読み取り・保護対象。

## 最小の初回ユーザー操作（秘密値はチャットに貼らない）

1. [Cloudflare Dashboard](https://dash.cloudflare.com/)へログイン → 対象アカウント → **Workers & Pages** → **Create application → Create Worker**（Hello Worldの空の初期Worker）→ Nameに**`zenryoku-smash-p45-native-fixture-stage`**を指定 → **Deploy**。必ず既存Workerではなく**新しい1件**を作る。D1 Binding、Secrets、Routes、Custom Domain、LINE callback、GitHub連携の自動配備は設定しない。既存の専用Workerや業務Workerを改名しない。
2. 同じアカウントの **Manage account → Account API Tokens → Create Token**。名前例 `zenryoku-p45-worker-editor`。Workers権限を **Individual Workers / Specified Workers** とし、作成した **`zenryoku-smash-p45-native-fixture-stage`だけ**を選択。権限は **Editor**（Adminではない）。Worker製品全体スコープのEditor/Admin、既存47API用Worker、Routeや他Workersへの権限を付与しない。表示画面にWorker単位の選択がない場合は**広い権限で代替しない**で報告。
3. [GitHub Environments](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/environments) → **`d1-staging`** → Environment secrets → **Add secret** → Name: **`D1_PHASE45_SCOPED_WORKER_TOKEN`**、Value: 新規Cloudflare token（ここだけに登録）。既存の`D1_PHASE41_WORKER_STAGE_API_TOKEN`や`D1_STAGE_API_TOKEN`は**上書きしない**。
4. 同じEnvironmentの Variables（Environment variables）に **`D1_PHASE45_FIXED_WORKER_ENABLED` = `true`** を設定。既存の`D1_PHASE41_WORKER_DEPLOY_ENABLED`は変更しない。この変数が `true` でなければ remote はスキップ（成功とはみなさない）。すでに設定済みでなければ、コードのmain/CI成功を先に確認してから true にする。
5. Cloudflareの**Workers & Pages一覧**で新規名のWorkerが1件あること、GitHub `d1-staging` で Secret の**名前のみ**、Variable の `true` 表示を確認。「Worker作成済み・Secret名登録済み・Variable=true」とだけ返信。トークン値は絶対に貼らない。Cloudflareの画面構成が異なる場合は表示されている項目名だけ知らせる。

公式: https://developers.cloudflare.com/workers/authorization/workers/ （Worker単位Editorは既存Workerだけ更新可、作成/削除不可）、https://developers.cloudflare.com/changelog/post/2026-09-15-granular-worker-permissions/ 、https://developers.cloudflare.com/learning-paths/workers/get-started/first-worker/ 。

## CI側の安全境界

- `scripts/d1-phase45-isolated-native-bff.cjs` は **GitHub main push + `d1-staging`** でのみremote対象。PRはoffline self-test/回帰だけ。加えて専用の **`D1_PHASE45_FIXED_WORKER_ENABLED=true`**、既存D1 stage資格情報と新 **`D1_PHASE45_SCOPED_WORKER_TOKEN`** がなければremote skip。
- 予めCloudflareに同名Workerが存在し、Sourceが**既定Hello Worldだけ**またはこの検証の固定disabled markerを含み、Secretsが**0件**であることを確認するまで D1作成・Worker deployしない。Cloudflare HTTP403/404または不明なsource/Secretの際はNo-Go。元2 D1の匿名状態をpreflightし、両DBへの書込はコードで拒否。
- Worker更新は **`wrangler deploy` の固定名**だけ。run-IDは新規D1 `zenryoku-smash-p45-<RUN_ID>-native` / `...-restore` に使用し、Worker名には使わない。ワークフローに Worker DELETE API を含めない。
- HTTP fixture は毎回生成する短期ランダム `P45_PROBE_KEY` が必須。LINE OAuth/LIFF/本番/API連携なし、本人/個人情報/実会計なし。native batch 5並列、監査rollback、Cookie/Origin/CSRFの架空HTTP、セッション失効、D1バックアップ/復元は実Cloudflare成功ログでのみ判定。
- 成否にかかわらずWorker sourceを **`d1-staging/phase45/precreated-disabled-worker.mjs`**へ戻し、Worker固有Secretをnull purge、`wrangler secret list`で**0件**、public HTTPSで**503 `fixture_disabled`**を実確認。D1 binding/業務routeを持たないdisabled config。元D1はREAD ONLY事後検査、作成した2一時D1は所有者名/UUID照合後に削除、アカウントDB一覧は元2件に戻す。
- **disabled Worker1件を残すのは正常**（EditorにはWorker削除権限がないため）。このWorkerだけを次回も使う。クリーンアップ失敗・secret残存・元D1差分・ジョブskip・HTTP Cookie manual replay不完全はNo-Go。旧Phase45 REST成功や第41工程native実証とは区別。
- この方法でもCloudflareの未確定のトークン互換性、Wrangler secret更新、Worker source取得に失敗する可能性があり、その場合は数値ステータスと失敗ステージだけを保存し、**権限の無断拡大をしない**。

## まだ未承認・未実証

実LINE nonce/PKCE/subject、LIFF実機top-levelブラウザーCookie、実管理者・実残高、現47 APIの切替、本番と旧Sheets移行は対象外。長期暗号化バックアップ、鍵管理・ローテーション、実障害復元RPO/RTO、スマホISP物理通信断は別判断・別試験。ユーザーにソースコードの手動貼り付けは要求しない。GitHub Actionsの成功/スキップ、Cloudflare native実験、Pages/既存Workers Builds、本番の状態を明確に分ける。
