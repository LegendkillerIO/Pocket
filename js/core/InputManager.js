/**
 * InputManager - Unified input handling for keyboard, virtual controls, and gamepad
 */

export class InputManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;

    // Input state
    this.keys = new Set();
    this.keysPressed = new Set();
    this.keysReleased = new Set();
    this.mouse = { x: 0, y: 0, down: false, pressed: false, released: false };
    this.touches = new Map();
    this.gamepads = [];

    // Virtual control state
    this.virtualButtons = new Set();
    this.virtualButtonsPressed = new Set();
    this.virtualButtonsReleased = new Set();
    this.virtualJoystick = { x: 0, y: 0, active: false };

    // Input mappings (game action -> input sources)
    this.mappings = new Map();

    // Default mappings
    this.defaultMappings = {
      up: ['ArrowUp', 'KeyW', 'dpad-up'],
      down: ['ArrowDown', 'KeyS', 'dpad-down'],
      left: ['ArrowLeft', 'KeyA', 'dpad-left'],
      right: ['ArrowRight', 'KeyD', 'dpad-right'],
      a: ['KeyZ', 'Space', 'action-a'],
      b: ['KeyX', 'ShiftLeft', 'action-b'],
      start: ['Enter', 'KeyP', 'start'],
      select: ['Backspace', 'KeyO', 'select'],
      menu: ['Escape', 'KeyM', 'menu']
    };

    // Initialize mappings from defaults
    for (const [action, sources] of Object.entries(this.defaultMappings)) {
      this.mappings.set(action, [...sources]);
    }

    // Custom mappings from settings
    this.loadCustomMappings();

    // Bind event listeners
    this.bindEvents();

    // Virtual control elements
    this.virtualElements = {};
  }

  bindEvents() {
    // Keyboard
    window.addEventListener('keydown', (e) => this.handleKeyDown(e));
    window.addEventListener('keyup', (e) => this.handleKeyUp(e));

    // Mouse
    this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
    this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
    this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Touch
    this.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e), { passive: false });
    this.canvas.addEventListener('touchend', (e) => this.handleTouchEnd(e), { passive: false });
    this.canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e), { passive: false });
    this.canvas.addEventListener('touchcancel', (e) => this.handleTouchCancel(e), { passive: false });

    // Gamepad
    window.addEventListener('gamepadconnected', (e) => this.handleGamepadConnected(e));
    window.addEventListener('gamepaddisconnected', (e) => this.handleGamepadDisconnected(e));

    // Prevent default scroll on game canvas
    this.canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  }

  // Keyboard handlers
  handleKeyDown(e) {
    const code = e.code;
    if (!this.keys.has(code)) {
      this.keysPressed.add(code);
    }
    this.keys.add(code);

    // Prevent default for game keys
    if (this.isGameKey(code)) {
      e.preventDefault();
    }
  }

  handleKeyUp(e) {
    const code = e.code;
    this.keys.delete(code);
    this.keysReleased.add(code);
  }

  // Mouse handlers
  handleMouseDown(e) {
    this.mouse.down = true;
    this.mouse.pressed = true;
    this.updateMousePosition(e);
  }

  handleMouseUp(e) {
    this.mouse.down = false;
    this.mouse.released = true;
    this.updateMousePosition(e);
  }

  handleMouseMove(e) {
    this.updateMousePosition(e);
  }

  updateMousePosition(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - rect.left;
    this.mouse.y = e.clientY - rect.top;
  }

  // Touch handlers
  handleTouchStart(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      const rect = this.canvas.getBoundingClientRect();
      const touchInfo = {
        id: touch.identifier,
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
        startX: touch.clientX - rect.left,
        startY: touch.clientY - rect.top,
        startTime: Date.now(),
        moved: false
      };
      this.touches.set(touch.identifier, touchInfo);
    }
  }

  handleTouchEnd(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      const touchInfo = this.touches.get(touch.identifier);
      if (touchInfo) {
        touchInfo.ended = true;
        touchInfo.endTime = Date.now();
        // Keep for one frame to detect taps
        setTimeout(() => this.touches.delete(touch.identifier), 0);
      }
    }
  }

  handleTouchMove(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      const touchInfo = this.touches.get(touch.identifier);
      if (touchInfo) {
        const rect = this.canvas.getBoundingClientRect();
        touchInfo.x = touch.clientX - rect.left;
        touchInfo.y = touch.clientY - rect.top;
        const dx = touchInfo.x - touchInfo.startX;
        const dy = touchInfo.y - touchInfo.startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
          touchInfo.moved = true;
        }
      }
    }
  }

  handleTouchCancel(e) {
    e.preventDefault();
    for (const touch of e.changedTouches) {
      this.touches.delete(touch.identifier);
    }
  }

  // Gamepad handlers
  handleGamepadConnected(e) {
    console.log('Gamepad connected:', e.gamepad.id);
    this.gamepads[e.gamepad.index] = e.gamepad;
  }

  handleGamepadDisconnected(e) {
    console.log('Gamepad disconnected:', e.gamepad.id);
    delete this.gamepads[e.gamepad.index];
  }

  // Update gamepad state
  updateGamepads() {
    const gamepads = navigator.getGamepads();
    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i];
      if (gp) {
        this.gamepads[i] = gp;
      }
    }
  }

  // Virtual control methods
  setVirtualButton(button, pressed) {
    const wasPressed = this.virtualButtons.has(button);
    if (pressed && !wasPressed) {
      this.virtualButtons.add(button);
      this.virtualButtonsPressed.add(button);
    } else if (!pressed && wasPressed) {
      this.virtualButtons.delete(button);
      this.virtualButtonsReleased.add(button);
    }
  }

  setVirtualJoystick(x, y, active) {
    this.virtualJoystick.x = Math.max(-1, Math.min(1, x));
    this.virtualJoystick.y = Math.max(-1, Math.min(1, y));
    this.virtualJoystick.active = active;

    // Map joystick to dpad actions
    const threshold = 0.3;
    this.setVirtualButton('dpad-up', active && this.virtualJoystick.y < -threshold);
    this.setVirtualButton('dpad-down', active && this.virtualJoystick.y > threshold);
    this.setVirtualButton('dpad-left', active && this.virtualJoystick.x < -threshold);
    this.setVirtualButton('dpad-right', active && this.virtualJoystick.x > threshold);
  }

  // Check if a game action is currently pressed
  isPressed(action) {
    const sources = this.mappings.get(action);
    if (!sources) {return false;}

    for (const source of sources) {
      if (this.isSourcePressed(source)) {
        return true;
      }
    }
    return false;
  }

  // Check if a game action was just pressed this frame
  wasPressed(action) {
    const sources = this.mappings.get(action);
    if (!sources) {return false;}

    for (const source of sources) {
      if (this.wasSourcePressed(source)) {
        return true;
      }
    }
    return false;
  }

  // Check if a game action was just released this frame
  wasReleased(action) {
    const sources = this.mappings.get(action);
    if (!sources) {return false;}

    for (const source of sources) {
      if (this.wasSourceReleased(source)) {
        return true;
      }
    }
    return false;
  }

  // Get analog value for an action (-1 to 1)
  getAxis(action) {
    const sources = this.mappings.get(action);
    if (!sources) {return 0;}

    // Check virtual joystick first
    if (this.virtualJoystick.active && sources.some(s => s.startsWith('dpad-'))) {
      if (action === 'horizontal') {return this.virtualJoystick.x;}
      if (action === 'vertical') {return this.virtualJoystick.y;}
    }

    // Check gamepad axes
    for (const gp of this.gamepads) {
      if (!gp) {continue;}

      // Left stick
      if (action === 'horizontal' && Math.abs(gp.axes[0]) > 0.1) {return gp.axes[0];}
      if (action === 'vertical' && Math.abs(gp.axes[1]) > 0.1) {return gp.axes[1];}
    }

    // Digital axis from buttons
    let value = 0;
    const positiveSources = sources.filter(s => !s.endsWith('-left') && !s.endsWith('-up'));
    const negativeSources = sources.filter(s => s.endsWith('-left') || s.endsWith('-up'));

    for (const source of positiveSources) {
      if (this.isSourcePressed(source)) {value = Math.max(value, 1);}
    }
    for (const source of negativeSources) {
      if (this.isSourcePressed(source)) {value = Math.min(value, -1);}
    }

    return value;
  }

  // Check if a specific input source is pressed
  isSourcePressed(source) {
    // Keyboard
    if (this.keys.has(source)) {return true;}

    // Virtual buttons
    if (this.virtualButtons.has(source)) {return true;}

    // Gamepad buttons
    if (this.isGamepadButtonPressed(source)) {return true;}

    return false;
  }

  wasSourcePressed(source) {
    if (this.keysPressed.has(source)) {return true;}
    if (this.virtualButtonsPressed.has(source)) {return true;}
    return false;
  }

  wasSourceReleased(source) {
    if (this.keysReleased.has(source)) {return true;}
    if (this.virtualButtonsReleased.has(source)) {return true;}
    return false;
  }

  isGamepadButtonPressed(buttonName) {
    const buttonMap = {
      'a': 0, 'b': 1, 'x': 2, 'y': 3,
      'lb': 4, 'rb': 5, 'lt': 6, 'rt': 7,
      'select': 8, 'start': 9,
      'dpad-up': 12, 'dpad-down': 13, 'dpad-left': 14, 'dpad-right': 15
    };

    const index = buttonMap[buttonName];
    if (index === undefined) {return false;}

    for (const gp of this.gamepads) {
      if (gp && gp.buttons[index] && gp.buttons[index].pressed) {
        return true;
      }
    }
    return false;
  }

  isGameKey(code) {
    const gameKeys = [
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'KeyW', 'KeyA', 'KeyS', 'KeyD',
      'Space', 'Enter', 'Escape', 'Backspace',
      'KeyZ', 'KeyX', 'KeyP', 'KeyM', 'KeyO',
      'ShiftLeft', 'ShiftRight'
    ];
    return gameKeys.includes(code);
  }

  // Update - call once per frame
  update() {
    // Clear frame-specific states
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.virtualButtonsPressed.clear();
    this.virtualButtonsReleased.clear();
    this.mouse.pressed = false;
    this.mouse.released = false;

    // Update gamepad state
    this.updateGamepads();
  }

  // Mapping management
  setMapping(action, sources) {
    this.mappings.set(action, Array.isArray(sources) ? sources : [sources]);
  }

  getMapping(action) {
    return this.mappings.get(action) || [];
  }

  loadCustomMappings() {
    try {
      const custom = this.settings.get('inputMappings');
      if (custom) {
        for (const [action, sources] of Object.entries(custom)) {
          this.mappings.set(action, sources);
        }
      }
    } catch (e) {
      console.warn('Failed to load custom input mappings:', e);
    }
  }

  saveCustomMappings() {
    const custom = {};
    for (const [action, sources] of this.mappings) {
      // Only save if different from defaults
      const defaults = this.defaultMappings[action];
      if (!defaults || JSON.stringify(sources) !== JSON.stringify(defaults)) {
        custom[action] = sources;
      }
    }
    this.settings.set('inputMappings', custom);
  }

  resetMappings() {
    this.mappings.clear();
    for (const [action, sources] of Object.entries(this.defaultMappings)) {
      this.mappings.set(action, [...sources]);
    }
    this.settings.delete('inputMappings');
  }

  // Virtual control element registration
  registerVirtualElement(name, element) {
    this.virtualElements[name] = element;
  }

  getVirtualElement(name) {
    return this.virtualElements[name];
  }

  // Touch helpers for games
  getTouches() {
    return Array.from(this.touches.values()).filter(t => !t.ended);
  }

  getTap() {
    for (const touch of this.touches.values()) {
      if (touch.ended && !touch.moved && (touch.endTime - touch.startTime) < 300) {
        return { x: touch.x, y: touch.y };
      }
    }
    return null;
  }

  // Cleanup
  destroy() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
    // Canvas listeners removed automatically when canvas is removed
  }
}