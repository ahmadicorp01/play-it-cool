import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PropType } from '../types/game.types';
import {
  getKresekTexture,
  getNameTagTexture,
  getPastryTexture,
  getPelaminanPanelTexture,
  getTableclothTexture,
} from './ProceduralTextures';
import { batchStaticGroup } from './GeometryBatcher';

const propTemplateCache = new Map<PropType, THREE.Group>();

const SMALL_NO_SHADOW_PROPS = new Set<PropType>([
  'zuppa_soup_bowl',
  'food_plate',
  'sirup_glass',
  'name_tag_item',
  'kresek_loot',
]);

function enableShadows(object: THREE.Object3D): void {
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function mat(
  color: THREE.ColorRepresentation,
  roughness = 0.5,
  metalness = 0.05,
  map?: THREE.Texture,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    map: map ?? null,
  });
}

/**
 * Creates a smooth draped tablecloth body with organic gravity-pleated waves
 * (never a raw flat box).
 */
function createDrapedTablecloth(
  width: number,
  height: number,
  depth: number,
  clothMat: THREE.Material,
): THREE.Mesh {
  const radialSegs = 64;
  const heightSegs = 12;
  const geo = new THREE.CylinderGeometry(1, 1.04, height, radialSegs, heightSegs, true);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const cornerR = Math.min(width, depth) * 0.14;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const angle = Math.atan2(z, x);
    const tHeight = (height * 0.5 - y) / height; // 0 at top, 1 at bottom hem

    // Superellipse mapping for softly rounded rectangle cross-section
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const power = 6;
    const denom = Math.pow(
      Math.pow(Math.abs(cosA), power) + Math.pow(Math.abs(sinA), power),
      1 / power,
    );
    const sx = (cosA / denom) * (halfW - cornerR * 0.12);
    const sz = (sinA / denom) * (halfD - cornerR * 0.12);

    // Gentle fabric drape flare + organic vertical pleats increasing toward bottom hem
    const flare = 1 + tHeight * 0.055;
    const pleat =
      Math.sin(angle * 10) * 0.032 * tHeight * tHeight +
      Math.cos(angle * 6 + 0.5) * 0.018 * tHeight;

    const nx = Math.cos(angle);
    const nz = Math.sin(angle);

    pos.setXYZ(i, sx * flare + nx * pleat, y + height * 0.5, sz * flare + nz * pleat);
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, clothMat);
  return mesh;
}

/**
 * Helper to create a rounded tabletop slab + sleek metallic gold trim band.
 */
function createTableTopWithGoldTrim(
  width: number,
  depth: number,
  topY: number,
  topMat: THREE.Material,
  goldMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const topSlab = new THREE.Mesh(
    new RoundedBoxGeometry(width * 1.02, 0.08, depth * 1.02, 5, 0.035),
    topMat,
  );
  topSlab.position.y = topY;
  group.add(topSlab);

  const goldTrim = new THREE.Mesh(
    new RoundedBoxGeometry(width * 1.035, 0.052, depth * 1.035, 5, 0.022),
    goldMat,
  );
  goldTrim.position.y = topY - 0.04;
  group.add(goldTrim);

  return group;
}

/**
 * Helper: Sculpted metallic silver round chafing dish (pemanas prasmanan)
 * with open hinged dome lid, legs, handles, and Rendang or Sate inside!
 */
function createChafingDish(foodKind: 'rendang' | 'sate'): THREE.Group {
  const dish = new THREE.Group();
  const silverMat = mat(0xd0d4da, 0.24, 0.82);
  const darkSilverMat = mat(0x989ea8, 0.34, 0.75);

  // Lower warmer ring + burner cup
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 10, 24), silverMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.045;
  dish.add(baseRing);

  const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.045, 16), darkSilverMat);
  burner.position.y = 0.025;
  dish.add(burner);

  // 3 curved sleek stand legs
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.16, 6, 10), silverMat);
    leg.position.set(Math.cos(a) * 0.18, 0.1, Math.sin(a) * 0.18);
    leg.rotation.z = Math.cos(a) * 0.15;
    leg.rotation.x = -Math.sin(a) * 0.15;
    dish.add(leg);
  }

  // Round stainless bowl body (LatheGeometry)
  const bowlPts = [
    new THREE.Vector2(0.001, 0.08),
    new THREE.Vector2(0.12, 0.09),
    new THREE.Vector2(0.21, 0.15),
    new THREE.Vector2(0.23, 0.25),
    new THREE.Vector2(0.245, 0.27),
    new THREE.Vector2(0.215, 0.27),
    new THREE.Vector2(0.195, 0.17),
    new THREE.Vector2(0.001, 0.15),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 28), silverMat);
  dish.add(bowl);

  // Side ring handles
  for (const dir of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 16), silverMat);
    handle.position.set(dir * 0.245, 0.22, 0);
    handle.rotation.y = Math.PI / 2;
    dish.add(handle);
  }

  // Hinged open dome lid tilted back ~48°
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.27, -0.22);
  lidPivot.rotation.x = -0.82;

  const lidDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    silverMat,
  );
  lidDome.scale.set(1, 0.82, 1);
  lidDome.position.set(0, 0, 0.22);
  lidPivot.add(lidDome);

  const lidRim = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.014, 10, 28), silverMat);
  lidRim.rotation.x = Math.PI / 2;
  lidRim.position.set(0, 0.004, 0.22);
  lidPivot.add(lidRim);

  // Top handle arch on dome lid
  const topHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.012, 8, 16, Math.PI),
    silverMat,
  );
  topHandle.position.set(0, 0.19, 0.22);
  lidPivot.add(topHandle);

  dish.add(lidPivot);

  // Delicious Indonesian buffet food inside!
  if (foodKind === 'rendang') {
    const gravyMat = mat(0x6d3616, 0.22, 0.06);
    const meatMat = mat(0x5a2b12, 0.34, 0.04);
    const gravy = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.19, 0.04, 22), gravyMat);
    gravy.position.y = 0.235;
    dish.add(gravy);

    const offsets: Array<[number, number, number]> = [
      [-0.08, 0.265, 0.04],
      [0.05, 0.27, 0.06],
      [-0.02, 0.285, -0.04],
      [0.1, 0.26, -0.05],
      [-0.1, 0.26, -0.07],
      [0.01, 0.275, 0.1],
      [-0.05, 0.27, 0.09],
      [0.09, 0.27, 0.01],
    ];
    for (const [x, y, z] of offsets) {
      const chunk = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.052, 0.06, 3, 0.018), meatMat);
      chunk.position.set(x, y, z);
      chunk.rotation.set(x * 4, z * 5, y * 2);
      dish.add(chunk);
    }
  } else {
    // Sate Ayam skewers with peanut sauce!
    const sauceMat = mat(0x8a4c1d, 0.28, 0.05);
    const chickenMat = mat(0xa65f24, 0.38, 0.04);
    const stickMat = mat(0xdec08a, 0.65, 0.02);

    const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.19, 0.04, 22), sauceMat);
    sauce.position.y = 0.235;
    dish.add(sauce);

    for (let s = 0; s < 7; s++) {
      const skewer = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.32, 6), stickMat);
      stick.rotation.z = Math.PI / 2;
      skewer.add(stick);

      for (let c = 0; c < 4; c++) {
        const piece = new THREE.Mesh(
          new RoundedBoxGeometry(0.036, 0.032, 0.032, 2, 0.012),
          c % 2 === 0 ? chickenMat : mat(0x7d3f18, 0.36, 0.04),
        );
        piece.position.x = -0.09 + c * 0.042;
        skewer.add(piece);
      }

      const row = (s - 3) * 0.045;
      skewer.position.set(0.04, 0.265 + (s % 2) * 0.02, row);
      skewer.rotation.y = (s % 3 - 1) * 0.12;
      skewer.rotation.z = 0.14;
      dish.add(skewer);
    }
  }

  return dish;
}

/**
 * 1. BUFFET TABLE (MEJA_MAKANAN.jpeg)
 */
export function createBuffetTable(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_buffet_table';

  const clothMat = mat(0xffffff, 0.68, 0.02, getTableclothTexture());
  const creamTopMat = mat(0xf7f1e3, 0.52, 0.03);
  const goldMat = mat(0xd5aa4f, 0.26, 0.72);
  const plateMat = mat(0xfcfaf5, 0.18, 0.05);
  const silverMat = mat(0xd2d6dc, 0.22, 0.82);

  const tableW = 1.95;
  const tableH = 0.84;
  const tableD = 0.96;

  root.add(createDrapedTablecloth(tableW, tableH, tableD, clothMat));
  root.add(createTableTopWithGoldTrim(tableW, tableD, tableH, creamTopMat, goldMat));

  // Two stacks of glossy white ceramic plates on the left
  const plateProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.16, 0.022),
    new THREE.Vector2(0.145, 0.026),
    new THREE.Vector2(0.1, 0.01),
    new THREE.Vector2(0.001, 0.01),
  ];
  const plateGeo = new THREE.LatheGeometry(plateProfile, 24);

  const stackPositions: Array<[number, number, number]> = [
    [-0.68, tableH + 0.04, 0.11],
    [-0.62, tableH + 0.04, -0.18],
  ];
  stackPositions.forEach(([sx, sy, sz], stackIdx) => {
    const count = stackIdx === 0 ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(sx, sy + i * 0.024, sz);
      root.add(plate);
    }
  });

  // Two brushed-silver chafing dishes (Rendang & Sate)
  const rendangDish = createChafingDish('rendang');
  rendangDish.position.set(-0.08, tableH + 0.04, -0.05);
  root.add(rendangDish);

  const sateDish = createChafingDish('sate');
  sateDish.position.set(0.54, tableH + 0.04, -0.05);
  root.add(sateDish);

  // Serving spoon & tongs resting in front of dishes
  const spoonHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.16, 6, 8), silverMat);
  spoonHandle.rotation.z = Math.PI / 2;
  spoonHandle.rotation.y = 0.35;
  spoonHandle.position.set(-0.12, tableH + 0.055, 0.3);
  const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), silverMat);
  spoonBowl.scale.set(1.2, 0.4, 0.85);
  spoonBowl.position.set(-0.21, tableH + 0.055, 0.27);
  root.add(spoonHandle, spoonBowl);

  // Serving tongs in front of sate dish
  for (const offset of [-0.02, 0.02]) {
    const tong = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.16, 6, 8), silverMat);
    tong.rotation.z = Math.PI / 2;
    tong.rotation.y = -0.3 + offset * 4;
    tong.position.set(0.52, tableH + 0.055, 0.29 + offset);
    root.add(tong);
  }

  enableShadows(root);
  return root;
}

/**
 * 2. ZUPPA SOUP BOWL (ZUPA_SOUP.jpeg)
 */
export function createZuppaSoupBowl(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_zuppa_soup_bowl';

  const ceramicMat = mat(0xf6f1e6, 0.16, 0.06);
  const silverMat = mat(0xd0d4db, 0.2, 0.84);
  const pastryMat = mat(0xffffff, 0.52, 0.04, getPastryTexture());

  // Glossy porcelain saucer
  const saucerPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.14, 0),
    new THREE.Vector2(0.23, 0.034),
    new THREE.Vector2(0.245, 0.042),
    new THREE.Vector2(0.22, 0.048),
    new THREE.Vector2(0.13, 0.018),
    new THREE.Vector2(0.001, 0.016),
  ];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 16), ceramicMat);
  root.add(saucer);

  // Plump glossy porcelain soup bowl
  const bowlPts = [
    new THREE.Vector2(0.001, 0.02),
    new THREE.Vector2(0.11, 0.025),
    new THREE.Vector2(0.168, 0.095),
    new THREE.Vector2(0.165, 0.175),
    new THREE.Vector2(0.145, 0.215),
    new THREE.Vector2(0.125, 0.215),
    new THREE.Vector2(0.12, 0.14),
    new THREE.Vector2(0.001, 0.14),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 18), ceramicMat);
  root.add(bowl);

  // Cute chunky twin C-handles
  const handleGeo = new THREE.TorusGeometry(0.052, 0.016, 10, 14, Math.PI * 1.2);
  for (const dir of [-1, 1]) {
    const handle = new THREE.Mesh(handleGeo, ceramicMat);
    handle.position.set(dir * 0.165, 0.135, 0);
    handle.rotation.z = dir < 0 ? Math.PI * 0.4 : -Math.PI * 0.6;
    root.add(handle);
  }

  // Golden flaky puff pastry dome overflowing over bowl rim with wavy scalloped edge!
  const pastryGeo = new THREE.SphereGeometry(0.178, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const pos = pastryGeo.attributes.position;
  const pUv = pastryGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    // Scalloped wavy pastry overhang around bottom edge + subtle flaky facet bumps
    const edgeFactor = Math.max(0, 1 - y / 0.12);
    const scallop = Math.sin(angle * 8) * 0.016 * edgeFactor;
    const flakeBump = Math.sin(x * 38) * Math.cos(z * 38) * 0.007;
    const scaleR = r > 0.001 ? (r + scallop * 0.6 + flakeBump) / r : 1;
    const nx = x * scaleR;
    const ny = y * 0.78 - scallop * 0.8 + flakeBump;
    const nz = z * scaleR;
    pos.setXYZ(i, nx, ny, nz);
    // Top-down planar UV projection so radial crust glaze & X-score sit cleanly on top crown
    pUv.setXY(i, 0.5 + nx / 0.38, 0.5 + nz / 0.38);
  }
  pastryGeo.computeVertexNormals();

  const pastry = new THREE.Mesh(pastryGeo, pastryMat);
  pastry.position.y = 0.21;
  root.add(pastry);

  // Miniature silver spoon resting neatly on saucer
  const spoonGroup = new THREE.Group();
  spoonGroup.position.set(0.14, 0.044, 0.13);
  spoonGroup.rotation.y = 0.62;
  const spoonStem = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.14, 6, 8), silverMat);
  spoonStem.rotation.z = Math.PI / 2;
  spoonStem.position.x = 0.075;
  const spoonTip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), silverMat);
  spoonTip.scale.set(1.25, 0.36, 0.85);
  spoonTip.position.x = -0.01;
  spoonGroup.add(spoonStem, spoonTip);
  root.add(spoonGroup);

  enableShadows(root);
  return root;
}

/**
 * 3. RECEPTION GIFT BOX TABLE (MEJA_RESEPSIONIS.jpeg)
 */
export function createReceptionGiftBox(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_reception_gift_box';

  const clothMat = mat(0xffffff, 0.66, 0.02, getTableclothTexture());
  const creamTopMat = mat(0xf7f2e5, 0.5, 0.03);
  const goldMat = mat(0xd9ae52, 0.26, 0.72);
  const woodMat = mat(0x9a6439, 0.56, 0.06);

  const tableW = 1.62;
  const tableH = 0.82;
  const tableD = 0.86;

  root.add(createDrapedTablecloth(tableW, tableH, tableD, clothMat));

  const topSlab = new THREE.Mesh(
    new RoundedBoxGeometry(tableW * 1.02, 0.075, tableD * 1.02, 5, 0.032),
    creamTopMat,
  );
  topSlab.position.y = tableH;
  root.add(topSlab);

  // Gold scalloped drape swags along the front & sides (matching MEJA_RESEPSIONIS.jpeg!)
  const addSwag = (p0: THREE.Vector3, p1: THREE.Vector3, dip: number) => {
    const mid = p0.clone().lerp(p1, 0.5);
    mid.y -= dip;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.024, 10, false), goldMat);
    root.add(tube);
  };

  const frontZ = tableD * 0.525;
  const swagY = tableH - 0.015;
  // 3 front swags
  addSwag(new THREE.Vector3(-0.78, swagY, frontZ), new THREE.Vector3(-0.26, swagY, frontZ), 0.14);
  addSwag(new THREE.Vector3(-0.26, swagY, frontZ), new THREE.Vector3(0.26, swagY, frontZ), 0.14);
  addSwag(new THREE.Vector3(0.26, swagY, frontZ), new THREE.Vector3(0.78, swagY, frontZ), 0.14);
  // Side swags
  for (const dir of [-1, 1]) {
    addSwag(
      new THREE.Vector3(dir * 0.82, swagY, -0.4),
      new THREE.Vector3(dir * 0.82, swagY, 0.4),
      0.13,
    );
  }
  // Corner gold bow tassels
  for (const sx of [-0.79, 0.79]) {
    for (const sz of [-0.41, 0.41]) {
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), goldMat);
      knot.position.set(sx, swagY - 0.01, sz);
      root.add(knot);
      for (const r of [-0.18, 0.18]) {
        const ribbon = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.15, 6, 8), goldMat);
        ribbon.position.set(sx + r * 0.12, swagY - 0.11, sz);
        ribbon.rotation.z = r;
        root.add(ribbon);
      }
    }
  }

  // Open Hardcover Guestbook (Buku Tamu) on left side
  const bookGroup = new THREE.Group();
  bookGroup.position.set(-0.46, tableH + 0.048, 0.04);
  bookGroup.rotation.y = 0.12;
  const coverMat = mat(0x5c3c24, 0.58, 0.05);
  const pageMat = mat(0xfbf5e6, 0.72, 0.01);

  const cover = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.018, 0.28, 3, 0.006), coverMat);
  bookGroup.add(cover);
  for (const dir of [-1, 1]) {
    const page = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.028, 0.255, 3, 0.012), pageMat);
    page.position.set(dir * 0.098, 0.018, 0);
    page.rotation.z = -dir * 0.09;
    bookGroup.add(page);
  }
  root.add(bookGroup);

  // Glass & Wood Angpao Box (Kotak Amplop) center-right!
  const boxGroup = new THREE.Group();
  boxGroup.position.set(0.2, tableH + 0.04, -0.02);

  const bx = 0.5;
  const by = 0.36;
  const bz = 0.34;
  const rail = 0.032;

  // Solid wooden base
  const boxBase = new THREE.Mesh(new RoundedBoxGeometry(bx, 0.032, bz, 3, 0.008), woodMat);
  boxBase.position.y = 0.016;
  boxGroup.add(boxBase);

  // 4 vertical wooden corner posts
  for (const px of [-bx / 2 + rail / 2, bx / 2 - rail / 2]) {
    for (const pz of [-bz / 2 + rail / 2, bz / 2 - rail / 2]) {
      const post = new THREE.Mesh(new RoundedBoxGeometry(rail, by, rail, 2, 0.006), woodMat);
      post.position.set(px, by / 2, pz);
      boxGroup.add(post);

      // Shiny gold corner brackets top & bottom
      for (const py of [0.028, by - 0.028]) {
        const bracket = new THREE.Mesh(
          new RoundedBoxGeometry(rail * 1.45, 0.048, rail * 1.45, 2, 0.008),
          goldMat,
        );
        bracket.position.set(px, py, pz);
        boxGroup.add(bracket);
      }
    }
  }

  // Top frame rails around glass lid
  for (const pz of [-bz / 2 + rail / 2, bz / 2 - rail / 2]) {
    const hRail = new THREE.Mesh(new RoundedBoxGeometry(bx, rail, rail, 2, 0.006), woodMat);
    hRail.position.set(0, by - rail / 2, pz);
    boxGroup.add(hRail);
  }
  for (const px of [-bx / 2 + rail / 2, bx / 2 - rail / 2]) {
    const dRail = new THREE.Mesh(new RoundedBoxGeometry(rail, rail, bz, 2, 0.006), woodMat);
    dRail.position.set(px, by - rail / 2, 0);
    boxGroup.add(dRail);
  }

  // Transparent glossy glass panels (no transmission pass — keeps 60 FPS on Android!)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd9f1f4,
    roughness: 0.08,
    metalness: 0.14,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const glassBox = new THREE.Mesh(
    new RoundedBoxGeometry(bx - 0.03, by - 0.035, bz - 0.03, 2, 0.006),
    glassMat,
  );
  glassBox.position.y = by / 2;
  boxGroup.add(glassBox);

  // Envelope slot bar on top glass
  const slot = new THREE.Mesh(
    new RoundedBoxGeometry(0.18, 0.012, 0.022, 2, 0.004),
    mat(0x2e1e12, 0.8, 0.05),
  );
  slot.position.set(0, by - 0.006, 0);
  boxGroup.add(slot);

  // Cute Gold Padlock on front latch
  const padlock = new THREE.Group();
  padlock.position.set(0, by - 0.085, bz / 2 + 0.012);
  const lockBody = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.062, 0.026, 3, 0.008), goldMat);
  const lockShackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.02, 0.006, 8, 14, Math.PI),
    goldMat,
  );
  lockShackle.position.y = 0.032;
  padlock.add(lockBody, lockShackle);
  boxGroup.add(padlock);

  // Colorful pastel Angpao Envelopes piled inside the glass box!
  const envColors = [0xf2b5bf, 0xf7e4a8, 0xb8dde2, 0xf6d3c1, 0xe8c4e4, 0xf5e8c7];
  const envGeo = new RoundedBoxGeometry(0.145, 0.016, 0.095, 2, 0.004);
  for (let i = 0; i < 10; i++) {
    const env = new THREE.Mesh(envGeo, mat(envColors[i % envColors.length], 0.55, 0.02));
    env.position.set(
      ((i % 3) - 1) * 0.11 + Math.sin(i * 2.1) * 0.03,
      0.048 + Math.floor(i / 3) * 0.022,
      Math.cos(i * 1.7) * 0.065,
    );
    env.rotation.set(Math.sin(i) * 0.18, i * 0.72, Math.cos(i) * 0.16);
    boxGroup.add(env);
  }
  root.add(boxGroup);

  // Desk Pen Stand & angled black-and-gold pen on right front
  const penGroup = new THREE.Group();
  penGroup.position.set(0.57, tableH + 0.04, 0.22);
  const penBase = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.04, 0.11, 3, 0.01), woodMat);
  penBase.position.y = 0.02;
  const penHolder = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.04, 12), goldMat);
  penHolder.position.y = 0.05;
  const penBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.011, 0.2, 6, 10),
    mat(0x282624, 0.25, 0.2),
  );
  penBody.position.set(0.028, 0.155, -0.01);
  penBody.rotation.z = -0.28;
  const penRing = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.02, 10), goldMat);
  penRing.position.set(0.032, 0.17, -0.01);
  penRing.rotation.z = -0.28;
  penGroup.add(penBase, penHolder, penBody, penRing);
  root.add(penGroup);

  enableShadows(root);
  return root;
}

/**
 * Helper: Sculpted miniature stylized rose blossom for Pelaminan & Gapura Janur.
 */
function createStylizedRose(radius: number, colorHex: number): THREE.Group {
  const rose = new THREE.Group();
  const petalMat = mat(colorHex, 0.52, 0.03);
  const innerMat = mat(new THREE.Color(colorHex).offsetHSL(0, 0.06, -0.06), 0.48, 0.03);

  const bud = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.45, 10, 8), innerMat);
  rose.add(bud);

  const petalGeo = new THREE.SphereGeometry(radius * 0.48, 10, 8);
  petalGeo.scale(1.0, 0.65, 0.55);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(a) * radius * 0.56, Math.sin(a) * radius * 0.56, 0.01);
    petal.rotation.z = a + Math.PI / 2;
    rose.add(petal);
  }
  return rose;
}

/**
 * 4. PELAMINAN STAGE (PELAMINAN.jpeg)
 */
export function createPelaminanStage(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_pelaminan_stage';

  const creamMat = mat(0xf6f0e2, 0.46, 0.04);
  const sageMat = mat(0xa8c2af, 0.52, 0.04);
  const goldMat = mat(0xd8ae56, 0.25, 0.72);
  const leafMat = mat(0xb59c54, 0.52, 0.08);
  const greenLeafMat = mat(0x7ca168, 0.54, 0.04);
  const urnMat = mat(0xf0ece3, 0.34, 0.06);

  // Rounded D-shaped raised dais platform (smooth pill-edged shape!)
  const daisShape = new THREE.Shape();
  const dw = 1.65;
  const dd = 0.82;
  daisShape.moveTo(-dw + 0.35, -dd);
  daisShape.lineTo(dw - 0.35, -dd);
  daisShape.quadraticCurveTo(dw, -dd, dw, -dd + 0.35);
  daisShape.lineTo(dw, dd - 0.45);
  daisShape.quadraticCurveTo(dw, dd, dw - 0.45, dd);
  daisShape.lineTo(-dw + 0.45, dd);
  daisShape.quadraticCurveTo(-dw, dd, -dw, dd - 0.45);
  daisShape.lineTo(-dw, -dd + 0.35);
  daisShape.quadraticCurveTo(-dw, -dd, -dw + 0.35, -dd);

  const daisGeo = new THREE.ExtrudeGeometry(daisShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 4,
  });
  daisGeo.rotateX(Math.PI / 2);
  const dais = new THREE.Mesh(daisGeo, creamMat);
  dais.position.y = 0.265;
  root.add(dais);

  // Gold platform edge bands
  const trimGeo = new THREE.ExtrudeGeometry(daisShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.032,
    bevelSegments: 2,
  });
  trimGeo.rotateX(Math.PI / 2);
  const topTrim = new THREE.Mesh(trimGeo, goldMat);
  topTrim.position.y = 0.265;
  const botTrim = new THREE.Mesh(trimGeo, goldMat);
  botTrim.position.y = 0.055;
  root.add(topTrim, botTrim);

  // Front entrance step
  const step = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.13, 0.34, 4, 0.028), creamMat);
  step.position.set(0, 0.065, 0.88);
  const stepGold = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.03, 0.35, 3, 0.01), goldMat);
  stepGold.position.set(0, 0.115, 0.88);
  root.add(step, stepGold);

  const stageY = 0.29;

  // Layered Arched Backdrop at back of stage
  const archGroup = new THREE.Group();
  archGroup.position.set(0, stageY, -0.52);

  // Outer sage-green arch
  const outerArch = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.18, 16, 40, Math.PI),
    sageMat,
  );
  outerArch.position.y = 1.08;
  outerArch.scale.set(1, 1.05, 0.85);
  archGroup.add(outerArch);

  // Middle cream arch molding
  const midArch = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.08, 14, 36, Math.PI),
    creamMat,
  );
  midArch.position.set(0, 1.08, 0.05);
  midArch.scale.set(1, 1.05, 0.9);
  archGroup.add(midArch);

  // Inner sage backdrop panel with painted gold scrollwork!
  const panelShape = new THREE.Shape();
  panelShape.moveTo(-1.05, 0);
  panelShape.lineTo(-1.05, 1.08);
  panelShape.absarc(0, 1.08, 1.05, Math.PI, 0, true);
  panelShape.lineTo(1.05, 0);
  panelShape.closePath();

  const panelGeo = new THREE.ExtrudeGeometry(panelShape, { depth: 0.12, bevelEnabled: false });
  // Normalize UVs cleanly onto [0..1] for getPelaminanPanelTexture()
  const uv = panelGeo.attributes.uv;
  const pPos = panelGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (pPos.getX(i) + 1.05) / 2.1, pPos.getY(i) / 2.13);
  }
  const panel = new THREE.Mesh(panelGeo, mat(0xffffff, 0.56, 0.06, getPelaminanPanelTexture()));
  panel.position.z = -0.06;
  archGroup.add(panel);

  // Flanking cream & gold pilasters/columns
  for (const dir of [-1, 1]) {
    const col = new THREE.Mesh(new RoundedBoxGeometry(0.36, 1.24, 0.28, 3, 0.025), creamMat);
    col.position.set(dir * 1.18, 0.62, 0.02);
    archGroup.add(col);

    const colInset = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.92, 0.04, 2, 0.01), goldMat);
    colInset.position.set(dir * 1.18, 0.62, 0.155);
    archGroup.add(colInset);

    const colInner = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.84, 0.045, 2, 0.01), creamMat);
    colInner.position.set(dir * 1.18, 0.62, 0.16);
    archGroup.add(colInner);

    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.11, 0.34, 3, 0.02), creamMat);
    cap.position.set(dir * 1.18, 1.26, 0.02);
    archGroup.add(cap);
  }

  // Lush Peach-Pink Rose Floral Arch Garland curving across the top!
  const rosePalette = [0xf0b299, 0xe89a84, 0xf6c9b4, 0xebaa92];
  const flowerCount = 11;
  for (let i = 0; i < flowerCount; i++) {
    const t = i / (flowerCount - 1);
    const angle = Math.PI * 0.12 + t * Math.PI * 0.76;
    const rx = Math.cos(angle) * 1.24;
    const ry = 1.08 + Math.sin(angle) * 1.29;
    const size = 0.11 + Math.sin(t * Math.PI) * 0.065;

    const rose = createStylizedRose(size, rosePalette[i % rosePalette.length]);
    rose.position.set(rx, ry, 0.16);
    archGroup.add(rose);

    // Golden-olive leaf accents flanking each rose
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), leafMat);
      leaf.scale.set(0.55, 1.35, 0.25);
      leaf.position.set(rx + side * 0.1, ry - 0.03, 0.12);
      leaf.rotation.z = angle - Math.PI / 2 + side * 0.6;
      archGroup.add(leaf);
    }
  }
  root.add(archGroup);

  // Plush Bridal Loveseat Sofa (matching PELAMINAN.jpeg!)
  const sofa = new THREE.Group();
  sofa.position.set(0, stageY, -0.02);

  const velvetMat = mat(0xf7efe0, 0.62, 0.03);
  const cushionMat = mat(0xfdf7ea, 0.65, 0.02);
  const pillowGoldMat = mat(0xebd8ae, 0.58, 0.08);

  // Carved gold base rail & 4 cabriole legs
  const sofaBase = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.11, 0.58, 4, 0.035), goldMat);
  sofaBase.position.y = 0.18;
  sofa.add(sofaBase);

  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.15, 8, 12), goldMat);
      leg.position.set(lx, 0.09, lz);
      sofa.add(leg);
    }
  }

  // Twin plush seat cushions
  for (const cx of [-0.31, 0.31]) {
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.16, 0.54, 5, 0.065), cushionMat);
    seat.position.set(cx, 0.31, 0.02);
    sofa.add(seat);
  }

  // Curved tufted backrest + ornate gold crown frame
  const backrest = new THREE.Mesh(new RoundedBoxGeometry(1.24, 0.62, 0.18, 5, 0.08), velvetMat);
  backrest.position.set(0, 0.64, -0.2);
  sofa.add(backrest);

  const crownBump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), velvetMat);
  crownBump.scale.set(1.5, 0.8, 0.38);
  crownBump.position.set(0, 0.88, -0.2);
  sofa.add(crownBump);

  const goldArchTop = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.035, 10, 28, Math.PI),
    goldMat,
  );
  goldArchTop.scale.set(1.0, 0.45, 0.8);
  goldArchTop.position.set(0, 0.82, -0.18);
  sofa.add(goldArchTop);

  // Scrolled rolled armrests
  for (const dir of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.56, 18), velvetMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(dir * 0.67, 0.49, 0.0);
    sofa.add(arm);

    const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 18), goldMat);
    rosette.position.set(dir * 0.67, 0.49, 0.28);
    sofa.add(rosette);
  }

  // 4 cozy throw pillows
  const pillowGeo = new RoundedBoxGeometry(0.24, 0.24, 0.09, 4, 0.04);
  const pillowConfigs: Array<{ x: number; z: number; rotY: number; rotZ: number; gold: boolean }> = [
    { x: -0.46, z: -0.04, rotY: 0.4, rotZ: -0.15, gold: true },
    { x: -0.22, z: -0.07, rotY: 0.15, rotZ: 0.08, gold: false },
    { x: 0.22, z: -0.07, rotY: -0.15, rotZ: -0.08, gold: false },
    { x: 0.46, z: -0.04, rotY: -0.4, rotZ: 0.15, gold: true },
  ];
  for (const p of pillowConfigs) {
    const pil = new THREE.Mesh(pillowGeo, p.gold ? pillowGoldMat : cushionMat);
    pil.position.set(p.x, 0.48, p.z);
    pil.rotation.set(-0.22, p.rotY, p.rotZ);
    sofa.add(pil);
  }
  root.add(sofa);

  // Two Flanking Classical Floral Pedestal Urns
  const urnPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.15, 0),
    new THREE.Vector2(0.14, 0.06),
    new THREE.Vector2(0.07, 0.14),
    new THREE.Vector2(0.17, 0.28),
    new THREE.Vector2(0.21, 0.42),
    new THREE.Vector2(0.18, 0.45),
    new THREE.Vector2(0.001, 0.4),
  ];
  const urnGeo = new THREE.LatheGeometry(urnPts, 20);

  for (const dir of [-1, 1]) {
    const urnGroup = new THREE.Group();
    urnGroup.position.set(dir * 1.18, stageY, 0.26);

    const urn = new THREE.Mesh(urnGeo, urnMat);
    urnGroup.add(urn);

    // Lush dome of green foliage + peach roses + white blossoms
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), greenLeafMat);
    bush.scale.set(1.15, 0.78, 1.15);
    bush.position.y = 0.54;
    urnGroup.add(bush);

    for (let k = 0; k < 7; k++) {
      const a = (k * Math.PI * 2) / 7;
      const flw = createStylizedRose(0.075, k % 2 === 0 ? 0xf2b59c : 0xfff8ee);
      flw.position.set(Math.cos(a) * 0.18, 0.56 + (k % 2) * 0.07, Math.sin(a) * 0.18);
      flw.lookAt(Math.cos(a) * 0.6, 0.85, Math.sin(a) * 0.6);
      urnGroup.add(flw);
    }
    const topFlw = createStylizedRose(0.085, 0xf6c8b2);
    topFlw.position.set(0, 0.72, 0);
    topFlw.rotation.x = -Math.PI / 2;
    urnGroup.add(topFlw);

    root.add(urnGroup);
  }

  enableShadows(root);
  return root;
}

/**
 * 5. FOOD PLATE — Nasi, Rendang, Sayur Buncis, Kerupuk & Spoon (MAKANAN_DAN_MINUMAN.jpeg)
 */
export function createFoodPlate(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_food_plate';

  const plateMat = mat(0xf6f0e4, 0.2, 0.05);
  const riceMat = mat(0xfdfbf5, 0.72, 0.01);
  const gravyMat = mat(0x763b18, 0.24, 0.06);
  const meatMat = mat(0x612e13, 0.34, 0.05);
  const vegMat = mat(0x5a9638, 0.44, 0.03);
  const kerupukMat = mat(0xf2d179, 0.62, 0.02);
  const silverMat = mat(0xd0d4dc, 0.2, 0.84);

  // Smooth shallow ceramic plate (LatheGeometry)
  const platePts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.16, 0),
    new THREE.Vector2(0.26, 0.042),
    new THREE.Vector2(0.275, 0.048),
    new THREE.Vector2(0.245, 0.054),
    new THREE.Vector2(0.15, 0.024),
    new THREE.Vector2(0.001, 0.022),
  ];
  const plate = new THREE.Mesh(new THREE.LatheGeometry(platePts, 18), plateMat);
  root.add(plate);

  // Plump dome of textured white Nasi
  const riceGeo = new THREE.SphereGeometry(0.105, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const rPos = riceGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = rPos.getZ(i);
    const grain = (Math.sin(x * 110) * Math.cos(z * 110)) * 0.004;
    rPos.setXYZ(i, x + grain, y * 0.88 + grain, z + grain);
  }
  riceGeo.computeVertexNormals();
  const rice = new THREE.Mesh(riceGeo, riceMat);
  rice.position.set(-0.015, 0.026, -0.02);
  root.add(rice);

  // Savory brown rendang sauce puddle + glossy beef cubes
  const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.012, 16), gravyMat);
  sauce.scale.set(1.15, 1, 0.72);
  sauce.position.set(0.03, 0.03, 0.085);
  root.add(sauce);

  const cubeCoords: Array<[number, number, number]> = [
    [-0.045, 0.052, 0.1],
    [0.025, 0.055, 0.115],
    [0.09, 0.052, 0.085],
    [0.045, 0.058, 0.052],
    [0.11, 0.05, 0.025],
  ];
  for (const [x, y, z] of cubeCoords) {
    const beef = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.045, 0.054, 3, 0.014), meatMat);
    beef.position.set(x, y, z);
    beef.rotation.y = x * 8;
    root.add(beef);
  }

  // Fresh green Tumis Buncis sticks on left
  for (let i = 0; i < 6; i++) {
    const bean = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.075, 6, 8), vegMat);
    bean.rotation.z = Math.PI / 2 - 0.15;
    bean.rotation.y = 0.5 + i * 0.32;
    bean.position.set(-0.13 + (i % 2) * 0.02, 0.044 + (i % 3) * 0.012, 0.05 + (i - 2.5) * 0.016);
    root.add(bean);
  }

  // Wavy golden Kerupuk / Emping cracker leaning against rice
  const kerupuk = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.076, 0.018, 12), kerupukMat);
  kerupuk.scale.set(1.15, 1, 0.85);
  kerupuk.position.set(-0.125, 0.098, -0.09);
  kerupuk.rotation.set(0.85, 0.45, -0.35);
  root.add(kerupuk);

  // Curved silver spoon resting on right rim
  const spoonGroup = new THREE.Group();
  spoonGroup.position.set(0.16, 0.062, -0.01);
  spoonGroup.rotation.y = -0.35;
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.16, 6, 8), silverMat);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.095;
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), silverMat);
  bowl.scale.set(0.85, 0.36, 1.3);
  bowl.position.z = -0.015;
  spoonGroup.add(stem, bowl);
  root.add(spoonGroup);

  enableShadows(root);
  return root;
}

/**
 * 6. ES SIRUP COCOPANDAN GLASS (MAKANAN_DAN_MINUMAN.jpeg)
 */
export function createSirupGlass(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_sirup_glass';

  // Smooth slightly-bulged glass tumbler (LatheGeometry)
  const glassPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.085, 0),
    new THREE.Vector2(0.118, 0.075),
    new THREE.Vector2(0.122, 0.165),
    new THREE.Vector2(0.112, 0.245),
    new THREE.Vector2(0.102, 0.245),
    new THREE.Vector2(0.108, 0.16),
    new THREE.Vector2(0.098, 0.045),
    new THREE.Vector2(0.001, 0.03),
  ];
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6fb,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.LatheGeometry(glassPts, 16), glassMat);
  root.add(glass);

  // Translucent ruby-pink Es Sirup liquid
  const syrupMat = new THREE.MeshStandardMaterial({
    color: 0xe33b60,
    roughness: 0.14,
    metalness: 0.02,
    transparent: true,
    opacity: 0.84,
  });
  const syrup = new THREE.Mesh(new THREE.CylinderGeometry(0.103, 0.088, 0.175, 16), syrupMat);
  syrup.position.y = 0.12;
  root.add(syrup);

  // Floating translucent ice cubes inside
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xf7fbff,
    roughness: 0.16,
    metalness: 0.04,
    transparent: true,
    opacity: 0.72,
  });
  const iceGeo = new RoundedBoxGeometry(0.052, 0.052, 0.052, 3, 0.012);
  const iceConfigs: Array<[number, number, number, number]> = [
    [-0.032, 0.188, 0.022, 0.35],
    [0.034, 0.182, -0.02, -0.45],
    [0.005, 0.125, 0.03, 0.6],
    [-0.035, 0.085, -0.025, -0.25],
    [0.03, 0.095, 0.02, 0.5],
  ];
  for (const [x, y, z, rot] of iceConfigs) {
    const cube = new THREE.Mesh(iceGeo, iceMat);
    cube.position.set(x, y, z);
    cube.rotation.set(rot, rot * 1.4, rot * 0.7);
    root.add(cube);
  }

  // Crisp tilted white straw
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.29, 12),
    mat(0xfaf8f4, 0.34, 0.02),
  );
  straw.position.set(0.032, 0.18, 0.015);
  straw.rotation.z = -0.24;
  straw.rotation.x = 0.1;
  root.add(straw);

  enableShadows(root);
  return root;
}

/**
 * Helper: Sculpted woven Ketupat / Janur hanging ornament (JANUR.jpeg).
 */
function createKetupatOrnament(): THREE.Group {
  const ketupat = new THREE.Group();
  const janurYellowMat = mat(0xf2e846, 0.44, 0.04);
  const janurGreenMat = mat(0x74c636, 0.48, 0.04);

  // Hanging cord
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), janurGreenMat);
  cord.position.y = 0.14;
  ketupat.add(cord);

  // Plump woven diamond-ball ketupat body
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 1), janurYellowMat);
  body.scale.set(0.95, 1.15, 0.95);
  ketupat.add(body);

  // Woven criss-cross leaf rings
  for (const rotZ of [-0.45, 0.45]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.022, 8, 16), janurGreenMat);
    band.rotation.z = rotZ;
    band.rotation.y = Math.PI / 4;
    ketupat.add(band);
  }

  // 3 hanging tapered janur ribbon tails below
  for (const dx of [-0.055, 0, 0.055]) {
    const tail = new THREE.Mesh(
      new RoundedBoxGeometry(0.042, 0.3, 0.016, 2, 0.006),
      dx === 0 ? janurYellowMat : janurGreenMat,
    );
    tail.position.set(dx, -0.24, Math.abs(dx) * 0.2);
    tail.rotation.z = dx * 1.4;
    ketupat.add(tail);
  }

  return ketupat;
}

/**
 * 7. GAPURA JANUR — Iconic Indonesian Wedding Bamboo & Coconut-Leaf Archway (JANUR.jpeg)
 */
export function createGapuraJanur(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_gapura_janur';

  const bambooMat = mat(0xdba93c, 0.46, 0.05);
  const bambooNodeMat = mat(0x9a6f24, 0.54, 0.05);
  const janurYellowMat = mat(0xf4eb42, 0.42, 0.04);
  const janurGreenMat = mat(0x6bc234, 0.46, 0.04);
  const stoneMat = mat(0xc7b38e, 0.68, 0.03);
  const basketMat = mat(0xb8c94b, 0.52, 0.04);

  const halfSpan = 1.12;
  const pillarH = 1.56;

  // Twin bundled bamboo pillars + floral woven basket bases
  for (const dir of [-1, 1]) {
    const px = dir * halfSpan;

    // Beveled stone plinth base
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.14, 0.62, 3, 0.03), stoneMat);
    plinth.position.set(px, 0.07, 0);
    root.add(plinth);

    // Woven basket planter with hanging janur skirt fringes
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.24, 16), basketMat);
    basket.position.set(px, 0.25, 0);
    root.add(basket);

    const basketRim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.042, 10, 20), basketMat);
    basketRim.rotation.x = Math.PI / 2;
    basketRim.position.set(px, 0.37, 0);
    root.add(basketRim);

    // Hanging yellow-green janur leaf fringe around basket
    for (let f = 0; f < 12; f++) {
      const a = (f * Math.PI * 2) / 12;
      const fringe = new THREE.Mesh(
        new RoundedBoxGeometry(0.068, 0.24, 0.018, 2, 0.006),
        f % 2 === 0 ? janurYellowMat : janurGreenMat,
      );
      fringe.position.set(px + Math.cos(a) * 0.275, 0.23, Math.sin(a) * 0.275);
      fringe.rotation.y = -a + Math.PI / 2;
      fringe.rotation.x = -0.18;
      root.add(fringe);
    }

    // Pastel pink & cream flower cluster atop basket
    for (let b = 0; b < 7; b++) {
      const a = (b * Math.PI * 2) / 7;
      const flw = createStylizedRose(0.078, b % 2 === 0 ? 0xf2b4a4 : 0xfbf4e4);
      flw.position.set(px + Math.cos(a) * 0.21, 0.44, Math.sin(a) * 0.21);
      flw.lookAt(px + Math.cos(a) * 0.8, 0.72, Math.sin(a) * 0.8);
      root.add(flw);
    }

    // Bundle of 3 segmented bamboo culms per pillar
    const stalkOffsets: Array<[number, number]> = [
      [-0.08, 0.05],
      [0.08, 0.05],
      [0.0, -0.07],
    ];
    for (const [ox, oz] of stalkOffsets) {
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.062, pillarH, 14),
        bambooMat,
      );
      stalk.position.set(px + ox, 0.36 + pillarH / 2, oz);
      root.add(stalk);

      // Raised bamboo node rings
      for (let ny = 0.65; ny < 1.85; ny += 0.34) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.01, 6, 14), bambooNodeMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px + ox, ny, oz);
        root.add(ring);
      }
    }

    // Cross-lashed bamboo collar near top of pillar
    const collarY = 1.76;
    for (const cy of [collarY - 0.09, collarY + 0.09]) {
      const strap = new THREE.Mesh(
        new RoundedBoxGeometry(0.36, 0.048, 0.28, 3, 0.016),
        bambooMat,
      );
      strap.position.set(px, cy, 0);
      root.add(strap);
    }
    for (const rz of [-0.45, 0.45]) {
      const cross = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.26, 6, 8), bambooMat);
      cross.position.set(px, collarY, 0.13);
      cross.rotation.z = rz;
      root.add(cross);
    }

    // Protruding angled side bamboo branch + green leaves + hanging ketupat!
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.56, 12), bambooMat);
    branch.position.set(px + dir * 0.25, 1.98, 0);
    branch.rotation.z = -dir * 1.18;
    root.add(branch);

    // Upright green coconut leaf accents sprouting at arch spring
    const sprout = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.32, 6, 10), janurGreenMat);
    sprout.scale.set(0.65, 1, 0.3);
    sprout.position.set(px + dir * 0.16, 2.08, 0.03);
    sprout.rotation.z = -dir * 0.42;
    root.add(sprout);

    const sideKetupat = createKetupatOrnament();
    sideKetupat.position.set(px + dir * 0.44, 1.76, 0);
    root.add(sideKetupat);
  }

  // Semicircular bamboo arch core
  const archRadius = halfSpan;
  const archCenterY = 1.88;
  const archCore = new THREE.Mesh(
    new THREE.TorusGeometry(archRadius, 0.115, 14, 36, Math.PI),
    bambooMat,
  );
  archCore.position.y = archCenterY;
  root.add(archCore);

  // Overlapping bright yellow-green Janur leaf ribs wrapping the entire arch!
  const bladeCount = 25;
  for (let i = 0; i < bladeCount; i++) {
    const t = i / (bladeCount - 1);
    const angle = 0.08 + t * (Math.PI - 0.16);
    const ax = Math.cos(angle) * archRadius;
    const ay = archCenterY + Math.sin(angle) * archRadius;

    const leafRib = new THREE.Mesh(
      new RoundedBoxGeometry(0.085, 0.24, 0.32, 3, 0.025),
      i % 2 === 0 ? janurYellowMat : mat(0x8fd63b, 0.44, 0.04),
    );
    leafRib.position.set(ax, ay, 0);
    leafRib.rotation.z = angle - Math.PI / 2;
    root.add(leafRib);
  }

  // Center top bamboo binding X-straps
  for (const rz of [-0.38, 0.38]) {
    const tie = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.36, 6, 10), bambooMat);
    tie.position.set(0, archCenterY + archRadius, 0.14);
    tie.rotation.z = rz;
    root.add(tie);
  }

  // Inner curving janur leaf swags flanking the center ketupat
  for (const dir of [-1, 1]) {
    const swagCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, archCenterY + archRadius - 0.05, 0),
      new THREE.Vector3(dir * 0.48, archCenterY + 0.22, 0),
      new THREE.Vector3(dir * (halfSpan - 0.08), archCenterY + 0.16, 0),
    );
    const swag = new THREE.Mesh(
      new THREE.TubeGeometry(swagCurve, 18, 0.042, 8, false),
      janurYellowMat,
    );
    swag.scale.set(1, 1, 0.45);
    root.add(swag);
  }

  // Hero center Ketupat hanging under arch apex
  const centerKetupat = createKetupatOrnament();
  centerKetupat.position.set(0, archCenterY + archRadius - 0.48, 0);
  centerKetupat.scale.setScalar(1.1);
  root.add(centerKetupat);

  enableShadows(root);
  return root;
}

/**
 * 8. NAME TAG ITEM — Borrowed Panitia/VIP Lanyard Badge (Social-Stealth Disguise Prop)
 */
export function createNameTagItem(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_name_tag_item';

  const cardMat = mat(0xffffff, 0.32, 0.08, getNameTagTexture());
  const holderMat = mat(0x25334a, 0.44, 0.15);
  const clipMat = mat(0xcad0d8, 0.2, 0.85);
  const lanyardMat = mat(0xd8a846, 0.56, 0.12);

  // Protective dark navy badge sleeve + printed front card
  const sleeve = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.31, 0.024, 3, 0.01), holderMat);
  sleeve.position.y = 0.165;
  root.add(sleeve);

  const cardFace = new THREE.Mesh(new RoundedBoxGeometry(0.21, 0.275, 0.008, 2, 0.004), cardMat);
  cardFace.position.set(0, 0.165, 0.012);
  root.add(cardFace);

  const clip = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.06, 0.032, 2, 0.008), clipMat);
  clip.position.y = 0.335;
  root.add(clip);

  // Golden satin lanyard loop curving nicely up
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.36, 0),
    new THREE.Vector3(-0.14, 0.54, -0.04),
    new THREE.Vector3(0, 0.68, -0.07),
    new THREE.Vector3(0.14, 0.54, -0.04),
    new THREE.Vector3(0, 0.36, 0),
  ]);
  const lanyard = new THREE.Mesh(
    new THREE.TubeGeometry(strapCurve, 28, 0.015, 8, true),
    lanyardMat,
  );
  root.add(lanyard);

  enableShadows(root);
  return root;
}

/**
 * 9. KRESEK LOOT — Plump Red/White Striped Takeaway Plastic Bag Stuffed with Wedding Food!
 */
export function createKresekLoot(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'prop_kresek_loot';

  const bagMat = new THREE.MeshStandardMaterial({
    map: getKresekTexture(),
    roughness: 0.34,
    metalness: 0.04,
  });

  // Plump bulging lower bag stuffed with takeaway boxes
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 18), bagMat);
  body.scale.set(1.12, 0.92, 0.92);
  body.position.y = 0.2;
  root.add(body);

  // Subtle bulging takeaway box corner silhouettes inside
  const bulge = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.16, 0.25, 4, 0.05), bagMat);
  bulge.position.set(0, 0.17, 0);
  bulge.rotation.y = 0.18;
  root.add(bulge);

  // Pinched tied neck knot
  const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 0.1, 14), bagMat);
  knot.position.y = 0.38;
  root.add(knot);

  // Cute tied bunny-ear plastic bag handles
  for (const dir of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.13, 8, 12), bagMat);
    ear.scale.set(0.65, 1, 1.15);
    ear.position.set(dir * 0.085, 0.48, 0);
    ear.rotation.z = -dir * 0.52;
    root.add(ear);
  }

  enableShadows(root);
  return root;
}

/**
 * Data-driven dispatcher so MapBuilder / AssetShowcaseScene can spawn any PropType cleanly.
 * Automatically batches static sub-meshes into minimal draw calls and caches shared geometry templates.
 */
export function createProp(type: PropType): THREE.Group {
  let template = propTemplateCache.get(type);
  if (!template) {
    let raw: THREE.Group;
    switch (type) {
      case 'buffet_table':
        raw = createBuffetTable();
        break;
      case 'zuppa_soup_bowl':
        raw = createZuppaSoupBowl();
        break;
      case 'reception_gift_box':
        raw = createReceptionGiftBox();
        break;
      case 'pelaminan_stage':
        raw = createPelaminanStage();
        break;
      case 'food_plate':
        raw = createFoodPlate();
        break;
      case 'sirup_glass':
        raw = createSirupGlass();
        break;
      case 'gapura_janur':
        raw = createGapuraJanur();
        break;
      case 'name_tag_item':
        raw = createNameTagItem();
        break;
      case 'kresek_loot':
        raw = createKresekLoot();
        break;
    }
    const isSmall = SMALL_NO_SHADOW_PROPS.has(type);
    template = batchStaticGroup(raw, {
      castShadow: !isSmall,
      receiveShadow: !isSmall,
    });
    propTemplateCache.set(type, template);
  }
  return template.clone(true);
}
