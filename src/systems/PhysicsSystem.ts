import { Entity } from '../core/Entity';
import { Ship } from '../entities/Ship';
import { Projectile } from '../entities/Projectile';
import { Island } from '../world/Island';
import { Harbor } from '../entities/Harbor';
import { Creature } from '../entities/creatures/Creature';
import { gameEvents } from '../core/EventBus';

export class PhysicsSystem {
  private islands: Island[] = [];
  private harbors: Harbor[] = [];

  setIslands(islands: Island[]): void {
    this.islands = islands;
  }

  setHarbors(harbors: Harbor[]): void {
    this.harbors = harbors;
  }

  update(
    ships: Ship[],
    projectiles: Projectile[],
    creatures: Creature[],
    _deltaTime: number
  ): void {
    // Check ship-island collisions
    for (const ship of ships) {
      if (ship.isDestroyed || ship.isRespawning) continue;
      
      this.checkWorldBounds(ship);
      
      for (const island of this.islands) {
        this.checkShipIslandCollision(ship, island);
      }
      
      // Check harbor exclusion zones
      for (const harbor of this.harbors) {
        this.checkHarborExclusion(ship, harbor);
      }
    }

    // Check creature-island collisions
    for (const creature of creatures) {
      if (creature.isDestroyed) continue;
      
      for (const island of this.islands) {
        this.checkCreatureIslandCollision(creature, island);
      }
    }

    // Check projectile collisions
    for (const projectile of projectiles) {
      if (projectile.isDestroyed) continue;
      
      // Check against ships
      for (const ship of ships) {
        if (ship.isDestroyed || !projectile.canDamage(ship.id)) continue;
        
        if (this.checkCollision(projectile, ship)) {
          this.handleProjectileHit(projectile, ship);
        }
      }
      
      // Check against creatures
      for (const creature of creatures) {
        if (creature.isDestroyed) continue;
        
        // Skip if this creature owns the projectile (prevent self-damage)
        if (creature.id === projectile.ownerId) continue;
        
        if (this.checkCollision(projectile, creature)) {
          this.handleProjectileCreatureHit(projectile, creature, ships);
        }
      }
      
      // Check against islands
      for (const island of this.islands) {
        if (this.checkProjectileIslandCollision(projectile, island)) {
          // Emit explosion event for cannonball types and rocks
          if (projectile.projectileType === 'cannonball' || projectile.projectileType === 'pellet' || projectile.projectileType === 'rock') {
            gameEvents.emit('projectile:explode', {
              x: projectile.position.x,
              y: projectile.position.y,
              z: projectile.position.z,
              scale: projectile.scale
            });
          }
          projectile.destroy();
        }
      }
      
      // Check world bounds
      if (this.isOutOfBounds(projectile)) {
        projectile.destroy();
      }
    }

    // Check ship-ship collisions
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        if (ships[i].isDestroyed || ships[j].isDestroyed) continue;
        
        if (this.checkCollision(ships[i], ships[j])) {
          this.handleShipShipCollision(ships[i], ships[j]);
        }
      }
    }

    // Check creature-ship aggro
    for (const creature of creatures) {
      if (creature.isDestroyed) continue;
      
      for (const ship of ships) {
        if (ship.isDestroyed) continue;
        creature.checkAggro(ship);
      }
    }
  }

  private checkCollision(a: Entity, b: Entity): boolean {
    const dx = a.position.x - b.position.x;
    const dz = a.position.z - b.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    return dist < a.collisionRadius + b.collisionRadius;
  }

  private checkShipIslandCollision(ship: Ship, island: Island): void {
    // Use raycasting-based collision detection
    const collision = island.checkCollision(
      ship.position.x,
      ship.position.z,
      ship.collisionRadius
    );
    
    if (collision && collision.colliding) {
      // Calculate collision normal (direction from island center to ship)
      const dx = ship.position.x - island.position.x;
      const dz = ship.position.z - island.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      
      let normalX = 0, normalZ = 1;
      if (dist > 0.1) {
        normalX = dx / dist;
        normalZ = dz / dist;
      }
      
      // Calculate velocity component toward the island (negative = moving toward)
      const velocityTowardIsland = -(ship.velocity.x * normalX + ship.velocity.z * normalZ);
      
      // Only damage if moving toward the island at significant speed
      if (velocityTowardIsland > 10) {
        const damage = (velocityTowardIsland - 10) * 0.05;
        if (damage > 0.5) {
          ship.takeDamage(damage, 'collision');
        }
      }
      
      // STANDARD PRACTICE: Never teleport position - only use velocity impulses
      // Convert the push distance into an impulse force
      const pushMagnitude = Math.sqrt(collision.pushX * collision.pushX + collision.pushZ * collision.pushZ);
      
      // Apply push as a velocity impulse (spread over ~0.1 seconds = 6 frames at 60fps)
      // This creates smooth movement instead of teleporting
      const pushImpulseStrength = 10; // multiplier for push-to-velocity conversion
      const pushImpulseX = (collision.pushX / Math.max(pushMagnitude, 0.01)) * pushMagnitude * pushImpulseStrength;
      const pushImpulseZ = (collision.pushZ / Math.max(pushMagnitude, 0.01)) * pushMagnitude * pushImpulseStrength;
      
      // If moving toward island, reflect velocity and add push impulse
      if (velocityTowardIsland > 0) {
        // Remove the velocity component moving toward the island
        ship.velocity.x += normalX * velocityTowardIsland;
        ship.velocity.z += normalZ * velocityTowardIsland;
        
        // Add a small bounce (30% of incoming speed)
        ship.velocity.x += normalX * velocityTowardIsland * 0.3;
        ship.velocity.z += normalZ * velocityTowardIsland * 0.3;
      }
      
      // Add push-out impulse
      ship.velocity.x += pushImpulseX;
      ship.velocity.z += pushImpulseZ;
    }
  }

  private checkProjectileIslandCollision(projectile: Projectile, island: Island): boolean {
    const collision = island.checkCollision(
      projectile.position.x,
      projectile.position.z,
      1 // Small collision radius for projectiles
    );
    return collision !== null && collision.colliding;
  }

  private checkCreatureIslandCollision(creature: Creature, island: Island): void {
    const collision = island.checkCollision(
      creature.position.x,
      creature.position.z,
      creature.collisionRadius
    );
    
    if (collision && collision.colliding) {
      // Calculate collision normal (direction from island to creature)
      const dx = creature.position.x - island.position.x;
      const dz = creature.position.z - island.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      
      let normalX = 0, normalZ = 1;
      if (dist > 0.1) {
        normalX = dx / dist;
        normalZ = dz / dist;
      }
      
      // Push creature out of island (direct position modification is OK for creatures)
      creature.position.x += collision.pushX;
      creature.position.z += collision.pushZ;
      
      // Update mesh position
      if (creature.mesh) {
        creature.mesh.position.x = creature.position.x;
        creature.mesh.position.z = creature.position.z;
      }
      
      // Notify creature of collision so it can change direction
      creature.onIslandCollision(normalX, normalZ);
    }
  }

  private handleProjectileHit(projectile: Projectile, ship: Ship): void {
    // Apply damage
    ship.takeDamage(projectile.damage, 'projectile');
    
    // Apply burn if flame
    if (projectile.burnDamage > 0) {
      ship.applyBurn(projectile.burnDamage, projectile.burnDuration, projectile.ownerId);
    }
    
    gameEvents.emit('projectile:hit', {
      targetId: ship.id,
      damage: projectile.damage,
    });
    
    projectile.destroy();
  }

  private handleProjectileCreatureHit(
    projectile: Projectile,
    creature: Creature,
    ships: Ship[]
  ): void {
    // Find the attacker ship
    const attacker = ships.find((s) => s.id === projectile.ownerId);
    
    creature.takeDamage(projectile.damage, attacker);
    projectile.destroy();
  }

  private handleShipShipCollision(a: Ship, b: Ship): void {
    const dx = b.position.x - a.position.x;
    const dz = b.position.z - a.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    if (dist === 0) return;
    
    // Normalize collision direction
    const normalX = dx / dist;
    const normalZ = dz / dist;
    
    // Calculate overlap
    const overlap = (a.collisionRadius + b.collisionRadius - dist);
    if (overlap <= 0) return;
    
    // STANDARD PRACTICE: Never teleport - use velocity impulses
    // Convert overlap into separation velocity (split between both ships)
    const separationStrength = 15; // How fast ships push apart
    const pushVelocity = overlap * separationStrength * 0.5;
    
    // Apply separation impulse (opposite directions)
    a.velocity.x -= normalX * pushVelocity;
    a.velocity.z -= normalZ * pushVelocity;
    b.velocity.x += normalX * pushVelocity;
    b.velocity.z += normalZ * pushVelocity;
    
    // Calculate relative velocity along collision normal
    const relVelX = a.velocity.x - b.velocity.x;
    const relVelZ = a.velocity.z - b.velocity.z;
    const relVelAlongNormal = relVelX * normalX + relVelZ * normalZ;
    
    // Only apply impulse if ships are moving toward each other
    if (relVelAlongNormal < 0) {
      // Coefficient of restitution (bounciness)
      const restitution = 0.3;
      const impulseMagnitude = -(1 + restitution) * relVelAlongNormal * 0.5;
      
      a.velocity.x += impulseMagnitude * normalX;
      a.velocity.z += impulseMagnitude * normalZ;
      b.velocity.x -= impulseMagnitude * normalX;
      b.velocity.z -= impulseMagnitude * normalZ;
    }
    
    // Calculate collision damage based on relative speed
    const relativeSpeed = Math.sqrt(relVelX * relVelX + relVelZ * relVelZ);
    if (relativeSpeed > 30) {
      const damage = 5 + relativeSpeed * 0.1;
      a.takeDamage(damage, 'collision');
      b.takeDamage(damage, 'collision');
    }
  }

  /**
   * Check if a ship is in a harbor exclusion zone it doesn't own
   * If so, push it out
   */
  private checkHarborExclusion(ship: Ship, harbor: Harbor): void {
    // Skip if this ship owns the harbor
    if (harbor.canEnter(ship.id)) return;
    
    const dx = ship.position.x - harbor.position.x;
    const dz = ship.position.z - harbor.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    // Check if inside exclusion zone
    if (dist < harbor.exclusionRadius) {
      // Calculate push direction (away from harbor center)
      const pushDirX = dx / dist;
      const pushDirZ = dz / dist;
      
      // Calculate how far into the zone they are
      const penetration = harbor.exclusionRadius - dist;
      
      // Apply a strong outward force
      const pushForce = 200 + penetration * 10; // Stronger the deeper they are
      
      ship.velocity.x += pushDirX * pushForce * 0.016; // Assuming ~60fps
      ship.velocity.z += pushDirZ * pushForce * 0.016;
    }
  }

  private checkWorldBounds(_entity: Entity): void {
    // No bounds in infinite world - entities can go anywhere
  }

  private isOutOfBounds(_entity: Entity): boolean {
    // No bounds in infinite world
    return false;
  }
}


