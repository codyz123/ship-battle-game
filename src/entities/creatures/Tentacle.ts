import * as THREE from 'three';
import { Entity, EntityConfig } from '../../core/Entity';
import { gameEvents } from '../../core/EventBus';
import { Ship } from '../Ship';

export type TentacleState = 'bubbling' | 'emerging' | 'visible' | 'retreating' | 'done';

export interface TentacleConfig extends EntityConfig {
  ownerId: string;
  damage?: number;
  knockbackForce?: number;
  splashRadius?: number;
}

export class Tentacle extends Entity {
  public state: TentacleState = 'bubbling';
  public ownerId: string;
  public damage: number;
  public knockbackForce: number;
  public splashRadius: number;
  
  private stateTimer: number = 0;
  private maxHeight: number = 40;
  private currentHeight: number = 0;
  private hitRadius: number = 6;
  private damagedShips: Set<string> = new Set(); // Track which ships have been damaged this attack
  
  // Bubble effect
  private bubbleMesh: THREE.Group | null = null;
  
  // Timing for each state
  private readonly bubblingDuration = 1.5; // Warning bubbles
  private readonly emergeDuration = 0.15; // Fast strike upward
  private readonly visibleDuration = 0.8; // Stay visible
  private readonly retreatDuration = 1.5; // Slowly sink back

  constructor(config: TentacleConfig) {
    super(config);
    this.ownerId = config.ownerId;
    this.damage = config.damage || 50;
    this.knockbackForce = config.knockbackForce || 100;
    this.splashRadius = config.splashRadius || 25;
    
    this.addTag('tentacle');
    this.addTag('hazard');
  }

  init(): void {
    this.mesh = this.createTentacleMesh();
    this.mesh.position.x = this.position.x;
    this.mesh.position.z = this.position.z;
    // Tentacle starts completely hidden
    this.mesh.visible = false;
    
    // Create bubble effect mesh (shown during bubbling phase)
    this.bubbleMesh = this.createBubbleMesh();
    this.bubbleMesh.position.x = this.position.x;
    this.bubbleMesh.position.y = 0; // Bubbles are at water level
    this.bubbleMesh.position.z = this.position.z;
    this.bubbleMesh.visible = true;
  }

  private createTentacleMesh(): THREE.Group {
    const group = new THREE.Group();
    
    // Main tentacle body - thick at base (bottom), tapers to point at top
    // ConeGeometry default: point at top, base at bottom - this is what we want
    const tentacleGeometry = new THREE.ConeGeometry(5, this.maxHeight, 12, 8);
    const tentacleMaterial = new THREE.MeshStandardMaterial({
      color: 0xff69b4, // Hot pink
      transparent: true,
      opacity: 0.85,
      emissive: 0xff1493,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.1,
    });
    const tentacle = new THREE.Mesh(tentacleGeometry, tentacleMaterial);
    // Position so base is at y=0, tip points upward at y=maxHeight
    // ConeGeometry is centered, so offset by half height
    tentacle.position.y = this.maxHeight / 2;
    group.add(tentacle);
    
    // Suction cups along the lower/thicker part of tentacle
    const cupGeometry = new THREE.SphereGeometry(1.2, 8, 8);
    const cupMaterial = new THREE.MeshStandardMaterial({
      color: 0xda70d6, // Orchid
      emissive: 0x9932cc,
      emissiveIntensity: 0.2,
    });
    
    // Add cups to lower 2/3 of tentacle (where it's thick)
    for (let i = 0; i < 5; i++) {
      const heightRatio = (i + 1) / 8; // Lower portion
      const radiusAtHeight = 5 * (1 - heightRatio); // Taper radius (thick at bottom)
      
      if (radiusAtHeight < 1) continue; // Skip if too thin
      
      const cup = new THREE.Mesh(cupGeometry, cupMaterial.clone());
      const angle = (i / 5) * Math.PI * 2 + i * 0.3;
      cup.position.set(
        Math.cos(angle) * (radiusAtHeight + 0.3),
        2 + i * 5,
        Math.sin(angle) * (radiusAtHeight + 0.3)
      );
      cup.scale.set(1, 0.5, 1);
      group.add(cup);
    }
    
    // Group position controls where the BASE of the tentacle is
    // When group.y = 0, base is at water level, tip is at y=maxHeight
    // When group.y = -maxHeight, entire tentacle is below water (base at -maxHeight, tip at 0)
    // We'll control this in the update methods
    group.position.y = -this.maxHeight;
    
    return group;
  }
  
  private createBubbleMesh(): THREE.Group {
    const group = new THREE.Group();
    
    // Create multiple bubble spheres
    const bubbleGeometry = new THREE.SphereGeometry(1, 8, 8);
    const bubbleMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
    });
    
    // Create several bubbles at slightly different positions
    for (let i = 0; i < 12; i++) {
      const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial.clone());
      const angle = (i / 12) * Math.PI * 2;
      const radius = 2 + Math.random() * 4;
      bubble.position.set(
        Math.cos(angle) * radius,
        0.5 + Math.random() * 2,
        Math.sin(angle) * radius
      );
      bubble.scale.setScalar(0.5 + Math.random() * 1);
      bubble.name = `bubble_${i}`;
      group.add(bubble);
    }
    
    // Add a churning water circle
    const churnGeometry = new THREE.RingGeometry(2, 8, 16);
    const churnMaterial = new THREE.MeshBasicMaterial({
      color: 0xaaddff,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
    const churn = new THREE.Mesh(churnGeometry, churnMaterial);
    churn.rotation.x = -Math.PI / 2;
    churn.position.y = 0.3;
    churn.name = 'churnRing';
    group.add(churn);
    
    return group;
  }

  update(deltaTime: number): void {
    this.stateTimer += deltaTime;
    
    switch (this.state) {
      case 'bubbling':
        this.updateBubbling(deltaTime);
        break;
      case 'emerging':
        this.updateEmerging(deltaTime);
        break;
      case 'visible':
        this.updateVisible(deltaTime);
        break;
      case 'retreating':
        this.updateRetreating(deltaTime);
        break;
      case 'done':
        this.isDestroyed = true;
        break;
    }
    
    // Update mesh positions
    if (this.mesh) {
      this.mesh.position.x = this.position.x;
      this.mesh.position.z = this.position.z;
    }
    if (this.bubbleMesh) {
      this.bubbleMesh.position.x = this.position.x;
      this.bubbleMesh.position.z = this.position.z;
    }
  }

  private updateBubbling(_deltaTime: number): void {
    const progress = Math.min(1, this.stateTimer / this.bubblingDuration);
    
    // Keep tentacle completely hidden during bubbling
    if (this.mesh) {
      this.mesh.visible = false;
    }
    
    // Animate bubbles - they rise and pulse
    if (this.bubbleMesh) {
      this.bubbleMesh.visible = true;
      
      this.bubbleMesh.children.forEach((child) => {
        if (child.name.startsWith('bubble_')) {
          const idx = parseInt(child.name.split('_')[1]);
          // Bubbles rise and fall
          const baseY = 0.5 + (idx % 3);
          child.position.y = baseY + Math.sin(this.stateTimer * 8 + idx) * 1.5 + progress * 2;
          // Bubbles grow as warning intensifies
          const scale = (0.5 + Math.random() * 0.5) * (1 + progress * 0.5);
          child.scale.setScalar(scale);
          // Pulse opacity
          const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
          mat.opacity = 0.4 + Math.sin(this.stateTimer * 10 + idx) * 0.3;
        }
        if (child.name === 'churnRing') {
          // Rotate and pulse the churning ring
          child.rotation.z = this.stateTimer * 3;
          const scale = 1 + Math.sin(this.stateTimer * 5) * 0.2 + progress * 0.5;
          child.scale.setScalar(scale);
        }
      });
    }
    
    if (progress >= 1) {
      this.state = 'emerging';
      this.stateTimer = 0;
      
      // Hide bubbles, show tentacle
      if (this.bubbleMesh) {
        this.bubbleMesh.visible = false;
      }
      if (this.mesh) {
        this.mesh.visible = true;
        this.mesh.position.y = -this.maxHeight; // Start from below water
      }
      
      // Emit splash at emergence
      gameEvents.emit('tentacle:strike', {
        x: this.position.x,
        z: this.position.z,
        splashRadius: this.splashRadius,
        ownerId: this.ownerId,
      });
    }
  }

  private updateEmerging(_deltaTime: number): void {
    const progress = Math.min(1, this.stateTimer / this.emergeDuration);
    
    // Fast strike upward - ease out (starts fast, slows at top)
    const easedProgress = 1 - Math.pow(1 - progress, 2);
    this.currentHeight = easedProgress * this.maxHeight;
    
    if (this.mesh) {
      this.mesh.position.y = -this.maxHeight + this.currentHeight;
    }
    
    if (progress >= 1) {
      this.state = 'visible';
      this.stateTimer = 0;
    }
  }

  private updateVisible(_deltaTime: number): void {
    // Slight sway while visible
    if (this.mesh) {
      const sway = Math.sin(this.stateTimer * 4) * 0.05;
      this.mesh.rotation.z = sway;
      this.mesh.rotation.x = Math.cos(this.stateTimer * 3) * 0.03;
    }
    
    if (this.stateTimer >= this.visibleDuration) {
      this.state = 'retreating';
      this.stateTimer = 0;
    }
  }

  private updateRetreating(_deltaTime: number): void {
    const progress = Math.min(1, this.stateTimer / this.retreatDuration);
    
    // Slowly sink back into water - ease in (starts slow, speeds up)
    const easedProgress = progress * progress;
    this.currentHeight = this.maxHeight * (1 - easedProgress);
    
    if (this.mesh) {
      this.mesh.position.y = -this.maxHeight + this.currentHeight;
    }
    
    if (progress >= 1) {
      this.state = 'done';
      // Hide tentacle completely when done
      if (this.mesh) {
        this.mesh.visible = false;
      }
    }
  }

  /**
   * Check if tentacle hits a ship - any contact while visible does damage
   */
  checkHit(ship: Ship): boolean {
    // Only check when tentacle is above water
    if (this.state !== 'emerging' && this.state !== 'visible' && this.state !== 'retreating') {
      return false;
    }
    
    // Don't damage same ship twice in one attack
    if (this.damagedShips.has(ship.id)) {
      return false;
    }
    
    // Check if tentacle is above water level
    if (this.currentHeight < 5) {
      return false; // Tentacle tip still underwater
    }
    
    const dx = ship.position.x - this.position.x;
    const dz = ship.position.z - this.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    // Hit radius scales with how much tentacle is exposed
    const exposedRatio = Math.min(1, this.currentHeight / this.maxHeight);
    const effectiveRadius = this.hitRadius * exposedRatio + ship.collisionRadius;
    
    if (dist <= effectiveRadius) {
      this.damagedShips.add(ship.id);
      return true;
    }
    
    return false;
  }

  /**
   * Apply knockback to a ship
   */
  applyKnockback(ship: Ship): void {
    const dx = ship.position.x - this.position.x;
    const dz = ship.position.z - this.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    if (dist > 0) {
      ship.velocity.x += (dx / dist) * this.knockbackForce;
      ship.velocity.z += (dz / dist) * this.knockbackForce;
    }
  }

  /**
   * Check if a ship is within the splash/wave radius
   */
  isInSplashRadius(ship: Ship): boolean {
    // Splash happens when tentacle emerges
    if (this.state !== 'emerging') return false;
    
    const dx = ship.position.x - this.position.x;
    const dz = ship.position.z - this.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    return dist <= this.splashRadius;
  }
  
  /**
   * Get the bubble mesh for adding to scene
   */
  getBubbleMesh(): THREE.Group | null {
    return this.bubbleMesh;
  }
  
  /**
   * Check if tentacle is in bubbling phase (warning)
   */
  isBubbling(): boolean {
    return this.state === 'bubbling';
  }
}

