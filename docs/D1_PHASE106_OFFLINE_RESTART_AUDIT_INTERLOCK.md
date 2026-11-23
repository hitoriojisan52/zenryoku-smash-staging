# 第106工程：画面再起動後の初期設定・結果不明をサーバー監査で判定する架空READ ONLYインターロック

起点：2026/11/23 GitHub main `7eb7933c6fb2eb2aaf3ed7f0495340a50c9ca866`、第105工程PR #453／チェックポイントPR #454、SESSION_HANDOFF §283、[Issue #455](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/455)。

## 1. 第105工程から引き継ぐ問題

第105工程は、初回管理者作成後の再認証、初期openingのHTTP503での結果不明、同じoperationIdに対する監査再照合を**同じプロセス内の架空チケット**で確認した。一方で、ブラウザーを閉じると第46/101の短命チケットは消える。再起動した画面で一時的に`uninitialized/0`または`admin_ready/1`が表示されただけで、別の操作IDを発行し同じ初期登録POSTを実行してはいけない。

ブラウザーのlocalStorage/IndexedDB/URL/LINEクエリに旧operationId、本人認証、CSRF、日付・残高などをコピーして問題を回避する設計は採らない。監査の完全性は**サーバー側でのみ**保証される必要がある。

## 2. 今回の実装範囲（承認不要・架空のみ）

[第106架空READ ONLY判定器](../d1-staging/phase106/restart-audit-interlock-offline.mjs)は、`https://restart.fixture.invalid`だけで作成できる純粋なモジュール。Cloudflare WorkerのrouteでもBFFでもない。ネットワーク・DB・Token・保存機能を持たない。サーバーに相当する注入済みコールバックから、次の情報だけを検証する。

1. **認証付き状態READ ONLY**：第104 same-origin BFFで検証済みと想定するサーバーの`{state,generation}`（第103の0/1/2のみ）。
2. **同じセッションに結合した完全な操作レジストリ**：`historyComplete=true`、正のrevision、認可epoch、各`setup.admin`／`setup.opening`の操作ID・期待世代・`committed/pending/unknown/manual_review`。このコールバックが実サーバーで本人＋現行権限＋D1監査へ暗号学的に結合されることは**別途の実装/承認が必要**。今回の架空値は本物の本人保証にはならない。
3. **二重照合**：状態→レジストリ→状態→レジストリを順序どおり読み、状態世代、registry revision、認可epoch、操作ID/結果が完全一致しなければ409/No-Go。
4. **復旧判定**：`generation0/監査操作なし`、`generation1/admin1件committed`、`generation2/adminとopeningが各1件committed`の場合のみ、画面表示候補`preview_admin_only`／`preview_opening_only`／`completed_read_only`を返す。いずれも **`writeAllowed:false`**。実際のPOST実行には未実装の別サーバー再認証/監査/原子CAS許可が必須であり、これらの候補だけで自動保存しない。
5. **停止条件**：未確定/不明/手動監査中、重複操作ID・重複種別、監査欠損、不完全history、世代や権限revisionの途中変化、結果不明を確定済みと誤認、誤CSRF・他本人・期限切れ、ネットワーク異常は`manual_review`／`reauth_required`／`access_denied`。レスポンスへoperationId/本人・金額・Cookie/CSRF/監査値を返さない。**HTTP200は登録許可の根拠にはならない**。

## 3. 検証と実環境を混同しない

[第106異常系テスト](../tests/check-d1-phase106-restart-audit-interlock-offline.mjs)は、新規架空ブラウザー/セッションでの全3世代と未解決operationId、同一ID二重利用、確認済み状態に監査欠損、2回のread途中の権限やstate/operationId変化、別本人・失効Cookie・古いCSRF、受付時点でのサーバー監査Unavailableなどを網羅する。さらに既存第101画面を架空adapter越しに再起動して、失敗時は`blocked`となり**新operationId 0件/POST 0件**を確認する。

[第106専用CI](../.github/workflows/d1-phase106-offline-restart-audit-interlock.yml)は第101～105、第44～48、第39/41、47 API全GAS_ONLY、会計確定順、退会、25日公開安全回帰を再実行する。

未実装／別承認が必要：実LINE OIDC・PKCE・nonce/LINE本人認証、真正Cookie/CSRF発行と失効、D1上の完全なサーバー側操作レジストリと監査の原子性/履歴保持、同一ブラウザー・別ブラウザー間の実権限結合、実スキーマ適用・初期管理者とopeningの実登録、LIFF実機、本番・47 API業務移管。**今回のオフライン成功は実機・実D1の保証ではない**。

## 4. 保護する確定仕様

- 旧Sheets/Form→D1移行は0件かつ禁止。ユーザーが新システムの完成後に初期設定（日付・非負整数円）をアプリ画面から明示登録する方針を保持し、0円を暗黙決定しない。
- 47業務APIは全`GAS_ONLY`、元2実D1/既存業務Worker/GAS/LINE/LIFF/既存Secrets/実会員・管理者・実残高/本番は変更しない。
- 第95〜99工程の使い捨てWorker/Cronのlive GitHub Actionsは退役済み。今回のCIで再有効化しない。
- 未統合PR #42/#96/#100/#102、Issues #219/#227/#419を維持。Issue #426は完了済み。
- GitHub PR CI/検証main/Pages・Worker Builds/実業務Worker/GAS/D1/LIFF・実機/本番を区別して結果を記録する。

**チェックポイント**：本書作成時点はブランチへ架空候補とテストを保存した段階。PR、CI、main統合、検証環境の結果は独立に確認してから追記する。
