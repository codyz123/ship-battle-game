import { Entity, EntityConfig } from '../../core/Entity';
import { ModelFactory } from '../../rendering/ModelFactory';
import { Equipment } from '../../equipment/Equipment';
import { LongCannon } from '../../equipment/weapons/LongCannon';
import { Shotgun } from '../../equipment/weapons/Shotgun';
import { MachineGun } from '../../equipment/weapons/MachineGun';
import { Flamethrower } from '../../equipment/weapons/Flamethrower';
import { BurstEngine } from '../../equipment/engines/BurstEngine';
import { SpeedEngine } from '../../equipment/engines/SpeedEngine';
import { ArmoredHull } from '../../equipment/hulls/ArmoredHull';
import { ReflectiveHull } from '../../equipment/hulls/ReflectiveHull';
import { Item, ITEMS } from '../../inventory/Item';

export interface ShopInventory {
  equipment: Equipment[];
  items: Item[];
}

export class ShopKeeper extends Entity {
  public name: string;
  public inventory: ShopInventory;
  public interactionRange: number = 150; // 5x bigger shops

  constructor(config: EntityConfig & { name?: string }) {
    super(config);
    this.name = config.name || 'Trader';
    this.collisionRadius = 75; // 5x bigger shops
    this.addTag('shop');
    this.addTag('npc');
    
    // Generate random shop inventory
    this.inventory = this.generateInventory();
  }

  init(): void {
    this.mesh = ModelFactory.createShopBuilding();
    this.mesh.position.copy(this.position);
  }

  update(_deltaTime: number): void {
    // Shops don't move
    // Could add floating animation or light flicker here
    if (this.mesh) {
      // Gentle bob
      this.mesh.position.y = Math.sin(performance.now() / 1000) * 0.3;
    }
  }

  private generateInventory(): ShopInventory {
    const allEquipment: Equipment[] = [
      new LongCannon(),
      new Shotgun(),
      new MachineGun(),
      new Flamethrower(),
      new BurstEngine(),
      new SpeedEngine(),
      new ArmoredHull(),
      new ReflectiveHull(),
    ];

    // Randomly select 3-5 equipment pieces
    const shuffled = allEquipment.sort(() => Math.random() - 0.5);
    const equipmentCount = 3 + Math.floor(Math.random() * 3);
    const equipment = shuffled.slice(0, equipmentCount);

    // Always have some consumables
    const items: Item[] = [
      ITEMS.repairKit.clone(),
      ITEMS.repairKit.clone(),
      ITEMS.speedPotion.clone(),
    ];

    return { equipment, items };
  }

  // Check if a position is within interaction range
  canInteract(x: number, z: number): boolean {
    const dx = x - this.position.x;
    const dz = z - this.position.z;
    return Math.sqrt(dx * dx + dz * dz) <= this.interactionRange;
  }

  // Get the shop's available items
  getInventory(): ShopInventory {
    return this.inventory;
  }

  // Purchase an equipment item
  purchaseEquipment(equipment: Equipment, _gold: number): boolean {
    const index = this.inventory.equipment.indexOf(equipment);
    if (index === -1) return false;
    
    // Remove from inventory
    this.inventory.equipment.splice(index, 1);
    return true;
  }

  // Purchase an item
  purchaseItem(item: Item, _gold: number): boolean {
    const index = this.inventory.items.indexOf(item);
    if (index === -1) return false;
    
    // Remove from inventory
    this.inventory.items.splice(index, 1);
    return true;
  }
}

