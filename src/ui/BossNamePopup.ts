/**
 * Dramatic boss name popup that appears when entering combat
 */
export class BossNamePopup {
  private container: HTMLElement;
  private nameElement: HTMLElement;
  private subtitleElement: HTMLElement;
  private isAnimating: boolean = false;
  private animationTimeout: number | null = null;

  constructor(uiLayer: HTMLElement) {
    this.container = document.createElement('div');
    this.container.id = 'boss-name-popup';
    this.container.style.cssText = `
      position: absolute;
      top: 35%;
      left: 50%;
      transform: translate(-50%, -50%);
      display: none;
      flex-direction: column;
      align-items: center;
      pointer-events: none;
      z-index: 200;
      opacity: 0;
      transition: opacity 0.5s ease-in-out;
    `;

    // Decorative line above
    const lineAbove = document.createElement('div');
    lineAbove.style.cssText = `
      width: 400px;
      height: 2px;
      background: linear-gradient(to right, transparent, #ff4444, transparent);
      margin-bottom: 20px;
    `;
    this.container.appendChild(lineAbove);

    // Boss name
    this.nameElement = document.createElement('div');
    this.nameElement.style.cssText = `
      font-family: 'Georgia', serif;
      font-size: 56px;
      font-weight: bold;
      color: #ff2222;
      text-shadow: 
        0 0 20px rgba(255, 0, 0, 0.8),
        0 0 40px rgba(255, 0, 0, 0.5),
        4px 4px 8px rgba(0, 0, 0, 0.9);
      letter-spacing: 6px;
      text-transform: uppercase;
      text-align: center;
      line-height: 1.2;
    `;
    this.container.appendChild(this.nameElement);

    // Subtitle / description
    this.subtitleElement = document.createElement('div');
    this.subtitleElement.style.cssText = `
      font-family: 'Georgia', serif;
      font-size: 18px;
      font-style: italic;
      color: #ffaaaa;
      text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.8);
      margin-top: 10px;
      letter-spacing: 4px;
      text-transform: uppercase;
    `;
    this.container.appendChild(this.subtitleElement);

    // Decorative line below
    const lineBelow = document.createElement('div');
    lineBelow.style.cssText = `
      width: 400px;
      height: 2px;
      background: linear-gradient(to right, transparent, #ff4444, transparent);
      margin-top: 20px;
    `;
    this.container.appendChild(lineBelow);

    uiLayer.appendChild(this.container);
  }

  /**
   * Show the boss name popup with animation
   */
  show(bossName: string, subtitle: string = 'Boss Encounter'): void {
    if (this.isAnimating) return;
    
    this.isAnimating = true;
    this.nameElement.textContent = bossName;
    this.subtitleElement.textContent = subtitle;
    
    // Show container
    this.container.style.display = 'flex';
    
    // Fade in
    requestAnimationFrame(() => {
      this.container.style.opacity = '1';
    });

    // Hold for 2 seconds, then fade out
    this.animationTimeout = window.setTimeout(() => {
      this.container.style.opacity = '0';
      
      // Hide after fade out
      this.animationTimeout = window.setTimeout(() => {
        this.container.style.display = 'none';
        this.isAnimating = false;
      }, 1000); // 1 second fade out
    }, 2500); // 0.5s fade in + 2s hold
  }

  /**
   * Immediately hide the popup
   */
  hide(): void {
    if (this.animationTimeout) {
      clearTimeout(this.animationTimeout);
      this.animationTimeout = null;
    }
    this.container.style.display = 'none';
    this.container.style.opacity = '0';
    this.isAnimating = false;
  }

  /**
   * Check if popup is currently showing
   */
  isShowing(): boolean {
    return this.isAnimating;
  }

  dispose(): void {
    this.hide();
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}

