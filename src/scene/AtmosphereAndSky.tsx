import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { disposeMaterial } from '../engine/gpuDispose';
import { simBus } from '../services/simBus';
import { useSimStore } from '../store/useSimStore';
import { resolvePlanetProfile } from '../universe/archetypes';
import { createSeededRng } from '../universe/prng';
import { resolveLightingMoodConfig } from './atmosphereLighting';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

interface AtmosphereAndSkyProps {
  isSoftwareGl: boolean;
}

/**
 * Analytical Preetham Sky + PMREM-complemented key/rim/hemi lighting, exponential fog,
 * 3 lighting moods (Daylight, Golden Hour, Twilight + Auto), starfield, and weather particles.
 */
export function AtmosphereAndSky({ isSoftwareGl }: AtmosphereAndSkyProps) {
  const activePortalCode = useSimStore((s) => s.world.activePortalCode);
  const weatherState = useSimStore((s) => s.world.weatherState);
  const hazardIntensity = useSimStore((s) => s.world.hazardIntensity);
  const lightingMood = useSimStore((s) => s.settings.settings.lightingMood);
  const qualityPreset = useSimStore((s) => s.settings.settings.qualityPreset);
  const activeShowcase = useSimStore(
    (s) => s.meta.activeShowcaseOverride[s.world.activePortalCode] ?? 'none',
  );

  const profile = useMemo(() => resolvePlanetProfile(activePortalCode), [activePortalCode]);
  const dustRef = useRef<THREE.InstancedMesh>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const dustTimeRef = useRef(0);
  const beatBoostRef = useRef(0);

  const skyDome = useMemo(() => {
    const sky = new Sky();
    sky.scale.setScalar(260);
    sky.frustumCulled = false;
    return sky;
  }, []);

  useEffect(() => {
    return () => {
      skyDome.geometry.dispose();
      disposeMaterial(skyDome.material);
    };
  }, [skyDome]);

  const lighting = useMemo(
    () =>
      resolveLightingMoodConfig({
        requestedMood: lightingMood,
        archetype: profile.archetype,
        weatherState,
        hazardIntensity,
        activeShowcase,
      }),
    [lightingMood, profile.archetype, weatherState, hazardIntensity, activeShowcase],
  );

  useEffect(() => {
    const uniforms = skyDome.material.uniforms;
    if (uniforms.turbidity) uniforms.turbidity.value = lighting.skyTurbidity;
    if (uniforms.rayleigh) uniforms.rayleigh.value = lighting.skyRayleigh;
    if (uniforms.mieCoefficient) uniforms.mieCoefficient.value = lighting.skyMieCoefficient;
    if (uniforms.mieDirectionalG) uniforms.mieDirectionalG.value = lighting.skyMieDirectionalG;
    if (uniforms.sunPosition) {
      (uniforms.sunPosition.value as THREE.Vector3).copy(lighting.sunDir);
    }
  }, [skyDome, lighting]);

  useEffect(() => {
    return simBus.on('PLAYLIST_BEAT_TICK', ({ bassEnergy01 }) => {
      beatBoostRef.current = Math.max(beatBoostRef.current, bassEnergy01);
    });
  }, []);

  const dustData = useMemo(() => {
    const rng = createSeededRng(`${activePortalCode}:atmo-dust`);
    return Array.from({ length: 72 }, () => ({
      angle: rng.range(0, Math.PI * 2),
      radius: rng.range(4, 38),
      baseY: rng.range(1.4, 12.0),
      speed: rng.range(0.08, 0.24),
      scale: rng.range(0.06, 0.14),
      phase: rng.range(0, Math.PI * 2),
    }));
  }, [activePortalCode]);

  const starGeo = useMemo(() => {
    const rng = createSeededRng(`${activePortalCode}:atmo-stars`);
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = rng.range(0, Math.PI * 2);
      const phi = rng.range(0.18, Math.PI * 0.48);
      const r = rng.range(90, 128);
      positions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
      positions[i * 3 + 1] = Math.sin(phi) * r + 8;
      positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [activePortalCode]);

  const particleRes = useMemo(() => {
    const dustGeo = new THREE.IcosahedronGeometry(1, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const starMat = new THREE.PointsMaterial({
      color: '#e2ecff',
      size: 0.75,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    return { dustGeo, dustMat, starMat };
  }, []);

  useEffect(() => {
    const atm = profile.archetype.atmosphere;
    particleRes.dustMat.color.set(
      weatherState === 'storm' ? atm.companionSunColor : atm.particleColor,
    );
    particleRes.dustMat.opacity = weatherState === 'storm' ? 0.7 : 0.46;
    particleRes.starMat.opacity = lighting.starOpacity;
  }, [profile, weatherState, lighting.starOpacity, particleRes]);

  useEffect(() => {
    return () => {
      particleRes.dustGeo.dispose();
      disposeMaterial(particleRes.dustMat);
      disposeMaterial(particleRes.starMat);
    };
  }, [particleRes]);

  useEffect(() => {
    return () => {
      starGeo.dispose();
    };
  }, [starGeo]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (beatBoostRef.current > 0.001) {
      beatBoostRef.current = Math.max(0, beatBoostRef.current - dt * 2.4);
    }
    if (rimLightRef.current) {
      const twilightMult = lighting.effectiveMood === 'twilight' ? 0.35 : 0.14;
      rimLightRef.current.intensity = lighting.rimIntensity + beatBoostRef.current * twilightMult;
    }

    if (!dustRef.current) return;
    const isStorm = useSimStore.getState().world.weatherState === 'storm';
    dustTimeRef.current += dt * (isStorm ? 4.2 : 1.0);
    const t = dustTimeRef.current;

    for (let i = 0; i < dustData.length; i++) {
      const d = dustData[i]!;
      const ang = d.angle + t * d.speed * 0.25;
      if (isStorm) {
        const fall = ((d.baseY - t * 2.6 + i * 0.37) % 14 + 14) % 14;
        _pos.set(
          Math.cos(ang) * d.radius * 0.85,
          fall + 0.6,
          Math.sin(ang) * d.radius * 0.85,
        );
        _euler.set(0.35, 0, 0.45);
        _quat.setFromEuler(_euler);
        _scale.set(0.04, 0.68, 0.04);
      } else {
        _pos.set(
          Math.cos(ang) * d.radius,
          d.baseY + Math.sin(t * 0.9 + d.phase) * 0.65,
          Math.sin(ang) * d.radius,
        );
        _quat.identity();
        _scale.setScalar(d.scale);
      }
      _mat4.compose(_pos, _quat, _scale);
      dustRef.current.setMatrixAt(i, _mat4);
    }
    dustRef.current.instanceMatrix.needsUpdate = true;
  });

  const shadowMapDim = qualityPreset === 'ultra' ? 2048 : qualityPreset === 'balanced' ? 1024 : 512;
  const allowShadows = !isSoftwareGl && qualityPreset !== 'battery';

  return (
    <>
      <color attach="background" args={[lighting.fogHex]} />
      <fogExp2 attach="fog" args={[lighting.fogHex, lighting.fogDensity]} />

      <group name="atmosphere-and-sky">
        <primitive object={skyDome} />

        <hemisphereLight
          args={[lighting.hemiSky, lighting.hemiGround, lighting.hemiIntensity]}
        />
        <directionalLight
          position={lighting.sunPosition}
          intensity={lighting.keyIntensity}
          color={lighting.sunHex}
          castShadow={allowShadows}
          shadow-mapSize={[shadowMapDim, shadowMapDim]}
          shadow-radius={3}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
          shadow-camera-left={-38}
          shadow-camera-right={38}
          shadow-camera-top={38}
          shadow-camera-bottom={-38}
          shadow-camera-near={4}
          shadow-camera-far={130}
        />
        <directionalLight
          ref={rimLightRef}
          position={[-26, 20, 28]}
          intensity={lighting.rimIntensity}
          color={lighting.rimHex}
        />

        {/* Twin Cosmic Suns framed cleanly in upper sky dome */}
        <mesh position={[lighting.sunPosition[0] * 1.45, Math.max(8, lighting.sunPosition[1] * 1.35 + 12), lighting.sunPosition[2] * 1.45]}>
          <sphereGeometry args={[4.8, 18, 18]} />
          <meshBasicMaterial color={lighting.sunHex} fog={false} />
        </mesh>
        <mesh position={[-44, 19, -50]}>
          <sphereGeometry args={[2.1, 16, 16]} />
          <meshBasicMaterial color={lighting.rimHex} fog={false} />
        </mesh>

        {/* Pooled weather dust / storm streaks & cosmic starfield */}
        <instancedMesh
          ref={dustRef}
          args={[particleRes.dustGeo, particleRes.dustMat, dustData.length]}
          frustumCulled={false}
        />
        <points geometry={starGeo} material={particleRes.starMat} />
      </group>
    </>
  );
}
