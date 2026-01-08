/**
 * Custom aiming reticle with cooldown indicator
 */
export class Reticle {
  private container: HTMLElement;
  private reticle: HTMLElement;
  private cooldownRing: SVGElement;
  private cooldownPath: SVGPathElement;
  private mouseX: number = 0;
  private mouseY: number = 0;
  private cooldownProgress: number = 1; // 1 = ready, 0 = just fired
  public fpsMode: boolean = true; // Enable FPS mode by default

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    this.container.id = 'reticle-container';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 60px;
      height: 60px;
      pointer-events: none;
      z-index: 9999;
      transform: translate(-50%, -50%);
    `;

    // Create reticle crosshair
    this.reticle = document.createElement('div');
    this.reticle.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 40px;
      height: 40px;
    `;
    this.reticle.innerHTML = this.createReticleHTML();
    this.container.appendChild(this.reticle);

    // Create cooldown ring (SVG)
    const svgNS = 'http://www.w3.org/2000/svg';
    this.cooldownRing = document.createElementNS(svgNS, 'svg');
    this.cooldownRing.setAttribute('width', '60');
    this.cooldownRing.setAttribute('height', '60');
    this.cooldownRing.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
    `;

    // Background ring (dark)
    const bgRing = document.createElementNS(svgNS, 'circle');
    bgRing.setAttribute('cx', '30');
    bgRing.setAttribute('cy', '30');
    bgRing.setAttribute('r', '26');
    bgRing.setAttribute('fill', 'none');
    bgRing.setAttribute('stroke', 'rgba(0, 0, 0, 0.4)');
    bgRing.setAttribute('stroke-width', '4');
    this.cooldownRing.appendChild(bgRing);

    // Cooldown progress arc
    this.cooldownPath = document.createElementNS(svgNS, 'circle');
    this.cooldownPath.setAttribute('cx', '30');
    this.cooldownPath.setAttribute('cy', '30');
    this.cooldownPath.setAttribute('r', '26');
    this.cooldownPath.setAttribute('fill', 'none');
    this.cooldownPath.setAttribute('stroke', '#ffd700');
    this.cooldownPath.setAttribute('stroke-width', '4');
    this.cooldownPath.setAttribute('stroke-linecap', 'round');
    // Circumference = 2 * PI * r = 2 * 3.14159 * 26 ≈ 163.36
    const circumference = 2 * Math.PI * 26;
    this.cooldownPath.setAttribute('stroke-dasharray', `${circumference}`);
    this.cooldownPath.setAttribute('stroke-dashoffset', '0');
    this.cooldownPath.style.transform = 'rotate(-90deg)';
    this.cooldownPath.style.transformOrigin = '50% 50%';
    this.cooldownPath.style.transition = 'stroke 0.1s ease';
    this.cooldownRing.appendChild(this.cooldownPath);

    this.container.appendChild(this.cooldownRing);
    parent.appendChild(this.container);

    // Hide default cursor on game canvas
    this.hideCursor();

    // Track mouse movement
    this.setupMouseTracking();
  }

  private createReticleHTML(): string {
    return `
      <svg width="40" height="40" viewBox="0 0 40 40">
        <!-- Outer circle -->
        <circle cx="20" cy="20" r="10" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
        
        <!-- Center dot -->
        <circle cx="20" cy="20" r="2" fill="rgba(255,100,100,0.8)"/>
        
        <!-- Crosshair lines - subtle -->
        <line x1="20" y1="5" x2="20" y2="12" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" stroke-linecap="round"/>
        <line x1="20" y1="28" x2="20" y2="35" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" stroke-linecap="round"/>
        <line x1="5" y1="20" x2="12" y2="20" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" stroke-linecap="round"/>
        <line x1="28" y1="20" x2="35" y2="20" stroke="rgba(255,255,255,0.4)" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;
  }

  private hideCursor(): void {
    // Don't hide cursor globally - let InputManager handle it based on pointer lock
    // Only hide on canvas when pointer is locked
  }
  
  /**
   * Set whether the reticle should be visible (hide when pointer unlocked in FPS mode)
   */
  setPointerLocked(locked: boolean): void {
    if (this.fpsMode) {
      // In FPS mode: show reticle only when pointer is locked
      this.container.style.display = locked ? 'block' : 'none';
    }
  }

  private setupMouseTracking(): void {
    document.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.updatePosition();
    });
    
    // Update position on window resize (for FPS mode centering)
    window.addEventListener('resize', () => {
      this.updatePosition();
    });
    
    // Listen for pointer lock changes to show/hide reticle
    document.addEventListener('pointerlockchange', () => {
      const isLocked = document.pointerLockElement !== null;
      this.setPointerLocked(isLocked);
    });
    
    // Initial position
    this.updatePosition();
    
    // Initially hidden in FPS mode (until pointer locked)
    if (this.fpsMode) {
      this.container.style.display = 'none';
    }
  }

  private updatePosition(): void {
    if (this.fpsMode) {
      // FPS mode: positioned at 1/3 from top (gives better view of ship below)
      this.container.style.left = `${window.innerWidth / 2}px`;
      this.container.style.top = `${window.innerHeight / 3}px`;
    } else {
      // Third-person mode: follow mouse
      this.container.style.left = `${this.mouseX}px`;
      this.container.style.top = `${this.mouseY}px`;
    }
  }

  /**
   * Update cooldown display
   * @param progress 0-1 where 1 is ready to fire, 0 is just fired
   */
  updateCooldown(progress: number): void {
    this.cooldownProgress = Math.max(0, Math.min(1, progress));
    
    const circumference = 2 * Math.PI * 26;
    const offset = circumference * (1 - this.cooldownProgress);
    this.cooldownPath.setAttribute('stroke-dashoffset', `${offset}`);
    
    // Change color based on ready state
    if (this.cooldownProgress >= 1) {
      this.cooldownPath.setAttribute('stroke', '#ffd700'); // Gold when ready
    } else if (this.cooldownProgress > 0.5) {
      this.cooldownPath.setAttribute('stroke', '#ffaa00'); // Orange
    } else {
      this.cooldownPath.setAttribute('stroke', '#ff6600'); // Red-orange when on cooldown
    }
  }

  /**
   * Set reticle color (e.g., red when targeting enemy)
   */
  setColor(color: string): void {
    const centerDot = this.reticle.querySelector('circle:nth-child(2)') as SVGCircleElement;
    if (centerDot) {
      centerDot.setAttribute('fill', color);
    }
  }

  /**
   * Show/hide the reticle
   */
  setVisible(visible: boolean): void {
    this.container.style.display = visible ? 'block' : 'none';
  }

  dispose(): void {
    this.container.remove();
  }
}

