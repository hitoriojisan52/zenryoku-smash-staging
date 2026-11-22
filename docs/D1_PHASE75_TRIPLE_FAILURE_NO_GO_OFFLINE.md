# 第75工程：三系統複合障害・片系統/両系統復元と復旧Go/No-Go（完全架空）

開始基準：2026/11/22、main `a67bf9f94e8385aef5f59f01c583c54a76aabff8`、[Issue #369](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/369)。既存の第74工程（アプリ用架空SQLite、独立fake Drive、独立fake WORM）を変更せず、**現在管理者のREAD ONLY判定と、危険な復旧を許可しない判定モデルだけ**を追加する。

## 新規架空モデル

[第75読取専用モデル](../d1-staging/phase75/fictional_composite_recovery_no_go.py) は現在の管理者session/fence、操作対象の正確な日程・会計行・領収書操作IDをアプリ側1 READ transactionで照合し、第74の監査連鎖・独立fake WORM状態と第71の外部添付/元会計の分類を組み合わせる。**アプリと独立fake Drive/WORMの同時スナップショットや分散atomicは保証しない**。結果は状態/件数/単回claim有無のみで、ファイルalias・実バイト・氏名/LINE ID・生digest・操作ID・URLは公開しない。

- 監査鎖とfake WORMが整合し、添付元が正常でも `HOLD_REAL_ATTESTATION_NOT_AVAILABLE`。公開fixture HMAC・SQLiteのトリガでは真正なWORM/独立鍵/復旧権限の証明にはならない。
- fake WORMが一致していても、添付結果不明・外部ACL/内容異常なら `HOLD_DRIVE_OR_RECEIPT_UNCERTAIN`。
- app・fake WORMの巻戻し/不一致・claim済み外部結果不明・内部改ざんは `HOLD_COMPOSITE_EVIDENCE_OR_RESTORE`。元の第74 `witness_state` と第71 `receipt_state` をそのまま併記して安全に原因を絞る。
- アプリとWORMが**同時に同じ古い時点へ復元される**と、両者の整合性が見かけ上回復する。この事実を検出できる第三の非巻戻し可能な信頼ルートがないため、整合しても**絶対にGOにしない**。復元した証拠を真正な履歴と主張しない。
- callerが `independent_auditor_attested=true` や `recovery_operator_attested=true` を渡しても、真正な外部監査者/独立署名/権限が実装されていないので全件 `recovery_go_authorized=false`、`restore_authorized=false`、`claim_reset_authorized=false`、`upload_retry_authorized=false`、`witness_retry_authorized=false`、`automatic_resume_authorized=false`、`deletion_authorized=false`。**復旧実行APIを新設しない**。

## 手動監査チェックリスト（今後の実環境要件・未承認）

1. **事象の固定**：管理者と復旧担当者を別主体として識別し、時刻、対象環境、現在の権限fence、業務影響、既存の単回claimと不可逆操作を記録する。現時点では独立復旧権限を実装しない。
2. **証拠の独立照合**：D1バックアップ世代と監査head/全件イベント、独立WORMの追記順/署名/保全者、Driveファイル/親/ACL/内容の証拠を別々に検証する。欠損・応答喪失・相互に古いバックアップ・第三者が証明できない鍵はUNKNOWN/No-Go。
3. **RPO/RTOと法的判断**：失われる可能性がある業務記録、不可逆の会計確定・退会・領収書保持、個人情報の保存期間/閲覧権限、バックアップ暗号化、復元の許容停止時間・欠損量をユーザー承認事項として定義する。数値は未確定のため推測で記載しない。
4. **権限と鍵の分離**：実管理者/監査者/復旧担当者、署名鍵の発行・ローテーション・失効、WORMへの独立書込権限、外部アンカーの検証を別途設計。公開fixture鍵で実本人性・改ざん耐性を証明したと扱わない。
5. **Go/No-Go**：今回の架空モデルでは**全件No-Go**。本番における復元/二重POST/claim解除・実D1接続・実Secrets設定は別の明示的な事前承認が必要。承認があっても単回外部書込の安全性を先に立証する。

## テスト・継続保護

[第75専用回帰](../tests/check-d1-phase75-composite-failure-no-go-offline.py) は整合状態でもNo-Go、外部Drive欠損＋witness応答喪失、appだけ古い復元＋Drive ACL変造、WORMだけ古い復元＋Drive欠損、独立WORM/Drive停止・改ざん、現管理者降格/古いfence、app/WORM**両方**古い復元を検証。第74〜59、47 API `GAS_ONLY`、会計確定順/退会も[CI](../.github/workflows/d1-phase75-triple-failure-offline.yml)で実行する。

**維持するNo-Go：** 旧Sheets/Form→D1移行0、現47業務API `GAS_ONLY`。確定仕様 #341=A・#333=A・#318=B・#319=A、保護PR #42/#96/#100/#102、親Issue #219/#227を不変更。元2実D1・業務Worker/GAS・実Google Drive/ACL/LINE/LIFF・実本人/管理者/残高・実機・本番に接続/変更しない。CIとGitHub Pagesは実環境/実機の証拠ではない。
