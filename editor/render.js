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
// 表示階の基準zから+0.75までのレールを通常表示、
// 下の階層は半透明、上の階層は非表示とする。
// 坂レール等、端点zが異なるレールは端点z範囲で判定し、
// 表示範囲と重なれば通常表示（境界端点には多階層アイコン）。
// ========================================
const LAYER_DISPLAY_SPAN = 0.75;
const LAYER_DIM_ALPHA = 0.25;

// z範囲と表示階（基準z）から表示区分を返す: 'normal' | 'dim' | 'hidden'
function layerVisibilityForZRange(zMin, zMax, layer) {
    if (layer === -1) return 'normal'; // 全階表示
    if (zMax < layer) return 'dim';    // 下の階層
    if (zMin > layer + LAYER_DISPLAY_SPAN) return 'hidden'; // 上の階層
    return 'normal';
}

// レールの端点z範囲
function getRailZRange(rail) {
    const eps = rail.getEndpointsZ();
    let zMin = rail.z, zMax = rail.z;
    eps.forEach(ep => {
        if (ep.z < zMin) zMin = ep.z;
        if (ep.z > zMax) zMax = ep.z;
    });
    return { zMin, zMax };
}

function getRailLayerVisibility(rail, layer = activeLayer) {
    const { zMin, zMax } = getRailZRange(rail);
    return layerVisibilityForZRange(zMin, zMax, layer);
}

// 多階層アイコン: 表示範囲の境界を越える端点に、繋がる先の階を示す
function drawMultiLayerIcons(rail) {
    if (activeLayer === -1) return;
    rail.getEndpointsZ().forEach(ep => {
        let dir = null;
        if (ep.z > activeLayer + LAYER_DISPLAY_SPAN) dir = 'up';
        else if (ep.z < activeLayer) dir = 'down';
        if (!dir) return;
        const floor = Math.floor(ep.z) + 1; // 地上z=0が1階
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
// 簡易アイソメトリック投影（斜投影・回転なし）
// 平面座標はそのまま、高さz（層単位）の分だけ
// 一定ベクトル (PROJ_DX_PER_LAYER, PROJ_DY_PER_LAYER) ずらす。
// projection3D がOFFのときは恒等変換。
// ========================================
function projectPoint(x, y, z) {
    if (!projection3D || !z) return { x, y };
    return { x: x + z * PROJ_DX_PER_LAYER, y: y + z * PROJ_DY_PER_LAYER };
}

function isSlopeRail(rail) {
    return rail.railType === 'slopeStr' || rail.railType === 'slopeCurve';
}

// 中心線抽出（derived層への布石）
// 直線系・曲線系レールの中心線ポリライン [{x, y, z}, ...] を返す。
// zは両端点zの線形補間（坂曲線では角度比例と等価）。
// 対象外のレール（複合レール等）は null を返す。
function getCenterline(rail, segments) {
    const eps = rail.getEndpointsZ();
    if (eps.length < 2) return null;
    const z0 = eps[0].z, z1 = eps[1].z;
    const angleRad = rail.angle * Math.PI / 180;
    const cos = Math.cos(angleRad), sin = Math.sin(angleRad);
    const toWorld = (lx, ly, t) => ({
        x: rail.x + lx * cos - ly * sin,
        y: rail.y + lx * sin + ly * cos,
        z: z0 + (z1 - z0) * t
    });
    if (rail instanceof Curve) { // SlopeCurveRail を含む
        const n = segments || Math.max(4, Math.round(rail.turnAngle / 5));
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
    if (rail instanceof StraightRail) { // SlopeStraightRail を含む
        const n = segments || (isSlopeRail(rail) ? 16 : 1);
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            pts.push(toWorld(0, rail.length * t, t));
        }
        return pts;
    }
    return null;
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

// 坂レールを中心線投影で描く（既存の4層描画に近い見た目）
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

// 橋脚の見た目描画（設置可否判定は対象外）
// 候補位置: z>0 の端点と、中心線が取れるレールの中間点。
// 地上点 (x, y) から投影点まで、投影ベクトル方向に柱を描く。
function drawPiers(rail) {
    if (!projection3D) return;
    const candidates = [];
    rail.getEndpointsZ().forEach(ep => {
        if (ep.z > 0) candidates.push({ x: ep.x, y: ep.y, z: ep.z });
    });
    const pts = getCenterline(rail);
    if (pts && pts.length >= 2) {
        const mid = pts[Math.floor(pts.length / 2)];
        if (mid.z > 0) candidates.push(mid);
    }
    if (candidates.length === 0) return;
    ctx.save();
    candidates.forEach(c => {
        const top = projectPoint(c.x, c.y, c.z);
        // 柱本体
        ctx.strokeStyle = 'rgba(90,90,90,0.85)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(top.x, top.y);
        ctx.stroke();
        // 柱の縁取り
        ctx.strokeStyle = 'rgba(40,40,40,0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(c.x - 3, c.y);
        ctx.lineTo(top.x - 3, top.y);
        ctx.moveTo(c.x + 3, c.y);
        ctx.lineTo(top.x + 3, top.y);
        ctx.stroke();
    });
    ctx.restore();
}

// 1レール分の描画（投影・橋脚・多階層アイコン込み）
// 呼び出し側で階層表示の可否・alphaを設定済みであること
function drawRailWithProjection(rail, detailed) {
    if (projection3D) drawPiers(rail);
    if (projection3D && isSlopeRail(rail)) {
        drawSlopeRailProjected(rail);
        if (detailed) drawRailEndpoints(rail, true);
    } else {
        ctx.save();
        if (projection3D && rail.z !== 0) {
            ctx.translate(rail.z * PROJ_DX_PER_LAYER, rail.z * PROJ_DY_PER_LAYER);
        }
        rail.draw();
        if (detailed) drawRailEndpoints(rail);
        ctx.restore();
    }
}

function drawAll() {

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
	if (usePerformanceMode) {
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

	// レールとジョイントの描画
	// 描画順: 端点z範囲の下限が低い順（高架が地上レールの上に重なる）
	const sortedRails = [...rails].sort((a, b) => {
		const ra = getRailZRange(a), rb = getRailZRange(b);
		return (ra.zMin - rb.zMin) || (ra.zMax - rb.zMax);
	});
	if (useDetailedEndpoints) {
		// 詳細モード: レール描画直後にそのジョイントを描画
		sortedRails.forEach(rail => {
            if (!rail.skipDraw) {
            const visibility = getRailLayerVisibility(rail);
            if (visibility === 'hidden') return; // 上の階層は表示しない
            ctx.save();
            ctx.globalAlpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
            drawRailWithProjection(rail, true);
            if (visibility === 'normal') drawMultiLayerIcons(rail);
            ctx.restore();
            }
        });
	} else {
		// シンプルモード: 端点は最後にまとめて描画
		sortedRails.forEach(rail => {
			if (!rail.skipDraw) {  // 画面外はスキップ
            const visibility = getRailLayerVisibility(rail);
            if (visibility === 'hidden') return; // 上の階層は表示しない
            ctx.save();
            ctx.globalAlpha = visibility === 'dim' ? LAYER_DIM_ALPHA : 1.0;
            drawRailWithProjection(rail, false);
            if (visibility === 'normal') drawMultiLayerIcons(rail);
            ctx.restore();
			}
		});
		drawSimpleEndpoints();
	}
	
	// 設定を復元
	useDetailedEndpoints = originalDetailedEndpoints;

	// 選択された端点を赤丸で強調表示
	if (selectedEndpoint) {
		ctx.strokeStyle = 'red';
		ctx.lineWidth = 3;
		ctx.beginPath();
		const sep = projectPoint(selectedEndpoint.x, selectedEndpoint.y, selectedEndpoint.z || 0);
		ctx.arc(sep.x, sep.y, 8, 0, Math.PI * 2);
		ctx.stroke();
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

        // 放射状メニュー描画（全画面モード時はS/R/L矢印も）
         if (fsMenuOpen || (isFullscreen && fsSrlVisible && rails.length > 0)) {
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
        if (!rail) { fsMenuOpen = false; ctx.restore(); return; }
        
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
        if (!rail) return 'outside';
        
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
        fsMenuOpen = true;
        drawAll();
    }
}

