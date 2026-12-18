import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AnimationState, CharacterRole } from '../types/game.types';
import {
  getBudiBatikTexture,
  getFaceTexture,
  getGuestBatikTexture,
  getIbuBatikSkirtTexture,
  getIbuKebayaTexture,
  type FaceVariant,
} from './ProceduralTextures';
import { batchStaticGroup } from './GeometryBatcher';
import {
  cloneStyledCharacterModel,
  getCharacterTemplate,
  getShoeHex,
  retintCharacterMaterials,
  type CharacterModelId,
  type CharacterModelTemplate,
} from './CharacterAssetLoader';

export type CharacterDisguiseVisualId = 'batik_tamu' | 'kru_katering' | 'staff_wo';

export interface FbxBoneMap {
  body: THREE.Bone | null;
  hips: THREE.Bone | null;
  abdomen: THREE.Bone | null;
  torso: THREE.Bone | null;
  neck: THREE.Bone | null;
  head: THREE.Bone | null;
  leftShoulder: THREE.Bone | null;
  rightShoulder: THREE.Bone | null;
  leftUpperArm: THREE.Bone | null;
  leftLowerArm: THREE.Bone | null;
  leftHand: THREE.Bone | null;
  rightUpperArm: THREE.Bone | null;
  rightLowerArm: THREE.Bone | null;
  rightHand: THREE.Bone | null;
  leftUpperLeg: THREE.Bone | null;
  leftLowerLeg: THREE.Bone | null;
  rightUpperLeg: THREE.Bone | null;
  rightLowerLeg: THREE.Bone | null;
}

export interface FbxClipBinding {
  clip: THREE.AnimationClip;
  loopOnce: boolean;
  timeScale: number;
}

export interface FbxVisualInstance {
  modelId: CharacterModelId;
  container: THREE.Group;
  modelRoot: THREE.Group;
  template: CharacterModelTemplate;
  bones: FbxBoneMap;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  clipMap: Partial<Record<AnimationState, FbxClipBinding>>;
  torsoAnchor: THREE.Group;
  headAnchor: THREE.Group;
  rightHandAnchor: THREE.Group;
  leftHandAnchor: THREE.Group;
  beltKeyAnchor: THREE.Group;
  carryAnchor: THREE.Group;
}

export interface FbxRigController {
  active: FbxVisualInstance;
  swapDisguiseVisual(disguiseId: CharacterDisguiseVisualId): boolean;
  retintBatik(variantIndex: number): void;
  onVisualSwapped: (() => void) | null;
}

export interface CharacterJoints {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  heldItemSocket: THREE.Group;
  carrySocket: THREE.Group;
}

export interface CharacterRig extends CharacterJoints {
  role: CharacterRole;
  displayName: string;
  contactShadow: THREE.Mesh;
  keyRingMesh: THREE.Group | null;
  emoteProps: {
    phone: THREE.Group;
    fan: THREE.Group;
    plate: THREE.Group;
  };
  isFbxRig?: boolean;
  fbxController?: FbxRigController;
  setDisguiseVisual?(disguiseId: CharacterDisguiseVisualId): boolean;
  setBatikVariant?(variantIndex: number): void;
  setBodyVisible(visible: boolean): void;
  setJailKeyVisible(visible: boolean): void;
  clearHeldItem(): void;
}

export interface CharacterBuildOptions {
  weddingOutfit?: 'groom' | 'bride';
  variantIndex?: number;
  displayName?: string;
  isKruKatering?: boolean;
}

const customGltfCache = new Map<string, GLTF>();
let cachedContactShadowMat: THREE.MeshBasicMaterial | null = null;
let cachedContactShadowGeo: THREE.CircleGeometry | null = null;
let cachedEmotePropsTemplate: {
  phone: THREE.Group;
  fan: THREE.Group;
  plate: THREE.Group;
} | null = null;

/**
 * Optional hook for loading artist-authored CC0 .glb character models (e.g. Kenney / Quaternius)
 * in future content drops without rewriting the character animation or scene systems.
 */
export function loadCustomCharacterGLB(url: string): Promise<GLTF> {
  const cached = customGltfCache.get(url);
  if (cached) return Promise.resolve(cached);
  const loader = new GLTFLoader();
  return new Promise<GLTF>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        customGltfCache.set(url, gltf);
        resolve(gltf);
      },
      undefined,
      reject,
    );
  });
}

function createVinylMat(
  color: THREE.ColorRepresentation,
  roughness = 0.46,
  metalness = 0.03,
  map?: THREE.Texture,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    map: map ?? null,
  });
}

function createPlumpTorsoGeo(
  bottomR: number,
  midR: number,
  topR: number,
  height: number,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(bottomR * 0.9, 0.02),
    new THREE.Vector2(bottomR, height * 0.16),
    new THREE.Vector2(midR, height * 0.52),
    new THREE.Vector2(topR * 1.02, height * 0.84),
    new THREE.Vector2(topR * 0.8, height * 0.96),
    new THREE.Vector2(0.001, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft radial-gradient floor contact shadow so characters feel grounded on venue tiles.
 */
function createContactShadowMesh(): THREE.Mesh {
  if (!cachedContactShadowGeo) {
    cachedContactShadowGeo = new THREE.CircleGeometry(0.42, 20);
    cachedContactShadowGeo.rotateX(-Math.PI / 2);
  }
  if (!cachedContactShadowMat) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
      grad.addColorStop(0, 'rgba(38, 22, 10, 0.46)');
      grad.addColorStop(0.55, 'rgba(38, 22, 10, 0.2)');
      grad.addColorStop(1, 'rgba(38, 22, 10, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    cachedContactShadowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    });
  }
  const mesh = new THREE.Mesh(cachedContactShadowGeo, cachedContactShadowMat);
  mesh.position.y = 0.014;
  mesh.renderOrder = 1;
  return mesh;
}

function getEmoteProps(): { phone: THREE.Group; fan: THREE.Group; plate: THREE.Group } {
  if (!cachedEmotePropsTemplate) {
    const phoneRaw = new THREE.Group();
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(0.075, 0.14, 0.016, 2, 0.007),
      new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.28, metalness: 0.35 }),
    );
    const screen = new THREE.Mesh(
      new RoundedBoxGeometry(0.064, 0.12, 0.005, 1, 0.002),
      new THREE.MeshStandardMaterial({
        color: 0x76c7ff,
        emissive: 0x2e75a8,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      }),
    );
    screen.position.z = 0.008;
    phoneRaw.add(body, screen);

    const fanRaw = new THREE.Group();
    const bladeA = new THREE.MeshStandardMaterial({ color: 0xf4dca8, roughness: 0.45 });
    const bladeB = new THREE.MeshStandardMaterial({ color: 0xe6ab98, roughness: 0.45 });
    for (let i = -3; i <= 3; i++) {
      const b = new THREE.Mesh(
        new RoundedBoxGeometry(0.038, 0.17, 0.006, 1, 0.002),
        i % 2 === 0 ? bladeA : bladeB,
      );
      const a = i * 0.22;
      b.position.set(Math.sin(a) * 0.08, Math.cos(a) * 0.08, i * 0.001);
      b.rotation.z = -a;
      fanRaw.add(b);
    }

    const plateRaw = new THREE.Group();
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.1, 0.022, 14),
      new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.32 }),
    );
    const rice = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.6 }),
    );
    rice.scale.set(1.15, 0.55, 1.15);
    rice.position.set(-0.025, 0.022, 0);
    const rendang = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x5c2c16, roughness: 0.55 }),
    );
    rendang.position.set(0.044, 0.024, 0.02);
    plateRaw.add(dish, rice, rendang);

    cachedEmotePropsTemplate = {
      phone: batchStaticGroup(phoneRaw, { castShadow: false, receiveShadow: false }),
      fan: batchStaticGroup(fanRaw, { castShadow: false, receiveShadow: false }),
      plate: batchStaticGroup(plateRaw, { castShadow: false, receiveShadow: false }),
    };
  }

  return {
    phone: cachedEmotePropsTemplate.phone.clone(true),
    fan: cachedEmotePropsTemplate.fan.clone(true),
    plate: cachedEmotePropsTemplate.plate.clone(true),
  };
}

/**
 * Builds the cute, proportional 1:2.2 chibi-vinyl head with crisp glossy 3D eyes,
 * white catchlights, sculpted eyebrows, rosy cheeks, and snug properly-fitted hair
 * (NO floating spikes and NO bald egg foreheads!).
 */
function buildSculptedChibiHead(
  role: CharacterRole,
  variantIndex: number,
  skinHex: number,
  hairHex: number,
): THREE.Group {
  const raw = new THREE.Group();

  const faceVariant: FaceVariant =
    role === 'player'
      ? 'budi'
      : role === 'wo_staff'
        ? 'wo'
        : role === 'ibu_kepo'
          ? 'ibu'
          : variantIndex % 2 === 0
            ? 'guest_a'
            : 'guest_b';

  const faceMat = createVinylMat(0xffffff, 0.44, 0.02, getFaceTexture(faceVariant));
  const skinMat = createVinylMat(skinHex, 0.45, 0.02);
  const hairMat = createVinylMat(hairHex, 0.42, 0.04);
  const eyeMat = createVinylMat(0x21150f, 0.14, 0.08);
  const glintMat = createVinylMat(0xffffff, 0.08, 0.0);
  const goldMat = createVinylMat(0xe3b149, 0.25, 0.7);
  const darkFrameMat = createVinylMat(0x181a20, 0.16, 0.35);

  // Cute round chibi skull (rotated -PI/2 so rosy cheeks & warm shading face +Z!)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 18), faceMat);
  skull.rotation.y = -Math.PI / 2;
  skull.scale.set(0.99, 0.94, 1.01);
  skull.position.y = 0.28;
  raw.add(skull);

  // Soft neck join
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.12, 12), skinMat);
  neck.position.y = 0.03;
  raw.add(neck);

  // Cute side ears (+ pearl earrings for Ibu Kepo)
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), skinMat);
    ear.scale.set(0.75, 1.0, 0.72);
    ear.position.set(side * 0.31, 0.26, -0.01);
    raw.add(ear);

    if (role === 'ibu_kepo') {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), glintMat);
      pearl.position.set(side * 0.315, 0.185, 0.015);
      raw.add(pearl);
    }
  }

  // Cute button nose + cheerful smile
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skinMat);
  nose.scale.set(1.1, 0.85, 0.9);
  nose.position.set(0, 0.235, 0.315);
  raw.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.01, 6, 12, Math.PI),
    eyeMat,
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.175, 0.295);
  raw.add(smile);

  if (role === 'wo_staff') {
    // Sleek dark security sunglasses + specular highlight + tactical earpiece
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new RoundedBoxGeometry(0.145, 0.088, 0.034, 2, 0.012), darkFrameMat);
      lens.position.set(side * 0.108, 0.295, 0.305);
      lens.rotation.y = side * -0.15;
      raw.add(lens);

      const shine = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.008), glintMat);
      shine.position.set(side * 0.108 - 0.02, 0.315, 0.324);
      shine.rotation.z = 0.35;
      raw.add(shine);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 0.024), darkFrameMat);
    bridge.position.set(0, 0.305, 0.312);
    raw.add(bridge);

    const earpiece = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.075, 0.032, 2, 0.008), goldMat);
    earpiece.position.set(0.32, 0.22, 0.01);
    raw.add(earpiece);
  } else {
    // Glossy 3D oval chibi eyes + twin catchlights + sculpted eyebrows!
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), eyeMat);
      eye.scale.set(0.92, 1.12, 0.56);
      eye.position.set(side * 0.105, 0.285, 0.292);
      raw.add(eye);

      const glintBig = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), glintMat);
      glintBig.position.set(side * 0.105 + 0.016, 0.306, 0.321);
      raw.add(glintBig);

      const glintSmall = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 5), glintMat);
      glintSmall.position.set(side * 0.105 - 0.016, 0.266, 0.318);
      raw.add(glintSmall);

      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.064, 4, 8), hairMat);
      brow.rotation.z = Math.PI / 2 + side * -0.14;
      brow.rotation.y = side * -0.18;
      brow.position.set(side * 0.108, 0.365, 0.285);
      raw.add(brow);
    }
  }

  // SNUG PROPERLY-FITTED HAIR HELMET (wraps smoothly around crown, temples, and upper brow!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.342, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.63),
    hairMat,
  );
  hairCap.position.set(0, 0.295, -0.025);
  hairCap.rotation.x = -0.22;
  raw.add(hairCap);

  // Back & side hair shell hugging behind the ears cleanly
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.336, 20, 14, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.44),
    hairMat,
  );
  backHair.position.set(0, 0.275, -0.055);
  backHair.scale.set(1.0, 0.96, 0.95);
  raw.add(backHair);

  // Side temple sideburns framing both cheeks snugly
  for (const side of [-1, 1]) {
    const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 6, 10), hairMat);
    sideLock.position.set(side * 0.275, 0.31, 0.08);
    sideLock.rotation.z = side * 0.18;
    sideLock.rotation.x = -0.14;
    raw.add(sideLock);
  }

  if (role === 'player') {
    // Budi's signature cute layered bangs seated tightly across the forehead!
    const bangSpecs: Array<[number, number, number, number, number, number]> = [
      [-0.14, 0.445, 0.215, 0.072, 0.095, 0.28],
      [-0.04, 0.465, 0.235, 0.082, 0.11, 0.1],
      [0.07, 0.46, 0.23, 0.08, 0.105, -0.14],
      [0.16, 0.435, 0.20, 0.068, 0.09, -0.32],
    ];
    for (const [bx, by, bz, br, bl, rz] of bangSpecs) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(br, bl, 6, 10), hairMat);
      lock.position.set(bx, by, bz);
      lock.rotation.set(0.45, 0, rz);
      lock.scale.set(1.05, 1.0, 0.72);
      raw.add(lock);
    }
  } else if (role === 'wo_staff') {
    // Slick combed executive side-swept crest seated flush on hair cap
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), hairMat);
    sweep.scale.set(1.18, 0.46, 0.92);
    sweep.position.set(0.03, 0.54, 0.05);
    sweep.rotation.z = -0.12;
    raw.add(sweep);
  } else if (role === 'ibu_kepo') {
    // Classic Ibu Kepo Indonesian Sanggul bun tucked snugly at back + golden hairpin + soft side waves!
    const sanggul = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 14), hairMat);
    sanggul.scale.set(1.06, 0.92, 0.86);
    sanggul.position.set(0, 0.30, -0.34);
    raw.add(sanggul);

    const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), goldMat);
    hairpin.rotation.z = Math.PI / 2 - 0.22;
    hairpin.position.set(0, 0.39, -0.33);
    raw.add(hairpin);

    for (const side of [-1, 1]) {
      const wave = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), hairMat);
      wave.scale.set(0.85, 0.95, 1.08);
      wave.position.set(side * 0.21, 0.43, 0.14);
      raw.add(wave);
    }
  } else {
    // Clean parted guest hair fringe seated flush on forehead
    const fringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 6, 10), hairMat);
    fringe.rotation.set(0.32, 0, Math.PI / 2 - 0.16);
    fringe.position.set(-0.02, 0.465, 0.215);
    fringe.scale.set(1.0, 1.0, 0.68);
    raw.add(fringe);
  }

  return batchStaticGroup(raw, { castShadow: true, receiveShadow: true });
}

/**
 * Builds an articulated 2-segment chibi arm:
 *   Shoulder -> UpperArm (sleeve) -> Elbow -> Forearm + Cute Chibi Hand + Thumb
 */
function buildArticulatedArm(
  side: -1 | 1,
  sleeveMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial,
  longSleeve: boolean,
): { shoulder: THREE.Group; elbow: THREE.Group } {
  const shoulder = new THREE.Group();
  shoulder.name = side === -1 ? 'leftShoulder' : 'rightShoulder';

  // Upper Arm (centered below shoulder pivot down to elbow at y = -0.16)
  const upperRaw = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), sleeveMat);
  upperRaw.add(cap);
  const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.072, 0.16, 12), sleeveMat);
  upperTube.position.y = -0.08;
  upperRaw.add(upperTube);
  shoulder.add(batchStaticGroup(upperRaw, { castShadow: true, receiveShadow: true }));

  // Elbow Pivot (child of Shoulder at y = -0.16)
  const elbow = new THREE.Group();
  elbow.name = side === -1 ? 'leftElbow' : 'rightElbow';
  elbow.position.set(0, -0.16, 0);
  shoulder.add(elbow);

  const lowerMat = longSleeve ? sleeveMat : skinMat;
  const lowerRaw = new THREE.Group();

  // Smooth rounded elbow ball so bending NEVER shows gaps!
  const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.071, 12, 10), lowerMat);
  lowerRaw.add(elbowJoint);

  // Forearm segment
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.145, 12), lowerMat);
  forearm.position.y = -0.075;
  lowerRaw.add(forearm);

  // Cute rounded vinyl chibi hand + thumb
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), skinMat);
  hand.scale.set(0.96, 0.92, 1.06);
  hand.position.y = -0.165;
  lowerRaw.add(hand);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.028, 4, 8), skinMat);
  thumb.position.set(-side * 0.044, -0.15, 0.036);
  thumb.rotation.z = side * 0.65;
  lowerRaw.add(thumb);

  elbow.add(batchStaticGroup(lowerRaw, { castShadow: true, receiveShadow: true }));
  return { shoulder, elbow };
}

/**
 * Builds an articulated 2-segment chibi leg:
 *   Hip -> Thigh -> Knee -> Shin + Rounded Chibi Shoe
 */
function buildArticulatedLeg(
  side: -1 | 1,
  thighMat: THREE.MeshStandardMaterial,
  shoeMat: THREE.MeshStandardMaterial,
): { hip: THREE.Group; knee: THREE.Group } {
  const hip = new THREE.Group();
  hip.name = side === -1 ? 'leftHip' : 'rightHip';

  // Thigh (from hip pivot down to knee at y = -0.18)
  const thighRaw = new THREE.Group();
  const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), thighMat);
  thighRaw.add(hipBall);
  const thighTube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.18, 12), thighMat);
  thighTube.position.y = -0.09;
  thighRaw.add(thighTube);
  hip.add(batchStaticGroup(thighRaw, { castShadow: true, receiveShadow: true }));

  // Knee Pivot (child of Hip at y = -0.18)
  const knee = new THREE.Group();
  knee.name = side === -1 ? 'leftKnee' : 'rightKnee';
  knee.position.set(0, -0.18, 0);
  hip.add(knee);

  const shinRaw = new THREE.Group();
  const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.079, 12, 10), thighMat);
  shinRaw.add(kneeBall);
  const shinTube = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.068, 0.16, 12), thighMat);
  shinTube.position.y = -0.08;
  shinRaw.add(shinTube);

  // Cute chunky chibi shoe
  const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.084, 14, 10), shoeMat);
  shoe.scale.set(0.95, 0.64, 1.38);
  shoe.position.set(0, -0.185, 0.032);
  shinRaw.add(shoe);

  knee.add(batchStaticGroup(shinRaw, { castShadow: true, receiveShadow: true }));
  return { hip, knee };
}

/**
 * Instantiates a character rig: uses preloaded Quaternius animated FBX models when available,
 * and gracefully falls back to the articulated procedural chibi builder if any FBX is missing.
 */
export function createCharacter(
  role: CharacterRole,
  options: CharacterBuildOptions = {},
): CharacterRig {
  const fbxRig = tryCreateFbxCharacter(role, options);
  if (fbxRig) {
    return fbxRig;
  }
  return createProceduralCharacter(role, options);
}

function findBoneByKeywords(
  bones: readonly THREE.Bone[],
  keywords: readonly string[],
  excludeEnd = true,
): THREE.Bone | null {
  // Exact match pass first
  for (const kw of keywords) {
    const exact = bones.find((b) => b.name.toLowerCase() === kw);
    if (exact) return exact;
  }
  // Substring match pass
  for (const kw of keywords) {
    const match = bones.find((b) => {
      const n = b.name.toLowerCase();
      if (excludeEnd && n.endsWith('_end')) return false;
      return n.includes(kw);
    });
    if (match) return match;
  }
  return null;
}

function mapFbxBones(modelRoot: THREE.Object3D): FbxBoneMap {
  const bones: THREE.Bone[] = [];
  modelRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones.push(obj as THREE.Bone);
    }
  });

  return {
    body: findBoneByKeywords(bones, ['body', 'root']),
    hips: findBoneByKeywords(bones, ['hips', 'pelvis']),
    abdomen: findBoneByKeywords(bones, ['abdomen', 'spine1', 'spine']),
    torso: findBoneByKeywords(bones, ['torso', 'chest', 'spine2', 'spine1', 'spine']),
    neck: findBoneByKeywords(bones, ['neck']),
    head: findBoneByKeywords(bones, ['head']),
    leftShoulder: findBoneByKeywords(bones, ['shoulderl', 'leftshoulder', 'shoulder.l', 'shoulder_l']),
    rightShoulder: findBoneByKeywords(bones, ['shoulderr', 'rightshoulder', 'shoulder.r', 'shoulder_r']),
    leftUpperArm: findBoneByKeywords(bones, ['upperarml', 'leftarm', 'upper_arm.l', 'arm.l']),
    leftLowerArm: findBoneByKeywords(bones, ['lowerarml', 'leftforearm', 'forearm.l', 'lower_arm.l']),
    leftHand: findBoneByKeywords(bones, ['fistl', 'lefthand', 'hand.l', 'hand_l', 'wrist.l', 'lowerarml']),
    rightUpperArm: findBoneByKeywords(bones, ['upperarmr', 'rightarm', 'upper_arm.r', 'arm.r']),
    rightLowerArm: findBoneByKeywords(bones, ['lowerarmr', 'rightforearm', 'forearm.r', 'lower_arm.r']),
    rightHand: findBoneByKeywords(bones, ['fistr', 'righthand', 'hand.r', 'hand_r', 'wrist.r', 'lowerarmr']),
    leftUpperLeg: findBoneByKeywords(bones, ['upperlegl', 'leftupleg', 'thigh.l', 'upper_leg.l']),
    leftLowerLeg: findBoneByKeywords(bones, ['lowerlegl', 'leftleg', 'shin.l', 'calf.l', 'lower_leg.l']),
    rightUpperLeg: findBoneByKeywords(bones, ['upperlegr', 'rightupleg', 'thigh.r', 'upper_leg.r']),
    rightLowerLeg: findBoneByKeywords(bones, ['lowerlegr', 'rightleg', 'shin.r', 'calf.r', 'lower_leg.r']),
  };
}

function findMatchingClip(
  clips: readonly THREE.AnimationClip[],
  keywords: readonly string[],
  avoidKeywords: readonly string[] = [],
): THREE.AnimationClip | null {
  const shortName = (c: THREE.AnimationClip): string => {
    const idx = c.name.lastIndexOf('|');
    return (idx >= 0 ? c.name.slice(idx + 1) : c.name).toLowerCase();
  };

  for (const kw of keywords) {
    const exact = clips.find((c) => shortName(c) === kw);
    if (exact) return exact;
  }
  for (const kw of keywords) {
    const match = clips.find((c) => {
      const sn = shortName(c);
      if (!sn.includes(kw)) return false;
      for (const bad of avoidKeywords) {
        if (sn.includes(bad)) return false;
      }
      return true;
    });
    if (match) return match;
  }
  return null;
}

const loggedClipMapModels = new Set<CharacterModelId>();

function buildFbxClipMap(
  clips: readonly THREE.AnimationClip[],
  modelId: CharacterModelId,
): Partial<Record<AnimationState, FbxClipBinding>> {
  const idleClip = findMatchingClip(clips, ['idle', 'breath', 'stand']) ?? clips[0] ?? null;
  const walkClip = findMatchingClip(clips, ['walk'], ['carry']) ?? idleClip;
  const runClip = findMatchingClip(clips, ['run', 'sprint', 'jog'], ['carry']) ?? walkClip;
  const carryWalkClip = findMatchingClip(clips, ['walk_carry', 'run_carry', 'carry']) ?? walkClip;
  const sitClip = findMatchingClip(clips, ['sitdown', 'sit']);
  const yesClip = findMatchingClip(clips, ['yes']) ?? idleClip;
  // Held-prop emotes drive the right arm via real clips so phone/fan stay gripped in hand
  const phoneClip = findMatchingClip(clips, ['interact', 'shoot_onehanded']) ?? idleClip;
  const eatClip = findMatchingClip(clips, ['interact', 'pickup']) ?? idleClip;
  const poseClip = findMatchingClip(clips, ['victory', 'wave', 'cheer']) ?? idleClip;
  const waveClip = findMatchingClip(clips, ['wave']);
  const fanClip = waveClip ?? findMatchingClip(clips, ['victory', 'no']) ?? idleClip;
  const danceClip = findMatchingClip(clips, ['jump', 'victory', 'wave']) ?? idleClip;
  const carriedClip = findMatchingClip(clips, ['defeat', 'jump']) ?? idleClip;
  const stunnedClip = findMatchingClip(clips, ['recievehit', 'receivehit', 'defeat']) ?? idleClip;
  const whistleClip = findMatchingClip(clips, ['whistle', 'shoot_onehanded', 'interact']) ?? idleClip;

  const map: Partial<Record<AnimationState, FbxClipBinding>> = {};
  const bind = (
    st: AnimationState,
    clip: THREE.AnimationClip | null,
    loopOnce = false,
    timeScale = 1.0,
  ) => {
    if (clip) map[st] = { clip, loopOnce, timeScale };
  };

  bind('idle', idleClip, false, 1.0);
  bind('walk', walkClip, false, 1.08);
  bind('sneak', walkClip, false, 0.72);
  bind('panic', runClip, false, 1.15);
  bind('carrying', carryWalkClip, false, 0.96);
  if (sitClip) bind('sit', sitClip, true, 1.0);
  else bind('sit', idleClip, false, 1.0);
  bind('nod', yesClip, false, 1.0);
  bind('phone', phoneClip, false, phoneClip && /shoot/i.test(phoneClip.name) ? 0.35 : 1.0);
  bind('pose', poseClip, false, 0.85);
  bind('fan', fanClip, false, waveClip ? 1.4 : /victory/i.test(fanClip?.name ?? '') ? 1.3 : 1.0);
  bind('eat', eatClip, false, eatClip && /pickup/i.test(eatClip.name) ? 0.85 : 1.0);
  bind('dance', danceClip, false, 1.2);
  bind('whistle', whistleClip, false, 0.85);
  bind('carried', carriedClip, false, 1.15);
  bind('stunned', stunnedClip, false, 0.9);

  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === '1' &&
    !loggedClipMapModels.has(modelId)
  ) {
    loggedClipMapModels.add(modelId);
    const rows = (Object.keys(map) as AnimationState[]).map((st) => {
      const b = map[st]!;
      return {
        state: st,
        clip: b.clip.name,
        loop: b.loopOnce ? 'LoopOnce+Clamp' : 'LoopRepeat',
        timeScale: b.timeScale,
      };
    });
    console.groupCollapsed(`[CharacterFactory] Final FBX Clip Mapping Table (${modelId})`);
    console.table(rows);
    console.groupEnd();
  }

  return map;
}

function createGoldenKeyRingMesh(): THREE.Group {
  const kr = new THREE.Group();
  kr.name = 'wo_jail_keyring';

  const keyGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffd84d,
    emissive: 0x996200,
    emissiveIntensity: 0.42,
    roughness: 0.2,
    metalness: 0.85,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), keyGoldMat);
  ring.castShadow = false;
  ring.receiveShadow = false;
  kr.add(ring);

  for (let k = 0; k < 2; k++) {
    const keyGroup = new THREE.Group();
    keyGroup.position.set((k - 0.5) * 0.04, -0.055, k * 0.015);
    keyGroup.rotation.z = k === 0 ? 0.22 : -0.24;

    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 6, 10), keyGoldMat);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.095, 0.01), keyGoldMat);
    blade.position.y = -0.06;
    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.01), keyGoldMat);
    tooth1.position.set(0.014, -0.085, 0);
    const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.01), keyGoldMat);
    tooth2.position.set(0.012, -0.105, 0);
    keyGroup.add(bow, blade, tooth1, tooth2);
    keyGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    kr.add(keyGroup);
  }
  return kr;
}

function buildFbxWoHeadAccessories(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fbx_wo_accessories';

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x141720,
    roughness: 0.16,
    metalness: 0.42,
  });
  const glintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.0,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b149,
    roughness: 0.24,
    metalness: 0.75,
  });

  // Sleek dark security sunglasses sitting cleanly across the FBX eyes (+Z front)
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.068, 0.024, 2, 0.009), darkMat);
    lens.position.set(side * 0.082, 0.225, 0.232);
    lens.rotation.y = side * -0.14;
    g.add(lens);

    const shine = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.006), glintMat);
    shine.position.set(side * 0.082 - 0.016, 0.24, 0.246);
    shine.rotation.z = 0.35;
    g.add(shine);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.02), darkMat);
  bridge.position.set(0, 0.232, 0.236);
  g.add(bridge);

  // Golden tactical security earpiece on right ear (-X when facing +Z)
  const earpiece = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.068, 0.028, 2, 0.007), goldMat);
  earpiece.position.set(-0.225, 0.185, 0.01);
  g.add(earpiece);

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return g;
}

function buildFbxChefToqueAccessory(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fbx_chef_toque';

  const capMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.02,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    roughness: 0.62,
    metalness: 0.02,
  });

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.195, 0.09, 14), bandMat);
  band.position.set(0, 0.45, -0.01);
  g.add(band);

  const puffCenter = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), capMat);
  puffCenter.scale.set(1.08, 0.78, 1.04);
  puffCenter.position.set(0, 0.56, -0.01);
  g.add(puffCenter);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), capMat);
    lobe.position.set(Math.cos(a) * 0.105, 0.555, -0.01 + Math.sin(a) * 0.105);
    g.add(lobe);
  }

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return g;
}

const shoeGeoCache = new Map<string, THREE.BufferGeometry>();
const shoeMatCache = new Map<number, THREE.MeshStandardMaterial>();

function getShoeGeometry(): THREE.BufferGeometry {
  let geo = shoeGeoCache.get('shoe');
  if (!geo) {
    // Compact stylized shoe: rounded sole block + toe cap (meters, toe pointing +Z)
    const sole = new RoundedBoxGeometry(0.105, 0.07, 0.25, 3, 0.03);
    geo = sole;
    shoeGeoCache.set('shoe', geo);
  }
  return geo;
}

function getShoeMaterial(hex: number): THREE.MeshStandardMaterial {
  let mat = shoeMatCache.get(hex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0.06 });
    shoeMatCache.set(hex, mat);
  }
  return mat;
}

/**
 * Mounts compact stylized shoes onto the lower-leg tip bones (bind-pose aligned) so EVERY
 * Quaternius character visibly wears proper footwear (the pack merges feet into the Skin slot).
 */
function attachFbxShoes(
  container: THREE.Object3D,
  bones: FbxBoneMap,
  shoeHex: number,
): void {
  container.updateMatrixWorld(true);
  const targets = [bones.leftLowerLeg, bones.rightLowerLeg];
  const worldPos = new THREE.Vector3();
  const worldQuat = new THREE.Quaternion();
  const worldScale = new THREE.Vector3();

  for (const bone of targets) {
    if (!bone) continue;
    const tip = bone.children.find((c) => (c as THREE.Bone).isBone) ?? bone;
    tip.getWorldPosition(worldPos);
    bone.getWorldQuaternion(worldQuat);
    bone.getWorldScale(worldScale);

    const target = worldPos.clone();
    target.y = Math.max(target.y, 0) + 0.035;
    target.z += 0.065;

    const mesh = new THREE.Mesh(getShoeGeometry(), getShoeMaterial(shoeHex));
    mesh.name = 'fbx_shoe';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;

    const holder = new THREE.Group();
    holder.name = 'fbx_shoe_holder';
    holder.position.copy(bone.worldToLocal(target));
    holder.quaternion.copy(worldQuat).invert();
    holder.scale.setScalar(1 / Math.max(worldScale.y, 0.0001));
    holder.add(mesh);
    bone.add(holder);
  }
}

/**
 * Feminine Ibu-Ibu Kondangan facial details: lentik eyelashes, rosy blush, coral lips,
 * pearl earrings, and a sculpted sanggul bun with golden tusuk konde.
 */
function buildFbxIbuFeminineDetails(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fbx_ibu_feminine';

  const lashMat = new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.5 });
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xff8ea4,
    roughness: 0.9,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xe0566a, roughness: 0.35 });
  const pearlMat = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.12, metalness: 0.25 });
  const bunMat = new THREE.MeshStandardMaterial({ color: 0x2b1a12, roughness: 0.7 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.25, metalness: 0.75 });

  for (const side of [-1, 1]) {
    // Curved lentik lashes fanning from the outer upper corner of each eye
    for (let i = 0; i < 3; i++) {
      const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.045, 3, 6), lashMat);
      lash.position.set(side * (0.155 + i * 0.012), 0.268 + i * 0.016, 0.205 - i * 0.004);
      lash.rotation.z = -side * (0.65 + i * 0.35);
      lash.rotation.y = side * 0.5;
      g.add(lash);
    }

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), blushMat);
    blush.scale.set(1.2, 0.7, 0.25);
    blush.position.set(side * 0.135, 0.15, 0.19);
    blush.rotation.y = side * 0.55;
    g.add(blush);

    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), pearlMat);
    pearl.position.set(side * 0.243, 0.12, 0.0);
    g.add(pearl);
  }

  const lips = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0085, 6, 14, Math.PI), lipMat);
  lips.rotation.z = Math.PI;
  lips.position.set(0, 0.105, 0.2);
  g.add(lips);

  const sanggul = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), bunMat);
  sanggul.scale.set(1.05, 0.9, 0.85);
  sanggul.position.set(0, 0.36, -0.245);
  g.add(sanggul);

  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), goldMat);
  pin.rotation.z = Math.PI / 2 - 0.22;
  pin.position.set(0, 0.4, -0.25);
  g.add(pin);

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return g;
}

function buildFbxPeciAccessory(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fbx_groom_peci';
  const peciMat = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b149, roughness: 0.3, metalness: 0.7 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.215, 0.11, 18), peciMat);
  cap.position.set(0, 0.5, 0.0);
  g.add(cap);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.008, 6, 20), goldMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.set(0, 0.455, 0.0);
  g.add(trim);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return g;
}

function buildFbxBrideCrownAndVeil(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fbx_bride_siger_veil';
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe9b94a, roughness: 0.22, metalness: 0.82 });
  const veilMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Golden Siger / Mahkota Pengantin: arched band with rising spires
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 8, 20, Math.PI), goldMat);
  band.position.set(0, 0.42, 0.02);
  band.rotation.set(-0.15, 0, 0);
  g.add(band);
  for (let i = -2; i <= 2; i++) {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.03 - Math.abs(i) * 0.004, 0.12 - Math.abs(i) * 0.02, 6), goldMat);
    const a = Math.PI / 2 + i * 0.5;
    spire.position.set(Math.cos(a) * 0.22, 0.42 + Math.sin(a) * 0.22 + 0.03, 0.02);
    spire.rotation.z = -i * 0.5;
    g.add(spire);
  }

  // Translucent white bridal kerudung draping behind the head
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.95), veilMat);
  veil.position.set(0, 0.0, -0.285);
  veil.rotation.x = 0.12;
  g.add(veil);
  const veilTop = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), veilMat);
  veilTop.position.set(0, 0.5, -0.12);
  veilTop.rotation.x = -1.0;
  g.add(veilTop);

  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return g;
}

function buildFbxVisualInstance(
  modelId: CharacterModelId,
  role: CharacterRole,
  variantIndex: number,
  isKruKatering: boolean,
  weddingOutfit?: 'groom' | 'bride',
): FbxVisualInstance | null {
  const cloned = cloneStyledCharacterModel(modelId, {
    role,
    variantIndex,
    isKruKatering,
    weddingOutfit,
  });
  if (!cloned) return null;

  const { template, container, modelRoot } = cloned;
  const bones = mapFbxBones(modelRoot);
  const inv = template.invBoneScale;

  // Every character wears proper shoes (bind-pose aligned on the lower-leg tips)
  attachFbxShoes(
    container,
    bones,
    getShoeHex(modelId, { role, variantIndex, isKruKatering, weddingOutfit }),
  );

  // Compensated 1.0 world-meter anchors mounted directly on real FBX skeleton bones!
  const torsoAnchor = new THREE.Group();
  torsoAnchor.name = 'fbx_torso_anchor';
  if (bones.torso) {
    torsoAnchor.scale.setScalar(inv);
    // Offset slightly down & back so existing chest badge / pocket bulge positions land flush on chest
    torsoAnchor.position.set(0, -0.22 * inv, -0.10 * inv);
    bones.torso.add(torsoAnchor);
  } else {
    torsoAnchor.position.set(0, 0.48, -0.1);
    container.add(torsoAnchor);
  }

  const headAnchor = new THREE.Group();
  headAnchor.name = 'fbx_head_anchor';
  if (bones.head) {
    headAnchor.scale.setScalar(inv);
    bones.head.add(headAnchor);
  } else {
    headAnchor.position.set(0, 1.0, 0);
    container.add(headAnchor);
  }

  // Right Hand anchor (FistR local Y points downward -> rotate Z by PI so props sit upright!)
  const rightHandAnchor = new THREE.Group();
  rightHandAnchor.name = 'fbx_right_hand_anchor';
  if (bones.rightHand) {
    rightHandAnchor.scale.setScalar(inv);
    rightHandAnchor.position.set(0, 0.12 * inv, 0.04 * inv);
    rightHandAnchor.rotation.z = Math.PI;
    bones.rightHand.add(rightHandAnchor);
  } else {
    rightHandAnchor.position.set(-0.24, 0.56, 0.14);
    container.add(rightHandAnchor);
  }

  const leftHandAnchor = new THREE.Group();
  leftHandAnchor.name = 'fbx_left_hand_anchor';
  if (bones.leftHand) {
    leftHandAnchor.scale.setScalar(inv);
    leftHandAnchor.position.set(0, 0.12 * inv, 0.04 * inv);
    leftHandAnchor.rotation.z = Math.PI;
    bones.leftHand.add(leftHandAnchor);
  } else {
    leftHandAnchor.position.set(0.24, 0.56, 0.14);
    container.add(leftHandAnchor);
  }

  // Rear-Right Hips belt anchor for Staff WO golden Jail Key Ring
  const beltKeyAnchor = new THREE.Group();
  beltKeyAnchor.name = 'fbx_belt_key_anchor';
  if (bones.hips) {
    beltKeyAnchor.scale.setScalar(inv);
    // Facing +Z => character's right side is -X, rear is -Z
    beltKeyAnchor.position.set(-0.15 * inv, 0.04 * inv, -0.14 * inv);
    bones.hips.add(beltKeyAnchor);
  } else {
    beltKeyAnchor.position.set(-0.15, 0.46, -0.14);
    container.add(beltKeyAnchor);
  }

  // Upper Shoulder / Torso carry anchor for WO carrying caught Penyusup
  const carryAnchor = new THREE.Group();
  carryAnchor.name = 'fbx_carry_anchor';
  if (bones.torso) {
    carryAnchor.scale.setScalar(inv);
    carryAnchor.position.set(0.10 * inv, 0.36 * inv, 0.02 * inv);
    bones.torso.add(carryAnchor);
  } else {
    carryAnchor.position.set(0.10, 1.07, 0.02);
    container.add(carryAnchor);
  }

  // Attach lightweight role-signature accessories directly onto FBX bones
  if (modelId === 'wo' && weddingOutfit === 'groom') {
    headAnchor.add(buildFbxPeciAccessory());
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe3b149,
      roughness: 0.28,
      metalness: 0.72,
    });
    for (let i = 0; i < 3; i++) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), goldMat);
      button.position.set(0, 0.34 - i * 0.07, 0.235);
      button.castShadow = false;
      button.receiveShadow = false;
      torsoAnchor.add(button);
    }
  } else if (modelId === 'wo') {
    headAnchor.add(buildFbxWoHeadAccessories());
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe3b149,
      roughness: 0.28,
      metalness: 0.72,
    });
    const lapelPin = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.044, 0.016, 1, 0.004), goldMat);
    lapelPin.position.set(0.095, 0.31, 0.23);
    lapelPin.castShadow = false;
    lapelPin.receiveShadow = false;
    torsoAnchor.add(lapelPin);
  } else if (modelId === 'chef') {
    headAnchor.add(buildFbxChefToqueAccessory());
  } else if (modelId === 'ibu') {
    headAnchor.add(buildFbxIbuFeminineDetails());
    if (weddingOutfit === 'bride') {
      headAnchor.add(buildFbxBrideCrownAndVeil());
    }
  }

  const mixer = new THREE.AnimationMixer(modelRoot);
  const clipMap = buildFbxClipMap(template.clips, modelId);
  const actions = new Map<string, THREE.AnimationAction>();

  return {
    modelId,
    container,
    modelRoot,
    template,
    bones,
    mixer,
    actions,
    clipMap,
    torsoAnchor,
    headAnchor,
    rightHandAnchor,
    leftHandAnchor,
    beltKeyAnchor,
    carryAnchor,
  };
}

function chooseInitialModelId(
  role: CharacterRole,
  options: CharacterBuildOptions,
): CharacterModelId {
  if (options.isKruKatering) return 'chef';
  if (role === 'wo_staff') return 'wo';
  if (role === 'ibu_kepo') return 'ibu';
  // Give 1/3 of non-katering ambient guests female Kebaya silhouette (char_ibu)
  if (role === 'guest_npc' && options.variantIndex === 2 && getCharacterTemplate('ibu')) {
    return 'ibu';
  }
  return 'budi';
}

function tryCreateFbxCharacter(
  role: CharacterRole,
  options: CharacterBuildOptions,
): CharacterRig | null {
  const variantIndex = options.variantIndex ?? 0;
  const displayName = options.displayName ?? role;
  const isKruKatering = Boolean(options.isKruKatering);

  const initialModelId = chooseInitialModelId(role, options);
  const baseVisual = buildFbxVisualInstance(
    initialModelId,
    role,
    variantIndex,
    isKruKatering,
    options.weddingOutfit,
  );
  if (!baseVisual) return null;

  const root = new THREE.Group();
  root.name = `char_${role}_${displayName}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'body_pivot';
  root.add(bodyPivot);

  const contactShadow = createContactShadowMesh();
  root.add(contactShadow);

  bodyPivot.add(baseVisual.container);

  // Shared gameplay socket containers — reparented cleanly onto whichever FBX disguise visual is active!
  const hips = new THREE.Group();
  hips.name = 'hips';
  const torso = new THREE.Group();
  torso.name = 'spine_torso';
  const head = new THREE.Group();
  head.name = 'head';

  const leftShoulder = new THREE.Group();
  leftShoulder.name = 'leftShoulder';
  const leftElbow = new THREE.Group();
  leftElbow.name = 'leftElbow';
  const rightShoulder = new THREE.Group();
  rightShoulder.name = 'rightShoulder';
  const rightElbow = new THREE.Group();
  rightElbow.name = 'rightElbow';
  const leftHip = new THREE.Group();
  leftHip.name = 'leftHip';
  const leftKnee = new THREE.Group();
  leftKnee.name = 'leftKnee';
  const rightHip = new THREE.Group();
  rightHip.name = 'rightHip';
  const rightKnee = new THREE.Group();
  rightKnee.name = 'rightKnee';

  const heldItemSocket = new THREE.Group();
  heldItemSocket.name = 'held_item_socket';
  heldItemSocket.position.set(0, 0.02, 0.04);

  const carrySocket = new THREE.Group();
  carrySocket.name = 'wo_carry_socket';

  const emoteProps = getEmoteProps();
  // ALL handheld emote props live INSIDE the right-hand bone socket at a clean palm grip so they
  // move naturally WITH the arm animation (never floating in mid-air!)
  emoteProps.phone.visible = false;
  emoteProps.phone.position.set(0, 0.05, 0.03);
  emoteProps.phone.rotation.set(-0.25, 0, 0);

  emoteProps.fan.visible = false;
  emoteProps.fan.position.set(0, 0.07, 0.03);
  emoteProps.fan.rotation.set(0.15, 0, 0);

  emoteProps.plate.visible = false;
  emoteProps.plate.position.set(0, 0.04, 0.05);

  let keyRingMesh: THREE.Group | null = null;
  if (role === 'wo_staff') {
    keyRingMesh = createGoldenKeyRingMesh();
  }

  const mountSocketsToVisual = (visual: FbxVisualInstance) => {
    visual.torsoAnchor.add(torso);
    visual.headAnchor.add(head);
    visual.rightHandAnchor.add(heldItemSocket, emoteProps.phone, emoteProps.fan, emoteProps.plate);
    visual.carryAnchor.add(carrySocket);
    if (keyRingMesh) {
      visual.beltKeyAnchor.add(keyRingMesh);
    }
  };

  mountSocketsToVisual(baseVisual);

  // Lazy cache for live disguise FBX visuals (batik_tamu <-> kru_katering <-> staff_wo)
  const variants = new Map<CharacterDisguiseVisualId, FbxVisualInstance>();
  variants.set('batik_tamu', baseVisual);

  const fbxController: FbxRigController = {
    active: baseVisual,
    onVisualSwapped: null,
    swapDisguiseVisual(disguiseId: CharacterDisguiseVisualId): boolean {
      let target = variants.get(disguiseId);
      if (!target) {
        const targetModelId: CharacterModelId =
          disguiseId === 'kru_katering'
            ? 'chef'
            : disguiseId === 'staff_wo'
              ? 'wo'
              : initialModelId;
        const targetRole: CharacterRole =
          disguiseId === 'staff_wo' ? 'wo_staff' : role;
        const built = buildFbxVisualInstance(
          targetModelId,
          targetRole,
          variantIndex,
          disguiseId === 'kru_katering',
        );
        if (!built) {
          return false;
        }
        built.container.visible = false;
        bodyPivot.add(built.container);
        variants.set(disguiseId, built);
        target = built;
      }

      if (target === fbxController.active) {
        return true;
      }

      fbxController.active.container.visible = false;
      target.container.visible = true;
      mountSocketsToVisual(target);
      fbxController.active = target;
      fbxController.onVisualSwapped?.();
      return true;
    },
    retintBatik(nextVariantIndex: number): void {
      const base = variants.get('batik_tamu');
      if (base) {
        retintCharacterMaterials(base.modelRoot, base.modelId, nextVariantIndex, role === 'player');
      }
    },
  };

  return {
    role,
    displayName,
    root,
    bodyPivot,
    hips,
    torso,
    head,
    leftShoulder,
    leftElbow,
    rightShoulder,
    rightElbow,
    leftHip,
    leftKnee,
    rightHip,
    rightKnee,
    heldItemSocket,
    carrySocket,
    contactShadow,
    keyRingMesh,
    emoteProps,
    isFbxRig: true,
    fbxController,
    setDisguiseVisual(disguiseId: CharacterDisguiseVisualId) {
      return fbxController.swapDisguiseVisual(disguiseId);
    },
    setBatikVariant(nextVariantIndex: number) {
      fbxController.retintBatik(nextVariantIndex);
    },
    setBodyVisible(visible: boolean) {
      bodyPivot.visible = visible;
      contactShadow.visible = visible;
      heldItemSocket.visible = visible;
    },
    setJailKeyVisible(visible: boolean) {
      if (keyRingMesh) {
        keyRingMesh.visible = visible;
      }
    },
    clearHeldItem() {
      for (let i = heldItemSocket.children.length - 1; i >= 0; i--) {
        const child = heldItemSocket.children[i];
        child.visible = false;
        heldItemSocket.remove(child);
      }
    },
  };
}

/**
 * Fallback procedural 1:2.2 chibi-vinyl Three.js character builder used if any FBX fails to load.
 */
function createProceduralCharacter(
  role: CharacterRole,
  options: CharacterBuildOptions = {},
): CharacterRig {
  const variantIndex = options.variantIndex ?? 0;
  const displayName = options.displayName ?? role;

  const skinHex =
    role === 'player'
      ? 0xeeb78e
      : role === 'wo_staff'
        ? 0xe8b087
        : role === 'ibu_kepo'
          ? 0xf0be99
          : variantIndex % 2 === 0
            ? 0xe4a97f
            : 0xf2c4a0;

  const hairHex =
    role === 'guest_npc'
      ? [0x261a14, 0x3b2618, 0x1e1918][variantIndex % 3]
      : role === 'wo_staff'
        ? 0x181515
        : 0x221712;

  const skinMat = createVinylMat(skinHex, 0.45, 0.02);
  const shirtMat =
    role === 'player'
      ? createVinylMat(0xffffff, 0.48, 0.03, getBudiBatikTexture())
      : role === 'ibu_kepo'
        ? createVinylMat(0xffffff, 0.48, 0.03, getIbuKebayaTexture())
        : role === 'wo_staff'
          ? createVinylMat(0x232730, 0.46, 0.06)
          : createVinylMat(0xffffff, 0.48, 0.03, getGuestBatikTexture(variantIndex));

  const pantsMat =
    role === 'ibu_kepo'
      ? createVinylMat(0xffffff, 0.52, 0.03, getIbuBatikSkirtTexture())
      : role === 'wo_staff'
        ? createVinylMat(0x1a1d24, 0.5, 0.05)
        : createVinylMat(0x2d2c32, 0.52, 0.03);

  const shoeMat =
    role === 'wo_staff'
      ? createVinylMat(0x16161b, 0.36, 0.12)
      : role === 'ibu_kepo'
        ? createVinylMat(0x5c3726, 0.42, 0.06)
        : createVinylMat(0x2f2520, 0.42, 0.06);

  const root = new THREE.Group();
  root.name = `char_${role}_${displayName}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'body_pivot';
  root.add(bodyPivot);

  const contactShadow = createContactShadowMesh();
  root.add(contactShadow);

  // Hips Pivot (y = 0.44)
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, 0.44, 0);
  bodyPivot.add(hips);

  // Pelvis / Skirt mounted cleanly to Hips
  const hipsRaw = new THREE.Group();
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), pantsMat);
  pelvis.scale.set(1.04, 0.58, 0.88);
  hipsRaw.add(pelvis);

  if (role === 'ibu_kepo') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.295, 0.36, 20), pantsMat);
    skirt.position.y = -0.17;
    hipsRaw.add(skirt);
  } else if (role === 'wo_staff') {
    // Belt walkie-talkie on WO right hip
    const radioMat = createVinylMat(0x1b1e24, 0.4, 0.2);
    const radio = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.13, 0.055, 2, 0.01), radioMat);
    radio.position.set(0.24, 0.04, 0.03);
    hipsRaw.add(radio);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.11, 6), radioMat);
    antenna.position.set(0.255, 0.14, 0.03);
    hipsRaw.add(antenna);
  }
  hips.add(batchStaticGroup(hipsRaw, { castShadow: true, receiveShadow: true }));

  // Visible gleaming golden Jail Key Ring on the REAR-RIGHT BELT of every Staff WO!
  let keyRingMesh: THREE.Group | null = null;
  if (role === 'wo_staff') {
    const kr = new THREE.Group();
    kr.name = 'wo_jail_keyring';
    kr.position.set(0.19, 0.01, -0.21);

    const keyGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffd84d,
      emissive: 0x996200,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.85,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 16), keyGoldMat);
    kr.add(ring);

    for (let k = 0; k < 2; k++) {
      const keyGroup = new THREE.Group();
      keyGroup.position.set((k - 0.5) * 0.04, -0.055, k * 0.015);
      keyGroup.rotation.z = (k === 0 ? 0.22 : -0.24);

      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 6, 10), keyGoldMat);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.095, 0.01), keyGoldMat);
      blade.position.y = -0.06;
      const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.01), keyGoldMat);
      tooth1.position.set(0.014, -0.085, 0);
      const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.01), keyGoldMat);
      tooth2.position.set(0.012, -0.105, 0);
      keyGroup.add(bow, blade, tooth1, tooth2);
      kr.add(keyGroup);
    }

    hips.add(kr);
    keyRingMesh = kr;
  }

  // Spine / Torso Pivot (child of Hips at y = 0.04)
  const torso = new THREE.Group();
  torso.name = 'spine_torso';
  torso.position.set(0, 0.04, 0);
  hips.add(torso);

  const torsoRaw = new THREE.Group();
  const chest = new THREE.Mesh(createPlumpTorsoGeo(0.23, 0.265, 0.22, 0.49), shirtMat);
  chest.scale.set(1.03, 1.0, 0.88);
  torsoRaw.add(chest);

  const accentMat = createVinylMat(role === 'wo_staff' ? 0xe3b149 : 0xf4e8d2, 0.34, 0.28);
  if (role === 'wo_staff') {
    const whiteShirt = createVinylMat(0xfaf8f2, 0.42, 0.02);
    const vInsert = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.22, 0.045, 2, 0.01), whiteShirt);
    vInsert.position.set(0, 0.34, 0.195);
    torsoRaw.add(vInsert);

    const tie = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.24, 0.025, 1, 0.005), pantsMat);
    tie.position.set(0, 0.29, 0.22);
    torsoRaw.add(tie);

    const badge = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.055, 0.02, 1, 0.005), accentMat);
    badge.position.set(0.12, 0.34, 0.215);
    torsoRaw.add(badge);
  } else {
    for (const side of [-1, 1]) {
      const collar = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.05, 0.045, 2, 0.01), accentMat);
      collar.position.set(side * 0.072, 0.46, 0.125);
      collar.rotation.set(0.2, side * 0.35, side * -0.25);
      torsoRaw.add(collar);
    }

    // Crisp white catering apron for Kru Katering NPCs!
    if (options.isKruKatering) {
      const apronMat = createVinylMat(0xfdfbf6, 0.54, 0.02);
      const strapMat = createVinylMat(0xe8dfd0, 0.58, 0.02);
      const bib = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.28, 0.05, 2, 0.012), apronMat);
      bib.position.set(0, 0.25, 0.22);
      torsoRaw.add(bib);

      const lowerApron = new THREE.Mesh(
        new RoundedBoxGeometry(0.42, 0.3, 0.06, 2, 0.015),
        apronMat,
      );
      lowerApron.position.set(0, -0.02, 0.215);
      torsoRaw.add(lowerApron);

      const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 6, 18), strapMat);
      waistBand.rotation.x = Math.PI / 2;
      waistBand.position.set(0, 0.11, 0.0);
      torsoRaw.add(waistBand);
    }
  }
  torso.add(batchStaticGroup(torsoRaw, { castShadow: true, receiveShadow: true }));

  // Head Pivot (child of Spine at y = 0.48)
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.48, 0);
  head.add(buildSculptedChibiHead(role, variantIndex, skinHex, hairHex));
  torso.add(head);

  // Articulated 2-Segment Left & Right Arms (children of Spine!)
  const longSleeve = role === 'wo_staff' || role === 'ibu_kepo';
  const leftArmRig = buildArticulatedArm(-1, shirtMat, skinMat, longSleeve);
  leftArmRig.shoulder.position.set(-0.275, 0.39, 0);
  torso.add(leftArmRig.shoulder);

  const rightArmRig = buildArticulatedArm(1, shirtMat, skinMat, longSleeve);
  rightArmRig.shoulder.position.set(0.275, 0.39, 0);
  torso.add(rightArmRig.shoulder);

  // Articulated 2-Segment Left & Right Legs (children of Hips!)
  const legMat = role === 'ibu_kepo' ? skinMat : pantsMat;
  const leftLegRig = buildArticulatedLeg(-1, legMat, shoeMat);
  leftLegRig.hip.position.set(-0.115, -0.02, 0);
  hips.add(leftLegRig.hip);

  const rightLegRig = buildArticulatedLeg(1, legMat, shoeMat);
  rightLegRig.hip.position.set(0.115, -0.02, 0);
  hips.add(rightLegRig.hip);

  // Attach heldItemSocket & emote props directly to articulated Forearm/Hand pivots!
  const heldItemSocket = new THREE.Group();
  heldItemSocket.name = 'held_item_socket';
  heldItemSocket.position.set(0, -0.175, 0.065);
  rightArmRig.elbow.add(heldItemSocket);

  // Shoulder/overhead carry socket for carrying caught Penyusup!
  const carrySocket = new THREE.Group();
  carrySocket.name = 'wo_carry_socket';
  carrySocket.position.set(0.12, 0.62, 0.04);
  torso.add(carrySocket);

  const emoteProps = getEmoteProps();
  emoteProps.phone.visible = false;
  emoteProps.phone.position.set(0.01, -0.16, 0.065);
  emoteProps.phone.rotation.set(-0.45, 0.25, 0.15);
  rightArmRig.elbow.add(emoteProps.phone);

  emoteProps.fan.visible = false;
  emoteProps.fan.position.set(0.01, -0.16, 0.055);
  emoteProps.fan.rotation.set(0.3, 0.2, 0.1);
  rightArmRig.elbow.add(emoteProps.fan);

  emoteProps.plate.visible = false;
  emoteProps.plate.position.set(0, -0.17, 0.08);
  leftArmRig.elbow.add(emoteProps.plate);

  return {
    role,
    displayName,
    root,
    bodyPivot,
    hips,
    torso,
    head,
    leftShoulder: leftArmRig.shoulder,
    leftElbow: leftArmRig.elbow,
    rightShoulder: rightArmRig.shoulder,
    rightElbow: rightArmRig.elbow,
    leftHip: leftLegRig.hip,
    leftKnee: leftLegRig.knee,
    rightHip: rightLegRig.hip,
    rightKnee: rightLegRig.knee,
    heldItemSocket,
    carrySocket,
    contactShadow,
    keyRingMesh,
    emoteProps,
    setBodyVisible(visible: boolean) {
      bodyPivot.visible = visible;
      contactShadow.visible = visible;
      heldItemSocket.visible = visible;
    },
    setJailKeyVisible(visible: boolean) {
      if (keyRingMesh) {
        keyRingMesh.visible = visible;
      }
    },
    clearHeldItem() {
      for (let i = heldItemSocket.children.length - 1; i >= 0; i--) {
        const child = heldItemSocket.children[i];
        child.visible = false;
        heldItemSocket.remove(child);
      }
    },
  };
}

const FBX_CROSSFADE_SEC = 0.18;
// Calibrated from the Quaternius SitDown clip (thigh horizontal, shin vertical, hips drift back 0.21m):
// +0.24m puts the thigh underside on the 0.44m wedding-chair cushion, and +0.20m forward keeps the
// back clear of the backrest while the shins hang just in front of the seat edge.
const FBX_SEATED_OFFSET_Y = 0.24;
const FBX_SEATED_OFFSET_Z = 0.2;
const LOOK_YAW_STATES: ReadonlySet<AnimationState> = new Set<AnimationState>([
  'idle',
  'nod',
  'phone',
  'fan',
  'eat',
  'pose',
  'whistle',
]);

/**
 * Smooth Hybrid Character Animator:
 * - Drives Quaternius FBX skeletons purely through native embedded THREE.AnimationMixer clips
 *   with 0.18s smooth crossfades, calibrated chair-sitting offsets, and safe <=0.25 rad head yaw!
 *   (Zero procedural spine/arm/leg bone overlays so limbs NEVER twist or fold.)
 * - Gracefully runs the articulated 2-segment procedural chibi animator when FBX is unavailable.
 */
export class CharacterAnimator {
  private readonly rig: CharacterRig;
  private state: AnimationState = 'idle';
  private time: number;
  private seated = false;

  // Eye-contact head tracking
  private lookYawTarget = 0;
  private lookPitchTarget = 0;
  private lookWeight = 0;
  private lookSpeed = 7.5;
  private currentLookYaw = 0;

  // FBX AnimationMixer state
  private activeFbxVisual: FbxVisualInstance | null = null;
  private activeFbxAction: THREE.AnimationAction | null = null;
  private activeFbxClipName: string | null = null;
  private hasUpdatedOnce = false;

  constructor(rig: CharacterRig, initialState: AnimationState = 'idle', phaseOffset = 0) {
    this.rig = rig;
    this.state = initialState;
    this.time = phaseOffset;
    this.syncEmoteProps();

    if (rig.fbxController) {
      rig.fbxController.onVisualSwapped = () => {
        this.bindActiveFbxVisual(true);
      };
      this.bindActiveFbxVisual(true, phaseOffset);
    }
  }

  public getState(): AnimationState {
    return this.state;
  }

  private getEffectiveFbxState(): AnimationState {
    if (this.seated || this.state === 'sit') return 'sit';
    return this.state;
  }

  public setSeated(seated: boolean): void {
    if (this.seated === seated) return;
    this.seated = seated;
    if (this.rig.fbxController) {
      const target = this.getEffectiveFbxState();
      // If initialized already seated before first frame, snap to seated end frame & seat offset cleanly
      const snapImmediate = seated && !this.hasUpdatedOnce;
      this.transitionFbxClip(target, snapImmediate);
      if (snapImmediate) {
        this.rig.bodyPivot.position.y = FBX_SEATED_OFFSET_Y;
        this.rig.bodyPivot.position.z = FBX_SEATED_OFFSET_Z;
      }
    }
  }

  public setState(next: AnimationState): void {
    if (this.state === next) return;
    this.state = next;
    this.syncEmoteProps();
    if (this.rig.fbxController) {
      this.transitionFbxClip(this.getEffectiveFbxState(), false);
    }
  }

  public setHeadLookTarget(yawRad: number, pitchRad: number, weight: number, speed = 7.5): void {
    this.lookYawTarget = THREE.MathUtils.clamp(yawRad, -0.95, 0.95);
    this.lookPitchTarget = THREE.MathUtils.clamp(pitchRad, -0.35, 0.35);
    this.lookWeight = THREE.MathUtils.clamp(weight, 0, 1);
    this.lookSpeed = speed;
  }

  public updateEyeContact(
    targetWorldPos: THREE.Vector3,
    targetEyeHeight: number,
    radius = 6.0,
    alertBoost = false,
  ): boolean {
    const pos = this.rig.root.position;
    const dx = targetWorldPos.x - pos.x;
    const dz = targetWorldPos.z - pos.z;
    const distSq = dx * dx + dz * dz;
    const effR = alertBoost ? radius + 2.0 : radius;

    if (distSq > effR * effR || distSq < 0.04) {
      this.setHeadLookTarget(0, 0, 0, 6.0);
      return false;
    }

    const dist = Math.sqrt(distSq);
    const angleToTarget = Math.atan2(dx, dz);
    let relYaw = angleToTarget - this.rig.root.rotation.y;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;

    if (Math.abs(relYaw) > 1.75) {
      this.setHeadLookTarget(0, 0, 0, 6.0);
      return false;
    }

    const eyeY = pos.y + 1.2;
    const pitch = Math.atan2(targetEyeHeight - eyeY, Math.max(dist, 0.4));
    const weight = alertBoost ? 0.92 : THREE.MathUtils.clamp(1.0 - dist / effR + 0.3, 0.35, 0.82);
    this.setHeadLookTarget(relYaw, -pitch * 0.55, weight, alertBoost ? 10.0 : 6.5);
    return true;
  }

  private getOrCreateAction(
    visual: FbxVisualInstance,
    binding: FbxClipBinding,
  ): THREE.AnimationAction {
    let action = visual.actions.get(binding.clip.name);
    if (!action) {
      action = visual.mixer.clipAction(binding.clip);
      visual.actions.set(binding.clip.name, action);
    }
    action.setLoop(binding.loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, binding.loopOnce ? 1 : Infinity);
    action.clampWhenFinished = binding.loopOnce;
    action.timeScale = binding.timeScale;
    return action;
  }

  private bindActiveFbxVisual(immediate: boolean, initialPhaseOffset = 0): void {
    const ctrl = this.rig.fbxController;
    if (!ctrl) return;
    const visual = ctrl.active;
    if (this.activeFbxVisual === visual && !immediate) return;

    this.activeFbxVisual = visual;
    this.activeFbxAction = null;
    this.activeFbxClipName = null;
    this.transitionFbxClip(this.getEffectiveFbxState(), true, initialPhaseOffset);
  }

  private transitionFbxClip(
    state: AnimationState,
    immediate: boolean,
    phaseOffset = 0,
  ): void {
    const ctrl = this.rig.fbxController;
    if (!ctrl) return;
    const visual = ctrl.active;
    if (this.activeFbxVisual !== visual) {
      this.activeFbxVisual = visual;
      this.activeFbxAction = null;
      this.activeFbxClipName = null;
      immediate = true;
    }

    const binding = visual.clipMap[state] ?? visual.clipMap.idle;
    if (!binding) return;

    const nextAction = this.getOrCreateAction(visual, binding);

    // Same clip already playing? Just update timeScale cleanly without restarting!
    if (this.activeFbxAction === nextAction && this.activeFbxClipName === binding.clip.name) {
      nextAction.timeScale = binding.timeScale;
      return;
    }

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveWeight(1);

    // When spawning already seated, jump directly to seated end frame of SitDown!
    if (immediate && state === 'sit' && binding.loopOnce) {
      nextAction.time = Math.max(0, binding.clip.duration - 0.02);
    } else if (immediate && phaseOffset > 0 && binding.clip.duration > 0.05 && !binding.loopOnce) {
      nextAction.time = phaseOffset % binding.clip.duration;
    }

    nextAction.play();

    if (!immediate && this.activeFbxAction && this.activeFbxAction !== nextAction) {
      this.activeFbxAction.crossFadeTo(nextAction, FBX_CROSSFADE_SEC, false);
    }

    this.activeFbxAction = nextAction;
    this.activeFbxClipName = binding.clip.name;
  }

  private updateFbx(clampedDt: number): void {
    const ctrl = this.rig.fbxController;
    if (!ctrl) return;
    if (this.activeFbxVisual !== ctrl.active) {
      this.bindActiveFbxVisual(true);
    }
    const visual = ctrl.active;
    const t = this.time;
    const blend = 1 - Math.exp(-13 * clampedDt);

    // 1. Advance native embedded Quaternius FBX AnimationMixer
    visual.mixer.update(clampedDt);

    // 2. Whole-container root motion ONLY (ZERO manual spine/arm/leg bone rotations!)
    let bodyY = 0;
    let bodyZ = 0;
    let bodyRotX = 0;
    let bodyRotY = 0;
    let bodyRotZ = 0;

    const isSeatedNow = this.seated || this.state === 'sit';
    if (isSeatedNow) {
      // Calibrated seat height & forward offset so thighs rest ON TOP of the 0.44m chair cushion
      // and the back sits neatly in front of the backrest without clipping.
      bodyY = FBX_SEATED_OFFSET_Y;
      bodyZ = FBX_SEATED_OFFSET_Z;
    } else if (this.state === 'sneak') {
      bodyY = -0.04;
    } else if (this.state === 'nod') {
      // Gentle polite whole-body bob (fallback when no dedicated Yes/Wave clip exists)
      const w = (Math.sin(t * 5.0) + 1) * 0.5;
      bodyY = -w * 0.02;
      bodyRotX = w * 0.08;
    } else if (this.state === 'carried') {
      // Gently oscillate the whole carried container horizontally over WO's shoulder (NO spine twisting!)
      const flail = t * 14.0;
      bodyY = 0.04 + Math.abs(Math.cos(flail * 0.5)) * 0.035;
      bodyRotX = 1.42;
      bodyRotZ = Math.sin(flail * 0.6) * 0.14;
    } else if (this.state === 'dance') {
      const beat = t * 11.0;
      bodyY = Math.abs(Math.sin(beat)) * 0.08;
      bodyRotY = Math.sin(beat * 0.5) * 0.22;
    } else if (this.state === 'stunned') {
      bodyRotZ = Math.sin(t * 7.5) * 0.08;
    }

    // Animate nothing on the props: they are gripped inside the right-hand socket and follow the arm clip.

    // 3. Safe NPC "Act Normal" eye-contact: smoothly turn the WHOLE body (never the neck/head bone!)
    // using the shortest-angle delta so walking behind an NPC can never wrap into a 360° spin.
    const headBlend =
      this.lookWeight > 0.01 ? 1 - Math.exp(-this.lookSpeed * clampedDt) : blend;
    const goalYaw =
      this.lookWeight > 0.01 && LOOK_YAW_STATES.has(this.state) && !isSeatedNow
        ? THREE.MathUtils.clamp(this.lookYawTarget * this.lookWeight, -0.7, 0.7)
        : 0;
    const yawDiff = Math.atan2(
      Math.sin(goalYaw - this.currentLookYaw),
      Math.cos(goalYaw - this.currentLookYaw),
    );
    this.currentLookYaw += yawDiff * headBlend;
    bodyRotY += this.currentLookYaw;

    // 4. Smoothly apply whole-body root transforms (cleanly restores Y=0, Z=0 upon standing up!)
    const { bodyPivot } = this.rig;
    bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, bodyY, blend);
    bodyPivot.position.z = THREE.MathUtils.lerp(bodyPivot.position.z, bodyZ, blend);
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, bodyRotX, blend);
    bodyPivot.rotation.y = THREE.MathUtils.lerp(bodyPivot.rotation.y, bodyRotY, blend);
    bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, bodyRotZ, blend);

    // 5. Golden Jail Key Ring physical jingle on WO's rear-right belt!
    if (this.rig.keyRingMesh && this.rig.keyRingMesh.visible) {
      const moving = this.state === 'walk' || this.state === 'panic' || this.state === 'carrying';
      this.rig.keyRingMesh.rotation.z =
        Math.sin(t * (moving ? 10.5 : 2.2)) * (moving ? 0.22 : 0.05);
      this.rig.keyRingMesh.rotation.x =
        Math.cos(t * (moving ? 8.5 : 1.8)) * (moving ? 0.14 : 0.03);
    }
  }

  public update(dt: number): void {
    this.hasUpdatedOnce = true;
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.time += clampedDt;

    if (this.rig.fbxController) {
      this.updateFbx(clampedDt);
      return;
    }

    const t = this.time;
    const blend = 1 - Math.exp(-13 * clampedDt);

    let bodyY = 0;
    let bodyRotX = 0;
    let bodyRotY = 0;
    let bodyRotZ = 0;
    let spineX = 0;
    let spineY = 0;
    let spineZ = 0;
    let headX = 0;
    let headY = 0;
    let headZ = 0;

    let lShX = 0;
    let lShZ = -0.18;
    let lElX = -0.22;
    let lElZ = 0;

    let rShX = 0;
    let rShZ = 0.18;
    let rElX = -0.22;
    let rElZ = 0;

    let lHipX = 0;
    let lKneeX = 0.05;
    let rHipX = 0;
    let rKneeX = 0.05;

    switch (this.state) {
      case 'idle': {
        const b = Math.sin(t * 2.4);
        bodyY = b * 0.012;
        spineX = b * 0.025;
        headY = Math.sin(t * 1.1) * 0.09;
        headZ = Math.cos(t * 1.1) * 0.025;
        lShZ = -0.18 - b * 0.03;
        rShZ = 0.18 + b * 0.03;
        lElX = -0.24;
        rElX = -0.24;
        break;
      }

      case 'walk': {
        const p = t * 8.2;
        const sw = Math.sin(p);
        const lLift = Math.max(0, sw);
        const rLift = Math.max(0, -sw);
        bodyY = Math.abs(Math.cos(p)) * 0.038;
        spineX = 0.06;
        spineY = -sw * 0.1;
        spineZ = sw * 0.04;
        headY = sw * 0.06;

        lHipX = -sw * 0.56;
        lKneeX = 0.1 + lLift * 0.78;
        rHipX = sw * 0.56;
        rKneeX = 0.1 + rLift * 0.78;

        lShX = sw * 0.52;
        lShZ = -0.16;
        lElX = -0.28 - Math.max(0, -sw) * 0.62;
        rShX = -sw * 0.52;
        rShZ = 0.16;
        rElX = -0.28 - Math.max(0, sw) * 0.62;
        break;
      }

      case 'sneak': {
        const p = t * 6.4;
        const sw = Math.sin(p);
        const lLift = Math.max(0, sw);
        const rLift = Math.max(0, -sw);
        bodyY = -0.075 + Math.abs(Math.cos(p)) * 0.02;
        spineX = 0.28;
        spineY = -sw * 0.08;
        headX = -0.24;
        headY = Math.sin(p * 0.5) * 0.22;

        lHipX = -0.45 - sw * 0.35;
        lKneeX = 0.62 + lLift * 0.55;
        rHipX = -0.45 + sw * 0.35;
        rKneeX = 0.62 + rLift * 0.55;

        lShX = -0.35 + sw * 0.22;
        lShZ = -0.34;
        lElX = -0.88;
        rShX = -0.35 - sw * 0.22;
        rShZ = 0.34;
        rElX = -0.88;
        break;
      }

      case 'panic': {
        const p = t * 14.2;
        const sw = Math.sin(p);
        const lLift = Math.max(0, sw);
        const rLift = Math.max(0, -sw);
        bodyY = Math.abs(Math.cos(p)) * 0.08;
        spineX = 0.18;
        spineY = -sw * 0.16;
        spineZ = sw * 0.08;
        headY = Math.sin(p * 0.6) * 0.24;
        headZ = Math.cos(p * 0.6) * 0.09;

        lHipX = -sw * 0.85;
        lKneeX = 0.22 + lLift * 1.12;
        rHipX = sw * 0.85;
        rKneeX = 0.22 + rLift * 1.12;

        lShX = -0.48 + sw * 0.85;
        lShZ = -0.36;
        lElX = -1.25 - Math.max(0, -sw) * 0.35;
        rShX = -0.48 - sw * 0.85;
        rShZ = 0.36;
        rElX = -1.25 - Math.max(0, sw) * 0.35;
        break;
      }

      case 'eat': {
        const chew = Math.sin(t * 6.8);
        const scoop = (Math.sin(t * 3.4) + 1) * 0.5;
        bodyY = Math.abs(chew) * 0.012;
        spineX = 0.08 + scoop * 0.04;
        headX = 0.12 + chew * 0.07;

        lShX = -0.58;
        lShZ = 0.12;
        lElX = -1.05;
        lElZ = 0.28;

        rShX = -0.68 - scoop * 0.38;
        rShZ = -0.14;
        rElX = -0.88 - scoop * 0.82;
        rElZ = -0.35;
        break;
      }

      case 'phone': {
        const nod = Math.sin(t * 3.8);
        bodyY = Math.sin(t * 2.2) * 0.008;
        spineX = 0.05;
        headX = 0.08 + nod * 0.08;
        headY = -0.06;
        headZ = -0.06;

        lShX = -0.2;
        lElX = -0.45;
        rShX = -1.08;
        rShZ = 0.14;
        rElX = -1.52 + nod * 0.05;
        rElZ = -0.36;
        break;
      }

      case 'pose': {
        const pulse = Math.sin(t * 3.4);
        bodyRotY = 0.28;
        bodyY = Math.max(0, pulse * 0.02);
        spineZ = -0.08;
        headY = -0.22;
        headZ = 0.12;
        headX = -0.06;

        lShX = 0.14;
        lShZ = -0.62;
        lElX = -0.35;
        lElZ = 0.85;

        rShX = -2.1 + pulse * 0.12;
        rShZ = 0.34;
        rElX = -0.55 - pulse * 0.12;
        break;
      }

      case 'fan': {
        const wave = Math.sin(t * 13.0);
        bodyY = Math.sin(t * 2.4) * 0.01;
        spineZ = -0.04;
        headY = 0.08 + wave * 0.04;
        headX = -0.05;

        lShZ = -0.2;
        lElX = -0.25;
        rShX = -1.02;
        rShZ = 0.22;
        rElX = -1.18;
        rElZ = -0.32 + wave * 0.38;
        break;
      }

      case 'nod': {
        const w = (Math.sin(t * 5.2) + 1) * 0.5;
        spineX = 0.14 + w * 0.14;
        headX = 0.14 + w * 0.24;

        lShX = -0.52;
        lShZ = 0.12;
        lElX = -0.92;
        lElZ = 0.48;

        rShX = -0.52;
        rShZ = -0.12;
        rElX = -0.92;
        rElZ = -0.48;
        break;
      }

      case 'whistle': {
        const trill = Math.sin(t * 18.0);
        spineY = -0.1;
        headX = -0.06 + trill * 0.025;
        headY = 0.08;

        lShX = -1.42;
        lShZ = -0.08;
        lElX = -0.12;

        rShX = -1.08;
        rShZ = 0.15;
        rElX = -1.58;
        rElZ = -0.4;
        break;
      }

      case 'sit': {
        // Cleanly seated on a wedding chair with subtle polite nodding!
        const nod = Math.sin(t * 2.8);
        bodyY = -0.085 + Math.sin(t * 2.0) * 0.008;
        spineX = 0.04 + Math.max(0, nod) * 0.05;
        headX = 0.06 + Math.max(0, nod) * 0.14;
        headY = Math.sin(t * 0.9) * 0.1;

        lHipX = -1.36;
        rHipX = -1.36;
        lKneeX = 1.4;
        rKneeX = 1.4;

        lShX = -0.42;
        lShZ = -0.12;
        lElX = -0.68;
        rShX = -0.42;
        rShZ = 0.12;
        rElX = -0.68;
        break;
      }

      case 'dance': {
        // Energetic Dangdut Disco Fever bounce, hip sway & alternating arms up!
        const beat = t * 11.5;
        const bounce = Math.abs(Math.sin(beat));
        const sway = Math.sin(beat * 0.5);
        bodyY = bounce * 0.14;
        bodyRotY = sway * 0.26;
        spineX = 0.06 - bounce * 0.08;
        spineY = sway * 0.22;
        spineZ = sway * 0.14;
        headX = -0.06 + bounce * 0.12;
        headY = -sway * 0.18;
        headZ = sway * 0.14;

        lHipX = -0.25 + sway * 0.32;
        lKneeX = 0.22 + bounce * 0.42;
        rHipX = -0.25 - sway * 0.32;
        rKneeX = 0.22 + (1 - bounce) * 0.42;

        lShX = -1.75 + Math.sin(beat) * 0.55;
        lShZ = -0.42 - sway * 0.2;
        lElX = -0.75 + Math.cos(beat) * 0.35;
        lElZ = 0.25;

        rShX = -1.75 - Math.sin(beat) * 0.55;
        rShZ = 0.42 - sway * 0.2;
        rElX = -0.75 - Math.cos(beat) * 0.35;
        rElZ = -0.25;
        break;
      }

      case 'carried': {
        // Hilarious horizontal kicking & flailing over WO's shoulder!
        const flail = t * 19.5;
        const kick = Math.sin(flail);
        bodyY = 0.04 + Math.abs(Math.cos(flail * 0.5)) * 0.04;
        bodyRotX = 1.48;
        bodyRotZ = Math.sin(flail * 0.55) * 0.16;
        spineX = 0.14 + Math.sin(flail * 0.7) * 0.18;
        spineZ = Math.cos(flail * 0.65) * 0.14;
        headX = -0.35 + Math.sin(flail * 0.8) * 0.22;
        headY = Math.sin(flail * 0.5) * 0.35;

        lHipX = -0.35 + kick * 0.85;
        lKneeX = 0.45 + Math.max(0, kick) * 0.95;
        rHipX = -0.35 - kick * 0.85;
        rKneeX = 0.45 + Math.max(0, -kick) * 0.95;

        lShX = -1.6 + kick * 0.7;
        lShZ = -0.55 - Math.cos(flail) * 0.25;
        lElX = -0.75;
        rShX = -1.6 - kick * 0.7;
        rShZ = 0.55 + Math.cos(flail) * 0.25;
        rElX = -0.75;
        break;
      }

      case 'carrying': {
        // Heavy WO carry stride with arms raised supporting the prisoner on shoulder!
        const p = t * 7.2;
        const sw = Math.sin(p);
        const lLift = Math.max(0, sw);
        const rLift = Math.max(0, -sw);
        bodyY = Math.abs(Math.cos(p)) * 0.03;
        spineX = 0.11;
        spineZ = -0.06 + sw * 0.05;
        headY = sw * 0.05;

        lHipX = -sw * 0.48;
        lKneeX = 0.12 + lLift * 0.68;
        rHipX = sw * 0.48;
        rKneeX = 0.12 + rLift * 0.68;

        lShX = -2.25;
        lShZ = -0.28;
        lElX = -0.65;
        rShX = -2.35;
        rShZ = 0.24;
        rElX = -0.58;
        break;
      }

      case 'stunned': {
        // Dazed wobble holding head ("AW! LICIN BANGET!")
        const wob = t * 8.5;
        bodyY = -0.03 + Math.sin(wob * 0.5) * 0.015;
        spineX = -0.1 + Math.sin(wob) * 0.08;
        spineZ = Math.cos(wob * 0.75) * 0.18;
        headX = -0.18;
        headY = Math.sin(wob * 0.9) * 0.34;
        headZ = Math.cos(wob * 0.9) * 0.18;

        lShX = -1.85;
        lShZ = -0.32;
        lElX = -1.15;
        rShX = -1.85;
        rShZ = 0.32;
        rElX = -1.15;
        break;
      }
    }

    // Seated override: bends Hips & Knees naturally on wedding chairs!
    if (this.seated && this.state !== 'sit') {
      bodyY = -0.08 + Math.sin(t * 2.0) * 0.008;
      lHipX = -1.36;
      rHipX = -1.36;
      lKneeX = 1.4;
      rKneeX = 1.4;
      if (this.state === 'idle') {
        lShX = -0.4;
        rShX = -0.4;
        lElX = -0.65;
        rElX = -0.65;
      }
    }

    // Smooth "Act Normal" eye-contact head tracking
    const headBlend = this.lookWeight > 0.01 ? 1 - Math.exp(-this.lookSpeed * clampedDt) : blend;
    if (this.lookWeight > 0.01) {
      headY = THREE.MathUtils.lerp(headY, this.lookYawTarget, this.lookWeight);
      headX = THREE.MathUtils.lerp(headX, this.lookPitchTarget, this.lookWeight);
      headZ = THREE.MathUtils.lerp(headZ, 0, this.lookWeight * 0.65);
    }

    const {
      bodyPivot,
      torso,
      head,
      leftShoulder,
      leftElbow,
      rightShoulder,
      rightElbow,
      leftHip,
      leftKnee,
      rightHip,
      rightKnee,
    } = this.rig;

    bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, bodyY, blend);
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, bodyRotX, blend);
    bodyPivot.rotation.y = THREE.MathUtils.lerp(bodyPivot.rotation.y, bodyRotY, blend);
    bodyPivot.rotation.z = THREE.MathUtils.lerp(bodyPivot.rotation.z, bodyRotZ, blend);

    if (this.rig.keyRingMesh && this.rig.keyRingMesh.visible) {
      const moving = this.state === 'walk' || this.state === 'panic' || this.state === 'carrying';
      this.rig.keyRingMesh.rotation.z = Math.sin(t * (moving ? 10.5 : 2.2)) * (moving ? 0.22 : 0.05);
      this.rig.keyRingMesh.rotation.x = Math.cos(t * (moving ? 8.5 : 1.8)) * (moving ? 0.14 : 0.03);
    }

    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, spineX, blend);
    torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, spineY, blend);
    torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, spineZ, blend);

    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, headX, headBlend);
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, headY, headBlend);
    head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, headZ, headBlend);

    leftShoulder.rotation.x = THREE.MathUtils.lerp(leftShoulder.rotation.x, lShX, blend);
    leftShoulder.rotation.z = THREE.MathUtils.lerp(leftShoulder.rotation.z, lShZ, blend);
    leftElbow.rotation.x = THREE.MathUtils.lerp(leftElbow.rotation.x, lElX, blend);
    leftElbow.rotation.z = THREE.MathUtils.lerp(leftElbow.rotation.z, lElZ, blend);

    rightShoulder.rotation.x = THREE.MathUtils.lerp(rightShoulder.rotation.x, rShX, blend);
    rightShoulder.rotation.z = THREE.MathUtils.lerp(rightShoulder.rotation.z, rShZ, blend);
    rightElbow.rotation.x = THREE.MathUtils.lerp(rightElbow.rotation.x, rElX, blend);
    rightElbow.rotation.z = THREE.MathUtils.lerp(rightElbow.rotation.z, rElZ, blend);

    leftHip.rotation.x = THREE.MathUtils.lerp(leftHip.rotation.x, lHipX, blend);
    leftKnee.rotation.x = THREE.MathUtils.lerp(leftKnee.rotation.x, lKneeX, blend);
    rightHip.rotation.x = THREE.MathUtils.lerp(rightHip.rotation.x, rHipX, blend);
    rightKnee.rotation.x = THREE.MathUtils.lerp(rightKnee.rotation.x, rKneeX, blend);
  }

  private syncEmoteProps(): void {
    this.rig.emoteProps.phone.visible = this.state === 'phone';
    this.rig.emoteProps.fan.visible = this.state === 'fan';
    this.rig.emoteProps.plate.visible = this.state === 'eat';
  }
}

export interface WeddingCoupleHandle {
  root: THREE.Group;
  seatedOnSofa?: boolean;
  update(elapsed: number): void;
}

/**
 * Smiling chibi-vinyl Bride (Rina) & Groom (Sultan Kevin) waving warmly atop Pelaminan!
 */
export function createWeddingCouple(): WeddingCoupleHandle {
  const root = new THREE.Group();
  root.name = 'pelaminan_wedding_couple';

  const goldMat = createVinylMat(0xe3b349, 0.25, 0.72);
  const peciMat = createVinylMat(0x222026, 0.48, 0.08);
  const jasmineMat = createVinylMat(0xfffdf8, 0.36, 0.04);

  const groom = createCharacter('wo_staff', {
    displayName: 'Sultan Kevin',
    variantIndex: 1,
    weddingOutfit: 'groom',
  });
  const bride = createCharacter('ibu_kepo', {
    displayName: 'Rina (Bride)',
    weddingOutfit: 'bride',
  });
  const fbxCouple = Boolean(groom.isFbxRig && bride.isFbxRig);

  if (fbxCouple) {
    // Strictly PRIA + WANITA: Groom (char_wo Beskap + Peci) left, Bride (char_ibu Kebaya + Siger + Veil) right,
    // both seated on the Pelaminan loveseat facing the guests.
    groom.root.position.set(-0.45, 0, 0);
    bride.root.position.set(0.45, 0, 0);
    groom.root.rotation.y = 0.05;
    bride.root.rotation.y = -0.05;
    const groomAnim = new CharacterAnimator(groom, 'sit', 0);
    const brideAnim = new CharacterAnimator(bride, 'sit', 0);
    groomAnim.setSeated(true);
    brideAnim.setSeated(true);
    root.add(groom.root, bride.root);

    let lastElapsed = 0;
    return {
      root,
      seatedOnSofa: true,
      update(elapsed: number) {
        const dt = Math.min(0.05, Math.max(0.001, elapsed - lastElapsed));
        lastElapsed = elapsed;
        groomAnim.update(dt);
        brideAnim.update(dt);
      },
    };
  }

  groom.root.position.set(-0.46, 0, 0);
  groom.root.rotation.y = 0.08;
  const peci = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.2, 0.48, 3, 0.06), peciMat);
  peci.position.set(0, 0.55, -0.02);
  peci.castShadow = false;
  peci.receiveShadow = false;
  groom.head.add(peci);
  const garland = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 14), jasmineMat);
  garland.position.set(0, 0.42, 0.14);
  garland.rotation.x = 0.75;
  garland.castShadow = false;
  garland.receiveShadow = false;
  groom.torso.add(garland);

  bride.root.position.set(0.46, 0, 0);
  bride.root.rotation.y = -0.08;
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.034, 8, 16, Math.PI), goldMat);
  crown.position.set(0, 0.54, 0.08);
  crown.rotation.x = -0.2;
  crown.castShadow = false;
  crown.receiveShadow = false;
  bride.head.add(crown);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), goldMat);
  spire.position.set(0, 0.73, 0.08);
  spire.castShadow = false;
  spire.receiveShadow = false;
  bride.head.add(spire);

  const groomAnim = new CharacterAnimator(groom, 'pose', 0);
  const brideAnim = new CharacterAnimator(bride, 'pose', 0.6);

  root.add(groom.root, bride.root);

  let lastElapsed = 0;
  return {
    root,
    update(elapsed: number) {
      const dt = Math.min(0.05, Math.max(0.001, elapsed - lastElapsed));
      lastElapsed = elapsed;
      groomAnim.update(dt);
      brideAnim.update(dt);
    },
  };
}
