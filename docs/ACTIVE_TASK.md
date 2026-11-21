# 開発の現在地 — 最優先の最新ユーザー確定範囲

> 最終的な正本は実GitHub `main` + 未統合PR/Issue/CI。以下SHAは観測時点の値。古い第26〜31工程の広範な引き継ぎ判断を現行と解釈しない。

## 第32工程（2026/11/22）：初期移行元は実Googleの2シートだけ

- **最新ユーザーの確定仕様**：スプレッドシート「全力☆スマッシュ 運用管理ツール」の**`全体収支管理表` と `練習日程マスタ` の2シートのみ**を本番D1マイグレーション時に変換・移行する。他の旧データ（フォーム・出欠・集金個票・会員/申請/権限・退会・ビジター・領収書一覧・日付別・試合/操作履歴・旧3シートサンプル・架空21タブ等）は移行しない。**ただし各業務機能は新環境で引き続き運用する**。[確定仕様](D1_APPROVED_TWO_SHEET_CUTOVER_POLICY.md)。
- **変更点**：直前の第31工程の「会員/登録/集金等の旧入力を継承」の広い候補は最新指示により取り消し。旧Googleフォーム参加連絡導線は正式開始時に廃止。**固定保存期限は全データで設定せず**、容量/業務制約が生じた際に棚卸し・判断。期限/容量の自動削除禁止。
- **検証環境**：ユーザーが**架空テストデータ/テストユーザーの使用を許可**。本番の実会員を架空ユーザーとして扱わず、本番切替時は混入防止・初期管理者の本人認証/新規登録・復旧を別ゲートで検証。
- **対象2タブのREAD ONLY現物確認**：元`全体収支管理表`は1行目A:I、式で他タブを参照/残高Fの前行繰越。元`練習日程マスタ`は2行目A:G、C時間帯、D時間、G参加者一覧作成。旧架空21タブD1`ledger_rows`/`practices`の列と1:1でないため変換規則・金額/確定順・ID/kind/enabledの欠損を精査、**本番は不整合で停止**。[変換設計](D1_PHASE32_TWO_SHEET_TRANSFORM_PREFLIGHT.md)。
- **作業実績**：元main `12d3d795ad1a945a8d369e2ecde02b2c17ef78f2` からブランチ `feature/d1-phase31-revised-gas-input-scope-no-expiry-20261122` を作成し、[PR #206](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/206) を**6種類のCI成功後**に検証用main `c38496ffbb8e98748f70749ee3338461c5b5dcdb` へ統合済み。以前の広い旧GAS入力分類は常時拒否のSUPERSEDED、Phase32だけが2タブ限定の設計判定。
- **次のタスク**：[Issue #205](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/205)を2タブ変換・構造差/確定順と本番切替審査へ更新し、次工程で未確定ID/kind/version/enabled・会計処理規則・初期管理者の新規構築方法を解決。実2シートの全件変換/Cloudflare実D1データ移行・本番反映は**別の事前ユーザー承認**。
- **PR/CI/デプロイ**：[PR #206](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/206) は Phase31失効ガード、Phase32 2タブ変換架空SQLite、D1 schema、READ ONLY、spec、continuity **全6 job success**、main Phase31/32/READ ONLY **全success**。mainの[Pages #44931875311](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44931875311) build/deploy/report **全success**。既存Worker Buildsの同SHA結果は[第134節](SESSION_HANDOFF.md)に実測状況を区別。GAS/実Cloudflare D1移行/Google原本変更/LINE実機/本番は**未実施**。

## 完了済み（観測・変更範囲）

- 新規ユーザー指定の2タブのみを移行元に限定、旧固定保存期限撤回/過去フォーム回答除外を維持。対象2タブのヘッダーと限定行の式/型をREAD ONLYで確認。公開GitHub/CIへ実値・実ID・実会計額を載せない。
- 検証環境は架空ユーザー/データ利用可。ただし実会員本人認証や確定残高の同値性は架空データ成功だけで保証しない。

## 未完了（次の安全な開発小タスク）

- 本番用の2タブ全件実効値の型/日付/収支/確定順・繰越を**READ ONLYで照合**し、D1への`practice_id`,`row_id`,`kind`,`version`,`enabled`等の欠損と現会計のGASロジックの変換規則を決定。自動コピーはまだ禁止。
- 本番初期利用者/初期管理者/LINEの再登録・既存メニュー廃止を含む切替設計、検証用データ分離、復旧/本番承認手順の整備。

## 懸念・停止条件

- 元会計B〜Gの一部が移行しない他タブの数式に依存。**2シートに現れる実効値を使い、他タブの明細をD1へ移さない**。数式文字列の直コピー禁止。残高Fの繰越・確認状態H、負残高・確定順の同値、欠落/未計算/不一致でNo-Go。
- 旧3シート`bk`・架空21タブは実データソースでない。実Google/Cloudflare D1・本番やGAS/Worker/LINE/LIFFの設定/業務コードは今回変えない。47 GAS_ONLY API、管理者認証/権限、既存会計の確定順・排他・監査、旧試合SHA不一致の再加工は禁止。

## 作業再開・チェックポイント

GitHub最新main/未統合PR/Issues/check-run確認 → 本書 → [DEVELOPMENT_CONTINUITY_POLICY.md](DEVELOPMENT_CONTINUITY_POLICY.md)・[SPEC_PRIORITY_POLICY.md](SPEC_PRIORITY_POLICY.md)・[SESSION_HANDOFF.md](SESSION_HANDOFF.md)第133節と対象業務コード → 2シート架空検証を短いPRに分割し、CI/検証用main/Pages/Workerを別々に報告。新しいユーザー判断なしで実移行しない。
