# 全力☆スマッシュ — 検証環境のGitHub/GAS/Cloudflare更新とユーザー作業案内ルール

## 2026/12/31 包括承認・自動配備
[最新優先規定](DEVELOPMENT_CONTINUITY_POLICY.md#autonomy-20261231)（#1286）。承認済対象の通常検証配備は追加承認なし、品質/排他/対象版/環境/実資源の安全ゲート成立が条件。本番操作直前に固定検証版・検証結果・影響・移行/復旧条件をDot上で提示し、明確なPO本番最終承認を記録する（検証合格だけでは代替しない）。実DB構造変更は別途承認。承認後の定型backup・移行・配備・読戻し・安全な復旧を自律継続。対象差替え/重大仕様/不可逆・範囲外操作は別判断。Native Environment等のプラットフォーム必須承認は維持し、単なる本人手入力は正規代理経路を検証して削減する。Dot代理を本人手入力と記録しない。未実証の自動化完了報告は禁止。
更新日：2026-11-19。**新しいチャットを開始した場合、この文書を最初に読む**。
確認済みの基準：GitHub PR #47、Cloudflare Workers Builds 成功、ユーザー提供の `/health` 応答とGASスクリプトプロパティ設定完了報告。
この文書は`docs/SPEC_PRIORITY_POLICY.md`の5段階優先順位に従う。以下の旧検証手順は本番に流用しない。2026/12/07のチャット内完結・D方式共通原則のみ両環境に適用する。

## 2026/12/09 設定操作のAI実行原則

[継続ポリシーの設定操作節](DEVELOPMENT_CONTINUITY_POLICY.md#20261209-最新承認設定操作のai実行原則d方式共通)を適用する。検証・本番の設定変更/読戻しは既存連携と標準APIでAIが実行し、チャットで対象・変更・影響・復旧を承認する。本人起動/独立承認等の必須ゲートは代替検証まで維持。操作不能を確認した不可避な例外のみ本人操作。今回のV9公開は既存成果・固定対象を再利用し、新規Workflow・追加課金・再配備・利用量取得改善は不要。実行経路未検証の状態を自動化完了と報告しない。

## 2026/12/08 GEN65 最新承認
[継続ポリシーの最新節](DEVELOPMENT_CONTINUITY_POLICY.md#20261208-最新承認無料枠本番受入の必要十分化gen65)を優先。欠測復旧の追加観測/管理機構を増やさず既存実測・承認済み真正NO_DATA経路を再利用する。未対応の実行ゲートは代替成立前に迂回しない。本番受入での識別可能なテストデータを許容し、既存機能で削除/確定解除、正当な残高/データとの照合、ログ保持を完成条件とする。Zero Trust不要・登録済利用者のアクセス許容。LINE切替/意図しない通知・正式公開・追加費用・予約は別扱い。Version8の入口開放実行経路と操作起因のLINEメニュー同期/通知の扱いは現状未確定であり、既存安全条件を維持して必要最小限の手順を確定する。

## 最新承認境界（2026/11/24 21:26 JST）

独立検証環境の構築・設定・機能有効化・反映等は承認済み範囲に従う。2027/01/02の最新方針により実DB構造変更（検証・本番）は別途承認、架空試験は包括範囲。業務/UI仕様の変更判断、実データ・既存運用環境・本番/切替は従来の個別承認制。ユーザーに同じ技術承認を繰り返し求めない。必要なCI・対象照合・必須Environment承認・実機確認は維持。[正本](DEVELOPMENT_CONTINUITY_POLICY.md#最新承認境界20261124-2126-jst)／[ユーザー承認記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7131464170)。

## 0. 役割分担：ユーザーにコードのコピーを依頼しない

**検証用のソース更新はChatGPTがGitHub連携ツールで自ら実行する。**
- 作業ブランチを作成→変更→回帰テスト→PR→成功確認→`main`へ統合。
- GitHub→検証用GAS：**GitHub Actions + claspによる既存デプロイ更新**。
- GitHub→検証用Worker：**Cloudflare Workers BuildsのGitHub連携**。PR統合後、Cloudflareのチェックと公開`/health`で確認する。
- GitHub→検証用画面：GitHub PagesのデプロイとLINE LIFFの起動確認。
- ユーザーに`worker.js`や`コード.gs`を手作業でコピー／貼り付け／デプロイさせない。**GitHubから実行できない具体的な原因**（権限エラー、連携解除、Cloudflare Builds失敗、GitHub Secrets失効など）がある場合だけ、リンクと正確な手順を提示してユーザー操作を依頼する。
- ChatGPTがCloudflareダッシュボードやGASのスクリプトプロパティを直接操作できるとは想定しない。GitHub更新成功と手動設定の完了は別物。

### 2026/12/07 チャット内完結・D方式（確定原則）
- ユーザーの承認と操作を分離。通常配備・読戻し・ログ・設定値入力はAIが担当し、直接実行・既存自動起動・標準機能を優先する。検証mainの自動配備を維持。本番は検証済み承認対象SHA/成果物を固定し、productionを独立したリリース管理先として、チャット個別承認1回と定型配備・読戻しの実証を目指す。未承認コード混入、本番自動波及を禁止。
- 初回構築・初期登録・特殊復旧は通常更新から分離する。現行owner手動・単回許可・独立承認・対象SHA・環境・無料枠・共有排他・結果不明非再送は承認済代替の実装・検証まで維持する。既存固定offline/read-only起動を本番変異に拡張しない。詳細は [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789#issuecomment-7480205296)・[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7480210649)・[#981](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/981#issuecomment-7474335881)。新規権限・課金・安全条件変更・実本番操作は別承認。
- 通常配備の成功条件は承認対象版と稼働版の一致、配備ログ・必要な動作/読戻し、非重複、環境独立。検証手動起動ゼロ・本番原則チャット承認1回＋外部起動ゼロを実証し、未実証は完了扱いしない。不可欠な外部操作は事前可否確認し、下記必須フォーマットに従う。

## 0.1 Cloudflare API Token案内ルール（2026-11-24）

**Token作成の正本導線（2026/11/24公式確認）**：[Account API Tokensを直接開く](https://dash.cloudflare.com/?to=%2F%3Aaccount%2Fapi-tokens) → 対象アカウント → Manage Account → Account API Tokens → Create Token。Worker用は Scope = Specified Workers → 対象Worker1件 → Editor。D1用は同じAccount API Tokens入口から Account / D1 / Edit。D1権限は対象アカウント範囲であり個別DB限定と誤説明しない。Worker用にプロフィール `/profile/api-tokens` のAccount policy画面へ誘導しない。新規作成時だけ案内し、既存の成功済みTokenは再発行・拡権しない。現行画面のラベルを公式資料と照合し、不明なUI項目は推測しない。[Worker個別権限公式](https://developers.cloudflare.com/workers/authorization/workers/)・[Account token公式](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/)・[D1 token公式](https://developers.cloudflare.com/d1/tutorials/import-to-d1-with-rest-api/)。

## 1. 設定・動作の現時点の基準（2026-11-19）

| 対象 | 確認方法 | 状況 |
| --- | --- | --- |
| Workerコード | [PR #47](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/47) | `worker.js` v0.16.53をGitHub側で更新し`main`統合済み |
| Worker Git連携 | [Cloudflare Workers Buildsの実行結果](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds/7bbd11de-6bc9-4637-b168-940f6d87d985) | **GitHubからCloudflare Workers Buildsへの自動反映に成功**。次回もBuildsの結果を改めて検証 |
| Worker実反映 | [公開/health](https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev/health) | **ユーザーが実応答を確認**：`ok:true`、`status:"deployed"`、`version:"0.16.53-stage-withdrawal"`、`codeRevision:"stage-v1653-github-sync-20261119"`、`configured:true`、`channelMatchesLiveLiff:true` |
| Worker環境変数 | [Cloudflare設定](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/settings) | **ユーザーがVariables and Secretsの更新完了を報告**。変数値そのものを外部から再読取したわけではない |
| GASソース/デプロイ | [GAS自動デプロイ履歴](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/gas-staging.yml) | v0.16.53の自動デプロイ成功記録あり。後続の改修時は**その回の**成功を再確認 |
| GASスクリプトプロパティ | [接続検証用スプレッドシート](https://docs.google.com/spreadsheets/d/1XcsXwrPdRfDSPs8ibD7bfOGBM7zMxeSINFc9YlFBwac/edit) | **ユーザーが更新完了を報告**。GASプロパティ画面の値をGitHubから直接検証したわけではない |
| 退会の実機E2E | [運用管理LIFF](https://liff.line.me/2012602642-XBSkXduO) | **未実施**。公開`/health`は退会の両側ゲート成立や実行権限を保証しない |

> 過去の`/health` `0.16.40`や「Worker連携未確認」との記述は**歴史的記録**。上表の2026-11-19実確認済み`0.16.53`が現時点の基準。次のコード改修後は再検証する。

## 2. ChatGPTによるGitHub→検証GASの自動更新

**現行の経路**
- [GitHubリポジトリ](https://github.com/hitoriojisan52/zenryoku-smash-staging)
- GASソース：`gas-staging/コード.gs`、`gas-staging/AccessAndGuestV160.gs`
- ワークフロー：[`.github/workflows/gas-staging.yml`](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/main/.github/workflows/gas-staging.yml)
- [Actions「Staging GAS - GitHub / clasp」](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/workflows/gas-staging.yml)
- デプロイスクリプト：`scripts/gas-staging-deploy.sh`、保護検査：`scripts/gas-staging-guard.cjs`

**ChatGPTが行うこと**
1. GitHubソースと旧業務仕様を調査し、既存仕様・安全性・ユーザー変更指示の優先順位を確認。衝突・懸念は先に報告する。
2. ブランチとPRを作成し、GASを含む既存回帰テストに加え今回の試験を通す。
3. `main`にマージする。次のパスの変更だけがGAS自動デプロイを起動：`gas-staging/*.gs`、`scripts/gas-staging-guard.cjs`、`scripts/gas-staging-deploy.sh`、`.github/workflows/gas-staging.yml`。**文書・Workerだけの更新ではGAS自動デプロイは動かない**。
4. GitHub Actionsの対象実行が成功し、既存ステージングデプロイIDが更新されたことをログで確認。ソースドリフト、失効した認証や権限、テスト失敗なら**停止し、強制上書きしない**。
5. 元のGAS WebアプリURL、スプレッドシートの整合性・旧仕様・LIFF動作のうち検証できる範囲を確認。**CIとGAS実反映と実機確認を分けて報告**。

既存のGitHub Actions Secrets名は`GAS_STAGE_SCRIPT_ID`、`GAS_STAGE_DEPLOYMENT_ID`、`GAS_STAGE_CLASPRC_JSON`。値は取得・表示・チャット送信させない。GitHubから利用可能ならユーザーへ再設定を依頼しない。

**万一GitHub Actionsの認証が必要になった場合だけ**：ユーザーに[GitHub Actions Secrets設定](https://github.com/hitoriojisan52/zenryoku-smash-staging/settings/secrets/actions)を提示し、何が不足かを具体的に伝える。機密の`GAS_STAGE_CLASPRC_JSON`やトークン値をチャット・コミットへ貼るよう求めない。詳しい初期設定は [gas-staging/README.md](../gas-staging/README.md) を参照。

## 3. ChatGPTによるGitHub→検証Cloudflare Workerの自動更新

**現行の経路**
- `cloudflare-worker/worker.js`
- `cloudflare-worker/wrangler.toml`：
  - `name = "zenryoku-smash-staging-api"`
  - `main = "worker.js"`
  - `keep_vars = true`
- Cloudflare Workers Builds：GitHubリポジトリ`hitoriojisan52/zenryoku-smash-staging`・`main`、Root directory `cloudflare-worker`、Build command空欄、Deploy command `npx wrangler deploy`。
- [GitHub対象Workerコード](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/main/cloudflare-worker/worker.js)
- [Cloudflare Workers Builds詳細](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds/7bbd11de-6bc9-4637-b168-940f6d87d985)
- [Worker /health](https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev/health)

**ChatGPTが行うこと**
1. Workerコードの変更もGitHub PRで行う。ユーザーにCloudflareの「Edit code」へソースを転記させない。
2. `main`マージ後のGitHubコミットに対する **`Workers Builds: zenryoku-smash-staging-api`** のチェックが`success`であることを確認する。GitHub ActionsのPages/GASとは別のチェック。
3. `/health` のバージョン・コード識別子・`configured`・`channelMatchesLiveLiff`を確認する。公開HTTPへのアクセスが使えない場合、ユーザーに[このリンク](https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev/health)の応答JSON（**秘密値を含まない**）だけを共有してもらう。
4. 連携が失敗・解除された場合のみ[Cloudflare管理画面](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds)のリンクを示し、具体的な失敗・修正手順を案内する。**正常なWorkers Buildsがある場合は再接続を求めない**。
5. Cloudflare管理画面のVariables and Secretsは、すでにユーザーが設定完了報告済み。**コード更新のたびに再設定させない**。設定変更が必要になったときだけ理由・対象・入力値・保存／再デプロイ要否を案内する。

Workerの`keep_vars = true`は既存のダッシュボード管理設定を保持する意図だが、実際のデプロイ後の動作確認は省略しない。トークン検証、LINEチャネル照合、GAS権限の検査、既存のWorkerルート、リッチメニュー変更禁止を維持する。

## 4. 既存の手動設定（完了報告済み・原則再作業不要）

**検証用Worker** ([Variables and Secrets](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/settings))：

| 名前 | 設定値 |
| --- | --- |
| `WITHDRAW_ENABLED` | `true` |
| `WORKER_PURPOSE` | `staging-member-withdraw-v1653` |
| `WITHDRAW_STAGE_SPREADSHEET_ID` | `1XcsXwrPdRfDSPs8ibD7bfOGBM7zMxeSINFc9YlFBwac` |
| `RICH_MENU_SYNC_ENABLED` | `false`（維持） |

**検証用GAS**（[接続検証用スプレッドシート](https://docs.google.com/spreadsheets/d/1XcsXwrPdRfDSPs8ibD7bfOGBM7zMxeSINFc9YlFBwac/edit) → **拡張機能 → Apps Script → プロジェクトの設定 → スクリプト プロパティ**）：

| 名前 | 設定値 |
| --- | --- |
| `SPREADSHEET_ID` | `1XcsXwrPdRfDSPs8ibD7bfOGBM7zMxeSINFc9YlFBwac`（既存値との一致を確認） |
| `WITHDRAW_ENABLED` | `true` |
| `STAGING_WITHDRAW_PURPOSE` | `staging-member-withdraw-v1653` |

**GASエディタ404への対応**：汎用の`https://script.google.com/home/projects`を再提示しない。上記スプレッドシートを、**GASにアクセス権のあるGoogleアカウントのPCブラウザ**で開いて「拡張機能 → Apps Script」を使う。スマートフォンのSheetsアプリでは拡張機能メニューがない。開けない場合だけ、アカウント・編集権限・ブラウザ・リンク先プロジェクトを切り分け、ユーザーに画面名とエラー内容を尋ねる。**Script IDをスプレッドシートIDから生成・推測しない**。

**注意**：この表はユーザーの「設定した」という報告を記録したもの。スクリプトプロパティやWorkerのSecret値をAPI経由で直接確認したとは主張しない。Workerの`/health`の`configured:true`は主な接続設定の存在のみであり、退会APIの二重許可の実証ではない。

## 5. ユーザーへの作業依頼の**必須フォーマット**

ChatGPTに実施可能な範囲は自分で完了する。既存連携・標準自動起動等による代替が不能かつ目的達成に不可欠な場合のみ、対象操作の前に停止してユーザーの作業可否を確認し、次をセットで伝える。取得可能な実行ログ・結果はAIが取得し、ユーザーへの転記依頼はしない。

1. **必要な理由・こちらでできなかった理由**：何の連携・認証・設定が不足しているか、ログや検証結果が根拠か。
2. **作業先の直接リンク**：GitHub、Cloudflare、接続検証用スプレッドシート等。存在を確認できないURLを作らない。
3. **具体的な画面操作**：画面名／メニュー名／入力場所／保存・反映手順を順番に書く。
4. **設定値**：入力するキーと正確な値を表で示し、「既存値を維持」「要確認」を区別する。**SecretやLINE IDトークン、OAuth認証JSON、個人のLINE IDはチャット送信させない**。
5. **確認方法**：どのURLを開き、期待するレスポンス・ボタン状態・成否を確認するか。
6. **報告をお願いする情報**：機密を含まない`/health` JSON、失敗したステップ名／エラー表示、LIFFのボタンの活性／非活性など**最小限だけ**。
7. **作業不要なら明確に明言**：「設定済みなので再入力不要」「GitHub経由でこちらが反映した」と伝え、毎回同じ初期設定を繰り返させない。

**ユーザーが既に実施完了を報告した操作は再要求しない。** ただし検証で不一致が判明した場合だけ具体的根拠とともに再確認する。

## 6. これからの検証作業・完了判定

1. [検証用LIFF](https://liff.line.me/2012602642-XBSkXduO)で管理者として`メンバー権限管理 → 利用者一覧`を開き、検証用メンバーの退会ボタンが有効か確認。もし非活性なら安全性を緩めず、GASとWorkerの`withdrawEnabled`判定と権限を調査。
2. テストデータ（`M-TEST-WITHDRAW-V1653-001`など）のバックアップがあることを確認し、管理者の2段階確認から退会を実行。**検証環境内の退会・再入会試験とデータ作成はユーザー承認済み**。
3. 退会後、メンバー行／LINEの現役紐付け・所属・申請は削除、閲覧リンクは失効、退会履歴は`completed`。出欠・集金・収支・試合・監査の旧行を**保護**する。
4. 同じLINE IDから再申請・承認を実機で試し、新しい`memberId`が発行され、権限が一般メンバーで旧履歴が維持されることを確認する。
5. 途中失敗・`processing`の場合、再送や手動の削除繰返しをせず、バックアップ・ログで原因調査。失敗・未検証は成功と報告しない。

本番GAS・本番Worker・本番LINE・本番Spreadsheetの更新は、従来どおり**個別の事前承認制**。検証向けのGitHub Actions SecretsやWorker設定を本番で流用しない。

## 7. 2026/11/19のv0.16.56実行記録（現行の最新）

- [PR #50](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/50)、SHA `9308a43feb5ef9e2d999ebdc915edc38c98af026`。
- [GitHub Pagesデプロイ](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44390490010)：成功。
- [GAS既存Webアプリ自動更新](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44390493092)：成功。
- [Cloudflare Workers Builds](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds/281e71cc-43aa-46d3-927e-eeef67f680bb)：成功。
- 公開[Worker /health](https://zenryoku-smash-staging-api.hitori-ojisan-52.workers.dev/health)は当該修正後の応答を**未取得**。期待する`version=0.16.56-stage-member-edit`／`codeRevision=stage-v1656-member-editor-20261119`を安全な公開情報として確認する。GitHub/Cloudflareビルド成功と`/health`応答の直接確認を区別する。
- Worker/GASの環境変数とGASスクリプトプロパティは2026/11/19にユーザーが設定完了報告済み。**今回の変更による設定キー・値の追加・変更はない**。再入力や手動コード貼り付けを依頼しない。
- 本番は事前承認制。LINE管理者本人のUI操作はChatGPTが代行できないので、必要な操作先リンク、対象ユーザー、確認値・期待画面・返信してほしい最小情報を指示する。詳細は[管理機能の変更履歴](stage-v1656-management-ledger-ui.md)。

## 2026/11/19のv0.16.57追記（PR #52）

- 検証用GitHub main SHA `707de66fdb2d110e530dc2fbdf366d53469d5e77`。UI/GAS/仕様CI成功、GitHub Pages成功、GAS既存デプロイ更新（clasp v32）成功、Cloudflare Workers Builds成功。詳細は[仕様・検証記録](stage-v1657-registration-kana.md)。
- Worker公開`/health`のv0.16.57応答とLINE実機は未確認。期待する公開応答`version:0.16.57-stage-kana`、`codeRevision:stage-v1657-kana-registration-20261119`。GitHub成功だけで実疎通成功とは断定しない。
- 検証用Sheetsに追加した`メンバー!F1`と`登録申請!I1`のnameKanaヘッダーは確認済み。ユーザーに再入力を依頼しない。本番は承認制のまま。


## D1移行の検証用自動化（2026/11/21以降・追加）

- 詳細：[`D1_MIGRATION_PLAN.md`](D1_MIGRATION_PLAN.md)。**既存GAS/Workerの自動デプロイ方式と設定は維持**。
- D1は独立の`.github/workflows/d1-staging-check.yml`（オフライン）と`d1-staging-migrate.yml`（既存Workerを操作しないRemote D1-only）で管理。新規DBが未作成、`d1-staging` GitHub EnvironmentのToken/ID未設定ならCloudflareへ書込まない。
- ユーザーの初期操作：Cloudflareに`zenryoku-smash-staging-d1`を1個作成し、D1 Editの専用API Tokenを発行。GitHub Environments`d1-staging`へSecret `D1_STAGE_API_TOKEN`とVariables`D1_STAGE_ACCOUNT_ID`・`D1_STAGE_DATABASE_ID`を一度設定する（値と具体手順は上記資料を参照）。通常の機能改修でSQL/コードの手動コピーは依頼しない。
- 初回設定後にGitHubから実際のD1 migrate/SELECTを確認するまで「D1デプロイ済み」と報告しない。本番のD1/Worker/Sheetsは触らず、後続の移行判断は別の影響レビューを必須にする。


## 2026/11/21 D1検証用初期実行の結果

- 登録されたEnvironment `d1-staging`に対して[GitHub Actions #44781121812](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44781121812)の`migrate-stage`をChatGPTが再実行。ジョブ`136469472361`でCloudflare Account/DB IDとDB名の照合、`0001_bootstrap_probe.sql`適用、read-only SELECT `probe_count=0`のすべてが成功。
- 追加のAPI token発行やSecret再登録は不要。通常のD1 SQL/ソース改修はGitHubからPR/CI/migration applyを自動で行う。Cloudflare接続が失効した場合に限って設定を確認する。
- この確認はD1基盤のみ。既存`zenryoku-smash-staging-api` Worker/GAS@51/LIFF/Sheetsと本番のコード・設定を変更していない。今後のデータ移行、アクセス権、長期バックアップは別工程・レビュー必須。


## 正式稼働前のLINE公式アカウント設定（2026/11/25 ユーザー要望）
- 2026/11/28 ユーザー指示：専用検証公式アカウント「全力☆スマッシュ D1検証」の友だち追加時あいさつを登録・利用案内に適した文面へ変更する。旧/本番アカウントは対象外。現行Webhookはfollowでリッチメニュー同期のみ、あいさつ返信なし。LINE Official Account Managerのあいさつメッセージ編集で変更する（Messaging APIで設定変更できないため、管理画面本人操作が必要）。Webhook ON・応答メッセージOFFを維持、二重あいさつ回避のためWebhook返信追加なし。現文面とON状態は未確認、実変更未実施。検証用文面：
```
🏸 全力☆スマッシュへようこそ！
友だち追加ありがとうございます。

こちらは練習の参加連絡・日程確認などに利用する公式アカウントです。

初めての方は、下のメニューから利用登録をお願いします。利用申請後は管理者の承認をお待ちください。
すでに登録済みの方は、そのままメニューから各機能をご利用いただけます。

📅 参加連絡・予定修正
https://liff.line.me/2012771887-50YzlwL5?entry=attendance

練習日程や参加予定に関するお知らせもこちらからお届けします。
よろしくお願いします！
```
本番では別承認後に環境固有のURL・運用案内へ置換する。
- 専用検証アカウントはWebhook ON・応答メッセージOFFでB/Cのみ返信する実機成功済み。正式稼働時も対象チャネルの応答設定を確認し、二重応答を防止する。
## 2026/11/25 検証環境の設定変更承認（最新版）
- [ユーザー確定](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7149504458)：独立検証環境の環境設定変更は個別承認不要。本番環境は個別承認必須。具体的な対象照合・実行モード・初回実行制限・書込結果確認等の技術安全条件、実データ保護は維持。過去の検証環境の都度承認要求はこれに置き換える。

## 配備待ち時の確認ルール（2026/11/27）

ユーザー明示指示：Worker配備待ちで区切る場合は、配備後に必要なチェックリストを同時報告し、ユーザーが配備成功を確認した後に自ら実機確認を実施できるようにする。Worker以外の配備も同じ扱い。

- 対象環境・対象コミット・実行IDと直接リンク・各配備状態を明記。開始条件は該当run全体の成功および必要な外部配備ジョブの成功（スキップ/承認待ち/失敗/結果不明は成功ではない）。実LINE設定変更がある場合は配備ジョブの該当成功証跡も必要。Pagesだけの成功では開始しない。
- 対象LINEアカウント・LIFF/画面・権限・必要な前提を記載し、番号付きの具体操作と期待動作をセットにする。変更点・影響する既存機能に限定し、実機でしか確認できない項目をまとめる。不要な書込・実データ操作・権限変更・本番操作は求めない。
- ユーザー報告は項目番号とOK/NG/未確認、NG時の画面・症状のみ。全項目成功なら一括報告可。配備失敗/中止/結果不明は実機確認を行わず、実行先を参照してChatGPTが原因調査。ユーザーに再実行や取得可能なログ転記を求めない。
- 配備成功後に再度ChatGPTへ確認を求める必要はない。ただし未承認操作や安全ゲートは迂回しない。ChatGPTが取得可能な配備結果は自ら確認し続けるという従来方針を維持。実機確認が不要な改修ではその旨を明記する。
- 実行ID・現状・確認項目は関連Issue/ACTIVE_TASKに保存し、次チャットで復旧可能にする。配備成功と実機成功、業務完成を区別する。
- 2026/12/02再指示：配備中・待機・無料枠停止・失敗等で最終報告を区切る前に、(1)対象版/環境/配備リンク/成功条件、(2)成功後に確認する対象URL/権限/番号付き操作と期待動作、(3)OK/NG/未確認の報告方法（不要なら理由）をその報告に含めたか自己点検する。配備結果だけで区切り、ユーザーに後続指示を求めることは禁止。配備未成功時は将来の確認項目として示し、実機開始・停止解除・再配備を促さない。既存承認、安全ゲート、非再送を維持。


## 2026/12/03 — 通常Worker配備の祖先版復旧（承認済み）

- 既存 `app-native-business-stage.yml` の `workflow_dispatch` / `update-schedule` / `recovery_run_id` を使用する。旧run再実行、特例、起動専用commitは禁止。同版の全先行runがquotaで停止・実配備skipした証明を維持する。
- 最新mainに非runtime変更だけが追加された場合、旧停止runを指定できる。対象workflowの停止run作成時以降の完全な一覧で現在の初回dispatchと指定停止run以外が存在せず、指定版の全先行runも既存停止証明に合格し、50 commit以内の完全な祖先比較で限定文書・既存offline gateway/継続検証・quota診断・復旧証明のファイルだけが変更された場合に限定する。変更ファイル上限・rename・欠測・未知パス・業務runtime/DDL/通常配備workflow変更は拒否。最新mainの再照合、通常90%/NO_DATA、排他、実配備権限/本番保護を変更しない。古いrunを指定して後続実行を飛ばさない。復旧の実行証拠とCIは別に確認する。

- 先行pushは通常のMerge PR / Merge pull requestタイトルに限定し、既存・将来の個別起動markerは除外して、先行runのmain照合・復旧証明step・quota停止・実配備skipの順序を確認する。追加の実行可能ファイル例外（#837/#836 のoffline/診断）は承認済みblobに固定し、将来の未審査変更では復旧を拒否する。

## 共有無料枠確認の排他整合（2026/12/03 承認範囲・#745 #789）
- 検証D1の読取専用観測は既存 `app-native-business-stage` の共有排他を用い、配備と同じ `queue: max` に統一。待機中の仕事を意図せず取り消さない。最新main、固定Issue/要求ID・単回・既存Environmentと既存の実配備ゲートを維持する。時刻ラベルは要求の正当性確認用で頻度制限ではない。
- 2026/12/03 [最新承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-7375198736)：独立事前観測の30分枠/15分待機を廃止。5分鮮度は参考表示のみ。実配備は既存の実行時fresh Analytics・70/90/固定reserve・NO_DATA・共有排他を必須とし、別の事前観測を要求しない。必要な読取は明示要求ID単回、未完先行/同一要求再実行を拒否し不要な連続観測・無条件再試行を避ける。
- 今回の共有queue構成のみの変更は、pushの正確なfirst-parent差分・許可ファイル・既存workflowからの限定変換の全一致をCIで証明した場合だけWorker実配備をスキップする。それ以外は従来の配備条件、証明エラーは実配備停止。対象となる最新先行配備の成功を統合前に確認する。実runtime・DB・権限・本番・旧特例を変更しない。
- 予測は参考情報。予約量・未反映分・通常利用余裕を完全には証明できない場合はUNKNOWNを保持するが、それ単独では検証配備を停止しない（[2026/12/03 最新ユーザー承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745#issuecomment-7374182090)）。最新実測、既存実行器の固定reserve・70/90/NO_DATA、共有排他、先行証明、最新main、非再送、対象環境・承認を必須とする。観測結果・待機数・架空試験を単独の配備許可にしない。残10%以下では実行可否と根拠を報告し、既存ゲートで不可なら枠リセット後へ延期する。追加ユーザー確認は不要。本番/実データ/実行器の閾値変更は別承認。


### GEN39: 将来の本番非公開更新の欠測時独立読戻し（v2、候補）

#8 は Version 6 の照合成功（#517 comment 7472762482）・旧許可消費済み。v1 を新規発行しない。通常の実測読戻しは既存通り。将来の通常非公開更新 run_number > 8 が終端 failure/cancelled/timed_out で、唯一の PUT intent と、認証済み実行器が直前に出力した唯一の ORDINARY_CLOSED_UPLOAD_AUTHORIZED_INTENT が保存されている場合のみ、欠測時の個別承認候補とする。対象版・承認・予算の異なる操作を一括承認しない。

#517 に別々の未編集 owner JSON コメントを時系列順に記録する（旧runの deploy_closed ログで両intentが各1件、同一run・実際の旧permit/approval ID、同一witness SHA-256であることを承認前に照合して転記する。別記録で代用しない。ソースはアーカイブログ自体を取得せず、owner 証跡の厳密照合を行う。認証済みintentがない旧runはv2対象外）。

1. `zs-prod-ordinary-readback-source-witness-v2`：`kind, sourceRunId, sourceRunNumber, sourcePermitId, sourceApprovalId, soleIntentCount:1, authorizedIntentCount:1, witness, authorizationIntent`（既存の全 witness フィールドと、実ログの `kind:"zs-prod-ordinary-authorized-intent-v1", sourceRunId, sourceRunNumber, sourcePermitId, sourceApprovalId, sourceRevision, targetHash, witnessDigest` の全フィールド。digestは検証済みwitnessの固定フィールド順JSON SHA-256）。旧実行の終端後に記録。
2. `zs-prod-ordinary-readback-unknown-quota-approval-v2`：`kind, revision, workflowId:442284342, runNumber, sourceRunId, sourceRunNumber, sourcePermitId, sourceApprovalId, sourceRevision, targetHash, evidenceRecord, risk:"ACCOUNT_DAILY_BOUND_UNPROVEN", maxSqlCalls:1, maxReportedRowsReadPerCall:2048, maxWorkerPuts:0, maxAssetBuckets:0`。新規ユーザー個別承認後に記録。
3. `zs-prod-ordinary-readback-unknown-quota-permit-v2`：`kind, revision, workflowId:442284342, runNumber, sourceRunId, sourcePermitId, witness, approvalRecord, evidenceRecord, risk:"ACCOUNT_DAILY_BOUND_UNPROVEN", maxSqlCalls:1, maxReportedRowsReadPerCall:2048, maxWorkerPuts:0, maxAssetBuckets:0, validUntil`。ユーザー起動可否・最新 main/ordinal/共有排他確認後のみ発行、期限は既存1時間以内。各記録 ID は別、既存承認/実行許可を流用しない。v2の承認・証跡は各既存再認可時に再取得し、削除・編集・不一致で即時停止する（SELECT直前・最終確定を含む）。既に完了した読取は取り消せず、結果確定・再送は不可。

既存 readback Workflow の `ordinary_readback=true`、owner/main/attempt1、共有 Environment/排他、既存閉鎖面と履歴・コード・資産設定/識別・bindings・schema 検査を使用。CF API 最大60、固定 catalog SELECT 最大1回・reported rowsRead<=2048/write0、既存 GraphQL 最大2回。厳密 NO_DATA のみ個別例外、既知不足/403/429/通信/不正応答は停止。アカウント上界・70%保証なし。PUT/asset/Worker呼出/公開/実業務SELECT/再送不可。旧版観測も再送許可ではない。読戻し成功後も公開や次回更新は個別承認。新規権限・自動起動なし。
