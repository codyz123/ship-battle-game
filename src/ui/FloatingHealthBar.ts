import * as THREE from 'three';
import { Ship } from '../entities/Ship';
import { Creature } from '../entities/creatures/Creature';

// Entity interface for anything that can have a health bar
interface HealthBarTarget {
  id: string;
  position: THREE.Vector3;
  mesh: THREE.Object3D | null;
  health: number;
  maxHealth: number;
  isDestroyed: boolean;
}

/**
 * Creates floating health bars that hover above entities
 */
export class FloatingHealthBar {
  private healthBarGroup: THREE.Group;
  private backgroundMesh: THREE.Mesh;
  private healthMesh: THREE.Mesh;
  private target: HealthBarTarget;
  private camera: THREE.Camera;
  
  private readonly barWidth: number;
  private readonly barHeight: number;
  private readonly yOffset: number;

  constructor(target: HealthBarTarget, camera: THREE.Camera, options: { barWidth?: number; barHeight?: number; yOffset?: number } = {}) {
    this.target = target;
    this.camera = camera;
    
    // Allow customizing bar size for different entity types
    this.barWidth = options.barWidth ?? 8;
    this.barHeight = options.barHeight ?? 0.8;
    this.yOffset = options.yOffset ?? 12;
    
    this.healthBarGroup = new THREE.Group();
    
    // Background bar (dark red/gray)
    const bgGeometry = new THREE.PlaneGeometry(this.barWidth, this.barHeight);
    const bgMaterial = new THREE.MeshBasicMaterial({ 
      color: 0x333333,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthTest: false
    });
    this.backgroundMesh = new THREE.Mesh(bgGeometry, bgMaterial);
    this.backgroundMesh.renderOrder = 999;
    this.healthBarGroup.add(this.backgroundMesh);
    
    // Health bar (green to red gradient based on health)
    const healthGeometry = new THREE.PlaneGeometry(this.barWidth, this.barHeight);
    const healthMaterial = new THREE.MeshBasicMaterial({ 
      color: 0x44ff44,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false
    });
    this.healthMesh = new THREE.Mesh(healthGeometry, healthMaterial);
    this.healthMesh.renderOrder = 1000;
    this.healthBarGroup.add(this.healthMesh);
    
    // Border
    const borderGeometry = new THREE.EdgesGeometry(bgGeometry);
    const borderMaterial = new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 2 });
    const border = new THREE.LineSegments(borderGeometry, borderMaterial);
    border.renderOrder = 1001;
    this.healthBarGroup.add(border);
  }

  getMesh(): THREE.Group {
    return this.healthBarGroup;
  }

  update(): void {
    if (!this.target || !this.target.mesh) return;
    
    // Position health bar above entity
    this.healthBarGroup.position.copy(this.target.position);
    this.healthBarGroup.position.y += this.yOffset;
    
    // Make health bar always face the camera (billboard effect)
    this.healthBarGroup.lookAt(this.camera.position);
    
    // Update health bar width based on current health
    const healthPercent = Math.max(0, Math.min(1, this.target.health / this.target.maxHealth));
    this.healthMesh.scale.x = healthPercent;
    
    // Position health mesh to grow/shrink from the left
    this.healthMesh.position.x = -this.barWidth * (1 - healthPercent) / 2;
    
    // Change color based on health (green -> yellow -> red)
    const material = this.healthMesh.material as THREE.MeshBasicMaterial;
    if (healthPercent > 0.6) {
      // Green
      material.color.setHex(0x44ff44);
    } else if (healthPercent > 0.3) {
      // Yellow
      material.color.setHex(0xffff44);
    } else {
      // Red
      material.color.setHex(0xff4444);
    }
    
    // Hide if entity is dead
    this.healthBarGroup.visible = this.target.health > 0 && !this.target.isDestroyed;
  }

  dispose(): void {
    this.healthBarGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) {
          child.material.dispose();
        }
      }
    });
  }
}

/**
 * Manager for all floating health bars
 */
export class FloatingHealthBarManager {
  private healthBars: Map<string, FloatingHealthBar> = new Map();
  private scene: THREE.Scene;
  private camera: THREE.Camera;

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.scene = scene;
    this.camera = camera;
  }

  addShip(ship: Ship): void {
    // Don't add for player ship
    if (ship.isPlayer) return;
    
    if (this.healthBars.has(ship.id)) return;
    
    const healthBar = new FloatingHealthBar(ship, this.camera, {
      barWidth: 8,
      barHeight: 0.8,
      yOffset: 12
    });
    this.healthBars.set(ship.id, healthBar);
    this.scene.add(healthBar.getMesh());
  }

  addCreature(creature: Creature): void {
    // Don't add health bars for bosses (they have their own UI)
    if ('isBoss' in creature && creature.isBoss) return;
    
    if (this.healthBars.has(creature.id)) return;
    
    // Larger health bar for creatures, positioned higher based on creature size
    const healthBar = new FloatingHealthBar(creature, this.camera, {
      barWidth: 10,
      barHeight: 1.0,
      yOffset: 25 // Higher up for larger creatures like octopus
    });
    this.healthBars.set(creature.id, healthBar);
    this.scene.add(healthBar.getMesh());
  }

  removeEntity(entityId: string): void {
    const healthBar = this.healthBars.get(entityId);
    if (healthBar) {
      this.scene.remove(healthBar.getMesh());
      healthBar.dispose();
      this.healthBars.delete(entityId);
    }
  }

  // Alias for backwards compatibility
  removeShip(shipId: string): void {
    this.removeEntity(shipId);
  }

  update(): void {
    for (const healthBar of this.healthBars.values()) {
      healthBar.update();
    }
  }

  dispose(): void {
    for (const healthBar of this.healthBars.values()) {
      this.scene.remove(healthBar.getMesh());
      healthBar.dispose();
    }
    this.healthBars.clear();
  }
}
