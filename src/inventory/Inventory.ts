import { Item } from './Item';
import { INVENTORY_COLS, INVENTORY_ROWS } from '../utils/constants';

export interface InventorySlot {
  item: Item | null;
  x: number;
  y: number;
}

export interface InventoryPosition {
  x: number;
  y: number;
}

export class Inventory {
  private grid: (Item | null)[][];
  public cols: number;
  public rows: number;
  private items: Map<string, { item: Item; position: InventoryPosition }> = new Map();

  constructor(cols: number = INVENTORY_COLS, rows: number = INVENTORY_ROWS) {
    this.cols = cols;
    this.rows = rows;
    
    // Initialize grid
    this.grid = [];
    for (let y = 0; y < rows; y++) {
      this.grid[y] = [];
      for (let x = 0; x < cols; x++) {
        this.grid[y][x] = null;
      }
    }
  }

  // Try to add item at a specific position
  addItemAt(item: Item, x: number, y: number): boolean {
    if (!this.canPlaceAt(item, x, y)) {
      return false;
    }
    
    this.placeItem(item, x, y);
    return true;
  }

  // Auto-add item to first available position
  addItem(item: Item): boolean {
    // Try to stack if stackable
    if (item.stackable) {
      for (const [, entry] of this.items) {
        if (entry.item.id === item.id && entry.item.quantity < entry.item.maxStack) {
          const remaining = entry.item.addToStack(item.quantity);
          if (remaining === 0) return true;
          item.quantity = remaining;
        }
      }
    }
    
    // Find first available position
    for (let y = 0; y <= this.rows - item.height; y++) {
      for (let x = 0; x <= this.cols - item.width; x++) {
        if (this.canPlaceAt(item, x, y)) {
          this.placeItem(item, x, y);
          return true;
        }
      }
    }
    
    return false;
  }

  // Check if item can be placed at position
  canPlaceAt(item: Item, x: number, y: number): boolean {
    // Check bounds
    if (x < 0 || y < 0 || x + item.width > this.cols || y + item.height > this.rows) {
      return false;
    }
    
    // Check if all cells are empty
    for (let dy = 0; dy < item.height; dy++) {
      for (let dx = 0; dx < item.width; dx++) {
        if (this.grid[y + dy][x + dx] !== null) {
          return false;
        }
      }
    }
    
    return true;
  }

  private placeItem(item: Item, x: number, y: number): void {
    // Mark cells as occupied
    for (let dy = 0; dy < item.height; dy++) {
      for (let dx = 0; dx < item.width; dx++) {
        this.grid[y + dy][x + dx] = item;
      }
    }
    
    this.items.set(this.getItemKey(x, y), { item, position: { x, y } });
  }

  // Remove item from inventory
  removeItem(item: Item): boolean {
    for (const [key, entry] of this.items) {
      if (entry.item === item) {
        const { x, y } = entry.position;
        
        // Clear cells
        for (let dy = 0; dy < item.height; dy++) {
          for (let dx = 0; dx < item.width; dx++) {
            this.grid[y + dy][x + dx] = null;
          }
        }
        
        this.items.delete(key);
        return true;
      }
    }
    return false;
  }

  // Remove item at position
  removeItemAt(x: number, y: number): Item | null {
    const item = this.grid[y]?.[x];
    if (item) {
      this.removeItem(item);
      return item;
    }
    return null;
  }

  // Move item within inventory
  moveItem(item: Item, newX: number, newY: number): boolean {
    // First remove from current position
    const entry = this.findItemEntry(item);
    if (!entry) return false;
    
    const oldX = entry.position.x;
    const oldY = entry.position.y;
    
    // Temporarily remove item
    for (let dy = 0; dy < item.height; dy++) {
      for (let dx = 0; dx < item.width; dx++) {
        this.grid[oldY + dy][oldX + dx] = null;
      }
    }
    
    // Check if can place at new position
    if (this.canPlaceAt(item, newX, newY)) {
      this.items.delete(this.getItemKey(oldX, oldY));
      this.placeItem(item, newX, newY);
      return true;
    }
    
    // Can't move, restore to original position
    for (let dy = 0; dy < item.height; dy++) {
      for (let dx = 0; dx < item.width; dx++) {
        this.grid[oldY + dy][oldX + dx] = item;
      }
    }
    
    return false;
  }

  // Get item at position
  getItemAt(x: number, y: number): Item | null {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) {
      return null;
    }
    return this.grid[y][x];
  }

  // Get all items
  getAllItems(): Item[] {
    return Array.from(this.items.values()).map((entry) => entry.item);
  }

  // Get item with its position
  getItemWithPosition(item: Item): { item: Item; position: InventoryPosition } | null {
    return this.findItemEntry(item);
  }

  private findItemEntry(item: Item): { item: Item; position: InventoryPosition } | null {
    for (const entry of this.items.values()) {
      if (entry.item === item) {
        return entry;
      }
    }
    return null;
  }

  private getItemKey(x: number, y: number): string {
    return `${x},${y}`;
  }

  // Check if inventory has space for an item
  hasSpace(item: Item): boolean {
    for (let y = 0; y <= this.rows - item.height; y++) {
      for (let x = 0; x <= this.cols - item.width; x++) {
        if (this.canPlaceAt(item, x, y)) {
          return true;
        }
      }
    }
    return false;
  }

  // Get count of specific item type
  getItemCount(itemId: string): number {
    let count = 0;
    for (const entry of this.items.values()) {
      if (entry.item.id === itemId) {
        count += entry.item.quantity;
      }
    }
    return count;
  }

  // Get total inventory space used
  getUsedSlots(): number {
    let used = 0;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (this.grid[y][x] !== null) used++;
      }
    }
    return used;
  }

  getTotalSlots(): number {
    return this.cols * this.rows;
  }

  // Clear inventory
  clear(): void {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        this.grid[y][x] = null;
      }
    }
    this.items.clear();
  }

  // Get the grid for UI rendering
  getGrid(): (Item | null)[][] {
    return this.grid;
  }
}


