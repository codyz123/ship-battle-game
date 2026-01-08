# Ship Battle Game

A browser-based 3D ship battle game with procedural ocean generation, stylized painterly graphics, and intense naval combat.

## Features

- **Procedurally Generated World**: Each game features a unique ocean with randomly placed islands, creatures, and shops
- **Stylized 3D Graphics**: Custom shaders create an oil-painted aesthetic
- **Combat System**: Multiple weapons including cannons, shotguns, machine guns, and flamethrowers
- **Equipment & Upgrades**: Customize your ship with different weapons, hulls, and engines
- **Sea Creatures**: Battle crabs, octopi, and gobbler fish for loot
- **Fog of War**: Explore the unknown ocean, revealing the map as you go
- **AI Opponents**: Face off against 5 computer-controlled pirate ships

## Controls

| Action | Key/Button |
|--------|------------|
| Move Forward | W / Up Arrow |
| Move Backward | S / Down Arrow |
| Turn Left | A / Left Arrow |
| Turn Right | D / Right Arrow |
| Fire Weapon | Left Mouse Button |
| Ability 1 | Shift |
| Ability 2 | Space |
| Open Inventory | M |

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

The game will open automatically at `http://localhost:3000`

### Building for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

## Game Systems

### Ships

Every ship starts with:
- Basic Cannon (weapon)
- Basic Engine
- Basic Hull
- 24-slot inventory (6x4 grid)
- 2 ability slots (Shift and Space)

### Weapons

| Weapon | Damage | Range | Special |
|--------|--------|-------|---------|
| Basic Cannon | 15 | 150 | Standard cannon |
| Long Cannon | 15 | 250 | Extended range |
| Grapeshot | 6×8 | 80 | Spread shot |
| Repeating Cannon | 5 | 180 | Rapid fire |
| Greek Fire | 3 | 60 | Burns over time |

### Engines

| Engine | Speed | Special |
|--------|-------|---------|
| Basic | 1.0x | None |
| Swift | 1.1x | Slightly faster |
| Burst | 1.0x | Speed burst ability |

### Hulls

| Hull | Armor | Special |
|------|-------|---------|
| Basic | 0 | None |
| Armored | 20% DR | Damage reduction |
| Reflective | 5 | Shrapnel on hit |

### Creatures

- **Sea Crab**: Weak, charges at ships
- **Octopus**: Hides underwater, strikes with tentacles
- **Gobbler Fish**: Persistent chaser with big teeth

## Tech Stack

- **Three.js**: 3D rendering
- **TypeScript**: Type-safe code
- **Vite**: Fast development and building
- **Custom GLSL Shaders**: Painterly visual effects

## Project Structure

```
src/
├── main.ts              # Entry point
├── game/               # Game loop and state
├── core/               # Entity system, events, input
├── world/              # Ocean, islands, fog of war
├── entities/           # Ships, projectiles, creatures
├── equipment/          # Weapons, engines, hulls
├── systems/            # AI, physics
├── inventory/          # Item and inventory management
├── ui/                 # HUD, minimap, menus
├── rendering/          # Scene, camera, shaders
└── utils/              # Constants, math helpers
```

## License

MIT


