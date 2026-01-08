import { Entity, EntityConfig } from '../../core/Entity';
import { gameEvents } from '../../core/EventBus';
import { Ship } from '../Ship';

export type CreatureState = 'idle' | 'alert' | 'attacking' | 'fleeing';

export interface CreatureConfig extends EntityConfig {
  health?: number;
  damage?: number;
  speed?: number;
  aggroRange?: number;
  attackRange?: number;
  lootValue?: number;
}

export abstract class Creature extends Entity {
  public health: number;
  public maxHealth: number;
  public damage: number;
  public speed: number;
  public aggroRange: number;
  public attackRange: number;
  public lootValue: number;
  
  public state: CreatureState = 'idle';
  public target: Ship | null = null;
  protected stateTimer: number = 0;
  protected attackCooldown: number = 0;
  protected lastAttackTime: number = 0;
  
  // Island collision tracking
  protected lastCollisionNormalX: number = 0;
  protected lastCollisionNormalZ: number = 0;
  protected timeSinceCollision: number = 999;

  constructor(config: CreatureConfig) {
    super(config);
    this.maxHealth = config.health || 30;
    this.health = this.maxHealth;
    this.damage = config.damage || 10;
    this.speed = config.speed || 30;
    this.aggroRange = config.aggroRange || 100;
    this.attackRange = config.attackRange || 20;
    this.lootValue = config.lootValue || 50;
    
    this.addTag('creature');
    this.addTag('enemy');
  }

  abstract idleBehavior(deltaTime: number): void;
  abstract attackBehavior(deltaTime: number): void;

  update(deltaTime: number): void {
    this.stateTimer += deltaTime;
    this.timeSinceCollision += deltaTime;
    
    switch (this.state) {
      case 'idle':
        this.idleBehavior(deltaTime);
        break;
      case 'alert':
        this.alertBehavior(deltaTime);
        break;
      case 'attacking':
        this.attackBehavior(deltaTime);
        break;
      case 'fleeing':
        this.fleeBehavior(deltaTime);
        break;
    }
    
    // Update mesh position
    if (this.mesh) {
      this.mesh.position.copy(this.position);
      this.mesh.rotation.y = this.rotation;
    }
    
    // Update damage flash
    this.updateFlash();
  }

  protected alertBehavior(deltaTime: number): void {
    if (!this.target) {
      this.state = 'idle';
      return;
    }
    
    const dist = this.distanceTo(this.target);
    
    if (dist <= this.attackRange) {
      this.state = 'attacking';
      this.stateTimer = 0;
    } else if (dist > this.aggroRange * 1.5) {
      // Lost target
      this.target = null;
      this.state = 'idle';
    } else {
      // Move towards target
      this.moveTowards(this.target.position.x, this.target.position.z, deltaTime);
    }
  }

  protected fleeBehavior(deltaTime: number): void {
    if (!this.target) {
      this.state = 'idle';
      return;
    }
    
    // Move away from target
    const angle = this.angleTo(this.target) + Math.PI;
    this.position.x += Math.sin(angle) * this.speed * deltaTime;
    this.position.z += Math.cos(angle) * this.speed * deltaTime;
    this.rotation = angle;
    
    // Stop fleeing after some time
    if (this.stateTimer > 5) {
      this.state = 'idle';
      this.target = null;
    }
  }

  protected moveTowards(x: number, z: number, deltaTime: number): void {
    const dx = x - this.position.x;
    const dz = z - this.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    if (dist > 1) {
      this.position.x += (dx / dist) * this.speed * deltaTime;
      this.position.z += (dz / dist) * this.speed * deltaTime;
      this.rotation = Math.atan2(dx, dz);
    }
  }

  setTarget(ship: Ship): void {
    this.target = ship;
    this.state = 'alert';
    this.stateTimer = 0;
  }

  takeDamage(amount: number, attacker?: Ship): void {
    this.health -= amount;
    
    // Flash red to indicate damage
    this.flash();
    
    if (attacker && !this.target) {
      this.setTarget(attacker);
    }
    
    if (this.health <= 0) {
      this.die();
    }
  }

  protected die(): void {
    this.isDestroyed = true;
    
    gameEvents.emit('creature:killed', {
      creatureId: this.id,
      position: { x: this.position.x, z: this.position.z },
    });
  }

  // Check if a ship is in aggro range
  checkAggro(ship: Ship): boolean {
    if (this.target) return false;
    
    const dist = this.distanceTo(ship);
    if (dist <= this.aggroRange) {
      this.setTarget(ship);
      return true;
    }
    
    return false;
  }

  // Called by physics system when creature collides with an island
  onIslandCollision(normalX: number, normalZ: number): void {
    this.lastCollisionNormalX = normalX;
    this.lastCollisionNormalZ = normalZ;
    this.timeSinceCollision = 0;
  }

  // Check if creature recently hit an island (used for pathfinding)
  protected hasRecentCollision(): boolean {
    return this.timeSinceCollision < 0.5; // Within last 0.5 seconds
  }
}

