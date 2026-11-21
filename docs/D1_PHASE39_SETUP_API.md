# D1第39工程 — 初期管理者と初期opening APIの独立候補（Issue #219）

作業日: 2026-11-22。正本: [新アプリ・旧Sheets非移行確定仕様](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。前提: Phase38の候補20表+setup state。対象は**新D1専用のオフライン/架空実装**であり、現行Cloudflare Workerへのimport/route登録・wrangler binding・D1 migrations・Pages/LIFF・GAS/本番は**変更しない**。

## 何を実装したか

- [Worker互換API候補](../d1-staging/phase39/initialization-api.mjs) は POST `/d1-pilot/setup/admin` と POST `/d1-pilot/setup/opening` の2経路のみ。単独モジュールであり、**URLを公開していない**。47既存業務APIはGAS_ONLY。
- 最初の管理者: LINE Login idTokenをLINE公式 `/oauth2/v2.1/verify` で検証し、`iss/aud/exp/sub` を検査する。Worker専用Secret `PHASE39_BOOTSTRAP_KEY` と、Workerで保持する初期管理者のLINE subject SHA256 `PHASE39_BOOTSTRAP_SUB_SHA256` が両方一致した本人に限定。一般申請JSONから`isAdmin`/他人のID/roleを指定できない。申請承認とは別の、一度きりのアプリ初期化。
- 初期残高: **既に登録され有効なD1管理者本人**のみ。アプリから`openingDate` （実在するYYYY-MM-DD）と`amountYen`（明示した0以上の安全整数円）を入力。0円を自動設定しない。歴史的な旧Sheetsの値、繰越日付を参照しない。
- 両経路共通: 必須`operationId`と`expectedGeneration`、サーバー算出HMAC要求ハッシュ、サーバー側操作監査と結果JSON、重複同一要求のみリプレイ、異なる内容/競合は409。Token/Secret/生LINE subject/名前はoperation_auditとレスポンスエラーへ出力しない（`members`には本人紐付けのLINE subjectを保存）。
- D1接続候補は **1回の`D1Database.batch`** に会員＋setup＋監査、またはopening＋setup CAS＋監査を並べる。 [SQL候補](../d1-staging/phase39/initialization-guards-candidate.sql) のcommit-assertionトリガーが、CAS更新0行なら**監査INSERTで失敗**させ、前段もrollbackさせる。SQL最終管理者guardは降格・無効化・物理退会を拒否する。最初の管理者登録には他の19業務表も空であることが必要。ready到達後の初期openingと初期化監査は直接UPDATE/DELETEを拒否し、後続の訂正は別の会計承認フローで扱う。直接のSQL設計レビューと本物のD1 binding E2Eは後続必須。
- APIレスポンスはキャッシュ無効・認証/権限違反や想定外SQL例外で内部データを返さずfail-closed。通信失敗後の結果不明は**操作IDで状態確認するまで新たな送信禁止**（UI実装は後続）。

### 将来の入力形式（現時点ではリクエスト送信先なし）

`POST /d1-pilot/setup/admin`:
`{"operationId":"OP-FICTIONAL-ADMIN","expectedGeneration":0,"displayName":"架空管理者","nameKana":"カクウ"}`

`POST /d1-pilot/setup/opening`:
`{"operationId":"OP-FICTIONAL-OPENING","expectedGeneration":1,"openingDate":"2027-04-01","amountYen":0}`

両方`Authorization: Bearer <LINE idToken>`。管理者初期化のみ`X-Setup-Authorization`（管理者本人が安全に一時入力するセットアップ鍵）。初期公開UIではLINEの検証済み本人とサーバーSecretの一致が必要。Token/鍵・個人LINE IDはGitHub、チャット、画面ログへ貼らない。環境変数の**実設定作業は未実施**、この文書の値は名前のみ。

### セーフティ検証

- [架空SQLiteトランザクション](../tests/check-d1-phase39-setup-sqlite.py): 初期全ゼロ、別初期化拒否、単一管理者、最後の管理者の停止/降格/削除拒否、CAS失敗、監査INSERT失敗時の全面rollback、既存他領域レコードが1件でもあれば開始拒否、初期opening/監査の確定後改変拒否、同一opening二重登録拒否、0円**明示**登録、後続収支の負残高、確定種別順。
- [架空LINE/D1 Mock](../tests/check-d1-phase39-setup-api.mjs): 異なる/期限切れLINE ID、チャネル偽装、他人、認証なし、初期化鍵相違、JSONロール追加拒否、重複operationId、再送/内容差分、無効日付/金額、再試行・途中失敗、GAS_ONLY 47経路。
- [CI](../.github/workflows/d1-phase39-setup-offline.yml): Node 22とPython SQLite、Phase38スキーマ・現行収支確定順・権限/退会/日程/試合を回帰。結果はGitHub Actionsの**実測**で別記。
- Cloudflare D1ドキュメントの`db.batch()`は一件失敗でトランザクション全体rollbackと記載。ただし**D1実binding** / Cloudflare実時間の多重リクエスト / UI のテストはこの工程では未実施。

## 実適用前のゲート・残課題（No-Go）

1. **未統合PRは保護**：#42はWorker/Finance/退会、#96はWorker/GASのタイムアウト、#100はGASの申請性能、#102は単独登録UI。本差分をそのPRへ混入せず、将来のD1切替時に各PRの仕様/差分を再評価する。既存Worker/LIFFは変更なし。
2. **実ステージングD1は未適用**。SQLは `d1-staging/phase39` にだけ配置し `migrations` 外。対象DBが空か確認・専用検証bindingの明示設定・snapshot/backupと復元演習・安全なrollback手順・監査件数と内容・本番DBとの完全分離がそろう前に適用しない。現20表は候補であり、本番スキーマ未確定。
3. **本番は追加承認制**。本人LINE ID/本番の初期残高・日付/実会員はここでは設定・登録しない。初期残高額や技術的日付を推定しない。初期管理者の本人申請画面と初期opening入力画面、結果不明後の照合・復旧、認証済みセッション期限、LIFF実機/Cloudflare版E2E、ローテーション/鍵失効、R2等外部保存は後続工程で管理。
4. DBトリガーの実適用/モック以外での並行操作・Cloudflareバックアップ/復元はまだ証明されていない。APIは独立候補を使うこと自体が**運用切替承認ではない**。
5. 旧Google Sheets/旧フォーム/検証Sheetsからの移行プログラム・読取・コピーは**0件**。GAS_ONLYの既存47業務API/会計仕様/既存設定を維持。

## 第40工程への提案

Phase39 PR全CI確認・検証main統合（条件充足時）→次に、独立した **空のステージングD1 + 専用Worker** によるバックアップ/復旧/実`db.batch()`のrollback/LINE本人認証を**架空テスターのみ**で実証し、その後に初期セットアップ/初期残高の専用画面を開発。未承認の実LINEユーザーや本番に適用しない。
