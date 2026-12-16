export const APP_VERSION = 'v1.2.0-beta';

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
