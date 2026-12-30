# T01 第7回：認証負荷局所是正後の隔離実測候補
第6回 run52849018638 は期待版088e41d2…のGET canary一致・認証challenge 4ms合格で旧版403解消を実証。認証exchange 200/20msで厳格停止、ファイル要求0。旧6版/実3相関イベント、新しい認証challenge・browser・session/window、旧open uploadを保持。結果再送なし。

本体Draft #1282 新候補72c84b4967dedf789a391c51720087a926efce3b。LIFF exchangeで有効browserとwindowの読取2→1、同一audit HMAC keyを再利用。本人確認・token/claim/browser/window CAS・期限・旧session失効・CSRF・既存role/権限の維持。独立P0/P1/P2=0、local BFF 82/PDF SHA、通常１６差分、同ブラウザ再認証、競合401合格。Node 6組×60再認証のローカルCPU中央値3.898→3.649ms、D1要求5→4。Workerd samplingは改善未確認（11→13.5 samples中央値）。実Cloudflare CPU改善は未証明。無料10msの実環境でも通常性能を確保するため、8ms未満の既存基準を緩和しない。

本経路は前回成功した期待版相関canaryと旧6版/固定ログ/保全を組み合わせ、新たなr7のみ許可。旧第6認証2要求・canary1件の実証、旧第4等の証跡・形状digestを固定比較、第6認証状態はACK/時刻/関係/件数照合から今回のdigestを作り、最終保全照合に使用。過去未観測の値を再構築しない。新versionの登録前に新候補の実ソースからbundleをCIで再構築・digest固定し、CI8/8、独立評価、無料枠・排他・単回owner条件がすべて合格した場合のみ新単回実測。旧要求を再送しない。canary後のapp CPUは冷間第一app証明ではない。

#1282のmain統合・普通検証・本番・実DB・LINE・旧隔離削除は全21件実測／整合性／無料枠合格まで禁止。PDF成功だけでは完了扱いにしない。

初版 CI run52851968298 / artifact18283070792：固定候補の実bundle `662df9868786b1f8f2bac2f17ceb3e5768af2ef72fef41c60cbbe2220ae25750`、JSON `73c5894fec237147d71a38eeae04fb7ddfa0a45d92e9c10ecb1947851f95c98d`、ZIP `e9ca4ff29d07456def9b2612149ec0626a03d944c7bc3131db0ada11f08a3f68` 一致。fixture251文。最終PIN固定と同一候補CI再確認を条件とする。
