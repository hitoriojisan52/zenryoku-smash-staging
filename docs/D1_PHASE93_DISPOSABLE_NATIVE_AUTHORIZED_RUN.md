# 第93工程：承認済みの完全独立・破棄可能な架空Worker/D1実接続検証 — 実行・停止記録

2026/11/23ユーザー直接承認：「**新規の独立・破棄可能な検証用WorkerとD1に限り**、架空データによるCron・排他・原子性・バックアップ・復旧・後片付けの実接続検証を承認する。**既存2 D1、業務Worker/GAS、LINE/LIFF、実会員・実管理者・実残高、Secrets、本番の変更、旧Sheets移行、47 API切替は禁止**」。

基準GitHub main：`2d4fe768ca076270438561bd4040a2a9f29dd510`。追跡：[Issue #419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)、[第91業務確定仕様](D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md)、[第92架空controller](D1_PHASE92_SCHEDULE_CRON_CONTROLLER_NO_GO.md)。

## 1. 既存の権限を再利用できる範囲と実施の境界

過去の第45/53工程では、`D1_STAGE_API_TOKEN`でrun-ID付きの新しいD1の作成、REST問い合わせ、エクスポート・復元D1へのインポート、削除を成功検証している。現行のGitHub environment `d1-staging` の既存`D1_STAGE_ACCOUNT_ID`／`D1_STAGE_DATABASE_ID`／`D1_STAGE_API_TOKEN`を**値を変更せず**に参照できる場合に限り、第93の新run-ID D1だけで追加の架空SQL検証を実施する。実行ジョブがない／skipであれば実D1成功扱いにしない。

一方、旧Phase45の`D1_PHASE45_SCOPED_WORKER_TOKEN`は**既に存在する特定WorkerのEditor**権限であり、**新規Worker作成/削除には使えない**。Cloudflare公式のWorkers認可資料では、Workerの作成・削除はWorkers product Admin権限。ユーザーは**既存Secretsへの変更を禁止**しているため、今回のコードはGitHub/Cloudflareの新しいSecretを作成・変更しない。将来の新規Workerの管理用資格情報（`D1_PHASE93_NEW_WORKER_ADMIN_TOKEN`）が**既に存在する場合のみ、存在可否をログに値無しで表示する**。この段階では**新規Worker作成も、Cron登録も行わない**。Worker実接続試験は必要な権限・安全なcleanup経路が確認できるまではNo-Go。

公式：[Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/)、[個別WorkerのEditorについて](https://developers.cloudflare.com/workers/authorization/workers/)、[Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/)、[D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)。

## 2. 検証対象と停止条件

[Phase93実D1 REST専用ドライバー](../scripts/d1-phase93-disposable-schedule-rest.cjs) と[4表だけのSYN架空DDL](../d1-staging/phase93/synthetic_schedule_only.sql)を作業ブランチへ保存し、[専用GitHub Actions](../.github/workflows/d1-phase93-isolated-approved.yml)の**pull_requestでは完全オフラインのみ**、**main push後、repo/main/既存検証environmentの三重ゲート**を満たした場合にだけremoteを動かす。

このREST段階では以下のみ実行する。

1. CloudflareアカウントIDを既存の検証用アカウントに一致検査、既存2実D1のUUID/DB名とREAD ONLYスナップショットの不変性を検証。リストに別の予期しないDB・指定run-ID名の事前衝突がある場合は**書込禁止**。
2. 実行ID `zenryoku-smash-p93-<runID>-native` の新規D1だけに`p93_practices`、`p93_ledger`、`p93_audit`、`p93_guard`の架空DDLとSYN固定日程を投入（既存の20本業務表/元13シートの移行ではない）。
3. **Cloudflare D1 REST batch**で版数CASの8並列の一勝・7失敗（収支P行/監査の重複ゼロ）と、監査失敗をtriggerで強制したときの公開ポインタ/収支行/監査の一括rollback、後続確定済会計がある場合の自動受付拒否を実測する。LINE日程確認の予定一覧は未公開行も含めたSELECT結果だけを確認し、LINEへの送信はしない。
4. 新規D1の`--no-schema`データSQLをWranglerでexport、`zenryoku-smash-p93-<runID>-restore`の**別新規D1**に同じ架空DDLを適用してimportし、架空4表のうちデータを持つ3表の全レコードを厳格照合。バックアップはGitHubログやアーティファクトへ実データとして残さず、runnerの一時フォルダーから削除。**復元先を元2実D1へ変更できるコード経路を作らない**。
5. 成否にかかわらず、自分の実行IDで事前不在を確認した2DBだけを所有権・UUIDを再照合して削除。後で元2D1だけが残ること／元2実D1のREAD ONLYスナップショット不変を実測する。失敗時は**cleanup失敗としてNo-Go**、対象名と失敗ステージのみGitHubへ記録し、**別IDのリソースを消さない**。

**重要な限定**：REST batchでの実排他・原子性が成功しても、**Cloudflare Worker native `D1Database.batch()` の成功を意味しない**。同一オリジン認証、実Cron `scheduled()`、Cronの配信/処理遅延、実LINE本人・実管理者、画面E2E、監査WORMの真正性、実業務の複数同時書込や本番公開は独立に未検証。区別しない成功報告は禁止する。

## 3. 第93の実Cron/新規Worker工程に入る際の別確認

Cloudflare Workerの**作成と削除**には、従来の既存Worker限定Editorと異なる権限が必要。現在のユーザー指示で**Secrets変更は不可**なので、足りない場合は次の一歩を事前に報告する。自動作成可能なWorker管理用権限と**同じ実行内での削除/残存0件照合**を確認できて初めて、独立・新規run-ID Workerへの`scheduled()`デプロイ・一時Cron・native D1 bindingを試す。

権限を広げるため既存Workerや既存2 D1の所有権/URL/ID/Secretsを変えない。既存の固定第45 Workerに架空の新コードを再配備することも**今回禁止**。手動の実Worker作成をユーザーへ依頼する場合は、別途その必要理由、Cloudflare/GitHub画面直接リンク、名前・設定値・検証・報告内容をまとめて案内する。今回のD1 REST実測の合否を確認せず先に実Worker適用済みとみなさない。

## 4. 検証結果記入規約

GitHubの実行run ID・`offline`/Cloudflare REST D1` / native Worker` / Cron発火 / backup&restore / cleanup / Pages / GAS / LINE / 本番を**別々の状態**で記録する。

- オフラインCI成功＝GitHubの自己検査が成功
- 実D1 REST成功＝新run-ID D1だけでAPIを使った証跡がある
- Worker native/Cron成功＝新規Workerへ実接続し実際のCloudflare handler/bindingを測定できた場合に限る
- remote job skip、権限不在、Cloudflare 403、export失敗、cleanup未確認＝該当項目は未実施/No-Go
- Pages成功＝新アプリPagesの配信でありD1/Worker/GAS/LINE/実機/本番E2Eを意味しない

**元2実D1、業務Worker/GAS、Google Drive、LINE/LIFF、既存Secrets/URL/ID、実本人・初期管理者/初期残高/実会計、本番の変更は今回0件のまま維持**。全47業務APIは引き続き`GAS_ONLY`。旧Sheets/Formからのデータ移行は引き続き禁止。未統合保護PR #42/#96/#100/#102、親Issues #219/#227に手を触れない。

## 5. 新規Workerだけで使うnative `scheduled()`候補（オフライン／未配備）

[新規・破棄可能Worker専用のES Module候補](../d1-staging/phase93/new-disposable-cron-worker.mjs) は独立の `P93_EPHEMERAL_DB` binding（名称一致）を要求し、`fetch` は常時503 `fixture_disabled` で、HTTP/LINE/LIFF/実管理者への公開ルートは**ゼロ**。真のCloudflare `scheduled(event,env,ctx)` からのみ `ctx.waitUntil` で予定登録を試す設計で、JST基準日時（Cloudflare `event.scheduledTime`）を計算し、未開催・自動窓内・未確定の`SYN-P93-`だけをnative `D1Database.batch()`へ渡す。書込は CAS／練習収支／監査／guard解除が1件のbatchで、監査制約違反では公開変更をrollbackする狙い。

架空D1に残す heartbeat（`SYN-P93-CRON-HEARTBEAT-`）を後日READ ONLY照合すれば、HTTP模擬呼出でなく**本当のCronが発火したこと**を区別できる。ただし今は[完全架空のNodeテスト](../tests/check-d1-phase93-cron-native-offline.mjs)で関数構造・日時・`batch`呼出・拒否状態を確認するのみで、Cloudflareでの実Cron実行、実DB binding、ランタイムのトランザクション保証は**一切未検証**。

実デプロイには新規・実行ID付きのWorker名、専用Run-ID D1 binding、期間限定Cron、失効後削除、残留Worker/Secrets 0件の実証が必須。現行の固定Phase45専用Workerを上書きしてこの条件を満たしたと宣言することは禁止。**新規Worker作成・削除の権限がない場合、native/Cronの実測はNo-Goとして停止**する。

## 6. 2026/11/23 実Cloudflare RESTとcleanupの検証結果（最終）

[PR #421](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/421) は最終head `2a9c56722b8a49b797a53c7c28b443c6ecf36f70` のoffline-guard/schema/continuity/spec **4/4 completed/success**を確認してmain `cce78d2c0bf04c2d3c2af51970bfe4fdae8646d3`に統合。[main Actions #45082710072](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45082710072) **completed/success**。実D1専用ジョブで以下を**Cloudflare API/Wranglerの実測結果**として確認：

- `PHASE93_REAL_D1_REST_BATCH_8_PARALLEL_ONE_WIN_PASS`（新run-ID D1内のREST batchのみ、8並列CAS一勝）。
- `PHASE93_REAL_D1_REST_CAS_IDEMPOTENT_NO_DUPLICATE_PASS`（既存公開の再送で収支/監査を二重生成しない）。
- `PHASE93_REAL_D1_REST_AUDIT_TRIGGER_FULL_ROLLBACK_PASS`（監査の意図的なtrigger失敗により公開状態/収支/監査の部分成功ゼロ）。
- `PHASE93_REAL_D1_REST_MANUAL_CONFIRM_BEYOND_NEXT_MONTH_PASS`（架空管理者モードで自動公開期間外を確定）。
- `PHASE93_REAL_D1_REST_LATER_CONFIRMED_FINANCE_GUARD_PASS`（後続に確定済会計がある場合の原子拒否）。
- `PHASE93_REAL_D1_REST_LINE_UNCONFIRMED_READONLY_PASS`（LINE日程確認用の未公開を含む将来日程SELECT、**LINEへ送信はしていない**）。
- `PHASE93_REAL_D1_EXPORT_RESTORE_EXACT_ROWS_PASS`（新native DBのデータexport→新restore DBへimport→架空全行一致）、`PHASE93_ORIGINAL_TWO_D1_READONLY_INVARIANT_PASS`（元2実D1不変）。
- `PHASE93_DISPOSABLE_D1_DELETED: restore` および `: native`、`PHASE93_ONLY_ORIGINAL_TWO_D1_REMAIN_PASS`、`PHASE93_REAL_REST_D1_CLEANUP_SUCCESS_NO_WORKER_OR_ORIGINAL_CHANGE`。**残留したPhase93一時D1は0件**。

Cloudflare GitHub Pages main [#45082709660](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45082709660) もcompleted/success。**実業務Worker/GAS・元2D1・Google Drive/LINE/LIFF・実会員/管理者/初期残高・既存Secrets/本番は一切更新していない**。現47 APIはGAS_ONLY、旧Sheets/Form→D1移行0。実RESTの成功とGitHub Pages配信は**native Workerの実`D1Database.batch()`・本物のCron発火・LINE実機成功ではない**。

mainの`new-worker-permission-boundary`ジョブはcompleted/successだが、GitHub Environmentに`D1_PHASE93_NEW_WORKER_ADMIN_TOKEN`が**未設定**であることを検出しただけ。**実Worker作成/Cron登録/新Worker削除は0回（未実施）**。既存の個別Worker限定Editor権限を流用せず、ユーザーの「Secrets変更禁止」を守った。必要な次の本人判断は「新規かつ短期のWorker管理用GitHub Environment Secretを追加する例外を認めるか」。権限の問題とCloudflare Workers product Adminの範囲は独立に審査する。[Issue #419の証跡コメント](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419#issuecomment-7087518670)と[ACTIVE_TASK](ACTIVE_TASK.md)、[引き継ぎ §259](SESSION_HANDOFF.md)に保存し、**新Worker/native/Cron部分のIssue #419はopen**とする。
