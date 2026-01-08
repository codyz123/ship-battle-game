export type UpdateCallback = (deltaTime: number) => void;
export type RenderCallback = () => void;

export class GameLoop {
  private updateCallback: UpdateCallback;
  private renderCallback: RenderCallback;
  private lastTime: number = 0;
  private accumulator: number = 0;
  private fixedTimeStep: number = 1 / 60; // 60 updates per second
  private maxDeltaTime: number = 0.1; // Max 100ms per frame
  private running: boolean = false;
  private animationFrameId: number = 0;

  constructor(update: UpdateCallback, render: RenderCallback) {
    this.updateCallback = update;
    this.renderCallback = render;
  }

  start(): void {
    if (this.running) return;
    
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.loop();
  }

  stop(): void {
    this.running = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = 0;
    }
  }

  private loop = (): void => {
    if (!this.running) return;

    const currentTime = performance.now();
    let deltaTime = (currentTime - this.lastTime) / 1000;
    this.lastTime = currentTime;

    // Clamp delta time to prevent spiral of death
    if (deltaTime > this.maxDeltaTime) {
      deltaTime = this.maxDeltaTime;
    }

    // Fixed timestep update
    this.accumulator += deltaTime;
    
    while (this.accumulator >= this.fixedTimeStep) {
      this.updateCallback(this.fixedTimeStep);
      this.accumulator -= this.fixedTimeStep;
    }

    // Render
    this.renderCallback();

    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  isRunning(): boolean {
    return this.running;
  }

  setTimeStep(fps: number): void {
    this.fixedTimeStep = 1 / fps;
  }

  getTimeStep(): number {
    return this.fixedTimeStep;
  }
}


