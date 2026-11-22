# D1第58工程：現行47 APIの本人・会員・当番・管理者・所有者・ゲスト境界の架空回帰

作成：2026-11-22、起点main `80d47d7b0f479347e9792086f834a0d947295508`、[Issue #320](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/320)、[前工程 §210](SESSION_HANDOFF.md)。**GAS/Worker・元2 D1・LINE・LIFF・Pagesの現行業務経路には接続しない。旧Google Sheets/Form→D1移行はしない。**

## 一次情報・47の分類

- `cloudflare-worker/worker.js` の ROUTES 47件を数と名称で一致確認。現行Workerはゲストを除きLINE ID tokenを公式経路で検証し、GASを業務権限正本とする（今回認証方法は変えない）。
- `gas-staging/コード.gs` `dispatch_` の member_, member.status/apply例外, requireDuty_, member/visitor/match/ledger/attendance, `gas-staging/AccessAndGuestV160.gs` の accessAdmin16_・accessRole16_・退出・ゲストトークン。 `docs/SPEC_PRIORITY_POLICY.md`と退会仕様v1653も優先。
- 自作[純架空のポリシー＋単一SQLite FILE](../d1-staging/phase58/fictional_access_matrix.py)は次の分類を**1 APIずつ**固定し、新規/削除/改名をソース上で検知するとテストを止める。

| 種類・件数 | 認可条件 | 現行の特別な制約例 |
| --- | --- | --- |
| 事前申請・本人状態（2） | verified LINE subject、未登録でも可 | `member.status`は退会処理中を優先、`member.apply`は処理中/停止中の再申請を拒否。登録済みや既存pendingは新申請を二重生成しない |
| ゲストcapability（1） | `match.guest.get` の短命・有効な閲覧token（LINE認証とは別） | 失効・期限切れ・対象開催停止で拒否し、一般会員操作への昇格不可 |
| 登録済み一般メンバー以上（14） | 本人認証→唯一のactive会員と新session/epoch/CSRFを毎操作照合 | 自分の出欠はサーバー解決memberId。ビジターの`visitor.modify`は**自分が申請した対象**のみ、承認後edit／保留中delete、expectedVersion・会計/試合ロックを判定。閲覧`match.get`の一般会員応答は内部操作履歴を削る |
| 当番担当以上（20） | 現会員が管理者、または有効当番チーム＋有効所属 | 集金/収支/現金/日程/参加者/試合作成・進行・削除。通常の`ledger.change`は当番可、ただし`action=unlock`のみ追加管理者チェック |
| 管理者限定（9） | 有効会員`isAdmin`=trueを最優先 | 会員管理、ビジター審査、ゲストリンク失効。退会はさらに**独立した環境/対象/確認/UUID4**ゲート必須 |
| 歴史的検証例外（1） | `stage.selfRole` は現在の接続検証専用で特殊な二重制約 | 将来新D1の通常業務認可では**一律拒否**する研究候補。現行GAS_ONLY経路は維持 |

合計 2+1+14+20+9+1=47。権限分類に書いていない操作固有の条件（開催日受付、試合版、確定順、残高、操作IDの対象とactor一致など）は**分類だけでは許可されない**。別の既存業務チェックを適用する必要がある。

## 今回の架空実装・テストで何を主張できるか

- [module](../d1-staging/phase58/fictional_access_matrix.py) は新しい一時SQLiteに架空 `p58_` 表だけを作る。**本番/最終D1 schemaではなく、Phase51/57のstatus意味を再定義しない。** 本人資格とadmin権限/当番所属、role epoch失効とCookie/CSRFを**研究用一時スナップショット**で表現する。LINE subject・session cookieは実値を含まない fixtureであり、実LINE OIDC nonce/PKCE・Cookie署名や実CSRFハッシュ計算は実装しない。
- [test](../tests/check-d1-phase58-operation-permission-offline.py) は現行Worker ROUTES/GASソースの必須境界をREAD ONLY照合し、全47ルートでメンバー/当番/adminの許可・拒否表を検査。別本人のsession、偽client admin role、CSRF/browser/期限、staging例外、ゲストtoken、ロック、所有者/版を検査。
- roleは `is_admin`が優先、その後に有効チーム＋所属で`duty`判定。降格・昇格・チーム停止・明示失効・物理退会でsession epochを更新/失効し、過去sessionを再使用させない。一時DBで**別新memberIdの架空再入会**を注入し旧sessionと混同しない。ただし実再入会審査は行わない。
- **新D1専用候補の原子的境界**として、明示した安全な操作だけ `BEGIN IMMEDIATE` → 現会員/現在権限/epoch照合 → 操作ID/actor/op/target照合 → 架空監査 → 架空更新 → COMMIT の順を一時SQLiteで検証。8並列同操作IDは **1件だけ更新、7件は同一内容のREAD ONLY結果再現**。別対象・別actorの同一ID再利用拒否、監査/更新INSERT失敗なら監査もrollback。結果不明の元POSTを自動再送しない。旧GASの処理結果再現方式と新D1の対象ID厳格化B（ユーザー承認済み）は区別する。
- 汎用の再送可能な書込から `member.manage.withdraw`（不可逆・結果不明自動再試行禁止）、`match.share.issue`（旧実装で同一opIdの再生cacheなし）、`member.apply`（旧実装のpending一意処理）、各読み取りAPIを**除外**した。実業務の退会処理はここで作っていない。
- `attendance.submit` の業務ロック（収支確定・試合作成済み）を**client payloadではなくDB側**から照合し、なりすましmemberId/categoryフィールドを拒否。 `visitor.modify`は本人/状態/版/会計・試合をサーバーDBの値で照合。 `member.manage.withdraw`は管理者資格のほか、対象非管理者/本人以外/再確認memberId一致/UUID v4等を判定する**架空の追加境界**に留まる（既存Worker+GASの実二重環境ゲートを再実装したものではない）。
- 新candidateで`p58_session`に持つ`auth_epoch`と`explicitly_revoked`は**試験アダプター独自の疑似列**。Issue #319のA/B（Phase51共用fenceの意味）採用を先取りしない。Issue #318の退会匿名HMAC追加保持も実施しない。

## 本PRとCIの実行範囲・停止条件

[専用PRオフラインCI](../.github/workflows/d1-phase58-operation-permissions-offline.yml)でPythonの純架空DBテスト、第57〜46の認証・監査・退会研究、47 GAS_ONLY route契約、現GASの退会・会員カナ・会計確定順・試合の回帰を実行する。remote D1/Worker/GASへのデプロイworkflowはなし。

**No-Go**：本工程を`d1-staging/migrations/`、実Cloudflare D1、実LINE/LIFF、既存47業務APIまたは本番へ適用しない。ゲストcapability/本人Cookieやsessionを本物の認証に使わない。実初期管理者と実opening額/日付、旧Sheets/Form移行、最終schema、実API切替、長期バックアップ/鍵/RPO/RTO、ユーザー判断が必要なHMAC保持・fence採用は未承認のまま。CI成功とGitHub Pages配信は実アプリの動作確認とは別に記録。

## 次の安全な作業

本検証で固定した権限分類に対して、実業務APIの**各アクション単位**の保護（会計の確定/解除・受付中出欠・試合版CAS・本人申請者と管理者審査の原子結合）を確定仕様から個別追跡し、単一新D1の原子監査・排他候補と既存実装の差異を分類する。既存アプリの権限・残高・試合を変更する場合は追加のユーザー仕様判断を先に得る。
