// N/R 80-card refresh candidate. Not connected to production or staging execution.
// 2026/11/27 user explicitly permits acquired cards' names/art to change by existing ID.
// Reuse N-01..24 and R-01..12; append N-25..50 and R-13..30. Never delete/rekey inventory or receipts.
// Current names/art may have been edited by an authorized developer; capture them as compare-and-swap preconditions.
// Managed-card overrides must also be checked by the integration layer before applying any change.
export const NR_CATALOG=Object.freeze([
  {
    "displayNo": "N-01",
    "rarity": "N",
    "cardId": "N-01",
    "name": "シャトル",
    "artKey": "NR2-N-01",
    "legacyCardId": "N-01",
    "artBrief": "白い羽根とコルク"
  },
  {
    "displayNo": "N-02",
    "rarity": "N",
    "cardId": "N-02",
    "name": "ラケット",
    "artKey": "NR2-N-02",
    "legacyCardId": "N-02",
    "artBrief": "青い細身のラケット"
  },
  {
    "displayNo": "N-03",
    "rarity": "N",
    "cardId": "N-03",
    "name": "シューズ",
    "artKey": "NR2-N-03",
    "legacyCardId": "N-03",
    "artBrief": "屋内用シューズ"
  },
  {
    "displayNo": "N-04",
    "rarity": "N",
    "cardId": "N-04",
    "name": "グリップ",
    "artKey": "NR2-N-04",
    "legacyCardId": "N-04",
    "artBrief": "青いグリップテープのロール"
  },
  {
    "displayNo": "N-05",
    "rarity": "N",
    "cardId": "N-05",
    "name": "ガット",
    "artKey": "NR2-N-05",
    "legacyCardId": "N-05",
    "artBrief": "白いガットのコイル"
  },
  {
    "displayNo": "N-06",
    "rarity": "N",
    "cardId": "N-06",
    "name": "ラケットバッグ",
    "artKey": "NR2-N-06",
    "legacyCardId": "N-06",
    "artBrief": "細長いラケットバッグ"
  },
  {
    "displayNo": "N-07",
    "rarity": "N",
    "cardId": "N-07",
    "name": "ユニフォーム",
    "artKey": "NR2-N-07",
    "legacyCardId": "N-07",
    "artBrief": "白と青のスポーツウェア"
  },
  {
    "displayNo": "N-08",
    "rarity": "N",
    "cardId": "N-08",
    "name": "リストバンド",
    "artKey": "NR2-N-08",
    "legacyCardId": "N-08",
    "artBrief": "青白のリストバンド"
  },
  {
    "displayNo": "N-09",
    "rarity": "N",
    "cardId": "N-09",
    "name": "タオル",
    "artKey": "NR2-N-09",
    "legacyCardId": "N-09",
    "artBrief": "折り畳んだタオル"
  },
  {
    "displayNo": "N-10",
    "rarity": "N",
    "cardId": "N-10",
    "name": "スポーツドリンク",
    "artKey": "NR2-N-10",
    "legacyCardId": "N-10",
    "artBrief": "透明ボトル"
  },
  {
    "displayNo": "N-11",
    "rarity": "N",
    "cardId": "N-11",
    "name": "シャトルケース",
    "artKey": "NR2-N-11",
    "legacyCardId": "N-11",
    "artBrief": "筒型シャトルケース"
  },
  {
    "displayNo": "N-12",
    "rarity": "N",
    "cardId": "N-12",
    "name": "膝サポーター",
    "artKey": "NR2-N-12",
    "legacyCardId": "N-12",
    "artBrief": "膝用サポーター"
  },
  {
    "displayNo": "N-13",
    "rarity": "N",
    "cardId": "N-13",
    "name": "ネット",
    "artKey": "NR2-N-13",
    "legacyCardId": "N-13",
    "artBrief": "ネットの織り目と白帯"
  },
  {
    "displayNo": "N-14",
    "rarity": "N",
    "cardId": "N-14",
    "name": "ネットポール",
    "artKey": "NR2-N-14",
    "legacyCardId": "N-14",
    "artBrief": "支柱と台座"
  },
  {
    "displayNo": "N-15",
    "rarity": "N",
    "cardId": "N-15",
    "name": "コート",
    "artKey": "NR2-N-15",
    "legacyCardId": "N-15",
    "artBrief": "単独コートの俯瞰"
  },
  {
    "displayNo": "N-16",
    "rarity": "N",
    "cardId": "N-16",
    "name": "体育館",
    "artKey": "NR2-N-16",
    "legacyCardId": "N-16",
    "artBrief": "体育館全景"
  },
  {
    "displayNo": "N-17",
    "rarity": "N",
    "cardId": "N-17",
    "name": "スコアボード",
    "artKey": "NR2-N-17",
    "legacyCardId": "N-17",
    "artBrief": "得点板"
  },
  {
    "displayNo": "N-18",
    "rarity": "N",
    "cardId": "N-18",
    "name": "コートライン",
    "artKey": "NR2-N-18",
    "legacyCardId": "N-18",
    "artBrief": "白線の接写"
  },
  {
    "displayNo": "N-19",
    "rarity": "N",
    "cardId": "N-19",
    "name": "モップ",
    "artKey": "NR2-N-19",
    "legacyCardId": "N-19",
    "artBrief": "フロアモップ"
  },
  {
    "displayNo": "N-20",
    "rarity": "N",
    "cardId": "N-20",
    "name": "ベンチ",
    "artKey": "NR2-N-20",
    "legacyCardId": "N-20",
    "artBrief": "体育館のベンチ"
  },
  {
    "displayNo": "N-21",
    "rarity": "N",
    "cardId": "N-21",
    "name": "スマッシュ",
    "artKey": "NR2-N-21",
    "legacyCardId": "N-21",
    "artBrief": "オーバーヘッドの打球"
  },
  {
    "displayNo": "N-22",
    "rarity": "N",
    "cardId": "N-22",
    "name": "ジャンプスマッシュ",
    "artKey": "NR2-N-22",
    "legacyCardId": "N-22",
    "artBrief": "ジャンプして打つ選手"
  },
  {
    "displayNo": "N-23",
    "rarity": "N",
    "cardId": "N-23",
    "name": "クリア",
    "artKey": "NR2-N-23",
    "legacyCardId": "N-23",
    "artBrief": "高く深い軌道"
  },
  {
    "displayNo": "N-24",
    "rarity": "N",
    "cardId": "N-24",
    "name": "ドロップ",
    "artKey": "NR2-N-24",
    "legacyCardId": "N-24",
    "artBrief": "後方からネット際へ"
  },
  {
    "displayNo": "N-25",
    "rarity": "N",
    "cardId": "N-25",
    "name": "カット",
    "artKey": "NR2-N-25",
    "legacyCardId": null,
    "artBrief": "ラケット面を切る動作"
  },
  {
    "displayNo": "N-26",
    "rarity": "N",
    "cardId": "N-26",
    "name": "ヘアピン",
    "artKey": "NR2-N-26",
    "legacyCardId": null,
    "artBrief": "ネット際の繊細な返球"
  },
  {
    "displayNo": "N-27",
    "rarity": "N",
    "cardId": "N-27",
    "name": "プッシュ",
    "artKey": "NR2-N-27",
    "legacyCardId": null,
    "artBrief": "ネット際で押す"
  },
  {
    "displayNo": "N-28",
    "rarity": "N",
    "cardId": "N-28",
    "name": "ドライブ",
    "artKey": "NR2-N-28",
    "legacyCardId": null,
    "artBrief": "水平に近い返球"
  },
  {
    "displayNo": "N-29",
    "rarity": "N",
    "cardId": "N-29",
    "name": "ロブ",
    "artKey": "NR2-N-29",
    "legacyCardId": null,
    "artBrief": "下から高く上げる"
  },
  {
    "displayNo": "N-30",
    "rarity": "N",
    "cardId": "N-30",
    "name": "レシーブ",
    "artKey": "NR2-N-30",
    "legacyCardId": null,
    "artBrief": "低い守備姿勢"
  },
  {
    "displayNo": "N-31",
    "rarity": "N",
    "cardId": "N-31",
    "name": "ショートサーブ",
    "artKey": "NR2-N-31",
    "legacyCardId": null,
    "artBrief": "低く短いサーブ"
  },
  {
    "displayNo": "N-32",
    "rarity": "N",
    "cardId": "N-32",
    "name": "ロングサーブ",
    "artKey": "NR2-N-32",
    "legacyCardId": null,
    "artBrief": "高く深いサーブ"
  },
  {
    "displayNo": "N-33",
    "rarity": "N",
    "cardId": "N-33",
    "name": "フォアハンド",
    "artKey": "NR2-N-33",
    "legacyCardId": null,
    "artBrief": "フォア側の打球"
  },
  {
    "displayNo": "N-34",
    "rarity": "N",
    "cardId": "N-34",
    "name": "バックハンド",
    "artKey": "NR2-N-34",
    "legacyCardId": null,
    "artBrief": "バック側の打球"
  },
  {
    "displayNo": "N-35",
    "rarity": "N",
    "cardId": "N-35",
    "name": "クロス",
    "artKey": "NR2-N-35",
    "legacyCardId": null,
    "artBrief": "対角線の軌道"
  },
  {
    "displayNo": "N-36",
    "rarity": "N",
    "cardId": "N-36",
    "name": "フェイント",
    "artKey": "NR2-N-36",
    "legacyCardId": null,
    "artBrief": "タイミングを外す動作"
  },
  {
    "displayNo": "N-37",
    "rarity": "N",
    "cardId": "N-37",
    "name": "フットワーク",
    "artKey": "NR2-N-37",
    "legacyCardId": null,
    "artBrief": "サイドステップ"
  },
  {
    "displayNo": "N-38",
    "rarity": "N",
    "cardId": "N-38",
    "name": "ラウンドザヘッド",
    "artKey": "NR2-N-38",
    "legacyCardId": null,
    "artBrief": "頭上を回り込む打球"
  },
  {
    "displayNo": "N-39",
    "rarity": "N",
    "cardId": "N-39",
    "name": "基礎打ち",
    "artKey": "NR2-N-39",
    "legacyCardId": null,
    "artBrief": "二人で基礎打ち"
  },
  {
    "displayNo": "N-40",
    "rarity": "N",
    "cardId": "N-40",
    "name": "ノック",
    "artKey": "NR2-N-40",
    "legacyCardId": null,
    "artBrief": "複数のシャトルを使う練習"
  },
  {
    "displayNo": "N-41",
    "rarity": "N",
    "cardId": "N-41",
    "name": "ストレッチ",
    "artKey": "NR2-N-41",
    "legacyCardId": null,
    "artBrief": "身体を伸ばす"
  },
  {
    "displayNo": "N-42",
    "rarity": "N",
    "cardId": "N-42",
    "name": "素振り",
    "artKey": "NR2-N-42",
    "legacyCardId": null,
    "artBrief": "シャトルなしのスイング"
  },
  {
    "displayNo": "N-43",
    "rarity": "N",
    "cardId": "N-43",
    "name": "シャトル拾い",
    "artKey": "NR2-N-43",
    "legacyCardId": null,
    "artBrief": "床のシャトルを集める"
  },
  {
    "displayNo": "N-44",
    "rarity": "N",
    "cardId": "N-44",
    "name": "水分補給",
    "artKey": "NR2-N-44",
    "legacyCardId": null,
    "artBrief": "ボトルで飲む選手"
  },
  {
    "displayNo": "N-45",
    "rarity": "N",
    "cardId": "N-45",
    "name": "シングルス",
    "artKey": "NR2-N-45",
    "legacyCardId": null,
    "artBrief": "1対1の俯瞰"
  },
  {
    "displayNo": "N-46",
    "rarity": "N",
    "cardId": "N-46",
    "name": "ダブルス",
    "artKey": "NR2-N-46",
    "legacyCardId": null,
    "artBrief": "同側に二人ずつの試合"
  },
  {
    "displayNo": "N-47",
    "rarity": "N",
    "cardId": "N-47",
    "name": "ミックスダブルス",
    "artKey": "NR2-N-47",
    "legacyCardId": null,
    "artBrief": "男女ペアの試合"
  },
  {
    "displayNo": "N-48",
    "rarity": "N",
    "cardId": "N-48",
    "name": "ラリー",
    "artKey": "NR2-N-48",
    "legacyCardId": null,
    "artBrief": "シャトルを打ち合う"
  },
  {
    "displayNo": "N-49",
    "rarity": "N",
    "cardId": "N-49",
    "name": "休憩",
    "artKey": "NR2-N-49",
    "legacyCardId": null,
    "artBrief": "ベンチで休む選手"
  },
  {
    "displayNo": "N-50",
    "rarity": "N",
    "cardId": "N-50",
    "name": "審判",
    "artKey": "NR2-N-50",
    "legacyCardId": null,
    "artBrief": "主審席と審判"
  },
  {
    "displayNo": "R-01",
    "rarity": "R",
    "cardId": "R-01",
    "name": "雷鳴スマッシュ",
    "artKey": "NR2-R-01",
    "legacyCardId": "R-01",
    "artBrief": "青い稲妻とスマッシュ"
  },
  {
    "displayNo": "R-02",
    "rarity": "R",
    "cardId": "R-02",
    "name": "天空の一撃",
    "artKey": "NR2-R-02",
    "legacyCardId": "R-02",
    "artBrief": "低い視点からジャンプ"
  },
  {
    "displayNo": "R-03",
    "rarity": "R",
    "cardId": "R-03",
    "name": "弾丸スマッシュ",
    "artKey": "NR2-R-03",
    "legacyCardId": "R-03",
    "artBrief": "シャトル接写と高速衝撃波"
  },
  {
    "displayNo": "R-04",
    "rarity": "R",
    "cardId": "R-04",
    "name": "零距離プッシュ",
    "artKey": "NR2-R-04",
    "legacyCardId": "R-04",
    "artBrief": "ネット際の鋭い押し込み"
  },
  {
    "displayNo": "R-05",
    "rarity": "R",
    "cardId": "R-05",
    "name": "連撃スマッシュ",
    "artKey": "NR2-R-05",
    "legacyCardId": "R-05",
    "artBrief": "一人の連続攻撃を残像で表現"
  },
  {
    "displayNo": "R-06",
    "rarity": "R",
    "cardId": "R-06",
    "name": "豪腕バックハンド",
    "artKey": "NR2-R-06",
    "legacyCardId": "R-06",
    "artBrief": "背中側から豪快に打つ"
  },
  {
    "displayNo": "R-07",
    "rarity": "R",
    "cardId": "R-07",
    "name": "渾身の一撃",
    "artKey": "NR2-R-07",
    "legacyCardId": "R-07",
    "artBrief": "全身をひねり振り抜く"
  },
  {
    "displayNo": "R-08",
    "rarity": "R",
    "cardId": "R-08",
    "name": "ネットの魔術師",
    "artKey": "NR2-R-08",
    "legacyCardId": "R-08",
    "artBrief": "ネット前の幻想的な光"
  },
  {
    "displayNo": "R-09",
    "rarity": "R",
    "cardId": "R-09",
    "name": "幻影カット",
    "artKey": "NR2-R-09",
    "legacyCardId": "R-09",
    "artBrief": "相手の予測を裏切るカット"
  },
  {
    "displayNo": "R-10",
    "rarity": "R",
    "cardId": "R-10",
    "name": "絶妙ドロップ",
    "artKey": "NR2-R-10",
    "legacyCardId": "R-10",
    "artBrief": "後方からネット直後へ落ちるシャトル"
  },
  {
    "displayNo": "R-11",
    "rarity": "R",
    "cardId": "R-11",
    "name": "奇跡のヘアピン",
    "artKey": "NR2-R-11",
    "legacyCardId": "R-11",
    "artBrief": "ネット上端のシャトル接写"
  },
  {
    "displayNo": "R-12",
    "rarity": "R",
    "cardId": "R-12",
    "name": "クロスの軌跡",
    "artKey": "NR2-R-12",
    "legacyCardId": "R-12",
    "artBrief": "俯瞰と対角線の光跡"
  },
  {
    "displayNo": "R-13",
    "rarity": "R",
    "cardId": "R-13",
    "name": "華麗なるフェイント",
    "artKey": "NR2-R-13",
    "legacyCardId": null,
    "artBrief": "相手が逆方向へ動く瞬間"
  },
  {
    "displayNo": "R-14",
    "rarity": "R",
    "cardId": "R-14",
    "name": "鉄壁ディフェンス",
    "artKey": "NR2-R-14",
    "legacyCardId": null,
    "artBrief": "低い守備姿勢で返球"
  },
  {
    "displayNo": "R-15",
    "rarity": "R",
    "cardId": "R-15",
    "name": "不屈のレシーブ",
    "artKey": "NR2-R-15",
    "legacyCardId": null,
    "artBrief": "膝をつきながら返球"
  },
  {
    "displayNo": "R-16",
    "rarity": "R",
    "cardId": "R-16",
    "name": "奇跡のダイビング",
    "artKey": "NR2-R-16",
    "legacyCardId": null,
    "artBrief": "床すれすれのダイビング"
  },
  {
    "displayNo": "R-17",
    "rarity": "R",
    "cardId": "R-17",
    "name": "絶体絶命",
    "artKey": "NR2-R-17",
    "legacyCardId": null,
    "artBrief": "後方へ追い詰められる"
  },
  {
    "displayNo": "R-18",
    "rarity": "R",
    "cardId": "R-18",
    "name": "起死回生",
    "artKey": "NR2-R-18",
    "legacyCardId": null,
    "artBrief": "守備から反撃へ"
  },
  {
    "displayNo": "R-19",
    "rarity": "R",
    "cardId": "R-19",
    "name": "驚異の反射神経",
    "artKey": "NR2-R-19",
    "legacyCardId": null,
    "artBrief": "至近距離で瞬時に反応"
  },
  {
    "displayNo": "R-20",
    "rarity": "R",
    "cardId": "R-20",
    "name": "不落の要塞",
    "artKey": "NR2-R-20",
    "legacyCardId": null,
    "artBrief": "二人で守る連続攻撃"
  },
  {
    "displayNo": "R-21",
    "rarity": "R",
    "cardId": "R-21",
    "name": "攻守一体",
    "artKey": "NR2-R-21",
    "legacyCardId": null,
    "artBrief": "前衛・後衛の攻守連携"
  },
  {
    "displayNo": "R-22",
    "rarity": "R",
    "cardId": "R-22",
    "name": "完璧なローテーション",
    "artKey": "NR2-R-22",
    "legacyCardId": null,
    "artBrief": "俯瞰のポジション交換"
  },
  {
    "displayNo": "R-23",
    "rarity": "R",
    "cardId": "R-23",
    "name": "勝利のハイタッチ",
    "artKey": "NR2-R-23",
    "legacyCardId": null,
    "artBrief": "ペアの笑顔とハイタッチ"
  },
  {
    "displayNo": "R-24",
    "rarity": "R",
    "cardId": "R-24",
    "name": "黄金ラリー",
    "artKey": "NR2-R-24",
    "legacyCardId": null,
    "artBrief": "暖かい光の白熱した攻防"
  },
  {
    "displayNo": "R-25",
    "rarity": "R",
    "cardId": "R-25",
    "name": "終わらないラリー",
    "artKey": "NR2-R-25",
    "legacyCardId": null,
    "artBrief": "四人の長いラリー"
  },
  {
    "displayNo": "R-26",
    "rarity": "R",
    "cardId": "R-26",
    "name": "逆転スマッシュ",
    "artKey": "NR2-R-26",
    "legacyCardId": null,
    "artBrief": "劣勢からのスマッシュ"
  },
  {
    "displayNo": "R-27",
    "rarity": "R",
    "cardId": "R-27",
    "name": "土壇場の奇跡",
    "artKey": "NR2-R-27",
    "legacyCardId": null,
    "artBrief": "マッチポイントをしのぐ"
  },
  {
    "displayNo": "R-28",
    "rarity": "R",
    "cardId": "R-28",
    "name": "限界突破",
    "artKey": "NR2-R-28",
    "legacyCardId": null,
    "artBrief": "疲労を乗り越えて打つ"
  },
  {
    "displayNo": "R-29",
    "rarity": "R",
    "cardId": "R-29",
    "name": "勝負の一打",
    "artKey": "NR2-R-29",
    "legacyCardId": null,
    "artBrief": "緊迫した決定的な打球"
  },
  {
    "displayNo": "R-30",
    "rarity": "R",
    "cardId": "R-30",
    "name": "歓喜の瞬間",
    "artKey": "NR2-R-30",
    "legacyCardId": null,
    "artBrief": "勝利のガッツポーズ"
  }
].map(Object.freeze));
export const LEGACY_CATALOG=Object.freeze([
  {
    "cardId": "N-01",
    "rarity": "N",
    "name": "はじめのシャトル",
    "artKey": "N-01",
    "enabled": true
  },
  {
    "cardId": "N-02",
    "rarity": "N",
    "name": "マイラケット",
    "artKey": "N-02",
    "enabled": true
  },
  {
    "cardId": "N-03",
    "rarity": "N",
    "name": "練習シューズ",
    "artKey": "N-03",
    "enabled": true
  },
  {
    "cardId": "N-04",
    "rarity": "N",
    "name": "グリップテープ",
    "artKey": "N-04",
    "enabled": true
  },
  {
    "cardId": "N-05",
    "rarity": "N",
    "name": "ラケットバッグ",
    "artKey": "N-05",
    "enabled": true
  },
  {
    "cardId": "N-06",
    "rarity": "N",
    "name": "コートの白線",
    "artKey": "N-06",
    "enabled": true
  },
  {
    "cardId": "N-07",
    "rarity": "N",
    "name": "ネットの向こう",
    "artKey": "N-07",
    "enabled": true
  },
  {
    "cardId": "N-08",
    "rarity": "N",
    "name": "ウォームアップ",
    "artKey": "N-08",
    "enabled": true
  },
  {
    "cardId": "N-09",
    "rarity": "N",
    "name": "準備運動",
    "artKey": "N-09",
    "enabled": true
  },
  {
    "cardId": "N-10",
    "rarity": "N",
    "name": "水分補給",
    "artKey": "N-10",
    "enabled": true
  },
  {
    "cardId": "N-11",
    "rarity": "N",
    "name": "ショートサーブ",
    "artKey": "N-11",
    "enabled": true
  },
  {
    "cardId": "N-12",
    "rarity": "N",
    "name": "ロングサーブ",
    "artKey": "N-12",
    "enabled": true
  },
  {
    "cardId": "N-13",
    "rarity": "N",
    "name": "クリア",
    "artKey": "N-13",
    "enabled": true
  },
  {
    "cardId": "N-14",
    "rarity": "N",
    "name": "ドロップ",
    "artKey": "N-14",
    "enabled": true
  },
  {
    "cardId": "N-15",
    "rarity": "N",
    "name": "ヘアピン",
    "artKey": "N-15",
    "enabled": true
  },
  {
    "cardId": "N-16",
    "rarity": "N",
    "name": "プッシュ",
    "artKey": "N-16",
    "enabled": true
  },
  {
    "cardId": "N-17",
    "rarity": "N",
    "name": "ドライブ",
    "artKey": "N-17",
    "enabled": true
  },
  {
    "cardId": "N-18",
    "rarity": "N",
    "name": "レシーブ",
    "artKey": "N-18",
    "enabled": true
  },
  {
    "cardId": "N-19",
    "rarity": "N",
    "name": "ロブ",
    "artKey": "N-19",
    "enabled": true
  },
  {
    "cardId": "N-20",
    "rarity": "N",
    "name": "スマッシュ",
    "artKey": "N-20",
    "enabled": true
  },
  {
    "cardId": "N-21",
    "rarity": "N",
    "name": "ナイスラリー",
    "artKey": "N-21",
    "enabled": true
  },
  {
    "cardId": "N-22",
    "rarity": "N",
    "name": "ダブルス",
    "artKey": "N-22",
    "enabled": true
  },
  {
    "cardId": "N-23",
    "rarity": "N",
    "name": "シャトル交換",
    "artKey": "N-23",
    "enabled": true
  },
  {
    "cardId": "N-24",
    "rarity": "N",
    "name": "おつかれスマッシュ",
    "artKey": "N-24",
    "enabled": true
  },
  {
    "cardId": "R-01",
    "rarity": "R",
    "name": "コートの閃光",
    "artKey": "R-01",
    "enabled": true
  },
  {
    "cardId": "R-02",
    "rarity": "R",
    "name": "ネットの魔術師",
    "artKey": "R-02",
    "enabled": true
  },
  {
    "cardId": "R-03",
    "rarity": "R",
    "name": "疾風レシーブ",
    "artKey": "R-03",
    "enabled": true
  },
  {
    "cardId": "R-04",
    "rarity": "R",
    "name": "空飛ぶシャトル",
    "artKey": "R-04",
    "enabled": true
  },
  {
    "cardId": "R-05",
    "rarity": "R",
    "name": "黄金ラリー",
    "artKey": "R-05",
    "enabled": true
  },
  {
    "cardId": "R-06",
    "rarity": "R",
    "name": "鉄壁ディフェンス",
    "artKey": "R-06",
    "enabled": true
  },
  {
    "cardId": "R-07",
    "rarity": "R",
    "name": "絶妙ドロップ",
    "artKey": "R-07",
    "enabled": true
  },
  {
    "cardId": "R-08",
    "rarity": "R",
    "name": "全力ジャンプ",
    "artKey": "R-08",
    "enabled": true
  },
  {
    "cardId": "R-09",
    "rarity": "R",
    "name": "息ぴったりペア",
    "artKey": "R-09",
    "enabled": true
  },
  {
    "cardId": "R-10",
    "rarity": "R",
    "name": "逆転スマッシュ",
    "artKey": "R-10",
    "enabled": true
  },
  {
    "cardId": "R-11",
    "rarity": "R",
    "name": "勝負の一打",
    "artKey": "R-11",
    "enabled": true
  },
  {
    "cardId": "R-12",
    "rarity": "R",
    "name": "全力☆スマッシュ",
    "artKey": "R-12",
    "enabled": true
  }
].map(Object.freeze));
export const NR_COUNTS=Object.freeze({N:50,R:30});
const validRow=(r)=>r&&typeof r.cardId==='string'&&typeof r.name==='string'&&r.name.trim()&&typeof r.artKey==='string'&&r.artKey.trim()&&r.enabled===true;
const same=(a,b)=>a.cardId===b.cardId&&a.rarity===b.rarity&&a.name===b.name&&a.artKey===b.artKey&&a.enabled===b.enabled;
export function planNrCatalogV2(rows){
 if(!Array.isArray(rows)||![36,80].includes(rows.length))throw new Error('unexpected catalog size');
 const current=new Map(rows.map(x=>[x?.cardId,x]));
 if(current.size!==rows.length)throw new Error('duplicate card ID');
 const legacy=new Map(LEGACY_CATALOG.map(x=>[x.cardId,x]));
 if(rows.length===80){
  // Idempotent only if all target rows match; never overwrite later manual edits on replay.
  if(!NR_CATALOG.every(x=>current.has(x.cardId)&&same(current.get(x.cardId),{...x,enabled:true})))throw new Error('existing expanded catalog differs; reconcile without replay');
  return {state:'already-applied',update:[],add:[]};
 }
 for(const [id,old] of legacy){const found=current.get(id);if(!validRow(found)||found.rarity!==old.rarity)throw new Error('invalid legacy card: '+id);}
 return {state:'ready',update:NR_CATALOG.filter(x=>legacy.has(x.cardId)).map(x=>({before:{...current.get(x.cardId)},after:{...x,enabled:true}})),add:NR_CATALOG.filter(x=>!legacy.has(x.cardId)).map(x=>({...x,enabled:true}))};
}
