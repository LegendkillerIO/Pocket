/**
 * Pong Game - Classic two-player paddle game
 */

export class PongGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Game settings
    this.paddleWidth = 12;
    this.paddleHeight = 80;
    this.ballSize = 12;
    this.paddleSpeed = 500; // pixels per second
    this.ballSpeed = 350;
    this.maxBallSpeed = 800;
    this.speedIncrease = 1.05;

    // Game state
    this.player1 = { y: 0, score: 0 };
    this.player2 = { y: 0, score: 0 };
    this.ball = { x: 0, y: 0, vx: 0, vy: 0 };
    this.winningScore = 7;
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';

    // Visual
    this.colors = {
      paddle: '#00d9a5',
      ball: '#e94560',
      net: 'rgba(255,255,255,0.2)',
      score: '#fff',
      bg: '#0a0a1a'
    };

    // Particle effects
    this.particles = [];
  }

  async init(data) {
    this.data = data;
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.reset();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.gameEngine.audio.playMusic('pong');
    this.serveBall();
  }

  reset() {
    const height = this.gameEngine.height;
    this.player1.y = (height - this.paddleHeight) / 2;
    this.player2.y = (height - this.paddleHeight) / 2;
    this.player1.score = 0;
    this.player2.score = 0;
    this.particles = [];
    this.serveBall();
  }

  serveBall() {
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;

    this.ball.x = width / 2;
    this.ball.y = height / 2;

    // Random direction
    const angle = (Math.random() - 0.5) * Math.PI / 2;
    const direction = Math.random() > 0.5 ? 1 : -1;

    this.ball.vx = Math.cos(angle) * this.ballSpeed * direction;
    this.ball.vy = Math.sin(angle) * this.ballSpeed * (Math.random() > 0.5 ? 1 : -1);
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused) {return;}

    this.handleInput(dt);
    this.updateBall(dt);
    this.updateAI(dt);
    this.updateParticles(dt);
    this.checkCollisions();
    this.checkScoring();
  }

  handleInput(dt) {
    const input = this.gameEngine.input;
    const height = this.gameEngine.height;
    const moveDistance = this.paddleSpeed * (dt / 1000);

    // Player 1 (left) - always human
    if (input.isPressed('up')) {
      this.player1.y = Math.max(0, this.player1.y - moveDistance);
    }
    if (input.isPressed('down')) {
      this.player1.y = Math.min(height - this.paddleHeight, this.player1.y + moveDistance);
    }

    // Player 2 (right) - human or AI
    if (!this.isSinglePlayer) {
      if (input.isPressed('action3')) { // Up for player 2
        this.player2.y = Math.max(0, this.player2.y - moveDistance);
      }
      if (input.isPressed('action4')) { // Down for player 2
        this.player2.y = Math.min(height - this.paddleHeight, this.player2.y + moveDistance);
      }
    }

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      this.paused = !this.paused;
      this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
    }
  }

  updateAI(dt) {
    if (this.isSinglePlayer) {
      const ballCenterY = this.ball.y;
      const paddleCenterY = this.player2.y + this.paddleHeight / 2;
      const diff = ballCenterY - paddleCenterY;

      let aiSpeed = this.paddleSpeed;
      switch (this.aiDifficulty) {
        case 'easy':
          aiSpeed *= 0.5;
          break;
        case 'medium':
          aiSpeed *= 0.75;
          break;
        case 'hard':
          aiSpeed *= 1.0;
          break;
        case 'impossible':
          aiSpeed *= 1.5;
          break;
      }

      const moveDistance = aiSpeed * (dt / 1000);

      // Add some imperfection
      const reactionDelay = this.aiDifficulty === 'easy' ? 100 :
                           this.aiDifficulty === 'medium' ? 50 : 0;

      if (Math.abs(diff) > reactionDelay) {
        if (diff > 0) {
          this.player2.y = Math.min(this.gameEngine.height - this.paddleHeight, this.player2.y + moveDistance);
        } else {
          this.player2.y = Math.max(0, this.player2.y - moveDistance);
        }
      }
    }
  }

  updateBall(dt) {
    const dtSec = dt / 1000;
    this.ball.x += this.ball.vx * dtSec;
    this.ball.y += this.ball.vy * dtSec;
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * (dt / 1000);
      p.y += p.vy * (dt / 1000);
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  checkCollisions() {
    const height = this.gameEngine.height;
    const ballRadius = this.ballSize / 2;

    // Top/bottom walls
    if (this.ball.y - ballRadius <= 0) {
      this.ball.y = ballRadius;
      this.ball.vy = Math.abs(this.ball.vy);
      this.createParticles(this.ball.x, this.ball.y, this.colors.ball);
      this.gameEngine.audio.playSfx('pongHit');
    } else if (this.ball.y + ballRadius >= height) {
      this.ball.y = height - ballRadius;
      this.ball.vy = -Math.abs(this.ball.vy);
      this.createParticles(this.ball.x, this.ball.y, this.colors.ball);
      this.gameEngine.audio.playSfx('pongHit');
    }

    // Left paddle (Player 1)
    if (this.ball.x - ballRadius <= this.paddleWidth) {
      const paddleTop = this.player1.y;
      const paddleBottom = this.player1.y + this.paddleHeight;

      if (this.ball.y + ballRadius >= paddleTop && this.ball.y - ballRadius <= paddleBottom) {
        this.ball.x = this.paddleWidth + ballRadius;
        this.reflectBall(this.player1.y);
        this.createParticles(this.ball.x, this.ball.y, this.colors.paddle);
        this.gameEngine.audio.playSfx('pongHit');
      }
    }

    // Right paddle (Player 2)
    const rightPaddleX = this.gameEngine.width - this.paddleWidth;
    if (this.ball.x + ballRadius >= rightPaddleX) {
      const paddleTop = this.player2.y;
      const paddleBottom = this.player2.y + this.paddleHeight;

      if (this.ball.y + ballRadius >= paddleTop && this.ball.y - ballRadius <= paddleBottom) {
        this.ball.x = rightPaddleX - ballRadius;
        this.reflectBall(this.player2.y);
        this.createParticles(this.ball.x, this.ball.y, this.colors.paddle);
        this.gameEngine.audio.playSfx('pongHit');
      }
    }
  }

  reflectBall(paddleY) {
    const paddleCenter = paddleY + this.paddleHeight / 2;
    const hitPos = (this.ball.y - paddleCenter) / (this.paddleHeight / 2); // -1 to 1
    const angle = hitPos * (Math.PI / 3); // Max 60 degrees

    const speed = Math.min(
      Math.sqrt(this.ball.vx * this.ball.vx + this.ball.vy * this.ball.vy) * this.speedIncrease,
      this.maxBallSpeed
    );

    this.ball.vx = -this.ball.vx; // Reverse direction
    this.ball.vx = Math.abs(this.ball.vx) * (this.ball.vx > 0 ? 1 : -1); // Keep sign
    this.ball.vy = Math.sin(angle) * speed;
    this.ball.vx = Math.cos(angle) * speed * (this.ball.vx > 0 ? 1 : -1);
  }

  checkScoring() {
    const width = this.gameEngine.width;
    const ballRadius = this.ballSize / 2;

    if (this.ball.x - ballRadius <= 0) {
      // Player 2 scores
      this.player2.score++;
      this.gameEngine.audio.playSfx('score');
      this.checkWin(2);
      if (!this.gameOver) {this.serveBall();}
    } else if (this.ball.x + ballRadius >= width) {
      // Player 1 scores
      this.player1.score++;
      this.gameEngine.audio.playSfx('score');
      this.checkWin(1);
      if (!this.gameOver) {this.serveBall();}
    }
  }

  checkWin(player) {
    if (this.player1.score >= this.winningScore) {
      this.winner = 1;
      this.endGame();
    } else if (this.player2.score >= this.winningScore) {
      this.winner = 2;
      this.endGame();
    }
  }

  endGame() {
    this.gameOver = true;
    this.gameEngine.audio.playSfx('gameOver');
    this.gameEngine.audio.stopMusic();

    const winnerName = this.winner === 1 ? 'Player 1' :
                       this.isSinglePlayer ? 'CPU' : 'Player 2';

    this.gameEngine.state.addGamePlayed('pong', this.player1.score, {
      winner: this.winner,
      singlePlayer: this.isSinglePlayer
    });

    setTimeout(() => {
      this.gameEngine.ui.showGameOver('Pong', this.player1.score, this.player2.score, () => {
        this.reset();
        this.start();
      }, () => {
        this.gameEngine.sceneManager.changeScene('menu');
      }, winnerName);
    }, 500);
  }

  createParticles(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 / 8) * i + Math.random() * 0.5;
      const speed = 100 + Math.random() * 200;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 300 + Math.random() * 200,
        color,
        size: 2 + Math.random() * 3
      });
    }
  }

  render(renderer, _interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;

    renderer.clear(this.colors.bg);

    // Draw center net
    ctx.strokeStyle = this.colors.net;
    ctx.lineWidth = 2;
    ctx.setLineDash([15, 15]);
    ctx.beginPath();
    ctx.moveTo(width / 2, 0);
    ctx.lineTo(width / 2, height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw paddles
    renderer.drawRect(0, this.player1.y, this.paddleWidth, this.paddleHeight, this.colors.paddle, 3);
    renderer.drawRect(width - this.paddleWidth, this.player2.y, this.paddleWidth, this.paddleHeight, this.colors.paddle, 3);

    // Draw ball
    renderer.drawRect(
      this.ball.x - this.ballSize / 2,
      this.ball.y - this.ballSize / 2,
      this.ballSize,
      this.ballSize,
      this.colors.ball,
      3
    );

    // Draw particles
    ctx.globalAlpha = 0.7;
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Draw scores
    const scoreY = 50;
    const scoreSize = 60;
    renderer.drawText(this.player1.score.toString(), width / 4, scoreY, {
      font: `${scoreSize}px "Press Start 2P"`, color: this.colors.score, align: 'center'
    });
    renderer.drawText(this.player2.score.toString(), 3 * width / 4, scoreY, {
      font: `${scoreSize}px "Press Start 2P"`, color: this.colors.score, align: 'center'
    });

    // Draw mode indicator
    if (this.isSinglePlayer) {
      renderer.drawText('vs CPU', width / 2, height - 30, {
        font: '12px "JetBrains Mono"', color: '#888', align: 'center'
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
      const winnerName = this.winner === 1 ? 'Player 1' :
                         this.isSinglePlayer ? 'CPU' : 'Player 2';
      renderer.drawText(`${winnerName} WINS!`, width / 2, height / 2 - 40, {
        font: '24px "Press Start 2P"', color: '#e94560', align: 'center'
      });
      renderer.drawText(`${this.player1.score} - ${this.player2.score}`, width / 2, height / 2, {
        font: '20px "JetBrains Mono"', color: '#fff', align: 'center'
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