# 第67工程：承認A — 領収書参照の保全と削除アーカイブ（完全架空・非実環境）

作業：2026/11/22。第66工程最終main `dfed057797cc00d5d3da93e623423f7c571d115a` 起点、[Issue #346](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/346)。正式判断は[承認A仕様](D1_APPROVED_DELETED_PRACTICE_ARCHIVE_POLICY.md)。現行GAS/Worker/実Drive/Cloudflare実D1/LINE/LIFF/旧Sheets/Form/47 GAS_ONLY/本番はいずれも変更しない。

## 今回の架空成果

- `d1-staging/phase67/fictional-approved-a-receipt-archive.sql`（**migrationsではない**）：架空参照IDとハッシュ/既存ACL/保全確認のimmutable custody、削除時のimmutable参照manifest（削除アーカイブの操作ID FK）。本体bytes、公開URLは入れない。
- `d1-staging/phase67/fictional_approved_a_receipt_archive.py`：Phase65/66の業務ロジックを踏まえて、架空管理者の現在session/fence/roleを照合したserver-only custody preflight（**実際のGoogle Driveではない**）、別DBの架空ファイル証拠を再SELECTし、削除とpreimage/SHA-256/参照manifest/会計再計算/操作監査を同じ架空SQLite `BEGIN IMMEDIATE` で保全。外部ファイルには変更操作を行わない。
- `tests/check-d1-phase67-approved-a-receipt-archive-offline.py`：有効証拠でのみ参照付き削除成功、未確認証拠/不存在/ACL・親・ハッシュ改変を拒否、本人・当番/元管理者権限、過去確定済み残高、未完了intent/準備中・保持履歴の拒否、監査障害で完全rollback、8並列同一operationId 1回更新＋7回結果照合、不可変manifestと非PIIレスポンス、Drive模擬DBのbyte/ACL不変更。
- `.github/workflows/d1-phase67-archive-offline.yml`：Phase67とPhase65/66、Phase64〜59、47 GAS_ONLY、現会計確定順、退会/再入会のリグレッション。

## 認可と保持情報

- 削除済みの業務preimageは `p65_schedule_archive.snapshot_json` に不可変格納。新しい `p67_archived_receipt_reference` は元業務行ID・参照エイリアス・SHAのみを別検査可能な形で保持。両者のSHAとmanifest一致を現在管理者のREAD ONLY検査内で照合し、**参照ID自体は画面へ返さない**。
- 架空証拠を作成する操作は現在有効な管理者に限定。実際のDrive証拠をユーザー入力のIDだけで信用するコードはない。従来の「当番担当が日程を操作できる」既存業務権限は変更せず、アーカイブ閲覧は管理者だけ。
- ファイル保存先の外部DBは、テスト用の独立SQLite。**同一ファイル上のDB原子性は実Google Driveとの分散原子性を証明しない**。ファイルが検証直後に変更/消失する競合、長期バックアップ/災害復旧/権限鍵、正規D1バインディング、本番スキーマ・URL/共有範囲を完全には保証しない。

## 意図的なfail-closed（次工程）

- `p63_receipt_intent`（pending/observed/attached全状態）、`p62_fake_prepared_receipt`（元会計行FK）、`p62_retained_receipt_history`（変更履歴）、`p65_related.receipt_history_shadow`（外部参照履歴）が対象日程に残る場合は、承認Aでも**強制削除しない**。イミュータブルな他用途の添付監査を失うか孤立させる可能性があるため、参照リンクを新アーカイブへ安全に保存する独立設計/本人確認ができるまで停止する。
- 上記以外の**完全架空かつ現在参照ID/親ACL/ハッシュが一致した単純な参照**だけ、参照IDを保全した日程削除を試験する。既存運用Driveの本物のファイルでは試さない。
- 既存データの最終保存範囲、PII閲覧/アクセスログ、暗号化バックアップ、鍵/RPO/RTO、履歴を保持したまま旧外部FKを切断する方式、実Browser/実LINE OIDC、正式D1 API/LIFF UI、検証実データ削除および本番は別工程・別承認。

## 合格判定

PR上で専用Phase67と既存回帰・D1 schema/47ルート・仕様優先・開発継続CIが成功した場合にのみ検証mainへ統合する。GitHub Pagesはソースの配信であり、Phase67が実業務Worker/D1に適用済みという証拠ではない。GitHub Actions/検証main/Pages/実Cloudflare D1/実Drive/実機/本番を混同しない。
