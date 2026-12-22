# ToyTrainレイアウトシミュレータ

おもちゃレールのレイアウトを2D平面で編集し、立体表示で確認できる
ブラウザ用シミュレータ。直線・カーブ・ポイント・複線・坂レールなどを
配置し、階層のあるレイアウト、保存・共有、使用部品数の集計まで扱う。

現行仕様の詳細は [SPEC.md](SPEC.md) を参照。

## 使い方

### 開発版

`index.html` をブラウザで開く。`styles.css` と各JSを相対パスで読み込む
classic script 構成なので、`file://` でも動作する。フォルダ構成を保ったまま
開くこと。

### 単一HTML版

`dist/toytrain-sim-single.html` は現行コードのCSSとJSをインライン化した
単一HTMLで、このファイル単体で開ける。

現行コードを変更した後は、次のコマンドで再生成する。

```sh
python3 tools/build-single-html.py
```

## 主な機能

- **2D編集**: レール追加、ドラッグ移動、接続スナップ、グループ移動・回転、
  複製、削除、タイプ切替、表裏切替
- **立体表示**: 真120°アイソメトリック表示。11°オフセット＋45°刻みの
  8方向回転、パン、ズーム。編集は平面表示で行う
- **階層表示**: 全階／単階表示、所属階によるdim・hidden、表示階のみの
  レール本体選択、多階層アイコン
- **坂レール**: ニュー坂と坂曲線の「上り／下り」指定、凹凸に合わせた
  自動配置、坂曲線の左固定、橋脚と坂曲線付属部の描画
- **追加原点マーカー**: 次の追加原点を原則常時表示し、スクリーンショット用に
  「原点」トグルで隠せる
- **undo/redo**: 直近50手は1手ずつ、それ以前は10手刻みのチェックポイントで
  最大500手まで遡れる
- **保存・共有**: ショートカット文字列、JSON、ブラウザ内スロット、
  URL共有。共有リンクには表示位置・平面／立体・ズーム・ターゲット階層を
  `disp` クエリで含められる
- **部品数集計**: レール種類別の本数、旗・凸凸Jointの別枠集計、
  ブロック橋脚・複線ブロック橋脚・ミニブロック橋脚の個数
- **描画軽減**: 画面外スキップなどを含む軽減モード

保存文字列、JSON形式、ブラウザ内スロットの内部識別子は、既存データとの
互換性のため名称変更後も従来のままにしている。

## ファイル構成

読み込み順は `index.html` のscriptタグ順で、classic script のため
順序を変えると初期化順序が変わる。並べ替えはしないこと。

| ファイル | 内容 |
|---|---|
| `README.md` | 本書（使い方、主な機能、ファイル構成） |
| `index.html` | HTML骨格、操作UI、CSS/JS読み込み |
| `styles.css` | 画面全体のスタイル |
| `core/constants.js` | canvas/ctx、共有状態、定数、色定義 |
| `core/geometry-utils.js` | 座標変換、角度、画面外判定、近傍探索 |
| `core/rail-base.js` | RailBase / ComplexRail / SimpleRail |
| `rails/simple.js` | 直線、ニュー坂、スライド、曲線、坂曲線 |
| `rails/points.js` | ターンアウト、R-17、R-13、R-22Y、R-15、R-30、十字、複線渡り、複線ターンアウト |
| `rails/double.js` | 複線直線、複線曲線、Uターン |
| `rails/special.js` | 8の字ポイント、長さ0ジョイント基底、旗、凹ジョイント |
| `editor/render.js` | 平面／立体描画、中心線抽出、橋脚生成・描画・集計、原点マーカー |
| `geometry/connection.js` | 接続判定、スナップ、グループ探索・移動・回転、z伝播 |
| `editor/input.js` | ポインタ入力、ドラッグ、メニュー、端点進行 |
| `editor/palette.js` | パレットからのレール追加 |
| `editor/history.js` | undo/redo履歴 |
| `io/layout-io.js` | 保存・読込、スロット、URL共有、初期化 |
| `io/layout-json.js` | JSON形式のexport/import |
| `ui/counter.js` | レール数・橋脚数の表示 |
| `io/shortcut.js` | ショートカット文字列の入力・保存・読込 |
| `ui/chrome.js` | リサイズ、全画面、セクション開閉、凡例、階層UI、初期構築 |
| `dist/toytrain-sim-single.html` | 現行コードから生成した単一HTML版 |
| `tools/build-single-html.py` | 単一HTML版の生成ツール |
| `SPEC.md` | 現行仕様 |
| `old/` | 旧README、矛盾確認履歴、旧分割ツール、旧単一HTML |

`refs/` と `original-index.html` は参考資料・原本であり、現行アプリの
構成要素ではない。

## 履歴資料

モジュール分割当時の説明、解決済みの矛盾確認、旧ツールと旧単一HTMLは
`old/` に保存している。現行コードの生成や通常の利用では使わない。

- `old/README-module-split-2026-12-17.md`
- `old/SPEC-contradiction-history-2026-12-22.md`
- `old/split.py`
- `old/toytrain-sim-single-v50.23.html`
