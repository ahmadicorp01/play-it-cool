import { i18nStore } from '../i18n/translations';
import type { SoundEngine } from '../audio/SoundEngine';

interface ComicPanelSpec {
  badgeId: string;
  badgeEn: string;
  speakerId: string;
  speakerEn: string;
  textId: string;
  textEn: string;
  sfx: 'broke' | 'dangdut' | 'batik' | 'clue';
  voicePitch: number;
  bgGradient: string;
  svgArt: string;
}

const COMIC_PANELS: ComicPanelSpec[] = [
  {
    badgeId: '💸 TANGGAL TUA!',
    badgeEn: '💸 BROKE ALERT!',
    speakerId: 'NARATOR',
    speakerEn: 'NARRATOR',
    textId: 'Tanggal 28. Saldo rekening: Rp12.400. Mi instan sisa setengah bungkus.',
    textEn: 'Day 28. Bank balance: Rp12,400. Only half a pack of instant noodles left.',
    sfx: 'broke',
    voicePitch: 360,
    bgGradient: 'linear-gradient(135deg, #ffe7c2 0%, #f5c38b 100%)',
    svgArt: `
      <svg viewBox="0 0 420 210" class="prologue-svg" aria-hidden="true">
        <defs>
          <radialGradient id="p1glow" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stop-color="#fff9e8"/>
            <stop offset="100%" stop-color="#f2bd82"/>
          </radialGradient>
        </defs>
        <rect width="420" height="210" rx="16" fill="url(#p1glow)"/>
        <!-- Calendar showing 28 -->
        <g transform="translate(30,24) rotate(-5)">
          <rect width="78" height="84" rx="10" fill="#fffdf6" stroke="#3d2110" stroke-width="4"/>
          <rect width="78" height="24" rx="8" fill="#e63c35" stroke="#3d2110" stroke-width="4"/>
          <text x="39" y="17" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="11" font-weight="700" fill="#fff">TGL TUA</text>
          <text x="39" y="67" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="38" font-weight="800" fill="#3d2110">28</text>
        </g>
        <!-- Smartphone showing Rp12.400 -->
        <g transform="translate(142,20)">
          <rect width="128" height="170" rx="18" fill="#3d2110"/>
          <rect x="8" y="12" width="112" height="146" rx="12" fill="#fffaf0"/>
          <rect x="44" y="4" width="40" height="5" rx="3" fill="#6b4328"/>
          <text x="64" y="42" text-anchor="middle" font-family="Nunito,sans-serif" font-size="11" font-weight="800" fill="#7c563a">SALDO REKENING</text>
          <rect x="16" y="54" width="96" height="36" rx="8" fill="#ffecec" stroke="#e63c35" stroke-width="2.5"/>
          <text x="64" y="78" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="18" font-weight="800" fill="#d42626">Rp12.400</text>
          <text x="64" y="114" text-anchor="middle" font-size="30">😭</text>
          <text x="64" y="142" text-anchor="middle" font-family="Nunito,sans-serif" font-size="10" font-weight="800" fill="#9c4220">KRITIS LEVEL MAX</text>
        </g>
        <!-- Half-eaten instant noodle pack -->
        <g transform="translate(294,68) rotate(8)">
          <path d="M4,12 L88,4 L94,92 L76,82 L60,96 L44,80 L28,94 L8,84 Z" fill="#ffd147" stroke="#3d2110" stroke-width="4" stroke-linejoin="round"/>
          <rect x="14" y="20" width="66" height="24" rx="5" fill="#e63c35"/>
          <text x="47" y="36" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="11" font-weight="800" fill="#fff">MI KOS</text>
          <text x="47" y="66" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="15" font-weight="800" fill="#3d2110">SISA 1/2</text>
        </g>
        <!-- Comic empty-wallet moth -->
        <g transform="translate(76,144)">
          <circle cx="0" cy="0" r="5" fill="#5e4332"/>
          <ellipse cx="-9" cy="-4" rx="9" ry="5" fill="#e8d6b8" stroke="#3d2110" stroke-width="2"/>
          <ellipse cx="9" cy="-4" rx="9" ry="5" fill="#e8d6b8" stroke="#3d2110" stroke-width="2"/>
          <path d="M-24,14 Q-14,4 -6,8" fill="none" stroke="#3d2110" stroke-width="2" stroke-dasharray="4 3"/>
        </g>
      </svg>
    `,
  },
  {
    badgeId: '🎵 DUG-TAK-DUG!!',
    badgeEn: '🎵 DANGDUT VIBES!!',
    speakerId: 'BUDI (DI JENDELA KOS)',
    speakerEn: 'BUDI (AT DORM WINDOW)',
    textId: 'Dari luar jendela kosan, alunan dangdut organ tunggal berkumandang! Di ujung gang berdiri megah Gapura Janur Kuning!',
    textEn: 'Budi hears dangdut organ tunggal echoing outside his dorm window—and spots a massive golden Janur Kuning archway down the alley!',
    sfx: 'dangdut',
    voicePitch: 480,
    bgGradient: 'linear-gradient(135deg, #fff0ba 0%, #f5b962 100%)',
    svgArt: `
      <svg viewBox="0 0 420 210" class="prologue-svg" aria-hidden="true">
        <!-- Warm golden-hour alley sky -->
        <rect width="420" height="210" rx="16" fill="#ffd89c"/>
        <circle cx="320" cy="56" r="34" fill="#fff4bd"/>
        <!-- Alley road -->
        <polygon points="150,210 270,210 350,120 265,120" fill="#c7ab88"/>
        <!-- Massive Janur Kuning Archway down the alley -->
        <g transform="translate(262,48)">
          <path d="M12,112 L12,34 Q46,-8 82,34 L82,112" fill="none" stroke="#6aa640" stroke-width="11" stroke-linecap="round"/>
          <path d="M12,112 L12,34 Q46,-8 82,34 L82,112" fill="none" stroke="#ffe14d" stroke-width="6" stroke-dasharray="9 6" stroke-linecap="round"/>
          <path d="M0,44 Q22,64 16,96" fill="none" stroke="#ffdb4d" stroke-width="5"/>
          <path d="M94,44 Q72,64 78,96" fill="none" stroke="#ffdb4d" stroke-width="5"/>
          <rect x="18" y="34" width="58" height="18" rx="6" fill="#d9382e" stroke="#3d2110" stroke-width="2.5"/>
          <text x="47" y="47" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="9" font-weight="800" fill="#ffe89c">RESEPSI</text>
        </g>
        <!-- Kosan window frame on Left with Budi peeking -->
        <rect x="0" y="0" width="168" height="210" fill="#7c5032"/>
        <rect x="18" y="22" width="132" height="162" rx="8" fill="#fff0c4" stroke="#3d2110" stroke-width="5"/>
        <!-- Budi's chibi head peeking excitedly -->
        <g transform="translate(84,126)">
          <ellipse cx="0" cy="34" rx="34" ry="26" fill="#fff5e6" stroke="#3d2110" stroke-width="4"/>
          <circle cx="0" cy="-6" r="34" fill="#f7cfa6" stroke="#3d2110" stroke-width="4"/>
          <path d="M-34,-12 Q-28,-48 4,-44 Q34,-42 34,-8 Q18,-26 -8,-24 Q-24,-22 -34,-12 Z" fill="#2b1b12" stroke="#3d2110" stroke-width="3"/>
          <!-- Sparkly eyes looking right -->
          <circle cx="8" cy="-4" r="5" fill="#23140b"/>
          <circle cx="22" cy="-4" r="5" fill="#23140b"/>
          <circle cx="10" cy="-6" r="2" fill="#fff"/>
          <circle cx="24" cy="-6" r="2" fill="#fff"/>
          <path d="M8,10 Q15,17 22,10" fill="none" stroke="#3d2110" stroke-width="3" stroke-linecap="round"/>
        </g>
        <!-- Floating musical notes -->
        <text x="178" y="72" font-size="30" fill="#d9382e" font-weight="900">♪</text>
        <text x="214" y="48" font-size="36" fill="#3d2110" font-weight="900">♫</text>
        <text x="236" y="96" font-size="26" fill="#e87a1c" font-weight="900">♪</text>
      </svg>
    `,
  },
  {
    badgeId: '👔 BATIK LEGEND!',
    badgeEn: '👔 BATIK MODE ON!',
    speakerId: 'BUDI (SERIUS)',
    speakerEn: 'BUDI (DEADPAN)',
    textId: 'Budi memakai kemeja Batik cokelat legendarisnya dengan wajah datar penuh tekad: "Misi Operasi Perut Kenyang dimulai."',
    textEn: 'Budi puts on his legendary brown Batik shirt with a deadpan serious face: "Operation Full Belly begins."',
    sfx: 'batik',
    voicePitch: 310,
    bgGradient: 'linear-gradient(135deg, #f8d27c 0%, #c97c2f 100%)',
    svgArt: `
      <svg viewBox="0 0 420 210" class="prologue-svg" aria-hidden="true">
        <rect width="420" height="210" rx="16" fill="#ffd25a"/>
        <!-- Dramatic anime action speed lines -->
        <g stroke="#fff4cc" stroke-width="5" opacity="0.72">
          <line x1="210" y1="105" x2="0" y2="10"/>
          <line x1="210" y1="105" x2="0" y2="85"/>
          <line x1="210" y1="105" x2="0" y2="180"/>
          <line x1="210" y1="105" x2="420" y2="12"/>
          <line x1="210" y1="105" x2="420" y2="95"/>
          <line x1="210" y1="105" x2="420" y2="188"/>
          <line x1="210" y1="105" x2="110" y2="0"/>
          <line x1="210" y1="105" x2="310" y2="0"/>
        </g>
        <!-- Heroic Budi in Legendary Brown Batik Shirt -->
        <g transform="translate(210,122)">
          <!-- Brown Batik Torso -->
          <path d="M-64,88 L-52,18 Q0,4 52,18 L64,88 Z" fill="#6f3f20" stroke="#3d2110" stroke-width="5"/>
          <!-- Gold Batik Parang Motifs -->
          <path d="M-40,36 Q-28,28 -18,38 M-36,56 Q-22,48 -12,58 M16,38 Q28,28 40,38 M14,58 Q26,48 38,58 M-14,72 Q0,62 14,72" fill="none" stroke="#eab452" stroke-width="4" stroke-linecap="round"/>
          <!-- Collar & Shirt Buttons -->
          <polygon points="-18,12 0,32 18,12 0,18" fill="#8b512a" stroke="#3d2110" stroke-width="3"/>
          <line x1="0" y1="30" x2="0" y2="88" stroke="#3d2110" stroke-width="3"/>
          <!-- Head -->
          <circle cx="0" cy="-34" r="46" fill="#f7cfa6" stroke="#3d2110" stroke-width="5"/>
          <!-- Hair -->
          <path d="M-46,-42 Q-38,-88 4,-84 Q44,-82 46,-38 Q22,-60 -10,-58 Q-32,-56 -46,-42 Z" fill="#2b1b12" stroke="#3d2110" stroke-width="4"/>
          <!-- Deadpan serious eyebrows + determined eyes -->
          <line x1="-26" y1="-44" x2="-8" y2="-40" stroke="#23140b" stroke-width="4.5" stroke-linecap="round"/>
          <line x1="8" y1="-40" x2="26" y2="-44" stroke="#23140b" stroke-width="4.5" stroke-linecap="round"/>
          <rect x="-24" y="-36" width="14" height="8" rx="3" fill="#23140b"/>
          <rect x="10" y="-36" width="14" height="8" rx="3" fill="#23140b"/>
          <circle cx="-19" cy="-33" r="2" fill="#fff"/>
          <circle cx="15" cy="-33" r="2" fill="#fff"/>
          <!-- Deadpan flat mouth -->
          <line x1="-10" y1="-12" x2="10" y2="-12" stroke="#3d2110" stroke-width="4" stroke-linecap="round"/>
          <!-- Sparkle glint -->
          <text x="64" y="-44" font-size="32">✨</text>
          <text x="-94" y="-20" font-size="26">✨</text>
        </g>
      </svg>
    `,
  },
  {
    badgeId: '🔍 PETUNJUK #1!',
    badgeEn: '🔍 FIRST CLUE!',
    speakerId: 'PAPAN SELAMAT DATANG',
    speakerEn: 'WELCOME SIGN',
    textId: 'Di depan gerbang terpampang papan mewah: "Resepsi Pernikahan Mewah — Tanpa Undangan Dilarang Masuk!"',
    textEn: 'The first clue greets you outside the gate: "Luxury Wedding Reception — No Invitation, No Entry!"',
    sfx: 'clue',
    voicePitch: 440,
    bgGradient: 'linear-gradient(135deg, #fbe2c4 0%, #e5a97c 100%)',
    svgArt: `
      <svg viewBox="0 0 420 210" class="prologue-svg" aria-hidden="true">
        <rect width="420" height="210" rx="16" fill="#fce4c4"/>
        <!-- Wooden Easel legs -->
        <line x1="150" y1="168" x2="128" y2="206" stroke="#6b4125" stroke-width="10" stroke-linecap="round"/>
        <line x1="270" y1="168" x2="292" y2="206" stroke="#6b4125" stroke-width="10" stroke-linecap="round"/>
        <!-- Ornate Gold & Maroon Wedding Welcome Sign -->
        <rect x="64" y="22" width="292" height="154" rx="16" fill="#6d1824" stroke="#3d2110" stroke-width="5"/>
        <rect x="74" y="32" width="272" height="134" rx="10" fill="none" stroke="#f0c14b" stroke-width="4"/>
        <!-- Floral corner blossoms -->
        <circle cx="84" cy="42" r="10" fill="#f7b2a2" stroke="#3d2110" stroke-width="2"/>
        <circle cx="336" cy="42" r="10" fill="#f7b2a2" stroke="#3d2110" stroke-width="2"/>
        <circle cx="84" cy="156" r="9" fill="#72b35e" stroke="#3d2110" stroke-width="2"/>
        <circle cx="336" cy="156" r="9" fill="#72b35e" stroke="#3d2110" stroke-width="2"/>
        <!-- Sign Text -->
        <text x="210" y="64" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="18" font-weight="800" fill="#ffe599">✨ RESEPSI PERNIKAHAN MEWAH ✨</text>
        <line x1="112" y1="78" x2="308" y2="78" stroke="#f0c14b" stroke-width="2" opacity="0.7"/>
        <rect x="94" y="92" width="232" height="52" rx="10" fill="#fff8eb" stroke="#e63c35" stroke-width="3.5"/>
        <text x="210" y="114" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="14" font-weight="800" fill="#c92424">⛔ TANPA UNDANGAN</text>
        <text x="210" y="134" text-anchor="middle" font-family="Fredoka,sans-serif" font-size="15" font-weight="800" fill="#3d2110">DILARANG MASUK!</text>
      </svg>
    `,
  },
];

/**
 * 4-Panel Stylized Comic / Visual-Novel Intro Sequence (Phase 6A):
 * Plays when pressing "Main Sekarang" (with instant "Skip >>" button for replays),
 * complete with synthesized voice blips and hilarious comic sound effects!
 */
export class PrologueOverlay {
  private readonly sound: SoundEngine;
  private overlayEl: HTMLDivElement | null = null;
  private onCompleteCb: (() => void) | null = null;

  private active = false;
  private panelIdx = 0;
  private fullText = '';
  private typedChars = 0;
  private typeTimer: number | null = null;

  constructor(sound: SoundEngine) {
    this.sound = sound;
    this.mount();
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public isActive(): boolean {
    return this.active;
  }

  public start(onComplete: () => void): void {
    this.onCompleteCb = onComplete;
    this.active = true;
    this.panelIdx = 0;
    this.overlayEl?.classList.add('open');
    this.showPanel(0);
  }

  public skip(): void {
    if (!this.active) return;
    this.sound.playUiClick();
    this.finish();
  }

  public dispose(): void {
    this.clearTypeTimer();
    window.removeEventListener('keydown', this.handleKeyDown);
    this.overlayEl?.remove();
    this.overlayEl = null;
  }

  private mount(): void {
    const el = document.createElement('div');
    el.className = 'prologue-overlay';
    document.body.appendChild(el);
    this.overlayEl = el;
  }

  private clearTypeTimer(): void {
    if (this.typeTimer !== null) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
  }

  private showPanel(idx: number): void {
    if (!this.overlayEl) return;
    this.clearTypeTimer();
    this.panelIdx = idx;

    const panel = COMIC_PANELS[idx];
    const lang = i18nStore.getLang();
    const badge = lang === 'id' ? panel.badgeId : panel.badgeEn;
    const speaker = lang === 'id' ? panel.speakerId : panel.speakerEn;
    this.fullText = lang === 'id' ? panel.textId : panel.textEn;
    this.typedChars = 0;

    const isLast = idx === COMIC_PANELS.length - 1;
    const nextLabel = isLast
      ? lang === 'id'
        ? 'Mulai Nyusup! 🎋'
        : 'Start Heist! 🎋'
      : lang === 'id'
        ? 'Lanjut ▶'
        : 'Next ▶';
    const skipLabel = lang === 'id' ? 'Lewati >>' : 'Skip >>';

    const dotsHtml = COMIC_PANELS.map(
      (_, i) => `<span class="prologue-dot ${i === idx ? 'active' : i < idx ? 'done' : ''}"></span>`,
    ).join('');

    this.overlayEl.innerHTML = `
      <div class="prologue-card game-panel">
        <div class="prologue-topbar">
          <div class="prologue-dots">${dotsHtml} <span class="prologue-step-num">${idx + 1}/${COMIC_PANELS.length}</span></div>
          <button type="button" class="tactile-btn prologue-skip-btn" data-act="skip">${skipLabel}</button>
        </div>

        <div class="prologue-art-frame" style="background:${panel.bgGradient};" data-act="advance">
          <div class="prologue-comic-burst">${badge}</div>
          ${panel.svgArt}
        </div>

        <div class="prologue-dialogue-box" data-act="advance">
          <div class="prologue-speaker-tag">${speaker}</div>
          <p class="prologue-text"></p>
        </div>

        <div class="prologue-footer">
          <span class="prologue-hint">${lang === 'id' ? 'Ketuk atau tekan Spasi' : 'Tap or press Space'}</span>
          <button type="button" class="tactile-btn gold prologue-next-btn" data-act="next">${nextLabel}</button>
        </div>
      </div>
    `;

    this.overlayEl.querySelector('[data-act="skip"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.skip();
    });

    const handleAdvance = (e: Event) => {
      e.stopPropagation();
      this.advanceOrFinishTyping();
    };
    this.overlayEl.querySelector('[data-act="next"]')?.addEventListener('click', handleAdvance);
    this.overlayEl.querySelectorAll('[data-act="advance"]').forEach((node) => {
      node.addEventListener('click', handleAdvance);
    });

    // Play panel comic sound effect!
    this.sound.playComicSfx(panel.sfx);

    const textEl = this.overlayEl.querySelector('.prologue-text') as HTMLParagraphElement | null;
    this.typeTimer = window.setInterval(() => {
      if (!this.active || !textEl) {
        this.clearTypeTimer();
        return;
      }
      this.typedChars = Math.min(this.fullText.length, this.typedChars + 2);
      textEl.textContent = this.fullText.slice(0, this.typedChars);
      if (this.typedChars % 4 === 0) {
        this.sound.playVoiceBlip(panel.voicePitch);
      }
      if (this.typedChars >= this.fullText.length) {
        this.clearTypeTimer();
      }
    }, 28);
  }

  private advanceOrFinishTyping(): void {
    if (!this.active) return;

    if (this.typedChars < this.fullText.length) {
      this.clearTypeTimer();
      this.typedChars = this.fullText.length;
      const textEl = this.overlayEl?.querySelector('.prologue-text') as HTMLParagraphElement | null;
      if (textEl) textEl.textContent = this.fullText;
      this.sound.playUiClick();
      return;
    }

    this.sound.playUiClick();
    if (this.panelIdx + 1 < COMIC_PANELS.length) {
      this.showPanel(this.panelIdx + 1);
    } else {
      this.finish();
    }
  }

  private finish(): void {
    this.clearTypeTimer();
    this.active = false;
    this.overlayEl?.classList.remove('open');
    const cb = this.onCompleteCb;
    this.onCompleteCb = null;
    if (cb) cb();
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
      e.preventDefault();
      this.advanceOrFinishTyping();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      this.skip();
    }
  };
}
