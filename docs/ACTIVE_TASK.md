# 開発の現在地 — まずここから読む（ACTIVE_TASK）

> **最新性の規則**：このページは短い索引。GitHub `main` の最新コミット・未統合PR・Issue・直近CIを毎回先に確認する。下記SHAは「このページを作った時点の観測値」であり、常に最新という意味ではない。旧い状態が残っていたら未確認として照合・修正する。承認・仕様判断は勝手に更新しない。

## 第30工程 — 最新のユーザー判断・作業チェックポイント（2026-11-22）

- **今回のユーザー承認**：D1の現行13シート元フォーム回答履歴は**固定保存期間を設け、期限到来時に管理者個別審査**するA。**保存年数と起点は未決定**。次に両項目をユーザーへ確認する。自動削除、実データの変更/移送、本番は未承認。
- **基準main観測**：`a4a6d710417f4493667f2651f604b9b00e130af2`。ユーザーA/B判断前にD1第29工程PR #199/#200済み。未統合PR #42/#96/#100/#102は別の旧機能なので本作業と混ぜない。
- **第30工程の完成PR**：[PR #203](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/203)（ブランチ `feature/d1-phase30-retention-period-review-policy-20261122`）を検証用main `6c10168cf95df3c955cef176573aa19f3d38cef4`に統合済み。次の作業は**保存年数と起点のユーザー回答**。
- **変更対象**：保存期間の承認仕様・設計と、年数/起点未設定で期限未算定、設定されても自動削除せず管理者審査のみの**架空オフラインJS/CI**。会計・認証/47 GAS_ONLY API・Google原本/Cloudflare実D1/本番には変更なし。
- **次に必要なユーザー判断**：何年間か、および「練習開催日／フォーム回答日／D1初回移行日」のいずれを期限計算起点とするか。どちらも未承認なので現時点で閾値の実設定はしない。確定後も元同意/利用目的、Google/バックアップ未解決、本番・実D1移送/データコピーの別承認が必要。
- **検証欄（PR #203）**：第30工程offline CI、spec、schema、READ ONLY、continuity **全成功**。main Phase30・READ ONLYも成功。Pages build/deploy/report-build-status 全成功。Worker Buildsは §131 の最終実測を参照。**実Cloudflare D1移送/個人情報変更は未実施**。[詳細](D1_PHASE30_FIXED_RETENTION_REVIEW_PREFLIGHT.md)／[承認仕様](D1_APPROVED_FORM_HISTORY_FIXED_RETENTION_REVIEW_POLICY.md)／[引継ぎ§130](SESSION_HANDOFF.md)。

## 最終観測チェックポイント
- 観測日：2026-11-22（日本時間）
- 観測時の検証用main：`b0ea424fb1e9c3e0ca171931fdcbcd5cbb1ca1de`（PR #200：D1第29工程検証記録）
- 現在の業務機能開発：**D1移行の第29工程まで設計／架空オフライン検証**。現行のGAS/Sheetsは業務正本であり、D1実データ移行や本番切替は**No-Go**。
- このページの維持責任：**次の開発作業を担当するChatGPT**。各作業チェックポイント・PRごとに最新化し、未統合の作業はブランチ/PRへの参照を残す。

## 完了済み（根拠）
- 第29工程：参照専用フォーム回答履歴の例外的PII処理を**将来のD1内の指定行のみ**とするユーザー承認B。Google原本・バックアップは未解決とする。架空SQLite/JSのオフライン検証、PR #199→#200 の記録・検証用mainのCIとPages/Worker Buildsの成功を記録済み。
- 詳細と証跡は [SESSION_HANDOFFの第127・128節](SESSION_HANDOFF.md)、[Phase29設計](D1_PHASE29_D1_ONLY_EXCEPTION_SCOPE_PREFLIGHT.md)、[確定B仕様](D1_APPROVED_D1_ONLY_HISTORY_ERASURE_SCOPE_POLICY.md)。本書は詳細文書を置き換えない。
- 既存のGAS/Worker/Pages/GitHub Actions経由の検証環境デプロイ方針と本番事前承認は継続。[デプロイ手順](DEPLOYMENT_AND_USER_ACTIONS.md)

## 未完了・次の業務タスク
1. **ユーザーは保存方式Aを承認済み**：固定保存期間を設け、期限到来時に管理者審査（自動削除なし）。次は **①保存年数、②開始起点（練習開催日/回答日/D1初回移行日）** の回答待ち。2項目とも未承認で `null` のまま。[第30工程](D1_PHASE30_FIXED_RETENTION_REVIEW_PREFLIGHT.md)。
2. 決定後も、仕様優先順位・本人認証・会計整合・47 GAS_ONLY API・実データ移行/Google原本/本番変更の個別承認ゲートを維持。
3. ChatGPTチャット継続性の改善：この状態ファイル、[継続ポリシー](DEVELOPMENT_CONTINUITY_POLICY.md)、PRテンプレート、GitHub Actionsの引継ぎチェックを導入。**導入PRのCI・merge・配信結果は実測確認後にだけ記録する**。

## 懸念・禁止事項
- 旧3シートのサンプル台帳をD1に移さない。現行13シートのみ将来の正本候補。
- 架空試合の旧SHA不一致46件を勝手に修復・移送しない。
- フォーム回答PIIをGitHub/CI/Issue/PR/チャットの引継ぎ文書へ貼らない。Google原本/バックアップへの変更は禁止。
- 本番反映、実D1データ移送、業務API公開・権限緩和はユーザーの別途明示承認が必要。性能改善・LINE機能拡張はD1移行完了まで保留。
- [SPEC_PRIORITY_POLICY](SPEC_PRIORITY_POLICY.md) の1〜5の優先順位を変更しない。

## 作業再開・チェックポイントの書式
作業ごとに以下を具体的に更新する。**「作業中」に強制終了しても、ブランチ・コミット・PRから復旧できる情報を残す。**

| 項目 | 必須記録 |
| --- | --- |
| 作業ID | Issue番号または一意の短いタスク名 |
| 実施内容 | 完了・作業中・未着手を区別 |
| 保存先 | ブランチ名、最終作業コミットSHA、PR番号（存在するとき） |
| 検証 | 実施したテストと結果。未実施は未実施と記す |
| 配信 | PR / main / Pages / GAS / Worker / 実機を別々に記す |
| 次の1操作 | 新チャットが最初に実施する具体的な操作 |
| ブロッカー | ユーザー承認待ち、外部設定、未解決リスク |

**新しいチャットでの順番**：main/PR/Issue実測 → 本書 → [仕様優先順位](SPEC_PRIORITY_POLICY.md) → [引継ぎ詳細](SESSION_HANDOFF.md)の関連節 → 対象コード → 小タスク実施。古い冒頭のバージョン記載だけで再開しない。
