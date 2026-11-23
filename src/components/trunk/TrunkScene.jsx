import { SceneLoading, ScenePending } from '../loading/SceneLoading';
import SceneReady from '../loading/SceneReady';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, RoundedBox, useGLTF } from '@react-three/drei';
import { AdditiveBlending, Box3, CanvasTexture, CatmullRomCurve3, DoubleSide, Group, Mesh, RepeatWrapping, Shape, SRGBColorSpace, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { carAsset } from '../../data/assets';
import { optimizeStaticModel, useStaticSubtree } from '../../utils/staticSceneOptimization';
import BookModel from './BookModel';

RectAreaLightUniformsLib.init();
import GuitarModel from './GuitarModel';
import { InteriorCamera } from './TrunkCamera';
import { SelectableObject } from './ObjectSelection';

function useSurface(kind) {
  const texture=useMemo(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    const logo=(y,size,fill='#d22126',stroke='#e8ddd0')=>{
      ctx.save();ctx.textAlign='center';ctx.font=`italic 900 ${size}px Arial Black`;ctx.lineWidth=5;ctx.strokeStyle=stroke;ctx.fillStyle=fill;
      ctx.strokeText('AC/DC',256,y);ctx.fillText('AC/DC',256,y);ctx.restore();
    };
    if(kind==='carpet'){
      const img=ctx.createImageData(512,512),d=img.data;
      for(let p=0;p<d.length;p+=4){d[p]=48;d[p+1]=49;d[p+2]=54;d[p+3]=255;}
      for(let i=0;i<22000;i++){
        const x=(i*97)%512,y=(i*173+Math.floor(i/512)*31)%512;
        const w=i%7===0?2:1,h=i%3===0?4:2;
        const r=i%5===0?85:i%2?64:37,g=i%5===0?87:i%2?66:38,b=i%5===0?90:i%2?71:42;
        for(let dy=0;dy<h;dy++){
          const py=y+dy;if(py>=512)break;
          for(let dx=0;dx<w;dx++){
            const px=x+dx;if(px>=512)break;
            const idx=(py*512+px)*4;
            d[idx]=r;d[idx+1]=g;d[idx+2]=b;d[idx+3]=255;
          }
        }
      }
      ctx.putImageData(img,0,0);
      for(let i=0;i<28;i++){
        ctx.strokeStyle=i%3?'#191b2080':'#69686455';ctx.lineWidth=i%4===0?2:1;
        const x=(i*83)%512,y=(i*137)%512;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+18+(i%5)*8,y+5);ctx.stroke();
      }
    }else if(kind==='rubber'){
      ctx.fillStyle='#111214';ctx.fillRect(0,0,512,512);
      ctx.strokeStyle='#292b2e';ctx.lineWidth=18;
      for(let x=-512;x<1024;x+=46){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x-180,512);ctx.stroke();}
    }else if(kind==='black'){
      const glow=ctx.createRadialGradient(256,220,20,256,256,340);glow.addColorStop(0,'#222326');glow.addColorStop(1,'#020203');
      ctx.fillStyle=glow;ctx.fillRect(0,0,512,512);
      ctx.strokeStyle='#35363a';ctx.lineWidth=12;ctx.strokeRect(20,20,472,472);
      logo(238,100,'#161719','#56585b');
      ctx.textAlign='center';ctx.fillStyle='#c5c6c8';ctx.font='700 42px Georgia';ctx.fillText('BACK IN BLACK',256,330);
      ctx.fillStyle='#6f7074';ctx.font='18px Arial';ctx.fillText('1980',256,385);
    }else if(kind==='hell'){
      const fire=ctx.createLinearGradient(0,0,0,512);fire.addColorStop(0,'#171315');fire.addColorStop(.48,'#5e1717');fire.addColorStop(1,'#db6a27');
      ctx.fillStyle=fire;ctx.fillRect(0,0,512,512);
      ctx.strokeStyle='#e2c39b';ctx.lineWidth=8;ctx.strokeRect(18,18,476,476);
      logo(120,82);
      [-120,-60,0,60,120].forEach((x,i)=>{ctx.fillStyle=i===2?'#d7b080':'#171315';ctx.beginPath();ctx.arc(256+x,238+(i%2)*10,32,0,Math.PI*2);ctx.fill();ctx.fillRect(230+x,270+(i%2)*10,52,85);});
      ctx.fillStyle='#f2d3ad';ctx.textAlign='center';ctx.font='700 42px Georgia';ctx.fillText('HIGHWAY TO HELL',256,425);
      ctx.font='17px Arial';ctx.fillText('1979',256,462);
    }else if(kind==='razor'){
      const steel=ctx.createLinearGradient(0,0,512,512);steel.addColorStop(0,'#e6eaec');steel.addColorStop(.32,'#617080');steel.addColorStop(.64,'#d9dfe1');steel.addColorStop(1,'#778590');
      ctx.fillStyle=steel;ctx.fillRect(0,0,512,512);
      ctx.strokeStyle='#922126';ctx.lineWidth=9;ctx.strokeRect(18,18,476,476);
      logo(115,78,'#a91f25','#ebe6dc');
      ctx.fillStyle='#dfe5e7';ctx.strokeStyle='#334351';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(66,230);ctx.lineTo(446,165);ctx.lineTo(424,325);ctx.lineTo(86,370);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#8d1f24';ctx.textAlign='center';ctx.font='700 45px Georgia';ctx.fillText('THE RAZORS EDGE',256,430);
      ctx.fillStyle='#394650';ctx.font='17px Arial';ctx.fillText('1990',256,465);
    }else if(kind==='archive'){
      ctx.fillStyle='#dfd0b0';ctx.fillRect(0,0,512,512);
      ctx.fillStyle='#c8b894';ctx.fillRect(24,24,464,464);
      ctx.fillStyle='#e7d8b9';ctx.fillRect(35,35,442,442);
      ctx.strokeStyle='#7c251d';ctx.lineWidth=9;ctx.strokeRect(35,35,442,442);
      ctx.strokeStyle='#aa8250';ctx.lineWidth=3;ctx.strokeRect(51,51,410,410);
      ctx.textAlign='center';ctx.fillStyle='#9b1f1b';ctx.font='italic 900 70px Arial Black';ctx.fillText('AC/DC',256,126);
      ctx.fillStyle='#4c241d';ctx.font='20px Georgia';ctx.fillText('THE HIGHWAY ARCHIVES',256,173);
      ctx.fillStyle='#291d19';ctx.font='bold 62px Georgia';ctx.fillText('THE MAKING',256,280);ctx.fillText('OF',256,355);
      ctx.fillStyle='#9b1f1b';ctx.font='17px Georgia';ctx.fillText('BASTIDORES DE UMA VIAGEM  •  VOL. 01',256,427);
    }else{
      const data={
        ticket:{bg:'#ba9a68',ink:'#241b13',accent:'#8b1e1f',top:'ACϟDC',main:['WORLD TOUR','ADMIT ONE'],foot:'GENERAL ADMISSION · 1980'},
        setlist:{bg:'#d7d0bd',ink:'#25211d',accent:'#8b1e1f',top:'TONIGHT',main:['HIGHWAY','HELLS BELLS'],foot:'SET LIST · STAGE LEFT'},
        pass:{bg:'#c9bd9e',ink:'#191919',accent:'#a1251c',top:'BACKSTAGE',main:['ALL ACCESS','CREW'],foot:'LOAD IN · AFTER SHOW'},
        flyer:{bg:'#d0b796',ink:'#322019',accent:'#9a3320',top:'TONIGHT ONLY',main:['LET THERE','BE ROCK'],foot:'DOORS 7 PM · ADMIT ONE'},
      }[kind];
      ctx.fillStyle=data.bg;ctx.fillRect(0,0,512,512);
      ctx.strokeStyle=data.accent;ctx.lineWidth=10;ctx.strokeRect(18,18,476,476);
      ctx.textAlign='center';ctx.fillStyle=data.accent;ctx.font='700 50px Georgia';ctx.fillText(data.top,256,100);
      ctx.fillStyle=data.ink;ctx.font='700 58px Georgia';data.main.forEach((line,i)=>ctx.fillText(line,256,225+i*70));
      ctx.font='18px Arial';ctx.fillText(data.foot,256,453);
    }
    const result=new CanvasTexture(canvas);result.colorSpace=SRGBColorSpace;
    if(kind==='carpet'||kind==='rubber'){result.wrapS=result.wrapT=RepeatWrapping;result.repeat.set(kind==='carpet'?6:3,kind==='carpet'?4:2);}
    return result;
  },[kind]);
  useEffect(()=>()=>texture.dispose(),[texture]);return texture;
}

function MetalBar({position,args,rotation,color='#777b80'}) {
  return <RoundedBox position={position} rotation={rotation} args={args} radius={.035} smoothness={3} castShadow>
    <meshStandardMaterial color={color} metalness={.9} roughness={.22}/>
  </RoundedBox>;
}
function splitTrunkLidGeometry(geometry) {
  const pos = geometry.attributes.position;
  const indexAttr = geometry.index;
  if (!pos || !indexAttr) return null;
  const idx = indexAttr.array;
  const parent = new Int32Array(pos.count).fill(-1);
  const find = x => {
    let r = x;
    while (parent[r] >= 0) r = parent[r];
    while (x !== r) { const p = parent[x]; parent[x] = r; x = p; }
    return r;
  };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
  for (let i = 0; i < idx.length; i += 3) {
    union(idx[i], idx[i + 1]);
    union(idx[i + 1], idx[i + 2]);
  }
  const bounds = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const r = find(idx[i]);
    let b = bounds.get(r);
    if (!b) { b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity, tris: 0 }; bounds.set(r, b); }
    b.tris++;
    for (let k = 0; k < 3; k++) {
      const v = idx[i + k], x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x;
      if (y < b.minY) b.minY = y; if (y > b.maxY) b.maxY = y;
      if (z < b.minZ) b.minZ = z; if (z > b.maxZ) b.maxZ = z;
    }
  }
  const bodyIndices = [], lidIndices = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b1 = idx[i + 1], c = idx[i + 2];
    const b = bounds.get(find(a));
    const inLidBox = b.minX > 60.9 && b.maxX < 121.9 && b.minY > 189.1 && b.maxY < 230.45 && b.minZ > 34.45 && b.maxZ < 40.9;
    // Exclude cut-off hinge stubs and the disconnected inner wire loop from both meshes.
    const isHingeFrag = inLidBox && ((b.minX > 67.5 && b.maxX < 68.8) || (b.minX > 114.0 && b.maxX < 115.3));
    const isWireLoop = inLidBox && b.minX < 64.5 && b.maxX > 118.3 && b.minY > 196.8 && b.maxY < 227.7 && b.maxZ < 39.65 && b.tris <= 36;
    if (isHingeFrag || isWireLoop) continue;
    (inLidBox ? lidIndices : bodyIndices).push(a, b1, c);
  }
  if (!lidIndices.length) return null;
  const makeGeo = list => {
    const geo = geometry.clone();
    geo.setIndex(list);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  };
  return { body: makeGeo(bodyIndices), lid: makeGeo(lidIndices) };
}
function ChargerTrunkBody({taillightGlow}) {
  const gltf = useGLTF(carAsset.url);
  const groupRef = useRef();
  const model = useMemo(() => {
    const root = clone(gltf.scene);
    root.rotation.y = carAsset.rotationY;
    root.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(root);
    const size = bounds.getSize(new Vector3());
    root.scale.setScalar(carAsset.length / Math.max(size.x, size.z));
    root.updateMatrixWorld(true);
    const adjusted = new Box3().setFromObject(root);
    const center = adjusted.getCenter(new Vector3());
    root.position.set(-center.x, -adjusted.min.y - .091, -center.z);
    const materials = new Map();
    const lidMaterials = new Map();
    const geometries = [];
    const splits = [];
    root.traverse(object => {
      if (object.isLineSegments) object.visible = false;
      if (!object.isMesh) return;
      const tune = original => {
        if (materials.has(original)) return materials.get(original);
        const material = original.clone();
        if (['Charcoal', 'Color_008_1'].includes(material.name)) {
          material.color.set('#35393d'); material.metalness = .65; material.roughness = .25; material.side = DoubleSide;
        }
        if (material.name === 'Color_001') {
          material.color.set('#d8dde2'); material.metalness = .92; material.roughness = .14;
        }
        if (material.name === 'Translucent_Glass_Gray_1') {
          material.color.set('#303a40'); material.roughness = .12; material.opacity = .48; material.depthWrite = false;
        }
        if (material.name === 'Color_A06') {
          material.color.set('#ff2212'); material.emissive.set('#ff1405'); material.emissiveIntensity = 3.2; material.toneMapped = false;
        }
        if (material.name === 'Color_A16') {
          material.color.set('#d82414'); material.emissive.set('#8f1208'); material.emissiveIntensity = .7; material.toneMapped = false;
        }
        if (material.name === 'Color_B01') {
          material.emissive.set('#ff4500'); material.emissiveIntensity = 1.4; material.toneMapped = false;
        }
        if (material.name === 'Color_004') {
          material.emissive.set('#ffe2a8'); material.emissiveIntensity = .95;
        }
        material.envMapIntensity = material.name === 'Color_001' ? 1.6 : 1.3;
        materials.set(original, material);
        return material;
      };
      const isGlass = !Array.isArray(object.material) && object.material?.name === 'Translucent_Glass_Gray_1';
      object.castShadow = !isGlass;
      object.receiveShadow = true;
      object.material = Array.isArray(object.material) ? object.material.map(tune) : tune(object.material);
      if (!Array.isArray(object.material) && ['Charcoal', 'Color_008_1'].includes(object.material?.name)) {
        const split = splitTrunkLidGeometry(object.geometry);
        if (split) {
          object.geometry = split.body;
          let lidMaterial = lidMaterials.get(object.material);
          if (!lidMaterial) {
            lidMaterial = object.material.clone();
            lidMaterial.color.set('#2b2f34');
            lidMaterial.metalness = .2;
            lidMaterial.roughness = .78;
            lidMaterial.envMapIntensity = .32;
            lidMaterials.set(object.material, lidMaterial);
          }
          const lidMesh = new Mesh(split.lid, lidMaterial);
          lidMesh.castShadow = true;
          lidMesh.receiveShadow = true;
          splits.push({ parent: object.parent, lidMesh });
          geometries.push(split.body, split.lid);
        }
      }
    });
    const pivots = new Map();
    splits.forEach(({ parent, lidMesh }) => {
      let offset = pivots.get(parent);
      if (!offset) {
        const pivot = new Group();
        pivot.position.set(0, 194.5, 41.0);
        pivot.rotation.x = 1.54;
        offset = new Group();
        offset.position.set(0, -194.5, -41.0);
        pivot.add(offset);
        parent.add(pivot);
        pivots.set(parent, offset);
      }
      offset.add(lidMesh);
    });
    const optimized = optimizeStaticModel(root, { bakeVertexColors: true, stripLines: true, freezeMatrices: true });
    geometries.forEach(g => g.dispose());
    return {
      root: optimized.group,
      materials: [...materials.values(), ...lidMaterials.values(), ...optimized.materials],
      geometries: optimized.geometries,
    };
  }, [gltf.scene]);
  useEffect(() => () => {
    model.materials.forEach(m => m.dispose());
    model.geometries.forEach(g => g.dispose());
  }, [model]);
  useStaticSubtree(groupRef, [model]);
  return <group ref={groupRef} name="charger-original-trunk-body">
    <group position={[0, -3.535, -10.52]} scale={4.78}>
      <primitive object={model.root} dispose={null}/>
    </group>
    {[-1, 1].map(side => <group key={side} position={[side * 2.25, -.24, 1.58]}>
      <mesh position={[0, 0, .06]} rotation={[-.85, 0, 0]} renderOrder={2}><planeGeometry args={[3.22, .44]}/><meshBasicMaterial map={taillightGlow} transparent opacity={.78} blending={AdditiveBlending} depthWrite={false} toneMapped={false}/></mesh>
      <mesh position={[0, -.01, .08]} rotation={[-.85, 0, 0]} renderOrder={2}><planeGeometry args={[3.55, .64]}/><meshBasicMaterial map={taillightGlow} transparent opacity={.42} blending={AdditiveBlending} depthWrite={false} toneMapped={false}/></mesh>
      <mesh position={[0, -.18, .12]} rotation={[-Math.PI / 2 + .52, 0, 0]} renderOrder={2}><planeGeometry args={[3.0, .42]}/><meshBasicMaterial map={taillightGlow} transparent opacity={.42} blending={AdditiveBlending} depthWrite={false} toneMapped={false}/></mesh>
      <rectAreaLight position={[0, -.04, .18]} rotation={[.48, Math.PI, 0]} width={3.05} height={.22} intensity={3.6} color="#ff1e0c"/>
    </group>)}
  </group>;
}
function SpareTire() {
  const rubber=useSurface('rubber');
  return <group position={[1.84,.295,-1.04]} rotation={[-Math.PI/2,0,.08]} scale={.78}>
    <mesh castShadow receiveShadow><torusGeometry args={[.7,.25,22,72]}/><meshStandardMaterial map={rubber} color="#242528" roughness={.92}/></mesh>
    {[.54,.6,.66,.72,.78,.84].map((r,i)=><mesh key={r} position={[0,0,.02+i*.004]}><torusGeometry args={[r,.014,8,72]}/><meshStandardMaterial color="#090a0b" roughness={1}/></mesh>)}
    <mesh position={[0,0,.08]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.39,.39,.17,32]}/><meshStandardMaterial color="#777c82" metalness={.88} roughness={.23}/></mesh>
    <mesh position={[0,0,.18]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.13,.18,.11,20]}/><meshStandardMaterial color="#b4b0a6" metalness={.9} roughness={.18}/></mesh>
    {Array.from({length:5},(_,i)=>{const a=i*Math.PI*.4;return <mesh key={i} position={[Math.cos(a)*.26,Math.sin(a)*.26,.18]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.045,.045,.1,10]}/><meshStandardMaterial color="#2d3034" metalness={.8}/></mesh>;})}
    {/* Factory Mopar J-bolt hold-down stud & wing nut */}
    <mesh position={[0,0,.26]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.024,.024,.14,12]}/><meshStandardMaterial color="#8d9298" metalness={.9} roughness={.25}/></mesh>
    <MetalBar position={[0,0,.28]} args={[.22,.038,.055]} color="#aeb4bc"/>
  </group>;
}
function TrunkHinges() {
  const curve = useMemo(() => new CatmullRomCurve3([
    new Vector3(0, .56, -1.78),
    new Vector3(0, .82, -1.56),
    new Vector3(0, 1.25, -1.48),
    new Vector3(0, 1.72, -1.56),
    new Vector3(0, 2.10, -1.62),
  ]), []);
  return <group>
    {[-1, 1].map(side => <group key={side} position={[side * 2.54, 0, 0]}>
      <mesh castShadow receiveShadow><tubeGeometry args={[curve, 28, .052, 12, false]}/><meshStandardMaterial color="#7c828a" metalness={.85} roughness={.25}/></mesh>
      <MetalBar position={[0, .56, -1.78]} args={[.16, .16, .14]} color="#5c6168"/>
      <MetalBar position={[0, 2.06, -1.62]} args={[.16, .28, .12]} color="#5c6168"/>
    </group>)}
  </group>;
}
function TrunkInterior() {
  const groupRef=useRef();
  const carpet=useSurface('carpet');
  const taillightGlow=useMemo(()=>{
    const w=256,h=64,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h),d=img.data;
    const bw=.78,bh=.36;
    for(let py=0;py<h;py++){
      const v=(py/(h-1))*2-1,dy=Math.max(0,Math.abs(v)-bh)/(1-bh);
      for(let px=0;px<w;px++){
        const u=(px/(w-1))*2-1,dx=Math.max(0,Math.abs(u)-bw)/(1-bw);
        const halo=Math.exp(-(dx*dx+dy*dy)*2.8);
        const core=Math.max(0,1-Math.max(0,Math.abs(u)-(bw-.04))/.14)*Math.max(0,1-Math.max(0,Math.abs(v)-(bh-.06))/.22);
        const c=Math.min(1,halo*.75+core),i=(py*w+px)*4;
        d[i]=255;d[i+1]=Math.round(28*halo+105*core);d[i+2]=Math.round(10*halo+42*core);d[i+3]=Math.round(255*c*.96);
      }
    }
    ctx.putImageData(img,0,0);
    const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace;return tex;
  },[]);
  useEffect(()=>()=>taillightGlow.dispose(),[taillightGlow]);
  useStaticSubtree(groupRef);
  return <group ref={groupRef}>
    <ChargerTrunkBody taillightGlow={taillightGlow}/>
    <RoundedBox args={[6.68,.12,3.6]} position={[0,.04,-.06]} radius={.04} smoothness={4} receiveShadow><meshStandardMaterial map={carpet} color="#858487" roughness={1}/></RoundedBox>
    <RoundedBox position={[0,.395,-1.86]} args={[6.6,.83,.12]} radius={.05} smoothness={3} receiveShadow><meshStandardMaterial map={carpet} color="#4e4f54" roughness={1}/></RoundedBox>
    <MetalBar position={[0,.82,-1.82]} args={[6.2,.055,.07]} color="#141619"/>
    {[-1,1].map(side=><group key={side}>
      <RoundedBox position={[side*3.31,.16,-.06]} args={[.14,.36,3.58]} radius={.05} smoothness={3} receiveShadow><meshStandardMaterial map={carpet} color="#4e4f54" roughness={1}/></RoundedBox>
      <RoundedBox position={[side*3.04,.16,-.74]} args={[.54,.36,1.88]} radius={.14} smoothness={6} castShadow receiveShadow><meshStandardMaterial map={carpet} color="#78787c" roughness={1}/></RoundedBox>
      <MetalBar position={[side*2.32,.23,1.78]} rotation={[0,side*.04,0]} args={[2.1,.07,.1]} color="#202327"/>
    </group>)}
    <RoundedBox position={[0,.11,1.74]} args={[6.68,.26,.1]} radius={.04} smoothness={3} receiveShadow><meshStandardMaterial map={carpet} color="#4e4f54" roughness={1}/></RoundedBox>
    <MetalBar position={[0,.23,1.84]} args={[2.6,.07,.12]} color="#202327"/>
    <MetalBar position={[0,.255,1.79]} args={[6.4,.055,.075]} color="#101114"/>
    <TrunkHinges/>
    <group position={[0,.235,1.83]}>
      <MetalBar position={[0,0,0]} args={[.36,.09,.1]} color="#9da2a8"/>
      <mesh position={[0,.02,0]}><boxGeometry args={[.14,.07,.07]}/><meshStandardMaterial color="#0e1013" roughness={.8}/></mesh>
      <MetalBar position={[0,.04,-.02]} args={[.05,.07,.06]} color="#cfd3d7"/>
    </group>
    <SpareTire/>
  </group>;
}
function AlbumCase({kind,position,rotation}) {
  const cover=useSurface(kind);
  return <group position={position} rotation={rotation}>
    <RoundedBox args={[1.18,.09,1.18]} radius={.025} smoothness={3} castShadow><meshStandardMaterial color="#d9dde0" transparent opacity={.38} roughness={.12} metalness={.15}/></RoundedBox>
    <mesh position={[0,.052,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[1.08,1.08]}/><meshStandardMaterial map={cover} roughness={.38}/></mesh>
    <MetalBar position={[-.54,.07,0]} args={[.035,.06,1.05]} color="#afb4b8"/>
  </group>;
}
function AlbumsObject() {
  const groupRef=useRef();
  useStaticSubtree(groupRef);
  return <group ref={groupRef}>
    <AlbumCase kind="black" position={[-.72,.045,-.52]} rotation={[0,-.08,0]}/>
    <AlbumCase kind="hell" position={[.76,.045,.14]} rotation={[0,.09,0]}/>
    <AlbumCase kind="razor" position={[-.62,.045,.88]} rotation={[0,-.06,0]}/>
  </group>;
}
function PaperCard({kind,position,rotation=[0,0,0],size=[.72,1.05]}) {
  const texture=useSurface(kind);
  return <group position={position} rotation={rotation}>
    <mesh castShadow><boxGeometry args={[size[0],.025,size[1]]}/><meshStandardMaterial color="#a89d88" roughness={.9}/></mesh>
    <mesh position={[0,.014,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[size[0]*.96,size[1]*.96]}/><meshStandardMaterial map={texture} roughness={.82}/></mesh>
    <mesh position={[0,.02,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.012,size[1]*.94]}/><meshBasicMaterial color="#766c5c" transparent opacity={.45}/></mesh>
  </group>;
}
function CassetteTape({position,rotation=[0,0,0],scale=1.22}) {
  return <group position={position} rotation={rotation} scale={scale}>
    <RoundedBox position={[0,.024,0]} args={[.48,.048,.3]} radius={.014} smoothness={3} castShadow><meshStandardMaterial color="#1b1c20" roughness={.55} metalness={.2}/></RoundedBox>
    <mesh position={[0,.05,-.02]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.41,.18]}/><meshStandardMaterial color="#e49a52" roughness={.75}/></mesh>
    <mesh position={[0,.051,-.07]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.38,.045]}/><meshBasicMaterial color="#9b201d"/></mesh>
    <mesh position={[0,.052,-.02]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.24,.065]}/><meshStandardMaterial color="#121316" roughness={.4}/></mesh>
    {[-.085,.085].map(x=><mesh key={x} position={[x,.053,-.02]}><cylinderGeometry args={[.026,.026,.008,16]}/><meshStandardMaterial color="#e6dec8" roughness={.5}/></mesh>)}
  </group>;
}
function Drumsticks({position,rotation=[0,0,0]}) {
  const sticks=[
    {pos:[0,.038,0],rot:[0,.26,Math.PI/2]},
    {pos:[.02,.088,.02],rot:[.02,-.3,Math.PI/2]},
  ];
  return <group position={position} rotation={rotation}>
    {sticks.map((s,i)=><group key={i} position={s.pos} rotation={s.rot}>
      <mesh castShadow receiveShadow><cylinderGeometry args={[.024,.035,1.16,16]}/><meshStandardMaterial color="#e8c285" roughness={.42}/></mesh>
      <mesh position={[0,-.35,0]} castShadow><cylinderGeometry args={[.037,.037,.36,16]}/><meshStandardMaterial color="#a81e1b" roughness={.55}/></mesh>
      {[-.18,-.51].map(y=><mesh key={y} position={[0,y,0]}><cylinderGeometry args={[.038,.038,.026,16]}/><meshBasicMaterial color="#f0e7d5"/></mesh>)}
      <mesh position={[0,.35,0]}><cylinderGeometry args={[.026,.028,.04,14]}/><meshBasicMaterial color="#1f1916"/></mesh>
      <mesh position={[0,.59,0]} scale={[1,1.45,1]} castShadow><sphereGeometry args={[.031,14,12]}/><meshStandardMaterial color="#f4d89e" roughness={.38}/></mesh>
    </group>)}
  </group>;
}
function Picks() {
  const pick=useMemo(()=>{
    const shape=new Shape();
    shape.moveTo(0,-.2);
    shape.bezierCurveTo(-.12,-.1,-.18,.13,-.11,.18);
    shape.bezierCurveTo(-.04,.23,.04,.23,.11,.18);
    shape.bezierCurveTo(.18,.13,.12,-.1,0,-.2);
    return shape;
  },[]);
  return <group>
    {[
      [-.09,.03,-.06,'#9e2924'],[.04,.035,.04,'#d7b05c'],[.12,.03,-.05,'#252428'],
    ].map(([x,y,z,color],i)=><mesh key={i} position={[x,y,z]} rotation={[-Math.PI/2,0,i*.45]} scale={.55} castShadow>
      <shapeGeometry args={[pick,12]}/><meshPhysicalMaterial color={color} roughness={.35} clearcoat={.65} side={DoubleSide}/>
    </mesh>)}
  </group>;
}
function Memorabilia() {
  const groupRef=useRef();
  useStaticSubtree(groupRef);
  return <group ref={groupRef}>
    <PaperCard kind="setlist" position={[-1.92,.114,.28]} rotation={[0,.12,0]} size={[.56,.8]}/>
    <CassetteTape position={[-1.14,.103,.14]} rotation={[0,.24,0]}/>
    <Drumsticks position={[-1.18,.103,1.02]} rotation={[0,Math.PI/2+.08,0]}/>
    <PaperCard kind="ticket" position={[1.76,.114,.08]} rotation={[0,.14,0]} size={[.42,.64]}/>
    <PaperCard kind="pass" position={[2.7,.114,1.26]} rotation={[0,-.12,0]} size={[.5,.72]}/>
    <group position={[1.92,.105,1.48]}><Picks/></group>
  </group>;
}
function CablePlug({position,rotation=[0,0,0]}) {
  return <group position={position} rotation={rotation}>
    {/* Rubber strain relief boot wrapping directly around cable endpoint at x=0 */}
    <mesh position={[0,0,0]} rotation={[0,0,Math.PI/2]} castShadow><cylinderGeometry args={[.034,.042,.11,14]}/><meshStandardMaterial color="#18191c" roughness={.65}/></mesh>
    {/* Knurled chrome P10 barrel */}
    <mesh position={[.115,0,0]} rotation={[0,0,Math.PI/2]} castShadow><cylinderGeometry args={[.044,.044,.13,16]}/><meshStandardMaterial color="#c6cbd0" metalness={.9} roughness={.2}/></mesh>
    {/* Red collar ring */}
    <mesh position={[.06,0,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.045,.045,.022,16]}/><meshBasicMaterial color="#a81e1b"/></mesh>
    {/* P10 1/4" jack shaft & tip */}
    <mesh position={[.235,0,0]} rotation={[0,0,Math.PI/2]} castShadow><cylinderGeometry args={[.018,.018,.12,12]}/><meshStandardMaterial color="#e2c675" metalness={.92} roughness={.16}/></mesh>
    <mesh position={[.27,0,0]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.019,.019,.018,12]}/><meshBasicMaterial color="#151618"/></mesh>
    <mesh position={[.305,0,0]} scale={[1.3,1,1]} castShadow><sphereGeometry args={[.02,12,10]}/><meshStandardMaterial color="#e2c675" metalness={.92} roughness={.16}/></mesh>
  </group>;
}
function CoiledCable({center,radius=.29,turns=5.5,tubeRadius=.031,color='#262930',rotOffset=0}) {
  const {curve,startPlug,endPlug}=useMemo(()=>{
    const pts=[],total=76;
    const a0=rotOffset,r0=radius;
    const p0=new Vector3(center[0]+Math.cos(a0)*r0,center[1],center[2]+Math.sin(a0)*r0);
    const tx0=Math.sin(a0),tz0=-Math.cos(a0);
    const startPos=new Vector3(p0.x+tx0*.2,center[1],p0.z+tz0*.2);
    const startMid=new Vector3(p0.x+tx0*.1,center[1],p0.z+tz0*.1);
    pts.push(startPos,startMid);
    for(let i=0;i<=total;i++){
      const t=i/total,a=rotOffset+t*Math.PI*2*turns,r=radius-t*.045;
      pts.push(new Vector3(center[0]+Math.cos(a)*r,center[1]+t*.012,center[2]+Math.sin(a)*r));
    }
    const a1=rotOffset+Math.PI*2*turns;
    const p1=pts[pts.length-1];
    const tx1=-Math.sin(a1),tz1=Math.cos(a1);
    const endMid=new Vector3(p1.x+tx1*.1,p1.y,p1.z+tz1*.1);
    const endPos=new Vector3(p1.x+tx1*.2,p1.y,p1.z+tz1*.2);
    pts.push(endMid,endPos);
    return {
      curve:new CatmullRomCurve3(pts),
      startPlug:{pos:[startPos.x,startPos.y,startPos.z],rot:[0,Math.atan2(-tz0,tx0),0]},
      endPlug:{pos:[endPos.x,endPos.y,endPos.z],rot:[0,Math.atan2(-tz1,tx1),0]},
    };
  },[center,radius,turns,rotOffset]);
  return <group>
    <mesh castShadow receiveShadow><tubeGeometry args={[curve,110,tubeRadius,8,false]}/><meshStandardMaterial color={color} roughness={.48} metalness={.16}/></mesh>
    <CablePlug position={startPlug.pos} rotation={startPlug.rot}/>
    <CablePlug position={endPlug.pos} rotation={endPlug.rot}/>
  </group>;
}
function RoadGear() {
  const groupRef=useRef();
  useStaticSubtree(groupRef);
  return <group ref={groupRef} name="road-gear">
    <CoiledCable center={[-2.2,.146,1.22]} radius={.26} turns={5.5} tubeRadius={.032} color="#282b32" rotOffset={1.1}/>
    <group position={[2.72,.215,.54]} rotation={[0,-.2,0]}>
      <RoundedBox args={[.78,.22,.48]} radius={.045} smoothness={4} castShadow><meshPhysicalMaterial color="#202227" metalness={.55} roughness={.38}/></RoundedBox>
      <mesh position={[0,.119,.035]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.6,.25]}/><meshBasicMaterial color="#81241e"/></mesh>
      <mesh position={[0,.121,-.15]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[.61,.015]}/><meshBasicMaterial color="#e49a52"/></mesh>
      {[-.24,0,.24].map(x=><mesh key={x} position={[x,.16,-.14]} castShadow><cylinderGeometry args={[.045,.052,.09,12]}/><meshStandardMaterial color="#b9b6ad" metalness={.85} roughness={.25}/></mesh>)}
      <mesh position={[0,.17,.13]} castShadow><cylinderGeometry args={[.095,.095,.06,24]}/><meshStandardMaterial color="#bfc0ba" metalness={.78} roughness={.28}/></mesh>
    </group>
  </group>;
}
function ProjectBook() {
  const groupRef=useRef();
  const label=useSurface('archive');
  useStaticSubtree(groupRef);
  return <group ref={groupRef} rotation={[0,-.06,0]} scale={.78}>
    <BookModel length={2.5}/>
    <mesh position={[0,.405,0]} rotation={[-Math.PI/2,0,0]} castShadow>
      <planeGeometry args={[1.13,1.47]}/><meshStandardMaterial map={label} roughness={.48}/>
    </mesh>
    <mesh position={[-.62,.22,0]}><boxGeometry args={[.045,.2,2.43]}/><meshPhysicalMaterial color="#5b1714" roughness={.42} clearcoat={.4}/></mesh>
  </group>;
}
export default function TrunkScene({reduced,quality='balanced',onSelect,active,paused,onReady}) {
  const perf=quality==='performance';
  const high=quality==='high';
  return <Canvas shadows={!perf} frameloop={paused?'never':'demand'} dpr={perf?1:high?[1,1.35]:[1,1.2]} camera={{position:[0,6.0,9.0],fov:44,near:.1,far:80}} gl={{antialias:true,powerPreference:'high-performance',toneMappingExposure:1.1}} aria-hidden="true" fallback={<div className="trunk-webgl-fallback">Explore os objetos pelos botões abaixo.</div>}>
    <SceneLoading><Suspense fallback={<ScenePending/>}>
    <color attach="background" args={['#090a0c']}/><fog attach="fog" args={['#090a0c',22,36]}/>
    <hemisphereLight args={['#e2e8ef','#171316',1.35]}/>
    <directionalLight castShadow={!perf} position={[-3,7,6]} intensity={2.6} color="#fff1df" shadow-mapSize={high?[1024,1024]:[512,512]} shadow-bias={-.0004}/>
    <directionalLight position={[5,3,-2]} intensity={1.25} color="#a5b4c2"/>
    <pointLight position={[0,1.4,5.2]} intensity={6} distance={14} color="#e7a36e" decay={2}/>
    <spotLight castShadow={high} position={[0,5,3]} intensity={17} distance={10} angle={.53} penumbra={.85} color="#ffd6a7" shadow-mapSize={[512,512]}/>
    <Environment resolution={64}><Lightformer intensity={3.5} color="#fff4e5" position={[-2,5,4]} scale={[7,2,1]} rotation={[-.7,0,0]}/><Lightformer intensity={1.1} color="#e6ecf2" position={[0,-1,6]} scale={[8,1.5,1]} rotation={[.3,Math.PI,0]}/><Lightformer intensity={1.5} color="#8da0b5" position={[5,1,-4]} scale={[3,5,1]} rotation={[0,Math.PI,0]}/></Environment>
    <InteriorCamera reduced={reduced}/><TrunkInterior/>
    <group position={[1.48,.1,.84]} scale={.52}><AlbumsObject/></group>
    <group position={[-.76,.22,-1.16]} rotation={[-Math.PI/2,0,-Math.PI/2+.14]}><GuitarModel height={3.45} finish="cherry"/></group>
    <Memorabilia/><RoadGear/>
    <SelectableObject id="book" active={active} onSelect={onSelect} position={[.02,.103,.66]} highlight={[1.02,1.05]} hitbox={[1.55,.45,2.05]} hitboxOffset={[0,.2,0]}><ProjectBook/></SelectableObject>
    <ContactShadows frames={1} resolution={256} position={[0,.101,-.05]} opacity={.45} scale={7.2} blur={2.5} far={4}/>
    <SceneReady onReady={onReady}/>
    </Suspense></SceneLoading>
  </Canvas>;
}
