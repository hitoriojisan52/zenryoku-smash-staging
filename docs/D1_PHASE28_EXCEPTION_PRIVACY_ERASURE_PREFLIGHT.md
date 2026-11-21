# D1第28工程：ユーザー承認A — 管理者審査付きの原フォーム履歴PIIマスキング・削除例外設計（完全架空オフライン）

記録日：2026/11/22。開始前のGitHub最新main：`11e3579338bdc0b347d7bf360d23136212a9bd39`。確認対象は`README.md`、`docs/SESSION_HANDOFF.md`、`docs/SPEC_PRIORITY_POLICY.md`、[第26工程の履歴保存A](D1_APPROVED_13TAB_FORM_HISTORY_POLICY.md)、[第27工程の管理者限定A](D1_APPROVED_FORM_HISTORY_ADMIN_ONLY_POLICY.md)、[第27工程の削除申出の選択肢](D1_PHASE27_ADMIN_ACCESS_AND_ERASURE_PREFLIGHT.md)、[候補20表DDL](../d1-staging/migrations/0002_business_skeleton.sql)、検証用GASの`member_`/管理者権限・会計確定順・退会保護、[第26工程の元7セル不変案](../d1-staging/analysis/phase26-approved-form-history-schema-offline.sql)と[第27工程の監査案](../d1-staging/analysis/phase27-history-read-audit-offline.sql)。

## 完了した判断：参照専用を維持し、本人確認・管理者審査を経る特別な例外だけ設計する

ユーザーはAを承認。**すべての履歴を任意に編集できる管理画面**は作らず、本人/対象行を事前に確定して保存必要性を確認したケースのみ、例外的な個人情報マスク・削除を扱う。通常の閲覧は今後も管理者限定・READ ONLY、一般/当番閲覧禁止。**本承認は設計のみ**。実データのGoogleフォーム移送、Cloudflare実D1書込、履歴閲覧/削除API公開、GAS/Worker/LINE/LIFF、本番反映は未承認。

**第26工程案にある根本的な課題**：元A:Gの全7セルJSONに名前・メール・備考と時刻が入り、それを「不変」の表・全版に保存すると、別に非表示マスクフラグを付けても元値が復元できる。例外的な削除を可能にするには、**新規に最終設計する保存構造そのものを変える必要がある**。今回`d1-staging/migrations/`や既存Phase26 SQLを無断変更せず、独立した**設計比較用**`phase28`表を新規で作る。この検証段階では第26工程と第28工程の試作はどちらも実業務用D1に存在せず、移行中の本物のPII残存は発生しない。

## 第28工程の分離保存設計（候補であり実DBの変更なし）

| 架空SQLiteテーブル・ゲート | 目的と機密性 | 通常操作と例外 |
| --- | --- | --- |
| `phase28_synthetic_source_index` | 取得単位・元行番号・取得時点・出典種別。**フォームの7セル、氏名、メール、備考などの元値を置かない** | 出典行/由来の削除/改変禁止 |
| `phase28_synthetic_private_vault` | A:Gの元7セルを私的領域で保持。**全7セルが再識別可能と見なす** | 通常更新/削除不可、特定ケースにのみ`mask`/`erase`という状態遷移 |
| `phase28_synthetic_exception_cases`・`phase28_synthetic_case_targets` | 本人・対象行の独立照合済み、会計・法的保持事由を審査済み、現在有効な管理者による限定承認、対象を「snapshot_id+元行番号」で**明示指定** | メールのみの検索で範囲推定/一括対象化禁止。SQL上の架空のapproved行は実本人認証ではない |
| `phase28_synthetic_exception_audit` | 「実行承認された操作のメタ情報のみ」を**先にトランザクション内で追記**（caseID/対象を限定する承認者・時刻） | 元のPII本文、申請者メール/氏名、LINEトークン等を保存しない。監査保存エラー時は対象変更を全巻戻し |
| `phase28-exception-decision-offline.mjs` | 入力はサーバー照合済みの架空本人・管理者/審査情報だけ。役割偽装・本人未照合・法的hold・対象曖昧・再実行を拒否 | 戻り値は**オフライン計画**で、どんな場合も`liveWriteAuthorized:false` |
| `phase28_synthetic_history_private_preview` | 例外後の架空結果を確認する選択ビュー。**ビューだけでは認可にならない** | 将来APIは管理者限定のサーバー認証+監査+出力制限が必要 |

### 2種類の例外処理

- **mask**：氏名（D列）、メール（B列）、備考（G列）、受付タイムスタンプ（A列）を元ペイロードから**消去し、残る開催日・出欠・区分は表示のみの参照候補**にする。日付・役割・出欠の組合せで個人を推測可能な場合があるため**「完全匿名化」や「本人データの全削除」と呼ばない**。監査に元値や元値のハッシュを残さない。
- **erase**：その対象元回答の**7セルの元ペイロード全体をD1候補の私的領域からNULLにし**、元回答の出典行番号・例外適用事実と個人情報を含まない監査項目のみ残す。**複数スナップショット全部の該当行を本人/対象証拠とともに個別選択する**。同一メールの別参加者の行は削除しない。仮モデルの`source_index`は個人情報を含まない想定だが、取得時刻等の組合せによる識別可能性と保持適法性は改めて評価が必要。
- **訂正申出**：元回答を通常書換えしてはいけない。本人/対象・原本の不一致を管理者が調査し、履歴への訂正注記または新しい訂正履歴などを**別途確定するまで**自動的な出欠更新をしない。
- **権限・処理の制御**：現在の管理者を毎回最新サーバー記録で判定。画面入力の`role`や`targetRows`、メール一致を信じない。本人/対象照合・二段階確認・保管義務審査・監査成功が揃わなければ`mask`も`erase`も不可。監査とペイロード変更は原子的に行う。**仮SQLがこのすべての外部証明を自動判定するわけではない**。

## 架空オフライン検証・回帰テスト

- `d1-staging/analysis/phase28-exception-pii-vault-offline.sql` と`tests/check-d1-phase28-exception-pii-vault-offline.py`：既存20表候補を含む**SQLite :memory:**に新しい「出典索引＋私的ペイロード＋審査ケース＋対象行＋監査」を配置。完全架空の`.invalid`メール、未来日付・架空名のみ投入。複数snapshot内の同一申請者と思われる行を**個別選択**し、共有メールの**別人行を維持**することを確認。mask→eraseの段階遷移・erase後の原値が私的テーブルに残らないこと、元索引/監査不可変・不正UPDATE/DELETE/REPLACE/IGNORE拒否、監査ID衝突時に**ケースごとrollback**、既存日程/出欠/集金/収支が不変なことを検証する。
- `d1-staging/analysis/phase28-exception-decision-offline.mjs` と`tests/check-d1-phase28-exception-decision-offline.mjs`：実トークンや実個人識別なしの架空管理者・対象ケースによる**純粋判定**。会員停止/権限解除、サーバーで確認しない本人照合・メール検索・法的hold、曖昧な行対象、client`role`偽装、再実行はすべて拒否。
- `.github/workflows/d1-phase28-exception-pii-offline.yml`：架空値だけのNode.js/Python CIで、Cloudflare D1/Google認証・通信・GAS配備は**しない**。実際のWorker Nativeトランザクション/多重端末・DB操作監査を検証したと主張しない。

**未解決の重要な整合性**：Phase26で提案した`row_sha256/manifest_sha256`は元PIIの内容に依存し、例外削除後も残すと情報を間接的に保持したり、正本ハッシュと削除後のハッシュが異なる。実移行前に**PIIを含まない出典証拠の署名方式と、秘匿/消去可能な検証材料の保管方針**を別途設計する必要がある。今回のPhase28はあえて元PII依存のSHAを出典索引・監査に持たせない。仮例の成功だけで改ざん検出/改竄耐性が保証されたと扱わない。

## 次のユーザー確認が必要な地点：削除例外の対象範囲

将来D1の元フォーム履歴の個人情報を削除しても、**現行Googleフォーム回答や非共有バックアップ、過去の別スナップショットに同じ情報が残れば「完全に削除済み」とは言えない**。しかし現行Google原本/bkはこれまで一貫して「無断変更しない」が確定仕様である。実削除時の他保存先との関係は**新しい業務判断**が必要。どちらを選んでもこの段階ではGoogle/バックアップ/Cloudflareを変更せず、別途実データ変更の事前承認が必要。

**A（推奨）— 保存先横断の審査・消去計画を設計**：申出の対象が確定したら、将来D1だけでなく**Google原本・アクセス可能なバックアップ/他の旧取得版を確認対象に含め**、業務上/法令上の保管義務と他の参加者の記録保護を評価する。削除またはマスキングが可能なデータ・保全が必要なデータ・保存先毎の状態・復旧コピーの期限を明示管理し、**すべての該当保存先の必要な処理と照合が完了するまで「全面削除完了」と表示しない**。Google実原本の破壊的更新やバックアップ除去は**それぞれの別途事前承認・復旧計画が必要**。

**B — まずD1側だけに例外を限定**：D1の個人情報だけ例外的にマスク/削除する設計とし、**Google原本やバックアップの削除・マスキングはこの設計に含めない**。申出に対する「すべての保存先からの削除」は達成できないため、完全削除/対応完了とは表示せず、Googleやバックアップの取り扱いを**別途確定するまで実運用No-Go**を維持する。

本A/Bは**設計範囲の決定だけ**で、実データ複製/更新/消去、公開閲覧・管理API、本番反映、Cloudflare D1実操作、同意/保存年限/バックアップ無効化の即時承認ではない。別途、フォーム回答の個人情報の**保存期間・利用目的の同意/通知、本人・代理申込の同定方法**を確認する。

## 検証・デプロイ結果

PR、CI、main統合、GitHub Pages、Worker Builds結果は**実測確認後に記録する**。設計ファイルやテストの作成自体をデプロイ完了・実データ移行成功と扱わない。


## 第28工程GitHub統合・PR/main CIと既存Worker Buildsの実測（2026/11/22）

[PR #197](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/197)を検証用main `88baff42bc8eb8f0f15b75684dd4f62d39f519b5` にsquash統合。

- PR [Phase28 #44925276470](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925276470)、[spec #44925276437](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925276437)、[Phase21 #44925276346](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925276346)、[schema #44925276343](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925276343)は全て**success**。
- main [Phase28 #44925343602](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925343602)、[Phase21 #44925343615](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925343615) **success**。[Pages #44925343093](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44925343093) build/deploy/report-build-status job全success。[既存Worker Builds](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds/2f965f7a-a27a-4e84-ac28-4e72cbc45af2) check run **completed/success**。
- 実D1 migration/Native SQLとリモート行数再確認・実Google/Cloudflare個人情報の書込・移送・削除/修正、GAS/LINE実機、公開APIと本番切替は**未実施**。試験の監査ID重複は**変更前の失敗**でトランザクションを取消確認したもので、実D1の実行途中失敗注入/暗号学的消去・Google原本/バックアップの個人情報消去証明ではない。ユーザー承認範囲は**設計のみ**、次は保存先横断A/Bのユーザー判断待ち。


## 第29工程：ユーザーが保存先範囲Bを承認（2026/11/22）

本書の最後で提示した「A：将来D1・Google原本・バックアップ全体の審査を設計」対「B：例外的なマスキング/削除の設計を当面D1に限定する」は、ユーザーが**Bを正式承認**。過去の選択肢は検討履歴であり、現行の確定方針は[第29工程のD1限定B](D1_APPROVED_D1_ONLY_HISTORY_ERASURE_SCOPE_POLICY.md)と[第29工程の未解決保存先・状態検証](D1_PHASE29_D1_ONLY_EXCEPTION_SCOPE_PREFLIGHT.md)。Google原本・バックアップは**未解決**のままであり、自動処理/変更しない。**「全保存先から完全削除済み」扱いも禁止**。実データ移送/実Cloudflare書込/API公開/本番は未承認。次の判断は履歴保存期間の方式・年数であり、保存先横断A/Bの再質問は不要。
