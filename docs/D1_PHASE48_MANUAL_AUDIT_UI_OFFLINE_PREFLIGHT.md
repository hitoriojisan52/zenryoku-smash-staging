# 第48工程：手動監査復旧UI（独立架空、実認証・実データ非接続）

2026-11-22。基準main d274651aa0a7c7e5bd6774a24bc281b86248a3cb、[SESSION_HANDOFF §194](SESSION_HANDOFF.md)、[第47工程](D1_PHASE47_RESTART_SESSION_REBIND_PREFLIGHT.md)、[Issue #282](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/282)、親[Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) / [#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227)。

## 既存の確定条件

- Phase47: ブラウザーの操作ID保存なし、サーバーの原ID/本人/HMAC権限epoch結合、900秒・最大4観測。202は失敗ではない。原POST自動再送・新操作IDの発行禁止。Phase46: Phase41 200の操作ID・世代・日付・非負整数円・監査一致に成功した場合のみ確定を表示できる。架空Map/SQLite FILEは実D1 nativeの証明ではない。
- 既存UI: 初回・手動更新・保存時だけ全体操作ロック、読み込み中の青(info)メッセージはスピナー、正常緑(success)、警告黄(warning)、異常赤(error)。自動更新でUIを止めないが**本fixtureは自動ポーリングそのものを持たない**。
- 新規D1は旧Sheets・旧Formから移行しない。47業務API GAS_ONLY、既存GAS/Worker/LINE/LIFF、元2 D1、既存4未統合PRは不変更。実LINE OIDC、初期admin本人、実opening日付/金額、本番は各別承認。

## 第48工程で追加する架空UIの画面遷移

1. 「手動監査復旧」独立メニューでは架空対象種別「初期管理者／初期残高」を選ぶ。ケース検索は**サーバーが認証Cookieで解決した本人scope**と元の登録に結合した現在の役割epochに限定する。クライアントからLINE ID、操作ID、金額/日付、元リクエスト、任意の対象会員IDは送らない。
2. **対象を表示**：同一origin、POST、CSRF検証、本人再認証、現在役割(初期adminのbootstrap / 初期openingのadmin)、actor+epoch照合を**サーバー側の注入アダプターで模擬**。Phase47が手動停止したmanual_reviewまたは期限切れpendingのみ。未停止のpending、別本人、権限失効、別caseは拒否。返すのは架空caseRef、種別、観測数、writeAllowed=falseのみ。
3. **監査を参照（1回）**：ユーザーの明示操作で、サーバー記録の**原operationId**に対してPhase41相当のREAD ONLY照合を1回だけ行い、Phase46の厳密結果検証へ渡す。200が整合した場合でも監査上のaudit_confirmedに限定。202、503、偽200、通信不明はすべてunresolvedで、**書込み失敗と断定しない**。自動再試行・タイマー・新ID発行なし。照合の前後で本人・権限・同一セッション再検証。
4. **確認結果を記録**：明示操作のみ。サーバー側短寿命(300秒)のinspectionRef + 同一HMACセッション + actor/epoch再照合を条件に、**監査確認メタデータだけ**CAS式に一度記録。記録後もPhase47の手動停止、Phase39書込禁止、会計/管理者権限はそのまま。元操作を「失敗」と決定する処理や「完了」による業務状態変更は実装しない。重複確認は409。
5. **閉じる**：オフライン画面のメモリー上の閲覧状態だけ消去。ケースやoperationIdをURL、localStorage、sessionStorage、IndexedDBへ保存せず、Cookie/LINE tokenも受け取らない。

**UIで扱う操作は閲覧と監査確認の記録まで**。「復旧」は原因特定と手動エスカレーションのための導線であって、再実行や強制成功化ではない。原ID照合が確定しても新たな書込許可にはならず、初期セットアップ実施は別承認の後続工程。

## 実装と隔離

| 項目 | 実装 | 境界 |
| --- | --- | --- |
| 架空監査ゲート | d1-staging/phase48/manual-audit-recovery-offline.mjs | 架空認証/権限/CSRF/lookup/storeを注入。実HTTP handler、LINE検証器、Cloudflare D1 bindingなし |
| 架空UI状態モデル | d1-staging/phase48/manual-audit-screen-offline.mjs | open/inspect/acknowledge/close の明示操作、重複押下非活性、HTMLエスケープ、読み込みスピナー/4色メッセージ、DOMへの手動mountを隔離 |
| 独立架空監査台帳 | createPhase48FictionalStore() | テスト専用JS Map。実D1排他/永続化/復元の証拠ではない |
| テスト・CI | tests/check-d1-phase48-manual-audit-offline.mjs / .github/workflows/d1-phase48-manual-audit-offline.yml | Phase46/47・本人/権限/CAS/エスケープ・47 GAS_ONLY/会計/退会/試合を外部通信0で検査 |

現時点では画面をGitHub Pages、LIFF、既存UIに**接続しない**。HTMLを生成する独立UIモデルとfixture-only DOM mountは作るが、実ブラウザーでのLINE/OIDC・物理回線断・スマートフォン動作を保証しない。

## 残課題と承認境界

- 実BFFのCookie/CSRF/nonce+PKCEと現在権限、Phase47 registryのD1 native CAS、手動監査のD1監査メタデータCAS、監査権限委任の最終業務設計は未実装。特に**別の管理者による横断的な復旧**は権限を拡張するため本工程では禁止。同一本人＋従来actor/epochのみ。
- ケースが長期不明な時の実務確定方法（再書込み許可の条件・管理者交代時の監査委譲・事故対応・監査保管期間）は別途安全レビューとユーザー判断。今回のUIはその決定を先取りしない。
- 暗号化長期バックアップ、鍵隔離、RPO/RTO、実Cloudflare/LINE/LIFF/実機・本番は未検証。旧Sheets移行なし、47 GAS_ONLY、元2 D1・既存Worker・GASは不変更。

## 成否報告の分離

架空Nodeテスト/CIの成功、GitHub mainやPagesのデプロイ成功、Cloudflare本機能実配備、独立D1 native、実LINE/LIFF・実機、本番を別々に記録。**CI成功を実配備や実操作成功と書かない**。
