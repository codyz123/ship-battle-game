import { Hull } from '../Equipment';
import { Ship } from '../../entities/Ship';
import { Projectile } from '../../entities/Projectile';

export class ReflectiveHull extends Hull {
  private shrapnelDamage: number = 3;
  private shrapnelCount: number = 5;
  private shrapnelRange: number = 30;

  constructor() {
    super({
      id: 'reflective_hull',
      name: 'Reflective Hull',
      description: 'Polished metal surface. Hard projectiles create damaging shrapnel on impact.',
      armor: 5,
      maxHealthBonus: 0,
      rarity: 'rare',
      price: 400,
    });
    
    this.inventoryWidth = 3;
    this.inventoryHeight = 2;
  }

  onDamage(ship: Ship, damage: number, source?: string): number {
    // Only create shrapnel for projectile hits
    if (source === 'projectile') {
      this.createShrapnel(ship);
    }
    
    return damage;
  }

  private createShrapnel(ship: Ship): void {
    // Create shrapnel projectiles in a short arc around the ship
    for (let i = 0; i < this.shrapnelCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      
      // Calculate target position for shrapnel arc
      const targetX = ship.position.x + Math.sin(angle) * this.shrapnelRange;
      const targetZ = ship.position.z + Math.cos(angle) * this.shrapnelRange;
      
      const shrapnel = new Projectile({
        position: {
          x: ship.position.x + Math.sin(angle) * 3,
          y: 3, // Lower launch height for shrapnel
          z: ship.position.z + Math.cos(angle) * 3,
        },
        rotation: angle,
        ownerId: ship.id,
        damage: this.shrapnelDamage,
        speed: 150,
        range: this.shrapnelRange,
        targetX: targetX,
        targetZ: targetZ,
        type: 'shrapnel',
        scale: 0.3,
      });

      ship.pendingProjectiles.push(shrapnel);
    }
  }
}

