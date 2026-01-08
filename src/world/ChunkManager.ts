import * as THREE from 'three';
import { SeededRandom, SimplexNoise } from '../utils/random';
import { Island, IslandConfig } from './Island';

export interface ChunkData {
  key: string;
  x: number; // Chunk X coordinate
  z: number; // Chunk Z coordinate
  islands: Island[];
  decorations: THREE.Object3D[];
  creatureSpawns: { x: number; z: number }[];
  shopSpawns: { x: number; z: number }[];
  loaded: boolean;
}

export interface ChunkConfig {
  chunkSize: number;
  viewDistance: number; // In chunks
  seed: number;
  minIslandRadius: number;
  maxIslandRadius: number;
  islandDensity: number; // Probability of island per chunk
}

const DEFAULT_CONFIG: ChunkConfig = {
  chunkSize: 800,
  viewDistance: 3,
  seed: Date.now(),
  minIslandRadius: 40,
  maxIslandRadius: 800,
  islandDensity: 0.5, // 50% chance of island per chunk
};

export interface ExclusionZone {
  x: number;
  z: number;
  radius: number;
}

export class ChunkManager {
  private config: ChunkConfig;
  private chunks: Map<string, ChunkData> = new Map();
  private scene: THREE.Scene;
  private noise: SimplexNoise;
  private loadedChunks: Set<string> = new Set();
  
  // Exclusion zones where islands cannot spawn (e.g., boss locations)
  private exclusionZones: ExclusionZone[] = [];
  
  // Callbacks for entity spawning
  public onCreatureSpawn: ((x: number, z: number) => void) | null = null;
  public onShopSpawn: ((x: number, z: number) => void) | null = null;

  constructor(scene: THREE.Scene, config: Partial<ChunkConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.scene = scene;
    this.noise = new SimplexNoise(this.config.seed);
  }
  
  /**
   * Add an exclusion zone where islands cannot spawn
   */
  addExclusionZone(x: number, z: number, radius: number): void {
    this.exclusionZones.push({ x, z, radius });
    
    // Remove any existing islands that overlap with this zone
    for (const chunk of this.chunks.values()) {
      for (let i = chunk.islands.length - 1; i >= 0; i--) {
        const island = chunk.islands[i];
        const dx = island.position.x - x;
        const dz = island.position.z - z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        
        // If island overlaps with exclusion zone, remove it
        if (dist < radius + island.radius) {
          if (island.mesh && island.mesh.parent) {
            island.mesh.parent.remove(island.mesh);
          }
          chunk.islands.splice(i, 1);
        }
      }
    }
  }
  
  /**
   * Remove an exclusion zone
   */
  removeExclusionZone(x: number, z: number): void {
    this.exclusionZones = this.exclusionZones.filter(
      zone => zone.x !== x || zone.z !== z
    );
  }
  
  /**
   * Check if a position overlaps with any exclusion zone
   */
  private isInExclusionZone(x: number, z: number, entityRadius: number): boolean {
    for (const zone of this.exclusionZones) {
      const dx = x - zone.x;
      const dz = z - zone.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < zone.radius + entityRadius) {
        return true;
      }
    }
    return false;
  }

  private getChunkKey(chunkX: number, chunkZ: number): string {
    return `${chunkX},${chunkZ}`;
  }

  private worldToChunk(worldX: number, worldZ: number): { chunkX: number; chunkZ: number } {
    return {
      chunkX: Math.floor(worldX / this.config.chunkSize),
      chunkZ: Math.floor(worldZ / this.config.chunkSize),
    };
  }

  private getChunkRNG(chunkX: number, chunkZ: number): SeededRandom {
    // Create deterministic seed for this chunk
    const chunkSeed = this.config.seed + chunkX * 73856093 + chunkZ * 19349663;
    return new SeededRandom(chunkSeed);
  }

  /**
   * Update chunks based on player position
   */
  update(playerX: number, playerZ: number): void {
    const { chunkX: playerChunkX, chunkZ: playerChunkZ } = this.worldToChunk(playerX, playerZ);
    const viewDist = this.config.viewDistance;
    const unloadDist = viewDist + 2; // Hysteresis - keep chunks loaded longer to prevent flickering

    // Determine which chunks should be loaded
    const chunksToLoad: Set<string> = new Set();
    for (let dx = -viewDist; dx <= viewDist; dx++) {
      for (let dz = -viewDist; dz <= viewDist; dz++) {
        const cx = playerChunkX + dx;
        const cz = playerChunkZ + dz;
        chunksToLoad.add(this.getChunkKey(cx, cz));
      }
    }

    // Determine which chunks should stay loaded (larger radius for hysteresis)
    const chunksToKeep: Set<string> = new Set();
    for (let dx = -unloadDist; dx <= unloadDist; dx++) {
      for (let dz = -unloadDist; dz <= unloadDist; dz++) {
        const cx = playerChunkX + dx;
        const cz = playerChunkZ + dz;
        chunksToKeep.add(this.getChunkKey(cx, cz));
      }
    }

    // Unload chunks that are outside the hysteresis range
    for (const key of this.loadedChunks) {
      if (!chunksToKeep.has(key)) {
        this.unloadChunk(key);
      }
    }

    // Load new chunks
    for (const key of chunksToLoad) {
      if (!this.loadedChunks.has(key)) {
        const [cx, cz] = key.split(',').map(Number);
        this.loadChunk(cx, cz);
      }
    }
  }

  private generateChunkData(chunkX: number, chunkZ: number): ChunkData {
    const rng = this.getChunkRNG(chunkX, chunkZ);
    const chunkWorldX = chunkX * this.config.chunkSize;
    const chunkWorldZ = chunkZ * this.config.chunkSize;
    
    const islands: Island[] = [];
    const decorations: THREE.Object3D[] = [];
    const creatureSpawns: { x: number; z: number }[] = [];
    const shopSpawns: { x: number; z: number }[] = [];

    // Use noise to determine if this chunk has an island
    const islandNoise = this.noise.fbm(chunkX * 0.5, chunkZ * 0.5, 2);
    const hasIsland = islandNoise > (1 - this.config.islandDensity * 2);
    
    // Don't spawn islands in or near the starting area (larger exclusion for big islands)
    // Check in world coordinates - island center must be far enough that even max radius won't overlap origin
    const chunkCenterX = chunkWorldX + this.config.chunkSize / 2;
    const chunkCenterZ = chunkWorldZ + this.config.chunkSize / 2;
    const distFromOriginWorld = Math.sqrt(chunkCenterX * chunkCenterX + chunkCenterZ * chunkCenterZ);
    const safeDistance = this.config.maxIslandRadius + 300; // Max radius + buffer
    const inStartingArea = distFromOriginWorld < safeDistance;

    if (hasIsland && !inStartingArea) {
      // Generate island
      const islandX = chunkCenterX + rng.nextFloat(-150, 150);
      const islandZ = chunkCenterZ + rng.nextFloat(-150, 150);
      
      // Size varies dramatically
      const sizeNoise = Math.abs(this.noise.fbm(chunkX * 0.15, chunkZ * 0.15, 3));
      const sizeNoise2 = Math.abs(this.noise.fbm(chunkX * 0.03 + 50, chunkZ * 0.03 + 50, 2));
      
      // Random size category
      const sizeRoll = rng.nextFloat(0, 1);
      let sizeFactor: number;
      
      if (sizeRoll < 0.15) {
        // 15% chance of HUGE island (70-100% of max)
        sizeFactor = 0.7 + sizeNoise * 0.3;
      } else if (sizeRoll < 0.35) {
        // 20% chance of large island (40-70% of max)
        sizeFactor = 0.4 + sizeNoise * 0.3;
      } else if (sizeRoll < 0.6) {
        // 25% chance of medium island (20-40% of max)
        sizeFactor = 0.2 + sizeNoise2 * 0.2;
      } else {
        // 40% chance of small island (5-25% of max)
        sizeFactor = 0.05 + sizeNoise2 * 0.2;
      }
      
      const radius = this.config.minIslandRadius + 
        sizeFactor * (this.config.maxIslandRadius - this.config.minIslandRadius);
      
      // Check if island would overlap with any exclusion zone (like Churn's whirlpool)
      const inExclusionZone = this.isInExclusionZone(islandX, islandZ, radius);
      
      if (!inExclusionZone) {
        const heightNoise = this.noise.fbm(islandX * 0.01, islandZ * 0.01, 2);
        // Height scales with radius - bigger islands are taller
        const height = 15 + radius * 0.12 + heightNoise * 10;

        const islandConfig: IslandConfig = {
          position: { x: islandX, y: 0, z: islandZ },
          radius,
          height,
        };

        const island = new Island(islandConfig);
        island.init();
        islands.push(island);

        // Generate shop near island (20% chance)
        if (rng.nextFloat(0, 1) < 0.2) {
          const shopAngle = rng.nextFloat(0, Math.PI * 2);
          const shopDist = radius + 40;
          shopSpawns.push({
            x: islandX + Math.cos(shopAngle) * shopDist,
            z: islandZ + Math.sin(shopAngle) * shopDist,
          });
        }

        // Generate decorations near island - limited for performance
        const decorationCount = Math.floor(rng.nextFloat(1, 4));
        for (let i = 0; i < decorationCount; i++) {
          const angle = rng.nextFloat(0, Math.PI * 2);
          const dist = radius + rng.nextFloat(20, 80);
          const decX = islandX + Math.cos(angle) * dist;
          const decZ = islandZ + Math.sin(angle) * dist;
          
          const decoration = this.createRandomDecoration(rng);
          decoration.position.set(decX, -2, decZ);
          decoration.rotation.y = rng.nextFloat(0, Math.PI * 2);
          decorations.push(decoration);
        }
      } // end if (!inExclusionZone)
    } // end if (hasIsland && !inStartingArea)

    // Generate creatures (1-3 per chunk, less in starting area) - limited for performance
    const creatureCount = inStartingArea ? 0 : Math.floor(rng.nextFloat(1, 3));
    for (let i = 0; i < creatureCount; i++) {
      const cx = chunkWorldX + rng.nextFloat(50, this.config.chunkSize - 50);
      const cz = chunkWorldZ + rng.nextFloat(50, this.config.chunkSize - 50);
      
      // Check not inside any island in this chunk
      let valid = true;
      for (const island of islands) {
        const dx = island.position.x - cx;
        const dz = island.position.z - cz;
        if (Math.sqrt(dx * dx + dz * dz) < island.radius + 30) {
          valid = false;
          break;
        }
      }
      
      if (valid) {
        creatureSpawns.push({ x: cx, z: cz });
      }
    }

    // Random open-water decorations
    const openWaterDecorations = Math.floor(rng.nextFloat(1, 4));
    for (let i = 0; i < openWaterDecorations; i++) {
      const decX = chunkWorldX + rng.nextFloat(100, this.config.chunkSize - 100);
      const decZ = chunkWorldZ + rng.nextFloat(100, this.config.chunkSize - 100);
      
      // Check not inside island
      let valid = true;
      for (const island of islands) {
        const dx = island.position.x - decX;
        const dz = island.position.z - decZ;
        if (Math.sqrt(dx * dx + dz * dz) < island.radius + 20) {
          valid = false;
          break;
        }
      }
      
      if (valid) {
        const decoration = this.createRandomDecoration(rng);
        decoration.position.set(decX, -3, decZ);
        decoration.rotation.y = rng.nextFloat(0, Math.PI * 2);
        decorations.push(decoration);
      }
    }

    return {
      key: this.getChunkKey(chunkX, chunkZ),
      x: chunkX,
      z: chunkZ,
      islands,
      decorations,
      creatureSpawns,
      shopSpawns,
      loaded: false,
    };
  }

  private createRandomDecoration(rng: SeededRandom): THREE.Object3D {
    const types = ['coral', 'plant', 'rock', 'seaweed'];
    const weights = [30, 30, 25, 15];
    
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let random = rng.nextFloat(0, totalWeight);
    
    let type = 'coral';
    for (let i = 0; i < types.length; i++) {
      random -= weights[i];
      if (random <= 0) {
        type = types[i];
        break;
      }
    }

    const scale = rng.nextFloat(0.8, 1.5);
    
    // Create simple procedural decorations
    const group = new THREE.Group();
    
    switch (type) {
      case 'coral': {
        // Branching coral
        const coralMaterial = new THREE.MeshStandardMaterial({ 
          color: rng.nextFloat(0, 1) > 0.5 ? 0xff6b6b : 0xffa07a 
        });
        const branchCount = Math.floor(rng.nextFloat(3, 7));
        for (let i = 0; i < branchCount; i++) {
          const height = rng.nextFloat(2, 5) * scale;
          const branchGeo = new THREE.CylinderGeometry(0.2 * scale, 0.4 * scale, height, 6);
          const branch = new THREE.Mesh(branchGeo, coralMaterial);
          branch.position.set(
            rng.nextFloat(-1, 1) * scale,
            height / 2,
            rng.nextFloat(-1, 1) * scale
          );
          branch.rotation.set(rng.nextFloat(-0.3, 0.3), 0, rng.nextFloat(-0.3, 0.3));
          branch.castShadow = true;
          group.add(branch);
        }
        break;
      }
      case 'plant': {
        // Kelp/seaweed
        const plantMaterial = new THREE.MeshStandardMaterial({ color: 0x228b22 });
        const leafCount = Math.floor(rng.nextFloat(4, 8));
        for (let i = 0; i < leafCount; i++) {
          const height = rng.nextFloat(3, 8) * scale;
          const leafGeo = new THREE.BoxGeometry(0.3 * scale, height, 0.1 * scale);
          const leaf = new THREE.Mesh(leafGeo, plantMaterial);
          leaf.position.set(
            rng.nextFloat(-0.5, 0.5) * scale,
            height / 2,
            rng.nextFloat(-0.5, 0.5) * scale
          );
          leaf.rotation.set(rng.nextFloat(-0.2, 0.2), rng.nextFloat(0, Math.PI * 2), 0);
          group.add(leaf);
        }
        break;
      }
      case 'rock': {
        // Underwater rock
        const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x696969 });
        const rockGeo = new THREE.DodecahedronGeometry(rng.nextFloat(1, 3) * scale, 1);
        const rock = new THREE.Mesh(rockGeo, rockMaterial);
        rock.scale.y = 0.6;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
        break;
      }
      case 'seaweed': {
        // Tall seaweed
        const seaweedMaterial = new THREE.MeshStandardMaterial({ 
          color: 0x2e8b57,
          side: THREE.DoubleSide 
        });
        const strandCount = Math.floor(rng.nextFloat(5, 10));
        for (let i = 0; i < strandCount; i++) {
          const height = rng.nextFloat(4, 10) * scale;
          const strandGeo = new THREE.PlaneGeometry(0.5 * scale, height);
          const strand = new THREE.Mesh(strandGeo, seaweedMaterial);
          strand.position.set(
            rng.nextFloat(-1, 1) * scale,
            height / 2,
            rng.nextFloat(-1, 1) * scale
          );
          strand.rotation.y = rng.nextFloat(0, Math.PI * 2);
          group.add(strand);
        }
        break;
      }
    }
    
    return group;
  }

  private loadChunk(chunkX: number, chunkZ: number): void {
    const key = this.getChunkKey(chunkX, chunkZ);
    
    // Check if already generated
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = this.generateChunkData(chunkX, chunkZ);
      this.chunks.set(key, chunk);
    }

    if (chunk.loaded) return;

    // Add islands to scene
    for (const island of chunk.islands) {
      if (island.mesh) {
        this.scene.add(island.mesh);
      }
    }

    // Add decorations to scene
    for (const decoration of chunk.decorations) {
      this.scene.add(decoration);
    }

    // Spawn creatures (only when first loading)
    if (!chunk.loaded) {
      for (const spawn of chunk.creatureSpawns) {
        if (this.onCreatureSpawn) {
          this.onCreatureSpawn(spawn.x, spawn.z);
        }
      }

      // Spawn shops
      for (const spawn of chunk.shopSpawns) {
        if (this.onShopSpawn) {
          this.onShopSpawn(spawn.x, spawn.z);
        }
      }
    }

    chunk.loaded = true;
    this.loadedChunks.add(key);
  }

  private unloadChunk(key: string): void {
    const chunk = this.chunks.get(key);
    if (!chunk || !chunk.loaded) return;

    // Remove islands from scene
    for (const island of chunk.islands) {
      if (island.mesh) {
        this.scene.remove(island.mesh);
      }
    }

    // Remove decorations from scene
    for (const decoration of chunk.decorations) {
      this.scene.remove(decoration);
    }

    chunk.loaded = false;
    this.loadedChunks.delete(key);
  }

  /**
   * Check if a position is inside any loaded island
   */
  isInsideIsland(x: number, z: number, margin: number = 20): boolean {
    for (const chunk of this.chunks.values()) {
      if (!chunk.loaded) continue;
      for (const island of chunk.islands) {
        const dx = island.position.x - x;
        const dz = island.position.z - z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < island.radius + margin) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Get all loaded islands
   */
  getLoadedIslands(): Island[] {
    const islands: Island[] = [];
    for (const chunk of this.chunks.values()) {
      if (chunk.loaded) {
        islands.push(...chunk.islands);
      }
    }
    return islands;
  }

  /**
   * Get view distance in world units
   */
  getViewDistanceWorld(): number {
    return this.config.viewDistance * this.config.chunkSize;
  }

  dispose(): void {
    for (const key of this.loadedChunks) {
      this.unloadChunk(key);
    }
    this.chunks.clear();
  }
}

