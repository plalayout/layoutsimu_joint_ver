        // ========================================
        // 統一座標変換関数
        // ========================================
        
        /**
         * スクリーン座標（canvas上のピクセル座標）をワールド座標に変換
         * @param {number} screenX - canvas上のX座標 (e.offsetX)
         * @param {number} screenY - canvas上のY座標 (e.offsetY)
         * @returns {{x: number, y: number}} ワールド座標
         */
        /**
         * スクリーン座標（canvas上のピクセル座標）をワールド座標に変換
         * @param {number} screenX - canvas上のX座標 (e.offsetX)
         * @param {number} screenY - canvas上のY座標 (e.offsetY)
         * @returns {{x: number, y: number}} ワールド座標
         */
        function screenToWorld(screenX, screenY) {
            // キャンバスの表示サイズと内部解像度の比率を計算
            const canvas = document.getElementById('canvas');
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            
            // 表示座標を内部座標に変換
            const canvasX = screenX * scaleX;
            const canvasY = screenY * scaleY;
            
            // スクリーン座標系: 左上が原点、Y軸下向き
            // ワールド座標系: 中央が原点、Y軸上向き
            const worldX = (canvasX - canvasOffsetX) / scale;
            const worldY = (canvH - canvasY - canvasOffsetY) / scale;
            return { x: worldX, y: worldY };
        }

        /**
         * ワールド座標をスクリーン座標に変換（将来の拡張用）
         * @param {number} worldX - ワールドX座標
         * @param {number} worldY - ワールドY座標
         * @returns {{x: number, y: number}} スクリーン座標
         */
        function worldToScreen(worldX, worldY) {
            const screenX = worldX * scale + canvasOffsetX;
            const screenY = canvH - (worldY * scale + canvasOffsetY);
            return { x: screenX, y: screenY };
        } 
		//(x,y)をangle(rad)回転させた座標
		function rotatePoint(x, y, angle){
			const SinA = Math.sin(angle);
			const CosA = Math.cos(angle);
			const x1 = x * CosA - y * SinA; 
			const y1 = x * SinA + y * CosA; 
		return { x: x1, y: y1 };
		}
// 角度を -π から π の範囲に正規化する関数
		function normalizeAngle(angle) {
			while (angle > Math.PI) angle -= 2 * Math.PI;
			while (angle < -Math.PI) angle += 2 * Math.PI;
		return angle;
		}

		function normalizedegAngle(deg) {
			let a = deg % 360;
			if (a > 180) a -= 360;
			if (a <= -180) a += 360;
		return a;
		}
		
		// ========================================
		// 描画軽減: 画面内/画面外判定（テスト版）
		// ========================================
		
		/**
		 * テスト用の仮想画面範囲を取得
		 * 実際の画面より20%小さい範囲
		 */
		function getTestViewportBounds(verbose = false) {
			// ========================================
			// 実際に見えている範囲をワールド座標で計算
			// ========================================
			
			try {
				// Canvas要素とコンテナ要素を取得
				const canvas = document.getElementById('canvas');
				const container = document.getElementById('canvas-container');
				
				if (!canvas || !container) {
					console.error('Canvas or container not found');
					// フォールバック: 固定サイズ
					return {
						minX: -400,
						minY: -300,
						maxX: 400,
						maxY: 300,
						width: 800,
						height: 600
					};
				}
				
				// Canvasの表示サイズと位置
				const canvasRect = canvas.getBoundingClientRect();
				// コンテナの表示サイズと位置
				const containerRect = container.getBoundingClientRect();
				
				// コンテナ内で実際に見えているCanvas範囲を計算
				// コンテナの左上を基準にした、見えているCanvas部分のオフセット
				const visibleLeft = Math.max(0, containerRect.left - canvasRect.left);
				const visibleTop = Math.max(0, containerRect.top - canvasRect.top);
				const visibleRight = Math.min(canvasRect.width, containerRect.right - canvasRect.left);
				const visibleBottom = Math.min(canvasRect.height, containerRect.bottom - canvasRect.top);
				
				// 見えている範囲の幅と高さ
				const visibleWidth = visibleRight - visibleLeft;
				const visibleHeight = visibleBottom - visibleTop;
				
				// 見えている範囲の4隅をワールド座標に変換
				const topLeft = screenToWorld(visibleLeft, visibleTop);
			const bottomRight = screenToWorld(visibleRight, visibleBottom);
			
			// ワールド座標での画面サイズ
			const worldWidth = bottomRight.x - topLeft.x;
			const worldHeight = topLeft.y - bottomRight.y;  // Y軸上向きなので逆算
			
			// 実装版: 各辺を10%拡張（全体で120%）
			const expandX = worldWidth * 0.1;
			const expandY = worldHeight * 0.1;
			
			// 画面範囲（各辺を10%外側に拡張）
			// Y軸は上向きなので、topLeft.y > bottomRight.y となる
			const testBounds = {
				minX: topLeft.x - expandX,          // 左辺を左へ10%
				maxY: topLeft.y + expandY,          // 上辺を上へ10%
				maxX: bottomRight.x + expandX,      // 右辺を右へ10%
				minY: bottomRight.y - expandY,      // 下辺を下へ10%
				width: worldWidth * 1.2,
				height: worldHeight * 1.2
			};
			
			return testBounds;
			
		} catch (error) {
			console.error('Error in getTestViewportBounds:', error);
			// エラー時はフォールバック: 固定サイズ
			return {
				minX: -400,
				minY: -300,
				maxX: 400,
				maxY: 300,
				width: 800,
				height: 600
			};
		}
	}
	
	/**
	 * フラグ更新が必要かチェック
	 * @returns {boolean} true=更新必要, false=更新不要
	 */
	function shouldUpdateFlags() {
		// スケールの変化率
		const scaleDiff = Math.abs(scale - lastUpdateScale) / lastUpdateScale;
		
		// オフセットの変化量（ピクセル）
		const offsetDiffX = Math.abs(canvasOffsetX - lastUpdateOffsetX);
		const offsetDiffY = Math.abs(canvasOffsetY - lastUpdateOffsetY);
		
		// 経過時間（ミリ秒）
		const timeDiff = performance.now() - lastUpdateTime;
		
		// 条件: スケール10%変化 OR 移動200px OR 100ms経過
		return scaleDiff > 0.1 || offsetDiffX > 200 || offsetDiffY > 200 || timeDiff > 100;
	}
	
	/**
	 * 全レールのskipDrawフラグを更新
	 */
	function updateSkipDrawFlags() {
		const bounds = getTestViewportBounds();
		let skippedCount = 0;
		
		rails.forEach(rail => {
			rail.skipDraw = !isRailInViewport_Test(rail);
			if (rail.skipDraw) skippedCount++;
		});
		
		// 状態を保存
		lastUpdateScale = scale;
		lastUpdateOffsetX = canvasOffsetX;
		lastUpdateOffsetY = canvasOffsetY;
		lastUpdateTime = performance.now();
		
		// キャッシュも一緒に更新
		nearbyRailsCacheValid = false;
		updateNearbyRailsCache();
		
		return skippedCount;
	}
	
		/**
		 * レールが画面内にあるか判定（テスト版）
		 * @param {Object} rail - レールオブジェクト
		 * @param {string} testMode - 'auto'（自動計算、デフォルト）または 'fixed'（固定枠）
		 * @returns {boolean} true=画面内, false=画面外
		 */
		function isRailInViewport_Test(rail, testMode = 'auto') {
			try {
				let bounds;
				
				if (testMode === 'fixed') {
					// 固定サイズのテスト枠（中サイズ: 800×600）
					bounds = {
						minX: -400,
						minY: -300,
						maxX: 400,
						maxY: 300
					};
				} else {
					// 自動計算（コンテナベース）
					bounds = getTestViewportBounds(true);  // 詳細ログON
				}
				
				// レールの端点を取得
				const endpoints = rail.getEndpoints();
				if (!endpoints || endpoints.length === 0) {
					return true;  // 端点がない場合は表示
				}
				
				// レールのバウンディングボックスを計算
				let minX = Infinity, minY = Infinity;
				let maxX = -Infinity, maxY = -Infinity;
				
				endpoints.forEach(ep => {
					if (ep && typeof ep.x === 'number' && typeof ep.y === 'number') {
						minX = Math.min(minX, ep.x);
						minY = Math.min(minY, ep.y);
						maxX = Math.max(maxX, ep.x);
						maxY = Math.max(maxY, ep.y);
					}
				});
				
				// 情景部品はホーム等の占有範囲も画面内判定に含める
				if (typeof rail.getFootprint === 'function') {
					rail.getFootprint().forEach(pt => {
						minX = Math.min(minX, pt.x);
						minY = Math.min(minY, pt.y);
						maxX = Math.max(maxX, pt.x);
						maxY = Math.max(maxY, pt.y);
					});
				}
				
				// 有効な端点が1つもない場合
				if (minX === Infinity || maxX === -Infinity) {
					console.warn('警告: レール', rail.id, 'の端点が取得できません');
					return true;
				}
				
				// 画面範囲と交差判定
				const isInside = !(maxX < bounds.minX || minX > bounds.maxX ||
				                   maxY < bounds.minY || minY > bounds.maxY);
				
				return isInside;
			} catch (error) {
				console.error('Error in isRailInViewport_Test:', error, rail);
				return true;  // エラー時は表示
			}
		}
		
		/**
		 * スナップ判定用: 近くのレールを取得
		 * @param {Object} targetRail - 対象レール
		 * @param {number} margin - マージン（デフォルト500px）
		 * @returns {Array} 近くのレール配列
		 */
function getNearbyRails(targetRail, margin = 500) {
    if (!usePerformanceMode) {
        return rails;
    }
    if (nearbyRailsCacheValid && nearbyRailsCache.length > 0) {
        return nearbyRailsCache;
    }
    // キャッシュ未作成なら全レール（フォールバック）
    return rails;
}
		
		function reversedegAngle(deg) {
		return normalizedegAngle(deg + 180);
		}
function rotatedegAngle(deg, delta) {
		return normalizedegAngle(deg + delta);
}

