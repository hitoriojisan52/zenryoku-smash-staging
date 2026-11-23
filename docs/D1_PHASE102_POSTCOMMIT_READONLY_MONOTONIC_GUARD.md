# 第102工程：初回セットアップの保存後READ ONLY世代単調性（架空オフライン）

基準：2026/11/23 main `29061cfc1305300e232fc68b12121d5b9e4e8fc0`、[第101工程最終](D1_PHASE101_FIRST_RUN_SETUP_UI_OFFLINE.md)、[確定D1新規構築方針](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)、[Issue #443](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/443)。

## 1. 調査の結果と旧動作

第101工程の[初回設定UI候補](../d1-staging/phase101/first-run-setup-screen-offline.mjs)は、`setup.admin` または `setup.opening` の書込201/200、あるいは第46工程の同じoperationId監査200確定を確認したあと、READ ONLYの`readOnlyStatus`で最新状態を再取得する。

**修正前**：書込成功後に未更新・遅延したREAD ONLY応答（例：`uninitialized/generation=0`、`admin_ready/generation=1`）を返すと、古い編集画面へ戻り、新しいoperationIdの発番と架空POST候補が可能だった。第39工程のD1 CASが最後の防御を担うが、クライアントも書込成功を巻き戻してはならない。通信エラーや不正な状態応答も成功後の単調性を失わせてはいけない。

## 2. 今回の変更範囲

`saved_requires_refresh`（書込応答の成功）と `lookup_committed`（同じ操作IDによる監査確定）の後は、必ず保留中intentの `expectedGeneration+1` を**最小確認世代**とする。途中の`post_write_recheck`状態でも同じ最小世代と操作IDを保持する。

- 最小世代未満、READ ONLY通信失敗、不正な状態応答なら、`post_write_recheck`へ移る。ここではユーザーによる**READ ONLY状態再確認だけ**を許す。保存、再送、新operationId、編集・確認はすべて禁止。自動ポーリングや永久待機タイマーは追加しない。
- 最小世代以上で、かつ第101工程既定の `uninitialized/0`・`admin_ready/1`・`ready/2` の厳格な組合せが確認できた場合だけ、次の許可された段階へ進む。正常な進展には新しいopeningを自動送信しない。
- 初回の未書込READ ONLY失敗は第101品質修正どおり `blocked` とし、状態の再読取のみで復旧する。書込結果不明 `result_unknown` / `manual_review` は再送不可を維持し、READ ONLY refreshを新たに解放しない。
- UIの四種メッセージ（通信中青+スピナー／正常緑／警告黄／エラー赤）と入力の明示確認、初期0円の自動代入禁止を維持する。

変更ファイルは架空[Phase101 UI候補](../d1-staging/phase101/first-run-setup-screen-offline.mjs)、新[Phase102異常系テスト](../tests/check-d1-phase102-postcommit-readonly-reconciliation.mjs)、新[オフラインCI](../.github/workflows/d1-phase102-postcommit-readonly-guard.yml)に限定。実アプリへimportしない。

## 3. 接続契約の確認と今後のNo-Go

- [第39工程初期登録API候補](../d1-staging/phase39/initialization-api.mjs)は`setup.admin`成功に `state=admin_ready,generation=1,memberId,operationId`、`setup.opening`成功に `state=ready,generation=2,openingRowId,openingDate,amountYen,operationId` を返す。旧処理の単回bootstrap・current admin認可・D1 batchと監査/operationId制御を保護する。
- [第41工程結果照合API](../d1-staging/phase41/operation-result-api.mjs)は未発見の監査レコードを`202 pending_or_not_found`で返す。この応答は**書込み未実行の証明ではない**。監査200の`committed`だけを確定扱いし、第46工程の架空ticketと矛盾する結果なら手動監査とする。
- **未接続の設計ギャップ**：今回の `readOnlyStatus` はfixtureアダプターの注入関数であり、現業務Workerに本物の認証付きREAD ONLYセットアップ状態APIは存在しない。このUIをそのまま配信できない。将来の同一origin BFFではLINE OIDC nonce/PKCE、本人セッション・CSRF/Host、bootstrap単回鍵のサーバー保管、現行管理者のサーバー再検証、正規D1の状態READ ONLY取得、監査/セッション失効、D1排他/backupと復旧経路を独立レビューする。
- **旧D1 fixture workflow**：Phase95～99の過去の実Cloudflare Actionsを再有効化しない。元の二つのD1、業務Worker/GAS/LINE/LIFF/Pages業務コード、実管理者/実残高/本番設定に変更0。
- **データ境界**：旧Sheets/FormからD1へ移行0件・禁止、現在の47 APIは全`GAS_ONLY`。初期opening日付・金額・管理者を勝手に定義/登録しない。実LINE・実D1業務API/25日JST月次Cron・実機・本番は事前承認が必要。

## 4. テスト・完了判定

新しい架空Nodeテストは、管理者書込成功→古い0世代、開始残高書込成功→古い1/0世代、結果不明→同一操作監査確定→古い0世代、不正応答/通信断→READ ONLYのみ復旧、サーバーが先行してreadyへ進んだ場合を再現する。禁止中の追加POST=0・新operationId=0と復旧後の状態を検査する。CIは第101 UI全回帰、第39/41/46/47/48、第38の47 GAS_ONLY、収支確定順、退会、25日公開安全回帰も実施する。

**初版チェックポイント**：ブランチとテストを保存済み。PR CI、検証main統合、Pages/Workers Builds、実環境/実機は個別に確認するまで未実施とする。GitHub上のオフラインテスト成功は実同一origin BFFやCloudflare D1認証・会計デプロイ成功の代わりではない。
