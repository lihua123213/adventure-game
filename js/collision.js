class CollisionManager {
  static aabbOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  static resolvePhysics(entity, platforms) {
    entity.grounded = false;

    // Apply gravity
    entity.vy += entity.gravity || 0.6;

    // Apply velocity
    entity.x += entity.vx;
    entity.y += entity.vy;

    // Platform collision
    for (const p of platforms) {
      if (!this.aabbOverlap(entity, p)) continue;

      const overlapLeft = (entity.x + entity.width) - p.x;
      const overlapRight = (p.x + p.width) - entity.x;
      const overlapTop = (entity.y + entity.height) - p.y;
      const overlapBottom = (p.y + p.height) - entity.y;

      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

      // Bias toward vertical resolution when falling onto a platform
      const resolveTop = minOverlap === overlapTop || (entity.vy >= 0 && overlapTop < overlapLeft && overlapTop < overlapRight);

      if (resolveTop && entity.vy >= 0) {
        entity.y = p.y - entity.height;
        entity.vy = 0;
        entity.grounded = true;
      } else if (minOverlap === overlapBottom && entity.vy < 0) {
        entity.y = p.y + p.height;
        entity.vy = 0;
      } else if (minOverlap === overlapLeft) {
        entity.x = p.x - entity.width;
        entity.vx = 0;
      } else if (minOverlap === overlapRight) {
        entity.x = p.x + p.width;
        entity.vx = 0;
      }
    }
  }

  static checkAttackHits(attacker, targets) {
    if (!attacker.attackBox) return [];
    const box = {
      x: attacker.x + attacker.attackBox.x,
      y: attacker.y + attacker.attackBox.y,
      width: attacker.attackBox.width,
      height: attacker.attackBox.height
    };
    return targets.filter(t => t.alive && this.aabbOverlap(box, t));
  }

  static collectXpOrbs(player, orbs) {
    const collected = [];
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      // Magnet effect
      const dx = player.x + player.width / 2 - (orb.x + orb.width / 2);
      const dy = player.y + player.height / 2 - (orb.y + orb.height / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < orb.magnetRange) {
        const speed = 3;
        orb.x += (dx / dist) * speed;
        orb.y += (dy / dist) * speed;
      }
      if (this.aabbOverlap(player, orb)) {
        collected.push(orb);
        orbs.splice(i, 1);
      }
    }
    return collected;
  }
}
