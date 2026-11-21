# D1第27工程：履歴参照は管理者限定（承認済み）・退会/削除申出の取り扱い事前設計

調査・開発日：2026/11/22。GitHub最新main確認 `59be1f6984f09f80639b7388a72101ed04e484d4`。README、`docs/SESSION_HANDOFF.md`、[仕様優先順位](SPEC_PRIORITY_POLICY.md)、[保存方式A](D1_APPROVED_13TAB_FORM_HISTORY_POLICY.md)、[第26工程](D1_PHASE26_APPROVED_HISTORY_DESIGN.md)、`gas-staging/コード.gs`、`gas-staging/AccessAndGuestV160.gs`、`phase26-history-read-guard.mjs`を参照。

## ユーザーが確定した事項と業務影響

- 今回のユーザー回答は **A：D1のフォーム回答参照専用履歴は管理者だけ閲覧可能**。第26工程の暫定admin-onlyを[正式確定仕様](D1_APPROVED_FORM_HISTORY_ADMIN_ONLY_POLICY.md)に引上げ、B「当番担当にも開放」を却下。承認は**データ保存方法と閲覧権限の設計**のみ。
- 管理者だけの閲覧は、既存の参加者一覧や当番操作と**別の個人情報露出領域**である。既存`member_`は現在有効なメンバー行により`role='admin'`を判定するため、将来のD1実装も同じ現役状態・現行権限マスタと照合し、退会・権限解除・利用停止直後は閲覧拒否する。一般/当番/ビジター/未認証を全拒否。
- 画面のロール表示・クエリ・sessionStorage・古いJWT claims/LINEプロフィールを管理者権限の根拠にしない。**各読み取りリクエスト、ページ送り/検索単位でサーバーにて現在有効な管理者権限を再照合**する必要がある。相違や一意性が確認できないときも拒否。
- 実歴史回答は**元フォームのA:G全7列で個人情報・備考・代理登録の可能性を含む**。本承認で全データの公開やメールアドレスのログ出力を許可していない。履歴閲覧APIは作成しない。

## 第27工程のオフライン実装

| 追加ファイル | テスト目的 | 本番適用 |
| --- | --- | --- |
| `d1-staging/analysis/phase27-admin-history-access-offline.mjs` | 架空の認証済みLINE会員・現在有効な管理者会員マスタを**毎リクエスト**突合。なりすましrole入力、元管理者の降格・退会・重複会員、トークン未検証を拒否。監査メタのみを出力し実データを返さない | **未接続** |
| `tests/check-d1-phase27-admin-history-access-offline.mjs` | 管理者のみ許可、一般・当番・欠員・無効・降格・連続2ページの再チェック、偽装・不正ページ拒否、返却元回答ゼロを自動確認 | 完全架空 |
| `d1-staging/analysis/phase27-history-read-audit-offline.sql` | 架空・監査イベントID、管理者ID、スナップショット参照、許可/拒否、サーバー時刻だけを保持する仮テーブル。メール/氏名/LINE ID/備考/本文は保管しない。UPDATE/DELETE/REPLACE/IGNOREを拒否 | **非migration / 未適用** |
| `tests/check-d1-phase27-history-read-audit-offline.py` | SQLite `:memory:`で架空ログの許可・拒否両件を保持し、形式の矛盾・物理削除・上書き拒否を確認 | 完全架空 |
| `.github/workflows/d1-phase27-admin-history-audit-offline.yml` | 認証情報不要・ネットワーク通信/実D1/Google読み書き無しのCI | 検証用GitHubのみ |

**重要な限界**：オフラインの信頼済み認証フラグ・管理者マスタは**架空の模擬引数**。実際のLINE token真正性、最新会員マスタの取得、Cloudflare D1/Worker認可、ログの実保存/公開前の監査成功、画面の非表示、同時権限変更との排他、バックアップの削除運用はまだ未実装。設計案の`mustWritePrivateAuditBeforeReturningData=true`は将来の実装要件であり**実監査済みの意味ではない**。SQLiteのトリガーだけではDB管理権限者に対する不可変性を保証しない。

## 個人情報に関する関連資料の確認と不足

Google Drive上の「全力☆スマッシュ 個人情報の取り扱いおよびSNS・Web掲載に関する同意書（回答）」の、既存の「フォームの回答 1」の**A1:L1見出しだけをREAD ONLY確認**した。見出しは、タイムスタンプ、メールアドレス、氏名、**活動風景（写真・動画）の公式HP・SNS掲載**、**名前の公式HP・SNS掲載**、**掲載可能なニックネーム/イニシャル**。個別の同意回答・氏名・メールは読まない。**この見出しだけからは、別フォームの出欠回答のD1長期保存・目的外利用・保管期限・退会/削除申出時の取り扱いの同意があるとは確認できない**。同意書原本の説明文・現時点の運用細則は未確認。SNS掲載への同意と会計/出欠記録の移送・保持の適法性を混同しない。

現行13シートのフォーム回答115行（うち過去73行）は2026/11/21のREAD ONLY時点の値であり、実移送前に再検証が必要。**回答メール=参加者IDと断定せず**、同一メールで異名6組・同名反対出欠1組の内容は本履歴の参照用として別々に残す。会員退会で過去会計/集金/試合まで削除しない現行ルールとも整合を保つ。

## 次のユーザー判断：退会・本人の個人情報削除申出への対応方針

第26工程の**「元回答は通常の閲覧・編集操作では不変」**と、退会者本人からの個人情報削除・訂正申出は別問題。独立履歴の参照専用設計と既存退会/会計履歴保持ルールを守りつつ、管理者による例外的な取り扱い方針を承認してから設計する。**どちらも退会を契機に自動一括削除はしない**。同メールが複数人の代理申込となっている可能性があるのでメールだけによる削除判定は禁止。

- **A（推奨）**：元回答は原則参照専用に保管しつつ、本人による削除・訂正申出などがある場合に限り、**管理者による本人/対象回答の特定と保存義務/業務必要性の確認**を経たうえで、対象のメール・氏名・備考等を専用の管理操作でマスキング/削除できる**例外フローを設計**。元行番号や受付事実・監査記録は目的に必要な範囲で残す。**元の未匿名化値を永続版・バックアップに無条件で残さない方法**も別途設計・承認が必要で、現時点では実行しない。退会そのものだけでは自動匿名化しない。
- **B**：この工程では**例外的なマスキング/削除機能は設計せず**、削除・訂正の申出があれば原Google履歴も含めた個別の管理者対応と法令・業務上の保存必要性の判断を別途行う。**削除申出を拒否する方針や無期限保存を承認したことにはしない**。D1の実移送/本番公開は削除申出時の取り扱いが別途決まるまでNo-Goを維持する。

どちらを選択しても**現フォームデータとバックアップをいま変更しない**。保存年数、同意/通知の必要性、他の参加者情報を巻き込まない照合手段、退会会員の会計監査証跡保護、限定開示/監査の運用、実データ複製/移送、本番は別の事前判断を要する。**閲覧ロールは管理者だけで確定済み**なので再選択不要。

## 完了・未完了（CI/反映）

この文章の作成時点でPR、CI、Pages、Worker Buildsは未確認。結果を実測後に引き継ぎへ追記する。**実Google原本の編集・コピー、Cloudflare D1実SQL・実PII、GAS/Worker/LINE/LIFF、本番変更を実施済みと記述しない**。


## 第27工程PR/CI/main/Pages/Worker Buildsの実測（2026/11/22）

[PR #195](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/195)を検証用main `5eeee96a27aeca8e6edae1b0155c8e1c9d064460` にsquash統合。

- PR [Phase27 #44924168969](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924168969)、[schema #44924168917](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924168917)、[spec #44924168961](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924168961)、[Phase21 #44924168902](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924168902) **全success**。
- main [Phase27 #44924242866](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924242866)、[Phase21 #44924242897](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924242897) **success**。[GitHub Pages #44924242414](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44924242414) **build/deploy/report-build-status全成功**。[既存Cloudflare Worker Builds](https://dash.cloudflare.com/5817f07a73dbb56011012074ce1b11c5/workers/services/view/zenryoku-smash-staging-api/production/builds/b36f7c54-9a83-4afe-8461-a738771d6869)は**completed/success**を実測。
- 今回の変更はGitHubの設計資料と架空のローカルSQLite/JSテストだけ。実Google行/同意回答個票は読取/コピー/移送なし（同意シートのA1:L1見出しのみREAD ONLY）、Cloudflare実D1 SQLや実PII・GAS/Worker業務ソース・LINE/LIFF・本番反映は**未実施**。**管理者だけ閲覧の設計は正式承認済み**、本人削除・訂正申出の例外フローA/Bと保存期間・原本同意は未決定。


## 第28工程でユーザーが例外処理設計Aを承認（2026/11/22）

本資料で提示した削除/訂正申出の例外フローA/Bは**Aが明示承認されたため決定済み**。通常のフォーム回答履歴は参照専用、管理者だけ閲覧、本人と対象回答を確認し保存必要性を審査した例外的な個人情報マスキング/削除の**設計**を進める。第26工程の元7セル不変JSONは例外処理で元値が残存する不整合があるため、新しい**出典索引＋例外消去可能な私的ペイロード分離案**をオフラインで試験する。最新[確定仕様](D1_APPROVED_FORM_HISTORY_PRIVACY_EXCEPTION_POLICY.md)、[第28工程設計と次のユーザー判断](D1_PHASE28_EXCEPTION_PRIVACY_ERASURE_PREFLIGHT.md)。Google実データ/バックアップ/Cloudflare実D1/本番/公開APIの変更は未承認。**次の判断は他の保存先まで例外フローの設計範囲に含めるか**であり、今のA/Bを再質問しない。
