/**
 * AuthManager - Authentication and user management with Supabase
 * Supports email/password, OAuth, and anonymous auth
 */

import { StateManager } from '../core/StateManager.js';

export class AuthManager {
  constructor(stateManager, settings, supabaseClient = null) {
    this.stateManager = stateManager;
    this.settings = settings;
    this.supabase = supabaseClient;
    this.listeners = new Map();
    this.currentUser = null;
    this.session = null;
  }

  async initialize() {
    // Load stored session
    const auth = this.stateManager.getAuth();
    if (auth.userId && auth.sessionToken) {
      this.currentUser = { id: auth.userId, email: auth.email };
      this.session = { access_token: auth.sessionToken, refresh_token: auth.refreshToken };
      this.emit('authStateChange', 'SIGNED_IN', this.currentUser);
    }

    // If Supabase client available, set up auth listener
    if (this.supabase) {
      this.setupSupabaseListener();
    }
  }

  setupSupabaseListener() {
    this.supabase.auth.onAuthStateChange((event, session) => {
      this.handleAuthStateChange(event, session);
    });
  }

  handleAuthStateChange(event, session) {
    switch (event) {
      case 'SIGNED_IN':
        this.currentUser = session.user;
        this.session = session;
        this.saveSession(session);
        this.emit('authStateChange', 'SIGNED_IN', session.user);
        break;
      case 'SIGNED_OUT':
        this.currentUser = null;
        this.session = null;
        this.clearSession();
        this.emit('authStateChange', 'SIGNED_OUT', null);
        break;
      case 'TOKEN_REFRESHED':
        this.session = session;
        this.saveSession(session);
        this.emit('authStateChange', 'TOKEN_REFRESHED', session.user);
        break;
      case 'USER_UPDATED':
        this.currentUser = session.user;
        this.emit('authStateChange', 'USER_UPDATED', session.user);
        break;
    }
  }

  saveSession(session) {
    this.stateManager.setAuth({
      userId: session.user.id,
      email: session.user.email,
      sessionToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresAt: session.expires_at ? session.expires_at * 1000 : null
    });
    this.stateManager.flush();
  }

  clearSession() {
    this.stateManager.clearAuth();
    this.stateManager.flush();
  }

  // ========================================================================
  // Email/Password Authentication
  // ========================================================================

  async signUp(email, password, metadata = {}) {
    if (!this.supabase) {
      return this.offlineSignUp(email, password, metadata);
    }

    try {
      const { data, error } = await this.supabase.auth.signUp({
        email,
        password,
        options: { data: metadata }
      });

      if (error) {throw error;}

      if (data.session) {
        this.saveSession(data.session);
      }

      return { user: data.user, session: data.session, error: null };
    } catch (error) {
      return { user: null, session: null, error: error.message };
    }
  }

  async signIn(email, password) {
    if (!this.supabase) {
      return this.offlineSignIn(email, password);
    }

    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) {throw error;}

      if (data.session) {
        this.saveSession(data.session);
      }

      return { user: data.user, session: data.session, error: null };
    } catch (error) {
      return { user: null, session: null, error: error.message };
    }
  }

  async signOut() {
    if (!this.supabase) {
      this.clearSession();
      this.emit('authStateChange', 'SIGNED_OUT', null);
      return { error: null };
    }

    try {
      const { error } = await this.supabase.auth.signOut();
      if (error) {throw error;}
      return { error: null };
    } catch (error) {
      return { error: error.message };
    }
  }

  async resetPassword(email) {
    if (!this.supabase) {
      return { error: 'Password reset requires online mode' };
    }

    try {
      const { error } = await this.supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
      });
      return { error: error?.message || null };
    } catch (error) {
      return { error: error.message };
    }
  }

  async updatePassword(newPassword) {
    if (!this.supabase) {
      return { error: 'Password update requires online mode' };
    }

    try {
      const { error } = await this.supabase.auth.updateUser({ password: newPassword });
      return { error: error?.message || null };
    } catch (error) {
      return { error: error.message };
    }
  }

  // ========================================================================
  // OAuth Authentication
  // ========================================================================

  async signInWithOAuth(provider, options = {}) {
    if (!this.supabase) {
      return { error: 'OAuth requires online mode' };
    }

    const providers = ['github', 'google', 'discord', 'apple'];
    if (!providers.includes(provider)) {
      return { error: `Unsupported provider: ${provider}` };
    }

    try {
      const { data, error } = await this.supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
          ...options
        }
      });

      if (error) {throw error;}
      return { url: data.url, error: null };
    } catch (error) {
      return { url: null, error: error.message };
    }
  }

  // ========================================================================
  // Anonymous Authentication (for offline/guest play)
  // ========================================================================

  async signInAnonymously() {
    if (!this.supabase) {
      return this.offlineAnonymousSignIn();
    }

    try {
      const { data, error } = await this.supabase.auth.signInAnonymously();
      if (error) {throw error;}

      if (data.session) {
        this.saveSession(data.session);
      }

      return { user: data.user, session: data.session, error: null };
    } catch (error) {
      return { user: null, session: null, error: error.message };
    }
  }

  // ========================================================================
  // Offline/Fallback Authentication
  // ========================================================================

  async offlineSignUp(email, password, metadata = {}) {
    // Simple offline auth using localStorage with hashed passwords
    const users = this.getOfflineUsers();
    const normalizedEmail = email.toLowerCase().trim();

    if (users[normalizedEmail]) {
      return { user: null, session: null, error: 'Email already registered' };
    }

    // Hash password using Web Crypto API (PBKDF2)
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await this.hashPassword(password, salt);

    const userId = 'offline_' + crypto.randomUUID();
    const user = {
      id: userId,
      email: normalizedEmail,
      passwordHash: Array.from(hash),
      salt: Array.from(salt),
      metadata,
      createdAt: Date.now(),
      isAnonymous: false
    };

    users[normalizedEmail] = user;
    this.saveOfflineUsers(users);

    const session = {
      access_token: 'offline_' + crypto.randomUUID(),
      refresh_token: 'offline_' + crypto.randomUUID(),
      expires_at: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60,
      user
    };

    this.currentUser = { id: userId, email: normalizedEmail, ...metadata };
    this.session = session;
    this.saveSession(session);

    return { user: this.currentUser, session, error: null };
  }

  async offlineSignIn(email, password) {
    const users = this.getOfflineUsers();
    const normalizedEmail = email.toLowerCase().trim();
    const user = users[normalizedEmail];

    if (!user) {
      return { user: null, session: null, error: 'Invalid email or password' };
    }

    const hash = await this.hashPassword(password, new Uint8Array(user.salt));
    const match = this.compareHashes(hash, new Uint8Array(user.passwordHash));

    if (!match) {
      return { user: null, session: null, error: 'Invalid email or password' };
    }

    const session = {
      access_token: 'offline_' + crypto.randomUUID(),
      refresh_token: 'offline_' + crypto.randomUUID(),
      expires_at: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60,
      user
    };

    this.currentUser = { id: user.id, email: user.email, ...user.metadata };
    this.session = session;
    this.saveSession(session);

    return { user: this.currentUser, session, error: null };
  }

  async offlineAnonymousSignIn() {
    const userId = 'anon_' + crypto.randomUUID();
    const user = {
      id: userId,
      email: `anonymous_${userId.slice(0, 8)}@local`,
      isAnonymous: true,
      createdAt: Date.now()
    };

    const session = {
      access_token: 'offline_' + crypto.randomUUID(),
      refresh_token: 'offline_' + crypto.randomUUID(),
      expires_at: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
      user
    };

    this.currentUser = user;
    this.session = session;
    this.saveSession(session);

    return { user, session, error: null };
  }

  // ========================================================================
  // Password Hashing (Web Crypto API - PBKDF2)
  // ========================================================================

  async hashPassword(password, salt) {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const hash = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt,
        iterations: 100000,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    return new Uint8Array(hash);
  }

  compareHashes(hash1, hash2) {
    if (hash1.length !== hash2.length) {return false;}
    let result = 0;
    for (let i = 0; i < hash1.length; i++) {
      result |= hash1[i] ^ hash2[i];
    }
    return result === 0;
  }

  getOfflineUsers() {
    try {
      const stored = localStorage.getItem('yab-handheld-offline-users');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  }

  saveOfflineUsers(users) {
    try {
      localStorage.setItem('yab-handheld-offline-users', JSON.stringify(users));
    } catch (e) {
      console.error('Failed to save offline users:', e);
    }
  }

  // ========================================================================
  // User Profile
  // ========================================================================

  async updateProfile(updates) {
    if (!this.currentUser) {
      return { error: 'Not authenticated' };
    }

    if (this.supabase && this.session) {
      try {
        const { data, error } = await this.supabase.auth.updateUser({ data: updates });
        if (error) {throw error;}
        this.currentUser = { ...this.currentUser, ...data.user.user_metadata };
        return { user: this.currentUser, error: null };
      } catch (error) {
        return { user: null, error: error.message };
      }
    } else {
      // Offline update
      this.currentUser = { ...this.currentUser, ...updates };
      const users = this.getOfflineUsers();
      if (users[this.currentUser.email]) {
        users[this.currentUser.email].metadata = { ...users[this.currentUser.email].metadata, ...updates };
        this.saveOfflineUsers(users);
      }
      return { user: this.currentUser, error: null };
    }
  }

  getCurrentUser() {
    return this.currentUser;
  }

  getSession() {
    return this.session;
  }

  isAuthenticated() {
    return !!this.currentUser;
  }

  isAnonymous() {
    return this.currentUser?.isAnonymous === true;
  }

  isOnline() {
    return !!this.supabase && !!this.session?.access_token?.startsWith('offline_') === false;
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
          console.error(`AuthManager ${event} listener error:`, e);
        }
      }
    }
  }
}