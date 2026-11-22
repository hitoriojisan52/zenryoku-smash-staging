# 第52工程：同一origin架空BFFと新アプリ単一SQLiteを連結したオフラインE2E

2026-11-22。起点main `4c38390e6b480b3b4d99ff5f29d3d818bcf9c768`、[A承認](D1_APPROVED_SINGLE_D1_AUTHORITY_DESIGN_POLICY.md)、Phase51 [§202](SESSION_HANDOFF.md)、[Issue #294](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/294)、親 #219/#227。

## 作業範囲

- Phase50の`.invalid`架空BFFは公開HTTP Listenerでも実Workerでもない。Phase51の架空SQLite FILE候補SQL/監査イベント・会員管理と同一プロセスで接続し、**セッション/権限/監査の全経路を実行するオフライン統合試験**を追加する。
- 対象ソースは`d1-staging/phase50/bff-audit-fence-offline.mjs`（Cookie/browser/CSRFのハッシュをCASへ伝達する追加）、`d1-staging/phase51/single-d1-authority-candidate.sql`（Cookie hashを同一のsession行に保持）、`d1-staging/phase51/single-d1-review-queries.json`（SQLの両段でCookie hashを照合）、既存Phase51回帰と新`tests/check-d1-phase52-integrated-bff-sqlite-offline.mjs`。
- Node 22標準の**実験的`node:sqlite` API**で一時ディレクトリの新規SQLite FILEだけを利用し、SQLとBFF契約をつなぐ。Python SQLite FILE単独、JS Mapモック単独よりも、**同一テスト内で**セッション・権限失効・ACK監査の結合を再現する。
- 検証用`members`データは完全架空。歴史的20表候補は新アプリの最終スキーマとして承認されていない。元Google・既存Cloudflare D1や実LINE ID、実初期管理者/金額/日付を一切参照しない。

## 検証する権限境界

1. host-only Cookieの値は架空BFFで受け、**SHA256 digestのみをSQLのp51_bff_sessionへ保存**。`sessionHash`はサーバーHMACとして保存し、scope/binding/memberId/revisionをDB内で結合。raw Cookie/LINE token/操作ID/金額/日付のDB保存・JSON/ログへの開示は禁止。
2. Origin・Fetch-Site・CSRF・本人セッションの期限をBFFが確認し、**同じcookie/browser/csrfハッシュと権限epochをSQL条件にも渡す**。別人・降格・退会・セッションrevoked・古いepochは書込み0。
3. Phase51の確認UPDATEに対応する監査イベントINSERTが同じSQLite原子ステートメントで実行され、監査失敗なら全rollback。成功してもwriteAllowed=false、Phase47元operationIdの自動再送/再発行なし。
4. DB側の失効が事前・SQL直前・SQL直後に生じる合成競合、返答喪失、ACK8同時要求、架空SQLite close→reopen時の重複拒否まで一続きのBFF/SQL経路で検証する。前後の権限変化は成功報告しない。監査の履歴だけはその時点の状態で残る。

## No-Goと今後の判断

- Node `node:sqlite`はCloudflare Workerのnative D1 bindingではない。**本成果を実D1トランザクション・実HTTP/Cookie・実LINE nonce/PKCE/LIFF/スマートフォン成功として報告しない**。将来のD1 native本体でのatomic batch/trigger/並列・HTTP断検査は別途必要。
- 架空BFFでは`verifySession`と`authorize`を**信頼済み架空サーバー関数として注入**している。実LINE OIDCの検証済みsubject/nonce/PKCE、Cookie発行/失効/鍵・ログ規則を完成・配備した証明ではない。
- Phase51の`setup.opening`確認メタのみ。初期管理者bootstrap、他管理者への監査委譲、LINE識別子変更/アカウント再結合、業務write再開・実opening新規登録は無断実装しない。
- 旧Google Sheets/FormからD1への移行禁止、47 API GAS_ONLY、既存GAS/業務Worker/Pages/LINE/LIFF/元2 D1/本番保護を維持。実初期管理者・実残高/日付、本番反映は個別ユーザー事前承認。
- 次の安全な論点：Phase51の既存20表候補をそのまま本番へ使わず確定業務権限・退会フローと照合した新アプリnative D1スキーマ、LINE OIDC同一origin認証の実接続前の正式な権限/手順、暗号化バックアップ/復元とRPO/RTO、実native D1の短期fixture試験。ユーザー承認なしに実環境へ接続しない。

## 証跡

専用GitHub ActionsはPhase52新Node統合、Phase51 Python/Phase50 BFFとPhase49〜旧Phase41等、47 GAS_ONLY/会計確定順/退会/試合のオフライン回帰をまとめる。CI実測と検証main/Pages/既存Worker Builds、native D1、実ブラウザー/LINE、実機、本番は明確に区別する。
