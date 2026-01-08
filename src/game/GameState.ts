import { Ship } from '../entities/Ship';
import { gameEvents } from '../core/EventBus';

export type GamePhase = 'loading' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface GameStateData {
  phase: GamePhase;
  startTime: number;
  elapsedTime: number;
  playerShip: Ship | null;
  allShips: Ship[];
  eliminatedCount: number;
  winner: Ship | null;
}

export class GameState {
  public phase: GamePhase = 'loading';
  public startTime: number = 0;
  public elapsedTime: number = 0;
  public playerShip: Ship | null = null;
  public allShips: Ship[] = [];
  public eliminatedCount: number = 0;
  public winner: Ship | null = null;

  constructor() {
    // Listen for ship destruction events
    gameEvents.on<{ entityId: string; isPlayer: boolean }>('ship:destroyed', (data) => {
      if (!data) return;
      this.onShipDestroyed(data.entityId, data.isPlayer);
    });
  }

  setPlayerShip(ship: Ship): void {
    this.playerShip = ship;
  }

  setAllShips(ships: Ship[]): void {
    this.allShips = ships;
  }

  startGame(): void {
    this.phase = 'playing';
    this.startTime = performance.now();
    this.elapsedTime = 0;
    this.eliminatedCount = 0;
    this.winner = null;
    
    gameEvents.emit('game:start');
  }

  update(deltaTime: number): void {
    if (this.phase !== 'playing') return;
    
    this.elapsedTime += deltaTime;
    
    // Check win/lose conditions
    this.checkGameOver();
  }

  private onShipDestroyed(_shipId: string, isPlayer: boolean): void {
    this.eliminatedCount++;
    
    if (isPlayer) {
      // Player died - defeat
      this.phase = 'defeat';
      gameEvents.emit('game:over', { winner: 'AI' });
    }
  }

  private checkGameOver(): void {
    // Don't check game over in the first 3 seconds (grace period for spawning)
    if (this.elapsedTime < 3) return;
    
    // Need at least 2 ships registered for game to end
    if (this.allShips.length < 2) return;
    
    // Count alive ships
    const aliveShips = this.allShips.filter((s) => !s.isDestroyed);
    
    if (aliveShips.length === 1) {
      this.winner = aliveShips[0];
      
      if (this.winner.isPlayer) {
        this.phase = 'victory';
        gameEvents.emit('game:over', { winner: 'Player' });
      } else {
        this.phase = 'defeat';
        gameEvents.emit('game:over', { winner: this.winner.name });
      }
    } else if (aliveShips.length === 0) {
      // Everyone died somehow
      this.phase = 'defeat';
      gameEvents.emit('game:over', { winner: 'None' });
    }
  }

  pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    }
  }

  resume(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  isPlaying(): boolean {
    return this.phase === 'playing';
  }

  isGameOver(): boolean {
    return this.phase === 'victory' || this.phase === 'defeat';
  }

  getGameTime(): string {
    const totalSeconds = Math.floor(this.elapsedTime);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  getAliveCount(): number {
    return this.allShips.filter((s) => !s.isDestroyed).length;
  }

  getData(): GameStateData {
    return {
      phase: this.phase,
      startTime: this.startTime,
      elapsedTime: this.elapsedTime,
      playerShip: this.playerShip,
      allShips: this.allShips,
      eliminatedCount: this.eliminatedCount,
      winner: this.winner,
    };
  }
}

