# #1267 本番 3回ボーナス限定移行（GEN8）

承認 8141789875（整備、架空試験、CI、独立レビュー1回）。通常補正 #1276 の本番 run52240425960 / record8141724117 成功、V30、22件+64、残不一致0。残る3回式差額は予測5名15枚、各3枚。実付与、本体配備、main統合は別承認。

## 固定条件と実行順

1. 本PRの固定HEAD CI・独立品質評価合格、復旧互換候補 revision 56e3f6e87de7834b2b3247b7eb5b9c1a0212f39f / tree 8a913a27165034b451bca36e5a5558831b59f6c5 の既存ソース差分・ビルド・架空移行済DBの報酬/全体照合を確認。旧V30そのままへの切戻しは禁止。復旧候補は新規全員付与・直接追加の導線なし、3回式の既存受領証解釈は保持。実復旧には別承認、稼働対象・互換・排他・同一データ確認等の既存条件。
2. 別承認で候補をmain統合し、既存本番配備（workflow442113753、owner本人、初回、固定main、既存V30ハッシュ、既存00:00 JST起動境界維持）。V31配備だけでは3回式にならない。稼働版31・同一applicationRevision・バージョン/配備ハッシュ・既存健全性・無料枠・旧5式の状態を確認。失敗時は移行禁止。未確認の環境変更なし。
3. 固定mainと本番V31成功runを、次の**新規不変owner Issue #1267 コメント**で記録（JSON、正確な値を使う）。
```
{"kind":"zs-prod-bonus-v31-release-proof-v1","releaseRun":<successfulRun>,"revision":"<main>","activeVersion":31,"versionHash":"<confirmedHash>","deploymentHash":"<confirmedHash>","compatibleRevision":"56e3f6e87de7834b2b3247b7eb5b9c1a0212f39f","compatibleTree":"8a913a27165034b451bca36e5a5558831b59f6c5"}
```
4. 別の実行承認記録（実配備と実付与の承認は一括取得可、実行順序は分離）：
```
{"kind":"zs-prod-bonus-v31-activation-approval-v1","approval":"3回ボーナスへの切替・差額チケット15枚の本番限定付与を承認する","revision":"<main>","recoveryRun":52240425960,"releaseRun":<successfulRun>,"releaseRecord":<step3 comment id>,"versionHash":"<confirmedHash>","deploymentHash":"<confirmedHash>","eligible":48,"creditedMembers":5,"bonusAdd":15,"bonusRemove":0,"compatibleRevision":"56e3f6e87de7834b2b3247b7eb5b9c1a0212f39f","compatibleTree":"8a913a27165034b451bca36e5a5558831b59f6c5"}
```
5. 本人操作可能時のみ activationPermitFor で、新しい1h以内の単回owner permit（workflow/runNumber/固定SHA/step3,4コメントID/本番ハッシュ等）を発行し、本人投稿を照合した上で、production-bonus-activate-once.yml の main / expected_sha / permit_record / 本人Environment承認。旧permit・別run・他環境・異なる件数/総数不可。既存REST保護・APAC・対象version/DB binding/排他・無料枠/再送禁止。
6. 固定の同一トランザクションで旧5式の全資格者、既存補正0、全証跡・旧5式・不一致0、48名/非対象0/離脱履歴0、5名+15（最大3）を厳密照合。5個別受領証と5正数ジャーナル、管理版+5、全員残差0を照合し、グローバル受領証・管理版+1、全員3回式・残高/受領証の整合を確認。不一致時はロールバック。追加DB参照なし、個人情報出力なし、同一バッチ13 SQL文の1 POST。会計・日程・LINE・Worker設定変更なし。
7. 結果集計のみ確認: PROD_BONUS_ACTIVATION_INTENT / RESULT。activeVersion31 / creditedMembers5 / bonusAdd15 / bonusRemove0 / normalAdd0 / normalRemove0 / bonusEvery3 / memberReceipts5 / globalReceipts1 / batchCalls1 / rowsRead<=1,000,000 / rowsWritten<=1,000。結果不明は絶対再送せず、必要最小限の別承認読取で照合。実機確認はチケット表示・3回式・全員一括付与・ビジター直接追加、実データ書込みやLINE送信を要求しない。

## 検証
既存本番診断・補正コードを再利用。48名架空SQLiteで先行通常+64、5名+15、現在・復旧互換ソースの実報酬処理を同一移行済DBに適用し追加/取消0、双方の実配備照合bad=0を確認。予定変化、強制事後失敗、再実行を拒否、台帳・管理受領証の原子性を試験。mock HTTPで旧permit/旧版/誤った成功run、承認・対象ハッシュ・CI復旧候補pin、無料枠、途中失敗、結果不明を拒否。固定互換候補のオフライン通常ビルド・実workerd・witnessは新CI内で検証。実環境操作なし。
