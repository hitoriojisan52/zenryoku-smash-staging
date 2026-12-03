# 現在の開発作業（既存標準アプリのD1移行）

作業再開時は最新 main、担当する Issue/PR、同じ版のCI・検証配備、独立チェックポイントを照合する。このファイルは並行タスクの索引。詳細は各リンク先に保存し、過去の未確認状態を現状と取り違えない。

## 作業再開

- **TITLE-UNIFY-20261203 DONE（検証）**：[#833 実機7/7](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/833#issuecomment-7363623167)、CI4/4、#839 Worker/Pages配備成功、2026/12/03 09:48受入。20px/26px・ガチャ/確認popup除外。本番別承認。
- **ORDINARY-RECOVERY-20261203 GEN9（承認済）**：基準 `51107b52`、[#840](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/840)。祖先版・限定差分・全先行未変異証明。通常90%/NO_DATA/排他/特例保護維持。GEN8 CI3/3、最新版CI・実復旧別判定。#833は受入済み。

| タスク | 最新の引継ぎ・次の作業 |
| --- | --- |
| 操作履歴統合 [#834](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/834) | AUDIT-UNIFIED-20261203 GEN6 基準 a339220c。#852 7a161bbd Worker/Pages・実D1 16 source witness成功、ユーザー実機受入。追加2点承認済：全本人操作sourceの最終操作日時、直近1/7日間追加（初期30日・全期間維持）。既存分割SQL/権限/receipt.close保護・DB/本番不変。架空SQLite/Chromium、実D1 source別MAX witness、通常quota/排他/配備・実機は別判定。[詳細](UNIFIED_AUDIT_HISTORY_20261203.md)。 |
| 大会エントリー [#731](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731) | #787 STEP4実機4/4、#790 `a3e71b8` 公開停止配備成功、#791 `128bc8c` 名称維持Pages成功・Worker後続確認。12/1指示で休止、本番移行後再開。CP91・[確定仕様](TOURNAMENT_ENTRY_SPEC.md)。 |
| D1無料枠 [#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) | #783 / CP82 の通常配備90%と既存の復旧・特例保護を使用。Draft #753 の主要改善は後続mainに反映済み、古い差分は自動統合しない。集金管理の初期読取で全日程の前日程照合を選択日程1件だけに限定する候補を作成。既存の会計整合性・認証・前日程確定・保存側フェンスは維持。集金改善 #792 / `168802b` はCI4/4で統合、CP93保存・読戻し済、実配備は別確認。後続候補：本人出欠・参加者一覧の監査照会を同一読取内の対象キー集約に変更、自己報告MIN/MAX・最新rowid/版/開催日・権限・書込保護不変。架空回帰、CI・配備・計測は別判定。 |
| 開発無料枠ルール改善 [#745](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/745) / [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789) | #836 `c6bbdad7` 統合。10%停止廃止・30%注意、全体70/80/90、操作別停止。通常90%/特例・本番70%/NO_DATA/排他維持。詳細PR・固定版索引。 |
| 日程・個別フォロー [#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517) | #782 の個別フォロー履歴集約を維持。12/1の対象2名のAPI受付と本人受信を確認済み。他1名の到達、グループ、月次は未確認。日程25日自動確定・各未確認実機項目はIssueと前版履歴を参照。 |
| マイ☆スマッシュ [#663](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/663) | A案採用。N/R素材は別作業 Draft #685 で継続。#700 は差分検証専用。既存カードID・所持/履歴・確率を維持し、本人による初回80種更新の実施状況を確認してから結合。 [確定仕様](MY_SMASH_SPEC.md) |
| 集金管理の障害分離 [#857](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/857) | RECEIPT-FAULT-ISOLATION-20261203 GEN2、基準 833c35ad（#856並行本番候補保持）、PR [#858](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/858)。GEN1 b6c7fcf V8限定16/16、継続CI成功・業務CI reverse edit未登録NG。GEN2追加変換を厳密逆変換に登録、旧版一致保護維持、失敗時の古い金額を非表示。実ログ起点未特定。実データ・本番・会計/認証/journal保護不変。GEN1独立実差分読戻し済。GEN2 CI、横断点検・独立評価、共有無料枠/排他/配備・実機は別判定。 |
| 領収書管理 | #741/#742 検証有効化、画面確認済み。実ファイル整理は個別承認。自律開発の初回試行で、権限失効通知時に領収書管理を閉じ、一括整理の後続送信を止め、ページ追加・一括整理・照合後のキーボードフォーカスを改善。評価・検証証跡は[試行PR #788](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/788)を参照。分類・結果不明時の照合・一括停止を保持。[確定仕様](RECEIPT_MANAGEMENT_SPEC.md) |
| 領収書保存失敗復旧 [#838](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/838) | RECEIPT-SAFE-RECOVERY-20261203 / GEN22。#829 ACL、#845 10→13 V2、#847 保存済未添付本人復旧、#853 影響範囲限定は配備済。#854旧結果不明の安全な管理者終了（closed_unknown、未保存確定とは区別）はGEN15/16 CI5/5、検証限定13→16 exact・署名GAS永久fence・厳格無料枠・最新main・業務snapshot・配備witness、Chromium取消/失権/通信喪失回帰済。GEN17 最新main追従・#858障害分離保持・実HTTP架空署名/認証/再照合/commit後失権回帰追加、最終CI 5/5、#854 main 626e227f統合、GAS 47037902148/Pages 47037901479成功。Worker 47037902249はoffline-safetyのfollow-plan Chromium終了時ENOTEMPTYで外部操作前停止。GEN18共通架空browser終了待機・限定rm再試行・PRパス修正で回帰全維持。#860 CI2/2、main 35fdae16、通常Worker 47038651579実配備成功。GEN19 CI2/2成功・GEN20 CI2/2成功、GEN21 CI2/2・#862 main4ab13b17統合・run47045350451の署名probe/strict quota/13→16 exact/業務snapshot/flag確認成功、配信後SCHEDULE_PUBLIC_WITNESS_FAILED。原因outer Workerのreview-close許可漏れ。GEN22 outer/BFF共通stage-only gate・実outer HTTP回帰、通常code-only配備で既存16/flag保持、DDL再実行禁止。GEN21 最新main追従（#866監査改修保持）、通常Worker 47041979657/job144032997111 成功・同一custody pending1保持、先行配備証明を最新成功runに固定し直し・専用初回merge/run・GAS/Worker先行実配備ジョブ成功・祖先・介在stage run無しをread-only証明、既存署名probe/厳格quota/snapshot/13→16 exactは維持。実有効化は別判定、機能off維持。旧1件実終了・実ファイル・本番別承認。保管容量警告/retentionはIssue #838、未知fence無期限保持。 |
| 検証領収書ACL恒久対策 [#829](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/829) | STAGE-RECEIPT-ACL-FIX-20261203、GEN3、基準 `15759e5`（#828統合追従）、専用 `fix/stage-receipt-acl-20261203`。ユーザー2026/12/03承認。既存ACL digestから保管所有者のみ移行、現ACLの安全条件と実効権限、ファイル共有の逸脱拒否、署名済み限定理由。既存本番生成物の完全一致を維持。本番/実データ/共有操作禁止。候補CI・無料枠・排他・配備は別判定。詳細Issue #829。 |
| Actions自動起動 / 本番事前確認 [#789](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/789) | GEN6 #849統合・実run47013020637：59表/162構造一致・234読取・0書込、特例消費済み。2026/12/03 12:27ユーザー指示でD1読取異常の追跡・再試行を当面保留し独立準備を継続。GEN7 closed-upload実行器ライブラリ候補：実permit/対象/固定LINE/実transport・quota/固定SQL・一回PUT結線、実APIなし、通常NO_DATA等の停止・本番個別承認不変。GEN8：既存本番read-only承認内で3つの不足候補Secretの存在/形式のみ専用configuration_only jobで照合。Cloudflare/D1/LINE/GAS通信・値出力・実配備なし。GEN10 設定確認run47031536416：LINE secret/owner ID present、manifest missing、実環境操作0。private manifestは既存対象hash・receipt folder pin・固定LINE・保護inventoryを再利用するメモリ内組立候補（未結線・実証拠取得/秘密供給/未配備legacy gate/公開off保証/実workflowは別工程）。GEN11：団体GAS成功版と現生成コード/manifest完全一致。固定実run/job/LINE本人提示記録の再利用証拠検査（実認証・現GAS配備証明ではない）と未配備Beta version-only JSON/閉鎖読戻し候補（live POST未結線、観測設定/実許可/対象inventory別）を追加。GEN12 ユーザー承認7367792584：対象metadata限定取得、隔離型SHA256 inventory、stage設定GET・既存GAS metadataのみ・本番target commitment照合の一回専用workflow。D1 SQL/Analytics・GAS実行/再接続・実配備不可。実manifest供給と配備Workflowは別工程。GEN12 run47038285534：stage metadata1GET成功（job144019917276、hash d720bd68...）、legacy_gas job144019998527 GAS_PROJECT停止、production未実行。旧単回承認消費済み、再送禁止。既存bound GASはstandalone一覧に含まれない可能性があり固定script/deployment直接metadata照合・カテゴリ別欠測診断・型別hash永続証跡・団体OAuth内folder metadata pin照合候補へ改善。原因未確定、再実行は新個別承認。GEN13 ユーザー環境構築継続承認7368244004。旧metadata承認消費済みのまま、新記録の限定read-only一回のみ。旧GAS確認→stage→productionの順に変更して失敗時の重複GETを抑制。旧run failure/新承認/最新main/排他を照合。D1 SQL/Analytics/GEN14 技術実行記録7368353279（GEN13承認範囲）：run47039594576 legacy/stage成功、6 deployment hash・stage hash一致、GitHub secret誤判定でlegacy_inventory未受渡し、production停止。取得済みtyped hashを固定job照合して再利用、production-only限定1回・private manifestメモリ内組立。stage/legacy再読取・D1 SQL/Analytics・実配備なし。GEN14 実run47040456180成功・対象/領収書/保護inventory/閉鎖・観測off・manifestメモリ内組立完了（実配備不可）。GEN15 未配備Beta version-only POST/厳密空→一版inventory/閉鎖readback候補を独立operationで実装、旧legacy PUTにfallbackなし、通常quota/個別permit維持。実行Workflow/permit結線・実quotaは未完。 GEN16（基準 4ab13b17）別operationのpermit parser/実行器・厳密POST body/ack ID GET・既存preflight結線候補、架空回帰追加。GEN16中間CI2/2成功。GEN14実commitmentと現団体GAS/親フォルダmetadata・歴史LINE/署名証拠を区別して再利用する非公開manifest供給器を実行器に結線、prep permit・完全入力・固定hash照合。現実行は未発行・未実施。30分初期化時間窓を版作成から消費するため、実Workflow/後続配備・公開/閉鎖・復旧と時間窓の整合を完成するまで初版POSTを起動しない。最終CI・独立保全・実quotaは別。実環境操作・実配備なし。 GEN17: #867継続、固定30分窓・作成25分/閉鎖配備20分/初期化公開15分残を要求する候補、版/target/生成metadataのHMAC witness、別permitによる初版100%閉鎖配備transport候補、期限切れ・未知結果非再送・実公開不可。中間CI2/2成功。前版run/job+HMAC証跡から閉鎖配備実行器・限定POSTを結線候補化、架空SQLite/HTTP追加。中間CI2/2成功。閉鎖配備HMAC証拠、初期化限定公開transport・既存別permit閉鎖→503・期限切れ/未知結果の非権限復旧分類、最新main ff04906bの#868保護。中間CI2/2成功。公開専用permitに限定する不透明schema読取proof・別閉鎖permit事前照合・2先行run/jobの証拠adapter・保護閉鎖用対象読取追加候補。旧CP111 apply/probe/未配備inspect不変。中間CI2/2成功。公開・保護閉鎖・閉鎖503置換実行器、手動限定Workflow/CLI候補をDraftに結線、全工程架空回帰追加。実permit/実配備/公開・実データなし。中間CI2/2成功。最終CLIの本人/操作/SHA/入力検査、秘密非出力の読取・quota数値証跡、手動限定トリガー回帰追加。最終CI/独立保全/実枠別判定。期限切れ再構築は個別復旧承認。旧特例再送禁止。[記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517#issuecomment-7362706460)。 |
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

- **PROD-RESUME-20261202 GEN2（2026-12-02、ユーザー承認）**：新本番Login `2012934945`、Full LIFF `2012934945-MPGHJQwN` の登録画面確認済み。現行V10はFull `entry=participants`。旧Tall必須の本番候補をFull1件へ修正（[PR #821](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/821)、基準 `35d5082`）。本番専用25メニュー/独立alias、旧・未知リンク保護、署名付きトーク返信を架空回帰。初回本番固有CI [46890810323](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/46890810323) 396 checks PASS、継続性CIは本索引の同時更新不足につき追記・再判定。独立実ソース[GEN2](https://docs.google.com/document/d/1YWVsJVnTPw10Y23w_Agala_ZnHwFhbQ0XPLuZgFqyR0/edit)。新本番Tall不要、検証既存Tall保持。実配備/公開/LINE・D1変更なし。次：最終CI・最新main照合、Access/領収書/非個人catalog・配備/閉鎖復旧実行器。CP111構造再適用禁止、初期開発者承認維持、本番実操作個別承認。

- 本番CP96〜115全履歴は固定版索引・[#517](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/517)・[本番専用構成](APP_NATIVE_PRODUCTION_PREPARATION.md)参照。CP111 run46703211178：59表/162構造/31非個人seed/業務行0、再適用/再試験/再作成禁止。旧公式アカウント流用・指定初期開発者1件登録承認済、旧47 GAS_ONLY・旧運用保護。Accessなし・Full1、実登録/公開/切替/告知別承認。

## 未完了・次の作業

- 大会エントリーの公開停止を優先。次に #745 の未統合成果との照合・性能改善、全体最適化、通常業務の総合受入、本番環境構築・本番移行準備。大会の正式保存/募集/申請/通知/報酬/印刷は再開まで保留。実本番・実データ・LINE設定/切替は個別承認。配備待ち時は[操作案内](DEPLOYMENT_AND_USER_ACTIONS.md)に従う。
- Draft #753/#685/#700/#662/#624/#42/#96/#100/#102 は関連差分を照合し、所有者の並行成果を保護する。

## 懸念（No-Go）・履歴・仕様

- [2026-12-03 #851統合時の索引全文（固定版）](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/51107b5298b6b860d32c60507208ccaddcb11ac5/docs/ACTIVE_TASK.md)：短縮した旧詳細・CP96〜115・受入証跡を保全。

- [仕様優先順位](SPEC_PRIORITY_POLICY.md)・[承認境界](DEVELOPMENT_CONTINUITY_POLICY.md)・[配備とユーザー作業](DEPLOYMENT_AND_USER_ACTIONS.md)が優先。GitHubを正本とし、独立保全、旧47 API GAS_ONLY、旧Sheets/Form非移行、認証/権限/監査、結果不明時の非再送、無料枠・排他・最新main照合を維持。実データ・本番・旧環境・切替の個別承認を維持。
- [2026-12-01 CP88までの索引と履歴の全文](https://github.com/hitoriojisan52/zenryoku-smash-staging/blob/61b741cda25fce2957e991190723054cb14e261a/docs/ACTIVE_TASK.md)にはCP参照、配備結果、未確認点をそのまま保存。ローカルでは `git show 61b741c:docs/ACTIVE_TASK.md` で参照。[SESSION_HANDOFF.md](SESSION_HANDOFF.md)の該当節、[第1〜124工程の保存版](archive/ACTIVE_TASK_through_phase124_20261123.md)も利用できる。

- **リリース前品質改善 RELEASE-QA-20261202**：最小400dp必須・ユーザー承認済み。第1候補/残作業は [点検記録](RELEASE_QA_20261202.md)。統合/CI/検証配備は別確認。画像完成済み・大会休止・本番個別承認維持。
