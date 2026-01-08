import * as THREE from 'three';
import { Entity, EntityConfig } from '../core/Entity';
import { gameEvents } from '../core/EventBus';

export type ProjectileType = 'cannonball' | 'pellet' | 'bullet' | 'flame' | 'shrapnel' | 'rock';

export interface ProjectileConfig extends EntityConfig {
  ownerId: string;
  damage: number;
  speed: number;
  range: number;
  targetX?: number;  // Target position to aim at
  targetY?: number;  // Target height (0 for water, higher for islands/ships)
  targetZ?: number;
  type?: ProjectileType;
  scale?: number;
  burnDamage?: number;
  burnDuration?: number;
}

// Physics constants for ballistic trajectory
const GRAVITY = 80; // Gravity acceleration
const LAUNCH_HEIGHT = 6; // Height projectiles launch from (cannon mount height)

export class Projectile extends Entity {
  public ownerId: string;
  public damage: number;
  public speed: number;
  public maxRange: number;
  public distanceTraveled: number = 0;
  public projectileType: ProjectileType;
  public scale: number;
  public burnDamage: number;
  public burnDuration: number;

  private direction: THREE.Vector3;
  private velocityY: number = 0;
  private horizontalSpeed: number = 0;
  private hasHitWater: boolean = false;
  private targetDistance: number = 0;
  private spawnPosition: THREE.Vector3;

  constructor(config: ProjectileConfig) {
    super(config);
    this.ownerId = config.ownerId;
    this.damage = config.damage;
    this.speed = config.speed;
    this.maxRange = config.range;
    this.projectileType = config.type || 'cannonball';
    this.scale = config.scale || 1;
    this.burnDamage = config.burnDamage || 0;
    this.burnDuration = config.burnDuration || 0;
    
    this.collisionRadius = 0.5 * this.scale;
    this.addTag('projectile');
    
    // Get target height (default to water level y=0)
    const targetY = config.targetY ?? 0;
    
    // Calculate direction and distance from target position if provided
    if (config.targetX !== undefined && config.targetZ !== undefined) {
      const dx = config.targetX - this.position.x;
      const dz = config.targetZ - this.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      this.targetDistance = Math.min(dist, this.maxRange);
      
      // Calculate direction toward target
      if (dist > 0.001) {
        this.direction = new THREE.Vector3(dx / dist, 0, dz / dist);
      } else {
        // Fallback to rotation-based direction if target is at same position
        this.direction = new THREE.Vector3(
          Math.sin(this.rotation),
          0,
          Math.cos(this.rotation)
        );
      }
    } else {
      // No target specified, use rotation-based direction
      this.direction = new THREE.Vector3(
        Math.sin(this.rotation),
        0,
        Math.cos(this.rotation)
      );
      this.targetDistance = this.maxRange;
    }
    
    // Ensure minimum target distance to avoid division issues
    const minDistance = 1;
    this.targetDistance = Math.max(this.targetDistance, minDistance);
    
    // Calculate ballistic trajectory to hit target at (targetX, targetY, targetZ)
    this.horizontalSpeed = this.speed;
    
    // Time to reach target at horizontal speed
    const timeOfFlight = this.targetDistance / this.horizontalSpeed;
    
    // Calculate initial vertical velocity to land at targetY after timeOfFlight
    // Using: y = y0 + vy*t - 0.5*g*t²
    // At landing (y=targetY): targetY = LAUNCH_HEIGHT + vy*t - 0.5*g*t²
    // Solving for vy: vy = (targetY - LAUNCH_HEIGHT + 0.5*g*t²) / t
    const heightDiff = targetY - LAUNCH_HEIGHT;
    this.velocityY = (heightDiff + 0.5 * GRAVITY * timeOfFlight * timeOfFlight) / timeOfFlight;
    
    // Save spawn position to ensure splash doesn't happen too close to cannon
    this.spawnPosition = this.position.clone();
  }

  init(): void {
    this.createMesh();
  }

  private createMesh(): void {
    switch (this.projectileType) {
      case 'cannonball':
        this.mesh = this.createHighVisibilityCannonball(0.8 * this.scale);
        break;
      case 'pellet':
        this.mesh = this.createHighVisibilityPellet(0.4 * this.scale);
        break;
      case 'bullet':
        this.mesh = this.createHighVisibilityBullet(0.5 * this.scale);
        break;
      case 'flame':
        this.mesh = this.createFlameMesh();
        break;
      case 'shrapnel':
        this.mesh = this.createShrapnelMesh();
        break;
      case 'rock':
        this.mesh = this.createRockMesh();
        break;
      default:
        this.mesh = this.createHighVisibilityCannonball(0.8 * this.scale);
    }
    
    this.mesh.position.copy(this.position);
  }

  private createHighVisibilityCannonball(size: number): THREE.Group {
    const group = new THREE.Group();
    
    // Core cannonball - black
    const coreGeometry = new THREE.SphereGeometry(size, 16, 16);
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    group.add(core);
    
    return group;
  }

  private createHighVisibilityPellet(size: number): THREE.Group {
    const group = new THREE.Group();
    
    // Black pellet
    const coreGeometry = new THREE.SphereGeometry(size, 12, 12);
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    group.add(core);
    
    return group;
  }

  private createHighVisibilityBullet(size: number): THREE.Group {
    const group = new THREE.Group();
    
    // Bright cyan bullet
    const coreGeometry = new THREE.SphereGeometry(size, 12, 12);
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    group.add(core);
    
    return group;
  }

  private createFlameMesh(): THREE.Group {
    const group = new THREE.Group();
    
    // Core flame - bright orange
    const coreGeometry = new THREE.SphereGeometry(0.6 * this.scale, 12, 12);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0xff4500,
      transparent: true,
      opacity: 0.9,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    group.add(core);
    
    // Outer flame glow - yellow
    const glowGeometry = new THREE.SphereGeometry(1.0 * this.scale, 12, 12);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffff00,
      transparent: true,
      opacity: 0.5,
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    group.add(glow);
    
    return group;
  }

  private createShrapnelMesh(): THREE.Group {
    const group = new THREE.Group();
    
    // Bright metallic shrapnel
    const coreGeometry = new THREE.TetrahedronGeometry(0.4 * this.scale);
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xccccff });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    group.add(core);
    
    return group;
  }

  private createRockMesh(): THREE.Group {
    const group = new THREE.Group();
    const size = 1.2 * this.scale;
    
    // Irregular rock shape using icosahedron with displaced vertices
    const rockGeometry = new THREE.IcosahedronGeometry(size, 1);
    
    // Displace vertices randomly for irregular rock shape
    const positions = rockGeometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);
      const displacement = 0.7 + Math.random() * 0.6; // 0.7 to 1.3
      positions.setXYZ(i, x * displacement, y * displacement, z * displacement);
    }
    rockGeometry.computeVertexNormals();
    
    const rockMaterial = new THREE.MeshStandardMaterial({
      color: 0x6b5b4f, // Brown-gray rock
      roughness: 0.9,
      metalness: 0.1,
    });
    const rock = new THREE.Mesh(rockGeometry, rockMaterial);
    
    // Add random rotation for variety
    rock.rotation.x = Math.random() * Math.PI;
    rock.rotation.y = Math.random() * Math.PI;
    rock.rotation.z = Math.random() * Math.PI;
    
    group.add(rock);
    
    return group;
  }

  update(deltaTime: number): void {
    if (this.hasHitWater) return;
    
    // Move in horizontal direction
    const moveDistance = this.horizontalSpeed * deltaTime;
    this.position.x += this.direction.x * moveDistance;
    this.position.z += this.direction.z * moveDistance;
    
    // Emit smoke trail particles (except for flames which have their own visual)
    // Emit every other frame for smoother performance
    if (this.projectileType !== 'flame' && Math.random() > 0.3) {
      gameEvents.emit('projectile:smoke', {
        x: this.position.x,
        y: this.position.y,
        z: this.position.z,
        scale: this.scale,
        type: this.projectileType
      });
    }
    
    // Apply ballistic trajectory with gravity for physical projectiles
    if (this.projectileType === 'cannonball' || 
        this.projectileType === 'pellet' || 
        this.projectileType === 'bullet' ||
        this.projectileType === 'shrapnel' ||
        this.projectileType === 'rock') {
      // Update vertical velocity with gravity
      this.velocityY -= GRAVITY * deltaTime;
      
      // Update vertical position
      this.position.y += this.velocityY * deltaTime;
      
      // Rotate mesh to follow trajectory
      if (this.mesh) {
        const angle = Math.atan2(this.velocityY, this.horizontalSpeed);
        this.mesh.rotation.x = -angle;
      }
      
      // Check if hit water (y <= 0)
      if (this.position.y <= 0 && !this.hasHitWater) {
        this.hasHitWater = true;
        this.position.y = 0;
        
        // Only emit splash if projectile has traveled far enough from cannon
        // This prevents splash appearing at the cannon tip when aiming very close
        const distFromSpawn = Math.sqrt(
          Math.pow(this.position.x - this.spawnPosition.x, 2) +
          Math.pow(this.position.z - this.spawnPosition.z, 2)
        );
        
        if (distFromSpawn > 10) { // Minimum distance for splash
          gameEvents.emit('projectile:splash', {
            x: this.position.x,
            z: this.position.z,
            intensity: this.scale
          });
        }
        
        this.destroy();
        return;
      }
    }
    
    // Flame particles shrink and fade (no gravity, travels in straight line)
    if (this.projectileType === 'flame' && this.mesh) {
      const progress = this.distanceTraveled / this.maxRange;
      const scale = (1 - progress) * this.scale;
      this.mesh.scale.setScalar(scale);
      
      // Fade all children
      this.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const material = child.material as THREE.MeshBasicMaterial;
          if (material.transparent) {
            material.opacity = (1 - progress) * 0.8;
          }
        }
      });
    }
    
    this.distanceTraveled += moveDistance;
    
    // Destroy if traveled max range (for non-ballistic projectiles like flames)
    if (this.projectileType === 'flame' && this.distanceTraveled >= this.maxRange) {
      this.destroy();
    }
  }

  // Check if this projectile can damage a target
  canDamage(targetId: string): boolean {
    return targetId !== this.ownerId;
  }
}

