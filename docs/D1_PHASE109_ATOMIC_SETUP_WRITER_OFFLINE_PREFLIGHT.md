# 第109工程：初期管理者・初期opening・操作ID監査・旧session失効の原子更新（完全架空SQLite）

起点：2026/11/23 GitHub main `607244ae7cc7c87d732daea247c0fa43b9e5e9be`、第108実装[PR #462](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/462)・最終証跡PR #463、SESSION_HANDOFF §289、[Issue #464](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/464)。

## 1. 実装目的と変更しない仕様

第108工程で作成した[単一READ ONLYスナップショット](../d1-staging/phase108/setup-session-registry-readonly-candidate.sql)は、session/ブラウザー/CSRF、現行bootstrap/admin権限、setup state/revision、完全監査履歴を1statement内で読む候補。しかし、管理者作成後の状態更新・権限変更・旧session失効・監査と、明示opening登録が同一の失敗時ロールバック境界で確定することは未検証だった。

今回追加するものは**本番や実検証D1への移行・初期化を全く行わない、独立SQLite一時ファイル専用の原子Writer候補**。現在の47業務APIは全`GAS_ONLY`、旧Sheets/Form→D1移送0・禁止、元2実D1や既存Worker/GAS/LIFF/LINE/Secrets/本番を一切変更しない。

## 2. 書込モデルの契約

[隔離p109_追加DDL](../d1-staging/phase109/isolated-setup-writer-overlay.sql)は第108の架空schemaにだけ追加する。p109_write_receipts（operationId/owner/操作種別/期待世代/コミット世代と**サーバー側鍵による入力intent HMAC**）、p109_admin_witness（**架空admin存在証人のみで実管理者の個人情報やLINE IDは保存しない**）、p109_opening_witness（架空開始日・明示非負整数円）を設ける。元の業務D1 ledger_rowsやmembersには一切INSERTしない。

[架空Python Writer](../d1-staging/phase109/atomic-setup-writer-offline.py)は架空の内部session/browser/CSRF hash（真正OAuthやCookie発行は存在しない）と、既存第108のREAD ONLY SQLを同じSQLite `BEGIN IMMEDIATE`内で評価し、現在の権限/監査証人・世代と全操作結果が一致する場合にのみ以下を同一トランザクションで処理する。

- **setup.admin**：`generation0`・bootstrap・操作履歴0件のみ、新しい管理者存在証人と一意のoperationId/intent HMACを記録。setup `generation1/admin_ready`、権限 `admin`と新role_epoch、以前のbootstrap sessionの失効、witness revision/role_epochの更新を**全部commit／全部rollback**。実際のLINE認証・管理者会員作成は未実装であり、架空admin証人がその代用として実運用できるものではない。
- **setup.opening**：新しく認証済みの同じownerのadmin session、`admin_ready/1`、元のadmin操作がcommitted/歴史completeであることを要求。アプリで明示された**有効なYYYY-MM-DD開始日と0を含む非負安全整数円**のみ、架空のopening witness、operationId/intent HMAC、setup `ready/2`、audit/witness revisionを原子的に保存。省略された日付・金額、負値、文字列の`"0"`、小数、誤暦日や新しい自動デフォルトは拒否。
- **同じ操作IDの冪等再照合**：HTTP応答を失った場合、正しい新admin sessionで同じowner・operationId・操作・期待世代・payloadが完全一致したときだけ過去のcommitted resultを返す。結果不明をPOST失敗と断定しない。同じ操作IDで異なる入力、または別operationIdによる2回目のadmin/openingは**409相当で停止**。旧bootstrap Cookieや失効したadmin Cookieでは再照合不可。暗号鍵は純架空であり公開用秘匿鍵を持ち込まない。
- **fail-closed**：期限切れ/別CSRF/role降格、欠けたhistory witness、`unknown`／`pending`・既存操作の不整合、期待世代やrevisionの競合、部分更新中のSQLエラーを拒否。結果に生LINE subject、session、CSRF、操作ID、管理者名、金額を含めない。テスト内部では操作ID/HMACを保持するが、ユーザー画面へ自動POSTや再保存を呼ばない。**Write結果に含める`writeAllowed:false`は次の操作の許可を意味しない**。

## 3. オフライン回帰と未検証事項

[Python SQLite回帰](../tests/check-d1-phase109-atomic-writer-sqlite.py)はadmin/openingのcommitを含む0→1→2、admin再認証後の旧operationId照合、opening明示0円、有効日/不正日・金額、各書込段階での障害注入と全テーブルのrollback比較、audit unknown/history不完全、旧session/CSRF失効、別入力/別IDによる再送拒否、8同時bootstrap申請の**commit 1勝・7敗**を独立一時DBで検証する。第108のSELECT候補で読後の状態/監査の同値性を確認する。

[専用GitHub-only CI](../.github/workflows/d1-phase109-offline-atomic-setup-writer.yml)は第109・108・101〜107・39/41/44〜48、47 API GAS_ONLY、会計確定順/退会/25日安全回帰を実行する。CIは公開Repositoryの架空値だけを使い、Cloudflare API・LINE OIDC・Secrets・既存D1・Google原本へ一切接続しない。

**重要な未達/要別途事前承認事項**：SQLite`BEGIN IMMEDIATE`による書込直列化はCloudflare D1 native `batch()`/CAS/監査rollbackの保証ではない。本物の署名付きLINE Web OIDC nonce/PKCE・HttpOnly Secure Cookie/CSRFとその失効、D1原子SQLとメンバー/会計実テーブルの正規監査、初期管理者の本人・権限の安全な取得、正式なopening日付/金額の利用者操作、実D1バックアップ/復元/LIFF実機、JST25日Cron、本番は別承認。過去95〜99の終了したCloudflare実fixture workflowsを再起動しない。保護PR #42/#96/#100/#102、親Issues #219/#227/#419を維持する。

**初回チェックポイント**：本文初版ではSQL・Python・CI・設計を作業ブランチへ保存したのみ。PR CI/main統合/Pages/Workers Builds/実機の成功を先取りしない。
