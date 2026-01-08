import * as THREE from 'three';

/**
 * Procedural texture generator for high-quality game materials
 * Creates PBR textures (diffuse, normal, roughness) programmatically
 */
export class TextureGenerator {
  
  /**
   * Create a wood plank texture with grain and knots
   */
  static createWoodTexture(
    width: number = 512,
    height: number = 512,
    options: {
      baseColor?: string;
      grainColor?: string;
      knotColor?: string;
      grainDensity?: number;
    } = {}
  ): THREE.CanvasTexture {
    const {
      baseColor = '#8B5A2B',
      grainColor = '#6B4423',
      knotColor = '#4A2C1A',
      grainDensity = 40,
    } = options;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Base color
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, width, height);

    // Wood grain lines
    ctx.strokeStyle = grainColor;
    for (let i = 0; i < grainDensity; i++) {
      const y = (i / grainDensity) * height;
      const wobble = Math.sin(i * 0.3) * 5;
      
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.globalAlpha = 0.3 + Math.random() * 0.4;
      
      ctx.beginPath();
      ctx.moveTo(0, y + wobble);
      
      for (let x = 0; x < width; x += 10) {
        const noiseY = y + wobble + Math.sin(x * 0.02 + i) * 3 + Math.random() * 2;
        ctx.lineTo(x, noiseY);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Wood knots
    const numKnots = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < numKnots; i++) {
      const kx = Math.random() * width;
      const ky = Math.random() * height;
      const kr = 10 + Math.random() * 20;

      const gradient = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr);
      gradient.addColorStop(0, knotColor);
      gradient.addColorStop(0.5, grainColor);
      gradient.addColorStop(1, 'transparent');

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr, kr * 0.6, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      // Knot rings
      ctx.strokeStyle = knotColor;
      ctx.lineWidth = 1;
      for (let r = 3; r < kr; r += 4) {
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.ellipse(kx, ky, r, r * 0.6, Math.random() * 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Add some noise for texture
    const imageData = ctx.getImageData(0, 0, width, height);
    for (let i = 0; i < imageData.data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 20;
      imageData.data[i] = Math.max(0, Math.min(255, imageData.data[i] + noise));
      imageData.data[i + 1] = Math.max(0, Math.min(255, imageData.data[i + 1] + noise));
      imageData.data[i + 2] = Math.max(0, Math.min(255, imageData.data[i + 2] + noise));
    }
    ctx.putImageData(imageData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    return texture;
  }

  /**
   * Create a fabric/sail texture with weave pattern
   */
  static createFabricTexture(
    width: number = 256,
    height: number = 256,
    options: {
      baseColor?: string;
      threadColor?: string;
      weaveSize?: number;
    } = {}
  ): THREE.CanvasTexture {
    const {
      baseColor = '#F5F5DC',
      threadColor = '#E8E8D0',
      weaveSize = 4,
    } = options;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Base color
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, width, height);

    // Weave pattern
    ctx.fillStyle = threadColor;
    for (let y = 0; y < height; y += weaveSize * 2) {
      for (let x = 0; x < width; x += weaveSize * 2) {
        // Horizontal threads
        ctx.fillRect(x, y, weaveSize, weaveSize);
        ctx.fillRect(x + weaveSize, y + weaveSize, weaveSize, weaveSize);
      }
    }

    // Add slight color variation for realism
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < 50; i++) {
      const sx = Math.random() * width;
      const sy = Math.random() * height;
      const sr = 20 + Math.random() * 40;
      
      ctx.fillStyle = Math.random() > 0.5 ? '#FFFFFF' : '#D0D0C0';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Add creases/folds
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * width, 0);
      ctx.bezierCurveTo(
        Math.random() * width, height * 0.3,
        Math.random() * width, height * 0.7,
        Math.random() * width, height
      );
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Create a metal texture with scratches and wear
   */
  static createMetalTexture(
    width: number = 256,
    height: number = 256,
    options: {
      baseColor?: string;
      highlightColor?: string;
      scratchColor?: string;
    } = {}
  ): THREE.CanvasTexture {
    const {
      baseColor = '#3A3A3A',
      highlightColor = '#5A5A5A',
      scratchColor = '#2A2A2A',
    } = options;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Base gradient
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, highlightColor);
    gradient.addColorStop(0.5, baseColor);
    gradient.addColorStop(1, highlightColor);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Brushed metal effect
    ctx.strokeStyle = highlightColor;
    ctx.globalAlpha = 0.3;
    for (let i = 0; i < 200; i++) {
      ctx.lineWidth = Math.random() * 2;
      ctx.beginPath();
      const y = Math.random() * height;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y + (Math.random() - 0.5) * 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Scratches
    ctx.strokeStyle = scratchColor;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 15; i++) {
      ctx.lineWidth = 1 + Math.random();
      ctx.beginPath();
      const startX = Math.random() * width;
      const startY = Math.random() * height;
      ctx.moveTo(startX, startY);
      ctx.lineTo(
        startX + (Math.random() - 0.5) * 100,
        startY + (Math.random() - 0.5) * 100
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Specular spots
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * width,
        Math.random() * height,
        5 + Math.random() * 15,
        5 + Math.random() * 15,
        Math.random() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Create a water/ocean normal map for realistic waves
   */
  static createWaterNormalMap(
    width: number = 512,
    height: number = 512,
    scale: number = 1
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Create height map first
    const heightData = new Float32Array(width * height);
    
    // Multiple octaves of noise for realistic waves
    for (let octave = 0; octave < 4; octave++) {
      const frequency = Math.pow(2, octave) * scale;
      const amplitude = 1 / Math.pow(2, octave);
      
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const nx = x / width * frequency;
          const ny = y / height * frequency;
          
          // Simple sine-based noise
          const noise = 
            Math.sin(nx * Math.PI * 2) * Math.cos(ny * Math.PI * 2) * 0.5 +
            Math.sin((nx + ny) * Math.PI * 4) * 0.3 +
            Math.sin((nx - ny) * Math.PI * 6) * 0.2;
          
          heightData[y * width + x] += noise * amplitude;
        }
      }
    }

    // Convert height map to normal map
    const imageData = ctx.createImageData(width, height);
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        
        // Sample neighboring heights
        const left = heightData[y * width + ((x - 1 + width) % width)];
        const right = heightData[y * width + ((x + 1) % width)];
        const up = heightData[((y - 1 + height) % height) * width + x];
        const down = heightData[((y + 1) % height) * width + x];
        
        // Calculate normal
        const nx = (left - right) * 2;
        const ny = (up - down) * 2;
        const nz = 1;
        
        // Normalize
        const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
        
        // Convert to RGB (normal map format)
        const pixelIdx = idx * 4;
        imageData.data[pixelIdx] = Math.floor((nx / length * 0.5 + 0.5) * 255);
        imageData.data[pixelIdx + 1] = Math.floor((ny / length * 0.5 + 0.5) * 255);
        imageData.data[pixelIdx + 2] = Math.floor((nz / length * 0.5 + 0.5) * 255);
        imageData.data[pixelIdx + 3] = 255;
      }
    }
    
    ctx.putImageData(imageData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Create environment/reflection cube map for metallic surfaces
   */
  static createSkyGradientTexture(
    size: number = 256
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Sky gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, '#87CEEB');      // Light sky blue
    gradient.addColorStop(0.3, '#5DA9D6');    // Medium sky
    gradient.addColorStop(0.6, '#1E6091');    // Ocean horizon
    gradient.addColorStop(1, '#0D3A5C');      // Deep ocean

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // Sun glow
    const sunGradient = ctx.createRadialGradient(
      size * 0.7, size * 0.2, 0,
      size * 0.7, size * 0.2, size * 0.3
    );
    sunGradient.addColorStop(0, 'rgba(255, 250, 200, 0.8)');
    sunGradient.addColorStop(0.3, 'rgba(255, 200, 100, 0.3)');
    sunGradient.addColorStop(1, 'rgba(255, 200, 100, 0)');

    ctx.fillStyle = sunGradient;
    ctx.fillRect(0, 0, size, size);

    // Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    for (let i = 0; i < 5; i++) {
      const cx = Math.random() * size;
      const cy = size * 0.1 + Math.random() * size * 0.2;
      
      for (let j = 0; j < 5; j++) {
        ctx.beginPath();
        ctx.arc(
          cx + (j - 2) * 20,
          cy + Math.sin(j) * 10,
          15 + Math.random() * 15,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    return texture;
  }
}

