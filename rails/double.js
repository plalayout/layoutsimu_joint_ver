class DoubleTrackRail extends ComplexRail {
    constructor(x, y, id) {
        super(x, y, id, {
            color: 'cyan'  // 複線レール専用の色
        });
        this.isDoubleTrack = true;  // 複線レールフラグ
        this.endpointPairs = [[1, 3], [2, 4]];  // 端点ペア: [1,3]と[2,4]がペア
        
        // 端点構造の説明:
        // 起点側: 2本のレール（凹×2） - ID末尾 1, 3
        // 終点側: 2本のレール（凸×2） - ID末尾 2, 4
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;
        
        // 角度のラジアン変換
        const angleRad = base * Math.PI / 180;
        
        // 1本目: 基準位置の直線
        const rail1 = new StraightRail(this.x, this.y, this.id + '-1');
        rail1.angle = base;
        rail1.color = this.color;
        
        // 2本目: D_TRACK_WIDTH分、進行方向に対して右90度方向にオフセット
        // 進行方向がangleRadのとき、右90度方向（時計回りに90度）は:
        // offsetX = D_TRACK_WIDTH * sin(angleRad)
        // offsetY = -D_TRACK_WIDTH * cos(angleRad)
        const offsetX =  D_TRACK_WIDTH * Math.sin(angleRad+Math.PI*0.5);
        const offsetY = -D_TRACK_WIDTH * Math.cos(angleRad+Math.PI*0.5);
        
        const rail2 = new StraightRail(this.x + offsetX, this.y + offsetY, this.id + '-2');
        rail2.angle = base;
        rail2.color = this.color;
        
        this.components.push(rail1, rail2);
    }

    /* =========================
       描画
    ========================= */
	drawFacilities(){
        
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        
        // 塗りつぶし部分（複線の間）
		/*
		レール間　端（3.28）　中間(5)　真ん中　中間　端　の5パーツ
			
		*/
        ctx.fillStyle = this.color;
        ctx.fillRect(6,0, D_TRACK_WIDTH-12, 3.28);
        ctx.fillRect(6,RAIL_LENGTH*0.25 -2.5, D_TRACK_WIDTH-12, 5);
        ctx.fillRect(6,RAIL_LENGTH*0.5  -2.5, D_TRACK_WIDTH-12, 5);
        ctx.fillRect(6,RAIL_LENGTH*0.75 -2.5, D_TRACK_WIDTH-12, 5);
        ctx.fillRect(6,RAIL_LENGTH-3.28, D_TRACK_WIDTH-12, 3.28);
        ctx.restore();
	}

    draw() {
        this._sync();
		this.drawFacilities();
        this.components.forEach(c => c.draw());
    }

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 1本目の起点（凹）- 次のレールの基準点
        eps.push({
            ...this.components[0].getEndpoints()[0],
            id: this.id + '-1',
            type: 'concave'
        });
        
        // 1本目の終点（凸）- 次のレールの基準点
        eps.push({
            ...this.components[0].getEndpoints()[1],
            id: this.id + '-2',
            type: 'convex'
        });

        // 2本目の起点（凹）
        eps.push({
            ...this.components[1].getEndpoints()[0],
            id: this.id + '-3',
            type: 'concave'
        });
        
        // 2本目の終点（凸）
        eps.push({
            ...this.components[1].getEndpoints()[1],
            id: this.id + '-4',
            type: 'convex'
        });

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        return 'DS';
    }
    
    getRailType() {
        return 'doubleTrack';
    }
    
    toggleType() {}
    
    toggleReverse() {}
	
	getRailOptions() {
        return {};
    }

}

class DoubleCurveRail extends ComplexRail {
    constructor(x, y, id, direction = 'left') {
        super(x, y, id, {
            direction: direction,
            color: 'lightcyan'  // 複曲線レール専用の色
        });
        this.isDoubleTrack = true;  // 複線レールフラグ
        this.endpointPairs = [[1, 3], [2, 4]];  // 端点ペア
        
        // 端点構造の説明:
        // 起点側: 2本のカーブ（凹×2） - ID末尾 1, 3
        // 終点側: 2本のカーブ（凸×2） - ID末尾 2, 4
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;

        // 角度のラジアン変換
        const angleRad = base * Math.PI / 180;

        const dir = this.direction;
        
        // 1本目: 基準位置からのカーブ
		//右曲がり　外側カーブ、　左曲がりカーブ
		const innerradius = dir === 'left'? RAIL_LENGTH : RAIL_LENGTH + D_TRACK_WIDTH;
        const innerCurve = new Curve(this.x, this.y, this.id + '-I', dir, innerradius);
        innerCurve.angle = base;
        innerCurve.color = this.color;
        innerCurve.highlightColor = 'lightpink'; // 従来色を維持（標準カーブ同色化の影響を受けない）
        
        // 2本目: 基準位置から右側にオフセットした外側カーブ
		
        const offsetX =  D_TRACK_WIDTH * Math.sin(angleRad+Math.PI*0.5);
        const offsetY = -D_TRACK_WIDTH * Math.cos(angleRad+Math.PI*0.5);
	
        const outerStartX = this.x + offsetX;
        const outerStartY = this.y + offsetY;
        
        // 右置きカーブ（右曲がり　カーブ　左曲がり　外側カーブ）
		const outerradius = dir === 'left'? RAIL_LENGTH + D_TRACK_WIDTH : RAIL_LENGTH; 
        const outerCurve = new Curve(outerStartX, outerStartY, this.id + '-O', dir, outerradius);
        outerCurve.angle = base;
        outerCurve.color = this.color;
        outerCurve.highlightColor = 'lightpink'; // 従来色を維持（標準カーブ同色化の影響を受けない）
        
        this.components.push(innerCurve, outerCurve);
    }

    /* =========================
       描画装飾 (v50.23追加)
       複曲線2本の間：扇形エリアに枕木バーを3本描画
       ローカル座標 (translate+rotate後): Y=進行方向、X=横
       left方向:  内側カーブ 中心(-innerR, 0)、外側 同中心より+D_TRACK_WIDTH
       right方向: 内側カーブ 中心(+innerR, 0)、外側 同中心より+D_TRACK_WIDTH
    ========================= */
    drawFacilities() {
    const turnRad = Math.PI / 4;
	const r_edge   = 6;
    const ri   = RAIL_LENGTH + r_edge;
    const ro   = RAIL_LENGTH + D_TRACK_WIDTH - r_edge;
 	const idxs = [0,1,2,3,4];
	const frac = [0.02,0.25,0.5,0.75,0.98];
    const tieW = [2,4,4,4,2];

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle * Math.PI / 180);
    ctx.fillStyle = this.color;

    idxs.forEach(i => {
        const a = turnRad * frac[i];
        let ix, iy, ox, oy;
        if (this.direction === 'left') {
            const cx = -RAIL_LENGTH;
            ix = cx + ri * Math.cos(a);  iy = ri * Math.sin(a);
            ox = cx + ro * Math.cos(a);  oy = ro * Math.sin(a);
        } else {
            const cx = RAIL_LENGTH + D_TRACK_WIDTH;
            ix = cx - ri * Math.cos(a);  iy = ri * Math.sin(a);
            ox = cx - ro * Math.cos(a);  oy = ro * Math.sin(a);
        }
        const dx = ox - ix, dy = oy - iy;
        const len = Math.sqrt(dx*dx + dy*dy);
        if (len < 0.1) return;
        const nx = -dy/len * tieW[i]/2, ny = dx/len * tieW[i]/2;
        ctx.beginPath();
        ctx.moveTo(ix+nx, iy+ny); ctx.lineTo(ox+nx, oy+ny);
        ctx.lineTo(ox-nx, oy-ny); ctx.lineTo(ix-nx, iy-ny);
        ctx.closePath(); ctx.fill();
    });

    ctx.restore();
    }

    // ========== _sync(), draw(), contains()は基底クラスから継承 ==========

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        this._sync();
        const eps = [];

        // 内側カーブの起点（凹）- 次のレールの基準点
        eps.push({
            ...this.components[0].getEndpoints()[0],
            id: this.id + '-1',
            type: 'concave'
        });
        
        // 内側カーブの終点（凸）- 次のレールの基準点
        eps.push({
            ...this.components[0].getEndpoints()[1],
            id: this.id + '-2',
            type: 'convex'
        });

        // 外側カーブの起点（凹）
        eps.push({
            ...this.components[1].getEndpoints()[0],
            id: this.id + '-3',
            type: 'concave'
        });
        
        // 外側カーブの終点（凸）
        eps.push({
            ...this.components[1].getEndpoints()[1],
            id: this.id + '-4',
            type: 'convex'
        });

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        return this.direction === 'right' ? 'Dr' : 'Dl';
    }
    
    getRailType() {
        return 'doubleCurve';
    }
    
    toggleType() {
        // DoubleCurveRailはタイプ切替なし
    }
    
    toggleReverse() {
        this._toggleProperty('direction', 'left', 'right');
    }
	
	getRailOptions() {
        return {
            direction: this.direction
        };
    }

}

class UTurnRail extends ComplexRail {
    constructor(x, y, id, type = 'U') {
        // typeをisReversedに変換
        const isReversed = (type === 'V' || type === 'v');
        
        super(x, y, id, {
            isReversed: isReversed,
            color: COLORS.UTURN.base,
            highlightColor: COLORS.UTURN.highlight
        });
        
        // 互換性のためtypeプロパティも保持
        this.type = type;
        
        this._sync();  // 初期構築
        
        // 定数（元のスクリプトから）
        this.DOUBLE_TRACK_DISTANCE_RATIO = 0.278;
        this.URAIL_RADIUS_RATIO = 0.62037;
        this.URAIL_CNCT_R_RATIO = 1.02351;
        
        // 端点構造の説明（Uターンレール）:
        // U字型に180度折り返すレール
        // type='U': 通常、type='V': 逆向き
    }
    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;
        const base = this.angle;
        const angleRad = base * Math.PI / 180;
        const rev = (this.type === 'V' || this.type === 'v') ? -1 : 1;
        const b = (this.type === 'V' || this.type === 'v') ? 0 : 1;
        const c = (this.type === 'V' || this.type === 'v') ? 1 : 0;
        const dir = (this.type === 'V' || this.type === 'v') ? 'right' : 'left';
        const dir2 = (this.type === 'V' || this.type === 'v') ? 'left' : 'right';
 
//起点からの接続レール
		const Curve1 = new Curve(this.x, this.y, this.id + '-U1', dir,RAIL_LENGTH * this.URAIL_CNCT_R_RATIO); 
			Curve1.angle = base;
			Curve1.color = this.color;
			Curve1.highlightColor = this.highlightColor;

//ターン円
		const C1end = Curve1.getEndpoints()[1];
		const UturnMain = new Curve(C1end.x, C1end.y, this.id +'-U2',dir2,RAIL_LENGTH * this.URAIL_RADIUS_RATIO);
		UturnMain.angle = C1end.angle;
		UturnMain.turnAngle = 270;
		UturnMain.color = this.color;
		UturnMain.highlightColor = this.highlightColor;

//もう一つの接続レール
		const { x: track1OffsetX, y: track1OffsetY } = rotatePoint(D_TRACK_WIDTH * rev, 0 , angleRad);
		const Curve2 = new Curve(this.x + track1OffsetX, this.y + track1OffsetY, this.id + '-U3', dir2 ,RAIL_LENGTH * this.URAIL_CNCT_R_RATIO); 
				Curve2.angle = base;
				Curve2.color = this.color;
				Curve2.highlightColor = this.highlightColor;
        
//レールでないパーツ（構造材。中心線抽出の対象外）
		const UturnPart1 = new Curve(C1end.x, C1end.y, this.id +'-p1',dir,RAIL_LENGTH * this.URAIL_RADIUS_RATIO);
		UturnPart1.angle = reversedegAngle(C1end.angle);
		UturnPart1.turnAngle = 90;
		UturnPart1.color = this.color;
		UturnPart1.highlightColor = this.highlightColor;

        UturnPart1.isTrack = false;
        this.components.push(Curve1,UturnMain,Curve2,UturnPart1);
    }

    /* =========================
       描画
    ========================= */
    draw() {

        this._sync();

		this.drawFacilities();

        // 走行線と構造材の区別は isTrack フラグによる（位置依存にしない）
        const track = this.trackComponents();
        const structure = this.structureComponents();
		structure.forEach(c => c.drawWithWidth(14, this.color,0,0));

        if (useRealisticRendering) {
            // リアル描画（層ごと全体）
            track.forEach(c => c.drawWithWidth(14, 'black'));
            track.forEach(c => c.drawWithWidth(12, this.color));
            track.forEach(c => c.drawWithWidth(6, this.highlightColor));
            track.forEach(c => c.drawWithWidth(4, this.color));
        }else if (useRealisticRendering2) {
			track[0].drawWithWidth(5, this.color, 4, 0);
			track[1].drawWithWidth(5, this.color, 0, 0);
			track[2].drawWithWidth(5, this.color, 4, 0);
            track.forEach(c => c.drawWithDoubleLine(2, 'black', 6));
            track.forEach(c => c.drawWithDoubleLine(3, 'black', 3.5));
            track.forEach(c => c.drawWithDoubleLine(3, this.color, 4.5));
        }else{
            // シンプル描画
            track.forEach(c => c.draw());
        }
    }

	drawFacilities(){
        const a = (this.type === 'V' || this.type === 'v') ? -1 : 1;
        const angleRad = this.angle * Math.PI / 180;
        const deg_sin = -Math.sin(angleRad);
        const deg_cos = -Math.cos(angleRad);

        const a1 = RAIL_LENGTH * this.URAIL_CNCT_R_RATIO * 0.5;
        const b1 = RAIL_LENGTH * this.URAIL_CNCT_R_RATIO * 0.15 * a;
        const d1 = RAIL_LENGTH * a * this.DOUBLE_TRACK_DISTANCE_RATIO;
        
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        
        // 塗りつぶし部分（複線の間）
		/*
		(-b1,a1)-------(d1+b1,a1)
			\            /
		    (6,0)------(d1-6,0)
		
		*/
        ctx.fillStyle = this.color;
        ctx.beginPath();

        ctx.moveTo(6*a,0);//原点
        ctx.lineTo(-b1,a1 );
        ctx.lineTo(d1+b1,a1 );
        ctx.lineTo(d1-6*a,0);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
	}

    /* =========================
       endpoint
    ========================= */
    getEndpoints() {
        const rev = (this.type === 'V' || this.type === 'v') ? -1 : 1;
        const angleRad = this.angle * Math.PI / 180;
		const { x: track1OffsetX, y: track1OffsetY } = rotatePoint(D_TRACK_WIDTH * rev, 0 , angleRad);
      
        return [
            { x: this.x, y: this.y, angle: this.angle, id: `${this.id}-1`, type: 'concave' },
            { x: this.x + track1OffsetX, y: this.y + track1OffsetY, angle: this.angle , id: `${this.id}-3`, type: 'concave' }
        ];
    }

    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        return this.type === 'U' ? 'PUu' : 'PUv';
    }
    
    getRailType() {
        return 'uturn';
    }
    
     toggleType() {

    }
    
    toggleReverse() {
		this.type = (this.type === 'U') ? 'V' : 'U';
        this._dirty = true;
        this._sync();
	}
	
	getRailOptions() {
        return {
            type: this.type
        };
    }

}

