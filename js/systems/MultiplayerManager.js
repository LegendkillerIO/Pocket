/**
 * MultiplayerManager - Real-time multiplayer using Supabase Realtime
 * Handles matchmaking, game rooms, and state synchronization
 */

import { StateManager } from '../core/StateManager.js';

export class MultiplayerManager {
  constructor(stateManager, authManager, supabaseClient = null) {
    this.stateManager = stateManager;
    this.authManager = authManager;
    this.supabase = supabaseClient;

    // Connection state
    this.connected = false;
    this.connecting = false;
    this.channels = new Map();

    // Current room/game
    this.currentRoom = null;
    this.currentGame = null;
    this.roomSubscription = null;
    this.presenceSubscription = null;

    // Player info
    this.localPlayer = null;
    this.players = new Map(); // playerId -> { id, name, data, joinedAt }

    // Game state sync
    this.gameState = null;
    this.pendingState = null;
    this.stateSequence = 0;
    this.lastAckedSequence = 0;

    // Matchmaking
    this.matchmaking = false;
    this.matchmakingQueue = null;

    // Listeners
    this.listeners = new Map();

    // Reconnection
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
  }

  async initialize() {
    // Load stored multiplayer state
    const mpState = this.stateManager.getMultiplayerState();
    if (mpState.currentRoom) {
      this.currentRoom = mpState.currentRoom;
    }

    // Set up auth listener for automatic reconnection
    this.authManager.on('authStateChange', (event, user) => {
      if (event === 'SIGNED_IN' && this.settings.get('multiplayerEnabled', true)) {
        this.connect();
      } else if (event === 'SIGNED_OUT') {
        this.disconnect();
      }
    });

    // Auto-connect if authenticated
    if (this.authManager.isAuthenticated() && this.settings.get('multiplayerEnabled', true)) {
      await this.connect();
    }
  }

  get settings() {
    // We'll get settings from a global or passed reference
    return {
      get: (key, defaultValue) => {
        // This will be overridden by the main app
        return defaultValue;
      }
    };
  }

  setSettingsManager(settingsManager) {
    this.settings = settingsManager;
  }

  // ========================================================================
  // Connection Management
  // ========================================================================

  async connect() {
    if (!this.supabase) {
      console.warn('Multiplayer: No Supabase client, running in offline mode');
      this.emit('connectionChange', false, 'offline');
      return { success: false, reason: 'no-supabase' };
    }

    if (this.connected || this.connecting) {
      return { success: true, alreadyConnected: true };
    }

    if (!this.authManager.isAuthenticated()) {
      return { success: false, reason: 'not-authenticated' };
    }

    this.connecting = true;
    this.emit('connectionChange', null, 'connecting');

    try {
      // Test connection with a simple query
      const { error } = await this.supabase.from('rooms').select('id').limit(1);
      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows
        throw error;
      }

      this.connected = true;
      this.connecting = false;
      this.reconnectAttempts = 0;
      this.emit('connectionChange', true, 'connected');

      // Set up global presence channel
      this.setupPresenceChannel();

      return { success: true };
    } catch (error) {
      this.connecting = false;
      this.connected = false;
      this.emit('connectionChange', false, 'failed');
      console.error('Multiplayer connection failed:', error);
      return { success: false, reason: error.message };
    }
  }

  disconnect() {
    // Leave current room
    if (this.currentRoom) {
      this.leaveRoom();
    }

    // Clean up all channels
    for (const [name, channel] of this.channels) {
      this.supabase?.removeChannel(channel);
    }
    this.channels.clear();

    this.connected = false;
    this.connecting = false;
    this.emit('connectionChange', false, 'disconnected');
  }

  async reconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit('connectionChange', false, 'max-retries');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    this.emit('connectionChange', null, 'reconnecting', { attempt: this.reconnectAttempts, delay });

    setTimeout(() => {
      this.connect();
    }, delay);
  }

  setupPresenceChannel() {
    if (!this.supabase) {return;}

    const channelName = `presence:${this.authManager.getCurrentUser()?.id}`;
    const channel = this.supabase.channel(channelName, {
      config: { presence: { key: this.authManager.getCurrentUser()?.id } }
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        this.emit('presenceSync', state);
      })
      .on('presence', { event: 'join' }, ({ key, newPresences }) => {
        this.emit('presenceJoin', key, newPresences);
      })
      .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
        this.emit('presenceLeave', key, leftPresences);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: this.authManager.getCurrentUser()?.id,
            username: this.authManager.getCurrentUser()?.user_metadata?.username || 'Player',
            status: 'online',
            current_game: this.currentGame,
            current_room: this.currentRoom?.id
          });
        }
      });

    this.channels.set('presence', channel);
  }

  // ========================================================================
  // Room Management
  // ========================================================================

  async createRoom(gameId, options = {}) {
    if (!this.supabase) {
      return this.createLocalRoom(gameId, options);
    }

    if (!this.connected) {
      await this.connect();
    }

    const user = this.authManager.getCurrentUser();
    if (!user) {return { room: null, error: 'Not authenticated' };}

    try {
      const roomData = {
        game_id: gameId,
        host_id: user.id,
        status: 'waiting',
        max_players: options.maxPlayers || 2,
        is_private: options.isPrivate || false,
        settings: options.settings || {},
        created_at: new Date().toISOString()
      };

      const { data, error } = await this.supabase
        .from('rooms')
        .insert(roomData)
        .select()
        .single();

      if (error) {throw error;}

      return await this.joinRoom(data.id);
    } catch (error) {
      return { room: null, error: error.message };
    }
  }

  async joinRoom(roomId) {
    if (!this.supabase) {
      return this.joinLocalRoom(roomId);
    }

    const user = this.authManager.getCurrentUser();
    if (!user) {return { room: null, error: 'Not authenticated' };}

    try {
      // Check if room exists and has space
      const { data: room, error: roomError } = await this.supabase
        .from('rooms')
        .select('*, players:room_players(count)')
        .eq('id', roomId)
        .single();

      if (roomError) {throw roomError;}
      if (!room) {throw new Error('Room not found');}
      if (room.status !== 'waiting') {throw new Error('Room is not accepting players');}
      if (room.players?.[0]?.count >= room.max_players) {throw new Error('Room is full');}

      // Add player to room
      const { error: playerError } = await this.supabase
        .from('room_players')
        .insert({
          room_id: roomId,
          user_id: user.id,
          joined_at: new Date().toISOString()
        });

      if (playerError) {throw playerError;}

      // Subscribe to room changes
      return await this.subscribeToRoom(roomId);
    } catch (error) {
      return { room: null, error: error.message };
    }
  }

  async subscribeToRoom(roomId) {
    if (!this.supabase) {return { room: null, error: 'No Supabase client' };}

    // Clean up previous room subscription
    if (this.roomSubscription) {
      this.supabase.removeChannel(this.roomSubscription);
    }

    const channelName = `room:${roomId}`;
    const channel = this.supabase.channel(channelName);

    // Room state changes
    channel
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${roomId}`
      }, (payload) => this.handleRoomChange(payload))
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'room_players',
        filter: `room_id=eq.${roomId}`
      }, (payload) => this.handlePlayerChange(payload))
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'game_states',
        filter: `room_id=eq.${roomId}`
      }, (payload) => this.handleGameStateChange(payload))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.emit('roomSubscribed', roomId);
        }
      });

    this.roomSubscription = channel;
    this.channels.set(`room:${roomId}`, channel);

    // Fetch initial room state
    const { data: room } = await this.supabase
      .from('rooms')
      .select('*, players:room_players(user_id, joined_at)')
      .eq('id', roomId)
      .single();

    if (room) {
      this.currentRoom = room;
      this.setupLocalPlayer(room);
      this.stateManager.setMultiplayerState({ currentRoom: room });
      this.emit('roomJoined', room);
    }

    return { room: this.currentRoom, error: null };
  }

  setupLocalPlayer(room) {
    const user = this.authManager.getCurrentUser();
    this.localPlayer = {
      id: user.id,
      name: user.user_metadata?.username || 'Player',
      isHost: room.host_id === user.id,
      joinedAt: Date.now()
    };
    this.players.set(user.id, this.localPlayer);
  }

  async leaveRoom() {
    if (!this.currentRoom) {return;}

    const roomId = this.currentRoom.id;

    if (this.supabase && this.localPlayer) {
      try {
        await this.supabase
          .from('room_players')
          .delete()
          .eq('room_id', roomId)
          .eq('user_id', this.localPlayer.id);

        // If host leaves, close room
        if (this.localPlayer.isHost) {
          await this.supabase
            .from('rooms')
            .update({ status: 'closed' })
            .eq('id', roomId);
        }
      } catch (error) {
        console.error('Error leaving room:', error);
      }
    }

    // Clean up subscription
    if (this.roomSubscription) {
      this.supabase?.removeChannel(this.roomSubscription);
      this.roomSubscription = null;
    }
    this.channels.delete(`room:${roomId}`);

    this.currentRoom = null;
    this.currentGame = null;
    this.players.clear();
    this.localPlayer = null;
    this.stateManager.setMultiplayerState({ currentRoom: null });
    this.emit('roomLeft', roomId);
  }

  async startGame(gameId) {
    if (!this.currentRoom || !this.localPlayer?.isHost) {
      return { success: false, error: 'Not host or no room' };
    }

    try {
      const { error } = await this.supabase
        .from('rooms')
        .update({
          status: 'playing',
          game_id: gameId,
          started_at: new Date().toISOString()
        })
        .eq('id', this.currentRoom.id);

      if (error) {throw error;}

      // Initialize game state
      await this.initializeGameState(gameId);

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // ========================================================================
  // Game State Synchronization
  // ========================================================================

  async initializeGameState(gameId) {
    if (!this.supabase) {return;}

    this.currentGame = gameId;
    this.gameState = this.getInitialGameState(gameId);
    this.stateSequence = 0;

    try {
      const { error } = await this.supabase
        .from('game_states')
        .upsert({
          room_id: this.currentRoom.id,
          game_id: gameId,
          state: this.gameState,
          sequence: 0,
          updated_by: this.localPlayer.id,
          updated_at: new Date().toISOString()
        });

      if (error) {throw error;}
    } catch (error) {
      console.error('Failed to initialize game state:', error);
    }
  }

  getInitialGameState(gameId) {
    // Game-specific initial state
    const initialStates = {
      pong: { ball: { x: 0.5, y: 0.5, vx: 0.3, vy: 0.2 }, paddles: { left: 0.5, right: 0.5 }, score: { left: 0, right: 0 } },
      tetris: { board: [], currentPiece: null, nextPiece: null, score: 0, lines: 0, level: 1 },
      chess: { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moveHistory: [] },
      connect4: { board: Array(7).fill().map(() => Array(6).fill(0)), currentPlayer: 1, winner: null },
      // Add more as needed
    };
    return initialStates[gameId] || {};
  }

  sendGameState(newState) {
    if (!this.currentRoom || !this.supabase || !this.localPlayer) {return;}

    this.stateSequence++;
    this.pendingState = newState;

    // Optimistic update
    this.gameState = newState;

    this.supabase
      .from('game_states')
      .upsert({
        room_id: this.currentRoom.id,
        game_id: this.currentGame,
        state: newState,
        sequence: this.stateSequence,
        updated_by: this.localPlayer.id,
        updated_at: new Date().toISOString()
      })
      .then(({ error }) => {
        if (error) {
          console.error('Failed to send game state:', error);
          // Revert on error
          this.stateSequence--;
          this.gameState = this.pendingState;
        } else {
          this.lastAckedSequence = this.stateSequence;
          this.pendingState = null;
        }
      });
  }

  handleGameStateChange(payload) {
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      const newState = payload.new;

      // Ignore our own updates
      if (newState.updated_by === this.localPlayer?.id) {return;}

      // Apply if newer sequence
      if (newState.sequence > this.lastAckedSequence) {
        this.lastAckedSequence = newState.sequence;
        this.gameState = newState.state;
        this.emit('gameStateUpdate', newState.state, newState.sequence);
      }
    }
  }

  handleRoomChange(payload) {
    if (payload.eventType === 'UPDATE') {
      const oldStatus = this.currentRoom?.status;
      this.currentRoom = payload.new;
      this.emit('roomUpdate', this.currentRoom, oldStatus);
    } else if (payload.eventType === 'DELETE') {
      this.emit('roomClosed', this.currentRoom?.id);
      this.leaveRoom();
    }
  }

  handlePlayerChange(payload) {
    if (payload.eventType === 'INSERT') {
      const player = payload.new;
      if (player.user_id !== this.localPlayer?.id) {
        this.players.set(player.user_id, {
          id: player.user_id,
          name: `Player ${player.user_id.slice(0, 4)}`,
          joinedAt: Date.now()
        });
        this.emit('playerJoined', this.players.get(player.user_id));
      }
    } else if (payload.eventType === 'DELETE') {
      const playerId = payload.old.user_id;
      const player = this.players.get(playerId);
      this.players.delete(playerId);
      if (player) {this.emit('playerLeft', player);}
    }
  }

  getGameState() {
    return this.gameState;
  }

  getPlayers() {
    return Array.from(this.players.values());
  }

  getLocalPlayer() {
    return this.localPlayer;
  }

  // ========================================================================
  // Matchmaking
  // ========================================================================

  async findMatch(gameId, options = {}) {
    if (this.matchmaking) {return { success: false, error: 'Already matchmaking' };}

    this.matchmaking = true;
    this.matchmakingQueue = gameId;
    this.emit('matchmakingStart', gameId);

    try {
      if (this.supabase) {
        return await this.findMatchOnline(gameId, options);
      } else {
        return this.findMatchOffline(gameId);
      }
    } catch (error) {
      this.matchmaking = false;
      this.emit('matchmakingError', error.message);
      return { success: false, error: error.message };
    }
  }

  async findMatchOnline(gameId, options) {
    // Try to find existing waiting room
    const { data: rooms } = await this.supabase
      .from('rooms')
      .select('*')
      .eq('game_id', gameId)
      .eq('status', 'waiting')
      .eq('is_private', false)
      .lt('players_count', options.maxPlayers || 2)
      .order('created_at', { ascending: true })
      .limit(1);

    if (rooms && rooms.length > 0) {
      const result = await this.joinRoom(rooms[0].id);
      if (result.room) {
        this.matchmaking = false;
        this.emit('matchmakingFound', result.room);
        return { success: true, room: result.room };
      }
    }

    // Create new room and wait
    const result = await this.createRoom(gameId, options);
    if (result.room) {
      // Wait for opponent with timeout
      const timeout = options.timeout || 30000;
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Matchmaking timeout')), timeout)
      );

      const joinPromise = new Promise((resolve) => {
        const unsub = this.on('playerJoined', (player) => {
          unsub();
          resolve(this.currentRoom);
        });
      });

      try {
        await Promise.race([joinPromise, timeoutPromise]);
        this.matchmaking = false;
        this.emit('matchmakingFound', this.currentRoom);
        return { success: true, room: this.currentRoom };
      } catch (error) {
        await this.leaveRoom();
        throw error;
      }
    }

    throw new Error('Failed to create room');
  }

  findMatchOffline(gameId) {
    // Simulate local matchmaking
    return new Promise((resolve) => {
      setTimeout(() => {
        this.matchmaking = false;
        const mockRoom = {
          id: 'local_' + Date.now(),
          game_id: gameId,
          status: 'playing',
          players: [
            this.localPlayer,
            { id: 'bot_1', name: 'CPU', isBot: true }
          ]
        };
        this.currentRoom = mockRoom;
        this.currentGame = gameId;
        this.initializeGameState(gameId);
        this.emit('matchmakingFound', mockRoom);
        resolve({ success: true, room: mockRoom });
      }, 1000);
    });
  }

  cancelMatchmaking() {
    this.matchmaking = false;
    this.matchmakingQueue = null;
    if (this.currentRoom && this.currentRoom.status === 'waiting') {
      this.leaveRoom();
    }
    this.emit('matchmakingCancelled');
  }

  // ========================================================================
  // Match History
  // ========================================================================

  async saveMatchResult(result) {
    const match = {
      room_id: this.currentRoom?.id,
      game_id: this.currentGame,
      players: this.getPlayers().map(p => ({
        user_id: p.id,
        name: p.name,
        score: result.scores?.[p.id] || 0,
        won: result.winner === p.id
      })),
      winner: result.winner,
      duration: result.duration,
      ended_at: new Date().toISOString()
    };

    if (this.supabase) {
      try {
        await this.supabase.from('matches').insert(match);
      } catch (error) {
        console.error('Failed to save match:', error);
      }
    }

    // Save locally
    this.stateManager.addMatchToHistory(match);
    this.emit('matchSaved', match);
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
          console.error(`MultiplayerManager ${event} listener error:`, e);
        }
      }
    }
  }

  // ========================================================================
  // Local/Offline Mode
  // ========================================================================

  createLocalRoom(gameId, options) {
    const roomId = 'local_' + Date.now();
    const room = {
      id: roomId,
      game_id: gameId,
      status: 'waiting',
      host_id: this.localPlayer?.id || 'local',
      max_players: options.maxPlayers || 2,
      is_private: options.isPrivate || false,
      settings: options.settings || {},
      created_at: new Date().toISOString()
    };
    this.currentRoom = room;
    this.setupLocalPlayer(room);
    this.emit('roomJoined', room);
    return { room, error: null };
  }

  joinLocalRoom(roomId) {
    // For local mode, just join the current room
    if (this.currentRoom && this.currentRoom.id === roomId) {
      return { room: this.currentRoom, error: null };
    }
    return { room: null, error: 'Room not found' };
  }

  isConnected() {
    return this.connected;
  }

  isInRoom() {
    return !!this.currentRoom;
  }

  getCurrentRoom() {
    return this.currentRoom;
  }
}