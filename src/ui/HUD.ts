import { Ship } from '../entities/Ship';
import { Minimap } from './Minimap';
import { HealthBar } from './HealthBar';
import { AbilitySlots } from './AbilitySlots';
import { PlayerList } from './PlayerList';
import { FogOfWar } from '../world/FogOfWar';
import { Island } from '../world/Island';
import { Creature } from '../entities/creatures/Creature';

export class HUD {
  private container: HTMLElement;
  private minimap: Minimap;
  private healthBar: HealthBar;
  private abilitySlots: AbilitySlots;
  private playerList: PlayerList;

  constructor(uiLayer: HTMLElement) {
    this.container = uiLayer;
    this.setupStyles();
    
    this.minimap = new Minimap(this.container);
    this.healthBar = new HealthBar(this.container);
    this.abilitySlots = new AbilitySlots(this.container);
    this.playerList = new PlayerList(this.container);
  }

  private setupStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .hud-panel {
        background: linear-gradient(180deg, rgba(10, 22, 40, 0.9) 0%, rgba(10, 22, 40, 0.7) 100%);
        border: 1px solid rgba(212, 175, 55, 0.3);
        border-radius: 8px;
        padding: 12px;
        backdrop-filter: blur(4px);
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
      }
      
      .hud-title {
        font-family: 'Cinzel', serif;
        color: #d4af37;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 2px;
        margin-bottom: 8px;
        text-shadow: 0 0 10px rgba(212, 175, 55, 0.3);
      }
      
      .hud-text {
        font-family: 'Crimson Text', serif;
        color: rgba(255, 255, 255, 0.9);
        font-size: 14px;
      }
    `;
    document.head.appendChild(style);
  }

  update(
    playerShip: Ship,
    allShips: Ship[],
    fogOfWar: FogOfWar,
    islands: Island[],
    creatures: Creature[]
  ): void {
    this.healthBar.update(playerShip.health, playerShip.maxHealth);
    this.abilitySlots.update(playerShip);
    this.playerList.update(allShips);
    this.minimap.update(
      playerShip.position.x,
      playerShip.position.z,
      playerShip.rotation,
      allShips,
      islands,
      creatures,
      fogOfWar
    );
  }

  showMessage(message: string, duration: number = 3000): void {
    const msgEl = document.createElement('div');
    msgEl.className = 'hud-message';
    msgEl.textContent = message;
    msgEl.style.cssText = `
      position: absolute;
      top: 40%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-family: 'Cinzel', serif;
      font-size: 24px;
      color: #d4af37;
      text-shadow: 0 0 20px rgba(212, 175, 55, 0.5);
      animation: fadeInOut ${duration}ms ease-in-out;
      pointer-events: none;
    `;
    
    this.container.appendChild(msgEl);
    
    setTimeout(() => {
      msgEl.remove();
    }, duration);
  }

  showDamageNumber(x: number, y: number, damage: number): void {
    const dmgEl = document.createElement('div');
    dmgEl.textContent = `-${Math.round(damage)}`;
    dmgEl.style.cssText = `
      position: absolute;
      left: ${x}px;
      top: ${y}px;
      font-family: 'Cinzel', serif;
      font-size: 18px;
      color: #ff4444;
      text-shadow: 0 0 5px #ff0000;
      animation: floatUp 1s ease-out forwards;
      pointer-events: none;
    `;
    
    this.container.appendChild(dmgEl);
    
    setTimeout(() => {
      dmgEl.remove();
    }, 1000);
  }

  dispose(): void {
    this.minimap.dispose();
    // Clean up other components if needed
  }
}

// Add animation keyframes
const animStyle = document.createElement('style');
animStyle.textContent = `
  @keyframes fadeInOut {
    0% { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
    20% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    80% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    100% { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
  }
  
  @keyframes floatUp {
    0% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0; transform: translateY(-30px); }
  }
`;
document.head.appendChild(animStyle);


