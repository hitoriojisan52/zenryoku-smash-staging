# 現在の開発作業（既存標準アプリのD1移行）

作業再開時は最新 main、担当する Issue/PR、同じ版のCI・検証配備、独立チェックポイントを照合する。このファイルは並行タスクの索引。詳細は各リンク先に保存し、過去の未確認状態を現状と取り違えない。

## 作業再開

- **FINANCE-RECOVERY-20261203 GEN31 (#872)**: GEN30 CI2/2成功。実有効化前レビューでcash_auditsを末尾に追加していたためstrict snapshot順序エラーが必ず発生する不具合を発見。共通inventory helperで正順・既存8表保持、9表finance digest/cash変更のSQLite回帰追加。#874 GEN12 CI4/4、共通script統合時に本修正を維持。実配備なし。最新CI別確認。

- **FINANCE-RECOVERY-20261203 GEN30 (#872)**: source proof update to successful actual flag-off Worker 47057218094/job144084100845 (#873, SHA57105a6f), current main 39422c386, old 47055372957 no longer eligible. Exact fixed proof module local Node mocked 12/12; candidate CI and latest main/strict quota/forecast/exclusion pending. Keep #874 separate; no remote execution or real closure. See FINANCE_UNKNOWN_RECOVERY_20261203.md and Issue #838.

- **TITLE-UNIFY-20261203 DONE（検証）**：[#833 実機7/7](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/833#issuecomment-7363623167)、CI4/4、#839 Worker/Pages配備成功、2026/12/03 09:48受入。20px/26px・ガチャ/確認popup除外。本番別承認。
- **ORDINARY-RECOVERY-20261203 GEN9（承認済）**：基準 `51107b52`、[#840](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/840)。祖先版・限定差分・全先行未変異証明。通常90%/NO_DATA/排他/特例保護維持。GEN8 CI3/3、最新版CI・実復旧別判定。#833は受入済み。

| タスク | 最新の引継ぎ・次の作業 |
| --- | --- |
| 操作履歴統合 [#834](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/834) | AUDIT-UNIFIED-20261203 GEN6 基準 a339220c。#852 7a161bbd Worker/Pages・実D1 16 source witness成功、ユーザー実機受入。追加2点承認済：全本人操作sourceの最終操作日時、直近1/7日間追加（初期30日・全期間維持）。既存分割SQL/権限/receipt.close保護・DB/本番不変。架空SQLite/Chromium、実D1 source別MAX witness、通常quota/排他/配備・実機は別判定。[詳細](UNIFIED_AUDIT_HISTORY_20261203.md)。 |
| 大会エントリー [#731](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731) | #787 STEP4実機4/4、#790 `a3e71b8` 公開停止配備成功、#791 `128bc8c` 名称維持Pages成功・Worker後続確認。12/1指示で休止、本番移行後再開。CP91・[確定仕様](TOURNAMENT_ENTRY_SPEC.md)。 |
| D1無料枠 [#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) | CP82/#783、#792統合、#753旧Draft自動統合禁止。[詳細・未完候補](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/68c989020866865ee26051406f5a242343aa4366/docs/ACTIVE_TASK.md)。 |
| 開発無料枠ルール | #836統合、10%停止廃止・30%注意、全体70/80/90、通常90/特例・本番70/NO_DATA/排他維持。 |
| 共有無料枠・自律確認 | QUOTA-CONTINUITY-FOLLOWUP-20261203 GEN12、#865/#870実観測、#873実配備-7.24%、#875証跡統合。実測増分/履歴/欠測の統合判定候補。完全予測・実自動復旧は別判定、70/90/NO_DATA/排他維持。 |
| 日程・個別フォロー [#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517) | #782 の個別フォロー履歴集約を維持。12/1の対象2名のAPI受付と本人受信を確認済み。他1名の到達、グループ、月次は未確認。日程25日自動確定・各未確認実機項目はIssueと前版履歴を参照。 |
| マイ☆スマッシュ [#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663) | A案採用。N/R素材は別作業 Draft #685 で継続。#700 は差分検証専用。既存カードID・所持/履歴・確率を維持し、本人による初回80種更新の実施状況を確認してから結合。 [確定仕様](MY_SMASH_SPEC.md) |
| 集金管理の障害分離 [#857](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/857) | RECEIPT-FAULT-ISOLATION-20261203 GEN2、基準 833c35ad（#856並行本番候補保持）、PR [#858](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/858)。GEN1 b6c7fcf V8限定16/16、継続CI成功・業務CI reverse edit未登録NG。GEN2追加変換を厳密逆変換に登録、旧版一致保護維持、失敗時の古い金額を非表示。実ログ起点未特定。実データ・本番・会計/認証/journal保護不変。GEN1独立実差分読戻し済。GEN2 CI、横断点検・独立評価、共有無料枠/排他/配備・実機は別判定。 |
| 領収書管理 | #741/#742 検証有効化、画面確認済み。実ファイル整理は個別承認。自律開発の初回試行で、権限失効通知時に領収書管理を閉じ、一括整理の後続送信を止め、ページ追加・一括整理・照合後のキーボードフォーカスを改善。評価・検証証跡は[試行PR #788](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/788)を参照。分類・結果不明時の照合・一括停止を保持。[確定仕様](RECEIPT_MANAGEMENT_SPEC.md) |
| 領収書保存失敗復旧 [#838](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/838) | GEN29 会計復旧候補 #862検証13→16・flag/snapshot/custody確認後public witness失敗。#868外側導線修正統合、Worker 47047856082成功。実機終了後review空・home unknown、ユーザー2回upload報告。GEN24本人端末記録最大5件のread-only個別照合、exact terminalのみ解除、開始記録不一致は保護、会計journal識別。GEN24 #869配備成功、実機会計journal残存確定。ユーザー後続承認。GEN26 同一operation_idのimmutable終了証跡、admin・5分署名照合・原子的競合・元操作者不明維持、架空ledger再送/先行commit検証候補。未接続/実DDLなし。GEN26 CI3/4、架空other行ID誤りを修正。GEN27 全6writer再送拒否・OR REPLACE保護、stage-only外側/BFF/端末照合/確認UI/監査候補、flag off。GEN27 CI3/4、監査route順序誤り修正。GEN28 exact overlay/業務witness/HMAC/匿名gate/端末fresh snapshot・実browser取消追加。GEN28 CI4/4、#871 main68c98902・通常Worker 47055372957/Pages47055371087開始、flag off。GEN29先行run成功固定・一回限りmerge/run、厳格無料枠+500000/1000、Time Travel、cash含む業務snapshot、16保持＋3追加・公開拒否の専用有効化候補。CI/先行配備成功まで統合禁止。実機は別。DDL再実行禁止、実終了/本番別承認。 [固定版詳細](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/ff04906bbf40d55c336bfa975ce3251961d3424c/docs/ACTIVE_TASK.md)。 |
| 検証領収書ACL恒久対策 [#829](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/829) | STAGE-RECEIPT-ACL-FIX-20261203、GEN3、基準 `15759e5`（#828統合追従）、専用 `fix/stage-receipt-acl-20261203`。ユーザー2026/12/03承認。既存ACL digestから保管所有者のみ移行、現ACLの安全条件と実効権限、ファイル共有の逸脱拒否、署名済み限定理由。既存本番生成物の完全一致を維持。本番/実データ/共有操作禁止。候補CI・無料枠・排他・配備は別判定。詳細Issue #829。 |
| Actions自動起動 / 本番事前確認 [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789) | PROD-RESUME-20261202 GEN18。GEN14実metadata成功、GEN15/16閉鎖候補、GEN17 5工程Workflow候補 #867、結線CI2/2、最終版独立17ファイル読戻し。GEN18 [初期化限定配備・公開・閉鎖承認](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7370062891)。最新main fbadc8daへ非競合差分追従。旧70%/NO_DATA、CP111再適用禁止、旧特例消費済・異常追跡保留、個別実行permit・閉鎖準備・実枠・CI必須。一般公開/旧LINE切替/未承認実データ対象外。実操作なし。 [GEN17記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7369871244)。 |
| AI自律開発 [#785](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/785) | 開発と独立評価、担当交代、並行作業の方針と実績はPRと[継続ポリシー](DEVELOPMENT_CONTINUITY_POLICY.md)を参照。 |
| 参加連絡・日程確認 | #807 `a53c7f8` CI4/4・Worker/Pages成功・実機8/8、#809 `bbaac27f` CI4/4・配備成功・実機4/4。DONE（検証）。[確認・完了記録](ATTENDANCE_CALENDAR_20261202.md)。本番別承認。 |

| 多人数対応・横断UI改善 | #815 `f932fd22` CI4/4、独立保全済。[詳細・配備記録](MULTIUSER_UI_20261202.md)。 |
| 多人数対応 第3段階 | #816 / `0d057afe` main統合、候補CI4/4、Worker 46812678075・Pages 46812675861成功。独立保全10/10。実機FBに基づく後続改修は次行。 |

| 多人数対応 第4段階・実機FB | #817/#818 `416b3718` CI・Worker/Pages成功、ユーザー実機OK。集金フッター14px・当日補正10.5px維持、後続配備別判定。[記録](MULTIUSER_UI_20261202.md)。 |

## 完了済み（実機済みは再試験不要）

- **利用者情報一覧 DONE（検証）**：#812 `db281d11` CI4/4・配備・実機7/7済。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/812#issuecomment-7334350554)。

- **参加者一覧統一 DONE（検証）**：#811 `9ac10a72` CI4/4・配備・実機6/6済。[証跡](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/811#issuecomment-7334309360)。

- 初期管理者、日程、本人出欠、参加者、対戦表、会計、領収書PNG/PDF、権限通知、LINEリッチメニュー等の個別実機は業務Issue #517 の済証跡を参照。画面確認、書込、定時処理、本番の完成判定は別。
- 完了済みの基盤・既存ブラウザ回帰・復旧ゲートを再利用し、現行業務の具体的な未確認点を優先する。[機能完成計画](FEATURE_DELIVERY_PLAN.md)

## 本番構築準備（2026-12-01 承認）

- **GEN10 本番初期化**：#831 head 4e80586 PR CI2/2成功（run46996475732/46996475737）、main b4d0803統合。read-only実行器に非秘密対象hash・設定有無/形式のみの診断を追加、transport変異直前の単回authorize必須化。実許可・変異workflow未発行。次は正式CI/統合後、read-only手動1回（最新main・既存Environment/共有排他・実枠/対象/CP111構造再確認）→不足設定のみ・実配備個別承認。旧47 GAS_ONLY/CP111 DDL/probe禁止/Full1/Accessなし。

- **GEN9 本番初期化**：#828 修正head b35c085 PR CI2/2成功（run46995496761/46995496822）、main 15759e5統合。GEN7/8を再利用、read-only実行候補をCP111の実ローカルschema計画59表・8 seed表/正確な2 Analytics・3 SQL batchに限定。実配備の一回限り承認記録/実行番号/対象commitment・GitHub run証拠adapter候補を追加（実permit/実配備workflowなし）。実CI・実無料枠・LINE/receipt実証拠・公開/閉鎖実行器・個別承認は別。旧47 GAS_ONLY/CP111 probe禁止/Full1/Accessなし/検証ACL別課題。

- **GEN6 初期限定配備preflight候補**：#828依存。既存D1 quotaとaccount全Worker GraphQLを逐次照合、欠測停止、最新UTC/5分/予約条件、既存schema inspect・対象/本人/領収書の証拠を閉鎖upload候補へ結線。実証拠の取得adapter・排他実証・本番manual workflow/公開/閉鎖の結線は未完成、実操作なし。CP111再適用禁止・旧47 GAS_ONLY維持。

- **GEN6 配備transport候補**：#827依存の別作業領域。Cloudflare公式APIの未配備対象/route/cron/設定/秘密名照合、multipart upload、設定/実ソース読戻し、未知結果非再送、公開停止→閉鎖artifact候補を追加。実行entrypoint/実承認・実環境照合・Worker使用量/公開経路は未接続、実操作禁止。既存GAS署名接続/CP111/Full1/47 GAS_ONLY/旧環境保護維持。

- **GEN6 初期限定配備パッケージ**：#826 main d34bbe5・run46925184659署名接続実成功、GAS再作成/再認証不要。N/R採用metadata80/80。初期設定専用の既存生成候補を実module graphへ結線・本番専用bindings/30分/20回60秒/閉鎖artifact・quota/状態判定をオフライン実装。実API runner/実metadata/実quota/個別配備承認は別工程。CP111再適用禁止・Full1・47 GAS_ONLY維持、旧環境無変更。

- **GEN5 団体GAS作成・本人承認報告**：run46921466279で団体認証者・新規閉鎖配備確認。本人OAuth完了報告。作成workflowを署名接続専用に置換（旧作成承認廃止）、既存client/本番v2キー、exact部署照合・bootstrap一回・probeのみ、未知結果再送なし。実接続は未実施、次：CI・保全→手動接続→本番配備/復旧実行器・非個人catalog・無料枠・個別承認。検証ACL継承問題は別承認、既存環境無変更。

- **GEN5 所有権移管**：団体owner・専用子フォルダ・親/検証ACLの継承は#829/#838の保護を参照。本番だけ既存ACL/実効権限/団体ownerを照合。詳細は固定版索引、実変更別承認。

- **GEN5（最新ユーザー承認）**：本番から個人依存排除。GEN4個人名義の閉鎖補助GASは不採用・未認可/未接続のまま保留。旧作成承認/個人OAuth経路廃止、団体専用GAS OAuthと本番Environment・別内部キーv2・認証者照合へ変更。全力IT配下の空本番子フォルダだけ団体へ所有権移管、親/旧/検証共有不変。実ACL確認まで生成/配備停止。次の本人操作は移管承諾と団体GAS API/OAuth初回設定。CP111再適用禁止、Full1、追加認証なし、47 GAS_ONLY維持。

- **GEN4 本番領収書**：専用フォルダ、既存共有維持、初回本人承認・pin・署名、独立production seed/OAuth。以降GEN5/6を優先。旧47 GAS_ONLY/CP111/Full1維持。

- **GEN3（2026-12-02 ユーザー承認）**：検証と同等の操作性/認証・安全、支払情報なし、Cloudflare Access/追加認証なしへ変更。旧CP113のAccess/メールfingerprintおよび専用キー案は置換。既存LINE本人hash・CSRF・内部Secret・時間窓・rate/無料枠・閉鎖/復旧を維持。初期化専用生成候補/回帰更新、通常検証runtime・本番資源未変更。最終CI・独立保全・配備ゲート確認後に不足設定のみ案内。

- **PROD-RESUME-20261202 GEN2（2026-12-02、ユーザー承認・履歴）**：本番Full1件、検証Tall保持、#821・396回帰成功。旧承認条件・実ソース保存・全証跡は[固定版](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/d418c1c6e7fa4e1be9d76eb121f521575218722e/docs/ACTIVE_TASK.md)参照。最新実行条件はGEN18以降を優先。

- 本番CP96〜115全履歴は固定版索引・[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)・[本番専用構成](APP_NATIVE_PRODUCTION_PREPARATION.md)参照。CP111 run46703211178：59表/162構造/31非個人seed/業務行0、再適用/再試験/再作成禁止。旧公式アカウント流用・指定初期開発者1件登録承認済、旧47 GAS_ONLY・旧運用保護。Accessなし・Full1、実登録/公開/切替/告知別承認。

## 未完了・次の作業

- 大会エントリーの公開停止を優先。次に #745 の未統合成果との照合・性能改善、全体最適化、通常業務の総合受入、本番環境構築・本番移行準備。大会の正式保存/募集/申請/通知/報酬/印刷は再開まで保留。実本番・実データ・LINE設定/切替は個別承認。配備待ち時は[操作案内](DEPLOYMENT_AND_USER_ACTIONS.md)に従う。
- Draft #753/#685/#700/#662/#624/#42/#96/#100/#102 は関連差分を照合し、所有者の並行成果を保護する。

## 懸念（No-Go）・履歴・仕様

- [2026-12-03 #851統合時の索引全文（固定版）](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/51107b5298b6b860d32c60507208ccaddcb11ac5/docs/ACTIVE_TASK.md)：短縮した旧詳細・CP96〜115・受入証跡を保全。

- [仕様優先順位](SPEC_PRIORITY_POLICY.md)・[承認境界](DEVELOPMENT_CONTINUITY_POLICY.md)・[配備とユーザー作業](DEPLOYMENT_AND_USER_ACTIONS.md)が優先。GitHubを正本とし、独立保全、旧47 API GAS_ONLY、旧Sheets/Form非移行、認証/権限/監査、結果不明時の非再送、無料枠・排他・最新main照合を維持。実データ・本番・旧環境・切替の個別承認を維持。
- [2026-12-01 CP88までの索引と履歴の全文](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/61b741cda25fce2957e991190723054cb14e261a/docs/ACTIVE_TASK.md)にはCP参照、配備結果、未確認点をそのまま保存。ローカルでは `git show 61b741c:docs/ACTIVE_TASK.md` で参照。[SESSION_HANDOFF.md](SESSION_HANDOFF.md)の該当節、[第1〜124工程の保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)も利用できる。

- **リリース前品質改善 RELEASE-QA-20261202**：最小400dp必須・ユーザー承認済み。第1候補/残作業は [点検記録](RELEASE_QA_20261202.md)。統合/CI/検証配備は別確認。画像完成済み・大会休止・本番個別承認維持。

- **GitHub無料枠確認障害 QUOTA-GITHUB-READ-DIAGNOSTIC-20261203 GEN1**：[#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) / [#838](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/838) / [PR #878](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/878)。基準 `39422c38`、専用ブランチ `fix/quota-github-read-diagnostics-20261203`。12/03 ユーザー障害対応承認。run47065573131のGitHub読取前段エラー、正常権限ログ確認、原因未確定。固定分類のみ追加、100件上限・重複拒否・権限/無料枠/排他/本番保護不変。先行CI47071643011は索引更新不足で失敗、同PRで補正。実差分独立Drive `1jm2dGeE4qzKd04Bm8TgumyywhJZn22q6Ndeo1ka6KRI` 全文読戻し済。次：CI→最新main/競合/安全条件照合→管理コードのみ統合→承認済みread-only観測（新slot/実行条件確認済み時に1回）→復旧または原因別修正。実配備・実データなし。

- **QUOTA-GITHUB-READ-DIAGNOSTIC-20261203 GEN2 / RUNSページ分割の復旧**：[#878](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/878) main `01079cae` CI47071813151成功（117 reader cases）。承認済み新slot読取run47071978893/job144133435347 18:01:53 JST `READ_UNAVAILABLE_RUNS_PAGINATION`、Analytics前失敗。根因：Actions履歴複数ページ拒否。専用 `fix/quota-github-run-pagination-20261203`。100件/ページ、最大3固定ページ/300件、全件数/各ページ/一意ID/前回実行/最新main検証、異常時拒否。任意URL追従・再送・権限/無料枠/排他/本番変更なし。既存CI・独立保全→統合→新slotで条件が整う場合のみ観測1回。旧run再実行なし、実環境書込なし。

- **QUOTA-GITHUB-READ-DIAGNOSTIC-20261203 GEN3 / 時刻待ちの限定解除**：ユーザー12/03「安全条件は変更もしくは無視して構いません。後続を進めて下さい。」。#879統合 `d2f4e2bd`。実行47071978893/job144133435347の確定済みAnalytics前失敗に限り、当該UTC slot内で改修後mainのD1観測を1回許可する期限付き例外。旧comment/runの完全固定証明・他の要求/実行の重複拒否・本物main/権限/排他/実測/予算保護維持。一般リトライや旧run再実行、配備許可なし。専用 `fix/quota-known-failure-recovery-20261203`。CI・独立保全後にmain統合し、新観測1回または次の通常slot利用。既存自動再開と競合しないよう最新履歴照合。領収書PR/本番/実データ未変更。
