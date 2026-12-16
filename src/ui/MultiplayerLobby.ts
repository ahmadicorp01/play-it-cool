import { Capacitor } from '@capacitor/core';
import type { SoundEngine } from '../audio/SoundEngine';
import { isOnlineConfigured } from '../network/supabaseClient';
import {
  buildRoleAssignments,
  generateRoomCode,
  sanitizeRoomCode,
  type MpLobbyPlayer,
  type MpMatchDurationMinutes,
  type MpMatchEndPacket,
  type MpMatchStartPacket,
  type MpRole,
  type MpRolePreference,
  type MpWinReason,
  type SupabaseStateSync,
} from '../network/SupabaseStateSync';
import { formatMatchTime } from '../systems/GameStateManager';

export interface MultiplayerLobbyCallbacks {
  onStartOnlineMatch: (packet: MpMatchStartPacket) => void;
  onStartOfflinePractice: (role: MpRole, durationMinutes: MpMatchDurationMinutes, nickname: string) => void;
  onLeaveToMainMenu: () => void;
  onBackToLobbyAfterMatch: () => void;
}

const NICKNAME_STORAGE_KEY = 'pic_mp_nickname_v1';

function loadSavedNickname(): string {
  try {
    const raw = window.localStorage.getItem(NICKNAME_STORAGE_KEY);
    if (raw && raw.trim().length > 0) {
      return raw.trim().slice(0, 16);
    }
  } catch {
    // ignore storage errors
  }
  const suffix = Math.floor(10 + Math.random() * 89);
  return `Tamu_${suffix}`;
}

function saveNickname(name: string): void {
  try {
    window.localStorage.setItem(NICKNAME_STORAGE_KEY, name.trim().slice(0, 16));
  } catch {
    // ignore
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function describeWinReason(reason: MpWinReason): string {
  switch (reason) {
    case 'penyusup_escaped':
      return '🏃 Tim Penyusup menyelesaikan 4 misi & kabur lewat Gapura Janur!';
    case 'wo_out_of_charges':
      return '🎺 Staff WO kehabisan 3 Nyawa Salah Tangkap! (Maaf Salah Orang!)';
    case 'all_penyusup_jailed':
      return '🚨 Seluruh Penyusup berhasil diamankan di kurungan Pos Satpam!';
    case 'time_expired':
      return '⏱️ Waktu resepsi habis sebelum Penyusup sempat kabur!';
  }
}

/**
 * Clean, Tactile Online Multiplayer Lobby & End-of-Round MVP Comedy Awards UI (Phase 7):
 * - Nickname input, Auto 4-letter Room Code creation (e.g. KOND), Join by 4-letter code
 * - 1-click "Salin Link Undangan" (?room=KOND auto-fills on open)
 * - Live Supabase Presence player list with deterministic Host crown & Ready states
 * - Role selector (Auto / Penyusup / Staff WO) & Host Match Duration (3m / 4m / 5m)
 * - Graceful Offline fallback when VITE_SUPABASE_URL / ANON_KEY are not set
 * - End-of-Round MVP & Comedy Award screen ("Paling Licin Menyamar", "WO Mata Elang", "Tukang Bungkus Tupperware")
 */
export class MultiplayerLobby {
  private readonly sound: SoundEngine;
  private readonly sync: SupabaseStateSync;
  private readonly callbacks: MultiplayerLobbyCallbacks;

  private lobbyOverlayEl: HTMLDivElement | null = null;
  private resultOverlayEl: HTMLDivElement | null = null;

  private nickname: string = loadSavedNickname();
  private joinCodeInput = '';
  private statusText = '';
  private statusTone: 'info' | 'good' | 'error' = 'info';
  private isConnecting = false;
  private copySuccess = false;
  private copyTimer: number | null = null;
  private practiceDuration: MpMatchDurationMinutes = 4;
  private showPracticeDrawer = false;

  private players: MpLobbyPlayer[] = [];
  private isHost = false;
  private durationMinutes: MpMatchDurationMinutes = 4;
  private visible = false;

  constructor(
    sound: SoundEngine,
    sync: SupabaseStateSync,
    callbacks: MultiplayerLobbyCallbacks,
  ) {
    this.sound = sound;
    this.sync = sync;
    this.callbacks = callbacks;

    this.mountContainers();
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public getNickname(): string {
    return this.nickname;
  }

  public open(prefillRoomCode?: string): void {
    this.visible = true;
    this.hideResult();
    if (prefillRoomCode) {
      this.joinCodeInput = sanitizeRoomCode(prefillRoomCode);
      if (this.joinCodeInput.length === 4) {
        this.statusTone = 'info';
        this.statusText = `Link undangan terdeteksi! Klik "Gabung Room" untuk masuk ke ${this.joinCodeInput}.`;
      }
    }
    this.renderLobby();
    this.lobbyOverlayEl?.classList.add('open');
  }

  public openInRoom(): void {
    this.visible = true;
    this.hideResult();
    this.renderLobby();
    this.lobbyOverlayEl?.classList.add('open');
  }

  public hide(): void {
    this.visible = false;
    this.lobbyOverlayEl?.classList.remove('open');
  }

  public hideResult(): void {
    this.resultOverlayEl?.classList.remove('open');
    if (this.resultOverlayEl) {
      this.resultOverlayEl.innerHTML = '';
    }
  }

  public handlePresenceUpdate(
    players: MpLobbyPlayer[],
    isHost: boolean,
    durationMinutes: MpMatchDurationMinutes,
  ): void {
    this.players = players;
    this.isHost = isHost;
    this.durationMinutes = durationMinutes;
    if (this.visible) {
      this.renderLobby();
    }
  }

  public handleConnectionStatus(
    status: 'connecting' | 'connected' | 'disconnected' | 'error',
    message?: string,
  ): void {
    this.isConnecting = status === 'connecting';
    if (status === 'error') {
      this.statusTone = 'error';
      this.statusText = message ?? 'Koneksi gagal.';
    } else if (status === 'connected') {
      this.statusTone = 'good';
      this.statusText = message ?? 'Terhubung ke room!';
    } else if (status === 'connecting') {
      this.statusTone = 'info';
      this.statusText = message ?? 'Menghubungkan...';
    } else {
      this.statusTone = 'info';
      this.statusText = '';
    }
    if (this.visible) {
      this.renderLobby();
    }
  }

  /**
   * Renders the End-of-Round MVP & Comedy Award Screen!
   */
  public showMatchResult(packet: MpMatchEndPacket, isOfflinePractice: boolean): void {
    if (!this.resultOverlayEl) return;
    const isPenyusupWin = packet.winner === 'penyusup';
    const winnerTitle = isPenyusupWin ? 'TIM PENYUSUP MENANG!' : 'TIM STAFF WO MENANG!';
    const winnerIcon = isPenyusupWin ? '🥷' : '🕶️';
    const reasonText = describeWinReason(packet.reason);
    const timeStr = formatMatchTime(packet.elapsedSeconds);
    const canHostReturn = isOfflinePractice || this.sync.isHost();

    this.resultOverlayEl.innerHTML = `
      <div class="mp-result-card game-panel ${isPenyusupWin ? 'tone-penyusup' : 'tone-wo'}">
        <div class="mp-result-badge">
          ${winnerIcon} MODE MABAR • ${timeStr}
        </div>
        <h2 class="mp-result-title">${winnerTitle}</h2>
        <p class="mp-result-reason">${escapeHtml(reasonText)}</p>

        <div class="mp-awards-section">
          <div class="mp-section-label">🏆 MVP & COMEDY AWARDS</div>
          <div class="mp-awards-grid">
            ${packet.awards
              .map(
                (aw) => `
              <div class="mp-award-card role-${aw.role}">
                <div class="mp-award-icon">${aw.icon}</div>
                <div class="mp-award-body">
                  <div class="mp-award-title">${escapeHtml(aw.title)}</div>
                  <div class="mp-award-winner">${escapeHtml(aw.winnerName)}</div>
                  <div class="mp-award-sub">${escapeHtml(aw.subtitle)}</div>
                </div>
              </div>
            `,
              )
              .join('')}
          </div>
        </div>

        <div class="mp-scoreboard-box">
          <div class="mp-section-label">📋 RINGKASAN PEMAIN</div>
          <div class="mp-score-rows">
            ${packet.scoreboard
              .map((s) => {
                const roleChip =
                  s.role === 'wo'
                    ? `<span class="mp-role-tag wo">🕶️ Staff WO</span>`
                    : `<span class="mp-role-tag penyusup">🥷 Penyusup</span>`;
                const statSummary =
                  s.role === 'wo'
                    ? `🚨 ${s.catchesMade} tangkap • 🎺 ${s.wrongWhistles} salah`
                    : `📋 ${s.tasksCompleted} misi • 🚶 ${Math.round(s.mimicSeconds)}d mimic${s.escaped ? ' • ✅ Kabur' : ''}`;
                return `
                  <div class="mp-score-row">
                    <span class="mp-score-name">${escapeHtml(s.nickname)}</span>
                    ${roleChip}
                    <span class="mp-score-stat">${statSummary}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="mp-result-actions">
          ${
            canHostReturn
              ? `<button type="button" class="tactile-btn gold mp-action-btn" data-act="back-lobby">
                  🔄 ${isOfflinePractice ? 'Main Latihan Lagi' : 'Kembali ke Lobby'}
                </button>`
              : `<div class="mp-waiting-host-note">⏳ Menunggu Host membuka ronde berikutnya...</div>`
          }
          <button type="button" class="tactile-btn coral mp-action-btn" data-act="exit-menu">
            🏠 Menu Utama
          </button>
        </div>
      </div>
    `;

    this.resultOverlayEl.querySelector('[data-act="back-lobby"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.hideResult();
      if (!isOfflinePractice && this.sync.isHost()) {
        this.sync.broadcastReturnToLobby();
      }
      this.callbacks.onBackToLobbyAfterMatch();
    });

    this.resultOverlayEl.querySelector('[data-act="exit-menu"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.hideResult();
      this.hide();
      this.callbacks.onLeaveToMainMenu();
    });

    this.resultOverlayEl.classList.add('open');
  }

  public dispose(): void {
    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
    this.lobbyOverlayEl?.remove();
    this.resultOverlayEl?.remove();
    this.lobbyOverlayEl = null;
    this.resultOverlayEl = null;
  }

  private mountContainers(): void {
    const lobby = document.createElement('div');
    lobby.className = 'game-modal-overlay mp-lobby-overlay';
    document.body.appendChild(lobby);
    this.lobbyOverlayEl = lobby;

    const result = document.createElement('div');
    result.className = 'endscreen-overlay mp-result-overlay';
    document.body.appendChild(result);
    this.resultOverlayEl = result;
  }

  private renderLobby(): void {
    if (!this.lobbyOverlayEl) return;

    const configured = isOnlineConfigured();
    const inRoom = this.sync.isConnected() && this.sync.getRoomCode().length === 4;

    if (inRoom) {
      this.renderActiveRoomView();
    } else {
      this.renderEntryView(configured);
    }
  }

  private renderRealtimeStatusPill(onlineReady: boolean): string {
    if (!onlineReady) {
      return `<span class="mp-status-pill offline">⚪ Offline Solo Mode (Supabase Env Belum Diisi)</span>`;
    }
    if (this.statusTone === 'error' && this.statusText) {
      return `<span class="mp-status-pill error">🔴 Error: ${escapeHtml(this.statusText)}</span>`;
    }
    if (this.isConnecting) {
      return `<span class="mp-status-pill connecting">🟡 Connecting...</span>`;
    }
    if (this.sync.isConnected()) {
      return `<span class="mp-status-pill online">🟢 Online Ready • Room ${this.sync.getRoomCode()}</span>`;
    }
    return `<span class="mp-status-pill online">🟢 Online Ready</span>`;
  }

  private renderEntryView(onlineReady: boolean): void {
    if (!this.lobbyOverlayEl) return;

    const statusBadge = this.renderRealtimeStatusPill(onlineReady);

    const statusMsgHtml = this.statusText
      ? `<div class="mp-inline-alert tone-${this.statusTone}">${escapeHtml(this.statusText)}</div>`
      : '';

    this.lobbyOverlayEl.innerHTML = `
      <div class="game-modal-card game-panel mp-lobby-card">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">🌐 Mode Mabar: WO vs Penyusup</h2>
            <p class="modal-sub">Asymmetric Social-Stealth • 15 NPC Tamu • Ronde 3–5 Menit</p>
          </div>
          <button type="button" class="tactile-btn modal-close-btn" data-act="close">✕</button>
        </div>

        <div class="mp-top-meta">
          ${statusBadge}
        </div>

        <div class="mp-field-row">
          <label class="mp-field-label" for="mp-nick-input">👤 Nickname Kamu</label>
          <input
            id="mp-nick-input"
            type="text"
            class="mp-text-input"
            maxlength="16"
            placeholder="Contoh: BudiKondangan"
            value="${escapeHtml(this.nickname)}"
          />
        </div>

        ${
          onlineReady
            ? `
          <div class="mp-entry-grid">
            <div class="mp-entry-box">
              <div class="mp-entry-box-title">🏠 Buat Room Baru</div>
              <p class="mp-entry-box-desc">Auto-generate kode 4 huruf (mis. <strong>KOND</strong>) & jadi Host.</p>
              <button type="button" class="tactile-btn gold mp-full-btn" data-act="create-room" ${this.isConnecting ? 'disabled' : ''}>
                ${this.isConnecting ? '⏳ Menghubungkan...' : '✨ Buat Room'}
              </button>
            </div>

            <div class="mp-entry-box">
              <div class="mp-entry-box-title">🔑 Gabung Room Teman</div>
              <div class="mp-join-row">
                <input
                  id="mp-code-input"
                  type="text"
                  class="mp-code-input"
                  maxlength="4"
                  placeholder="KOND"
                  value="${escapeHtml(this.joinCodeInput)}"
                />
                <button type="button" class="tactile-btn mint" style="padding:10px 18px;" data-act="join-room" ${this.isConnecting ? 'disabled' : ''}>
                  Gabung
                </button>
              </div>
              <p class="mp-entry-box-desc">Masukkan 4 huruf kode room atau buka link <code>?room=KOND</code>.</p>
            </div>
          </div>

          <div class="mp-practice-secondary">
            <button type="button" class="mp-secondary-link" data-act="toggle-practice">
              🎮 ${this.showPracticeDrawer ? 'Tutup Mode Latihan Offline' : 'Mau latihan sendiri dulu? Buka Mode Latihan Offline (Bot)'}
            </button>
            ${
              this.showPracticeDrawer
                ? `
              <div class="mp-practice-drawer">
                <div class="mp-duration-row">
                  ${([3, 4, 5] as MpMatchDurationMinutes[])
                    .map(
                      (m) => `
                    <button type="button" class="tactile-btn mp-chip-btn ${this.practiceDuration === m ? 'gold' : ''}" data-practice-dur="${m}">
                      ⏱️ ${m}m
                    </button>
                  `,
                    )
                    .join('')}
                </div>
                <div class="mp-practice-btns">
                  <button type="button" class="tactile-btn mint" style="flex:1; padding:9px 12px; font-size:13.5px;" data-act="practice-penyusup">
                    🥷 Latihan Penyusup
                  </button>
                  <button type="button" class="tactile-btn gold" style="flex:1; padding:9px 12px; font-size:13.5px;" data-act="practice-wo">
                    🕶️ Latihan Staff WO
                  </button>
                </div>
              </div>
            `
                : ''
            }
          </div>
        `
            : `
          <div class="mp-offline-box">
            <div class="mp-offline-title">📡 Online Realtime Belum Dikonfigurasi</div>
            <p class="mp-offline-desc">
              Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di file <code>.env</code> untuk main bareng online via Supabase Realtime Broadcast & Presence (tanpa database!).
            </p>
            <div class="mp-practice-controls">
              <div class="mp-section-label">🎮 Coba Mode Latihan WO vs Penyusup (Offline)</div>
              <div class="mp-duration-row">
                ${([3, 4, 5] as MpMatchDurationMinutes[])
                  .map(
                    (m) => `
                  <button type="button" class="tactile-btn mp-chip-btn ${this.practiceDuration === m ? 'gold' : ''}" data-practice-dur="${m}">
                    ⏱️ ${m} Menit
                  </button>
                `,
                  )
                  .join('')}
              </div>
              <div class="mp-practice-btns">
                <button type="button" class="tactile-btn mint" style="flex:1; padding:11px 14px;" data-act="practice-penyusup">
                  🥷 Latihan Penyusup
                </button>
                <button type="button" class="tactile-btn gold" style="flex:1; padding:11px 14px;" data-act="practice-wo">
                  🕶️ Latihan Staff WO
                </button>
              </div>
            </div>
          </div>
        `
        }

        ${statusMsgHtml}

        <div class="mp-rules-strip">
          <span>🥷 <strong>Penyusup:</strong> Menyamar di 15 NPC, selesaikan 4 misi, kabur via Janur!</span>
          <span>🕶️ <strong>Staff WO:</strong> 3 Peluit Penangkap! Salah tangkap NPC = stun 3d & -1 nyawa!</span>
        </div>
      </div>
    `;

    const nickInput = this.lobbyOverlayEl.querySelector('#mp-nick-input') as HTMLInputElement | null;
    nickInput?.addEventListener('input', () => {
      this.nickname = nickInput.value.slice(0, 16);
      saveNickname(this.nickname);
    });

    const codeInput = this.lobbyOverlayEl.querySelector('#mp-code-input') as HTMLInputElement | null;
    codeInput?.addEventListener('input', () => {
      this.joinCodeInput = sanitizeRoomCode(codeInput.value);
      codeInput.value = this.joinCodeInput;
    });
    codeInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        void this.handleJoinClick();
      }
    });

    this.lobbyOverlayEl.querySelector('[data-act="close"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.hide();
      this.callbacks.onLeaveToMainMenu();
    });

    this.lobbyOverlayEl.querySelector('[data-act="create-room"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      const code = generateRoomCode();
      this.joinCodeInput = code;
      void this.joinRoomFlow(code);
    });

    this.lobbyOverlayEl.querySelector('[data-act="join-room"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      void this.handleJoinClick();
    });

    this.lobbyOverlayEl.querySelector('[data-act="toggle-practice"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.showPracticeDrawer = !this.showPracticeDrawer;
      this.renderLobby();
    });

    this.lobbyOverlayEl.querySelectorAll('[data-practice-dur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playUiClick();
        const m = Number((btn as HTMLElement).dataset.practiceDur) as MpMatchDurationMinutes;
        this.practiceDuration = m;
        this.renderLobby();
      });
    });

    this.lobbyOverlayEl.querySelector('[data-act="practice-penyusup"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      const cleanName = this.nickname.trim() || 'TamuKondangan';
      saveNickname(cleanName);
      this.hide();
      this.callbacks.onStartOfflinePractice('penyusup', this.practiceDuration, cleanName);
    });

    this.lobbyOverlayEl.querySelector('[data-act="practice-wo"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      const cleanName = this.nickname.trim() || 'StaffWO';
      saveNickname(cleanName);
      this.hide();
      this.callbacks.onStartOfflinePractice('wo', this.practiceDuration, cleanName);
    });
  }

  private renderActiveRoomView(): void {
    if (!this.lobbyOverlayEl) return;
    const roomCode = this.sync.getRoomCode();
    const localId = this.sync.getLocalPlayerId();
    const localRolePref = this.sync.getLocalRolePref();
    const localReady = this.sync.isLocalReady();

    const roleLabel = (pref: MpRolePreference) =>
      pref === 'wo' ? '🕶️ Staff WO' : pref === 'penyusup' ? '🥷 Penyusup' : '🎲 Auto';

    this.lobbyOverlayEl.innerHTML = `
      <div class="game-modal-card game-panel mp-lobby-card">
        <div class="modal-header">
          <div>
            <h2 class="modal-title">🏮 Lobby Mabar • Room <span class="mp-room-code-inline">${roomCode}</span></h2>
            <p class="modal-sub">${this.players.length} pemain di ruangan • ${this.isHost ? 'Kamu adalah Host 👑' : 'Menunggu Host memulai'}</p>
          </div>
          <button type="button" class="tactile-btn coral" style="padding:8px 14px; font-size:13px;" data-act="leave-room">
            🚪 Keluar
          </button>
        </div>

        <div class="mp-top-meta">
          ${this.renderRealtimeStatusPill(true)}
        </div>

        <div class="mp-invite-bar">
          <div class="mp-room-big-badge">
            <span class="mp-room-big-label">KODE ROOM</span>
            <span class="mp-room-big-code">${roomCode}</span>
          </div>
          <button type="button" class="tactile-btn ${this.copySuccess ? 'mint' : 'gold'} mp-copy-btn" data-act="copy-invite">
            ${this.copySuccess ? '✅ Link Tersalin!' : '📋 Salin Link Undangan'}
          </button>
        </div>

        <div class="mp-lobby-columns">
          <div class="mp-roster-panel">
            <div class="mp-section-label">👥 DAFTAR PEMAIN (${this.players.length})</div>
            <div class="mp-player-list">
              ${this.players
                .map((p) => {
                  const isSelf = p.id === localId;
                  return `
                    <div class="mp-player-row ${isSelf ? 'is-self' : ''}">
                      <div class="mp-player-left">
                        <span class="mp-player-crown">${p.isHost ? '👑' : '🎭'}</span>
                        <span class="mp-player-name">${escapeHtml(p.nickname)}${isSelf ? ' <em>(Kamu)</em>' : ''}</span>
                      </div>
                      <div class="mp-player-right">
                        <span class="mp-pref-pill pref-${p.rolePref}">${roleLabel(p.rolePref)}</span>
                        <span class="mp-ready-pill ${p.ready || p.isHost ? 'ready' : ''}">
                          ${p.isHost ? 'HOST' : p.ready ? '✅ Siap' : '⏳'}
                        </span>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="mp-controls-panel">
            <div class="mp-control-group">
              <div class="mp-section-label">🎭 PILIH PERAN (ROLE)</div>
              <div class="mp-seg-row">
                ${(['auto', 'penyusup', 'wo'] as MpRolePreference[])
                  .map(
                    (pref) => `
                  <button type="button" class="tactile-btn mp-chip-btn ${localRolePref === pref ? 'gold' : ''}" data-role-pref="${pref}">
                    ${roleLabel(pref)}
                  </button>
                `,
                  )
                  .join('')}
              </div>
            </div>

            <div class="mp-control-group">
              <div class="mp-section-label">⏱️ DURASI RONDE ${this.isHost ? '(HOST)' : ''}</div>
              <div class="mp-seg-row">
                ${([3, 4, 5] as MpMatchDurationMinutes[])
                  .map(
                    (m) => `
                  <button
                    type="button"
                    class="tactile-btn mp-chip-btn ${this.durationMinutes === m ? 'mint' : ''}"
                    data-dur="${m}"
                    ${this.isHost ? '' : 'disabled'}
                  >
                    ${m}m
                  </button>
                `,
                  )
                  .join('')}
              </div>
            </div>

            <div class="mp-start-box">
              ${
                this.isHost
                  ? `
                <button type="button" class="tactile-btn gold mp-big-start-btn" data-act="start-match">
                  🚀 Mulai Mabar!
                </button>
                <div class="mp-host-hint">
                  ${
                    this.players.length < 2
                      ? '💡 Bagikan link undangan untuk main bareng, atau klik Mulai untuk uji coba 1 pemain!'
                      : '✨ Semua siap? Klik Mulai untuk mengacak tim WO vs Penyusup!'
                  }
                </div>
              `
                  : `
                <button type="button" class="tactile-btn ${localReady ? 'coral' : 'mint'} mp-big-start-btn" data-act="toggle-ready">
                  ${localReady ? '⏳ Batal Siap' : '✅ Saya Siap!'}
                </button>
                <div class="mp-host-hint">Menunggu Host (👑) menekan Mulai Mabar...</div>
              `
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this.lobbyOverlayEl.querySelector('[data-act="leave-room"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      void this.leaveRoom();
    });

    this.lobbyOverlayEl.querySelector('[data-act="copy-invite"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      this.copyInviteLink(roomCode);
    });

    this.lobbyOverlayEl.querySelectorAll('[data-role-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playUiClick();
        const pref = (btn as HTMLElement).dataset.rolePref as MpRolePreference;
        void this.sync.setRolePreference(pref);
      });
    });

    this.lobbyOverlayEl.querySelectorAll('[data-dur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.isHost) return;
        this.sound.playUiClick();
        const m = Number((btn as HTMLElement).dataset.dur) as MpMatchDurationMinutes;
        this.durationMinutes = m;
        void this.sync.setMatchDuration(m);
        this.renderLobby();
      });
    });

    this.lobbyOverlayEl.querySelector('[data-act="toggle-ready"]')?.addEventListener('click', () => {
      this.sound.playUiClick();
      void this.sync.setReady(!localReady);
    });

    this.lobbyOverlayEl.querySelector('[data-act="start-match"]')?.addEventListener('click', () => {
      if (!this.isHost) return;
      this.sound.playBuffPositive();
      this.hostStartMatch();
    });
  }

  private async handleJoinClick(): Promise<void> {
    const code = sanitizeRoomCode(this.joinCodeInput);
    if (code.length !== 4) {
      this.statusTone = 'error';
      this.statusText = 'Masukkan 4 huruf kode room (misalnya KOND)!';
      this.renderLobby();
      return;
    }
    await this.joinRoomFlow(code);
  }

  private async joinRoomFlow(code: string): Promise<void> {
    const cleanNick = this.nickname.trim() || 'TamuKondangan';
    this.nickname = cleanNick;
    saveNickname(cleanNick);
    this.isConnecting = true;
    this.renderLobby();

    const ok = await this.sync.joinRoom(code, cleanNick);
    this.isConnecting = false;
    if (ok) {
      this.updateUrlRoomParam(code);
    }
    this.renderLobby();
  }

  private async leaveRoom(): Promise<void> {
    await this.sync.disconnect();
    this.updateUrlRoomParam(null);
    this.players = [];
    this.isHost = false;
    this.renderLobby();
  }

  private hostStartMatch(): void {
    const assignments = buildRoleAssignments(this.players);
    const packet: MpMatchStartPacket = {
      durationSeconds: this.durationMinutes * 60,
      assignments,
      startedAt: Date.now(),
    };
    this.sync.broadcastMatchStart(packet);
    this.hide();
    this.callbacks.onStartOnlineMatch(packet);
  }

  private copyInviteLink(roomCode: string): void {
    const configuredPublicUrl = (import.meta.env.VITE_PUBLIC_WEB_URL ?? '').trim().replace(/\/+$/, '');
    let shareText: string;

    if (Capacitor.isNativePlatform()) {
      shareText = configuredPublicUrl
        ? `${configuredPublicUrl}/?room=${roomCode}`
        : `Gabung Mabar Play It Cool (Web & Android)! Kode Room: ${roomCode}`;
    } else {
      shareText = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(shareText).catch(() => {
        this.fallbackCopyText(shareText);
      });
    } else {
      this.fallbackCopyText(shareText);
    }

    this.copySuccess = true;
    this.renderLobby();
    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
    }
    this.copyTimer = window.setTimeout(() => {
      this.copySuccess = false;
      this.copyTimer = null;
      if (this.visible) this.renderLobby();
    }, 2400);
  }

  private fallbackCopyText(text: string): void {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // ignore
    }
    ta.remove();
  }

  private updateUrlRoomParam(code: string | null): void {
    try {
      const url = new URL(window.location.href);
      if (code) {
        url.searchParams.set('room', code);
      } else {
        url.searchParams.delete('room');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors in sandboxed frames
    }
  }
}
