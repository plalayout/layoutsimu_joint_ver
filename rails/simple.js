class StraightRail extends SimpleRail {
            constructor(x, y, id, length = RAIL_LENGTH, options = {}) {
                super(x, y, id, {
                    ...options,
                    color: options.color || COLORS.STRAIGHT.base,
                    highlightColor: options.highlightColor || COLORS.STRAIGHT.highlight
                });
                this.length = length;  // height から length に変更
                
		       // railTypeを自動設定
				if (options.railType) {
					this.railType = options.railType;
				} else if (length === RAIL_LENGTH) {
					this.railType = 'straight';
				} else if (length === RAIL_LENGTH * 2) {
					this.railType = 'doubleStraight';
				} else if (length === RAIL_LENGTH * 0.5) {
					this.railType = 'halfStraight';
				} else if (length === RAIL_LENGTH * 0.25) {
			// 端点タイプで区別
					if (this.startType === 'convex' && this.endType === 'convex') {
						this.railType = 'quarterVV';
					} else if (this.startType === 'concave' && this.endType === 'concave') {
						this.railType = 'quarterCC';
					} else {
						this.railType = 'quarter';
					}
				} else if (length === RAIL_LENGTH / 6) {
				// 端点タイプで区別
					if (this.startType === 'convex' && this.endType === 'convex') {
						this.railType = 'sixthVV';
					} else if (this.startType === 'concave' && this.endType === 'concave') {
						this.railType = 'sixthCC';
					} else {
						this.railType = 'sixth';
					}
				} else {
		           this.railType = 'customStraight';
				}
		   
		        // Q直線（1/4直線）の場合のみタイプ切替可能
		        if (length === RAIL_LENGTH * 0.25) {
		            this.canToggleType = true;
		        }
		   }

            // draw()は基底クラスから継承（useRealisticRendering2のみオーバーライド）
            
            drawRealistic2() {
                // StraightRailはs_offset, e_offsetの両方を使う
                this.drawWithDoubleLine(2, 'black', 6);
                this.drawWithWidth(5, this.color, 4, 4);
                this.drawWithDoubleLine(3, this.highlightColor, 3.5);
                this.drawWithDoubleLine(3, this.color, 4.5);
            }
            
            drawWithWidth(width, color,s_offset=0,e_offset=0) {
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.rotate(this.angle * Math.PI / 180);
                ctx.fillStyle = color;
                ctx.fillRect(-width / 2, s_offset, width, this.length-(s_offset + e_offset));
				ctx.restore();
            }
			
            drawWithDoubleLine(width, color,offset) {
                ctx.save();
				ctx.translate(this.x, this.y);
                ctx.rotate(this.angle * Math.PI / 180);
                ctx.fillStyle = color;
                ctx.fillRect(-width / 2+offset, 0, width, this.length);
				ctx.fillRect(-width / 2-offset, 0, width, this.length);
		
				ctx.restore();
            }

            contains(mx, my) {
 
				const scaledX = (mx ) ;
				const scaledY = (my ) ;

				const angleRad = -this.angle * Math.PI / 180;
                const cos = Math.cos(angleRad);
                const sin = Math.sin(angleRad);
                const localX = cos * (scaledX - this.x) - sin * (scaledY - this.y) + this.x;
                const localY = sin * (scaledX - this.x) + cos * (scaledY - this.y) + this.y;
                return (localX >= this.x - this.width / 2 && localX <= this.x + this.width / 2 &&
                        localY >= this.y  && localY <= this.y + this.length);
            }

            getEndpoints() {
                const angleRad = this.angle * Math.PI / 180;
                const cos = Math.cos(angleRad);
                const sin = Math.sin(angleRad);
                const x1 = this.x;
                const y1 = this.y;
                const x2 = this.x - (this.length) * sin;
                const y2 = this.y + (this.length) * cos;
                
                // 端点の角度調整
                // 通常（起点:凹、終点:凸）: そのまま
                // 起点が凸の場合のみ: 起点の角度を180度反転
                // 終点が凹の場合のみ: 終点の角度を180度反転
                const angle1 = this.startType === 'convex' ? reversedegAngle(this.angle) : this.angle;
                const angle2 = this.endType === 'concave' ? reversedegAngle(this.angle) : this.angle;
                
                return [
            	   { x: x1, y: y1, angle: angle1, id: `${this.id}-1`, type: this.startType },
            	   { x: x2, y: y2, angle: angle2, id: `${this.id}-2`, type: this.endType }		];
            }
            
            // ========== 新規追加メソッド ==========
            
            toShortcut() {
                if (this.length === RAIL_LENGTH ) return 'S';	
                if (this.length === RAIL_LENGTH * 2) return 'BS';
                if (this.length === RAIL_LENGTH * 0.5) return 'H';

                if (this.length === RAIL_LENGTH * 0.25) {

				// 端点の凹凸を見て確実に判定
					if (this.startType === 'convex' && this.endType === 'convex') return 'Qv';
					if (this.startType === 'concave' && this.endType === 'concave') return 'Qc';
					if (this.startType === 'concave' && this.endType === 'convex') return 'Q.';
				// 異常パターン
						return 'xQ';  // unknown quarter
                }
                if (this.length === RAIL_LENGTH / 6) {
                    if (this.startType === 'convex' && this.endType === 'convex') return 'Jv';
                    if (this.startType === 'concave' && this.endType === 'concave') return 'Jc';
                    return 'xJ';
                }
                return 'xS';
            }
            
            getRailType() {
                return 'straight';
            }
            
            toggleType() {
				
                // 直線レールはタイプ変換なし
				if(this.length === RAIL_LENGTH * 0.25){
	            const current = `${this.startType}-${this.endType}`;
                
                // 凹凸 → 凹凹 → 凸凸 → 凹凸 の順で切り替え
                if (current === 'concave-convex') {
                    this.startType = 'concave';
                    this.endType = 'concave';
                } else if (current === 'concave-concave') {
                    this.startType = 'convex';
                    this.endType = 'convex';
                } else {
                    this.startType = 'concave';
                    this.endType = 'convex';
                }		
				}
			
			}
            
            toggleReverse() {
                // 直線レールは表裏なし
            }
			
			getRailOptions() {
                const opts = { 
                    length: this.length,
                    railType: this.railType  // ✅ 常にrailTypeを含める
                };
                // 1/4直線または1/6直線の場合は端点タイプも含める
                if (this.length === RAIL_LENGTH * 0.25 || this.length === RAIL_LENGTH / 6) {
                    opts.startType = this.startType;
                    opts.endType = this.endType;
                }
                return opts;
            }
			
}
// ========== ニュー坂レール ==========
class SlopeStraightRail extends StraightRail {
    constructor(x, y, id, options = {}) {
        super(x, y, id, RAIL_LENGTH * 2, {
            ...options,
            color: options.color || '#FF8C00',
            highlightColor: options.highlightColor || '#FFA500',
            railType: 'slopeStr'
        });
        this.railType = 'slopeStr';
        this.reversed = options.reversed || false;
        this.slopeDelta = this.reversed ? -1.0 : 1.0;
        this.canToggleReverse = true;
    }

    getEndpoints() {
        const eps = super.getEndpoints();
        eps[0].z = this.z;
        eps[1].z = this.z + this.slopeDelta;
        return eps;
    }

    toShortcut() {
        return this.reversed ? 'GSv' : 'GS.';
    }
}


class Slide extends SimpleRail {
            constructor(x, y, id, slide, length = RAIL_LENGTH) {
                super(x, y, id, {
                    color: COLORS.SLIDE.base,
                    highlightColor: COLORS.SLIDE.highlight
                });
                this.length = length;
                this.slide = slide;
                this.isReversed = (this.slide < 0) ? true : false;
                this.railType = 'slide';
                
                // S字レールは裏/表切り替え可能
                this.canToggleReverse = true;
           }

            // draw()は基底クラスから継承（useRealisticRendering2のみオーバーライド）
            
            drawRealistic2() {
                // Slideは中央の線の幅が6（他は5）
                this.drawWithDoubleLine(2, 'black', 6);
                this.drawWithWidth(6, this.color, 4);
                this.drawWithDoubleLine(3, this.highlightColor, 3.5);
                this.drawWithDoubleLine(3, this.color, 4.5);
            }
            
            drawWithWidth(width, color, offset = 0) {
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.rotate(this.angle * Math.PI / 180);
				ctx.strokeStyle = color;
				ctx.lineWidth = width;
                ctx.lineCap = 'butt';

				ctx.beginPath();
				ctx.moveTo(0, offset);
				ctx.bezierCurveTo(0, this.length * 0.5, this.slide, this.length * 0.5, this.slide, this.length-offset);
				ctx.stroke();
				ctx.restore();
            }
			
			drawWithDoubleLine(width, color,offset=0) {
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.rotate(this.angle * Math.PI / 180);

				const p0 = { x: 0,  		y:0 };
				const p1 = { x: 0, 		y:this.length * 0.5 };
				const p2 = { x: this.slide, 	y:this.length * 0.5 };
				const p3 = { x: this.slide, 	y:this.length };
				ctx.strokeStyle = color;
				ctx.lineWidth = width;
                ctx.lineCap = 'butt';

				ctx.beginPath();
				drawOffsetBezier(ctx, p0, p1, p2, p3,  offset);
				drawOffsetBezier(ctx, p0, p1, p2, p3, -offset);
				ctx.restore();
            }

            contains(mx, my) {
                const angleRad = -this.angle * Math.PI / 180;
                const cos = Math.cos(angleRad);
                const sin = Math.sin(angleRad);
                const localY = sin * (mx - this.x) + cos * (my - this.y) + this.y;
                const localX = cos * (mx - this.x) - sin * (my - this.y) + this.x - (localY- this.y)/this.length * this.slide ;

                return (localX >= this.x - this.width / 2 && localX <= this.x + this.width / 2 &&
                        localY >= this.y  && localY <= this.y + this.length);
            }

            getEndpoints() {
                const angleRad = this.angle * Math.PI / 180;
                const cos = Math.cos(angleRad);
                const sin = Math.sin(angleRad);
                const x1 = this.x;
                const y1 = this.y;
                const x2 = this.x - (this.length) * sin + this.slide * cos ;
                const y2 = this.y + (this.length) * cos + this.slide * sin ; 
                return [
            	   { x: x1, y: y1, angle: this.angle, id: `${this.id}-1`, type: 'concave' },
            	   { x: x2, y: y2, angle: this.angle, id: `${this.id}-2`, type: 'convex' }		];
            }
            
            // ========== 新規追加メソッド ==========
            
            toShortcut() {
                return this.slide > 0 ? 'Zr' : 'Zl';
            }
            
            getRailType() {
                return 'slide';
            }
            
            toggleType() {}
            
            toggleReverse() {
			
			this.slide = -this.slide;
			
			}
			
			getRailOptions() {
				return {reversed: this.isReversed
				};
			}
			
}

// オフセット曲線を描画(スライドレール描写補助）
//
// 使用例 p0,p1,p2,p3:{x: y:}の座標　

function drawOffsetBezier(ctx, p0, p1, p2, p3, offset, steps = 16) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const pt = cubicBezierPoint(t, p0, p1, p2, p3);
        const tan = cubicBezierTangent(t, p0, p1, p2, p3);
        const n = normalVector(tan);
        const offPt = { x: pt.x + n.x * offset, y: pt.y + n.y * offset };
        if (i === 0) ctx.moveTo(offPt.x, offPt.y);
        else ctx.lineTo(offPt.x, offPt.y);
    }
    ctx.stroke();
}

// 3次ベジェ曲線の点を計算
function cubicBezierPoint(t, p0, p1, p2, p3) {
    const mt = 1 - t;
    const x = mt**3 * p0.x +
              3 * mt**2 * t * p1.x +
              3 * mt * t**2 * p2.x +
              t**3 * p3.x;
    const y = mt**3 * p0.y +
              3 * mt**2 * t * p1.y +
              3 * mt * t**2 * p2.y +
              t**3 * p3.y;
    return { x, y };
}

// 接線ベクトル
function cubicBezierTangent(t, p0, p1, p2, p3) {
    const mt = 1 - t;
    const x = 3 * mt**2 * (p1.x - p0.x) +
              6 * mt * t * (p2.x - p1.x) +
              3 * t**2 * (p3.x - p2.x);
    const y = 3 * mt**2 * (p1.y - p0.y) +
              6 * mt * t * (p2.y - p1.y) +
              3 * t**2 * (p3.y - p2.y);
    return { x, y };
}

// 法線ベクトル（正規化）
function normalVector(tangent) {
    const len = Math.hypot(tangent.x, tangent.y);
    if (len === 0) return { x: 0, y: 0 };
    return { x: -tangent.y / len, y: tangent.x / len };
}

class Curve extends SimpleRail {
    constructor(x, y, id, direction = DIRECTION_LEFT, radius = RAIL_LENGTH, turnAngle = 45) {
        super(x, y, id, {
            color: COLORS.CURVE.base,
            highlightColor: COLORS.CURVE.highlight
        });
        this.radius = radius;
        this.direction = direction; // 'left' or 'right'
        this.turnAngle = turnAngle;

        // railTypeを自動設定
        if (turnAngle === 45 && radius === RAIL_LENGTH) {
            this.railType = 'curve';
            this.color = COLORS.CURVE.base;
            this.highlightColor = COLORS.CURVE.highlight;
        } else if (turnAngle === 45 && radius === RAIL_LENGTH + D_TRACK_WIDTH) {
            this.railType = 'outerCurve';
        } else if (turnAngle === 90 && radius === RAIL_LENGTH) {
            this.color = COLORS.DOUBLE_CURVE.base;
            this.highlightColor = COLORS.DOUBLE_CURVE.highlight;
            this.railType = 'doubleLengthCurve';
        } else {
            this.railType = 'customCurve';
        }
        
        // カーブは裏/表（左/右）切り替え可能
        this.canToggleReverse = true;
    }

     // draw()は基底クラスから継承（useRealisticRendering2のみオーバーライド）
     
     drawRealistic2() {
         // Curveはs_offset, e_offsetの両方を使う
         this.drawWithDoubleLine(2, 'black', 6);
         this.drawWithWidth(5, this.color, 4, 4);
         this.drawWithDoubleLine(3, this.highlightColor, 3.5);
         this.drawWithDoubleLine(3, this.color, 4.5);
     }
    
    drawWithWidth(width, color, s_offset = 0, e_offset = 0) {//
		const turnRad = this.turnAngle/180 * Math.PI;
		const angle_soffset = Math.asin(s_offset/this.radius);
		const angle_eoffset = Math.asin(e_offset/this.radius);
	 
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        if (this.direction === DIRECTION_LEFT) {
            ctx.arc(-this.radius, 0, this.radius, 0+angle_soffset, turnRad-angle_eoffset);
        } else if (this.direction === DIRECTION_RIGHT) {
            ctx.arc(this.radius, 0, this.radius, Math.PI -turnRad + angle_eoffset, Math.PI-angle_soffset);
        } else {
            throw new Error(`Invalid direction: ${this.direction}`);
        }
        ctx.stroke();
        ctx.restore();
    }
	
	drawWithDoubleLine(width, color,offset=0) {
		const turnRad = this.turnAngle/180 * Math.PI;
	 
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle * Math.PI / 180);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        if (this.direction === DIRECTION_LEFT) {
            ctx.arc(-this.radius, 0, this.radius + offset, 0, turnRad);ctx.stroke();ctx.beginPath();

            ctx.arc(-this.radius, 0, this.radius - offset, 0, turnRad);

        } else if (this.direction === DIRECTION_RIGHT) {
            ctx.arc(this.radius, 0, this.radius + offset, Math.PI -turnRad, Math.PI);ctx.stroke();ctx.beginPath();

            ctx.arc(this.radius, 0, this.radius - offset, Math.PI -turnRad, Math.PI);

        } else {
            throw new Error(`Invalid direction: ${this.direction}`);
        }
        ctx.stroke();
        ctx.restore();
    }

    contains(mx, my) {
        const angleRad = this.angle * Math.PI / 180;
		const turnRad = this.turnAngle/180 * Math.PI;
        const cos = Math.cos(angleRad);
        const sin = Math.sin(angleRad);

        const x1 = this.direction === DIRECTION_LEFT 
		? this.x - this.radius * cos
		: this.x + this.radius * cos;
        const y1 = this.direction === DIRECTION_LEFT 
		? this.y - this.radius * sin 
		: this.y + this.radius * sin;

        const dx = mx - x1;
        const dy = my - y1;
        const distance = Math.sqrt(dx * dx + dy * dy);

        let angle = Math.atan2(dy, dx) - this.angle * Math.PI / 180;
        angle = normalizeAngle(angle);

        // 左カーブ: 0 → turnRad
        // turnRad > πの場合、normalizeAngle後は一部が負の値になる
        // 例: 270度 = 3π/2 → 正規化後 0~π と -π~-π/2 の範囲
        let withinArc;
        if (this.direction === DIRECTION_LEFT) {
            if (turnRad <= Math.PI) {
                // 180度以下: 通常通り
                withinArc = (angle >= 0 && angle <= turnRad);
            } else {
                // 180度超: 0~π または -(2π-turnRad)~0 の範囲
                const negativeEnd = turnRad - Math.PI * 2;
                withinArc = (angle >= 0 && angle <= Math.PI) || (angle <= negativeEnd && angle > -Math.PI);
            }
        } else {
                withinArc = (angle >= (Math.PI - turnRad) && angle <= Math.PI);
        }
        
        return distance >= this.radius - this.width / 2 && 
               distance <= this.radius + this.width / 2 && 
               withinArc;
    }

    getEndpoints() {
        const angleRad = this.angle * Math.PI / 180;
		const turnRad = this.turnAngle/180 * Math.PI;
		
        const cos = Math.cos(angleRad);
        const sin = Math.sin(angleRad);
        const x1 = this.x ;
        const y1 = this.y ;
        const x2 = this.direction === DIRECTION_LEFT ? this.x  - this.radius * cos + this.radius * Math.cos(angleRad + turnRad) : this.x  + this.radius * cos + this.radius * Math.cos(angleRad + Math.PI-turnRad);
        const y2 = this.direction === DIRECTION_LEFT ? this.y  - this.radius * sin + this.radius * Math.sin(angleRad + turnRad) : this.y  + this.radius * sin + this.radius * Math.sin(angleRad + Math.PI-turnRad);
        return [
            { x: x1, y: y1, angle:  this.angle  , id: `${this.id}-1`, type: 'concave' },
            { x: x2, y: y2, angle: this.direction === DIRECTION_LEFT ? this.angle + this.turnAngle : this.angle -this.turnAngle, id: `${this.id}-2`, type: 'convex' }
        ];
    }
    
    // ========== 新規追加メソッド ==========
    
    toShortcut() {
		if(this.turnAngle === 45){
			if (this.radius === RAIL_LENGTH ) return this.direction === 'right' ? 'R' : 'L';
			if (this.radius === RAIL_LENGTH + D_TRACK_WIDTH) return this.direction === 'right' ? 'Or' : 'Ol';
        }else if(this.turnAngle === 90){
			if (this.radius === RAIL_LENGTH ) return this.direction === 'right' ? 'Br' : 'Bl';
		}
        return this.direction === 'right' ? 'xR' : 'xL';
    }
    
    getRailType() {
        return 'curve';
    }
    
    toggleType() {
    }
    
    toggleReverse() {
         this.direction = (this.direction === 'right') ? 'left' : 'right';
    }
		 
    getRailOptions() {
        return {
            direction: this.direction,
            radius: this.radius,
            turnAngle: this.turnAngle
        };
    }
	
}

// ========== 坂曲線レール ==========
class SlopeCurveRail extends Curve {
    constructor(x, y, id, type = 'B', options = {}) {
        super(x, y, id, 'left', RAIL_LENGTH, 45, {
            ...options,
            color: options.color || '#20B2AA',
            highlightColor: options.highlightColor || '#48D1CC',
        });
        this.railType = 'slopeCurve';
        this.slopeType = type;  // 'A'=下り -0.25, 'B'=上り +0.25
        this.slopeDelta = (type === 'A') ? -0.25 : 0.25;
        this.canToggleType = true;
    }

    getEndpoints() {
        const eps = super.getEndpoints();
        eps[0].z = this.z;
        eps[1].z = this.z + this.slopeDelta;
        return eps;
    }

    toShortcut() {
        return this.slopeType === 'A' ? 'GCA' : 'GCB';
    }
}


