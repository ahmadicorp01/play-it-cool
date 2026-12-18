import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterRole } from '../types/game.types';
import {
  getBrideKebayaTexture,
  getBudiBatikTexture,
  getGuestBatikTexture,
  getIbuBatikSkirtTexture,
  getIbuKebayaTexture,
} from './ProceduralTextures';

export type CharacterModelId = 'budi' | 'wo' | 'chef' | 'ibu';

export interface CharacterModelTemplate {
  id: CharacterModelId;
  url: string;
  rawGroup: THREE.Group;
  clips: THREE.AnimationClip[];
  originalHeight: number;
  scaleFactor: number;
  yOffset: number;
  facingFlipY: number;
  /** Net world scale of bones once scaleFactor is applied (armatureScale * scaleFactor). */
  netBoneScale: number;
  /** Inverse of netBoneScale so sockets attached to bones operate in 1.0 world-meter units. */
  invBoneScale: number;
  boneNames: string[];
  materialNames: string[];
}

export interface CharacterLoadProgress {
  loaded: number;
  total: number;
  currentId: CharacterModelId;
  failed: CharacterModelId[];
}

export type WeddingOutfit = 'groom' | 'bride';

export interface CharacterStyleOptions {
  weddingOutfit?: WeddingOutfit;
  role: CharacterRole;
  variantIndex?: number;
  isKruKatering?: boolean;
}

export const TARGET_CHARACTER_HEIGHT = 1.55;

const MODEL_CANDIDATES: Record<CharacterModelId, readonly string[]> = {
  // Support canonical char_budi.fbx as well as chat_budi.fbx if saved with typo
  budi: ['./models/characters/char_budi.fbx', './models/characters/chat_budi.fbx'],
  wo: ['./models/characters/char_wo.fbx'],
  chef: ['./models/characters/char_chef.fbx'],
  ibu: ['./models/characters/char_ibu.fbx'],
};

const MODEL_IDS: readonly CharacterModelId[] = ['budi', 'wo', 'chef', 'ibu'];

const templateCache = new Map<CharacterModelId, CharacterModelTemplate>();
let preloadPromise: Promise<Map<CharacterModelId, CharacterModelTemplate>> | null = null;
let summaryPrinted = false;

const ROOT_MOTION_BONE_RE = /^(characterarmature|armature|root|bone|body|hips|pelvis)$/i;

/**
 * Strips horizontal X/Z drift from root/hips/body position tracks so movement remains
 * 100% controlled by the game's collision, A* pathfinding, and network engine,
 * while preserving vertical Y bounce/crouch/sit motion.
 */
function sanitizeClipRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const boneName = track.name.slice(0, track.name.indexOf('.'));
    if (!ROOT_MOTION_BONE_RE.test(boneName)) continue;

    const values = track.values;
    if (values.length < 3) continue;
    const baseX = values[0];
    const baseZ = values[2];
    for (let i = 0; i < values.length; i += 3) {
      values[i] = baseX;
      values[i + 2] = baseZ;
    }
  }
  return cloned;
}

/**
 * Computes clean local-space cylindrical UVs on untextured FBX geometries so
 * ProceduralTextures.ts Batik & Kebaya CanvasTextures project seamlessly onto
 * shirts, skirts, and torsos without distorting during skeletal skinning.
 */
function ensureCylindricalUVs(mesh: THREE.Mesh): void {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) return;

  // Check if geometry already has usable UVs
  const existingUv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (existingUv && existingUv.count === posAttr.count) {
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < existingUv.count; i++) {
      const u = existingUv.getX(i);
      const v = existingUv.getY(i);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (maxU - minU > 0.05 && maxV - minV > 0.05) {
      return;
    }
  }

  // Extract rotation-only basis from mesh.matrixWorld to align mesh-local coords to character space:
  // rx = left/right (+X), ry = vertical height (+Y), rz = forward (+Z).
  mesh.updateMatrixWorld(true);
  const rotMat = new THREE.Matrix4().extractRotation(mesh.matrixWorld);
  const tmp = new THREE.Vector3();

  // Compute aligned vertex coordinates and per-material-group height bounds
  const vertCount = posAttr.count;
  const alignedX = new Float32Array(vertCount);
  const alignedY = new Float32Array(vertCount);
  const alignedZ = new Float32Array(vertCount);

  let globalMinY = Infinity;
  let globalMaxY = -Infinity;

  for (let i = 0; i < vertCount; i++) {
    tmp.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(rotMat);
    alignedX[i] = tmp.x;
    alignedY[i] = tmp.y;
    alignedZ[i] = tmp.z;
    if (tmp.y < globalMinY) globalMinY = tmp.y;
    if (tmp.y > globalMaxY) globalMaxY = tmp.y;
  }

  // Track min/max Y per material slot so Shirt/Kebaya and Skirt/Pants each fill v in [0, 1] cleanly
  const slotMinY = new Map<number, number>();
  const slotMaxY = new Map<number, number>();
  const groups = geo.groups && geo.groups.length > 0
    ? geo.groups
    : [{ start: 0, count: vertCount, materialIndex: 0 }];

  const indexAttr = geo.index;

  for (const g of groups) {
    const mIdx = g.materialIndex ?? 0;
    let lo = slotMinY.get(mIdx) ?? Infinity;
    let hi = slotMaxY.get(mIdx) ?? -Infinity;
    const end = Math.min(g.start + g.count, indexAttr ? indexAttr.count : vertCount);
    for (let k = g.start; k < end; k++) {
      const vi = indexAttr ? indexAttr.getX(k) : k;
      const y = alignedY[vi];
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    slotMinY.set(mIdx, lo);
    slotMaxY.set(mIdx, hi);
  }

  const uvs = new Float32Array(vertCount * 2);

  for (const g of groups) {
    const mIdx = g.materialIndex ?? 0;
    const loY = slotMinY.get(mIdx) ?? globalMinY;
    const hiY = slotMaxY.get(mIdx) ?? globalMaxY;
    const spanY = Math.max(hiY - loY, 0.05);

    const end = Math.min(g.start + g.count, indexAttr ? indexAttr.count : vertCount);
    for (let k = g.start; k < end; k++) {
      const vi = indexAttr ? indexAttr.getX(k) : k;
      // u = 0.5 at dead center front (+Z) so Kebaya V-neck & center lace align on chest!
      const u =
        Math.atan2(alignedX[vi], alignedZ[vi]) / (Math.PI * 2) + 0.5 + Math.abs(alignedX[vi]) * 0.45;
      const v = THREE.MathUtils.clamp(
        (alignedY[vi] - loY) / spanY + Math.abs(alignedX[vi]) * 0.3,
        0,
        1.5,
      );
      uvs[vi * 2] = u;
      uvs[vi * 2 + 1] = v;
    }

    // For non-indexed geometry (standard FBXLoader output), unwrap triangles crossing the back u=0/1 seam
    if (!indexAttr) {
      for (let i = g.start; i + 2 < end; i += 3) {
        const u0 = uvs[i * 2];
        const u1 = uvs[(i + 1) * 2];
        const u2 = uvs[(i + 2) * 2];
        const minU = Math.min(u0, u1, u2);
        const maxU = Math.max(u0, u1, u2);
        if (maxU - minU > 0.5) {
          if (u0 < 0.5) uvs[i * 2] = u0 + 1.0;
          if (u1 < 0.5) uvs[(i + 1) * 2] = u1 + 1.0;
          if (u2 < 0.5) uvs[(i + 2) * 2] = u2 + 1.0;
        }
      }
    }
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Computes silky-smooth vertex normals across co-located vertices WITHOUT modifying
 * vertex indices, material groups, UVs, or SkinnedMesh skinIndex/skinWeight attributes.
 * Preserves intentional sharp creases (> ~70°) while eliminating blocky low-poly facets
 * on skin, head, arms, and shirts.
 */
function smoothSkinnedVertexNormals(mesh: THREE.Mesh): void {
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) return;

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!normAttr || normAttr.count !== posAttr.count) return;

  const count = posAttr.count;
  const buckets = new Map<string, number[]>();

  // Group co-located vertices by quantized position
  for (let i = 0; i < count; i++) {
    const qx = Math.round(posAttr.getX(i) * 1000);
    const qy = Math.round(posAttr.getY(i) * 1000);
    const qz = Math.round(posAttr.getZ(i) * 1000);
    const key = `${qx},${qy},${qz}`;
    let list = buckets.get(key);
    if (!list) {
      list = [i];
      buckets.set(key, list);
    } else {
      list.push(i);
    }
  }

  const outNormals = new Float32Array(count * 3);
  const creaseCos = 0.35; // ~70° crease threshold

  for (const indices of buckets.values()) {
    const nLen = indices.length;
    if (nLen === 1) {
      const idx = indices[0];
      outNormals[idx * 3] = normAttr.getX(idx);
      outNormals[idx * 3 + 1] = normAttr.getY(idx);
      outNormals[idx * 3 + 2] = normAttr.getZ(idx);
      continue;
    }

    for (let a = 0; a < nLen; a++) {
      const i = indices[a];
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);

      let sx = nx;
      let sy = ny;
      let sz = nz;

      for (let b = 0; b < nLen; b++) {
        if (a === b) continue;
        const j = indices[b];
        const jx = normAttr.getX(j);
        const jy = normAttr.getY(j);
        const jz = normAttr.getZ(j);
        if (nx * jx + ny * jy + nz * jz > creaseCos) {
          sx += jx;
          sy += jy;
          sz += jz;
        }
      }

      const invLen = 1 / (Math.hypot(sx, sy, sz) || 1);
      outNormals[i * 3] = sx * invLen;
      outNormals[i * 3 + 1] = sy * invLen;
      outNormals[i * 3 + 2] = sz * invLen;
    }
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
}

/**
 * Inspects Face material vertices (if present) to verify whether the FBX faces +Z or -Z.
 */
function detectFacingFlipY(group: THREE.Group): number {
  let faceSumZ = 0;
  let faceCount = 0;
  const tmp = new THREE.Vector3();

  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const faceMatIdx = mats.findIndex((m) => m && /face|eye/i.test(m.name));
    if (faceMatIdx < 0) return;

    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) return;
    mesh.updateMatrixWorld(true);

    for (const g of mesh.geometry.groups) {
      if (g.materialIndex !== faceMatIdx) continue;
      const step = Math.max(1, Math.floor(g.count / 32));
      for (let i = g.start; i < g.start + g.count; i += step) {
        tmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
        faceSumZ += tmp.z;
        faceCount++;
      }
    }
  });

  if (faceCount > 0 && faceSumZ / faceCount < -0.05) {
    return Math.PI;
  }
  return 0;
}

function prepareFbxTemplate(
  id: CharacterModelId,
  url: string,
  rawGroup: THREE.Group,
): CharacterModelTemplate {
  rawGroup.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rawGroup);
  const size = new THREE.Vector3();
  box.getSize(size);

  const originalHeight = size.y > 0.001 ? size.y : TARGET_CHARACTER_HEIGHT;
  const scaleFactor = TARGET_CHARACTER_HEIGHT / originalHeight;
  const yOffset = -box.min.y * scaleFactor;
  const facingFlipY = detectFacingFlipY(rawGroup);

  const boneNames: string[] = [];
  const materialNameSet = new Set<string>();
  let armatureWorldScale = 1;
  let sampledBoneScale = false;
  const tmpScale = new THREE.Vector3();

  rawGroup.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneNames.push(obj.name);
      if (!sampledBoneScale) {
        obj.getWorldScale(tmpScale);
        if (tmpScale.y > 0.0001) {
          armatureWorldScale = tmpScale.y;
          sampledBoneScale = true;
        }
      }
    }

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      ensureCylindricalUVs(mesh);
      smoothSkinnedVertexNormals(mesh);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m) materialNameSet.add(m.name || 'Unnamed');
      }
    }
  });

  const netBoneScale = armatureWorldScale * scaleFactor;
  const invBoneScale = 1 / Math.max(netBoneScale, 0.0001);

  const rawClips = rawGroup.animations ?? [];
  const clips = rawClips.map(sanitizeClipRootMotion);

  return {
    id,
    url,
    rawGroup,
    clips,
    originalHeight,
    scaleFactor,
    yOffset,
    facingFlipY,
    netBoneScale,
    invBoneScale,
    boneNames,
    materialNames: Array.from(materialNameSet),
  };
}

async function fetchAndParseFbx(
  loader: FBXLoader,
  candidates: readonly string[],
): Promise<{ group: THREE.Group; url: string }> {
  let lastError: unknown = null;

  for (const url of candidates) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status} for ${url}`);
        continue;
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) {
        lastError = new Error(`Received HTML fallback instead of FBX for ${url}`);
        continue;
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 128) {
        lastError = new Error(`Empty FBX payload for ${url}`);
        continue;
      }
      const basePath = url.slice(0, url.lastIndexOf('/') + 1);
      const group = loader.parse(buffer, basePath);

      let hasMesh = false;
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) hasMesh = true;
      });
      if (!hasMesh) {
        lastError = new Error(`Parsed FBX contained no meshes: ${url}`);
        continue;
      }

      return { group, url };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error(`Failed to load FBX from ${candidates.join(', ')}`);
}

function logStartupSummary(templates: Map<CharacterModelId, CharacterModelTemplate>): void {
  const isDebug =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === '1';
  if (summaryPrinted && !isDebug) return;
  summaryPrinted = true;

  if (templates.size === 0) {
    console.warn('[CharacterAssetLoader] No FBX character models loaded — using procedural fallback.');
    return;
  }

  console.groupCollapsed(
    `[CharacterAssetLoader] Preloaded ${templates.size}/${MODEL_IDS.length} Quaternius FBX character templates (target ${TARGET_CHARACTER_HEIGHT}m)`,
  );
  for (const tpl of templates.values()) {
    console.log(
      `• ${tpl.id} (${tpl.url}) | origHeight=${tpl.originalHeight.toFixed(2)} -> scale=${tpl.scaleFactor.toFixed(5)} | yOffset=${tpl.yOffset.toFixed(3)} | flipY=${tpl.facingFlipY.toFixed(2)}`,
    );
    console.log(
      `  Clips (${tpl.clips.length}): ${tpl.clips.map((c) => c.name).join(', ') || 'none'}`,
    );
    console.log(
      `  Bones (${tpl.boneNames.length}): ${tpl.boneNames.join(', ')}`,
    );
    console.log(
      `  Materials (${tpl.materialNames.length}): ${tpl.materialNames.join(', ')}`,
    );
  }
  console.groupEnd();
}

/**
 * Preloads and caches all 4 Quaternius FBX character templates ONCE at startup.
 * Any missing or unreadable FBX fails softly so procedural fallback keeps the game running.
 */
export function preloadCharacterAssets(
  onProgress?: (progress: CharacterLoadProgress) => void,
): Promise<Map<CharacterModelId, CharacterModelTemplate>> {
  if (preloadPromise) return preloadPromise;

  const loader = new FBXLoader();
  const failed: CharacterModelId[] = [];
  let loadedCount = 0;

  preloadPromise = (async () => {
    await Promise.all(
      MODEL_IDS.map(async (id) => {
        try {
          const { group, url } = await fetchAndParseFbx(loader, MODEL_CANDIDATES[id]);
          const template = prepareFbxTemplate(id, url, group);
          templateCache.set(id, template);
        } catch (err) {
          failed.push(id);
          console.warn(
            `[CharacterAssetLoader] Falling back to procedural rig for "${id}":`,
            err instanceof Error ? err.message : err,
          );
        } finally {
          loadedCount++;
          onProgress?.({
            loaded: loadedCount,
            total: MODEL_IDS.length,
            currentId: id,
            failed: [...failed],
          });
        }
      }),
    );

    logStartupSummary(templateCache);
    return templateCache;
  })();

  return preloadPromise;
}

export function getCharacterTemplate(id: CharacterModelId): CharacterModelTemplate | null {
  return templateCache.get(id) ?? null;
}

export function hasAnyCharacterTemplates(): boolean {
  return templateCache.size > 0;
}

export function resolveModelIdForRole(
  role: CharacterRole,
  isKruKatering = false,
): CharacterModelId {
  if (isKruKatering) return 'chef';
  if (role === 'wo_staff') return 'wo';
  if (role === 'ibu_kepo') return 'ibu';
  return 'budi';
}

function getRelativeLuminance(color: THREE.Color): number {
  return 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
}

function getSkinHexForOptions(modelId: CharacterModelId, options: CharacterStyleOptions): number {
  const variant = options.variantIndex ?? 0;
  if (modelId === 'wo' || options.role === 'wo_staff') return 0xe8b087;
  if (modelId === 'ibu' || options.role === 'ibu_kepo') return 0xf0be99;
  if (modelId === 'chef' || options.isKruKatering) return 0xebb38b;
  if (options.role === 'player') return 0xeeb78e;
  return variant % 2 === 0 ? 0xe4a97f : 0xf2c4a0;
}

function getHairHexForOptions(modelId: CharacterModelId, options: CharacterStyleOptions): number {
  const variant = options.variantIndex ?? 0;
  if (modelId === 'wo') return 0x1b1716;
  if (modelId === 'ibu') return 0x221712;
  if (modelId === 'chef') return 0x261c16;
  if (options.role === 'guest_npc') {
    return [0x261a14, 0x3b2618, 0x1d1817][((variant % 3) + 3) % 3];
  }
  return 0x221712;
}

const GUEST_EXTRA_SHIRT_TINTS = [0xffffff, 0xfff8ee, 0xf2f7ff, 0xfff0f0, 0xf2fff4];
const IBU_GUEST_KEBAYA_TINTS = [0xffffff, 0xffe4df, 0xe8e2ff, 0xfff3d8];

export function getShoeHex(modelId: CharacterModelId, options: CharacterStyleOptions): number {
  if (modelId === 'wo') return 0x18181b;
  if (modelId === 'ibu') return 0xe8d5b7;
  if (modelId === 'chef') return 0x2a1f1b;
  return options.role === 'player' ? 0xf2efe9 : 0x2a1f1b;
}

/**
 * Injects a lightweight local-height shader split so the long Ibu dress shows the
 * Kebaya texture above the waist and the Batik Kain skirt texture below it.
 */
function applyBatikSkirtShader(mat: THREE.MeshStandardMaterial, _tint: number): void {
  const skirtTex = getIbuBatikSkirtTexture();
  mat.customProgramCacheKey = () => 'ibu_kebaya_batik_skirt_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.skirtMap = { value: skirtTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalH = position.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vLocalH;\nuniform sampler2D skirtMap;',
      )
      .replace(
        '#include <map_fragment>',
        `vec4 kebayaCol = texture2D( map, vMapUv );
        vec4 skirtCol = texture2D( skirtMap, vMapUv * vec2( 2.0, 1.0 ) );
        diffuseColor *= mix( kebayaCol, skirtCol, 1.0 - smoothstep( 1.02, 1.12, vLocalH ) );`,
      );
  };
}

function convertAndStyleMaterial(
  srcMat: THREE.Material,
  modelId: CharacterModelId,
  options: CharacterStyleOptions,
): THREE.MeshStandardMaterial {
  const rawName = (srcMat.name || '').trim();
  const lname = rawName.toLowerCase();
  const variant = options.variantIndex ?? 0;

  // Read original color (from MeshPhongMaterial / MeshLambertMaterial / MeshStandardMaterial)
  const srcColor =
    (srcMat as THREE.MeshPhongMaterial).color instanceof THREE.Color
      ? (srcMat as THREE.MeshPhongMaterial).color.clone()
      : new THREE.Color(0xcccccc);

  const stdMat = new THREE.MeshStandardMaterial({
    name: rawName,
    color: srcColor,
    roughness: 0.82,
    metalness: 0.0,
    flatShading: false,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  // 0. FOOTWEAR: never recolor shoe/boot/feet/sole slots into skin tone!
  if (/shoe|boot|feet|foot|sole|sneaker/.test(lname)) {
    stdMat.color.setHex(getShoeHex(modelId, options));
    stdMat.roughness = 0.5;
    stdMat.metalness = 0.05;
    return stdMat;
  }

  // Hatless Ibu-Ibu Kondangan safeguard: hide any leftover hat / tophat slot.
  if (modelId === 'ibu' && /hat/.test(lname)) {
    stdMat.visible = false;
    return stdMat;
  }

  // 1. SKIN: Only materials explicitly named skin/head get the warm skin recolor.
  if (lname.includes('skin') || lname.includes('head')) {
    if (getRelativeLuminance(srcColor) < 0.14) {
      stdMat.color.setHex(getSkinHexForOptions(modelId, options));
    }
    stdMat.roughness = 0.82;
    stdMat.metalness = 0.0;
    stdMat.emissive.copy(stdMat.color);
    stdMat.emissiveIntensity = 0.045;
    return stdMat;
  }

  // 2. FACE / EYES: Quaternius stylized FBX uses Face slot for the 2 oval eyes (originally white on black skin).
  // Once skin is warm matte peach, rich glossy dark espresso eyes look expressive and natural!
  if (lname.includes('face') || lname.includes('eye')) {
    if (modelId === 'wo') {
      stdMat.color.setHex(0x141720);
      stdMat.roughness = 0.16;
      stdMat.metalness = 0.35;
    } else {
      stdMat.color.setHex(0x21150f);
      stdMat.roughness = 0.2;
      stdMat.metalness = 0.08;
    }
    return stdMat;
  }

  // 3. HAIR: Cozy warm matte dark hair (prevent crushed pure-black or flat grey)
  if (lname.includes('hair')) {
    stdMat.color.setHex(getHairHexForOptions(modelId, options));
    stdMat.roughness = 0.68;
    stdMat.metalness = 0.04;
    return stdMat;
  }

  // 4. ROLE / MODEL SPECIFIC INDONESIAN WEDDING OUTFITS
  if (modelId === 'budi') {
    if (lname.includes('shirt') || lname.includes('torso') || lname.includes('clothes')) {
      const tex =
        options.role === 'player'
          ? getBudiBatikTexture()
          : getGuestBatikTexture(variant);
      stdMat.map = tex;
      const tintIdx = Math.floor(Math.abs(variant) / 3) % GUEST_EXTRA_SHIRT_TINTS.length;
      stdMat.color.setHex(options.role === 'player' ? 0xffffff : GUEST_EXTRA_SHIRT_TINTS[tintIdx]);
      stdMat.roughness = 0.82;
      stdMat.metalness = 0.0;
      stdMat.needsUpdate = true;
      return stdMat;
    }
    if (lname.includes('pants') || lname.includes('leg')) {
      stdMat.color.setHex(0x2b2b33);
      stdMat.roughness = 0.76;
      stdMat.metalness = 0.04;
      return stdMat;
    }
    if (lname.includes('belt')) {
      stdMat.color.setHex(0x4a2f1e);
      stdMat.roughness = 0.58;
      stdMat.metalness = 0.12;
      return stdMat;
    }
  } else if (modelId === 'ibu') {
    if (
      lname.includes('shirt') ||
      lname.includes('torso') ||
      lname.includes('dress') ||
      lname.includes('clothes')
    ) {
      const isBride = options.weddingOutfit === 'bride';
      stdMat.map = isBride ? getBrideKebayaTexture() : getIbuKebayaTexture();
      const tintIdx =
        options.role === 'ibu_kepo'
          ? 0
          : ((variant % IBU_GUEST_KEBAYA_TINTS.length) + IBU_GUEST_KEBAYA_TINTS.length) %
            IBU_GUEST_KEBAYA_TINTS.length;
      stdMat.color.setHex(isBride ? 0xffffff : IBU_GUEST_KEBAYA_TINTS[tintIdx]);
      stdMat.roughness = 0.82;
      stdMat.metalness = 0.0;
      applyBatikSkirtShader(stdMat, isBride ? 0xfff0cf : 0xffffff);
      stdMat.needsUpdate = true;
      return stdMat;
    }
    if (lname.includes('band')) {
      stdMat.color.setHex(0xd2a23c);
      stdMat.roughness = 0.4;
      stdMat.metalness = 0.5;
      return stdMat;
    }
    if (lname.includes('pants') || lname.includes('skirt')) {
      stdMat.map = getIbuBatikSkirtTexture();
      stdMat.color.setHex(0xffffff);
      stdMat.roughness = 0.82;
      stdMat.metalness = 0.0;
      stdMat.needsUpdate = true;
      return stdMat;
    }
    if (lname.includes('detail')) {
      stdMat.color.setHex(0xe8f0e4);
      stdMat.roughness = 0.72;
      stdMat.metalness = 0.04;
      return stdMat;
    }
    if (lname.includes('belt')) {
      stdMat.color.setHex(0xa8643c);
      stdMat.roughness = 0.62;
      stdMat.metalness = 0.14;
      return stdMat;
    }
    if (lname.includes('hat')) {
      // Elegant dark sanggul/kondangan headpiece with warm tone
      stdMat.color.setHex(0x2b1c15);
      stdMat.roughness = 0.65;
      stdMat.metalness = 0.06;
      return stdMat;
    }
  } else if (modelId === 'wo') {
    if (options.weddingOutfit === 'groom') {
      // Regal Cream-White & Gold Beskap / Jas Pengantin
      if (lname.includes('black') || lname.includes('suit')) {
        stdMat.color.setHex(0xf4ead0);
        stdMat.roughness = 0.72;
        stdMat.metalness = 0.02;
        return stdMat;
      }
      if (lname.includes('shirt')) {
        stdMat.color.setHex(0xffffff);
        return stdMat;
      }
      if (lname.includes('detail') || lname.includes('belt')) {
        stdMat.color.setHex(0xd2a23c);
        stdMat.roughness = 0.4;
        stdMat.metalness = 0.5;
        return stdMat;
      }
      if (lname.includes('pants')) {
        stdMat.color.setHex(0x1f2128);
        return stdMat;
      }
    }
    if (lname.includes('black') || lname.includes('suit') || lname.includes('pants')) {
      stdMat.color.setHex(0x222630);
      stdMat.roughness = 0.68;
      stdMat.metalness = 0.08;
      return stdMat;
    }
    if (lname.includes('shirt')) {
      stdMat.color.setHex(0xf7f5ef);
      stdMat.roughness = 0.72;
      stdMat.metalness = 0.02;
      return stdMat;
    }
    if (lname.includes('detail')) {
      stdMat.color.setHex(0x161922);
      stdMat.roughness = 0.56;
      stdMat.metalness = 0.12;
      return stdMat;
    }
    if (lname.includes('belt')) {
      stdMat.color.setHex(0x17181d);
      stdMat.roughness = 0.54;
      stdMat.metalness = 0.15;
      return stdMat;
    }
  } else if (modelId === 'chef') {
    if (lname.includes('darkclothes') || lname.includes('pants')) {
      stdMat.color.setHex(0x2b303a);
      stdMat.roughness = 0.76;
      stdMat.metalness = 0.04;
      return stdMat;
    }
    if (lname.includes('clothes') || lname.includes('shirt')) {
      stdMat.color.setHex(0xfbf9f4);
      stdMat.roughness = 0.72;
      stdMat.metalness = 0.02;
      return stdMat;
    }
    if (lname.includes('band')) {
      stdMat.color.setHex(0xa62e26);
      stdMat.roughness = 0.7;
      stdMat.metalness = 0.05;
      return stdMat;
    }
  }

  // Fallback for any other dark material slot so nothing crushes to pitch black
  if (getRelativeLuminance(stdMat.color) < 0.025) {
    stdMat.color.offsetHSL(0, 0, 0.12);
  }
  return stdMat;
}

/**
 * Clones a cached FBX template using SkeletonUtils.clone() (sharing GPU BufferGeometry
 * and CanvasTextures), applies normalized 1.55m scale/grounding/facing, converts all
 * materials to matte MeshStandardMaterial, and projects Indonesian Batik/Kebaya textures.
 */
export function cloneStyledCharacterModel(
  modelId: CharacterModelId,
  options: CharacterStyleOptions,
): {
  template: CharacterModelTemplate;
  container: THREE.Group;
  modelRoot: THREE.Group;
} | null {
  const template = getCharacterTemplate(modelId);
  if (!template) return null;

  const modelRoot = SkeletonUtils.clone(template.rawGroup) as THREE.Group;
  modelRoot.scale.setScalar(template.scaleFactor);
  modelRoot.position.set(0, template.yOffset, 0);
  if (template.facingFlipY !== 0) {
    modelRoot.rotation.y = template.facingFlipY;
  }

  modelRoot.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => convertAndStyleMaterial(m, modelId, options));
    } else if (mesh.material) {
      mesh.material = convertAndStyleMaterial(mesh.material, modelId, options);
    }
  });

  const container = new THREE.Group();
  container.name = `fbx_visual_${modelId}`;
  container.add(modelRoot);

  return { template, container, modelRoot };
}

/**
 * Live Mabar Identity Swap helper: re-tints or swaps the Guest Batik / Kebaya material
 * on an already-cloned FBX model without duplicating geometry or recreating the skeleton.
 */
export function retintCharacterMaterials(
  modelRoot: THREE.Object3D,
  modelId: CharacterModelId,
  variantIndex: number,
  isPlayer = false,
): void {
  modelRoot.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      const lname = (mat.name || '').toLowerCase();

      if (modelId === 'budi' && (lname.includes('shirt') || lname.includes('torso'))) {
        mat.map = isPlayer ? getBudiBatikTexture() : getGuestBatikTexture(variantIndex);
        const tintIdx = Math.floor(Math.abs(variantIndex) / 3) % GUEST_EXTRA_SHIRT_TINTS.length;
        mat.color.setHex(isPlayer ? 0xffffff : GUEST_EXTRA_SHIRT_TINTS[tintIdx]);
        mat.needsUpdate = true;
      } else if (
        modelId === 'ibu' &&
        (lname.includes('shirt') || lname.includes('dress') || lname.includes('clothes'))
      ) {
        mat.map = getIbuKebayaTexture();
        const tintIdx =
          ((variantIndex % IBU_GUEST_KEBAYA_TINTS.length) + IBU_GUEST_KEBAYA_TINTS.length) %
          IBU_GUEST_KEBAYA_TINTS.length;
        mat.color.setHex(IBU_GUEST_KEBAYA_TINTS[tintIdx]);
        mat.needsUpdate = true;
      }
    }
  });
}
