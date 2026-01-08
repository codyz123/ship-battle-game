import { Engine } from '../Equipment';

export class BasicEngine extends Engine {
  constructor() {
    super({
      id: 'basic_engine',
      name: 'Basic Engine',
      description: 'Standard ship propulsion. Gets the job done.',
      speedMultiplier: 1.0,
      turnSpeedMultiplier: 1.0,
      rarity: 'common',
      price: 0,
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 2;
  }
}


