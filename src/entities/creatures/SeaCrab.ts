import { Creature, CreatureConfig } from './Creature';
import { ModelFactory } from '../../rendering/ModelFactory';
import { randomInRange } from '../../utils/math';

export class SeaCrab extends Creature {
  private wanderAngle: number = 0;
  private wanderTimer: number = 0;
  private chargeSpeed: number = 80;
  private isCharging: boolean = false;
  private chargeDirection: { x: number; z: number } = { x: 0, z: 0 };

  constructor(config: Partial<CreatureConfig> = {}) {
    super({
      ...config,
      health: config.health || 25,
      damage: config.damage || 8,
      speed: config.speed || 25,
      aggroRange: config.aggroRange || 80,
      attackRange: config.attackRange || 15,
      lootValue: config.lootValue || 30,
    });
    
    this.collisionRadius = 3;
    this.attackCooldown = 2;
    this.addTag('crab');
  }

  init(): void {
    this.mesh = ModelFactory.createSeaCrab({ scale: 1.2 });
    this.mesh.position.copy(this.position);
    this.wanderAngle = Math.random() * Math.PI * 2;
  }

  idleBehavior(deltaTime: number): void {
    this.wanderTimer += deltaTime;
    
    // Change direction periodically
    if (this.wanderTimer > 2 + Math.random() * 3) {
      this.wanderAngle += randomInRange(-Math.PI / 2, Math.PI / 2);
      this.wanderTimer = 0;
    }
    
    // Scurry around
    const scurrySpeed = this.speed * 0.5;
    this.position.x += Math.sin(this.wanderAngle) * scurrySpeed * deltaTime;
    this.position.z += Math.cos(this.wanderAngle) * scurrySpeed * deltaTime;
    this.rotation = this.wanderAngle;
    
    // Bob up and down slightly
    if (this.mesh) {
      this.mesh.position.y = 0.5 + Math.sin(this.stateTimer * 5) * 0.2;
    }
  }

  attackBehavior(deltaTime: number): void {
    if (!this.target) {
      this.state = 'idle';
      this.isCharging = false;
      return;
    }

    const currentTime = performance.now() / 1000;
    const dist = this.distanceTo(this.target);

    if (!this.isCharging) {
      // Prepare to charge
      if (currentTime - this.lastAttackTime > this.attackCooldown) {
        this.isCharging = true;
        
        // Lock in charge direction
        const dx = this.target.position.x - this.position.x;
        const dz = this.target.position.z - this.position.z;
        const len = Math.sqrt(dx * dx + dz * dz);
        this.chargeDirection = { x: dx / len, z: dz / len };
        this.rotation = Math.atan2(dx, dz);
      } else {
        // Circle the target while waiting
        const circleAngle = this.angleTo(this.target) + Math.PI / 2;
        this.position.x += Math.sin(circleAngle) * this.speed * 0.5 * deltaTime;
        this.position.z += Math.cos(circleAngle) * this.speed * 0.5 * deltaTime;
      }
    } else {
      // Charge!
      this.position.x += this.chargeDirection.x * this.chargeSpeed * deltaTime;
      this.position.z += this.chargeDirection.z * this.chargeSpeed * deltaTime;
      
      // Check if we hit the target or went too far
      if (dist < this.collisionRadius + this.target.collisionRadius) {
        // Hit!
        this.target.takeDamage(this.damage, 'creature');
        this.target.velocity.x += this.chargeDirection.x * 30;
        this.target.velocity.z += this.chargeDirection.z * 30;
        
        this.isCharging = false;
        this.lastAttackTime = currentTime;
        this.state = 'alert';
      } else if (this.stateTimer > 2) {
        // Charge timed out
        this.isCharging = false;
        this.lastAttackTime = currentTime;
        this.state = 'alert';
      }
    }
    
    // Lose interest if target is too far
    if (dist > this.aggroRange * 2) {
      this.target = null;
      this.state = 'idle';
      this.isCharging = false;
    }
  }
}


