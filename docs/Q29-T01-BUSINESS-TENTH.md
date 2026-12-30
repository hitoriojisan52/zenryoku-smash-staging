# T01 r10：アップロード開始のCPU負荷低減を隔離で測定

r9 #1307 run52861432952 / execute163644157503: 旧8版・架空登録保全、実seed ACK 論理4 / physical11 / read3646、r9 upload-begin HTTP200 / CPU19ms / wall1269msで既定CPU<8ms不合格。新規開始行はHTTP200で受理、後続0。再送禁止。

アプリ候補 #1282 draft b4cd772260b5a882ce3faf8d57c4607c29db440f（旧72c84b4967dedf789a391c51720087a926efce3bへ6ファイルCPU是正）。CI8/8、独立評価0。既定の認証・同時session/member/role/DB書込みfence、処理後再照合、developerルートの旧判定順、既存業務仕様を維持。ローカル426回帰、競合単一commit、82 PDF SHA、失効/権限変更 before/after拒否、D1呼出11→7、生成SQL完全一致。20ペアNode中央値CPU 8.961→7.728ms、4ペアworkerdサンプル中央値42.5→36（ローカル、ばらつき、実provider未確認）。

旧9版・旧8証跡・r9 seed ACK前後の確定SHAを使用。旧第四uploadは実r9開始時に期限切れ状態へ遷移、旧r9 upload/fileを固定操作・時刻・種別・サイズ・内容hash・状態で照合し、現在SHAを保全する（ログにない過去のバイト一致は主張しない）。r9の認証4行はACKのSHAと、実beginの許容window touchのみの差を確認。旧認証・履歴・業務件数・両旧uploadのchunk/proof/seal空を厳格確認する。新しいr10開始で旧r9の期限切れだけを許容し、旧第四の既存expiredを保持。旧データ削除・リセット禁止。

新しい隔離版、fresh架空4行、別操作ID r10と79業務測定のみ。候補b4...実ソースから新bundle、セッション発行に用いる第7版の実ソースは72c84...の別checkoutで正確なSHAを維持。旧全version/実到達GET canary/無料枠/排他/期限/単回を維持、線形catalogの同一batch strict seed、77 SQLのローカルworkerd実D1 read3834 / physical11 / logical4 ACK合格と模擬79を確認。旧要求は再送不可。

PIN null初版はactual起動不可。正式CI artifactの照合・固定・再CI・独立品質評価後のみ診断経路を統合。認証性能、全21の配備品質基準（CPU<8ms、wall<=15s）、通常検証は未合格。診断が合格しても本体統合・本番・実DB/LINE実通信・設定変更は禁止。authPerformanceEvidence:false / releaseGatePassed:false / full21CasePassed:false。

## 固定初版
PR #1308 head 527310b50d706d606a7a182650e4c5be13acf122、CI3/3（offline52865100688 job163656200478 execute skipped）。正式生成候補b4cd772...、旧setup72c84...。CI実local D1 77 SQL / 3836 read / 11 physical / logical4 ACK合格、架空実BFF79合格。独立評価0。artifact18287777238 ZIP a00743abd522a0229c16a51f2e79cb25f158e85210a07071b6c07d9d3d9f535d、JSON 5f3ad5c19a511a7be67062e314c7b01a521a127a89bb16285312da0de89b6a8d、source 9ee0e386680155f94ed7d08a5c4f8217ade708a7c08ce3954b084116a28d58c9、setup 662df9868786b1f8f2bac2f17ceb3e5768af2ef72fef41c60cbbe2220ae25750 を取得・再ハッシュ照合。fixture251 statements。正式な認証/全21ゲート未合格。
