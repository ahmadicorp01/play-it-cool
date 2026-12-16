import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {
  MapConfig,
  MapPickupPlacement,
  MapZoneConfig,
  PosSatpamConfig,
} from '../types/game.types';
import { createProp } from '../graphics/PropFactory';
import {
  batchStaticGroup,
  buildColoredInstancedGeometry,
} from '../graphics/GeometryBatcher';
import {
  getCourtyardTileTexture,
  getKitchenBacksplashTexture,
  getRedCarpetTexture,
  getStylizedGrassTexture,
  getTableclothTexture,
} from '../graphics/ProceduralTextures';
import type { CollisionSystem } from './CollisionSystem';

export interface WorldPickupHandle {
  config: MapPickupPlacement;
  mesh: THREE.Group;
  halo: THREE.Object3D;
  collected: boolean;
  baseY: number;
  phase: number;
}

export interface ZoneMarkerHandle {
  zone: MapZoneConfig;
  ring: THREE.Object3D;
  disc: THREE.Object3D;
  baseScale: number;
}

export interface PosSatpamHandle {
  config: PosSatpamConfig;
  root: THREE.Group;
  setGateOpen(open: boolean): void;
  isGateOpen(): boolean;
  setDropOffVisible(visible: boolean): void;
  setRescueHighlight(visible: boolean): void;
  triggerGateBang(): void;
}

export interface BuiltMap {
  root: THREE.Group;
  pickups: WorldPickupHandle[];
  zoneMarkers: ZoneMarkerHandle[];
  posSatpam: PosSatpamHandle | null;
  setBlackout(active: boolean): void;
  update(dt: number, elapsed: number): void;
}

let cachedSignAtlasTexture: THREE.CanvasTexture | null = null;
let cachedPapanBungaTexture: THREE.CanvasTexture | null = null;
let cachedContactBlobTexture: THREE.CanvasTexture | null = null;
let cachedFuseSignTexture: THREE.CanvasTexture | null = null;
let cachedPosSatpamSignTexture: THREE.CanvasTexture | null = null;

function getPosSatpamSignTexture(): THREE.CanvasTexture {
  if (cachedPosSatpamSignTexture) return cachedPosSatpamSignTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich carved teak wood + warm glowing gold frame for POS SATPAM KONDANGAN
    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, '#5d341a');
    grad.addColorStop(1, '#3b1f0f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 160);

    ctx.strokeStyle = '#ffd55a';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 140);

    ctx.strokeStyle = 'rgba(255, 232, 158, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 468, 116);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe57f';
    ctx.font = '900 50px "Fredoka", "Segoe UI", sans-serif';
    ctx.fillText('POS SATPAM', 256, 68);

    ctx.fillStyle = '#fff5dc';
    ctx.font = '800 22px "Nunito", "Segoe UI", sans-serif';
    ctx.fillText('KONDANGAN • RUANG TAHANAN', 256, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedPosSatpamSignTexture = tex;
  return tex;
}

function getContactBlobTexture(): THREE.CanvasTexture {
  if (cachedContactBlobTexture) return cachedContactBlobTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(32, 16, 6, 0.56)');
    grad.addColorStop(0.55, 'rgba(32, 16, 6, 0.24)');
    grad.addColorStop(1, 'rgba(32, 16, 6, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactBlobTexture = tex;
  return tex;
}

function getPapanBungaTexture(): THREE.CanvasTexture {
  if (cachedPapanBungaTexture) return cachedPapanBungaTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Festive Indonesian Papan Bunga floral board (royal maroon & gold satin background)
    ctx.fillStyle = '#5c1422';
    ctx.fillRect(0, 0, 512, 320);

    // Ornate double golden border
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 14;
    ctx.strokeRect(12, 12, 488, 296);
    ctx.strokeStyle = '#ffe596';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, 460, 268);

    // Colorful corner flower clusters painted right onto the board!
    const corners: Array<[number, number]> = [
      [42, 42],
      [470, 42],
      [42, 278],
      [470, 278],
      [256, 36],
      [256, 284],
    ];
    const bloomColors = ['#ff7a8a', '#ffd452', '#fff4d6', '#ff9f68', '#79d98c'];
    corners.forEach(([cx, cy], idx) => {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI * 2) / 6;
        ctx.fillStyle = bloomColors[(idx + k) % bloomColors.length];
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe985';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe694';
    ctx.font = '800 22px "Fredoka", "Segoe UI", sans-serif';
    ctx.fillText('💐 TURUT BERBAHAGIA 💐', 256, 86);

    ctx.fillStyle = '#fffdf6';
    ctx.font = '900 32px "Fredoka", "Segoe UI", sans-serif';
    ctx.fillText('SELAMAT MENEMPUH', 256, 146);
    ctx.fillText('HIDUP BARU', 256, 190);

    ctx.fillStyle = '#ffd15c';
    ctx.font = '800 20px "Nunito", "Segoe UI", sans-serif';
    ctx.fillText('— RINA & SULTAN KEVIN —', 256, 244);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedPapanBungaTexture = tex;
  return tex;
}

function getFuseSignTexture(): THREE.CanvasTexture {
  if (cachedFuseSignTexture) return cachedFuseSignTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffd02e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#1f1916';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#1f1916';
    ctx.font = '900 30px "Fredoka", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡ PANEL', 128, 46);
    ctx.fillText('LISTRIK', 128, 84);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFuseSignTexture = tex;
  return tex;
}

/**
 * Generates a single 3x2 (768x512) stylized wooden/gold Indonesian wedding
 * signboard texture atlas (1 DC for all 6 directional landmarks across 4 zones!).
 */
function getSignboardAtlasTexture(): THREE.CanvasTexture {
  if (cachedSignAtlasTexture) return cachedSignAtlasTexture;

  const w = 768;
  const h = 512;
  const cellW = 256;
  const cellH = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const signs: Array<{
      col: number;
      row: number;
      bg: string;
      border: string;
      accent: string;
      icon: string;
      title: string;
      sub: string;
    }> = [
      {
        col: 0,
        row: 0,
        bg: '#4d2b16',
        border: '#f0b949',
        accent: '#ffe39c',
        icon: '🍢',
        title: 'PRASMANAN',
        sub: 'SATE • RENDANG',
      },
      {
        col: 1,
        row: 0,
        bg: '#6d1824',
        border: '#f3c14b',
        accent: '#ffe8a8',
        icon: '🍲',
        title: 'VIP LOUNGE',
        sub: 'ZUPPA EMAS • VIP',
      },
      {
        col: 2,
        row: 0,
        bg: '#2b3d4f',
        border: '#7bc6e8',
        accent: '#d8f3ff',
        icon: '🍳',
        title: 'DAPUR & WO',
        sub: 'KHUSUS STAF',
      },
      {
        col: 0,
        row: 1,
        bg: '#2c4c3b',
        border: '#eac062',
        accent: '#fff3d6',
        icon: '💐',
        title: 'PELAMINAN',
        sub: 'FOTO & SALAMAN',
      },
      {
        col: 1,
        row: 1,
        bg: '#1f5e3b',
        border: '#72e09b',
        accent: '#e6ffef',
        icon: '🎋',
        title: 'EXIT',
        sub: 'GAPURA JANUR',
      },
      {
        col: 2,
        row: 1,
        bg: '#325a2b',
        border: '#c5e86c',
        accent: '#f0ffd1',
        icon: '🌿',
        title: 'TAMAN',
        sub: 'CELAH SAMPING',
      },
    ];

    for (const s of signs) {
      const sx = s.col * cellW;
      const sy = s.row * cellH;
      ctx.fillStyle = s.bg;
      ctx.fillRect(sx, sy, cellW, cellH);

      ctx.strokeStyle = s.border;
      ctx.lineWidth = 10;
      ctx.strokeRect(sx + 12, sy + 12, cellW - 24, cellH - 24);

      ctx.strokeStyle = 'rgba(255, 240, 200, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(sx + 24, sy + 24, cellW - 48, cellH - 48);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '56px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.fillText(s.icon, sx + cellW * 0.5, sy + 76);

      ctx.fillStyle = '#fffaf0';
      ctx.font = '900 30px "Fredoka", "Segoe UI", sans-serif';
      ctx.fillText(s.title, sx + cellW * 0.5, sy + 148, cellW - 42);

      ctx.fillStyle = s.accent;
      ctx.font = '800 17px "Nunito", "Segoe UI", sans-serif';
      ctx.fillText(s.sub, sx + cellW * 0.5, sy + 194, cellW - 42);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedSignAtlasTexture = tex;
  return tex;
}

/**
 * Builds the Phase 6A 4-Zone Interconnected 54m x 44m Indonesian Wedding Venue:
 * - Zone 1 (South): Outdoor Parkiran, Parked Motorbikes, Gapura Janur, Meja Buku Tamu, Side Garden Gap
 * - Zone 2 (Center): Aula Utama, Pelaminan, Buffets, Panggung Organ Tunggal
 * - Zone 3 (West Wing): Dapur Katering, Stacked Crates, Fuse Box, WO Lockers
 * - Zone 4 (East Wing): VIP Lounge, Velvet Barriers, Golden Zuppa Pedestal
 * Strictly maintains < 65 Draw Calls via static batching & 1-DC InstancedMeshes!
 */
export class MapBuilder {
  private readonly dummy = new THREE.Object3D();
  private readonly colorScratch = new THREE.Color();

  public build(config: MapConfig, collision: CollisionSystem): BuiltMap {
    const root = new THREE.Group();
    root.name = `map_${config.id}`;

    collision.clear();
    collision.setWorldBounds(config.bounds);

    for (const box of config.staticColliders) {
      collision.addBox(box);
    }

    // 1. Warm Golden-Afternoon / Evening Reception Gradient Sky Dome (1 DC)
    this.buildWarmSkyDome(root);

    // 2. Layered 4-zone venue floor (Outdoor Parkiran, Aula Utama, Red Carpet, Kitchen, VIP)
    this.buildFloors(config, root);

    // 3. Batch all shadow-casting static hero props + interior/perimeter walls + zone structures + hiding spots
    const shadowStaticRaw = new THREE.Group();
    shadowStaticRaw.name = 'venue_static_shadow';
    this.buildHeroProps(config, collision, shadowStaticRaw);
    this.buildExtraStructures(config, collision, shadowStaticRaw);
    this.buildPerimeterWalls(config, shadowStaticRaw);
    this.buildInteriorWalls(config, collision, shadowStaticRaw);
    this.buildSpecialZoneLandmarks(config, collision, shadowStaticRaw);
    this.buildHidingSpots(config, collision, shadowStaticRaw);
    this.buildWorldInteractables(config, collision, shadowStaticRaw);
    const batchedShadowStatic = batchStaticGroup(shadowStaticRaw, {
      castShadow: true,
      receiveShadow: true,
    });
    root.add(batchedShadowStatic);

    // 4. Batch non-shadow decorative structures (velvet ropes, indoor tent canopy, string cords, signboards)
    const decoStaticRaw = new THREE.Group();
    decoStaticRaw.name = 'venue_static_deco';
    this.buildVelvetRopes(config, decoStaticRaw);
    this.buildTentCanopyAndCeiling(config, decoStaticRaw);
    this.buildSignboardLandmarks(config, decoStaticRaw);
    const batchedDecoStatic = batchStaticGroup(decoStaticRaw, {
      castShadow: false,
      receiveShadow: false,
    });
    root.add(batchedDecoStatic);

    // 4b. Rich Moody VIP Lounge Additive Golden Spotlight Cone descending onto Zuppa Soup Emas!
    let vipSpotBeamOuter: THREE.Mesh | null = null;
    let vipSpotBeamInner: THREE.Mesh | null = null;
    if (config.furniture?.vipPedestal) {
      const vp = config.furniture.vipPedestal;
      const spotGroup = new THREE.Group();
      spotGroup.position.set(vp.x, 0, vp.z);

      vipSpotBeamOuter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 2.35, 5.5, 22, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffd864,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      vipSpotBeamOuter.position.y = 2.75;
      spotGroup.add(vipSpotBeamOuter);

      vipSpotBeamInner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 1.25, 5.5, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfff0a6,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      vipSpotBeamInner.position.y = 2.75;
      spotGroup.add(vipSpotBeamInner);

      const floorGlow = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.95, 28),
        new THREE.MeshBasicMaterial({
          color: 0xffd75e,
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.y = 0.036;
      spotGroup.add(floorGlow);

      root.add(spotGroup);
    }

    // 4c. Cool White-Cyan Emissive Fluorescent Ceiling Light Bars in Zone 3 Dapur Katering (1 DC!)
    const kitchenFluoroMat = new THREE.MeshBasicMaterial({ color: 0xdff8ff });
    const kitchenBarGeo = new THREE.BoxGeometry(0.22, 0.08, 3.8);
    const kitchenBarCoords: Array<[number, number, number]> = [
      [-16.5, 5.65, -2.5],
      [-21.5, 5.65, -4.5],
      [-21.5, 5.65, -13.5],
      [-18.0, 5.65, 5.0],
    ];
    const kitchenBarInst = new THREE.InstancedMesh(
      kitchenBarGeo,
      kitchenFluoroMat,
      kitchenBarCoords.length,
    );
    kitchenBarCoords.forEach(([kx, ky, kz], idx) => {
      this.dummy.position.set(kx, ky, kz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      kitchenBarInst.setMatrixAt(idx, this.dummy.matrix);
    });
    kitchenBarInst.instanceMatrix.needsUpdate = true;
    root.add(kitchenBarInst);

    // 4d. Blinking Status LED on the Red Fuse Box (Panel Listrik) in Zone 3!
    const fuseLedMat = new THREE.MeshBasicMaterial({ color: 0x4bff7a });
    const fuseLed = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), fuseLedMat);
    const fuseCfg = config.interactables?.find((i) => i.kind === 'fuse_box');
    if (fuseCfg) {
      fuseLed.position.set(fuseCfg.position.x - 0.16, 1.72, fuseCfg.position.z - 0.18);
      root.add(fuseLed);
    }

    // 4e. Rising White Cooking Steam Particles above Kitchen Pots (1-DC InstancedMesh!)
    const steamSources: Array<[number, number, number]> = [
      [-24.2, 1.15, -3.2],
      [-24.2, 1.15, -5.8],
      [-19.5, 1.15, -2.0],
    ];
    const steamCount = steamSources.length * 6;
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const steamInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.11, 7, 6),
      steamMat,
      steamCount,
    );
    steamInst.frustumCulled = false;
    root.add(steamInst);

    // 4f. Subtle Floating Golden Dust / Festive Sparkles near the Pelaminan (1-DC InstancedMesh!)
    const dustCount = 24;
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xffe380,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustInst = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.045, 0),
      dustMat,
      dustCount,
    );
    dustInst.frustumCulled = false;
    root.add(dustInst);

    // 4g. Standing Wooden Indonesian "Papan Bunga Ucapan" flanking the Main Entrance inside Aula Utama!
    this.buildPapanBungaLandmarks(collision, root);

    // 5. Build 1-DC InstancedMesh repeated venue props + 1-DC Ground Contact Shadow Blobs!
    const { lampMat } = this.buildInstancedFurniture(config, collision, root);
    this.buildGroundContactShadows(config, root);
    const bulbMat = this.buildStringLightBulbs(config, root);

    // 6. Spawn normalized tabletop/handheld pickups + 1 InstancedMesh for all pickup halos
    const { pickups, haloInst } = this.buildPickups(config, root);

    // 7. Build 2-DC InstancedMesh pulsing glowing floor markers for interactive zones
    const { zoneMarkers, ringInst, discInst } = this.buildZoneMarkers(config, root);

    // 8. Build Physical "POS SATPAM KONDANGAN" Holding Cell (animated swing gate, padlock, bench, lighting, drop-off beacon!)
    const posSatpamBuild = config.posSatpam
      ? this.buildPosSatpamCell(config.posSatpam, collision, root)
      : null;

    let blackoutFlag = false;
    const setBlackout = (active: boolean) => {
      blackoutFlag = active;
      if (bulbMat) {
        bulbMat.color.setHex(active ? 0x1a1e2e : 0xffe48a);
      }
      if (lampMat) {
        lampMat.color.setHex(active ? 0x262d42 : 0xfff3cb);
        lampMat.emissive.setHex(active ? 0x0b1020 : 0xffba49);
        lampMat.emissiveIntensity = active ? 0.1 : 1.25;
      }
      kitchenFluoroMat.color.setHex(active ? 0x1a2630 : 0xdff8ff);
      if (vipSpotBeamOuter) vipSpotBeamOuter.visible = !active;
      if (vipSpotBeamInner) vipSpotBeamInner.visible = !active;
    };

    const update = (dt: number, elapsed: number) => {
      // Animate blinking Fuse Box status LED (green steady pulse normally, urgent red blink during blackout!)
      const ledBlink = Math.sin(elapsed * (blackoutFlag ? 14.0 : 4.2)) > 0;
      fuseLedMat.color.setHex(
        blackoutFlag ? (ledBlink ? 0xff2e2e : 0x4a0b0b) : ledBlink ? 0x4bff7a : 0x196b30,
      );

      // Animate rising kitchen cooking steam puffs (1 DC!)
      for (let s = 0; s < steamSources.length; s++) {
        const [sx, sy, sz] = steamSources[s];
        for (let k = 0; k < 6; k++) {
          const idx = s * 6 + k;
          const phase = (elapsed * 0.42 + k / 6 + s * 0.19) % 1.0;
          const y = sy + phase * 1.45;
          const driftX = Math.sin(elapsed * 1.6 + idx * 1.3) * 0.16 * phase;
          const driftZ = Math.cos(elapsed * 1.4 + idx * 1.7) * 0.14 * phase;
          const scale = (0.55 + phase * 1.35) * (1 - phase * 0.72);
          this.dummy.position.set(sx + driftX, y, sz + driftZ);
          this.dummy.rotation.set(0, elapsed + idx, 0);
          this.dummy.scale.setScalar(Math.max(0.01, scale));
          this.dummy.updateMatrix();
          steamInst.setMatrixAt(idx, this.dummy.matrix);
        }
      }
      steamInst.instanceMatrix.needsUpdate = true;

      // Animate subtle floating golden dust / festive sparkles near the Pelaminan (1 DC!)
      for (let i = 0; i < dustCount; i++) {
        const seed = i * 2.17;
        const px = Math.sin(seed * 3.1) * 4.4 + Math.sin(elapsed * 0.55 + seed) * 0.45;
        const py = 0.6 + ((elapsed * 0.24 + i / dustCount) % 1.0) * 3.2;
        const pz = -13.8 + Math.cos(seed * 2.3) * 2.2 + Math.cos(elapsed * 0.45 + seed) * 0.3;
        const tw = 0.45 + 0.55 * Math.sin(elapsed * 4.5 + seed * 2.0);
        this.dummy.position.set(px, py, pz);
        this.dummy.rotation.set(elapsed * 1.2 + i, elapsed * 1.7, 0);
        this.dummy.scale.setScalar(tw);
        this.dummy.updateMatrix();
        dustInst.setMatrixAt(i, this.dummy.matrix);
      }
      dustInst.instanceMatrix.needsUpdate = true;
      if (ringInst && discInst && zoneMarkers.length > 0) {
        for (let i = 0; i < zoneMarkers.length; i++) {
          const zm = zoneMarkers[i];
          const mp = zm.zone.markerPosition!;
          const r = zm.zone.markerRadius!;
          const pulse = (1 + Math.sin(elapsed * 2.6 + i * 0.9) * 0.055) * r;

          this.dummy.position.set(mp.x, 0.022, mp.z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(pulse, 1, pulse);
          this.dummy.updateMatrix();
          ringInst.setMatrixAt(i, this.dummy.matrix);
        }
        ringInst.instanceMatrix.needsUpdate = true;

        const discMat = discInst.material as THREE.MeshBasicMaterial;
        discMat.opacity = 0.14 + (Math.sin(elapsed * 2.6) + 1) * 0.04;
      }

      if (posSatpamBuild) {
        posSatpamBuild.update(dt, elapsed);
      }

      if (haloInst && pickups.length > 0) {
        let haloDirty = false;
        for (let i = 0; i < pickups.length; i++) {
          const p = pickups[i];
          if (p.collected) {
            if (p.halo.visible) {
              p.halo.visible = false;
              this.dummy.position.set(0, -50, 0);
              this.dummy.scale.setScalar(0.0001);
              this.dummy.updateMatrix();
              haloInst.setMatrixAt(i, this.dummy.matrix);
              haloDirty = true;
            }
            continue;
          }
          p.halo.visible = true;
          p.mesh.rotation.y += dt * 0.65;
          p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.4 + p.phase) * 0.025;
          const haloPulse = 1 + Math.sin(elapsed * 3.2 + p.phase) * 0.08;

          this.dummy.position.set(
            p.config.position.x,
            p.config.position.y - 0.015,
            p.config.position.z,
          );
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(haloPulse, 1, haloPulse);
          this.dummy.updateMatrix();
          haloInst.setMatrixAt(i, this.dummy.matrix);
          haloDirty = true;
        }
        if (haloDirty) {
          haloInst.instanceMatrix.needsUpdate = true;
        }
      }
    };

    return {
      root,
      pickups,
      zoneMarkers,
      posSatpam: posSatpamBuild ? posSatpamBuild.handle : null,
      setBlackout,
      update,
    };
  }

  /**
   * Builds the permanent, well-lit physical "POS SATPAM KONDANGAN" holding cell
   * near the SW boundary between Parkiran and Dapur Katering, complete with:
   * - Glass + steel-barred security enclosure, warm interior lantern, wooden holding bench
   * - Glowing carved wooden signboard "POS SATPAM"
   * - Animated Swing Gate + gleaming Golden Padlock mesh
   * - Pulsing golden Drop-Off Zone marker & beacon (visible when Staff WO carries a prisoner)
   */
  private buildPosSatpamCell(
    cfg: PosSatpamConfig,
    collision: CollisionSystem,
    root: THREE.Group,
  ): { handle: PosSatpamHandle; update: (dt: number, elapsed: number) => void } {
    const group = new THREE.Group();
    group.name = 'pos_satpam_cell';
    group.position.set(cfg.center.x, 0, cfg.center.z);

    const halfW = 1.65; // X: -1.65..+1.65 (3.3m)
    const halfD = 1.45; // Z: -1.45..+1.45 (2.9m)
    const wallH = 2.55;

    const padMat = new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.78 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4c43d, roughness: 0.42 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x2a313b,
      roughness: 0.36,
      metalness: 0.68,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbfe7f5,
      transparent: true,
      opacity: 0.28,
      roughness: 0.14,
      metalness: 0.12,
      depthWrite: false,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.58 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd24c,
      emissive: 0x8a5208,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.82,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5430, roughness: 0.66 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });

    // Raised holding cell floor pad + caution gold border
    const border = new THREE.Mesh(
      new RoundedBoxGeometry(halfW * 2 + 0.3, 0.06, halfD * 2 + 0.3, 2, 0.02),
      stripeMat,
    );
    border.position.y = 0.03;
    border.receiveShadow = true;
    group.add(border);

    const pad = new THREE.Mesh(
      new RoundedBoxGeometry(halfW * 2, 0.09, halfD * 2, 2, 0.02),
      padMat,
    );
    pad.position.y = 0.045;
    pad.receiveShadow = true;
    group.add(pad);

    // 4 heavy corner posts + 2 gate frame posts on East (+X) side
    const postCoords: Array<[number, number]> = [
      [-halfW, -halfD],
      [halfW, -halfD],
      [-halfW, halfD],
      [halfW, halfD],
      [halfW, -0.76],
      [halfW, 0.76],
    ];
    for (const [px, pz] of postCoords) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, wallH, 8), steelMat);
      post.position.set(px, wallH * 0.5, pz);
      post.castShadow = true;
      group.add(post);
    }

    // Perimeter low knee-wall plinth (N, S, W) + translucent glass walls + vertical steel security bars
    const kneeH = 0.42;
    const northKnee = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, kneeH, 0.14), steelMat);
    northKnee.position.set(0, kneeH * 0.5, -halfD);
    const southKnee = northKnee.clone();
    southKnee.position.set(0, kneeH * 0.5, halfD);
    const westKnee = new THREE.Mesh(new THREE.BoxGeometry(0.14, kneeH, halfD * 2), steelMat);
    westKnee.position.set(-halfW, kneeH * 0.5, 0);
    group.add(northKnee, southKnee, westKnee);

    // Glass wall panes (N, S, W + E side wings flanking the 1.52m gate!)
    const glassH = wallH - kneeH - 0.1;
    const glassY = kneeH + glassH * 0.5;
    const northGlass = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 0.12, glassH, 0.05), glassMat);
    northGlass.position.set(0, glassY, -halfD);
    const southGlass = northGlass.clone();
    southGlass.position.set(0, glassY, halfD);
    const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, glassH, halfD * 2 - 0.12), glassMat);
    westGlass.position.set(-halfW, glassY, 0);
    group.add(northGlass, southGlass, westGlass);

    for (const side of [-1, 1]) {
      const wingLen = halfD - 0.76;
      const wingZ = side * (0.76 + wingLen * 0.5);
      const wingKnee = new THREE.Mesh(new THREE.BoxGeometry(0.14, kneeH, wingLen), steelMat);
      wingKnee.position.set(halfW, kneeH * 0.5, wingZ);
      const wingGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, glassH, wingLen - 0.06), glassMat);
      wingGlass.position.set(halfW, glassY, wingZ);
      group.add(wingKnee, wingGlass);
    }

    // Vertical steel bars along N, S, W walls for unmistakable holding-cell silhouette
    const barGeo = new THREE.CylinderGeometry(0.022, 0.022, glassH, 6);
    for (let x = -halfW + 0.36; x <= halfW - 0.35; x += 0.36) {
      const bn = new THREE.Mesh(barGeo, steelMat);
      bn.position.set(x, glassY, -halfD);
      const bs = new THREE.Mesh(barGeo, steelMat);
      bs.position.set(x, glassY, halfD);
      group.add(bn, bs);
    }
    for (let z = -halfD + 0.36; z <= halfD - 0.35; z += 0.36) {
      const bw = new THREE.Mesh(barGeo, steelMat);
      bw.position.set(-halfW, glassY, z);
      group.add(bw);
    }

    // Wooden Holding Bench neatly along the interior West wall!
    const benchSeat = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.08, 1.75, 2, 0.02), woodMat);
    benchSeat.position.set(-halfW + 0.34, 0.48, 0);
    benchSeat.castShadow = true;
    group.add(benchSeat);
    for (const bz of [-0.68, 0.68]) {
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.08), steelMat);
      bLeg.position.set(-halfW + 0.34, 0.24, bz);
      group.add(bLeg);
    }

    // Pitched roof canopy + warm interior ceiling lantern + PointLight so cell is ALWAYS well-lit!
    const roof = new THREE.Mesh(
      new RoundedBoxGeometry(halfW * 2 + 0.5, 0.18, halfD * 2 + 0.5, 2, 0.04),
      roofMat,
    );
    roof.position.y = wallH + 0.08;
    roof.castShadow = true;
    group.add(roof);

    const roofTrim = new THREE.Mesh(
      new RoundedBoxGeometry(halfW * 2 + 0.56, 0.07, halfD * 2 + 0.56, 2, 0.02),
      goldMat,
    );
    roofTrim.position.y = wallH + 0.19;
    group.add(roofTrim);

    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), lampBulbMat);
    lantern.position.set(0, wallH - 0.16, 0);
    group.add(lantern);

    const cellLight = new THREE.PointLight(0xffe19c, 4.2, 10.5, 1.5);
    cellLight.position.set(0, wallH - 0.3, 0);
    cellLight.castShadow = false;
    group.add(cellLight);

    // Clear Glowing Wooden Signboard "POS SATPAM" on East (front) & South (Parkiran-facing) faces!
    const signTex = getPosSatpamSignTexture();
    const signFaceMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b1f0f, roughness: 0.55 });
    const signMats = [signFrameMat, signFrameMat, signFrameMat, signFrameMat, signFaceMat, signFaceMat];

    const eastSign = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 0.1), signMats);
    eastSign.position.set(halfW + 0.14, wallH + 0.58, 0);
    eastSign.rotation.y = Math.PI / 2;
    group.add(eastSign);

    const southSign = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 0.1), signMats);
    southSign.position.set(0, wallH + 0.58, halfD + 0.14);
    group.add(southSign);

    // ANIMATED SWING GATE (hinged at East-North gate post: x = +halfW, z = -0.76) + GOLDEN PADLOCK MESH!
    const gatePivot = new THREE.Group();
    gatePivot.name = 'pos_satpam_gate_pivot';
    gatePivot.position.set(halfW, 0, -0.76);

    const gateWidth = 1.52;
    const gateH = wallH - 0.14;
    const gateFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, gateWidth), steelMat);
    gateFrameTop.position.set(0, gateH, gateWidth * 0.5);
    const gateFrameBot = gateFrameTop.clone();
    gateFrameBot.position.set(0, 0.12, gateWidth * 0.5);
    const gateFrameMid = gateFrameTop.clone();
    gateFrameMid.position.set(0, 1.15, gateWidth * 0.5);
    const gateEndPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, gateH, 8), steelMat);
    gateEndPost.position.set(0, gateH * 0.5 + 0.05, gateWidth - 0.04);
    gatePivot.add(gateFrameTop, gateFrameBot, gateFrameMid, gateEndPost);

    for (let gz = 0.22; gz < gateWidth - 0.14; gz += 0.26) {
      const gBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, gateH - 0.14, 6), steelMat);
      gBar.position.set(0, gateH * 0.5 + 0.06, gz);
      gatePivot.add(gBar);
    }

    // Gleaming Oversized Golden Padlock Mesh right on the gate latch!
    const padlockGroup = new THREE.Group();
    padlockGroup.name = 'pos_satpam_padlock';
    padlockGroup.position.set(0.09, 1.12, gateWidth - 0.14);
    const lockBody = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.24, 0.2, 2, 0.03), goldMat);
    const lockShackle = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.022, 8, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.22, metalness: 0.85 }),
    );
    lockShackle.rotation.y = Math.PI / 2;
    lockShackle.position.y = 0.13;
    const keyhole = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.07, 0.035),
      new THREE.MeshBasicMaterial({ color: 0x24140a }),
    );
    keyhole.position.y = -0.02;
    padlockGroup.add(lockBody, lockShackle, keyhole);
    gatePivot.add(padlockGroup);
    group.add(gatePivot);

    // DROP-OFF ZONE MARKER right in front of the Pos Satpam gate (visible to Staff WO when carrying!)
    const dropOffGroup = new THREE.Group();
    dropOffGroup.position.set(
      cfg.dropOffPosition.x - cfg.center.x,
      0,
      cfg.dropOffPosition.z - cfg.center.z,
    );
    dropOffGroup.visible = false;

    const dropRingGeo = new THREE.RingGeometry(1.05, 1.45, 32);
    dropRingGeo.rotateX(-Math.PI / 2);
    const dropRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dropRing = new THREE.Mesh(dropRingGeo, dropRingMat);
    dropRing.position.y = 0.05;
    dropOffGroup.add(dropRing);

    const dropBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 1.25, 6.5, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd85a,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    dropBeam.position.y = 3.25;
    dropOffGroup.add(dropBeam);

    const dropDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffd65a,
        emissive: 0xffa812,
        emissiveIntensity: 0.7,
        roughness: 0.22,
        metalness: 0.65,
      }),
    );
    dropDiamond.position.y = 2.45;
    dropOffGroup.add(dropDiamond);
    group.add(dropOffGroup);

    // Rescue / Unlock pulsing mint ring outside the gate when a prisoner is inside
    const rescueRingGeo = new THREE.RingGeometry(1.15, 1.48, 32);
    rescueRingGeo.rotateX(-Math.PI / 2);
    const rescueRing = new THREE.Mesh(
      rescueRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x58e68f,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    rescueRing.position.set(
      cfg.dropOffPosition.x - cfg.center.x,
      0.045,
      cfg.dropOffPosition.z - cfg.center.z,
    );
    rescueRing.visible = false;
    group.add(rescueRing);

    root.add(group);

    // Exterior colliders so free players & AI never clip through the holding cell walls!
    const cx = cfg.center.x;
    const cz = cfg.center.z;
    collision.addCenteredBox('pos_satpam_n', cx, cz - halfD, halfW + 0.08, 0.16, 'jail_wall');
    collision.addCenteredBox('pos_satpam_s', cx, cz + halfD, halfW + 0.08, 0.16, 'jail_wall');
    collision.addCenteredBox('pos_satpam_w', cx - halfW, cz, 0.18, halfD + 0.08, 'jail_wall');
    collision.addCenteredBox('pos_satpam_e', cx + halfW, cz, 0.16, halfD + 0.08, 'jail_gate');

    let gateOpen = false;
    let currentGateAngle = 0;
    let bangTimer = 0;

    const handle: PosSatpamHandle = {
      config: cfg,
      root: group,
      setGateOpen(open: boolean) {
        gateOpen = open;
        padlockGroup.visible = !open;
      },
      isGateOpen() {
        return gateOpen;
      },
      setDropOffVisible(visible: boolean) {
        dropOffGroup.visible = visible;
      },
      setRescueHighlight(visible: boolean) {
        rescueRing.visible = visible;
      },
      triggerGateBang() {
        bangTimer = 0.36;
      },
    };

    const update = (dt: number, elapsed: number) => {
      const targetAngle = gateOpen ? -Math.PI * 0.62 : 0;
      currentGateAngle = THREE.MathUtils.lerp(
        currentGateAngle,
        targetAngle,
        1 - Math.exp(-8.5 * dt),
      );
      let rattle = 0;
      if (bangTimer > 0) {
        bangTimer = Math.max(0, bangTimer - dt);
        rattle = Math.sin(elapsed * 58.0) * 0.085 * (bangTimer / 0.36);
      }
      gatePivot.rotation.y = currentGateAngle + rattle;

      if (padlockGroup.visible) {
        padlockGroup.rotation.z = Math.sin(elapsed * 2.5) * 0.05 + rattle * 3.0;
      }
      if (dropOffGroup.visible) {
        const p = 1 + Math.sin(elapsed * 5.2) * 0.09;
        dropRing.scale.setScalar(p);
        dropDiamond.position.y = 2.45 + Math.sin(elapsed * 3.6) * 0.18;
        dropDiamond.rotation.y = elapsed * 2.6;
      }
      if (rescueRing.visible) {
        rescueRing.scale.setScalar(1 + Math.sin(elapsed * 4.5) * 0.08);
      }
    };

    return { handle, update };
  }

  private buildWarmSkyDome(root: THREE.Group): void {
    const skyGeo = new THREE.SphereGeometry(98, 18, 12);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const lowColor = new THREE.Color(0xffd79e);
    const midColor = new THREE.Color(0xf2a57c);
    const topColor = new THREE.Color(0x6d5c8c);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, (y + 10) / 96));
      if (t < 0.38) {
        c.lerpColors(lowColor, midColor, t / 0.38);
      } else {
        c.lerpColors(midColor, topColor, (t - 0.38) / 0.62);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(skyGeo, skyMat);
    dome.renderOrder = -10;
    root.add(dome);
  }

  private buildFloors(config: MapConfig, root: THREE.Group): void {
    const indoorSouthZ = 10.6;
    const indoorW = config.bounds.maxX - config.bounds.minX + 1.2;
    const indoorD = indoorSouthZ - config.bounds.minZ + 0.8;
    const indoorCenterZ = (config.bounds.minZ - 0.4 + indoorSouthZ) * 0.5;

    // 1. Lush surrounding neighborhood garden grass
    const grassTex = getStylizedGrassTexture().clone();
    grassTex.repeat.set(24, 24);
    grassTex.needsUpdate = true;
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({
        map: grassTex,
        color: 0xd8e4c2,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = -0.07;
    lawn.receiveShadow = false;
    root.add(lawn);

    // 2. Indoor 3-Wing Venue Floor (Aula Utama + Kitchen + VIP)
    const tileTex = getCourtyardTileTexture().clone();
    tileTex.repeat.set(22, 13);
    tileTex.needsUpdate = true;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(indoorW, 0.14, indoorD),
      new THREE.MeshStandardMaterial({
        map: tileTex,
        color: 0xfff3df,
        roughness: 0.62,
        metalness: 0.04,
      }),
    );
    floor.position.set(0, -0.07, indoorCenterZ);
    floor.receiveShadow = true;
    root.add(floor);

    // 3. Central Crimson Red Carpet Aisle from Gapura Janur to Pelaminan + Woven Gold Runner Trim
    const carpetTex = getRedCarpetTexture().clone();
    carpetTex.repeat.set(1, 9);
    carpetTex.needsUpdate = true;
    const aisle = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 27.6),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.82, metalness: 0.04 }),
    );
    aisle.rotation.x = -Math.PI / 2;
    aisle.position.set(0, 0.009, -0.9);
    aisle.receiveShadow = true;
    root.add(aisle);

    // 4. Batch Outdoor Parkiran Paving, Parking Lines, VIP Rug, Kitchen Floor, Carpet Gold Trim & Garden Stepping Stones into 1 DC!
    const matsRaw = new THREE.Group();

    // Decorative woven gold-and-maroon carpet runner trim framing both edges of the Red Carpet!
    const runnerGoldMat = new THREE.MeshStandardMaterial({
      color: 0xe3b149,
      roughness: 0.36,
      metalness: 0.45,
    });
    const runnerBorderMat = new THREE.MeshStandardMaterial({ color: 0x5c111e, roughness: 0.82 });
    for (const side of [-1, 1]) {
      const outerEdge = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 27.7), runnerBorderMat);
      outerEdge.rotation.x = -Math.PI / 2;
      outerEdge.position.set(side * 1.78, 0.011, -0.9);
      matsRaw.add(outerEdge);

      const goldPiping = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 27.65), runnerGoldMat);
      goldPiping.rotation.x = -Math.PI / 2;
      goldPiping.position.set(side * 1.66, 0.013, -0.9);
      matsRaw.add(goldPiping);
    }

    // Outdoor Zone 1 paved parking courtyard
    const parkiranSlab = new THREE.Mesh(
      new THREE.BoxGeometry(42.0, 0.12, 13.4),
      new THREE.MeshStandardMaterial({ color: 0xbdaea0, roughness: 0.88, metalness: 0.02 }),
    );
    parkiranSlab.position.set(0, -0.062, 17.3);
    matsRaw.add(parkiranSlab);

    // Warm cream stone promenade leading straight from player spawn to Gapura Janur
    const promenade = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 13.6),
      new THREE.MeshStandardMaterial({ color: 0xebd8bb, roughness: 0.76 }),
    );
    promenade.rotation.x = -Math.PI / 2;
    promenade.position.set(0, 0.004, 17.3);
    matsRaw.add(promenade);

    // White parking lane stripes flanking the motorbikes
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.7 });
    for (const sx of [-13.0, 12.6]) {
      const laneLine = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 0.16), stripeMat);
      laneLine.rotation.x = -Math.PI / 2;
      laneLine.position.set(sx, 0.006, 19.6);
      matsRaw.add(laneLine);
    }

    // Lush side-garden stepping path leading into the Secret Side Garden Gap (x: -9.4, z: 10.5)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9c6a5, roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.04, 8), stoneMat);
      step.position.set(-9.4 + (i % 2 === 0 ? -0.18 : 0.18), 0.01, 13.4 - i * 1.15);
      matsRaw.add(step);
    }

    // Zone 4 VIP Lounge luxurious crimson-and-gold carpet
    const vipZone = config.zones.find((z) => z.kind === 'vip_zuppa');
    if (vipZone) {
      const vw = vipZone.bounds.maxX - vipZone.bounds.minX - 0.8;
      const vd = vipZone.bounds.maxZ - vipZone.bounds.minZ - 0.8;
      const vx = (vipZone.bounds.minX + vipZone.bounds.maxX) * 0.5;
      const vz = (vipZone.bounds.minZ + vipZone.bounds.maxZ) * 0.5;

      const vipBorder = new THREE.Mesh(
        new THREE.PlaneGeometry(vw + 0.36, vd + 0.36),
        new THREE.MeshStandardMaterial({ color: 0xe0b04b, roughness: 0.38, metalness: 0.2 }),
      );
      vipBorder.rotation.x = -Math.PI / 2;
      vipBorder.position.set(vx, 0.006, vz);
      matsRaw.add(vipBorder);

      const vipRug = new THREE.Mesh(
        new THREE.PlaneGeometry(vw, vd),
        new THREE.MeshStandardMaterial({ color: 0x8b1e2c, roughness: 0.84, metalness: 0.04 }),
      );
      vipRug.rotation.x = -Math.PI / 2;
      vipRug.position.set(vx, 0.01, vz);
      matsRaw.add(vipRug);
    }

    // Zone 3 Dapur Katering industrial cool-grey floor mat
    const kitchenZone = config.zones.find((z) => z.kind === 'kitchen_back');
    if (kitchenZone) {
      const kw = kitchenZone.bounds.maxX - kitchenZone.bounds.minX - 0.6;
      const kd = kitchenZone.bounds.maxZ - kitchenZone.bounds.minZ - 0.6;
      const kx = (kitchenZone.bounds.minX + kitchenZone.bounds.maxX) * 0.5;
      const kz = (kitchenZone.bounds.minZ + kitchenZone.bounds.maxZ) * 0.5;

      const kitchenMat = new THREE.Mesh(
        new THREE.PlaneGeometry(kw, kd),
        new THREE.MeshStandardMaterial({ color: 0xd4dcd5, roughness: 0.72, metalness: 0.05 }),
      );
      kitchenMat.rotation.x = -Math.PI / 2;
      kitchenMat.position.set(kx, 0.007, kz);
      matsRaw.add(kitchenMat);
    }

    const batchedMats = batchStaticGroup(matsRaw, { castShadow: false, receiveShadow: true });
    root.add(batchedMats);
  }

  /**
   * Encloses the 3 indoor wings (North, West, East) with tall warm cream-and-gold walls,
   * while framing Zone 1 Outdoor Parkiran with cozy garden courtyard fences!
   */
  private buildPerimeterWalls(config: MapConfig, parent: THREE.Group): void {
    const { minX, maxX, minZ, maxZ } = config.bounds;
    const indoorSouthZ = 10.5;

    const creamWallMat = new THREE.MeshStandardMaterial({ color: 0xf7ebd6, roughness: 0.62 });
    const wainscotMat = new THREE.MeshStandardMaterial({ color: 0x7c5032, roughness: 0.68 });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xdca944,
      roughness: 0.28,
      metalness: 0.68,
    });
    const sageInsetMat = new THREE.MeshStandardMaterial({ color: 0xc2d1bd, roughness: 0.65 });
    const fenceWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5b38, roughness: 0.72 });

    const wallH = 2.85;
    const wallT = 0.28;

    const addWallRun = (
      x: number,
      z: number,
      length: number,
      rotY: number,
      panelCount: number,
    ) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(length, wallH, wallT), creamWallMat);
      slab.position.y = wallH * 0.5;
      g.add(slab);

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(length + 0.08, 0.36, wallT + 0.08),
        wainscotMat,
      );
      base.position.y = 0.18;
      g.add(base);

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(length + 0.1, 0.15, wallT + 0.12),
        goldTrimMat,
      );
      topRail.position.y = wallH + 0.05;
      g.add(topRail);

      const segW = length / panelCount;
      for (let i = 0; i < panelCount; i++) {
        const px = -length * 0.5 + segW * (i + 0.5);
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(segW * 0.74, 1.38, wallT + 0.04),
          goldTrimMat,
        );
        frame.position.set(px, 1.82, 0);
        g.add(frame);

        const inset = new THREE.Mesh(
          new THREE.BoxGeometry(segW * 0.66, 1.24, wallT + 0.06),
          sageInsetMat,
        );
        inset.position.set(px, 1.82, 0);
        g.add(inset);
      }

      parent.add(g);
    };

    const fullW = maxX - minX + 1.0;
    const indoorD = indoorSouthZ - minZ + 0.6;
    const indoorCenterZ = (minZ + indoorSouthZ) * 0.5;

    // Tall enclosed indoor walls (North, West indoor, East indoor)
    addWallRun(0, minZ - 0.3, fullW, 0, 12);
    addWallRun(minX - 0.3, indoorCenterZ, indoorD, Math.PI / 2, 7);
    addWallRun(maxX + 0.3, indoorCenterZ, indoorD, -Math.PI / 2, 7);

    // Outdoor Zone 1 low wooden garden courtyard fences on West, East, and South edges
    const outdoorD = maxZ - indoorSouthZ;
    const outdoorCenterZ = (indoorSouthZ + maxZ) * 0.5;

    const addGardenFence = (x: number, z: number, len: number, rotY: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;

      const lowWall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.24), creamWallMat);
      lowWall.position.y = 0.425;
      g.add(lowWall);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.14, 0.3), fenceWoodMat);
      rail.position.y = 0.92;
      g.add(rail);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.14), fenceWoodMat);
      topBar.position.y = 1.45;
      g.add(topBar);

      parent.add(g);
    };

    addGardenFence(minX - 0.2, outdoorCenterZ, outdoorD, Math.PI / 2);
    addGardenFence(maxX + 0.2, outdoorCenterZ, outdoorD, -Math.PI / 2);
    // South road border fence with open driveway gap in center
    addGardenFence(-16.2, maxZ + 0.2, 21.6, Math.PI);
    addGardenFence(16.2, maxZ + 0.2, 21.6, Math.PI);
  }

  /**
   * Builds real decorative dividing walls separating Zone 1/2/3/4 with wide doorways!
   */
  private buildInteriorWalls(
    config: MapConfig,
    collision: CollisionSystem,
    parent: THREE.Group,
  ): void {
    const walls = config.furniture?.interiorWalls;
    if (!walls || walls.length === 0) return;

    const hallCreamMat = new THREE.MeshStandardMaterial({ color: 0xf8eedc, roughness: 0.6 });
    const kitchenMat = new THREE.MeshStandardMaterial({
      map: getKitchenBacksplashTexture(),
      roughness: 0.34,
      metalness: 0.08,
    });
    const vipMaroonMat = new THREE.MeshStandardMaterial({ color: 0x7c1f2c, roughness: 0.65 });
    const wainscotMat = new THREE.MeshStandardMaterial({ color: 0x74472a, roughness: 0.66 });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xdca944,
      roughness: 0.28,
      metalness: 0.68,
    });

    for (const w of walls) {
      const g = new THREE.Group();
      g.position.set(w.x, 0, w.z);

      const mat =
        w.style === 'kitchen_tile'
          ? kitchenMat
          : w.style === 'vip_gold'
            ? vipMaroonMat
            : hallCreamMat;

      const body = new THREE.Mesh(
        new RoundedBoxGeometry(w.width, w.height, w.depth, 2, 0.04),
        mat,
      );
      body.position.y = w.height * 0.5;
      g.add(body);

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(w.width + 0.08, 0.32, w.depth + 0.08),
        wainscotMat,
      );
      base.position.y = 0.16;
      g.add(base);

      const topGold = new THREE.Mesh(
        new THREE.BoxGeometry(w.width + 0.1, 0.14, w.depth + 0.1),
        goldTrimMat,
      );
      topGold.position.y = w.height + 0.04;
      g.add(topGold);

      parent.add(g);

      collision.addCenteredBox(
        w.id,
        w.x,
        w.z,
        w.width * 0.5 + 0.04,
        w.depth * 0.5 + 0.04,
        'wall',
      );
    }

    // Overhead decorative doorway lintel headers (non-colliding!) framing the 4 main doorways
    const lintels: Array<{ x: number; z: number; w: number; d: number; color: number }> = [
      // South Main Entrance header
      { x: 0, z: 10.5, w: 6.0, d: 0.42, color: 0xdca944 },
      // Side Garden Gap trellis arch header
      { x: -9.4, z: 10.5, w: 3.1, d: 0.36, color: 0x5c944c },
      // Kitchen South & North Doorway headers
      { x: -13.0, z: 5.8, w: 0.42, d: 3.5, color: 0x5a8ca6 },
      { x: -13.0, z: -11.4, w: 0.42, d: 3.5, color: 0x5a8ca6 },
      // VIP Lounge Gated Doorway grand gold header
      { x: 13.0, z: -3.6, w: 0.48, d: 4.0, color: 0xe6b547 },
    ];

    for (const l of lintels) {
      const m = new THREE.Mesh(
        new RoundedBoxGeometry(l.w, 0.42, l.d, 2, 0.06),
        new THREE.MeshStandardMaterial({ color: l.color, roughness: 0.35, metalness: 0.35 }),
      );
      m.position.set(l.x, 2.75, l.z);
      parent.add(m);
    }
  }

  /**
   * Builds the Panggung Organ Tunggal corner, WO Steel Lockers, and Golden VIP Zuppa Pedestal!
   */
  private buildSpecialZoneLandmarks(
    config: MapConfig,
    collision: CollisionSystem,
    parent: THREE.Group,
  ): void {
    const f = config.furniture;
    if (!f) return;

    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.28, metalness: 0.7 });
    const darkSpeakerMat = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.62 });
    const wooferMat = new THREE.MeshStandardMaterial({ color: 0x454c59, roughness: 0.45 });
    const maroonMat = new THREE.MeshStandardMaterial({ color: 0x871d2c, roughness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4226, roughness: 0.62 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.48 });

    // 1. Panggung Organ Tunggal / Sound System Corner in Zone 2
    if (f.organStage) {
      const os = f.organStage;
      const g = new THREE.Group();
      g.position.set(os.x, 0, os.z);
      g.rotation.y = os.rotationY;

      // Raised stage platform
      const deck = new THREE.Mesh(new RoundedBoxGeometry(3.4, 0.36, 2.3, 2, 0.05), maroonMat);
      deck.position.y = 0.18;
      g.add(deck);

      const trim = new THREE.Mesh(new RoundedBoxGeometry(3.48, 0.08, 2.38, 2, 0.03), goldMat);
      trim.position.y = 0.35;
      g.add(trim);

      // Electronic Organ Keyboard on stand
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 0.38), darkSpeakerMat);
      stand.position.set(0, 0.76, 0.35);
      g.add(stand);

      const keysBody = new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.14, 0.46, 2, 0.03), darkSpeakerMat);
      keysBody.position.set(0, 1.2, 0.35);
      g.add(keysBody);

      const whiteKeys = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.04, 0.18), whiteMat);
      whiteKeys.position.set(0, 1.28, 0.48);
      g.add(whiteKeys);

      // Dual towering Sound System Speaker Stacks flanking the keyboard!
      for (const sx of [-1.25, 1.25]) {
        const spk = new THREE.Mesh(new RoundedBoxGeometry(0.66, 1.48, 0.56, 2, 0.05), darkSpeakerMat);
        spk.position.set(sx, 1.1, -0.32);
        g.add(spk);

        const woofer1 = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), wooferMat);
        woofer1.rotation.x = Math.PI / 2;
        woofer1.position.set(sx, 0.82, -0.03);
        g.add(woofer1);

        const woofer2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), goldMat);
        woofer2.rotation.x = Math.PI / 2;
        woofer2.position.set(sx, 1.42, -0.03);
        g.add(woofer2);
      }

      parent.add(g);
      collision.addCenteredBox('organ_stage_col', os.x, os.z, 1.75, 1.55, 'stage');
    }

    // 2. WO Staff Lockers in Zone 3 NW corner
    if (f.woLockers && f.woLockers.length > 0) {
      const lockerMat = new THREE.MeshStandardMaterial({ color: 0x4b6275, roughness: 0.42, metalness: 0.45 });
      const lockerTrim = new THREE.MeshStandardMaterial({ color: 0x2f3f4d, roughness: 0.5 });

      f.woLockers.forEach((lk, idx) => {
        const g = new THREE.Group();
        g.position.set(lk.x, 0, lk.z);
        g.rotation.y = lk.rotationY;

        const cab = new THREE.Mesh(new RoundedBoxGeometry(1.22, 2.15, 0.68, 2, 0.04), lockerMat);
        cab.position.y = 1.075;
        g.add(cab);

        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 0.04), lockerTrim);
        vent.position.set(0, 1.78, 0.34);
        g.add(vent);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), goldMat);
        handle.position.set(0.38, 1.15, 0.36);
        g.add(handle);

        parent.add(g);
        collision.addCenteredBox(`wo_locker_${idx}`, lk.x, lk.z, 0.68, 0.42, 'locker');
      });
    }

    // 3. Golden VIP Pedestal + Prestigious VIP Lounge Furnishings in Zone 4
    if (f.vipPedestal) {
      const vp = f.vipPedestal;
      const g = new THREE.Group();
      g.position.set(vp.x, 0, vp.z);

      // Ornate tiered crimson & gold plinth
      const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.24, 0.22, 16), maroonMat);
      plinthBase.position.y = 0.11;
      g.add(plinthBase);

      const plinthTrim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 8, 20), goldMat);
      plinthTrim.rotation.x = Math.PI / 2;
      plinthTrim.position.y = 0.22;
      g.add(plinthTrim);

      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.7, 0.72, 16), whiteMat);
      column.position.y = 0.6;
      g.add(column);

      const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.035, 8, 18), goldMat);
      midRing.rotation.x = Math.PI / 2;
      midRing.position.y = 0.58;
      g.add(midRing);

      const capGold = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.68, 0.13, 16), goldMat);
      capGold.position.y = 0.96;
      g.add(capGold);

      const velvetPad = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.05, 16), maroonMat);
      velvetPad.position.y = 1.025;
      g.add(velvetPad);

      parent.add(g);
      collision.addCenteredBox('vip_zuppa_pedestal', vp.x, vp.z, 1.05, 1.05, 'table');

      // 3b. Decorative Golden Flower Pedestals ringing the VIP Lounge corners!
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b8f42, roughness: 0.54 });
      const roseMat = new THREE.MeshStandardMaterial({ color: 0xf4a698, roughness: 0.45 });
      const roseCreamMat = new THREE.MeshStandardMaterial({ color: 0xfff3d8, roughness: 0.44 });
      const flowerPedestals: Array<[number, number]> = [
        [14.6, -17.8],
        [25.3, -17.8],
        [25.3, -1.2],
        [14.6, 8.8],
      ];
      flowerPedestals.forEach(([fx, fz], idx) => {
        const fg = new THREE.Group();
        fg.position.set(fx, 0, fz);

        const base = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.14, 0.76, 2, 0.03), goldMat);
        base.position.y = 0.07;
        fg.add(base);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.08, 12), whiteMat);
        shaft.position.y = 0.68;
        fg.add(shaft);

        const topCap = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.1, 0.7, 2, 0.02), goldMat);
        topCap.position.y = 1.26;
        fg.add(topCap);

        const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.42, 12), goldMat);
        urn.position.y = 1.52;
        fg.add(urn);

        const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), leafMat);
        foliage.scale.set(1.1, 0.78, 1.1);
        foliage.position.y = 1.82;
        fg.add(foliage);

        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI * 2) / 6;
          const bloom = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            k % 2 === 0 ? roseMat : roseCreamMat,
          );
          bloom.position.set(Math.cos(a) * 0.26, 1.88 + (k % 2) * 0.08, Math.sin(a) * 0.26);
          fg.add(bloom);
        }
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), roseCreamMat);
        crown.position.y = 2.1;
        fg.add(crown);

        parent.add(fg);
        collision.addCenteredBox(`vip_flower_ped_${idx}`, fx, fz, 0.46, 0.46, 'decor');
      });

      // 3c. Plush VIP Velvet Sofa & Marble-Gold Lounge Table Set (South VIP Lounge Nook!)
      const velvetSofaMat = new THREE.MeshStandardMaterial({ color: 0x7b1628, roughness: 0.74 });
      const velvetCushionMat = new THREE.MeshStandardMaterial({ color: 0x992035, roughness: 0.72 });
      const marbleTopMat = new THREE.MeshStandardMaterial({ color: 0xfaf5eb, roughness: 0.25, metalness: 0.08 });

      const buildVipSofa = (x: number, z: number, rotY: number, width: number, id: string) => {
        const sg = new THREE.Group();
        sg.position.set(x, 0, z);
        sg.rotation.y = rotY;

        // Gold legs frame
        const baseFrame = new THREE.Mesh(new RoundedBoxGeometry(width, 0.12, 0.86, 2, 0.02), goldMat);
        baseFrame.position.y = 0.14;
        sg.add(baseFrame);

        // Plush seat & backrest
        const seat = new THREE.Mesh(new RoundedBoxGeometry(width - 0.14, 0.24, 0.78, 3, 0.06), velvetCushionMat);
        seat.position.set(0, 0.32, 0.03);
        sg.add(seat);

        const back = new THREE.Mesh(new RoundedBoxGeometry(width, 0.62, 0.24, 3, 0.07), velvetSofaMat);
        back.position.set(0, 0.68, -0.32);
        sg.add(back);

        // Gold crest accent along top of backrest
        const crest = new THREE.Mesh(new RoundedBoxGeometry(width * 0.72, 0.07, 0.08, 2, 0.02), goldMat);
        crest.position.set(0, 1.0, -0.32);
        sg.add(crest);

        // Rolled side armrests
        for (const side of [-1, 1]) {
          const arm = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.44, 0.82, 3, 0.06), velvetSofaMat);
          arm.position.set(side * (width * 0.5 - 0.1), 0.46, 0);
          sg.add(arm);
        }

        parent.add(sg);
        const halfW = Math.abs(Math.cos(rotY)) * (width * 0.5) + Math.abs(Math.sin(rotY)) * 0.48;
        const halfD = Math.abs(Math.sin(rotY)) * (width * 0.5) + Math.abs(Math.cos(rotY)) * 0.48;
        collision.addCenteredBox(id, x, z, halfW + 0.06, halfD + 0.06, 'sofa');
      };

      // Main 3-seater VIP Sofa facing North along South VIP wall
      buildVipSofa(22.2, 9.0, Math.PI, 2.75, 'vip_sofa_south');
      // Companion VIP Loveseat facing West along East VIP wall
      buildVipSofa(25.5, 5.2, -Math.PI / 2, 2.1, 'vip_sofa_east');

      // Low Marble & Gold VIP Lounge Coffee Table in front of the South VIP Sofa
      const coffeeTable = new THREE.Group();
      coffeeTable.position.set(22.2, 0, 7.25);
      const ctBase = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.08, 0.72, 2, 0.02), goldMat);
      ctBase.position.y = 0.06;
      coffeeTable.add(ctBase);
      for (const lx of [-0.58, 0.58]) {
        for (const lz of [-0.26, 0.26]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), goldMat);
          leg.position.set(lx, 0.26, lz);
          coffeeTable.add(leg);
        }
      }
      const ctTop = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.07, 0.82, 3, 0.025), marbleTopMat);
      ctTop.position.y = 0.48;
      coffeeTable.add(ctTop);
      const ctRim = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.03, 0.86, 2, 0.01), goldMat);
      ctRim.position.y = 0.455;
      coffeeTable.add(ctRim);
      // Decorative gold fruit/floral centerpiece bowl on coffee table
      const ctBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.11, 0.12, 12), goldMat);
      ctBowl.position.y = 0.57;
      coffeeTable.add(ctBowl);
      parent.add(coffeeTable);
      collision.addCenteredBox('vip_coffee_table', 22.2, 7.25, 0.84, 0.48, 'table');

      // 3d. TWO Round Draped VIP Banquet Tables w/ Cream Tablecloths, Golden Centerpieces & 4 Chairs each!
      const creamClothMat = new THREE.MeshStandardMaterial({ color: 0xfbf3e4, roughness: 0.68 });
      const lanternGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfff0b3,
        emissive: 0xffb83d,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      });

      const vipBanquetCoords: Array<[number, number]> = [
        [17.2, -11.4],
        [16.6, -0.8],
      ];
      vipBanquetCoords.forEach(([bx, bz], idx) => {
        const bg = new THREE.Group();
        bg.position.set(bx, 0, bz);

        // Draped round cream tablecloth skirt
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.78, 18), creamClothMat);
        skirt.position.y = 0.39;
        bg.add(skirt);

        const topGoldRim = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.035, 8, 22), goldMat);
        topGoldRim.rotation.x = Math.PI / 2;
        topGoldRim.position.y = 0.79;
        bg.add(topGoldRim);

        // Ornate Golden Floral Centerpiece Vase
        const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 0.34, 12), goldMat);
        vase.position.y = 0.96;
        bg.add(vase);

        const bouquet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), leafMat);
        bouquet.scale.set(1.1, 0.75, 1.1);
        bouquet.position.y = 1.22;
        bg.add(bouquet);

        for (let fIdx = 0; fIdx < 4; fIdx++) {
          const fa = (fIdx * Math.PI) / 2;
          const rose = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 7, 6),
            fIdx % 2 === 0 ? roseMat : roseCreamMat,
          );
          rose.position.set(Math.cos(fa) * 0.17, 1.28, Math.sin(fa) * 0.17);
          bg.add(rose);
        }

        // 4 Banquet Chairs neatly tucked around each round table
        for (let c = 0; c < 4; c++) {
          const ca = (c * Math.PI) / 2 + Math.PI / 4;
          const cg = new THREE.Group();
          cg.position.set(Math.cos(ca) * 1.18, 0, Math.sin(ca) * 1.18);
          cg.rotation.y = Math.atan2(-Math.cos(ca), -Math.sin(ca));
          const seat = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.42, 0.46, 2, 0.05), creamClothMat);
          seat.position.y = 0.21;
          const back = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.5, 0.1, 2, 0.04), creamClothMat);
          back.position.set(0, 0.62, -0.19);
          const sash = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.11, 0.12, 2, 0.02), goldMat);
          sash.position.set(0, 0.6, -0.19);
          cg.add(seat, back, sash);
          bg.add(cg);
        }

        parent.add(bg);
        collision.addCenteredBox(`vip_banquet_${idx}`, bx, bz, 1.28, 1.28, 'table');
      });

      // 3e. Decorative Standing Golden Lanterns framing the VIP Runway toward Zuppa Emas!
      const vipLanternCoords: Array<[number, number]> = [
        [18.8, -6.4],
        [24.4, -6.4],
        [19.2, -9.8],
        [24.4, -9.8],
      ];
      vipLanternCoords.forEach(([lx, lz], idx) => {
        const lg = new THREE.Group();
        lg.position.set(lx, 0, lz);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.12, 10), goldMat);
        base.position.y = 0.06;
        lg.add(base);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.48, 8), goldMat);
        pole.position.y = 0.84;
        lg.add(pole);

        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.38, 8), lanternGlowMat);
        glass.position.y = 1.74;
        lg.add(glass);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 8), goldMat);
        cap.position.y = 2.02;
        lg.add(cap);

        parent.add(lg);
        collision.addCenteredBox(`vip_lantern_${idx}`, lx, lz, 0.32, 0.32, 'decor');
      });
    }

    // 4. Richer Zone 3 Kitchen Backroom Props: Stainless Steel Wall Shelves, Catering Pots, Cooking Pans, Spice Racks & Pendant Shades!
    const steelShelfMat = new THREE.MeshStandardMaterial({
      color: 0xcfd6dc,
      roughness: 0.28,
      metalness: 0.72,
    });
    const potCopperMat = new THREE.MeshStandardMaterial({
      color: 0xc67844,
      roughness: 0.32,
      metalness: 0.65,
    });
    const warmShadeMat = new THREE.MeshStandardMaterial({
      color: 0x3b444f,
      roughness: 0.45,
      metalness: 0.35,
    });

    // Two wall-mounted stainless steel shelves above West kitchen counter (x = -26.2)
    for (const sy of [1.55, 2.05]) {
      const shelf = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.05, 4.4, 2, 0.015), steelShelfMat);
      shelf.position.set(-26.35, sy, -4.5);
      parent.add(shelf);
    }
    // Stacked gleaming stainless & copper catering stockpots on the shelves!
    for (let i = 0; i < 4; i++) {
      const pz = -6.1 + i * 1.05;
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.2, 0.34, 12),
        i % 2 === 0 ? steelShelfMat : potCopperMat,
      );
      pot.position.set(-26.3, 1.75, pz);
      parent.add(pot);
    }

    // Colorful Indonesian Spice Jars & Condiment Bottles lined up on upper back-wall spice shelf!
    const spiceColors = [0xd94b34, 0xe8b434, 0x4ca652, 0x8c3b20, 0xf2e4c4, 0xc76d2e];
    for (let i = 0; i < 8; i++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.08, 0.22, 8),
        new THREE.MeshStandardMaterial({
          color: spiceColors[i % spiceColors.length],
          roughness: 0.38,
        }),
      );
      jar.position.set(-26.3, 2.2, -6.2 + i * 0.48);
      parent.add(jar);
    }

    // Steaming Cooking Pots & Frying Pans resting atop the Stainless Kitchen Prep Counters!
    const counterPots: Array<[number, number, boolean]> = [
      [-24.2, -3.2, false],
      [-24.2, -5.8, true],
      [-19.5, -2.0, false],
    ];
    for (const [cx, cz, isCopper] of counterPots) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.26, 0.28, 12),
        isCopper ? potCopperMat : steelShelfMat,
      );
      pot.position.set(cx, 0.99, cz);
      parent.add(pot);

      const soupTop = new THREE.Mesh(
        new THREE.CircleGeometry(0.25, 10),
        new THREE.MeshStandardMaterial({ color: isCopper ? 0xb55522 : 0xdca03a, roughness: 0.35 }),
      );
      soupTop.rotation.x = -Math.PI / 2;
      soupTop.position.set(cx, 1.135, cz);
      parent.add(soupTop);
    }
    // Cast-iron frying pan next to the center prep pot
    const pan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.19, 0.06, 12),
      warmShadeMat,
    );
    pan.position.set(-19.5, 0.89, -1.1);
    parent.add(pan);
    const panHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.32), warmShadeMat);
    panHandle.position.set(-19.5, 0.9, -0.78);
    parent.add(panHandle);

    // Hanging industrial kitchen pendant lamp shades over the stainless counters!
    for (const [lx, lz] of [
      [-24.4, -4.5],
      [-19.5, -2.0],
      [-23.2, -15.6],
    ]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6), warmShadeMat);
      rod.position.set(lx, 5.2, lz);
      parent.add(rod);

      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 12), warmShadeMat);
      shade.position.set(lx, 4.0, lz);
      parent.add(shade);
    }

    void woodMat;
  }

  /**
   * Builds the 4 usable Hiding Spots (2 Portable Toilet / Ruang Ganti booths, 2 giant floral screens).
   */
  private buildHidingSpots(
    config: MapConfig,
    collision: CollisionSystem,
    parent: THREE.Group,
  ): void {
    const spots = config.hidingSpots;
    if (!spots || spots.length === 0) return;

    const tealMat = new THREE.MeshStandardMaterial({ color: 0x3b8fa3, roughness: 0.48 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfaf0dc, roughness: 0.56 });
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0x9b2738, roughness: 0.78 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdca944, roughness: 0.3, metalness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x73492b, roughness: 0.66 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b8744, roughness: 0.75 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf7a899, roughness: 0.65 });

    for (const spot of spots) {
      const g = new THREE.Group();
      g.position.set(spot.position.x, 0, spot.position.z);
      g.rotation.y = spot.rotationY;

      if (spot.kind === 'toilet_booth') {
        // Stylized Portable Toilet Booth (openable front slats visual)
        const back = new THREE.Mesh(new RoundedBoxGeometry(1.36, 2.35, 0.16, 2, 0.03), tealMat);
        back.position.set(0, 1.175, -0.58);
        g.add(back);

        for (const sx of [-0.62, 0.62]) {
          const side = new THREE.Mesh(new RoundedBoxGeometry(0.14, 2.35, 1.24, 2, 0.03), tealMat);
          side.position.set(sx, 1.175, 0);
          g.add(side);
        }

        const roof = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.18, 1.38, 2, 0.04), creamMat);
        roof.position.set(0, 2.4, 0);
        g.add(roof);

        // Louvered front door slats
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.15, 0.08), creamMat);
        doorFrame.position.set(0, 1.1, 0.58);
        g.add(doorFrame);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.12), goldMat);
        handle.position.set(0.38, 1.05, 0.64);
        g.add(handle);
      } else if (spot.kind === 'curtain_booth') {
        // Ruang Ganti Draped Curtain Booth
        for (const px of [-0.66, 0.66]) {
          for (const pz of [-0.56, 0.56]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.35, 8), goldMat);
            pole.position.set(px, 1.175, pz);
            g.add(pole);
          }
        }
        const topRail = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.12, 1.26, 2, 0.03), goldMat);
        topRail.position.set(0, 2.35, 0);
        g.add(topRail);

        const backCurtain = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.18, 0.1), curtainMat);
        backCurtain.position.set(0, 1.14, -0.54);
        g.add(backCurtain);

        for (const sx of [-0.62, 0.62]) {
          const sideCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.18, 1.12), curtainMat);
          sideCurtain.position.set(sx, 1.14, 0);
          g.add(sideCurtain);
        }

        // Front split peek-through curtains
        for (const fx of [-0.34, 0.34]) {
          const drape = new THREE.Mesh(new THREE.BoxGeometry(0.54, 2.14, 0.09), curtainMat);
          drape.position.set(fx, 1.12, 0.54);
          g.add(drape);
        }
      } else {
        // Giant Decorative Tri-Fold Floral Partition Screen!
        const centerPanel = new THREE.Mesh(new RoundedBoxGeometry(1.45, 2.3, 0.16, 2, 0.04), woodMat);
        centerPanel.position.set(0, 1.15, 0.45);
        g.add(centerPanel);

        for (const dir of [-1, 1]) {
          const wing = new THREE.Mesh(new RoundedBoxGeometry(1.05, 2.25, 0.14, 2, 0.04), woodMat);
          wing.position.set(dir * 0.96, 1.125, 0.1);
          wing.rotation.y = dir * 0.72;
          g.add(wing);
        }

        // Lush foliage puffs & pastel blossoms across the screen
        const leafPts: Array<[number, number, number]> = [
          [-0.55, 1.9, 0.56],
          [0, 2.1, 0.56],
          [0.55, 1.9, 0.56],
          [-0.4, 1.2, 0.55],
          [0.4, 1.3, 0.55],
          [-0.95, 1.65, 0.25],
          [0.95, 1.65, 0.25],
        ];
        for (const [lx, ly, lz] of leafPts) {
          const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), leafMat);
          bush.position.set(lx, ly, lz);
          g.add(bush);

          const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), flowerMat);
          bloom.position.set(lx + 0.08, ly + 0.06, lz + 0.22);
          g.add(bloom);
        }
      }

      parent.add(g);
      // Compact collider so NPCs steer around the hiding booth cleanly
      collision.addCenteredBox(
        `hide_col_${spot.id}`,
        spot.position.x,
        spot.position.z,
        0.58,
        0.58,
        'hiding_spot',
      );
    }
  }

  /**
   * Builds Panel Listrik (Fuse Box), Papan Foto Pre-Wed, Welcome Sign, and Secret VIP Invite Clue!
   */
  private buildWorldInteractables(
    config: MapConfig,
    collision: CollisionSystem,
    parent: THREE.Group,
  ): void {
    const items = config.interactables;
    if (!items || items.length === 0) return;

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.42, metalness: 0.55 });
    const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xffc83b, roughness: 0.45 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4226, roughness: 0.62 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.28, metalness: 0.7 });
    const maroonMat = new THREE.MeshStandardMaterial({ color: 0x6d1824, roughness: 0.6 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.55 });

    for (const item of items) {
      const g = new THREE.Group();
      g.position.set(item.position.x, 0, item.position.z);
      g.rotation.y = item.rotationY;

      if (item.kind === 'fuse_box') {
        // Clearly-lit Red Industrial Panel Listrik (Fuse Box) with warning placard!
        const redCabinetMat = new THREE.MeshStandardMaterial({
          color: 0xb82622,
          roughness: 0.36,
          metalness: 0.32,
        });
        const box = new THREE.Mesh(new RoundedBoxGeometry(0.82, 1.02, 0.3, 2, 0.03), redCabinetMat);
        box.position.set(0, 1.44, 0);
        g.add(box);

        const trim = new THREE.Mesh(new RoundedBoxGeometry(0.86, 1.06, 0.14, 2, 0.03), steelMat);
        trim.position.set(0, 1.44, -0.09);
        g.add(trim);

        const signMat = new THREE.MeshBasicMaterial({ map: getFuseSignTexture() });
        const placard = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.3), signMat);
        placard.position.set(0, 1.72, 0.16);
        g.add(placard);

        const lever = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.16), hazardYellowMat);
        lever.position.set(0.18, 1.3, 0.18);
        g.add(lever);

        const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 8), steelMat);
        conduit.position.set(0, 0.7, -0.06);
        g.add(conduit);
      } else if (item.kind === 'clue_prewed' || item.kind === 'welcome_sign') {
        // Ornate Wedding Easel Sign (Pre-Wed Photo Board or Welcome Sign)
        for (const lx of [-0.46, 0.46]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.05, 8), woodMat);
          leg.position.set(lx, 1.0, 0);
          leg.rotation.z = lx < 0 ? -0.14 : 0.14;
          g.add(leg);
        }
        const backLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 8), woodMat);
        backLeg.position.set(0, 0.9, -0.42);
        backLeg.rotation.x = 0.35;
        g.add(backLeg);

        const frame = new THREE.Mesh(new RoundedBoxGeometry(1.36, 1.08, 0.1, 2, 0.03), goldMat);
        frame.position.set(0, 1.58, 0.06);
        frame.rotation.x = -0.14;
        g.add(frame);

        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.92, 0.06),
          item.kind === 'welcome_sign' ? maroonMat : creamMat,
        );
        board.position.set(0, 1.58, 0.1);
        board.rotation.x = -0.14;
        g.add(board);

        // Decorative photo/text center accent
        const accent = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.44, 0.04),
          item.kind === 'welcome_sign' ? creamMat : hazardYellowMat,
        );
        accent.position.set(0, 1.58, 0.13);
        accent.rotation.x = -0.14;
        g.add(accent);

        collision.addCenteredBox(
          `inter_col_${item.id}`,
          item.position.x,
          item.position.z,
          0.62,
          0.42,
          'easel',
        );
      } else if (item.kind === 'clue_vip_invite') {
        // Luxurious VIP Invitation Card propped on a gold stand atop the VIP table!
        const card = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.34, 0.04, 2, 0.01), maroonMat);
        card.position.set(0, 1.02, 0);
        card.rotation.x = -0.35;
        g.add(card);

        const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10), goldMat);
        seal.rotation.x = Math.PI / 2 - 0.35;
        seal.position.set(0, 1.01, 0.03);
        g.add(seal);
      }

      parent.add(g);
    }
  }

  private buildHeroProps(
    config: MapConfig,
    collision: CollisionSystem,
    parent: THREE.Group,
  ): void {
    for (const p of config.props) {
      const propMesh = createProp(p.type);
      propMesh.name = p.id;
      propMesh.position.set(p.position.x, p.position.y, p.position.z);
      propMesh.rotation.y = p.rotationY;
      if (p.scale !== undefined) {
        propMesh.scale.setScalar(p.scale);
      }
      parent.add(propMesh);

      if (p.collider) {
        collision.addCenteredBox(
          p.id,
          p.position.x + (p.collider.offsetX ?? 0),
          p.position.z + (p.collider.offsetZ ?? 0),
          p.collider.halfWidth,
          p.collider.halfDepth,
          p.type,
        );
      }
    }
  }

  private buildExtraStructures(
    config: MapConfig,
    collision: CollisionSystem,
    parent: THREE.Group,
  ): void {
    const furniture = config.furniture;
    if (!furniture) return;

    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf6f0e2, roughness: 0.55, metalness: 0.04 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8aa4c, roughness: 0.28, metalness: 0.7 });
    const clothMat = new THREE.MeshStandardMaterial({
      map: getTableclothTexture(),
      roughness: 0.68,
      metalness: 0.02,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcad0d6, roughness: 0.34, metalness: 0.65 });

    for (const part of furniture.partitions) {
      const panelGroup = new THREE.Group();
      panelGroup.position.set(part.x, 0, part.z);

      const frame = new THREE.Mesh(
        new RoundedBoxGeometry(part.width, part.height, part.depth, 2, 0.04),
        creamMat,
      );
      frame.position.y = part.height * 0.5;
      panelGroup.add(frame);

      const topGold = new THREE.Mesh(
        new RoundedBoxGeometry(part.width + 0.06, 0.08, part.depth + 0.06, 2, 0.02),
        goldMat,
      );
      topGold.position.y = part.height;
      panelGroup.add(topGold);

      parent.add(panelGroup);
      collision.addCenteredBox(
        part.id,
        part.x,
        part.z,
        part.width * 0.5 + 0.06,
        part.depth * 0.5 + 0.06,
        'partition',
      );
    }

    for (const tbl of furniture.extraTables) {
      const group = new THREE.Group();
      group.position.set(tbl.x, 0, tbl.z);

      if (tbl.style === 'vip_gold') {
        const skirt = new THREE.Mesh(
          new RoundedBoxGeometry(tbl.width, tbl.height, tbl.depth, 3, 0.08),
          clothMat,
        );
        skirt.position.y = tbl.height * 0.5;
        group.add(skirt);

        const topRim = new THREE.Mesh(
          new RoundedBoxGeometry(tbl.width + 0.06, 0.07, tbl.depth + 0.06, 3, 0.025),
          goldMat,
        );
        topRim.position.y = tbl.height - 0.01;
        group.add(topRim);

        const topSurface = new THREE.Mesh(
          new RoundedBoxGeometry(tbl.width + 0.02, 0.04, tbl.depth + 0.02, 2, 0.016),
          creamMat,
        );
        topSurface.position.y = tbl.height + 0.02;
        group.add(topSurface);
      } else {
        const topSurface = new THREE.Mesh(
          new RoundedBoxGeometry(tbl.width, 0.08, tbl.depth, 2, 0.02),
          steelMat,
        );
        topSurface.position.y = tbl.height;
        group.add(topSurface);

        const shelf = new THREE.Mesh(
          new RoundedBoxGeometry(tbl.width - 0.14, 0.04, tbl.depth - 0.14, 2, 0.01),
          steelMat,
        );
        shelf.position.y = 0.24;
        group.add(shelf);

        for (const lx of [-tbl.width * 0.44, tbl.width * 0.44]) {
          for (const lz of [-tbl.depth * 0.44, tbl.depth * 0.44]) {
            const leg = new THREE.Mesh(
              new THREE.CylinderGeometry(0.035, 0.035, tbl.height, 8),
              steelMat,
            );
            leg.position.set(lx, tbl.height * 0.5, lz);
            group.add(leg);
          }
        }
      }

      parent.add(group);
      collision.addCenteredBox(
        tbl.id,
        tbl.x,
        tbl.z,
        tbl.width * 0.5 + 0.06,
        tbl.depth * 0.5 + 0.06,
        'table',
      );
    }
  }

  private buildVelvetRopes(config: MapConfig, parent: THREE.Group): void {
    const f = config.furniture;
    if (!f || f.velvetRopes.length === 0) return;

    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0xa41d2a,
      roughness: 0.72,
      metalness: 0.08,
    });
    for (const span of f.velvetRopes) {
      const p0 = new THREE.Vector3(span.from.x, span.from.y, span.from.z);
      const p1 = new THREE.Vector3(span.to.x, span.to.y, span.to.z);
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= 0.24;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.036, 7, false), ropeMat);
      parent.add(rope);
    }
  }

  /**
   * High-clearance vaulted tent canopy spanning the 3 indoor wings (Zone 2/3/4),
   * leaving Zone 1 Outdoor Parkiran open under the warm golden sky!
   */
  private buildTentCanopyAndCeiling(config: MapConfig, parent: THREE.Group): void {
    const creamCanopyMat = new THREE.MeshStandardMaterial({
      color: 0xfff5e4,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const warmPeachDrapeMat = new THREE.MeshStandardMaterial({
      color: 0xf6dfc2,
      roughness: 0.7,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xdca944,
      roughness: 0.34,
      metalness: 0.58,
    });
    const cordMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c22,
      roughness: 0.85,
    });

    const eaveY = 6.5;
    const peakY = 8.9;
    const minX = config.bounds.minX;
    const maxX = config.bounds.maxX;
    const minZ = config.bounds.minZ;
    const maxZ = 10.6;
    const spanX = maxX - minX + 1.0;
    const spanZ = maxZ - minZ + 0.8;
    const centerZ = (minZ + maxZ) * 0.5;

    const halfSpanX = spanX * 0.5;
    const slopeLen = Math.hypot(halfSpanX, peakY - eaveY);
    const slopeAngle = Math.atan2(peakY - eaveY, halfSpanX);

    for (const dir of [-1, 1]) {
      const roofGeo = new THREE.PlaneGeometry(slopeLen, spanZ);
      roofGeo.rotateX(Math.PI / 2);
      const roofSide = new THREE.Mesh(roofGeo, creamCanopyMat);
      roofSide.rotation.z = -dir * slopeAngle;
      roofSide.position.set(dir * halfSpanX * 0.5, (eaveY + peakY) * 0.5, centerZ);
      parent.add(roofSide);
    }

    // Festive pleated ceiling swag bands across Aula Utama & wings
    const bandZs = [-16.0, -10.0, -4.0, 2.0, 8.0];
    for (let i = 0; i < bandZs.length; i++) {
      const bz = bandZs[i];
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(minX, eaveY - 0.1, bz),
        new THREE.Vector3(0, peakY - 0.8, bz),
        new THREE.Vector3(maxX, eaveY - 0.1, bz),
      );
      const band = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 16, 0.16, 6, false),
        i % 2 === 0 ? goldMat : warmPeachDrapeMat,
      );
      band.scale.set(1, 0.55, 1.8);
      parent.add(band);
    }

    // Perimeter gold-trimmed eave beams
    for (const edgeZ of [minZ, maxZ]) {
      const beam = new THREE.Mesh(
        new RoundedBoxGeometry(spanX, 0.34, 0.36, 2, 0.06),
        creamCanopyMat,
      );
      beam.position.set(0, eaveY, edgeZ);
      parent.add(beam);
    }

    // Catenary string-light cords across Aula Utama
    const stringZs = [-15.0, -9.5, -4.0, 1.5, 7.0];
    for (const sz of stringZs) {
      const cordCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-13.0, eaveY - 0.35, sz),
        new THREE.Vector3(0, eaveY - 1.35, sz),
        new THREE.Vector3(13.0, eaveY - 0.35, sz),
      );
      const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 14, 0.022, 5, false), cordMat);
      parent.add(cord);
    }
  }

  /**
   * 1-DC InstancedMesh of glowing golden "lampu bohlam kondangan" fairy bulbs!
   */
  private buildStringLightBulbs(_config: MapConfig, root: THREE.Group): THREE.MeshBasicMaterial {
    const eaveY = 6.5;
    const stringZs = [-15.0, -9.5, -4.0, 1.5, 7.0];
    const bulbsPerRow = 13;
    const totalBulbs = stringZs.length * bulbsPerRow;

    const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe69c });
    const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);
    bulbInst.castShadow = false;
    bulbInst.receiveShadow = false;

    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const pt = new THREE.Vector3();

    let idx = 0;
    for (let r = 0; r < stringZs.length; r++) {
      const sz = stringZs[r];
      p0.set(-13.0, eaveY - 0.35, sz);
      p1.set(0, eaveY - 1.35, sz);
      p2.set(13.0, eaveY - 0.35, sz);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);

      for (let b = 0; b < bulbsPerRow; b++) {
        const t = (b + 0.5) / bulbsPerRow;
        curve.getPoint(t, pt);
        this.dummy.position.set(pt.x, pt.y - 0.11, pt.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.9, 1.25, 0.9);
        this.dummy.updateMatrix();
        bulbInst.setMatrixAt(idx++, this.dummy.matrix);
      }
    }
    bulbInst.instanceMatrix.needsUpdate = true;
    root.add(bulbInst);
    return bulbMat;
  }

  /**
   * Clear 3D wooden-and-gold directional signboards across all 4 zones (1 textured atlas DC!).
   */
  private buildSignboardLandmarks(_config: MapConfig, parent: THREE.Group): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4125, roughness: 0.62 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe3b149,
      roughness: 0.28,
      metalness: 0.68,
    });
    const signAtlasMat = new THREE.MeshStandardMaterial({
      map: getSignboardAtlasTexture(),
      roughness: 0.42,
      metalness: 0.04,
      emissive: 0x3b2814,
      emissiveIntensity: 0.22,
    });

    // Atlas is 3 cols (u step = 1/3) x 2 rows (v step = 1/2, row 0 is v=0.5..1, row 1 is v=0..0.5)
    const placements: Array<{
      x: number;
      z: number;
      rotY: number;
      col: number;
      row: number;
    }> = [
      // PRASMANAN (Zone 2 West Buffet)
      { x: -11.4, z: 2.2, rotY: Math.PI * 0.42, col: 0, row: 0 },
      // VIP LOUNGE (Zone 4 Gated Doorway!)
      { x: 12.1, z: -5.8, rotY: -Math.PI * 0.36, col: 1, row: 0 },
      // DAPUR & WO (Zone 3 South Doorway!)
      { x: -12.1, z: 7.7, rotY: Math.PI * 0.35, col: 2, row: 0 },
      // DAPUR & WO (Zone 3 North Doorway!)
      { x: -12.1, z: -9.5, rotY: Math.PI * 0.35, col: 2, row: 0 },
      // PELAMINAN (Zone 2 North Stage)
      { x: -4.6, z: -14.8, rotY: 0.16, col: 0, row: 1 },
      // EXIT / GAPURA JANUR (Inside South Gate facing North!)
      { x: -3.2, z: 9.7, rotY: Math.PI - 0.18, col: 1, row: 1 },
      // CELAH TAMAN (Side Garden Gap outside in Zone 1!)
      { x: -7.5, z: 12.8, rotY: 0.12, col: 2, row: 1 },
    ];

    const uSpan = 1 / 3;
    const vSpan = 0.5;
    const pad = 0.01;

    for (const s of placements) {
      const g = new THREE.Group();
      g.position.set(s.x, 0, s.z);
      g.rotation.y = s.rotY;

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.75, 8), woodMat);
      post.position.y = 1.375;
      g.add(post);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 10), goldMat);
      base.position.y = 0.06;
      g.add(base);

      const boardFrame = new THREE.Mesh(
        new RoundedBoxGeometry(1.42, 1.06, 0.1, 2, 0.03),
        goldMat,
      );
      boardFrame.position.y = 2.25;
      g.add(boardFrame);

      const u0 = s.col * uSpan;
      const v0 = s.row === 0 ? 0.5 : 0;
      for (const faceDir of [-1, 1]) {
        const faceGeo = new THREE.PlaneGeometry(1.3, 0.94);
        const uv = faceGeo.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) {
          const u = uv.getX(k);
          const v = uv.getY(k);
          uv.setXY(k, u0 + pad + u * (uSpan - pad * 2), v0 + pad + v * (vSpan - pad * 2));
        }
        const face = new THREE.Mesh(faceGeo, signAtlasMat);
        face.position.set(0, 2.25, faceDir * 0.056);
        if (faceDir < 0) face.rotation.y = Math.PI;
        g.add(face);
      }

      parent.add(g);
    }
  }

  /**
   * Standing wooden Indonesian "Papan Bunga Ucapan" ("SELAMAT MENEMPUH HIDUP BARU")
   * framing the Aula Utama entrance so incoming spaces feel warm & festive!
   */
  private buildPapanBungaLandmarks(collision: CollisionSystem, root: THREE.Group): void {
    const raw = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4125, roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.32, metalness: 0.62 });
    const boardMat = new THREE.MeshStandardMaterial({
      map: getPapanBungaTexture(),
      roughness: 0.46,
      metalness: 0.04,
    });

    const placements: Array<{ id: string; x: number; z: number; rotY: number }> = [
      { id: 'papan_bunga_west', x: -5.8, z: 8.6, rotY: 2.72 },
      { id: 'papan_bunga_east', x: 5.8, z: 8.6, rotY: -2.72 },
    ];

    for (const p of placements) {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rotY;

      // Sturdy wooden tripod legs
      for (const lx of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.0, 8), woodMat);
        leg.position.set(lx, 0.96, 0.02);
        leg.rotation.z = lx < 0 ? -0.1 : 0.1;
        g.add(leg);
      }
      const backLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.85, 8), woodMat);
      backLeg.position.set(0, 0.88, -0.52);
      backLeg.rotation.x = 0.36;
      g.add(backLeg);

      // Large festive floral greeting frame
      const frame = new THREE.Mesh(new RoundedBoxGeometry(2.18, 1.38, 0.12, 2, 0.04), goldMat);
      frame.position.set(0, 1.62, 0.05);
      frame.rotation.x = -0.12;
      g.add(frame);

      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.04, 1.24), boardMat);
      face.position.set(0, 1.62, 0.118);
      face.rotation.x = -0.12;
      g.add(face);

      raw.add(g);
      collision.addCenteredBox(p.id, p.x, p.z, 1.08, 0.56, 'decor');
    }

    root.add(batchStaticGroup(raw, { castShadow: true, receiveShadow: true }));
  }

  /**
   * Single 1-DC InstancedMesh of soft radial ground contact shadow blobs beneath every
   * chair, table, crate, planter, sofa, and decor piece so nothing floats on the tiles!
   */
  private buildGroundContactShadows(config: MapConfig, root: THREE.Group): void {
    const entries: Array<{ x: number; z: number; sx: number; sz: number }> = [];
    const f = config.furniture;

    if (f) {
      for (const c of f.chairs) {
        entries.push({ x: c.x, z: c.z, sx: 0.92, sz: 0.92 });
      }
      for (const cr of f.cateringCrates ?? []) {
        if ((cr.y ?? 0) < 0.2) {
          entries.push({ x: cr.x, z: cr.z, sx: 1.32, sz: 1.28 });
        }
      }
      for (const h of f.hedges) {
        entries.push({ x: h.x, z: h.z, sx: 2.05, sz: 0.96 });
      }
      for (const bf of f.blowerFans) {
        entries.push({ x: bf.x, z: bf.z, sx: 0.95, sz: 0.85 });
      }
      for (const tbl of f.extraTables) {
        entries.push({ x: tbl.x, z: tbl.z, sx: tbl.width * 1.22, sz: tbl.depth * 1.22 });
      }
      for (const lk of f.woLockers ?? []) {
        entries.push({ x: lk.x, z: lk.z, sx: 1.5, sz: 0.95 });
      }
      if (f.vipPedestal) {
        entries.push({ x: f.vipPedestal.x, z: f.vipPedestal.z, sx: 2.65, sz: 2.65 });
        // New VIP round banquet tables, sofas & coffee table
        entries.push({ x: 17.2, z: -11.4, sx: 2.8, sz: 2.8 });
        entries.push({ x: 16.6, z: -0.8, sx: 2.8, sz: 2.8 });
        entries.push({ x: 22.2, z: 9.0, sx: 3.1, sz: 1.3 });
        entries.push({ x: 25.5, z: 5.2, sx: 1.3, sz: 2.5 });
        entries.push({ x: 22.2, z: 7.25, sx: 1.9, sz: 1.15 });
      }
    }

    for (const p of config.props) {
      if (p.type === 'buffet_table') {
        entries.push({ x: p.position.x, z: p.position.z, sx: 1.55, sz: 2.55 });
      } else if (p.type === 'reception_gift_box') {
        entries.push({ x: p.position.x, z: p.position.z, sx: 2.1, sz: 1.25 });
      }
    }

    // Papan Bunga entrance frames
    entries.push({ x: -5.8, z: 8.6, sx: 2.25, sz: 1.15 });
    entries.push({ x: 5.8, z: 8.6, sx: 2.25, sz: 1.15 });

    if (entries.length === 0) return;

    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: getContactBlobTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const inst = new THREE.InstancedMesh(geo, mat, entries.length);
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.renderOrder = 1;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      this.dummy.position.set(e.x, 0.012, e.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(e.sx, 1, e.sz);
      this.dummy.updateMatrix();
      inst.setMatrixAt(i, this.dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  }

  private buildInstancedFurniture(
    config: MapConfig,
    collision: CollisionSystem,
    root: THREE.Group,
  ): { lampMat: THREE.MeshStandardMaterial | null } {
    const f = config.furniture;
    let lampMat: THREE.MeshStandardMaterial | null = null;
    if (!f) return { lampMat };

    // 1. White Stylized Wedding Chairs -> 1 InstancedMesh
    if (f.chairs.length > 0) {
      const count = f.chairs.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        {
          geometry: new RoundedBoxGeometry(0.62, 0.44, 0.58, 2, 0.07),
          color: 0xfbf4e6,
          position: [0, 0.22, 0],
        },
        {
          geometry: new RoundedBoxGeometry(0.6, 0.56, 0.12, 2, 0.05),
          color: 0xfbf4e6,
          position: [0, 0.68, -0.24],
        },
        {
          geometry: new RoundedBoxGeometry(0.64, 0.12, 0.15, 2, 0.03),
          color: 0xdca944,
          position: [0, 0.66, -0.24],
        },
      ]);

      const chairInst = new THREE.InstancedMesh(geometry, material, count);
      chairInst.castShadow = false;
      chairInst.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        const c = f.chairs[i];
        this.dummy.position.set(c.x, 0, c.z);
        this.dummy.rotation.set(0, c.rotationY ?? 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        chairInst.setMatrixAt(i, this.dummy.matrix);
      }
      chairInst.instanceMatrix.needsUpdate = true;
      root.add(chairInst);
    }

    // 2. Perimeter White & Gold Tent Pillars -> 1 InstancedMesh
    if (f.tentPillars.length > 0) {
      const count = f.tentPillars.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        {
          geometry: new THREE.CylinderGeometry(0.22, 0.24, 6.5, 10),
          color: 0xfaf3e5,
          position: [0, 3.25, 0],
        },
        {
          geometry: new THREE.CylinderGeometry(0.29, 0.31, 0.38, 10),
          color: 0xdca944,
          position: [0, 0.19, 0],
        },
        {
          geometry: new THREE.CylinderGeometry(0.3, 0.28, 0.28, 10),
          color: 0xdca944,
          position: [0, 6.3, 0],
        },
      ]);
      const pillarInst = new THREE.InstancedMesh(geometry, material, count);
      pillarInst.castShadow = true;
      pillarInst.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        const p = f.tentPillars[i];
        this.dummy.position.set(p.x, 0, p.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        pillarInst.setMatrixAt(i, this.dummy.matrix);

        collision.addCenteredBox(`pillar_${i}`, p.x, p.z, 0.32, 0.32, 'pillar');
      }
      pillarInst.instanceMatrix.needsUpdate = true;
      root.add(pillarInst);
    }

    // 3. Standing Wedding AC / Misty Blower Fans -> 1 InstancedMesh
    if (f.blowerFans.length > 0) {
      const count = f.blowerFans.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        {
          geometry: new RoundedBoxGeometry(0.68, 1.78, 0.46, 2, 0.08),
          color: 0xf0f2f4,
          position: [0, 0.89, 0],
        },
        {
          geometry: new RoundedBoxGeometry(0.54, 0.56, 0.12, 2, 0.03),
          color: 0x3b4450,
          position: [0, 1.32, 0.21],
        },
      ]);
      const fanInst = new THREE.InstancedMesh(geometry, material, count);
      fanInst.castShadow = true;
      fanInst.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        const fan = f.blowerFans[i];
        this.dummy.position.set(fan.x, 0, fan.z);
        this.dummy.rotation.set(0, fan.rotationY ?? 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        fanInst.setMatrixAt(i, this.dummy.matrix);

        collision.addCenteredBox(`blower_${i}`, fan.x, fan.z, 0.42, 0.42, 'blower');
      }
      fanInst.instanceMatrix.needsUpdate = true;
      root.add(fanInst);
    }

    // 4. Warm Festive Hanging Chandelier Lanterns -> 1 InstancedMesh
    if (f.decorativeLamps.length > 0) {
      const count = f.decorativeLamps.length;
      lampMat = new THREE.MeshStandardMaterial({
        color: 0xfff3cb,
        emissive: 0xffba49,
        emissiveIntensity: 1.05,
        roughness: 0.2,
      });
      const lampInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        lampMat,
        count,
      );
      lampInst.castShadow = false;
      lampInst.receiveShadow = false;

      for (let i = 0; i < count; i++) {
        const l = f.decorativeLamps[i];
        this.dummy.position.set(l.x, l.y ?? 5.5, l.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 0.88, 1);
        this.dummy.updateMatrix();
        lampInst.setMatrixAt(i, this.dummy.matrix);
      }
      lampInst.instanceMatrix.needsUpdate = true;
      root.add(lampInst);
    }

    // 5. VIP Velvet Rope Gold Stanchion Posts -> 1 InstancedMesh
    if (f.velvetPosts.length > 0) {
      const count = f.velvetPosts.length;
      const { geometry } = buildColoredInstancedGeometry([
        {
          geometry: new THREE.CylinderGeometry(0.055, 0.075, 0.96, 10),
          color: 0xdca944,
          position: [0, 0.48, 0],
        },
        {
          geometry: new THREE.CylinderGeometry(0.18, 0.21, 0.08, 12),
          color: 0xdca944,
          position: [0, 0.04, 0],
        },
      ]);
      const goldPostMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.28,
        metalness: 0.72,
      });
      const postInst = new THREE.InstancedMesh(geometry, goldPostMat, count);
      postInst.castShadow = false;
      postInst.receiveShadow = false;

      for (let i = 0; i < count; i++) {
        const vp = f.velvetPosts[i];
        this.dummy.position.set(vp.x, 0, vp.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        postInst.setMatrixAt(i, this.dummy.matrix);
      }
      postInst.instanceMatrix.needsUpdate = true;
      root.add(postInst);
    }

    // 6. Lush Wooden Planter Boxes -> 1 InstancedMesh
    if (f.hedges.length > 0) {
      const count = f.hedges.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        {
          geometry: new RoundedBoxGeometry(1.78, 0.48, 0.68, 2, 0.05),
          color: 0x7c5032,
          position: [0, 0.24, 0],
        },
        {
          geometry: new RoundedBoxGeometry(1.86, 0.09, 0.76, 2, 0.03),
          color: 0xdca944,
          position: [0, 0.46, 0],
        },
        {
          geometry: new THREE.IcosahedronGeometry(0.42, 1),
          color: 0x467a42,
          position: [-0.52, 0.82, 0.02],
        },
        {
          geometry: new THREE.IcosahedronGeometry(0.48, 1),
          color: 0x5c944c,
          position: [0.02, 0.94, -0.02],
        },
        {
          geometry: new THREE.IcosahedronGeometry(0.41, 1),
          color: 0x4e8645,
          position: [0.54, 0.8, 0.03],
        },
        {
          geometry: new THREE.SphereGeometry(0.09, 6, 5),
          color: 0xf7b2a2,
          position: [-0.42, 1.04, 0.3],
        },
        {
          geometry: new THREE.SphereGeometry(0.09, 6, 5),
          color: 0xfff3cf,
          position: [0.02, 1.24, 0.24],
        },
        {
          geometry: new THREE.SphereGeometry(0.09, 6, 5),
          color: 0xf59d8d,
          position: [0.46, 1.04, 0.26],
        },
      ]);
      const planterInst = new THREE.InstancedMesh(geometry, material, count);
      planterInst.castShadow = false;
      planterInst.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        const h = f.hedges[i];
        this.dummy.position.set(h.x, 0, h.z);
        this.dummy.rotation.set(0, h.rotationY ?? 0, 0);
        this.dummy.scale.setScalar(h.scale ?? 0.96);
        this.dummy.updateMatrix();
        planterInst.setMatrixAt(i, this.dummy.matrix);
      }
      planterInst.instanceMatrix.needsUpdate = true;
      root.add(planterInst);
    }

    // 7. NEW Zone 1 Parked Stylized Motorcycles -> 1 InstancedMesh!
    if (f.motorcycles && f.motorcycles.length > 0) {
      const count = f.motorcycles.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        // Front & rear tires
        {
          geometry: new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10),
          color: 0x26262a,
          position: [0, 0.28, 0.62],
          rotation: [0, 0, Math.PI / 2],
        },
        {
          geometry: new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10),
          color: 0x26262a,
          position: [0, 0.28, -0.58],
          rotation: [0, 0, Math.PI / 2],
        },
        // Scooter chassis body
        {
          geometry: new RoundedBoxGeometry(0.46, 0.42, 1.18, 2, 0.08),
          color: 0xd94438,
          position: [0, 0.54, -0.04],
        },
        // Front fairing shield
        {
          geometry: new RoundedBoxGeometry(0.48, 0.68, 0.34, 2, 0.07),
          color: 0xf4ece1,
          position: [0, 0.72, 0.56],
          rotation: [-0.22, 0, 0],
        },
        // Black cushioned seat
        {
          geometry: new RoundedBoxGeometry(0.42, 0.16, 0.76, 2, 0.05),
          color: 0x2d2420,
          position: [0, 0.82, -0.22],
        },
        // Handlebars + bright headlight
        {
          geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6),
          color: 0x3a3f46,
          position: [0, 1.06, 0.5],
          rotation: [0, 0, Math.PI / 2],
        },
        {
          geometry: new THREE.SphereGeometry(0.11, 8, 6),
          color: 0xfff3b8,
          position: [0, 0.92, 0.74],
        },
      ]);

      const motoInst = new THREE.InstancedMesh(geometry, material, count);
      motoInst.castShadow = true;
      motoInst.receiveShadow = true;

      const palette = [0xd94438, 0x2e7cb8, 0x3b8c58, 0xe8a838, 0x524c5c];
      for (let i = 0; i < count; i++) {
        const m = f.motorcycles[i];
        this.dummy.position.set(m.x, 0, m.z);
        this.dummy.rotation.set(0, m.rotationY ?? 0, 0);
        this.dummy.scale.setScalar(m.scale ?? 1.0);
        this.dummy.updateMatrix();
        motoInst.setMatrixAt(i, this.dummy.matrix);
        this.colorScratch.setHex(palette[i % palette.length]).lerp(new THREE.Color(0xffffff), 0.55);
        motoInst.setColorAt(i, this.colorScratch);
      }
      motoInst.instanceMatrix.needsUpdate = true;
      if (motoInst.instanceColor) motoInst.instanceColor.needsUpdate = true;
      root.add(motoInst);
    }

    // 8. NEW Zone 3 Stacked Catering Crates -> 1 InstancedMesh!
    if (f.cateringCrates && f.cateringCrates.length > 0) {
      const count = f.cateringCrates.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        {
          geometry: new RoundedBoxGeometry(0.96, 0.72, 0.92, 2, 0.05),
          color: 0x4b87a8,
          position: [0, 0.36, 0],
        },
        {
          geometry: new RoundedBoxGeometry(1.02, 0.12, 0.98, 2, 0.03),
          color: 0xf4ece1,
          position: [0, 0.72, 0],
        },
        {
          geometry: new THREE.BoxGeometry(0.36, 0.08, 0.98),
          color: 0x2b5066,
          position: [0, 0.44, 0],
        },
      ]);
      const crateInst = new THREE.InstancedMesh(geometry, material, count);
      crateInst.castShadow = true;
      crateInst.receiveShadow = true;

      for (let i = 0; i < count; i++) {
        const cr = f.cateringCrates[i];
        this.dummy.position.set(cr.x, cr.y ?? 0, cr.z);
        this.dummy.rotation.set(0, cr.rotationY ?? 0, 0);
        this.dummy.scale.setScalar(cr.scale ?? 1.0);
        this.dummy.updateMatrix();
        crateInst.setMatrixAt(i, this.dummy.matrix);
      }
      crateInst.instanceMatrix.needsUpdate = true;
      root.add(crateInst);
    }

    // 9. NEW Outdoor Courtyard Trees -> 1 InstancedMesh!
    if (f.outdoorTrees && f.outdoorTrees.length > 0) {
      const count = f.outdoorTrees.length;
      const { geometry, material } = buildColoredInstancedGeometry([
        {
          geometry: new THREE.CylinderGeometry(0.24, 0.34, 2.3, 8),
          color: 0x6f472d,
          position: [0, 1.15, 0],
        },
        {
          geometry: new THREE.IcosahedronGeometry(1.35, 1),
          color: 0x4b8444,
          position: [0, 3.1, 0],
        },
        {
          geometry: new THREE.IcosahedronGeometry(1.0, 1),
          color: 0x62a04f,
          position: [0.65, 3.55, 0.45],
        },
        {
          geometry: new THREE.IcosahedronGeometry(0.95, 1),
          color: 0x579248,
          position: [-0.62, 3.45, -0.35],
        },
      ]);
      const treeInst = new THREE.InstancedMesh(geometry, material, count);
      treeInst.castShadow = true;
      treeInst.receiveShadow = false;

      for (let i = 0; i < count; i++) {
        const tr = f.outdoorTrees[i];
        this.dummy.position.set(tr.x, 0, tr.z);
        this.dummy.rotation.set(0, i * 1.1, 0);
        this.dummy.scale.setScalar(tr.scale ?? 1.0);
        this.dummy.updateMatrix();
        treeInst.setMatrixAt(i, this.dummy.matrix);
        collision.addCenteredBox(`tree_${i}`, tr.x, tr.z, 0.48, 0.48, 'tree');
      }
      treeInst.instanceMatrix.needsUpdate = true;
      root.add(treeInst);
    }

    return { lampMat };
  }

  private buildPickups(
    config: MapConfig,
    root: THREE.Group,
  ): { pickups: WorldPickupHandle[]; haloInst: THREE.InstancedMesh | null } {
    const handles: WorldPickupHandle[] = [];
    const count = config.pickups.length;
    if (count === 0) return { pickups: handles, haloInst: null };

    const haloGeo = new THREE.RingGeometry(0.18, 0.26, 20);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const haloInst = new THREE.InstancedMesh(haloGeo, haloMat, count);
    haloInst.frustumCulled = false;

    config.pickups.forEach((p, idx) => {
      const mesh = createProp(p.propType);
      mesh.name = p.id;
      mesh.position.set(p.position.x, p.position.y, p.position.z);
      mesh.rotation.y = p.rotationY ?? 0;
      mesh.scale.setScalar(p.scale);
      root.add(mesh);

      const haloColor =
        p.itemType === 'zuppa_soup'
          ? 0xffcf40
          : p.itemType === 'name_tag'
            ? 0x4ca6c8
            : p.itemType === 'kresek_loot'
              ? 0xe05858
              : 0xdca84a;

      this.dummy.position.set(p.position.x, p.position.y - 0.015, p.position.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      haloInst.setMatrixAt(idx, this.dummy.matrix);
      this.colorScratch.setHex(haloColor);
      haloInst.setColorAt(idx, this.colorScratch);

      const haloStub = new THREE.Object3D();
      haloStub.visible = true;

      handles.push({
        config: p,
        mesh,
        halo: haloStub,
        collected: false,
        baseY: p.position.y,
        phase: idx * 0.85,
      });
    });

    haloInst.instanceMatrix.needsUpdate = true;
    if (haloInst.instanceColor) haloInst.instanceColor.needsUpdate = true;
    root.add(haloInst);

    return { pickups: handles, haloInst };
  }

  private buildZoneMarkers(
    config: MapConfig,
    root: THREE.Group,
  ): {
    zoneMarkers: ZoneMarkerHandle[];
    ringInst: THREE.InstancedMesh | null;
    discInst: THREE.InstancedMesh | null;
  } {
    const handles: ZoneMarkerHandle[] = [];
    const markedZones = config.zones.filter((z) => z.markerPosition && z.markerRadius);
    if (markedZones.length === 0) {
      return { zoneMarkers: handles, ringInst: null, discInst: null };
    }

    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringInst = new THREE.InstancedMesh(ringGeo, ringMat, markedZones.length);
    ringInst.frustumCulled = false;

    const discGeo = new THREE.CircleGeometry(0.84, 24);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const discInst = new THREE.InstancedMesh(discGeo, discMat, markedZones.length);
    discInst.frustumCulled = false;

    markedZones.forEach((zone, i) => {
      const mp = zone.markerPosition!;
      const r = zone.markerRadius!;
      this.colorScratch.set(zone.markerColor ?? '#d9a94c');

      this.dummy.position.set(mp.x, 0.022, mp.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(r, 1, r);
      this.dummy.updateMatrix();
      ringInst.setMatrixAt(i, this.dummy.matrix);
      ringInst.setColorAt(i, this.colorScratch);

      this.dummy.position.set(mp.x, 0.018, mp.z);
      this.dummy.updateMatrix();
      discInst.setMatrixAt(i, this.dummy.matrix);
      discInst.setColorAt(i, this.colorScratch);

      handles.push({
        zone,
        ring: new THREE.Object3D(),
        disc: new THREE.Object3D(),
        baseScale: 1,
      });
    });

    ringInst.instanceMatrix.needsUpdate = true;
    discInst.instanceMatrix.needsUpdate = true;
    if (ringInst.instanceColor) ringInst.instanceColor.needsUpdate = true;
    if (discInst.instanceColor) discInst.instanceColor.needsUpdate = true;

    root.add(ringInst, discInst);
    return { zoneMarkers: handles, ringInst, discInst };
  }
}
