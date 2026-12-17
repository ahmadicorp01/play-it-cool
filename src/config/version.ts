export const APP_VERSION = 'v1.4.0-beta';

export interface ChangelogRelease {
  version: string;
  date: string;
  titleId: string;
  titleEn: string;
  itemsId: string[];
  itemsEn: string[];
}

export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    version: APP_VERSION,
    date: 'Desember 2026',
    titleId: 'Multiplayer Balancing, Anti-Camping & Fase Tutup Mata WO',
    titleEn: 'Multiplayer Balancing, Anti-Camping & WO Blind Phases',
    itemsId: [
      'Isolasi HUD & Notifikasi ketat per peran: Staff WO tidak lagi melihat toast aksi Penyusup maupun daftar misi, hanya counter misteri Objektif Penyusup (X / 4).',
      'Jejak bukti kini muncul 5 detik SETELAH misi selesai di samping stasiun (bukan langsung di bawah kaki Penyusup).',
      'Fase Tutup Mata ala DBD untuk Staff WO: 6 detik awal ronde untuk Penyusup menyebar + 3 detik pusing gelap kabur saat tahanan berhasil meronta/diselamatkan.',
      'Sistem Spawn Acak Jauh: 12 titik spawn tersebar di seluruh venue, otomatis memilih lokasi minimal 14m dari semua Staff WO.',
      'Rebalance MERONTA! (~9,5 detik / ~28 tap) & kecepatan gendong WO naik ke 85%, ditambah Panah 3D Emas & kompas HUD menuju Pos Satpam.',
      'Anti-Camping 1v1 & Grup: 4 dari 6 stasiun misi aktif (Sate, Rendang, Es Sirup/Bakso Timur, Tupperware, Souvenir VIP, Zuppa Emas), 2 pintu kabur berlawanan, sabotase 2 sisi (CD 35d), & tombol Lempar Piring [G] (umpan suara, CD 25d).',
    ],
    itemsEn: [
      'Strict role-isolated HUD & notifications: Staff WO no longer sees Penyusup action toasts or task names — only a mystery counter (X / 4).',
      'Delayed Evidence Clues: clues now spawn 5.0s AFTER task completion beside the station instead of directly under the player’s feet.',
      'DBD-style Staff WO Blind Phases: 6.0s match-start headstart blackout + 3.0s dizzy blur blind & stun whenever a carried prisoner breaks free or is splashed.',
      'Randomized Far Spawn System: 12 distributed venue spawn points filtered to >= 14m from every Staff WO.',
      'Rebalanced MERONTA! struggle (~9.5s / ~28 taps) & 85% WO carry speed, plus a floating 3D golden directional arrow and top HUD compass toward Pos Satpam.',
      'Anti-Camping 4-of-6 Objective Pool (Sate, Rendang, East Es Sirup/Bakso, Tupperware, VIP Souvenir, Golden Zuppa), 2 opposite escape exits, dual-side sabotage (35s CD), and Lempar Piring [G] noise lure (25s CD).',
    ],
  },
  {
    version: 'v1.3.1-beta',
    date: 'Desember 2026',
    titleId: 'Perbaikan Pathfinding Gendong WO & Jarum Congkel Gembok',
    titleEn: 'Carry-to-Jail Pathfinding & Lockpick Needle Fixes',
    itemsId: [
      'Perbaikan pathfinding A* Staff WO saat menggendong ke Pos Satpam: hilangkan gaya tolak Boids dari pemain di pundak WO, cegah potong sudut tembok, dan tangani recovery anti-stuck.',
      'Perbaikan jarum jam CONGKEL GEMBOK (Tusuk Sate) agar berputar tepat di pusat lingkaran pada semua browser & ukuran layar, serta rapikan jarak judul dari tombol tutup (X).',
    ],
    itemsEn: [
      'Fixed carrying Staff WO pathfinding to Pos Satpam: excluded carried/jailed player from Boids separation, enforced strict supercover corner checks, and added clean wall-stuck recovery.',
      'Fixed CONGKEL GEMBOK lockpick needle pivot so it rotates dead-center inside the dial ring on all browsers/viewports, and improved title spacing from the close button.',
    ],
  },
  {
    version: 'v1.3.0-beta',
    date: 'Desember 2026',
    titleId: 'Pos Satpam Carry-to-Jail, Copet Kunci & Congkel Gembok',
    titleEn: 'Pos Satpam Carry-to-Jail, Silent Key Pickpocket & Solo Lockpick',
    itemsId: [
      'Sel tahanan fisik POS SATPAM KONDANGAN lengkap dengan pagar kaca, bangku, papan kayu menyala, & gerbang gembok animasi.',
      'Tangkap WO tidak langsung Game Over: Penyusup digendong ke Pos Satpam (WO melambat 75%) dan bisa MERONTA! sampai lepas.',
      'Bantuan teman: lempar Gelas Es Sirup atau Piring Makanan ke WO yang sedang menggendong untuk langsung melumpuhkan WO 2,5 detik.',
      'Multiplayer (2+ Penyusup): curi kunci dari sabuk belakang WO secara diam-diam (COPET KUNCI) tanpa notifikasi ke WO untuk membebaskan tahanan.',
      'Solo Story & 1v1: tahanan pertama punya kesempatan kedua lewat minigame timing 3-tahap CONGKEL GEMBOK (Tusuk Sate) untuk kabur sebagai BURONAN.',
      'Sinkronisasi Supabase Realtime Broadcast murni (tanpa write DB) untuk status gendong, kunci sabuk, gembok, & ping suara salah congkel.',
    ],
    itemsEn: [
      'Physical POS SATPAM KONDANGAN holding cell with glass-and-bar walls, bench, glowing wooden signboards & animated padlock gate.',
      'No instant Game Over on WO catch: Penyusup is carried toward Pos Satpam (WO slowed to 75%) with rapid-tap MERONTA! wiggle escape.',
      'Teammate Rescue Assist: splash Es Sirup or throw a Food Plate at a carrying WO to stun them for 2.5s and drop your teammate.',
      'Multiplayer (2+ Penyusup): silently pickpocket the gleaming key ring from behind a WO belt (COPET KUNCI) with zero alert to the WO.',
      'Solo Story & 1v1: first lock-in opens a 3-stage timing skill-check (CONGKEL GEMBOK) to break out as BURONAN; loud KLANG! alerts WO on miss.',
      'Lightweight Supabase Realtime Broadcast sync (zero DB writes) for carry/jail states, belt key, padlock gate & lockpick noise pings.',
    ],
  },
  {
    version: 'v1.2.0-beta',
    date: 'Desember 2026',
    titleId: 'Mobile Landscape Polish, Ikon SVG & Keramaian 4-Zona',
    titleEn: 'Mobile Landscape Polish, SVG Icons & 4-Zone Crowd',
    itemsId: [
      'Kontrol Mobile Landscape native: 100dvh, safe-area inset, tombol Fullscreen 1-tap, & prompt putar layar portrait.',
      'Joystick virtual proporsional dengan kalibrasi otomatis saat resize/rotasi & tombol aksi responsif anti-salah pencet.',
      'Semua ikon tombol aksi & HUD diganti dengan ikon vektor SVG Duotone kustom bergaya kartun.',
      'Perbaikan kamera TPS anti-tembus dinding (Spring-Arm Raycast + buffer dinding 0.35m).',
      'Sinkronisasi ketat prop makanan/minuman & partikel uap — nol sisa uap atau barang melayang.',
      'Distribusi NPC hidup di seluruh 4 zona: Parkiran, Aula Utama, 3 Kru Katering bercelemek putih di Dapur, & tamu VIP Lounge.',
    ],
    itemsEn: [
      'Native-grade Mobile Landscape controls: 100dvh, safe-area insets, 1-tap Fullscreen button & non-blocking portrait prompt.',
      'Proportional virtual joystick with auto-recalibration on resize/rotation & touch-safe action buttons.',
      'Replaced all raw OS emojis on HUD and action buttons with cohesive custom Duotone SVG game icons.',
      'TPS Camera Spring-Arm Wall Check (+0.35m buffer) to eliminate wall clipping.',
      'Strict held-item, FPS viewmodel, and steam/sparkle cleanup on expiry, consumption, or pocket hide.',
      'Organic multi-zone NPC crowd across Parkiran, Main Hall, 3 white-apron Catering Crew in Kitchen, and VIP Lounge.',
    ],
  },
];
