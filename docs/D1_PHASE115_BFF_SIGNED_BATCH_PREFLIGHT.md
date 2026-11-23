# 第115工程：完全架空BFFの再認証・receipt/seal署名をPhase114 batch入力へ結合

2026/11/23起点：main 24a6e17c8e4871ccbed95b8f30f2732d1271e592、第114 [PR #478](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/478)、引継ぎ§301、[Issue #480](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/480)。

## 目的・実装（オフライン専用）

第113 Python writerは同一SQLiteトランザクション内で再認証/鍵HMAC/監査seal検証を実現した。第114 JS pure batch SQL planは receiptMac/sealMac/owner/role が本物のサーバーによって検証済みであると仮定した。今回の [完全架空の署名アダプター](../d1-staging/phase115/synthetic-bff-signed-batch-offline.mjs) は、その仮定のうち **Nodeオフラインでモデル化できる一部だけ** を補う。

- 架空ブラウザーrequestをoperation/operationId/payloadに限定。subject/actor/session/CSRF/role/epoch/key ID/MACをクライアントから受け付けない。
- **架空のサーバー注入**state/session/reauthと鍵リングを検査。未失効/期限内、owner一致、role epoch/registry revision、history complete、同session/CSRF/roleに結びつく5分以内の別HMAC再認証証拠を満たさなければSQL planを作成しない。
- intent鍵とaudit鍵は別管理。各ringのactive鍵は1本のみとし新規receipt/seal HMAC-SHA256を発行。verify_onlyは歴史署名のREAD ONLY検算のみ。revoked/unknown/重複active/不足鍵はfail closed。
- 第109/112 Python HMACに合わせて、UTF-8、配列・sort_keys相当のJSONと同じ内容のHMACを使用。stage1は過去admin receipt/seal/key IDをオフライン事前検算し、第114のCASバリアSQL planに注入。
- [異常系回帰](../tests/check-d1-phase115-bff-signing-offline.mjs)でクライアント偽装・期限切れ/取消session・CSRF/owner違い・再認証署名破損/超過・ロール/epoch/監査改変・金額/うるう日・鍵世代変更を確認。[GitHub-only CI](../.github/workflows/d1-phase115-offline-bff-signing.yml)は第114以前の監査・会計・退会・25日・退役fixture安全ガードも実行。

## 未解決の信頼境界

1. server引数自体が信頼済みという**架空前提**。真正LINE OIDC nonce/PKCE、Secure HttpOnly Host-only Cookie/CSRF、実権限・再認証証明の安全な発行元は未実装。HTTPからの値をserver引数へ流し込むのは認証バイパスになるため実Workerにそのまま転用禁止。
2. 過去admin raw payloadは第114の証跡では永続保存していない。過去admin receipt HMACは監査sealに結合されるが、元admin表示情報の完全復元・原文HMAC再検算まではできない。履歴行の数・署名済み原文コミットメント・個人情報保護の設計は別工程。
3. BFFの事前READ/HMACとnative D1 batchの間にはTOCTOUが残る。第114 CASは条件付きUPDATEが0件のローカルSQLite rollbackを検証した**候補**であり、Cloudflare native atomicity、全履歴の同一transaction検算、read replica/Session consistency、結果不明時の元operationId照合/backup復元は別の実証・承認が必要。
4. テストに用いるadmin氏名・日付・0円・鍵Bufferは全て架空。実データ/実Secretsは記録・使用しない。実接続・本番公開に必要な認証発行/鍵運用と監査設計はNo-Go維持。

**絶対保護**：旧Sheets/Form→D1移送禁止（0件）、既存47業務APIすべてGAS_ONLY。元2実D1・既存業務Worker/GAS/LINE/LIFF/Secrets・実会員/初期管理者/実残高・本番を変更しない。退役Phase95〜99の実Cloudflare workflowは再起動禁止。保護PR #42/#96/#100/#102と親Issues #219/#227/#419 open維持。実独立Worker/D1 native接続や実バックアップ・本番は各々ユーザーの事前承認制。
