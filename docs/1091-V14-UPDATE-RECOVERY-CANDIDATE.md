# #1091 V14更新・復帰の既存Workflow接続候補

2026-12-14 13:50 JSTのオフライン整備と、14:21 JSTの「接続・検証と条件付き統合を進める」承認に基づく。今回の実施範囲は接続定義と非本番検証。統括による統合判定と、本番を起動しないことの証明を分ける。Production ref、切戻し用ブランチ、LINE、DB、Cron、設定、課金を動かす承認は含まれない。

| 照合対象 | 固定証跡 |
| --- | --- |
| 受入済み #1091 ソース | [b6ea18d1559bbc2f4342a0fa9e686947072fbb7c](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/b6ea18d1559bbc2f4342a0fa9e686947072fbb7c) |
| 保護済み `production` 管理参照 V13 | [ff560791bba6e1bfb81ba0072b078c9dd2845b39](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/ff560791bba6e1bfb81ba0072b078c9dd2845b39) と [#517 管理参照の確認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7682964286) |
| 実稼働 V14 ソースと runner | [7147b37f4ad6320e75c633fa38dbf4849846ea18](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/7147b37f4ad6320e75c633fa38dbf4849846ea18)、[2337e235dde3ced56a69436fd19f598013e12489](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/2337e235dde3ced56a69436fd19f598013e12489)、[#731 Run 58](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/49155464246)、[#731 実行報告](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7679277492) |
| V14不変版と配備のコミットメント | Worker `918663fb291fe7ee502bb6d0963f5b14022c03bd065e818c8702dbdc7ac24e8f`、配備 `43c0771a728e71eccc3b5d1fa7cb2d4cecfdb3f0d015ed2aa89427eb6d867cc9` |
| V14コードと共通アセット | `bdecf8dd9d05d62e072b0e0a8e7bc3630a5bb48c17b0cb0bafc25741a0575e7b`、`4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99` |
| V14の稼働状態 | 13 versions、12 deployments。Cron `0 15 * * *`、`0-9 3 * * *`、`*/5 * * * *` |

## 既存Workflowの入口

[Production normal candidate (closed deployment)](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/app-native-production-normal-closed.yml) の `workflow_dispatch` で `v14_match_operation=update` または `rollback` を明示する。既定値は `none`。他の操作は既定値を使う。既存の owner/main/attempt 1、保護Environment、共有の `app-native-business-production` concurrency を経由する。追加選択があると全ての本番ジョブをスキップする。PR、main push、連鎖イベントは新入口を選べず、既存のproduction push経路は従来の制限を維持する。

- 実行SHAとアプリSHAを別に記録する。実行SHAはWorkflowとcheckoutと最新mainの完全一致。アプリは受入済みSHAから固定時刻・既存固定依存で作成し、アセットを継承する。使用したアプリSHAとパッケージのハッシュをログに残す。
- 更新はV14を固定した上で version POST 1回、作成版照合、100% deployment POST 1回を行う。他の設定と3 Cronを維持し、Workerのヘルスと匿名拒否を読戻す。
- 復帰は完了した更新run/job、実行SHA・結論・ログの単一の配備intent、対象版・配備・パッケージを別のオーナー許可に結びつける。更新jobが失敗でも、対象版の稼働と配備を完全照合できた場合に限り復帰できる。現在の完全な履歴とV14の不変情報から復帰計画を検証し、V14への100% deployment POSTを1回だけ送る。新しいversion、設定、Cron、LINE、DBの書込を行う経路はない。
- 結果不明時は再送を停止する。更新結果が未確定の場合、独立した状態照合で稼働版と配備を確認するまで復帰を始めない。ACK後の読戻し不一致でも同様。期限切れ・再利用・別実行者・競合・対象相違・予算不足は停止。

## 統括の確認と実操作

この候補は本番未実行。接続・統合の承認は本番の許可にならない。統合直前に対象head、必須CIと独立レビュー、最新main、並行担当と共有排他、保護済み管理refを確認する。CIは `node tests/check-app-native-production-normal-deployment.cjs`（Workflowイベント表を含む）と `node tests/check-app-native-production-normal-execution.cjs`（承認・模擬プロバイダを使用）。Cloudflare、LINE、業務DB、実機を使用しない。

実行は後日の個別承認の範囲。オーナーの `#517` で各操作に対応する承認と時限許可、owner本人の手動起動・保護Environment承認を既存手順で行う。承認/許可の種類は `zs-prod-1091-v14-update-approval-v1` / `zs-prod-1091-v14-update-permit-v1`、復帰には別の `rollback` 種類を使う。許可は `expected_sha` と `permit_record`、当該run番号、固定対象にだけ適用する。復帰用の追加固定値は `sourceRunId`、`sourceJobId`、`sourceExecutionRevision`、`sourceConclusion`、`sourceVersionHash`、`sourceDeploymentHash`、`sourcePackageDigest`。最新の実稼働版・配備の完全照合、予算の実測、排他を当日確認する。旧 `entry_recovery` は別件のV13・2 Cron向けである。
