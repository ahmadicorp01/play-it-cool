import { i18nStore, type GraphicsQuality } from '../i18n/translations';
import { formatMatchTime } from '../systems/GameStateManager';
import type { SoundEngine } from '../audio/SoundEngine';
import { APP_VERSION, CHANGELOG_RELEASES } from '../config/version';
import { GameIcons } from './GameIcons';

export interface MainMenuCallbacks {
  onStartKondangan: () => void;
  onOpenMultiplayer: () => void;
  onToggleQuality: (next: GraphicsQuality) => void;
}

/**
 * Cinematic Eye-Level Mobile Game Main Menu (Phase 5B):
 * - Zero bulky center SaaS card! Open viewport showcasing the live bustling wedding hall.
 * - Bold stylized arched PLAY IT COOL logo + tilted MISI KONDANGAN ribbon badge at upper-center.
 * - One big juicy tactile golden MAIN SEKARANG button + compact best record chip at lower-center.
 * - Compact corner icon buttons opening clean Mode Selector, Settings (ID/EN, Quality, Showcase),
 *   and 3-Card How-To-Play modals.
 */
export class MainMenuOverlay {
  private readonly callbacks: MainMenuCallbacks;
  private readonly sound: SoundEngine;
  private readonly unsubscribe: () => void;

  private menuEl: HTMLDivElement | null = null;
  private htpEl: HTMLDivElement | null = null;
  private modesEl: HTMLDivElement | null = null;
  private settingsEl: HTMLDivElement | null = null;
  private endingsEl: HTMLDivElement | null = null;
  private changelogEl: HTMLDivElement | null = null;
  private visible = true;
  private startAfterHtp = false;

  constructor(sound: SoundEngine, callbacks: MainMenuCallbacks) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.mountContainers();
    this.render();
    this.unsubscribe = i18nStore.subscribe(() => this.render());
  }

  public show(): void {
    this.visible = true;
    this.render();
    if (this.menuEl) {
      this.menuEl.classList.add('open');
      this.menuEl.removeAttribute('aria-hidden');
      this.menuEl.inert = false;
    }
  }

  public hide(): void {
    this.visible = false;
    const allOverlays = [
      this.menuEl,
      this.htpEl,
      this.modesEl,
      this.settingsEl,
      this.endingsEl,
      this.changelogEl,
    ];
    for (const el of allOverlays) {
      if (!el) continue;
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
      el.inert = true;
    }
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public openHowToPlay(launchGameOnClose = false): void {
    this.startAfterHtp = launchGameOnClose;
    this.renderHowToPlay();
    this.setModalOpen(this.htpEl, true);
  }

  private setModalOpen(el: HTMLDivElement | null, open: boolean): void {
    if (!el) return;
    el.classList.toggle('open', open);
    if (open) {
      el.removeAttribute('aria-hidden');
      el.inert = false;
    } else {
      el.setAttribute('aria-hidden', 'true');
      el.inert = true;
    }
  }

  public dispose(): void {
    this.unsubscribe();
    this.menuEl?.remove();
    this.htpEl?.remove();
    this.modesEl?.remove();
    this.settingsEl?.remove();
    this.endingsEl?.remove();
    this.changelogEl?.remove();
    this.menuEl = null;
    this.htpEl = null;
    this.modesEl = null;
    this.settingsEl = null;
    this.endingsEl = null;
    this.changelogEl = null;
  }

  private mountContainers(): void {
    const menu = document.createElement('div');
    menu.className = 'mainmenu-overlay open';
    document.body.appendChild(menu);
    this.menuEl = menu;

    const htp = document.createElement('div');
    htp.className = 'htp-overlay';
    htp.setAttribute('aria-hidden', 'true');
    htp.inert = true;
    document.body.appendChild(htp);
    this.htpEl = htp;

    const modes = document.createElement('div');
    modes.className = 'game-modal-overlay';
    modes.setAttribute('aria-hidden', 'true');
    modes.inert = true;
    document.body.appendChild(modes);
    this.modesEl = modes;

    const settings = document.createElement('div');
    settings.className = 'game-modal-overlay';
    settings.setAttribute('aria-hidden', 'true');
    settings.inert = true;
    document.body.appendChild(settings);
    this.settingsEl = settings;

    const endings = document.createElement('div');
    endings.className = 'game-modal-overlay';
    endings.setAttribute('aria-hidden', 'true');
    endings.inert = true;
    document.body.appendChild(endings);
    this.endingsEl = endings;

    const changelog = document.createElement('div');
    changelog.className = 'game-modal-overlay';
    changelog.setAttribute('aria-hidden', 'true');
    changelog.inert = true;
    document.body.appendChild(changelog);
    this.changelogEl = changelog;
  }

  private render(): void {
    if (!this.menuEl) return;

    const tr = i18nStore.t();
    const prog = i18nStore.getProgress();
    const lang = i18nStore.getLang();
    const bestTimeStr =
      prog.bestTimeSeconds !== null ? formatMatchTime(prog.bestTimeSeconds) : '--:--';
    const bestRankStr = prog.bestGrade ?? '-';
    const endingsCount = prog.unlockedEndings.length;

    this.menuEl.innerHTML = `
      <div class="menu-corners-top">
        <div class="menu-corner-left">
          <button type="button" class="tactile-btn menu-mode-pill" data-act="modes">
            🗺️ <span>${lang === 'id' ? 'Pilih Mode' : 'Game Modes'}</span>
          </button>
          <button type="button" class="menu-version-pill" data-act="changelog" title="${lang === 'id' ? 'Lihat Catatan Update' : 'View Changelog'}">
            <span class="menu-version-dot"></span>
            <span>${APP_VERSION}</span>
          </button>
        </div>

        <div class="menu-corner-right">
          <button type="button" class="tactile-btn icon-round-btn" data-act="fullscreen" title="Fullscreen">
            ${document.fullscreenElement ? GameIcons.exitFullscreen : GameIcons.fullscreen}
          </button>
          <button type="button" class="tactile-btn icon-round-btn" data-act="mute" title="Audio">
            ${this.sound.isMuted() ? GameIcons.soundOff : GameIcons.soundOn}
          </button>
          <button type="button" class="tactile-btn icon-round-btn" data-act="htp" title="${tr.howToPlayBtn}">
            ${GameIcons.help}
          </button>
          <button type="button" class="tactile-btn icon-round-btn" data-act="settings" title="Settings">
            ${GameIcons.settings}
          </button>
        </div>
      </div>

      <div class="menu-title-block">
        <h1 class="menu-logo-arched">${tr.brandTitle}</h1>
        <div class="menu-ribbon-badge">🎋 ${tr.brandSubtitle.toUpperCase()}</div>
      </div>

      <div class="menu-bottom-cta">
        <div class="menu-cta-row">
          <button type="button" class="tactile-btn gold menu-big-play-btn" data-act="play">
            ${tr.playNow}
          </button>
          <button type="button" class="tactile-btn mint menu-mabar-btn" data-act="mabar">
            🌐 Mabar Online (WO vs Penyusup)
          </button>
        </div>
        <div class="menu-record-strip">
          <span class="menu-record-chip">⏱️ ${bestTimeStr}</span>
          <span class="menu-record-chip">🏆 ${tr.bestRankLabel}: ${bestRankStr}</span>
          <button type="button" class="menu-record-chip clickable-chip" data-act="endings">${tr.endingsBadge(endingsCount)}</button>
        </div>
      </div>
    `;

    this.menuEl.querySelector('[data-act="fullscreen"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.toggleFullscreen();
    });

    this.menuEl.querySelector('[data-act="changelog"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.openChangelogModal();
    });

    this.menuEl.querySelector('[data-act="modes"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.openModeSelector();
    });

    this.menuEl.querySelector('[data-act="mute"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.toggleMute();
      this.render();
    });

    this.menuEl.querySelector('[data-act="htp"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.openHowToPlay(false);
    });

    this.menuEl.querySelector('[data-act="settings"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.openSettingsModal();
    });

    this.menuEl.querySelector('[data-act="play"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.hide();
      this.callbacks.onStartKondangan();
    });

    this.menuEl.querySelector('[data-act="mabar"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.hide();
      this.callbacks.onOpenMultiplayer();
    });

    this.menuEl.querySelector('[data-act="endings"]')?.addEventListener('click', () => {
      if (!this.visible) return;
      this.sound.unlock();
      this.sound.playUiClick();
      this.openEndingsGallery();
    });

    if (this.htpEl?.classList.contains('open')) this.renderHowToPlay();
    if (this.modesEl?.classList.contains('open')) this.renderModeSelector();
    if (this.settingsEl?.classList.contains('open')) this.renderSettingsModal();
    if (this.endingsEl?.classList.contains('open')) this.renderEndingsGallery();
    if (this.changelogEl?.classList.contains('open')) this.renderChangelogModal();
  }

  private toggleFullscreen(): void {
    try {
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (document.fullscreenElement) {
        if (typeof document.exitFullscreen === 'function') {
          void document.exitFullscreen().catch(() => {});
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          doc.webkitExitFullscreen();
        }
      } else if (typeof el.requestFullscreen === 'function') {
        void el.requestFullscreen().catch(() => {});
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        el.webkitRequestFullscreen();
      }
      setTimeout(() => this.render(), 120);
    } catch {
      // Safe fallback
    }
  }

  private openChangelogModal(): void {
    this.renderChangelogModal();
    this.setModalOpen(this.changelogEl, true);
  }

  private renderChangelogModal(): void {
    if (!this.changelogEl) return;
    const lang = i18nStore.getLang();

    this.changelogEl.innerHTML = `
      <div class="game-modal-card game-panel changelog-modal-card">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">${lang === 'id' ? 'Catatan Update' : 'Release Notes'}</h2>
            <p class="modal-sub">Play It Cool: Misi Kondangan • ${APP_VERSION}</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close-changelog">✕</button>
        </div>

        ${CHANGELOG_RELEASES.map(
          (rel) => `
          <div class="changelog-release-box">
            <div class="changelog-release-head">
              <span class="changelog-ver-badge">${rel.version}</span>
              <span class="changelog-date">${rel.date}</span>
            </div>
            <div class="changelog-release-title">${lang === 'id' ? rel.titleId : rel.titleEn}</div>
            <ul class="changelog-list">
              ${(lang === 'id' ? rel.itemsId : rel.itemsEn).map((item) => `<li>${item}</li>`).join('')}
            </ul>
          </div>
        `,
        ).join('')}
      </div>
    `;

    this.changelogEl.querySelector('[data-act="close-changelog"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.setModalOpen(this.changelogEl, false);
    });
  }

  private openEndingsGallery(): void {
    this.renderEndingsGallery();
    this.setModalOpen(this.endingsEl, true);
  }

  private renderEndingsGallery(): void {
    if (!this.endingsEl) return;
    const tr = i18nStore.t();
    const unlocked = new Set(i18nStore.getProgress().unlockedEndings);

    this.endingsEl.innerHTML = `
      <div class="game-modal-card game-panel">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">${tr.endingsGalleryTitle} (${unlocked.size}/4)</h2>
            <p class="modal-sub">${tr.endingsGallerySub}</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close-endings">✕</button>
        </div>

        <div class="endings-grid">
          ${tr.endingCards
            .map((card) => {
              const isOpen = unlocked.has(card.id);
              return `
                <div class="ending-gallery-card ${isOpen ? 'unlocked' : 'locked'}">
                  <div class="ending-card-head">
                    <span class="ending-card-icon">${isOpen ? card.icon : '🔒'}</span>
                    <span class="ending-card-status">${isOpen ? '✓ UNLOCKED' : 'LOCKED'}</span>
                  </div>
                  <div class="ending-card-title">${isOpen ? card.title : '???'}</div>
                  <p class="ending-card-desc">${isOpen ? card.desc : card.hint}</p>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    this.endingsEl.querySelector('[data-act="close-endings"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.setModalOpen(this.endingsEl, false);
    });
  }

  private openModeSelector(): void {
    this.renderModeSelector();
    this.setModalOpen(this.modesEl, true);
  }

  private renderModeSelector(): void {
    if (!this.modesEl) return;
    const tr = i18nStore.t();
    const lang = i18nStore.getLang();

    this.modesEl.innerHTML = `
      <div class="game-modal-card game-panel">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">🗺️ ${lang === 'id' ? 'Pilih Lokasi Nyusup' : 'Select Venue Mode'}</h2>
            <p class="modal-sub">${tr.menuTagline}</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close-modes">✕</button>
        </div>

        <div class="menu-maps-grid">
          <div class="map-card active-map">
            <div class="map-card-top">
              <span class="map-icon">🎋</span>
              <span class="map-status playable">LIVE</span>
            </div>
            <div class="map-name">${tr.map1Title}</div>
            <p class="map-desc">${tr.map1Desc}</p>
            <button type="button" class="tactile-btn gold" style="padding:9px 14px; font-size:14px;" data-act="play-map1">
              ${tr.playNow}
            </button>
          </div>

          <div class="map-card locked-map">
            <div class="map-card-top">
              <span class="map-icon">🏠</span>
              <span class="map-status locked">🔒 ${tr.comingSoon}</span>
            </div>
            <div class="map-name">${tr.map2Title}</div>
            <p class="map-desc">${tr.map2Desc}</p>
          </div>

          <div class="map-card locked-map">
            <div class="map-card-top">
              <span class="map-icon">🏛️</span>
              <span class="map-status locked">🔒 ${tr.comingSoon}</span>
            </div>
            <div class="map-name">${tr.map3Title}</div>
            <p class="map-desc">${tr.map3Desc}</p>
          </div>
        </div>
      </div>
    `;

    this.modesEl.querySelector('[data-act="close-modes"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.setModalOpen(this.modesEl, false);
    });

    this.modesEl.querySelector('[data-act="play-map1"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.setModalOpen(this.modesEl, false);
      this.hide();
      this.callbacks.onStartKondangan();
    });
  }

  private openSettingsModal(): void {
    this.renderSettingsModal();
    this.setModalOpen(this.settingsEl, true);
  }

  private renderSettingsModal(): void {
    if (!this.settingsEl) return;
    const tr = i18nStore.t();
    const lang = i18nStore.getLang();
    const quality = i18nStore.getGraphicsQuality();

    this.settingsEl.innerHTML = `
      <div class="game-modal-card game-panel" style="max-width:440px;">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">⚙️ ${lang === 'id' ? 'Pengaturan' : 'Settings'}</h2>
            <p class="modal-sub">${tr.brandTitle} • ${tr.brandSubtitle}</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close-settings">✕</button>
        </div>

        <div class="settings-rows">
          <div class="settings-row">
            <span class="settings-label">🌐 ${lang === 'id' ? 'Bahasa' : 'Language'}</span>
            <button type="button" class="tactile-btn gold" style="padding:7px 16px;" data-act="set-lang">
              ${lang === 'id' ? '🇮🇩 Indonesia' : '🇬🇧 English'}
            </button>
          </div>

          <div class="settings-row">
            <span class="settings-label">🔊 Audio</span>
            <button type="button" class="tactile-btn ${this.sound.isMuted() ? 'coral' : 'mint'}" style="padding:7px 16px;" data-act="set-mute">
              ${this.sound.isMuted() ? tr.soundOff : tr.soundOn}
            </button>
          </div>

          <div class="settings-row">
            <span class="settings-label">✨ ${lang === 'id' ? 'Grafis' : 'Graphics'}</span>
            <button type="button" class="tactile-btn" style="padding:7px 16px;" data-act="set-quality">
              ${quality === 'high' ? tr.qualityHigh : tr.qualityLow}
            </button>
          </div>

          <div class="settings-row">
            <span class="settings-label">🎨 3D Gallery</span>
            <a class="tactile-btn" style="padding:7px 16px;" href="?mode=showcase">
              ${tr.showcaseBtn}
            </a>
          </div>
        </div>
      </div>
    `;

    this.settingsEl.querySelector('[data-act="close-settings"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.setModalOpen(this.settingsEl, false);
    });

    this.settingsEl.querySelector('[data-act="set-lang"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      i18nStore.toggleLang();
    });

    this.settingsEl.querySelector('[data-act="set-mute"]')?.addEventListener('click', () => {
      this.sound.toggleMute();
      this.render();
    });

    this.settingsEl.querySelector('[data-act="set-quality"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      const next: GraphicsQuality = i18nStore.getGraphicsQuality() === 'high' ? 'low' : 'high';
      i18nStore.setGraphicsQuality(next);
      this.callbacks.onToggleQuality(next);
    });
  }

  private renderHowToPlay(): void {
    if (!this.htpEl) return;
    const tr = i18nStore.t();

    this.htpEl.innerHTML = `
      <div class="game-modal-card game-panel">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">📖 ${tr.htpTitle}</h2>
            <p class="modal-sub">${tr.htpSub}</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close-htp">✕</button>
        </div>
        <div class="htp-grid">
          ${tr.htpCards
            .map(
              (c) => `
            <div class="htp-step-card">
              <div class="htp-step-icon">${c.icon}</div>
              <div class="htp-step-title">${c.title}</div>
              <p class="htp-step-body">${c.body}</p>
            </div>
          `,
            )
            .join('')}
        </div>
        <button type="button" class="tactile-btn gold" style="padding:12px 28px; font-size:17px; align-self:center;" data-act="confirm-htp">
          ${tr.htpStartBtn}
        </button>
      </div>
    `;

    const closeModal = (startGame: boolean) => {
      this.sound.playUiClick();
      i18nStore.markHowToPlaySeen();
      this.setModalOpen(this.htpEl, false);
      if (startGame) {
        this.hide();
        this.callbacks.onStartKondangan();
      }
    };

    this.htpEl.querySelector('[data-act="close-htp"]')?.addEventListener('click', () => {
      closeModal(false);
    });
    this.htpEl.querySelector('[data-act="confirm-htp"]')?.addEventListener('click', () => {
      closeModal(this.startAfterHtp);
    });
  }
}
