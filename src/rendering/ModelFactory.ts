import * as THREE from 'three';
import { COLORS } from '../utils/constants';
import { TextureGenerator } from './TextureGenerator';

// Import shaders as raw strings
import painterlyVertexShader from './shaders/painterly.vert?raw';
import painterlyFragmentShader from './shaders/painterly.frag?raw';

export interface ShipModelOptions {
  color?: number;
  scale?: number;
  useTextures?: boolean;
}

export interface CreatureModelOptions {
  color?: number;
  scale?: number;
}

// Cache for generated textures
const textureCache: {
  wood?: THREE.CanvasTexture;
  fabric?: THREE.CanvasTexture;
  metal?: THREE.CanvasTexture;
  sky?: THREE.CanvasTexture;
} = {};

export class ModelFactory {
  // Get or create cached textures
  private static getWoodTexture(): THREE.CanvasTexture {
    if (!textureCache.wood) {
      textureCache.wood = TextureGenerator.createWoodTexture(512, 512, {
        baseColor: '#8B5A2B',
        grainColor: '#6B4423',
        knotColor: '#4A2C1A',
      });
    }
    return textureCache.wood;
  }

  private static getFabricTexture(): THREE.CanvasTexture {
    if (!textureCache.fabric) {
      textureCache.fabric = TextureGenerator.createFabricTexture(256, 256, {
        baseColor: '#F5F0E0',
        threadColor: '#E8E0D0',
      });
    }
    return textureCache.fabric;
  }

  private static getMetalTexture(): THREE.CanvasTexture {
    if (!textureCache.metal) {
      textureCache.metal = TextureGenerator.createMetalTexture(256, 256);
    }
    return textureCache.metal;
  }

  // Create PBR material with texture
  private static createTexturedWoodMaterial(color: number = 0x8B5A2B): THREE.MeshStandardMaterial {
    const texture = this.getWoodTexture();
    return new THREE.MeshStandardMaterial({
      map: texture,
      color: color,
      roughness: 0.8,
      metalness: 0.0,
      bumpMap: texture,
      bumpScale: 0.02,
    });
  }

  private static createTexturedFabricMaterial(color: number = 0xF5F0E0): THREE.MeshStandardMaterial {
    const texture = this.getFabricTexture();
    return new THREE.MeshStandardMaterial({
      map: texture,
      color: color,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
  }

  private static createTexturedMetalMaterial(color: number = 0x3A3A3A): THREE.MeshStandardMaterial {
    const texture = this.getMetalTexture();
    return new THREE.MeshStandardMaterial({
      map: texture,
      color: color,
      roughness: 0.4,
      metalness: 0.8,
    });
  }

  private static painterlyMaterial(color: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader: painterlyVertexShader,
      fragmentShader: painterlyFragmentShader,
      uniforms: {
        uBaseColor: { value: new THREE.Color(color) },
        uLightDirection: { value: new THREE.Vector3(0.5, 1, 0.3).normalize() },
        uTime: { value: 0 },
        uRoughness: { value: 0.5 },
      },
    });
  }

  // Create a smooth, high-poly hull shape using lathe geometry
  private static createHullGeometry(): THREE.BufferGeometry {
    // Hull profile points (from bow to stern, side view)
    const points: THREE.Vector2[] = [];
    const segments = 40;
    
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      // Hull shape - wider in middle, pointed at bow, rounded at stern
      let width: number;
      
      if (t < 0.15) {
        // Bow - pointed
        const bowT = t / 0.15;
        width = Math.pow(bowT, 0.7) * 1.8;
      } else if (t < 0.7) {
        // Middle - full width
        const midT = (t - 0.15) / 0.55;
        width = 1.8 + Math.sin(midT * Math.PI) * 0.3;
      } else {
        // Stern - rounded
        const sternT = (t - 0.7) / 0.3;
        width = 2.1 * (1 - Math.pow(sternT, 1.5) * 0.3);
      }
      
      points.push(new THREE.Vector2(width, (t - 0.5) * 12));
    }

    // Create lathe geometry and then modify it for ship shape
    const latheGeometry = new THREE.LatheGeometry(points, 32, 0, Math.PI);
    
    // Flatten the bottom
    const positions = latheGeometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i);
      if (y < -0.8) {
        positions.setY(i, -0.8);
      }
    }
    
    latheGeometry.computeVertexNormals();
    return latheGeometry;
  }

  static createShip(options: ShipModelOptions = {}): THREE.Group {
    const { color = COLORS.shipWood, scale = 1, useTextures = true } = options;
    const ship = new THREE.Group();

    // Choose material factory based on useTextures option
    const getHullMaterial = () => useTextures 
      ? this.createTexturedWoodMaterial(color) 
      : this.painterlyMaterial(color);
    const getDeckMaterial = () => useTextures 
      ? this.createTexturedWoodMaterial(0x5c4033) 
      : this.painterlyMaterial(0x5c4033);
    const getSailMaterial = () => {
      const mat = useTextures 
        ? this.createTexturedFabricMaterial(COLORS.shipSail) 
        : this.painterlyMaterial(COLORS.shipSail);
      mat.side = THREE.DoubleSide;
      return mat;
    };
    const getMetalMat = () => useTextures 
      ? this.createTexturedMetalMaterial(COLORS.shipMetal) 
      : this.painterlyMaterial(COLORS.shipMetal);
    // Wood trim material for masts, railings etc.
    const woodTrimMaterial = useTextures 
      ? this.createTexturedWoodMaterial(0x4a3728) 
      : this.painterlyMaterial(0x4a3728);

    // Main hull - smooth curved shape
    const hullGeometry = this.createHullGeometry();
    const hullMaterial = getHullMaterial();
    const hull = new THREE.Mesh(hullGeometry, hullMaterial);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 1.5;
    hull.castShadow = true;
    hull.receiveShadow = true;
    ship.add(hull);

    // Deck - smooth curved surface
    const deckShape = new THREE.Shape();
    deckShape.moveTo(0, -5);
    deckShape.bezierCurveTo(1.5, -4, 1.8, -2, 1.8, 0);
    deckShape.bezierCurveTo(1.8, 2, 1.5, 3.5, 0, 4);
    deckShape.bezierCurveTo(-1.5, 3.5, -1.8, 2, -1.8, 0);
    deckShape.bezierCurveTo(-1.8, -2, -1.5, -4, 0, -5);
    
    const deckGeometry = new THREE.ExtrudeGeometry(deckShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.1,
      bevelSegments: 8,
    });
    const deckMaterial = getDeckMaterial();
    const deck = new THREE.Mesh(deckGeometry, deckMaterial);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 2.5;
    deck.castShadow = true;
    ship.add(deck);

    // Deck planks detail
    for (let i = -4; i <= 3; i++) {
      const plankGeometry = new THREE.BoxGeometry(3.2, 0.05, 0.3);
      const plankMaterial = this.painterlyMaterial(0x4a3728);
      const plank = new THREE.Mesh(plankGeometry, plankMaterial);
      plank.position.set(0, 2.55, i * 0.8);
      ship.add(plank);
    }

    // Raised stern (captain's cabin)
    const cabinGeometry = new THREE.BoxGeometry(3, 1.5, 3);
    cabinGeometry.translate(0, 0.75, 0);
    const cabinMaterial = this.painterlyMaterial(0x654321);
    const cabin = new THREE.Mesh(cabinGeometry, cabinMaterial);
    cabin.position.set(0, 2.5, -3.5);
    cabin.castShadow = true;
    ship.add(cabin);

    // Cabin roof
    const roofGeometry = new THREE.BoxGeometry(3.4, 0.2, 3.4);
    const roofMaterial = this.painterlyMaterial(0x3d2817);
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, 4.1, -3.5);
    ship.add(roof);

    // Cabin windows
    for (const side of [-1, 0, 1]) {
      const windowGeometry = new THREE.PlaneGeometry(0.4, 0.4);
      const windowMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xffffcc,
        transparent: true,
        opacity: 0.7 
      });
      const window1 = new THREE.Mesh(windowGeometry, windowMaterial);
      window1.position.set(side * 0.8, 3.3, -2);
      ship.add(window1);
    }

    // Bowsprit
    const bowspritGeometry = new THREE.CylinderGeometry(0.08, 0.12, 4, 12);
    const bowspritMaterial = this.painterlyMaterial(0x4a3728);
    const bowsprit = new THREE.Mesh(bowspritGeometry, bowspritMaterial);
    bowsprit.rotation.x = Math.PI / 2 - 0.3;
    bowsprit.position.set(0, 2.8, 7);
    ship.add(bowsprit);

    // Main mast - tapered cylinder
    const mastGeometry = new THREE.CylinderGeometry(0.12, 0.2, 12, 16);
    const mastMaterial = woodTrimMaterial;
    const mast = new THREE.Mesh(mastGeometry, mastMaterial);
    mast.position.set(0, 8, 0);
    mast.castShadow = true;
    ship.add(mast);

    // Fore mast (smaller)
    const foreMastGeometry = new THREE.CylinderGeometry(0.1, 0.15, 9, 16);
    const foreMast = new THREE.Mesh(foreMastGeometry, mastMaterial);
    foreMast.position.set(0, 6.5, 3);
    foreMast.castShadow = true;
    ship.add(foreMast);

    // Cross beams (yards)
    const createYard = (width: number, y: number, z: number): void => {
      const yardGeometry = new THREE.CylinderGeometry(0.06, 0.08, width, 12);
      yardGeometry.rotateZ(Math.PI / 2);
      const yard = new THREE.Mesh(yardGeometry, mastMaterial);
      yard.position.set(0, y, z);
      ship.add(yard);
    };

    createYard(6, 12, 0);
    createYard(5, 9, 0);
    createYard(4, 6, 0);
    createYard(4.5, 9, 3);
    createYard(3.5, 6.5, 3);

    // Main sail - curved cloth
    const sailMaterial = getSailMaterial();

    const createSail = (width: number, height: number, y: number, z: number, curve: number = 0.8): void => {
      const sailGeometry = new THREE.PlaneGeometry(width, height, 20, 20);
      const sailPositions = sailGeometry.attributes.position;
      
      for (let i = 0; i < sailPositions.count; i++) {
        const x = sailPositions.getX(i);
        const localY = sailPositions.getY(i);
        // Billow effect - sail curves outward
        const billowX = Math.sin((localY / height + 0.5) * Math.PI) * curve;
        const billowY = Math.sin((x / width + 0.5) * Math.PI) * 0.3;
        sailPositions.setZ(i, billowX * (1 - Math.abs(x) / (width * 0.5)));
        sailPositions.setY(i, localY + billowY * (1 - Math.abs(localY) / (height * 0.5)));
      }
      sailGeometry.computeVertexNormals();
      
      const sail = new THREE.Mesh(sailGeometry, sailMaterial);
      sail.position.set(0, y, z);
      sail.castShadow = true;
      ship.add(sail);
    };

    createSail(5.5, 2.5, 10.5, 0.5);
    createSail(4.5, 2.5, 7.5, 0.5);
    createSail(3.5, 2, 5, 0.5, 0.6);
    createSail(4, 2, 7.5, 3.5, 0.6);
    createSail(3, 1.8, 5.5, 3.5, 0.5);

    // Crow's nest
    const nestGeometry = new THREE.CylinderGeometry(0.7, 0.6, 0.6, 16);
    const nestMaterial = this.painterlyMaterial(0x3d2817);
    const nest = new THREE.Mesh(nestGeometry, nestMaterial);
    nest.position.set(0, 13.5, 0);
    ship.add(nest);

    // Railing around nest
    const railingGeometry = new THREE.TorusGeometry(0.65, 0.05, 8, 24);
    railingGeometry.rotateX(Math.PI / 2);
    const railing = new THREE.Mesh(railingGeometry, nestMaterial);
    railing.position.set(0, 13.8, 0);
    ship.add(railing);

    // Hull railings
    const addRailing = (startZ: number, endZ: number, side: number): void => {
      const length = endZ - startZ;
      const railGeometry = new THREE.CylinderGeometry(0.04, 0.04, length, 8);
      railGeometry.rotateX(Math.PI / 2);
      const rail = new THREE.Mesh(railGeometry, this.painterlyMaterial(0x3d2817));
      rail.position.set(side * 1.9, 3, (startZ + endZ) / 2);
      ship.add(rail);

      // Vertical posts
      const postCount = Math.floor(length / 1.5);
      for (let i = 0; i <= postCount; i++) {
        const postGeometry = new THREE.CylinderGeometry(0.03, 0.04, 0.8, 6);
        const post = new THREE.Mesh(postGeometry, this.painterlyMaterial(0x3d2817));
        post.position.set(side * 1.9, 2.9, startZ + (i / postCount) * length);
        ship.add(post);
      }
    };

    addRailing(-2, 5, 1);
    addRailing(-2, 5, -1);

    // Cannons on each side
    for (let i = 0; i < 3; i++) {
      for (const side of [-1, 1]) {
        const cannonGroup = new THREE.Group();
        
        // Cannon barrel
        const barrelGeometry = new THREE.CylinderGeometry(0.15, 0.2, 1.8, 16);
        const barrelMaterial = getMetalMat();
        const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
        barrel.rotation.z = Math.PI / 2;
        barrel.position.x = 0.6;
        cannonGroup.add(barrel);
        
        // Cannon base
        const baseGeometry = new THREE.BoxGeometry(0.6, 0.3, 0.5);
        const baseMaterial = this.painterlyMaterial(0x3d2817);
        const base = new THREE.Mesh(baseGeometry, baseMaterial);
        base.position.y = -0.1;
        cannonGroup.add(base);
        
        // Wheels
        for (const wz of [-0.2, 0.2]) {
          const wheelGeometry = new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12);
          wheelGeometry.rotateX(Math.PI / 2);
          const wheel = new THREE.Mesh(wheelGeometry, this.painterlyMaterial(0x2a2a2a));
          wheel.position.set(-0.1, -0.15, wz);
          cannonGroup.add(wheel);
        }
        
        cannonGroup.position.set(side * 2, 2.7, -1 + i * 2);
        cannonGroup.rotation.y = side * Math.PI / 2;
        cannonGroup.castShadow = true;
        ship.add(cannonGroup);
      }
    }

    // Anchor
    const anchorGroup = new THREE.Group();
    const anchorRingGeometry = new THREE.TorusGeometry(0.2, 0.05, 8, 16);
    const anchorMaterial = this.painterlyMaterial(0x4a4a4a);
    const anchorRing = new THREE.Mesh(anchorRingGeometry, anchorMaterial);
    anchorGroup.add(anchorRing);
    
    const anchorShaftGeometry = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
    const anchorShaft = new THREE.Mesh(anchorShaftGeometry, anchorMaterial);
    anchorShaft.position.y = -0.5;
    anchorGroup.add(anchorShaft);
    
    const anchorArmGeometry = new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8);
    anchorArmGeometry.rotateZ(Math.PI / 2);
    const anchorArm = new THREE.Mesh(anchorArmGeometry, anchorMaterial);
    anchorArm.position.y = -1;
    anchorGroup.add(anchorArm);
    
    anchorGroup.position.set(2, 1.5, 5);
    ship.add(anchorGroup);

    // Flag on top of main mast
    const flagGeometry = new THREE.PlaneGeometry(1.2, 0.8, 8, 6);
    const flagPositions = flagGeometry.attributes.position;
    for (let i = 0; i < flagPositions.count; i++) {
      const x = flagPositions.getX(i);
      flagPositions.setZ(i, Math.sin(x * 2) * 0.15);
    }
    flagGeometry.computeVertexNormals();
    const flagMaterial = this.painterlyMaterial(0xcc0000);
    flagMaterial.side = THREE.DoubleSide;
    const flag = new THREE.Mesh(flagGeometry, flagMaterial);
    flag.position.set(0.7, 14.2, 0);
    ship.add(flag);

    // Main turret/weapon indicator that rotates to face target
    const turretGroup = new THREE.Group();
    turretGroup.name = 'mainTurret';
    
    // Turret base (rotating platform)
    const turretBaseGeometry = new THREE.CylinderGeometry(1.2, 1.4, 0.4, 16);
    const turretBaseMaterial = this.painterlyMaterial(0x4a4a4a);
    const turretBase = new THREE.Mesh(turretBaseGeometry, turretBaseMaterial);
    turretGroup.add(turretBase);
    
    // Main cannon barrel
    const mainBarrelGeometry = new THREE.CylinderGeometry(0.25, 0.35, 3, 16);
    const mainBarrelMaterial = this.painterlyMaterial(0x3a3a3a);
    const mainBarrel = new THREE.Mesh(mainBarrelGeometry, mainBarrelMaterial);
    mainBarrel.rotation.x = Math.PI / 2;
    mainBarrel.position.set(0, 0.3, 1.5);
    turretGroup.add(mainBarrel);
    
    // Barrel tip (muzzle)
    const muzzleGeometry = new THREE.CylinderGeometry(0.3, 0.25, 0.3, 16);
    const muzzleMaterial = this.painterlyMaterial(0x2a2a2a);
    const muzzle = new THREE.Mesh(muzzleGeometry, muzzleMaterial);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.3, 3.1);
    turretGroup.add(muzzle);
    
    // Aiming sight/indicator (glowing)
    const sightGeometry = new THREE.ConeGeometry(0.15, 0.4, 8);
    const sightMaterial = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    const sight = new THREE.Mesh(sightGeometry, sightMaterial);
    sight.rotation.x = Math.PI / 2;
    sight.position.set(0, 0.6, 3.5);
    turretGroup.add(sight);
    
    turretGroup.position.set(0, 2.8, 2);
    ship.add(turretGroup);

    // Scale the entire ship
    ship.scale.setScalar(scale);

    return ship;
  }

  static createSeaCrab(options: CreatureModelOptions = {}): THREE.Group {
    const { color = 0xcc4444, scale = 1 } = options;
    const crab = new THREE.Group();

    // Body - smooth ellipsoid with shell texture
    const bodyGeometry = new THREE.SphereGeometry(2.5, 32, 24);
    bodyGeometry.scale(1, 0.45, 0.85);
    const bodyMaterial = this.painterlyMaterial(color);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1.2;
    body.castShadow = true;
    crab.add(body);

    // Shell segments/ridges
    for (let i = 0; i < 5; i++) {
      const ridgeGeometry = new THREE.TorusGeometry(2 - i * 0.3, 0.08, 8, 32, Math.PI);
      const ridgeMaterial = this.painterlyMaterial(0xaa3333);
      const ridge = new THREE.Mesh(ridgeGeometry, ridgeMaterial);
      ridge.rotation.x = Math.PI / 2;
      ridge.rotation.z = Math.PI;
      ridge.position.set(0, 1.4, -0.3 + i * 0.4);
      crab.add(ridge);
    }

    // Claws - detailed pincers
    for (const side of [-1, 1]) {
      const clawGroup = new THREE.Group();
      
      // Upper arm segment
      const upperArmGeometry = new THREE.CapsuleGeometry(0.35, 1.2, 12, 16);
      upperArmGeometry.rotateZ(Math.PI / 2);
      const armMaterial = this.painterlyMaterial(color);
      const upperArm = new THREE.Mesh(upperArmGeometry, armMaterial);
      upperArm.position.x = 0.8;
      clawGroup.add(upperArm);
      
      // Lower arm segment
      const lowerArmGeometry = new THREE.CapsuleGeometry(0.3, 1, 12, 16);
      lowerArmGeometry.rotateZ(Math.PI / 2);
      const lowerArm = new THREE.Mesh(lowerArmGeometry, armMaterial);
      lowerArm.position.set(2, 0, 0);
      lowerArm.rotation.z = -0.3 * side;
      clawGroup.add(lowerArm);
      
      // Pincer - main claw
      const pincerGeometry = new THREE.SphereGeometry(0.6, 16, 12);
      pincerGeometry.scale(1.5, 0.5, 0.8);
      const pincerMaterial = this.painterlyMaterial(0xdd5555);
      const pincer = new THREE.Mesh(pincerGeometry, pincerMaterial);
      pincer.position.set(3.2, 0.2, 0);
      pincer.rotation.z = 0.3;
      clawGroup.add(pincer);
      
      // Pincer - lower part
      const lowerPincerGeometry = new THREE.SphereGeometry(0.5, 16, 12);
      lowerPincerGeometry.scale(1.3, 0.4, 0.7);
      const lowerPincer = new THREE.Mesh(lowerPincerGeometry, pincerMaterial);
      lowerPincer.position.set(3.2, -0.2, 0);
      lowerPincer.rotation.z = -0.3;
      clawGroup.add(lowerPincer);
      
      // Claw tips
      const tipGeometry = new THREE.ConeGeometry(0.15, 0.5, 8);
      tipGeometry.rotateZ(-Math.PI / 2);
      const tipMaterial = this.painterlyMaterial(0xffeeee);
      const upperTip = new THREE.Mesh(tipGeometry, tipMaterial);
      upperTip.position.set(3.9, 0.2, 0);
      clawGroup.add(upperTip);
      
      const lowerTip = new THREE.Mesh(tipGeometry.clone(), tipMaterial);
      lowerTip.position.set(3.9, -0.2, 0);
      clawGroup.add(lowerTip);
      
      clawGroup.position.set(side * 2, 1.2, 1.2);
      clawGroup.rotation.y = side * 0.5;
      clawGroup.scale.x = side;
      crab.add(clawGroup);
    }

    // Legs (4 pairs)
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        const legGroup = new THREE.Group();
        
        // Upper leg
        const upperLegGeometry = new THREE.CapsuleGeometry(0.12, 1, 8, 12);
        const legMaterial = this.painterlyMaterial(0xbb4444);
        const upperLeg = new THREE.Mesh(upperLegGeometry, legMaterial);
        upperLeg.rotation.z = 1.2;
        upperLeg.position.set(0.5, -0.3, 0);
        legGroup.add(upperLeg);
        
        // Lower leg
        const lowerLegGeometry = new THREE.CapsuleGeometry(0.08, 0.8, 8, 12);
        const lowerLeg = new THREE.Mesh(lowerLegGeometry, legMaterial);
        lowerLeg.rotation.z = 0.4;
        lowerLeg.position.set(1.1, -0.8, 0);
        legGroup.add(lowerLeg);
        
        // Foot tip
        const footGeometry = new THREE.ConeGeometry(0.06, 0.3, 6);
        const footMaterial = this.painterlyMaterial(0x993333);
        const foot = new THREE.Mesh(footGeometry, footMaterial);
        foot.rotation.z = Math.PI / 2;
        foot.position.set(1.5, -1.1, 0);
        legGroup.add(foot);
        
        legGroup.position.set(side * 2, 1, -0.5 + i * 0.6);
        legGroup.rotation.y = side * (0.3 + i * 0.15);
        legGroup.scale.x = side;
        crab.add(legGroup);
      }
    }

    // Eyes on stalks
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      
      // Stalk
      const stalkGeometry = new THREE.CapsuleGeometry(0.08, 0.6, 8, 12);
      const stalkMaterial = this.painterlyMaterial(color);
      const stalk = new THREE.Mesh(stalkGeometry, stalkMaterial);
      stalk.rotation.x = -0.5;
      stalk.position.y = 0.3;
      eyeGroup.add(stalk);
      
      // Eye
      const eyeGeometry = new THREE.SphereGeometry(0.2, 16, 16);
      const eyeMaterial = this.painterlyMaterial(0x111111);
      const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eye.position.set(0, 0.7, 0.3);
      eyeGroup.add(eye);
      
      // Eye highlight
      const highlightGeometry = new THREE.SphereGeometry(0.06, 8, 8);
      const highlightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const highlight = new THREE.Mesh(highlightGeometry, highlightMaterial);
      highlight.position.set(0.05, 0.75, 0.45);
      eyeGroup.add(highlight);
      
      eyeGroup.position.set(side * 0.6, 1.6, 1.5);
      crab.add(eyeGroup);
    }

    // Mouth parts
    const mouthGeometry = new THREE.SphereGeometry(0.15, 8, 8);
    mouthGeometry.scale(1, 0.5, 1);
    const mouthMaterial = this.painterlyMaterial(0x663333);
    for (let i = 0; i < 3; i++) {
      const mouth = new THREE.Mesh(mouthGeometry, mouthMaterial);
      mouth.position.set((i - 1) * 0.2, 0.8, 1.8);
      crab.add(mouth);
    }

    crab.scale.setScalar(scale);
    return crab;
  }

  static createOctopus(options: CreatureModelOptions = {}): THREE.Group {
    const { color = 0x7b4b94, scale = 1 } = options;
    const octopus = new THREE.Group();

    // Head - bulbous shape
    const headGeometry = new THREE.SphereGeometry(3, 32, 32);
    headGeometry.scale(1, 1.4, 1);
    const headMaterial = this.painterlyMaterial(color);
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 4;
    head.castShadow = true;
    octopus.add(head);

    // Mantle (back of head) bumps
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const bumpGeometry = new THREE.SphereGeometry(0.6, 16, 16);
      const bumpMaterial = this.painterlyMaterial(0x8b5ba4);
      const bump = new THREE.Mesh(bumpGeometry, bumpMaterial);
      bump.position.set(
        Math.sin(angle) * 2.2,
        5.5 + Math.cos(angle * 2) * 0.3,
        Math.cos(angle) * 2.2
      );
      bump.scale.set(1, 0.7, 1);
      octopus.add(bump);
    }

    // Eyes - large and expressive
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      
      // Eye socket
      const socketGeometry = new THREE.SphereGeometry(0.8, 24, 24);
      const socketMaterial = this.painterlyMaterial(0x9b6bb4);
      const socket = new THREE.Mesh(socketGeometry, socketMaterial);
      eyeGroup.add(socket);
      
      // White of eye
      const whiteGeometry = new THREE.SphereGeometry(0.6, 24, 24);
      const whiteMaterial = this.painterlyMaterial(0xffffee);
      const white = new THREE.Mesh(whiteGeometry, whiteMaterial);
      white.position.z = 0.3;
      eyeGroup.add(white);
      
      // Iris
      const irisGeometry = new THREE.SphereGeometry(0.4, 20, 20);
      const irisMaterial = this.painterlyMaterial(0xffcc00);
      const iris = new THREE.Mesh(irisGeometry, irisMaterial);
      iris.position.z = 0.5;
      eyeGroup.add(iris);
      
      // Pupil (horizontal slit)
      const pupilGeometry = new THREE.SphereGeometry(0.25, 16, 16);
      pupilGeometry.scale(0.3, 1, 0.5);
      const pupilMaterial = this.painterlyMaterial(0x111111);
      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.z = 0.7;
      eyeGroup.add(pupil);
      
      // Eye highlight
      const highlightGeometry = new THREE.SphereGeometry(0.1, 8, 8);
      const highlightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const highlight = new THREE.Mesh(highlightGeometry, highlightMaterial);
      highlight.position.set(0.15, 0.15, 0.85);
      eyeGroup.add(highlight);
      
      eyeGroup.position.set(side * 1.8, 4.5, 2);
      eyeGroup.rotation.y = side * 0.3;
      octopus.add(eyeGroup);
    }

    // Beak area
    const beakGeometry = new THREE.ConeGeometry(0.5, 0.8, 16);
    const beakMaterial = this.painterlyMaterial(0x1a1a1a);
    const beak = new THREE.Mesh(beakGeometry, beakMaterial);
    beak.rotation.x = Math.PI;
    beak.position.set(0, 1.5, 0);
    octopus.add(beak);

    // Tentacles (8 detailed ones)
    for (let i = 0; i < 8; i++) {
      const tentacle = new THREE.Group();
      const angle = (i / 8) * Math.PI * 2;
      
      // Create tentacle using tube geometry with a curve
      const tentacleLength = 8;
      const segments = 24;
      const points: THREE.Vector3[] = [];
      
      for (let j = 0; j <= segments; j++) {
        const t = j / segments;
        const curl = t * t * 2;
        const sway = Math.sin(t * Math.PI * 2) * 0.5;
        
        points.push(new THREE.Vector3(
          sway,
          -t * tentacleLength + curl * 0.5,
          curl
        ));
      }
      
      const curve = new THREE.CatmullRomCurve3(points);
      const tentacleGeometry = new THREE.TubeGeometry(
        curve,
        32,
        0.4 - 0.3 * 0.5, // Taper
        12,
        false
      );
      
      // Modify radius along length for taper
      const tentaclePositions = tentacleGeometry.attributes.position;
      for (let j = 0; j < tentaclePositions.count; j++) {
        const y = tentaclePositions.getY(j);
        const taper = 1 - Math.abs(y) / tentacleLength * 0.7;
        const x = tentaclePositions.getX(j);
        const z = tentaclePositions.getZ(j);
        tentaclePositions.setX(j, x * taper);
        tentaclePositions.setZ(j, z * taper);
      }
      tentacleGeometry.computeVertexNormals();
      
      const tentacleMaterial = this.painterlyMaterial(i % 2 === 0 ? color : 0x9b6bb4);
      const tentacleMesh = new THREE.Mesh(tentacleGeometry, tentacleMaterial);
      tentacle.add(tentacleMesh);
      
      // Suckers along tentacle
      for (let j = 0; j < 12; j++) {
        const suckerT = (j + 1) / 13;
        const point = curve.getPoint(suckerT);
        const suckerGeometry = new THREE.CircleGeometry(0.15 * (1 - suckerT * 0.5), 12);
        const suckerMaterial = this.painterlyMaterial(0xddaacc);
        const sucker = new THREE.Mesh(suckerGeometry, suckerMaterial);
        sucker.position.copy(point);
        sucker.position.z -= 0.3;
        sucker.lookAt(point.clone().add(new THREE.Vector3(0, 0, -1)));
        tentacle.add(sucker);
      }
      
      tentacle.position.set(
        Math.sin(angle) * 2,
        1,
        Math.cos(angle) * 2
      );
      tentacle.rotation.y = -angle + Math.PI;
      tentacle.rotation.x = 0.3;
      octopus.add(tentacle);
    }

    // Skin spots/patterns
    for (let i = 0; i < 15; i++) {
      const spotGeometry = new THREE.CircleGeometry(0.2 + Math.random() * 0.3, 12);
      const spotMaterial = this.painterlyMaterial(0x5b3b74);
      const spot = new THREE.Mesh(spotGeometry, spotMaterial);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.5;
      spot.position.set(
        Math.sin(theta) * Math.cos(phi) * 3.1,
        4 + Math.sin(phi) * 4,
        Math.cos(theta) * Math.cos(phi) * 3.1
      );
      spot.lookAt(0, 4, 0);
      octopus.add(spot);
    }

    octopus.scale.setScalar(scale);
    return octopus;
  }

  static createGobblerFish(options: CreatureModelOptions = {}): THREE.Group {
    const { color = 0x4a7c59, scale = 1 } = options;
    const fish = new THREE.Group();

    // Body - elongated with big head
    const bodyGeometry = new THREE.SphereGeometry(2.5, 32, 24);
    bodyGeometry.scale(0.9, 0.8, 1.6);
    const bodyMaterial = this.painterlyMaterial(color);
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 2;
    body.castShadow = true;
    fish.add(body);

    // Scales pattern
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 12; col++) {
        const scaleGeometry = new THREE.CircleGeometry(0.3, 8);
        const scaleMaterial = this.painterlyMaterial(row % 2 === 0 ? 0x3a6c49 : 0x5a8c69);
        const fishScale = new THREE.Mesh(scaleGeometry, scaleMaterial);
        const angle = (col / 12) * Math.PI * 2;
        const y = 1.2 + row * 0.4;
        const radius = 2 * Math.sin((row / 6) * Math.PI);
        fishScale.position.set(
          Math.sin(angle) * radius,
          y,
          Math.cos(angle) * radius * 1.5
        );
        fishScale.lookAt(0, y, 0);
        fish.add(fishScale);
      }
    }

    // Mouth - huge gaping maw
    const mouthOuterGeometry = new THREE.SphereGeometry(1.8, 32, 24);
    mouthOuterGeometry.scale(1.2, 1, 0.6);
    const mouthOuterMaterial = this.painterlyMaterial(0x3a5a49);
    const mouthOuter = new THREE.Mesh(mouthOuterGeometry, mouthOuterMaterial);
    mouthOuter.position.set(0, 1.8, 3.5);
    fish.add(mouthOuter);

    // Mouth interior
    const mouthInnerGeometry = new THREE.SphereGeometry(1.5, 24, 20);
    mouthInnerGeometry.scale(1, 0.8, 0.8);
    const mouthInnerMaterial = this.painterlyMaterial(0x2a1a1a);
    const mouthInnerMesh = new THREE.Mesh(mouthInnerGeometry, mouthInnerMaterial);
    mouthInnerMesh.position.set(0, 1.8, 3.2);
    fish.add(mouthInnerMesh);

    // Teeth - multiple rows of sharp teeth
    const toothMaterial = this.painterlyMaterial(0xffffdd);
    
    // Upper teeth
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI - Math.PI / 2;
      const toothGeometry = new THREE.ConeGeometry(0.12, 0.6, 8);
      const tooth = new THREE.Mesh(toothGeometry, toothMaterial);
      tooth.position.set(
        Math.sin(angle) * 1.4,
        2.5,
        3.5 + Math.cos(angle) * 0.4
      );
      tooth.rotation.x = Math.PI;
      tooth.rotation.z = angle * 0.1;
      fish.add(tooth);
    }
    
    // Lower teeth
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI - Math.PI / 2;
      const toothGeometry = new THREE.ConeGeometry(0.12, 0.5, 8);
      const tooth = new THREE.Mesh(toothGeometry, toothMaterial);
      tooth.position.set(
        Math.sin(angle) * 1.3,
        1.1,
        3.5 + Math.cos(angle) * 0.3
      );
      fish.add(tooth);
    }

    // Inner row of teeth (smaller)
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI - Math.PI / 2;
      const toothGeometry = new THREE.ConeGeometry(0.08, 0.35, 6);
      const tooth = new THREE.Mesh(toothGeometry, toothMaterial);
      tooth.position.set(
        Math.sin(angle) * 1,
        2.3,
        3.3 + Math.cos(angle) * 0.3
      );
      tooth.rotation.x = Math.PI;
      fish.add(tooth);
    }

    // Eyes (bulging, on sides)
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      
      // Eye bulge
      const bulgeGeometry = new THREE.SphereGeometry(0.6, 20, 20);
      const bulgeMaterial = this.painterlyMaterial(color);
      const bulge = new THREE.Mesh(bulgeGeometry, bulgeMaterial);
      eyeGroup.add(bulge);
      
      // Eye white
      const whiteGeometry = new THREE.SphereGeometry(0.45, 20, 20);
      const whiteMaterial = this.painterlyMaterial(0xffffaa);
      const white = new THREE.Mesh(whiteGeometry, whiteMaterial);
      white.position.set(side * 0.2, 0, 0.3);
      eyeGroup.add(white);
      
      // Pupil
      const pupilGeometry = new THREE.SphereGeometry(0.25, 16, 16);
      const pupilMaterial = this.painterlyMaterial(0x111111);
      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.set(side * 0.25, 0, 0.5);
      eyeGroup.add(pupil);
      
      // Red veins
      for (let i = 0; i < 3; i++) {
        const veinGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4);
        const veinMaterial = this.painterlyMaterial(0xcc3333);
        const vein = new THREE.Mesh(veinGeometry, veinMaterial);
        vein.rotation.z = Math.random() * Math.PI;
        vein.rotation.x = Math.random() * 0.5;
        vein.position.set(side * 0.1 + Math.random() * 0.2, Math.random() * 0.2, 0.2);
        eyeGroup.add(vein);
      }
      
      eyeGroup.position.set(side * 1.8, 2.5, 1.5);
      eyeGroup.rotation.y = side * 0.5;
      fish.add(eyeGroup);
    }

    // Dorsal fin (spiky)
    const dorsalGroup = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const spineHeight = 1.5 - Math.abs(i - 3) * 0.2;
      const spineGeometry = new THREE.ConeGeometry(0.15, spineHeight, 8);
      const spineMaterial = this.painterlyMaterial(0x3a6c49);
      const spine = new THREE.Mesh(spineGeometry, spineMaterial);
      spine.position.set(0, spineHeight / 2, -1.5 + i * 0.5);
      dorsalGroup.add(spine);
      
      // Webbing between spines
      if (i < 6) {
        const webGeometry = new THREE.PlaneGeometry(0.5, spineHeight * 0.8);
        const webMaterial = this.painterlyMaterial(0x4a8c69);
        webMaterial.side = THREE.DoubleSide;
        webMaterial.transparent = true;
        const web = new THREE.Mesh(webGeometry, webMaterial);
        web.position.set(0, spineHeight * 0.4, -1.25 + i * 0.5);
        dorsalGroup.add(web);
      }
    }
    dorsalGroup.position.set(0, 3.5, 0);
    dorsalGroup.rotation.x = -0.2;
    fish.add(dorsalGroup);

    // Tail fin
    const tailGroup = new THREE.Group();
    
    // Upper lobe
    const upperTailGeometry = new THREE.ConeGeometry(0.8, 2, 12);
    upperTailGeometry.rotateX(Math.PI / 2 + 0.5);
    const tailMaterial = this.painterlyMaterial(0x3a6c49);
    const upperTail = new THREE.Mesh(upperTailGeometry, tailMaterial);
    upperTail.position.set(0, 0.5, 0);
    tailGroup.add(upperTail);
    
    // Lower lobe
    const lowerTailGeometry = new THREE.ConeGeometry(0.6, 1.5, 12);
    lowerTailGeometry.rotateX(Math.PI / 2 - 0.5);
    const lowerTail = new THREE.Mesh(lowerTailGeometry, tailMaterial);
    lowerTail.position.set(0, -0.4, 0);
    tailGroup.add(lowerTail);
    
    tailGroup.position.set(0, 2, -3.5);
    fish.add(tailGroup);

    // Pectoral fins (side fins)
    for (const side of [-1, 1]) {
      const finGeometry = new THREE.CircleGeometry(0.8, 12);
      finGeometry.scale(1.5, 1, 1);
      const finMaterial = this.painterlyMaterial(0x4a8c69);
      finMaterial.side = THREE.DoubleSide;
      const fin = new THREE.Mesh(finGeometry, finMaterial);
      fin.position.set(side * 2, 1.5, 0);
      fin.rotation.y = side * 0.8;
      fin.rotation.z = side * 0.3;
      fish.add(fin);
    }

    // Barbels/whiskers near mouth
    for (const side of [-1, 1]) {
      const barbelGeometry = new THREE.CylinderGeometry(0.03, 0.01, 1.5, 8);
      const barbelMaterial = this.painterlyMaterial(0x5a8c69);
      const barbel = new THREE.Mesh(barbelGeometry, barbelMaterial);
      barbel.position.set(side * 0.8, 1.3, 4);
      barbel.rotation.z = side * 0.5;
      barbel.rotation.x = 0.3;
      fish.add(barbel);
    }

    fish.scale.setScalar(scale);
    return fish;
  }

  // Simple noise function for island generation
  private static fbm(x: number, z: number, octaves: number = 4): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxValue = 0;
    
    for (let i = 0; i < octaves; i++) {
      value += amplitude * (Math.sin(x * frequency * 0.1) * Math.cos(z * frequency * 0.1) +
                            Math.sin(x * frequency * 0.17 + 2.3) * Math.sin(z * frequency * 0.13 + 1.7));
      maxValue += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }
    
    return value / maxValue;
  }

  // Helper to compute the deformation factor at a given angle
  private static getIslandDeformationAtAngle(
    angle: number,
    seed: number,
    stretchAngle: number,
    stretchAmount: number
  ): number {
    // Directional stretch for irregular shape
    const angleFromStretch = angle - stretchAngle;
    const directionalStretch = 1 + Math.cos(angleFromStretch * 2) * stretchAmount;
    
    // Bumpy surface using multiple noise layers
    const bumpScale = 0.35;
    const bump1 = Math.sin(angle * 5 + seed * 1.7) * bumpScale;
    const bump2 = Math.cos(angle * 3 + seed * 2.3) * bumpScale * 0.5;
    const bump3 = Math.sin(angle * 7 + seed * 0.9) * bumpScale * 0.25;
    const bump4 = Math.cos(angle * 11 + seed * 1.3) * bumpScale * 0.15;
    
    return directionalStretch * (1 + bump1 + bump2 + bump3 + bump4);
  }

  static createIsland(radius: number, height: number): THREE.Group {
    return this.createIslandWithCollision(radius, height).mesh;
  }
  
  static createIslandWithCollision(radius: number, _height: number, posX: number = 0, posZ: number = 0): { mesh: THREE.Group; collisionBoundary: number[] } {
    const island = new THREE.Group();
    
    // Use a unique seed for this island based on position (deterministic per location)
    const seed = Math.floor(posX * 73856093 + posZ * 19349663) % 1000000;
    
    // Deformation parameters for this island
    const stretchAngle = seed * 0.1; // Random stretch direction
    const stretchAmount = 0.3 + (Math.sin(seed) * 0.5 + 0.5) * 0.4; // 0.3 to 0.7
    
    // Create a potato-shaped island: oblate ellipsoid with bumpy surface
    // 70% underwater, 30% above water
    // Use high segment count for accurate collision
    const segments = Math.min(64, Math.max(32, Math.floor(radius / 10)));
    const verticalScale = 0.5; // Squash vertically for potato shape
    const totalVerticalExtent = radius * verticalScale * 2;
    const underwaterPortion = totalVerticalExtent * 0.7;
    const aboveWaterPortion = totalVerticalExtent * 0.3;
    
    // Color definitions
    const rockColor = new THREE.Color(COLORS.rock);
    const murkyColor = new THREE.Color(0x3a5a6a);
    const deepColor = new THREE.Color(0x1a2a35);
    
    // Create sphere geometry, then deform into potato
    const geometry = new THREE.SphereGeometry(radius, segments, segments);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    
    // We'll compute the collision boundary AFTER creating all vertices
    // by finding where triangle edges cross y=0 (the waterline)
    // Use many samples for high accuracy
    const numCollisionSamples = 360; // Every 1 degree
    const collisionBoundary = new Array(numCollisionSamples).fill(0);
    
    for (let i = 0; i < positions.count; i++) {
      let x = positions.getX(i);
      let y = positions.getY(i);
      let z = positions.getZ(i);
      
      // Get spherical info
      const angle = Math.atan2(z, x);
      
      // Apply irregular shape with directional stretch and bumps
      const bumpFactor = this.getIslandDeformationAtAngle(angle, seed, stretchAngle, stretchAmount);
      x *= bumpFactor;
      z *= bumpFactor;
      
      // Squash vertically for potato/ellipsoid shape
      y *= verticalScale;
      
      // Add vertical bumps for terrain variation
      const verticalBump = this.fbm(x * 0.04 + seed, z * 0.04 + seed, 3) * radius * 0.15;
      if (y > 0) {
        y += verticalBump * (y / (radius * verticalScale)); // More bumps near top
      }
      
      // Offset so 70% is underwater: shift down by (underwaterPortion - aboveWaterPortion) / 2
      const yOffset = (underwaterPortion - aboveWaterPortion) / 2;
      y -= yOffset;
      
      positions.setX(i, x);
      positions.setY(i, y);
      positions.setZ(i, z);
      
      // Color based on depth
      let color: THREE.Color;
      if (y >= 0) {
        // Above water - rock color with slight variation
        color = rockColor.clone();
        const variation = Math.sin(angle * 7 + seed) * 0.05;
        color.offsetHSL(0, 0, variation);
      } else {
        // Below water - fade to murky
        const depthFactor = Math.min(1, Math.abs(y) / underwaterPortion);
        if (depthFactor < 0.4) {
          color = rockColor.clone().lerp(murkyColor, depthFactor / 0.4);
        } else {
          const t = (depthFactor - 0.4) / 0.6;
          color = murkyColor.clone().lerp(deepColor, t);
        }
      }
      
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    
    // Compute collision boundary by finding where triangle edges cross y=0 (waterline)
    // This gives the EXACT shoreline shape
    const index = geometry.index;
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        const i0 = index.getX(i);
        const i1 = index.getX(i + 1);
        const i2 = index.getX(i + 2);
        
        const v0 = { x: positions.getX(i0), y: positions.getY(i0), z: positions.getZ(i0) };
        const v1 = { x: positions.getX(i1), y: positions.getY(i1), z: positions.getZ(i1) };
        const v2 = { x: positions.getX(i2), y: positions.getY(i2), z: positions.getZ(i2) };
        
        // Check each edge of the triangle for y=0 crossing
        const edges = [[v0, v1], [v1, v2], [v2, v0]];
        for (const [a, b] of edges) {
          // Does this edge cross y=0?
          if ((a.y <= 0 && b.y >= 0) || (a.y >= 0 && b.y <= 0)) {
            if (Math.abs(b.y - a.y) > 0.001) {
              // Find intersection point
              const t = (0 - a.y) / (b.y - a.y);
              const ix = a.x + t * (b.x - a.x);
              const iz = a.z + t * (b.z - a.z);
              
              // Record this point in collision boundary
              const dist = Math.sqrt(ix * ix + iz * iz);
              const angle = Math.atan2(iz, ix);
              const normalizedAngle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
              const sampleIndex = Math.floor((normalizedAngle / (Math.PI * 2)) * numCollisionSamples) % numCollisionSamples;
              collisionBoundary[sampleIndex] = Math.max(collisionBoundary[sampleIndex], dist);
            }
          }
        }
      }
    }
    
    // Fill any gaps (angles with no triangle crossings)
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 0; i < numCollisionSamples; i++) {
        if (collisionBoundary[i] === 0) {
          const prev = (i - 1 + numCollisionSamples) % numCollisionSamples;
          const next = (i + 1) % numCollisionSamples;
          if (collisionBoundary[prev] > 0 && collisionBoundary[next] > 0) {
            collisionBoundary[i] = (collisionBoundary[prev] + collisionBoundary[next]) / 2;
          } else if (collisionBoundary[prev] > 0) {
            collisionBoundary[i] = collisionBoundary[prev];
          } else if (collisionBoundary[next] > 0) {
            collisionBoundary[i] = collisionBoundary[next];
          }
        }
      }
    }
    
    // Fallback for any remaining zeros
    for (let i = 0; i < numCollisionSamples; i++) {
      if (collisionBoundary[i] === 0) {
        collisionBoundary[i] = radius * 0.5;
      }
    }
    
    // Smooth the collision boundary to remove jaggedness
    // Use multiple passes of averaging with neighbors
    for (let pass = 0; pass < 5; pass++) {
      const smoothed = [...collisionBoundary];
      for (let i = 0; i < numCollisionSamples; i++) {
        const prev2 = (i - 2 + numCollisionSamples) % numCollisionSamples;
        const prev1 = (i - 1 + numCollisionSamples) % numCollisionSamples;
        const next1 = (i + 1) % numCollisionSamples;
        const next2 = (i + 2) % numCollisionSamples;
        // Weighted average: center has highest weight
        smoothed[i] = (
          collisionBoundary[prev2] * 0.1 +
          collisionBoundary[prev1] * 0.2 +
          collisionBoundary[i] * 0.4 +
          collisionBoundary[next1] * 0.2 +
          collisionBoundary[next2] * 0.1
        );
      }
      for (let i = 0; i < numCollisionSamples; i++) {
        collisionBoundary[i] = smoothed[i];
      }
    }
    
    // Add small buffer for better gameplay feel
    const buffer = Math.max(2, radius * 0.01);
    for (let i = 0; i < numCollisionSamples; i++) {
      collisionBoundary[i] += buffer;
    }
    
    positions.needsUpdate = true;
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    
    // Use standard material with vertex colors
    const islandMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      flatShading: true,
      side: THREE.FrontSide,
    });
    
    const islandMesh = new THREE.Mesh(geometry, islandMaterial);
    islandMesh.castShadow = true;
    islandMesh.receiveShadow = true;
    island.add(islandMesh);
    
    // Palm trees on top of the potato - bigger trees
    // Use seeded random for deterministic placement
    const seededRandom = (index: number) => {
      const x = Math.sin(seed * 9999 + index * 7919) * 10000;
      return x - Math.floor(x);
    };
    
    const treeCount = Math.min(4, Math.max(1, Math.floor(radius / 100)));
    for (let i = 0; i < treeCount; i++) {
      const tree = this.createPalmTree(seed + i); // Pass seed to tree creation
      const treeAngle = (i / treeCount) * Math.PI * 2 + seed * 0.1;
      const baseDist = radius * 0.08 + seededRandom(i) * radius * 0.2;
      
      // Account for deformation when placing trees
      const deformation = this.getIslandDeformationAtAngle(treeAngle, seed, stretchAngle, stretchAmount);
      const actualRadius = radius * deformation;
      const dist = Math.min(baseDist, actualRadius * 0.5);
      
      const treeX = Math.cos(treeAngle) * dist;
      const treeZ = Math.sin(treeAngle) * dist;
      
      // Calculate surface height - ellipsoid formula adjusted for deformation
      const horizontalDist = Math.sqrt(treeX * treeX + treeZ * treeZ);
      const normalizedDist = horizontalDist / actualRadius;
      if (normalizedDist < 0.95) {
        // Surface of ellipsoid: y = verticalScale * sqrt(radius^2 - x^2 - z^2)
        const surfaceY = verticalScale * Math.sqrt(Math.max(0, actualRadius * actualRadius - horizontalDist * horizontalDist));
        // Adjust for the offset we applied
        const yOffset = (underwaterPortion - aboveWaterPortion) / 2;
        const finalY = surfaceY - yOffset;
        
        if (finalY > 2) {
          tree.position.set(treeX, finalY, treeZ);
          tree.rotation.y = seededRandom(i + 100) * Math.PI * 2;
          // Much bigger trees
          tree.scale.setScalar(1.5 + seededRandom(i + 200) * 1.0);
          island.add(tree);
        }
      }
    }

    return { mesh: island, collisionBoundary };
  }

  static createPalmTree(seed: number = 0): THREE.Group {
    const tree = new THREE.Group();
    
    // Seeded random function for deterministic tree generation
    let randIndex = 0;
    const seededRand = () => {
      const x = Math.sin(seed * 12345 + randIndex++ * 7919) * 10000;
      return x - Math.floor(x);
    };

    // Simplified trunk - fewer segments for performance
    const trunkGroup = new THREE.Group();
    const segments = 4; // Reduced from 8
    let currentY = 0;
    let currentX = 0;
    
    for (let i = 0; i < segments; i++) {
      const segHeight = 4 + seededRand() * 1; // Taller segments
      const segRadius = 0.5 - i * 0.08;
      const segGeometry = new THREE.CylinderGeometry(
        segRadius - 0.05,
        segRadius,
        segHeight,
        6 // Reduced from 12
      );
      const segMaterial = this.painterlyMaterial(0x8b7355);
      const segment = new THREE.Mesh(segGeometry, segMaterial);
      
      const curve = Math.sin(i * 0.3) * 0.3;
      segment.position.set(currentX + curve * 0.5, currentY + segHeight / 2, 0);
      segment.rotation.z = curve * 0.1;
      segment.castShadow = true;
      trunkGroup.add(segment);
      
      // Trunk rings/texture
      const ringGeometry = new THREE.TorusGeometry(segRadius + 0.02, 0.03, 4, 12);
      ringGeometry.rotateX(Math.PI / 2);
      const ringMaterial = this.painterlyMaterial(0x6b5345);
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.position.set(currentX + curve * 0.5, currentY + segHeight * 0.3, 0);
      trunkGroup.add(ring);
      
      currentY += segHeight * 0.9;
      currentX += curve * 0.5;
    }
    tree.add(trunkGroup);

    // Palm fronds - more detailed
    const frondMaterial = this.painterlyMaterial(COLORS.grass);
    frondMaterial.side = THREE.DoubleSide;
    
    for (let i = 0; i < 9; i++) {
      const frond = new THREE.Group();
      const angle = (i / 9) * Math.PI * 2;
      
      // Main frond stem
      const stemGeometry = new THREE.CylinderGeometry(0.05, 0.08, 5, 8);
      stemGeometry.rotateX(Math.PI / 2);
      const stemMaterial = this.painterlyMaterial(0x4a7c39);
      const stem = new THREE.Mesh(stemGeometry, stemMaterial);
      stem.position.z = 2.5;
      frond.add(stem);
      
      // Frond leaves
      for (let j = 0; j < 12; j++) {
        const leafT = j / 12;
        const leafGeometry = new THREE.PlaneGeometry(0.3, 1.5 - leafT * 0.8);
        const leaf = new THREE.Mesh(leafGeometry, frondMaterial);
        leaf.position.set(0, 0, 0.5 + j * 0.35);
        leaf.rotation.x = -0.3 - leafT * 0.5;
        leaf.rotation.z = (j % 2 === 0 ? 1 : -1) * (0.3 + leafT * 0.2);
        frond.add(leaf);
      }
      
      frond.position.set(currentX, currentY, 0);
      frond.rotation.y = angle;
      frond.rotation.z = 0.6 + seededRand() * 0.3;
      frond.rotation.x = seededRand() * 0.2;
      tree.add(frond);
    }

    // Coconuts
    const coconutMaterial = this.painterlyMaterial(0x5c4033);
    for (let i = 0; i < 4; i++) {
      const coconutGeometry = new THREE.SphereGeometry(0.35, 12, 12);
      const coconut = new THREE.Mesh(coconutGeometry, coconutMaterial);
      const angle = (i / 4) * Math.PI * 2 + seededRand() * 0.5;
      coconut.position.set(
        currentX + Math.cos(angle) * 0.4,
        currentY - 0.5,
        Math.sin(angle) * 0.4
      );
      tree.add(coconut);
    }

    return tree;
  }

  static createShopBuilding(): THREE.Group {
    const shop = new THREE.Group();

    // Floating platform/dock
    const dockGeometry = new THREE.CylinderGeometry(8, 9, 1.5, 24);
    const dockMaterial = this.painterlyMaterial(0x8b7355);
    const dock = new THREE.Mesh(dockGeometry, dockMaterial);
    dock.position.y = 0.5;
    dock.castShadow = true;
    dock.receiveShadow = true;
    shop.add(dock);

    // Dock planks
    for (let i = 0; i < 16; i++) {
      const plankGeometry = new THREE.BoxGeometry(16, 0.1, 0.8);
      const plankMaterial = this.painterlyMaterial(i % 2 === 0 ? 0x7a6345 : 0x8b7355);
      const plank = new THREE.Mesh(plankGeometry, plankMaterial);
      plank.position.set(0, 1.3, -6.5 + i * 0.85);
      plank.rotation.y = Math.random() * 0.02;
      shop.add(plank);
    }

    // Main hut structure - round
    const hutGeometry = new THREE.CylinderGeometry(4, 4.5, 5, 16);
    const hutMaterial = this.painterlyMaterial(0xa0522d);
    const hut = new THREE.Mesh(hutGeometry, hutMaterial);
    hut.position.y = 3.8;
    hut.castShadow = true;
    shop.add(hut);

    // Thatched roof
    const roofGeometry = new THREE.ConeGeometry(5.5, 4, 16);
    const roofMaterial = this.painterlyMaterial(0x8b7355);
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.y = 8.3;
    roof.castShadow = true;
    shop.add(roof);

    // Roof thatch texture rings
    for (let i = 0; i < 4; i++) {
      const thatchGeometry = new THREE.TorusGeometry(5 - i * 1, 0.15, 6, 24);
      thatchGeometry.rotateX(Math.PI / 2);
      const thatchMaterial = this.painterlyMaterial(0x7a6345);
      const thatch = new THREE.Mesh(thatchGeometry, thatchMaterial);
      thatch.position.y = 6.8 + i * 0.8;
      shop.add(thatch);
    }

    // Door
    const doorGeometry = new THREE.PlaneGeometry(1.5, 2.5);
    const doorMaterial = this.painterlyMaterial(0x4a3020);
    const door = new THREE.Mesh(doorGeometry, doorMaterial);
    door.position.set(0, 2.5, 4.51);
    shop.add(door);

    // Door frame
    const frameGeometry = new THREE.BoxGeometry(0.2, 2.7, 0.3);
    const frameMaterial = this.painterlyMaterial(0x3a2010);
    const leftFrame = new THREE.Mesh(frameGeometry, frameMaterial);
    leftFrame.position.set(-0.85, 2.5, 4.5);
    shop.add(leftFrame);
    const rightFrame = new THREE.Mesh(frameGeometry.clone(), frameMaterial);
    rightFrame.position.set(0.85, 2.5, 4.5);
    shop.add(rightFrame);

    // Windows
    for (const side of [-1, 1]) {
      const windowGeometry = new THREE.CircleGeometry(0.6, 16);
      const windowMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xffffcc,
        transparent: true,
        opacity: 0.7 
      });
      const window1 = new THREE.Mesh(windowGeometry, windowMaterial);
      window1.position.set(side * 4.01, 4, 0);
      window1.rotation.y = side * Math.PI / 2;
      shop.add(window1);
      
      // Window frame
      const windowFrameGeometry = new THREE.TorusGeometry(0.7, 0.08, 8, 24);
      const windowFrameMaterial = this.painterlyMaterial(0x3a2010);
      const windowFrame = new THREE.Mesh(windowFrameGeometry, windowFrameMaterial);
      windowFrame.position.set(side * 4.15, 4, 0);
      windowFrame.rotation.y = side * Math.PI / 2;
      shop.add(windowFrame);
    }

    // Sign
    const signPostGeometry = new THREE.CylinderGeometry(0.15, 0.15, 4, 8);
    const signPostMaterial = this.painterlyMaterial(0x4a3020);
    const signPost = new THREE.Mesh(signPostGeometry, signPostMaterial);
    signPost.position.set(5, 3, 3);
    shop.add(signPost);

    const signGeometry = new THREE.BoxGeometry(3, 1.2, 0.2);
    const signMaterial = this.painterlyMaterial(0xd4af37);
    const sign = new THREE.Mesh(signGeometry, signMaterial);
    sign.position.set(5, 5.5, 3);
    sign.rotation.y = -0.3;
    shop.add(sign);

    // Lanterns
    for (const pos of [[3, 5], [-3, 5], [0, -4]]) {
      const lanternGroup = new THREE.Group();
      
      const hookGeometry = new THREE.TorusGeometry(0.15, 0.03, 6, 12, Math.PI);
      const hookMaterial = this.painterlyMaterial(0x2a2a2a);
      const hook = new THREE.Mesh(hookGeometry, hookMaterial);
      hook.rotation.z = Math.PI;
      hook.position.y = 0.3;
      lanternGroup.add(hook);
      
      const lanternBodyGeometry = new THREE.CylinderGeometry(0.25, 0.3, 0.5, 8);
      const lanternBodyMaterial = this.painterlyMaterial(0x8b4513);
      const lanternBody = new THREE.Mesh(lanternBodyGeometry, lanternBodyMaterial);
      lanternGroup.add(lanternBody);
      
      const glowGeometry = new THREE.SphereGeometry(0.2, 12, 12);
      const glowMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xffaa00,
        transparent: true,
        opacity: 0.9 
      });
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      lanternGroup.add(glow);
      
      lanternGroup.position.set(pos[0], 3, pos[1]);
      shop.add(lanternGroup);
    }

    // Barrels and crates
    for (let i = 0; i < 3; i++) {
      const barrelGeometry = new THREE.CylinderGeometry(0.5, 0.55, 1, 16);
      const barrelMaterial = this.painterlyMaterial(0x6b4423);
      const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
      barrel.position.set(-5 + i * 1.2, 1.8, -2);
      barrel.rotation.x = (Math.random() - 0.5) * 0.1;
      shop.add(barrel);
    }

    const crateGeometry = new THREE.BoxGeometry(1, 1, 1);
    const crateMaterial = this.painterlyMaterial(0x7a5a33);
    const crate = new THREE.Mesh(crateGeometry, crateMaterial);
    crate.position.set(4, 1.8, -2);
    crate.rotation.y = 0.3;
    shop.add(crate);

    // Scale the entire shop 5x bigger
    shop.scale.setScalar(5);

    return shop;
  }

  static createCannonball(radius: number = 0.3): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(radius, 16, 16);
    const material = this.painterlyMaterial(0x2a2a2a);
    const ball = new THREE.Mesh(geometry, material);
    ball.castShadow = true;
    return ball;
  }

  // Update time uniform for all painterly materials in a mesh
  static updateTime(mesh: THREE.Object3D, time: number): void {
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.ShaderMaterial) {
        if (child.material.uniforms.uTime) {
          child.material.uniforms.uTime.value = time;
        }
      }
    });
  }
}
