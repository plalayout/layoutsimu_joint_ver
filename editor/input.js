// ==========================================
// タッチメニュー修正コード（v50）
// ==========================================
//
// mouseイベント、touchイベントを統一してpointerイベントで処理する方式に全面移行
// ==========================================

function closeAllMenus() {
    document.querySelectorAll('.context-menu').forEach(menu => {
        menu.style.display = 'none';
    });
}

// ポインター入力統一: 右クリック/長押しでメニュー表示
let longPressTimer = null;
let longPressState = {
    pointerId: null,
    pointerType: null,
    startClientX: 0,
    startClientY: 0,
    targetShape: null
};

function pickRailAtScreenPoint(screenX, screenY) {
    const world = screenToWorld(screenX, screenY);
    const checkRails = usePerformanceMode
        ? rails.filter(r => !r.skipDraw)
        : rails;

    let hitRail = null;
    checkRails.forEach(rect => {
        // 単階表示では表示階のレールだけを拾う。上下同位置でも
        // dim/hidden側に上書きされない。
        if (!isRailSelectableInCurrentLayer(rect)) return;
        if (rect.contains(world.x, world.y)) {
            hitRail = rect;
        }
    });
    return hitRail;
}

function resetLongPressState() {
    if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
    }
    longPressState.pointerId = null;
    longPressState.pointerType = null;
    longPressState.startClientX = 0;
    longPressState.startClientY = 0;
    longPressState.targetShape = null;
}

function openRailContextMenu(targetRail) {
    if (!targetRail || !isRailSelectableInCurrentLayer(targetRail)) return;
    selectedShape = targetRail;
    fsMenuTargetRail = targetRail;
    fsMenuOpen = true;
    drawAll();
}

canvas.addEventListener('pointerdown',handlePointerdown);

function handlePointerdown(e) {
    // touch/pen のみ activePointers に登録
    if (e.pointerType !== 'mouse') {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    // 2本指ピンチ開始
    if (activePointers.size === 2 && e.pointerType !== 'mouse') {
        const [p1, p2] = [...activePointers.values()];
        lastTouchDistance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const rect = canvas.getBoundingClientRect();
        lastPinchCenterX = (p1.x + p2.x) / 2 - rect.left;
        lastPinchCenterY = (p1.y + p2.y) / 2 - rect.top;
        isPanning = false;
        dragging = null;
        return;
    }

    if (!e.isPrimary) return;

    // アイソメ閲覧モード: 編集はせず、ドラッグはパンとして扱う
    if (projection3D) {
        if ((e.pointerType === 'mouse' && e.button === 0) ||
            e.pointerType === 'touch' || e.pointerType === 'pen') {
            const rect = canvas.getBoundingClientRect();
            isPanning = true;
            dragging = null;
            draggingGroup = null;
            startX = e.clientX - rect.left;
            startY = e.clientY - rect.top;
            touchStartPos = { x: startX, y: startY };
        }
        return;
    }

    longPressState.pointerId = e.pointerId;
    longPressState.pointerType = e.pointerType;
    longPressState.startClientX = e.clientX;
    longPressState.startClientY = e.clientY;
    longPressState.targetShape = pickRailAtScreenPoint(e.offsetX, e.offsetY);

    if (canvas.setPointerCapture && e.pointerType !== 'mouse') {
        try {
            canvas.setPointerCapture(e.pointerId);
        } catch (_) {}
    }

    if (e.pointerType === 'mouse' && e.button === 0) {
        const rect = canvas.getBoundingClientRect();
        const cssX = e.clientX - rect.left;
        const cssY = e.clientY - rect.top;
        if (!hitTestFsArrows(cssX, cssY)) {
            startDragOrPan(cssX, cssY);
        }
    }
    if (e.pointerType === 'mouse' && e.button === 2) {
        openRailContextMenu(longPressState.targetShape);
        resetLongPressState();
        return;
    }

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        longPressTimer = setTimeout(() => {
            if (dragging || draggingGroup || isPanning) {
                resetLongPressState();
                return;
            }
            openRailContextMenu(longPressState.targetShape);
            resetLongPressState();
        }, 500);

        const rect = canvas.getBoundingClientRect();
        const cssX = e.clientX - rect.left;
        const cssY = e.clientY - rect.top;
        const world = screenToWorld(cssX, cssY);

        const currentTime = Date.now();
        const tapLength = currentTime - lastTouchTime;
        if (tapLength < 300 && tapLength > 0) {
            let flagEdited = false;
            for (const rail of rails) {
                if (rail instanceof ZeroLengthRailBase &&
                        isRailSelectableInCurrentLayer(rail) &&
                        rail.hitTestFlag(cssX, cssY)) {
                    const newLabel = prompt('ラベルを入力:', rail.label);
                    if (newLabel !== null && newLabel !== rail.label) {
                        const historyToken = (typeof historyBeginSnapshot === 'function')
                            ? historyBeginSnapshot() : null;
                        rail.label = newLabel;
                        if (typeof historyCommitSnapshot === 'function') {
                            historyCommitSnapshot(historyToken);
                        }
                        drawAll();
                    }
                    flagEdited = true;
                    break;
                }
            }
            if (!flagEdited) {
                // 表示階で最前面（配列末尾側）の1本だけを削除する。
                // 上下同位置の表示階外レールは対象にしない。
                const target = [...rails].reverse().find(rect =>
                    isRailSelectableInCurrentLayer(rect) &&
                    rect.contains(world.x, world.y));
                if (target) {
                    const historyToken = (typeof historyBeginSnapshot === 'function')
                        ? historyBeginSnapshot() : null;
                    rails.splice(rails.indexOf(target), 1);
                    cleanupAfterRailRemoval(target);
                    if (typeof historyCommitSnapshot === 'function') {
                        historyCommitSnapshot(historyToken);
                    }
                }
                drawAll();
            }
            lastTouchTime = 0;
            return;
        }
        lastTouchTime = currentTime;
        startDragOrPan(cssX, cssY);
    }
}


function startDragOrPan(cssX, cssY) {
    const world = screenToWorld(cssX, cssY);
    touchStartPos = { x: cssX, y: cssY };
    dragging = null;
    draggingGroup = null;
    ghostOffset = null;
    selectedShape = null;

    // 描画軽減: ズームアウト時はレール選定無効
    if (usePerformanceMode && scale < 0.5) {
        isPanning = true;
        startX = cssX;
        startY = cssY;
        return;
    }

    // 描画軽減: 画面内レールのみチェック
    const checkRails = usePerformanceMode
        ? rails.filter(r => !r.skipDraw)
        : rails;

    // 旗レールを優先チェック（表示階のものだけ）
    checkRails.forEach(r => {
        if (r instanceof ZeroLengthRailBase &&
                isRailSelectableInCurrentLayer(r) &&
                r.hitTestFlag(cssX, cssY)) {
            dragging = r;
            selectedShape = r;
            offsetX = world.x - r.x;
            offsetY = world.y - r.y;
        }
    });

    // 通常レール（表示階のものだけ。グループ移動は掴んだレールから
    // 接続グループ全体が動く従来挙動を維持する）
    checkRails.forEach(r => {
        if (!(r instanceof ZeroLengthRailBase) &&
                isRailSelectableInCurrentLayer(r) &&
                r.contains(world.x, world.y)) {
            dragging = r;
            selectedShape = r;
            offsetX = world.x - r.x;
            offsetY = world.y - r.y;
            selectedEndpoint = null;
            if (groupMoveEnabled) {
                draggingGroup = findGroupByGripPosition(r, world.x, world.y);
                if (draggingGroup) {
                    ghostOffset = { dx: 0, dy: 0 };
                    ghostBaseX = world.x - offsetX;
                    ghostBaseY = world.y - offsetY;
                }
            }
        }
    });

    if (!dragging) {
        isPanning = true;
        startX = cssX;
        startY = cssY;
    } else if (typeof historyBeginSnapshot === 'function') {
        // ドラッグ1回＝1履歴。動かさず離した場合は確定時に破棄される
        dragHistoryToken = historyBeginSnapshot();
    }
}

canvas.addEventListener('pointermove', handlePointermove);

function handlePointermove(e) {
    if (e.pointerType !== 'mouse') {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    //console.log('move size:', activePointers.size, 'primary:', e.isPrimary, 'type:', e.pointerType);
    // 2本指ピンチ処理（touch/pen のみ）
    if (activePointers.size === 2 && e.pointerType !== 'mouse') {
        const [p1, p2] = [...activePointers.values()];
        const currentDistance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (lastTouchDistance > 0) {
            const rect = canvas.getBoundingClientRect();
            const pinchCenterX = (p1.x + p2.x) / 2 - rect.left;
            const pinchCenterY = (p1.y + p2.y) / 2 - rect.top;
            const worldBefore = screenToWorld(pinchCenterX, pinchCenterY);
            scale *= currentDistance / lastTouchDistance;
            const worldAfter = screenToWorld(pinchCenterX, pinchCenterY);
            canvasOffsetX += (worldAfter.x - worldBefore.x) * scale;
            canvasOffsetY += (worldAfter.y - worldBefore.y) * scale;
            drawAll();
        }
        lastTouchDistance = currentDistance;
        return;
    }

    if (!e.isPrimary) return;

    // longPress キャンセル判定
    if (longPressTimer && e.pointerId === longPressState.pointerId) {
        const movedX = Math.abs(e.clientX - longPressState.startClientX);
        const movedY = Math.abs(e.clientY - longPressState.startClientY);
        if (movedX > 10 || movedY > 10 || dragging || draggingGroup || isPanning) {
            resetLongPressState();
        }
    }

    const rect = canvas.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    const cssY = e.clientY - rect.top;
    processDragOrPan(cssX, cssY);
}

function processDragOrPan(cssX, cssY) {
    if (dragging) {
        const world = screenToWorld(cssX, cssY);
        const newX = world.x - offsetX;
        const newY = world.y - offsetY;

        if (draggingGroup) {
            ghostOffset.dx = newX - ghostBaseX;
            ghostOffset.dy = newY - ghostBaseY;
            drawAllWithGhost();
        } else {
            dragging.x = newX;
            dragging.y = newY;
            if (dragging._dirty !== undefined) dragging._dirty = true;
            drawAll();
        }
    } else if (isPanning) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        const dx = (cssX - startX) * scaleX;
        const dy = (cssY - startY) * scaleY;

        canvasOffsetX += dx;
        canvasOffsetY -= dy;
        startX = cssX;
        startY = cssY;
        drawAll();
    }
}
function handlePointerup(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastTouchDistance = 0;

    if (!e.isPrimary) return;

    // アイソメ閲覧モード: タップ編集・メニューは行わない
    if (projection3D) {
        isPanning = false;
        touchStartPos = null;
        return;
    }

    handlePointerRelease(e);

    const rect = canvas.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    const cssY = e.clientY - rect.top;

    // マウス処理
    if (e.pointerType === 'mouse') {
        if (e.button !== 0) return;
        const wasDragging = !!dragging;
        finishDragOrPan();
        if (!wasDragging) {
            handleTap(cssX, cssY, null);
        }
        return;
    }

    // タッチ・ペン処理
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        // アイコン判定は fsMenuOpen に関わらず常に行う
        const fsHit = hitTestFsArrows(cssX, cssY);
        if (fsHit) {
            handleFsArrowTap(fsHit);
        } else if (!fsMenuOpen && touchStartPos) {
            const distance = Math.hypot(
                cssX - touchStartPos.x,
                cssY - touchStartPos.y
            );
            if (distance < 10) {
                handleTap(cssX, cssY, selectedShape);
            }
        }
        finishDragOrPan();
        touchStartPos = null;
    }
}

function handleTap(cssX, cssY, shape) {
    const fsHit = hitTestFsArrows(cssX, cssY);
    if (fsHit) {
        handleFsArrowTap(fsHit);
        return;
    }

    const world = screenToWorld(cssX, cssY);
    if (selectEndpointForProgression(world.x, world.y)) {
        if (isNeedJointConsole) console.log('Endpoint selected');
        fsSrlVisible = true;  // 端点選択時はSRL表示
        drawAll();
        return;
    }

    if (shape && isRailSelectableInCurrentLayer(shape)) {
        selectedShape = shape;
        fsMenuTargetRail = shape;
        fsMenuOpen = true;
        fsSrlVisible = true;  // メニュー表示時もSRL表示
        drawAll();
    } else {
        // レール外タップ → SRL表示
        fsSrlVisible = false;
        drawAll();
    }
}

function finishDragOrPan() {
    if (dragging) {
        if (draggingGroup) {
            if (ghostOffset) {
                moveGroup(draggingGroup, ghostOffset.dx, ghostOffset.dy);
                ghostOffset = null;
            }
            snapGroupToClosestEndpoint(draggingGroup, dragging);
        } else {
            snapToClosestEndpoint(dragging);
        }
        LastselectedShape = dragging;
        dragging = null;
        draggingGroup = null;
        ghostOffset = null;
        if (typeof historyCommitSnapshot === 'function') {
            historyCommitSnapshot(dragHistoryToken);
        }
        dragHistoryToken = null;
    }
    isPanning = false;
    drawAll();
}

function handlePointerRelease(e) {
    //activePointers.delete(e.pointerId);
    //if (activePointers.size < 2) lastTouchDistance = 0;

    if (longPressState.pointerId !== null && e.pointerId === longPressState.pointerId) {
        if (canvas.releasePointerCapture && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId);
        }
    }
    resetLongPressState();
}

canvas.addEventListener('pointerup', handlePointerup);   // 関数名も変更推奨
canvas.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastTouchDistance = 0;
    if (dragging && typeof historyCommitSnapshot === 'function') {
        historyCommitSnapshot(dragHistoryToken);
        dragHistoryToken = null;
    }
    handlePointerRelease(e);
});
canvas.addEventListener('lostpointercapture', resetLongPressState);

// モバイルのネイティブcontextmenuを抑止（表示ロジックはpointer eventsのみで処理）
canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
});

// メニュー外クリック/タッチで閉じる
document.addEventListener('click', (e) => {
    if (!e.target.closest('.context-menu')) {
        closeAllMenus();
    }
});

document.addEventListener('touchstart', (e) => {
    // メニューの外をタッチした場合のみ閉じる
    if (!e.target.closest('.context-menu')) {
        closeAllMenus();
    }
});

// ==========================================

// ==========================================
// コンテキストメニュー: イベントリスナー設定
// ==========================================

function setupContextMenus() {
    const menus = document.querySelectorAll('.context-menu');
    
    menus.forEach(menu => {
        menu.querySelectorAll('[data-action]').forEach(item => {
            item.addEventListener('click', (e) => {
                const action = e.target.dataset.action;
                const handler = menuActions[action];
                
                if (handler && selectedShape &&
                        isRailSelectableInCurrentLayer(selectedShape)) {
                    handler(selectedShape);
                    closeAllMenus();
                } else {
                    clearSelectionOutsideCurrentLayer();
                    closeAllMenus();
                }
            });
        });
    });
}

// 最後に置いたレールの端点を取得する関数
// 最後に配置したレールの端点を取得する関数
// レール追加の進行方向を管理
let railProgression = {
    rail: null,           // 最後に選択されたレール
    endpointIndex: 1,     // 使用する端点のインデックス（デフォルト1=第2端点）
    isReversed: false     // 逆方向フラグ（凹進行か凸進行か）
};

// 端点をクリック/タップして進行方向を変更
function selectEndpointForProgression(x, y) {
    let closestEndpoint = null;
    let closestDistance = Infinity;
    let closestRail = null;
    let closestIndex = -1;
    let closestVisibilityRank = Infinity;
    
    rails.forEach(rail => {
        // 非表示（上の階に所属）のレールの端点は設置マーカーに選ばない。
        // dim（下の階に所属だが見えている坂レール等）は選べる。
        // ただし上下同位置など距離がほぼ同じ場合は表示階（normal）を優先する。
        const visibility = (typeof getRailLayerVisibility === 'function')
            ? getRailLayerVisibility(rail) : 'normal';
        if (visibility === 'hidden') return;
        const visibilityRank = visibility === 'normal' ? 0 : 1;
        const endpoints = rail.getEndpoints();
        endpoints.forEach((ep, index) => {
            const dx = x - ep.x;
            const dy = y - ep.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            const isCloser = distance < closestDistance - 0.001;
            const isTieButDisplayed = Math.abs(distance - closestDistance) <= 0.001 &&
                visibilityRank < closestVisibilityRank;
            if ((isCloser || isTieButDisplayed) && distance < 15) { // 15px以内
                closestDistance = distance;
                closestVisibilityRank = visibilityRank;
                closestEndpoint = ep;
                closestRail = rail;
                closestIndex = index;
            }
        });
    });
    
    if (closestEndpoint) {
        railProgression.rail = closestRail;
        railProgression.endpointIndex = closestIndex;
        
        // 端点タイプから進行方向を判定
        const getEndpointType = (ep) => {
            if (ep.type) return ep.type;
            const lastChar = ep.id.slice(-1);
            const num = parseInt(lastChar);
            if (!isNaN(num)) {
                return num % 2 === 1 ? 'concave' : 'convex';
            }
            return null;
        };
        
        const epType = getEndpointType(closestEndpoint);
        railProgression.isReversed = (epType === 'concave'); // 凹なら逆方向
        
        if (isNeedJointConsole) console.log('Selected endpoint:', closestEndpoint.id, 'type:', epType, 'reversed:', railProgression.isReversed);
        
        // 選択端点を保存（次の操作まで表示し続ける）
        selectedEndpoint = closestEndpoint;
        drawAll();
        
        return true;
    }
    
    return false;
}

// 削除・読込・undo/redoなどで進行状態が消えたレールを指していたら、
// 残っているレール（直前選択、なければ最後の1本）の通常進行へ戻す。
// 追加原点マーカーと実際の次追加位置を一致させるための正規化。
function normalizePlacementProgression() {
    if (railProgression.rail && !rails.includes(railProgression.rail)) {
        railProgression.rail = null;
        railProgression.endpointIndex = 1;
        railProgression.isReversed = false;
    }
    if (LastselectedShape && !rails.includes(LastselectedShape)) {
        LastselectedShape = null;
    }
    if (rails.length === 0) {
        railProgression.rail = null;
        railProgression.endpointIndex = 1;
        railProgression.isReversed = false;
        LastselectedShape = null;
    }
}

// レール削除後に選択・メニュー・進行状態の参照を整える共通処理。
function cleanupAfterRailRemoval(removedRail) {
    if (selectedShape === removedRail) selectedShape = null;
    if (typeof fsMenuTargetRail !== 'undefined' &&
            fsMenuTargetRail === removedRail) {
        fsMenuTargetRail = null;
        if (typeof fsMenuOpen !== 'undefined') fsMenuOpen = false;
    }
    if (railProgression.rail === removedRail) {
        railProgression.rail = null;
        railProgression.endpointIndex = 1;
        railProgression.isReversed = false;
    }
    if (LastselectedShape === removedRail) {
        LastselectedShape = rails.length > 0 ? rails[rails.length - 1] : null;
    }
    normalizePlacementProgression();
    clearSelectionOutsideCurrentLayer();
}

function getLastEndpoint() {
    normalizePlacementProgression();
    if (rails.length === 0) {
        // 最初の1本は、単階層表示ならその階の0/4、全階層表示なら地上に置く
        return {x: 0, y: 0, angle: 0, type: 'convex',
                z: activeLayer >= 0 ? activeLayer : 0};
    }
    
    let targetRail = railProgression.rail || LastselectedShape || rails.slice(-1)[0];
    const endpoints = targetRail.getEndpoints();
    if (!endpoints || endpoints.length === 0) {
        return {x: targetRail.x, y: targetRail.y, angle: targetRail.angle || 0,
                type: 'convex', z: targetRail.z ?? 0, placeFromEnd: false,
                sourceRail: targetRail};
    }
    
    // 指定されたインデックスの端点を取得
    let endpoint = endpoints[railProgression.endpointIndex] || endpoints[endpoints.length - 1];
    
    if (isNeedJointConsole) console.log('getLastEndpoint: rail=', targetRail.id, 'endpointIndex=', railProgression.endpointIndex, 
                'isReversed=', railProgression.isReversed, 'endpoint=', endpoint.id);
    
    // 凹端点を選択した場合（逆方向フラグが立っている）
    if (railProgression.isReversed) {
        // 凹進行では eps[0] (凹) の位置と角度をそのまま使用
        // 新レールの eps[1] (凸) を eps[0] (凹) に接続する
        
        if (isNeedJointConsole) console.log('Reversed (concave selected): endpoint angle=', endpoint.angle, 'placeFromEnd=true');
        
        // 端点情報を返す + placeFromEnd フラグ
        return {
            x: endpoint.x,
            y: endpoint.y,
            angle: endpoint.angle,  // eps[0]の角度をそのまま使用
            id: endpoint.id,
            type: endpoint.type,
            placeFromEnd: true,
            z: endpoint.z ?? targetRail.z ?? 0,
            sourceRail: targetRail
        };
    }
    
    // 通常の場合
    return {
        x: endpoint.x,
        y: endpoint.y,
        angle: endpoint.angle,
        id: endpoint.id,
        type: endpoint.type,
        placeFromEnd: false,
        z: endpoint.z ?? targetRail.z ?? 0,
        sourceRail: targetRail
    };
}

// レール配置位置の調整（凹端点から配置する場合）
function adjustRailPlacement(rail, lastEndpoint) {
    if (!lastEndpoint.placeFromEnd) {
        return; // 通常配置
    }
    
    if (isNeedJointConsole) console.log('=== Adjusting placement for concave connection ===');
    
    // 角度を0-360度に正規化
    const normalizedAngle = ((lastEndpoint.angle % 360) + 360) % 360;
    if (isNeedJointConsole) console.log('Target concave endpoint:', lastEndpoint.id, 'at (', lastEndpoint.x.toFixed(1), ',', lastEndpoint.y.toFixed(1), ') angle=', normalizedAngle);
    
    // Step 1: レールを180度反転
    const reversedAngle = (normalizedAngle + 180) % 360;
    rail.angle = reversedAngle;

    if (rail._dirty !== undefined) rail._dirty = true;
    if (isNeedJointConsole) console.log('Step 1: Reversed rail angle to', reversedAngle, '(concave angle + 180)');
    
    // Step 2: 接続すべき端点を決定
    // ⚠️ 重要: rail.angle設定後にgetEndpoints()を呼ぶ（実際の長さ・角度で端点計算）
    let railEndpoints = rail.getEndpoints();
    let endPoint;
    
    // 【原則】凹進行時は常にeps[1]（ID-2、主要凸端点）を目標に配置
    // 
    // 【例外処理】以下のレールのみ特殊な端点を使用:
    
    // 例外1: ターンアウトL、8の字L、R15A、単複Bは終点3が凹なので、終点2（直線凸）を使用
    const needsEndpoint2 = (
        (rail.constructor.name === 'TurnoutRail' && rail.turnoutType === 'L') ||
        (rail.constructor.name === 'Figure8PointRail' && (rail.pointType === 'L' || rail.pointType === 'L_REV')) ||
        (rail.constructor.name === 'R15WidePointRail' && rail.pointType === 'A') ||
        (rail.constructor.name === 'R13PointRail' && rail.pointType === 'B')
    );
    
    // 例外2: Uターンレールは両端が凹で同じ角度なので、endpoint 1を目標に配置
    const isUTurn = rail.constructor.name === 'UTurnRail';
    
    if (isUTurn) {
        // Uターン: もう一方の凹を使用
        endPoint = railEndpoints[1]; // endpoint 1 (もう一方の凹)
        if (isNeedJointConsole) console.log('Step 2: UTurn - using endpoint 1 (other concave) at (', endPoint.x.toFixed(1), ',', endPoint.y.toFixed(1), ') angle=', endPoint.angle);
    } else if (needsEndpoint2 && railEndpoints.length >= 2) {
        // 特定ポイントレール: 直線凸を使用
        endPoint = railEndpoints[1]; // endpoint 2 (index 1, 直線凸)
        if (isNeedJointConsole) console.log('Step 2: Using endpoint 2 (straight convex) at (', endPoint.x.toFixed(1), ',', endPoint.y.toFixed(1), ') angle=', endPoint.angle);
    } else if (railEndpoints.length >= 2) {
        // 【原則】eps[1]（ID-2、主要凸端点）を使用
        endPoint = railEndpoints[1]; // endpoint 2 (index 1)
        if (isNeedJointConsole) console.log('Step 2: Using endpoint 2 (principle: ID-2) at (', endPoint.x.toFixed(1), ',', endPoint.y.toFixed(1), ') angle=', endPoint.angle);
    } else {
        // 端点が1つしかない場合（通常ありえない）
        endPoint = railEndpoints[0];
        if (isNeedJointConsole) console.log('Step 2: Only one endpoint available at (', endPoint.x.toFixed(1), ',', endPoint.y.toFixed(1), ') angle=', endPoint.angle);
    }
    
    // Step 3: 終点を目標位置（選択された凹端点）に移動
    const dx = lastEndpoint.x - endPoint.x;
    const dy = lastEndpoint.y - endPoint.y;
    rail.x += dx;
    rail.y += dy;
   // console.log('Step 3: Translated by dx=', dx.toFixed(2), 'dy=', dy.toFixed(2));
   // console.log('        New rail position (', rail.x.toFixed(1), ',', rail.y.toFixed(1), ')');
    
    // Step 4: 終点の角度を目標角度に合わせる
    railEndpoints = rail.getEndpoints();
    if (isUTurn) {
        endPoint = railEndpoints[1];
    } else if (needsEndpoint2 && railEndpoints.length >= 2) {
        endPoint = railEndpoints[1];
    } else if (railEndpoints.length >= 2) {
        endPoint = railEndpoints[1];
    } else {
        endPoint = railEndpoints[0];
    }
    
    const targetEndAngle = normalizedAngle;  // 正規化された凹端点の角度
    const currentEndAngle = ((endPoint.angle % 360) + 360) % 360;  // 終点角度も正規化
    
    // 角度差を計算（-180～180の範囲に正規化）
    let angleDiff = targetEndAngle - currentEndAngle;
    while (angleDiff > 180) angleDiff -= 360;
    while (angleDiff < -180) angleDiff += 360;
    
    //console.log('Step 4: Target end angle=', targetEndAngle, 'Current end angle=', currentEndAngle);
    //console.log('        Angle difference=', angleDiff.toFixed(2), 'degrees');
    
    if (Math.abs(angleDiff) > 0.1) {
     //   console.log('        Rotating around (', lastEndpoint.x.toFixed(1), ',', lastEndpoint.y.toFixed(1), ')');
        rotateRailAroundPoint(rail, lastEndpoint.x, lastEndpoint.y, angleDiff);
        
        // 回転後の角度を正規化
        rail.angle = ((rail.angle % 360) + 360) % 360;

        if (rail._dirty !== undefined) rail._dirty = true;
        //console.log('        Rotated. New rail angle=', rail.angle);
    }
    
    // 検証
    const finalEndpoints = rail.getEndpoints();
    let finalEndPoint;
    if (isUTurn) {
        finalEndPoint = finalEndpoints[1];
    } else if (needsEndpoint2 && finalEndpoints.length >= 2) {
        finalEndPoint = finalEndpoints[1];
    } else if (finalEndpoints.length >= 2) {
        finalEndPoint = finalEndpoints[1];
    } else {
        finalEndPoint = finalEndpoints[0];
    }
    const finalDx = lastEndpoint.x - finalEndPoint.x;
    const finalDy = lastEndpoint.y - finalEndPoint.y;
    const finalDistance = Math.sqrt(finalDx * finalDx + finalDy * finalDy);
    
    const finalEndAngle = ((finalEndPoint.angle % 360) + 360) % 360;
    let finalAngleDiff = Math.abs(normalizedAngle - finalEndAngle);
    if (finalAngleDiff > 180) finalAngleDiff = 360 - finalAngleDiff;
    
   // console.log('Verification: Final distance=', finalDistance.toFixed(3), 'px, angle diff=', finalAngleDiff.toFixed(2), 'deg');
   // console.log('=== Adjustment complete ===');
}

// レール追加後の進行方向更新
function updateProgressionAfterAdd(addedRail, wasPlacedFromEnd) {
    LastselectedShape = addedRail;
    railProgression.rail = addedRail;
    
    // レールタイプによって進行方向を自動調整
    const endpoints = addedRail.getEndpoints();
    
    //console.log('updateProgression: rail=', addedRail.id, 'type=', addedRail.constructor.name, 
    //            'railType=', addedRail.railType, 'endpoints=', endpoints.length, 
     //           'wasPlacedFromEnd=', wasPlacedFromEnd);
    
    // 【最優先】ConcaveJointRail(Na): 凸+凸逆向き・長さ0
    // Na追加後は ep0(凸,angle方向) を次の接続点とし、凹進行は停止
    if (addedRail instanceof ConcaveJointRail) {
        railProgression.endpointIndex = 0;
        railProgression.isReversed = false;
        return;
    }

    // 【最優先】FlagRail(N/Nb): 凸+凹同向き・長さ0
    // 追加後は ep1(凹,同angle) を次の接続点として凹進行継続
    if (addedRail instanceof FlagRail) {
        railProgression.endpointIndex = 1;
        railProgression.isReversed = false;
        return;
    }

    // 【最優先】1/4凸凸・1/6凸凸（ジョイント凸凸）: 凹進行を停止
    if (addedRail.railType === 'QuarterVV' ||
        addedRail.railType === 'SixthVV' ||
        (addedRail.endpointTypes && 
         addedRail.endpointTypes.endType === 'convex' &&
         addedRail.endpointTypes.startType === 'convex')) {
        
        if (wasPlacedFromEnd) {
            // 凹から配置された凸凸レール: 起点(凸)が次の接続点、凹進行停止
            railProgression.endpointIndex = 0; // 起点(凸)
            railProgression.isReversed = false; // ❗ 凹進行停止
            //console.log('→ VV rail (from concave): endpoint 0 (start, convex), reversed=false (stop concave progression)');
        } else {
            // 通常配置された凸凸レール: 終点(凸)が次の接続点
            railProgression.endpointIndex = endpoints.length - 1; // 最後の端点(凸)
            railProgression.isReversed = false; // 通常進行
            console.log('→ VV rail: endpoint', endpoints.length - 1, '(end convex), reversed=false');
        }
        return;
    }
    
    // 【最優先】1/4凹凹・1/6凹凹（ジョイント凹凹）: 凹進行を開始/継続
    if (addedRail.railType === 'QuarterCC' ||
        addedRail.railType === 'SixthCC' ||
        (addedRail.endpointTypes && 
         addedRail.endpointTypes.endType === 'concave')) {
        railProgression.endpointIndex = endpoints.length - 1; // 最後の端点(凹)
        railProgression.isReversed = true;  // 凹進行開始/継続
        
        if (wasPlacedFromEnd) {
            console.log('→ CC rail (from concave): endpoint', endpoints.length - 1, '(end concave), reversed=true (continue)');
        } else {
            console.log('→ CC rail: endpoint', endpoints.length - 1, '(end concave), reversed=true (start concave progression)');
        }
        return;
    }
    
    // 凹端点から配置された場合: 配置したレールの起点（凹）が次の接続点
    if (wasPlacedFromEnd) {
        railProgression.endpointIndex = 0;  // 起点（凹）
        railProgression.isReversed = true;  // 凹端点なので逆方向フラグを立てる
        console.log('→ Placed from concave: endpoint 0 (start, concave), reversed=true');
        return;
    }
    
    // ポイントレール: 常にendpoints[1]（ID-2の主要終点）を使用

    // Uターンレール: 両端が凹なので特殊処理
    if (addedRail.constructor.name === 'UTurnRail') {
        if (wasPlacedFromEnd) {
            // 凹から配置された場合: もう一方の凹端点(endpoint 1)を次の起点に
            railProgression.endpointIndex = 1; // endpoint 1 (もう一方の凹)
            railProgression.isReversed = true;  // 引き続き凹端点
            console.log('→ UTurn placed from concave: endpoint 1 (other concave), reversed=true');
        } else {
            // 通常配置（凸から）: endpoint 1から逆方向で続ける
            railProgression.endpointIndex = 1; // endpoint 1 (凹)
            railProgression.isReversed = true;  // 逆方向
            console.log('→ UTurn: endpoint 1, reversed=true');
        }
        return;
    }

    // 【原則】通常レール: endpoint 1（ID-2）を使用
    if (endpoints.length >= 2) {
        railProgression.endpointIndex = 1; // eps[1] (ID-2)
        railProgression.isReversed = false;
        //console.log('→ Normal rail: endpoint 1 (ID-2), reversed=false');
    } else {
        // 端点が1つしかない場合（通常ありえない）
        railProgression.endpointIndex = 0;
        railProgression.isReversed = false;
        console.log('→ Single endpoint: endpoint 0, reversed=false');
    }
}

// 自動追加で進行マーカーが階を越えたら、単階表示をマーカー端点の
// 階へ追随させる。所属階基準だと、1本で1階層上がるニュー坂では
// 上端へ到達しても表示階が移らず、次のレール追加まで遅れるため、
// 追加後の進行マーカー端点zの floor を基準にする（2026-12-22調整）。
// ニュー坂自体は下の階所属なので追随後はdimになるが、進行マーカーと
// 次に追加するレールは到達した階で通常表示される。
// 全階表示では何もしない。表示状態はundo履歴の対象外のまま。
function followLayerDisplayAfterAutoAdd() {
    if (activeLayer < 0) return;
    const markerRail = railProgression.rail;
    if (!markerRail) return;
    const eps = (typeof markerRail.getEndpointsZ === 'function')
        ? markerRail.getEndpointsZ() : markerRail.getEndpoints();
    const markerEp = eps[railProgression.endpointIndex] || eps[eps.length - 1];
    if (!markerEp) return;
    const floorZ = Math.max(0, Math.floor((markerEp.z ?? markerRail.z ?? 0) + 1e-6));
    if (floorZ === activeLayer) return;
    activeLayer = floorZ;
    lastSingleLayer = activeLayer;
    if (typeof clearSelectionOutsideCurrentLayer === 'function') {
        clearSelectionOutsideCurrentLayer();
    }
    if (typeof updateLayerUI === 'function') updateLayerUI();
}

function addRailCommon(rail, lastEndpoint, options = {}) {
    const historyBeforeMarker = (typeof historyCaptureMarker === 'function')
        ? historyCaptureMarker() : null;
    const { setAngle = true } = options;
    if (setAngle) {
        rail.angle = lastEndpoint.angle;
        if (rail._dirty !== undefined) rail._dirty = true;
    }
    adjustRailPlacement(rail, lastEndpoint);
   
    // 自動追加の高さ（2026-12-22修正）
    // 単階表示でも全階表示でも、進行マーカーの端点高さへ正確に
    // 接続して置く。表示階範囲外であることや、マーカーが坂の
    // 上部側／下部側であることを理由に、表示階0/4へ高さを戻さない。
    // ドラッグ接続の階越え規制（§5）とは別で、こちらは進行の継続。
    // 最初の1本だけは getLastEndpoint が単階表示ならその階の0/4、
    // 全階表示なら地上をマーカーとして返す。
    const matchedZ = lastEndpoint.z ?? (railProgression.rail?.z ?? 0);
    const newEps = rail.getEndpoints();
    const connectingEp = lastEndpoint.placeFromEnd ? newEps[1] : newEps[0];
    const localZ = connectingEp?.z ?? rail.z ?? 0;
    const newZ = matchedZ - (localZ - rail.z);
    rail.z = newZ;
    // z<0（地下）へ降りる配置は接続として成立させず、
    // 最低点が地上（z=0）に来る地上配置として置く。
    rail.clampAboveGround();
    
    // 配置前の状態を保存
    const prevRail = railProgression.rail;
    const prevEpsIndex = railProgression.endpointIndex;
    const prevIsReversed = railProgression.isReversed;
    
    rails.push(rail);
    updateProgressionAfterAdd(rail, lastEndpoint.placeFromEnd);
    followLayerDisplayAfterAutoAdd();
    
    // 配置後に履歴に記録（prevの状態を使う）
    railPlacementHistory.push({
        id: rail.id,
        connectedFrom: prevRail ? {
            railId: prevRail.id,
            epsIndex: prevEpsIndex
        } : null,
        isReversed: prevIsReversed
    });

    if (typeof historyRecordAdd === 'function') {
        historyRecordAdd(rail, historyBeforeMarker);
    }
    drawAll();
}

// ==========================================
// イベントリスナー（v37用）
// ==========================================

// ==========================================
// レール追加ボタン — イベントデリゲーション
// data-rail 属性を持つボタンを一括処理
// ==========================================
document.addEventListener('click', e => {
    const btn = e.target.closest('button[data-rail]');
    if (!btn) return;
    const { rail, direction, type, reversed, breakgroup, slopeDirection } = btn.dataset;
    const opts = {};
    if (direction  !== undefined) opts.direction  = direction;
    if (type       !== undefined) opts.type       = type;
    if (reversed   !== undefined) opts.reversed   = (reversed === 'true');
    if (breakgroup !== undefined) opts.breakGroup = (breakgroup === 'true');
    if (slopeDirection !== undefined) opts.slopeDirection = slopeDirection;
    addRailByType(rail, opts);
});

document.getElementById('addQuarterV').addEventListener('click', () => {
    addRailByType('quarterV');
});

document.getElementById('addQuarterC').addEventListener('click', () => {
    addRailByType('quarterC');
});

document.getElementById('addJoint').addEventListener('click', () => {
    addRailByType('joint');
});

// 1/4直線を追加するボタンのイベントリスナー（凹凸）
// 以下のボタンは削除済みだが、将来の使用のためイベントリスナーを残す

