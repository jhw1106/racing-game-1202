// input.js — keyboard state. Arrows or WASD to drive, Space to handbrake,
// Enter to start, R to restart, P to pause, M to mute. Also tracks "any
// key" presses so menus can start the audio context.
export class Input {
  constructor() {
    this.up = false;
    this.down = false;
    this.left = false;
    this.right = false;
    this.handbrake = false;
    this.pressed = new Set();
    this.anyKey = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        this.anyKey = true;
      }
      this.applyKey(e.key, true);
    });
    window.addEventListener('keyup', (e) => this.applyKey(e.key, false));
    window.addEventListener('blur', () => {
      this.up = this.down = this.left = this.right = this.handbrake = false;
    });
  }

  applyKey(key, down) {
    switch (key) {
      case 'ArrowUp':
      case 'w':
      case 'W':
        this.up = down;
        break;
      case 'ArrowDown':
      case 's':
      case 'S':
        this.down = down;
        break;
      case 'ArrowLeft':
      case 'a':
      case 'A':
        this.left = down;
        break;
      case 'ArrowRight':
      case 'd':
      case 'D':
        this.right = down;
        break;
      case ' ':
        this.handbrake = down;
        break;
      default:
        break;
    }
  }

  // -1 left, 0 none, +1 right.
  get steer() {
    return (this.right ? 1 : 0) - (this.left ? 1 : 0);
  }

  wasPressed(name) {
    return this.pressed.has(name);
  }

  endFrame() {
    this.pressed.clear();
  }
}
