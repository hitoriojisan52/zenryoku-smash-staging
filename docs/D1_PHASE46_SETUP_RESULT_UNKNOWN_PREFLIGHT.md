# 第46工程：初期管理者／初期openingの結果不明時に新規書込みを禁止する架空復旧契約

2026-11-22。基準: [ACTIVE_TASK](ACTIVE_TASK.md) / [SESSION_HANDOFF §189](SESSION_HANDOFF.md) / [Issue #219](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/219) / [#227](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/227) / [本小タスク #276](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/276)。

## 何が確定済みで、何を改善するか

第45工程は専用固定Worker・run-ID新規D1のみで native CAS / 架空HTTPS BFF / SQL export→別D1 restore / disabled・Secrets0・削除・元2D1不変を **Actions #44981015492** で実成功。これは **Phase39 初期管理者/初期openingの実配備・実ブラウザ/LINE本人・本番移行の証明ではない**。

Phase39は監査と操作IDのatomic write候補、Phase41は本人認証後のREAD ONLY結果照合候補。Phase41が返す `202 pending_or_not_found` は、書込み失敗ではなく「まだ観測できない（後から確定する可能性）」である。現APIは照合の読み取りにとどまり、クライアントで自動再送を禁止する状態管理が未実装だった。また監査JSONの初期opening日付/金額・世代番号の厳密照合が不足していた。

## 第46工程の独立候補

1. `d1-staging/phase41/operation-result-api.mjs`：コミット監査を `200 committed` と返す前に、初期管理者 `generation=1`、初期opening `generation=2`、厳密な `OPENING-UUID`、実在する `YYYY-MM-DD`、明示された非負安全整数円をチェック。監査破損・型不正は **503 audit_unavailable** に倒す。本人と操作ID・現在管理者の照合等の旧保護は変更しない。旧47 APIには依然 import されない。
2. `d1-staging/phase46/unknown-result-recovery-offline.mjs`：**非配備、通信しない純粋状態機械**。Phase39保存の結果が不明な場合のみ一時的チケット作成。元の操作区分/操作ID/初期日付/明示金額を固定し、Phase41 `200 committed` の対象、世代、日付、金額を照合。 `202` /通信失敗/検証済み一時503は**同一操作IDのREAD ONLY再照合だけ**を最大4観測まで許す。認証失効・別操作者・404、監査異常・不正200・4回未確定では**人手による監査照合へ停止**。**新しいoperationId発行、元POST自動再送、結果不明の成功表示はいかなる状態でも許さない**。
3. 状態オブジェクトはメモリー専用の短寿命・不変・生成元照合付き。LINE token、セットアップ鍵、subject、Cookie、氏名、監査HMACを保持しない。初期openingの架空日付/金額だけテスト中に保持する。ブラウザー終了でチケット喪失した場合、自動再構成／再送しない。復旧するには将来別途承認済みの安全な照合導線が必要。
4. `tests/check-d1-phase46-unknown-result.mjs`：本物のPhase41関数を架空DB/架空LINE claimsアダプタで呼び出し、`202→200`、監査破損→503、本人不一致403、金額/日付/ID不一致拒否、4回上限、401/403/404、原操作再送禁止等を検証。外部通信0。Phase39/41/44/45・47 GAS_ONLY・会計確定順/退会/試合回帰は専用オフラインCIで実行する。

## 未実装／明示的No-Go

- 将来の同一origin認証済みBFFセッションで、**本人と現在有効な権限をサーバー側で再照合して**Phase39書込・Phase41読取をどうつなぐかは未実装。Phase45の架空Cookie試験を実LINE/ブラウザー接続の証明としない。
- モバイル物理断中・再起動後の操作ID安全保持/復旧、処理中の遅延commit境界、最終的な手動監査UI、初期管理者/実opening実登録、長期暗号化バックアップ・鍵管理/RPO/RTO、実Web OIDC nonce/PKCE、実機確認は次工程/別承認。
- **禁止**：旧Sheets/Form読取/コピー/移送、現47 GAS_ONLYのD1切替、既存業務Worker/GAS/2D1/LINE/LIFF/本番への配備・設定・書込み。未統合PR #42/#96/#100/#102を保護。

## 検証区分

第46工程はオフラインPR/CIのみ。**GitHub上のコード・CI成功はCloudflare実D1/実Worker・実スマートフォンの成功を意味しない**。配備/実認証/本番はすべて未実施・未承認。CI未終了なら未検証と記録する。
