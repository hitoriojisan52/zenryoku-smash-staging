# Q29 T01 第5回隔離性能検証準備（大会資料容量倍増）
2026-12-31 06:26 JST。#731 / アプリ Draft #1282。既存の [T01 隔離証跡](Q29-T01-ISOLATED-PROVIDER.md) を維持。アプリ main 統合、共有検証、本番、実DB、LINE、リセットは禁止。全21実環境シナリオの CPU <8ms・wall <=15秒・データ保全・無料枠確認を完成条件とする。

## 第4回停止済み
- [run 52837604470](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52837604470) / 旧許可 8234306722。第4版 e205d5ac-7fbd-4b37-bd20-cf1466f0f62d、deployment 4f3f42b2-79eb-423d-bed6-e3de09b7e161。認証3回 CPU 5/7/4ms 成功。4回目 upload-begin HTTP200 CPU26msで厳格停止、ファイル本体未送信。[Dot代理記録](https://github.com/hitoriojisan52/zenryoku-smash-staging/issues/731#issuecomment-8234461636)。旧許可・旧受付ID・結果不明の再送、旧データ削除を行わない。
- アプリ候補固定 709fae6d268ddadc0f4c7b48bc6cbc5bd8a56589（Draft のみ）。専用entry BFFの共通認証/本番生成のゲート、canonical SQLの双方向完全一致と不一致時後続読取前の同一batch中断、固定actor/manifest/期限切れ確認の同一read batch、既存申請・認証・HMAC・書込み・結果不明条件を変更しない。ローカル実BFF 全414/21、普通22件結果一致、DB往復15→8（22件合計）、局所性能比較は実CPUを証明しない。独立P0/P1/P2=0。CI最終結果は別照合。

## 新隔離経路（PR専用・初版）
- `.github/workflows/t01-transfer-begin-smoke.yml` はPRのみ、execute=false、PINNED_BUNDLE=null。元の秘密・設定・既存リソース・経路・認証資格を変更しない。
- 先行4版全履歴、旧4th trace 4件と停止、固定旧3auth（未使用2、利用済1）とsession/window、1旧upload set/file、旧chunks/proofs/seals=0を照合。旧TTLと受付期限経過後のみ、新しい固定架空ID `-pdf-max-save-r5`（既存fixture、同じ対象大会・完全な旧PDF bytes）で限定動作。旧受付は通常の期限済み一時setの状態 open→expired のみ、元manifest/files全値・旧auth保持。旧一時bytesは0、既存業務データ削除なし。新versionのみ、SQLは固定SELECTのみ、アプリによる新架空試験以外の書込み/作成/削除なし。
- スモーク82回：真のappソース固定checkout＋限定fresh harness。先行実bundle 3本（第2/3同一hash）再構築照合。workflowから成果物の固定SHAを取得し、最終CI・独立レビュー・同一コメント初回・無料枠・排他・既存環境/版を確認後だけ別の新規単回を適格にする。最初のCPU不合格時も厳格に停止、再送なし。82回合格は全21完了ではない。
- ローカル4→5 mock（旧版・旧auth/受付、旧ID拒否、未知/不一致/権限/無料枠拒否）PASS。実BFF架空の新82回／PDF全SHA／旧記録保持／FK PASS。初版独立P0/P1/P2=0。実CPUは未測定。

## 固定成果物の照合（06:32 JST）
#1282 709fae6d268ddadc0f4c7b48bc6cbc5bd8a56589 のCI8/8合格、独立0。#1301 初版4f516cbe... CI3/3、[offline run 52843362055](https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/52843362055) offline163582354764/artifact18278577388/execute skipped。ZIP 8e22bb2145a1f4cf8b06db3633359885da4097f64f914b50fba3e4e15d247963、raw JSON dd872c8d937e516f24594a632d3b116d042cf45ef0229fc61e1e8cf665b57b9b、source b81dc1b857dcfee2d60c4f31bcd1e316d2af36552d06d75de5e2d6436a069aeb の3SHA一致。実CI bundleで旧4th保持と新PDF82架空合格、workerd82合格（実CPUなし）。新規固定コマンド・3YAML/JS一致、owner/初回/実行タイトル数/旧run+版+TTL/既存環境/排他/無料枠の全条件。候補経路の最終CI/独立確認後のみprovider-only main。未実行。

- 06:34 JST：固定pin差分 CI3/3 success（52844316454 offline, 52844316392 spec, 52844316443 continuity）, raw/source再生成完全一致。全21の残りを旧実測の再送なしで進めるため、成功時だけ厳密照合済み業務snapshot SHAと既存保全証跡SHAを記録する追加差分。実操作、実アプリ本体、scope/CPU/無料枠/結果不明のゲートは変えない。次のsegment開始前に実snapshot再照合する。
