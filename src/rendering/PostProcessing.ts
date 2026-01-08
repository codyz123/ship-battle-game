import * as THREE from 'three';

// Simple post-processing pass for painterly effect
export class PostProcessing {
  private composer: {
    render: () => void;
    setSize: (width: number, height: number) => void;
  };
  private renderTarget: THREE.WebGLRenderTarget;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private quad: THREE.Mesh;
  private material: THREE.ShaderMaterial;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private mainScene: THREE.Scene,
    private mainCamera: THREE.Camera
  ) {
    // Create render target
    this.renderTarget = new THREE.WebGLRenderTarget(
      window.innerWidth,
      window.innerHeight,
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
      }
    );

    // Create post-processing scene
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Create shader material for painterly effect
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uTime: { value: 0 },
        uVignetteStrength: { value: 0.3 },
        uSaturation: { value: 1.1 },
        uContrast: { value: 1.05 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uVignetteStrength;
        uniform float uSaturation;
        uniform float uContrast;
        
        varying vec2 vUv;
        
        // Color grading for warm, painted look
        vec3 colorGrade(vec3 color) {
          // Warm highlights
          vec3 warm = vec3(1.05, 1.0, 0.95);
          // Cool shadows
          vec3 cool = vec3(0.95, 0.97, 1.05);
          
          float luminance = dot(color, vec3(0.299, 0.587, 0.114));
          vec3 graded = mix(color * cool, color * warm, luminance);
          
          return graded;
        }
        
        // Vignette effect
        float vignette(vec2 uv) {
          vec2 center = uv - 0.5;
          float dist = length(center);
          return 1.0 - smoothstep(0.4, 0.8, dist) * uVignetteStrength;
        }
        
        // Adjust saturation
        vec3 adjustSaturation(vec3 color, float saturation) {
          float grey = dot(color, vec3(0.299, 0.587, 0.114));
          return mix(vec3(grey), color, saturation);
        }
        
        // Adjust contrast
        vec3 adjustContrast(vec3 color, float contrast) {
          return (color - 0.5) * contrast + 0.5;
        }
        
        void main() {
          vec4 texel = texture2D(tDiffuse, vUv);
          vec3 color = texel.rgb;
          
          // Apply color grading
          color = colorGrade(color);
          
          // Adjust saturation
          color = adjustSaturation(color, uSaturation);
          
          // Adjust contrast
          color = adjustContrast(color, uContrast);
          
          // Apply vignette
          color *= vignette(vUv);
          
          // Subtle film grain
          float grain = (fract(sin(dot(vUv * uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.03;
          color += grain;
          
          gl_FragColor = vec4(color, texel.a);
        }
      `,
    });

    // Create full-screen quad
    const geometry = new THREE.PlaneGeometry(2, 2);
    this.quad = new THREE.Mesh(geometry, this.material);
    this.scene.add(this.quad);

    // Create composer-like interface
    this.composer = {
      render: () => this.render(),
      setSize: (width: number, height: number) => this.setSize(width, height),
    };

    // Handle resize
    window.addEventListener('resize', () => {
      this.setSize(window.innerWidth, window.innerHeight);
    });
  }

  private render(): void {
    // Render main scene to render target
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(this.mainScene, this.mainCamera);

    // Render post-processing
    this.renderer.setRenderTarget(null);
    this.material.uniforms.tDiffuse.value = this.renderTarget.texture;
    this.material.uniforms.uTime.value = performance.now() / 1000;
    this.renderer.render(this.scene, this.camera);
  }

  private setSize(width: number, height: number): void {
    this.renderTarget.setSize(width, height);
    this.material.uniforms.uResolution.value.set(width, height);
  }

  getComposer(): { render: () => void; setSize: (width: number, height: number) => void } {
    return this.composer;
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}


