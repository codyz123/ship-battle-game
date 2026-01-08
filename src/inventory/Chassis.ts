import { Inventory } from './Inventory';
import { EquipmentSlot } from '../equipment/Equipment';

export interface ChassisConfig {
  id: string;
  name: string;
  description: string;
  equipmentSlots: EquipmentSlot[];
  inventoryWidth: number;
  inventoryHeight: number;
  abilitySlots: number;
}

export class Chassis {
  public id: string;
  public name: string;
  public description: string;
  public equipmentSlots: EquipmentSlot[];
  public inventory: Inventory;
  public abilitySlots: number;

  constructor(config: ChassisConfig) {
    this.id = config.id;
    this.name = config.name;
    this.description = config.description;
    this.equipmentSlots = config.equipmentSlots;
    this.inventory = new Inventory(config.inventoryWidth, config.inventoryHeight);
    this.abilitySlots = config.abilitySlots;
  }

  hasSlot(slot: EquipmentSlot): boolean {
    return this.equipmentSlots.includes(slot);
  }

  getSlotCount(slot: EquipmentSlot): number {
    return this.equipmentSlots.filter((s) => s === slot).length;
  }
}

// Basic chassis that every ship starts with
export const BASIC_CHASSIS = new Chassis({
  id: 'basic_chassis',
  name: 'Basic Hull Frame',
  description: 'Standard ship frame. One slot each for weapon, hull, engine, and one extra.',
  equipmentSlots: ['weapon', 'hull', 'engine', 'extra'],
  inventoryWidth: 6,
  inventoryHeight: 4,
  abilitySlots: 2,
});

// Upgraded chassis options
export const HEAVY_CHASSIS = new Chassis({
  id: 'heavy_chassis',
  name: 'Heavy Hull Frame',
  description: 'Reinforced frame with extra hull slot but smaller cargo hold.',
  equipmentSlots: ['weapon', 'hull', 'hull', 'engine', 'extra'],
  inventoryWidth: 5,
  inventoryHeight: 4,
  abilitySlots: 2,
});

export const CARGO_CHASSIS = new Chassis({
  id: 'cargo_chassis',
  name: 'Cargo Hull Frame',
  description: 'Designed for hauling. Large inventory but fewer equipment slots.',
  equipmentSlots: ['weapon', 'hull', 'engine'],
  inventoryWidth: 8,
  inventoryHeight: 5,
  abilitySlots: 2,
});

export const TACTICAL_CHASSIS = new Chassis({
  id: 'tactical_chassis',
  name: 'Tactical Hull Frame',
  description: 'Built for combat. Extra ability slot and weapon slot.',
  equipmentSlots: ['weapon', 'weapon', 'hull', 'engine', 'extra'],
  inventoryWidth: 5,
  inventoryHeight: 3,
  abilitySlots: 3,
});


