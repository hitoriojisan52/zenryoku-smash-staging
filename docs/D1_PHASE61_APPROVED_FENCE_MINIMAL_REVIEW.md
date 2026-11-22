# 第61工程：ユーザー確定 #319=A / #318=B — 新D1権限の整合と退会中断の最小保持（架空検証）
確定日: 2026-11-22。根拠: ユーザーが **Issue #319「A」・Issue #318「B」** を明示承認。

## 確定した業務契約（候補SQLの採用範囲を厳密に分離）
1. **#319=A**: 1つの新アプリD1で会員の有効資格を `members.active=1 AND p51_authority_fence.status='active'` で評価。管理者操作は **これに加え** `members.is_admin=1`、当番操作は有効な `duty_teams.active=1` と `team_memberships.active=1` の両方を必須とする。管理者の降格だけで現役一般会員をログイン不可にしない。
2. 役割/有効状態/当番所属/チーム停止を変えた際は **同一トランザクションでrevisionを進め既存sessionを失効させる**。降格・再昇格は新規のサーバー検証済みセッションでのみ再開。ブラウザーのcookie/CSRF/期限/本人とrevisionを毎操作で再照合し、クライアントのroleを信頼しない。最後の管理者を退任/削除できない現行ルールは維持。
3. **明示失効と一時停止は別原因**として扱う。Phase61架空overlayの `p61_revocation_source` は `none/inactive/explicit/withdrawn`。管理者ロール変更だけで `explicit` を自動解除しない。退会後の `withdrawn` は不変。Inactive→active の既存サーバー承認経路は別途同値性精査が必要だが、架空の旧セッションは復旧しない。
4. **#318=B**: 退会操作の中断状態 `withdrawal_history.state='processing'` は、現行承認済みの退会履歴 `operation_id/member_id/withdrawn_by_member_id` と現役の操作元管理者/権限revisionのみでREAD ONLY調査。追加の `subject_binding_hmac`/HMAC鍵バージョン/元LINE subject/再識別用データは作らない。履歴・操作ID・既存監査は引き続き保存する。
5. 最初の操作元管理者が権限を失った場合、別管理者へ権限を自動譲渡しない。調査結果は `unresolved_manual_review_only` の監査記録であり、未完了を完了扱いしない。結果不明な退会POSTの自動再実行、会員の自動復旧、元本人との自動照合、権限付与、業務更新は禁止。

## 既存候補との衝突点と対応
- 第51工程の過去研究 `p51_member_role_atomic` は `is_admin=0` で `status='revoked'` にしてしまう。このトリガーは当時の **管理者限定 `setup.opening` 研究の履歴**であり、一般会員の実権限判定に転用できない。元ファイルを書き換えず、**今回の新しい架空DB内だけ** `DROP TRIGGER` → `p61_member_role_atomic` を設けてA契約を検証する。実D1のDDLを無断更新しない。
- 第56工程 `p56_withdrawal_probe`（操作別HMAC）・`p56_review_receipt` は過去の **比較研究**であり、B承認後は **新規システムへの採用禁止**。元研究ファイル/CIの歴史検証は削除しない。第61架空DBには一切読み込まない。
- 第55工程の退会完了・物理削除・新しい会員IDでの再加入と既存操作履歴維持を回帰する。単に `status` を有効にして旧sessionを蘇生させない。
- `p51_authority_fence.owner_scope_hmac/actor_binding_hmac` は既存の本人とセッションを結合する研究用値であり、**退会中断用の新しい追加HMACではない**。その最終データ取扱いは実LINE/OIDC導入前に別途確認。今回のB承認を全暗号識別値の許可と拡大解釈しない。

## 検証成果物
- [オフラインSQL](../d1-staging/phase61/approved-member-fence-minimal-review-offline.sql) — 旧Phase51/54/55と**破棄可能なローカルSQLite**にだけ重ねる。歴史的20-table `0002_business_skeleton.sql` は空のテスト足場としてのみ利用（本番schema非承認）。
- [回帰試験](../tests/check-d1-phase61-approved-fence-privacy-offline.py): 一般会員可/管理者不可、管理者降格/再昇格と旧session拒否、最後の管理者保護、明示失効不可逆、当番加入/停止/チーム停止/監査失敗rollback、停止→復帰と新session、退会中断の原操作元admin/epoch拘束、別管理者・旧roleの拒否、監査失敗rollback、8並列の単回記録/7競合、処理中状態不変、完了した別架空退会後の新memberId/旧cookie拒否。
- [PR専用CI](../.github/workflows/d1-phase61-approved-fence-offline.yml): 既存Phase60〜55と現GAS 47 API契約を回帰する。

## No-Go / 次の作業
**旧Sheets/Forms→D1移送0、47 API GAS_ONLY、元D1×2と既存GAS/Worker/LINE/LIFF/実管理者/実残高/本番は一切変更しない。** 実D1 migration適用、実OIDC nonce/PKCE、API切替、会員/残高登録、本番公開は別承認。UIの活性/非活性・会計確定順/監査/排他など既存業務を変更しない。第62工程以降は業務メタ（日程公開、立替者、費目、領収書、出欠/試合）の READ ONLY ソース契約を新D1型の架空回帰へ拡張し、無断で旧台帳移送は行わない。
