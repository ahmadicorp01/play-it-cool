export const APP_VERSION = 'v1.5.3-beta';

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
    titleId: 'Perbaikan Kontrol Mobile Landscape, Joystick & Overlay Menu',
    titleEn: 'Mobile Landscape Controls, Floating Joystick & Hidden Overlay Fix',
    itemsId: [
      'Memperbaiki bug overlay Main Menu tersembunyi (z-index 50) yang masih menangkap sentuhan saat bermain di HP — tombol E / Interact, tombol Lari, joystick bawah-kiri, dan tombol Emote 1 tidak lagi terhalang atau salah membuka Lobby Mabar.',
      'Overhaul Joystick Virtual Mobile: area sentuh kiri-bawah lebih lega & responsif, pusat joystick otomatis mengikuti posisi jempol tanpa lompat/drift, serta menghapus auto-sprint tak sengaja saat dorong penuh (lari kini murni lewat tombol LARI).',
      'Menambah proteksi lostpointercapture & blokir contextmenu saat tahan tombol (Makan/Bungkus/Copet), tombol Interact lebih besar & nyaman di mode landscape, serta kalibrasi ulang otomatis saat rotasi layar.',
    ],
    itemsEn: [
      'Fixed closed Main Menu & modal overlays still intercepting gameplay touches at z-index 50 — the E / Interact button, Sprint, bottom-left joystick, and Emote 1 no longer get blocked or accidentally open the Multiplayer Lobby.',
      'Overhauled the mobile floating virtual joystick: wider bottom-left thumb zone, zero-jump thumb-snapping origin, smooth deadzone rescaling, and removed accidental auto-sprint at full tilt (Sprint is controlled cleanly by the LARI button).',
      'Added lostpointercapture recovery, long-press contextmenu prevention, larger mobile Interact button, compact landscape HUD spacing, and automatic recalibration on screen rotation/visualViewport resize.',
    ],
  },
  {
    version: 'v1.5.2-beta',
    date: 'Desember 2026',
    titleId: 'Sepatu Karakter, Ibu-Ibu Kondangan Feminin & Mempelai Pria + Wanita',
    titleEn: 'Character Shoes, Feminine Ibu-Ibu Kondangan & Groom + Bride Pelaminan',
    itemsId: [
      'Kepala NPC tidak lagi berputar 360°: tulang Head/Neck sepenuhnya dikendalikan animasi FBX, tatapan NPC kini memutar seluruh badan dengan sudut terpendek.',
      'Semua karakter kini memakai sepatu (sneakers putih, pantofel, sepatu kulit hitam WO, flat krem Ibu) dan perbaikan warna kulit hanya berlaku untuk material kulit.',
      'Posisi duduk kursi & sofa Pelaminan dikalibrasi ulang (paha di atas bantalan, betis menggantung di depan tepi kursi).',
      'Ponsel, kipas, piring, dan barang bawaan kini menempel di telapak tangan kanan dan bergerak bersama animasi lengan, hilang saat emote selesai.',
      'Ibu-Ibu Kondangan tanpa topi: bulu mata lentik, pipi merona, bibir koral, anting mutiara, sanggul + tusuk konde emas, kebaya & kain batik.',
      'Pelaminan kini Pria + Wanita: Mempelai Pria berbeskap krem-emas + peci, Mempelai Wanita berkebaya putih-emas + siger emas + kerudung transparan.',
    ],
    itemsEn: [
      'NPC heads no longer spin 360°: Head/Neck bones are fully driven by the FBX mixer, and eye-contact now turns the whole body via shortest-angle yaw.',
      'Every character now wears shoes (white sneakers, loafers, polished black WO shoes, cream Ibu flats) and the dark-skin fix only touches skin materials.',
      'Recalibrated chair and Pelaminan sofa sitting (thighs on the cushion, shins hanging in front of the seat edge).',
      'Phone, fan, plate and held items now stay gripped in the right palm and move with the arm animation, hiding when the emote ends.',
      'Hatless feminine Ibu-Ibu Kondangan: curled lashes, rosy blush, coral lips, pearl earrings, sanggul with golden tusuk konde, kebaya and batik skirt.',
      'Pelaminan is strictly Groom + Bride: cream-gold beskap with peci, and a white-gold kebaya bride with golden siger and translucent veil.',
    ],
  },
  {
    version: 'v1.5.1-beta',
    date: 'Desember 2026',
    titleId: 'Perbaikan Animasi Emote FBX, Posisi Duduk Kursi & Shading Halus',
    titleEn: 'FBX Emote Animation Fix, Calibrated Chair Sitting & Smooth Shading',
    itemsId: [
      'Menghapus seluruh rotasi tulang prosedural pada punggung/lengan/kaki sehingga Emote 1–4 (Angguk, Telepon, Pose, Kipas) dan aksi NPC tidak lagi terlipat atau berputar liar — kini murni memakai clip bawaan FBX.',
      'Kalibrasi posisi duduk kursi (tinggi Y +0,38m & maju +0,14m di depan sandaran) dengan animasi SitDown yang terkunci rapi untuk NPC tamu, layar Main Menu, maupun pemain saat menekan DUDUK.',
      'Menghaluskan vertex normal & shading kulit karakter FBX agar terasa lembut bergaya mainan (tanpa facet kotak kasar), serta menaikkan resolusi tekstur Batik & Kebaya ke 1024×1024.',
    ],
    itemsEn: [
      'Removed all procedural spine/arm/leg bone rotation overlays so Emotes 1–4 (Nod, Phone, Pose, Fan) and NPC actions never fold or spin — now driven purely by native embedded FBX clips.',
      'Calibrated chair sitting height (+0.38m Y) and forward offset (+0.14m clear of backrest) with LoopOnce+Clamp SitDown for ambient NPCs, Main Menu guests, and player DUDUK.',
      'Smoothed skinned FBX vertex normals and softened matte skin shading for a cozy toy-like look, and upgraded procedural Batik & Kebaya textures to crisp 1024×1024 resolution.',
    ],
  },
  {
    version: 'v1.5.0-beta',
    date: 'Desember 2026',
    titleId: 'Upgrade Karakter 3D Animasi FBX, Batik Prosedural & Socket Tulang',
    titleEn: 'Animated FBX Character Upgrade, Procedural Batik & Bone Sockets',
    itemsId: [
      'Upgrade seluruh karakter (Budi, Staff WO, Kru Katering, Ibu Kepo & Tamu) ke model 3D rigged & animasi Quaternius FBX dengan normalisasi tinggi 1,55m & material matte vinyl.',
      'Proyeksi UV silindris prosedural untuk motif Batik Tamu, Kebaya Sage Ibu Kepo, & Kain Jarik langsung di atas mesh FBX, lengkap dengan re-tint warna Mabar Identity Swap.',
      'Preloader FBX satu kali di layar pembuka dengan fallback otomatis ke karakter prosedural jika aset gagal dimuat.',
      'Socket gameplay terpasang langsung ke tulang skeleton asli: piring/minuman di tangan kanan, kunci sabuk emas di pinggul belakang WO, gendongan di pundak, Name Tag di dada, & tatapan kepala NPC.',
      'AnimationMixer dengan crossfade halus 0,18d, penghapusan root-motion horizontal, & fallback pose tulang pintar untuk duduk kursi, meronta, makan, telepon, kipas, dan menunduk.',
      'Ganti kostum DisguiseSystem (Batik Tamu <-> Kru Katering <-> Jas Staf WO) langsung di tempat tanpa memutus kamera, barang bawaan, atau sinkronisasi Supabase Realtime.',
    ],
    itemsEn: [
      'Upgraded all characters (Budi, Staff WO, Catering Crew, Ibu Kepo & Guests) to rigged & animated Quaternius FBX models normalized to 1.55m with smooth matte vinyl materials.',
      'Procedural cylindrical UV projection for Guest Batik, Sage-Green Kebaya, and Batik Skirt textures directly onto FBX meshes, with live Mabar Identity Swap palette re-tinting.',
      'One-time startup FBX preloader with sleek loading bar and automatic fallback to the procedural character builder.',
      'Real skeleton bone sockets for held props (right hand), gleaming golden WO belt key (rear-right hips), shoulder carry, chest Name Tag badge, and additive NPC eye-contact head tracking.',
      'AnimationMixer with 0.18s crossfades, horizontal root-motion stripping, and smart procedural bone-pose overlays for chair sitting, Meronta struggle, eating, phone, fan, and nodding.',
      'Seamless live DisguiseSystem outfit swapping (Batik Tamu <-> Kru Katering <-> Staff WO) preserving camera, held items, and Supabase Realtime sync.',
    ],
  },
  {
    version: 'v1.4.0-beta',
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
