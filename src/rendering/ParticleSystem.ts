import * as THREE from 'three';

export interface ParticleConfig {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  size: number;
  lifetime: number;
  gravity?: number;
  fadeOut?: boolean;
  shrink?: boolean;
}

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  size: number;
  lifetime: number;
  maxLifetime: number;
  gravity: number;
  fadeOut: boolean;
  shrink: boolean;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private geometry: THREE.BufferGeometry;
  private material: THREE.PointsMaterial;
  private points: THREE.Points;
  private maxParticles: number = 1000;

  constructor(scene: THREE.Scene) {
    // Create geometry with max particles
    this.geometry = new THREE.BufferGeometry();
    
    const positions = new Float32Array(this.maxParticles * 3);
    const colors = new Float32Array(this.maxParticles * 3);
    const sizes = new Float32Array(this.maxParticles);
    
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    // Create material - soft, translucent particles
    this.material = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.15, // Very transparent
      blending: THREE.NormalBlending, // Normal blending with low opacity
      depthWrite: false,
      depthTest: true,
      sizeAttenuation: true,
      fog: false, // Disable fog so particles don't fade with distance
    });

    this.points = new THREE.Points(this.geometry, this.material);
    
    // Disable frustum culling - particles can be anywhere in the world
    this.points.frustumCulled = false;
    
    // Render particles on top of water (higher renderOrder = rendered later)
    this.points.renderOrder = 100;
    
    scene.add(this.points);
  }

  emit(config: ParticleConfig): void {
    if (this.particles.length >= this.maxParticles) {
      // Remove oldest particle
      this.particles.shift();
    }

    this.particles.push({
      position: config.position.clone(),
      velocity: config.velocity.clone(),
      color: config.color.clone(),
      size: config.size,
      lifetime: config.lifetime,
      maxLifetime: config.lifetime,
      gravity: config.gravity ?? 0,
      fadeOut: config.fadeOut ?? true,
      shrink: config.shrink ?? true,
    });
  }

  // Emit multiple particles in a burst pattern
  emitBurst(
    position: THREE.Vector3,
    count: number,
    color: THREE.Color,
    speed: number,
    lifetime: number,
    options: Partial<ParticleConfig> = {}
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const elevation = (Math.random() - 0.5) * Math.PI;
      
      const velocity = new THREE.Vector3(
        Math.cos(angle) * Math.cos(elevation) * speed,
        Math.sin(elevation) * speed + Math.random() * speed * 0.5,
        Math.sin(angle) * Math.cos(elevation) * speed
      );

      this.emit({
        position: position.clone().add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 2,
            Math.random() * 2,
            (Math.random() - 0.5) * 2
          )
        ),
        velocity,
        color: color.clone(),
        size: options.size ?? (0.5 + Math.random() * 0.5),
        lifetime,
        gravity: options.gravity ?? -20,
        fadeOut: options.fadeOut ?? true,
        shrink: options.shrink ?? true,
      });
    }
  }

  // Emit water splash effect - quick and snappy
  emitSplash(position: THREE.Vector3, intensity: number = 1): void {
    const splashColor = new THREE.Color(0x88ddff);
    const foamColor = new THREE.Color(0xffffff);
    
    // Water droplets - smaller, faster, shorter lived
    this.emitBurst(
      position,
      Math.floor(12 * intensity),
      splashColor,
      15 * intensity,
      0.5,
      { gravity: -80, size: 0.5 }
    );
    
    // White foam spray - quick burst
    this.emitBurst(
      position,
      Math.floor(8 * intensity),
      foamColor,
      10 * intensity,
      0.4,
      { gravity: -60, size: 0.4 }
    );
    
    // Add splash ring mesh for visibility
    this.createSplashRing(position, intensity);
  }
  
  // Create a visible splash ring mesh
  private createSplashRing(position: THREE.Vector3, intensity: number): void {
    const ringGeometry = new THREE.RingGeometry(0.3, 1.5 * intensity, 16);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
    
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.position.copy(position);
    ring.position.y = 0.8; // Above water
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 101; // Render on top
    
    // Add to scene temporarily
    const scene = this.points.parent;
    if (scene) {
      scene.add(ring);
      
      // Animate and remove - faster animation
      const startTime = performance.now();
      const duration = 400; // ms (was 800)
      
      const animate = () => {
        const elapsed = performance.now() - startTime;
        const t = elapsed / duration;
        
        if (t >= 1) {
          scene.remove(ring);
          ringGeometry.dispose();
          ringMaterial.dispose();
          return;
        }
        
        // Expand and fade quickly
        const scale = 1 + t * 2.5;
        ring.scale.set(scale, scale, 1);
        ringMaterial.opacity = 0.7 * (1 - t);
        
        requestAnimationFrame(animate);
      };
      
      animate();
    }
  }

  // Emit explosion effect - small and quick
  emitExplosion(position: THREE.Vector3, intensity: number = 1): void {
    const fireColors = [
      new THREE.Color(0xff6600),
      new THREE.Color(0xff3300),
      new THREE.Color(0xffcc00),
    ];
    const smokeColor = new THREE.Color(0x444444);
    
    // Fire particles - fewer, smaller, shorter lived
    for (const color of fireColors) {
      this.emitBurst(
        position,
        Math.floor(4 * intensity),
        color,
        12 * intensity,
        0.25,
        { gravity: -30, size: 0.4 }
      );
    }
    
    // Smoke - minimal
    this.emitBurst(
      position,
      Math.floor(5 * intensity),
      smokeColor,
      8 * intensity,
      0.4,
      { gravity: -20, size: 0.5 }
    );
  }

  // Emit large tentacle splash effect
  emitTentacleSplash(position: THREE.Vector3, intensity: number = 1): void {
    const splashColor = new THREE.Color(0xaaddff);
    const foamColor = new THREE.Color(0xffffff);
    
    // Large water droplets - more dramatic than regular splash
    this.emitBurst(
      position,
      Math.floor(30 * intensity),
      splashColor,
      40 * intensity,
      0.8,
      { gravity: -100, size: 1.2 }
    );
    
    // White foam spray
    this.emitBurst(
      position,
      Math.floor(20 * intensity),
      foamColor,
      30 * intensity,
      0.6,
      { gravity: -80, size: 0.8 }
    );
    
    // Add splash ring
    this.createSplashRing(position, intensity * 2);
  }

  // Emit wave ripple effect (expanding ring)
  emitWaveRipple(position: THREE.Vector3, radius: number): void {
    // Create an expanding ring effect using particles in a circle
    const ringColor = new THREE.Color(0x88ccff);
    const particleCount = 24;
    
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const startRadius = 5;
      
      this.emit({
        position: new THREE.Vector3(
          position.x + Math.cos(angle) * startRadius,
          0.5,
          position.z + Math.sin(angle) * startRadius
        ),
        velocity: new THREE.Vector3(
          Math.cos(angle) * radius * 0.5,
          2,
          Math.sin(angle) * radius * 0.5
        ),
        color: ringColor.clone(),
        size: 1.5,
        lifetime: 1.5,
        gravity: -5,
        fadeOut: true,
        shrink: true,
      });
    }
  }

  // Emit cannon fire effect
  emitCannonSmoke(position: THREE.Vector3, direction: THREE.Vector3): void {
    const smokeColor = new THREE.Color(0x888888);
    
    for (let i = 0; i < 8; i++) {
      const spread = new THREE.Vector3(
        (Math.random() - 0.5) * 0.5,
        Math.random() * 0.3,
        (Math.random() - 0.5) * 0.5
      );
      
      this.emit({
        position: position.clone(),
        velocity: direction.clone().multiplyScalar(20).add(spread.multiplyScalar(10)),
        color: smokeColor.clone(),
        size: 0.8 + Math.random() * 0.4,
        lifetime: 1 + Math.random() * 0.5,
        gravity: 2,
        fadeOut: true,
        shrink: true,
      });
    }
  }

  // Emit smoke trail for projectiles - soft, translucent trail
  emitSmokeTrail(x: number, y: number, z: number, scale: number = 1): void {
    // Emit a couple small particles per call
    const particleCount = 2;
    
    for (let i = 0; i < particleCount; i++) {
      // White/light gray smoke - will appear faint due to low material opacity
      const smokeColor = new THREE.Color(0.9, 0.9, 0.9);
      
      // Very small random offset - keeps trail tight
      const offset = new THREE.Vector3(
        (Math.random() - 0.5) * 0.2,
        (Math.random() - 0.5) * 0.2,
        (Math.random() - 0.5) * 0.2
      );
      
      this.emit({
        position: new THREE.Vector3(x + offset.x, y + offset.y, z + offset.z),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.3, // Minimal horizontal drift
          Math.random() * 1.0 + 0.3,   // Gentle upward drift
          (Math.random() - 0.5) * 0.3
        ),
        color: smokeColor,
        size: (0.4 + Math.random() * 0.3) * scale, // Small particles
        lifetime: 0.6 + Math.random() * 0.3, // 0.6-0.9 seconds
        gravity: -1, // Very gentle upward drift
        fadeOut: true,
        shrink: true,
      });
    }
  }

  /**
   * Emit wake effect behind moving ships/creatures
   * @param x - Current X position
   * @param z - Current Z position
   * @param velocityX - X velocity component
   * @param velocityZ - Z velocity component
   * @param speed - Current speed (magnitude of velocity)
   * @param width - Width of the entity (affects wake spread)
   */
  emitWake(x: number, z: number, velocityX: number, velocityZ: number, speed: number, width: number = 5): void {
    // Only emit wake if moving fast enough
    if (speed < 5) return;
    
    // Scale particles based on speed
    const speedFactor = Math.min(speed / 50, 1); // Cap at 50 speed
    const particleCount = Math.floor(2 + speedFactor * 4); // 2-6 particles
    
    // Calculate direction opposite to movement (wake trails behind)
    const dirX = velocityX / speed;
    const dirZ = velocityZ / speed;
    
    // Perpendicular direction for wake spread
    const perpX = -dirZ;
    const perpZ = dirX;
    
    for (let i = 0; i < particleCount; i++) {
      // White/light blue foam color
      const foamColor = new THREE.Color(
        0.85 + Math.random() * 0.15,
        0.9 + Math.random() * 0.1,
        1.0
      );
      
      // Position behind the entity with spread
      const spreadAmount = (Math.random() - 0.5) * width;
      const behindAmount = Math.random() * 3 + 2; // 2-5 units behind
      
      const posX = x - dirX * behindAmount + perpX * spreadAmount;
      const posZ = z - dirZ * behindAmount + perpZ * spreadAmount;
      
      // Velocity: spread outward from the wake line and drift backward
      const outwardSpeed = (3 + Math.random() * 5) * speedFactor;
      const backwardSpeed = speed * 0.1 + Math.random() * 2;
      
      this.emit({
        position: new THREE.Vector3(posX, 0.2 + Math.random() * 0.3, posZ),
        velocity: new THREE.Vector3(
          perpX * spreadAmount * 2 - dirX * backwardSpeed + (Math.random() - 0.5) * outwardSpeed,
          0.5 + Math.random() * 1, // Slight upward splash
          perpZ * spreadAmount * 2 - dirZ * backwardSpeed + (Math.random() - 0.5) * outwardSpeed
        ),
        color: foamColor,
        size: (0.5 + speedFactor * 1.0 + Math.random() * 0.5) * (width / 5), // Larger at higher speeds
        lifetime: 0.8 + speedFactor * 0.8 + Math.random() * 0.4, // 0.8-2.0 seconds
        gravity: 2, // Gentle fall back to water
        fadeOut: true,
        shrink: true,
      });
    }
    
    // Add foam line particles for V-shape wake
    if (speed > 15) {
      for (let side = -1; side <= 1; side += 2) {
        const wakeAngle = 0.4; // Angle of wake V-shape
        const wakeX = -dirX * Math.cos(wakeAngle) + side * perpX * Math.sin(wakeAngle);
        const wakeZ = -dirZ * Math.cos(wakeAngle) + side * perpZ * Math.sin(wakeAngle);
        
        for (let j = 0; j < 2; j++) {
          const dist = 3 + j * 3 + Math.random() * 2;
          this.emit({
            position: new THREE.Vector3(
              x + wakeX * dist,
              0.1,
              z + wakeZ * dist
            ),
            velocity: new THREE.Vector3(
              wakeX * 5 + (Math.random() - 0.5) * 2,
              0.3,
              wakeZ * 5 + (Math.random() - 0.5) * 2
            ),
            color: new THREE.Color(0.95, 0.98, 1.0),
            size: 0.4 + speedFactor * 0.6,
            lifetime: 0.6 + speedFactor * 0.4,
            gravity: 1,
            fadeOut: true,
            shrink: true,
          });
        }
      }
    }
  }

  update(deltaTime: number): void {
    const positions = this.geometry.attributes.position.array as Float32Array;
    const colors = this.geometry.attributes.color.array as Float32Array;
    const sizes = this.geometry.attributes.size.array as Float32Array;

    // Filter out dead particles and update live ones
    const aliveParticles: Particle[] = [];
    
    for (const p of this.particles) {
      // Update lifetime
      p.lifetime -= deltaTime;
      
      if (p.lifetime <= 0) {
        continue; // Skip dead particles
      }
      
      // Update physics
      p.velocity.y += p.gravity * deltaTime;
      p.position.add(p.velocity.clone().multiplyScalar(deltaTime));
      
      aliveParticles.push(p);
    }
    
    // Replace particles array with only alive particles
    this.particles = aliveParticles;
    
    // Now write all alive particles to the buffer sequentially
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const lifeRatio = p.lifetime / p.maxLifetime;
      
      // Update position
      const idx = i * 3;
      positions[idx] = p.position.x;
      positions[idx + 1] = p.position.y;
      positions[idx + 2] = p.position.z;
      
      // Update color (ensure full brightness, clamp to valid range)
      colors[idx] = Math.max(0.1, p.color.r);
      colors[idx + 1] = Math.max(0.1, p.color.g);
      colors[idx + 2] = Math.max(0.1, p.color.b);
      
      // Update size
      let size = p.size;
      if (p.shrink) {
        size *= lifeRatio;
      }
      sizes[i] = size;
    }

    // Clear remaining slots (set size to 0 to hide them)
    for (let i = this.particles.length; i < this.maxParticles; i++) {
      sizes[i] = 0;
      // Also zero out positions to avoid stale data
      const idx = i * 3;
      positions[idx] = 0;
      positions[idx + 1] = -1000; // Far below to hide
      positions[idx + 2] = 0;
    }

    // Set draw range to only render active particles
    this.geometry.setDrawRange(0, this.particles.length);
    
    // Mark attributes as needing update
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.attributes.size.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}


