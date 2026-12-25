// レールを追加する関数
function addRail(type) {
    const lastEndpoint = getLastEndpoint();
    if (!lastEndpoint) return;

    if (type === 'S' || type ==='s') {
        const id = `S${nextRailIdSerial++}`;
        const rect = new StraightRail(lastEndpoint.x, lastEndpoint.y, id);
        addRailCommon(rect, lastEndpoint);
    } else if (type === 'R'|| type ==='r') {
        const id = `R${nextRailIdSerial++}`;
        const curve = new Curve(lastEndpoint.x, lastEndpoint.y, id, 'right');
        curve.angle = (lastEndpoint.angle + 360) % 360;
        addRailCommon(curve, lastEndpoint, { setAngle: false });
    } else if (type === 'L'|| type ==='l') {
        const id = `L${nextRailIdSerial++}`;
        const curve = new Curve(lastEndpoint.x, lastEndpoint.y, id, 'left');
        addRailCommon(curve, lastEndpoint);
    }
}

// ========================
// レール追加ヘルパー関数群（フェーズ1: 直線・曲線のみ）
// ========================

// ID生成ヘルパー
function generateRailId(railType) {
    const prefixes = {
        // 基本レール
        'straight': 'R',
        'halfStraight': 'H',
        'doubleStraight': 'D',
        'curve': 'C',
        
        // 特殊直線・曲線
        'outerCurve': 'OC',
        'doubleLengthCurve': 'DLC',
        'slide': 'Sl',
        
        // ポイントレール
        'turnout': 'T',
        'figure8': 'F',
        'crossPoint': 'CP',
        'uturn': 'UT',
        'r13': 'R13',
        'r22': 'R22',
        'r15': 'R15',
        'r17': 'R17',
        'r30': 'R30',
        
        // 複線レール
        'doubleTrack': 'DT',
        'doubleCurve': 'DC',
        'doubleCrossover': 'DTCR',
        'doubleTurnout': 'DTT',
        
        // 1/4・1/6レール
        'quarter': 'Q',
        'quarterV': 'QV',
        'quarterC': 'QC',
        'joint': 'J',
        'stationJ28': 'F28_',
        'stationAutoTransfer': 'FA_',
        'bridgeJ04Single': 'F04_',
        'bridgeJ04Double': 'F04D_'
    };
    const prefix = prefixes[railType] || 'R';
    return `${prefix}${nextRailIdSerial++}`;
}

// レールタイプから長さを取得
function getLengthFromRailType(railType) {
    switch(railType) {
        case 'straight': return RAIL_LENGTH;
        case 'halfStraight': return RAIL_LENGTH * 0.5;
        case 'doubleStraight': return RAIL_LENGTH * 2;
        case 'quarter':
        case 'quarterVV':
        case 'quarterCC':
            return RAIL_LENGTH * 0.25;
        case 'sixth':
        case 'sixthVV':
        case 'sixthCC':
            return RAIL_LENGTH / 6;
        default: return RAIL_LENGTH;
    }
}

// レールタイプから半径を取得
function getRadiusFromRailType(railType) {
    switch(railType) {
        case 'curve':
        case 'doubleLengthCurve':
            return RAIL_LENGTH;
        case 'outerCurve':
            return RAIL_LENGTH + D_TRACK_WIDTH;
        default:
            return RAIL_LENGTH;
    }
}

// レールタイプから角度を取得
function getAngleFromRailType(railType) {
    return railType === 'doubleLengthCurve' ? 90 : 45;
}

// 統一レール追加関数
function addRailByType(railType, options = {}) {
    const historyBeforeMarker = (typeof historyCaptureMarker === 'function')
        ? historyCaptureMarker() : null;
    // レール追加時は選択端点をクリア
    selectedEndpoint = null;
    
    // 座標指定モード（options.x, options.y, options.angleが指定されている場合）
    const isPositionMode = options.x !== undefined && options.y !== undefined && options.angle !== undefined;
    
    let lastEndpoint;
    if (isPositionMode) {
        // 座標指定モード: 指定された座標・角度を使用
        lastEndpoint = {
            x: options.x,
            y: options.y,
            angle: options.angle,
            type: 'convex',
            placeFromEnd: false
        };
        //console.log('addRailByType (座標指定モード):', { x: options.x, y: options.y, angle: options.angle, railType });
    } else {
        // 通常モード: 最後の端点から配置
        lastEndpoint = getLastEndpoint();
        if (!lastEndpoint) return;
    }
    
    const id = generateRailId(railType);
    let rail = null;
    
    switch(railType) {
        // ===== 基本直線（統合） =====
        case 'straight':
        case 'halfStraight':
        case 'doubleStraight':
        case 'quarter':
        case 'quarterVV':
        case 'quarterCC':
        case 'sixth':
        case 'sixthVV':
        case 'sixthCC':
            const length = options.length || getLengthFromRailType(railType);
            rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, length, options);
            
            // 色の設定（options.railTypeを優先）
            const actualRailType = options.railType || railType;
            if (actualRailType === 'quarter' || actualRailType === 'quarterVV' || actualRailType === 'quarterCC') {
                rail.color = COLORS.QUARTER.base;
            } else if (actualRailType === 'halfStraight') {
                rail.color = COLORS.HALF_STRAIGHT.base;
            } else if (actualRailType === 'doubleStraight') {
                rail.color = COLORS.DOUBLE_STRAIGHT.base;
            }
            break;
            
        // ===== 基本曲線（統合） =====
        case 'curve':
        case 'outerCurve':
        case 'doubleLengthCurve':
            const direction = options.direction || 'right';
            const radius = options.radius || getRadiusFromRailType(railType);
            const turnAngle = options.turnAngle || getAngleFromRailType(railType);
            rail = new Curve(lastEndpoint.x, lastEndpoint.y, id, direction, radius, turnAngle);
            
            // 色の設定（options.railTypeを優先）
            const actualCurveType = options.railType || railType;
            if (actualCurveType === 'outerCurve') {
                rail.color = COLORS.OUTER_CURVE.base;
            } else if (actualCurveType === 'doubleLengthCurve') {
                rail.color = COLORS.DOUBLE_CURVE.base;
            }
            break;
            
        // ===== フラグ(メモ/境界) =====
        case 'flag':
            rail = new FlagRail(lastEndpoint.x, lastEndpoint.y, id, options);
            break;

        // ===== 凹凹接続アダプター =====
        case 'concavejoint':
            rail = new ConcaveJointRail(lastEndpoint.x, lastEndpoint.y, id, options);
            break;

        // ===== スロープ =====    
        case 'slopeStr': {
            // ボタン指定は進行方向基準の上り／下り。凹端点へ接続する
            // 場合は接続端が終点側になり表裏の意味が反転するため、
            // 凹凸に合わせて reversed を自動決定する。
            // 座標指定・ショートカット等の reversed 指定は従来どおり。
            const slopeOptions = { ...options };
            if (!isPositionMode && options.slopeDirection) {
                slopeOptions.reversed =
                    (options.slopeDirection === 'down') !== !!lastEndpoint.placeFromEnd;
            }
            rail = new SlopeStraightRail(lastEndpoint.x, lastEndpoint.y, id, slopeOptions);
            break;
        }

        case 'slopeCurve': {
            // ボタン指定は進行方向基準の上り／下り。坂曲線は
            // 凹→凸で見れば左カーブしか存在しないため、左右は
            // 左固定とし、凹凸に合わせてA/Bだけを自動決定する。
            // 凸マーカーから上り=GCB、下り=GCA。凹マーカーから
            // 上り=[1]GCA、下り=[1]GCB（凸入口の逆進行配置）。
            // 凹側へ伸ばす螺旋は進行方向で見ると凸側と逆向きに
            // 曲がるのが実物どおり。
            // 座標指定・ショートカット等のtype指定は従来どおり。
            // 既存データの右カーブ(direction指定)は読込互換のため
            // そのまま保持するが、新規の接続追加では左に固定する。
            const slopeCurveOptions = { ...options };
            let slopeCurveType = options.type || 'B';
            if (!isPositionMode && options.slopeDirection) {
                const up = options.slopeDirection === 'up';
                slopeCurveOptions.direction = 'left';
                slopeCurveType = lastEndpoint.placeFromEnd
                    ? (up ? 'A' : 'B')
                    : (up ? 'B' : 'A');
            }
            rail = new SlopeCurveRail(lastEndpoint.x, lastEndpoint.y, id, slopeCurveType, slopeCurveOptions);
            break;
        }

        // ===== 情景部品（F系列） =====
        case 'stationJ28':
            rail = new StationJ28Rail(lastEndpoint.x, lastEndpoint.y, id, options);
            break;
        case 'stationAutoTransfer':
            rail = new AutoTransferStationRail(lastEndpoint.x, lastEndpoint.y, id, options);
            break;
        case 'bridgeJ04Single':
            rail = new IronBridgeJ04Rail(lastEndpoint.x, lastEndpoint.y, id,
                { ...options, doubleTrack: false });
            break;
        case 'bridgeJ04Double':
            rail = new IronBridgeJ04Rail(lastEndpoint.x, lastEndpoint.y, id,
                { ...options, doubleTrack: true });
            break;

        case 'slide':
            const slideOffset = options.reversed ? -D_TRACK_WIDTH : D_TRACK_WIDTH;
            rail = new Slide(lastEndpoint.x, lastEndpoint.y, id, slideOffset);
            break;
            
        // ===== ターンアウト =====
        case 'turnout':
            const turnoutDir = options.direction || 'left';
            const turnoutType = options.type || 'R';
            rail = new TurnoutRail(lastEndpoint.x, lastEndpoint.y, id, turnoutType, turnoutDir);
            break;
            
        // ===== 8の字ポイント =====
        case 'figure8':
            const f8Type = options.type || 'R';
            const f8Direction = options.direction || 'left';
            rail = new Figure8PointRail(lastEndpoint.x, lastEndpoint.y, id, f8Type, f8Direction);
            break;
            
        // ===== 十字ポイント =====
        case 'crossPoint':
			const CPReversed = options.reversed || false;
            rail = new CrossPointRail(lastEndpoint.x, lastEndpoint.y, id,CPReversed);
            break;
            
        // ===== Uターンレール =====
        case 'uturn':
            const uturnType = options.type || 'U';
            rail = new UTurnRail(lastEndpoint.x, lastEndpoint.y, id, uturnType);
            break;
            
        // ===== R13ポイント =====
        case 'r13':
            const r13Type = options.type || 'A';
            const r13Dir = options.direction || 'right';
			console.log(options);
            rail = new R13PointRail(lastEndpoint.x, lastEndpoint.y, id, r13Type, r13Dir);
            break;

        // ===== R17ポイント =====
        case 'r17':
            const r17Type = options.type || 'A';
            const r17Dir = options.direction || 'right';
            rail = new R17ThreewayRail(lastEndpoint.x, lastEndpoint.y, id, r17Type, r17Dir);
            break;
            
        // ===== R22 Y字ポイント =====
        case 'r22':
            const r22Type = options.type || 'A';
            const r22Reversed = options.reversed || false;
            rail = new R22YPointRail(lastEndpoint.x, lastEndpoint.y, id, r22Type, r22Reversed);
            break;
            
        // ===== R15ワイドポイント =====
        case 'r15':
            const r15Type = options.type || 'A';
            const r15Reversed = options.reversed || false;
            rail = new R15WidePointRail(lastEndpoint.x, lastEndpoint.y, id, r15Type, r15Reversed);
            break;
            
        // ===== R30三角ポイント =====
        case 'r30':
            const r30Reversed = options.reversed || false;
            rail = new R30TrianglePointRail(lastEndpoint.x, lastEndpoint.y, id, r30Reversed);
            break;
            
        // ===== 複線直線 =====
        case 'doubleTrack':
            rail = new DoubleTrackRail(lastEndpoint.x, lastEndpoint.y, id);
            break;
            
        // ===== 複線曲線 =====
        case 'doubleCurve':
            const dcDir = options.direction || 'right';
            rail = new DoubleCurveRail(lastEndpoint.x, lastEndpoint.y, id, dcDir);
            break;
            
        // ===== 複線渡り =====
        case 'doubleCrossover':
            const dcReversed = options.reversed || false;
            rail = new DoubleTrackCrossoverRail(lastEndpoint.x, lastEndpoint.y, id, dcReversed);
            break;
            
        // ===== 複線ターンアウト =====
        case 'doubleTurnout':
            const dtDir = options.direction || 'right';
            const dtReversed = options.reversed || false;
            rail = new DoubleTrackTurnoutRail(lastEndpoint.x, lastEndpoint.y, id, dtDir, dtReversed);
            break;
            
        // ===== 1/4レール =====
        case 'quarter':
        case 'quarterStraight':
            rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25);
            rail.color = 'skyblue';
            break;
        case 'quarterV':
        case 'quarterConvex':
            if (isPositionMode) {
                // 座標指定モード: 凸凸を作成
                rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25,
                    { startType: 'convex', endType: 'convex' });
                rail.railType = 'QuarterVV';
            } else if (lastEndpoint.placeFromEnd) {
                rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25,
                    { startType: 'convex', endType: 'convex' });
                rail.railType = 'QuarterVV';
            } else {
                rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25,
                    { startType: 'concave', endType: 'convex' });
            }
            rail.color = 'skyblue';
            break;
            
        case 'quarterC':
        case 'quarterConcave':
            if (isPositionMode) {
                // 座標指定モード: 凹凹を作成
                rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25,
                    { startType: 'concave', endType: 'concave' });
                rail.railType = 'QuarterCC';
            } else if (lastEndpoint.placeFromEnd) {
                rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25,
                    { startType: 'concave', endType: 'convex' });
            } else {
                rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH * 0.25,
                    { startType: 'concave', endType: 'concave' });
                rail.railType = 'QuarterCC';
            }
            rail.color = 'skyblue';
            break;
            
        // ===== 1/6ジョイント =====
        case 'joint':
        case 'jointConvex':
        case 'jointConcave':
            if (isPositionMode) {
                // 座標指定モード: railTypeに応じて凸凸または凹凹を作成
                const isConvex = (railType === 'jointConvex' || railType === 'joint');
                if (isConvex) {
                    rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH / 6,
                        { startType: 'convex', endType: 'convex' });
                    rail.railType = 'SixthVV';
                } else {
                    rail = new StraightRail(lastEndpoint.x, lastEndpoint.y, id, RAIL_LENGTH / 6,
                        { startType: 'concave', endType: 'concave' });
                    rail.railType = 'SixthCC';
                }
                rail.color = 'lightgray';
                break;
            } else {
                return addJointRail(lastEndpoint.placeFromEnd);
            }
            
        default:
            console.error('Unknown rail type:', railType);
            return;
    }
    
    if (rail) {
        // ポイントレール系は_syncを呼ぶ
        if (typeof rail._sync === 'function') {
            rail._sync();
        }
        
        if (isPositionMode) {
            // 座標指定モード: 直接角度を設定
            rail.angle = options.angle;
            rail.z = options.z ?? 0;
            // 保存データにz<0が含まれていても地下には置かず、
            // 最低点が地上（z=0）に来るよう持ち上げて読み込む。
            rail.clampAboveGround();

            if (rail._dirty !== undefined) rail._dirty = true;
            
            // _syncをもう一度呼ぶ（角度変更後）
            if (typeof rail._sync === 'function') {
                rail._sync();
            }
            
            rails.push(rail);
            
            // railProgressionを更新
            updateProgressionAfterAdd(rail, false);
            
            // 凹進行フラグ
            if (options.isReversed) {
                railProgression.isReversed = true;
                railProgression.endpointIndex = 0;
            }
            
            // 配置履歴に記録
            railPlacementHistory.push({ 
                id: rail.id, 
                connectedFrom: null, 
                isReversed: options.isReversed || false
            });
            
            // selectedEndpointを更新
            const endpoints = rail.getEndpoints();
            for (let ep of endpoints) {
                if (ep.type === 'convex') {
                    selectedEndpoint = { ...ep, placeFromEnd: false };
                    break;
                }
            }
            
            if (typeof historyRecordAdd === 'function') {
                historyRecordAdd(rail, historyBeforeMarker);
            }
            drawAll();
            console.log('addRailByType (座標指定) 完了:', rail.id);
        } else {
            // 通常モード
            addRailCommon(rail, lastEndpoint);
        }
    } else {
        if (isPositionMode) {
            console.error('addRailByType: レール生成失敗:', railType, options);
        }
    }
}

function addJointRail(isConcaveProgression) {
    const lastEndpoint = getLastEndpoint();
    if (!lastEndpoint) return;
    
    if (isConcaveProgression) {
        // 凹進行時 → 1/6凸凸
        const id = `JVV${nextRailIdSerial++}`;
        const rect = new StraightRail(
            lastEndpoint.x, lastEndpoint.y, id, 
            RAIL_LENGTH / 6,
            { startType: 'convex', endType: 'convex' }
        );
        rect.color = 'lightgray';
        rect.railType = 'SixthVV';
        addRailCommon(rect, lastEndpoint);
    } else {
        // 凸進行時 → 1/6凹凹
        const id = `JCC${nextRailIdSerial++}`;
        const rect = new StraightRail(
            lastEndpoint.x, lastEndpoint.y, id, 
            RAIL_LENGTH / 6,
            { startType: 'concave', endType: 'concave' }
        );
        rect.color = 'lightgray';
        rect.railType = 'SixthCC';
        addRailCommon(rect, lastEndpoint);
    }
}
// 縮尺リセット　イベントリスナー
document.getElementById('canvasreset').addEventListener('click', () => {
 scale = 1.0;  // 初期スケールに戻す

     canvasOffsetX = canvW/2;
     canvasOffsetY = canvH/2;

drawAll();

});

// 描画軽減モードトグル
document.getElementById('performanceToggle').addEventListener('click', function() {
    usePerformanceMode = !usePerformanceMode;
    this.textContent = usePerformanceMode ? '軽減: ON' : '軽減: OFF';
    this.style.background = usePerformanceMode ? '#ccffcc' : '#ffcccc';
    console.log('Performance mode:', usePerformanceMode ? 'ON' : 'OFF');
    drawAll();
});

// リセット　イベントリスナー 3d描画のリセットもここで行う
document.getElementById('allclear').addEventListener('click', () => {
    const historyToken = (typeof historyBeginSnapshot === 'function')
        ? historyBeginSnapshot() : null;
    scale = 1.0;
    canvasOffsetX = canvW/2;
    canvasOffsetY = canvH/2;
    rails.length = 0;
    railPlacementHistory = [];
    railProgression.rail = null;
    railProgression.endpointIndex = 1;
    railProgression.isReversed = false;
    LastselectedShape = null;
    selectedShape = null;
    selectedEndpoint = null;
    if (typeof closeFsMenu === 'function') closeFsMenu();
    activeLayer = -1;        // 階層表示もリセット
    lastSingleLayer = -1;    // 階への復帰記憶も破棄
    updateLayerUI();
    if (typeof historyCommitSnapshot === 'function') {
        historyCommitSnapshot(historyToken);
    }
    drawAll();
});

// ズームボタン
function zoomCanvas(dir) {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;   // CSS座標の中心
    const cy = rect.height / 2;
    const worldBefore = screenToWorld(cx, cy);
    scale *= dir > 0 ? scaleFactor : 1 / scaleFactor;
    const worldAfter = screenToWorld(cx, cy);
    canvasOffsetX += (worldAfter.x - worldBefore.x) * scale;
    canvasOffsetY += (worldAfter.y - worldBefore.y) * scale;
    drawAll();
}
document.getElementById('zoom-in').addEventListener('click', () => zoomCanvas(1));
document.getElementById('zoom-out').addEventListener('click', () => zoomCanvas(-1));

// まとめ移動 ON/OFF 共通更新関数
function updateGroupMoveUI() {
    const btn = document.getElementById('groupMoveToggle');
    btn.textContent = `まとめ移動: ${groupMoveEnabled ? 'ON' : 'OFF'}`;
    btn.style.background = groupMoveEnabled ? '#cfc' : '#fff';
    const link = document.getElementById('fs-link');
    const scissors = document.getElementById('fs-scissors');
    if (link && scissors) {
        link.style.opacity = groupMoveEnabled ? '1' : '0.3';
        link.style.filter = groupMoveEnabled ? 'none' : 'grayscale(1)';
        scissors.style.opacity = groupMoveEnabled ? '0.3' : '1';
        scissors.style.filter = groupMoveEnabled ? 'grayscale(1)' : 'none';
    }
}


