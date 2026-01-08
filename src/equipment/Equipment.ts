import { Ship } from '../entities/Ship';

export type EquipmentSlot = 'weapon' | 'hull' | 'engine' | 'extra';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface EquipmentStats {
  damage?: number;
  range?: number;
  cooldown?: number;
  speed?: number;
  turnSpeed?: number;
  armor?: number;
  maxHealth?: number;
  healthRegen?: number;
}

export interface ActiveAbility {
  id: string;
  name: string;
  description: string;
  cooldown: number;
  duration?: number;
  icon?: string;
  activate: (ship: Ship) => void;
}

export abstract class Equipment {
  public id: string;
  public name: string;
  public description: string;
  public slot: EquipmentSlot;
  public rarity: ItemRarity;
  public stats: EquipmentStats;
  public activeAbility?: ActiveAbility;
  public price: number;
  
  // Inventory size (for unequipped items)
  public inventoryWidth: number = 2;
  public inventoryHeight: number = 2;

  constructor(config: {
    id: string;
    name: string;
    description: string;
    slot: EquipmentSlot;
    rarity?: ItemRarity;
    stats?: EquipmentStats;
    price?: number;
  }) {
    this.id = config.id;
    this.name = config.name;
    this.description = config.description;
    this.slot = config.slot;
    this.rarity = config.rarity || 'common';
    this.stats = config.stats || {};
    this.price = config.price || 100;
  }

  // Called when equipped
  onEquip(_ship: Ship): void {}

  // Called when unequipped
  onUnequip(_ship: Ship): void {}

  // Called every frame while equipped
  update(_ship: Ship, _deltaTime: number): void {}

  // Get the combined stats this equipment provides
  getStats(): EquipmentStats {
    return { ...this.stats };
  }
}

// Base class for weapons
export abstract class Weapon extends Equipment {
  public damage: number = 15;
  public range: number = 150;
  public projectileSpeed: number = 200;
  public cooldown: number = 1.0;
  public lastFired: number = 0;

  constructor(config: {
    id: string;
    name: string;
    description: string;
    damage?: number;
    range?: number;
    projectileSpeed?: number;
    cooldown?: number;
    rarity?: ItemRarity;
    price?: number;
  }) {
    super({
      ...config,
      slot: 'weapon',
      stats: {
        damage: config.damage,
        range: config.range,
        cooldown: config.cooldown,
      },
    });
    
    if (config.damage) this.damage = config.damage;
    if (config.range) this.range = config.range;
    if (config.projectileSpeed) this.projectileSpeed = config.projectileSpeed;
    if (config.cooldown) this.cooldown = config.cooldown;
  }

  canFire(currentTime: number): boolean {
    return currentTime - this.lastFired >= this.cooldown;
  }

  /**
   * Get cooldown progress (0 = just fired, 1 = ready to fire)
   */
  getCooldownProgress(currentTime: number): number {
    const elapsed = currentTime - this.lastFired;
    return Math.min(1, elapsed / this.cooldown);
  }

  abstract fire(ship: Ship, targetX: number, targetY: number, targetZ: number): void;
}

// Base class for hulls
export abstract class Hull extends Equipment {
  public armor: number = 0;
  public maxHealthBonus: number = 0;

  constructor(config: {
    id: string;
    name: string;
    description: string;
    armor?: number;
    maxHealthBonus?: number;
    rarity?: ItemRarity;
    price?: number;
  }) {
    super({
      ...config,
      slot: 'hull',
      stats: {
        armor: config.armor,
        maxHealth: config.maxHealthBonus,
      },
    });
    
    if (config.armor) this.armor = config.armor;
    if (config.maxHealthBonus) this.maxHealthBonus = config.maxHealthBonus;
  }

  // Called when the ship takes damage
  onDamage(_ship: Ship, _damage: number, _source?: string): number {
    // Return modified damage after armor
    return _damage;
  }
}

// Base class for engines
export abstract class Engine extends Equipment {
  public speedMultiplier: number = 1.0;
  public turnSpeedMultiplier: number = 1.0;

  constructor(config: {
    id: string;
    name: string;
    description: string;
    speedMultiplier?: number;
    turnSpeedMultiplier?: number;
    rarity?: ItemRarity;
    price?: number;
    activeAbility?: ActiveAbility;
  }) {
    super({
      ...config,
      slot: 'engine',
      stats: {
        speed: config.speedMultiplier,
        turnSpeed: config.turnSpeedMultiplier,
      },
    });
    
    if (config.speedMultiplier) this.speedMultiplier = config.speedMultiplier;
    if (config.turnSpeedMultiplier) this.turnSpeedMultiplier = config.turnSpeedMultiplier;
    if (config.activeAbility) this.activeAbility = config.activeAbility;
  }
}


