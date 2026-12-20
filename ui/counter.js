// ==========================================
// レール数カウンター機能
// ==========================================

function countRails() {
    const counter = {};
    
    rails.forEach(rail => {
        let key = '';
        
        // クラス名で判定
        const className = rail.constructor.name;
        
        if (className === 'StraightRail') {
            // 直線系（長さと端点タイプで判別）
            const length = rail.length || RAIL_LENGTH;
            const railType = rail.railType || '';
            
            if (Math.abs(length - RAIL_LENGTH * 2) < 1) {
                key = '2倍直線';
            } else if (Math.abs(length - RAIL_LENGTH * 0.5) < 1) {
                key = '1/2直線';
            } else if (Math.abs(length - RAIL_LENGTH * 0.25) < 1) {
                // 1/4レール（端点タイプで判別）
                const startType = rail.startType || 'concave';
                const endType = rail.endType || 'convex';
                
                if (railType === 'QuarterCC' || (startType === 'concave' && endType === 'concave')) {
                    key = '1/4 (凹→凹)';
                } else if (railType === 'QuarterVV' || (startType === 'convex' && endType === 'convex')) {
                    key = '1/4 (凸→凸)';
                } else {
                    key = '1/4 (凹→凸)';
                }
            } else if (Math.abs(length - RAIL_LENGTH / 6) < 1) {
                // 1/6ジョイント（端点タイプで判別）
                const startType = rail.startType || 'concave';
                const endType = rail.endType || 'convex';
                
                if (railType === 'SixthCC' || (startType === 'concave' && endType === 'concave')) {
                    key = '1/6 (凹→凹)';
                } else if (railType === 'SixthVV' || (startType === 'convex' && endType === 'convex')) {
                    key = '1/6 (凸→凸)';
                } else {
                    key = '1/6 (凹→凸)';
                }
            } else {
                key = '直線';
            }
        } else if (className === 'Curve') {
            // 曲線（半径で判別）
            if (rail.radius > RAIL_LENGTH + 10) {
                key = '外側曲線';
            } else {
                key = 'カーブ';
            }
        } else if (className === 'DoubleLengthCurve') {
            key = '倍曲線';
        } else if (className === 'Slide') {
            key = 'スライド';
        } else if (className === 'UTurnRail') {
            key = 'Uターン';
        } else if (className === 'TurnoutRail') {
            // ターンアウト（タイプで判別）
            const type = rail.turnoutType || 'R';
            key = `ターンアウト (${type}型)`;
        } else if (className === 'Figure8PointRail') {
            // 8の字（タイプで判別）
            const type = rail.pointType || 'R';
            key = `8の字 (${type}型)`;
        } else if (className === 'CrossPointRail') {
            key = '十字ポイント';
        } else if (className === 'R13PointRail') {
            // R13（タイプで判別）
            const type = rail.pointType || 'A';
            key = `R-13 (${type}型)`;
        } else if (className === 'R22YPointRail') {
            // R22（タイプで判別）
            const type = rail.pointType || 'A';
            key = `R-22 (${type}型)`;
        } else if (className === 'R15WidePointRail') {
            // R15（タイプで判別）
            const type = rail.pointType || 'A';
            key = `R-15 (${type}型)`;
        } else if (className === 'R17ThreewayRail') {
            // R-17三方向ポイント（タイプで判別）
            const type = rail.ThreewayType || 'B';
            key = `R-17三方向 (${type}型)`;
        } else if (className === 'R30TrianglePointRail') {
            key = 'R-30三角';
        } else if (className === 'DoubleTrackRail') {
            key = '複線直線';
        } else if (className === 'DoubleCurveRail') {
            key = '複線カーブ';
        } else if (className === 'DoubleTrackCrossoverRail') {
            key = '複線渡り';
        } else if (className === 'DoubleTrackTurnoutRail') {
            // 複線ターンアウト（単線→複線分岐）
            const dir = rail.direction || 'left';
            const rev = rail.isReversed ? '裏' : '表';
            key = `複線T.O. (${dir === 'left' ? '左' : '右'}${rev})`;
        } else {
            key = 'その他';
        }
        
        counter[key] = (counter[key] || 0) + 1;
    });
    
    return counter;
}

function displayRailCounter() {
    const counter = countRails();
    const container = document.getElementById('railCounterContent');
    container.innerHTML = '';
    
    // ソートして表示
    const sorted = Object.entries(counter).sort((a, b) => {
        // カテゴリ順にソート
        const order = [
            '直線', '2倍直線', '1/2直線',
            'カーブ', '倍曲線', '外側曲線',
            'スライド',
            'Uターン',
            'ターンアウト', '8の字', '十字ポイント',
            'R-13', 'R-22', 'R-15','R-17', 'R-30三角',
            '複線直線', '複線カーブ', '複線渡り', '複線T.O.',
            '1/4', '1/6'
        ];
        
        const aPrefix = a[0].split(' ')[0];
        const bPrefix = b[0].split(' ')[0];
        const aIndex = order.findIndex(o => aPrefix.includes(o) || o.includes(aPrefix));
        const bIndex = order.findIndex(o => bPrefix.includes(o) || o.includes(bPrefix));
        
        if (aIndex !== bIndex) {
            return aIndex - bIndex;
        }
        return a[0].localeCompare(b[0]);
    });
    
    sorted.forEach(([name, count]) => {
        const item = document.createElement('div');
        item.style.padding = '4px 8px';
        item.style.background = 'white';
        item.style.borderRadius = '3px';
        item.innerHTML = `<strong>${name}</strong>: ${count}本`;
        container.appendChild(item);
    });
    
    // 合計
    const total = Object.values(counter).reduce((sum, val) => sum + val, 0);
    const totalItem = document.createElement('div');
    totalItem.style.padding = '4px 8px';
    totalItem.style.background = '#fffacd';
    totalItem.style.borderRadius = '3px';
    totalItem.style.fontWeight = 'bold';
    totalItem.innerHTML = `合計: ${total}本`;
    container.appendChild(totalItem);
}

// トグルボタン
document.getElementById('toggleCounter').addEventListener('click', () => {
    const container = document.getElementById('railCounterContainer');
    if (container.style.display === 'none') {
        displayRailCounter();
        container.style.display = 'block';
    } else {
        container.style.display = 'none';
    }
});

// 閉じるボタン
document.getElementById('closeCounter').addEventListener('click', () => {
    document.getElementById('railCounterContainer').style.display = 'none';
});

// 表示モード切替（端点表示 + レール描画を同時に切替）
document.getElementById('toggleDetailMode').addEventListener('click', () => {
    // 両方を同時に切替
    if(useRealisticRendering){
	useRealisticRendering = false;
	useRealisticRendering2 = true;//溝考慮モードへ
	useDetailedEndpoints = true;
	}else if(useRealisticRendering2){
	useRealisticRendering2 = false;
	useDetailedEndpoints = false;//簡易モードへ
	
	}else{
	useDetailedEndpoints = true;//4層描画へ
    useRealisticRendering = true;}
    
    const btn = document.getElementById('toggleDetailMode');
    btn.textContent = useDetailedEndpoints ? '表示モード: 詳細' : '表示モード: 簡易';
    drawAll();
});

