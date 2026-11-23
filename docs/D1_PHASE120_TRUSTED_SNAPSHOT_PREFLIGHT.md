# D1 第120工程：架空server-only鍵と認証・監査の同一SQLite snapshot/CAS

2026/11/23基準main `692f0d784f4940b389f6f520e2a9e51d94449fa9`、[第119仕様](D1_PHASE119_V2_BATCH_CAS_PREFLIGHT.md)／[引継ぎ§308](SESSION_HANDOFF.md)、[Issue #502](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/502)。**実Cloudflare D1・LINE OIDC・本人/実管理者/実残高・本番の導入は未承認。**

## 第119工程に残った危険と今回の実装範囲

第119のSQLite/SQLプランは、呼出し側が正しい64桁MAC・role/subject・session・reauthを渡した前提で`preflight→CAS+changes()バリア→commitment/audit→権限/session→postguard`を実行する。このままHTTP公開すると、ブラウザーから任意の64桁値を署名として投入でき、現行利用者の本人確認も不要になる。**Phase119単独を本業務APIへ接続するのはNo-Go**。

[第120独立架空Pythonラッパー](../d1-staging/phase120/trusted-v2-snapshot-offline.py)は、入力を厳格に分割する。

1. **非信頼の`intent`**：`operation`、`operationId`、`payload`の3項目のみ。role、actor、subjectHash、session、CSRF、MAC、署名鍵、epochなどの余剰キーはDB open前に拒否。
2. **架空サーバー側`trusted` / `rings` / `reauth_key`**：テストコードからのみ供給する。役割・現セッション/有効期限・ブラウザ/CSRFハッシュ・5分以内のHMAC再認証、旧セッション失効を**同一SQLite BEGIN IMMEDIATE内**で再検査。これらは**実LINE/OIDC/認証済みissuerではない**。Pythonのcallable引数は攻撃者に公開してはならず、実HTTP/BFF採用を明示的に禁止する。
3. **署名生成**：使用可能な唯一のactive架空キーでp116 v2 commitment→receipt→audit sealをサーバー側だけで生成し、[p119 plan](../d1-staging/phase119/v2-batch-auth-audit-plan-offline.py)へ渡す。過去履歴は旧キー`verify_only`で検証（`revoked`なら拒否）。p119のコード/設定は変更しない。
4. **書込前・コミット前の単一snapshot検証**：従来のp116 `history_check`（**全履歴のreceipt/audit seal HMAC照合**）とp119全`preflight`/DML`changes()`/final証跡・件数、正確な**6テーブル**のみを同じ書込txで検証。各段faultや0件DMLエラーは全rollback。初期adminで`bootstrap→admin`、旧session失効、新sessionが監査と同じcommit。opening段階は現adminロールのまま署名・監査を追加（この検証には実opening額の保存なし）。
5. **結果不明時のREAD ONLY**：新しい独立`readonly_reconcile`はSQLite `mode=ro` + `PRAGMA query_only` + `BEGIN`で同じ6表/全署名履歴/全バリア/現active adminセッション/5分再認証を確認し、**元操作ID・元入力の鍵付きcommitmentが一致**する場合だけ`committed`を返す。他は`manual_review`。**どの結果でも`writeAllowed:false, retryAllowed:false`**。既存Phase117 readerの5表schema whitelistは変更せず、未知の第6表は引き続き拒否。
6. **安全の限界**：p116歴史commitmentには管理者名の原文を保持しないため、全歴史MACは署名済みのcommitment/receipt/sealの整合性を検証するが、**過去の原文をゼロから復元・独立証明することはできない**。再提示された元入力だけ再計算して照合可能。架空の`trusted`を攻撃者が偽造できる実環境なら権限は成立しない。

## 回帰・停止条件

[第120専用回帰](../tests/check-d1-phase120-trusted-snapshot-offline.py)は、完全な一時SQLiteの初期状態から非信頼クライアント余剰キー/無効payload、偽subject/actor/session/CSRF/epoch/期限切れproof、MAC改ざん・旧鍵revoke、失効/欠損audit、未知table、SQL全段faultとtriggerによる0件DML、8並列1勝、結果不明時READ ONLY元ID＋元payload一致・再POST禁止・DB不変を確認する。[専用CI](../.github/workflows/d1-phase120-offline-trusted-snapshot.yml)で第119〜108のauth・会計・退会・47 GAS_ONLY・25日仕様・退役実Cloudflare fixture停止の回帰を継続。

**未解消No-Go（実移行より前に不可欠）**
- 真正LINE OIDC nonce/state/PKCE、同一origin BFF、Cookie `Secure; HttpOnly`の発行/失効、CSRF検証、再認証issuer、実個人権限と秘密鍵の配置・回転/保護。架空ticketや固定鍵を実環境へ転用禁止。
- Cloudflare native `D1Database.batch()`での暗号学的preflight→CAS barrier原子性、強整合READ/replica session bookmarks、結果不明時の同期/復元・Time Travel/バックアップとcleanupを未検証。SQLite `BEGIN IMMEDIATE`はその証明ではない。
- 初期実管理者の本人確認と登録承認、実opening日付・円の新UI入力/保存、収支確定順・負残高・監査の正本業務一致は未実装/未検証。原文の非保持と管理者氏名利用の両立は別設計が必要。
- 偽server-context / 秘密鍵 / MAC をクライアント入力に再露出する実装や、単純なp119 planを実BFFへ直接公開することは禁止。v1署名/旧Sheets実データのv2自動変換・backfillも禁止。

## 既存仕様・環境保護

旧Sheets/フォームからのD1移送**0件・禁止**、47業務APIすべて`GAS_ONLY`。既存の会計確定順/残高、集金、退会、試合の監査/排他、25日自動受付を変更しない。元2実D1、現行業務Worker/GAS/LINE/LIFF/Secrets、実本人/実管理者・実残高、本番は操作なし。第95〜99実Cloudflare fixture workflowは退役状態のまま。未統合PR #42/#96/#100/#102と実接続親Issue #219/#227/#419は継続。

次工程候補：**架空サーバー証拠の発行とnative D1での同一時点の強整合READ/CAS・署名検証を結ぶ設計レビュー**。実接続/本番はユーザー個別事前承認の上で別タスクとする。
