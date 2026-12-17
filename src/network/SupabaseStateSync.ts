import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  AnimationState,
  EmoteType,
  EntityState,
  GameStateSnapshot,
  IStateSync,
  ItemType,
  PlayerActionInput,
  PrisonerStatus,
  StateSyncListener,
} from '../types/game.types';
import type { McChaosEventId } from '../systems/WeddingEventDirector';
import {
  decodeDisguiseId,
  encodeDisguiseId,
  type DisguiseId,
} from '../systems/DisguiseSystem';
import { getSupabaseClient, isOnlineConfigured } from './supabaseClient';

export type MpRolePreference = 'auto' | 'penyusup' | 'wo';
export type MpRole = 'penyusup' | 'wo';
export type MpMatchDurationMinutes = 3 | 4 | 5;
/** 6 objective stations (buffet=Sate Ayam, rendang, sirup=Es Sirup/Bakso, tupperware, souvenir, zuppa) + non-counting 'sabotage' */
export type MpTaskId = 'buffet' | 'rendang' | 'sirup' | 'tupperware' | 'souvenir' | 'zuppa' | 'sabotage';
export const MP_COUNTED_TASKS: readonly MpTaskId[] = ['buffet', 'rendang', 'sirup', 'tupperware', 'souvenir', 'zuppa'];
export const MP_TASKS_REQUIRED = 4;
export type MpWinReason =
  | 'penyusup_escaped'
  | 'wo_out_of_charges'
  | 'all_penyusup_jailed'
  | 'time_expired';

export interface MpLobbyPlayer {
  id: string;
  nickname: string;
  joinedAt: number;
  rolePref: MpRolePreference;
  ready: boolean;
  isHost: boolean;
  durationMinutes?: MpMatchDurationMinutes;
}

export interface MpRoleAssignment {
  role: MpRole;
  /** 0..2 = Guest Batik variants, 3 = Kebaya (Ibu/Tamu Wanita), -1 = Staff WO Black Suit */
  skin: number;
  spawnIdx: number;
  nickname: string;
}

export interface MpMatchStartPacket {
  durationSeconds: number;
  assignments: Record<string, MpRoleAssignment>;
  startedAt: number;
}

export interface CompactPlayerPacket {
  id: string;
  x: number;
  z: number;
  r: number;
  a: number;
  h: number;
  e: number;
  rl: 0 | 1;
  c: 0 | 1;
  m: 0 | 1;
  es: 0 | 1;
  sk: number;
  pk?: 0 | 1;
  /** Optional Hitman-Lite disguise code: 0=batik_tamu, 1=kru_katering, 2=staff_wo */
  dg?: 0 | 1 | 2;
  /** Prisoner status: 0=FREE, 1=CARRIED, 2=JAILED */
  st?: 0 | 1 | 2;
  /** Number of times locked inside Pos Satpam */
  tj?: number;
  /** Carrier WO ID when status === CARRIED */
  cb?: string;
  /** True if Penyusup stole a WO jail key */
  hk?: 0 | 1;
  /** Struggle progress 0..100 when CARRIED */
  sp?: number;
  /** True if Staff WO currently has their rear-belt jail key */
  jk?: 0 | 1;
  /** Remaining stun duration in tenths of a second (clock-skew safe) */
  sr?: number;
  ts: number;
}

export interface CompactNpcSnapshotPacket {
  /** Remaining round time in tenths of a second */
  tm: number;
  /** 15 AI NPCs: [x, z, rotY, animCode, skinVariant] */
  np: Array<[number, number, number, number, number]>;
  /** Shared tasks bitmask: 1=buffet,2=tupperware,4=sabotage,8=zuppa,16=rendang,32=sirup,64=souvenir */
  ob: number;
  /** Remaining WO whistle charges (0..3) */
  wc: number;
  /** Blackout remaining tenths of a second */
  bl: number;
  /** Organ remix remaining tenths of a second */
  rx: number;
  /** MC event code: 0=none, 1=photo_session, 2=golden_spotlight, 3=buffet_inspection */
  mc: number;
  /** MC event remaining tenths of a second */
  mt: number;
  /** Pos Satpam swing gate open state (0=locked, 1=open) */
  go?: 0 | 1;
}

export interface MpObjectiveActionPacket {
  taskId: MpTaskId;
  playerId: string;
  kind?: 'fuse' | 'organ';
  x?: number;
  z?: number;
  dirX?: number;
  dirZ?: number;
}

export type MpChaosEventKind = 'CHAOS_DISCO' | 'CHAOS_BLACKOUT';

export interface MpChaosEventPacket {
  kind: MpChaosEventKind;
  duration: number;
  triggeredBy: string;
}

export const MP_QUICK_CHAT_LINES: readonly string[] = [
  'Saya keluarga mempelai!',
  'Sate enak nih~',
  'Woy bukan gue!',
  'Awas ada WO!',
];

export interface MpQuickChatPacket {
  playerId: string;
  msgIdx: number;
}

export interface MpDetectiveScanPacket {
  woId: string;
  x: number;
  z: number;
  witnessNpcIdx?: number;
  witnessText?: string;
}

export interface MpWhistleActionPacket {
  woId: string;
  hitKind: 'player' | 'npc' | 'miss';
  targetId: string;
  npcIdx?: number;
  chargesLeft?: number;
  x: number;
  z: number;
  authoritative?: boolean;
}

export interface MpRescueActionPacket {
  rescuerId: string;
  rescuedIds: string[];
  authoritative?: boolean;
}

export interface MpEscapeActionPacket {
  playerId: string;
  authoritative?: boolean;
}

export interface MpEmoteBroadcastPacket {
  playerId: string;
  emoteId: 'nod' | 'phone' | 'pose' | 'fan';
}

export type MpJailActionKind =
  | 'grab'
  | 'break_free'
  | 'splash_rescue'
  | 'lock_in'
  | 'pickpocket_silent'
  | 'key_respawn'
  | 'gate_unlock'
  | 'lockpick_escape'
  | 'gate_bang';

export interface MpJailActionPacket {
  kind: MpJailActionKind;
  actorId: string;
  targetId?: string;
  woId?: string;
  rescuedIds?: string[];
  timesJailed?: number;
  x?: number;
  z?: number;
}

/** Sent ONLY on missed Tusuk Sate lockpick skill-check (NEVER on silent key pickpocket!) */
export interface MpLockpickNoisePingPacket {
  type: 'LOCKPICK_NOISE_PING';
  playerId: string;
  x: number;
  z: number;
}

/** Ephemeral blind / fake-noise packets (Realtime Broadcast only, zero DB writes) */
export interface MpBlindPacket {
  type: 'START_BLIND' | 'WO_DROP_BLIND';
  durationSec: number;
  /** WO that should be blinded (WO_DROP_BLIND) */
  woId?: string;
}

export interface MpFakeNoisePingPacket {
  type: 'FAKE_NOISE_PING';
  playerId: string;
  x: number;
  z: number;
}

export interface MpPlayerRoundStats {
  id: string;
  nickname: string;
  role: MpRole;
  tasksCompleted: number;
  packedTupperware: boolean;
  mimicSeconds: number;
  catchesMade: number;
  wrongWhistles: number;
  rescuesMade: number;
  timesCaught: number;
  escaped: boolean;
}

export interface MpComedyAward {
  id: string;
  icon: string;
  title: string;
  winnerName: string;
  subtitle: string;
  role: MpRole;
}

export interface MpMatchEndPacket {
  winner: MpRole;
  reason: MpWinReason;
  elapsedSeconds: number;
  awards: MpComedyAward[];
  scoreboard: MpPlayerRoundStats[];
}

export interface RemotePlayerTransform {
  id: string;
  x: number;
  z: number;
  rotY: number;
  animState: AnimationState;
  heldItem: ItemType;
  emote: EmoteType;
  role: MpRole;
  isCaught: boolean;
  isMimic: boolean;
  escaped: boolean;
  skin: number;
  pocketLoot?: boolean;
  disguiseId?: DisguiseId;
  prisonerStatus: PrisonerStatus;
  timesJailed: number;
  carriedById: string | null;
  hasStolenKey: boolean;
  strugglePct: number;
  hasJailKey: boolean;
  stunUntil: number;
  timestamp: number;
}

export interface DecodedNpcEntry {
  x: number;
  z: number;
  rotY: number;
  animState: AnimationState;
  skin: number;
}

export interface DecodedNpcSnapshot {
  timeRemaining: number;
  npcs: DecodedNpcEntry[];
  objectives: Record<MpTaskId, boolean>;
  whistleCharges: number;
  blackoutRemaining: number;
  remixRemaining: number;
  mcEvent: McChaosEventId | null;
  mcEventRemaining: number;
  posSatpamGateOpen: boolean;
}

export interface SupabaseSyncCallbacks {
  onPresenceChange?: (players: MpLobbyPlayer[], isHost: boolean, durationMinutes: MpMatchDurationMinutes) => void;
  onConnectionStatus?: (status: 'connecting' | 'connected' | 'disconnected' | 'error', message?: string) => void;
  onMatchStart?: (packet: MpMatchStartPacket) => void;
  onRemotePlayerPacket?: (player: RemotePlayerTransform) => void;
  onNpcSnapshot?: (snapshot: DecodedNpcSnapshot) => void;
  onObjectiveAction?: (packet: MpObjectiveActionPacket) => void;
  onChaosEvent?: (packet: MpChaosEventPacket) => void;
  onQuickChat?: (packet: MpQuickChatPacket) => void;
  onDetectiveScan?: (packet: MpDetectiveScanPacket) => void;
  onWhistleAction?: (packet: MpWhistleActionPacket) => void;
  onRescueAction?: (packet: MpRescueActionPacket) => void;
  onEscapeAction?: (packet: MpEscapeActionPacket) => void;
  onEmoteAction?: (packet: MpEmoteBroadcastPacket) => void;
  onJailAction?: (packet: MpJailActionPacket) => void;
  onLockpickNoisePing?: (packet: MpLockpickNoisePingPacket) => void;
  onBlind?: (packet: MpBlindPacket) => void;
  onFakeNoisePing?: (packet: MpFakeNoisePingPacket) => void;
  onMatchEnd?: (packet: MpMatchEndPacket) => void;
  onReturnToLobby?: () => void;
}

const ANIM_TABLE: readonly AnimationState[] = [
  'idle',
  'walk',
  'sneak',
  'panic',
  'eat',
  'phone',
  'pose',
  'fan',
  'nod',
  'whistle',
  'sit',
  'dance',
  'carried',
  'carrying',
  'stunned',
];

export function encodePrisonerStatus(st: PrisonerStatus): 0 | 1 | 2 {
  if (st === 'CARRIED') return 1;
  if (st === 'JAILED') return 2;
  return 0;
}

export function decodePrisonerStatus(code: number | undefined, fallbackCaught = false): PrisonerStatus {
  if (code === 1) return 'CARRIED';
  if (code === 2) return 'JAILED';
  if (code === 0) return 'FREE';
  return fallbackCaught ? 'JAILED' : 'FREE';
}

const ITEM_TABLE: readonly ItemType[] = [
  'none',
  'food_plate',
  'sirup_glass',
  'zuppa_soup',
  'name_tag',
  'kresek_loot',
  'angpao_envelope',
  'phone',
  'paper_fan',
];

const EMOTE_TABLE: readonly EmoteType[] = [
  'none',
  'eat',
  'phone',
  'pose',
  'fan',
  'nod',
  'sweat',
  'alert',
  'question',
  'heart',
];

const MC_TABLE: readonly (McChaosEventId | null)[] = [
  null,
  'photo_session',
  'golden_spotlight',
  'buffet_inspection',
];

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

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const FUN_ROOM_PRESETS = ['KOND', 'SATE', 'ZUPA', 'BATK', 'TAMU', 'GULA', 'KOPL', 'REND'];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function encodeAnim(anim: AnimationState): number {
  const idx = ANIM_TABLE.indexOf(anim);
  return idx >= 0 ? idx : 0;
}

export function decodeAnim(code: number): AnimationState {
  return ANIM_TABLE[code] ?? 'idle';
}

export function encodeItem(item: ItemType): number {
  const idx = ITEM_TABLE.indexOf(item);
  return idx >= 0 ? idx : 0;
}

export function decodeItem(code: number): ItemType {
  return ITEM_TABLE[code] ?? 'none';
}

export function encodeEmote(emote: EmoteType): number {
  const idx = EMOTE_TABLE.indexOf(emote);
  return idx >= 0 ? idx : 0;
}

export function decodeEmote(code: number): EmoteType {
  return EMOTE_TABLE[code] ?? 'none';
}

export function encodeMcEvent(ev: McChaosEventId | null): number {
  const idx = MC_TABLE.indexOf(ev);
  return idx >= 0 ? idx : 0;
}

export function decodeMcEvent(code: number): McChaosEventId | null {
  return MC_TABLE[code] ?? null;
}

export function encodeObjectivesMask(obj: Record<MpTaskId, boolean>): number {
  let mask = 0;
  if (obj.buffet) mask |= 1;
  if (obj.tupperware) mask |= 2;
  if (obj.sabotage) mask |= 4;
  if (obj.zuppa) mask |= 8;
  if (obj.rendang) mask |= 16;
  if (obj.sirup) mask |= 32;
  if (obj.souvenir) mask |= 64;
  return mask;
}

export function decodeObjectivesMask(mask: number): Record<MpTaskId, boolean> {
  return {
    buffet: (mask & 1) !== 0,
    tupperware: (mask & 2) !== 0,
    sabotage: (mask & 4) !== 0,
    zuppa: (mask & 8) !== 0,
    rendang: (mask & 16) !== 0,
    sirup: (mask & 32) !== 0,
    souvenir: (mask & 64) !== 0,
  };
}

export function generateRoomCode(): string {
  // 35% chance to pick a fun readable Kondangan preset prefix, otherwise 4 random crisp letters
  if (Math.random() < 0.35) {
    return FUN_ROOM_PRESETS[Math.floor(Math.random() * FUN_ROOM_PRESETS.length)];
  }
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

function createSessionPlayerId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `p_${rand}_${Date.now().toString(36).slice(-4)}`;
}

/**
 * Host-Authoritative Ephemeral Realtime State Synchronization Engine (Phase 7):
 * - ZERO database writes: pure Supabase Realtime Channels (`room:${roomCode}`) with
 *   Presence (lobby roster, deterministic host election, role prefs, ready state)
 *   and low-latency WebSocket Broadcast packets.
 * - Free-tier bandwidth budget:
 *     * Local player transform broadcast throttled to 10 Hz (100ms) with compact keys
 *     * Host-authoritative 15 AI NPC + objective snapshot broadcast throttled to 8 Hz (125ms)
 * - Clean channel removal (`supabase.removeChannel`) on disconnect / menu return.
 */
export class SupabaseStateSync implements IStateSync {
  public readonly mode = 'websocket' as const;

  private readonly localPlayerId: string;
  private localNickname = 'TamuMisterius';
  private localJoinedAt = Date.now();
  private localRolePref: MpRolePreference = 'auto';
  private localReady = false;
  private hostDurationMinutes: MpMatchDurationMinutes = 4;

  private channel: RealtimeChannel | null = null;
  private roomCode = '';
  private connected = false;
  private isHostFlag = false;
  private lobbyPlayers: MpLobbyPlayer[] = [];

  private callbacks: SupabaseSyncCallbacks = {};
  private readonly listeners = new Set<StateSyncListener>();
  private snapshot: GameStateSnapshot;

  // Bandwidth throttle accumulators (10 Hz player, 8 Hz host NPC snapshot)
  private lastPlayerBroadcastMs = 0;
  private lastNpcBroadcastMs = 0;
  private readonly playerIntervalMs = 100; // 10 Hz
  private readonly npcIntervalMs = 125; // 8 Hz

  constructor(initialNickname?: string) {
    this.localPlayerId = createSessionPlayerId();
    if (initialNickname && initialNickname.trim().length > 0) {
      this.localNickname = initialNickname.trim().slice(0, 16);
    }

    this.snapshot = {
      mapId: 'map_kondangan_01',
      tick: 0,
      elapsedSeconds: 0,
      phase: 'lobby',
      entities: {},
      collectedItems: { ...EMPTY_COLLECTED },
    };
  }

  public setCallbacks(callbacks: SupabaseSyncCallbacks): void {
    this.callbacks = callbacks;
  }

  public getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public isHost(): boolean {
    return this.isHostFlag;
  }

  public getLobbyPlayers(): readonly MpLobbyPlayer[] {
    return this.lobbyPlayers;
  }

  public getDurationMinutes(): MpMatchDurationMinutes {
    return this.hostDurationMinutes;
  }

  public getLocalRolePref(): MpRolePreference {
    return this.localRolePref;
  }

  public isLocalReady(): boolean {
    return this.localReady;
  }

  /**
   * Implements IStateSync.connect (joins a room code using mapId as roomCode if called directly).
   */
  public async connect(mapId: string): Promise<void> {
    const code = sanitizeRoomCode(mapId) || generateRoomCode();
    await this.joinRoom(code, this.localNickname);
  }

  /**
   * Joins or creates an ephemeral Supabase Realtime room channel (`room:${roomCode}`).
   */
  public async joinRoom(rawRoomCode: string, nickname: string): Promise<boolean> {
    const code = sanitizeRoomCode(rawRoomCode);
    if (code.length !== 4) {
      this.callbacks.onConnectionStatus?.('error', 'Kode room harus 4 huruf/angka!');
      return false;
    }

    if (!isOnlineConfigured()) {
      this.callbacks.onConnectionStatus?.(
        'error',
        'Supabase env belum dikonfigurasi (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY).',
      );
      return false;
    }

    const client = getSupabaseClient();
    if (!client) return false;

    // Ensure any previous channel is cleanly removed first
    await this.disconnect();

    this.roomCode = code;
    this.localNickname = nickname.trim().slice(0, 16) || 'TamuKondangan';
    this.localJoinedAt = Date.now();
    this.localRolePref = 'auto';
    this.localReady = false;
    this.isHostFlag = false;
    this.lobbyPlayers = [];
    this.callbacks.onConnectionStatus?.('connecting', `Menghubungkan ke Room ${code}...`);

    const channel = client.channel(`room:${code}`, {
      config: {
        presence: { key: this.localPlayerId },
        broadcast: { self: false, ack: false },
      },
    });
    this.channel = channel;

    // 1. Presence sync -> live lobby player list + deterministic Host election
    channel.on('presence', { event: 'sync' }, () => {
      this.syncPresenceState();
    });

    // 2. Compact 10 Hz player transform broadcast ('p')
    channel.on('broadcast', { event: 'p' }, ({ payload }) => {
      const pkt = payload as CompactPlayerPacket | undefined;
      if (!pkt || pkt.id === this.localPlayerId) return;

      const decoded: RemotePlayerTransform = {
        id: pkt.id,
        x: pkt.x,
        z: pkt.z,
        rotY: pkt.r,
        animState: decodeAnim(pkt.a),
        heldItem: decodeItem(pkt.h),
        emote: decodeEmote(pkt.e),
        role: pkt.rl === 1 ? 'wo' : 'penyusup',
        isCaught: pkt.c === 1,
        isMimic: pkt.m === 1,
        escaped: pkt.es === 1,
        skin: pkt.sk,
        pocketLoot: pkt.pk === 1,
        disguiseId: decodeDisguiseId(pkt.dg),
        prisonerStatus: decodePrisonerStatus(pkt.st, pkt.c === 1),
        timesJailed: typeof pkt.tj === 'number' ? pkt.tj : 0,
        carriedById: typeof pkt.cb === 'string' && pkt.cb.length > 0 ? pkt.cb : null,
        hasStolenKey: pkt.hk === 1,
        strugglePct: typeof pkt.sp === 'number' ? pkt.sp : 0,
        hasJailKey: pkt.jk !== 0,
        stunUntil: typeof pkt.sr === 'number' && pkt.sr > 0 ? performance.now() + pkt.sr * 100 : 0,
        timestamp: pkt.ts,
      };

      this.upsertEntity({
        id: decoded.id,
        role: decoded.role === 'wo' ? 'wo_staff' : 'guest_npc',
        displayName: this.findNickname(decoded.id),
        position: { x: decoded.x, y: 0, z: decoded.z },
        rotationY: decoded.rotY,
        velocity: { x: 0, y: 0, z: 0 },
        animation: decoded.animState,
        emote: decoded.emote,
        heldItem: decoded.heldItem,
        suspicion: 0,
        stamina: 100,
        isDisguised: decoded.isMimic,
        variantIndex: decoded.skin,
        updatedAt: decoded.timestamp,
      });

      this.callbacks.onRemotePlayerPacket?.(decoded);
    });

    // 3. Host-authoritative 8 Hz compressed 15-NPC & world snapshot ('n')
    channel.on('broadcast', { event: 'n' }, ({ payload }) => {
      const pkt = payload as CompactNpcSnapshotPacket | undefined;
      if (!pkt || !Array.isArray(pkt.np)) return;

      const npcs: DecodedNpcEntry[] = pkt.np.map((tuple) => ({
        x: tuple[0],
        z: tuple[1],
        rotY: tuple[2],
        animState: decodeAnim(tuple[3]),
        skin: tuple[4],
      }));

      this.callbacks.onNpcSnapshot?.({
        timeRemaining: pkt.tm / 10,
        npcs,
        objectives: decodeObjectivesMask(pkt.ob),
        whistleCharges: pkt.wc,
        blackoutRemaining: pkt.bl / 10,
        remixRemaining: pkt.rx / 10,
        mcEvent: decodeMcEvent(pkt.mc),
        mcEventRemaining: pkt.mt / 10,
        posSatpamGateOpen: pkt.go === 1,
      });
    });

    // 4. Discrete match lifecycle & gameplay events
    channel.on('broadcast', { event: 'ms' }, ({ payload }) => {
      if (payload) {
        this.snapshot.phase = 'playing';
        this.callbacks.onMatchStart?.(payload as MpMatchStartPacket);
      }
    });

    channel.on('broadcast', { event: 'ob' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onObjectiveAction?.(payload as MpObjectiveActionPacket);
      }
    });

    channel.on('broadcast', { event: 'ch' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onChaosEvent?.(payload as MpChaosEventPacket);
      }
    });

    channel.on('broadcast', { event: 'qc' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onQuickChat?.(payload as MpQuickChatPacket);
      }
    });

    channel.on('broadcast', { event: 'dt' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onDetectiveScan?.(payload as MpDetectiveScanPacket);
      }
    });

    channel.on('broadcast', { event: 'wh' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onWhistleAction?.(payload as MpWhistleActionPacket);
      }
    });

    channel.on('broadcast', { event: 'rs' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onRescueAction?.(payload as MpRescueActionPacket);
      }
    });

    channel.on('broadcast', { event: 'es' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onEscapeAction?.(payload as MpEscapeActionPacket);
      }
    });

    channel.on('broadcast', { event: 'em' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onEmoteAction?.(payload as MpEmoteBroadcastPacket);
      }
    });

    channel.on('broadcast', { event: 'jp' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onJailAction?.(payload as MpJailActionPacket);
      }
    });

    channel.on('broadcast', { event: 'ln' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onLockpickNoisePing?.(payload as MpLockpickNoisePingPacket);
      }
    });

    channel.on('broadcast', { event: 'bl' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onBlind?.(payload as MpBlindPacket);
      }
    });

    channel.on('broadcast', { event: 'fn' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onFakeNoisePing?.(payload as MpFakeNoisePingPacket);
      }
    });

    channel.on('broadcast', { event: 'me' }, ({ payload }) => {
      if (payload) {
        this.callbacks.onMatchEnd?.(payload as MpMatchEndPacket);
      }
    });

    channel.on('broadcast', { event: 'lb' }, () => {
      this.snapshot.phase = 'lobby';
      this.callbacks.onReturnToLobby?.();
    });

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.callbacks.onConnectionStatus?.(
            'error',
            'Timeout menghubungkan ke server Realtime. Coba lagi!',
          );
          void this.disconnect();
          resolve(false);
        }
      }, 9000);

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeoutId);
          }
          this.connected = true;
          this.callbacks.onConnectionStatus?.('connected', `Terhubung ke Room ${code}`);
          await this.trackPresence();
          resolve(true);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeoutId);
            this.callbacks.onConnectionStatus?.('error', `Gagal terhubung (${status}).`);
            void this.disconnect();
            resolve(false);
          }
        } else if (status === 'CLOSED') {
          this.connected = false;
        }
      });
    });
  }

  /**
   * Cleanly unsubscribes and removes the Supabase Realtime channel (`supabase.removeChannel`).
   */
  public async disconnect(): Promise<void> {
    const ch = this.channel;
    this.channel = null;
    this.connected = false;
    this.isHostFlag = false;
    this.lobbyPlayers = [];
    this.roomCode = '';
    this.snapshot.entities = {};
    this.snapshot.phase = 'lobby';

    if (ch) {
      const client = getSupabaseClient();
      try {
        await ch.untrack();
      } catch {
        // Ignore untrack error if already closed
      }
      if (client) {
        try {
          await client.removeChannel(ch);
        } catch {
          // Ignore removal error during teardown
        }
      }
    }

    this.callbacks.onConnectionStatus?.('disconnected');
  }

  public async updateNickname(nickname: string): Promise<void> {
    this.localNickname = nickname.trim().slice(0, 16) || 'TamuKondangan';
    if (this.connected) {
      await this.trackPresence();
    }
  }

  public async setRolePreference(pref: MpRolePreference): Promise<void> {
    this.localRolePref = pref;
    if (this.connected) {
      await this.trackPresence();
    }
  }

  public async setReady(ready: boolean): Promise<void> {
    this.localReady = ready;
    if (this.connected) {
      await this.trackPresence();
    }
  }

  public async setMatchDuration(minutes: MpMatchDurationMinutes): Promise<void> {
    this.hostDurationMinutes = minutes;
    if (this.connected && this.isHostFlag) {
      await this.trackPresence();
    }
  }

  /**
   * Host-only: Assigns roles (`penyusup` vs `wo`) and skins, broadcasts `'ms'` to all clients.
   */
  public broadcastMatchStart(packet: MpMatchStartPacket): void {
    this.sendBroadcast('ms', packet);
  }

  /**
   * Throttled 10 Hz local player transform broadcast with ultra-compact keys.
   */
  public broadcastLocalPlayerTransform(
    data: {
      x: number;
      z: number;
      rotY: number;
      animState: AnimationState;
      heldItem: ItemType;
      emote: EmoteType;
      role: MpRole;
      isCaught: boolean;
      isMimic: boolean;
      escaped: boolean;
      skin: number;
      pocketLoot?: boolean;
      disguiseId?: DisguiseId;
      prisonerStatus?: PrisonerStatus;
      timesJailed?: number;
      carriedById?: string | null;
      hasStolenKey?: boolean;
      strugglePct?: number;
      hasJailKey?: boolean;
      stunRemaining?: number;
    },
    force = false,
  ): void {
    if (!this.connected || !this.channel) return;
    const now = performance.now();
    if (!force && now - this.lastPlayerBroadcastMs < this.playerIntervalMs) {
      return;
    }
    this.lastPlayerBroadcastMs = now;

    const status = data.prisonerStatus ?? (data.isCaught ? 'JAILED' : 'FREE');
    const pkt: CompactPlayerPacket = {
      id: this.localPlayerId,
      x: round2(data.x),
      z: round2(data.z),
      r: round3(data.rotY),
      a: encodeAnim(data.animState),
      h: encodeItem(data.heldItem),
      e: encodeEmote(data.emote),
      rl: data.role === 'wo' ? 1 : 0,
      c: status === 'JAILED' ? 1 : 0,
      m: data.isMimic ? 1 : 0,
      es: data.escaped ? 1 : 0,
      sk: data.skin,
      pk: data.pocketLoot ? 1 : 0,
      dg: data.disguiseId ? encodeDisguiseId(data.disguiseId) : 0,
      st: encodePrisonerStatus(status),
      tj: data.timesJailed ?? 0,
      cb: data.carriedById ?? undefined,
      hk: data.hasStolenKey ? 1 : 0,
      sp: data.strugglePct ? Math.round(data.strugglePct) : 0,
      jk: data.hasJailKey === false ? 0 : 1,
      sr: data.stunRemaining && data.stunRemaining > 0.05 ? Math.round(data.stunRemaining * 10) : 0,
      ts: Math.round(now),
    };

    this.sendBroadcast('p', pkt);
  }

  /**
   * Host-only: Throttled 8 Hz compressed 15-NPC & objective state snapshot broadcast.
   */
  public broadcastHostNpcSnapshot(
    data: {
      timeRemaining: number;
      npcs: Array<{ x: number; z: number; rotY: number; animState: AnimationState; skin: number }>;
      objectives: Record<MpTaskId, boolean>;
      whistleCharges: number;
      blackoutRemaining: number;
      remixRemaining: number;
      mcEvent: McChaosEventId | null;
      mcEventRemaining: number;
      posSatpamGateOpen?: boolean;
    },
    force = false,
  ): void {
    if (!this.connected || !this.channel || !this.isHostFlag) return;
    const now = performance.now();
    if (!force && now - this.lastNpcBroadcastMs < this.npcIntervalMs) {
      return;
    }
    this.lastNpcBroadcastMs = now;

    const pkt: CompactNpcSnapshotPacket = {
      tm: Math.max(0, Math.round(data.timeRemaining * 10)),
      np: data.npcs.map((n) => [
        round2(n.x),
        round2(n.z),
        round3(n.rotY),
        encodeAnim(n.animState),
        n.skin,
      ]),
      ob: encodeObjectivesMask(data.objectives),
      wc: data.whistleCharges,
      bl: Math.max(0, Math.round(data.blackoutRemaining * 10)),
      rx: Math.max(0, Math.round(data.remixRemaining * 10)),
      mc: encodeMcEvent(data.mcEvent),
      mt: Math.max(0, Math.round(data.mcEventRemaining * 10)),
      go: data.posSatpamGateOpen ? 1 : 0,
    };

    this.sendBroadcast('n', pkt);
  }

  public broadcastObjectiveAction(packet: MpObjectiveActionPacket): void {
    this.sendBroadcast('ob', packet);
  }

  public broadcastChaosEvent(packet: MpChaosEventPacket): void {
    this.sendBroadcast('ch', packet);
  }

  public broadcastQuickChat(packet: MpQuickChatPacket): void {
    this.sendBroadcast('qc', packet);
  }

  public broadcastDetectiveScan(packet: MpDetectiveScanPacket): void {
    this.sendBroadcast('dt', packet);
  }

  public broadcastWhistleAction(packet: MpWhistleActionPacket): void {
    this.sendBroadcast('wh', packet);
  }

  public broadcastRescueAction(packet: MpRescueActionPacket): void {
    this.sendBroadcast('rs', packet);
  }

  public broadcastEscapeAction(packet: MpEscapeActionPacket): void {
    this.sendBroadcast('es', packet);
  }

  public broadcastEmoteAction(packet: MpEmoteBroadcastPacket): void {
    this.sendBroadcast('em', packet);
  }

  public broadcastJailAction(packet: MpJailActionPacket): void {
    this.sendBroadcast('jp', packet);
  }

  /** Broadcasts ONLY on missed Tusuk Sate skill-check — NEVER on silent key pickpocket! */
  public broadcastLockpickNoisePing(packet: MpLockpickNoisePingPacket): void {
    this.sendBroadcast('ln', packet);
  }

  public broadcastBlind(packet: MpBlindPacket): void {
    this.sendBroadcast('bl', packet);
  }

  public broadcastFakeNoisePing(packet: MpFakeNoisePingPacket): void {
    this.sendBroadcast('fn', packet);
  }

  public broadcastMatchEnd(packet: MpMatchEndPacket): void {
    this.sendBroadcast('me', packet);
  }

  public broadcastReturnToLobby(): void {
    this.sendBroadcast('lb', { by: this.localPlayerId });
  }

  // --- IStateSync Interface Implementation ---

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
    this.emitSnapshot();
  }

  public removeEntity(entityId: string): void {
    if (entityId in this.snapshot.entities) {
      delete this.snapshot.entities[entityId];
      this.emitSnapshot();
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
    this.emitSnapshot();
  }

  public sendInput(_input: PlayerActionInput): void {
    // Movement is locally predicted and sent at 10 Hz via broadcastLocalPlayerTransform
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
  }

  // --- Internal Helpers ---

  private sendBroadcast(event: string, payload: unknown): void {
    if (!this.connected || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event,
      payload,
    });
  }

  private async trackPresence(): Promise<void> {
    if (!this.channel || !this.connected) return;
    await this.channel.track({
      id: this.localPlayerId,
      nickname: this.localNickname,
      joinedAt: this.localJoinedAt,
      rolePref: this.localRolePref,
      ready: this.localReady,
      durationMinutes: this.hostDurationMinutes,
    });
  }

  private syncPresenceState(): void {
    if (!this.channel) return;
    const raw = this.channel.presenceState<{
      id: string;
      nickname: string;
      joinedAt: number;
      rolePref: MpRolePreference;
      ready: boolean;
      durationMinutes?: MpMatchDurationMinutes;
    }>();

    const collected: MpLobbyPlayer[] = [];
    for (const entries of Object.values(raw)) {
      if (!entries || entries.length === 0) continue;
      // Pick latest presence payload per key
      const latest = entries[entries.length - 1];
      if (!latest || !latest.id) continue;
      collected.push({
        id: latest.id,
        nickname: latest.nickname || 'Tamu',
        joinedAt: typeof latest.joinedAt === 'number' ? latest.joinedAt : Date.now(),
        rolePref: latest.rolePref ?? 'auto',
        ready: Boolean(latest.ready),
        isHost: false,
        durationMinutes: latest.durationMinutes,
      });
    }

    // Deterministic Host Election: earliest joinedAt (tie-break by id)
    collected.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    if (collected.length > 0) {
      collected[0].isHost = true;
      if (
        collected[0].durationMinutes === 3 ||
        collected[0].durationMinutes === 4 ||
        collected[0].durationMinutes === 5
      ) {
        this.hostDurationMinutes = collected[0].durationMinutes;
      }
    }

    this.lobbyPlayers = collected;
    this.isHostFlag = collected.length > 0 && collected[0].id === this.localPlayerId;

    this.callbacks.onPresenceChange?.(
      this.lobbyPlayers,
      this.isHostFlag,
      this.hostDurationMinutes,
    );
  }

  private findNickname(playerId: string): string {
    const found = this.lobbyPlayers.find((p) => p.id === playerId);
    return found ? found.nickname : 'Pemain';
  }

  private emitSnapshot(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }
}

/**
 * Helper to compute balanced asymmetric Role Assignments when Host starts the match.
 * Ensures at least 1 Staff WO and 1 Penyusup whenever >= 2 players are present.
 */
export function buildRoleAssignments(
  players: readonly MpLobbyPlayer[],
): Record<string, MpRoleAssignment> {
  const result: Record<string, MpRoleAssignment> = {};
  if (players.length === 0) return result;

  // Target ~1 WO for 2..4 players, 2 WOs for 5..7 players, etc.
  const targetWoCount = players.length === 1 ? 0 : Math.max(1, Math.floor(players.length / 3));

  const woWanted = players.filter((p) => p.rolePref === 'wo');
  const penyusupWanted = players.filter((p) => p.rolePref === 'penyusup');
  const autoPool = players.filter((p) => p.rolePref === 'auto');

  // Shuffle helper (Fisher-Yates)
  const shuffle = <T>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  const woIds = new Set<string>();

  // 1. Honor explicit WO preferences first (if 1 player chose WO, honor it even solo!)
  if (players.length === 1) {
    if (players[0].rolePref === 'wo') {
      woIds.add(players[0].id);
    }
  } else {
    for (const p of shuffle(woWanted)) {
      // Leave at least 1 Penyusup if there are >= 2 players
      if (woIds.size < Math.max(targetWoCount, woWanted.length) && woIds.size < players.length - 1) {
        woIds.add(p.id);
      }
    }
    // 2. Fill remaining WO slots from auto pool
    for (const p of shuffle(autoPool)) {
      if (woIds.size >= targetWoCount) break;
      woIds.add(p.id);
    }
    // 3. If still 0 WO (everyone picked penyusup), draft 1 random player to Staff WO!
    if (woIds.size === 0 && penyusupWanted.length > 0) {
      const drafted = shuffle(penyusupWanted)[0];
      woIds.add(drafted.id);
    }
  }

  let penyusupSpawn = 0;
  let woSpawn = 0;

  for (const p of players) {
    const isWo = woIds.has(p.id);
    result[p.id] = {
      role: isWo ? 'wo' : 'penyusup',
      skin: isWo ? -1 : Math.floor(Math.random() * 4), // 0..2 Batik, 3 Kebaya
      spawnIdx: isWo ? woSpawn++ : penyusupSpawn++,
      nickname: p.nickname,
    };
  }

  return result;
}

/**
 * Generates MVP & Comedy Awards from the round's player statistics!
 */
export function computeRoundComedyAwards(
  scoreboard: readonly MpPlayerRoundStats[],
): MpComedyAward[] {
  const awards: MpComedyAward[] = [];
  const penyusups = scoreboard.filter((s) => s.role === 'penyusup');
  const wos = scoreboard.filter((s) => s.role === 'wo');

  // 1. "Paling Licin Menyamar" — Longest NPC Mimic / Stealth Survival
  if (penyusups.length > 0) {
    const bestStealth = [...penyusups].sort(
      (a, b) =>
        (b.escaped ? 100 : 0) -
        (a.escaped ? 100 : 0) +
        (a.timesCaught - b.timesCaught) * -35 +
        (b.mimicSeconds - a.mimicSeconds),
    )[0];
    awards.push({
      id: 'licin',
      icon: '🥷',
      title: 'Paling Licin Menyamar',
      winnerName: bestStealth.nickname,
      subtitle:
        bestStealth.mimicSeconds >= 5
          ? `Jalan santai kayak NPC selama ${Math.round(bestStealth.mimicSeconds)} detik!`
          : bestStealth.timesCaught === 0
            ? 'Tamu siluman — tak pernah tersentuh peluit!'
            : 'Tetap tenang walau dikepung WO!',
      role: 'penyusup',
    });
  }

  // 2. Staff WO Title — STRICTLY matches real stats! NEVER award "WO Mata Elang" if catches === 0!
  let awardedWoPenaltyTitleId: string | null = null;
  if (wos.length > 0) {
    const bestWo = [...wos].sort(
      (a, b) => b.catchesMade * 5 - b.wrongWhistles * 2 - (a.catchesMade * 5 - a.wrongWhistles * 2),
    )[0];

    if (bestWo.catchesMade > 0) {
      awards.push({
        id: 'mata_elang',
        icon: '🦅',
        title: 'WO Mata Elang',
        winnerName: bestWo.nickname,
        subtitle: `Menangkap ${bestWo.catchesMade} penyusup (salah tangkap: ${bestWo.wrongWhistles}x)`,
        role: 'wo',
      });
    } else if (bestWo.wrongWhistles >= 3) {
      awardedWoPenaltyTitleId = bestWo.id;
      awards.push({
        id: 'butuh_kacamata',
        icon: '👓',
        title: 'WO Butuh Kacamata',
        winnerName: bestWo.nickname,
        subtitle: `0 tangkapan & ${bestWo.wrongWhistles}x salah tiup peluit ke tamu polos!`,
        role: 'wo',
      });
    } else if (bestWo.wrongWhistles > 0) {
      awardedWoPenaltyTitleId = bestWo.id;
      awards.push({
        id: 'salah_alamat',
        icon: '🎺',
        title: 'WO Salah Alamat',
        winnerName: bestWo.nickname,
        subtitle: `0 tangkapan — ${bestWo.wrongWhistles}x salah tegur tamu kondangan!`,
        role: 'wo',
      });
    } else {
      awards.push({
        id: 'patroli_santai',
        icon: '🕶️',
        title: 'WO Jalan-Jalan Santai',
        winnerName: bestWo.nickname,
        subtitle: '0 tangkapan & 0 peluit — patroli tebar pesona doang!',
        role: 'wo',
      });
    }
  }

  // 3. "Tukang Bungkus Tupperware" — Only earned when player actually packed Tupperware or finished tasks!
  if (penyusups.length > 0) {
    const bestLooter = [...penyusups].sort(
      (a, b) =>
        (b.packedTupperware ? 3 : 0) +
        b.tasksCompleted * 2 -
        ((a.packedTupperware ? 3 : 0) + a.tasksCompleted * 2),
    )[0];
    if (bestLooter.packedTupperware) {
      awards.push({
        id: 'tupperware',
        icon: '🥡',
        title: 'Tukang Bungkus Tupperware',
        winnerName: bestLooter.nickname,
        subtitle: `Sukses bungkus Tupperware Emak + ${bestLooter.tasksCompleted} misi!`,
        role: 'penyusup',
      });
    } else if (bestLooter.tasksCompleted > 0) {
      awards.push({
        id: 'heist_mvp',
        icon: '🍢',
        title: 'Pemburu Prasmanan',
        winnerName: bestLooter.nickname,
        subtitle: `Menyelesaikan ${bestLooter.tasksCompleted} misi kondangan!`,
        role: 'penyusup',
      });
    } else {
      awards.push({
        id: 'numpang_nonton',
        icon: '👀',
        title: 'Tamu Numpang Nonton',
        winnerName: bestLooter.nickname,
        subtitle: 'Belum sempat selesaikan misi tapi tetap hadir kondangan!',
        role: 'penyusup',
      });
    }
  }

  // 4. Bonus Award: "Pahlawan Pos Satpam" if someone made a rescue, or "Maaf Salah Orang!" for a different whiffing WO
  const bestRescuer = penyusups
    .filter((p) => p.rescuesMade > 0)
    .sort((a, b) => b.rescuesMade - a.rescuesMade)[0];
  if (bestRescuer) {
    awards.push({
      id: 'rescuer',
      icon: '🔓',
      title: 'Pahlawan Pos Satpam',
      winnerName: bestRescuer.nickname,
      subtitle: `Membebaskan rekan dari kurungan (${bestRescuer.rescuesMade}x)!`,
      role: 'penyusup',
    });
  } else {
    const mostWhiffedWo = wos
      .filter((w) => w.wrongWhistles > 0 && w.id !== awardedWoPenaltyTitleId)
      .sort((a, b) => b.wrongWhistles - a.wrongWhistles)[0];
    if (mostWhiffedWo) {
      awards.push({
        id: 'salah_orang',
        icon: '🎺',
        title: 'Maaf Salah Orang!',
        winnerName: mostWhiffedWo.nickname,
        subtitle: `Tamu polos kena peluit ${mostWhiffedWo.wrongWhistles}x!`,
        role: 'wo',
      });
    }
  }

  return awards;
}

