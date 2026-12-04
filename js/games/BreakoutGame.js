/**
 * Breakout Game - Classic brick breaker
 */

export class BreakoutGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Game settings
    this.paddleWidth = 100;
    this.paddleHeight = 16;
    this.paddleY = 0;
    this.ballRadius = 8;
    this.brickRows = 6;
    this.brickCols = 10;
    this.brickHeight = 20;
    this.brickPadding = 4;
    this.brickOffsetTop = 60;
    this.brickOffsetLeft = 0;

    // Game state
    this.paddleX = 0;
    this.ball = { x: 0, y: 0, vx: 0, vy: 0 };
    this.bricks = [];
    this.score = 0;
    this.highScore = 0;
    this.lives = 3;
    this.level = 1;
    this.gameOver = false;
    this.paused = false;
    this.levelComplete = false;
    this.ballLaunched = false;

    // Physics
    this.baseBallSpeed = 350;
    this.maxBallSpeed = 700;
    this.paddleSpeed = 600;

    // Visual
    this.colors = {
      paddle: '#00d9a5',
      ball: '#e94560',
      bricks: [
        '#e94560', // Red - 7 points
        '#ff8800', // Orange - 5 points
        '#ffb800', // Yellow - 3 points
        '#00d9a5', // Green - 2 points
        '#00ffff', // Cyan - 1 point
        '#ff00ff'  // Magenta - 10 points (rare)
      ],
      bg: '#0a0a1a',
      text: '#fff',
      life: '#e94560'
    };

    // Particles
    this.particles = [];
    this.powerUps = [];

    // Power-up types
    this.powerUpTypes = {
      WIDE_PADDLE: { color: '#00d9a5', symbol: 'W', duration: 10000 },
      MULTI_BALL: { color: '#ff00ff', symbol: 'M', duration: 0 },
      SLOW_BALL: { color: '#00ffff', symbol: 'S', duration: 8000 },
      EXTRA_LIFE: { color: '#e94560', symbol: '1', duration: 0 },
      SCORE_BONUS: { color: '#ffb800', symbol: '$', duration: 0 }
    };
  }

  async init(data) {
    this.data = data;
    this.highScore = this.gameEngine.state.getGameStat('breakout', 'highScore') || 0;
    this.reset();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.levelComplete = false;
    this.gameEngine.audio.playMusic('breakout');
    this.positionPaddle();
    this.resetBall();
  }

  reset() {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.particles = [];
    this.powerUps = [];
    this.createBricks();
    this.positionPaddle();
    this.resetBall();
  }

  positionPaddle() {
    this.paddleX = (this.gameEngine.width - this.paddleWidth) / 2;
    this.paddleY = this.gameEngine.height - this.paddleHeight - 20;
  }

  resetBall() {
    this.ball.x = this.paddleX + this.paddleWidth / 2;
    this.ball.y = this.paddleY - this.ballRadius - 2;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ballLaunched = false;
  }

  launchBall() {
    if (this.ballLaunched) {return;}

    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI / 3;
    const speed = this.baseBallSpeed + (this.level - 1) * 20;

    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
    this.ballLaunched = true;
    this.gameEngine.audio.playSfx('launch');
  }

  createBricks() {
    this.bricks = [];
    const availableWidth = this.gameEngine.width - this.brickPadding * 2;
    const brickWidth = (availableWidth - this.brickPadding * (this.brickCols - 1)) / this.brickCols;
    this.brickOffsetLeft = this.brickPadding;

    for (let row = 0; row < this.brickRows; row++) {
      for (let col = 0; col < this.brickCols; col++) {
        // Rare special bricks
        let brickType = row;
        if (Math.random() < 0.05) {brickType = 5;} // Magenta rare brick

        this.bricks.push({
          x: this.brickOffsetLeft + col * (brickWidth + this.brickPadding),
          y: this.brickOffsetTop + row * (this.brickHeight + this.brickPadding),
          width: brickWidth,
          height: this.brickHeight,
          color: this.colors.bricks[brickType],
          type: brickType,
          hits: brickType === 5 ? 3 : 1, // Magenta bricks take 3 hits
          maxHits: brickType === 5 ? 3 : 1,
          points: [7, 5, 3, 2, 1, 10][brickType],
          destroyed: false
        });
      }
    }
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused || this.levelComplete) {return;}

    this.handleInput(dt);

    if (this.ballLaunched) {
      this.updateBall(dt);
      this.checkCollisions();
    } else {
      // Ball follows paddle
      this.ball.x = this.paddleX + this.paddleWidth / 2;
      this.ball.y = this.paddleY - this.ballRadius - 2;
    }

    this.updateParticles(dt);
    this.updatePowerUps(dt);
    this.checkLevelComplete();
  }

  handleInput(dt) {
    const input = this.gameEngine.input;
    const moveDistance = this.paddleSpeed * (dt / 1000);

    if (input.isPressed('left')) {
      this.paddleX = Math.max(0, this.paddleX - moveDistance);
    }
    if (input.isPressed('right')) {
      this.paddleX = Math.min(this.gameEngine.width - this.paddleWidth, this.paddleX + moveDistance);
    }

    if (input.wasPressed('action1') || input.wasPressed('action2') || input.wasPressed('up')) {
      this.launchBall();
    }

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      this.paused = !this.paused;
      this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
    }
  }

  updateBall(dt) {
    const dtSec = dt / 1000;
    this.ball.x += this.ball.vx * dtSec;
    this.ball.y += this.ball.vy * dtSec;

    // Wall collisions
    if (this.ball.x - this.ballRadius <= 0) {
      this.ball.x = this.ballRadius;
      this.ball.vx = Math.abs(this.ball.vx);
      this.gameEngine.audio.playSfx('wallHit');
    } else if (this.ball.x + this.ballRadius >= this.gameEngine.width) {
      this.ball.x = this.gameEngine.width - this.ballRadius;
      this.ball.vx = -Math.abs(this.ball.vx);
      this.gameEngine.audio.playSfx('wallHit');
    }

    if (this.ball.y - this.ballRadius <= 0) {
      this.ball.y = this.ballRadius;
      this.ball.vy = Math.abs(this.ball.vy);
      this.gameEngine.audio.playSfx('wallHit');
    }

    // Bottom - lose life
    if (this.ball.y - this.ballRadius > this.gameEngine.height) {
      this.loseLife();
    }
  }

  checkCollisions() {
    // Paddle collision
    if (this.ball.y + this.ballRadius >= this.paddleY &&
        this.ball.y - this.ballRadius <= this.paddleY + this.paddleHeight &&
        this.ball.x >= this.paddleX &&
        this.ball.x <= this.paddleX + this.paddleWidth &&
        this.ball.vy > 0) {

      this.ball.y = this.paddleY - this.ballRadius;

      // Angle based on hit position
      const hitPos = (this.ball.x - this.paddleX) / this.paddleWidth - 0.5; // -0.5 to 0.5
      const angle = hitPos * Math.PI * 0.75; // Max ~67 degrees

      const speed = Math.min(
        Math.sqrt(this.ball.vx * this.ball.vx + this.ball.vy * this.ball.vy) * 1.01,
        this.maxBallSpeed
      );

      this.ball.vx = Math.sin(angle) * speed;
      this.ball.vy = -Math.cos(angle) * speed;

      this.gameEngine.audio.playSfx('paddleHit');
      this.createParticles(this.ball.x, this.ball.y, this.colors.paddle, 5);
    }

    // Brick collisions
    for (const brick of this.bricks) {
      if (brick.destroyed) {continue;}

      if (this.ball.x + this.ballRadius >= brick.x &&
          this.ball.x - this.ballRadius <= brick.x + brick.width &&
          this.ball.y + this.ballRadius >= brick.y &&
          this.ball.y - this.ballRadius <= brick.y + brick.height) {

        // Determine collision side
        const ballCenterX = this.ball.x;
        const ballCenterY = this.ball.y;
        const brickCenterX = brick.x + brick.width / 2;
        const brickCenterY = brick.y + brick.height / 2;

        const dx = ballCenterX - brickCenterX;
        const dy = ballCenterY - brickCenterY;
        const overlapX = brick.width / 2 + this.ballRadius - Math.abs(dx);
        const overlapY = brick.height / 2 + this.ballRadius - Math.abs(dy);

        if (overlapX < overlapY) {
          // Horizontal collision
          this.ball.vx = dx > 0 ? Math.abs(this.ball.vx) : -Math.abs(this.ball.vx);
          this.ball.x = brickCenterX + (dx > 0 ? 1 : -1) * (brick.width / 2 + this.ballRadius);
        } else {
          // Vertical collision
          this.ball.vy = dy > 0 ? Math.abs(this.ball.vy) : -Math.abs(this.ball.vy);
          this.ball.y = brickCenterY + (dy > 0 ? 1 : -1) * (brick.height / 2 + this.ballRadius);
        }

        // Damage brick
        brick.hits--;
        this.score += brick.points;

        if (brick.hits <= 0) {
          brick.destroyed = true;
          this.score += brick.points * 2; // Bonus for destroying
          this.createParticles(brick.x + brick.width / 2, brick.y + brick.height / 2, brick.color, 12);
          this.gameEngine.audio.playSfx('brickBreak');

          // Chance to spawn power-up
          if (Math.random() < 0.15) {
            this.spawnPowerUp(brick.x + brick.width / 2, brick.y + brick.height / 2);
          }
        } else {
          // Hit but not destroyed
          brick.color = this.darkenColor(brick.color, 0.3);
          this.gameEngine.audio.playSfx('brickHit');
          this.createParticles(this.ball.x, this.ball.y, brick.color, 6);
        }

        break; // Only one brick collision per frame
      }
    }
  }

  darkenColor(color, factor) {
    // Simple color darkening for hit feedback
    const hex = color.replace('#', '');
    const r = Math.max(0, parseInt(hex.substr(0, 2), 16) * (1 - factor));
    const g = Math.max(0, parseInt(hex.substr(2, 2), 16) * (1 - factor));
    const b = Math.max(0, parseInt(hex.substr(4, 2), 16) * (1 - factor));
    return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  }

  loseLife() {
    this.lives--;
    this.gameEngine.audio.playSfx('lifeLost');

    if (this.lives <= 0) {
      this.endGame();
    } else {
      this.resetBall();
      this.positionPaddle();
    }
  }

  spawnPowerUp(x, y) {
    const types = Object.keys(this.powerUpTypes);
    const type = types[Math.floor(Math.random() * types.length)];
    const config = this.powerUpTypes[type];

    this.powerUps.push({
      x,
      y,
      vy: 100,
      type,
      color: config.color,
      symbol: config.symbol,
      width: 30,
      height: 16
    });
  }

  updatePowerUps(dt) {
    const dtSec = dt / 1000;

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.y += pu.vy * dtSec;

      // Check paddle collision
      if (pu.y + pu.height >= this.paddleY &&
          pu.y <= this.paddleY + this.paddleHeight &&
          pu.x + pu.width >= this.paddleX &&
          pu.x <= this.paddleX + this.paddleWidth) {

        this.activatePowerUp(pu.type);
        this.powerUps.splice(i, 1);
        this.gameEngine.audio.playSfx('powerUp');
        continue;
      }

      // Remove if off screen
      if (pu.y > this.gameEngine.height) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  activatePowerUp(type) {
    switch (type) {
      case 'WIDE_PADDLE':
        this.paddleWidth = Math.min(200, this.paddleWidth * 1.5);
        setTimeout(() => { this.paddleWidth = 100; }, this.powerUpTypes.WIDE_PADDLE.duration);
        break;
      case 'MULTI_BALL':
        // Create two additional balls
        for (let i = 0; i < 2; i++) {
          const angle = this.ball.vy < 0 ? -Math.PI / 2 : Math.PI / 2;
          const spread = (i === 0 ? -1 : 1) * Math.PI / 6;
          this.createExtraBall(angle + spread);
        }
        break;
      case 'SLOW_BALL':
        this.ball.vx *= 0.5;
        this.ball.vy *= 0.5;
        setTimeout(() => {
          if (this.active) {
            this.ball.vx *= 2;
            this.ball.vy *= 2;
          }
        }, this.powerUpTypes.SLOW_BALL.duration);
        break;
      case 'EXTRA_LIFE':
        this.lives++;
        break;
      case 'SCORE_BONUS':
        this.score += 500;
        break;
    }
  }

  createExtraBall(angle) {
    // Simplified - just for visual effect
    this.particles.push({
      x: this.ball.x,
      y: this.ball.y,
      vx: Math.cos(angle) * 200,
      vy: Math.sin(angle) * 200,
      life: 5000,
      color: '#ff00ff',
      size: 8,
      isBall: true
    });
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.isBall) {
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);

        // Wall bounce for extra balls
        if (p.x <= p.size || p.x >= this.gameEngine.width - p.size) {p.vx *= -1;}
        if (p.y <= p.size) {p.vy *= -1;}
      } else {
        p.x += p.vx * (dt / 1000);
        p.y += p.vy * (dt / 1000);
        p.vy += 200 * (dt / 1000); // Gravity
      }
      p.life -= dt;
      if (p.life <= 0) {this.particles.splice(i, 1);}
    }
  }

  checkLevelComplete() {
    const remaining = this.bricks.filter(b => !b.destroyed).length;
    if (remaining === 0 && !this.levelComplete) {
      this.levelComplete = true;
      this.gameEngine.audio.playSfx('levelComplete');

      setTimeout(() => {
        this.nextLevel();
      }, 1500);
    }
  }

  nextLevel() {
    this.level++;
    this.brickRows = Math.min(10, 6 + Math.floor(this.level / 2));
    this.createBricks();
    this.resetBall();
    this.positionPaddle();
    this.levelComplete = false;
    this.gameEngine.audio.playSfx('levelStart');
  }

  endGame() {
    this.gameOver = true;
    this.gameEngine.audio.playSfx('gameOver');
    this.gameEngine.audio.stopMusic();

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.gameEngine.state.setGameStat('breakout', 'highScore', this.highScore);
    }

    this.gameEngine.state.addGamePlayed('breakout', this.score, { level: this.level });

    setTimeout(() => {
      this.gameEngine.ui.showGameOver('Breakout', this.score, this.highScore, () => {
        this.reset();
        this.start();
      }, () => {
        this.gameEngine.sceneManager.changeScene('menu');
      });
    }, 500);
  }

  createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
      const speed = 80 + Math.random() * 150;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 400 + Math.random() * 300,
        color,
        size: 2 + Math.random() * 4
      });
    }
  }

  render(renderer, _interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;

    renderer.clear(this.colors.bg);

    // Draw bricks
    for (const brick of this.bricks) {
      if (!brick.destroyed) {
        renderer.drawRect(brick.x, brick.y, brick.width, brick.height, brick.color, 2);

        // Highlight for multi-hit bricks
        if (brick.maxHits > 1) {
          ctx.fillStyle = 'rgba(255,255,255,0.3)';
          ctx.font = '10px "JetBrains Mono"';
          ctx.textAlign = 'center';
          ctx.fillText(brick.hits.toString(), brick.x + brick.width / 2, brick.y + brick.height / 2 + 3);
        }
      }
    }

    // Draw paddle
    renderer.drawRect(this.paddleX, this.paddleY, this.paddleWidth, this.paddleHeight, this.colors.paddle, 4);

    // Draw ball
    renderer.drawCircle(this.ball.x, this.ball.y, this.ballRadius, this.colors.ball);

    // Draw particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / 500);
      ctx.fillStyle = p.color;
      if (p.isBall) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    // Draw power-ups
    for (const pu of this.powerUps) {
      renderer.drawRect(pu.x - pu.width / 2, pu.y - pu.height / 2, pu.width, pu.height, pu.color, 2);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px "JetBrains Mono"';
      ctx.textAlign = 'center';
      ctx.fillText(pu.symbol, pu.x, pu.y + 4);
    }

    // Draw UI
    renderer.drawText(`SCORE: ${this.score}`, 10, 25, { font: '14px "JetBrains Mono"', color: this.colors.text, align: 'left' });
    renderer.drawText(`HIGH: ${this.highScore}`, 10, 45, { font: '12px "JetBrains Mono"', color: '#888', align: 'left' });
    renderer.drawText(`LEVEL: ${this.level}`, width / 2, 25, { font: '14px "JetBrains Mono"', color: '#00d9a5', align: 'center' });

    // Draw lives
    for (let i = 0; i < this.lives; i++) {
      renderer.drawCircle(width - 30 - i * 25, 20, 8, this.colors.life);
    }

    // Level complete
    if (this.levelComplete) {
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.7)');
      renderer.drawText(`LEVEL ${this.level} COMPLETE!`, width / 2, height / 2 - 20, {
        font: '18px "Press Start 2P"', color: '#00d9a5', align: 'center'
      });
      renderer.drawText(`Bonus: ${this.lives * 1000}`, width / 2, height / 2 + 20, {
        font: '16px "JetBrains Mono"', color: '#ffb800', align: 'center'
      });
    }

    // Pause overlay
    if (this.paused && !this.gameOver && !this.levelComplete) {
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
      renderer.drawText(`Level: ${this.level}`, width / 2, height / 2 + 30, {
        font: '14px "JetBrains Mono"', color: '#00d9a5', align: 'center'
      });
    }

    // Launch hint
    if (!this.ballLaunched && !this.gameOver && !this.paused && !this.levelComplete) {
      renderer.drawText('PRESS ACTION TO LAUNCH', width / 2, height - 40, {
        font: '12px "JetBrains Mono"', color: '#888', align: 'center'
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