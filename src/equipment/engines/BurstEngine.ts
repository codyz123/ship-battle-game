import { Engine, ActiveAbility } from '../Equipment';
import { Ship } from '../../entities/Ship';

export class BurstEngine extends Engine {
  constructor() {
    const burstAbility: ActiveAbility = {
      id: 'burst_boost',
      name: 'Burst',
      description: 'Gain a massive speed boost for 1 second.',
      cooldown: 1, // Reduced from 8
      duration: 1,
      activate: (ship: Ship) => {
        // Apply 5x speed boost
        ship.addSpeedModifier('burst_boost', 5.0, 1.0);
        
        // After 1 second, decay back to normal over 1 second
        setTimeout(() => {
          ship.removeSpeedModifier('burst_boost');
          ship.addSpeedModifier('burst_decay', 2.5, 0.5);
          
          setTimeout(() => {
            ship.removeSpeedModifier('burst_decay');
          }, 500);
        }, 1000);
      },
    };

    super({
      id: 'burst_engine',
      name: 'Burst Engine',
      description: 'Standard speed, but grants a powerful speed burst ability.',
      speedMultiplier: 1.0,
      turnSpeedMultiplier: 1.0,
      rarity: 'uncommon',
      price: 250,
      activeAbility: burstAbility,
    });
    
    this.inventoryWidth = 2;
    this.inventoryHeight = 2;
  }
}


