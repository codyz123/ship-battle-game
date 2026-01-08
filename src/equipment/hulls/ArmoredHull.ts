import { Hull } from '../Equipment';
import { Ship } from '../../entities/Ship';

export class ArmoredHull extends Hull {
  private damageReduction: number = 0.2; // 20% damage reduction

  constructor() {
    super({
      id: 'armored_hull',
      name: 'Armored Hull',
      description: 'Reinforced with metal plating. Reduces all damage by 20%.',
      armor: 20,
      maxHealthBonus: 20,
      rarity: 'uncommon',
      price: 300,
    });
    
    this.inventoryWidth = 3;
    this.inventoryHeight = 2;
  }

  onDamage(_ship: Ship, damage: number, _source?: string): number {
    // Reduce incoming damage
    return damage * (1 - this.damageReduction);
  }
}


