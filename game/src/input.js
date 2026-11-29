// Keyboard and mouse, reduced to what the game asks each frame: which way to walk, whether jump
// and place were pressed, the aimed point on the canvas, and whether the mine button is held.

const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);
const JUMP_KEYS = new Set(['KeyW', 'ArrowUp', 'Space']);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, left: false, right: false };
    this.events = [];
    this.jumpBuffer = 0;
    this.placeBuffer = 0;

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      if (!this.keys.has(event.code)) {
        this.events.push({ type: 'key', code: event.code, key: event.key, repeat: event.repeat });
        if (JUMP_KEYS.has(event.code) && !event.repeat) this.jumpBuffer = 0.14;
      }
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
    });

    canvas.addEventListener('mousemove', (event) => this.point(event));
    canvas.addEventListener('mousedown', (event) => {
      this.point(event);
      if (event.button === 0) this.mouse.left = true;
      if (event.button === 2) {
        this.mouse.right = true;
        this.placeBuffer = 0.14;
      }
      this.events.push({ type: 'click', button: event.button, x: this.mouse.x, y: this.mouse.y });
      event.preventDefault();
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mouse.left = false;
      if (event.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** Turn a browser mouse event into logical canvas coordinates. */
  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    this.mouse.x = (event.clientX - rect.left) * scaleX;
    this.mouse.y = (event.clientY - rect.top) * scaleY;
  }

  get left() {
    for (const code of this.keys) if (LEFT_KEYS.has(code)) return true;
    return false;
  }

  get right() {
    for (const code of this.keys) if (RIGHT_KEYS.has(code)) return true;
    return false;
  }

  /** The sideways input as -1, 0 or 1. */
  get move() {
    return (this.right ? 1 : 0) - (this.left ? 1 : 0);
  }

  /** Take the key and click events since last frame, clearing them. */
  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** How many seconds a pressed jump or place stays queued. */
  tickBuffers(dt) {
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.placeBuffer = Math.max(0, this.placeBuffer - dt);
  }

  takeJump() {
    if (this.jumpBuffer > 0) {
      this.jumpBuffer = 0;
      return true;
    }
    return false;
  }

  takePlace() {
    if (this.placeBuffer > 0) {
      this.placeBuffer = 0;
      return true;
    }
    return false;
  }
}
