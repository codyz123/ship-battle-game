import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Manages loading and caching of 3D models from the Ocean Assets Pack
 */
export class AssetLoader {
  private static instance: AssetLoader;
  private gltfLoader: GLTFLoader;
  private modelCache: Map<string, THREE.Group> = new Map();
  private loadingPromises: Map<string, Promise<THREE.Group>> = new Map();
  private textureLoader: THREE.TextureLoader;
  private sharedTexture: THREE.Texture | null = null;

  // Available models from the Ocean Assets Pack
  static readonly MODELS = {
    PIRATE_SHIP: '/models/ocean-pack/pirate_ship.glb',
    SMALL_BOAT: '/models/ocean-pack/small_boat.glb',
    CRASHED_SHIP: '/models/ocean-pack/crashed_ship.glb',
    CHEST: '/models/ocean-pack/chest.glb',
    CHEST_OLD: '/models/ocean-pack/chest_old.glb',
    SUBMARINE: '/models/ocean-pack/submarine.glb',
    CORAL: '/models/ocean-pack/small_coral.glb',
    ANEMONE: '/models/ocean-pack/anemonie.glb',
    LONG_PLANT: '/models/ocean-pack/long_plant.glb',
  };

  static readonly TEXTURE = '/models/ocean-pack/ocean_assets_texture.png';

  private constructor() {
    this.gltfLoader = new GLTFLoader();
    this.textureLoader = new THREE.TextureLoader();
  }

  static getInstance(): AssetLoader {
    if (!AssetLoader.instance) {
      AssetLoader.instance = new AssetLoader();
    }
    return AssetLoader.instance;
  }

  /**
   * Load the shared texture atlas used by all models
   */
  async loadSharedTexture(): Promise<THREE.Texture> {
    if (this.sharedTexture) {
      return this.sharedTexture;
    }

    return new Promise((resolve, reject) => {
      this.textureLoader.load(
        AssetLoader.TEXTURE,
        (texture) => {
          texture.flipY = false; // GLB models typically don't need Y flip
          texture.colorSpace = THREE.SRGBColorSpace;
          this.sharedTexture = texture;
          resolve(texture);
        },
        undefined,
        reject
      );
    });
  }

  /**
   * Load a GLB model and return a cloned instance
   */
  async loadModel(path: string): Promise<THREE.Group> {
    // Check cache first
    if (this.modelCache.has(path)) {
      return this.modelCache.get(path)!.clone();
    }

    // Check if already loading
    if (this.loadingPromises.has(path)) {
      const cached = await this.loadingPromises.get(path)!;
      return cached.clone();
    }

    // Start loading
    const loadPromise = new Promise<THREE.Group>((resolve, reject) => {
      this.gltfLoader.load(
        path,
        (gltf: GLTF) => {
          const model = gltf.scene;
          
          // Enable shadows on all meshes
          model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              
              // Enhance materials
              if (child.material) {
                const mat = child.material as THREE.MeshStandardMaterial;
                if (mat.map) {
                  mat.map.colorSpace = THREE.SRGBColorSpace;
                }
              }
            }
          });

          // Cache the original
          this.modelCache.set(path, model);
          resolve(model.clone());
        },
        (progress) => {
          console.log(`Loading ${path}: ${(progress.loaded / progress.total * 100).toFixed(1)}%`);
        },
        reject
      );
    });

    this.loadingPromises.set(path, loadPromise);
    return loadPromise;
  }

  /**
   * Preload all models for faster access later
   */
  async preloadAll(): Promise<void> {
    console.log('Preloading Ocean Assets Pack models...');
    
    const modelPaths = Object.values(AssetLoader.MODELS);
    const promises = [
      this.loadSharedTexture(),
      ...modelPaths.map(path => this.loadModel(path).catch(err => {
        console.warn(`Failed to load ${path}:`, err);
        return null;
      }))
    ];

    await Promise.all(promises);
    console.log('Ocean Assets Pack preloaded!');
  }

  /**
   * Get a pirate ship model, scaled and positioned for the game
   */
  async getPirateShip(options: { 
    color?: number; 
    scale?: number;
    isPlayer?: boolean;
  } = {}): Promise<THREE.Group> {
    const { scale = 1, isPlayer = false } = options;
    
    // Use small_boat model for all ships (no sail)
    const modelPath = AssetLoader.MODELS.SMALL_BOAT;
    
    console.log(`Loading ship model from: ${modelPath}`);
    const model = await this.loadModel(modelPath);
    console.log(`Ship model loaded successfully`);
    
    // Get the bounding box to determine the correct scale
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    
    // Scale to match game units - player ship slightly larger
    // Base sizes multiplied by 1.5x for bigger ships
    const targetLength = isPlayer ? 37.5 : 27; // Was 25/18, now 1.5x bigger
    const maxDimension = Math.max(size.x, size.y, size.z);
    const autoScale = maxDimension > 0 ? (targetLength / maxDimension) * scale : scale;
    
    model.scale.setScalar(autoScale);
    console.log(`Applied scale: ${autoScale}`);
    
    // Position at water level
    const scaledBox = new THREE.Box3().setFromObject(model);
    
    // Offset so the bottom of the ship is at y=0 (water level)
    model.position.y = -scaledBox.min.y + 2; // Slightly above water
    
    // Rotate to face forward (Z direction)
    model.rotation.y = Math.PI;

    // Add a rotating cannon turret to ALL ships
    const cannon = this.createCannonTurret();
    cannon.name = 'cannonTurret';
    // Position on deck with platform
    cannon.position.set(0, 1.5, 0);
    cannon.scale.setScalar(0.5);
    model.add(cannon);

    return model;
  }

  /**
   * Create a cannon turret that can rotate to aim
   */
  private createCannonTurret(): THREE.Group {
    const turret = new THREE.Group();
    
    // Wooden platform/block under the turret (doesn't rotate)
    const platformGeometry = new THREE.BoxGeometry(3, 1.5, 3);
    const platformMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x8b4513, // Brown wood
      roughness: 0.9
    });
    const platform = new THREE.Mesh(platformGeometry, platformMaterial);
    platform.position.y = -0.75;
    platform.castShadow = true;
    platform.receiveShadow = true;
    turret.add(platform);
    
    // Rotating weapon mount (this is what actually rotates)
    const weaponMount = new THREE.Group();
    weaponMount.name = 'weaponMount';
    
    // Base platform (rotates with turret)
    const baseGeometry = new THREE.CylinderGeometry(1.2, 1.5, 0.6, 8);
    const baseMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x4a4a4a,
      metalness: 0.7,
      roughness: 0.3
    });
    const base = new THREE.Mesh(baseGeometry, baseMaterial);
    base.position.y = 0.3;
    base.castShadow = true;
    weaponMount.add(base);
    
    // Default cannon barrel (will be replaced when weapon changes)
    const cannonVisual = this.createCannonBarrel();
    cannonVisual.name = 'weaponVisual';
    weaponMount.add(cannonVisual);
    
    turret.add(weaponMount);
    
    return turret;
  }

  /**
   * Create cannon barrel visual (Basic Cannon)
   */
  private createCannonBarrel(): THREE.Group {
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

  /**
   * Create shotgun visual (multiple barrels)
   */
  static createShotgunVisual(): THREE.Group {
    const group = new THREE.Group();
    
    const barrelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x654321, // Brown
      metalness: 0.5,
      roughness: 0.4
    });
    
    // Multiple short barrels in a spread pattern
    const positions = [
      { x: -0.6, y: 0.8 },
      { x: 0, y: 1.0 },
      { x: 0.6, y: 0.8 },
    ];
    
    positions.forEach(pos => {
      const barrelGeometry = new THREE.CylinderGeometry(0.25, 0.3, 2.5, 8);
      const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(pos.x, pos.y, 1.5);
      barrel.castShadow = true;
      group.add(barrel);
    });
    
    // Wooden stock
    const stockGeometry = new THREE.BoxGeometry(1.2, 0.8, 1.5);
    const stockMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x8b4513,
      roughness: 0.8
    });
    const stock = new THREE.Mesh(stockGeometry, stockMaterial);
    stock.position.set(0, 0.8, -0.2);
    group.add(stock);
    
    // Metal band
    const bandGeometry = new THREE.BoxGeometry(1.4, 0.2, 0.3);
    const bandMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x888888,
      metalness: 0.8
    });
    const band = new THREE.Mesh(bandGeometry, bandMaterial);
    band.position.set(0, 0.8, 0.5);
    group.add(band);
    
    return group;
  }

  /**
   * Create flamethrower visual (tank + nozzle)
   */
  static createFlamethrowerVisual(): THREE.Group {
    const group = new THREE.Group();
    
    // Fuel tank
    const tankGeometry = new THREE.CylinderGeometry(0.6, 0.6, 1.5, 12);
    const tankMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xcc3300, // Red
      metalness: 0.6,
      roughness: 0.3
    });
    const tank = new THREE.Mesh(tankGeometry, tankMaterial);
    tank.position.set(0, 0.8, -0.3);
    tank.castShadow = true;
    group.add(tank);
    
    // Pipe from tank
    const pipeGeometry = new THREE.CylinderGeometry(0.15, 0.15, 2, 8);
    const pipeMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x444444,
      metalness: 0.7
    });
    const pipe = new THREE.Mesh(pipeGeometry, pipeMaterial);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0, 0.8, 1);
    group.add(pipe);
    
    // Nozzle
    const nozzleGeometry = new THREE.ConeGeometry(0.4, 1.2, 8);
    const nozzleMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xff6600, // Orange
      metalness: 0.5,
      emissive: 0xff3300,
      emissiveIntensity: 0.3
    });
    const nozzle = new THREE.Mesh(nozzleGeometry, nozzleMaterial);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(0, 0.8, 2.8);
    nozzle.castShadow = true;
    group.add(nozzle);
    
    // Warning stripes on tank
    const stripeGeometry = new THREE.TorusGeometry(0.62, 0.05, 8, 16);
    const stripeMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xffcc00, // Yellow
    });
    const stripe1 = new THREE.Mesh(stripeGeometry, stripeMaterial);
    stripe1.rotation.x = Math.PI / 2;
    stripe1.position.set(0, 0.5, -0.3);
    group.add(stripe1);
    
    const stripe2 = new THREE.Mesh(stripeGeometry, stripeMaterial);
    stripe2.rotation.x = Math.PI / 2;
    stripe2.position.set(0, 1.1, -0.3);
    group.add(stripe2);
    
    return group;
  }

  /**
   * Get a small boat model (for enemies or NPCs)
   */
  async getSmallBoat(scale: number = 1): Promise<THREE.Group> {
    const model = await this.loadModel(AssetLoader.MODELS.SMALL_BOAT);
    model.scale.setScalar(scale * 0.12);
    model.rotation.y = Math.PI;
    return model;
  }

  /**
   * Get a treasure chest model
   */
  async getChest(old: boolean = false, scale: number = 1): Promise<THREE.Group> {
    const path = old ? AssetLoader.MODELS.CHEST_OLD : AssetLoader.MODELS.CHEST;
    const model = await this.loadModel(path);
    model.scale.setScalar(scale * 0.1);
    return model;
  }

  /**
   * Get coral decoration
   */
  async getCoral(scale: number = 1): Promise<THREE.Group> {
    const model = await this.loadModel(AssetLoader.MODELS.CORAL);
    model.scale.setScalar(scale * 0.15);
    return model;
  }

  /**
   * Get underwater plant
   */
  async getPlant(scale: number = 1): Promise<THREE.Group> {
    const model = await this.loadModel(AssetLoader.MODELS.LONG_PLANT);
    model.scale.setScalar(scale * 0.1);
    return model;
  }

  /**
   * Get crashed ship (for island decoration)
   */
  async getCrashedShip(scale: number = 1): Promise<THREE.Group> {
    const model = await this.loadModel(AssetLoader.MODELS.CRASHED_SHIP);
    model.scale.setScalar(scale * 0.2);
    return model;
  }

  /**
   * Get anemone decoration
   */
  async getAnemone(scale: number = 1): Promise<THREE.Group> {
    const model = await this.loadModel(AssetLoader.MODELS.ANEMONE);
    model.scale.setScalar(scale * 0.1);
    return model;
  }

  /**
   * Create a random ocean decoration
   */
  async getRandomDecoration(scale: number = 1): Promise<THREE.Group> {
    const decorations = [
      () => this.getCoral(scale),
      () => this.getPlant(scale),
      () => this.getAnemone(scale),
      () => this.getChest(Math.random() > 0.5, scale),
    ];
    
    const randomIndex = Math.floor(Math.random() * decorations.length);
    return decorations[randomIndex]();
  }
}

// Export singleton instance
export const assetLoader = AssetLoader.getInstance();

