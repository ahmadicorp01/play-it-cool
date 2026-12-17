/**
 * Cohesive Inline Duotone Cartoon SVG Game Icons for Play It Cool: Misi Kondangan
 * Aesthetic: Warm espresso (#3B2314) thick rounded strokes + cream (#FFF8EB),
 * gold (#FFD65A / #F29D18), coral (#FF7A6B), mint (#63E696), and sky (#74CEFF) fills.
 */

const BASE_ATTRS =
  'viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="game-svg-icon"';

export const GameIcons = {
  /** Primary Interact / Hand Grab */
  interact: `<svg ${BASE_ATTRS}>
    <path d="M9.5 11.5V5.5a1.5 1.5 0 0 1 3 0V10" fill="#FFE7C2" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12.5 10V4.8a1.45 1.45 0 0 1 2.9 0V10.5" fill="#FFE7C2" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M15.4 10.5V7a1.4 1.4 0 0 1 2.8 0v6.2c0 3.7-2.6 6.3-6.2 6.3h-1.1c-2.9 0-4.9-1.8-5.7-4.5L3.8 11.8a1.45 1.45 0 0 1 2.5-1.45L8.4 13V6.8a1.4 1.4 0 0 1 2.8 0V11" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  /** Sit / Wedding Chair */
  sit: `<svg ${BASE_ATTRS}>
    <rect x="6" y="3.5" width="12" height="7" rx="2.2" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2"/>
    <path d="M5 13.5h14a1.5 1.5 0 0 1 1.5 1.5v1H3.5v-1A1.5 1.5 0 0 1 5 13.5Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M7 10.5v3M17 10.5v3M6 16v4.5M18 16v4.5" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  /** Disguise / Batik Shirt (Mimic / Ganti Baju) */
  disguise: `<svg ${BASE_ATTRS}>
    <path d="M8.2 4.5 4 7.5 6 11l2.2-1.2V19.5h7.6V9.8L18 11l2-3.5-4.2-3a3.8 3.8 0 0 1-7.6 0Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M9.5 4.8 12 8l2.5-3.2" fill="#FFF8EB" stroke="#3B2314" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="1.1" fill="#3B2314"/>
    <circle cx="12" cy="15.5" r="1.1" fill="#3B2314"/>
  </svg>`,

  /** Noise Lure / Thrown Plate (Lempar Piring) */
  noiseLure: `<svg ${BASE_ATTRS}>
    <ellipse cx="9.5" cy="14" rx="6.3" ry="2.9" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2"/>
    <ellipse cx="9.5" cy="13.4" rx="3.4" ry="1.3" fill="#FFD65A" stroke="#3B2314" stroke-width="1.6"/>
    <path d="M17 6.2c1.6 1.3 2.4 3 2.4 4.8M19.6 3.6c2.7 2.1 4 4.8 4 7.4" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
    <path d="m5 5 1.8 2.2M3.2 9.2l2.4.4" stroke="#FF7A6B" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  /** Pocket / Hide Loot Bag */
  pocket: `<svg ${BASE_ATTRS}>
    <path d="M6.5 8.5h11l1.2 10a2 2 0 0 1-2 2.2H7.3a2 2 0 0 1-2-2.2l1.2-10Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M9 8.5V6.6a3 3 0 0 1 6 0v1.9" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M9.5 13.5h5" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  /** Sprint / Lightning Bolt */
  sprint: `<svg ${BASE_ATTRS}>
    <path d="M13.6 2.8 5.2 13.2h5.8l-1.2 8 8.9-10.8h-5.8l.7-7.6Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
  </svg>`,

  /** Camera FPS / Eye-Level Lens */
  cameraFps: `<svg ${BASE_ATTRS}>
    <rect x="3" y="6.8" width="13.5" height="10.4" rx="2.6" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2"/>
    <path d="m16.5 10.2 4.5-2.4v8.4l-4.5-2.4v-3.6Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="9.6" cy="12" r="2.4" fill="#74CEFF" stroke="#3B2314" stroke-width="2"/>
  </svg>`,

  /** Camera TPS / Over-the-Shoulder View */
  cameraTps: `<svg ${BASE_ATTRS}>
    <rect x="3" y="6.8" width="13.5" height="10.4" rx="2.6" fill="#74CEFF" stroke="#3B2314" stroke-width="2.2"/>
    <path d="m16.5 10.2 4.5-2.4v8.4l-4.5-2.4v-3.6Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="9.6" cy="12" r="2.5" fill="#FFF8EB" stroke="#3B2314" stroke-width="2"/>
  </svg>`,

  /** Quick-Chat Bubble */
  quickChat: `<svg ${BASE_ATTRS}>
    <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16H10l-4.2 3.4c-.5.4-1.3.04-1.3-.6V6.5Z" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="8.8" cy="10" r="1.25" fill="#F29D18"/>
    <circle cx="12" cy="10" r="1.25" fill="#FF7A6B"/>
    <circle cx="15.2" cy="10" r="1.25" fill="#3B2314"/>
  </svg>`,

  /** Emote 1: Polite Nod / Calm Smile */
  emoteNod: `<svg ${BASE_ATTRS}>
    <circle cx="12" cy="12" r="8.5" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2"/>
    <path d="M8 10.6c.7-.9 1.9-.9 2.6 0M13.4 10.6c.7-.9 1.9-.9 2.6 0" stroke="#3B2314" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M8.8 14.6c1 1.4 2.1 2 3.2 2s2.2-.6 3.2-2" stroke="#3B2314" stroke-width="2.1" stroke-linecap="round"/>
    <circle cx="7.2" cy="13.2" r="1.2" fill="#FF7A6B" opacity="0.7"/>
    <circle cx="16.8" cy="13.2" r="1.2" fill="#FF7A6B" opacity="0.7"/>
  </svg>`,

  /** Emote 2: Fake Phone Call */
  emotePhone: `<svg ${BASE_ATTRS}>
    <rect x="6.5" y="3" width="11" height="18" rx="2.6" fill="#3B2314" stroke="#3B2314" stroke-width="2"/>
    <rect x="8.3" y="5.2" width="7.4" height="11.6" rx="1.2" fill="#74CEFF"/>
    <path d="M10.5 9.5h3M10.5 12.2h2.2" stroke="#FFF8EB" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="18.8" r="1" fill="#FFD65A"/>
  </svg>`,

  /** Emote 3: Camera / Photo Pose */
  emotePose: `<svg ${BASE_ATTRS}>
    <path d="M4.5 8.5A2 2 0 0 1 6.5 6.5h2l1.2-2h4.6l1.2 2h2a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V8.5Z" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="12" cy="12.6" r="3.4" fill="#FFD65A" stroke="#3B2314" stroke-width="2.1"/>
    <circle cx="16.8" cy="9.4" r="1" fill="#FF7A6B"/>
  </svg>`,

  /** Emote 4: Paper Hand Fan (Kipas) */
  emoteFan: `<svg ${BASE_ATTRS}>
    <path d="M12 18.5 4.2 10.6a10.5 10.5 0 0 1 15.6 0L12 18.5Z" fill="#FF7A6B" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12 18.5 8.2 7.8M12 18.5V6.8M12 18.5l3.8-10.7" stroke="#FFF8EB" stroke-width="1.7" stroke-linecap="round"/>
    <circle cx="12" cy="18.5" r="2" fill="#FFD65A" stroke="#3B2314" stroke-width="2"/>
  </svg>`,

  /** Sound On */
  soundOn: `<svg ${BASE_ATTRS}>
    <path d="M4.5 9.5h3.8l4.7-4v13l-4.7-4H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M16.2 9.2a4 4 0 0 1 0 5.6M18.6 6.8a7.4 7.4 0 0 1 0 10.4" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  /** Sound Off / Muted */
  soundOff: `<svg ${BASE_ATTRS}>
    <path d="M4.5 9.5h3.8l4.7-4v13l-4.7-4H4.5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill="#FF7A6B" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="m16 9.5 4.5 5M20.5 9.5 16 14.5" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  /** Fullscreen Expand */
  fullscreen: `<svg ${BASE_ATTRS}>
    <path d="M4.5 9V5.5A1 1 0 0 1 5.5 4.5H9M15 4.5h3.5a1 1 0 0 1 1 1V9M19.5 15v3.5a1 1 0 0 1-1 1H15M9 19.5H5.5a1 1 0 0 1-1-1V15" stroke="#3B2314" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="8.5" y="8.5" width="7" height="7" rx="1.5" fill="#FFD65A" stroke="#3B2314" stroke-width="1.8"/>
  </svg>`,

  /** Fullscreen Exit */
  exitFullscreen: `<svg ${BASE_ATTRS}>
    <path d="M9 4.5V8a1 1 0 0 1-1 1H4.5M15 4.5V8a1 1 0 0 0 1 1h3.5M19.5 15H16a1 1 0 0 0-1 1v3.5M4.5 15H8a1 1 0 0 1 1 1v3.5" stroke="#3B2314" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  /** Settings Gear */
  settings: `<svg ${BASE_ATTRS}>
    <path d="M10.3 3.6h3.4l.6 2.2c.6.2 1.2.5 1.7.9l2.1-.8 1.7 2.9-1.6 1.6c.1.5.1 1.1.1 1.6s0 1.1-.1 1.6l1.6 1.6-1.7 2.9-2.1-.8c-.5.4-1.1.7-1.7.9l-.6 2.2h-3.4l-.6-2.2c-.6-.2-1.2-.5-1.7-.9l-2.1.8-1.7-2.9 1.6-1.6A6.8 6.8 0 0 1 5.7 12c0-.5 0-1.1.1-1.6L4.2 8.8l1.7-2.9 2.1.8c.5-.4 1.1-.7 1.7-.9l.6-2.2Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="2.8" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.1"/>
  </svg>`,

  /** Home / Back to Main Menu */
  home: `<svg ${BASE_ATTRS}>
    <path d="M3.8 11.2 12 4.2l8.2 7v8.3a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.2h-5V21H5.3a1.5 1.5 0 0 1-1.5-1.5v-8.3Z" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M9.5 15.8h5V21h-5v-5.2Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2" stroke-linejoin="round"/>
  </svg>`,

  /** Detective Magnifier (for Staff WO) */
  detective: `<svg ${BASE_ATTRS}>
    <circle cx="10.6" cy="10.6" r="6.2" fill="#74CEFF" stroke="#3B2314" stroke-width="2.3"/>
    <path d="M8.4 8.6a2.8 2.8 0 0 1 3.6-.5" stroke="#FFF8EB" stroke-width="2" stroke-linecap="round"/>
    <path d="m15.4 15.4 4.6 4.6" stroke="#3B2314" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`,

  /** High Graphics Quality Sparkle */
  qualityHigh: `<svg ${BASE_ATTRS}>
    <path d="M12 3.2 14.3 9.7 20.8 12l-6.5 2.3L12 20.8l-2.3-6.5L3.2 12l6.5-2.3L12 3.2Z" fill="#FFD65A" stroke="#3B2314" stroke-width="2.1" stroke-linejoin="round"/>
  </svg>`,

  /** Low / Eco Graphics Quality */
  qualityLow: `<svg ${BASE_ATTRS}>
    <path d="M12 4.5 19.5 12 12 19.5 4.5 12 12 4.5Z" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12 8.5v7" stroke="#3B2314" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  /** Help / Question Mark */
  help: `<svg ${BASE_ATTRS}>
    <circle cx="12" cy="12" r="8.8" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2"/>
    <path d="M9.6 9.4a2.5 2.5 0 0 1 4.7 1.1c0 1.6-2.3 1.9-2.3 3.4" stroke="#3B2314" stroke-width="2.3" stroke-linecap="round"/>
    <circle cx="12" cy="16.9" r="1.2" fill="#3B2314"/>
  </svg>`,

  /** Hide / Booth Curtain */
  hide: `<svg ${BASE_ATTRS}>
    <path d="M4.5 5h15v14.5H4.5V5Z" fill="#FF7A6B" stroke="#3B2314" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12 5v14.5M8.2 5c0 5-.8 10-.8 14.5M15.8 5c0 5 .8 10 .8 14.5" stroke="#FFF8EB" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M3.5 5h17" stroke="#3B2314" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`,

  /** Rotate Phone to Landscape */
  rotatePhone: `<svg ${BASE_ATTRS}>
    <rect x="4" y="7" width="16" height="10" rx="2.4" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2"/>
    <circle cx="17.2" cy="12" r="1.1" fill="#3B2314"/>
    <path d="M8.5 3.5c2.8-1 6-.5 8.2 1.4M15.5 20.5c-2.8 1-6 .5-8.2-1.4" stroke="#FFF8EB" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  /** Struggle / MERONTA! (Wiggle free burst) */
  struggle: `<svg ${BASE_ATTRS}>
    <path d="M12 3.2 14 7.8l4.9-1.4-2.4 4.4 4.3 2.5-4.8 1.5 1.1 4.9-4.5-2.3-3.2 3.8-.5-5-4.9-.8 3.6-3.5-2.1-4.6 4.8 1.4L12 3.2Z" fill="#FF7A6B" stroke="#3B2314" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="3.4" fill="#FFD65A" stroke="#3B2314" stroke-width="2"/>
    <path d="M10.7 12h2.6M12 10.7v2.6" stroke="#3B2314" stroke-width="1.9" stroke-linecap="round"/>
  </svg>`,

  /** Golden Key / COPET KUNCI */
  key: `<svg ${BASE_ATTRS}>
    <circle cx="8.2" cy="12" r="4.6" fill="#FFD65A" stroke="#3B2314" stroke-width="2.2"/>
    <circle cx="7.6" cy="12" r="1.5" fill="#FFF8EB" stroke="#3B2314" stroke-width="1.8"/>
    <path d="M12.6 12h7.8M17.2 12v3.3M20.2 12v2.4" stroke="#3B2314" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12.8 10.7h6.8v2.6h-6.8z" fill="#FFD65A"/>
  </svg>`,

  /** Open Golden Padlock / BUKA GEMBOK */
  unlock: `<svg ${BASE_ATTRS}>
    <path d="M8.5 10.5V7.4a3.5 3.5 0 0 1 6.7-1.4" stroke="#3B2314" stroke-width="2.3" stroke-linecap="round"/>
    <rect x="5" y="10.5" width="14" height="10" rx="2.6" fill="#63E696" stroke="#3B2314" stroke-width="2.2"/>
    <circle cx="12" cy="14.7" r="1.5" fill="#FFD65A" stroke="#3B2314" stroke-width="1.7"/>
    <path d="M12 16.2v2.1" stroke="#3B2314" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  /** Tusuk Sate Lockpick / CONGKEL GEMBOK */
  lockpick: `<svg ${BASE_ATTRS}>
    <rect x="4.5" y="10.8" width="11.5" height="9.4" rx="2.4" fill="#FFD65A" stroke="#3B2314" stroke-width="2.1"/>
    <path d="M7.2 10.8V7.8a3.1 3.1 0 0 1 6.2 0v3" stroke="#3B2314" stroke-width="2.1" stroke-linecap="round"/>
    <path d="m11 15.2 9.2-9.2" stroke="#3B2314" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="17.8" cy="8.4" r="1.7" fill="#FF7A6B" stroke="#3B2314" stroke-width="1.6"/>
    <circle cx="15.2" cy="11" r="1.5" fill="#FFF8EB" stroke="#3B2314" stroke-width="1.5"/>
  </svg>`,

  /** Splash / Lempar Rescue Assist */
  splash: `<svg ${BASE_ATTRS}>
    <path d="M6.5 9.5h8.2l-1.2 10.2a1.5 1.5 0 0 1-1.5 1.3H9.2a1.5 1.5 0 0 1-1.5-1.3L6.5 9.5Z" fill="#FF7A6B" stroke="#3B2314" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M5.5 9.5h10.2" stroke="#3B2314" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M12 9.5 14.5 4M16.8 6.5c1.6-.6 3 .2 3.2 1.8M17.5 11.2c1.4.4 2.4 1.4 2.5 2.8" stroke="#74CEFF" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="18.2" cy="4.8" r="1.4" fill="#FFD65A" stroke="#3B2314" stroke-width="1.4"/>
  </svg>`,

  /** Jail Bars / Pos Satpam */
  jail: `<svg ${BASE_ATTRS}>
    <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#FFF8EB" stroke="#3B2314" stroke-width="2.2"/>
    <path d="M8.5 4v16M12 4v16M15.5 4v16M4 9.5h16M4 14.5h16" stroke="#3B2314" stroke-width="2"/>
    <circle cx="12" cy="12" r="2.2" fill="#FFD65A" stroke="#3B2314" stroke-width="1.8"/>
  </svg>`,
} as const;

export type GameIconName = keyof typeof GameIcons;
