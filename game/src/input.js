// input.js — keyboard and mouse state. Arrow keys and WASD drive, Space
// boosts, Enter starts, R restarts, P pauses, M mutes. The page never
// scrolls on game keys.

export class Input {
  constructor(canvas, onClick) {
    this.keys = new Set();
    this.onClick = onClick;
    this.pressed = new Set(); // keys pressed since last consume
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointerdown', (event) => {
      if (this.onClick) this.onClick(event.offsetX, event.offsetY);
    });
  }

  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // True once per physical press; the game consumes it each frame.
  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  clearPressed() {
    this.pressed.clear();
  }

  // Driving input for this frame: throttle -1..1, steer -1..1, boost bool.
  driving() {
    const throttle = (this.held('arrowup', 'w') ? 1 : 0) - (this.held('arrowdown', 's') ? 1 : 0);
    const steer = (this.held('arrowleft', 'a') ? -1 : 0) + (this.held('arrowright', 'd') ? 1 : 0);
    return { throttle, steer, boost: this.held(' ') };
  }
}
