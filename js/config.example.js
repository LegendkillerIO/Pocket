/**
 * Pocket - YAB Handheld Configuration Template
 *
 * Copy this file to js/config.js and fill in your Supabase credentials.
 * The config.js file is gitignored and will not be committed.
 *
 * For local development without Supabase, you can leave these as empty strings
 * and the app will use offline-only mode.
 */

export const SUPABASE_CONFIG = {
  // Your Supabase project URL (e.g., https://xxxxxxxx.supabase.co)
  url: '',

  // Your Supabase anon/public key
  anonKey: '',

  // Optional: Custom auth redirect URL for OAuth
  authRedirectUrl: ''
};

export const APP_CONFIG = {
  // App name displayed in UI
  name: 'Pocket - YAB Handheld',

  // Version (updated automatically during build)
  version: '1.0.0',

  // Enable debug logging
  debug: false,

  // Default theme
  defaultTheme: 'default',

  // Default skin
  defaultSkin: 'default',

  // Feature flags
  features: {
    multiplayer: true,
    auth: true,
    leaderboards: true,
    achievements: true,
    cloudSave: true
  }
};

export const GAME_CONFIG = {
  // Default game settings
  defaults: {
    difficulty: 'medium',
    soundEnabled: true,
    musicEnabled: true,
    vibrationEnabled: true,
    showFPS: false
  },

  // Game-specific settings
  games: {
    tictactoe: { aiDifficulty: 'medium' },
    connect4: { aiDifficulty: 'medium' },
    chess: { aiDifficulty: 'medium', showValidMoves: true },
    gomoku: { aiDifficulty: 'medium' },
    reversi: { aiDifficulty: 'medium', showValidMoves: true }
  }
};

export default {
  SUPABASE_CONFIG,
  APP_CONFIG,
  GAME_CONFIG
};