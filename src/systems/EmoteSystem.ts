import * as THREE from 'three';
import type { AnimationState, MapZoneConfig, Vec3 } from '../types/game.types';
import { i18nStore } from '../i18n/translations';

export type TacticalEmoteId = 'nod' | 'phone' | 'pose' | 'fan';

export type BubbleTone = 'cream' | 'good' | 'warn' | 'alert';

export interface EmoteEvalContext {
  playerPos: THREE.Vector3;
  currentZone: MapZoneConfig | null;
  npcPositions: Array<{ id: string; pos: THREE.Vector3; isGuard: boolean }>;
  blowerPositions: Vec3[];
}

export interface EmoteTriggerOutcome {
  triggered: boolean;
  onCooldown?: boolean;
  cooldownLeft?: number;
  anim: AnimationState;
  suspicionDelta: number;
  toastText: string;
  bubbleText: string;
  bubbleTone: BubbleTone;
  nearbyNpcBark?: { pos: THREE.Vector3; text: string };
}

interface FloatingBubbleInstance {
  sprite: THREE.Sprite;
  anchor?: THREE.Object3D;
  offsetY: number;
  age: number;
  duration: number;
  baseScaleX: number;
  baseScaleY: number;
}

const EMOTE_IDS: readonly TacticalEmoteId[] = ['nod', 'phone', 'pose', 'fan'];

const EMOTE_COOLDOWNS: Record<TacticalEmoteId, number> = {
  nod: 6,
  phone: 15,
  pose: 10,
  fan: 10,
};

function createSpeechBubbleTexture(text: string, tone: BubbleTone): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const palette: Record<BubbleTone, { bg: string; border: string; text: string }> = {
      cream: { bg: '#fffaf0', border: '#cfa048', text: '#4a321d' },
      good: { bg: '#f1faee', border: '#58a862', text: '#24582c' },
      warn: { bg: '#fff3e4', border: '#e0863a', text: '#7d3a10' },
      alert: { bg: '#ffecec', border: '#d94848', text: '#8c1d1d' },
    };
    const pal = palette[tone];

    // Soft drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(74, 50, 29, 0.22)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;

    // Rounded pill speech bubble with bottom pointer tail
    const x = 22;
    const y = 16;
    const w = 596;
    const h = 112;
    const r = 42;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(346, y + h);
    ctx.lineTo(320, y + h + 28);
    ctx.lineTo(294, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();

    ctx.fillStyle = pal.bg;
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 7;
    ctx.strokeStyle = pal.border;
    ctx.stroke();

    // Auto-fit crisp text
    ctx.fillStyle = pal.text;
    const fontSize = text.length > 30 ? 30 : text.length > 22 ? 34 : 38;
    ctx.font = `800 ${fontSize}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 320, y + h * 0.5 + 2, w - 42);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Manages the 4 Tactical Emotes (cooldowns, active buffs, context scoring)
 * and 3D Floating Speech/Emoji Bubbles mounted above Budi and NPCs.
 */
export class EmoteSystem {
  private readonly scene: THREE.Scene;
  private readonly cooldowns: Record<TacticalEmoteId, number> = {
    nod: 0,
    phone: 0,
    pose: 0,
    fan: 0,
  };

  private fakeCallRemaining = 0; // 5s immunity to Ibu Kepo while walking slowly
  private coolDownBuffRemaining = 0; // 4s -50% suspicion gain
  private transientAnim: AnimationState | null = null;
  private transientAnimTimer = 0;

  private readonly bubbles: FloatingBubbleInstance[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public reset(): void {
    this.cooldowns.nod = 0;
    this.cooldowns.phone = 0;
    this.cooldowns.pose = 0;
    this.cooldowns.fan = 0;
    this.fakeCallRemaining = 0;
    this.coolDownBuffRemaining = 0;
    this.transientAnim = null;
    this.transientAnimTimer = 0;

    for (const b of this.bubbles) {
      this.scene.remove(b.sprite);
      b.sprite.material.map?.dispose();
      b.sprite.material.dispose();
    }
    this.bubbles.length = 0;
  }

  public getCooldown(id: TacticalEmoteId): number {
    return this.cooldowns[id];
  }

  public getMaxCooldown(id: TacticalEmoteId): number {
    return EMOTE_COOLDOWNS[id];
  }

  public isFakeCalling(): boolean {
    return this.fakeCallRemaining > 0;
  }

  public getFakeCallRemaining(): number {
    return this.fakeCallRemaining;
  }

  public hasCoolDownBuff(): boolean {
    return this.coolDownBuffRemaining > 0;
  }

  public getCoolDownBuffRemaining(): number {
    return this.coolDownBuffRemaining;
  }

  public getActiveAnimationOverride(isMoving: boolean): AnimationState | null {
    if (this.fakeCallRemaining > 0) {
      // Fake Call allows walking slowly while holding phone to ear
      return isMoving ? 'phone' : 'phone';
    }
    if (!isMoving && this.transientAnim && this.transientAnimTimer > 0) {
      return this.transientAnim;
    }
    return null;
  }

  public clearTransientOnMove(): void {
    // Moving cancels stationary emotes (nod/pose/fan), but keeps Fake Call active!
    this.transientAnim = null;
    this.transientAnimTimer = 0;
  }

  /**
   * Spawns a stylized 3D floating Cream & Gold speech bubble above an Object3D or world position.
   */
  public spawnBubble(
    text: string,
    tone: BubbleTone,
    target: THREE.Object3D | THREE.Vector3,
    duration = 2.6,
    offsetY = 2.08,
  ): void {
    const tex = createSpeechBubbleTexture(text, tone);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 50;

    const baseScaleX = text.length <= 4 ? 0.95 : 2.15;
    const baseScaleY = text.length <= 4 ? 0.45 : 0.6;
    sprite.scale.set(0.01, 0.01, 1);

    let anchor: THREE.Object3D | undefined;
    if ((target as THREE.Object3D).isObject3D) {
      anchor = target as THREE.Object3D;
      sprite.position.set(anchor.position.x, anchor.position.y + offsetY, anchor.position.z);
    } else {
      const vec = target as THREE.Vector3;
      sprite.position.set(vec.x, vec.y + offsetY, vec.z);
    }

    // Remove older bubble on same anchor so text never stacks messily
    if (anchor) {
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        if (this.bubbles[i].anchor === anchor) {
          this.disposeBubbleAt(i);
        }
      }
    }

    this.scene.add(sprite);
    this.bubbles.push({
      sprite,
      anchor,
      offsetY,
      age: 0,
      duration,
      baseScaleX,
      baseScaleY,
    });
  }

  public triggerEmote(
    id: TacticalEmoteId,
    ctx: EmoteEvalContext,
    playerAnchor: THREE.Object3D,
  ): EmoteTriggerOutcome {
    const tr = i18nStore.t();

    if (this.cooldowns[id] > 0) {
      return {
        triggered: false,
        onCooldown: true,
        cooldownLeft: this.cooldowns[id],
        anim: id,
        suspicionDelta: 0,
        toastText: tr.emoteCooldownToast(Math.ceil(this.cooldowns[id])),
        bubbleText: '',
        bubbleTone: 'cream',
      };
    }

    this.cooldowns[id] = EMOTE_COOLDOWNS[id];

    switch (id) {
      case 'nod': {
        this.transientAnim = 'nod';
        this.transientAnimTimer = 1.6;
        const nearAnyNpc = ctx.npcPositions.some(
          (n) => n.pos.distanceTo(ctx.playerPos) <= 5.0,
        );

        if (nearAnyNpc) {
          this.spawnBubble(tr.emoteNodGoodBubble, 'good', playerAnchor, 2.4);
          return {
            triggered: true,
            anim: 'nod',
            suspicionDelta: -15,
            toastText: tr.emoteNodGoodToast,
            bubbleText: tr.emoteNodGoodBubble,
            bubbleTone: 'good',
          };
        } else {
          this.spawnBubble(tr.emoteNodBadBubble, 'warn', playerAnchor, 2.7);
          return {
            triggered: true,
            anim: 'nod',
            suspicionDelta: 12,
            toastText: tr.emoteNodBadToast,
            bubbleText: tr.emoteNodBadBubble,
            bubbleTone: 'warn',
          };
        }
      }

      case 'phone': {
        this.fakeCallRemaining = 5.0;
        this.spawnBubble(tr.emotePhoneBubble, 'cream', playerAnchor, 3.0);
        return {
          triggered: true,
          anim: 'phone',
          suspicionDelta: 0,
          toastText: tr.emotePhoneToast,
          bubbleText: tr.emotePhoneBubble,
          bubbleTone: 'cream',
        };
      }

      case 'pose': {
        this.transientAnim = 'pose';
        this.transientAnimTimer = 2.0;

        const inPelaminan = ctx.currentZone?.kind === 'pelaminan';
        const inKitchen = ctx.currentZone?.kind === 'kitchen_back';
        const nearbyGuests = ctx.npcPositions.filter(
          (n) => !n.isGuard && n.pos.distanceTo(ctx.playerPos) <= 5.5,
        ).length;

        if (inPelaminan || nearbyGuests >= 2) {
          this.spawnBubble(tr.emotePoseGoodBubble, 'good', playerAnchor, 2.6);
          return {
            triggered: true,
            anim: 'pose',
            suspicionDelta: -30,
            toastText: tr.emotePoseGoodToast,
            bubbleText: tr.emotePoseGoodBubble,
            bubbleTone: 'good',
          };
        } else {
          const text = inKitchen ? tr.emotePoseBadKitchen : tr.emotePoseBadAlone;
          this.spawnBubble(text, 'warn', playerAnchor, 2.6);
          return {
            triggered: true,
            anim: 'pose',
            suspicionDelta: 10,
            toastText: `${text} (+10%)`,
            bubbleText: text,
            bubbleTone: 'warn',
          };
        }
      }

      case 'fan': {
        this.transientAnim = 'fan';
        this.transientAnimTimer = 2.4;
        this.coolDownBuffRemaining = 4.0;

        const nearBlower = ctx.blowerPositions.some(
          (b) => Math.hypot(b.x - ctx.playerPos.x, b.z - ctx.playerPos.z) <= 4.2,
        );

        if (nearBlower) {
          this.spawnBubble(tr.emoteFanBlowerBubble, 'good', playerAnchor, 2.6);

          let closestNpc: THREE.Vector3 | null = null;
          let minD = 9.5;
          for (const n of ctx.npcPositions) {
            const d = n.pos.distanceTo(ctx.playerPos);
            if (d < minD) {
              minD = d;
              closestNpc = n.pos.clone();
            }
          }
          if (closestNpc) {
            this.spawnBubble(tr.emoteFanNpcBark, 'cream', closestNpc, 2.5);
          }

          return {
            triggered: true,
            anim: 'fan',
            suspicionDelta: -10,
            toastText: tr.emoteFanBlowerToast,
            bubbleText: tr.emoteFanBlowerBubble,
            bubbleTone: 'good',
            nearbyNpcBark: closestNpc ? { pos: closestNpc, text: tr.emoteFanNpcBark } : undefined,
          };
        } else {
          this.spawnBubble(tr.emoteFanPlainBubble, 'cream', playerAnchor, 2.4);
          return {
            triggered: true,
            anim: 'fan',
            suspicionDelta: 0,
            toastText: tr.emoteFanPlainToast,
            bubbleText: tr.emoteFanPlainBubble,
            bubbleTone: 'cream',
          };
        }
      }
    }
  }

  public update(dt: number): void {
    // Tick emote cooldowns & active buffs (zero allocations)
    for (let i = 0; i < EMOTE_IDS.length; i++) {
      const k = EMOTE_IDS[i];
      if (this.cooldowns[k] > 0) {
        this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
      }
    }

    if (this.fakeCallRemaining > 0) {
      this.fakeCallRemaining = Math.max(0, this.fakeCallRemaining - dt);
    }
    if (this.coolDownBuffRemaining > 0) {
      this.coolDownBuffRemaining = Math.max(0, this.coolDownBuffRemaining - dt);
    }
    if (this.transientAnimTimer > 0) {
      this.transientAnimTimer = Math.max(0, this.transientAnimTimer - dt);
      if (this.transientAnimTimer === 0) {
        this.transientAnim = null;
      }
    }

    // Animate 3D floating speech bubbles (bouncy pop-in + gentle float + smooth fade-out)
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.age += dt;
      if (b.age >= b.duration) {
        this.disposeBubbleAt(i);
        continue;
      }

      if (b.anchor) {
        b.sprite.position.x = b.anchor.position.x;
        b.sprite.position.z = b.anchor.position.z;
      }
      const floatUp = Math.sin(b.age * 3.5) * 0.04 + b.age * 0.06;
      const anchorY = b.anchor ? b.anchor.position.y : 0;
      b.sprite.position.y = anchorY + b.offsetY + floatUp;

      const popT = Math.min(1, b.age / 0.16);
      const easeOutBack = 1 + 1.4 * Math.pow(popT - 1, 3) + 0.4 * Math.pow(popT - 1, 2);
      const s = Math.max(0.01, easeOutBack);
      b.sprite.scale.set(b.baseScaleX * s, b.baseScaleY * s, 1);

      const remain = b.duration - b.age;
      b.sprite.material.opacity = remain < 0.35 ? Math.max(0, remain / 0.35) : 1;
    }
  }

  private disposeBubbleAt(index: number): void {
    const b = this.bubbles[index];
    this.scene.remove(b.sprite);
    b.sprite.material.map?.dispose();
    b.sprite.material.dispose();
    this.bubbles.splice(index, 1);
  }
}
