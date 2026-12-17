        const canvas = document.getElementById('canvas');
        const ctx = canvas.getContext('2d');
	let canvH = canvas.height;
	let canvW = canvas.width;
	const rails =[];
        let dragging = null;
        let offsetX, offsetY;
        let selectedShape = null;
	let LastselectedShape = null;
	let selectedEndpoint = null; // 選択された端点（赤丸表示用）
	let railPlacementHistory = []; // 配置履歴トラッキング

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

        // 簡易アイソメトリック投影設定（斜投影・回転なし）
        // 平面座標はそのまま、高さzの分だけ一定ベクトルずらす。
        // 1層（66mm）あたり仰角60°方向（右上）へ LAYER_HEIGHT 分ずらす。
        // ワールド座標は +y が画面上方向のため、ずらしは (+dx, +dy)。
        const LAYER_HEIGHT = Math.round(RAIL_LENGTH * 66 / 216); // 1層の高さ（66mm相当）
        const PROJ_ANGLE = Math.PI / 3; // 投影方向の仰角60°
        const PROJ_DX_PER_LAYER = LAYER_HEIGHT * Math.cos(PROJ_ANGLE); // 1層あたりのxずらし
        const PROJ_DY_PER_LAYER = LAYER_HEIGHT * Math.sin(PROJ_ANGLE); // 1層あたりのyずらし
        let projection3D = false;
        let activeLayer = -1;  // -1=全階表示、0=1階(z=0)、1=2階(z=1)... 値は表示階の基準z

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
            CURVE: { base: 'pink', highlight: 'lightpink' },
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
        // カーブレール: 'pink' (ピンク)
        // S字レール: 'pink' (ピンク)
        // ターンアウト: 'lawngreen' (黄緑)
        // R-13ポイント: 'orange' (オレンジ)
        // 8の字ポイント: 'plum' (梅色)
        // Uターンレール: 'red' (赤)
        // R-17三方向ポイント: 'forestgreen' (深緑)
        // 複線ターンアウト: 'teal' (ティール)
        // ========================================

