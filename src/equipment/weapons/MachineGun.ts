import { Weapon } from '../Equipment';
import { Ship } from '../../entities/Ship';
import { Projectile } from '../../entities/Projectile';
import { gameEvents } from '../../core/EventBus';

export class MachineGun extends Weapon {
  constructor() {
    super({
      id: 'machine_gun',
      name: 'Repeating Cannon',
      description: 'Rapid fire cannon. Lower damage per shot but overwhelming rate of fire.',
      damage: 5,
      range: 180,
      projectileSpeed: 300,
      cooldown: 0.15,
      rarity: 'rare',
      price: 350,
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
    const angle = Math.atan2(dx, dz);

    // Add slight inaccuracy for machine gun feel
    const spread = (Math.random() - 0.5) * 0.1;
    const spreadX = Math.sin(spread) * 20;
    const spreadZ = Math.cos(spread) * 20;

    const projectile = new Projectile({
      position: {
        x: ship.position.x + Math.sin(angle) * 5,
        y: 5, // Launch height
        z: ship.position.z + Math.cos(angle) * 5,
      },
      rotation: angle + spread,
      ownerId: ship.id,
      damage: this.damage,
      speed: this.projectileSpeed,
      range: this.range,
      targetX: targetX + spreadX,
      targetY: targetY,
      targetZ: targetZ + spreadZ,
      type: 'bullet',
      scale: 0.6,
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

