# 第74工程：独立架空WORM証拠と復元後のNo-Go監査（完全架空）

2026/11/22。起点検証main `10cfda4045950833b274fbff4f5b237ea0cd375e`、[Issue #366](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/366)、第73工程の不可変監査チェーンを拡張。**本工程は実D1・実Cloudflare/Drive・実会員・本番への適用ではない**。

## 三つの独立した架空DB

1. 架空アプリD1（既存Phase61〜73）：新規アプリが将来作成したデータだけを模したSQLite。既存 `p72_admin_review_event`・`p73_review_head`・`p73_review_link`・会計・領収書・claimは不変更。新設の[app-side schema](../d1-staging/phase74/fictional-app-witness-claims.sql)は `p74_enrollment`（**監査イベントを一件も作る前だけ**）と `p74_witness_attempt`（receipt+seqごと単回、更新/削除不可）を別管理する。
2. 既存の独立fake Drive：架空添付ファイルの検証のみ。今回のWORM検証処理では**ファイル/ACL/内容/参照は変更しない**。
3. さらに独立した新しいfake WORM SQLite：[外部証拠schema](../d1-staging/phase74/fictional-independent-worm.sql)に `p74_worm_anchor`（receipt別のseq、元Phase73リンクMAC、前件独立アンカーMAC、現アンカーMAC）だけを保持。triggerで順序逆転、UPDATE/DELETEを禁止。ただしこれは**本物のWORMハードウェア/クラウドimmutableストレージではない**。

## 監査操作と分散不可の限界

[架空処理モデル](../d1-staging/phase74/fictional_worm_restore_guard.py)の `append_review_and_first_witness` は最初に現在管理者のsession/fence・正確な日程/ledger/receipt操作IDの一致と、既存の第73元監査チェーン＋独立WORMが一致することをREADで調べ、アプリDBへ新たな第72review＋第73link/headを一つの原子transactionでcommitする。**その後**、独立WORMへの新たな書込みの前に、アプリDBへ `p74_witness_attempt` をcommitしてから、架空WORMへ一度だけINSERTする。

これは**三DB共通の原子transactionではない**。アプリDB commit後・WORM claim前の中断は `HOLD_UNCLAIMED_TAIL` であり、現在管理者の再検証後にだけ初回アンカー送信が可能（Phase70の添付POST再試行とは別）。すでにclaimが存在するのにWORMの書込み結果が不明なら `HOLD_ANCHOR_OUTCOME_UNKNOWN` とし、**同じアンカーの自動再POST/書直しを絶対に認めない**。外部応答のみ失った場合でもWORM証拠が実在して一致すれば `ALIGNED_VERIFIED` として**読み取りのみ**照合できる。旧第72/73だけの監査履歴を、後から「当時WORMで証明済み」と組み替えない。

管理者READ ONLY照合 `inspect_read_only` は次の状態を区別する。

| 状態 | 意味/禁止事項 |
|---|---|
| `EMPTY_VERIFIED` / `ALIGNED_VERIFIED` | 全く空か、架空アプリ側・別WORM側のMAC/順序/attemptがその時点で一致。ただし外部アップロード/日程削除の許可は**ない** |
| `HOLD_UNCLAIMED_TAIL` | アプリ側に新しいレビューが1件あるが、外部への最初の試行claimは未発行。現在管理者が初回試行の安全条件を再検査するまで保留 |
| `HOLD_ANCHOR_OUTCOME_UNKNOWN` | 先にclaimを作成したがWORM側の最新記録がない。通信断とWORMバックアップ巻戻しは区別不可能なため、二度目のWORM書込み禁止 |
| `HOLD_RESTORED_APP` | 別WORMの履歴がアプリDBより先にある。アプリDBだけ古いスナップショットに戻った疑い、操作禁止 |
| `HOLD_DIVERGED` / `HOLD_WORM_INTEGRITY` / `HOLD_APP_CHAIN_INTEGRITY` | MAC/順序/元監査の不整合。追記・再試行・削除不可 |
| `HOLD_CLAIM_INTEGRITY` / `HOLD_GAP_OR_RESTORED_WORM` / `HOLD_LEGACY_OR_RESTORED_APP` / `HOLD_WORM_UNAVAILABLE` | 不変attemptの欠落、複数件の証拠隙間、事前enrollmentなし、WORMアクセス不能。すべて保留 |

全応答は件数/安全状態のみで、実ファイルID/bytes/個人情報/公開URL/署名材料を出さない。`upload_retry_authorized=false` / `witness_retry_authorized=false` / `automatic_resume_authorized=false` / `deletion_authorized=false`。WORMは独立であり両DBの書込が一致する保証はない。**古いWORMだけを復元すると、アプリclaimに残った一度限りの外部保存結果を永続的に判断できなくなる場合がある**。本稿ではその差をHOLD扱いにして、監査イベント/証拠・claimを削除したりWORMを偽造して埋め直したりしない。

## 回帰・ユーザー判断が必要な残存問題

[専用回帰](../tests/check-d1-phase74-worm-restore-offline.py)、[CI](../.github/workflows/d1-phase74-worm-restore-offline.yml)：別々のアプリ・Drive・WORM sqliteで2管理者/2件の正常記録、外部WORM応答喪失、書込失敗・claim後WORM欠損、claim前の単回初回送信、アプリのみ・WORMのみバックアップ巻戻し、監査ヘッド/証拠改ざん、旧Phase73未enroll/古い権限・8並列同review ID、添付完了/日程削除後のarchive保持を確認。Phase73〜59、47 GAS_ONLY、会計確定順/退会を回帰。

本番保全を証明しない重要事項：第73/74 HMACの鍵はソース公開の**架空テスト鍵**。実Cloudflare native/D1+Drive+WORMの強い分散atomic、真正なWORM/独立のaccess separation、鍵の発行・ローテーション・保管、外部アンカーの真正な時刻と復元後のフェンシング、実バックアップ暗号化、RPO/RTO・保持期限・PII/法令対応は未承認・未検証。実在の監査証拠をこの架空方式で保全済みとはみなさない。

**変更禁止**：旧Sheets/Form→D1移行0、現47 API `GAS_ONLY`。元2実D1/業務Worker/GAS/実Google Drive/LINE/LIFF・実会員/管理者・実残高・実機・本番への変更なし。確定済 #341=A、#333=A、#318=B、#319=A、未統合保護PR #42/#96/#100/#102、親Issue #219/#227を維持。実配備/実Secrets/事業データ操作にはユーザーの別途事前承認が必須。

CI合格後に限り検証main統合、GitHub Pagesと実業務環境の成功/未検証を区別する。
