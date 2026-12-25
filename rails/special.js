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

// ============================================================
// StationJ28Rail — J-28 街の駅（保存記号 F28）
// ============================================================
// 直線レール1本分の長さで、ホームは凸端を前とした場合に必ず
// 左側にある。左右バリエーションは作らず、反対側に置く場合は
// 1/4レールで継手の向きを調整する運用とする（2026-12-23決定）。
// 保存記号は情景部品のF系列（F＋商品番号）で、将来の踏切・
// トンネル・鉄橋も同じ規則で拡張する。既存のJ/Jv/Jcジョイント
// 記号とは衝突しない。
//
// 寸法はSketchUp CADパーツ（refs/sketchup、SketchUp 6.4.112形式）
// から採取した比率に基づく仮置き定数。商品サイズは箱サイズの
// 可能性があるため根拠にしない。CAD実寸（mm）: R-01直線は幅38・
// 本体長215（凸継手込み224）・高さ8.5、J-14/J-22橋脚は高さ66、
// J-28駅は全幅117・長さ224・全高71。駅内レール中心を基準に、
// 占有範囲は左80mm・右37mm、ホーム上面は幅39mm（左73〜34mm）・
// 高さ20mm、屋根は幅40mm（左73〜33mm）・軒65mm・棟71mm。
// シミュレータ換算は1単位=2.7mm（80単位=216mm）、1層=66mm。
// CAD自体が近似のため、実測値が取れたらこの定数だけ差し替える。
// 局所座標は u=横（凸を前として左が負）、v=縦（凹端0→凸端80）、
// z=レール基準高さからの相対値（層単位）。
const STATION_J28_DIMS = {
    length: RAIL_LENGTH,
    // ホーム上面（CAD: 中心から左73〜34mm、幅39mm）。
    // プラットフォーム自体は原寸に戻す（2026-12-23指示）。
    platformU0: -27,
    platformU1: -12.6,
    // ホームとレールの間を埋める別部材の接続パーツ。
    // 写真でホーム下段の台座がレール側へ張り出す形を根拠に、
    // ホーム上面（0.30層）より一段低い台状とする。
    platformConnectorU0: -12.6,
    platformConnectorU1: -6,
    platformConnectorTopZ: 0.15, // 約10mm（設計判断）
    platformV0: 0,
    platformV1: RAIL_LENGTH,
    platformBaseZ: 0,
    platformTopZ: 0.30, // CADホーム上面高さ20mm / 66mm
    // 屋根（不透明。CAD: 左73〜33mm、縦5〜220mmで凸端を少し越える）。
    roofU0: -27,
    roofU1: -12.2,
    roofV0: 1.9,
    roofV1: RAIL_LENGTH + 1.9,
    roofEaveZ: 0.98, // CAD軒65mm / 66mm
    roofRidgeZ: 1.08, // CAD棟71mm / 66mm
    // 駅舎・売店相当の背面ブロック。
    buildingU0: -24.1,
    buildingU1: -15.6,
    // 駅舎は前（凹端）から4・5節目だけに置く指示（2026-12-23）。
    // 駅長80単位を8節（各10単位）とみなし v=30〜50 とする。
    buildingV0: 30,
    buildingV1: 50,
    buildingTopZ: 0.76, // CAD駅舎上面50mm / 66mm
    // 屋根支柱は緑色2本。CAD採取（2026-12-23）: 中心は
    // 駅内座標x=27mm（レール中心から左53mm→u=-19.6）、
    // y=10mmと205mm（レール本体215mm→v=3.7と76.3）。
    // 段付きで下段12mm角（z20〜33mm）、中段10mm角
    // （z33〜50mm）、上段は直径6.5mmの円柱（z50〜67mm）。
    columnVs: [3.7, 76.3],
    columnU: -19.6,
    columnHalf: 2.2, // 下段半幅 6mm / 2.7
    // 柱上端は屋根下面より低くし、屋根を突き抜けない
    // （2026-12-23指示）。柱位置u=-19.6での屋根下面は
    // 約0.99層、柱の奥側縁でも約0.98層なので0.97とする。
    columnTopZ: 0.97,
    // ホーム端の黄色帯（点字ブロック帯）。接続パーツ上ではなく、
    // 原寸プラットフォームのレール側端に置く。
    yellowBandU0: -14.4,
    yellowBandU1: -12.8,
    // ストップレールの黄色部材と、反対側のGO-STOPスイッチ部。
    stopMemberU0: -2.2,
    stopMemberU1: 2.2,
    // CADの黄色ストップ部材上面は長さ132mm（y=42〜174mm）。
    // レール本体215mmとの比で v=15.6〜64.7（長さ49.1単位）。
    stopMemberV0: 15.6,
    stopMemberV1: 64.7,
    switchU0: 7,
    switchU1: 13.7,
    switchV0: 32,
    switchV1: 48,
    // 占有範囲（CAD全幅117mm: 中心から左80mm・右37mm）。
    footprintU0: -29.6,
    footprintU1: 13.7,
    footprintV0: 0,
    footprintV1: RAIL_LENGTH
};

class StationJ28Rail extends ComplexRail {
    constructor(x, y, id, options = {}) {
        super(x, y, id, {
            ...options,
            color: options.color || COLORS.STRAIGHT.base,
            highlightColor: options.highlightColor || COLORS.STRAIGHT.highlight
        });
        this.railType = 'stationJ28';
        this.length = RAIL_LENGTH;
        // 将来の列車走行用: ストップレールの停車位置（駅中央）。
        // 黄色部材・スイッチ部の描写と対応する。
        this.stopInfo = { type: 'manualStop', positionV: RAIL_LENGTH / 2 };
        // ホーム左右の表裏切替は存在しない。
        this.canToggleReverse = false;
        this.canToggleType = false;
        this._sync();
    }

    _buildComponents() {
        this.components.length = 0;
        const track = new StraightRail(this.x, this.y, this.id + '-track', RAIL_LENGTH, {
            color: this.color,
            highlightColor: this.highlightColor,
            z: this.z
        });
        track.angle = this.angle;
        track.z = this.z;
        track.isTrack = true;
        this.components.push(track);
    }

    getEndpoints() {
        this._sync();
        const eps = this.components[0].getEndpoints();
        return [
            { ...eps[0], id: this.id + '-1', type: 'concave', z: this.z },
            { ...eps[1], id: this.id + '-2', type: 'convex', z: this.z }
        ];
    }

    // 情景立体定義。走行線はcomponentsの直線中心線で扱い、
    // ホーム・屋根・駅舎・支柱は中心線にしない。
    getScenerySolids() {
        const d = STATION_J28_DIMS;
        const solids = [
            { kind: 'box', part: 'platform', layer: 'base',
              u0: d.platformU0, u1: d.platformU1,
              v0: d.platformV0, v1: d.platformV1,
              z0: d.platformBaseZ, z1: d.platformTopZ,
              color: '#b8bcc2', edgeColor: 'rgba(70,75,85,0.8)' },
            // ホームとレールを接続する別部材。原寸ホームとは
            // part・高さ・色を分け、一段低い台として描く。
            { kind: 'box', part: 'platformConnector', layer: 'base',
              u0: d.platformConnectorU0, u1: d.platformConnectorU1,
              v0: d.platformV0, v1: d.platformV1,
              z0: d.platformBaseZ, z1: d.platformConnectorTopZ,
              color: '#929ca6', edgeColor: 'rgba(55,65,75,0.9)' },
            // ホーム端の黄色帯（点字ブロック帯、全長）。
            { kind: 'box', part: 'yellowBand', layer: 'overlay',
              u0: d.yellowBandU0, u1: d.yellowBandU1,
              v0: d.platformV0 + 1, v1: d.platformV1 - 1,
              z0: d.platformTopZ, z1: d.platformTopZ + 0.03,
              color: '#ffd21f', edgeColor: 'rgba(150,110,0,0.7)' },
            { kind: 'box', part: 'building', layer: 'base',
              u0: d.buildingU0, u1: d.buildingU1,
              v0: d.buildingV0, v1: d.buildingV1,
              z0: d.platformTopZ, z1: d.buildingTopZ,
              color: '#e8e0cc', edgeColor: 'rgba(90,80,60,0.8)' },
            // ストップレールの黄色部材（レール中央に沿う）。
            // 走行線中心線・接続判定には影響させない情景描写。
            { kind: 'box', part: 'stopMember', layer: 'overlay',
              u0: d.stopMemberU0, u1: d.stopMemberU1,
              v0: d.stopMemberV0, v1: d.stopMemberV1,
              z0: 0.02, z1: 0.10,
              color: '#ffd21f', edgeColor: 'rgba(150,110,0,0.8)' },
            // GO-STOPスイッチ台（ホーム反対側中央）と黄色レバー。
            { kind: 'box', part: 'switchBase', layer: 'base',
              u0: d.switchU0, u1: d.switchU1,
              v0: d.switchV0, v1: d.switchV1,
              z0: 0, z1: 0.18,
              color: '#1e90ff', edgeColor: 'rgba(20,60,120,0.85)' },
            { kind: 'box', part: 'switchLever', layer: 'overlay',
              u0: 9, u1: 11, v0: 38, v1: 42,
              z0: 0.18, z1: 0.30,
              color: '#ffd21f', edgeColor: 'rgba(150,110,0,0.85)' },
            // 屋根は現物どおり片流れ（クリーム色、不透明）。
            // 電車側（レール側u1）が高く、ホーム奥側（u0）が低い
            // （2026-12-23実ブラウザ確認で勾配を反転）。
            // shedのz0はu1側、z1はu0側の高さ。
            { kind: 'shed', part: 'roof', layer: 'overlay',
              u0: d.roofU0, u1: d.roofU1,
              v0: d.roofV0, v1: d.roofV1,
              z0: d.roofRidgeZ, z1: d.roofEaveZ, thickness: 0.04,
              color: '#f6e7b8', edgeColor: 'rgba(130,110,60,0.85)' }
        ];
        // 支柱はCADどおり段付きの緑色2本。上端は屋根下面
        // より低く、屋根を突き抜けない。最上段の上面は屋根下で
        // 常時隠れるため描かない（面重心深度で屋根より後に描かれ
        // 屋根上面に見えるのを防ぐ、2026-12-23修正）。
        d.columnVs.forEach(v => {
            const tiers = [
                { half: d.columnHalf, z0: d.platformTopZ, z1: 0.50 },
                { half: 1.85, z0: 0.50, z1: 0.76 },
                { half: 1.2, z0: 0.76, z1: d.columnTopZ }
            ];
            tiers.forEach((t, tierIndex) => {
                solids.push({ kind: 'box', part: 'column', layer: 'overlay',
                    hideTop: tierIndex === tiers.length - 1,
                    u0: d.columnU - t.half, u1: d.columnU + t.half,
                    v0: v - t.half, v1: v + t.half,
                    z0: t.z0, z1: t.z1,
                    color: '#1faa59', edgeColor: 'rgba(10,90,45,0.85)' });
            });
        });
        // 駅名標1枚は出来がよいとの評価で残す（2026-12-23）。
        // 屋根下に吊る薄い板で、削除前の形・位置のまま。
        solids.push({ kind: 'box', part: 'sign', layer: 'overlay',
            u0: -13.4, u1: -12.8, v0: 58, v1: 70,
            z0: 0.78, z1: 0.94,
            color: '#ffffff', edgeColor: 'rgba(40,80,140,0.9)' });
        return solids;
    }

    _localToWorld(u, v) {
        const a = this.angle * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        return {
            x: this.x + u * cos - v * sin,
            y: this.y + u * sin + v * cos
        };
    }

    _worldToLocal(mx, my) {
        const a = this.angle * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        const dx = mx - this.x, dy = my - this.y;
        return { u: cos * dx + sin * dy, v: -sin * dx + cos * dy };
    }

    getFootprint() {
        const d = STATION_J28_DIMS;
        return [
            this._localToWorld(d.footprintU0, d.footprintV0),
            this._localToWorld(d.footprintU1, d.footprintV0),
            this._localToWorld(d.footprintU1, d.footprintV1),
            this._localToWorld(d.footprintU0, d.footprintV1)
        ];
    }

    contains(mx, my) {
        const d = STATION_J28_DIMS;
        const { u, v } = this._worldToLocal(mx, my);
        return u >= d.footprintU0 && u <= d.footprintU1 &&
               v >= d.footprintV0 && v <= d.footprintV1;
    }

    // 平面図: base（ホーム・接続パーツ・駅舎・スイッチ台）はレール下、
    // overlay（黄色帯・ストップ部材・屋根）はレール上に描く
    // 2パス方式。支柱は屋根を突き抜けて見えるため平面図では
    // 描かない（2026-12-23指示、アイソメでは描く）。
    // drawAllではbaseを全レール分先に描き、overlayは各レール本体の
    // 直後（z順の位置）で描く。下の駅の屋根・ストップバーが上を
    // 横切るレールより後に描かれないようにするため（2026-12-23指示）。
    // 単体draw()では両方描く。
    drawSceneryPlan(layer) {
        const d = STATION_J28_DIMS;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        if (layer === 'base') {
            // 原寸プラットフォーム
            ctx.fillStyle = '#c9ccd2';
            ctx.strokeStyle = 'rgba(70,75,85,0.85)';
            ctx.lineWidth = 1;
            ctx.fillRect(d.platformU0, d.platformV0,
                         d.platformU1 - d.platformU0,
                         d.platformV1 - d.platformV0);
            ctx.strokeRect(d.platformU0, d.platformV0,
                           d.platformU1 - d.platformU0,
                           d.platformV1 - d.platformV0);
            // ホームとレールを接続する別パーツ（濃い灰色の台）
            ctx.fillStyle = '#929ca6';
            ctx.strokeStyle = 'rgba(55,65,75,0.9)';
            ctx.fillRect(d.platformConnectorU0, d.platformV0,
                         d.platformConnectorU1 - d.platformConnectorU0,
                         d.platformV1 - d.platformV0);
            ctx.strokeRect(d.platformConnectorU0, d.platformV0,
                           d.platformConnectorU1 - d.platformConnectorU0,
                           d.platformV1 - d.platformV0);
            // 駅舎・売店（前から4・5節目 v=30〜50 のみ）
            ctx.fillStyle = '#efe6d0';
            ctx.strokeStyle = 'rgba(90,80,60,0.85)';
            ctx.fillRect(d.buildingU0, d.buildingV0,
                         d.buildingU1 - d.buildingU0,
                         d.buildingV1 - d.buildingV0);
            ctx.strokeRect(d.buildingU0, d.buildingV0,
                           d.buildingU1 - d.buildingU0,
                           d.buildingV1 - d.buildingV0);
            // GO-STOPスイッチ台
            ctx.fillStyle = '#1e90ff';
            ctx.strokeStyle = 'rgba(20,60,120,0.9)';
            ctx.fillRect(d.switchU0, d.switchV0,
                         d.switchU1 - d.switchU0,
                         d.switchV1 - d.switchV0);
            ctx.strokeRect(d.switchU0, d.switchV0,
                           d.switchU1 - d.switchU0,
                           d.switchV1 - d.switchV0);
        } else if (layer === 'overlay') {
            // ストップレールの黄色部材
            ctx.fillStyle = '#ffd21f';
            ctx.strokeStyle = 'rgba(150,110,0,0.9)';
            ctx.lineWidth = 0.8;
            ctx.fillRect(d.stopMemberU0, d.stopMemberV0,
                         d.stopMemberU1 - d.stopMemberU0,
                         d.stopMemberV1 - d.stopMemberV0);
            ctx.strokeRect(d.stopMemberU0, d.stopMemberV0,
                           d.stopMemberU1 - d.stopMemberU0,
                           d.stopMemberV1 - d.stopMemberV0);
            // スイッチの黄色レバー
            ctx.fillStyle = '#ffd21f';
            ctx.fillRect(9, 38, 2, 4);
            ctx.strokeRect(9, 38, 2, 4);
            // 片流れ屋根（不透明、クリーム色）。高い側に線を入れる。
            ctx.fillStyle = '#f6e7b8';
            ctx.strokeStyle = 'rgba(130,110,60,0.9)';
            ctx.lineWidth = 1;
            ctx.fillRect(d.roofU0, d.roofV0,
                         d.roofU1 - d.roofU0, d.roofV1 - d.roofV0);
            ctx.strokeRect(d.roofU0, d.roofV0,
                           d.roofU1 - d.roofU0, d.roofV1 - d.roofV0);
            // 高い側は電車側（u1側）
            ctx.beginPath();
            ctx.moveTo(d.roofU1 - 1.2, d.roofV0);
            ctx.lineTo(d.roofU1 - 1.2, d.roofV1);
            ctx.stroke();
            // ホーム端の黄色帯。原寸ホーム端は屋根投影内にあるため、
            // 平面図では屋根の後に描いて帯の位置を見えるようにする。
            ctx.fillStyle = '#ffd21f';
            ctx.strokeStyle = 'rgba(150,110,0,0.85)';
            ctx.lineWidth = 0.8;
            ctx.fillRect(d.yellowBandU0, d.platformV0 + 1,
                         d.yellowBandU1 - d.yellowBandU0,
                         d.platformV1 - d.platformV0 - 2);
            ctx.strokeRect(d.yellowBandU0, d.platformV0 + 1,
                           d.yellowBandU1 - d.yellowBandU0,
                           d.platformV1 - d.platformV0 - 2);
            // 支柱は平面図では描かない（屋根を突き抜けて見えるため）
            // 駅名標1枚（屋根の電車側縁に沿う薄い板。屋根の
            // 上に描くことで屋根に隠れず、突き抜けても見えない）
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = 'rgba(40,80,140,0.95)';
            ctx.lineWidth = 0.8;
            ctx.fillRect(-13.4, 58, 0.6, 12);
            ctx.strokeRect(-13.4, 58, 0.6, 12);
        }
        ctx.restore();
    }

    draw(skipScenery = false) {
        this._sync();
        if (!skipScenery) this.drawSceneryPlan('base');
        this.drawParts(this.components);
        if (!skipScenery) this.drawSceneryPlan('overlay');
    }

    toShortcut() { return 'F28'; }
    getRailType() { return 'stationJ28'; }
    getRailOptions() { return {}; }
    toggleType() {}
    toggleReverse() {}
}


// ============================================================
// AutoTransferStationRail — 自動のりかえ駅（保存記号 FA）
// ============================================================
// 島式ホームを挟む2線の駅本体。基準寸法はplalayout指定
// （2026-12-23）で、長さは基本レール1.5本分（120単位）、
// 線間は基本レールの1/2（40単位）。その他はCAD採取値
// （全幅215mm・全高66mm・島式ホーム幅39mm/上面高20mm・
// 屋根幅38mm/高59〜66mm）と現物写真に基づく見栄えの仮置き。
// 商品番号が確認できないため、保存記号はF系列の例外として
// FA（F=情景部品、A=Automatic）とする。
//
// 局所座標は駅中心基準で、u=横（左線-20、右線+20）、
// v=縦（手前0→奥120）、z=レール基準高さからの相対値。
// レール原点（this.x/y）はeps[0]（右線・手前・凹）の位置で、
// 局所座標とのずれは sceneryLocalOffset で描画側へ伝える。
// 端点順は進行の基準線（右線）を先に置く:
//   eps[0] 右線手前 凹（angle）
//   eps[1] 右線奥   凸（angle）
//   eps[2] 左線奥   凹（angle+180、左線の進行入口）
//   eps[3] 左線手前 凸（angle+180、左線の進行出口）
// 2線の凹凸は互いに逆向きで、逆方向運転が前提の形。
// 追加直後の進行マーカーは入ってきた線（右線）の延長側
// eps[1]（凹進行で置いた場合はeps[0]）を優先する。
const AUTO_TRANSFER_STATION_DIMS = {
    length: RAIL_LENGTH * 1.5,       // 120単位
    trackOffset: RAIL_LENGTH * 0.25, // 中心から各線まで20単位、線間40
    baseU0: -40, baseU1: 40,         // CAD全幅215mm ≒ 79.6単位
    baseV0: 0, baseV1: RAIL_LENGTH * 1.5,
    baseTopZ: 0.09,
    trackBedTopZ: 0.03, // レール下は切り分けて一段下げる
    cornerTabU: 40, baseBodyU: 36, cornerTabV: 20, // 四隅の張り出し
    platformU0: -7.2, platformU1: 7.2, // CAD島式ホーム幅39mm
    platformV0: 2, platformV1: RAIL_LENGTH * 1.5 - 2,
    platformTopZ: 0.30,              // CADホーム上面高20mm / 66mm
    yellowBandInnerU: 5.8, yellowBandOuterU: 7.2,
    // V字型屋根。中央の谷が低く、両縁が高い。
    // 階上に重ねられるよう勾配を緩やかにし、屋根最高部を
    // 含め駅全体を1.0層以内に収める（2026-12-23指示）。
    // 実ブラウザ確認でまだ少し高いとの指摘を受け段階的に下げ、
    // 2段重ね確認後さらに0.02層下げて谷0.84・縁0.90層とする。
    roofU0: -7.0, roofU1: 7.0,
    roofV0: -2, roofV1: RAIL_LENGTH * 1.5 + 2,
    roofValleyZ: 0.84, roofEdgeZ: 0.90, roofThickness: 0.04,
    // 朱色円柱4本。上端は屋根谷下面（0.80層）に合わせ、
    // 屋根を突き抜けない。上面は描かない（hideTop相当）。
    columnVs: [12, 52, 72, 108],
    columnRadius: 2.6,
    columnTopZ: 0.80,
    footprintU0: -40, footprintU1: 40,
    footprintV0: 0, footprintV1: RAIL_LENGTH * 1.5
};

class AutoTransferStationRail extends ComplexRail {
    constructor(x, y, id, options = {}) {
        super(x, y, id, {
            ...options,
            color: options.color || COLORS.STRAIGHT.base,
            highlightColor: options.highlightColor || COLORS.STRAIGHT.highlight
        });
        this.railType = 'stationAutoTransfer';
        this.length = AUTO_TRANSFER_STATION_DIMS.length;
        this.isDoubleTrack = true;
        // 同じ駅端に並ぶ端点ペア（手前端[1,4]、奥端[2,3]）。
        // グループ切断時にペア全体を除外するために使う。
        this.endpointPairs = [[1, 4], [2, 3]];
        // 情景立体の局所座標（駅中心基準）とレール原点
        // （eps[0]=右線手前）のずれ。描画側が加算する。
        this.sceneryLocalOffset = {
            u: -AUTO_TRANSFER_STATION_DIMS.trackOffset, v: 0
        };
        // 将来の列車走行用ギミック状態。進入列車が停車し、
        // 反対側のロックが外れて停車中の列車が発車する
        // 状態機械へ接続する前提で、停車位置・進行方向・
        // 切替スイッチ位置・ロック側を保持する。
        this.stopInfo = {
            type: 'autoTransfer',
            tracks: [
                { side: 'right', endpointIndices: [0, 1],
                  directionV: 1, stopPositionV: 60, switchPositionV: 35 },
                { side: 'left', endpointIndices: [2, 3],
                  directionV: -1, stopPositionV: 60, switchPositionV: 85 }
            ],
            lockedSide: 'right',
            manualSwitch: true
        };
        // 島式ホームのため左右バリエーション・表裏切替はない。
        this.canToggleReverse = false;
        this.canToggleType = false;
        this._sync();
    }

    _localToWorld(u, v) {
        const d = AUTO_TRANSFER_STATION_DIMS;
        const a = this.angle * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        const du = u - d.trackOffset;
        return {
            x: this.x + du * cos - v * sin,
            y: this.y + du * sin + v * cos
        };
    }

    _worldToLocal(mx, my) {
        const d = AUTO_TRANSFER_STATION_DIMS;
        const a = this.angle * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        const dx = mx - this.x, dy = my - this.y;
        return {
            u: cos * dx + sin * dy + d.trackOffset,
            v: -sin * dx + cos * dy
        };
    }

    _buildComponents() {
        this.components.length = 0;
        const d = AUTO_TRANSFER_STATION_DIMS;
        // 右線: 原点eps[0]（手前・凹）から奥eps[1]（凸）へ。
        const right = new StraightRail(this.x, this.y, this.id + '-R',
            d.length, { color: this.color,
                        highlightColor: this.highlightColor, z: this.z });
        right.angle = this.angle;
        right.z = this.z;
        right.isTrack = true;
        // 左線: 奥eps[2]（凹）から手前eps[3]（凸）へ逆向き。
        const leftOrigin = this._localToWorld(-d.trackOffset, d.length);
        const left = new StraightRail(leftOrigin.x, leftOrigin.y,
            this.id + '-L', d.length,
            { color: this.color,
              highlightColor: this.highlightColor, z: this.z });
        left.angle = this.angle + 180;
        left.z = this.z;
        left.isTrack = true;
        this.components.push(right, left);
    }

    getEndpoints() {
        this._sync();
        const rightEps = this.components[0].getEndpoints();
        const leftEps = this.components[1].getEndpoints();
        return [
            { ...rightEps[0], id: this.id + '-1', type: 'concave', z: this.z },
            { ...rightEps[1], id: this.id + '-2', type: 'convex', z: this.z },
            { ...leftEps[0], id: this.id + '-3', type: 'concave', z: this.z },
            { ...leftEps[1], id: this.id + '-4', type: 'convex', z: this.z }
        ];
    }

    // 情景立体定義。走行線2本はcomponentsの直線中心線で扱い、
    // 台座・ホーム・屋根・柱・ホーム上構造物・信号機・
    // 切替機構は中心線にしない。座標は駅中心基準の局所座標。
    getScenerySolids() {
        const d = AUTO_TRANSFER_STATION_DIMS;
        const solids = [];
        const box = (part, layer, u0, u1, v0, v1, z0, z1,
                     color, edgeColor, extra = {}) => {
            solids.push({ kind: 'box', part, layer, u0, u1, v0, v1,
                          z0, z1, color, edgeColor, ...extra });
        };

        // 青い台座。四隅が張り出す段付き輪郭とし、レール下は
        // 切り分けて一段低い道床にする。道床面だけ深度バイアスで
        // レール区間より先に描き、レールが底板に沈んで見えない
        // ようにする（2026-12-23指示）。台座本体にまでバイアスを
        // 掛けると、2段重ねで下段屋根が上段台座より後に描かれ、
        // クリーム色の小矩形として覗くため掛けない。
        const baseOpts = { uSegmentWidth: 7, segmentLength: 5 };
        const trackBedOpts = { ...baseOpts, depthBias: -18 };
        // 中央帯（ホーム下）と外側帯（スイッチ側）
        box('basePlate', 'base', -13, 13, d.baseV0, d.baseV1,
            0, d.baseTopZ, '#1450b4', 'rgba(10,35,90,0.85)', baseOpts);
        [-1, 1].forEach(side => {
            box('basePlate', 'base',
                side < 0 ? -d.baseBodyU : 27,
                side < 0 ? -27 : d.baseBodyU,
                d.baseV0, d.baseV1, 0, d.baseTopZ,
                '#1450b4', 'rgba(10,35,90,0.85)', baseOpts);
            // レール下の道床（一段低く、濃い青）
            box('trackBed', 'base',
                side < 0 ? -27 : 13, side < 0 ? -13 : 27,
                d.baseV0, d.baseV1, 0, d.trackBedTopZ,
                '#0d3a86', 'rgba(8,28,70,0.85)', trackBedOpts);
            // 四隅の張り出し
            [d.baseV0, d.baseV1 - d.cornerTabV].forEach(v0 => {
                box('baseCorner', 'base',
                    side < 0 ? -d.cornerTabU : d.baseBodyU,
                    side < 0 ? -d.baseBodyU : d.cornerTabU,
                    v0, v0 + d.cornerTabV, 0, d.baseTopZ,
                    '#1450b4', 'rgba(10,35,90,0.85)',
                    { ...baseOpts,
                      hideU0Side: side > 0, hideU1Side: side < 0 });
            });
        });
        box('platform', 'base', d.platformU0, d.platformU1,
            d.platformV0, d.platformV1, d.baseTopZ, d.platformTopZ,
            '#b8bcc2', 'rgba(70,75,85,0.8)');
        // ホーム両側の黄色帯（点字ブロック帯）。
        [-1, 1].forEach(side => {
            box('yellowBand', 'overlay',
                side < 0 ? -d.yellowBandOuterU : d.yellowBandInnerU,
                side < 0 ? -d.yellowBandInnerU : d.yellowBandOuterU,
                d.platformV0 + 1, d.platformV1 - 1,
                d.platformTopZ, d.platformTopZ + 0.03,
                '#ffd21f', 'rgba(150,110,0,0.7)');
        });

        // ストップバーは各線のレール上（中心線上）に置く。
        // 右線は手前寄り、左線は奥寄り（進行方向の入口側）で、
        // 2線で位置がずれる。スイッチ部は外側に分けて置き、
        // ストップバーと重ならない（2026-12-23指示）。
        box('stopBar', 'overlay', 17.8, 22.2, 16, 56,
            0.04, 0.16, '#ffd21f', 'rgba(150,110,0,0.85)',
            { segmentLength: 5 });
        box('stopBar', 'overlay', -22.2, -17.8, 64, 104,
            0.04, 0.16, '#ffd21f', 'rgba(150,110,0,0.85)',
            { segmentLength: 5 });
        box('switchMechanism', 'overlay', 29, 34, 28, 44,
            d.baseTopZ, 0.22, '#1a5fc0', 'rgba(10,35,90,0.9)');
        box('switchMechanism', 'overlay', -34, -29, 76, 92,
            d.baseTopZ, 0.22, '#1a5fc0', 'rgba(10,35,90,0.9)');
        box('switchLever', 'overlay', 30, 33, 33, 39,
            0.22, 0.34, '#ffd21f', 'rgba(150,110,0,0.9)');
        box('switchLever', 'overlay', -33, -30, 81, 87,
            0.22, 0.34, '#ffd21f', 'rgba(150,110,0,0.9)');

        // 案内看板2枚（右線側を向く時刻表パネル）。
        [20, 82].forEach(v0 => {
            box('signBoard', 'overlay', 4.4, 5.2, v0, v0 + 18,
                0.32, 0.72, '#0f766e', 'rgba(5,60,55,0.9)');
            box('signPanel', 'overlay', 5.2, 5.45, v0 + 1.5, v0 + 16.5,
                0.38, 0.66, '#f7e08a', 'rgba(120,90,20,0.8)');
            box('signStripe', 'overlay', 5.45, 5.6, v0 + 9, v0 + 16.5,
                0.42, 0.62, '#f4a7c3', 'rgba(150,70,100,0.7)');
        });

        // 地下へ向かう階段（段付きで下っていく開口部＋側壁）。
        for (let i = 0; i < 6; i++) {
            const topZ = d.platformTopZ - i * 0.045;
            box('stairs', 'base', -4, 4, 40 + i * 2.3, 42.3 + i * 2.3,
                Math.max(0.02, topZ - 0.05), topZ,
                i % 2 ? '#9aa1a9' : '#7d858f', 'rgba(55,60,70,0.85)');
        }
        [-1, 1].forEach(side => {
            box('stairWall', 'base',
                side < 0 ? -5 : 4, side < 0 ? -4 : 5, 39, 55,
                d.platformTopZ, 0.48, '#c9ccd2', 'rgba(70,75,85,0.85)');
        });

        // 自販機（中央）。両面に色付きパネルを付ける。
        // 上端は屋根谷下面（0.80層）より低い0.74層とし、
        // 上面は描かず屋根を突き抜けて見えないようにする。
        box('vendingMachine', 'base', -4, 4, 56, 70,
            d.platformTopZ, 0.74, '#f2f2f2', 'rgba(80,80,80,0.85)',
            { hideTop: true });
        [-1, 1].forEach(side => {
            const u0 = side < 0 ? -4.35 : 4;
            const u1 = side < 0 ? -4 : 4.35;
            box('vendingPanel', 'overlay', u0, u1, 57.5, 62,
                0.40, 0.66, '#d93a2b', 'rgba(120,25,15,0.85)');
            box('vendingPanel', 'overlay', u0, u1, 62.5, 68.5,
                0.40, 0.66, '#2b6fd9', 'rgba(20,60,130,0.85)');
        });

        // ベンチ（座面・背もたれ・脚）。
        box('bench', 'base', -3, 3, 74, 86, 0.42, 0.50,
            '#14b8a6', 'rgba(8,90,80,0.9)');
        box('benchBack', 'base', -3, -2.1, 74, 86, 0.50, 0.74,
            '#14b8a6', 'rgba(8,90,80,0.9)');
        [75, 84].forEach(v => {
            box('benchLeg', 'base', -2.4, 2.4, v, v + 1.2,
                d.platformTopZ, 0.42, '#5b6470', 'rgba(40,45,55,0.9)');
        });

        // 四隅の信号は上に駅を重ねられる太く丈夫な支持柱を兼ねる。
        // 天板は付けず柱上面1.0層をそのまま支持面とし、重ね合わせ部の
        // フランジ状の張り出しをなくす。柱は黒。信号の光る面は内側（駅中央側）で
        // レールに対して垂直な面に置き、止まった列車から
        // 見える向きにする（2026-12-23指示）。右線は奥向き
        // 進行なので奥端信号が手前（-v）を向き、左線は
        // 手前向き進行なので手前端信号が奥（+v）を向く。
        // 高架支持カウントには含めない。
        [-35, 35].forEach(u => {
            [8, 112].forEach(v => {
                const inward = v < d.length / 2 ? 1 : -1;
                box('signalPost', 'base', u - 2.3, u + 2.3,
                    v - 2.3, v + 2.3, d.baseTopZ, 1.0,
                    '#111827', 'rgba(0,0,0,0.95)');
                const headV0 = inward > 0 ? v + 2.3 : v - 3.4;
                const headV1 = inward > 0 ? v + 3.4 : v - 2.3;
                box('signalHead', 'overlay', u - 1.4, u + 1.4,
                    headV0, headV1, 0.58, 0.90,
                    '#1f2937', 'rgba(0,0,0,0.95)');
                const lampV0 = inward > 0 ? v + 3.4 : v - 3.65;
                const lampV1 = inward > 0 ? v + 3.65 : v - 3.4;
                box('signalLamp', 'overlay', u - 1.15, u - 0.15,
                    lampV0, lampV1, 0.68, 0.84,
                    '#e63b1f', 'rgba(120,20,10,0.9)');
                box('signalLamp', 'overlay', u + 0.15, u + 1.15,
                    lampV0, lampV1, 0.68, 0.84,
                    '#22c55e', 'rgba(15,90,40,0.9)');
            });
        });

        // 朱色円柱4本（アイソメでは多角柱近似）。
        d.columnVs.forEach(v => {
            solids.push({ kind: 'cylinder', part: 'column',
                layer: 'overlay', centerU: 0, centerV: v,
                radius: d.columnRadius, segments: 12,
                z0: d.platformTopZ, z1: d.columnTopZ, hideTop: true,
                color: '#e63b1f', edgeColor: 'rgba(130,25,10,0.85)' });
        });

        // V字型屋根（中央の谷が低く、両縁が高い。不透明）。
        solids.push({ kind: 'vRoof', part: 'roof', layer: 'overlay',
            u0: d.roofU0, u1: d.roofU1, v0: d.roofV0, v1: d.roofV1,
            z0: d.roofEdgeZ, z1: d.roofValleyZ,
            thickness: d.roofThickness,
            color: '#f6e7b8', edgeColor: 'rgba(130,110,60,0.85)' });
        return solids;
    }

    getFootprint() {
        // 四隅の張り出しを含む段付き輪郭。
        const d = AUTO_TRANSFER_STATION_DIMS;
        const b = d.baseBodyU, c = d.cornerTabU, t = d.cornerTabV;
        const outline = [
            [-c, 0], [c, 0], [c, t], [b, t], [b, d.length - t],
            [c, d.length - t], [c, d.length], [-c, d.length],
            [-c, d.length - t], [-b, d.length - t], [-b, t], [-c, t]
        ];
        return outline.map(([u, v]) => this._localToWorld(u, v));
    }

    contains(mx, my) {
        const d = AUTO_TRANSFER_STATION_DIMS;
        const { u, v } = this._worldToLocal(mx, my);
        if (v < 0 || v > d.length || Math.abs(u) > d.cornerTabU) {
            return false;
        }
        // 張り出しは両端の角部だけ（中央部は本体幅まで）
        if (Math.abs(u) > d.baseBodyU &&
            v > d.cornerTabV && v < d.length - d.cornerTabV) {
            return false;
        }
        return true;
    }

    // 平面図: base（台座・ホーム・階段・自販機・ベンチ・信号支柱）は
    // レール下、overlay（黄色帯・切替機構・屋根・案内看板・信号ヘッド）は
    // 自レール本体直後（z順の位置）で描く。円柱は屋根を突き抜けて
    // 見えるため平面図では描かない（J-28と同じ扱い）。
    drawSceneryPlan(layer) {
        const d = AUTO_TRANSFER_STATION_DIMS;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.translate(-d.trackOffset, 0); // 駅中心基準の局所座標へ
        const rect = (u0, v0, u1, v1, fill, stroke) => {
            ctx.fillStyle = fill;
            ctx.fillRect(u0, v0, u1 - u0, v1 - v0);
            if (stroke) {
                ctx.strokeStyle = stroke;
                ctx.lineWidth = 0.8;
                ctx.strokeRect(u0, v0, u1 - u0, v1 - v0);
            }
        };
        if (layer === 'base') {
            // 四隅の張り出しを含む段付き輪郭の台座
            ctx.beginPath();
            const outline = [
                [-40, 0], [40, 0], [40, 20], [36, 20], [36, 100],
                [40, 100], [40, 120], [-40, 120], [-40, 100],
                [-36, 100], [-36, 20], [-40, 20]
            ];
            outline.forEach(([u, v], i) => {
                if (i === 0) ctx.moveTo(u, v); else ctx.lineTo(u, v);
            });
            ctx.closePath();
            ctx.fillStyle = '#1a5fc0';
            ctx.fill();
            ctx.strokeStyle = 'rgba(10,35,90,0.9)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
            // レール下の道床（一段低い濃い青の帯）
            rect(13, 0, 27, 120, '#0d3a86', null);
            rect(-27, 0, -13, 120, '#0d3a86', null);
            rect(d.platformU0, d.platformV0, d.platformU1, d.platformV1,
                 '#c9ccd2', 'rgba(70,75,85,0.85)');
            // 階段開口部（段の縞で下りを示す）
            rect(-5, 39, 5, 55, '#8b939d', 'rgba(55,60,70,0.9)');
            ctx.strokeStyle = 'rgba(40,45,55,0.9)';
            ctx.lineWidth = 0.8;
            for (let i = 0; i < 6; i++) {
                ctx.beginPath();
                ctx.moveTo(-4, 40 + i * 2.3);
                ctx.lineTo(4, 40 + i * 2.3);
                ctx.stroke();
            }
            // 自販機・ベンチ
            rect(-4, 56, 4, 70, '#f2f2f2', 'rgba(80,80,80,0.9)');
            rect(-3, 74, 3, 86, '#14b8a6', 'rgba(8,90,80,0.9)');
            // 四隅の信号支持柱（天板なし、柱上面が支持面）
            [-35, 35].forEach(u => {
                [8, 112].forEach(v => {
                    rect(u - 2.3, v - 2.3, u + 2.3, v + 2.3,
                         '#111827', 'rgba(0,0,0,0.95)');
                });
            });
        } else if (layer === 'overlay') {
            // ストップバーはレール上（中心線上）、スイッチは外側
            rect(17.8, 16, 22.2, 56, '#ffd21f', 'rgba(150,110,0,0.9)');
            rect(-22.2, 64, -17.8, 104, '#ffd21f', 'rgba(150,110,0,0.9)');
            rect(29, 28, 34, 44, '#1a5fc0', 'rgba(10,35,90,0.9)');
            rect(-34, 76, -29, 92, '#1a5fc0', 'rgba(10,35,90,0.9)');
            rect(30, 33, 33, 39, '#ffd21f', 'rgba(150,110,0,0.9)');
            rect(-33, 81, -30, 87, '#ffd21f', 'rgba(150,110,0,0.9)');
            // ホーム両側の黄色帯（屋根より先に描き、縁だけ見せる）
            rect(-d.yellowBandOuterU, d.platformV0 + 1,
                 -d.yellowBandInnerU, d.platformV1 - 1, '#ffd21f', null);
            rect(d.yellowBandInnerU, d.platformV0 + 1,
                 d.yellowBandOuterU, d.platformV1 - 1, '#ffd21f', null);
            // V字型屋根（中央の谷に線を入れ、左右で陰影を変える）
            rect(d.roofU0, d.roofV0, 0, d.roofV1,
                 '#f3e3b3', 'rgba(130,110,60,0.9)');
            rect(0, d.roofV0, d.roofU1, d.roofV1,
                 '#f8edc8', 'rgba(130,110,60,0.9)');
            ctx.strokeStyle = 'rgba(110,90,45,0.95)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, d.roofV0);
            ctx.lineTo(0, d.roofV1);
            ctx.stroke();
            // 案内看板2枚（屋根の上に薄い板として見せる）
            [20, 82].forEach(v0 => {
                rect(4.4, v0, 5.6, v0 + 18, '#0f766e',
                     'rgba(5,60,55,0.95)');
                rect(4.7, v0 + 1.5, 5.35, v0 + 16.5, '#f7e08a', null);
            });
            // 信号ヘッドと灯は内側（駅中央側）でレールに
            // 垂直な面に置く。止まった列車から見える向き。
            [-35, 35].forEach(u => {
                [8, 112].forEach(v => {
                    const inward = v < d.length / 2 ? 1 : -1;
                    const headV0 = inward > 0 ? v + 2.3 : v - 3.4;
                    const headV1 = inward > 0 ? v + 3.4 : v - 2.3;
                    rect(u - 1.4, headV0, u + 1.4, headV1,
                         '#1f2937', 'rgba(0,0,0,0.95)');
                    const lampV0 = inward > 0 ? v + 3.4 : v - 3.9;
                    const lampV1 = inward > 0 ? v + 3.9 : v - 3.4;
                    rect(u - 1.15, lampV0, u - 0.15, lampV1,
                         '#e63b1f', null);
                    rect(u + 0.15, lampV0, u + 1.15, lampV1,
                         '#22c55e', null);
                });
            });
        }
        ctx.restore();
    }

    draw(skipScenery = false) {
        this._sync();
        if (!skipScenery) this.drawSceneryPlan('base');
        this.drawParts(this.components);
        if (!skipScenery) this.drawSceneryPlan('overlay');
    }

    toShortcut() { return 'FA'; }
    getRailType() { return 'stationAutoTransfer'; }
    getRailOptions() { return {}; }
    toggleType() {}
    toggleReverse() {}
}

// ============================================================
// IronBridgeJ04Rail — J-04 ニュー大鉄橋（保存記号 F04. / F04D）
// ============================================================
// レールと一体化して設置する情景部品（2026-12-23plalayout決定）。
// 長さは直線レール2本分（160単位）。単線は中心線1本・端点2つ、
// 複線は中心線2本（線間22単位）・端点4つで、端点順は複線直線と
// 同じ eps[0]=1本目凹、eps[1]=1本目凸、eps[2]=2本目凹、
// eps[3]=2本目凸とする。追加直後の進行マーカーは入ってきた線
// （1本目）の延長側 eps[1]（凹進行配置では eps[0]）を優先する。
// 中央には端点を作らないため、橋脚は両端だけに生成される。
//
// 寸法はSketchUp CAD採取値に基づく仮置き定数。CAD実寸は
// 本体長430mm（直線2本分）、全幅単線79.5mm・複線138.5mm、
// トラス内側空き幅単線49.5mm・複線108.5mm、トラス厚15mm、
// 全高104mm、レール下面からトラス上端99mm・下5mm、
// 複線線間60mm。換算は1単位=2.7mm、1層=66mm。
// ただしトラス高さは2026-12-24plalayout指示で、CADの
// 99mm（約1.50層）ではなく橋脚と同じ高さに合わせ、
// さらに同日の追加指示でレール基準から上0.95層を上限とする。
// 下側の張り出し
// 5mmは維持する。局所座標は橋中心基準で u=横、v=凹端0→凸端160、
// z=レール基準高さからの相対値（層単位）。
const IRON_BRIDGE_J04_DIMS = {
    length: RAIL_LENGTH * 2,
    trackSpacing: D_TRACK_WIDTH,
    singleInnerHalfU: 49.5 / 2 / 2.7,
    doubleInnerHalfU: 108.5 / 2 / 2.7,
    trussThickness: 15 / 2.7,
    // A: トラス内側の位置は維持し、見かけの厚みは従来の30%にする。
    trussThicknessScale: 0.3,
    bottomZ: -5 / 66,
    topZ: 0.95,
    // CAD側面部材: 下弦節点58mm間隔、上弦節点は半パネル29mmずれ。
    panelLength: 58 / 2.7,
    firstBottomNodeV: 9 / 2.7,
    // 上弦材はCAD側面部材でy=28.46〜395.54mm（長さ367.08mm）
    // しかなく、橋端までは伸びない。節点と同じCAD座標換算で
    // 配置し、端部斜材の上弦節点より少しだけ外で止める。
    topChordStartMm: 28.46,
    topChordEndMm: 395.54,
    // 天井部材（CAD def 3）は単線・複線共通の同一部材で、
    // 63.5×122.5mm、厚さ7mm、長辺方向に2区画の交差を持つ。
    // 単線は長辺を橋の長手方向へ、複線は長辺を橋の幅方向へ
    // 向けて両端寄りに1枚ずつ置き、中央部は開ける。
    // 配置開始位置は橋端基準mmで、橋長方向の占有長さは
    // 向きに応じて長辺122.5mm／短辺63.5mmになる。
    ceilingMemberMm: { long: 122.5, short: 63.5, thickness: 7, bays: 2 },
    ceilingPlacementStartsMm: { single: [33.5, 268], double: [33.5, 327] },
    // 複線の中央支持部（CAD def 5）はトラス内側全幅108.5mm×
    // 長さ49.5mm×厚さ5mmの板で、橋中央・レール下面にある。
    // 2線の間と側面下部に赤く見える。単線の同部材は長手向きの
    // 底盤状になるため、plalayout指示で描かない。
    centerSupportDoubleMm: { width: 108.5, length: 49.5, thickness: 5 }
};

class IronBridgeJ04Rail extends ComplexRail {
    constructor(x, y, id, options = {}) {
        super(x, y, id, {
            ...options,
            color: options.color || COLORS.STRAIGHT.base,
            highlightColor: options.highlightColor || COLORS.STRAIGHT.highlight
        });
        this.doubleTrack = !!(options.doubleTrack || options.double);
        this.railType = this.doubleTrack ? 'bridgeJ04Double' : 'bridgeJ04Single';
        this.length = IRON_BRIDGE_J04_DIMS.length;
        this.isDoubleTrack = this.doubleTrack;
        if (this.doubleTrack) {
            this.endpointPairs = [[1, 3], [2, 4]];
            // レール原点は1本目（中心基準u=-11）の凹端。
            this.sceneryLocalOffset = {
                u: IRON_BRIDGE_J04_DIMS.trackSpacing / 2, v: 0
            };
        }
        this.canToggleReverse = false;
        this.canToggleType = false;
        this._sync();
    }

    _originLocalU() {
        return this.doubleTrack
            ? -IRON_BRIDGE_J04_DIMS.trackSpacing / 2 : 0;
    }

    _innerHalfU() {
        const d = IRON_BRIDGE_J04_DIMS;
        return this.doubleTrack ? d.doubleInnerHalfU : d.singleInnerHalfU;
    }

    _trussThickness() {
        const d = IRON_BRIDGE_J04_DIMS;
        return d.trussThickness * d.trussThicknessScale;
    }

    _outerHalfU() {
        return this._innerHalfU() + this._trussThickness();
    }

    // 共通天井部材の配置。単線は長辺が橋長方向、複線は長辺が
    // 橋幅方向になるため、橋長方向の占有長さだけが変わる。
    // innerSideは橋中央側の端がv0側かv1側かを示す。
    _ceilingMembers() {
        const d = IRON_BRIDGE_J04_DIMS;
        const member = d.ceilingMemberMm;
        const starts = this.doubleTrack
            ? d.ceilingPlacementStartsMm.double
            : d.ceilingPlacementStartsMm.single;
        const extentMm = this.doubleTrack ? member.short : member.long;
        return starts.map((startMm, index) => ({
            v0: startMm / 2.7,
            v1: (startMm + extentMm) / 2.7,
            bays: member.bays,
            innerSide: index === 0 ? 'v1' : 'v0'
        }));
    }

    _localToWorld(u, v) {
        const a = this.angle * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        const du = u - this._originLocalU();
        return {
            x: this.x + du * cos - v * sin,
            y: this.y + du * sin + v * cos
        };
    }

    _worldToLocal(mx, my) {
        const a = this.angle * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        const dx = mx - this.x, dy = my - this.y;
        return {
            u: cos * dx + sin * dy + this._originLocalU(),
            v: -sin * dx + cos * dy
        };
    }

    _buildComponents() {
        this.components.length = 0;
        const d = IRON_BRIDGE_J04_DIMS;
        const centers = this.doubleTrack
            ? [-d.trackSpacing / 2, d.trackSpacing / 2] : [0];
        centers.forEach((centerU, index) => {
            const origin = this._localToWorld(centerU, 0);
            const track = new StraightRail(origin.x, origin.y,
                this.id + '-track' + (index + 1), d.length, {
                    color: this.color,
                    highlightColor: this.highlightColor,
                    z: this.z
                });
            track.angle = this.angle;
            track.z = this.z;
            track.isTrack = true;
            this.components.push(track);
        });
    }

    getEndpoints() {
        this._sync();
        const eps = [];
        this.components.forEach((track, index) => {
            const trackEps = track.getEndpoints();
            eps.push({ ...trackEps[0],
                id: this.id + '-' + (index * 2 + 1),
                type: 'concave', z: this.z });
            eps.push({ ...trackEps[1],
                id: this.id + '-' + (index * 2 + 2),
                type: 'convex', z: this.z });
        });
        return eps;
    }

    // 情景立体定義。走行線はcomponentsの直線中心線で扱い、
    // 赤いトラス・天井フレームは中心線にしない。単線はレール底の
    // 底盤・中央支持部を描かない（2026-12-24plalayout指示）。
    // 複線はCADどおり橋中央の支持板をレール下面に描く。
    getScenerySolids() {
        const d = IRON_BRIDGE_J04_DIMS;
        const inner = this._innerHalfU();
        const outer = this._outerHalfU();
        const solids = [];
        const red = '#c92a20';
        const edge = 'rgba(90,15,10,0.9)';
        const box = (part, layer, u0, u1, v0, v1, z0, z1,
                     color, extra = {}) => {
            solids.push({ kind: 'box', part, layer, u0, u1, v0, v1,
                          z0, z1, color, edgeColor: edge, ...extra });
        };

        const bottomNodes = [];
        for (let i = 0; i < 8; i++) {
            bottomNodes.push(d.firstBottomNodeV + i * d.panelLength);
        }
        const topNodes = bottomNodes.slice(0, 7)
            .map(v => v + d.panelLength / 2);
        [-1, 1].forEach(side => {
            const u0 = side < 0 ? -outer : inner;
            const u1 = side < 0 ? -inner : outer;
            // 下弦材・上弦材。内側面（u=±inner）を固定し、
            // トラス厚みは従来の30%とする（CAD主平面厚7mm、
            // 弦材フランジ厚15mmに対しても細い側に寄せた値）。
            box('trussChord', 'overlay', u0, u1, 0, d.length,
                d.bottomZ, 0.10, red, { segmentLength: 10 });
            // 上弦材の天端は橋端まで伸ばさない。CADの
            // y=28.46〜395.54mmを節点と同じ換算で配置し、両端とも
            // 端部斜材の上弦節点の少し外で止める（全長にすると
            // 天端が橋端へ張り出して見える）。
            box('trussChord', 'overlay', u0, u1,
                d.topChordStartMm / 2.7, d.topChordEndMm / 2.7,
                d.topZ - 0.16, d.topZ, red, { segmentLength: 10 });
            // 端柱はCADどおり両端の短い柱のみで、太い門型
            // フレームにはしない。天端は下弦材上面で止め、
            // 端部斜材が上弦節点へ上がる。
            [0, d.length].forEach(v => {
                box('trussEndPost', 'overlay', u0, u1,
                    Math.max(0, v - 1.0), Math.min(d.length, v + 1.0),
                    d.bottomZ, 0.10, red);
            });
            // 斜材はCADどおりWarren型。下弦節点と半パネルずれた
            // 上弦節点を交互につなぎ、二等辺三角形が連なる。
            // 垂直材は途中パネルには置かない。
            topNodes.forEach((topV, i) => {
                [[bottomNodes[i], topV], [topV, bottomNodes[i + 1]]]
                    .forEach(([v0, v1], j) => {
                        solids.push({ kind: 'beam',
                            part: 'trussDiagonal', layer: 'overlay',
                            u0, u1, v0,
                            z0: j === 0 ? 0.08 : d.topZ - 0.14,
                            v1,
                            z1: j === 0 ? d.topZ - 0.14 : 0.08,
                            halfWidth: 0.045, color: red,
                            edgeColor: edge });
                    });
            });
        });

        // 複線の中央支持板。トラス内側全幅・橋中央に置き、
        // レール下面（z=0）から下へ5mm分とする。base層で
        // レールより先に描くため、平面図では2線の間に見える。
        if (this.doubleTrack) {
            const supportLength = d.centerSupportDoubleMm.length / 2.7;
            box('centerSupport', 'base', -inner, inner,
                d.length / 2 - supportLength / 2,
                d.length / 2 + supportLength / 2,
                d.bottomZ, 0, red,
                { segmentLength: 6, uSegmentWidth: 8 });
        }

        // 天井は全体に張らず、共通天井部材を両端寄りに置いて
        // 四角枠と交差ビームを描き、中央部は開ける。単線は
        // 長辺が橋長方向で長さ方向2区画、複線は長辺が橋幅方向で
        // 幅方向2区画になる。区画の境目（単線は横材、複線は
        // 中央長手梁）も同じ部材定義から生成する。
        const ceilingZ = d.topZ - 0.08;
        this._ceilingMembers().forEach(member => {
            const { v0, v1, bays } = member;
            const crossBeamVs = this.doubleTrack
                ? [v0, v1]
                : Array.from({ length: bays + 1 },
                    (_, i) => v0 + (v1 - v0) * i / bays);
            crossBeamVs.forEach(v => {
                box('ceilingCrossBeam', 'overlay', -outer, outer,
                    v - 0.7, v + 0.7, d.topZ - 0.16, d.topZ, red,
                    { uSegmentWidth: 4 });
            });
            // 天井部材の長辺側枠。トラス内側面に沿って両端の横材を
            // つなぎ、四角枠が欠けて見えないようにする。
            [-1, 1].forEach(side => {
                const u0 = side < 0 ? -inner : inner - 1.4;
                box('ceilingSideBeam', 'overlay', u0, u0 + 1.4,
                    v0, v1, d.topZ - 0.16, d.topZ, red,
                    { segmentLength: 4 });
            });
            const bayRects = this.doubleTrack
                ? [[-inner, 0, v0, v1], [0, inner, v0, v1]]
                : Array.from({ length: bays }, (_, i) => [
                    -inner, inner,
                    v0 + (v1 - v0) * i / bays,
                    v0 + (v1 - v0) * (i + 1) / bays]);
            bayRects.forEach(([u0, u1, bayV0, bayV1]) => {
                [[u0, bayV0, u1, bayV1], [u1, bayV0, u0, bayV1]]
                    .forEach(([uu0, vv0, uu1, vv1]) => {
                        solids.push({ kind: 'beam3d',
                            part: 'ceilingDiagonal', layer: 'overlay',
                            p0: [uu0, vv0, ceilingZ],
                            p1: [uu1, vv1, ceilingZ],
                            halfWidth: 0.65, halfThickness: 0.07,
                            segments: 8,
                            color: red, edgeColor: edge });
                    });
            });
            if (this.doubleTrack) {
                // 中央長手梁は両端の横材まで届かせ、天井枠の中で
                // 自由端がでっぱって見えないようにする。
                box('ceilingCenterBeam', 'overlay', -0.7, 0.7,
                    v0, v1, d.topZ - 0.16, d.topZ, red,
                    { segmentLength: 4 });
            }
        });
        return solids;
    }

    getFootprint() {
        const d = IRON_BRIDGE_J04_DIMS;
        const outer = this._outerHalfU();
        return [
            this._localToWorld(-outer, 0),
            this._localToWorld(outer, 0),
            this._localToWorld(outer, d.length),
            this._localToWorld(-outer, d.length)
        ];
    }

    contains(mx, my) {
        const d = IRON_BRIDGE_J04_DIMS;
        const { u, v } = this._worldToLocal(mx, my);
        return Math.abs(u) <= this._outerHalfU() &&
               v >= 0 && v <= d.length;
    }

    // 平面図: 単線は底盤を描かず、複線は中央支持板をbase層で
    // レール下に描く。薄いトラス側帯と両端寄り天井区画の
    // 枠・交差線は自レール本体直後に描き、天井中央部は開ける。
    drawSceneryPlan(layer) {
        const d = IRON_BRIDGE_J04_DIMS;
        const inner = this._innerHalfU();
        const outer = this._outerHalfU();
        const thickness = this._trussThickness();
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.translate(-this._originLocalU(), 0);
        if (layer === 'base') {
            if (this.doubleTrack) {
                const supportLength =
                    d.centerSupportDoubleMm.length / 2.7;
                ctx.fillStyle = '#c92a20';
                ctx.strokeStyle = 'rgba(90,15,10,0.95)';
                ctx.lineWidth = 0.8;
                ctx.fillRect(-inner, d.length / 2 - supportLength / 2,
                    inner * 2, supportLength);
                ctx.strokeRect(-inner, d.length / 2 - supportLength / 2,
                    inner * 2, supportLength);
            }
            ctx.restore();
            return;
        }
        if (layer !== 'overlay') {
            ctx.restore();
            return;
        }
        // トラス側帯（内側位置固定、厚みは従来の30%）
        ctx.fillStyle = '#c92a20';
        ctx.strokeStyle = 'rgba(90,15,10,0.95)';
        ctx.lineWidth = 0.8;
        [-1, 1].forEach(side => {
            const u0 = side < 0 ? -outer : inner;
            ctx.fillRect(u0, 0, thickness, d.length);
            ctx.strokeRect(u0, 0, thickness, d.length);
        });
        // 天井は共通部材の両端寄り配置だけに枠・境目・交差線を
        // 描き、中央部は開ける（塗りつぶしなし）。複線中央線は
        // 両端の横材まで届かせる。
        ctx.strokeStyle = 'rgba(160,25,15,0.95)';
        this._ceilingMembers().forEach(member => {
            const { v0, v1, bays } = member;
            ctx.lineWidth = 1.4;
            ctx.strokeRect(-outer, v0, outer * 2, v1 - v0);
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            // 長辺側枠（トラス内側面）
            ctx.moveTo(-inner, v0);
            ctx.lineTo(-inner, v1);
            ctx.moveTo(inner, v0);
            ctx.lineTo(inner, v1);
            if (this.doubleTrack) {
                ctx.moveTo(0, v0);
                ctx.lineTo(0, v1);
            } else {
                for (let i = 1; i < bays; i++) {
                    const v = v0 + (v1 - v0) * i / bays;
                    ctx.moveTo(-outer, v);
                    ctx.lineTo(outer, v);
                }
            }
            const bayRects = this.doubleTrack
                ? [[-inner, 0, v0, v1], [0, inner, v0, v1]]
                : Array.from({ length: bays }, (_, i) => [
                    -inner, inner,
                    v0 + (v1 - v0) * i / bays,
                    v0 + (v1 - v0) * (i + 1) / bays]);
            bayRects.forEach(([u0, u1, bayV0, bayV1]) => {
                ctx.moveTo(u0, bayV0);
                ctx.lineTo(u1, bayV1);
                ctx.moveTo(u1, bayV0);
                ctx.lineTo(u0, bayV1);
            });
            ctx.stroke();
        });
        ctx.restore();
    }

    draw(skipScenery = false) {
        this._sync();
        if (!skipScenery) this.drawSceneryPlan('base');
        this.drawParts(this.components);
        if (!skipScenery) this.drawSceneryPlan('overlay');
    }

    // 単線は終端付きF04.で出す。終端なしF04の次に複線系（DS等）が
    // 来るとF04DSを複線鉄橋F04D+直線Sと誤読するため（2026-12-25緊急修正）
    toShortcut() { return this.doubleTrack ? 'F04D' : 'F04.'; }
    getRailType() { return this.railType; }
    getRailOptions() { return { doubleTrack: this.doubleTrack }; }
    toggleType() {}
    toggleReverse() {}
}
