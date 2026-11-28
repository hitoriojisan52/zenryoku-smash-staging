# 新アプリD1：日程の本人認証付き参照・管理者新規登録（未公開の実装候補）

2026-11-23／機能Issue [#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)。現行正本は[機能完成優先計画](FEATURE_DELIVERY_PLAN.md)、[ユーザー確定日程仕様](D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md)。**新しい連番工程は作らない。**

## 具体的な実装差分（既存業務APIと切離し）

- [schedule-http.mjs](../d1-staging/app-native/schedule-http.mjs)：Cloudflare Worker互換の**実行可能なHTTPハンドラー候補**。POST `/d1-app/v1/schedule/list` を処理し、毎回LINE公式ID token verifyへPOST、`iss/aud/sub/exp`を確認してからD1参照に渡す。HTTP要求のrole、lineUserId、today、adminフラグを認証根拠として受け付けない。Originは設定された単一HTTPS originへの厳密一致のみ。read-only／no-store／無効時503／本文は空JSONのみ／書込ルート0。
- [schedule-read.mjs](../d1-staging/app-native/schedule-read.mjs)：D1 native `prepare/bind/first/all`、有効会員照合、SELECT条件内でも有効LINE subjectを再確認。**当日以降の受付前日程も日程確認には返す**。出欠・ビジター・集金候補に混入させない。日程キー/日付の重複や壊れた値はfail closed。
- [schedule-add.mjs](../d1-staging/app-native/schedule-add.mjs)：**実際のD1 prepared write候補**。サーバー確認済LINE本人・**現在有効な管理者権限**・初期setup ready・未来/当日と2/3/4時間区分・同日重複なしを検証し、`db.batch([日程作成,operation_audit])` で**受付前（enabled=0,version=1）**の行を1件作る。追加後の受付状態を先行切替しない。要求項目外の権限申告を拒否し、操作ID/入力HMAC一致のみ安全に既存結果を再表示。公開／収支生成／削除／編集ルートは含めない。
- 同じモジュールの`lookupAppNativeScheduleAdd`：**結果不明時の操作ID＋日程ID READ ONLY照合**。本人が現在も管理者で、監査のactor/targetが一致する場合のみ`committed`、それ以外は`unknown`。unknownを未実行や再送可能と解釈しない。
- **まだ既存Workerからimportしない**。新専用D1 bindingなし、wrangler/Secrets/URL/LINE/LIFF/GAS/Pages業務APIの切替なし。現47路線全て`GAS_ONLY`。

## 検証と絶対条件

- [既存CI](../.github/workflows/d1-phase38-app-native.yml)でNodeのLINE provider・HTTP・ロール拒否・日程作成・操作ID競合/結果不明と、Python SQLiteによる**実装で使うSQLそのもの**のUNIQUE/FK/権限/同時監査rollbackを架空データで実行。さらに会計確定順/退会/試合/47 GAS_ONLYを回帰する。Phase39以降の安全回帰/実native照合結果を使い、同種の工程専用CIは作らない。
- このモジュールの実行は**GitHub CIのみ**。LINE公式verifyに実トークンを投げた証拠ではない。Cloudflare実D1 native接続、複数Worker並行、本人Cookie/OIDC nonce/PKCE/CSRF、LIFF実機、GASとの同条件性能比較、本番は**未実施**。
- 書込候補は`phase38/app-native-candidate.sql`の同日UNIQUE/単一opening、`phase39/initialization-guards-candidate.sql`の一回限りsetup/最後の管理者防護を**別の空/破棄可能D1に適用することを前提**としている。DBスキーマは本番採用確定ではない。書込モジュールはブラウザに公開せず、後続のnonce/セッション結合BFFが本人を発行するまでHTTPのaddルートを設けない。
- 旧Sheets/フォーム→D1取込なし。既存2 D1・業務Worker/GAS/LINE/LIFF/Secrets・実会員/実初期残高/本番不変更。第95〜99退役実Cloudflare workflow禁止。[第124独立native手動セットアップ](D1_PHASE124_NEW_ISOLATED_NATIVE_SETUP.md)の承認はこの業務Workerの配備許可ではない。

## 機能完成の次の阻害点

1. 初期管理者/初期残高を本当に新D1で単回確定できる**安全な同一origin BFF + LINE本人/session + 監査**（既存[#219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219)/[#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)）。架空Phase39/101〜123は候補材料であり、OIDC nonce/PKCE等を飛ばさない。
2. 実D1日程の`add`→管理者手動`confirm`→P収支行作成・確認済み残高の維持・日程版CAS・監査原子化→25日JSTの自動処理・LINE B未開催全件を**一つの業務機能として結合**。日程追加は新公開フラグを0のまま保存し、業務書込APIを現47 GAS_ONLYから無断切替しない。
3. 独立データ・新Worker・既存アプリ画面の結合時、環境/実データ/本番を厳密分離。権限・回帰/実機/性能の証拠を揃え、必要な個別ユーザー承認後に切替。

**完成判定**：今回の完了は、読取HTTP境界と日程作成のD1ネイティブ実装候補・架空回帰まで。ユーザーが使える日程D1業務機能は**未完成**。

## 2026/11/23：日程の「確定」と会計行を同一native D1トランザクションで扱う後続実装

- [schedule-confirm.mjs](../d1-staging/app-native/schedule-confirm.mjs)：**既存業務Workerに未接続の、実行可能なD1 prepared SQL/Workerモジュール**。現在有効なサーバー認証済み管理者が`practiceId + expectedVersion + operationId`で手動確定する候補。日付はJST当日以降・日程は受付前・版数一致のみ。
- [confirm候補DDL](../d1-staging/app-native/schedule-confirm-guards-candidate.sql)：**一回限りの完全独立・空D1への適用候補のみ**。日程`confirm_operation_id`とP収支行`publish_operation_id`を同じ操作IDに結合。新規日程はenabled=0以外を禁止し、0→1の更新には一致するP収支行が必須。操作監査最終INSERTのtriggerで本人が現管理者・日程の版CAS/公開済み・収支行・operationId・resultJSON一致を要求。1条件でも欠落すればSQLite`RAISE(ABORT)`で**バッチ全体をrollback**。今回このDDLを既存D1/実migrationへは適用しない。
- 原子バッチの順序：(1) 既存台帳の開始残高・全残金連鎖・日付/kind/rowId・確定済み後続行の保護をD1 SQLで検査した後、`P-<practiceId>`の0円／未確定行を生成、(2) `enabled=1`/版数+1/同operationIdのCAS、(3) 最終operation_audit挿入。**0円の新規日程行は既存の正しい残高に差分を与えない**ことを前提とし、既存残高を更新しない。不整合な既存台帳を勝手に修復しない。
- 再送：同じ操作ID・本人・対象・版/入力HMAC・日程/収支/監査の現存証拠がすべて一致するときのみ既存結果を表示。異なる内容は409相当の競合、結果不明なら`lookupAppNativeScheduleConfirm`によるREAD ONLY照合のみ。**自動再POSTなし**。
- この実装は**管理者手動確定に限定**。25日Cron/内部スケジューラーは本人性と実ジョブ権限が別なので、このHTTPをそのまま呼ばせない。削除/復元/集金/領収書も今回新設せず、実際の本人・同一origin nonce/PKCE/Cookie/CSRF・業務D1接続/実機が成立するまで公開しない。
- [既存のPhase38 CI](../.github/workflows/d1-phase38-app-native.yml)に、JSの真正管理者モデル・操作ID/結果不明と、Python SQLiteの**実装SQLそのもの**によるrollback・0円P行・後続確定ロック・破損残金拒否・版数CAS・本人権限・確定監査不変を追加する。新専用CIや新工程番号は追加しない。**offline CI成功 ≠ Cloudflare native/画面/実機完了**。

第124の独立native検証手動承認[#514](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/514)はこの業務機能の配備承認と異なる。業務API切替、本番反映、旧Sheets/Form→D1移送はしない。

## LINEリッチメニューB表示候補（2026/11/24）

- [schedule-line-b.mjs](../d1-staging/app-native/schedule-line-b.mjs)：認証済みの`schedule.list`応答から未開催の公開・受付前日程を月別の日本語テキストへ変換。受付前は【受付前】、公開済はラベルなし。日付・曜日・時間・会場以外の内部ID/監査/氏名/トークンは出さず、重複/過去日/不正値/LINE最大文字数超過は安全に拒否する。
- 既存の[Phase38 CI](../.github/workflows/d1-phase38-app-native.yml)にNodeの表示同値・漏洩防止回帰を追加。**実LINE Webhookへの結合、LINE replyToken使用、文字数超過時の複数メッセージ分割、リアルLINE実機は未実施**。47 API GAS_ONLY・既存LINE/Worker/LIFFを変更しない。

## 2026/11/24：自動受付開始のD1日程単位原子化（未接続）

- [schedule-auto.mjs](../d1-staging/app-native/schedule-auto.mjs)：JST日付基準で25日以降は翌月末、24日以前は当月末までの`enabled=0`日程を取得。**CronをLINE管理者として偽装せず**、`schedule.auto`／`actor_member_id=NULL`を使う。既存`schedule.confirm`と同じ残高連鎖・後続確定行・P収支重複拒否のSQLを再利用し、日程ごとに`D1Database.batch()`でP収支行・日程版・操作監査の全成否を一致させる。一件の失敗で別日程を止めず、応答喪失は操作ID＋日程＋収支行を**read-only照合**（不一致はunknown、即時POST再送禁止）。
- [schedule-auto-guards-candidate.sql](../d1-staging/app-native/schedule-auto-guards-candidate.sql)：新規・空・独立D1にだけ適用可能な監査一致／不変性の候補DDL。既存DBへのmigration・自動適用はしない。
- [schedule-cron-entry.mjs](../d1-staging/app-native/schedule-cron-entry.mjs)：デフォルト無効・Cloudflare `scheduled()`だけの入口、HTTPは404。新規isolated WorkerフラグとCron有効フラグの両方がなければ何も書かない。**本入口のデプロイ・Cron Trigger登録・Secret投入はまだ実施しない**。
- Nodeのwindow/隔離/結果不明・Pythonの実SQL rollback/会計/監査を[既存のPhase38 CI](../.github/workflows/d1-phase38-app-native.yml)に追加。CI成功は**完全架空のオフライン検証**。本物のCron、独立実D1、LINE B配信、実機性能は未確認。

## 2026/11/24 — 実Cloudflare接続の新規独立検証（ユーザー承認済み）

ユーザーは固定名の新規空Worker `zenryoku-smash-app-native-integration-stage` と新規空D1 `zenryoku-smash-app-native-integration-stage-d1` の作成・架空データのみの接続/更新/読取/結果照合を明示承認。既存の第124技術用Worker/D1や元2実D1とは区別。[専用初期設定](D1_APP_NATIVE_INTEGRATION_SETUP.md)の環境・Tokenを整えるまで、**Cloudflare新資源・実D1検証・Cron起動は未実施**。

[専用synthetic Worker](../d1-staging/app-native-integration/worker.mjs)は、実LINEの認証・実データを一切使わず、固定の架空LINE subject・架空1000円・架空会場だけを扱う。既存47 API GAS_ONLYを切り替えない。新D1が専用markerを持たない限り動作を拒否し、手動main専用[GitHub Actions](../.github/workflows/d1-app-native-integration.yml)以外にCloudflareへの書込経路を設けない。


## 2026/11/24 初期設定完了後の日程画面結合
PR #542の実native初期登録成功を起点に、既存標準UIのカード・会場6候補・料金用時間区分・曜日・上部4色通知・確認ダイアログを専用Workerの同一origin画面へ再利用する。現在有効な管理者だけが画面・操作を利用可能。既存`schedule.list/add/confirm/lookup`を使い、操作IDのみ端末に保存し、結果不明は再POSTせず照合する。旧UI/47 APIは変更しない。今回の範囲は一覧・追加・手動確定。修正/削除/25日自動受付/LINE Bは未結合で、ボタンは非活性・明記。実配備・実機の結果は別途記録する。
## 2026/11/28 最新変更：月次のみ自動受付
追加・未確定日程修正のHTTPから即時確定を撤去。既存日次Cronは25日JST 0時イベントのみ日程自動確定（翌月末まで、同一イベントの後発追加/修正は除外）、その他の日は未回答自動処理のみ。手動確定・P収支行・残高/監査/版CAS維持。既存確定日程、正午通知、旧環境は変更しない。詳細は[D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md](D1_APPROVED_SCHEDULE_25TH_AUTO_AND_LINE_INQUIRY_POLICY.md)。
