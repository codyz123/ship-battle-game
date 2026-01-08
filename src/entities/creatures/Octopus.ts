import * as THREE from 'three';
import { Creature, CreatureConfig } from './Creature';
import { Ship } from '../Ship';
import { gameEvents } from '../../core/EventBus';

export class Octopus extends Creature {
  private isPopped: boolean = false; // Whether octopus has popped up to attack
  private swimDirection: number = Math.random() * Math.PI * 2;
  private swimChangeTimer: number = 0;
  private rockCooldown: number = 2.0; // Time between rock shots
  private lastRockTime: number = 0;
  private popUpProgress: number = 0; // 0 = submerged, 1 = fully popped up
  private animationTime: number = 0;
  
  // Visual state
  private baseY: number = -8; // Half submerged position
  private poppedY: number = 2; // Popped up position

  constructor(config: Partial<CreatureConfig> = {}) {
    super({
      ...config,
      health: config.health || 80,
      damage: config.damage || 12,
      speed: config.speed || 25,
      aggroRange: config.aggroRange || 150,
      attackRange: config.attackRange || 120,
      lootValue: config.lootValue || 80,
    });
    
    this.collisionRadius = 8;
    this.attackCooldown = this.rockCooldown;
    this.addTag('octopus');
  }

  init(): void {
    this.mesh = this.createOctopusMesh();
    this.mesh.position.copy(this.position);
    this.mesh.position.y = this.baseY;
  }

  private createOctopusMesh(): THREE.Group {
    const octopus = new THREE.Group();
    const scale = 3; // Make it pretty big

    // Main body - bulbous head (purple)
    const headGeometry = new THREE.SphereGeometry(4 * scale, 32, 32);
    headGeometry.scale(1, 1.2, 1);
    const headMaterial = new THREE.MeshStandardMaterial({
      color: 0x6b2d8b, // Deep purple
      roughness: 0.7,
      metalness: 0.1,
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 4 * scale;
    head.castShadow = true;
    octopus.add(head);

    // Mantle bumps
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const bumpGeometry = new THREE.SphereGeometry(0.8 * scale, 16, 16);
      const bumpMaterial = new THREE.MeshStandardMaterial({
        color: 0x7b3d9b, // Lighter purple
        roughness: 0.6,
      });
      const bump = new THREE.Mesh(bumpGeometry, bumpMaterial);
      bump.position.set(
        Math.sin(angle) * 3 * scale,
        6 * scale + Math.cos(angle * 2) * 0.5 * scale,
        Math.cos(angle) * 3 * scale
      );
      bump.scale.set(1, 0.7, 1);
      octopus.add(bump);
    }

    // Eyes - large and expressive
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      
      // Eye socket
      const socketGeometry = new THREE.SphereGeometry(1.2 * scale, 24, 24);
      const socketMaterial = new THREE.MeshStandardMaterial({
        color: 0x8b4dab,
        roughness: 0.5,
      });
      const socket = new THREE.Mesh(socketGeometry, socketMaterial);
      eyeGroup.add(socket);
      
      // White of eye
      const whiteGeometry = new THREE.SphereGeometry(0.9 * scale, 24, 24);
      const whiteMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffee,
        roughness: 0.3,
      });
      const white = new THREE.Mesh(whiteGeometry, whiteMaterial);
      white.position.z = 0.4 * scale;
      eyeGroup.add(white);
      
      // Iris - angry yellow/orange
      const irisGeometry = new THREE.SphereGeometry(0.6 * scale, 20, 20);
      const irisMaterial = new THREE.MeshStandardMaterial({
        color: 0xff8800,
        emissive: 0xff4400,
        emissiveIntensity: 0.3,
        roughness: 0.4,
      });
      const iris = new THREE.Mesh(irisGeometry, irisMaterial);
      iris.position.z = 0.7 * scale;
      eyeGroup.add(iris);
      
      // Pupil (horizontal slit like real octopus)
      const pupilGeometry = new THREE.SphereGeometry(0.35 * scale, 16, 16);
      pupilGeometry.scale(0.3, 1, 0.5);
      const pupilMaterial = new THREE.MeshStandardMaterial({
        color: 0x000000,
        roughness: 0.9,
      });
      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.z = 0.9 * scale;
      eyeGroup.add(pupil);
      
      eyeGroup.position.set(side * 2.5 * scale, 5 * scale, 2.5 * scale);
      eyeGroup.rotation.y = side * 0.3;
      eyeGroup.name = `eye_${side > 0 ? 'right' : 'left'}`;
      octopus.add(eyeGroup);
    }

    // Mouth - for shooting rocks
    const mouthGeometry = new THREE.RingGeometry(0.5 * scale, 1.2 * scale, 16);
    const mouthMaterial = new THREE.MeshStandardMaterial({
      color: 0x2a0a3b,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const mouth = new THREE.Mesh(mouthGeometry, mouthMaterial);
    mouth.position.set(0, 2 * scale, 3.5 * scale);
    mouth.rotation.x = -Math.PI / 6;
    mouth.name = 'mouth';
    octopus.add(mouth);

    // Tentacles (8 of them, hanging down)
    for (let i = 0; i < 8; i++) {
      const tentacle = this.createTentacle(i, scale);
      tentacle.name = `tentacle_${i}`;
      tentacle.userData.phaseOffset = Math.random() * Math.PI * 2;
      octopus.add(tentacle);
    }

    return octopus;
  }

  private createTentacle(index: number, scale: number): THREE.Group {
    const tentacleGroup = new THREE.Group();
    const angle = (index / 8) * Math.PI * 2;
    const radius = 2.5 * scale;
    
    // Create segmented tentacle
    const segments = 8;
    const segmentLength = 2 * scale;
    let currentY = 0;
    
    for (let s = 0; s < segments; s++) {
      const taper = 1 - (s / segments) * 0.7; // Taper toward tip
      const segGeometry = new THREE.CylinderGeometry(
        0.6 * scale * taper,
        0.6 * scale * (1 - ((s + 1) / segments) * 0.7),
        segmentLength,
        8
      );
      const segMaterial = new THREE.MeshStandardMaterial({
        color: s % 2 === 0 ? 0x6b2d8b : 0x5a1d7b,
        roughness: 0.7,
      });
      const segment = new THREE.Mesh(segGeometry, segMaterial);
      segment.position.y = currentY - segmentLength / 2;
      segment.name = `segment_${s}`;
      tentacleGroup.add(segment);
      
      // Suckers on underside
      if (s < segments - 1) {
        const suckerGeometry = new THREE.SphereGeometry(0.25 * scale * taper, 8, 8);
        const suckerMaterial = new THREE.MeshStandardMaterial({
          color: 0xdda0dd,
          roughness: 0.5,
        });
        const sucker = new THREE.Mesh(suckerGeometry, suckerMaterial);
        sucker.position.set(0, currentY - segmentLength * 0.3, 0.5 * scale * taper);
        sucker.scale.y = 0.5;
        tentacleGroup.add(sucker);
      }
      
      currentY -= segmentLength;
    }
    
    tentacleGroup.position.set(
      Math.cos(angle) * radius,
      0,
      Math.sin(angle) * radius
    );
    
    return tentacleGroup;
  }

  update(deltaTime: number): void {
    super.update(deltaTime);
    this.animationTime += deltaTime;
    
    // Animate pop-up transition
    if (this.isPopped && this.popUpProgress < 1) {
      this.popUpProgress = Math.min(1, this.popUpProgress + deltaTime * 2);
    } else if (!this.isPopped && this.popUpProgress > 0) {
      this.popUpProgress = Math.max(0, this.popUpProgress - deltaTime * 1.5);
    }
    
    // Update Y position based on pop state
    if (this.mesh) {
      const targetY = this.baseY + (this.poppedY - this.baseY) * this.popUpProgress;
      this.mesh.position.y = targetY;
      
      // Animate tentacles
      this.animateTentacles();
      
      // Bob in water when swimming
      if (!this.isPopped) {
        this.mesh.position.y += Math.sin(this.animationTime * 2) * 0.5;
      }
    }
  }

  private animateTentacles(): void {
    if (!this.mesh) return;
    
    this.mesh.children.forEach((child) => {
      if (child.name.startsWith('tentacle_')) {
        const phaseOffset = child.userData.phaseOffset || 0;
        
        // Flowing wiggle motion
        const swayX = Math.sin(this.animationTime * 1.5 + phaseOffset) * 0.2;
        const swayZ = Math.cos(this.animationTime * 1.2 + phaseOffset * 1.3) * 0.2;
        
        child.rotation.x = swayX;
        child.rotation.z = swayZ;
        
        // Animate individual segments for more organic look
        child.children.forEach((segment, idx) => {
          if (segment.name.startsWith('segment_')) {
            const segPhase = phaseOffset + idx * 0.3;
            segment.rotation.x = Math.sin(this.animationTime * 1.8 + segPhase) * 0.15 * (idx + 1) * 0.1;
            segment.rotation.z = Math.cos(this.animationTime * 1.4 + segPhase) * 0.1 * (idx + 1) * 0.1;
          }
        });
      }
    });
  }

  idleBehavior(deltaTime: number): void {
    // Swim around half-submerged
    this.isPopped = false;
    
    // If we hit an island recently, turn away from it
    if (this.hasRecentCollision()) {
      // Calculate angle to turn away from the collision
      const awayAngle = Math.atan2(this.lastCollisionNormalZ, this.lastCollisionNormalX);
      
      // Smoothly turn toward the "away" direction
      let angleDiff = awayAngle - this.swimDirection;
      
      // Normalize to -PI to PI
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      
      // Turn quickly when avoiding obstacle
      const turnSpeed = 3.0 * deltaTime;
      if (Math.abs(angleDiff) > turnSpeed) {
        this.swimDirection += Math.sign(angleDiff) * turnSpeed;
      } else {
        this.swimDirection = awayAngle;
      }
      
      // Reset the timer so we don't randomly change direction right after avoiding
      this.swimChangeTimer = 0;
    } else {
      // Normal behavior: Change direction periodically
      this.swimChangeTimer += deltaTime;
      if (this.swimChangeTimer > 3 + Math.random() * 2) {
        this.swimDirection += (Math.random() - 0.5) * Math.PI;
        this.swimChangeTimer = 0;
      }
    }
    
    // Move in swim direction
    const moveSpeed = this.speed * deltaTime;
    this.position.x += Math.cos(this.swimDirection) * moveSpeed;
    this.position.z += Math.sin(this.swimDirection) * moveSpeed;
    
    // Face swim direction
    this.rotation = this.swimDirection;
    
    // Update mesh position
    if (this.mesh) {
      this.mesh.position.x = this.position.x;
      this.mesh.position.z = this.position.z;
      this.mesh.rotation.y = -this.rotation + Math.PI / 2;
    }
  }

  alertBehavior(_deltaTime: number): void {
    // Pop up when alerted
    this.isPopped = true;
    
    // Face the target
    if (this.target) {
      this.rotation = this.angleTo(this.target);
      if (this.mesh) {
        this.mesh.rotation.y = -this.rotation + Math.PI / 2;
      }
    }
    
    // Transition to attack after popping up
    if (this.popUpProgress >= 0.8) {
      this.state = 'attacking';
      this.stateTimer = 0;
    }
  }

  attackBehavior(_deltaTime: number): void {
    if (!this.target) {
      this.state = 'idle';
      return;
    }

    const currentTime = performance.now() / 1000;
    const dist = this.distanceTo(this.target);

    // Stay popped up
    this.isPopped = true;
    
    // Stop moving and face the target
    this.rotation = this.angleTo(this.target);
    if (this.mesh) {
      this.mesh.rotation.y = -this.rotation + Math.PI / 2;
      this.mesh.position.x = this.position.x;
      this.mesh.position.z = this.position.z;
    }

    // Shoot rocks periodically
    if (currentTime - this.lastRockTime > this.rockCooldown) {
      this.shootRock();
      this.lastRockTime = currentTime;
    }

    // Lose interest if target is too far
    if (dist > this.aggroRange * 1.5) {
      this.target = null;
      this.state = 'idle';
    }
  }

  private shootRock(): void {
    if (!this.target || !this.mesh) return;
    
    // Get mouth position in world space
    const mouthOffset = new THREE.Vector3(0, this.poppedY + 6, 10);
    mouthOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.rotation + Math.PI / 2);
    
    const spawnX = this.position.x + mouthOffset.x;
    const spawnZ = this.position.z + mouthOffset.z;
    const spawnY = mouthOffset.y;
    
    // Emit rock projectile event
    gameEvents.emit('creature:projectile', {
      type: 'rock',
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      targetX: this.target.position.x,
      targetZ: this.target.position.z,
      damage: this.damage,
      speed: 160,
      owner: this,
    });
  }

  checkAggro(ship: Ship): boolean {
    if (this.target) return false;
    
    const dist = this.distanceTo(ship);
    if (dist <= this.aggroRange) {
      this.setTarget(ship);
      return true;
    }
    
    return false;
  }

  fleeBehavior(_deltaTime: number): void {
    // Octopi don't flee - they submerge
    this.state = 'idle';
  }
}
