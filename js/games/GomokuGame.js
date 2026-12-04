/**
 * Gomoku Game - Five in a row strategy game (15x15 board)
 */

export class GomokuGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Board settings
    this.size = 15;
    this.cellSize = 0;
    this.winLength = 5;

    // Game state
    this.board = [];
    this.currentPlayer = 1; // 1 = black, 2 = white
    this.scores = { 1: 0, 2: 0 };
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.winningCells = [];
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.aiThinking = false;
    this.moveHistory = [];

    // Visual
    this.colors = {
      player1: '#000000',    // Black
      player2: '#ffffff',    // White
      board: '#c9a86c',      // Wood color
      grid: 'rgba(0,0,0,0.3)',
      highlight: 'rgba(255,255,255,0.2)',
      win: '#ffb800',
      bg: '#8b7355',
      text: '#fff',
      lastMove: 'rgba(255,0,0,0.5)'
    };

    this.hoverCell = { row: -1, col: -1 };
    this.lastMove = { row: -1, col: -1 };
  }

  async init(data) {
    this.data = data;
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.cellSize = Math.min(
      this.gameEngine.width / (this.size + 1),
      this.gameEngine.height / (this.size + 1)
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
    this.moveHistory = [];
    this.gameEngine.audio.playMusic('gomoku');
  }

  reset() {
    this.board = Array(this.size).fill(null).map(() => Array(this.size).fill(0));
    this.currentPlayer = 1;
    this.gameOver = false;
    this.winner = null;
    this.winningCells = [];
    this.moveHistory = [];
    this.hoverCell = { row: -1, col: -1 };
    this.lastMove = { row: -1, col: -1 };
    this.aiThinking = false;
  }

  update(_dt) {
    if (!this.active || this.gameOver || this.paused) {return;}

    this.handleInput();
    this.updateAI(dt);
  }

  handleInput() {
    const input = this.gameEngine.input;
    const width = this.gameEngine.width;
    const boardSize = this.size * this.cellSize;
    const offsetX = (width - boardSize) / 2;
    const offsetY = (this.gameEngine.height - boardSize) / 2;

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

    // Place stone
    if ((input.wasPressed('action1') || input.wasPressed('action2') || input.wasPressed('down')) &&
        this.hoverCell.row >= 0 && this.hoverCell.col >= 0) {
      this.placeStone(this.hoverCell.row, this.hoverCell.col);
    }

    // Undo (in single player)
    if (input.wasPressed('menu') && this.isSinglePlayer && this.moveHistory.length > 0) {
      this.undo();
    }

    if (input.wasPressed('pause')) {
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
            this.placeStone(move.row, move.col);
          }
        }
        this.aiThinking = false;
      }, 500 + Math.random() * 500);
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

    // Opening move - center
    if (this.moveHistory.length === 0) {
      const center = Math.floor(this.size / 2);
      return { row: center, col: center };
    }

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
      case 'easy':
        return emptyCells[Math.floor(Math.random() * emptyCells.length)];

      case 'medium':
        // Prefer cells near existing stones
        return this.getStrategicMove(emptyCells);

      case 'hard':
      case 'impossible':
        return this.minimax(0, 2, -Infinity, Infinity, this.aiDifficulty === 'impossible' ? 3 : 2).move;
    }
  }

  getStrategicMove(emptyCells) {
    // Score each empty cell based on proximity to existing stones
    let bestScore = -1;
    let bestMoves = [];

    for (const cell of emptyCells) {
      let score = 0;
      // Check 3x3 area around cell
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const r = cell.row + dr;
          const c = cell.col + dc;
          if (r >= 0 && r < this.size && c >= 0 && c < this.size) {
            if (this.board[r][c] === 2) {score += 3;} // AI stones
            else if (this.board[r][c] === 1) {score += 2;} // Player stones
          }
        }
      }
      // Center bias
      const center = Math.floor(this.size / 2);
      const dist = Math.abs(cell.row - center) + Math.abs(cell.col - center);
      score += Math.max(0, 10 - dist);

      if (score > bestScore) {
        bestScore = score;
        bestMoves = [cell];
      } else if (score === bestScore) {
        bestMoves.push(cell);
      }
    }

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  minimax(depth, player, alpha, beta, maxDepth) {
    const winner = this.getWinner();
    if (winner === 2) {return { score: 10000 - depth, move: null };}
    if (winner === 1) {return { score: depth - 10000, move: null };}
    if (this.isBoardFull() || depth >= maxDepth) {return { score: this.evaluateBoard(), move: null };}

    const emptyCells = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] === 0) {emptyCells.push({ row: r, col: c });}
      }
    }

    // Limit branching - only consider cells near existing stones
    const candidates = emptyCells.filter(cell => this.hasNeighbor(cell.row, cell.col));
    const cellsToCheck = candidates.length > 0 ? candidates : emptyCells.slice(0, 20);

    if (player === 2) { // Maximizing (AI)
      let bestScore = -Infinity;
      let bestMove = cellsToCheck[0];

      for (const cell of cellsToCheck) {
        this.board[cell.row][cell.col] = 2;
        const score = this.minimax(depth + 1, 1, alpha, beta, maxDepth).score;
        this.board[cell.row][cell.col] = 0;

        if (score > bestScore) {
          bestScore = score;
          bestMove = cell;
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, move: bestMove };
    } else { // Minimizing (Player)
      let bestScore = Infinity;
      let bestMove = cellsToCheck[0];

      for (const cell of cellsToCheck) {
        this.board[cell.row][cell.col] = 1;
        const score = this.minimax(depth + 1, 2, alpha, beta, maxDepth).score;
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

  hasNeighbor(row, col) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) {continue;}
        const r = row + dr;
        const c = col + dc;
        if (r >= 0 && r < this.size && c >= 0 && c < this.size && this.board[r][c] !== 0) {
          return true;
        }
      }
    }
    return false;
  }

  evaluateBoard() {
    let score = 0;
    // Simple evaluation: count potential lines
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] !== 0) {
          const player = this.board[r][c];
          const directions = [[0,1], [1,0], [1,1], [1,-1]];
          for (const [dr, dc] of directions) {
            let count = 1;
            let openEnds = 0;
            // Positive
            for (let i = 1; i < 5; i++) {
              const nr = r + dr * i, nc = c + dc * i;
              if (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size) {
                if (this.board[nr][nc] === player) {count++;}
                else if (this.board[nr][nc] === 0) { openEnds++; break; }
                else {break;}
              } else {break;}
            }
            // Negative
            for (let i = 1; i < 5; i++) {
              const nr = r - dr * i, nc = c - dc * i;
              if (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size) {
                if (this.board[nr][nc] === player) {count++;}
                else if (this.board[nr][nc] === 0) { openEnds++; break; }
                else {break;}
              } else {break;}
            }
            if (count >= 5) {score += player === 2 ? 10000 : -10000;}
            else if (count === 4 && openEnds === 2) {score += player === 2 ? 1000 : -1000;}
            else if (count === 4 && openEnds === 1) {score += player === 2 ? 100 : -100;}
            else if (count === 3 && openEnds === 2) {score += player === 2 ? 100 : -100;}
            else if (count === 3 && openEnds === 1) {score += player === 2 ? 10 : -10;}
            else if (count === 2 && openEnds === 2) {score += player === 2 ? 5 : -5;}
          }
        }
      }
    }
    return score;
  }

  placeStone(row, col) {
    if (this.gameOver || this.board[row][col] !== 0) {return false;}

    this.board[row][col] = this.currentPlayer;
    this.moveHistory.push({ row, col, player: this.currentPlayer });
    this.lastMove = { row, col };
    this.gameEngine.audio.playSfx('place');

    // Check for win
    const winResult = this.checkWin(row, col, this.currentPlayer);
    if (winResult) {
      this.winner = this.currentPlayer;
      this.winningCells = winResult;
      this.gameOver = true;
      this.scores[this.currentPlayer]++;
      this.gameEngine.audio.playSfx('win');
    } else if (this.isBoardFull()) {
      this.gameOver = true;
      this.winner = 0; // Draw
      this.gameEngine.audio.playSfx('draw');
    } else {
      this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
      this.gameEngine.audio.playSfx('turn');
    }

    return true;
  }

  undo() {
    if (this.moveHistory.length < 2 || this.isSinglePlayer && this.currentPlayer === 2) {return;}

    // Remove last two moves (player + AI)
    for (let i = 0; i < 2 && this.moveHistory.length > 0; i++) {
      const move = this.moveHistory.pop();
      this.board[move.row][move.col] = 0;
    }
    this.currentPlayer = 1;
    this.lastMove = this.moveHistory.length > 0
      ? { row: this.moveHistory[this.moveHistory.length - 1].row, col: this.moveHistory[this.moveHistory.length - 1].col }
      : { row: -1, col: -1 };
    this.gameEngine.audio.playSfx('place');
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

  render(renderer, _interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;
    const boardSize = this.size * this.cellSize;
    const offsetX = (width - boardSize) / 2;
    const offsetY = (height - boardSize) / 2;

    renderer.clear(this.colors.bg);

    // Draw board background
    renderer.drawRect(offsetX - 10, offsetY - 10, boardSize + 20, boardSize + 20, this.colors.board, 4);

    // Draw grid lines
    ctx.strokeStyle = this.colors.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i < this.size; i++) {
      // Vertical
      const x = offsetX + i * this.cellSize + this.cellSize / 2;
      ctx.beginPath();
      ctx.moveTo(x, offsetY + this.cellSize / 2);
      ctx.lineTo(x, offsetY + boardSize - this.cellSize / 2);
      ctx.stroke();

      // Horizontal
      const y = offsetY + i * this.cellSize + this.cellSize / 2;
      ctx.beginPath();
      ctx.moveTo(offsetX + this.cellSize / 2, y);
      ctx.lineTo(offsetX + boardSize - this.cellSize / 2, y);
      ctx.stroke();
    }

    // Draw star points (hoshi)
    const starPoints = [
      [3, 3], [3, 11], [7, 7], [11, 3], [11, 11]
    ];
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (const [r, c] of starPoints) {
      const x = offsetX + c * this.cellSize + this.cellSize / 2;
      const y = offsetY + r * this.cellSize + this.cellSize / 2;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw hover preview
    if (this.hoverCell.row >= 0 && this.hoverCell.col >= 0 &&
        this.board[this.hoverCell.row][this.hoverCell.col] === 0 &&
        !this.gameOver && this.currentPlayer === 1) {
      ctx.globalAlpha = 0.3;
      this.drawStone(renderer, this.hoverCell.row, this.hoverCell.col, offsetX, offsetY, this.currentPlayer);
      ctx.globalAlpha = 1;
    }

    // Draw stones
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] !== 0) {
          const isWinning = this.winningCells.some(([wr, wc]) => wr === r && wc === c);
          const isLastMove = this.lastMove.row === r && this.lastMove.col === c;
          this.drawStone(renderer, r, c, offsetX, offsetY, this.board[r][c], isWinning, isLastMove);
        }
      }
    }

    // Draw AI thinking indicator
    if (this.aiThinking) {
      renderer.drawText('CPU Thinking...', width / 2, offsetY - 30, {
        font: '14px "JetBrains Mono"', color: '#888', align: 'center'
      });
    }

    // Draw scores
    const scoreY = offsetY + boardSize + 30;
    renderer.drawText(`BLACK: ${this.scores[1]}`, width / 4, scoreY, {
      font: '20px "Press Start 2P"', color: this.colors.player1, align: 'center'
    });
    renderer.drawText(`WHITE: ${this.scores[2]}`, 3 * width / 4, scoreY, {
      font: '20px "Press Start 2P"', color: this.colors.player2, align: 'center'
    });

    // Current player indicator
    if (!this.gameOver) {
      const playerName = this.currentPlayer === 1 ? 'BLACK' : this.isSinglePlayer ? 'CPU' : 'WHITE';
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
        const winnerName = this.winner === 1 ? 'BLACK' : this.isSinglePlayer ? 'CPU' : 'WHITE';
        const winnerColor = this.winner === 1 ? this.colors.player1 : this.colors.player2;
        renderer.drawText(`${winnerName} WINS!`, width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: winnerColor, align: 'center'
        });
      }
      renderer.drawText(`Black: ${this.scores[1]}  White: ${this.scores[2]}`, width / 2, height / 2 + 20, {
        font: '16px "JetBrains Mono"', color: '#fff', align: 'center'
      });
    }

    // Controls hint
    if (!this.gameOver && !this.paused) {
      renderer.drawText('ARROWS to move, ACTION to place, MENU to undo', width / 2, height - 20, {
        font: '11px "JetBrains Mono"', color: '#666', align: 'center'
      });
    }
  }

  drawStone(renderer, row, col, offsetX, offsetY, player, isWinning = false, isLastMove = false) {
    const ctx = renderer.ctx;
    const radius = this.cellSize * 0.4;
    const x = offsetX + col * this.cellSize + this.cellSize / 2;
    const y = offsetY + row * this.cellSize + this.cellSize / 2;

    const color = player === 1 ? this.colors.player1 : this.colors.player2;

    if (isWinning) {
      ctx.shadowColor = this.colors.win;
      ctx.shadowBlur = 15;
    }

    // Stone shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(x + 2, y + 2, radius, 0, Math.PI * 2);
    ctx.fill();

    // Stone
    const gradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
    if (player === 1) {
      gradient.addColorStop(0, '#333');
      gradient.addColorStop(0.5, '#000');
      gradient.addColorStop(1, '#111');
    } else {
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(0.5, '#ddd');
      gradient.addColorStop(1, '#aaa');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Last move marker
    if (isLastMove && !isWinning) {
      ctx.fillStyle = this.colors.lastMove;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.3, 0, Math.PI * 2);
      ctx.fill();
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