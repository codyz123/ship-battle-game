import * as THREE from 'three';

export class SceneManager {
  public scene: THREE.Scene;
  public renderer: THREE.WebGLRenderer;
  public camera: THREE.PerspectiveCamera;
  
  private canvas: HTMLCanvasElement;
  private ambientLight: THREE.AmbientLight;
  private directionalLight: THREE.DirectionalLight;
  private skyDome: THREE.Mesh | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    
    // Create scene - no background color, sky dome will be the background
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xA8D0E8, 800, 2500); // Match sky, distance-based only
    
    // Create renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.8;
    
    // Create camera
    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      5000 // Extended for sky dome
    );
    this.camera.position.set(0, 100, 100);
    this.camera.lookAt(0, 0, 0);
    
    // Create sky dome after camera (needs to know far plane)
    this.createSkyAndClouds();
    
    // Setup lighting - brighter overall
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(this.ambientLight);
    
    this.directionalLight = new THREE.DirectionalLight(0xfffaed, 2.0);
    this.directionalLight.position.set(100, 300, 150);
    this.directionalLight.castShadow = true;
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.directionalLight.shadow.camera.near = 50;
    this.directionalLight.shadow.camera.far = 600;
    this.directionalLight.shadow.camera.left = -250;
    this.directionalLight.shadow.camera.right = 250;
    this.directionalLight.shadow.camera.top = 250;
    this.directionalLight.shadow.camera.bottom = -250;
    this.scene.add(this.directionalLight);
    
    // Add hemisphere light for more natural, brighter lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x4a90d9, 0.6);
    this.scene.add(hemiLight);
    
    // Additional fill light to reduce dark areas
    const fillLight = new THREE.DirectionalLight(0xadd8e6, 0.5);
    fillLight.position.set(-100, 100, -100);
    this.scene.add(fillLight);
    
    // Handle resize
    window.addEventListener('resize', this.onResize.bind(this));
  }

  /**
   * Set the view distance (affects fog and camera far plane)
   */
  setViewDistance(distance: number): void {
    // Update fog - match sky color, pure distance-based
    this.scene.fog = new THREE.Fog(0xA8D0E8, distance * 0.4, distance);
    
    // Update camera far plane - extend it to include sky dome
    const skyDistance = distance * 1.5;
    this.camera.far = skyDistance + 100;
    this.camera.updateProjectionMatrix();
    
    // Scale sky dome to fit just inside far plane
    if (this.skyDome) {
      this.skyDome.scale.setScalar(skyDistance);
    }
  }

  private onResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  add(object: THREE.Object3D): void {
    this.scene.add(object);
  }

  remove(object: THREE.Object3D): void {
    this.scene.remove(object);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize.bind(this));
    this.renderer.dispose();
  }

  private createSkyAndClouds(): void {
    // Create a large sky dome with procedural clouds baked into the shader
    // This is much more performant than 3D cloud geometry
    // Sky dome should be large but within camera far plane
    // It will be scaled to match far plane in setViewDistance
    const skyGeometry = new THREE.SphereGeometry(1, 32, 16); // Unit sphere, will be scaled
    
    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x4A90D9) },
        bottomColor: { value: new THREE.Color(0xA8D0E8) }, // Match fog color
        cloudColor: { value: new THREE.Color(0xFFFFFF) },
        sunDirection: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() }
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec3 vPosition;
        void main() {
          vPosition = position;
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 cloudColor;
        uniform vec3 sunDirection;
        varying vec3 vWorldPosition;
        varying vec3 vPosition;
        
        // Simple hash for noise
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        
        // Value noise
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        
        // FBM for clouds
        float fbm(vec2 p) {
          float f = 0.0;
          f += 0.5000 * noise(p); p *= 2.02;
          f += 0.2500 * noise(p); p *= 2.03;
          f += 0.1250 * noise(p); p *= 2.01;
          f += 0.0625 * noise(p);
          return f / 0.9375;
        }
        
        void main() {
          vec3 dir = normalize(vPosition);
          float h = dir.y;
          
          // Sky gradient
          float skyGradient = max(pow(max(h, 0.0), 0.5), 0.0);
          vec3 skyColor = mix(bottomColor, topColor, skyGradient);
          
          // Only render clouds above horizon
          if (h > 0.05) {
            // Project position onto a flat plane for cloud UVs
            vec2 cloudUV = dir.xz / (h + 0.1) * 0.15;
            
            // Multiple cloud layers
            float cloud1 = fbm(cloudUV * 3.0);
            float cloud2 = fbm(cloudUV * 5.0 + vec2(100.0, 50.0));
            
            // Combine and threshold for cloud shapes
            float clouds = cloud1 * 0.6 + cloud2 * 0.4;
            clouds = smoothstep(0.4, 0.7, clouds);
            
            // Fade clouds near horizon
            float horizonFade = smoothstep(0.05, 0.3, h);
            clouds *= horizonFade;
            
            // Subtle cloud lighting
            float cloudLight = 0.9 + 0.1 * dot(dir, sunDirection);
            vec3 litCloudColor = cloudColor * cloudLight;
            
            // Mix clouds with sky
            skyColor = mix(skyColor, litCloudColor, clouds * 0.85);
          }
          
          gl_FragColor = vec4(skyColor, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false // Sky shouldn't be affected by fog
    });
    
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    sky.scale.setScalar(4500); // Initial scale, will be updated by setViewDistance
    sky.renderOrder = -1000; // Render first (behind everything)
    this.skyDome = sky;
    this.scene.add(sky);
  }

  /**
   * Update sky dome position to follow the camera
   */
  updateSkyPosition(): void {
    if (this.skyDome) {
      this.skyDome.position.copy(this.camera.position);
    }
  }
}

