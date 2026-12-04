/**
 * SettingsManager - Centralized settings with validation and persistence
 */

export class SettingsManager {
  constructor() {
    this.settings = new Map();
    this.listeners = new Map();
    this.schema = this.getDefaultSchema();
    this.storageKey = 'yab-handheld-settings';
  }

  getDefaultSchema() {
    return {
      // Audio
      masterVolume: { type: 'number', default: 0.7, min: 0, max: 1, step: 0.05 },
      musicVolume: { type: 'number', default: 0.5, min: 0, max: 1, step: 0.05 },
      sfxVolume: { type: 'number', default: 0.7, min: 0, max: 1, step: 0.05 },

      // Display
      theme: { type: 'string', default: 'default', enum: ['default', 'dark', 'high-contrast'] },
      skin: { type: 'string', default: 'default', enum: ['default', 'gb-classic', 'gb-pocket', 'gb-color', '2ds'] },
      scanlines: { type: 'boolean', default: true },
      scanlineIntensity: { type: 'number', default: 0.15, min: 0, max: 0.5, step: 0.05 },
      vignette: { type: 'boolean', default: true },
      vignetteIntensity: { type: 'number', default: 0.3, min: 0, max: 1, step: 0.1 },
      pixelPerfect: { type: 'boolean', default: true },
      showFPS: { type: 'boolean', default: false },

      // Controls
      showVirtualControls: { type: 'boolean', default: true },
      virtualControlOpacity: { type: 'number', default: 0.8, min: 0.3, max: 1, step: 0.1 },
      virtualControlSize: { type: 'number', default: 1, min: 0.7, max: 1.5, step: 0.1 },
      hapticFeedback: { type: 'boolean', default: true },
      inputMappings: { type: 'object', default: {} },

      // Gameplay
      gameSpeed: { type: 'number', default: 1, min: 0.5, max: 2, step: 0.1 },
      autoSave: { type: 'boolean', default: true },
      confirmQuit: { type: 'boolean', default: true },
      pauseOnBlur: { type: 'boolean', default: true },

      // Multiplayer
      multiplayerEnabled: { type: 'boolean', default: true },
      showOnlineStatus: { type: 'boolean', default: true },
      allowInvites: { type: 'boolean', default: true },
      crossplay: { type: 'boolean', default: true },

      // Privacy/Telemetry
      analytics: { type: 'boolean', default: false },
      crashReporting: { type: 'boolean', default: true },
      dataCollection: { type: 'boolean', default: false },

      // Language
      language: { type: 'string', default: 'en', enum: ['en', 'es', 'fr', 'de', 'ja', 'ko', 'zh'] },

      // Advanced
      reducedMotion: { type: 'boolean', default: false },
      highPerformanceMode: { type: 'boolean', default: false },
      debugMode: { type: 'boolean', default: false }
    };
  }

  async load() {
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.applySettings(parsed);
      }

      // Apply defaults for missing settings
      this.applyDefaults();

      // Apply theme/skin to document
      this.applyTheme();
      this.applySkin();

      // Listen for system preference changes
      this.bindSystemListeners();

    } catch (error) {
      console.error('Failed to load settings:', error);
      this.applyDefaults();
    }
  }

  applySettings(settings) {
    for (const [key, value] of Object.entries(settings)) {
      if (this.schema[key]) {
        const validated = this.validate(key, value);
        this.settings.set(key, validated);
      }
    }
  }

  applyDefaults() {
    for (const [key, schema] of Object.entries(this.schema)) {
      if (!this.settings.has(key)) {
        this.settings.set(key, schema.default);
      }
    }
  }

  validate(key, value) {
    const schema = this.schema[key];
    if (!schema) {return value;}

    switch (schema.type) {
      case 'number': {
        let num = Number(value);
        if (isNaN(num)) {return schema.default;}
        if (schema.min !== undefined) {num = Math.max(schema.min, num);}
        if (schema.max !== undefined) {num = Math.min(schema.max, num);}
        if (schema.step !== undefined) {num = Math.round(num / schema.step) * schema.step;}
        return num;
      }

      case 'boolean': {
        return Boolean(value);
      }

      case 'string': {
        if (schema.enum && !schema.enum.includes(value)) {
          return schema.default;
        }
        return String(value);
      }

      case 'object': {
        return value && typeof value === 'object' ? value : schema.default;
      }

      default: {
        return value;
      }
    }
  }

  get(key, defaultValue = null) {
    if (this.settings.has(key)) {
      return this.settings.get(key);
    }
    if (this.schema[key]) {
      return this.schema[key].default;
    }
    return defaultValue;
  }

  set(key, value, save = true) {
    const oldValue = this.settings.get(key);
    const validated = this.validate(key, value);

    if (oldValue !== validated) {
      this.settings.set(key, validated);
      this.emit(key, validated, oldValue);

      if (save) {
        this.save();
      }

      // Special handling for theme/skin
      if (key === 'theme') {this.applyTheme();}
      if (key === 'skin') {this.applySkin();}
      if (key === 'language') {this.applyLanguage();}
      if (key === 'reducedMotion') {this.applyReducedMotion();}
    }

    return validated;
  }

  toggle(key) {
    const current = this.get(key);
    if (typeof current === 'boolean') {
      return this.set(key, !current);
    }
    return current;
  }

  getAll() {
    const result = {};
    for (const [key, value] of this.settings) {
      result[key] = value;
    }
    return result;
  }

  getSchema() {
    const result = {};
    for (const [key, schema] of Object.entries(this.schema)) {
      result[key] = { ...schema, value: this.get(key) };
    }
    return result;
  }

  getSchemaForUI() {
    // Returns settings organized by category for UI
    return {
      audio: ['masterVolume', 'musicVolume', 'sfxVolume'],
      display: ['theme', 'skin', 'scanlines', 'scanlineIntensity', 'vignette', 'vignetteIntensity', 'pixelPerfect', 'showFPS'],
      controls: ['showVirtualControls', 'virtualControlOpacity', 'virtualControlSize', 'hapticFeedback'],
      gameplay: ['gameSpeed', 'autoSave', 'confirmQuit', 'pauseOnBlur'],
      multiplayer: ['multiplayerEnabled', 'showOnlineStatus', 'allowInvites', 'crossplay'],
      privacy: ['analytics', 'crashReporting', 'dataCollection'],
      advanced: ['language', 'reducedMotion', 'highPerformanceMode', 'debugMode']
    };
  }

  save() {
    try {
      const data = this.getAll();
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }

  reset() {
    this.settings.clear();
    this.applyDefaults();
    this.applyTheme();
    this.applySkin();
    this.save();
    this.emit('reset');
  }

  export() {
    return JSON.stringify(this.getAll(), null, 2);
  }

  import(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      this.applySettings(data);
      this.applyDefaults();
      this.applyTheme();
      this.applySkin();
      this.save();
      this.emit('import');
      return true;
    } catch (error) {
      console.error('Failed to import settings:', error);
      return false;
    }
  }

  // ========================================================================
  // Theme/Skin Application
  // ========================================================================

  applyTheme() {
    const theme = this.get('theme');
    document.documentElement.setAttribute('data-theme', theme);
  }

  applySkin() {
    const skin = this.get('skin');
    document.documentElement.setAttribute('data-skin', skin);
  }

  applyLanguage() {
    const lang = this.get('language');
    document.documentElement.lang = lang;
  }

  applyReducedMotion() {
    const reduced = this.get('reducedMotion');
    if (reduced) {
      document.documentElement.classList.add('reduced-motion');
    } else {
      document.documentElement.classList.remove('reduced-motion');
    }
  }

  bindSystemListeners() {
    // Listen for system theme changes
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', (e) => {
      if (this.get('theme') === 'default') {
        this.applyTheme();
      }
    });

    // Listen for reduced motion preference
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', (e) => {
      if (!this.settings.has('reducedMotion')) {
        this.applyReducedMotion();
      }
    });
  }

  // ========================================================================
  // Event System
  // ========================================================================

  on(key, callback) {
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    this.listeners.get(key).add(callback);
    return () => this.off(key, callback);
  }

  off(key, callback) {
    if (this.listeners.has(key)) {
      this.listeners.get(key).delete(callback);
    }
  }

  emit(key, newValue, oldValue) {
    if (this.listeners.has(key)) {
      for (const callback of this.listeners.get(key)) {
        try {
          callback(newValue, oldValue);
        } catch (e) {
          console.error('Settings listener error:', e);
        }
      }
    }

    // Also emit wildcard
    if (this.listeners.has('*')) {
      for (const callback of this.listeners.get('*')) {
        try {
          callback(key, newValue, oldValue);
        } catch (e) {
          console.error('Settings wildcard listener error:', e);
        }
      }
    }
  }

  onAny(callback) {
    return this.on('*', callback);
  }
}