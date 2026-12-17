import type { TacticalEmoteId } from '../systems/EmoteSystem';
import type { CameraMode } from './CameraController';
import { GameIcons, type GameIconName } from '../ui/GameIcons';

export interface MovementInputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
}

export interface LookDelta {
  deltaYaw: number;
  deltaPitch: number;
}

export interface InputCallbacks {
  onInteract: () => void;
  onEmote: (emoteId: TacticalEmoteId) => void;
  onToggleCamera: () => void;
  onToggleMimic?: () => void;
  onDetectiveScan?: () => void;
  onTogglePocket?: () => void;
  onFakeNoise?: () => void;
  onQuickChat?: (msgIdx: number) => void;
}

const EMOTE_WHEEL_ITEMS: Array<{
  key: string;
  id: TacticalEmoteId;
  icon: GameIconName;
  label: string;
  maxCd: number;
  ox: number;
  oy: number;
}> = [
  { key: '1', id: 'nod', icon: 'emoteNod', label: 'Angguk', maxCd: 6, ox: -178, oy: -12 },
  { key: '2', id: 'phone', icon: 'emotePhone', label: 'Telepon', maxCd: 15, ox: -156, oy: -82 },
  { key: '3', id: 'pose', icon: 'emotePose', label: 'Pose', maxCd: 10, ox: -106, oy: -138 },
  { key: '4', id: 'fan', icon: 'emoteFan', label: 'Kipas', maxCd: 10, ox: -40, oy: -174 },
];

/**
 * Unified Ergonomic 2-Thumb Mobile Landscape & Desktop Input Manager:
 * - Bottom-Left: Translucent Floating Virtual Joystick (moves relative to camera yaw)
 * - Right / Empty Screen: Multi-touch drag camera look (yaw & clamped pitch)
 * - Bottom-Right Thumb Arc:
 *     * Big Primary INTERACT / MAKAN button
 *     * Medium SPRINT hold/toggle button
 *     * Medium FPS/TPS Camera toggle button
 *     * 4 Crisp Emoji Emote buttons with radial conic-gradient cooldown sweeps
 * - Desktop: WASD + Shift + E/Space + 1-4 + V + Click-Drag / PointerLock look
 */
export class InputManager {
  private readonly callbacks: InputCallbacks;
  private readonly canvasEl: HTMLCanvasElement;
  private readonly pressedKeys = new Set<string>();
  private enabled = true;

  // Multi-touch floating virtual joystick state (left thumb)
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyRestCx = 0;
  private joyRestCy = 0;
  private joyX = 0;
  private joyZ = 0;
  private joySprinting = false;
  private joyMaxRadius = 46;

  // Dedicated mobile Sprint thumb button (supports both hold & quick-tap toggle!)
  private sprintTouchHeld = false;
  private sprintToggled = false;
  private sprintDownTime = 0;

  // Multi-touch camera look drag state (right thumb / desktop drag)
  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private lookDownX = 0;
  private lookDownY = 0;
  private lookDownTime = 0;
  private lookMoved = false;
  private accumYaw = 0;
  private accumPitch = 0;
  private readonly touchLookSensitivity = 0.0056;
  private readonly mouseLookSensitivity = 0.0034;

  // Reusable scratch return objects (zero per-frame allocations!)
  private readonly moveOut: MovementInputState = { moveX: 0, moveZ: 0, sprint: false };
  private readonly lookOut: LookDelta = { deltaYaw: 0, deltaPitch: 0 };

  // Hold-interact state (for active eating with Piring Prasmanan)
  private interactTouchHeld = false;

  // Dirty-checking caches for zero unnecessary DOM reflows
  private lastInteractLabel: string | null = '__init__';
  private lastEatingHold = false;
  private lastSprintBtnActive = false;
  private readonly lastEmoteCdText = new Map<TacticalEmoteId, string>();
  private readonly lastEmoteCdPct = new Map<TacticalEmoteId, number>();
  private readonly lastEmoteActive = new Map<TacticalEmoteId, boolean>();

  // DOM elements
  private rootEl: HTMLDivElement | null = null;
  private lookPadEl: HTMLDivElement | null = null;
  private joyBaseEl: HTMLDivElement | null = null;
  private joyKnobEl: HTMLDivElement | null = null;
  private interactBtnEl: HTMLButtonElement | null = null;
  private interactIconEl: HTMLSpanElement | null = null;
  private interactLabelEl: HTMLSpanElement | null = null;
  private lastInteractIcon: GameIconName = 'interact';
  private sprintBtnEl: HTMLButtonElement | null = null;
  private camBtnIconEl: HTMLSpanElement | null = null;
  private camBtnLabelEl: HTMLSpanElement | null = null;
  private portraitPromptEl: HTMLDivElement | null = null;
  private readonly emoteButtons = new Map<
    TacticalEmoteId,
    { btn: HTMLButtonElement; cdEl: HTMLSpanElement; sweepEl: HTMLSpanElement; maxCd: number }
  >();

  constructor(canvasEl: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvasEl = canvasEl;
    this.callbacks = callbacks;
    this.mountTouchControls();
    this.mountPortraitPrompt();
    this.recalcJoystickBounds();
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handlePointerLockMouseMove);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('orientationchange', this.handleViewportChange);
  }

  public setVisible(visible: boolean): void {
    if (this.rootEl) {
      this.rootEl.style.display = visible ? 'block' : 'none';
    }
    if (visible) {
      this.recalcJoystickBounds();
    } else {
      this.setEnabled(false);
    }
  }

  public setEnabled(next: boolean): void {
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) {
      this.interactTouchHeld = false;
      this.sprintTouchHeld = false;
      this.sprintToggled = false;
      this.joyPointerId = null;
      this.lookPointerId = null;
      this.joyX = 0;
      this.joyZ = 0;
      this.joySprinting = false;
      this.accumYaw = 0;
      this.accumPitch = 0;
      this.syncSprintVisual(false);
      if (document.pointerLockElement === this.canvasEl) {
        document.exitPointerLock();
      }
      this.resetJoystickVisual();
    }
  }

  public setCameraModeLabel(mode: CameraMode): void {
    if (this.camBtnLabelEl) {
      this.camBtnLabelEl.textContent = mode === 'fps' ? 'FPS' : 'TPS';
    }
    if (this.camBtnIconEl) {
      this.camBtnIconEl.innerHTML = mode === 'fps' ? GameIcons.cameraFps : GameIcons.cameraTps;
    }
  }

  public getMovement(): MovementInputState {
    if (!this.enabled) {
      this.moveOut.moveX = 0;
      this.moveOut.moveZ = 0;
      this.moveOut.sprint = false;
      return this.moveOut;
    }

    let kx = 0;
    let kz = 0;

    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) kx -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) kx += 1;
    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) kz -= 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) kz += 1;

    const kLen = Math.hypot(kx, kz);
    if (kLen > 0.001) {
      kx /= kLen;
      kz /= kLen;
    }

    const jLen = Math.hypot(this.joyX, this.joyZ);
    const useJoy = jLen > 0.08 && kLen < 0.01;
    this.moveOut.moveX = useJoy ? this.joyX : kx;
    this.moveOut.moveZ = useJoy ? this.joyZ : kz;

    const moving = kLen > 0.01 || useJoy;
    const keySprint =
      this.pressedKeys.has('ShiftLeft') || this.pressedKeys.has('ShiftRight');
    const wantSprint =
      keySprint || this.sprintTouchHeld || this.sprintToggled || (useJoy && this.joySprinting);
    this.moveOut.sprint = moving && wantSprint;

    this.syncSprintVisual(this.sprintTouchHeld || this.sprintToggled || (moving && keySprint));
    return this.moveOut;
  }

  public consumeLookDelta(): LookDelta {
    if (!this.enabled) {
      this.accumYaw = 0;
      this.accumPitch = 0;
    }
    this.lookOut.deltaYaw = this.accumYaw;
    this.lookOut.deltaPitch = this.accumPitch;
    this.accumYaw = 0;
    this.accumPitch = 0;
    return this.lookOut;
  }

  public isInteractHeld(): boolean {
    if (!this.enabled) return false;
    return (
      this.interactTouchHeld ||
      this.pressedKeys.has('KeyE') ||
      this.pressedKeys.has('Space')
    );
  }

  public setInteractContext(label: string | null, isEatingHoldHint = false): void {
    if (!this.interactBtnEl || !this.interactLabelEl) return;
    if (this.lastInteractLabel === label && this.lastEatingHold === isEatingHoldHint) return;
    this.lastInteractLabel = label;
    this.lastEatingHold = isEatingHoldHint;

    let iconKey: GameIconName = 'interact';
    if (label) {
      const upper = label.toUpperCase();
      if (upper.includes('MERONTA')) {
        iconKey = 'struggle';
      } else if (upper.includes('COPET')) {
        iconKey = 'key';
      } else if (upper.includes('BUKA GEMBOK')) {
        iconKey = 'unlock';
      } else if (upper.includes('CONGKEL')) {
        iconKey = 'lockpick';
      } else if (upper.includes('SPLASH') || upper.includes('LEMPAR')) {
        iconKey = 'splash';
      } else if (upper.includes('GEDOR') || upper.includes('POS SATPAM')) {
        iconKey = 'jail';
      } else if (upper.includes('DUDUK') || upper.includes('BERDIRI') || upper.includes('SIT')) {
        iconKey = 'sit';
      } else if (upper.includes('NIMBRUNG')) {
        iconKey = 'quickChat';
      } else if (upper.includes('NGUMPET') || upper.includes('SEMBUNYI') || upper.includes('KELUAR') || upper.includes('HIDE')) {
        iconKey = 'hide';
      } else if (upper.includes('SABOTASE') || upper.includes('LISTRIK') || upper.includes('LAMPU') || upper.includes('DISCO') || upper.includes('KOPLO')) {
        iconKey = 'sprint';
      } else if (upper.includes('GANTI') || upper.includes('BAJU') || upper.includes('TAG')) {
        iconKey = 'disguise';
      }

      this.interactBtnEl.classList.add('ready');
      this.interactBtnEl.classList.toggle('eating-hold', isEatingHoldHint);
      this.interactLabelEl.textContent = label;
    } else {
      this.interactBtnEl.classList.remove('ready', 'eating-hold');
      this.interactLabelEl.textContent = 'INTERACT';
    }

    if (this.interactIconEl && this.lastInteractIcon !== iconKey) {
      this.lastInteractIcon = iconKey;
      this.interactIconEl.innerHTML = GameIcons[iconKey];
    }
  }

  public updateEmoteCooldowns(
    nodCd: number,
    phoneCd: number,
    poseCd: number,
    fanCd: number,
    fakeCallActive: boolean,
    coolDownActive: boolean,
  ): void {
    this.updateSingleEmoteBtn('nod', nodCd, false);
    this.updateSingleEmoteBtn('phone', phoneCd, fakeCallActive);
    this.updateSingleEmoteBtn('pose', poseCd, false);
    this.updateSingleEmoteBtn('fan', fanCd, coolDownActive);
  }

  private updateSingleEmoteBtn(id: TacticalEmoteId, rem: number, isBuffActive: boolean): void {
    const entry = this.emoteButtons.get(id);
    if (!entry) return;
    const onCd = rem > 0.05;
    const text = onCd ? `${Math.ceil(rem)}` : '';
    const pct = onCd ? Math.min(100, Math.round((rem / entry.maxCd) * 100)) : 0;

    if (this.lastEmoteCdText.get(id) !== text) {
      this.lastEmoteCdText.set(id, text);
      entry.btn.classList.toggle('on-cooldown', onCd);
      entry.cdEl.textContent = text;
    }

    if (this.lastEmoteCdPct.get(id) !== pct) {
      this.lastEmoteCdPct.set(id, pct);
      entry.sweepEl.style.setProperty('--cd-pct', String(pct));
    }

    if (this.lastEmoteActive.get(id) !== isBuffActive) {
      this.lastEmoteActive.set(id, isBuffActive);
      entry.btn.classList.toggle('active', isBuffActive);
    }
  }

  private syncSprintVisual(active: boolean): void {
    if (!this.sprintBtnEl || this.lastSprintBtnActive === active) return;
    this.lastSprintBtnActive = active;
    this.sprintBtnEl.classList.toggle('active', active);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handlePointerLockMouseMove);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('resize', this.handleViewportChange);
    window.removeEventListener('orientationchange', this.handleViewportChange);
    if (document.pointerLockElement === this.canvasEl) {
      document.exitPointerLock();
    }
    if (this.rootEl && this.rootEl.parentElement) {
      this.rootEl.parentElement.removeChild(this.rootEl);
    }
    if (this.portraitPromptEl && this.portraitPromptEl.parentElement) {
      this.portraitPromptEl.parentElement.removeChild(this.portraitPromptEl);
    }
    this.rootEl = null;
    this.portraitPromptEl = null;
    this.emoteButtons.clear();
  }

  private mountPortraitPrompt(): void {
    const prompt = document.createElement('div');
    prompt.className = 'portrait-rotate-prompt';
    prompt.innerHTML = `
      <div class="portrait-rotate-pill">
        <span class="portrait-rotate-icon">${GameIcons.rotatePhone}</span>
        <span class="portrait-rotate-text">Putar HP ke Landscape</span>
        <button type="button" class="portrait-dismiss-btn" aria-label="Tutup">✕</button>
      </div>
    `;
    const dismissBtn = prompt.querySelector('.portrait-dismiss-btn') as HTMLButtonElement | null;
    dismissBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      prompt.classList.add('dismissed');
    });
    document.body.appendChild(prompt);
    this.portraitPromptEl = prompt;
  }

  private readonly handleViewportChange = (): void => {
    this.recalcJoystickBounds();
    if (this.portraitPromptEl && window.innerWidth > window.innerHeight) {
      this.portraitPromptEl.classList.remove('dismissed');
    }
  };

  private recalcJoystickBounds(): void {
    if (!this.joyBaseEl) return;
    const prevTransform = this.joyBaseEl.style.transform;
    this.joyBaseEl.style.transform = 'translate(0px, 0px)';
    const rect = this.joyBaseEl.getBoundingClientRect();
    if (rect.width > 10) {
      this.joyRestCx = rect.left + rect.width * 0.5;
      this.joyRestCy = rect.top + rect.height * 0.5;
      this.joyMaxRadius = Math.max(34, rect.width * 0.39);
    }
    if (this.joyPointerId !== null) {
      this.joyBaseEl.style.transform = prevTransform;
    }
  }

  private mountTouchControls(): void {
    const root = document.createElement('div');
    root.className = 'touch-controls-layer';

    // Full-screen empty-area Touch-Drag / Mouse-Drag Look Pad
    const lookPad = document.createElement('div');
    lookPad.className = 'camera-look-pad';
    lookPad.addEventListener('pointerdown', this.handleLookDown);
    lookPad.addEventListener('pointermove', this.handleLookMove);
    lookPad.addEventListener('pointerup', this.handleLookUp);
    lookPad.addEventListener('pointercancel', this.handleLookUp);
    root.appendChild(lookPad);
    this.lookPadEl = lookPad;

    // Bottom-Left Translucent Floating Virtual Joystick
    const joyZone = document.createElement('div');
    joyZone.className = 'joy-zone';

    const joyBase = document.createElement('div');
    joyBase.className = 'joy-base';

    const joyKnob = document.createElement('div');
    joyKnob.className = 'joy-knob';
    joyBase.appendChild(joyKnob);
    joyZone.appendChild(joyBase);

    const joyHint = document.createElement('div');
    joyHint.className = 'joy-hint';
    joyHint.textContent = 'WASD • Drag Look • Shift Sprint';
    joyZone.appendChild(joyHint);

    joyZone.addEventListener('pointerdown', this.handleJoyDown);
    joyZone.addEventListener('pointermove', this.handleJoyMove);
    joyZone.addEventListener('pointerup', this.handleJoyUp);
    joyZone.addEventListener('pointercancel', this.handleJoyUp);

    // Bottom-Right Juicy Thumb Arc Action Cluster
    const actionCluster = document.createElement('div');
    actionCluster.className = 'action-cluster';

    // 4 Crisp Custom SVG Emote Buttons with radial cooldown sweep
    for (const item of EMOTE_WHEEL_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emote-circle-btn';
      btn.title = `${item.label} (Key ${item.key})`;
      btn.style.setProperty('--ox', `${item.ox}px`);
      btn.style.setProperty('--oy', `${item.oy}px`);
      btn.style.transform = `translate(${item.ox}px, ${item.oy}px)`;
      btn.innerHTML = `
        <span class="emote-icon">${GameIcons[item.icon]}</span>
        <span class="emote-key">${item.key}</span>
        <span class="emote-cd-sweep"></span>
        <span class="emote-cd"></span>
      `;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!this.enabled) return;
        this.callbacks.onEmote(item.id);
      });

      const cdEl = btn.querySelector('.emote-cd') as HTMLSpanElement;
      const sweepEl = btn.querySelector('.emote-cd-sweep') as HTMLSpanElement;
      this.emoteButtons.set(item.id, { btn, cdEl, sweepEl, maxCd: item.maxCd });
      actionCluster.appendChild(btn);
    }

    // Medium SPRINT Thumb Button (Hold OR Quick-Tap Toggle!)
    const sprintBtn = document.createElement('button');
    sprintBtn.type = 'button';
    sprintBtn.className = 'thumb-action-btn sprint-thumb-btn';
    sprintBtn.title = 'Sprint (Shift)';
    sprintBtn.innerHTML = `<span class="thumb-btn-icon">${GameIcons.sprint}</span><span class="thumb-btn-label">LARI</span>`;
    sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.enabled) return;
      this.sprintTouchHeld = true;
      this.sprintDownTime = performance.now();
      try {
        sprintBtn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    });
    sprintBtn.addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const heldMs = performance.now() - this.sprintDownTime;
      this.sprintTouchHeld = false;
      if (heldMs < 240) {
        this.sprintToggled = !this.sprintToggled;
      } else {
        this.sprintToggled = false;
      }
    });
    sprintBtn.addEventListener('pointercancel', () => {
      this.sprintTouchHeld = false;
    });
    this.sprintBtnEl = sprintBtn;
    actionCluster.appendChild(sprintBtn);

    // Medium FPS / TPS Camera Toggle Button right in the thumb arc!
    const camBtn = document.createElement('button');
    camBtn.type = 'button';
    camBtn.className = 'thumb-action-btn cam-thumb-btn';
    camBtn.title = 'Switch Camera FPS / TPS (Key V)';
    camBtn.innerHTML = `<span class="thumb-btn-icon">${GameIcons.cameraFps}</span><span class="thumb-btn-label">FPS</span>`;
    camBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.enabled) return;
      this.callbacks.onToggleCamera();
    });
    this.camBtnIconEl = camBtn.querySelector('.thumb-btn-icon') as HTMLSpanElement;
    this.camBtnLabelEl = camBtn.querySelector('.thumb-btn-label') as HTMLSpanElement;
    actionCluster.appendChild(camBtn);

    // Big Primary INTERACT Button with custom SVG icon + bold dynamic context label
    const interactBtn = document.createElement('button');
    interactBtn.type = 'button';
    interactBtn.className = 'interact-btn';
    interactBtn.innerHTML = `
      <span class="interact-icon">${GameIcons.interact}</span>
      <span class="interact-text">INTERACT</span>
      <span class="interact-badge">E</span>
    `;

    interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.enabled) return;
      this.interactTouchHeld = true;
      try {
        interactBtn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      this.callbacks.onInteract();
    });
    interactBtn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      this.interactTouchHeld = false;
    });
    interactBtn.addEventListener('pointercancel', () => {
      this.interactTouchHeld = false;
    });

    const iconSpan = interactBtn.querySelector('.interact-icon') as HTMLSpanElement;
    const labelSpan = interactBtn.querySelector('.interact-text') as HTMLSpanElement;
    actionCluster.appendChild(interactBtn);

    root.appendChild(joyZone);
    root.appendChild(actionCluster);
    document.body.appendChild(root);

    this.rootEl = root;
    this.joyBaseEl = joyBase;
    this.joyKnobEl = joyKnob;
    this.interactBtnEl = interactBtn;
    this.interactIconEl = iconSpan;
    this.interactLabelEl = labelSpan;
  }

  private resetJoystickVisual(): void {
    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    }
    if (this.joyBaseEl) {
      this.joyBaseEl.classList.remove('active', 'sprinting');
      this.joyBaseEl.style.transform = 'translate(0px, 0px)';
    }
  }

  private readonly handleJoyDown = (e: PointerEvent): void => {
    if (!this.enabled || this.joyPointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();
    this.joyPointerId = e.pointerId;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    if (this.joyBaseEl) {
      this.recalcJoystickBounds();
      const restCx = this.joyRestCx;
      const restCy = this.joyRestCy;
      const maxShift = Math.max(24, this.joyMaxRadius * 1.15);
      const shiftX = Math.max(-maxShift * 0.55, Math.min(maxShift, e.clientX - restCx));
      const shiftY = Math.max(-maxShift, Math.min(maxShift * 0.55, e.clientY - restCy));
      this.joyBaseEl.style.transform = `translate(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px)`;
      this.joyOriginX = restCx + shiftX;
      this.joyOriginY = restCy + shiftY;
      this.joyBaseEl.classList.add('active');
    } else {
      this.joyOriginX = e.clientX;
      this.joyOriginY = e.clientY;
    }
    this.updateJoystickVector(e.clientX, e.clientY);
  };

  private readonly handleJoyMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    this.updateJoystickVector(e.clientX, e.clientY);
  };

  private readonly handleJoyUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    this.joyPointerId = null;
    this.joyX = 0;
    this.joyZ = 0;
    this.joySprinting = false;
    this.resetJoystickVisual();
  };

  private updateJoystickVector(clientX: number, clientY: number): void {
    const dx = clientX - this.joyOriginX;
    const dy = clientY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.joyMaxRadius);
    const angle = Math.atan2(dy, dx);

    const knobX = Math.cos(angle) * clamped;
    const knobY = Math.sin(angle) * clamped;

    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = `translate(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px)`;
    }

    const norm = clamped / this.joyMaxRadius;
    if (norm < 0.12) {
      this.joyX = 0;
      this.joyZ = 0;
      this.joySprinting = false;
    } else {
      this.joyX = Math.cos(angle) * norm;
      this.joyZ = Math.sin(angle) * norm;
      this.joySprinting = norm > 0.92;
    }

    if (this.joyBaseEl) {
      this.joyBaseEl.classList.toggle('sprinting', this.joySprinting || this.sprintToggled);
    }
  }

  private readonly handleLookDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.lookPointerId !== null) return;

    this.lookPointerId = e.pointerId;
    this.lookLastX = e.clientX;
    this.lookLastY = e.clientY;
    this.lookDownX = e.clientX;
    this.lookDownY = e.clientY;
    this.lookDownTime = performance.now();
    this.lookMoved = false;

    if (this.lookPadEl) {
      this.lookPadEl.setPointerCapture(e.pointerId);
    }
  };

  private readonly handleLookMove = (e: PointerEvent): void => {
    if (!this.enabled || e.pointerId !== this.lookPointerId) return;
    if (document.pointerLockElement === this.canvasEl) return;

    const dx = e.clientX - this.lookLastX;
    const dy = e.clientY - this.lookLastY;
    this.lookLastX = e.clientX;
    this.lookLastY = e.clientY;

    if (Math.hypot(e.clientX - this.lookDownX, e.clientY - this.lookDownY) > 6) {
      this.lookMoved = true;
    }

    const sens =
      e.pointerType === 'mouse' ? this.mouseLookSensitivity : this.touchLookSensitivity;
    this.accumYaw -= dx * sens;
    this.accumPitch -= dy * sens * 0.85;
  };

  private readonly handleLookUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.lookPointerId) return;
    this.lookPointerId = null;

    if (
      this.enabled &&
      e.pointerType === 'mouse' &&
      !this.lookMoved &&
      performance.now() - this.lookDownTime < 260 &&
      document.pointerLockElement !== this.canvasEl &&
      typeof this.canvasEl.requestPointerLock === 'function'
    ) {
      try {
        const p = this.canvasEl.requestPointerLock() as unknown as Promise<void> | undefined;
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      } catch {
        // Click-drag fallback always remains active
      }
    }
  };

  private readonly handlePointerLockMouseMove = (e: MouseEvent): void => {
    if (!this.enabled || document.pointerLockElement !== this.canvasEl) return;
    const dx = Math.max(-180, Math.min(180, e.movementX));
    const dy = Math.max(-180, Math.min(180, e.movementY));
    this.accumYaw -= dx * this.mouseLookSensitivity;
    this.accumPitch -= dy * this.mouseLookSensitivity * 0.85;
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (e.repeat) return;
    this.pressedKeys.add(e.code);

    if (e.code === 'KeyE' || e.code === 'Space') {
      e.preventDefault();
      this.callbacks.onInteract();
    } else if (e.code === 'KeyV') {
      e.preventDefault();
      this.callbacks.onToggleCamera();
    } else if (e.code === 'KeyC') {
      e.preventDefault();
      this.callbacks.onToggleMimic?.();
    } else if (e.code === 'KeyQ') {
      e.preventDefault();
      this.callbacks.onDetectiveScan?.();
    } else if (e.code === 'KeyF') {
      e.preventDefault();
      this.callbacks.onTogglePocket?.();
    } else if (e.code === 'KeyG') {
      e.preventDefault();
      this.callbacks.onFakeNoise?.();
    } else if (e.code === 'Digit1') {
      this.callbacks.onEmote('nod');
    } else if (e.code === 'Digit2') {
      this.callbacks.onEmote('phone');
    } else if (e.code === 'Digit3') {
      this.callbacks.onEmote('pose');
    } else if (e.code === 'Digit4') {
      this.callbacks.onEmote('fan');
    } else if (e.code === 'Digit5') {
      this.callbacks.onQuickChat?.(0);
    } else if (e.code === 'Digit6') {
      this.callbacks.onQuickChat?.(1);
    } else if (e.code === 'Digit7') {
      this.callbacks.onQuickChat?.(2);
    } else if (e.code === 'Digit8') {
      this.callbacks.onQuickChat?.(3);
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.pressedKeys.delete(e.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.interactTouchHeld = false;
    this.sprintTouchHeld = false;
    this.sprintToggled = false;
    this.joyPointerId = null;
    this.lookPointerId = null;
    this.joyX = 0;
    this.joyZ = 0;
    this.joySprinting = false;
    this.accumYaw = 0;
    this.accumPitch = 0;
    this.syncSprintVisual(false);
    this.resetJoystickVisual();
  };
}
