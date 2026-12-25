// ==========================================
// レール数カウンター機能
// ==========================================

// 旗と凸凸Jointはゼロ長部品のため、レール合計には含めず別枠で数える。
// 駅・鉄橋本体も別枠とする。ただしJ-04鉄橋に付属する基本直線は、
// 単線1個につき2本、複線1個につき4本を直線として数える。
const COUNTER_NON_RAIL_CATEGORIES = new Set([
    '旗（メモ）',
    '旗（セクション境界）',
    '凸凸Joint',
    '駅（J-28）',
    '駅（自動のりかえ）',
    '鉄橋（J-04）'
]);

// 表示順。カテゴリ名の前方一致で判定し、未知カテゴリは最後に置く。
const COUNTER_CATEGORY_ORDER = [
    '直線', '2倍直線', '1/2直線', 'カスタム直線',
    'カーブ', '倍曲線', '外側曲線', 'カスタム曲線',
    'ニュー坂', '坂曲線',
    'スライド', 'Uターン',
    'ターンアウト', '8の字', '十字ポイント',
    'R-13', 'R-22', 'R-15', 'R-17三方向', 'R-30三角',
    '複線直線', '複線カーブ', '複線渡り', '複線T.O.',
    '1/4', '1/6',
    '旗（メモ）', '旗（セクション境界）', '凸凸Joint', '駅（J-28）',
    '駅（自動のりかえ）', '鉄橋（J-04）',
    'その他'
];

// 分類には railType を優先する。複合レール等で railType プロパティが
// ないものは getRailType() を使う。坂レールは getRailType() が基底
// クラスの値を返すため、必ず railType プロパティを先に見る。
function counterRailType(rail) {
    if (rail.railType) return rail.railType;
    if (typeof rail.getRailType === 'function') {
        try {
            return rail.getRailType() || '';
        } catch (e) {
            return '';
        }
    }
    return '';
}

// 1/4・1/6直線を端点の凹凸で分ける。railType の大文字小文字の
// 表記ゆれ（quarterVV / QuarterVV 等）はここで吸収する。
function counterFractionCategory(rail, railType, fractionLabel) {
    const normalized = String(railType).toLowerCase();
    const startType = rail.startType || 'concave';
    const endType = rail.endType || 'convex';

    if (normalized.endsWith('cc') ||
            (startType === 'concave' && endType === 'concave')) {
        return `${fractionLabel} (凹→凹)`;
    }
    if (normalized.endsWith('vv') ||
            (startType === 'convex' && endType === 'convex')) {
        return `${fractionLabel} (凸→凸)`;
    }
    return `${fractionLabel} (凹→凸)`;
}

function counterCategory(rail) {
    const railType = counterRailType(rail);
    const normalized = String(railType).toLowerCase();

    switch (railType) {
        // 坂レール。ニュー坂は表裏で分けず1分類、坂曲線はA/B別。
        case 'slopeStr':
            return 'ニュー坂';
        case 'slopeCurve':
            return `坂曲線 (${rail.slopeType === 'A' ? 'A' : 'B'}型)`;

        // 直線系
        case 'straight':
            return '直線';
        case 'doubleStraight':
            return '2倍直線';
        case 'halfStraight':
            return '1/2直線';
        case 'customStraight':
            return 'カスタム直線';

        // 曲線系。倍曲線は Curve の railType で判別する。
        case 'curve':
            return 'カーブ';
        case 'doubleLengthCurve':
            return '倍曲線';
        case 'outerCurve':
            return '外側曲線';
        case 'customCurve':
            return 'カスタム曲線';

        case 'slide':
            return 'スライド';
        case 'uturn':
            return 'Uターン';

        // ポイント類
        case 'turnout':
            return `ターンアウト (${rail.turnoutType || 'R'}型)`;
        case 'figure8':
            return `8の字 (${rail.pointType || 'R'}型)`;
        case 'crossPoint':
            return '十字ポイント';
        case 'r13':
            return `R-13 (${rail.pointType || 'A'}型)`;
        case 'r22':
            return `R-22 (${rail.pointType || 'A'}型)`;
        case 'r15':
            return `R-15 (${rail.pointType || 'A'}型)`;
        case 'r17':
            return `R-17三方向 (${rail.ThreewayType || 'B'}型)`;
        case 'r30':
            return 'R-30三角';

        // 複線類
        case 'doubleTrack':
            return '複線直線';
        case 'doubleCurve':
            return '複線カーブ';
        case 'doubleCrossover':
            return '複線渡り';
        case 'doubleTurnout': {
            const dir = rail.direction || 'left';
            const rev = rail.isReversed ? '裏' : '表';
            return `複線T.O. (${dir === 'left' ? '左' : '右'}${rev})`;
        }

        // ゼロ長部品（レール合計とは別枠）
        case 'flag':
            return rail.breakGroup ? '旗（セクション境界）' : '旗（メモ）';
        case 'concavejoint':
            return '凸凸Joint';
        case 'stationJ28':
            return '駅（J-28）';
        case 'stationAutoTransfer':
            return '駅（自動のりかえ）';
        case 'bridgeJ04Single':
        case 'bridgeJ04Double':
            // J-04は単線・複線を分けず、鉄橋本体を1分類で合算する。
            return '鉄橋（J-04）';
    }

    if (normalized.startsWith('quarter')) {
        return counterFractionCategory(rail, railType, '1/4');
    }
    if (normalized.startsWith('sixth')) {
        return counterFractionCategory(rail, railType, '1/6');
    }

    // railType が欠けた既存データ向けのフォールバック。
    // 標準寸法の直線・曲線だけを従来分類へ寄せ、それ以外はその他にする。
    const length = rail.length || 0;
    if (Math.abs(length - RAIL_LENGTH * 2) < 1) return '2倍直線';
    if (Math.abs(length - RAIL_LENGTH * 0.5) < 1) return '1/2直線';
    if (Math.abs(length - RAIL_LENGTH * 0.25) < 1) {
        return counterFractionCategory(rail, railType, '1/4');
    }
    if (Math.abs(length - RAIL_LENGTH / 6) < 1) {
        return counterFractionCategory(rail, railType, '1/6');
    }
    if (Math.abs(length - RAIL_LENGTH) < 1) return '直線';
    if (rail.radius > RAIL_LENGTH + 10) return '外側曲線';
    if (rail.radius) return 'カーブ';

    return 'その他';
}

// J-04鉄橋に付属する基本直線の本数。単線は直線2本分、
// 複線は2線とも直線2本分で4本として数える。
function counterBridgeAttachedStraights(rail) {
    const railType = counterRailType(rail);
    if (railType === 'bridgeJ04Single') return 2;
    if (railType === 'bridgeJ04Double') return 4;
    return 0;
}

function countRails() {
    const counter = {};

    rails.forEach(rail => {
        const key = counterCategory(rail);
        counter[key] = (counter[key] || 0) + 1;

        const attachedStraights = counterBridgeAttachedStraights(rail);
        if (attachedStraights > 0) {
            counter['直線'] = (counter['直線'] || 0) + attachedStraights;
        }
    });

    return counter;
}

function counterCategoryRank(name) {
    const index = COUNTER_CATEGORY_ORDER.findIndex(prefix =>
        name.startsWith(prefix));
    return index === -1 ? COUNTER_CATEGORY_ORDER.length : index;
}

function displayRailCounter() {
    const counter = countRails();
    const bridgeAttachedStraights = rails.reduce((sum, rail) =>
        sum + counterBridgeAttachedStraights(rail), 0);
    const container = document.getElementById('railCounterContent');
    container.innerHTML = '';

    const sorted = Object.entries(counter).sort((a, b) => {
        const rankDiff = counterCategoryRank(a[0]) - counterCategoryRank(b[0]);
        if (rankDiff !== 0) return rankDiff;
        return a[0].localeCompare(b[0], 'ja');
    });

    sorted.forEach(([name, count]) => {
        const item = document.createElement('div');
        item.style.padding = '4px 8px';
        item.style.background = COUNTER_NON_RAIL_CATEGORIES.has(name)
            ? '#eef3f8' : 'white';
        item.style.borderRadius = '3px';
        const unit = COUNTER_NON_RAIL_CATEGORIES.has(name) ? '個' : '本';
        const note = name === '直線' && bridgeAttachedStraights > 0
            ? `（鉄橋付属${bridgeAttachedStraights}本含む）` : '';
        item.innerHTML = `<strong>${name}</strong>: ${count}${unit}${note}`;
        container.appendChild(item);
    });

    // レール合計には旗・凸凸Joint・駅・鉄橋本体を含めず、別枠で合計する。
    // 鉄橋付属の基本直線は「直線」に加算済みのため、レール合計に含まれる。
    let railTotal = 0;
    let nonRailTotal = 0;
    Object.entries(counter).forEach(([name, count]) => {
        if (COUNTER_NON_RAIL_CATEGORIES.has(name)) {
            nonRailTotal += count;
        } else {
            railTotal += count;
        }
    });

    const totalItem = document.createElement('div');
    totalItem.style.padding = '4px 8px';
    totalItem.style.background = '#fffacd';
    totalItem.style.borderRadius = '3px';
    totalItem.style.fontWeight = 'bold';
    totalItem.innerHTML = `レール合計: ${railTotal}本`;
    container.appendChild(totalItem);

    if (nonRailTotal > 0) {
        const nonRailItem = document.createElement('div');
        nonRailItem.style.padding = '4px 8px';
        nonRailItem.style.background = '#eef3f8';
        nonRailItem.style.borderRadius = '3px';
        nonRailItem.style.fontWeight = 'bold';
        nonRailItem.innerHTML = `別枠（旗・凸凸Joint・駅・鉄橋）: ${nonRailTotal}個`;
        container.appendChild(nonRailItem);
    }

    // 橋脚はレール合計・別枠とは分けて表示する。
    // 階層表示や描画軽減にかかわらず全レールを対象に集計し、
    // 橋脚が1個もない場合は既存カテゴリと同様に表示しない。
    const pierCounts = typeof countPierParts === 'function'
        ? countPierParts(rails)
        : { block: 0, doubleBlock: 0, mini: 0 };
    [
        ['ブロック橋脚', pierCounts.block],
        ['複線ブロック橋脚', pierCounts.doubleBlock],
        ['ミニブロック橋脚', pierCounts.mini]
    ].forEach(([name, count]) => {
        if (!(count > 0)) return;
        const item = document.createElement('div');
        item.style.padding = '4px 8px';
        item.style.background = '#fff2b8';
        item.style.borderRadius = '3px';
        item.style.fontWeight = 'bold';
        item.innerHTML = `<strong>${name}</strong>: ${count}個`;
        container.appendChild(item);
    });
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

