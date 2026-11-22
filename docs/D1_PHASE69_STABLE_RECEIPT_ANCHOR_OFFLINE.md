# 第69工程：新アプリ用 stable ledger anchor とimmutable領収書履歴の削除アーカイブ（完全架空）

更新：2026/11/22。起点main `7f3fb187869d8b4ff2474df00093b338496fec46`、[Issue #351](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/351)。承認済み[#341=A](D1_APPROVED_DELETED_PRACTICE_ARCHIVE_POLICY.md)のもと、新しいアプリが今後新規に登録するデータのための**新設計候補**を実験する。旧Sheets/フォーム→D1の移行元は存在せず、現47 APIは引き続きGAS_ONLY。

## 旧Phase63/第68工程の問題と採用する候補

第68工程は `p63_receipt_intent.ledger_row_id REFERENCES p62_ledger(row_id)` と、`p63_receipt_event/replaced` がintentに接続するため、`attached`で外部ファイルが正当でも会計行の物理削除がFK違反となることを明示した。履歴の改変/消去や外部キー制約無効化で解決してはならない。

**第69工程では「新規業務データ向けに独立した安定anchorへ参照させる方式」を架空候補として採用。** `p69_receipt_intent.ledger_anchor_id -> p69_ledger_anchor(row_id)`、`p69_receipt_event/replaced -> intent` として、`p69_ledger_anchor` は元会計行がなくなっても削除不能。日程削除処理時に `active -> archived` の一方向へ変更し、アーカイブ操作IDを参照させる。現存会計行は以前と同じ残高計算に参加し、アーカイブ対象の会計行は**単一の架空D1 transaction内で物理削除**して通常残高・一覧/確定順の対象外にする。単にフラグだけを立てて会計行を残す方式は採用しない。

これらは **`d1-staging/phase69/fictional-stable-ledger-anchor-schema.sql`** の**新設テーブル**であり、旧Phase63 schemaをALTER/コピー/破棄するmigrationではない。現GASの8関連データ・会計確定済み残高/CAS/操作ID/アーカイブ不可変のテスト境界を維持する。

## 削除できる条件（今回だけの架空限定成功経路）

1. 現在有効な本人BFF会員session＋fenceと現在の当番/管理者権限を、削除時transaction内で再照合。アーカイブREAD ONLY調査は現在の管理者のみ。
2. 対象日程の版CAS/未削除判定、元会計行とstable anchorの1対1整合、未確定収支の正常性、後続確定済み残高、試合削除ロックを確認。
3. 新しい架空 `p69_receipt_intent` は添付の**確定後のターミナル証拠**としてのみ扱う。対象に `pending/observed` があるときは中断。全 `attached` intentに対する `prepare → observe → attach` のイベント鎖と各置換旧→新参照の連続・非循環・最新会計参照IDとの一致を確認。孤立・飛び越し・重複参照を拒否。
4. 別SQLiteで模擬した**架空Drive**をopIDとエイリアスでサーバー側READ ONLY照合。現親/ACL、MIME/マジック/サイズ、ファイルSHA一致を**全履歴ファイル**で検査。存在不明・外部改変・旧Phase63 FKが併存する場合は削除拒否。Drive実体/ACLは一切変更しない。
5. 必要な日程/出欠/集金/試合/ビジター/会計preimageと新アンカー/intent/event/置換/全ファイル参照manifestを `p65_schedule_archive.snapshot_json` と `p69_archive_receipt_manifest` のimmutable状態へ、削除操作ID/SHAとともに格納。同一架空SQLite `BEGIN IMMEDIATE`で `active -> archived`／業務データ削除／残高再計算／監査結果までcommitまたは全rollback。8並列の同操作IDは1回実行、7回同一結果READ ONLY照合。
6. 管理者READ ONLY照会ではarchive SHA、manifest、anchor lifecycle、活動会計行の消滅を検査し、**件数だけ**返す。氏名/LINE ID・ファイルID・ダウンロードURL・ファイルbytesは返さない。自動復元/自動ファイル削除/期限消去/公開ダウンロード機能なし。

## 重要な未完成境界

- Phase69 intentの実際の `pending→observed→attached` **アップロード/認証・状態遷移処理は未実装**。今回は添付完了後に作成した架空のimmutable evidence をfixtureとして採用。これを本番schemaと誤認しない。将来の実アプリでは、添付intent状態遷移のCAS・状態履歴・権限fenceを一体で定義する。
- 第63工程の既存 `p63_receipt_intent` が元ledgerを指したままの環境では、**自動で新アンカーへ移送・外部キーを変更しない**。旧Sheets移行禁止/既存GAS保護のため、Phase69は新アプリの将来データ専用。旧架空Phase63履歴がある場合はfail-closed。
- 外部DriveとD1は分散DBでありファイルの検証直後にACL/ファイル内容が変化する問題まで原子保証しない。実Driveの再確認手順、障害時手動調査、PII保護/暗号化・バックアップ、正式D1 migration、業務API切替は別工程の要件。
- `p69_active_practice_ledger` は架空のSELECT候補。画面全体の47 GAS_ONLYルーティングや現業務Workerの残高計算を変更しない。実D1へのschema適用、実管理者/LINE認証、実初期残高、実データ消去/本番配備の承認は受けていない。

## 回帰検証と合否

`tests/check-d1-phase69-stable-anchor-archive-offline.py` は「旧行物理削除＋stable anchor/intent/event/置換をそのまま保持＋archive SHA/manifest」「履歴ファイル2件/置換1件」「新たな履歴追記やanchor再有効化拒否」「一般/降格管理者拒否」「未完了/外部改変/重複・不整合履歴/旧FK/確定済み残高/監査障害rollback」「8並列同操作ID」を実施。`.github/workflows/d1-phase69-stable-anchor-offline.yml` で第68〜59と47 GAS_ONLY、既存会計順・退会を回帰する。

CI成功なら本**架空設計の技術的整合性だけ**検証用mainへ統合可能。GitHub Pages成功も実Cloudflare native D1・実業務Worker・実LINE・実Google Drive・本番の稼働証拠ではない。
