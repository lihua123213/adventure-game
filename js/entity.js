// ==================== 动画工具 ====================
const Anim = {
  breathe(t) { return Math.sin(t * 2.5) * 0.03; },
  walkBounce(t) { return Math.abs(Math.sin(t * 8)) * 6; },
  attackLunge(t) { return Math.max(0, 1 - t * 5) * 14; },
  legSwing(t) { return Math.sin(t * 8) * 0.5; },
};

// ==================== 基础实体 ====================
class Entity {
  constructor(x, y, width, height) {
    this.x = x; this.y = y;
    this.width = width; this.height = height;
    this.vx = 0; this.vy = 0;
    this.gravity = 0.38;
    this.grounded = false;
    this.facingRight = true;
    this.alive = true;
    this.hp = 1; this.maxHp = 1;
    this.invincibleTimer = 0;
    this.image = null;
    this.flashTimer = 0;
    this.animTime = Math.random() * 100;
    this.showHpBar = false;
    this.game = null;
  }

  update(dt) {
    this.animTime += dt;
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
  }

  takeDamage(amount) {
    if (this.invincibleTimer > 0) return;
    this.hp -= amount;
    this.invincibleTimer = 0.5;
    this.flashTimer = 0.15;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      if (this.game && this instanceof Player) this.game.sound.playerDie();
      else if (this.game) this.game.sound.enemyDie();
    } else if (this.game && this instanceof Player) {
      this.game.sound.playerHurt();
    }
  }

  aabb() { return { x: this.x, y: this.y, width: this.width, height: this.height }; }

  draw(ctx) {
    if (!this.alive) return;
    ctx.save();
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height;

    if (this.flashTimer > 0 && Math.floor(this.flashTimer * 20) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }
    ctx.translate(cx, cy);
    this._drawBody(ctx);
    ctx.restore();

    // 血条
    if (this.showHpBar && this.maxHp > 0) {
      this._drawHpBar(ctx, this.x, this.y - 10, this.width, 5);
    }
  }

  _drawHpBar(ctx, x, y, w, h) {
    const pct = Math.max(0, this.hp / this.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#333';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = pct > 0.5 ? '#4c4' : pct > 0.25 ? '#cc4' : '#c44';
    ctx.fillRect(x, y, w * pct, h);
    ctx.strokeStyle = '#888';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(x, y, w, h);
  }

  _drawBody(ctx) {}
}

// ==================== 玩家 ====================
class Player extends Entity {
  constructor(x, y, image, attackType) {
    super(x, y, 64, 80);
    this.image = image;
    this.attackType = attackType; // 'melee' | 'ranged'
    this.speed = 2;
    this.jumpForce = -15;
    this.maxHp = 100; this.hp = 100;
    this.atk = 10; this.def = 2;
    this.xp = 0; this.level = 1; this.xpToNext = 30;
    this.attackTimer = 0;
    this.attackCooldown = this.attackType === 'ranged' ? 0.55 : 0.4;
    this.attackDmg = this.attackType === 'ranged' ? 12 : 18;
    this.attackBox = null;
    this.animState = 'idle';
    this._walkCycle = 0;
    // 弓箭手专用
    this._bowCharge = 0;
  }

  get isP1() { return this.attackType === 'melee'; }

  update(dt) {
    super.update(dt);
    if (!this.alive) return;

    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      if (this.attackTimer <= this.attackCooldown * 0.5) {
        this.attackBox = null;
      }
    }

    if (!this.grounded) {
      this.animState = 'jump';
    } else if (this.attackTimer > this.attackCooldown * 0.15) {
      this.animState = 'attack';
      this._bowCharge = Math.min(1, this._bowCharge + dt * 8);
    } else if (Math.abs(this.vx) > 0.3) {
      this.animState = 'walk';
      this._walkCycle += dt;
      this._bowCharge = 0;
    } else {
      this.animState = 'idle';
      this._walkCycle = 0;
      this._bowCharge = 0;
    }
  }

  handleInput(input, projectiles) {
    if (!this.alive) return;
    this.vx = 0;
    const left  = this.attackType === 'melee' ? 'KeyA' : 'ArrowLeft';
    const right = this.attackType === 'melee' ? 'KeyD' : 'ArrowRight';
    const jump  = this.attackType === 'melee' ? 'KeyW' : 'ArrowUp';
    const atk   = this.attackType === 'melee' ? 'KeyJ' : 'Space';

    const airMul = this.grounded ? 1 : 0.85;
    if (input.isDown(left))  { this.vx = -this.speed * airMul; this.facingRight = false; }
    if (input.isDown(right)) { this.vx =  this.speed * airMul; this.facingRight = true; }
    if (input.wasPressed(jump) && this.grounded) {
      this.vy = this.jumpForce;
    }
    if (input.wasPressed(atk) && this.attackTimer <= 0) {
      this.attackTimer = this.attackCooldown;
      if (this.attackType === 'melee') {
        const atkW = 55, atkH = 50;
        const atkX = this.facingRight ? this.width - 20 : -(atkW - 20);
        this.attackBox = { x: atkX, y: this.height / 2 - atkH / 2 + 10, width: atkW, height: atkH };
      } else {
        // 远程：射出箭矢
        if (projectiles) {
          const arrowX = this.facingRight ? this.x + this.width : this.x - 20;
          const arrowY = this.y + this.height * 0.35;
          projectiles.push(new Projectile(arrowX, arrowY,
            (this.facingRight ? 6 : -6), 0, this.attackDmg, 'player'));
        }
      }
    }
  }

  _drawBody(ctx) {
    const dir = this.facingRight ? 1 : -1;
    const t = this.animTime;

    // === 远程：待机/行走时画弓 ===
    if (this.attackType === 'ranged' && this.animState !== 'attack') {
      this._drawWithBow(ctx, dir);
      return;
    }

    // === 攻击动画 ===
    if (this.animState === 'attack') {
      const progress = 1 - Math.max(0, this.attackTimer / this.attackCooldown);
      if (this.attackType === 'melee') {
        this._drawAxeAttack(ctx, dir, progress);
      } else {
        this._drawBowAttack(ctx, dir, progress);
      }
      return;
    }

    // === 跳跃 ===
    if (this.animState === 'jump') {
      const s = 1 + (this.vy < 0 ? -this.vy * 0.015 : 0);
      ctx.scale(dir * (1 / s), s);
      if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height, this.width, this.height);
      return;
    }

    // === 步行 ===
    if (this.animState === 'walk') {
      const bounce = Anim.walkBounce(this._walkCycle);
      ctx.translate(0, -bounce);
      ctx.scale(dir * 1.02, 0.98);
      if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height, this.width, this.height);
      this._drawLegs(ctx, this._walkCycle);
      return;
    }

    // === 待机 ===
    const breath = Anim.breathe(t);
    ctx.scale(dir * (1 + breath * 0.4), 1 - breath * 0.3);
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height + breath * 2, this.width, this.height);
  }

  // ---- 近战挥斧 ----
  _drawAxeAttack(ctx, dir, progress) {
    const lunge = Anim.attackLunge(this.attackTimer);
    ctx.translate(dir * lunge, -Math.abs(lunge) * 0.12);
    ctx.scale(dir * 1.12, 0.88);
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height, this.width, this.height);

    const handleLen = 36;
    const swingAngle = -0.7 + progress * 2.2;

    ctx.save();
    ctx.translate(dir * (this.width * 0.3), -this.height * 0.5);
    ctx.rotate(dir * swingAngle);

    // 斧柄
    ctx.fillStyle = '#6B4226';
    ctx.fillRect(-3, -handleLen * 0.05, 5, handleLen);

    // 斧柄纹理
    ctx.fillStyle = '#8B5A3A';
    ctx.fillRect(-1, -handleLen * 0.02, 2, handleLen * 0.7);

    // 斧头 - 宽刃双面
    const headY = -handleLen;
    const headW = 34;
    const headH = 20;
    ctx.fillStyle = '#888';
    ctx.beginPath();
    // 斧头主体
    ctx.moveTo(-headW * 0.45, headY);
    ctx.lineTo(-headW * 0.35, headY + headH * 0.6);
    ctx.lineTo(headW * 0.12, headY + headH * 0.5);
    ctx.lineTo(headW * 0.15, headY - headH * 0.15);
    ctx.lineTo(headW * 0.08, headY - headH * 0.5);
    ctx.lineTo(-headW * 0.35, headY - headH * 0.1);
    ctx.closePath();
    ctx.fill();

    // 斧刃高光
    const bladeGrad = ctx.createLinearGradient(-headW * 0.4, 0, headW * 0.1, 0);
    bladeGrad.addColorStop(0, '#C0C0C0');
    bladeGrad.addColorStop(0.5, '#F0F0F0');
    bladeGrad.addColorStop(1, '#999');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-headW * 0.38, headY - 2);
    ctx.lineTo(-headW * 0.3, headY + headH * 0.35);
    ctx.quadraticCurveTo(0, headY + headH * 0.45, headW * 0.06, headY + headH * 0.3);
    ctx.lineTo(headW * 0.1, headY - 2);
    ctx.quadraticCurveTo(headW * 0.05, headY - headH * 0.3, -headW * 0.28, headY - headH * 0.05);
    ctx.closePath();
    ctx.fill();

    // 斧头背面尖角
    ctx.fillStyle = '#777';
    ctx.beginPath();
    ctx.moveTo(-headW * 0.45, headY);
    ctx.lineTo(-headW * 0.55, headY - headH * 0.3);
    ctx.lineTo(-headW * 0.38, headY - 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // 挥砍轨迹
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#dddddd';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    const arcR = 52;
    const aStart = -0.4 + progress * 1.6;
    ctx.beginPath();
    ctx.arc(dir * 3, -this.height * 0.48, arcR, aStart - 0.4, aStart + 0.4);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  // ---- 远程射箭 ----
  _drawBowAttack(ctx, dir, progress) {
    ctx.scale(dir * 1.05, 0.95);
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height, this.width, this.height);

    const armX = dir * (this.width * 0.3);
    const armY = -this.height * 0.5;
    const bowSize = 30;
    const drawBack = progress * 14;

    ctx.save();
    ctx.translate(armX, armY);

    // 弓臂
    ctx.strokeStyle = '#6B3A2A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, bowSize, -1.3, 1.3);
    ctx.stroke();

    // 弓臂外层
    ctx.strokeStyle = '#8B5A3A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, bowSize + 2, -1.3, 1.3);
    ctx.stroke();

    // 弓弦
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const sx = Math.sin(-1.3) * bowSize;
    const sy = Math.cos(-1.3) * bowSize;
    const ex = Math.sin(1.3) * bowSize;
    const ey = Math.cos(1.3) * bowSize;
    const midX = (sx + ex) / 2 - drawBack;
    const midY = (sy + ey) / 2;
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(midX, midY, ex, ey);
    ctx.stroke();

    // 箭矢
    if (progress > 0.2) {
      ctx.strokeStyle = '#8B7355';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX - ex + sx, midY - ey + sy);
      ctx.stroke();
      // 箭头
      ctx.fillStyle = '#ccc';
      ctx.beginPath();
      ctx.moveTo(midX - ex + sx, midY - ey + sy);
      ctx.lineTo(midX - ex + sx + 4, midY - ey + sy - 6);
      ctx.lineTo(midX - ex + sx - 4, midY - ey + sy - 6);
      ctx.closePath();
      ctx.fill();
      // 箭羽
      ctx.fillStyle = '#c44';
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX + 4, midY - 5);
      ctx.lineTo(midX - 4, midY - 5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // ---- 待机/行走时持弓 ----
  _drawWithBow(ctx, dir) {
    const bounce = this.animState === 'walk' ? Anim.walkBounce(this._walkCycle) : Anim.breathe(this.animTime) * 6;
    const sx = this.animState === 'walk' ? 1.02 : 1;
    const sy = this.animState === 'walk' ? 0.98 : 1;
    ctx.translate(0, -bounce);
    ctx.scale(dir * sx, sy);
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height, this.width, this.height);

    if (this.animState === 'walk') this._drawLegs(ctx, this._walkCycle);

    // 背上或手持的小弓
    const bowX = dir * (this.width * 0.15);
    const bowY = -this.height * 0.6;
    const bowR = 18;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.translate(bowX, bowY);
    ctx.rotate(dir * 0.5);
    ctx.strokeStyle = '#6B3A2A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, bowR, -1.2, 1.2);
    ctx.stroke();
    // 弦
    ctx.strokeStyle = '#ccc';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.sin(-1.2) * bowR, Math.cos(-1.2) * bowR);
    ctx.lineTo(Math.sin(1.2) * bowR, Math.cos(1.2) * bowR);
    ctx.stroke();
    ctx.restore();
  }

  _drawLegs(ctx, cycle) {
    const legLen = 14, legW = 8;
    const swing = Anim.legSwing(cycle);
    const baseY = -this.height * 0.15;
    ctx.fillStyle = '#2a1a0a';
    ctx.save(); ctx.translate(-8, baseY); ctx.rotate(swing);
    ctx.fillRect(-legW / 2, 0, legW, legLen); ctx.restore();
    ctx.save(); ctx.translate(8, baseY); ctx.rotate(-swing);
    ctx.fillRect(-legW / 2, 0, legW, legLen); ctx.restore();
  }

  addXp(amount) {
    this.xp += amount;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.floor(this.xpToNext * 1.4);
      this.maxHp += 15; this.hp = this.maxHp;
      this.atk += 3; this.attackDmg += 4;
      if (this.game) this.game.sound.levelUp();
    }
  }

  getInputState(input) {
    const left  = this.attackType === 'melee' ? 'KeyA' : 'ArrowLeft';
    const right = this.attackType === 'melee' ? 'KeyD' : 'ArrowRight';
    const jump  = this.attackType === 'melee' ? 'KeyW' : 'ArrowUp';
    const atk   = this.attackType === 'melee' ? 'KeyJ' : 'Space';
    return {
      left: input.isDown(left), right: input.isDown(right),
      jump: input.wasPressed(jump) && this.grounded,
      attack: input.wasPressed(atk) && this.attackTimer <= 0,
      facingRight: this.facingRight
    };
  }
}

// ==================== 近战敌人 ====================
class MeleeEnemy extends Entity {
  constructor(x, y, image) {
    super(x, y, 48, 56);
    this.image = image;
    this.maxHp = 50; this.hp = 50; this.showHpBar = true;
    this.atk = 8; this.speed = 1.5;
    this.chaseRange = 250; this.attackRange = 55;
    this.attackTimer = 0; this.attackCooldown = 1.2;
    this.patrolDir = 1; this.patrolTimer = 0;
    this.xpDrop = 20;
  }

  update(dt, player) {
    super.update(dt);
    if (!this.alive) return;
    if (this.attackTimer > 0) this.attackTimer -= dt;
    const dx = player.x - this.x;
    const dist = Math.abs(dx);
    if (dist < this.chaseRange && player.alive) {
      this.facingRight = dx > 0;
      const inAttackRange = CollisionManager.aabbOverlap(
        { x: this.x - 10, y: this.y, width: this.width + 20, height: this.height },
        player.aabb()
      );
      this.vx = inAttackRange ? 0 : (dx > 0 ? 1 : -1) * this.speed;
      if (inAttackRange && this.attackTimer <= 0) {
        this.attackTimer = this.attackCooldown;
        player.takeDamage(this.atk);
      }
    } else {
      this.patrolTimer -= dt;
      if (this.patrolTimer <= 0) { this.patrolDir *= -1; this.patrolTimer = 2 + Math.random() * 2; }
      this.vx = this.patrolDir * this.speed * 0.5;
      this.facingRight = this.patrolDir > 0;
    }
  }

  _drawBody(ctx) {
    const dir = this.facingRight ? 1 : -1;
    const bob = Math.abs(this.vx) > 0.3 ? Anim.walkBounce(this.animTime) * 0.6 : Anim.breathe(this.animTime) * 10;
    ctx.scale(dir, 1);
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height + bob, this.width, this.height);
    ctx.fillStyle = '#f33';
    ctx.fillRect(dir * (this.width * 0.2) - 2, -this.height + this.height * 0.25, 5, 5);
  }
}

// ==================== 远程敌人 ====================
class RangedEnemy extends Entity {
  constructor(x, y, image) {
    super(x, y, 42, 54);
    this.image = image;
    this.maxHp = 40; this.hp = 40; this.showHpBar = true;
    this.atk = 10;
    this.shootRange = 300; this.fleeRange = 80;
    this.shootTimer = 0; this.shootCooldown = 2;
    this.speed = 1.2;
    this.patrolDir = 1; this.patrolTimer = 0;
    this.xpDrop = 25;
  }

  update(dt, player, projectiles) {
    super.update(dt);
    if (!this.alive) return;
    if (this.shootTimer > 0) this.shootTimer -= dt;
    const dx = player.x - this.x;
    const dist = Math.abs(dx);
    if (dist < this.shootRange && player.alive) {
      this.vx = 0; this.facingRight = dx > 0;
      if (this.shootTimer <= 0) {
        this.shootTimer = this.shootCooldown;
        projectiles.push(new Projectile(
          this.facingRight ? this.x + this.width : this.x - 14,
          this.y + this.height / 2 - 6,
          this.facingRight ? 4 : -4, 0, this.atk, 'enemy'
        ));
      }
    } else {
      this.patrolTimer -= dt;
      if (this.patrolTimer <= 0) { this.patrolDir *= -1; this.patrolTimer = 2 + Math.random() * 2; }
      this.vx = this.patrolDir * this.speed * 0.5;
      this.facingRight = this.patrolDir > 0;
    }
  }

  _drawBody(ctx) {
    const dir = this.facingRight ? 1 : -1;
    const bob = Math.sin(this.animTime * 2) * 3;
    ctx.scale(dir, 1);
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height + bob, this.width, this.height);
  }
}

// ==================== Boss ====================
class Boss extends Entity {
  constructor(x, y, image) {
    super(x, y, 100, 120);
    this.image = image;
    this.maxHp = 500; this.hp = 500; this.showHpBar = true;
    this.atk = 17; this.speed = 0.7;
    this.phase = 1;
    this.meleeTimer = 0; this.meleeCooldown = 1.5;
    this.rangedTimer = 0; this.rangedCooldown = 5;
    this.chargeTimer = 0; this.chargeCooldown = 8;
    this.chargeDuration = 1.8;
    this._chargeTimeLeft = 0;
    this.charging = false; this.chargeDir = 0;
    this.xpDrop = 200; this.defeated = false;
    this.telegraphTimer = 0;
    this.pendingAttack = null;
  }

  update(dt, players, projectiles) {
    super.update(dt);
    if (!this.alive) return;

    // Telegraph phase — boss pauses and shows warning
    if (this.telegraphTimer > 0) {
      this.telegraphTimer -= dt;
      this.vx *= 0.85;
      if (this.telegraphTimer <= 0 && this.pendingAttack) {
        this.pendingAttack();
        this.pendingAttack = null;
      }
      return;
    }

    const hpPct = this.hp / this.maxHp;
    this.phase = hpPct > 0.6 ? 1 : hpPct > 0.3 ? 2 : 3;
    const spdMul = 1 + (this.phase - 1) * 0.35;
    const cdMul = 1 - (this.phase - 1) * 0.15;
    if (this.meleeTimer > 0) this.meleeTimer -= dt;
    if (this.rangedTimer > 0) this.rangedTimer -= dt;
    if (this.chargeTimer > 0 && !this.charging) this.chargeTimer -= dt;

    const alive = players.filter(p => p.alive);
    const target = alive.sort(
      (a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y)
    )[0];
    if (!target) { this.vx = 0; return; }

    const dx = target.x - this.x;
    const dist = Math.abs(dx);

    // In 2P mode, find a far-away player for ranged attacks
    const farTarget = alive.length > 1
      ? alive.filter(p => p !== target && Math.abs(p.x - this.x) > 150).sort(
          (a, b) => Math.abs(b.x - this.x) - Math.abs(a.x - this.x)
        )[0]
      : null;

    if (this.charging) {
      this.vx = this.chargeDir * 5 * spdMul;
      this._chargeTimeLeft -= dt;
      this.facingRight = this.chargeDir > 0;
      if ((this.grounded && dist < 30) || this._chargeTimeLeft <= 0 || (this.chargeDir > 0 && dx < -20) || (this.chargeDir < 0 && dx > 20)) {
        this.charging = false; this.vx = 0;
        this.chargeTimer = this.chargeCooldown * cdMul;
      }
    } else if (this.chargeTimer <= 0 && this.phase >= 2 && this.grounded && dist > 60 && dist < 300) {
      const chargeTarget = target;
      this._telegraph(() => {
        const rdx = chargeTarget.x - this.x;
        this._chargeTimeLeft = this.chargeDuration;
        this.charging = true; this.chargeDir = rdx > 0 ? 1 : -1;
        this.facingRight = this.chargeDir > 0;
      }, 0.45);
    } else if (this.rangedTimer <= 0 && this.phase >= 2 && (dist > 150 || farTarget)) {
      const rangedTarget = farTarget || target;
      this._telegraph(() => {
        const rdx = rangedTarget.x - this.x;
        this.rangedTimer = this.rangedCooldown * cdMul;
        this.vx = 0; this.facingRight = rdx > 0;
        for (let i = -1; i <= 1; i++) {
          projectiles.push(new Projectile(
            this.x + this.width / 2, this.y + this.height / 2 + i * 20,
            (rdx > 0 ? 1 : -1) * 2.5, i * 0.8, this.atk * 0.6, 'enemy'
          ));
        }
      }, 0.4);
    } else if (dist > 50 && !this.charging) {
      this.vx = (dx > 0 ? 1 : -1) * this.speed * spdMul;
      this.facingRight = dx > 0;
    } else if (!this.charging) {
      this.vx = 0;
      if (this.meleeTimer <= 0 && dist < 60) {
        this._telegraph(() => {
          this.meleeTimer = this.meleeCooldown * cdMul;
          for (const p of players) {
            if (p.alive && CollisionManager.aabbOverlap(this.aabb(), p.aabb())) {
              p.takeDamage(this.atk * (1 + (this.phase - 1) * 0.3));
            }
          }
        }, 0.35);
      }
    }
  }

  _telegraph(action, duration) {
    this.telegraphTimer = duration;
    this.pendingAttack = action;
    this.vx = 0;
  }

  _drawBody(ctx) {
    const dir = this.facingRight ? 1 : -1;
    const isTelegraphing = this.telegraphTimer > 0;
    const shake = this.charging ? Math.sin(this.animTime * 15) * 5 : 0;
    const sz = this.charging ? 1.18 : 1 + Math.sin(this.animTime * 1.5) * 0.05;
    ctx.translate(shake, 0);

    // Telegraph flash effect
    if (isTelegraphing) {
      const flash = Math.sin(this.animTime * 20) * 0.5 + 0.5;
      ctx.fillStyle = `rgba(255, 0, 0, ${flash * 0.4})`;
      ctx.fillRect(-this.width / 2 - 15, -this.height - 15, this.width + 30, this.height + 15);
      // Exclamation mark above boss
      ctx.fillStyle = '#ff3333';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      const bob = Math.sin(this.animTime * 8) * 3;
      ctx.fillText('!', 0, -this.height - 18 + bob);
      ctx.textAlign = 'start';
    }

    ctx.scale(dir * sz, sz * (this.charging ? 0.85 : 1));
    if (this.image) ctx.drawImage(this.image, -this.width / 2, -this.height, this.width, this.height);
  }
}

// ==================== 弹道 ====================
class Projectile {
  constructor(x, y, vx, vy, damage, owner) {
    this.x = x; this.y = y;
    this.width = owner === 'player' ? 22 : 14;
    this.height = 8;
    this.vx = vx; this.vy = vy;
    this.damage = damage;
    this.owner = owner;
    this.alive = true;
    this.lifetime = 3;
    this.animTime = 0;
  }

  update(dt) {
    this.x += this.vx; this.y += this.vy;
    this.lifetime -= dt;
    this.animTime += dt;
    if (this.lifetime <= 0) this.alive = false;
  }

  draw(ctx) {
    const a = this.lifetime < 0.5 ? this.lifetime / 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = a;
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;

    if (this.owner === 'player') {
      // 箭矢形状
      const angle = Math.atan2(this.vy, this.vx);
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      // 箭身
      ctx.strokeStyle = '#8B7355';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-this.width / 2, 0);
      ctx.lineTo(this.width / 2, 0);
      ctx.stroke();
      // 箭头
      ctx.fillStyle = '#ccc';
      ctx.beginPath();
      ctx.moveTo(this.width / 2, 0);
      ctx.lineTo(this.width / 2 - 7, -4);
      ctx.lineTo(this.width / 2 - 7, 4);
      ctx.closePath();
      ctx.fill();
      // 箭羽
      ctx.fillStyle = '#c44';
      ctx.beginPath();
      ctx.moveTo(-this.width / 2, 0);
      ctx.lineTo(-this.width / 2 + 5, -4);
      ctx.lineTo(-this.width / 2 + 5, 4);
      ctx.closePath();
      ctx.fill();
      // 拖尾
      ctx.globalAlpha = a * 0.3;
      ctx.fillStyle = '#ffdd57';
      ctx.beginPath();
      ctx.arc(-this.width / 2, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const r = this.width / 2;
      // Use cached sprite if available, otherwise draw inline
      const cached = window._spriteCache && window._spriteCache.enemyProj;
      if (cached) {
        ctx.drawImage(cached, cx - r, cy - r, r * 2, r * 2);
      } else {
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, '#fff');
        grad.addColorStop(0.5, '#ff4444');
        grad.addColorStop(1, 'rgba(200,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 拖尾
      ctx.globalAlpha = a * 0.4;
      ctx.fillStyle = '#f88';
      ctx.beginPath();
      ctx.arc(cx - this.vx * 0.6, cy, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ==================== 经验球 ====================
class XpOrb {
  constructor(x, y, value) {
    this.x = x; this.y = y;
    this.width = 8; this.height = 8;
    this.value = value;
    this.alive = true;
    this.lifetime = 15;
    this.magnetRange = 60;
    this.bobOffset = Math.random() * Math.PI * 2;
    this.animTime = 0;
  }

  update(dt) {
    this.lifetime -= dt; this.animTime += dt;
    if (this.lifetime <= 0) this.alive = false;
  }

  draw(ctx) {
    const a = this.lifetime < 3 ? this.lifetime / 3 : 1;
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2 + Math.sin(this.bobOffset + this.animTime * 4) * 3;
    ctx.save();
    ctx.globalAlpha = a;
    const r = this.width / 2 + 1;
    const cached = window._spriteCache && window._spriteCache.xpOrb;
    if (cached) {
      ctx.drawImage(cached, cx - r, cy - r, r * 2, r * 2);
    } else {
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(0.4, '#4f4');
      grad.addColorStop(1, 'rgba(0,180,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
