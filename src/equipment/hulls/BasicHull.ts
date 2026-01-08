import { Hull } from '../Equipment';

export class BasicHull extends Hull {
  constructor() {
    super({
      id: 'basic_hull',
      name: 'Basic Hull',
      description: 'Standard wooden hull. Provides basic protection.',
      armor: 0,
      maxHealthBonus: 0,
      rarity: 'common',
      price: 0,
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 2;
  }
}


