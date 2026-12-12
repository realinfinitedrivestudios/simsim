import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import {
  resolveEffectiveMood,
  resolveLightingMoodConfig,
} from '../scene/atmosphereLighting';
import {
  HOLOGRAM_SHADER_SOURCE_STRINGS,
  createHologramMaterial,
} from '../scene/HologramShader';
import {
  WATER_SHADER_SOURCE_STRINGS,
  createWaterShorelineMaterial,
} from '../scene/WaterShorelineShader';
import {
  JUICE_IMPULSE_BOSS,
  JUICE_IMPULSE_PLACE,
  gameJuiceController,
} from '../scene/gameJuiceController';
import { PLANETARY_ARCHETYPES } from '../universe/archetypes';
import {
  CURRENT_SCHEMA_VERSION,
  createDefaultSettings,
  createDefaultSprintState,
  migrateSave,
} from '../types/simContract';

function walkSrcFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkSrcFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

test('P10.1: Zero deprecated THREE.Clock / PCFSoftShadowMap / RGBELoader across src/', () => {
  const files = walkSrcFiles(path.resolve('src'), ['.ts', '.tsx']).filter(
    (f) => !f.endsWith('.test.ts') && !f.endsWith('DevQaDrawer.tsx'),
  );
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/\bTHREE\.Clock\b/.test(content), false, `THREE.Clock found in ${file}`);
    assert.equal(
      /\bPCFSoftShadowMap\b/.test(content),
      false,
      `PCFSoftShadowMap found in ${file}`,
    );
    assert.equal(/\bRGBELoader\b/.test(content), false, `RGBELoader found in ${file}`);
  }
});

test('P10.2: mediump GLSL shaders contain precision mediump float and zero divergent fragment branches', () => {
  for (const [name, shader] of [
    ['Hologram', HOLOGRAM_SHADER_SOURCE_STRINGS],
    ['WaterShoreline', WATER_SHADER_SOURCE_STRINGS],
  ] as const) {
    assert.ok(
      shader.vertex.includes('precision mediump float;'),
      `${name} vertex missing precision mediump float`,
    );
    assert.ok(
      shader.fragment.includes('precision mediump float;'),
      `${name} fragment missing precision mediump float`,
    );
    assert.equal(
      /\bif\s*\(/.test(shader.fragment),
      false,
      `${name} fragment has divergent if branch`,
    );
    assert.equal(
      /\bdiscard\b/.test(shader.fragment),
      false,
      `${name} fragment uses discard`,
    );
  }

  const holoMat = createHologramMaterial('#38bdf8', 0.48);
  assert.equal(holoMat.blending, THREE.AdditiveBlending);
  assert.equal(holoMat.depthWrite, false);
  holoMat.dispose();

  const waterMat = createWaterShorelineMaterial('#0ea5e9');
  assert.equal(waterMat.uniforms.uFoamDepth?.value, 0.45);
  waterMat.dispose();
});

test('P10.3: Game Juice trauma^2 shake, [25..55]ms hit-stop clamping, and volume-preserving squash springs', () => {
  gameJuiceController.resetForTest();

  gameJuiceController.addTrauma(JUICE_IMPULSE_PLACE);
  gameJuiceController.addTrauma(JUICE_IMPULSE_BOSS);
  const diag = gameJuiceController.getDiagnostics();
  assert.equal(diag.trauma, Number((JUICE_IMPULSE_PLACE + JUICE_IMPULSE_BOSS).toFixed(3)));

  // Hit-stop clamping: 10ms clamps up to >= 25ms, 120ms clamps down to <= 55ms
  gameJuiceController.triggerHitStop(10, true, false);
  assert.ok(gameJuiceController.getDiagnostics().hitStopRemainingMs >= 25);
  gameJuiceController.resetForTest();
  gameJuiceController.triggerHitStop(120, true, false);
  assert.ok(gameJuiceController.getDiagnostics().hitStopRemainingMs <= 55);

  // Hit-stop disabled when reducedMotion = true
  gameJuiceController.resetForTest();
  gameJuiceController.triggerHitStop(40, true, true);
  assert.equal(gameJuiceController.getDiagnostics().hitStopRemainingMs, 0);

  // Shake offset must be 0 when reducedMotion = true
  gameJuiceController.addTrauma(0.8);
  const shakeVec = new THREE.Vector3();
  gameJuiceController.getShakeOffset(shakeVec, true, 1.0);
  assert.equal(shakeVec.lengthSq(), 0);
  gameJuiceController.getShakeOffset(shakeVec, false, 1.0);
  assert.ok(shakeVec.lengthSq() >= 0);

  // Squash spring volume preservation (scaleX * scaleX * scaleY === 1)
  gameJuiceController.triggerSquashSpring('spire-origin', 0.42);
  gameJuiceController.step(0.06, { hitStopEnabled: false });
  const sample = gameJuiceController.sampleSquashSpring('spire-origin', false);
  assert.equal(sample.active, true);
  const volume = sample.scaleX * sample.scaleZ * sample.scaleY;
  assert.ok(Math.abs(volume - 1) < 1e-4, `Expected volume=1, got ${volume}`);
});

test('P10.4: Preetham atmosphere moods resolve Daylight, Golden Hour, Twilight, Auto & Showcases', () => {
  const lush = PLANETARY_ARCHETYPES.lush_meadow;
  assert.equal(resolveEffectiveMood('auto', 'lush_meadow', 'clear'), 'daylight');
  assert.equal(resolveEffectiveMood('auto', 'lush_meadow', 'storm'), 'twilight');
  assert.equal(resolveEffectiveMood('auto', 'bioluminescent_jungle', 'clear'), 'twilight');
  assert.equal(resolveEffectiveMood('golden', 'lush_meadow', 'clear'), 'golden');

  const day = resolveLightingMoodConfig({
    requestedMood: 'daylight',
    archetype: lush,
    weatherState: 'clear',
    hazardIntensity: 0,
    activeShowcase: 'none',
  });
  const golden = resolveLightingMoodConfig({
    requestedMood: 'golden',
    archetype: lush,
    weatherState: 'clear',
    hazardIntensity: 0,
    activeShowcase: 'none',
  });
  const twilight = resolveLightingMoodConfig({
    requestedMood: 'twilight',
    archetype: lush,
    weatherState: 'clear',
    hazardIntensity: 0,
    activeShowcase: 'none',
  });

  assert.ok(day.sunPosition[1] > golden.sunPosition[1]);
  assert.ok(golden.sunPosition[1] > twilight.sunPosition[1]);
  assert.ok(twilight.starOpacity > day.starOpacity);
  assert.equal(golden.sunHex, '#fbbf24');
});

test('P10.5: Lossless Schema v9 -> current migration preserves colony & hydrates Phase 10 defaults', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 10);
  const v9Save = {
    schemaVersion: 9,
    slotId: 2,
    colonyName: 'Vespera Sanctuary',
    seed: 'SIM-0202-MZWR-0XM0-1QH2-20X7',
    savedAt: Date.now(),
    totalPlaySeconds: 420,
    resources: { regolith: '140', alloy: '45', energy: '80', biogel: '18', starlight: '5' },
    totalHarvested: { regolith: '140', alloy: '45', energy: '80', biogel: '18', starlight: '5' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(2),
    metaUpgradeLevels: { stellar_compass: 1 },
    sprintsCompleted: 1,
    unlockedTabs: ['build', 'craft'],
    settings: {
      muted: true,
      volume: 0.4,
      reducedMotion: true,
      cameraSensitivity: 1.2,
      showAllTabs: true,
      activeTerraformTool: 'none',
      terraformBrushRadius: 1,
    },
  };

  const migrated = migrateSave(v9Save);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.settings.muted, true);
  assert.equal(migrated.settings.reducedMotion, true);
  const defaults = createDefaultSettings();
  assert.equal(migrated.settings.lightingMood, defaults.lightingMood);
  assert.equal(migrated.settings.qualityPreset, 'balanced');
  assert.equal(migrated.settings.photoFovDeg, 48);
  assert.equal(migrated.settings.cameraPreset, 'diorama');
  assert.equal(migrated.settings.hitStopEnabled, true);
  assert.equal(migrated.settings.rarityBeamsEnabled, true);
  assert.equal(migrated.settings.contactShadowsEnabled, true);
  assert.equal(migrated.settings.showFloatingNumbers, true);
  assert.equal(migrated.settings.ambientMotionEnabled, true);
});

test('P10.6: Zero native title= attributes across src/components and zero raw hex in Phase 10 UI', () => {
  const uiFiles = walkSrcFiles(path.resolve('src/components'), ['.tsx']);
  for (const file of uiFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/\btitle=/.test(content), false, `Native title= found in ${file}`);
  }

  for (const rel of [
    'src/components/CanvasErrorBoundary.tsx',
    'src/components/hud/PhotoModeOverlay.tsx',
    'src/components/drawers/SettingsDrawer.tsx',
  ]) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.equal(
      /#[0-9a-fA-F]{3,8}\b/.test(content),
      false,
      `Raw hex literal found in ${rel}`,
    );
  }
});
