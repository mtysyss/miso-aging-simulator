# Featureベース階層依存関係解析 ＆ PlantUML WBS

**プロジェクト名：** 手前味噌 熟成・食べ頃シミュレーター（手前味噌ナビ）  
**作成日：** 2026年12月6日  
**基準体系：** `F-大分類-連番`（全7大分類・34フィーチャー ＋ 次期拡張 `F-WTH-05`）

---

## 1. Featureベース階層依存関係解析（4層アーキテクチャ）

全フィーチャーおよび今後のモジュール分割（モノリシックHTMLからの移行）における依存方向を、**上位層から下位層への単方向依存（DAG：有向非巡回グラフ）** として整理しました。下位層は上位層のDOMやUI状態に一切依存しません。

### 1.1 依存レイヤー構造（Bottom-Up 構築順）

1. **Level 0：基盤・永続化・共通UI層（`SYS` / `LOG-05` / `storage.js` / `base.css`）**
   * アプリ骨格（`F-SYS-01..05`）と設定保存基盤（`F-LOG-05`）。他の全フィーチャーの土台となる最下層。
2. **Level 1：コア計算・気象データエンジン層（`WTH` / `ENG` / `core/weather.js` / `core/aging-engine.js`）**
   * 気象モデル（`F-WTH-01..04`）および物理化学シミュレーション（`F-ENG-01..04`）。`document.` / `window.` に依存しない純粋関数層。
   * **重要依存統合：** `F-LOG-03`（マイ基準逆算）は `F-ENG-02`（6時間刻み4ステップ積分）へ依存先を一本化する。
3. **Level 2：入力・計量・履歴ドメインUI層（`RCP` / `HLP` / `LOG-01..04` / `features/*.js`）**
   * レシピ設定（`F-RCP-01..07`）は `F-ENG-01`（麹プロファイル）と `F-WTH` に依存。
   * 仕込みヘルパー（`F-HLP-01..04`）は `F-RCP-01, 03, 04`（麹種別・歩合・塩分・加水率）の現在値に単方向依存。
   * 仕込みノート（`F-LOG-01..04`）は `F-RCP`（現在レシピ取得）、`F-ENG-02`（スナップショット計算）、`F-LOG-05`（`localStorage`）に依存。
4. **Level 3：統合予測・可視化ダッシュボード層（`OUT` / `features/forecast-view.js`）**
   * 予測結果出力（`F-OUT-01..05`）は `F-ENG-02..04` の計算結果配列と `F-LOG-03`（`myThreshold`）を受け取って描画する最上位ビュー層。

### 1.2 結合リスクと解消マッピング

| 依存元 Feature | 依存先 Feature | 現状の課題（密結合ポイント） | WBSでの解消アクション |
| :--- | :--- | :--- | :--- |
| **`F-LOG-03`**（マイ基準逆算） | **`F-ENG-02`**（4ステップ積分） | 別関数（日次ループ簡易式）で計算しており乖離が発生 | `core/aging-engine.js` 切り出し時に4ステップ共通エンジンへ統合 |
| **`F-OUT-04`**（グラフ凡例・マーカー） | **`F-LOG-03`**（マイ基準閾値） | KPI表示のみでグラフ上の縦破線マーカー連携が未統合 | `forecast-view.js` に `myThreshold` 参照を渡し縦破線描画を統合 |
| **`F-RCP-02`**（ご当地7種プリセット） | **`F-RCP-01,04,05,06`** | `dispatchEvent` の連鎖で他パネルまで過剰再描画 | `main.js` の状態更新ハブ経由で必要な再計算のみ実行 |
| **全UI Feature** | **`F-SYS-03,04,05`** | 複数の `DOMContentLoaded` とインライン `onclick` が競合 | `main.js` による5段階同期初期化へ一本化 |

---

## 2. PlantUML 形式 WBS（Feature駆動・リファクタリング＆開発計画）

以下の PlantUML コードは、VS Code（PlantUML拡張）、Eclipse、PlantUML Web Server 等でそのままレンダリングできます。

### 2.1 全体プロジェクト WBS（フェーズ × Feature ID × 成果物）

```plantuml
@startwbs
skinparam monochrome false
skinparam shadowing false
skinparam defaultFontName "Hiragino Sans, Yu Gothic, sans-serif"

<style>
wbsDiagram {
  node {
    BackgroundColor #fbf8f3
    BorderColor #8c5327
    FontColor #3d3126
    RoundCorner 8
  }
  :depth(0) {
    BackgroundColor #8c5327
    FontColor #ffffff
    FontStyle bold
  }
  :depth(1) {
    BackgroundColor #f4ebe0
    FontStyle bold
  }
  :depth(2) {
    BackgroundColor #ffffff
  }
}
</style>

* 手前味噌 熟成・食べ頃シミュレーター\n(Featureベース WBS & モジュール分割計画)
** Phase 1: ベースライン確定＆ガバナンス [完了/登録]
*** 1.1 プロジェクトマネジメント憲章策定 (docs/PROJECT_CHARTER.md)
*** 1.2 全34フィーチャー仕様書登録 (docs/FEATURES.md)
*** 1.3 自動検証ゲート基盤整備 (pys/verify_all_features.py, test_e2e_browser.py)

** Phase 2: プレゼンテーション層分離 (CSS分割・HTML整形)
*** 2.1 [F-SYS-01..05] 共通基盤・和風UI分離 (css/base.css)
**** 麻の葉ヘッダー・3色色分けバー・丸型ⓘ吹き出しCSS統合
**** 散在する後付け <style> ブロックの回収・整理
*** 2.2 [F-RCP-04..07] 入力コントロールCSS分離 (css/controls.css)
**** スライダー縦棒目盛り・[-][+]ボタン・低塩警告バッジ
*** 2.3 [F-HLP-01..04] 仕込みヘルパーCSS分離 (css/helper.css)
**** 4モードタブ・計量カード・段取りチェックリスト・ロックUI
*** 2.4 [F-OUT-01..04] 予測ダッシュボードCSS分離 (css/forecast.css)
**** 安心チェック・KPIカード・4タブグラフ・凡例吹き出し
*** 2.5 [F-LOG-01..04] 仕込みノートCSS分離 (css/logbook.css)
**** 樽カード・3段階評価ボタン・マイ基準バナー・JSON操作
*** 2.6 HTMLタグ開閉整合＆ゲート1・2検証 (index.html)

** Phase 3: コア計算・データ基盤層の純粋化 (js/core/)
*** 3.1 [F-LOG-01,03,04,05] 永続化モジュール切り出し (js/core/storage.js)
**** localStorage読み書き (pcc_miso_simulator_v1 / pcc_miso_logs_v1)
**** JSONバックアップ書き出し・バリデーション付き読み込み
*** 3.2 [F-WTH-01..04] 気象モデルモジュール切り出し (js/core/weather.js)
**** 5地点気象台平年値テーブル・JMA CSVパーサー
**** 断熱オフセット・日内正弦波気温補間 (DOM非依存化)
*** 3.3 [F-RCP-01, F-ENG-01..04] 物理化学エンジン純粋化 (js/core/aging-engine.js)
**** 麹プロファイル定義 (米/麦/豆/合わせ加重平均)
**** 競合理論スイッチ・6時間刻み(Δt=0.25)数値積分エンジン
**** ハードル理論安全判定・CIE L*a*b*色調変換・食べ頃算出
*** 3.4 [F-LOG-03 + F-ENG-02] マイ基準逆算の4ステップ計算統合
**** computeSnapshotAtDay を runSimulation 共通エンジンへ一本化
**** 複数記録の平均基準スコア算出＆到達予測日アルゴリズム統一

** Phase 4: フィーチャーUIモジュール分割＆初期化統合 (js/features/ & main.js)
*** 4.1 [F-SYS-03..05] 共通UIユーティリティ分離 (js/features/ui-common.js)
**** 丸型ⓘ吹き出し端見切れ補正 (adjustTipPosition)
**** セクションジャンプナビ・強制アップデート制御
*** 4.2 [F-WTH-01..04, F-RCP-01..07] レシピ・気象UI分離 (js/features/recipe-ui.js)
**** ご当地7種プリセット連動・合わせ麹比率スライダー動的制御
**** スライダー目盛り＆[-][+]微調整生成・低塩分警告連動
*** 4.3 [F-HLP-01..04] 仕込みヘルパーUI分離 (js/features/prep-helper.js)
**** 4モード逆算 (杯数/容器/乾燥大豆/当日実測)
**** 買い物メモコピー・酒粕カバー対応チェックリスト・操作ロック
*** 4.4 [F-OUT-01..05] 予測ビュー・グラフ描画分離 (js/features/forecast-view.js)
**** 安心チェック・KPIカード・4タブCanvasマルチグラフ描画
**** タップ凡例吹き出し・[F-LOG-03]マイ基準縦破線マーカー描画・CSV出力
*** 4.5 [F-LOG-01..04] 仕込みノートUI分離 (js/features/logbook.js)
**** 樽登録・味噌開き日＆3段階評価・カード一覧イベント委譲
*** 4.6 [F-SYS-01, F-LOG-05] エントリーポイント一本化 (js/main.js)
**** インラインonclick撤廃・5段階同期初期化順序の確定
**** 全E2Eシナリオ追加検証 (全プリセット・CSV・境界値) ＆ リリース

** Phase 5: 次期機能拡張 (スコープ管理プロセス適用)
*** 5.1 [F-WTH-05] 気象データ自動取得機能 (新規Feature)
**** 現在地/住所・期間指定からの外部気象API取得
**** 通信失敗・未来日に対する欠損補完＆平年値フォールバック
@endwbs
```

---

### 2.2 Feature間 階層依存関係ダイアグラム（PlantUML コンポーネント図）

各モジュールが参照するフィーチャーIDの依存方向（上から下への単方向依存）を示します。

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName "Hiragino Sans, Yu Gothic, sans-serif"
skinparam componentStyle rectangle

title 手前味噌シミュレーター Feature階層依存関係図（DAG）

package "Level 3: 統合予測・可視化ビュー層" #fdf2f2 {
  [forecast-view.js\nF-OUT-01..05\n(KPI・4タブグラフ・凡例・CSV)] as OUT
}

package "Level 2: ドメイン入力・操作UI層" #f4f9f4 {
  [recipe-ui.js\nF-WTH-01..04, F-RCP-01..07\n(気象UI・7種プリセット・スライダー補助)] as RCP
  [prep-helper.js\nF-HLP-01..04\n(4モード逆算・買い物メモ・ロック)] as HLP
  [logbook.js\nF-LOG-01..04\n(仕込みノート・評価・マイ基準UI)] as LOG
}

package "Level 1: コア計算・気象エンジン層（DOM非依存・純粋関数）" #f2f7fb {
  [aging-engine.js\nF-RCP-01, F-ENG-01..04, F-LOG-03\n(麹プロファイル・4ステップ積分・マイ基準逆算)] as ENG
  [weather.js\nF-WTH-01..04\n(5地点平年値・CSV解析・日内正弦波)] as WTH
}

package "Level 0: アプリ統合ハブ・永続化・共通UI基盤" #fbf8f3 {
  [main.js\nF-SYS-01,03,04, F-LOG-05\n(5段階同期初期化・イベントハブ)] as MAIN
  [storage.js\nF-LOG-01,03,04,05\n(localStorage・JSON入出力)] as STR
  [ui-common.js\nF-SYS-03,04,05\n(一括開閉・ⓘ吹き出し補正・更新)] as SYS
}

' 依存関係（上位 -> 下位）
MAIN --> SYS
MAIN --> STR
MAIN --> RCP
MAIN --> HLP
MAIN --> OUT
MAIN --> LOG

OUT --> ENG : 計算結果配列(simData)
OUT --> STR : マイ基準閾値(myThreshold)
OUT --> SYS

RCP --> WTH
RCP --> ENG : 麹プロファイル定数
RCP --> STR

HLP --> RCP : 配合比率(麹/塩/水分/種別)

LOG --> RCP : 現在レシピ取得
LOG --> ENG : 4ステップスナップショット算出
LOG --> STR : 履歴・マイ基準保存

ENG --> WTH : 日次気温配列(weather)

@enduml
```