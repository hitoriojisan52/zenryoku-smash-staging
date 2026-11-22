# 第70工程：新アプリ用領収書アップロードのCAS・結果不明・日程削除排他（完全架空）

2026/11/22。起点の検証main `b2a386517e8742e3319a8390edf1b6111e5dd5ef`、[Issue #354](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/354)。これは[#341=A承認済み削除アーカイブ](D1_APPROVED_DELETED_PRACTICE_ARCHIVE_POLICY.md)と第69工程の「新アプリ用stable ledger anchor」の次の完全架空モデル。**Cloudflare実D1へのmigration、現業務Worker/実Drive/GAS/LINE/LIFFに対する機能更新ではない。**

## 確定済み保護対象と新たな候補設計

- 旧Phase63の `receipt_intent -> p62_ledger` FK/不変イベントは変更・移行しない。第69工程の `p69_receipt_intent` は**添付完了したターミナル証拠**として引き続きimmutableのまま保管し、現在状態を書き換えない。
- **新設候補**：`p70_upload` に準備・外部観測・添付確定までの CAS `pending/revision1 → observed/revision2 → attached/revision3`。現在session/fence/当番or管理者、操作IDのactor・rowId・期待版・payload SHA、会計が未確定/未削除であることを各操作時に検証する。
- `p70_external_upload_claim` は、**外部POSTより先に一度だけ同一D1内でimmutable記録**。一度でもclaimしたオペレーションは再POST不可。サーバーの外部模擬Drive書込が完了したのにHTTP応答が失われたケースでは、同一operationIdで二度書き込まず、外部を**READ ONLY再照合**。見つからない/parent・ACL・bytes・hashが合わなければ自動やり直しせず手動保留。
- `p70_stage_event` はprepare/observe/attachの段階ごとに immutable監査。段階を飛ばした状態更新・イベント・削除をDBトリガでも拒否。観測時は外部サーバー証拠から file_alias を決定し、クライアントが勝手に提出したDrive IDや共有URLは信用しない。
- **attach確定**は新アプリのstable anchorに既存の「全attached＋一筆書き置換履歴」を再照合したうえ、`p69_receipt_intent/event/replaced` の新不変ターミナル証拠、元会計行の版CAS＋参照更新、`p70_upload` 状態更新と `p70_stage_event` 監査を**ひとつの架空SQLite BEGIN IMMEDIATE**でcommit/rollback。確定済み会計行や途中の権限失効は拒否。ファイル実体は独立模擬Driveだけに存在し、架空D1と分散原子化しない。
- **日程削除競合**：`pending/observed` のin-flight uploadがあれば `p62_ledger`削除と`p69_ledger_anchor` archived化をDBトリガで遮断。Phase69の古いエントリポイントで直接削除を試しても安全拒否。添付完了後はPhase69のimmutable snapshot/manifestへ第70工程の最終アップロード状態・操作監査を含めてSHA照合し、現在有効な管理者だけが件数をREAD ONLY検査。公開レスポンスにはファイルalias/名前/氏名・LINE ID・bytes・公開URLを返さない。
- 添付と削除を同時に発行した場合は同一架空SQLiteの書込排他で順序を確定。**添付前の削除は拒否**、添付が先に正常確定した後だけ既存の削除業務ルール/会計残高保護が許すなら削除可能。二重送信は同一operationId＋actor/対象/内容/版の一致を必須とし、既保存の結果をREAD ONLYで再照合。

## ソースと専用回帰

- [第70工程の架空SQL](../d1-staging/phase70/fictional-upload-cas-delete-guard.sql)（`d1-staging/migrations`には**入れない**）。`p70_upload`、一度限りのclaim、immutable event、未確定アップロード時のledger削除/anchor archived遮断。
- [架空状態遷移・外部模擬接続](../d1-staging/phase70/fictional_upload_cas.py)。`prepare`→`fake_external_upload_once`（別SQLite・必須server_side_only）→`inspect_external_read_only`→`observe`→`attach`。本物のOAuth/DriveApp/D1 native bindingは含まない。
- [第69工程のアーカイブ検証統合](../d1-staging/phase69/fictional_stable_receipt_anchor.py)。Phase70 schemaが存在する架空環境でのみ、未決着ジョブ・監査欠落・terminal evidence不一致を削除前に拒否し、snapshot内にStage監査の関連preimageを保持。第69工程単独fixture（Phase70未導入）の動作は変更しない。
- [オフライン回帰](../tests/check-d1-phase70-upload-cas-delete-race-offline.py)、[専用CI](../.github/workflows/d1-phase70-upload-race-offline.yml)。通信結果不明後の再POST防止・manual HOLD、外部ACL/親/bytes不整合、会計版競合/確定済みロック/監査記録異常による原子rollback、一般会員/epoch失効、上書き領収書の鎖、削除競合、8並列同操作IDの1勝7 READ ONLY、既存第69〜59・47 GAS_ONLY・収支確定/退会を含める。

## 未実装・No-Go・運用判断が必要になる将来の事項

1. **これは仮想サーバー/ファイルDB**。DriveとD1には共有transactionがない。claim後に外部保存が本当に未実行だったか判定できない時は**自動再POSTしない**。運用での担当管理者の手動確認、古いclaimの期限・強制解除/再試行、ファイルの本番照合・権限は別案と承認が必要。
2. 外部DriveをREAD ONLYで確認した直後に第三者がACLやファイルを変えるTOCTOU、外部証拠の長期監査、PII保護/暗号化・RPO/RTO、実Cloudflare D1の`batch()`/Workerのbindingと障害条件、実LINE本人/LIFF実機は**未検証**。オフラインCIが実サービスの成功とはならない。
3. 元2実D1・業務Worker/GAS/既存Google Drive/LINE/LIFF/本番・実会員/管理者/初期残高/実機を変更しない。旧Sheets/Form→D1移行は0、現47業務APIは`GAS_ONLY`、本番/実native schema/本当の業務切替は別の事前承認。保護PR #42/#96/#100/#102、親Issue #219/#227維持。
4. 添付の自動リトライ設計、実ファイルの公開・自動復元/自動削除、固定保存期限は今回含まれない。Issue #341承認A（削除日程の必要preimage＋参照IDのimmutable管理者限定READ ONLY）は引き続き維持。

## 合格条件

Phase70単独とPhase69〜59、47 GAS_ONLY/確定順・退会、D1 schema、仕様優先/開発継続のPR CIが成功した場合のみ、検証mainへ統合。Pages成功は架空コードの公開成果物にすぎず、実Cloudflare D1・Worker・GAS・LINE/LIFF・Google Drive/本番の成功とは記録しない。
