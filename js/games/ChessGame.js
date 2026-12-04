/**
 * Chess Game - Classic 8x8 strategy game
 */

export class ChessGame {
  constructor(gameEngine, data = {}) {
    this.gameEngine = gameEngine;
    this.data = data;
    this.active = false;

    // Board settings
    this.size = 8;
    this.cellSize = 0;

    // Game state
    this.board = [];
    this.currentPlayer = 1; // 1 = white, 2 = black
    this.scores = { 1: 0, 2: 0 };
    this.gameOver = false;
    this.paused = false;
    this.winner = null;
    this.winningCells = [];
    this.isSinglePlayer = data.singlePlayer !== false;
    this.aiDifficulty = data.aiDifficulty || 'medium';
    this.aiThinking = false;
    this.animations = [];

    // Chess specific
    this.selectedCell = { row: -1, col: -1 };
    this.validMoves = [];
    this.moveHistory = [];
    this.capturedPieces = { 1: [], 2: [] };
    this.enPassantTarget = null;
    this.castlingRights = { 1: { k: true, q: true }, 2: { k: true, q: true } };
    this.kingPositions = { 1: { row: 7, col: 4 }, 2: { row: 0, col: 4 } };
    this.inCheck = { 1: false, 2: false };
    this.checkmate = false;
    this.stalemate = false;
    this.promotionPending = null;

    // Piece types
    this.PIECES = {
      EMPTY: 0,
      PAWN: 1,
      KNIGHT: 2,
      BISHOP: 3,
      ROOK: 4,
      QUEEN: 5,
      KING: 6
    };

    // Piece values for AI evaluation
    this.PIECE_VALUES = {
      [this.PIECES.PAWN]: 100,
      [this.PIECES.KNIGHT]: 320,
      [this.PIECES.BISHOP]: 330,
      [this.PIECES.ROOK]: 500,
      [this.PIECES.QUEEN]: 900,
      [this.PIECES.KING]: 20000
    };

    // Visual
    this.colors = {
      player1: '#ffffff',    // White pieces
      player2: '#333333',    // Black pieces
      player1Outline: '#cccccc',
      player2Outline: '#555555',
      lightSquare: '#f0d9b5',
      darkSquare: '#b58863',
      highlight: 'rgba(255,255,0,0.4)',
      validMove: 'rgba(0,255,0,0.3)',
      check: 'rgba(255,0,0,0.5)',
      lastMove: 'rgba(255,255,0,0.3)',
      board: '#8b7355',
      bg: '#2a2a2a',
      text: '#fff',
      panelBg: 'rgba(0,0,0,0.7)'
    };

    this.hoverCell = { row: -1, col: -1 };
    this.lastMove = null;
    this.flipBoard = false;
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
    this.moveHistory = [];
    this.capturedPieces = { 1: [], 2: [] };
    this.castlingRights = { 1: { k: true, q: true }, 2: { k: true, q: true } };
    this.kingPositions = { 1: { row: 7, col: 4 }, 2: { row: 0, col: 4 } };
    this.inCheck = { 1: false, 2: false };
    this.checkmate = false;
    this.stalemate = false;
    this.enPassantTarget = null;
    this.lastMove = null;
    this.promotionPending = null;
    this.animations = [];
    this.setupBoard();
    this.updateCheckStatus();
    this.gameEngine.audio.playMusic('chess');
  }

  reset() {
    this.setupBoard();
    this.currentPlayer = 1;
    this.gameOver = false;
    this.winner = null;
    this.winningCells = [];
    this.moveHistory = [];
    this.capturedPieces = { 1: [], 2: [] };
    this.castlingRights = { 1: { k: true, q: true }, 2: { k: true, q: true } };
    this.kingPositions = { 1: { row: 7, col: 4 }, 2: { row: 0, col: 4 } };
    this.inCheck = { 1: false, 2: false };
    this.checkmate = false;
    this.stalemate = false;
    this.enPassantTarget = null;
    this.lastMove = null;
    this.promotionPending = null;
    this.selectedCell = { row: -1, col: -1 };
    this.validMoves = [];
    this.animations = [];
    this.hoverCell = { row: -1, col: -1 };
  }

  setupBoard() {
    this.board = Array(this.size).fill(null).map(() => Array(this.size).fill(0));

    // Place pieces - black pieces (player 2) at top (rows 0-1)
    // Row 0: back rank
    const backRank = [this.PIECES.ROOK, this.PIECES.KNIGHT, this.PIECES.BISHOP, this.PIECES.QUEEN,
                      this.PIECES.KING, this.PIECES.BISHOP, this.PIECES.KNIGHT, this.PIECES.ROOK];
    for (let c = 0; c < this.size; c++) {
      this.board[0][c] = -(backRank[c]); // Negative for black
      this.board[1][c] = -this.PIECES.PAWN;
      this.board[6][c] = this.PIECES.PAWN; // White pawns
      this.board[7][c] = backRank[c]; // White back rank
    }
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

    // Select/move piece
    if (input.wasPressed('action1') || input.wasPressed('action2')) {
      if (this.hoverCell.row >= 0 && this.hoverCell.col >= 0) {
        this.handleCellClick(this.hoverCell.row, this.hoverCell.col);
      }
    }

    // Undo move (backspace or menu)
    if (input.wasPressed('menu') && this.moveHistory.length > 0 && !this.gameOver) {
      this.undoMove();
    }

    if (input.wasPressed('pause')) {
      this.paused = !this.paused;
      this.gameEngine.audio.playSfx(this.paused ? 'pause' : 'unpause');
    }

    // Flip board (F key or similar - using action2 + direction for now)
    if (input.wasPressed('action2') && input.isPressed('up')) {
      this.flipBoard = !this.flipBoard;
    }
  }

  handleCellClick(row, col) {
    if (this.gameOver || this.promotionPending) {return;}

    // Adjust for board flip
    const actualRow = this.flipBoard ? 7 - row : row;
    const actualCol = this.flipBoard ? 7 - col : col;

    const piece = this.board[actualRow][actualCol];
    const pieceColor = piece > 0 ? 1 : piece < 0 ? 2 : 0;

    if (this.selectedCell.row === -1) {
      // No piece selected - try to select
      if (piece !== 0 && pieceColor === this.currentPlayer) {
        this.selectedCell = { row: actualRow, col: actualCol };
        this.validMoves = this.getValidMoves(actualRow, actualCol);
        this.gameEngine.audio.playSfx('select');
      }
    } else {
      // Piece already selected
      if (this.selectedCell.row === actualRow && this.selectedCell.col === actualCol) {
        // Deselect
        this.selectedCell = { row: -1, col: -1 };
        this.validMoves = [];
      } else if (piece !== 0 && pieceColor === this.currentPlayer) {
        // Select different piece
        this.selectedCell = { row: actualRow, col: actualCol };
        this.validMoves = this.getValidMoves(actualRow, actualCol);
        this.gameEngine.audio.playSfx('select');
      } else {
        // Try to move
        const move = this.validMoves.find(m => m.row === actualRow && m.col === actualCol);
        if (move) {
          this.makeMove(this.selectedCell.row, this.selectedCell.col, actualRow, actualCol, move);
        }
        this.selectedCell = { row: -1, col: -1 };
        this.validMoves = [];
      }
    }
  }

  makeMove(fromRow, fromCol, toRow, toCol, moveInfo = {}) {
    const piece = this.board[fromRow][fromCol];
    const capturedPiece = this.board[toRow][toCol];

    // Create move record
    const move = {
      from: { row: fromRow, col: fromCol },
      to: { row: toRow, col: toCol },
      piece: piece,
      captured: capturedPiece,
      promotion: moveInfo.promotion,
      castling: moveInfo.castling,
      enPassant: moveInfo.enPassant,
      prevCastlingRights: JSON.parse(JSON.stringify(this.castlingRights)),
      prevEnPassantTarget: this.enPassantTarget,
      prevKingPositions: JSON.parse(JSON.stringify(this.kingPositions))
    };

    // Handle special moves
    if (moveInfo.castling) {
      // Move rook
      if (toCol === 6) { // Kingside
        this.board[fromRow][5] = this.board[fromRow][7];
        this.board[fromRow][7] = 0;
      } else if (toCol === 2) { // Queenside
        this.board[fromRow][3] = this.board[fromRow][0];
        this.board[fromRow][0] = 0;
      }
    }

    if (moveInfo.enPassant) {
      const capturedRow = this.currentPlayer === 1 ? toRow + 1 : toRow - 1;
      this.board[capturedRow][toCol] = 0;
    }

    // Move piece
    this.board[toRow][toCol] = piece;
    this.board[fromRow][fromCol] = 0;

    // Handle promotion
    if (moveInfo.promotion) {
      this.board[toRow][toCol] = moveInfo.promotion * (this.currentPlayer === 1 ? 1 : -1);
    }

    // Update king position
    if (Math.abs(piece) === this.PIECES.KING) {
      this.kingPositions[this.currentPlayer] = { row: toRow, col: toCol };
    }

    // Update castling rights
    if (Math.abs(piece) === this.PIECES.KING) {
      this.castlingRights[this.currentPlayer].k = false;
      this.castlingRights[this.currentPlayer].q = false;
    } else if (Math.abs(piece) === this.PIECES.ROOK) {
      if (fromRow === 7 && fromCol === 0) {this.castlingRights[1].q = false;}
      if (fromRow === 7 && fromCol === 7) {this.castlingRights[1].k = false;}
      if (fromRow === 0 && fromCol === 0) {this.castlingRights[2].q = false;}
      if (fromRow === 0 && fromCol === 7) {this.castlingRights[2].k = false;}
    }

    // Check if rook captured
    if (capturedPiece !== 0 && Math.abs(capturedPiece) === this.PIECES.ROOK) {
      if (toRow === 7 && toCol === 0) {this.castlingRights[1].q = false;}
      if (toRow === 7 && toCol === 7) {this.castlingRights[1].k = false;}
      if (toRow === 0 && toCol === 0) {this.castlingRights[2].q = false;}
      if (toRow === 0 && toCol === 7) {this.castlingRights[2].k = false;}
    }

    // Set en passant target
    this.enPassantTarget = null;
    if (Math.abs(piece) === this.PIECES.PAWN && Math.abs(toRow - fromRow) === 2) {
      this.enPassantTarget = {
        row: (fromRow + toRow) / 2,
        col: fromCol,
        player: this.currentPlayer
      };
    }

    // Add to history
    this.moveHistory.push(move);

    // Handle captured piece
    if (capturedPiece !== 0) {
      this.capturedPieces[this.currentPlayer].push(Math.abs(capturedPiece));
      this.createCaptureParticles(toRow, toCol);
      this.gameEngine.audio.playSfx('capture');
    } else {
      this.gameEngine.audio.playSfx('move');
    }

    // Animation
    this.animations.push({
      type: 'move',
      fromRow, fromCol, toRow, toCol,
      piece,
      progress: 0
    });

    // Switch player
    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
    this.lastMove = { from: { row: fromRow, col: fromCol }, to: { row: toRow, col: toCol } };

    // Check for check/checkmate/stalemate
    this.updateCheckStatus();

    if (this.checkmate) {
      this.gameOver = true;
      this.winner = this.currentPlayer === 1 ? 2 : 1;
      this.scores[this.winner]++;
      this.winningCells = this.getCheckmateCells();
      this.gameEngine.audio.playSfx('win');
    } else if (this.stalemate) {
      this.gameOver = true;
      this.winner = 0; // Draw
      this.gameEngine.audio.playSfx('draw');
    } else if (this.inCheck[this.currentPlayer]) {
      this.gameEngine.audio.playSfx('check');
    }
  }

  undoMove() {
    if (this.moveHistory.length === 0) {return;}

    // In single player, undo two moves (player + AI)
    const undoCount = this.isSinglePlayer ? 2 : 1;

    for (let i = 0; i < undoCount && this.moveHistory.length > 0; i++) {
      const move = this.moveHistory.pop();

      // Restore piece
      this.board[move.from.row][move.from.col] = move.piece;
      this.board[move.to.row][move.to.col] = move.captured;

      // Handle special moves
      if (move.castling) {
        if (move.to.col === 6) { // Kingside
          this.board[move.from.row][7] = this.board[move.from.row][5];
          this.board[move.from.row][5] = 0;
        } else if (move.to.col === 2) { // Queenside
          this.board[move.from.row][0] = this.board[move.from.row][3];
          this.board[move.from.row][3] = 0;
        }
      }

      if (move.enPassant) {
        const capturedRow = move.piece > 0 ? move.to.row + 1 : move.to.row - 1;
        this.board[capturedRow][move.to.col] = move.piece > 0 ? -this.PIECES.PAWN : this.PIECES.PAWN;
      }

      if (move.promotion) {
        this.board[move.from.row][move.from.col] = move.piece > 0 ? this.PIECES.PAWN : -this.PIECES.PAWN;
      }

      // Restore state
      this.castlingRights = move.prevCastlingRights;
      this.enPassantTarget = move.prevEnPassantTarget;
      this.kingPositions = move.prevKingPositions;

      // Remove from captured
      if (move.captured !== 0) {
        const idx = this.capturedPieces[this.currentPlayer === 1 ? 2 : 1].lastIndexOf(Math.abs(move.captured));
        if (idx !== -1) {
          this.capturedPieces[this.currentPlayer === 1 ? 2 : 1].splice(idx, 1);
        }
      }
    }

    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
    this.checkmate = false;
    this.stalemate = false;
    this.updateCheckStatus();
    this.gameEngine.audio.playSfx('undo');
  }

  getValidMoves(row, col) {
    const piece = this.board[row][col];
    if (piece === 0) {return [];}

    const player = piece > 0 ? 1 : 2;
    const pieceType = Math.abs(piece);
    const moves = [];

    const directions = {
      [this.PIECES.PAWN]: this.getPawnMoves.bind(this),
      [this.PIECES.KNIGHT]: this.getKnightMoves.bind(this),
      [this.PIECES.BISHOP]: this.getBishopMoves.bind(this),
      [this.PIECES.ROOK]: this.getRookMoves.bind(this),
      [this.PIECES.QUEEN]: this.getQueenMoves.bind(this),
      [this.PIECES.KING]: this.getKingMoves.bind(this)
    };

    const pieceMoves = directions[pieceType](row, col, player);

    // Filter out moves that leave king in check
    for (const move of pieceMoves) {
      if (!this.wouldBeInCheck(row, col, move.row, move.col, player)) {
        moves.push(move);
      }
    }

    return moves;
  }

  getPawnMoves(row, col, player) {
    const moves = [];
    const dir = player === 1 ? -1 : 1;
    const startRow = player === 1 ? 6 : 1;
    const promotionRow = player === 1 ? 0 : 7;

    // Forward move
    if (this.isInBounds(row + dir, col) && this.board[row + dir][col] === 0) {
      if (row + dir === promotionRow) {
        // Promotion moves
        [this.PIECES.QUEEN, this.PIECES.ROOK, this.PIECES.BISHOP, this.PIECES.KNIGHT].forEach(p => {
          moves.push({ row: row + dir, col, promotion: p });
        });
      } else {
        moves.push({ row: row + dir, col });

        // Double move from start
        if (row === startRow && this.board[row + 2 * dir][col] === 0) {
          moves.push({ row: row + 2 * dir, col });
        }
      }
    }

    // Captures
    for (const dc of [-1, 1]) {
      const newCol = col + dc;
      const newRow = row + dir;

      if (this.isInBounds(newRow, newCol)) {
        const target = this.board[newRow][newCol];
        const targetPlayer = target > 0 ? 1 : target < 0 ? 2 : 0;

        if (targetPlayer !== 0 && targetPlayer !== player) {
          if (newRow === promotionRow) {
            [this.PIECES.QUEEN, this.PIECES.ROOK, this.PIECES.BISHOP, this.PIECES.KNIGHT].forEach(p => {
              moves.push({ row: newRow, col: newCol, promotion: p });
            });
          } else {
            moves.push({ row: newRow, col: newCol });
          }
        }

        // En passant
        if (this.enPassantTarget &&
            this.enPassantTarget.row === newRow &&
            this.enPassantTarget.col === newCol &&
            this.enPassantTarget.player !== player) {
          moves.push({ row: newRow, col: newCol, enPassant: true });
        }
      }
    }

    return moves;
  }

  getKnightMoves(row, col, player) {
    const moves = [];
    const offsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];

    for (const [dr, dc] of offsets) {
      const newRow = row + dr;
      const newCol = col + dc;
      if (this.isInBounds(newRow, newCol)) {
        const target = this.board[newRow][newCol];
        const targetPlayer = target > 0 ? 1 : target < 0 ? 2 : 0;
        if (targetPlayer !== player) {
          moves.push({ row: newRow, col: newCol });
        }
      }
    }
    return moves;
  }

  getBishopMoves(row, col, player) {
    return this.getSlidingMoves(row, col, player, [[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  }

  getRookMoves(row, col, player) {
    return this.getSlidingMoves(row, col, player, [[0, 1], [0, -1], [1, 0], [-1, 0]]);
  }

  getQueenMoves(row, col, player) {
    return this.getSlidingMoves(row, col, player, [
      [0, 1], [0, -1], [1, 0], [-1, 0],
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ]);
  }

  getSlidingMoves(row, col, player, directions) {
    const moves = [];
    for (const [dr, dc] of directions) {
      for (let i = 1; i < 8; i++) {
        const newRow = row + dr * i;
        const newCol = col + dc * i;
        if (!this.isInBounds(newRow, newCol)) {break;}

        const target = this.board[newRow][newCol];
        const targetPlayer = target > 0 ? 1 : target < 0 ? 2 : 0;

        if (targetPlayer === 0) {
          moves.push({ row: newRow, col: newCol });
        } else if (targetPlayer !== player) {
          moves.push({ row: newRow, col: newCol });
          break;
        } else {
          break;
        }
      }
    }
    return moves;
  }

  getKingMoves(row, col, player) {
    const moves = [];
    const directions = [
      [0, 1], [0, -1], [1, 0], [-1, 0],
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ];

    for (const [dr, dc] of directions) {
      const newRow = row + dr;
      const newCol = col + dc;
      if (this.isInBounds(newRow, newCol)) {
        const target = this.board[newRow][newCol];
        const targetPlayer = target > 0 ? 1 : target < 0 ? 2 : 0;
        if (targetPlayer !== player) {
          // Check if moving into check
          if (!this.isSquareAttacked(newRow, newCol, player === 1 ? 2 : 1)) {
            moves.push({ row: newRow, col: newCol });
          }
        }
      }
    }

    // Castling
    if (!this.inCheck[player] && this.castlingRights[player].k) {
      // Kingside
      if (this.board[row][5] === 0 && this.board[row][6] === 0 &&
          !this.isSquareAttacked(row, 5, player === 1 ? 2 : 1) &&
          !this.isSquareAttacked(row, 6, player === 1 ? 2 : 1)) {
        moves.push({ row, col: 6, castling: true });
      }
    }
    if (!this.inCheck[player] && this.castlingRights[player].q) {
      // Queenside
      if (this.board[row][1] === 0 && this.board[row][2] === 0 && this.board[row][3] === 0 &&
          !this.isSquareAttacked(row, 2, player === 1 ? 2 : 1) &&
          !this.isSquareAttacked(row, 3, player === 1 ? 2 : 1)) {
        moves.push({ row, col: 2, castling: true });
      }
    }

    return moves;
  }

  isInBounds(row, col) {
    return row >= 0 && row < this.size && col >= 0 && col < this.size;
  }

  wouldBeInCheck(fromRow, fromCol, toRow, toCol, player) {
    // Simulate move
    const piece = this.board[fromRow][fromCol];
    const captured = this.board[toRow][toCol];
    this.board[toRow][toCol] = piece;
    this.board[fromRow][fromCol] = 0;

    // Update king pos temporarily
    let oldKingPos = null;
    if (Math.abs(piece) === this.PIECES.KING) {
      oldKingPos = this.kingPositions[player];
      this.kingPositions[player] = { row: toRow, col: toCol };
    }

    const inCheck = this.isKingInCheck(player);

    // Restore
    this.board[fromRow][fromCol] = piece;
    this.board[toRow][toCol] = captured;
    if (oldKingPos) {
      this.kingPositions[player] = oldKingPos;
    }

    return inCheck;
  }

  isKingInCheck(player) {
    const kingPos = this.kingPositions[player];
    return this.isSquareAttacked(kingPos.row, kingPos.col, player === 1 ? 2 : 1);
  }

  isSquareAttacked(row, col, byPlayer) {
    // Check pawn attacks
    const pawnDir = byPlayer === 1 ? -1 : 1;
    for (const dc of [-1, 1]) {
      const r = row - pawnDir;
      const c = col + dc;
      if (this.isInBounds(r, c)) {
        const piece = this.board[r][c];
        if (piece !== 0 && Math.abs(piece) === this.PIECES.PAWN && (piece > 0) === (byPlayer === 1)) {
          return true;
        }
      }
    }

    // Check knight attacks
    const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of knightOffsets) {
      const r = row + dr;
      const c = col + dc;
      if (this.isInBounds(r, c)) {
        const piece = this.board[r][c];
        if (piece !== 0 && Math.abs(piece) === this.PIECES.KNIGHT && (piece > 0) === (byPlayer === 1)) {
          return true;
        }
      }
    }

    // Check sliding pieces (bishop, rook, queen)
    const slidingDirs = {
      bishop: [[1,1],[1,-1],[-1,1],[-1,-1]],
      rook: [[0,1],[0,-1],[1,0],[-1,0]],
      queen: [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]
    };

    for (const [pieceType, dirs] of Object.entries(slidingDirs)) {
      for (const [dr, dc] of dirs) {
        for (let i = 1; i < 8; i++) {
          const r = row + dr * i;
          const c = col + dc * i;
          if (!this.isInBounds(r, c)) {break;}

          const piece = this.board[r][c];
          if (piece === 0) {continue;}

          const piecePlayer = piece > 0 ? 1 : 2;
          const absPiece = Math.abs(piece);

          if (piecePlayer === byPlayer) {
            if ((pieceType === 'bishop' && absPiece === this.PIECES.BISHOP) ||
                (pieceType === 'rook' && absPiece === this.PIECES.ROOK) ||
                (pieceType === 'queen' && absPiece === this.PIECES.QUEEN) ||
                absPiece === this.PIECES.QUEEN) {
              return true;
            }
          }
          break;
        }
      }
    }

    // Check king attacks
    const kingDirs = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
    for (const [dr, dc] of kingDirs) {
      const r = row + dr;
      const c = col + dc;
      if (this.isInBounds(r, c)) {
        const piece = this.board[r][c];
        if (piece !== 0 && Math.abs(piece) === this.PIECES.KING && (piece > 0) === (byPlayer === 1)) {
          return true;
        }
      }
    }

    return false;
  }

  updateCheckStatus() {
    this.inCheck[1] = this.isKingInCheck(1);
    this.inCheck[2] = this.isKingInCheck(2);

    // Check for checkmate/stalemate
    let hasLegalMove = false;
    for (let r = 0; r < this.size && !hasLegalMove; r++) {
      for (let c = 0; c < this.size && !hasLegalMove; c++) {
        const piece = this.board[r][c];
        if (piece !== 0 && ((piece > 0) === (this.currentPlayer === 1))) {
          const moves = this.getValidMoves(r, c);
          if (moves.length > 0) {hasLegalMove = true;}
        }
      }
    }

    if (!hasLegalMove) {
      if (this.inCheck[this.currentPlayer]) {
        this.checkmate = true;
      } else {
        this.stalemate = true;
      }
    }
  }

  getCheckmateCells() {
    const kingPos = this.kingPositions[this.currentPlayer];
    return [[kingPos.row, kingPos.col]];
  }

  updateAI(dt) {
    if (this.isSinglePlayer && this.currentPlayer === 2 && !this.gameOver && !this.aiThinking && !this.promotionPending) {
      this.aiThinking = true;

      setTimeout(() => {
        if (this.active && this.currentPlayer === 2 && !this.gameOver) {
          const move = this.getAIMove();
          if (move) {
            this.makeMove(move.fromRow, move.fromCol, move.toRow, move.toCol, move);
          }
        }
        this.aiThinking = false;
      }, 500 + Math.random() * 500);
    }
  }

  getAIMove() {
    let bestMove = null;
    let bestScore = -Infinity;

    const validMoves = this.getAllValidMoves(2);

    if (validMoves.length === 0) {return null;}

    // Quick evaluation for each move
    for (const move of validMoves) {
      let score = this.evaluateMove(move);

      // Add some randomness for variety on lower difficulties
      if (this.aiDifficulty === 'easy') {
        score += (Math.random() - 0.5) * 200;
      } else if (this.aiDifficulty === 'medium') {
        score += (Math.random() - 0.5) * 50;
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    // For hard/impossible, use minimax
    if (this.aiDifficulty === 'hard' || this.aiDifficulty === 'impossible') {
      const depth = this.aiDifficulty === 'impossible' ? 3 : 2;
      const result = this.minimax(depth, 2, -Infinity, Infinity, true);
      if (result.move) {return result.move;}
    }

    return bestMove;
  }

  getAllValidMoves(player) {
    const moves = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const piece = this.board[r][c];
        if (piece !== 0 && ((piece > 0) === (player === 1))) {
          const pieceMoves = this.getValidMoves(r, c);
          for (const m of pieceMoves) {
            moves.push({ fromRow: r, fromCol: c, ...m });
          }
        }
      }
    }
    return moves;
  }

  evaluateMove(move) {
    let score = 0;
    const piece = this.board[move.fromRow][move.fromCol];

    // Capture value
    if (move.captured !== 0) {
      score += this.PIECE_VALUES[Math.abs(move.captured)] * 10;
    }

    // Promotion
    if (move.promotion) {
      score += this.PIECE_VALUES[move.promotion] * 5;
    }

    // Center control
    const centerDist = Math.abs(move.toRow - 3.5) + Math.abs(move.toCol - 3.5);
    score += (7 - centerDist) * 5;

    // Development (moving from back rank)
    if ((move.fromRow === 7 || move.fromRow === 0) && Math.abs(piece) !== this.PIECES.PAWN) {
      score += 20;
    }

    // Castling bonus
    if (move.castling) {
      score += 50;
    }

    // Check bonus
    // Simulate and check
    const oldBoard = this.board[move.toRow][move.toCol];
    this.board[move.toRow][move.toCol] = piece;
    this.board[move.fromRow][move.fromCol] = 0;
    const oldKingPos = Math.abs(piece) === this.PIECES.KING ? this.kingPositions[2] : null;
    if (oldKingPos) {this.kingPositions[2] = { row: move.toRow, col: move.toCol };}

    if (this.isKingInCheck(1)) {score += 100;}

    this.board[move.fromRow][move.fromCol] = piece;
    this.board[move.toRow][move.toCol] = oldBoard;
    if (oldKingPos) {this.kingPositions[2] = oldKingPos;}

    return score;
  }

  minimax(depth, player, alpha, beta, isMaximizing) {
    if (depth === 0) {
      return { score: this.evaluateBoard(), move: null };
    }

    const moves = this.getAllValidMoves(player);
    if (moves.length === 0) {
      return { score: this.inCheck[player] ? (isMaximizing ? -10000 : 10000) : 0, move: null };
    }

    if (isMaximizing) {
      let bestScore = -Infinity;
      let bestMove = moves[0];

      for (const move of moves) {
        this.makeMove(move.fromRow, move.fromCol, move.toRow, move.toCol, move);
        const score = this.minimax(depth - 1, 1, alpha, beta, false).score;
        this.undoMove(); // This won't work properly with current undo - need manual undo for AI

        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
        alpha = Math.max(alpha, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, move: bestMove };
    } else {
      let bestScore = Infinity;
      let bestMove = moves[0];

      for (const move of moves) {
        this.makeMove(move.fromRow, move.fromCol, move.toRow, move.toCol, move);
        const score = this.minimax(depth - 1, 2, alpha, beta, true).score;
        this.undoMove();

        if (score < bestScore) {
          bestScore = score;
          bestMove = move;
        }
        beta = Math.min(beta, bestScore);
        if (beta <= alpha) {break;}
      }
      return { score: bestScore, move: bestMove };
    }
  }

  evaluateBoard() {
    let score = 0;

    // Material
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const piece = this.board[r][c];
        if (piece !== 0) {
          const value = this.PIECE_VALUES[Math.abs(piece)];
          score += piece > 0 ? value : -value;
        }
      }
    }

    // Positional bonuses
    // ... could add piece-square tables here

    return score;
  }

  updateAnimations(dt) {
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];

      if (anim.type === 'move') {
        anim.progress += dt / 200;
        if (anim.progress >= 1) {
          this.animations.splice(i, 1);
        }
      }
    }
  }

  createCaptureParticles(row, col) {
    // Simple particle effect for captures
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 / 8) * i;
      this.animations.push({
        type: 'capture',
        x: col * this.cellSize + this.cellSize / 2,
        y: row * this.cellSize + this.cellSize / 2,
        vx: Math.cos(angle) * 100,
        vy: Math.sin(angle) * 100,
        progress: 0,
        color: '#ffb800'
      });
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

    // Draw squares
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const displayRow = this.flipBoard ? 7 - r : r;
        const displayCol = this.flipBoard ? 7 - c : c;
        const isLight = (displayRow + displayCol) % 2 === 0;
        const x = offsetX + c * this.cellSize;
        const y = offsetY + r * this.cellSize;

        // Base square color
        let squareColor = isLight ? this.colors.lightSquare : this.colors.darkSquare;

        // Last move highlight
        if (this.lastMove &&
            ((this.lastMove.from.row === displayRow && this.lastMove.from.col === displayCol) ||
             (this.lastMove.to.row === displayRow && this.lastMove.to.col === displayCol))) {
          squareColor = this.colors.lastMove;
        }

        // Check highlight
        if (this.inCheck[1] && displayRow === this.kingPositions[1].row && displayCol === this.kingPositions[1].col) {
          squareColor = this.colors.check;
        }
        if (this.inCheck[2] && displayRow === this.kingPositions[2].row && displayCol === this.kingPositions[2].col) {
          squareColor = this.colors.check;
        }

        // Selected square
        if (this.selectedCell.row === displayRow && this.selectedCell.col === displayCol) {
          squareColor = this.colors.highlight;
        }

        // Valid move indicator
        const isValidMove = this.validMoves.some(m => m.row === displayRow && m.col === displayCol);
        if (isValidMove && this.board[displayRow][displayCol] === 0) {
          // Empty square - show dot
        }

        renderer.drawRect(x, y, this.cellSize, this.cellSize, squareColor);

        // Valid move dots
        if (isValidMove) {
          ctx.fillStyle = this.colors.validMove;
          ctx.beginPath();
          ctx.arc(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize * 0.15, 0, Math.PI * 2);
          ctx.fill();
        }

        // Hover highlight
        if (this.hoverCell.row === r && this.hoverCell.col === c && !this.gameOver) {
          ctx.strokeStyle = 'rgba(255,255,255,0.5)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, this.cellSize - 2, this.cellSize - 2);
        }
      }
    }

    // Draw coordinates
    ctx.fillStyle = '#888';
    ctx.font = '10px "JetBrains Mono"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < this.size; i++) {
      const displayIndex = this.flipBoard ? 7 - i : i;
      // Files (a-h)
      const file = String.fromCharCode(97 + displayIndex);
      ctx.fillText(file, offsetX + i * this.cellSize + this.cellSize / 2, offsetY + boardSize + 15);
      // Ranks (1-8)
      const rank = (this.flipBoard ? i + 1 : 8 - i).toString();
      ctx.fillText(rank, offsetX - 15, offsetY + i * this.cellSize + this.cellSize / 2);
    }

    // Draw pieces
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const displayRow = this.flipBoard ? 7 - r : r;
        const displayCol = this.flipBoard ? 7 - c : c;
        const piece = this.board[displayRow][displayCol];
        if (piece !== 0) {
          // Skip if this piece is being animated
          const isAnimating = this.animations.some(a =>
            a.type === 'move' && a.fromRow === displayRow && a.fromCol === displayCol
          );
          if (!isAnimating) {
            this.drawPiece(displayRow, displayCol, piece, offsetX, offsetY, renderer);
          }
        }
      }
    }

    // Draw moving piece animation
    for (const anim of this.animations) {
      if (anim.type === 'move') {
        const startX = offsetX + anim.fromCol * this.cellSize + this.cellSize / 2;
        const startY = offsetY + anim.fromRow * this.cellSize + this.cellSize / 2;
        const endX = offsetX + anim.toCol * this.cellSize + this.cellSize / 2;
        const endY = offsetY + anim.toRow * this.cellSize + this.cellSize / 2;
        const x = startX + (endX - startX) * anim.progress;
        const y = startY + (endY - startY) * anim.progress;
        this.drawPieceAt(x, y, anim.piece, renderer, true);
      } else if (anim.type === 'capture') {
        const x = anim.x + anim.vx * anim.progress;
        const y = anim.y + anim.vy * anim.progress;
        ctx.globalAlpha = 1 - anim.progress;
        ctx.fillStyle = anim.color;
        ctx.beginPath();
        ctx.arc(x, y, 5 * (1 - anim.progress), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        anim.progress += 0.02;
        if (anim.progress >= 1) {
          this.animations.splice(this.animations.indexOf(anim), 1);
        }
      }
    }

    // Draw AI thinking indicator
    if (this.aiThinking) {
      renderer.drawText('CPU Thinking...', width / 2, offsetY - 30, {
        font: '14px "JetBrains Mono"', color: '#888', align: 'center'
      });
    }

    // Draw captured pieces
    this.renderCapturedPieces(renderer, offsetX, offsetY, boardSize);

    // Current player indicator
    if (!this.gameOver) {
      const playerName = this.currentPlayer === 1 ? 'WHITE' : this.isSinglePlayer ? 'CPU' : 'BLACK';
      const playerColor = this.currentPlayer === 1 ? this.colors.player1 : this.colors.player2;
      renderer.drawText(`${playerName}'S TURN`, width / 2, offsetY - 30, {
        font: '16px "Press Start 2P"', color: playerColor, align: 'center'
      });

      // Check indicator
      if (this.inCheck[this.currentPlayer]) {
        renderer.drawText('CHECK!', width / 2, offsetY - 55, {
          font: '14px "Press Start 2P"', color: '#e94560', align: 'center'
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
      renderer.drawRect(0, 0, width, height, 'rgba(0,0,0,0.8)');
      if (this.winner === 0) {
        renderer.drawText(this.stalemate ? 'STALEMATE!' : 'DRAW!', width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: '#ffb800', align: 'center'
        });
      } else {
        const winnerName = this.winner === 1 ? 'WHITE' : this.isSinglePlayer ? 'CPU' : 'BLACK';
        const winnerColor = this.winner === 1 ? this.colors.player1 : this.colors.player2;
        renderer.drawText(`${winnerName} WINS!`, width / 2, height / 2 - 40, {
          font: '24px "Press Start 2P"', color: winnerColor, align: 'center'
        });
        if (this.checkmate) {
          renderer.drawText('CHECKMATE', width / 2, height / 2, {
            font: '16px "Press Start 2P"', color: '#e94560', align: 'center'
          });
        }
      }
    }

    // Controls hint
    if (!this.gameOver && !this.paused) {
      renderer.drawText('ARROWS to move, ACTION to select, MENU to undo', width / 2, height - 20, {
        font: '11px "JetBrains Mono"', color: '#666', align: 'center'
      });
    }
  }

  drawPiece(row, col, piece, offsetX, offsetY, renderer) {
    const x = offsetX + col * this.cellSize + this.cellSize / 2;
    const y = offsetY + row * this.cellSize + this.cellSize / 2;
    this.drawPieceAt(x, y, piece, renderer);
  }

  drawPieceAt(x, y, piece, renderer, centered = false) {
    const ctx = renderer.ctx;
    const isWhite = piece > 0;
    const pieceType = Math.abs(piece);
    const color = isWhite ? this.colors.player1 : this.colors.player2;
    const outline = isWhite ? this.colors.player1Outline : this.colors.player2Outline;

    ctx.save();
    if (centered) {
      ctx.translate(x, y);
    } else {
      ctx.translate(x, y);
    }

    // Draw piece symbol
    ctx.fillStyle = color;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.font = `bold ${this.cellSize * 0.5}px "Segoe UI Symbol", "Noto Sans Symbols", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const symbols = {
      [this.PIECES.PAWN]: isWhite ? '♙' : '♟',
      [this.PIECES.KNIGHT]: isWhite ? '♘' : '♞',
      [this.PIECES.BISHOP]: isWhite ? '♗' : '♝',
      [this.PIECES.ROOK]: isWhite ? '♖' : '♜',
      [this.PIECES.QUEEN]: isWhite ? '♕' : '♛',
      [this.PIECES.KING]: isWhite ? '♔' : '♚'
    };

    const symbol = symbols[pieceType] || '?';
    ctx.strokeText(symbol, 0, 0);
    ctx.fillText(symbol, 0, 0);

    ctx.restore();
  }

  renderCapturedPieces(renderer, offsetX, offsetY, boardSize) {
    const ctx = renderer.ctx;
    const pieceSymbols = {
      [this.PIECES.PAWN]: '♙',
      [this.PIECES.KNIGHT]: '♘',
      [this.PIECES.BISHOP]: '♗',
      [this.PIECES.ROOK]: '♖',
      [this.PIECES.QUEEN]: '♕'
    };

    // White captured (black's captures) - show on left
    let x = offsetX - 40;
    let y = offsetY + 20;
    for (const piece of this.capturedPieces[2]) {
      ctx.fillStyle = this.colors.player2;
      ctx.font = '16px "Segoe UI Symbol"';
      ctx.textAlign = 'center';
      ctx.fillText(pieceSymbols[piece] || '?', x, y);
      y += 22;
    }

    // Black captured (white's captures) - show on right
    x = offsetX + boardSize + 40;
    y = offsetY + 20;
    for (const piece of this.capturedPieces[1]) {
      ctx.fillStyle = this.colors.player1;
      ctx.font = '16px "Segoe UI Symbol"';
      ctx.textAlign = 'center';
      ctx.fillText(pieceSymbols[piece] || '?', x, y);
      y += 22;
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