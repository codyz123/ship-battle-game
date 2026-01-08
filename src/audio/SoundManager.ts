// Sound Manager - Uses Web Audio API for sound effects
// Note: Actual sound files would need to be added to public/ folder

export type SoundName =
  | 'cannon_fire'
  | 'explosion'
  | 'splash'
  | 'hit'
  | 'ship_destroyed'
  | 'ability_activate'
  | 'pickup'
  | 'ambient_ocean';

interface SoundConfig {
  volume: number;
  loop: boolean;
  pitch?: number;
  position?: { x: number; z: number }; // For proximity-based volume
}

// Player position for proximity calculations
let playerPosition: { x: number; z: number } = { x: 0, z: 0 };
const MAX_SOUND_DISTANCE = 300; // Maximum distance to hear sounds

export function setPlayerPositionForAudio(x: number, z: number): void {
  playerPosition = { x, z };
}

function calculateProximityVolume(position?: { x: number; z: number }): number {
  if (!position) return 1; // No position = full volume (UI sounds, etc.)
  
  const dx = position.x - playerPosition.x;
  const dz = position.z - playerPosition.z;
  const distance = Math.sqrt(dx * dx + dz * dz);
  
  if (distance >= MAX_SOUND_DISTANCE) return 0;
  
  // Linear falloff
  return 1 - (distance / MAX_SOUND_DISTANCE);
}

export class SoundManager {
  private context: AudioContext | null = null;
  private masterVolume: number = 0.5;
  private sfxVolume: number = 0.7;
  private _musicVolume: number = 0.3;
  private muted: boolean = false;
  private activeSounds: Map<string, { source: AudioBufferSourceNode; gain: GainNode }> = new Map();

  constructor() {
    // Initialize on first user interaction
    this.initOnInteraction();
  }

  private initOnInteraction(): void {
    const init = (): void => {
      if (!this.context) {
        this.context = new AudioContext();
      }
      document.removeEventListener('click', init);
      document.removeEventListener('keydown', init);
    };
    
    document.addEventListener('click', init);
    document.addEventListener('keydown', init);
  }

  private getContext(): AudioContext | null {
    if (this.context?.state === 'suspended') {
      this.context.resume();
    }
    return this.context;
  }

  // Generate procedural sound effects using Web Audio API
  play(name: SoundName, config: Partial<SoundConfig> = {}): void {
    const ctx = this.getContext();
    if (!ctx || this.muted) return;

    const proximityFactor = calculateProximityVolume(config.position);
    if (proximityFactor <= 0) return; // Too far away to hear
    
    const volume = (config.volume ?? 1) * this.sfxVolume * this.masterVolume * proximityFactor;

    switch (name) {
      case 'cannon_fire':
        this.playCannonSound(ctx, volume);
        break;
      case 'explosion':
        this.playExplosionSound(ctx, volume);
        break;
      case 'splash':
        this.playSplashSound(ctx, volume);
        break;
      case 'hit':
        this.playHitSound(ctx, volume);
        break;
      case 'ship_destroyed':
        this.playDestroyedSound(ctx, volume);
        break;
      case 'ability_activate':
        this.playAbilitySound(ctx, volume);
        break;
      case 'pickup':
        this.playPickupSound(ctx, volume);
        break;
      case 'ambient_ocean':
        this.playOceanAmbient(ctx, volume * 0.3);
        break;
    }
  }

  private playCannonSound(ctx: AudioContext, volume: number): void {
    // Low boom + noise burst
    const now = ctx.currentTime;
    
    // Boom
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.2);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    
    // Noise burst
    this.playNoiseBurst(ctx, volume * 0.5, 0.1);
  }

  private playExplosionSound(ctx: AudioContext, volume: number): void {
    const now = ctx.currentTime;
    
    // Low rumble
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.5);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
    
    // Noise
    this.playNoiseBurst(ctx, volume * 0.8, 0.4);
  }

  private playSplashSound(ctx: AudioContext, volume: number): void {
    // White noise with bandpass filter
    const now = ctx.currentTime;
    const duration = 0.3;
    
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2000;
    filter.Q.value = 1;
    
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }

  private playHitSound(ctx: AudioContext, volume: number): void {
    const now = ctx.currentTime;
    
    // Impact thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.1);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private playDestroyedSound(ctx: AudioContext, volume: number): void {
    // Multiple explosions
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        this.playExplosionSound(ctx, volume * (1 - i * 0.2));
      }, i * 150);
    }
  }

  private playAbilitySound(ctx: AudioContext, volume: number): void {
    const now = ctx.currentTime;
    
    // Rising tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.2);
    gain.gain.setValueAtTime(volume * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playPickupSound(ctx: AudioContext, volume: number): void {
    const now = ctx.currentTime;
    
    // Pleasant chime
    const frequencies = [523, 659, 784]; // C5, E5, G5
    
    frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + i * 0.05);
      gain.gain.linearRampToValueAtTime(volume * 0.3, now + i * 0.05 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + 0.5);
    });
  }

  private playOceanAmbient(ctx: AudioContext, volume: number): void {
    // Continuous ocean sound using filtered noise
    const now = ctx.currentTime;
    const duration = 10; // Loop every 10 seconds
    
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    // Generate pink-ish noise
    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      // Slowly varying amplitude
      const envelope = 0.5 + 0.5 * Math.sin(t * 0.3);
      data[i] = (Math.random() * 2 - 1) * envelope;
    }
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    
    const gain = ctx.createGain();
    gain.gain.value = volume;
    
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    
    // Store reference for stopping later
    this.activeSounds.set('ambient_ocean', { source, gain });
  }

  private playNoiseBurst(ctx: AudioContext, volume: number, duration: number): void {
    const now = ctx.currentTime;
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.5));
    }
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    
    const gain = ctx.createGain();
    gain.gain.value = volume;
    
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }

  stop(name: string): void {
    const sound = this.activeSounds.get(name);
    if (sound) {
      sound.source.stop();
      this.activeSounds.delete(name);
    }
  }

  stopAll(): void {
    for (const [name] of this.activeSounds) {
      this.stop(name);
    }
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  setSFXVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
  }

  setMusicVolume(volume: number): void {
    this._musicVolume = Math.max(0, Math.min(1, volume));
  }

  getMusicVolume(): number {
    return this._musicVolume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopAll();
    }
  }

  toggleMute(): void {
    this.setMuted(!this.muted);
  }

  isMuted(): boolean {
    return this.muted;
  }
}

// Global sound manager instance
export const soundManager = new SoundManager();

