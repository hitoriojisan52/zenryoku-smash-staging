# #1091 V14更新・復帰のオフライン候補

2026-12-14 13:50 JSTの本人選択に基づく手順の整備・検証。Owner操作・時限許可・本番作業は今回の対象外。既存Workflow、稼働版、保護済み管理参照、切戻し用ブランチを維持する。

| 照合対象 | 固定証跡 |
| --- | --- |
| 受入済み #1091 ソース | [b6ea18d1559bbc2f4342a0fa9e686947072fbb7c](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/b6ea18d1559bbc2f4342a0fa9e686947072fbb7c) |
| 保護済み `production` 管理参照 V13 | [ff560791bba6e1bfb81ba0072b078c9dd2845b39](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/ff560791bba6e1bfb81ba0072b078c9dd2845b39) と [#517 管理参照の確認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7682964286) |
| 実稼働 V14 ソースと runner | [7147b37f4ad6320e75c633fa38dbf4849846ea18](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/7147b37f4ad6320e75c633fa38dbf4849846ea18)、[2337e235dde3ced56a69436fd19f598013e12489](https://github.com/hitoriojisan52/zenryoku-smash-staging/commit/2337e235dde3ced56a69436fd19f598013e12489)、[#731 Run 58](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/49155464246)、[#731 実行報告](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-7679277492) |
| V14不変版と配備のコミットメント | Worker `918663fb291fe7ee502bb6d0963f5b14022c03bd065e818c8702dbdc7ac24e8f`、配備 `43c0771a728e71eccc3b5d1fa7cb2d4cecfdb3f0d015ed2aa89427eb6d867cc9` |
| V14コードと共通アセット | `bdecf8dd9d05d62e072b0e0a8e7bc3630a5bb48c17b0cb0bafc25741a0575e7b`、`4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99` |
| V14の稼働状態 | 13 versions、12 deployments。Cron `0 15 * * *`、`0-9 3 * * *`、`*/5 * * * *` |

## 更新と復帰

- 更新入口 `runOfflineV14MatchUpdate` は専用の許可を要求する。保護済みV13参照、稼働V14のソース・版・配備・コード・アセット、設定・スキーマ・Cronの完全一致をそれぞれ照合する。既存の限定シーケンスで code-only upload 1回、作成版照合、100% deployment 1回を行い、稼働版・設定・3 Cron・ヘルス・匿名拒否を読戻す。
- 復帰入口 `runOfflineV14MatchRollback` は完了した更新runとjobの結論、作成版・配備・パッケージを新しいオーナー許可に結びつける。更新前・作成時・現在のスナップショットを既存の照合処理に渡し、V14へ100%戻す既存の復帰計画を再導出する。更新jobが失敗でも、独立した読戻しで対象版の稼働・配備を完全照合できた場合に限り復帰を許可する。単一の deployment POST 後にV14版と復帰配備、設定・スキーマ・3 Cron・ヘルス・匿名拒否を照合する。新規アップロード、Cron PUT、メニュー、LINE、DB書込は発生しない。
- 両方で実行者・実行番号・有効期限・単回性、mainと保護済み管理参照、共有排他、公式の実測無料枠とREST予算を照合する。不一致、期限切れ、競合、予算不足は停止する。送信後の結果不明、応答異常、読戻し不一致は実行停止と状態照合へ進める。再送用の経路は設けない。

## 検証と次のゲート

`node tests/check-app-native-production-normal-deployment.cjs` が両入口を検証する。実際の固定値で承認契約を検証し、別の架空版・履歴を使うテストで認可から更新・復帰・故障までを再現する。実サービス接続、実行時の共有排他・provider観測、GitHub環境の保護承認、実機確認は未実施。

現行の [Production normal candidate](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/app-native-production-normal-closed.yml) は owner の `workflow_dispatch` と保護環境を使用する。現行 ordinary retain の管理参照と実稼働ソースの同一条件では上記の固定ペアを通せない。`entry_recovery` は #731 当時のV13・2 Cron復帰用であり、今回の入口はこの候補のオフライン関数に限られる。将来、本番で使うには、統括が実稼働と管理参照の再照合、別途承認のもとでの入口接続と固定runner/sourceの検証、現行規定に沿うGitHubオーナーの個別承認・単回許可・手動起動と保護環境承認の要否確認を行う。更新と復帰はそれぞれ個別承認が必要。切戻しブランチと既存管理参照の移動は不要。
