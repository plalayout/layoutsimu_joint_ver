// ========================================
// ショートカット形式の保存/読込
// ========================================

// レールをショートカット文字列に変換

// レイアウトをショートカット形式で保存
// ========================================
// キーボードショートカットシステム
// ========================================

// ショートカット定義（ジョイント・1/4は凸凹を区別）
const railShortcuts = {
    // 基本レール（1文字）
    'S': { type: 'straight' },
    'R': { type: 'curve', options: { direction: 'right' } },
    'L': { type: 'curve', options: { direction: 'left' } },
    'H': { type: 'halfStraight' },
    
    // 情景部品（F系列: F＋商品番号。踏切・トンネル・鉄橋も同規則）
    'F28': { type: 'stationJ28', options: {} },
    // 自動のりかえ駅は商品番号が確認できないためFA（A=Automatic）
    'FA': { type: 'stationAutoTransfer', options: {} },
    // J-04鉄橋。単線は終端付きF04.で符号化する（F04+DS等を
    // F04D+Sと誤読しないため、2026-12-25緊急修正）。
    // 旧文字列互換のため終端なしF04も単線鉄橋として読む。
    // ただし旧方式で作られたF04DS（単線鉄橋+複線直線）は
    // 文字列だけでは区別できず、複線鉄橋+直線として読まれる。
    'F04.': { type: 'bridgeJ04Single', options: { doubleTrack: false } },
    'F04': { type: 'bridgeJ04Single', options: { doubleTrack: false } },
    'F04D': { type: 'bridgeJ04Double', options: { doubleTrack: true } },

    // フラグ / 凹凹アダプター
    'N':  { type: 'flag',          options: { breakGroup: false } },
    'Nb': { type: 'flag',          options: { breakGroup: true  } },
    'Na': { type: 'concavejoint',  options: {} },

    // S字レール
    'Zr': { type: 'slide', options: { reversed: false } },
    'Zl': { type: 'slide', options: { reversed: true } },
    
    // 外カーブ
    'Or': { type: 'outerCurve', options: { direction: 'right' } },
    'Ol': { type: 'outerCurve', options: { direction: 'left' } },
    
    // 倍長レール
    'BS': { type: 'doubleStraight' },
    'Br': { type: 'doubleLengthCurve', options: { direction: 'right' } },
    'Bl': { type: 'doubleLengthCurve', options: { direction: 'left' } },

    //坂レール
    'GS.': { type: 'slopeStr',   options: { reversed: false } },
    'GSv': { type: 'slopeStr',   options: { reversed: true  } },
    'GCA': { type: 'slopeCurve', options: { type: 'A' } },
    'GCB': { type: 'slopeCurve', options: { type: 'B' } },

    
    // 1/4レール（凸凸と凹凹を区別）
    'Q.': { type: 'quarterStraight' },
    'Qv': { type: 'quarterConvex' },
    'Qc': { type: 'quarterConcave' },
    
    // ジョイント（ユーザー入力はJのみ、Jv/Jcは保存データ読込用）
    'J': { type: 'joint' }, // 入力時に自動判定
    'Jv': { type: 'jointConvex' },  // 保存データ読込専用
    'Jc': { type: 'jointConcave' }, // 保存データ読込専用
    
    // 複線系
    'DS': { type: 'doubleTrack' },
    'Dr': { type: 'doubleCurve', options: { direction: 'right' } },
    'Dl': { type: 'doubleCurve', options: { direction: 'left' } },
    'DC.': { type: 'doubleCrossover', options: { reversed: false } },
    'DCv': { type: 'doubleCrossover', options: { reversed: true } },
    
    // 複線ターンアウト
    'DOl.': { type: 'doubleTurnout', options: { direction: 'left', reversed: false } },
    'DOlv': { type: 'doubleTurnout', options: { direction: 'left', reversed: true } },
    'DOr.': { type: 'doubleTurnout', options: { direction: 'right', reversed: false } },
    'DOrv': { type: 'doubleTurnout', options: { direction: 'right', reversed: true } },
    
    // ポイント系 - ターンアウト
    'POl.': { type: 'turnout', options: { direction: 'left', type: 'R' } },
    'POlv': { type: 'turnout', options: { direction: 'left', type: 'L' } },
    'POr.': { type: 'turnout', options: { direction: 'right', type: 'R' } },
    'POrv': { type: 'turnout', options: { direction: 'right', type: 'L' } },
    
    // ポイント系 - 8の字
    'PEr.': { type: 'figure8', options: { type: 'R', direction: 'left' } },
    'PErv': { type: 'figure8', options: { type: 'R', direction: 'right'} },
    'PEl.': { type: 'figure8', options: { type: 'L', direction: 'left'} },
    'PElv': { type: 'figure8', options: { type: 'L', direction: 'right' } },
    
    // ポイント系 - 三角・十字・Uターン
    'PT.': { type: 'r30', options: { reversed: false } },
    'PTv': { type: 'r30', options: { reversed: true } },
    'PC.': { type: 'crossPoint', options: { reversed: false } },
    'PCv': { type: 'crossPoint', options: { reversed: true } },
    'PUu': { type: 'uturn', options: { type: 'U' } },
    'PUv': { type: 'uturn', options: { type: 'V' } },
    
    // ポイント系 - R-13単複
    'P3a.': { type: 'r13', options: { type: 'A', direction: 'right' } },
    'P3al': { type: 'r13', options: { type: 'A', direction: 'left' } },
    'P3b.': { type: 'r13', options: { type: 'B', direction: 'right' } },
    'P3bl': { type: 'r13', options: { type: 'B', direction: 'left' } },
    
    // ポイント系 - R-22 Y字
    'P2a.': { type: 'r22', options: { type: 'A', reversed: false } },
    'P2av': { type: 'r22', options: { type: 'A', reversed: true } },
    'P2b.': { type: 'r22', options: { type: 'B', reversed: false } },
    'P2bv': { type: 'r22', options: { type: 'B', reversed: true } },
    
    // ポイント系 - R-15複線幅広
    'P5a.': { type: 'r15', options: { type: 'A', reversed: false } },
    'P5av': { type: 'r15', options: { type: 'A', reversed: true } },
    'P5b.': { type: 'r15', options: { type: 'B', reversed: false } },
    'P5bv': { type: 'r15', options: { type: 'B', reversed: true } },
    
    // ポイント系 - R-17三方向
    'P7al': { type: 'r17', options: { type: 'A', direction: 'left' } },
    'P7ar': { type: 'r17', options: { type: 'A', direction: 'right' } },
    'P7bl': { type: 'r17', options: { type: 'B', direction: 'left' } },
    'P7br': { type: 'r17', options: { type: 'B', direction: 'right' } }
};

// ショートカット入力バッファ
let shortcutBuffer = '';
let shortcutTimeout = null;

// キーボードイベントリスナー
document.addEventListener('keydown', (e) => {
    // 入力フィールドやテキストエリアでは無効化
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        return;
    }
    
    // undo/redo（Ctrl/Cmd+Z、Ctrl+Shift+Z、Ctrl+Y）
    if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'z') {
            e.preventDefault();
            if (e.shiftKey) {
                if (typeof historyRedo === 'function') historyRedo();
            } else {
                if (typeof historyUndo === 'function') historyUndo();
            }
        } else if (key === 'y') {
            e.preventDefault();
            if (typeof historyRedo === 'function') historyRedo();
        }
        return;
    }
    
    // Enterキー: バッファを実行
    if (e.key === 'Enter') {
        e.preventDefault();
        if (shortcutBuffer.length > 0) {
            executeShortcutBuffer(shortcutBuffer);
            shortcutBuffer = '';
            updateShortcutDisplay();
        }
        return;
    }
    
    // Escapeキー: バッファをクリア
    if (e.key === 'Escape') {
        e.preventDefault();
        shortcutBuffer = '';
        updateShortcutDisplay();
        return;
    }
    
    // Backspaceキー: 最後の文字を削除
    if (e.key === 'Backspace') {
        e.preventDefault();
        shortcutBuffer = shortcutBuffer.slice(0, -1);
        updateShortcutDisplay();
        return;
    }
    
    // 通常の文字入力
    if (e.key.length === 1) {
        e.preventDefault();
        shortcutBuffer += e.key;
        updateShortcutDisplay();
        
        // タイムアウトをリセット（3秒後に自動クリア）
        clearTimeout(shortcutTimeout);
        shortcutTimeout = setTimeout(() => {
            if (shortcutBuffer.length > 0) {
                shortcutBuffer = '';
                updateShortcutDisplay();
            }
        }, 3000);
    }
});

// ショートカット実行
function executeShortcutBuffer(input) {
    // @座標指定で始まる入力は保存レイアウトの読込として扱い、
    // 階層表示を全階層表示へリセットする（2026-12-20plalayout指示）。
    // 保存形式（saveLayoutAsShortcut）は @x,y,angle: で始まる。
    // @なしの通常ショートカットは編集中のレール追加なので、
    // 単階層表示のまま置けるよう階層表示は変えない。
    if (typeof input === 'string' && input.trimStart().startsWith('@') &&
        typeof resetLayerDisplay === 'function') {
        resetLayerDisplay();
    }
    let i = 0;
    
    while (i < input.length) {
        // 座標指定モード: @x,y,angle: または @x,y,anglev:
        if (input[i] === '@') {
            i++; // @をスキップ
            
            const colonIndex = input.indexOf(':', i);
            if (colonIndex === -1) {
                console.error('座標指定エラー: ":" が見つかりません');
                break;
            }
            
            const coordStr = input.substring(i, colonIndex);
            
            // 末尾の 'v' は凹進行フラグ
            const isReversed = coordStr.endsWith('v');
            const cleanCoord = isReversed ? coordStr.slice(0, -1) : coordStr;
            const coords = cleanCoord.split(',');
            
            if (coords.length < 3) {
                console.error('座標指定エラー: x,y,angle が必要です');
                break;
            }
            
            const x = parseFloat(coords[0]);
            const y = parseFloat(coords[1]);
            const angle = parseFloat(coords[2]);
            // z値（省略時は0）
            let startZ = 0;
            for (let pi = 3; pi < coords.length; pi++) {
                if (coords[pi].startsWith('z')) {
                    startZ = parseFloat(coords[pi].slice(1));
                }
            }
            i = colonIndex + 1;
            
            // 最初のショートカットのみ座標指定で配置
            let firstInGroup = true;
            
            while (i < input.length && input[i] !== '@') {
                // 分岐記号 [n] の検出
                let epsIndex = null; // 無印=eps[0]（凹）入口の通常進行
                if (input[i] === '[') {
                    const closeBracket = input.indexOf(']', i);
                    if (closeBracket !== -1) {
                        epsIndex = parseInt(input.substring(i + 1, closeBracket));
                        i = closeBracket + 1;
                    }
                }
                
                let matched = false;
                for (let len = Math.min(5, input.length - i); len >= 1; len--) {
                    const candidate = input.substring(i, i + len);
                    if (railShortcuts[candidate]) {
                        const sc = railShortcuts[candidate];
                        let skipLen = len;
                        // {label} があれば読み取る
                        let customLabel = null;
                        if (input[i + len] === '{') {
                            const closeIdx = input.indexOf('}', i + len + 1);
                            if (closeIdx !== -1) {
                                customLabel = input.substring(i + len + 1, closeIdx);
                                skipLen = closeIdx + 1 - i;
                            }
                        }
                        if (firstInGroup) {
                            // 座標指定でレール配置
                            const railOptions = {
                                ...sc.options,
                                x: x,
                                y: y,
                                angle: angle,
                                z: startZ,         // z値をオプションに追加
                                isReversed: isReversed,
                                ...(customLabel !== null ? { label: customLabel } : {})
                            };
                            addRailByType(sc.type, railOptions);
                            firstInGroup = false;
                        } else {
                            placeRailWithEps(candidate, sc, epsIndex,
                                customLabel !== null ? { label: customLabel } : {});
                        }
                        i += skipLen;
                        matched = true;
                        break;
                    }
                }
                if (!matched) {
                    console.warn(`未知のショートカット: ${input[i]}`);
                    i++;
                }
            }
        } else {
            // 通常の連続配置モード
            // 分岐記号 [n] の検出
            let epsIndex = null; // 無印=eps[0]（凹）入口の通常進行
            if (input[i] === '[') {
                const closeBracket = input.indexOf(']', i);
                if (closeBracket !== -1) {
                    epsIndex = parseInt(input.substring(i + 1, closeBracket));
                    i = closeBracket + 1;
                }
            }
            
            let matched = false;
            for (let len = Math.min(5, input.length - i); len >= 1; len--) {
                const candidate = input.substring(i, i + len);
                if (railShortcuts[candidate]) {
                    const sc = railShortcuts[candidate];
                    let skipLen = len;
                    let customLabel = null;
                    if (input[i + len] === '{') {
                        const closeIdx = input.indexOf('}', i + len + 1);
                        if (closeIdx !== -1) {
                            customLabel = input.substring(i + len + 1, closeIdx);
                            skipLen = closeIdx + 1 - i;
                        }
                    }
                    placeRailWithEps(candidate, sc, epsIndex,
                        customLabel !== null ? { label: customLabel } : {});
                    i += skipLen;
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                console.warn(`未知のショートカット: ${input[i]}`);
                i++;
            }
        }
    }
    
    drawAll();
}

// epsIndexを指定してレールを配置
// 無印(null): eps[0]（凹）入口の通常進行。現在の進行状態のまま置く。
// [1]: eps[1]（凸）入口の逆進行配置。保存側は入口がeps[1]の
//   レールに一律[1]を付けるため、無印と区別して復号する。
//   進行状態が凹マーカー（isReversed）でない場合は、直前レールの
//   eps[0]（凹）を接続先とする凹進行へ切り替えてから置く。
//   既に凹進行中（凹凹レール等の後）なら現在のマーカーを保つ。
//   ただしeps[1]自体が凹のレール（旗N/Nb、Qc、Jc、Uターン）は
//   凸マーカーからの通常配置でeps[1]入口になるため切り替えない。
// [2]以降: 分岐先対応。直前レールのその端点を接続先にする。
function placeRailWithEps(candidate, sc, epsIndex, extraOptions = {}) {
    if (epsIndex === 1) {
        const entryIsConcave = ['N', 'Nb', 'Qc', 'Jc', 'PUu', 'PUv'].includes(candidate);
        if (!entryIsConcave && !railProgression.isReversed && railProgression.rail) {
            railProgression.endpointIndex = 0;
            railProgression.isReversed = true;
        }
        if (candidate === 'J') {
            addJointRail(railProgression.isReversed);
        } else if (candidate === 'Jv') {
            addJointRail(true);  // Jv → 凸凸
        } else if (candidate === 'Jc') {
            addJointRail(false); // Jc → 凹凹
        } else {
            addRailByType(sc.type, { ...(sc.options || {}), ...extraOptions });
        }
    } else if (epsIndex !== null) {
        // eps1以外への接続：railProgressionのendpointIndexを変更
        const savedIndex = railProgression.endpointIndex;
        railProgression.endpointIndex = epsIndex;
        
        if (candidate === 'J') {
            addJointRail(railProgression.isReversed);
        } else if (candidate === 'Jv') {
            addJointRail(true);  // Jv → 凸凸
        } else if (candidate === 'Jc') {
            addJointRail(false); // Jc → 凹凹
        } else {
            addRailByType(sc.type, { ...(sc.options || {}), ...extraOptions });
        }
        
        railProgression.endpointIndex = savedIndex;
    } else {
        if (candidate === 'J') {
            addJointRail(railProgression.isReversed);
        } else if (candidate === 'Jv') {
            addJointRail(true);  // Jv → 凸凸
        } else if (candidate === 'Jc') {
            addJointRail(false); // Jc → 凹凹
        } else {
            addRailByType(sc.type, { ...(sc.options || {}), ...extraOptions });
        }
    }
}

// 座標指定でレールを配置（全レールタイプ対応）

// ショートカット表示エリアの更新
function updateShortcutDisplay() {
    let display = document.getElementById('shortcutDisplay');
    if (!display) {
        // 表示エリアを作成
        display = document.createElement('div');
        display.id = 'shortcutDisplay';
        display.style.position = 'fixed';
        display.style.bottom = '10px';
        display.style.right = '10px';
        display.style.background = 'rgba(0, 0, 0, 0.8)';
        display.style.color = 'white';
        display.style.padding = '10px 15px';
        display.style.borderRadius = '5px';
        display.style.fontFamily = 'monospace';
        display.style.fontSize = '16px';
        display.style.zIndex = '10000';
        display.style.display = 'none';
        document.body.appendChild(display);
    }
    
    if (shortcutBuffer.length > 0) {
        display.textContent = `入力: ${shortcutBuffer}_ (Enter: 実行 / Esc: クリア)`;
        display.style.display = 'block';
    } else {
        display.style.display = 'none';
    }
}

console.log('キーボードショートカットシステム初期化完了');
console.log('使い方: S, R, L などを入力してEnterキーで配置');

// ========================================
// ショートカット形式の保存/読込
// ========================================

// レールをショートカットに変換
function railToShortcut(rail) {
	return rail.toShortcut();
}

// 連続判定（シンプル版）
// ショートカット形式で保存（接続状態ベース）
// ========================================
// メイン保存関数
// ========================================
function saveLayoutAsShortcut() {
    if (rails.length === 0) return '';
    
    console.log('=== saveLayoutAsShortcut 開始 ===');
    console.log('総レール数:', rails.length);
    
    const clusters = buildAllClusters();
    console.log('クラスタ数:', clusters.length);
    
    let result = '';
    
    for (let clusterIndex = 0; clusterIndex < clusters.length; clusterIndex++) {
        const cluster = clusters[clusterIndex];
        console.log(`\n--- クラスタ ${clusterIndex + 1} (${cluster.length}レール) ---`);
        console.log('レールID:', cluster.map(r => r.id).join(', '));
        
        let segmentCount = 0;
        while (cluster.length > 0) {
            segmentCount++;
            console.log(`  セグメント ${segmentCount} 開始 (残り${cluster.length}レール)`);
            
            const segment = serializeOneSegment(cluster);
            console.log(`  セグメント ${segmentCount} 完了: ${segment}`);
            console.log(`  残りレール:`, cluster.map(r => r.id).join(', ') || 'なし');
            
            result += segment;
        }
    }
    
    console.log('\n=== 最終結果 ===');
    console.log(result);
    console.log('=== saveLayoutAsShortcut 終了 ===\n');
    
    return result;
}

// ========================================
// フェーズ1: クラスタ構築
// ========================================

// 全レールをクラスタに分割
function buildAllClusters() {
    const remainingRails = [...rails];
    const clusters = [];
    
    console.log('クラスタ構築開始');
    
    while (remainingRails.length > 0) {
        const startRail = remainingRails[0];
        console.log(`  起点レール: ${startRail.id} (残り${remainingRails.length})`);
        
        const cluster = buildSingleCluster(startRail, remainingRails);
        console.log(`  → クラスタ完成 (${cluster.length}レール):`, cluster.map(r => r.id).join(', '));
        
        clusters.push(cluster);
    }
    
    return clusters;
}

// 1つのクラスタを構築（幅優先探索）
function buildSingleCluster(startRail, remainingRails) {
    const cluster = [startRail];
    const visited = new Set([startRail.id]);
    const queue = [startRail];
    
    const index = remainingRails.findIndex(r => r.id === startRail.id);
    if (index !== -1) remainingRails.splice(index, 1);
    
    while (queue.length > 0) {
        const rail = queue.shift();
        const eps = rail.getEndpointsZ();
        
        // eps[0]とeps[1]のみを探索（eps[2]以降は別クラスタ）
        const maxEpsIndex = Math.min(eps.length, 2);
        
        for (let epIndex = 0; epIndex < maxEpsIndex; epIndex++) {
            const ep = eps[epIndex];
            
            for (let i = remainingRails.length - 1; i >= 0; i--) {
                const otherRail = remainingRails[i];
                if (visited.has(otherRail.id)) continue;
                
                const otherEps = otherRail.getEndpointsZ();
                for (let j = 0; j < otherEps.length; j++) {
                    // ★重要: 接続先もeps[0]またはeps[1]のみ
                    if (j >= 2) continue;
                    
                    if (isEndpointsConnected(ep, otherEps[j], rail, otherRail, cluster)) {
                        cluster.push(otherRail);
                        visited.add(otherRail.id);
                        queue.push(otherRail);
                        remainingRails.splice(i, 1);
                        break;
                    }
                }
                if (visited.has(otherRail.id)) break;
            }
        }
    }
    
    // ★重要: rails配列の順序でソート
    cluster.sort((a, b) => {
        const idxA = rails.findIndex(r => r.id === a.id);
        const idxB = rails.findIndex(r => r.id === b.id);
        return idxA - idxB;
    });
    
    return cluster;
}

// 角度差を0〜180°に正規化（累積角度2025°等でも正しく判定）
function normalizedAngleDiff(a1, a2) {
    let da = Math.abs(a1 - a2) % 360;
    if (da > 180) da = 360 - da;
    return da;
}

// 端点zが一致するか（編集側 areEndpointsConnected と同じ閾値0.01。zは0.25刻み）
// 螺旋で1周ごとに同じxyへ戻る違う階の端点を接続と誤認しないため
function endpointZMatches(ep1, ep2) {
    const z1 = ep1.z !== undefined ? ep1.z : 0;
    const z2 = ep2.z !== undefined ? ep2.z : 0;
    return Math.abs(z1 - z2) <= 0.01;
}

// 2つの端点が接続しているか判定（競合チェック付き）
function isEndpointsConnected(ep1, ep2, rail1, rail2, cluster) {
    const dx = Math.abs(ep1.x - ep2.x);
    const dy = Math.abs(ep1.y - ep2.y);
    const da = normalizedAngleDiff(ep1.angle, ep2.angle);
    
    const tolerance = 0.5;
    const angleTolerance = 5;
    
    if (dx >= tolerance || dy >= tolerance || da >= angleTolerance || !endpointZMatches(ep1, ep2)) {
        return false;
    }
    
    // ★重要: 凸と凹は必ず対になる
    // 凸→凸、凹→凹の接続は不可
    if (ep1.type === ep2.type) {
        return false; // 同じタイプ同士は接続できない
    }
    
    if (!cluster) {
        return true;
    }
    
    // ep1の位置に他の競合端点があるか
    const competitorsAtEp1 = findCompetingRails(ep1, rail1, cluster, tolerance, angleTolerance);
    if (competitorsAtEp1.length > 0) {
        if (!isClosestNeighbor(rail1, rail2, competitorsAtEp1, cluster)) {
            return false;
        }
    }
    
    // ep2の位置に他の競合端点があるか
    const competitorsAtEp2 = findCompetingRails(ep2, rail2, cluster, tolerance, angleTolerance);
    if (competitorsAtEp2.length > 0) {
        if (!isClosestNeighbor(rail2, rail1, competitorsAtEp2, cluster)) {
            return false;
        }
    }
    
    return true;
}

// 指定位置に接続可能な端点を持つ競合レールを探す
function findCompetingRails(targetEp, excludeRail, cluster, tolerance, angleTolerance) {
    const competitors = [];
    
    for (let rail of cluster) {
        if (rail.id === excludeRail.id) continue;
        
        const eps = rail.getEndpointsZ();
        for (let ep of eps) {
            const dx = Math.abs(ep.x - targetEp.x);
            const dy = Math.abs(ep.y - targetEp.y);
            const da = normalizedAngleDiff(ep.angle, targetEp.angle);
            
            // 座標が一致 かつ 凸凹が対応（異なる）
            if (dx < tolerance && dy < tolerance && da < angleTolerance && ep.type !== targetEp.type && endpointZMatches(ep, targetEp)) {
                competitors.push(rail);
                break;
            }
        }
    }
    
    return competitors;
}

// baseRailにとって、targetRailがcompetitorsの中で最も近い隣接レールか判定
function isClosestNeighbor(baseRail, targetRail, competitors, cluster) {
    // 元のrails配列でのインデックスを使用
    const baseIdx = rails.findIndex(r => r.id === baseRail.id);
    const targetIdx = rails.findIndex(r => r.id === targetRail.id);
    
    if (baseIdx === -1 || targetIdx === -1) {
        return true;
    }
    
    const targetDist = Math.abs(baseIdx - targetIdx);
    
    for (let competitor of competitors) {
        const competitorIdx = rails.findIndex(r => r.id === competitor.id);
        if (competitorIdx === -1) continue;
        
        const competitorDist = Math.abs(baseIdx - competitorIdx);
        
        if (competitorDist < targetDist) {
            return false;
        }
    }
    
    return true;
}

// ========================================
// フェーズ2: クラスタ内の開始点決定
// ========================================

// クラスタ内の未接続端点を探す
function findUnconnectedEndpoints(cluster) {
    const unconnectedConcave = [];
    const unconnectedConvex = [];
    
    for (let rail of cluster) {
        const eps = rail.getEndpointsZ();
        
 //       for (let i = 0; i < eps.length; i++) {
        for (let i = 0; i < 2; i++) {//eps[0],eps[1]以外は無視
            const ep = eps[i];
            
            // この端点に接続可能な全てのレールを見つける
            const candidates = [];
            
            for (let otherRail of cluster) {
                if (otherRail.id === rail.id) continue;
                
                const otherEps = otherRail.getEndpointsZ();
                for (let j = 0; j < otherEps.length; j++) {
                    // 座標・角度・凸凹のチェックのみ（競合チェックなし）
                    const dx = Math.abs(ep.x - otherEps[j].x);
                    const dy = Math.abs(ep.y - otherEps[j].y);
                    const da = normalizedAngleDiff(ep.angle, otherEps[j].angle);
                    
                    if (dx < 0.5 && dy < 0.5 && da < 5 && ep.type !== otherEps[j].type && endpointZMatches(ep, otherEps[j])) {
                        candidates.push(otherRail);
                        break; // 同じレールの複数端点は1回だけ
                    }
                }
            }
            
            // 候補がある場合、最も配列順序が近いレールとのみ接続していると判定
            if (candidates.length > 0) {
                const railIdx = rails.findIndex(r => r.id === rail.id);
                let minDist = Infinity;
                let closestRail = null;
                
                for (let candidate of candidates) {
                    const candidateIdx = rails.findIndex(r => r.id === candidate.id);
                    const dist = Math.abs(railIdx - candidateIdx);
                    if (dist < minDist) {
                        minDist = dist;
                        closestRail = candidate;
                    }
                }
                
                // 最も近いレール以外の候補は無視 = その端点は未接続扱い
                if (candidates.length > 1) {
                    // 複数候補がある = 最も近いもの以外は接続していない
                    // → この端点は未接続として扱う
                    const point = { rail, epsIndex: i };
                    if (ep.type === 'concave') {
                        unconnectedConcave.push(point);
                    } else {
                        unconnectedConvex.push(point);
                    }
                }
                // 候補が1つだけ = 確実に接続している（未接続ではない）
            } else {
                // 候補が0 = 確実に未接続
                const point = { rail, epsIndex: i };
                if (ep.type === 'concave') {
                    unconnectedConcave.push(point);
                } else {
                    unconnectedConvex.push(point);
                }
            }
        }
    }
    
    return { unconnectedConcave, unconnectedConvex };
}

// クラスタの開始点を決定
function determineStartPoint(cluster) {
    const { unconnectedConcave, unconnectedConvex } = findUnconnectedEndpoints(cluster);
    
    console.log(`    未接続凹: ${unconnectedConcave.length}個`, 
                unconnectedConcave.map(p => `${p.rail.id}[${p.epsIndex}]`).join(', '));
    console.log(`    未接続凸: ${unconnectedConvex.length}個`,
                unconnectedConvex.map(p => `${p.rail.id}[${p.epsIndex}]`).join(', '));
    
    if (unconnectedConcave.length > 0) {
        // ケースA: 凹端点あり → そこから通常進行で開始（vフラグなし）
        const start = { ...unconnectedConcave[0], isReversed: false };
        console.log(`    → ケースA: 凹端点 ${start.rail.id}[${start.epsIndex}] (通常進行)`);
        return start;
        
    } else if (unconnectedConvex.length > 0) {
        // ケースB: 凸端点のみ → そこから凹進行で開始（vフラグ付き）
        const start = { ...unconnectedConvex[0], isReversed: true };
        console.log(`    → ケースB: 凸端点 ${start.rail.id}[${start.epsIndex}] (凹進行・vフラグ)`);
        return start;
        
    } else {
        // ケースC: ループ → 先頭レールの凹端点から通常進行
        const firstRail = cluster[0];
        const eps = firstRail.getEndpointsZ();
        
        for (let i = 0; i < eps.length; i++) {
            if (eps[i].type === 'concave') {
                console.log(`    → ケースC: ループ ${firstRail.id}[${i}] (凹・通常進行)`);
                return { rail: firstRail, epsIndex: i, isReversed: false };
            }
        }
        
        console.log(`    → ケースC: ループ ${firstRail.id}[0] (通常進行)`);
        return { rail: firstRail, epsIndex: 0, isReversed: false };
    }
}

// ========================================
// フェーズ3: 1セグメントの文字列化（DFS）
// ========================================

// 1つのセグメントをシリアライズ（clusterを破壊的に消費）
function serializeOneSegment(cluster) {
    const startPoint = determineStartPoint(cluster);
    const { rail: startRail, epsIndex: startEpsIndex, isReversed } = startPoint;
    
    const x = startRail.x.toFixed(1);
    const y = startRail.y.toFixed(1);
    const angle = ((Math.round(startRail.angle) % 360) + 360) % 360;
    const vFlag = isReversed ? 'v' : '';
    const shortcut = startRail.toShortcut();
    const z = startRail.z !== 0 ? `,z${startRail.z.toFixed(2)}` : '';
    let result = `@${x},${y},${angle}${vFlag}${z}:${shortcut}`;
    console.log(`    開始: ${startRail.id}[${startEpsIndex}から] → ${result}`);
    
    const startIndex = cluster.findIndex(r => r.id === startRail.id);
    if (startIndex !== -1) cluster.splice(startIndex, 1);
    
    const visited = new Set([startRail.id]);
    
    // 開始レールから最初の接続を探す（開始epsIndexは除外）
    let currentRail = startRail;
    let stepCount = 0;
    
    // 最初の接続を探す（開始端点を除外）
    const firstConnection = findNextConnectionExcluding(currentRail, cluster, visited, startEpsIndex);
    
    if (!firstConnection) {
        // 開始レールだけで終了（孤立レール）
        return result;
    }
    
    // DFSで辿る（最初の接続から開始）
    const { rail: firstRail, epsIndex: firstEpsIndex } = firstConnection;
    
    if (firstEpsIndex >= 2) {
        // 分岐への接続 → このセグメントは開始レールだけ
        return result;
    }
    
    // 最初のレールを追加
    const firstShortcut = firstRail.toShortcut();
    const firstText = firstEpsIndex === 0 ? firstShortcut : `[${firstEpsIndex}]${firstShortcut}`;
    result += firstText;
    console.log(`      [${++stepCount}] ${currentRail.id} → ${firstRail.id}[${firstEpsIndex}] : ${firstText}`);
    
    const firstIndex = cluster.findIndex(r => r.id === firstRail.id);
    if (firstIndex !== -1) cluster.splice(firstIndex, 1);
    
    visited.add(firstRail.id);
    const stack = [{ rail: firstRail, enteredFrom: firstEpsIndex }];
    
    while (stack.length > 0) {
        const { rail: currentRail, enteredFrom } = stack[stack.length - 1];
        
        const nextConnection = findNextConnectionExcluding(currentRail, cluster, visited, enteredFrom);
        
        if (!nextConnection) {
            console.log(`      [${++stepCount}] ${currentRail.id} から接続なし → pop`);
            stack.pop();
            continue;
        }
        
        const { rail: nextRail, epsIndex: nextEpsIndex } = nextConnection;
        
        if (nextEpsIndex >= 2) {
            console.log(`      [${++stepCount}] ${currentRail.id} → ${nextRail.id}[${nextEpsIndex}] (分岐) → 中断`);
            stack.pop();
            continue;
        }
        
        const nextShortcut = nextRail.toShortcut();
        // 通常接続: eps[0]（凹）から入る場合
        // 分岐接続: eps[1]以降から入る場合
        const addText = nextEpsIndex === 0 ? nextShortcut : `[${nextEpsIndex}]${nextShortcut}`;
        result += addText;
        console.log(`      [${++stepCount}] ${currentRail.id} → ${nextRail.id}[${nextEpsIndex}] : ${addText}`);
        
        const nextIndex = cluster.findIndex(r => r.id === nextRail.id);
        if (nextIndex !== -1) cluster.splice(nextIndex, 1);
        
        visited.add(nextRail.id);
        stack.push({ rail: nextRail, enteredFrom: nextEpsIndex });
    }
    
    return result;
}

// 現在のレールから次の接続を探す（特定の端点を除外）
function findNextConnectionExcluding(currentRail, cluster, visited, excludeEpsIndex) {
    const eps = currentRail.getEndpointsZ();
    
    for (let i = 0; i < eps.length; i++) {
        // 入口端点はスキップ
        if (i === excludeEpsIndex) continue;
        
        const ep = eps[i];
        
        for (let otherRail of cluster) {
            if (visited.has(otherRail.id)) continue;
            
            const otherEps = otherRail.getEndpointsZ();
            for (let j = 0; j < otherEps.length; j++) {
                if (isEndpointsConnected(ep, otherEps[j], currentRail, otherRail, cluster)) {
                    return { rail: otherRail, epsIndex: j };
                }
            }
        }
    }
    
    return null;
}

// 現在のレールから次の接続を探す（旧版・互換性のため残す）

// 一括追加（S/R/L）ボタン: 1本ずつ追加され、undoも1本ずつ
document.getElementById('addRails').addEventListener('click', () => {
    const input = document.getElementById('railInput').value.trim();
    if (input) {
        executeShortcutBuffer(input);
    }
});

// テキストボックスからのショートカット実行
document.getElementById('executeShortcut').addEventListener('click', () => {
    const input = document.getElementById('shortcutInput').value.trim();
    if (input) {
        executeShortcutBuffer(input);
    }
});

// テキストボックスのクリア
document.getElementById('clearShortcut').addEventListener('click', () => {
    document.getElementById('shortcutInput').value = '';
});

// テキストボックスでEnterキーを押したら実行
document.getElementById('shortcutInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        document.getElementById('executeShortcut').click();
    }
});

