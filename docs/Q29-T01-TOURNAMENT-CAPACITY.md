# Q29 T01 / #731 大会資料容量倍増（ドラフト候補）
起点：main 8f0e26d54e0441a13883c9546d38ada837f965d9、実稼働 V32（アプリ実体 8fb832ea73510d73788f62fc028f142928381cd1）。#731 comment 8215941945 / Q29 Tournament report。12/30 18:26 JST 正式実装・架空試験・ドラフトPR・必要CI承認。main統合、検証配備、実DB操作、本番配備は禁止。Q29 S01/A01完了成果は変更しない。

## 改修内容
- PDF 1,048,576 → 2,097,152 bytes / canonical Base64 2,796,204文字。Excel原本・提出用XLSXまたは分割ZIP合計は各524,288→1,048,576 bytes / 1,398,104文字。追加・差替えの合計1,572,864→3,145,728 bytes。6件・版数上限・既存ZIP/CRC/外部リンク/展開上限維持。現行PDF公開UIのまま、旧Excel管理UI復活なし。
- 新旧読取り互換。新規保存は別の版メタデータ＋分割行。旧行/参照/提出履歴/操作記録は不変。新旧版を統一して公開マニフェスト、削除時関連基準、版上限、提出/訂正を保つ。
- 分割方式：当初第一候補の直接BLOBはD1 APIがJSの数値配列へ変換する。2MiBのArray.from中央値165.157ms、hex転送も実験的native codecでtoHex 8.789ms / fromHex（hex化込み）13.286ms、既定Nodeではnative hex未提供。無料Worker CPU余裕を優先し、既存Base64の分割（代替D）を採用。生データ262,143B、Base64 349,524文字/片（3の倍数で中間paddingなし）。2MiB PDF最大9片、1MiB XLSX最大5片。3MiBの1操作は最大18片。2MiB文字分割＋連結ローカル中央値1.474ms。BLOB比の容量増約33%を伴うため、実DB容量・既存上限・無料枠確認は後続の別承認前提。D1上限は2MB/値・行、50MB/結果（公式 https://developers.cloudflare.com/d1/platform/limits/ ）、D1 BLOBの配列変換 https://developers.cloudflare.com/d1/worker-api/ 。環境上の実測であり、本番Worker CPU・D1消費量・実機速度は未測定。
- 上限判定は復号サイズ、総量も実サイズ。既存1操作IDとハッシュを維持、分割版・全片・操作記録を同一batch、長さ・個数・版の連続性を検証。読取時のみ連結・正規形式とSHA-256照合。不足/改ざん/部分定義は停止。管理者専用資料は公開されない。公開PDFもマニフェストの版・サイズ・内容ハッシュを同時照合。
- 互換段階は旧上限のまま、DBの名前空間が完全一致する場合のみ新上限をUI/APIに公開。既知正確定義は28件。部分/異なる定義を許容しない。旧書込をトリガーで遮断。同時操作のスキーマ状態フェンスを各batchで照合。認証/権限/監査/会計/LINE条件変更なし。大会API受信サイズ4,600,000B、資料保存2,900,000Bのみ変更し実受信UTF-8判定は既存処理。
- 旧版への単純切戻し不可。互換版を先に稼働させ、旧Workerの書込排除と排他確認後、別承認の単回移行で完全一致の追加定義を適用。検証DBで旧/新の復元点・全行ハッシュ・関連版・参照整合を検証し本番固有の経路を設計する。現行一般配備チェックは旧正確なschemaを期待する。移行後に一般配備を許すには既存厳密検証/本番カタログに明示的な容量版オーバーレイを接続し、評価・承認する。今回migration SQLは候補であり、実行Workflow・権限を追加しない。

## 架空試験
- ローカル合格：check-tournament-entry-native.cjs、check-entry-registration-save.cjs（新テストも呼出）、check-tournament-entry-routes.cjs、check-tournament-entry-documents.mjs、check-tournament-entry-deployment.cjs、check-app-native-build-assets.cjs、check-app-native-production-normal.cjs。
- 新テスト check-tournament-entry-capacity.cjs：実ハンドラ・架空SQLite、旧資料/原本/コピー/提出履歴と新形式の混在、旧操作再照会、2MiB±1 / 1MiB±1 / 合計3MiB +1、権限/公開版保護、書込途中失敗全体ロールバック、応答消失再照会、版リンク、提出/訂正履歴、旧書込封止、参照整合、架空バックアップ、破損片・欠損片・部分定義の読取拒否。旧資料テーブル行一致。
- 既存ブラウザ試験 check-simple-entry-wizard.py に容量版の境界と320/360/390幅の切替オプション追加。実行未完：ローカルChromium実行ファイル欠落、正規Playwrightダウンロード403（中止）、別の既存クラウドブラウザからローカル試験サーバー接続不可。未確認を合格扱いにしない。検証配備までに独立評価、実行可能なブラウザ試験経路・実Worker上限近傍確認を行う。
- 実DB・LINE操作・検証・本番配備なし。既存CIをドラフトPRから実行。独立レビュー・ドラフト解除・統合・移行は別承認。


## 19:15 JST 承認の独立レビューと是正
- 評価対象固定HEAD 754ad1ee577c15ea1369cfe7b81126fcb07d4b93 / CI5/5。独立評価 P0=0、P1=1、P2=1。実ハンドラ、旧データ・権限・原子性・正規Base64・旧writer封止、索引/metadata読取りを独立確認。実配備なし。
- P1：種別版数上限だけでは最大500MiB raw、Base64約699MBとなりFree D1 500MBを超える。旧版の理論総容量250MiB raw（最大約349.5MB Base64＋DB overhead。既存の全体上限を実質維持）を資料合計に適用。旧版全保存履歴・新容量版・非公開/削除済み公開参照も含む。新規分のみ事前表示と同一batchのSQL triggerで拒否、既存行を変更/削除しない。保存前判定は表示目的、同時保存の最終安全はtrigger。残り約150MBは業務データ等の余白であり将来保証ではない。実容量・総Free DB容量・日次利用見込みは別承認で確認。個別2/1MiB・操作3MiBは維持。
- P2：明示capacity witnessのみ片番号の範囲・個数・長さ・中間padding、容量合計、最新公開manifestと実版/ハッシュ/長さを照合。個別ファイルの復号・正規Base64・逐次SHA256を検証する純粋関数を追加（データ出力なし）。後続の別承認移行経路は一件ずつ旧新資料・全行ハッシュ、版リンク・提出履歴・復旧点、実容量を前後照合して既存厳密overlayに接続すること。今回は実行経路・普通配備判定を変更しない。
- 既存実ハンドラ試験、資料総量250MiB-1/一致/+1と競合・全体ロールバック（metadata専用架空fixture）、個別ハッシュ/破損・欠損・manifest witnessの試験合格。既存のChrome/CDP fixtureを再利用して320/360/390pxの実UI・2MiB/3MiB境界試験を既存CIに追加、CI結果は未確認。Chromiumの新規DL不要。
- 独立評価の架空Node CPU 2MiB guidanceBytes単体中央値10.51ms（native flag、実Workerではない）。Workers Free HTTP CPU 10ms（https://developers.cloudflare.com/workers/platform/limits/）。2MiB PDF往復、3MiB/6件、1MiB XLSX/分割ZIP、同時負荷の正規実Worker架空試験を別承認で行い、有効化前に合格を必須化する。上限近傍で安定動作を確認できなければ高速化/送受信設計を改めて比較、無料枠緩和禁止。実環境は旧上限のまま。

## 20:04 JST 修正版評価 / 20:14 JST 次工程承認
- #1282 固定HEAD `4df3648024a4be959ab3728861ff63c0fccdda6c` 独立評価 P0/P1/P2=0、CI 5/5、[記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8218887583)。変更前評価の再実施不要。
- POは検証用移行・復旧・負荷試験経路の実装・架空試験・CI・独立レビュー1回を承認。実環境実行、main統合、実DB移行、配備、LINE実通信は未承認。
- `q29-stage-entry-capacity-{install,inspect}.yml` は既存stage Environment・共通排他・main/owner/初回・同一SHAで1回・正確な先行stage run/Worker version/deployment・30分有効未編集Issue #731 owner comment を必須。push/PRで実DBは操作不可。実行前のDB名/UUID/容量400MB以下・検証アンカー・既存Q29会計認証/稼働revision・entry bindings・無料枠余力（500k読/10k書を70%条件内で確保）・同一復元bookmark2回・直前再確認。既存schema完全一致、対象メタデータ/提出・操作・layout・日程・関連行を同一batch前後で exact JSON（最大 80KB/guard、既存D1上限、総量4MiB以下）照合。旧全資料の正規Base64・個別SHA256を前後で検証し、既存のファイル本体を更新/複製しない。新28定義のみ追加、旧/新ファイルは一件ずつメモリ内処理。規定外容量・不一致・履歴変動・API結果不明は停止し、再送なし。復旧inspectは別permitの読取のみ、完全旧/完全容量版を分類、部分定義/破損/不整合は停止。旧Workerへの切戻しやTime Travel実復元は自動実行しない。
- stage通常配備には既存entry namespaceの完全一致 current/capacity のみ受理するoverlayを追加。旧legacy upgrade専用判定は変更なし。本番配備判定は旧仕様のまま。D1物理容量 API: https://developers.cloudflare.com/api/d1/methods/get/ 。実DB値はログ・artifactに出さない。
- 負荷試験の固定架空ファイル、実API処理順、結果・ハッシュ・同時操作・単回実行・誤操作拒否の証跡検証（`scripts/t01-stage-load-evidence.cjs`）。PDF 2MiB実ファイル、6件合計3MiB、XLSX/分割ZIP各1MiB、+1・既存版競合。既存の簡易登録で架空大会を閉状態で作成し、会員向けPDFを検証する1件のみ隔離環境内で募集開始し公開する。splitは別の架空layoutと2件の架空申込・正規snapshotを前提。試験は実ハンドラと架空SQLiteで実行済。負荷試験runnerは固定の呼出し順だけを持ち、認証・実環境に対する既定の送信手段を持たない。実行には別承認の同一stageかつ隔離された認証済みtransport、架空IDの新規性、外部LINE接続不可、事前事後quota/既存行保全の独立証明が必要。現行共有stageでは編集後のメニュー同期/申込通知hookが存在するため、閉じた大会だからLINE実通信なしとはみなさない。既存環境の隔離条件を読み取りで立証できない場合、無断設定変更や実行をせず、対象限定の隔離方法を提案する。ファイル証跡以外の実行経路・隔離/実CPU取得は未検証。
- 実計測時はCloudflare既存リアルタイムtail（Workers Logsを有効化しない。https://developers.cloudflare.com/workers/observability/logs/real-time-logs/ 、 https://developers.cloudflare.com/workers/wrangler/commands/workers/ ）で各21件の正規リクエストに対応する固定version・route・HTTP status・ray・CPU/wallを一対一照合。rawログやtoken/body/個人情報の保存禁止。CPU <10ms、wall <=15秒、既知拒否/成功receipt・取得バイトSHA256・同時更新1成功1拒否、無課金/無料D1余力を全て満たすこと。集計P99のみ、CPU欠測、サンプリング、曖昧な相関、結果不明/再送は合格にしない。tailのCPU字段・相関・アカウント権限は実際の検証まで未確認。追加設定・有料機能を利用しない。実環境未操作のため実Worker合格とはしない。

## 20:33 JST 承認済み独立評価と是正
- HEAD `0e2a9b49ba892d1a3f22e746017522d6478ed92f` CI7/7、独立評価 P0=0 / P1=1 / P2=2（負荷runnerのみ）。移行・復旧経路の固定承認・原子性・個別資料照合・無料枠等に新規重大指摘なし。
- P1：各応答直後に共通validateCaseでCPU/wall、正規rayの一意性、役割、HTTP/業務code、receipt、読戻しSHAを照合。別内容の正規Base64、ray重複、役割・拒否code不一致で次の操作を送らない。最終照合も同じ判定を適用。架空試験では2件目異常時2件で終了。
- P2：競合の1成功/409は両応答終了後、版1・大会1件・receipt1件・添付1件と勝者hash/敗者なしを独立確認。真の同時競合では現行handlerの503 result_unknownを再現（両事前読取後、同一batch直前のbarrier）。これは自動再送・再読取なしで停止し、別承認の限定読取だけで一件成立/未確定を分類する。結果が整合しても503を通常成功/負荷合格に置き換えない。
- P2：公開PDF2MiBの会員権限 /tournament-entry/list public-document 経路を追加。公開前後の実ハンドラ架空試験および21件のrunner証跡試験が合格。会員・管理者セッションを個別に証明すること。普通stageで架空情報が公開され、メニュー同期・LINEが発生する可能性があるため、実行前の隔離・外部通信不可の実証は必須。共有stageの28定義適用は容量版を即有効化するため、先に実Worker最大負荷の隔離証明・試験に合格するまで共有stageの移行実行は承認依頼しない。隔離無し実行・既存認証回避・有料機能・実通知・暫定的な本番設定変更は行わない。

## 20:49 JST 是正差分評価・競合の停止境界是正
- HEAD `d64e640d3de155c88442082892813089b8fccd86` CI7/7、独立評価 P0=0/P1=0/P2=1。即時validatorと会員公開PDF2MiBは是正確認済。競合503が先に到達し遅れて勝者200が戻る場合、勝者の個別readbackが1回行われることを独立架空試験で再現した。
- race処理の前後を明確に分離。両応答の確定前はCPU/trace/状態等の即時判定のみで個別readback 0回。どちらか503/不明なら両応答後も自動読取・再送・後続処理0、固定架空ID/操作IDとstatusを限定証跡に停止。正常200/409の場合に両応答終了後のみ一回のraceReadbackで版1/大会1/receipt1/添付1、勝者hash・敗者なしを直接証明する。実行者に新たな再送や一般的な読取許可を与えない。
- 503→200 / 200→503 の順序を制御した両架空試験で個別readback0、集約readback0、finish0、21件以外dispatchなし。正常200/409は個別0、終了後集約1。既存実ハンドラ・移行試験合格。
- 実環境操作、設定変更、LINE通信、配備なし。残る実Workerの隔離・実認証経路・CPU負荷立証は次工程の別承認。既存共有stageの容量版を先に有効化しない。次の独立評価は負荷runner最終差分と隔離実行経路を安全な同一確認段階にまとめることを検討し重複評価を抑制する。

## 21:25 JST 隔離試験の準備（新規環境操作は未承認）
- ユーザー承認：限定読み取り・隔離試験経路の整備・CI・独立レビュー1回。実作成・配備・実DBアクセスは範囲外。
- 検証Cloudflareアカウントの管理画面を限定確認。D1 5/10 DB、当日約350,780/5,000,000行読取、5/100,000行書込、25.6MB/5GB。Workers 426/100,000リクエスト。有料機能・設定操作・D1 SQLなし。既存別用途Worker/D1は再利用しない。Zero Trust Access未設定。観測値は実行時保証ではない。
- **推奨**：新規使い捨て専用Worker `zenryoku-smash-t01-capacity-isolated` と同名 `-d1`。既存のprivate remote service bindingパターン再利用。workers.dev/preview URL/route/cron/外部バインドなし。通常stage/productionへの反映なし。Cloudflare Access追加や有料契約不要。公開Previewは採用しない。https://developers.cloudflare.com/workers/local-development/ 、 https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/ 、 https://developers.cloudflare.com/workers/observability/logs/real-time-logs/ 、 https://developers.cloudflare.com/workers/platform/limits/ 。
- 専用entry `scripts/t01-isolated-worker.mjs` は実BFFを呼ぶ。固定の架空ID・短時間gate・独立fixture marker/revision・allowlist・上限を確認し、実LINE credential・送信・外部fetchを渡さない。架空LINE応答だけを注入、既存LIFF challenge/exchange、長期session、会員権限、CSRFはそのまま通す。通常アプリのbundleに含めない。仮想origin t01-capacity-isolated.invalid 以外禁止。
- `scripts/t01-isolated-fixture.cjs` は空D1専用の初期化SQLと設定planのみ。既存DBに適用不可。 `scripts/t01-isolated-runner.cjs` は既存private service binding方式、先にtarget/排他/初回/無料枠/非公開を照合する契約、固定した初期化・2会員認証・split seed、21件実BFF試験、固定メタデータSELECTによる成功receipt/拒否前後/競合単一成立を実装。503/timeout/証跡欠測は自動再送・後続DB読取なしで停止。実provider adapterの承認済み起動口はまだ作成していない。環境作成・対象固定・権限確認・実行回数/回復条件・実tail取得および限定SELECTの実行経路は次の別承認で固定する。
- CPU証跡は provider の実invocation requestヘッダの一意な16hex相関ID、script/version/route/status/CPU/wallのみを保存。response echoも確認。実tailに当該headerとCPU/versionが存在するかは実測未確認。Free 10msに対して、実BFF経路と隔離ガードは余裕を取り8ms未満、wall15秒以内。BFF単体相当であり通常business-stageの全外装・本物LINE認証・実計測ではない。サンプリング/欠測/整合不一致を合格扱いしない。
- 架空SQLiteで実BFFとservice binding protocolの模擬接続を通した21件完走、管理者/会員認証、CSRF拒否、gate・wrong target・非許可route拒否、成功receipt・読み戻しSHA・拒否時のメタデータ不変、競合1成功1拒否を確認。テレメトリは架空値であり実Worker実績ではない。従前の503前先/後先停止試験・stage移行と復旧試験も維持。共有stageの28定義適用は実CPU証明が合格するまで実行しない。

## 21:43 JST 隔離経路・競合の統合独立評価と是正
- 固定HEAD `47c85053e05cca93c28e8c11e2e68ca405378f9a` CI7/7（52751524221等）。PO承認1回の統合独立評価は P0=0/P1=0/P2=1。503先/後の両順序は追加読取0/再送0を確認、架空LIFF・役割・CSRF・21ケース合格。実provider・実CPUは未検証。
- P2: 正常競合時、勝者のメタデータと片数だけでは、実バイトを同じ長さで変えた場合・大会操作記録応答を改変した場合に誤合格となることを実BFF/架空SQLiteで再現。正常200/409の両応答確定後に限り、既存1回の固定snapshotに512Bの専用競合fixtureファイル片を追加。正規Base64・実SHA256・サイズ・版・operation・資料receipt・成功応答の公開manifestおよび大会receipt全文を照合する。敗者のreceipt/資料/片が存在しないこと、他fixture不変も維持。503時・結果不明・trace欠測等の自動読取/再送なしを維持。
- 改ざん2パターンの架空SQLite試験を追加。通常のsnapshotは引き続き資料本文を取得しないため、負荷や個人情報取得範囲を広げない。実環境操作は禁止のまま。最終差分の独立レビューは別承認が必要。

## 22:03 JST 専用隔離資源の条件付き実測承認
- 760257beの限定独立評価 P0/P1/P2=0/0/0、CI7/7、改ざん2件拒否の独立架空試験合格。#731 comment 8221637313。
- PO承認: 隔離実行経路の実装・CI・独立評価1回・条件付き新規専用環境作成と単回実測。通常アプリのmain統合・共有stage配備・本番・LINEは範囲外。
- Cloudflareの公式Runtime limits/Workers Logs/Observability APIを再照合。通常wrangler tailの公開型定義にはCPU/versionが保証されない。新規隔離Workerだけで無料Workers Logsによる実invocation証跡を採用する候補（起動前にplan=free・sampling=1・無料余力・専用非公開を確認。既存Worker設定は全て維持。無料枠で最大7日保持されるのは架空セッションのprovider invocation metadataのみ、rawログをGitHubに保存しない）。公式: https://developers.cloudflare.com/workers/observability/logs/workers-logs/ ; https://developers.cloudflare.com/api/observability/usage-limit/methods/get/ ; https://developers.cloudflare.com/observability/pricing/ ; https://developers.cloudflare.com/api/observability/telemetry/methods/query/ 。
- ログ反映15～60秒の公式値に合わせ、provider証拠取得の待ち時間だけ75秒に拡張。HTTP/CPU/wallの既存上限は変更しない。最初の既存auth/challenge応答で実traceのCPU/version/path/status/correlationを確認し、欠測なら次の認証・seed・負荷を送らない。全21件でも同一厳密判定、ログ照合の待機中は追加操作しない。候補の実行口は通常アプリと分離する。


### T01 分割転送・段階SHA検証候補（2026-12-31 JST）
- 実隔離版5回目 (run 52810044389): 新認証CPU 7ms (<8ms) 合格、最初の2MiB PDF保存HTTP 200/CPU 75msで性能ゲート不合格。以後の測定・再送は不実施、旧隔離資源を保全。通常検証・本番V32は未変更。過去成功応答を成功した容量評価と誤認しない。
- 既存の容量28定義、業務テーブル、認証・権限、期待バージョン、監査/操作照会、既存資料の保持を維持。追加21定義の一時転送スキーマを厳密照合 (e8aec28275cb1228c3308cbe2012b984bd03084dde310ba6c64806c076875f5d)。87,381バイトの認証付き分割受領、実D1格納チャンクの再読取、各SHA-256及び順序付きHMAC状態による全体生バイトSHA-256、PDF端部/XLSX/ZIP構造の検証を経て既存保存操作に小さな参照だけを送る。既存業務/資料/証跡を同一batchで確定、終端の一時データのみ削除。受領不明時は状態/操作結果照会、結果不明再送なし。公開資料の分割読取は従来と同じ公開・権限条件で、クライアント全文SHA一致後のみ表示。
- 新スキーマ適用後は大容量raw JSON経路を拒否（旧上限 PDF1MiB/XLSX512KiB）。旧容量のみの歴史的候補は互換読取・既存試験のため区別。共用検証/本番の切替を行う際は新21定義と既存28定義の両方を厳密に確認し、容量単独状態を新機能稼働完了としない。新規実DB移行、配備、リソース作成は未実施。旧配備/移行ワークフローの安全ゲートは変更しない。今後専用隔離計測の固定対象・無料枠・排他をレビュー。
- ローカル SQLite 架空試験：最大PDF/Excel/ZIP、2MiB+1MiBの38分割→14部品、全SHA一致、申込/レイアウト/提出コピー、未公開/会員拒否、公開後会員読取、既存受領再照合、期限切れ、破損・欠落・順序不一致・結果不明非再送、部分失敗全体rollback、一時証拠のみ削除。従来容量/登録/ルート回帰と増分SHA-256の独立Native比較277ケース。ブラウザ実fixtureはCI確認予定。
- ローカル workerd 計測は実環境CPUの代替ではない。100µsプロファイル採取の一例：段階PDF検証51/25非idleサンプル、封印17、確定55、XLSX封印91、分割ZIP封印57。全ローカルルートHTTP200/データ一致。特に実CPU 8ms未満、wall 15s以内、D1/Worker/REST無料枠を公式隔離環境で改めて全経路照合する必要がある。この候補を性能合格と扱わず、main統合/通常検証配備を行わない。

### 独立評価是正と新隔離計画（2026-12-31 03:55 JST）
- ffb08bcd固定独立評価 P1=1（正規stage外装・最新生成版の新API許可漏れ）、P2=2（旧容量受領の厳密再照合、期限切れ一時資料の残存）。実装是正 0326b31a: 通常外装・最新生成版のみ既存大会フラグ下へ8API（取消含む）登録、旧生成版の閉鎖保持、旧大容量rawは同じactor/operationIdの既存受領を先に確認し完全一致のみ返却、新規大容量raw拒否。管理者による確定前取消は原子的な一時データ消去、取消結果不明時は状態照会のみ。既存の保護された日次cronで期限切れ一時データのみ最大4集合掃除。15分はアクセス期限、物理削除は明示取消・次回開始・日次掃除のうち最初に成立した経路。cron未有効の隔離/検証は架空資料のみで実施、実資料を扱う環境では日次掃除有効性を稼働照合する。新規cron/追加課金なし。
- 旧容量のみ→新21定義の厳密受領再照合、取消の権限/確定後拒否、次回開始がない場合の日次掃除、既存業務データ保持のローカル試験合格。既存段階SHA・最大ファイル回帰合格。正規stage/生成版のテストは追加済みだが実CI結果未確認。修正版独立レビュー・CIの再評価を実施し、main/配備は性能ゲート合格まで禁止。
- 固定新隔離試験計画（未実行）: 既存21の意味的ケースと認証/レイアウト準備から414アプリ呼出、最大body 116,600 bytes、合計原本転送9,438,208 bytes。旧100回/16MB制限を無断解除せず、段階別証跡と正確な無料枠・観測上限・隔離先を再設計。旧隔離資源を再利用/初期化せず、正式新世代経路・CPU証跡準備中。

### 再CIの棚卸し是正（2026-12-31 04:18 JST）
- fb86015c のCI 6/8合格。監査経路の厳密な一覧に新しい一時分割転送書込み5経路を分類、原本チャンクや途中証明を監査出力に含めず、既存の確定業務操作の監査を維持。通常生成版のアセット数を189へ修正（既存の固定APAC版187は不変）。ローカルの監査静的照合・構文確認合格、実CI未確認。性能ゲート・本番・検証は未変更。

### 実隔離82呼出の初回停止と認証是正（2026-12-31 04:44 JST）
- Provider-only #1297 のrun52824955939 execute163520132635：固定新閉鎖先の作成・架空D1の原子的初期化251文・version/deployment照合と無料枠確認は成功。Cloudflareの当該専用Workerログは04:37:50.706 JSTのauth/liff/challenge 1件、HTTP200、CPU **8ms**、wall101ms、version303df034-42ef-489a-9dda-3c589549aa0e。厳密なCPU<8msのため停止、最大PDFの実書込みは未実行、再送しない。通常検証・本番変更なし。旧隔離も新隔離もそのまま保全。
- CIの固定実bundle (e8e419ab source digest 3ce2ff9a30c4790827164151bca45a9c9e517b587ab941a5189edea650fa54cb) を実ローカルworkerdに再利用。認証3呼出200の後、転送begin が403と再現。新APIが既存の隔離BFF bodyScope明示許可一覧に含まれなかったため。修正は scopeが既に許可する7ルートのみ追加し、従来の厳密なサイズ/JSON/権限/CSRF/架空対象条件を保持。
- 隔離fixture markerと通常BFFのintegration guard (`main`、完全一致、table/virtual/shadow) の証明を、隔離限定オプションで同じSELECTに統合。正確なmarker・revisionとguard不存在を同時に満たす場合だけ先に進む。型/固定origin/channel/非production条件を維持、旧harness/通常経路の従来guardとauth原子batchそのまま。通常BFFと同じ2 D1呼出に揃え、隔離の余分な1往復だけ削減。通常認証より軽量な特別処理への置換、CPU閾値緩和は行わない。
- 実固定bundle局所等価試作のローカルworkerd初回認証CPUサンプル非idle59→50、10回warm中央値13.5→7（100µs採取）、wall中央値10.45→7.55ms。これは局所比較であってCloudflare CPU実測保証ではない。同BFF全82ルート（最大2MiB PDF作成/25分割/検証/原子確定/25分割読戻し・全文SHA）成功。架空SQLiteのactual BFF試験追加：誤marker/別revision/禁止integration guard/通常origin/不正CSRF/対象外body拒否、normal auth処理、全82・保存証跡・SHA。独立試作でも同82合格。正式ソースのCIおよび差分レビューを改めて確認。次の実provider経路は既存データ保全・旧auth結果を厳密に確認して固定。アプリmain統合/通常検証/本番は全21件の実性能・整合性ゲート合格まで禁止。

- 独立差分評価 P0/P1/P2=0。旧callback限定BFF、通常guard、marker欠落・GET wrong marker、通常origin拒否、旧auth互換・全82の追加実動試験も成功し、正式回帰へ取り込んだ。完全checkoutのCIは未確認。実Cloudflare CPU<8msは未確認。
- 04:50 JST: 再CIのphase38・production normalで既存本番初期化の正確なsource置換が不一致停止。従来のOIDC・integration guardブロックを隔離fixture検証済みでない場合の分岐内に原文そのまま保持し、既存生成器の厳密置換を維持。通常/本番は常に従来のguard、隔離は固定の認証・転送にのみ許可。局所等価bundleで実BFF82・旧/通常guard再試験PASS。正式CI再実行、実Provider未確認。

## 2026-12-31 10:48 JST #1309 先行・T01統合候補
- PO承認 #1309 comment8240156074。共通認証#1310固定HEAD4ad36ea96fabbb12315dbcc1c9a754af074f43e6 CI6/6、独立評価0。#1282原draft b4cd7722を保全し、最新main 0663be1b を親に既存T01差分と共通認証を統合した別draftを準備。main統合や共有検証配備は未実施。
- r10 run52867347048 は最初のupload-begin HTTP200/CPU21msで性能不合格、以後非再送。旧10版・12 seed行・既存成功応答を保全。厳格CPU<8ms、wall<=15s、全21件の真の実測合格を維持。
- 実ソース限定: 同一requestの純粋暗号計算再利用、既存長期session CAS、同秒の厳密なprimary再読取（現在のsession/binding/source/ciphertext/CSRF/member/役割/有効期限、失敗時fail closedまたは従来の完全照合）。分割upload-beginだけ初回touchを同一業務batchの先頭に遅延しchanges()=1厳密確認、両namespace完全一致を一SQLに統合。新trigger1件追加でopen→expiredの対象の一時証拠とchunkのみ削除、旧業務・manifest/receipt/ファイル/履歴を保持。旧21 hash e8aec28275cb1228c3308cbe2012b984bd03084dde310ba6c64806c076875f5d → 新22 hash 0c9deb62c48b7906472cce9359f6d400330a41dd020185bebdf06078cc409064。旧21は拒否。専用隔離DBの21→22実移行は固定旧証跡を用いる別経路必須、全migration再実行不可。
- 架空426/21+競合、30負例、実ソース28+44+96+17+3/OIDC、旧21→22全既存行・他DDL不変と4改ざん拒否をPASS。独立差分最終P0/P1/P2=0。20対Node SQLite中央値9.375→4.828ms、D1呼出7→4、SQL26→11。local workerd冷起動6対CPUサンプル中央値73.5→54.5、wall53.7→34.45ms（100µsサンプル、Cloudflare実CPU値ではない）。正式CI・専用移行・固定新候補の実測は未完了。通常検証・本番V32・実DB・LINEは不変。
