import * as THREE from 'three';
import { COLORS } from '../utils/constants';

// Import shaders
import waterVertexShader from '../rendering/shaders/water.vert?raw';
import waterFragmentShader from '../rendering/shaders/water.frag?raw';

// Size of the ocean plane - large enough to cover view distance
const OCEAN_SIZE = 6000;

export class Ocean {
  public mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private time: number = 0;

  constructor() {
    // Create a large plane for the ocean - reduced segments for performance
    const geometry = new THREE.PlaneGeometry(
      OCEAN_SIZE,
      OCEAN_SIZE,
      64,  // Reduced from 128
      64   // Reduced from 128
    );
    geometry.rotateX(-Math.PI / 2);

    // Create water shader material
    this.material = new THREE.ShaderMaterial({
      vertexShader: waterVertexShader,
      fragmentShader: waterFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uWaveHeight: { value: 1.5 },
        uWaveFrequency: { value: 0.02 },
        uDeepColor: { value: new THREE.Color(COLORS.oceanDeep) },
        uShallowColor: { value: new THREE.Color(COLORS.oceanMid) },
        uFoamColor: { value: new THREE.Color(COLORS.oceanFoam) },
        uLightDirection: { value: new THREE.Vector3(0.5, 1, 0.3).normalize() },
        uPlayerPosition: { value: new THREE.Vector2(0, 0) },
        // Whirlpool uniforms
        uWhirlpoolCenter: { value: new THREE.Vector3(0, 0, 0) },
        uWhirlpoolRadius: { value: 0 },
        uWhirlpoolDepth: { value: 0 },
        uWhirlpoolActive: { value: 0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.y = 0;
    this.mesh.receiveShadow = true;
  }

  update(deltaTime: number, playerX?: number, playerZ?: number): void {
    this.time += deltaTime;
    this.material.uniforms.uTime.value = this.time;
    
    // Follow the player so ocean appears infinite
    if (playerX !== undefined && playerZ !== undefined) {
      this.mesh.position.x = playerX;
      this.mesh.position.z = playerZ;
      // Pass player position to shader for stable world-space waves
      this.material.uniforms.uPlayerPosition.value.set(playerX, playerZ);
    }
  }

  // Set whirlpool parameters for water depression effect
  setWhirlpool(centerX: number, centerZ: number, radius: number, depth: number, active: boolean): void {
    this.material.uniforms.uWhirlpoolCenter.value.set(centerX, 0, centerZ);
    this.material.uniforms.uWhirlpoolRadius.value = radius;
    this.material.uniforms.uWhirlpoolDepth.value = depth;
    this.material.uniforms.uWhirlpoolActive.value = active ? 1.0 : 0.0;
  }

  // Get wave height at a specific world position
  getWaveHeight(x: number, z: number): number {
    // Simplified wave calculation matching the shader
    const freq = 0.02;
    const time = this.time;
    
    const wave1 = Math.sin(x * freq + time * 0.5) * Math.cos(z * freq + time * 0.5) * 1.5;
    const wave2 = Math.sin(x * freq * 2 + time * 0.7) * Math.cos(z * freq * 2 + time * 0.7) * 0.75;
    const wave3 = Math.sin(x * freq * 4 + time * 1.2) * Math.cos(z * freq * 4 + time * 1.2) * 0.375;
    
    return wave1 + wave2 + wave3;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}


