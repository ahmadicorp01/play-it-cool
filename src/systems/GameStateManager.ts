import { i18nStore } from '../i18n/translations';
import type { CampaignAct } from './MissionSystem';

export type MatchPhase =
  | 'menu'
  | 'playing'
  | 'caught_cinematic'
  | 'viral_cinematic'
  | 'win'
  | 'secret_win'
  | 'viral_win'
  | 'lose';

export type ScoreGrade = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface EndScreenStats {
  elapsedSeconds: number;
  finalSuspicion: number;
  peakSuspicion: number;
  hasNameTag: boolean;
  currentAct?: CampaignAct;
  sideQuestsCompleted?: number;
  sideQuestsTotal?: number;
}

export interface GameStateCallbacks {
  onReplay: () => void;
  onRetryCheckpoint: (act: CampaignAct) => void;
  onSecondChance: () => void;
  onBackToMenu: () => void;
}

export function formatMatchTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function computeStars(stats: EndScreenStats, isSpecial: boolean): 1 | 2 | 3 {
  const bonus = stats.sideQuestsCompleted ?? 0;
  if (bonus >= 2 || (isSpecial && bonus >= 1)) return 3;
  if (bonus >= 1 || stats.finalSuspicion < 40) return 2;
  return 1;
}

function computeGrade(stats: EndScreenStats, isSpecial: boolean): ScoreGrade {
  const bonus = stats.sideQuestsCompleted ?? 0;
  if ((isSpecial && bonus >= 1) || (stats.finalSuspicion < 25 && stats.elapsedSeconds < 165 && bonus >= 2)) {
    return 'S+';
  }
  if (isSpecial) return 'S';
  if (stats.finalSuspicion < 25 && stats.elapsedSeconds < 145) return 'S';
  if (stats.finalSuspicion < 50 && stats.elapsedSeconds < 210) return 'A';
  if (stats.finalSuspicion < 75) return 'B';
  return 'C';
}

/**
 * Phase 6B GameStateManager supporting all 4 Discoverable Endings + Act Checkpoints:
 * - Ending 1 (Normal): "Pejuang Tanggal Tua"
 * - Ending 2 (Secret): "Ketua Panitia Dadakan" (Name Tag + final Suspicion < 20%)
 * - Ending 3 (True/Absurd Viral): "Ikhlasin Mantan (Viral)" (Pelaminan cutscene w/ Golden Zuppa!)
 * - Ending 4 (Bad Ending): "Masuk Lambe Kondangan" (Stylized parody social media viral post + Act Checkpoint Retry!)
 */
export class GameStateManager {
  private readonly callbacks: GameStateCallbacks;
  private phase: MatchPhase = 'menu';
  private elapsedSeconds = 0;
  private cinematicTimer = 0;
  private secondChanceUsed = false;
  private pendingStats: EndScreenStats | null = null;

  private overlayEl: HTMLDivElement | null = null;

  constructor(callbacks: GameStateCallbacks) {
    this.callbacks = callbacks;
    this.mountOverlay();
  }

  public getPhase(): MatchPhase {
    return this.phase;
  }

  public isInMenu(): boolean {
    return this.phase === 'menu';
  }

  public isPlaying(): boolean {
    return this.phase === 'playing';
  }

  public isMatchOver(): boolean {
    return this.phase !== 'playing';
  }

  public getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  public enterMenu(): void {
    this.phase = 'menu';
    this.cinematicTimer = 0;
    this.pendingStats = null;
    this.hideOverlay();
  }

  public startNewRun(): void {
    this.phase = 'playing';
    this.elapsedSeconds = 0;
    this.cinematicTimer = 0;
    this.secondChanceUsed = false;
    this.pendingStats = null;
    this.hideOverlay();
  }

  public resumeFromCheckpoint(): void {
    this.phase = 'playing';
    this.cinematicTimer = 0;
    this.pendingStats = null;
    this.hideOverlay();
  }

  public resumeFromSecondChance(): void {
    this.secondChanceUsed = true;
    this.phase = 'playing';
    this.cinematicTimer = 0;
    this.pendingStats = null;
    this.hideOverlay();
  }

  /**
   * Ending 1 (Normal) or Ending 2 (Secret: Name Tag + final Suspicion < 20%).
   */
  public triggerEscapeEnding(stats: EndScreenStats): MatchPhase {
    if (this.phase !== 'playing') return this.phase;

    const tr = i18nStore.t();
    const isSecret = stats.hasNameTag && stats.finalSuspicion < 20;
    this.phase = isSecret ? 'secret_win' : 'win';
    const grade = computeGrade(stats, isSecret);

    i18nStore.recordVictory(
      stats.elapsedSeconds,
      grade,
      isSecret,
      isSecret ? 'secret' : 'normal',
    );

    if (isSecret) {
      this.renderEndCard({
        badgeIcon: '👑',
        badgeText: tr.endSecretBadge,
        title: tr.endSecretTitle,
        subtitle: tr.endSecretBody,
        tone: 'secret',
        grade,
        stats,
        showSecondChance: false,
      });
    } else {
      this.renderEndCard({
        badgeIcon: '🎉',
        badgeText: tr.endWinBadge(grade),
        title: tr.endWinTitle,
        subtitle: tr.endWinBody,
        tone: 'win',
        grade,
        stats,
        showSecondChance: false,
      });
    }

    return this.phase;
  }

  /**
   * Ending 3 (True/Absurd Viral): Starts a 2.8s slow-mo spotlight cutscene at the Pelaminan!
   */
  public triggerViralExCinematic(stats: EndScreenStats): void {
    if (this.phase !== 'playing') return;
    this.phase = 'viral_cinematic';
    this.cinematicTimer = 2.8;
    this.pendingStats = { ...stats };
  }

  /**
   * Ending 4 (Bad Ending): Starts 1.35s WO Whistle / Dika Catch Cinematic -> Lambe Kondangan viral post!
   */
  public triggerCaughtCinematic(stats: EndScreenStats): void {
    if (this.phase !== 'playing') return;
    this.phase = 'caught_cinematic';
    this.cinematicTimer = 1.35;
    this.pendingStats = { ...stats };
  }

  public update(dt: number, isQteSlowMo: boolean): void {
    if (this.phase === 'playing') {
      this.elapsedSeconds += isQteSlowMo ? dt * 0.1 : dt;
    } else if (this.phase === 'viral_cinematic') {
      this.cinematicTimer -= dt;
      if (this.cinematicTimer <= 0) {
        this.phase = 'viral_win';
        const tr = i18nStore.t();
        const stats = this.pendingStats ?? {
          elapsedSeconds: this.elapsedSeconds,
          finalSuspicion: 0,
          peakSuspicion: 0,
          hasNameTag: true,
        };
        i18nStore.recordVictory(stats.elapsedSeconds, 'S', false, 'true_viral');
        this.renderEndCard({
          badgeIcon: '🎤',
          badgeText: tr.endViralBadge,
          title: tr.endViralTitle,
          subtitle: tr.endViralBody,
          tone: 'viral',
          grade: 'S',
          stats,
          showSecondChance: false,
        });
      }
    } else if (this.phase === 'caught_cinematic') {
      this.cinematicTimer -= dt;
      if (this.cinematicTimer <= 0) {
        this.phase = 'lose';
        const tr = i18nStore.t();
        const stats = this.pendingStats ?? {
          elapsedSeconds: this.elapsedSeconds,
          finalSuspicion: 100,
          peakSuspicion: 100,
          hasNameTag: false,
          currentAct: 1,
        };
        // Unlock Ending 4 ("Masuk Lambe Kondangan") in Ending Gallery!
        i18nStore.recordEndingUnlocked('bad_lambe');

        this.renderLambeBadEndingCard(stats, !this.secondChanceUsed);
        void tr;
      }
    }
  }

  public dispose(): void {
    if (this.overlayEl && this.overlayEl.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl);
    }
    this.overlayEl = null;
  }

  private mountOverlay(): void {
    const overlay = document.createElement('div');
    overlay.className = 'endscreen-overlay';
    document.body.appendChild(overlay);
    this.overlayEl = overlay;
  }

  private hideOverlay(): void {
    if (!this.overlayEl) return;
    this.overlayEl.classList.remove('open');
    this.overlayEl.innerHTML = '';
  }

  /**
   * Ending 4 — "Masuk Lambe Kondangan": Stylized parody social-media viral post + Act Checkpoint Retry!
   */
  private renderLambeBadEndingCard(stats: EndScreenStats, showSecondChance: boolean): void {
    if (!this.overlayEl) return;
    const tr = i18nStore.t();
    const act = stats.currentAct ?? 1;
    const showCheckpoint = act >= 2;

    const checkpointHtml = showCheckpoint
      ? `<button type="button" class="end-btn primary" data-action="checkpoint">${tr.btnRetryCheckpoint(act)}</button>`
      : '';
    const secondChanceHtml = showSecondChance
      ? `<button type="button" class="end-btn secondary" data-action="second-chance">${tr.btnSecondChance}</button>`
      : '';

    this.overlayEl.innerHTML = `
      <div class="end-card cream-card tone-lose lambe-card">
        <div class="end-pill-badge">📱 ENDING 4 • ${tr.endLoseBadge}</div>
        <div class="lambe-post-box">
          <div class="lambe-post-head">
            <span class="lambe-avatar">🔥</span>
            <div class="lambe-meta">
              <div class="lambe-handle">${tr.lambeHandle}</div>
              <div class="lambe-loc">📍 Resepsi Rina & Sultan Kevin</div>
            </div>
            <span class="lambe-viral-tag">TRENDING #1</span>
          </div>
          <div class="lambe-photo-frame">
            <svg viewBox="0 0 260 110" class="lambe-photo-svg" aria-hidden="true">
              <rect width="260" height="110" fill="#4f2d1b"/>
              <rect x="0" y="70" width="260" height="40" fill="#8c1f2e"/>
              <!-- Blurred Batik Budi caught in spotlight -->
              <circle cx="130" cy="48" r="46" fill="#ffd970" opacity="0.28"/>
              <path d="M98,108 L106,68 Q130,60 154,68 L162,108 Z" fill="#6f3f20" stroke="#2c1608" stroke-width="3"/>
              <circle cx="130" cy="46" r="22" fill="#f5cca2" stroke="#2c1608" stroke-width="3"/>
              <!-- Pixelated censor bar over Budi's eyes! -->
              <rect x="112" y="38" width="36" height="11" rx="2" fill="#181210"/>
              <text x="130" y="47" text-anchor="middle" font-size="7" font-weight="900" fill="#ffdf5d" font-family="sans-serif">CENSORED</text>
              <text x="22" y="26" font-size="14" font-weight="900" fill="#ff5449" font-family="Fredoka,sans-serif">BREAKING!</text>
              <text x="192" y="92" font-size="22">🍲🏃💨</text>
            </svg>
          </div>
          <p class="lambe-caption">${tr.lambeCaption}</p>
          <div class="lambe-likes">❤️ 99.4K &nbsp; 💬 14.2K &nbsp; 🔁 31.8K</div>
          <div class="lambe-comments">
            <div>${tr.lambeComments[0]}</div>
            <div>${tr.lambeComments[1]}</div>
            <div>${tr.lambeComments[2]}</div>
          </div>
        </div>
        <div class="end-actions">
          ${checkpointHtml}
          ${secondChanceHtml}
          <button type="button" class="end-btn ${showCheckpoint ? 'secondary' : 'primary'}" data-action="replay">${showCheckpoint ? tr.btnFullRestart : tr.btnReplayLose}</button>
          <button type="button" class="end-btn secondary" data-action="menu">${tr.btnBackMenu}</button>
        </div>
      </div>
    `;

    this.overlayEl.querySelector('[data-action="checkpoint"]')?.addEventListener('click', () => {
      this.callbacks.onRetryCheckpoint(act);
    });
    this.overlayEl.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      this.callbacks.onReplay();
    });
    this.overlayEl.querySelector('[data-action="second-chance"]')?.addEventListener('click', () => {
      this.callbacks.onSecondChance();
    });
    this.overlayEl.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.callbacks.onBackToMenu();
    });

    this.overlayEl.classList.add('open');
  }

  private renderEndCard(opts: {
    badgeIcon: string;
    badgeText: string;
    title: string;
    subtitle: string;
    tone: 'win' | 'secret' | 'viral' | 'lose';
    grade: ScoreGrade;
    stats: EndScreenStats;
    showSecondChance: boolean;
  }): void {
    if (!this.overlayEl) return;
    const tr = i18nStore.t();

    const replayLabel = opts.tone === 'lose' ? tr.btnReplayLose : tr.btnReplayWin;
    const secondChanceHtml = opts.showSecondChance
      ? `<button type="button" class="end-btn secondary" data-action="second-chance">${tr.btnSecondChance}</button>`
      : '';
    const isWin = opts.tone !== 'lose';
    const stars = isWin ? computeStars(opts.stats, opts.tone === 'secret' || opts.tone === 'viral') : 0;
    const starsHtml = isWin
      ? `<div class="end-stars-strip" aria-label="${stars} of 3 stars">
          ${[1, 2, 3].map((n) => `<span class="end-star ${n <= stars ? 'lit' : ''}">★</span>`).join('')}
        </div>`
      : '';
    const bonusDone = opts.stats.sideQuestsCompleted ?? 0;
    const bonusTotal = opts.stats.sideQuestsTotal ?? 4;
    const displayGrade = opts.tone === 'viral' ? 'S+' : opts.grade;

    this.overlayEl.innerHTML = `
      <div class="end-card cream-card tone-${opts.tone}">
        <div class="end-pill-badge">${opts.badgeIcon} ${opts.badgeText}</div>
        ${starsHtml}
        <h1 class="end-title">${opts.title}</h1>
        <p class="end-story">${opts.subtitle}</p>
        <div class="end-stats-row">
          <div class="end-stat">
            <span class="end-stat-label">${tr.statTime}</span>
            <span class="end-stat-val">${formatMatchTime(opts.stats.elapsedSeconds)}</span>
          </div>
          <div class="end-stat">
            <span class="end-stat-label">${tr.statSuspicion}</span>
            <span class="end-stat-val">${Math.round(opts.stats.finalSuspicion)}%</span>
          </div>
          <div class="end-stat">
            <span class="end-stat-label">Misi Bonus</span>
            <span class="end-stat-val">${bonusDone}/${bonusTotal}</span>
          </div>
          ${
            isWin
              ? `<div class="end-stat grade-stat">
                  <span class="end-stat-label">${tr.statGrade}</span>
                  <span class="end-stat-val">${displayGrade}</span>
                </div>`
              : ''
          }
        </div>
        <div class="end-actions">
          <button type="button" class="end-btn primary" data-action="replay">${replayLabel}</button>
          ${secondChanceHtml}
          <button type="button" class="end-btn secondary" data-action="menu">${tr.btnBackMenu}</button>
        </div>
      </div>
    `;

    this.overlayEl.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      this.callbacks.onReplay();
    });
    this.overlayEl.querySelector('[data-action="second-chance"]')?.addEventListener('click', () => {
      this.callbacks.onSecondChance();
    });
    this.overlayEl.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.callbacks.onBackToMenu();
    });

    this.overlayEl.classList.add('open');
  }
}
