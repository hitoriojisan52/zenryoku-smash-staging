# D1 第123工程：架空issuerチケットの保留/失効と履歴保全、cleanup No-Go

2026/11/23。基準main `7d4a4766037b4f279bbd2a1dd2128831bac6bba3`。第122 [PR #509](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/509)、最終[PR #511](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/511)・[引継ぎ§311](SESSION_HANDOFF.md)、第123 [Issue #510](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/510)。この工程は**完全架空の使い捨てSQLiteとGitHub-only CI**。実D1 migration/Worker/LINE/LIFF/本番ルートは変更しない。

## 実装範囲と保持する境界

- [独立READ ONLY監査](../d1-staging/phase123/read-only-ticket-retention-audit-offline.py)は、既存第121の**厳格7表**とp116 v2歴史HMAC、p119全CASバリア、p121 consumed ticket↔receipt署名、issuer鍵状態を一つのSQLite `mode=ro/query_only/BEGIN` snapshotで確認する。不正schema/署名/消費済み行の消失/失効鍵では`manual_review`。既存p117の5表・p120の6表・p121/122の7表readerは一切緩和しない。
- 識別結果は`pendingCurrentHold`、`pendingExpiredHold`、`pendingRotatedHold`、`pendingStaleHold`、`consumedPreserved`の**件数だけ**。署名されたticket原文、token hash、operationId、actor、氏名・セッション・秘密鍵は出力しない。期限内のpendingでも`status=hold_manual_confirmation`であり、`writeAllowed=false/retryAllowed=false/newTicketAllowed=false/automaticCleanupAllowed=false/deleteEligible=0`。結果を新規操作の認可・再POST・issuer再発行・清掃許可として利用しない。
- issuer鍵`active`から`verify_only`への遷移では過去署名を照合できても、その鍵で新消費は不可。`revoked`された歴史鍵を持つチケットが残れば全体をfail-closedにする。新旧鍵の二重active、activeゼロ、期限超過、role/session epoch変更、CSRF変更を読取の保留理由として分離し、**既存Phase121が同一書込txで行う現在権限照合とCASの代替にしない**。
- **重要な不足の実証**：Phase121の7表は消費済みreceipt数とticket数の整合を検証できるが、**未使用発行件数の別系統の不変台帳を持たない**。未使用ticketだけを不正にDELETEすると、他の正しいticketが残る限り、読取監査は削除前の発行件数を証明できない。この不足を`issuerHistoryComplete=false`として常時表示。正しい現在snapshotを取れても、過去に未使用ticketが失われていないという証明ではない。
- 32件未使用を蓄積しても期限切れ／鍵切替を理由に削除しない。消費済み履歴行を削除するとgenerationとreceipt証拠が不一致でfail-closed。**保管期間/清掃条件/本人・operationIdの再確認と追加の不変発行証拠が確定するまで、未使用・使用済みを問わず自動削除は禁止**。期限切れチケットの再有効化、失効鍵の自動active復帰も禁止。新規申請は別のユーザー判断/本人再審査が必要で、本文書の分類結果だけで自動承認しない。

## オフライン回帰と未到達のネイティブ保証

[専用テスト](../tests/check-d1-phase123-ticket-retention-offline.py)は未発行/有効期限端点/失効後・旧issuer`verify_only`/鍵revoked/二重active/activeゼロ/承認失効とチケット未消費、消費済み行削除とHMAC破損・未知schema、未使用チケットの**検知不可能な削除**、32件蓄積・各種保留でもDB変更0を確認する。既存第122〜108・47業務API`GAS_ONLY`・会計確定順/退会/25日/退役Cloudflare fixtureの回帰は[専用GitHub Actions](../.github/workflows/d1-phase123-offline-ticket-retention.yml)。これはオフラインSQLiteの証跡であって、実Cloudflare D1 nativeの実測ではない。

- [Cloudflare D1 Database.batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)のトランザクション/失敗時rollbackはPython`BEGIN IMMEDIATE`とJS/native prepared batchの一致を保証しない。phase119の`changes()/CHECK`障壁/監査・権限・消費の単一batchを、将来独立実D1で別承認後に実測する必要がある。
- [Cloudflare global read replication/Sessions](https://developers.cloudflare.com/d1/best-practices/read-replication/)によれば、replicaは非同期であり、`withSession()`無指定の最初の照会はreplicaの可能性がある。`withSession("first-primary")`と前セッションbookmarkの整合保証を**独立native D1で未実証**。結果不明や最新失効の復旧に、任意replicaのREADや過去bookmarkを使って書込許可するのはNo-Go。応答紛失のときに当該commitのbookmarkも失った場合は、別の現在primary読取の確認手順を確定するまで手動監査。
- [Cloudflare Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)を使う復元は既存データベースの状態変更を伴う。対象DBの同一性・バックアップの照合・復元中の操作停止・他DB隔離・証拠欠落なしを確認するまで、業務D1への復元を実施しない。今回**実バックアップ・実復元は0件**。

## 保護対象・第124以降の未解決課題

旧Sheets/Formから新D1への移送0件/禁止。現47業務API全`GAS_ONLY`。元2実D1・既存Worker/GAS/LINE/LIFF/Secrets、実本人・初期管理者・初期opening日付/円・本番不変更。第95〜99の退役実Cloudflare fixture workflow再実行禁止。保護未統合PR #42/#96/#100/#102、親Issues #219/#227/#419 openを維持する。

未達：不変のticket発行証拠、清掃・保持期間（自動削除を認める意味ではない）、真正issuer・LINE OIDC/secure Cookie/CSRF/再認証/鍵管理、native D1原子的消費と強整合READ、実金額・E2Eと本番承認。**新規発行の再審査方法や清掃許可の仕様変更はユーザー判断前に確定しない**。
