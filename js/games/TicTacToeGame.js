/**
 * Tic Tac Toe Game - Classic 3x3 strategy game
 */

export class TicTacToeGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Board settings
    this.size = 3;
    this.cellSize = 0;
    this.winLength = 3;

    // Game state
    this.board = [];
    this.currentPlayer = 1; // 1 = X, 2 = O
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
      player1: '#e94560',    // X - Red
      player2: '#00d9a5',    // O - Cyan
      board: '#1a1a3a',
      grid: 'rgba(255,255,255,0.2)',
      highlight: 'rgba(255,255,255,0.1)',
      win: '#ffb800',
      bg: '#0a0a1a',
      text: '#fff'
    };

    this.hoverCell = { row: -1, col: -1 };
  }

  async init(data) {
    this.data = data;
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.cellSize = Math.min(
      this.gameEngine.width / (this.size + 1),
      this.gameEngine.height / (this.size + 2)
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
    this.gameEngine.audio.playMusic('tictactoe');
  }

  reset() {
    this.board = Array(this.size).fill(null).map(() => Array(this.size).fill(0));
    this.currentPlayer = 1;
    this.gameOver = false;
    this.winner = null;
    this.winningCells = [];
    this.animations = [];
    this.hoverCell = { row: -1, col: -1 };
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
    const boardSize = this.size * this.cellSize;
    const offsetX = (width - boardSize) / 2;
    const offsetY = (this.gameEngine.height - boardSize) / 2 + 20;

    // Mouse/touch hover
    const mouse = this.gameEngine.input.mouse;
    if (mouse.x !== undefined) {
      const relX = mouse.x - offsetX;
      const relY = mouse.y - offsetY;
      this.hoverCell.col = Math.floor(relX / this.cellSize);
      this.hoverCell.row = Math.floor(relY / this.cellSize);
      this.hoverCell.col = Math.max(-1, Math.min(this.size - 1, this.hoverCell.col));
      this.hoverCell.row = Math.max(-1, Math.min(this.size - 1, this.hoverCell.row));
    }

    // Keyboard navigation
    if (input.wasPressed('up')) {
      this.hoverCell.row = Math.max(0, this.hoverCell.row - 1);
    }
    if (input.wasPressed('down')) {
      this.hoverCell.row = Math.min(this.size - 1, this.hoverCell.row + 1);
    }
    if (input.wasPressed('left')) {
      this.hoverCell.col = Math.max(0, this.hoverCell.col - 1);
    }
    if (input.wasPressed('right')) {
      this.hoverCell.col = Math.min(this.size - 1, this.hoverCell.col + 1);
    }

    // Place mark
    if ((input.wasPressed('action1') || input.wasPressed('action2') || input.wasPressed('down')) &&
        this.hoverCell.row >= 0 && this.hoverCell.col >= 0) {
      this.placeMark(this.hoverCell.row, this.hoverCell.col);
    }

    if (input.wasPressed('pause') || input.wasPressed('menu')) {
      this.paused = !this.paused;
      this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
    }
  }

  updateAI(dt) {
    if (this.isSinglePlayer && this.currentPlayer === 2 && !this.gameOver && !this.aiThinking) {
      this.aiThinking = true;

      setTimeout(() => {
        if (this.active && this.currentPlayer === 2 && !this.gameOver) {
          const move = this.getAIMove();
          if (move) {
            this.placeMark(move.row, move.col);
          }
        }
        this.aiThinking = false;
      }, 400 + Math.random() * 400);
    }
  }

  getAIMove() {
    const emptyCells = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] === 0) {emptyCells.push({ row: r, col: c });}
      }
    }
    if (emptyCells.length === 0) {return null;}

    // Check for winning move
    for (const cell of emptyCells) {
      this.board[cell.row][cell.col] = 2;
      if (this.checkWin(cell.row, cell.col, 2)) {
        this.board[cell.row][cell.col] = 0;
        return cell;
      }
      this.board[cell.row][cell.col] = 0;
    }

    // Block player winning move
    for (const cell of emptyCells) {
      this.board[cell.row][cell.col] = 1;
      if (this.checkWin(cell.row, cell.col, 1)) {
        this.board[cell.row][cell.col] = 0;
        return cell;
      }
      this.board[cell.row][cell.col] = 0;
    }

    // Strategic moves based on difficulty
    switch (this.aiDifficulty) {
      case 'easy': {
        return emptyCells[Math.floor(Math.random() * emptyCells.length)];
      }

      case 'medium': {
        // Prefer center, then corners
        const center = { row: 1, col: 1 };
        if (this.board[1][1] === 0 && Math.random() < 0.8) {return center;}

        const corners = [{ row: 0, col: 0 }, { row: 0, col: 2 }, { row: 2, col: 0 }, { row: 2, col: 2 }]
          .filter(c => this.board[c.row][c.col] === 0);
        if (corners.length > 0 && Math.random() < 0.6) {
          return corners[Math.floor(Math.random() * corners.length)];
        }
        return emptyCells[Math.floor(Math.random() * emptyCells.length)];
      }

      case 'hard':
      case 'impossible': {
        return this.minimax(0, 2, -Infinity, Infinity, true).move;
      }
    }
  }

  minimax(depth, player, alpha, beta, isMaximizing) {
    const winner = this.getWinner();
    if (winner === 2) {return { score: 10 - depth, move: null };}
    if (winner === 1) {return { score: depth - 10, move: null };}
    if (this.isBoardFull()) {return { score: 0, move: null };}

    const emptyCells = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] === 0) {emptyCells.push({ row: r, col: c });}
      }
    }

    if (isMaximizing) {
      let bestScore = -Infinity;
      let bestMove = emptyCells[0];

      for (const cell of emptyCells) {
        this.board[cell.row][cell.col] = 2;
        const score = this.minimax(depth + 1, 1, alpha, beta, false).score;
        this.board[cell.row][cell.col] = 0;

        if (score > bestScore) {
          bestScore = score;
          bestMove = cell;
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, move: bestMove };
    } else {
      let bestScore = Infinity;
      let bestMove = emptyCells[0];

      for (const cell of emptyCells) {
        this.board[cell.row][cell.col] = 1;
        const score = this.minimax(depth + 1, 2, alpha, beta, true).score;
        this.board[cell.row][cell.col] = 0;

        if (score < bestScore) {
          bestScore = score;
          bestMove = cell;
        }
        beta = Math.min(beta, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, move: bestMove };
    }
  }

  placeMark(row, col) {
    if (this.gameOver || this.board[row][col] !== 0) {return false;}

    this.animations.push({
      type: 'place',
      row,
      col,
      player: this.currentPlayer,
      progress: 0,
      scale: 0
    });

    this.gameEngine.audio.playSfx('place');
    return true;
  }

  updateAnimations(dt) {
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];

      if (anim.type === 'place') {
        anim.progress += dt / 200;
        anim.scale = Math.min(1, anim.progress * 2);

        if (anim.progress >= 1) {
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
        anim.progress += dt / 800;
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
      for (let i = 1; i < this.winLength; i++) {
        const r = row + dr * i;
        const c = col + dc * i;
        if (r >= 0 && r < this.size && c >= 0 && c < this.size && this.board[r][c] === player) {
          cells.push([r, c]);
        } else {break;}
      }

      // Check negative direction
      for (let i = 1; i < this.winLength; i++) {
        const r = row - dr * i;
        const c = col - dc * i;
        if (r >= 0 && r < this.size && c >= 0 && c < this.size && this.board[r][c] === player) {
          cells.unshift([r, c]);
        } else {break;}
      }

      if (cells.length >= this.winLength) {
        return cells;
      }
    }
    return null;
  }

  getWinner() {
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] !== 0) {
          if (this.checkWin(r, c, this.board[r][c])) {
            return this.board[r][c];
          }
        }
      }
    }
    return null;
  }

  isBoardFull() {
    return this.board.every(row => row.every(cell => cell !== 0));
  }

  createWinParticles() {
    for (const [row, col] of this.winningCells) {
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 / 8) * i;
        this.animations.push({
          type: 'win',
          x: col * this.cellSize + this.cellSize / 2,
          y: row * this.cellSize + this.cellSize / 2,
          vx: Math.cos(angle) * 150,
          vy: Math.sin(angle) * 150,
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
    const boardSize = this.size * this.cellSize;
    const offsetX = (width - boardSize) / 2;
    const offsetY = (height - boardSize) / 2 + 20;

    renderer.clear(this.colors.bg);

    // Draw board background
    renderer.drawRect(offsetX - 10, offsetY - 10, boardSize + 20, boardSize + 20, this.colors.board, 4);

    // Draw grid lines
    ctx.strokeStyle = this.colors.grid;
    ctx.lineWidth = 3;
    for (let i = 1; i < this.size; i++) {
      // Vertical
      const x = offsetX + i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(x, offsetY);
      ctx.lineTo(x, offsetY + boardSize);
      ctx.stroke();

      // Horizontal
      const y = offsetY + i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(offsetX, y);
      ctx.lineTo(offsetX + boardSize, y);
      ctx.stroke();
    }

    // Draw hover preview
    if (this.hoverCell.row >= 0 && this.hoverCell.col >= 0 &&
        this.board[this.hoverCell.row][this.hoverCell.col] === 0 &&
        !this.gameOver && this.currentPlayer === 1) {
      ctx.globalAlpha = 0.3;
      this.drawMark(this.hoverCell.row, this.hoverCell.col, offsetX, offsetY, this.currentPlayer);
      ctx.globalAlpha = 1;
    }

    // Draw marks
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] !== 0) {
          const isWinning = this.winningCells.some(([wr, wc]) => wr === r && wc === c);
          this.drawMark(r, c, offsetX, offsetY, this.board[r][c], isWinning);
        }
      }
    }

    // Draw animations
    for (const anim of this.animations) {
      if (anim.type === 'place') {
        const x = offsetX + anim.col * this.cellSize + this.cellSize / 2;
        const y = offsetY + anim.row * this.cellSize + this.cellSize / 2;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(anim.scale, anim.scale);
        this.drawMark(0, 0, -this.cellSize / 2, -this.cellSize / 2, anim.player, false, true);
        ctx.restore();
      } else if (anim.type === 'win') {
        const x = anim.x + anim.vx * anim.progress;
        const y = anim.y + anim.vy * anim.progress;
        ctx.globalAlpha = 1 - anim.progress;
        ctx.fillStyle = anim.color;
        ctx.beginPath();
        ctx.arc(x, y, 10 * (1 - anim.progress), 0, Math.PI * 2);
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
    const scoreY = offsetY + boardSize + 40;
    renderer.drawText(`X: ${this.scores[1]}`, width / 4, scoreY, {
      font: '20px "Press Start 2P"', color: this.colors.player1, align: 'center'
    });
    renderer.drawText(`O: ${this.scores[2]}`, 3 * width / 4, scoreY, {
      font: '20px "Press Start 2P"', color: this.colors.player2, align: 'center'
    });

    // Current player indicator
    if (!this.gameOver) {
      const playerName = this.currentPlayer === 1 ? 'X' : this.isSinglePlayer ? 'CPU' : 'O';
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
        const winnerName = this.winner === 1 ? 'X' : this.isSinglePlayer ? 'CPU' : 'O';
        const winnerColor = this.winner === 1 ? this.colors.player1 : this.colors.player2;
        renderer.drawText(`${winnerName} WINS!`, width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: winnerColor, align: 'center'
        });
      }
      renderer.drawText(`X: ${this.scores[1]}  O: ${this.scores[2]}`, width / 2, height / 2 + 20, {
        font: '16px "JetBrains Mono"', color: '#fff', align: 'center'
      });
    }

    // Controls hint
    if (!this.gameOver && !this.paused) {
      renderer.drawText('ARROWS to move, ACTION to place', width / 2, height - 20, {
        font: '11px "JetBrains Mono"', color: '#666', align: 'center'
      });
    }
  }

  drawMark(row, col, offsetX, offsetY, player, isWinning = false, centerOrigin = false) {
    const ctx = renderer.ctx;
    const padding = this.cellSize * 0.2;
    const size = this.cellSize - padding * 2;
    const x = centerOrigin ? 0 : offsetX + col * this.cellSize + padding;
    const y = centerOrigin ? 0 : offsetY + row * this.cellSize + padding;
    const cx = centerOrigin ? 0 : offsetX + col * this.cellSize + this.cellSize / 2;
    const cy = centerOrigin ? 0 : offsetY + row * this.cellSize + this.cellSize / 2;

    const color = player === 1 ? this.colors.player1 : this.colors.player2;
    const inset = size * 0.15;

    if (isWinning) {
      ctx.shadowColor = this.colors.win;
      ctx.shadowBlur = 15;
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';

    if (player === 1) {
      // X
      ctx.beginPath();
      ctx.moveTo(x + inset, y + inset);
      ctx.lineTo(x + size - inset, y + size - inset);
      ctx.moveTo(x + size - inset, y + inset);
      ctx.lineTo(x + inset, y + size - inset);
      ctx.stroke();
    } else {
      // O
      ctx.beginPath();
      ctx.arc(cx, cy, size / 2 - inset, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  onData(data) {
    this.data = { ...this.data, ...data };
  }

  destroy() {
    this.active = false;
    this.gameEngine.audio.stopMusic();
  }
}