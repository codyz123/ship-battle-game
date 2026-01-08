import { Ship } from '../entities/Ship';
import { Island } from '../world/Island';
import { Creature } from '../entities/creatures/Creature';
import { FogOfWar } from '../world/FogOfWar';
import { WORLD_SIZE, WORLD_HALF, MINIMAP_SIZE } from '../utils/constants';

export class Minimap {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size: number = MINIMAP_SIZE;

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'minimap-container hud-panel';
    this.container.style.cssText = `
      position: absolute;
      bottom: 20px;
      right: 20px;
      width: ${this.size + 24}px;
      height: ${this.size + 44}px;
    `;
    
    const title = document.createElement('div');
    title.className = 'hud-title';
    title.textContent = 'Chart';
    this.container.appendChild(title);
    
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.canvas.style.cssText = `
      border: 1px solid rgba(212, 175, 55, 0.5);
      border-radius: 4px;
    `;
    this.container.appendChild(this.canvas);
    
    this.ctx = this.canvas.getContext('2d')!;
    
    parent.appendChild(this.container);
  }

  update(
    playerX: number,
    playerZ: number,
    playerRotation: number,
    ships: Ship[],
    islands: Island[],
    creatures: Creature[],
    fogOfWar: FogOfWar
  ): void {
    const ctx = this.ctx;
    const scale = this.size / WORLD_SIZE;
    
    // Clear
    ctx.fillStyle = '#0a1e3a';
    ctx.fillRect(0, 0, this.size, this.size);
    
    // Draw water grid pattern
    ctx.strokeStyle = 'rgba(30, 95, 116, 0.3)';
    ctx.lineWidth = 0.5;
    const gridSize = 20;
    for (let i = 0; i <= this.size; i += gridSize) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, this.size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(this.size, i);
      ctx.stroke();
    }
    
    // Draw islands
    ctx.fillStyle = '#4a6741';
    for (const island of islands) {
      const x = (island.position.x + WORLD_HALF) * scale;
      const y = (island.position.z + WORLD_HALF) * scale;
      const r = island.radius * scale;
      
      // Only draw if revealed
      if (fogOfWar.isRevealed(island.position.x, island.position.z)) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        
        // Island border
        ctx.strokeStyle = '#8fbc8f';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    
    // Draw creatures (if visible)
    ctx.fillStyle = '#cc4444';
    for (const creature of creatures) {
      if (fogOfWar.isRevealed(creature.position.x, creature.position.z)) {
        const x = (creature.position.x + WORLD_HALF) * scale;
        const y = (creature.position.z + WORLD_HALF) * scale;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    
    // Draw ships
    for (const ship of ships) {
      if (ship.isDestroyed) continue;
      
      const x = (ship.position.x + WORLD_HALF) * scale;
      const y = (ship.position.z + WORLD_HALF) * scale;
      
      // Check visibility (player ship always visible, others need to be revealed)
      if (!ship.isPlayer && !fogOfWar.isRevealed(ship.position.x, ship.position.z)) {
        continue;
      }
      
      // Ship icon (triangle)
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ship.rotation);
      
      ctx.fillStyle = ship.isPlayer ? '#00ff00' : '#ff6600';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(-3, 4);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();
      
      // Border
      ctx.strokeStyle = ship.isPlayer ? '#88ff88' : '#ffaa66';
      ctx.lineWidth = 1;
      ctx.stroke();
      
      ctx.restore();
    }
    
    // Draw fog of war overlay
    ctx.drawImage(fogOfWar.getCanvas(), 0, 0, this.size, this.size);
    
    // Draw player view cone
    const playerMapX = (playerX + WORLD_HALF) * scale;
    const playerMapY = (playerZ + WORLD_HALF) * scale;
    const viewRange = 100 * scale;
    const viewAngle = Math.PI / 3;
    
    ctx.save();
    ctx.translate(playerMapX, playerMapY);
    ctx.rotate(playerRotation);
    
    ctx.fillStyle = 'rgba(100, 200, 100, 0.1)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, viewRange, -viewAngle / 2, viewAngle / 2);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
    
    // Draw border
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, this.size, this.size);
  }

  dispose(): void {
    this.container.remove();
  }
}


