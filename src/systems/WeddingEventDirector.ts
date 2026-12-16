import * as THREE from 'three';
import { i18nStore } from '../i18n/translations';
import type { SoundEngine } from '../audio/SoundEngine';
import type { CampaignAct } from './MissionSystem';

export type McChaosEventId = 'photo_session' | 'golden_spotlight' | 'buffet_inspection';

export interface WeddingEventCallbacks {
  onSpotlightOutcome: (outcome: 'win' | 'fail') => void;
}

const EVENT_POOL: readonly McChaosEventId[] = [
  'photo_session',
  'golden_spotlight',
  'buffet_inspection',
];

/**
 * Live "Wedding MC Director" Chaos Event System (Phase 6B):
 * Every 45-60 seconds during Acts 2-4, broadcasts a hilarious PA announcement
 * ("📢 MC RESEPSI: ...") with chime audio that dynamically shifts the venue for 15 seconds:
 *  - Event A: "Sesi Foto Bareng di Pelaminan!" (guests flock to Pelaminan; 2x emote bluff bonus near stage)
 *  - Event B: "Lampu Sorot Tamu Beruntung!" (sweeping 3D golden spotlight; pop any Emote in 3s for -10% + applause, or +20% freeze!)
 *  - Event C: "Cek Katering Keliling!" (Head WO sweeps rapidly to inspect the West Buffet!)
 */
export class WeddingEventDirector {
  private readonly scene: THREE.Scene;
  private readonly sound: SoundEngine;
  private readonly callbacks: WeddingEventCallbacks;

  private activeEvent: McChaosEventId | null = null;
  private eventRemaining = 0;
  private nextEventCooldown = 24.0;
  private lastEventIdx = -1;

  // Golden Spotlight 3D visual (2 lightweight meshes, hidden when inactive)
  private readonly spotlightGroup = new THREE.Group();
  private readonly spotlightPos = new THREE.Vector3(0, 0, -2);
  private spotlightChallengeActive = false;
  private spotlightChallengeTimer = 0;
  private spotlightHitCooldown = 0;

  // DOM PA Banner + Spotlight Reaction Prompt
  private paBannerEl: HTMLDivElement | null = null;
  private spotlightPromptEl: HTMLDivElement | null = null;

  constructor(
    scene: THREE.Scene,
    sound: SoundEngine,
    callbacks: WeddingEventCallbacks,
  ) {
    this.scene = scene;
    this.sound = sound;
    this.callbacks = callbacks;

    this.buildSpotlightVisual();
    this.mountDom();
  }

  public getActiveEvent(): McChaosEventId | null {
    return this.activeEvent;
  }

  public getEventRemaining(): number {
    return this.eventRemaining;
  }

  public isPhotoSessionActive(): boolean {
    return this.activeEvent === 'photo_session';
  }

  public isBuffetInspectionActive(): boolean {
    return this.activeEvent === 'buffet_inspection';
  }

  public isSpotlightChallengeActive(): boolean {
    return this.spotlightChallengeActive;
  }

  public reset(): void {
    this.activeEvent = null;
    this.eventRemaining = 0;
    this.nextEventCooldown = 24.0;
    this.spotlightChallengeActive = false;
    this.spotlightChallengeTimer = 0;
    this.spotlightHitCooldown = 0;
    this.spotlightGroup.visible = false;
    this.paBannerEl?.classList.remove('open');
    this.spotlightPromptEl?.classList.remove('open');
  }

  /**
   * Called whenever Budi triggers any Emote [1-4] to check if it clears the Golden Spotlight challenge!
   */
  public notifyPlayerEmote(): boolean {
    if (!this.spotlightChallengeActive) return false;
    this.spotlightChallengeActive = false;
    this.spotlightChallengeTimer = 0;
    this.spotlightHitCooldown = 7.0;
    this.spotlightPromptEl?.classList.remove('open');
    this.sound.playApplause();
    this.callbacks.onSpotlightOutcome('win');
    return true;
  }

  public update(
    dt: number,
    elapsed: number,
    act: CampaignAct,
    isPlaying: boolean,
    isQte: boolean,
    playerPos: THREE.Vector3,
    isPlayerHidden: boolean,
  ): void {
    if (!isPlaying || act < 2) {
      if (this.spotlightGroup.visible) this.spotlightGroup.visible = false;
      this.paBannerEl?.classList.remove('open');
      this.spotlightPromptEl?.classList.remove('open');
      return;
    }

    const effDt = isQte ? dt * 0.1 : dt;

    if (this.spotlightHitCooldown > 0) {
      this.spotlightHitCooldown = Math.max(0, this.spotlightHitCooldown - effDt);
    }

    if (this.activeEvent) {
      this.eventRemaining -= effDt;

      // Update active Golden Spotlight sweeping across Main Hall!
      if (this.activeEvent === 'golden_spotlight') {
        this.spotlightGroup.visible = true;
        const sx = Math.sin(elapsed * 0.72) * 8.4;
        const sz = -2.2 + Math.cos(elapsed * 0.51) * 7.2;
        this.spotlightPos.set(sx, 0, sz);
        this.spotlightGroup.position.set(sx, 0, sz);
        this.spotlightGroup.rotation.y = elapsed * 1.4;

        const dToPlayer = Math.hypot(playerPos.x - sx, playerPos.z - sz);
        if (
          !this.spotlightChallengeActive &&
          !isPlayerHidden &&
          this.spotlightHitCooldown <= 0 &&
          dToPlayer <= 2.45
        ) {
          this.spotlightChallengeActive = true;
          this.spotlightChallengeTimer = 3.0;
          this.sound.playAlert();
          this.updateSpotlightPromptUi();
          this.spotlightPromptEl?.classList.add('open');
        }

        if (this.spotlightChallengeActive) {
          this.spotlightChallengeTimer -= effDt;
          this.updateSpotlightPromptUi();
          if (this.spotlightChallengeTimer <= 0) {
            this.spotlightChallengeActive = false;
            this.spotlightHitCooldown = 6.5;
            this.spotlightPromptEl?.classList.remove('open');
            this.sound.playBuffPenalty();
            this.callbacks.onSpotlightOutcome('fail');
          }
        }
      } else {
        this.spotlightGroup.visible = false;
      }

      if (this.eventRemaining <= 0) {
        this.endActiveEvent();
      }
    } else {
      this.spotlightGroup.visible = false;
      this.nextEventCooldown -= effDt;
      if (this.nextEventCooldown <= 0) {
        this.triggerNextRandomEvent();
      }
    }
  }

  public dispose(): void {
    this.scene.remove(this.spotlightGroup);
    this.paBannerEl?.remove();
    this.spotlightPromptEl?.remove();
    this.paBannerEl = null;
    this.spotlightPromptEl = null;
  }

  private triggerNextRandomEvent(): void {
    let idx = Math.floor(Math.random() * EVENT_POOL.length);
    if (idx === this.lastEventIdx) {
      idx = (idx + 1) % EVENT_POOL.length;
    }
    this.lastEventIdx = idx;

    this.activeEvent = EVENT_POOL[idx];
    this.eventRemaining = 15.0;
    this.spotlightChallengeActive = false;
    this.spotlightHitCooldown = 0;

    this.sound.playPaChime();
    this.renderPaBanner(this.activeEvent);
    this.paBannerEl?.classList.add('open');
  }

  private endActiveEvent(): void {
    this.activeEvent = null;
    this.eventRemaining = 0;
    this.spotlightGroup.visible = false;
    this.spotlightChallengeActive = false;
    this.spotlightPromptEl?.classList.remove('open');
    this.paBannerEl?.classList.remove('open');
    // Schedule next PA chaos event in 45–58 seconds!
    this.nextEventCooldown = 45 + Math.random() * 13;
  }

  private buildSpotlightVisual(): void {
    // Glowing golden floor circle
    const discGeo = new THREE.CircleGeometry(2.3, 28);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = 0.045;
    this.spotlightGroup.add(disc);

    // Translucent volumetric golden light cone descending from canopy
    const beamGeo = new THREE.CylinderGeometry(0.45, 2.35, 6.2, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe88c,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 3.1;
    this.spotlightGroup.add(beam);

    this.spotlightGroup.visible = false;
    this.scene.add(this.spotlightGroup);
  }

  private mountDom(): void {
    const pa = document.createElement('div');
    pa.className = 'mc-pa-banner';
    document.body.appendChild(pa);
    this.paBannerEl = pa;

    const sp = document.createElement('div');
    sp.className = 'spotlight-prompt-banner';
    document.body.appendChild(sp);
    this.spotlightPromptEl = sp;
  }

  private renderPaBanner(ev: McChaosEventId): void {
    if (!this.paBannerEl) return;
    const tr = i18nStore.t();
    let title = tr.mcPhotoTitle;
    let body = tr.mcPhotoBody;
    let icon = '📸';

    if (ev === 'golden_spotlight') {
      title = tr.mcSpotlightTitle;
      body = tr.mcSpotlightBody;
      icon = '🌟';
    } else if (ev === 'buffet_inspection') {
      title = tr.mcBuffetTitle;
      body = tr.mcBuffetBody;
      icon = '🕵️';
    }

    this.paBannerEl.innerHTML = `
      <div class="mc-pa-top">${tr.mcPrefix} • ${icon} ${title}</div>
      <div class="mc-pa-body">${body}</div>
    `;
  }

  private updateSpotlightPromptUi(): void {
    if (!this.spotlightPromptEl) return;
    const tr = i18nStore.t();
    const sec = Math.max(0, this.spotlightChallengeTimer).toFixed(1);
    this.spotlightPromptEl.textContent = `${tr.spotlightPrompt} (${sec}s)`;
  }
}
