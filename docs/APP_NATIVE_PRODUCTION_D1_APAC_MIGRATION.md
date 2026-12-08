# GEN68 本番D1 APAC移行 — 実施条件（準備のみ）

- 承認：#517 comment-7517575528。基準 main fdded946e2b460e18ccfc5411cbea626c7a66460、production bedbc67e635d4c30c442a9744777e0e9e0295eaa、現稼働Version8（7513618979）。本番閉鎖は最後の本人報告7516219564。今回実環境未照合。
- 根拠：7517544540、検証APAC・本番ENAM、Worker request P50 130/821ms、DB query表示0.25/0.31ms。同一API比較は未実施。
- 採用：既存本番の完全な論理コピーのみ。旧Sheets/検証からの移行・初期登録や本番構築の再実行はしない。既存Worker/URL/LINE/LIFF/GAS/Drive/鍵を維持。
- 公式： https://developers.cloudflare.com/d1/configuration/data-location/ 、https://developers.cloudflare.com/d1/best-practices/import-export-data/ 、https://developers.cloudflare.com/d1/platform/limits/ 、https://developers.cloudflare.com/d1/platform/pricing/ 、https://developers.cloudflare.com/workers/versions-and-deployments/ 。FreeはDB10個・各500MB・総5GB、日次read5M/write100k。現DB766kB、容量は小さいが行数と消費を容量から断定しない。APAC hintは保証でない。

## 1. 新DBのみ（個別承認前は実行しない）

同じ本番Freeアカウントで標準管理画面の Create database、候補名 zenryoku-smash-app-native-production-d1-apac、Location Asia-Pacific（apac）。同名の存在・アカウント・個数・容量・権限を照合し、既存DBを変更しない。作成は一回、結果不明は読戻し・再送しない。実作成後はIDを非機密の対象照合にだけ利用。APACに配置されたことを実クエリの地域（空DBなら承認済み固定SELECT 1）で確認するまで移行しない。既存D1に接続する業務Worker、公開/preview/cron等は変更しない。

## 2. 移行のみ（個別承認前は実行しない）

標準Wrangler d1 export --remote / d1 execute --remote --file を優先（既存の同等公式APIでも可）。既存権限・安全な実行環境が成立しなければ停止。新規汎用Workflowや鍵取得機構を作らない。Cloudflare直接実行権限は現チャットでは未確認。本人操作が不可欠な場合のみ事前可否確認。元DBの全業務入口・Cron・外部書込を閉鎖/排他し、開始bookmarkと件数・残高を確認。日次実測と移行見込み（行数・索引/トリガ書込・確認読取）を比較し既存70/90・reserve、Freeを維持。Worker利用量の無関係な再取得なし。実エクスポートは他のDB要求をブロックする。virtual tableなし、整数精度/SQL文100KB制限、FK順、トリガ・索引・BLOB・NULL・時刻を確認。D1予約表を移行しない。取得SQL/署名URL/セッション・認証・LINE識別・会計情報をチャット、GitHub、公開ログ、無保護artifactへ出さない。既存の承認済み非公開保全またはアクセス制限された暗号化一時領域で保持し復元確認。実際のファイル取扱/権限/無料枠は未実証。

空の新DBにのみ一回インポート、結果不明時は照合。61表/166 objectsはVersion8時の基準。全行の型付き内容・テーブル件数・定義/trigger/index・FK/整合性・元帳残高・確定順序・監査を一致照合する。業務で operation_audit ORDER BY rowid DESC を使用するため、行の集合だけでなく監査/通知設定の挿入順序を維持する。既存鍵は変更せず暗号化認証データをそのまま移す。既存セッションの有効性/期限・失効状態・ログインは実機で確認（架空データの保持検証は認証成功の証明ではない）。旧DBは変更せず保全する。新DBに不整合があれば接続しない。実データやSQLを外部出力せず照合結果のみ保全。

## 3. 接続切替・名称反映（個別承認前は実行しない）

APP_NATIVE_BFF_DB のバインディングは版ごとの設定。既存のpublicBindingPlanは入力DB IDに応じた構成を生成するが、通常配備実行器は spec.database 固定名・targetCommitment(account/worker/db)・対象版・既存登録証跡などを照合する。旧DBの保有を前提とするため、旧固定許可・旧証跡で新DBを認可しない。DB名/IDと旧DB保護の変更箇所は既存経路の必要最小限の修正・再検証に限定する。実ID決定前に本番対象を変更しない。標準版生成/配備を優先し、既存認可条件を検証済み代替なしに迂回しない。既存Secretsは厳格inherit・固定版照合、値の再登録なし。新DB接続と#1043名称を一括候補にする場合も検証済みSHAのみ採用、未承認改修を混入させない。新versionを閉鎖状態で作成・readback後100%切替、preview/LINE/Cron/全体公開は不変。旧Version8のコード・旧DBは保持。新DBを使う版に書込が始まる前は旧版への切戻し候補、書込開始後は旧DBへ戻すだけではデータが失われるため一旦閉鎖、差分照合/保全し別途判断。Cloudflare版切戻しはDBデータを復元しない。

## 4. 完成条件と今回の検証範囲

既存のオフライン通常配備テストに、実スキーマ61表/166objectsの架空行の論理コピー、FK/整合性、型・順序・全行比較、管理者保護、binding ID差分検証を追加。標準D1エクスポートの実ファイル形式・遠隔import・実データ・暗号復号・実環境は未検証。実行許可ではない。移行後に同一端末/同一操作で既存通信時間計測を利用し検証と比較、認証・権限・主要画面・収支/残高・復元・再閉鎖を確認する。性能目標は検証同等、達成は実測で判定。正式公開/追加費用/旧DB削除/LINE全体切替/予約なし。
