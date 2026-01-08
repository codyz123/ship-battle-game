import { Ship } from '../entities/Ship';
import { ActiveAbility } from '../equipment/Equipment';

export class AbilitySlots {
  private container: HTMLElement;
  private slots: Map<'shift' | 'space', HTMLElement> = new Map();
  private cooldownOverlays: Map<'shift' | 'space', HTMLElement> = new Map();
  private cooldownRings: Map<'shift' | 'space', SVGCircleElement> = new Map();
  private cooldownTexts: Map<'shift' | 'space', HTMLElement> = new Map();

  constructor(parent: HTMLElement) {
    this.container = document.createElement('div');
    this.container.className = 'ability-slots-container hud-panel';
    this.container.style.cssText = `
      position: absolute;
      top: 20px;
      left: 20px;
      display: flex;
      gap: 10px;
    `;
    
    this.createSlot('shift', 'SHIFT');
    this.createSlot('space', 'SPACE');
    
    parent.appendChild(this.container);
  }

  private createSlot(key: 'shift' | 'space', label: string): void {
    const slot = document.createElement('div');
    slot.className = 'ability-slot';
    slot.style.cssText = `
      width: 60px;
      height: 80px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    `;
    
    // Icon container with cooldown ring
    const iconWrapper = document.createElement('div');
    iconWrapper.style.cssText = `
      width: 54px;
      height: 54px;
      position: relative;
    `;
    
    const icon = document.createElement('div');
    icon.className = 'ability-icon';
    icon.style.cssText = `
      width: 50px;
      height: 50px;
      background: rgba(0, 0, 0, 0.5);
      border: 2px solid rgba(212, 175, 55, 0.5);
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      position: absolute;
      top: 2px;
      left: 2px;
      overflow: hidden;
    `;
    icon.textContent = '—';
    
    const cooldown = document.createElement('div');
    cooldown.className = 'ability-cooldown';
    cooldown.style.cssText = `
      position: absolute;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 0%;
      background: rgba(0, 0, 0, 0.7);
      transition: height 0.1s linear;
    `;
    icon.appendChild(cooldown);
    this.cooldownOverlays.set(key, cooldown);
    
    // Circular cooldown ring SVG
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '54');
    svg.setAttribute('height', '54');
    svg.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      transform: rotate(-90deg);
      pointer-events: none;
    `;
    
    // Background ring
    const bgRing = document.createElementNS(svgNS, 'circle');
    bgRing.setAttribute('cx', '27');
    bgRing.setAttribute('cy', '27');
    bgRing.setAttribute('r', '25');
    bgRing.setAttribute('fill', 'none');
    bgRing.setAttribute('stroke', 'rgba(100, 100, 100, 0.3)');
    bgRing.setAttribute('stroke-width', '3');
    svg.appendChild(bgRing);
    
    // Cooldown ring
    const cooldownRing = document.createElementNS(svgNS, 'circle');
    cooldownRing.setAttribute('cx', '27');
    cooldownRing.setAttribute('cy', '27');
    cooldownRing.setAttribute('r', '25');
    cooldownRing.setAttribute('fill', 'none');
    cooldownRing.setAttribute('stroke', '#d4af37');
    cooldownRing.setAttribute('stroke-width', '3');
    cooldownRing.setAttribute('stroke-linecap', 'round');
    const circumference = 2 * Math.PI * 25;
    cooldownRing.setAttribute('stroke-dasharray', `${circumference}`);
    cooldownRing.setAttribute('stroke-dashoffset', '0');
    svg.appendChild(cooldownRing);
    this.cooldownRings.set(key, cooldownRing);
    
    // Cooldown time text
    const cooldownText = document.createElement('div');
    cooldownText.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-family: 'Cinzel', serif;
      font-size: 14px;
      font-weight: bold;
      color: #ff8c00;
      text-shadow: 0 0 5px rgba(0, 0, 0, 0.8);
      pointer-events: none;
      display: none;
    `;
    this.cooldownTexts.set(key, cooldownText);
    
    iconWrapper.appendChild(icon);
    iconWrapper.appendChild(svg);
    iconWrapper.appendChild(cooldownText);
    
    const keyLabel = document.createElement('div');
    keyLabel.style.cssText = `
      font-family: 'Cinzel', serif;
      font-size: 10px;
      color: rgba(255, 255, 255, 0.7);
      text-transform: uppercase;
      letter-spacing: 1px;
    `;
    keyLabel.textContent = label;
    
    slot.appendChild(iconWrapper);
    slot.appendChild(keyLabel);
    this.container.appendChild(slot);
    this.slots.set(key, icon);
  }

  update(ship: Ship): void {
    this.updateSlot('shift', ship.abilitySlots.shift, ship.getAbilityCooldownRemaining('shift'));
    this.updateSlot('space', ship.abilitySlots.space, ship.getAbilityCooldownRemaining('space'));
  }

  private updateSlot(key: 'shift' | 'space', ability: ActiveAbility | null, cooldownRemaining: number): void {
    const slot = this.slots.get(key);
    const overlay = this.cooldownOverlays.get(key);
    const ring = this.cooldownRings.get(key);
    const text = this.cooldownTexts.get(key);
    if (!slot || !overlay || !ring || !text) return;
    
    const circumference = 2 * Math.PI * 25;
    
    if (ability) {
      // Show ability icon/name
      slot.textContent = ability.icon || ability.name.charAt(0).toUpperCase();
      slot.style.borderColor = 'rgba(212, 175, 55, 0.8)';
      slot.title = `${ability.name}\n${ability.description}`;
      
      // Update cooldown overlay and ring
      if (cooldownRemaining > 0) {
        const cooldownPercent = cooldownRemaining / ability.cooldown;
        overlay.style.height = `${cooldownPercent * 100}%`;
        
        // Update circular ring (fills clockwise as cooldown completes)
        const offset = circumference * cooldownPercent;
        ring.setAttribute('stroke-dashoffset', `${offset}`);
        
        // Color based on cooldown progress
        const progress = 1 - cooldownPercent;
        if (progress < 0.5) {
          ring.setAttribute('stroke', '#ff6b35'); // Orange-red
        } else if (progress < 0.8) {
          ring.setAttribute('stroke', '#ffa500'); // Orange
        } else {
          ring.setAttribute('stroke', '#d4af37'); // Gold
        }
        
        // Show cooldown time
        text.style.display = 'block';
        text.textContent = cooldownRemaining.toFixed(1);
      } else {
        overlay.style.height = '0%';
        ring.setAttribute('stroke-dashoffset', '0');
        ring.setAttribute('stroke', '#4ade80'); // Green when ready
        text.style.display = 'none';
      }
    } else {
      slot.textContent = '—';
      slot.style.borderColor = 'rgba(100, 100, 100, 0.5)';
      slot.title = 'No ability assigned';
      overlay.style.height = '0%';
      ring.setAttribute('stroke-dashoffset', `${circumference}`);
      ring.setAttribute('stroke', 'rgba(100, 100, 100, 0.3)');
      text.style.display = 'none';
    }
    
    // Re-append overlay (it gets removed when setting textContent)
    if (!slot.contains(overlay)) {
      slot.appendChild(overlay);
    }
  }

  // Highlight slot when ability is used
  flashSlot(slot: 'shift' | 'space'): void {
    const slotEl = this.slots.get(slot);
    if (slotEl) {
      slotEl.style.animation = 'none';
      slotEl.offsetHeight;
      slotEl.style.animation = 'abilityFlash 0.3s ease';
    }
  }
}

// Add animation
const style = document.createElement('style');
style.textContent = `
  @keyframes abilityFlash {
    0% { box-shadow: 0 0 0 0 rgba(212, 175, 55, 0.8); }
    50% { box-shadow: 0 0 20px 5px rgba(212, 175, 55, 0.5); }
    100% { box-shadow: 0 0 0 0 rgba(212, 175, 55, 0); }
  }
`;
document.head.appendChild(style);


