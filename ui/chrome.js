// ========================================
// リサイズ対応
// ========================================
function handleResize() {
    canvH = canvas.height;
    canvW = canvas.width;
    canvasOffsetX = canvW / 2;
    canvasOffsetY = canvH / 2;
    drawAll();
}

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', handleResize);

function zoomIn() {
    scale *= scaleFactor;
    drawAll();
}
function zoomOut() {
    scale /= scaleFactor;
    drawAll();
}




// ==========================================
// 全画面モード
// ==========================================
let isFullscreen = false;

function toggleFullscreen() {
    isFullscreen = !isFullscreen;
    document.body.classList.toggle('fullscreen', isFullscreen);
    document.getElementById('btn-fullscreen').textContent = isFullscreen ? '⊡' : '⛶';
    updateZoomControlsPosition();
    drawAll();
}

function applyFullscreenCanvasSize() {
    // 不使用（CSS方式に変更）
}

document.getElementById('btn-fullscreen').addEventListener('click', toggleFullscreen);
document.getElementById('fs-exit').addEventListener('click', toggleFullscreen);

function showFsSlotPanel(mode) {
    const panel = document.getElementById('fs-slot-panel');
    const label = document.getElementById('fs-slot-label');
    const btns = document.getElementById('fs-slot-btns');

    label.textContent = mode === 'save' ? '💾 スロットを選択' : '📥 スロットを選択';
    btns.innerHTML = '';

    for (let i = 1; i <= 5; i++) {
        const btn = document.createElement('button');
        btn.textContent = i;
        // スロットにデータがあるか表示
        const hasData = !!localStorage.getItem(`plarail_layout_slot${i}`);
        btn.style.background = hasData ? '#cfc' : '#fff';
        btn.title = hasData ? `スロット${i}（保存済み）` : `スロット${i}（空）`;
        btn.addEventListener('click', () => {
            if (mode === 'save') {
                saveToSlot(i);
            } else {
                loadFromSlot(i);
            }
            panel.style.display = 'none';
        });
        btns.appendChild(btn);
    }
    panel.style.display = 'flex';
}

document.getElementById('fs-slot-cancel').addEventListener('click', () => {
    document.getElementById('fs-slot-panel').style.display = 'none';
});

// 既存のハンドラーを置き換え
// fs-save
document.getElementById('fs-save').addEventListener('click', () => showFsSlotPanel('save'));
document.getElementById('fs-load').addEventListener('click', () => showFsSlotPanel('load'));



// 全画面時の保存・戻るボタンは既存機能に接続
/*document.getElementById('fs-save').addEventListener('click', () => {
    // 既存の保存処理を呼び出し（保存ボタンと同じ）
    const saveBtn = document.getElementById('saveSlot1');
    if (saveBtn) saveBtn.click();
});*/
// 全画面時の読み込みボタンは既存機能に接続
//document.getElementById('fs-load').addEventListener('click', loadLayout);

// ========================================
// v50.23: セクション折りたたみ機能
// ========================================
const SECTION_STATE_KEY = 'plarail_section_states_v50';

const DEFAULT_SECTION_STATES = {
    'basic': true,
    'point': false,
    'double': false,
    'doubleturnout': false,
    'r13r22': false,
    'slide': false,
    'bulk': true,
    'save': false
};

function loadSectionStates() {
    try {
        const saved = localStorage.getItem(SECTION_STATE_KEY);
        return saved ? { ...DEFAULT_SECTION_STATES, ...JSON.parse(saved) } : { ...DEFAULT_SECTION_STATES };
    } catch(e) {
        return { ...DEFAULT_SECTION_STATES };
    }
}

function saveSectionStates(states) {
    try {
        localStorage.setItem(SECTION_STATE_KEY, JSON.stringify(states));
    } catch(e) {}
}

function initSectionCollapse() {
    const states = loadSectionStates();

    document.querySelectorAll('.section-title[data-section]').forEach(title => {
        const sectionId = title.dataset.section;
        const content = document.getElementById('section-' + sectionId);
        if (!content) return;

        // 保存済み状態を適用（HTMLのデフォルトより優先）
        const isOpen = states[sectionId] !== false;
        if (!isOpen) {
            title.classList.add('collapsed');
            content.classList.add('collapsed');
        } else {
            title.classList.remove('collapsed');
            content.classList.remove('collapsed');
        }

        title.addEventListener('click', () => {
            const nowCollapsed = title.classList.toggle('collapsed');
            content.classList.toggle('collapsed', nowCollapsed);

            const currentStates = loadSectionStates();
            currentStates[sectionId] = !nowCollapsed;
            saveSectionStates(currentStates);
        });
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSectionCollapse);
} else {
    initSectionCollapse();
}

// ========================================
// v50.23: nearbyRailsCache パフォーマンス最適化
// ========================================
let nearbyRailsCache = [];
let nearbyRailsCacheValid = false;

function updateNearbyRailsCache() {
    if (!usePerformanceMode) {
        nearbyRailsCache = rails;
        nearbyRailsCacheValid = true;
        return;
    }
    const bounds = getTestViewportBounds();
    const snapMarginWorld = 500 / scale;
    nearbyRailsCache = rails.filter(rail => {
        if (!rail.skipDraw) return true;
        const endpoints = rail.getEndpoints();
        return endpoints.some(ep =>
            ep.x >= bounds.minX - snapMarginWorld &&
            ep.x <= bounds.maxX + snapMarginWorld &&
            ep.y >= bounds.minY - snapMarginWorld &&
            ep.y <= bounds.maxY + snapMarginWorld
        );
    });
    nearbyRailsCacheValid = true;
}

// ==========================================
// 全画面モード: 凡例2層パネル
// ==========================================

const FS_LEGEND_CATS = {
    basic: [
        { label: '直線',    color: 'deepskyblue', action: () => addRailByType('straight') },
        { label: '右カーブ', color: 'deepskyblue',        action: () => addRailByType('curve', { direction: 'right' }) },
        { label: '左カーブ', color: 'deepskyblue',        action: () => addRailByType('curve', { direction: 'left' }) },
        { sep: true },
        { label: '1/2',     color: 'deepskyblue', action: () => addRailByType('halfStraight') },
        { label: '倍直線',  color: 'deepskyblue', action: () => addRailByType('doubleStraight') },
        { label: '倍曲右',  color: 'violet',      action: () => addRailByType('doubleLengthCurve', { direction: 'right' }) },
        { label: '倍曲左',  color: 'violet',      action: () => addRailByType('doubleLengthCurve', { direction: 'left' }) },
        { sep: true },
        { label: '1/4(凸)', color: 'deepskyblue', action: () => addRailByType('quarterV') },
        { label: '1/4(凹)', color: 'deepskyblue', action: () => addRailByType('quarterC') },
        { label: '1/6',     color: 'deepskyblue', action: () => addRailByType('joint') },
    ],
    branch: [
        { label: 'T.O.',    color: 'lawngreen',     action: () => addRailByType('turnout', { direction: 'left', turnoutType: 'R' }) },
        { label: '8の字',   color: 'plum',           action: () => addRailByType('figure8', { pointType: 'R', direction: 'left' }) },
        { label: '十字P',   color: 'coral',          action: () => addRailByType('crossPoint', { reversed: false }) },
        { label: 'R-30',    color: 'mediumseagreen', action: () => addRailByType('r30', { reversed: false }) },
        { label: 'R-15',    color: 'mediumseagreen', action: () => addRailByType('r15', { pointType: 'A', reversed: false }) },
        { label: 'R-17',    color: 'orange',         action: () => addRailByType('r17', { ThreewayType: 'A', direction: 'left' }) },
        { label: '単複',    color: 'orange',         action: () => addRailByType('r13', { pointType: 'A', direction: 'right' }) },
        { label: 'Y字',     color: 'yellowgreen',    action: () => addRailByType('r22', { pointType: 'A', reversed: false }) },
        { sep: true },
        { label: '外カーブ右', color: 'purple',      action: () => addRailByType('outerCurve', { direction: 'right' }) },
        { label: '外カーブ左', color: 'purple',      action: () => addRailByType('outerCurve', { direction: 'left' }) },
        { label: 'Uターン', color: 'red',            action: () => addRailByType('uturn', { type: 'U' }) },
        { label: 'S字',     color: 'deepskyblue',   action: () => addRailByType('slide', { reversed: false }) },
    ],
    double: [
        { label: '複直線',  color: 'cyan',          action: () => addRailByType('doubleTrack') },
        { label: '複曲左',  color: 'lightcyan',     action: () => addRailByType('doubleCurve', { direction: 'left' }) },
        { label: '複曲右',  color: 'lightcyan',     action: () => addRailByType('doubleCurve', { direction: 'right' }) },
        { label: '複渡り',  color: 'turquoise',     action: () => addRailByType('doubleCrossover', { reversed: false }) },
        { label: '複T.O.', color: 'lightseagreen',  action: () => addRailByType('doubleTurnout', { direction: 'left', reversed: false }) },
    ],
    other: [
        { label: 'N メモ',   color: '#aaaaaa', action: () => addRailByType('flag', { breakGroup: false }) },
        { label: 'Nb 境界',  color: '#888888', action: () => addRailByType('flag', { breakGroup: true  }) },
        { label: 'Na 凹接',  color: '#bbbbbb', action: () => addRailByType('concavejoint') },
        { label: '駅 J-28',  color: '#aebdd2', action: () => addRailByType('stationJ28') },
        { label: '自動のりかえ駅', color: '#f6e7b8', action: () => addRailByType('stationAutoTransfer') },
        { label: '鉄橋 J-04単線', color: '#d93a2b', action: () => addRailByType('bridgeJ04Single') },
        { label: '鉄橋 J-04複線', color: '#d93a2b', action: () => addRailByType('bridgeJ04Double') },
        { sep: true },
        { label: '坂(上り)', color: '#FF8C00', action: () => addRailByType('slopeStr', { slopeDirection: 'up' }) },
        { label: '坂(下り)', color: '#FF8C00', action: () => addRailByType('slopeStr', { slopeDirection: 'down' }) },
        { label: '坂曲(上り)',color: '#20B2AA', action: () => addRailByType('slopeCurve', { slopeDirection: 'up' }) },
        { label: '坂曲(下り)',color: '#20B2AA', action: () => addRailByType('slopeCurve', { slopeDirection: 'down' }) },
    ],
};

// カテゴリ内の各アイテムにcat/indexを付与しておく（スクロール位置計算用）
const FS_CAT_ORDER = ['basic', 'branch', 'double', 'other'];

function buildFsLegend() {
    const container = document.getElementById('fs-legend-items');
    container.innerHTML = '';
    FS_CAT_ORDER.forEach(cat => {
        const items = FS_LEGEND_CATS[cat];
        // カテゴリ開始マーカー（スクロールアンカー）
        const anchor = document.createElement('div');
        anchor.id = `fs-legend-anchor-${cat}`;
        anchor.style.flexShrink = '0';
        container.appendChild(anchor);

        items.forEach(item => {
            if (item.sep) {
                const sep = document.createElement('div');
                sep.className = 'fs-legend-sep';
                container.appendChild(sep);
                return;
            }
            const el = document.createElement('div');
            el.className = 'fs-legend-item';
            el.innerHTML = `<div class="fs-legend-color" style="background:${item.color}"></div><span>${item.label}</span>`;
            el.addEventListener('click', () => { item.action(); });
            el.addEventListener('touchend', (e) => { e.preventDefault(); item.action(); });
            container.appendChild(el);
        });
    });
}

function fsLegendScrollTo(cat) {
    const anchor = document.getElementById(`fs-legend-anchor-${cat}`);
    if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
}

// タブ切替
document.querySelectorAll('.fs-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.fs-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        fsLegendScrollTo(tab.dataset.cat);
    });
});

// 平面／立体表示切替と45°刻み回転（立体は閲覧のみ、編集は平面）
// 回転は11°ずらし＋45°刻み。方位表示は、初期方向を「南」と
// 読み替え、そこから45°刻みの8方位で示す（回転角のずれは11°で、
// 実方向は表示方位から反時計回りに34°ずれる。2026-12-21決定）。
// ステップ増加で見る方位は時計回りに移る。
const ISO_VIEW_DIRECTIONS = ['東', '南東', '南', '南西', '西', '北西', '北', '北東'];

function updateIsoUI() {
    // 「立体｜平面」セグメント表示。現在表示している方を濃色、
    // されていない側を薄墨で示す（2026-12-21決定）。
    const btn3d = document.getElementById('projection-3d');
    const btn2d = document.getElementById('projection-2d');
    btn3d.classList.toggle('active', projection3D);
    btn2d.classList.toggle('active', !projection3D);
    btn3d.title = projection3D ? '立体表示中' : '押すと立体表示に切替';
    btn2d.title = projection3D
        ? '押すと平面表示に切替（編集は平面表示で）'
        : '平面表示中（編集は平面表示で）';
    btn3d.setAttribute('aria-pressed', String(projection3D));
    btn2d.setAttribute('aria-pressed', String(!projection3D));
    const dir = document.getElementById('iso-direction');
    dir.textContent = ISO_VIEW_DIRECTIONS[isoRotationStep];
    dir.title = `立体表示方向: ${ISO_VIEW_DIRECTIONS[isoRotationStep]}から（11°ずらし、実際の視線は表示方位から反時計回りに34°）`;
    document.getElementById('iso-rotate-left').disabled = !projection3D;
    document.getElementById('iso-rotate-right').disabled = !projection3D;
}

function switchProjection(on) {
    if (projection3D === on) return; // 現在表示中の方を押した場合は無操作
    // 表示中心のワールド位置を保ったまま平面／立体を切り替える
    setProjection3D(on);
    if (projection3D) closeFsMenu(); // 編集メニューは閲覧モードでは閉じる
    updateIsoUI();
    drawAll();
}
document.getElementById('projection-3d').addEventListener('click', () => switchProjection(true));
document.getElementById('projection-2d').addEventListener('click', () => switchProjection(false));

document.getElementById('iso-rotate-left').addEventListener('click', () => {
    if (!projection3D) return;
    rotateIsoView(1); // 表示中の図の中心を回転中心にする
    updateIsoUI();
    drawAll();
});

document.getElementById('iso-rotate-right').addEventListener('click', () => {
    if (!projection3D) return;
    rotateIsoView(-1); // 表示中の図の中心を回転中心にする
    updateIsoUI();
    drawAll();
});

// 追加原点マーカーの表示／非表示（スクリーンショット用）。
// ズームコントロール列にあるため通常画面・全画面とも使える。
// 状態は保存形式・共有リンク・undo履歴に含めない。
function updateMarkerToggleUI() {
    const btn = document.getElementById('marker-toggle');
    if (!btn) return;
    btn.classList.toggle('active', showPlacementMarker);
    btn.setAttribute('aria-pressed', String(showPlacementMarker));
    btn.title = showPlacementMarker
        ? '追加原点マーカー表示中（押すとスクリーンショット用に非表示）'
        : '追加原点マーカー非表示中（押すと表示）';
}
document.getElementById('marker-toggle').addEventListener('click', () => {
    showPlacementMarker = !showPlacementMarker;
    updateMarkerToggleUI();
    drawAll();
});
updateMarkerToggleUI();

//  レイヤー管理
function getMaxLayer() {
    if (rails.length === 0) return 0;
    // 坂レールの上端など、端点zの最大値から最上階（基準z）を求める
    return Math.max(...rails.map(r => Math.floor(getRailZRange(r).zMax)));
}

// レイヤー表示の更新
function updateLayerUI() {
    const maxLayer = getMaxLayer();
    const display = document.getElementById('layer-display');
    const btnUp = document.getElementById('layer-up');
    const btnDown = document.getElementById('layer-down');

    display.textContent = activeLayer === -1 ? '全' : `${activeLayer + 1}階`; // 地上(z=0)が1階
    display.title = activeLayer >= 0 ? '押すと全階表示に戻る'
        : (lastSingleLayer >= 0 ? `押すと${lastSingleLayer + 1}階表示に戻る` : '全階表示中');
    btnUp.style.opacity = (activeLayer < maxLayer) ? '1' : '0.3';
    btnDown.style.opacity = (activeLayer >= 0) ? '1' : '0.3';
}

// レイヤー切替
document.getElementById('layer-up').addEventListener('click', () => {
    const maxLayer = getMaxLayer();
    if (activeLayer < maxLayer) {
        activeLayer++;
        lastSingleLayer = activeLayer; // 最後に表示した単階を記憶
        clearSelectionOutsideCurrentLayer();
        updateLayerUI();
        drawAll();
    }
});
document.getElementById('layer-down').addEventListener('click', () => {
    if (activeLayer >= 0) {
        lastSingleLayer = activeLayer; // 全へ戻っても当該階へ復帰できるよう記憶
        activeLayer--;
        if (activeLayer >= 0) lastSingleLayer = activeLayer;
        clearSelectionOutsideCurrentLayer();
        updateLayerUI();
        drawAll();
    }
});
// 階表示（「1階」「2階」等）を押すと全階表示へ戻る（2026-12-21指示）。
// 途中階から▼で1階まで戻らなくてよいようにする。
// 「全」表示中にもう1回押すと、直前の当該階表示へ戻るトグル（同日追加指示）。
// 記憶がない場合（起動直後・読込直後）は「全」表示中は無操作。
document.getElementById('layer-display').addEventListener('click', () => {
    if (activeLayer >= 0) {
        lastSingleLayer = activeLayer;
        activeLayer = -1;
    } else if (lastSingleLayer >= 0) {
        // レール削除等で最上階が下がっていたら、存在する階へ丸める
        activeLayer = Math.min(lastSingleLayer, getMaxLayer());
        lastSingleLayer = activeLayer;
    } else {
        return;
    }
    clearSelectionOutsideCurrentLayer();
    updateLayerUI();
    drawAll();
});


// 初期構築
buildFsLegend();
updateIsoUI();

