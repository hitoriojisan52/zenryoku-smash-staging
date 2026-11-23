# D1 第122工程：架空issuer発行後の権限失効・セッション競合、WALと結果不明照合

基準main `484423453b909b5c884f90bb5548806e3f602752`（2026/11/23）、[Issue #507](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/507)、[第121設計](D1_PHASE121_ISSUER_SINGLE_USE_PREFLIGHT.md)、引継ぎ§310。本工程の成果は**一時SQLiteファイルのみ**、既存D1 migration/APIは変更しない。既存[Phase121 issuer](../d1-staging/phase121/issuer-once-only-offline.py)の発行/消費/署名ロジックを変更せず、**別DB接続で失効を実際にcommitする**敵対テストを追加する。

## 今回新たに検証する具体的な信頼境界

1. **発行 ≠ 利用時の認可**：チケット発行直後は現bootstrap/adminの権限・session/CSRF/短期TTLに合っていても、消費前に管理者権限の昇格・降格、role epoch更新、`active=0`、session revocation/expiration、browser/CSRF変更、p116 state revision変更、ticketのaudience/MAC改ざんが別接続で確定し得る。[第122テスト](../tests/check-d1-phase122-issuer-revocation-race-offline.py)は**本当にCOMMIT済みの変更をなかったことに戻さず**、Phase121 `atomic_attempt`が拒否しチケット未消費・業務書込0のままか確認する。初期admin段階とopening段階の双方を対象とする。既存p117 grant/session schemaのCHECK/FKは維持。
2. **READ ONLYは更新許可ではない**：[第122独立pending audit](../d1-staging/phase122/read-only-issuer-race-audit-offline.py)は厳密7表の同一読取snapshotでissuer署名と全履歴MAC、role/sessionと元operationId/元payload、期限/issuer activeを照合するが、成功しても `pending_manual_confirmation` / `writeAllowed:false` / `retryAllowed:false` しか返さない。失敗は`manual_review`。**この結果で別POSTや新operationIdを発行せず**、書込み時はPhase121が別途**同一tx内の現在状態を再照合**する必要がある。既存5/6/7表strict readerは緩和しない。
3. **WALの古いsnapshot**：SQLiteローカル`PRAGMA journal_mode=WAL`でAのREAD txが認可状態を読んだ後に、Bの異なるDB接続が失効をCOMMITできることをテスト。Aの読取は内部一貫性があっても**最新状態ではない**。B commit後に新規read-onlyとPhase121 consumeを実施すると拒否。これをD1 read replicaと同一とみなさず、**古い読取結果を更新許可に使わない**原則に固定する。
4. **revocation vs consume同時競合**：発行後、別threadの`UPDATE ... WHERE revoked_at IS NULL` COMMITとissuer単回消費を同時開始。ローカルSQLiteでは書込み順序がどちらかに決まり、**commitment/audit/receipt/barrier/ticket消費が全部あるか全部ないか**を判定。別接続の失効が後続して現active sessionがなければ、結果不明READ ONLYは`manual_review`に限定。前工程の同ticket8並列/異なる8ticket各1勝もCIで再試験する。
5. **発行者鍵と時刻の境界**：issuer key `active→verify_only` へ回転した旧チケットによる**新しい確定は禁止**。歴史の`verify_only`照合は許すが`revoked`は拒否。期限120秒直後は拒否、期限と同時刻はp121規則上許可（ただしsession/reauthが別途有効な場合のみ）。session期限が短い場合はticket上限を縮める。失効後、ユーザーが新ticketを要求できるかどうかは本人の再審査・明示的手順が必要であり、サーバーが自動再POSTしない。

## D1の一次情報と、今回**実証していない**差分

Cloudflareの公開[batch() API](https://developers.cloudflare.com/d1/worker-api/d1-database/)はSQL prepared statement群のtransaction/失敗時rollbackを説明するが、Pythonの`BEGIN IMMEDIATE`や`rowcount`と同じJS→native動作を本工程では検証していない。先行Phase119の`changes()`+CHECK(1)をnative batch配列へ実装する時は、**認証状態・issuer ticket消費・監査・role/session・CAS 0件バリアを別batch/別requestに分けない**設計が必須で、1件でも更新失敗なら全体停止させる必要がある。cryptographic history checkがWorker側で前SELECT/後UPDATEに分離するなら、snapshot gapの再発防止のため、署名済みstate version/epoch/監査headの条件付きCASと同一native batch内再検査が別途必要。

Cloudflare公式の[read replication/Sessions](https://developers.cloudflare.com/d1/best-practices/read-replication/)は、replicaの非同期遅延、`withSession("first-primary")`、前sessionのbookmark継承の意味を明記する。**`withSession()`無引数や任意replicaのread-onlyを、結果不明なcommit/権限失効の最新証明に使わない**。先行bookmarkが無い・応答が紛失した場合のprimary確定照合はnative検証前にはNo-Go。Sessionの逐次整合性を**全ユーザーの線形化保証と誤認しない**。

Cloudflare公式の[Time Travel/backup](https://developers.cloudflare.com/d1/reference/time-travel/)は復旧を扱うが、特定のrestoreは**既存DBの上書き・進行中照会の取消し**を伴う。対象実D1についてのbackup/restore、独立新D1破棄、native batch rollback、strong current read、実ブラウザーでの失効タイミングは**この工程で一切実行しない**。新旧DBと本番DBの区別・別承認は保持する。

## 運用・既存保護・引継ぎ

- 旧Sheets/FormからのD1実データ移送0件・禁止、現47業務APIは`GAS_ONLY`。確定済み収支順・集金/退会・試合・25日受付ルールを不変更。
- 元2実D1、現Worker/GAS、LINE/LIFF、URL/ID/Secrets、実本人/管理者/実金額・本番変更0。Phase95〜99退役live Cloudflare fixture workflow再実行禁止。
- 保護未統合PR #42/#96/#100/#102、実接続親Issues #219/#227/#419はopen維持。
- [第122専用CI](../.github/workflows/d1-phase122-offline-revocation-race.yml)はPhase121〜108と47 GAS_ONLY/会計/退会/25日/退役fixtureを回帰。実native D1/Cookie/OIDC/監査鍵/実opening円は別のユーザー事前承認と実環境検証が必要。**結果不明は元操作ID/元入力のREAD ONLYのみで安全確認し、再送しない**。
