import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import {
  buildMergedParts,
  freezeStaticObject,
  mergeGeometriesNormalized,
  optimizeStaticModel,
} from '../src/utils/staticSceneOptimization.js';

function triangleCount(mesh) {
  const geo = mesh.geometry;
  return geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
}

test('freezeStaticObject disables matrixAutoUpdate and respects skipRoot', () => {
  const root = new Group();
  const child = new Group();
  const leaf = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  child.position.set(2, 3, 4);
  leaf.position.set(1, 0, 0);
  child.add(leaf);
  root.add(child);

  freezeStaticObject(root, { skipRoot: true });
  assert.equal(root.matrixAutoUpdate, true);
  assert.equal(child.matrixAutoUpdate, false);
  assert.equal(leaf.matrixAutoUpdate, false);
  assert.deepEqual(new Vector3().setFromMatrixPosition(leaf.matrixWorld).toArray(), [3, 3, 4]);

  freezeStaticObject(root);
  assert.equal(root.matrixAutoUpdate, false);
  leaf.geometry.dispose();
  leaf.material.dispose();
});

test('mergeGeometriesNormalized strips unmatched attributes such as tangent when merging', () => {
  const withTangent = new BoxGeometry(1, 1, 1);
  const count = withTangent.attributes.position.count;
  withTangent.setAttribute('tangent', new Float32BufferAttribute(new Float32Array(count * 4), 4));
  const plain = new BoxGeometry(1, 1, 1);

  const merged = mergeGeometriesNormalized([withTangent, plain]);
  assert.ok(merged);
  assert.ok(merged.attributes.position);
  assert.ok(merged.attributes.normal);
  assert.equal(merged.attributes.tangent, undefined);
  assert.equal(merged.index.count, withTangent.index.count + plain.index.count);

  withTangent.dispose();
  plain.dispose();
  merged.dispose();
});

test('optimizeStaticModel strips lines, merges by material/vertex color, and preserves triangle counts & mirrored winding', () => {
  const root = new Group();

  const redMat = new MeshStandardMaterial({ color: '#c02020', metalness: 0.4, roughness: 0.5 });
  const blueMat = new MeshStandardMaterial({ color: '#2050c0', metalness: 0.4, roughness: 0.5 });
  const glowMat = new MeshStandardMaterial({ color: '#ff5500', emissive: '#ff3300', emissiveIntensity: 1.5 });

  const box1 = new Mesh(new BoxGeometry(1, 1, 1), redMat);
  box1.position.set(-2, 0, 0);

  const box2 = new Mesh(new BoxGeometry(1, 1, 1), blueMat);
  box2.position.set(2, 0, 0);
  // Negative determinant scale to ensure winding order stays outward-facing.
  box2.scale.set(-1, 1, 1);

  const box3 = new Mesh(new BoxGeometry(1, 1, 1), glowMat);
  box3.position.set(0, 2, 0);

  const lines = new LineSegments(new BoxGeometry(1, 1, 1), new LineBasicMaterial());
  root.add(box1, box2, box3, lines);

  const expectedBounds = new Box3().setFromObject(box1).union(new Box3().setFromObject(box2)).union(new Box3().setFromObject(box3));
  const expectedTris = triangleCount(box1) + triangleCount(box2) + triangleCount(box3);

  const { group, geometries, materials } = optimizeStaticModel(root);
  assert.equal(group.children.length, 2);
  assert.equal(group.children.some(child => child.isLineSegments), false);

  const mergedTris = group.children.reduce((sum, child) => sum + triangleCount(child), 0);
  assert.equal(mergedTris, expectedTris);

  const actualBounds = new Box3().setFromObject(group);
  assert.ok(actualBounds.min.distanceTo(expectedBounds.min) < 1e-5);
  assert.ok(actualBounds.max.distanceTo(expectedBounds.max) < 1e-5);

  const vcBucket = group.children.find(child => child.material.vertexColors);
  assert.ok(vcBucket);
  assert.equal(triangleCount(vcBucket), triangleCount(box1) + triangleCount(box2));

  // Verify mirrored box2 preserved positive-oriented face normals after winding flip.
  const pos = vcBucket.geometry.attributes.position;
  const idx = vcBucket.geometry.index.array;
  const startTri = triangleCount(box1);
  let matchedCenterFace = false;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), ab = new Vector3(), ac = new Vector3(), cross = new Vector3(), center = new Vector3();
  for (let t = startTri; t < mergedTris; t++) {
    a.fromBufferAttribute(pos, idx[t * 3]);
    b.fromBufferAttribute(pos, idx[t * 3 + 1]);
    c.fromBufferAttribute(pos, idx[t * 3 + 2]);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    center.copy(a).add(b).add(c).divideScalar(3).sub(new Vector3(2, 0, 0));
    if (cross.dot(center) > 0) matchedCenterFace = true;
  }
  assert.ok(matchedCenterFace);

  box1.geometry.dispose();
  box2.geometry.dispose();
  box3.geometry.dispose();
  lines.geometry.dispose();
  lines.material.dispose();
  redMat.dispose();
  blueMat.dispose();
  glowMat.dispose();
  geometries.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
});

test('buildMergedParts collapses procedural meshes with identical shading into single draw call', () => {
  const boxGeo = new BoxGeometry(1, 1, 1);
  const cylGeo = new CylinderGeometry(0.4, 0.4, 0.2, 12);
  const matA = new MeshStandardMaterial({ color: '#111111', metalness: 0.25, roughness: 0.55 });
  const matB = new MeshStandardMaterial({ color: '#eeeeee', metalness: 0.25, roughness: 0.55 });

  const batch = buildMergedParts([
    { geometry: boxGeo, position: [-2, 1, 0], scale: [2, 2, 1], material: matA },
    { geometry: cylGeo, position: [2, 1, 0], rotation: [Math.PI / 2, 0, 0], material: matB },
  ]);

  assert.equal(batch.meshes.length, 1);
  assert.equal(batch.materials.length, 1);
  assert.equal(batch.meshes[0].material.vertexColors, true);

  boxGeo.dispose();
  cylGeo.dispose();
  matA.dispose();
  matB.dispose();
  batch.geometries.forEach(g => g.dispose());
  batch.materials.forEach(m => m.dispose());
});
