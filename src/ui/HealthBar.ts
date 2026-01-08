export class HealthBar {
  private container: HTMLElement;
  private bar: HTMLElement;
  private text: HTMLElement;

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'health-container hud-panel';
    this.container.style.cssText = `
      position: absolute;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      width: 300px;
      text-align: center;
    `;
    
    const title = document.createElement('div');
    title.className = 'hud-title';
    title.textContent = 'Hull Integrity';
    this.container.appendChild(title);
    
    const barContainer = document.createElement('div');
    barContainer.style.cssText = `
      width: 100%;
      height: 24px;
      background: rgba(0, 0, 0, 0.5);
      border: 1px solid rgba(212, 175, 55, 0.3);
      border-radius: 4px;
      overflow: hidden;
      position: relative;
    `;
    
    this.bar = document.createElement('div');
    this.bar.style.cssText = `
      height: 100%;
      background: linear-gradient(90deg, #27ae60 0%, #2ecc71 100%);
      transition: width 0.3s ease, background 0.3s ease;
      width: 100%;
    `;
    barContainer.appendChild(this.bar);
    
    this.text = document.createElement('div');
    this.text.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-family: 'Cinzel', serif;
      font-size: 14px;
      color: white;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
    `;
    this.text.textContent = '100 / 100';
    barContainer.appendChild(this.text);
    
    this.container.appendChild(barContainer);
    parent.appendChild(this.container);
  }

  update(health: number, maxHealth: number): void {
    const percent = Math.max(0, Math.min(100, (health / maxHealth) * 100));
    this.bar.style.width = `${percent}%`;
    
    // Color based on health
    if (percent > 60) {
      this.bar.style.background = 'linear-gradient(90deg, #27ae60 0%, #2ecc71 100%)';
    } else if (percent > 30) {
      this.bar.style.background = 'linear-gradient(90deg, #f39c12 0%, #f1c40f 100%)';
    } else {
      this.bar.style.background = 'linear-gradient(90deg, #c0392b 0%, #e74c3c 100%)';
    }
    
    this.text.textContent = `${Math.ceil(health)} / ${maxHealth}`;
  }

  // Flash effect when taking damage
  flash(): void {
    this.container.style.animation = 'none';
    this.container.offsetHeight; // Trigger reflow
    this.container.style.animation = 'healthFlash 0.3s ease';
  }
}

// Add flash animation
const style = document.createElement('style');
style.textContent = `
  @keyframes healthFlash {
    0%, 100% { filter: brightness(1); }
    50% { filter: brightness(1.5); }
  }
`;
document.head.appendChild(style);

