# 第81工程：現GAS日程閲覧のD1 SELECT候補と破損検知（完全オフライン）

基準：2026/11/22 第80工程最終main `9b98b5e157e5a2e8f57d953ccbd6976a2a5fabdf`、[Issue #388](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/388)。第79/80のGAS関数直接パリティを保護し、次の候補SQLの範囲を限定する。

## 既存仕様との対応とSQL候補

既存 `d1-staging/migrations/0002_business_skeleton.sql` の`practices`テーブル候補を**メモリ内SQLiteへ読み込むだけ**。新マイグレーションや実Cloudflare D1は適用しない。

| 読取ルート | Phase81のSELECT条件 | 現GAS挙動との比較 |
| --- | --- | --- |
| `schedule.list` | `practice_date>=?` | 未公開`enabled=0`も当日以降なら含む |
| `attendance.mine` | `enabled=1 AND practice_date>=?` | 参加連絡画面は公開・当日以降のみ |
| `visitor.practices` | 同上 | ビジター登録候補は公開・当日以降のみ。表示と実登録許可は別 |
| `participant.list` | `enabled=1` | 過去を含む公開日程、日付順 |
| `visitor.mine` | **SQL未提供／No-Go** | 現GASは公開日程をスプレッドシートの物理行順で返す。D1テーブルには明示表示順がなく、無断で日付順/ID順へ変えると実動作が変化する |

[SELECT候補](../d1-staging/phase81/practice-read-contract-offline.sql)は**SELECTのみ**、日付は`?`バインドで受ける。認証・役割・会員有効性のチェックは含まれないため、業務Workerへの公開は不可。Phase80の架空本人adapterも本物の認証ではない。

## 業務仕様とデータ破損の差分

- `scheduleRows_` は同一開催日またはID重複を`SETUP`拒否する。一方`practices_`は元行を`enabled=true`でフィルタするだけで、重複日程を拒否しない。`practice_`は同ID重複でNOT_FOUND。Phase81のメモリ内SQLは同一日付を物理格納可能で、`SELECT practice_date, COUNT(*) GROUP BY ... HAVING COUNT(*)>1`による**READ ONLY検出**を追加した。**制約を無断追加したわけではない**。
- `ix_practices_date`という既存候補インデックスを確認し、ローカルSQLiteで`EXPLAIN QUERY PLAN`の取得可否を点検する。実D1でのp50/p95性能・プラン保証や実業務API完成は主張しない。
- `schedule.list`の未公開会員閲覧を変更する場合は[仕様判断待ちIssue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)。`visitor.mine`の既存物理行順を新D1にどう対応させるかは**本工程で決めず、次の仕様・設計レビューへ残す**。現アプリが新規登録方式で始まるため旧Sheetsの行番号を移行・コピーして順序を保存する方針は採らない。
- 新D1アプリにより強い日程ユニーク制約を導入する場合、画面/権限/既存業務で有効な同日複数セッションの可否を事前確認する。ユーザー判断のない追加と本番適用は不可。

## テスト範囲と停止条件

[テスト](../tests/check-d1-phase81-practice-select-offline.py)は架空日程を一時`:memory:` SQLiteへINSERT（実データではない）、SELECTと破損のGROUP BY、`query_only=ON`で削除拒否、実GASソース構造・既存インデックスの存在と軽量ローカルplan取得を確認。[専用CI](../.github/workflows/d1-phase81-practice-select-offline.yml)は第80/79/78の直接GASパリティ、第77〜74架空監査、47 API GAS_ONLY、会計確定順/退会回帰を実行。

**厳守：** 旧Sheets/Form→D1移行0。既存47 APIは`GAS_ONLY`。実Cloudflare D1/Worker、GAS、Google Drive/LINE/LIFF・実管理者/残高/Secrets、実機/本番の更新・接続禁止。公開ルート・現業務API・現スキーマは一切書換えない。保護PR #42/#96/#100/#102、親Issue #219/#227、未公開日程の判断 #384は維持。Phase81の成功は実D1の業務同値性や本人認証の実証ではない。

## PR #389 CI/統合最終証跡（2026/11/22）

head `9814794955aee2ce1fd9d9e8be0be4edb009fa2c`、[Phase81 #45032607861](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45032607861)、[D1 schema #45032607802](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45032607802)、[継続 #45032607805](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45032607805) **3/3 completed/success**。検証main統合 `1cf9af03cc9739d2691259a756434ff83e439547`。実D1/既存Worker/GAS/LINE/LIFF/本番成功の証拠ではない。
