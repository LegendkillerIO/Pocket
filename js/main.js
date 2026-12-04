/**
 * YAB Handheld - Main Entry Point
 * Initializes all core systems and starts the application
 */

import { GameEngine } from './core/GameEngine.js';
import { InputManager } from './core/InputManager.js';
import { AudioManager } from './core/AudioManager.js';
import { StateManager } from './core/StateManager.js';
import { Renderer } from './core/Renderer.js';
import { SceneManager } from './systems/SceneManager.js';
import { AuthManager } from './systems/AuthManager.js';
import { MultiplayerManager } from './systems/MultiplayerManager.js';
import { SettingsManager } from './systems/SettingsManager.js';
import { UIManager } from './systems/UIManager.js';

// Game imports
import { SnakeGame } from './games/SnakeGame.js';
import { TetrisGame } from './games/TetrisGame.js';
import { PongGame } from './games/PongGame.js';
import { BreakoutGame } from './games/BreakoutGame.js';
import { FlappyGame } from './games/FlappyGame.js';
import { Connect4Game } from './games/Connect4Game.js';
import { TicTacToeGame } from './games/TicTacToeGame.js';
import { GomokuGame } from './games/GomokuGame.js';
import { ChessGame } from './games/ChessGame.js';
import { ReversiGame } from './games/ReversiGame.js';

class Application {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.engine = null;
    this.input = null;
    this.audio = null;
    this.state = null;
    this.renderer = null;
    this.sceneManager = null;
    this.auth = null;
    this.multiplayer = null;
    this.settings = null;
    this.ui = null;
    this.games = new Map();
    this.isInitialized = false;
    this.bootProgress = 0;
  }

  async init() {
    try {
      this.showBootScreen();
      await this.updateBootProgress(10, 'Initializing canvas...');

      // Initialize canvas and rendering context
      this.canvas = document.getElementById('screen');
      this.ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: true });

      if (!this.ctx) {
        throw new Error('Failed to get 2D rendering context');
      }

      await this.updateBootProgress(20, 'Loading settings...');

      // Initialize settings first (needed by other systems)
      this.settings = new SettingsManager();
      await this.settings.load();

      await this.updateBootProgress(30, 'Initializing audio...');

      // Initialize audio manager
      this.audio = new AudioManager(this.settings);
      await this.audio.init();

      await this.updateBootProgress(40, 'Initializing input...');

      // Initialize input manager
      this.input = new InputManager(this.canvas, this.settings);

      await this.updateBootProgress(50, 'Initializing state...');

      // Initialize state manager
      this.state = new StateManager(this.settings);

      await this.updateBootProgress(60, 'Initializing renderer...');

      // Initialize renderer
      this.renderer = new Renderer(this.canvas, this.ctx, this.settings);

      await this.updateBootProgress(70, 'Initializing auth...');

      // Initialize auth manager
      this.auth = new AuthManager(this.settings);

      await this.updateBootProgress(80, 'Initializing multiplayer...');

      // Initialize multiplayer manager
      this.multiplayer = new MultiplayerManager(this.auth, this.settings);

      await this.updateBootProgress(85, 'Initializing UI...');

      // Initialize UI manager
      this.ui = new UIManager(this);

      await this.updateBootProgress(90, 'Registering games...');

      // Register all games
      this.registerGames();

      await this.updateBootProgress(95, 'Starting engine...');

      // Initialize game engine (must be after games are registered)
      this.engine = new GameEngine(this);

      // Initialize scene manager
      this.sceneManager = new SceneManager(this.engine, this.ui);

      await this.updateBootProgress(100, 'Ready!');

      // Hide boot screen and start
      setTimeout(() => {
        this.hideBootScreen();
        this.start();
      }, 500);

      this.isInitialized = true;
      console.log('YAB Handheld initialized successfully');

    } catch (error) {
      console.error('Failed to initialize application:', error);
      this.showError('Failed to initialize: ' + error.message);
    }
  }

  registerGames() {
    const gameClasses = [
      { id: 'snake', name: 'Snake', class: SnakeGame, category: 'arcade', icon: '🐍', players: 1 },
      { id: 'tetris', name: 'Tetris', class: TetrisGame, category: 'arcade', icon: '🧱', players: 1 },
      { id: 'pong', name: 'Pong', class: PongGame, category: 'arcade', icon: '🏓', players: 2 },
      { id: 'breakout', name: 'Breakout', class: BreakoutGame, category: 'arcade', icon: '🧱', players: 1 },
      { id: 'flappy', name: 'Flappy Bird', class: FlappyGame, category: 'arcade', icon: '🐦', players: 1 },
      { id: 'connect4', name: 'Connect 4', class: Connect4Game, category: 'board', icon: '🔴', players: 2 },
      { id: 'tictactoe', name: 'Tic-Tac-Toe', class: TicTacToeGame, category: 'board', icon: '⭕', players: 2 },
      { id: 'gomoku', name: 'Gomoku', class: GomokuGame, category: 'board', icon: '⚫', players: 2 },
      { id: 'chess', name: 'Chess', class: ChessGame, category: 'board', icon: '♟️', players: 2 },
      { id: 'reversi', name: 'Reversi', class: ReversiGame, category: 'board', icon: '⚪', players: 2 },
    ];

    for (const gameInfo of gameClasses) {
      this.games.set(gameInfo.id, {
        ...gameInfo,
        instance: null
      });
    }
  }

  getGame(id) {
    return this.games.get(id);
  }

  getAllGames() {
    return Array.from(this.games.values());
  }

  getGamesByCategory(category) {
    return this.getAllGames().filter(g => g.category === category);
  }

  async start() {
    if (!this.isInitialized) {return;}

    // Set up resize handler
    window.addEventListener('resize', () => this.handleResize());
    this.handleResize();

    // Set up visibility change handler
    document.addEventListener('visibilitychange', () => this.handleVisibilityChange());

    // Start the game engine loop
    this.engine.start();

    // Show main menu
    this.sceneManager.changeScene('menu');
  }

  handleResize() {
    const container = document.querySelector('.handheld');
    const rect = container.getBoundingClientRect();

    // Calculate canvas size maintaining aspect ratio (3:2)
    const maxWidth = Math.min(rect.width, 960);
    const maxHeight = Math.min(rect.height, 640);

    const aspectRatio = 3 / 2;
    let width = maxWidth;
    let height = maxWidth / aspectRatio;

    if (height > maxHeight) {
      height = maxHeight;
      width = maxHeight * aspectRatio;
    }

    // Set CSS size (display size)
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    // Set actual canvas resolution (drawing buffer size)
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);

    // Scale context for high DPI
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Notify renderer of size change
    if (this.renderer) {
      this.renderer.onResize(width, height);
    }

    // Notify UI of size change
    if (this.ui) {
      this.ui.onResize(width, height);
    }
  }

  handleVisibilityChange() {
    if (document.hidden) {
      this.engine?.pause();
      this.audio?.suspend();
    } else {
      this.engine?.resume();
      this.audio?.resume();
    }
  }

  showBootScreen() {
    const bootScreen = document.createElement('div');
    bootScreen.id = 'boot-screen';
    bootScreen.className = 'boot-screen';
    bootScreen.innerHTML = `
      <div class="boot-logo">YAB HANDHELD</div>
      <div class="boot-progress">
        <div class="boot-progress-bar" id="boot-progress-bar"></div>
      </div>
      <div class="boot-text" id="boot-text">Initializing...</div>
    `;
    document.body.appendChild(bootScreen);
  }

  async updateBootProgress(percent, text) {
    const bar = document.getElementById('boot-progress-bar');
    const textEl = document.getElementById('boot-text');
    if (bar) {bar.style.width = `${percent}%`;}
    if (textEl) {textEl.textContent = text;}
    this.bootProgress = percent;
    // Allow browser to paint
    await new Promise(r => requestAnimationFrame(r));
  }

  hideBootScreen() {
    const bootScreen = document.getElementById('boot-screen');
    if (bootScreen) {
      bootScreen.classList.add('hidden');
      setTimeout(() => bootScreen.remove(), 500);
    }
  }

  showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
      position: fixed; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      background: var(--color-bg-primary); color: var(--color-error);
      font-family: var(--font-ui); padding: var(--space-xl);
      z-index: 10000; text-align: center;
    `;
    errorDiv.innerHTML = `
      <h1 style="font-family: var(--font-pixel); font-size: var(--text-xl); margin-bottom: var(--space-lg);">ERROR</h1>
      <p>${message}</p>
      <button class="btn primary" onclick="location.reload()" style="margin-top: var(--space-lg);">Reload</button>
    `;
    document.body.appendChild(errorDiv);
  }

  // Cleanup on unload
  destroy() {
    this.engine?.stop();
    this.audio?.destroy();
    this.multiplayer?.disconnect();
    this.input?.destroy();
    this.ui?.destroy();

    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}

// Global error handler
window.addEventListener('error', (event) => {
  console.error('Uncaught error:', event.error);
});

// Unhandled promise rejection handler
window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
});

// Initialize application when DOM is ready
let app = null;

document.addEventListener('DOMContentLoaded', async () => {
  app = new Application();
  await app.init();
});

// Expose for debugging (remove in production)
window.YAB = {
  getApp: () => app,
  getEngine: () => app?.engine,
  getSettings: () => app?.settings
};

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
  app?.destroy();
});

export { Application };