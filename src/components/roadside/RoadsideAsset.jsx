import { memo, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { Box3, Color, DoubleSide, MeshPhysicalMaterial, Vector3 } from 'three';
import { optimizeStaticModel } from '../../utils/staticSceneOptimization';

const modelCache = new WeakMap();

function getCachedModel(scene, asset) {
  let byAsset = modelCache.get(scene);
  if (!byAsset) {
    byAsset = new Map();
    modelCache.set(scene, byAsset);
  }
  const key = `${asset.id ?? ''}:${asset.finish ?? ''}:${asset.height}`;
  let cached = byAsset.get(key);
  if (cached) return cached;

  const root = scene.clone(true);
  const materials = new Map();
  root.traverse(child => {
    if (!child.isMesh) return;
    const source = child.material;
    if (!source) return;
    if (!materials.has(source.uuid)) {
      const finish = asset.finish === 'cherry' && source.name === 'lambert3'
        ? new MeshPhysicalMaterial({ color: new Color('#751018'), side: DoubleSide,
          metalness: .12, roughness: .24, clearcoat: 1, clearcoatRoughness: .09 })
        : source.clone();
      materials.set(source.uuid, finish);
    }
    child.material = materials.get(source.uuid);
  });
  root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(root);
  root.scale.setScalar(asset.height / bounds.getSize(new Vector3()).y);
  root.updateMatrixWorld(true);
  bounds.setFromObject(root);
  const center = bounds.getCenter(new Vector3());
  root.position.set(-center.x, -bounds.min.y, -center.z);

  const optimized = optimizeStaticModel(root, { bakeVertexColors: false, stripLines: true, freezeMatrices: true });
  optimized.group.userData.ownedMaterials = [...materials.values(), ...optimized.materials];
  optimized.group.userData.ownedGeometries = optimized.geometries;
  byAsset.set(key, optimized.group);
  return optimized.group;
}

// A single loader keeps licensed GLBs reusable without coupling road scenery
// to the trunk UI. Source meshes and textures are retained; only the optional
// guitar finish and world-space presentation are adapted.
function RoadsideAsset({ asset }) {
  const { scene } = useGLTF(asset.modelPath);
  const model = useMemo(() => getCachedModel(scene, asset), [asset, scene]);
  return <primitive object={model} dispose={null} />;
}

export default memo(RoadsideAsset);
