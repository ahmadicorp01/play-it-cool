import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AnimationState, CharacterRole, PropType } from '../types/game.types';
import type { IStateSync } from '../network/IStateSync';
import { CharacterAnimator, createCharacter, type CharacterRig } from '../graphics/CharacterFactory';
import { createProp } from '../graphics/PropFactory';
import {
  getCourtyardTileTexture,
  getRedCarpetTexture,
  getStylizedGrassTexture,
} from '../graphics/ProceduralTextures';

export type ShowcaseCameraPreset =
  | 'overview'
  | 'characters'
  | 'food_props'
  | 'pelaminan'
  | 'reception';

interface CameraPresetConfig {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_PRESETS: Record<ShowcaseCameraPreset, CameraPresetConfig> = {
  overview: {
    position: new THREE.Vector3(0, 4.4, 8.8),
    target: new THREE.Vector3(0, 1.15, 0.2),
  },
  characters: {
    position: new THREE.Vector3(0, 1.95, 5.1),
    target: new THREE.Vector3(0, 0.92, 1.9),
  },
  food_props: {
    position: new THREE.Vector3(-4.6, 2.35, 4.9),
    target: new THREE.Vector3(-2.6, 0.9, 1.95),
  },
  pelaminan: {
    position: new THREE.Vector3(0.4, 2.6, 1.4),
    target: new THREE.Vector3(0, 1.35, -3.5),
  },
  reception: {
    position: new THREE.Vector3(5.0, 2.3, 4.8),
    target: new THREE.Vector3(2.8, 0.95, 1.5),
  },
};

function createPedestalLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Pill badge background
    ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
    ctx.strokeStyle = '#c89b44';
    ctx.lineWidth = 6;

    const r = 34;
    const x = 16;
    const y = 20;
    const w = 480;
    const h = 88;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4a321d';
    ctx.font = 'bold 42px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 65);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.05, 0.26, 1);
  return sprite;
}

function createMiniPedestal(radius: number, height: number): THREE.Group {
  const group = new THREE.Group();
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e4,
    roughness: 0.42,
    metalness: 0.05,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd6a94e,
    roughness: 0.25,
    metalness: 0.72,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, height, 28), ivoryMat);
  body.position.y = height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const topRing = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 10, 28), goldMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = height - 0.01;
  group.add(topRing);

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.08, 0.02, 10, 28), goldMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.018;
  group.add(baseRing);

  return group;
}

/**
 * Interactive 3D Turntable Asset Gallery for visual art approval of
 * all 4 chibi characters + all 9 Indonesian kondangan props.
 */
export class AssetShowcaseScene {
  private readonly container: HTMLElement;
  private readonly stateSync: IStateSync;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly turntableRoot: THREE.Group;

  private readonly characterEntries: Array<{
    id: string;
    rig: CharacterRig;
    animator: CharacterAnimator;
  }> = [];
  private readonly floatingProps: Array<{
    mesh: THREE.Object3D;
    baseY: number;
    phase: number;
    spin: boolean;
  }> = [];

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private autoRotateTurntable = false;
  private currentAnimation: AnimationState = 'idle';

  // Smooth camera preset transition state
  private cameraTween: {
    active: boolean;
    toPos: THREE.Vector3;
    toTarget: THREE.Vector3;
  } = {
    active: false,
    toPos: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  };

  constructor(container: HTMLElement, stateSync: IStateSync) {
    this.container = container;
    this.stateSync = stateSync;

    // Renderer configured for bright stylized mobile-friendly PBR + ACESFilmicToneMapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Warm creamy festive backdrop
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf5efe2);
    this.scene.fog = new THREE.Fog(0xf5efe2, 18, 42);

    // Camera + smooth OrbitControls
    this.camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      100,
    );
    this.camera.position.copy(CAMERA_PRESETS.overview.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(CAMERA_PRESETS.overview.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 17.5;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.addEventListener('start', () => {
      // Cancel preset camera tween as soon as the user drags/zooms
      this.cameraTween.active = false;
    });

    this.turntableRoot = new THREE.Group();
    this.turntableRoot.name = 'turntable_root';
    this.scene.add(this.turntableRoot);

    this.setupLighting();
    this.buildDioramaStage();
    this.spawnCharacters();
    this.spawnProps();

    window.addEventListener('resize', this.handleResize);
  }

  private setupLighting(): void {
    // Bright cozy festive daylight sky + soft warm cream ground bounce
    const hemi = new THREE.HemisphereLight(0xfff9ec, 0xd8be9e, 1.38);
    hemi.position.set(0, 14, 0);
    this.scene.add(hemi);

    // Primary golden afternoon sun directional light with crisp soft shadows
    const sun = new THREE.DirectionalLight(0xfff4df, 2.1);
    sun.position.set(7.5, 12.5, 8.5);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 32;
    const d = 8.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    // Soft warm backlight rim so chunky vinyl silhouettes pop cleanly
    const rim = new THREE.DirectionalLight(0xffe6cc, 0.72);
    rim.position.set(-7, 6, -8);
    this.scene.add(rim);
  }

  private buildDioramaStage(): void {
    // Infinite-feeling soft warm garden lawn plane beneath plinth
    const grassMat = new THREE.MeshStandardMaterial({
      map: getStylizedGrassTexture(),
      roughness: 0.9,
      metalness: 0.0,
    });
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.2, 48), grassMat);
    lawn.position.y = -0.28;
    lawn.receiveShadow = true;
    this.scene.add(lawn);

    // Circular tiled marble courtyard turntable plinth
    const tileMat = new THREE.MeshStandardMaterial({
      map: getCourtyardTileTexture(),
      roughness: 0.62,
      metalness: 0.05,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.1, 0.24, 64), tileMat);
    plinth.position.y = -0.12;
    plinth.receiveShadow = true;
    this.turntableRoot.add(plinth);

    // Satin gold border collar around turntable plinth
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd8ae52,
      roughness: 0.28,
      metalness: 0.7,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(6.82, 0.055, 12, 72), goldMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -0.01;
    this.turntableRoot.add(outerRing);

    // Festive crimson red carpet runner leading toward the Pelaminan stage
    const carpetMat = new THREE.MeshStandardMaterial({
      map: getRedCarpetTexture(),
      roughness: 0.82,
      metalness: 0.04,
    });
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 8.2), carpetMat);
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.008, 0.35);
    carpet.receiveShadow = true;
    this.turntableRoot.add(carpet);
  }

  private spawnCharacters(): void {
    const specs: Array<{
      id: string;
      role: CharacterRole;
      label: string;
      x: number;
      z: number;
      rotY: number;
      variantIndex?: number;
      phaseOffset: number;
    }> = [
      { id: 'hero_budi', role: 'player', label: 'Budi (Player)', x: -1.42, z: 1.85, rotY: 0.14, phaseOffset: 0 },
      { id: 'npc_ibu', role: 'ibu_kepo', label: 'Ibu Kepo', x: -0.47, z: 1.98, rotY: 0.05, phaseOffset: 0.9 },
      { id: 'npc_wo', role: 'wo_staff', label: 'WO Security', x: 0.47, z: 1.98, rotY: -0.05, phaseOffset: 1.8 },
      {
        id: 'npc_guest',
        role: 'guest_npc',
        label: 'Guest NPC',
        x: 1.42,
        z: 1.85,
        rotY: -0.14,
        variantIndex: 0,
        phaseOffset: 2.7,
      },
    ];

    for (const s of specs) {
      const rig = createCharacter(s.role, {
        displayName: s.label,
        variantIndex: s.variantIndex,
      });

      const pad = createMiniPedestal(0.46, 0.07);
      pad.position.set(s.x, 0, s.z);
      this.turntableRoot.add(pad);

      rig.root.position.set(s.x, 0.07, s.z);
      rig.root.rotation.y = s.rotY;
      this.turntableRoot.add(rig.root);

      const label = createPedestalLabel(s.label);
      label.position.set(s.x, 1.92, s.z);
      this.turntableRoot.add(label);

      const animator = new CharacterAnimator(rig, 'idle', s.phaseOffset);
      this.characterEntries.push({ id: s.id, rig, animator });

      this.stateSync.upsertEntity({
        id: s.id,
        role: s.role,
        displayName: s.label,
        position: { x: s.x, y: 0.07, z: s.z },
        rotationY: s.rotY,
        velocity: { x: 0, y: 0, z: 0 },
        animation: 'idle',
        emote: 'none',
        heldItem: 'none',
        suspicion: 0,
        stamina: 100,
        isDisguised: false,
        variantIndex: s.variantIndex,
        updatedAt: performance.now(),
      });
    }
  }

  private spawnProps(): void {
    // 1. Pelaminan Stage hero centerpiece at back of red carpet
    const pelaminan = createProp('pelaminan_stage');
    pelaminan.position.set(0, 0, -3.55);
    this.turntableRoot.add(pelaminan);

    const pelaminanLabel = createPedestalLabel('Pelaminan Stage');
    pelaminanLabel.position.set(0, 3.32, -3.55);
    this.turntableRoot.add(pelaminanLabel);

    // 2. Gapura Janur archway framing the back-left gallery wing
    const gapura = createProp('gapura_janur');
    gapura.position.set(-4.0, 0, -2.05);
    gapura.rotation.y = 0.56;
    this.turntableRoot.add(gapura);

    const gapuraLabel = createPedestalLabel('Gapura Janur');
    gapuraLabel.position.set(-4.0, 3.5, -2.05);
    this.turntableRoot.add(gapuraLabel);

    // 3. Buffet Table on the left wing
    const buffet = createProp('buffet_table');
    buffet.position.set(-3.45, 0, 1.35);
    buffet.rotation.y = 0.52;
    this.turntableRoot.add(buffet);

    const buffetLabel = createPedestalLabel('Buffet Table');
    buffetLabel.position.set(-3.45, 1.75, 1.35);
    this.turntableRoot.add(buffetLabel);

    // 4. Reception Gift Box Table on the right wing
    const reception = createProp('reception_gift_box');
    reception.position.set(3.45, 0, 1.15);
    reception.rotation.y = -0.52;
    this.turntableRoot.add(reception);

    const receptionLabel = createPedestalLabel('Reception & Angpao');
    receptionLabel.position.set(3.45, 1.75, 1.15);
    this.turntableRoot.add(receptionLabel);

    // 5. Tabletop & Pickup Hero Props displayed on waist-high gallery pedestals for crisp close-ups!
    const miniDisplays: Array<{
      type: PropType;
      label: string;
      x: number;
      z: number;
      scale: number;
      spin: boolean;
    }> = [
      { type: 'zuppa_soup_bowl', label: 'Zuppa Soup', x: -2.85, z: 3.15, scale: 1.55, spin: true },
      { type: 'food_plate', label: 'Food Plate', x: -1.85, z: 3.72, scale: 1.55, spin: true },
      { type: 'sirup_glass', label: 'Es Sirup', x: 1.85, z: 3.72, scale: 1.7, spin: true },
      { type: 'kresek_loot', label: 'Kresek Loot', x: 2.85, z: 3.15, scale: 1.3, spin: true },
      { type: 'name_tag_item', label: 'Panitia Tag', x: 3.9, z: -1.7, scale: 1.65, spin: true },
    ];

    miniDisplays.forEach((item, idx) => {
      const pedH = 0.58;
      const ped = createMiniPedestal(0.42, pedH);
      ped.position.set(item.x, 0, item.z);
      this.turntableRoot.add(ped);

      const propMesh = createProp(item.type);
      propMesh.scale.setScalar(item.scale);
      const baseY = pedH + 0.02;
      propMesh.position.set(item.x, baseY, item.z);
      this.turntableRoot.add(propMesh);

      const label = createPedestalLabel(item.label);
      label.position.set(item.x, pedH + 0.85, item.z);
      label.scale.set(0.86, 0.21, 1);
      this.turntableRoot.add(label);

      this.floatingProps.push({
        mesh: propMesh,
        baseY,
        phase: idx * 1.1,
        spin: item.spin,
      });
    });
  }

  public setAnimationForAll(animation: AnimationState): void {
    this.currentAnimation = animation;
    for (const entry of this.characterEntries) {
      entry.animator.setState(animation);
      this.stateSync.patchEntity(entry.id, { animation });
    }
  }

  public getCurrentAnimation(): AnimationState {
    return this.currentAnimation;
  }

  public setTurntableAutoRotate(enabled: boolean): void {
    this.autoRotateTurntable = enabled;
  }

  public isTurntableAutoRotate(): boolean {
    return this.autoRotateTurntable;
  }

  public focusPreset(preset: ShowcaseCameraPreset): void {
    const cfg = CAMERA_PRESETS[preset];
    this.cameraTween.active = true;
    this.cameraTween.toPos.copy(cfg.position);
    this.cameraTween.toTarget.copy(cfg.target);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.stateSync.step(dt);

    // Update all chibi character animators
    for (const entry of this.characterEntries) {
      entry.animator.update(dt);
    }

    // Gentle showcase spin on pedestal pickup props
    for (const item of this.floatingProps) {
      if (item.spin) {
        item.mesh.rotation.y += dt * 0.55;
      }
      item.mesh.position.y = item.baseY + Math.sin(this.elapsed * 2.1 + item.phase) * 0.02;
    }

    // Optional slow gallery turntable rotation
    if (this.autoRotateTurntable) {
      this.turntableRoot.rotation.y += dt * 0.16;
    }

    // Smooth camera preset fly-to tween
    if (this.cameraTween.active) {
      const alpha = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(this.cameraTween.toPos, alpha);
      this.controls.target.lerp(this.cameraTween.toTarget, alpha);
      if (
        this.camera.position.distanceToSquared(this.cameraTween.toPos) < 0.0005 &&
        this.controls.target.distanceToSquared(this.cameraTween.toTarget) < 0.0005
      ) {
        this.cameraTween.active = false;
      }
    }

    this.controls.update();
  }

  private readonly handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };
}
