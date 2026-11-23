import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BackSide, Color } from 'three';
import { infernoMix } from '../../data/finale';
import DesertLandscape from './DesertLandscape';
import { horizonPulseGLSL } from './horizonPulse';

const AUDIO_PULSE_EVENT = 'highway:audio-pulse';
const smooth = (start, end, value) => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

const skyVertex = `varying vec3 vDirection;
  void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const skyFragment = `${horizonPulseGLSL}
varying vec3 vDirection;
  uniform float dusk; uniform float inferno; uniform float thunder; uniform float pulse; uniform float strike; uniform float drift;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
               mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
  }
  void main() {
    vec3 dir = normalize(vDirection);
    float h = dir.y;
    // Low sunset band beneath long, dark storm clouds, matching the reference.
    vec3 upper = mix(vec3(.018,.021,.028), vec3(.012,.009,.017), dusk);
    vec3 ember = mix(vec3(.72,.075,.016), vec3(.86,.035,.009), inferno);
    float sunset = exp(-max(h,0.) * 13.);
    vec3 color = mix(upper, ember, sunset);
    color += vec3(.72,.22,.012) * exp(-abs(h-.006)*70.);

    // Horizontally stretched noise creates layered clouds without more draw calls.
    // Skip cloud noise and lightning math below the horizon (band == 0) and when no thunder flash is active.
    float band = smoothstep(.008, .055, h) * (1. - smoothstep(.78, .97, h));
    if (band > .001) {
      vec2 cloudUv = vec2(atan(dir.x, -dir.z) * 2.6 + drift, h * 25.);
      float cloud = noise(cloudUv) * .57 + noise(cloudUv * 2.03) * .29 + noise(cloudUv * 4.1) * .14;
      float mass = smoothstep(.30, .60, cloud) * band;
      color = mix(color, vec3(.012,.013,.018), mass * .94);
      float rim = exp(-abs(cloud-.40)*38.) * band * exp(-max(h,0.)*9.);
      color += vec3(.30,.036,.009) * rim * (.65 + inferno*.35);

      if (thunder > .001) {
        // Angular forked lightning and a local glow inside the cloud bank.
        float boltX = strike + .028 * sin(h * 37.) + .014 * sin(h * 91.);
        float trunk = 1. - smoothstep(.0015, .005, abs(dir.x - boltX));
        float branchX = boltX + (.37 - h) * .39;
        float branch = (1. - smoothstep(.001, .003, abs(dir.x - branchX)))
          * smoothstep(.13,.18,h) * (1. - smoothstep(.34,.38,h));
        float bolt = max(trunk, branch * .65) * smoothstep(.08,.12,h)
          * (1. - smoothstep(.56,.62,h)) * step(dir.z,-.4);
        float glow = exp(-pow((dir.x-strike)*4.,2.) - pow((h-.38)*5.,2.)) * band;
        color += mix(vec3(.50,.60,.82),vec3(.85,.32,.18),inferno*.55)
          * (bolt * 1.25 + glow * .16) * thunder;
      }
    }

    // Bass expands the ember bank upward; high storm clouds stay dark.
    color += horizonMusic(h, pulse);
    gl_FragColor = vec4(color * 1.1, 1.);
  }`;

function Atmosphere({ distance, ghostActive = false, reduced = false }) {
  const sky = useRef(), skyMaterial = useRef(), fog = useRef(), sun = useRef(), ambient = useRef();
  const pulse = useRef(0), musicActive = useRef(false);
  const storm = useRef({ flash: 0, lastStrike: -10000, zone: -1, x: .32, energy: 0 });
  const invalidate = useThree(state => state.invalidate);
  const uniforms = useMemo(() => ({
    dusk: { value: 0 }, inferno: { value: 0 }, thunder: { value: 0 }, pulse: { value: 0 }, strike: { value: .32 }, drift: { value: 0 },
  }), []);
  const colors = useMemo(() => ({
    fogStart: new Color('#342126'), fogDusk: new Color('#291b25'), fogHell: new Color('#82130b'),
    sunStart: new Color('#ee9870'), sunDusk: new Color('#cc6550'), sunHell: new Color('#ff4b16'),
    skyStart: new Color('#7e829a'), skyDusk: new Color('#68677f'), skyHell: new Color('#f79150'),
    groundStart: new Color('#352729'), groundDusk: new Color('#28232c'), groundHell: new Color('#351522'),
  }), []);
  useEffect(() => {
    const update = event => {
      if (event.detail > 0) musicActive.current = true;
      const next = reduced ? 0 : (Number.isFinite(event.detail) ? event.detail : 0);
      if (next === pulse.current && Math.abs(storm.current.energy - next) <= .005) return;
      pulse.current = next;
      invalidate();
    };
    const audioState = event => { musicActive.current = Boolean(event.detail); };
    const beat = event => {
      const now = performance.now();
      const state = storm.current;
      if (reduced || document.hidden || now - state.lastStrike < 1400 || (event.detail?.strength ?? 1) < .3) return;
      state.flash = .3 + Math.min(1, event.detail?.strength ?? 1) * .3;
      state.lastStrike = now;
      state.x = Math.sin(distance.current * .037) * .48;
      invalidate();
    };
    // Wake the demand renderer only for an occasional storm flash, also without music.
    const stormTimer = reduced ? null : setInterval(() => {
      if (musicActive.current || document.hidden || distance.current < 25) return;
      const state = storm.current;
      const now = performance.now();
      const mix = infernoMix(distance.current);
      const interval = 5600 - mix * 2300 + Math.sin(distance.current * .03) * 650;
      if (now - state.lastStrike < interval) return;
      state.lastStrike = now;
      state.flash = .40 + mix * .25;
      state.x = Math.sin(now * .00037) * .53;
      invalidate();
    }, 800);
    addEventListener(AUDIO_PULSE_EVENT, update);
    addEventListener('highway:audio-beat', beat);
    addEventListener('highway:audio-state', audioState);
    return () => { clearInterval(stormTimer); removeEventListener(AUDIO_PULSE_EVENT, update); removeEventListener('highway:audio-beat', beat); removeEventListener('highway:audio-state', audioState); };
  }, [invalidate, reduced]);
  useFrame(({ camera, scene }, delta) => {
    const travelled = ghostActive ? -camera.position.z : distance.current;
    const dusk = smooth(95, 550, travelled);
    const inferno = infernoMix(travelled);
    const state = storm.current;
    const zone = Math.floor(Math.max(0, travelled - 30) / 38);
    const now = performance.now();
    if (zone !== state.zone) {
      state.zone = zone;
      if (!reduced && !musicActive.current && travelled > 30 && now - state.lastStrike > 2200) {
        state.flash = .38 + dusk * .25 + inferno * .18;
        state.lastStrike = now;
        state.x = Math.sin(zone * 2.37) * .5;
      }
    }
    const dt = Math.min(delta, .05);
    state.flash = reduced ? 0 : state.flash * Math.exp(-dt * 7);
    state.energy += ((reduced ? 0 : pulse.current) - state.energy) * (1 - Math.exp(-dt * 9));
    if (state.flash > .003 || Math.abs(state.energy - pulse.current) > .005 && !reduced) invalidate();
    const thunder = state.flash;
    sky.current.position.copy(camera.position);
    skyMaterial.current.uniforms.dusk.value = dusk;
    skyMaterial.current.uniforms.inferno.value = inferno;
    skyMaterial.current.uniforms.thunder.value = thunder;
    skyMaterial.current.uniforms.pulse.value = state.energy;
    skyMaterial.current.uniforms.strike.value = state.x;
    skyMaterial.current.uniforms.drift.value = travelled * .0007;
    fog.current.color.copy(colors.fogStart).lerp(colors.fogDusk, dusk).lerp(colors.fogHell, inferno);
    fog.current.color.lerp(colors.sunHell, Math.min(1, state.energy * 2.2) * .075);
    fog.current.far = ghostActive ? 1500 : 325 - inferno * 95;
    sun.current.color.copy(colors.sunStart).lerp(colors.sunDusk, dusk).lerp(colors.sunHell, inferno);
    sun.current.intensity = (.48 - dusk * .12) * (1 - inferno) + 2.65 * inferno;
    ambient.current.color.copy(colors.skyStart).lerp(colors.skyDusk, dusk).lerp(colors.skyHell, inferno);
    ambient.current.groundColor.copy(colors.groundStart).lerp(colors.groundDusk, dusk).lerp(colors.groundHell, inferno);
    scene.environmentIntensity = .22 + inferno * .16;
    sun.current.position.set(-40 * (1 - inferno), 22, -100 - inferno * 120);
    ambient.current.intensity = (.26 - dusk * .05) * (1 - inferno) + .58 * inferno;
  });
  return <>
    <mesh ref={sky} renderOrder={-1}>
      <sphereGeometry args={[700, 24, 16]} />
      <shaderMaterial ref={skyMaterial} side={BackSide} depthWrite={false} uniforms={uniforms} vertexShader={skyVertex} fragmentShader={skyFragment} />
    </mesh>
    <fog ref={fog} attach="fog" args={['#342126', 80, 325]} />
    <hemisphereLight ref={ambient} args={['#7e829a', '#352729', .26]} />
    <directionalLight ref={sun} position={[-60, 35, -100]} intensity={.48} color="#ffe0b1" />
    <DesertLandscape />
  </>;
}

export default memo(Atmosphere);
