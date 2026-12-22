// ========================================
// 3D情報IO 第1層（rails層）JSON export/import
// 仕様: plarail-3d-io-spec-draft.md（2026-12-17）
// - 第1層 rails のみ（derived層は次段階）
// - type/options は getRailType()/getRailOptions() を基本とし、
//   往復に不足する情報のみ補完する（下記コメント参照）
// - z は層単位（0.25刻み）のまま保持する
// - 既存ショートカット文字列形式とは併設（置き換えない）
// ========================================

// export時の type 決定
// getRailType() は坂レールで基底クラスの値を返す（slopeStr→'straight'、
// slopeCurve→'curve'）ため、railType プロパティがある場合はそちらを優先する。
// 'customCurve' は addRailByType に無いので 'curve' に寄せる
// （radius/turnAngle/direction は options で復元できる）。
function layoutJSONRailType(rail) {
    if (rail.railType && rail.railType !== 'customCurve') {
        return rail.railType;
    }
    return rail.getRailType();
}

// export時の options 決定
// 基本は getRailOptions() の戻り値そのまま。ただし以下は
// getRailOptions() に含まれず往復で失われるため補完する:
// - SlopeStraightRail.reversed（坂の向き。slopeDelta の符号）
// - SlopeCurveRail.slopeType（'A'下り/'B'上り）
// - StraightRail の非標準な端点タイプ（1/4・1/6以外でも保持する）
function layoutJSONRailOptions(rail) {
    const options = { ...rail.getRailOptions() };
    if (typeof SlopeStraightRail !== 'undefined' && rail instanceof SlopeStraightRail) {
        options.reversed = rail.reversed;
    }
    if (typeof SlopeCurveRail !== 'undefined' && rail instanceof SlopeCurveRail) {
        options.type = rail.slopeType;
    }
    if (typeof StraightRail !== 'undefined' && rail instanceof StraightRail) {
        if (rail.startType !== 'concave' || rail.endType !== 'convex') {
            options.startType = rail.startType;
            options.endType = rail.endType;
        }
    }
    return options;
}

// 現在のレイアウトを第1層JSON文字列として返す
function exportLayoutJSON() {
    const data = {
        format: 'plarail-layout',
        version: 1,
        units: { length: 'rail-length=80', z: 'layer', angle: 'deg' },
        rails: rails.map(rail => ({
            id: rail.id,
            type: layoutJSONRailType(rail),
            x: rail.x,
            y: rail.y,
            z: rail.z,
            angle: rail.angle,
            options: layoutJSONRailOptions(rail)
        }))
    };
    return JSON.stringify(data, null, 2);
}

// 第1層JSONを受け取り、現在のレイアウトを置き換える（置換方式）
// レール生成は既存の addRailByType 座標指定モードを再利用する
// （ショートカット読込と同じ生成経路）。
// 戻り値: 取り込んだレール数
function importLayoutJSON(json) {
    const data = (typeof json === 'string') ? JSON.parse(json) : json;
    if (!data || data.format !== 'plarail-layout' || !Array.isArray(data.rails)) {
        throw new Error('importLayoutJSON: plarail-layout 形式ではありません');
    }
    // 未知フィールド・derived層は読み飛ばす（前方互換）

    const historyToken = (typeof historyBeginSnapshot === 'function')
        ? historyBeginSnapshot() : null;
    // 現在のレイアウトをクリア（loadLayout と同じ初期化）
    rails.length = 0;
    railPlacementHistory = [];
    railProgression.rail = null;
    railProgression.endpointIndex = 1;
    railProgression.isReversed = false;
    LastselectedShape = null;
    selectedShape = null;
    selectedEndpoint = null;
    if (typeof closeFsMenu === 'function') closeFsMenu();
    // 保存ファイル読込時は階層表示を全階層表示へリセットする
    if (typeof resetLayerDisplay === 'function') resetLayerDisplay();
    else { activeLayer = -1; lastSingleLayer = -1; }

    for (const entry of data.rails) {
        const options = {
            ...(entry.options || {}),
            x: entry.x,
            y: entry.y,
            z: entry.z ?? 0,
            angle: entry.angle ?? 0
        };
        // getRailOptions() と addRailByType のキー名の不一致を吸収する
        // R17: options.ThreewayType → addRailByType は options.type を見る
        if (entry.type === 'r17' && options.type === undefined && options.ThreewayType !== undefined) {
            options.type = options.ThreewayType;
        }
        const type = (entry.type === 'customCurve') ? 'curve' : entry.type;

        const before = rails.length;
        if (typeof historySuppress === 'function') {
            historySuppress(() => addRailByType(
                (typeof historyNormalizeRailType === 'function')
                    ? historyNormalizeRailType(type) : type, options));
        } else {
            addRailByType(type, options);
        }
        if (rails.length === before) {
            console.error('importLayoutJSON: レール生成失敗', entry);
            continue;
        }
        // id を保存時の値に戻す（addRailByType は連番で新規採番するため）
        const rail = rails[rails.length - 1];
        if (entry.id !== undefined && rail.id !== entry.id) {
            rail.id = entry.id;
            // components の id は rail.id から派生するので再構築する
            if (rail._dirty !== undefined) rail._dirty = true;
            if (typeof rail._sync === 'function') rail._sync();
            const hist = railPlacementHistory[railPlacementHistory.length - 1];
            if (hist) hist.id = entry.id;
        }
    }

    // 読込後の最上階に合わせて階層表示UIも更新する（全階層表示のまま）
    if (typeof resetLayerDisplay === 'function') resetLayerDisplay();
    if (typeof historyBumpRailIdCounter === 'function') {
        historyBumpRailIdCounter();
    }
    if (typeof historyCommitSnapshot === 'function') {
        historyCommitSnapshot(historyToken);
    }
    drawAll();
    return rails.length;
}

// ========================================
// UI連携（最小限）
// 既存のテキストエリア layoutData を共用し、
// ショートカット形式の生成/読込ボタンの隣にJSON用ボタンを置く
// ========================================
(function setupLayoutJSONUI() {
    const exportBtn = document.getElementById('exportLayoutJSON');
    const importBtn = document.getElementById('importLayoutJSON');
    const textArea = document.getElementById('layoutData');
    if (!exportBtn || !importBtn || !textArea) return;

    exportBtn.addEventListener('click', () => {
        textArea.value = exportLayoutJSON();
        if (typeof showStatus === 'function') showStatus('JSONを生成しました');
    });
    importBtn.addEventListener('click', () => {
        try {
            const count = importLayoutJSON(textArea.value.trim());
            if (typeof showStatus === 'function') showStatus(`JSONから${count}本のレールを読み込みました`);
        } catch (e) {
            console.error('JSON読み込みエラー:', e);
            if (typeof showStatus === 'function') showStatus('JSONの読み込みに失敗しました');
        }
    });
})();
