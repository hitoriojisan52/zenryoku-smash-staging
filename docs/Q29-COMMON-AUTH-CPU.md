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

## 第二段階：同一秒の厳密な現在行再照合
長セッションを同一HTTPリクエスト・同一秒に2回確認する場合、最初の厳密touch成功後の時刻・鍵・LIFF ID・承認状態・Cookie/CSRF・ciphertext・絶対期限の同値を候補として使う。認可状態をキャッシュせず、直接D1 bindingで最新のwindow/source・session/browser失効・現在会員binding・fingerprint・ciphertext・CSRF・絶対/idle期限・last_used_at==nowを**一括再SELECT**し、完全一致の場合のみ同じ秒への重複書込みを省略。不一致は元の完全照合・touchへ戻る。読取例外は再送せず拒否。別秒・別request・短セッションは従来処理。role/業務権限・原子的write fenceは省略・保存しない。
- Cloudflare公式 [D1 read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/) / [D1 binding](https://developers.cloudflare.com/d1/worker-api/d1-database/)：Sessions API未使用時はprimaryのみ。本体configはenv.APP_NATIVE_BFF_DBを直接使用、withSessionなし。今後のreplica利用時は本条件再評価が必要。
- 正式架空試験：96 session、OIDC優先/invalid拒否/fallback、3 atomic fence、17発行、28 actual pre-SELECT失効/会員・source/window・暗号・CSRF・権限・read-error変更注入（fired明示）、次秒のtouch復帰・同秒1read/0write。独立局所再評価P0/P1/P2=0。
- 同じ秒に2回認証する場合、第二回のD1 mock call 2→1、write1→0。ローカルNode paired CPU2.605→2.294ms、workerd warm active sample中央値12→9だが別経路も変動、実CPU改善の証明ではない。
- T01との組合せのcold起動コード縮小実験：1.42MB→226KB、cold local active samples中央値63.5→59、壁時間39.55ms同値。管理・生成器複雑化に比べ改善小、採用しない。現行strict 8ms/15s、全21条件、同じ安全隔離・非再送を維持。
