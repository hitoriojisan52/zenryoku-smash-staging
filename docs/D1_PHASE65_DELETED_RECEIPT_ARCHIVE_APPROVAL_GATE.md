# 第65工程完了後・Issue #341：日程削除済み領収書参照と復旧アーカイブの仕様判断

2026/11/22。第63工程 #333=A「既存承認済みGoogle Drive維持／既存ファイル・共有・ACL不変更」、第61工程 #318=B「退会処理中HMAC追加保持なし」・#319=A「有効会員fenceとadmin flag分離」は確定済み。**これらの既存承認は変更しない**。

## 判断が生じた確定ソース
- 現GAS `scheduleArchivePrepare_` は日程削除の前に schedule/ledgerRemoved/ledgerBefore/8関連タブを`日程削除アーカイブ`に保存する。ledgerには領収書のファイル参照がある。中断時も履歴を保持し、確定済み残高は変更できない。
- Phase63 #333=AはDriveそのものを変えないことを承認。Phase65 [架空削除テスト](../tests/check-d1-phase65-schedule-delete-offline.py) は同一架空SQLiteでimmutable snapshot、削除、監査、確定済み残高保護を1transactionとした。未完了の`p63_receipt_intent`は外部Drive証拠の孤立を防ぐため強制削除せず、fail-closedとした。**このSQL/状態は実Cloudflare D1に適用していない**。
- 削除済み日程のアーカイブは氏名・出欠・集金・申請者情報・領収書参照ID等を含み得る。新D1に同じ情報を無期限に残してよいか、運用担当だけがREAD ONLY閲覧できるべきかが未判断。現GASの復旧可能性とPII最小化が衝突する。

## 方式A（既存仕様優先・推奨）
削除時の元業務行/関連8系統/領収書**参照ID・必要最小限の添付メタ**を将来の新D1の不可変復旧アーカイブに保持。実ファイルは承認済みDriveに残し、ACL/共有/旧ファイルをいじらない。管理者が必要時にREAD ONLY調査できるが、一般参加者の画面やAPIには削除済み日程を出さない。削除済み領収書の新たなダウンロード/直接URL発行/自動復元/自動消去は実装しない。保持期限と最終削除手順は**別途明示判断するまで未確定**とする。

長所：旧GASの削除前snapshot/復旧証拠と整合。短所：退会HMACとは異なる性質の、日程削除に関わる個人情報と外部Drive参照IDを新D1にも保存する。管理者権限/閲覧監査/秘密情報のバックアップ・復元・廃棄管理を正式実装前に要検証。

## 方式B（削除後PII最小化）
アーカイブは操作ID・件数・非識別的ハッシュなどの最小メタのみ。参加者/集金/申請者/旧ファイルの参照IDを削除後に新D1へ残さない。Drive実体/ACLは保持する一方、削除済み日程の詳細復旧や領収書の再照合が困難になる。**領収書添付済みまたは未完了の外部保存がある日程の削除は、別の安全な保全手段が承認されるまで拒否**する。

長所：新D1に保持するPIIが少ない。短所：現GASの全関連情報snapshotを維持できないため仕様変更であり、運用上削除操作ができないケースが増える。

## 承認の射程と未実装
本件の選択は**新D1で新規登録された日程の削除アーカイブ保管方式のみ**を確定する。旧Sheets/Formからのデータ移送は禁止。新D1実schema/DDL・実Cloudflare Worker・実Google Drive補助API/実添付・新APIへ47 GAS_ONLY切替・実LINE/OIDC・実管理者/初期金額・本番の権限は全く与えない。実D1への最終適用前に、旧GASと同じ操作/表示/監査、バックアップと保管期間、本人の権限失効/退会を再検証する。

## GitHub証拠
第65工程 [Issue #339](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/339) / [PR #340](https://github.com/hitoriojisan52/zenryoku-smash-staging/pull/340)。初回テストはSQLite COUNTのfetchone tuple比較ミスでfailure→テストのみ修正後、最終PR4/4成功・コードmain `7f790bdd4edf8402e480224187de18bbb0e34702`。main [Pages #45013204856](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/45013204856) completed/success。**実native D1/Worker/Drive/LIFF成功ではない**。

[判断待ちIssue #341](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/341)
