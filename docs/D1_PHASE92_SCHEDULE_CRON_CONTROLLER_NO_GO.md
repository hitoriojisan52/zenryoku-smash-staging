# 第92工程：毎月25日受付開始の架空scheduled入口・後追い処理・手動確定・LINE確認統合（No-Go）

起点は2026/11/23 第91検証main `bd5f8ea86898cc33cbb5e5d2a51847dd9534f006`、[Issue #417](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/417)、[ユーザー承認済み日程仕様](D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md)。旧Sheets/Form→D1移送0、現47 API GAS_ONLYを保持。

## 1. 実装した完全架空のアダプター契約

[fictional-worker-schedule-controller.cjs](../d1-staging/phase92/fictional-worker-schedule-controller.cjs) は**現在の業務Workerから一切importしていない、独立・オフライン専用**のNode候補。実Cloudflare `scheduled` handler/export、Cron Trigger、HTTP route、LINE SDK、データベースbinding、Secretsは設定しない。利用者から届いたロール文字列/認証済フラグで実本人を検証する実装ではなく、架空テストの信頼済コンテキストをスタブするのみ。

- **自動** `reconcile`：サーバー内部の定期実行コンテキストが日本時間の現在日を確定し、GAS現行`scheduleList_`に準じて日程マスタの未確定行を収集。25日以降は当月残り＋翌月、25日前はすでに開放対象となった当月残りを計画。**`enabled=false`のうち今日以降・締切以内だけ**を開催日・時刻順で処理し、日程ごとに後述の原子公開アダプターを呼ぶ。日付による画面側の`enabled=true`偽装はしない。
- **公開保存**：`adapter.publishAtomic({practiceId,expectedVersion,asOf,operationId,mode:'auto',trustedActorType:'internal-scheduler'})` は**第91のP-収支行/会計残高・版数CAS・監査一体処理を実際に完了させるサーバー実装が必要**という契約。今回は架空Mapで成功/競合/後続確定収支による拒否/監査を模擬するのみ。実D1用の公開/更新SQLは作成・配備しない。
- **手動** `manuallyConfirm`：サーバーが現在の有効管理者と検証できる場合のみ期間外の未来日程の確定依頼を`mode:'manual'`で同じ原子アダプターに委譲。画面で押しただけで`enabled`を書き替えない。
- **25日以降に追加された日程** `afterAdminAddedSchedule`：サーバーによる管理者日程追加成功時に未処理期間を再確認。25日朝の一度きりの処理に依存しない。定期実行でも未処理を繰り返し確認する構成を推奨する。結果不明や失敗を公開済と報告しない。
- **LINE日程確認** `lineInquiry`：公式LINEから正規の要求と確認されたという架空内部コンテキストのもと、受付前を含む`date >= today`の未開催全日程の開催日/開始・終了/場所/状態だけを返す。操作履歴/会員/トークン/金額は返さない。実LINE/Webhook/LIFF認証を今回作った意味ではない。
- **各業務の日程候補** `businessCalendar`：出欠・参加者一覧・ビジター・集金・会計候補・現金・試合の対象日程を**原子公開済み`enabled=true`のみ**から返す。管理者/当番/本人・業務権限の最終許可は各業務APIが判定し、表示を理由に全権限を付与しない。新規参加とビジター申請は当日以降、過去業務履歴は別条件で残す。

## 2. 障害/再実行と監査上の要件

- 日程ごとに不変の操作ID・最新`expectedVersion`を使う。再実行時に処理済の実データを増やさず、原子処理が完了した日程だけ`enabled=true`と対応P-収支・監査を持つこと。**他の日程の確定済み残高への影響を実装で排除するまで本番GOにしない**。
- 一日で処理できなかった場合にも、次の定期処理と登録直後の再評価で未処理日程を取り込む。25日前・25日の00:00 JST前後、月末、年末・閏年の窓期間差をテスト。管理者手動済みの期間外日程は改めて自動公開しない。
- 一つの対象だけ収支保護で拒否しても、他の安全な対象を自動公開可能。拒否対象は未公開のままで、原因を**分類コードと件数だけ**管理者向け内部レビューに載せる。ログに生の氏名/トークン/金額・実Practice IDを出さず、一般会員の受付画面には公開しない。将来実際の管理者がどう再試行/監査閲覧するかは実認証と画面実装を要する。
- **同時の二つの定期起動**、同じ管理者操作の再送、障害時の結果不明は、共有D1の単一トランザクション/operationId CASと両監査表の安全性に委譲する。今回は架空単一JS Mapでのみ二重処理を模擬した。実D1の多インスタンス排他/Cloudflare scheduled再試行の完成証拠ではない。
- `serverVerified:true` 等は**架空fixture内のテストフラグ**。これを実HTTP要求から設定・信頼したり、実LINEの本人認証に代用することを禁止する。実接続時にはOIDC nonce/PKCE・同一origin本人/権限の独立して検証済の値のみをアダプターに渡す。

## 3. まだ未実装の実サービス境界

将来のWorker `scheduled(controller,env,ctx)` 接続、スケジュール実行周期の登録、真の管理者権限・内部service principal・内部操作ID/監査識別、実D1 native版数/会計・操作履歴原子SQL、GAS_ONLYから業務API切替、各画面・実LINE B/Webhookへの更新、実機E2E/失敗運用/実データバックアップは**未実施**。現行GASと既存47業務APIの送受信形式は変えない。実Cloudflare D1/Worker/本番へ今回の架空コードをimport/公開することは別のユーザー承認と段階的検証が必要。

[テスト](../tests/check-d1-phase92-worker-schedule-offline.cjs) は月25日/未公開将来LINE一覧/他画面遮断・管理者手動・二重起動・一部失敗・再試行・25日後の追加・本人未確認/LINE要求の認可拒否・PII非出力を架空fixtureで検証。[専用CI](../.github/workflows/d1-phase92-schedule-cron-offline.yml) は第91〜74の会計/退会等を回帰。GitHub Pages成功は実Cron・D1/Worker/GAS/LINE動作証明ではない。

未統合保護PR #42/#96/#100/#102、親Issue #219/#227を引き続き保持。Issue #384は第91のユーザー明示指示で閲覧は既存Aに決まりclosed、Issue #415は架空実装の完了証跡としてclosed。旧フォーム/Sheets由来の公開フラグ移行は行わず、新アプリが管理する新しい日程だけを対象とする。

## 第92工程・初回PRのオフラインCI実測（2026/11/23）

[PR #418](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/418) 初回head `9d822bb1289624e3fad3b65b64c45700bee99643` の[Phase92専用 #45080288969](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45080288969)（Phase91〜74、47 GAS_ONLY、会計確定順、退会も同時回帰）、[schema #45080288981](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45080288981)、[continuity #45080288959](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45080288959)、[spec #45080288943](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45080288943) **4/4 completed/success**。docs追記後head・main統合・Pages・実Worker/Cron/D1/LINE/実機は別確認。CIが成功しても実サービスには未接続。

## 第92工程の最終検証main結果

[PR #418](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/418)の最終head `05787fc74cea89c18f681c7df522d71954d18868` はschema/continuity/spec/Phase92テスト**4/4 completed/success**を確認後、検証main `b69285db1a5467a0bb16ae6a3934eef4012683e6`へsquash統合。[Issue #417](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/417) closed。検証main [Pages #45080449976](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45080449976) completed/success。

新規の実環境操作は[第93承認待ちIssue #419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)で分離し、独立Worker/D1一時作成/架空native検証/後片付けのユーザー承認なしに実行しない。既存業務Worker/GAS・元2実D1・LINE/LIFF・Google/本番・実管理者/残高には変更なし。追加した架空コードは現業務APIやCronへimportしていない。
