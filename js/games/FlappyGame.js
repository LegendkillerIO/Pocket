/**
 * Flappy Game - Flappy Bird clone
 */

export class FlappyGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Game settings
    this.gravity = 1200;
    this.jumpForce = -400;
    this.pipeGap = 140;
    this.pipeWidth = 60;
    this.pipeSpeed = 200;
    this.pipeSpawnInterval = 1800;
    this.groundHeight = 50;

    // Game state
    this.bird = { x: 0, y: 0, vy: 0, rotation: 0 };
    this.pipes = [];
    this.score = 0;
    this.highScore = 0;
    this.gameOver = false;
    this.paused = false;
    this.started = false;
    this.pipeTimer = 0;
    this.groundOffset = 0;

    // Visual
    this.birdRadius = 14;
    this.colors = {
      bird: '#ffb800',
      birdDark: '#cc9200',
      pipe: '#00d9a5',
      pipeDark: '#00b890',
      ground: '#8b6914',
      groundDark: '#6b4f10',
      sky: '#4ec0ca',
      text: '#fff',
      scoreBg: 'rgba(0,0,0,0.5)'
    };

    // Particles
    this.particles = [];
    this.backgroundElements = [];
  }

  async init(data) {
    this.data = data;
    this.highScore = this.gameEngine.state.getGameStat('flappy', 'highScore') || 0;
    this.reset();
    this.createBackground();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.started = false;
    this.gameEngine.audio.playMusic('flappy');
  }

  reset() {
    const height = this.gameEngine.height;
    this.bird = {
      x: this.gameEngine.width * 0.3,
      y: height / 2,
      vy: 0,
      rotation: 0
    };
    this.pipes = [];
    this.score = 0;
    this.pipeTimer = 0;
    this.groundOffset = 0;
    this.particles = [];
    this.started = false;
  }

  createBackground() {
    // Clouds
    for (let i = 0; i < 5; i++) {
      this.backgroundElements.push({
        x: Math.random() * this.gameEngine.width,
        y: Math.random() * (this.gameEngine.height * 0.6),
        speed: 20 + Math.random() * 30,
        width: 60 + Math.random() * 40,
        height: 20 + Math.random() * 15,
        type: 'cloud'
      });
    }
    // Bushes
    for (let i = 0; i < 8; i++) {
      this.backgroundElements.push({
        x: Math.random() * this.gameEngine.width,
        y: this.gameEngine.height - this.groundHeight - Math.random() * 30,
        speed: this.pipeSpeed,
        width: 40 + Math.random() * 30,
        height: 20 + Math.random() * 15,
        type: 'bush'
      });
    }
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused) {return;}

    this.handleInput();

    if (this.started) {
      this.updateBird(dt);
      this.updatePipes(dt);
      this.updateParticles(dt);
      this.updateBackground(dt);
      this.checkCollisions();
    } else {
      // Idle animation
      this.bird.y += Math.sin(performance.now() / 300) * 0.5;
      this.bird.rotation = Math.sin(performance.now() / 300) * 0.1;
    }

    this.groundOffset = (this.groundOffset + this.pipeSpeed * dt / 1000) % 50;
  }

  handleInput() {
    const input = this.gameEngine.input;

    if (input.wasPressed('up') || input.wasPressed('action1') || input.wasPressed('action2')) {
      if (!this.started) {
        this.started = true;
        this.gameEngine.audio.playSfx('flap');
      }
      if (!this.gameOver) {
        this.bird.vy = this.jumpForce;
        this.gameEngine.audio.playSfx('flap');
      }
    }

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      if (this.started && !this.gameOver) {
        this.paused = !this.paused;
        this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
      }
    }
  }

  updateBird(dt) {
    const dtSec = dt / 1000;

    // Apply gravity
    this.bird.vy += this.gravity * dtSec;
    this.bird.y += this.bird.vy * dtSec;

    // Rotation based on velocity
    this.bird.rotation = Math.max(-Math.PI / 4, Math.min(Math.PI / 2, this.bird.vy / 500));

    // Ceiling collision
    if (this.bird.y - this.birdRadius < 0) {
      this.bird.y = this.birdRadius;
      this.bird.vy = 0;
    }

    // Ground collision
    const groundY = this.gameEngine.height - this.groundHeight;
    if (this.bird.y + this.birdRadius > groundY) {
      this.bird.y = groundY - this.birdRadius;
      this.endGame();
    }
  }

  updatePipes(dt) {
    const dtSec = dt / 1000;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;

    // Spawn pipes
    this.pipeTimer += dt;
    if (this.pipeTimer >= this.pipeSpawnInterval) {
      this.pipeTimer = 0;
      this.spawnPipe();
    }

    // Update existing pipes
    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const pipe = this.pipes[i];
      pipe.x -= this.pipeSpeed * dtSec;

      // Score check
      if (!pipe.scored && pipe.x + this.pipeWidth < this.bird.x) {
        pipe.scored = true;
        this.score++;
        this.gameEngine.audio.playSfx('score');

        // Speed up slightly every 5 pipes
        if (this.score % 5 === 0) {
          this.pipeSpeed = Math.min(350, this.pipeSpeed + 10);
          this.pipeSpawnInterval = Math.max(1200, this.pipeSpawnInterval - 50);
        }
      }

      // Remove off-screen pipes
      if (pipe.x + this.pipeWidth < 0) {
        this.pipes.splice(i, 1);
      }
    }
  }

  spawnPipe() {
    const height = this.gameEngine.height;
    const minGapY = 80;
    const maxGapY = height - this.groundHeight - 80 - this.pipeGap;
    const gapY = minGapY + Math.random() * (maxGapY - minGapY);

    this.pipes.push({
      x: this.gameEngine.width,
      gapY,
      scored: false,
      // Visual variation
      hasFlower: Math.random() < 0.1
    });
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * (dt / 1000);
      p.y += p.vy * (dt / 1000);
      p.vy += 500 * (dt / 1000); // Gravity
      p.life -= dt;
      p.rotation += p.vr * (dt / 1000);
      if (p.life <= 0) {this.particles.splice(i, 1);}
    }
  }

  updateBackground(dt) {
    const dtSec = dt / 1000;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;

    for (const elem of this.backgroundElements) {
      elem.x -= elem.speed * dtSec;
      if (elem.x + elem.width < 0) {
        elem.x = width;
        if (elem.type === 'cloud') {
          elem.y = Math.random() * (height * 0.6);
        }
      }
    }
  }

  checkCollisions() {
    const birdLeft = this.bird.x - this.birdRadius;
    const birdRight = this.bird.x + this.birdRadius;
    const birdTop = this.bird.y - this.birdRadius;
    const birdBottom = this.bird.y + this.birdRadius;

    for (const pipe of this.pipes) {
      const pipeLeft = pipe.x;
      const pipeRight = pipe.x + this.pipeWidth;
      const gapTop = pipe.gapY;
      const gapBottom = pipe.gapY + this.pipeGap;

      // Check horizontal overlap
      if (birdRight > pipeLeft && birdLeft < pipeRight) {
        // Check vertical collision
        if (birdTop < gapTop || birdBottom > gapBottom) {
          this.createCrashParticles();
          this.endGame();
          return;
        }
      }
    }
  }

  createCrashParticles() {
    for (let i = 0; i < 15; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 200;
      this.particles.push({
        x: this.bird.x,
        y: this.bird.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vr: (Math.random() - 0.5) * 10,
        life: 500 + Math.random() * 500,
        color: i % 3 === 0 ? this.colors.bird : this.colors.birdDark,
        size: 4 + Math.random() * 6,
        rotation: 0
      });
    }
  }

  createScoreParticles() {
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI / 2;
      const speed = 50 + Math.random() * 100;
      this.particles.push({
        x: this.bird.x,
        y: this.bird.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vr: 0,
        life: 800,
        color: '#ffb800',
        size: 6,
        rotation: 0
      });
    }
  }

  endGame() {
    this.gameOver = true;
    this.gameEngine.audio.playSfx('gameOver');
    this.gameEngine.audio.stopMusic();
    this.createCrashParticles();

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.gameEngine.state.setGameStat('flappy', 'highScore', this.highScore);
    }

    this.gameEngine.state.addGamePlayed('flappy', this.score);

    setTimeout(() => {
      this.gameEngine.ui.showGameOver('Flappy', this.score, this.highScore, () => {
        this.reset();
        this.start();
      }, () => {
        this.gameEngine.sceneManager.changeScene('menu');
      });
    }, 500);
  }

  render(renderer, _interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;
    const groundY = height - this.groundHeight;

    renderer.clear(this.colors.sky);

    // Draw background elements (clouds, bushes)
    this.renderBackground(renderer);

    // Draw pipes
    this.renderPipes(renderer);

    // Draw ground
    this.renderGround(renderer, groundY);

    // Draw bird
    this.renderBird(renderer);

    // Draw particles
    this.renderParticles(renderer);

    // Draw score
    this.renderScore(renderer);

    // Start screen hint
    if (!this.started && !this.gameOver) {
      renderer.drawText('TAP TO START', width / 2, height / 2 + 40, {
        font: '16px "Press Start 2P"', color: '#fff', align: 'center'
      });
      renderer.drawText('Press UP or ACTION', width / 2, height / 2 + 70, {
        font: '12px "JetBrains Mono"', color: '#aaa', align: 'center'
      });
    }

    // Pause overlay
    if (this.paused && !this.gameOver) {
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.7)');
      renderer.drawText('PAUSED', width / 2, height / 2 - 20, {
        font: '24px "Press Start 2P"', color: '#e94560', align: 'center'
      });
      renderer.drawText('Press START to resume', width / 2, height / 2 + 20, {
        font: '12px "JetBrains Mono"', color: '#aaa', align: 'center'
      });
    }

    // Game over
    if (this.gameOver) {
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.8)');
      renderer.drawText('GAME OVER', width / 2, height / 2 - 40, {
        font: '24px "Press Start 2P"', color: '#e94560', align: 'center'
      });
      renderer.drawText(`Score: ${this.score}`, width / 2, height / 2, {
        font: '16px "JetBrains Mono"', color: '#fff', align: 'center'
      });
      renderer.drawText(`Best: ${this.highScore}`, width / 2, height / 2 + 30, {
        font: '14px "JetBrains Mono"', color: '#ffb800', align: 'center'
      });
    }
  }

  renderBackground(renderer) {
    const ctx = renderer.ctx;

    for (const elem of this.backgroundElements) {
      if (elem.type === 'cloud') {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        this.drawCloud(ctx, elem.x, elem.y, elem.width, elem.height);
      } else if (elem.type === 'bush') {
        ctx.fillStyle = '#1a4a1a';
        this.drawBush(ctx, elem.x, elem.y, elem.width, elem.height);
      }
    }
  }

  drawCloud(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.arc(x + w * 0.3, y + h * 0.5, h * 0.6, 0, Math.PI * 2);
    ctx.arc(x + w * 0.6, y + h * 0.3, h * 0.7, 0, Math.PI * 2);
    ctx.arc(x + w * 0.8, y + h * 0.5, h * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawBush(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.arc(x + w * 0.2, y + h, h * 0.6, 0, Math.PI * 2);
    ctx.arc(x + w * 0.5, y + h * 0.7, h * 0.7, 0, Math.PI * 2);
    ctx.arc(x + w * 0.8, y + h, h * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  renderPipes(renderer) {
    const ctx = renderer.ctx;

    for (const pipe of this.pipes) {
      const pipeLeft = pipe.x;
      const pipeRight = pipe.x + this.pipeWidth;
      const gapTop = pipe.gapY;
      const gapBottom = pipe.gapY + this.pipeGap;
      const height = this.gameEngine.height;
      const groundY = height - this.groundHeight;

      // Top pipe
      this.drawPipe(ctx, pipeLeft, 0, this.pipeWidth, gapTop, true);

      // Bottom pipe
      this.drawPipe(ctx, pipeLeft, gapBottom, this.pipeWidth, groundY - gapBottom, false);

      // Flower on pipe (rare)
      if (pipe.hasFlower && !this.gameOver) {
        const flowerY = pipe.gapY - 20 + Math.sin(performance.now() / 500) * 5;
        ctx.fillStyle = '#ff69b4';
        ctx.beginPath();
        ctx.arc(pipe.x + this.pipeWidth / 2, flowerY, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawPipe(ctx, x, y, w, h, isTop) {
    // Pipe body
    let gradient = ctx.createLinearGradient(x, 0, x + w, 0);
    gradient.addColorStop(0, this.colors.pipe);
    gradient.addColorStop(0.5, this.colors.pipeDark);
    gradient.addColorStop(1, this.colors.pipe);
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);

    // Pipe cap
    const capHeight = 20;
    const capY = isTop ? y + h - capHeight : y;
    const capWidth = w + 10;
    const capX = x - 5;

    gradient = ctx.createLinearGradient(capX, 0, capX + capWidth, 0);
    gradient.addColorStop(0, this.colors.pipe);
    gradient.addColorStop(0.5, '#00ffcc');
    gradient.addColorStop(1, this.colors.pipe);
    ctx.fillStyle = gradient;
    ctx.fillRect(capX, capY, capWidth, capHeight);

    // Highlight line
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x + 5, y, 3, h);
  }

  renderGround(renderer, groundY) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;

    // Ground base
    const gradient = ctx.createLinearGradient(0, groundY, 0, this.gameEngine.height);
    gradient.addColorStop(0, this.colors.ground);
    gradient.addColorStop(1, this.colors.groundDark);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, groundY, width, this.groundHeight);

    // Grass top
    ctx.fillStyle = '#4a7c2a';
    ctx.fillRect(0, groundY, width, 4);

    // Animated lines
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 2;
    for (let x = -this.groundOffset; x < width + 50; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, groundY + 4);
      ctx.lineTo(x, this.gameEngine.height);
      ctx.stroke();
    }
  }

  renderBird(renderer) {
    const ctx = renderer.ctx;
    const x = this.bird.x;
    const y = this.bird.y;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.bird.rotation);

    // Body
    const bodyGradient = ctx.createRadialGradient(-3, -3, 0, 0, 0, this.birdRadius);
    bodyGradient.addColorStop(0, '#fff8cc');
    bodyGradient.addColorStop(0.5, this.colors.bird);
    bodyGradient.addColorStop(1, this.colors.birdDark);
    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.birdRadius, this.birdRadius * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(this.birdRadius * 0.3, -this.birdRadius * 0.2, this.birdRadius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(this.birdRadius * 0.4, -this.birdRadius * 0.15, this.birdRadius * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = '#ff8800';
    ctx.beginPath();
    ctx.moveTo(this.birdRadius, 0);
    ctx.lineTo(this.birdRadius * 1.6, -this.birdRadius * 0.2);
    ctx.lineTo(this.birdRadius * 1.6, this.birdRadius * 0.2);
    ctx.closePath();
    ctx.fill();

    // Wing (animated)
    const wingOffset = Math.sin(performance.now() / 100) * 3;
    ctx.fillStyle = this.colors.birdDark;
    ctx.beginPath();
    ctx.ellipse(-this.birdRadius * 0.2, wingOffset, this.birdRadius * 0.6, this.birdRadius * 0.4, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  renderParticles(renderer) {
    const ctx = renderer.ctx;

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / 800);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  renderScore(renderer) {
    const width = this.gameEngine.width;

    if (this.started && !this.gameOver) {
      // Main score
      renderer.drawText(this.score.toString(), width / 2, 80, {
        font: '60px "Press Start 2P"', color: '#fff', align: 'center',
        stroke: '#000', strokeWidth: 4
      });
    } else if (!this.started) {
      // High score on start screen
      renderer.drawText(`BEST: ${this.highScore}`, width / 2, 80, {
        font: '18px "Press Start 2P"', color: '#ffb800', align: 'center'
      });
    }
  }

  onData(data) {
    this.data = { ...this.data, ...data };
  }

  destroy() {
    this.active = false;
    this.gameEngine.audio.stopMusic();
  }
}