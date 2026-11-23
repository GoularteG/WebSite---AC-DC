import { useLayoutEffect } from 'react';
import { Euler, Float32BufferAttribute, Group, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _position = new Vector3();
const _quaternion = new Quaternion();
const _euler = new Euler();
const _scale = new Vector3();
const _matrix = new Matrix4();

const round4 = value => Math.round((value ?? 0) * 1e4) / 1e4;

/**
 * Freeze local transforms in a static Three.js subtree while syncing world matrices once.
 */
export function freezeStaticObject(root, { skipRoot = false } = {}) {
  if (!root) return root;
  root.traverse(object => {
    if (skipRoot && object === root) return;
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  root.updateMatrixWorld(true);
  return root;
}

/**
 * Freeze a static React Three Fiber subtree ref after mount or dependency updates.
 */
export function useStaticSubtree(ref, deps = [], options = {}) {
  const { skipRoot = false } = options;
  useLayoutEffect(() => {
    if (ref.current) freezeStaticObject(ref.current, { skipRoot });
  }, [ref, skipRoot, ...deps]);
}

function normalizeAttributeToFloat32(attribute) {
  const { count, itemSize } = attribute;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    const base = i * itemSize;
    out[base] = attribute.getX(i);
    if (itemSize > 1) out[base + 1] = attribute.getY(i);
    if (itemSize > 2) out[base + 2] = attribute.getZ(i);
    if (itemSize > 3) out[base + 3] = attribute.getW(i);
  }
  return new Float32BufferAttribute(out, itemSize);
}

/**
 * Normalize geometry topology and attribute sets so Three's mergeGeometries merges reliably.
 */
export function mergeGeometriesNormalized(geometries) {
  if (!geometries || geometries.length === 0) return null;
  if (geometries.length === 1) {
    const single = geometries[0].clone();
    single.computeBoundingBox();
    single.computeBoundingSphere();
    return single;
  }

  const allIndexed = geometries.every(geo => Boolean(geo.index));
  const prepared = allIndexed
    ? geometries.map(geo => geo.clone())
    : geometries.map(geo => (geo.index ? geo.toNonIndexed() : geo.clone()));

  let commonNames = Object.keys(prepared[0].attributes);
  for (let i = 1; i < prepared.length; i++) {
    const attrs = prepared[i].attributes;
    commonNames = commonNames.filter(name => Boolean(attrs[name]));
  }
  if (!commonNames.includes('position')) {
    prepared.forEach(geo => geo.dispose());
    return null;
  }

  commonNames = commonNames.filter(name => {
    const itemSize = prepared[0].attributes[name].itemSize;
    return prepared.every(geo => geo.attributes[name].itemSize === itemSize);
  });

  const commonSet = new Set(commonNames);
  for (const geo of prepared) {
    for (const name of Object.keys(geo.attributes)) {
      if (!commonSet.has(name)) geo.deleteAttribute(name);
    }
  }

  for (const name of commonNames) {
    const first = prepared[0].attributes[name];
    const compatible = prepared.every(geo => {
      const attr = geo.attributes[name];
      return !attr.isInterleavedBufferAttribute &&
        attr.array.constructor === first.array.constructor &&
        attr.normalized === first.normalized &&
        attr.gpuType === first.gpuType;
    });
    if (!compatible) {
      for (const geo of prepared) {
        geo.setAttribute(name, normalizeAttributeToFloat32(geo.attributes[name]));
      }
    }
  }

  const merged = mergeGeometries(prepared, false);
  prepared.forEach(geo => geo.dispose());
  if (!merged) return null;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Write or multiply linear RGB vertex colors onto a BufferGeometry.
 */
export function bakeVertexColor(geometry, color) {
  const position = geometry.attributes.position;
  if (!position) return geometry;
  const count = position.count;
  const existing = geometry.attributes.color;
  const out = new Float32Array(count * 3);
  const { r, g, b } = color;

  if (existing) {
    for (let i = 0; i < count; i++) {
      const base = i * 3;
      out[base] = existing.getX(i) * r;
      out[base + 1] = existing.getY(i) * g;
      out[base + 2] = existing.getZ(i) * b;
    }
  } else {
    for (let i = 0; i < count; i++) {
      const base = i * 3;
      out[base] = r;
      out[base + 1] = g;
      out[base + 2] = b;
    }
  }
  geometry.setAttribute('color', new Float32BufferAttribute(out, 3));
  return geometry;
}

/**
 * Only bake static untextured opaque non-emissive MeshStandardMaterials into vertex colors.
 */
export function canBakeVertexColors(material) {
  if (!material || !material.isMeshStandardMaterial || material.isMeshPhysicalMaterial) return false;
  if (
    material.map || material.normalMap || material.roughnessMap || material.metalnessMap ||
    material.aoMap || material.emissiveMap || material.alphaMap || material.bumpMap ||
    material.displacementMap || material.lightMap || material.envMap
  ) {
    return false;
  }
  if (material.transparent || material.opacity !== 1 || material.alphaTest !== 0 || material.wireframe) {
    return false;
  }
  if (material.emissive && material.emissiveIntensity !== 0 &&
    (material.emissive.r !== 0 || material.emissive.g !== 0 || material.emissive.b !== 0)) {
    return false;
  }
  return true;
}

function flipGeometryWinding(geometry) {
  const index = geometry.index;
  if (index) {
    const arr = index.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
    return;
  }

  for (const name of Object.keys(geometry.attributes)) {
    const attr = geometry.attributes[name];
    const itemSize = attr.itemSize;
    for (let i = 0; i + 2 < attr.count; i += 3) {
      for (let k = 0; k < itemSize; k++) {
        const idx1 = (i + 1) * itemSize + k;
        const idx2 = (i + 2) * itemSize + k;
        if (attr.array) {
          const tmp = attr.array[idx1];
          attr.array[idx1] = attr.array[idx2];
          attr.array[idx2] = tmp;
        }
      }
    }
    attr.needsUpdate = true;
  }
}

/**
 * Clone a BufferGeometry and bake a world transform, reversing triangle winding if mirrored.
 */
export function applyWorldTransformSafe(geometry, matrixWorld) {
  const cloned = geometry.clone();
  cloned.applyMatrix4(matrixWorld);
  if (matrixWorld.determinant() < 0) flipGeometryWinding(cloned);
  return cloned;
}

function appendToBucket(buckets, key, geometry, material, castShadow, receiveShadow) {
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { geometries: [], material, castShadow, receiveShadow };
    buckets.set(key, bucket);
  }
  bucket.geometries.push(geometry);
}

function bakeBucketForPart({ geometry, matrixWorld, material, castShadow, receiveShadow, bakeVertexColors, buckets, vcMaterials }) {
  const transformed = applyWorldTransformSafe(geometry, matrixWorld);
  const shadowKey = `${castShadow ? 1 : 0}:${receiveShadow ? 1 : 0}`;

  if (bakeVertexColors && canBakeVertexColors(material)) {
    bakeVertexColor(transformed, material.color);
    const vcKey = `vc:${round4(material.metalness)}:${round4(material.roughness)}:${material.side}:${round4(material.envMapIntensity ?? 1)}:${material.flatShading ? 1 : 0}:${material.toneMapped ? 1 : 0}:${shadowKey}`;
    let vcMat = vcMaterials.get(vcKey);
    if (!vcMat) {
      vcMat = material.clone();
      vcMat.color.setRGB(1, 1, 1);
      vcMat.vertexColors = true;
      vcMaterials.set(vcKey, vcMat);
    }
    appendToBucket(buckets, vcKey, transformed, vcMat, castShadow, receiveShadow);
    return;
  }

  const matKey = `mat:${material.uuid}:${shadowKey}`;
  appendToBucket(buckets, matKey, transformed, material, castShadow, receiveShadow);
}

function finalizeBuckets(buckets) {
  const meshes = [];
  const geometries = [];
  for (const bucket of buckets.values()) {
    const merged = mergeGeometriesNormalized(bucket.geometries);
    bucket.geometries.forEach(geo => geo.dispose());
    if (!merged) continue;
    geometries.push(merged);
    meshes.push({
      geometry: merged,
      material: bucket.material,
      castShadow: bucket.castShadow,
      receiveShadow: bucket.receiveShadow,
    });
  }
  return { meshes, geometries };
}

/**
 * Flatten a static loaded model hierarchy by stripping hidden line overlays, baking compatible
 * materials, merging geometries by bucket, and freezing transform updates.
 */
export function optimizeStaticModel(root, { bakeVertexColors = true, stripLines = true, freezeMatrices = true } = {}) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const vcMaterials = new Map();
  const group = new Group();
  group.name = root.name ? `${root.name}-optimized` : 'optimized-static-model';

  root.traverseAncestors(() => {});
  const traverseVisible = object => {
    if (!object.visible) return;
    if (stripLines && object.isLineSegments) return;

    if (object.isMesh) {
      if (object.isSkinnedMesh || object.morphTargetInfluences?.length || Array.isArray(object.material) || !object.material || !object.geometry) {
        const standalone = object.clone();
        standalone.applyMatrix4(object.matrixWorld);
        if (freezeMatrices) {
          standalone.updateMatrix();
          standalone.matrixAutoUpdate = false;
        }
        group.add(standalone);
      } else {
        bakeBucketForPart({
          geometry: object.geometry,
          matrixWorld: object.matrixWorld,
          material: object.material,
          castShadow: Boolean(object.castShadow),
          receiveShadow: Boolean(object.receiveShadow),
          bakeVertexColors,
          buckets,
          vcMaterials,
        });
      }
    }

    for (const child of object.children) traverseVisible(child);
  };
  traverseVisible(root);

  const { meshes, geometries } = finalizeBuckets(buckets);
  for (const entry of meshes) {
    const mesh = new Mesh(entry.geometry, entry.material);
    mesh.castShadow = entry.castShadow;
    mesh.receiveShadow = entry.receiveShadow;
    if (freezeMatrices) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
    }
    group.add(mesh);
  }
  if (freezeMatrices) freezeStaticObject(group);

  return { group, geometries, materials: [...vcMaterials.values()] };
}

/**
 * Merge a static list of procedural parts into minimal draw calls grouped by material/shading.
 */
export function buildMergedParts(parts, { bakeVertexColors = true } = {}) {
  const buckets = new Map();
  const vcMaterials = new Map();

  for (const part of parts) {
    const [px = 0, py = 0, pz = 0] = part.position ?? [];
    const [rx = 0, ry = 0, rz = 0] = part.rotation ?? [];
    const [sx = 1, sy = 1, sz = 1] = part.scale ?? [];
    _position.set(px, py, pz);
    _euler.set(rx, ry, rz);
    _quaternion.setFromEuler(_euler);
    _scale.set(sx, sy, sz);
    _matrix.compose(_position, _quaternion, _scale);

    bakeBucketForPart({
      geometry: part.geometry,
      matrixWorld: _matrix,
      material: part.material,
      castShadow: Boolean(part.castShadow),
      receiveShadow: Boolean(part.receiveShadow),
      bakeVertexColors,
      buckets,
      vcMaterials,
    });
  }

  const { meshes, geometries } = finalizeBuckets(buckets);
  return { meshes, geometries, materials: [...vcMaterials.values()] };
}
