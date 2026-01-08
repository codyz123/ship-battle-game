import * as THREE from 'three';
import { lerp } from '../utils/math';

export interface CameraConfig {
  followDistance: number;
  followHeight: number;
  followAngle: number; // Radians, angle from vertical
  smoothing: number;
  lookAhead: number;
}

const DEFAULT_CONFIG: CameraConfig = {
  followDistance: 80,
  followHeight: 60,
  followAngle: Math.PI / 6, // 30 degrees
  smoothing: 0.08,
  lookAhead: 20,
};

export class CameraController {
  private camera: THREE.PerspectiveCamera;
  private config: CameraConfig;
  private targetPosition: THREE.Vector3 = new THREE.Vector3();
  private currentPosition: THREE.Vector3 = new THREE.Vector3();
  private lookTarget: THREE.Vector3 = new THREE.Vector3();
  private lastTargetX: number = 0;
  private lastTargetZ: number = 0;
  private isInitialized: boolean = false;
  
  // Shake state - integrated into main update loop (no separate RAF!)
  private shakeIntensity: number = 0;
  private shakeStartTime: number = 0;
  private shakeDuration: number = 0;
  
  // FPS-style camera mode (third-person with mouse-controlled aiming)
  public fpsMode: boolean = true; // Enable FPS mode by default for testing
  private yaw: number = 0; // Horizontal rotation (radians)
  private pitch: number = -0.5; // Vertical rotation (radians) - look down at ship
  private readonly minPitch: number = -Math.PI / 2 + 0.1; // Almost straight down (leave tiny margin to avoid gimbal lock)
  private readonly maxPitch: number = Math.PI / 2 - 0.1; // Almost straight up
  private readonly mouseSensitivity: number = 0.002;

  constructor(camera: THREE.PerspectiveCamera, config: Partial<CameraConfig> = {}) {
    this.camera = camera;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }
  
  /**
   * Apply mouse movement delta to rotate the camera (FPS style)
   */
  applyMouseDelta(deltaX: number, deltaY: number): void {
    if (!this.fpsMode) return;
    
    this.yaw -= deltaX * this.mouseSensitivity;
    this.pitch -= deltaY * this.mouseSensitivity;
    
    // Clamp pitch to prevent flipping
    this.pitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.pitch));
  }
  
  /**
   * Get the world position where the camera ray hits the water (y=0)
   * Accounts for reticle being at 1/3 from top of screen (not centered)
   */
  getAimTarget(_shipX: number, _shipZ: number): { x: number, y: number, z: number } {
    // Reticle is at 1/3 from top, which means we need to aim slightly higher than center
    // In normalized screen coordinates: center is 0, top is 1, bottom is -1
    // 1/3 from top = 1 - (1/3)*2 = 0.333... in normalized Y
    // This translates to a pitch offset
    const reticleOffsetY = 0.333; // Normalized screen offset (positive = above center)
    const fov = this.camera.fov * (Math.PI / 180); // FOV in radians
    const pitchOffset = reticleOffsetY * (fov / 2); // Offset in radians
    
    // Calculate look direction with pitch offset for reticle position
    const adjustedPitch = this.pitch + pitchOffset;
    const lookDir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(adjustedPitch),
      Math.sin(adjustedPitch),
      Math.cos(this.yaw) * Math.cos(adjustedPitch)
    );
    
    // If looking up or horizontal, use a far distance
    if (lookDir.y >= 0) {
      const farDistance = 500;
      return {
        x: this.camera.position.x + lookDir.x * farDistance,
        y: 0,
        z: this.camera.position.z + lookDir.z * farDistance,
      };
    }
    
    // Calculate where the ray from camera hits y=0 (water level)
    // Ray: P = camera.position + t * lookDir
    // At y=0: camera.y + t * lookDir.y = 0
    // t = -camera.y / lookDir.y
    const t = -this.camera.position.y / lookDir.y;
    
    // Clamp t to reasonable range (don't aim behind or too far)
    const clampedT = Math.max(10, Math.min(t, 1000));
    
    return {
      x: this.camera.position.x + lookDir.x * clampedT,
      y: 0,
      z: this.camera.position.z + lookDir.z * clampedT,
    };
  }
  
  /**
   * Get the current camera yaw (for ship weapon aiming)
   */
  getYaw(): number {
    return this.yaw;
  }

  update(
    targetX: number,
    targetZ: number,
    targetRotation: number,
    velocityX: number,
    velocityZ: number
  ): void {
    if (this.fpsMode) {
      this.updateFPS(targetX, targetZ);
      return;
    }
    
    // Original third-person camera logic below
    // Calculate ideal camera position (behind and above target)
    const offsetX = -Math.sin(targetRotation) * this.config.followDistance;
    const offsetZ = -Math.cos(targetRotation) * this.config.followDistance;
    
    this.targetPosition.set(
      targetX + offsetX,
      this.config.followHeight,
      targetZ + offsetZ
    );
    
    // Detect sudden large displacement (collision bounce, knockback, etc.)
    const targetDeltaX = targetX - this.lastTargetX;
    const targetDeltaZ = targetZ - this.lastTargetZ;
    const targetDisplacement = Math.sqrt(targetDeltaX * targetDeltaX + targetDeltaZ * targetDeltaZ);
    
    // If the target moved a lot suddenly (more than what velocity would explain),
    // snap the camera to follow immediately to prevent visual doubling
    const expectedMovement = Math.sqrt(velocityX * velocityX + velocityZ * velocityZ) * 0.02; // Approximate frame movement
    const isLargeDisplacement = targetDisplacement > Math.max(expectedMovement * 3, 5);
    
    // Use faster smoothing or instant snap for large displacements
    let effectiveSmoothing = this.config.smoothing;
    if (!this.isInitialized) {
      // First frame - snap immediately
      effectiveSmoothing = 1;
      this.isInitialized = true;
    } else if (isLargeDisplacement) {
      // Large sudden movement - use very fast catch-up
      effectiveSmoothing = 0.5;
    }
    
    // Smooth camera movement
    this.currentPosition.x = lerp(
      this.currentPosition.x,
      this.targetPosition.x,
      effectiveSmoothing
    );
    this.currentPosition.y = lerp(
      this.currentPosition.y,
      this.targetPosition.y,
      effectiveSmoothing
    );
    this.currentPosition.z = lerp(
      this.currentPosition.z,
      this.targetPosition.z,
      effectiveSmoothing
    );
    
    // Update last target position for next frame
    this.lastTargetX = targetX;
    this.lastTargetZ = targetZ;
    
    // Apply shake offset if active (integrated into main loop - no separate RAF!)
    const currentTime = performance.now();
    let shakeOffsetX = 0, shakeOffsetY = 0, shakeOffsetZ = 0;
    
    if (this.shakeIntensity > 0 && this.shakeDuration > 0) {
      const elapsed = currentTime - this.shakeStartTime;
      const progress = elapsed / this.shakeDuration;
      
      if (progress < 1) {
        const decay = 1 - progress;
        shakeOffsetX = (Math.random() - 0.5) * this.shakeIntensity * decay;
        shakeOffsetY = (Math.random() - 0.5) * this.shakeIntensity * decay;
        shakeOffsetZ = (Math.random() - 0.5) * this.shakeIntensity * decay;
      } else {
        // Shake finished
        this.shakeIntensity = 0;
      }
    }
    
    // Apply to camera (base position + shake offset)
    this.camera.position.set(
      this.currentPosition.x + shakeOffsetX,
      this.currentPosition.y + shakeOffsetY,
      this.currentPosition.z + shakeOffsetZ
    );
    
    // Look at a point ahead of the target (based on velocity)
    // Camera should mostly look forward but angled down enough to see around the ship
    const speed = Math.sqrt(velocityX * velocityX + velocityZ * velocityZ);
    const lookAheadFactor = Math.min(speed / 50, 1) * this.config.lookAhead;
    
    // Base look ahead distance - always looking somewhat forward even when stationary
    const baseLookAhead = 30;
    const totalLookAhead = baseLookAhead + lookAheadFactor;
    
    // Look target Y - slightly elevated but not too much so we can see behind a bit
    const lookTargetY = 5;
    
    this.lookTarget.set(
      targetX + Math.sin(targetRotation) * totalLookAhead,
      lookTargetY,
      targetZ + Math.cos(targetRotation) * totalLookAhead
    );
    
    // Smoothly interpolate look target
    const currentLook = new THREE.Vector3();
    this.camera.getWorldDirection(currentLook);
    
    this.camera.lookAt(this.lookTarget);
  }
  
  /**
   * FPS-style camera update - camera follows mouse, crosshair fixed at center
   * But third-person view so you can see the ship
   */
  private updateFPS(targetX: number, targetZ: number): void {
    // Camera position: above and behind the ship (third-person distance)
    const cameraHeight = 70; // Higher for better view
    const cameraOffset = 100; // Further back to see the whole ship
    
    // Position camera behind ship based on look direction (yaw)
    const offsetX = -Math.sin(this.yaw) * cameraOffset;
    const offsetZ = -Math.cos(this.yaw) * cameraOffset;
    
    this.targetPosition.set(
      targetX + offsetX,
      cameraHeight,
      targetZ + offsetZ
    );
    
    // Smooth camera position
    const smoothing = 0.15;
    this.currentPosition.x = lerp(this.currentPosition.x, this.targetPosition.x, smoothing);
    this.currentPosition.y = lerp(this.currentPosition.y, this.targetPosition.y, smoothing);
    this.currentPosition.z = lerp(this.currentPosition.z, this.targetPosition.z, smoothing);
    
    // Apply shake
    const currentTime = performance.now();
    let shakeOffsetX = 0, shakeOffsetY = 0, shakeOffsetZ = 0;
    
    if (this.shakeIntensity > 0 && this.shakeDuration > 0) {
      const elapsed = currentTime - this.shakeStartTime;
      const progress = elapsed / this.shakeDuration;
      
      if (progress < 1) {
        const decay = 1 - progress;
        shakeOffsetX = (Math.random() - 0.5) * this.shakeIntensity * decay;
        shakeOffsetY = (Math.random() - 0.5) * this.shakeIntensity * decay;
        shakeOffsetZ = (Math.random() - 0.5) * this.shakeIntensity * decay;
      } else {
        this.shakeIntensity = 0;
      }
    }
    
    this.camera.position.set(
      this.currentPosition.x + shakeOffsetX,
      this.currentPosition.y + shakeOffsetY,
      this.currentPosition.z + shakeOffsetZ
    );
    
    // Set camera rotation directly from yaw/pitch
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + Math.PI; // +PI because camera looks down -Z
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
  }

  // Set camera position immediately (no smoothing)
  setPosition(x: number, y: number, z: number): void {
    this.currentPosition.set(x, y, z);
    this.targetPosition.copy(this.currentPosition);
    this.camera.position.copy(this.currentPosition);
  }

  // Shake the camera (for impacts) - sets state, applied in update()
  shake(intensity: number, duration: number): void {
    // If new shake is stronger, use it; otherwise let current shake finish
    if (intensity > this.shakeIntensity) {
      this.shakeIntensity = intensity;
      this.shakeStartTime = performance.now();
      this.shakeDuration = duration * 1000; // Convert to ms
    }
  }

  getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }
}

