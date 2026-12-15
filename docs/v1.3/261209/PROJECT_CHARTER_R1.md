# 手前味噌 熟成・食べ頃シミュレーター プロジェクトマネジメント憲章（v1.4）

- **発行・最終改訂日時**: 2026-12-08 23:54 JST
- **対象リポジトリ**: `miso-aging-simulator`（全19ファイル・ES Modules構成）
- **検証ステータス**: 静的検証（`verify_all_features.py`）`ALL PASS` ／ ブラウザE2E（`test_e2e_browser.py`）全シナリオ `ALL E2E TESTS PASSED` 確認済み

## 改訂履歴

| 版数 | 日時 | 改訂内容 |
| :--- | :--- | :--- |
| v1.0 | 2026-12-06 14:00 JST | 初版策定（Feature ID体系・4段階プロトコル・3品質ゲート） |
| v1.2 | 2026-12-06 20:01 JST | Read-Before-Write（既存ID事前0件確認）・Fail-Fast（`count == 1`・事後ID一意性検証）・E2Eアサーション＆キャッシュバスター義務を追記 |
| v1.3 | 2026-12-06 22:30 JST | Phase 1〜4 完了総括、Web版オフライン完結方針、Phase 5 外部通信系のネイティブ移管方針を反映 |
| v1.4 | 2026-12-08 23:54 JST | v1.3 `Seq-1`（`storage.js` 拡張）・`Seq-2`（経験レベル4段階UI・アプリ利用設定モーダル・フォルダ選択導線・`main.js` 連携）の適用およびテスト通過実績を反映 |

## 1. 適用・テスト通過済み実績（確定ベースライン）

1. **アーキテクチャ分割・UI安定化（Phase 1〜4 完了）**
   - CSS 5ファイル分割、`js/core/` 5モジュール（DOM非依存）、`js/features/` 7モジュール＋`js/main.js` による単一モジュール初期化へ整理。
   - スマホ中央ポップアップ＆`×`閉じるボタン統一、重石目安`ⓘ`吹き出し追加、グラフ凡例色分け・重複解消、右下トップへ戻るボタン（`#misoBackToTopBtn`）の重複整理を完了。
2. **v1.3 `Seq-1`（ストレージ・設定基盤：テスト通過済み）**
   - `js/core/storage.js` にアプリ利用設定の読み込み・保存・保存容量集計を追加。オプトインAI設定は既定 `false`（OFF）を維持。
3. **v1.3 `Seq-2`（経験レベル4段階UI・アプリ利用設定UI：テスト通過済み）**
   - `index.html`（`#btnToggleAll` 近傍）に経験レベルバッジ（`#currentExpLevelBadge`）と設定起動ボタン（`#openAppSettingsBtn`）を配置。
   - `js/features/ui-common.js` に `applyExperienceLevelToDom`、アプリ利用設定モーダル（`#appSettingsModal`）、保存先フォルダ選択（`pickSaveDirectoryOrFallback`／`showDirectoryPicker` と非対応環境フォールバック）を実装。
   - `js/main.js` の `initUiCommon` に `onSettingsChanged` コールバックを接続。

## 2. 開発・改修ルール（確定事項）

- **事前提示と合意**：変更前に「1. 方針 / 2. コード / 3. 確認ポイント / 4. 段取り」を提示し、合意後に改修スクリプト・適用コマンド・テストコマンドを出力する。
- **Pythonパッチの厳密性**：対象文字列は出現回数 `count == 1` で検証し、不一致や既存ID/関数名の衝突時は即座に停止（Fail-Fast）する。新規追加要素は書き出し後に一意性を確認する。
- **保存・ダウンロード操作**：既定フォルダへの自動ダウンロードを前提とせず、フォルダ選択ダイアログ（`showDirectoryPicker`／非対応環境はフォールバック案内）を経由する。
- **検証ゲート**：`verify_all_features.py`（`ALL PASS`）と `test_e2e_browser.py`（`ALL E2E TESTS PASSED`・`pageerror` 0件）の通過を完了条件とする。