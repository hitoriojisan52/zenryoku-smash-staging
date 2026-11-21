# D1第40工程：独立D1の架空バックアップ・復元・排他検証

2026/11/22。Issue #219継続。正本は [新D1確定仕様](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)、[第39工程](D1_PHASE39_SETUP_API.md)。

## 適用境界

- 旧Sheets/フォーム/旧GAS台帳から移送する業務データは**0件**。旧元行・旧opening残高や旧Google日程・個人情報も一切読み取らない。
- 既存47業務APIはGAS_ONLY。既存の本番/検証Worker、GAS、LIFF、Pages、LINE、Secrets、実会員・収支・日程のデータ、Phase39の未適用SQLは変更しない。
- Phase14で**完全架空データだけを生成した**別DB「zenryoku-smash-d1-atomic-fixture-stage」を検証元とする。元「zenryoku-smash-staging-d1」はREAD ONLYで20業務表の0行などを検査。
- 検証元の業務20表は変更せず、独立した「z_phase40_backup_probe」だけを作り、固定の架空2行を追加する。
- 出典確認、アカウント/UUID/名前/DB個数、データ件数、出力SQLの単一表・禁止命令を全て検査し、いずれかが不一致なら停止。

## バックアップ・復元

1. Cloudflare D1専用既存資格情報をGitHub Environment d1-stagingから使用。PRではremote実行せず、mainへの検証用統合後だけ実際のD1へ接続。
2. Wranglerの remote d1 export --table で架空テスト表だけをSQLファイルへ書き出し、形式と内容をチェック。SQL本体を公開GitHub/Actions artifactsへアップロードせず、ランナー一時領域だけで扱う。
3. 同じ検証用アカウントに、まだ存在しない名前「zenryoku-smash-d1-phase40-restore-stage」の一時DBを**新規作成**する。元/別DBのUUIDと一致する場合は停止。
4. Wranglerの remote d1 execute --file で一時DBにのみ復元。架空2行の完全一致を確認。復元先で version CASを2件競合させ、1勝1敗を確認する。失敗するREST batchを投入し、前段もrollbackしたか確認。
5. 今回のプロセス自身が作った一時DBのUUIDと名前を再照合できた場合に限り、一時DBだけを削除して元の2DB構成へ戻す。削除失敗時は再実行を中止し手動調査。既存DB削除や本番D1復元は禁止。
6. このSQLバックアップは短時間の復元試験用であり、長期保持される業務バックアップではない。

実装： [Phase40 script](../scripts/d1-phase40-backup-restore.cjs)／[専用GitHub Actions](../.github/workflows/d1-phase40-backup-restore.yml)。

## 合格・未完了の区別

- PRのオフライン試験：実行前
- 検証用mainへの統合：未実施
- 実D1への読み書き/エクスポート/復元：未実施
- REST batch/CAS：実D1では未実施
- 独立Worker native binding/実D1Database.batch再実測：未実施（Phase15の過去の試験とは区別）
- 初期LINE管理者と実会計openingの実登録・UI・47 API移管・本番：すべて未実施

Remote成功を確認できなければ実接続・復元完了とは報告しない。実験用DBの保全失敗、資格情報不一致、0行誓約違反、架空でないデータ、競合複数勝利、復元後不一致はNo-Go。

今後、実D1 Worker bindingを独立検証Workerで再実測し、実D1の初期管理者/残高の本人認証付きAPIと画面へ段階的に進む。長期暗号化バックアップの保存先・保存年限・自動保全/障害復旧は別工程。本番反映は必ずユーザーの個別承認。
