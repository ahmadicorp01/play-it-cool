import type {
  InstancedPlacement,
  InteriorWallSegment,
  MapConfig,
  MapSpawnPoint,
} from '../types/game.types';

/**
 * 30 white-and-gold wedding guest chairs neatly flanking the central crimson carpet
 * inside Zone 2 (Aula Utama), keeping aisles wide and unobstructed.
 */
function buildHallChairs(): InstancedPlacement[] {
  const chairs: InstancedPlacement[] = [];
  const rowZs = [-9.2, -6.4, -3.6, -0.8, 2.0];
  const leftXs = [-6.8, -5.3, -3.8];
  const rightXs = [3.8, 5.3, 6.8];

  for (const z of rowZs) {
    for (const x of leftXs) {
      chairs.push({ x, z, rotationY: Math.PI });
    }
    for (const x of rightXs) {
      chairs.push({ x, z, rotationY: Math.PI });
    }
  }
  // 4 VIP Lounge chairs flanking the VIP Lounge tables!
  chairs.push(
    { x: 20.5, z: 4.8, rotationY: Math.PI / 2 },
    { x: 23.9, z: 4.8, rotationY: -Math.PI / 2 },
    { x: 17.2, z: -3.2, rotationY: Math.PI / 2 },
    { x: 23.4, z: -3.2, rotationY: -Math.PI / 2 },
  );
  return chairs;
}

/**
 * Tent pillars placed strictly along the indoor wing walls/perimeter so
 * ZERO pillars ever block the Main Menu camera or central Aula Utama sightlines!
 */
function buildTentPillars(): InstancedPlacement[] {
  const pillars: InstancedPlacement[] = [];
  const xs = [-26.2, -13.0, 13.0, 26.2];
  const zs = [-19.2, -9.6, 0.2, 10.2];

  for (const x of xs) {
    for (const z of zs) {
      // Skip pillars right inside doorway gaps on x=-13 or x=13
      if (x === -13.0 && (z === -9.6 || z === 0.2)) continue;
      if (x === 13.0 && z === -9.6) continue;
      pillars.push({ x, z });
    }
  }
  // North Pelaminan flanking pillars (far outside center sightline)
  pillars.push({ x: -6.2, z: -19.2 });
  pillars.push({ x: 6.2, z: -19.2 });
  return pillars;
}

/**
 * Lush floral garden planters lining the venue perimeter & framing the Side Garden Gap.
 */
function buildPerimeterHedges(): InstancedPlacement[] {
  const hedges: InstancedPlacement[] = [];
  // North interior backdrop planters
  for (let x = -11.0; x <= 11.0; x += 3.6) {
    if (Math.abs(x) < 3.6) continue;
    hedges.push({ x, z: -18.9, rotationY: 0, scale: 0.95 });
  }
  // Outdoor Zone 1 garden borders (South, West, East)
  for (let x = -23.5; x <= 23.5; x += 3.8) {
    if (Math.abs(x) < 3.5) continue;
    hedges.push({ x, z: 23.2, rotationY: 0, scale: 1.05 });
  }
  // Framing the Side Garden Gap at x: -10.8..-8.0, z: 10.5
  hedges.push({ x: -11.4, z: 11.4, rotationY: Math.PI / 2, scale: 0.92 });
  hedges.push({ x: -7.4, z: 11.4, rotationY: Math.PI / 2, scale: 0.92 });
  return hedges;
}

/**
 * Stylized Indonesian parked motorcycles in Zone 1 (Outdoor Parkiran) — 1-DC InstancedMesh!
 */
function buildParkedMotorcycles(): InstancedPlacement[] {
  return [
    // West parking lane
    { x: -16.5, z: 17.8, rotationY: 0.12 },
    { x: -14.2, z: 17.8, rotationY: -0.08 },
    { x: -11.9, z: 17.8, rotationY: 0.06 },
    { x: -9.6, z: 17.8, rotationY: -0.1 },
    { x: -15.4, z: 21.4, rotationY: Math.PI - 0.1 },
    { x: -12.6, z: 21.4, rotationY: Math.PI + 0.08 },
    // East parking lane
    { x: 9.2, z: 17.8, rotationY: -0.08 },
    { x: 11.5, z: 17.8, rotationY: 0.1 },
    { x: 13.8, z: 17.8, rotationY: -0.05 },
    { x: 16.1, z: 17.8, rotationY: 0.09 },
    { x: 11.2, z: 21.4, rotationY: Math.PI + 0.06 },
    { x: 14.4, z: 21.4, rotationY: Math.PI - 0.12 },
  ];
}

/**
 * Stacked catering crates & coolboxes forming stealth cover inside Zone 3 (Dapur Katering) — 1-DC InstancedMesh!
 */
function buildCateringCrates(): InstancedPlacement[] {
  return [
    // South-West crate island
    { x: -22.8, y: 0, z: 4.8, rotationY: 0.05, scale: 1.0 },
    { x: -21.7, y: 0, z: 4.8, rotationY: -0.06, scale: 1.0 },
    { x: -22.2, y: 0.78, z: 4.8, rotationY: 0.12, scale: 0.92 },
    // Mid-South crate divider
    { x: -19.2, y: 0, z: 4.0, rotationY: 0.18, scale: 1.0 },
    { x: -19.2, y: 0.78, z: 4.0, rotationY: -0.1, scale: 0.9 },
    // West wall catering stock
    { x: -25.2, y: 0, z: 1.2, rotationY: 0.0, scale: 1.0 },
    { x: -25.2, y: 0, z: 2.3, rotationY: 0.08, scale: 1.0 },
    { x: -25.2, y: 0.78, z: 1.75, rotationY: -0.05, scale: 0.92 },
    // Mid-North kitchen cover stack
    { x: -19.6, y: 0, z: -8.6, rotationY: 0.08, scale: 1.0 },
    { x: -18.5, y: 0, z: -8.6, rotationY: -0.1, scale: 1.0 },
    { x: -19.0, y: 0.78, z: -8.6, rotationY: 0.04, scale: 0.92 },
    // North-West supply corner
    { x: -25.2, y: 0, z: -10.8, rotationY: 0.02, scale: 1.0 },
    { x: -25.2, y: 0.78, z: -10.8, rotationY: 0.22, scale: 0.9 },
  ];
}

/**
 * Stylized outdoor garden trees ringing Zone 1 Parkiran — 1-DC InstancedMesh!
 */
function buildOutdoorTrees(): InstancedPlacement[] {
  return [
    { x: -23.5, z: 13.5, scale: 1.15 },
    { x: -23.8, z: 19.8, scale: 1.0 },
    { x: -20.2, z: 22.6, scale: 0.92 },
    { x: 23.5, z: 13.5, scale: 1.12 },
    { x: 23.8, z: 19.8, scale: 1.05 },
    { x: 20.2, z: 22.6, scale: 0.95 },
  ];
}

/**
 * Real decorative interior dividing walls with generous 2.8m-3.6m doorways
 * separating all 4 zones cleanly!
 */
function buildInteriorWalls(): InteriorWallSegment[] {
  return [
    // SOUTH VENUE WALL (z = 10.5): separates Zone 1 Outdoor Parkiran from Zone 2/3/4
    // Leaves Side Garden Gap at x: -10.8..-8.0 (2.8m) and Main Gate at x: -2.8..2.8 (5.6m)!
    {
      id: 'wall_south_west_kitchen',
      x: -18.65,
      z: 10.5,
      width: 15.7,
      depth: 0.34,
      height: 2.8,
      style: 'hall_cream',
    },
    {
      id: 'wall_south_mid_west',
      x: -5.4,
      z: 10.5,
      width: 5.2,
      depth: 0.34,
      height: 2.8,
      style: 'hall_cream',
    },
    {
      id: 'wall_south_east_full',
      x: 14.65,
      z: 10.5,
      width: 23.7,
      depth: 0.34,
      height: 2.8,
      style: 'hall_cream',
    },

    // WEST DIVIDING WALL (x = -13.0): separates Zone 2 Aula Utama from Zone 3 Dapur Katering
    // Connected by 2 wide 3.2m doorways at z: 4.2..7.4 and z: -13.0..-9.8!
    {
      id: 'wall_kitchen_south',
      x: -13.0,
      z: 8.95,
      width: 0.34,
      depth: 3.1,
      height: 2.8,
      style: 'kitchen_tile',
    },
    {
      id: 'wall_kitchen_mid',
      x: -13.0,
      z: -2.8,
      width: 0.34,
      depth: 14.0,
      height: 2.8,
      style: 'kitchen_tile',
    },
    {
      id: 'wall_kitchen_north',
      x: -13.0,
      z: -16.25,
      width: 0.34,
      depth: 6.5,
      height: 2.8,
      style: 'kitchen_tile',
    },

    // EAST DIVIDING WALL (x = 13.0): separates Zone 2 Aula Utama from Zone 4 VIP Lounge
    // Gated VIP doorway at z: -5.4..-1.8 (3.6m wide)!
    {
      id: 'wall_vip_south',
      x: 13.0,
      z: 4.35,
      width: 0.34,
      depth: 12.3,
      height: 2.8,
      style: 'vip_gold',
    },
    {
      id: 'wall_vip_north',
      x: 13.0,
      z: -12.45,
      width: 0.34,
      depth: 14.1,
      height: 2.8,
      style: 'vip_gold',
    },
  ];
}

/**
 * Natural Multi-Zone NPC Distribution across ALL 4 Zones:
 * - Zone 1 (Parkiran & Gerbang): 2 arriving/chatting guests + Receptionist (+ Kang Parkir in AISystem)
 * - Zone 2 (Aula Utama & Prasmanan): 6 seated guests + 4 strolling/queuing guests + Organ Tunggal Keyboardist
 * - Zone 3 (Dapur Katering): 3 active Kru Katering NPCs (white aprons!) refilling dishes between Kitchen & Buffet
 * - Zone 4 (VIP Lounge): 2 VIP guests mingling near VIP tables (+ patrolling WO in AISystem)
 */
function buildAmbientGuestSpawns(): MapSpawnPoint[] {
  return [
    // === ZONE 1 (Parkiran & Gerbang): 2 guests arriving/chatting near entrance ===
    {
      id: 'guest_parkir_01',
      role: 'guest_npc',
      position: { x: -3.2, y: 0, z: 16.4 },
      rotationY: 0.45,
      variantIndex: 0,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: -3.2, y: 0, z: 16.4 },
        { x: -1.8, y: 0, z: 13.8 },
        { x: 1.9, y: 0, z: 14.4 },
        { x: -2.4, y: 0, z: 17.8 },
      ],
    },
    {
      id: 'guest_parkir_02',
      role: 'guest_npc',
      position: { x: 2.6, y: 0, z: 15.2 },
      rotationY: -0.7,
      variantIndex: 2,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: 2.6, y: 0, z: 15.2 },
        { x: 4.8, y: 0, z: 14.2 },
        { x: 3.0, y: 0, z: 12.6 },
        { x: 1.2, y: 0, z: 16.6 },
      ],
    },

    // === ZONE 2 (Aula Utama & Prasmanan): 4 actively strolling/queuing guests ===
    {
      id: 'guest_01',
      role: 'guest_npc',
      position: { x: -1.4, y: 0, z: 5.0 },
      rotationY: Math.PI,
      variantIndex: 0,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: -1.4, y: 0, z: 5.0 },
        { x: -1.4, y: 0, z: -10.8 },
        { x: -8.6, y: 0, z: -10.2 },
        { x: -8.6, y: 0, z: 5.2 },
      ],
    },
    {
      id: 'guest_02',
      role: 'guest_npc',
      position: { x: 1.5, y: 0, z: -10.0 },
      rotationY: 0,
      variantIndex: 1,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: 1.5, y: 0, z: -10.0 },
        { x: 1.5, y: 0, z: 5.4 },
        { x: 8.8, y: 0, z: 2.0 },
        { x: 8.8, y: 0, z: -9.0 },
      ],
    },
    {
      id: 'guest_03',
      role: 'guest_npc',
      position: { x: -8.8, y: 0, z: 2.0 },
      rotationY: -Math.PI / 2,
      variantIndex: 2,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: -8.8, y: 0, z: 2.0 },
        { x: -9.4, y: 0, z: -4.8 },
        { x: -1.2, y: 0, z: -12.4 },
        { x: -8.8, y: 0, z: -1.8 },
      ],
    },
    {
      id: 'guest_04_stroll',
      role: 'guest_npc',
      position: { x: 0.8, y: 0, z: -12.4 },
      rotationY: Math.PI,
      variantIndex: 0,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: 0.8, y: 0, z: -12.4 },
        { x: -2.0, y: 0, z: -12.2 },
        { x: -9.2, y: 0, z: -0.4 },
        { x: -1.4, y: 0, z: 3.4 },
      ],
    },

    // === ZONE 2: 6 Seated Wedding Guests neatly occupying chairs across left & right hall rows ===
    {
      id: 'guest_04',
      role: 'guest_npc',
      position: { x: -3.8, y: 0, z: -0.88 },
      rotationY: Math.PI,
      variantIndex: 0,
      initialAnimation: 'fan',
      seated: true,
    },
    {
      id: 'guest_05',
      role: 'guest_npc',
      position: { x: -5.3, y: 0, z: -6.48 },
      rotationY: Math.PI,
      variantIndex: 1,
      initialAnimation: 'phone',
      seated: true,
    },
    {
      id: 'guest_06',
      role: 'guest_npc',
      position: { x: 3.8, y: 0, z: -3.68 },
      rotationY: Math.PI,
      variantIndex: 2,
      initialAnimation: 'nod',
      seated: true,
    },
    {
      id: 'guest_09',
      role: 'guest_npc',
      position: { x: -6.8, y: 0, z: -3.68 },
      rotationY: Math.PI,
      variantIndex: 2,
      initialAnimation: 'idle',
      seated: true,
    },
    {
      id: 'guest_10',
      role: 'guest_npc',
      position: { x: 5.3, y: 0, z: 1.92 },
      rotationY: Math.PI,
      variantIndex: 0,
      initialAnimation: 'fan',
      seated: true,
    },
    {
      id: 'guest_13',
      role: 'guest_npc',
      position: { x: 6.8, y: 0, z: -9.28 },
      rotationY: Math.PI,
      variantIndex: 1,
      initialAnimation: 'nod',
      seated: true,
    },

    // === ZONE 3 (Dapur Katering): 3 active Kru Katering NPCs (white aprons!) ===
    {
      id: 'kru_katering_01',
      role: 'guest_npc',
      position: { x: -22.2, y: 0, z: -4.2 },
      rotationY: Math.PI / 2,
      variantIndex: 0,
      initialAnimation: 'walk',
      isKruKatering: true,
      patrolWaypoints: [
        { x: -22.2, y: 0, z: -4.2 },
        { x: -15.6, y: 0, z: 5.8 },
        { x: -9.6, y: 0, z: 0.4 },
        { x: -15.6, y: 0, z: 5.8 },
      ],
    },
    {
      id: 'kru_katering_02',
      role: 'guest_npc',
      position: { x: -17.4, y: 0, z: -11.2 },
      rotationY: -Math.PI / 2,
      variantIndex: 1,
      initialAnimation: 'walk',
      isKruKatering: true,
      patrolWaypoints: [
        { x: -17.4, y: 0, z: -11.2 },
        { x: -9.6, y: 0, z: -4.6 },
        { x: -15.2, y: 0, z: -11.2 },
        { x: -21.8, y: 0, z: -6.2 },
      ],
    },
    {
      id: 'kru_katering_03',
      role: 'guest_npc',
      position: { x: -17.2, y: 0, z: -1.8 },
      rotationY: 0,
      variantIndex: 2,
      initialAnimation: 'walk',
      isKruKatering: true,
      patrolWaypoints: [
        { x: -17.2, y: 0, z: -1.8 },
        { x: -21.6, y: 0, z: 0.8 },
        { x: -16.8, y: 0, z: 5.6 },
        { x: -9.6, y: 0, z: -2.0 },
        { x: -15.4, y: 0, z: -11.0 },
      ],
    },

    // === ZONE 4 (VIP Lounge): 2 VIP guests mingling near VIP tables ===
    {
      id: 'guest_vip_01',
      role: 'guest_npc',
      position: { x: 18.8, y: 0, z: 4.2 },
      rotationY: 1.2,
      variantIndex: 1,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: 18.8, y: 0, z: 4.2 },
        { x: 20.4, y: 0, z: 5.8 },
        { x: 17.4, y: 0, z: 2.2 },
        { x: 16.6, y: 0, z: -4.0 },
      ],
    },
    {
      id: 'guest_vip_02',
      role: 'guest_npc',
      position: { x: 17.6, y: 0, z: -4.6 },
      rotationY: -0.8,
      variantIndex: 2,
      initialAnimation: 'walk',
      patrolWaypoints: [
        { x: 17.6, y: 0, z: -4.6 },
        { x: 22.8, y: 0, z: -4.4 },
        { x: 23.6, y: 0, z: -1.2 },
        { x: 18.4, y: 0, z: -2.2 },
      ],
    },

    // Penerima Tamu (Guestbook Receptionist standing behind Meja Buku Tamu at Zone 1 gate!)
    {
      id: 'npc_penerima_tamu',
      role: 'guest_npc',
      position: { x: 4.3, y: 0, z: 11.2 },
      rotationY: -0.5,
      variantIndex: 1,
      initialAnimation: 'nod',
    },

    // Organ Tunggal Keyboardist grooving on the SE corner music stage!
    {
      id: 'npc_organist',
      role: 'guest_npc',
      position: { x: 10.2, y: 0.36, z: 7.2 },
      rotationY: -2.25,
      variantIndex: 2,
      initialAnimation: 'pose',
    },
  ];
}

/**
 * Phase 6A Expanded 4-Zone Interconnected Venue Config (~54m x 44m):
 * - Zone 1 (South): Outdoor Parkiran, Parked Motorbikes, Kang Parkir, Gapura Janur, Meja Buku Tamu, Side Garden Gap
 * - Zone 2 (Center): Aula Utama, Pelaminan + Pre-Wed Clue, 2 Buffets, Seated Guests, Panggung Organ Tunggal
 * - Zone 3 (West Wing): Dapur Katering, Stacked Crates, Fuse Box Blackout, Tupperware Emak, WO Locker + Name Tag
 * - Zone 4 (East Wing): VIP Lounge Keluarga, Velvet Barrier, Rotating WO Patrol, Zuppa Soup Emas, VIP Invite Clue
 */
export const KONDANGAN_MAP_CONFIG: MapConfig = {
  id: 'map_kondangan_01',
  name: 'Resepsi Kondangan Agung',
  subtitle: '4-Zona Stealth Heist: Parkiran, Aula, Dapur & VIP Lounge',
  bounds: {
    minX: -27.0,
    maxX: 27.0,
    minZ: -20.0,
    maxZ: 24.0,
  },
  theme: {
    skyTopColor: '#fff9ed',
    skyBottomColor: '#f5efe2',
    fogColor: '#f5efe2',
    floorType: 'tent_carpet',
    accentGoldHex: '#d5a84d',
  },
  zones: [
    {
      id: 'POS_SATPAM',
      label: 'Pos Satpam Kondangan',
      kind: 'pos_satpam',
      bounds: { minX: -20.6, maxX: -16.8, minZ: 11.6, maxZ: 14.8 },
      center: { x: -18.8, y: 0, z: 13.2 },
      radius: 2.2,
      stealthBonus: 0,
    },
    {
      id: 'OUTDOOR_PARKIRAN',
      label: 'Zone 1: Parkiran & Gerbang Janur',
      kind: 'parking_outdoor',
      bounds: { minX: -27.0, maxX: 27.0, minZ: 13.8, maxZ: 24.0 },
      center: { x: 0, y: 0, z: 18.5 },
      radius: 6.0,
      stealthBonus: 0.1,
    },
    {
      id: 'ENTRANCE_GATE',
      label: 'Zone 1: Gapura Janur & Buku Tamu',
      kind: 'entrance_gate',
      bounds: { minX: -12.0, maxX: 12.0, minZ: 10.5, maxZ: 14.0 },
      center: { x: 0, y: 0, z: 12.2 },
      radius: 3.0,
      stealthBonus: 0,
      markerPosition: { x: 0, y: 0, z: 12.8 },
      markerRadius: 1.5,
      markerColor: '#48b06d',
      interactLabel: 'Kabur Lewat Janur!',
    },
    {
      id: 'PELAMINAN_NORTH',
      label: 'Zone 2: Panggung Pelaminan',
      kind: 'pelaminan',
      bounds: { minX: -6.5, maxX: 6.5, minZ: -19.5, maxZ: -12.5 },
      center: { x: 0, y: 0, z: -13.6 },
      radius: 2.8,
      stealthBonus: 0.55,
      markerPosition: { x: 0, y: 0, z: -13.4 },
      markerRadius: 1.45,
      markerColor: '#e08f78',
      interactLabel: 'Pose Foto Kondangan',
    },
    {
      id: 'BUFFET_WEST',
      label: 'Zone 2: Prasmanan Sate & Rendang',
      kind: 'buffet',
      bounds: { minX: -12.8, maxX: -8.2, minZ: -6.8, maxZ: 2.5 },
      center: { x: -10.2, y: 0, z: -2.2 },
      radius: 3.0,
      stealthBonus: 0.25,
      markerPosition: { x: -9.8, y: 0, z: -2.2 },
      markerRadius: 1.25,
      markerColor: '#d99b38',
      interactLabel: 'Ambil Prasmanan',
    },
    {
      id: 'ORGAN_STAGE',
      label: 'Zone 2: Panggung Organ Tunggal',
      kind: 'organ_stage',
      bounds: { minX: 6.5, maxX: 12.8, minZ: 3.5, maxZ: 10.2 },
      center: { x: 9.8, y: 0, z: 6.8 },
      radius: 2.6,
      stealthBonus: 0.2,
    },
    {
      id: 'MAIN_HALL',
      label: 'Zone 2: Aula Utama Resepsi',
      kind: 'main_hall',
      bounds: { minX: -13.0, maxX: 13.0, minZ: -19.5, maxZ: 10.5 },
      center: { x: 0, y: 0, z: -3.5 },
      radius: 8.0,
      stealthBonus: 0.15,
    },
    {
      id: 'WO_LOCKER',
      label: 'Zone 3: Ruang Loker Staf WO',
      kind: 'wo_locker',
      bounds: { minX: -26.8, maxX: -18.5, minZ: -19.5, maxZ: -12.5 },
      center: { x: -23.0, y: 0, z: -15.6 },
      radius: 2.5,
      stealthBonus: 0.35,
      markerPosition: { x: -22.2, y: 0, z: -15.6 },
      markerRadius: 1.2,
      markerColor: '#5c9eb8',
    },
    {
      id: 'KITCHEN_BACK',
      label: 'Zone 3: Dapur Katering & Staf WO',
      kind: 'kitchen_back',
      bounds: { minX: -27.0, maxX: -13.0, minZ: -19.5, maxZ: 10.5 },
      center: { x: -20.5, y: 0, z: -4.5 },
      radius: 5.0,
      stealthBonus: 0.4,
      markerPosition: { x: -22.8, y: 0, z: -4.5 },
      markerRadius: 1.25,
      markerColor: '#5c9eb8',
      interactLabel: 'Ambil Tupperware Emak',
    },
    {
      id: 'VIP_ZUPPA_EAST',
      label: 'Zone 4: VIP Lounge & Zuppa Emas',
      kind: 'vip_zuppa',
      bounds: { minX: 13.0, maxX: 27.0, minZ: -19.5, maxZ: 10.5 },
      center: { x: 20.0, y: 0, z: -5.5 },
      radius: 5.0,
      stealthBonus: -0.35,
      markerPosition: { x: 21.8, y: 0, z: -9.8 },
      markerRadius: 1.4,
      markerColor: '#e5a935',
      interactLabel: 'Sikat Zuppa Emas!',
    },
  ],
  spawns: [
    // Player spawns OUTSIDE in Zone 1 Parkiran facing North toward Gapura Janur Kuning!
    {
      id: 'player_budi',
      role: 'player',
      position: { x: 0, y: 0, z: 20.5 },
      rotationY: Math.PI,
      initialAnimation: 'idle',
    },
    ...buildAmbientGuestSpawns(),
  ],
  props: [
    // ZONE 1: Grand Gapura Janur Kuning outside Main Gate
    {
      id: 'landmark_gapura',
      type: 'gapura_janur',
      position: { x: 0, y: 0, z: 12.6 },
      rotationY: 0,
      scale: 1.65,
    },
    // ZONE 1: Meja Buku Tamu / Penerima Tamu checkpoint right by the Gate
    {
      id: 'prop_reception_desk',
      type: 'reception_gift_box',
      position: { x: 3.6, y: 0, z: 11.7 },
      rotationY: -0.26,
      scale: 1.0,
      interactable: true,
      collider: { halfWidth: 0.92, halfDepth: 0.54 },
    },
    // ZONE 2: Grand Pelaminan Stage at North of Aula Utama (strict exclusion collider covering full dais, steps & floral flanks)
    {
      id: 'landmark_pelaminan',
      type: 'pelaminan_stage',
      position: { x: 0, y: 0, z: -16.8 },
      rotationY: 0,
      scale: 1.45,
      interactable: true,
      collider: { halfWidth: 3.15, halfDepth: 2.25, offsetZ: -0.05 },
    },
    // ZONE 2: 2 Buffet Stations along West wall of Aula Utama
    {
      id: 'buffet_sate_station',
      type: 'buffet_table',
      position: { x: -11.4, y: 0, z: 0.2 },
      rotationY: Math.PI / 2,
      scale: 1.0,
      interactable: true,
      collider: { halfWidth: 0.58, halfDepth: 1.08 },
      metadata: { station: 'Sate Ayam' },
    },
    {
      id: 'buffet_rendang_station',
      type: 'buffet_table',
      position: { x: -11.4, y: 0, z: -4.6 },
      rotationY: Math.PI / 2,
      scale: 1.0,
      interactable: true,
      collider: { halfWidth: 0.58, halfDepth: 1.08 },
      metadata: { station: 'Rendang Daging' },
    },
    // ZONE 2 (East side): Es Sirup / Bakso station (6th objective, opposite corner from West buffet)
    {
      id: 'buffet_sirup_east_station',
      type: 'buffet_table',
      position: { x: 11.4, y: 0, z: -6.5 },
      rotationY: -Math.PI / 2,
      scale: 1.0,
      interactable: true,
      collider: { halfWidth: 0.58, halfDepth: 1.08 },
      metadata: { station: 'Es Sirup / Bakso' },
    },
  ],
  pickups: [
    // ZONE 2: Buffet Sate, Rendang, and Es Sirup
    {
      id: 'pickup_plate_sate',
      label: 'Piring Sate Ayam',
      itemType: 'food_plate',
      propType: 'food_plate',
      position: { x: -11.05, y: 0.89, z: 0.7 },
      scale: 0.56,
      zoneId: 'BUFFET_WEST',
    },
    {
      id: 'pickup_plate_rendang',
      label: 'Piring Nasi Rendang',
      itemType: 'food_plate',
      propType: 'food_plate',
      position: { x: -11.05, y: 0.89, z: -4.1 },
      scale: 0.56,
      zoneId: 'BUFFET_WEST',
    },
    {
      id: 'pickup_sirup_1',
      label: 'Es Sirup Cocopandan',
      itemType: 'sirup_glass',
      propType: 'sirup_glass',
      position: { x: -11.05, y: 0.89, z: -1.9 },
      scale: 0.54,
      zoneId: 'BUFFET_WEST',
    },
    {
      id: 'pickup_sirup_2',
      label: 'Es Sirup Segar',
      itemType: 'sirup_glass',
      propType: 'sirup_glass',
      position: { x: -11.05, y: 0.89, z: -2.5 },
      scale: 0.54,
      zoneId: 'BUFFET_WEST',
    },
    {
      id: 'pickup_sirup_east',
      label: 'Es Sirup / Bakso Sisi Timur',
      itemType: 'sirup_glass',
      propType: 'sirup_glass',
      position: { x: 11.05, y: 0.89, z: -6.1 },
      scale: 0.54,
      zoneId: 'MAIN_HALL',
    },
    // ZONE 3: Tupperware Emak Loot on Kitchen Counter + Name Tag Panitia inside WO Locker Corner
    {
      id: 'pickup_kresek_loot',
      label: 'Tupperware Emak',
      itemType: 'kresek_loot',
      propType: 'kresek_loot',
      position: { x: -24.2, y: 0.88, z: -4.5 },
      rotationY: -0.25,
      scale: 0.58,
      zoneId: 'KITCHEN_BACK',
    },
    {
      id: 'pickup_nametag_panitia',
      label: 'Name Tag Panitia',
      itemType: 'name_tag',
      propType: 'name_tag_item',
      position: { x: -23.2, y: 0.87, z: -15.6 },
      rotationY: 0.35,
      scale: 0.56,
      zoneId: 'WO_LOCKER',
    },
    // ZONE 4: Legendary Zuppa Soup Emas on the VIP Golden Pedestal!
    {
      id: 'pickup_zuppa_vip_1',
      label: 'Zuppa Soup Emas',
      itemType: 'zuppa_soup',
      propType: 'zuppa_soup_bowl',
      position: { x: 21.8, y: 1.04, z: -11.5 },
      scale: 0.68,
      zoneId: 'VIP_ZUPPA_EAST',
    },
  ],
  hidingSpots: [
    // 1. Portable Toilet Booth in Zone 3 South Kitchen corridor
    {
      id: 'hide_toilet_kitchen',
      label: 'Toilet Portabel',
      kind: 'toilet_booth',
      position: { x: -16.2, y: 0, z: 8.6 },
      rotationY: Math.PI,
      exitPosition: { x: -16.2, y: 0, z: 6.9 },
      zoneId: 'KITCHEN_BACK',
    },
    // 2. Ruang Ganti Curtain Booth in Zone 3 North WO Locker corridor
    {
      id: 'hide_curtain_wo',
      label: 'Ruang Ganti Staf',
      kind: 'curtain_booth',
      position: { x: -15.8, y: 0, z: -17.4 },
      rotationY: 0,
      exitPosition: { x: -15.8, y: 0, z: -15.6 },
      zoneId: 'KITCHEN_BACK',
    },
    // 3. Giant Decorative Floral Partition Screen in Zone 2 NE Hall (near VIP gate!)
    {
      id: 'hide_floral_hall',
      label: 'Partisi Bunga',
      kind: 'floral_screen',
      position: { x: 10.6, y: 0, z: -11.4 },
      rotationY: -2.2,
      exitPosition: { x: 9.2, y: 0, z: -10.2 },
      zoneId: 'MAIN_HALL',
    },
    // 4. Giant Decorative Floral Partition Screen in Zone 4 SE VIP Lounge
    {
      id: 'hide_floral_vip',
      label: 'Partisi Bunga VIP',
      kind: 'floral_screen',
      position: { x: 16.4, y: 0, z: 6.8 },
      rotationY: 2.55,
      exitPosition: { x: 17.6, y: 0, z: 5.4 },
      zoneId: 'VIP_ZUPPA_EAST',
    },
  ],
  interactables: [
    // Zone 1 Welcome Sign
    {
      id: 'interact_welcome_sign',
      kind: 'welcome_sign',
      label: 'Papan Selamat Datang',
      position: { x: 4.8, y: 0, z: 16.4 },
      rotationY: -0.32,
      zoneId: 'OUTDOOR_PARKIRAN',
    },
    // Zone 2 Readable Papan Foto Pre-Wed Clue near Pelaminan
    {
      id: 'interact_clue_prewed',
      kind: 'clue_prewed',
      label: 'Papan Foto Pre-Wed',
      position: { x: 4.8, y: 0, z: -14.8 },
      rotationY: -0.34,
      zoneId: 'PELAMINAN_NORTH',
    },
    // Zone 3 Panel Listrik (Fuse Box) for 10-second Blackout sabotage!
    {
      id: 'interact_fuse_box',
      kind: 'fuse_box',
      label: 'Panel Listrik',
      position: { x: -13.5, y: 0, z: -1.8 },
      rotationY: -Math.PI / 2,
      zoneId: 'KITCHEN_BACK',
    },
    // Zone 4 Secret Wedding Clue ("Undangan VIP: Rina & Sultan Kevin")
    {
      id: 'interact_clue_vip',
      kind: 'clue_vip_invite',
      label: 'Undangan VIP Rahasia',
      position: { x: 22.2, y: 0, z: 4.8 },
      rotationY: -Math.PI / 2,
      zoneId: 'VIP_ZUPPA_EAST',
    },
  ],
  staticColliders: [
    // Gapura Janur left & right bamboo pillar plinths (2.9m clear center!)
    { id: 'gapura_pillar_left', minX: -2.55, maxX: -1.45, minZ: 12.0, maxZ: 13.2, tag: 'gapura' },
    { id: 'gapura_pillar_right', minX: 1.45, maxX: 2.55, minZ: 12.0, maxZ: 13.2, tag: 'gapura' },

    // Left & right guest chair seating blocks in Aula Utama
    { id: 'chairs_left_row0', minX: -7.25, maxX: -3.35, minZ: -9.65, maxZ: -8.75, tag: 'chairs' },
    { id: 'chairs_left_row1', minX: -7.25, maxX: -3.35, minZ: -6.85, maxZ: -5.95, tag: 'chairs' },
    { id: 'chairs_left_row2', minX: -7.25, maxX: -3.35, minZ: -4.05, maxZ: -3.15, tag: 'chairs' },
    { id: 'chairs_left_row3', minX: -7.25, maxX: -3.35, minZ: -1.25, maxZ: -0.35, tag: 'chairs' },
    { id: 'chairs_left_row4', minX: -7.25, maxX: -3.35, minZ: 1.55, maxZ: 2.45, tag: 'chairs' },
    { id: 'chairs_right_row0', minX: 3.35, maxX: 7.25, minZ: -9.65, maxZ: -8.75, tag: 'chairs' },
    { id: 'chairs_right_row1', minX: 3.35, maxX: 7.25, minZ: -6.85, maxZ: -5.95, tag: 'chairs' },
    { id: 'chairs_right_row2', minX: 3.35, maxX: 7.25, minZ: -4.05, maxZ: -3.15, tag: 'chairs' },
    { id: 'chairs_right_row3', minX: 3.35, maxX: 7.25, minZ: -1.25, maxZ: -0.35, tag: 'chairs' },
    { id: 'chairs_right_row4', minX: 3.35, maxX: 7.25, minZ: 1.55, maxZ: 2.45, tag: 'chairs' },

    // Parked motorcycle parking-bay colliders (low height, doesn't block LOS!)
    { id: 'moto_bay_west_n', minX: -17.4, maxX: -8.8, minZ: 16.9, maxZ: 18.7, tag: 'motorcycle' },
    { id: 'moto_bay_west_s', minX: -16.4, maxX: -11.6, minZ: 20.5, maxZ: 22.3, tag: 'motorcycle' },
    { id: 'moto_bay_east_n', minX: 8.4, maxX: 17.0, minZ: 16.9, maxZ: 18.7, tag: 'motorcycle' },
    { id: 'moto_bay_east_s', minX: 10.2, maxX: 15.4, minZ: 20.5, maxZ: 22.3, tag: 'motorcycle' },

    // Catering crate cover island colliders in Zone 3
    { id: 'crates_sw', minX: -23.4, maxX: -21.1, minZ: 4.2, maxZ: 5.4, tag: 'crates' },
    { id: 'crates_ms', minX: -19.8, maxX: -18.6, minZ: 3.4, maxZ: 4.6, tag: 'crates' },
    { id: 'crates_w', minX: -25.8, maxX: -24.6, minZ: 0.6, maxZ: 2.9, tag: 'crates' },
    { id: 'crates_mn', minX: -20.2, maxX: -17.9, minZ: -9.2, maxZ: -8.0, tag: 'crates' },
    { id: 'crates_nw', minX: -25.8, maxX: -24.6, minZ: -11.4, maxZ: -10.2, tag: 'crates' },

    // VIP Lounge interior velvet rope barriers (guiding a fun stealth loop!)
    { id: 'vip_rope_north_divider', minX: 14.8, maxX: 19.6, minZ: -8.4, maxZ: -8.0, tag: 'vip_rope' },
    { id: 'vip_rope_south_divider', minX: 19.4, maxX: 25.0, minZ: 0.6, maxZ: 1.0, tag: 'vip_rope' },
  ],
  furniture: {
    chairs: buildHallChairs(),
    tentPillars: buildTentPillars(),
    blowerFans: [
      { x: -11.8, z: -8.0, rotationY: 0.9 },
      { x: -11.8, z: 8.2, rotationY: 2.3 },
      { x: 11.8, z: -7.5, rotationY: -0.9 },
      { x: 14.4, z: 8.8, rotationY: 2.5 },
    ],
    decorativeLamps: [
      { x: -7.5, y: 5.2, z: -13.0 },
      { x: 0, y: 5.4, z: -11.0 },
      { x: 7.5, y: 5.2, z: -13.0 },
      { x: -7.5, y: 5.2, z: -2.0 },
      { x: 0, y: 5.4, z: -2.0 },
      { x: 7.5, y: 5.2, z: -2.0 },
      { x: -7.5, y: 5.2, z: 7.0 },
      { x: 0, y: 5.4, z: 7.0 },
      { x: 19.8, y: 5.1, z: -11.0 },
      { x: 19.8, y: 5.1, z: 2.5 },
      { x: -19.8, y: 5.0, z: -11.0 },
      { x: -19.8, y: 5.0, z: 2.5 },
    ],
    velvetPosts: [
      // Flanking VIP Gated Doorway (x=13.0, z=-5.4..-1.8)
      { x: 12.6, z: -5.4 },
      { x: 12.6, z: -1.8 },
      // Interior VIP velvet divider north
      { x: 14.9, z: -8.2 },
      { x: 17.2, z: -8.2 },
      { x: 19.5, z: -8.2 },
      // Interior VIP velvet divider south
      { x: 19.5, z: 0.8 },
      { x: 22.2, z: 0.8 },
      { x: 24.9, z: 0.8 },
      // Prestige velvet stanchions framing the VIP Runway & Zuppa Soup Emas Pedestal
      { x: 19.6, z: -8.6 },
      { x: 19.6, z: -11.2 },
      { x: 19.6, z: -13.7 },
      { x: 21.8, z: -14.1 },
      { x: 24.0, z: -13.7 },
      { x: 24.0, z: -11.2 },
      { x: 24.0, z: -8.6 },
    ],
    velvetRopes: [
      { from: { x: 14.9, y: 0.82, z: -8.2 }, to: { x: 17.2, y: 0.82, z: -8.2 } },
      { from: { x: 17.2, y: 0.82, z: -8.2 }, to: { x: 19.5, y: 0.82, z: -8.2 } },
      { from: { x: 19.5, y: 0.82, z: 0.8 }, to: { x: 22.2, y: 0.82, z: 0.8 } },
      { from: { x: 22.2, y: 0.82, z: 0.8 }, to: { x: 24.9, y: 0.82, z: 0.8 } },
      { from: { x: 19.6, y: 0.82, z: -8.6 }, to: { x: 19.6, y: 0.82, z: -11.2 } },
      { from: { x: 19.6, y: 0.82, z: -11.2 }, to: { x: 19.6, y: 0.82, z: -13.7 } },
      { from: { x: 19.6, y: 0.82, z: -13.7 }, to: { x: 21.8, y: 0.82, z: -14.1 } },
      { from: { x: 21.8, y: 0.82, z: -14.1 }, to: { x: 24.0, y: 0.82, z: -13.7 } },
      { from: { x: 24.0, y: 0.82, z: -13.7 }, to: { x: 24.0, y: 0.82, z: -11.2 } },
      { from: { x: 24.0, y: 0.82, z: -11.2 }, to: { x: 24.0, y: 0.82, z: -8.6 } },
    ],
    hedges: buildPerimeterHedges(),
    motorcycles: buildParkedMotorcycles(),
    cateringCrates: buildCateringCrates(),
    outdoorTrees: buildOutdoorTrees(),
    interiorWalls: buildInteriorWalls(),
    organStage: { x: 9.8, z: 6.8, rotationY: -Math.PI * 0.72 },
    woLockers: [
      { x: -24.8, z: -18.5, rotationY: 0 },
      { x: -23.3, z: -18.5, rotationY: 0 },
      { x: -21.8, z: -18.5, rotationY: 0 },
    ],
    vipPedestal: { x: 21.8, z: -11.5 },
    partitions: [],
    extraTables: [
      // Catering Drink Counter between Sate & Rendang buffets in Zone 2
      {
        id: 'buffet_drink_counter',
        x: -11.4,
        z: -2.2,
        width: 0.95,
        depth: 1.65,
        height: 0.84,
        style: 'vip_gold',
      },
      // Zone 3 West Main Stainless Kitchen Counter (Tupperware Emak sits here!)
      {
        id: 'kitchen_prep_west',
        x: -24.6,
        z: -4.5,
        width: 1.3,
        depth: 4.8,
        height: 0.84,
        style: 'kitchen_prep',
      },
      // Zone 3 Center Stainless Kitchen Island (stealth cover!)
      {
        id: 'kitchen_island_mid',
        x: -19.5,
        z: -2.0,
        width: 1.35,
        depth: 3.6,
        height: 0.84,
        style: 'kitchen_prep',
      },
      // Zone 3 WO Locker Bench/Table (Name Tag Panitia sits here!)
      {
        id: 'wo_locker_table',
        x: -23.2,
        z: -15.6,
        width: 1.5,
        depth: 1.1,
        height: 0.82,
        style: 'kitchen_prep',
      },
      // Zone 4 VIP Lounge Clue Table (Undangan VIP Rahasia sits here!)
      {
        id: 'vip_clue_table',
        x: 22.2,
        z: 4.8,
        width: 1.3,
        depth: 1.8,
        height: 0.84,
        style: 'vip_gold',
      },
    ],
  },
  posSatpam: {
    center: { x: -18.8, y: 0, z: 13.2 },
    interiorBounds: { minX: -19.55, maxX: -17.55, minZ: 12.18, maxZ: 14.22 },
    cellSpawn: { x: -18.8, y: 0, z: 13.2 },
    dropOffPosition: { x: -15.5, y: 0, z: 13.2 },
    dropOffRadius: 1.75,
    gatePosition: { x: -17.15, y: 0, z: 13.2 },
    releasePosition: { x: -15.45, y: 0, z: 13.2 },
    gateFacingYaw: Math.PI / 2,
  },
  objectives: {
    targetZuppaCount: 1,
    targetFoodPlates: 1,
    targetKresekLoot: 1,
    timeLimitSeconds: 240,
  },
};

// ============================================================================
// PHASE 9: Distributed Penyusup spawn / respawn points (picked >= 14m from every Staff WO)
// ============================================================================
export interface MpSpawnPoint {
  id: string;
  area: string;
  position: { x: number; y: number; z: number };
}

export const MP_PENYUSUP_SPAWN_POINTS: readonly MpSpawnPoint[] = [
  { id: 'sp_parkiran_west', area: 'Parkiran', position: { x: -19.0, y: 0, z: 18.0 } },
  { id: 'sp_parkiran_east', area: 'Parkiran', position: { x: 19.0, y: 0, z: 18.0 } },
  { id: 'sp_aula_west', area: 'Aula West', position: { x: -7.6, y: 0, z: 3.0 } },
  { id: 'sp_aula_east', area: 'Aula East', position: { x: 9.0, y: 0, z: -2.0 } },
  { id: 'sp_behind_chairs_west', area: 'Behind Chairs', position: { x: -6.5, y: 0, z: -9.0 } },
  { id: 'sp_behind_chairs_east', area: 'Behind Chairs', position: { x: 6.5, y: 0, z: -10.0 } },
  { id: 'sp_buffet_corner', area: 'Buffet Corner', position: { x: -9.0, y: 0, z: -8.5 } },
  { id: 'sp_kitchen_side_south', area: 'Kitchen Side', position: { x: -17.0, y: 0, z: 3.0 } },
  { id: 'sp_kitchen_side_north', area: 'Kitchen Side', position: { x: -21.6, y: 0, z: -7.0 } },
  { id: 'sp_pelaminan_west', area: 'Pelaminan Flank', position: { x: -8.0, y: 0, z: -15.5 } },
  { id: 'sp_pelaminan_east', area: 'Pelaminan Flank', position: { x: 8.0, y: 0, z: -15.5 } },
  { id: 'sp_vip_south', area: 'VIP Lounge', position: { x: 21.0, y: 0, z: 2.0 } },
];

/** Aisle / prop spots Penyusup can target with the "Lempar Piring" fake noise lure */
export const MP_FAKE_NOISE_LURE_POINTS: readonly { x: number; z: number }[] = [
  { x: -8.0, z: 4.0 },
  { x: -8.0, z: -8.0 },
  { x: 8.5, z: 0.0 },
  { x: 8.5, z: -9.0 },
  { x: 0.0, z: 6.0 },
  { x: 0.0, z: -9.5 },
  { x: -17.0, z: 2.0 },
  { x: 18.0, z: 0.0 },
  { x: -19.0, z: -9.0 },
  { x: 4.0, z: 15.0 },
];