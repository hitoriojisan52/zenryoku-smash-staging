# 第114工程：native D1 batchのCAS0件ガードと独立DB復元の完全架空オフライン互換性検証

起点：2026/11/23 main `f60edd4007269db39184adca6fef7a380f7b04a2`、第113 [PR #475](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/475)、[引継ぎ§299](SESSION_HANDOFF.md)、[Issue #477](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/477)。

## 1. Cloudflare公式資料で再確認した移植ギャップ

- D1 Worker Bindingの[公式`D1Database.batch()`資料](https://developers.cloudflare.com/d1/worker-api/d1-database/)では、prepared statementsを順序どおり**一つのSQLトランザクション**として実行し、SQLエラー時はbatch全体のrollback対象とされる。だが**条件付きUPDATEが0件変更ならSQLとして成功**なので、権限・期待revision不一致を捕捉しないまま次のoperation/receipt/監査sealをINSERTすることを防止する必要がある。Python `BEGIN IMMEDIATE`・動的callbackをそのままD1 `batch()`へ移せない。
- D1の[公式Time Travel/バックアップ](https://developers.cloudflare.com/d1/reference/time-travel/)は、対応するデータベースを特定時点へ戻せるが、**restoreはin-place上書き**の破壊的操作。DB backend `production`/旧`alpha`で復旧方法も異なり、保存期間はプラン等で変わる。元の2 D1や既存業務DBでは絶対試さない。独立する2つの新規破棄可能D1へのexport/importは、必要な場合でも別の事前承認が必要。
- Phase113のPython `sqlite3`同一connection内での再認証HMAC/歴史seal検証とSQL writeのatomicityは、D1 worker JavaScriptで事前readしてから`batch()`すれば同等になる**わけではない**。特に**監査HMAC・元payload・現在のrole/session照合**のサーバー証明、metadataの署名発行前後、結果不明時の元ID READ ONLY再照合が本物のnative D1+BFFで必要となる。

## 2. 今回の新規差分：未適用・完全架空

[Phase114専用の未適用表](../d1-staging/phase114/isolated-batch-barrier-overlay.sql)には`p114_fixture_identity`（固定DISPOSABLE marker・run ID）と、`p114_cas_barriers`（operationIdと変更種別ごと`changed_count=1`制約）だけを置く。

[JavaScript純粋SQL plan](../d1-staging/phase114/d1-batch-contract-offline.mjs)は、**事前にサーバーが検証・署名した架空引数だけ**を受け、stage0(admin)・stage1(opening)の条件付きstate/role/session/registry UPDATEの**直後に** `INSERT ... changes()` を付ける。更新0件なら`CHECK(changed_count=1)`例外で後続receipt/sealを含む一括rollback。更新対象のsession/CSRF/browser/owner/role epoch/history witnessを同じstate CAS SQLで再チェックし、stage1は過去adminの元operationId/receipt HMAC/seal/鍵IDの現在値と予め検証した期待値を同じbatch SQL内で突合する。adminのrole epoch変更/旧bootstrap session失効も変更件数1を強制。既存47業務APIには接続しない。

[Pythonローカル回帰](../tests/check-d1-phase114-batch-restore-offline.py)は上記SQL planをNodeで生成し、ローカルSQLite `BEGIN IMMEDIATE`でD1の順次SQL実行を模擬。admin/opening各SQL段階に障害を注入し、操作/receipt/seal/業務証人まで全面rollbackを期待。0件state/grant/session/registry変更、期限切れ/失効session/異なるCSRF・owner・旧admin seal不一致、二重ID/別ID、8並列一勝、架空0円・架空うるう日を検証する。

[独立ローカルバックアップ/照合器](../d1-staging/phase114/disposable-backup-attest-offline.py)は**呼出し元のtempfile直下の固定名** `SYN-p114-primary.sqlite` だけを読み取り専用で取得し、`SYN-p114-restore.sqlite`が未存在なら別DBに`sqlite3.backup()`。事前のrun-ID/固定marker/11表schema・`PRAGMA integrity_check`/FKと全行SHA256 digest、復元先の同一性、元DBの事後不変を検証。別run ID/違うdirectory/既存restore上書き/シンボリックリンク/復元後改竄をfail closed。**これはCloudflare D1 `export`/`import`/Time Travelの実証ではない**。データは100%架空、実金額・個人情報0。

## 3. 未達のNative試験を明確にする停止条件／将来の新規承認範囲

- **今回の成功表現はPython/SQLite+Node純粋SQL planのオフライン互換性に限定**。Cloudflare native `D1Database.batch()`で`changes()`を一つ前のUPDATEの件数として保持しCHECKでbatch全体rollbackするか、パラメータ型・主DB/replica一貫性・8 parallel CAS・replay/response timeoutをこの工程は実証しない。次に実試験が必要な場合は、**退役Phase95〜99とは別**の専用短期権限/新規DISPOSABLE Worker・run-ID新規D1×2について、作成前にユーザーから範囲とcleanupの事前承認を得る。
- **署名の発行に未実装部分あり**：この純粋planは`receiptMac`/`sealMac`を**本物の認証されたサーバーから既に検証済みと仮定**する。ブラウザーから送られたHMAC・subjectHash・roleEpoch・key IDを信用してはいけない。HMACが元のoperationId/owner/stage/intent/現行鍵に一致するか、古い過去監査を安全に再検算するサーバー実装は未完成。Phase113ほどのsecurity proofを本工程で主張しない。
- **実接続する前に必要**：同一origin OIDC nonce/PKCE・Secure HttpOnly Cookie/CSRF・現行role epochの本物の再認証検証、D1 read replica/セッションの順序一貫性とnative batch原子CAS、server-only署名鍵のverify_only/active/失効管理、結果不明は元operationIdをREAD ONLYで照合して新POSTしない、独立新D1のschema/ownership/export→別新D1 restore全表一致・snapshot検証・確実なcleanup、異常時は全停止、WorkersやSecrets残存の監査、実機E2E。
- 事前承認なしで現行の業務Worker/LIFF/Pages API/GASを変更しない。**旧Sheets/Form→D1移送0/禁止、47全API GAS_ONLY、元2実D1/実会員・初期管理者・実残高/本番無変更**。退役Phase95〜99 Cloudflare live workflowsを再有効化しない。保護PR #42/#96/#100/#102、親Issue #219/#227/#419 open維持。今回ユーザー追加作業なし。

## 4. オフラインCI

専用[GitHub-only workflow](../.github/workflows/d1-phase114-offline-native-compatibility.yml)はSecrets/Cloudflare API一切不要。Phase114 + Phase108〜113 + 101〜107 +39/41/44〜48 + 47 GAS_ONLY/会計確定順/退会/25日/退役fixtureガードの回帰を実行。CI successは実native/cloud/local実機/本番の証明としない。
