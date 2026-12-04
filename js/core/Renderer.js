/**
 * Renderer - High-performance 2D rendering with pixel-perfect scaling
 */

export class Renderer {
  constructor(canvas, ctx, settings) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.settings = settings;

    // Render dimensions
    this.width = 0;
    this.height = 0;
    this.dpr = window.devicePixelRatio || 1;

    // Render settings
    this.imageSmoothing = false;
    this.pixelPerfect = true;

    // Color palette (for palette-based rendering)
    this.palette = null;
    this.paletteMap = new Map();

    // Screen effects
    this.screenShake = { x: 0, y: 0, intensity: 0, duration: 0, startTime: 0 };
    this.screenFlash = { color: '#ffffff', alpha: 0, duration: 0, startTime: 0 };
    this.scanlines = true;
    this.scanlineIntensity = 0.15;
    this.vignette = true;
    this.vignetteIntensity = 0.3;

    // Frame buffer for effects
    this.offscreenCanvas = null;
    this.offscreenCtx = null;

    // Debug
    this.showFPS = false;
    this.showDebug = false;
  }

  onResize(width, height) {
    this.width = width;
    this.height = height;
    this.dpr = window.devicePixelRatio || 1;

    // Create offscreen canvas for effects
    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = Math.floor(width * this.dpr);
    this.offscreenCanvas.height = Math.floor(height * this.dpr);
    this.offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });
    this.offscreenCtx.imageSmoothingEnabled = false;
  }

  // ========================================================================
  // Core Rendering
  // ========================================================================

  beginFrame() {
    const ctx = this.ctx;
    const canvas = this.canvas;

    // Clear
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    // Apply screen shake
    if (this.screenShake.intensity > 0) {
      const elapsed = performance.now() - this.screenShake.startTime;
      if (elapsed < this.screenShake.duration) {
        const progress = elapsed / this.screenShake.duration;
        const intensity = this.screenShake.intensity * (1 - progress);
        ctx.translate(
          (Math.random() - 0.5) * intensity * 2,
          (Math.random() - 0.5) * intensity * 2
        );
      } else {
        this.screenShake.intensity = 0;
      }
    }

    // Set rendering properties
    ctx.imageSmoothingEnabled = this.imageSmoothing;
  }

  endFrame() {
    const ctx = this.ctx;

    // Apply screen flash
    if (this.screenFlash.alpha > 0) {
      const elapsed = performance.now() - this.screenFlash.startTime;
      if (elapsed < this.screenFlash.duration) {
        const progress = elapsed / this.screenFlash.duration;
        const alpha = this.screenFlash.alpha * (1 - progress);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.screenFlash.color;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
      } else {
        this.screenFlash.alpha = 0;
      }
    }

    // Apply scanlines
    if (this.scanlines && this.settings.get('scanlines', true)) {
      this.drawScanlines();
    }

    // Apply vignette
    if (this.vignette && this.settings.get('vignette', true)) {
      this.drawVignette();
    }

    // Draw debug info
    if (this.showDebug) {
      this.drawDebugInfo();
    }

    if (this.showFPS) {
      this.drawFPS();
    }
  }

  // ========================================================================
  // Drawing Primitives
  // ========================================================================

  clear(color = null) {
    const ctx = this.ctx;
    if (color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, this.width, this.height);
    } else {
      ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  drawRect(x, y, w, h, color, filled = true) {
    const ctx = this.ctx;
    ctx.save();
    if (filled) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
    }
    ctx.restore();
  }

  drawCircle(x, y, r, color, filled = true) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(Math.round(x), Math.round(y), Math.round(r), 0, Math.PI * 2);
    if (filled) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLine(x1, y1, x2, y2, color, width = 1) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  drawPixel(x, y, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }

  // ========================================================================
  // Image/Sprite Rendering
  // ========================================================================

  drawImage(image, x, y, w = null, h = null, sx = null, sy = null, sw = null, sh = null) {
    const ctx = this.ctx;

    if (!image || image.width === 0 || image.height === 0) {return;}

    const drawX = Math.round(x);
    const drawY = Math.round(y);

    if (w !== null && h !== null) {
      if (sx !== null) {
        // Draw portion of image
        ctx.drawImage(
          image,
          sx, sy, sw, sh,
          drawX, drawY, Math.round(w), Math.round(h)
        );
      } else {
        // Draw scaled image
        ctx.drawImage(image, drawX, drawY, Math.round(w), Math.round(h));
      }
    } else {
      // Draw at original size
      ctx.drawImage(image, drawX, drawY);
    }
  }

  drawImageCentered(image, x, y, scale = 1) {
    const w = image.width * scale;
    const h = image.height * scale;
    this.drawImage(image, x - w / 2, y - h / 2, w, h);
  }

  drawSprite(sprite, x, y, frame = 0, scale = 1, flipped = false) {
    if (!sprite || !sprite.image) {return;}

    const frameWidth = sprite.frameWidth || sprite.image.width;
    const frameHeight = sprite.frameHeight || sprite.image.height;
    const cols = sprite.cols || Math.floor(sprite.image.width / frameWidth);

    const fx = frame % cols;
    const fy = Math.floor(frame / cols);

    const sx = fx * frameWidth;
    const sy = fy * frameHeight;

    const dw = frameWidth * scale;
    const dh = frameHeight * scale;

    const ctx = this.ctx;
    ctx.save();

    if (flipped) {
      ctx.scale(-1, 1);
      ctx.drawImage(
        sprite.image,
        sx, sy, frameWidth, frameHeight,
        -x - dw, y, dw, dh
      );
    } else {
      ctx.drawImage(
        sprite.image,
        sx, sy, frameWidth, frameHeight,
        Math.round(x), Math.round(y), Math.round(dw), Math.round(dh)
      );
    }

    ctx.restore();
  }

  // ========================================================================
  // Text Rendering
  // ========================================================================

  drawText(text, x, y, options = {}) {
    const ctx = this.ctx;
    const {
      font = '14px monospace',
      color = '#ffffff',
      align = 'left',
      baseline = 'top',
      maxWidth = null,
      stroke = null,
      strokeWidth = 2,
      shadow = false,
      shadowColor = '#000000',
      shadowOffset = 1
    } = options;

    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;

    if (shadow) {
      ctx.shadowColor = shadowColor;
      ctx.shadowOffsetX = shadowOffset;
      ctx.shadowOffsetY = shadowOffset;
      ctx.shadowBlur = 0;
    }

    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      if (maxWidth) {
        ctx.strokeText(text, Math.round(x), Math.round(y), maxWidth);
      } else {
        ctx.strokeText(text, Math.round(x), Math.round(y));
      }
    }

    if (maxWidth) {
      ctx.fillText(text, Math.round(x), Math.round(y), maxWidth);
    } else {
      ctx.fillText(text, Math.round(x), Math.round(y));
    }

    ctx.restore();
  }

  drawTextCentered(text, x, y, options = {}) {
    this.drawText(text, x, y, { ...options, align: 'center' });
  }

  measureText(text, font = '14px monospace') {
    this.ctx.font = font;
    return this.ctx.measureText(text);
  }

  // ========================================================================
  // Pixel Art Helpers
  // ========================================================================

  drawPixelArt(pixels, x, y, scale = 1, palette = null) {
    // pixels: 2D array of color indices or color strings
    const ctx = this.ctx;
    ctx.save();

    for (let py = 0; py < pixels.length; py++) {
      const row = pixels[py];
      for (let px = 0; px < row.length; px++) {
        const color = row[px];
        if (color !== null && color !== undefined && color !== 'transparent') {
          let finalColor = color;
          if (palette && typeof color === 'number') {
            finalColor = palette[color] || color;
          }
          ctx.fillStyle = finalColor;
          ctx.fillRect(
            Math.round(x + px * scale),
            Math.round(y + py * scale),
            Math.ceil(scale),
            Math.ceil(scale)
          );
        }
      }
    }

    ctx.restore();
  }

  // ========================================================================
  // Screen Effects
  // ========================================================================

  shake(intensity = 5, duration = 300) {
    this.screenShake = {
      x: 0, y: 0,
      intensity,
      duration,
      startTime: performance.now()
    };
  }

  flash(color = '#ffffff', alpha = 0.5, duration = 100) {
    this.screenFlash = {
      color,
      alpha,
      duration,
      startTime: performance.now()
    };
  }

  drawScanlines() {
    const ctx = this.ctx;
    const intensity = this.settings.get('scanlineIntensity', this.scanlineIntensity);

    ctx.save();
    ctx.globalAlpha = intensity;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;

    for (let y = 0; y < this.height; y += 2) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(this.width, y + 0.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawVignette() {
    const ctx = this.ctx;
    const intensity = this.settings.get('vignetteIntensity', this.vignetteIntensity);

    const gradient = ctx.createRadialGradient(
      this.width / 2, this.height / 2, 0,
      this.width / 2, this.height / 2, Math.max(this.width, this.height) / 1.5
    );
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, `rgba(0,0,0,${intensity})`);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  // CRT-style curvature effect (subtle)
  drawCRTCurvature() {
    // This would require a more complex shader or offscreen rendering
    // Placeholder for future implementation
  }

  // ========================================================================
  // Palette Management
  // ========================================================================

  setPalette(palette) {
    this.palette = palette;
    this.paletteMap.clear();
    if (Array.isArray(palette)) {
      palette.forEach((color, index) => this.paletteMap.set(index, color));
    }
  }

  getPaletteColor(index) {
    return this.paletteMap.get(index) || this.palette?.[index] || '#ffffff';
  }

  // Game Boy palettes
  static getGBPalette(style = 'classic') {
    const palettes = {
      classic: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
      pocket: ['#1a1a0a', '#3a3a2a', '#5a5a4a', '#7a7a6a'],
      color: ['#0a0a1a', '#2a1a4a', '#6a3a8a', '#aa6acc'],
      light: ['#e8f5e9', '#a5d6a7', '#4caf50', '#1b5e20']
    };
    return palettes[style] || palettes.classic;
  }

  // ========================================================================
  // Debug
  // ========================================================================

  drawFPS() {
    const fps = this.settings.get('_fps', 0);
    this.drawText(`FPS: ${fps}`, 4, 4, {
      font: '10px monospace',
      color: '#00ff00',
      shadow: true
    });
  }

  drawDebugInfo() {
    const info = [
      `Resolution: ${this.width}x${this.height}`,
      `DPR: ${this.dpr.toFixed(1)}`,
      `Canvas: ${this.canvas.width}x${this.canvas.height}`
    ];

    this.ctx.save();
    this.ctx.font = '10px monospace';
    this.ctx.fillStyle = '#ffff00';
    this.ctx.textAlign = 'right';
    this.ctx.textBaseline = 'top';

    info.forEach((line, i) => {
      this.ctx.fillText(line, this.width - 4, 4 + i * 12);
    });

    this.ctx.restore();
  }

  setShowFPS(show) {
    this.showFPS = show;
  }

  setShowDebug(show) {
    this.showDebug = show;
  }

  // ========================================================================
  // Utility
  // ========================================================================

  save() {
    this.ctx.save();
  }

  restore() {
    this.ctx.restore();
  }

  translate(x, y) {
    this.ctx.translate(x, y);
  }

  scale(x, y) {
    this.ctx.scale(x, y);
  }

  rotate(angle) {
    this.ctx.rotate(angle);
  }

  setGlobalAlpha(alpha) {
    this.ctx.globalAlpha = alpha;
  }

  setCompositeOperation(op) {
    this.ctx.globalCompositeOperation = op;
  }

  // Get canvas as data URL
  toDataURL(type = 'image/png', quality = 1.0) {
    return this.canvas.toDataURL(type, quality);
  }

  // Get ImageData for pixel manipulation
  getImageData(x, y, w, h) {
    return this.ctx.getImageData(x, y, w, h);
  }

  putImageData(imageData, x, y) {
    this.ctx.putImageData(imageData, x, y);
  }
}