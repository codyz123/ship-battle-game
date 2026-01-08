type EventCallback<T = unknown> = (data: T) => void;

interface EventSubscription {
  callback: EventCallback;
  once: boolean;
}

export class EventBus {
  private listeners: Map<string, EventSubscription[]> = new Map();

  on<T = unknown>(event: string, callback: EventCallback<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push({ callback: callback as EventCallback, once: false });
    
    // Return unsubscribe function
    return () => this.off(event, callback);
  }

  once<T = unknown>(event: string, callback: EventCallback<T>): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push({ callback: callback as EventCallback, once: true });
  }

  off<T = unknown>(event: string, callback: EventCallback<T>): void {
    const subs = this.listeners.get(event);
    if (subs) {
      const index = subs.findIndex((s) => s.callback === callback);
      if (index !== -1) {
        subs.splice(index, 1);
      }
    }
  }

  emit<T = unknown>(event: string, data?: T): void {
    const subs = this.listeners.get(event);
    if (subs) {
      const toRemove: EventSubscription[] = [];
      for (const sub of subs) {
        sub.callback(data);
        if (sub.once) {
          toRemove.push(sub);
        }
      }
      for (const sub of toRemove) {
        const index = subs.indexOf(sub);
        if (index !== -1) {
          subs.splice(index, 1);
        }
      }
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

// Global event bus for game-wide events
export const gameEvents = new EventBus();

// Event types
export interface GameEvents {
  'ship:damaged': { entityId: string; damage: number; source?: string };
  'ship:destroyed': { entityId: string; isPlayer: boolean };
  'ship:heal': { entityId: string; amount: number };
  'projectile:fired': { ownerId: string; x: number; z: number; angle: number };
  'projectile:hit': { targetId: string; damage: number };
  'creature:killed': { creatureId: string; position: { x: number; z: number } };
  'item:pickup': { itemId: string; playerId: string };
  'ability:used': { abilityId: string; slot: 'shift' | 'space' };
  'game:start': void;
  'game:over': { winner: string };
  'ui:openInventory': void;
  'ui:closeInventory': void;
  'fog:reveal': { x: number; z: number; radius: number };
}


