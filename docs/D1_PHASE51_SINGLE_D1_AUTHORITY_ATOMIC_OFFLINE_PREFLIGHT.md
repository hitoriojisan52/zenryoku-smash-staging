# D1第51工程：単一D1での会員・認可epoch・セッション失効・監査CAS架空実装

2026-11-22。起点main `b74153585cce1581a495c1daf68be9c7c0e57363`、[承認済みA](D1_APPROVED_SINGLE_D1_AUTHORITY_DESIGN_POLICY.md)、第50工程[§200](SESSION_HANDOFF.md)、[Issue #291](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/291)。親Issue #219/#227は継続。PR #42/#96/#100/#102は保護。

## 設計対象と保護

- 新規`d1-staging/phase51/single-d1-authority-candidate.sql`と`single-d1-review-queries.json`は **UNAPPLIED / OFFLINE ONLY**。`d1-staging/migrations/`に移動せず、既存D1/業務Worker/GAS/Pages/LINE/LIFF/本番に接続しない。
- 架空テストの前提は`d1-staging/migrations/0002_business_skeleton.sql`の候補`members(member_id,line_user_id,active,is_admin,...)`。この20表候補は旧シート形状から作った**歴史的候補**で、A承認による本番スキーマ採用ではない。新アプリの確定権限・退会・会計・操作履歴の仕様が設計正本。
- 旧Sheets/Formからのデータ移行は一切行わず、47業務APIはGAS_ONLYを保持。実LINE OIDC/実利用者・最初の管理者・実残高/日付・本番は別承認。

## 単一DBの原子境界と履歴保持

1. 会員権限正本は同じDBの`members.active/is_admin`、変更世代`p51_authority_fence.revision/status`を併用。権限ミラーDBを作らない。`p51_bff_session`にハッシュだけを記録し、expires/revoked/revisionを照合。Phase47元caseの原本人scope・原actor binding・当時revisionで閲覧範囲を限定。
2. 架空SQLトリガーが**権限変更と同一DB書込**でrevision更新、旧セッション失効、監査イベント保存を実行。退会の会員物理削除を維持しつつp51_fence tombstone、セッション失効、過去監査を保持。監査イベント書込失敗は**元members UPDATE/DELETEを含めて全rollback**。最後の有効管理者の降格・停止・退会は拒否。
3. 身元の付け替え（`member_id`や`line_user_id`変更）は**本工程で許可されていない**ため候補トリガーは拒否。これは本物の管理画面の仕様変更ではなく安全設計の選択肢であり、既存UIへ無断適用しない。
4. 元の第48工程手動監査確認の対象は`setup.opening`の**架空管理者本人ケースのみ**。`setup.admin`の最初の管理者登録は従来どおり別承認・別実装。ほかの管理者へケースを引き継がせない。
5. `insertInspection`はケース/現在の管理者・actor/epoch/session/ブラウザー/CSRF・期限を**同じSQL文のJOIN**で照合。`acknowledgeInspection`は短期300秒の本人セッション/元case/current authorityを同じDB内で再照合して一件だけUPDATE。そのUPDATEトリガーが監査イベントを同時にINSERTし、失敗時はACK全体rollback。成功確認でも**業務ロック解除・operationId再発行・元POST再送は禁止**。
6. SQLiteの書込み直列化では失効・ackが競合すると、どちらかが先にコミットする。失効先行ならack行数0。ack先行で証跡が残っても後続失効により権限は失効し、その時点の歴史として監査イベントだけ保持。応答喪失は未確定扱い、再度の業務書込をしない。

## 現実のサービスへ適用する前の残課題

- **第51工程は実native D1ではない**。D1 APIの`batch()`/transaction/複数Worker間CAS、実LINE nonce+PKCE／session cookieをPhase50 BFFへ束ねる処理、実ブラウザー・物理通信断、LINE/LIFFを実環境で証明していない。SQL候補に任意の権限を付与する公開routeを追加しない。
- **重要な追加防御**：SQLiteの`INSERT OR REPLACE`が`recursive_triggers=OFF`のとき`DELETE`トリガーを経由せず会員/セッションを置換し得るため、候補SQLは会員・fence・セッションの重複INSERTを`BEFORE INSERT`で明示拒否する。監査イベント/記録の改ざん・物理削除も拒否。これは将来の業務更新経路を`UPSERT`へ無条件に変える承認ではなく、実導入前に既存の更新/退会・API操作ID規則と照合すること。
- 実運用の会員変更・退会の**全ての書込経路**が同じD1のfenceトリガーを通ることが前提。既存GAS_ONLYの処理中は実行パスが異なるため二重正本化不可。SQLite `REPLACE`やtrigger無効化、管理者権限を直接偽造する未検証SQLは将来の導入No-Go。
- 実アプリ用の最終membersスキーマ、初期管理者bootstrapの単回許可/本人真正性、退会後の再登録の独立審査、LINE identity link変更の例外、他管理者への監査委譲、鍵・長期バックアップ/RPO/RTOは別の仕様/承認確認が必要。今回の架空actorと金額は実データでない。
- セッション認証・CSRF検証はPhase50での架空BFF契約を別途維持。Phase51は`session_hash/browser_hash/csrf_hash`が**正規のサーバー認証で生成済み**という条件付きSQL試験である。DBの同一性だけで本人が認証されたわけではない。

## テスト・判定

`tests/check-d1-phase51-single-db-offline.py` は一時SQLite FILEのみで候補20表DDLを架空初期化し、同一D1のrole・退会・epoch/session・監査一勝/rollback・最後の管理者/識別子改ざん拒否・6回の失効競合/8並列1勝を検査。旧Phase50/49/48/47/46/41/44/45、GAS_ONLY、収支確定順、退会/試合回帰と合わせてCI実測する。GitHub CI成功・既存Pages/Workers Builds成功・新機能実D1配備・実LINE/LIFF実機を別々に報告する。
