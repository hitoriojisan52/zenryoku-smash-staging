# #1309 共通認証・Worker CPU安定化（候補）
2026-12-31 10:07 JST PO範囲承認 [#1309](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/1309#issuecomment-8240156074)。基準main 0663be1b57635dda5228a4ba6eb92038f9cdc2e1、現行本番V32は変更しない。T01 #1282 draft b4cd772260b5a882ce3faf8d57c4607c29db440f 保全。既存実測は #731 comment 8240027749。CPU<8ms、wall≤15s、T01全21条件を変更しない。

## 第一段階
- 単一Worker・同一origin・D1正本・既存認証入口を維持。分割・キャッシュによる認可省略は不採用。
- 個々のHTTPリクエストに限定し、完全一致したCookie入力からのSHA-256、CSRF純粋計算、AES-GCM鍵/ciphertext/AAD、HMAC fingerprintのみ再利用。現在のDB行、member binding、source、CSRF照合、有効期限、失効、権限、business fenceは毎回確認。別requestは新しいcontext。
- 長セッションは元のatomic idle refreshが同一会員bindingと有効window/session/browserを照合するため重複member SELECTを削減。短セッションは元のSELECT維持。既存権限/監査/会計/書込同一batchのfenceを変更しない。
- LIFF発行は既存T01候補で実証したindexed browser+prior window JOINを採用、既存absent/all-fields CASとclaim、token ownership、失効、発行後のCookie rotationを維持。HMAC鍵を同一request内で再利用。LINE provider検証は全件維持し、raw token保存しない。
- 本番生成器のexact anchorを保持。独立評価の初回P1（developerEnabled return prefix）を是正済。再評価P0/P1=0、P2追加試験を反映。

## 局所試験（架空のみ）
実mainソースと候補のsession/issuance関数を直接抽出し、実SQLをNode SQLiteで実行。96差分ケース、OIDC優先/invalid拒否/fallback、17 LIFF発行（架空provider/同時更新/失効/再利用/他browser token/誤identity）合格、追加3件の原子的business fence拒否合格。既存業務CIに新しい検査を組込。これは本体全回帰、Cloudflare CPUの測定、実機ではない。
- 長sessionの認証1回につきD1 mock call 3→2（read2→1、write1維持）、短session不変。
- LIFF長session refresh + 事後session check合計mock call 8→6、短session不変。
- ローカルNode CPU 20ペア・連続session2回中央値3.46→2.33ms。一時点の計測でありCloudflare Free実CPUの証明ではない。

## 後続の品質ゲート
1. 既存全対象CI（生成物、実Worker、LINE mock、会計/集金/通知/ミニアプリ回帰）、差分の独立評価、是正。
2. 現行/候補の実Workerによる架空cold/warm、主要既存経路/実際のD1 read/write・CPU/wall比較。T01候補と安全に合流する場合も#1282の回帰全条件を保持し、既存隔離・ログ・無料枠・排他・対象版固定・結果不明非再送の条件を遵守。同じ失敗の反復をしない。
3. 性能基準を実証するまではmain統合・通常検証配備しない。追加課金、本番変更、実データ操作、LINE設定/通信なし。
