import { Creature, CreatureConfig, CreatureState } from './Creature';
import { gameEvents } from '../../core/EventBus';
import { Ship } from '../Ship';

export interface BossConfig extends CreatureConfig {
  bossName: string;
  combatRange?: number;
}

export abstract class BossCreature extends Creature {
  public readonly isBoss: boolean = true;
  public readonly bossName: string;
  public combatRange: number;
  public inCombat: boolean = false;
  public hasShownNamePopup: boolean = false;

  constructor(config: BossConfig) {
    super(config);
    this.bossName = config.bossName;
    this.combatRange = config.combatRange || 300;
    
    this.addTag('boss');
  }

  /**
   * Check if player has entered combat range and trigger name popup
   */
  checkCombatRange(playerShip: Ship): void {
    const dist = this.distanceTo(playerShip);
    
    if (dist <= this.combatRange) {
      if (!this.inCombat) {
        this.inCombat = true;
        
        // Only show name popup once per encounter
        if (!this.hasShownNamePopup) {
          this.hasShownNamePopup = true;
          gameEvents.emit('boss:combat_start', {
            bossId: this.id,
            bossName: this.bossName,
          });
        }
      }
    } else {
      // Player left combat range
      if (this.inCombat) {
        this.inCombat = false;
        gameEvents.emit('boss:combat_end', {
          bossId: this.id,
        });
      }
    }
  }

  /**
   * Override die to emit boss-specific death event with better loot
   */
  protected die(): void {
    this.isDestroyed = true;
    
    gameEvents.emit('boss:killed', {
      bossId: this.id,
      bossName: this.bossName,
      position: { x: this.position.x, z: this.position.z },
      lootValue: this.lootValue,
    });
    
    // Also emit regular creature killed event for compatibility
    gameEvents.emit('creature:killed', {
      creatureId: this.id,
      position: { x: this.position.x, z: this.position.z },
    });
  }

  /**
   * Bosses don't flee - override to do nothing
   */
  protected fleeBehavior(_deltaTime: number): void {
    // Bosses never flee - stay in attacking state
    this.state = 'attacking' as CreatureState;
  }

  /**
   * Abstract method for boss-specific environmental effects (like whirlpools)
   */
  abstract applyEnvironmentalEffects(ships: Ship[], deltaTime: number): void;
}

