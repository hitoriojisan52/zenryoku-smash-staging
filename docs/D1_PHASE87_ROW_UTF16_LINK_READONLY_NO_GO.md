# 第87工程：GAS削除preimageの物理行座標・D1候補9表・試合UTF-16/SHA・共有リンクNo-Go（架空READ ONLY）

起点：2026/11/23 検証main `60ee05f2d940b0632db08eab9b803d2a5ebaa9b7`、[Issue #404](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/404)、前工程の[第86成果](D1_PHASE86_ARCHIVE_CHUNK_NO_GO.md)。

## 現行実装を基準とした差分

- 現GAS `scheduleDeleteTargets_` は **8タブ**（出欠9列、集金6列、現金9列、試合セッション5列、試合版9列、試合操作7列、閲覧リンク6列、ビジター申請13列）を `{rowNumber:i+2,cells:row}` でsnapshotに保存する。`rowNumber` は削除前のSheets物理行番号であり、候補D1のID/主キーや `rowid` とは同一でない。
- 日程そのものは **9セルのみ**、`scheduleArchivePrepare_` snapshotに日程の`rowNumber`は保存していない。収支は `scheduleDeletePlan_` の `entries_` 業務オブジェクト `ledgerBefore` / `ledgerRemoved`であり、**会計の物理行番号は保証されない**。元物理順を勝手に算出しない。元Google原本のデータを移す計画へ戻さない。
- GASの8タブセル列と候補D1の8表列は、それぞれ計8/9/13などの全フィールドの対応関係は存在するが、Sheetsのnative Date/boolean/null/文字列とD1 TEXT/INTEGERの**実データ変換契約は未承認・未検証**。型が異なれば今回の完全架空比較でも一致とは判定しない。物理行順や過去の旧データの忠実移行が実証されたとは報告しない。
- 9番目の `ledger_rows` は元`ledgerRemoved`の16業務フィールドと候補16列を合致する架空値で比較。未確定でも元`ledgerBefore`と一致しない行、opening/confirmed、外部`receiptFile_id`の権利・アクセス未証明はNo-Go。集金→出欠→日程のFK保護、残高の確定順・サーバー権限は維持。

## 試合のUTF-16と共有リンク

- 現GAS `matchCommit_` は `JSON.stringify(state)` の**UTF-16コード単位**で30,000ずつ分割、最大30チャンク、`matchHash_(json)`（UTF-8テキストのSHA-256想定）で全体を照合し、すべて`ready`にしてから有効ポインタを更新する。`matchLoad_` は`activeRevisionId`、全チャンク番号/総数・同一SHA、`ready`、復元JSONのハッシュを検査する。旧7列互換を削除しない。
- [架空のUTF-16検証](../d1-staging/phase87/fictional-match-utf16-sha.cjs) はJavaScriptの`slice`をそのまま使用。**30,000境界でサロゲートペアが左右に分かれても、全文を先に結合してからSHA-256を取る**。チャンク単位で個別UTF-8ハッシュを取り直さない。NFC/NFDやJSONプロパティ順の自動正規化・再シリアライズ、過去のSHA不一致値の自動修復を禁止。架空一致を実46件のSHA修復・実復元として扱わない。
- 現`matchDeletePlan_` は**失効していない**閲覧リンクだけを `links:{rowNumber,cells}` で退避し、`matchDeleteExecute_`でD列の失効日時を変更する。候補D1の`guest_links.revoked_at_raw` が非空でも、外部既発行URLのアクセス不能・キャッシュ/トークン失効・別ストア原子性は証明されない。元の退避セルと失効後DBの完全一致は期待せず、preimageとの違いを監査する。
- 旧GASの試合削除後`audit_` catchと、将来D1の承認済みB「監査失敗は更新全体rollback」は別。旧GASは変更せず、D1移管へは安全仕様を適用するまでNo-Go。

## 今回追加した架空診断

- [GAS8タブ→D1候補8表、ledgerRemoved→9番目の収支表](../d1-staging/phase87/fictional_snapshot_field_parity.py)：**SQLite `:memory:` + SYN-IDのみ**。元行番号の重複/1行目・列幅・日程違い・全セルと型、複合revisionID/chunk番号、元収支16項目・残額、未失効リンクを診断。値・個人情報・token_hash・receipt_file_idは出力しない。すべてSELECT/PRAGMA、`real_go=false`。
- [全列・物理座標の回帰](../tests/check-d1-phase87-snapshot-fields-offline.py)：正常な完全架空9表、セル値/型/ID/行番号/列欠損、会計preimage不一致、未失効リンクと失効後状態の差、disk DB拒否、query_only、PII非出力を確認。
- [試合UTF-16とSHA回帰](../tests/check-d1-phase87-match-utf16-offline.cjs)：境界で絵文字のサロゲートペアが分かれるケース、結合後SHAと各部分UTF-8計算の差、SHA改ざん、chunkの欠落/重複/番号、staging、元JSONコード単位差、JSON破損、架空以外拒否。
- [専用CI](../.github/workflows/d1-phase87-row-utf16-readonly-offline.yml) でPhase86〜74、47 `GAS_ONLY`、会計確定順・退会を回帰。CIが成功してもLINE/LIFF・Cloudflare D1・GAS/Worker・Drive・実機の実証にはならない。

## 実運用No-Go・承認境界

1. 旧Sheets/FormからD1へ**移行0件（今後も禁止）**。本工程の旧GAS比較は、確定した新アプリ業務仕様を守るための**構造的照合**であり、旧原本を移送元として再採用するものではない。
2. 元2実D1、業務Worker/GAS/Google Drive/LINE/LIFF、実利用者・管理者・開始残高/日付・Secrets・本番は不変更。現47業務APIは `GAS_ONLY`。
3. 実D1のトランザクション、9表preimageの完全性とWORM/第三者監査、本人・操作IDの実発行元、旧試合SHAの真正性、外部リンク・領収書/PII、復元・退会後履歴の安全性は未証明。実切替・削除・復旧・公開はユーザーの別途承認が必要。
4. 未統合保護PR #42/#96/#100/#102、Issue #219/#227、未公開日程の会員閲覧を判断待ちとした[Issue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)を維持。

**結論：架空フィールド/UTF-16/リンク診断を追加しただけであり、実削除・実データ移送・実復旧はNo-Go。**

## 初回〜修正後PRのオフラインCI証跡（2026/11/23）

[PR #406](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/406) の2つのCI失敗を記録：[#45043607502](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45043607502) は架空ledger診断が`kind` index7を`status`と取り違えた実装誤り、[#45043666797](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45043666797) は旧GAS readback SHA式に存在しない`if(`を静的テストが前提とした誤記。いずれも実業務ソースを変更せず修正した。

修正後コードhead `4288cf05d49ab55c4442288114d16d24c757eda1` は[Phase87専用 #45043713747](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45043713747)（Phase86〜74、47 GAS_ONLY、会計/退会を含む）、[schema #45043713734](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45043713734)、[spec #45043713758](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45043713758)、[continuity #45043713825](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45043713825) **4/4 completed/success**。このdocs追記head/検証mainへの統合はまだ未確認。実D1/Worker/GAS/Drive/LINE/LIFF/Pages/実機・本番は未実施・未確認。
