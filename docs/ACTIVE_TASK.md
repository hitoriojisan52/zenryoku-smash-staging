# 現在の開発作業（既存標準アプリのD1移行）

作業再開時は最新 main、担当する Issue/PR、同じ版のCI・検証配備、独立チェックポイントを照合する。このファイルは並行タスクの索引。詳細は各リンク先に保存し、過去の未確認状態を現状と取り違えない。

## 作業再開

- **通常画面タイトル共通化 TITLE-UNIFY-20261203 / GEN1**：2026/12/03ユーザー承認、基準 `d7dbf3edb07cf64e4ededeb16cec3136bb65f915`、専用 `fix/shared-screen-title-20261203`。通常タイトル20px・26px行高、ガチャ/確認ポップアップ除外、旧原本不変。集金14px→20pxをCSS抜粋のローカルChromiumで確認（生成全アプリ試験ではない）。既存生成13画面＋大会候補の実効値回帰を追加。自己レビュー、独立評価未実施、改善0回。完了条件：必要CI、全対象の狭幅/操作導線、独立保全、通常配備無料枠/排他/latest main確認、検証配備と実機受入。現時点の候補CI/配備/実機未確認、並行領収書・本番作業保護。次：候補のブラウザCI結果、差分修正・独立保全、配備ゲート照合。仕様 [SKY_PREMIUM_SPORT_UI.md](SKY_PREMIUM_SPORT_UI.md)。

| タスク | 最新の引継ぎ・次の作業 |
| --- | --- |
| 操作履歴統合 [#834](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/834) | AUDIT-UNIFIED-20261203 / GEN3、基準 `f82ea979`、Draft [#835](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/835)。ユーザー2026/12/03承認。既存監査/専用テーブルを読取統合・全利用者/個別/自動処理・連続集約、閲覧権限維持。初回head b22ffa01 業務回帰（新SQLite含む）/schema 3/4成功、継続性は本索引追記不足を修正。実ソース5/5独立保全 [GEN1](https://docs.google.com/document/d/1oqpzpFXw6Gct3qQPDm-zHIDwVCzagcGRnH7baml50OM/edit)。2回目CIはschema/継続性成功、Chromiumで閉じる直後の別利用者選択がタイムアウト（47001445736）。原因再現、一覧/詳細世代分離・同期クリア・遅延close/toggle防護を修正し、架空データのローカルChromium14段階成功。第3候補 d36fb53 CI4/4成功。GEN2で本番空schemaにoptional entryが存在しない場合の読取互換、分類別の不要ソース除外、カーソル範囲単純化、利用者一覧の単回集計、通知状態投影を改善。現行スキーマ・本番・47 GAS_ONLY不変。GEN2初回CI3/4（業務47003547718の架空DB構築でschedule override不足）、既存migrationSql全順序を再利用し修正。50人架空1年モデルで利用者一覧VM命令1,056,300→95,400（D1実測ではない）。索引は架空比較のみ・DDLなし。8ff12a60 CI4/4成功。GEN3 最新main追従、全専用source投影/既存claim照合/自動付与集約/route静的網羅性ガード追加。再CI・D1当日実枠・通常配備復旧・並行本番/配備排他確認まで統合しない。[詳細](UNIFIED_AUDIT_HISTORY_20261203.md)。 |
| 大会エントリー [#731](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731) | #787 / `61b741c` でSTEP4自動検証、非活性理由、失敗時再検証を統合。検証 [Worker](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46607898325)・[Pages](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46607894725) 成功。実機STEP4 4/4確認済み（Issue #731）。2026-12-01ユーザー指示で大会機能は一時休止。#790 / `a3e71b8` で公開停止を統合し、[Worker](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46653709070)・[Pages](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46653705849) 成功。CP91に差分保全。#791 / `128bc8c` は休止中の利用者情報名称維持をCI2/2で統合、Pages成功、Workerは後続確認。実機確認未実施。残開発は本番移行後に再開。[確定仕様](TOURNAMENT_ENTRY_SPEC.md)・前版履歴のCP84/85/88を参照。 |
| D1無料枠 [#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) | #783 / CP82 の通常配備90%と既存の復旧・特例保護を使用。Draft #753 の主要改善は後続mainに反映済み、古い差分は自動統合しない。集金管理の初期読取で全日程の前日程照合を選択日程1件だけに限定する候補を作成。既存の会計整合性・認証・前日程確定・保存側フェンスは維持。集金改善 #792 / `168802b` はCI4/4で統合、CP93保存・読戻し済、実配備は別確認。後続候補：本人出欠・参加者一覧の監査照会を同一読取内の対象キー集約に変更、自己報告MIN/MAX・最新rowid/版/開催日・権限・書込保護不変。架空回帰、CI・配備・計測は別判定。 |
| 開発無料枠ルール改善 [#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) / [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789) | QUOTA-CONTINUITY-20261203 GEN2、2026/12/03ユーザー承認。[PR #836](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/836)。10%自主停止→30%注意（単独停止なし）、全体70/80/90、操作別停止・独立作業継続。通常90%/特例・本番70%/NO_DATA/排他維持。GEN1 42eac78は継続CIで索引不足のため失敗（run47000932872）、本索引と既存CIへの対象回帰追加で修正。GEN2基準5d8a03b、既存mainの変更を保持。CI・統合・実測は別確認。実環境操作/本番/課金なし。 |
| 日程・個別フォロー [#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517) | #782 の個別フォロー履歴集約を維持。12/1の対象2名のAPI受付と本人受信を確認済み。他1名の到達、グループ、月次は未確認。日程25日自動確定・各未確認実機項目はIssueと前版履歴を参照。 |
| マイ☆スマッシュ [#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663) | A案採用。N/R素材は別作業 Draft #685 で継続。#700 は差分検証専用。既存カードID・所持/履歴・確率を維持し、本人による初回80種更新の実施状況を確認してから結合。 [確定仕様](MY_SMASH_SPEC.md) |
| 領収書管理 | #741/#742 検証有効化、画面確認済み。実ファイル整理は個別承認。自律開発の初回試行で、権限失効通知時に領収書管理を閉じ、一括整理の後続送信を止め、ページ追加・一括整理・照合後のキーボードフォーカスを改善。評価・検証証跡は[試行PR #788](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/788)を参照。分類・結果不明時の照合・一括停止を保持。[確定仕様](RECEIPT_MANAGEMENT_SPEC.md) |
| 領収書保存失敗復旧 [#838](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/838) | RECEIPT-SAFE-RECOVERY-20261203 / GEN6、PR #839 第1段階 e9c990d 検証配備成功。旧対象1件 unknown/none/none（未保存証明不可・保護維持）。PR #842 GEN6 2b4bc90（基準1684db8）CI6/6成功：実署名GAS/Worker、V2未保存監査終端、端末照合・再登録、既存custody・#835監査表示、10→13 atomic DDL/rollback。承認済み検証配備のみ、専用activation、厳格70%/NO_DATA、Time Travel・前後snapshot・最新main・署名probe・完全一致を全て要求。業務行・領収書実ファイル操作・旧pending解除なし。本番GAS生成物同一/本番flag無効。GEN8 main 1aec7dad / GAS47009166341・Pages47009164009成功。Worker47009166072は旧runの DDL直前 MAIN_CHANGED 停止、当日352793 read/231 write、custody pending=1。GEN9専用復旧候補は旧run/job/logの陽性証拠・新SHA/run証明、旧marker退役、新規一回限り、既存exact live schema・quota・排他を維持。並行#840には変更なし。CI・配備結果は別判定。保存済未添付の実復旧は別途厳密な経路と承認。 |
| 検証領収書ACL恒久対策 [#829](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/829) | STAGE-RECEIPT-ACL-FIX-20261203、GEN3、基準 `15759e5`（#828統合追従）、専用 `fix/stage-receipt-acl-20261203`。ユーザー2026/12/03承認。既存ACL digestから保管所有者のみ移行、現ACLの安全条件と実効権限、ファイル共有の逸脱拒否、署名済み限定理由。既存本番生成物の完全一致を維持。本番/実データ/共有操作禁止。候補CI・無料枠・排他・配備は別判定。詳細Issue #829。 |
| Actions自動起動 [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789) | GEN2 #841 CI2/2・自動認可成功。本人Zone Read設定後の自動実read-only [47008065178](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/47008065178) はROUTES_UNKNOWN通過、VERSIONS_UNVERIFIED。GEN3 #843 CI2/2、実run47008696416でversion空/total_count=0・total_pages省略を確認、後続legacy read unavailable。GEN4は公式never-deployed Beta証拠（immutable ID、deployed_on=null、scriptなし、version全体0、zone/domain/cronなし、subdomain閉鎖）をinspectだけに適用。旧settings/secretsを捏造せず、変異用ゲート・公開/権限・quota/NO_DATAを維持。候補CI・統合後の読取一回、旧run再実行禁止。[記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7362706460)。 |
| AI自律開発 [#785](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/785) | 開発と独立評価、担当交代、並行作業の方針と実績はPRと[継続ポリシー](DEVELOPMENT_CONTINUITY_POLICY.md)を参照。 |
| 参加連絡・日程確認（2026-12-02承認） | [仕様・候補](ATTENDANCE_CALENDAR_20261202.md)。基準 `7a0966e8`、独立ブランチ `feat/attendance-calendar-20261202`。PR #807 / `a53c7f8` 統合済み、候補CI4/4、統合後offline/Worker [46783087897](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46783087897)・Pages [46783085794](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46783085794) 成功。配備前57475 read/344 write、配備ログ106392 read/0 write、通常90%・NO_DATA保護維持。独立AI評価なし、自己レビュー・Chromium回帰。ユーザー実機8項目問題なし。追加修正 [#809](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/809) / `bbaac27f` CI4/4、Worker/Pages配備成功、ユーザー実機4/4 OK。DONE（検証環境）。[確認・完了記録](ATTENDANCE_CALENDAR_20261202.md)。本番は別承認。 |


| 多人数対応・横断UI改善（2026-12-02承認） | #813を包含した [PR #815](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/815) / `f932fd22` main統合、候補CI4/4、独立保全11+2ファイル照合。Worker/Pages配備は別確認。自主的D1開発消費10%停止目安の解除は本チャットのみ、通常90%/NO_DATA/排他/本番保護維持。[作業記録](MULTIUSER_UI_20261202.md)。 |
| 多人数対応 第3段階 | #816 / `0d057afe` main統合、候補CI4/4、Worker 46812678075・Pages 46812675861成功。独立保全10/10。実機FBに基づく後続改修は次行。 |

| 多人数対応 第4段階・実機FB | #817/#818 / `416b3718` 統合、最終候補CI4/4・補正CI2/2、[Worker](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46820624412)・[Pages](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46820621754) 成功。2026-12-02 16:37 JST ユーザー実機「修正点は問題ない」受領。最後の軽微修正：集金管理フッターの集金額・支出額を既存残金/当日支出ラベルと同じ14pxに統一、当日補正10.5px維持。CSSのみ、追加実データ操作なし。候補CI/配備は別判定。[記録](MULTIUSER_UI_20261202.md)。 |

## 完了済み（実機済みは再試験不要）

- **利用者情報一覧 DONE（検証環境、2026-12-02）**：[PR #812 実機受入記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/812#issuecomment-7334350554)／統合 `db281d11`、候補CI4/4、[Worker](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46803805851)・[Pages](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46803804635) 成功、ユーザー実機7/7 OK。独立保存6/6・競合解消差分3/3照合済み。自己レビュー・自動回帰（独立AI未実施）。検索・五十音・折りたたみ・固定検索、追加通信ゼロ。再試験不要。本番別承認。

- **参加者一覧統一 DONE（検証環境、2026-12-02 12:50 JST）**：[PR #811 実機受入記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/811#issuecomment-7334309360)／統合 `9ac10a72`、候補CI4/4、[Worker](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46791286896)・[Pages](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46791285855) 成功、ユーザー実機6/6 OK。独立保存8/8一致、プレビュー標準は継続ポリシーに統合済み。再試験不要。本番別承認。

- 初期管理者、日程、本人出欠、参加者、対戦表、会計、領収書PNG/PDF、権限通知、LINEリッチメニュー等の個別実機は業務Issue #517 の済証跡を参照。画面確認、書込、定時処理、本番の完成判定は別。
- 完了済みの基盤・既存ブラウザ回帰・復旧ゲートを再利用し、現行業務の具体的な未確認点を優先する。[機能完成計画](FEATURE_DELIVERY_PLAN.md)

## 本番構築準備（2026-12-01 承認）

- **GEN10 本番初期化**：#831 head 4e80586 PR CI2/2成功（run46996475732/46996475737）、main b4d0803統合。read-only実行器に非秘密対象hash・設定有無/形式のみの診断を追加、transport変異直前の単回authorize必須化。実許可・変異workflow未発行。次は正式CI/統合後、read-only手動1回（最新main・既存Environment/共有排他・実枠/対象/CP111構造再確認）→不足設定のみ・実配備個別承認。旧47 GAS_ONLY/CP111 DDL/probe禁止/Full1/Accessなし。


- **GEN9 本番初期化**：#828 修正head b35c085 PR CI2/2成功（run46995496761/46995496822）、main 15759e5統合。GEN7/8を再利用、read-only実行候補をCP111の実ローカルschema計画59表・8 seed表/正確な2 Analytics・3 SQL batchに限定。実配備の一回限り承認記録/実行番号/対象commitment・GitHub run証拠adapter候補を追加（実permit/実配備workflowなし）。実CI・実無料枠・LINE/receipt実証拠・公開/閉鎖実行器・個別承認は別。旧47 GAS_ONLY/CP111 probe禁止/Full1/Accessなし/検証ACL別課題。


- **GEN6 初期限定配備preflight候補**：#828依存。既存D1 quotaとaccount全Worker GraphQLを逐次照合、欠測停止、最新UTC/5分/予約条件、既存schema inspect・対象/本人/領収書の証拠を閉鎖upload候補へ結線。実証拠の取得adapter・排他実証・本番manual workflow/公開/閉鎖の結線は未完成、実操作なし。CP111再適用禁止・旧47 GAS_ONLY維持。


- **GEN6 配備transport候補**：#827依存の別作業領域。Cloudflare公式APIの未配備対象/route/cron/設定/秘密名照合、multipart upload、設定/実ソース読戻し、未知結果非再送、公開停止→閉鎖artifact候補を追加。実行entrypoint/実承認・実環境照合・Worker使用量/公開経路は未接続、実操作禁止。既存GAS署名接続/CP111/Full1/47 GAS_ONLY/旧環境保護維持。


- **GEN6 初期限定配備パッケージ**：#826 main d34bbe5・run46925184659署名接続実成功、GAS再作成/再認証不要。N/R採用metadata80/80。初期設定専用の既存生成候補を実module graphへ結線・本番専用bindings/30分/20回60秒/閉鎖artifact・quota/状態判定をオフライン実装。実API runner/実metadata/実quota/個別配備承認は別工程。CP111再適用禁止・Full1・47 GAS_ONLY維持、旧環境無変更。


- **GEN5 団体GAS作成・本人承認報告**：run46921466279で団体認証者・新規閉鎖配備確認。本人OAuth完了報告。作成workflowを署名接続専用に置換（旧作成承認廃止）、既存client/本番v2キー、exact部署照合・bootstrap一回・probeのみ、未知結果再送なし。実接続は未実施、次：CI・保全→手動接続→本番配備/復旧実行器・非個人catalog・無料枠・個別承認。検証ACL継承問題は別承認、既存環境無変更。


- **GEN5 所有権移管確認（2026-12-03）**：団体owner・全力IT直下・空・同名shortcutなし・link共有をDrive実metadata確認。ユーザー移動後に親/検証のACLへ団体writerが継承、旧検証の厳密ACL guardが領収書を拒否する懸念（未実測、旧変更は別承認）。本番だけ3 user＋link reader、既存principal/role pinと団体owner確認へ適応。実団体OAuth・新規GAS配備は未実施。次は最終CI・保全→団体API/OAuth設定。旧個人GAS不採用、CP111/Full1/47 GAS_ONLY維持。


- **GEN5（最新ユーザー承認）**：本番から個人依存排除。GEN4個人名義の閉鎖補助GASは不採用・未認可/未接続のまま保留。旧作成承認/個人OAuth経路廃止、団体専用GAS OAuthと本番Environment・別内部キーv2・認証者照合へ変更。全力IT配下の空本番子フォルダだけ団体へ所有権移管、親/旧/検証共有不変。実ACL確認まで生成/配備停止。次の本人操作は移管承諾と団体GAS API/OAuth初回設定。CP111再適用禁止、Full1、追加認証なし、47 GAS_ONLY維持。


- **GEN4（2026-12-02 最新ユーザー承認）**：本番領収書保存先を全力IT直下の専用フォルダへ。既存共有設定/検証フォルダ不変、リンク限定共有のACL role一致を実照合済み。初回本人承認時だけ名前/固定fingerprintで専用フォルダpin、既存GAS機能/ACL/署名維持。独立production seed/既存Google OAuthによる新規standalone閉鎖GAS専用手動workflow準備。実GAS作成・OAuth/接続・実配備は未実施、次：CI・保全→不足Secretのみ→本人手動dispatch。CP111再適用禁止、Full1件、Access/追加認証なし、旧47 GAS_ONLY維持。


- **GEN3（2026-12-02 ユーザー承認）**：検証と同等の操作性/認証・安全、支払情報なし、Cloudflare Access/追加認証なしへ変更。旧CP113のAccess/メールfingerprintおよび専用キー案は置換。既存LINE本人hash・CSRF・内部Secret・時間窓・rate/無料枠・閉鎖/復旧を維持。初期化専用生成候補/回帰更新、通常検証runtime・本番資源未変更。最終CI・独立保全・配備ゲート確認後に不足設定のみ案内。


- **PROD-RESUME-20261202 GEN2（2026-12-02、ユーザー承認）**：新本番Login `2012934945`、Full LIFF `2012934945-MPGHJQwN` の登録画面確認済み。現行V10はFull `entry=participants`。旧Tall必須の本番候補をFull1件へ修正（[PR #821](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/821)、基準 `35d5082`）。本番専用25メニュー/独立alias、旧・未知リンク保護、署名付きトーク返信を架空回帰。初回本番固有CI [46890810323](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46890810323) 396 checks PASS、継続性CIは本索引の同時更新不足につき追記・再判定。独立実ソース[GEN2](https://docs.google.com/document/d/1YWVsJVnTPw10Y23w_Agala_ZnHwFhbQ0XPLuZgFqyR0/edit)。新本番Tall不要、検証既存Tall保持。実配備/公開/LINE・D1変更なし。次：最終CI・最新main照合、Access/領収書/非個人catalog・配備/閉鎖復旧実行器。CP111構造再適用禁止、初期開発者承認維持、本番実操作個別承認。


- #517 comment-7313803413：休止・名称・集金の実機4/4成功、構築準備承認。空Worker/D1とGitHub連携準備は追加承認済み（#517 comment-7314791237）。実DDL/実初期登録/配備/切替は別承認。候補 [本番専用構成](APP_NATIVE_PRODUCTION_PREPARATION.md) とオフライン回帰、CP96独立保存済み。CP97/CI2件成功（空DB59表・100 checks）。CP98/CI2件成功（125 checks、初期本人/0円/結果不明照会）。CP98の5ファイル復元一致。CP99/100 #795統合、inspect run46685497610 成功（Worker/D1各0、作成未実施）。#517 comment-7317170293 本番ブランドURL app.zensuma.workers.dev承認、空資源構築候補を変更。本番名は後続 #517 comment-7317550142 により zenryoku-smash-app-prd に確定、旧app候補廃止。検証名変更は #797 保留、現行URL維持。初回create run46692312399 は各0確認後subdomain GETで安全停止、書込なし。CP103で明示未登録と障害の区別・安全診断を改善。CP104 run46693414024でbrand/Worker成功、D1作成応答成功後最終一覧不完全で停止。create再実行禁止、CP105 run46694379686で全件/個別/閉鎖/brand/0表確認成功。#517 comment-7318158607 本番D1構造承認、CP106構造専用候補・無料枠/原子性ゲートを整備中。初期化公開経路・個別環境承認ゲートは未完了。CP107 #801最終CI2/2・main 68f8717、7ファイル独立保存一致。CP108 run46699289935 はoffline・閉鎖Worker・0表成功後NO_DATAでDDL前停止、Analytics Secret登録済み。CP109 [一回限りの読取試験承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7318933457) に基づく候補：同一workflow run2/attempt1のprobe-apply限定、実測成功時のみ既承認DDL。CP110 run2固定読取0/0成功・直後NO_DATA停止。CP111 [実構造照合成功](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7319351753) run46703211178、59表/162構造/31非個人seed/業務行0、852 read/378 write。再適用・再試験・再作成禁止。CP112初期化限定経路オフライン候補：閉鎖既定workerを維持し、本人限定OIDC・0円・recovery・経路許可リスト・通常機能拒否を準備。CP113 LINE本番同一provider/対象・callback確認と本人ID/Accessメールの秘密内hash変換、Access runtime本人/最大30分/固定key rateのD1前拒否候補を整備。CP114 最新指示 #517 comment-7320493496/7320670924：旧公式アカウント流用、移行告知の一定の影響許容、指定初期開発者1件登録承認済み。限定Messaging/provider例外・切替前提/復旧計画・本人LIFF付きpending登録のオフライン候補、CP115 [旧公式アカウント実画面照合](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7321067414) 2012596717/provider2005805063/@983lkprz に例外固定、応答メッセージ重複防止/復旧前提追加。実API照合・新Login/LIFF・Access・実行器/配備/閉鎖復旧・非個人catalog未完了。実登録未実施、実配備・切替・告知は別承認。#793実Worker未反映、QUOTA_GUARD維持。

## 未完了・次の作業

- 大会エントリーの公開停止を優先。次に #745 の未統合成果との照合・性能改善、全体最適化、通常業務の総合受入、本番環境構築・本番移行準備。大会の正式保存/募集/申請/通知/報酬/印刷は再開まで保留。実本番・実データ・LINE設定/切替は個別承認。配備待ち時は[操作案内](DEPLOYMENT_AND_USER_ACTIONS.md)に従う。
- Draft #753/#685/#700/#662/#624/#42/#96/#100/#102 は関連差分を照合し、所有者の並行成果を保護する。

## 懸念（No-Go）・履歴・仕様

- [仕様優先順位](SPEC_PRIORITY_POLICY.md)・[承認境界](DEVELOPMENT_CONTINUITY_POLICY.md)・[配備とユーザー作業](DEPLOYMENT_AND_USER_ACTIONS.md)が優先。GitHubを正本とし、独立保全、旧47 API GAS_ONLY、旧Sheets/Form非移行、認証/権限/監査、結果不明時の非再送、無料枠・排他・最新main照合を維持。実データ・本番・旧環境・切替の個別承認を維持。
- [2026-12-01 CP88までの索引と履歴の全文](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/61b741cda25fce2957e991190723054cb14e261a/docs/ACTIVE_TASK.md)にはCP参照、配備結果、未確認点をそのまま保存。ローカルでは `git show 61b741c:docs/ACTIVE_TASK.md` で参照。[SESSION_HANDOFF.md](SESSION_HANDOFF.md)の該当節、[第1〜124工程の保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)も利用できる。

- **リリース前品質改善 RELEASE-QA-20261202**：最小400dp必須・ユーザー承認済み。第1候補/残作業は [点検記録](RELEASE_QA_20261202.md)。統合/CI/検証配備は別確認。画像完成済み・大会休止・本番個別承認維持。
