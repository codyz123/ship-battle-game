import { Weapon } from '../Equipment';
import { Ship } from '../../entities/Ship';
import { Projectile } from '../../entities/Projectile';
import { gameEvents } from '../../core/EventBus';

export class Flamethrower extends Weapon {
  private isFiring: boolean = false;

  constructor() {
    super({
      id: 'flamethrower',
      name: 'Greek Fire Thrower',
      description: 'Spews flames that ignite enemy ships. Burns over time.',
      damage: 0.6, // Direct damage per particle (reduced 80%)
      range: 150, // +50% range
      projectileSpeed: 120,
      cooldown: 0.05, // Continuous stream
      rarity: 'rare',
      price: 400,
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 2;
  }

  fire(ship: Ship, targetX: number, _targetY: number, targetZ: number): void {
    const currentTime = performance.now() / 1000;
    if (!this.canFire(currentTime)) return;

    this.lastFired = currentTime;
    this.isFiring = true;

    const dx = targetX - ship.position.x;
    const dz = targetZ - ship.position.z;
    const angle = Math.atan2(dx, dz);

    // Fire multiple flame particles from flamethrower nozzle
    // Flamethrower nozzle is at cannon height + barrel length forward
    const nozzleHeight = 6; // Match cannon mount height
    const nozzleDistance = 5; // How far the nozzle extends
    
    const particleCount = 3;
    for (let i = 0; i < particleCount; i++) {
      const spread = (Math.random() - 0.5) * 0.4;
      const speedVariation = 0.8 + Math.random() * 0.4;

      const projectile = new Projectile({
        position: {
          x: ship.position.x + Math.sin(angle) * nozzleDistance,
          y: nozzleHeight,
          z: ship.position.z + Math.cos(angle) * nozzleDistance,
        },
        rotation: angle + spread,
        ownerId: ship.id,
        damage: this.damage,
        speed: this.projectileSpeed * speedVariation,
        range: this.range,
        type: 'flame',
        scale: 0.8 + Math.random() * 0.4,
        burnDamage: 2, // Damage over time
        burnDuration: 3, // Seconds
      });

      ship.pendingProjectiles.push(projectile);
    }

    gameEvents.emit('projectile:fired', {
      ownerId: ship.id,
      x: ship.position.x,
      z: ship.position.z,
      angle,
    });
  }

  stopFiring(): void {
    this.isFiring = false;
  }

  getIsFiring(): boolean {
    return this.isFiring;
  }
}


