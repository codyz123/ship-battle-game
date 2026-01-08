import { Weapon } from '../Equipment';
import { Ship } from '../../entities/Ship';
import { Projectile } from '../../entities/Projectile';
import { gameEvents } from '../../core/EventBus';

export class LongCannon extends Weapon {
  constructor() {
    super({
      id: 'long_cannon',
      name: 'Long-Range Cannon',
      description: 'Extended barrel for extreme range. Perfect for sniping from a distance.',
      damage: 15,
      range: 1200, // 4x basic cannon range
      projectileSpeed: 300, // Faster to reach distant targets
      cooldown: 2.0, // Longer cooldown for balance
      rarity: 'rare',
      price: 300,
    });
    
    this.inventoryWidth = 3;
    this.inventoryHeight = 1;
  }

  fire(ship: Ship, targetX: number, targetY: number, targetZ: number): void {
    const currentTime = performance.now() / 1000;
    if (!this.canFire(currentTime)) return;

    this.lastFired = currentTime;

    const dx = targetX - ship.position.x;
    const dz = targetZ - ship.position.z;
    const angle = Math.atan2(dx, dz);

    const projectile = new Projectile({
      position: {
        x: ship.position.x + Math.sin(angle) * 6,
        y: 5, // Launch height
        z: ship.position.z + Math.cos(angle) * 6,
      },
      rotation: angle,
      ownerId: ship.id,
      damage: this.damage,
      speed: this.projectileSpeed,
      range: this.range,
      targetX: targetX,
      targetY: targetY,
      targetZ: targetZ,
      type: 'cannonball',
    });

    gameEvents.emit('projectile:fired', {
      ownerId: ship.id,
      x: ship.position.x,
      z: ship.position.z,
      angle,
    });

    ship.pendingProjectiles.push(projectile);
  }
}

