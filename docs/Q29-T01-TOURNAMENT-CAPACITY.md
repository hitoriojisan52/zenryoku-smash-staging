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
