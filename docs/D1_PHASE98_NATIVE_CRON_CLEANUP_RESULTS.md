# 第98工程：既配備の専用Workerに限った真正Cron/native確認と後片付け

開始：2026/11/23。第97工程の[実Cloudflare読み取り診断 #45088973661](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45088973661)で確定した事実：

- 専用Worker `zenryoku-smash-p94-native-cron-fixture-stage` のソースマーカー一致。
- bindings **2件のみ**：D1 `P96_RUN_DB` は新しい `zenryoku-smash-p96-45088542595-native` のUUID一致、plain_textの `P96_DISPOSABLE_ONLY=SYN-P96-FIXTURE-ONLY` も型・値一致。未知binding **0件**。
- Cron `* * * * *` **1件**、Worker Secrets **0件**。元2実D1の READ ONLY照合成功。
- 診断時点の新D1はSYN日程5、公開0、監査0（heartbeat0）、架空収支1、8並列CASのprobe0。**Cron実発火は未確認**。
- 第96最初の残存D1 `zenryoku-smash-p96-45087959176-native` は[main #45088542595](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45088542595)で削除成功。現在残っている新D1は後のrun-ID `45088542595` のもの。新Workerは配備済みで、削除前にこれを無条件にD1から切り離さない。

## 第98の安全な操作（この検証用新Workerだけ）

1. PR段階は完全オフライン。main push後だけ `d1-staging` で、固定WorkerへのIndividual Workers Admin Tokenと従来のD1ステージTokenを別々に使用。新Secret・権限拡大は一切しない。対象名・UUID・GitHubコンテキストが合わない場合はNo-Go。
2. **元2実D1**は固定アカウントでGET/SELECTのみ、元2件の内容の事前・事後比較。新D1は `zenryoku-smash-p96-45088542595-native` のUUIDをライブ一覧から確認し、対象のSYN日程5件・収支1件のみ許可。unknown rowや実個人データは削除の前提を満たさず停止。
3. Workerソースを可変MIME boundaryだけ正規化したfingerprintで二重照合し、**binding2件の型/名前/UUID/変数値とCron1件/Secret0件をすべて実一致**した場合だけ操作を開始。
4. 最長約16.5分、実Cloudflare `scheduled()` 以外が生成できない架空audit heartbeat、native batchの8並列CASの勝者1/敗者7、唯一のP-ledger／監査、後続確定済み架空行の順序保護、audit trigger rollback、未来の未公開日程をD1 SELECTで照合する。Cron未発火・結果不足の場合は、**native実証を成功扱いしない**。
5. 成否に関係なく、厳密なWorker所有権が確認できる場合は毎分Cronを停止して**この専用Worker1件を先に削除、GET404で独立検証**。Worker削除を証明できなければ新D1は削除せず、結果をNo-Goとして報告する。元Workerや業務Worker・LINE/LIFFは触らない。
6. Workerが削除された後だけ、新SYN D1を `wrangler d1 export --remote --no-schema` → 新規 `zenryoku-smash-p96-45088542595-restore` にSYN schema＋データを実復元し、5表の行を完全比較。成功後だけ新run-ID D1×2をそれぞれUUID照合で削除し、元2実D1のみ残存、READ ONLY snapshot不変を確認。バックアップ/復元失敗の場合は検証用D1を保持し、実行結果をNo-Go。
7. **新Worker削除後**に、本人に専用Tokenの失効とGitHub専用SecretおよびVariableの削除を案内する。既存Token/Secretsは絶対に変更しない。ユーザーが追加ソース手動コピーする作業はない。

**不変**：旧Sheets/Form→D1移送0、47 API全部GAS_ONLY、元2実D1/業務Worker/GAS/LINE/LIFF/実本人・管理者・実残高/元Secrets/本番変更0、保護PR #42/#96/#100/#102、Issue #219/#227/#419/#426維持。

判定欄は将来の実結果が得られるまで空欄。オフラインCI成功・main GitHub Pages成功・Cloudflare真正Cron発火・native D1 batch・バックアップ/復元・Worker/D1削除・実機/本番の結果を混同しない。

関連： [実Runner](../scripts/d1-phase98-observe-and-cleanup.cjs)・[異常系テスト](../tests/check-d1-phase98-cleanup-offline.mjs)・[main限定CI](../.github/workflows/d1-phase98-resume-and-cleanup.yml)。
