# 第82工程：ビジター日程候補の実画面ソートと新規D1読取設計（完全架空／READ ONLY）

基準：2026/11/22 main f6579c31bc84c45286273f18e99a1c580c8554bf、[Issue #391](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/391)、第81工程[PR #389](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/389)。**旧Sheets/Formから新D1へは何も移行しない。** アプリ画面による新規日程登録が前提。第81工程の「visitor.mineのraw配列はSheet物理行順」という指摘と、実際のユーザーが見るドロップダウンのソートをここで分けて評価する。

## 現GAS実ソースと現行UIの違い

| 場所 | 現ソースの実動作 | 第82工程の意味 |
| --- | --- | --- |
| GAS コード.gs の visitorMine_ / visitorAdminList_ | 公開日程は practices_(ss) から取得し、Sheet物理行順のまま visitorPracticeOptions_ に渡す。申請レコードは requestedAt降順→requestId降順で返す | **raw API配列の物理行順の同値性は未証明**。D1の表には旧Sheets行番号はない |
| **現行UI visitor-approval.js の optionsFor** | 日程候補と申請履歴をIDで重複排除して結合。**当日以降を先に日付昇順、過去日程を後ろへ日付降順、同日なら開始時刻→practiceId順**で表示 | **実画面の順序はraw API配列順には依存しない**。新D1の新規日程で旧Sheet行番号をコピーする必要はない |
| UIの候補除外 | **過去日かつ収支確定済み**なら候補から外す。未来日の確定IDは候補から除外しない。既存選択IDが有効なら維持し、なければ最初の当日以降を初期選択 | 会計確定/実ロックはサーバーが別に検証。候補表示は保存権限ではない |
| UIの日程が欠損した申請 | 申請に日付が残っていれば候補へ補充。申請の日付自体が空なら候補に現れない | 削除済み日程のpreimage/保管は別仕様。旧データから推測して復元しない |
| live.js のビジター新規申請 | visitor.practicesの当日以降・enabled=trueを日付→開始時刻順に再ソート | 申請フォームとビジター履歴の候補選択は別ルール |
| GAS schedule.list / participant.list | 前者は未公開含む当日以降date→startTime、後者は公開の過去日含むdate順 | 画面ごとの表示/公開条件は統一しない |

**第81工程からの知見更新**：raw API「Sheetsの物理行順」にはD1での再現根拠がない点は変わらないが、**実画面の選択肢はすでにUI自身が決定的に再ソート**している。従ってraw順を再現できないことを理由に、新規D1向けの画面候補全体をNo-Goにする必要はない。ただし外部/将来API consumerに raw 配列順を保証するかは明示契約未確定であり、公開切替・本番反映の許可にはならない。

## D1新規登録の選択肢と影響（未承認、推奨は既存UI不変更）

- **A：現行UIでの並びを維持（推奨・今回の架空テスト基準）**。D1の公開日程候補を安定した date→startTime→practiceId順でサーバーから返しても、画面は現在の optionsFor を使って当日以降昇順／過去降順／確定済み過去除外を維持。raw API順は従来と異なり得るので、API互換性は別審査。
- **B：作成順を明示する新しいcreation_order列を将来のD1へ追加**。現行Sheetのappend順に近いraw順を再現できる設計だが、新規システムでは別の永続列・衝突処理・削除後の非再利用・原子的採番が必要。旧Sheetsの物理行番号は移行せず、現時点では不要な複雑化の可能性が高い。
- **C：画面も全て日付順に一本化**。過去履歴の新しい順序、申請日/過去日表示、UIの初期選択が変わりうる。既存仕様の変更となるためユーザー明示判断が必要。

## 架空試験と未解決の業務リスク

[現行UIソースの直接実行テスト](../tests/check-d1-phase82-visitor-ui-order-offline.cjs) は visitor-approval.js の実コードを偽DOMで動かす。サーバー配列の逆順入力で **同一画面候補順**、当日／未来／過去の切替、同日開始時刻・ID衝突、収支確定済み過去の除外、未来日確認済みは候補残存、過去の申請から日程IDを補足、日付欠損/空状態、管理者UIをテストする。架空画面だけを試すため実本人/実LINE・実デプロイの結果ではない。

[オフラインSELECT候補](../d1-staging/phase82/visitor-history-projection-SELECT-only.sql) と[SQLite試験](../tests/check-d1-phase82-visitor-sql-order-offline.py) は :memory: の完全架空D1候補schemaで公開日程・架空利用者に紐づく申請だけを取得し、同日複数日程、本人別抽出、FKのある日程削除の原子性懸念を確認。**今の schema と routeを変更しない**。日付重複は現GASの日程追加で拒否される一方、候補D1の practice_id PK だけでは同日複数IDが保存できる。この差を新スキーマへ無断採用しない。実日程削除、既存preimage/領収書/会計の復元、実D1 FK・ACID実証は実施しない。

**継続No-Go：** 未公開日程の会員閲覧の仕様変更は[Issue #384](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/384)で別判断待ち。旧Sheets/Form→D1移行0、既存47 API GAS_ONLY、元2実D1・業務Worker/GAS/Google Drive/LINE/LIFF/実本人・管理者/開始残高/Secrets/実機/本番には接続・変更なし。保護PR #42/#96/#100/#102と親Issue #219/#227維持。本テストの「架空」成功は実サービス本人認証・操作権限やD1 SQL性能の証拠ではない。
## 第82工程 PR #392 最終CI実証（2026/11/22）

[PR #392](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/392) 最終head `ccb3f0b99d61d2fe15f27ff8e0198216f2a43177`：[Phase82専用 #45033515563](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45033515563)、[D1 schema #45033515018](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45033515018)、[継続性 #45033515020](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45033515020) **3/3 completed/success**、検証main統合 `8b6c28991295b414b1bb8d5b4923966f565f388a`。実D1/LINE/LIFF/Worker/GAS/実機/本番の動作確認とは別。
