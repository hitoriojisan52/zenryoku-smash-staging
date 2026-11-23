# 第113工程：初期設定Writerとreceipt鍵ID・監査sealの同一SQLite transaction架空実証

起点：2026/11/23 検証main `94bf58e1b9821411a34daa25c1466f1c5e6bd1a6`、[Phase112 PR #473](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/473)と[Issue #474](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/474)。

## 既存仕様を保護した差分

第112の架空p112_ receipt sealsは既存Phase109 Writerのcommit**後**にテストだけで作成されており、作業原子性はなかった。第113は既存[Phase109架空Writer](../d1-staging/phase109/atomic-setup-writer-offline.py)に**デフォルト無効**の2つの内部Pythonコールバックを追加し、既存の通常呼出は従来のPhase111監査ガードと動作を維持する。これはHTTP/Production/Workersの拡張pointではない。

[新Phase113隔離Writer](../d1-staging/phase113/atomic-sealed-setup-writer-offline.py)は、Phase109の**同じSQLite `BEGIN IMMEDIATE`内**で旧署名receipt/seal全件/owner/operationId/世代/結果を現在の鍵世代ごとに検証してからCASと業務証人を登録し、`commit`直前に新p112_ receipt-key-ID/audit-key-ID/別サーバー監査HMAC sealを同時INSERTする。post-insertで全履歴を再検査し、途中失敗（sealのINSERT後を含む）は**全テーブルrollback**。0→1のbootstrap admin更新では旧session失効/role-epoch変更/監査/sealを一括確定。1→2のopeningはユーザーに相当する**明示架空日付・0円を含む非負整数円**のみ一括commit。新規書込に使える鍵はactiveだけ、古いverify_only鍵はその元operationIdの厳密同一intentによる**再照合だけ**、revoked/不明鍵は全面No-Goとする。

再認証はserver-injectedの完全架空別HMACでsession/browser/CSRF/subject/role epoch/発行時刻を束縛し、5分を超える証拠、役割不一致・期限切れ/失効session・別本人を拒否。真正Web OIDC・Cookie発行ではない。鍵本体はp112_やGitHub CIの成果物に保存しない（テストの秘密でない架空文字列のみ）。raw admin氏名は意図的に監査に残さず、audit sealが保証するのはsigned receipt metadataの不変である。

## 検証と残存No-Go

[Phase113異常系回帰](../tests/check-d1-phase113-atomic-sealed-writer.py)はadmin/opening各段階のafter_state/receipt/business/witness/**after_seal**障害注入と全テーブルrollback、K1でadmin・K2でopeningの時の元adminID/元openingID再送、同一owner現行session/再認証、変更済みpayload/違うID・失効・key-ID改竄・監査不一致拒否、8競合で新admin/receipt/sealが**1件だけcommit**を架空SQLiteで検証する。Phase108〜112・101〜107/39/41/44〜48・47 GAS_ONLY/会計確定順/退会/JST25を[専用CI](../.github/workflows/d1-phase113-offline-atomic-seal.yml)で再実行する。

**達成するのはPython `sqlite3`の同一ローカルトランザクション性のみ**。実Cloudflare native D1 `batch()`/CASやWorker binding、実LINE OAuth/署名・nonce/PKCE・Host-only Secure HttpOnly Cookie/CSRF、実会員・初期残高、真正25日Cron、業務47 API移行、バックアップ・復元/端末実機/本番の証明ではない。いずれも別の事前ユーザー承認が必要。旧Google Sheets/Form→D1移行は0・禁止、47 API全GAS_ONLY。元2実D1/業務Worker/GAS/LINE/LIFF/Secrets/実管理者・金額・本番は触らない。退役Phase95〜99 Cloudflare live fixture workflowは再起動禁止。未統合保護PR #42/#96/#100/#102と親Issues #219/#227/#419は継続。

