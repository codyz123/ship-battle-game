import { Ship } from '../entities/Ship';

interface PlayerEntry {
  id: string;
  name: string;
  isPlayer: boolean;
  isDestroyed: boolean;
  healthPercent: number;
}

export class PlayerList {
  private container: HTMLElement;
  private listEl: HTMLElement;
  private entries: Map<string, HTMLElement> = new Map();

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'player-list-container hud-panel';
    this.container.style.cssText = `
      position: absolute;
      top: 20px;
      right: 20px;
      min-width: 150px;
    `;
    
    const title = document.createElement('div');
    title.className = 'hud-title';
    title.textContent = 'Ships';
    this.container.appendChild(title);
    
    this.listEl = document.createElement('div');
    this.listEl.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 6px;
    `;
    this.container.appendChild(this.listEl);
    
    parent.appendChild(this.container);
  }

  update(ships: Ship[]): void {
    const entries: PlayerEntry[] = ships.map((ship) => ({
      id: ship.id,
      name: ship.name,
      isPlayer: ship.isPlayer,
      isDestroyed: ship.isDestroyed,
      healthPercent: ship.getHealthPercent(),
    }));

    // Sort: player first, then alive ships, then destroyed
    entries.sort((a, b) => {
      if (a.isPlayer) return -1;
      if (b.isPlayer) return 1;
      if (a.isDestroyed !== b.isDestroyed) return a.isDestroyed ? 1 : -1;
      return 0;
    });

    // Update or create entries
    for (const entry of entries) {
      let el = this.entries.get(entry.id);
      
      if (!el) {
        el = this.createEntry(entry);
        this.entries.set(entry.id, el);
        this.listEl.appendChild(el);
      }
      
      this.updateEntry(el, entry);
    }

    // Remove entries for ships that no longer exist
    for (const [id, el] of this.entries) {
      if (!entries.find((e) => e.id === id)) {
        el.remove();
        this.entries.delete(id);
      }
    }
  }

  private createEntry(entry: PlayerEntry): HTMLElement {
    const el = document.createElement('div');
    el.className = 'player-entry';
    el.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 8px;
      background: rgba(0, 0, 0, 0.3);
      border-radius: 4px;
      border-left: 3px solid ${entry.isPlayer ? '#2ecc71' : '#e74c3c'};
    `;
    
    const icon = document.createElement('span');
    icon.textContent = entry.isPlayer ? '⚓' : '☠️';
    icon.style.cssText = 'font-size: 14px;';
    el.appendChild(icon);
    
    const name = document.createElement('span');
    name.className = 'player-name';
    name.style.cssText = `
      flex: 1;
      font-family: 'Crimson Text', serif;
      font-size: 13px;
      color: rgba(255, 255, 255, 0.9);
    `;
    name.textContent = entry.name;
    el.appendChild(name);
    
    const healthBar = document.createElement('div');
    healthBar.className = 'player-health';
    healthBar.style.cssText = `
      width: 30px;
      height: 6px;
      background: rgba(0, 0, 0, 0.5);
      border-radius: 3px;
      overflow: hidden;
    `;
    
    const healthFill = document.createElement('div');
    healthFill.className = 'player-health-fill';
    healthFill.style.cssText = `
      height: 100%;
      background: #2ecc71;
      transition: width 0.3s ease;
    `;
    healthBar.appendChild(healthFill);
    el.appendChild(healthBar);
    
    return el;
  }

  private updateEntry(el: HTMLElement, entry: PlayerEntry): void {
    const healthFill = el.querySelector('.player-health-fill') as HTMLElement;
    const name = el.querySelector('.player-name') as HTMLElement;
    
    if (entry.isDestroyed) {
      el.style.opacity = '0.5';
      el.style.textDecoration = 'line-through';
      healthFill.style.width = '0%';
    } else {
      el.style.opacity = '1';
      el.style.textDecoration = 'none';
      healthFill.style.width = `${entry.healthPercent}%`;
      
      // Color based on health
      if (entry.healthPercent > 60) {
        healthFill.style.background = '#2ecc71';
      } else if (entry.healthPercent > 30) {
        healthFill.style.background = '#f39c12';
      } else {
        healthFill.style.background = '#e74c3c';
      }
    }
    
    name.textContent = entry.name;
  }

  getAliveCount(): number {
    let count = 0;
    for (const el of this.entries.values()) {
      if (el.style.opacity !== '0.5') count++;
    }
    return count;
  }
}


