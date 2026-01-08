export type ItemType = 'equipment' | 'consumable' | 'treasure' | 'material';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface ItemConfig {
  id: string;
  name: string;
  description: string;
  type: ItemType;
  rarity?: ItemRarity;
  width?: number;
  height?: number;
  stackable?: boolean;
  maxStack?: number;
  value?: number;
  icon?: string;
}

export class Item {
  public id: string;
  public name: string;
  public description: string;
  public type: ItemType;
  public rarity: ItemRarity;
  public width: number;
  public height: number;
  public stackable: boolean;
  public maxStack: number;
  public quantity: number = 1;
  public value: number;
  public icon: string;

  constructor(config: ItemConfig) {
    this.id = config.id;
    this.name = config.name;
    this.description = config.description;
    this.type = config.type;
    this.rarity = config.rarity || 'common';
    this.width = config.width || 1;
    this.height = config.height || 1;
    this.stackable = config.stackable || false;
    this.maxStack = config.maxStack || 1;
    this.value = config.value || 10;
    this.icon = config.icon || '📦';
  }

  // Get CSS color for rarity
  getRarityColor(): string {
    switch (this.rarity) {
      case 'common':
        return '#9d9d9d';
      case 'uncommon':
        return '#1eff00';
      case 'rare':
        return '#0070dd';
      case 'legendary':
        return '#ff8000';
      default:
        return '#ffffff';
    }
  }

  // Clone this item
  clone(): Item {
    const item = new Item({
      id: this.id,
      name: this.name,
      description: this.description,
      type: this.type,
      rarity: this.rarity,
      width: this.width,
      height: this.height,
      stackable: this.stackable,
      maxStack: this.maxStack,
      value: this.value,
      icon: this.icon,
    });
    item.quantity = this.quantity;
    return item;
  }

  // Add to stack
  addToStack(amount: number): number {
    if (!this.stackable) return amount;
    
    const canAdd = Math.min(amount, this.maxStack - this.quantity);
    this.quantity += canAdd;
    return amount - canAdd; // Return remaining
  }

  // Remove from stack
  removeFromStack(amount: number): number {
    const canRemove = Math.min(amount, this.quantity);
    this.quantity -= canRemove;
    return canRemove;
  }
}

// Predefined items
export const ITEMS = {
  // Treasure
  goldCoins: new Item({
    id: 'gold_coins',
    name: 'Gold Coins',
    description: 'Currency of the high seas.',
    type: 'treasure',
    rarity: 'common',
    width: 1,
    height: 1,
    stackable: true,
    maxStack: 999,
    value: 1,
    icon: '🪙',
  }),
  
  treasure: new Item({
    id: 'treasure',
    name: 'Treasure Chest',
    description: 'A valuable chest full of riches.',
    type: 'treasure',
    rarity: 'rare',
    width: 2,
    height: 2,
    value: 100,
    icon: '💎',
  }),
  
  // Materials
  wood: new Item({
    id: 'wood',
    name: 'Driftwood',
    description: 'Sturdy wood for repairs.',
    type: 'material',
    rarity: 'common',
    width: 1,
    height: 2,
    stackable: true,
    maxStack: 20,
    value: 5,
    icon: '🪵',
  }),
  
  metal: new Item({
    id: 'metal',
    name: 'Scrap Metal',
    description: 'Metal salvaged from wrecks.',
    type: 'material',
    rarity: 'uncommon',
    width: 1,
    height: 1,
    stackable: true,
    maxStack: 20,
    value: 15,
    icon: '⚙️',
  }),
  
  // Consumables
  repairKit: new Item({
    id: 'repair_kit',
    name: 'Repair Kit',
    description: 'Instantly restore 30 health.',
    type: 'consumable',
    rarity: 'uncommon',
    width: 1,
    height: 1,
    stackable: true,
    maxStack: 5,
    value: 50,
    icon: '🔧',
  }),
  
  speedPotion: new Item({
    id: 'speed_potion',
    name: 'Wind Potion',
    description: 'Grants 50% speed boost for 10 seconds.',
    type: 'consumable',
    rarity: 'rare',
    width: 1,
    height: 1,
    stackable: true,
    maxStack: 3,
    value: 75,
    icon: '💨',
  }),
};


