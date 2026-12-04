/**
 * Connect 4 Game - Two-player strategy game
 */

export class Connect4Game {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Board settings
    this.cols = 7;
    this.rows = 6;
    this.cellSize = 0;
    this.connectCount = 4;

    // Game state
    this.board = [];
    this.currentPlayer = 1; // 1 = red, 2 = yellow
    this.scores = { 1: 0, 2: 0 };
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.winningCells = [];
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.aiThinking = false;
    this.animations = [];

    // Visual
    this.colors = {
      player1: '#e94560',    // Red
      player2: '#ffb800',    // Yellow
      board: '#1a1a3a',
      empty: '#0a0a1a',
      grid: 'rgba(255,255,255,0.1)',
      highlight: 'rgba(255,255,255,0.2)',
      win: '#00d9a5',
      bg: '#0a0a1a'
    };

    // Column hover preview
    this.hoverCol = -1;
  }

  async init(data) {
    this.data = data;
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.cellSize = Math.min(
      this.gameEngine.width / (this.cols + 1),
      this.gameEngine.height / (this.rows + 2)
    );
    this.reset();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.winningCells = [];
    this.currentPlayer = 1;
    this.gameEngine.audio.playMusic('connect4');
  }

  reset() {
    this.board = Array(this.rows).fill(null).map(() => Array(this.cols).fill(0));
    this.currentPlayer = 1;
    this.gameOver = false;
    this.winner = null;
    this.winningCells = [];
    this.animations = [];
    this.hoverCol = -1;
    this.aiThinking = false;
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused) {return;}

    this.handleInput();
    this.updateAnimations(dt);
    this.updateAI(dt);
  }

  handleInput() {
    const input = this.gameEngine.input;
    const width = this.gameEngine.width;
    const boardWidth = this.cols * this.cellSize;
    const offsetX = (width - boardWidth) / 2;

    // Mouse/touch hover for column preview
    const mouse = this.gameEngine.input.mouse;
    if (mouse.x !== undefined) {
      const relX = mouse.x - offsetX;
      this.hoverCol = Math.floor(relX / this.cellSize);
      this.hoverCol = Math.max(-1, Math.min(this.cols - 1, this.hoverCol));
    }

    // Column selection via keyboard
    if (input.wasPressed('left')) {
      this.hoverCol = Math.max(0, this.hoverCol - 1);
    }
    if (input.wasPressed('right')) {
      this.hoverCol = Math.min(this.cols - 1, this.hoverCol + 1);
    }

    // Drop piece
    if ((input.wasPressed('action1') || input.wasPressed('action2') || input.wasPressed('down')) && this.hoverCol >= 0) {
      this.dropPiece(this.hoverCol);
    }

    // Number keys for direct column selection
    for (let i = 1; i <= 7; i++) {
      if (input.wasPressed(`key${i}`)) {
        this.dropPiece(i - 1);
      }
    }

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      this.paused = !this.paused;
      this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
    }
  }

  updateAI(dt) {
    if (this.isSinglePlayer && this.currentPlayer === 2 && !this.gameOver && !this.aiThinking) {
      this.aiThinking = true;

      // Simulate thinking time
      setTimeout(() => {
        if (this.active && this.currentPlayer === 2 && !this.gameOver) {
          const col = this.getAIMove();
          if (col >= 0) {
            this.dropPiece(col);
          }
        }
        this.aiThinking = false;
      }, 500 + Math.random() * 500);
    }
  }

  getAIMove() {
    const validCols = this.getValidColumns();
    if (validCols.length === 0) {return -1;}

    // Check for winning move
    for (const col of validCols) {
      if (this.simulateMove(col, 2)) {
        return col;
      }
    }

    // Block player winning move
    for (const col of validCols) {
      if (this.simulateMove(col, 1)) {
        return col;
      }
    }

    // Strategic moves based on difficulty
    switch (this.aiDifficulty) {
      case 'easy': {
        return validCols[Math.floor(Math.random() * validCols.length)];
      }

      case 'medium': {
        // Prefer center columns
        const centerCols = validCols.filter(c => c >= 2 && c <= 4);
        if (centerCols.length > 0 && Math.random() < 0.7) {
          return centerCols[Math.floor(Math.random() * centerCols.length)];
        }
        return validCols[Math.floor(Math.random() * validCols.length)];
      }

      case 'hard':
      case 'impossible': {
        // Use minimax with limited depth
        return this.minimax(0, 2, -Infinity, Infinity, this.aiDifficulty === 'impossible' ? 6 : 4).col;
      }
    }
  }

  minimax(depth, player, alpha, beta, maxDepth) {
    const validCols = this.getValidColumns();

    // Check terminal states
    if (this.checkWinForPlayer(1)) {return { score: -1000 + depth, col: -1 };}
    if (this.checkWinForPlayer(2)) {return { score: 1000 - depth, col: -1 };}
    if (validCols.length === 0 || depth >= maxDepth) {return { score: this.evaluateBoard(), col: validCols[0] || 0 };}

    if (player === 2) { // Maximizing (AI)
      let bestScore = -Infinity;
      let bestCol = validCols[0];

      for (const col of validCols) {
        const row = this.getDropRow(col);
        this.board[row][col] = 2;

        const score = this.minimax(depth + 1, 1, alpha, beta, maxDepth).score;

        this.board[row][col] = 0;

        if (score > bestScore) {
          bestScore = score;
          bestCol = col;
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, col: bestCol };
    } else { // Minimizing (Player)
      let bestScore = Infinity;
      let bestCol = validCols[0];

      for (const col of validCols) {
        const row = this.getDropRow(col);
        this.board[row][col] = 1;

        const score = this.minimax(depth + 1, 2, alpha, beta, maxDepth).score;

        this.board[row][col] = 0;

        if (score < bestScore) {
          bestScore = score;
          bestCol = col;
        }
        beta = Math.min(beta, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, col: bestCol };
    }
  }

  evaluateBoard() {
    let score = 0;

    // Center column preference
    const centerCol = Math.floor(this.cols / 2);
    for (let row = 0; row < this.rows; row++) {
      if (this.board[row][centerCol] === 2) {score += 3;}
      else if (this.board[row][centerCol] === 1) {score -= 3;}
    }

    // Evaluate windows of 4
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols - 3; col++) {
        score += this.evaluateWindow([
          this.board[row][col],
          this.board[row][col + 1],
          this.board[row][col + 2],
          this.board[row][col + 3]
        ]);
      }
    }

    for (let row = 0; row < this.rows - 3; row++) {
      for (let col = 0; col < this.cols; col++) {
        score += this.evaluateWindow([
          this.board[row][col],
          this.board[row + 1][col],
          this.board[row + 2][col],
          this.board[row + 3][col]
        ]);
      }
    }

    for (let row = 0; row < this.rows - 3; row++) {
      for (let col = 0; col < this.cols - 3; col++) {
        score += this.evaluateWindow([
          this.board[row][col],
          this.board[row + 1][col + 1],
          this.board[row + 2][col + 2],
          this.board[row + 3][col + 3]
        ]);
        score += this.evaluateWindow([
          this.board[row + 3][col],
          this.board[row + 2][col + 1],
          this.board[row + 1][col + 2],
          this.board[row][col + 3]
        ]);
      }
    }

    return score;
  }

  evaluateWindow(window) {
    let score = 0;
    const aiCount = window.filter(c => c === 2).length;
    const playerCount = window.filter(c => c === 1).length;
    const emptyCount = window.filter(c => c === 0).length;

    if (aiCount === 4) {score += 100;}
    else if (aiCount === 3 && emptyCount === 1) {score += 5;}
    else if (aiCount === 2 && emptyCount === 2) {score += 2;}

    if (playerCount === 4) {score -= 100;}
    else if (playerCount === 3 && emptyCount === 1) {score -= 4;}

    return score;
  }

  simulateMove(col, player) {
    const row = this.getDropRow(col);
    if (row < 0) {return false;}

    this.board[row][col] = player;
    const wins = this.checkWinForPlayer(player);
    this.board[row][col] = 0;
    return wins;
  }

  dropPiece(col) {
    if (this.gameOver || this.animations.some(a => a.type === 'drop')) {return false;}

    const row = this.getDropRow(col);
    if (row < 0) {return false;}

    // Animate drop
    this.animations.push({
      type: 'drop',
      col,
      row,
      player: this.currentPlayer,
      y: -this.cellSize,
      targetY: row * this.cellSize,
      progress: 0
    });

    this.gameEngine.audio.playSfx('drop');
    return true;
  }

  getDropRow(col) {
    for (let row = this.rows - 1; row >= 0; row--) {
      if (this.board[row][col] === 0) {return row;}
    }
    return -1;
  }

  getValidColumns() {
    return this.board[0].map((_, i) => i).filter(i => this.board[0][i] === 0);
  }

  updateAnimations(dt) {
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];

      if (anim.type === 'drop') {
        anim.progress += dt / 300; // 300ms drop animation
        anim.y = anim.targetY * anim.progress;

        if (anim.progress >= 1) {
          // Animation complete - place piece
          this.board[anim.row][anim.col] = anim.player;
          this.animations.splice(i, 1);

          // Check for win
          const winResult = this.checkWin(anim.row, anim.col, anim.player);
          if (winResult) {
            this.winner = anim.player;
            this.winningCells = winResult;
            this.gameOver = true;
            this.scores[this.currentPlayer]++;
            this.gameEngine.audio.playSfx('win');
            this.createWinParticles();
          } else if (this.isBoardFull()) {
            this.gameOver = true;
            this.winner = 0; // Draw
            this.gameEngine.audio.playSfx('draw');
          } else {
            this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
            this.gameEngine.audio.playSfx('turn');
          }
        }
      } else if (anim.type === 'win') {
        anim.progress += dt / 1000;
        if (anim.progress >= 1) {
          this.animations.splice(i, 1);
        }
      }
    }
  }

  checkWin(row, col, player) {
    const directions = [
      [0, 1],   // Horizontal
      [1, 0],   // Vertical
      [1, 1],   // Diagonal down-right
      [1, -1]   // Diagonal down-left
    ];

    for (const [dr, dc] of directions) {
      const cells = [[row, col]];

      // Check positive direction
      for (let i = 1; i < this.connectCount; i++) {
        const r = row + dr * i;
        const c = col + dc * i;
        if (r >= 0 && r < this.rows && c >= 0 && c < this.cols && this.board[r][c] === player) {
          cells.push([r, c]);
        } else {break;}
      }

      // Check negative direction
      for (let i = 1; i < this.connectCount; i++) {
        const r = row - dr * i;
        const c = col - dc * i;
        if (r >= 0 && r < this.rows && c >= 0 && c < this.cols && this.board[r][c] === player) {
          cells.unshift([r, c]);
        } else {break;}
      }

      if (cells.length >= this.connectCount) {
        return cells;
      }
    }
    return null;
  }

  checkWinForPlayer(player) {
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        if (this.board[row][col] === player) {
          if (this.checkWin(row, col, player)) {return true;}
        }
      }
    }
    return false;
  }

  isBoardFull() {
    return this.board[0].every(cell => cell !== 0);
  }

  createWinParticles() {
    for (const [row, col] of this.winningCells) {
      for (let i = 0; i < 5; i++) {
        const angle = (Math.PI * 2 / 5) * i;
        this.animations.push({
          type: 'win',
          x: col * this.cellSize + this.cellSize / 2,
          y: row * this.cellSize + this.cellSize / 2,
          vx: Math.cos(angle) * 100,
          vy: Math.sin(angle) * 100,
          progress: 0,
          color: this.currentPlayer === 1 ? this.colors.player1 : this.colors.player2
        });
      }
    }
  }

  render(renderer, _interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;
    const boardWidth = this.cols * this.cellSize;
    const boardHeight = this.rows * this.cellSize;
    const offsetX = (width - boardWidth) / 2;
    const offsetY = (height - boardHeight) / 2 + 20;

    renderer.clear(this.colors.bg);

    // Draw board background
    renderer.drawRect(offsetX - 10, offsetY - 10, boardWidth + 20, boardHeight + 20, this.colors.board, 4);

    // Draw grid lines
    ctx.strokeStyle = this.colors.grid;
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

    // Draw hover preview
    if (this.hoverCol >= 0 && this.hoverCol < this.cols && !this.gameOver && this.currentPlayer === 1) {
      const row = this.getDropRow(this.hoverCol);
      if (row >= 0) {
        ctx.globalAlpha = 0.4;
        const color = this.currentPlayer === 1 ? this.colors.player1 : this.colors.player2;
        renderer.drawCircle(
          offsetX + this.hoverCol * this.cellSize + this.cellSize / 2,
          offsetY + row * this.cellSize + this.cellSize / 2,
          this.cellSize * 0.4,
          color
        );
        ctx.globalAlpha = 1;
      }
    }

    // Draw pieces
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const cell = this.board[row][col];
        if (cell !== 0) {
          const x = offsetX + col * this.cellSize + this.cellSize / 2;
          const y = offsetY + row * this.cellSize + this.cellSize / 2;
          const radius = this.cellSize * 0.4;
          const color = cell === 1 ? this.colors.player1 : this.colors.player2;

          // Winning highlight
          const isWinning = this.winningCells.some(([wr, wc]) => wr === row && wc === col);
          if (isWinning) {
            ctx.shadowColor = this.colors.win;
            ctx.shadowBlur = 20;
          }

          renderer.drawCircle(x, y, radius, color);

          // Inner highlight
          const gradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
          gradient.addColorStop(0, 'rgba(255,255,255,0.4)');
          gradient.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.shadowBlur = 0;
        }
      }
    }

    // Draw drop animations
    for (const anim of this.animations) {
      if (anim.type === 'drop') {
        const x = offsetX + anim.col * this.cellSize + this.cellSize / 2;
        const y = offsetY + anim.y + this.cellSize / 2;
        const color = anim.player === 1 ? this.colors.player1 : this.colors.player2;
        renderer.drawCircle(x, y, this.cellSize * 0.4, color);
      } else if (anim.type === 'win') {
        const x = anim.x + anim.vx * anim.progress;
        const y = anim.y + anim.vy * anim.progress;
        ctx.globalAlpha = 1 - anim.progress;
        ctx.fillStyle = anim.color;
        ctx.beginPath();
        ctx.arc(x, y, 8 * (1 - anim.progress), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // Draw AI thinking indicator
    if (this.aiThinking) {
      renderer.drawText('CPU Thinking...', width / 2, offsetY - 30, {
        font: '14px "JetBrains Mono"', color: '#888', align: 'center'
      });
    }

    // Draw scores
    const scoreY = offsetY + boardHeight + 40;
    renderer.drawText(`RED: ${this.scores[1]}`, width / 4, scoreY, {
      font: '20px "Press Start 2P"', color: this.colors.player1, align: 'center'
    });
    renderer.drawText(`YELLOW: ${this.scores[2]}`, 3 * width / 4, scoreY, {
      font: '20px "Press Start 2P"', color: this.colors.player2, align: 'center'
    });

    // Current player indicator
    if (!this.gameOver) {
      const playerName = this.currentPlayer === 1 ? 'RED' : this.isSinglePlayer ? 'CPU' : 'YELLOW';
      const playerColor = this.currentPlayer === 1 ? this.colors.player1 : this.colors.player2;
      renderer.drawText(`${playerName}'S TURN`, width / 2, offsetY - 30, {
        font: '16px "Press Start 2P"', color: playerColor, align: 'center'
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
      if (this.winner === 0) {
        renderer.drawText('DRAW!', width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: '#ffb800', align: 'center'
        });
      } else {
        const winnerName = this.winner === 1 ? 'RED' : this.isSinglePlayer ? 'CPU' : 'YELLOW';
        const winnerColor = this.winner === 1 ? this.colors.player1 : this.colors.player2;
        renderer.drawText(`${winnerName} WINS!`, width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: winnerColor, align: 'center'
        });
      }
      renderer.drawText(`Red: ${this.scores[1]}  Yellow: ${this.scores[2]}`, width / 2, height / 2 + 20, {
        font: '16px "JetBrains Mono"', color: '#fff', align: 'center'
      });
    }

    // Controls hint
    if (!this.gameOver && !this.paused) {
      renderer.drawText('← → to move, ↓/ACTION to drop', width / 2, height - 20, {
        font: '11px "JetBrains Mono"', color: '#666', align: 'center'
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