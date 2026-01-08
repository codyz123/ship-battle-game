import { SeededRandom, SimplexNoise } from '../utils/random';
import { WORLD_HALF } from '../utils/constants';
import { Island, IslandConfig } from './Island';

export interface WorldConfig {
  seed: number;
  islandCount: number;
  minIslandRadius: number;
  maxIslandRadius: number;
  shopCount: number;
  creatureCount: number;
  decorationCount: number;
}

export interface SpawnPoint {
  x: number;
  z: number;
  type: 'player' | 'ai' | 'creature' | 'shop' | 'decoration';
  decorationType?: 'coral' | 'plant' | 'chest' | 'anemone' | 'crashed_ship';
  scale?: number;
}

const DEFAULT_CONFIG: WorldConfig = {
  seed: Date.now(),
  islandCount: 10,
  minIslandRadius: 40,
  maxIslandRadius: 400, // Some islands can be very large
  shopCount: 3,
  creatureCount: 20,
  decorationCount: 40,
};

export class WorldGenerator {
  private config: WorldConfig;
  private rng: SeededRandom;
  private noise: SimplexNoise;
  private islands: IslandConfig[] = [];
  private spawnPoints: SpawnPoint[] = [];

  constructor(config: Partial<WorldConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.rng = new SeededRandom(this.config.seed);
    this.noise = new SimplexNoise(this.config.seed);
  }

  generate(): { islands: Island[]; spawnPoints: SpawnPoint[] } {
    this.generateIslands();
    this.generateSpawnPoints();
    this.generateDecorations();

    const islands = this.islands.map((config) => new Island(config));

    return {
      islands,
      spawnPoints: this.spawnPoints,
    };
  }

  private generateIslands(): void {
    this.islands = [];
    const margin = 200; // Keep islands away from world edge
    const minDistance = 150; // Minimum distance between islands (bigger gaps)

    for (let i = 0; i < this.config.islandCount; i++) {
      let attempts = 0;
      const maxAttempts = 50;

      while (attempts < maxAttempts) {
        const x = this.rng.nextFloat(-WORLD_HALF + margin, WORLD_HALF - margin);
        const z = this.rng.nextFloat(-WORLD_HALF + margin, WORLD_HALF - margin);
        const radius = this.rng.nextFloat(
          this.config.minIslandRadius,
          this.config.maxIslandRadius
        );

        // Check if this position is valid (not too close to other islands)
        let valid = true;
        for (const existing of this.islands) {
          const dx = existing.position!.x - x;
          const dz = existing.position!.z - z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < existing.radius + radius + minDistance) {
            valid = false;
            break;
          }
        }

        // Also keep away from center (player spawn area)
        const distFromCenter = Math.sqrt(x * x + z * z);
        if (distFromCenter < 250) {
          valid = false;
        }

        if (valid) {
          // Use noise to vary the height - reasonable heights
          const heightNoise = this.noise.fbm(x * 0.01, z * 0.01, 2);
          const baseHeight = 15 + radius * 0.15;
          const height = baseHeight + heightNoise * 10;

          this.islands.push({
            position: { x, y: 0, z },
            radius,
            height,
          });
          break;
        }

        attempts++;
      }
    }
  }

  private generateSpawnPoints(): void {
    this.spawnPoints = [];

    // Player spawn at center
    this.spawnPoints.push({ x: 0, z: 0, type: 'player' });

    // AI ship spawns - spread around the map
    const aiSpawnRadius = WORLD_HALF * 0.6;
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + this.rng.nextFloat(-0.3, 0.3);
      const dist = aiSpawnRadius + this.rng.nextFloat(-100, 100);
      const point = {
        x: Math.cos(angle) * dist,
        z: Math.sin(angle) * dist,
        type: 'ai' as const,
      };

      // Ensure not inside an island
      if (!this.isInsideAnyIsland(point.x, point.z)) {
        this.spawnPoints.push(point);
      } else {
        // Try to find nearby valid position
        for (let j = 0; j < 10; j++) {
          const offsetX = this.rng.nextFloat(-50, 50);
          const offsetZ = this.rng.nextFloat(-50, 50);
          if (!this.isInsideAnyIsland(point.x + offsetX, point.z + offsetZ)) {
            this.spawnPoints.push({
              x: point.x + offsetX,
              z: point.z + offsetZ,
              type: 'ai',
            });
            break;
          }
        }
      }
    }

    // Shop spawns - usually near islands
    for (let i = 0; i < this.config.shopCount; i++) {
      if (this.islands.length > 0) {
        const island = this.rng.pick(this.islands);
        const angle = this.rng.nextFloat(0, Math.PI * 2);
        const dist = island.radius + 30;
        
        this.spawnPoints.push({
          x: island.position!.x + Math.cos(angle) * dist,
          z: island.position!.z + Math.sin(angle) * dist,
          type: 'shop',
        });
      }
    }

    // Creature spawns - scattered around the map
    for (let i = 0; i < this.config.creatureCount; i++) {
      let attempts = 0;
      while (attempts < 20) {
        const x = this.rng.nextFloat(-WORLD_HALF * 0.8, WORLD_HALF * 0.8);
        const z = this.rng.nextFloat(-WORLD_HALF * 0.8, WORLD_HALF * 0.8);

        if (!this.isInsideAnyIsland(x, z)) {
          this.spawnPoints.push({ x, z, type: 'creature' });
          break;
        }
        attempts++;
      }
    }
  }

  private isInsideAnyIsland(x: number, z: number, margin: number = 20): boolean {
    for (const island of this.islands) {
      const dx = island.position!.x - x;
      const dz = island.position!.z - z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < island.radius + margin) {
        return true;
      }
    }
    return false;
  }

  private generateDecorations(): void {
    const decorationTypes: Array<'coral' | 'plant' | 'chest' | 'anemone' | 'crashed_ship'> = [
      'coral', 'coral', 'coral', // More common
      'plant', 'plant', 'plant',
      'anemone', 'anemone',
      'chest',
      'crashed_ship', // Rare
    ];

    // Generate decorations near islands (underwater feel)
    for (let i = 0; i < this.config.decorationCount; i++) {
      let attempts = 0;
      while (attempts < 20) {
        let x: number, z: number;
        
        // 70% chance to spawn near an island, 30% random location
        if (this.rng.nextFloat(0, 1) < 0.7 && this.islands.length > 0) {
          // Spawn near a random island
          const island = this.rng.pick(this.islands);
          const angle = this.rng.nextFloat(0, Math.PI * 2);
          const dist = island.radius + this.rng.nextFloat(20, 80);
          x = island.position!.x + Math.cos(angle) * dist;
          z = island.position!.z + Math.sin(angle) * dist;
        } else {
          // Random location
          x = this.rng.nextFloat(-WORLD_HALF * 0.9, WORLD_HALF * 0.9);
          z = this.rng.nextFloat(-WORLD_HALF * 0.9, WORLD_HALF * 0.9);
        }

        // Make sure it's not inside an island and not too close to player spawn
        const distFromCenter = Math.sqrt(x * x + z * z);
        if (!this.isInsideAnyIsland(x, z, 10) && distFromCenter > 80) {
          const decorationType = this.rng.pick(decorationTypes);
          const scale = this.rng.nextFloat(0.8, 1.5);
          
          this.spawnPoints.push({
            x,
            z,
            type: 'decoration',
            decorationType,
            scale,
          });
          break;
        }
        attempts++;
      }
    }
  }

  // Get the nearest valid position if the given position is inside an island
  getNearestValidPosition(x: number, z: number): { x: number; z: number } {
    if (!this.isInsideAnyIsland(x, z)) {
      return { x, z };
    }

    // Find the nearest island and push the point outside
    let nearestIsland: IslandConfig | null = null;
    let minDist = Infinity;

    for (const island of this.islands) {
      const dx = island.position!.x - x;
      const dz = island.position!.z - z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < minDist) {
        minDist = dist;
        nearestIsland = island;
      }
    }

    if (nearestIsland) {
      const angle = Math.atan2(z - nearestIsland.position!.z, x - nearestIsland.position!.x);
      const pushDist = nearestIsland.radius + 25;
      return {
        x: nearestIsland.position!.x + Math.cos(angle) * pushDist,
        z: nearestIsland.position!.z + Math.sin(angle) * pushDist,
      };
    }

    return { x, z };
  }

  getSeed(): number {
    return this.config.seed;
  }
}

