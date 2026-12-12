import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getWakeLockDiagnostics, syncWakeLock } from '../services/wakeLockManager';
import {
  M3_EFFECTS_SPRING,
  M3_SPATIAL_SPRING,
  computeSpringDampingRatio,
} from '../styles/motionTokens';
import {
  RESERVED_KEY_CODES,
  formatKeyCode,
  rebindAction,
  resetAllKeybindings,
  resolveActionForKeyCode,
} from './keybindingManager';
import { computeUnionBoxArea } from './viewportAudit';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_KEYBINDINGS,
  createDefaultSettings,
  createDefaultSprintState,
  migrateSave,
} from '../types/simContract';

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

test('P11.1: M3 expressive motion springs enforce critically damped effects (zeta >= 1.0)', () => {
  const effectsZeta = computeSpringDampingRatio(M3_EFFECTS_SPRING);
  const spatialZeta = computeSpringDampingRatio(M3_SPATIAL_SPRING);
  assert.ok(
    effectsZeta >= 1.0,
    `Expected M3_EFFECTS_SPRING damping ratio >= 1.0, got ${effectsZeta.toFixed(3)}`,
  );
  assert.ok(
    spatialZeta < 1.0 && spatialZeta > 0.5,
    `Expected M3_SPATIAL_SPRING lively underdamped curve, got ${spatialZeta.toFixed(3)}`,
  );
});

test('P11.2: Conflict-safe keybinding remapping blocks reserved keys and swaps collisions cleanly', () => {
  const escAttempt = rebindAction(DEFAULT_KEYBINDINGS, 'openBuild', 'Escape');
  assert.equal(escAttempt.ok, false);
  assert.ok(RESERVED_KEY_CODES.has('Tab'));

  const tabAttempt = rebindAction(DEFAULT_KEYBINDINGS, 'toggleMute', 'Tab');
  assert.equal(tabAttempt.ok, false);

  // Rebind openBuild (KeyB) to KeyM (currently toggleMute) -> clean 2-way swap
  const swap = rebindAction(DEFAULT_KEYBINDINGS, 'openBuild', 'KeyM');
  assert.equal(swap.ok, true);
  assert.equal(swap.swappedAction, 'toggleMute');
  assert.equal(swap.nextBindings.openBuild, 'KeyM');
  assert.equal(swap.nextBindings.toggleMute, 'KeyB');
  assert.equal(resolveActionForKeyCode(swap.nextBindings, 'KeyM'), 'openBuild');
  assert.equal(resolveActionForKeyCode(swap.nextBindings, 'KeyB'), 'toggleMute');

  const restored = resetAllKeybindings();
  assert.deepEqual(restored, DEFAULT_KEYBINDINGS);
  assert.equal(formatKeyCode('KeyF'), 'F');
  assert.equal(formatKeyCode('Space'), 'Space');
});

test('P11.3: Sweep-line HUD union area calculator avoids double-counting overlaps and enforces >= 75% open viewport', () => {
  const vw = 1440;
  const vh = 900;
  const topBar = { left: 16, top: 16, width: 640, height: 48 };
  const topRight = { left: 1020, top: 16, width: 404, height: 48 };
  const bottomDock = { left: 140, top: 828, width: 1160, height: 56 };
  const overlapping = { left: 100, top: 20, width: 200, height: 40 };

  const area = computeUnionBoxArea([topBar, topRight, bottomDock, overlapping], vw, vh);
  const openRatio = 1 - area / (vw * vh);
  assert.ok(openRatio >= 0.85, `Expected openRatio >= 0.85, got ${openRatio}`);
  // Overlapping sub-box wholly inside topBar? Actually y:20..60 within y:16..64 & x:100..300 within x:16..656 -> strictly identical area!
  const areaNoOverlap = computeUnionBoxArea([topBar, topRight, bottomDock], vw, vh);
  assert.equal(area, areaNoOverlap);
});

test('P11.4: Wake Lock gracefully degrades to safe no-op without throwing in headless Node', async () => {
  const res = await syncWakeLock(true);
  assert.equal(res, false);
  const diag = getWakeLockDiagnostics();
  assert.equal(diag.active, false);
  await syncWakeLock(false);
});

test('P11.5: Lossless Schema v10 -> v11+ migration preserves colony & hydrates Phase 11 accessibility/keybindings', () => {
  assert.ok(CURRENT_SCHEMA_VERSION >= 11);
  const v10Save = {
    schemaVersion: 10,
    slotId: 1,
    colonyName: 'Solstice Keep',
    seed: 'SIM-0202-MZWR-0XM0-1QH2-20X7',
    savedAt: Date.now(),
    totalPlaySeconds: 750,
    resources: { regolith: '220', alloy: '64', energy: '110', biogel: '32', starlight: '12' },
    totalHarvested: { regolith: '220', alloy: '64', energy: '110', biogel: '32', starlight: '12' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(2),
    metaUpgradeLevels: {},
    sprintsCompleted: 1,
    unlockedTabs: ['build', 'craft'],
    settings: {
      muted: false,
      volume: 0.7,
      reducedMotion: false,
      cameraSensitivity: 1.1,
      showAllTabs: true,
      activeTerraformTool: 'none',
      terraformBrushRadius: 1,
      lightingMood: 'golden',
      qualityPreset: 'ultra',
    },
  };

  const migrated = migrateSave(v10Save);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.settings.lightingMood, 'golden');
  assert.equal(migrated.settings.qualityPreset, 'ultra');
  const defaults = createDefaultSettings();
  assert.equal(migrated.settings.themeMode, defaults.themeMode);
  assert.equal(migrated.settings.colorblindMode, 'standard');
  assert.equal(migrated.settings.textScale, 'default');
  assert.equal(migrated.settings.sheetHeightMode, 'half');
  assert.equal(migrated.settings.keybindings.toggleFocusMode, 'KeyF');
});

test('P11.6: Zero native title=, zero scroll-container backdrop-blur, and zero raw #hex in Phase 11 UI', () => {
  const uiFiles = walkFiles(path.resolve('src/components'), ['.tsx']);
  for (const file of uiFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/\btitle=/.test(content), false, `Native title= found in ${file}`);
  }

  for (const rel of [
    'src/components/TactileButton.tsx',
    'src/components/GlobalTooltipLayer.tsx',
    'src/components/ui/M3BottomSheet.tsx',
    'src/components/ui/LiveRegionAnnouncer.tsx',
    'src/components/hud/RadialQuickWheel.tsx',
    'src/components/hud/ShortcutHelpModal.tsx',
    'src/components/drawers/SettingsDrawer.tsx',
    'src/components/build/BuildCatalogDrawer.tsx',
    'src/components/HudOverlay.tsx',
  ]) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.equal(
      /#[0-9a-fA-F]{3,8}\b/.test(content),
      false,
      `Raw hex literal found in ${rel}`,
    );
    // Ensure overflow-y-auto scroller containers never apply backdrop-blur
    const lines = content.split('\n');
    for (const line of lines) {
      if (line.includes('overflow-y-auto') || line.includes('sheet-scroll')) {
        assert.equal(
          line.includes('backdrop-blur'),
          false,
          `backdrop-blur found on scrolling container in ${rel}`,
        );
      }
    }
  }
});
