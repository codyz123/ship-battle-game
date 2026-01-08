import * as THREE from 'three';
import { SceneManager } from '../rendering/SceneManager';
import { CameraController } from '../rendering/CameraController';
import { ParticleSystem } from '../rendering/ParticleSystem';
import { assetLoader } from '../rendering/AssetLoader';
import { EntityManager } from '../core/EntityManager';
import { InputManager } from '../core/InputManager';
import { GameLoop } from './GameLoop';
import { GameState } from './GameState';
// WorldGenerator no longer needed - using ChunkManager for world generation
import { Ocean } from '../world/Ocean';
import { Island } from '../world/Island';
import { FogOfWar } from '../world/FogOfWar';
import { Ship } from '../entities/Ship';
import { Projectile } from '../entities/Projectile';
import { Creature } from '../entities/creatures/Creature';
import { SeaCrab } from '../entities/creatures/SeaCrab';
import { Octopus } from '../entities/creatures/Octopus';
import { GobblerFish } from '../entities/creatures/GobblerFish';
import { BossCreature } from '../entities/creatures/BossCreature';
import { Churn } from '../entities/creatures/Churn';
import { ShopKeeper } from '../entities/npcs/ShopKeeper';
import { Harbor } from '../entities/Harbor';
import { AISystem } from '../systems/AISystem';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { HUD } from '../ui/HUD';
import { InventoryMenu } from '../ui/InventoryMenu';
import { Reticle } from '../ui/Reticle';
import { FloatingHealthBarManager } from '../ui/FloatingHealthBar';
import { BossHealthBar } from '../ui/BossHealthBar';
import { BossNamePopup } from '../ui/BossNamePopup';
import { gameEvents } from '../core/EventBus';
import { soundManager, setPlayerPositionForAudio } from '../audio/SoundManager';
import { AI_SHIP_COUNT } from '../utils/constants';
import { BasicCannon } from '../equipment/weapons/BasicCannon';
import { Shotgun } from '../equipment/weapons/Shotgun';
import { Flamethrower } from '../equipment/weapons/Flamethrower';
import { LongCannon } from '../equipment/weapons/LongCannon';
import { Weapon, Engine } from '../equipment/Equipment';
import { BasicEngine } from '../equipment/engines/BasicEngine';
import { BurstEngine } from '../equipment/engines/BurstEngine';
import { SpeedEngine } from '../equipment/engines/SpeedEngine';

export class Game {
  // Core systems
  private sceneManager: SceneManager;
  private cameraController: CameraController;
  private entityManager: EntityManager;
  private inputManager: InputManager;
  private gameLoop: GameLoop;
  private gameState: GameState;
  
  // World
  private ocean: Ocean;
  private fogOfWar: FogOfWar;
  private islands: Island[] = [];
  
  // Fixed map size - all content spawns at initialization
  private readonly MAP_SIZE = 6000; // 6000x6000 unit map
  private readonly MAP_HALF = 3000; // Half of map size
  private readonly VIEW_DISTANCE = 3000; // Max render/fog distance
  
  // Entities
  private playerShip: Ship | null = null;
  private ships: Ship[] = [];
  private creatures: Creature[] = [];
  private bosses: BossCreature[] = [];
  private shops: ShopKeeper[] = [];
  private projectiles: Projectile[] = [];
  private harbors: Harbor[] = [];
  
  // Systems
  private aiSystem: AISystem;
  private physicsSystem: PhysicsSystem;
  private particleSystem: ParticleSystem;
  
  // UI
  private hud: HUD;
  private inventoryMenu: InventoryMenu;
  private reticle: Reticle;
  private floatingHealthBars!: FloatingHealthBarManager;
  private bossHealthBar!: BossHealthBar;
  private bossNamePopup!: BossNamePopup;
  
  // State
  private isInitialized: boolean = false;

  constructor(canvas: HTMLCanvasElement, uiLayer: HTMLElement) {
    // Initialize core systems
    this.sceneManager = new SceneManager(canvas);
    this.cameraController = new CameraController(this.sceneManager.camera);
    this.entityManager = new EntityManager(this.sceneManager.scene);
    this.inputManager = new InputManager();
    this.inputManager.setCamera(this.sceneManager.camera);
    
    this.gameState = new GameState();
    this.gameLoop = new GameLoop(
      this.update.bind(this),
      this.render.bind(this)
    );
    
    // Initialize world systems
    this.ocean = new Ocean();
    this.fogOfWar = new FogOfWar();
    
    // Initialize game systems
    this.aiSystem = new AISystem();
    this.physicsSystem = new PhysicsSystem();
    this.particleSystem = new ParticleSystem(this.sceneManager.scene);
    
    // Initialize UI
    this.hud = new HUD(uiLayer);
    this.inventoryMenu = new InventoryMenu(uiLayer);
    this.reticle = new Reticle(document.body);
    this.floatingHealthBars = new FloatingHealthBarManager(
      this.sceneManager.scene,
      this.sceneManager.camera
    );
    this.bossHealthBar = new BossHealthBar(uiLayer);
    this.bossNamePopup = new BossNamePopup(uiLayer);
    
    // Setup event listeners
    this.setupEvents();
  }

  async init(): Promise<void> {
    this.updateLoadingProgress(5, 'Loading assets...');
    
    // Preload 3D models from Ocean Assets Pack
    try {
      await assetLoader.preloadAll();
      this.updateLoadingProgress(15, 'Assets loaded!');
    } catch (error) {
      console.warn('Failed to preload some assets, using procedural models:', error);
    }
    
    this.updateLoadingProgress(20, 'Generating world...');
    
    // Set up view distance (fog and camera far plane)
    this.sceneManager.setViewDistance(this.VIEW_DISTANCE);
    
    // Add ocean to scene
    this.sceneManager.add(this.ocean.mesh);
    
    this.updateLoadingProgress(25, 'Generating islands...');
    
    // Generate ALL islands at startup (fixed map, no dynamic loading)
    this.generateAllIslands();
    
    this.updateLoadingProgress(40, 'Spawning ships...');
    
    // Spawn ships in safe locations (away from islands)
    await this.spawnShipsAwayFromIslands(this.islands);
    
    this.updateLoadingProgress(50, 'Spawning creatures...');
    
    // Spawn creatures in safe locations
    this.spawnAllCreatures();
    
    this.updateLoadingProgress(60, 'Spawning shops...');
    
    // Spawn shops near islands
    this.spawnAllShops();
    
    this.updateLoadingProgress(70, 'Spawning boss...');
    
    // Spawn boss (Churn the Assimilator) within eyesight of player
    this.spawnChurn(this.islands);
    
    this.updateLoadingProgress(80, 'Preparing combat systems...');
    
    // Setup game state
    this.gameState.setPlayerShip(this.playerShip!);
    this.gameState.setAllShips(this.ships);
    
    // Set player ship for inventory
    this.inventoryMenu.setShip(this.playerShip!);
    
    this.updateLoadingProgress(90, 'Finalizing...');
    
    // Position camera
    if (this.playerShip) {
      this.cameraController.setPosition(
        this.playerShip.position.x,
        100,
        this.playerShip.position.z + 100
      );
    }
    
    this.isInitialized = true;
    this.updateLoadingProgress(100, 'Ready!');
    
    // Hide loading screen after a brief delay
    setTimeout(() => {
      const loadingScreen = document.getElementById('loading-screen');
      if (loadingScreen) {
        loadingScreen.style.opacity = '0';
        loadingScreen.style.transition = 'opacity 0.5s ease';
        setTimeout(() => loadingScreen.remove(), 500);
      }
    }, 500);
  }

  private updateLoadingProgress(percent: number, text: string): void {
    const loaderBar = document.getElementById('loader-bar');
    const loadingText = document.querySelector('.loading-text');
    if (loaderBar) loaderBar.style.width = `${percent}%`;
    if (loadingText) loadingText.textContent = text;
  }

  /**
   * Check if a position is safe (not inside or too close to any island)
   */
  private isPositionSafe(x: number, z: number, islands: Island[], minDistance: number = 100): boolean {
    for (const island of islands) {
      const dx = x - island.position.x;
      const dz = z - island.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < island.radius + minDistance) {
        return false;
      }
    }
    return true;
  }

  /**
   * Find a safe spawn position away from all islands
   */
  private findSafeSpawnPosition(islands: Island[], centerX: number = 0, centerZ: number = 0, maxRadius: number = 500): { x: number; z: number } {
    const maxAttempts = 100;
    
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      // Try random positions in a circle around the center
      const angle = Math.random() * Math.PI * 2;
      const radius = 50 + Math.random() * maxRadius;
      const x = centerX + Math.cos(angle) * radius;
      const z = centerZ + Math.sin(angle) * radius;
      
      if (this.isPositionSafe(x, z, islands, 150)) {
        return { x, z };
      }
    }
    
    // Fallback: return center (shouldn't happen often with proper island density)
    console.warn('Could not find safe spawn position, using center');
    return { x: centerX, z: centerZ };
  }

  /**
   * Spawn ships at safe locations away from islands, each with their own harbor
   */
  private async spawnShipsAwayFromIslands(islands: Island[]): Promise<void> {
    const shipColors = [
      0x8b4513, // Brown
      0x4a4a4a, // Dark gray
      0x2c3e50, // Navy
      0x7b3f00, // Chocolate
      0x556b2f, // Olive
      0x8b0000, // Dark red
    ];
    
    const playerColor = 0x2ecc71; // Green for player
    const harborExclusionRadius = 150; // Size of exclusion zone

    // Find positions for all harbors first (spread around the map)
    const harborPositions: { x: number; z: number }[] = [];
    const totalShips = AI_SHIP_COUNT + 1; // +1 for player
    
    for (let i = 0; i < totalShips; i++) {
      const angle = (i / totalShips) * Math.PI * 2;
      const radius = 800 + Math.random() * 600; // Spread 800-1400 units from center
      const baseX = Math.cos(angle) * radius;
      const baseZ = Math.sin(angle) * radius;
      
      // Find safe position for harbor (away from islands and other harbors)
      const harborPos = this.findSafeHarborPosition(islands, harborPositions, baseX, baseZ, harborExclusionRadius);
      harborPositions.push(harborPos);
    }

    // Spawn player harbor and ship
    const playerHarborPos = harborPositions[0];
    const playerHarbor = new Harbor({
      position: { x: playerHarborPos.x, y: 0, z: playerHarborPos.z },
      ownerId: 'player-ship',
      ownerColor: playerColor,
      exclusionRadius: harborExclusionRadius,
    });
    playerHarbor.init();
    this.entityManager.add(playerHarbor);
    this.harbors.push(playerHarbor);

    // Spawn player ship at their harbor
    const playerSpawn = playerHarbor.getSpawnPosition();
    this.playerShip = new Ship({
      position: { x: playerSpawn.x, y: 0, z: playerSpawn.z },
      isPlayer: true,
      name: 'Captain',
      color: playerColor,
      lives: 3,
    });
    this.playerShip.setHarbor(playerHarbor.id);
    
    // Update harbor with actual ship ID
    playerHarbor.ownerId = this.playerShip.id;
    
    // Try to load external model for player
    try {
      const playerModel = await assetLoader.getPirateShip({ isPlayer: true, scale: 1 });
      this.playerShip.setExternalMesh(playerModel);
      console.log('Player ship: loaded external pirate ship model');
    } catch (e) {
      console.warn('Player ship: using procedural model (external failed)', e);
    }
    
    this.entityManager.add(this.playerShip);
    this.ships.push(this.playerShip);

    // Spawn AI ships at their harbors
    for (let i = 0; i < AI_SHIP_COUNT; i++) {
      const harborPos = harborPositions[i + 1];
      const shipColor = shipColors[i % shipColors.length];
      
      // Create harbor for this AI ship
      const harbor = new Harbor({
        position: { x: harborPos.x, y: 0, z: harborPos.z },
        ownerId: `ai-ship-${i}`,
        ownerColor: shipColor,
        exclusionRadius: harborExclusionRadius,
      });
      harbor.init();
      this.entityManager.add(harbor);
      this.harbors.push(harbor);
      
      // Spawn AI ship at their harbor
      const spawnPos = harbor.getSpawnPosition();
      const aiShip = new Ship({
        position: { x: spawnPos.x, y: 0, z: spawnPos.z },
        isPlayer: false,
        name: `Pirate ${i + 1}`,
        color: shipColor,
        lives: 3,
      });
      aiShip.setHarbor(harbor.id);
      
      // Update harbor with actual ship ID
      harbor.ownerId = aiShip.id;
      
      // Try to load external model for AI
      try {
        const aiModel = await assetLoader.getPirateShip({ isPlayer: false, scale: 1 });
        aiShip.setExternalMesh(aiModel);
      } catch (e) {
        console.warn(`AI ship: using procedural model`);
      }
      
      this.entityManager.add(aiShip);
      this.ships.push(aiShip);
      this.aiSystem.registerShip(aiShip);
      this.floatingHealthBars.addShip(aiShip);
    }
    
    console.log(`Spawned ${this.ships.length} ships with ${this.harbors.length} harbors`);
  }

  /**
   * Find a safe position for a harbor (away from islands and other harbors)
   */
  private findSafeHarborPosition(
    islands: Island[],
    existingHarbors: { x: number; z: number }[],
    baseX: number,
    baseZ: number,
    harborRadius: number
  ): { x: number; z: number } {
    const maxAttempts = 50;
    const minHarborSeparation = harborRadius * 3; // Harbors need lots of space between them
    
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const offsetX = (Math.random() - 0.5) * 400;
      const offsetZ = (Math.random() - 0.5) * 400;
      const x = baseX + offsetX;
      const z = baseZ + offsetZ;
      
      // Check map bounds
      if (x < -this.MAP_HALF + harborRadius * 2 || x > this.MAP_HALF - harborRadius * 2 ||
          z < -this.MAP_HALF + harborRadius * 2 || z > this.MAP_HALF - harborRadius * 2) {
        continue;
      }
      
      // Check distance from islands (harbor zone shouldn't overlap)
      let tooCloseToIsland = false;
      for (const island of islands) {
        const dx = island.position.x - x;
        const dz = island.position.z - z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < island.radius + harborRadius + 50) {
          tooCloseToIsland = true;
          break;
        }
      }
      if (tooCloseToIsland) continue;
      
      // Check distance from other harbors
      let tooCloseToHarbor = false;
      for (const harbor of existingHarbors) {
        const dx = harbor.x - x;
        const dz = harbor.z - z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < minHarborSeparation) {
          tooCloseToHarbor = true;
          break;
        }
      }
      if (tooCloseToHarbor) continue;
      
      return { x, z };
    }
    
    // Fallback to base position
    console.warn(`Could not find safe harbor position, using base: ${baseX}, ${baseZ}`);
    return { x: baseX, z: baseZ };
  }

  /**
   * Spawn a creature at the given position
   */
  private spawnCreatureAt(x: number, z: number): void {
    if (!this.isPositionSafe(x, z, this.islands, 50)) {
      return; // Don't spawn if too close to an island
    }
    
    const creatureType = Math.random();
    let creature: Creature;
    
    if (creatureType < 0.4) {
      creature = new SeaCrab({ position: { x, y: 0, z } });
    } else if (creatureType < 0.7) {
      creature = new Octopus({ position: { x, y: 0, z } });
    } else {
      creature = new GobblerFish({ position: { x, y: 0, z } });
    }
    
    this.entityManager.add(creature);
    this.creatures.push(creature);
    
    // Add floating health bar for creatures
    this.floatingHealthBars.addCreature(creature);
  }

  /**
   * Spawn a shop at the given position
   */
  private spawnShopAt(x: number, z: number): void {
    if (!this.isPositionSafe(x, z, this.islands, 30)) {
      return; // Don't spawn if too close to an island
    }
    
    const shop = new ShopKeeper({
      position: { x, y: 0, z },
      name: `Trader's Post`,
    });
    this.entityManager.add(shop);
    this.shops.push(shop);
  }
  
  /**
   * Generate all islands for the fixed-size map at initialization
   */
  private generateAllIslands(): void {
    const minRadius = 50;
    const maxRadius = 400; // Reduced to leave room for Churn's 800-radius whirlpool
    const islandCount = 20; // Number of islands on the map
    const playerSafeZone = 400; // No islands within this radius of origin
    
    console.log(`Generating ${islandCount} islands for ${this.MAP_SIZE}x${this.MAP_SIZE} map...`);
    
    for (let i = 0; i < islandCount; i++) {
      // Find a position that doesn't overlap with existing islands
      let attempts = 0;
      const maxAttempts = 50;
      
      while (attempts < maxAttempts) {
        // Random position within map bounds (with margin)
        const margin = maxRadius + 100;
        const x = -this.MAP_HALF + margin + Math.random() * (this.MAP_SIZE - 2 * margin);
        const z = -this.MAP_HALF + margin + Math.random() * (this.MAP_SIZE - 2 * margin);
        
        // Check distance from origin (player spawn area)
        const distFromOrigin = Math.sqrt(x * x + z * z);
        if (distFromOrigin < playerSafeZone) {
          attempts++;
          continue;
        }
        
        // Determine island size (variety of sizes)
        const sizeRoll = Math.random();
        let radius: number;
        if (sizeRoll < 0.1) {
          radius = maxRadius * (0.7 + Math.random() * 0.3); // 10% huge
        } else if (sizeRoll < 0.3) {
          radius = maxRadius * (0.4 + Math.random() * 0.3); // 20% large
        } else if (sizeRoll < 0.6) {
          radius = maxRadius * (0.2 + Math.random() * 0.2); // 30% medium
        } else {
          radius = minRadius + Math.random() * (maxRadius * 0.2 - minRadius); // 40% small
        }
        
        // Check overlap with existing islands (including buffer)
        let overlaps = false;
        for (const existing of this.islands) {
          const dx = existing.position.x - x;
          const dz = existing.position.z - z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          const minDist = existing.radius + radius + 100; // 100 unit buffer between islands
          
          if (dist < minDist) {
            overlaps = true;
            break;
          }
        }
        
        if (!overlaps) {
          // Create the island
          const height = 15 + radius * 0.12 + (Math.random() - 0.5) * 10;
          const island = new Island({
            position: { x, y: 0, z },
            radius,
            height,
          });
          island.init();
          this.islands.push(island);
          
          if (island.mesh) {
            this.sceneManager.add(island.mesh);
          }
          
          break;
        }
        
        attempts++;
      }
    }
    
    console.log(`Generated ${this.islands.length} islands`);
  }
  
  /**
   * Spawn all creatures at initialization
   */
  private spawnAllCreatures(): void {
    const creatureCount = 15; // Number of creatures on the map
    
    for (let i = 0; i < creatureCount; i++) {
      // Find a safe position
      const pos = this.findSafeSpawnPosition(
        this.islands,
        (Math.random() - 0.5) * this.MAP_SIZE * 0.8,
        (Math.random() - 0.5) * this.MAP_SIZE * 0.8,
        this.MAP_HALF * 0.8
      );
      
      this.spawnCreatureAt(pos.x, pos.z);
    }
    
    console.log(`Spawned ${this.creatures.length} creatures`);
  }
  
  /**
   * Spawn all shops at initialization (near islands)
   */
  private spawnAllShops(): void {
    // Spawn shops near some islands
    const shopCount = Math.min(5, Math.floor(this.islands.length * 0.3));
    const usedIslands = new Set<number>();
    
    for (let i = 0; i < shopCount; i++) {
      // Pick a random island that doesn't have a shop yet
      let islandIdx = Math.floor(Math.random() * this.islands.length);
      let attempts = 0;
      while (usedIslands.has(islandIdx) && attempts < 20) {
        islandIdx = Math.floor(Math.random() * this.islands.length);
        attempts++;
      }
      
      if (usedIslands.has(islandIdx)) continue;
      usedIslands.add(islandIdx);
      
      const island = this.islands[islandIdx];
      const angle = Math.random() * Math.PI * 2;
      const dist = island.radius + 50 + Math.random() * 50;
      const x = island.position.x + Math.cos(angle) * dist;
      const z = island.position.z + Math.sin(angle) * dist;
      
      this.spawnShopAt(x, z);
    }
    
    console.log(`Spawned ${this.shops.length} shops`);
  }

  /**
   * Check if a position is safe for Churn (no islands within whirlpool radius)
   */
  private isPositionSafeForChurn(x: number, z: number, islands: Island[], whirlpoolRadius: number): boolean {
    for (const island of islands) {
      const dx = island.position.x - x;
      const dz = island.position.z - z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      // Churn's whirlpool must not overlap with any island
      if (dist < whirlpoolRadius + island.radius + 50) {
        return false;
      }
    }
    return true;
  }

  /**
   * Spawn Churn the Assimilator boss within eyesight of player but not too close
   */
  private spawnChurn(islands: Island[]): void {
    if (!this.playerShip) return;
    
    // Churn's whirlpool is 800 units - need to find a spot where the entire whirlpool is clear
    const whirlpoolRadius = 800;
    
    // Find a safe spawn position - further from player to have room for whirlpool
    const minDist = whirlpoolRadius + 100; // At least whirlpool radius + buffer from player
    const maxDist = whirlpoolRadius + 400;
    const maxAttempts = 100;
    
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * (maxDist - minDist);
      const x = this.playerShip.position.x + Math.cos(angle) * dist;
      const z = this.playerShip.position.z + Math.sin(angle) * dist;
      
      // Check if Churn's ENTIRE whirlpool area is clear of islands
      if (this.isPositionSafeForChurn(x, z, islands, whirlpoolRadius)) {
        const churn = new Churn({
          position: { x, y: 0, z },
        });
        churn.init();
        this.entityManager.add(churn);
        this.bosses.push(churn);
        this.creatures.push(churn); // Also add to creatures for physics
        
        console.log(`Spawned Churn the Assimilator at (${x.toFixed(0)}, ${z.toFixed(0)}) - whirlpool clear of islands`);
        return;
      }
    }
    
    // Fallback: try spawning further away from player
    console.warn('Could not find safe spawn for Churn near player, trying further away...');
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 1500 + Math.random() * 1000; // Much further from player
      const x = this.playerShip.position.x + Math.cos(angle) * dist;
      const z = this.playerShip.position.z + Math.sin(angle) * dist;
      
      // Keep within map bounds
      const clampedX = Math.max(-this.MAP_HALF + whirlpoolRadius, Math.min(this.MAP_HALF - whirlpoolRadius, x));
      const clampedZ = Math.max(-this.MAP_HALF + whirlpoolRadius, Math.min(this.MAP_HALF - whirlpoolRadius, z));
      
      if (this.isPositionSafeForChurn(clampedX, clampedZ, islands, whirlpoolRadius)) {
        const churn = new Churn({
          position: { x: clampedX, y: 0, z: clampedZ },
        });
        churn.init();
        this.entityManager.add(churn);
        this.bosses.push(churn);
        this.creatures.push(churn);
        
        console.log(`Spawned Churn the Assimilator at (${clampedX.toFixed(0)}, ${clampedZ.toFixed(0)}) - fallback position`);
        return;
      }
    }
    
    // Last resort: spawn anyway but log warning
    console.error('Could not find ANY safe spawn for Churn - spawning anyway, may overlap islands');
    const angle = Math.random() * Math.PI * 2;
    const churn = new Churn({
      position: {
        x: this.playerShip.position.x + Math.cos(angle) * 1500,
        y: 0,
        z: this.playerShip.position.z + Math.sin(angle) * 1500,
      },
    });
    churn.init();
    this.entityManager.add(churn);
    this.bosses.push(churn);
    this.creatures.push(churn);
  }

  private setupEvents(): void {
    // Handle projectile creation with sound
    gameEvents.on<{ ownerId: string; x: number; z: number; angle: number }>('projectile:fired', (data) => {
      if (!data) return;
      soundManager.play('cannon_fire', { volume: 0.6, position: { x: data.x, z: data.z } });
    });
    
    // Handle projectile hits
    gameEvents.on<{ targetId: string; damage: number }>('projectile:hit', (data) => {
      if (!data) return;
      
      // Find the target and emit hit particles
      const target = this.ships.find(s => s.id === data.targetId);
      if (target) {
        soundManager.play('hit', { position: { x: target.position.x, z: target.position.z } });
        this.particleSystem.emitSplash(target.position.clone(), 0.5);
      }
    });
    
    // Handle ship damage
    gameEvents.on<{ entityId: string; damage: number }>('ship:damaged', (data) => {
      if (!data) return;
      const ship = this.ships.find(s => s.id === data.entityId);
      if (ship) {
        // Camera shake for player
        if (ship.isPlayer) {
          this.cameraController.shake(data.damage * 0.1, 0.2);
        }
      }
    });
    
    // Handle ship destruction (final death, no lives left)
    gameEvents.on<{ entityId: string; isPlayer: boolean; finalDeath?: boolean }>('ship:destroyed', (data) => {
      if (!data) return;
      
      const ship = this.ships.find(s => s.id === data.entityId);
      if (ship) {
        soundManager.play('ship_destroyed', { position: { x: ship.position.x, z: ship.position.z } });
        this.particleSystem.emitExplosion(ship.position.clone(), 2);
        
        // Hide ship mesh
        if (ship.mesh) {
          ship.mesh.visible = false;
        }
      }
    });
    
    // Handle ship death (with lives remaining - will respawn)
    gameEvents.on<{ entityId: string; isPlayer: boolean; livesRemaining: number; harborId: string | null }>('ship:died', (data) => {
      if (!data) return;
      
      const ship = this.ships.find(s => s.id === data.entityId);
      if (ship) {
        soundManager.play('ship_destroyed', { position: { x: ship.position.x, z: ship.position.z } });
        this.particleSystem.emitExplosion(ship.position.clone(), 2);
        
        // Hide ship temporarily
        if (ship.mesh) {
          ship.mesh.visible = false;
        }
        
        // Find the ship's harbor and respawn after a delay
        const harbor = this.harbors.find(h => h.id === data.harborId);
        if (harbor) {
          setTimeout(() => {
            const spawnPos = harbor.getSpawnPosition();
            ship.respawn(spawnPos.x, spawnPos.z);
            console.log(`${ship.name} respawned at harbor with ${data.livesRemaining} lives remaining`);
          }, 2000); // 2 second respawn delay
        } else {
          console.warn(`No harbor found for ship ${data.entityId}`);
        }
      }
    });
    
    // Handle creature deaths
    gameEvents.on<{ creatureId: string; position: { x: number; z: number } }>('creature:killed', (data) => {
      if (!data) return;
      soundManager.play('explosion', { volume: 0.5, position: data.position });
      this.particleSystem.emitSplash(new THREE.Vector3(data.position.x, 0, data.position.z), 1.5);
    });
    
    // Handle ability usage
    gameEvents.on('ability:used', () => {
      soundManager.play('ability_activate');
    });
    
    // Handle projectile splash (when projectile hits water)
    gameEvents.on<{ x: number; z: number; intensity: number }>('projectile:splash', (data) => {
      if (!data) return;
      soundManager.play('splash', { volume: 0.4, position: { x: data.x, z: data.z } });
      this.particleSystem.emitSplash(
        new THREE.Vector3(data.x, 0, data.z),
        data.intensity * 1.5
      );
    });
    
    // Handle projectile smoke trail
    gameEvents.on<{ x: number; y: number; z: number; scale: number; type: string }>('projectile:smoke', (data) => {
      if (!data) return;
      this.particleSystem.emitSmokeTrail(data.x, data.y, data.z, data.scale);
    });
    
    // Handle projectile explosion (when projectile hits island)
    gameEvents.on<{ x: number; y: number; z: number; scale: number }>('projectile:explode', (data) => {
      if (!data) return;
      soundManager.play('explosion', { volume: 0.7, position: { x: data.x, z: data.z } });
      this.particleSystem.emitExplosion(
        new THREE.Vector3(data.x, data.y, data.z),
        data.scale * 1.5
      );
    });
    
    // Handle boss combat start (show name popup and health bar)
    gameEvents.on<{ bossId: string; bossName: string }>('boss:combat_start', (data) => {
      if (!data) return;
      const boss = this.bosses.find(b => b.id === data.bossId);
      if (boss) {
        this.bossNamePopup.show(data.bossName);
        this.bossHealthBar.show(boss);
      }
    });
    
    // Handle boss combat end (hide health bar)
    gameEvents.on<{ bossId: string }>('boss:combat_end', (data) => {
      if (!data) return;
      const currentBoss = this.bossHealthBar.getCurrentBoss();
      if (currentBoss && currentBoss.id === data.bossId) {
        this.bossHealthBar.hide();
      }
    });
    
    // Handle boss death
    gameEvents.on<{ bossId: string; bossName: string; position: { x: number; z: number }; lootValue: number }>('boss:killed', (data) => {
      if (!data) return;
      console.log(`${data.bossName} has been defeated!`);
      soundManager.play('explosion', { volume: 1.0, position: data.position });
      this.particleSystem.emitExplosion(new THREE.Vector3(data.position.x, 5, data.position.z), 4);
      this.bossHealthBar.hide();
      
      // Show victory message
      this.hud.showMessage(`${data.bossName} DEFEATED!`, 5000);
    });
    
    // Handle boss instant kill
    gameEvents.on<{ bossId: string; victimId: string }>('boss:instant_kill', (data) => {
      if (!data) return;
      const victim = this.ships.find(s => s.id === data.victimId);
      if (victim && victim.isPlayer) {
        this.hud.showMessage('CONSUMED BY THE ASSIMILATOR', 3000);
      }
    });
    
    // Handle tentacle spawned - add meshes to scene
    gameEvents.on<{ x: number; z: number; ownerId: string; tentacleMesh?: THREE.Group; bubbleMesh?: THREE.Group }>('tentacle:spawned', (data) => {
      if (!data) return;
      
      // Add tentacle mesh to scene
      if (data.tentacleMesh) {
        this.sceneManager.add(data.tentacleMesh);
      }
      
      // Add bubble mesh to scene (for warning effect)
      if (data.bubbleMesh) {
        this.sceneManager.add(data.bubbleMesh);
      }
    });
    
    // Handle tentacle strike
    gameEvents.on<{ x: number; z: number; splashRadius: number; ownerId: string }>('tentacle:strike', (data) => {
      if (!data) return;
      soundManager.play('splash', { volume: 1.0, position: { x: data.x, z: data.z } });
      this.particleSystem.emitTentacleSplash(new THREE.Vector3(data.x, 0, data.z), 1.5);
      this.particleSystem.emitWaveRipple(new THREE.Vector3(data.x, 0, data.z), data.splashRadius);
      
      // Screen shake if player is nearby
      if (this.playerShip) {
        const dx = this.playerShip.position.x - data.x;
        const dz = this.playerShip.position.z - data.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 100) {
          this.cameraController.shake(0.3 * (1 - dist / 100), 0.3);
        }
      }
    });
    
    // Handle tentacle hit
    gameEvents.on<{ shipId: string; damage: number; x: number; z: number }>('tentacle:hit', (data) => {
      if (!data) return;
      soundManager.play('hit', { volume: 1.0, position: { x: data.x, z: data.z } });
      
      const ship = this.ships.find(s => s.id === data.shipId);
      if (ship && ship.isPlayer) {
        this.cameraController.shake(0.8, 0.5);
        this.hud.showMessage('TENTACLE STRIKE!', 1500);
      }
    });
    
    // Handle creature projectile (octopus rocks, etc.)
    gameEvents.on<{ type: string; x: number; y: number; z: number; targetX: number; targetZ: number; damage: number; speed: number; owner: Creature }>('creature:projectile', (data) => {
      if (!data) return;
      
      // Create a rock projectile
      const projectile = new Projectile({
        position: { x: data.x, y: data.y, z: data.z },
        targetX: data.targetX,
        targetZ: data.targetZ,
        targetY: 2, // Aim slightly above water
        speed: data.speed,
        damage: data.damage,
        range: 200, // Max range for creature projectiles
        type: 'rock',
        ownerId: data.owner.id,
      });
      
      // Let EntityManager handle init() and adding mesh to scene
      // (Don't manually call init() or sceneManager.add() - that causes duplicate meshes)
      this.entityManager.add(projectile);
      this.projectiles.push(projectile);
      
      // Play rock launch sound
      soundManager.play('cannon_fire', { volume: 0.5, position: { x: data.x, z: data.z } });
    });
    
    // Handle pause toggle with P key
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'p') {
        if (this.gameState.phase === 'playing') {
          this.gameState.pause();
          this.showPauseOverlay();
        } else if (this.gameState.phase === 'paused') {
          this.gameState.resume();
          this.hidePauseOverlay();
        }
      }
    });
    
    // Handle inventory open/close
    gameEvents.on('ui:closeInventory', () => {
      this.inputManager.setEnabled(true);
    });
    
    gameEvents.on('ui:openInventory', () => {
      if (!this.inventoryMenu.isVisible()) {
        this.inputManager.setEnabled(false);
      }
    });
    
    // Handle game over
    gameEvents.on<{ winner: string }>('game:over', (data) => {
      if (!data) return;
      setTimeout(() => {
        this.showGameOver(data.winner);
      }, 1000);
    });
  }

  private pauseOverlay: HTMLElement | null = null;

  private showPauseOverlay(): void {
    if (this.pauseOverlay) return;
    
    this.pauseOverlay = document.createElement('div');
    this.pauseOverlay.id = 'pause-overlay';
    this.pauseOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.6);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      z-index: 999;
      font-family: 'Cinzel', serif;
    `;
    
    const title = document.createElement('h1');
    title.textContent = 'PAUSED';
    title.style.cssText = `
      font-size: 3rem;
      color: #d4af37;
      text-shadow: 0 0 20px rgba(212, 175, 55, 0.5);
      margin-bottom: 1rem;
    `;
    this.pauseOverlay.appendChild(title);
    
    const hint = document.createElement('p');
    hint.textContent = 'Press P to resume';
    hint.style.cssText = `
      font-size: 1.2rem;
      color: rgba(255, 255, 255, 0.7);
    `;
    this.pauseOverlay.appendChild(hint);
    
    document.body.appendChild(this.pauseOverlay);
  }

  private hidePauseOverlay(): void {
    if (this.pauseOverlay) {
      this.pauseOverlay.remove();
      this.pauseOverlay = null;
    }
  }

  private showGameOver(winner: string): void {
    // Exit pointer lock so player can interact with buttons
    this.inputManager.exitPointerLock();
    
    const isVictory = this.gameState.phase === 'victory';
    
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.8);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      font-family: 'Cinzel', serif;
    `;
    
    const title = document.createElement('h1');
    title.textContent = isVictory ? 'VICTORY!' : 'DEFEATED';
    title.style.cssText = `
      font-size: 4rem;
      color: ${isVictory ? '#d4af37' : '#c0392b'};
      text-shadow: 0 0 30px ${isVictory ? 'rgba(212, 175, 55, 0.5)' : 'rgba(192, 57, 43, 0.5)'};
      margin-bottom: 1rem;
    `;
    overlay.appendChild(title);
    
    const subtitle = document.createElement('p');
    subtitle.textContent = isVictory 
      ? 'You have conquered the high seas!' 
      : `${winner} has claimed victory.`;
    subtitle.style.cssText = `
      font-size: 1.5rem;
      color: rgba(255, 255, 255, 0.8);
      margin-bottom: 2rem;
    `;
    overlay.appendChild(subtitle);
    
    const stats = document.createElement('p');
    stats.textContent = `Time: ${this.gameState.getGameTime()} | Ships Eliminated: ${this.gameState.eliminatedCount}`;
    stats.style.cssText = `
      font-size: 1rem;
      color: rgba(255, 255, 255, 0.6);
      margin-bottom: 2rem;
    `;
    overlay.appendChild(stats);
    
    const restartBtn = document.createElement('button');
    restartBtn.textContent = 'Play Again';
    restartBtn.style.cssText = `
      font-family: 'Cinzel', serif;
      font-size: 1.2rem;
      padding: 15px 40px;
      background: linear-gradient(180deg, #d4af37 0%, #b8860b 100%);
      border: none;
      border-radius: 8px;
      color: #1a1a1a;
      cursor: pointer;
      text-transform: uppercase;
      letter-spacing: 2px;
    `;
    restartBtn.onclick = () => location.reload();
    overlay.appendChild(restartBtn);
    
    document.body.appendChild(overlay);
  }

  start(): void {
    if (!this.isInitialized) {
      console.error('Game not initialized. Call init() first.');
      return;
    }
    
    this.gameState.startGame();
    this.gameLoop.start();
    
    // Start ambient ocean sound
    soundManager.play('ambient_ocean');
    
    this.hud.showMessage('Set sail for adventure!', 3000);
  }

  private update(deltaTime: number): void {
    if (!this.gameState.isPlaying()) return;
    if (this.inventoryMenu.isVisible()) return;
    
    // Update player position for proximity-based audio
    if (this.playerShip) {
      setPlayerPositionForAudio(this.playerShip.position.x, this.playerShip.position.z);
      
      // Physics uses the static islands list (no chunk loading)
      this.physicsSystem.setIslands(this.islands);
      this.physicsSystem.setHarbors(this.harbors);
      
      // Update targetable objects for 3D aiming (only nearby islands for performance)
      const targetableObjects: THREE.Object3D[] = [];
      const maxTargetDist = 400;
      const px = this.playerShip.position.x;
      const pz = this.playerShip.position.z;
      
      for (const island of this.islands) {
        if (island.mesh) {
          const dx = island.position.x - px;
          const dz = island.position.z - pz;
          if (dx * dx + dz * dz < (maxTargetDist + island.radius) ** 2) {
            targetableObjects.push(island.mesh);
          }
        }
      }
      
      // Add ships and creatures (always - they're small)
      for (const ship of this.ships) {
        if (!ship.isPlayer && ship.mesh && !ship.isDestroyed) {
          targetableObjects.push(ship.mesh);
        }
      }
      for (const creature of this.creatures) {
        if (creature.mesh && !creature.isDestroyed) {
          targetableObjects.push(creature.mesh);
        }
      }
      
      this.inputManager.setTargetableObjects(targetableObjects);
    }
    
    // Update game state
    this.gameState.update(deltaTime);
    
    // Handle player input
    this.handleInput(deltaTime);
    
    // Process pending projectiles from ships
    for (const ship of this.ships) {
      while (ship.pendingProjectiles.length > 0) {
        const projectile = ship.pendingProjectiles.shift()!;
        this.entityManager.add(projectile);
        this.projectiles.push(projectile);
      }
    }
    
    // Update AI
    this.aiSystem.update(deltaTime, this.ships, this.entityManager.getAll());
    
    // Update entities
    this.entityManager.update(deltaTime);
    
    // Update ocean - follow player for infinite water
    if (this.playerShip) {
      this.ocean.update(deltaTime, this.playerShip.position.x, this.playerShip.position.z);
    } else {
      this.ocean.update(deltaTime);
    }
    
    // Update whirlpool effect on water surface
    if (this.bosses.length > 0 && this.bosses[0] instanceof Churn) {
      const churn = this.bosses[0] as Churn;
      // Whirlpool depth should match Churn's funnel (40 units in local space * 3 scale = 120 world units)
      this.ocean.setWhirlpool(churn.position.x, churn.position.z, churn.whirlpoolRadius, 120, true);
    } else {
      this.ocean.setWhirlpool(0, 0, 0, 0, false);
    }
    
    // Update physics
    this.physicsSystem.update(
      this.ships,
      this.projectiles.filter((p) => !p.isDestroyed),
      this.creatures,
      deltaTime
    );
    
    // Update bosses and their environmental effects
    this.updateBosses(deltaTime);
    
    // Clean up destroyed projectiles
    this.projectiles = this.projectiles.filter((p) => !p.isDestroyed);
    this.creatures = this.creatures.filter((c) => !c.isDestroyed);
    this.bosses = this.bosses.filter((b) => !b.isDestroyed);
    
    // Emit wake effects for moving ships and creatures
    this.emitWakeEffects();
    
    // Update particles
    this.particleSystem.update(deltaTime);
    
    // Update fog of war
    if (this.playerShip) {
      this.fogOfWar.reveal(
        this.playerShip.position.x,
        this.playerShip.position.z,
        120
      );
    }
    
    // Update camera
    if (this.playerShip) {
      this.cameraController.update(
        this.playerShip.position.x,
        this.playerShip.position.z,
        this.playerShip.rotation,
        this.playerShip.velocity.x,
        this.playerShip.velocity.z
      );
    }
    
    // Update floating health bars for enemy ships
    this.floatingHealthBars.update();
    
    // Update HUD
    if (this.playerShip) {
      this.hud.update(
        this.playerShip,
        this.ships,
        this.fogOfWar,
        this.islands,
        this.creatures
      );
      
      // Update reticle cooldown
      const currentTime = performance.now() / 1000;
      const cooldownProgress = this.playerShip.weapon.getCooldownProgress(currentTime);
      this.reticle.updateCooldown(cooldownProgress);
    }
    
    // Clear one-frame inputs
    this.inputManager.update();
  }

  /**
   * Update all boss creatures and their special effects
   */
  private updateBosses(deltaTime: number): void {
    for (const boss of this.bosses) {
      if (boss.isDestroyed) continue;
      
      // Check combat range with player
      if (this.playerShip && !this.playerShip.isDestroyed) {
        boss.checkCombatRange(this.playerShip);
      }
      
      // Update multi-target tracking for Churn (attacks all ships in whirlpool)
      if (boss instanceof Churn) {
        boss.updateActiveTargets(this.ships);
      }
      
      // Apply environmental effects (whirlpool, etc.) to all ships
      boss.applyEnvironmentalEffects(this.ships, deltaTime);
      // Note: Tentacle meshes are added via the 'tentacle:spawned' event handler
    }
    
    // Update boss health bar
    this.bossHealthBar.update();
  }

  // Wake emission throttling
  private wakeEmitCounter: number = 0;
  
  /**
   * Emit wake effects behind moving ships and creatures
   */
  private emitWakeEffects(): void {
    // Throttle wake emission to every 2-3 frames for performance
    this.wakeEmitCounter++;
    if (this.wakeEmitCounter % 2 !== 0) return;
    
    // Emit wake for ships
    for (const ship of this.ships) {
      if (ship.isDestroyed || ship.isRespawning) continue;
      
      const speed = ship.velocity.length();
      if (speed > 5) {
        // Ship wake - wider spread
        this.particleSystem.emitWake(
          ship.position.x,
          ship.position.z,
          ship.velocity.x,
          ship.velocity.z,
          speed,
          12 // Ship width
        );
      }
    }
    
    // Emit wake for creatures (not bosses like Churn which are stationary)
    for (const creature of this.creatures) {
      if (creature.isDestroyed) continue;
      
      // Skip Churn and other stationary bosses
      if (creature instanceof Churn) continue;
      
      const speed = creature.velocity.length();
      if (speed > 3) {
        // Creature wake - smaller spread
        this.particleSystem.emitWake(
          creature.position.x,
          creature.position.z,
          creature.velocity.x,
          creature.velocity.z,
          speed,
          creature.collisionRadius * 1.5 // Scale with creature size
        );
      }
    }
  }

  // Available weapons for player
  private playerWeapons: Weapon[] = [];
  private currentWeaponIndex: number = 0;
  
  // Available engines for player
  private playerEngines: Engine[] = [];
  private currentEngineIndex: number = 0;

  private handleInput(deltaTime: number): void {
    if (!this.playerShip || this.playerShip.isDestroyed) return;
    
    const input = this.inputManager.getState();
    
    // FPS mode: apply mouse delta to camera and manage pointer lock
    if (this.cameraController.fpsMode) {
      // Only apply mouse delta when pointer is locked
      if (this.inputManager.isPointerLocked()) {
        this.cameraController.applyMouseDelta(input.mouseDeltaX, input.mouseDeltaY);
      }
      
      // Request pointer lock on click if not already locked
      if (input.firing && !this.inputManager.isPointerLocked()) {
        console.log('Requesting pointer lock...');
        this.inputManager.requestPointerLock();
      }
    }
    
    // Weapon switching (1, 2, 3)
    if (input.weaponSelect !== null) {
      this.switchWeapon(input.weaponSelect);
    }
    
    // Engine switching (E key)
    if (input.engineSwitch) {
      this.cycleEngine();
    }
    
    // Movement
    if (input.forward) {
      this.playerShip.accelerate(deltaTime);
    }
    if (input.backward) {
      this.playerShip.decelerate(deltaTime);
    }
    // Fixed: left turns left, right turns right
    if (input.left) {
      this.playerShip.turnRight(deltaTime);
    }
    if (input.right) {
      this.playerShip.turnLeft(deltaTime);
    }
    
    // Get aim target based on camera mode
    let aimX: number, aimY: number, aimZ: number;
    if (this.cameraController.fpsMode) {
      // FPS mode: aim where camera ray hits water
      const aimTarget = this.cameraController.getAimTarget(
        this.playerShip.position.x,
        this.playerShip.position.z
      );
      aimX = aimTarget.x;
      aimY = aimTarget.y;
      aimZ = aimTarget.z;
    } else {
      // Third-person mode: aim at mouse world position
      aimX = input.mouseWorldX;
      aimY = input.mouseWorldY;
      aimZ = input.mouseWorldZ;
    }
    
    // Update weapon rotation to face aim target
    this.playerShip.setWeaponTargetAngle(aimX, aimZ);
    
    // Firing - allow firing whether pointer is locked or not
    if (input.firing) {
      this.playerShip.fire(aimX, aimY, aimZ);
    }
    
    // Abilities
    if (input.shiftAbility) {
      this.playerShip.useAbility('shift');
    }
    if (input.spaceAbility) {
      this.playerShip.useAbility('space');
    }
  }

  private switchWeapon(slot: number): void {
    if (!this.playerShip) return;
    
    // Initialize weapons if not done yet
    if (this.playerWeapons.length === 0) {
      this.playerWeapons = [
        new BasicCannon(),
        new Shotgun(),
        new Flamethrower(),
        new LongCannon(),
      ];
    }
    
    const weaponIndex = slot - 1; // Convert 1-4 to 0-3
    if (weaponIndex >= 0 && weaponIndex < this.playerWeapons.length) {
      if (this.currentWeaponIndex !== weaponIndex) {
        this.currentWeaponIndex = weaponIndex;
        this.playerShip.equipWeapon(this.playerWeapons[weaponIndex]);
        
        const weaponName = this.playerWeapons[weaponIndex].name;
        this.hud.showMessage(`Equipped: ${weaponName}`, 1500);
        soundManager.play('ability_activate');
      }
    }
  }

  private cycleEngine(): void {
    if (!this.playerShip) return;
    
    // Initialize engines if not done yet
    if (this.playerEngines.length === 0) {
      this.playerEngines = [
        new BasicEngine(),
        new BurstEngine(),
        new SpeedEngine(),
      ];
    }
    
    // Cycle to next engine
    this.currentEngineIndex = (this.currentEngineIndex + 1) % this.playerEngines.length;
    this.playerShip.equipEngine(this.playerEngines[this.currentEngineIndex]);
    
    const engineName = this.playerEngines[this.currentEngineIndex].name;
    this.hud.showMessage(`Engine: ${engineName}`, 1500);
    soundManager.play('ability_activate');
  }

  private render(): void {
    // Update sky dome to follow camera so it's always surrounding the player
    this.sceneManager.updateSkyPosition();
    this.sceneManager.render();
  }

  dispose(): void {
    this.gameLoop.stop();
    this.entityManager.clear();
    this.ocean.dispose();
    this.particleSystem.dispose();
    this.sceneManager.dispose();
    this.inputManager.dispose();
    this.hud.dispose();
    this.reticle.dispose();
    soundManager.stopAll();
  }
}

