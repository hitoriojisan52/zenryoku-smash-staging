# 第45工程後続：一時Worker native CAS・架空BFF HTTP・独立D1復元の検証計画

2026-11-22。検証対象は **完全架空データ**、GitHub Actions の検証用 `d1-staging` 環境のみ。
基準は [ACTIVE_TASK](ACTIVE_TASK.md)、[§182](SESSION_HANDOFF.md)、[Phase45のREST成功](D1_PHASE45_SAME_ORIGIN_ATOMIC_AUTH_PREFLIGHT.md)。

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
- main push＋既存の検証専用 Environment `d1-staging`＋`D1_PHASE41_WORKER_DEPLOY_ENABLED=true`＋既存の専用stage token の場合だけ実行。PRでは **offline検査のみ**。
- 実行ID `<RUN_ID>` ごとに `zenryoku-smash-p45-<RUN_ID>-native`、`...-restore` の2個の新規D1、`zenryoku-smash-p45-<RUN_ID>-http` の新規一時Workerを作る。存在済みWorkerに上書きせず、既存2 D1の名前/UUID/業務表の匿名状態を読取照合してから作成。
- Workerへの公開fixtureアクセスはランダムな専用Secret `P45_PROBE_KEY` 必須。既存LIFF/LINE IDや実Cookieを使わない。worker source の所有マーカーを削除前に再確認し、名称・UUIDは発行時のものだけに固定。
- SQLのclaim + audit、complete + session + auditは**同じ既存Phase45のJSONクエリ**をWorker native `db.batch()`で実行し、結果が[1,1]、[1,1,1]の場合のみ成功。5並列同一stateで勝者1、他4が失敗。
- セッション一意制約違反（2番目の文）／監査 `RAISE(ABORT)`（3番目の文）の両方で、その前のUPDATE/INSERTがロールバックするか、処理後のD1実行結果で検査。
- セッション失効5並列1勝4敗、失効後参照拒否。
- 同一workers.dev originの**架空** `/auth/start → /mock/provider → /oidc/callback`、`__Host-` CookieのSecure/HttpOnly/SameSite=Lax/Domainなし、stateとbrowser結合、重複callback拒否、別Origin/CSRF拒否、logout後拒否を実HTTPで検査。HTTP runnerがCookieを明示的に持ち回るため、**実ブラウザーによるCookie保持・cross-site top-level遷移／LIFF実機の成功とは扱わない**。
- `wrangler d1 export` → 新規`...-restore`へのSQL restore → 4表全行・列の完全一致。短期架空復元の成功を長期暗号化バックアップ/鍵管理/RPO・RTOの承認済み保証へ昇格しない。
- `finally`で所有者マーカー確認後の一時Worker削除・新規D1 2件削除・既存2 D1事後不変を確認。削除不全時は**No-Go**として実行ID・対象リソース名をログに残す。Cleanupや元DB保全の未確認を成功にしない。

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
- `PHASE45_NATIVE_TEMP_WORKER_DELETED`
- `PHASE45_NATIVE_TEMP_D1_DELETED`（2件）
- `PHASE45_REAL_NATIVE_AND_FICTIONAL_HTTP_PASS_CLEANED`

**失敗・workflow skip・実ジョブログ未確認なら実native未達**。既存47 APIにroute追加しない。新規検証Workerの一時的なHTTPS URLは専用fixture用であり本番・実LINEの受け口ではない。HTTP結果不明時、実LINE code exchange後の再試行、実ブラウザーのSameSite/Liff、端末回線遮断、長期暗号化バックアップ・削除基準は後続No-Go。

## 修正の注意

一時WorkerのルートはすべてSecret必須。デプロイは既存Workerへ一切上書きしない。GitHub Actionsで利用するstage専用Worker tokenとD1 tokenの権限・ownership不一致時は書込せず停止。元2 D1のUIDや元データ値をGitHubへ記録しない。いずれの工程でも結果に基づかず実認証済み／実管理者実装済み等と表記しない。
