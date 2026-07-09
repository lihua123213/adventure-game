class Level {
  constructor(levelNumber, multiplayer) {
    this.levelNumber = levelNumber || 1;
    this.multiplayer = !!multiplayer;
    this.platforms = [];
    this.spawnZones = [];
    this.totalKills = 0;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.spawnTimer = 0;

    // Ground
    this.platforms.push({ x: 0, y: 460, width: 4000, height: 100 });

    if (levelNumber === 1) this._setupLevel1();
    else if (levelNumber === 2) this._setupLevel2();
    else if (levelNumber === 3) this._setupLevel3();

    // Shared spawn zones for all levels
    this.spawnZones = [
      { x: 900, w: 200 }, { x: 1300, w: 200 }, { x: 1700, w: 200 },
      { x: 2200, w: 200 }, { x: 2700, w: 200 }, { x: 3100, w: 200 },
      { x: 3500, w: 200 }
    ];

    this.exitPortal = {
      x: 3700, y: 380, width: 50, height: 80, active: false
    };

    // Build image lookup for multiplayer sync
    this.enemyImageMap = {};
    for (const def of this.enemyDefs) {
      this.enemyImageMap[def.cls] = def.img;
    }
    this.bossImageList = this.bossDefs.map(d => d.img);
  }

  _setupLevel1() {
    this.enemyCap = 8;
    this.spawnInterval = 3;
    this.bossTriggerKills = 15;
    this.enemyDefs = [
      { cls: 'melee', img: 'enemy1', weight: 0.55, hpMul: 1, atkMul: 1, xpMul: 1 },
      { cls: 'ranged', img: 'enemy2', weight: 0.45, hpMul: 1, atkMul: 1, xpMul: 1 }
    ];
    this.bossDefs = [
      { img: 'boss', hpMul: 1, atkMul: 1 }
    ];

    this.platforms.push({ x: 450, y: 300, width: 160, height: 16 });
    this.platforms.push({ x: 750, y: 240, width: 160, height: 16 });
    this.platforms.push({ x: 1100, y: 310, width: 140, height: 16 });
    this.platforms.push({ x: 1450, y: 260, width: 200, height: 16 });
    this.platforms.push({ x: 1800, y: 320, width: 150, height: 16 });
    this.platforms.push({ x: 2100, y: 220, width: 160, height: 16 });
    this.platforms.push({ x: 2500, y: 290, width: 180, height: 16 });
    this.platforms.push({ x: 2900, y: 240, width: 200, height: 16 });
    this.platforms.push({ x: 3300, y: 310, width: 160, height: 16 });
  }

  _setupLevel2() {
    this.enemyCap = 10;
    this.spawnInterval = 2.5;
    this.bossTriggerKills = 18;
    this.enemyDefs = [
      { cls: 'melee', img: 'enemy3', weight: 1.0, hpMul: 1.6, atkMul: 1.3, xpMul: 1.8 }
    ];
    this.bossDefs = [
      { img: 'boss2', hpMul: 1.3, atkMul: 1.2 }
    ];

    // Denser platforms for level 2
    this.platforms.push({ x: 350, y: 310, width: 140, height: 16 });
    this.platforms.push({ x: 600, y: 250, width: 160, height: 16 });
    this.platforms.push({ x: 900, y: 330, width: 140, height: 16 });
    this.platforms.push({ x: 1200, y: 270, width: 180, height: 16 });
    this.platforms.push({ x: 1550, y: 300, width: 150, height: 16 });
    this.platforms.push({ x: 1900, y: 230, width: 160, height: 16 });
    this.platforms.push({ x: 2200, y: 310, width: 170, height: 16 });
    this.platforms.push({ x: 2550, y: 260, width: 200, height: 16 });
    this.platforms.push({ x: 2900, y: 320, width: 150, height: 16 });
    this.platforms.push({ x: 3200, y: 250, width: 180, height: 16 });
  }

  _setupLevel3() {
    this.enemyCap = 12;
    this.spawnInterval = 2;
    this.bossTriggerKills = 22;
    this.enemyDefs = [
      { cls: 'melee', img: 'enemy3', weight: 0.5, hpMul: 2.0, atkMul: 1.6, xpMul: 2.2 },
      { cls: 'ranged', img: 'enemy4', weight: 0.5, hpMul: 2.0, atkMul: 1.6, xpMul: 2.2 }
    ];
    this.bossDefs = [
      { img: 'boss', hpMul: 1.4, atkMul: 1.3 },
      { img: 'boss2', hpMul: 1.4, atkMul: 1.3 }
    ];

    // Challenging platform layout for level 3
    this.platforms.push({ x: 300, y: 320, width: 130, height: 16 });
    this.platforms.push({ x: 550, y: 240, width: 150, height: 16 });
    this.platforms.push({ x: 850, y: 340, width: 130, height: 16 });
    this.platforms.push({ x: 1150, y: 250, width: 170, height: 16 });
    this.platforms.push({ x: 1450, y: 310, width: 140, height: 16 });
    this.platforms.push({ x: 1750, y: 220, width: 150, height: 16 });
    this.platforms.push({ x: 2050, y: 330, width: 160, height: 16 });
    this.platforms.push({ x: 2400, y: 250, width: 190, height: 16 });
    this.platforms.push({ x: 2750, y: 310, width: 140, height: 16 });
    this.platforms.push({ x: 3050, y: 230, width: 170, height: 16 });
    this.platforms.push({ x: 3350, y: 290, width: 150, height: 16 });
  }

  _pickWeighted(defs) {
    const total = defs.reduce((s, d) => s + d.weight, 0);
    let r = Math.random() * total;
    for (const d of defs) {
      r -= d.weight;
      if (r <= 0) return d;
    }
    return defs[0];
  }

  getRandomSpawnX() {
    const zone = this.spawnZones[Math.floor(Math.random() * this.spawnZones.length)];
    return zone.x + Math.random() * zone.w;
  }

  _createEnemy(x, y, def, images) {
    const img = images[def.img];
    let e;
    if (def.cls === 'melee') {
      e = new MeleeEnemy(x, y, img);
    } else {
      e = new RangedEnemy(x, y, img);
    }
    e._serverId = 'e_' + Math.random().toString(36).slice(2, 8);
    if (def.hpMul !== 1 || this.multiplayer) {
      let mul = def.hpMul;
      if (this.multiplayer) mul *= 1.5;
      e.maxHp = Math.round(e.maxHp * mul);
      e.hp = e.maxHp;
    }
    if (def.atkMul !== 1 || this.multiplayer) {
      let mul = def.atkMul;
      if (this.multiplayer) mul *= 1.2;
      e.atk = Math.round(e.atk * mul);
    }
    if (def.xpMul !== 1) {
      e.xpDrop = Math.round(e.xpDrop * def.xpMul);
    }
    return e;
  }

  _createBoss(x, y, def, images) {
    const img = images[def.img];
    const b = new Boss(x, y, img);
    b._serverId = 'boss_' + Math.random().toString(36).slice(2, 8);
    if (def.hpMul !== 1) {
      b.maxHp = Math.round(b.maxHp * def.hpMul);
      b.hp = b.maxHp;
    }
    if (def.atkMul !== 1 || this.multiplayer) {
      let mul = def.atkMul;
      if (this.multiplayer) mul *= 1.3;
      b.atk = Math.round(b.atk * mul);
    }
    return b;
  }

  update(dt, enemies, boss, images, projectiles, players, game) {
    // Spawn timer
    if (!this.bossSpawned) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && enemies.length < this.enemyCap) {
        this.spawnTimer = this.spawnInterval;
        const sx = this.getRandomSpawnX();
        const def = this._pickWeighted(this.enemyDefs);
        const e = this._createEnemy(sx, 400, def, images);
        e.game = game;
        enemies.push(e);
      }
    }

    // Trigger boss
    if (!this.bossSpawned && this.totalKills >= this.bossTriggerKills) {
      this.bossSpawned = true;
      if (game) game.sound.bossAppear();
      for (let i = 0; i < this.bossDefs.length; i++) {
        const b = this._createBoss(3400 + i * 120, 320, this.bossDefs[i], images);
        b.game = game;
        boss.push(b);
      }
    }

    // Boss defeated -> activate exit portal
    if (this.bossSpawned && boss.length > 0 && boss.every(b => !b.alive) && !this.bossDefeated) {
      this.bossDefeated = true;
      this.exitPortal.active = true;
    }
    if (this.bossDefeated && boss.length === 0) {
      this.exitPortal.active = true;
    }
  }

  drawPlatforms(ctx, camX) {
    ctx.fillStyle = '#5a3a1a';
    for (const p of this.platforms) {
      const px = p.x - camX;
      if (px > 1000 || px + p.width < -100) continue;
      ctx.fillRect(px, p.y, p.width, p.height);
      ctx.fillStyle = '#3d7a2a';
      ctx.fillRect(px, p.y, p.width, 4);
      ctx.fillStyle = '#5a3a1a';
    }
  }

  drawExit(ctx, camX) {
    if (!this.exitPortal.active) return;
    const px = this.exitPortal.x - camX;
    const py = this.exitPortal.y;
    const pw = this.exitPortal.width;
    const ph = this.exitPortal.height;

    const t = Date.now() / 1000;
    const glow = Math.sin(t * 3) * 0.3 + 0.7;

    ctx.save();
    ctx.globalAlpha = glow * 0.5;
    ctx.fillStyle = '#4488ff';
    ctx.beginPath();
    ctx.ellipse(px + pw / 2, py + ph / 2, pw, ph / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = glow;
    ctx.fillStyle = '#88bbff';
    ctx.beginPath();
    ctx.ellipse(px + pw / 2, py + ph / 2, pw * 0.6, ph / 2 * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#fff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', px + pw / 2, py - 8);
    ctx.textAlign = 'start';
  }
}
