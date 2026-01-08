import { Ship } from '../entities/Ship';
import { Equipment, ActiveAbility } from '../equipment/Equipment';
import { gameEvents } from '../core/EventBus';

export class InventoryMenu {
  private container: HTMLElement;
  private isOpen: boolean = false;
  private ship: Ship | null = null;
  private inventoryGridEl: HTMLElement | null = null;
  private equipmentEl: HTMLElement | null = null;
  private abilitiesEl: HTMLElement | null = null;

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'inventory-menu';
    this.container.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: linear-gradient(180deg, rgba(10, 22, 40, 0.95) 0%, rgba(5, 15, 30, 0.95) 100%);
      border: 2px solid rgba(212, 175, 55, 0.5);
      border-radius: 12px;
      padding: 24px;
      display: none;
      flex-direction: row;
      gap: 24px;
      backdrop-filter: blur(8px);
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.8);
      z-index: 100;
    `;
    
    parent.appendChild(this.container);
    
    // Listen for open/close events
    gameEvents.on('ui:openInventory', () => this.toggle());
  }

  toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    if (!this.ship) return;
    
    this.isOpen = true;
    this.container.style.display = 'flex';
    this.render();
    
    // Disable game input
    document.body.style.cursor = 'default';
  }

  close(): void {
    this.isOpen = false;
    this.container.style.display = 'none';
    gameEvents.emit('ui:closeInventory');
  }

  setShip(ship: Ship): void {
    this.ship = ship;
  }

  private render(): void {
    if (!this.ship) return;
    
    this.container.innerHTML = '';
    
    // Left panel - Ship and Equipment
    const leftPanel = this.createLeftPanel();
    this.container.appendChild(leftPanel);
    
    // Middle panel - Inventory Grid
    const middlePanel = this.createMiddlePanel();
    this.container.appendChild(middlePanel);
    
    // Right panel - Abilities
    const rightPanel = this.createRightPanel();
    this.container.appendChild(rightPanel);
    
    // Close button
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
      position: absolute;
      top: 10px;
      right: 10px;
      background: none;
      border: none;
      color: rgba(255, 255, 255, 0.6);
      font-size: 20px;
      cursor: pointer;
      padding: 5px 10px;
    `;
    closeBtn.onclick = () => this.close();
    this.container.appendChild(closeBtn);
  }

  private createLeftPanel(): HTMLElement {
    const panel = document.createElement('div');
    panel.style.cssText = `
      width: 200px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    `;
    
    // Title
    const title = document.createElement('h3');
    title.textContent = 'Equipment';
    title.style.cssText = `
      font-family: 'Cinzel', serif;
      color: #d4af37;
      margin: 0;
      text-align: center;
    `;
    panel.appendChild(title);
    
    // Ship visualization (simple)
    const shipVisual = document.createElement('div');
    shipVisual.style.cssText = `
      width: 100%;
      height: 120px;
      background: rgba(0, 0, 0, 0.3);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 48px;
    `;
    shipVisual.textContent = '⛵';
    panel.appendChild(shipVisual);
    
    // Equipment slots
    this.equipmentEl = document.createElement('div');
    this.equipmentEl.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 8px;
    `;
    
    this.renderEquipmentSlot('Weapon', this.ship!.weapon);
    this.renderEquipmentSlot('Hull', this.ship!.hull);
    this.renderEquipmentSlot('Engine', this.ship!.engine);
    if (this.ship!.extraEquipment) {
      this.renderEquipmentSlot('Extra', this.ship!.extraEquipment);
    }
    
    panel.appendChild(this.equipmentEl);
    
    return panel;
  }

  private renderEquipmentSlot(label: string, equipment: Equipment): void {
    const slot = document.createElement('div');
    slot.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px;
      background: rgba(0, 0, 0, 0.3);
      border: 1px solid rgba(212, 175, 55, 0.3);
      border-radius: 4px;
      cursor: pointer;
    `;
    
    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    labelEl.style.cssText = `
      width: 60px;
      font-size: 11px;
      color: rgba(255, 255, 255, 0.6);
      text-transform: uppercase;
    `;
    slot.appendChild(labelEl);
    
    const nameEl = document.createElement('span');
    nameEl.textContent = equipment.name;
    nameEl.style.cssText = `
      flex: 1;
      font-family: 'Crimson Text', serif;
      color: ${this.getRarityColor(equipment.rarity)};
    `;
    slot.appendChild(nameEl);
    
    // Tooltip on hover
    slot.title = `${equipment.name}\n${equipment.description}`;
    
    this.equipmentEl!.appendChild(slot);
  }

  private createMiddlePanel(): HTMLElement {
    const panel = document.createElement('div');
    panel.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 16px;
    `;
    
    // Title
    const title = document.createElement('h3');
    title.textContent = 'Inventory';
    title.style.cssText = `
      font-family: 'Cinzel', serif;
      color: #d4af37;
      margin: 0;
      text-align: center;
    `;
    panel.appendChild(title);
    
    // Inventory grid
    this.inventoryGridEl = document.createElement('div');
    const cols = 6;
    const rows = 4;
    const cellSize = 40;
    
    this.inventoryGridEl.style.cssText = `
      display: grid;
      grid-template-columns: repeat(${cols}, ${cellSize}px);
      grid-template-rows: repeat(${rows}, ${cellSize}px);
      gap: 2px;
      background: rgba(0, 0, 0, 0.3);
      padding: 8px;
      border-radius: 8px;
    `;
    
    // Create grid cells
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = document.createElement('div');
        cell.style.cssText = `
          width: ${cellSize}px;
          height: ${cellSize}px;
          background: rgba(50, 50, 50, 0.5);
          border: 1px solid rgba(100, 100, 100, 0.3);
          border-radius: 4px;
        `;
        cell.dataset.x = x.toString();
        cell.dataset.y = y.toString();
        
        // Drop zone handling
        cell.ondragover = (e) => {
          e.preventDefault();
          cell.style.background = 'rgba(212, 175, 55, 0.3)';
        };
        cell.ondragleave = () => {
          cell.style.background = 'rgba(50, 50, 50, 0.5)';
        };
        cell.ondrop = (e) => {
          e.preventDefault();
          cell.style.background = 'rgba(50, 50, 50, 0.5)';
          // Handle drop
        };
        
        this.inventoryGridEl.appendChild(cell);
      }
    }
    
    panel.appendChild(this.inventoryGridEl);
    
    // Gold display
    const goldDisplay = document.createElement('div');
    goldDisplay.style.cssText = `
      text-align: center;
      font-family: 'Crimson Text', serif;
      color: #d4af37;
      font-size: 16px;
    `;
    goldDisplay.textContent = '🪙 0 Gold';
    panel.appendChild(goldDisplay);
    
    return panel;
  }

  private createRightPanel(): HTMLElement {
    const panel = document.createElement('div');
    panel.style.cssText = `
      width: 180px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    `;
    
    // Title
    const title = document.createElement('h3');
    title.textContent = 'Abilities';
    title.style.cssText = `
      font-family: 'Cinzel', serif;
      color: #d4af37;
      margin: 0;
      text-align: center;
    `;
    panel.appendChild(title);
    
    // Active slots
    const slotsContainer = document.createElement('div');
    slotsContainer.style.cssText = `
      display: flex;
      justify-content: center;
      gap: 16px;
      margin-bottom: 16px;
    `;
    
    this.renderAbilitySlot(slotsContainer, 'shift', 'SHIFT', this.ship!.abilitySlots.shift);
    this.renderAbilitySlot(slotsContainer, 'space', 'SPACE', this.ship!.abilitySlots.space);
    
    panel.appendChild(slotsContainer);
    
    // Available abilities
    const availableTitle = document.createElement('div');
    availableTitle.textContent = 'Available';
    availableTitle.style.cssText = `
      font-size: 12px;
      color: rgba(255, 255, 255, 0.6);
      text-transform: uppercase;
      text-align: center;
    `;
    panel.appendChild(availableTitle);
    
    this.abilitiesEl = document.createElement('div');
    this.abilitiesEl.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 8px;
    `;
    
    const abilities = this.ship!.getAvailableAbilities();
    for (const ability of abilities) {
      this.renderAvailableAbility(ability);
    }
    
    if (abilities.length === 0) {
      const noAbilities = document.createElement('div');
      noAbilities.textContent = 'No abilities available';
      noAbilities.style.cssText = `
        text-align: center;
        color: rgba(255, 255, 255, 0.4);
        font-style: italic;
        padding: 20px;
      `;
      this.abilitiesEl.appendChild(noAbilities);
    }
    
    panel.appendChild(this.abilitiesEl);
    
    return panel;
  }

  private renderAbilitySlot(
    container: HTMLElement,
    _slot: 'shift' | 'space',
    label: string,
    ability: ActiveAbility | null
  ): void {
    const slotEl = document.createElement('div');
    slotEl.style.cssText = `
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    `;
    
    const icon = document.createElement('div');
    icon.style.cssText = `
      width: 50px;
      height: 50px;
      background: rgba(0, 0, 0, 0.5);
      border: 2px solid ${ability ? 'rgba(212, 175, 55, 0.8)' : 'rgba(100, 100, 100, 0.5)'};
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
    `;
    icon.textContent = ability ? (ability.icon || ability.name.charAt(0)) : '—';
    
    // Drop zone for abilities
    icon.ondragover = (e) => {
      e.preventDefault();
      icon.style.borderColor = '#d4af37';
    };
    icon.ondragleave = () => {
      icon.style.borderColor = ability ? 'rgba(212, 175, 55, 0.8)' : 'rgba(100, 100, 100, 0.5)';
    };
    
    slotEl.appendChild(icon);
    
    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    labelEl.style.cssText = `
      font-size: 10px;
      color: rgba(255, 255, 255, 0.6);
    `;
    slotEl.appendChild(labelEl);
    
    container.appendChild(slotEl);
  }

  private renderAvailableAbility(ability: ActiveAbility): void {
    const el = document.createElement('div');
    el.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px;
      background: rgba(0, 0, 0, 0.3);
      border: 1px solid rgba(212, 175, 55, 0.3);
      border-radius: 4px;
      cursor: grab;
    `;
    el.draggable = true;
    
    const icon = document.createElement('span');
    icon.textContent = ability.icon || '⚡';
    icon.style.fontSize = '18px';
    el.appendChild(icon);
    
    const info = document.createElement('div');
    info.style.cssText = 'flex: 1;';
    
    const name = document.createElement('div');
    name.textContent = ability.name;
    name.style.cssText = `
      font-family: 'Crimson Text', serif;
      color: #d4af37;
      font-size: 14px;
    `;
    info.appendChild(name);
    
    const cooldown = document.createElement('div');
    cooldown.textContent = `${ability.cooldown}s cooldown`;
    cooldown.style.cssText = `
      font-size: 11px;
      color: rgba(255, 255, 255, 0.5);
    `;
    info.appendChild(cooldown);
    
    el.appendChild(info);
    
    el.title = ability.description;
    
    this.abilitiesEl!.appendChild(el);
  }

  private getRarityColor(rarity: string): string {
    switch (rarity) {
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

  isVisible(): boolean {
    return this.isOpen;
  }
}

