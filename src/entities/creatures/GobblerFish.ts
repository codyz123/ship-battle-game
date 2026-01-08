import { Creature, CreatureConfig } from './Creature';
import { ModelFactory } from '../../rendering/ModelFactory';

export class GobblerFish extends Creature {
  private chaseTimer: number = 0;
  private maxChaseTime: number = 10;
  private isResting: boolean = false;
  private restTimer: number = 0;
  private mouthOpen: boolean = false;

  constructor(config: Partial<CreatureConfig> = {}) {
    super({
      ...config,
      health: config.health || 35,
      damage: config.damage || 12,
      speed: config.speed || 35,
      aggroRange: config.aggroRange || 100,
      attackRange: config.attackRange || 8,
      lootValue: config.lootValue || 50,
    });
    
    this.collisionRadius = 4;
    this.attackCooldown = 0.5;
    this.addTag('fish');
  }

  init(): void {
    this.mesh = ModelFactory.createGobblerFish({ scale: 1.2 });
    this.mesh.position.copy(this.position);
    
    // Sit partially submerged
    if (this.mesh) {
      this.mesh.position.y = -1;
    }
  }

  idleBehavior(deltaTime: number): void {
    // Sit still, mouth slightly open
    if (this.mesh) {
      // Bob in the water
      this.mesh.position.y = -1 + Math.sin(this.stateTimer * 2) * 0.3;
      
      // Occasional mouth animation
      if (Math.random() < 0.01) {
        this.mouthOpen = !this.mouthOpen;
      }
    }
    
    // Slowly drift
    this.position.x += Math.sin(this.stateTimer * 0.2) * 2 * deltaTime;
    this.position.z += Math.cos(this.stateTimer * 0.15) * 2 * deltaTime;
  }

  attackBehavior(deltaTime: number): void {
    if (!this.target) {
      this.state = 'idle';
      return;
    }

    if (this.isResting) {
      this.restTimer += deltaTime;
      if (this.restTimer > 3) {
        this.isResting = false;
        this.restTimer = 0;
        this.chaseTimer = 0;
      }
      return;
    }

    this.chaseTimer += deltaTime;
    const dist = this.distanceTo(this.target);

    // Chase persistently
    if (this.chaseTimer < this.maxChaseTime) {
      // Move towards target
      this.moveTowards(this.target.position.x, this.target.position.z, deltaTime);
      
      // Rise up when chasing
      if (this.mesh) {
        this.mesh.position.y = 0.5;
      }
      
      // Open mouth when close
      this.mouthOpen = dist < 30;

      // Check for bite
      if (dist < this.collisionRadius + this.target.collisionRadius) {
        const currentTime = performance.now() / 1000;
        if (currentTime - this.lastAttackTime > this.attackCooldown) {
          this.target.takeDamage(this.damage, 'creature');
          this.lastAttackTime = currentTime;
          
          // Brief pause after bite
          this.isResting = true;
          this.restTimer = 0;
        }
      }
    } else {
      // Tired, need to rest
      this.isResting = true;
      this.restTimer = 0;
      
      // Sink back down
      if (this.mesh) {
        this.mesh.position.y = -1;
      }
    }

    // Lose interest if target is too far
    if (dist > this.aggroRange * 1.5) {
      this.target = null;
      this.state = 'idle';
      this.chaseTimer = 0;
      this.isResting = false;
    }
  }

  // Override to customize chase behavior
  setTarget(ship: import('../Ship').Ship): void {
    super.setTarget(ship);
    this.chaseTimer = 0;
    this.isResting = false;
  }
}


