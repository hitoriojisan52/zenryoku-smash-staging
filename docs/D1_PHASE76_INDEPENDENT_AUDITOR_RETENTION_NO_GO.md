# 第76工程：独立監査者・復旧担当者と証拠保持のNo-Go（完全架空）

基準：検証main `0e650fb8518e69f1b6b1e13facd6b73a5970b939`、[Issue #372](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/372)、第75工程の三系統複合障害No-Go。旧仕様の確定順/残高/本人/退会/単回外部要求・会計監査は変更しない。

## 実装範囲と境界

- [第76架空認可モジュール](../d1-staging/phase76/fictional_independent_authority_no_go.py)、[第4の独立架空SQLite schema](../d1-staging/phase76/fictional-separate-authority.sql)、[専用回帰](../tests/check-d1-phase76-auditor-retention-no-go-offline.py)。
- 第75のアプリ＋架空Drive＋架空WORMに対し**第4の独立架空権限・証拠台帳**を追加する。第75のREAD ONLY本人/管理者/旧fence・会計対象/監査鎖の照合を再利用し、親実装へ復旧・再送・権限ルートは追加しない。
- 偽の発行元・架空subject・架空ticket・役割 epoch・失効・期限を台帳で再検証。自己申告 `independent_auditor_attested` 等やURL入力・role文字列で権限を付けない。同一人物が管理者・監査者・復旧担当を兼ねる/セッション別人への差し替え/退会・降格・旧fence・期限切れは拒否。
- **完全架空で正しく分離できた場合でも** `independent_auditor_verified=false`、復旧GO/実復元/claim解除/二度目POST/PII閲覧/日程削除/証拠削除はすべてfalse。本物のID発行元・第三者署名鍵/独立WORM/外部アンカー・組織独立性やRPO/RTOの検証を提供しない。合成SQLite間に分散トランザクションがあるとは主張しない。
- 証拠は架空の3種 `review_event` / `receipt_reference` / `schedule_preimage` の件数・連結ハッシュのみ扱う。本文/領収書バイト/氏名/メール/LINE ID/ファイルURL/実SHAは公開しない。SQL triggerは更新/削除を拒否するが、管理権限でtriggerを落とせるため本物のWORMではない。架空chainの自己整合は真正性の外部証明にならない。

## 証拠保持・PII・RPO/RTO：未決定事項の明文化

| 対象 | 第76工程の安全な扱い | 実運用で必要な決定 |
| --- | --- | --- |
| 管理者レビュー/監査証拠 | append-only候補、既存過去eventを書換・再署名しない | 独立鍵、真正な署名検証者、監査者アクセス権限 |
| 削除済み日程のpreimage | 架空識別子の存在のみ、未承認の削除/復元なし | 会計・退会記録との関係、本人情報と保管年限 |
| 領収書参照IDと外部原本 | raw ID/ファイル本体/ACLは返さずREAD ONLY監査に限定 | 元Drive/バックアップの保存、第三者閲覧、訂正・削除依頼 |
| PII/個人情報 | `DENY_PENDING_APPROVAL`、表示・検索・出力なし | 法令/運用上のアクセス権と必要最小化、鍵保護 |
| 保管期限・証拠削除 | `UNDECIDED` + `delete_after=NULL`、自動削除なし | ユーザーによる保持方針・例外処理と承認手順 |
| RPO/RTOと復元順序 | 数値を設定せず、復旧GOは常にfalse | 実外部アンカー、世代整合、失われる操作と許容停止時間 |

**補足：** 旧Sheetsからの移行禁止と既存の「固定の自動削除期限を設けない」方針は維持。新D1上の証拠保管期限や実PII閲覧をこの工程で勝手に確定しない。

## 回帰と停止条件

Phase76では合成権限3主体の分離成功でもNo-Go、無効発行元/偽装ticket/有効期限/role変更/失効/旧fence/管理者降格/同一人兼任、SQL immutable保護/privileged trigger除去後の改変検出、3証拠種別不足、8回のREAD ONLY無変更を検証。Phase75〜59と既存47 `GAS_ONLY`、会計確定順・退会は[専用CI](../.github/workflows/d1-phase76-independent-audit-offline.yml)で検証する。

**実施禁止：** 旧Google Sheets/Form→D1移行0。元2実Cloudflare D1、実業務Worker/GAS、実Google Drive/ACL、実LINE/LIFF、実管理者/初期残高、公開API、Secrets/鍵、実復元/削除、本番反映は未実施。実D1 migration・実WORM/鍵/本番DR訓練、実利用者の役割承認は**ユーザー事前承認事項**。保護PR #42/#96/#100/#102と親Issue #219/#227を維持。CI/Pagesと実環境・実機は別に記録する。
