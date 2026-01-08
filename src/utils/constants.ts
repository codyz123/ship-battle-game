// World constants
export const WORLD_SIZE = 2000; // World is 2000x2000 units
export const WORLD_HALF = WORLD_SIZE / 2;

// Ship constants
export const SHIP_BASE_SPEED = 50;
export const SHIP_BASE_TURN_SPEED = 1.5;
export const SHIP_BASE_HEALTH = 100;
export const SHIP_HEALTH_REGEN = 2; // HP per second
export const SHIP_COLLISION_DAMAGE = 10;

// Combat constants
export const BASIC_CANNON_DAMAGE = 15;
export const BASIC_CANNON_RANGE = 150;
export const BASIC_CANNON_SPEED = 200;
export const BASIC_CANNON_COOLDOWN = 1.0; // seconds

// Physics constants
export const WATER_FRICTION = 0.98;
export const LAND_COLLISION_DAMAGE = 5;

// UI constants
export const MINIMAP_SIZE = 200;
export const INVENTORY_COLS = 6;
export const INVENTORY_ROWS = 4;

// Game constants
export const AI_SHIP_COUNT = 5;
export const CREATURE_COUNT = 20;
export const SHOP_COUNT = 3;

// Colors (for painterly aesthetic)
export const COLORS = {
  // Ocean palette - brighter, more vibrant colors
  oceanDeep: 0x1e6091,
  oceanMid: 0x3498db,
  oceanShallow: 0x5dade2,
  oceanFoam: 0xd4f1f9,
  
  // Ship colors
  shipWood: 0x8b4513,
  shipSail: 0xfaf0e6,
  shipMetal: 0x4a4a4a,
  
  // UI colors
  gold: 0xd4af37,
  healthRed: 0xc0392b,
  healthGreen: 0x27ae60,
  
  // Land colors
  sand: 0xf4d03f,
  grass: 0x2ecc71,
  rock: 0x5c4033, // Dark brown
};

