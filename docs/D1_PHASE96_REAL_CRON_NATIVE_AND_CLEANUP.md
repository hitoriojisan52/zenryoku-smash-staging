# 第96工程：方式Aを用いた新Worker native D1 / Cloudflare Cron実検証（独立SYNのみ）

開始 2026/11/23。ユーザーは第94工程方式Aを選択し、新規Worker `zenryoku-smash-p94-native-cron-fixture-stage`、対象1件に限定した Individual Workers Admin Token、GitHub `d1-staging` の新規 `D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN` と `D1_PHASE95_PREFLIGHT_ENABLED=true` を作成済み（画面提示確認）。

## 実測済み、第95工程の壁を突破

[Phase95 main Action #45086014085 再実行2回目](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45086014085) の `new-worker-readonly-cloudflare` **Cloudflare GET-only実APIが成功**：
- Worker GETは Cloudflare Hello World初期ソース（`blank-starter`）。
- 設定Bindingsは0件、Cron schedulesは0件、Worker Secretsは0件。
- Worker tokenの読み取り実接続が成立。**これはDELETEの権限、既存Workerルート、native D1/Cronの成功を証明しない。**
- Cloudflare公式CronはUTC、追加・削除の反映に最大15分の可能性。[Cloudflare Cron](https://developers.cloudflare.com/workers/configuration/cron-triggers/)。

## 第96工程の変更許可と制限

- **今回だけ**、上記ユーザー事前作成Worker **1件**に、専用Individual Workers AdminでSYN専用Worker code・唯一のrun-ID D1 binding `P96_RUN_DB`・テストCron `* * * * *` を追加し、Cloudflare真正`scheduled()`イベントが発火した証拠を独立新D1監査行で確認。検証後、**このWorker自体を削除**。このCron式は毎分の一時検証用であり、正式な毎月25日Cronとは異なる。
- D1 Tokenは、元2 D1の **READ ONLY** 比較と、厳格run-ID名 `zenryoku-smash-p96-<GITHUB_RUN_ID>-(native|restore)` の**新規2件**の create/query/export/restore/deleteだけ。ソースの直接更新、元2D1への書込、既存Worker/LIFF/LINE/GAS/実管理者/残高、旧Sheets/Form→D1、47 APIのGAS_ONLYルート変更、既存Secrets/本番変更は**禁止**。
- ユーザーの `D1_PHASE95_PREFLIGHT_ENABLED=true` はreadiness/preflight専用。実変更の権限根拠は**Aの明示選択と新Worker/Token初期設定完了報告＋第96工程の固定名／main push／同一GitHub Environment／CI／固定API allowlistによる限定実行**。方式B Workers Product Adminは利用しない。
- ユーザーに新SecretやD1の追加作成は要求しない。今回専用Workerは最終削除するため、再使用はできない（再試験は新ユーザー承認と事前作成が必要）。

## 検証の独立性・順序

1. PR CIはmock + 元回帰だけ。許可のないPR、fork、別ブランチ、異なるAccount ID、固定Worker以外、未知ソース、既存binding/Secret/Cron、元D1のIDずれ・追加DBありは **No-Go / 変更ゼロ**。
2. mainでだけread-only原本比較とPhase95再検査、ソースhash固定。run-IDだけの新D1 create→SYN専用5表＋監査失敗用trigger→架空日程をseed。既存実会計行や日程はコピーしない。
3. **新Workerだけ**へ`D1Database.batch()`の5文トランザクション（CAS→guard→P行→audit→guard削除）をdeploy。`scheduled()`で、8並列CASの勝者1/敗者7を`p96_race_probe`に格納、監査trigger失敗rollback、後続確定済み行より前の日程を禁止、未確定・自動窓外日程は未公開のままとする。外部HTTPは常時503。Cron heartbeatを新D1上で観測して初めて実Cron成功とみなす。
4. **本物のCronを観測できなければNo-Go**。約17.5分（反映最大15分＋余裕）まで検査しても未観測なら、合格扱いせず後片付けして実結果を残す。25日の日付境界はオフライン日時テスト済みだが、2026/11/25の真正25日00:00 JST本番相当発火では**ない**。
5. **Workerを先に削除し、GET 404で削除確認**（Cron/bindingを止めるため）。その後新run-ID D1だけのバックアップ→別新D1復元の全SYN行比較。最後に新D1×2削除→元2D1のみ残存、元2D1読取比較で不変を証明。Workerのソース所有権が確認できない場合は削除を止め、**Workerが残っている間は新D1を消さない**。Cloudflare APIで元全Workerのソース比較はIndividual Worker権限では不可のため、APIの固定名称ゲートとToken権限スコープで既存Workerを保護する。
6. 検証後の短期新Token失効とGitHubの**新Secretだけ**の削除はユーザー操作が必要（既存Token・Secretsは不変）。Token値をチャットへ送らない。

## 実装リンク（CI結果は別途追記）

- [Cloudflare真正Cron用Worker](../d1-staging/phase96/precreated-native-cron-worker.mjs)
- [独立SYN 5表・rollback trigger](../d1-staging/phase96/synthetic_native_only.sql)
- [main限定runner / allowlist / D1 export restore / deletion](../scripts/d1-phase96-one-worker-native-cron.cjs)
- [架空故障注入＋native/UTC境界＋既存回帰](../tests/check-d1-phase96-native-cron-offline.mjs)
- [PRはoffline／mainだけ真正Cloudflare](../.github/workflows/d1-phase96-one-worker-native-cron.yml)

**判定区分**：PR/offline CI、main Cron実発火、native batch/CAS/rollback、D1バックアップ復元、Worker/D1削除、GitHub Pages、既存業務Worker/GAS/LINE/実機/本番の各々を明確に分ける。全ての実証ログに先んじて合格・本番利用可能としない。

## 2026/11/23 実検証初回の安全停止と一回限りの回収

[Action #45087959176](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45087959176) は新Workerのread-only初期状態・元2D1 read-only比較・新SYN D1の作成/seedまで成功し、配備直前の**生バイトhash不一致**で停止。Worker script GETのmultipart応答には可変のboundaryが含まれる可能性があり、これはWorkerソース自体の変更を意味しない。ログだけでは真偽を確定できないので、次のmain runでは **MIME部分内容を保持して境界のみ正規化したhashの連続一致**を先に確認する。

初回run-IDの新D1 `zenryoku-smash-p96-45087959176-native` は旧2 D1とは別の完全架空データ（SYN日程5、架空会計1、実会員/実残高なし）で、**未削除**。次のmain runでは新Workerが初期Hello World、bindings0、Cron0、Secrets0、正規化fingerprint一致、D1のUUID/名称と5件のID・監査/guard/race全て空、旧2D1の不変性を確認した場合に限って**この1件の架空D1だけを削除**する。途中で疑義があれば削除を止める。初期Workerは次の実native/Cron検証に使用するため保持する。再検証成功時は既定通りWorkerを先に削除し、そのrunの新D1×2を削除する。

この変更は**安全な前提条件の追加**であって、ソース不一致を無視して更新・削除する方針ではない。第96工程の真のCron/CAS/backup/cleanupが成功したとは、後続の実証ログ確認前に報告しない。
