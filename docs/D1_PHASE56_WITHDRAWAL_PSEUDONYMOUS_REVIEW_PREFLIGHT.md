# 第56工程：退会処理の中断・本人匿名照合と手動監査の架空候補（UNAPPLIED）

作成日：2026-11-22。起点main `b9d3d2694e13122566ef220f2e4c42fe440b8949`、[Issue #312](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/312)、[前工程§208](SESSION_HANDOFF.md)。本ドキュメントは**新D1用のオフライン研究案**であり、個人情報の追加保持や復旧の運用仕様を承認・確定する文書ではない。

## 一次情報を照合して固定した現行動作

- [v0.16.53退会/再入会確定仕様](stage-v1653-withdraw-rejoin.md)と`gas-staging/AccessAndGuestV160.gs`：退会履歴は `memberId,displayName,withdrawnAt,withdrawnBy,state,operationId`。**生LINE IDを退会履歴には保存しない**。GASの退会は非原子的で、履歴`processing`開始→会員無効化→リンク失効/所属/旧申請整理→`completed`→会員物理削除→監査記録。途中失敗は自動再送禁止・管理者による状況確認。退会完了後は旧LINE本人が新規申請→管理者承認・新memberId/一般メンバー。当番/管理者を勝手に復活させない。
- Phase51～55は将来の**単一新D1**上の権限/セッション/監査・申請/退会の**候補**。Phase55の架空原子トランザクション成功は、現在GASの非原子的退会を差し替えた証拠ではない。
- Phase46～48の結果不明契約：通信不明は失敗確定ではない。元POSTを自動再送せず、操作IDを新規発行せず、本人/現在権限/元のactorとepochを確認したREAD ONLY監査と、明示的な監査確認メタの単回記録だけ許す。他の管理者への委譲は未承認。

## 架空で追加する候補と安全条件

- [SQL候補](../d1-staging/phase56/withdrawal-review-only-candidate.sql) は**独立した新しいSQLite FILEにだけ** `0002_business_skeleton.sql`（旧20表・非最終）→Phase51→Phase54→Phase55を適用後に追加。`migrations/`やWorkerへのimportは行わない。
- 候補`p56_withdrawal_probe`：退会履歴`processing`と、退会開始前に有効な**非管理者の対象**・現在有効な元の管理者・同じ`p51_authority_fence.revision`を必ず照合した上で、操作ID・旧memberId・元管理者・epoch・暗号鍵の「識別番号」・**操作IDごとに分離したHMAC**を格納。生LINE subject・Cookie・生鍵は保存しない。HMAC定義の架空例：`HMAC-SHA256(secret, "withdraw-review-v1\\n" + operationId + "\\n" + verifiedSubject)`。subjectは**真正なサーバー認証からのみ取得**。クライアントの自己申告値から生成してはならない。操作ごとに別HMACとなり、DB内で同じ人を無条件に全件結合しない。
- **重要**：HMACは匿名化を完全保証しない**仮名情報**。元のLINE IDをDB/ログに残さなくても、鍵保有者は再識別できるため、既存の「退会履歴はLINE ID非保存」とは別のデータ保持・復旧ポリシー判断が必要。運用可否、保管・鍵分離、ローテーション時の過去キー、アクセス権限、削除申出の扱いはユーザー未承認。架空固定鍵はテストコードだけに存在し、実Secretsは作成しない。
- 候補`p56_review_receipt`は元の退会実行管理者について**現在のactive/is_admin + 元の権限revision**をSQLの同じ書込で再照合。別管理者・降格・再昇格後の旧epoch・退会済み管理者を拒否。元履歴が`processing`である場合のみ`unresolved_manual_review_only`の**監査確認メタ**を**一度だけ**記録する。監査イベントのINSERTを同一SQLトリガーで実行し、失敗時は受領全体をrollback。
- 対象会員が失われた／LINE subject照合鍵がない／別subject／履歴が不明／元管理者が失効した場合も**自動で修復しない**。見つからないことは「削除済み／退会完了／申請許可」の証明にならない。確認結果は現行の`withdrawal_history.state`、`members`、登録申請、セッション、権限、操作履歴を**一切変更しない**。
- 実本人認証の代わりに、テストコードのサーバー側HMAC関数だけで「認証が既に安全に行われた」ことを仮定する。**実LINE nonce+PKCEや実HTTP Cookie、元管理者の実端末、認可委譲は証明していない**。将来の本運用では真正subject検証、単回セッション、Cookie/CSRF、役割更新と監査がすべて単一D1内に連結される必要がある。

## 新規テスト・CI（架空のみ）

`tests/check-d1-phase56-withdrawal-review-offline.py`：
1. 現行GASの退会処理中ブロック/LINE ID非記録仕様と照合し、本人subject間違い・別鍵・鍵不在・別操作IDでHMACを使えないこと、同一subjectでも別操作IDでHMACが異なることを検査。
2. HMAC紐付けと監査レコードのUPDATE/DELETE禁止、別管理者/偽epoch拒否。降格→再昇格でrevisionが変わった場合も旧管理者のケース復旧権限を復活させない。
3. 監査イベントINSERTが意図的に失敗すればレビュー受領は全rollback。8並列同一ケースは**1回受領/7回拒否**、応答喪失後の再INSERTも拒否、監査イベント1件、退会履歴`processing`維持。
4. **破損した旧GAS結果の架空入力**として、真新しいオフラインSQLite FILEでPhase55の`completed`ガードを意図的に外した「会員行だけ消失、履歴はprocessing」ケースを注入し、監査確認しか行わず会員や権限が勝手に復活しないことを確認。これは実D1や現行GASのtriggerを外す手順ではない。

[専用GitHub Actions](../.github/workflows/d1-phase56-withdrawal-review-offline.yml) はPR・workflow_dispatchのみ。実Cloudflare用Secret・Environment・D1 binding・main pushのremote実行を持たない。Phase55～46と現47 GAS_ONLY/会計確定順/退会/試合の回帰を必ず合わせる。

## 仕様への影響と未承認の判断

| 論点 | 既存の確定動作 | 第56候補と残課題 |
| --- | --- | --- |
| 退会履歴の本人情報 | 生LINE IDを履歴に保存しない | A：新D1別領域に操作限定HMACを保持する**研究案**。実保持はユーザー承認まで禁止。B：保持しない場合、原subjectとの自動照合はできず人手確認に限定。 |
| 結果不明の復旧 | 自動再送禁止、管理者の状況確認 | 両案とも自動再退会/自動再入会/権限復活なし。架空の監査受領のみ |
| 権限 | 非管理者・本人の退会禁止、最後の管理者の保護 | 元退会管理者・当時epochのみの監査候補。他管理者への委譲や旧権限復旧は別承認 |
| 保存・鍵・長期復元 | 個人情報と業務履歴保持、固定自動削除しない最新指示 | HMAC鍵の隔離/廃止/復旧・長期暗号化backup/RPO/RTOは未確定。第53工程の短期復元合格は代替しない |

**安全な次作業**：非破壊・架空のLINE認証済みsubject/管理者審査/退会途中結果照合インターフェースの設計と、新D1最終schemaに必要な業務状態・監査保持を検証する。匿名HMAC保持のA/B・第三者管理者による監査委譲・実LINE/実初期管理者/実残高/既存業務API切替・本番は**それぞれ別ユーザー事前承認**。旧Sheets/Form→D1移行0、現47 API GAS_ONLY、既存2 D1・業務Worker/GAS/Pages/LIFF/LINE不変更。
