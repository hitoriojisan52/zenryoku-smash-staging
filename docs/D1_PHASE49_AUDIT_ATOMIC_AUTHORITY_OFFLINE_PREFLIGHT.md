# 第49工程：独立D1監査確認記録の原子性・権限失効競合（架空・未適用）

2026-11-22。起点main `94f1bd310c5db6c9949ac0f29a414d699c8383d2`、[引継ぎ§196](SESSION_HANDOFF.md)、[第48工程](D1_PHASE48_MANUAL_AUDIT_UI_OFFLINE_PREFLIGHT.md)、[Issue #285](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/285)。親 #219/#227 は未完了。

## 変更対象と不変更

- **変更**：`d1-staging/phase49/manual-audit-atomic-candidate.sql` と独立SQLite FILE架空競合試験だけ。第48工程のMap型監査UI・本人照合を実環境に接続しない。
- **不変更**：旧Sheets/Formsからの移行0、47業務API GAS_ONLY、業務Worker/GAS/LINE/LIFF/Pages、元2 D1、実管理者、実opening金額・日付、本番と全確定会計・操作ID・退会・試合仕様。
- SQLは **UNAPPLIED**。Cloudflare D1 `migrations/` に入れない。既存D1へのDDL実行を行わない。実LINE/ブラウザー/Cloudflare native成功を主張しない。

## 安全性の要点

1. 監査対象を架空の元ケース識別子・owner_scope HMAC・操作種別・元actor/epoch結合に固定。クライアントからLINE ID・operationId・金額/日付・他人のcase IDを受け取らない。
2. **同一原子DB**に現在の監査権限行（role、actor結合、revision、active/revoked）を置き、レシート作成の単一INSERT...SELECT、確認の単一UPDATEにて権限・元binding・revision・ケース停止・セッションHMAC・短期期限を条件照合。失効時は同DBのauthorityを`status=revoked, revision=revision+1`に更新し、過去のレシートの確認を拒否。epochが変更されれば自動再承認禁止。
3. UPDATE時のトリガーが監査イベントを同一SQLiteステートメント内にINSERT。イベント書込失敗時は確認UPDATE全体がrollback。二重承認は行数0（拒否）で監査イベントを複製しない。確認記録は**操作停止解除・初期化成功・再送許可にはならない**。
4. 失効とackが競合したときも同DBの書込直列化順により、先に失効が確定すればack拒否、先にackが成功した場合の記録は失効以前の歴史的証拠として残す。別DB/別システムでの権限失効はこの保証の対象外。
5. `setup.admin` は原actorのbootstrap権限、`setup.opening` は原actorのadmin権限のみ。**別管理者への監査委譲・本人変更・自己昇格・ロール再付与は未承認**。検証fixtureは新旧revisionの一致で偽装委譲を拒否する。

## 現行Phase48との接続前に解決が必要な点（No-Go）

- 第48工程の`authenticate/csrfValid/authorize`注入モデルは実LINE ID token・OIDC nonce/PKCE、Secure/SameSite/HttpOnly Cookie、Origin/CSRF、LIFF/browserを検証しない。BFFでは**毎回新鮮な本人セッションを検証**し、`owner_scope` と actor/epoch をサーバーが算出する必要がある。ブラウザーに鍵、raw token、元operationId、金額/日付を渡さない。
- 実会員/権限原本が別DB・GAS・LINEにある場合、Phase49独立DBの権限projectionとの間に不可避の遅延がある。**この状態では権限失効の完全原子性を主張できず、本機能の実接続は禁止**。権限変更と監査記録の共通fence更新を同一D1トランザクションに移す設計、または同等の強い整合性を持つ別途承認済み方式を確定するまでNo-Go。
- Phase47のpending registryとの原子参照、手動監査の権限委譲・保存/削除期間、再実行許可の例外条件、長期暗号化backup/鍵/RPO/RTO、実HTTP/セッション切断・D1 nativeの最終検証は別タスク。**202、503、不正200は依然「unresolved」**。確認メタを利用して失敗と断定しない。
- Cloudflareの実D1`batch()`、WAL/接続モデル、トリガー/並列競合は**このPython SQLite FILE合格だけでは証明できない**。将来の独立・短期・完全架空native検証は既存Worker/2 D1を保護し、権限と後片付けを再確認してから行う。

## 架空オフラインテストの合格基準

`tests/check-d1-phase49-audit-atomic-sqlite.py` は一時SQLite FILEへの候補スキーマ適用を行うが、Cloudflareや旧Googleへの接続はしない。本人scope違い、actor/epoch違い、停止前ケース、別role、参照重複、ack重複、期限/セッション不一致、監査イベント失敗時rollback、8並列1勝7敗、失効とackの競合、actor世代交代による過去ケースの拒否を検証する。

専用WorkflowはPhase48/47/46/41/44/45のオフライン試験、GAS_ONLY 47契約、収支確定順、退会、試合回帰を実行する。**CI実行と結果は実際のGitHub Actionsで確認するまで未確認**。Pages/既存Worker Builds成功と本監査機能の実配備は別。

## 保留のユーザー判断

別管理者への監査ケース委譲は、誰がどの権限でいつ閲覧できるか、元当事者が失効した時の手順、操作ログの責任を変更する。**未承認のため実装せず、現時点の推奨は「同一原actorのみ、失効・退会・交代時は安全停止」**。権限委譲に移る段階で業務上の承認を取得する。
