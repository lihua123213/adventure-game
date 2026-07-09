class NetworkClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.roomId = null;
    this.playerIndex = -1;
    this.latestState = null;
    this._pending = [];
  }

  connect(url) {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(url);
      } catch (e) {
        reject(new Error('无法连接服务器 ' + url));
        return;
      }
      this.ws.onopen = () => {
        this.connected = true;
        resolve();
      };
      this.ws.onerror = () => reject(new Error('连接失败'));
      this.ws.onclose = () => { this.connected = false; };
      this.ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          this._handleMessage(msg);
        } catch (err) { /* ignore */ }
      };
    });
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'joined':
        this.playerId = msg.playerId;
        this.roomId = msg.roomId;
        this.playerIndex = msg.playerIndex;
        this._dispatch('joined', msg);
        break;
      case 'gameStart':
        if (msg.level !== undefined) this._hostLevel = msg.level;
        this._dispatch('gameStart', msg);
        break;
      case 'state':
        this.latestState = msg;
        break;
      case 'worldState':
        this.latestWorldState = msg.data;
        break;
      case 'playerLeft':
        this._dispatch('playerLeft', msg);
        break;
      case 'error':
        console.warn('[联机错误]', msg.msg);
        this._dispatch('error', msg);
        break;
    }
  }

  _dispatch(event, data) {
    if (this._handlers[event]) {
      this._handlers[event].forEach(fn => fn(data));
    }
  }

  _handlers = {};
  on(event, fn) {
    if (!this._handlers[event]) this._handlers[event] = [];
    this._handlers[event].push(fn);
  }

  off(event, fn) {
    if (!this._handlers[event]) return;
    this._handlers[event] = this._handlers[event].filter(f => f !== fn);
  }

  clearHandlers() {
    this._handlers = {};
  }

  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  joinGame(name, mode, roomId) {
    this.send({ type: 'join', name, mode, room: roomId });
  }

  sendInput(keys) {
    this.send({ type: 'input', keys });
  }

  setLevel(level) {
    this.send({ type: 'setLevel', level });
  }

  sendWorldState(data) {
    this.send({ type: 'worldState', data });
  }

  getHostLevel() {
    return this._hostLevel || 1;
  }

  disconnect() {
    if (this.ws) this.ws.close();
    this.connected = false;
    this.clearHandlers();
  }
}
