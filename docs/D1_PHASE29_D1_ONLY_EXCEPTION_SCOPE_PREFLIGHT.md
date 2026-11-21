# D1第29工程：B承認 — フォーム原回答PIIの例外的削除はD1だけ、Google原本/バックアップ未解決

作成：2026/11/22。作業前main `c7f2e40831cb7a58d698ade4b7fbb5b9e21bf64c`。確認：`README.md`, `docs/SESSION_HANDOFF.md`, `docs/SPEC_PRIORITY_POLICY.md`, [第28工程の本人確認済み例外A](D1_APPROVED_FORM_HISTORY_PRIVACY_EXCEPTION_POLICY.md)、[第28工程設計・A/B提示](D1_PHASE28_EXCEPTION_PRIVACY_ERASURE_PREFLIGHT.md)、[第27工程管理者限定A](D1_APPROVED_FORM_HISTORY_ADMIN_ONLY_POLICY.md)、`d1-staging/analysis/phase28-*`・架空オフライン回帰、現20表候補`d1-staging/migrations/0002_business_skeleton.sql`。直前PR #198の統合SHAを確認。

## 今回ユーザーが確定した仕様

ユーザーは第28工程の保存先範囲 **B** を承認。例外マスキング/削除は、**将来のD1内の指定フォーム履歴ペイロードのみを設計対象**とし、Google原本とバックアップの自動操作・横断的消去機能を作らない。Google/バックアップを無視/消去済み扱いにせず、**未解決として管理**し、必要に応じて別の承認を求める。[B確定仕様](D1_APPROVED_D1_ONLY_HISTORY_ERASURE_SCOPE_POLICY.md)。

既承認事項：第26工程「13シート全回答を将来D1へ現役とは分離した参照専用履歴として保存する設計」A、第27工程「閲覧は現在有効な管理者のみ」A、第28工程「本人確認・対象行明示・管理者審査後の例外的なマスキング/削除管理機能の**設計**」Aを維持。既存Google原本/バックアップ/bkの無断変更なし、旧3シートサンプル全除外、会計/集金/出欠・退会や試合操作への副作用なし。

## 既存仕様とBの整合・重要な懸念

1. **部分的な削除を全面削除と誤報しない**：Phase28の仮PII vaultで`erased`を示しても、D1の選択行に限る。全スナップショット/全D1記録の網羅性、Google原本・バックアップの対応状態、D1の実物理削除証明を意味しない。Googleとバックアップは別々に`UNRESOLVED`で管理し、どの状態でも`overallDeletionComplete=true`を許さない。
2. **管理者・本人確認と保存必要性**：単にメールアドレスや氏名一致を根拠に処理対象を選ばない。同じメールアドレスで異名の複数参加、同名で異なる出欠の記録は独立した行として保全。サーバー検証済みの最新管理者権限と個々の申出者の確認、対象行特定、法的/会計的保全事由の審査、限定的実行確認、監査保存/再送対策が不足した場合は処理拒否。
3. **監査の確実性と完全性**：第28工程の単一SQLiteメモリトランザクションは、Cloudflare Native D1の実デプロイ/競合耐性、Google原本やバックアップの削除完了証明ではない。CASE/監査/選択行の状態一致を参照して「D1の**指定行の状態のみ**」を扱う。閲覧や例外処理の監査に元のメール・名前・備考・トークンを保存しない。
4. **保存期間と同意**：フォーム回答を何年間保管し、いつ管理者が不要性を見直すか、元同意/告知文で履歴移行・保管が適切に説明されているか未確定。第25工程時点の115行は実移行固定件数ではない。**ユーザーの第26工程「全行保存」承認があるため、保存年限を理由に現存履歴を無断一括削除することは不可**。期限を設計する際は会計監査・本人申出の例外と衝突しないことを確認する。

## 新設計（架空オフラインだけ）

| ファイル | 内容とテスト | 実環境への作用 |
| --- | --- | --- |
| `d1-staging/analysis/phase29-d1-only-scope-guard.mjs` | B確定スコープ`D1_ONLY`の定数、Google原本・バックアップ未対応、実D1書込/本番禁止。D1指定行の処理結果を報告する前に、仮の監査/更新原子コミット、対象行の再照合、操作種別の一致、再送対策を確認。**元本人情報を出力しない**。Google/バックアップを成功・書換え済みと主張する入力を拒否。 | なし |
| `tests/check-d1-phase29-d1-only-scope-guard.mjs` | JS模擬でD1指定行の削除/マスクを別表示し、部分更新、未認証、会計hold未解除、誤ったstatus、再送検証なし、Google済みやバックアップ済み偽装を拒否。どの返却値も`overallDeletionComplete=false`。 | なし |
| `d1-staging/analysis/phase29-d1-only-case-status-offline.sql` | Phase28の架空承認ケース・元行参照・監査・PII vaultに接続する**架空の別管理表**。処理範囲を`D1_ONLY`、Googleとバックアップをそれぞれ`unresolved`固定にし、指定対象全行の架空読戻し・監査が一致するまでD1指定行の処理済み状態に移行できない。状態の後戻り/無断修正/上書きは禁止。 | `analysis/`のみ |
| `tests/check-d1-phase29-d1-only-status-offline.py` | 既存20表DDL+第28工程の架空PII vault+第29工程の状態表をSQLite`:memory:`で検証。申請なし/監査なし/対象行未変更のまま完了を偽装する処理とGoogle/バックアップ済み偽装を拒否。同一メールを使う別人の履歴と現役会計を保持。 | なし |
| `.github/workflows/d1-phase29-d1-only-privacy-offline.yml` | 上記架空テストの専用GitHub Actions、認証不要でネットワークや実D1を操作しない。 | CIのみ |

**運用上の「削除済み」の厳密な定義は別途要確認**：現モデルで`D1_SELECTED_ROWS_APPLIED_OTHER_STORES_UNRESOLVED`と報告できる条件は、模擬的なケース/監査と対象選択行の反映を検証したというだけで、**実D1の全履歴内で本人情報が完全除去されたという証明ではない**。D1内部のバックアップ/Time Travel/ログ/レプリカや復旧時の復活リスクも実移行前に設計し、共有メール・複数版・保存期間と整合をとる必要がある。

## 次にユーザーが判断すべき事項：履歴保存期間の方針

ユーザーは「現行13シートの全フォーム回答を将来D1で参照専用保管する設計」を承認済みだが、**何年保管するか／何を起点に見直すか**は未承認。新しい閲覧/削除例外と保存期間の関係は業務仕様を変え得るため、勝手に3年・5年・無期限などを確定しない。

**A（推奨）— 明示的な保存期間と期限到来時の管理者審査を設計する**。年数/期限起点はユーザーが指定する。期限を迎えても**自動消去しない**。会計・保存の必要性、参加者の削除/訂正申出、Google原本未解決を管理者が評価し、別途承認した例外フローでのみ対応する。移行前の歴史的115行の保全を優先し、期限を使って勝手に除外しない。年数が未入力なら設計の最終決定を保留する。

**B — 固定の保存年数を設けず、定期的な管理者レビューを設計する**。定期レビュー周期（例：年1回）の選択は別途決定する。**無期限保有が適法・同意済みと推定しない**。Google原本の取扱い、収集目的/利用告知、法的/会計的必要性を確認するまで実データ移行No-Goを維持する。

いずれも元フォームの回答を機械的に捨てない。実D1個人情報コピー/マイグレーション/履歴閲覧API公開・本番は依然未承認、旧3シートサンプル除外、既存収支確定順・残高・退会/試合・47 GAS_ONLY API保護と性能/LINE拡張保留は維持する。**本判断の次工程では実移行前の同意・バックアップ/復旧の検証が必要**。

## PR・CI・配信実測

本文章作成時点では未確認。実測の後で追記する。GitHubや架空テスト成功を実Cloudflare D1/Googleの削除完了と誤って報告しない。


## 第29工程のPR/CI/Pages/Worker Builds実測結果（2026/11/22）

[PR #199](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/199) を検証用main `35969475215e8d15f65aebb215d59d488c0983b2` にsquash統合。

- 初回PR [Phase29 CI #44926197024](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926197024) は、SQLテキストを小文字にしてから大文字定数を探した**CIの照合ミス**でfailure。同ジョブのNode/SQLite機能テストは両方PASS。CIの定数照合を小文字に変更後、[Phase29 #44926272644](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926272644)、[schema #44926272621](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926272621)、[spec #44926272705](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926272705)、[Phase21 #44926272725](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926272725) は**全success**。修正前の失敗ブランチはmainへ統合していない。
- main [Phase29 #44926323744](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926323744)、[Phase21 #44926323648](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926323648) **success**。[Pages #44926323234](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44926323234) **build/deploy/report-build-status 全job success**。[既存Worker Builds](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds/040a6898-3c90-4404-9562-70d8d927b97d) はGitHub check run **completed/success**。
- **実Googleの原本/バックアップ、Cloudflare実D1データ/SQL、実個人情報の移送・削除/変更、履歴の実Worker/LINE API公開、本番は未実施**。架空オフラインの成功は全D1・Google・バックアップの消去証明でない。ユーザーに次の**保存期間A/B**の業務判断を提示するまで、実データ移送No-Goを維持。


## 第30工程（2026/11/22）：ユーザーが保存期間のAを承認

本資料で提示した「A 固定期間を設け、期限到来時に管理者審査」「B 固定期間を設けず定期レビュー」はユーザーが**Aを承認**したため判断済み。**保存年数と起点は次に確認する未決定2項目**。過去のA/B選択待ちは履歴であり、最新の[確定仕様](D1_APPROVED_FORM_HISTORY_FIXED_RETENTION_REVIEW_POLICY.md)、[第30工程の架空検証](D1_PHASE30_FIXED_RETENTION_REVIEW_PREFLIGHT.md)、[ACTIVE_TASK](ACTIVE_TASK.md)を参照する。期限到来後も自動消去/除外なし、実D1移送/本番未承認。
