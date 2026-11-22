# D1第57工程：一般会員の認証資格と管理者権限fenceを区別する安全設計レビュー（完全架空）

2026-11-22。起点main `75c724d8b824aaa551960e2363b720f17ac49996`、[Issue #315](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/315)、SESSION_HANDOFF §209。**現行のGAS/Worker/LINE/LIFF・既存D1/本番は不変更。現行Phase51 SQLも書換えない。**

## 具体的な設計ギャップ（認証経路の一般化前に確認）

- 現行GAS/LINEの参加連絡・管理等は**有効な一般メンバー本人**にも利用資格がある（管理者専用操作とは別）。確定した利用者区分と管理者権限は同義ではない。
- Phase51 `p51_member_role_atomic` は `status=CASE WHEN NEW.active=1 AND NEW.is_admin=1 THEN 'active' ELSE 'revoked' END`。管理者を非管理者へ降格すると、会員自体は`active=1`でも`p51_authority_fence.status='revoked'`となり、旧セッションはrevision更新/失効される。これは**Phase51の`setup.opening`管理者限定**なら意図どおり。
- しかし将来の**一般メンバーAPI**にも`f.status='active'`を資格条件として流用すると、新しく認証した降格後メンバーですら拒否する。一方、`members.active=1`だけで通すと、**直接fence.statusをrevokedにしたアクセス停止**を無視する危険がある。どちらも本番で無条件採用してはいけない。

## 架空オフライン比較（第57工程は最終仕様を変更しない）

[2つの一時SQLite FILEを比較するテスト](../tests/check-d1-phase57-role-fence-split-offline.py)を追加。

1. **元Phase51のままの研究用DB**：`active=1, is_admin=0` の一般メンバーでも、`fence.status=revoked` なら`f.status='active'`前提の汎用セッション検査に通らない事実を確認。管理者向け手動監査を一般認可へそのまま使わない。
2. **代替案A（推奨する検討候補、未承認）**：**同一テストプロセスのメモリー中**で`p51_member_role_atomic`の状態設定式だけを `status=CASE WHEN NEW.active=1 THEN 'active' ELSE 'revoked' END` に仮に差し替え、**別の新しい一時DB**を作る。今の`d1-staging/phase51/`ソースは変更しない。これで`members.active`は会員有効性、`members.is_admin`は管理者grant、fence revision/statusは明示失効/現在セッション資格、と責務を分けられるか検証。
3. **必ず守る検査**：管理者降格時は旧sessionが失効し、同じrevisionで再利用不可。本人再認証済みの**新しい**sessionのみメンバー操作可、管理者APIは依然拒否。再昇格/権限revision更新時も旧sessionは戻らない。明示的fence revokedなら`members.active=1`でも全API拒否。停止/退会/最後の管理者保護・Cookie/Browser/CSRF/期限を検査。
4. **他の検討案B**：一般会員権限を`p51_authority_fence`と完全別の状態表にする。権限の二重正本化を避けるため、同じ新アプリD1内の単一原子境界にとどめる必要があり、状態/トリガー/バックアップ/失効が複雑になる。**現時点では実装していない**。

## 譲れない安全境界とテストの限界

- 上記Aは一見自然でも、**既存Phase51の`revoked`意味と初期一般会員へのfence INSERT status**を変更する。既存の第55工程の新規一般会員が`revoked`で作られている模擬経路、管理者退会・権限変更のGAS業務仕様、セッションログアウト、明示的な運用停止と整合するよう、**将来の最終新アプリ権限スキーマ採用時にはユーザーの仕様判断が必要**。
- Phase51/54/55/56テストの旧研究実績を破壊しない。今回の代替案はSQL文字列を**実行メモリ中でだけ組み替える仮説**であり、実D1の既存SQLにALTER/UPDATEしたものではない。
- SQLiteの架空session hashとSQL条件は、**実LINE OIDC nonce+PKCE/LIFFブラウザーや本物のCookie認証を実装・検証した証拠ではない**。将来はサーバー真正本人検証、同一origin cookie・CSRF、セッション登録時/操作時の現在権限・revision+セッション失効の一原子整合、管理者操作ID冪等が必要。既存47 APIは引き続き`GAS_ONLY`。
- Phase56の追加HMAC保持の判断はこの課題に使わない。実LINE/実管理者/実opening日付・金額/本番・47業務API切替/長期暗号化backup/RPO/RTO・旧Sheets/Form移行は一切実行/変更しない。

## 次の安全な作業

今後の新D1管理画面・申請承認APIの本人/役割資格を、管理者限定`setup.opening`と一般利用者の新規申請・参加連絡で分け、**既存GASの共通権限条件のREAD ONLY差分**から最終会員/管理者/停止状態を整理する。実スキーマや本人登録の採用・適用は追加判断後。オフラインCIの成功と実環境・実機の結果を分離して記録する。
