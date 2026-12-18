import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CharacterRig } from '../graphics/CharacterFactory';
import type { MapZoneKind } from '../types/game.types';

export type DisguiseId = 'batik_tamu' | 'kru_katering' | 'staff_wo';

export interface DisguiseProfile {
  id: DisguiseId;
  labelId: string;
  labelEn: string;
  badgeText: string;
  legalZones: readonly MapZoneKind[];
  /** Zones where this outfit triggers EXTRA-fast suspicion (e.g. Chef in VIP Lounge!) */
  awkwardZones: readonly MapZoneKind[];
}

export const DISGUISE_PROFILES: Record<DisguiseId, DisguiseProfile> = {
  batik_tamu: {
    id: 'batik_tamu',
    labelId: 'Batik Tamu',
    labelEn: 'Guest Batik',
    badgeText: 'Batik Tamu',
    legalZones: [
      'parking_outdoor',
      'entrance_gate',
      'main_hall',
      'buffet',
      'pelaminan',
      'organ_stage',
      'reception',
      'photo_booth',
    ],
    awkwardZones: [],
  },
  kru_katering: {
    id: 'kru_katering',
    labelId: 'Kru Katering',
    labelEn: 'Catering Crew',
    badgeText: 'Kru Katering',
    legalZones: [
      'parking_outdoor',
      'entrance_gate',
      'main_hall',
      'buffet',
      'kitchen_back',
      'wo_locker',
      'organ_stage',
    ],
    awkwardZones: ['vip_zuppa', 'vip_lounge'],
  },
  staff_wo: {
    id: 'staff_wo',
    labelId: 'Jas Staf WO',
    labelEn: 'WO Staff Suit',
    badgeText: 'Staf WO',
    legalZones: [
      'parking_outdoor',
      'entrance_gate',
      'main_hall',
      'buffet',
      'pelaminan',
      'organ_stage',
      'kitchen_back',
      'wo_locker',
      'vip_zuppa',
      'vip_lounge',
      'reception',
    ],
    awkwardZones: [],
  },
};

export function encodeDisguiseId(id: DisguiseId): 0 | 1 | 2 {
  if (id === 'kru_katering') return 1;
  if (id === 'staff_wo') return 2;
  return 0;
}

export function decodeDisguiseId(code: number | undefined): DisguiseId {
  if (code === 1) return 'kru_katering';
  if (code === 2) return 'staff_wo';
  return 'batik_tamu';
}

const DISGUISE_TORSO_GROUP_NAME = 'disguise_torso_overlay';
const DISGUISE_HEAD_GROUP_NAME = 'disguise_head_overlay';

function buildKruTorsoOverlay(): THREE.Group {
  const g = new THREE.Group();
  g.name = DISGUISE_TORSO_GROUP_NAME;
  const apronMat = new THREE.MeshStandardMaterial({ color: 0xfdfbf6, roughness: 0.52, metalness: 0.02 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.58, metalness: 0.02 });

  const bib = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.3, 0.055, 2, 0.012), apronMat);
  bib.position.set(0, 0.25, 0.225);
  g.add(bib);

  const lower = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.32, 0.065, 2, 0.015), apronMat);
  lower.position.set(0, -0.02, 0.22);
  g.add(lower);

  const waist = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.024, 6, 18), strapMat);
  waist.rotation.x = Math.PI / 2;
  waist.position.set(0, 0.11, 0);
  g.add(waist);

  return g;
}

function buildKruHeadOverlay(): THREE.Group {
  const g = new THREE.Group();
  g.name = DISGUISE_HEAD_GROUP_NAME;
  const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, metalness: 0.02 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.55, metalness: 0.02 });

  // Crisp Chef Cap / Toque sitting neatly on crown
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.11, 16), bandMat);
  band.position.set(0, 0.58, -0.01);
  g.add(band);

  const puffCenter = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), capMat);
  puffCenter.scale.set(1.08, 0.78, 1.04);
  puffCenter.position.set(0, 0.72, -0.01);
  g.add(puffCenter);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), capMat);
    lobe.position.set(Math.cos(a) * 0.13, 0.71, -0.01 + Math.sin(a) * 0.13);
    g.add(lobe);
  }
  return g;
}

function buildWoTorsoOverlay(): THREE.Group {
  const g = new THREE.Group();
  g.name = DISGUISE_TORSO_GROUP_NAME;
  const blazerMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.45, metalness: 0.08 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.42, metalness: 0.02 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.26, metalness: 0.7 });

  // Sleek Black Blazer shell wrapping over Batik torso
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.265, 0.49, 18), blazerMat);
  shell.scale.set(1.05, 1.0, 0.9);
  shell.position.set(0, 0.24, 0);
  g.add(shell);

  const vShirt = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.24, 0.05, 2, 0.01), shirtMat);
  vShirt.position.set(0, 0.34, 0.21);
  g.add(vShirt);

  const tie = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.25, 0.028, 1, 0.005), blazerMat);
  tie.position.set(0, 0.29, 0.235);
  g.add(tie);

  const badge = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.058, 0.022, 1, 0.005), goldMat);
  badge.position.set(0.13, 0.34, 0.228);
  g.add(badge);

  return g;
}

function buildWoHeadOverlay(): THREE.Group {
  const g = new THREE.Group();
  g.name = DISGUISE_HEAD_GROUP_NAME;
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.16, metalness: 0.4 });
  const glintMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0.0 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.24, metalness: 0.72 });

  // Security Sunglasses + Tactical Earpiece!
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new RoundedBoxGeometry(0.148, 0.09, 0.036, 2, 0.012), darkMat);
    lens.position.set(side * 0.108, 0.295, 0.312);
    lens.rotation.y = side * -0.15;
    g.add(lens);

    const shine = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.015, 0.008), glintMat);
    shine.position.set(side * 0.108 - 0.02, 0.315, 0.332);
    shine.rotation.z = 0.35;
    g.add(shine);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.022, 0.024), darkMat);
  bridge.position.set(0, 0.305, 0.32);
  g.add(bridge);

  const earpiece = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.078, 0.034, 2, 0.008), goldMat);
  earpiece.position.set(0.325, 0.22, 0.015);
  g.add(earpiece);

  return g;
}

/**
 * Live-swaps the visual costume on any CharacterRig (Budi or Mabar players).
 * - On Quaternius FBX rigs: cleanly toggles the active cached FBX disguise visual
 *   (batik_tamu <-> kru_katering <-> staff_wo) while preserving camera, held items,
 *   Name Tag badge, pocket bulge, and Supabase Realtime sync!
 * - On procedural fallback rigs: attaches/removes lightweight outfit overlays on torso & head.
 */
export function applyDisguiseToRig(rig: CharacterRig, disguiseId: DisguiseId): void {
  const prevTorso = rig.torso.getObjectByName(DISGUISE_TORSO_GROUP_NAME);
  if (prevTorso) rig.torso.remove(prevTorso);
  const prevHead = rig.head.getObjectByName(DISGUISE_HEAD_GROUP_NAME);
  if (prevHead) rig.head.remove(prevHead);

  if (rig.setDisguiseVisual && rig.setDisguiseVisual(disguiseId)) {
    return;
  }

  if (disguiseId === 'kru_katering') {
    rig.torso.add(buildKruTorsoOverlay());
    rig.head.add(buildKruHeadOverlay());
  } else if (disguiseId === 'staff_wo') {
    rig.torso.add(buildWoTorsoOverlay());
    rig.head.add(buildWoHeadOverlay());
  }
}

/**
 * Manages Budi's active "Hitman-Lite" Disguise state & zone legality checks.
 */
export class DisguiseSystem {
  private current: DisguiseId = 'batik_tamu';

  public reset(): void {
    this.current = 'batik_tamu';
  }

  public getCurrent(): DisguiseId {
    return this.current;
  }

  public setDisguise(next: DisguiseId): boolean {
    if (this.current === next) return false;
    this.current = next;
    return true;
  }

  public getProfile(): DisguiseProfile {
    return DISGUISE_PROFILES[this.current];
  }

  public isLegalInZone(zoneKind: MapZoneKind | undefined): boolean {
    if (!zoneKind) return true;
    return DISGUISE_PROFILES[this.current].legalZones.includes(zoneKind);
  }

  public isAwkwardInZone(zoneKind: MapZoneKind | undefined): boolean {
    if (!zoneKind) return false;
    return DISGUISE_PROFILES[this.current].awkwardZones.includes(zoneKind);
  }

  public canCarryFoodFreely(): boolean {
    return this.current === 'kru_katering';
  }

  public isStaffWo(): boolean {
    return this.current === 'staff_wo';
  }
}
