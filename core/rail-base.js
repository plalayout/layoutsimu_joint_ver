// ========================================
// 複合レール基底クラス
// ========================================

/**
 * 複合レール（components配列を持つレール）の基底クラス
 * 共通の描画ロジック、同期処理、トグル操作を提供
 */
// ========================================
// 全レール基底クラス
// ========================================

/**
 * RailBase - 全レールの最上位基底クラス
 * 
 * 全てのレールに共通する基本的なプロパティとメソッドを提供します。
 * - 位置情報（x, y, id, angle）
 * - 色情報（color, highlightColor）
 * - 基本メソッド（getEndpoints, getRailType, toShortcut等）
 */
class RailBase {
    constructor(x, y, id, options = {}) {
        // ========== 位置情報（全レール共通） ==========
        this.x = x;
        this.y = y;
        this.z = options.z !== undefined ? options.z : 0;
        this.id = id;
        this.angle = options.angle !== undefined ? options.angle : 0;
        
        // ========== 色（全レール共通） ==========
        this.color = options.color || 'gray';
        this.highlightColor = options.highlightColor || 'lightgray';
        
        // ========== 幅（ほぼ全レール共通） ==========
        this.width = options.width || RAIL_WIDTH;
        
        // ========== 描画軽減用フラグ ==========
        this.skipDraw = false;  // 画面外判定フラグ

        // 走行線かどうか。複合レールの構成部品のうち、十字ポイントの
        // 構造材やUターンの非レール部品など、列車が走らない部品は
        // 構築時に isTrack=false と明示する。中心線抽出（アイソメ描画・
        // 将来の列車走行・経路探索）はこのフラグで走行線だけを集める。
        this.isTrack = true;
        
        // ========== トグル可否フラグ ==========
        this.canToggleType = false;     // A/B, L/R切り替えの可否
        this.canToggleReverse = false;  // 裏/表, 方向切り替えの可否
    }
    
    // ========== 基本メソッド（子クラスで実装必須） ==========
    
    /**
     * 端点取得
     */
    getEndpoints() {
        throw new Error('getEndpoints() must be implemented by subclass');
    }
    
    /**
     * レールタイプ取得
     */
    getRailType() {
        throw new Error('getRailType() must be implemented by subclass');
    }
    
    /**
     * ショートカット文字列取得
     */
    toShortcut() {
        throw new Error('toShortcut() must be implemented by subclass');
    }
    
    /**
     * レールオプション取得
     */
    getRailOptions() {
        throw new Error('getRailOptions() must be implemented by subclass');
    }
    
    // 情景部品（駅・踏切・鉄橋・トンネル等）の立体定義。
    // 走行線の中心線とは別に、レール局所座標（横u・縦v・相対z）で
    // box / prism を返す。既定では情景立体を持たない。
    getScenerySolids() {
        return [];
    }

    // 情景部品を含む平面占有範囲（ワールド座標の点列）。
    // 当たり判定・画面外判定・将来の干渉判定で使う。
    getFootprint() {
        return [];
    }

    // 平面図の情景描画。layer='base' はレール下、'overlay' はレール上。
    drawSceneryPlan(layer) {}

    getEndpointsZ() {
        const eps = this.getEndpoints();
        eps.forEach(ep => {
            if (ep.z === undefined) ep.z = this.z;
        });
        return eps;
    }

    // 端点z範囲。this.z は基点（起点）のzであり、所属階の定義には使わない。
    getZRange() {
        let zMin = this.z, zMax = this.z;
        this.getEndpointsZ().forEach(ep => {
            if (ep.z < zMin) zMin = ep.z;
            if (ep.z > zMax) zMax = ep.z;
        });
        return { zMin, zMax };
    }

    // 所属階は基点ではなく最低点で定義する（2026-12-20決定）。
    // 坂曲線／ニュー坂は両端のうち低い方の階に所属し、
    // 幾何的に同じ配置なら置いた向きによらず同じ所属になる。
    // 戻り値は所属階の基準z（地上z=0が1階、z=1が2階）。
    getFloorZ() {
        return Math.floor(this.getZRange().zMin + 1e-6);
    }

    // z<0（地下）は禁止。最低点が地下になる場合は、
    // 最低点が地上（z=0）に来るまで全体を持ち上げて地上配置とする。
    // 戻り値は持ち上げ量（0なら変更なし）。
    clampAboveGround() {
        const { zMin } = this.getZRange();
        if (zMin >= -1e-9) return 0;
        this.z += -zMin;
        if (this._dirty !== undefined) this._dirty = true;
        return -zMin;
    }



    // ========== トグル操作（デフォルト実装） ==========
    
    /**
     * タイプ切替（子クラスでオーバーライド）
     */
    toggleType() {
        // デフォルトは何もしない
    }
    
    /**
     * 表裏/方向切替（子クラスでオーバーライド）
     */
    toggleReverse() {
        // デフォルトは何もしない
    }
}

// ========================================
// 複合レール基底クラス
// ========================================

/**
 * ComplexRail - 複合レール（components配列を持つレール）の基底クラス
 * 
 * RailBaseを継承し、複合レール固有の機能を追加します。
 * - components配列の管理
 * - ダーティフラグによる同期
 * - 共通描画ロジック
 * - トグル操作ヘルパー
 */
class ComplexRail extends RailBase {
    constructor(x, y, id, options = {}) {
        // 基底クラスで位置・色を設定
        super(x, y, id, options);
        
        // ========== 複合レール固有 ==========
        this.components = [];
        this._dirty = true;
        
        // ========== トグル可否（ComplexRailは全てReverse可能） ==========
        this.canToggleReverse = true;
        
        // ========== タイプ系（使わないクラスはundefined） ==========
        // turnoutType: R, L
        // pointType: A, B
        // ThreewayType: A, B
        if (options.turnoutType !== undefined) {
            this.turnoutType = options.turnoutType;
            this.canToggleType = true;
        }
        if (options.pointType !== undefined) {
            this.pointType = options.pointType;
            this.canToggleType = true;
        }
        if (options.ThreewayType !== undefined) {
            this.ThreewayType = options.ThreewayType;
            this.canToggleType = true;
        }
        
        // ========== 表裏/方向（使わないクラスはundefined） ==========
        if (options.direction !== undefined) {
            this.direction = options.direction;  // left, right
        }
        if (options.isReversed !== undefined) {
            this.isReversed = options.isReversed;  // true, false
        }
    }
    
    // ========== 描画 ==========
    
    /**
     * 標準描画
     */
    draw() {
        this._sync();
		this.drawFacilities();//装飾パーツはレール下に描画
        this.drawParts(this.components);
    }
    
    /**
     * パーツ配列の描画
     * @param {Array} parts - 描画するパーツ配列
     */
    drawParts(parts) {
        if (useRealisticRendering) {
            parts.forEach(c => c.drawWithWidth(14, 'black'));
            parts.forEach(c => c.drawWithWidth(12, this.color));
            parts.forEach(c => c.drawWithWidth(6, this.highlightColor));
            parts.forEach(c => c.drawWithWidth(4, this.color));
        } else if (useRealisticRendering2) {
            parts.forEach(c => c.drawWithWidth(5, this.color, 4,4));
            parts.forEach(c => c.drawWithDoubleLine(2, 'black', 6));
            parts.forEach(c => c.drawWithDoubleLine(3, 'black', 3.5));
            parts.forEach(c => c.drawWithDoubleLine(3, this.color, 4.5));
        } else {
            parts.forEach(c => c.draw());
        }
    }
 
	drawFacilities(){
	//走行部分以外のレール装飾パーツがある場合、各クラスでここに記載
	}

    // 走行線の構成部品（isTrack が false でないもの）
    trackComponents() {
        this._sync();
        return this.components.filter(c => c.isTrack !== false);
    }

    // 構造材・装飾の構成部品（isTrack=false と明示されたもの）
    structureComponents() {
        this._sync();
        return this.components.filter(c => c.isTrack === false);
    }
 
    // ========== 同期 ==========
    
    /**
     * ダーティフラグによる同期
     */
    _sync() {
        if (!this._dirty) return;
        this._buildComponents();
        this._dirty = false;
    }
    
    /**
     * コンポーネント構築（子クラスで実装必須）
     */
    _buildComponents() {
        throw new Error('_buildComponents() must be implemented by subclass');
    }
    
    // ========== 当たり判定 ==========
    
    /**
     * 標準当たり判定
     */
    contains(mx, my) {
        this._sync();
        return this.components.some(c => c.contains(mx, my));
    }
    
    // ========== getEndpoints(), toggleType(), toggleReverse()はRailBaseから継承 ==========
    
    // ========== トグル操作ヘルパー ==========
    
    /**
     * 2値プロパティの切替
     * @param {string} propName - プロパティ名
     * @param {*} value1 - 値1
     * @param {*} value2 - 値2
     */
    _toggleProperty(propName, value1, value2) {
        this[propName] = (this[propName] === value1) ? value2 : value1;
        this._dirty = true;
        this._sync();
    }
    
    /**
     * 真偽値プロパティの切替
     * @param {string} propName - プロパティ名
     */
    _toggleBoolean(propName) {
        this[propName] = !this[propName];
        this._dirty = true;
        this._sync();
    }
    
    // ========== getRailType(), toShortcut(), getRailOptions()はRailBaseから継承 ==========
}

// ========================================
// 単純レール基底クラス
// ========================================

/**
 * SimpleRail - 単純レール（単一要素）の基底クラス
 * 
 * RailBaseを継承し、単純レール固有の機能を追加します。
 * - 端点タイプ管理
 * - 共通描画パターン
 * - 座標変換による当たり判定
 */
class SimpleRail extends RailBase {
    constructor(x, y, id, options = {}) {
        super(x, y, id, options);
        
        // ========== 端点タイプ ==========
        this.startType = options.startType || 'concave';
        this.endType = options.endType || 'convex';
        this.endpointIdCounter = 0;
    }
    
    // ========== 描画（単純レール共通パターン） ==========
    
    draw() {
        if (useRealisticRendering) {
           // リアル描画（4層）
            this.drawWithWidth(14, 'black');
            this.drawWithWidth(12, this.color);
			this.drawWithWidth(6, this.highlightColor);
            this.drawWithWidth(4, this.color);
        } else if (useRealisticRendering2) {
            // リアル描画（4層）
            this.drawWithDoubleLine(2, 'black',6);
            this.drawWithWidth(5, this.color,4);
            this.drawWithDoubleLine(3, this.highlightColor,3.5);
            this.drawWithDoubleLine(3, this.color,4.5);
        } else{
            // シンプル描画（1層）
            this.drawWithWidth(this.width, this.color);
        }
    }
    
    // ========== 描画メソッド（子クラスで実装） ==========
    
    drawWithWidth(width, color, s_offset = 0, e_offset=0) {
        throw new Error('drawWithWidth() must be implemented by subclass');
    }
    
    drawWithDoubleLine(width, color, offset = 0) {
        throw new Error('drawWithDoubleLine() must be implemented by subclass');
    }
    
    drawRealistic2() {
        throw new Error('drawRealistic2() must be implemented by subclass');
    }
    
    drawSimple() {
        throw new Error('drawSimple() must be implemented by subclass');
    }
    
    // ========== 当たり判定（単純レール共通パターン） ==========
    
    contains(mx, my) {
        // 回転を考慮した座標変換
        const angleRad = -this.angle * Math.PI / 180;
        const cos = Math.cos(angleRad);
        const sin = Math.sin(angleRad);
        const localX = cos * (mx - this.x) - sin * (my - this.y);
        const localY = sin * (mx - this.x) + cos * (my - this.y);
        
        return this.containsLocal(localX, localY);
    }
    
    /**
     * ローカル座標での当たり判定（子クラスで実装）
     */
    containsLocal(localX, localY) {
        throw new Error('containsLocal() must be implemented by subclass');
    }
}

