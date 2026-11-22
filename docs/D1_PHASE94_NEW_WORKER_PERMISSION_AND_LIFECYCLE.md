# 第94工程：新規・破棄可能Workerの権限分離と残存ゼロ事前検証（架空・オフライン）

2026/11/23、前提は最新の[第93工程結果](D1_PHASE93_DISPOSABLE_NATIVE_AUTHORIZED_RUN.md)と[Issue #419](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/419)。第93工程の実D1 RESTでは8並列CAS一勝、監査rollback、バックアップ→別D1復元、run-ID D1×2削除と元2D1不変が実証済み。ただし**新規Workerの実作成、Cloudflare native D1Database.batch()、真正Cron scheduled()は未実施**。

## 1. 承認境界と残課題
- ユーザーが承認したのは「**新規・独立・破棄可能なSYN架空Worker/D1に限る実接続検証**」。現行 **Secrets追加・変更は禁止**。新しい専用Worker tokenのGitHub Secret追加は未承認のため、Cloudflare Writer権限を持つ実作業は止める。
- **元2実D1、業務Worker/GAS、LINE/LIFF、Google原本、既存Secrets/URL/ID、実本人/実管理者/実残高、本番は完全不変更**。旧Sheets/Form→D1移行は0件/今後も禁止。47業務APIは全てGAS_ONLY。
- 未統合PR #42/#96/#100/#102、親Issue #219/#227、Issue #419を維持。日程25日受付・手動確定・未確定LINE日程閲覧および現収支確定順を変更しない。

## 2. Cloudflare権限の選択肢（いずれも今回未実施）

### A：新規1個だけユーザーが事前作成し、そのWorker個別Admin権限（推奨・最小権限）
- 一度だけ**新規・専用の破棄可能Worker** `zenryoku-smash-p94-native-cron-fixture-stage` をユーザーがCloudflareに作る。既存のPhase45固定Workerでも業務Workerでもない新規Workerとする。
- 対象**1個だけ**に限定したIndividual Workers **Admin** API tokenを使う。既存Phase45のIndividual Worker Editorは流用しない。Cloudflare公式のIndividual Adminは選択済みWorkerの削除を許すが、未存在Workerを新規作成する権限を付与しない。Token自体は新しいSecretとして事前承認が必要。
- 初回の専用WorkerはD1 binding/Routes/Custom Domains/Secrets/Cron 0件の状態をREAD ONLY確認。コード・D1 binding・Cron登録と削除は新しいrun-IDで所有権照合後のみ。検証後**Worker自体の削除**＋D1×2削除＋Cron/binding/Secret残存ゼロを照合する。アカウント内の他Workerを編集しない。
- 欠点：初回Worker作成と短期tokenの発行・登録はユーザー操作が必要。権限が与えられていない場合は停止。

### B：Workers product Adminでrun-ID Workerを新規作成/削除（自動化は容易、権限が広い）
- 新規 `zenryoku-smash-p94-<RUN_ID>-cron` WorkerをGitHub Actionsが作成/削除する方式。Cloudflare **Workers product Admin** は既存の他Workerにも権限が及ぶ可能性がある。**安全性上Aより推奨順位は低い**。
- 別の短期専用token Secretへの明示承認、実行時のWorker名・事前不在・既存Worker保護・同run削除・Cloudflare上でのtoken失効確認が必須。トークンが設定されたという事実だけで実行許可と解釈しない。

### C：Secrets追加せずオフライン継続（現状）
- 第93実RESTの成功結果を保持し、Worker native/Cronは未検証No-Go。今回の第94工程はCのみを実施する。

公式権限：[Cloudflare Workers authorization](https://developers.cloudflare.com/workers/authorization/workers/) ／ [Cloudflare roles](https://developers.cloudflare.com/workers/authorization/)。

## 3. 今回の実装・検証（Cloudflare API呼出しゼロ）

[純架空Workerライフサイクル計画](../d1-staging/phase94/worker-ownership-offline.mjs)と[悪条件回帰](../tests/check-d1-phase94-worker-ownership-offline.mjs)を追加する。PR・mainの専用[CI](../.github/workflows/d1-phase94-offline-only.yml)は**オフライン専用**でEnvironment SecretもCloudflare APIも扱わない。

- GitHub repository/push/main/d1-staging/run IDの厳格一致以外は拒否。
- A: 事前作成した固定Workerが候補に存在し、binding/routes/custom domain/Secret/Cronが**0**の場合のみ純架空プランを作る。B: run-ID Workerが存在しない場合に限る。候補名衝突・既存Worker指定・不審な追加キーは拒否。
- 元2 D1の**名称とUUID**を事前記録。事後2件の名称・UUID完全一致、Workerの名前集合不変（ただし専用新Workerの削除だけを許容）、専用新D1×2・新Workerの所有者照合、Cron/binding/Secret残存ゼロの形を確認。
- 事後入力が「すべて0/true」であっても、架空テストは**現物の真実を確認しない**。実際にはCloudflare APIから独立に取得した事前・事後snapshot、削除API応答、DB行/Worker version/trigger/bindingを照合する実Runnerが別途必要。**一覧に名前が残らないだけでは既存Workerのソース不変更を証明できない**ため、実Runnerでは既存WorkerへのPATCH/PUT/DELETE経路の静的禁止・API auditを追加する。

## 4. 次の停止条件・承認があっても必要な追加工程

1. **ユーザーがA/B/Cを選び、Secrets変更禁止の例外範囲を明示承認するまでは**実Worker作成/上書き・Cron登録・新token登録はしない。承認済みの第93架空D1 REST部分とは分離する。
2. 承認後もまず新Worker操作APIの許可先を静的allowlistに限定し、プロビジョニング前に元2 D1/現全WorkerのREAD ONLY snapshotを採る。新Worker所有権不一致・読み取り不可・同名存在/権限不足は**変更せず停止**。
3. 新規Workerを実D1と接続、Cloudflare native D1Database.batch()のCAS/監査rollback・実Cron発火をSYN-onlyで観測。Cronは**UTC指定**であり、日本時間の25日00:00に相当する境界・25日後追加の再評価を別々に検証する。Cron設定変更の伝播遅延を含め、本物の発火を観測できなければ成功としない。[Cloudflare Cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)。
4. バックアップ/復元と削除/再照合が失敗したら**No-Go**。削除対象を「名前が似ているWorker」へ拡大せず、所有者・UUID・run-IDを照合して管理者判断に残す。
5. 本物のLINE OIDC/LIFF、既存業務Workerへの配備・47 API切替、実管理者/初期残高/本番はさらに別の承認が必要。

**第94工程の完了判定**は「オフラインの安全計画・試験・GitHubチェックポイント」に限る。Cloudflare Worker Cron/native の実証は完了条件に含めない。
