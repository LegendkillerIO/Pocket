/**
 * StateManager - Persistent state management with localStorage
 */

export class StateManager {
  constructor(settings) {
    this.settings = settings;
    this.storageKey = 'yab-handheld-state';
    this.state = this.getDefaultState();
    this.listeners = new Map();
    this.dirty = false;
    this.saveDebounce = null;
  }

  getDefaultState() {
    return {
      // Player profile
      profile: {
        username: '',
        displayName: '',
        avatar: '',
        createdAt: null,
        lastLogin: null
      },

      // Authentication
      auth: {
        userId: null,
        sessionToken: null,
        refreshToken: null,
        expiresAt: null
      },

      // Game statistics
      stats: {
        totalPlayTime: 0,
        gamesPlayed: 0,
        totalScore: 0,
        achievements: []
      },

      // Per-game high scores and stats
      games: {},

      // Settings (synced with SettingsManager)
      settings: {},

      // Multiplayer
      multiplayer: {
        currentRoom: null,
        matchHistory: [],
        friends: [],
        blockedUsers: []
      },

      // UI state
      ui: {
        currentTheme: 'default',
        currentSkin: 'default',
        showFPS: false,
        showVirtualControls: true,
        lastVisitedScene: 'menu'
      },

      // Metadata
      version: '2.0.0',
      lastSave: null
    };
  }

  async load() {
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.state = this.mergeState(this.getDefaultState(), parsed);
        this.migrateState();
      }
    } catch (error) {
      console.error('Failed to load state:', error);
      // If corrupted, start fresh
      this.state = this.getDefaultState();
    }

    // Apply settings to SettingsManager
    this.applySettingsToManager();

    // Save current state (migration, etc.)
    this.save();
  }

  mergeState(defaultState, storedState) {
    const result = { ...defaultState };

    for (const key of Object.keys(defaultState)) {
      if (storedState[key] !== undefined) {
        if (typeof defaultState[key] === 'object' && !Array.isArray(defaultState[key]) && defaultState[key] !== null) {
          result[key] = this.mergeState(defaultState[key], storedState[key]);
        } else {
          result[key] = storedState[key];
        }
      }
    }

    return result;
  }

  migrateState() {
    const version = this.state.version || '1.0.0';
    const currentVersion = '2.0.0';

    if (version === currentVersion) {return;}

    console.log(`Migrating state from ${version} to ${currentVersion}`);

    // Migration logic for future versions
    // Example:
    // if (version < '1.5.0') { ... }

    this.state.version = currentVersion;
    this.dirty = true;
  }

  applySettingsToManager() {
    if (this.state.settings) {
      for (const [key, value] of Object.entries(this.state.settings)) {
        this.settings.set(key, value, false); // Don't trigger save loop
      }
    }
  }

  // ========================================================================
  // Generic Get/Set
  // ========================================================================

  get(path, defaultValue = null) {
    const keys = path.split('.');
    let current = this.state;

    for (const key of keys) {
      if (current && typeof current === 'object' && key in current) {
        current = current[key];
      } else {
        return defaultValue;
      }
    }

    return current;
  }

  set(path, value) {
    const keys = path.split('.');
    let current = this.state;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current) || typeof current[key] !== 'object') {
        current[key] = {};
      }
      current = current[key];
    }

    const lastKey = keys[keys.length - 1];
    if (current[lastKey] !== value) {
      current[lastKey] = value;
      this.markDirty();
    }
  }

  // ========================================================================
  // Profile Management
  // ========================================================================

  getProfile() {
    return { ...this.state.profile };
  }

  setProfile(profile) {
    this.state.profile = { ...this.state.profile, ...profile };
    this.markDirty();
  }

  updateProfile(field, value) {
    this.state.profile[field] = value;
    this.markDirty();
  }

  // ========================================================================
  // Authentication
  // ========================================================================

  getAuth() {
    return { ...this.state.auth };
  }

  setAuth(authData) {
    this.state.auth = { ...this.state.auth, ...authData };
    this.markDirty();
  }

  clearAuth() {
    this.state.auth = this.getDefaultState().auth;
    this.markDirty();
  }

  isAuthenticated() {
    return !!this.state.auth.userId && !!this.state.auth.sessionToken;
  }

  isSessionValid() {
    if (!this.isAuthenticated()) {return false;}
    if (!this.state.auth.expiresAt) {return true;}
    return Date.now() < this.state.auth.expiresAt;
  }

  // ========================================================================
  // Game Statistics
  // ========================================================================

  getGameStats(gameId) {
    if (!this.state.games[gameId]) {
      this.state.games[gameId] = this.getDefaultGameStats();
    }
    return { ...this.state.games[gameId] };
  }

  getDefaultGameStats() {
    return {
      highScore: 0,
      totalScore: 0,
      gamesPlayed: 0,
      totalPlayTime: 0,
      bestTime: null,
      wins: 0,
      losses: 0,
      draws: 0,
      lastPlayed: null,
      customStats: {}
    };
  }

  updateGameStats(gameId, stats) {
    if (!this.state.games[gameId]) {
      this.state.games[gameId] = this.getDefaultGameStats();
    }

    const gameStats = this.state.games[gameId];
    Object.assign(gameStats, stats);
    gameStats.lastPlayed = Date.now();

    // Update global stats
    this.state.stats.gamesPlayed = (this.state.stats.gamesPlayed || 0) + 1;
    this.state.stats.totalScore = (this.state.stats.totalScore || 0) + (stats.scoreDelta || 0);
    this.state.stats.totalPlayTime = (this.state.stats.totalPlayTime || 0) + (stats.playTimeDelta || 0);

    this.markDirty();
  }

  recordGameResult(gameId, result) {
    // result: { score, won, lost, draw, playTime, customStats }
    const gameStats = this.getGameStats(gameId);

    if (result.score > gameStats.highScore) {
      gameStats.highScore = result.score;
    }

    gameStats.totalScore += result.score || 0;
    gameStats.gamesPlayed += 1;
    gameStats.totalPlayTime += result.playTime || 0;

    if (result.won) {gameStats.wins += 1;}
    if (result.lost) {gameStats.losses += 1;}
    if (result.draw) {gameStats.draws += 1;}

    if (result.bestTime && (!gameStats.bestTime || result.bestTime < gameStats.bestTime)) {
      gameStats.bestTime = result.bestTime;
    }

    if (result.customStats) {
      gameStats.customStats = { ...gameStats.customStats, ...result.customStats };
    }

    this.markDirty();
  }

  getGlobalStats() {
    return { ...this.state.stats };
  }

  // ========================================================================
  // Multiplayer State
  // ========================================================================

  getMultiplayerState() {
    return { ...this.state.multiplayer };
  }

  setMultiplayerState(data) {
    this.state.multiplayer = { ...this.state.multiplayer, ...data };
    this.markDirty();
  }

  addFriend(userId, userData) {
    const friends = this.state.multiplayer.friends || [];
    if (!friends.find(f => f.id === userId)) {
      friends.push({ id: userId, ...userData, addedAt: Date.now() });
      this.markDirty();
    }
  }

  removeFriend(userId) {
    this.state.multiplayer.friends = this.state.multiplayer.friends.filter(f => f.id !== userId);
    this.markDirty();
  }

  blockUser(userId) {
    const blocked = this.state.multiplayer.blockedUsers || [];
    if (!blocked.includes(userId)) {
      blocked.push(userId);
      this.markDirty();
    }
  }

  unblockUser(userId) {
    this.state.multiplayer.blockedUsers = this.state.multiplayer.blockedUsers.filter(id => id !== userId);
    this.markDirty();
  }

  addMatchToHistory(match) {
    const history = this.state.multiplayer.matchHistory || [];
    history.unshift({ ...match, timestamp: Date.now() });
    if (history.length > 100) {history.length = 100;}
    this.markDirty();
  }

  // ========================================================================
  // UI State
  // ========================================================================

  getUIState() {
    return { ...this.state.ui };
  }

  setUIState(uiState) {
    this.state.ui = { ...this.state.ui, ...uiState };
    this.markDirty();
  }

  // ========================================================================
  // Settings Sync
  // ========================================================================

  syncSettings() {
    this.state.settings = { ...this.settings.getAll() };
    this.markDirty();
  }

  // ========================================================================
  // Persistence
  // ========================================================================

  markDirty() {
    this.dirty = true;
    this.debouncedSave();
  }

  debouncedSave() {
    if (this.saveDebounce) {return;}
    this.saveDebounce = setTimeout(() => {
      this.saveDebounce = null;
      this.save();
    }, 500);
  }

  save() {
    if (!this.dirty) {return;}

    try {
      this.state.lastSave = Date.now();
      localStorage.setItem(this.storageKey, JSON.stringify(this.state));
      this.dirty = false;
    } catch (error) {
      console.error('Failed to save state:', error);

      // If quota exceeded, try to clear old data
      if (error.name === 'QuotaExceededError') {
        this.pruneOldData();
        try {
          localStorage.setItem(this.storageKey, JSON.stringify(this.state));
          this.dirty = false;
        } catch (e) {
          console.error('Failed to save after pruning:', e);
        }
      }
    }
  }

  pruneOldData() {
    // Remove old match history
    if (this.state.multiplayer.matchHistory.length > 50) {
      this.state.multiplayer.matchHistory.length = 50;
    }

    // Remove old per-game stats for unplayed games
    const playedRecently = new Set();
    const now = Date.now();
    const monthAgo = now - 30 * 24 * 60 * 60 * 1000;

    for (const [gameId, stats] of Object.entries(this.state.games)) {
      if (stats.lastPlayed && stats.lastPlayed > monthAgo) {
        playedRecently.add(gameId);
      }
    }

    // Keep only recently played games (but always keep default games)
    const defaultGames = ['snake', 'tetris', 'pong', 'breakout', 'flappy',
                          'connect4', 'tictactoe', 'gomoku', 'chess', 'reversi'];

    for (const gameId of Object.keys(this.state.games)) {
      if (!defaultGames.includes(gameId) && !playedRecently.has(gameId)) {
        delete this.state.games[gameId];
      }
    }
  }

  // Force immediate save
  flush() {
    if (this.saveDebounce) {
      clearTimeout(this.saveDebounce);
      this.saveDebounce = null;
    }
    this.save();
  }

  // ========================================================================
  // Export/Import
  // ========================================================================

  exportState() {
    return JSON.stringify(this.state, null, 2);
  }

  importState(jsonString) {
    try {
      const imported = JSON.parse(jsonString);
      this.state = this.mergeState(this.getDefaultState(), imported);
      this.migrateState();
      this.applySettingsToManager();
      this.markDirty();
      return true;
    } catch (error) {
      console.error('Failed to import state:', error);
      return false;
    }
  }

  // ========================================================================
  // Reset/Clear
  // ========================================================================

  resetGameStats(gameId) {
    if (gameId) {
      delete this.state.games[gameId];
    } else {
      this.state.games = {};
    }
    this.markDirty();
  }

  resetAll() {
    localStorage.removeItem(this.storageKey);
    this.state = this.getDefaultState();
    this.settings.reset();
    this.dirty = false;
  }

  // ========================================================================
  // Event Listeners
  // ========================================================================

  on(path, callback) {
    if (!this.listeners.has(path)) {
      this.listeners.set(path, new Set());
    }
    this.listeners.get(path).add(callback);
    return () => this.off(path, callback);
  }

  off(path, callback) {
    if (this.listeners.has(path)) {
      this.listeners.get(path).delete(callback);
    }
  }

  emit(path, value) {
    if (this.listeners.has(path)) {
      for (const callback of this.listeners.get(path)) {
        try {
          callback(value);
        } catch (e) {
          console.error('State listener error:', e);
        }
      }
    }
  }
}