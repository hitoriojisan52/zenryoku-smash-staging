# D1第54工程：再入会・Cookie差替え・認可結合の架空SQLite防御（UNAPPLIED）

2026-11-22。基準main `5c6dbff417315f699ae65062a18b78e3d4254e94`。対象[Issue #306](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/306)／親 #219/#227／[第53工程§205-206](SESSION_HANDOFF.md)。既存の承認済み単一D1設計A、旧アプリの退会・再入会（新memberId）・最終管理者保護を優先する。

## 解決対象と起点

- Phase51は会員/権限fence・セッション・監査が同じSQLで動く候補で、Phase53の実native一時D1で原子CAS、trigger rollback、role/withdraw、短期復元が実証された。ただし **Phase53の既存native Worker sourceへ今回のSQLは追加しない**。
- Phase51の`INSERT OR REPLACE`明示拒否はmemberId・LINE ID、fence owner/member、session **session_hash** の重複を防ぐが、**既存cookie_hashと衝突し、session_hashだけ新しいINSERT OR REPLACE** は、重複session_hashがなくても既存Cookieセッションを差替え得る。UNIQUE列単位で検討が必要。
- Phase51の会員物理退会はfence tombstone（revoked, revision増分）を残す一方、歴史的memberIdの新しいINSERTを明示拒否していない。旧アプリ確定仕様では再入会で**新memberId**を発行する。
- Phase51のsession UPDATE guardは旧Cookie/sessionHash/member/epochの付替えと失効の巻戻しを防ぐが、browser_hash/csrf_hashとexpires_at延長、既存revoked_atの書換えを明示禁止していない。actor_binding_hmacもrevision増分と同時なら書換え可能で、本人再結合・他管理者委譲が未承認の段階ではNo-Go。

## 今回の安全な変更（実環境・本番コードに一切適用しない）

`d1-staging/phase54/session-identity-guard-candidate.sql` を、ローカル空SQLite FILEへ `phase53/minimal-new-app-fixture.sql` と `phase51/single-d1-authority-candidate.sql` を適用した**後**だけ読み込む独立の保護候補とする。

1. fence履歴のあるmemberIdをINSERT/REPLACEできない。新しいmemberIdでの架空再入会は可能だが、管理者昇格・新セッション自動復活はしない。
2. cookie_hash重複の新session INSERT/OR REPLACEを即時拒否。旧セッション行・失効・監査を保持。
3. actor_binding_hmacの更新をrevision増分でも拒否。権限変更のrevision増分・原子監査・旧session失効は保持。
4. 発行済みsessionのbrowser/csrfハッシュ差替え、expires_at延長、既存失効日時書換えを拒否。新規認証付きINSERTはこの架空候補では**実装していない**。明示短縮・失効は許す。
5. 過去fenceはDELETEせず、最終管理者保護・役割変更/降格復帰・退会物理削除・監査障害時rollbackを既存Phase51と共に回帰する。

## テスト・予想される停止条件

`tests/check-d1-phase54-session-identity-guards-offline.py` はSQLite **FILE** 3個を一時ディレクトリだけに作り、架空会員・架空LINE形式ID・64字の架空ハッシュで、Cookie衝突、OR REPLACE、セッション不変、actor差替え拒否、role監査失敗rollback、最終管理者保護、退会→旧ID再利用拒否→新ID再入会、8並列同じcookieで1勝7敗を実行する。

`.github/workflows/d1-phase54-session-identity-offline.yml` はPR/手動のみで動作し、**push/mainでCloudflare実D1やWorkerを書込むジョブを含めない**。既存Phase53/52/51/50/49/48/47/46/41/44/45/38と会計確定順・退会再入会・試合回帰を維持。これらの自動回帰だけでは現47業務APIのD1実切替は保証しない。

## 実採用前の未承認と留保

- 追加SQLは`migrations/`へ移さず、元2 D1/実LINE/業務Worker/Pages/GAS/LIFF/Google Sheetsに接続しない。旧Sheets/Form→D1移送**0**、現47 API **GAS_ONLY**、本番/初期管理者/実残高額・日付別承認を維持。
- 新しいLINE本人OIDC/nonce/PKCE、別人への権限・監査委譲、実LINE ID再結合、実業務API切替、新アプリmembers最終スキーマ/管理者bootstrapは未承認・未実装。Phase54の成功は**安全候補のオフライン検証結果**に限定。
- 本当のCloudflare D1/WorkerではSQLトリガーと接続中のCookie認証の全経路を、実LINE本人検証/実権限/実残高と分離した新たな明示許可の上で検証する必要がある。第53工程の限定実D1承認を再利用しない。
- 長期暗号化backup/鍵管理/RPO/RTOは未確定。第53工程短期復元の合格はその保証ではない。
