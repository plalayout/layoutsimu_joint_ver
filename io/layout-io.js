// テキストボックスの入力を処理するイベントリスナー

// レイアウトをコンパクトな文字列に変換
function saveLayout() {
    const data = saveLayoutAsShortcut();
    document.getElementById('layoutData').value = data;
    return data;
}

// ========================================
// ショートカット形式の保存/読込
// ========================================

// 保存ファイル読込時は階層表示を全階層表示へリセットする
// （2026-12-20plalayout指示）。4階表示のまま2階までのセットを
// 読み込むと、なにもない階を表示した状態になるため。
// 表示ラベル（layer-display）も合わせて更新する。
function resetLayerDisplay() {
    activeLayer = -1;
    lastSingleLayer = -1; // 読込前の階への復帰記憶は破棄する
    if (typeof clearSelectionOutsideCurrentLayer === 'function') {
        clearSelectionOutsideCurrentLayer();
    }
    if (typeof updateLayerUI === 'function') updateLayerUI();
}

// ショートカット形式で保存
function loadLayout(recordHistory = true) {
    const layoutData = document.getElementById('layoutData').value.trim();
    if (!layoutData) return;
    const historyToken = (recordHistory &&
        typeof historyBeginSnapshot === 'function')
        ? historyBeginSnapshot() : null;

    rails.length = 0;
    railPlacementHistory = [];
    railProgression.rail = null;
    railProgression.endpointIndex = 1;
    railProgression.isReversed = false;
    LastselectedShape = null;
    selectedShape = null;
    selectedEndpoint = null;
    if (typeof closeFsMenu === 'function') closeFsMenu();
    resetLayerDisplay();
    // ショートカット形式で読み込み（内部の追加は1手としてまとめる）
    if (typeof historySuppress === 'function') {
        historySuppress(() => executeShortcutBuffer(layoutData));
    } else {
        executeShortcutBuffer(layoutData);
    }
    // 読込後の最上階に合わせて階層ボタンの表示も更新する
    resetLayerDisplay();
    if (typeof historyCommitSnapshot === 'function') {
        historyCommitSnapshot(historyToken);
    }
    if (typeof historyBumpRailIdCounter === 'function') {
        historyBumpRailIdCounter();
    }
}

// LocalStorage保存/読込
function saveToSlot(slot) {
    const data = saveLayout();
    localStorage.setItem(`plarail_layout_slot${slot}`, data);
    showStatus(`スロット${slot}に保存しました`);
}

function loadFromSlot(slot) {
    const data = localStorage.getItem(`plarail_layout_slot${slot}`);
    if (data) {
        document.getElementById('layoutData').value = data;
        loadLayout();
        showStatus(`スロット${slot}から読み込みました`);
    } else {
        showStatus(`スロット${slot}は空です`);
    }
}

// URL共有機能
// 表示情報はレイアウト文字列とは別クエリ disp に入れる
// （2026-12-22plalayout決定）。形式は
//   disp=<2d|3d>,<中心x>,<中心y>,<ズーム>,<all|階数>
// 例: disp=3d,120.5,-40,1.25,all / disp=2d,0,0,0.8,2
// 中心は画面中心に表示されている地上（z=0）のワールド位置、
// 階数は1始まり（1=1階）。立体の回転方向は含めず、
// 立体で開く場合は初期方向「南」から始める。
// disp がない旧リンクは従来どおり平面・全階で開き、
// 旧 view クエリ（ズーム＋中心）がある場合はその位置・ズームを復元する。
function formatDisplayNumber(value, digits) {
    const text = Number(value).toFixed(digits)
        .replace(/(\.\d*?)0+$/, '$1')
        .replace(/\.$/, '');
    return text === '-0' ? '0' : text;
}

function getDisplayQueryValue() {
    const center = (typeof viewCenterWorldGround === 'function')
        ? viewCenterWorldGround() : { x: 0, y: 0 };
    const layer = activeLayer >= 0 ? String(activeLayer + 1) : 'all';
    return [
        projection3D ? '3d' : '2d',
        formatDisplayNumber(center.x, 2),
        formatDisplayNumber(center.y, 2),
        formatDisplayNumber(scale, 4),
        layer
    ].join(',');
}

function getLayoutURL() {
    const data = saveLayout();
    const compressed = encodeURIComponent(data);
    const disp = getDisplayQueryValue();

    const url = `${window.location.origin}${window.location.pathname}?layout=${compressed}&disp=${disp}`;
    return url;
}

// 表示状態のUI（立体｜平面セグメント・階層表示）を現在の状態に合わせる
function updateDisplayStateUI() {
    if (typeof updateIsoUI === 'function') updateIsoUI();
    if (typeof updateLayerUI === 'function') updateLayerUI();
}

// 平面・全階へ戻す（disp のない旧リンク用）
function resetDisplayStateForLegacyLink() {
    if (typeof setProjection3D === 'function') setProjection3D(false);
    else projection3D = false;
    activeLayer = -1;
    lastSingleLayer = -1;
    updateDisplayStateUI();
}

// disp クエリを適用する。不正な値は項目ごとに無視または丸め、
// レイアウト自体の読込を妨げない。
function applyDisplayQueryValue(value) {
    const fields = String(value).split(',');
    const mode = (fields[0] || '').trim().toLowerCase();
    const centerX = Number(fields[1]);
    const centerY = Number(fields[2]);
    const zoom = Number(fields[3]);
    const layerText = (fields[4] || '').trim().toLowerCase();

    // ターゲット階層（読込時の全階リセットより後に反映する）
    if (layerText === 'all') {
        activeLayer = -1;
        lastSingleLayer = -1;
    } else {
        const floor = Number(layerText);
        if (Number.isFinite(floor) && floor >= 1) {
            const maxLayer = (typeof getMaxLayer === 'function')
                ? getMaxLayer() : 0;
            activeLayer = Math.min(Math.floor(floor) - 1, maxLayer);
            lastSingleLayer = activeLayer;
        } else {
            activeLayer = -1;
            lastSingleLayer = -1;
        }
    }

    // ズーム（0以下・非数は無視し、極端な値は妥当な範囲へ丸める）
    if (Number.isFinite(zoom) && zoom > 0) {
        scale = Math.min(20, Math.max(0.01, zoom));
    }

    // 平面／立体（未知の表示種別は平面として扱う）。
    // 立体の回転方向は含めないため初期方向「南」に戻す。
    const solid = mode === '3d';
    if (typeof setProjection3D === 'function') setProjection3D(solid);
    else projection3D = solid;
    if (solid) isoRotationStep = ISO_INITIAL_STEP;

    // 位置（画面中心の地上ワールド位置）
    if (Number.isFinite(centerX) && Number.isFinite(centerY) &&
            typeof centerViewOnWorldGround === 'function') {
        centerViewOnWorldGround({ x: centerX, y: centerY });
    }

    if (typeof clearSelectionOutsideCurrentLayer === 'function') {
        clearSelectionOutsideCurrentLayer();
    }
    updateDisplayStateUI();
    drawAll();
}

// 旧 view クエリ（ズーム＋中心）の復元。平面・全階で開く。
function applyLegacyViewQueryValue(value) {
    resetDisplayStateForLegacyLink();
    const [s, cx, cy] = String(value).split(',').map(Number);
    if (Number.isFinite(s) && Number.isFinite(cx) &&
            Number.isFinite(cy) && s > 0) {
        scale = s;
        // ワールド中心 → canvasOffset に逆変換（旧形式の定義どおり）
        canvasOffsetX = -cx * scale;
        canvasOffsetY =  cy * scale;
    }
    updateDisplayStateUI();
    drawAll();
}

function copyURLToClipboard() {
    const url = getLayoutURL();
    
    // クリップボードにコピー
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
            showStatus('URLをコピーしました！');
        }).catch(() => {
            fallbackCopyTextToClipboard(url);
        });
    } else {
        fallbackCopyTextToClipboard(url);
    }
}

function fallbackCopyTextToClipboard(text) {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.top = "0";
    textArea.style.left = "0";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    try {
        document.execCommand('copy');
        showStatus('URLをコピーしました！');
    } catch (err) {
        showStatus('コピーに失敗しました');
    }
    
    document.body.removeChild(textArea);
}

function shareToTwitter() {
    const url = getLayoutURL();
    const text = 'ToyTrainレイアウトを作りました！';
    const twitterURL = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
    window.open(twitterURL, '_blank');
}

function showStatus(message) {
    const status = document.getElementById('urlStatus');
    status.textContent = message;
    setTimeout(() => {
        status.textContent = '';
    }, 3000);
}

// URLからレイアウトを読み込み
function loadFromURL() {
    const params = new URLSearchParams(window.location.search);
    const layoutData = params.get('layout');
    if (layoutData) {
        try {
            document.getElementById('layoutData').value = decodeURIComponent(layoutData);
            loadLayout(false);
            if (typeof historyReset === 'function') historyReset();
            showStatus('URLからレイアウトを読み込みました');
        } catch (e) {
            console.error('レイアウト読み込みエラー:', e);
        }
    }

    // 表示情報はレイアウト読込後（全階リセット後）に適用する。
    // disp があればそれを優先し、なければ旧 view を復元する。
    // どちらもない旧リンクは従来どおり平面・全階で開く。
    const dispParam = params.get('disp');
    const viewParam = params.get('view');
    try {
        if (dispParam !== null) {
            applyDisplayQueryValue(dispParam);
        } else if (viewParam !== null) {
            applyLegacyViewQueryValue(viewParam);
        } else if (layoutData) {
            resetDisplayStateForLegacyLink();
            drawAll();
        }
    } catch (e) {
        console.error('表示情報復元エラー:', e);
    }
}

// イベントリスナー設定
document.getElementById('saveLayout').addEventListener('click', saveLayout);
document.getElementById('loadLayout').addEventListener('click', loadLayout);

// スロット保存/読込
for (let i = 1; i <= 5; i++) {
    document.getElementById(`saveSlot${i}`).addEventListener('click', () => saveToSlot(i));
    document.getElementById(`loadSlot${i}`).addEventListener('click', () => loadFromSlot(i));
}

// URL共有
document.getElementById('copyURL').addEventListener('click', copyURLToClipboard);
document.getElementById('shareTwitter').addEventListener('click', shareToTwitter);

// ページ読み込み時にURLからレイアウトを復元
window.addEventListener('DOMContentLoaded', loadFromURL);

// グループ移動モードのチェックボックス
// 接続まとめて移動ボタン
// 既存の groupMoveToggle ハンドラーを updateGroupMoveUI を使う形に置き換え
document.getElementById('groupMoveToggle').addEventListener('click', () => {
    groupMoveEnabled = !groupMoveEnabled;
    updateGroupMoveUI();
});

// 全画面の 🔗✂️ ボタン
document.getElementById('fs-group-toggle').addEventListener('click', () => {
    groupMoveEnabled = !groupMoveEnabled;
    updateGroupMoveUI();
});

// 📥 ロードボタン
//document.getElementById('fs-load').addEventListener('click', loadLayout);

// 初期状態を反映
updateGroupMoveUI();




// 初期レール生成
function initializeRails() {
    // 初期の長方形を追加
    for (let i = 0; i < 1; i++) {
        const id = `S${nextRailIdSerial++}`;
        const rect = new StraightRail(0 , 0, id);
        rect.angle = 0;
        rails.push(rect);
        railPlacementHistory.push({ id: rect.id, connectedFrom: null, isReversed: false });
    }
    drawAll();
}

// DOMContentLoaded後に初期レール生成
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeRails);
} else {
    initializeRails();
}

// ==========================================
// 凡例カルーセル機能
// ==========================================

// 凡例アイテムとボタンのマッピング
const legendToButton = {
    '直線・カーブ': 'addStraight',
    '倍曲線': 'addDoubleLengthCurveRight',
    'Uターン': 'addUTurnRailU',
    '外カーブ': 'addRightOuterCurve',
    '複線': 'addDoubleTrack',
    '複曲線': 'addDoubleCurveRight',
    '複線渡り': 'addDoubleTrackCrossover',
    '複線T.O.': 'addDoubleTrackTurnoutLeft',
    '十字': 'addCrossPoint',
    'ターンアウト': 'addTurnoutLeft',
    'R-13': 'addR13PointARight',
    'R-22 Y字': 'addR22YPointA',
    'R-15幅広 / R-30三角': 'addR15WideA',
    '8の字': 'addFigure8Point'
};

// 凡例アイテムクリック時の処理
document.addEventListener('DOMContentLoaded', () => {
    // コンテキストメニューのイベントリスナーを設定
    setupContextMenus();
    
    const legendItems = document.querySelectorAll('.color-item');
    
    legendItems.forEach(item => {
        item.addEventListener('click', () => {
            const railName = item.querySelector('span').textContent;
            const buttonId = legendToButton[railName];
            
            if (buttonId) {
                const button = document.getElementById(buttonId);
                if (button) {
                    // セクションが閉じていれば展開する
                    const sectionContent = button.closest('.section-content');
                    if (sectionContent && sectionContent.classList.contains('collapsed')) {
                        const sectionId = sectionContent.id.replace('section-', '');
                        const title = document.querySelector(`.section-title[data-section="${sectionId}"]`);
                        if (title) {
                            title.classList.remove('collapsed');
                            sectionContent.classList.remove('collapsed');
                            const states = loadSectionStates();
                            states[sectionId] = true;
                            saveSectionStates(states);
                        }
                    }           

                    // ボタンまでスクロール
                    button.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                        inline: 'center'
                    });         

                    // ボタンをハイライト（0.8秒）
                    button.style.backgroundColor = '#ffd700';
                    button.style.transition = 'background-color 0.3s';
                    setTimeout(() => {
                        button.style.backgroundColor = '';
                    }, 800);
                }
            }
        });
    });
    
    // マウスドラッグでスクロール（PC用）
    const legend = document.querySelector('.color-legend');
    if (legend) {
    let isDown = false;
    let startX;
    let scrollLeft;
    
    legend.addEventListener('mousedown', (e) => {
        isDown = true;
        legend.style.cursor = 'grabbing';
        startX = e.pageX - legend.offsetLeft;
        scrollLeft = legend.scrollLeft;
    });
    
    legend.addEventListener('mouseleave', () => {
        isDown = false;
        legend.style.cursor = 'grab';
    });
    
    legend.addEventListener('mouseup', () => {
        isDown = false;
        legend.style.cursor = 'grab';
    });
    
    legend.addEventListener('mousemove', (e) => {
        if (!isDown) return;
        e.preventDefault();
        const x = e.pageX - legend.offsetLeft;
        const walk = (x - startX) * 2; // スクロール速度
        legend.scrollLeft = scrollLeft - walk;
    });
    
    // 初期カーソル設定
    legend.style.cursor = 'grab';
    } // end if(legend)
});

