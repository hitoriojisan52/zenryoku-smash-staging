# 第41工程・第2チェックポイント：新設/破棄可能D1と専用Workerの実E2E

2026/11/22、Issue #227 / #219。最新確定仕様は [旧Sheetsを一切移行しない新D1方式](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。

## 現在の状態

本書の作成時点では **独立した実Cloudflare D1/Workerでの実E2Eは未実測**。本PRに入れたコード・構成は安全ゲートと検証実行候補であり、PR CI/Remote結果を確認するまで成功と記載しない。第40工程の復元成功は今回のPhase39/41 API実接続成功の代替ではない。

## 試験の隔離と手順

- 対象アカウントと既存D1は `scripts/d1-phase14-readonly-postcheck.cjs` のread-only照合を転用。開始時のD1は**既存正本`zenryoku-smash-staging-d1`と既存独立fixture`zenryoku-smash-d1-atomic-fixture-stage`の2件だけ**であること、元の20業務表0行、架空fixtureの行数固定を検証する。既存2DBにDDL・DMLを実施しない。
- GitHub Actionsの **main push に限定**して実実験。PRはofflineのみ。GitHub Environment `d1-staging` の既存独立D1 tokenと既存独立Worker Editor tokenが存在しない場合は**実実行せず**、成功扱いしない。アカウント、DB UUID、run ID、名前を確認する。
- 新設`zenryoku-smash-p41-<run-id>-db`のUUIDを検証し、そこだけに`0001`/`0002`/Phase38/Phase39候補SQLを順に適用。DDL-only検査を前置。**既存のmigrationsにPhase38/39候補を移さず、既存D1に適用しない**。
- 別途`zenryoku-smash-p41-<run-id>-worker`が存在しないことを確認してから一時配備。専用D1 binding `P41_FRESH_DB`を一つだけ付与。現行Worker/GAS/47経路/Pages/LIFFとは配線しない。Wranglerの最初の配備時に`--secrets-file`で**一時ランダムSecretを同時投入**し、認証なしの空白時間を作らない。SecretsはRunnerの一時ファイルのみ。
- LINE本人認証は**本物のLINE IDを使用せず**、一時HMACで署名した架空subjectを専用Worker内部の注入verifierでのみ検証。外部HTTPからは独立のランダムBearer鍵を追加要求し、既存Workerにこのverifierを一切importしない。本物のLINE検証や本番本人保証の代替ではない。
- 最初の架空管理者・同一operationId再送・異なるsub拒否、架空`2027-04-01`と**明示入力12345円（架空）**のopening（同時2要求から一勝のみ）、同一/異なるoperationId、監査記録・結果不明の202/committedの200・クロス操作拒否・不正金額を実HTTP/実D1 native batch/CASで試験。
- D1の本人・setup・opening・監査が各1/1/1/2であること、他業務0であることを検査。完全架空の全DB SQLをRunner内に一時exportし、**さらに別の新規復元D1** `zenryoku-smash-p41-<run-id>-restore` にimportし、人数/金額/状態/監査件数を比較する。長期バックアップの保存運用ではない。
- 最後に作成した専用Workerを**名前とOwner markerが一致した場合だけ**削除し、run自身が作成したD1 2件を**UUID/名前再確認してからのみ**削除。既存2DBと元データ不変を再確認する。途中で失敗・拒否した場合もcleanupを試み、cleanup失敗・元DB不一致は**No-Go**として対象名だけ記録し、所有権のないものを削除しない。

## 停止条件と結果の区別

- 既存のD1数/UUID/業務件数が予定と違う、Worker名が既存、Cloudflare permission不足、バックアップ/復元不一致、CAS複数勝利、監査不整合、auth bypass、不明なSecret/対象の場合は停止。
- 未実行、offline合格、実Worker API合格、復元合格、cleanup合格、Pages/既存Worker Builds合格、LINE実機合格は**別の合否**。成功ジョブログを確認してからACTIVE_TASK/SESSION_HANDOFF/Issueを更新する。
- 旧Sheets/フォーム/全13シートなどの業務レコードは一切読み込み/移送しない。既存47 APIは全てGAS_ONLY。実LINE ID、実開始残高/日付、公開LIFF、本番Cloudflare Worker・D1の配備には別途ユーザー承認を要する。

## コード位置

- `d1-staging/phase41/isolated-live-fixture-worker.mjs`（Phase39＋41だけの独立adapter）
- `scripts/d1-phase41-isolated-native-e2e.cjs`（資源所有権・schema・HTTP・backup/restore・cleanup）
- `.github/workflows/d1-phase41-isolated-native-e2e.yml`（PRはoffline／main pushにのみ実Cloudflare）
