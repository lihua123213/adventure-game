class InputManager {
  constructor() {
    this.keys = {};
    this.justPressed = {};
    this._rawPressed = {};

    this._onKeyDown = (e) => {
      if (!this.keys[e.code]) {
        this._rawPressed[e.code] = true;
      }
      this.keys[e.code] = true;
      e.preventDefault();
    };
    this._onKeyUp = (e) => {
      this.keys[e.code] = false;
      e.preventDefault();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  update() {
    this.justPressed = this._rawPressed;
    this._rawPressed = {};
  }

  isDown(code) { return !!this.keys[code]; }
  wasPressed(code) { return !!this.justPressed[code]; }
}
