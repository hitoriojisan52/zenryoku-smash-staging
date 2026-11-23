# 第116工程：管理者氏名を永続保存しない鍵付きintent commitmentと監査再検算の架空SQLite検証

起点：2026/11/23検証main f1e2a7ae2ed6bed1fef4cfbe344e73dde9919290、第115 [PR #481](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/481)と引継ぎ§302、[Issue #483](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/483)。

## 対象と意図

第114・115工程の現行p109 receipt HMACは元payload全体に署名するが、過去admin raw表示名・フリガナは永続化されていない。監査sealだけでは過去payload全体のHMACを再計算できず、かといって元admin PIIを安易に長期保管したくない。

[完全架空・未適用のp116_ DDL](../d1-staging/phase116/isolated-privacy-commitment-overlay.sql)と[SQLite専用Writer](../d1-staging/phase116/privacy-intent-commitment-offline.py)では、次の**別version v2**を隔離実装する。

- 作成時だけ架空raw payloadから独立server秘密鍵のHMAC-SHA256 commitmentを作る。安易な公開SHA256なら辞書攻撃で名前等を推測できるため不採用。元admin氏名・カナ等の文字列はp116_ DBへ保存しない。
- 別のintent鍵で署名したreceipt HMACをcommitment Mac+key IDに結合し、さらに監査鍵のHMAC sealでoperationId/owner/stage/receipt/key世代を結合する。元のraw payloadを消した後も保存済みcommitmentとreceipt/sealの改ざんは各履歴鍵で検出できる候補。
- 独立commitment/receipt/audit鍵の各ringはactiveが必ず1本。古いverify_onlyは過去署名を再検算できるが新規署名は不可。revoked/unknown/重複activeはfail closed。
- 同一ローカルSQLite BEGIN IMMEDIATEで過去履歴・owner・stateを検証してからCAS、commitment/receipt/seal/audit witnessを同時書込し、後段で全履歴を再検算。CAS0、途中故障・8並列競合は全面rollback/勝者1件。
- [オフライン回帰](../tests/check-d1-phase116-privacy-commitment-offline.py)は平文氏名不保存、鍵変更と失効/監査改竄/別owner/不正日付/金額、更新段階別rollback、8並列一勝を確認する。[専用CI](../.github/workflows/d1-phase116-offline-privacy-commitment.yml)はPhase115/114/108〜113と既存GAS_ONLY・会計・退会・25日/退役ジョブ回帰も実行。

## できないこと（移行・実接続No-Go）

- **過去admin本人が当時入力した原文の真正性を証明するわけではない**。元payloadを削除すれば原文を再計算することは不可能。v2の監査は、作成時に生成した鍵付きcommitmentが後日改変されていないこととreceipt/sealの関係を検証するに限る。原文再取得/開示要求への応答や運用上の保存要件は別判断。
- このv2 HMAC形式は既存p109/p112の原payload MAC **と互換しない**。旧receipt・sealを新形式として検証・一括変換・旧名簿移行しない。既存第113/115と自動結合しておらず、別fixture/schemeの候補のみ。
- 現実の本人認証/同一origin Cookie/CSRF/役割/再認証発行元、native D1 batch/zero-row CAS・read replica・失敗後結果不明/バックアップは未実装/未検証。SQLite BEGIN IMMEDIATEの成功はCloudflare native業務成功ではない。
- 本実装の検証キー・admin payloadはすべて架空文字列・Buffer/bytes、セキュリティ証明済み実鍵ではない。実PII、Secret、現行D1/GAS/Workerに接続しない。

**安全境界維持**：旧Sheets/Form→D1移送0禁止、既存47業務API全GAS_ONLY、元2実D1/業務Worker/GAS/LINE/LIFF/Secrets/実会員・初期admin・初期残高/本番は不変更。Cloudflare/実D1接続・実初期登録/バックアップ/本番はいずれもユーザー別事前承認。Phase95〜99退役実Cloudflare fixture再起動禁止、親Issues #219/#227/#419 open、保護PR #42/#96/#100/#102未統合。
