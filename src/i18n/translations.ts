import type { ScoreGrade } from '../systems/GameStateManager';

export type LanguageCode = 'id' | 'en';
export type GraphicsQuality = 'high' | 'low';
export type EndingId = 'normal' | 'secret' | 'true_viral' | 'bad_lambe';

export interface EndingGalleryEntry {
  id: EndingId;
  icon: string;
  title: string;
  desc: string;
  hint: string;
}

export interface GuestbookChoiceSpec {
  label: string;
  sub: string;
  outcome: 'smooth' | 'risky' | 'blunder';
  reply: string;
}

export interface LocalizedQteQuestion {
  prompt: string;
  choices: [
    { text: string; suspicionDelta: number; ibuReply: string; outcome: 'smooth' | 'neutral' | 'blunder' },
    { text: string; suspicionDelta: number; ibuReply: string; outcome: 'smooth' | 'neutral' | 'blunder' },
    { text: string; suspicionDelta: number; ibuReply: string; outcome: 'smooth' | 'neutral' | 'blunder' },
  ];
}

export interface TranslationStrings {
  brandTitle: string;
  brandSubtitle: string;
  menuTagline: string;
  playNow: string;
  comingSoon: string;
  howToPlayBtn: string;
  showcaseBtn: string;
  menuBtn: string;
  soundOn: string;
  soundOff: string;
  qualityHigh: string;
  qualityLow: string;
  bestTimeLabel: string;
  bestRankLabel: string;
  secretLabel: string;
  secretUnlocked: string;
  secretLocked: string;
  map1Title: string;
  map1Desc: string;
  map2Title: string;
  map2Desc: string;
  map3Title: string;
  map3Desc: string;
  htpTitle: string;
  htpSub: string;
  htpCards: [
    { icon: string; title: string; body: string },
    { icon: string; title: string; body: string },
    { icon: string; title: string; body: string },
  ];
  htpStartBtn: string;
  missionHeader: string;
  pocketAmplop: string;
  pocketPanitia: string;
  pocketEmpty: string;
  objInfiltrate: string;
  objNameTag: string;
  objSate: string;
  objRendang: string;
  objZuppa: string;
  objKresek: string;
  objDistraction: string;
  objEscape: string;
  actTitles: Record<1 | 2 | 3 | 4, { badge: string; title: string; mono: string }>;
  twistTitle: string;
  twistBody: string;
  twistMono: string;
  bubbleDikaSpot: string;
  bubbleDikaDisguise: string;
  bubbleOrganRemix: string;
  bubbleWoRemix: string;
  bubbleWoFixFuse: string;
  bubbleGalauSong: string;
  interactOrganRemix: string;
  interactSingGalau: string;
  holdPackLabel: string;
  holdScoopLabel: string;
  toastOrganRemix: string;
  toastLockdownActive: string;
  toastLockdownCleared: string;
  toastAct1Done: string;
  toastCheckpointLoaded: (act: number) => string;
  mcPrefix: string;
  mcPhotoTitle: string;
  mcPhotoBody: string;
  mcSpotlightTitle: string;
  mcSpotlightBody: string;
  mcBuffetTitle: string;
  mcBuffetBody: string;
  spotlightPrompt: string;
  spotlightWin: string;
  spotlightFail: string;
  guestbookTitle: string;
  guestbookSub: string;
  guestbookChoices: [GuestbookChoiceSpec, GuestbookChoiceSpec, GuestbookChoiceSpec];
  btnRetryCheckpoint: (act: number) => string;
  btnFullRestart: string;
  endViralBadge: string;
  endViralTitle: string;
  endViralBody: string;
  lambeHandle: string;
  lambeCaption: string;
  lambeComments: [string, string, string];
  endingsGalleryTitle: string;
  endingsGallerySub: string;
  endingsBadge: (count: number) => string;
  endingCards: [EndingGalleryEntry, EndingGalleryEntry, EndingGalleryEntry, EndingGalleryEntry];
  suspicionTitle: string;
  moodCool: string;
  moodPanitia: string;
  moodSus: string;
  moodPanic: string;
  zoneDefault: string;
  zones: Record<string, string>;
  interactDefault: string;
  interactDropAmplop: string;
  interactEscape: string;
  interactEatHold: string;
  interactEating: string;
  interactHide: string;
  interactUnhide: string;
  interactFuseBox: string;
  interactReadClue: string;
  interactDistractParkir: string;
  emoteNames: { nod: string; phone: string; pose: string; fan: string };
  emoteCooldownToast: (sec: number) => string;
  emoteNodGoodBubble: string;
  emoteNodGoodToast: string;
  emoteNodBadBubble: string;
  emoteNodBadToast: string;
  emotePhoneBubble: string;
  emotePhoneToast: string;
  emotePoseGoodBubble: string;
  emotePoseGoodToast: string;
  emotePoseBadKitchen: string;
  emotePoseBadAlone: string;
  emoteFanBlowerBubble: string;
  emoteFanNpcBark: string;
  emoteFanBlowerToast: string;
  emoteFanPlainBubble: string;
  emoteFanPlainToast: string;
  buffWoAlert: string;
  buffTag: string;
  buffEating: string;
  buffPlate: string;
  buffSirup: string;
  buffFakeCall: string;
  buffFan: string;
  buffHidden: string;
  buffBlackout: string;
  toastStart: string;
  toastNewRun: string;
  toastSate: string;
  toastRendang: string;
  toastPlateRefill: string;
  toastSirup: string;
  toastZuppa: string;
  toastKresek: string;
  toastNameTag: string;
  toastAmplopOk: string;
  toastAmplopFail: string;
  toastEscapeLocked: string;
  toastSecondChance: string;
  toastHideSafe: string;
  toastHideCaught: string;
  toastBlackoutStart: string;
  toastBlackoutEnd: string;
  toastFuseCooldown: (sec: number) => string;
  toastParkirDistracted: string;
  toastGateUnsigned: string;
  toastCluePrewed: string;
  toastClueVip: string;
  toastClueWelcome: string;
  bubbleSate: string;
  bubbleRendang: string;
  bubbleSirup: string;
  bubbleZuppa: string;
  bubbleKresek: string;
  bubbleNameTag: string;
  bubbleAmplopOk: string;
  bubbleAmplopFail: string;
  bubbleIbuRush: string;
  bubbleIbuPhoneSkip: string;
  bubbleWhistle: string;
  bubbleSecondChance: string;
  bubbleWin: string;
  bubbleSecret: string;
  bubbleBlackout: string;
  bubbleHideCaught: string;
  bubbleParkirIdle: string;
  bubbleParkirDistract: string;
  bubbleGateCheck: string;
  qteSpeakerName: string;
  qteSpeakerSub: string;
  qteTimeoutReply: string;
  qteToastSmooth: string;
  qteToastNeutral: string;
  qteToastTimeout: string;
  qteToastBlunder: string;
  qteQuestions: LocalizedQteQuestion[];
  endWinBadge: (grade: string) => string;
  endWinTitle: string;
  endWinBody: string;
  endSecretBadge: string;
  endSecretTitle: string;
  endSecretBody: string;
  endLoseBadge: string;
  endLoseTitle: string;
  endLoseBody: string;
  statTime: string;
  statSuspicion: string;
  statDisguise: string;
  statGrade: string;
  disguiseYes: string;
  disguiseNo: string;
  btnReplayWin: string;
  btnReplayLose: string;
  btnSecondChance: string;
  btnBackMenu: string;
  comicCalm: (delta: number) => string;
  comicCuriga: (delta: number) => string;
  comicJackpot: string;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationStrings> = {
  id: {
    brandTitle: 'PLAY IT COOL',
    brandSubtitle: 'Misi Kondangan',
    menuTagline: 'Nyusup, makan enak, akting santai, jangan sampai ketahuan WO & Ibu Kepo!',
    playNow: '▶ Main Sekarang',
    comingSoon: 'Segera Hadir',
    howToPlayBtn: '? Cara Main',
    showcaseBtn: 'Showcase',
    menuBtn: 'Menu',
    soundOn: '🔊 Audio',
    soundOff: '🔇 Mute',
    qualityHigh: '✨ High',
    qualityLow: '🥔 HP Kentang',
    bestTimeLabel: 'Waktu Terbaik',
    bestRankLabel: 'Rank Terbaik',
    secretLabel: 'Secret Ending',
    secretUnlocked: '👑 Terbuka!',
    secretLocked: '🔒 Terkunci',
    map1Title: 'Mode 1: Misi Kondangan',
    map1Desc: 'Cicipi Sate & Rendang, sikat Zuppa VIP, amankan Kresek, lalu kabur lewat Gapura Janur!',
    map2Title: 'Mode 2: Kosan 300 Ribu',
    map2Desc: 'Hindari Ibu Kos pas tanggal tua sambil selundupkan rice cooker & Indomie.',
    map3Title: 'Mode 3: VIP Bank Gala',
    map3Desc: 'Membaur bareng konglomerat pakai jas pinjaman tanpa ketahuan satpam.',
    htpTitle: 'Cara Main: Misi Kondangan',
    htpSub: '3 Trik Jitu Biar Nggak Ketahuan Nyusup!',
    htpCards: [
      {
        icon: '🍲',
        title: '1. Selesaikan 4 Misi',
        body: 'Cicipi Sate & Rendang di Prasmanan Barat, sikat Zuppa Soup VIP di Timur, ambil Kresek di Dapur, lalu kabur lewat Janur!',
      },
      {
        icon: '🍽️',
        title: '2. Kamuflase & Emote',
        body: 'Tahan [E]/Interact sambil bawa Piring buat makan santai (-8%/d). Pakai 1-4 Emote & cari Name Tag Panitia di Dapur!',
      },
      {
        icon: '🕶️',
        title: '3. Hindari WO & Ibu Kepo',
        body: 'Jauhi sorot mata Staff WO! Kalau Ibu Kepo nyamperin, pakai Telepon [2] atau jawab QTE 5 detik dengan mulus!',
      },
    ],
    htpStartBtn: 'Siap Nyusup! 🎉',
    missionHeader: 'Misi Kondangan',
    pocketAmplop: '✉️ Amplop',
    pocketPanitia: '🪪 Panitia',
    pocketEmpty: 'Saku Kosong',
    objInfiltrate: 'Masuk Tenda (Buku Tamu / Celah Taman)',
    objNameTag: 'Curi Name Tag Panitia di Loker WO',
    objSate: 'Cicipi Sate Ayam',
    objRendang: 'Cicipi Rendang',
    objZuppa: 'Sikat Zuppa Soup Emas (VIP)',
    objKresek: 'Bungkus Tupperware Emak (Tahan E)',
    objDistraction: 'Picu Distraksi (Panel Listrik / Organ Remix)',
    objEscape: 'Kabur lewat Gapura Janur / Celah Taman',
    actTitles: {
      1: {
        badge: 'BABAK 1 • INFILTRASI',
        title: 'Misi Masuk Tenda',
        mono: '"Oke Budi, tarik napas... pura-pura kenal keluarga mempelai atau nyelinap lewat celah taman!"',
      },
      2: {
        badge: 'BABAK 2 • PERUT KOSONG',
        title: 'Pemetaan & Penyamaran',
        mono: '"Akhirnya masuk! Sikat Sate & Rendang dulu, lalu susup ke Dapur buat ambil Name Tag & Tupperware Emak!"',
      },
      3: {
        badge: 'BABAK 3 • PLOT TWIST!',
        title: 'Misi Zuppa Soup Emas',
        mono: '"TUNGGU... RINA?! Mantan gue nikah sama Sultan Kevin?! Mana Dika ada di sini pula! Ambil Zuppa Emas!"',
      },
      4: {
        badge: 'BABAK 4 • LOCKDOWN!',
        title: 'Lockdown Katering! Kabur!',
        mono: '"Gawat! Gerbang ditutup WO! Sabotase Panel Listrik di Dapur atau setel Remix Koplo di Organ Tunggal!"',
      },
    },
    twistTitle: '😱 PLOT TWIST! RINA & SULTAN KEVIN!',
    twistBody: 'Pengantin wanitanya ternyata RINA — MANTANNYA BUDI! Hati-hati, Dika (Teman Kampus Kepo) berkeliaran mencari kamu!',
    twistMono: '"Buset, mantan gue nikah sama Sultan... Mana Dika hafal muka gue lagi!"',
    bubbleDikaSpot: '😱 WOOY BUDI?! LO GAK DIUNDANG KAN?!',
    bubbleDikaDisguise: '🤔 Loh... mirip Budi, tapi kok Panitia?',
    bubbleOrganRemix: '🔊 DJ KOPLO FULL BASS ON!!',
    bubbleWoRemix: '🎵 SIAPA YANG GANTI LAGU JADI KOPLO?!',
    bubbleWoFixFuse: '🔦 LISTRIK MATI! CEK DAPUR SEKARANG!',
    bubbleGalauSong: '🎤 Kandas... sudah cinta kita, Rina... 🍲✨',
    interactOrganRemix: 'Setel Remix Koplo!',
    interactSingGalau: '🎤 Salaman & Nyanyi Galau!',
    holdPackLabel: '🥡 Membungkus Tupperware Emak... (Tahan)',
    holdScoopLabel: '🍲 Menyendok Zuppa Soup Emas... (Tahan)',
    toastOrganRemix: '🔊 REMIX DANGDUT KOPLO MENGGEMA! Semua WO lari ke Panggung Organ & Gerbang terbuka!',
    toastLockdownActive: '🚨 LOCKDOWN! Gerbang Depan disegel! Picu Panel Listrik atau Organ Remix untuk membuka jalur kabur!',
    toastLockdownCleared: '🔓 DISTRAKSI SUKSES! Segel Gerbang terbuka — kabur lewat Gapura Janur atau Celah Taman!',
    toastAct1Done: '✅ Berhasil masuk tenda! Babak 2 dimulai: Cicipi Prasmanan & susup ke Dapur!',
    toastCheckpointLoaded: (act) => `🔄 Melanjutkan dari Checkpoint Babak ${act}! Tetap santai, Budi!`,
    mcPrefix: '📢 MC RESEPSI',
    mcPhotoTitle: 'Sesi Foto Bareng di Pelaminan!',
    mcPhotoBody: 'Para tamu merapat ke Pelaminan! Bonus Emote 2x lipat dekat Pelaminan!',
    mcSpotlightTitle: 'Lampu Sorot Tamu Beruntung!',
    mcSpotlightBody: 'Lampu sorot emas menyapu Aula Utama! Jika tersorot, tekan Emote [1-4] dalam 3 detik!',
    mcBuffetTitle: 'Cek Katering Keliling!',
    mcBuffetBody: 'Kepala WO sedang inspeksi cepat area Prasmanan! Sembunyi atau akting makan!',
    spotlightPrompt: '🌟 KENA LAMPU SOROT! TEKAN EMOTE [1-4]!',
    spotlightWin: '👏 PLAY IT COOL! Tepuk tangan meriah! (-10% Curiga)',
    spotlightFail: '😬 KAKU DEPAN LAMPU SOROT! (+20% Curiga!)',
    guestbookTitle: '✍️ Meja Buku Tamu & Amplop',
    guestbookSub: 'Pilih nama samaran paling meyakinkan untuk Penerima Tamu!',
    guestbookChoices: [
      {
        label: 'Haji Budi (Rekan Bisnis Papa)',
        sub: 'Bluff elit + masukkan Amplop Kosong',
        outcome: 'smooth',
        reply: 'Wah silakan masuk Pak Haji, salam untuk Bapak ya!',
      },
      {
        label: 'Asep Katering (Sepupu Jauh Garut)',
        sub: 'Alibi kocak (sedikit berisiko)',
        outcome: 'risky',
        reply: 'Ooh dari Garut ya Mas? Kok amplopnya agak tipis nih...',
      },
      {
        label: 'Tamu Nyasar Numpang WC',
        sub: 'Jujur tapi bikin curiga (+22%)',
        outcome: 'blunder',
        reply: 'Hah?! Numpang WC kok pakai Batik rapi banget?!',
      },
    ],
    btnRetryCheckpoint: (act) => `🔄 Ulang Babak ${act} (Checkpoint)`,
    btnFullRestart: '⏮️ Ulang dari Awal',
    endViralBadge: 'TRUE ENDING (VIRAL) • GRADE S+',
    endViralTitle: 'Ikhlasin Mantan (Legenda Viral!)',
    endViralBody:
      'Sambil menenteng Zuppa Soup Emas, Budi menyalami Sultan Kevin, menyanyikan sebait lagu dangdut galau untuk Rina, lalu melenggang keluar disambut tepuk tangan satu gedung!',
    lambeHandle: '@LambeKondangan.ID • Baru saja',
    lambeCaption: 'VIRAL!! Pria kemeja Batik cokelat terciduk WO & teman kampusnya nyusup kondangan demi Zuppa Soup & Tupperware!! 😭🍲',
    lambeComments: [
      '@netizen_julid: "Wkwk tanggal tua emang kejam bang 💀"',
      '@dika_kampus: "GUE UDAH BILANG ITU SI BUDI!! 😂"',
      '@emak_budi: "Tupperware emak jangan sampai ketinggalan nak!!"',
    ],
    endingsGalleryTitle: '🎬 Galeri 4 Ending',
    endingsGallerySub: 'Temukan keempat akhir cerita Misi Kondangan!',
    endingsBadge: (count) => `🎬 Endings: ${count}/4`,
    endingCards: [
      {
        id: 'normal',
        icon: '🎉',
        title: 'Ending 1: Pejuang Tanggal Tua',
        desc: 'Lolos mulus keluar tenda setelah mengacaukan Lockdown Babak 4!',
        hint: 'Selesaikan semua 4 Babak dan kabur lewat Gapura Janur atau Celah Taman.',
      },
      {
        id: 'secret',
        icon: '👑',
        title: 'Ending 2: Ketua Panitia Dadakan',
        desc: 'Terlalu meyakinkan pakai Name Tag Panitia sampai disuruh bayar katering!',
        hint: 'Kabur memakai Name Tag Panitia dengan Kecurigaan akhir di bawah 20%.',
      },
      {
        id: 'true_viral',
        icon: '🎤',
        title: 'Ending 3: Ikhlasin Mantan (Viral)',
        desc: 'Salaman bareng Sultan Kevin & nyanyi lagu galau sambil bawa Zuppa Soup Emas!',
        hint: 'Di Babak 3/4 setelah tau Rina adalah mantan Budi, bawa Zuppa Emas ke Pelaminan!',
      },
      {
        id: 'bad_lambe',
        icon: '📱',
        title: 'Ending 4: Masuk Lambe Kondangan',
        desc: 'Terciduk 100% Curiga dan langsung viral di akun gosip se-Indonesia!',
        hint: 'Biarkan kecurigaan mencapai 100% dan ketahuan WO atau Dika.',
      },
    ],
    suspicionTitle: '🕵️ Kecurigaan',
    moodCool: 'Play It Cool',
    moodPanitia: 'Panitia Mode',
    moodSus: 'Curiga!',
    moodPanic: 'PANIK!!',
    zoneDefault: 'Halaman Tenda Kondangan',
    zones: {
      OUTDOOR_PARKIRAN: 'Zone 1: Parkiran & Gerbang Janur',
      ENTRANCE_GATE: 'Zone 1: Gapura Janur & Buku Tamu',
      MAIN_HALL: 'Zone 2: Aula Utama Resepsi',
      BUFFET_WEST: 'Zone 2: Prasmanan Sate & Rendang',
      PELAMINAN_NORTH: 'Zone 2: Panggung Pelaminan',
      ORGAN_STAGE: 'Zone 2: Panggung Organ Tunggal',
      KITCHEN_BACK: 'Zone 3: Dapur Katering & Staf WO',
      WO_LOCKER: 'Zone 3: Ruang Loker Staf WO',
      VIP_ZUPPA_EAST: 'Zone 4: VIP Lounge & Zuppa Emas',
      POS_SATPAM: 'Pos Satpam Kondangan',
    },
    interactDefault: 'Interact',
    interactDropAmplop: 'Isi Buku & Amplop',
    interactEscape: 'Kabur!',
    interactEatHold: 'Tahan Makan',
    interactEating: 'Makan...',
    interactHide: 'Sembunyi',
    interactUnhide: 'Keluar',
    interactFuseBox: 'Sabotase Listrik',
    interactReadClue: 'Baca Petunjuk',
    interactDistractParkir: 'Alihkan Parkir',
    emoteNames: { nod: 'Angguk', phone: 'Telepon', pose: 'Pose', fan: 'Kipas' },
    emoteCooldownToast: (sec) => `Emote masih cooldown (${sec}d)`,
    emoteNodGoodBubble: '😌 Mari Pak/Bu...',
    emoteNodGoodToast: '😌 Angguk Sok Kenal berhasil! (-15% Curiga)',
    emoteNodBadBubble: '🤨 Ngapain ngangguk ke tembok?!',
    emoteNodBadToast: '🤨 Ngapain ngangguk ke tembok?! (+12% Curiga)',
    emotePhoneBubble: '📱 Halo? Iya, lagi kondangan!',
    emotePhoneToast: '📱 Pura-Pura Telepon (5d): Kebal dari Ibu Kepo!',
    emotePoseGoodBubble: '📸 Cekrek! Sakinah Mawaddah!',
    emotePoseGoodToast: '📸 Pose Foto super natural! (-30% Curiga)',
    emotePoseBadKitchen: '📸 Selfie sendirian di dapur?!',
    emotePoseBadAlone: '📸 Pose foto sendiri? Aneh ah!',
    emoteFanBlowerBubble: '🥵 Adem banget depan blower...',
    emoteFanNpcBark: '😄 Gerahan ya Mas?',
    emoteFanBlowerToast: '🥵 Kipas dekat Blower AC! "Gerahan ya Mas?" (-10% & -50% laju)',
    emoteFanPlainBubble: '🥵 Huh, agak gerah ya...',
    emoteFanPlainToast: '🥵 Kipas-Kipas aktif! Laju curiga -50% selama 4d.',
    buffWoAlert: '🚨 WO SIAGA (-15% Spd)',
    buffTag: '🪪 Tag Panitia',
    buffEating: '🍽️ Makan (-8%/d)',
    buffPlate: '🍽️ Piring',
    buffSirup: '🍧 Sirup Shield',
    buffFakeCall: '📱 Fake Call',
    buffFan: '🥵 Kipas -50%',
    buffHidden: '🫣 Ngumpet (-18%/d)',
    buffBlackout: '⚡ MATI LAMPU!',
    toastStart: 'Misi dimulai! Isi Buku Tamu atau nyelinap lewat Celah Taman Samping!',
    toastNewRun: 'Misi baru dimulai! Play it cool, Budi!',
    toastSate: '🍢 Sate Ayam dicicipi! Tahan [E]/Interact untuk makan santai (-8%/d).',
    toastRendang: '🍛 Rendang dicicipi! Tahan [E]/Interact untuk akting makan santai.',
    toastPlateRefill: '🍽️ Piring Prasmanan diisi ulang (8d akting makan)!',
    toastSirup: '🍧 Gelas Es Sirup aktif (12d): Deteksi WO melambat 50% saat jalan santai!',
    toastZuppa: '⚠️ Zuppa Soup Emas diambil! Gerak -15% & SEMUA WO SIAGA TINGGI!',
    toastKresek: '🥡 Tupperware Emak diamankan! Penuh rendang & kue kering!',
    toastNameTag: '🪪 Name Tag Panitia terpasang! Masuk VIP tanpa penalti 3x WO!',
    toastAmplopOk: '✉️ Buku Tamu diisi "Budi Santoso" & Amplop masuk! Kecurigaan 0%!',
    toastAmplopFail: '😱 "Loh kok enteng banget amplopnya?!" (+25% Curiga!)',
    toastEscapeLocked: '🔒 Selesaikan 4 misi dulu sebelum kabur lewat Gapura Janur Kuning!',
    toastSecondChance: '🎬 Second Chance aktif! Kecurigaan turun ke 35%, lanjutkan misi!',
    toastHideSafe: '🫣 Budi ngumpet rapi! Kecurigaan turun cepat. Tekan [E]/Interact untuk keluar.',
    toastHideCaught: '🚨 WO melihatmu masuk tempat sembunyi! (+15% Curiga!)',
    toastBlackoutStart: '⚡ MATI LAMPU 10 DETIK! Semua WO panik & jarak pandang mengecil!',
    toastBlackoutEnd: '💡 Listrik menyala kembali! Hati-hati patroli WO!',
    toastFuseCooldown: (sec) => `⚡ Panel listrik masih cooldown (${sec}d)`,
    toastParkirDistracted: '🛵 Kang Parkir terkecoh lari ke parkiran motor Timur!',
    toastGateUnsigned: '📋 Penerima Tamu curiga kamu lewat tanpa isi Buku Tamu! (+12% Curiga)',
    toastCluePrewed: '📸 Petunjuk Foto Pre-Wed: "Rina & Kevin — Keluarga Besar Sultan!" (-10% Curiga)',
    toastClueVip: '💌 Undangan VIP Rahasia: "Rina & Sultan Kevin — Meja VIP Timur!" (-15% Curiga)',
    toastClueWelcome: '🪧 Papan Selamat Datang: "Resepsi Pernikahan Mewah — Tanpa Undangan Dilarang Masuk!"',
    bubbleSate: '🍢 Mantap satenya!',
    bubbleRendang: '🍛 Rendangnya empuk!',
    bubbleSirup: '🍧 Segernya Es Sirup!',
    bubbleZuppa: '🍲 ZUPPA VIP AMAN!!',
    bubbleKresek: '🛍️ Oleh-oleh aman!',
    bubbleNameTag: '🪪 Halo, saya Panitia!',
    bubbleAmplopOk: '✉️ Silakan masuk Mas!',
    bubbleAmplopFail: '😳 Kok enteng banget amplopnya?!',
    bubbleIbuRush: '❗ Eh Mas, tunggu!',
    bubbleIbuPhoneSkip: '😤 Oh lagi nelpon...',
    bubbleWhistle: '📣 PRIIIT!! BERHENTI!!',
    bubbleSecondChance: '😅 Fiuh, hampir aja!',
    bubbleWin: '🎉 Berhasil Kabur!!',
    bubbleSecret: '👑 Ketua Panitia?!',
    bubbleBlackout: '⚡ WADUH MATI LAMPU?!',
    bubbleHideCaught: '🚨 WOI! NGAPAIN NGUMPET?!',
    bubbleParkirIdle: '🛵 Terus... kiri dikit... STOP!',
    bubbleParkirDistract: '🏃 Eh motor siapa tuh mau keluar?!',
    bubbleGateCheck: '📋 Eh Mas, isi Buku Tamu dulu!',
    qteSpeakerName: 'Ibu Kepo Nanya!',
    qteSpeakerSub: 'Jawab cepat & santai sebelum curiga!',
    qteTimeoutReply: 'Kok diem aja ditanyain Tante?! Mencurigakan!',
    qteToastSmooth: '😎 Bluff Mulus (-15% Curiga)!',
    qteToastNeutral: '🙂 Aman (0% Curiga).',
    qteToastTimeout: '⏰ Kelamaan jawab! (+25% Curiga!)',
    qteToastBlunder: '😱 Salah ngomong! (+25% Curiga!)',
    qteQuestions: [
      {
        prompt: 'Eh, ini anaknya Pak RT yang dulu kecilnya botak ya?',
        choices: [
          {
            text: 'Hehe iya Bu, sekarang rambutnya udah numbuh, salam buat Bapak ya!',
            suspicionDelta: -15,
            ibuReply: 'Ohhh iyaa ganteng sekarang! Salam balik ya Nak!',
            outcome: 'smooth',
          },
          {
            text: 'Bukan Bu, saya keponakan jauh dari pihak besan.',
            suspicionDelta: 0,
            ibuReply: 'Ooh gitu, mirip banget soalnya...',
            outcome: 'neutral',
          },
          {
            text: 'Hah?! Pak RT siapa?! Saya cuma numpang ke toilet!',
            suspicionDelta: 25,
            ibuReply: 'Loh kok gugup?! Nyusup makan gratis ya kamu?!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Mas dari keluarga mempelai pria atau wanita nih?',
        choices: [
          {
            text: 'Temen sekantor mempelai pria Bu, satu divisi dari dulu!',
            suspicionDelta: -15,
            ibuReply: 'Wah mantap, pasti akrab banget ya Mas!',
            outcome: 'smooth',
          },
          {
            text: 'Saya kenal dua-duanya lewat grup pengajian Bu.',
            suspicionDelta: 0,
            ibuReply: 'Hmm iya deh, lanjut makan Mas.',
            outcome: 'neutral',
          },
          {
            text: 'Mempelai yang... pokoknya yang pakai baju pengantin itu Bu!',
            suspicionDelta: 25,
            ibuReply: 'Halah nggak kenal pengantinnya kan?! WO!!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Loh, kok datang sendirian? Kapan nyusul nikah, Mas?',
        choices: [
          {
            text: 'Doain aja Bu, ini lagi survey katering buat tahun depan hehe!',
            suspicionDelta: -15,
            ibuReply: 'Aamiin! Cerdas banget nih anak, cocok jadi mantu!',
            outcome: 'smooth',
          },
          {
            text: 'Lagi nabung dulu Bu, pelan-pelan aja.',
            suspicionDelta: 0,
            ibuReply: 'Iya sih, biaya gedung mahal sekarang...',
            outcome: 'neutral',
          },
          {
            text: 'Urusan Tante apa?! Saya ke sini cuma mau Zuppa Soup!',
            suspicionDelta: 25,
            ibuReply: 'Waduh ketahuan! Mau borong Zuppa doang ternyata!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Kerja di mana sekarang Mas? Gajinya udah dua digit belum?',
        choices: [
          {
            text: 'Alhamdulillah di startup teknologi Bu, kerja remote santai.',
            suspicionDelta: -15,
            ibuReply: 'Wih keren! Nanti kenalin ke anak Tante ya!',
            outcome: 'smooth',
          },
          {
            text: 'Masih di perusahaan swasta daerah pusat Bu.',
            suspicionDelta: 0,
            ibuReply: 'Ooh iya, yang penting halal ya Mas.',
            outcome: 'neutral',
          },
          {
            text: 'Profesi saya spesialis konsultan prasmanan keliling Bu!',
            suspicionDelta: 25,
            ibuReply: 'Hah?! Tukang nyusup kondangan dong itu?!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Kok dari tadi mondar-mandir terus, lagi nyari siapa sih Mas?',
        choices: [
          {
            text: 'Lagi nyari Pak Hendra Bu, katanya tadi udah di dekat pelaminan.',
            suspicionDelta: -15,
            ibuReply: 'Oh Pak Hendra! Coba cek dekat panggung deh Mas!',
            outcome: 'smooth',
          },
          {
            text: 'Cuma lihat-lihat dekorasinya bagus banget Bu.',
            suspicionDelta: 0,
            ibuReply: 'Emang bagus sih, mahal ini dekornya.',
            outcome: 'neutral',
          },
          {
            text: 'Lagi nyari jalur kabur paling cepet dari satpam WO!',
            suspicionDelta: 25,
            ibuReply: 'ASTAGA! Tolong Mas WO, ada penyusup nih!!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Eh, kok bawa-bawa piring & lirik-lirik dapur, mau bungkus ya?',
        choices: [
          {
            text: 'Nggak kok Bu, ini mau ngambilin buat nenek saya yang duduk di depan!',
            suspicionDelta: -15,
            ibuReply: 'MasyaAllah berbakti banget! Ambil yang banyak Mas!',
            outcome: 'smooth',
          },
          {
            text: 'Cuma mau cek menu sebelah masih hangat atau nggak Bu.',
            suspicionDelta: 0,
            ibuReply: 'Ooh, rendangnya enak tuh Mas.',
            outcome: 'neutral',
          },
          {
            text: 'Iya Bu, stok makan buat seminggu anak kosan nih!',
            suspicionDelta: 25,
            ibuReply: 'Ketahuan kan?! Kok nggak modal banget sih!!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Kamu temen kuliahnya mempelai ya? Dulu jurusan apa?',
        choices: [
          {
            text: 'Iya Bu, satu angkatan pas KKN dulu! Orangnya baik banget.',
            suspicionDelta: -15,
            ibuReply: 'Ohhh temen KKN! Pantesan langsung akrab ya!',
            outcome: 'smooth',
          },
          {
            text: 'Beda fakultas sih Bu, kenal dari UKM kampus.',
            suspicionDelta: 0,
            ibuReply: 'Ooh anak organisasi ya, oke deh.',
            outcome: 'neutral',
          },
          {
            text: 'Jurusan... S1 Teknik Zuppa Soup dan Sate Ayam Bu!',
            suspicionDelta: 25,
            ibuReply: 'Ngawur banget jawabannya! Pasti bukan tamu undangan!',
            outcome: 'blunder',
          },
        ],
      },
    ],
    endWinBadge: (grade) => `MISI SUKSES • GRADE ${grade}`,
    endWinTitle: 'Kenyang & Lolos Mulus!',
    endWinBody:
      'Budi berhasil mencicipi prasmanan, mengamankan Zuppa VIP, dan membawa pulang kresek tanpa ketahuan WO!',
    endSecretBadge: 'SECRET ENDING • GRADE S',
    endSecretTitle: 'Ketua Panitia Dadakan!',
    endSecretBody:
      'Saking meyakinkannya kamu membaur, keluarga pengantin mengira kamu Ketua Panitia Inti dan menyuruhmu bayar sisa katering!',
    endLoseBadge: 'PRIIIT! WALK OF SHAME',
    endLoseTitle: 'Ketahuan Nyusup!',
    endLoseBody:
      'Staff WO langsung meniup peluit dan menggiring Budi keluar dari tenda sambil diliatin satu RT!',
    statTime: 'Waktu',
    statSuspicion: 'Curiga Akhir',
    statDisguise: 'Disguise',
    statGrade: 'Grade',
    disguiseYes: 'Panitia ✓',
    disguiseNo: 'Tamu Biasa',
    btnReplayWin: '🎉 Main Lagi',
    btnReplayLose: '🔄 Coba Lagi',
    btnSecondChance: '🎬 Second Chance (Rewarded Ad)',
    btnBackMenu: '🏠 Menu Utama',
    comicCalm: (d) => `${d}% Santai!`,
    comicCuriga: (d) => `+${d}% Curiga!`,
    comicJackpot: '✨ JACKPOT!',
  },
  en: {
    brandTitle: 'PLAY IT COOL',
    brandSubtitle: 'Wedding Crasher',
    menuTagline: 'Sneak in, feast like royalty, act natural, and dodge the WO guards & nosy Aunties!',
    playNow: '▶ Play Now',
    comingSoon: 'Coming Soon',
    howToPlayBtn: '? How to Play',
    showcaseBtn: 'Showcase',
    menuBtn: 'Menu',
    soundOn: '🔊 Sound',
    soundOff: '🔇 Muted',
    qualityHigh: '✨ High',
    qualityLow: '🥔 Low Spec',
    bestTimeLabel: 'Best Time',
    bestRankLabel: 'Best Rank',
    secretLabel: 'Secret Ending',
    secretUnlocked: '👑 Unlocked!',
    secretLocked: '🔒 Locked',
    map1Title: 'Mode 1: Misi Kondangan',
    map1Desc: 'Taste Satay & Rendang, heist the VIP Zuppa Soup, grab takeaway loot, and escape through the Janur Arch!',
    map2Title: 'Mode 2: Budget Dorm Heist',
    map2Desc: 'Dodge the strict landlady at month-end while smuggling a rice cooker and instant noodles.',
    map3Title: 'Mode 3: VIP Bank Gala',
    map3Desc: 'Mingle with billionaires in a borrowed tuxedo without alerting elite security.',
    htpTitle: 'How to Play: Wedding Crasher',
    htpSub: '3 Golden Rules to Crash Like a Pro!',
    htpCards: [
      {
        icon: '🍲',
        title: '1. Complete 4 Objectives',
        body: 'Taste Satay & Rendang at West Buffet, steal VIP Zuppa Soup East, grab Takeaway Bag in Kitchen, then escape via Janur Arch!',
      },
      {
        icon: '🍽️',
        title: '2. Camouflage & Emotes',
        body: 'Hold [E]/Interact with a Plate to eat calmly (-8%/s). Use Emotes 1-4 & find the hidden Committee Badge in Kitchen!',
      },
      {
        icon: '🕶️',
        title: '3. Dodge WO & Nosy Aunties',
        body: 'Stay out of WO vision cones! If a Nosy Aunty rushes you, pop Fake Call [2] or nail the 5-second comedy QTE!',
      },
    ],
    htpStartBtn: "Let's Crash It! 🎉",
    missionHeader: 'Wedding Mission',
    pocketAmplop: '✉️ Envelope',
    pocketPanitia: '🪪 Staff Tag',
    pocketEmpty: 'Empty Pocket',
    objInfiltrate: 'Enter the Venue (Guestbook / Side Garden Gap)',
    objNameTag: 'Steal Committee Name Tag in WO Locker',
    objSate: 'Taste Chicken Satay',
    objRendang: 'Taste Beef Rendang',
    objZuppa: 'Scoop Golden Zuppa Soup (VIP)',
    objKresek: "Pack Mom's Tupperware (Hold E)",
    objDistraction: 'Trigger Big Distraction (Fuse Box / Organ Remix)',
    objEscape: 'Escape via Janur Gate / Side Garden Exit',
    actTitles: {
      1: {
        badge: 'ACT 1 • INFILTRATION',
        title: 'Crash the Gate',
        mono: '"Deep breath, Budi... bluff the Guestbook with a fake name or sneak through the Side Garden Gap!"',
      },
      2: {
        badge: 'ACT 2 • EMPTY STOMACH',
        title: 'Buffet & Kitchen Disguise',
        mono: '"We’re in! Grab Satay & Rendang first, then raid the West Kitchen for the Staff Badge & Mom’s Tupperware!"',
      },
      3: {
        badge: 'ACT 3 • PLOT TWIST!',
        title: 'The Ex-Girlfriend & Golden Zuppa',
        mono: '"WAIT... RINA?! My EX is marrying Sultan Kevin?! And nosy college buddy Dika is here! Grab the Golden Zuppa!"',
      },
      4: {
        badge: 'ACT 4 • LOCKDOWN!',
        title: 'Catering Lockdown! Escape!',
        mono: '"Front gate is sealed! Sabotage the Kitchen Fuse Box or blast Koplo Remix at the Organ Stage to break out!"',
      },
    },
    twistTitle: '😱 PLOT TWIST! RINA & SULTAN KEVIN!',
    twistBody: "The bride is RINA — BUDI'S EX-GIRLFRIEND! Watch out: Dika (Nosy College Buddy) just spawned and knows your face!",
    twistMono: '"No way... my ex married a billionaire... AND Dika is roaming the hall!"',
    bubbleDikaSpot: '😱 HEY BUDI?! YOU WEREN’T INVITED, RIGHT?!',
    bubbleDikaDisguise: '🤔 Wait... looks like Budi, but Staff badge?',
    bubbleOrganRemix: '🔊 TURBO KOPLO REMIX BLASTING!!',
    bubbleWoRemix: '🎵 WHO HIJACKED THE SOUND SYSTEM?!',
    bubbleWoFixFuse: '🔦 POWER OUT! CHECK KITCHEN BREAKER!',
    bubbleGalauSong: '🎤 Goodbye my love... Rina... cheers! 🍲✨',
    interactOrganRemix: 'Blast Organ Remix!',
    interactSingGalau: '🎤 Salute & Sing Breakup Song!',
    holdPackLabel: "🥡 Packing Mom's Tupperware... (Hold)",
    holdScoopLabel: '🍲 Scooping Golden Zuppa Soup... (Hold)',
    toastOrganRemix: '🔊 TURBO KOPLO REMIX BLASTS! All WO rush the Organ Stage & the Lockdown Gate opens!',
    toastLockdownActive: '🚨 LOCKDOWN! Front Gate sealed! Sabotage the Fuse Box or Organ Stage to unlock escape!',
    toastLockdownCleared: '🔓 BIG DISTRACTION WORKED! Lockdown lifted — escape via Janur Gate or Side Garden Exit!',
    toastAct1Done: '✅ Inside the tent! Act 2 started: Feast at the Buffet & infiltrate the Kitchen!',
    toastCheckpointLoaded: (act) => `🔄 Resuming from Act ${act} Checkpoint! Play it cool, Budi!`,
    mcPrefix: '📢 WEDDING MC',
    mcPhotoTitle: 'Group Photo Session at Bridal Stage!',
    mcPhotoBody: 'Guests gather at the Pelaminan! Emotes give 2x bluff bonus near the Bridal Stage!',
    mcSpotlightTitle: 'Lucky Guest Golden Spotlight!',
    mcSpotlightBody: 'A golden spotlight sweeps the Main Hall! If it hits you, pop ANY Emote [1-4] within 3 seconds!',
    mcBuffetTitle: 'Head WO Buffet Inspection!',
    mcBuffetBody: 'WO Security is sweeping the Buffet area fast! Duck into cover or pretend to eat!',
    spotlightPrompt: '🌟 SPOTLIGHT ON YOU! HIT EMOTE [1-4]!',
    spotlightWin: '👏 PLAYED IT COOL! Crowd cheers! (-10% Sus)',
    spotlightFail: '😬 FROZE IN THE SPOTLIGHT! (+20% Sus!)',
    guestbookTitle: '✍️ Guestbook & Envelope Desk',
    guestbookSub: 'Pick the smoothest fake identity for the Receptionist!',
    guestbookChoices: [
      {
        label: 'Haji Budi (Dad’s Business Partner)',
        sub: 'Classy bluff + drop Empty Envelope',
        outcome: 'smooth',
        reply: 'Right this way Sir! Please send our regards to your father!',
      },
      {
        label: 'Asep Catering (Distant Cousin)',
        sub: 'Funny alibi (slightly risky)',
        outcome: 'risky',
        reply: 'Oh from out of town? Hmm, this envelope feels awfully light...',
      },
      {
        label: 'Lost Stranger Looking for Restroom',
        sub: 'Brutally honest (+22% Suspicion)',
        outcome: 'blunder',
        reply: 'Wait—looking for a restroom in full wedding Batik?!',
      },
    ],
    btnRetryCheckpoint: (act) => `🔄 Retry Act ${act} (Checkpoint)`,
    btnFullRestart: '⏮️ Full Restart',
    endViralBadge: 'TRUE ENDING (VIRAL) • GRADE S+',
    endViralTitle: 'Bless the Ex (Viral Legend!)',
    endViralBody:
      'Holding the Golden Zuppa Soup, Budi salutes Sultan Kevin, belts out a heartfelt breakup dangdut line to Rina, and struts out to thunderous applause as an internet legend!',
    lambeHandle: '@WeddingGossip.ID • Just now',
    lambeCaption: 'VIRAL!! Man in brown Batik caught red-handed by WO security crashing a billionaire wedding for Zuppa Soup & Tupperware!! 😭🍲',
    lambeComments: [
      '@broke_student: "Month-end hunger hits different bro 💀"',
      '@dika_college: "I TOLD Y’ALL THAT WAS BUDI!! 😂"',
      '@budis_mom: "Don’t you dare lose my Tupperware son!!"',
    ],
    endingsGalleryTitle: '🎬 4-Ending Gallery',
    endingsGallerySub: 'Discover all 4 hilarious endings of Misi Kondangan!',
    endingsBadge: (count) => `🎬 Endings: ${count}/4`,
    endingCards: [
      {
        id: 'normal',
        icon: '🎉',
        title: 'Ending 1: Month-End Survivor',
        desc: 'Escaped cleanly with all loot after breaking the Act 4 Lockdown!',
        hint: 'Complete all 4 Acts and escape through the Janur Gate or Side Garden Exit.',
      },
      {
        id: 'secret',
        icon: '👑',
        title: 'Ending 2: Accidental Committee Chair',
        desc: 'Blended in so hard with the Staff Badge they handed you the catering invoice!',
        hint: 'Escape wearing the Committee Name Tag with final Suspicion under 20%.',
      },
      {
        id: 'true_viral',
        icon: '🎤',
        title: 'Ending 3: Bless the Ex (Viral)',
        desc: 'Saluted Sultan Kevin & sang a breakup ballad while holding the Golden Zuppa!',
        hint: 'In Act 3/4 after the Rina twist, walk up to the Pelaminan holding Golden Zuppa Soup!',
      },
      {
        id: 'bad_lambe',
        icon: '📱',
        title: 'Ending 4: Trending on Wedding Gossip',
        desc: 'Caught at 100% Suspicion and immortalized on viral gossip social media!',
        hint: 'Get busted at 100% Suspicion by WO Security or Dika.',
      },
    ],
    suspicionTitle: '🕵️ Suspicion',
    moodCool: 'Playing It Cool',
    moodPanitia: 'Staff Disguise',
    moodSus: 'Suspicious!',
    moodPanic: 'PANIC!!',
    zoneDefault: 'Wedding Courtyard',
    zones: {
      OUTDOOR_PARKIRAN: 'Zone 1: Outdoor Parking & Gate',
      ENTRANCE_GATE: 'Zone 1: Janur Gate & Guestbook',
      MAIN_HALL: 'Zone 2: Main Reception Hall',
      BUFFET_WEST: 'Zone 2: Satay & Rendang Buffet',
      PELAMINAN_NORTH: 'Zone 2: Bridal Stage',
      ORGAN_STAGE: 'Zone 2: Organ Tunggal Stage',
      KITCHEN_BACK: 'Zone 3: Catering Kitchen & Backstage',
      WO_LOCKER: 'Zone 3: WO Staff Locker Corner',
      VIP_ZUPPA_EAST: 'Zone 4: VIP Lounge & Golden Zuppa',
      POS_SATPAM: 'Wedding Security Holding Cell',
    },
    interactDefault: 'Interact',
    interactDropAmplop: 'Sign & Drop Env',
    interactEscape: 'Escape!',
    interactEatHold: 'Hold to Eat',
    interactEating: 'Eating...',
    interactHide: 'Hide',
    interactUnhide: 'Exit Hide',
    interactFuseBox: 'Sabotage Fuse',
    interactReadClue: 'Read Clue',
    interactDistractParkir: 'Distract Valet',
    emoteNames: { nod: 'Nod', phone: 'Call', pose: 'Selfie', fan: 'Fan' },
    emoteCooldownToast: (sec) => `Emote on cooldown (${sec}s)`,
    emoteNodGoodBubble: '😌 Good evening, Sir/Ma’am...',
    emoteNodGoodToast: '😌 Smooth Polite Nod! (-15% Suspicion)',
    emoteNodBadBubble: '🤨 Why am I nodding at a wall?!',
    emoteNodBadToast: '🤨 Nodding at an empty wall?! (+12% Suspicion)',
    emotePhoneBubble: '📱 Hello? Yes, I’m at the wedding!',
    emotePhoneToast: '📱 Fake Call active (5s): Immune to Nosy Aunties!',
    emotePoseGoodBubble: '📸 Cheese! Congrats to the couple!',
    emotePoseGoodToast: '📸 Super natural wedding selfie! (-30% Suspicion)',
    emotePoseBadKitchen: '📸 Taking a selfie alone in the kitchen?!',
    emotePoseBadAlone: '📸 Posing all alone?! Weird!',
    emoteFanBlowerBubble: '🥵 Ah, nice cool AC breeze...',
    emoteFanNpcBark: '😄 Pretty warm today, huh?',
    emoteFanBlowerToast: '🥵 Fanned near AC Blower! (-10% & -50% gain for 4s)',
    emoteFanPlainBubble: '🥵 Whew, quite warm in here...',
    emoteFanPlainToast: '🥵 Cool Down active! Suspicion gain -50% for 4s.',
    buffWoAlert: '🚨 WO HIGH ALERT (-15% Spd)',
    buffTag: '🪪 Staff Badge',
    buffEating: '🍽️ Eating (-8%/s)',
    buffPlate: '🍽️ Food Plate',
    buffSirup: '🍧 Syrup Shield',
    buffFakeCall: '📱 Fake Call',
    buffFan: '🥵 Fan -50%',
    buffHidden: '🫣 Hidden (-18%/s)',
    buffBlackout: '⚡ BLACKOUT!',
    toastStart: 'Mission started! Sign the Guestbook with your empty envelope or sneak through the Side Garden Gap!',
    toastNewRun: 'Fresh run started! Play it cool, Budi!',
    toastSate: '🍢 Chicken Satay tasted! Hold [E]/Interact to eat calmly (-8%/s).',
    toastRendang: '🍛 Beef Rendang tasted! Hold [E]/Interact to blend in while eating.',
    toastPlateRefill: '🍽️ Buffet plate refilled (8s eating camouflage)!',
    toastSirup: '🍧 Iced Syrup active (12s): WO detection slowed 50% while walking!',
    toastZuppa: '⚠️ Golden Zuppa Soup secured! Speed -15% & ALL WO ON HIGH ALERT!',
    toastKresek: "🥡 Mom's Tupperware secured! Packed to the brim with rendang!",
    toastNameTag: '🪪 Committee Name Tag equipped! Enter VIP without 3x WO aggro!',
    toastAmplopOk: '✉️ Signed fake name & dropped empty envelope! Suspicion reset to 0%!',
    toastAmplopFail: '😱 "Why is this envelope weightless?!" (+25% Suspicion!)',
    toastEscapeLocked: '🔒 Complete all 4 tasks before escaping through the Janur Arch!',
    toastSecondChance: '🎬 Second Chance active! Suspicion dropped to 35%, keep going!',
    toastHideSafe: '🫣 Budi slipped into cover! Suspicion dropping fast. Press [E]/Interact to exit.',
    toastHideCaught: '🚨 A WO Guard saw you enter that hiding spot! (+15% Suspicion!)',
    toastBlackoutStart: '⚡ 10-SECOND BLACKOUT! WO vision slashed and guards are scrambling!',
    toastBlackoutEnd: '💡 Power restored! Watch out for WO patrols!',
    toastFuseCooldown: (sec) => `⚡ Fuse box on cooldown (${sec}s)`,
    toastParkirDistracted: '🛵 Kang Parkir sprinted off to check the East motorbikes!',
    toastGateUnsigned: '📋 Receptionist noticed you skipped the Guestbook! (+12% Suspicion)',
    toastCluePrewed: '📸 Pre-Wed Photo Clue: "Rina & Kevin — Grand Sultan Reception!" (-10% Suspicion)',
    toastClueVip: '💌 Secret VIP Invite: "VIP Invitation: Rina & Sultan Kevin!" (-15% Suspicion)',
    toastClueWelcome: '🪧 Welcome Sign: "Grand Luxury Wedding — No Invitation, No Entry!"',
    bubbleSate: '🍢 Delicious Satay!',
    bubbleRendang: '🍛 Tender Rendang!',
    bubbleSirup: '🍧 Refreshing Syrup!',
    bubbleZuppa: '🍲 VIP ZUPPA SECURED!!',
    bubbleKresek: '🛍️ Free takeaway!',
    bubbleNameTag: '🪪 Hello, I’m Event Staff!',
    bubbleAmplopOk: '✉️ Welcome in, Sir!',
    bubbleAmplopFail: '😳 Why is this envelope so light?!',
    bubbleIbuRush: '❗ Hey young man, wait!',
    bubbleIbuPhoneSkip: '😤 Oh, he’s on a call...',
    bubbleWhistle: '📣 TWEEET!! STOP RIGHT THERE!!',
    bubbleSecondChance: '😅 Phew, close call!',
    bubbleWin: '🎉 Escaped Clean!!',
    bubbleSecret: '👑 Head of Committee?!',
    bubbleBlackout: '⚡ WHOA! POWER OUT?!',
    bubbleHideCaught: '🚨 HEY! I SAW YOU HIDE!',
    bubbleParkirIdle: '🛵 Keep going... left... STOP!',
    bubbleParkirDistract: '🏃 Wait, whose bike is backing out?!',
    bubbleGateCheck: '📋 Excuse me, please sign the guestbook!',
    qteSpeakerName: 'Nosy Aunty Interrogation!',
    qteSpeakerSub: 'Pick the smoothest bluff before time runs out!',
    qteTimeoutReply: 'Why are you freezing up?! Very suspicious!',
    qteToastSmooth: '😎 Smooth Bluff (-15% Suspicion)!',
    qteToastNeutral: '🙂 Safe answer (0% Suspicion).',
    qteToastTimeout: '⏰ Out of time! (+25% Suspicion!)',
    qteToastBlunder: '😱 Panic blunder! (+25% Suspicion!)',
    qteQuestions: [
      {
        prompt: "Wait, aren't you the neighborhood chief's son who used to be chubby?",
        choices: [
          {
            text: "Haha yes Aunty! Grew up a bit—I'll send Dad your regards!",
            suspicionDelta: -15,
            ibuReply: 'Aww look how handsome you grew up! Say hi to your Dad!',
            outcome: 'smooth',
          },
          {
            text: "Not quite Aunty, I'm a distant cousin from the in-laws' side.",
            suspicionDelta: 0,
            ibuReply: 'Oh I see, you look so similar though...',
            outcome: 'neutral',
          },
          {
            text: 'Huh?! What chief?! I just came in to use the restroom!',
            suspicionDelta: 25,
            ibuReply: 'Why are you sweating?! Are you crashing for free food?!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: "Are you from the bride's side or the groom's side, dear?",
        choices: [
          {
            text: "Groom's office teammate, Aunty—same division for years!",
            suspicionDelta: -15,
            ibuReply: 'Oh wonderful, you two must be super close!',
            outcome: 'smooth',
          },
          {
            text: 'I know both families from the community group, Aunty.',
            suspicionDelta: 0,
            ibuReply: 'Fair enough, go enjoy the buffet dear.',
            outcome: 'neutral',
          },
          {
            text: 'Uh... the one wearing the fancy wedding outfit on stage!',
            suspicionDelta: 25,
            ibuReply: "You don't even know their names?! SECURITY!!",
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Why did you come alone? When are YOU getting married?!',
        choices: [
          {
            text: 'Pray for me Aunty—actually scouting catering for next year haha!',
            suspicionDelta: -15,
            ibuReply: 'Amen! So smart—you would make a great son-in-law!',
            outcome: 'smooth',
          },
          {
            text: 'Still saving up step by step, Aunty.',
            suspicionDelta: 0,
            ibuReply: 'True, wedding halls are so pricey nowadays...',
            outcome: 'neutral',
          },
          {
            text: "None of your business! I'm only here for the Zuppa Soup!",
            suspicionDelta: 25,
            ibuReply: 'Aha! Caught red-handed—a shameless soup crasher!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Where do you work now? Making six figures yet?',
        choices: [
          {
            text: 'Grateful to work remote at a tech startup, Aunty!',
            suspicionDelta: -15,
            ibuReply: 'Ooh fancy! Let me introduce you to my daughter later!',
            outcome: 'smooth',
          },
          {
            text: 'At a private company downtown, Aunty.',
            suspicionDelta: 0,
            ibuReply: 'Nice, as long as it pays the bills dear.',
            outcome: 'neutral',
          },
          {
            text: "I'm a full-time freelance wedding buffet quality inspector!",
            suspicionDelta: 25,
            ibuReply: 'What?! So you crash weddings for a living?!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Why have you been pacing around so much? Looking for someone?',
        choices: [
          {
            text: 'Looking for Uncle Hendra—heard he was near the bridal stage!',
            suspicionDelta: -15,
            ibuReply: 'Oh Uncle Hendra! Check right near the floral arch!',
            outcome: 'smooth',
          },
          {
            text: 'Just admiring the gorgeous floral decorations, Aunty.',
            suspicionDelta: 0,
            ibuReply: 'They really spared no expense on the decor.',
            outcome: 'neutral',
          },
          {
            text: 'Scouting the fastest escape route away from WO security!',
            suspicionDelta: 25,
            ibuReply: 'OH MY! Security!! We have a wedding crasher!!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Why are you peeking at the kitchen with that plate? Packing leftovers?',
        choices: [
          {
            text: 'No Aunty, grabbing a fresh plate for my grandma seated up front!',
            suspicionDelta: -15,
            ibuReply: 'Bless your heart! Take plenty for Grandma!',
            outcome: 'smooth',
          },
          {
            text: 'Just checking if the next tray is still warm, Aunty.',
            suspicionDelta: 0,
            ibuReply: 'Oh right, the beef rendang is delicious today.',
            outcome: 'neutral',
          },
          {
            text: "Yep! Need a week's worth of dorm groceries right now!",
            suspicionDelta: 25,
            ibuReply: 'I knew it!! How shameless can you be?!',
            outcome: 'blunder',
          },
        ],
      },
      {
        prompt: 'Were you college friends with the couple? What was your major?',
        choices: [
          {
            text: 'Yes Aunty! Same freshman cohort and community project!',
            suspicionDelta: -15,
            ibuReply: 'Aww college buddies! No wonder you came to celebrate!',
            outcome: 'smooth',
          },
          {
            text: 'Different faculty, we met in a campus club, Aunty.',
            suspicionDelta: 0,
            ibuReply: 'Oh campus clubs, very nice.',
            outcome: 'neutral',
          },
          {
            text: 'Majoring in... Bachelor of Zuppa Soup & Free Satay!',
            suspicionDelta: 25,
            ibuReply: 'Total nonsense! You were never invited!',
            outcome: 'blunder',
          },
        ],
      },
    ],
    endWinBadge: (grade) => `MISSION CLEAR • GRADE ${grade}`,
    endWinTitle: 'Full Belly & Clean Getaway!',
    endWinBody:
      'Budi feasted on the buffet, heisted the VIP Zuppa Soup, and escaped with takeaway loot without blowing his cover!',
    endSecretBadge: 'SECRET ENDING • GRADE S',
    endSecretTitle: 'Accidental Committee Chair!',
    endSecretBody:
      'You blended in so convincingly that the bride’s family thought you were the Head Event Organizer and asked you to pay the remaining catering bill!',
    endLoseBadge: 'TWEEET! WALK OF SHAME',
    endLoseTitle: 'Busted Crasher!',
    endLoseBody:
      'WO Security blew the whistle and escorted Budi out of the tent while the entire neighborhood stared!',
    statTime: 'Time',
    statSuspicion: 'Final Sus',
    statDisguise: 'Disguise',
    statGrade: 'Grade',
    disguiseYes: 'Staff ✓',
    disguiseNo: 'Guest',
    btnReplayWin: '🎉 Play Again',
    btnReplayLose: '🔄 Try Again',
    btnSecondChance: '🎬 Second Chance (Rewarded Ad)',
    btnBackMenu: '🏠 Main Menu',
    comicCalm: (d) => `${d}% Cool!`,
    comicCuriga: (d) => `+${d}% Sus!`,
    comicJackpot: '✨ JACKPOT!',
  },
};

export interface SavedProgress {
  bestTimeSeconds: number | null;
  bestGrade: ScoreGrade | null;
  secretEndingUnlocked: boolean;
  unlockedEndings: EndingId[];
  howToPlaySeen: boolean;
  language: LanguageCode;
  graphicsQuality: GraphicsQuality;
  muted: boolean;
}

const STORAGE_KEY = 'play_it_cool_progress_v1';
const GRADE_ORDER: Record<ScoreGrade, number> = { 'S+': 5, S: 4, A: 3, B: 2, C: 1 };

function loadProgress(): SavedProgress {
  const defaults: SavedProgress = {
    bestTimeSeconds: null,
    bestGrade: null,
    secretEndingUnlocked: false,
    unlockedEndings: [],
    howToPlaySeen: false,
    language: 'id',
    graphicsQuality: 'high',
    muted: false,
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const endings = Array.isArray(parsed.unlockedEndings)
      ? parsed.unlockedEndings.filter(
          (e): e is EndingId =>
            e === 'normal' || e === 'secret' || e === 'true_viral' || e === 'bad_lambe',
        )
      : [];
    if (parsed.secretEndingUnlocked && !endings.includes('secret')) {
      endings.push('secret');
    }
    return {
      ...defaults,
      ...parsed,
      unlockedEndings: endings,
      language: parsed.language === 'en' ? 'en' : 'id',
      graphicsQuality: parsed.graphicsQuality === 'low' ? 'low' : 'high',
    };
  } catch {
    return defaults;
  }
}

function saveProgress(data: SavedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

class LocalizationAndProgressStore {
  private progress: SavedProgress = loadProgress();
  private listeners = new Set<() => void>();

  public getProgress(): SavedProgress {
    return this.progress;
  }

  public getLang(): LanguageCode {
    return this.progress.language;
  }

  public t(): TranslationStrings {
    return TRANSLATIONS[this.progress.language];
  }

  public setLang(lang: LanguageCode): void {
    if (this.progress.language === lang) return;
    this.progress = { ...this.progress, language: lang };
    saveProgress(this.progress);
    this.emit();
  }

  public toggleLang(): LanguageCode {
    const next: LanguageCode = this.progress.language === 'id' ? 'en' : 'id';
    this.setLang(next);
    return next;
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.progress.graphicsQuality;
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    this.progress = { ...this.progress, graphicsQuality: q };
    saveProgress(this.progress);
    this.emit();
  }

  public isMuted(): boolean {
    return this.progress.muted;
  }

  public setMuted(muted: boolean): void {
    this.progress = { ...this.progress, muted };
    saveProgress(this.progress);
    this.emit();
  }

  public markHowToPlaySeen(): void {
    if (this.progress.howToPlaySeen) return;
    this.progress = { ...this.progress, howToPlaySeen: true };
    saveProgress(this.progress);
  }

  public recordEndingUnlocked(endingId: EndingId): void {
    if (this.progress.unlockedEndings.includes(endingId)) return;
    const nextEndings = [...this.progress.unlockedEndings, endingId];
    this.progress = {
      ...this.progress,
      unlockedEndings: nextEndings,
      secretEndingUnlocked: this.progress.secretEndingUnlocked || endingId === 'secret',
    };
    saveProgress(this.progress);
    this.emit();
  }

  public recordVictory(
    elapsedSeconds: number,
    grade: ScoreGrade,
    isSecret: boolean,
    endingId: EndingId = isSecret ? 'secret' : 'normal',
  ): void {
    const prevBestTime = this.progress.bestTimeSeconds;
    const nextBestTime =
      prevBestTime === null ? elapsedSeconds : Math.min(prevBestTime, elapsedSeconds);

    const prevGrade = this.progress.bestGrade;
    const nextBestGrade =
      prevGrade === null || GRADE_ORDER[grade] > GRADE_ORDER[prevGrade] ? grade : prevGrade;

    const nextEndings = this.progress.unlockedEndings.includes(endingId)
      ? this.progress.unlockedEndings
      : [...this.progress.unlockedEndings, endingId];

    this.progress = {
      ...this.progress,
      bestTimeSeconds: nextBestTime,
      bestGrade: nextBestGrade,
      secretEndingUnlocked: this.progress.secretEndingUnlocked || isSecret,
      unlockedEndings: nextEndings,
    };
    saveProgress(this.progress);
    this.emit();
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}

export const i18nStore = new LocalizationAndProgressStore();
