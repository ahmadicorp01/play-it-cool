export type CharacterRole = 'player' | 'wo_staff' | 'ibu_kepo' | 'guest_npc';

export type AnimationState =
  | 'idle'
  | 'walk'
  | 'sneak'
  | 'panic'
  | 'eat'
  | 'phone'
  | 'pose'
  | 'fan'
  | 'nod'
  | 'whistle'
  | 'sit'
  | 'dance'
  | 'carried'
  | 'carrying'
  | 'stunned';

export type PrisonerStatus = 'FREE' | 'CARRIED' | 'JAILED';

export type EmoteType =
  | 'none'
  | 'eat'
  | 'phone'
  | 'pose'
  | 'fan'
  | 'nod'
  | 'sweat'
  | 'alert'
  | 'question'
  | 'heart';

export type ItemType =
  | 'none'
  | 'food_plate'
  | 'sirup_glass'
  | 'zuppa_soup'
  | 'name_tag'
  | 'kresek_loot'
  | 'angpao_envelope'
  | 'phone'
  | 'paper_fan';

export type PropType =
  | 'buffet_table'
  | 'zuppa_soup_bowl'
  | 'reception_gift_box'
  | 'pelaminan_stage'
  | 'food_plate'
  | 'sirup_glass'
  | 'gapura_janur'
  | 'name_tag_item'
  | 'kresek_loot';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RectBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ColliderBox extends RectBounds {
  id: string;
  tag?: string;
}

export interface EntityState {
  id: string;
  role: CharacterRole;
  displayName: string;
  position: Vec3;
  rotationY: number;
  velocity: Vec3;
  animation: AnimationState;
  emote: EmoteType;
  heldItem: ItemType;
  /** 0..100 suspicion meter (player stealth) or alertness meter (AI guards/tante) */
  suspicion: number;
  /** 0..100 stamina for dash/blend actions */
  stamina: number;
  /** True when wearing a borrowed Panitia/VIP name tag */
  isDisguised: boolean;
  /** Deterministic cosmetic variant index for guest NPCs */
  variantIndex?: number;
  /** Server or local monotonic update timestamp (ms) */
  updatedAt: number;
}

export interface MapPropPlacement {
  id: string;
  type: PropType;
  position: Vec3;
  rotationY: number;
  scale?: number;
  interactable?: boolean;
  collider?: {
    halfWidth: number;
    halfDepth: number;
    offsetX?: number;
    offsetZ?: number;
  };
  metadata?: Record<string, string | number | boolean>;
}

export interface MapPickupPlacement {
  id: string;
  label: string;
  itemType: ItemType;
  propType: PropType;
  position: Vec3;
  rotationY?: number;
  scale: number;
  zoneId: string;
}

export type MapZoneKind =
  | 'parking_outdoor'
  | 'entrance_gate'
  | 'main_hall'
  | 'buffet'
  | 'pelaminan'
  | 'organ_stage'
  | 'vip_zuppa'
  | 'kitchen_back'
  | 'wo_locker'
  | 'reception'
  | 'vip_lounge'
  | 'exit'
  | 'photo_booth'
  | 'pos_satpam';

export interface PosSatpamConfig {
  center: Vec3;
  interiorBounds: RectBounds;
  cellSpawn: Vec3;
  dropOffPosition: Vec3;
  dropOffRadius: number;
  gatePosition: Vec3;
  releasePosition: Vec3;
  gateFacingYaw: number;
}

export type HidingSpotKind = 'toilet_booth' | 'curtain_booth' | 'floral_screen';

export interface HidingSpotConfig {
  id: string;
  label: string;
  kind: HidingSpotKind;
  position: Vec3;
  rotationY: number;
  exitPosition: Vec3;
  zoneId: string;
}

export type WorldInteractableKind =
  | 'fuse_box'
  | 'clue_prewed'
  | 'clue_vip_invite'
  | 'welcome_sign';

export interface WorldInteractableConfig {
  id: string;
  kind: WorldInteractableKind;
  label: string;
  position: Vec3;
  rotationY: number;
  zoneId: string;
}

export interface InteriorWallSegment {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  style: 'hall_cream' | 'kitchen_tile' | 'vip_gold' | 'garden_fence';
}

export interface MapZoneConfig {
  id: string;
  label: string;
  kind: MapZoneKind;
  bounds: RectBounds;
  center: Vec3;
  radius: number;
  stealthBonus: number;
  markerPosition?: Vec3;
  markerRadius?: number;
  markerColor?: string;
  interactLabel?: string;
}

export interface MapSpawnPoint {
  id: string;
  role: CharacterRole;
  position: Vec3;
  rotationY: number;
  variantIndex?: number;
  initialAnimation?: AnimationState;
  seated?: boolean;
  isKruKatering?: boolean;
  patrolWaypoints?: Vec3[];
}

export interface InstancedPlacement {
  x: number;
  y?: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export interface RopeSpanConfig {
  from: Vec3;
  to: Vec3;
}

export interface MapFurnitureLayout {
  chairs: InstancedPlacement[];
  tentPillars: InstancedPlacement[];
  blowerFans: InstancedPlacement[];
  decorativeLamps: InstancedPlacement[];
  velvetPosts: InstancedPlacement[];
  velvetRopes: RopeSpanConfig[];
  hedges: InstancedPlacement[];
  partitions: Array<{
    id: string;
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
  }>;
  extraTables: Array<{
    id: string;
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    style: 'vip_gold' | 'kitchen_prep';
  }>;
  motorcycles?: InstancedPlacement[];
  cateringCrates?: InstancedPlacement[];
  outdoorTrees?: InstancedPlacement[];
  interiorWalls?: InteriorWallSegment[];
  organStage?: { x: number; z: number; rotationY: number };
  woLockers?: Array<{ x: number; z: number; rotationY: number }>;
  vipPedestal?: { x: number; z: number };
}

export interface MapThemeConfig {
  skyTopColor: string;
  skyBottomColor: string;
  fogColor: string;
  floorType: 'grass_garden' | 'ballroom_marble' | 'tent_carpet';
  accentGoldHex: string;
}

export interface MapConfig {
  id: string;
  name: string;
  subtitle: string;
  bounds: RectBounds;
  theme: MapThemeConfig;
  spawns: MapSpawnPoint[];
  zones: MapZoneConfig[];
  props: MapPropPlacement[];
  pickups: MapPickupPlacement[];
  staticColliders: ColliderBox[];
  furniture?: MapFurnitureLayout;
  hidingSpots?: HidingSpotConfig[];
  interactables?: WorldInteractableConfig[];
  posSatpam?: PosSatpamConfig;
  objectives: {
    targetZuppaCount: number;
    targetFoodPlates: number;
    targetKresekLoot: number;
    timeLimitSeconds: number;
  };
}

export interface PlayerActionInput {
  entityId: string;
  moveX: number;
  moveZ: number;
  sprint?: boolean;
  animation?: AnimationState;
  emote?: EmoteType;
  interactTargetId?: string;
  equipItem?: ItemType;
  timestamp: number;
}

export interface GameStateSnapshot {
  mapId: string;
  tick: number;
  elapsedSeconds: number;
  phase: 'showcase' | 'lobby' | 'playing' | 'caught' | 'escaped';
  entities: Record<string, EntityState>;
  collectedItems: Record<ItemType, number>;
}

export type StateSyncListener = (snapshot: GameStateSnapshot) => void;

export interface IStateSync {
  readonly mode: 'local' | 'websocket';
  connect(mapId: string): Promise<void>;
  disconnect(): Promise<void>;
  getSnapshot(): GameStateSnapshot;
  upsertEntity(entity: EntityState): void;
  removeEntity(entityId: string): void;
  sendInput(input: PlayerActionInput): void;
  patchEntity(entityId: string, patch: Partial<EntityState>): void;
  subscribe(listener: StateSyncListener): () => void;
  step(deltaSeconds: number): void;
}
