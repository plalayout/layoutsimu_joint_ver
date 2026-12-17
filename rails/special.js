class Figure8PointRail extends ComplexRail {
    constructor(x, y, id, pointType = 'R', direction = 'left') {
        super(x, y, id, {
            pointType: pointType,
            direction: direction,
            color: COLORS.FIGURE8.base,
            highlightColor: COLORS.FIGURE8.highlight
        });
        this.components = [];
        this._sync();  // 初期構築
        
        // 端点構造の説明（実在製品に合わせた定義）:
        // R型: 起点(凹) → 1本目終点(凸) + 2本目終点(凹)
        //      起点から左右に分岐。1本目は接続元、2本目は接続先
        // L型: 起点(凹) → 1本目終点(凸) → 2本目終点(凸)
        //      1本目終点から180度反転して2本目。両方とも接続元
    }

    /* =========================
       内部構築
    ========================= */
    _buildComponents() {
        this.components.length = 0;

        const base = this.angle;
        const dir = this.direction;
		const oppDir = (dir === 'left') ? 'right' : 'left';

        /* ===== R 系：起点共有・左右分岐（実在製品のR型） ===== */
        if (this.pointType === 'R') {

            // 左（または右）カーブ：凸
            const c1 = new Curve(this.x, this.y, this.id + '-A', dir);
            c1.angle = base ;
            c1.color = this.color;
            c1.highlightColor = this.highlightColor;

            // 反対側カーブ：凹（direction を反転）
            
            const c2 = new Curve(this.x, this.y, this.id + '-B', oppDir);
            c2.angle = base ;
            c2.color = this.color;
            c2.highlightColor = this.highlightColor;

            this.components.push(c1, c2);
        }

        /* ===== L 系：1本目終点から折り返し（実在製品のL型） ===== */
        else {

            // 1本目：通常カーブ
            const c1 = new Curve(this.x, this.y, this.id + '-A', dir);
            c1.angle = base ;
            c1.color = this.color;
            c1.highlightColor = this.highlightColor;

            // 2本目：1本目終点から 180° 反転
            const ep = c1.getEndpoints()[1];

            const c2 = new Curve(ep.x, ep.y, this.id + '-B', dir);
            c2.angle = reversedegAngle(ep.angle) ;
            c2.color = this.color;
            c2.highlightColor = this.highlightColor;

            this.components.push(c1, c2);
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

        // R型の場合：起点共有・左右分岐（実在製品のR型）
        if (this.pointType === 'R') {
            // 1本目終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // 2本目終点（凹）- L型は2本目が凹（接続を受ける側）
            const ep3 = this.components[1].getEndpoints()[1];
            eps.push({
                x: ep3.x,
                y: ep3.y,
                angle: reversedegAngle(ep3.angle),  // 凹なので角度を反転
                id: this.id + '-3',
                type: 'concave'
            });
        }
        // L型の場合：1本目終点から折り返し（実在製品のR型）
        else {
            // 1本目終点（凸）
            eps.push({
                ...this.components[0].getEndpoints()[1],
                id: this.id + '-2',
                type: 'convex'
            });

            // 2本目終点（凸）- R型は2本目も凸
            eps.push({
                ...this.components[1].getEndpoints()[1],
                id: this.id + '-3',
                type: 'convex'
            });
        }

        return eps;
    }    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
        const isRType = this.pointType === 'R';
        const isReversed = this.direction === 'right';
        
        if (isRType) {
            return isReversed ? 'PErv' : 'PEr.';
        } else {
            return isReversed ? 'PElv' : 'PEl.';
        }
    }
    
    getRailType() {
        return 'figure8';
    }
    
    toggleType() {
        this.pointType = (this.pointType === 'R') ? 'L' : 'R';
        this._dirty = true;
        this._sync();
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

// ============================================================
// ZeroLengthRailBase / FlagRail / ConcaveJointRail
// ============================================================

/**
 * 長さ0特殊ジョイントの基底クラス
 * 旗描画・ヒットテスト・ラベル編集を共通化
 */
class ZeroLengthRailBase extends RailBase {
    constructor(x, y, id, options = {}) {
        super(x, y, id, options);
        this.label = options.label || this.defaultLabel();
        // 旗描画パラメータ（ワールド座標）
        // ポール: ジョイント中心(x,y)から斜め上右(x+OFFSET_X, y+HEIGHT)へ
        this.POLE_OFFSET_X = 20;   // ポール先端のX方向オフセット（斜め）
        this.POLE_HEIGHT   = 30;   // ポールの高さ
        // 旗サイズ（画面座標px）
        this.FLAG_W = 48;
        this.FLAG_H = 20;
    }

    defaultLabel() { return ''; }
    getFlagColor()  { return '#AAAAAA'; }
    getFlagBorder() { return '#333333'; }

    // サブクラスで実装
    getEndpoints() { return []; }
    toShortcut()   { return 'N'; }
    getRailType()  { return 'flag'; }
    getRailOptions() { return { label: this.label }; }

    // ========== 旗の画面座標を返す ==========
    _getFlagScreenPos() {
        // ポール根本: ジョイント中心、先端: 斜め上右（ワールド座標）
        const rootWorld  = { x: this.x,                    y: this.y };
        const tipWorld   = { x: this.x + this.POLE_OFFSET_X, y: this.y + this.POLE_HEIGHT };
        const rootScreen = worldToScreen(rootWorld.x, rootWorld.y);
        const tipScreen  = worldToScreen(tipWorld.x,  tipWorld.y);
        return { rootScreen, tipScreen };
    }

    // ========== 描画 ==========
    draw() {
        const { rootScreen, tipScreen } = this._getFlagScreenPos();

        // ---- 現在のtransformをリセットして画面座標で描画 ----
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        // ジョイント本体（赤縦線）をワールド座標系で描く必要があるので
        // 一旦transformを戻して本体を描画
        ctx.restore();
        ctx.save();

        // 本体（ジョイント面の縦線）
        this._drawBody();

        // 画面座標に切り替えてポール・旗を描画
        ctx.restore();
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        // ポール
        ctx.beginPath();
        ctx.moveTo(rootScreen.x, rootScreen.y);
        ctx.lineTo(tipScreen.x,  tipScreen.y);
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 旗矩形
        const fx = tipScreen.x;
        const fy = tipScreen.y - this.FLAG_H;
        ctx.fillStyle   = this.getFlagColor();
        ctx.strokeStyle = this.getFlagBorder();
        ctx.lineWidth   = 1;
        ctx.fillRect(fx, fy, this.FLAG_W, this.FLAG_H);
        ctx.strokeRect(fx, fy, this.FLAG_W, this.FLAG_H);

        // ラベルテキスト
        ctx.fillStyle  = '#222222';
        ctx.font       = 'bold 11px sans-serif';
        ctx.textAlign  = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.label, fx + this.FLAG_W / 2, fy + this.FLAG_H / 2);

        ctx.restore();
    }

    // 本体（ジョイント面の縦線）— サブクラスで上書き可
    _drawBody() {
        // ワールド座標系で描画（drawAll が設定したtransformを使用）
        const hw = 6; // 縦線の半幅（ワールド座標）
        ctx.beginPath();
        ctx.moveTo(this.x, this.y - hw);
        ctx.lineTo(this.x, this.y + hw);
        ctx.strokeStyle = this.getFlagColor();
        ctx.lineWidth = 2.5 / scale;
        ctx.stroke();
    }

    // ========== ヒットテスト（旗エリアのみ・画面座標） ==========
    hitTestFlag(screenX, screenY) {
        const { tipScreen } = this._getFlagScreenPos();
        const fx = tipScreen.x;
        const fy = tipScreen.y - this.FLAG_H;
        return screenX >= fx && screenX <= fx + this.FLAG_W &&
               screenY >= fy && screenY <= fy + this.FLAG_H;
    }

    drawFacilities() {}

    // ワールド座標での当たり判定（旗エリアで判定）
    contains(mx, my) {
        // ワールド座標を画面座標に変換
        const screen = worldToScreen(mx, my);
        
        // 旗の矩形範囲をチェック
        const { tipScreen } = this._getFlagScreenPos();
        const fx = tipScreen.x;
        const fy = tipScreen.y - this.FLAG_H;
        
        return screen.x >= fx && screen.x <= fx + this.FLAG_W &&
               screen.y >= fy && screen.y <= fy + this.FLAG_H;
    }
}

// ============================================================
// FlagRail — メモ(N) / セクション境界(Nb)
// ============================================================
class FlagRail extends ZeroLengthRailBase {
    constructor(x, y, id, options = {}) {
        super(x, y, id, options);
        this.breakGroup = options.breakGroup || false;
        this.label = options.label || this.defaultLabel();
        this.hasEditLabel = true;  // 編集メニュー用フラグ
    }

    defaultLabel() {
        return this.breakGroup ? 'セクション境界' : 'メモ';
    }

    getFlagColor() {
        return this.breakGroup ? '#FF6666' : '#ADD8E6';
    }

    getEndpoints() {
        const angle = this.angle;
        return [
            { id: `${this.id}-ep1`, x: this.x, y: this.y, angle: angle,       type: 'convex' },
            { id: `${this.id}-ep2`, x: this.x, y: this.y, angle: angle,       type: 'concave' },
        ];
    }

    _drawBody() {
        const hw = 6 / scale;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y - hw);
        ctx.lineTo(this.x, this.y + hw);
        ctx.strokeStyle = this.breakGroup ? '#CC0000' : '#6699CC';
        ctx.lineWidth = 2.5 / scale;
        ctx.stroke();
    }

    toShortcut() {
        const base = this.breakGroup ? 'Nb' : 'N';
        const def  = this.breakGroup ? 'セクション境界' : 'メモ';
        return this.label !== def ? `${base}{${this.label}}` : base;
    }
    getRailType()  { return 'flag'; }
    getRailOptions() {
        return { label: this.label, breakGroup: this.breakGroup };
    }
}

// ============================================================
// ConcaveJointRail — 凹凹接続アダプター(Na)
// ============================================================
class ConcaveJointRail extends ZeroLengthRailBase {
    constructor(x, y, id, options = {}) {
        super(x, y, id, options);
        this.label = options.label || this.defaultLabel();
        this.hasEditLabel = true;  // 編集メニュー用フラグ
    }

    defaultLabel() { return '凸凸Joint'; }
    getFlagColor()  { return '#FFD700'; }

    getEndpoints() {
        const angle = this.angle;
        return [
            { id: `${this.id}-ep1`, x: this.x, y: this.y, angle: angle,       type: 'convex' },
            { id: `${this.id}-ep2`, x: this.x, y: this.y, angle: angle + 180,  type: 'convex' },
        ];
    }

    _drawBody() {
        const hw = 6 / scale;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y - hw);
        ctx.lineTo(this.x, this.y + hw);
        ctx.strokeStyle = '#CC9900';
        ctx.lineWidth = 2.5 / scale;
        ctx.stroke();
    }

    toShortcut() {
        return this.label !== '凸凸Joint' ? `Na{${this.label}}` : 'Na';
    }
    getRailType()  { return 'concavejoint'; }
    getRailOptions() {
        return { label: this.label };
    }
}

//

