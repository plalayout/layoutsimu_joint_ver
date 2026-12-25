// ========================================
// undo/redo（2026-12-21 plalayout確定仕様）
// - 直近50手は1手ずつ、それより古い分は10手ごとの
//   チェックポイントに間引いて最大500手まで遡れる
// - ショートカット文字列の一括追加も1本ずつのundo
// - スナップショットは座標・角度を完全保持（文字列量子化は使わない）
// - 再読み込み後の履歴保持はしない（メモリ内のみ）
// - 設置マーカーはundo/redoで復元する
// - 表示状態（階層表示・パン・ズーム・アイソメ回転）は対象外
//
// エントリは2種類:
// - add: 追加操作の機械的逆行（追加レールのデータ＋追加前後マーカー）
// - snapshot: その他の操作の前後状態（完全保持）
// 古い領域の間引きでは、連続エントリを前後スナップショットを持つ
// チェックポイント1件に統合する（undo/redoが10手分跳ぶ）。
// ========================================

const HISTORY_RECENT_STEPS = 50;   // 1手ずつ保持する直近の手数
const HISTORY_CHECKPOINT_STEPS = 10; // 古い領域の間引き刻み
const HISTORY_MAX_STEPS = 500;     // 遡れる最大手数

let historyEntries = [];
let historyCursor = 0;        // 適用済みエントリ数（0〜entries.length）
let historyBaseData = null;   // entries[0] の直前のレイアウト
let historySuppressDepth = 0; // 読込・復元中の内部追加を記録しない
let historyApplying = false;  // undo/redo適用中
let dragHistoryToken = null;  // ドラッグ開始時のスナップショット

function historyClone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

// ---- マーカー（設置マーカー＋選択状態）の捕捉・復元 ----
function historyCaptureMarker() {
    const effectiveRail = (typeof railProgression !== 'undefined' &&
        (railProgression.rail || LastselectedShape)) ||
        rails[rails.length - 1] || null;
    return {
        railId: effectiveRail ? effectiveRail.id : null,
        endpointIndex: (typeof railProgression !== 'undefined')
            ? railProgression.endpointIndex : 1,
        isReversed: (typeof railProgression !== 'undefined')
            ? !!railProgression.isReversed : false,
        lastSelectedId: LastselectedShape ? LastselectedShape.id : null,
        selectedId: selectedShape ? selectedShape.id : null,
        selectedEndpoint: selectedEndpoint ? {
            x: selectedEndpoint.x,
            y: selectedEndpoint.y,
            angle: selectedEndpoint.angle,
            id: selectedEndpoint.id,
            type: selectedEndpoint.type,
            placeFromEnd: !!selectedEndpoint.placeFromEnd,
            z: selectedEndpoint.z
        } : null
    };
}

function historyRestoreMarker(marker) {
    if (!marker) return;
    const byId = (id) => id ? (rails.find(r => r.id === id) || null) : null;
    if (typeof railProgression !== 'undefined') {
        railProgression.rail = byId(marker.railId);
        railProgression.endpointIndex = marker.endpointIndex;
        railProgression.isReversed = !!marker.isReversed;
    }
    LastselectedShape = byId(marker.lastSelectedId) ||
        (typeof railProgression !== 'undefined' ? railProgression.rail : null);
    selectedShape = byId(marker.selectedId);
    selectedEndpoint = marker.selectedEndpoint ? { ...marker.selectedEndpoint } : null;
    // メニュー対象が消えていたらメニューを閉じる
    if (typeof fsMenuTargetRail !== 'undefined' && fsMenuTargetRail &&
        !rails.includes(fsMenuTargetRail)) {
        fsMenuTargetRail = null;
        if (typeof fsMenuOpen !== 'undefined') fsMenuOpen = false;
    }
    // undo/redoでは階層表示を変えないため、復元した選択が
    // 現在の表示階外なら選択・メニュー対象を解除する。
    // 追加原点マーカー自体は進行状態から導出して表示する。
    if (typeof normalizePlacementProgression === 'function') {
        normalizePlacementProgression();
    }
    if (typeof clearSelectionOutsideCurrentLayer === 'function') {
        clearSelectionOutsideCurrentLayer();
    }
}

// ---- レール1本の完全保持データ ----
function historyRailData(rail) {
    const options = (typeof layoutJSONRailOptions === 'function')
        ? layoutJSONRailOptions(rail) : { ...rail.getRailOptions() };
    // Slideの表裏は slide の符号が正（getRailOptions の isReversed は
    // toggleReverse で更新されないため補正する）
    if (typeof rail.slide === 'number') options.reversed = rail.slide < 0;
    return {
        id: rail.id,
        type: (typeof layoutJSONRailType === 'function')
            ? layoutJSONRailType(rail) : rail.getRailType(),
        x: rail.x,
        y: rail.y,
        z: rail.z,
        angle: rail.angle,
        options: historyClone(options),
        color: rail.color,
        highlightColor: rail.highlightColor,
        label: rail.label,
        slide: (typeof rail.slide === 'number') ? rail.slide : undefined
    };
}

// addRailByType が受け付ける type 名へ寄せる
// （JSON往復でも失われていた表記ゆれの吸収）
function historyNormalizeRailType(type) {
    const map = {
        customCurve: 'curve',
        customStraight: 'straight',
        QuarterVV: 'quarterVV',
        QuarterCC: 'quarterCC',
        SixthVV: 'sixthVV',
        SixthCC: 'sixthCC'
    };
    return map[type] || type;
}

// レールデータから1本生成して rails の index 位置へ入れる。
// 生成経路は既存の addRailByType 座標指定モードを再利用し、
// 記録と描画は抑制する（呼び出し側でまとめて描画する）。
function historyInsertRailData(data, index) {
    const options = {
        ...historyClone(data.options || {}),
        x: data.x,
        y: data.y,
        z: data.z ?? 0,
        angle: data.angle ?? 0
    };
    if (data.type === 'r17' && options.type === undefined &&
        options.ThreewayType !== undefined) {
        options.type = options.ThreewayType;
    }
    const before = rails.length;
    historySuppressDepth++;
    drawSuppressDepth++;
    try {
        addRailByType(historyNormalizeRailType(data.type), options);
    } finally {
        historySuppressDepth--;
        drawSuppressDepth--;
    }
    if (rails.length === before) return null;
    const rail = rails[rails.length - 1];
    // id・色・ラベル等を保存時の値に戻す
    rail.id = data.id;
    if (data.color !== undefined) rail.color = data.color;
    if (data.highlightColor !== undefined) rail.highlightColor = data.highlightColor;
    if (data.label !== undefined && 'label' in rail) rail.label = data.label;
    if (typeof data.slide === 'number' && typeof rail.slide === 'number') {
        rail.slide = data.slide;
        rail.isReversed = rail.slide < 0;
    }
    if (rail._dirty !== undefined) rail._dirty = true;
    if (typeof rail._sync === 'function') rail._sync();
    // 末尾に追加されたレールを指定位置へ移す
    rails.splice(rails.length - 1, 1);
    const at = Math.max(0, Math.min(index ?? rails.length, rails.length));
    rails.splice(at, 0, rail);
    return rail;
}

// ---- レイアウト全体のスナップショット ----
function historySnapshotData(excludeRail = null) {
    return {
        rails: rails.filter(r => r !== excludeRail).map(historyRailData),
        placementHistory: historyClone(
            railPlacementHistory.filter(h => !excludeRail || h.id !== excludeRail.id))
    };
}

function historyRestoreData(data) {
    historySuppressDepth++;
    drawSuppressDepth++;
    try {
        rails.length = 0;
        railPlacementHistory = [];
        for (const railData of data.rails) {
            historyInsertRailData(railData, rails.length);
        }
        railPlacementHistory = historyClone(data.placementHistory || []);
    } finally {
        historySuppressDepth--;
        drawSuppressDepth--;
    }
}

// 保存データ由来のidと将来の採番が衝突しないようカウンタを進める
function historyBumpRailIdCounter() {
    if (typeof nextRailIdSerial === 'undefined') return;
    const prefixes = ['F04D_', 'F28_', 'F04_', 'FA_', 'DTCR', 'DTT', 'DLC', 'JVV', 'JCC', 'R13', 'R22',
        'R15', 'R17', 'R30', 'OC', 'Sl', 'CP', 'UT', 'DT', 'DC', 'QV',
        'QC', 'S', 'R', 'L', 'H', 'D', 'C', 'T', 'F', 'Q', 'J'];
    for (const rail of rails) {
        const id = rail.id || '';
        for (const prefix of prefixes) {
            if (!id.startsWith(prefix)) continue;
            const rest = id.slice(prefix.length);
            if (/^\d+$/.test(rest)) {
                nextRailIdSerial = Math.max(
                    nextRailIdSerial, parseInt(rest, 10) + 1);
            }
            break;
        }
    }
}

// ---- エントリの追加・間引き ----
function historyTotalSpan() {
    return historyEntries.reduce((sum, e) => sum + e.span, 0);
}

// entries[index] 適用直前（= index 手目時点）のレイアウトを再構成する
function historyStateDataAt(index) {
    if (index <= 0) return historyClone(historyBaseData);
    let data = null;
    let start = 0;
    for (let j = index - 1; j >= 0; j--) {
        if (historyEntries[j].kind === 'snapshot') {
            data = historyClone(historyEntries[j].afterData);
            start = j + 1;
            break;
        }
    }
    if (!data) {
        data = historyClone(historyBaseData);
        start = 0;
    }
    for (let k = start; k < index; k++) {
        const entry = historyEntries[k];
        if (entry.kind !== 'add') continue;
        const at = Math.max(0, Math.min(entry.index, data.rails.length));
        data.rails.splice(at, 0, historyClone(entry.railData));
        data.placementHistory.push(historyClone(entry.placementEntry) ||
            { id: entry.railId, connectedFrom: null, isReversed: false });
    }
    return data;
}

// 直近50手より古い領域を10手ごとのチェックポイントに間引き、
// 合計が500手を超えたら最古から捨てる。新規操作の追加時
// （redo側を切り捨てた直後）にのみ呼ぶ。
function historyThin() {
    // 古い領域（直近50手の外側）のエントリ数を求める
    let suffixSpan = 0;
    let boundary = historyEntries.length;
    while (boundary > 0 && suffixSpan < HISTORY_RECENT_STEPS) {
        boundary--;
        suffixSpan += historyEntries[boundary].span;
    }
    // boundary より前が間引き対象。10手分たまったら1件に統合する
    let s = 0;
    while (s < boundary) {
        if (historyEntries[s].span >= HISTORY_CHECKPOINT_STEPS) {
            s++; // 既にチェックポイント
            continue;
        }
        let span = 0;
        let e = s;
        while (e < boundary && span < HISTORY_CHECKPOINT_STEPS) {
            span += historyEntries[e].span;
            e++;
        }
        e--; // e は統合範囲の末尾（含む）
        if (span < HISTORY_CHECKPOINT_STEPS || e === s) break;
        const merged = {
            kind: 'snapshot',
            checkpoint: true,
            span,
            beforeData: historyStateDataAt(s),
            afterData: historyStateDataAt(e + 1),
            beforeMarker: historyEntries[s].beforeMarker,
            afterMarker: historyEntries[e].afterMarker
        };
        historyEntries.splice(s, e - s + 1, merged);
        historyCursor -= (e - s);
        boundary -= (e - s);
        s++;
    }
    // 500手上限: 最古のエントリから捨て、基点を進める
    while (historyTotalSpan() > HISTORY_MAX_STEPS && historyEntries.length > 0) {
        historyBaseData = historyStateDataAt(1);
        historyEntries.shift();
        historyCursor--;
    }
}

function historyPushEntry(entry) {
    // 新規操作でredo側を切り捨てる
    historyEntries.length = historyCursor;
    historyEntries.push(entry);
    historyCursor++;
    historyThin();
    historyUpdateButtons();
}

// 追加操作の記録（機械的逆行エントリ）
function historyRecordAdd(rail, beforeMarker) {
    if (historySuppressDepth > 0 || historyApplying) return;
    if (historyEntries.length === 0 && historyCursor === 0 && !historyBaseData) {
        historyBaseData = historySnapshotData(rail);
    }
    const placementEntry = [...railPlacementHistory].reverse()
        .find(h => h.id === rail.id) || null;
    historyPushEntry({
        kind: 'add',
        span: 1,
        railId: rail.id,
        railData: historyRailData(rail),
        index: rails.indexOf(rail),
        placementEntry: historyClone(placementEntry),
        beforeMarker: beforeMarker || historyCaptureMarker(),
        afterMarker: historyCaptureMarker()
    });
}

// その他の操作: 開始時に前状態を捕捉し、終了時に確定する。
// 前後でレール状態が変わっていなければ記録しない
// （動かさず離したドラッグ、無効なトグル、同じラベル等）。
function historyBeginSnapshot() {
    if (historyApplying) return null;
    return {
        beforeData: historySnapshotData(),
        beforeMarker: historyCaptureMarker()
    };
}

function historyCommitSnapshot(token) {
    if (!token || historySuppressDepth > 0 || historyApplying) return;
    const afterData = historySnapshotData();
    if (JSON.stringify(token.beforeData.rails) === JSON.stringify(afterData.rails)) {
        return;
    }
    if (historyEntries.length === 0 && historyCursor === 0 && !historyBaseData) {
        historyBaseData = token.beforeData;
    }
    historyPushEntry({
        kind: 'snapshot',
        span: 1,
        beforeData: token.beforeData,
        afterData,
        beforeMarker: token.beforeMarker,
        afterMarker: historyCaptureMarker()
    });
}

// 読込・復元など、内部の追加を1操作として扱うための抑制
function historySuppress(fn) {
    historySuppressDepth++;
    try {
        return fn();
    } finally {
        historySuppressDepth--;
    }
}

// 履歴を現在のレイアウトを起点にリセットする（URL読込直後など）
function historyReset() {
    historyEntries = [];
    historyCursor = 0;
    historyBaseData = historySnapshotData();
    historyUpdateButtons();
}

// ---- undo / redo ----
function historyApplyEntry(entry, direction) {
    // direction: -1 = undo, +1 = redo
    if (entry.kind === 'add') {
        if (direction < 0) {
            const index = rails.findIndex(r => r.id === entry.railId);
            if (index >= 0) rails.splice(index, 1);
            for (let i = railPlacementHistory.length - 1; i >= 0; i--) {
                if (railPlacementHistory[i].id === entry.railId) {
                    railPlacementHistory.splice(i, 1);
                    break;
                }
            }
        } else {
            historyInsertRailData(entry.railData, entry.index);
            if (entry.placementEntry) {
                railPlacementHistory.push(historyClone(entry.placementEntry));
            }
        }
    } else {
        historyRestoreData(direction < 0 ? entry.beforeData : entry.afterData);
    }
    historyRestoreMarker(direction < 0 ? entry.beforeMarker : entry.afterMarker);
}

function historyUndo() {
    if (historyCursor <= 0 || historyApplying) return false;
    historyApplying = true;
    try {
        historyCursor--;
        historyApplyEntry(historyEntries[historyCursor], -1);
    } finally {
        historyApplying = false;
    }
    historyUpdateButtons();
    drawAll();
    return true;
}

function historyRedo() {
    if (historyCursor >= historyEntries.length || historyApplying) return false;
    historyApplying = true;
    try {
        historyApplyEntry(historyEntries[historyCursor], +1);
        historyCursor++;
    } finally {
        historyApplying = false;
    }
    historyUpdateButtons();
    drawAll();
    return true;
}

function historyCanUndo() { return historyCursor > 0; }
function historyCanRedo() { return historyCursor < historyEntries.length; }

function historyUpdateButtons() {
    document.querySelectorAll('[data-history-action]').forEach(btn => {
        btn.disabled = btn.dataset.historyAction === 'undo'
            ? !historyCanUndo() : !historyCanRedo();
    });
}

// ---- UI（ボタン） ----
(function setupHistoryUI() {
    document.querySelectorAll('[data-history-action]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.historyAction === 'undo') historyUndo();
            else historyRedo();
        });
    });
    historyUpdateButtons();
})();
