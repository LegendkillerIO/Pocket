/**
 * GameEngine - Core game loop with fixed timestep and interpolation
 */

export class GameEngine {
  constructor(app) {
    this.app = app;
    this.running = false;
    this.paused = false;

    // Fixed timestep configuration
    this.targetFPS = 60;
    this.fixedTimestep = 1000 / this.targetFPS; // ~16.67ms
    this.maxSubSteps = 5; // Prevent spiral of death

    // Timing
    this.lastTime = 0;
    this.accumulator = 0;
    this.frameCount = 0;
    this.fps = 0;
    this.fpsTimer = 0;

    // Interpolation
    this.alpha = 0; // Interpolation factor (0-1)

    // Game state
    this.currentGame = null;
    this.currentScene = null;

    // Callbacks
    this.onUpdate = null;
    this.onRender = null;

    // Performance monitoring
    this.frameTimes = [];
    this.maxFrameSamples = 60;
  }

  start() {
    if (this.running) {return;}
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  stop() {
    this.running = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  pause() {
    this.paused = true;
  }

  resume() {
    if (this.paused) {
      this.paused = false;
      this.lastTime = performance.now(); // Reset to avoid large delta
      this.accumulator = 0;
    }
  }

  loop(timestamp) {
    if (!this.running) {return;}

    this.animationFrameId = requestAnimationFrame((t) => this.loop(t));

    if (this.paused) {
      this.lastTime = timestamp;
      return;
    }

    // Calculate delta time
    const deltaTime = timestamp - this.lastTime;
    this.lastTime = timestamp;

    // Clamp delta time to prevent spiral of death on tab wake
    const clampedDelta = Math.min(deltaTime, 250);

    // Accumulate time for fixed timestep
    this.accumulator += clampedDelta;

    // Fixed timestep updates
    let subSteps = 0;
    while (this.accumulator >= this.fixedTimestep && subSteps < this.maxSubSteps) {
      this.fixedUpdate(this.fixedTimestep);
      this.accumulator -= this.fixedTimestep;
      subSteps++;
    }

    // Calculate interpolation alpha
    this.alpha = this.accumulator / this.fixedTimestep;

    // Render with interpolation
    this.render(this.alpha);

    // Update FPS counter
    this.updateFPS(deltaTime);
  }

  fixedUpdate(dt) {
    // Update current game with fixed timestep
    if (this.currentGame && this.currentGame.fixedUpdate) {
      this.currentGame.fixedUpdate(dt);
    }

    // Update current scene
    if (this.currentScene && this.currentScene.fixedUpdate) {
      this.currentScene.fixedUpdate(dt);
    }

    // Update input
    if (this.app.input) {
      this.app.input.update();
    }

    // Update audio
    if (this.app.audio) {
      this.app.audio.update(dt);
    }

    // Custom update callback
    if (this.onUpdate) {
      this.onUpdate(dt);
    }
  }

  render(alpha) {
    // Clear screen
    const ctx = this.app.ctx;
    const canvas = this.app.canvas;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    // Render current game with interpolation
    if (this.currentGame && this.currentGame.render) {
      this.currentGame.render(ctx, alpha);
    }

    // Render current scene (UI overlays, etc.)
    if (this.currentScene && this.currentScene.render) {
      this.currentScene.render(ctx, alpha);
    }

    // Custom render callback
    if (this.onRender) {
      this.onRender(ctx, alpha);
    }
  }

  updateFPS(deltaTime) {
    this.frameCount++;
    this.fpsTimer += deltaTime;

    this.frameTimes.push(deltaTime);
    if (this.frameTimes.length > this.maxFrameSamples) {
      this.frameTimes.shift();
    }

    if (this.fpsTimer >= 1000) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.fpsTimer -= 1000;
    }
  }

  getFPS() {
    return this.fps;
  }

  getAvgFrameTime() {
    if (this.frameTimes.length === 0) {return 0;}
    const sum = this.frameTimes.reduce((a, b) => a + b, 0);
    return sum / this.frameTimes.length;
  }

  // Game management
  setGame(gameId) {
    const gameInfo = this.app.getGame(gameId);
    if (!gameInfo) {
      console.warn(`Game not found: ${gameId}`);
      return false;
    }

    // Cleanup previous game
    if (this.currentGame && this.currentGame.destroy) {
      this.currentGame.destroy();
    }

    // Create new game instance
    this.currentGame = new gameInfo.class(this.app);
    this.currentGame.id = gameId;
    this.currentGame.info = gameInfo;

    // Initialize game
    if (this.currentGame.init) {
      this.currentGame.init();
    }

    console.log(`Loaded game: ${gameInfo.name}`);
    return true;
  }

  getCurrentGame() {
    return this.currentGame;
  }

  // Scene management
  setScene(scene) {
    if (this.currentScene && this.currentScene.destroy) {
      this.currentScene.destroy();
    }
    this.currentScene = scene;
    if (this.currentScene && this.currentScene.init) {
      this.currentScene.init();
    }
  }

  getCurrentScene() {
    return this.currentScene;
  }

  // Utility
  isRunning() {
    return this.running;
  }

  isPaused() {
    return this.paused;
  }
}