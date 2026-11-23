# 第97工程：Phase96配備後のWorker Binding / Cron / D1をREAD ONLYで診断

2026/11/23、方式A（新規固定専用Worker1件のみ、Individual Workers Admin、旧資源変更禁止）で第96工程の実証を進めた結果、[初回run #45087959176](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45087959176) はpredeployソースhashで停止し、残存新SYN D1 1件は次の実行で安全回収した。

[再実行 #45088542595](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45088542595) は **PHASE96_PRIOR_PREDEPLOY_NEW_D1_RECOVERED_AND_DELETED_PASS** を実ログで確認し、次の新run-ID D1 `zenryoku-smash-p96-45088542595-native` を作成・架空seed後、専用Workerへの `wrangler deploy` まで進んだ。配備直後の確認で **P96_WORKER_UNEXPECTED_BINDINGS** となり安全停止。保護条件が厳格で、Worker削除も **P96_DELETE_NEW_FOREIGN_BINDING** と拒否され、新WorkerとSYN D1が残存。**既存2実D1/業務Worker/GAS/LINE/LIFF/旧Secrets/本番への書込はしていない**。

この失敗はWorkerのBindingが2件以上存在することを意味するが、D1 BindingとWorker設定変数の両方を数えている可能性があり、**原因はまだ未確定**。推測で検査条件を緩めたり、Workerを削除したり、D1を消すことは禁止する。前回のWorkerには毎分Cronが登録された可能性があり、もし真に稼働してもSYN新D1以外へアクセスしないWorker実装となっている。

## 第97工程で許される操作

- **Cloudflare Workerに対しGETのみ**。固定Worker `zenryoku-smash-p94-native-cron-fixture-stage` のソースマーカー、bindingsの種類・名前を既知2件に分類し（未知名は件数のみ記録）、Cron schedules数と検証式一致、Worker Secrets数を読み取り。秘密値・ソース全文はログ出力しない。
- **D1に対しGETとSELECT文だけのPOST/query**。元2D1のREAD ONLY不変比較と、新 run-ID `zenryoku-smash-p96-45088542595-native` の架空日程公開件数、監査heartbeat、並列CAS結果行の件数を取得。SQL変更・DELETE/PUT/PATCHを禁止。
- 実Cloudflare診断はGitHub main pushのみ、PRではオフライン自己検査と47 GAS_ONLY、会計・退会の回帰のみ。GitHub Secretsの値・権限を追加/変更せず、前の初回設定をそのまま使う。
- 実診断の結果を確認後、exact binding type/name/UUID/varsとWorker source hashを指定した単発の **既配備fixture検証→Worker先行DELETE→新D1バックアップ/restore→削除** runnerを別に改修。外部Workerや本番は触らない。

**No-Go**：想定外Binding/Secret/Route/Workerソース、元2D1変化、新SYN D1名・UUID不一致、監査の異常なら一切のDELETEを実施せず残存を報告し、ユーザー承認なしで権限の広いTokenへ代替しない。実Cron発火・native D1 CAS・監査rollback・backup/restore・Worker削除の成功は、独立した実API証跡が揃うまでは未確認。

参考：[Phase96 runner](../scripts/d1-phase96-one-worker-native-cron.cjs)、[Phase97 GET/SELECT診断](../scripts/d1-phase97-postdeploy-readonly.cjs)、[診断CI](../.github/workflows/d1-phase97-postdeploy-readonly.yml)、[Phase96経緯](D1_PHASE96_REAL_CRON_NATIVE_AND_CLEANUP.md)。
