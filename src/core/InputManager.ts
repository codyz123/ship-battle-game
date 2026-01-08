import * as THREE from 'three';
import { gameEvents } from './EventBus';

export interface InputState {
  // Movement
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  
  // Actions
  firing: boolean;
  shiftAbility: boolean;
  spaceAbility: boolean;
  
  // UI
  inventoryToggle: boolean;
  
  // Weapon selection (1-4)
  weaponSelect: number | null;
  
  // Engine switching
  engineSwitch: boolean;
  
  // Mouse
  mouseX: number;
  mouseY: number;
  mouseWorldX: number;
  mouseWorldY: number;
  mouseWorldZ: number;
  
  // Mouse delta for FPS mode
  mouseDeltaX: number;
  mouseDeltaY: number;
}

export class InputManager {
  private keys: Set<string> = new Set();
  private mouseButtons: Set<number> = new Set();
  private mousePosition: THREE.Vector2 = new THREE.Vector2();
  private mouseWorldPosition: THREE.Vector3 = new THREE.Vector3();
  private raycaster: THREE.Raycaster = new THREE.Raycaster();
  private camera: THREE.Camera | null = null;
  private groundPlane: THREE.Plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private targetableObjects: THREE.Object3D[] = [];
  
  private keyJustPressed: Set<string> = new Set();
  private enabled: boolean = true;
  
  // FPS mode - track mouse delta for camera rotation
  public fpsMode: boolean = true; // Enable by default for testing
  private mouseDelta: THREE.Vector2 = new THREE.Vector2();
  private pointerLocked: boolean = false;

  constructor() {
    this.setupListeners();
  }

  private setupListeners(): void {
    window.addEventListener('keydown', this.onKeyDown.bind(this));
    window.addEventListener('keyup', this.onKeyUp.bind(this));
    window.addEventListener('mousedown', this.onMouseDown.bind(this));
    window.addEventListener('mouseup', this.onMouseUp.bind(this));
    window.addEventListener('mousemove', this.onMouseMove.bind(this));
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    
    // Pointer lock for FPS mode - browser auto-exits on ESC
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement !== null;
      console.log('Pointer lock changed:', wasLocked, '->', this.pointerLocked);
      
      // Show/hide cursor based on lock state
      if (this.pointerLocked) {
        document.body.style.cursor = 'none';
      } else {
        document.body.style.cursor = 'default';
      }
    });
    
    // Also listen for pointer lock error
    document.addEventListener('pointerlockerror', (e) => {
      console.error('Pointer lock error:', e);
      this.pointerLocked = false;
      document.body.style.cursor = 'default';
    });
  }
  
  /**
   * Request pointer lock for FPS mode
   */
  requestPointerLock(): void {
    if (this.fpsMode && !this.pointerLocked) {
      document.body.requestPointerLock();
    }
  }
  
  /**
   * Exit pointer lock
   */
  exitPointerLock(): void {
    if (this.pointerLocked) {
      document.exitPointerLock();
    }
  }
  
  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  setCamera(camera: THREE.Camera): void {
    this.camera = camera;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  setTargetableObjects(objects: THREE.Object3D[]): void {
    this.targetableObjects = objects;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;
    
    const key = e.key.toLowerCase();
    if (!this.keys.has(key)) {
      this.keyJustPressed.add(key);
    }
    this.keys.add(key);
    
    // Prevent default for game keys
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'm'].includes(key)) {
      e.preventDefault();
    }
    
    // Handle inventory toggle
    if (key === 'm') {
      gameEvents.emit('ui:openInventory');
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.key.toLowerCase());
  }

  private onMouseDown(e: MouseEvent): void {
    if (!this.enabled) return;
    this.mouseButtons.add(e.button);
  }

  private onMouseUp(e: MouseEvent): void {
    this.mouseButtons.delete(e.button);
  }

  private onMouseMove(e: MouseEvent): void {
    // Track mouse delta for FPS mode (works with or without pointer lock)
    this.mouseDelta.x += e.movementX;
    this.mouseDelta.y += e.movementY;
    
    this.mousePosition.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.mousePosition.y = -(e.clientY / window.innerHeight) * 2 + 1;
    
    // Update world position (only needed for non-FPS mode)
    if (this.camera && !this.fpsMode) {
      this.raycaster.setFromCamera(this.mousePosition, this.camera);
      this.raycaster.ray.intersectPlane(this.groundPlane, this.mouseWorldPosition);
    }
  }

  getState(): InputState {
    // Recalculate world position every frame (camera may have moved)
    if (!this.fpsMode) {
      this.updateWorldPosition();
    }
    
    // Check for weapon selection (1-4)
    let weaponSelect: number | null = null;
    if (this.keyJustPressed.has('1')) weaponSelect = 1;
    else if (this.keyJustPressed.has('2')) weaponSelect = 2;
    else if (this.keyJustPressed.has('3')) weaponSelect = 3;
    else if (this.keyJustPressed.has('4')) weaponSelect = 4;
    
    // Get mouse delta and reset for next frame
    const deltaX = this.mouseDelta.x;
    const deltaY = this.mouseDelta.y;
    this.mouseDelta.set(0, 0);
    
    return {
      forward: this.keys.has('w') || this.keys.has('arrowup'),
      backward: this.keys.has('s') || this.keys.has('arrowdown'),
      left: this.keys.has('a') || this.keys.has('arrowleft'),
      right: this.keys.has('d') || this.keys.has('arrowright'),
      firing: this.mouseButtons.has(0),
      shiftAbility: this.keys.has('shift'),
      spaceAbility: this.keys.has(' '),
      inventoryToggle: this.keyJustPressed.has('m'),
      weaponSelect,
      engineSwitch: this.keyJustPressed.has('e'),
      mouseX: this.mousePosition.x,
      mouseY: this.mousePosition.y,
      mouseWorldX: this.mouseWorldPosition.x,
      mouseWorldY: this.mouseWorldPosition.y,
      mouseWorldZ: this.mouseWorldPosition.z,
      mouseDeltaX: deltaX,
      mouseDeltaY: deltaY,
    };
  }
  
  // Recalculate world position based on current camera (call every frame)
  private updateWorldPosition(): void {
    if (!this.camera) return;
    
    this.raycaster.setFromCamera(this.mousePosition, this.camera);
    
    // Get water plane intersection as fallback
    const waterHit = new THREE.Vector3();
    this.raycaster.ray.intersectPlane(this.groundPlane, waterHit);
    
    // Check for hits on 3D objects (islands, ships, creatures)
    if (this.targetableObjects.length > 0) {
      const intersects = this.raycaster.intersectObjects(this.targetableObjects, true);
      
      // Find the first valid hit that's clearly above water
      for (const hit of intersects) {
        if (hit.point.y > 1 && hit.face) {
          // Adjust target point slightly upward along the surface normal
          // This compensates for the cannonball arc hitting lower parts of sloped surfaces
          const normal = hit.face.normal.clone();
          // Transform normal to world space
          if (hit.object instanceof THREE.Mesh) {
            normal.transformDirection(hit.object.matrixWorld);
          }
          // Add offset in the upward component of the normal
          const upwardOffset = Math.max(0, normal.y) * 3 + 1;
          const adjustedPoint = hit.point.clone();
          adjustedPoint.y += upwardOffset;
          
          this.mouseWorldPosition.copy(adjustedPoint);
          return;
        } else if (hit.point.y > 1) {
          this.mouseWorldPosition.copy(hit.point);
          return;
        }
      }
    }
    
    // Fall back to water plane (y=0)
    this.mouseWorldPosition.copy(waterHit);
  }

  // Clear one-frame inputs
  update(): void {
    this.keyJustPressed.clear();
  }

  isKeyDown(key: string): boolean {
    return this.keys.has(key.toLowerCase());
  }

  isKeyJustPressed(key: string): boolean {
    return this.keyJustPressed.has(key.toLowerCase());
  }

  isMouseButtonDown(button: number): boolean {
    return this.mouseButtons.has(button);
  }

  getMouseWorldPosition(): THREE.Vector3 {
    return this.mouseWorldPosition.clone();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown.bind(this));
    window.removeEventListener('keyup', this.onKeyUp.bind(this));
    window.removeEventListener('mousedown', this.onMouseDown.bind(this));
    window.removeEventListener('mouseup', this.onMouseUp.bind(this));
    window.removeEventListener('mousemove', this.onMouseMove.bind(this));
  }
}


