import { Ship } from '../entities/Ship';
import { Entity } from '../core/Entity';
import { distance2D, normalizeAngle, randomInRange } from '../utils/math';
import { WORLD_HALF } from '../utils/constants';

export type AIState = 'patrol' | 'chase' | 'attack' | 'flee' | 'idle';

export interface AIBehavior {
  ship: Ship;
  state: AIState;
  targetShip: Ship | null;
  patrolTarget: { x: number; z: number };
  stateTimer: number;
  lastDecisionTime: number;
}

export class AISystem {
  private behaviors: Map<string, AIBehavior> = new Map();
  
  // AI parameters
  private detectionRange: number = 200;
  private attackRange: number = 120;
  private fleeHealthThreshold: number = 0.25;
  private decisionInterval: number = 0.5;

  registerShip(ship: Ship): void {
    this.behaviors.set(ship.id, {
      ship,
      state: 'patrol',
      targetShip: null,
      patrolTarget: this.getRandomPatrolPoint(),
      stateTimer: 0,
      lastDecisionTime: 0,
    });
  }

  unregisterShip(shipId: string): void {
    this.behaviors.delete(shipId);
  }

  update(deltaTime: number, allShips: Ship[], _allEntities: Entity[]): void {
    const currentTime = performance.now() / 1000;

    for (const behavior of this.behaviors.values()) {
      const { ship } = behavior;
      
      if (ship.isDestroyed) {
        this.behaviors.delete(ship.id);
        continue;
      }

      behavior.stateTimer += deltaTime;

      // Make decisions periodically
      if (currentTime - behavior.lastDecisionTime > this.decisionInterval) {
        this.makeDecision(behavior, allShips);
        behavior.lastDecisionTime = currentTime;
      }

      // Execute current state
      this.executeState(behavior, deltaTime);
    }
  }

  private makeDecision(behavior: AIBehavior, allShips: Ship[]): void {
    const { ship } = behavior;
    const healthPercent = ship.health / ship.maxHealth;

    // Check if should flee
    if (healthPercent < this.fleeHealthThreshold) {
      behavior.state = 'flee';
      behavior.targetShip = this.findNearestThreat(ship, allShips);
      return;
    }

    // Look for targets
    const nearestEnemy = this.findNearestEnemy(ship, allShips);
    
    if (nearestEnemy) {
      const dist = distance2D(
        ship.position.x,
        ship.position.z,
        nearestEnemy.position.x,
        nearestEnemy.position.z
      );

      if (dist <= this.attackRange) {
        behavior.state = 'attack';
        behavior.targetShip = nearestEnemy;
      } else if (dist <= this.detectionRange) {
        behavior.state = 'chase';
        behavior.targetShip = nearestEnemy;
      } else {
        // No nearby enemies, patrol
        if (behavior.state !== 'patrol' || this.reachedPatrolPoint(behavior)) {
          behavior.state = 'patrol';
          behavior.patrolTarget = this.getRandomPatrolPoint();
        }
      }
    } else {
      // No enemies at all, patrol
      if (behavior.state !== 'patrol' || this.reachedPatrolPoint(behavior)) {
        behavior.state = 'patrol';
        behavior.patrolTarget = this.getRandomPatrolPoint();
      }
    }
  }

  private executeState(behavior: AIBehavior, deltaTime: number): void {
    switch (behavior.state) {
      case 'patrol':
        this.executePatrol(behavior, deltaTime);
        break;
      case 'chase':
        this.executeChase(behavior, deltaTime);
        break;
      case 'attack':
        this.executeAttack(behavior, deltaTime);
        break;
      case 'flee':
        this.executeFlee(behavior, deltaTime);
        break;
      case 'idle':
        // Do nothing
        break;
    }
  }

  private executePatrol(behavior: AIBehavior, deltaTime: number): void {
    const { ship, patrolTarget } = behavior;
    
    // Move towards patrol target
    const targetAngle = Math.atan2(
      patrolTarget.x - ship.position.x,
      patrolTarget.z - ship.position.z
    );
    
    this.steerTowardsAngle(ship, targetAngle, deltaTime);
    ship.accelerate(deltaTime * 0.5); // Slow patrol speed
  }

  private executeChase(behavior: AIBehavior, deltaTime: number): void {
    const { ship, targetShip } = behavior;
    
    if (!targetShip || targetShip.isDestroyed) {
      behavior.state = 'patrol';
      return;
    }
    
    // Move towards target
    const targetAngle = Math.atan2(
      targetShip.position.x - ship.position.x,
      targetShip.position.z - ship.position.z
    );
    
    this.steerTowardsAngle(ship, targetAngle, deltaTime);
    ship.accelerate(deltaTime);
  }

  private executeAttack(behavior: AIBehavior, deltaTime: number): void {
    const { ship, targetShip } = behavior;
    
    if (!targetShip || targetShip.isDestroyed) {
      behavior.state = 'patrol';
      return;
    }

    const dist = distance2D(
      ship.position.x,
      ship.position.z,
      targetShip.position.x,
      targetShip.position.z
    );

    // Aim at target
    const targetAngle = Math.atan2(
      targetShip.position.x - ship.position.x,
      targetShip.position.z - ship.position.z
    );
    
    this.steerTowardsAngle(ship, targetAngle, deltaTime);

    // Fire if facing the target
    const angleDiff = Math.abs(normalizeAngle(ship.rotation - targetAngle));
    if (angleDiff < 0.3 && dist <= ship.weapon.range) {
      ship.fire(targetShip.position.x, 0, targetShip.position.z); // AI targets at water level
    }

    // Maintain optimal distance
    if (dist < ship.weapon.range * 0.5) {
      ship.decelerate(deltaTime);
    } else if (dist > ship.weapon.range * 0.8) {
      ship.accelerate(deltaTime * 0.7);
    }

    // Strafe a bit for evasion
    if (Math.sin(behavior.stateTimer * 2) > 0) {
      ship.turnLeft(deltaTime * 0.3);
    } else {
      ship.turnRight(deltaTime * 0.3);
    }
  }

  private executeFlee(behavior: AIBehavior, deltaTime: number): void {
    const { ship, targetShip } = behavior;
    
    if (!targetShip) {
      behavior.state = 'patrol';
      return;
    }
    
    // Move away from threat
    const awayAngle = Math.atan2(
      ship.position.x - targetShip.position.x,
      ship.position.z - targetShip.position.z
    );
    
    this.steerTowardsAngle(ship, awayAngle, deltaTime);
    ship.accelerate(deltaTime);

    // Use burst ability if available
    ship.useAbility('shift');
    ship.useAbility('space');

    // Stop fleeing if safe
    const dist = distance2D(
      ship.position.x,
      ship.position.z,
      targetShip.position.x,
      targetShip.position.z
    );
    
    if (dist > this.detectionRange * 1.5) {
      behavior.state = 'patrol';
      behavior.targetShip = null;
    }
  }

  private steerTowardsAngle(ship: Ship, targetAngle: number, deltaTime: number): void {
    const angleDiff = normalizeAngle(targetAngle - ship.rotation);
    
    if (angleDiff > 0.1) {
      ship.turnRight(deltaTime);
    } else if (angleDiff < -0.1) {
      ship.turnLeft(deltaTime);
    }
    
    ship.setTargetRotation(targetAngle);
  }

  private findNearestEnemy(ship: Ship, allShips: Ship[]): Ship | null {
    let nearest: Ship | null = null;
    let nearestDist = Infinity;

    for (const other of allShips) {
      if (other.id === ship.id || other.isDestroyed) continue;
      
      const dist = distance2D(
        ship.position.x,
        ship.position.z,
        other.position.x,
        other.position.z
      );
      
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = other;
      }
    }

    return nearestDist <= this.detectionRange ? nearest : null;
  }

  private findNearestThreat(ship: Ship, allShips: Ship[]): Ship | null {
    // Same as findNearestEnemy for now
    return this.findNearestEnemy(ship, allShips);
  }

  private getRandomPatrolPoint(): { x: number; z: number } {
    const margin = 100;
    return {
      x: randomInRange(-WORLD_HALF + margin, WORLD_HALF - margin),
      z: randomInRange(-WORLD_HALF + margin, WORLD_HALF - margin),
    };
  }

  private reachedPatrolPoint(behavior: AIBehavior): boolean {
    const { ship, patrolTarget } = behavior;
    const dist = distance2D(
      ship.position.x,
      ship.position.z,
      patrolTarget.x,
      patrolTarget.z
    );
    return dist < 50;
  }

  getState(shipId: string): AIState | null {
    return this.behaviors.get(shipId)?.state || null;
  }
}


