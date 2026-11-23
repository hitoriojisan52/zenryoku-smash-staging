# 第112工程：初回管理者・opening監査の鍵世代/再認証/署名付きreceiptのREAD ONLY架空検証

起点：2026/11/23 最新main `2fed2586badf8b2734ba6357bc34ca39d20ba5bd`、第110/111 [PR #468](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/468)・[#470](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/470)、[引継ぎ§295](SESSION_HANDOFF.md)、[Issue #472](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/472)。

## 前提／真に改善する境界

第111の架空Writerでは`_verify_existing_artifacts`が**過去openingのintent HMACを今回渡された一つの鍵**で再検算する。admin→opening間で鍵更新したケースを扱うと旧adminの再送が正しく照合できなくなる。第110のREAD ONLY照合もキー世代を永続束縛していない。**これらの単一鍵実装に実鍵ローテーションを適用してはいけない**。

本工程では、新[非適用p112_候補テーブル](../d1-staging/phase112/isolated-key-seal-overlay.sql)と[完全架空READ ONLY検証器](../d1-staging/phase112/key-epoch-restart-readonly-offline.py)を追加する。各operationIdのintent鍵ID・監査seal鍵ID・監査seal HMACを紐付け、監査sealはサーバー側の**独立した監査鍵**を用いて、receipt HMAC・key ID・owner・操作種別・期待世代・結果・コミット世代を署名する。鍵本体はDBに保持せず、試験内のserver-injected keyringでのみ検証する。過去鍵のverify_onlyは**照合専用**、revoked・不明鍵・古い鍵へ自動再署名は禁止。

Phase108の単一内部SQLで現在session/ブラウザー/CSRF・role/epoch・history witnessを確認し、**同じSQLite read-only transaction**で全operation/receipt/seal/admin/opening witnessを照合する。再認証は架空の別server鍵によるHMACでsession/browser/CSRF/actor/role epoch/発行時刻に結合し、5分を超えるか別sessionなら拒否。これは**真のLINE Web OIDC/実Cookie/CSRF発行を行うものではなく、サーバー発行を模擬するオフライン材料**。

要求された元operationId/元intentのHMACだけ検証して`status:committed`を返す。誤ID/別入力・失効鍵/role降格・欠損audit/seal/witness/監査HMAC変更、未認証/期限切れは`manual_review`。いずれも `writeAllowed:false`、`retryAllowed:false` のままで新POST・新操作IDを認可しない。**adminの原氏名・カナは保持しない**ため、別操作のopeningを照合する際にadminの原入力を完全再検証したとは主張できない。監査sealが意味するのは、委任された秘密鍵で保護されたcommit時receiptメタデータの不変性のみ。admin元入力の再照合には元payloadが必要。

## 第112工程で残る重要なNo-Go（未解決の構造問題）

**このp112_テーブルは本当のWriterには接続しない。** 旧Phase109 Writerのcommitとp112_ sealを試験コードであとから作成するため、**2テーブルの原子性は実証されていない**。実業務化では操作/監査/receipt/鍵世代/seal/admin+opening business witnessを**一つのnative D1 transaction内**で保存し、途中失敗はすべてrollbackする必要がある。旧writerを後付けp112_情報で「鍵更新対応完了」と扱わない。欠損sealは補修や推測backfillをせずmanual_reviewに止める。

後続では、native D1 writer内の原子的key-ID/seal保存設計、秘密鍵の安全な世代管理・更新時の過去鍵照合停止条件、真正LINE署名付きOIDC nonce/PKCE・Secure HttpOnly Cookie/CSRF・実D1バックアップ復元・管理者初期入力と監査を個別承認のうえ検証する。

## オフライン試験と保護

[新しい回帰](../tests/check-d1-phase112-key-epoch-readonly.py)と[専用CI](../.github/workflows/d1-phase112-offline-key-epoch.yml)で、架空adminをK1、明示0円のopeningをK2で生成し、K1 verify_only/K2 activeで**読み取り専用のみ成功**、既存単一鍵writerによる旧admin再照合はNo-Goを確認。過去鍵revoked・欠損seal・未知/降格鍵・監査seal改ざん・旧session/不正CSRF/役割epoch・5分超の再認証を全拒否し、SQLite不変を検証。Phase108〜111/101〜107/39/41/44〜48/47 GAS_ONLY/収支・退会・25日を回帰。

旧Sheets/Form→D1移送0・禁止。47業務APIは全GAS_ONLY。既存の2実D1、業務Worker/GAS/LINE/LIFF/Secrets、実管理者/実opening/本番には手を加えない。第95〜99工程の退役Cloudflare実fixture workflowは絶対再起動しない。未統合保護PR #42/#96/#100/#102と親Issues #219/#227/#419を維持する。
