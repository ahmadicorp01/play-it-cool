import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface BatchOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const sharedMatteVertexMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.54,
  metalness: 0.04,
});

const sharedMetalVertexMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.25,
  metalness: 0.72,
});

const sharedDoubleSideMatteVertexMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.62,
  metalness: 0.04,
  side: THREE.DoubleSide,
});

const scratchColor = new THREE.Color();

/**
 * Prepares a BufferGeometry for safe merging:
 * - Converts to non-indexed
 * - Strips extra attributes (keeps only position, normal, uv, color)
 * - Applies world/local transform matrix
 * - Optionally fills a constant linear vertex color
 */
export function prepareGeometryForMerge(
  sourceGeo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  fillColor?: THREE.Color,
): THREE.BufferGeometry {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  geo.applyMatrix4(matrix);

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  const posAttr = geo.attributes.position;
  const count = posAttr.count;

  if (!geo.attributes.uv) {
    const uvs = new Float32Array(count * 2);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }

  if (fillColor) {
    const colors = new Float32Array(count * 3);
    const r = fillColor.r;
    const g = fillColor.g;
    const b = fillColor.b;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else if (!geo.attributes.color) {
    const colors = new Float32Array(count * 3);
    colors.fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  // Strip any unexpected attributes (e.g., tangent, uv1) so mergeGeometries never mismatches
  for (const attrName of Object.keys(geo.attributes)) {
    if (
      attrName !== 'position' &&
      attrName !== 'normal' &&
      attrName !== 'uv' &&
      attrName !== 'color'
    ) {
      geo.deleteAttribute(attrName);
    }
  }

  // Ensure all kept attributes are plain Float32 BufferAttributes
  if (!(geo.attributes.position instanceof THREE.BufferAttribute)) {
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(geo.attributes.position.array), 3),
    );
  }
  if (!(geo.attributes.normal instanceof THREE.BufferAttribute)) {
    geo.setAttribute(
      'normal',
      new THREE.BufferAttribute(new Float32Array(geo.attributes.normal.array), 3),
    );
  }
  if (!(geo.attributes.uv instanceof THREE.BufferAttribute)) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.uv.array), 2));
  }

  geo.clearGroups();
  return geo;
}

/**
 * Merges all static child meshes inside `sourceGroup` into 1..4 batched meshes:
 * - Opaque untextured matte meshes -> 1 vertex-colored Mesh
 * - Opaque untextured metallic meshes -> 1 vertex-colored Mesh
 * - Textured or transparent meshes -> merged per unique material
 *
 * Reduces complex multi-part props (60-250 meshes) down to 1-3 draw calls!
 */
export function batchStaticGroup(
  sourceGroup: THREE.Group,
  options: BatchOptions = {},
): THREE.Group {
  const castShadow = options.castShadow ?? false;
  const receiveShadow = options.receiveShadow ?? true;

  sourceGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(sourceGroup.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();

  const matteGeos: THREE.BufferGeometry[] = [];
  const matteDoubleGeos: THREE.BufferGeometry[] = [];
  const metalGeos: THREE.BufferGeometry[] = [];
  const customBuckets = new Map<
    string,
    { material: THREE.Material; geos: THREE.BufferGeometry[] }
  >();

  sourceGroup.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.visible) return;

    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat) return;

    relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);

    const std = mat as THREE.MeshStandardMaterial;
    const hasMap = Boolean(std.map);
    const isTransparent = Boolean(mat.transparent);
    const hasEmissive =
      std.emissive && (std.emissive.r > 0.01 || std.emissive.g > 0.01 || std.emissive.b > 0.01);

    if (!hasMap && !isTransparent && !hasEmissive && (std.isMeshStandardMaterial || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial)) {
      // Preserve existing vertex colors when re-batching an already-batched prop (e.g. GapuraJanur, Pelaminan)!
      const hasBakedVertexColors = Boolean(mat.vertexColors && mesh.geometry.attributes.color);
      const prepared = hasBakedVertexColors
        ? prepareGeometryForMerge(mesh.geometry, relMatrix)
        : prepareGeometryForMerge(
            mesh.geometry,
            relMatrix,
            scratchColor.copy(std.color ?? new THREE.Color(0xffffff)),
          );
      if ((std.metalness ?? 0) >= 0.42) {
        metalGeos.push(prepared);
      } else if (mat.side === THREE.DoubleSide) {
        matteDoubleGeos.push(prepared);
      } else {
        matteGeos.push(prepared);
      }
    } else {
      const mapId = std.map ? std.map.uuid : 'nomap';
      const key = `${mat.type}_${mapId}_${isTransparent ? 't' : 'o'}_${mat.side}_${std.color?.getHexString() ?? 'fff'}_${(std.opacity ?? 1).toFixed(2)}`;
      let bucket = customBuckets.get(key);
      if (!bucket) {
        bucket = { material: mat, geos: [] };
        customBuckets.set(key, bucket);
      }
      bucket.geos.push(prepareGeometryForMerge(mesh.geometry, relMatrix));
    }
  });

  const result = new THREE.Group();
  result.name = sourceGroup.name;

  if (matteGeos.length > 0) {
    const merged = mergeGeometries(matteGeos, false);
    matteGeos.forEach((g) => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, sharedMatteVertexMat);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      result.add(m);
    }
  }

  if (matteDoubleGeos.length > 0) {
    const merged = mergeGeometries(matteDoubleGeos, false);
    matteDoubleGeos.forEach((g) => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, sharedDoubleSideMatteVertexMat);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      result.add(m);
    }
  }

  if (metalGeos.length > 0) {
    const merged = mergeGeometries(metalGeos, false);
    metalGeos.forEach((g) => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, sharedMetalVertexMat);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      result.add(m);
    }
  }

  customBuckets.forEach(({ material, geos }) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, material);
      m.castShadow = castShadow && !material.transparent;
      m.receiveShadow = receiveShadow && !material.transparent;
      result.add(m);
    }
  });

  return result;
}

/**
 * Merges a small array of colored sub-geometries into a single vertex-colored
 * BufferGeometry ready for a 1-Draw-Call THREE.InstancedMesh.
 */
export function buildColoredInstancedGeometry(
  parts: Array<{
    geometry: THREE.BufferGeometry;
    color: THREE.ColorRepresentation;
    position?: [number, number, number];
    rotation?: [number, number, number];
    scale?: [number, number, number];
  }>,
): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } {
  const dummy = new THREE.Object3D();
  const geos: THREE.BufferGeometry[] = [];

  for (const part of parts) {
    dummy.position.set(...(part.position ?? [0, 0, 0]));
    dummy.rotation.set(...(part.rotation ?? [0, 0, 0]));
    dummy.scale.set(...(part.scale ?? [1, 1, 1]));
    dummy.updateMatrix();
    scratchColor.set(part.color);
    geos.push(prepareGeometryForMerge(part.geometry, dummy.matrix, scratchColor));
    part.geometry.dispose();
  }

  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge instanced part geometries');
  }
  return { geometry: merged, material: sharedMatteVertexMat };
}

export function getSharedMatteVertexMaterial(): THREE.MeshStandardMaterial {
  return sharedMatteVertexMat;
}
