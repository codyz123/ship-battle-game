import { Entity, EntityConfig } from '../core/Entity';
import { ModelFactory } from '../rendering/ModelFactory';

export interface IslandConfig extends EntityConfig {
  radius: number;
  height: number;
}

export class Island extends Entity {
  public radius: number;
  public height: number;
  
  // Collision boundary: max radius at each of 72 angles (every 5 degrees)
  private collisionBoundary: number[] = [];

  constructor(config: IslandConfig) {
    super(config);
    this.radius = config.radius;
    this.height = config.height;
    this.collisionRadius = this.radius * 2; // Broad phase
    this.addTag('island');
    this.addTag('obstacle');
  }

  init(): void {
    // Pass position to create unique seed for each island
    const result = ModelFactory.createIslandWithCollision(this.radius, this.height, this.position.x, this.position.z);
    this.mesh = result.mesh;
    this.collisionBoundary = result.collisionBoundary;
    this.mesh.position.copy(this.position);
  }
  

  // Get the collision radius at a specific angle
  getRadiusAtAngle(angle: number): number {
    if (this.collisionBoundary.length === 0) {
      return this.radius * 0.8;
    }
    
    const numSamples = this.collisionBoundary.length;
    const normalizedAngle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const exactIndex = (normalizedAngle / (Math.PI * 2)) * numSamples;
    const lowerIndex = Math.floor(exactIndex) % numSamples;
    const upperIndex = (lowerIndex + 1) % numSamples;
    const t = exactIndex - Math.floor(exactIndex);
    
    // Linear interpolation
    return this.collisionBoundary[lowerIndex] * (1 - t) + this.collisionBoundary[upperIndex] * t;
  }

  /**
   * Check collision using the precomputed boundary
   */
  checkCollision(x: number, z: number, entityRadius: number): { 
    colliding: boolean; 
    pushX: number; 
    pushZ: number;
    distance: number;
  } | null {
    const dx = x - this.position.x;
    const dz = z - this.position.z;
    const distToCenter = Math.sqrt(dx * dx + dz * dz);
    
    // Quick broad-phase check
    if (distToCenter > this.collisionRadius + entityRadius) {
      return null;
    }
    
    // Get island's actual radius at this angle
    const angle = Math.atan2(dz, dx);
    const islandRadius = this.getRadiusAtAngle(angle);
    const minDist = islandRadius + entityRadius;
    
    if (distToCenter < minDist) {
      // Collision! Push entity out
      const overlap = minDist - distToCenter;
      let pushX: number, pushZ: number;
      
      if (distToCenter < 0.1) {
        // Entity at center - push in random direction
        const randomAngle = Math.random() * Math.PI * 2;
        pushX = Math.cos(randomAngle) * minDist;
        pushZ = Math.sin(randomAngle) * minDist;
      } else {
        const nx = dx / distToCenter;
        const nz = dz / distToCenter;
        pushX = nx * (overlap + 2);
        pushZ = nz * (overlap + 2);
      }
      
      return {
        colliding: true,
        pushX,
        pushZ,
        distance: distToCenter - islandRadius
      };
    }
    
    return null;
  }

  update(_deltaTime: number): void {
    // Islands don't move
  }

  containsPoint(x: number, z: number): boolean {
    const dx = x - this.position.x;
    const dz = z - this.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const angle = Math.atan2(dz, dx);
    return dist < this.getRadiusAtAngle(angle);
  }
}
