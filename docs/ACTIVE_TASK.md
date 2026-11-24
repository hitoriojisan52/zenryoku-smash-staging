# 現在の開発作業（業務機能完成優先）

更新：2026-11-24。検証用main `0476db9c6fd33054ffa9a6ded97ec8b404dd6395`（[PR #523](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/523) 統合済み、オフラインCI 4/4成功、main Pages配信成功）。**Cloudflare新独立D1の実業務検証とLINE/LIFF実機は未実施**。

## 完了済み
- 第1〜124工程の機能別棚卸しと[完成計画](FEATURE_DELIVERY_PLAN.md)。旧全文は[保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)、履歴は[SESSION_HANDOFF](SESSION_HANDOFF.md)に保持。
- [PR #518](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/518)：計画整理／日程D1読取候補。
- [PR #519](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/519)：真正LINE verify付き日程read候補・管理者日程add／監査・結果不明read-only。
- [PR #520](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/520)：管理者の日程confirmとP収支行・version CAS・監査を同一D1 batchに実装候補。
- [PR #521](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/521)：LINE Bの日程月別・受付前表示候補。**PR #519〜#521はすべてオフラインCI成功・main統合、既存WorkerへのAPI接続・実D1/実機は未実施**。

## 実装済み・実環境結合待ち（機能Issue #517）
- [PR #522](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/522)で25日JST以降翌月末まで（それ以前は当月末まで）の日程を一件ずつ**会計・日程・監査原子化**する`schedule-auto.mjs`、監査guard候補DDL、独立`scheduled()`エントリと実SQL回帰を統合。PRオフラインCI 4/4成功。通常HTTP/LINEからCron呼出し不可・フラグ初期disabled・現47 API不変。**Cron Triggerと新D1の実環境結合は未実施**。
- 次は本人nonce/PKCE・同一origin Session/CSRF/権限失効と、初期管理者／明示opening画面から日程追加・確定を安全に結合する。単独アダプターの架空CIを業務完成と判定しない。

## 未完了
- 新規専用Worker/D1の初回作成・専用GitHub Environment/最小権限Token登録とread-only preflight → 手動の新規D1 schema適用／架空業務Worker native probe。これは**ユーザー初回設定が必要**、まだ実施していない。GitHub側の独立Worker・専用SQLガード・手動Cloudflare Actionsと架空E2E runnerはPR #523で**実装・CI成功・main統合済み**。
- 初期管理者・実本人/LIFF、初期残高実登録、新規D1/Workerでの実業務検証、25日Cron Trigger登録、LINE B Webhook結合、既存画面と会計/参加/試合の実機E2E、GAS比較性能、本番承認。
- [Issue #514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514)は第124の**別用途の独立Cloudflare native検証**として限定承認済みだが、初回Worker/Token/Secret/GET-only preflight設定待ち。その承認を業務用D1/Workerの新規配備へ流用しない。

## 懸念（No-Go／ユーザー承認条件）
- 旧Sheets/フォームからD1へ移送しない。47業務API全`GAS_ONLY`を維持。既存2実D1/Worker/GAS/LINE/LIFF/URL/ID/Secrets・実会員/実金額/本番を無断変更しない。
- 第95〜99退役危険workflow再実行なし。保護PR #42/#96/#100/#102は閉鎖/強制統合せず保持。親Issue [#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)・[#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)・[#419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)・[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)の未完了を保護。

## 作業再開
- **2026/11/24 最新（PR #528統合後の実診断 #15）**：[Actions #15](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45293356511) は `ZS_NATIVE_POSTFAIL_DIAG_PASS`、新D1必要6表・Guard1・Trigger3・業務行0、Worker Binding ZERO、public_health NOT_NATIVE_HEALTH、local bundle PASS、書込なし。Wrangler経由の旧deploy/resumeは退役。D1 SQLを再適用せず、専用Worker限定の公式Script Upload APIへ切替える（1回のPUTにD1/架空フラグ/2 Secretsを含める）。現在はコードとCIの確認段階。main統合・CI成功確認後のみ新mode `recover` を手動1回実施し、`ZS_NATIVE_DIRECT_RECOVERY_PASS` を確認。`probe` は復旧確認後に限定。失敗・結果不明時は再実行せず読取診断。既存環境・47 GAS_ONLY・本番不変更。
- **実resume #13 失敗（2026/11/24）**：[Actions #13](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45291431436) はオフライン成功後に `ZS_INTEGRATION_NO_GO_WRANGLER_deploy_UNCLASSIFIED` で停止。新D1への再SQL/架空データ登録はなし。**新Workerのコードが部分適用された可能性は未確認**。旧deploy・resume・probe・Re-runは禁止。読取専用 `diagnose` を強化して、新Workerの D1 Binding 状態と公開health応答を検証し、正しい復旧経路を選ぶ。Token拡権/既存環境変更なし。[詳細](D1_APP_NATIVE_INTEGRATION_SETUP.md)。
- **実D1診断 #9 成功（2026/11/24）**：[Actions #9](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45289420564) の手動`diagnose`で、専用新D1必要テーブル6・Guard行1・保護トリガー3・業務行0・Worker Bindings ZERO・Workerローカルビルド成功を確認。**SQL適用完了、Workerコード未配信**。専用 `resume` を新設し、既存新D1を読み取り検証後、DB SQL再適用なしで新Workerのみバインド・Secretを設定する。PRのCI・main統合後でなければ実行禁止。旧`deploy`は空DB専用なので再実行禁止。実LINE・実本人・実金額・本番は対象外。
- **2026/11/24 実deploy #7 は部分適用後に停止**：[実行ログ](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45227173052) で ZS_NATIVE_WORKER_SURFACE_PASS 後に ZS_INTEGRATION_NO_GO_WRANGLER_deploy。新D1の6つの候補SQL実行がエラー終了せずWorker upload段階へ進行。**既存新D1は空ではなくなっていると扱い、deploy/preflight/probe/Re-runは全禁止**。D1内部のテーブル・Guard・行数とWorker Bindings、ローカルWorker buildをSELECT/GET/--dry-runに限定した手動 diagnose モードを新設。診断結果が得られるまで実配備の再試行・トークン拡権をしない。[詳細](D1_APP_NATIVE_INTEGRATION_SETUP.md)。
- **PR #525 の修正をmainへ統合済み（2026/11/24）**：新Worker限定GETでCustom Domains=0を確認する経路を追加。Routes/Custom Domainsの一覧GETが権限上不可能な場合に限り、ユーザーが専用WorkerのDomains & Routes画面を確認した**後**の `ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED=true` で限定代替する。Cron/SecretsのAPI GET=0、既存D1と新D1のUUID・空DB・Worker Bindings 0の安全ゲートは継続。**ユーザー画面証跡待ち。フラグ登録およびdeploy再実行はまだ指示しない。**
- **Cloudflare実deploy #5 は安全停止**：[Actions実行](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45223189481) の実ログ ZS_INTEGRATION_NO_GO_CUSTOM_DOMAINS_READ_UNAVAILABLE。Cron/SecretsのGETが通った後、Custom Domains GETで権限/API応答が取得できず、**D1 SQLやWorkerの変更は一切開始していない**。指定Worker限定Tokenを全Workerへ拡権しない。新Workerの Custom Domains/Routes=0 のCloudflareダッシュボード証跡をユーザーが提示し、確認後に専用 Environment Variable ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED=true を追加して手動deployを再開する。Cron/SecretsとDB/Worker所有・空確認はAPI必須、非空のAPI検出は常にNo-Go。
- **PR #524 統合済み（2026/11/24）**：[Cloudflare新Worker 4項目のGET-only検査](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/524)を`preflight/deploy`の先頭に追加。Routes・Custom Domains・Cron・Secretsが全て空なら進行、読取不可/不明/非空ならSQL/Worker更新前に失敗停止。PRオフラインCI成功、既存Worker/D1変更なし。ユーザーから`ZS_APP_NATIVE_ROUTES_EMPTY`と`ZS_APP_NATIVE_DEPLOY_ENABLED`をtrueへ変更済みの報告。**新4項目のCloudflare実チェック自体は未実行**。今後は手動main `deploy` を一回実行（ChatGPTのGitHub連携にworkflow_dispatch起動操作なし）。失敗時は繰り返さずログ確認。上記4項目がAPIで読めなければダッシュボード証拠の確認に切替。ユーザー側SecretやVariablesの再登録は不要。
- **2026/11/24 手動preflight実施を確認**：[GitHub Actions run #2](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45219697867) の `offline-safety` と `manual-new-cloudflare-only` が共に成功。後者の実ログ `ZS_NATIVE_PREFLIGHT_PASS: exact new Worker/D1; empty D1; no writes` を確認。新Worker/D1の名前・D1 UUID・空DB・Worker空bindingをチェック。**まだdeploy/probeは未実施**。ユーザーが`ZS_APP_NATIVE_ROUTES_EMPTY=true`と`ZS_APP_NATIVE_DEPLOY_ENABLED=true`に設定した旨を報告。次の変更PRでは新WorkerのRoutes/Custom Domains/Cron/Secretsを**Cloudflare APIのGETで再検査してから**最初のSQL更新を行う。結果を確認後、手動main `deploy` を一度だけ実行（途中失敗なら再実行せず停止）。
- **次のユーザー操作が必要**：[新規独立環境の設定手順](D1_APP_NATIVE_INTEGRATION_SETUP.md)に従ってCloudflareで固定名の新Worker/D1を各1件作成し、GitHub専用`app-native-integration` Environmentに3 Secrets/5 Variablesを登録。最初は[専用GitHub Actions](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/d1-app-native-integration.yml)の**preflight**のみ手動実行し、成功/失敗ステージを報告。実deploy/probe結果を未確認で成功扱いしない。
- **ユーザー承認済み（2026/11/24）**：Issue #517の実業務用とは区別した、専用名の新Worker `zenryoku-smash-app-native-integration-stage` と新D1 `zenryoku-smash-app-native-integration-stage-d1` の作成・架空データによるネイティブ接続検証。既存2 D1/業務Worker等に触れない。専用の初回設定とGET-only preflightは[手順](D1_APP_NATIVE_INTEGRATION_SETUP.md)参照。Cloudflare資源の作成・接続は現時点で未確認。
- 新実装PRの既存共通CIと該当Node/SQLite回帰を確認。全必須成功時にのみ検証用main統合。実D1/LINE/実機・新業務用Worker/triggerの作成・設定は別途対象・範囲の明示承認後。
