# T01 第9隔離業務診断：同時照合の読取り性能是正

#1305実行 run52856814458 は期待版canary CPU0ms/wall1msの後、架空4行登録結果不明で停止、業務0。#1306 読取り限定 run52859864171 / execute163638477037 により、架空4行全ての正確なcommit、旧認証・資料履歴SHA、対象業務表の件数一致を確認。読取923、書込0、version変更0。旧要求は永久に再送不可、以前の認証情報を復元・再利用しない。

ローカル実workerd D1架空fixtureで旧51文の同時catalog照合を再現。66,599 read / 11 physical write / 論理4行、ACK読取り上限10,000に抵触。原因候補として旧catalogの相関副問合せを固定件数・BINARY順・同じ全定義の分割JSON完全一致に変更。旧7版fixtureで3,492 read、8版の追加架空4行保持fixtureで59文 / 3,635～3,636 read / 11 physical / 論理4行、ACK合格。旧行・同数trigger差替・内部名trigger・遅延取消・重複・ACK不明・不正な到達証明/期限拒否を維持。実providerの読取実数は未取得のため原因断定はしない。

新案は旧8版、旧4行、旧upload2行、既存catalogと業務件数を厳格固定。失敗runと読取り成功runの正確なjob・log/hash・時刻を先に照合。新しいversion/秘密/実BFF架空認証4行を別物として生成し、一度だけ同じ隔離DBに追加。旧行を一切削除せず、既存の期限切れupload状態変化のみ承認済み範囲で許容。認証routeを露出しない新独立r9 PDF操作ID、実版canary、strict79回のCPU<8ms/wall<=15s、完全SHA・旧証跡確認を維持。標準CIにローカルMiniflare実D1の同時照合メタデータ上限の回帰試験を追加。

この診断は認証性能や全21実測品質ゲートの代用ではない。authPerformanceEvidence:false / releaseGatePassed:false / full21CasePassed:false。本体#1282 draftを維持し、通常検証への配備、本番反映、実DBアクセス、LINE通信、資産作成・削除・設定変更・課金は禁止。初版はPIN nullで実環境起動不可、正式CI artifact SHA検証・固定・独立評価後、診断経路のみ統合する。
