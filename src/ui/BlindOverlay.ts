/**
 * DBD-style blackout overlay for Staff WO.
 * - 'start': solid dark headstart screen with countdown text (6s)
 * - 'drop' : dizzy dark blind that fades from solid to a blurry fade-out (3s)
 */
export type BlindKind = 'start' | 'drop';

const STYLE_ID = 'blind-overlay-style';

const CSS = `
.blind-overlay{position:fixed;inset:0;z-index:9000;display:none;pointer-events:none;
  align-items:center;justify-content:center;flex-direction:column;text-align:center;
  font-family:Fredoka,Nunito,sans-serif;color:#fff8eb;}
.blind-overlay.open{display:flex;}
.blind-overlay.kind-start{background:rgba(4,3,8,0.97);pointer-events:auto;}
.blind-overlay.kind-drop{background:radial-gradient(circle at 50% 50%,rgba(8,6,12,0.82) 0%,rgba(4,3,8,0.97) 100%);}
.blind-overlay .blind-text{font-size:clamp(18px,3.4vw,34px);font-weight:700;padding:0 24px;
  text-shadow:0 3px 0 #3b2314;letter-spacing:.02em;}
.blind-overlay .blind-sub{margin-top:10px;font-size:clamp(12px,2vw,18px);opacity:.8;}
`;

export class BlindOverlay {
  private readonly el: HTMLDivElement;
  private readonly textEl: HTMLDivElement;
  private readonly subEl: HTMLDivElement;
  private lastKey = '';

  constructor(parent: HTMLElement) {
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    this.el = document.createElement('div');
    this.el.className = 'blind-overlay';
    this.textEl = document.createElement('div');
    this.textEl.className = 'blind-text';
    this.subEl = document.createElement('div');
    this.subEl.className = 'blind-sub';
    this.el.append(this.textEl, this.subEl);
    parent.appendChild(this.el);
  }

  /** Called every frame with the current blind state. */
  public update(kind: BlindKind | null, remaining: number, total: number): void {
    if (!kind || remaining <= 0.02) {
      if (this.lastKey !== '') {
        this.lastKey = '';
        this.el.classList.remove('open', 'kind-start', 'kind-drop');
        this.el.style.opacity = '';
        this.el.style.backdropFilter = '';
      }
      return;
    }
    const key = kind === 'start' ? `start|${Math.ceil(remaining)}` : 'drop';
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.el.classList.add('open');
      this.el.classList.toggle('kind-start', kind === 'start');
      this.el.classList.toggle('kind-drop', kind === 'drop');
      if (kind === 'start') {
        this.textEl.textContent = `⏳ TUTUP MATA! Penyusup sedang menyusup & menyebar... ${Math.ceil(remaining)}s`;
        this.subEl.textContent = 'Kamu belum bisa bergerak.';
      } else {
        this.textEl.textContent = '😵 PUSING...';
        this.subEl.textContent = 'Tahanan kabur — kamu kehilangan jejaknya!';
      }
    }
    if (kind === 'drop') {
      // Solid dark first, then blurry fade-out
      const p = 1 - Math.max(0, Math.min(1, remaining / Math.max(0.1, total)));
      const opacity = p < 0.35 ? 1 : 1 - (p - 0.35) / 0.65;
      this.el.style.opacity = opacity.toFixed(2);
      this.el.style.backdropFilter = `blur(${(10 * opacity).toFixed(1)}px)`;
    } else {
      this.el.style.opacity = '1';
    }
  }

  public dispose(): void {
    this.el.remove();
  }
}
