# 標準配備の独立検証（GEN88、実行前候補）
GEN85 A/B/C・GEN87短期Workers管理権限のユーザー承認。目的はCloudflare標準Script Upload APIの挙動確認のみ。旧本番復旧の試験・許可・証跡の代用ではない。
- 検証アカウントの固定新規Worker `zenryoku-smash-standard-deploy-probe-20261205` だけ。初期未配備版と標準配備版は503を返す無データ単一module、bindings 0、Cron/公開/preview無効、外部アクセスなし。既存名があれば停止。D1 SQL・LINE・GAS・本番・削除なし。
- 通常のD1/Worker実測reserveを再利用（欠測・超過停止）、共有stage排他、main/本人/初回manual、管理API最大32、結果不明非再送。全Workerへの操作権限は実際の権限リスクであり、専用コードの対象限定とは異なる。新SecretはCI成功・独立保全・main統合後のみ設定、終了後失効。既存Token変更なし。
- 公式: [Create Worker](https://developers.cloudflare.com/api/resources/workers/subresources/beta/subresources/workers/methods/create/)、[Upload Worker](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/methods/update/)、[Deployments](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/list/)。
- 実験: 新規閉鎖Worker→無配備版1個→版/コード/配備0を読戻し→標準PUT一回→同一Worker、新旧2版、100%新版本文、旧版保持、閉鎖/全bindings/secret/cron、他Workerの名前・ID一覧を確認。route metadata欠測時は停止。No-Goは成功とみなさず、再送/別方式自動選択なし。既存環境に対する一般化は別評価。
- offline試験は架空HTTPの観測であり実サービスの成否ではない。offline CI・自己レビュー・独立保全・main統合が成功した後に限り、Token設定と手動起動を案内する。本番操作は別承認・別検証。旧PR929/937を保持。
