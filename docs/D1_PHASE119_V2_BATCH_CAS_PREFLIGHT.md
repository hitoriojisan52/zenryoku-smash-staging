# D1 第119工程：v2認証・監査の依存SQL / CAS 0件バリア（完全架空・オフライン）

2026/11/23。基準main `48c3ba99353bb0a14046ab77a4e2a8468ddfd04b`、[第118設計](D1_PHASE118_ATOMIC_AUTH_V2_PREFLIGHT.md)、[第117 READ ONLY結果不明照合](D1_PHASE117_V2_RESTART_READONLY_PREFLIGHT.md)、[Issue #499](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/499)。

## 変更したこと（業務システムには接続しない）

- [純Python SQL plan](../d1-staging/phase119/v2-batch-auth-audit-plan-offline.py)は、元のp116 v2 `p116_state/commitments/audit`とp117架空grant/sessionを更新する**準備済みSQL + bound paramsの順序だけ**を構成する。Cloudflare Worker、D1 native binding、APIルート、real cookieには取り込まない。実DB `migrations/` にSQLを追加せず、[p119独立overlay](../d1-staging/phase119/isolated-v2-batch-barrier-overlay.sql)はテスト用のみ。
- 原子的な順序：**preflight SQL条件 → state CAS → 1件確認CHECK → v2 commitment → 1件確認 → audit → 1件確認 → （初期adminのみ）grant CAS → 1件確認 → 旧session失効CAS → 1件確認 → 新session追加 → 1件確認 → post-state SQL条件**。全段階は一つのSQLite `BEGIN IMMEDIATE`でのみ実行する。
- `UPDATE ... WHERE`が0件でもSQL本体は成功するため、直後に`INSERT INTO p119_barriers(..., changes())`を置く。`CHECK(changed=1)`違反で**SQLエラーとして全トランザクションrollback**する構成。INSERTの`RAISE(IGNORE)`で0件になっても同様。間にログや他のDMLを挟むと`changes()`意味が変わるため、SQL配列の分割や順序変更は禁止。これはD1向け**設計仮説**であり、native D1 APIでの実証ではない。
- 第0段階は単一bootstrap grant/current sessionを同じSQL snapshotで確認し、v2署名メタデータ/監査とadmin昇格・旧sessionのrevoke・新sessionをまとめる。第1段階（opening）はadmin role/sessionを条件付き検査し、前adminのopId+MAC値と監査を比較したうえでv2次署名証跡を登録する。**この架空batch planは実際のopening日付/金額・会計残高を記録しない**。初期残高API完成を意味しない。
- [専用回帰](../tests/check-d1-phase119-v2-batch-auth-offline.py)はp116/p117現行架空schemaにp119検証テーブルのみを加えて、全fault rollback、triggerの0件DML、偽session/期限/role/過去MAC、不正入力、再POST拒否、元opId READ ONLY、8同時書込1件成功、p116 v2全履歴MACと原名の不保存を確認する。**既存Phase117 READ ONLY照合器は未知テーブルを安全拒否する厳密な5表許可方式のため、本p119の6表DBは従来のPhase117 readerでは明示的にmanual_reviewになる。従来readerの安全制限は変更せず、p119専用の架空READ ONLY検査で6表と全バリア証拠の存在・元入力HMACを確認**する。これは真正サーバー再認証の代替ではなく、Phase120以降のネイティブ読取統合は未解決。

## Native接続に向けた重大No-Go（本工程では未解決）

1. **真正認証と署名の未実装**：プランの全context・MAC・session・epochは信頼された架空テストコードから渡す。本人がこれをHTTPで自己申告できる構造は危険。実OIDC nonce/PKCE、ホスト限定Secure/HttpOnly Cookie、CSRF発行/拒否、5分以内の再認証証拠、server-onlyキーの実管理、失効とK1 verify-only/K2 activeの検査は**このSQL planでは実装していない**。引数検証があることを「実本人認証済み」と表示してはならない。
2. **履歴MACのtransaction内再検証なし**：本planのprior commitment/receipt/sealは**架空信頼済み入力とのSQL同値比較のみ**。p116 `history_check`の全歴史暗号学的検査をD1ネイティブ単一transactionに置き換えていない。実移行時は、強整合READで検証した版・署名対象とwrite同時性を保証する別途設計が必要。署名値が形だけ64hexなら任意値で成功可能なので、現在のplanを実業務の認可/監査署名器に接続禁止。
3. **D1固有API・異常復元未検証**：本検証はローカルPython `sqlite3` の `BEGIN IMMEDIATE` と `changes()`/CHECKのみ。Cloudflare native `D1Database.batch()` のバリア真正性、read replica/session bookmark/強整合READ、同時HTTP/途中応答喪失、バックアップ/Time Travel/別DB restore、nativeの監査HMAC/trigger挙動を証明しない。実native検証には事前承認と完全独立・破棄可能fixtureが必要。
4. **privacy/会計の未完成**：p116は管理者の生氏名・フリガナを保持せず、過去入力は生値なしに再構成できない。この計画は会計金額を保持しないため、実initial opening円・開催日・収支残高、日付→kind→rowId確定順の採用済み業務実装と同一ではない。原値の新規アプリ画面入力は別承認・別工程。旧v1監査を無断v2化・backfillしない。
5. **結果不明**：再送による二重反映を試みず、元operationId/元payloadと現在の本人/role/sessionで[Phase117 READ ONLY](../d1-staging/phase117/v2-restart-receipt-readonly-offline.py)照合する。結果が未確認・署名不一致・権限失効なら`manual_review`か拒否で、書込再試行しない。

## 確定仕様の保持

- 新D1はアプリから**新規入力**する構成。旧Google Sheets/フォーム・13シート/2シートからのデータ移行は**0件・禁止**。[現行承認方針](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)を正本とする。
- 既存47業務APIはすべて`GAS_ONLY`。現行会計の負残高を含む残高計算・確定順・集金・退会・試合・本人認証・操作ID等の確定業務仕様を変更しない。
- 元2実D1、旧業務Worker、GAS、LINE/LIFF、Pages、既存URL/Secrets、実本人/管理者、実残高、本番デプロイに操作しない。退役第95〜99工程のCloudflare実fixture workflowを再稼働しない。保護未統合PR #42/#96/#100/#102、親Issue #219/#227/#419を開いたまま維持。
- GitHub CI `d1-phase119-offline-v2-batch.yml`は**offlineのみ**。CI/Pages/既存Workers Buildsの配信成功と「D1 native/認証E2E成功」は別。実Cloudflare、実LINE、実個人情報、実金額、本番はすべて事前承認制。

## 次の工程候補

第120以降は、実nativeで必要となる**強整合読取→歴史HMAC検証→同じsnapshotのCAS/全件監査**をアプリの信頼境界に結びつける方法を完全架空で安全レビューする。特に署名が形だけ正しい偽造値をD1に保存しない条件、実金額入力・真正セッション発行と権限/監査の原子的な設計、`batch()`が変化件数0を安全に失敗伝播できることがNo-Go解消条件である。個別事前承認までは実接続しない。
