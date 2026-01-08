import { Weapon } from '../Equipment';
import { Ship } from '../../entities/Ship';
import { Projectile } from '../../entities/Projectile';
import { gameEvents } from '../../core/EventBus';

export class BasicCannon extends Weapon {
  constructor() {
    super({
      id: 'basic_cannon',
      name: 'Basic Cannon',
      description: 'A standard ship cannon. Reliable but unexceptional.',
      damage: 15,
      range: 300,
      projectileSpeed: 250,
      cooldown: 1.0,
      rarity: 'common',
      price: 0, // Starting equipment
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 1;
  }

  fire(ship: Ship, targetX: number, targetY: number, targetZ: number): void {
    const currentTime = performance.now() / 1000;
    if (!this.canFire(currentTime)) return;

    this.lastFired = currentTime;

    // Calculate direction to target
    const dx = targetX - ship.position.x;
    const dz = targetZ - ship.position.z;
    const angle = Math.atan2(dx, dz);

    // Calculate cannon tip position
    // Cannon is mounted on platform on boat, barrel extends forward
    const cannonMountHeight = 6; // Height of cannon above water
    const cannonBarrelLength = 4; // How far the barrel extends
    
    // Cannon tip position in world space (rotates with weapon aim, not ship)
    const cannonTipX = ship.position.x + Math.sin(angle) * cannonBarrelLength;
    const cannonTipZ = ship.position.z + Math.cos(angle) * cannonBarrelLength;

    // Create projectile with target position for ballistic arc
    const projectile = new Projectile({
      position: {
        x: cannonTipX,
        y: cannonMountHeight, // Launch from cannon height
        z: cannonTipZ,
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

    // Add to game via event (use cannon tip for effects)
    gameEvents.emit('projectile:fired', {
      ownerId: ship.id,
      x: cannonTipX,
      z: cannonTipZ,
      angle,
    });

    // The game will handle adding the projectile to the entity manager
    ship.pendingProjectiles.push(projectile);
  }
}

