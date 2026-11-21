# D1第38工程：新アプリ基準のDB設計・最小非デプロイ実装

作業日：2026-11-22。Issue #215。最優先は [新D1確定仕様](D1_APPROVED_FRESH_START_APP_NATIVE_POLICY.md)。
**候補SQL・架空テストは実装済み。実Cloudflare D1への適用、API切替、実機E2E、本番反映は未実施。**

## 根拠・境界

最新mainのWorker 47 API、GASの会計/日程/認証/参加/集金/試合ロジック、既存D1 0002の20業務テーブル、および機能別回帰試験を基準とした。未統合PR #42/#96/#100/#102は含めない。過去のGoogle Sheet/旧フォーム/旧13・2・3シート/検証21シートのデータは**全件非移行**。元列B/H/I/G・元の行/数式/繰越日付・source provenance等を新DBへ再現しない。

現在のGAS+Sheetsは既存検証アプリの業務正本。既存Worker/GAS/LIFF/UI、D1 migrations 0001/0002、wrangler、Secretsは変更しない。候補は [非デプロイSQL](../d1-staging/phase38/app-native-candidate.sql) として migrations ディレクトリ外に保存し、既存自動D1 migrationに混入させない。

## 現行全47 APIの機能別対応

[全47件の path/operation/機能領域/候補テーブル/認証特性/GAS_ONLY 不変記録](../d1-staging/phase38/api-domain-map.json) を参照。以下は画面/機能全体の依存領域で、APIの必要最小SELECT列を意味しない。

| ドメイン | API数 | 対象の新アプリ画面・保護点 |
| --- | ---: | --- |
| 本人/申請/権限 | 10 | 登録・承認・権限・退会。LINE本人検証、最後の管理者維持、退会後の再加入は新memberId |
| 出欠/参加者 | 5 | 本人出欠・参加者管理・LINE名簿。会計/試合ロック、本人・当番・管理者の更新境界 |
| 集金/overview | 5 | 集金チェック・区分・当日補正・支出。overview読取には現行GASの収支生成副作用がある |
| 会計/現金/領収書 | 6 | 全体収支・立替/その他・現金・領収書。残金・確認順・確定解除・外部保存の権限 |
| 日程 | 3 | 日程登録・公開・削除予告。同日重複禁止、初期非公開、公開時の収支行一件生成 |
| ビジター | 7 | 申請/本人編集/管理者審査・履歴とCAS |
| 試合と共有 | 11 | ラウンド・試合版SHA/チャンク/CAS、削除アーカイブ、期限付きハッシュ閲覧 |

全47 APIは**GAS_ONLYのまま**。UIや本人認証を切り替えない。新規D1 APIはこの工程では0件。

## 20テーブルの判断（旧シートの列数ではなく現行業務用途で判定）

| 候補テーブル | 判定 | 新アプリ上の要件 |
| --- | --- | --- |
| members | 維持 | LINE subject一意、本人/管理者/カナ、最後の管理者保護 |
| duty_teams | 維持 | 当番チームの実効権限 |
| team_memberships | 維持 | 現在有効な所属、退会時処理 |
| practices | 維持・日付一意候補 | 日程/時間区分/公開/CAS |
| attendances | 維持・本人読取索引 | 日程×参加者・履歴 |
| payments | 維持 | 集金チェック、出欠参照、CAS |
| ledger_rows | 維持・制約/索引 | 単一opening、単一P-日程行、残高/確定順 |
| operation_audit | 維持 | operationId冪等と操作結果/監査 |
| match_sessions | 維持 | 試合の版管理とCAS |
| match_revision_chunks | 維持（後続再検討） | SHA/チャンク復元一致までは統合/削除不可 |
| match_operation_audit | 維持 | 進行操作の歴史 |
| registration_requests | 維持・審査索引 | 会員申請/承認・再申請・カナ |
| guest_links | 維持 | 失効/期限・ハッシュのみ |
| withdrawal_history | 維持 | 退会監査。現役membersを履歴FKにしない |
| cash_audits | 維持 | 金種/差額。会計残高と分離 |
| practice_delete_archive_chunks | 維持 | 日程削除時のアーカイブ |
| participant_action_archive | 維持 | 参加者修正履歴 |
| match_delete_archive_chunks | 維持 | 試合削除時の復旧材料 |
| visitor_requests | 維持・申請者索引 | 申請/本人修正/審査状態 |
| visitor_decision_archive | 維持 | 決裁履歴、退会後も保護 |

**20表の統合0、削除0**。削除アーカイブは旧シート移行用ではなく現行アプリの安全な復旧に必要。既存 *_raw の日時フィールドは新アプリ側で生成する日時の候補として再評価し、旧セル生値の保存に使わない。新規構築時の全表の物理改名/正規化は、APIの同値検証後に別決定する。

## 第38工程で実装した候補

- app_setup_state：admin_ready → ready、単一システム行、初期管理者の歴史的ID、実opening参照のFK、generation CAS、操作ID。初期レコードや初期金額は自動生成しない。
- 日程日付のユニーク制約、単一openingの部分ユニーク制約、日程一件に対するpractice ledger一件の部分ユニーク制約。
- 会計の **ledger_date → CASE kind(opening=0,practice=1,reimbursement=2,other=3) → row_id** 式索引。単純な文字列kind順は禁止。
- 会員申請審査、出欠本人、ビジター作成者、試合版の読取索引。
- [架空SQLite試験](../tests/check-d1-phase38-app-native-sqlite.py)：全空初期状態、明示開始残高、管理状態FK/CAS、重複拒否、未公開日程、公開時単一会計行、過去順・負残高、二重操作/rollback、履歴参照、索引利用。
- [47路線/無断切替防止](../tests/check-d1-phase38-route-contract.cjs) と [CI](../.github/workflows/d1-phase38-app-native.yml)：現行47経路、20表、GAS_ONLY、既存の会計/日程/退会/試合/権限回帰を保護。実D1接続なし。

新アプリの初期繰越は**アプリから管理者が基準日と非負整数円を明示**する。開始残高0円・日付・初期管理者を推測/自動選択しない。以後の計算残高はマイナスも可能。確認順は同日を含む日付→種別→固定rowId。先行未確定があれば後続確定を拒否し、後続確定があれば前行の変更や確定解除を拒否する。キャッシュや前端の活性制御だけでは不可。

## 第39工程の安全な実装ゲート（未着手）

1. 初期管理者：LINE本人idToken検証＋Workerの管理者専用一時セットアップ権限＋一度限りのチェック、最終管理者保護。一般利用申請からの自己昇格は禁止。管理者登録/状態/監査を**同一トランザクション**、別payload同一operationIdは拒否。生LINE ID/トークン/SecretsをGitHub/監査ログに書かない。
2. 初期opening：管理者が新アプリ画面で明示した基準日/開始残高を一回だけ登録。opening・setup ready・監査を原子的に。openingがなければ会計開始不可。
3. 新規日程・収支入力：登録時は非公開。同日重複/時間帯/2・3・4時間区分・未来日の制約。管理者公開でP-日程ID行を1件だけ作成し、CAS/監査/残高確認と同一原子境界に置く。会計の入力は古い未確定行から順次確定する。
4. 残47 API段階移管：LINE本人/当番/管理者/guest capability、出欠・集金・現金・会計・試合SHA・削除復元・領収書保存先を検証し、機能ごとにGAS_ONLY解除を別審査。Cloudflare D1実環境のp50/p95はまだ測定していない。
5. 正式公開前：検証D1の架空データと本番DB/Secrets/バックアップを厳密に分離、復元演習・並行処理・実機E2Eを通してから、個別のユーザー本番承認を取得。実業務データは新アプリ画面からのみ登録し、旧Sheets取込は0。

**制限**：現工程のSQL/オフライン試験の成功は実LINE認証、実WorkerのD1 transaction、領収書外部ストレージ、実クラウドの速度/バックアップ復旧を証明しない。本番・既存検証環境の業務APIは不変更。
