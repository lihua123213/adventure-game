class Game {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.input = new InputManager();
    this.renderer = new Renderer(this.canvas, this.ctx);
    this.sound = new SoundManager();
    this.scene = new SceneManager(this);

    this.players = [];
    this.enemies = [];
    this.boss = [];
    this.projectiles = [];
    this.xpOrbs = [];
    this.level = null;

    this.images = {};
    this.camX = 0;
    this.lastTime = 0;

    // 联机
    this.network = null;
    this.isMultiplayer = false;
    this.isHost = false;
    this.localIP = '';
    this.playerName = 'P1_史长';
    this.selectedLevel = 1;
  }

  async loadImage(name, path) {
    try {
      const img = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('load failed'));
        img.src = path;
      });
      return { name, img };
    } catch (e) {
      console.warn('Failed to load:', path);
      return { name, img: null };
    }
  }

  _drawLoading(loaded, total) {
    const ctx = this.ctx;
    const w = this.canvas.width, h = this.canvas.height;
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('加载中... ' + loaded + '/' + total, w / 2, h / 2 - 10);
    const barW = 300, barH = 14;
    ctx.fillStyle = '#333';
    ctx.fillRect(w / 2 - barW / 2, h / 2 + 10, barW, barH);
    ctx.fillStyle = '#44ff44';
    ctx.fillRect(w / 2 - barW / 2, h / 2 + 10, barW * (loaded / total), barH);
    ctx.textAlign = 'start';
  }

  async init() {
    const v = Date.now(); // cache bust: 每次启动加载最新图片
    const toLoad = [
      { name: 'player1', path: 'p1.png?v=' + v },
      { name: 'player2', path: 'p2.png?v=' + v },
      { name: 'enemy1', path: 'e1.png?v=' + v },
      { name: 'enemy2', path: 'e2.png?v=' + v },
      { name: 'enemy3', path: 'e3.png?v=' + v },
      { name: 'enemy4', path: 'e4.png?v=' + v },
      { name: 'boss', path: 'boss.png?v=' + v },
      { name: 'boss2', path: 'boss2.png?v=' + v },
      { name: 'bg1', path: 'b1.png?v=' + v },
      { name: 'bg2', path: 'b2.png?v=' + v },
      { name: 'bg3', path: 'b3.png?v=' + v },
      { name: 'bg4', path: 'b4.png?v=' + v },
      { name: 'bg_d1', path: 'd1.png?v=' + v },
      { name: 'bg_d2', path: 'd2.png?v=' + v },
      { name: 'bg_d3', path: 'd3.png?v=' + v },
      { name: 'bg_d4', path: 'd4.png?v=' + v },
      { name: 'bg_c1', path: 'c1.png?v=' + v },
      { name: 'bg_c2', path: 'c2.png?v=' + v },
      { name: 'bg_c3', path: 'c3.png?v=' + v },
      { name: 'bg_c4', path: 'c4.png?v=' + v },
      { name: 'menuBg', path: 'A.png?v=' + v },
      { name: 'levelSelectBg', path: 'B.png?v=' + v },
    ];

    // Load sequentially with progress (avoids tunnel rate limits)
    let loaded = 0;
    this._drawLoading(0, toLoad.length);
    for (const t of toLoad) {
      const { name, img } = await this.loadImage(t.name, t.path);
      this.images[name] = img;
      loaded++;
      this._drawLoading(loaded, toLoad.length);
    }
    // Retry any failed images
    for (const t of toLoad) {
      if (this.images[t.name] === null) {
        const { img } = await this.loadImage(t.name, t.path);
        this.images[t.name] = img;
      }
    }

    // Background images set per-level in scene._initGame()

    await this._detectLocalIP();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  async _detectLocalIP() {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('');
      // Set up onicecandidate BEFORE setLocalDescription to avoid missing events
      let ipFound = false;
      const ipPromise = new Promise((resolve) => {
        pc.onicecandidate = (e) => {
          if (e.candidate) {
            const ip = e.candidate.candidate.match(/(\d+\.\d+\.\d+\.\d+)/);
            if (ip && !ipFound) { this.localIP = ip[1]; ipFound = true; resolve(); }
          }
          if (!e.candidate && !ipFound) { resolve(); }
        };
      });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      // Timeout after 3s to prevent hanging
      await Promise.race([ipPromise, new Promise(r => setTimeout(r, 3000))]);
      pc.close();
    } catch (e) {
      // Silently fall back
    }
    if (!this.localIP) this.localIP = 'localhost';
  }

  async startServer() {
    // 连接到本机 Java WebSocket 服务器并创建房间
    this.network = new NetworkClient();
    try {
      await this.network.connect('ws://localhost:9000');
      this.network.joinGame('P1_史长', 'create', '');
      this.localIP = this.localIP || 'localhost';
    } catch (e) {
      console.warn('无法连接本地游戏服务器:', e.message);
    }
  }

  async connectToServer(ip) {
    this.network = new NetworkClient();
    const url = 'ws://' + ip + ':9000';
    await this.network.connect(url);
  }

  loop(timestamp) {
    try {
      const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
      this.lastTime = timestamp;

      this.input.update();
      this.scene.update(dt);
      this.scene.render(this.ctx);
    } catch (e) {
      console.error('Game loop error:', e);
      this.ctx.fillStyle = '#f00';
      this.ctx.font = '14px monospace';
      this.ctx.fillText('游戏错误: ' + e.message, 20, 30);
    }

    requestAnimationFrame(ts => this.loop(ts));
  }
}
