# 第45工程後続：固定Worker native CAS・架空BFF HTTP・独立D1復元の検証計画

> **2026-11-22 承認済みの低権限方式が最新**：[固定Workerの初回設定・安全な無効化](D1_PHASE45_PRECREATED_WORKER_SETUP.md)。前回のrun-ID一時Worker自動作成/削除はCloudflare GET HTTP403（main #44977762412）のため廃止。以降は **事前作成した専用Worker1件＋per-Worker Editor token** を利用する。Workerは削除せず **disabled HTTP503／Secrets 0／D1 bindingなし**に戻す。run-IDの一時D1×2は引き続き作成・復元・所有者検証後削除。ユーザーの初回Worker/Token/GitHub Secret設定完了まではremote jobはskip、成功とはしない。

2026-11-22。検証対象は **完全架空データ**、GitHub Actions の検証用 `d1-staging` 環境のみ。
基準は [ACTIVE_TASK](ACTIVE_TASK.md)、[§182](SESSION_HANDOFF.md)、[Phase45のREST成功](D1_PHASE45_SAME_ORIGIN_ATOMIC_AUTH_PREFLIGHT.md)。

## 2026-11-22 ユーザー設定完了の確認・実Cloudflare再試験の起動記録

ユーザーの実画面で、Cloudflare `zenryoku-smash-p45-native-fixture-stage` の**新規Worker作成**・Bindings=0・Dashboard配備済み、Cloudflare Token確認画面で対象Worker1件限定 **Individual Workers Editor**、GitHub `d1-staging` **Secret名 `D1_PHASE45_SCOPED_WORKER_TOKEN` 存在**・**Variable名 `D1_PHASE45_FIXED_WORKER_ENABLED` の値 `true`**を確認。Token本文は見ていない・保存していない。Token発行の成功はGitHubへの登録完了報告からの判断でありCIの実読込・Cloudflare API 200はジョブで別途検証する。

この文書への変更は専用の `push main` workflowパスに含まれ、PR上では**offlineのみ**、merge後main pushで**専用run-ID 2 D1と対象固定Workerの実検証を1回**開始する。GET所有者/Secretsチェックが失敗すれば新D1/Worker deploy前に停止。成果はGitHub Actionsの**同run**で確認するまでは一切成功扱いしない。成功/No-Go結果は別checkpointで最上位ACTIVE_TASKとSESSION_HANDOFFへ保存する。ユーザー承認の範囲は架空・独立の検証限定で、旧Sheets/Form→D1移行0、47 GAS_ONLY維持、実LINE OIDC/実本人/実金額/本番は別承認。

## 維持・禁止

- 旧Google Sheets/フォームからのD1移行 **0**（将来の移送元としても使用しない）。
- 現47業務API **GAS_ONLY**、既存業務Worker/GAS/現行LINE/LIFF/Pages導線/既存D1 2件を不変更。
- 実LINE認可コード/nonce/本人、実管理者、実残高・日付、本番反映は**別ユーザー事前承認**。
- 第45工程REST batch実証は有効だが、**native Worker D1Database.batch の実証とは区別**。
- 本候補は `cloudflare-worker/worker.js` にimportしない。CI本番への導線を作らない。

## 分離の仕組み

- 新スクリプト：`scripts/d1-phase45-isolated-native-bff.cjs`。
- 新専用Worker：`d1-staging/phase45/isolated-native-fictional-bff-worker.mjs`。LINE token通信なし、独立fixture JSON SQLのみ使用。
- Workflow：`.github/workflows/d1-phase45-isolated-native-bff.yml`。
- main push＋既存の検証専用 Environment `d1-staging`＋`D1_PHASE45_FIXED_WORKER_ENABLED=true`＋新規のWorker専用stage token `D1_PHASE45_SCOPED_WORKER_TOKEN` が登録済みの場合だけ実行。PRでは **offline検査のみ**。
- 実行ID `<RUN_ID>` ごとに `zenryoku-smash-p45-<RUN_ID>-native`、`...-restore` の2個の新規D1を作る。Workerは新規作成せず、既存1件 `zenryoku-smash-p45-native-fixture-stage` のみ更新する。専用Workerが既存のHello World又は自分のdisabled sourceであることとSecrets 0を確認してから、既存2 D1の名前/UUID/業務表の匿名状態を読取照合してから作成。
- Workerへの公開fixtureアクセスはランダムな専用Secret `P45_PROBE_KEY` 必須。既存LIFF/LINE IDや実Cookieを使わない。worker source の所有マーカーを削除前に再確認し、名称・UUIDは発行時のものだけに固定。
- SQLのclaim + audit、complete + session + auditは**同じ既存Phase45のJSONクエリ**をWorker native `db.batch()`で実行し、結果が[1,1]、[1,1,1]の場合のみ成功。5並列同一stateで勝者1、他4が失敗。
- セッション一意制約違反（2番目の文）／監査 `RAISE(ABORT)`（3番目の文）の両方で、その前のUPDATE/INSERTがロールバックするか、処理後のD1実行結果で検査。
- セッション失効5並列1勝4敗、失効後参照拒否。
- 2026-11-22の2回目実ジョブ #44980777377 により、Node v22の`fetch`が手指定 `Sec-Fetch-Mode: navigate` を `cors` に書き換えてWorkerに送ることを確認した。安全なクロスサイト非ナビゲーション403を維持し、架空の開始リクエスト**1件だけ** Node `https.request` で `Sec-Fetch-Mode: navigate` / `Sec-Fetch-Site: cross-site` を送る。これはリクエストヘッダーを合成するserver-side検証であり、実ブラウザー・LIFFセッション/認証を証明しない。
- 同一workers.dev originの**架空** `/auth/start → /mock/provider → /oidc/callback`、`__Host-` CookieのSecure/HttpOnly/SameSite=Lax/Domainなし、stateとbrowser結合、重複callback拒否、別Origin/CSRF拒否、logout後拒否を実HTTPで検査。HTTP runnerがCookieを明示的に持ち回るため、**実ブラウザーによるCookie保持・cross-site top-level遷移／LIFF実機の成功とは扱わない**。
- `wrangler d1 export` → 新規`...-restore`へのSQL restore → 4表全行・列の完全一致。短期架空復元の成功を長期暗号化バックアップ/鍵管理/RPO・RTOの承認済み保証へ昇格しない。
- `finally`で専用Workerをdisabled sourceへ更新し、Secrets 0・公開HTTP503・D1 bindingなしを確認、さらに新規D1 2件を所有者確認して削除、既存2 D1の事後不変を確認。削除不全時は**No-Go**として実行ID・対象リソース名をログに残す。Cleanupや元DB保全の未確認を成功にしない。

## 合格と未合格の区別

PR CIでのみ確認できるもの：syntax、owner-guard self-test、Phase45 SQLite/架空contract、Phase44 OIDC模擬、47 GAS_ONLY・業務回帰。

実Cloudflare nativeの合格には **同じmain Actions runの実ジョブログ**で次をすべて要する：

- `PHASE45_NATIVE_BATCH_CAS_PASS`
- `PHASE45_NATIVE_SESSION_ROLLBACK_PASS`
- `PHASE45_NATIVE_AUDIT_ROLLBACK_PASS`
- `PHASE45_NATIVE_SESSION_REVOKE_CAS_PASS`
- `PHASE45_FICTIONAL_SAME_ORIGIN_HTTP_PASS`
- `PHASE45_NATIVE_BACKUP_RESTORE_PASS`
- `PHASE45_NATIVE_ORIGINAL_TWO_D1_READ_ONLY_PASS`
- `PHASE45_PRECREATED_WORKER_INERT_ZERO_SECRETS_PASS`
- `PHASE45_NATIVE_TEMP_D1_DELETED`（2件）
- `PHASE45_REAL_NATIVE_AND_FICTIONAL_HTTP_PASS_CLEANED`

**失敗・workflow skip・実ジョブログ未確認なら実native未達**。既存47 APIにroute追加しない。新規検証Workerの一時的なHTTPS URLは専用fixture用であり本番・実LINEの受け口ではない。HTTP結果不明時、実LINE code exchange後の再試行、実ブラウザーのSameSite/Liff、端末回線遮断、長期暗号化バックアップ・削除基準は後続No-Go。

## 修正の注意

一時WorkerのルートはすべてSecret必須。既存業務Workerや第41工程Workerを上書きせず、事前作成の専用固定Worker1件だけを更新する。GitHub Actionsで利用する専用固定WorkerだけのEditor tokenとD1 tokenの権限・ownership不一致時は書込せず停止。元2 D1のUIDや元データ値をGitHubへ記録しない。いずれの工程でも結果に基づかず実認証済み／実管理者実装済み等と表記しない。
