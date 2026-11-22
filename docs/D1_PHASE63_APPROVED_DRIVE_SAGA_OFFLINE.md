# 第63工程：既存Google Drive継続を正式採用した領収書2ストア復旧契約（完全架空・未配備）

2026/11/22 ユーザーは Issue #333 の **A** を正式承認：新アプリの領収書は既存承認済みGoogle Drive方式を継続する。**既存ファイル・フォルダ・親子構造・公開範囲・OAuth設定・ACLを変更しない**。業務行の新正本は将来の独立D1だが現47 APIはGAS_ONLY。

## ソース根拠
- `gas-staging/コード.gs` `stageReceiptGuard_/stageReceiptFolder_`: 既存ステージング限定の承認済み親の下の保存先と既存Drive権限をチェック。新アプリ実装時にフォルダID/共有範囲を推測・変更しない。
- `receiptUpload_`: duty/adminで未確定 `practice/reimbursement`、版一致、PDF/JPEG/PNG/WebP、正規化名、実体最大1.5MB、先頭magicを検証。現GASはDrive createFile後にシートCAS/更新、失敗時に現在参照していないファイルをcleanupできるが、参照確定不明時は証拠保全優先。
- `receiptDownload_`: 既存承認済み親または旧プライベート領収書保存先に属することを確認。旧ファイルを無断移動しない。**既存の共有状態は変えない**。
- 第61工程 `fence.status=active`＋別 `is_admin`/当番team、役割epochと本人セッション失効。第62工程の収支行/領収書メタ原子性・確定済みロック・version CAS・監査。

## 架空の分離耐障害境界
`fictional_drive_saga.py` と `fictional-drive-d1-saga.sql` は**二つの別ファイルの一時SQLite**で将来のD1と外部Driveを模擬する。実Drive API・OAuth・token・ファイルID・リンク・ACLは一切使用せず、`FAKE-`の架空IDと架空バイトだけを使用。
1. **prepare**：将来の単一D1で現在の本人/権限/行未確定/version、ファイル名/MIME/size/magicと内容SHA-256、操作ID/actor/行を固定。ここでは**外部ファイル送信を行わない**。
2. **Drive helper**：信頼済みサーバー補助処理だけが、保持先を承認済み固定親として作成。**D1トランザクションとDrive保存は原子的ではない**。未知結果の自動再POST禁止。作成済かの確認はREAD ONLY調査。
3. **observe**：サーバーからDrive側を再取得し、親/ACLスナップショット/バイトSHA/形式を照合。クライアントが指定したDrive ID、公開リンク、成功フラグは採用しない。
4. **finalize**：現在role/session/epoch、未確定/版の再確認後、**単一D1トランザクション内だけで**収支行の参照・版CAS・置換証拠保全・監査をcommit。失敗時のD1参照はrollback。Driveの新規ファイルは残り、管理者のREAD ONLY確認対象。
5. **download**：本人/当番・現親（既存link-readable）または旧親（既存private）・MIME/size/bytes SHAをサーバーで再照合、公開URLを直接返さない。過去証拠の自動削除はしない。
6. **reconcile**：管理者専用のREAD ONLY inventoryで参照済み/未参照を判別。**未参照=安全に削除できる、ではない**。自動削除・孤立ファイル再POST/自動リンク復旧は禁止。

## 架空テスト範囲
別DBへの保存だけ成功→D1参照なしの保留、結果不明の再POST禁止、ファイルmagic/版/権限/親/ACLの偽装、収支行確定と旧version拒否、置換の旧証拠保持、監査障害時のD1全rollback、同一操作IDの8並列で1更新7参照のみ、親不一致でDL拒否を確認する。現GAS/Worker/47 APIを読み取り照合したうえで回帰CIを別途実行する。

## 未解決の実装ギャップとNo-Go
- 実Drive OAuth/GAS補助エンドポイントの認証・サーバー対サーバー呼び出しの権限境界、Drive側の二重保存検出用検索・証拠・監査、既存リンク共有の範囲・公開条件を実値で未検証。既存フォルダの実ACLをこの試験から推測しない。
- 外部Driveと新D1の**分散トランザクション保証は存在しない**。失敗/timeoutでも自動再POSTしない。テストの`server_side_only=True`は仮の呼出境界で実認証ではない。
- 旧Google Sheets/Form→D1移行禁止、旧Driveファイルの移動・削除・ACL変更なし。現47 API GAS_ONLY、実LINE/OIDC・実管理者・実残高・業務D1 schema適用・実Driveファイル作成・本番反映は別途承認必須。
- 次の非破壊作業は第64工程：出欠・来場者/ビジター・試合参加/削除連動の確定GAS業務仕様を再確認し、架空単一DBの整合性契約とマイルストーンを検証。実Drive補助ルート/実ファイル操作は別承認ゲート。
