import { BossCreature } from '../entities/creatures/BossCreature';

/**
 * Large health bar displayed at top of screen during boss fights
 */
export class BossHealthBar {
  private container: HTMLElement;
  private nameElement: HTMLElement;
  private barContainer: HTMLElement;
  private healthFill: HTMLElement;
  private healthText: HTMLElement;
  private currentBoss: BossCreature | null = null;
  private isVisible: boolean = false;

  constructor(uiLayer: HTMLElement) {
    this.container = document.createElement('div');
    this.container.id = 'boss-health-bar';
    this.container.style.cssText = `
      position: absolute;
      top: 60px;
      left: 50%;
      transform: translateX(-50%);
      width: 500px;
      display: none;
      flex-direction: column;
      align-items: center;
      pointer-events: none;
      z-index: 100;
    `;

    // Boss name
    this.nameElement = document.createElement('div');
    this.nameElement.style.cssText = `
      font-family: 'Georgia', serif;
      font-size: 24px;
      font-weight: bold;
      color: #ff4444;
      text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.8), 0 0 10px rgba(255, 0, 0, 0.5);
      margin-bottom: 8px;
      letter-spacing: 2px;
      text-transform: uppercase;
    `;
    this.container.appendChild(this.nameElement);

    // Health bar container
    this.barContainer = document.createElement('div');
    this.barContainer.style.cssText = `
      width: 100%;
      height: 24px;
      background: linear-gradient(to bottom, #1a1a1a, #333333);
      border: 3px solid #8b0000;
      border-radius: 4px;
      overflow: hidden;
      box-shadow: 0 0 10px rgba(139, 0, 0, 0.5), inset 0 2px 4px rgba(0, 0, 0, 0.5);
    `;
    this.container.appendChild(this.barContainer);

    // Health fill
    this.healthFill = document.createElement('div');
    this.healthFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: linear-gradient(to bottom, #ff6600, #cc3300);
      transition: width 0.3s ease-out;
      box-shadow: inset 0 -2px 4px rgba(0, 0, 0, 0.3);
    `;
    this.barContainer.appendChild(this.healthFill);

    // Health text
    this.healthText = document.createElement('div');
    this.healthText.style.cssText = `
      position: absolute;
      width: 100%;
      text-align: center;
      top: 50%;
      transform: translateY(-50%);
      font-family: 'Arial', sans-serif;
      font-size: 14px;
      font-weight: bold;
      color: white;
      text-shadow: 1px 1px 2px black;
    `;
    this.barContainer.style.position = 'relative';
    this.barContainer.appendChild(this.healthText);

    uiLayer.appendChild(this.container);
  }

  /**
   * Show the boss health bar for a specific boss
   */
  show(boss: BossCreature): void {
    this.currentBoss = boss;
    this.nameElement.textContent = boss.bossName;
    this.container.style.display = 'flex';
    this.isVisible = true;
    this.update();
  }

  /**
   * Hide the boss health bar
   */
  hide(): void {
    this.currentBoss = null;
    this.container.style.display = 'none';
    this.isVisible = false;
  }

  /**
   * Update the health bar display
   */
  update(): void {
    if (!this.isVisible || !this.currentBoss) return;

    const healthPercent = Math.max(0, Math.min(100, 
      (this.currentBoss.health / this.currentBoss.maxHealth) * 100
    ));

    this.healthFill.style.width = `${healthPercent}%`;
    this.healthText.textContent = `${Math.ceil(this.currentBoss.health)} / ${this.currentBoss.maxHealth}`;

    // Change color based on health
    if (healthPercent > 50) {
      this.healthFill.style.background = 'linear-gradient(to bottom, #ff6600, #cc3300)';
    } else if (healthPercent > 25) {
      this.healthFill.style.background = 'linear-gradient(to bottom, #ff4400, #aa2200)';
    } else {
      this.healthFill.style.background = 'linear-gradient(to bottom, #ff2200, #880000)';
    }

    // Hide if boss is dead
    if (this.currentBoss.health <= 0 || this.currentBoss.isDestroyed) {
      this.hide();
    }
  }

  /**
   * Check if currently showing a boss
   */
  isShowingBoss(): boolean {
    return this.isVisible && this.currentBoss !== null;
  }

  /**
   * Get the current boss being tracked
   */
  getCurrentBoss(): BossCreature | null {
    return this.currentBoss;
  }

  dispose(): void {
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}

