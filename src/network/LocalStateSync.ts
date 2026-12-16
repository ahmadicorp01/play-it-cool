import type { ItemType } from '../types/game.types';
import type {
  EntityState,
  GameStateSnapshot,
  IStateSync,
  PlayerActionInput,
  StateSyncListener,
} from './IStateSync';

const EMPTY_COLLECTED: Record<ItemType, number> = {
  none: 0,
  food_plate: 0,
  sirup_glass: 0,
  zuppa_soup: 0,
  name_tag: 0,
  kresek_loot: 0,
  angpao_envelope: 0,
  phone: 0,
  paper_fan: 0,
};

/**
 * Local in-memory state synchronization engine.
 * Implements IStateSync so gameplay/UI systems remain agnostic to
 * single-player local simulation vs. future WebSocket multiplayer transport.
 */
export class LocalStateSync implements IStateSync {
  public readonly mode = 'local' as const;

  private snapshot: GameStateSnapshot;
  private listeners = new Set<StateSyncListener>();
  private connected = false;

  constructor(initialPhase: GameStateSnapshot['phase'] = 'showcase') {
    this.snapshot = {
      mapId: 'showcase_gallery',
      tick: 0,
      elapsedSeconds: 0,
      phase: initialPhase,
      entities: {},
      collectedItems: { ...EMPTY_COLLECTED },
    };
  }

  public async connect(mapId: string): Promise<void> {
    this.snapshot = {
      ...this.snapshot,
      mapId,
      tick: 0,
      elapsedSeconds: 0,
    };
    this.connected = true;
    this.emit();
  }

  public async disconnect(): Promise<void> {
    this.connected = false;
    this.listeners.clear();
  }

  public getSnapshot(): GameStateSnapshot {
    return this.snapshot;
  }

  public upsertEntity(entity: EntityState): void {
    this.snapshot.entities[entity.id] = {
      ...entity,
      position: { ...entity.position },
      velocity: { ...entity.velocity },
      updatedAt: performance.now(),
    };
    this.emit();
  }

  public removeEntity(entityId: string): void {
    if (entityId in this.snapshot.entities) {
      delete this.snapshot.entities[entityId];
      this.emit();
    }
  }

  public patchEntity(entityId: string, patch: Partial<EntityState>): void {
    const existing = this.snapshot.entities[entityId];
    if (!existing) return;

    this.snapshot.entities[entityId] = {
      ...existing,
      ...patch,
      position: patch.position ? { ...patch.position } : existing.position,
      velocity: patch.velocity ? { ...patch.velocity } : existing.velocity,
      updatedAt: performance.now(),
    };
    this.emit();
  }

  public sendInput(input: PlayerActionInput): void {
    const entity = this.snapshot.entities[input.entityId];
    if (!entity) return;

    const speed = input.sprint ? 4.8 : 2.9;
    const len = Math.hypot(input.moveX, input.moveZ);
    const nx = len > 0.001 ? input.moveX / len : 0;
    const nz = len > 0.001 ? input.moveZ / len : 0;

    entity.velocity.x = nx * speed;
    entity.velocity.z = nz * speed;

    if (len > 0.05) {
      entity.rotationY = Math.atan2(nx, nz);
    }

    if (input.animation) {
      entity.animation = input.animation;
    } else if (len > 0.05) {
      entity.animation = input.sprint ? 'panic' : 'walk';
    }

    if (input.emote !== undefined) {
      entity.emote = input.emote;
    }

    if (input.equipItem !== undefined) {
      entity.heldItem = input.equipItem;
    }

    entity.updatedAt = input.timestamp;
    this.emit();
  }

  public subscribe(listener: StateSyncListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public step(deltaSeconds: number): void {
    if (!this.connected) return;

    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    this.snapshot.tick += 1;
    this.snapshot.elapsedSeconds += dt;

    for (const entity of Object.values(this.snapshot.entities)) {
      if (Math.abs(entity.velocity.x) > 0.0001 || Math.abs(entity.velocity.z) > 0.0001) {
        entity.position.x += entity.velocity.x * dt;
        entity.position.z += entity.velocity.z * dt;
      }
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }
}
