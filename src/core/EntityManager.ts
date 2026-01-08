import * as THREE from 'three';
import { Entity } from './Entity';

export class EntityManager {
  private entities: Map<string, Entity> = new Map();
  private scene: THREE.Scene;
  private entitiesToAdd: Entity[] = [];
  private entitiesToRemove: string[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  add(entity: Entity): void {
    this.entitiesToAdd.push(entity);
  }

  remove(entityId: string): void {
    this.entitiesToRemove.push(entityId);
  }

  get(entityId: string): Entity | undefined {
    return this.entities.get(entityId);
  }

  getAll(): Entity[] {
    return Array.from(this.entities.values());
  }

  getByTag(tag: string): Entity[] {
    return this.getAll().filter((e) => e.hasTag(tag));
  }

  getByType<T extends Entity>(type: new (...args: unknown[]) => T): T[] {
    return this.getAll().filter((e) => e instanceof type) as T[];
  }

  update(deltaTime: number): void {
    // Process additions
    for (const entity of this.entitiesToAdd) {
      entity.init();
      this.entities.set(entity.id, entity);
      if (entity.mesh) {
        this.scene.add(entity.mesh);
      }
    }
    this.entitiesToAdd = [];

    // Update all entities
    for (const entity of this.entities.values()) {
      if (!entity.isDestroyed) {
        entity.update(deltaTime);
        entity.syncMesh();
      }
    }

    // Check for destroyed entities
    for (const entity of this.entities.values()) {
      if (entity.isDestroyed && !this.entitiesToRemove.includes(entity.id)) {
        this.entitiesToRemove.push(entity.id);
      }
    }

    // Process removals
    for (const id of this.entitiesToRemove) {
      const entity = this.entities.get(id);
      if (entity) {
        if (entity.mesh) {
          this.scene.remove(entity.mesh);
        }
        this.entities.delete(id);
      }
    }
    this.entitiesToRemove = [];
  }

  // Get entities within radius of a point
  getEntitiesInRadius(x: number, z: number, radius: number): Entity[] {
    return this.getAll().filter((entity) => {
      const dx = entity.position.x - x;
      const dz = entity.position.z - z;
      return Math.sqrt(dx * dx + dz * dz) <= radius;
    });
  }

  // Check collision between two entities
  checkCollision(a: Entity, b: Entity): boolean {
    if (a.isDestroyed || b.isDestroyed) return false;
    const distance = a.distanceTo(b);
    return distance < a.collisionRadius + b.collisionRadius;
  }

  // Get all colliding pairs
  getCollidingPairs(): [Entity, Entity][] {
    const pairs: [Entity, Entity][] = [];
    const entities = this.getAll();
    
    for (let i = 0; i < entities.length; i++) {
      for (let j = i + 1; j < entities.length; j++) {
        if (this.checkCollision(entities[i], entities[j])) {
          pairs.push([entities[i], entities[j]]);
        }
      }
    }
    
    return pairs;
  }

  clear(): void {
    for (const entity of this.entities.values()) {
      if (entity.mesh) {
        this.scene.remove(entity.mesh);
      }
    }
    this.entities.clear();
    this.entitiesToAdd = [];
    this.entitiesToRemove = [];
  }

  count(): number {
    return this.entities.size;
  }
}


