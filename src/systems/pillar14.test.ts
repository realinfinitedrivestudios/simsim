import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { EN_GB_COPY_OVERRIDES, EN_GB_TIP_OVERRIDES } from '../data/locales/enGB';
import { MICROCOPY, TOOLTIPS } from '../data/microcopy';
import {
  buildBottleneckAdvice,
  buildSpeciesFieldNote,
  buildSprintDeathRecapCopy,
  formatBossPhaseWarning,
  formatRelicEffectSummary,
} from '../data/narrativeTemplates';
import { getAllRelics } from '../data/relicCatalog';
import { runCopyQualityAudit } from '../services/copyQualityAuditor';
import {
  formatLocaleDate,
  formatLocaleDuration,
  formatLocaleNumber,
  getAllEnUsCopyKeys,
  getAllEnUsTooltipKeys,
  registerLocaleReader,
  t,
  tip,
  toPseudoLocale,
  tp,
} from '../services/i18n';
import {
  SPRINT_BOSS_ROSTER,
  buildSprintRecap,
  startSprintCombatRun,
} from './sprintEngine';
import {
  CURRENT_SCHEMA_VERSION,
  STARTER_PORTAL_CODE,
  createDefaultSettings,
  createDefaultSprintState,
  migrateSave,
} from '../types/simContract';

test('P14.1: Master MICROCOPY & TOOLTIPS enforce zero trailing periods, plural rules, and verbatim credits', () => {
  const tipKeys = getAllEnUsTooltipKeys();
  assert.ok(tipKeys.length >= 60, 'Expected at least 60 curated tooltips');

  for (const [key, value] of Object.entries(TOOLTIPS)) {
    const trimmed = value.trim();
    assert.ok(trimmed.length > 0, `Tooltip ${key} must be non-empty`);
    assert.ok(!trimmed.endsWith('.'), `Tooltip "${key}" must not end with a period: ${value}`);
    const wc = trimmed.split(/\s+/).length;
    assert.ok(wc >= 3 && wc <= 14, `Tooltip "${key}" word count (${wc}) out of 3..14 range`);
  }

  assert.equal(MICROCOPY.legal.attributionPolyHaven, 'Powered by Poly Haven');
  assert.equal(MICROCOPY.legal.attributionOpenverse, 'Powered by Openverse');

  assert.equal(tp('hud.module', 0, undefined, 'en-US'), '0 modules');
  assert.equal(tp('hud.module', 1, undefined, 'en-US'), '1 module');
  assert.equal(tp('hud.module', 2, undefined, 'en-US'), '2 modules');
  assert.equal(tp('codex.blueprint', 2090, undefined, 'en-US'), '2090 unique blueprints');
  assert.equal(tp('vault.landmark', 1, undefined, 'en-US'), '1 landmark');
  assert.equal(tp('vault.landmark', 3, undefined, 'en-US'), '3 landmarks');
});

test('P14.2: en-GB companion dictionary matches en-US keys & placeholders 1:1 and Intl formatters work', () => {
  const usKeys = new Set(getAllEnUsCopyKeys());
  const usTipKeys = new Set(getAllEnUsTooltipKeys());

  for (const [k, gbVal] of Object.entries(EN_GB_COPY_OVERRIDES)) {
    assert.ok(usKeys.has(k), `en-GB key "${k}" missing from en-US MICROCOPY`);
    const usVars = (t(k, undefined, 'en-US').match(/\{\{(\w+)\}\}/g) ?? []).sort();
    const gbVars = (gbVal.match(/\{\{(\w+)\}\}/g) ?? []).sort();
    assert.deepEqual(gbVars, usVars, `Placeholder mismatch for en-GB key "${k}"`);
  }

  for (const [k, gbTip] of Object.entries(EN_GB_TIP_OVERRIDES)) {
    assert.ok(usTipKeys.has(k), `en-GB tooltip "${k}" missing from en-US TOOLTIPS`);
    assert.ok(!gbTip.trim().endsWith('.'), `en-GB tooltip "${k}" must not end with a period`);
  }

  assert.equal(t('sheets.colorblindLabel', undefined, 'en-GB'), 'Colourblind palette');
  assert.equal(t('codex.favorites', undefined, 'en-GB'), 'Favourites');
  assert.equal(t('economy.happiness', undefined, 'en-GB'), 'Wellbeing');
  assert.equal(t('sheets.legalTitle', undefined, 'en-GB'), 'Credits & licence hub');

  assert.equal(formatLocaleNumber(2090, 'en-US'), '2,090');
  assert.equal(formatLocaleNumber(2090, 'en-GB'), '2,090');
  assert.equal(formatLocaleDuration(45, 'en-US'), '45s');
  assert.equal(formatLocaleDuration(900, 'en-GB'), '15 mins');
  assert.equal(formatLocaleDuration(900, 'en-US'), '15 min');
  const formattedDate = formatLocaleDate(1_750_000_000_000, 'en-GB');
  assert.ok(formattedDate.length > 5);
});

test('P14.3: Deterministic en-XA pseudo-locale expands strings while preserving {{var}} and attributions', () => {
  const sample = 'Slot {{slot}} ({{modules}})';
  const expandedA = toPseudoLocale(sample);
  const expandedB = toPseudoLocale(sample);
  assert.equal(expandedA, expandedB, 'Pseudo-locale output must be strictly deterministic');
  assert.ok(expandedA.includes('{{slot}}'));
  assert.ok(expandedA.includes('{{modules}}'));
  assert.ok(expandedA.length > sample.length);

  const polyPseudo = toPseudoLocale(MICROCOPY.legal.attributionPolyHaven);
  const openPseudo = toPseudoLocale(MICROCOPY.legal.attributionOpenverse);
  assert.ok(polyPseudo.includes('Powered by Poly Haven'));
  assert.ok(openPseudo.includes('Powered by Openverse'));

  const interp = t('modals.offlineCappedNote', { hours: 24 }, 'en-XA');
  assert.ok(interp.includes('24'));
});

test('P14.4: Concise tooltip mode & registerLocaleReader work smoothly without circular imports', () => {
  let simLocale: 'en-US' | 'en-GB' | 'en-XA' = 'en-US';
  let simConcise = false;
  registerLocaleReader(
    () => simLocale,
    () => simConcise,
  );

  try {
    assert.equal(t('codex.favorites'), 'Favorites');
    simLocale = 'en-GB';
    assert.equal(t('codex.favorites'), 'Favourites');

    simConcise = true;
    const shortTip = tip('musicRemoveTrack');
    assert.ok(!shortTip.endsWith('.'));
    assert.ok(shortTip.split(/\s+/).length >= 4);
    const trimmedEcon = tip('economyTab');
    assert.ok(trimmedEcon.length <= TOOLTIPS.economyTab.length);
  } finally {
    registerLocaleReader(
      () => 'en-US',
      () => false,
    );
  }
});

test('P14.5: Narrative, death-recap, species field note & bottleneck advice templates cover all branches', () => {
  const vic = buildSprintDeathRecapCopy({
    outcome: 'victory',
    waveReached: 10,
    heatLevel: 3,
    isBossWave: true,
    evolvedTurretCount: 2,
  });
  assert.ok(vic.cause.includes('Wave 10'));
  assert.ok(vic.tip.includes('Heat up to 4'));

  const ext = buildSprintDeathRecapCopy({
    outcome: 'extracted',
    waveReached: 6,
    heatLevel: 0,
    isBossWave: false,
    evolvedTurretCount: 0,
  });
  assert.ok(ext.cause.includes('Wave 6'));
  assert.ok(ext.tip.includes('EVO Turret'));

  for (const boss of SPRINT_BOSS_ROSTER) {
    const p1 = buildSprintDeathRecapCopy({
      outcome: 'defeat',
      waveReached: 5,
      heatLevel: 0,
      isBossWave: true,
      bossTemplateId: boss.id,
      bossName: boss.name,
      bossPhase: 1,
      bossPhase2Title: boss.phase2Title,
      evolvedTurretCount: 0,
    });
    const p2 = buildSprintDeathRecapCopy({
      outcome: 'defeat',
      waveReached: 5,
      heatLevel: 1,
      isBossWave: true,
      bossTemplateId: boss.id,
      bossName: boss.name,
      bossPhase: 2,
      bossPhase2Title: boss.phase2Title,
      evolvedTurretCount: 1,
    });
    assert.ok(p1.cause.includes(boss.name));
    assert.ok(p2.cause.includes(boss.phase2Title));
    assert.notEqual(p1.cause, p2.cause);
    assert.ok(p1.tip.length > 12);
  }

  for (const kind of ['swarmer', 'hulk', 'splitter', 'drainer'] as const) {
    const res = buildSprintDeathRecapCopy({
      outcome: 'defeat',
      waveReached: 3,
      heatLevel: 0,
      isBossWave: false,
      killerKind: kind,
      evolvedTurretCount: 1,
    });
    assert.ok(res.cause.length > 10 && res.tip.length > 10);
  }

  const combatRun = startSprintCombatRun({
    worldCode: STARTER_PORTAL_CODE,
    runSeed: 'TEST-SEED-14',
    startWave: 5,
    heatLevel: 0,
    doctrineId: 'architect',
  });
  const wiredRecap = buildSprintRecap(combatRun, 'defeat', {
    bossTemplateId: SPRINT_BOSS_ROSTER[0]!.id,
    bossName: SPRINT_BOSS_ROSTER[0]!.name,
    bossPhase: 2,
    bossPhase2Title: SPRINT_BOSS_ROSTER[0]!.phase2Title,
  });
  assert.ok(wiredRecap.causeOfLoss.includes(SPRINT_BOSS_ROSTER[0]!.phase2Title));

  assert.ok(
    buildSpeciesFieldNote({ name: 'Boreal Walker', category: 'fauna', niche: 'grazer', massKg: 310 }).includes('310 kg'),
  );
  assert.ok(
    buildSpeciesFieldNote({ name: 'Zephyr Wing', category: 'fauna', niche: 'flyer', biomeName: 'Verdant' }).includes('Verdant'),
  );
  assert.ok(buildSpeciesFieldNote({ name: 'Canal Fin', category: 'fauna', niche: 'aquatic' }).includes('canals'));
  assert.ok(buildSpeciesFieldNote({ name: 'Atlas Bull', category: 'fauna', niche: 'megafauna' }).includes('calls'));
  assert.ok(buildSpeciesFieldNote({ name: 'Sun Moss', category: 'flora', yieldMaterial: 'biogel' }).includes('biogel'));
  assert.ok(buildSpeciesFieldNote({ name: 'Cobalt Seam', category: 'mineral', yieldMaterial: 'alloy' }).includes('alloy'));
  assert.ok(buildSpeciesFieldNote({ name: 'Star Arch', category: 'wonder' }).includes('landmark'));

  for (const kind of ['thermal', 'power', 'material', 'bandwidth'] as const) {
    assert.ok(buildBottleneckAdvice(kind, { materialName: 'Silica' }).length > 15);
  }

  const firstRelic = getAllRelics()[0]!;
  assert.ok(formatRelicEffectSummary(firstRelic).length > 3);
  assert.ok(formatBossPhaseWarning('Prism Hydra', 'Tri-Beam Refraction').includes('Prism Hydra'));
});

test('P14.6: 6-Gate Copy Quality Auditor passes live corpus and catches injected violations', () => {
  const live = runCopyQualityAudit();
  assert.equal(live.passed, true, `Live copy audit failed: ${JSON.stringify(live.gates)}`);
  assert.equal(live.passedCount, 6);
  assert.equal(live.totalGates, 6);

  const trapped = runCopyQualityAudit({
    strings: {
      badDev: 'IndexedDB threw a Null Pointer exception',
      shameBtn: "No thanks, I hate winning",
    },
    tooltips: {
      badPeriod: 'Click here to save progress.',
    },
    attributions: {
      polyHaven: 'Credit removed',
      openverse: 'Powered by Openverse',
    },
  });
  assert.equal(trapped.passed, false);
  assert.equal(trapped.gates.find((g) => g.id === 'jargon_free')?.passed, false);
  assert.equal(trapped.gates.find((g) => g.id === 'zero_dark_patterns')?.passed, false);
  assert.equal(trapped.gates.find((g) => g.id === 'tooltip_hygiene')?.passed, false);
  assert.equal(trapped.gates.find((g) => g.id === 'mandatory_attributions')?.passed, false);
});

test('P14.7: Lossless Schema v13 -> v14 migration defaults locale & conciseTipsMode safely', () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 14);
  const defaults = createDefaultSettings();
  assert.equal(defaults.locale, 'en-US');
  assert.equal(defaults.conciseTipsMode, false);

  const migrated = migrateSave({
    schemaVersion: 13,
    slotId: 2,
    colonyName: 'Aurora Outpost',
    seed: 'SIM-0202-MZWR-0XM0-1QH2-20X7',
    savedAt: 1_750_000_000_000,
    totalPlaySeconds: 1200,
    resources: { regolith: '250', alloy: '50', energy: '90', biogel: '30', starlight: '12' },
    totalHarvested: { regolith: '250', alloy: '50', energy: '90', biogel: '30', starlight: '12' },
    buildings: [],
    flattenedPads: [],
    craftQueue: [],
    craftedCounts: {},
    drones: [],
    sprint: createDefaultSprintState(1),
    metaUpgradeLevels: {},
    sprintsCompleted: 1,
    unlockedTabs: ['build'],
    settings: {
      reducedMotion: false,
      muted: false,
      volume: 0.7,
      showAllTabs: true,
      cameraSensitivity: 1,
      activeTerraformTool: 'none',
      notificationsEnabled: true,
    },
  });

  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 14);
  assert.equal(migrated.colonyName, 'Aurora Outpost');
  assert.equal(migrated.settings.notificationsEnabled, true);
  assert.equal(migrated.settings.locale, 'en-US');
  assert.equal(migrated.settings.conciseTipsMode, false);

  const gbMigrated = migrateSave({
    ...migrated,
    settings: { ...migrated.settings, locale: 'en-GB', conciseTipsMode: true },
  });
  assert.equal(gbMigrated?.settings.locale, 'en-GB');
  assert.equal(gbMigrated?.settings.conciseTipsMode, true);
});

test('P14.8: Phase 14 components & data pass zero title=, zero JSX raw hex, and zero scroll-blur checks', () => {
  const filesToScan = [
    'src/App.tsx',
    'src/components/BottomSheet.tsx',
    'src/components/TitleOverlay.tsx',
    'src/components/HudOverlay.tsx',
    'src/components/StatusModals.tsx',
    'src/components/drawers/SettingsDrawer.tsx',
    'src/components/drawers/SavesDrawer.tsx',
    'src/components/economy/EconomyDashboardDrawer.tsx',
    'src/components/build/BuildCatalogDrawer.tsx',
    'src/components/search/FederatedSearchDrawer.tsx',
    'src/components/vault/CreatorVaultDrawer.tsx',
    'src/components/discovery/DiscoveryAtlasModal.tsx',
    'src/components/legal/CreditsAndLegalModal.tsx',
    'src/components/sprint/SprintRecapModal.tsx',
    'src/data/microcopy.ts',
    'src/data/locales/enGB.ts',
    'src/data/narrativeTemplates.ts',
    'src/services/i18n.ts',
    'src/services/copyQualityAuditor.ts',
  ];

  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.resolve(rel), 'utf8');
    assert.ok(!/\btitle\s*=\s*["'{]/.test(content), `Raw HTML title= attribute detected in ${rel}`);
    assert.ok(!/overflow-y-auto[^"]*backdrop-blur/.test(content), `Scroll backdrop-blur leak in ${rel}`);
    if (rel.startsWith('src/components/') && !rel.endsWith('DiscoveryAtlasModal.tsx')) {
      assert.ok(!/#[0-9a-fA-F]{6}\b/.test(content), `Raw hex color literal detected in JSX file ${rel}`);
    }
  }
});
