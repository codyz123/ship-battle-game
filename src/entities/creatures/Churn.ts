import * as THREE from 'three';
import { BossCreature, BossConfig } from './BossCreature';
import { Tentacle } from './Tentacle';
import { Ship } from '../Ship';
import { gameEvents } from '../../core/EventBus';

export interface ChurnConfig extends Partial<BossConfig> {
  position: { x: number; y: number; z: number };
}

export class Churn extends BossCreature {
  // Whirlpool properties - 4x size
  public whirlpoolRadius: number = 800;
  public pullStrength: number = 300; // Extremely strong pull - very hard to escape
  public rotationalStrength: number = 150; // Strength of tangential/spinning force
  public killRadius: number = 45; // 3x scale
  
  // Animation time tracker
  private animationTime: number = 0;
  
  // Tentacle attack properties
  public tentacles: Tentacle[] = [];
  private tentacleAttackInterval: number = 2; // Attack more frequently
  private lastTentacleAttack: number = 0;
  private maxActiveTentacles: number = 6; // More tentacles for multiple targets
  
  // Multi-target support - Churn attacks all ships in range
  private activeTargets: Ship[] = [];
  
  // Visuals
  private whirlpoolMesh: THREE.Group | null = null;
  private whirlpoolRotation: number = 0;

  constructor(config: ChurnConfig) {
    super({
      ...config,
      bossName: 'Churn the Assimilator',
      health: 500,
      damage: 0, // Damage is dealt by tentacles
      speed: 0, // Churn doesn't move
      aggroRange: 900, // Slightly beyond whirlpool radius
      attackRange: 800, // Matches whirlpool radius
      lootValue: 1000,
      combatRange: 900, // Show boss UI when approaching
    });
    
    this.collisionRadius = this.killRadius;
  }

  init(): void {
    this.mesh = this.createChurnMesh();
    this.mesh.position.copy(this.position);
    
    // Scale Churn 3x larger
    this.mesh.scale.setScalar(3);
    
    // Create whirlpool visual (scaled separately to match 4x radius)
    this.whirlpoolMesh = this.createWhirlpoolMesh();
    this.mesh.add(this.whirlpoolMesh);
  }

  private createChurnMesh(): THREE.Group {
    const group = new THREE.Group();
    
    // Main jellyfish dome (bell) - positioned to be mostly submerged
    // Dome radius is 25, with 3x scale = 75 units
    // Position at y = -15 so roughly half is underwater
    const domeGeometry = new THREE.SphereGeometry(25, 32, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const domeMaterial = new THREE.MeshStandardMaterial({
      color: 0xff69b4, // Hot pink
      transparent: true,
      opacity: 0.6,
      emissive: 0xff1493,
      emissiveIntensity: 0.4,
      roughness: 0.2,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const dome = new THREE.Mesh(domeGeometry, domeMaterial);
    dome.position.y = -5; // Lowered to be partially submerged
    group.add(dome);
    
    // Inner glow core
    const coreGeometry = new THREE.SphereGeometry(15, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0xff69b4,
      transparent: true,
      opacity: 0.5,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    core.position.y = -5; // Match dome position
    group.add(core);
    
    // Pulsing center light
    const lightGeometry = new THREE.SphereGeometry(8, 16, 16);
    const lightMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8,
    });
    const light = new THREE.Mesh(lightGeometry, lightMaterial);
    light.position.y = 0; // Centered in dome
    light.name = 'pulsingLight';
    group.add(light);
    
    // Trailing tendrils hanging from the bell
    const tendrilCount = 12;
    for (let i = 0; i < tendrilCount; i++) {
      const tendril = this.createTendril(i, tendrilCount);
      tendril.name = `tendril_${i}`;
      tendril.userData.baseAngle = (i / tendrilCount) * Math.PI * 2;
      tendril.userData.phaseOffset = Math.random() * Math.PI * 2;
      group.add(tendril);
    }
    
    // Oral arms (thicker central tendrils)
    for (let i = 0; i < 4; i++) {
      const oralArm = this.createOralArm(i);
      oralArm.name = `oralArm_${i}`;
      oralArm.userData.baseAngle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      oralArm.userData.phaseOffset = Math.random() * Math.PI * 2;
      group.add(oralArm);
    }
    
    return group;
  }

  private createTendril(index: number, total: number): THREE.Mesh {
    const angle = (index / total) * Math.PI * 2;
    const radius = 20;
    const length = 30 + Math.random() * 20;
    
    // Create wavy tendril using tube geometry
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.sin(angle * 2) * 3, -length * 0.3, Math.cos(angle * 2) * 3),
      new THREE.Vector3(Math.sin(angle * 3) * 5, -length * 0.6, Math.cos(angle * 3) * 5),
      new THREE.Vector3(Math.sin(angle * 4) * 4, -length, Math.cos(angle * 4) * 4),
    ]);
    
    const geometry = new THREE.TubeGeometry(curve, 12, 1.5, 8, false);
    const material = new THREE.MeshStandardMaterial({
      color: 0xda70d6, // Orchid
      transparent: true,
      opacity: 0.7,
      emissive: 0xff69b4,
      emissiveIntensity: 0.2,
    });
    
    const tendril = new THREE.Mesh(geometry, material);
    tendril.position.set(
      Math.cos(angle) * radius,
      0,
      Math.sin(angle) * radius
    );
    
    return tendril;
  }

  private createOralArm(index: number): THREE.Group {
    const armGroup = new THREE.Group();
    const angle = (index / 4) * Math.PI * 2 + Math.PI / 4;
    const radius = 10;
    
    // Main arm
    const armGeometry = new THREE.CylinderGeometry(3, 1, 50, 8);
    const armMaterial = new THREE.MeshStandardMaterial({
      color: 0xff69b4,
      transparent: true,
      opacity: 0.75,
      emissive: 0xff1493,
      emissiveIntensity: 0.3,
    });
    const arm = new THREE.Mesh(armGeometry, armMaterial);
    arm.position.y = -25;
    armGroup.add(arm);
    
    // Frilly edges
    for (let i = 0; i < 8; i++) {
      const frillGeometry = new THREE.SphereGeometry(2, 8, 8);
      const frillMaterial = new THREE.MeshStandardMaterial({
        color: 0xffc0cb, // Light pink
        transparent: true,
        opacity: 0.6,
      });
      const frill = new THREE.Mesh(frillGeometry, frillMaterial);
      frill.position.set(
        Math.cos(i * Math.PI / 4) * 4,
        -10 - i * 5,
        Math.sin(i * Math.PI / 4) * 4
      );
      frill.scale.set(1, 0.5, 1);
      armGroup.add(frill);
    }
    
    armGroup.position.set(
      Math.cos(angle) * radius,
      0,
      Math.sin(angle) * radius
    );
    
    return armGroup;
  }

  private createWhirlpoolMesh(): THREE.Group {
    const group = new THREE.Group();
    
    // Since Churn is 3x scaled, we need to use localRadius = whirlpoolRadius / 3
    // to achieve the actual whirlpool radius after scaling
    const localRadius = this.whirlpoolRadius / 3;
    const funnelDepth = 40; // How deep the center of the funnel goes
    
    // Create a funnel-shaped whirlpool using custom geometry
    const segments = 64;
    const rings = 20;
    const funnelGeometry = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const indices: number[] = [];
    const colors: number[] = [];
    
    // Generate funnel vertices - slopes down toward center
    for (let r = 0; r <= rings; r++) {
      const ringFactor = r / rings; // 0 at center, 1 at edge
      const radius = 5 + ringFactor * (localRadius - 5);
      // Funnel shape: deeper at center, level at edge
      const depth = -funnelDepth * Math.pow(1 - ringFactor, 2); // Quadratic curve
      
      for (let s = 0; s <= segments; s++) {
        const angle = (s / segments) * Math.PI * 2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = depth;
        
        vertices.push(x, y, z);
        
        // Color gradient: darker in center, lighter at edge
        const colorIntensity = 0.2 + ringFactor * 0.4;
        colors.push(colorIntensity * 0.3, colorIntensity * 0.5, colorIntensity * 0.8);
      }
    }
    
    // Generate indices for the funnel surface
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segments; s++) {
        const current = r * (segments + 1) + s;
        const next = current + segments + 1;
        
        indices.push(current, next, current + 1);
        indices.push(current + 1, next, next + 1);
      }
    }
    
    funnelGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    funnelGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    funnelGeometry.setIndex(indices);
    funnelGeometry.computeVertexNormals();
    
    const funnelMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    
    const funnelMesh = new THREE.Mesh(funnelGeometry, funnelMaterial);
    funnelMesh.position.y = 0.1;
    funnelMesh.renderOrder = 1;
    group.add(funnelMesh);
    
    // Create concentric rotating rings that follow the funnel slope
    const ringCount = 10;
    for (let ring = 0; ring < ringCount; ring++) {
      const ringFactor = ring / ringCount;
      const ringRadius = 15 + ringFactor * (localRadius - 20);
      const ringDepth = -funnelDepth * Math.pow(1 - ringFactor, 2) + 0.5;
      
      const ringGeometry = new THREE.RingGeometry(ringRadius - 3, ringRadius, 64, 1);
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: ring % 2 === 0 ? 0x4488cc : 0x66aadd,
        transparent: true,
        opacity: 0.4 - ring * 0.03,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(ringGeometry, ringMaterial);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = ringDepth;
      ringMesh.renderOrder = 2 + ring;
      ringMesh.name = `whirlpoolRing_${ring}`;
      group.add(ringMesh);
    }
    
    // Spiral lines that follow the funnel shape
    for (let i = 0; i < 16; i++) {
      const spiral = this.createFunnelSpiralLine(i, localRadius, funnelDepth);
      group.add(spiral);
    }
    
    // Add foam/bubble particles scattered throughout the funnel
    const foamGeometry = new THREE.CircleGeometry(0.8, 6);
    const foamMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    
    for (let i = 0; i < 80; i++) {
      const foam = new THREE.Mesh(foamGeometry, foamMaterial.clone());
      const angle = Math.random() * Math.PI * 2;
      const radiusFactor = Math.pow(Math.random(), 0.5);
      const radius = 20 + radiusFactor * (localRadius - 25);
      // Position foam along the funnel slope
      const depth = -funnelDepth * Math.pow(1 - (radius / localRadius), 2) + 1;
      
      foam.position.set(
        Math.cos(angle) * radius,
        depth,
        Math.sin(angle) * radius
      );
      foam.rotation.x = -Math.PI / 2;
      foam.renderOrder = 10;
      foam.userData.baseAngle = angle;
      foam.userData.baseRadius = radius;
      foam.userData.baseDepth = depth;
      foam.name = `foam_${i}`;
      group.add(foam);
    }
    
    return group;
  }

  private createFunnelSpiralLine(index: number, localRadius: number, funnelDepth: number): THREE.Line {
    const points: THREE.Vector3[] = [];
    const startAngle = (index / 16) * Math.PI * 2;
    
    for (let t = 0; t < 1; t += 0.015) {
      const angle = startAngle + t * Math.PI * 8; // 4 full rotations
      const radius = 15 + t * (localRadius - 15); // Spiral outward to edge
      const radiusFactor = radius / localRadius;
      // Follow the funnel slope: deeper at center, level at edge
      const depth = -funnelDepth * Math.pow(1 - radiusFactor, 2) + 0.5;
      
      points.push(new THREE.Vector3(
        Math.cos(angle) * radius,
        depth,
        Math.sin(angle) * radius
      ));
    }
    
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: 0xaaddff,
      transparent: true,
      opacity: 0.7,
      linewidth: 2,
    });
    
    const line = new THREE.Line(geometry, material);
    line.renderOrder = 5;
    return line;
  }

  update(deltaTime: number): void {
    super.update(deltaTime);
    
    // Track animation time
    this.animationTime += deltaTime;
    
    // Animate whirlpool rotation
    this.whirlpoolRotation += deltaTime;
    if (this.whirlpoolMesh) {
      // Rotate the entire whirlpool
      this.whirlpoolMesh.rotation.y = this.whirlpoolRotation * 0.3;
      
      // Rotate individual rings at different speeds for dynamic effect
      this.whirlpoolMesh.children.forEach((child) => {
        if (child.name.startsWith('whirlpoolRing_')) {
          const ringIndex = parseInt(child.name.split('_')[1]);
          // Inner rings rotate faster than outer rings
          child.rotation.z = this.whirlpoolRotation * (1.5 - ringIndex * 0.15);
        }
        // Animate foam - just pulse opacity, let parent rotation handle movement
        if (child.name.startsWith('foam_')) {
          const foamIndex = parseInt(child.name.split('_')[1]);
          // Pulse opacity for subtle animation
          const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
          mat.opacity = 0.3 + Math.sin(this.whirlpoolRotation * 2 + foamIndex * 0.5) * 0.2;
        }
      });
    }
    
    // Animate jellyfish pulsing and body tendrils
    if (this.mesh) {
      const pulsingLight = this.mesh.getObjectByName('pulsingLight');
      if (pulsingLight) {
        const pulse = 0.7 + Math.sin(performance.now() / 500) * 0.3;
        pulsingLight.scale.setScalar(pulse);
      }
      
      // Animate tendrils - gentle flowing wiggle
      this.mesh.children.forEach((child) => {
        if (child.name.startsWith('tendril_')) {
          const phaseOffset = child.userData.phaseOffset || 0;
          const baseAngle = child.userData.baseAngle || 0;
          
          // Slow, gentle swaying motion
          const swayX = Math.sin(this.animationTime * 1.2 + phaseOffset) * 0.15;
          const swayZ = Math.cos(this.animationTime * 0.9 + phaseOffset * 1.3) * 0.15;
          
          // Apply rotation to create flowing motion
          child.rotation.x = swayX;
          child.rotation.z = swayZ;
          
          // Slight twist along the length
          child.rotation.y = baseAngle + Math.sin(this.animationTime * 0.7 + phaseOffset) * 0.1;
        }
        
        if (child.name.startsWith('oralArm_')) {
          const phaseOffset = child.userData.phaseOffset || 0;
          
          // Slower, more graceful sway for the thicker arms
          const swayX = Math.sin(this.animationTime * 0.8 + phaseOffset) * 0.2;
          const swayZ = Math.cos(this.animationTime * 0.6 + phaseOffset * 1.5) * 0.2;
          
          child.rotation.x = swayX;
          child.rotation.z = swayZ;
        }
      });
      
      // Gentle bobbing - small vertical movement centered around y=0
      this.mesh.position.y = Math.sin(performance.now() / 1000) * 1;
    }
    
    // Update tentacles
    for (let i = this.tentacles.length - 1; i >= 0; i--) {
      const tentacle = this.tentacles[i];
      tentacle.update(deltaTime);
      
      if (tentacle.isDestroyed) {
        // Clean up tentacle mesh
        if (tentacle.mesh && tentacle.mesh.parent) {
          tentacle.mesh.parent.remove(tentacle.mesh);
        }
        // Clean up bubble mesh
        const bubbleMesh = tentacle.getBubbleMesh();
        if (bubbleMesh && bubbleMesh.parent) {
          bubbleMesh.parent.remove(bubbleMesh);
        }
        this.tentacles.splice(i, 1);
      }
    }
  }

  /**
   * Override setTarget to immediately enter attacking state (Churn doesn't need to move)
   */
  setTarget(ship: Ship): void {
    this.target = ship;
    // Churn doesn't need alert state - go straight to attacking
    this.state = 'attacking';
    this.stateTimer = 0;
  }

  /**
   * Idle behavior - Churn just exists menacingly
   */
  idleBehavior(_deltaTime: number): void {
    // Churn doesn't do much when idle - just exists
  }
  
  /**
   * Override alert behavior - Churn doesn't move, go straight to attacking
   */
  protected alertBehavior(_deltaTime: number): void {
    // Churn doesn't move, skip alert and go to attacking
    if (this.target) {
      this.state = 'attacking';
      this.stateTimer = 0;
    } else {
      this.state = 'idle';
    }
  }

  /**
   * Attack behavior - spawn tentacles to attack ALL nearby ships
   */
  attackBehavior(_deltaTime: number): void {
    // Churn attacks all ships in range, not just one
    // If no targets at all, go idle
    if (this.activeTargets.length === 0 && !this.target) {
      this.state = 'idle';
      return;
    }
    
    const currentTime = performance.now() / 1000;
    
    // Spawn tentacle attacks periodically against random targets
    if (currentTime - this.lastTentacleAttack >= this.tentacleAttackInterval) {
      if (this.tentacles.length < this.maxActiveTentacles && this.activeTargets.length > 0) {
        // Pick a random target from all ships in range
        const randomTarget = this.activeTargets[Math.floor(Math.random() * this.activeTargets.length)];
        this.spawnTentacleAttack(randomTarget);
        this.lastTentacleAttack = currentTime;
      }
    }
  }
  
  /**
   * Update the list of all ships currently within the whirlpool
   */
  updateActiveTargets(allShips: Ship[]): void {
    this.activeTargets = allShips.filter(ship => {
      if (ship.isDestroyed) return false;
      const dx = ship.position.x - this.position.x;
      const dz = ship.position.z - this.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      return dist <= this.whirlpoolRadius;
    });
    
    // If we have any targets, make sure we're in attacking state
    if (this.activeTargets.length > 0 && this.state !== 'attacking') {
      this.state = 'attacking';
      this.stateTimer = 0;
    }
    
    // Keep the primary target for compatibility (use closest ship)
    if (this.activeTargets.length > 0) {
      let closest = this.activeTargets[0];
      let closestDist = this.distanceTo(closest);
      for (const ship of this.activeTargets) {
        const dist = this.distanceTo(ship);
        if (dist < closestDist) {
          closest = ship;
          closestDist = dist;
        }
      }
      this.target = closest;
    } else {
      this.target = null;
      this.state = 'idle';
    }
  }

  /**
   * Spawn a tentacle attack targeting a ship (only within whirlpool radius)
   */
  private spawnTentacleAttack(target: Ship): void {
    // Check if target is within whirlpool radius
    const dx = target.position.x - this.position.x;
    const dz = target.position.z - this.position.z;
    const distToTarget = Math.sqrt(dx * dx + dz * dz);
    
    console.log(`Churn spawning tentacle: target at (${target.position.x.toFixed(0)}, ${target.position.z.toFixed(0)}), Churn at (${this.position.x.toFixed(0)}, ${this.position.z.toFixed(0)}), dist=${distToTarget.toFixed(0)}`);
    
    // Only attack targets within whirlpool radius
    if (distToTarget > this.whirlpoolRadius) {
      console.log(`  Target outside whirlpool radius (${this.whirlpoolRadius}), skipping`);
      return;
    }
    
    // Predict where the target will be
    const predictionTime = 1.5; // seconds ahead
    let predictedX = target.position.x + target.velocity.x * predictionTime;
    let predictedZ = target.position.z + target.velocity.z * predictionTime;
    
    // Add some randomness
    const offsetX = (Math.random() - 0.5) * 30;
    const offsetZ = (Math.random() - 0.5) * 30;
    predictedX += offsetX;
    predictedZ += offsetZ;
    
    // Clamp tentacle position to within whirlpool radius
    const tentacleDx = predictedX - this.position.x;
    const tentacleDz = predictedZ - this.position.z;
    const tentacleDist = Math.sqrt(tentacleDx * tentacleDx + tentacleDz * tentacleDz);
    
    if (tentacleDist > this.whirlpoolRadius * 0.95) {
      // Clamp to 95% of whirlpool radius
      const scale = (this.whirlpoolRadius * 0.95) / tentacleDist;
      predictedX = this.position.x + tentacleDx * scale;
      predictedZ = this.position.z + tentacleDz * scale;
    }
    
    const tentacle = new Tentacle({
      position: {
        x: predictedX,
        y: 0,
        z: predictedZ,
      },
      ownerId: this.id,
      damage: 50,
      knockbackForce: 80,
      splashRadius: 25,
    });
    
    tentacle.init();
    this.tentacles.push(tentacle);
    
    console.log(`  Tentacle spawned at (${predictedX.toFixed(0)}, ${predictedZ.toFixed(0)}), active tentacles: ${this.tentacles.length}`);
    
    // Emit event with both tentacle mesh and bubble mesh
    gameEvents.emit('tentacle:spawned', {
      x: tentacle.position.x,
      z: tentacle.position.z,
      ownerId: this.id,
      tentacleMesh: tentacle.mesh,
      bubbleMesh: tentacle.getBubbleMesh(),
    });
  }

  /**
   * Apply whirlpool force to all ships in range
   */
  applyEnvironmentalEffects(ships: Ship[], deltaTime: number): void {
    for (const ship of ships) {
      this.applyWhirlpoolForce(ship, deltaTime);
      this.checkInstantKill(ship);
      this.checkTentacleHits(ship);
    }
  }

  /**
   * Apply whirlpool pull force to a ship
   */
  private applyWhirlpoolForce(ship: Ship, deltaTime: number): void {
    const dx = this.position.x - ship.position.x;
    const dz = this.position.z - ship.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    if (dist < this.whirlpoolRadius && dist > this.killRadius) {
      // Pull strength increases closer to center (quadratic falloff)
      const pullFactor = 1 - (dist / this.whirlpoolRadius);
      const pullFactorSq = pullFactor * pullFactor;
      
      // Radial force - pulls toward Churn
      const radialForce = this.pullStrength * pullFactorSq;
      ship.velocity.x += (dx / dist) * radialForce * deltaTime;
      ship.velocity.z += (dz / dist) * radialForce * deltaTime;
      
      // Tangential/rotational force - spins ships around (clockwise when viewed from above)
      // Tangent vector perpendicular to radial direction
      const tangentX = -dz / dist; // Perpendicular to radial (clockwise)
      const tangentZ = dx / dist;
      
      // Rotational force is stronger at middle distances, weaker at edges and center
      const rotationalFactor = pullFactor * (1 - pullFactor) * 4; // Peaks at 50% distance
      const rotationalForce = this.rotationalStrength * (pullFactorSq + rotationalFactor * 0.5);
      
      ship.velocity.x += tangentX * rotationalForce * deltaTime;
      ship.velocity.z += tangentZ * rotationalForce * deltaTime;
    }
  }

  /**
   * Check if ship touched the center - instant kill
   */
  private checkInstantKill(ship: Ship): void {
    const dx = this.position.x - ship.position.x;
    const dz = this.position.z - ship.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    
    if (dist <= this.killRadius + ship.collisionRadius) {
      // Instant kill!
      ship.takeDamage(ship.maxHealth * 10, 'boss'); // Overkill damage
      
      gameEvents.emit('boss:instant_kill', {
        bossId: this.id,
        victimId: ship.id,
      });
    }
  }

  /**
   * Check tentacle hits on a ship
   */
  private checkTentacleHits(ship: Ship): void {
    for (const tentacle of this.tentacles) {
      if (tentacle.checkHit(ship)) {
        ship.takeDamage(tentacle.damage, 'boss');
        tentacle.applyKnockback(ship);
        
        gameEvents.emit('tentacle:hit', {
          shipId: ship.id,
          damage: tentacle.damage,
          x: tentacle.position.x,
          z: tentacle.position.z,
        });
      } else if (tentacle.isInSplashRadius(ship)) {
        // Ships in splash radius get knocked around a bit
        const dx = ship.position.x - tentacle.position.x;
        const dz = ship.position.z - tentacle.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        if (dist > 0) {
          const knockback = 20 * (1 - dist / tentacle.splashRadius);
          ship.velocity.x += (dx / dist) * knockback;
          ship.velocity.z += (dz / dist) * knockback;
        }
      }
    }
  }

  /**
   * Get all active tentacles
   */
  getActiveTentacles(): Tentacle[] {
    return this.tentacles;
  }
}

