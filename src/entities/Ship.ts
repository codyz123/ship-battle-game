import * as THREE from 'three';
import { Entity, EntityConfig } from '../core/Entity';
import { ModelFactory } from '../rendering/ModelFactory';
import { AssetLoader } from '../rendering/AssetLoader';
import { Equipment, Weapon, Hull, Engine, ActiveAbility } from '../equipment/Equipment';
import { BasicCannon } from '../equipment/weapons/BasicCannon';
import { BasicEngine } from '../equipment/engines/BasicEngine';
import { BasicHull } from '../equipment/hulls/BasicHull';
import { Projectile } from './Projectile';
import { gameEvents } from '../core/EventBus';
import { SHIP_BASE_SPEED, SHIP_BASE_TURN_SPEED, SHIP_BASE_HEALTH, SHIP_HEALTH_REGEN } from '../utils/constants';
import { clamp } from '../utils/math';

export interface ShipConfig extends EntityConfig {
  isPlayer?: boolean;
  color?: number;
  name?: string;
  lives?: number;
}

interface SpeedModifier {
  multiplier: number;
  expiresAt: number;
}

interface BurnEffect {
  damage: number;
  duration: number;
  startTime: number;
  sourceId: string;
}

export class Ship extends Entity {
  public isPlayer: boolean;
  public name: string;
  public shipColor: number;
  
  // Stats
  public maxHealth: number;
  public health: number;
  public armor: number = 0;
  
  // Equipment
  public weapon: Weapon;
  public hull: Hull;
  public engine: Engine;
  public extraEquipment: Equipment | null = null;
  
  // Active abilities
  public abilitySlots: {
    shift: ActiveAbility | null;
    space: ActiveAbility | null;
  } = { shift: null, space: null };
  public abilityCooldowns: Map<string, number> = new Map();
  
  // Movement
  private baseSpeed: number;
  private baseTurnSpeed: number;
  private speedModifiers: Map<string, SpeedModifier> = new Map();
  private turnInput: number = 0; // -1 = left, 0 = none, 1 = right
  
  // Combat
  public pendingProjectiles: Projectile[] = [];
  private burnEffects: BurnEffect[] = [];
  private lastDamageTime: number = 0;
  private invulnerableUntil: number = 0;
  
  // State
  public isDestroyed: boolean = false;
  public kills: number = 0;
  
  // Lives and harbor system
  public lives: number = 3;
  public harborId: string | null = null;
  public isRespawning: boolean = false;
  
  // Weapon targeting
  private weaponTargetAngle: number = 0;
  private turretMesh: THREE.Object3D | null = null;

  constructor(config: ShipConfig) {
    super(config);
    this.isPlayer = config.isPlayer || false;
    this.name = config.name || (this.isPlayer ? 'Player' : `Ship ${this.id}`);
    this.shipColor = config.color || 0x8b4513;
    this.lives = config.lives ?? 3;
    
    // Initialize stats
    this.maxHealth = SHIP_BASE_HEALTH;
    this.health = this.maxHealth;
    this.baseSpeed = SHIP_BASE_SPEED;
    this.baseTurnSpeed = SHIP_BASE_TURN_SPEED;
    
    // Initialize equipment with defaults
    this.weapon = new BasicCannon();
    this.engine = new BasicEngine();
    this.hull = new BasicHull();
    
    this.collisionRadius = 7.5; // 1.5x bigger ships
    this.addTag('ship');
    if (this.isPlayer) {
      this.addTag('player');
    } else {
      this.addTag('ai');
    }
  }

  // External model mesh (set via setExternalMesh before init)
  private externalMesh: THREE.Group | null = null;

  init(): void {
    // Use external model if provided, otherwise use procedural model
    if (this.externalMesh) {
      this.mesh = this.externalMesh;
      console.log(`Ship ${this.id} using external model`);
    } else {
      this.mesh = ModelFactory.createShip({ color: this.shipColor });
      console.log(`Ship ${this.id} using procedural model`);
    }
    
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
    
    // Find the weapon mount for rotation (inside cannonTurret)
    this.mesh.traverse((child) => {
      if (child.name === 'weaponMount') {
        this.turretMesh = child;
        console.log(`Found weapon mount for rotation`);
      }
    });
  }

  /**
   * Set an external 3D model mesh before init() is called
   */
  setExternalMesh(mesh: THREE.Group): void {
    this.externalMesh = mesh;
  }

  update(deltaTime: number): void {
    const currentTime = performance.now() / 1000;
    
    // Update speed modifiers (remove expired ones)
    for (const [key, modifier] of this.speedModifiers) {
      if (currentTime >= modifier.expiresAt) {
        this.speedModifiers.delete(key);
      }
    }
    
    // Apply burn damage
    this.updateBurnEffects(deltaTime);
    
    // Health regeneration (only if not recently damaged)
    if (currentTime - this.lastDamageTime > 3) {
      this.heal(SHIP_HEALTH_REGEN * deltaTime);
    }
    
    // === REALISTIC SHIP MOVEMENT ===
    // Ships can only turn effectively when moving forward
    // Velocity is always aligned with ship heading (no sideways drift)
    
    // Calculate current speed
    const currentSpeed = this.velocity.length();
    const maxSpeed = this.getSpeed();
    
    // Apply water drag (framerate-independent)
    // DRAG_PER_SECOND = fraction of velocity remaining after 1 second of not accelerating
    // 0.15 means ship slows to 15% speed after 1 second, comes to near-stop in ~2 seconds
    const DRAG_PER_SECOND = 0.15;
    const dragThisFrame = Math.pow(DRAG_PER_SECOND, deltaTime);
    this.velocity.multiplyScalar(dragThisFrame);
    
    // Stop completely if moving very slowly (prevents endless micro-drifting)
    if (this.velocity.length() < 0.5) {
      this.velocity.set(0, 0, 0);
    }
    
    // Calculate turn rate based on forward speed
    // Ships turn better at moderate speeds, worse when stationary or very fast
    const speedRatio = currentSpeed / maxSpeed;
    // Smoother curve: starts at 30% effectiveness, reaches 100% at 40% speed
    const turnEffectiveness = 0.3 + 0.7 * Math.min(1, speedRatio * 2.5);
    
    // Apply turning directly based on input (no delayed target chasing)
    if (this.turnInput !== 0) {
      const turnAmount = this.getTurnSpeed() * turnEffectiveness * deltaTime * this.turnInput;
      this.rotation += turnAmount;
    }
    
    // Reset turn input each frame (must be set again by input handler)
    this.turnInput = 0;
    
    // Realign velocity to ship's heading (eliminate sideways drift)
    // Use gradual alignment to avoid sudden lurches
    const newForward = this.getForward();
    
    if (currentSpeed > 0.01) {
      // Calculate the aligned velocity (in ship's forward direction)
      const dotProduct = this.velocity.dot(newForward);
      const direction = dotProduct >= 0 ? 1 : -1;
      const alignedVelocity = newForward.clone().multiplyScalar(currentSpeed * direction);
      
      // Smoothly interpolate towards aligned velocity
      // Faster alignment at higher speeds, slower when nearly stopped
      const alignmentRate = Math.min(1, 0.1 + speedRatio * 0.9); // 10% at rest, up to 100% at max speed
      this.velocity.lerp(alignedVelocity, alignmentRate);
      
      // Apply turn drag only at higher speeds when actively turning
      if (speedRatio > 0.2 && this.turnInput !== 0) {
        const turnDrag = 1 - 0.05 * speedRatio;
        this.velocity.multiplyScalar(Math.max(0.95, turnDrag));
      }
    }
    
    // Cap maximum velocity to prevent crazy physics (3x max normal speed)
    const maxVelocity = maxSpeed * 3;
    if (this.velocity.length() > maxVelocity) {
      this.velocity.setLength(maxVelocity);
    }
    
    // Update position
    this.position.add(this.velocity.clone().multiplyScalar(deltaTime));
    
    // Update ability cooldowns
    for (const [abilityId, cooldownEnd] of this.abilityCooldowns) {
      if (currentTime >= cooldownEnd) {
        this.abilityCooldowns.delete(abilityId);
      }
    }
    
    // Update equipment
    this.weapon.update(this, deltaTime);
    this.hull.update(this, deltaTime);
    this.engine.update(this, deltaTime);
    if (this.extraEquipment) {
      this.extraEquipment.update(this, deltaTime);
    }
    
    // Update mesh time uniform for shaders
    if (this.mesh) {
      ModelFactory.updateTime(this.mesh, currentTime);
    }
    
    // Update turret rotation to face target (relative to ship rotation)
    if (this.turretMesh) {
      const relativeAngle = this.weaponTargetAngle - this.rotation;
      this.turretMesh.rotation.y = relativeAngle;
    }
    
    // Update damage flash
    this.updateFlash();
  }

  // Movement methods
  accelerate(deltaTime: number): void {
    const forward = this.getForward();
    const acceleration = this.getSpeed() * 2;
    this.velocity.add(forward.multiplyScalar(acceleration * deltaTime));
    
    // Clamp velocity
    const maxSpeed = this.getSpeed();
    if (this.velocity.length() > maxSpeed) {
      this.velocity.setLength(maxSpeed);
    }
  }

  decelerate(deltaTime: number): void {
    const backward = this.getForward().negate();
    const acceleration = this.getSpeed();
    this.velocity.add(backward.multiplyScalar(acceleration * deltaTime));
  }

  turnLeft(_deltaTime: number): void {
    this.turnInput = -1;
  }

  turnRight(_deltaTime: number): void {
    this.turnInput = 1;
  }

  setTargetRotation(_angle: number): void {
    // No longer used - turning is now direct via turnLeft/turnRight
    // AI uses turnLeft/turnRight to steer, this is kept for API compatibility
  }

  // Get current speed with all modifiers
  getSpeed(): number {
    let speed = this.baseSpeed * this.engine.speedMultiplier;
    
    for (const modifier of this.speedModifiers.values()) {
      speed *= modifier.multiplier;
    }
    
    return speed;
  }

  getTurnSpeed(): number {
    return this.baseTurnSpeed * this.engine.turnSpeedMultiplier;
  }

  // Speed modifier system
  addSpeedModifier(key: string, multiplier: number, duration: number): void {
    this.speedModifiers.set(key, {
      multiplier,
      expiresAt: performance.now() / 1000 + duration,
    });
  }

  removeSpeedModifier(key: string): void {
    this.speedModifiers.delete(key);
  }

  // Combat methods
  fire(targetX: number, targetY: number, targetZ: number): void {
    this.weapon.fire(this, targetX, targetY, targetZ);
  }

  takeDamage(amount: number, source?: string): void {
    const currentTime = performance.now() / 1000;
    
    // Check invulnerability
    if (currentTime < this.invulnerableUntil) return;
    
    // Apply hull damage reduction
    const reducedDamage = this.hull.onDamage(this, amount, source);
    
    this.health = Math.max(0, this.health - reducedDamage);
    this.lastDamageTime = currentTime;
    
    // Flash red to indicate damage
    this.flash();
    
    gameEvents.emit('ship:damaged', {
      entityId: this.id,
      damage: reducedDamage,
      source,
    });
    
    if (this.health <= 0) {
      this.die();
    }
  }

  heal(amount: number): void {
    const oldHealth = this.health;
    this.health = Math.min(this.maxHealth, this.health + amount);
    
    if (this.health > oldHealth) {
      gameEvents.emit('ship:heal', {
        entityId: this.id,
        amount: this.health - oldHealth,
      });
    }
  }

  applyBurn(damage: number, duration: number, sourceId: string): void {
    // Don't stack burn from same source
    const existingBurn = this.burnEffects.find((b) => b.sourceId === sourceId);
    if (existingBurn) {
      existingBurn.duration = Math.max(existingBurn.duration, duration);
      existingBurn.startTime = performance.now() / 1000;
      return;
    }
    
    this.burnEffects.push({
      damage,
      duration,
      startTime: performance.now() / 1000,
      sourceId,
    });
  }

  private updateBurnEffects(deltaTime: number): void {
    const currentTime = performance.now() / 1000;
    
    for (let i = this.burnEffects.length - 1; i >= 0; i--) {
      const burn = this.burnEffects[i];
      const elapsed = currentTime - burn.startTime;
      
      if (elapsed >= burn.duration) {
        this.burnEffects.splice(i, 1);
      } else {
        // Apply burn damage
        this.health -= burn.damage * deltaTime;
        if (this.health <= 0) {
          this.die();
        }
      }
    }
  }

  private die(): void {
    this.lives--;
    
    if (this.lives <= 0) {
      // Permanently destroyed
      this.isDestroyed = true;
      gameEvents.emit('ship:destroyed', {
        entityId: this.id,
        isPlayer: this.isPlayer,
        finalDeath: true,
      });
    } else {
      // Respawn at harbor
      this.isRespawning = true;
      gameEvents.emit('ship:died', {
        entityId: this.id,
        isPlayer: this.isPlayer,
        livesRemaining: this.lives,
        harborId: this.harborId,
      });
    }
  }

  /**
   * Respawn the ship at a given position
   */
  respawn(x: number, z: number): void {
    this.position.x = x;
    this.position.z = z;
    this.position.y = 0;
    this.health = this.maxHealth;
    this.isRespawning = false;
    this.burnEffects = [];
    this.velocity.set(0, 0, 0);
    
    // Brief invulnerability after respawn
    this.setInvulnerable(3);
    
    // Update mesh position
    if (this.mesh) {
      this.mesh.position.copy(this.position);
      this.mesh.visible = true;
    }
    
    gameEvents.emit('ship:respawned', {
      entityId: this.id,
      isPlayer: this.isPlayer,
      livesRemaining: this.lives,
    });
  }

  /**
   * Set the harbor ID for this ship
   */
  setHarbor(harborId: string): void {
    this.harborId = harborId;
  }

  setInvulnerable(duration: number): void {
    this.invulnerableUntil = performance.now() / 1000 + duration;
  }

  // Ability system
  useAbility(slot: 'shift' | 'space'): boolean {
    const ability = this.abilitySlots[slot];
    if (!ability) return false;
    
    const currentTime = performance.now() / 1000;
    const cooldownEnd = this.abilityCooldowns.get(ability.id);
    
    if (cooldownEnd && currentTime < cooldownEnd) {
      return false; // Still on cooldown
    }
    
    // Activate ability
    ability.activate(this);
    this.abilityCooldowns.set(ability.id, currentTime + ability.cooldown);
    
    gameEvents.emit('ability:used', {
      abilityId: ability.id,
      slot,
    });
    
    return true;
  }

  assignAbility(ability: ActiveAbility, slot: 'shift' | 'space'): void {
    this.abilitySlots[slot] = ability;
  }

  getAbilityCooldownRemaining(slot: 'shift' | 'space'): number {
    const ability = this.abilitySlots[slot];
    if (!ability) return 0;
    
    const currentTime = performance.now() / 1000;
    const cooldownEnd = this.abilityCooldowns.get(ability.id) || 0;
    
    return Math.max(0, cooldownEnd - currentTime);
  }

  // Equipment management
  equipWeapon(weapon: Weapon): Weapon {
    const old = this.weapon;
    old.onUnequip(this);
    this.weapon = weapon;
    weapon.onEquip(this);
    this.updateAbilitiesFromEquipment();
    
    // Update weapon visual
    this.updateWeaponVisual(weapon.id);
    
    return old;
  }

  private updateWeaponVisual(weaponId: string): void {
    if (!this.mesh) return;
    
    // Find the weapon mount in the turret
    let weaponMount: THREE.Object3D | undefined;
    this.mesh.traverse((child) => {
      if (child.name === 'weaponMount') {
        weaponMount = child;
      }
    });
    
    if (!weaponMount) return;
    
    // Remove old weapon visual
    const oldVisual = weaponMount.children.find((c: THREE.Object3D) => c.name === 'weaponVisual');
    if (oldVisual) {
      weaponMount.remove(oldVisual);
    }
    
    // Create new weapon visual based on weapon type
    let newVisual: THREE.Group;
    switch (weaponId) {
      case 'shotgun':
        newVisual = AssetLoader.createShotgunVisual();
        break;
      case 'flamethrower':
        newVisual = AssetLoader.createFlamethrowerVisual();
        break;
      case 'basic_cannon':
      case 'long_cannon':
      case 'machine_gun':
      default:
        // Use default cannon visual (already created in turret)
        newVisual = this.createDefaultCannonVisual();
        break;
    }
    
    newVisual.name = 'weaponVisual';
    weaponMount.add(newVisual);
  }

  private createDefaultCannonVisual(): THREE.Group {
    const group = new THREE.Group();
    
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2c2c2c,
      metalness: 0.8,
      roughness: 0.2
    });
    
    // Cannon barrel
    const barrelGeometry = new THREE.CylinderGeometry(0.5, 0.7, 4, 12);
    const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.8, 2);
    barrel.castShadow = true;
    group.add(barrel);
    
    // Muzzle
    const muzzleGeometry = new THREE.CylinderGeometry(0.6, 0.5, 0.4, 12);
    const muzzle = new THREE.Mesh(muzzleGeometry, barrelMaterial);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.8, 4.2);
    muzzle.castShadow = true;
    group.add(muzzle);
    
    // Gold ring
    const ringGeometry = new THREE.TorusGeometry(0.6, 0.08, 8, 16);
    const ringMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xb8860b,
      metalness: 0.9,
      roughness: 0.1
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0, 0.8, 1);
    group.add(ring);
    
    return group;
  }

  equipHull(hull: Hull): Hull {
    const old = this.hull;
    old.onUnequip(this);
    this.hull = hull;
    hull.onEquip(this);
    
    // Recalculate max health
    this.maxHealth = SHIP_BASE_HEALTH + hull.maxHealthBonus;
    this.health = Math.min(this.health, this.maxHealth);
    
    this.updateAbilitiesFromEquipment();
    return old;
  }

  equipEngine(engine: Engine): Engine {
    const old = this.engine;
    old.onUnequip(this);
    this.engine = engine;
    engine.onEquip(this);
    this.updateAbilitiesFromEquipment();
    return old;
  }

  equipExtra(equipment: Equipment): Equipment | null {
    const old = this.extraEquipment;
    if (old) old.onUnequip(this);
    this.extraEquipment = equipment;
    equipment.onEquip(this);
    this.updateAbilitiesFromEquipment();
    return old;
  }

  private updateAbilitiesFromEquipment(): void {
    // Collect all active abilities from equipment
    const abilities: ActiveAbility[] = [];
    
    if (this.weapon.activeAbility) abilities.push(this.weapon.activeAbility);
    if (this.hull.activeAbility) abilities.push(this.hull.activeAbility);
    if (this.engine.activeAbility) abilities.push(this.engine.activeAbility);
    if (this.extraEquipment?.activeAbility) abilities.push(this.extraEquipment.activeAbility);
    
    // Auto-assign first two abilities if slots are empty
    if (abilities.length > 0 && !this.abilitySlots.shift) {
      this.abilitySlots.shift = abilities[0];
    }
    if (abilities.length > 1 && !this.abilitySlots.space) {
      this.abilitySlots.space = abilities[1];
    }
  }

  // Get all available abilities from equipment
  getAvailableAbilities(): ActiveAbility[] {
    const abilities: ActiveAbility[] = [];
    
    if (this.weapon.activeAbility) abilities.push(this.weapon.activeAbility);
    if (this.hull.activeAbility) abilities.push(this.hull.activeAbility);
    if (this.engine.activeAbility) abilities.push(this.engine.activeAbility);
    if (this.extraEquipment?.activeAbility) abilities.push(this.extraEquipment.activeAbility);
    
    return abilities;
  }

  // Health percentage for UI
  getHealthPercent(): number {
    return clamp((this.health / this.maxHealth) * 100, 0, 100);
  }

  // Set target angle for weapon to face
  setWeaponTargetAngle(targetX: number, targetZ: number): void {
    const dx = targetX - this.position.x;
    const dz = targetZ - this.position.z;
    this.weaponTargetAngle = Math.atan2(dx, dz);
  }
  
  // Get the angle the weapon is pointing (relative to world)
  getWeaponAngle(): number {
    return this.weaponTargetAngle;
  }

  // Collision handling - physics system handles velocity, this is just for events/effects
  onCollision(_other: Entity): void {
    // Collision response (velocity changes) are handled by PhysicsSystem
    // This method is for triggering effects, sounds, etc.
    // Damage is also handled by PhysicsSystem based on impact velocity
  }
  
  // Apply an external force to the ship (used by whirlpools, knockbacks, etc.)
  applyForce(forceX: number, forceZ: number): void {
    this.velocity.x += forceX;
    this.velocity.z += forceZ;
  }
}

