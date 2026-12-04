/**
 * Snake Game - Classic arcade snake
 */

export class SnakeGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Game state
    this.gridSize = 20;
    this.snake = [];
    this.direction = { x: 1, y: 0 };
    this.nextDirection = { x: 1, y: 0 };
    this.food = { x: 0, y: 0 };
    this.score = 0;
    this.highScore = 0;
    this.gameOver = false;
    this.paused = false;
    this.moveTimer = 0;
    this.moveInterval = 150; // ms per move

    // Visual
    this.colors = {
      snakeHead: '#00d9a5',
      snakeBody: '#00b890',
      food: '#e94560',
      grid: 'rgba(255,255,255,0.03)'
    };
  }

  async init(data) {
    this.data = data;
    this.highScore = this.gameEngine.state.getGameStat('snake', 'highScore') || 0;
    this.reset();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.gameEngine.audio.playMusic('snake');
  }

  reset() {
    const centerX = Math.floor(this.gridSize / 2);
    const centerY = Math.floor(this.gridSize / 2);

    this.snake = [
      { x: centerX, y: centerY },
      { x: centerX - 1, y: centerY },
      { x: centerX - 2, y: centerY }
    ];
    this.direction = { x: 1, y: 0 };
    this.nextDirection = { x: 1, y: 0 };
    this.score = 0;
    this.moveTimer = 0;
    this.spawnFood();
  }

  spawnFood() {
    let newFood;
    do {
      newFood = {
        x: Math.floor(Math.random() * this.gridSize),
        y: Math.floor(Math.random() * this.gridSize)
      };
    } while (this.snake.some(seg => seg.x === newFood.x && seg.y === newFood.y));
    this.food = newFood;
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused) {return;}

    // Handle input
    this.handleInput();

    // Move snake at fixed interval
    this.moveTimer += dt;
    if (this.moveTimer >= this.moveInterval) {
      this.moveTimer = 0;
      this.move();
    }
  }

  handleInput() {
    const input = this.gameEngine.input;

    if (input.wasPressed('up') && this.direction.y !== 1) {
      this.nextDirection = { x: 0, y: -1 };
    } else if (input.wasPressed('down') && this.direction.y !== -1) {
      this.nextDirection = { x: 0, y: 1 };
    } else if (input.wasPressed('left') && this.direction.x !== 1) {
      this.nextDirection = { x: -1, y: 0 };
    } else if (input.wasPressed('right') && this.direction.x !== -1) {
      this.nextDirection = { x: 1, y: 0 };
    }

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      this.paused = !this.paused;
      if (this.paused) {
        this.gameEngine.audio.playSfx('pause');
      }
    }
  }

  move() {
    this.direction = { ...this.nextDirection };

    const head = { ...this.snake[0] };
    head.x += this.direction.x;
    head.y += this.direction.y;

    // Check wall collision
    if (head.x < 0 || head.x >= this.gridSize || head.y < 0 || head.y >= this.gridSize) {
      this.endGame();
      return;
    }

    // Check self collision
    if (this.snake.some(seg => seg.x === head.x && seg.y === head.y)) {
      this.endGame();
      return;
    }

    this.snake.unshift(head);

    // Check food collision
    if (head.x === this.food.x && head.y === this.food.y) {
      this.score += 10;
      this.gameEngine.audio.playSfx('eat');
      this.spawnFood();

      // Speed up slightly
      this.moveInterval = Math.max(80, this.moveInterval - 2);
    } else {
      this.snake.pop();
    }
  }

  endGame() {
    this.gameOver = true;
    this.gameEngine.audio.playSfx('gameOver');
    this.gameEngine.audio.stopMusic();

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.gameEngine.state.setGameStat('snake', 'highScore', this.highScore);
    }

    this.gameEngine.state.addGamePlayed('snake', this.score);

    // Show game over after short delay
    setTimeout(() => {
      this.gameEngine.ui.showGameOver('Snake', this.score, this.highScore, () => {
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
    const cellSize = Math.min(width, height) / this.gridSize;

    // Clear
    renderer.clear();

    // Draw grid
    ctx.strokeStyle = this.colors.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= this.gridSize; i++) {
      const pos = i * cellSize;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(width, pos);
      ctx.stroke();
    }

    // Draw food with pulse animation
    const foodPulse = Math.sin(performance.now() / 200) * 0.1 + 1;
    const foodSize = cellSize * 0.8 * foodPulse;
    const foodX = this.food.x * cellSize + (cellSize - foodSize) / 2;
    const foodY = this.food.y * cellSize + (cellSize - foodSize) / 2;

    renderer.drawCircle(
      this.food.x * cellSize + cellSize / 2,
      this.food.y * cellSize + cellSize / 2,
      foodSize / 2,
      this.colors.food
    );

    // Draw snake
    this.snake.forEach((seg, index) => {
      const x = seg.x * cellSize;
      const y = seg.y * cellSize;
      const padding = 1;
      const size = cellSize - padding * 2;

      if (index === 0) {
        // Head
        renderer.drawRect(x + padding, y + padding, size, size, this.colors.snakeHead, 4);
        // Eyes
        const eyeSize = size / 5;
        const eyeOffset = size / 3;
        const eyeX = x + padding + size / 2 + (this.direction.x * eyeOffset);
        const eyeY = y + padding + size / 2 + (this.direction.y * eyeOffset);
        renderer.drawCircle(eyeX, eyeY, eyeSize, '#000');
      } else {
        // Body
        const alpha = 1 - (index / this.snake.length) * 0.3;
        renderer.drawRect(x + padding, y + padding, size, size, this.colors.snakeBody, 3);
      }
    });

    // Draw score
    renderer.drawText(`Score: ${this.score}`, 10, 20, {
      font: '16px "JetBrains Mono", monospace',
      color: '#fff',
      align: 'left'
    });

    renderer.drawText(`High: ${this.highScore}`, 10, 40, {
      font: '14px "JetBrains Mono", monospace',
      color: '#888',
      align: 'left'
    });

    // Draw pause overlay
    if (this.paused && !this.gameOver) {
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.7)');
      renderer.drawText('PAUSED', width / 2, height / 2 - 20, {
        font: '24px "Press Start 2P", monospace',
        color: '#e94560',
        align: 'center'
      });
      renderer.drawText('Press START to resume', width / 2, height / 2 + 20, {
        font: '12px "JetBrains Mono", monospace',
        color: '#aaa',
        align: 'center'
      });
    }

    // Draw game over
    if (this.gameOver) {
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.8)');
      renderer.drawText('GAME OVER', width / 2, height / 2 - 40, {
        font: '24px "Press Start 2P", monospace',
        color: '#e94560',
        align: 'center'
      });
      renderer.drawText(`Score: ${this.score}`, width / 2, height / 2, {
        font: '16px "JetBrains Mono", monospace',
        color: '#fff',
        align: 'center'
      });
      renderer.drawText(`Best: ${this.highScore}`, width / 2, height / 2 + 30, {
        font: '14px "JetBrains Mono", monospace',
        color: '#00d9a5',
        align: 'center'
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