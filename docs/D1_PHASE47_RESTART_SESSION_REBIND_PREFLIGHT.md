# 第47工程：通信断・再起動後の操作IDと本人認証済みセッションの安全な再結合（独立架空）
2026-11-22。基準main `789166288082f773b46eefc858bae32cd5eab4fa`、[第46工程§191](SESSION_HANDOFF.md)、[Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) / [#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227) / [本小タスク #279](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/279)。

## 変更点と守るもの
- Phase46の短期・メモリ限定ticketはブラウザーが再起動すると失われ、元POSTの自動再送も禁止。**この禁止は緩和しない**。
- ブラウザーの localStorage/sessionStorage/IndexedDB/URL query に生のLINE identity/ID token、Cookie、bootstrap鍵、原操作ペイロード、操作IDを置かない（認可済Cookieのブラウザー標準管理とは別）。
- 操作IDは**Phase39の書込みをユーザーが初回実行するより前に**、独立サーバー側の durable registry へ登録する契約。登録失敗なら元書込みを実行しない。再登録・新ID・異なるintentは拒否。保存された操作IDが未確定でも `202 pending_or_not_found` は「失敗」の証拠ではない。
- 再起動後は同一originで再認証した新しいセッションから、**サーバーで解決した本人**＋現在有効なrole/bootstrap権限とその権限世代を再照合。HMAC（サーバーsecret）で本人scope/actor+epochを束縛し、同一本人でも降格・退会・役割変更/会員差替えなら拒否。別端末・別人から操作IDは検索不可。HTTPセッションCookie自体をクライアントJSONの本人情報として信用しない。
- 復旧はPhase41同じoperationIdの**READ ONLY照合だけ**を呼ぶ。Phase46の監査日付・金額・generation厳密検査をそのまま使い、200不整合/503 audit/401/403/404/権限失効で手動監査に停止。観測回数上限4回を**サーバーに原子的に**保持し、再起動でリセットできないようにする。正しく200 committedでも新書込みは許さず状態の再読込に留める。
- 900秒は自動照合できる短期の*安全上の有効期限*であり、業務データの保存期限や自動消去を意味しない。過ぎた原登録は手動監査へ。実残高・会計の初期額や登録日を仮定しない。

## 実装の隔離と不足事項
- [純粋架空broker](../d1-staging/phase47/session-operation-recovery-offline.mjs) は通信・Worker route・D1 bindingを持たない。サーバー認証/CSRF/現在role/Phase41 read-onlyとregistryは**テスト用の注入アダプター**であり、実OIDC/本物の署名検証ではない。サーバー側識別子をHMACし、ブラウザーへ戻すのは本人確認済みの元操作ID・状態だけ（トークン/本人/元金額は返さない）。`registerBeforeUserWrite` は Phase39 POST を送信せず、戻り値もwrite grantではない。
- [D1独立候補SQL](../d1-staging/phase47/server-pending-registry-candidate.sql) は **migrations/ 配下ではない**。サーバー再起動でも持続するキーと数値CAS（`UPDATE ... WHERE observations<4 AND state='pending'`）の将来契約。JS Map実装は単一プロセスの模擬であり、実Cloudflare分散トランザクションの証明ではない。
- [架空broker回帰](../tests/check-d1-phase47-session-rebind.mjs)と[SQLiteファイル接続/CAS](../tests/check-d1-phase47-server-registry-sqlite.py)を dedicated OFFLINE CIで実施。第46以前、47 GAS_ONLY、会計確定順/退会/試合回帰を維持。
- 実接続時には同一origin BFF がCookieをHttpOnly/Secure/SameSite・Host-onlyで管理し、CSRF、OIDC nonce/PKCE、本人と権限、sessionの失効/横取り、登録前書込みの原子性/順序、リアルなPhase39/41 BFFアダプターを別承認で再設計・再検証する。今回のbrokerにLINE tokenを渡して完成扱いしない。
- **未達**：実ブラウザー強制終了と通信切断/LIFF、実LINE Web nonce+PKCE、Cloudflare D1 native接続、HTTP Cookie/CSRF実端末、手動監査UI、長期暗号化backup/鍵/RPO/RTO、実管理者・実opening（日付と金額）承認、本番。

## 停止条件と検証区分
- 既存業務Worker、GAS、LINE/LIFF、元2 D1、既存47業務APIのGAS_ONLY、旧Sheets/旧Formからの移送0件を維持。未統合PR #42/#96/#100/#102は不変更。
- PR offline CI通過は**架空・オフライン検証**だけの成功。GitHub Pagesの配信成功や前工程のnative D1成功を、Phase47実配備/スマートフォン成功と混同しない。
- **本番反映、実LINE本人、実管理者、実残高/日付はそれぞれユーザーの事前承認制。**
