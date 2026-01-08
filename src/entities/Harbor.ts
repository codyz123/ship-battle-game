import * as THREE from 'three';
import { Entity, EntityConfig } from '../core/Entity';

export interface HarborConfig extends EntityConfig {
  ownerId: string;
  ownerColor: number;
  exclusionRadius?: number;
}

export class Harbor extends Entity {
  public ownerId: string;
  public ownerColor: number;
  public exclusionRadius: number;
  
  private ringMesh: THREE.Mesh | null = null;
  private dockMesh: THREE.Group | null = null;
  private pulseTime: number = 0;

  constructor(config: HarborConfig) {
    super(config);
    this.ownerId = config.ownerId;
    this.ownerColor = config.ownerColor;
    this.exclusionRadius = config.exclusionRadius || 150;
    this.collisionRadius = 20; // The dock itself
    this.addTag('harbor');
  }

  init(): void {
    this.mesh = new THREE.Group();
    
    // Create the exclusion zone ring (visible boundary)
    this.createExclusionRing();
    
    // Create the dock structure
    this.createDock();
    
    this.mesh.position.copy(this.position);
  }

  private createExclusionRing(): void {
    // Outer ring - glowing boundary
    const ringGeometry = new THREE.RingGeometry(
      this.exclusionRadius - 3,
      this.exclusionRadius,
      64
    );
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: this.ownerColor,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.Mesh(ringGeometry, ringMaterial);
    this.ringMesh.rotation.x = -Math.PI / 2; // Lay flat on water
    this.ringMesh.position.y = 0.5;
    this.mesh!.add(this.ringMesh);

    // Inner decorative rings
    for (let i = 1; i <= 3; i++) {
      const innerRadius = this.exclusionRadius * (0.3 + i * 0.2);
      const innerRingGeometry = new THREE.RingGeometry(
        innerRadius - 1,
        innerRadius,
        48
      );
      const innerRingMaterial = new THREE.MeshBasicMaterial({
        color: this.ownerColor,
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
      });
      const innerRing = new THREE.Mesh(innerRingGeometry, innerRingMaterial);
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.y = 0.3;
      this.mesh!.add(innerRing);
    }
  }

  private createDock(): void {
    this.dockMesh = new THREE.Group();

    // Main dock platform
    const platformGeometry = new THREE.CylinderGeometry(18, 20, 3, 12);
    const platformMaterial = new THREE.MeshStandardMaterial({
      color: 0x8b7355,
      roughness: 0.9,
    });
    const platform = new THREE.Mesh(platformGeometry, platformMaterial);
    platform.position.y = 1;
    platform.castShadow = true;
    platform.receiveShadow = true;
    this.dockMesh.add(platform);

    // Dock planks on top
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const plankGeometry = new THREE.BoxGeometry(35, 0.3, 3);
      const plankMaterial = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0x7a6345 : 0x8b7355,
        roughness: 0.9,
      });
      const plank = new THREE.Mesh(plankGeometry, plankMaterial);
      plank.position.y = 2.7;
      plank.rotation.y = angle;
      this.dockMesh.add(plank);
    }

    // Mooring posts
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const postGeometry = new THREE.CylinderGeometry(1, 1.2, 6, 8);
      const postMaterial = new THREE.MeshStandardMaterial({
        color: 0x5c4033,
        roughness: 0.8,
      });
      const post = new THREE.Mesh(postGeometry, postMaterial);
      post.position.set(
        Math.cos(angle) * 16,
        4,
        Math.sin(angle) * 16
      );
      post.castShadow = true;
      this.dockMesh.add(post);

      // Rope ring on post
      const ropeGeometry = new THREE.TorusGeometry(1.3, 0.2, 8, 16);
      const ropeMaterial = new THREE.MeshStandardMaterial({
        color: 0x8b7355,
        roughness: 1.0,
      });
      const rope = new THREE.Mesh(ropeGeometry, ropeMaterial);
      rope.position.set(
        Math.cos(angle) * 16,
        5.5,
        Math.sin(angle) * 16
      );
      rope.rotation.x = Math.PI / 2;
      this.dockMesh.add(rope);
    }

    // Central beacon/flag
    const beaconPostGeometry = new THREE.CylinderGeometry(0.8, 1, 15, 8);
    const beaconPostMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a3020,
      roughness: 0.8,
    });
    const beaconPost = new THREE.Mesh(beaconPostGeometry, beaconPostMaterial);
    beaconPost.position.y = 10;
    beaconPost.castShadow = true;
    this.dockMesh.add(beaconPost);

    // Flag in owner's color
    const flagGeometry = new THREE.PlaneGeometry(8, 5);
    const flagMaterial = new THREE.MeshBasicMaterial({
      color: this.ownerColor,
      side: THREE.DoubleSide,
    });
    const flag = new THREE.Mesh(flagGeometry, flagMaterial);
    flag.position.set(4, 15, 0);
    this.dockMesh.add(flag);

    // Glowing beacon light
    const beaconLightGeometry = new THREE.SphereGeometry(1.5, 16, 16);
    const beaconLightMaterial = new THREE.MeshBasicMaterial({
      color: this.ownerColor,
      transparent: true,
      opacity: 0.8,
    });
    const beaconLight = new THREE.Mesh(beaconLightGeometry, beaconLightMaterial);
    beaconLight.position.y = 18;
    beaconLight.name = 'beaconLight';
    this.dockMesh.add(beaconLight);

    // Outer glow
    const glowGeometry = new THREE.SphereGeometry(3, 16, 16);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: this.ownerColor,
      transparent: true,
      opacity: 0.3,
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    glow.position.y = 18;
    glow.name = 'beaconGlow';
    this.dockMesh.add(glow);

    this.mesh!.add(this.dockMesh);
  }

  update(deltaTime: number): void {
    this.pulseTime += deltaTime;

    // Animate the exclusion ring (gentle pulse)
    if (this.ringMesh) {
      const pulse = 0.3 + Math.sin(this.pulseTime * 2) * 0.1;
      (this.ringMesh.material as THREE.MeshBasicMaterial).opacity = pulse;
    }

    // Animate beacon light
    if (this.dockMesh) {
      const beaconLight = this.dockMesh.getObjectByName('beaconLight') as THREE.Mesh | undefined;
      const beaconGlow = this.dockMesh.getObjectByName('beaconGlow') as THREE.Mesh | undefined;
      if (beaconLight && beaconGlow && beaconLight.material && beaconGlow.material) {
        const glowPulse = 0.7 + Math.sin(this.pulseTime * 3) * 0.3;
        (beaconLight.material as THREE.MeshBasicMaterial).opacity = glowPulse;
        (beaconGlow.material as THREE.MeshBasicMaterial).opacity = glowPulse * 0.4;
        beaconGlow.scale.setScalar(1 + Math.sin(this.pulseTime * 3) * 0.2);
      }

      // Gentle wave motion for flag
      this.dockMesh.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry instanceof THREE.PlaneGeometry) {
          child.rotation.y = Math.sin(this.pulseTime * 2) * 0.2;
        }
      });
    }
  }

  /**
   * Check if a ship is allowed in the exclusion zone
   */
  canEnter(shipId: string): boolean {
    return shipId === this.ownerId;
  }

  /**
   * Check if a position is within the exclusion zone
   */
  isInExclusionZone(x: number, z: number): boolean {
    const dx = x - this.position.x;
    const dz = z - this.position.z;
    return Math.sqrt(dx * dx + dz * dz) <= this.exclusionRadius;
  }

  /**
   * Get spawn position for respawning ship
   */
  getSpawnPosition(): { x: number; y: number; z: number } {
    // Spawn slightly in front of the dock
    const offset = 30;
    return {
      x: this.position.x + offset,
      y: 0,
      z: this.position.z,
    };
  }
}

