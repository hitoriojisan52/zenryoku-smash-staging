# D1 第118工程：完全架空 v2 Writerの初期管理者/セッション/監査を同一SQLite transactionへ統合

2026/11/23起点：main d25487e7dacb976b203ad58788376db83c408784、第117 [PR #487](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/487)・§305、第116 [PR #484](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/484)、[Issue #491](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/491)。

## 前工程の危険な隙間をどう閉じたか（架空SQLite限定）

第116のv2 Writerがstate/receipt/commitment/auditを同一BEGIN IMMEDIATEで登録し、第117がp117_の権限・sessionから元操作をREAD ONLY照合した。しかし第117のadminロール付与/旧session失効/新session発行は**Writerのcommit後に別トランザクションで行うfixture**だった。応答喪失や障害で「会計・管理者登録が確定したが権限だけ古い」「admin権限だけ上がり監査がない」状態を許し得る。

今回の[独立Phase118 adapter](../d1-staging/phase118/atomic-authorized-v2-writer-offline.py)は[Phase116架空Writer](../d1-staging/phase116/privacy-intent-commitment-offline.py)へPRIVATE/internalコールバックを**両方デフォルトNone**で追加し、その**同一SQLite BEGIN IMMEDIATE**の中で：
- state・全歴史v2 audit/checksumを検証し、同じ接続でp117 grant/current-session/role epoch/owner/CSRF/browser/失効/期限と5分以内の架空HMAC再認証を検証。外部スナップショットに依存した事前READから更新へ飛ばない。
- admin初回（0→1）では通常のp116 v2 commitment/receipt/audit sealと同じトランザクションにp117 bootstrap→admin役割世代変更、旧bootstrap session失効、新admin session追加を含め、各条件付きUPDATEの変更数1を厳格に判定する。
- 開始残高登録（1→2）は既存p116 receipt/sealと今の有効admin sessionを同じ書込みtransactionで照合し、ロール/セッションは変更しない。
- admin氏名/フリガナはp116 DBに保存しない（キー付きcommitmentのみ）。過去K1 verify_only履歴と新K2 active書込みを分離、過去原payloadを保存していないので当時の入力そのものの復元は不可能。

[Phase118完全架空回帰](../tests/check-d1-phase118-atomic-auth-sqlite.py)は第116の従来呼び出し（hookなし）を維持した上、auth・state・receipt・監査の途中故障全rollback、期限切れsession/role変更/改ざん/鍵失効、8並列初期管理者登録1勝、新admin sessionからの第117元operationId READ ONLY照合、旧session拒否、opening=0円を確認する。専用[GitHub-only CI](../.github/workflows/d1-phase118-offline-atomic-auth.yml)にはPhase117〜108と従来47 GAS_ONLY/会計確定順/退会/JST25/退役workflowガード回帰を含める。

## 絶対No-Go・実接続に未達な条件

1. **架空データ限定**。Phase118引数を本人のクライアントが注入できる実BFFにそのまま流用してはならない。真正LINE OIDC nonce/PKCE、Secure HttpOnly Host-only Cookie、CSRFトークンの発行/失効、新admin sessionと再認証の真正な発行元は設計していない。架空server-only reauth keyをGitHubコードや本番に使わない。
2. **SQLite BEGIN IMMEDIATEはCloudflare native D1のtransaction APIと異なる**。第114 D1風batch CAS0件・鍵ringとrollbackを実nativeで一括保証できるとみなさない。read replica/session bookmark/強整合READ、native CAS barrier、Time Travel/backup・結果不明回復・独立Workerは未実装/未実証。
3. **第116 v2は旧p109/p112の原文HMACと非互換**。既存監査やGAS APIを新v2へ変換/移行/自動backfillしない。新raw管理者名をDBへ保存しないことと、古い原文を後日証明できることは両立しない。
4. **実初期管理者と実残高はユーザー未承認**。旧Sheets/Form→D1移送0/禁止、現47業務API GAS_ONLY。元2実D1/業務Worker/GAS/LINE/LIFF/Secrets/実本人・管理者・初期残高/本番は変更しない。Phase95〜99退役Cloudflare live fixtureを再起動しない。保護PR #42/#96/#100/#102と親Issues #219/#227/#419を維持。実Cloudflare/LINE/本番は個別事前承認までNo-Go。

次の工程候補：実native D1を想定した状態/権限/session/監査の依存SQL・CAS barrierの完全架空planと、結果不明時のread/session consistency・認証証拠の安全な再発行条件をオフライン分解する。外部接続や実データ操作は別承認。
