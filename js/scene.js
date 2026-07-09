class SceneManager {
  constructor(game) {
    this.game = game;
    this.current = 'menu';
    this.menuSelection = 'none'; // 'single' | 'host' | 'join'
    this.menuPhase = 'mode'; // 'mode' | 'level'
    this.selectedMode = '';
    this.joinIP = '';
    this.joinRoomCode = '';
    this.joinPhase = 'ip'; // 'ip' | 'roomCode'
    this.connecting = false;
    this.connectError = '';
    this.hostRoomId = '';
    this._worldSyncTimer = 0;
    this.respawnTimer = 0;
    this.respawnPlayerIdx = -1;
  }

  update(dt) { this['_update_' + this.current](dt); }
  render(ctx) { this['_render_' + this.current](ctx); }

  switchTo(name) {
    this.current = name;
    if (name === 'game') this._initGame();
  }

  // ==================== 初始化游戏 ====================
  _initGame() {
    const g = this.game;
    g.players = [
      new Player(200, 380, g.images.player1, 'melee')
    ];
    if (g.isMultiplayer) {
      g.players.push(new Player(250, 380, g.images.player2, 'ranged'));
    }
    for (const p of g.players) p.game = g;
    g.enemies = [];
    g.boss = [];
    g.projectiles = [];
    g.xpOrbs = [];
    g.level = new Level(g.selectedLevel, g.isMultiplayer);
    g.camX = 0;
    g.renderer.totalKills = 0;

    // Set level-appropriate backgrounds
    const imgs = g.images;
    if (g.selectedLevel === 2) {
      g.renderer.setBgImages([imgs.bg_c1, imgs.bg_c2, imgs.bg_c3, imgs.bg_c4].filter(Boolean));
    } else if (g.selectedLevel === 3) {
      g.renderer.setBgImages([imgs.bg_d1, imgs.bg_d2, imgs.bg_d3, imgs.bg_d4].filter(Boolean));
    } else {
      g.renderer.setBgImages([imgs.bg1, imgs.bg2, imgs.bg3, imgs.bg4].filter(Boolean));
    }
  }

  // ==================== 菜单场景 ====================
  _update_menu(dt) {
    const inp = this.game.input;
    if (this.menuSelection === 'join') {
      this._handleJoinInput();
      return;
    }

    // Level selection phase
    if (this.menuPhase === 'level') {
      if (inp.wasPressed('Digit1') || inp.wasPressed('Numpad1')) {
        this._startGameWithLevel(1);
      }
      if (inp.wasPressed('Digit2') || inp.wasPressed('Numpad2')) {
        this._startGameWithLevel(2);
      }
      if (inp.wasPressed('Digit3') || inp.wasPressed('Numpad3')) {
        this._startGameWithLevel(3);
      }
      if (inp.wasPressed('Escape') && this.selectedMode !== 'host') {
        this.menuPhase = 'mode';
        this.selectedMode = '';
        this.menuSelection = 'none';
      }
      // Allow host to go back if there's a connection error
      if (inp.wasPressed('Escape') && this.selectedMode === 'host' && this.connectError) {
        this._cancelHost();
      }
      return;
    }

    // Host connecting or error state — allow Escape to cancel
    if (this.menuSelection === 'host') {
      if (inp.wasPressed('Escape')) {
        this._cancelHost();
      }
      return;
    }

    // Mode selection phase
    if (this.menuSelection === 'none') {
      if (inp.wasPressed('Digit1') || inp.wasPressed('Numpad1')) {
        this.game.sound.menuSelect();
        this.selectedMode = 'single';
        this.menuPhase = 'level';
      }
      if (inp.wasPressed('Digit2') || inp.wasPressed('Numpad2')) {
        this.game.sound.menuSelect();
        this.selectedMode = 'host';
        this.menuSelection = 'host';
        this.connecting = true;
        this._startHost();
      }
      if (inp.wasPressed('Digit3') || inp.wasPressed('Numpad3')) {
        this.game.sound.menuSelect();
        this.menuSelection = 'join';
        this.connectError = '';
        // Load saved server IP
        const saved = localStorage.getItem('gameServerIP');
        this.joinIP = saved || '';
        this.joinRoomCode = '';
        this.joinPhase = this.joinIP ? 'roomCode' : 'ip';
      }
    }
  }

  _startGameWithLevel(lv) {
    this.game.selectedLevel = lv;
    // If host mode but server connection failed, fall back to single-player
    if (this.game.isHost && (!this.game.network || !this.game.network.connected || !this.hostRoomId)) {
      this.game.isMultiplayer = false;
      this.game.isHost = false;
      this.game.network = null;
    }
    if (this.game.isMultiplayer && this.game.isHost && this.game.network) {
      this.game.network.setLevel(lv);
    }
    this.switchTo('game');
  }

  _render_menu(ctx) {
    const w = this.game.canvas.width;
    const h = this.game.canvas.height;

    // Background image based on phase
    const bgImg = this.menuPhase === 'level'
      ? this.game.images.levelSelectBg
      : this.game.images.menuBg;
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, w, h);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#1a1a2e');
      grad.addColorStop(1, '#16213e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.textAlign = 'center';

    // 模式选择 / 关卡选择
    if (this.menuPhase === 'mode' && this.menuSelection === 'none') {
      ctx.fillStyle = '#ffdd57';
      ctx.font = 'bold 36px monospace';
      ctx.fillText('勇者之路 — 精灵物语', w / 2, h * 0.24);

      ctx.fillStyle = '#fff';
      ctx.font = '18px monospace';
      ctx.fillText('1. 单人游戏', w / 2, h * 0.44);
      ctx.fillText('2. 创建房间 (双人)', w / 2, h * 0.53);
      ctx.fillText('3. 加入房间 (双人)', w / 2, h * 0.62);

      ctx.fillStyle = '#888';
      ctx.font = '12px monospace';
      ctx.fillText('请按数字键 1 / 2 / 3 选择', w / 2, h * 0.72);
    }

    if (this.menuPhase === 'level' && this.selectedMode === 'single') {
      ctx.fillStyle = '#ffdd57';
      ctx.font = 'bold 28px monospace';
      ctx.fillText('选择关卡', w / 2, h * 0.26);

      ctx.fillStyle = '#fff';
      ctx.font = '18px monospace';
      ctx.fillText('1. 森林小径', w / 2, h * 0.42);
      ctx.fillText('2. 幽暗洞穴', w / 2, h * 0.50);
      ctx.fillText('3. 魔王城堡', w / 2, h * 0.58);

      ctx.fillStyle = '#888';
      ctx.font = '12px monospace';
      ctx.fillText('ESC 返回', w / 2, h * 0.68);
    }

    // IP 输入界面 / 房间码输入
    if (this.menuSelection === 'join') {
      this._renderJoinUI(ctx, w, h);
      ctx.textAlign = 'start';
      return;
    }

    // 等待连接提示 (host mode)
    if (this.menuSelection === 'host') {
      const boxY = h * 0.26;
      const boxH = this.connectError ? 90 : 65;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, boxY, w, boxH);
      const ipText = this.game.localIP || '获取IP中...';
      if (this.hostRoomId) {
        ctx.fillStyle = '#ffdd57';
        ctx.font = 'bold 18px monospace';
        ctx.fillText('房间号: ' + this.hostRoomId, w / 2, boxY + 20);
        ctx.fillStyle = '#fff';
        ctx.font = '12px monospace';
        ctx.fillText('IP: ' + ipText + '  |  把房间号告诉朋友', w / 2, boxY + 38);
        ctx.fillText('选关卡进入游戏，朋友输入房间号即可加入', w / 2, boxY + 54);

        // Level options for host
        ctx.fillStyle = '#fff';
        ctx.font = '16px monospace';
        ctx.fillText('1. 森林小径  2. 幽暗洞穴  3. 魔王城堡', w / 2, boxY + 78);
        ctx.fillStyle = '#888';
        ctx.font = '11px monospace';
        ctx.fillText('按数字键 1 / 2 / 3 选择关卡', w / 2, boxY + 96);
      } else if (this.connectError) {
        ctx.fillStyle = '#ff6666';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(this.connectError, w / 2, boxY + 22);
        ctx.fillStyle = '#aaa';
        ctx.font = '12px monospace';
        ctx.fillText('请先运行 start-server.bat 启动服务器', w / 2, boxY + 42);
        ctx.fillText('本机IP: ' + ipText + '  |  按 ESC 返回', w / 2, boxY + 60);
      } else {
        ctx.fillStyle = '#ffdd57';
        ctx.font = 'bold 18px monospace';
        ctx.fillText('正在连接服务器...', w / 2, boxY + 22);
        ctx.fillStyle = '#888';
        ctx.font = '11px monospace';
        ctx.fillText('按 ESC 取消', w / 2, boxY + 40);
      }
    }

    // 底部操作提示
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = '#aaa';
    ctx.font = '11px monospace';
    ctx.fillText('P1: A/D移动 W跳跃 J攻击 | P2: ←→移动 ↑跳跃 空格攻击', w / 2, h - 8);
    ctx.textAlign = 'start';
  }

  // --- 加入房间 UI ---
  _renderJoinUI(ctx, w, h) {
    if (this.joinPhase === 'ip') {
      this._renderJoinUI_IP(ctx, w, h);
    } else {
      this._renderJoinUI_RoomCode(ctx, w, h);
    }
  }

  _renderJoinUI_IP(ctx, w, h) {
    ctx.fillStyle = '#fff';
    ctx.font = '16px monospace';
    ctx.fillText('输入房主IP地址', w / 2, h * 0.38);

    ctx.fillStyle = '#222';
    ctx.fillRect(w / 2 - 130, h * 0.42, 260, 34);
    ctx.strokeStyle = '#888';
    ctx.strokeRect(w / 2 - 130, h * 0.42, 260, 34);

    ctx.fillStyle = this.connectError && this.connectError.includes('输入') ? '#ffdd57' : '#44ff44';
    ctx.font = '18px monospace';
    const cursor = Math.floor(Date.now() / 500) % 2 === 0 ? '|' : '';
    ctx.fillText(this.joinIP + cursor, w / 2, h * 0.42 + 24);

    if (this.connectError) {
      ctx.fillStyle = '#aaa';
      ctx.font = '12px monospace';
      ctx.fillText(this.connectError, w / 2, h * 0.52);
    }

    ctx.fillStyle = '#888';
    ctx.font = '11px monospace';
    ctx.fillText('输入IP后按 ENTER 确认 | ESC 返回', w / 2, h * 0.58);
  }

  _renderJoinUI_RoomCode(ctx, w, h) {
    const savedIP = localStorage.getItem('gameServerIP') || '';

    // Show saved IP
    ctx.fillStyle = '#888';
    ctx.font = '11px monospace';
    ctx.fillText('服务器: ' + savedIP + '  (按 F1 更改)', w / 2, h * 0.30);

    // Room code input
    ctx.fillStyle = '#fff';
    ctx.font = '16px monospace';
    ctx.fillText('输入房间号 (纯数字)', w / 2, h * 0.38);

    ctx.fillStyle = '#222';
    ctx.fillRect(w / 2 - 100, h * 0.42, 200, 34);
    ctx.strokeStyle = '#ffdd57';
    ctx.strokeRect(w / 2 - 100, h * 0.42, 200, 34);

    ctx.fillStyle = '#44ff44';
    ctx.font = '18px monospace';
    const cursor = Math.floor(Date.now() / 500) % 2 === 0 ? '|' : '';
    ctx.fillText(this.joinRoomCode + cursor, w / 2, h * 0.42 + 24);

    if (this.connectError) {
      ctx.fillStyle = this.connectError.includes('失败') ? '#ff6666' : '#aaa';
      ctx.font = '12px monospace';
      ctx.fillText(this.connectError, w / 2, h * 0.52);
    }

    ctx.fillStyle = '#888';
    ctx.font = '11px monospace';
    ctx.fillText('输入房间号按 ENTER 加入 | F1 更改IP | ESC 返回', w / 2, h * 0.58);
  }

  _handleJoinInput() {
    if (this.joinPhase === 'ip') {
      this._handleIPInput();
    } else {
      this._handleRoomCodeOnlyInput();
    }
  }

  _handleIPInput() {
    const inp = this.game.input;
    if (inp.wasPressed('Escape')) {
      this.menuSelection = 'none';
      this.joinIP = '';
      this.connectError = '';
      return;
    }
    if (inp.wasPressed('Enter') && this.joinIP.length > 0) {
      localStorage.setItem('gameServerIP', this.joinIP);
      this.joinPhase = 'roomCode';
      this.joinRoomCode = '';
      this.connectError = '';
      return;
    }
    if (inp.wasPressed('Backspace') && this.joinIP.length > 0) {
      this.joinIP = this.joinIP.slice(0, -1);
      return;
    }
    if (inp.wasPressed('Period') || inp.wasPressed('NumpadDecimal')) {
      this.joinIP += '.';
      return;
    }
    for (let d = 0; d <= 9; d++) {
      if (inp.wasPressed('Digit' + d)) { this.joinIP += d; return; }
      if (inp.wasPressed('Numpad' + d)) { this.joinIP += d; return; }
    }
    for (let c = 0; c < 26; c++) {
      const key = 'Key' + String.fromCharCode(65 + c);
      if (inp.wasPressed(key)) { this.joinIP += String.fromCharCode(65 + c); return; }
    }
  }

  _handleRoomCodeOnlyInput() {
    const inp = this.game.input;
    if (inp.wasPressed('Escape')) {
      this.menuSelection = 'none';
      this.joinRoomCode = '';
      this.connectError = '';
      return;
    }
    if (inp.wasPressed('F1')) {
      this.joinPhase = 'ip';
      this.joinIP = localStorage.getItem('gameServerIP') || '';
      this.joinRoomCode = '';
      this.connectError = '输入新IP地址，按ENTER确认';
      return;
    }
    if (inp.wasPressed('Enter') && this.joinRoomCode.length > 0) {
      this.connecting = true;
      this.connectError = '连接中...';
      const ip = localStorage.getItem('gameServerIP') || 'localhost';
      this._joinWithRoomCode(ip, this.joinRoomCode);
      return;
    }
    if (inp.wasPressed('Backspace') && this.joinRoomCode.length > 0) {
      this.joinRoomCode = this.joinRoomCode.slice(0, -1);
      return;
    }
    for (let d = 0; d <= 9; d++) {
      if (inp.wasPressed('Digit' + d)) { this.joinRoomCode += d; return; }
      if (inp.wasPressed('Numpad' + d)) { this.joinRoomCode += d; return; }
    }
  }

  async _joinWithRoomCode(ip, code) {
    try {
      this.game.isMultiplayer = true;
      this.game.playerName = 'P2_华';
      // Create network and register handlers BEFORE connecting to avoid missing early messages
      this.game.network = new NetworkClient();
      this.game.network.on('error', (msg) => {
        this.connectError = '加入失败: ' + (msg.msg || '房间不存在或已满');
        this.connecting = false;
      });
      this.game.network.on('gameStart', (msg) => {
        this.connectError = '';
        this.connecting = false;
        if (msg.level) this.game.selectedLevel = msg.level;
        this.switchTo('game');
      });
      await this.game.network.connect('ws://' + ip + ':9000');
      this.connectError = '已连接，加入房间 ' + code + '...';
      this.game.network.joinGame('P2_华', 'join', code);
    } catch (e) {
      this.connectError = '连接失败: ' + e.message;
      this.connecting = false;
    }
  }

  async _startHost() {
    this.game.isHost = true;
    this.game.isMultiplayer = true;
    this.hostRoomId = '';

    await this.game.startServer();

    if (!this.game.network || !this.game.network.connected) {
      // Server connection failed — show error and let user go back
      this.connectError = '无法连接到本机服务器:9000，请先运行 start-server.bat';
      this.connecting = false;
      return;
    }

    // Wait for joined confirmation from server
    let gotRoom = false;
    await new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(), 5000);
      this.game.network.on('joined', (msg) => {
        this.hostRoomId = msg.roomId;
        gotRoom = true;
        clearTimeout(timeout);
        resolve();
      });
      this.game.network.on('gameStart', () => {
        if (this.current === 'game' && this.game.players.length < 2) {
          const p2 = new Player(250, 380, this.game.images.player2, 'ranged');
          p2.game = this.game;
          this.game.players.push(p2);
        }
      });
    });

    if (!gotRoom) {
      this.connectError = '创建房间超时，请确认服务器正在运行';
      this.connecting = false;
      return;
    }

    this.connecting = false;
    this.menuPhase = 'level';
  }


  _cancelHost() {
    this.game.isHost = false;
    this.game.isMultiplayer = false;
    if (this.game.network) this.game.network.disconnect();
    this.game.network = null;
    this.menuSelection = 'none';
    this.menuPhase = 'mode';
    this.selectedMode = '';
    this.hostRoomId = '';
    this.connectError = '';
    this.connecting = false;
  }

  // ==================== 游戏场景 ====================
  _update_game(dt) {
    const g = this.game;
    const inp = g.input;
    const level = g.level;

    // 玩家输入 (本地或发送到服务器)
    // 联机时每个客户端只控制自己的角色: Host=史长(melee,idx0), Client=华(ranged,idx1)
    g.players.forEach((p, i) => {
      if (g.isMultiplayer) {
        const myIdx = g.network ? g.network.playerIndex : 0;
        if (i !== myIdx) return;
      }
      const prevGrounded = p.grounded;
      const prevAttackTimer = p.attackTimer;
      p.handleInput(inp, g.projectiles);
      if (prevGrounded && p.vy < 0) g.sound.jump();
      if (p.attackType === 'ranged' && p.attackTimer > prevAttackTimer) g.sound.shoot();
    });

    // 联机: 发送本地玩家输入到服务器
    if (g.isMultiplayer && g.network && g.network.connected) {
      const myIdx = g.network ? (g.network.playerIndex >= 0 ? g.network.playerIndex : 0) : 0;
      const myPlayer = g.players[myIdx];
      if (myPlayer && myPlayer.alive) {
        g.network.sendInput(myPlayer.getInputState(inp));
      }
    }

    // 联机: 应用服务器状态 (远程玩家位置)
    if (g.isMultiplayer && g.network && g.network.latestState) {
      this._applyServerState(g.network.latestState, g);
    }

    // 更新实体 — 远程玩家跳过本地物理但仍然更新动画
    for (let i = 0; i < g.players.length; i++) {
      const p = g.players[i];
      const myIdx = g.network ? Math.max(0, g.network.playerIndex || 0) : 0;
      if (g.isMultiplayer && i !== myIdx) {
        // 远程玩家：位置由服务器驱动，但需要更新动画计时器
        p.update(dt);
        continue;
      }
      p.update(dt);
      if (!p.alive) continue;
      CollisionManager.resolvePhysics(p, level.platforms);
      const maxX = 3940;
      if (p.x < 0) p.x = 0;
      if (p.x > maxX) p.x = maxX;
    }

    // 敌人 — 联机时只有房主运行AI，加入者用同步的位置
    if (!g.isMultiplayer || g.isHost) {
      for (const e of g.enemies) {
        if (!e.alive) continue;
        const nearest = g.players.filter(p => p.alive).sort(
          (a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y)
        )[0];
        if (nearest) {
          if (e instanceof MeleeEnemy) e.update(dt, nearest);
          if (e instanceof RangedEnemy) e.update(dt, nearest, g.projectiles);
        }
        CollisionManager.resolvePhysics(e, level.platforms);
        if (e.x < -50) e.x = -50;
        if (e.x > 3940 - e.width) e.x = 3940 - e.width;
      }
    }

    // Boss — 联机时只有房主运行AI
    let totalBossHp = 0, totalBossMaxHp = 0;
    if (!g.isMultiplayer || g.isHost) {
      for (const b of g.boss) {
        if (!b.alive) continue;
        b.update(dt, g.players, g.projectiles);
        CollisionManager.resolvePhysics(b, level.platforms);
        if (b.x < -50) b.x = -50;
        if (b.x > 3940 - b.width) b.x = 3940 - b.width;
      }
    }
    for (const b of g.boss) {
      if (b.alive) { totalBossHp += b.hp; totalBossMaxHp += b.maxHp; }
    }
    g.renderer.bossHP = totalBossHp;
    g.renderer.bossMaxHP = totalBossMaxHp;

    // 弹道 + 经验球
    for (const p of g.projectiles) p.update(dt);
    g.projectiles = g.projectiles.filter(p => p.alive);
    for (const o of g.xpOrbs) o.update(dt);
    g.xpOrbs = g.xpOrbs.filter(o => o.alive);

    // 同步击杀数到渲染器
    if (g.level) g.renderer.totalKills = g.level.totalKills;

    // 关卡更新 — 联机时只有房主负责刷怪
    if (!g.isMultiplayer || g.isHost) {
      level.update(dt, g.enemies, g.boss, g.images, g.projectiles, g.players, g);
    }

    // 攻击判定
    for (const p of g.players) {
      if (!p.alive || !p.attackBox) continue;
      const hits = CollisionManager.checkAttackHits(p, [...g.enemies, ...g.boss]);
      for (const h of hits) {
        h.takeDamage(p.attackDmg);
        g.sound.hit();
        if (!h.alive && !h.defeated) {
          h.defeated = true;
          level.totalKills++;
          g.xpOrbs.push(new XpOrb(h.x + h.width / 2, h.y + h.height / 2, h.xpDrop || 10));
          if (Math.random() < 0.2) {
            g.xpOrbs.push(new XpOrb(h.x + 10, h.y, (h.xpDrop || 10) * 0.5));
          }
          // Activate portal immediately if boss killed
          if (h instanceof Boss) {
            level.bossDefeated = true;
            level.exitPortal.active = true;
          }
        }
      }
    }

    // 玩家弹道命中敌人
    for (const proj of g.projectiles) {
      if (proj.owner !== 'player') continue;
      for (const target of [...g.enemies, ...g.boss]) {
        if (target.alive && CollisionManager.aabbOverlap(proj, target)) {
          target.takeDamage(proj.damage);
          proj.alive = false;
          g.sound.hit();
          if (!target.alive && !target.defeated) {
            target.defeated = true;
            level.totalKills++;
            g.xpOrbs.push(new XpOrb(target.x + target.width / 2, target.y + target.height / 2, target.xpDrop || 10));
            if (target instanceof Boss) {
              level.bossDefeated = true;
              level.exitPortal.active = true;
            }
          }
          break;
        }
      }
    }

    // 弹道命中玩家
    for (const proj of g.projectiles) {
      if (proj.owner !== 'enemy') continue;
      for (const p of g.players) {
        if (p.alive && CollisionManager.aabbOverlap(proj, p.aabb())) {
          p.takeDamage(proj.damage);
          proj.alive = false;
        }
      }
    }

    // 清理死亡实体
    this._cleanupDead(g, level);

    // 收集经验
    for (const p of g.players) {
      const collected = CollisionManager.collectXpOrbs(p, g.xpOrbs);
      for (const orb of collected) { p.addXp(orb.value); g.sound.xpCollect(); }
    }

    // 联机世界状态同步 (10Hz): 房主在帧末发送最新状态给加入者
    this._worldSyncTimer -= dt;
    if (g.isMultiplayer && g.isHost && g.network && g.network.connected && this._worldSyncTimer <= 0) {
      this._worldSyncTimer = 0.1;
      this._sendWorldState(g);
    }

    // 相机
    const alivePlayers = g.players.filter(p => p.alive);
    if (alivePlayers.length > 0) {
      const avgX = alivePlayers.reduce((s, p) => s + p.x + p.width / 2, 0) / alivePlayers.length;
      const target = avgX - g.canvas.width / 2;
      g.camX += (target - g.camX) * 0.08;
      g.camX = Math.max(0, Math.min(g.camX, g.renderer.bgStitchedWidth - g.canvas.width));
    }

    // 出口
    if (level.exitPortal.active) {
      for (const p of g.players) {
        if (p.alive && CollisionManager.aabbOverlap(p.aabb(), level.exitPortal)) {
          g.sound.levelComplete();
          this.switchTo('gameover');
          return;
        }
      }
    }

    // Respawn system
    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0 && this.respawnPlayerIdx >= 0) {
        this._respawnPlayer(g, this.respawnPlayerIdx);
        this.respawnPlayerIdx = -1;
      }
    } else {
      // Check for newly dead players
      const deadPlayers = g.players.map((p, i) => ({ p, i })).filter(x => !x.p.alive);
      if (deadPlayers.length > 0 && deadPlayers.length < g.players.length) {
        // Some but not all dead — respawn after delay
        this.respawnTimer = 3;
        this.respawnPlayerIdx = deadPlayers[0].i;
      } else if (deadPlayers.length >= g.players.length && g.players.length > 0) {
        // All dead — game over
        this.switchTo('gameover');
      }
    }
  }

  _respawnPlayer(g, idx) {
    const p = g.players[idx];
    if (!p) return;
    p.alive = true;
    p.hp = p.maxHp;
    p.invincibleTimer = 2;
    // Respawn at a safe position near the camera center
    p.x = g.camX + g.canvas.width / 2 - p.width / 2;
    p.y = 380;
    p.vx = 0;
    p.vy = 0;
  }

  _cleanupDead(g, level) {
    for (let i = g.enemies.length - 1; i >= 0; i--) {
      if (!g.enemies[i].alive) {
        if (!g.enemies[i].defeated) {
          g.enemies[i].defeated = true;
          level.totalKills++;
          g.xpOrbs.push(new XpOrb(g.enemies[i].x, g.enemies[i].y, g.enemies[i].xpDrop || 10));
        }
        g.enemies.splice(i, 1);
      }
    }
    for (let i = g.boss.length - 1; i >= 0; i--) {
      if (!g.boss[i].alive) {
        if (!g.boss[i].defeated) {
          g.boss[i].defeated = true;
          level.totalKills++;
          g.xpOrbs.push(new XpOrb(g.boss[i].x, g.boss[i].y, g.boss[i].xpDrop));
        }
        level.bossDefeated = true;
        level.exitPortal.active = true;
        g.boss.splice(i, 1);
      }
    }
  }

  _applyServerState(state, g) {
    if (!state || !state.players) return;
    const myIdx = g.network ? Math.max(0, g.network.playerIndex || 0) : 0;

    for (const sp of state.players) {
      // 跳过自己的状态 — 本地玩家用本地物理，不覆盖
      if (sp.id === g.network.playerId) continue;

      // 对方的状态 → 映射到另一个槽位
      const target = state.players.length >= 2 ? g.players[1 - myIdx] : null;
      if (target) {
        target.x = sp.x;
        target.y = sp.y;
        target.vx = sp.vx;
        target.vy = sp.vy;
        target.hp = sp.hp;
        target.maxHp = sp.maxHp;
        target.level = sp.level;
        target.xp = sp.xp;
        target.xpToNext = sp.xpToNext;
        target.facingRight = sp.facingRight;
        target.grounded = sp.grounded;
        target.alive = sp.hp > 0;
      }
    }

    // 通过 state 广播携带的世界状态 (房主→服务器→加入者)
    if (state.world) {
      this._applyWorldState(state.world, g);
    }
  }

  // 房主: 打包世界状态发送给加入者
  _sendWorldState(g) {
    const packEntity = (e) => ({
      id: e._serverId,
      type: e instanceof Boss ? 'boss' : e instanceof MeleeEnemy ? 'melee' : 'ranged',
      x: e.x, y: e.y, vx: e.vx, vy: e.vy,
      hp: e.hp, maxHp: e.maxHp,
      facingRight: e.facingRight, alive: e.alive
    });
    const packProjectile = (p) => ({
      x: p.x, y: p.y, vx: p.vx, vy: p.vy,
      damage: p.damage, owner: p.owner, alive: p.alive
    });
    const packOrb = (o) => ({
      x: o.x, y: o.y, value: o.value, alive: o.alive
    });

    const data = {
      enemies: g.enemies.filter(e => e.alive).map(packEntity),
      boss: g.boss.filter(b => b.alive).map(packEntity),
      projectiles: g.projectiles.filter(p => p.alive).map(packProjectile),
      xpOrbs: g.xpOrbs.filter(o => o.alive).map(packOrb),
      totalKills: g.level ? g.level.totalKills : 0,
      bossSpawned: g.level ? g.level.bossSpawned : false,
      bossDefeated: g.level ? g.level.bossDefeated : false,
      exitActive: g.level ? g.level.exitPortal.active : false
    };
    g.network.sendWorldState(data);
  }

  // 加入者: 应用房主发来的世界状态
  _applyWorldState(data, g) {
    if (!data) return;

    // 同步敌人
    if (data.enemies) {
      const hostIds = new Set(data.enemies.map(e => e.id));
      // 移除房主已不存在的敌人
      for (let i = g.enemies.length - 1; i >= 0; i--) {
        if (!hostIds.has(g.enemies[i]._serverId)) {
          g.enemies.splice(i, 1);
        }
      }
      // 新增或更新敌人
      const imgMap = g.level ? g.level.enemyImageMap : {};
      for (const ed of data.enemies) {
        let existing = g.enemies.find(e => e._serverId === ed.id);
        if (!existing) {
          const imgKey = imgMap[ed.type] || (ed.type === 'melee' ? 'enemy1' : 'enemy2');
          if (ed.type === 'melee') existing = new MeleeEnemy(ed.x, ed.y, g.images[imgKey]);
          else if (ed.type === 'ranged') existing = new RangedEnemy(ed.x, ed.y, g.images[imgKey]);
          if (existing) {
            existing._serverId = ed.id;
            existing.game = g;
            g.enemies.push(existing);
          }
        }
        if (existing) {
          existing.x = ed.x; existing.y = ed.y;
          existing.vx = ed.vx; existing.vy = ed.vy;
          existing.hp = ed.hp; existing.maxHp = ed.maxHp;
          existing.facingRight = ed.facingRight;
          existing.alive = ed.alive;
        }
      }
    }

    // 同步 Boss
    if (data.boss) {
      const hostBossIds = new Set(data.boss.map(b => b.id));
      for (let i = g.boss.length - 1; i >= 0; i--) {
        if (!hostBossIds.has(g.boss[i]._serverId)) {
          g.boss.splice(i, 1);
        }
      }
      const bossImgList = g.level ? g.level.bossImageList : ['boss'];
      let bossIdx = 0;
      for (const bd of data.boss) {
        let existing = g.boss.find(b => b._serverId === bd.id);
        if (!existing) {
          const imgKey = bossImgList[bossIdx % bossImgList.length] || 'boss';
          existing = new Boss(bd.x, bd.y, g.images[imgKey]);
          existing._serverId = bd.id;
          existing.game = g;
          g.boss.push(existing);
        }
        bossIdx++;
        if (existing) {
          existing.x = bd.x; existing.y = bd.y;
          existing.vx = bd.vx; existing.vy = bd.vy;
          existing.hp = bd.hp; existing.maxHp = bd.maxHp;
          existing.facingRight = bd.facingRight;
          existing.alive = bd.alive;
        }
      }
    }

    // 同步弹道 — 只同步敌人的弹道，保留本地玩家的箭矢
    if (data.projectiles) {
      // 移除旧敌人弹道
      for (let i = g.projectiles.length - 1; i >= 0; i--) {
        if (g.projectiles[i].owner === 'enemy') {
          g.projectiles.splice(i, 1);
        }
      }
      // 添加房主同步的敌人弹道
      for (const pd of data.projectiles) {
        if (pd.owner === 'enemy') {
          const p = new Projectile(pd.x, pd.y, pd.vx, pd.vy, pd.damage, pd.owner);
          p.alive = pd.alive;
          g.projectiles.push(p);
        }
      }
    }

    // 同步经验球
    if (data.xpOrbs) {
      const existingOrbs = g.xpOrbs.filter(o => o.alive);
      const needed = data.xpOrbs.length;
      // 简单替换，避免经验球累积
      if (Math.abs(existingOrbs.length - needed) > 3 || needed === 0) {
        g.xpOrbs = data.xpOrbs.map(od => {
          const orb = new XpOrb(od.x, od.y, od.value);
          orb.alive = od.alive;
          return orb;
        });
      }
    }

    // 关卡状态
    if (g.level) {
      g.level.totalKills = data.totalKills || 0;
      g.level.bossSpawned = data.bossSpawned || false;
      g.level.bossDefeated = data.bossDefeated || false;
      g.level.exitPortal.active = data.exitActive || false;
    }
  }

  _render_game(ctx) {
    if (!this.game.level) return;
    this.game.renderer.render(
      this.game.level, this.game.players,
      this.game.enemies, this.game.boss,
      this.game.projectiles, this.game.xpOrbs,
      this.game.camX
    );

    // Death / respawn overlay
    if (this.respawnTimer > 0) {
      const w = this.game.canvas.width, h = this.game.canvas.height;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ff4444';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('已阵亡', w / 2, h / 2 - 20);
      ctx.fillStyle = '#fff';
      ctx.font = '16px monospace';
      ctx.fillText(Math.ceil(this.respawnTimer) + ' 秒后复活...', w / 2, h / 2 + 10);
      ctx.textAlign = 'start';
    }

    // 底部操作提示
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, this.game.canvas.height - 22, this.game.canvas.width, 22);
    ctx.fillStyle = '#aaa';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('P1: A/D移动 W跳跃 J攻击 | P2: ←→移动 ↑跳跃 空格攻击', this.game.canvas.width / 2, this.game.canvas.height - 8);
    ctx.textAlign = 'start';
  }

  // ==================== 结算场景 ====================
  _update_gameover(dt) {
    if (this.game.input.wasPressed('Enter')) {
      this.game.isMultiplayer = false;
      this.game.isHost = false;
      if (this.game.network) this.game.network.disconnect();
      this.game.level = new Level(this.game.selectedLevel, this.game.isMultiplayer);
      this.game.renderer.bossHP = 0;
      this.game.renderer.bossMaxHP = 0;
      this.game.renderer.totalKills = 0;
      this.menuSelection = 'none';
      this.menuPhase = 'mode';
      this.selectedMode = '';
      this.switchTo('menu');
    }
  }

  _render_gameover(ctx) {
    const w = this.game.canvas.width, h = this.game.canvas.height;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, w, h);
    const won = this.game.level && this.game.level.bossDefeated;
    ctx.fillStyle = won ? '#ffdd57' : '#cc4444';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(won ? '通关!' : '游戏结束', w / 2, h / 3);
    if (won && this.game.level) {
      ctx.fillStyle = '#fff';
      ctx.font = '16px monospace';
      ctx.fillText('击杀数: ' + this.game.level.totalKills, w / 2, h / 2 - 10);
    }
    ctx.fillStyle = '#fff';
    ctx.font = '14px monospace';
    ctx.fillText('按 ENTER 返回主菜单', w / 2, h * 0.65);
    ctx.textAlign = 'start';
  }
}
