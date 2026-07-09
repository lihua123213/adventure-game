class Renderer {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.bgImages = [];
    this.groundY = 460;
    this.bgStitchedWidth = 0;
    this.bossHP = 0;
    this.bossMaxHP = 0;
    this.totalKills = 0;
    this._skyGradient = null;
    this._enemyProjCanvas = null;
    this._xpOrbCanvas = null;
  }

  setBgImages(imgs) {
    this.bgImages = imgs; // [b1, b2, b3, b4]
    // Each bg scaled to canvas height: width = origW * (canvasH / origH)
    const scale = this.canvas.height / 1536;
    this.bgScaledWidth = Math.floor(2732 * scale);
    this.bgStitchedWidth = this.bgScaledWidth * imgs.length;
    this._initCaches();
  }

  _initCaches() {
    const ctx = this.ctx;
    // Sky gradient (reused every frame)
    this._skyGradient = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    this._skyGradient.addColorStop(0, '#4a90d9');
    this._skyGradient.addColorStop(0.6, '#87ceeb');
    this._skyGradient.addColorStop(1, '#90d890');

    // Pre-render enemy projectile sprite (14px radius ball)
    const pr = 14;
    this._enemyProjCanvas = document.createElement('canvas');
    this._enemyProjCanvas.width = pr * 2;
    this._enemyProjCanvas.height = pr * 2;
    const pc = this._enemyProjCanvas.getContext('2d');
    const pg = pc.createRadialGradient(pr, pr, 0, pr, pr, pr);
    pg.addColorStop(0, '#fff');
    pg.addColorStop(0.5, '#ff4444');
    pg.addColorStop(1, 'rgba(200,0,0,0)');
    pc.fillStyle = pg;
    pc.beginPath();
    pc.arc(pr, pr, pr, 0, Math.PI * 2);
    pc.fill();

    // Pre-render XP orb sprite
    const or = 5;
    this._xpOrbCanvas = document.createElement('canvas');
    this._xpOrbCanvas.width = or * 2 + 2;
    this._xpOrbCanvas.height = or * 2 + 2;
    const oc = this._xpOrbCanvas.getContext('2d');
    const og = oc.createRadialGradient(or + 1, or + 1, 0, or + 1, or + 1, or);
    og.addColorStop(0, '#fff');
    og.addColorStop(0.4, '#4f4');
    og.addColorStop(1, 'rgba(0,180,0,0)');
    oc.fillStyle = og;
    oc.beginPath();
    oc.arc(or + 1, or + 1, or + 1, 0, Math.PI * 2);
    oc.fill();

    // Store on shared namespace for entity classes to access
    window._spriteCache = {
      enemyProj: this._enemyProjCanvas,
      xpOrb: this._xpOrbCanvas
    };
  }

  drawBackground(camX) {
    const ctx = this.ctx;
    // Sky gradient (cached)
    ctx.fillStyle = this._skyGradient || '#4a90d9';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.bgImages.length === 0) return;

    // Draw stitched backgrounds with parallax
    const parallax = 0.7;
    const bgScroll = camX * parallax;
    const totalW = this.bgStitchedWidth;

    // Find which bg segments to draw
    const viewLeft = bgScroll;
    const viewRight = bgScroll + this.canvas.width;

    for (let i = 0; i < this.bgImages.length; i++) {
      const segX = i * this.bgScaledWidth;
      const segR = segX + this.bgScaledWidth;
      if (segR >= viewLeft && segX <= viewRight) {
        const dx = segX - bgScroll;
        ctx.drawImage(this.bgImages[i], dx, 0, this.bgScaledWidth, this.canvas.height);
      }
    }
  }

  drawHUD(player1, player2, camX) {
    const ctx = this.ctx;

    const drawPlayerHUD = (p, label, x) => {
      // Background
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - 5, 5, 210, 55);

      // Name and level
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(label + ' Lv.' + p.level, x, 23);

      // HP bar
      const barW = 180, barH = 10, barY = 30;
      ctx.fillStyle = '#333';
      ctx.fillRect(x, barY, barW, barH);
      const hpPct = p.hp / p.maxHp;
      ctx.fillStyle = hpPct > 0.5 ? '#44cc44' : hpPct > 0.25 ? '#cccc44' : '#cc4444';
      ctx.fillRect(x, barY, barW * hpPct, barH);
      ctx.strokeStyle = '#888';
      ctx.strokeRect(x, barY, barW, barH);
      ctx.fillStyle = '#fff';
      ctx.font = '9px monospace';
      ctx.fillText(Math.ceil(p.hp) + '/' + p.maxHp, x + 4, barY + 9);

      // XP bar
      const xpY = 44;
      ctx.fillStyle = '#222';
      ctx.fillRect(x, xpY, barW, 6);
      const xpPct = p.xp / p.xpToNext;
      ctx.fillStyle = '#44aadd';
      ctx.fillRect(x, xpY, barW * xpPct, 6);
      ctx.fillStyle = '#aaa';
      ctx.font = '8px monospace';
      ctx.fillText('XP', x + 2, xpY + 5);
    };

    drawPlayerHUD(player1, 'P1 史长', 10);
    if (player2) {
      drawPlayerHUD(player2, 'P2 华', 240);
    }

    // Kill counter
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(this.canvas.width - 130, 5, 120, 22);
    ctx.fillStyle = '#fff';
    ctx.font = '11px monospace';
    ctx.fillText('击杀: ' + this.totalKills, this.canvas.width - 120, 20);

    // Boss HP bar (if boss exists)
    if (this.bossHP > 0 && this.bossMaxHP > 0) {
      const bw = 300, bh = 14, bx = (this.canvas.width - bw) / 2, by = this.canvas.height - 40;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(bx - 5, by - 5, bw + 10, bh + 14);
      ctx.fillStyle = '#600';
      ctx.fillRect(bx, by, bw, bh);
      const bPct = this.bossHP / this.bossMaxHP;
      ctx.fillStyle = bPct > 0.5 ? '#cc4444' : bPct > 0.25 ? '#cc8800' : '#ff0000';
      ctx.fillRect(bx, by, bw * bPct, bh);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BOSS 巨魔', bx + bw / 2, by - 2);
      ctx.textAlign = 'start';
    }
  }

  render(level, players, enemies, boss, projectiles, xpOrbs, camX) {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.drawBackground(camX);

    // Ground and platforms
    level.drawPlatforms(this.ctx, camX);

    // Exit portal
    level.drawExit(this.ctx, camX);

    // Draw all entities
    const drawList = [...enemies, ...xpOrbs];
    for (const b of boss) drawList.push(b);
    for (const p of players) drawList.push(p);

    // Sort by y for depth ordering
    drawList.sort((a, b) => a.y - b.y);

    for (const entity of drawList) {
      if (entity.alive === false) continue;
      const origX = entity.x;
      entity.x -= camX;
      if (entity.x + entity.width > -50 && entity.x < this.canvas.width + 50) {
        entity.draw(this.ctx);
      }
      entity.x = origX;
    }

    // Projectiles (not affected by camera)
    for (const p of projectiles) {
      const origX = p.x;
      p.x -= camX;
      if (p.x > -50 && p.x < this.canvas.width + 50) {
        p.draw(this.ctx);
      }
      p.x = origX;
    }

    // HUD (screen space, not affected by camera)
    this.drawHUD(players[0], players[1], camX);
  }
}
