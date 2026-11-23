# 第117工程：v2 private commitmentの再起動／結果不明時のREAD ONLY監査

起点：2026/11/23 最新main `7f2fb9cd21a0b1a89cf15a74e3f8e0661d52e6c0`、Phase116 [PR #484](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/484)・[Issue #483](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/483)、Phase115 [PR #481](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/481)、[Issue #485](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/485)。

## 変更する仕様と維持する仕様

第116の完全架空v2 SQLiteでは、初期admin/openingのraw入力を保存せず、**鍵付きcommitment+receipt+監査seal**を同一ローカルSQLite transactionに保存した。ところが元操作IDのcommit後にHTTP応答を見失った後、現在本人/再認証/保存済み監査を**一つのREAD ONLY snapshot**で照合するv2側の経路がなかった。

[新しい読取専用照合器](../d1-staging/phase117/v2-restart-receipt-readonly-offline.py)はv2現状態、全履歴commitment/receipt/audit seal、現行架空権限/owner、session/browser/CSRF/role epoch/失効/期限、5分内の別server架空HMAC再認証証拠を、一つのSQLite `BEGIN` + `mode=ro` + `query_only` snapshotで突合。**要求された元operationIdと元payloadが再提示された時だけ**、その行の過去鍵でHMAC commitmentを再計算し、全履歴HMAC linkageと整合する場合のみ `status:committed` を返す。一致しない/元ID欠落/別入力/欠損audit/失効鍵/権限失効/期限切れ/再認証不一致は `manual_review` へ閉じる。返答は全て `writeAllowed:false`・`retryAllowed:false`、**追加POST、新opId生成、過去履歴の勝手な修復・再署名を認可しない**。

[未適用p117_架空認証テーブル](../d1-staging/phase117/isolated-restart-reauth-overlay.sql)は現行bootstrap/admin grant・session期限/失効を表現するだけであり、LINE認証発行元ではない。第116Writerは変更せず、ユーザー・本物のrole/セッション更新/初期admin作成の**原子的な結合がまだない**ことを安全No-Goに残す。

## 意図的な限界・移行を認めない理由

- **v2原payloadは保存されていない**。照合時に元のpayloadが提出できない場合、commitmentが保管されていることを確認できても、元の本人入力の復元/再計算/本人真正性は証明できず`manual_review`。ある別の過去操作を検査するときも、その入力原文までは再計算しない。鍵付きHMACは保存済み証跡の一貫性を示すに過ぎない。
- このp117_ session/grantは**架空fixtureの事前注入**。実OIDC nonce/PKCE・Secure HttpOnly Cookie/CSRFとrole epochの信頼できる発行/取消をしていない。第116Writerの権限更新・旧bootstrap session失効と**同じcommitではない**。真正なDBを介した委任・ロール変更の一括トランザクションや、認証APIでのserver-only proof発行も未実装。
- `mode=ro`/SQLite WAL snapshot成功は、Cloudflare native D1のreplica一貫性、Session/bookmark、native `batch()`のCAS/rollback、独立DB export/restore、実レスポンス不明・通信断・アプリ再起動E2Eと等価ではない。真正Cloudflare D1/LINE/LIFF実機に接続しない。
- 第116 v2 はp109/p112元payload署名のv1と**非互換**。既存47 APIや旧Sheets/Formの実データをv2に移動・変換・backfillしない。未適用DDLは現2実D1/業務Worker/GASには実行しない。

## 試験と次の停止条件

[専用架空回帰](../tests/check-d1-phase117-v2-restart-readonly.py)は初期adminだけcommit時、0円openingまでcommit後の紛失応答、元admin/opening元payload再提出、失効bootstrap、新opId/変更額/氏名、5分超の再認証、session/CSRF/ブラウザー/role epoch変更、鍵revoked/unknown、commitment/receipt/seal/audit改ざん、uncommitted dirty stateの誤成功禁止、8並列READ ONLY、SQLite不変/追加DB作成0を検証する。[GitHub-only専用CI](../.github/workflows/d1-phase117-offline-v2-restart.yml)でPhase116/115/114・108〜113・101〜107と47 GAS_ONLY/会計・退会・JST25/退役fixtureガードを再実行。

**次工程候補**：真正同一origin認証の発行と最終初期管理者の権限変更/旧cookie失効、v2 commitment/receipt/監査sealを**同一Cloudflare native D1 transaction**で取り扱うデザイン上の停止条件、返答不明時の失効済session/READ ONLY再認証手順を架空のみで追加検証する。真D1 Worker/実Web OIDC/実本人・管理者/実opening/真正25日Cron/本番はそれぞれ事前承認までNo-Go。

不変：旧Sheets/Form→D1移送0/禁止、既存47業務API全GAS_ONLY、元2実D1/業務Worker/GAS/LINE/LIFF/Secrets/実本人・管理者・実金額・本番変更なし。第95〜99の退役Cloudflare実fixture workflowを再起動しない。保護PR #42/#96/#100/#102と親Issues #219/#227/#419を維持。ユーザー追加設定不要。
