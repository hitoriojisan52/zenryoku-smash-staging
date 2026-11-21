# 開発の現在地 — まずここから読む（ACTIVE_TASK）

> **最新性の規則**：GitHubのmain/未統合PR/Issue・最新CIを先に確認。下記SHAは観測時の値で、常に最新ではない。最新のユーザー明示変更が古い第26〜30工程のA/Bより優先。

## 第31工程 — ユーザー最新指示（2026-11-22）

- **確定仕様**：旧Googleフォームからの参加連絡は**正式運用開始時に導線を廃止**。運用試行時のGoogleフォーム`フォームの回答`は**D1移行しない**（第26工程全件履歴化・第27〜30工程の当該アーカイブ設計は不採用）。**試運用GAS版管理ツールで入力した実業務情報は継承**、ただし**過去の参加/欠席回答は移行不要**。旧3シートサンプルと架空21タブの実移行除外は維持。**全データに固定保存期限なし**、容量・業務上の必要性が生じた時に棚卸し/ユーザー判断（自動削除/圧縮なし）。[正式仕様](D1_APPROVED_REVISED_TRIAL_MIGRATION_AND_RETENTION_POLICY.md)。
- **作業時のmain**：`12d3d795ad1a945a8d369e2ecde02b2c17ef78f2`（PR #204まで反映）。未統合PR #42/#96/#100/#102は別の旧作業、無断統合しない。
- **今回の作業ブランチ**：`feature/d1-phase31-revised-gas-input-scope-no-expiry-20261122`。成果は仕様・影響分析・架空の移行可否ガードとCIのみ。**実Google/Cloudflare D1/GAS/Worker/LINE/本番変更なし**。
- **衝突対応**：旧13シートフォーム回答115件（うち過去73・反復11）への不変アーカイブ作成は不採用。一方、旧13シート**他の業務情報**やGAS版の実稼働データを全除外しない。GAS`出欠回答`を過去分のみ除外しても、`集金記録`/会計/領収書・操作履歴の整合は維持。候補D1`payments`→`attendances` FKの安全な取扱いは**未解決/実移送No-Go**。[技術](D1_PHASE31_REVISED_MIGRATION_SCOPE_AND_RETENTION.md)。
- **次の小タスク**：[Issue #205](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/205)で①GAS試運用の**実データ正本/入力画面の保存先**をREAD ONLYで特定（架空21タブを実データと混同しない）、②正式運用開始日の境界と「過去出欠」対「受付中/未開催の出欠」を区別、③会計/集金と過去出欠FKの整合設計・オフラインテスト。実データコピー/本番/API公開は個別承認までNo-Go。
- **引継ぎ**：[SESSION_HANDOFFの第132節](SESSION_HANDOFF.md)、[DEVELOPMENT_CONTINUITY_POLICY](DEVELOPMENT_CONTINUITY_POLICY.md)、[SPEC_PRIORITY_POLICY](SPEC_PRIORITY_POLICY.md)。
- **Issue管理**：[旧保存年数のIssue #202](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/202)は最新撤回でclose済み。次の実GASデータ確認・集金/会計FK問題はIssue #205で追跡。
- **PR・CI・配信**：この第31工程差分のPR/CIは作成・実測後に記録する。PR上の全テスト成功のみで現物移送の確認済みとは扱わない。

## 完了済み（第31工程の確定事項）

- 旧Googleフォームの試験入力・旧3シートサンプル・架空21タブの移行除外、GAS試運用の実業務情報を移す方針、過去の参加・欠席回答不要、全データ固定保存年限なしを**ユーザーが明示**。旧第26〜30工程の対象外アーカイブと期限設定を最新基準から撤回し、過去資料は研究履歴として保全。
- 実会計・メンバー・操作監査や過去集金のFKについて、欠落や二重計上を防ぐため**実移送はまだ許可しない**。

## 未完了（次工程と承認待ち）

- [Issue #205](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/205)：GAS試運用の本当の正本・ソースの対応をREAD ONLYで確認、切替境界・会計FK・未開催参加予定の安全性を検証。
- 旧Googleフォーム導線の切断は**正式運用開始時**。その時点のLINE/LIFF/管理画面の影響を含めて別途手順/承認待ち。
- Cloudflare実D1への業務データコピー・本番反映は依然No-Go。今回の架空オフライン実装は本番の移行機能ではない。

## 懸念・共通保護・停止条件

旧3シート`bk`サンプル除外、GAS実業務正本の保護、収支確定順・opening/残高・本人認証/LINE ID・権限/退会・領収書・操作監査・試合SHA不一致46版、現行47 GAS_ONLY API、既存Cloudflare Worker/Pages/GAS自動デプロイ方針と本番事前承認を維持。個人情報をGitHub/CI/Issueへ保存しない。Googleフォーム/原本/バックアップの編集・導線削除は**正式運用開始時に別承認**。性能改善・LINE機能拡張はD1移行完了後まで保留。

## 作業再開方法

GitHub main/PR/Issue/チェックポイントを照合 → 本書 → SPEC_PRIORITY_POLICYと最新確定仕様 → SESSION_HANDOFFの最新関連節 → 対象機能の現行GAS/Sheetsを確認 → 作業ブランチで設計/テスト → PR/CI成功 → 検証用main → 配信結果を別々に記録。中断時は未統合PR/Issueから復旧し、未実施を完了と報告しない。
