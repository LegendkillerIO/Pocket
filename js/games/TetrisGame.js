/**
 * Tetris Game - Classic falling blocks
 */

export class TetrisGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Board dimensions
    this.cols = 10;
    this.rows = 20;
    this.cellSize = 0;

    // Game state
    this.board = [];
    this.currentPiece = null;
    this.nextPiece = null;
    this.heldPiece = null;
    this.canHold = true;
    this.score = 0;
    this.highScore = 0;
    this.lines = 0;
    this.level = 1;
    this.gameOver = false;
    this.paused = false;
    this.dropTimer = 0;
    this.dropInterval = 1000;
    this.lockDelay = 500;
    this.lockTimer = 0;
    this.isLocking = false;

    // Tetromino definitions
    this.pieces = {
      I: { shape: [[1,1,1,1]], color: '#00ffff' },
      O: { shape: [[1,1],[1,1]], color: '#ffff00' },
      T: { shape: [[0,1,0],[1,1,1]], color: '#ff00ff' },
      S: { shape: [[0,1,1],[1,1,0]], color: '#00ff00' },
      Z: { shape: [[1,1,0],[0,1,1]], color: '#ff0000' },
      J: { shape: [[1,0,0],[1,1,1]], color: '#0000ff' },
      L: { shape: [[0,0,1],[1,1,1]], color: '#ff8800' }
    };

    this.pieceKeys = Object.keys(this.pieces);
    this.bag = [];
  }

  async init(data) {
    this.data = data;
    this.highScore = this.gameEngine.state.getGameStat('tetris', 'highScore') || 0;
    this.cellSize = Math.min(this.gameEngine.width, this.gameEngine.height) / this.cols;
    this.reset();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.gameEngine.audio.playMusic('tetris');
  }

  reset() {
    this.board = Array(this.rows).fill(null).map(() => Array(this.cols).fill(0));
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.dropInterval = 1000;
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.isLocking = false;
    this.canHold = true;
    this.heldPiece = null;
    this.refillBag();
    this.spawnPiece();
    this.spawnPiece(); // Get next piece
  }

  refillBag() {
    // 7-bag randomizer
    this.bag = [...this.pieceKeys].sort(() => Math.random() - 0.5);
  }

  getNextPieceType() {
    if (this.bag.length === 0) {this.refillBag();}
    return this.bag.pop();
  }

  createPiece(type) {
    const piece = this.pieces[type];
    return {
      type,
      shape: piece.shape.map(row => [...row]),
      color: piece.color,
      x: Math.floor(this.cols / 2) - Math.ceil(piece.shape[0].length / 2),
      y: 0
    };
  }

  spawnPiece() {
    if (!this.currentPiece) {
      this.currentPiece = this.createPiece(this.getNextPieceType());
    } else {
      this.currentPiece = this.nextPiece;
    }
    this.nextPiece = this.createPiece(this.getNextPieceType());
    this.canHold = true;
    this.lockTimer = 0;
    this.isLocking = false;

    // Check game over
    if (this.checkCollision(this.currentPiece, 0, 0)) {
      this.endGame();
    }
  }

  holdPiece() {
    if (!this.canHold) {return;}

    if (this.heldPiece === null) {
      this.heldPiece = this.currentPiece.type;
      this.spawnPiece();
    } else {
      const temp = this.heldPiece;
      this.heldPiece = this.currentPiece.type;
      this.currentPiece = this.createPiece(temp);
    }
    this.canHold = false;
    this.gameEngine.audio.playSfx('move');
  }

  checkCollision(piece, dx, dy, shape = piece.shape) {
    for (let y = 0; y < shape.length; y++) {
      for (let x = 0; x < shape[y].length; x++) {
        if (shape[y][x]) {
          const nx = piece.x + x + dx;
          const ny = piece.y + y + dy;
          if (nx < 0 || nx >= this.cols || ny >= this.rows) {return true;}
          if (ny >= 0 && this.board[ny][nx]) {return true;}
        }
      }
    }
    return false;
  }

  rotatePiece(piece, dir = 1) {
    const shape = piece.shape;
    const rotated = shape[0].map((_, i) =>
      shape.map(row => row[i]).reverse()
    );

    // Wall kicks (simplified SRS)
    const kicks = dir === 1 ?
      [[0,0], [-1,0], [1,0], [-2,0], [2,0], [0,-1], [0,1]] :
      [[0,0], [1,0], [-1,0], [2,0], [-2,0], [0,-1], [0,1]];

    for (const [kx, ky] of kicks) {
      if (!this.checkCollision(piece, kx, ky, rotated)) {
        piece.shape = rotated;
        piece.x += kx;
        piece.y += ky;
        this.gameEngine.audio.playSfx('rotate');
        this.resetLockDelay();
        return true;
      }
    }
    return false;
  }

  hardDrop() {
    let dropDistance = 0;
    while (!this.checkCollision(this.currentPiece, 0, dropDistance + 1)) {
      dropDistance++;
    }
    this.currentPiece.y += dropDistance;
    this.score += dropDistance * 2;
    this.lockPiece();
    this.gameEngine.audio.playSfx('drop');
  }

  softDrop() {
    if (!this.checkCollision(this.currentPiece, 0, 1)) {
      this.currentPiece.y++;
      this.score += 1;
      this.resetLockDelay();
      return true;
    }
    return false;
  }

  move(dx) {
    if (!this.checkCollision(this.currentPiece, dx, 0)) {
      this.currentPiece.x += dx;
      this.gameEngine.audio.playSfx('move');
      this.resetLockDelay();
      return true;
    }
    return false;
  }

  resetLockDelay() {
    this.lockTimer = 0;
    this.isLocking = true;
  }

  lockPiece() {
    const piece = this.currentPiece;
    for (let y = 0; y < piece.shape.length; y++) {
      for (let x = 0; x < piece.shape[y].length; x++) {
        if (piece.shape[y][x]) {
          const by = piece.y + y;
          const bx = piece.x + x;
          if (by >= 0) {
            this.board[by][bx] = piece.color;
          }
        }
      }
    }
    this.clearLines();
    this.spawnPiece();
    this.gameEngine.audio.playSfx('lock');
  }

  clearLines() {
    let linesCleared = 0;
    for (let y = this.rows - 1; y >= 0; y--) {
      if (this.board[y].every(cell => cell !== 0)) {
        this.board.splice(y, 1);
        this.board.unshift(Array(this.cols).fill(0));
        linesCleared++;
        y++; // Re-check same row
      }
    }

    if (linesCleared > 0) {
      this.lines += linesCleared;
      const points = [0, 100, 300, 500, 800];
      this.score += points[linesCleared] * this.level;
      this.gameEngine.audio.playSfx(linesCleared === 4 ? 'tetris' : 'lineClear');

      // Level up every 10 lines
      const newLevel = Math.floor(this.lines / 10) + 1;
      if (newLevel > this.level) {
        this.level = newLevel;
        this.dropInterval = Math.max(100, 1000 - (this.level - 1) * 80);
        this.gameEngine.audio.playSfx('levelUp');
      }
    }
  }

  endGame() {
    this.gameOver = true;
    this.gameEngine.audio.playSfx('gameOver');
    this.gameEngine.audio.stopMusic();

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.gameEngine.state.setGameStat('tetris', 'highScore', this.highScore);
    }

    this.gameEngine.state.addGamePlayed('tetris', this.score);

    setTimeout(() => {
      this.gameEngine.ui.showGameOver('Tetris', this.score, this.highScore, () => {
        this.reset();
        this.start();
      }, () => {
        this.gameEngine.sceneManager.changeScene('menu');
      });
    }, 500);
  }

  handleInput() {
    const input = this.gameEngine.input;

    if (input.wasPressed('left')) {this.move(-1);}
    if (input.wasPressed('right')) {this.move(1);}
    if (input.wasPressed('up')) {this.rotatePiece(this.currentPiece, 1);}
    if (input.wasPressed('down')) {this.softDrop();}
    if (input.wasPressed('action1')) {this.hardDrop();}
    if (input.wasPressed('action2')) {this.rotatePiece(this.currentPiece, -1);}
    if (input.wasPressed('action3')) {this.holdPiece();}

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      this.paused = !this.paused;
      this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
    }
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused) {return;}

    this.handleInput();

    // Gravity
    this.dropTimer += dt;
    if (this.dropTimer >= this.dropInterval) {
      this.dropTimer = 0;
      if (!this.softDrop()) {
        if (this.isLocking) {
          this.lockTimer += dt;
          if (this.lockTimer >= this.lockDelay) {
            this.lockPiece();
          }
        } else {
          this.isLocking = true;
          this.lockTimer = 0;
        }
      } else {
        this.isLocking = false;
        this.lockTimer = 0;
      }
    }
  }

  render(renderer, interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;
    const boardWidth = this.cols * this.cellSize;
    const boardHeight = this.rows * this.cellSize;
    const offsetX = (width - boardWidth) / 2;
    const offsetY = (height - boardHeight) / 2;

    renderer.clear();

    // Draw board background
    renderer.drawRect(offsetX, offsetY, boardWidth, boardHeight, '#0a0a1a');

    // Draw grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= this.cols; i++) {
      const x = offsetX + i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(x, offsetY);
      ctx.lineTo(x, offsetY + boardHeight);
      ctx.stroke();
    }
    for (let i = 0; i <= this.rows; i++) {
      const y = offsetY + i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(offsetX, y);
      ctx.lineTo(offsetX + boardWidth, y);
      ctx.stroke();
    }

    // Draw locked pieces
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (this.board[y][x]) {
          const px = offsetX + x * this.cellSize + 1;
          const py = offsetY + y * this.cellSize + 1;
          const ps = this.cellSize - 2;
          renderer.drawRect(px, py, ps, ps, this.board[y][x], 2);
        }
      }
    }

    // Draw current piece
    if (this.currentPiece && !this.gameOver) {
      this.drawPiece(renderer, this.currentPiece, offsetX, offsetY, true);
    }

    // Draw ghost piece
    if (this.currentPiece && !this.gameOver) {
      let ghostY = this.currentPiece.y;
      while (!this.checkCollision(this.currentPiece, 0, ghostY - this.currentPiece.y + 1)) {
        ghostY++;
      }
      if (ghostY !== this.currentPiece.y) {
        ctx.globalAlpha = 0.3;
        this.drawPiece(renderer, { ...this.currentPiece, y: ghostY }, offsetX, offsetY, false);
        ctx.globalAlpha = 1;
      }
    }

    // Draw UI panels
    this.drawSidePanel(renderer, offsetX + boardWidth + 20, offsetY);

    // Draw score/level/lines
    renderer.drawText(`SCORE\n${this.score}`, 10, 30, { font: '14px "JetBrains Mono"', color: '#fff', align: 'left' });
    renderer.drawText(`LEVEL\n${this.level}`, 10, 90, { font: '14px "JetBrains Mono"', color: '#00d9a5', align: 'left' });
    renderer.drawText(`LINES\n${this.lines}`, 10, 150, { font: '14px "JetBrains Mono"', color: '#e94560', align: 'left' });
    renderer.drawText(`BEST\n${this.highScore}`, 10, 210, { font: '14px "JetBrains Mono"', color: '#ffb800', align: 'left' });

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
      renderer.drawText(`Lines: ${this.lines}`, width / 2, height / 2 + 30, {
        font: '14px "JetBrains Mono"', color: '#00d9a5', align: 'center'
      });
    }
  }

  drawPiece(renderer, piece, offsetX, offsetY, solid) {
    const ctx = renderer.ctx;
    const alpha = solid ? 1 : 0.3;
    ctx.globalAlpha = alpha;
    for (let y = 0; y < piece.shape.length; y++) {
      for (let x = 0; x < piece.shape[y].length; x++) {
        if (piece.shape[y][x]) {
          const px = offsetX + (piece.x + x) * this.cellSize + 1;
          const py = offsetY + (piece.y + y) * this.cellSize + 1;
          const ps = this.cellSize - 2;
          renderer.drawRect(px, py, ps, ps, piece.color, 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  drawSidePanel(renderer, x, y) {
    const ctx = renderer.ctx;
    // Next piece
    renderer.drawText('NEXT', x, y, { font: '12px "Press Start 2P"', color: '#888', align: 'left' });
    if (this.nextPiece) {
      const previewSize = this.cellSize * 0.8;
      const piece = this.nextPiece;
      const pieceWidth = piece.shape[0].length;
      const pieceHeight = piece.shape.length;
      const startX = x + (4 * this.cellSize - pieceWidth * previewSize) / 2;
      const startY = y + 25;

      for (let py = 0; py < pieceHeight; py++) {
        for (let px = 0; px < pieceWidth; px++) {
          if (piece.shape[py][px]) {
            renderer.drawRect(
              startX + px * previewSize + 1,
              startY + py * previewSize + 1,
              previewSize - 2,
              previewSize - 2,
              piece.color,
              2
            );
          }
        }
      }
    }

    // Hold piece
    const holdY = y + 140;
    renderer.drawText('HOLD', x, holdY, { font: '12px "Press Start 2P"', color: this.canHold ? '#888' : '#555', align: 'left' });
    if (this.heldPiece) {
      const piece = this.pieces[this.heldPiece];
      const previewSize = this.cellSize * 0.8;
      const pieceWidth = piece.shape[0].length;
      const pieceHeight = piece.shape.length;
      const startX = x + (4 * this.cellSize - pieceWidth * previewSize) / 2;
      const startY = holdY + 25;

      ctx.globalAlpha = this.canHold ? 1 : 0.4;
      for (let py = 0; py < pieceHeight; py++) {
        for (let px = 0; px < pieceWidth; px++) {
          if (piece.shape[py][px]) {
            renderer.drawRect(
              startX + px * previewSize + 1,
              startY + py * previewSize + 1,
              previewSize - 2,
              previewSize - 2,
              piece.color,
              2
            );
          }
        }
      }
      ctx.globalAlpha = 1;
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