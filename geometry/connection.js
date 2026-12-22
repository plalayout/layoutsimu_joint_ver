// 端点が複線ペアに属しているか判定
function isDoubleEndpoint(rail, ep) {
    if (!rail || !rail.endpointPairs || !ep) return false;
    // ep.id は "${railId}-N" の形式、末尾の番号を取得
    const match = ep.id && ep.id.match(/-(\d+)$/);
    if (!match) return false;
    const epNum = parseInt(match[1]);
    return rail.endpointPairs.some(pair => pair.includes(epNum));
}



let groupMoveEnabled = false;
let draggingGroup = null;
let ghostOffset = null;   // グループ移動中のゴーストオフセット {dx, dy}
let ghostBaseX = 0, ghostBaseY = 0;  // ドラッグ基準位置（dragging.x/yを汚さない）

// 2つの端点が接続されているか判定（厳格な条件）
function areEndpointsConnected(ep1, ep2) {
    const dx = ep1.x - ep2.x;
    const dy = ep1.y - ep2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    // 距離チェック: 厳格に（2px以内）
    if (distance > 2) return false;

    const z1 = ep1.z;
    const z2 = ep2.z;
    if (z1 !== undefined && z2 !== undefined) {
        if (Math.abs(z1 - z2) > 0.01) return false;
    }

    // 端点タイプを取得（typeプロパティまたはIDから判定）
    // 奇数(1,3,5,7)=凹(concave)、偶数(2,4,6,8)=凸(convex)
    const getEndpointType = (ep) => {
        if (ep.type) return ep.type;
        const lastChar = ep.id.slice(-1);
        const num = parseInt(lastChar);
        if (!isNaN(num)) {
            return num % 2 === 1 ? 'concave' : 'convex';
        }
        return null;
    };
    
    const ep1Type = getEndpointType(ep1);
    const ep2Type = getEndpointType(ep2);
    
    // 凹と凸のペアでなければ接続しない
    const validPair = (ep1Type === 'concave' && ep2Type === 'convex') || 
                      (ep1Type === 'convex' && ep2Type === 'concave');
    if (!validPair) return false;
    
    // 角度差を計算
    let angleDiff = Math.abs(ep1.angle - ep2.angle);
    angleDiff = angleDiff % 360;
    if (angleDiff > 180) angleDiff = 360 - angleDiff;
    
    // 角度が同じ（0度±5度）なら接続
    const sameDirection = angleDiff < 5;
    return sameDirection;
}

// 2つの端点がスナップ可能か判定（緩い条件）
function canSnapEndpoints(ep1, ep2) {
    const dx = ep1.x - ep2.x;
    const dy = ep1.y - ep2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    // 距離チェック: 20px以内
    if (distance > 20) return false;
    
    // 端点タイプを取得
    const getEndpointType = (ep) => {
        if (ep.type) return ep.type;
        const lastChar = ep.id.slice(-1);
        const num = parseInt(lastChar);
        if (!isNaN(num)) {
            return num % 2 === 1 ? 'concave' : 'convex';
        }
        return null;
    };
    
    const ep1Type = getEndpointType(ep1);
    const ep2Type = getEndpointType(ep2);
    
    // 凹と凸のペアでなければスナップ不可
    const validPair = (ep1Type === 'concave' && ep2Type === 'convex') || 
                      (ep1Type === 'convex' && ep2Type === 'concave');
    if (!validPair) return false;
    
    // zの扱い（接続/位置合わせ/不可）は snapKindForEndpoints で判定する

    // 角度差を計算
    let angleDiff = Math.abs(ep1.angle - ep2.angle);
    angleDiff = angleDiff % 360;
    if (angleDiff > 180) angleDiff = 360 - angleDiff;
    

    // -90度～+90度以内（90度未満）ならスナップ可能
    const validAngle = angleDiff < 90;
    return validAngle;
}


// 端点がニュー坂／坂曲線の上部側（高い側）の末端かどうか。
// 階層間を移動できる唯一の例外接続先（2026-12-20仕様、全階層表示でも同じ）。
function isSlopeUpperEndpoint(rail, ep) {
    if (!rail || !ep) return false;
    if (rail.railType !== 'slopeStr' && rail.railType !== 'slopeCurve') return false;
    if (typeof rail.getUpperEndpointIndex !== 'function') return false;
    const upper = rail.getEndpointsZ()[rail.getUpperEndpointIndex()];
    return !!upper && upper.id === ep.id;
}

// スナップ候補の種別判定
// 基本（2026-12-18仕様）: 表示範囲 n〜n+0.75、同じ階接続優先、
// 下階は位置合わせのみ（本体を挟む場合は findSnapCandidate 側で除外）。
// 追加（2026-12-20仕様）: 基本的に階層間を移動しない。
// 下から上への持ち上げ接続は、ニュー坂・坂曲線の上部側末端へ
// 接続するときだけ例外として許可し、上の階層へ移る。
// この制限は単階層表示だけでなく全階層表示にも適用する
// （2026-12-20plalayout決定: 全階層でも階層跨ぎは制限、末端のみ例外）。
// 追加（2026-12-20plalayout指示）: 同じ階層（所属階が同じ）のレールは
// 接続先レールの高さに合わせる。例: 3/4階のレールを1/4階のレールへ
// 接続したら接続側が1/4階へ調整される（逆方向も同様）。これは同じ
// 階層内での高さ合わせであり、階層を跨ぐ移動ではないため、高さ差が
// その階の範囲（0/4〜3/4、最大3/4）を超える場合は対象にしない。
// 戻り値: 'connect'（接続） | 'align'（下の階層への位置合わせのみ） | null
function snapKindForEndpoints(movingEp, targetEp, targetRail = null, movingRail = null) {
    const mz = movingEp.z ?? 0;
    const tz = targetEp.z ?? 0;
    const span = (typeof LAYER_DISPLAY_SPAN !== 'undefined') ? LAYER_DISPLAY_SPAN : 0.75;
    const inDisplay = activeLayer < 0 ||
        (tz >= activeLayer - 0.01 && tz <= activeLayer + span + 0.01);
    const slopeUpper = isSlopeUpperEndpoint(targetRail, targetEp);
    const sameFloor = !!(movingRail && targetRail &&
        typeof movingRail.getFloorZ === 'function' &&
        typeof targetRail.getFloorZ === 'function' &&
        movingRail.getFloorZ() === targetRail.getFloorZ());
    // 同じ高さ: 接続（最優先）。坂の上部側末端は表示範囲の外
    // （上の階の0/4）でも接続できる。同じ所属階同士は、表示階が
    // その階でなくても（dim表示でも）接続として扱う。
    if (Math.abs(mz - tz) <= 0.01 && (inDisplay || slopeUpper || sameFloor)) return 'connect';
    // 同じ所属階で高さ差がその階の範囲内: 接続として接続側
    // （移動側）の高さを接続先端点の高さに合わせる。適用側
    // （単体・グループとも）で dz 分だけ全体を上下させるため、
    // グループ内の相対高さは保たれる。表示階には依存しない
    // （2026-12-20修正: 表示階が違うと位置合わせのみになり、
    // 1/4階のレールを0/4階へ接続しても高さが合わなかった）。
    if (sameFloor && Math.abs(tz - mz) <= span + 0.01) {
        return 'connect';
    }
    if (mz < tz - 0.01) {
        // 下から上への持ち上げ接続（全階層・単階層共通で制限）
        if (slopeUpper) return 'connect';      // 例外: 坂の上部側末端のみ
        return null; // 階層間を移動しない
    }
    // 下の階層の端点: 位置合わせのみ（zは変えず接続扱いにしない）
    if (tz < mz - 0.01) return 'align';
    return null;
}

// 下の階層への位置合わせで、間にレール本体が挟まっているか
// 平面上で候補端点位置に、対象・移動レール以外のレール本体
// （そのレールの端点付近ではない部分）が重なり、かつそのレールの
// z範囲が候補端点zと移動端点zの間にある場合に「挟む」とみなす。
// 例: 倍直線の非ジョイント部分の下にあるジョイントへは合わせない。
function isAlignOccluded(targetEp, movingZ, excludeRails) {
    const tz = targetEp.z ?? 0;
    for (const rail of rails) {
        if (excludeRails.has(rail)) continue;
        const range = (typeof getRailZRange === 'function')
            ? getRailZRange(rail) : { zMin: rail.z, zMax: rail.z };
        if (range.zMax <= tz + 0.01) continue;   // 候補以下は挟まない
        if (range.zMin > movingZ + 0.01) continue; // 移動レールより上は挟まない
        if (!rail.contains(targetEp.x, targetEp.y)) continue;
        // そのレール自身のジョイント付近なら本体ではない
        const nearJoint = rail.getEndpointsZ().some(ep =>
            Math.hypot(ep.x - targetEp.x, ep.y - targetEp.y) <= 12);
        if (!nearJoint) return true;
    }
    return false;
}

// 移動側端点リストと外部端点リストから最良のスナップ候補を探す
// 優先順位: 接続 > 位置合わせ、同種別内では距離が近いもの
function findSnapCandidate(movingList, externalList, excludeRails) {
    let best = null;
    movingList.forEach(m => {
        externalList.forEach(t => {
            if (!canSnapEndpoints(m.endpoint, t.endpoint)) return;
            const kind = snapKindForEndpoints(m.endpoint, t.endpoint, t.rail, m.rail);
            if (!kind) return;
            if (kind === 'connect') {
                // 高さ調整で最低点が地下（z<0）になる接続は候補にしない。
                // excludeRails は移動側の集合（単体はそのレール、
                // グループはグループ全体）なので、グループ内の相対高さを
                // 保ったまま全体が地下へ入る場合もここで除ける。
                const dz = (t.endpoint.z ?? 0) - (m.endpoint.z ?? 0);
                if (Math.abs(dz) > 0.01 &&
                    [...excludeRails].some(rail =>
                        rail.getZRange().zMin + dz < -0.01)) return;
            }
            if (kind === 'align') {
                const excl = new Set(excludeRails);
                excl.add(t.rail);
                if (isAlignOccluded(t.endpoint, m.endpoint.z ?? 0, excl)) return;
            }
            const dx = m.endpoint.x - t.endpoint.x;
            const dy = m.endpoint.y - t.endpoint.y;
            const dist = Math.hypot(dx, dy);
            const rank = kind === 'connect' ? 0 : 1;
            if (!best || rank < best.rank ||
                (rank === best.rank && dist < best.dist)) {
                best = { kind, rank, dist, moving: m, target: t };
            }
        });
    });
    return best;
}

// 特定の端点が他のレールと接続済みかチェック
function isEndpointConnected(rail, endpointId) {
    const targetEndpoint = rail.getEndpointsZ().find(ep => ep.id === endpointId);
    if (!targetEndpoint) return false;
    
    // 他のレールの全端点をチェック
    for (const otherRail of rails) {
        if (otherRail === rail) continue;
        
        const otherEndpoints = otherRail.getEndpointsZ();
        for (const otherEp of otherEndpoints) {
            // 厳格な接続判定を使用（z込み。別階層の同位置端点を接続済みと誤判定しない）
            if (areEndpointsConnected(targetEndpoint, otherEp)) {
                return true;  // 接続済み
            }
        }
    }
    return false;  // 未接続
}

// 接続されているレール群を検出
function findConnectedGroup(startRail) {
    const connected = new Set();
    const queue = [startRail];
    connected.add(startRail);
    
    while (queue.length > 0) {
        const current = queue.shift();
        const currentEndpoints = current.getEndpointsZ();
        
        // 全レールをチェック
        rails.forEach(other => {
            if (connected.has(other)) return;
            
            const otherEndpoints = other.getEndpointsZ();
            
            // 端点同士が接続されているかチェック
            for (const ep1 of currentEndpoints) {
                for (const ep2 of otherEndpoints) {
                    if (areEndpointsConnected(ep1, ep2)) {
                        // Nbは辿らない
                        if (other instanceof FlagRail && other.breakGroup) return;
                        if (current instanceof FlagRail && current.breakGroup) return;

                        // 接続点の座標にNbが存在する場合は壁として機能
                        const hasBreakAt = rails.some(r =>
                            r instanceof FlagRail && r.breakGroup &&
                            Math.abs(r.x - ep1.x) < 2 && Math.abs(r.y - ep1.y) < 2
                        );
                        if (hasBreakAt) return;

                        connected.add(other);
                        queue.push(other);
                        return;
                    }
                }
            }
        });
    }
    
    return Array.from(connected);
}

// グループ全体を移動
function moveGroup(group, dx, dy) {
    group.forEach(rail => {
        rail.x += dx;
        rail.y += dy;
        if (rail._dirty !== undefined) rail._dirty = true;
    });
}

// ゴースト描画: グループ移動中に x/y を変えずオフセットだけで描画
function drawAllWithGhost() {
    // 通常描画（全レールそのまま）
    drawAll();

    if (!ghostOffset || !draggingGroup) return;
    const { dx, dy } = ghostOffset;
    if (dx === 0 && dy === 0) return;

    // drawAll() は末尾で ctx.restore() するため transform がリセットされる
    // → drawAll と同じ変換を明示的に再設定する
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(0, canvas.height);
    ctx.translate(canvasOffsetX, -canvasOffsetY);
    ctx.scale(scale, -scale);
    ctx.globalAlpha = 0.6;

    draggingGroup.forEach(rail => {
        const origX = rail.x, origY = rail.y;
        rail.x += dx;
        rail.y += dy;
        if (rail._dirty !== undefined) rail._dirty = true;
        drawRailWithProjection(rail, false);
        rail.x = origX;
        rail.y = origY;
        if (rail._dirty !== undefined) rail._dirty = true;
    });

    ctx.restore();
}

// グリップ位置に基づいてインテリジェントにグループを検出
function findGroupByGripPosition(rail, gripX, gripY) {
    const endpoints = rail.getEndpoints();
    
    // 各端点からグリップ位置までの距離を計算
    let closestEndpoint = null;
    let closestDistance = Infinity;
    
    endpoints.forEach(ep => {
        const dx = gripX - ep.x;
        const dy = gripY - ep.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < closestDistance) {
            closestDistance = distance;
            closestEndpoint = ep;
        }
    });
    
    // グリップ位置による判定
    if (closestDistance <= 20) {
        // 20px以内: ジョイント近く → この端点で切断して反対側のみ移動
        if (isNeedJointConsole) console.log('Grip near endpoint:', closestEndpoint.id, 'distance:', closestDistance.toFixed(1));
        return findGroupExcludingEndpoint(rail, closestEndpoint);
    } else if (closestDistance >= 24) {
        // 24px以遠: レール中央 → 全グループ移動
        if (isNeedJointConsole) console.log('Grip at center, full group move');
        return findConnectedGroup(rail);
    } else {
        // 20-23px: デッドゾーン → 単独移動
        if (isNeedJointConsole) console.log('Grip in dead zone (20-23px), single rail move');
        return null;
    }
}

// 特定の端点を除外してグループを検出（複線レールのペア接続を考慮）
function findGroupExcludingEndpoint(startRail, excludeEndpoint) {
    // まず、除外する端点に接続しているレールを特定
    let excludedRails = new Set();
    
    // 複線レールの場合、ペアになっている端点も一緒に除外する必要がある
    let excludeEndpointIds = [excludeEndpoint.id];
    
    if (startRail.isDoubleTrack && startRail.endpointPairs) {
        // 除外する端点の番号を取得
        const excludeNum = parseInt(excludeEndpoint.id.slice(-1));
        
        // このendpointPairs内に含まれていれば、ペア全体を除外
        startRail.endpointPairs.forEach(pair => {
            if (pair.includes(excludeNum)) {
                // このペアの全端点を除外リストに追加
                pair.forEach(num => {
                    excludeEndpointIds.push(`${startRail.id}-${num}`);
                });
                if (isNeedJointConsole) console.log('Double track detected, excluding pair:', pair);
            }
        });
    }
    
    if (isNeedJointConsole) console.log('Excluding endpoints:', excludeEndpointIds);
    
    // 除外する端点群に接続している全レールを特定
    const allStartEndpoints = startRail.getEndpointsZ();
    allStartEndpoints.forEach(startEp => {
        if (excludeEndpointIds.includes(startEp.id)) {
            // この端点に接続しているレールを探す
            rails.forEach(other => {
                if (other === startRail) return;
                
                const otherEndpoints = other.getEndpointsZ();
                for (const otherEp of otherEndpoints) {
                    if (areEndpointsConnected(startEp, otherEp)) {
                        excludedRails.add(other);
                        if (isNeedJointConsole) console.log('Excluding rail:', other.id, 'connected via', startEp.id, '-', otherEp.id);
                    }
                }
            });
        }
    });
    
    if (isNeedJointConsole) console.log('Total excluded rails:', excludedRails.size);
    
    // グループ検出（除外するレール群との接続は全て無視）
    const connected = new Set();
    const queue = [startRail];
    connected.add(startRail);
    
    while (queue.length > 0) {
        const current = queue.shift();
        const currentEndpoints = current.getEndpointsZ();
        
        // 全レールをチェック
        rails.forEach(other => {
            if (connected.has(other)) return;
            
            // 除外するレールへの接続はスキップ
            if (excludedRails.has(other)) {
                return;
            }
            
            const otherEndpoints = other.getEndpointsZ();
            
            // 端点同士が接続されているかチェック
            for (const ep1 of currentEndpoints) {
                // startRailの除外端点群はスキップ
                if (current === startRail && excludeEndpointIds.includes(ep1.id)) {
                    continue;
                }
                
                for (const ep2 of otherEndpoints) {
                    if (areEndpointsConnected(ep1, ep2)) {
                        // Nbは辿らない
                        if (other instanceof FlagRail && other.breakGroup) return;
                        if (current instanceof FlagRail && current.breakGroup) return;

                        // 接続点の座標にNbが存在する場合は壁として機能
                        const hasBreakAt = rails.some(r =>
                            r instanceof FlagRail && r.breakGroup &&
                            Math.abs(r.x - ep1.x) < 2 && Math.abs(r.y - ep1.y) < 2
                        );
                        if (hasBreakAt) return;

                        connected.add(other);
                        queue.push(other);
                        return;
                    }
                }
            }
        });
    }
    
    return Array.from(connected);
}

// グループ全体を回転
function rotateGroup(group, centerX, centerY, angleDelta) {
    const angleRad = angleDelta * Math.PI / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    
    group.forEach(rail => {
        // 中心からの相対位置を計算
        const dx = rail.x - centerX;
        const dy = rail.y - centerY;
        
        // 回転後の位置を計算
        const newDx = dx * cos - dy * sin;
        const newDy = dx * sin + dy * cos;
        
        // 新しい位置を設定
        rail.x = centerX + newDx;

        if (rail._dirty !== undefined) rail._dirty = true;
        rail.y = centerY + newDy;

        if (rail._dirty !== undefined) rail._dirty = true;
        
        // レール自体の角度も回転
        rail.angle += angleDelta;

        if (rail._dirty !== undefined) rail._dirty = true;
        if (rail._dirty !== undefined) rail._dirty = true;
    });
}

/**
 * レールを回転（コンテキストメニューと≡メニューの共通処理）
 * @param {RailBase} rail - 対象レール
 * @param {number} deltaAngle - 回転角度（+45=反時計回り, -45=時計回り）
 */
function rotateRail(rail, deltaAngle) {
    const historyToken = (typeof historyBeginSnapshot === 'function')
        ? historyBeginSnapshot() : null;
    const eps = rail.getEndpoints();
    const ep0 = eps[0], ep1 = eps[1] || eps[0];
    const cx = (ep0.x + ep1.x) / 2;
    const cy = (ep0.y + ep1.y) / 2;

    if (groupMoveEnabled) {
        // グループ移動モード: 接続されたレール全体を回転
        const group = findConnectedGroup(rail);
        rotateGroup(group, cx, cy, deltaAngle);
    } else {
        // 通常モード: 中点を中心に回転
        rotateRailAroundPoint(rail, cx, cy, deltaAngle);
    }
    if (typeof historyCommitSnapshot === 'function') {
        historyCommitSnapshot(historyToken);
    }
    drawAll();
}

/**
 * レールを削除（コンテキストメニューと≡メニューの共通処理）
 * @param {RailBase} rail - 対象レール
 */
function deleteRail(rail) {
    const historyToken = (typeof historyBeginSnapshot === 'function')
        ? historyBeginSnapshot() : null;
    const index = rails.indexOf(rail);
    if (index > -1) {
        rails.splice(index, 1);
    }
    if (rails.length === 0) fsSrlVisible = false;
    // 削除後の状態管理（選択・メニュー・追加原点の参照を整える）
    if (typeof cleanupAfterRailRemoval === 'function') {
        cleanupAfterRailRemoval(rail);
    } else {
        railProgression.rail = null;
        railProgression.endpointIndex = 1;
        railProgression.isReversed = false;
        LastselectedShape = rails.length > 0 ? rails.slice(-1)[0] : null;
    }
    // メニュー削除では従来どおり最後のレールへ進行を戻す
    railProgression.rail = null;
    railProgression.endpointIndex = 1;
    railProgression.isReversed = false;
    LastselectedShape = rails.length > 0 ? rails.slice(-1)[0] : null;
    if (selectedShape === rail) selectedShape = null;
    if (typeof historyCommitSnapshot === 'function') {
        historyCommitSnapshot(historyToken);
    }
    drawAll();
}

// ==========================================
// コンテキストメニュー: 共通アクション関数
// ==========================================

const menuActions = {
    rotateRight: (rail) => {
        rotateRail(rail, -45);
    },
    
    rotateLeft: (rail) => {
        rotateRail(rail, +45);
    },
    
    toggleType: (rail) => {
        if (rail.toggleType) {
            const historyToken = (typeof historyBeginSnapshot === 'function')
                ? historyBeginSnapshot() : null;
            rail.toggleType();
            if (typeof historyCommitSnapshot === 'function') {
                historyCommitSnapshot(historyToken);
            }
            drawAll();
        }
    },
    
    toggleReverse: (rail) => {
        // 表裏切替不可のレール（坂曲線など）は実行もしない
        if (rail.canToggleReverse === true && rail.toggleReverse) {
            const historyToken = (typeof historyBeginSnapshot === 'function')
                ? historyBeginSnapshot() : null;
            rail.toggleReverse();
            if (typeof historyCommitSnapshot === 'function') {
                historyCommitSnapshot(historyToken);
            }
            drawAll();
        }
    },
    
    duplicate: (rail) => {
        if (typeof rail.getRailType === 'function') {
            // getRailType() は坂レールで基底クラスの値（slopeStr→'straight'、
            // slopeCurve→'curve'）を返すため、そのまま再生成すると
            // ニュー坂が倍直線に、坂曲線が通常曲線に化ける。
            // JSON往復と同じく railType プロパティを優先し、
            // options も往復用の補完済み決定を使う。
            let railType = (typeof layoutJSONRailType === 'function')
                ? layoutJSONRailType(rail) : rail.getRailType();
            if (typeof historyNormalizeRailType === 'function') {
                railType = historyNormalizeRailType(railType);
            }
            const options = {
                x: rail.x + 100,
                y: rail.y + 100,
                angle: rail.angle,
                z: rail.z
            };

            if (typeof layoutJSONRailOptions === 'function') {
                Object.assign(options, layoutJSONRailOptions(rail));
            } else if (typeof rail.getRailOptions === 'function') {
                Object.assign(options, rail.getRailOptions());
                if (typeof SlopeStraightRail !== 'undefined' && rail instanceof SlopeStraightRail) {
                    options.reversed = rail.reversed;
                }
                if (typeof SlopeCurveRail !== 'undefined' && rail instanceof SlopeCurveRail) {
                    options.type = rail.slopeType;
                }
            }
            // R17: getRailOptions の ThreewayType を addRailByType の type へ
            if (railType === 'r17' && options.type === undefined &&
                options.ThreewayType !== undefined) {
                options.type = options.ThreewayType;
            }

            addRailByType(railType, options);
            drawAll();
        }
    },
    
    delete: (rail) => {
        deleteRail(rail);
    },
    
    editLabel: (rail) => {
        if (rail instanceof FlagRail || rail instanceof ConcaveJointRail) {
            const currentLabel = rail.label || rail.defaultLabel();
            const newLabel = prompt('ラベルを入力してください:', currentLabel);
            if (newLabel !== null && newLabel !== rail.label) {
                const historyToken = (typeof historyBeginSnapshot === 'function')
                    ? historyBeginSnapshot() : null;
                rail.label = newLabel;
                if (typeof historyCommitSnapshot === 'function') {
                    historyCommitSnapshot(historyToken);
                }
                drawAll();
            }
        }
    }
};

// グループ全体をスナップ
function snapGroupToClosestEndpoint(group, draggedRail) {
    // 描画軽減: 縮尺が小さい時はスナップ無効
    if (usePerformanceMode && scale < 0.5) {
        return;
    }

    // グループをSetで管理（includes より高速）
    const groupSet = new Set(group);

    // グループ内の未接続端点のみ収集
    let allEndpoints = [];
    group.forEach(rail => {
        rail.getEndpointsZ().forEach(ep => {
            if (!isEndpointConnected(rail, ep.id)) {
                allEndpoints.push({ rail, endpoint: ep });
            }
        });
    });

    // キャッシュを更新してからスナップ対象を絞る
    nearbyRailsCacheValid = false;
    updateNearbyRailsCache();
    const nearbyRails = getNearbyRails(draggedRail, 500);

    // グループ外の未接続端点のみ収集
    let externalEndpoints = [];
    nearbyRails.forEach(rail => {
        if (!groupSet.has(rail)) {
            rail.getEndpointsZ().forEach(ep => {
                if (!isEndpointConnected(rail, ep.id)) {
                    externalEndpoints.push({ rail, endpoint: ep });
                }
            });
        }
    });

    // 最良のスナップ候補（接続優先、次に下の階層への位置合わせ）
    const candidate = findSnapCandidate(allEndpoints, externalEndpoints, groupSet);

    if (candidate) {
        const groupEp = candidate.moving.endpoint;
        const extEp  = candidate.target.endpoint;

        // 接続の場合、グループ全体のzを接続先に合わせる（位置合わせでは変えない）
        if (candidate.kind === 'connect') {
            const dz = (extEp.z ?? 0) - (groupEp.z ?? 0);
            if (Math.abs(dz) > 0.01) {
                // z<0（地下）になる接続は成立させない。判定は基点zではなく
                // 最低点で行う（下り坂の低い側が地下に入る場合も含む）。
                if (group.some(rail => rail.getZRange().zMin + dz < -0.01)) return false;
                group.forEach(rail => { rail.z += dz; });
            }
        }

        // 角度差がほぼ0なら回転スキップ（_sync 全走らせない）
        const angleDiff = extEp.angle - groupEp.angle;
        const normalizedDiff = ((angleDiff % 360) + 360) % 360;
        if (normalizedDiff > 0.01 && normalizedDiff < 359.99) {
            rotateGroup(group, draggedRail.x, draggedRail.y, angleDiff);
        }

        // 回転後の端点位置で平行移動
        const updatedGroupEp = candidate.moving.rail
            .getEndpointsZ().find(ep => ep.id === groupEp.id);
        if (updatedGroupEp) {
            moveGroup(group, extEp.x - updatedGroupEp.x, extEp.y - updatedGroupEp.y);
        }
        return true;
    }
    return false;
}

// レールを指定点を中心に回転（グループ移動と共通化）
function rotateRailAroundPoint(rail, centerX, centerY, angleDelta) {
    const angleRad = angleDelta * Math.PI / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    
    // 中心からの相対位置
    const dx = rail.x - centerX;
    const dy = rail.y - centerY;
    
    // 回転後の位置
    const newDx = dx * cos - dy * sin;
    const newDy = dx * sin + dy * cos;
    
    rail.x = centerX + newDx;

    if (rail._dirty !== undefined) rail._dirty = true;
    rail.y = centerY + newDy;

    if (rail._dirty !== undefined) rail._dirty = true;
    rail.angle += angleDelta;

    if (rail._dirty !== undefined) rail._dirty = true;
    if (rail._dirty !== undefined) rail._dirty = true;
        if (rail._dirty !== undefined) rail._dirty = true;
}

function propagateZ(startRail) {
    const visited = new Set();
    const queue = [startRail];
    visited.add(startRail.id);

    while (queue.length > 0) {
        const current = queue.shift();
        const currentEps = current.getEndpoints();

        rails.forEach(other => {
            if (visited.has(other.id)) return;
            if (other instanceof FlagRail && other.breakGroup) return;

            const otherEps = other.getEndpoints();

            for (const ep1 of currentEps) {
                for (const ep2 of otherEps) {
                    if (!areEndpointsConnected(ep1, ep2)) continue;

                    const matchedZ = ep1.z ?? current.z ?? 0;
                    const localZ = ep2.z ?? other.z ?? 0;
                    const newZ = matchedZ - (localZ - other.z);

                    // z<0（地下）になる伝播はしない。そのレールは
                    // 接続として扱わず、地上配置のままにする。
                    if (newZ + (other.getZRange().zMin - other.z) < -0.01) continue;

                    if (Math.abs(newZ - other.z) > 0.001) {
                        other.z = newZ;
                    }

                    visited.add(other.id);
                    queue.push(other);
                    break;
                }
                if (visited.has(other.id)) break;
            }
        });
    }
}

function snapToClosestEndpoint(shape) {
    // 描画軽減: 縮尺が小さい時はスナップ無効
    if (usePerformanceMode && scale < 0.5) {
        return;  // ズーム50%未満ではスナップしない
    }

    // 移動側の未接続端点
    const movingList = shape.getEndpointsZ()
        .filter(ep => !isEndpointConnected(shape, ep.id))
        .map(ep => ({ rail: shape, endpoint: ep }));

    // 外部（近傍）の未接続端点
    const externalList = [];
    getNearbyRails(shape, 500).forEach(otherShape => {
        if (otherShape === shape) return;
        otherShape.getEndpointsZ().forEach(ep => {
            if (!isEndpointConnected(otherShape, ep.id)) {
                externalList.push({ rail: otherShape, endpoint: ep });
            }
        });
    });

    const candidate = findSnapCandidate(movingList, externalList, new Set([shape]));
    if (!candidate) return;

    const shapeEndpoint = candidate.moving.endpoint;
    const targetEndpoint = candidate.target.endpoint;

    // 接続の場合の新zを先に計算し、最低点が地下（z<0）になるなら
    // 接続として成立させず何もしない（地上配置のまま置ける）。
    let newZ = shape.z;
    if (candidate.kind === 'connect') {
        const matchedZ = targetEndpoint.z ?? candidate.target.rail.z ?? 0;
        const localZ = shapeEndpoint.z ?? shape.z ?? 0;
        newZ = matchedZ - (localZ - shape.z);
        if (newZ + (shape.getZRange().zMin - shape.z) < -0.01) return;
    }

    // 角度を合わせる
    shape.angle += targetEndpoint.angle - shapeEndpoint.angle;
    if (shape._dirty !== undefined) shape._dirty = true;

    // 位置を合わせる
    const newEndpoint = shape.getEndpointsZ().find(ep => ep.id === shapeEndpoint.id);
    shape.x += targetEndpoint.x - newEndpoint.x;
    shape.y += targetEndpoint.y - newEndpoint.y;
    if (shape._dirty !== undefined) shape._dirty = true;

    // 接続時のみzを設定（位置合わせではzを変えない）
    if (candidate.kind === 'connect') {
        shape.z = newZ; // 最低点>=0は上で確認済み
    }
}

    let lastTouchTime = 0;// ダブルタップ判定用
    let touchStartPos = null;// タップ位置記録用
    const activePointers = new Map();// アクティブなポインタを管理（pointerId → {x, y}）
    let lastTouchDistance = 0;// ピンチ距離の記録用
    let lastPinchCenterX = 0;// ピンチ中心の記録用
    let lastPinchCenterY = 0;// ピンチ中心の記録用

    canvas.addEventListener('dblclick', (e) => {
        if (projection3D) return; // アイソメ閲覧モードでは削除しない
        const screenX = e.offsetX;
        const screenY = e.offsetY;
        const world = screenToWorld(screenX, screenY);

        // 旗レールのラベル編集を優先チェック（表示階のものだけ）
        for (const rail of rails) {
            if (rail instanceof ZeroLengthRailBase &&
                    isRailSelectableInCurrentLayer(rail) &&
                    rail.hitTestFlag(screenX, screenY)) {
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
                return;
            }
        }

        // 通常レールの削除（表示階で最前面の1本だけ。
        // 上下同位置の表示階外レールは対象にしない）
        const target = [...rails].reverse().find(rect =>
            isRailSelectableInCurrentLayer(rect) &&
            rect.contains(world.x, world.y));
        if (target) {
            const historyToken = (typeof historyBeginSnapshot === 'function')
                ? historyBeginSnapshot() : null;
            rails.splice(rails.indexOf(target), 1);
            if (typeof cleanupAfterRailRemoval === 'function') {
                cleanupAfterRailRemoval(target);
            }
            if (typeof historyCommitSnapshot === 'function') {
                historyCommitSnapshot(historyToken);
            }
        }
        drawAll();
    }); 

    canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    
    // マウス位置（スクリーン座標）
    const mouseX = e.offsetX;
    const mouseY = e.offsetY;
    
    // ズーム前のマウス位置（ワールド座標）
    const worldBeforeZoom = screenToWorld(mouseX, mouseY);
    
    // ズーム実行
    const oldScale = scale;
    if (e.deltaY < 0) {
        // ズームイン
        scale *= scaleFactor;
    } else {
        // ズームアウト
        scale /= scaleFactor;
    }
    
    // ズーム後のマウス位置（ワールド座標）を計算
    // スクリーン座標からワールド座標への変換式:
    // worldX = (screenX - canvasOffsetX) / scale
    // worldY = (canvH - screenY - canvasOffsetY) / scale
    //
    // ズーム前後でマウス位置のワールド座標を一致させるため、
    // canvasOffsetを調整する
    const worldAfterZoom = screenToWorld(mouseX, mouseY);
    
    // ワールド座標のズレを補正（符号を逆転）
    const worldDeltaX = worldAfterZoom.x - worldBeforeZoom.x;
    const worldDeltaY = worldAfterZoom.y - worldBeforeZoom.y;
    
    // オフセットを調整してズレを補正
    canvasOffsetX += worldDeltaX * scale;
    canvasOffsetY += worldDeltaY * scale;
    
    drawAll();
});

