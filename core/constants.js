        const canvas = document.getElementById('canvas');
        const ctx = canvas.getContext('2d');
	let canvH = canvas.height;
	let canvW = canvas.width;
	const rails =[];
        let dragging = null;
        let offsetX, offsetY;
        let selectedShape = null;
	let LastselectedShape = null;
	let selectedEndpoint = null; // 選択された端点（履歴互換用。原点表示は進行状態から導出）
let showPlacementMarker = true; // 追加原点マーカー表示（スクショ用トグル。保存・共有・履歴対象外）
	let railPlacementHistory = []; // 配置履歴トラッキング
let nextRailIdSerial = 1; // レールid一意採番用カウンタ（削除→追加でも重複しない）
let drawSuppressDepth = 0; // 一括復元中の描画抑制（editor/history.js）

let scale = 1.0;  // Canvas解像度を2400×1350（16:9）に拡大したため、初期スケールを3倍に調整
const scaleFactor = 1.1;

    let canvasOffsetX = canvW/2;
    let canvasOffsetY = canvH/2;
    let isPanning = false;
    let startX, startY;

    // ========================================
    // 描画軽減モード
    // ========================================
    let usePerformanceMode = true;  // 軽減モードのON/OFF（デフォルトON）
    
    // デバッグ用フラグ（本番環境ではfalse）
    const DEBUG_VIEWPORT = false;  // true: テスト枠を表示
    const DEBUG_VIEWPORT_RANGE = 1.2;  // 1.2=120%, 0.8=80%（デバッグ時の範囲切り替え用）
    
    // フラグ更新の条件判定用（前回の状態を保存）
    let lastUpdateScale = 1.0;
    let lastUpdateOffsetX = 0;
    let lastUpdateOffsetY = 0;
    let lastUpdateTime = 0;

        // ========================================
        // レスポンシブキャンバスサイズ調整
        // ========================================
        // CSSのobject-fit: containとhandleResize()で対応

        const DIRECTION_LEFT = 'left';
        const DIRECTION_RIGHT = 'right';
        const RAIL_LENGTH = 80;
        const RAIL_WIDTH = 14;
        const D_TRACK_WIDTH = 22;

        // ジョイント描画設定
        const JOINT_WIDTH = 4;
        const JOINT_LENGTH = 4;
        let useDetailedEndpoints = true; // 詳細端点表示の切替（初期値: true = 詳細）

        // 真120°アイソメトリック投影設定（試作）
        // 平面をZ軸まわりに回転（11°ずらし＋45°刻み・8方向）してから、
        // 3軸が120°ずつ開く投影で描く。鉛直は真下に降り、
        // 平面の円は短径/長径=1/√3 の楕円になる。
        // ワールド座標は +x=東、+y=北、+z=上（層単位）。
        // レールの向き（45°の倍数）と画面の軸が完全に重ならないよう、
        // 回転角には常に11°のオフセットを入れる（2026-12-21決定）。
        // 方位表示は、初期方向を「南」と読み替えて
        // 45°刻みの8方位で示す（回転角のずれは11°で、実方向は表示方位から反時計回りに34°ずれる）。
        // 東と北の左右を取り違えると2D図に対して鏡像反転する（2026-12-21修正）。
        const LAYER_HEIGHT = Math.round(RAIL_LENGTH * 66 / 216); // 1層の高さ（66mm相当、ワールド単位）
        const ISO_COS30 = Math.cos(Math.PI / 6); // cos30°
        const ISO_SIN30 = Math.sin(Math.PI / 6); // sin30° = 0.5
        const ISO_ROTATION_OFFSET = 11 * Math.PI / 180; // 回転角の11°ずらし
        const ISO_INITIAL_STEP = 2; // アイソメ切替初期のステップ（「南」表示）
        let projection3D = false; // true=アイソメ閲覧モード（編集は2Dのみ）
        let isoRotationStep = ISO_INITIAL_STEP;  // Z軸回転 0〜7（11°ずらし＋45°刻み）
        let activeLayer = -1;  // -1=全階表示、0=1階(z=0)、1=2階(z=1)... 値は表示階の基準z
        let lastSingleLayer = -1;  // 最後に表示した単階（基準z）。階表示クリックで全⇔当該階をトグルする復帰先。-1=記憶なし（読込・全クリアで破棄）

        // デバッグログ設定
        let isNeedJointConsole = false; // ジョイント/端点関連のコンソールログ（初期値: false = オフ）

        // ========================================
        // リアル描画モード設定
        // ========================================
        let useRealisticRendering = false; // リアル描画モード（初期値: true = 詳細）
        let useRealisticRendering2 = true; // リアル描画モード(溝考慮）（初期値: true = 詳細）

        // ========================================
        // レール色定義（ベース色 + ハイライト色）
        // ========================================
        const COLORS = {
            STRAIGHT: { base: 'deepskyblue', highlight: 'lightskyblue' },
            HALF_STRAIGHT: { base: 'lightblue', highlight: 'lightcyan' },
            DOUBLE_STRAIGHT: { base: 'navy', highlight: 'royalblue' },
            // 標準カーブ: 形で分かるため標準直線と同色（2026-12-21決定）。
            // 外側曲線などサイズの違う曲線系は従来色を維持する。
            CURVE: { base: 'deepskyblue', highlight: 'lightskyblue' },
            // 坂曲線: 直線の青(deepskyblue=#00bfff)より若干濃い青(dodgerblue)
            SLOPE_CURVE: { base: '#1e90ff', highlight: 'deepskyblue' },
            DOUBLE_CURVE: { base: 'violet', highlight: 'plum' },
            OUTER_CURVE: { base: 'purple', highlight: 'mediumorchid' },
            SLIDE: { base: 'pink', highlight: 'lightpink' },
            UTURN: { base: 'red', highlight: 'lightcoral' },
            TURNOUT: { base: 'lawngreen', highlight: 'lightgreen' },
            FIGURE8: { base: 'plum', highlight: 'violet' },
            R13: { base: 'orange', highlight: 'lightsalmon' },
            R22: { base: 'yellowgreen', highlight: 'lightgreen' },
            R15: { base: 'mediumseagreen', highlight: 'aquamarine' },
            R30: { base: 'mediumseagreen', highlight: 'aquamarine' },
            R17: { base: 'forestgreen', highlight: 'lightgreen' },  // R-17三方向ポイント（独自色）
            CROSS: { base: 'coral', highlight: 'lightsalmon' },
            DOUBLE_TRACK_STRAIGHT: { base: 'cyan', highlight: 'lightcyan' },
            DOUBLE_TRACK_CURVE: { base: 'lightcyan', highlight: 'azure' },
            DOUBLE_TRACK_CROSS: { base: 'turquoise', highlight: 'paleturquoise' },
            DOUBLE_TRACK_TURNOUT: { base: 'teal', highlight: 'lightseagreen' },  // 複線ターンアウト（独自色）
            QUARTER: { base: 'skyblue', highlight: 'lightskyblue' },
            SIXTH: { base: 'skyblue', highlight: 'lightskyblue' }
        };

        // ========================================
        // レール色の定義（参考用）
        // ========================================
        // 直線レール: 'deepskyblue' (水色)
        // カーブレール: 'deepskyblue' (直線と同色。外側曲線などサイズ違いは従来色)
        // S字レール: 'pink' (ピンク)
        // ターンアウト: 'lawngreen' (黄緑)
        // R-13ポイント: 'orange' (オレンジ)
        // 8の字ポイント: 'plum' (梅色)
        // Uターンレール: 'red' (赤)
        // R-17三方向ポイント: 'forestgreen' (深緑)
        // 複線ターンアウト: 'teal' (ティール)
        // ========================================

