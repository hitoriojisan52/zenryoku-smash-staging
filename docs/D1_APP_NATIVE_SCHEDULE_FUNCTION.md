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
