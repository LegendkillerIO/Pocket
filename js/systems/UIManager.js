// https://vite-pwa-Plugin.js.org/guide/ssr/#important
/* eslint-env browser */

export class UIManager {
  constructor(gameEngine) {
    this.gameEngine = gameEngine;
    this.overlay = null;
    this.elements = new Map();
    this.focusStack = [];
    this.modalStack = [];
    this.notifications = [];
    this.tooltips = new Map();
    this.listeners = new Map();

    // Animation state
    this.animations = new Map();

    // Create overlay container
    this.createOverlay();
  }

  createOverlay() {
    this.overlay = document.createElement('div');
    this.overlay.id = 'ui-overlay';
    this.overlay.style.cssText = `
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      pointer-events: none;
      z-index: 1000;
      font-family: inherit;
    `;

    // Create layers
    this.layers = {
      background: this.createLayer('ui-background'),
      main: this.createLayer('ui-main'),
      modal: this.createLayer('ui-modal'),
      notification: this.createLayer('ui-notification'),
      tooltip: this.createLayer('ui-tooltip'),
      debug: this.createLayer('ui-debug')
    };

    for (const layer of Object.values(this.layers)) {
      this.overlay.appendChild(layer);
    }

    document.body.appendChild(this.overlay);
  }

  createLayer(className) {
    const layer = document.createElement('div');
    layer.className = className;
    layer.style.cssText = `
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    `;
    return layer;
  }

  // ========================================================================
  // Element Management
  // ========================================================================

  createElement(tag, options = {}) {
    const el = document.createElement(tag);

    // Apply styles
    if (options.style) {
      Object.assign(el.style, options.style);
    }

    // Apply attributes
    if (options.attributes) {
      for (const [key, value] of Object.entries(options.attributes)) {
        el.setAttribute(key, value);
      }
    }

    // Apply classes
    if (options.class) {
      el.className = options.class;
    }

    // Apply text content
    if (options.text !== undefined) {
      el.textContent = options.text;
    }

    // Apply HTML content
    if (options.html !== undefined) {
      el.innerHTML = options.html;
    }

    // Event listeners
    if (options.on) {
      for (const [event, handler] of Object.entries(options.on)) {
        el.addEventListener(event, handler);
      }
    }

    // Make focusable if interactive
    if (options.focusable) {
      el.tabIndex = 0;
      el.style.pointerEvents = 'auto';
    }

    return el;
  }

  addElement(id, element, layer = 'main') {
    if (this.elements.has(id)) {
      this.removeElement(id);
    }

    this.elements.set(id, { element, layer, visible: true });

    // Add to appropriate layer
    if (this.layers[layer]) {
      this.layers[layer].appendChild(element);
      // Enable pointer events for this element
      element.style.pointerEvents = 'auto';
    }

    return element;
  }

  removeElement(id) {
    const entry = this.elements.get(id);
    if (entry) {
      entry.element.remove();
      this.elements.delete(id);
    }
  }

  getElement(id) {
    return this.elements.get(id)?.element || null;
  }

  showElement(id) {
    const entry = this.elements.get(id);
    if (entry) {
      entry.visible = true;
      entry.element.style.display = '';
    }
  }

  hideElement(id) {
    const entry = this.elements.get(id);
    if (entry) {
      entry.visible = false;
      entry.element.style.display = 'none';
    }
  }

  setElementStyle(id, styles) {
    const entry = this.elements.get(id);
    if (entry) {
      Object.assign(entry.element.style, styles);
    }
  }

  // ========================================================================
  // Common UI Components
  // ========================================================================

  createButton(id, text, onClick, options = {}) {
    const btn = this.createElement('button', {
      class: `ui-button ${options.class || ''}`,
      text,
      style: {
        padding: '12px 24px',
        fontSize: '16px',
        fontFamily: 'inherit',
        border: '2px solid var(--color-border)',
        borderRadius: '4px',
        background: 'var(--color-surface)',
        color: 'var(--color-text)',
        cursor: 'pointer',
        transition: 'all 0.1s ease',
        minWidth: '120px',
        ...options.style
      },
      on: {
        click: onClick,
        mouseenter: () => btn.style.background = 'var(--color-surface-hover)',
        mouseleave: () => btn.style.background = 'var(--color-surface)',
        ...options.on
      },
      focusable: true,
      attributes: {
        'aria-label': options.ariaLabel || text,
        ...options.attributes
      }
    });

    this.addElement(id, btn, options.layer || 'main');
    return btn;
  }

  createLabel(id, text, options = {}) {
    const label = this.createElement('div', {
      class: `ui-label ${options.class || ''}`,
      text,
      style: {
        fontSize: options.fontSize || '16px',
        color: options.color || 'var(--color-text)',
        textAlign: options.align || 'center',
        fontWeight: options.bold ? 'bold' : 'normal',
        ...options.style
      },
      attributes: options.attributes
    });

    this.addElement(id, label, options.layer || 'main');
    return label;
  }

  createPanel(id, options = {}) {
    const panel = this.createElement('div', {
      class: `ui-panel ${options.class || ''}`,
      style: {
        padding: '24px',
        background: 'var(--color-surface)',
        border: '2px solid var(--color-border)',
        borderRadius: '8px',
        boxShadow: 'var(--shadow-lg)',
        maxWidth: options.maxWidth || '90vw',
        maxHeight: options.maxHeight || '90vh',
        overflow: 'auto',
        ...options.style
      },
      attributes: {
        role: 'dialog',
        'aria-modal': options.modal ? 'true' : 'false',
        'aria-label': options.title || 'Panel',
        ...options.attributes
      }
    });

    if (options.title) {
      const title = this.createElement('h2', {
        text: options.title,
        style: {
          margin: '0 0 16px 0',
          fontSize: '20px',
          color: 'var(--color-text)',
          borderBottom: '1px solid var(--color-border)',
          paddingBottom: '12px'
        }
      });
      panel.appendChild(title);
    }

    this.addElement(id, panel, options.layer || (options.modal ? 'modal' : 'main'));

    // If modal, add to modal stack
    if (options.modal) {
      this.modalStack.push(id);
      this.updateModalFocus();
    }

    return panel;
  }

  createMenu(id, items, options = {}) {
    const container = this.createElement('div', {
      class: `ui-menu ${options.class || ''}`,
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: options.gap || '8px',
        alignItems: 'center',
        ...options.style
      }
    });

    items.forEach((item, index) => {
      const btn = this.createElement('button', {
        class: 'ui-menu-item',
        text: item.label,
        style: {
          padding: '12px 32px',
          fontSize: '18px',
          fontFamily: 'inherit',
          border: '2px solid var(--color-border)',
          borderRadius: '4px',
          background: 'var(--color-surface)',
          color: 'var(--color-text)',
          cursor: 'pointer',
          transition: 'all 0.1s ease',
          minWidth: '200px',
          textAlign: 'center'
        },
        on: {
          click: () => {
            if (item.action) {item.action();}
            if (item.close !== false) {this.closeMenu(id);}
          },
          mouseenter: (e) => {
            e.target.style.background = 'var(--color-surface-hover)';
            e.target.style.borderColor = 'var(--color-primary)';
            this.setFocusedItem(id, index);
          },
          mouseleave: (e) => {
            e.target.style.background = 'var(--color-surface)';
            e.target.style.borderColor = 'var(--color-border)';
          }
        },
        focusable: true,
        attributes: { 'data-index': index }
      });
      container.appendChild(btn);
    });

    this.addElement(id, container, options.layer || 'main');
    return container;
  }

  createProgressBar(id, value, max, options = {}) {
    const container = this.createElement('div', {
      class: 'ui-progress',
      style: {
        width: options.width || '200px',
        height: options.height || '16px',
        background: 'var(--color-background)',
        border: '2px solid var(--color-border)',
        borderRadius: '8px',
        overflow: 'hidden',
        ...options.style
      }
    });

    const fill = this.createElement('div', {
      style: {
        width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`,
        height: '100%',
        background: options.color || 'var(--color-primary)',
        transition: 'width 0.3s ease',
        borderRadius: '6px'
      }
    });

    container.appendChild(fill);
    this.addElement(id, container, options.layer || 'main');

    return {
      element: container,
      setValue: (v, m = max) => {
        fill.style.width = `${Math.max(0, Math.min(100, (v / m) * 100))}%`;
      }
    };
  }

  createSlider(id, value, min, max, onChange, options = {}) {
    const container = this.createElement('div', {
      class: 'ui-slider',
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        width: options.width || '300px',
        ...options.style
      }
    });

    const label = this.createElement('span', {
      text: options.label || '',
      style: { minWidth: '80px', textAlign: 'right' }
    });

    const input = this.createElement('input', {
      attributes: {
        type: 'range',
        min,
        max,
        step: options.step || 1,
        value
      },
      style: {
        flex: 1,
        accentColor: 'var(--color-primary)'
      },
      on: {
        input: (e) => onChange(Number(e.target.value))
      }
    });

    const valueLabel = this.createElement('span', {
      text: String(value),
      style: { minWidth: '40px', textAlign: 'left' }
    });

    input.addEventListener('input', (e) => {
      valueLabel.textContent = e.target.value;
    });

    container.appendChild(label);
    container.appendChild(input);
    container.appendChild(valueLabel);

    this.addElement(id, container, options.layer || 'main');

    return {
      element: container,
      setValue: (v) => { input.value = v; valueLabel.textContent = v; }
    };
  }

  createToggle(id, checked, onChange, options = {}) {
    const container = this.createElement('label', {
      class: 'ui-toggle',
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        cursor: 'pointer',
        ...options.style
      }
    });

    const checkbox = this.createElement('input', {
      attributes: { type: 'checkbox', checked },
      style: {
        width: '20px',
        height: '20px',
        accentColor: 'var(--color-primary)',
        cursor: 'pointer'
      },
      on: {
        change: (e) => onChange(e.target.checked)
      }
    });

    const label = this.createElement('span', {
      text: options.label || '',
      style: { fontSize: '16px' }
    });

    container.appendChild(checkbox);
    container.appendChild(label);

    this.addElement(id, container, options.layer || 'main');

    return {
      element: container,
      setChecked: (v) => { checkbox.checked = v; }
    };
  }

  // ========================================================================
  // Modal/Dialog Management
  // ========================================================================

  showModal(id, content, options = {}) {
    const panel = this.createPanel(id, {
      title: options.title,
      modal: true,
      maxWidth: options.maxWidth || '500px',
      class: 'ui-modal-panel'
    });

    if (typeof content === 'string') {
      panel.innerHTML += content;
    } else if (content instanceof HTMLElement) {
      panel.appendChild(content);
    }

    // Add close button if not provided
    if (!options.noCloseBtn) {
      const closeBtn = this.createElement('button', {
        text: '×',
        style: {
          position: 'absolute',
          top: '8px',
          right: '8px',
          width: '32px',
          height: '32px',
          border: 'none',
          background: 'transparent',
          color: 'var(--color-text-muted)',
          fontSize: '24px',
          cursor: 'pointer',
          borderRadius: '4px'
        },
        on: {
          click: () => this.closeModal(id),
          mouseenter: (e) => e.target.style.background = 'var(--color-surface-hover)',
          mouseleave: (e) => e.target.style.background = 'transparent'
        }
      });
      panel.style.position = 'relative';
      panel.appendChild(closeBtn);
    }

    // Handle ESC key
    const escHandler = (e) => {
      if (e.key === 'Escape' && this.modalStack[this.modalStack.length - 1] === id) {
        this.closeModal(id);
      }
    };
    document.addEventListener('keydown', escHandler);
    panel._escHandler = escHandler;

    // Focus trap
    this.trapFocus(panel);

    return panel;
  }

  closeModal(id) {
    const index = this.modalStack.indexOf(id);
    if (index !== -1) {
      this.modalStack.splice(index, 1);
    }

    const entry = this.elements.get(id);
    if (entry) {
      if (entry.element._escHandler) {
        document.removeEventListener('keydown', entry.element._escHandler);
      }
      this.removeElement(id);
    }

    this.updateModalFocus();
  }

  closeAllModals() {
    while (this.modalStack.length > 0) {
      this.closeModal(this.modalStack[this.modalStack.length - 1]);
    }
  }

  updateModalFocus() {
    // Only top modal is focusable
    this.modalStack.forEach((id, index) => {
      const entry = this.elements.get(id);
      if (entry) {
        const focusable = entry.element.querySelectorAll('button, [tabindex], input, select, textarea');
        focusable.forEach(el => {
          el.tabIndex = index === this.modalStack.length - 1 ? 0 : -1;
        });
      }
    });
  }

  trapFocus(element) {
    const focusable = element.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    element.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') {return;}

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    // Focus first element
    setTimeout(() => first?.focus(), 0);
  }

  // ========================================================================
  // Menu Management
  // ========================================================================

  openMenu(id, items, options = {}) {
    this.closeAllMenus();
    return this.createMenu(id, items, { ...options, layer: 'modal' });
  }

  closeMenu(id) {
    this.removeElement(id);
  }

  closeAllMenus() {
    for (const [id, entry] of this.elements) {
      if (entry.layer === 'modal' && entry.element.classList.contains('ui-menu')) {
        this.removeElement(id);
      }
    }
  }

  // ========================================================================
  // Notifications
  // ========================================================================

  notify(message, options = {}) {
    const id = `notification_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const duration = options.duration || 3000;

    const notification = this.createElement('div', {
      class: `ui-notification ${options.type || 'info'}`,
      text: message,
      style: {
        padding: '12px 20px',
        background: 'var(--color-surface)',
        border: '2px solid var(--color-border)',
        borderLeft: `4px solid ${this.getNotificationColor(options.type)}`,
        borderRadius: '4px',
        boxShadow: 'var(--shadow-lg)',
        maxWidth: '350px',
        fontSize: '14px',
        color: 'var(--color-text)',
        opacity: '0',
        transform: 'translateX(100%)',
        transition: 'all 0.3s ease',
        pointerEvents: 'auto'
      }
    });

    this.addElement(id, notification, 'notification');

    // Animate in
    requestAnimationFrame(() => {
      notification.style.opacity = '1';
      notification.style.transform = 'translateX(0)';
    });

    // Auto dismiss
    const timeout = setTimeout(() => this.dismissNotification(id), duration);

    // Click to dismiss
    notification.addEventListener('click', () => this.dismissNotification(id));

    this.notifications.push({ id, timeout });

    // Limit notifications
    if (this.notifications.length > 5) {
      this.dismissNotification(this.notifications[0].id);
    }

    return id;
  }

  getNotificationColor(type) {
    const colors = {
      info: 'var(--color-info)',
      success: 'var(--color-success)',
      warning: 'var(--color-warning)',
      error: 'var(--color-error)'
    };
    return colors[type] || colors.info;
  }

  dismissNotification(id) {
    const entry = this.elements.get(id);
    if (entry) {
      entry.element.style.opacity = '0';
      entry.element.style.transform = 'translateX(100%)';
      setTimeout(() => this.removeElement(id), 300);
    }

    const index = this.notifications.findIndex(n => n.id === id);
    if (index !== -1) {
      clearTimeout(this.notifications[index].timeout);
      this.notifications.splice(index, 1);
    }

    // Reposition remaining
    this.repositionNotifications();
  }

  repositionNotifications() {
    const layer = this.layers.notification;
    const children = Array.from(layer.children).reverse();
    children.forEach((child, index) => {
      child.style.transform = `translateY(${index * 70}px)`;
    });
  }

  // ========================================================================
  // Tooltips
  // ========================================================================

  showTooltip(elementId, text, options = {}) {
    const tooltip = this.createElement('div', {
      class: 'ui-tooltip',
      text,
      style: {
        padding: '6px 12px',
        background: 'var(--color-background)',
        border: '1px solid var(--color-border)',
        borderRadius: '4px',
        fontSize: '12px',
        color: 'var(--color-text)',
        whiteSpace: 'nowrap',
        boxShadow: 'var(--shadow-md)',
        pointerEvents: 'none',
        zIndex: 10000
      }
    });

    const target = this.getElement(elementId);
    if (target) {
      const rect = target.getBoundingClientRect();
      const overlayRect = this.overlay.getBoundingClientRect();

      tooltip.style.position = 'absolute';
      tooltip.style.left = `${rect.left - overlayRect.left + rect.width / 2}px`;
      tooltip.style.top = `${rect.top - overlayRect.top - 30}px`;
      tooltip.style.transform = 'translateX(-50%)';

      this.addElement(`tooltip_${elementId}`, tooltip, 'tooltip');
      this.tooltips.set(elementId, tooltip);
    }
  }

  hideTooltip(elementId) {
    this.removeElement(`tooltip_${elementId}`);
    this.tooltips.delete(elementId);
  }

  // ========================================================================
  // Focus Management
  // ========================================================================

  setFocusedItem(menuId, index) {
    const entry = this.elements.get(menuId);
    if (entry) {
      const items = entry.element.querySelectorAll('.ui-menu-item');
      items.forEach((item, i) => {
        if (i === index) {
          item.focus();
          item.style.background = 'var(--color-surface-hover)';
          item.style.borderColor = 'var(--color-primary)';
        } else {
          item.style.background = 'var(--color-surface)';
          item.style.borderColor = 'var(--color-border)';
        }
      });
    }
  }

  focusFirst(id) {
    const entry = this.elements.get(id);
    if (entry) {
      const focusable = entry.element.querySelector('button, [tabindex], input, select, textarea');
      focusable?.focus();
    }
  }

  // ========================================================================
  // Animations
  // ========================================================================

  animate(id, keyframes, options = {}) {
    const entry = this.elements.get(id);
    if (!entry) {return Promise.resolve();}

    const animation = entry.element.animate(keyframes, {
      duration: options.duration || 300,
      easing: options.easing || 'ease-out',
      fill: 'forwards',
      ...options
    });

    this.animations.set(id, animation);

    return animation.finished;
  }

  fadeIn(id, duration = 300) {
    return this.animate(id, [
      { opacity: 0 },
      { opacity: 1 }
    ], { duration });
  }

  fadeOut(id, duration = 300) {
    return this.animate(id, [
      { opacity: 1 },
      { opacity: 0 }
    ], { duration }).then(() => this.hideElement(id));
  }

  slideIn(id, direction = 'up', duration = 300) {
    const transforms = {
      up: ['translateY(100%)', 'translateY(0)'],
      down: ['translateY(-100%)', 'translateY(0)'],
      left: ['translateX(100%)', 'translateX(0)'],
      right: ['translateX(-100%)', 'translateX(0)']
    };

    return this.animate(id, [
      { transform: transforms[direction][0] },
      { transform: transforms[direction][1] }
    ], { duration });
  }

  slideOut(id, direction = 'down', duration = 300) {
    const transforms = {
      up: ['translateY(0)', 'translateY(-100%)'],
      down: ['translateY(0)', 'translateY(100%)'],
      left: ['translateX(0)', 'translateX(-100%)'],
      right: ['translateX(0)', 'translateX(100%)']
    };

    return this.animate(id, [
      { transform: transforms[direction][0] },
      { transform: transforms[direction][1] }
    ], { duration }).then(() => this.hideElement(id));
  }

  scaleIn(id, duration = 200) {
    return this.animate(id, [
      { transform: 'scale(0.8)', opacity: 0 },
      { transform: 'scale(1)', opacity: 1 }
    ], { duration, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
  }

  scaleOut(id, duration = 150) {
    return this.animate(id, [
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(0.8)', opacity: 0 }
    ], { duration }).then(() => this.hideElement(id));
  }

  // ========================================================================
  // HUD Helpers
  // ========================================================================

  createHUD() {
    const hud = this.createElement('div', {
      id: 'hud',
      class: 'ui-hud',
      style: {
        position: 'absolute',
        top: '10px',
        left: '10px',
        right: '10px',
        display: 'flex',
        justifyContent: 'space-between',
        pointerEvents: 'none',
        zIndex: 100
      }
    });

    // Left side
    const left = this.createElement('div', {
      class: 'hud-left',
      style: { display: 'flex', gap: '16px', alignItems: 'center' }
    });

    // Right side
    const right = this.createElement('div', {
      class: 'hud-right',
      style: { display: 'flex', gap: '16px', alignItems: 'center' }
    });

    hud.appendChild(left);
    hud.appendChild(right);

    this.addElement('hud', hud, 'main');

    return {
      element: hud,
      left,
      right,
      addLeft: (el) => left.appendChild(el),
      addRight: (el) => right.appendChild(el)
    };
  }

  createScoreDisplay(id, initialScore = 0, options = {}) {
    const container = this.createElement('div', {
      class: 'hud-score',
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px',
        background: 'rgba(0,0,0,0.5)',
        borderRadius: '4px',
        fontSize: options.fontSize || '18px',
        fontFamily: 'monospace',
        color: '#fff',
        ...options.style
      }
    });

    const label = this.createElement('span', {
      text: options.label || 'SCORE',
      style: { opacity: 0.8 }
    });

    const value = this.createElement('span', {
      text: String(initialScore).padStart(options.minDigits || 6, '0'),
      style: { fontWeight: 'bold' }
    });

    container.appendChild(label);
    container.appendChild(value);

    return {
      element: container,
      setScore: (score) => {
        value.textContent = String(score).padStart(options.minDigits || 6, '0');
      }
    };
  }

  createLivesDisplay(id, initialLives = 3, options = {}) {
    const container = this.createElement('div', {
      class: 'hud-lives',
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        ...options.style
      }
    });

    const icons = [];
    for (let i = 0; i < initialLives; i++) {
      const icon = this.createElement('span', {
        text: options.icon || '♥',
        style: {
          fontSize: options.iconSize || '20px',
          color: options.color || '#ff4444',
          textShadow: '0 0 4px currentColor'
        }
      });
      container.appendChild(icon);
      icons.push(icon);
    }

    return {
      element: container,
      setLives: (lives) => {
        icons.forEach((icon, i) => {
          icon.style.opacity = i < lives ? '1' : '0.2';
        });
      }
    };
  }

  // ========================================================================
  // Utility
  // ========================================================================

  clear() {
    for (const [id] of this.elements) {
      this.removeElement(id);
    }
    this.modalStack = [];
    this.notifications.forEach(n => clearTimeout(n.timeout));
    this.notifications = [];
  }

  update(dt) {
    // Update animations, tooltips positions, etc.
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
          console.error(`UIManager ${event} listener error:`, e);
        }
      }
    }
  }

  destroy() {
    this.clear();
    this.overlay?.remove();
    this.overlay = null;
  }
}