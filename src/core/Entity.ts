import * as THREE from 'three';

export interface EntityConfig {
  id?: string;
  position?: { x: number; y: number; z: number };
  rotation?: number;
}

let entityIdCounter = 0;

export abstract class Entity {
  public readonly id: string;
  public position: THREE.Vector3;
  public rotation: number; // Y-axis rotation in radians
  public velocity: THREE.Vector3;
  public angularVelocity: number;
  public mesh: THREE.Object3D | null = null;
  public isDestroyed: boolean = false;
  public collisionRadius: number = 1;
  public tags: Set<string> = new Set();
  
  // Damage flash state
  private flashEndTime: number = 0;
  private flashMaterials: THREE.MeshStandardMaterial[] = [];
  private materialsCloned: boolean = false;

  constructor(config: EntityConfig = {}) {
    this.id = config.id || `entity_${entityIdCounter++}`;
    this.position = new THREE.Vector3(
      config.position?.x ?? 0,
      config.position?.y ?? 0,
      config.position?.z ?? 0
    );
    this.rotation = config.rotation ?? 0;
    this.velocity = new THREE.Vector3();
    this.angularVelocity = 0;
  }

  abstract init(): void;
  abstract update(deltaTime: number): void;

  // Override in subclasses for custom collision handling
  onCollision(_other: Entity): void {}

  // Get forward direction based on rotation
  getForward(): THREE.Vector3 {
    return new THREE.Vector3(
      Math.sin(this.rotation),
      0,
      Math.cos(this.rotation)
    );
  }

  // Get right direction based on rotation
  getRight(): THREE.Vector3 {
    return new THREE.Vector3(
      Math.cos(this.rotation),
      0,
      -Math.sin(this.rotation)
    );
  }

  // Update mesh to match entity transform
  syncMesh(): void {
    if (this.mesh) {
      this.mesh.position.copy(this.position);
      this.mesh.rotation.y = this.rotation;
    }
  }

  // Distance to another entity
  distanceTo(other: Entity): number {
    return this.position.distanceTo(other.position);
  }

  // Angle to another entity
  angleTo(other: Entity): number {
    const dx = other.position.x - this.position.x;
    const dz = other.position.z - this.position.z;
    return Math.atan2(dx, dz);
  }

  destroy(): void {
    this.isDestroyed = true;
  }

  hasTag(tag: string): boolean {
    return this.tags.has(tag);
  }

  addTag(tag: string): void {
    this.tags.add(tag);
  }

  /**
   * Flash the entity red to indicate damage
   * Clones materials on first flash to ensure each entity has unique materials
   */
  flash(duration: number = 0.15): void {
    if (!this.mesh) return;
    
    this.flashEndTime = performance.now() / 1000 + duration;
    
    // Clone materials on first flash to ensure this entity has unique materials
    if (!this.materialsCloned) {
      this.materialsCloned = true;
      this.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          // Clone the material(s) so this entity has its own copy
          if (Array.isArray(child.material)) {
            child.material = child.material.map(m => {
              const cloned = m.clone();
              if (cloned instanceof THREE.MeshStandardMaterial) {
                this.flashMaterials.push(cloned);
              }
              return cloned;
            });
          } else {
            const cloned = child.material.clone();
            child.material = cloned;
            if (cloned instanceof THREE.MeshStandardMaterial) {
              this.flashMaterials.push(cloned);
            }
          }
        }
      });
    }
    
    // Apply red emissive glow to this entity's unique materials
    for (const mat of this.flashMaterials) {
      mat.emissive.setHex(0xff0000);
      mat.emissiveIntensity = 1.0;
    }
  }

  /**
   * Update flash state - fades emissive back to normal
   */
  protected updateFlash(): void {
    if (this.flashMaterials.length === 0) return;
    
    const currentTime = performance.now() / 1000;
    const remaining = this.flashEndTime - currentTime;
    
    if (remaining <= 0) {
      // Flash complete - restore normal emissive
      for (const mat of this.flashMaterials) {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    } else {
      // Fade out the flash
      const intensity = Math.min(remaining / 0.15, 1);
      for (const mat of this.flashMaterials) {
        mat.emissiveIntensity = intensity;
      }
    }
  }
}


