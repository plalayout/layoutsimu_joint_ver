# 履歴: ToyTrainレイアウトシミュレータ モジュール分割当時のREADME

> 2026-12-17のモジュール分割当時の説明を履歴として保存したもの。
> 現在の使い方はルートの `README.md`、現行仕様は `SPEC.md` を参照。
> 当時の `split.py` は `old/split.py`、当時の単一HTMLは
> `old/toytrain-sim-single-v50.23.html` へ移した。名称表記は
> 2026-12-22にToyTrain／plalayoutへ置換した。

単一HTMLファイルだった v50.23 を、挙動を一切変えずに classic script の
読み込み順で繋ぐモジュール群へ分割したもの。コード内容は原本の行を
そのまま切り出しただけで、ロジック変更・整形は行っていない（CRLF保持）。

## 使い方

- 開発版: `index.html` をブラウザで開く（`styles.css` と各JSを相対パスで
  読み込む。classic script なので `file://` でも動作する）
- 配布版: `dist/plarail-sim-single.html`（CSS/JSインライン化済みの単一HTML。
  原本とバイト一致）
- 原本: `original-index.html`（分割前のコピー、変更禁止）
- 再生成: `python3 split.py`（原本から全ファイルを再生成する）

## ファイル構成（原本の行番号）

| ファイル | 原本の行 | 内容 |
|---|---|---|
| `index.html` | 骨格 | HTML骨格＋link/scriptタグ |
| `styles.css` | 8–636 | CSS |
| `core/constants.js` | 1004–1113 | canvas/ctx、状態変数、定数、色定義（混在） |
| `core/geometry-utils.js` | 1114–1393 | 座標変換、角度、画面外カリング、近傍探索 |
| `core/rail-base.js` | 1394–1719 | RailBase / ComplexRail / SimpleRail |
| `rails/simple.js` | 1720–2291 | 直線、坂直線、スライド、曲線、坂曲線 |
| `rails/points.js` | 2292–4014 | ターンアウト、R-17、R-13、R-22Y、R-15、R-30、十字、複線渡り、複線ターンアウト |
| `rails/double.js` | 4015–4481 | 複線直線、複線曲線、Uターン |
| `rails/special.js` | 4482–4857 | 8の字ポイント、長さ0ジョイント基底、フラグ、凹ジョイント |
| `editor/render.js` | 4858–5407 | ジョイント/端点描画、drawAll、全画面矢印、ラジアルメニュー |
| `geometry/connection.js` | 5408–6167 | 接続判定、スナップ、グループ探索・移動・回転、z伝播 |
| `editor/input.js` | 6168–7007 | ポインタ入力、ドラッグ、コンテキストメニュー、端点プログレッション |
| `editor/palette.js` | 7008–7512 | レール追加（addRail / addRailByType 等） |
| `io/layout-io.js` | 7513–7823 | 保存/読込、スロット、URL共有、初期化 |
| `ui/counter.js` | 7824–8020 | レール数カウンター、表示モード切替 |
| `io/shortcut.js` | 8021–8860 | ショートカット定義・入力・直列化（クラスタ構築含む） |
| `ui/chrome.js` | 8861–9192 | リサイズ、全画面、セクション開閉、凡例、レイヤーUI、初期構築 |

読み込み順は上表のJS順（原本の出現順そのまま）。順序を変えると
`const`/`let`/`class` の初期化順序が変わるため、並べ替え禁止。

## 検証結果（2026-12-17）

- 分割JSを読み込み順に連結 → 原本のscript内容と**バイト一致**（cmp）
- `dist/plarail-sim-single.html` → 原本と**バイト一致**（cmp）
- 全JSファイル `node --check` 構文エラーなし
- jsdom（canvasはスタブ）で原本と分割版を両方実行:
  コンソールエラーなし、主要グローバルの型一致、
  ショートカット入力でレイアウト構築→直列化→レール数集計→drawAll の
  結果が完全一致
- 実ブラウザでの目視確認は未実施（実行環境にブラウザなし）

## 注意

- 状態変数（`rails`, `ctx`, `scale` 等）は全ファイル共有のグローバル。
  `core/constants.js` には定数と状態が混在している（原本の並びのまま）。
  分離には並べ替えが必要で、初期化順序依存（例: `canvasOffsetX = canvW/2`、
  `LAYER_HEIGHT` は `RAIL_LENGTH` 依存）があるため未実施。
- ESモジュール化は未実施。`file://` ではモジュールが読めないため、
  移行する場合は開発サーバかバンドラ（esbuild等）が前提になる。