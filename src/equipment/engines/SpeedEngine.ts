import { Engine } from '../Equipment';

export class SpeedEngine extends Engine {
  constructor() {
    super({
      id: 'speed_engine',
      name: 'Swift Engine',
      description: 'Enhanced propulsion for 2x base speed!',
      speedMultiplier: 2.0,
      turnSpeedMultiplier: 1.2,
      rarity: 'uncommon',
      price: 200,
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 2;
  }
}


