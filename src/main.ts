import './styles/game-ui.css';
import type { AnimationState } from './types/game.types';
import { LocalStateSync } from './network/LocalStateSync';
import { KONDANGAN_MAP_CONFIG } from './maps/kondangan.config';
import { KondanganGameScene } from './scenes/KondanganGameScene';
import { initCapacitorPlatform } from './platform/capacitorInit';
import {
  preloadCharacterAssets,
  type CharacterLoadProgress,
} from './graphics/CharacterAssetLoader';
import {
  AssetShowcaseScene,
  type ShowcaseCameraPreset,
} from './scenes/AssetShowcaseScene';

const ANIMATIONS: Array<{ id: AnimationState; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'sneak', label: 'Sneak' },
  { id: 'panic', label: 'PanicRun' },
  { id: 'eat', label: 'Eat' },
  { id: 'phone', label: 'Phone' },
  { id: 'pose', label: 'Pose' },
  { id: 'fan', label: 'Fan' },
  { id: 'nod', label: 'Nod' },
  { id: 'whistle', label: 'Whistle' },
];

const CAMERA_VIEWS: Array<{ id: ShowcaseCameraPreset; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'characters', label: 'Characters' },
  { id: 'food_props', label: 'Buffet & Food' },
  { id: 'pelaminan', label: 'Pelaminan' },
  { id: 'reception', label: 'Reception' },
];

function mountStartupLoadingOverlay(): {
  update: (progress: CharacterLoadProgress) => void;
  dismiss: () => void;
} {
  const overlay = document.createElement('div');
  overlay.className = 'startup-loader-overlay';
  overlay.innerHTML = `
    <div class="startup-loader-card">
      <div class="startup-loader-brand">PLAY IT COOL</div>
      <div class="startup-loader-ribbon">🎋 MISI KONDANGAN</div>
      <div class="startup-loader-bar-track">
        <div class="startup-loader-bar-fill" style="width: 12%"></div>
      </div>
      <div class="startup-loader-status">Menyiapkan tamu kondangan... (0/4)</div>
    </div>
  `;
  document.body.appendChild(overlay);

  const fillEl = overlay.querySelector('.startup-loader-bar-fill') as HTMLDivElement | null;
  const statusEl = overlay.querySelector('.startup-loader-status') as HTMLDivElement | null;

  return {
    update(progress: CharacterLoadProgress) {
      const pct = Math.max(12, Math.round((progress.loaded / Math.max(1, progress.total)) * 100));
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (statusEl) {
        statusEl.textContent = `Menyiapkan tamu kondangan... (${progress.loaded}/${progress.total})`;
      }
    },
    dismiss() {
      overlay.classList.add('fade-out');
      window.setTimeout(() => overlay.remove(), 360);
    },
  };
}

async function bootstrap(): Promise<void> {
  await initCapacitorPlatform();

  const appRoot = document.getElementById('app');
  if (!appRoot) {
    throw new Error('Missing #app container in index.html');
  }

  // Preload & cache all 4 Quaternius animated FBX character templates ONCE at startup
  const loaderUi = mountStartupLoadingOverlay();
  try {
    await preloadCharacterAssets((p) => loaderUi.update(p));
  } catch (err) {
    console.warn('[Bootstrap] Character FBX preload encountered an error, using fallback:', err);
  }

  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');

  if (mode === 'showcase') {
    const stateSync = new LocalStateSync('showcase');
    await stateSync.connect('asset_showcase_gallery');

    const showcase = new AssetShowcaseScene(appRoot, stateSync);
    showcase.start();
    mountShowcaseDebugHud(showcase);
    loaderUi.dismiss();
    return;
  }

  // Default route: Playable Map Kondangan with Budi + Ambient Guest NPCs
  const stateSync = new LocalStateSync('playing');
  await stateSync.connect(KONDANGAN_MAP_CONFIG.id);

  const gameScene = new KondanganGameScene(appRoot, stateSync, KONDANGAN_MAP_CONFIG);
  gameScene.start();
  loaderUi.dismiss();
}

function mountShowcaseDebugHud(showcase: AssetShowcaseScene): void {
  const header = document.createElement('div');
  header.className = 'hud-header';
  header.innerHTML = `
    <div class="hud-title">Play It Cool: Misi Kondangan</div>
    <div class="hud-subtitle">Asset Showcase (?mode=showcase) • Drag to Orbit • Scroll to Zoom</div>
  `;
  document.body.appendChild(header);

  const camBar = document.createElement('div');
  camBar.className = 'hud-camera-bar';

  const camButtons: HTMLButtonElement[] = [];
  for (const preset of CAMERA_VIEWS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-btn' + (preset.id === 'overview' ? ' active' : '');
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      showcase.focusPreset(preset.id);
      camButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
    camButtons.push(btn);
    camBar.appendChild(btn);
  }

  const divider = document.createElement('div');
  divider.className = 'hud-divider';
  camBar.appendChild(divider);

  const spinBtn = document.createElement('button');
  spinBtn.type = 'button';
  spinBtn.className = 'hud-btn';
  spinBtn.textContent = 'Turntable: OFF';
  spinBtn.addEventListener('click', () => {
    const next = !showcase.isTurntableAutoRotate();
    showcase.setTurntableAutoRotate(next);
    spinBtn.textContent = next ? 'Turntable: ON' : 'Turntable: OFF';
    spinBtn.classList.toggle('active', next);
  });
  camBar.appendChild(spinBtn);

  const playLink = document.createElement('a');
  playLink.className = 'hud-btn active';
  playLink.href = window.location.pathname;
  playLink.textContent = 'Play Map';
  camBar.appendChild(playLink);

  document.body.appendChild(camBar);

  const debugBar = document.createElement('div');
  debugBar.className = 'hud-debug-bar';

  const label = document.createElement('span');
  label.className = 'hud-label';
  label.textContent = 'Anim';
  debugBar.appendChild(label);

  const animButtons: HTMLButtonElement[] = [];
  for (const anim of ANIMATIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-btn' + (anim.id === 'idle' ? ' active' : '');
    btn.textContent = anim.label;
    btn.addEventListener('click', () => {
      showcase.setAnimationForAll(anim.id);
      animButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
    animButtons.push(btn);
    debugBar.appendChild(btn);
  }

  document.body.appendChild(debugBar);
}

void bootstrap();
