import { Weapon } from '../Equipment';
import { Ship } from '../../entities/Ship';
import { Projectile } from '../../entities/Projectile';
import { gameEvents } from '../../core/EventBus';

export class Shotgun extends Weapon {
  private pelletCount: number = 8;
  private spreadAngle: number = Math.PI / 4 * 0.6; // 27 degree spread (reduced 40%)

  constructor() {
    super({
      id: 'shotgun',
      name: 'Grapeshot Cannon',
      description: 'Fires a spread of projectiles. Devastating at close range.',
      damage: 6, // Per pellet
      range: 120, // +50% range
      projectileSpeed: 180,
      cooldown: 1.5,
      rarity: 'uncommon',
      price: 200,
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 2;
  }

  fire(ship: Ship, targetX: number, targetY: number, targetZ: number): void {
    const currentTime = performance.now() / 1000;
    if (!this.canFire(currentTime)) return;

    this.lastFired = currentTime;

    const dx = targetX - ship.position.x;
    const dz = targetZ - ship.position.z;
    const baseAngle = Math.atan2(dx, dz);

    // Fire multiple pellets in a spread pattern
    const distToTarget = Math.sqrt(dx * dx + dz * dz);
    const targetDist = Math.min(distToTarget, this.range);
    
    for (let i = 0; i < this.pelletCount; i++) {
      const angleOffset = (i / (this.pelletCount - 1) - 0.5) * this.spreadAngle;
      const angle = baseAngle + angleOffset;
      
      // Calculate spread target position for each pellet
      const pelletTargetX = ship.position.x + Math.sin(angle) * targetDist;
      const pelletTargetZ = ship.position.z + Math.cos(angle) * targetDist;

      const projectile = new Projectile({
        position: {
          x: ship.position.x + Math.sin(angle) * 5,
          y: 5, // Launch height
          z: ship.position.z + Math.cos(angle) * 5,
        },
        rotation: angle,
        ownerId: ship.id,
        damage: this.damage,
        speed: this.projectileSpeed + Math.random() * 20 - 10, // Slight speed variation
        range: this.range,
        targetX: pelletTargetX,
        targetY: targetY,
        targetZ: pelletTargetZ,
        type: 'pellet',
        scale: 0.5,
      });

      ship.pendingProjectiles.push(projectile);
    }

    gameEvents.emit('projectile:fired', {
      ownerId: ship.id,
      x: ship.position.x,
      z: ship.position.z,
      angle: baseAngle,
    });
  }
}

