/**
 * Reversi Game - Othello implementation with minimax AI
 */

export class ReversiGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Board settings
    this.size = 8;
    this.cellSize = 0;
    this.boardOffsetX = 0;
    this.boardOffsetY = 0;

    // Game state
    this.board = [];
    this.currentPlayer = 1; // 1 = Black, 2 = White
    this.scores = { 1: 2, 2: 2 };
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.winningCells = [];
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.aiThinking = false;
    this.animations = [];
    this.validMoves = [];
    this.mustPass = false;
    this.consecutivePasses = 0;
    this.moveHistory = [];
    this.flippingAnimations = [];

    // Visual
    this.colors = {
      player1: '#1a1a1a',    // Black
      player2: '#f5f5f5',    // White
      player1Glow: '#444',
      player2Glow: '#fff',
      board: '#1a4a1a',      // Dark green board
      grid: 'rgba(255,255,255,0.08)',
      highlight: 'rgba(0,255,0,0.3)',
      validMove: 'rgba(0,255,0,0.5)',
      bg: '#0a0a1a',
      text: '#fff',
      gold: '#ffb800'
    };

    this.hoverCell = { row: -1, col: -1 };
    this.showValidMoves = true;
  }

  async init(data) {
    this.data = data;
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.cellSize = Math.min(
      this.gameEngine.width / (this.size + 1.5),
      this.gameEngine.height / (this.size + 2.5)
    );
    this.boardOffsetX = (this.gameEngine.width - this.size * this.cellSize) / 2;
    this.boardOffsetY = (this.gameEngine.height - this.size * this.cellSize) / 2 + 30;
    this.reset();
  }

  start() {
    this.active = true;
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.winningCells = [];
    this.currentPlayer = 1;
    this.consecutivePasses = 0;
    this.moveHistory = [];
    this.gameEngine.audio.playMusic('reversi');
  }

  reset() {
    // Initialize empty board
    this.board = Array(this.size).fill(null).map(() => Array(this.size).fill(0));

    // Starting position
    const mid = this.size / 2;
    this.board[mid - 1][mid - 1] = 2; // White
    this.board[mid][mid] = 2;         // White
    this.board[mid - 1][mid] = 1;     // Black
    this.board[mid][mid - 1] = 1;     // Black

    this.currentPlayer = 1;
    this.scores = { 1: 2, 2: 2 };
    this.gameOver = false;
    this.winner = null;
    this.winningCells = [];
    this.animations = [];
    this.flippingAnimations = [];
    this.hoverCell = { row: -1, col: -1 };
    this.aiThinking = false;
    this.consecutivePasses = 0;
    this.moveHistory = [];
    this.mustPass = false;

    this.calculateValidMoves();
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

    // Mouse/touch hover
    const mouse = this.gameEngine.input.mouse;
    if (mouse.x !== undefined) {
      const relX = mouse.x - this.boardOffsetX;
      const relY = mouse.y - this.boardOffsetY;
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

    // Place disc
    if ((input.wasPressed('action1') || input.wasPressed('action2') || input.wasPressed('down')) &&
        this.hoverCell.row >= 0 && this.hoverCell.col >= 0) {
      this.placeDisc(this.hoverCell.row, this.hoverCell.col);
    }

    // Pass turn
    if (input.wasPressed('action2') && this.mustPass && this.currentPlayer === 1) {
      this.passTurn();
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
            this.placeDisc(move.row, move.col);
          } else if (this.mustPass) {
            this.passTurn();
          }
        }
        this.aiThinking = false;
      }, 500 + Math.random() * 500);
    }
  }

  calculateValidMoves() {
    this.validMoves = [];
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (this.board[row][col] === 0) {
          const flips = this.getFlips(row, col, this.currentPlayer);
          if (flips.length > 0) {
            this.validMoves.push({ row, col, flips });
          }
        }
      }
    }
    this.mustPass = this.validMoves.length === 0;
  }

  getFlips(row, col, player) {
    if (this.board[row][col] !== 0) {return [];}

    const opponent = player === 1 ? 2 : 1;
    const flips = [];
    const directions = [
      [-1, -1], [-1, 0], [-1, 1],
      [0, -1],          [0, 1],
      [1, -1],  [1, 0], [1, 1]
    ];

    for (const [dr, dc] of directions) {
      const lineFlips = [];
      let r = row + dr;
      let c = col + dc;

      // Look for opponent pieces
      while (r >= 0 && r < this.size && c >= 0 && c < this.size && this.board[r][c] === opponent) {
        lineFlips.push([r, c]);
        r += dr;
        c += dc;
      }

      // If we found a player piece at the end, these flips are valid
      if (r >= 0 && r < this.size && c >= 0 && c < this.size && this.board[r][c] === player && lineFlips.length > 0) {
        flips.push(...lineFlips);
      }
    }

    return flips;
  }

  placeDisc(row, col) {
    if (this.gameOver || this.board[row][col] !== 0) {return false;}

    const flips = this.getFlips(row, col, this.currentPlayer);
    if (flips.length === 0) {return false;}

    // Store move for undo/history
    this.moveHistory.push({
      row,
      col,
      player: this.currentPlayer,
      flips: [...flips],
      prevScores: { ...this.scores }
    });

    // Start flip animations
    for (const [fr, fc] of flips) {
      this.flippingAnimations.push({
        row: fr,
        col: fc,
        fromPlayer: this.currentPlayer === 1 ? 2 : 1,
        toPlayer: this.currentPlayer,
        progress: 0,
        rotation: 0
      });
    }

    // Place the new disc with animation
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
    // Update place animations
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];

      if (anim.type === 'place') {
        anim.progress += dt / 200;
        anim.scale = Math.min(1, anim.progress * 2);

        if (anim.progress >= 1) {
          // Actually place the disc and flip pieces
          this.board[anim.row][anim.col] = anim.player;

          // Apply flips
          const flips = this.getFlips(anim.row, anim.col, anim.player);
          for (const [fr, fc] of flips) {
            this.board[fr][fc] = anim.player;
          }

          this.updateScores();
          this.animations.splice(i, 1);

          // Check for game end
          this.checkGameEnd();

          if (!this.gameOver) {
            this.switchPlayer();
          }
        }
      }
    }

    // Update flip animations
    for (let i = this.flippingAnimations.length - 1; i >= 0; i--) {
      const anim = this.flippingAnimations[i];
      anim.progress += dt / 400; // 400ms flip animation
      anim.rotation = anim.progress * Math.PI; // 180 degree rotation

      if (anim.progress >= 1) {
        this.flippingAnimations.splice(i, 1);
      }
    }
  }

  switchPlayer() {
    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
    this.calculateValidMoves();

    if (this.mustPass) {
      this.consecutivePasses++;
      this.gameEngine.audio.playSfx('pass');

      if (this.consecutivePasses >= 2) {
        this.checkGameEnd();
        return;
      }

      // Switch again (pass)
      this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
      this.calculateValidMoves();
      this.consecutivePasses = 0;
    } else {
      this.consecutivePasses = 0;
      this.gameEngine.audio.playSfx('turn');
    }
  }

  passTurn() {
    if (!this.mustPass) {return;}

    this.consecutivePasses++;
    this.gameEngine.audio.playSfx('pass');

    if (this.consecutivePasses >= 2) {
      this.checkGameEnd();
      return;
    }

    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
    this.calculateValidMoves();
    this.consecutivePasses = 0;
  }

  updateScores() {
    let black = 0, white = 0;
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (this.board[row][col] === 1) {black++;}
        else if (this.board[row][col] === 2) {white++;}
      }
    }
    this.scores[1] = black;
    this.scores[2] = white;
  }

  checkGameEnd() {
    const emptyCells = this.board.flat().filter(c => c === 0).length;
    if (emptyCells === 0 || this.consecutivePasses >= 2) {
      this.gameOver = true;
      if (this.scores[1] > this.scores[2]) {
        this.winner = 1;
      } else if (this.scores[2] > this.scores[1]) {
        this.winner = 2;
      } else {
        this.winner = 0; // Draw
      }
      this.gameEngine.audio.playSfx(this.winner === 0 ? 'draw' : 'win');
    }
  }

  getAIMove() {
    if (this.validMoves.length === 0) {return null;}

    switch (this.aiDifficulty) {
      case 'easy':
        return this.getEasyMove();
      case 'medium':
        return this.getMediumMove();
      case 'hard':
      case 'impossible':
        return this.getMinimaxMove(this.aiDifficulty === 'impossible' ? 5 : 4);
    }
  }

  getEasyMove() {
    // Random valid move
    return this.validMoves[Math.floor(Math.random() * this.validMoves.length)];
  }

  getMediumMove() {
    // Heuristic: prefer corners, avoid edges next to corners
    let bestMove = null;
    let bestScore = -Infinity;

    for (const move of this.validMoves) {
      let score = move.flips.length; // Base score on flips

      // Corner bonus
      if (this.isCorner(move.row, move.col)) {score += 100;}
      // Edge bonus
      else if (this.isEdge(move.row, move.col)) {score += 10;}
      // Avoid squares adjacent to corners (X-squares)
      else if (this.isXSquare(move.row, move.col)) {score -= 50;}
      // Avoid squares adjacent to edges (C-squares)
      else if (this.isCSquare(move.row, move.col)) {score -= 10;}

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return bestMove || this.validMoves[0];
  }

  getMinimaxMove(depth) {
    let bestMove = null;
    let bestScore = -Infinity;
    const alpha = -Infinity;
    const beta = Infinity;

    // Order moves: corners first, then edges, then by flip count
    const orderedMoves = [...this.validMoves].sort((a, b) => {
      const aCorner = this.isCorner(a.row, a.col) ? 1000 : 0;
      const bCorner = this.isCorner(b.row, b.col) ? 1000 : 0;
      const aEdge = this.isEdge(a.row, a.col) ? 100 : 0;
      const bEdge = this.isEdge(b.row, b.col) ? 100 : 0;
      return (bCorner + bEdge + b.flips.length) - (aCorner + aEdge + a.flips.length);
    });

    for (const move of orderedMoves) {
      // Make move
      this.makeMove(move.row, move.col, 2);
      const score = this.minimax(depth - 1, 1, alpha, beta, false);
      this.undoMove();

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return bestMove;
  }

  minimax(depth, player, alpha, beta, isMaximizing) {
    const validMoves = this.getValidMovesForPlayer(player);

    if (depth === 0 || validMoves.length === 0) {
      // Check if opponent has moves
      const opponentMoves = this.getValidMovesForPlayer(player === 1 ? 2 : 1);
      if (opponentMoves.length === 0) {
        return this.evaluateBoard();
      }
      // Pass
      const passScore = this.minimax(depth - 1, player === 1 ? 2 : 1, alpha, beta, !isMaximizing);
      return passScore;
    }

    if (isMaximizing) {
      let maxScore = -Infinity;
      for (const move of validMoves) {
        this.makeMove(move.row, move.col, player);
        const score = this.minimax(depth - 1, 1, alpha, beta, false);
        this.undoMove();

        maxScore = Math.max(maxScore, score);
        alpha = Math.max(alpha, score);
        if (beta <= alpha) {break;}
      }
      return maxScore;
    } else {
      let minScore = Infinity;
      for (const move of validMoves) {
        this.makeMove(move.row, move.col, player);
        const score = this.minimax(depth - 1, 2, alpha, beta, true);
        this.undoMove();

        minScore = Math.min(minScore, score);
        beta = Math.min(beta, score);
        if (beta <= alpha) {break;}
      }
      return minScore;
    }
  }

  getValidMovesForPlayer(player) {
    const moves = [];
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (this.board[row][col] === 0) {
          const flips = this.getFlips(row, col, player);
          if (flips.length > 0) {
            moves.push({ row, col, flips });
          }
        }
      }
    }
    return moves;
  }

  makeMove(row, col, player) {
    const flips = this.getFlips(row, col, player);
    this.moveHistory.push({
      row, col, player, flips: [...flips],
      prevScores: { ...this.scores }
    });
    this.board[row][col] = player;
    for (const [fr, fc] of flips) {
      this.board[fr][fc] = player;
    }
    this.updateScores();
  }

  undoMove() {
    if (this.moveHistory.length === 0) {return;}
    const move = this.moveHistory.pop();
    this.board[move.row][move.col] = 0;
    for (const [fr, fc] of move.flips) {
      this.board[fr][fc] = move.player === 1 ? 2 : 1;
    }
    this.scores = move.prevScores;
  }

  evaluateBoard() {
    let score = 0;
    const weights = [
      [100, -20, 10, 5, 5, 10, -20, 100],
      [-20, -50, -2, -2, -2, -2, -50, -20],
      [10, -2, -1, -1, -1, -1, -2, 10],
      [5, -2, -1, -1, -1, -1, -2, 5],
      [5, -2, -1, -1, -1, -1, -2, 5],
      [10, -2, -1, -1, -1, -1, -2, 10],
      [-20, -50, -2, -2, -2, -2, -50, -20],
      [100, -20, 10, 5, 5, 10, -20, 100]
    ];

    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (this.board[row][col] === 2) {score += weights[row][col];}
        else if (this.board[row][col] === 1) {score -= weights[row][col];}
      }
    }

    // Mobility bonus
    const myMoves = this.getValidMovesForPlayer(2).length;
    const oppMoves = this.getValidMovesForPlayer(1).length;
    score += (myMoves - oppMoves) * 5;

    // Parity bonus (even number of empty squares favours player to move)
    const empty = this.board.flat().filter(c => c === 0).length;
    if (empty % 2 === 0) {score += 10;}

    return score;
  }

  isCorner(row, col) {
    return (row === 0 || row === this.size - 1) && (col === 0 || col === this.size - 1);
  }

  isEdge(row, col) {
    return row === 0 || row === this.size - 1 || col === 0 || col === this.size - 1;
  }

  isXSquare(row, col) {
    // Squares diagonally adjacent to corners
    const corners = [[0,0], [0,7], [7,0], [7,7]];
    for (const [cr, cc] of corners) {
      if (Math.abs(row - cr) === 1 && Math.abs(col - cc) === 1) {return true;}
    }
    return false;
  }

  isCSquare(row, col) {
    // Squares orthogonally adjacent to corners
    const corners = [[0,0], [0,7], [7,0], [7,7]];
    for (const [cr, cc] of corners) {
      if ((Math.abs(row - cr) === 1 && col === cc) || (row === cr && Math.abs(col - cc) === 1)) {return true;}
    }
    return false;
  }

  render(renderer, _interpolation) {
    const ctx = renderer.ctx;
    const width = this.gameEngine.width;
    const height = this.gameEngine.height;

    renderer.clear(this.colors.bg);

    // Draw board background
    renderer.drawRect(
      this.boardOffsetX - 8,
      this.boardOffsetY - 8,
      this.size * this.cellSize + 16,
      this.size * this.cellSize + 16,
      this.colors.board, 4
    );

    // Draw grid lines
    ctx.strokeStyle = this.colors.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= this.size; i++) {
      // Vertical
      const x = this.boardOffsetX + i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(x, this.boardOffsetY);
      ctx.lineTo(x, this.boardOffsetY + this.size * this.cellSize);
      ctx.stroke();

      // Horizontal
      const y = this.boardOffsetY + i * this.cellSize;
      ctx.beginPath();
      ctx.moveTo(this.boardOffsetX, y);
      ctx.lineTo(this.boardOffsetX + this.size * this.cellSize, y);
      ctx.stroke();
    }

    // Draw valid move hints
    if (this.showValidMoves && !this.gameOver && this.currentPlayer === 1) {
      for (const move of this.validMoves) {
        const x = this.boardOffsetX + move.col * this.cellSize + this.cellSize / 2;
        const y = this.boardOffsetY + move.row * this.cellSize + this.cellSize / 2;
        const pulse = 0.3 + Math.sin(performance.now() / 300) * 0.2;

        ctx.globalAlpha = pulse;
        ctx.fillStyle = this.colors.validMove;
        ctx.beginPath();
        ctx.arc(x, y, this.cellSize * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // Draw hover preview
    if (this.hoverCell.row >= 0 && this.hoverCell.col >= 0 &&
        this.board[this.hoverCell.row][this.hoverCell.col] === 0 &&
        !this.gameOver && this.currentPlayer === 1) {
      const isValid = this.validMoves.some(m => m.row === this.hoverCell.row && m.col === this.hoverCell.col);
      if (isValid) {
        ctx.globalAlpha = 0.4;
        this.drawDisc(renderer, this.hoverCell.row, this.hoverCell.col, 1);
        ctx.globalAlpha = 1;
      }
    }

    // Draw discs
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (this.board[row][col] !== 0) {
          // Check if this disc is currently flipping
          const flippingAnim = this.flippingAnimations.find(a => a.row === row && a.col === col);
          if (flippingAnim) {
            this.drawFlippingDisc(row, col, flippingAnim);
          } else {
            this.drawDisc(renderer, row, col, this.board[row][col]);
          }
        }
      }
    }

    // Draw place animation (new disc)
    for (const anim of this.animations) {
      if (anim.type === 'place' && anim.progress < 1) {
        const x = this.boardOffsetX + anim.col * this.cellSize + this.cellSize / 2;
        const y = this.boardOffsetY + anim.row * this.cellSize + this.cellSize / 2;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(anim.scale, anim.scale);
        this.drawDisc(renderer, 0, 0, anim.player, true);
        ctx.restore();
      }
    }

    // Draw AI thinking indicator
    if (this.aiThinking) {
      renderer.drawText('CPU Thinking...', width / 2, this.boardOffsetY - 25, {
        font: '14px "JetBrains Mono"', color: '#888', align: 'center'
      });
    }

    // Draw scores
    const scoreY = this.boardOffsetY + this.size * this.cellSize + 40;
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
      renderer.drawText(`${playerName}'S TURN`, width / 2, this.boardOffsetY - 25, {
        font: '16px "Press Start 2P"', color: playerColor, align: 'center'
      });

      if (this.mustPass && this.currentPlayer === 1) {
        renderer.drawText('NO VALID MOVES - PRESS ACTION TO PASS', width / 2, this.boardOffsetY - 5, {
          font: '10px "JetBrains Mono"', color: '#ffb800', align: 'center'
        });
      }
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
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.85)');
      if (this.winner === 0) {
        renderer.drawText('DRAW!', width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: this.colors.gold, align: 'center'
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
      renderer.drawText('Press ACTION to play again', width / 2, height / 2 + 60, {
        font: '12px "JetBrains Mono"', color: '#888', align: 'center'
      });
    }

    // Controls hint
    if (!this.gameOver && !this.paused) {
      renderer.drawText('ARROWS to move, ACTION to place', width / 2, height - 20, {
        font: '11px "JetBrains Mono"', color: '#666', align: 'center'
      });
    }
  }

  drawDisc(renderer, row, col, player, centerOrigin = false) {
    const ctx = renderer.ctx;
    const radius = this.cellSize * 0.38;
    const x = centerOrigin ? 0 : this.boardOffsetX + col * this.cellSize + this.cellSize / 2;
    const y = centerOrigin ? 0 : this.boardOffsetY + row * this.cellSize + this.cellSize / 2;

    const color = player === 1 ? this.colors.player1 : this.colors.player2;
    const glowColor = player === 1 ? this.colors.player1Glow : this.colors.player2Glow;

    // Shadow/glow
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 8;

    // Disc gradient
    const gradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
    if (player === 1) {
      gradient.addColorStop(0, '#444');
      gradient.addColorStop(0.5, '#222');
      gradient.addColorStop(1, '#000');
    } else {
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(0.5, '#ddd');
      gradient.addColorStop(1, '#aaa');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Rim
    ctx.strokeStyle = player === 1 ? '#333' : '#ccc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  drawFlippingDisc(renderer, row, col, anim) {
    const ctx = renderer.ctx;
    const radius = this.cellSize * 0.38;
    const x = this.boardOffsetX + col * this.cellSize + this.cellSize / 2;
    const y = this.boardOffsetY + row * this.cellSize + this.cellSize / 2;

    const fromColor = anim.fromPlayer === 1 ? this.colors.player1 : this.colors.player2;
    const toColor = anim.toPlayer === 1 ? this.colors.player1 : this.colors.player2;
    const fromGlow = anim.fromPlayer === 1 ? this.colors.player1Glow : this.colors.player2Glow;
    const toGlow = anim.toPlayer === 1 ? this.colors.player1Glow : this.colors.player2Glow;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(anim.rotation);
    ctx.scale(Math.cos(anim.rotation), 1); // Flip effect

    // Interpolate color during flip
    const t = anim.progress;
    const isFirstHalf = anim.rotation < Math.PI / 2;
    const displayColor = isFirstHalf ? fromColor : toColor;
    const displayGlow = isFirstHalf ? fromGlow : toGlow;

    ctx.shadowColor = displayGlow;
    ctx.shadowBlur = 8;

    const gradient = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius);
    if (displayColor === this.colors.player1) {
      gradient.addColorStop(0, '#444');
      gradient.addColorStop(0.5, '#222');
      gradient.addColorStop(1, '#000');
    } else {
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(0.5, '#ddd');
      gradient.addColorStop(1, '#aaa');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = displayColor === this.colors.player1 ? '#333' : '#ccc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.restore();
  }

  onData(data) {
    this.data = { ...this.data, ...data };
    if (data.aiDifficulty) {this.aiDifficulty = data.aiDifficulty;}
    if (data.singlePlayer !== undefined) {this.isSinglePlayer = data.singlePlayer;}
  }

  destroy() {
    this.active = false;
    this.gameEngine.audio.stopMusic();
  }
}