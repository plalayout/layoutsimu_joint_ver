    // ==========================================
    // ジョイント描画関数
    // ==========================================
    
    /**
     * ジョイントを描画（レール色対応・向き修正版）
     */
    function drawJoint(ctx, x, y, angle, head, railColor = 'deepskyblue') {
        const adjustedAngle = angle + 180;
        const deg_sin = Math.sin(adjustedAngle * Math.PI / 180.0);
        const deg_cos = Math.cos(adjustedAngle * Math.PI / 180.0);
        
         if (head) {
            ctx.fillStyle = railColor;
            ctx.beginPath();
            ctx.moveTo( x + JOINT_WIDTH * 0.5 * deg_cos - JOINT_LENGTH * deg_sin, 
			y + JOINT_WIDTH * 0.5 * deg_sin + JOINT_LENGTH * deg_cos);
            ctx.lineTo( x + JOINT_WIDTH * 0.5 * deg_cos + JOINT_LENGTH * deg_sin, 
			y + JOINT_WIDTH * 0.5 * deg_sin - JOINT_LENGTH * deg_cos);
            ctx.lineTo(	x - JOINT_WIDTH * 0.5 * deg_cos + JOINT_LENGTH * deg_sin,
			y - JOINT_WIDTH * 0.5 * deg_sin - JOINT_LENGTH * deg_cos);
            ctx.lineTo( x - JOINT_WIDTH * 0.5 * deg_cos - JOINT_LENGTH * deg_sin, 
			y - JOINT_WIDTH * 0.5 * deg_sin + JOINT_LENGTH * deg_cos);
            ctx.fill();
        }
        
        ctx.beginPath();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgb(0, 0, 0)';
        ctx.moveTo(x + RAIL_WIDTH * 0.5 * deg_cos, y + RAIL_WIDTH * 0.5 * deg_sin);
        ctx.lineTo(x + JOINT_WIDTH * 0.5 * deg_cos, y + JOINT_WIDTH * 0.5 * deg_sin);
        ctx.lineTo(x + JOINT_WIDTH * 0.5 * deg_cos + JOINT_LENGTH * deg_sin, y + JOINT_WIDTH * 0.5 * deg_sin - JOINT_LENGTH * deg_cos);
        ctx.lineTo(x - JOINT_WIDTH * 0.5 * deg_cos + JOINT_LENGTH * deg_sin, y - JOINT_WIDTH * 0.5 * deg_sin - JOINT_LENGTH * deg_cos);
        ctx.lineTo(x - JOINT_WIDTH * 0.5 * deg_cos, y - JOINT_WIDTH * 0.5 * deg_sin);
        ctx.lineTo(x - RAIL_WIDTH * 0.5 * deg_cos, y - RAIL_WIDTH * 0.5 * deg_sin);
        ctx.stroke();
    }
    
    /**
     * 単一レールのジョイントを描画
     */
    function drawRailEndpoints(rail, projected = false) {
        if (!useDetailedEndpoints) return;
        
        const endpoints = projected ? rail.getEndpointsZ() : rail.getEndpoints();
        const railColor = rail.color || 'deepskyblue';
        
        endpoints.forEach(endpoint => {
            // 端点タイプ判定（typeプロパティを優先）
            let isConvex;
            if (endpoint.type) {
                isConvex = endpoint.type === 'convex';
            } else {
                isConvex = endpoint.id.slice(-1) == '2' || endpoint.id.slice(-1) == '4';
            }
            
            const jp = projected ? projectPoint(endpoint.x, endpoint.y, endpoint.z) : endpoint;
            drawJoint(ctx, jp.x, jp.y, endpoint.angle, isConvex, railColor);
        });
    }
    
    /**
     * シンプルモード用の全端点描画
     */
    function drawSimpleEndpoints() {
        const rootPoints = [];
        
        // 端点タイプ判定関数（typeプロパティを優先）
        const getEndpointType = (endpoint) => {
            if (endpoint.type) return endpoint.type;
            const lastChar = endpoint.id.slice(-1);
            const num = parseInt(lastChar);
            if (!isNaN(num)) {
                return num % 2 === 1 ? 'concave' : 'convex';
            }
            return null;
        };
        
        // 凸端点（接続する側）- 青色
        rails.forEach(shape => {
            const visibility = getRailLayerVisibility(shape);
            if (visibility === 'hidden') return; // 上の階層は表示しない
            ctx.save();
            ctx.globalAlpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
            ctx.fillStyle = 'blue';
            shape.getEndpointsZ().forEach(endpoint => {
                const epType = getEndpointType(endpoint);
                const pp = projectPoint(endpoint.x, endpoint.y, endpoint.z);
                
                if (epType === 'convex') {
                    const pointAngleRad = endpoint.angle * Math.PI / 180;
                    ctx.beginPath();
                    ctx.arc(pp.x, pp.y, 4, pointAngleRad, pointAngleRad + Math.PI);
                    ctx.fill();
                } else if (epType === 'concave') {
                    rootPoints.push({ endpoint, pp, alpha: ctx.globalAlpha });
                }
            });
            ctx.restore();
        });
        
        // 凹端点（受け入れる側）- オレンジ色
        rootPoints.forEach(({ endpoint: rpoint, pp, alpha }) => {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = 'orange';
            const pointAngleRad = rpoint.angle * Math.PI / 180;
            ctx.beginPath();
            ctx.arc(pp.x, pp.y, 4, pointAngleRad + Math.PI, pointAngleRad + 2 * Math.PI);
            ctx.fill();
            ctx.restore();
        });
    }

// ========================================
// 階層表示（地上z=0が1階、z=1が2階）
// スクリーニングは所属階（最低点の階、2026-12-20決定）で一貫させる:
// 所属階＝表示階のレールだけ通常表示し、所属階が下なら半透明（dim）、
// 上なら非表示（hidden）。坂レールが所属階と上の階の両方で通常表示
// される「ゆれ」をなくすため、端点z範囲の重なりでは判定しない。
// 階をまたぐ端点には多階層アイコンを出し、接続先の階が分かるようにする
// （上の階表示では dim の坂レールにもアイコンを出す）。
// LAYER_DISPLAY_SPAN は「その階の0/4〜3/4」の範囲として、
// スナップ・新規追加の同階判定に使う。
// ========================================
const LAYER_DISPLAY_SPAN = 0.75;
const LAYER_DIM_ALPHA = 0.25;

// 所属階の基準zと表示階（基準z）から表示区分を返す
function layerVisibilityForFloorZ(floorZ, layer) {
    if (layer === -1) return 'normal'; // 全階表示
    if (floorZ < layer) return 'dim';    // 下の階層に所属
    if (floorZ > layer) return 'hidden'; // 上の階層に所属
    return 'normal';
}

// 互換用: z範囲から所属階（最低点の階）を求めて判定する
function layerVisibilityForZRange(zMin, zMax, layer) {
    return layerVisibilityForFloorZ(Math.floor(zMin + 1e-6), layer);
}

// レールの端点z範囲
function getRailZRange(rail) {
    return rail.getZRange();
}

// 所属階の基準z。基点（rail.z）ではなく最低点で定義する
// （2026-12-20決定）。坂レールは低い方の階に所属する。
function getRailFloorZ(rail) {
    return rail.getFloorZ();
}

function getRailFloor(rail) {
    return getRailFloorZ(rail) + 1; // 地上z=0が1階
}

function getRailLayerVisibility(rail, layer = activeLayer) {
    return layerVisibilityForFloorZ(getRailFloorZ(rail), layer);
}

// 2D編集でレール本体を選択できるか（2026-12-22plalayout指示）。
// 単階表示では所属階＝表示階の通常表示レールだけを対象とし、
// dim（下の所属階）・hidden（上の所属階）はドラッグ・メニュー・
// 削除・旗編集の対象にしない。全階表示では従来どおり全レールが対象。
// 端点タップによる設置マーカー選択は別扱いで、dim端点は従来どおり選べる。
function isRailSelectableInCurrentLayer(rail) {
    return !!rail && rails.includes(rail) &&
        getRailLayerVisibility(rail) === 'normal';
}

// 階切替・読込・削除・undo/redo後に、表示階外または消えたレールへの
// 選択・メニュー・ドラッグ参照を残さない。設置マーカーの進行状態
// （railProgression / LastselectedShape）は追加原点として別に扱うため、
// ここでは消さない（消えたレールへの参照は getLastEndpoint 側で正規化）。
function clearSelectionOutsideCurrentLayer() {
    if (selectedShape && !isRailSelectableInCurrentLayer(selectedShape)) {
        selectedShape = null;
    }
    if (typeof fsMenuTargetRail !== 'undefined' && fsMenuTargetRail &&
            !isRailSelectableInCurrentLayer(fsMenuTargetRail)) {
        fsMenuTargetRail = null;
        if (typeof fsMenuOpen !== 'undefined') fsMenuOpen = false;
    }
    if (typeof dragging !== 'undefined' && dragging &&
            !isRailSelectableInCurrentLayer(dragging)) {
        dragging = null;
        if (typeof draggingGroup !== 'undefined') draggingGroup = null;
        if (typeof ghostOffset !== 'undefined') ghostOffset = null;
        if (typeof isPanning !== 'undefined') isPanning = false;
        if (typeof dragHistoryToken !== 'undefined') dragHistoryToken = null;
    }
    if (typeof longPressState !== 'undefined' && longPressState &&
            longPressState.targetShape &&
            !isRailSelectableInCurrentLayer(longPressState.targetShape)) {
        longPressState.targetShape = null;
    }
    if (typeof document !== 'undefined' && document.querySelectorAll) {
        document.querySelectorAll('.context-menu').forEach(menu => {
            menu.style.display = 'none';
        });
    }
}

// 多階層アイコンを出すべきレールか。通常表示のレールに加え、
// 上の階表示で dim になっているが表示階まで届く坂レールにも出し、
// 接続先（下の所属階）が分かるようにする。
function shouldDrawLayerIcons(rail) {
    if (activeLayer === -1) return false;
    const visibility = getRailLayerVisibility(rail);
    if (visibility === 'hidden') return false;
    if (visibility === 'dim' && getRailZRange(rail).zMax < activeLayer - 0.01) return false;
    // 表示階と違う階の端点がある場合のみ実際にアイコンが出る
    return rail.getEndpointsZ().some(ep => Math.floor(ep.z + 1e-6) !== activeLayer);
}

// 多階層アイコン: 表示範囲の境界を越える端点に、繋がる先の階を示す
function drawMultiLayerIcons(rail) {
    if (activeLayer === -1) return;
    rail.getEndpointsZ().forEach(ep => {
        // 端点の階（floor(z)）が表示階と違う場合に、その階を示す。
        // 例: 1階所属のニュー坂の上端z=1は1階表示で▲2、
        // 2階表示では dim の同レールの下端z=0に▼1が出る。
        const epFloorZ = Math.floor(ep.z + 1e-6);
        let dir = null;
        if (epFloorZ > activeLayer) dir = 'up';
        else if (epFloorZ < activeLayer) dir = 'down';
        if (!dir) return;
        const floor = epFloorZ + 1; // 地上z=0が1階
        const pp = projectPoint(ep.x, ep.y, ep.z);
        drawLayerLinkIcon(pp.x, pp.y, dir, floor);
    });
}

function drawLayerLinkIcon(x, y, dir, floor) {
    const r = 11;
    const cy = y + 18; // 端点の少し上（ワールド+yは画面上方向）
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = dir === 'up' ? '#e65100' : '#1565c0';
    ctx.stroke();
    // ワールド座標はy反転しているため、文字だけ反転を戻す
    ctx.translate(x, cy);
    ctx.scale(1, -1);
    ctx.fillStyle = dir === 'up' ? '#e65100' : '#1565c0';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((dir === 'up' ? '▲' : '▼') + floor, 0, 0);
    ctx.restore();
}

// ========================================
// 真120°アイソメトリック投影（試作）
// 手順: 平面座標をZ軸まわりに (11° + isoRotationStep*45°) 回転し、
//   screenX = (b - a) * cos30°
//   screenY = -(a + b) * sin30° + z * LAYER_HEIGHT   （+yが画面上方向）
// で投影する。11°のずらしにより、レールの向き（45°の倍数）が
// 画面の水平・垂直と完全に重ならない。鉛直軸=(0,+1) で、
// 3軸は等長・互いに120°。鉛直の水平ずれは0、
// 平面の円は短径/長径=1/√3 の楕円になる。
// screenX の符号に注意: 2D表示は +x が右・+y が上（反時計回りが正）で、
// アイソメでも平面の向き（符号付き面積）が保たれる必要がある。
// (a - b) とすると東軸が右下・北軸が左下になり、2D図に対して
// 鏡像反転してしまう（2026-12-21報告・修正）。視線は手前方向
// (a + b) が増える側からで、深度キーもその向き。
// projection3D がOFFのときは恒等変換（2D編集表示は従来通り）。
// ========================================
// アイソメ回転角（11°ずらし＋45°刻み）。投影・逆投影・
// 橋脚面の深度勾配はすべてこの角を使う。
function isoTheta() {
    return ISO_ROTATION_OFFSET + isoRotationStep * Math.PI / 4;
}

function isoRotatePlan(x, y) {
    const theta = isoTheta();
    const cos = Math.cos(theta), sin = Math.sin(theta);
    return { a: x * cos - y * sin, b: x * sin + y * cos };
}

function projectPoint(x, y, z) {
    if (!projection3D) return { x, y };
    const { a, b } = isoRotatePlan(x, y);
    return {
        x: (b - a) * ISO_COS30,
        y: -(a + b) * ISO_SIN30 + (z || 0) * LAYER_HEIGHT
    };
}

// ========================================
// 表示中心の保持（回転中心・2D/アイソメ切替時の中心合わせ）
// 「表示されている図の中心」は、画面中心に表示されている
// 地上（z=0）のワールド位置として定義する。回転はその位置を
// 通る鉛直軸まわりで行い、回転後もその位置が画面中心に留まる。
// 2D/アイソメ切替でも同じ位置を画面中心に合わせる。
// ズーム倍率（scale）は回転・切替では変更しない。
// ========================================

// 画面中心に対応する投影座標（drawAllの変換の逆算）
// 投影点 (x,y) の画面位置は
//   X = canvasOffsetX + scale*x, Y = canvH - canvasOffsetY - scale*y
// なので、画面中心 (canvW/2, canvH/2) に対応する投影座標は以下になる。
function viewCenterProjected() {
    return {
        x: (canvW / 2 - canvasOffsetX) / scale,
        y: (canvH / 2 - canvasOffsetY) / scale
    };
}

// 投影座標を地上（z=0）のワールド位置へ逆投影する
function unprojectGround(px, py) {
    if (!projection3D) return { x: px, y: py };
    // px = (b - a) * cos30, py = -(a + b) * sin30 (z=0)
    const diff = px / ISO_COS30;   // b - a
    const sum = -py / ISO_SIN30;   // a + b
    const a = (sum - diff) / 2;
    const b = (sum + diff) / 2;
    // isoRotatePlan の逆回転
    const theta = isoTheta();
    const cos = Math.cos(theta), sin = Math.sin(theta);
    return { x: a * cos + b * sin, y: -a * sin + b * cos };
}

// 現在画面中心に表示されている地上のワールド位置
function viewCenterWorldGround() {
    const c = viewCenterProjected();
    return unprojectGround(c.x, c.y);
}

// 指定した地上ワールド位置が画面中心に来るようオフセットを設定する
// （現在の表示モード・回転ステップで投影して合わせる）
function centerViewOnWorldGround(w) {
    const p = projectPoint(w.x, w.y, 0);
    canvasOffsetX = canvW / 2 - scale * p.x;
    canvasOffsetY = canvH / 2 - scale * p.y;
}

// アイソメ図を45°刻みで回転する。回転中心は表示中の図の中心で、
// 回転後も同じワールド位置が画面中心に留まる。
function rotateIsoView(deltaSteps) {
    if (!projection3D) return;
    const center = viewCenterWorldGround();
    isoRotationStep = ((isoRotationStep + deltaSteps) % 8 + 8) % 8;
    centerViewOnWorldGround(center);
}

// 2D図とアイソメ図を切り替える。切替前後で表示中心の
// ワールド位置（地上）が画面中心に保たれる。
// アイソメへ切り替えるたびに、初期方向「南」表示から始める
// （回転角は11°ずらし。2026-12-21決定）。
function setProjection3D(on) {
    if (projection3D === on) return;
    const center = viewCenterWorldGround();
    projection3D = on;
    if (on) isoRotationStep = ISO_INITIAL_STEP;
    centerViewOnWorldGround(center);
}

// アイソメ描画順キー（小さいほど奥＝先に描く）
// 視線方向への射影に比例する量で、奥・低いものから手前・高いものへ描く。
// 点のキーは平面位置の奥行き (a+b) に高さ z*LAYER_HEIGHT を加えたもの。
function isoPointDepth(x, y, z) {
    const { a, b } = isoRotatePlan(x, y);
    return (a + b) + (z || 0) * LAYER_HEIGHT;
}

// レール全体の代表キーは中心線の平均（中心線が取れないレールは端点の平均）。
// ただし実際のアイソメ描画ではレール全体を1つのキーで代表させず、
// 中心線を短い区間に分割し、区間ごとの局所深度で橋脚の面区間と混ぜてソートする
// （buildIsoDrawItems 参照）。代表キーは仮表示・アイコン等の用途に残す。
function isoDepthKey(rail) {
    const lines = getCenterlines(rail);
    const pts = lines.length > 0 ? lines.flat() : rail.getEndpointsZ();
    if (!pts || pts.length === 0) return 0;
    let sum = 0;
    pts.forEach(pt => {
        sum += isoPointDepth(pt.x, pt.y, pt.z);
    });
    return sum / pts.length;
}

function isSlopeRail(rail) {
    return rail.railType === 'slopeStr' || rail.railType === 'slopeCurve';
}

// 坂レールの側面形状（トランジション曲線、2026-12-20決定）
// 実物は導入部が水平で、滑らかに勾配へ移り、上端でも水平に接する。
// 中心線zは両端のトランジション区間で勾配が0から一定勾配へ
// 滑らかに立ち上がり（smoothstep型）、中間は一定勾配区間とする。
// トランジション長は定数で調整可能:
// - 坂曲線: 橋脚部分＋α（SUPPORT_SECTION_LENGTH + SLOPE_CURVE_TRANSITION_ALPHA）
// - ニュー坂: 橋脚区間長さの約2倍（SUPPORT_SECTION_LENGTH * NEW_SLOPE_TRANSITION_FACTOR）
const SUPPORT_SECTION_LENGTH = 15;      // 橋脚部分の縦方向長さ（ワールド単位、概算）
const SLOPE_CURVE_TRANSITION_ALPHA = 5; // 坂曲線の「＋α」
const NEW_SLOPE_TRANSITION_FACTOR = 2;  // ニュー坂は橋脚区間長さの約2倍

// トランジション区間の割合 a（全長のうち片端分、0<a<=0.5）
function slopeTransitionRatio(rail) {
    let arcLength, transitionLength;
    if (rail.railType === 'slopeCurve') {
        arcLength = rail.radius * rail.turnAngle * Math.PI / 180;
        transitionLength = SUPPORT_SECTION_LENGTH + SLOPE_CURVE_TRANSITION_ALPHA;
    } else if (rail.railType === 'slopeStr') {
        arcLength = rail.length;
        transitionLength = SUPPORT_SECTION_LENGTH * NEW_SLOPE_TRANSITION_FACTOR;
    } else {
        return 0;
    }
    return Math.min(0.5, transitionLength / arcLength);
}

// 坂の側面プロファイル f(t): t=0で0、t=1で1、両端で水平接線（f'=0）、
// 単調増加。中間区間の勾配 g=1/(1-a) で全高差をまかなう。
function slopeProfile(rail, t) {
    const a = slopeTransitionRatio(rail);
    if (a <= 0) return t;
    const g = 1 / (1 - a);
    if (t < a) {
        const u = t / a;
        // 勾配が g*smoothstep(u) で立ち上がる区間の積分
        return g * a * (u * u * u - 0.5 * u * u * u * u);
    }
    if (t > 1 - a) {
        const u = (1 - t) / a;
        return 1 - g * a * (u * u * u - 0.5 * u * u * u * u);
    }
    return g * a / 2 + g * (t - a);
}

// 中心線抽出（derived層への布石）
// 単純レール（直線系・曲線系・Slide）の中心線ポリライン
// [{x, y, z}, ...] を返す。zは坂レールではトランジション曲線
// （slopeProfile）、それ以外は両端点zの線形補間。
// 複合レール等は null を返す（集約は getCenterlines 側で行う）。
function getCenterline(rail, segments) {
    const eps = rail.getEndpointsZ();
    if (eps.length < 2) return null;
    const z0 = eps[0].z, z1 = eps[1].z;
    const angleRad = rail.angle * Math.PI / 180;
    const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
    const toWorld = (lx, ly, t) => ({
        x: rail.x + lx * cos - ly * sin,
        y: rail.y + lx * sin + ly * cos,
        z: z0 + (z1 - z0) * (isSlopeRail(rail) ? slopeProfile(rail, t) : t)
    });
    if (rail instanceof Curve) { // SlopeCurveRail を含む
        const n = segments || Math.max(4, Math.round(rail.turnAngle / (isSlopeRail(rail) ? 2.5 : 5)));
        const turnRad = rail.turnAngle * Math.PI / 180;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            let lx, ly;
            if (rail.direction === DIRECTION_LEFT) {
                const a = t * turnRad;
                lx = -rail.radius + rail.radius * Math.cos(a);
                ly = rail.radius * Math.sin(a);
            } else {
                const a = Math.PI - t * turnRad;
                lx = rail.radius + rail.radius * Math.cos(a);
                ly = rail.radius * Math.sin(a);
            }
            pts.push(toWorld(lx, ly, t));
        }
        return pts;
    }
    if (rail instanceof Slide) {
        // 2D描画と同じ3次ベジェ: 制御点 (0,0) (0,L/2) (slide,L/2) (slide,L)
        const n = segments || 24;
        const p0 = { x: 0, y: 0 };
        const p1 = { x: 0, y: rail.length * 0.5 };
        const p2 = { x: rail.slide, y: rail.length * 0.5 };
        const p3 = { x: rail.slide, y: rail.length };
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const bp = cubicBezierPoint(t, p0, p1, p2, p3);
            pts.push(toWorld(bp.x, bp.y, t));
        }
        return pts;
    }
    if (rail instanceof StraightRail) { // SlopeStraightRail を含む
        const n = segments || (isSlopeRail(rail) ? 32 : 1);
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            pts.push(toWorld(0, rail.length * t, t));
        }
        return pts;
    }
    return null;
}

// 案Bの中心線インターフェース: レールが提供する走行線の
// 中心線ポリラインの配列を返す。
// 単純レール（直線・曲線・坂・坂曲線・Slide）は1本。
// 複合レール（ポイント類・複線・特殊）は構成部品のうち
// isTrack が false でないものの中心線を再帰的に集約する。
// 構造材（isTrack=false）は含めず、getStructureCenterlines で別に返す。
// 構成部品は親レールの z を引き継いでいないため、集約時に
// 親子間の z 差分を加算して高さを合わせる。
// 中心線を持たないレール（長さ0の旗・ジョイント等）は空配列となり、
// アイソメでは仮表示になる。
function collectCenterlines(rail, wantTrack, zOffset) {
    if (rail instanceof ComplexRail) {
        rail._sync();
        const lines = [];
        rail.components.forEach(c => {
            const isTrack = c.isTrack !== false;
            // 構造材の集約では、走行線の子孫は対象にしない。
            // 走行線の集約では、構造材の子孫は対象にしない。
            // （現行の構成部品は単純レールのみだが、入れ子でも破綻しない）
            if (c instanceof ComplexRail) {
                // 構造材と明示された複合部品は丸ごと構造材として扱う
                if (isTrack || !wantTrack) {
                    lines.push(...collectCenterlines(
                        c, wantTrack, zOffset + (rail.z || 0) - (c.z || 0)));
                }
            } else if (isTrack === wantTrack) {
                lines.push(...collectCenterlines(
                    c, wantTrack, zOffset + (rail.z || 0) - (c.z || 0)));
            }
        });
        return lines;
    }
    // 単純レール自体は走行線（isTrack=false と明示された場合のみ構造材）
    if ((rail.isTrack !== false) !== wantTrack) return [];
    const pts = getCenterline(rail);
    if (!pts) return [];
    if (zOffset) pts.forEach(pt => { pt.z += zOffset; });
    return [pts];
}

function getCenterlines(rail) {
    return collectCenterlines(rail, true, 0);
}

// 構造材（十字ポイントの非走行カーブ、Uターンの非レール部品）の
// 中心線。アイソメでは走行線より下に板状に描く。
function getStructureCenterlines(rail) {
    return collectCenterlines(rail, false, 0);
}

function isIsoDrawableRail(rail) {
    return getCenterlines(rail).length > 0;
}

// アイソメ描画の区間分割: レール全体を中心線平均の単一深度キーで
// 代表させると、螺旋のように上下が重なるレイアウトで局所的な前後関係と
// 食い違い、ジョイントを支える手前柱がレールの奥に隠れてしまう。
// そのため中心線を短い区間に分割し、各区間の中点の局所深度
// （平面位置＋高さ）で橋脚の面区間と混ぜてソートする。
const ISO_RAIL_PIECE_MAX_LENGTH = 4; // 区間の最大平面長（ワールド単位）
// 区間境界の継ぎ目（太線の端の刻み）を消すため、内部の区間端を
// 進行方向へ少しだけ重ねる。半透明（dim）時は重なりが濃く見えるため
// 重ねない（呼び出し側で overlap=0 にする）。
const ISO_RAIL_PIECE_OVERLAP = 1.2;

function subdivideCenterline(pts, overlap = ISO_RAIL_PIECE_OVERLAP) {
    const pieces = [];
    for (let i = 0; i + 1 < pts.length; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const n = Math.max(1, Math.ceil(len / ISO_RAIL_PIECE_MAX_LENGTH));
        for (let j = 0; j < n; j++) {
            const t0 = j / n, t1 = (j + 1) / n;
            const a = { x: p0.x + (p1.x - p0.x) * t0,
                        y: p0.y + (p1.y - p0.y) * t0,
                        z: p0.z + (p1.z - p0.z) * t0 };
            const b = { x: p0.x + (p1.x - p0.x) * t1,
                        y: p0.y + (p1.y - p0.y) * t1,
                        z: p0.z + (p1.z - p0.z) * t1 };
            const depth = isoPointDepth((a.x + b.x) / 2, (a.y + b.y) / 2,
                                        (a.z + b.z) / 2);
            if (overlap > 0 && len > 0) {
                const ux = (p1.x - p0.x) / len, uy = (p1.y - p0.y) / len;
                const uz = (p1.z - p0.z) / len;
                if (i > 0 || j > 0) {
                    a.x -= ux * overlap; a.y -= uy * overlap; a.z -= uz * overlap;
                }
                if (i + 1 < pts.length - 1 || j + 1 < n) {
                    b.x += ux * overlap; b.y += uy * overlap; b.z += uz * overlap;
                }
            }
            pieces.push({ pts: [a, b], depth });
        }
    }
    return pieces;
}

// 中心線ポリラインを投影して太線で描く
// offset: 中心線の法線方向への平行移動量（溝表現用、投影前に適用）
function strokeProjectedCenterline(pts, width, color, offset = 0) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((pt, i) => {
        let x = pt.x, y = pt.y;
        if (offset) {
            const q = pts[Math.min(i + 1, pts.length - 1)];
            const r = pts[Math.max(i - 1, 0)];
            const dx = q.x - r.x, dy = q.y - r.y;
            const len = Math.hypot(dx, dy) || 1;
            x += -dy / len * offset;
            y += dx / len * offset;
        }
        const sp = projectPoint(x, y, pt.z);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
    });
    ctx.stroke();
    ctx.restore();
}

// 坂レールを中心線投影で描く（旧斜投影経路。現在は drawRailIso に統合済みで未使用）
function drawSlopeRailProjected(rail) {
    const pts = getCenterline(rail);
    if (!pts) { rail.draw(); return; }
    if (useRealisticRendering) {
        strokeProjectedCenterline(pts, 14, 'black');
        strokeProjectedCenterline(pts, 12, rail.color);
        strokeProjectedCenterline(pts, 6, rail.highlightColor);
        strokeProjectedCenterline(pts, 4, rail.color);
    } else if (useRealisticRendering2) {
        strokeProjectedCenterline(pts, 2, 'black', 6);
        strokeProjectedCenterline(pts, 2, 'black', -6);
        strokeProjectedCenterline(pts, 5, rail.color);
        strokeProjectedCenterline(pts, 3, rail.highlightColor, 3.5);
        strokeProjectedCenterline(pts, 3, rail.highlightColor, -3.5);
        strokeProjectedCenterline(pts, 3, rail.color, 4.5);
        strokeProjectedCenterline(pts, 3, rail.color, -4.5);
    } else {
        strokeProjectedCenterline(pts, rail.width, rail.color);
    }
}

// 橋脚（見た目描画のみ、設置可否判定は対象外）
// 配置は原則としてジョイント部（z>0 の端点）のみにし、カーブ途中など中心線中間点には置かない。
// 例外はUターンレールで、基部複線橋脚に加えてループ周囲へ単線橋脚を6基置く（下記）。
// 高さ構成は「ブロック橋脚（1層=66mm）×整数段＋ミニ橋脚（1/4層）×0〜3段」
// として扱う。1/4が4つそろう部分は分割線なしのブロック橋脚として表示し、
// 1/4刻みの区切り線はミニ橋脚部分にのみ入る（ブロック橋脚同士・
// ブロックとミニの境目である整数層の位置には境目の線を入れる）。
// 坂曲線の上端ジョイントでは、上部側に付いたミニ橋脚相当の付属部が
// 1/4層分の空間を占めるため、橋脚は1/4層分低く止め、付属部は
// レール側構造として坂曲線の色で描く。
//
// 形状は PIER_SHAPE で切り替える。既定（'gate'）では、
// ブロック橋脚（1層）と坂曲線付属部を柱2本＋上部（梁・受け面）の
// ゲート型（ピラー表示）とする。ブロック橋脚は1段ごとに、
// その段を8分割した一番上（1/8層）を直方体（梁・受け面）とし、
// それより下はピラー表示とする（plalayout指示。これが完成形）。
// ミニ橋脚（1/4層）だけは直方体一つで表示する（plalayout指示。
// その分だけ開口部は塞がる）。全パーツ直方体一つ（'block'）は
// 比較用に残すのみ。区間分割による局所深度ソートはどの形状でも
// 共通に使える。
const PIER_SHAPE = 'gate';      // 'gate'=柱2本＋上部 / 'block'=直方体一つ（比較用）
const PIER_HALF_SPAN = 11;      // ゲート型: 柱中心の横方向オフセット
const PIER_COLUMN_WIDTH = 6;    // ゲート型: 柱の太さ（横方向）
const PIER_LEG_HALF_WIDTH = 3;  // ゲート型: 柱の横方向半幅（内端は中心±8、開口幅16）
const PIER_LEG_HALF_DEPTH = 5;  // ゲート型: 柱の縦方向（進行方向）半奥行き
const PIER_LEG_OVERLAP_DISTANCE = PIER_COLUMN_WIDTH; // 複線橋脚: 柱中心同士がこの距離未満なら重なるとみなす
const PIER_LEG_OVERLAP_DIR_DOT = 0.9; // 複線橋脚: 進行方向がほぼ平行（|内積|がこの値超）の場合のみ柱省略の対象
const PIER_BEAM_HEIGHT_BLOCK = 0.125; // ゲート型: ブロック橋脚1段を8分割した最上部（梁・受け面）の高さ（層）
const PIER_BEAM_HEIGHT_MINI = 0.10;  // ゲート型: 付属部の上部の高さ（層）
const PIER_BLOCK_HALF_WIDTH = 14; // 直方体: 横方向（レール直交方向）の半幅
                                  // （柱中心±11＋柱太さ6の外端±14に合わせる）
const PIER_BLOCK_HALF_DEPTH = 5;  // 直方体: 縦方向（進行方向）の半奥行き
                                  // （平面図の付属部ブロック縦10に合わせる）
const PIER_COLOR = '#ffd21f';       // 橋脚の黄色（橋脚）
const PIER_COLOR_NEAR = '#ffd21f';  // ゲート型: 手前柱
const PIER_COLOR_FAR = '#e3a008';   // ゲート型: 奥柱（黄色系の陰影）
const PIER_EDGE_COLOR = 'rgba(146,96,0,0.75)';
const PIER_SEGMENT_WEAK_COLOR = 'rgba(146,96,0,0.45)'; // ミニ橋脚同士の区切り（弱）
const SLOPE_ATTACHMENT_HEIGHT = 0.25; // 坂曲線付属部の高さ（ミニ橋脚1個分）
// 平面図の橋脚ジョイント表示（2026-12-25plalayout指示）。
// 坂曲線付属部の平面形状に合わせ、脚部は中心±11・横8×縦10、
// 横材は縦6とする。レール幅14（半幅7）の外側に脚部が見える。
const PLAN_PIER_LEG_HALF_WIDTH = 4;
const PLAN_PIER_LEG_HALF_DEPTH = 5;
const PLAN_PIER_BEAM_HALF_DEPTH = 3;
const PLAN_PIER_BEAM_EXTRA_HALF_WIDTH = 1;
// 支持部の梁（上部材）はレールの直下にある構造であり、レールに
// 覆われる中央部（レール幅14の範囲）が支えるレールの太線描画を
// 覆ってはならない。ただし梁の面全体を大きく奥へ寄せると、同じ
// 支持部の奥柱・下段部品より先に描かれてしまい、それらが梁の
// 上面・側面に重なって切り欠き状の段差に見える（2026-12-20報告）。
// そこで上面と進行方向の端面はレール幅の中央部と両脇に分割し、
// 中央部だけを小さく奥へ寄せてレールの下に入れ、両脇と横方向の
// 側面は自然な局所深度で描く。柱（脚部）も寄せない
// （手前柱はレールの手前、奥柱は奥という従来の前後関係を維持する）。
const SUPPORT_RAIL_COVER_HALF_WIDTH = 7; // レール幅14の半分
const SUPPORT_RAIL_COVER_DEPTH_BIAS = 8; // 中央部のみの小さな深度寄せ
const SLOPE_ATTACHMENT_EDGE_COLOR = 'rgba(0,32,80,0.85)';

// 駅（J-28）の両端支持（2026-12-23plalayout指示）。
// 高架駅は両端を複線ブロック橋脚にして、ホームを含む駅を
// のせるスペースを確保する。駅の線路中心をu=0、ホーム側へ
// 複線間隔22の位置に仮想の第2線中心を置くと、複線橋脚の
// 柱はホーム側外柱u=±33と反対側柱u=∓11、梁はその外端まで
// 延びる。支持部は通常の複線ペアリングには入れず
// （noPierPairing）、高さ区間ごとに複線として直接数えるため、
// 既存ペアリングと二重計上しない。駅より上の区間だけが
// 続く場合は、その区間は通常の単線支持に戻る。
// 同じジョイントにホームが反対側の駅が集まる場合は、両側へ
// 延びる支持として複線ブロック橋脚2基分で数える。
function finalizeStationSupport(pier) {
    if (!pier.stationSideVectors || pier.stationSideVectors.length === 0) {
        return pier;
    }
    const px = pier.dirY, py = -pier.dirX;
    const sides = new Set();
    pier.stationSideVectors.forEach(v => {
        const dot = v.x * px + v.y * py;
        if (Math.abs(dot) > 1e-9) sides.add(dot > 0 ? 1 : -1);
    });
    pier.stationSides = [...sides];
    pier.noPierPairing = true;
    return pier;
}

function stationSupportGeometry(pier, zTop) {
    if (!pier || !pier.stationSides || pier.stationSides.length === 0) {
        return null;
    }
    if (zTop > (pier.stationTopZ || 0) + 1e-9) return null;
    if (pier.stationSides.length >= 2) {
        return { wide: true, legUs: [-33, -11, 11, 33],
                 beamCenterU: 0, beamHalfWidth: 36, countMultiplier: 2 };
    }
    const side = pier.stationSides[0];
    const center = 11 * side;
    return { wide: true,
             legUs: [center - 22, center + 22].sort((a, b) => a - b),
             beamCenterU: center, beamHalfWidth: 25, countMultiplier: 1 };
}

function supportGeometryAt(pier, zTop) {
    return stationSupportGeometry(pier, zTop) || {
        wide: false, legUs: [-PIER_HALF_SPAN, PIER_HALF_SPAN],
        beamCenterU: 0, beamHalfWidth: PIER_BLOCK_HALF_WIDTH,
        countMultiplier: 1
    };
}

// Uターンレールの特殊な橋脚配置（2026-12-22plalayout指示・訂正、写真による）。
// 基部2端点の複線橋脚に加え、単線ブロック橋脚を1段につき6個使う。
// 6基の位置は主ループ（270°の円弧成分）を基準とし、複線部から
// 円弧へ切り替わる始点・終点（2基）、最奥部である円弧中点
// （始点から135°、1基）、切り替わり点と最奥部の中間点
// （始点から67.5°と202.5°、2基）、およびレール上ではない
// 最奥部の対面（円弧中心を挟んで最奥部と反対側、1基）とする。
// レール上の5基の向きは中心線の接線方向とし、ゲート型橋脚が
// レールを両脇から挟む。対面の1基は最奥部と平行な向きとする。
// 主ループ成分から導出するため、type U/V・位置・角度に追随する。
// 周囲6基は単線用なので、近接支持部と複線ペアにしないよう
// noPierPairing を付ける（基部2端点同士の複線判定は従来どおり）。
function uturnPeripheralPierSupports(rail, alpha) {
    if (!rail || !(rail.z > 0)) return [];
    const isUTurn = (typeof UTurnRail !== 'undefined' &&
                     rail instanceof UTurnRail) ||
        (rail.constructor && rail.constructor.name === 'UTurnRail') ||
        (typeof rail.getRailType === 'function' &&
         rail.getRailType() === 'uturn');
    if (!isUTurn) return [];
    if (typeof rail._sync === 'function') rail._sync();
    const mainLoop = () => (rail.components || [])
        .filter(c => c.isTrack !== false && c instanceof Curve)
        .sort((a, b) => (b.turnAngle || 0) - (a.turnAngle || 0))[0];
    let main = mainLoop();
    // 生成直後は構成部品の半径が未確定な場合があるため、
    // その場合だけ再構築してから円弧形状を取る。
    if (main && !Number.isFinite(main.radius)) {
        rail._dirty = true;
        if (typeof rail._sync === 'function') rail._sync();
        main = mainLoop();
    }
    if (!main || !Number.isFinite(main.radius)) return [];

    const angleRad = (main.angle || 0) * Math.PI / 180;
    const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
    const toWorldPoint = (lx, ly) => ({
        x: main.x + lx * cos - ly * sin,
        y: main.y + lx * sin + ly * cos
    });
    const toWorldDirection = (lx, ly) => {
        const dirX = lx * cos - ly * sin;
        const dirY = lx * sin + ly * cos;
        const len = Math.hypot(dirX, dirY) || 1;
        return { dirX: dirX / len, dirY: dirY / len };
    };
    // getCenterline() の曲線式と同じ局所座標で、円弧上の位置と
    // 接線方向を解析的に求める。始点・終点でも接線がずれない。
    const arcPoint = t => {
        const turnRad = main.turnAngle * Math.PI / 180;
        let lx, ly, tx, ty;
        if (main.direction === DIRECTION_LEFT) {
            const a = t * turnRad;
            lx = -main.radius + main.radius * Math.cos(a);
            ly = main.radius * Math.sin(a);
            tx = -Math.sin(a);
            ty = Math.cos(a);
        } else {
            const a = Math.PI - t * turnRad;
            lx = main.radius + main.radius * Math.cos(a);
            ly = main.radius * Math.sin(a);
            tx = Math.sin(a);
            ty = -Math.cos(a);
        }
        return { ...toWorldPoint(lx, ly), ...toWorldDirection(tx, ty) };
    };

    // 270°円弧の始点から 0°、67.5°、135°、202.5°、270°。
    const arcSupports = [0, 0.25, 0.5, 0.75, 1].map(arcPoint);
    const deepest = arcSupports[2];
    const centerLocalX = main.direction === DIRECTION_LEFT
        ? -main.radius : main.radius;
    const center = toWorldPoint(centerLocalX, 0);
    const opposite = {
        x: center.x * 2 - deepest.x,
        y: center.y * 2 - deepest.y,
        dirX: deepest.dirX,
        dirY: deepest.dirY
    };
    return [...arcSupports, opposite]
        .filter(pt => Number.isFinite(pt.x) && Number.isFinite(pt.y))
        .map(pt => ({ x: pt.x, y: pt.y, z: rail.z, topZ: rail.z,
                      dirX: pt.dirX, dirY: pt.dirY, alpha,
                      attachmentAlpha: 0, attachmentColor: null,
                      noPierPairing: true, uturnPeripheral: true }));
}

// 全レールのジョイント端点から橋脚を収集する。
// 同一位置・同一高さのジョイント（接続された端点同士）は1基にまとめる。
// 坂曲線の上端が集まるジョイントでは、付属部が占める1/4層分だけ
// 橋脚の上端（topZ）を下げ、付属部の描画情報（attachmentAlpha /
// attachmentColor）を1基分だけ保持する。接続先レールの端点が同じ
// ジョイントに集まっても、橋脚・付属部が二重にならない。
// 配置の向きは、そのジョイントに集まる端点の進行方向の平均に直交させる
// （カーブ接続で方向が変わる場合も両レールに対して対称に近づく）。
// 階層表示で hidden のレールの端点は対象外とし、alpha は最も濃いものに合わせる。
// 集計用に includeAllRails を指定した場合は、描画軽減（skipDraw）と
// 階層表示（dim / hidden）にかかわらず全レールを対象にする。
function collectPiers(railList, options = {}) {
    const includeAllRails = !!options.includeAllRails;
    // 自動のりかえ駅を重ねた場合、四隅の太い信号柱が上段駅を
    // 支えるため、上段駅直下のブロック橋脚は不要（2026-12-23指示）。
    // 重ね判定: 同じ平面位置（原点差0.5単位未満）・向きは180度
    // 回転まで許容（角度差1度未満）・z差がちょうど1層（誤差0.01）。
    // 上段駅の端点位置のジョイントは、接続先レール側からも
    // 橋脚を生成しない。下段駅自体の支持は従来どおり。
    const stackedJointKeys = new Set();
    const autoStations = railList.filter(
        rail => rail.railType === 'stationAutoTransfer');
    autoStations.forEach(upper => {
        const stackedExact = autoStations.some(lower => lower !== upper &&
            Math.hypot(lower.x - upper.x, lower.y - upper.y) < 0.5 &&
            (Math.abs(((upper.angle - lower.angle) % 180 + 180) % 180) < 1 ||
             Math.abs(((upper.angle - lower.angle) % 180 + 180) % 180) > 179) &&
            Math.abs((upper.z || 0) - (lower.z || 0) - 1) < 0.01);
        if (!stackedExact) return;
        upper.getEndpointsZ().forEach(ep => {
            stackedJointKeys.add(
                Math.round(ep.x * 2) / 2 + ',' +
                Math.round(ep.y * 2) / 2 + ',' +
                Math.round(ep.z * 100) / 100);
        });
    });
    const byKey = new Map();
    railList.forEach(rail => {
        if (!includeAllRails && rail.skipDraw) return;
        const visibility = includeAllRails
            ? 'normal' : getRailLayerVisibility(rail);
        if (visibility === 'hidden') return;
        const alpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
        const eps = rail.getEndpointsZ();
        eps.forEach((ep, epIndex) => {
            if (!(ep.z > 0)) return; // 地上（z=0）には描かない
            const key = Math.round(ep.x * 2) / 2 + ',' +
                        Math.round(ep.y * 2) / 2 + ',' +
                        Math.round(ep.z * 100) / 100;
            if (stackedJointKeys.has(key)) return; // 重ねた駅の直下
            // 坂曲線の上端では付属部が1/4層分を占めるので、
            // 橋脚パーツはその分だけ不要（上端を下げる）
            const isSlopeUpper = rail.railType === 'slopeCurve' &&
                typeof rail.getUpperEndpointIndex === 'function' &&
                epIndex === rail.getUpperEndpointIndex();
            const candidateTopZ = ep.z - (isSlopeUpper ? SLOPE_ATTACHMENT_HEIGHT : 0);
            // 端点角度から進行方向ベクトル（符号は凹凸で反転しうる）
            const a = (ep.angle || 0) * Math.PI / 180;
            let dx = -Math.sin(a), dy = Math.cos(a);
            let pier = byKey.get(key);
            if (!pier) {
                pier = { x: ep.x, y: ep.y, z: ep.z, topZ: candidateTopZ,
                         dirX: 0, dirY: 0, alpha: 0,
                         attachmentAlpha: 0, attachmentColor: null };
                byKey.set(key, pier);
            } else if (dx * pier.dirX + dy * pier.dirY < 0) {
                dx = -dx; dy = -dy; // 平均化のため向きを揃える
            }
            // 付属部のあるジョイントでは最も低い上端に合わせる
            // （接続先レール側で橋脚を継ぎ足さない）
            if (candidateTopZ < pier.topZ) pier.topZ = candidateTopZ;
            if (isSlopeUpper && alpha > pier.attachmentAlpha) {
                pier.attachmentAlpha = alpha;
                pier.attachmentColor = rail.color;
            }
            pier.dirX += dx;
            pier.dirY += dy;
            if (alpha > pier.alpha) pier.alpha = alpha;
            if (rail.railType === 'stationJ28') {
                // ホームは凸を前として左側。局所-u方向を世界座標で記録し、
                // 支持部の向き確定後にホーム側の符号へ変換する。
                const ra = (rail.angle || 0) * Math.PI / 180;
                if (!pier.stationSideVectors) pier.stationSideVectors = [];
                pier.stationSideVectors.push({
                    x: -Math.cos(ra), y: -Math.sin(ra)
                });
                pier.stationTopZ = Math.max(pier.stationTopZ || 0, ep.z);
            }
        });
    });
    // Uターンの周囲6基を、ジョイント支持部と同じ表へ入れる。
    // 他レールのジョイントが同位置・同高さに重なる場合は同じ
    // 物理的支持部として1基にまとめ、二重に数えない。その場合も
    // 周囲支持部であるため複線ペアにはしない。
    railList.forEach(rail => {
        if (!includeAllRails && rail.skipDraw) return;
        const visibility = includeAllRails
            ? 'normal' : getRailLayerVisibility(rail);
        if (visibility === 'hidden') return;
        const alpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
        uturnPeripheralPierSupports(rail, alpha).forEach(support => {
            const key = Math.round(support.x * 2) / 2 + ',' +
                        Math.round(support.y * 2) / 2 + ',' +
                        Math.round(support.z * 100) / 100;
            const pier = byKey.get(key);
            if (!pier) {
                byKey.set(key, support);
                return;
            }
            if (support.topZ < pier.topZ) pier.topZ = support.topZ;
            if (alpha > pier.alpha) pier.alpha = alpha;
            if (Math.hypot(pier.dirX, pier.dirY) < 1e-9) {
                pier.dirX = support.dirX;
                pier.dirY = support.dirY;
            }
            pier.noPierPairing = true;
            pier.uturnPeripheral = true;
        });
    });
    const piers = [...byKey.values()];
    piers.forEach(pier => {
        const len = Math.hypot(pier.dirX, pier.dirY) || 1;
        pier.dirX /= len;
        pier.dirY /= len;
        finalizeStationSupport(pier);
    });
    return piers;
}

// 橋脚の描画順について:
// 橋脚は上段ジョイントの付属物ではなく、下段（地上側）の空間に
// 自動配置される部品として扱う。平面位置は足元の位置で決まる。
// ただし全体を足元（z=0）の深度キー1つで代表させると、高い橋脚では
// 支えるレール（深度に高さ分を含む）より常に奥と判定され、手前側が
// レールの奥に隠れて不自然になる。逆に上端の高さで代表させると、
// 奥の橋脚が手前の下段レールより後に描かれて不自然に見える。
// そこで橋脚も高さ方向に区間分割し、各区間の中点高さで深度を決めて
// レール区間と混ぜてソートする。直方体では面ごとに（面中心の平面位置＋
// 区間中点高さ）で深度を決めるため、支えるレールに対して手前側の面は
// 手前に、奥側は奥に描かれ、下段の手前を通るレールに対しても
// 区間ごとに前後が判定される。ゲート型でも柱ごとに同じ方式を使う。

// 橋脚1基の代表キー（足元中心。個別描画では面／柱ごとのキーを使う）
function pierDepthKey(pier) {
    return isoPointDepth(pier.x, pier.y, 0);
}

// 区切り線を入れる高さかどうか。橋脚上端 topZ に対し、
// 整数層の位置（ブロック橋脚同士・ブロックとミニの境目）と、
// ミニ橋脚部分（最上段の整数層より上）の1/4刻みにのみ線を入れる。
// ブロック橋脚の内部（1/4が4つそろう部分）には線を入れない。
function isSupportSegmentBoundary(z, topZ) {
    if (!(z > 1e-9) || !(z < topZ - 1e-9)) return false;
    if (Math.abs(z - Math.round(z)) < 1e-9) return true;
    return Math.abs(z * 4 - Math.round(z * 4)) < 1e-9 &&
           z > Math.floor(topZ + 1e-9) + 1e-9;
}

// 支持部1区間（下端 baseZ から上端 supportTopZ まで）を
// ブロック橋脚＋ミニ橋脚のパーツ列に分解する。
// 積み順は実物に合わせ、下からブロック橋脚（1層）を整数段積み、
// その上にミニ橋脚（1/4層）で調整する。ミニは最大3段で、
// 坂曲線付属物の直下に来る調整分になる。区間の下端が坂曲線の
// 直上（付属部の上）の場合も、まずブロック橋脚が入る。
function supportSegmentParts(baseZ, supportTopZ, alpha, overallTopZ) {
    const parts = [];
    const length = supportTopZ - baseZ;
    if (!(length > 1e-9)) return parts;
    const blockCount = Math.floor(length + 1e-9);
    let z = baseZ;
    for (let i = 0; i < blockCount; i++) {
        parts.push({ kind: 'pier', partType: 'block',
                     baseZ: z, topZ: z + 1, alpha,
                     color: PIER_COLOR, edgeColor: PIER_EDGE_COLOR,
                     overallTopZ, pierTopZ: supportTopZ, beam: false });
        z += 1;
    }
    while (z < supportTopZ - 1e-9) {
        const topZ = Math.min(supportTopZ, z + 0.25);
        parts.push({ kind: 'pier', partType: 'mini',
                     baseZ: z, topZ, alpha,
                     color: PIER_COLOR, edgeColor: PIER_EDGE_COLOR,
                     overallTopZ, pierTopZ: supportTopZ, beam: false });
        z = topZ;
    }
    return parts;
}

// パーツ列に境目線の有無・強弱を付ける。境目はパーツ上端にのみ入れ、
// ミニ橋脚同士の境目だけ弱くする。ブロック橋脚の内部には線を入れない。
function markSupportPartBoundaries(parts, overallTopZ) {
    parts.forEach((part, i) => {
        const next = parts[i + 1];
        part.boundaryTop = part.topZ < overallTopZ - 1e-9;
        part.boundaryStrong = !(part.partType === 'mini' &&
                                next && next.partType === 'mini');
    });
    return parts;
}

// 橋脚1基（ジョイント1つ分）を高さ構成のパーツ列に分解する。
// 地上からブロック橋脚を整数段、その上にミニ橋脚を0〜3段積み、
// 坂曲線付属部があれば最上部に1パーツ加える。ブロック橋脚は
// 1段ごとに上部直方体（梁・受け面）を持ち（描画側で付ける）、
// 付属部のないジョイントでは最上段のパーツにも梁を持たせる。
// topZ<=0 の場合は橋脚パーツ不要で付属部のみ（付属部が地上まで届く）。
function pierSupportParts(pier) {
    if (pier.stackParts) return pier.stackParts;
    const overallTopZ = pier.attachmentAlpha > 0 ? pier.z : pier.topZ;
    const parts = supportSegmentParts(0, Math.max(pier.topZ, 0),
                                      pier.alpha, overallTopZ);
    if (pier.attachmentAlpha > 0) {
        parts.push({ kind: 'attachment', partType: 'attachment',
                     baseZ: pier.topZ, topZ: pier.z,
                     alpha: pier.attachmentAlpha,
                     color: pier.attachmentColor,
                     edgeColor: SLOPE_ATTACHMENT_EDGE_COLOR, overallTopZ,
                     pierTopZ: pier.topZ, beam: true });
    } else if (parts.length > 0) {
        parts[parts.length - 1].beam = true;
    }
    return markSupportPartBoundaries(parts, overallTopZ);
}

// 色の陰影: factor<1 は黒へ、factor>1 は白へ寄せる。
// #rgb / #rrggbb と一部の色名に対応し、解釈できない色はそのまま返す。
const SHADE_NAMED_COLORS = {
    deepskyblue: '#00bfff', dodgerblue: '#1e90ff', yellow: '#ffff00'
};
function shadeColor(color, factor) {
    let hex = SHADE_NAMED_COLORS[color] || color;
    if (typeof hex !== 'string') return color;
    let m = hex.match(/^#([0-9a-f]{3})$/i);
    if (m) hex = '#' + m[1].split('').map(c => c + c).join('');
    m = hex.match(/^#([0-9a-f]{6})$/i);
    if (!m) return color;
    const n = parseInt(m[1], 16);
    const adjust = v => {
        const out = factor < 1 ? v * factor : v + (255 - v) * (factor - 1);
        return Math.max(0, Math.min(255, Math.round(out)));
    };
    const r = adjust((n >> 16) & 255), g = adjust((n >> 8) & 255), b = adjust(n & 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
}

// 直方体の面を描画アイテムに展開する。
// パーツを高さ方向に最大1/8層の区間へ分割し（深度ソート用。区間境界に
// 線は引かない）、各区間の見える側面（法線が視線側を向く面）を
// 面中心の局所深度を持つアイテムにする。最上部のパーツには上面も加える。
// 側面の陰影は法線と視線方向の内積で決め、上面は明るくする。
function supportCuboidFaceItems(pier, part, box) {
    const items = [];
    // box 省略時はパーツ全体を占める直方体（'block' 形状）。
    // ゲート型では柱・上部ごとに box を指定して呼び出す。
    box = box || { u: 0, halfW: PIER_BLOCK_HALF_WIDTH,
                   halfD: PIER_BLOCK_HALF_DEPTH,
                   baseZ: part.baseZ, topZ: part.topZ, topFace: true };
    // 進行方向 dir と、それに直交する横方向 p
    const px = pier.dirY, py = -pier.dirX;
    const W = box.halfW, D = box.halfD;
    const corner = (u, v, z) => projectPoint(
        pier.x + px * (box.u + u) + pier.dirX * v,
        pier.y + py * (box.u + u) + pier.dirY * v, z);
    // 深度の勾配方向（isoPointDepth が増える向き＝視線の手前側）
    const theta = isoTheta();
    const gx = Math.cos(theta) + Math.sin(theta);
    const gy = Math.cos(theta) - Math.sin(theta);
    const faces = [
        { nu: 1, nv: 0, offset: W, corners: [[W, -D], [W, D]] },
        { nu: -1, nv: 0, offset: W, corners: [[-W, D], [-W, -D]] },
        { nu: 0, nv: 1, offset: D, corners: [[W, D], [-W, D]] },
        { nu: 0, nv: -1, offset: D, corners: [[-W, -D], [W, -D]] }
    ].map(face => {
        const nx = px * face.nu + pier.dirX * face.nv;
        const ny = py * face.nu + pier.dirY * face.nv;
        const dot = (nx * gx + ny * gy) / Math.SQRT2; // -1〜1
        return Object.assign(face, { nx, ny, dot });
    }).filter(face => face.dot > 1e-9); // 見える面のみ
    const sliceMax = 0.125;
    // レール直下の梁・ミニ橋脚では、進行方向の端面をレール幅の
    // 中央部と両脇に分ける。中央部だけ深度を小さく寄せてレールの
    // 下に入れ、両脇は自然な深度で描く（面全体を寄せると奥柱や
    // 下段部品が梁側面に重なって切り欠き状に見えるため）。
    // レール幅の中央部（複数可）だけ深度を寄せる区間分割。
    // 下が複線・上が単線で複線扱いになる区間では、自線に加えて
    // 相手側レールの中心部も寄せ、そのレールが梁・ミニ橋脚の
    // 下を通る前後関係にする。
    const coverSegments = (rangeU1, rangeU2) => {
        const cover = box.railCoverHalfW;
        if (!cover) return [{ u1: rangeU1, u2: rangeU2, depthBias: 0 }];
        const centers = box.railCoverCenters ||
            [box.railCoverCenterU || 0];
        const intervals = centers
            .map(center => {
                const c = center - box.u;
                return [Math.max(rangeU1, c - cover),
                        Math.min(rangeU2, c + cover)];
            })
            .filter(([u1, u2]) => u2 > u1)
            .sort((a, b) => a[0] - b[0]);
        if (intervals.length === 0) {
            return [{ u1: rangeU1, u2: rangeU2, depthBias: 0 }];
        }
        const merged = [];
        intervals.forEach(interval => {
            const last = merged[merged.length - 1];
            if (last && interval[0] <= last[1] + 1e-9) {
                last[1] = Math.max(last[1], interval[1]);
            } else {
                merged.push([...interval]);
            }
        });
        const segments = [];
        let cursor = rangeU1;
        merged.forEach(([u1, u2]) => {
            if (u1 > cursor) {
                segments.push({ u1: cursor, u2: u1, depthBias: 0 });
            }
            segments.push({ u1, u2,
                            depthBias: SUPPORT_RAIL_COVER_DEPTH_BIAS });
            cursor = u2;
        });
        if (cursor < rangeU2) {
            segments.push({ u1: cursor, u2: rangeU2, depthBias: 0 });
        }
        return segments;
    };
    const faceSegments = face => {
        if (face.nv === 0) {
            return [{ u1: -W, u2: W, depthBias: 0 }];
        }
        return coverSegments(-W, W);
    };
    let baseZ = box.baseZ;
    while (baseZ < box.topZ - 1e-9) {
        const topZ = Math.min(box.topZ,
            (Math.floor(baseZ / sliceMax + 1e-9) + 1) * sliceMax);
        faces.forEach(face => {
          faceSegments(face).forEach(segment => {
            const segCenterU = (segment.u1 + segment.u2) / 2;
            const cx = pier.x + px * (box.u + segCenterU) +
                       face.nx * face.offset;
            const cy = pier.y + py * (box.u + segCenterU) +
                       face.ny * face.offset;
            // 端面の分割区間の隅（元の隅の並び順を保つ）
            const segCorners = face.nv === 0
                ? face.corners
                : (face.nv > 0
                    ? [[segment.u2, D], [segment.u1, D]]
                    : [[segment.u1, -D], [segment.u2, -D]]);
            items.push({
                depth: isoPointDepth(cx, cy, (baseZ + topZ) / 2) -
                       segment.depthBias,
                rank: 0, kind: 'supportFace',
                face: {
                    kind: part.kind, partType: part.partType,
                    boxU: box.u, boxHalfW: W, boxHalfD: D, pierX: pier.x, pierY: pier.y,
                    baseZ, topZ,
                    partBaseZ: part.baseZ, partTopZ: part.topZ,
                    overallTopZ: part.overallTopZ,
                    alpha: part.alpha,
                    color: shadeColor(part.color, 0.70 + 0.30 * face.dot),
                    edgeColor: part.edgeColor,
                    isTopFace: false,
                    // パーツ上端の境目線（最上部では上面の縁で示す）。
                    // パーツ列で明示された場合はそれに従い、
                    // ブロック橋脚の内部に線を入れない。
                    boundaryTop: part.boundaryTop !== undefined
                        ? (topZ >= part.topZ - 1e-9 && part.boundaryTop)
                        : ((topZ >= part.topZ - 1e-9 &&
                            part.topZ < part.overallTopZ - 1e-9) ||
                           isSupportSegmentBoundary(topZ,
                               part.pierTopZ !== undefined
                                   ? part.pierTopZ : part.topZ)),
                    boundaryStrong: part.boundaryStrong !== undefined
                        ? part.boundaryStrong
                        : Math.abs(topZ - Math.round(topZ)) < 1e-9,
                    groundBottom: baseZ <= 1e-9,
                    segmentU1: segment.u1, segmentU2: segment.u2,
                    faceNu: face.nu, faceNv: face.nv,
                    railCoverCenter: segment.depthBias > 0,
                    points: [
                        corner(segCorners[0][0], segCorners[0][1], baseZ),
                        corner(segCorners[1][0], segCorners[1][1], baseZ),
                        corner(segCorners[1][0], segCorners[1][1], topZ),
                        corner(segCorners[0][0], segCorners[0][1], topZ)
                    ]
                }
            });
          });
        });
        baseZ = topZ;
    }
    if (box.topFace &&
        (part.topZ >= part.overallTopZ - 1e-9 || box.topFaceAlways)) {
        // 上面（梁の上面）。中間段の梁では box.topFaceHalfW で横幅を
        // 制限し、上の部品に覆われる部分を描かない（全幅で描くと、
        // 深度順の関係で手前柱・ミニ橋脚の側面に上面が重なり、
        // 切り欠き状の段差に見えるため）。
        // レール直下の最上段では、上面をレール幅の中央部と両脇に
        // 分け、中央部だけ深度を小さく寄せてレールの下に入れる。
        // 両脇は自然な深度で描くため、奥柱が上面に重ならない。
        const TW = box.topFaceHalfW !== undefined ? box.topFaceHalfW : W;
        // 上面の横方向範囲。複線橋脚では内側柱を省略した側へ
        // 中間段上面を延ばし、最上段上面は隣の橋脚と重ならない
        // よう省略柱の中心（複線の中点）で合わせるため、
        // 非対称な範囲 box.topFaceU1/U2 を指定できる
        const TU1 = box.topFaceU1 !== undefined ? box.topFaceU1 : -TW;
        const TU2 = box.topFaceU2 !== undefined ? box.topFaceU2 : TW;
        const ranges = box.topFaceRanges || [[TU1, TU2]];
        const strips = [];
        ranges.forEach(([rangeU1, rangeU2]) => {
            coverSegments(rangeU1, rangeU2)
                .forEach(strip => strips.push(strip));
        });
        strips.forEach(strip => {
            const stripCenterU = (strip.u1 + strip.u2) / 2;
            items.push({
                depth: isoPointDepth(pier.x + px * (box.u + stripCenterU),
                                     pier.y + py * (box.u + stripCenterU),
                                     part.topZ) - strip.depthBias,
                rank: 0, kind: 'supportFace',
                face: {
                    kind: part.kind, partType: part.partType,
                    boxU: box.u, boxHalfW: W, boxHalfD: D,
                    pierX: pier.x, pierY: pier.y,
                    topFaceHalfW: TW,
                    topFaceU1: TU1, topFaceU2: TU2,
                    segmentU1: strip.u1, segmentU2: strip.u2,
                    railCoverCenter: strip.depthBias > 0,
                    baseZ: part.topZ, topZ: part.topZ,
                    partBaseZ: part.baseZ, partTopZ: part.topZ,
                    overallTopZ: part.overallTopZ,
                    alpha: part.alpha,
                    color: shadeColor(part.color, 1.18),
                    edgeColor: part.edgeColor,
                    isTopFace: true,
                    boundaryTop: false, boundaryStrong: false,
                    groundBottom: false,
                    points: [corner(strip.u1, -D, part.topZ),
                             corner(strip.u2, -D, part.topZ),
                             corner(strip.u2, D, part.topZ),
                             corner(strip.u1, D, part.topZ)]
                }
            });
        });
    }
    return items;
}

// 直方体の面1つを描く。区間分割の境界には線を引かず、
// 縦の稜線と、パーツ境目・地面・上面の縁にのみ線を引く。
function drawSupportFace(face) {
    if (!projection3D) return;
    ctx.save();
    ctx.globalAlpha *= face.alpha;
    ctx.beginPath();
    face.points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = face.color;
    ctx.fill();
    ctx.strokeStyle = face.edgeColor;
    if (face.isTopFace) {
        // 上面の縁。レール幅で分割した帯の内部境界（レール端の
        // 位置）には線を引かない（切り欠き状の線になるため）
        ctx.lineWidth = 1;
        const TW = face.topFaceHalfW !== undefined
            ? face.topFaceHalfW : face.boxHalfW;
        const TU1 = face.topFaceU1 !== undefined ? face.topFaceU1 : -TW;
        const TU2 = face.topFaceU2 !== undefined ? face.topFaceU2 : TW;
        const u1 = face.segmentU1 !== undefined ? face.segmentU1 : TU1;
        const u2 = face.segmentU2 !== undefined ? face.segmentU2 : TU2;
        ctx.beginPath();
        ctx.moveTo(face.points[0].x, face.points[0].y);
        ctx.lineTo(face.points[1].x, face.points[1].y);
        ctx.moveTo(face.points[2].x, face.points[2].y);
        ctx.lineTo(face.points[3].x, face.points[3].y);
        if (u1 <= TU1 + 1e-9) {
            ctx.moveTo(face.points[3].x, face.points[3].y);
            ctx.lineTo(face.points[0].x, face.points[0].y);
        }
        if (u2 >= TU2 - 1e-9) {
            ctx.moveTo(face.points[1].x, face.points[1].y);
            ctx.lineTo(face.points[2].x, face.points[2].y);
        }
        ctx.stroke();
    } else {
        // 縦の稜線。端面をレール幅で分割した内部境界には引かない
        ctx.lineWidth = 1;
        const isEndFace = face.faceNv !== undefined && face.faceNv !== 0;
        const edgeU = isEndFace
            ? (face.faceNv > 0
                ? [face.segmentU2, face.segmentU1]
                : [face.segmentU1, face.segmentU2])
            : [null, null];
        ctx.beginPath();
        if (!isEndFace || Math.abs(edgeU[0]) >= face.boxHalfW - 1e-9) {
            ctx.moveTo(face.points[0].x, face.points[0].y);
            ctx.lineTo(face.points[3].x, face.points[3].y);
        }
        if (!isEndFace || Math.abs(edgeU[1]) >= face.boxHalfW - 1e-9) {
            ctx.moveTo(face.points[1].x, face.points[1].y);
            ctx.lineTo(face.points[2].x, face.points[2].y);
        }
        ctx.stroke();
        if (face.boundaryTop) {
            // パーツ境目: 整数層は強く、ミニ橋脚同士は弱く
            const isAttachment = face.kind === 'attachment';
            ctx.strokeStyle = (!isAttachment && !face.boundaryStrong)
                ? PIER_SEGMENT_WEAK_COLOR : face.edgeColor;
            ctx.lineWidth = face.boundaryStrong ? 1.5 : 1;
            ctx.beginPath();
            ctx.moveTo(face.points[3].x, face.points[3].y);
            ctx.lineTo(face.points[2].x, face.points[2].y);
            ctx.stroke();
        }
        if (face.groundBottom) {
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(face.points[0].x, face.points[0].y);
            ctx.lineTo(face.points[1].x, face.points[1].y);
            ctx.stroke();
        }
    }
    ctx.restore();
}

// 指定高さを含む区間のペア割当情報（省略柱・相手側レール有無）。
function pierPairInfoAt(pier, part, z) {
    if (!part || part.kind === 'attachment' ||
            part.partType === 'attachment') return null;
    if (!pier.pairedLegIntervals) return null;
    for (const [key, info] of pier.pairedLegIntervals) {
        const [baseZ, topZ] = key.split(',').map(v => Number(v) / 1000);
        if (z >= baseZ - 1e-9 && z < topZ - 1e-9) return info;
    }
    return null;
}

// 下が複線・上が単線で、相手側レールのため複線扱いになる区間の
// 形状。相手側支持部はそのレールの高さまでしか生成されないため、
// 自線支持部側で相手側の外脚（中心から33）と複線幅の梁まで
// 延長して描く。レールが無い箇所の脚も複線橋脚の一部であり、
// これを描かないと内側脚だけ省略されて脚が欠けて見える
// （2026-12-23スクリーンショット指摘）。集計は従来どおり
// この区間を複線1基として数え、延長描画で二重計上しない。
function railAboveSupportGeometry(side) {
    return { wide: true, railAboveSide: side,
             legUs: [-PIER_HALF_SPAN * side,
                     (D_TRACK_WIDTH + PIER_HALF_SPAN) * side]
                 .sort((a, b) => a - b),
             beamCenterU: (D_TRACK_WIDTH / 2) * side,
             beamHalfWidth: D_TRACK_WIDTH / 2 + PIER_BLOCK_HALF_WIDTH,
             countMultiplier: 1 };
}

function supportGeometryForPairInfo(pier, zTop, pairInfo) {
    if (pairInfo && pairInfo.railAboveSide) {
        return railAboveSupportGeometry(pairInfo.railAboveSide);
    }
    return supportGeometryAt(pier, zTop);
}

// ゲート型パーツ1つ分（柱2本＋上部の梁）の面アイテムを構築する。
// 対象はブロック橋脚と坂曲線付属部（ミニ橋脚は直方体表示）。
// 柱は中心±11に横6×縦10。梁は横28×縦10の直方体で、
// ブロック橋脚では1段ごとに、その段を8分割した一番上
// （上端から1/8層分）に付ける（plalayout指示。これが完成形で、
// 開口部は段ごとに上部直方体で区切られる）。坂曲線付属部では
// 従来どおり最上部に付ける。梁より下の開口部は横16（内端±8）で、
// レール幅14の電車が通れる。
// レール直下の梁は、レールに覆われる中央部だけ深度を小さく寄せ、
// 支えるレールがその上に描かれるようにする（付属物がレールを
// 覆わない。面全体を寄せると奥柱が梁に重なって切り欠き状になる）。
function supportGateFaceItems(pier, part, abovePart) {
    const items = [];
    // ブロック橋脚は1段ごとに上部直方体を持つ。付属部は
    // part.beam（最上部）の場合にのみ梁を持つ。
    const hasBeam = part.partType === 'block' || part.beam;
    const beamHeight = hasBeam
        ? (part.partType === 'block'
            ? PIER_BEAM_HEIGHT_BLOCK : PIER_BEAM_HEIGHT_MINI)
        : 0;
    const legTopZ = part.topZ - beamHeight;
    if (legTopZ > part.baseZ + 1e-9) {
        // 複線区間で重なる内側柱は省略し、単線区間では両柱を描く。
        // ブロック橋脚パーツの途中でペア状態が変わる場合は、
        // その高さ境界で柱の描画区間を切り替える。
        supportLegRuns(pier, part, part.baseZ, legTopZ).forEach(run => {
            const geometry = run.railAboveSide
                ? railAboveSupportGeometry(run.railAboveSide)
                : supportGeometryAt(pier, run.topZ);
            geometry.legUs
                .filter(u => geometry.wide || !run.omitUs.includes(u))
                .forEach(u => {
                supportCuboidFaceItems(pier, part, {
                    u, halfW: PIER_LEG_HALF_WIDTH,
                    halfD: PIER_LEG_HALF_DEPTH,
                    baseZ: run.baseZ, topZ: run.topZ, topFace: false
                }).forEach(item => items.push(item));
            });
        });
    }
    if (hasBeam) {
        // 梁上面は最上段では全幅、中間段では上のゲート型パーツの
        // 開口部（柱内端の間）に露出する中央の帯だけを描く。
        // 上がミニ橋脚（直方体が全幅を覆う）の場合は描かない。
        // 全幅で描くと上面ポリゴンが手前柱・ミニ橋脚の側面に
        // 画面上で重なり、切り欠き状の段差に見える
        const aboveIsGate = abovePart && abovePart.partType !== 'mini';
        // 複線橋脚（内側柱省略）では、中間段の梁上面は省略した
        // 内側柱の中心まで延ばして隣の橋脚の上面とつなげる。
        // 延ばさないと中央の帯だけが棚状に残り、上面が欠けて
        // 見える。最上段の梁上面は逆に省略柱の中心で止め、
        // 隣の橋脚の上面と重なって欠け状に見えるのを防ぐ
        // 梁上面の範囲は、この梁の高さ区間と直上の区間の
        // ペア状態で決める。下が複線・上が単線なら省略柱の中心まで
        // 延ばし、下が単線・上が複線でも、上の内側柱がない側は
        // 省略柱の中心（複線の中点）まで露出するものとして描く。
        // どちらも単線なら上の開口部中央の帯だけに留める。
        const pairInfo = pierPairInfoAt(pier, part, part.topZ - 1e-6);
        const omitUs = pairInfo ? pairInfo.omitUs : [];
        const abovePairInfo = abovePart
            ? pierPairInfoAt(pier, abovePart, abovePart.baseZ + 1e-6)
            : null;
        const aboveOmitUs = abovePairInfo ? abovePairInfo.omitUs : [];
        const geometry = supportGeometryForPairInfo(
            pier, part.topZ, pairInfo);
        const aboveGeometry = abovePart
            ? supportGeometryForPairInfo(
                pier, abovePart.topZ, abovePairInfo) : null;
        const exposedHalfW = PIER_HALF_SPAN - PIER_LEG_HALF_WIDTH;
        const beamU1 = geometry.beamCenterU - geometry.beamHalfWidth;
        const beamU2 = geometry.beamCenterU + geometry.beamHalfWidth;
        let topFaceU1, topFaceU2;
        if (!abovePart) {
            topFaceU1 = (!geometry.wide && omitUs.includes(-PIER_HALF_SPAN))
                ? -PIER_HALF_SPAN : beamU1;
            topFaceU2 = (!geometry.wide && omitUs.includes(PIER_HALF_SPAN))
                ? PIER_HALF_SPAN : beamU2;
        } else if (abovePart.partType === 'mini') {
            topFaceU1 = beamU1;
            topFaceU2 = beamU2;
        } else {
            const aboveLegMin = Math.min(...aboveGeometry.legUs);
            const aboveLegMax = Math.max(...aboveGeometry.legUs);
            topFaceU1 = Math.max(beamU1,
                (!aboveGeometry.wide &&
                 aboveOmitUs.includes(-PIER_HALF_SPAN))
                    ? -PIER_HALF_SPAN
                    : aboveLegMin + PIER_LEG_HALF_WIDTH);
            topFaceU2 = Math.min(beamU2,
                (!aboveGeometry.wide &&
                 aboveOmitUs.includes(PIER_HALF_SPAN))
                    ? PIER_HALF_SPAN
                    : aboveLegMax - PIER_LEG_HALF_WIDTH);
            if (!geometry.wide && omitUs.includes(-PIER_HALF_SPAN)) {
                topFaceU1 = Math.min(topFaceU1, -PIER_HALF_SPAN);
            }
            if (!geometry.wide && omitUs.includes(PIER_HALF_SPAN)) {
                topFaceU2 = Math.max(topFaceU2, PIER_HALF_SPAN);
            }
        }
        // 相手側レールのため複線扱いになる区間では、梁上面は
        // 相手側外脚まで全幅を描く（隣に相手側支持部の梁が
        // ないため、省略柱の中心で止めると上面が欠ける）。
        // 上に部品がある場合は、その脚の footprint を除いた
        // 露出範囲だけを複数帯で描く。
        let topFaceRanges = null;
        if (geometry.railAboveSide || aboveGeometry?.railAboveSide) {
            let rangeU1 = beamU1, rangeU2 = beamU2;
            if (!geometry.railAboveSide &&
                    omitUs.includes(-PIER_HALF_SPAN)) {
                rangeU1 = Math.max(rangeU1, -PIER_HALF_SPAN);
            }
            if (!geometry.railAboveSide &&
                    omitUs.includes(PIER_HALF_SPAN)) {
                rangeU2 = Math.min(rangeU2, PIER_HALF_SPAN);
            }
            topFaceRanges = [[rangeU1, rangeU2]];
            if (abovePart && abovePart.partType !== 'mini') {
                const aboveLegUs = aboveGeometry.legUs.filter(u =>
                    aboveGeometry.wide || !aboveOmitUs.includes(u));
                aboveLegUs.forEach(legU => {
                    const cut1 = legU - PIER_LEG_HALF_WIDTH;
                    const cut2 = legU + PIER_LEG_HALF_WIDTH;
                    const next = [];
                    topFaceRanges.forEach(([u1, u2]) => {
                        if (cut1 > u1) next.push([u1, Math.min(u2, cut1)]);
                        if (cut2 < u2) next.push([Math.max(u1, cut2), u2]);
                    });
                    topFaceRanges = next.filter(([u1, u2]) => u2 > u1);
                });
            }
            if (topFaceRanges.length > 0) {
                topFaceU1 = Math.min(...topFaceRanges.map(r => r[0]));
                topFaceU2 = Math.max(...topFaceRanges.map(r => r[1]));
            }
        }
        supportCuboidFaceItems(pier, part, {
            u: geometry.beamCenterU, halfW: geometry.beamHalfWidth,
            halfD: PIER_BLOCK_HALF_DEPTH,
            baseZ: legTopZ, topZ: part.topZ, topFace: true,
            topFaceAlways: !!aboveIsGate,
            topFaceHalfW: abovePart ? exposedHalfW : undefined,
            topFaceU1: topFaceU1 - geometry.beamCenterU,
            topFaceU2: topFaceU2 - geometry.beamCenterU,
            topFaceRanges: topFaceRanges
                ? topFaceRanges.map(([u1, u2]) => [
                    u1 - geometry.beamCenterU,
                    u2 - geometry.beamCenterU])
                : undefined,
            // レールに覆われる中央部の扱いは、全体の最上段で
            // レールを直接受ける梁のみ。中間段（統合柱の付属部を
            // 含む）の上部直方体は局所深度で前後を決める
            railCoverHalfW: (part.beam &&
                             part.topZ >= part.overallTopZ - 1e-9)
                ? SUPPORT_RAIL_COVER_HALF_WIDTH : 0,
            railCoverCenterU: 0,
            railCoverCenters: geometry.railAboveSide
                ? [0, D_TRACK_WIDTH * geometry.railAboveSide] : [0]
        }).forEach(item => items.push(item));
    }
    return items;
}

// ミニ橋脚（1/4層）1つ分の面アイテムを構築する。
// ブロック橋脚・付属部と違い、柱2本ではなく直方体一つで表示する
// （横28×縦10、面の陰影は既存の直方体表現に揃える）。
// 付属部のないジョイントの最上段（part.beam）では、レールに
// 覆われる中央部だけ深度を小さく寄せ、レールが直方体の上に
// 描かれるようにする。それ以外（付属部の直下や積み重ねの途中）
// では寄せず、局所深度で前後を決める。
// 段の区切りは境目線で示す（ミニ同士は弱線、ブロック・付属部との
// 境目は強線。markSupportPartBoundaries の判定に従う）。
function supportMiniCuboidFaceItems(pier, part) {
    // 複線では最上段ミニ橋脚の上面も省略柱の中心で止め、
    // 隣の橋脚の上面と重なって欠け状に見えるのを防ぐ。
    // 相手側レールのため複線扱いになる区間では相手側支持部が
    // ないため、複線幅の直方体を相手側外端まで延長して描く。
    const pairInfo = pierPairInfoAt(pier, part, part.baseZ + 1e-6);
    const omitUs = pairInfo ? pairInfo.omitUs : [];
    const geometry = supportGeometryForPairInfo(
        pier, part.topZ, pairInfo);
    const beamU1 = geometry.beamCenterU - geometry.beamHalfWidth;
    const beamU2 = geometry.beamCenterU + geometry.beamHalfWidth;
    const topFaceU1 = (!geometry.wide && omitUs.includes(-PIER_HALF_SPAN))
        ? -PIER_HALF_SPAN : beamU1;
    const topFaceU2 = (!geometry.wide && omitUs.includes(PIER_HALF_SPAN))
        ? PIER_HALF_SPAN : beamU2;
    return supportCuboidFaceItems(pier, part, {
        u: geometry.beamCenterU, halfW: geometry.beamHalfWidth,
        halfD: PIER_BLOCK_HALF_DEPTH,
        baseZ: part.baseZ, topZ: part.topZ, topFace: true,
        topFaceU1: topFaceU1 - geometry.beamCenterU,
        topFaceU2: topFaceU2 - geometry.beamCenterU,
        railCoverHalfW: ((part.beam &&
                         part.topZ >= part.overallTopZ - 1e-9) ||
                         geometry.railAboveSide)
            ? SUPPORT_RAIL_COVER_HALF_WIDTH : 0,
        railCoverCenterU: 0,
        railCoverCenters: geometry.railAboveSide
            ? [0, D_TRACK_WIDTH * geometry.railAboveSide] : [0]
    });
}

// 橋脚全体: パーツ列（ブロック橋脚→ミニ橋脚→坂曲線付属部→
// ブロック橋脚…）を下から積み重ねて描く。ブロック橋脚と付属部は
// ゲート型（ピラー表示）で、ブロック橋脚は1段ごとに上部直方体
// （8分割の最上部）を持ち、付属部は最上部に梁を持つ。
// ミニ橋脚は直方体表示。
function supportGatePierItems(pier) {
    const items = [];
    const parts = pierSupportParts(pier);
    parts.forEach((part, i) => {
        const partItems = part.partType === 'mini'
            ? supportMiniCuboidFaceItems(pier, part)
            : supportGateFaceItems(pier, part, parts[i + 1]);
        partItems.forEach(item => items.push(item));
    });
    return items;
}

// 同じ平面位置・同じ向きに高さの違うジョイントが重なる場合
// （坂曲線螺旋の上下ループなど）、支持部は同じ柱を共有する。
// 以前は最も高い支持部に集約して下段の橋脚・付属部を描かなかったが、
// それでは下段の坂曲線付属物の描写がなくなってしまう。
// そこで同位置のジョイント群を1本の柱に統合し、下から
// ブロック橋脚→ミニ橋脚（最大3段で調整）→坂曲線付属物→
// ブロック橋脚→…と積み重ねたパーツ列（stackParts）として描く。
// 付属物の直下はミニ橋脚による調整、付属物の直上は通常の
// ブロック橋脚になる。柱がレール両脇（±11）を通るため、
// 下段レールは柱に挟まれて通り、付属物の梁はそのレールの直下に来る。
// 面同士は高さ方向に重ならないため、以前の帯状表示の異常も起きない。
// 向きが異なる（交差する）場合は統合せず、局所深度で前後を決める。
function mergeCoincidentPiers(piers) {
    const overallTop = pier =>
        pier.attachmentAlpha > 0 ? pier.z : pier.topZ;
    const groups = [];
    piers.forEach(pier => {
        const group = groups.find(g =>
            Math.abs(g[0].x - pier.x) < 0.5 &&
            Math.abs(g[0].y - pier.y) < 0.5 &&
            Math.abs(g[0].dirX * pier.dirX + g[0].dirY * pier.dirY) > 0.99);
        if (group) group.push(pier);
        else groups.push([pier]);
    });
    const merged = groups.map(group => {
        if (group.length === 1) return group[0];
        const sorted = [...group].sort((a, b) => overallTop(a) - overallTop(b));
        const highest = sorted[sorted.length - 1];
        const overallTopZ = overallTop(highest);
        const parts = [];
        let baseZ = 0;
        sorted.forEach(pier => {
            const supportTopZ = Math.max(pier.topZ, baseZ);
            parts.push(...supportSegmentParts(baseZ, supportTopZ,
                                              pier.alpha, overallTopZ));
            if (pier.attachmentAlpha > 0) {
                parts.push({ kind: 'attachment', partType: 'attachment',
                             baseZ: supportTopZ, topZ: pier.z,
                             alpha: pier.attachmentAlpha,
                             color: pier.attachmentColor,
                             edgeColor: SLOPE_ATTACHMENT_EDGE_COLOR,
                             overallTopZ, pierTopZ: supportTopZ,
                             beam: true });
                baseZ = pier.z;
            } else {
                // 付属部のないジョイントでは、その直下のパーツに
                // 梁を持たせ、直上からはブロック橋脚を積み直す
                if (parts.length > 0 &&
                    Math.abs(parts[parts.length - 1].topZ - supportTopZ) < 1e-9) {
                    parts[parts.length - 1].beam = true;
                }
                baseZ = supportTopZ;
            }
        });
        markSupportPartBoundaries(parts, overallTopZ);
        return { x: highest.x, y: highest.y, z: highest.z,
                 topZ: highest.topZ,
                 dirX: highest.dirX, dirY: highest.dirY,
                 alpha: Math.max(...sorted.map(p => p.alpha)),
                 attachmentAlpha: highest.attachmentAlpha,
                 attachmentColor: highest.attachmentColor,
                 noPierPairing: sorted.some(pier => pier.noPierPairing),
                 uturnPeripheral: sorted.some(pier => pier.uturnPeripheral),
                 stationSideVectors: sorted.flatMap(
                     pier => pier.stationSideVectors || []),
                 stationTopZ: Math.max(
                     0, ...sorted.map(pier => pier.stationTopZ || 0)),
                 stackParts: parts, mergedJointCount: sorted.length };
    });
    merged.forEach(pier => finalizeStationSupport(pier));
    return merged;
}

// 旧名（集約して下段を消す方式は廃止し、統合方式に置き換えた）
function filterCoincidentPiers(piers) {
    return mergeCoincidentPiers(piers);
}

// 描画と橋脚集計で共有する物理的な支持部（support stack）の生成。
// 同一ジョイントは collectPiers で1基にまとめ、同位置・同方向の
// 上下ジョイントは mergeCoincidentPiers で高さ区間の重ならない
// 1本の柱に統合する。集計時は includeAllRails で全レールを対象にする。
function buildSupportStacks(railList, options = {}) {
    return mergeCoincidentPiers(collectPiers(railList, options));
}

// 複線橋脚として扱える支持部の候補ペア。描画の内側柱省略と
// 橋脚集計の複線判定で同じ幾何条件を使う。
// 条件は、ほぼ平行であることと、柱中心同士の距離が柱太さ未満で
// あること。支持上端の高さ差は条件にしない。単線／複線の判定は
// 高さ区間ごとに行うため、上端の高さが違う支持部同士でも、
// 両方が存在する区間は複線、片側だけの区間は単線になる。
function pierLegOverlapCandidates(piers) {
    const legPos = (pier, u) => ({
        x: pier.x + pier.dirY * u,
        y: pier.y - pier.dirX * u
    });
    const candidates = [];
    for (let i = 0; i < piers.length; i++) {
        for (let j = i + 1; j < piers.length; j++) {
            const a = piers[i], b = piers[j];
            // Uターン周囲6基は単線用であり、近接支持部と
            // 複線ペアにしない。
            if (a.noPierPairing || b.noPierPairing) continue;
            // 柱同士が重なるには支持部中心同士が28単位未満で
            // なければならない（柱中心±11＋重なり距離6未満）。
            // 平面図でも毎回判定するため、遠いペアを先に除く。
            const centerDx = a.x - b.x, centerDy = a.y - b.y;
            const maxCenterDistance = PIER_HALF_SPAN * 2 +
                PIER_LEG_OVERLAP_DISTANCE;
            if (centerDx * centerDx + centerDy * centerDy >=
                    maxCenterDistance * maxCenterDistance) continue;
            if (Math.abs(a.dirX * b.dirX + a.dirY * b.dirY) <=
                    PIER_LEG_OVERLAP_DIR_DOT) continue;
            [PIER_HALF_SPAN, -PIER_HALF_SPAN].forEach(ua => {
                [PIER_HALF_SPAN, -PIER_HALF_SPAN].forEach(ub => {
                    const pa = legPos(a, ua), pb = legPos(b, ub);
                    const legDistance = Math.hypot(pa.x - pb.x, pa.y - pb.y);
                    if (legDistance < PIER_LEG_OVERLAP_DISTANCE) {
                        candidates.push({
                            a, b, aIndex: i, bIndex: j, ua, ub,
                            legDistance,
                            centerDistance: Math.hypot(a.x - b.x, a.y - b.y)
                        });
                    }
                });
            });
        }
    }
    return candidates;
}

function pierIntervalKey(baseZ, topZ) {
    return Math.round(baseZ * 1000) + ',' + Math.round(topZ * 1000);
}

// 支持部の橋脚パーツを1/4層ごとの高さ区間（セル）に分ける。
// 坂曲線付属部はレール側部品なのでセルを作らず、その区間では
// ペアリングもしない。
function supportPierCells(supports) {
    const cells = [];
    supports.forEach((support, supportIndex) => {
        pierSupportParts(support).forEach(part => {
            if (part.kind === 'attachment' ||
                    part.partType === 'attachment') return;
            let baseZ = part.baseZ;
            while (baseZ < part.topZ - 1e-9) {
                const topZ = Math.min(part.topZ, baseZ + 0.25);
                cells.push({
                    support, supportIndex, part, baseZ, topZ,
                    pairedPairKey: null
                });
                baseZ = topZ;
            }
        });
    });
    return cells;
}

// 高さ区間ごとの単線／複線ペアリング
// （2026-12-22plalayout指定、2026-12-23整理で改訂）。
// ある区間で複線間隔に並ぶ2つの支持部が両方存在すれば複線。
// 上部が複線なら、その両脚が下まで降りるため、下部に単線
// ジョイントがあっても下部区間も複線になる（両支持部とも
// その区間に存在するため自然にそうなる）。下が複線・中間が
// 単線・上が複線の場合も全区間が複線になる。
// 下が複線・上が単線の場合は、複線橋脚の上（相手側）に
// レールがある高さでは、単線橋脚の内側脚がそのレールに
// 当たって置けないため、上区間も複線とする。相手側に
// レールがなければ単線橋脚を置けるため上は単線とする。
// 相手側レールの存在は、複線間隔の相手位置を通る平行な
// レール中心線（端点・本体）が、その橋脚パーツ（ブロック／
// ミニ1個分）の高さ範囲内にあるかで判定する。パーツの
// 途中の高さにレールがあっても脚が当たるため、パーツ全体を
// 複線とする。ミニ橋脚区間も同じ扱い。この区間は相手側
// 支持部がその高さまで存在しないため、描画では自線支持部側で
// 相手側の外脚と複線幅の梁・ミニ直方体を延長して描く
// （railAboveSide。集計は複線1基のままで二重計上しない）。
// ペアリングは区間ごとに1対1とし、3本以上の平行線でも同じ区間で
// 1つの支持部が複数ペアに入らない。割当結果は各支持部の
// pairedLegIntervals（区間キー → {pairKey, partnerIndex, omitUs}）に
// 記録し、集計と描画の内側柱省略で共有する。
function assignPierPairings(supports, railList) {
    supports.forEach(support => {
        support.pairedLegIntervals = new Map();
        support.omitLegUs = [];
    });
    const cells = supportPierCells(supports);
    const cellsByInterval = new Map();
    cells.forEach(cell => {
        const key = pierIntervalKey(cell.baseZ, cell.topZ);
        if (!cellsByInterval.has(key)) cellsByInterval.set(key, []);
        cellsByInterval.get(key).push(cell);
    });

    // 支持部ペアごとに、最も近い柱同士の候補を代表として残す。
    // 省略する柱は、そのペアで重なる柱すべてを記録する。
    const pairByKey = new Map();
    const omitUsByPair = new Map();
    pierLegOverlapCandidates(supports).forEach(candidate => {
        const key = candidate.aIndex + ',' + candidate.bIndex;
        if (!omitUsByPair.has(key)) {
            omitUsByPair.set(key, { a: new Set(), b: new Set() });
        }
        omitUsByPair.get(key).a.add(candidate.ua);
        omitUsByPair.get(key).b.add(candidate.ub);
        const current = pairByKey.get(key);
        if (!current ||
                candidate.legDistance < current.legDistance - 1e-9 ||
                (Math.abs(candidate.legDistance - current.legDistance) <= 1e-9 &&
                 candidate.centerDistance < current.centerDistance)) {
            pairByKey.set(key, candidate);
        }
    });
    const candidatePairs = [...pairByKey.values()];

    // ペアの並び順は入力順に依存させない。平行線が3本以上ある場合も、
    // 端から順にペアリングされやすいよう座標で安定させる。
    const pairSortKey = pair => {
        const points = [supports[pair.aIndex], supports[pair.bIndex]]
            .map(pier => [pier.x, pier.y])
            .sort((p, q) => (p[0] - q[0]) || (p[1] - q[1]));
        return [pair.legDistance, pair.centerDistance,
                points[0][0], points[0][1], points[1][0], points[1][1]];
    };
    const comparePairs = (a, b) => {
        const ka = pairSortKey(a), kb = pairSortKey(b);
        for (let i = 0; i < ka.length; i++) {
            if (Math.abs(ka[i] - kb[i]) > 1e-9) return ka[i] - kb[i];
        }
        return 0;
    };

    const usedByInterval = new Map();
    cellsByInterval.forEach((intervalCells, intervalKey) => {
        const cellBySupport = new Map(
            intervalCells.map(cell => [cell.supportIndex, cell]));
        const edges = candidatePairs
            .filter(pair => cellBySupport.has(pair.aIndex) &&
                            cellBySupport.has(pair.bIndex))
            .sort(comparePairs);
        const usedSupports = new Set();
        usedByInterval.set(intervalKey, usedSupports);
        // 駅両端の複線幅支持は、通常ペアリングとは別に
        // その支持部単独で複線区間として割り当てる。
        intervalCells.forEach(cell => {
            const geometry = stationSupportGeometry(cell.support, cell.topZ);
            if (!geometry) return;
            cell.pairedPairKey = 'station:' + cell.supportIndex;
            cell.pairedMultiplier = geometry.countMultiplier;
            usedSupports.add(cell.supportIndex);
            cell.support.pairedLegIntervals.set(intervalKey, {
                pairKey: cell.pairedPairKey,
                partnerIndex: cell.supportIndex, omitUs: []
            });
        });
        edges.forEach(pair => {
            if (usedSupports.has(pair.aIndex) ||
                    usedSupports.has(pair.bIndex)) return;
            usedSupports.add(pair.aIndex);
            usedSupports.add(pair.bIndex);
            const pairKey = pair.aIndex + ',' + pair.bIndex;
            cellBySupport.get(pair.aIndex).pairedPairKey = pairKey;
            cellBySupport.get(pair.bIndex).pairedPairKey = pairKey;
            const omitUs = omitUsByPair.get(pairKey);
            const aOmitUs = [...omitUs.a];
            const bOmitUs = [...omitUs.b];
            supports[pair.aIndex].pairedLegIntervals.set(intervalKey, {
                pairKey, partnerIndex: pair.bIndex, omitUs: aOmitUs
            });
            supports[pair.bIndex].pairedLegIntervals.set(intervalKey, {
                pairKey, partnerIndex: pair.aIndex, omitUs: bOmitUs
            });
            aOmitUs.forEach(u => {
                if (!supports[pair.aIndex].omitLegUs.includes(u)) {
                    supports[pair.aIndex].omitLegUs.push(u);
                }
            });
            bOmitUs.forEach(u => {
                if (!supports[pair.bIndex].omitLegUs.includes(u)) {
                    supports[pair.bIndex].omitLegUs.push(u);
                }
            });
        });
    });

    // 下が複線・上が単線でも、相手側にレールがある高さでは
    // 単線橋脚の内側脚が当たって置けないため複線とする。
    // 相手位置（支持部中心から横へ複線間隔22単位）を通る
    // 平行なレール中心線が、橋脚パーツの高さ範囲内にあるかで
    // 判定する（端点でも本体でもよい）。
    const sourceRails = railList ||
        (typeof rails !== 'undefined' ? rails : []);
    const railSegments = [];
    sourceRails.forEach(rail => {
        if (typeof getCenterlines !== 'function') return;
        getCenterlines(rail).forEach(pts => {
            for (let i = 0; i + 1 < pts.length; i++) {
                const a = pts[i], b = pts[i + 1];
                railSegments.push({
                    a, b,
                    minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x),
                    minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y)
                });
            }
        });
    });
    const railExistsAt = (x, y, dirX, dirY, baseZ, topZ) =>
        railSegments.some(seg => {
            if (x < seg.minX - 3 || x > seg.maxX + 3 ||
                    y < seg.minY - 3 || y > seg.maxY + 3) return false;
            const dx = seg.b.x - seg.a.x, dy = seg.b.y - seg.a.y;
            const len2 = dx * dx + dy * dy;
            if (!(len2 > 1e-9)) return false;
            const len = Math.sqrt(len2);
            if (Math.abs((dx * dirX + dy * dirY) / len) < 0.9) {
                return false; // 平行でないレールは対象外
            }
            let t = ((x - seg.a.x) * dx + (y - seg.a.y) * dy) / len2;
            t = Math.max(0, Math.min(1, t));
            const px = seg.a.x + dx * t, py = seg.a.y + dy * t;
            if (Math.hypot(x - px, y - py) > 3) return false;
            const z = seg.a.z + (seg.b.z - seg.a.z) * t;
            return z >= baseZ - 1e-6 && z <= topZ + 1e-6;
        });
    // 下区間でペアだった相手側を優先して調べるための側一覧を、
    // セルごとに候補ペア全体を走査せず先に作る。
    const preferredSidesBySupport = new Map();
    candidatePairs.forEach(pair => {
        [[pair.aIndex, pair.bIndex], [pair.bIndex, pair.aIndex]]
            .forEach(([supportIndex, partnerIndex]) => {
                const support = supports[supportIndex];
                const partner = supports[partnerIndex];
                const px = support.dirY, py = -support.dirX;
                if (!preferredSidesBySupport.has(supportIndex)) {
                    preferredSidesBySupport.set(supportIndex, []);
                }
                preferredSidesBySupport.get(supportIndex).push(Math.sign(
                    (partner.x - support.x) * px +
                    (partner.y - support.y) * py) || 1);
            });
    });
    cellsByInterval.forEach((intervalCells, intervalKey) => {
        const usedSupports = usedByInterval.get(intervalKey);
        intervalCells.forEach(cell => {
            if (cell.pairedPairKey || usedSupports.has(cell.supportIndex)) {
                return;
            }
            const support = cell.support;
            if (support.noPierPairing) return;
            // 横方向ベクトル（柱オフセットuの向き）
            const px = support.dirY, py = -support.dirX;
            const preferredSides =
                preferredSidesBySupport.get(cell.supportIndex) || [];
            const sides = [...new Set([...preferredSides, 1, -1])];
            for (const side of sides) {
                const bx = support.x + px * D_TRACK_WIDTH * side;
                const by = support.y + py * D_TRACK_WIDTH * side;
                if (!railExistsAt(bx, by, support.dirX, support.dirY,
                                  cell.part.baseZ, cell.part.topZ)) continue;
                cell.pairedPairKey =
                    'railAbove:' + cell.supportIndex + ':' + side;
                usedSupports.add(cell.supportIndex);
                const omitUs = [PIER_HALF_SPAN * side];
                support.pairedLegIntervals.set(intervalKey, {
                    pairKey: cell.pairedPairKey,
                    partnerIndex: cell.supportIndex, omitUs,
                    // 描画側で相手側の外脚・梁を延長するための側情報
                    railAboveSide: side
                });
                omitUs.forEach(u => {
                    if (!support.omitLegUs.includes(u)) {
                        support.omitLegUs.push(u);
                    }
                });
                break;
            }
        });
    });
    return cells;
}

// 指定した高さを含む区間で省略する柱のオフセット一覧。
// 坂曲線付属部ではペアリングしないため常に空。
function pierOmitLegUsAt(pier, part, z) {
    const info = pierPairInfoAt(pier, part, z);
    return info ? info.omitUs : [];
}

// 柱描画を、ペア状態（省略する柱）が同じ連続区間ごとにまとめる。
// ブロック橋脚パーツの途中で複線→単線に切り替わる場合も、
// その境界で柱省略を切り替えられるようにする。
function supportLegRuns(pier, part, baseZ, topZ) {
    const boundaries = [baseZ];
    let z = Math.ceil((baseZ + 1e-9) / 0.25) * 0.25;
    while (z < topZ - 1e-9) {
        boundaries.push(z);
        z += 0.25;
    }
    boundaries.push(topZ);
    const runs = [];
    for (let i = 0; i + 1 < boundaries.length; i++) {
        const runBaseZ = boundaries[i], runTopZ = boundaries[i + 1];
        if (!(runTopZ > runBaseZ + 1e-9)) continue;
        const pairInfo = pierPairInfoAt(
            pier, part, (runBaseZ + runTopZ) / 2);
        const omitUs = pairInfo ? pairInfo.omitUs : [];
        const railAboveSide = pairInfo?.railAboveSide || 0;
        const last = runs[runs.length - 1];
        if (last && last.omitUs.length === omitUs.length &&
                last.omitUs.every(u => omitUs.includes(u)) &&
                last.railAboveSide === railAboveSide) {
            last.topZ = runTopZ;
        } else {
            runs.push({ baseZ: runBaseZ, topZ: runTopZ, omitUs,
                        railAboveSide });
        }
    }
    return runs;
}

// 複線橋脚の柱省略（2026-12-20plalayout決定、
// 2026-12-22に高さ区間ごとの判定へ修正）:
// 複線の線間隔（D_TRACK_WIDTH=22）は橋脚柱の中心間隔（±11＝22）と
// 等しいため、隣り合う2線のジョイントに単線ゲート型を1基ずつ付けると
// 内側の柱同士がちょうど同じ位置に重なる。そこで、ほぼ平行な
// 支持部同士について、高さ区間ごとにペアリングし、複線区間では
// 柱中心同士の距離が PIER_LEG_OVERLAP_DISTANCE 未満の柱（内側柱）を
// 両基とも省略して、外側の柱と上部（梁・受け面）で支える形にする。
// その上へ片側だけが続く単線区間では両柱を描く。判定は幾何条件と
// 区間内の支持部存在のみで行うため、複線直線・複線曲線・複線ポイントの
// ジョイントだけでなく、平行に並んだ単線同士でも同じ条件なら省略される。
// 向きが異なる交差では省略しない。
// 省略対象は pier.pairedLegIntervals（区間ごとの割当）に記録し、
// supportGateFaceItems が区間ごとに柱の描画を省く。梁・ミニ直方体の
// 上面範囲も区間のペア状態に合わせるため、描画順・前後関係の
// 仕組みはそのまま使える。
function markOverlappingPierLegs(piers, railList) {
    assignPierPairings(piers, railList);
    return piers;
}

// 橋脚の種類別集計（2026-12-22plalayout決定）。
// 描画用の面・柱ではなく、buildSupportStacks で一度だけ生成した
// 物理的な支持部を数える。階層表示や描画軽減にかかわらず全レールが対象。
//
// 単独支持部は生成されたパーツ列どおり、整数層分をブロック橋脚、
// 1/4層の端数をミニブロック橋脚として数える。
// 単線／複線は高さ区間ごとに判定する（assignPierPairings）。
// ある区間で複線間隔に並ぶ2つの支持部が両方存在すれば複線。
// 下が複線・上が単線でも、相手側にレールがある高さでは
// 単線橋脚の内側脚が当たって置けないため上区間も複線とし、
// 相手側にレールがなければ上は単線とする。逆に上部が複線で
// 下部に単線ジョイントがある場合は、上部複線の両脚が下まで
// 降りるため下部区間も複線になる。下が複線・中間が単線・上が
// 複線の場合も全区間が複線になる。支持上端の高さ差は判定に使わない。
// ペアになった連続区間の整数層分を複線ブロック橋脚とし、端数は
// 両側それぞれミニブロック橋脚として数える。実地では複線橋脚の
// ミニ橋脚による高さ修正は、ずらして2個使うためである。
// 坂曲線付属部はレール側部品なので数えず、付属部区間では
// ペアリングもしない。付属部で区切られた下側・上側の支持区間を
// それぞれ数える。
function countPierParts(railList = rails) {
    const supports = buildSupportStacks(railList, { includeAllRails: true });
    const counts = { block: 0, doubleBlock: 0, mini: 0 };
    const cells = assignPierPairings(supports, railList);

    // ペアになった連続区間は、整数層分を複線ブロック橋脚、
    // 端数を両側分のミニブロック橋脚として数える。
    const pairedIntervalsByPair = new Map();
    cells.forEach(cell => {
        if (!cell.pairedPairKey) return;
        if (!pairedIntervalsByPair.has(cell.pairedPairKey)) {
            pairedIntervalsByPair.set(cell.pairedPairKey, new Map());
        }
        const intervals = pairedIntervalsByPair.get(cell.pairedPairKey);
        const key = Math.round(cell.baseZ * 1000) + ',' +
                    Math.round(cell.topZ * 1000);
        intervals.set(key, { baseZ: cell.baseZ, topZ: cell.topZ,
                             multiplier: cell.pairedMultiplier || 1 });
    });
    pairedIntervalsByPair.forEach(intervalMap => {
        const intervals = [...intervalMap.values()]
            .sort((a, b) => a.baseZ - b.baseZ);
        let runLength = 0;
        let runMultiplier = 1;
        let previousTopZ = null;
        const flushRun = () => {
            if (!(runLength > 1e-9)) return;
            const doubleCount = Math.floor(runLength + 1e-9);
            counts.doubleBlock += doubleCount * runMultiplier;
            const remainder = runLength - doubleCount;
            if (remainder > 1e-9) {
                counts.mini += Math.ceil(remainder / 0.25 - 1e-9) *
                               2 * runMultiplier;
            }
            runLength = 0;
        };
        intervals.forEach(interval => {
            if (previousTopZ !== null &&
                    (interval.baseZ > previousTopZ + 1e-9 ||
                     (interval.multiplier || 1) !== runMultiplier)) {
                flushRun();
            }
            runMultiplier = interval.multiplier || 1;
            runLength += interval.topZ - interval.baseZ;
            previousTopZ = interval.topZ;
        });
        flushRun();
    });

    // ペアにならなかった部分を数える。ブロック橋脚パーツ全体が
    // ペアにならなかった場合だけ単線ブロック橋脚とし、複線ペアの
    // 端数として一部が使われたブロック橋脚の残りはミニ橋脚で数える。
    const cellsByPart = new Map();
    cells.forEach(cell => {
        if (!cellsByPart.has(cell.part)) cellsByPart.set(cell.part, []);
        cellsByPart.get(cell.part).push(cell);
    });
    cellsByPart.forEach(partCells => {
        const part = partCells[0].part;
        const unpairedCells = partCells.filter(cell => !cell.pairedPairKey);
        if (unpairedCells.length === 0) return;
        if (part.partType === 'block' &&
                unpairedCells.length === partCells.length) {
            counts.block += 1;
        } else {
            counts.mini += unpairedCells.length;
        }
    });

    return counts;
}

// 平面図で橋脚があるジョイントを分かるようにする黄色ブロックの
// フットプリント（2026-12-25plalayout指示）。立体描画・集計と
// 同じ buildSupportStacks と assignPierPairings を使うため、
// 同一ジョイントの集約、同位置・同方向の統合、複線区間の内側柱
// 省略、相手側レールがある区間の複線延長、駅両端の複線幅支持、
// Uターン周囲6基、重ねた自動のりかえ駅直下の支持省略が、
// 表示と集計でずれない。階層表示は collectPiers の既存規則どおり
// hidden・skipDraw を除き、dim は半透明にする。集計は従来どおり
// includeAllRails で全レールを数えるため、hidden の支持部は
// 数には入るが平面図には出ない。
// フットプリントは支持部の全高さ区間の和集合とする。下が複線・
// 上が単線のように区間で単線／複線が変わる場合も、実際に存在する
// 脚部と横材の範囲をすべて平面に残す。坂曲線付属部だけがあり
// 橋脚パーツがないジョイント（上端z=0.25など）では黄色を出さず、
// 従来の青い付属部表示だけにする。
function planPierFootprints(railList = rails) {
    const supports = buildSupportStacks(railList);
    assignPierPairings(supports, railList);
    const footprints = [];
    supports.forEach(support => {
        const pierParts = pierSupportParts(support).filter(part =>
            part.kind !== 'attachment' && part.partType !== 'attachment');
        if (pierParts.length === 0) return;
        const legUs = new Set();
        const beamSpans = [];
        let alpha = 0;
        let paired = false;
        let wide = false;
        pierParts.forEach(part => {
            alpha = Math.max(alpha, part.alpha || 0);
            supportLegRuns(support, part, part.baseZ, part.topZ)
                .forEach(run => {
                    const geometry = run.railAboveSide
                        ? railAboveSupportGeometry(run.railAboveSide)
                        : supportGeometryAt(support, run.topZ);
                    if (run.omitUs.length > 0 || run.railAboveSide) {
                        paired = true;
                    }
                    if (geometry.wide) wide = true;
                    geometry.legUs
                        .filter(u => geometry.wide ||
                                     !run.omitUs.includes(u))
                        .forEach(u => legUs.add(u));
                    let spanU1 = geometry.beamCenterU -
                        geometry.beamHalfWidth -
                        PLAN_PIER_BEAM_EXTRA_HALF_WIDTH;
                    let spanU2 = geometry.beamCenterU +
                        geometry.beamHalfWidth +
                        PLAN_PIER_BEAM_EXTRA_HALF_WIDTH;
                    if (!geometry.wide) {
                        // 複線区間では横材を省略柱の中心（複線の
                        // 中点）で止め、相手側支持部の横材とつなげる。
                        if (run.omitUs.includes(-PIER_HALF_SPAN)) {
                            spanU1 = Math.max(spanU1, -PIER_HALF_SPAN);
                        }
                        if (run.omitUs.includes(PIER_HALF_SPAN)) {
                            spanU2 = Math.min(spanU2, PIER_HALF_SPAN);
                        }
                    }
                    if (spanU2 > spanU1) beamSpans.push([spanU1, spanU2]);
                });
        });
        beamSpans.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
        const mergedBeamSpans = [];
        beamSpans.forEach(span => {
            const last = mergedBeamSpans[mergedBeamSpans.length - 1];
            if (last && span[0] <= last[1] + 1e-9) {
                last[1] = Math.max(last[1], span[1]);
            } else {
                mergedBeamSpans.push([...span]);
            }
        });
        footprints.push({
            x: support.x, y: support.y,
            dirX: support.dirX, dirY: support.dirY,
            alpha,
            topZ: Math.max(...pierParts.map(part => part.topZ)),
            legUs: [...legUs].sort((a, b) => a - b),
            beamSpans: mergedBeamSpans,
            paired, wide,
            station: !!(support.stationSides &&
                        support.stationSides.length > 0),
            uturnPeripheral: !!support.uturnPeripheral
        });
    });
    // 重なる場合は薄いもの・低いものを先に描き、通常表示・高い
    // 支持部の黄色を上に残す。
    return footprints.sort((a, b) =>
        (a.alpha - b.alpha) || (a.topZ - b.topZ));
}

// 平面図の黄色ブロックを描く。呼び出し側で坂曲線付属部・情景baseの
// 後、レール本体の前に呼ぶため、駅台座などに隠れず、レール本体の
// 下に入って脚部だけがレール幅の外に見える。立体図では呼ばない。
function drawPlanPierFootprints(railList = rails) {
    const footprints = planPierFootprints(railList);
    footprints.forEach(footprint => {
        const tx = footprint.dirX, ty = footprint.dirY;
        const nx = ty, ny = -tx;
        const pt = (u, v) => ({
            x: footprint.x + nx * u + tx * v,
            y: footprint.y + ny * u + ty * v
        });
        const polygon = (u1, u2, v1, v2) => {
            const corners = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
            ctx.beginPath();
            corners.forEach(([u, v], i) => {
                const p = pt(u, v);
                if (i === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        };
        ctx.save();
        ctx.globalAlpha = footprint.alpha;
        ctx.fillStyle = PIER_COLOR;
        ctx.strokeStyle = PIER_EDGE_COLOR;
        ctx.lineWidth = 1;
        footprint.beamSpans.forEach(([u1, u2]) => {
            polygon(u1, u2,
                    -PLAN_PIER_BEAM_HALF_DEPTH,
                    PLAN_PIER_BEAM_HALF_DEPTH);
        });
        footprint.legUs.forEach(u => {
            polygon(u - PLAN_PIER_LEG_HALF_WIDTH,
                    u + PLAN_PIER_LEG_HALF_WIDTH,
                    -PLAN_PIER_LEG_HALF_DEPTH,
                    PLAN_PIER_LEG_HALF_DEPTH);
        });
        ctx.restore();
    });
    return footprints;
}

// ---- 旧柱2本表現（現在は未使用。ゲート型は supportGateFaceItems） ----
// 橋脚を柱2本に展開する。各柱は足元位置の深度キーを持つ。
// 柱上端は pier.topZ（坂曲線の上端ジョイントでは付属部の分だけ
// ジョイントzより1/4層低い）。topZ<=0 の場合は橋脚パーツ不要で
// 柱は出さない（付属部のみが地上まで届く）。
function pierColumns(pier) {
    if (!(pier.topZ > 0)) return [];
    return supportColumns(pier, 0, pier.topZ, pier.alpha,
                          PIER_COLOR_FAR, PIER_COLOR_NEAR, 'pier');
}

// 坂曲線付属部を縦部材2本に展開する（レール側構造）。
// 橋脚柱の真上に連続する位置に、坂曲線の色で描く。
// 付属部のないジョイントでは空配列を返す。
function attachmentColumns(pier) {
    if (!(pier.attachmentAlpha > 0)) return [];
    return supportColumns(pier, pier.topZ, pier.z, pier.attachmentAlpha,
                          pier.attachmentColor, pier.attachmentColor, 'attachment');
}

// ジョイント両脇の縦部材2本（橋脚柱／坂曲線付属部共通の展開）。
// baseZ〜topZ の区間を描き、各柱は足元位置の深度キーを持つ。
function supportColumns(pier, baseZ, topZ, alpha, farColor, nearColor, kind) {
    // 進行方向に直交する横方向ベクトル
    const px = pier.dirY, py = -pier.dirX;
    const columns = [1, -1].map(sign => {
        const cx = pier.x + px * PIER_HALF_SPAN * sign;
        const cy = pier.y + py * PIER_HALF_SPAN * sign;
        return {
            cx, cy, kind,
            baseZ, topZ,
            z: topZ,
            alpha,
            base: projectPoint(cx, cy, baseZ),
            top: projectPoint(cx, cy, topZ),
            // 足元（下段での位置）の奥行き。手前／奥の色分けと
            // 代表キーに使う。描画順は区間ごとの深度で決める。
            depth: isoPointDepth(cx, cy, 0)
        };
    });
    columns.sort((c1, c2) => c1.depth - c2.depth); // 奥→手前
    columns[0].color = farColor;
    columns[1].color = nearColor;
    return columns;
}

// 縦部材を高さ方向に区間分割する（1区間は最大1/8層）。
// 各区間の深度は、足元の平面位置に区間中点の高さを加えた局所深度。
// 区間の境界は1/8層の倍数に合わせ、段区切り線の位置とも一致させる。
const PIER_PIECE_MAX_HEIGHT = 0.125;
function pierColumnPieces(col) {
    const pieces = [];
    let baseZ = col.baseZ;
    while (baseZ < col.topZ - 1e-9) {
        const nextQuarter = (Math.floor(baseZ / PIER_PIECE_MAX_HEIGHT + 1e-9) + 1)
                            * PIER_PIECE_MAX_HEIGHT;
        const topZ = Math.min(col.topZ, nextQuarter);
        pieces.push(Object.assign({}, col, {
            isPiece: true,
            baseZ, topZ,
            overallTopZ: col.topZ,
            base: projectPoint(col.cx, col.cy, baseZ),
            top: projectPoint(col.cx, col.cy, topZ),
            depth: isoPointDepth(col.cx, col.cy, (baseZ + topZ) / 2)
        }));
        baseZ = topZ;
    }
    return pieces;
}

// 縦部材1本（またはその1区間）を描く。橋脚柱は黄色、坂曲線付属部は坂曲線の色。
// 区間分割されていない柱が渡された場合は、ここで分割して描く。
function drawPierColumn(col) {
    if (!col.isPiece) {
        pierColumnPieces(col).forEach(drawPierColumn);
        return;
    }
    if (!projection3D) return;
    const isAttachment = col.kind === 'attachment';
    ctx.save();
    ctx.globalAlpha *= col.alpha;
    ctx.lineCap = 'butt';
    // 柱本体（鉛直線: baseとtopは同x）
    ctx.strokeStyle = col.color;
    ctx.lineWidth = PIER_COLUMN_WIDTH;
    ctx.beginPath();
    ctx.moveTo(col.base.x, col.base.y);
    ctx.lineTo(col.top.x, col.top.y);
    ctx.stroke();
    const hw = PIER_COLUMN_WIDTH / 2;
    // 柱の縁取り
    ctx.strokeStyle = isAttachment ? SLOPE_ATTACHMENT_EDGE_COLOR : PIER_EDGE_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(col.base.x - hw, col.base.y);
    ctx.lineTo(col.top.x - hw, col.top.y);
    ctx.moveTo(col.base.x + hw, col.base.y);
    ctx.lineTo(col.top.x + hw, col.top.y);
    if (isAttachment) {
        // 付属部の上下端に区切り線を入れ、橋脚柱との境目を示す
        ctx.moveTo(col.base.x - hw, col.base.y);
        ctx.lineTo(col.base.x + hw, col.base.y);
        ctx.moveTo(col.top.x - hw, col.top.y);
        ctx.lineTo(col.top.x + hw, col.top.y);
    }
    ctx.stroke();
    if (!isAttachment && isSupportSegmentBoundary(col.topZ, col.overallTopZ)) {
        // 段の区切り線: 整数層（ブロック橋脚の境目）は強く、
        // ミニ橋脚部分の1/4刻みは弱く描き分ける。
        // ブロック橋脚の内部には線を入れない。
        const isLayer = Math.abs(col.topZ - Math.round(col.topZ)) < 1e-9;
        ctx.strokeStyle = isLayer ? PIER_EDGE_COLOR : PIER_SEGMENT_WEAK_COLOR;
        ctx.lineWidth = isLayer ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(col.top.x - hw, col.top.y);
        ctx.lineTo(col.top.x + hw, col.top.y);
        ctx.stroke();
    }
    ctx.restore();
}

// 橋脚1基分の描画アイテムを形状に応じて構築する。
// どちらの形状でも、区間ごとの局所深度（平面位置＋高さ）を持つ
// アイテム列を返し、レール区間と混ぜてソートできる。
function supportDrawItems(pier) {
    if (PIER_SHAPE === 'gate') return supportGatePierItems(pier);
    const items = [];
    pierSupportParts(pier).forEach(part => {
        const partItems = supportCuboidFaceItems(pier, part, {
            u: 0, halfW: PIER_BLOCK_HALF_WIDTH,
            halfD: PIER_BLOCK_HALF_DEPTH,
            baseZ: part.baseZ, topZ: part.topZ, topFace: true,
            railCoverHalfW: part.topZ >= part.overallTopZ - 1e-9
                ? SUPPORT_RAIL_COVER_HALF_WIDTH : 0
        });
        partItems.forEach(item => items.push(item));
    });
    return items;
}

// 橋脚1基を描く（単体描画用。drawAll では面／柱区間ごとに
// レールと混ぜてソートする）。
function drawPier(pier) {
    supportDrawItems(pier)
        .sort((a, b) => (a.depth - b.depth) || (a.rank - b.rank))
        .forEach(item => {
            if (item.kind === 'supportFace') drawSupportFace(item.face);
            else if (item.pierColumn) drawPierColumn(item.pierColumn);
        });
}

// アイソメ用ジョイント表示: 投影した端点に小円を描く
// 凸=レール色で塗る、凹=白抜き。平面図形のジョイント形状は投影で歪むため使わない。
const ISO_JOINT_RADIUS = 2.8; // 従来3.5から20%小さくした（plalayout指示）
function drawIsoJoint(rail, ep) {
    const pp = projectPoint(ep.x, ep.y, ep.z);
    const isConvex = ep.type ? ep.type === 'convex'
        : (ep.id.slice(-1) == '2' || ep.id.slice(-1) == '4');
    ctx.save();
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, ISO_JOINT_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = isConvex ? (rail.color || 'deepskyblue') : '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.stroke();
    ctx.restore();
}

function drawIsoJoints(rail) {
    rail.getEndpointsZ().forEach(ep => drawIsoJoint(rail, ep));
}

// 中心線を持たないレール（長さ0の旗・凹凹ジョイント等）の仮表示:
// 本体は描かず、投影した端点を灰色の小円で示すだけにする。
function drawIsoPlaceholder(rail) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,120,120,0.8)';
    ctx.fillStyle = 'rgba(200,200,200,0.5)';
    ctx.lineWidth = 1;
    rail.getEndpointsZ().forEach(ep => {
        const pp = projectPoint(ep.x, ep.y, ep.z);
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    });
    ctx.restore();
}

// 共通アイソメレンダラ（案B）: 中心線データを投影して太線で描く。
// drawRail 系とは別経路。呼び出し側で階層表示のalphaを設定済みであること。
// 区間（中心線の短いポリライン）単位でも描けるようにし、drawAll では
// 区間ごとに橋脚の面区間と混ぜて奥行きソートする。
function drawRailIsoPiece(rail, pts, isStructure = false) {
    if (isStructure) {
        // 構造材は板状に描く: 溝・ハイライトを付けず、レール色の
        // 太線のみで走行線の下に敷く（実物の板・構造部分の表現）
        strokeProjectedCenterline(pts, 14, rail.color);
    } else if (useRealisticRendering) {
        strokeProjectedCenterline(pts, 14, 'black');
        strokeProjectedCenterline(pts, 12, rail.color);
        strokeProjectedCenterline(pts, 6, rail.highlightColor);
        strokeProjectedCenterline(pts, 4, rail.color);
    } else if (useRealisticRendering2) {
        strokeProjectedCenterline(pts, 2, 'black', 6);
        strokeProjectedCenterline(pts, 2, 'black', -6);
        strokeProjectedCenterline(pts, 5, rail.color);
        strokeProjectedCenterline(pts, 3, rail.highlightColor, 3.5);
        strokeProjectedCenterline(pts, 3, rail.highlightColor, -3.5);
        strokeProjectedCenterline(pts, 3, rail.color, 4.5);
        strokeProjectedCenterline(pts, 3, rail.color, -4.5);
    } else {
        strokeProjectedCenterline(pts, rail.width, rail.color);
    }
}

// 1レール分をまとめて描く（単体描画用。drawAll のアイソメ経路では
// buildIsoDrawItems の区間アイテムを使う）
function drawRailIso(rail) {
    const centerlines = getCenterlines(rail);
    if (centerlines.length === 0) {
        drawIsoPlaceholder(rail);
        return;
    }
    getStructureCenterlines(rail).forEach(pts => drawRailIsoPiece(rail, pts, true));
    sceneryFaceItems(rail, 1.0)
        .filter(item => item.rank === 0)
        .sort((a, b) => a.depth - b.depth)
        .forEach(item => drawSceneryFace(item.face));
    centerlines.forEach(pts => drawRailIsoPiece(rail, pts));
    sceneryFaceItems(rail, 1.0)
        .filter(item => item.rank > 0)
        .sort((a, b) => a.depth - b.depth)
        .forEach(item => drawSceneryFace(item.face));
    if (useDetailedEndpoints) drawIsoJoints(rail);
}

// アイソメ描画アイテムを構築する。レールは中心線区間、橋脚・付属部は
// 直方体の面区間（ゲート型では柱区間）を単位とし、すべて局所深度
// （平面位置＋高さ）で混ぜて奥→手前にソートする。これにより、
// ジョイントを支える橋脚の手前側の面はそのレールの手前に、奥側は
// 奥に描かれ、下段の手前を通るレールに対しても区間ごとに前後が
// 判定される。
// 同深度では橋脚→レール区間→ジョイント→アイコンの順に描く
// （橋脚上端はレールの下に入り、ジョイント丸はレールの上に乗る）。
// 情景立体（駅等）のアイソメ面アイテム。
// レール局所座標（横u・縦v・相対z）のbox/prism/shed（片流れ）/
// vRoof（V字屋根）/cylinder（円柱）を面に分解し、
// 長さ方向に分割してレール区間・橋脚面と同じ局所深度ソートへ混ぜる。
// ホーム等のbaseはrank0、屋根等のoverlayはrank2。
function sceneryFaceItems(rail, alpha) {
    if (!rail || typeof rail.getScenerySolids !== 'function') return [];
    const solids = rail.getScenerySolids();
    if (!solids || solids.length === 0) return [];
    const angleRad = rail.angle * Math.PI / 180;
    const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
    // 情景局所座標の原点がレール原点とずれる部品（自動のりかえ駅は
    // 駅中心基準、レール原点はeps[0]）は sceneryLocalOffset でずらす。
    const sceneryOffset = rail.sceneryLocalOffset || { u: 0, v: 0 };
    const toWorld = (u, v, relZ) => {
        const lu = u + (sceneryOffset.u || 0);
        const lv = v + (sceneryOffset.v || 0);
        return {
            x: rail.x + lu * cos - lv * sin,
            y: rail.y + lu * sin + lv * cos,
            z: (rail.z || 0) + relZ
        };
    };
    const theta = isoTheta();
    const gx = Math.cos(theta) + Math.sin(theta);
    const gy = Math.cos(theta) - Math.sin(theta);
    const items = [];
    // edgeMask: 各辺（点i→次点）を描くか。長さ方向分割の内部
    // セグメント境界は辺線を描かず、外周だけ残す（2026-12-23指示。
    // 分割自体は深度ソートのために維持する）。
    const addFace = (solid, localPts, normalU, normalV, shade, edgeMask) => {
        // 法線が視線側を向く面だけ描く（上面・屋根斜面はshade指定で常時）
        if (normalU !== null) {
            const nx = normalU * cos - normalV * sin;
            const ny = normalU * sin + normalV * cos;
            const dot = (nx * gx + ny * gy) / Math.SQRT2;
            if (dot <= 1e-9) return;
            shade = 0.70 + 0.30 * dot;
        }
        const worldPts = localPts.map(p => toWorld(p[0], p[1], p[2]));
        const cx = worldPts.reduce((s, p) => s + p.x, 0) / worldPts.length;
        const cy = worldPts.reduce((s, p) => s + p.y, 0) / worldPts.length;
        const cz = worldPts.reduce((s, p) => s + p.z, 0) / worldPts.length;
        items.push({
            depth: isoPointDepth(cx, cy, cz) + (solid.depthBias || 0),
            rank: solid.layer === 'overlay' ? 2 : 0,
            kind: 'sceneryFace', rail, alpha,
            face: {
                part: solid.part,
                color: shadeColor(solid.color, shade),
                edgeColor: solid.edgeColor || 'rgba(0,0,0,0.6)',
                alpha,
                points: worldPts.map(p => projectPoint(p.x, p.y, p.z)),
                edgeMask: edgeMask || worldPts.map(() => true)
            }
        });
    };
    // 幅の広いbox（自動のりかえ駅の台座等）は横方向にも分割し、
    // 面重心深度が台座上の小物（切替機構等）を覆わないようにする。
    // 分割境界の側面・辺線は描かない。
    const expandedSolids = [];
    solids.forEach(solid => {
        if (solid.kind === 'box' && solid.uSegmentWidth) {
            const count = Math.max(1,
                Math.ceil(Math.abs(solid.u1 - solid.u0) / solid.uSegmentWidth));
            for (let i = 0; i < count; i++) {
                expandedSolids.push({ ...solid,
                    u0: solid.u0 + (solid.u1 - solid.u0) * i / count,
                    u1: solid.u0 + (solid.u1 - solid.u0) * (i + 1) / count,
                    hideU0Side: i > 0, hideU1Side: i < count - 1 });
            }
        } else {
            expandedSolids.push(solid);
        }
    });
    expandedSolids.forEach(solid => {
        if (solid.kind === 'beam') {
            // 鉄橋トラスの斜材。v-z平面内の線分に太さを持たせ、
            // 横方向（u）の厚みを持つ直方体状の面に分解する。
            const dv = solid.v1 - solid.v0;
            const dz = solid.z1 - solid.z0;
            const len = Math.hypot(dv, dz) || 1;
            const pv = -dz / len * (solid.halfWidth || 0.05);
            const pz = dv / len * (solid.halfWidth || 0.05);
            const a = [solid.v0 + pv, solid.z0 + pz];
            const b = [solid.v1 + pv, solid.z1 + pz];
            const c = [solid.v1 - pv, solid.z1 - pz];
            const d = [solid.v0 - pv, solid.z0 - pz];
            // 両側面（法線は横方向）
            addFace(solid,
                [[solid.u0, a[0], a[1]], [solid.u0, b[0], b[1]],
                 [solid.u0, c[0], c[1]], [solid.u0, d[0], d[1]]],
                -1, 0, null);
            addFace(solid,
                [[solid.u1, b[0], b[1]], [solid.u1, a[0], a[1]],
                 [solid.u1, d[0], d[1]], [solid.u1, c[0], c[1]]],
                1, 0, null);
            // 上下の狭い面
            addFace(solid,
                [[solid.u0, a[0], a[1]], [solid.u1, a[0], a[1]],
                 [solid.u1, b[0], b[1]], [solid.u0, b[0], b[1]]],
                null, null, 1.08);
            addFace(solid,
                [[solid.u0, d[0], d[1]], [solid.u0, c[0], c[1]],
                 [solid.u1, c[0], c[1]], [solid.u1, d[0], d[1]]],
                null, null, 0.72);
            return;
        }
        if (solid.kind === 'beam3d') {
            // 任意方向の梁（鉄橋天井の交差ビーム等）。平面方向の
            // 法線で幅を持たせ、上下方向の厚みを持つ面に分解する。
            // 長い梁を1面で代表させると面重心の深度で前後関係が
            // 崩れ、端部が上弦材等に覆われて欠けて見えるため、
            // segments指定時は長さ方向に分割して局所深度で並べる。
            // 分割内部境界には辺線を描かない。
            const [x0, y0, z0] = solid.p0;
            const [x1, y1, z1] = solid.p1;
            const dx = x1 - x0, dy = y1 - y0;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len, ny = dx / len;
            const hw = solid.halfWidth || 0.5;
            const ht = solid.halfThickness || 0.05;
            const segN = Math.max(1, solid.segments || 1);
            for (let i = 0; i < segN; i++) {
                const t0 = i / segN, t1 = (i + 1) / segN;
                const sx0 = x0 + dx * t0, sy0 = y0 + dy * t0;
                const sx1 = x0 + dx * t1, sy1 = y0 + dy * t1;
                const sz0 = z0 + (z1 - z0) * t0;
                const sz1 = z0 + (z1 - z0) * t1;
                const first = i === 0, last = i === segN - 1;
                const a = [sx0 + nx * hw, sy0 + ny * hw];
                const b = [sx1 + nx * hw, sy1 + ny * hw];
                const c = [sx1 - nx * hw, sy1 - ny * hw];
                const e = [sx0 - nx * hw, sy0 - ny * hw];
                // 上面
                addFace(solid,
                    [[a[0], a[1], sz0 + ht], [b[0], b[1], sz1 + ht],
                     [c[0], c[1], sz1 + ht], [e[0], e[1], sz0 + ht]],
                    null, null, 1.08, [true, last, true, first]);
                // 両側面
                addFace(solid,
                    [[a[0], a[1], sz0 - ht], [b[0], b[1], sz1 - ht],
                     [b[0], b[1], sz1 + ht], [a[0], a[1], sz0 + ht]],
                    nx, ny, null, [true, last, true, first]);
                addFace(solid,
                    [[c[0], c[1], sz1 - ht], [e[0], e[1], sz0 - ht],
                     [e[0], e[1], sz0 + ht], [c[0], c[1], sz1 + ht]],
                    -nx, -ny, null, [true, first, true, last]);
            }
            return;
        }
        if (solid.kind === 'cylinder') {
            // 円柱は多角柱で近似する。上面は屋根下で常時隠れるため
            // 描かず（hideTop）、側面の稜線も引かず陰影で丸みを示す。
            const segments = solid.segments || 12;
            for (let i = 0; i < segments; i++) {
                const a0 = i / segments * Math.PI * 2;
                const a1 = (i + 1) / segments * Math.PI * 2;
                const am = (a0 + a1) / 2;
                const p0 = [solid.centerU + solid.radius * Math.cos(a0),
                            solid.centerV + solid.radius * Math.sin(a0)];
                const p1 = [solid.centerU + solid.radius * Math.cos(a1),
                            solid.centerV + solid.radius * Math.sin(a1)];
                addFace(solid,
                    [[p0[0], p0[1], solid.z0], [p1[0], p1[1], solid.z0],
                     [p1[0], p1[1], solid.z1], [p0[0], p0[1], solid.z1]],
                    Math.cos(am), Math.sin(am), null,
                    [false, false, false, false]);
            }
            return;
        }
        const vLen = Math.abs(solid.v1 - solid.v0);
        const n = Math.max(1, Math.ceil(vLen / (solid.segmentLength || 10)));
        for (let i = 0; i < n; i++) {
            const v0 = solid.v0 + (solid.v1 - solid.v0) * i / n;
            const v1 = solid.v0 + (solid.v1 - solid.v0) * (i + 1) / n;
            const first = i === 0, last = i === n - 1;
            if (solid.kind === 'shed') {
                // 片流れ屋根: z0=u1側、z1=u0側の高さ
                // （駅では電車側u1が高く、ホーム奥側u0が低い）。
                const t = solid.thickness || 0.04;
                // 上面（傾斜面、不透明）
                addFace(solid, [[solid.u0, v0, solid.z1], [solid.u0, v1, solid.z1],
                                [solid.u1, v1, solid.z0], [solid.u1, v0, solid.z0]],
                        null, null, 1.05, [true, last, true, first]);
                // 両側の小口
                addFace(solid, [[solid.u1, v0, solid.z0 - t], [solid.u1, v1, solid.z0 - t],
                                [solid.u1, v1, solid.z0], [solid.u1, v0, solid.z0]],
                        1, 0, null, [true, last, true, first]);
                addFace(solid, [[solid.u0, v1, solid.z1 - t], [solid.u0, v0, solid.z1 - t],
                                [solid.u0, v0, solid.z1], [solid.u0, v1, solid.z1]],
                        -1, 0, null, [true, first, true, last]);
                if (i === 0) {
                    addFace(solid, [[solid.u0, v0, solid.z1 - t], [solid.u1, v0, solid.z0 - t],
                                    [solid.u1, v0, solid.z0], [solid.u0, v0, solid.z1]],
                            0, -1);
                }
                if (i === n - 1) {
                    addFace(solid, [[solid.u1, v1, solid.z0 - t], [solid.u0, v1, solid.z1 - t],
                                    [solid.u0, v1, solid.z1], [solid.u1, v1, solid.z0]],
                            0, 1);
                }
            } else if (solid.kind === 'vRoof') {
                // V字型屋根: 中央の谷（z1）が低く、両縁（z0）が高い。
                const um = (solid.u0 + solid.u1) / 2;
                const t = solid.thickness || 0.04;
                addFace(solid, [[solid.u0, v0, solid.z0], [solid.u0, v1, solid.z0],
                                [um, v1, solid.z1], [um, v0, solid.z1]],
                        null, null, 0.92, [true, last, true, first]);
                addFace(solid, [[um, v0, solid.z1], [um, v1, solid.z1],
                                [solid.u1, v1, solid.z0], [solid.u1, v0, solid.z0]],
                        null, null, 1.05, [true, last, true, first]);
                addFace(solid, [[solid.u1, v0, solid.z0 - t], [solid.u1, v1, solid.z0 - t],
                                [solid.u1, v1, solid.z0], [solid.u1, v0, solid.z0]],
                        1, 0, null, [true, last, true, first]);
                addFace(solid, [[solid.u0, v1, solid.z0 - t], [solid.u0, v0, solid.z0 - t],
                                [solid.u0, v0, solid.z0], [solid.u0, v1, solid.z0]],
                        -1, 0, null, [true, first, true, last]);
                if (i === 0) {
                    addFace(solid, [[solid.u0, v0, solid.z0], [um, v0, solid.z1],
                                    [solid.u1, v0, solid.z0],
                                    [solid.u1, v0, solid.z0 - t],
                                    [um, v0, solid.z1 - t],
                                    [solid.u0, v0, solid.z0 - t]], 0, -1);
                }
                if (i === n - 1) {
                    addFace(solid, [[solid.u1, v1, solid.z0], [um, v1, solid.z1],
                                    [solid.u0, v1, solid.z0],
                                    [solid.u0, v1, solid.z0 - t],
                                    [um, v1, solid.z1 - t],
                                    [solid.u1, v1, solid.z0 - t]], 0, 1);
                }
            } else if (solid.kind === 'prism') {
                const um = (solid.u0 + solid.u1) / 2;
                // 屋根斜面2面（不透明）。法線の向きで陰影を変える。
                addFace(solid, [[solid.u0, v0, solid.z0], [solid.u0, v1, solid.z0],
                                [um, v1, solid.z1], [um, v0, solid.z1]],
                        null, null, 1.05, [true, last, true, first]);
                addFace(solid, [[um, v0, solid.z1], [um, v1, solid.z1],
                                [solid.u1, v1, solid.z0], [solid.u1, v0, solid.z0]],
                        null, null, 0.88, [true, last, true, first]);
                if (i === 0) {
                    addFace(solid, [[solid.u0, v0, solid.z0],
                                    [solid.u1, v0, solid.z0],
                                    [um, v0, solid.z1]], 0, -1);
                }
                if (i === n - 1) {
                    addFace(solid, [[solid.u1, v1, solid.z0],
                                    [solid.u0, v1, solid.z0],
                                    [um, v1, solid.z1]], 0, 1);
                }
            } else {
                // box: 側面4面＋上面（横分割の内部側面は描かない）
                if (!solid.hideU0Side) {
                    addFace(solid, [[solid.u0, v1, solid.z0], [solid.u0, v0, solid.z0],
                                    [solid.u0, v0, solid.z1], [solid.u0, v1, solid.z1]],
                            -1, 0, null, [true, first, true, last]);
                }
                if (!solid.hideU1Side) {
                    addFace(solid, [[solid.u1, v0, solid.z0], [solid.u1, v1, solid.z0],
                                    [solid.u1, v1, solid.z1], [solid.u1, v0, solid.z1]],
                            1, 0, null, [true, last, true, first]);
                }
                if (i === 0) {
                    addFace(solid, [[solid.u1, v0, solid.z0], [solid.u0, v0, solid.z0],
                                    [solid.u0, v0, solid.z1], [solid.u1, v0, solid.z1]],
                            0, -1, null,
                            [true, !solid.hideU0Side, true, !solid.hideU1Side]);
                }
                if (i === n - 1) {
                    addFace(solid, [[solid.u0, v1, solid.z0], [solid.u1, v1, solid.z0],
                                    [solid.u1, v1, solid.z1], [solid.u0, v1, solid.z1]],
                            0, 1, null,
                            [true, !solid.hideU1Side, true, !solid.hideU0Side]);
                }
                // hideTop: 上に屋根等が常時重なる上面は描かない。
                // 面重心深度のペインターズアルゴリズムでは、幾何的に
                // 屋根下にある柱上面が屋根面より後に描かれ、屋根上面に
                // 突き抜けて見える場合があるため（2026-12-23修正）。
                if (!solid.hideTop) {
                    addFace(solid, [[solid.u0, v0, solid.z1], [solid.u1, v0, solid.z1],
                                    [solid.u1, v1, solid.z1], [solid.u0, v1, solid.z1]],
                            null, null, 1.18,
                            [first, !solid.hideU1Side, last, !solid.hideU0Side]);
                }
            }
        }
    });
    return items;
}

function drawSceneryFace(face) {
    if (!projection3D) return;
    ctx.save();
    ctx.globalAlpha *= face.alpha;
    ctx.beginPath();
    face.points.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = face.color;
    ctx.fill();
    // 辺線は外周だけ描く（分割の内部境界は描かない）
    ctx.strokeStyle = face.edgeColor;
    ctx.lineWidth = 1;
    const mask = face.edgeMask || face.points.map(() => true);
    face.points.forEach((p, i) => {
        if (!mask[i]) return;
        const q = face.points[(i + 1) % face.points.length];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
    });
    ctx.restore();
}

function buildIsoDrawItems(railList) {
    const items = [];
    railList.forEach(rail => {
        if (rail.skipDraw) return;
        const visibility = getRailLayerVisibility(rail);
        if (visibility === 'hidden') return;
        const alpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
        const centerlines = getCenterlines(rail);
        if (centerlines.length === 0) {
            items.push({ depth: isoDepthKey(rail), rank: 1,
                         kind: 'placeholder', rail, alpha });
        } else {
            // 構造材は走行線より下（同深度では先）に板状に描く
            getStructureCenterlines(rail).forEach(pts => {
                subdivideCenterline(pts, alpha < 1 ? 0 : ISO_RAIL_PIECE_OVERLAP).forEach(piece => {
                    items.push({ depth: piece.depth, rank: 0,
                                 kind: 'structurePiece', rail, pts: piece.pts, alpha });
                });
            });
            centerlines.forEach(pts => {
                subdivideCenterline(pts, alpha < 1 ? 0 : ISO_RAIL_PIECE_OVERLAP).forEach(piece => {
                    items.push({ depth: piece.depth, rank: 1,
                                 kind: 'railPiece', rail, pts: piece.pts, alpha });
                });
            });
            if (useDetailedEndpoints) {
                rail.getEndpointsZ().forEach(ep => {
                    items.push({ depth: isoPointDepth(ep.x, ep.y, ep.z) + 1e-4,
                                 rank: 2, kind: 'joint', rail, ep, alpha });
                });
            }
            // ニュー坂の上り方向マーカー（▶up▶）をアイソメでも描く
            if (rail.railType === 'slopeStr') {
                const mid = centerlines[0][Math.floor(centerlines[0].length / 2)];
                items.push({ depth: isoPointDepth(mid.x, mid.y, mid.z) + 2e-4,
                             rank: 2, kind: 'slopeMarker', rail, alpha });
            }
        }
        sceneryFaceItems(rail, alpha).forEach(item => items.push(item));
        if (shouldDrawLayerIcons(rail)) {
            items.push({ depth: isoDepthKey(rail) + 1e-3, rank: 3,
                         kind: 'icon', rail, alpha: 1.0 });
        }
    });
    markOverlappingPierLegs(buildSupportStacks(railList), railList)
        .forEach(pier => {
        supportDrawItems(pier).forEach(item => items.push(item));
    });
    items.sort((a, b) => (a.depth - b.depth) || (a.rank - b.rank));
    return items;
}

// ニュー坂の上り方向マーカー（アイソメ用）:
// 中心線上の1/3・2/3位置に、上り方向を向く二等辺三角形を投影して描き、
// 中央に「up」表記を置く。2D平面図のマーカーと対応する。
function drawIsoSlopeMarker(rail) {
    const pts = getCenterline(rail);
    if (!pts || pts.length < 2) return;
    const at = (t) => pts[Math.round(t * (pts.length - 1))];
    const upSign = rail.slopeDelta > 0 ? 1 : -1;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = 'rgba(120,53,0,0.9)';
    ctx.lineWidth = 1;
    [1 / 3, 2 / 3].forEach(t => {
        const c = at(t);
        const ahead = at(Math.min(1, Math.max(0, t + upSign * 0.06)));
        const behind = at(Math.min(1, Math.max(0, t - upSign * 0.06)));
        // 進行方向（上り）と直交方向（平面上）
        let tx = ahead.x - behind.x, ty = ahead.y - behind.y;
        const len = Math.hypot(tx, ty) || 1;
        tx /= len; ty /= len;
        const nx = ty, ny = -tx;
        const apex = projectPoint(c.x + tx * 9, c.y + ty * 9, c.z);
        const bl = projectPoint(c.x - tx * 6 - nx * 6, c.y - ty * 6 - ny * 6, c.z);
        const br = projectPoint(c.x - tx * 6 + nx * 6, c.y - ty * 6 + ny * 6, c.z);
        ctx.beginPath();
        ctx.moveTo(apex.x, apex.y);
        ctx.lineTo(bl.x, bl.y);
        ctx.lineTo(br.x, br.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    });
    const mid = at(0.5);
    const mp = projectPoint(mid.x, mid.y, mid.z);
    ctx.translate(mp.x, mp.y);
    ctx.scale(1, -1); // ワールドy反転を文字だけ戻す
    ctx.fillStyle = 'rgba(120,53,0,0.95)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('up', 0, 0);
    ctx.restore();
}

// 地面グリッド（アイソメ閲覧時の方位・縮尺の目安、z=0、80単位間隔）
function drawIsoGroundGrid() {
    let minX = -400, maxX = 400, minY = -400, maxY = 400;
    if (rails.length > 0) {
        minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity;
        rails.forEach(rail => {
            rail.getEndpointsZ().forEach(ep => {
                if (ep.x < minX) minX = ep.x;
                if (ep.x > maxX) maxX = ep.x;
                if (ep.y < minY) minY = ep.y;
                if (ep.y > maxY) maxY = ep.y;
            });
        });
        const pad = RAIL_LENGTH;
        minX = Math.floor((minX - pad) / RAIL_LENGTH) * RAIL_LENGTH;
        maxX = Math.ceil((maxX + pad) / RAIL_LENGTH) * RAIL_LENGTH;
        minY = Math.floor((minY - pad) / RAIL_LENGTH) * RAIL_LENGTH;
        maxY = Math.ceil((maxY + pad) / RAIL_LENGTH) * RAIL_LENGTH;
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.10)';
    ctx.lineWidth = 1;
    for (let gx = minX; gx <= maxX; gx += RAIL_LENGTH) {
        const p1 = projectPoint(gx, minY, 0);
        const p2 = projectPoint(gx, maxY, 0);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    for (let gy = minY; gy <= maxY; gy += RAIL_LENGTH) {
        const p1 = projectPoint(minX, gy, 0);
        const p2 = projectPoint(maxX, gy, 0);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    ctx.restore();
}

// 1レール分の描画（投影・橋脚・多階層アイコン込み）
// 呼び出し側で階層表示の可否・alphaを設定済みであること
function drawRailWithProjection(rail, detailed, skipSlopeAttachment = false,
                                drawPlaneSceneryOverlay = false) {
    if (projection3D) {
        // アイソメ閲覧モード: 共通レンダラで中心線を投影描画（案B）
        drawRailIso(rail);
    } else {
        rail.draw(skipSlopeAttachment);
        // 平面図の情景overlay（駅の屋根・ストップバー等）は、そのレールの
        // 本体直後に描く。全レール分を最後にまとめると、下の駅の屋根が
        // 上を横切るレールの上に重なって見えるため（2026-12-23指示）。
        // ジョイントはoverlayの後に描き、屋根に隠れないようにする。
        if (drawPlaneSceneryOverlay &&
            typeof rail.getScenerySolids === 'function' &&
            rail.getScenerySolids().length > 0 &&
            typeof rail.drawSceneryPlan === 'function') {
            rail.drawSceneryPlan('overlay');
        }
        if (detailed) drawRailEndpoints(rail);
    }
}

function drawAll() {
    if (drawSuppressDepth > 0) return; // 一括復元中は描画しない

	// ========================================
	// 描画軽減: 実行時間測定開始
	// ========================================
	const startTime = performance.now();

	ctx.restore();ctx.save();
	ctx.setTransform(1,0,0,1,0,0);
	ctx.translate(0,canvas.height);
	ctx.translate(canvasOffsetX,- canvasOffsetY);

	ctx.scale(scale,-scale);
      	
    ctx.clearRect(-canvasOffsetX/scale, -canvasOffsetY/scale, canvas.width/scale, canvas.height/scale);

	// ========================================
	// 描画軽減: 画面外判定フラグ設定（条件付き）
	// ========================================
	let skippedCount = 0;
	if (projection3D) {
		// アイソメ閲覧時は2D画面外判定が投影位置と合わないため全レール描画
		rails.forEach(rail => { rail.skipDraw = false; });
	} else if (usePerformanceMode) {
		// 条件を満たす場合のみフラグ更新
		if (shouldUpdateFlags()) {
			skippedCount = updateSkipDrawFlags();
		} else {
			// 既存のフラグを使用（スキップ数をカウント）
			rails.forEach(rail => {
				if (rail.skipDraw) skippedCount++;
			});
		}
	} else {
		// 軽減OFF時は全て描画
		rails.forEach(rail => {
			rail.skipDraw = false;
		});
	}

	// ========================================
	// 描画軽減: 縮尺による強制簡易モード
	// ========================================
	let forceSimpleMode = false;
	if (usePerformanceMode && scale < 0.5) {
		// 軽減モードON & ズーム50%未満 → 強制簡易モード
		forceSimpleMode = true;
	}
	
	// 元の設定を保存
	const originalDetailedEndpoints = useDetailedEndpoints;
	
	// 強制簡易モード適用
	if (forceSimpleMode) {
		useDetailedEndpoints = false;
	}

	if (projection3D) drawIsoGroundGrid();

	// レールとジョイントの描画
	// 描画順: 2Dは端点z範囲の下限が低い順（高架が地上レールの上に重なる）。
	// アイソメは視線方向の奥行きキー順（奥・低いものから手前・高いものへ）。
	const sortedRails = [...rails].sort((a, b) => {
		if (projection3D) return isoDepthKey(a) - isoDepthKey(b);
		const ra = getRailZRange(a), rb = getRailZRange(b);
		return (ra.zMin - rb.zMin) || (ra.zMax - rb.zMax);
	});
	const drawOneRail = (rail, detailed, skipSlopeAttachment = false) => {
		if (rail.skipDraw) return;
		const visibility = getRailLayerVisibility(rail);
		if (visibility === 'hidden') return; // 上の階層は表示しない
		ctx.save();
		ctx.globalAlpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
		drawRailWithProjection(rail, detailed, skipSlopeAttachment, !projection3D);
		if (shouldDrawLayerIcons(rail)) drawMultiLayerIcons(rail);
		ctx.restore();
	};
	if (projection3D) {
		// アイソメ: レール区間と橋脚の面区間を局所深度で混ぜて描く
		// （buildIsoDrawItems 参照）。橋脚は下段に自動配置される部品
		// として足元の平面位置に立ち、面区間ごとに高さを含めた深度で
		// ソートされるため、支えるレールに対して手前側の面は手前に、
		// 奥側は奥に描かれる。
		buildIsoDrawItems(sortedRails).forEach(item => {
			if (item.kind === 'supportFace') {
				drawSupportFace(item.face);
				return;
			}
			if (item.kind === 'sceneryFace') {
				drawSceneryFace(item.face);
				return;
			}
			if (item.pierColumn) {
				drawPierColumn(item.pierColumn);
				return;
			}
			ctx.save();
			ctx.globalAlpha = item.alpha;
			if (item.kind === 'railPiece') drawRailIsoPiece(item.rail, item.pts);
			else if (item.kind === 'structurePiece') drawRailIsoPiece(item.rail, item.pts, true);
			else if (item.kind === 'placeholder') drawIsoPlaceholder(item.rail);
			else if (item.kind === 'joint') drawIsoJoint(item.rail, item.ep);
			else if (item.kind === 'slopeMarker') drawIsoSlopeMarker(item.rail);
			else if (item.kind === 'icon') drawMultiLayerIcons(item.rail);
			ctx.restore();
		});
		if (!useDetailedEndpoints) {
			sortedRails.forEach(rail => {
				if (getRailLayerVisibility(rail) !== 'hidden' && isIsoDrawableRail(rail)) {
					drawIsoJoints(rail);
				}
			});
		}
	} else {
		// 平面図: 坂曲線の付属部(ミニ橋脚相当ブロック)を先に描き、
		// レール本体をその上に描く2パス方式にする。付属部の中心は
		// ジョイント中心にあるため、接続先を含む他レールと重なる
		// 部分では付属部が下になり、脚部(レール幅の外側)は見える。
		sortedRails.forEach(rail => {
			if (rail.skipDraw) return;
			const isSlope = rail.railType === 'slopeCurve';
			const hasScenery = typeof rail.getScenerySolids === 'function' &&
				rail.getScenerySolids().length > 0;
			if (!isSlope && !hasScenery) return;
			const visibility = getRailLayerVisibility(rail);
			if (visibility === 'hidden') return;
			ctx.save();
			ctx.globalAlpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
			if (isSlope) rail.drawAttachmentPlan();
			if (hasScenery) rail.drawSceneryPlan('base');
			ctx.restore();
		});
		// 橋脚ジョイント表示: 坂曲線付属部・情景baseの後、
		// レール本体の前に黄色ブロックを描く（2026-12-25指示）。
		// 支持判定は立体描画・集計と共有し、表示階規則に従う。
		drawPlanPierFootprints(sortedRails);
		// 情景overlay（駅の屋根・ストップバー等）は全レールの最後に
		// まとめず、各レール本体の直後（z順の位置）で描く。下の駅の
		// 屋根・ストップバーは上を横切るレール本体より先に描かれ、
		// 自駅のレール本体よりは後になる（2026-12-23指示）。
		if (useDetailedEndpoints) {
			// 詳細モード: 本体→情景overlay→そのジョイントの順に描画
			sortedRails.forEach(rail => drawOneRail(rail, true, true));
		} else {
			// シンプルモード: 本体→情景overlayをz順に描き、端点は最後にまとめて描画
			sortedRails.forEach(rail => drawOneRail(rail, false, true));
			drawSimpleEndpoints();
		}
	}
	
	// 設定を復元
	useDetailedEndpoints = originalDetailedEndpoints;

	// 追加原点マーカーは selectedEndpoint の有無に依存せず、
	// 次のレール追加で実際に使う進行状態（getLastEndpoint）から
	// 毎回導出して原則常時表示する（2026-12-22plalayout指示）。
	// レールがなければ最初の1本の配置原点を表示する。
	// スクリーンショット用トグルで非表示にできる。
	if (showPlacementMarker && typeof getLastEndpoint === 'function') {
		const marker = getLastEndpoint();
		if (marker && Number.isFinite(marker.x) && Number.isFinite(marker.y)) {
			const sep = projectPoint(marker.x, marker.y, marker.z ?? 0);
			ctx.save();
			ctx.strokeStyle = 'rgba(255,255,255,0.95)';
			ctx.lineWidth = 5;
			ctx.beginPath();
			ctx.arc(sep.x, sep.y, 8, 0, Math.PI * 2);
			ctx.stroke();
			ctx.strokeStyle = 'red';
			ctx.lineWidth = 3;
			ctx.beginPath();
			ctx.arc(sep.x, sep.y, 8, 0, Math.PI * 2);
			ctx.stroke();
			ctx.fillStyle = 'red';
			ctx.beginPath();
			ctx.arc(sep.x, sep.y, 2, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		}
	}
	
	// ========================================
	// 描画軽減: デバッグ用テスト枠（本番環境では非表示）
	// ========================================
	if (usePerformanceMode && DEBUG_VIEWPORT) {
		ctx.save();
		
		// コンテナベースで計算した範囲を取得
		const bounds = getTestViewportBounds();
		
		// 赤枠: 描画範囲の表示
		ctx.strokeStyle = 'red';
		ctx.lineWidth = 3;
		ctx.setLineDash([10, 5]);
		
		const rectWidth = bounds.maxX - bounds.minX;
		const rectHeight = bounds.maxY - bounds.minY;
		
		ctx.strokeRect(
			bounds.minX,
			bounds.minY,
			rectWidth,
			rectHeight
		);
		ctx.setLineDash([]);
		
		// ラベル（中央上部）
		const rangePercent = Math.round(DEBUG_VIEWPORT_RANGE * 100);
		ctx.fillStyle = 'red';
		ctx.font = 'bold 20px monospace';
		ctx.textAlign = 'center';
		ctx.fillText(`描画範囲（${rangePercent}%）`, 0, bounds.maxY - 30);
		
		ctx.restore();
	}

	// ========================================
	// 描画軽減: 実行時間測定終了
	// ========================================
	const endTime = performance.now();
	const duration = endTime - startTime;
	
	if (usePerformanceMode && DEBUG_VIEWPORT) {
		console.log(`[描画時間] ${duration.toFixed(2)}ms | レール: ${rails.length}個 | スキップ: ${skippedCount}個 | 描画: ${rails.length - skippedCount}個`);
	}

        ctx.restore();

        // 放射状メニュー描画（全画面モード時はS/R/L矢印も。アイソメ閲覧時は出さない）
         if (!projection3D && (fsMenuOpen || (isFullscreen && fsSrlVisible && rails.length > 0))) {
            drawFsArrows();
        }
}

function updateZoomControlsPosition() {
    const zoomControls = document.getElementById('zoom-controls');
    if (!zoomControls) return;
    const fsLegend = document.getElementById('fs-legend');
    if (fsLegend && document.body.classList.contains('fullscreen')) {
        const legendHeight = fsLegend.getBoundingClientRect().height;
        zoomControls.style.bottom = (8 + legendHeight) + 'px';
    } else {
        zoomControls.style.bottom = '8px';
    }
}



    // ========================================
// 全画面モード: S/R/L矢印描画 & 当たり判定
// ========================================

const FS_BTN_R = 28;     // ボタン半径(CSS px)
const FS_BTN_OFFSET = 70; // 端点からの距離(CSS px)
let fsMenuOpen = false;       // ≡メニュー展開状態
let fsMenuTargetRail = null;  // メニュー対象レール（nullなら通常のLastEndpoint基準）
let fsSrlVisible = false;  // SRL表示フラグ

// 対象レール取得
function getFsTargetRail() {
    if (fsMenuTargetRail) return fsMenuTargetRail;
    if (rails.length === 0) return null;
    return railProgression.rail || LastselectedShape || rails.slice(-1)[0];
}

// 端点のワールド座標→CSS座標変換
function epToCss(ep) {
    const sc = worldToScreen(ep.x, ep.y);
    const rect = canvas.getBoundingClientRect();
    return {
        x: sc.x / (canvas.width  / rect.width),
        y: sc.y / (canvas.height / rect.height),
    };
}

// 端点のangle(度,ワールド)→スクリーン方向ベクトル
// 凹進行時は前方反転 + 左右入れ替えで直感通りにする
function epToScreenDir(ep) {
    const baseAngle = ep.placeFromEnd ? ep.angle + 180 : ep.angle;
    const rad = -baseAngle * Math.PI / 180;
    const fwd = { x:  Math.sin(rad), y: -Math.cos(rad) };
    const lft = { x:  fwd.y,         y: -fwd.x };
    const rgt = { x: -fwd.y,         y:  fwd.x };
    // 凹進行時は左右を入れ替え（鏡像補正）
    if (ep.placeFromEnd) return { fwd, lft: rgt, rgt: lft };
    return { fwd, lft, rgt };
}

// S/R/L/≡ ボタン位置
function getFsButtonPositions(ep) {
    const { x: cx, y: cy } = epToCss(ep);
    const { fwd, lft, rgt } = epToScreenDir(ep);
    const D = FS_BTN_OFFSET;
    return {
        S: { x: cx + fwd.x * D,                          y: cy + fwd.y * D },
        L: { x: cx + lft.x * D,                          y: cy + lft.y * D },
        R: { x: cx + rgt.x * D,                          y: cy + rgt.y * D },
        M: { x: cx + rgt.x * D * 1.6 + fwd.x * D * 0.5, y: cy + rgt.y * D * 1.6 + fwd.y * D * 0.5 },
    };
}

// ≡メニュー展開時の操作ボタン位置（レール中心を基準に放射状6個）
function getFsMenuPositions(rail, keys) {
    const eps = rail.getEndpoints();
    const ep0 = eps[0], ep1 = eps[1] || eps[0];
    // eps[0]とeps[1]の中点をワールド座標で計算
    const mx = (ep0.x + ep1.x) / 2;
    const my = (ep0.y + ep1.y) / 2;
    const sc = worldToScreen(mx, my);
    const rect = canvas.getBoundingClientRect();
    const cx = sc.x / (canvas.width  / rect.width);
    const cy = sc.y / (canvas.height / rect.height);

    const D = FS_BTN_OFFSET * 1.1;
    const positions = {};
    keys.forEach((key, i) => {
        const a = (i / keys.length) * Math.PI * 2 - Math.PI / 2;
        positions[key] = { x: cx + Math.cos(a) * D, y: cy + Math.sin(a) * D };
    });
    return positions;
}

function drawFsArrows() {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const R = FS_BTN_R;

    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    if (fsMenuOpen) {
        // ≡メニュー展開中: 操作ボタンをレール中心に表示
        const rail = getFsTargetRail();
        if (!rail || !isRailSelectableInCurrentLayer(rail)) {
            fsMenuOpen = false;
            fsMenuTargetRail = null;
            ctx.restore();
            return;
        }
        
        // ボタン定義（条件付き表示）
        const btns = getRadialBtnDefs(rail);
        const keys = btns.map(b => b.key);
        const pos = getFsMenuPositions(rail, keys);
        drawRadialCenter(rail, scaleX, scaleY, R);
        drawRadialBtns(btns, pos, R);

        // デバッグ: 対象レールと端点のZ座標をコンソールに表示
        rails.forEach(r => { const e = r.getEndpoints(); console.log(r.id, r.railType, 'z:', r.z, 'ep0:', e[0]?.z, 'ep1:', e[1]?.z); });


    } else {
        // 通常: S/R/L/≡（複線端点時はD-track-mode表示）
        const ep = getLastEndpoint();
        if (!ep) { ctx.restore(); return; }
        const pos = getFsButtonPositions(ep);
        const targetRail = getFsTargetRail();
        const isDouble = isDoubleEndpoint(targetRail, ep);
        const labelL = ep.placeFromEnd ? (isDouble ? 'R' : 'R') : 'L';
        const labelR = ep.placeFromEnd ? 'L' : 'R';
        const btns = [
            { key: 'S', label: 'S', color: 'rgba(30,120,255,0.85)' },
            { key: 'L', label: labelL, color: 'rgba(30,180,80,0.85)'  },
            { key: 'R', label: labelR, color: 'rgba(220,80,30,0.85)'  },
            { key: 'M', label: '≡',   color: 'rgba(80,80,80,0.80)'   },
        ];
        btns.forEach(({ key, label, color }) => {
            const p = pos[key];
            ctx.beginPath();
            ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.7)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = `bold ${R}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (isDouble && key !== 'M') {
                // メインラベルを少し上にずらしてサブラベルを追加
                ctx.fillText(label, p.x, p.y - R * 0.18);
                ctx.font = `bold ${R * 0.38}px sans-serif`;
                ctx.fillText('D-track', p.x, p.y + R * 0.55);
            } else {
                ctx.fillText(label, p.x, p.y);
            }
        });
    }

    ctx.restore();
}

// 当たり判定: CSS座標(tx,ty) → ヒットしたキー or null
function hitTestFsArrows(tx, ty) {
    const R = FS_BTN_R;

    if (fsMenuOpen) {
        // 放射状メニュー展開中の当たり判定
        const rail = getFsTargetRail();
        if (!rail || !isRailSelectableInCurrentLayer(rail)) return 'outside';
        
        // ボタン定義（drawFsArrowsと同じロジック）
        const btns = getRadialBtnDefs(rail);
        const keys = btns.map(b => b.key);
        
        const pos = getFsMenuPositions(rail, keys);
        for (const key of keys) {
            const p = pos[key];
            if (p && (tx-p.x)**2 + (ty-p.y)**2 <= R*R) return key;
        }
        return 'outside'; // メニュー外タップ → 閉じる
    } else if (isFullscreen && fsSrlVisible && rails.length > 0) {
        // 全画面モード: S/R/L/≡ボタン判定
        const ep = getLastEndpoint();
        if (!ep) return null;
        
        const pos = getFsButtonPositions(ep);
        for (const key of ['S', 'L', 'R', 'M']) {
            const p = pos[key];
            if ((tx-p.x)**2 + (ty-p.y)**2 <= R*R) return key;
        }
        return null;
    }
    
    return null;
}

// ボタン定義（共通）
function getRadialBtnDefs(rail) {
    return [
        { key: 'copy', label: '🔂', color: 'rgba(60,140,60,0.88)', show: true },
        { key: 'rotR', label: '↩',  color: 'rgba(0,140,160,0.88)', show: true },
        { key: 'edit', label: '🖊️', color: 'rgba(100,150,220,0.88)', show: rail.hasEditLabel === true },
        { key: 'flip', label: '🔄', color: 'rgba(100,60,200,0.88)', show: rail.canToggleReverse === true },
        { key: 'type', label: '🔀', color: 'rgba(200,120,0,0.88)', show: rail.canToggleType === true },
        { key: 'del',  label: '🗑️', color: 'rgba(200,30,30,0.88)', show: true },
        { key: 'rotL', label: '↪',  color: 'rgba(0,140,160,0.88)', show: true },
    ].filter(b => b.show);
}

// ボタン群の描画（共通）
function drawRadialBtns(btns, pos, R) {
    btns.forEach(({ key, label, color }) => {
        const p = pos[key];
        ctx.beginPath();
        ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${R * 0.9}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, p.x, p.y);
    });
}

// 中心円の描画（共通）
function drawRadialCenter(rail, scaleX, scaleY, R) {
    const eps = rail.getEndpoints();
    const ep0 = eps[0], ep1 = eps[1] || eps[0];
    const sc = worldToScreen((ep0.x + ep1.x) / 2, (ep0.y + ep1.y) / 2);
    const cx = sc.x / scaleX, cy = sc.y / scaleY;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(80,80,80,0.3)';
    ctx.fill();
}


// ≡メニューを閉じてターゲットをリセット
function closeFsMenu() {
    fsMenuOpen = false;
    fsMenuTargetRail = null;
}

// タップ処理
function handleFsArrowTap(hit) {
    if (fsMenuOpen) {
        const rail = getFsTargetRail();
        if (rail && !isRailSelectableInCurrentLayer(rail)) {
            closeFsMenu();
            drawAll();
            return;
        }
        if (hit === 'outside') {
            closeFsMenu();
        } else if (rail) {
            if (hit === 'edit') {
                menuActions.editLabel(rail);
                closeFsMenu();        // 編集後は閉じる
            } else if (hit === 'flip') {
                menuActions.toggleReverse(rail);
                // 閉じない → 連続操作可能
            } else if (hit === 'type') {
                menuActions.toggleType(rail);
                // 閉じない → 連続操作可能
            } else if (hit === 'rotL') {
                menuActions.rotateLeft(rail);
                // 閉じない → 連続回転可能
            } else if (hit === 'rotR') {
                menuActions.rotateRight(rail);
                // 閉じない → 連続回転可能
            } else if (hit === 'del') {
                menuActions.delete(rail);
                closeFsMenu();        // 削除後は閉じる
            } else if (hit === 'copy') {
                menuActions.duplicate(rail);
                closeFsMenu();        // 複製後は閉じる
            }
        }
        return;
    }

    // 通常モード
    // LastEndpointが複線レールの端点なら複線レールを追加
    const _ep = getLastEndpoint();
    const _rail = getFsTargetRail();
    const _isDouble = isDoubleEndpoint(_rail, _ep);

    if (hit === 'S') {
        addRailByType(_isDouble ? 'doubleTrack' : 'straight');
    } else if (hit === 'L') {
        addRailByType(_isDouble ? 'doubleCurve' : 'curve', { direction: 'left' });
    } else if (hit === 'R') {
        addRailByType(_isDouble ? 'doubleCurve' : 'curve', { direction: 'right' });
    } else if (hit === 'M') {
        // ≡メニューは表示階のレールだけを対象にする。追加原点が
        // 表示階外のレールにある場合はメニューを開かない。
        if (_rail && isRailSelectableInCurrentLayer(_rail)) {
            fsMenuTargetRail = _rail;
            selectedShape = _rail;
            fsMenuOpen = true;
        }
        drawAll();
    }
}

