import { WORLD_SIZE, WORLD_HALF } from '../utils/constants';

export class FogOfWar {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private resolution: number;
  private revealed: boolean[][];
  private revealRadius: number;

  constructor(resolution: number = 128) {
    this.resolution = resolution;
    this.revealRadius = 100; // World units

    // Create canvas for fog texture
    this.canvas = document.createElement('canvas');
    this.canvas.width = resolution;
    this.canvas.height = resolution;
    this.ctx = this.canvas.getContext('2d')!;

    // Initialize revealed array
    this.revealed = [];
    for (let y = 0; y < resolution; y++) {
      this.revealed[y] = [];
      for (let x = 0; x < resolution; x++) {
        this.revealed[y][x] = false;
      }
    }

    // Start with fog
    this.ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    this.ctx.fillRect(0, 0, resolution, resolution);
  }

  // Reveal fog around a world position
  reveal(worldX: number, worldZ: number, radius?: number): void {
    const r = radius ?? this.revealRadius;
    
    // Convert world position to texture coordinates
    const texX = ((worldX + WORLD_HALF) / WORLD_SIZE) * this.resolution;
    const texY = ((worldZ + WORLD_HALF) / WORLD_SIZE) * this.resolution;
    const texRadius = (r / WORLD_SIZE) * this.resolution;

    // Mark cells as revealed
    const minX = Math.max(0, Math.floor(texX - texRadius));
    const maxX = Math.min(this.resolution - 1, Math.ceil(texX + texRadius));
    const minY = Math.max(0, Math.floor(texY - texRadius));
    const maxY = Math.min(this.resolution - 1, Math.ceil(texY + texRadius));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - texX;
        const dy = y - texY;
        if (dx * dx + dy * dy <= texRadius * texRadius) {
          this.revealed[y][x] = true;
        }
      }
    }

    // Update canvas with soft edges
    this.updateCanvas();
  }

  private updateCanvas(): void {
    const imageData = this.ctx.createImageData(this.resolution, this.resolution);
    const data = imageData.data;

    for (let y = 0; y < this.resolution; y++) {
      for (let x = 0; x < this.resolution; x++) {
        const idx = (y * this.resolution + x) * 4;
        
        if (this.revealed[y][x]) {
          // Transparent where revealed
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        } else {
          // Check for nearby revealed cells for soft edge
          let nearReveal = false;
          const edgeRadius = 3;
          for (let dy = -edgeRadius; dy <= edgeRadius && !nearReveal; dy++) {
            for (let dx = -edgeRadius; dx <= edgeRadius; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < this.resolution && ny >= 0 && ny < this.resolution) {
                if (this.revealed[ny][nx]) {
                  nearReveal = true;
                  break;
                }
              }
            }
          }
          
          if (nearReveal) {
            // Semi-transparent edge
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = 128;
          } else {
            // Fully opaque fog
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = 255;
          }
        }
      }
    }

    this.ctx.putImageData(imageData, 0, 0);
  }

  // Check if a world position has been revealed
  isRevealed(worldX: number, worldZ: number): boolean {
    const texX = Math.floor(((worldX + WORLD_HALF) / WORLD_SIZE) * this.resolution);
    const texY = Math.floor(((worldZ + WORLD_HALF) / WORLD_SIZE) * this.resolution);
    
    if (texX < 0 || texX >= this.resolution || texY < 0 || texY >= this.resolution) {
      return false;
    }
    
    return this.revealed[texY][texX];
  }

  // Get the fog canvas (for minimap rendering)
  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  // Get percentage of map revealed
  getRevealedPercentage(): number {
    let revealed = 0;
    let total = 0;
    
    for (let y = 0; y < this.resolution; y++) {
      for (let x = 0; x < this.resolution; x++) {
        total++;
        if (this.revealed[y][x]) revealed++;
      }
    }
    
    return (revealed / total) * 100;
  }

  // Reset fog
  reset(): void {
    for (let y = 0; y < this.resolution; y++) {
      for (let x = 0; x < this.resolution; x++) {
        this.revealed[y][x] = false;
      }
    }
    this.ctx.fillStyle = 'rgba(0, 0, 0, 1)';
    this.ctx.fillRect(0, 0, this.resolution, this.resolution);
  }
}

