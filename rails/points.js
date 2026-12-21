class TurnoutRail extends ComplexRail {
    constructor(x, y, id, turnoutType = 'R', direction = 'left') {
        super(x, y, id, {
            turnoutType: turnoutType,
            direction: direction,
            color: COLORS.TURNOUT.base,
            highlightColor: COLORS.TURNOUT.highlight
        });
        this._sync();  // 初期構築
        
        // 端点構造の説明（実在製品に準拠）:
        // R型: 起点(凹) → 直線終点(凸) + 曲線終点(凸)
        //      起点から直線と曲線が分岐。両方とも接続元
        // L型: 起点(凹) → 直線終点(凸) → 曲線終点(凹)
        //      直線終点から180度反転した曲線。直線は凸、曲線は凹
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;

        const base = this.angle;
        const dir = this.direction;

        /* ===== R型：起点共有・直線と曲線が分岐 ===== */
        if (this.turnoutType === 'R') {
            // 直線部
            const straight = new StraightRail(this.x, this.y, this.id + '-S');
            straight.angle = base;
            straight.color = this.color;
            straight.highlightColor = this.highlightColor;

            // 曲線部（起点共有）
            const curve = new Curve(this.x, this.y, this.id + '-C', dir);
            curve.angle = base;
            curve.color = this.color;
            curve.highlightColor = this.highlightColor;

            this.components.push(straight, curve);
        }

        /* ===== L型：直線終点から180度反転した曲線 ===== */
        else {
            // 直線部
            const straight = new StraightRail(this.x, this.y, this.id + '-S');
            straight.angle = base;
            straight.color = this.color;
            straight.highlightColor = this.highlightColor;

            // 曲線部（直線終点から180度反転）
            const straightEp = straight.getEndpoints()[1];
            const curve = new Curve(straightEp.x, straightEp.y, this.id + '-C', dir);
            curve.angle = reversedegAngle(straightEp.angle);
            curve.color = this.color;
            curve.highlightColor = this.highlightColor;

            this.components.push(straight, curve);
        }
    }

    // ========== draw(), _sync(), contains()は基底クラスから継承 ==========

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 起点（凹）
        eps.push({
            x: this.x,
            y: this.y,
            angle: this.angle,
            id: this.id + '-1',
            type: 'concave'
        });

        // R型の場合：起点共有・直線と曲線が分岐
        if (this.turnoutType === 'R') {
            // 直線終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // 曲線終点（凸）
            eps.push({
                ...this.components[1].getEndpoints()[1],
                id: this.id + '-4',
                type: 'convex'
            });
        }
        // L型の場合：直線終点から180度反転した曲線
        else {
            // 直線終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // 曲線終点（凹）- L型は曲線が凹（接続を受ける側）
            const curveEp = this.components[1].getEndpoints()[1];
            eps.push({
                x: curveEp.x,
                y: curveEp.y,
                angle: reversedegAngle(curveEp.angle),  // 凹なので角度を反転
                id: this.id + '-3',
                type: 'concave'
            });
        }

        return eps;
    }
    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        if (this.direction === 'left') {
            return this.turnoutType === 'L' ? 'POlv' : 'POl.';
        }
        return this.turnoutType === 'L' ? 'POrv' : 'POr.';
    }
    
    getRailType() {
        return 'turnout';
    }
    
    // ✅ ヘルパー使用で簡略化
    toggleType() {
        this._toggleProperty('turnoutType', 'R', 'L');
    }
    
    // ✅ ヘルパー使用で簡略化
    toggleReverse() {
        this._toggleProperty('direction', 'left', 'right');
    }
	
	getRailOptions() {
        return {
            type: this.turnoutType,
            direction: this.direction
        };
    }
	
}

class R17ThreewayRail extends ComplexRail {
    constructor(x, y, id, ThreewayType = 'B', direction = 'left') {
        super(x, y, id, {
            ThreewayType: ThreewayType,
            direction: direction,
            color: COLORS.R17.base,
            highlightColor: COLORS.R17.highlight
        });
        this._sync();  // 初期構築
        
        // R-17 三方向ポイント（実在製品に準拠）:
        // B型: 起点(凹) → 直線終点(凸) + 左曲線終点(凸) + 右曲線終点(凸)
        //      起点から直線と左右のカーブが分岐する三方向
        // A型: 起点(凹) → 直線終点(凸) → 左曲線終点(凸) + 右曲線終点(凸)
        //      直線終点から180度反転した左右カーブ
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;

        const base = this.angle;
        const dir = this.direction;
		const dir2 =  (this.direction === 'right') ? 'left' : 'right';
		
        /* ===== B型：起点共有・直線と曲線が分岐 ===== */
        if (this.ThreewayType === 'B') {
            // 直線部
            const straight = new StraightRail(this.x, this.y, this.id + '-S');
            straight.angle = base;
            straight.color = this.color;
            straight.highlightColor = this.highlightColor;

            // 曲線部（起点共有）
            const curve = new Curve(this.x, this.y, this.id + '-C', dir);
            curve.angle = base;
            curve.color = this.color;
            curve.highlightColor = this.highlightColor;

            // 曲線部2（起点共有）（起点共有）
            const curve2 = new Curve(this.x, this.y, this.id + '-C2', dir2);
            curve2.angle = base;
            curve2.color = this.color;
            curve2.highlightColor = this.highlightColor;

            this.components.push(straight, curve, curve2);
        }

        /* ===== L型：直線終点から180度反転した曲線 ===== */
        else {
            // 直線部
            const straight = new StraightRail(this.x, this.y, this.id + '-S');
            straight.angle = base;
            straight.color = this.color;
            straight.highlightColor = this.highlightColor;

            // 曲線部（直線終点から180度反転）
            const straightEp = straight.getEndpoints()[1];
            const curve = new Curve(straightEp.x, straightEp.y, this.id + '-C', dir);
            curve.angle = reversedegAngle(straightEp.angle);
            curve.color = this.color;
            curve.highlightColor = this.highlightColor;

            // 曲線部（直線終点から180度反転）
            const curve2 = new Curve(straightEp.x, straightEp.y, this.id + '-C2', dir2);
            curve2.angle = reversedegAngle(straightEp.angle);
            curve2.color = this.color;
            curve2.highlightColor = this.highlightColor;

            this.components.push(straight, curve, curve2);
        }
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 起点（凹）
        eps.push({
            x: this.x,
            y: this.y,
            angle: this.angle,
            id: this.id + '-1',
            type: 'concave'
        });

        // B型の場合：起点共有・直線と曲線が分岐
        if (this.ThreewayType === 'B') {
            // 直線終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // 曲線終点（凸）
            eps.push({
                ...this.components[1].getEndpoints()[1],
                id: this.id + '-4',
                type: 'convex'
            });

            // 曲線2終点（凹）
            eps.push({
                ...this.components[2].getEndpoints()[1],
                angle: reversedegAngle(this.components[2].getEndpoints()[1].angle),  // 凹なので角度を反転
                id: this.id + '-3',
                type: 'concave'
            });

        }
        // A型の場合：直線終点から180度反転した曲線
        else {
            // 直線終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // 曲線終点（凹）- L型は曲線が凹（接続を受ける側）
            const curveEp = this.components[1].getEndpoints()[1];
            eps.push({
                x: curveEp.x,
                y: curveEp.y,
                angle: reversedegAngle(curveEp.angle),  // 凹なので角度を反転
                id: this.id + '-3',
                type: 'concave'
            });
        
            // 曲線終点（凸）
            eps.push({
                ...this.components[2].getEndpoints()[1],
                id: this.id + '-4',
                type: 'convex'
            });

		}

        return eps;
    }
    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        if (this.ThreewayType === 'A') {
            return this.direction === 'left' ? 'P7al' : 'P7ar';
        }
        return this.direction === 'left' ? 'P7bl' : 'P7br';
    }
    
    getRailType() {
        return 'r17';
    }
    
    toggleType() {
        this.ThreewayType = (this.ThreewayType === 'A') ? 'B' : 'A';
        this._dirty = true;
        this._sync();
    }
    
    toggleReverse() {
        this._toggleProperty('direction', 'left', 'right');
    }
	
	getRailOptions() {
        return {
            ThreewayType: this.ThreewayType,
            direction: this.direction
        };
    }
	
}

class R13PointRail extends ComplexRail {
    constructor(x, y, id, pointType = 'B', direction = 'right') {
        super(x, y, id, {
            pointType: pointType,
            direction: direction,
            color: COLORS.R13.base,
            highlightColor: COLORS.R13.highlight
        });
        this._sync();  // 初期構築
        this.isDoubleTrack = true;  // 単複ポイントは複線扱い
        
        // 端点構造の説明（R-13単線・複線ポイント）:
        // Bタイプ: 起点(凹-1) → 直線終点(凸-2) + スライド終点(凸-4)
        //          起点から直線とスライドが分岐。端点2と4がペア
        // Aタイプ: 起点(凹-1) → 直線終点(凸-2) → スライド終点(凹-3)
        //          直線終点から180度反転したスライド。端点1と2がペア
    }

    get endpointPairs() {
        // R-13は単線→複線なので特殊: Bタイプは[1]→[2,4]、Aタイプは[1,3]→[2]
        return this.pointType === 'B' ? [[2, 4]] : [[1, 3]];
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;

        const base = this.angle;
        const slideAmount = this.direction === 'right' ? D_TRACK_WIDTH : -D_TRACK_WIDTH;

        /* ===== Bタイプ：起点共有・直線とスライドが分岐 ===== */
        if (this.pointType === 'B') {
            // 直線部
            const straight = new StraightRail(this.x, this.y, this.id + '-S');
            straight.angle = base;
            straight.color = this.color;
            straight.highlightColor = this.highlightColor;

            // スライド部（起点共有）
            const slide = new Slide(this.x, this.y, this.id + '-SL', slideAmount);
            slide.angle = base;
            slide.color = this.color;
            slide.highlightColor = this.highlightColor;

            this.components.push(straight, slide);
        }

        /* ===== Aタイプ：直線終点から180度反転したスライド ===== */
        else {
            // 直線部
            const straight = new StraightRail(this.x, this.y, this.id + '-S');
            straight.angle = base;
            straight.color = this.color;
            straight.highlightColor = this.highlightColor;

            // スライド部（直線終点から180度反転）
            const straightEp = straight.getEndpoints()[1];
            const slide = new Slide(straightEp.x, straightEp.y, this.id + '-SL', slideAmount);
            slide.angle = reversedegAngle(straightEp.angle);
            slide.color = this.color;
            slide.highlightColor = this.highlightColor;

            this.components.push(straight, slide);
        }
    }

    /* =========================
       描画装飾 (v50.23追加)
       R13単複ポイント: 直線とS字の間の領域を塗りつぶし
       実売製品では直線とスライドの間に「継ぎ板」がある構造
       ローカル座標: Y=進行方向(0→L)、X=横
       Bタイプ: 直線(X=0)とS字(0→slideX)が同一起点から分岐 → 三角状領域
       Aタイプ: 直線(Y:0→L)の終端から、S字が逆向きに(Y:L→0)延びる → 平行四辺形状
    ========================= */
    drawFacilities() {
	const L = RAIL_LENGTH;
	const tieW =2 ;
	const dir = this.direction ==='right'?-1:1;
	const type = this.pointType === 'B'?1:0;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle * Math.PI / 180);
    ctx.fillStyle = this.color;

    // 直線部 枕木（元コードそのまま）
    ctx.fillRect((1-2*type)*dir * 6, type * (L -tieW) ,    (1-2*type)*dir *(D_TRACK_WIDTH - 12),  tieW);
	ctx.restore();
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 起点（凹）
        eps.push({
            x: this.x,
            y: this.y,
            angle: this.angle,
            id: this.id + '-1',
            type: 'concave'
        });

        // Bタイプの場合：起点共有・直線とスライドが分岐
        if (this.pointType === 'B') {
            // 直線終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // スライド終点（凸）
            eps.push({
                ...this.components[1].getEndpoints()[1],
                id: this.id + '-4',
                type: 'convex'
            });
        }
        // Aタイプの場合：直線終点から180度反転したスライド
        else {
            // 直線終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // スライド終点（凹）- Aタイプはスライドが凹（接続を受ける側）
            const slideEp = this.components[1].getEndpoints()[1];
            eps.push({
                x: slideEp.x,
                y: slideEp.y,
                angle: reversedegAngle(slideEp.angle),  // 凹なので角度を反転
                id: this.id + '-3',
                type: 'concave'
            });
        }

        return eps;
    }
    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        if (this.pointType === 'A') {
            return this.direction === 'left' ? 'P3al' : 'P3a.';
        }
        return this.direction === 'left' ? 'P3bl' : 'P3b.';
    }
    
    getRailType() {
        return 'r13';
    }
    
    toggleType() {
        this._toggleProperty('pointType', 'A', 'B');
    }
    
    toggleReverse() {
        this._toggleProperty('direction', 'left', 'right');
    }
	
	getRailOptions() {
        return {
            type: this.pointType,
            direction: this.direction
        };
    }
	
}

class R22YPointRail extends ComplexRail {
    constructor(x, y, id, pointType = 'A', isReversed = false) {
        super(x, y, id, {
            pointType: pointType,
            isReversed: isReversed,
            color: COLORS.R22.base,
            highlightColor: COLORS.R22.highlight
        });
        this._sync();  // 初期構築
        
        // 端点構造の説明（R-22 Y字ポイント）:
        // Aタイプ: 起点(凹) → 1本目(右20スライド)終点(凸) → 2本目(左20スライド)終点(凸)
        //          1本目の終点から反転して2本目が分岐
        // Bタイプ: 起点(凹) → 1本目(左20スライド)終点(凸) + 2本目(右20スライド)終点(凹)
        //          起点共有、左右に分岐（8の字に類似）
        // 裏タイプ: 左右反転
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;

        /* ===== Aタイプ：1本目終点から2本目が反転 ===== */
        if (this.pointType === 'A') {
            const direction = this.isReversed ? -1 : 1;
            
            // 1本目: 右に20スライド (or 左に20)
            const slide1 = new Slide(this.x, this.y, this.id + '-A', 20 * direction);
            slide1.angle = base;
            slide1.color = this.color;

            // 2本目: 1本目の終点から反転して左に20スライド (or 右に20)
            const ep1 = slide1.getEndpoints()[1];
            const slide2 = new Slide(ep1.x, ep1.y, this.id + '-B', -20 * direction);
            slide2.angle = reversedegAngle(ep1.angle);
            slide2.color = this.color;

            this.components.push(slide1, slide2);
        }

        /* ===== Bタイプ：起点共有、左右に分岐 ===== */
        else {
            const direction = this.isReversed ? 1 : -1;
            
            // 1本目: 左に20スライド (or 右に20)
            const slide1 = new Slide(this.x, this.y, this.id + '-A', 20 * direction);
            slide1.angle = base;
            slide1.color = this.color;

            // 2本目: 起点共有、右に20スライド (or 左に20)
            const slide2 = new Slide(this.x, this.y, this.id + '-B', -20 * direction);
            slide2.angle = base;
            slide2.color = this.color;

            this.components.push(slide1, slide2);
        }
    }

    // ========== draw(), _sync(), contains()は基底クラスから継承 ==========

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 起点（凹）
        eps.push({
            x: this.x,
            y: this.y,
            angle: this.angle,
            id: this.id + '-1',
            type: 'concave'
        });

        // Aタイプの場合：1本目終点から2本目が反転
        if (this.pointType === 'A') {
            // 1本目終点（凸）
            const ep1 = this.components[0].getEndpoints()[1];
            eps.push({
                x: ep1.x,
                y: ep1.y,
                angle: ep1.angle,
                id: this.id + '-2',
                type: 'convex'
            });

            // 2本目終点（凸）
            const ep2 = this.components[1].getEndpoints()[1];
            eps.push({
                x: ep2.x,
                y: ep2.y,
                angle: ep2.angle,
                id: this.id + '-4',
                type: 'convex'
            });
        }
        // Bタイプの場合：起点共有、左右に分岐
        else {
            // 1本目終点（凸）
            const ep1 = this.components[0].getEndpoints()[1];
            eps.push({
                x: ep1.x,
                y: ep1.y,
                angle: ep1.angle,
                id: this.id + '-2',
                type: 'convex'
            });

            // 2本目終点（凹）- Bタイプは凹（接続を受ける側）
            const ep2 = this.components[1].getEndpoints()[1];
            eps.push({
                x: ep2.x,
                y: ep2.y,
                angle: reversedegAngle(ep2.angle),
                id: this.id + '-3',
                type: 'concave'
            });
        }

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        if (this.pointType === 'A') {
            return this.isReversed ? 'P2av' : 'P2a.';
        }
        return this.isReversed ? 'P2bv' : 'P2b.';
    }
    
    getRailType() {
        return 'r22';
    }
    
    toggleType() {
        this._toggleProperty('pointType', 'A', 'B');
    }
    
    toggleReverse() {
        this.isReversed = !this.isReversed;
        this._dirty = true;
        this._sync();
    }
	
    drawFacilities() {
        const tieW      = 2;
        const tieOffset = 4;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.fillStyle = this.color;

        if (this.pointType === 'B') {
            // B型: 起点共有・左右分岐 → 終点側中央に枕木
            ctx.fillRect(-RAIL_LENGTH * 0.25 + 6, RAIL_LENGTH - (tieOffset + tieW),
                         RAIL_LENGTH * 0.5 - 12,  tieW);
        } else {
            // A型: 1本目終点から2本目が折り返し → 起点側に枕木
            const startX = this.isReversed ? -RAIL_LENGTH * 0.5 : 0;
            ctx.fillRect(startX + 6,        tieOffset + tieW,
                         RAIL_LENGTH * 0.5 - 12, tieW);
        }

        ctx.restore();
    }

    	getRailOptions() {
        return {
            type: this.pointType,
            reversed: this.isReversed
        };
    }

}

class R15WidePointRail extends ComplexRail {
    constructor(x, y, id, pointType = 'A', isReversed = false) {
        super(x, y, id, {
            pointType: pointType,
            isReversed: isReversed,
            color: COLORS.R15.base,
            highlightColor: COLORS.R15.highlight
        });
        this._sync();  // 初期構築
        this.isDoubleTrack = true;  // 複線ポイント
        // R-15は3本分岐なので2組のペア（3本目は1本目と共通端点）
        this.endpointPairs = pointType === 'A' ? [[2, 4]] : [[2, 4], [5, 7]];
        
        // 端点構造の説明（R-15複線幅広ポイント）:
        // Aタイプ: 起点(凹-1) → 1本目S字(右40)終点(凸-2,4共通) + 2本目直線終点(凹-3) + 3本目S字(右18)
        // Bタイプ: 起点(凹-1) → 1本目S字(左40)終点(凸-2) + 2本目S字(左18)終点(凸-4) + 3本目直線終点(凸-5,7)
        // 裏タイプ: 左右反転
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;
        const angleRad = base * Math.PI / 180;

        /* ===== Aタイプ ===== */
        if (this.pointType === 'A') {
            const direction = this.isReversed ? -1 : 1;
            
            // 1本目: S字(右40 or 左40) 長さ100
            const slide1 = new Slide(this.x, this.y, this.id + '-1', 40 * direction, 100);
            slide1.angle = base;
            slide1.color = this.color;
            
            // 2本目: 直線 長さ100
            const straight = new StraightRail(this.x, this.y, this.id + '-2', 100);
            straight.angle = base;
            straight.color = this.color;
            
            // 3本目: 起点から右22(or左22)の位置、S字(右18 or 左18) 長さ100
            const offsetX = 22 * direction * Math.sin(angleRad + Math.PI * 0.5);
            const offsetY = -22 * direction * Math.cos(angleRad + Math.PI * 0.5);
            const slide3 = new Slide(this.x + offsetX, this.y + offsetY, this.id + '-3', 18 * direction, 100);
            slide3.angle = base;
            slide3.color = this.color;
            
            this.components.push(slide1, straight, slide3);
        }
        
        /* ===== Bタイプ ===== */
        else {
            const direction = this.isReversed ? 1 : -1;  // Bタイプは左が基本
            
            // 1本目: S字(左40 or 右40) 長さ100
            const slide1 = new Slide(this.x, this.y, this.id + '-1', 40 * direction, 100);
            slide1.angle = base;
            slide1.color = this.color;
            
            // 2本目: S字(左18 or 右18) 長さ100
            const slide2 = new Slide(this.x, this.y, this.id + '-2', 18 * direction, 100);
            slide2.angle = base;
            slide2.color = this.color;
            
            // 3本目: 起点から左40(or右40)の位置から直線 長さ100
            const offsetX = 40 * direction * Math.sin(angleRad + Math.PI * 0.5);
            const offsetY = -40 * direction * Math.cos(angleRad + Math.PI * 0.5);
            const straight = new StraightRail(this.x + offsetX, this.y + offsetY, this.id + '-3', 100);
            straight.angle = base;
            straight.color = this.color;
            // 3本目の起点は凸
            straight.startType = 'convex';
            straight.endType = 'convex';
            
            this.components.push(slide1, slide2, straight);
        }
    }

    /* =========================
       描画装飾 (v50.23追加)
       R15複線幅広ポイント: 複線間の継ぎ板を描画
       実売製品: 3本のレールの間の板で複線幅をまたぐ構造
       ローカル座標: Y=進行方向(0→100)、X=横
       Aタイプ: 起点共有(X=0)、S字40方向(X→40dir)、直線(X=0)、外S字(起点X=22dir→+18dir)
              → 直線(X=0)と外側S字(起点22dir)の間の帯を描画
       Bタイプ: 起点共有(X=0)、S字40dir、S字18dir、直線(起点X=40dir)
              → 2本S字の間と、外直線との帯を描画
    ========================= */
    drawFacilities() {
    const L    = 100;
    const frac = [0.03, 0.23, 0.45, 0.8, 0.92]; // ← 調整はここだけ

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle * Math.PI / 180);
    ctx.fillStyle = this.color;
    ctx.globalAlpha = 0.5;

    if (this.pointType === 'A') {
        const dir = this.isReversed ? -1 : 1;
        const s3x0 = 22*dir, s3slideX = 18*dir;

        function s3pt(tv) {
            const mt = 1-tv;
            return {
                x: mt*mt*mt*s3x0 + 3*mt*mt*tv*s3x0 + 3*mt*tv*tv*(s3x0+s3slideX) + tv*tv*tv*(s3x0+s3slideX),
                y: mt*mt*mt*0 + 3*mt*mt*tv*(L*0.5) + 3*mt*tv*tv*(L*0.5) + tv*tv*tv*L
            };
        }

        frac.forEach(t => {
            const pa = s3pt(t);            // ← そのまま
            ctx.fillRect(6*dir, pa.y-2, pa.x-12*dir, 4);
        });

    } else {
        const dir = this.isReversed ? 1 : -1;

        function s2pt(tv) {
            const mt = 1-tv;
            return {
                x: 3*mt*tv*tv*(18*dir) + tv*tv*tv*(18*dir),
                y: mt*mt*mt*0 + 3*mt*mt*tv*(L*0.5) + 3*mt*tv*tv*(L*0.5) + tv*tv*tv*L
            };
        }

        frac.forEach(t => {
            const pa = s2pt(1-t);          // ← 1-t で上下反転
            ctx.fillRect(pa.x + 6*dir, pa.y-2, 40*dir - pa.x - 12*dir, 4);
        });
    }

    ctx.globalAlpha = 1.0;
    ctx.restore();
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        /* ===== Aタイプ ===== */
        if (this.pointType === 'A') {
            // 起点（凹）- 1本目と2本目と3本目の共通起点
            eps.push({
                x: this.x,
                y: this.y,
                angle: this.angle,
                id: this.id + '-1',
                type: 'concave'
            });
            
            // 1本目終点（凸）- 次レール接続点
            const ep1 = this.components[0].getEndpoints()[1];
            eps.push({
                x: ep1.x,
                y: ep1.y,
                angle: ep1.angle,
                id: this.id + '-2',
                type: 'convex'
            });
            
            // 2本目終点（凹）
            const ep2 = this.components[1].getEndpoints()[1];
            eps.push({
                x: ep2.x,
                y: ep2.y,
                angle: reversedegAngle(ep2.angle),
                id: this.id + '-3',
                type: 'concave'
            });
            
            // 3本目起点（凹）
            const ep3start = this.components[2].getEndpoints()[0];
            eps.push({
                x: ep3start.x,
                y: ep3start.y,
                angle: ep3start.angle,
                id: this.id + '-5',
                type: 'concave'
            });
            
            // 注: 3本目終点は1本目終点と共通なので追加しない
        }
        
        /* ===== Bタイプ ===== */
        else {
            // 起点（凹）- 1本目と2本目の共通起点
            eps.push({
                x: this.x,
                y: this.y,
                angle: this.angle,
                id: this.id + '-1',
                type: 'concave'
            });
            
            // 1本目終点（凸）- 次レール接続点
            const ep1 = this.components[0].getEndpoints()[1];
            eps.push({
                x: ep1.x,
                y: ep1.y,
                angle: ep1.angle,
                id: this.id + '-2',
                type: 'convex'
            });
            
            // 2本目終点（凸）
            const ep2 = this.components[1].getEndpoints()[1];
            eps.push({
                x: ep2.x,
                y: ep2.y,
                angle: ep2.angle,
                id: this.id + '-4',
                type: 'convex'
            });
            
            // 3本目起点（凸）
            const ep3start = this.components[2].getEndpoints()[0];
            eps.push({
                x: ep3start.x,
                y: ep3start.y,
                angle: ep3start.angle,
                id: this.id + '-6',
                type: 'convex'
            });
        }

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        if (this.pointType === 'A') {
            return this.isReversed ? 'P5av' : 'P5a.';
        }
        return this.isReversed ? 'P5bv' : 'P5b.';
    }
    
    getRailType() {
        return 'r15';
    }
    
    toggleType() {
        this._toggleProperty('pointType', 'A', 'B');
    }
    
    toggleReverse() {
        this.isReversed = !this.isReversed;
        this._dirty = true;
        this._sync();
    }
	
	getRailOptions() {
        return {
            type: this.pointType,
            reversed: this.isReversed
        };
    }

}

class R30TrianglePointRail extends ComplexRail {
    constructor(x, y, id, isReversed = false) {
        super(x, y, id, {
            isReversed: isReversed,
            color: COLORS.R30.base,
            highlightColor: COLORS.R30.highlight
        });
        this._sync();  // 初期構築
        
        // 端点構造の説明（R-30三角ポイント）:
        // 表タイプ: 起点(凹) → 1本目左90度カーブ終点(凸) +右側に3点目
        // 裏タイプ: 起点(凹) → 1本目右90度カーブ終点(凸) +左側に3点目
        // 定数（元のスクリプトから）
        this.TRI_P_A = 0.585786;
        this.TRI_P_B = 0.171573;
        
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;

        const dir = this.isReversed ? 'left' : 'right';
        const dir2 = this.isReversed ? 'right' : 'left';
            
        // 主カーブ（90度）
        const curve1 = new Curve(this.x, this.y, this.id + '-1', dir);
        curve1.angle = base;
        curve1.turnAngle = 90;
        curve1.color = this.color;
        curve1.highlightColor = 'lightpink'; // 従来色を維持（標準カーブ同色化の影響を受けない）
            
        // 2本目: 導入直線 
        const straight1 = new StraightRail(this.x, this.y, this.id + '-2', this.TRI_P_A * RAIL_LENGTH);
        straight1.angle = base;
        straight1.color = this.color;
            
        // 3本目: 反対に曲がるカーブ
        const startCurve1 = straight1.getEndpoints()[1];
        const curve3 = new Curve(startCurve1.x, startCurve1.y, this.id + '-3', dir2);
        curve3.angle = base;
        curve3.color = this.color;
        curve3.highlightColor = 'lightpink'; // 従来色を維持

        // 4本目: 直線第三のジョイント
        const endCurve1 = curve3.getEndpoints()[1];
        const straight2 = new StraightRail(endCurve1.x, endCurve1.y, this.id + '-4', this.TRI_P_B * RAIL_LENGTH);
        straight2.angle = endCurve1.angle;
        straight2.color = this.color;

        // 5本目：戻りカーブ
        const curve5 = new Curve(endCurve1.x, endCurve1.y, this.id + '-5', dir2);
        curve5.angle = reversedegAngle(endCurve1.angle);
        curve5.color = this.color;
        curve5.highlightColor = 'lightpink'; // 従来色を維持

        // 6本目
        const mainCurveEnd = curve1.getEndpoints()[1];
        const straight3 = new StraightRail(mainCurveEnd.x, mainCurveEnd.y, this.id + '-6', this.TRI_P_A * RAIL_LENGTH);
        straight3.angle = reversedegAngle(mainCurveEnd.angle);
        straight3.color = this.color;
            
        this.components.push(curve1, straight1, curve3, straight2, curve5, straight3);
    }

    /* =========================
       描画装飾 (v50.23追加)
       R30三角ポイント: 3つの端点が作る三角形の中央部を塗りつぶし
       実売製品: 三角形の中央に板が入っている構造
       ※ ローカル座標系では角度変換が複雑なため、
         getEndpoints()で取得したワールド座標→worldToScreen変換で描画
    ========================= */
    drawFacilities() {
        const dir = this.isReversed ? -1 : 1;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.fillStyle = this.color;
	const a = 10;
	const b = 0;
	
	ctx.beginPath();
    ctx.moveTo(0,60);
    ctx.lineTo(20*dir, 80);
    ctx.lineTo(20*dir, 80 - a);
    ctx.lineTo(0 + a * dir, 60);
	ctx.closePath(); ctx.fill();

	ctx.restore();
    }

    /**
     * 三角ポイントは、レール組み合わせで書いているので通常描画される凹部を先頭パーツを除き無効化
     */
    drawParts(parts) {
        if (useRealisticRendering) {
            parts.forEach(c => c.drawWithWidth(14, 'black'));
            parts.forEach(c => c.drawWithWidth(12, this.color));
            parts.forEach(c => c.drawWithWidth(6, this.highlightColor));
            parts.forEach(c => c.drawWithWidth(4, this.color));
        } else if (useRealisticRendering2) {
            parts.slice(0,2).forEach(c => c.drawWithWidth(5, this.color, 4,0));
            parts.slice(2).forEach(c => c.drawWithWidth(5, this.color, 0,0));
            parts.forEach(c => c.drawWithDoubleLine(2, 'black', 6));
            parts.forEach(c => c.drawWithDoubleLine(3, 'black', 3.5));
            parts.forEach(c => c.drawWithDoubleLine(3, this.color, 4.5));
        } else {
            parts.forEach(c => c.draw());
        }
    } 
    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 起点（凹）- 1本目と2本目と3本目の共通起点
        eps.push({
            x: this.x,
            y: this.y,
            angle: this.angle,
            id: this.id + '-1',
            type: 'concave'
        });
            
        // 1本目終点（凸）- 次レール接続点
        const ep1 = this.components[0].getEndpoints()[1];
        eps.push({
            x: ep1.x,
            y: ep1.y,
            angle: ep1.angle,
            id: this.id + '-2',
            type: 'convex'
        });
            
        // 2本目終点
        const ep2 = this.components[3].getEndpoints()[1];
        eps.push({
            x: ep2.x,
            y: ep2.y,
            angle: ep2.angle,
            id: this.id + '-4',
            type: 'convex'
        });
            
        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        return this.isReversed ? 'PTv' : 'PT.';
    }
    
    getRailType() {
        return 'r30';
    }
    
    toggleType() {}
    
    toggleReverse() {
        this.isReversed = !this.isReversed;
        this._dirty = true;
        this._sync();
    }
	
	getRailOptions() {
        return {
            reversed: this.isReversed
        };
    }

}

class CrossPointRail extends ComplexRail {
    constructor(x, y, id, isReversed = false) {
        super(x, y, id, {
            isReversed: isReversed,
            color: COLORS.CROSS.base,
            highlightColor: COLORS.CROSS.highlight
        });
        this._sync();  // 初期構築
        
        // 端点構造の説明（十字ポイント・実際の仕様）:
        // 1本目: 横方向直線 起点(凹) → 終点(凸)
        // 2本目: 縦方向直線 起点(左・凸) → 終点(右・凹)、中央で交差
        // カーブ1: 1本目起点 → 2本目終点へ90度カーブ（半径40、中心は起点から左40）
        // カーブ2: 2本目起点 → 1本目終点へ90度カーブ（半径40）
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;
        const angleRad = base * Math.PI / 180;
        const rev = this.isReversed ? -1 : 1;
        const dir = this.isReversed ? 'left' : 'right';
        const dir2 = this.isReversed ? 'right' : 'left';

        // 1本目: 横方向直線（起点凹→終点凸）
        const straight1 = new StraightRail(this.x, this.y, this.id + '-1');
        straight1.angle = base;
        straight1.color = this.color;
        
        // 2本目: 縦方向直線（左→右）
        // 起点は1本目起点から左に40
		const { x: offset2X, y: offset2Y } = rotatePoint(rev * RAIL_LENGTH/2, RAIL_LENGTH/2, angleRad);
        const straight2 = new StraightRail(this.x + offset2X, this.y + offset2Y, this.id + '-2');
        straight2.angle = base + rev * 90;
        straight2.color = this.color;
        straight2.startType = 'convex';  // 左側は凸
        straight2.endType = 'concave';   // 右側は凹
        
        // カーブ1: 1本目起点 → 2本目終点へ（半径40、90度左カーブ）
        const curve1 = new Curve(this.x, this.y, this.id + '-C1', dir2);
        curve1.angle = base;
		curve1.turnAngle = 90;
		curve1.radius = RAIL_LENGTH/2;
		curve1.color = this.color;
		curve1.highlightColor = 'lightpink'; // 従来色を維持（標準カーブ同色化の影響を受けない）
        
        // カーブ2: 2本目起点 → 1本目終点へ（半径40、90度右カーブ）
        const curve2 = new Curve(this.x + offset2X, this.y + offset2Y, this.id + '-C2', dir);
        curve2.angle = base + rev * 90 ;
		curve2.turnAngle = 90;
		curve2.radius = RAIL_LENGTH/2;
        curve2.color = this.color;
        curve2.highlightColor = 'lightpink'; // 従来色を維持
		
        // カーブ3: 3本目起点 → 2本目終点へ（半径40、90度左カーブ）
        const curve3 = new Curve(this.x, this.y, this.id + '-C3', dir, RAIL_LENGTH/2);
        curve3.angle = base;
		curve3.turnAngle = 90;
		curve3.radius = RAIL_LENGTH/2;
		curve3.color = this.color;
		curve3.highlightColor = 'lightpink'; // 従来色を維持
		curve3.isTrack = false; // 構造材（走行路ではない）
		
		const { x: offset3X, y: offset3Y } = rotatePoint(0, RAIL_LENGTH, angleRad);
        
        // カーブ4: 4本目起点 → 1本目終点へ（半径40、90度右カーブ）
        const curve4 = new Curve(this.x + offset3X, this.y + offset3Y, this.id + '-C4', dir);
        curve4.angle = reversedegAngle(base);
		curve4.turnAngle = 90;
		curve4.radius = RAIL_LENGTH/2;
        curve4.color = this.color;
        curve4.highlightColor = 'lightpink'; // 従来色を維持
		curve4.isTrack = false; // 構造材（走行路ではない）
       
        this.components.push(straight1, straight2, curve1, curve2,curve3,curve4);
    }

    /* =========================
       描画
    ========================= */
    draw() {
        this._sync();
        // 走行路と構造材の区別は isTrack フラグによる（位置依存にしない）
        const track = this.trackComponents();
        const structure = this.structureComponents();
        if (useRealisticRendering) {
			//走行路でないパーツ（構造材を先に描く）
            structure.forEach(c => c.drawWithWidth(14, 'black'));
            structure.forEach(c => c.drawWithWidth(12, this.color));

		　　//走行路部分
            track.forEach(c => c.drawWithWidth(14, 'black'));
            track.forEach(c => c.drawWithWidth(12, this.color));
            track.forEach(c => c.drawWithWidth(6, this.highlightColor));
            track.forEach(c => c.drawWithWidth(4, this.color));
        } else if (useRealisticRendering2) {
			//走行路でないパーツ
            structure.forEach(c => c.drawWithDoubleLine(2, 'black',6));
            structure.forEach(c => c.drawWithDoubleLine(3, 'black',3.5));
            structure.forEach(c => c.drawWithDoubleLine(3, this.color,4.5));
            // リアル描画（層ごと全体）。直線部分は中央線を短くする
            track.filter(c => c instanceof StraightRail)
                 .forEach(c => c.drawWithWidth(5, this.color,4));
            track.forEach(c => c.drawWithDoubleLine(2, 'black',6));
            track.forEach(c => c.drawWithDoubleLine(3, 'black',3.5));
            track.forEach(c => c.drawWithDoubleLine(3, this.color,4.5));

        } else{
            this.components.forEach(c => c.draw());
        }
	}

    /* =========================
       当たり判定
    ========================= */
    contains(mx, my) {
        this._sync();
        return this.components.some(c => c.contains(mx, my));
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 1本目起点（凹）
        const ep1Start = this.components[0].getEndpoints()[0];
        eps.push({
            x: ep1Start.x,
            y: ep1Start.y,
            angle: ep1Start.angle,
            id: this.id + '-1',
            type: 'concave'
        });
        
        // 1本目終点（凸）
        const ep1End = this.components[0].getEndpoints()[1];
        eps.push({
            x: ep1End.x,
            y: ep1End.y,
            angle: ep1End.angle,
            id: this.id + '-2',
            type: 'convex'
        });
        
        // 2本目起点（左・凹）
        const ep2Start = this.components[1].getEndpoints()[0];
        eps.push({
            x: ep2Start.x,
            y: ep2Start.y,
            angle: reversedegAngle(ep2Start.angle),
            id: this.id + '-3',
            type: 'concave'
        });
        
        // 2本目終点（右・凸）
        const ep2End = this.components[1].getEndpoints()[1];
        eps.push({
            x: ep2End.x,
            y: ep2End.y,
            angle: reversedegAngle(ep2End.angle),
            id: this.id + '-4',
            type: 'convex'
        });

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        return this.isReversed ? 'PCv' : 'PC.';
    }
    
    getRailType() {
        return 'crossPoint';
    }
    
    toggleType() {}
    
    toggleReverse() {
        this.isReversed = !this.isReversed;
        this._dirty = true;
        this._sync();
    }
	
	getRailOptions() {
        return {
            reversed: this.isReversed
        };
    }

}

class DoubleTrackCrossoverRail extends ComplexRail {
    constructor(x, y, id, isReversed = false) {
        super(x, y, id, {
            isReversed: isReversed,
            color: COLORS.DOUBLE_TRACK_CROSS.base,
            highlightColor: COLORS.DOUBLE_TRACK_CROSS.highlight
        });
        this._sync();  // 初期構築
        this.isDoubleTrack = true;  // 複線レールフラグ
        this.endpointPairs = [[1, 3], [2, 4]];  // 端点ペア
        
        // 端点構造の説明（複線渡り・実際の仕様）:
        // 複線直線2本 + S字2本（交差）
        // 表: 左→右、右→左
        // 裏: 右→左、左→右（逆）
        // 端点: 1,3が起点側（凹×2）、2,4が終点側（凸×2）
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;
        const angleRad = base * Math.PI / 180;
        const direction = this.isReversed ? 1 : -1;
        const flg = this.isReversed ? 0 : 1;
        
        // 複線直線2本（DoubleTrackRailと同じ配置）
		const { x: track1OffsetX, y: track1OffsetY } = rotatePoint(D_TRACK_WIDTH , 0 , angleRad);
        const Straight1 = new StraightRail(this.x, this.y, this.id + '-fS');
        Straight1.angle = base;
        Straight1.color = this.color;
        
        const Straight2 = new StraightRail(this.x + track1OffsetX, this.y + track1OffsetY, this.id + '-sS');
        Straight2.angle = base;
        Straight2.color = this.color;
        
        // S字2本（交差）
        const Slide1 = new Slide(this.x + track1OffsetX * flg, this.y + track1OffsetY * flg, this.id + '-L', D_TRACK_WIDTH * direction);
        Slide1.angle = base;
        Slide1.color = this.color;
        
        this.components.push(Straight1, Straight2, Slide1);
    }

    /* =========================
       描画装飾 (v50.23追加)
       複線渡り: S字が複線間を渡る部分に四角形の板を描画
       ローカル座標: Y=進行方向、X=横(正=D_TRACK_WIDTH方向)
       S字のベジェ制御点: (slideStartX,0)→(slideStartX,L/2)→(slideStartX+slideX,L/2)→(slideStartX+slideX,L)
       slideX = D_TRACK_WIDTH * direction (表:負=左渡り、裏:正=右渡り)
    ========================= */
    drawFacilities() {
    const L      = RAIL_LENGTH;
	const tieW   = 3;
    const slideX = D_TRACK_WIDTH * (this.isReversed ? 1 : -1);
    const startX = this.isReversed ? 0 : D_TRACK_WIDTH;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle * Math.PI / 180);
    ctx.fillStyle = this.color;
        ctx.fillRect(6,0, D_TRACK_WIDTH-12, tieW);
        ctx.fillRect(6,RAIL_LENGTH -  tieW, D_TRACK_WIDTH-12, tieW);
    ctx.beginPath();
    ctx.restore();
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];
        // 起点側（左）
        const leftStart = this.components[0].getEndpoints()[0];
        eps.push({
            x: leftStart.x,
            y: leftStart.y,
            angle: leftStart.angle,
            id: this.id + '-1',
            type: 'concave'
        });
 
        // 終点側（左）- 左レールの終点
        const leftEnd = this.components[0].getEndpoints()[1];
        eps.push({
            x: leftEnd.x,
            y: leftEnd.y,
            angle: leftEnd.angle,
            id: this.id + '-2',
            type: 'convex'
        });
        // 起点側（右）
        const rightStart = this.components[1].getEndpoints()[0];
        eps.push({
            x: rightStart.x,
            y: rightStart.y,
            angle: rightStart.angle,
            id: this.id + '-3',
            type: 'concave'
        });
        // 終点側（右）- 右レールの終点
        const rightEnd = this.components[1].getEndpoints()[1];
        eps.push({
            x: rightEnd.x,
            y: rightEnd.y,
            angle: rightEnd.angle,
            id: this.id + '-4',
            type: 'convex'
        });

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        return this.isReversed ? 'DCv' : 'DC.';
    }
    
    getRailType() {
        return 'doubleCrossover';
    }
    
    toggleType() {}
    
    toggleReverse() {
        this.isReversed = !this.isReversed;
        this._dirty = true;
        this._sync();
    }
	
	getRailOptions() {
        return {
            reversed: this.isReversed
        };
    }

}

class DoubleTrackTurnoutRail extends ComplexRail {
    constructor(x, y, id, direction = 'right', isReversed = false) {
        super(x, y, id, {
            direction: direction,
            isReversed: isReversed,
            color: COLORS.DOUBLE_TRACK_TURNOUT.base,
            highlightColor: COLORS.DOUBLE_TRACK_TURNOUT.highlight
        });
        this._sync();  // 初期構築
        this.isDoubleTrack = true;  // 複線レールフラグ
        // 複線ターンアウトは4組の端点ペア: 直線2本+分岐2本
        this.endpointPairs = [[1, 3], [2, 4], [5, 7],[6, 8]];
        
        // 複線ターンアウト専用: directionをタイプ切替として扱う
        this.canToggleType = true;
        
        // 複線ターンアウトレール（単線→複線への分岐ポイント）:
        // 複線幅(22mm)の直線2本（長さ120）- 端点 1,3（凹）→ 2,4（凸）
        // 複曲線カーブ2本（90度、外側カーブ使用）- 端点 5,7（凸）→ 6,8（凸）
        // 4種類のバリエーション: 左/右 × 表/裏
        // ※R-17三方向ポイントとは全く別のレール
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
		const D_TURNOUT_STRAIGHT_LENGTH = 100;
        const base = this.angle;
        const angleRad = base * Math.PI / 180;
        const dir = this.direction === 'right' ? -1 : 1;
        const rev = this.isReversed ? -1 : 1;
        const curveDir = this.isReversed ? 'right' : 'left';
        
        // 複線幅の計算（表裏で入れ替わる）
		const { x: track1OffsetX, y: track1OffsetY } = rotatePoint(D_TRACK_WIDTH , 0 , angleRad);
        
        // 直線2本（長さ100）
        const straight1 = new StraightRail(this.x , this.y, this.id + '-S1', D_TURNOUT_STRAIGHT_LENGTH);
        straight1.angle = base;
        straight1.color = this.color;
        straight1.highlightColor = this.highlightColor;
        
        const straight2 = new StraightRail(this.x + track1OffsetX, this.y + track1OffsetY, this.id + '-S2', D_TURNOUT_STRAIGHT_LENGTH);
        straight2.angle = base;
        straight2.color = this.color;
        straight2.highlightColor = this.highlightColor;
        
        // 複曲線カーブ2本（90度、外側カーブ使用）
        // 起点はそれぞれの直線の起点
		const C1radius = curveDir === 'left'? RAIL_LENGTH : RAIL_LENGTH + D_TRACK_WIDTH;
		const C2radius = curveDir === 'left'? RAIL_LENGTH + D_TRACK_WIDTH : RAIL_LENGTH;

		let curve1, curve2;
		if(this.direction === 'left'){	
        curve1 = new Curve(this.x, this.y , this.id + '-C1', curveDir, C1radius);
        curve1.angle = base;
        curve1.turnAngle = 90;
       
        curve2 = new Curve(this.x + track1OffsetX, this.y + track1OffsetY, this.id + '-C2', curveDir,C2radius);
        curve2.angle = base;
        curve2.turnAngle = 90;
        }else{
		const {x:L_startX,y:L_startY} = straight1.getEndpoints()[1]; 
        curve1 = new Curve(L_startX + track1OffsetX, L_startY + track1OffsetY , this.id + '-C1', curveDir,C1radius);
        curve1.angle = reversedegAngle(base);
        curve1.turnAngle = 90;

        curve2 = new Curve(L_startX , L_startY, this.id + '-C2', curveDir,C2radius);
        curve2.angle = curve1.angle;
        curve2.turnAngle = 90;
		} 
        curve1.color = this.color;
        curve1.highlightColor = this.highlightColor;
        curve2.color = this.color;
        curve2.highlightColor = this.highlightColor;

        this.components.push(straight1, straight2, curve1, curve2);
    }

    /* =========================
       描画装飾 (v50.23追加、v50.24修正)
       複線ターンアウト: 直線部枕木＋カーブ部扇形枕木バー
       direction/isReversedの4パターン対応
       ローカル座標: Y=進行方向、X=横(0→D_TRACK_WIDTH)
    ========================= */
    drawFacilities() {
        const L       = 100;
        const turnRad = Math.PI / 2;
        const ri      = RAIL_LENGTH + 6;
        const ro      = RAIL_LENGTH + D_TRACK_WIDTH - 6;
        const frac    = [0.38, 0.53, 0.69, 0.86, 0.99];
        const tieW    = [8, 4, 5, 4, 2];

        const dir      = this.direction === 'right' ? -1 : 1;
        const curveDir = this.isReversed ? 'right' : 'left';
        const HL       = L / 2;
        const cy       = HL - dir * HL;

        // direction と curveDir が一致するとき left式(cx=-RL, +cos)
        // 一致しないとき right式(cx=RL+DW, -cos)
        const useLeft  = (this.direction === curveDir);
        const cx       = useLeft ? -RAIL_LENGTH : RAIL_LENGTH + D_TRACK_WIDTH;
        const cosSign  = useLeft ? 1 : -1;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.fillStyle = this.color;

        // 直線部 枕木
        ctx.fillRect(6, HL - dir * HL,        D_TRACK_WIDTH - 12, dir * L * 0.65);
        ctx.fillRect(6, HL + dir * (L * 0.3), D_TRACK_WIDTH - 12, dir * 7);
        ctx.fillRect(6, HL + dir * (HL - 4),  D_TRACK_WIDTH - 12, dir * 4);

        // カーブ部 枕木バー
        frac.forEach((f, i) => {
            const a  = turnRad * f;
            const ix = cx + cosSign * ri * Math.cos(a);
            const iy = cy + ri * Math.sin(a) * dir;
            const ox = cx + cosSign * ro * Math.cos(a);
            const oy = cy + ro * Math.sin(a) * dir;

            const dx = ox - ix, dy = oy - iy;
            const len = Math.sqrt(dx*dx + dy*dy);
            if (len < 0.1) return;

            const nx = -dy / len * tieW[i] / 2;
            const ny =  dx / len * tieW[i] / 2;
            ctx.beginPath();
            ctx.moveTo(ix + nx, iy + ny); ctx.lineTo(ox + nx, oy + ny);
            ctx.lineTo(ox - nx, oy - ny); ctx.lineTo(ix - nx, iy - ny);
            ctx.closePath(); ctx.fill();
        });

        ctx.restore();
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 起点側（内）
        const leftStart = this.components[0].getEndpoints()[0];
        eps.push({
            x: leftStart.x,
            y: leftStart.y,
            angle: leftStart.angle,
            id: this.id + '-1',
            type: 'concave'
        });

         // 終点側（内）
        const leftEnd = this.components[0].getEndpoints()[1];
        eps.push({
            x: leftEnd.x,
            y: leftEnd.y,
            angle: leftStart.angle,
            id: this.id + '-2',
            type: 'convex'
        });

       // 起点側（外）
        const rightStart = this.components[1].getEndpoints()[0];
        eps.push({
            x: rightStart.x,
            y: rightStart.y,
            angle: rightStart.angle,
            id: this.id + '-3',
            type: 'concave'
        });

        // 終点側（右直線）
        const rightEnd = this.components[1].getEndpoints()[1];
        eps.push({
            x: rightEnd.x,
            y: rightEnd.y,
            angle: rightStart.angle,
            id: this.id + '-4',
            type: 'convex'
        });

//Lタイプの場合
		if(this.direction === 'left'){
        // 終点側（分岐カーブ内）
        const branchEnd = this.components[2].getEndpoints()[1];
        eps.push({
            x: branchEnd.x,
            y: branchEnd.y,
            angle: branchEnd.angle,
            id: this.id + '-6',
            type: 'convex'
        });
        // 終点側（分岐カーブ外）
        const branchEnd2 = this.components[3].getEndpoints()[1];
        eps.push({
            x: branchEnd2.x,
            y: branchEnd2.y,
            angle: branchEnd2.angle,
            id: this.id + '-8',
            type: 'convex'
        });
		}
	//Rタイプの場合
		else{
        // 終点側（分岐カーブ内）
        const branchEnd = this.components[2].getEndpoints()[1];
        eps.push({
            x: branchEnd.x,
            y: branchEnd.y,
            angle: reversedegAngle(branchEnd.angle),
            id: this.id + '-5',
            type: 'concave'
        });
        // 終点側（分岐カーブ外）
        const branchEnd2 = this.components[3].getEndpoints()[1];
        eps.push({
            x: branchEnd2.x,
            y: branchEnd2.y,
            angle: reversedegAngle(branchEnd2.angle),
            id: this.id + '-7',
            type: 'concave'
        });
			
		}
	
        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        if (this.direction === 'left') {
            return this.isReversed ? 'DOlv' : 'DOl.';
        }
        return this.isReversed ? 'DOrv' : 'DOr.';
    }
    
    getRailType() {
        return 'doubleTurnout';
    }
    
    toggleType() {
        this.direction = (this.direction === 'right') ? 'left' : 'right';
        this._dirty = true;
        this._sync();
	}
    
    toggleReverse() {
        this.isReversed = !this.isReversed;
        this._dirty = true;
        this._sync();
    }
	
	getRailOptions() {
        return {
            direction: this.direction,
            reversed: this.isReversed
        };
    }

}

