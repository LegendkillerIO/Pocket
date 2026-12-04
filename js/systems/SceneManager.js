/**
 * SceneManager - Scene management with transitions and lifecycle
 */

export class SceneManager {
  constructor(gameEngine) {
    this.gameEngine = gameEngine;
    this.scenes = new Map();
    this.currentScene = null;
    this.previousScene = null;
    this.transitioning = false;
    this.transitionData = null;
    this.listeners = new Map();

    // Transition effects
    this.transitionEffects = {
      fade: this.fadeTransition.bind(this),
      slide: this.slideTransition.bind(this),
      wipe: this.wipeTransition.bind(this),
      none: this.noneTransition.bind(this)
    };
  }

  // Register a scene
  register(name, sceneClass) {
    if (this.scenes.has(name)) {
      console.warn(`Scene "${name}" already registered, overwriting`);
    }
    this.scenes.set(name, sceneClass);
  }

  // Get scene class
  getScene(name) {
    return this.scenes.get(name);
  }

  // Check if scene exists
  hasScene(name) {
    return this.scenes.has(name);
  }

  // List all registered scenes
  listScenes() {
    return Array.from(this.scenes.keys());
  }

  // Switch to a scene
  async changeScene(name, data = {}, transition = 'fade', duration = 300) {
    const sceneClass = this.scenes.get(name);
    if (!sceneClass) {
      throw new Error(`Scene "${name}" not found`);
    }

    if (this.currentScene === name && !this.transitioning) {
      // Same scene, just update data
      if (this.currentSceneInstance && typeof this.currentSceneInstance.onData === 'function') {
        this.currentSceneInstance.onData(data);
      }
      return;
    }

    if (this.transitioning) {
      // Queue the scene change
      this.pendingScene = { name, data, transition, duration };
      return;
    }

    this.transitioning = true;
    this.transitionData = { name, data, transition, duration };

    const previousSceneInstance = this.currentSceneInstance;
    const previousSceneName = this.currentScene;

    try {
      // Create new scene instance
      this.currentSceneInstance = new sceneClass(this.gameEngine, data);
      this.currentScene = name;

      // Initialize new scene (but don't show yet)
      if (typeof this.currentSceneInstance.init === 'function') {
        await this.currentSceneInstance.init(data);
      }

      // Run transition
      const effect = this.transitionEffects[transition] || this.transitionEffects.fade;
      await effect(previousSceneInstance, this.currentSceneInstance, duration);

      // Clean up previous scene
      if (previousSceneInstance && typeof previousSceneInstance.destroy === 'function') {
        previousSceneInstance.destroy();
      }

      // Start new scene
      if (typeof this.currentSceneInstance.start === 'function') {
        this.currentSceneInstance.start();
      }

      this.previousScene = previousSceneName;
      this.transitioning = false;
      this.emit('sceneChange', name, previousSceneName, data);

      // Check for pending scene change
      if (this.pendingScene) {
        const pending = this.pendingScene;
        this.pendingScene = null;
        await this.changeScene(pending.name, pending.data, pending.transition, pending.duration);
      }

    } catch (error) {
      this.transitioning = false;
      console.error('Scene change failed:', error);

      // Try to recover
      if (previousSceneInstance && typeof previousSceneInstance.start === 'function') {
        previousSceneInstance.start();
      }
      throw error;
    }
  }

  // Quick scene change without transition
  async changeSceneImmediate(name, data = {}) {
    return this.changeScene(name, data, 'none', 0);
  }

  // Go back to previous scene
  async goBack(data = {}, transition = 'fade', duration = 300) {
    if (this.previousScene) {
      await this.changeScene(this.previousScene, data, transition, duration);
    }
  }

  // Get current scene instance
  getCurrentScene() {
    return this.currentSceneInstance;
  }

  getCurrentSceneName() {
    return this.currentScene;
  }

  getPreviousSceneName() {
    return this.previousScene;
  }

  isTransitioning() {
    return this.transitioning;
  }

  // Send data to current scene
  sendData(data) {
    if (this.currentSceneInstance && typeof this.currentSceneInstance.onData === 'function') {
      this.currentSceneInstance.onData(data);
    }
  }

  // ========================================================================
  // Transition Effects
  // ========================================================================

  async fadeTransition(oldScene, newScene, duration) {
    const renderer = this.gameEngine.renderer;
    const startTime = performance.now();

    return new Promise((resolve) => {
      const animate = (time) => {
        const progress = Math.min(1, (time - startTime) / duration);
        const eased = this.easeInOutCubic(progress);

        // Render old scene fading out
        if (oldScene && typeof oldScene.render === 'function') {
          renderer.setGlobalAlpha(1 - eased);
          oldScene.render(renderer, 0);
        }

        // Render new scene fading in
        renderer.setGlobalAlpha(eased);
        if (typeof newScene.render === 'function') {
          newScene.render(renderer, 0);
        }
        renderer.setGlobalAlpha(1);

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }

  async slideTransition(oldScene, newScene, duration) {
    const renderer = this.gameEngine.renderer;
    const width = this.gameEngine.width;
    const startTime = performance.now();

    return new Promise((resolve) => {
      const animate = (time) => {
        const progress = Math.min(1, (time - startTime) / duration);
        const eased = this.easeInOutCubic(progress);
        const offset = width * (1 - eased);

        // Render old scene sliding out
        if (oldScene && typeof oldScene.render === 'function') {
          renderer.save();
          renderer.translate(-offset, 0);
          oldScene.render(renderer, 0);
          renderer.restore();
        }

        // Render new scene sliding in
        renderer.save();
        renderer.translate(width - offset, 0);
        if (typeof newScene.render === 'function') {
          newScene.render(renderer, 0);
        }
        renderer.restore();

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }

  async wipeTransition(oldScene, newScene, duration) {
    const renderer = this.gameEngine.renderer;
    const width = this.gameEngine.width;
    const startTime = performance.now();

    return new Promise((resolve) => {
      const animate = (time) => {
        const progress = Math.min(1, (time - startTime) / duration);
        const eased = this.easeInOutCubic(progress);
        const wipeX = width * eased;

        // Render old scene
        if (oldScene && typeof oldScene.render === 'function') {
          oldScene.render(renderer, 0);
        }

        // Render new scene with wipe mask
        if (typeof newScene.render === 'function') {
          renderer.save();
          renderer.ctx.beginPath();
          renderer.ctx.rect(0, 0, wipeX, this.gameEngine.height);
          renderer.ctx.clip();
          newScene.render(renderer, 0);
          renderer.restore();
        }

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }

  async noneTransition(oldScene, newScene, duration) {
    // Immediate switch
    return Promise.resolve();
  }

  // Easing functions
  easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  easeInCubic(t) {
    return t * t * t;
  }

  // ========================================================================
  // Scene Lifecycle Helpers (for scenes to extend)
  // ========================================================================

  // Base scene class for extension
  static createBaseScene() {
    return class BaseScene {
      constructor(gameEngine, data = {}) {
        this.gameEngine = gameEngine;
        this.data = data;
        this.active = false;
      }

      async init(data) {
        this.data = data;
      }

      start() {
        this.active = true;
      }

      update(dt) {
        // Override in subclass
      }

      render(renderer, interpolation) {
        // Override in subclass
      }

      onData(data) {
        this.data = { ...this.data, ...data };
      }

      destroy() {
        this.active = false;
      }

      // Input helpers
      isPressed(action) {
        return this.gameEngine.input.isPressed(action);
      }

      wasPressed(action) {
        return this.gameEngine.input.wasPressed(action);
      }

      wasReleased(action) {
        return this.gameEngine.input.wasReleased(action);
      }

      getAxis(action) {
        return this.gameEngine.input.getAxis(action);
      }

      // Audio helpers
      playSfx(name) {
        return this.gameEngine.audio.playSfx(name);
      }

      playMusic(name) {
        return this.gameEngine.audio.playMusic(name);
      }

      stopMusic() {
        return this.gameEngine.audio.stopMusic();
      }

      // Scene navigation
      changeScene(name, data, transition, duration) {
        return this.gameEngine.sceneManager.changeScene(name, data, transition, duration);
      }

      goBack(data, transition, duration) {
        return this.gameEngine.sceneManager.goBack(data, transition, duration);
      }

      // Settings
      getSetting(key) {
        return this.gameEngine.settings.get(key);
      }

      setSetting(key, value) {
        return this.gameEngine.settings.set(key, value);
      }
    };
  }

  // ========================================================================
  // Event System
  // ========================================================================

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, ...args) {
    if (this.listeners.has(event)) {
      for (const callback of this.listeners.get(event)) {
        try {
          callback(...args);
        } catch (e) {
          console.error(`SceneManager ${event} listener error:`, e);
        }
      }
    }
  }
}