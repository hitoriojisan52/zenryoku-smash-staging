# D1第55工程：現行申請・承認・退会/再入会とD1候補の安全性差分（架空のみ）

2026-11-22。起点main `0fa621036e989b2bf0efab4ec14ad29e470d3703`、[Issue #309](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/309)。[第54工程最終§207](SESSION_HANDOFF.md)。**既存GAS/Workerや業務データは一切変更せず**、GitHubソースだけを確認。

## 発見事項：20表候補のテーブルは「存在する」が正式な業務制約はまだ足りない

調査元：
- 実GAS `gas-staging/AccessAndGuestV160.gs` (`accessRegistration16_`, `accessManagement16_`, `accessStageWithdrawalV1636_`)、実Worker `cloudflare-worker/worker.js` の既存47 API GAS_ONLY gateway。
- [退会/再入会確定仕様](stage-v1653-withdraw-rejoin.md)、[カナ・現行申請確定仕様](stage-v1657-registration-kana.md)、[申請整合・処理中](stage-v1688-registration-integrity-performance.md)。
- `d1-staging/migrations/0002_business_skeleton.sql` は**過去の20表候補**。実際に `members`, `registration_requests`, `withdrawal_history`, `guest_links`, `team_memberships` を含む。欠落しているとみなさず、**候補の列・状態遷移を保護するSQL/運用契約が未確定**と整理する。
- [Phase51](../d1-staging/phase51/single-d1-authority-candidate.sql)/[Phase54](../d1-staging/phase54/session-identity-guard-candidate.sql) はセッション・fence・監査・退会後memberId不再利用の架空ガード。業務登録と退会処理の表まで完結したものではない。

| 確定済み現行動作 | 過去20表候補 | 第55工程で試す保護候補 |
| --- | --- | --- |
| LINE本人が申請。重複保留や既存会員の再申請不可。氏名1〜30字・カナ1〜60字、管理者による承認/却下 | `registration_requests`のstatusは任意TEXT。LINE subject重複pendingを禁止するUNIQUEなし | 新規はpending・決裁紐付けなし、pending同一subjectを1件、管理者の承認/却下と新memberId/非管理者を条件付き検証 |
| 退会は有効な非管理者のみ、本人不可。履歴にLINE IDは残さず、退会操作は再送禁止 | `withdrawal_history`のstateが任意TEXT、memberId複数履歴を禁止せず | processing→completedのみ、同じmemberIdの履歴1件、管理者と非管理者の現在状態確認、履歴改変・削除拒否 |
| 退会中にactive停止、リンク失効・所属・登録申請削除→退会完了、歴史的会計/試合を保存。失敗時は自動再実行禁止 | `guest_links`/所属/旧申請はあるが物理削除前の全完了ゲートなし | 同一SQLiteトランザクションで各依存の整理・会員停止・履歴完成・会員削除・監査を架空再現し、中間監査失敗時に全rollback |
| 同一LINE本人の再入会は新memberId・一般会員・管理者審査。旧memberId/セッション履歴は復活させない | `members`のLINE ID一意、新IDの審査連結はDBで検証していない | Phase54旧memberId禁止＋Phase55新申請承認条件。旧履歴・監査・session失効の残存を照合 |

## 第55工程の実装範囲（本番/検証D1への適用なし）

- [追加候補SQL](../d1-staging/phase55/registration-withdrawal-candidate.sql) は **OFFLINE only / UNAPPLIED**。古い20表SQL自体と既存Phase51/54を**変更せず**、架空の新しいSQLite DBに適用した後で読み込む候補。
- [専用テスト](../tests/check-d1-phase55-registration-withdrawal-offline.py) は**既存GitHubソース契約のREAD ONLY照合**と、一時SQLite FILEへの架空申請・管理者承認・退会・再入会を実行。監査INSERT失敗時の元members・リンク・登録・fence/session・操作履歴の全rollback、履歴0/1件、退会済旧ID拒否と新ID承認を検証。
- [オフラインCI](../.github/workflows/d1-phase55-registration-withdrawal-offline.yml) はPR/手動のみ。前第54〜第38工程の認証・会計/試合/退会、現行GASの氏名カナ申請・承認回帰を併走。実D1専用workflowのpush/実行ゲートに一切触れない。

## 設計上の不確定・本番採用No-Go

1. `withdrawal_history` は個人情報最小化のため**生のLINE subjectを保持しない**。もし退会処理が物理削除後の中断で行き詰まったら、履歴だけから次のLINE申請との同一性を保証できない。**プライバシーを保護した匿名HMAC tombstoneや管理者復旧審査の正式仕様が別途必要**。現行のprocessing拒否/自動再実行禁止を緩和せず、アプリの状態が一貫するまで公開APIを作らない。
2. 今回の候補はSQLiteトリガーで**trusted admin/session/実LINE認証を発行しない**。実ユーザーの申請・承認・本人/権限再照合は必ず専用サーバー側APIで実施する必要あり。特に`registration_requests`と`members`の両書込みは1件のD1原子操作として守るべきで、現行GASのScriptLock／処理途中リカバリーを無断置換しない。
3. GAS現行退会は非トランザクション、失敗するとprocessingを保持し自動再送しない。一方、架空D1は**一時SQLiteトランザクション**を使い、失敗では全部rollback。これは安全な設計候補であり、実運用で結果不明を自動再試行する承認ではない。
4. 氏名カナの**正規化/全角カタカナ判定**は現行GAS/Workerのサーバー検証が正本。今回のSQLは長さのみで完全なUnicodeカナ妥当性を証明しない。監査操作IDの保護は別途既存API全体の整合を要する。
5. 過去の20表候補は**新アプリの最終採用スキーマではない**。今回の追加SQLをそのまま本番migrationsに入れない。役割（当番チーム）同期、初回管理者bootstrap、審査状態の復旧/監査委譲、レコード保存/削除仕様、実nonce/PKCE・ブラウザー、長期backup/RPO/RTOは別仕様/承認。
6. **旧Sheets/Form→D1データ移行禁止**。47現行API **GAS_ONLY**、元2D1/業務Worker/GAS/Pages/LINE/LIFF/本番不変更。実LINE/実管理者/実残高額・日付/業務切替/本番は個別ユーザー事前承認。第53工程のnative成功をこの第55工程SQL適用実証とみなさない。

## 次の安全な小工程

架空の単一新D1上で、LINE/Webの真正認証主体に結合した本人認可・管理者申請審査・中断結果照合/復旧と新memberId承認のAPI契約を追加調査・設計する。未決定の個人情報保持/初期管理者本人登録/業務API切替は変更せずNo-Go管理する。
