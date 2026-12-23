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
