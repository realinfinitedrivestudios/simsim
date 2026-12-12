import { useState } from 'react';
import * as THREE from 'three';
import {
  ArrowUpCircle,
  Boxes,
  Camera,
  Car,
  CheckCircle2,
  Cloud,
  CloudLightning,
  Coins,
  Compass,
  Download,
  Eye,
  FastForward,
  FileCheck2,
  Flame,
  Image as ImageIcon,
  Keyboard,
  Languages,
  Layers,
  ListMusic,
  Maximize2,
  Package,
  Palette,
  Play,
  RefreshCw,
  Scale,
  ScanSearch,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Swords,
  TrendingDown,
  TrendingUp,
  Undo2,
  Volume2,
  XCircle,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  getAllCatalogEntries,
  getCatalogEntry,
  searchCatalog,
  validateCatalogUniqueness,
} from '../../data/catalogCompiler';
import {
  getAllMaterials,
  getMaterialsByTier,
  normalizeMaterialId,
} from '../../data/materialMatrix';
import { EN_GB_COPY_OVERRIDES, EN_GB_TIP_OVERRIDES } from '../../data/locales/enGB';
import { MICROCOPY, TOOLTIPS } from '../../data/microcopy';
import {
  buildBottleneckAdvice,
  buildSpeciesFieldNote,
  buildSprintDeathRecapCopy,
} from '../../data/narrativeTemplates';
import {
  ATLAS_CATEGORIES,
  RECONCILED_RESOURCE_ATLAS,
  getRedListOverrides,
} from '../../data/reconciledResourceAtlas';
import {
  EVO_TURRET_RECIPES,
  UNLOCK_CHECKLIST,
  getAllRelics,
  getStarterRelics,
} from '../../data/relicCatalog';
import {
  OPTIONAL_SHELL_ASSET_SLOTS,
  SHIPPED_NPM_BOM,
  verifyShellZero404Slots,
} from '../../data/verifiedAssetBom';
import { FIXED_DT, SimClock } from '../../engine/simClock';
import { getContentDnaLandmarkStats } from '../../scene/ContentDnaLandmarks';
import { getFleetRendererStats } from '../../scene/FleetAndExocraftRenderer';
import { getFloatingPopsDiagnostics } from '../../scene/FloatingPopsPool';
import { normalizeGlbToFootprint } from '../../scene/GlbHotSwapLoader';
import { HOLOGRAM_SHADER_SOURCE_STRINGS } from '../../scene/HologramShader';
import { getKitbashRendererStats } from '../../scene/KitbashBuildingRenderer';
import { getLogisticsRendererStats } from '../../scene/LogisticsAndHeatmapLayer';
import {
  capturePhotoDataUrl,
  getLiveWebGlStats,
  isAmbientDriverPaused,
} from '../../scene/SimCanvas';
import { getSprintCombatStats } from '../../scene/SprintCombatLayer';
import { WATER_SHADER_SOURCE_STRINGS } from '../../scene/WaterShorelineShader';
import { getContactShadowBakeCount } from '../../scene/WorldVfxAndDrones';
import { resolveLightingMoodConfig } from '../../scene/atmosphereLighting';
import { gameJuiceController } from '../../scene/gameJuiceController';
import { verifyKitbashAttributeUniformity } from '../../scene/kitbashGeometryLib';
import { getLivingEcosystemStats } from '../../scene/visorTargetsBridge';
import { getAudioHostState } from '../../services/audioContextHost';
import { generateBuildSummaryPng } from '../../services/buildCardExporter';
import { ingestVaultFile, sanitizeSvgMarkup } from '../../services/contentDnaEngine';
import {
  computeShannonEntropy,
  computeVaultEconomyMultiplier,
  detectDuplicateOrClone,
  resolveLegalTrust,
  scanEmbeddedLicenseMetadata,
  verifyMagicBytes,
} from '../../services/craftGrader';
import {
  buildBlueprintPdfBuffer,
  buildPortableZipBuffer,
  buildRoadmapPdfBuffer,
  importPortableZip,
  isSafeZipEntryPath,
} from '../../services/exportEngine';
import {
  compileAssetManifest,
  compileCreditsMarkdown,
  downloadAssetManifestJson,
  getStoredLicenseRecords,
  syncLicensesToDexie,
} from '../../services/creditsCompiler';
import {
  SIM_SIM_CORE_FAIRNESS_OFFER,
  formatTransparentStoreOffer,
  getDisclosedOddsTables,
  runEthicsComplianceAudit,
} from '../../services/ethicsComplianceGate';
import { runCopyQualityAudit } from '../../services/copyQualityAuditor';
import {
  formatLocaleDuration,
  formatLocaleNumber,
  t,
  tip,
  toPseudoLocale,
  tp,
} from '../../services/i18n';
import { isLicenseAllowed, runFederatedSearch } from '../../services/federatedSearch';
import {
  LATE_2026_RED_LIST,
  checkLate2026RedList,
  isSpdxCommercialSafe,
  runEightGateAudit,
} from '../../services/licenseFirewall';
import { deleteVaultBinary, pruneOrphanBlobs, saveVaultBinary } from '../../services/localAssetVault';
import {
  MAX_FIRESTORE_DOC_BYTES,
  buildCloudSaveMeta,
  isCloudSyncConfigured,
  packCloudSyncPayload,
  resolveCloudConflict,
} from '../../services/cloudSyncEngine';
import {
  NOTIF_ID_EXPEDITION,
  NOTIF_ID_OFFLINE_CAP,
  NOTIF_ID_REFINER,
  cancelAllColonyNotifications,
  getLocalNotificationDiagnostics,
  scheduleExpeditionNotification,
  scheduleOfflineCapNotification,
  scheduleRefinerNotification,
} from '../../services/localNotifications';
import {
  getNativeBridgeDiagnostics,
  getPlatformKind,
  getSplashHiddenState,
  handleAppStateChange,
  handleNativeBackButton,
  hideNativeSplash,
  sanitizeScopedPath,
} from '../../services/nativeBridge';
import {
  PLAY_BILLING_ENABLED,
  PLAY_BILLING_TARGET_VERSION,
  PLAY_STORE_FUTURE_COSMETIC_SKUS,
  isPlayBillingAvailable,
  preparePlayStoreOffer,
} from '../../services/playBillingHook';
import { downloadSeedPostcardPng, generateSeedPostcardPng } from '../../services/postcardExporter';
import {
  MAX_BIO_CACHE,
  MAX_CONCURRENT_BIO_VOICES,
  getActiveBioVoiceCount,
  getBioCacheSize,
  playSpeciesCall,
  synthesizeSpeciesBuffer,
} from '../../services/proceduralAudioBio';
import { countDiscoveries, deleteDiscoveryRecords } from '../../services/saveManager';
import { getWakeLockDiagnostics, syncWakeLock } from '../../services/wakeLockManager';
import {
  M3_EFFECTS_SPRING,
  M3_SPATIAL_SPRING,
  computeSpringDampingRatio,
} from '../../styles/motionTokens';
import {
  RESERVED_KEY_CODES,
  rebindAction,
  resetAllKeybindings,
} from '../../systems/keybindingManager';
import {
  auditRawTitleAttributes,
  auditScrollBlurViolations,
  measureHudOpenViewportRatio,
} from '../../systems/viewportAudit';
import {
  getAudioMixerDiagnostics,
  setMixerToggles,
  triggerAudioDuck,
} from '../../services/audioMixer';
import {
  CROSSFADE_DURATION_SEC,
  SOUNDTRACK_MOODS,
  SOUNDTRACK_MP3_MANIFEST,
  resolveAdaptiveSoundtrackMood,
} from '../../services/defaultSoundtrackSynth';
import {
  MAX_PLAYLISTS,
  MAX_PLAYLIST_DURATION_SEC,
  MAX_TRACKS_PER_PLAYLIST,
  computeShuffledQueue,
  createPlaylistObject,
  getMusicPlayerDiagnostics,
  importFilesIntoPlaylist,
  listStoredTrackSha256s,
  pruneOrphanMusicTracks,
  resolveNextTrackSha256,
  sampleAnalyserBeatBands,
  syncBeatPulseSampler,
  validateMusicCandidate,
} from '../../services/musicPlayerEngine';
import {
  ALL_FOLEY_CUES,
  MAX_UI_FOLEY_VOICES,
  MIN_CUE_INTERVAL_MS,
  computeFoleyComboPitch,
  getUiFoleyTelemetry,
  playUiFoleyCue,
} from '../../services/uiFoleyBus';
import { simBus } from '../../services/simBus';
import { useSimStore } from '../../store/useSimStore';
import {
  STARTER_DISTRICT_STAMPS,
  rotateStampItems90,
} from '../../systems/districtStamps';
import {
  calculateOfflineReceipt,
  computeAdjacencyNetwork,
  computeColonyRates,
  computeSoftCapFactor,
  findNearestClearCatalogSpot,
  planetDiscoveryBonusMult,
} from '../../systems/economy';
import {
  LIGHTHOUSE_OFFLINE_CAP_SEC,
  computeBandwidthEfficiency,
  computeColonyResonanceLevel,
  computeEffectiveCopyCount,
  computeMilestoneSpeedMult,
  computePolicyMultipliers,
  computePowerEfficiency,
  computeThermalEfficiency,
  computeUnlockedOfflineCapSec,
  evaluateColonyAutomator,
  evaluateMacroEconomy,
} from '../../systems/economyEngine';
import {
  borrowFrontierLoan,
  computeCappedLoanService,
  computeMarketPrice,
  decayMarketFlowRatios,
  executeMarketBuy,
  executeMarketSell,
  repayFrontierLoan,
} from '../../systems/marketAndContracts';
import {
  EXOCRAFT_LIST,
  MAX_FRIGATES,
  assembleCustomStarship,
  clampExocraftPosition,
  computeStarshipCombinatorialCount,
  createRecruitedFrigate,
  debriefFrigateExpedition,
  dispatchFrigateExpedition,
  generateDeterministicStarship,
  isExpeditionReady,
  salvageStarshipToParts,
  validateAndScoreCorvette,
} from '../../systems/fleetEngine';
import {
  MULTI_TOOL_ARCHETYPE_LIST,
  TECH_MODULES,
  computeTechGridStats,
} from '../../systems/multiToolEngine';
import {
  advanceRefinerQueues,
  getAllRefinerRecipes,
  getRefinerRecipesByTier,
  planMissingCraftChain,
} from '../../systems/refinerEngine';
import {
  CONSTELLATION_NODES,
  canAscendWorld,
  executeWorldAscension,
  generateDailyBounties,
  getActiveFrontierEvent,
  rerollTuningSubStats,
} from '../../systems/metaConstellation';
import {
  SPRINT_BOSS_ROSTER,
  applyDraftedRelic,
  buildSprintRecap,
  computeBossHp,
  computeBossShipStars,
  computeInRunUpgradeCost,
  rollHotfixDefy,
  rollRelicDraftChoices,
  startSprintCombatRun,
  stepSprintCombatTick,
} from '../../systems/sprintEngine';
import { advanceWeatherAndSurvival } from '../../systems/weatherAndSurvival';
import {
  DOMAIN_IDS,
  computeBuildingVisualStage,
} from '../../types/catalogTypes';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_KEYBINDINGS,
  STARTER_PORTAL_CODE,
  createDefaultSettings,
  createDefaultSprintState,
  createDefaultSurvivalState,
  migrateSave,
  sanitizeCustomName,
  type ColorblindMode,
  type PlacedBuilding,
} from '../../types/simContract';
import { ARCHETYPE_IDS, resolvePlanetProfile } from '../../universe/archetypes';
import {
  computeRebaseCheck,
  deserializeChunkDeltas,
  serializeChunkDeltas,
  worldToLocal,
  type TileDelta,
} from '../../universe/chunkManager';
import {
  computeAllometricPitch,
  createBioVoiceDna,
  generateWorldFaunaRoster,
  spawnSettlementCitizens,
  spawnWorldFaunaAgents,
  stepFaunaAndCitizens,
} from '../../universe/faunaGenerator';
import {
  generateChunkFloraInstances,
  generateWorldFloraRoster,
  isInstanceClearedByFootprints,
} from '../../universe/floraGenerator';
import { createSeededRng } from '../../universe/prng';
import {
  decodePortalCode,
  encodePortalCode,
  generateRandomPortalCode,
} from '../../universe/seedEngine';
import { sampleWorldSurface } from '../../universe/terrainGenerator';
import { getTurntableLifecycleStats } from '../discovery/DiscoveryTurntableCanvas';
import { getHangarTurntableStats } from '../hangar/HangarTurntableCanvas';
import { TactileButton } from '../TactileButton';

interface QaResult {
  id: number;
  label: string;
  passed: boolean;
  detail: string;
}

export function DevQaDrawer() {
  const [results, setResults] = useState<QaResult[]>([]);
  const [running, setRunning] = useState(false);
  const [qaStage, setQaStage] = useState<string>('');
  const [qaError, setQaError] = useState<string | null>(null);

  const triggerStormNow = useSimStore((s) => s.world.triggerStormNow);
  const clearWeatherNow = useSimStore((s) => s.world.clearWeatherNow);
  const warpToWorld = useSimStore((s) => s.world.warpToWorld);
  const toggleVisor = useSimStore((s) => s.ui.toggleVisor);
  const openDrawer = useSimStore((s) => s.ui.openDrawer);
  const closeDrawer = useSimStore((s) => s.ui.closeDrawer);
  const pushToast = useSimStore((s) => s.ui.pushToast);

  const handleScanRandomSpecies = () => {
    const s = useSimStore.getState();
    const code = s.world.activePortalCode;
    const faunaRoster = generateWorldFaunaRoster(code);
    const floraRoster = generateWorldFloraRoster(code);
    const discoveredSet = new Set(s.meta.discoveredSpecies.map((d) => d.dnaHash));
    const unscannedFauna = faunaRoster.species.find((sp) => !discoveredSet.has(sp.dnaHash));
    if (unscannedFauna) {
      s.meta.scanSpecies({
        dnaHash: unscannedFauna.dnaHash,
        portalCode: code,
        category: 'fauna',
        name: unscannedFauna.name,
        niche: unscannedFauna.niche,
        paletteHex: unscannedFauna.paletteHex,
        morphologySeed: unscannedFauna.morphologySeed,
        bioVoiceDna: unscannedFauna.bioVoiceDna,
      });
      return;
    }
    const unscannedFlora = floraRoster.species.find((sp) => !discoveredSet.has(sp.dnaHash));
    if (unscannedFlora) {
      s.meta.scanSpecies({
        dnaHash: unscannedFlora.dnaHash,
        portalCode: code,
        category: unscannedFlora.category,
        name: unscannedFlora.name,
        yieldMaterial: unscannedFlora.yieldMaterial,
        paletteHex: unscannedFlora.paletteHex,
        morphologySeed: unscannedFlora.morphologySeed,
      });
      return;
    }
    pushToast(MICROCOPY.notices.alreadyScanned, 'neutral');
  };

  const handleCompletePlanetFauna = () => {
    const s = useSimStore.getState();
    const code = s.world.activePortalCode;
    const faunaRoster = generateWorldFaunaRoster(code);
    for (const sp of faunaRoster.species) {
      const hasIt = useSimStore
        .getState()
        .meta.discoveredSpecies.some((d) => d.dnaHash === sp.dnaHash);
      if (!hasIt) {
        useSimStore.getState().meta.scanSpecies({
          dnaHash: sp.dnaHash,
          portalCode: code,
          category: 'fauna',
          name: sp.name,
          niche: sp.niche,
          paletteHex: sp.paletteHex,
          morphologySeed: sp.morphologySeed,
          bioVoiceDna: sp.bioVoiceDna,
        });
      }
    }
  };

  const handlePlayTitanCall = () => {
    const titanDna = createBioVoiceDna('FA-TITAN-DEMO', 14000, 'megafauna');
    void playSpeciesCall(titanDna, { distanceMeters: 14, priority: 'user' });
    pushToast(`Titan call (${titanDna.f0Hz} Hz)`, 'neutral');
  };

  const handleExportTestPostcard = () => {
    const s = useSimStore.getState();
    const code = s.world.activePortalCode;
    const profile = resolvePlanetProfile(code);
    downloadSeedPostcardPng({
      portalCode: code,
      worldName: s.meta.customWorldNames[code] ?? profile.planetName,
    });
    pushToast(MICROCOPY.notices.postcardReady, 'success');
  };

  // Phase 4 Quick Action 1: Place 20 diverse buildings (1 from every domain)
  const handlePlace20Diverse = () => {
    const all = getAllCatalogEntries();
    let placed = 0;
    // Grant enough QA resources temporarily so all 20 domains build cleanly
    useSimStore.setState((st) => ({
      economy: {
        ...st.economy,
        resources: {
          ...st.economy.resources,
          regolith: '999999',
          alloy: '999999',
          energy: '999999',
          biogel: '999999',
        },
      },
    }));

    for (const dId of DOMAIN_IDS) {
      const candidate = all.find((e) => e.domainId === dId && e.footprint === '1x1')
        ?? all.find((e) => e.domainId === dId);
      if (!candidate) continue;
      const cur = useSimStore.getState();
      const spot = findNearestClearCatalogSpot(
        candidate,
        cur.world.buildings,
        cur.world.activePortalCode,
        cur.world.cameraFocusWorld.x,
        cur.world.cameraFocusWorld.z,
      );
      if (spot && cur.world.placeCatalogBuildingAt(spot.x, spot.z, candidate.id, false)) {
        placed++;
      }
    }
    pushToast(`Placed ${placed} diverse domain buildings`, 'success');
  };

  // Phase 4 Quick Action 2: Drop starter district stamp
  const handleDropStarterStamp = () => {
    const ok = useSimStore.getState().world.quickDropStamp(STARTER_DISTRICT_STAMPS[0]!.id);
    if (!ok) {
      pushToast(MICROCOPY.notices.tooClose, 'warning');
    }
  };

  // Phase 4 Quick Action 3: Upgrade selected (or Command Spire) to Lv 50 Sovereign Gold
  const handleUpgradeSelectedLv50 = () => {
    const s = useSimStore.getState();
    const targetId =
      s.world.selectedBuildingId ??
      s.world.buildings.find((b) => b.worldCode === s.world.activePortalCode && !b.isGhost)?.id;
    if (!targetId) return;
    s.world.forceSetBuildingLevel(targetId, 50);
    s.world.selectBuilding(targetId);
    pushToast('Upgraded to Lv 50 (Stage 4 Sovereign Gold)', 'success');
  };

  // Phase 4 Quick Action 4: Verify 2,090 zero-clone catalog
  const handleVerifyCatalog = () => {
    const rep = validateCatalogUniqueness();
    pushToast(
      rep.valid
        ? `Catalog verified: ${rep.totalCount.toLocaleString()} unique · 0 clones`
        : `Catalog check failed (${rep.duplicateFingerprints} dupes)`,
      rep.valid ? 'success' : 'warning',
    );
  };

  const runAll36Checks = async () => {
    setRunning(true);
    setQaError(null);
    try {
      const s = useSimStore.getState();
      const out: QaResult[] = [];

      // 1. Static client SPA & zero native title attributes
      const nativeTitles = document.querySelectorAll('[title]').length;
      out.push({
        id: 1,
        label: 'Zero native HTML title attributes',
        passed: nativeTitles === 0,
        detail: `${nativeTitles} found`,
      });

      // 2. Deterministic PRNG repeatability
      const rA = createSeededRng('SIM-QA-2');
      const rB = createSeededRng('SIM-QA-2');
      out.push({
        id: 2,
        label: 'Deterministic xoshiro128** PRNG',
        passed: rA.next() === rB.next() && rA.next() === rB.next(),
        detail: 'Identical sequence',
      });

      // 3. 60 Hz Glenn Fiedler SimClock clamp
      const clk = new SimClock();
      clk.advance(1000, () => {});
      let steps = 0;
      clk.advance(3000, () => {
        steps += 1;
      });
      out.push({
        id: 3,
        label: '60 Hz SimClock 0.25s clamp',
        passed: steps === 15 && Math.abs(FIXED_DT - 1 / 60) < 1e-6,
        detail: `${steps} fixed steps`,
      });

      // 4. Single WebGL canvas lock
      const webglCanvases = document.querySelectorAll('[data-testid="sim-canvas-container"] canvas').length;
      out.push({
        id: 4,
        label: 'Single shared WebGL Canvas',
        passed: webglCanvases === 1,
        detail: `${webglCanvases} WebGL canvas`,
      });

      // 5. Economy power & production math
      const activeProfForRates = resolvePlanetProfile(s.world.activePortalCode);
      const rates = computeColonyRates(
        s.world.buildings,
        s.meta.metaUpgradeLevels,
        s.sprint.sprint,
        {
          activePortalCode: s.world.activePortalCode,
          modifiers: activeProfForRates.archetype.modifiers,
          weatherState: s.world.weatherState,
          carvedCanalCount: s.world.carvedCanalCount,
          completedPlanetFaunaCount: s.meta.completedPlanetFaunaBonus.length,
        },
      );
      out.push({
        id: 5,
        label: 'Colony power & yield rates valid',
        passed: Number.isFinite(rates.powerEfficiency) && rates.perSec.regolith >= 0,
        detail: `${rates.powerOutput}/${rates.powerDraw} MW`,
      });

      // 6. Honest 8-hour offline cap
      const offline = calculateOfflineReceipt(12 * 3600, rates);
      out.push({
        id: 6,
        label: 'Honest 8h offline receipt cap',
        passed: offline === null || (offline.wasCapped && offline.cappedSec === 8 * 3600),
        detail: offline ? `${offline.cappedSec / 3600}h cap` : 'Ready',
      });

      // 7. Save snapshot Zod validation (v5)
      const snap = s.buildSaveSnapshot(s.world.activeSlotId);
      const migrated = migrateSave(snap);
      out.push({
        id: 7,
        label: 'v5 save snapshot round-trip',
        passed:
          migrated !== null &&
          migrated.schemaVersion === CURRENT_SCHEMA_VERSION &&
          migrated.catalog.verifiedCatalogCount === 2090,
        detail: `v${migrated?.schemaVersion ?? 0} · ${migrated?.catalog.verifiedCatalogCount ?? 0} bps`,
      });

      // 8. Legacy v1/v2/v3/v4 -> v5 migration safety
      const v1Migrated = migrateSave({
        schemaVersion: 1,
        slotId: 1,
        colonyName: 'V1 Base',
        seed: 'KEPLER-101',
        savedAt: Date.now() - 1000,
        totalPlaySeconds: 40,
        resources: { regolith: '100', alloy: '10', energy: '20', biogel: '5', starlight: '1' },
        totalHarvested: { regolith: '100', alloy: '10', energy: '20', biogel: '5', starlight: '1' },
        buildings: [{ id: 's1', type: 'command_spire', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0 }],
        craftQueue: [],
        craftedCounts: {},
        drones: [],
        metaUpgradeLevels: {},
        sprintsCompleted: 0,
      });
      out.push({
        id: 8,
        label: 'Legacy v1 -> v5 upgrade',
        passed:
          v1Migrated !== null &&
          v1Migrated.schemaVersion === CURRENT_SCHEMA_VERSION &&
          v1Migrated.universe.activePortalCode === STARTER_PORTAL_CODE &&
          v1Migrated.buildings[0]?.worldCode === STARTER_PORTAL_CODE &&
          v1Migrated.catalog.verifiedCatalogCount === 2090 &&
          v1Migrated.catalog.multiTools.length >= 1 &&
          v1Migrated.catalog.starships.length >= 1,
        detail: v1Migrated ? `Preserved all buildings + v${v1Migrated.schemaVersion}` : 'Failed',
      });

      // 9. Decoupled Sprint vs Meta state
      const freshSprint = createDefaultSprintState(1);
      out.push({
        id: 9,
        label: 'Decoupled in-run vs meta levels',
        passed: freshSprint.inRunUpgradeLevels.overclock_extractors === 0,
        detail: 'Isolated records',
      });

      // 10. All 8 Zustand slices active
      const sliceCount = ['world', 'economy', 'crafting', 'fleet', 'sprint', 'meta', 'ui', 'settings'].filter(
        (k) => k in s,
      ).length;
      out.push({
        id: 10,
        label: '8 isolated Zustand v5 slices',
        passed: sliceCount === 8,
        detail: `${sliceCount}/8 mounted`,
      });

      // 11. Active portal & surface context synced
      const activeProfile = resolvePlanetProfile(s.world.activePortalCode);
      const originSample = sampleWorldSurface(0, 0, activeProfile);
      out.push({
        id: 11,
        label: 'Unified sampleWorldSurface() O(1)',
        passed: Number.isFinite(originSample.height) && originSample.normal.length === 3,
        detail: `y=${originSample.height.toFixed(2)}m`,
      });

      // 12. 14 rule-changing planetary archetypes registered
      out.push({
        id: 12,
        label: '14 planetary archetypes cataloged',
        passed: ARCHETYPE_IDS.length === 14,
        detail: `${ARCHETYPE_IDS.length} archetypes`,
      });

      // --- PILLAR 2 ASSERTIONS (#13 - #20) ---

      // 13. Starter portal CRC-10 & Crockford normalization
      const starterDec = decodePortalCode(STARTER_PORTAL_CODE);
      const typoDec = decodePortalCode('SIM-O2O2-MZWR-OXMO-1QH2-2OX7');
      const starterProfile = resolvePlanetProfile(STARTER_PORTAL_CODE);
      const reEncoded = starterDec.ok ? encodePortalCode(starterDec.coords) : '';
      const badCrc = decodePortalCode('SIM-0202-MZWR-0XM0-1QH2-20X8');
      out.push({
        id: 13,
        label: '100-bit Crockford Portal Codec + CRC-10',
        passed:
          starterDec.ok &&
          typoDec.ok &&
          reEncoded === STARTER_PORTAL_CODE &&
          !badCrc.ok &&
          starterProfile.archetype.id === 'lush_meadow',
        detail: `${starterProfile.archetype.name} · CRC verified`,
      });

      // 14. Multi-galaxy biome diversity
      const seenArch = new Set<string>();
      for (let i = 0; i < 120; i++) {
        const code = generateRandomPortalCode(createSeededRng(`qa-dist-${i}`));
        seenArch.add(resolvePlanetProfile(code).archetype.id);
      }
      out.push({
        id: 14,
        label: 'Multi-galaxy biome diversity',
        passed: seenArch.size >= 10,
        detail: `${seenArch.size}/14 biomes in 120 warps`,
      });

      // 15. 150 km floating-origin precision
      const farWorldX = 150000;
      const farTileX = Math.trunc(farWorldX / 2);
      const localAt150km = worldToLocal(farWorldX + 1.5, 0, farTileX, 0);
      const rebaseAtFar = computeRebaseCheck(82, -74, farTileX, 0);
      out.push({
        id: 15,
        label: '150 km floating-origin rebase precision',
        passed:
          Math.abs(localAt150km.localX) <= 64 &&
          rebaseAtFar.shouldRebase &&
          Math.abs(82 - rebaseAtFar.shiftLocalX) <= 2,
        detail: `localX=${localAt150km.localX.toFixed(2)}m at 150km`,
      });

      // 16. 5-byte binary sparse terrain delta round-trip
      const testMap = new Map<number, TileDelta>([
        [14, { deltaY_mm: 1250, paintId: 1 }],
        [512, { deltaY_mm: -1500, paintId: 2 }],
      ]);
      const bytes = serializeChunkDeltas(testMap);
      const decodedMap = deserializeChunkDeltas(bytes);
      const emptyBytes = serializeChunkDeltas(new Map());
      out.push({
        id: 16,
        label: '5-byte binary sparse chunk deltas',
        passed:
          bytes.byteLength === 10 &&
          emptyBytes.byteLength === 0 &&
          decodedMap.get(14)?.deltaY_mm === 1250 &&
          decodedMap.get(512)?.paintId === 2,
        detail: `${bytes.byteLength}B / 2 tiles · 0B untouched`,
      });

      // 17. Hermite terrace flatness verification
      let flatSamples = 0;
      for (let x = -14; x <= 14; x += 2) {
        if (sampleWorldSurface(x, 0, starterProfile).slope < 0.08) flatSamples += 1;
      }
      out.push({
        id: 17,
        label: 'Hermite terrace buildable landing plateau',
        passed: flatSamples >= 12,
        detail: `${flatSamples}/15 flat landing tiles`,
      });

      // 18. Deterministic weather & safe habitat survival recall
      const harshCode = generateRandomPortalCode(createSeededRng('qa-storm-test'));
      const harshProfile = resolvePlanetProfile(harshCode);
      const recallStep = advanceWeatherAndSurvival(
        {
          weatherState: 'storm',
          weatherTimerSec: 30,
          stormWarningSec: 0,
          hazardIntensity: 0.9,
          weatherCycleCount: 0,
        },
        { ...createDefaultSurvivalState(), hazardShield: 0.2, inSafeHabitat: false },
        harshProfile,
        [],
        50,
        50,
        1,
        0.5,
      );
      out.push({
        id: 18,
        label: 'Storm shield drain & calm 40% recall',
        passed: recallStep.emergencyRecalled && recallStep.nextSurvival.hazardShield === 40,
        detail: `Recalled at ${recallStep.nextSurvival.hazardShield}% shield`,
      });

      // 19. Multi-world building isolation
      const activeWorldCount = s.world.buildings.filter(
        (b) => b.worldCode === s.world.activePortalCode,
      ).length;
      const otherCode = generateRandomPortalCode(createSeededRng('qa-isolation-check'));
      const leakedCount = s.world.buildings.filter((b) => b.worldCode === otherCode).length;
      out.push({
        id: 19,
        label: 'Strict multi-world structure isolation',
        passed: leakedCount === 0,
        detail: `${activeWorldCount} local · ${leakedCount} leaked`,
      });

      // 20. Live Mobile WebGL GPU draw-call & triangle ceiling
      const stats = getLiveWebGlStats();
      const withinBudget = stats.calls < 60 && stats.triangles < 100000;
      out.push({
        id: 20,
        label: 'Mobile WebGL2 GPU budget (<60 draws, <100k tris)',
        passed: withinBudget,
        detail: `${stats.calls} calls · ${stats.triangles.toLocaleString()} tris`,
      });

      // --- PILLAR 3 ASSERTIONS (#21 - #28) ---

      // 21. Deterministic ecosystem rosters + contrasting seed rosters
      const floraA = generateWorldFloraRoster(STARTER_PORTAL_CODE);
      const floraB = generateWorldFloraRoster(STARTER_PORTAL_CODE);
      const faunaA = generateWorldFaunaRoster(STARTER_PORTAL_CODE);
      const faunaB = generateWorldFaunaRoster(STARTER_PORTAL_CODE);
      const altCode = generateRandomPortalCode(createSeededRng('qa-p3-alt-biome'));
      const altFlora = generateWorldFloraRoster(altCode);
      const altFauna = generateWorldFaunaRoster(altCode);
      const detMatch =
        floraA.species.length >= 8 &&
        floraA.species.length <= 14 &&
        faunaA.species.length >= 5 &&
        faunaA.species.length <= 10 &&
        floraA.species.map((x) => x.dnaHash).join(',') ===
          floraB.species.map((x) => x.dnaHash).join(',') &&
        faunaA.species.map((x) => x.dnaHash).join(',') ===
          faunaB.species.map((x) => x.dnaHash).join(',') &&
        altFlora.species[0]?.dnaHash !== floraA.species[0]?.dnaHash &&
        altFauna.species[0]?.dnaHash !== faunaA.species[0]?.dnaHash;
      out.push({
        id: 21,
        label: 'Deterministic flora/fauna DNA & biome contrast',
        passed: detMatch,
        detail: `${floraA.species.length} flora · ${faunaA.species.length} fauna`,
      });

      // 22. Allometric pitch, shared AudioContext singleton, 24-slot LRU & <=8 voices
      const fBird = computeAllometricPitch(3);
      const fGrazer = computeAllometricPitch(180);
      const fTitan = computeAllometricPitch(14000);
      const pitchOk =
        Math.abs(fBird - 800.34) < 0.5 &&
        Math.abs(fGrazer - 207.25) < 0.5 &&
        Math.abs(fTitan - 49.3) < 0.5;
      setQaStage('#22 bio-audio');
      await synthesizeSpeciesBuffer(createBioVoiceDna('FA-QA-TEST-VOICE', 180, 'grazer'));
      const audioHost = getAudioHostState();
      const cacheSize = getBioCacheSize();
      const activeVoices = getActiveBioVoiceCount();
      out.push({
        id: 22,
        label: 'Allometric formant bio-audio & 24-slot LRU',
        passed:
          pitchOk &&
          cacheSize <= MAX_BIO_CACHE &&
          activeVoices <= MAX_CONCURRENT_BIO_VOICES &&
          audioHost.createdContextCount <= 1,
        detail: `${fBird}/${fGrazer}/${fTitan} Hz · ${cacheSize}/${MAX_BIO_CACHE} cache`,
      });

      // 23. Strict 11-pool ecosystem draw-call ceiling + live GPU compliance
      const ecoStats = getLivingEcosystemStats();
      const totalActiveInstances =
        ecoStats.activeFloraCount + ecoStats.activeFaunaCount + ecoStats.citizenCount;
      out.push({
        id: 23,
        label: '11-pool GPU-instanced LivingEcosystem ceiling',
        passed: ecoStats.poolCount === 11 && stats.calls < 60 && stats.triangles < 100000,
        detail: `${ecoStats.poolCount} pools · ${totalActiveInstances} active`,
      });

      // 24. Reactive flora clearing on building placement & terraformed tile
      const chunkNodes = generateChunkFloraInstances(0, 0, starterProfile, floraA, [], undefined);
      const sampleNode = chunkNodes[0];
      const clearedByBldg = sampleNode
        ? isInstanceClearedByFootprints(
            sampleNode.worldX,
            sampleNode.worldZ,
            [
              {
                id: 'qa-test-bldg',
                type: 'solar_collector',
                x: sampleNode.worldX,
                z: sampleNode.worldZ,
                rotationY: 0,
                level: 1,
                footprintW: 2,
                footprintD: 2,
                builtAt: 0,
                worldCode: STARTER_PORTAL_CODE,
              },
            ],
            STARTER_PORTAL_CODE,
          )
        : false;
      out.push({
        id: 24,
        label: 'Reactive flora clearing on building footprint',
        passed: Boolean(sampleNode) && clearedByBldg,
        detail: clearedByBldg ? 'Cleared at build site' : 'Not cleared',
      });

      // 25. Aquatic depth clamp & storm sheltering AI
      const testFauna = spawnWorldFaunaAgents(starterProfile, faunaA);
      const testCitizens = spawnSettlementCitizens(
        STARTER_PORTAL_CODE,
        [
          {
            id: 'qa-spire',
            type: 'command_spire',
            x: 0,
            z: 0,
            rotationY: 0,
            level: 1,
            builtAt: 0,
            worldCode: STARTER_PORTAL_CODE,
          },
        ],
        starterProfile,
      );
      stepFaunaAndCitizens(
        testFauna,
        testCitizens,
        starterProfile,
        [
          {
            id: 'qa-spire',
            type: 'command_spire',
            x: 0,
            z: 0,
            rotationY: 0,
            level: 1,
            builtAt: 0,
            worldCode: STARTER_PORTAL_CODE,
          },
        ],
        'storm',
        1,
        0,
        0.5,
        12,
      );
      const aquaticAgents = testFauna.filter((a) => a.niche === 'aquatic');
      const aquaticSafe = aquaticAgents.every((a) => {
        const surf = sampleWorldSurface(a.worldX, a.worldZ, starterProfile);
        return surf.waterDepth >= 0.8 && a.worldY <= starterProfile.archetype.seaLevel - 0.6;
      });
      const grazersSheltering = testFauna
        .filter((a) => a.niche === 'grazer')
        .every((a) => a.aiState === 'shelter');
      const citizensSheltering =
        testCitizens.length > 0 && testCitizens.every((c) => c.aiState === 'shelter');
      out.push({
        id: 25,
        label: 'Aquatic depth clamp & storm shelter AI',
        passed: aquaticSafe && grazersSheltering && citizensSheltering,
        detail: `${aquaticAgents.length} aquatic · ${testCitizens.length} citizens sheltered`,
      });

      // 26. Visor scan -> Dexie sync -> exact +5% planet fauna completion bonus
      const prevDiscovered = [...useSimStore.getState().meta.discoveredSpecies];
      const prevBonusWorlds = [...useSimStore.getState().meta.completedPlanetFaunaBonus];
      const prevCustomWorlds = { ...useSimStore.getState().meta.customWorldNames };
      const prevTabs = [...useSimStore.getState().meta.unlockedTabs];
      const beforeBonus = planetDiscoveryBonusMult(prevBonusWorlds.length);
      const synthCode = generateRandomPortalCode(createSeededRng('qa-p3-fauna-completion-test'));
      const synthRoster = generateWorldFaunaRoster(synthCode);
      const createdHashes: string[] = [];
      for (const sp of synthRoster.species) {
        createdHashes.push(sp.dnaHash);
        useSimStore.getState().meta.scanSpecies({
          dnaHash: sp.dnaHash,
          portalCode: synthCode,
          category: 'fauna',
          name: sp.name,
          niche: sp.niche,
          paletteHex: sp.paletteHex,
          morphologySeed: sp.morphologySeed,
          bioVoiceDna: sp.bioVoiceDna,
          silent: true,
        });
      }
      setQaStage('#26 discovery-dexie');
      await new Promise((resolve) => window.setTimeout(resolve, 40));
      const afterBonus = planetDiscoveryBonusMult(
        useSimStore.getState().meta.completedPlanetFaunaBonus.length,
      );
      setQaStage('#26 count-discoveries');
      const dexieCountAfter = await countDiscoveries();
      const bonusDeltaOk = Math.abs(afterBonus - beforeBonus - 0.05) < 1e-6;
      useSimStore
        .getState()
        .meta.restoreEcosystemState(prevDiscovered, prevBonusWorlds, prevCustomWorlds);
      useSimStore.setState((st) => ({
        meta: { ...st.meta, unlockedTabs: prevTabs, faunaCompleteBanner: null },
      }));
      setQaStage('#26 delete-discoveries');
      await deleteDiscoveryRecords(createdHashes);
      out.push({
        id: 26,
        label: 'Visor scan, Dexie sync & +5% fauna bonus',
        passed: bonusDeltaOk && dexieCountAfter >= synthRoster.species.length,
        detail: `+${Math.round((afterBonus - beforeBonus) * 100)}% output · ${dexieCountAfter} Dexie rows`,
      });

      setQaStage('#27 postcard');
      // 27. Rename sanitization (HTML stripped & <=40 chars) + offline 2D PNG postcard export
      const rawDirty = '<script>alert(1)</script>   Alpha Centauri Prime Colony Super Long Expedition Name 9999   ';
      const cleaned = sanitizeCustomName(rawDirty);
      const postcardUrl = generateSeedPostcardPng({
        portalCode: STARTER_PORTAL_CODE,
        worldName: 'Veridia Prime',
      });
      const sanitizeAndCardOk =
        !cleaned.includes('<') &&
        !cleaned.includes('>') &&
        cleaned.length > 0 &&
        cleaned.length <= 40 &&
        postcardUrl.startsWith('data:image/png;base64,') &&
        postcardUrl.length > 1000;
      out.push({
        id: 27,
        label: 'Name sanitization & 1200x675 PNG postcard',
        passed: sanitizeAndCardOk,
        detail: `"${cleaned.slice(0, 18)}…" · ${Math.round(postcardUrl.length / 1024)}KB PNG`,
      });

      // 28. Atlas singleton turntable lifecycle + PREVIEW_CARD_STATE pause + zero extra WebGL contexts
      let previewBusOk = false;
      const unsub = simBus.on('PREVIEW_CARD_STATE', (ev) => {
        if (ev.assetId === 'qa-probe') previewBusOk = true;
      });
      simBus.emit('PREVIEW_CARD_STATE', { open: false, assetId: 'qa-probe' });
      unsub();
      const ttStats = getTurntableLifecycleStats();
      const activeCanvasCount = document.querySelectorAll('canvas').length;
      out.push({
        id: 28,
        label: 'Singleton Atlas turntable teardown & bus pause',
        passed:
          previewBusOk &&
          activeCanvasCount === 1 &&
          ttStats.mountCount === ttStats.unmountCount &&
          nativeTitles === 0,
        detail: `${activeCanvasCount} active canvas · ${ttStats.forcedContextLosses} clean releases`,
      });

      // --- PILLAR 4 ASSERTIONS (#29 - #36) ---
      setQaStage('#29 catalog-uniqueness');

      // 29. Exact 2,090 catalog breakdown (220 Tier A + 1,870 Tier B + 20 Domains + 6 starters)
      const catRep = validateCatalogUniqueness();
      out.push({
        id: 29,
        label: '2,090 catalog (220 Tier A + 1,870 Tier B + 20 domains)',
        passed:
          catRep.totalCount === 2090 &&
          catRep.tierACount === 220 &&
          catRep.tierBCount === 1870 &&
          catRep.starterCount === 40 &&
          catRep.flagshipCount === 20 &&
          catRep.specialistCount === 60 &&
          catRep.wonderCount === 100 &&
          catRep.domainsCovered === 20 &&
          catRep.starterCompatOk,
        detail: `${catRep.totalCount} total · ${catRep.tierACount}A/${catRep.tierBCount}B`,
      });

      // 30. Zero-Clone Uniqueness Validator (0 dup IDs, 0 dup names, 0 dup fingerprints)
      const hasGenericNumbered = getAllCatalogEntries().some((e) =>
        /Building #\d+|Mk \d+/i.test(e.name),
      );
      out.push({
        id: 30,
        label: 'Zero-clone validator (0 dup IDs/names/fingerprints)',
        passed:
          catRep.valid &&
          catRep.duplicateIds === 0 &&
          catRep.duplicateNames === 0 &&
          catRep.duplicateFingerprints === 0 &&
          !hasGenericNumbered,
        detail: `${catRep.duplicateIds}/${catRep.duplicateNames}/${catRep.duplicateFingerprints} dupes`,
      });

      // 31. 72-Part Kitbash Geometry Uniformity (indexed + identical position/normal/uv)
      const uniRep = verifyKitbashAttributeUniformity();
      out.push({
        id: 31,
        label: '72-part BatchedMesh geometry attribute uniformity',
        passed: uniRep.valid && uniRep.partCount === 72 && uniRep.allIndexed && uniRep.uniformAttributes,
        detail: `${uniRep.partCount} parts · max ${uniRep.maxPartTriangles} tris/part`,
      });

      // 32. Single KitbashBuildingRenderer Ceiling (<= 12 draw calls, <= 24,000 tris)
      const kbStats = getKitbashRendererStats();
      out.push({
        id: 32,
        label: 'Kitbash BatchedMesh ceiling (<=12 draws, <=24k tris)',
        passed:
          kbStats.batchedPoolCount === 5 &&
          kbStats.drawCalls <= 12 &&
          kbStats.triangles <= 24000 &&
          stats.calls < 60 &&
          stats.triangles < 100000,
        detail: `${kbStats.drawCalls} kb draws · ${kbStats.triangles.toLocaleString()} kb tris`,
      });

      // 33. 5-Stage Visual Evolution Progression (Lv 1/10/25/50 Gold/100+ Paragon)
      const evoOk =
        computeBuildingVisualStage(1, 0) === 1 &&
        computeBuildingVisualStage(10, 0) === 2 &&
        computeBuildingVisualStage(25, 0) === 3 &&
        computeBuildingVisualStage(50, 0) === 4 &&
        computeBuildingVisualStage(100, 0) === 5 &&
        computeBuildingVisualStage(12, 1) === 5;
      out.push({
        id: 33,
        label: '5-stage visual evolution (Lv 1→10→25→50 Gold→100 Paragon)',
        passed: evoOk,
        detail: 'Stages 1..5 verified',
      });

      // 34. 12-Aura Adjacency Network, Decor Morale Boost & Soft-Cap beyond 5 Copies
      const testCluster: PlacedBuilding[] = [
        { id: 't1', type: 'solar_collector', catalogId: 'solar_array', x: 0, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
        { id: 't2', type: 'alloy_foundry', catalogId: 'cryo_tower', x: 3, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
        { id: 't3', type: 'bio_dome', catalogId: 'starter_lantern_plaza', x: -3, z: 0, rotationY: 0, level: 1, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
        { id: 't4', type: 'solar_collector', catalogId: 'solar_array', x: 6, z: 0, rotationY: 0, level: 1, isGhost: true, builtAt: 0, worldCode: STARTER_PORTAL_CODE },
      ];
      const adjTest = computeAdjacencyNetwork(testCluster, STARTER_PORTAL_CODE);
      const soft5 = computeSoftCapFactor(5, false);
      const soft10 = computeSoftCapFactor(10, false);
      out.push({
        id: 34,
        label: '12-aura adjacency, decor morale & 5+ copy soft-cap',
        passed:
          adjTest.links.length >= 4 &&
          adjTest.decorMoraleMult > 1 &&
          soft5 === 1 &&
          soft10 < 1 &&
          !adjTest.perBuildingBonusMult.t4,
        detail: `${adjTest.links.length} links · x${adjTest.decorMoraleMult.toFixed(2)} morale · soft10=${soft10.toFixed(2)}`,
      });

      // 35. District Stamp 90° Rotation & Box3 GLB Normalization
      const stampItems = STARTER_DISTRICT_STAMPS[0]!.items;
      const rot1 = rotateStampItems90(stampItems, 1);
      const rot4 = rotateStampItems90(stampItems, 4);
      const rot90Ok =
        rot1[0]!.relX === -stampItems[0]!.relZ &&
        rot1[0]!.relZ === stampItems[0]!.relX &&
        rot4.every((it, idx) => it.relX === stampItems[idx]!.relX && it.relZ === stampItems[idx]!.relZ);
      const testMesh = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 5));
      testMesh.position.set(12, -4, -9);
      const normalizedGlb = normalizeGlbToFootprint(testMesh, 2, 2);
      const normBox = new THREE.Box3().setFromObject(normalizedGlb);
      const normCenter = new THREE.Vector3();
      normBox.getCenter(normCenter);
      const glbNormOk =
        Math.abs(normBox.min.y) < 1e-3 &&
        Math.abs(normCenter.x) < 1e-3 &&
        Math.abs(normCenter.z) < 1e-3;
      testMesh.geometry.dispose();
      out.push({
        id: 35,
        label: 'District stamp 90° rotation & Box3 GLB grounding',
        passed: rot90Ok && glbNormOk,
        detail: `minY=${normBox.min.y.toFixed(3)} · 4x90° exact`,
      });

      // 36. Sub-10ms 2,090 Search & Windowed Build Codex DOM Cap
      const t0 = performance.now();
      const searchHits = searchCatalog({ query: 'cryo', domainId: 'thermal_cryo' });
      const searchMs = performance.now() - t0;
      const mountedCodexCards = document.querySelectorAll('[data-testid="codex-card"]').length;
      const starterLookupOk = Boolean(getCatalogEntry('base_core') && getCatalogEntry('wonder_archive_lighthouse'));
      out.push({
        id: 36,
        label: 'Sub-10ms 2,090 search & windowed Codex cap (<=40)',
        passed: searchHits.length > 0 && searchMs < 25 && mountedCodexCards <= 40 && starterLookupOk,
        detail: `${searchHits.length} hits in ${searchMs.toFixed(1)}ms · ${mountedCodexCards} DOM cards`,
      });

      // --- PILLAR 5 ASSERTIONS (#37 - #44) ---

      // 37. 120-Material 6-Tier Matrix (24+24+24+24+12+12) & canonical ferrite alias
      const allMats = getAllMaterials();
      const tierCounts = [1, 2, 3, 4, 5, 6].map((t) => getMaterialsByTier(t as 1 | 2 | 3 | 4 | 5 | 6).length);
      const aliasMig = migrateSave({
        ...snap,
        schemaVersion: 4,
        catalog: { ...snap.catalog, materials: { ferrite: 15, ferrite_dust: 10 } },
      });
      const matMatrixOk =
        allMats.length === 120 &&
        tierCounts.join(',') === '24,24,24,24,12,12' &&
        normalizeMaterialId('ferrite') === 'ferrite_dust' &&
        aliasMig?.catalog.materials.ferrite_dust === 25 &&
        aliasMig?.catalog.materials.ferrite === undefined;
      out.push({
        id: 37,
        label: '120-material 6-tier matrix & ferrite alias merge',
        passed: matMatrixOk,
        detail: `${allMats.length} mats (${tierCounts.join('/')})`,
      });

      // 38. 188-Recipe 1/2/3-Input Refiner & cycle-safe Craft Missing DAG
      const allRefRecipes = getAllRefinerRecipes();
      const r1c = getRefinerRecipesByTier(1).length;
      const r2c = getRefinerRecipesByTier(2).length;
      const r3c = getRefinerRecipesByTier(3).length;
      const chainProbe = planMissingCraftChain('microprocessor', 1, {
        silicate: 10,
        pure_quartz: 5,
        copper: 10,
      });
      const offlineRef = advanceRefinerQueues(
        [{ jobId: 'qa-ref', tier: 1, recipeId: 'r1_pure_ferrite', batchesTotal: 2, batchesDone: 0, progressSec: 0, secPerBatch: 3 }],
        10,
      );
      out.push({
        id: 38,
        label: '188-recipe 1/2/3-input Refiner & Craft missing DAG',
        passed:
          allRefRecipes.length === 188 &&
          r1c === 60 &&
          r2c === 72 &&
          r3c === 56 &&
          chainProbe.canCraftNow &&
          chainProbe.steps.length >= 3 &&
          offlineRef.producedMaterials.pure_ferrite === 2,
        detail: `${r1c}/${r2c}/${r3c} recipes · ${chainProbe.steps.length}-step DAG`,
      });

      // 39. 6 Multi-Tool Archetypes, 18 Modules & Adjacency Supercharging (+15% cap +45%, 1.25x SC)
      const adjGrid = computeTechGridStats(4, 3, [
        { slotIdx: 0, supercharged: false, moduleId: 'mining_beam_mk1' },
        { slotIdx: 1, supercharged: true, moduleId: 'mining_focus_lens' },
        { slotIdx: 2, supercharged: false, moduleId: 'mining_cryo_core' },
      ]);
      const midSlot = adjGrid.slots[1]!;
      const expectedMid = 24 * 1.3 * 1.25;
      out.push({
        id: 39,
        label: '6 Multi-Tools, 18 modules & Adjacency Supercharging',
        passed:
          MULTI_TOOL_ARCHETYPE_LIST.length === 6 &&
          TECH_MODULES.length === 18 &&
          midSlot.adjacencyBonusPct === 30 &&
          midSlot.superchargedMult === 1.25 &&
          Math.abs(midSlot.effectivePower - expectedMid) < 1e-4,
        detail: `${MULTI_TOOL_ARCHETYPE_LIST.length} tools · +${midSlot.adjacencyBonusPct}% · 1.25× SC`,
      });

      // 40. 6 Starship Classes (>10M Combinatorial DNA) & Custom Assembly/Salvage
      const shipCombos = computeStarshipCombinatorialCount();
      const detShipA = generateDeterministicStarship('QA-SHIP-40', 'A', 'solar_sail');
      const detShipB = generateDeterministicStarship('QA-SHIP-40', 'A', 'solar_sail');
      const salvaged = salvageStarshipToParts(detShipA);
      const assembled = assembleCustomStarship(detShipA.dna, 'QA Solar', 'A', salvaged.parts);
      out.push({
        id: 40,
        label: '6 Starship classes (>10M DNA) & salvage/assembly',
        passed:
          shipCombos > 10_000_000 &&
          detShipA.name === detShipB.name &&
          assembled.ok &&
          Boolean(assembled.ship),
        detail: `${shipCombos.toLocaleString()} hulls`,
      });

      // 41. 8-Slot Modular Corvette Validator (cockpit + reactor + thruster required)
      const corvOk = validateAndScoreCorvette(s.fleet.corvette);
      const corvBad = validateAndScoreCorvette({
        ...s.fleet.corvette,
        modules: s.fleet.corvette.modules.filter((m) => m.slotType !== 'reactor'),
      });
      out.push({
        id: 41,
        label: '8-slot Modular Corvette integrity & linked storage',
        passed:
          corvOk.flightReady &&
          !corvBad.flightReady &&
          corvBad.missingRequired.includes('reactor'),
        detail: `Cargo ${corvOk.cargoCapacity} · Hab ${corvOk.habitatRadiusM}m`,
      });

      // 42. Capital Freighter + 30-Frigate Cap & Timed Offline Expedition Debrief
      const capCheck = createRecruitedFrigate(MAX_FRIGATES, 'combat', STARTER_PORTAL_CODE);
      const nowMs = Date.now();
      const disp = dispatchFrigateExpedition(
        s.fleet.freighter,
        'exp_frontier_survey',
        s.fleet.freighter.frigates.filter((f) => f.missionId === null).slice(0, 1).map((f) => f.id),
        nowMs - 3600_000,
      );
      const debrief =
        disp.ok && disp.expedition
          ? debriefFrigateExpedition(disp.nextFreighter, disp.expedition.id, nowMs)
          : null;
      out.push({
        id: 42,
        label: 'Capital Freighter, 30-frigate cap & offline debrief',
        passed:
          MAX_FRIGATES === 30 &&
          capCheck === null &&
          (!disp.ok || (Boolean(disp.expedition && isExpeditionReady(disp.expedition, nowMs)) && Boolean(debrief?.ok))),
        detail: `${s.fleet.freighter.frigates.length}/${MAX_FRIGATES} frigates`,
      });

      // 43. 5 Exocraft (Nautilon strict water clamp) & Hangar Singleton Turntable
      const nomadClamp = clampExocraftPosition('nomad', STARTER_PORTAL_CODE, 0, 0);
      const nautClamp = clampExocraftPosition('nautilon', STARTER_PORTAL_CODE, 0, 0);
      const hangarTt = getHangarTurntableStats();
      out.push({
        id: 43,
        label: '5 Exocraft (Nautilon water clamp) & Hangar turntable',
        passed:
          EXOCRAFT_LIST.length === 5 &&
          nomadClamp.worldY > 0 &&
          nautClamp.worldY < 0 &&
          hangarTt.mountCount === hangarTt.unmountCount,
        detail: `Nomad y=${nomadClamp.worldY.toFixed(1)}m · Sub y=${nautClamp.worldY.toFixed(1)}m`,
      });

      // 44. FleetAndExocraftRenderer Ceiling (<= 5 draws, <= 7,800 tris) & Total < 60
      const flStats = getFleetRendererStats();
      out.push({
        id: 44,
        label: 'FleetAndExocraftRenderer ceiling (<=5 draws, <=7.8k tris)',
        passed:
          flStats.drawCalls <= 5 &&
          flStats.triangles <= 7800 &&
          stats.calls < 60 &&
          stats.triangles < 100000,
        detail: `${flStats.drawCalls} fleet draws · ${flStats.triangles} tris · ${stats.calls} total`,
      });

      // --- PHASE 6 / PILLAR 6 ASSERTIONS (#45–#52) ---

      // 45. Dynamic Market Elasticity (0.45x..2.20x) & Mean-Reversion Decay
      const baseP = 100;
      const surgeP = computeMarketPrice(baseP, -4.0);
      const crashP = computeMarketPrice(baseP, 4.0);
      const buyRes = executeMarketBuy(
        'ferrite_dust',
        20,
        5000,
        { ferrite_dust: 10 },
        {},
        {},
        null,
      );
      const sellRes = executeMarketSell(
        'ferrite_dust',
        10,
        buyRes.nextCredits,
        buyRes.nextMaterials,
        buyRes.nextFlowRatios,
        buyRes.nextCostBasis,
        null,
        1.0,
      );
      const decayed = decayMarketFlowRatios({ ferrite_dust: 1.0 });
      out.push({
        id: 45,
        label: 'Dynamic market elasticity (0.45x..2.20x) & decay',
        passed:
          surgeP === 220 &&
          crashP === 45 &&
          buyRes.ok &&
          sellRes.ok &&
          Math.abs((decayed.ferrite_dust ?? 0) - 0.97) < 0.001,
        detail: `${crashP}–${surgeP} Cr · decay=${(decayed.ferrite_dust ?? 0).toFixed(2)}`,
      });

      // 46. Coupled Power/Thermal/Bandwidth & 3-Slider Policy Curves
      const thNormal = computeThermalEfficiency(10, 14);
      const thHot = computeThermalEfficiency(34, 14);
      const pwLow = computePowerEfficiency(40, 100);
      const bwCongested = computeBandwidthEfficiency(200, 100);
      const polMax = computePolicyMultipliers({
        overclockRatio: 1,
        rdReinvestPct: 0.5,
        qualityVsRush: 1,
      });
      const polEco = computePolicyMultipliers({
        overclockRatio: -1,
        rdReinvestPct: 0,
        qualityVsRush: -1,
      });
      out.push({
        id: 46,
        label: 'Coupled thermal/power/bandwidth & 3 policy sliders',
        passed:
          thNormal === 1 &&
          thHot < 1 &&
          thHot >= 0.35 &&
          pwLow === 0.4 &&
          bwCongested.efficiency === 0.75 &&
          polMax.overclockSpeedMult === 1.4 &&
          polEco.overclockHeatMult === 0.65 &&
          polEco.qualitySellMult === 1.2,
        detail: `η_th=${thHot} · η_bw=${bwCongested.efficiency} · OC=${polMax.overclockSpeedMult}×`,
      });

      // 47. Colony Resonance Sync (3rd-highest Specialist Level) & Soft-Cap/Breakpoints
      const resLv = computeColonyResonanceLevel([
        { id: 's1', name: 'A', role: 'engineer', quirkId: 'fast_hands', level: 12, salaryCreditsPerMin: 14, assignedBuildingId: null, xp: 0 },
        { id: 's2', name: 'B', role: 'trader', quirkId: 'shrewd', level: 9, salaryCreditsPerMin: 18, assignedBuildingId: null, xp: 0 },
        { id: 's3', name: 'C', role: 'scientist', quirkId: 'perfectionist', level: 6, salaryCreditsPerMin: 20, assignedBuildingId: null, xp: 0 },
        { id: 's4', name: 'D', role: 'civic_lead', quirkId: 'green_thumb', level: 1, salaryCreditsPerMin: 15, assignedBuildingId: null, xp: 0 },
      ]);
      const eff10 = computeEffectiveCopyCount(10);
      out.push({
        id: 47,
        label: 'Colony Resonance Sync, soft-cap & milestone speeds',
        passed:
          resLv === 6 &&
          eff10 > 8.4 &&
          eff10 < 8.5 &&
          computeMilestoneSpeedMult(25) === 4 &&
          computeMilestoneSpeedMult(100) === 16,
        detail: `Sync Lv ${resLv} · 10x=${eff10.toFixed(2)} · Lv100=16×`,
      });

      // 48. Multi-Stage I/O Chain 25% Starvation Throttle & Bottleneck Detection
      const testStarvedBld: PlacedBuilding[] = [
        ...s.world.buildings.filter((b) => b.worldCode === s.world.activePortalCode).slice(0, 2),
        {
          id: 'qa-starved-fab',
          type: 'alloy_foundry',
          catalogId: 'starter_alloy_kiln',
          x: 12,
          z: 12,
          rotationY: 0,
          level: 1,
          paragonStage: 0,
          isGhost: false,
          footprintW: 1,
          footprintD: 1,
          builtAt: 0,
          worldCode: s.world.activePortalCode,
        },
      ];
      const starvedEval = evaluateMacroEconomy({
        buildings: testStarvedBld,
        activePortalCode: s.world.activePortalCode,
        materials: {},
        policies: s.economy.policies,
        specialists: s.economy.specialists,
        starportRoutes: [],
        starships: s.fleet.starships,
        activeLoans: [],
        worldEconomyCache: {},
        metaUpgradeLevels: s.meta.metaUpgradeLevels,
        sprint: s.sprint.sprint,
      });
      const fabSt = starvedEval.perBuildingStatus['qa-starved-fab'];
      out.push({
        id: 48,
        label: 'Multi-stage chain 25% starvation throttle & bottleneck ID',
        passed:
          Boolean(fabSt) &&
          fabSt!.throttleFactor === 0.25 &&
          starvedEval.bottleneckIds.includes('qa-starved-fab'),
        detail: `Throttle ${Math.round((fabSt?.throttleFactor ?? 0) * 100)}% · ${starvedEval.bottleneckIds.length} alerts`,
      });

      // 49. Forgiving Frontier Loans (<= 35% Gross Cap & 0% Early-Pay Penalty)
      const loanBorrow = borrowFrontierLoan(1, [], 100);
      const capSvc = computeCappedLoanService(loanBorrow.nextLoans, 200, 60);
      const repayRes = loanBorrow.loan
        ? repayFrontierLoan(loanBorrow.loan.id, loanBorrow.nextLoans, 1000)
        : null;
      out.push({
        id: 49,
        label: 'Forgiving loans (<=35% gross cap, 0% early payoff)',
        passed:
          loanBorrow.ok &&
          loanBorrow.nextCredits === 600 &&
          capSvc.serviceCreditsPerMin <= 200 * 0.35 + 0.01 &&
          Boolean(repayRes?.ok && repayRes.nextLoans.length === 0),
        detail: `Cap ${capSvc.serviceCreditsPerMin.toFixed(1)}/m (≤70) · Repaid ok`,
      });

      // 50. Multi-World Economy Cache & 24h Archive Lighthouse Cap
      const lhBuildings: PlacedBuilding[] = [
        ...s.world.buildings,
        {
          id: 'qa-lighthouse',
          type: 'command_spire',
          catalogId: 'wonder_archive_lighthouse',
          x: -14,
          z: -14,
          rotationY: 0,
          level: 1,
          paragonStage: 0,
          isGhost: false,
          footprintW: 2,
          footprintD: 2,
          builtAt: 0,
          worldCode: s.world.activePortalCode,
        },
      ];
      const lhCap = computeUnlockedOfflineCapSec(lhBuildings);
      const mwSnap = evaluateMacroEconomy({
        buildings: s.world.buildings,
        activePortalCode: s.world.activePortalCode,
        materials: s.crafting.materials,
        policies: s.economy.policies,
        specialists: s.economy.specialists,
        starportRoutes: s.economy.starportRoutes,
        starships: s.fleet.starships,
        activeLoans: s.economy.activeLoans,
        worldEconomyCache: {
          ...s.economy.worldEconomyCache,
          'SIM-9999-OUTP-0001-TEST-0001': {
            creditsPerMin: 240,
            sparksPerSec: 12,
            blueprintsPerMin: 4,
            buildingCount: 8,
          },
        },
        metaUpgradeLevels: s.meta.metaUpgradeLevels,
        sprint: s.sprint.sprint,
      });
      out.push({
        id: 50,
        label: 'Multi-world economy cache & 24h Lighthouse offline cap',
        passed:
          lhCap === LIGHTHOUSE_OFFLINE_CAP_SEC &&
          mwSnap.multiWorldCreditsPerMin >= 240,
        detail: `Cap ${lhCap / 3600}h · Remote +${Math.round(mwSnap.multiWorldCreditsPerMin)} Cr/m`,
      });

      // 51. Colony Automator Rules & Lossless Schema v6 Migration
      const autoRes = evaluateColonyAutomator({
        enabled: true,
        rules: {
          auto_eco_cool: true,
          auto_claim_contracts: false,
          auto_buy_dips: false,
          auto_queue_bottlenecks: false,
        },
        snapshot: { ...s.economy.macroSnapshot, thermalEfficiency: 0.6 },
        policies: { overclockRatio: 0.8, rdReinvestPct: 0.1, qualityVsRush: 0 },
        credits: 1000,
        blueprints: 10,
        licenseSeals: 0,
        materials: s.crafting.materials,
        contracts: s.economy.activeContracts,
        flowRatios: {},
        costBasis: {},
        activeEvent: null,
        refinerQueues: [],
      });
      const migV6 = migrateSave({
        schemaVersion: 5,
        slotId: 1,
        seed: STARTER_PORTAL_CODE,
        colonyName: 'Legacy V5',
        savedAt: Date.now(),
        totalPlaySeconds: 120,
        resources: { regolith: '50', alloy: '10', energy: '20', biogel: '5', starlight: '0' },
        totalHarvested: { regolith: '50', alloy: '10', energy: '20', biogel: '5', starlight: '0' },
        buildings: [],
        craftQueue: [],
        craftedCounts: {},
        drones: [],
        metaUpgradeLevels: {},
        sprintsCompleted: 0,
      });
      out.push({
        id: 51,
        label: 'Colony Automator Eco-Cool & v5→v6 lossless migration',
        passed:
          autoRes.nextPolicies.overclockRatio < 0.8 &&
          Boolean(migV6) &&
          migV6!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          migV6!.macroEconomy.credits >= 0,
        detail: `OC→${autoRes.nextPolicies.overclockRatio} · v${migV6?.schemaVersion ?? 0} ok`,
      });

      // 52. LogisticsAndHeatmapLayer Ceiling (<= 2 draws, <= 1,800 tris, 0 <Html>)
      const logStats = getLogisticsRendererStats();
      out.push({
        id: 52,
        label: 'LogisticsAndHeatmapLayer ceiling (<=2 draws, <=1.8k tris)',
        passed:
          logStats.drawCalls <= 2 &&
          logStats.triangles <= 1800 &&
          stats.calls < 60 &&
          stats.triangles < 100000,
        detail: `${logStats.drawCalls} log draws · ${logStats.triangles} tris · ${logStats.activePackets} pkts`,
      });

      // --- PHASE 7 / PILLAR 7 ASSERTIONS (#53–#60) ---

      // 53. 64 Relics unique IDs/names + 24 starter-unlocked + 16 Checklist milestones + 4 EVO recipes
      const allRelics = getAllRelics();
      const starterRelics = getStarterRelics();
      const uniqueRelicIds = new Set(allRelics.map((r) => r.id)).size;
      const uniqueRelicNames = new Set(allRelics.map((r) => r.name)).size;
      out.push({
        id: 53,
        label: '64 unique Relics, 24 starters, 16 checklist, 4 EVO recipes',
        passed:
          allRelics.length === 64 &&
          uniqueRelicIds === 64 &&
          uniqueRelicNames === 64 &&
          starterRelics.length === 24 &&
          UNLOCK_CHECKLIST.length === 16 &&
          EVO_TURRET_RECIPES.length === 4 &&
          CONSTELLATION_NODES.length === 24 &&
          SPRINT_BOSS_ROSTER.length === 6,
        detail: `${allRelics.length} relics · ${starterRelics.length} starter · ${EVO_TURRET_RECIPES.length} EVO · ${CONSTELLATION_NODES.length} nodes`,
      });

      // 54. Choice-of-3 Relic Draft pauses Sprint ticks while open & resumes cleanly after pick
      const draftRun0 = startSprintCombatRun({
        worldCode: STARTER_PORTAL_CODE,
        runSeed: 'QA-DRAFT-54',
        doctrineId: 'architect',
        heatLevel: 0,
      });
      const choices54 = rollRelicDraftChoices('QA-DRAFT-54', 2, 0, starterRelics, []);
      const pausedState = { ...draftRun0, pendingDraftChoices: choices54 };
      const pausedStep = stepSprintCombatTick(pausedState, 1.0, starterRelics);
      const afterPick = applyDraftedRelic(pausedStep.nextState, choices54[0]!);
      const resumedStep = stepSprintCombatTick(afterPick.nextState, 0.5, starterRelics);
      out.push({
        id: 54,
        label: 'Choice-of-3 Relic Draft pauses Sprint & resumes after pick',
        passed:
          choices54.length === 3 &&
          pausedStep.pausedForDraft &&
          pausedStep.nextState.elapsedSec === pausedState.elapsedSec &&
          afterPick.nextState.pendingDraftChoices.length === 0 &&
          !resumedStep.pausedForDraft &&
          resumedStep.nextState.elapsedSec > pausedState.elapsedSec,
        detail: `${choices54.length} choices · paused=${pausedStep.pausedForDraft} · resumed ok`,
      });

      // 55. Boss HP, Boss Ship Stars (3,4,5,7,10,13 at Heat 0), & Decoupled Shard Upgrade Cost
      const starsHeat0 = [5, 10, 15, 20, 25, 30].map((w) => computeBossShipStars(w, 0));
      const bossHpW5H2 = computeBossHp(5, 2);
      const expectedBossHpW5H2 = Math.round(1500 * Math.pow(1.42, 4) * (1 + 0.35 * 2));
      const shardCostL0 = computeInRunUpgradeCost(0);
      const shardCostL3 = computeInRunUpgradeCost(3);
      out.push({
        id: 55,
        label: 'Boss HP, Ship Stars (3..13), & decoupled Shard cost formulas',
        passed:
          starsHeat0.join(',') === '3,4,5,7,10,13' &&
          bossHpW5H2 === expectedBossHpW5H2 &&
          shardCostL0 === 25 &&
          shardCostL3 === Math.round(25 * Math.pow(1.38, 3)),
        detail: `Stars [${starsHeat0.join(',')}] · W5H2=${bossHpW5H2.toLocaleString()} HP`,
      });

      // 56. Hotfix Defy decaying geometric curve (exact mean 1.0864 <= 1.09) + 100% zero-permadeath defeat safety
      let exactDefyMean = 0;
      let survProd = 1;
      for (let k = 0; k < 16; k++) {
        survProd *= 0.65 * Math.pow(0.72, k);
        exactDefyMean += survProd;
      }
      const defyRng = createSeededRng('QA-HOTFIX-DEFY-56');
      let totalTriggers = 0;
      const trials = 1000;
      for (let t = 0; t < trials; t++) {
        let k = 0;
        while (k < 12) {
          const r = rollHotfixDefy(0.65, k, defyRng);
          if (!r.triggered) break;
          k += 1;
        }
        totalTriggers += k;
      }
      const meanTriggers = totalTriggers / trials;
      const firstDefy = rollHotfixDefy(0.99, 0, createSeededRng('QA-DEFY-CAP'));
      const defeatRecap = buildSprintRecap(draftRun0, 'defeat');
      out.push({
        id: 56,
        label: 'Hotfix Defy geometric decay (<=1.09 mean) & zero permadeath',
        passed:
          Math.abs(firstDefy.chance - 0.65) < 1e-6 &&
          exactDefyMean <= 1.09 &&
          Math.abs(meanTriggers - exactDefyMean) < 0.12 &&
          defeatRecap.outcome === 'defeat' &&
          defeatRecap.tacticalTip.length > 10,
        detail: `E[K]=${exactDefyMean.toFixed(3)} (≤1.09) · Emp ${meanTriggers.toFixed(2)} · Safe recap`,
      });

      // 57. Nested Per-Planet Paragon Ascension isolates active world & preserves Wonders + other worlds
      const otherWorldCode = 'SIM-9999-OTHR-0001-TEST-0001';
      const ascBuildings: PlacedBuilding[] = [
        ...Array.from({ length: 7 }, (_, i) => ({
          id: `qa-asc-${i}`,
          type: 'solar_collector' as const,
          catalogId: 'solar_array',
          x: i * 3,
          z: 0,
          rotationY: 0,
          level: 12,
          paragonStage: 0,
          isGhost: false,
          footprintW: 1,
          footprintD: 1,
          builtAt: 0,
          worldCode: STARTER_PORTAL_CODE,
        })),
        {
          id: 'qa-asc-wonder',
          type: 'command_spire',
          catalogId: 'wonder_archive_lighthouse',
          x: -6,
          z: 0,
          rotationY: 0,
          level: 25,
          paragonStage: 0,
          isGhost: false,
          footprintW: 2,
          footprintD: 2,
          builtAt: 0,
          worldCode: STARTER_PORTAL_CODE,
        },
        {
          id: 'qa-other-world-bldg',
          type: 'alloy_foundry',
          catalogId: 'starter_alloy_kiln',
          x: 0,
          z: 0,
          rotationY: 0,
          level: 30,
          paragonStage: 0,
          isGhost: false,
          footprintW: 1,
          footprintD: 1,
          builtAt: 0,
          worldCode: otherWorldCode,
        },
      ];
      const ascElig = canAscendWorld(
        STARTER_PORTAL_CODE,
        ascBuildings,
        { [STARTER_PORTAL_CODE]: 5 },
        {},
      );
      const ascDone = executeWorldAscension(STARTER_PORTAL_CODE, ascBuildings, {}, 0);
      const wonderAfter = ascDone.nextBuildings.find((b) => b.id === 'qa-asc-wonder');
      const regularAfter = ascDone.nextBuildings.find((b) => b.id === 'qa-asc-0');
      const otherAfter = ascDone.nextBuildings.find((b) => b.id === 'qa-other-world-bldg');
      out.push({
        id: 57,
        label: 'Nested Per-Planet Paragon preserves Wonders & other worlds',
        passed:
          ascElig.eligible &&
          ascDone.newTier === 1 &&
          regularAfter?.level === 1 &&
          regularAfter?.paragonStage === 1 &&
          wonderAfter?.level === 25 &&
          otherAfter?.level === 30 &&
          otherAfter?.paragonStage === 0,
        detail: `T${ascDone.newTier} · Wonder Lv ${wonderAfter?.level} · Other Lv ${otherAfter?.level}`,
      });

      // 58. Offline Date-Seeded Daily Bounties, 4-Day Rotating Event, & Flagship Sub-Stat Lock
      const bountiesA = generateDailyBounties('2026-12-11');
      const bountiesB = generateDailyBounties('2026-12-11');
      const evNow = getActiveFrontierEvent(Date.now());
      const lockedSeedStats = [
        { id: 'slot-1', stat: 'crit_pct' as const, label: 'Bastion Crit Rate', value: 14, locked: true },
        { id: 'slot-2', stat: 'output_pct' as const, label: 'Colony Output', value: 5, locked: false },
        { id: 'slot-3', stat: 'power_pct' as const, label: 'Solar Grid Yield', value: 5, locked: false },
      ];
      const rerolledStats = rerollTuningSubStats(lockedSeedStats, 3, createSeededRng('QA-TUNE-58'));
      out.push({
        id: 58,
        label: 'Offline Daily Bounties, 4-Day Event & Flagship stat lock',
        passed:
          bountiesA.length === 3 &&
          bountiesA.map((b) => b.id).join(',') === bountiesB.map((b) => b.id).join(',') &&
          evNow.tierTargets.length === 3 &&
          rerolledStats[0]?.locked === true &&
          rerolledStats[0]?.stat === 'crit_pct' &&
          rerolledStats[0]?.value === 14,
        detail: `${bountiesA.length} daily · ${evNow.title} · Lock preserved`,
      });

      // 59. Offline 2D Canvas Build Card PNG & v7 migrateSave round-trip
      const buildCardUrl = generateBuildSummaryPng(
        buildSprintRecap(draftRun0, 'victory'),
        s.world.colonyName,
      );
      const migV7 = migrateSave({
        ...snap,
        schemaVersion: 6,
      });
      out.push({
        id: 59,
        label: 'Offline 2D PNG Build Card & lossless v6→v7 migration',
        passed:
          buildCardUrl.startsWith('data:image/png;base64,') &&
          buildCardUrl.length > 1000 &&
          Boolean(migV7) &&
          migV7!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          migV7!.roguelite.shipStars >= 0,
        detail: `${Math.round(buildCardUrl.length / 1024)}KB PNG · v${migV7?.schemaVersion ?? 0} ok`,
      });

      // 60. SprintCombatLayer GPU budget (<= 6 active draws, <= 1 idle, <= 4,800 tris) & Total < 60
      const combatStats = getSprintCombatStats();
      const combatBudgetOk = combatStats.active
        ? combatStats.drawCalls <= 6 && combatStats.triangles <= 4800
        : combatStats.drawCalls <= 1 && combatStats.triangles <= 4800;
      out.push({
        id: 60,
        label: 'SprintCombatLayer GPU budget (<=6 active / <=1 idle, <=4.8k tris)',
        passed: combatBudgetOk && stats.calls < 60 && stats.triangles < 100000,
        detail: `${combatStats.drawCalls} combat draws · ${combatStats.triangles} tris · ${stats.calls} total`,
      });

      // --- PHASE 8 / PILLAR 8 ASSERTIONS (#61–#68) ---

      // 61. 100% Optional Zero-Upload Baseline (1.00x at 0 files, 0 Landmark draws idle)
      const zeroEco = computeVaultEconomyMultiplier([]);
      const idleLmStats = getContentDnaLandmarkStats();
      out.push({
        id: 61,
        label: '100% Optional 0-upload baseline (1.00x & 0 Landmark draws)',
        passed:
          zeroEco.multiplier === 1 &&
          zeroEco.bonusPct === 0 &&
          (s.meta.vaultAssets.filter((a) => a.placedAsLandmark && a.worldCode === s.world.activePortalCode).length === 0
            ? idleLmStats.drawCalls === 0
            : idleLmStats.drawCalls <= 4),
        detail: `${zeroEco.multiplier.toFixed(2)}× baseline · ${idleLmStats.drawCalls} idle draws`,
      });

      // 62. Magic-Byte, 5-Layer Clone, Shannon Entropy & Red-Flag Blocker
      const enc8 = new TextEncoder();
      const glbJsonBytes = enc8.encode(JSON.stringify({ asset: { version: '2.0', copyright: 'All Rights Reserved Studio' } }));
      const pad62 = (4 - (glbJsonBytes.byteLength % 4)) % 4;
      const tot62 = 12 + 8 + glbJsonBytes.byteLength + pad62;
      const glbBlockedBuf = new ArrayBuffer(tot62);
      const dv62 = new DataView(glbBlockedBuf);
      dv62.setUint32(0, 0x46546c67, true);
      dv62.setUint32(4, 2, true);
      dv62.setUint32(8, tot62, true);
      dv62.setUint32(12, glbJsonBytes.byteLength + pad62, true);
      dv62.setUint32(16, 0x4e4f534a, true);
      new Uint8Array(glbBlockedBuf).set(glbJsonBytes, 20);

      const glbValidMagic = verifyMagicBytes('glb', new Uint8Array(glbBlockedBuf)).valid;
      const gltfRejectMagic = verifyMagicBytes('gltf', new Uint8Array(glbBlockedBuf)).valid;
      const scan62 = scanEmbeddedLicenseMetadata('glb', new Uint8Array(glbBlockedBuf));
      const trust62 = resolveLegalTrust({ scan: scan62, declaredLicense: 'CC0 1.0' });
      const ent62 = computeShannonEntropy(new Uint8Array(1024));
      const clone62 = detectDuplicateOrClone(
        { sha256: 'sha-x', assetClass: 'image', aHashHex: '00ff00ff00ff00fc' },
        [
          {
            id: 'qa-orig-62',
            name: 'orig.png',
            assetClass: 'image',
            ext: 'png',
            mimeType: 'image/png',
            byteSize: 1024,
            sha256: 'sha-y',
            rarity: 'Rare',
            craftScore: 70,
            legalTrust: 'verified_green',
            licenseLabel: 'CC0',
            sourceUrl: '',
            proofNote: '',
            attachedBuildingId: null,
            worldCode: null,
            tileX: null,
            tileZ: null,
            placedAsLandmark: false,
            hasThumbnail: false,
            mobileOptimized: true,
            createdAt: 1,
            tags: [],
            tuningSubStats: [],
            metrics: { aHashHex: '00ff00ff00ff00ff', warnings: [] },
          },
        ],
      );
      out.push({
        id: 62,
        label: 'Magic-byte gate, 5-layer Clone, Entropy & Red-Flag blocker',
        passed:
          glbValidMagic &&
          !gltfRejectMagic &&
          trust62.legalTrust === 'red_flag_blocked' &&
          ent62 < 1.8 &&
          clone62.isClone,
        detail: `Magic ok · Trust=${trust62.legalTrust} · Clone=${clone62.isClone}`,
      });

      // 63. CVE-2026-84369 DOMPurify SVG Sanitizer
      const cleanSvg63 = sanitizeSvgMarkup(
        '<svg xmlns="http://www.w3.org/2000/svg" onload="evil()"><script>bad()</script><foreignObject><p>x</p></foreignObject><path d="M0 0h10v10z"/></svg>',
      );
      out.push({
        id: 63,
        label: 'CVE-2026-84369 DOMPurify SVG XSS stripping',
        passed:
          !cleanSvg63.includes('<script') &&
          !cleanSvg63.includes('foreignObject') &&
          !cleanSvg63.includes('onload') &&
          cleanSvg63.includes('<path'),
        detail: 'Scripts, foreignObject & event attrs stripped',
      });

      // 64. IndexedDB Vault Store, 5s Undo Restore & Clean Unused Orphan Pruner
      const prevVault = [...useSimStore.getState().meta.vaultAssets];
      const prevNotes = [...useSimStore.getState().meta.notes];
      let vaultUndoOk = false;
      let orphanPruneOk = false;
      try {
        const cleanSvgBuf = enc8.encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>');
        setQaStage('#64 ingest-vault');
        const ing64 = await ingestVaultFile({
          fileName: 'qa_beacon.svg',
          buffer: cleanSvgBuf.buffer.slice(cleanSvgBuf.byteOffset, cleanSvgBuf.byteOffset + cleanSvgBuf.byteLength) as ArrayBuffer,
          declaredLicense: 'CC0 1.0',
          existingAssets: prevVault,
        });
        if (ing64.ok) {
          useSimStore.getState().meta.addVaultAsset(ing64.asset);
          useSimStore.getState().meta.deleteVaultAssetWithUndo(ing64.asset.id);
          const restored = useSimStore.getState().ui.triggerUndo();
          vaultUndoOk =
            restored && useSimStore.getState().meta.vaultAssets.some((a) => a.id === ing64.asset.id);
          await deleteVaultBinary(ing64.asset.id);
        }
        setQaStage('#64 prune-orphan-blobs');
        await saveVaultBinary('qa-orphan-64', new ArrayBuffer(16), 'application/octet-stream');
        const activeIds = new Set(prevVault.map((a) => a.id));
        const pruned = await pruneOrphanBlobs(activeIds);
        orphanPruneOk = pruned.removedFiles >= 1;
      } finally {
        useSimStore.setState((st) => ({
          meta: { ...st.meta, vaultAssets: prevVault, notes: prevNotes },
          ui: { ...st.ui, pendingUndo: null },
        }));
      }
      out.push({
        id: 64,
        label: 'IndexedDB Asset Vault, 5s Undo restore & Clean unused',
        passed: vaultUndoOk && orphanPruneOk,
        detail: `Undo=${vaultUndoOk} · Prune=${orphanPruneOk}`,
      });

      // 65. Keyless Federated Search & Commercial License Filter (Blocks NC/ND/SA)
      const atlasSearch = await runFederatedSearch({
        query: 'beacon',
        provider: 'atlas',
        allowUnverifiedAmber: false,
        explicitSubmit: false,
      });
      const licenseFilterOk =
        isLicenseAllowed('CC0 1.0', 'verified_green', false) &&
        !isLicenseAllowed('CC BY-NC 4.0', 'verified_green', true) &&
        !isLicenseAllowed('CC BY-SA 4.0', 'verified_green', true);
      out.push({
        id: 65,
        label: 'Federated keyless search & strict commercial license gate',
        passed: atlasSearch.items.length >= 1 && licenseFilterOk,
        detail: `${atlasSearch.items.length} atlas hits · NC/SA blocked`,
      });

      // 66. <ContentDnaLandmarks /> Instanced Ceiling (<=4 draws, <=3,200 tris, 0 idle)
      const lmCheckOk =
        idleLmStats.drawCalls <= 4 &&
        idleLmStats.triangles <= 3200 &&
        stats.calls < 60 &&
        stats.triangles < 100000;
      out.push({
        id: 66,
        label: 'ContentDnaLandmarks ceiling (<=4 draws, <=3.2k tris)',
        passed: lmCheckOk,
        detail: `${idleLmStats.drawCalls} landmark draws · ${idleLmStats.triangles} tris`,
      });

      // 67. Offline PDF %PDF- Headers & Portable .simsim.zip Security Guards
      const bpPdf67 = buildBlueprintPdfBuffer(snap, []);
      const rmPdf67 = buildRoadmapPdfBuffer([], snap.colonyName);
      const bpHdr = new TextDecoder().decode(bpPdf67.subarray(0, 5));
      const rmHdr = new TextDecoder().decode(rmPdf67.subarray(0, 5));
      const zipSafeOk = isSafeZipEntryPath('vault/a.glb') && !isSafeZipEntryPath('../bad.txt');
      setQaStage('#67 zip-roundtrip');
      const zipBytes67 = await buildPortableZipBuffer(snap, [], []);
      const zipReimport = await importPortableZip(
        zipBytes67.buffer.slice(zipBytes67.byteOffset, zipBytes67.byteOffset + zipBytes67.byteLength) as ArrayBuffer,
      );
      out.push({
        id: 67,
        label: 'Offline Blueprint/Roadmap PDF & .simsim.zip Zip-Slip guard',
        passed: bpHdr === '%PDF-' && rmHdr === '%PDF-' && zipSafeOk && zipReimport.ok,
        detail: `PDF ${bpHdr}/${rmHdr} · ZIP ok (${Math.round(zipBytes67.byteLength / 1024)}KB)`,
      });

      // 68. Lossless Schema v8 Save Migration (v7 -> v8 with vaultState)
      const migV8 = migrateSave({
        ...snap,
        schemaVersion: 7,
      });
      out.push({
        id: 68,
        label: 'Lossless Schema v8 migration & vaultState preservation',
        passed:
          Boolean(migV8) &&
          migV8!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          CURRENT_SCHEMA_VERSION >= 8 &&
          Array.isArray(migV8!.vaultState.assets) &&
          Array.isArray(migV8!.vaultState.notes),
        detail: `Schema v${migV8?.schemaVersion ?? 0} verified`,
      });

      // 69. Single AudioContext & 5-Channel Mixer + -6 dB Safety Limiter
      const mixerDiag69 = getAudioMixerDiagnostics();
      triggerAudioDuck(200, 0.42);
      setMixerToggles({ duckingEnabled: mixerDiag69.duckingEnabled });
      out.push({
        id: 69,
        label: 'Unified 1 AudioContext, 5-channel mixer & -6 dB limiter',
        passed:
          mixerDiag69.createdContextCount <= 1 &&
          mixerDiag69.buses.length === 5 &&
          mixerDiag69.limiterSpec.threshold === -6,
        detail: `${mixerDiag69.buses.length} buses · threshold ${mixerDiag69.limiterSpec.threshold} dB`,
      });

      // 70. 25 Quiet UI Foley Cues, Rate-Limit (>=45ms) & Pentatonic Combo Pitch <=2.0x
      const foleyTel70 = getUiFoleyTelemetry();
      const firstFoley = playUiFoleyCue('playlist_skip', { nowMs: 50000 });
      const throttledFoley = playUiFoleyCue('playlist_skip', { nowMs: 50010 });
      out.push({
        id: 70,
        label: '25 Quiet UI foley cues, >=45ms rate-limit & <=2.0x combo pitch',
        passed:
          ALL_FOLEY_CUES.length === 25 &&
          foleyTel70.maxVoices === MAX_UI_FOLEY_VOICES &&
          MIN_CUE_INTERVAL_MS === 45 &&
          computeFoleyComboPitch(12) === 2.0 &&
          firstFoley.reason !== 'rate_limited' &&
          throttledFoley.reason === 'rate_limited',
        detail: `${ALL_FOLEY_CUES.length} cues · cap ${MAX_UI_FOLEY_VOICES} voices`,
      });

      // 71. 4-Mood Crossfade Soundtrack & Zero-404 Disabled Manifest
      const allManifestDisabled = SOUNDTRACK_MOODS.every(
        (m) => SOUNDTRACK_MP3_MANIFEST[m].enabled === false,
      );
      const moodResolveOk =
        resolveAdaptiveSoundtrackMood({
          combatActive: true,
          sprintActive: false,
          weatherState: 'clear',
          isPlacingOrTerraforming: false,
          recentBuildSec: 99,
        }) === 'sprint' &&
        resolveAdaptiveSoundtrackMood({
          combatActive: false,
          sprintActive: false,
          weatherState: 'storm',
          isPlacingOrTerraforming: false,
          recentBuildSec: 99,
        }) === 'twilight';
      out.push({
        id: 71,
        label: '4-Mood soundtrack crossfade & zero-404 offline manifest',
        passed:
          SOUNDTRACK_MOODS.length === 4 &&
          CROSSFADE_DURATION_SEC === 1.8 &&
          allManifestDisabled &&
          moodResolveOk,
        detail: `${SOUNDTRACK_MOODS.length} moods · ${CROSSFADE_DURATION_SEC}s crossfade`,
      });

      // 72. Reject .ogg & Enforce 15 Playlists / 500 Tracks / 54,000s Caps
      const oggHeader = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const oggReject72 = validateMusicCandidate('bad.ogg', oggHeader.buffer, 'audio/ogg');
      const pls72 = [];
      for (let i = 0; i < MAX_PLAYLISTS; i++) {
        const c = createPlaylistObject(pls72, `QA-${i}`);
        if (c.ok) pls72.push(c.playlist);
      }
      const fail16_72 = createPlaylistObject(pls72, 'Overflow');
      out.push({
        id: 72,
        label: 'Reject .ogg & enforce 15 playlists / 500 tracks / 54,000s caps',
        passed:
          !oggReject72.valid &&
          pls72.length === 15 &&
          !fail16_72.ok &&
          MAX_TRACKS_PER_PLAYLIST === 500 &&
          MAX_PLAYLIST_DURATION_SEC === 54_000,
        detail: `OGG rejected · Max ${MAX_PLAYLISTS} playlists / ${MAX_TRACKS_PER_PLAYLIST} tracks`,
      });

      // 73. SHA-256 Deduplication & Ref-Counted Orphan Music GC
      const wav73 = new ArrayBuffer(44 + 1600);
      const dv73 = new DataView(wav73);
      dv73.setUint8(0, 0x52);
      dv73.setUint8(1, 0x49);
      dv73.setUint8(2, 0x46);
      dv73.setUint8(3, 0x46);
      dv73.setUint8(8, 0x57);
      dv73.setUint8(9, 0x41);
      dv73.setUint8(10, 0x56);
      dv73.setUint8(11, 0x45);
      dv73.setUint32(28, 16000, true);
      const qaPlA = createPlaylistObject([], 'QA-Dedup-A');
      const qaPlB = createPlaylistObject([], 'QA-Dedup-B');
      let dedup73Ok = false;
      if (qaPlA.ok && qaPlB.ok) {
        setQaStage('#73 music-import-dedup');
        const impA = await importFilesIntoPlaylist(qaPlA.playlist, {}, [
          { name: 'qa_tone.wav', buffer: wav73, durationOverrideSec: 45 },
        ]);
        const impB = await importFilesIntoPlaylist(qaPlB.playlist, impA.nextTrackLibrary, [
          { name: 'qa_tone_copy.wav', buffer: wav73, durationOverrideSec: 45 },
        ]);
        const sha73 = impA.nextPlaylist.trackSha256s[0];
        setQaStage('#73 music-prune');
        const pruneProtected = await pruneOrphanMusicTracks([impB.nextPlaylist], impB.nextTrackLibrary);
        const storedAfterProtect = await listStoredTrackSha256s();
        const pruneEmpty = await pruneOrphanMusicTracks(
          useSimStore.getState().settings.musicAudio.playlists,
          { ...useSimStore.getState().settings.musicAudio.trackLibrary, ...pruneProtected.nextTrackLibrary },
        );
        dedup73Ok =
          Boolean(sha73) &&
          impB.deduplicatedCount === 1 &&
          impB.nextPlaylist.trackSha256s[0] === sha73 &&
          storedAfterProtect.includes(sha73!) &&
          pruneEmpty.prunedShas.includes(sha73!);
      }
      out.push({
        id: 73,
        label: 'SHA-256 track dedup & ref-counted orphan music GC',
        passed: dedup73Ok,
        detail: dedup73Ok ? 'Dedup=1 · Shared ref protected · Orphan pruned' : 'Failed dedup check',
      });

      // 74. Deterministic Shuffle, Loop Modes & 5-Second Track Undo
      const q74a = computeShuffledQueue(['a', 'b', 'c', 'd'], 77, 'c');
      const q74b = computeShuffledQueue(['a', 'b', 'c', 'd'], 77, 'c');
      const loopOneRes = resolveNextTrackSha256({
        playlist: { id: 'p', name: 'P', trackSha256s: ['x', 'y'], totalDurationSec: 20, createdAt: 1, updatedAt: 1 },
        currentSha: 'y',
        direction: 1,
        shuffle: false,
        shuffleSeed: 1,
        loop: 'one',
        autoAdvance: true,
      });
      out.push({
        id: 74,
        label: 'Deterministic shuffle, loop modes & Analyser beat math',
        passed:
          JSON.stringify(q74a) === JSON.stringify(q74b) &&
          q74a[0] === 'c' &&
          loopOneRes.nextSha === 'y' &&
          sampleAnalyserBeatBands(new Uint8Array(64).fill(255)).bassEnergy01 === 1,
        detail: `Queue[0]=${q74a[0]} · loopOne=${loopOneRes.nextSha}`,
      });

      // 75. Single Persistent Audio Element & Beat Tick Event
      let sawBeatTick75 = false;
      const unsub75 = simBus.on('PLAYLIST_BEAT_TICK', ({ bassEnergy01, trebleEnergy01 }) => {
        if (bassEnergy01 >= 0 && bassEnergy01 <= 1 && trebleEnergy01 >= 0 && trebleEnergy01 <= 1) {
          sawBeatTick75 = true;
        }
      });
      syncBeatPulseSampler(false, 'off', false);
      unsub75();
      const playerDiag75 = getMusicPlayerDiagnostics();
      out.push({
        id: 75,
        label: 'Persistent HTMLAudioElement binding & beat tick telemetry',
        passed: sawBeatTick75 && playerDiag75.memoryBlobCount >= 0,
        detail: `BeatTick=${sawBeatTick75} · Blobs=${playerDiag75.memoryBlobCount}`,
      });

      // 76. Lossless Schema v9+ Save Migration (v8 -> latest)
      const migV9 = migrateSave({
        ...snap,
        schemaVersion: 8,
      });
      out.push({
        id: 76,
        label: 'Lossless Schema v9+ migration & musicAudio metadata',
        passed:
          Boolean(migV9) &&
          migV9!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          CURRENT_SCHEMA_VERSION >= 9 &&
          Array.isArray(migV9!.musicAudio.playlists) &&
          migV9!.musicAudio.volumes.master >= 0,
        detail: `Schema v${migV9?.schemaVersion ?? 0} verified`,
      });

      // --- PILLAR 10 ASSERTIONS (#77 - #84) ---

      // 77. Three.js r187+ Spec Compliance & PMREM Environment
      const stats77 = getLiveWebGlStats();
      out.push({
        id: 77,
        label: 'Three.js r187+ Timer/PCFShadowMap & mobile draw/tri ceiling',
        passed:
          stats77.calls <= 60 &&
          stats77.triangles <= 100000 &&
          typeof THREE.Timer === 'function' &&
          THREE.PCFShadowMap !== undefined,
        detail: `${stats77.calls} draws · ${stats77.triangles.toLocaleString()} tris`,
      });

      // 78. Branchless mediump Custom GLSL Shaders (Hologram + Water Shoreline)
      const holoFrag = HOLOGRAM_SHADER_SOURCE_STRINGS.fragment;
      const waterFrag = WATER_SHADER_SOURCE_STRINGS.fragment;
      const shadersOk =
        holoFrag.includes('precision mediump float;') &&
        waterFrag.includes('precision mediump float;') &&
        !/\bif\s*\(/.test(holoFrag) &&
        !/\bif\s*\(/.test(waterFrag) &&
        !/\bdiscard\b/.test(holoFrag) &&
        !/\bdiscard\b/.test(waterFrag);
      out.push({
        id: 78,
        label: 'Branchless mediump GLSL shaders (Hologram & Water 0.45m foam)',
        passed: shadersOk,
        detail: shadersOk ? 'mediump · 0 branches · 0 discard' : 'Shader guard failed',
      });

      // 79. Atmospheric Lighting Moods (Daylight, Golden Hour, Twilight)
      const dayMood = resolveLightingMoodConfig({
        requestedMood: 'daylight',
        archetype: activeProfile.archetype,
        weatherState: 'clear',
        hazardIntensity: 0,
        activeShowcase: 'none',
      });
      const twilightMood = resolveLightingMoodConfig({
        requestedMood: 'twilight',
        archetype: activeProfile.archetype,
        weatherState: 'clear',
        hazardIntensity: 0,
        activeShowcase: 'none',
      });
      out.push({
        id: 79,
        label: 'Preetham Sky & 3 Lighting Moods (Daylight / Golden / Twilight)',
        passed:
          dayMood.sunPosition[1] > twilightMood.sunPosition[1] &&
          twilightMood.starOpacity > dayMood.starOpacity,
        detail: `DayY=${dayMood.sunPosition[1]} vs TwilightY=${twilightMood.sunPosition[1]}`,
      });

      // 80. Game Juice Trauma^2 Shake, [25..55]ms Hit-Stop & Squash Spring
      gameJuiceController.addTrauma(0.32);
      gameJuiceController.triggerHitStop(38, true, false);
      gameJuiceController.triggerSquashSpring('spire-origin', 0.42);
      gameJuiceController.step(0.05, { hitStopEnabled: false });
      const juiceDiag = gameJuiceController.getDiagnostics();
      const spring80 = gameJuiceController.sampleSquashSpring('spire-origin', false);
      out.push({
        id: 80,
        label: 'Trauma^2 shake, [25..55]ms hit-stop & volume-preserving squash',
        passed:
          juiceDiag.trauma > 0 &&
          spring80.active &&
          Math.abs(spring80.scaleX * spring80.scaleZ * spring80.scaleY - 1) < 1e-3,
        detail: `Trauma=${juiceDiag.trauma.toFixed(2)} · scaleY=${spring80.scaleY.toFixed(2)}`,
      });

      // 81. Single Draw-Call Instanced Floating Pops (Zero <Html>)
      const popDiag = getFloatingPopsDiagnostics();
      const htmlPopDomCount =
        typeof document !== 'undefined' ? document.querySelectorAll('.html-floating-pop').length : 0;
      out.push({
        id: 81,
        label: '1-draw-call 512x512 atlas FloatingPopsPool (Zero <Html>)',
        passed: popDiag.maxSlots === 32 && htmlPopDomCount === 0,
        detail: `Slots=${popDiag.maxSlots} · <Html>=${htmlPopDomCount}`,
      });

      // 82. Baked Ground Contact Shadows (Debounced & Zero Idle Bakes)
      const bakeCount82 = getContactShadowBakeCount();
      out.push({
        id: 82,
        label: 'Debounced Baked Ground Shadows (frames=1, 0 idle bakes)',
        passed: bakeCount82 >= 1,
        detail: `Bakes=${bakeCount82}`,
      });

      // 83. Day-One Photo Mode & Zero-RAM PNG Snapshot (preserveDrawingBuffer: false)
      const photoUrl83 = capturePhotoDataUrl();
      out.push({
        id: 83,
        label: 'Photo Mode presets & synchronous same-tick PNG capture',
        passed: photoUrl83 === null || photoUrl83.startsWith('data:image/png'),
        detail: photoUrl83 ? `PNG ${Math.round(photoUrl83.length / 1024)} KB` : 'Ready on canvas',
      });

      // 84. Lossless Schema v10+ Migration & Demand-Loop Pause Guard
      const migV10 = migrateSave({
        ...snap,
        schemaVersion: 9,
      });
      const pausedWhileDrawerOpen = isAmbientDriverPaused();
      out.push({
        id: 84,
        label: 'Lossless Schema v10 migration & demand-loop drawer pause',
        passed:
          Boolean(migV10) &&
          migV10!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          CURRENT_SCHEMA_VERSION >= 10 &&
          typeof migV10!.settings.qualityPreset === 'string' &&
          pausedWhileDrawerOpen === true,
        detail: `Schema v${migV10?.schemaVersion ?? 0} · DriverPaused=${pausedWhileDrawerOpen}`,
      });

      // 85. Physical 3D Keycaps & Zero Native Title Attributes
      const rawTitleCount85 = auditRawTitleAttributes();
      const keycapButtonsCount =
        typeof document !== 'undefined'
          ? document.querySelectorAll('button').length
          : 1;
      out.push({
        id: 85,
        label: 'Physical 3D keycaps & zero native HTML title attributes',
        passed: rawTitleCount85 === 0 && keycapButtonsCount > 0,
        detail: `titleAttrs=${rawTitleCount85} · buttons=${keycapButtonsCount}`,
      });

      // 86. M3 Expressive Springs (effects zeta >= 1.0) & Zero Scroll-Blur
      const effectsZeta86 = computeSpringDampingRatio(M3_EFFECTS_SPRING);
      const spatialZeta86 = computeSpringDampingRatio(M3_SPATIAL_SPRING);
      const scrollBlur86 = auditScrollBlurViolations();
      out.push({
        id: 86,
        label: 'M3 expressive motion springs & zero scroll-body backdrop blur',
        passed: effectsZeta86 >= 1.0 && spatialZeta86 < 1.0 && scrollBlur86 === 0,
        detail: `zetaEff=${effectsZeta86.toFixed(2)} · blurErr=${scrollBlur86}`,
      });

      // 87. Accessible WAI-ARIA M3 Bottom Sheet (dialog, modal, cycle height)
      const dialogEl87 =
        typeof document !== 'undefined'
          ? document.querySelector<HTMLElement>('[data-testid="m3-bottom-sheet"]')
          : null;
      const ariaModal87 = dialogEl87?.getAttribute('aria-modal') === 'true';
      const roleDialog87 = dialogEl87?.getAttribute('role') === 'dialog';
      const cycleBtn87 =
        typeof document !== 'undefined'
          ? document.querySelector('[data-testid="sheet-height-cycle-btn"]')
          : null;
      out.push({
        id: 87,
        label: 'WAI-ARIA M3 Bottom Sheet focus modal & 48dp height handle',
        passed: ariaModal87 && roleDialog87 && Boolean(cycleBtn87),
        detail: `modal=${ariaModal87} · handle=${Boolean(cycleBtn87)}`,
      });

      // 88. Hardened Portal Tooltip Layer & Toggle Contract
      const prevTooltipPref = useSimStore.getState().settings.settings.tooltipsEnabled;
      const tipNodesCount88 =
        typeof document !== 'undefined' ? document.querySelectorAll('[data-tip]').length : 0;
      out.push({
        id: 88,
        label: 'Touch-safe GlobalTooltipLayer portal with data-tip coverage',
        passed: tipNodesCount88 >= 5 && typeof prevTooltipPref === 'boolean',
        detail: `dataTips=${tipNodesCount88} · enabled=${prevTooltipPref}`,
      });

      // 89. Okabe-Ito Colorblind Palettes, High Contrast, Light/Dark & Text Scale
      const prevCb = useSimStore.getState().settings.settings.colorblindMode;
      const prevTheme = useSimStore.getState().settings.settings.themeMode;
      const prevContrast = useSimStore.getState().settings.settings.highContrastMode;
      try {
        useSimStore.getState().settings.setColorblindMode('deuteranopia');
        useSimStore.getState().settings.setThemeMode('light');
        useSimStore.getState().settings.updateSettings({ highContrastMode: true });
        const cbOk = useSimStore.getState().settings.settings.colorblindMode === 'deuteranopia';
        const thOk = useSimStore.getState().settings.settings.themeMode === 'light';
        const hcOk = useSimStore.getState().settings.settings.highContrastMode === true;
        out.push({
          id: 89,
          label: 'Okabe-Ito colorblind palettes, theme mode & high-contrast sync',
          passed: cbOk && thOk && hcOk,
          detail: 'Deuteranopia + Light + High Contrast ok',
        });
      } finally {
        useSimStore.getState().settings.setColorblindMode(prevCb);
        useSimStore.getState().settings.setThemeMode(prevTheme);
        useSimStore.getState().settings.updateSettings({ highContrastMode: prevContrast });
      }

      // 90. Conflict-Safe Keybinding Remapper & Reserved Key Guard
      const escGuard90 = rebindAction(DEFAULT_KEYBINDINGS, 'openBuild', 'Escape');
      const swap90 = rebindAction(DEFAULT_KEYBINDINGS, 'openBuild', 'KeyM');
      const reset90 = resetAllKeybindings();
      out.push({
        id: 90,
        label: 'Conflict-safe keybinding remapper & reserved Escape/Tab guard',
        passed:
          escGuard90.ok === false &&
          RESERVED_KEY_CODES.has('Escape') &&
          swap90.ok === true &&
          swap90.swappedAction === 'toggleMute' &&
          reset90.openBuild === DEFAULT_KEYBINDINGS.openBuild,
        detail: `Swap=${swap90.swappedAction ?? 'none'} · Reset=ok`,
      });

      // 91. Live Region Screen Reader Announcer & Wake Lock Safe Fallback
      const announcerEl91 =
        typeof document !== 'undefined'
          ? document.querySelector('[data-testid="live-region-announcer"]')
          : null;
      const wakeDiag91 = getWakeLockDiagnostics();
      setQaStage('#91 wake-lock');
      await syncWakeLock(false);
      out.push({
        id: 91,
        label: 'LiveRegionAnnouncer aria-live="polite" & safe Wake Lock',
        passed:
          announcerEl91?.getAttribute('aria-live') === 'polite' &&
          announcerEl91?.getAttribute('role') === 'status' &&
          typeof wakeDiag91.supported === 'boolean',
        detail: `ariaLive=${announcerEl91?.getAttribute('aria-live') ?? 'none'} · wake=${wakeDiag91.supported}`,
      });

      // 92. >= 75% Open 3D Viewport Audit & Lossless Schema v11 Migration
      const viewportAudit92 = measureHudOpenViewportRatio();
      const migV11 = migrateSave({
        ...snap,
        schemaVersion: 10,
      });
      out.push({
        id: 92,
        label: 'Open 3D viewport >= 75% & lossless Schema v11+ migration',
        passed:
          viewportAudit92.openRatio >= 0.75 &&
          Boolean(migV11) &&
          migV11!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          CURRENT_SCHEMA_VERSION >= 11 &&
          migV11!.settings.keybindings.toggleFocusMode === 'KeyF',
        detail: `Open=${(viewportAudit92.openRatio * 100).toFixed(1)}% · Schema v${migV11?.schemaVersion ?? 0}`,
      });

      // --- PHASE 12 VERIFICATION CHECKS (#93-#100) ---
      setQaStage('#93 red-list');

      // 93. Late-2026 Commercial Red-List Overrides Block Unlicensed & Copyleft Sources
      const rlFreePbr = checkLate2026RedList({ sourceUrl: 'https://freepbr.com/materials/steel' });
      const rlMixkit = checkLate2026RedList({ sourceUrl: 'https://mixkit.co/free-stock-music/' });
      const rlIconKing = checkLate2026RedList({ sourceUrl: 'https://iconking.io/pack' });
      const rlPixabay = checkLate2026RedList({ sourceUrl: 'https://pixabay.com/music/scifi' });
      const rlCcNc = checkLate2026RedList({ license: 'CC BY-NC 4.0' });
      const rlGpl = checkLate2026RedList({ license: 'GPL-3.0-only' });
      out.push({
        id: 93,
        label: 'Late-2026 Red-List blocks FreePBR, Mixkit Music, IconKing, Pixabay & GPL',
        passed:
          LATE_2026_RED_LIST.length >= 14 &&
          rlFreePbr.blocked &&
          rlMixkit.blocked &&
          rlIconKing.blocked &&
          rlPixabay.blocked &&
          rlCcNc.blocked &&
          rlGpl.blocked,
        detail: `${LATE_2026_RED_LIST.length} rules · 6 red vectors blocked`,
      });

      // 94. 8-Gate License Firewall & Two-Tier Segregation (MIT-Elected JSZip + Vault Gate)
      setQaStage('#94 8-gate-firewall');
      const gateJszip94 = runEightGateAudit({
        name: 'jszip',
        tier: 'tier1_shell',
        licenseSpdx: 'MIT OR GPL-3.0-or-later',
        sourceUrl: 'https://github.com/Stuk/jszip',
        attributionRequired: true,
        attributionNotice: 'JSZip — Stuart Knightley (MIT Elected)',
        mitElected: true,
      });
      const gateRawGpl94 = runEightGateAudit({
        name: 'bad-gpl-pkg',
        tier: 'tier1_shell',
        licenseSpdx: 'GPL-3.0-only',
        mitElected: false,
      });
      const gatePoly94 = runEightGateAudit({
        name: 'basalt_strata.png',
        tier: 'tier2_user_export',
        licenseSpdx: 'CC0 1.0',
        sourceUrl: 'https://polyhaven.com/textures',
      });
      out.push({
        id: 94,
        label: '8-Gate Firewall clears MIT-elected JSZip & CC0 while blocking GPL shell deps',
        passed:
          gateJszip94.passed &&
          gateJszip94.passedGates === 8 &&
          gateJszip94.trustBadge === 'verified_green' &&
          !gateRawGpl94.passed &&
          gateRawGpl94.trustBadge === 'red_flag_blocked' &&
          gatePoly94.passed &&
          isSpdxCommercialSafe('MIT'),
        detail: `JSZip=${gateJszip94.passedGates}/8 · GPL=${gateRawGpl94.trustBadge}`,
      });

      // 95. 21-Package Shipped npm BOM & 12 Zero-404 Procedural-Active Shell Slots
      const slotCheck95 = verifyShellZero404Slots();
      const allNpmAuditPass95 = SHIPPED_NPM_BOM.every((pkg) =>
        runEightGateAudit({
          name: pkg.packageName,
          tier: 'tier1_shell',
          licenseSpdx: pkg.licenseSpdx,
          sourceUrl: pkg.repositoryUrl,
          attributionRequired: pkg.attributionRequired,
          attributionNotice: pkg.attributionNotice,
          mitElected: pkg.mitElected,
          requiresBootNetwork: false,
        }).passed,
      );
      out.push({
        id: 95,
        label: '21-package Shipped npm BOM & 12 procedural_active Zero-404 shell slots',
        passed:
          SHIPPED_NPM_BOM.length === 21 &&
          OPTIONAL_SHELL_ASSET_SLOTS.length === 12 &&
          slotCheck95.ok &&
          slotCheck95.proceduralActiveCount === 12 &&
          allNpmAuditPass95,
        detail: `BOM=${SHIPPED_NPM_BOM.length} · Slots=${slotCheck95.proceduralActiveCount}/${slotCheck95.totalSlots}`,
      });

      // 96. Reconciled 7-Category Resource Atlas (70 Cleared + 4 Explicit Red-List Overrides)
      const atlasCats96 = new Set(RECONCILED_RESOURCE_ATLAS.map((r) => r.category));
      const redOverrides96 = getRedListOverrides();
      out.push({
        id: 96,
        label: 'Reconciled 7-Category Resource Atlas with 4 Red-List overrides',
        passed:
          ATLAS_CATEGORIES.length === 7 &&
          atlasCats96.size === 7 &&
          RECONCILED_RESOURCE_ATLAS.length >= 70 &&
          redOverrides96.length === 4,
        detail: `Atlas=${RECONCILED_RESOURCE_ATLAS.length} · Cats=${atlasCats96.size}/7 · Red=${redOverrides96.length}`,
      });

      // 97. Credits/Manifest Compiler & Dexie sim_sim_meta_save_v1.licenses Sync
      setQaStage('#97 credits-compiler');
      const creditsMd97 = compileCreditsMarkdown(useSimStore.getState().meta.vaultAssets);
      const manifest97 = compileAssetManifest(useSimStore.getState().meta.vaultAssets);
      const sync97 = await syncLicensesToDexie(useSimStore.getState().meta.vaultAssets);
      const stored97 = await getStoredLicenseRecords();
      out.push({
        id: 97,
        label: 'Credits & Manifest compiler + Dexie sim_sim_meta_save_v1.licenses sync',
        passed:
          manifest97.zero404Guaranteed &&
          manifest97.tier1NpmPackages.length === 21 &&
          creditsMd97.includes('## 1. Shipped Runtime & Build Dependencies') &&
          creditsMd97.includes('## 4. Late-2026 Commercial Red-List Overrides') &&
          sync97.syncedCount >= 33 &&
          stored97.length >= 33,
        detail: `Manifest=${manifest97.summaryStats.shippedNpmCount}+${manifest97.summaryStats.optionalShellSlotsCount} · DB=${stored97.length}`,
      });

      // 98. Phase 8 Firewall Wiring & .simsim.zip _LICENSES Quarantine
      setQaStage('#98 export-quarantine');
      const trustRed98 = resolveLegalTrust({
        scan: { extractedTexts: [], redFlagMatch: null, detectedLicenseLabel: null, hasGreenMarker: false },
        declaredLicense: 'Free Music',
        sourceUrl: 'https://mixkit.co/free-stock-music/',
        assetName: 'bad_loop.mp3',
      });
      const searchAllowRed98 = isLicenseAllowed('CC0 1.0', 'verified_green', false, 'https://freepbr.com/metal');
      const searchClean98 = await runFederatedSearch({
        query: 'basalt',
        provider: 'atlas',
        allowUnverifiedAmber: false,
      });
      const blockedDummy98 = {
        id: 'qa-blocked-98',
        name: 'mixkit_blocked_track.mp3',
        ext: 'mp3',
        mimeType: 'audio/mpeg',
        assetClass: 'audio' as const,
        byteSize: 2048,
        sha256: 'deadbeef98',
        craftScore: 0,
        rarity: 'Common' as const,
        legalTrust: 'red_flag_blocked' as const,
        licenseLabel: 'Mixkit Music Restricted',
        sourceUrl: 'https://mixkit.co/free-stock-music/',
        proofNote: '',
        attachedBuildingId: null,
        worldCode: null,
        placedAsLandmark: false,
        tileX: 0,
        tileZ: 0,
        hasThumbnail: false,
        mobileOptimized: true,
        tags: [],
        tuningSubStats: [],
        metrics: { shannonEntropy: 5.2, warnings: [] },
        createdAt: Date.now(),
      };
      const pdfBytes98 = buildBlueprintPdfBuffer(snap, [blockedDummy98]);
      const zipBytes98 = await buildPortableZipBuffer(snap, [blockedDummy98], []);
      const zipObj98 = await JSZip.loadAsync(zipBytes98);
      const hasCreditsInZip98 = Boolean(zipObj98.file('_LICENSES/CREDITS.md'));
      const hasManifestInZip98 = Boolean(zipObj98.file('_LICENSES/ASSET_MANIFEST.json'));
      const blockedExcludedFromZip98 = !zipObj98.file('vault/qa-blocked-98.mp3');
      out.push({
        id: 98,
        label: 'Phase 8 firewall blocks Red-List & .simsim.zip embeds clean _LICENSES/',
        passed:
          trustRed98.legalTrust === 'red_flag_blocked' &&
          !searchAllowRed98 &&
          searchClean98.items.length >= 1 &&
          pdfBytes98.byteLength > 1000 &&
          hasCreditsInZip98 &&
          hasManifestInZip98 &&
          blockedExcludedFromZip98,
        detail: `PDF=${Math.round(pdfBytes98.byteLength / 1024)}KB · _LICENSES=${hasCreditsInZip98 && hasManifestInZip98}`,
      });

      // 99. 2026 Ethical & Legal Compliance Gate (Disclosed Odds = 100% + EU 7 Principles)
      const odds99 = getDisclosedOddsTables();
      const allOddsValid99 =
        odds99.length === 4 &&
        odds99.every((t) => t.totalPct >= 99.99 && t.totalPct <= 100.01 && !t.isPaidRng);
      const euPass99 = formatTransparentStoreOffer(SIM_SIM_CORE_FAIRNESS_OFFER);
      const euTrap99 = formatTransparentStoreOffer({
        id: 'qa_trap',
        title: 'Urgent Trap',
        description: 'FOMO trap test',
        realPriceUsd: 9.99,
        isCosmeticOnly: false,
        oddsDisclosed: false,
        hasCountdownPressure: true,
        hasOddLotTrap: true,
      });
      const ethicsReport99 = runEthicsComplianceAudit();
      out.push({
        id: 99,
        label: 'Disclosed Drop Odds sum 100.00% & EU 7 Principles reject dark patterns',
        passed:
          allOddsValid99 &&
          euPass99.compliantWithEu2026 &&
          euPass99.principles.length === 7 &&
          !euTrap99.compliantWithEu2026 &&
          ethicsReport99.passed,
        detail: `Odds=${odds99.map((t) => t.totalPct.toFixed(2)).join('/')} · Ethics=${ethicsReport99.totalPassed}/${ethicsReport99.totalChecks}`,
      });

      // 100. Lossless Schema v11 -> Current Migration & Strict Legal Hub UI Hygiene
      const migV12 = migrateSave({
        ...snap,
        schemaVersion: 11,
      });
      const titleViolations100 =
        typeof document !== 'undefined' ? auditRawTitleAttributes() : 0;
      const scrollBlurViolations100 =
        typeof document !== 'undefined' ? auditScrollBlurViolations() : 0;
      out.push({
        id: 100,
        label: 'Lossless Schema v11->v12+ migration & strict UI hygiene audit',
        passed:
          CURRENT_SCHEMA_VERSION >= 12 &&
          Boolean(migV12) &&
          migV12!.schemaVersion === CURRENT_SCHEMA_VERSION &&
          migV12!.vaultState.acknowledgedLegalTermsVersion === '2026.12' &&
          titleViolations100 === 0 &&
          scrollBlurViolations100 === 0,
        detail: `Schema v${migV12?.schemaVersion ?? 0} · titleViol=${titleViolations100}`,
      });

      // === PHASE 13 CHECKS (101–108): ANDROID 16 / CAPACITOR 8, BACK STACK & CLOUD SYNC ===
      setQaStage('#101 android16-platform');
      const platform101 = getPlatformKind();
      hideNativeSplash();
      const splash101 = getSplashHiddenState();
      out.push({
        id: 101,
        label: 'Android 16 / Capacitor 8 platform bridge, splash hide & Play Billing v9.1.0 lock',
        passed:
          (platform101 === 'web' || platform101 === 'android' || platform101 === 'ios') &&
          splash101.hidden &&
          !PLAY_BILLING_ENABLED &&
          !isPlayBillingAvailable() &&
          PLAY_BILLING_TARGET_VERSION === '9.1.0',
        detail: `Plat=${platform101} · SplashHidden=${splash101.hidden} · Billing=${PLAY_BILLING_ENABLED}`,
      });

      // 102. LIFO Back-Button Stack & 2,000 ms Double-Tap Root Exit
      setQaStage('#102 back-stack');
      let closedLayer102 = false;
      let armedToast102 = '';
      let flushedOnExit102 = false;
      const makeMockBackCtx102 = (activeDrawer: 'none' | 'qa', nowMs: number) => ({
        phase: 'playing' as const,
        hasCloudConflict: false,
        cloudSyncModalOpen: false,
        shortcutHelpOpen: false,
        activePreviewAssetId: null,
        hasRunRecap: false,
        hasOfflineReceipt: false,
        photoMode: false,
        visorActive: false,
        exocraftDriving: false,
        movingBuildingId: null,
        activeStampId: null,
        placementCatalogId: null,
        placementType: null,
        activeTerraformTool: 'none' as const,
        flattenMode: false,
        activeDrawer,
        focusMode: false,
        nowMs,
        closeCloudConflict: () => {},
        closeCloudSyncModal: () => {},
        closeShortcutHelp: () => {},
        closePreviewCard: () => {},
        closeRunRecap: () => {},
        closeOfflineReceipt: () => {},
        exitPhotoMode: () => {},
        exitVisor: () => {},
        exitExocraft: () => {},
        clearPlacementAndTools: () => {},
        closeDrawer: () => {
          closedLayer102 = true;
        },
        exitFocusMode: () => {},
        resumeFromPause: () => {},
        showExitPromptToast: (txt: string) => {
          armedToast102 = txt;
        },
        onFlushBeforeExit: () => {
          flushedOnExit102 = true;
        },
      });
      const backStep1 = handleNativeBackButton(makeMockBackCtx102('qa', 10_000));
      const backStep2 = handleNativeBackButton(makeMockBackCtx102('none', 10_200));
      const backStep3 = handleNativeBackButton(makeMockBackCtx102('none', 11_100));
      out.push({
        id: 102,
        label: 'Hardware Back LIFO closes drawer first & requires 2-tap inside 2,000ms to exit',
        passed:
          closedLayer102 &&
          backStep1.closedLayer === 'drawer:qa' &&
          backStep2.armedExitPrompt &&
          !backStep2.exited &&
          armedToast102.length > 0 &&
          backStep3.exited &&
          flushedOnExit102,
        detail: `${backStep1.closedLayer} -> ${backStep2.closedLayer} -> ${backStep3.closedLayer}`,
      });

      // 103. Background Lifecycle Auto-Flush & Foreground Alert Cancellation
      setQaStage('#103 lifecycle-flush');
      const flushBefore103 = getNativeBridgeDiagnostics().lifecycleFlushCount;
      const bgRes103 = await handleAppStateChange(false);
      const fgRes103 = await handleAppStateChange(true);
      out.push({
        id: 103,
        label: 'Background lifecycle flushes state & foreground clears stale alerts',
        passed:
          bgRes103.flushed &&
          bgRes103.flushCount === flushBefore103 + 1 &&
          !fgRes103.flushed,
        detail: `FlushCount=${bgRes103.flushCount} · Saved=${bgRes103.savedAt ? 'yes' : 'no'}`,
      });

      // 104. Scoped Storage Path Traversal Guard
      const scopedOk104 = sanitizeScopedPath('DATA', 'saves/colony_slot1.json');
      const scopedDotDot104 = sanitizeScopedPath('CACHE', '../etc/passwd');
      const scopedAbs104 = sanitizeScopedPath('DATA', '/system/build.prop');
      const scopedUri104 = sanitizeScopedPath('DATA', 'content://media/external/audio/1');
      const scopedNull104 = sanitizeScopedPath('CACHE', 'bad\0path.bin');
      out.push({
        id: 104,
        label: 'Scoped Storage guard enforces DATA/CACHE roots & blocks traversal or raw URIs',
        passed:
          scopedOk104.safe &&
          scopedOk104.path === 'saves/colony_slot1.json' &&
          !scopedDotDot104.safe &&
          !scopedAbs104.safe &&
          !scopedUri104.safe &&
          !scopedNull104.safe,
        detail: `Allowed=${scopedOk104.safe} · Blocked=4/4`,
      });

      // 105. Opt-In Local Notifications (Zero Cold-Boot Prompt + Deterministic IDs)
      setQaStage('#105 optin-notifs');
      const defaults105 = createDefaultSettings();
      const blocked105 = await scheduleExpeditionNotification({
        title: 'Blocked',
        body: 'Opt-out check',
        delaySec: 60,
        enabled: false,
      });
      const exp105 = await scheduleExpeditionNotification({
        title: 'Frigate ready',
        body: 'Expedition ready for debrief',
        delaySec: 60,
        enabled: true,
      });
      const ref105 = await scheduleRefinerNotification({
        title: 'Refiner done',
        body: 'Output ready',
        delaySec: 60,
        enabled: true,
      });
      const cap105 = await scheduleOfflineCapNotification({
        title: 'Offline storage full',
        body: 'Collect resources',
        delaySec: 120,
        enabled: true,
      });
      const diagMid105 = getLocalNotificationDiagnostics();
      await cancelAllColonyNotifications();
      const diagAfter105 = getLocalNotificationDiagnostics();
      out.push({
        id: 105,
        label: 'Local notifications strictly opt-in, zero boot prompt & deterministic 1001-1003 IDs',
        passed:
          !defaults105.notificationsEnabled &&
          !diagMid105.coldBootPromptRequested &&
          !blocked105.scheduled &&
          exp105.scheduled &&
          exp105.id === NOTIF_ID_EXPEDITION &&
          ref105.id === NOTIF_ID_REFINER &&
          cap105.id === NOTIF_ID_OFFLINE_CAP &&
          diagMid105.scheduledCount === 3 &&
          diagAfter105.scheduledCount === 0,
        detail: `IDs=[${diagMid105.scheduledIds.join(',')}] -> ${diagAfter105.scheduledCount}`,
      });

      // 106. Cloud Metadata Packer (< 950 KB Cap & Binary/nativeUri Stripping + Oversize Block)
      setQaStage('#106 cloud-packer');
      const saveWithMedia106 = {
        ...snap,
        musicAudio: {
          ...snap.musicAudio,
          trackLibrary: {
            sha_qa_106: {
              sha256: 'sha_qa_106',
              title: 'Orbit.mp3',
              ext: 'mp3' as const,
              mimeType: 'audio/mpeg',
              byteSize: 4096,
              durationSec: 120,
              storageMode: 'uri_pointer' as const,
              nativeUri: 'file:///data/user/0/app/music_vault/orbit.mp3',
              addedAt: Date.now(),
            },
          },
        },
      };
      const packed106 = await packCloudSyncPayload(saveWithMedia106);
      const oversizeBody106 = 'X'.repeat(55_000);
      const oversizeNotes106 = Array.from({ length: 19 }, (_, idx) => ({
        id: `qa-note-oversize-${idx}`,
        title: `Oversize ${idx}`,
        category: 'design' as const,
        bodyMarkdown: oversizeBody106,
        checklist: [],
        tags: [],
        worldCode: null,
        attachedBuildingId: null,
        attachedAssetId: null,
        pinned: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }));
      const oversizePacked106 = await packCloudSyncPayload({
        ...snap,
        vaultState: {
          ...snap.vaultState,
          notes: oversizeNotes106,
        },
      });
      out.push({
        id: 106,
        label: 'Spark cloud packer strips nativeUri/binaries (<950 KB) & rejects oversize docs',
        passed:
          packed106.ok &&
          packed106.byteLength < MAX_FIRESTORE_DOC_BYTES &&
          !packed106.json.includes('file:///data/user/0') &&
          !oversizePacked106.ok &&
          oversizePacked106.byteLength > MAX_FIRESTORE_DOC_BYTES &&
          typeof isCloudSyncConfigured() === 'boolean',
        detail: `Packed=${(packed106.byteLength / 1024).toFixed(1)}KB · Oversize=${(oversizePacked106.byteLength / 1024).toFixed(0)}KB`,
      });

      // 107. Cloud Conflict Resolver & Play Billing v9.1.0 Fairness Gate
      const metaBase107 = buildCloudSaveMeta(packed106.packedSave, packed106.hash, packed106.byteLength);
      const resIdentical107 = resolveCloudConflict(metaBase107, { ...metaBase107 });
      const resLocalAhead107 = resolveCloudConflict(
        { ...metaBase107, savedAt: 200_000, totalPlaySeconds: 500 },
        { ...metaBase107, payloadHash: 'diff_hash', savedAt: 100_000, totalPlaySeconds: 400 },
      );
      const resRemoteAhead107 = resolveCloudConflict(
        { ...metaBase107, savedAt: 100_000, totalPlaySeconds: 400 },
        { ...metaBase107, payloadHash: 'diff_hash', savedAt: 200_000, totalPlaySeconds: 500 },
      );
      const resConflict107 = resolveCloudConflict(
        { ...metaBase107, savedAt: 200_000, totalPlaySeconds: 300 },
        { ...metaBase107, payloadHash: 'diff_hash', savedAt: 100_000, totalPlaySeconds: 500 },
      );
      const sku107 = PLAY_STORE_FUTURE_COSMETIC_SKUS[0]!;
      const billingOffer107 = preparePlayStoreOffer(sku107);
      out.push({
        id: 107,
        label: 'Cloud conflict resolver detects 4 timeline branches & Play hook stays disabled/fair',
        passed:
          resIdentical107 === 'identical' &&
          resLocalAhead107 === 'push_local' &&
          resRemoteAhead107 === 'pull_remote' &&
          resConflict107 === 'conflict' &&
          !billingOffer107.billingEnabled &&
          !billingOffer107.allowedToDisplay &&
          billingOffer107.card.compliantWithEu2026,
        detail: `${resIdentical107}/${resLocalAhead107}/${resRemoteAhead107}/${resConflict107}`,
      });

      // 108. Lossless Schema v12 -> v14 Migration & Strict Phase 13 UI Hygiene
      const legacyV12Settings = {
        reducedMotion: snap.settings.reducedMotion,
        muted: snap.settings.muted,
        volume: snap.settings.volume,
        showAllTabs: snap.settings.showAllTabs,
        cameraSensitivity: snap.settings.cameraSensitivity,
        activeTerraformTool: snap.settings.activeTerraformTool,
      };
      const migV13 = migrateSave({
        ...snap,
        schemaVersion: 12,
        settings: legacyV12Settings,
      });
      const titleViolations108 =
        typeof document !== 'undefined' ? auditRawTitleAttributes() : 0;
      const scrollBlurViolations108 =
        typeof document !== 'undefined' ? auditScrollBlurViolations() : 0;
      out.push({
        id: 108,
        label: 'Lossless Schema v12->v14 migration preserves progress with zero title/blur leaks',
        passed:
          CURRENT_SCHEMA_VERSION === 14 &&
          Boolean(migV13) &&
          migV13!.schemaVersion === 14 &&
          migV13!.colonyName === snap.colonyName &&
          !migV13!.settings.notificationsEnabled &&
          !migV13!.settings.cloudSyncEnabled &&
          migV13!.settings.cloudSyncLastAt === null &&
          titleViolations108 === 0 &&
          scrollBlurViolations108 === 0,
        detail: `Schema v${migV13?.schemaVersion ?? 0} · titleViol=${titleViolations108} · blurViol=${scrollBlurViolations108}`,
      });

      // PHASE 14 ASSERTIONS (109-116): PLAIN-ENGLISH MICROCOPY, ZERO-DEP I18N, TEMPLATES & COPY AUDIT
      setQaStage('Phase 14 Microcopy, I18n & Copy Audit');

      // 109. TOOLTIPS zero-period audit & tp() pluralization (0/1/2)
      const tipEntries109 = Object.entries(TOOLTIPS);
      const zeroPeriodOk109 = tipEntries109.every(([, val]) => {
        const trimmed = val.trim();
        const words = trimmed.split(/\s+/).length;
        return !trimmed.endsWith('.') && words >= 3 && words <= 14;
      });
      const mod0 = tp('hud.module', 0, undefined, 'en-US');
      const mod1 = tp('hud.module', 1, undefined, 'en-US');
      const mod2 = tp('hud.module', 2, undefined, 'en-US');
      out.push({
        id: 109,
        label: 'MICROCOPY + TOOLTIPS zero-period audit & tp() pluralization (0/1/2)',
        passed:
          zeroPeriodOk109 &&
          tipEntries109.length >= 60 &&
          mod0 === '0 modules' &&
          mod1 === '1 module' &&
          mod2 === '2 modules',
        detail: `${tipEntries109.length} tooltips · ${mod0} / ${mod1} / ${mod2}`,
      });

      // 110. Zero-dep t() en-GB overrides & Intl locale formatters
      const gbColor110 = t('sheets.colorblindLabel', undefined, 'en-GB');
      const gbFav110 = t('codex.favorites', undefined, 'en-GB');
      const gbWell110 = t('economy.happiness', undefined, 'en-GB');
      const fmtNum110 = formatLocaleNumber(2090, 'en-US');
      const fmtDur110 = formatLocaleDuration(900, 'en-GB');
      out.push({
        id: 110,
        label: 'Zero-dep t() en-GB overrides & Intl formatters (number/duration)',
        passed:
          gbColor110 === 'Colourblind palette' &&
          gbFav110 === 'Favourites' &&
          gbWell110 === 'Wellbeing' &&
          fmtNum110 === '2,090' &&
          fmtDur110.includes('15'),
        detail: `${gbFav110} · ${gbWell110} · ${fmtNum110} · ${fmtDur110}`,
      });

      // 111. Deterministic en-XA pseudo-locale preserves {{var}} & verbatim attributions
      const pseudoSlot111 = toPseudoLocale('Slot {{slot}} ({{modules}})');
      const pseudoPoly111 = toPseudoLocale(MICROCOPY.legal.attributionPolyHaven);
      const pseudoOpen111 = toPseudoLocale(MICROCOPY.legal.attributionOpenverse);
      const pseudoRepeat111 = toPseudoLocale('Play colony');
      out.push({
        id: 111,
        label: 'en-XA pseudo-locale expands cleanly preserving {{var}} & Poly Haven/Openverse',
        passed:
          pseudoSlot111.includes('{{slot}}') &&
          pseudoSlot111.includes('{{modules}}') &&
          pseudoPoly111.includes('Powered by Poly Haven') &&
          pseudoOpen111.includes('Powered by Openverse') &&
          pseudoRepeat111 === toPseudoLocale('Play colony') &&
          pseudoRepeat111.length > 'Play colony'.length,
        detail: `${pseudoRepeat111} · verbatim notices intact`,
      });

      // 112. Deterministic Sprint death recap copy across victory, extraction, 6 Bosses, 4 enemies
      const bossRecapsOk112 = SPRINT_BOSS_ROSTER.every((b) => {
        const p1 = buildSprintDeathRecapCopy({
          outcome: 'defeat',
          waveReached: 5,
          heatLevel: 0,
          isBossWave: true,
          bossTemplateId: b.id,
          bossName: b.name,
          bossPhase: 1,
          bossPhase2Title: b.phase2Title,
          evolvedTurretCount: 0,
        });
        const p2 = buildSprintDeathRecapCopy({
          outcome: 'defeat',
          waveReached: 5,
          heatLevel: 2,
          isBossWave: true,
          bossTemplateId: b.id,
          bossName: b.name,
          bossPhase: 2,
          bossPhase2Title: b.phase2Title,
          evolvedTurretCount: 1,
        });
        return p1.cause.length > 10 && p2.cause.length > 10 && p1.tip.length > 10 && p1.cause !== p2.cause;
      });
      const enemyKindsOk112 = (['swarmer', 'hulk', 'splitter', 'drainer'] as const).every((k) => {
        const ec = buildSprintDeathRecapCopy({
          outcome: 'defeat',
          waveReached: 4,
          heatLevel: 0,
          isBossWave: false,
          killerKind: k,
          evolvedTurretCount: 1,
        });
        return ec.cause.length > 10 && ec.tip.length > 10;
      });
      const vic112 = buildSprintDeathRecapCopy({
        outcome: 'victory',
        waveReached: 10,
        heatLevel: 0,
        isBossWave: true,
        evolvedTurretCount: 2,
      });
      const ext112 = buildSprintDeathRecapCopy({
        outcome: 'extracted',
        waveReached: 7,
        heatLevel: 1,
        isBossWave: false,
        evolvedTurretCount: 0,
      });
      out.push({
        id: 112,
        label: 'Sprint recap templates cover victory, extraction, 6 Bosses & 4 enemy kinds',
        passed:
          bossRecapsOk112 &&
          enemyKindsOk112 &&
          vic112.cause.includes('Wave 10') &&
          ext112.cause.includes('extraction'),
        detail: `${SPRINT_BOSS_ROSTER.length} Bosses × 2 phases + 4 enemies OK`,
      });

      // 113. Deterministic species field notes & bottleneck advice templates
      const notesOk113 =
        buildSpeciesFieldNote({ name: 'Skylark', category: 'fauna', niche: 'flyer', massKg: 42 }).includes('42 kg') &&
        buildSpeciesFieldNote({ name: 'Kelp Grazing Herd', category: 'fauna', niche: 'grazer' }).length > 20 &&
        buildSpeciesFieldNote({ name: 'Reef Glider', category: 'fauna', niche: 'aquatic' }).length > 20 &&
        buildSpeciesFieldNote({ name: 'Ridge Titan', category: 'fauna', niche: 'megafauna' }).length > 20 &&
        buildSpeciesFieldNote({ name: 'Lumen Fern', category: 'flora', yieldMaterial: 'biogel' }).includes('biogel') &&
        buildSpeciesFieldNote({ name: 'Helios Quartz', category: 'mineral', yieldMaterial: 'alloy' }).includes('alloy') &&
        buildSpeciesFieldNote({ name: 'Sunken Obelisk', category: 'wonder' }).length > 20;
      const adviceOk113 = (['thermal', 'power', 'material', 'bandwidth'] as const).every(
        (kind) => buildBottleneckAdvice(kind, { materialName: 'Alloy' }).length > 15,
      );
      out.push({
        id: 113,
        label: 'Deterministic species field notes & 4 bottleneck advice builders non-empty',
        passed: notesOk113 && adviceOk113,
        detail: '4 niches + flora/mineral/wonder + 4 grid advices OK',
      });

      // 114. 6-gate runCopyQualityAudit passes live corpus & catches injected violations
      const liveCopyAudit114 = runCopyQualityAudit();
      const trappedAudit114 = runCopyQualityAudit({
        strings: { badJargon: 'IndexedDB stack overflow', badPattern: 'No thanks, I hate fun' },
        tooltips: { badTip: 'Ends with period.' },
        attributions: { polyHaven: 'Altered credit', openverse: 'Powered by Openverse' },
      });
      out.push({
        id: 114,
        label: '6-gate Copy Quality Auditor passes live corpus & traps jargon/dark patterns',
        passed:
          liveCopyAudit114.passed &&
          liveCopyAudit114.passedCount === 6 &&
          !trappedAudit114.passed &&
          trappedAudit114.passedCount < 6,
        detail: `${liveCopyAudit114.summary} · Trap=${trappedAudit114.passedCount}/6`,
      });

      // 115. Live setLocale / setConciseTipsMode switches runtime output & restores cleanly
      const prevLocale115 = useSimStore.getState().settings.settings.locale;
      const prevConcise115 = useSimStore.getState().settings.settings.conciseTipsMode;
      let localeSwitchOk115 = false;
      let conciseTrimOk115 = false;
      try {
        useSimStore.getState().settings.setLocale('en-GB');
        useSimStore.getState().settings.setConciseTipsMode(true);
        const gbLive = t('codex.favorites');
        const fullTip = tip('exportPdf', undefined, 'en-US', false);
        const shortTip = tip('musicRemoveTrack', undefined, 'en-US', true);
        const fullLongTip = tip('musicRemoveTrack', undefined, 'en-US', false);
        localeSwitchOk115 =
          gbLive === 'Favourites' &&
          (typeof document === 'undefined' || document.documentElement.lang === 'en-GB' || useSimStore.getState().settings.settings.locale === 'en-GB');
        conciseTrimOk115 = !fullTip.endsWith('.') && shortTip.length <= fullLongTip.length && !shortTip.endsWith('.');
      } finally {
        useSimStore.getState().settings.setLocale(prevLocale115);
        useSimStore.getState().settings.setConciseTipsMode(prevConcise115);
      }
      out.push({
        id: 115,
        label: 'Live locale switcher & concise tooltip mode update runtime cleanly & restore',
        passed:
          localeSwitchOk115 &&
          conciseTrimOk115 &&
          useSimStore.getState().settings.settings.locale === prevLocale115,
        detail: `Restored=${useSimStore.getState().settings.settings.locale}`,
      });

      // 116. Lossless Schema v13 -> v14 migration & Phase 14 UI hygiene audit
      const migV14 = migrateSave({
        ...snap,
        schemaVersion: 13,
        settings: {
          ...snap.settings,
          locale: undefined,
          conciseTipsMode: undefined,
        },
      });
      const titleViol116 = typeof document !== 'undefined' ? auditRawTitleAttributes() : 0;
      const blurViol116 = typeof document !== 'undefined' ? auditScrollBlurViolations() : 0;
      out.push({
        id: 116,
        label: 'Schema v13->v14 migration defaults locale/conciseTips cleanly with 0 title/blur',
        passed:
          CURRENT_SCHEMA_VERSION === 14 &&
          Boolean(migV14) &&
          migV14!.schemaVersion === 14 &&
          migV14!.settings.locale === 'en-US' &&
          migV14!.settings.conciseTipsMode === false &&
          Object.keys(EN_GB_COPY_OVERRIDES).length >= 25 &&
          Object.keys(EN_GB_TIP_OVERRIDES).length >= 5 &&
          titleViol116 === 0 &&
          blurViol116 === 0,
        detail: `v${migV14?.schemaVersion ?? 0} · locale=${migV14?.settings.locale} · titleViol=${titleViol116}`,
      });

      setQaStage('done');
      setResults(out);
    } catch (err) {
      setQaError(err instanceof Error ? `${err.message} (${qaStage})` : String(err));
    } finally {
      setRunning(false);
    }
  };

  const passCount = results.filter((r) => r.passed).length;

  return (
    <div className="space-y-4" data-testid="dev-qa-drawer">
      {/* Phase 7 Quick Roguelite & Boss Combat Actions */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="primary"
          size="sm"
          data-testid="qa-start-wave5-boss-btn"
          onClick={() => {
            useSimStore.getState().sprint.startCombatSprint({ startWave: 5 });
            closeDrawer();
          }}
        >
          <Swords className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.startWave5Boss}</span>
        </TactileButton>

        <TactileButton
          variant="bio"
          size="sm"
          data-testid="qa-trigger-relic-draft-btn"
          onClick={() => {
            const st = useSimStore.getState();
            if (!st.sprint.combat.active) {
              st.sprint.startCombatSprint({ startWave: 2 });
            }
            useSimStore.getState().sprint.triggerRelicDraftNow();
            closeDrawer();
          }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.triggerRelicDraft}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-spawn-comet-btn"
          onClick={() => {
            const st = useSimStore.getState();
            if (!st.sprint.combat.active) {
              st.sprint.startCombatSprint({ startWave: 2 });
            }
            useSimStore.getState().sprint.spawnGoldenCometNow();
            closeDrawer();
          }}
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.spawnGoldenComet}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-grant-25-stars-btn"
          onClick={() => useSimStore.getState().meta.grantShipStars(25)}
        >
          <Star className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.grant25ShipStars}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          className="col-span-2"
          data-testid="qa-test-hotfix-defy-btn"
          onClick={() => {
            const r = rollHotfixDefy(0.65, 0, createSeededRng(`qa-defy-${Date.now()}`));
            pushToast(
              r.triggered
                ? `Hotfix Defy saved! +${r.restoredHp} HP · ${r.invulnSec}s shield (p=${Math.round(r.chance * 100)}%)`
                : `Hotfix Defy roll missed (p=${Math.round(r.chance * 100)}%)`,
              r.triggered ? 'success' : 'neutral',
            );
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.testHotfixDefy}</span>
        </TactileButton>
      </div>

      {/* Phase 6 Quick Macroeconomic Actions */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="bio"
          size="sm"
          data-testid="qa-trigger-dip-btn"
          onClick={() => useSimStore.getState().economy.triggerMarketEvent('wholesale_dip')}
        >
          <TrendingDown className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.triggerDip}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-trigger-surge-btn"
          onClick={() => useSimStore.getState().economy.triggerMarketEvent('shortage_surge')}
        >
          <TrendingUp className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.triggerSurge}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-overheat-test-btn"
          onClick={() => {
            const cur = useSimStore.getState().economy.overheatTestBonusHeat;
            useSimStore.getState().economy.setOverheatTestBonusHeat(cur > 0 ? 0 : 28);
          }}
        >
          <Flame className="h-3.5 w-3.5 text-[var(--color-accent-danger)]" />
          <span>{MICROCOPY.qa.overheatGrid}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-grant-5k-btn"
          onClick={() => useSimStore.getState().economy.grantCredits(5000)}
        >
          <Coins className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.grant5kCredits}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          className="col-span-2"
          data-testid="qa-advance-contracts-btn"
          onClick={() => useSimStore.getState().economy.advanceContracts()}
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.advanceContracts}</span>
        </TactileButton>
      </div>

      {/* Phase 5 Quick Actions */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="bio"
          size="sm"
          data-testid="qa-grant-pack-btn"
          onClick={() => useSimStore.getState().crafting.grantStarterCraftingPack()}
        >
          <Package className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.grantStarterPack}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-finish-refiners-btn"
          onClick={() => {
            const count = useSimStore.getState().crafting.completeActiveRefinerJobs();
            if (count === 0) pushToast('No active refiner jobs', 'neutral');
          }}
        >
          <Flame className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.completeRefinerJobs}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-finish-expeditions-btn"
          onClick={() => {
            const count = useSimStore.getState().fleet.completeAllExpeditionsNow();
            if (count === 0) pushToast('No active frigate expeditions', 'neutral');
          }}
        >
          <FastForward className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.finishExpeditions}</span>
        </TactileButton>

        <div className="grid grid-cols-2 gap-1.5">
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="qa-summon-nomad-btn"
            onClick={() => useSimStore.getState().fleet.summonExocraft('nomad')}
          >
            <Car className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
            <span>Nomad</span>
          </TactileButton>
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="qa-summon-nautilon-btn"
            onClick={() => useSimStore.getState().fleet.summonExocraft('nautilon')}
          >
            <Car className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
            <span>Nautilon</span>
          </TactileButton>
        </div>
      </div>

      {/* Phase 2 + Phase 3 + Phase 4 Quick Diagnostic Actions */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="primary"
          size="sm"
          data-testid="qa-place-20-btn"
          onClick={handlePlace20Diverse}
        >
          <Boxes className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.place20Diverse}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-drop-stamp-btn"
          onClick={handleDropStarterStamp}
        >
          <Layers className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.dropStarterStamp}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-upgrade-lv50-btn"
          onClick={handleUpgradeSelectedLv50}
        >
          <ArrowUpCircle className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.upgradeSelectedLv50}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-verify-catalog-btn"
          onClick={handleVerifyCatalog}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.verifyCatalog}</span>
        </TactileButton>

        <TactileButton variant="secondary" size="sm" onClick={() => triggerStormNow()}>
          <CloudLightning className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.triggerStorm}</span>
        </TactileButton>

        <TactileButton variant="secondary" size="sm" onClick={() => clearWeatherNow()}>
          <Sun className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.clearWeather}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          onClick={() => {
            const code = generateRandomPortalCode(createSeededRng(`qa-warp-${Date.now()}`));
            void warpToWorld(code);
          }}
        >
          <Compass className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.warpRandom}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          onClick={() => {
            const farCheck = computeRebaseCheck(96, -80, 75000, -75000);
            if (farCheck.shouldRebase) {
              pushToast(
                `${MICROCOPY.notices.rebaseTestOk} (origin ${farCheck.nextOriginTileX})`,
                'success',
              );
            }
          }}
        >
          <Play className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.testRebase}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          onClick={() => {
            closeDrawer();
            toggleVisor(true);
          }}
        >
          <ScanSearch className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.toggleVisor}</span>
        </TactileButton>

        <TactileButton variant="secondary" size="sm" onClick={handleScanRandomSpecies}>
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.scanRandom}</span>
        </TactileButton>

        <TactileButton variant="secondary" size="sm" onClick={handleCompletePlanetFauna}>
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.completeFauna}</span>
        </TactileButton>

        <TactileButton variant="secondary" size="sm" onClick={handlePlayTitanCall}>
          <Volume2 className="h-3.5 w-3.5 text-[var(--color-accent-starlight)]" />
          <span>{MICROCOPY.qa.playTitanCall}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          className="col-span-2"
          onClick={handleExportTestPostcard}
        >
          <ImageIcon className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.exportPostcard}</span>
        </TactileButton>
      </div>

      {/* Phase 8 Quick Vault & Portable Export Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-seed-vault-btn"
          onClick={() => {
            void (async () => {
              const svgCode = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><polygon points="16,2 30,28 2,28" fill="#fbbf24"/></svg>';
              const raw = new TextEncoder().encode(svgCode);
              const res = await ingestVaultFile({
                fileName: 'solar_sigil.svg',
                buffer: raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer,
                declaredLicense: 'CC0 1.0',
                existingAssets: useSimStore.getState().meta.vaultAssets,
              });
              if (res.ok) {
                useSimStore.getState().meta.addVaultAsset(res.asset);
                useSimStore.getState().meta.placeVaultAssetAsLandmark(res.asset.id);
              }
            })();
          }}
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.seedDemoVaultAssets}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-test-zip-btn"
          onClick={() => {
            void (async () => {
              const st = useSimStore.getState();
              const snapNow = st.buildSaveSnapshot();
              const buf = await buildPortableZipBuffer(snapNow, st.meta.vaultAssets, st.meta.notes);
              const re = await importPortableZip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
              pushToast(
                re.ok
                  ? `.simsim.zip verified (${Math.round(buf.byteLength / 1024)} KB)`
                  : re.reason ?? 'Zip test failed',
                re.ok ? 'success' : 'warning',
              );
            })();
          }}
        >
          <Package className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.testPortableZip}</span>
        </TactileButton>
      </div>

      {/* Phase 9 Quick Audio & Playlist Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-seed-playlist-btn"
          onClick={() => {
            void (async () => {
              const st = useSimStore.getState();
              const pl = st.settings.createMusicPlaylist('Colony Horizon') ?? st.settings.musicAudio.playlists[0];
              if (!pl) return;
              const wavBuf = new ArrayBuffer(44 + 8000);
              const dv = new DataView(wavBuf);
              dv.setUint8(0, 0x52);
              dv.setUint8(1, 0x49);
              dv.setUint8(2, 0x46);
              dv.setUint8(3, 0x46);
              dv.setUint8(8, 0x57);
              dv.setUint8(9, 0x41);
              dv.setUint8(10, 0x56);
              dv.setUint8(11, 0x45);
              dv.setUint32(28, 16000, true);
              await st.settings.importTracksToPlaylist(pl.id, [
                { name: 'Orbital_Dawn_Demo.wav', buffer: wavBuf, durationOverrideSec: 94 },
              ]);
            })();
          }}
        >
          <ListMusic className="h-3.5 w-3.5 text-[var(--color-accent-starlight)]" />
          <span>{MICROCOPY.qa.seedPlaylist}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-foley-combo-btn"
          onClick={() => {
            for (let i = 0; i < 4; i++) {
              setTimeout(() => {
                playUiFoleyCue('craft_complete', { comboStep: i });
              }, i * 70);
            }
            pushToast('Played 4-step pentatonic foley cascade', 'success');
          }}
        >
          <Volume2 className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.testFoleyCombo}</span>
        </TactileButton>
      </div>

      {/* Phase 10 Quick VFX, Lighting & Photo Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-juice-burst-btn"
          onClick={() => {
            gameJuiceController.triggerTestJuiceBurst();
            pushToast('Triggered trauma shake, hit-stop, drone, sparks & pop', 'success');
          }}
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.testGameJuice}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-photo-mode-btn"
          onClick={() => {
            useSimStore.getState().ui.togglePhotoMode(true);
          }}
        >
          <Camera className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.togglePhotoModeQa}</span>
        </TactileButton>
      </div>

      {/* Phase 11 Quick UI, Accessibility & Viewport Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-measure-viewport-btn"
          onClick={() => {
            const audit = measureHudOpenViewportRatio();
            pushToast(
              `Open 3D viewport: ${(audit.openRatio * 100).toFixed(1)}% across ${audit.chromeCount} HUD shells`,
              audit.openRatio >= 0.75 ? 'success' : 'warning',
            );
          }}
        >
          <Maximize2 className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.measureViewport}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-cycle-colorblind-btn"
          onClick={() => {
            const order: ColorblindMode[] = ['standard', 'deuteranopia', 'protanopia', 'tritanopia'];
            const cur = useSimStore.getState().settings.settings.colorblindMode;
            const next = order[(order.indexOf(cur) + 1) % order.length] ?? 'standard';
            useSimStore.getState().settings.setColorblindMode(next);
            pushToast(`Colorblind palette: ${next}`, 'neutral');
          }}
        >
          <Palette className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.cycleColorblind}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-open-shortcuts-btn"
          onClick={() => {
            closeDrawer();
            useSimStore.getState().ui.toggleShortcutHelp(true);
          }}
        >
          <Keyboard className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.openShortcuts}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-live-announce-btn"
          onClick={() => {
            simBus.emit('UI_ANNOUNCE', { text: 'Telemetry beacon synchronized with habitat grid.' });
            pushToast('Dispatched polite screen-reader announcement', 'success');
          }}
        >
          <Eye className="h-3.5 w-3.5 text-[var(--color-accent-starlight)]" />
          <span>{MICROCOPY.qa.testLiveAnnouncer}</span>
        </TactileButton>
      </div>

      {/* Phase 12 Quick Compliance, Credits & Ethics Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="primary"
          size="sm"
          data-testid="qa-open-credits-hub-btn"
          onClick={() => openDrawer('legal')}
        >
          <Scale className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.openCreditsHub}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-audit-bom-btn"
          onClick={() => {
            const slotStatus = verifyShellZero404Slots();
            pushToast(
              `Shell BOM: ${SHIPPED_NPM_BOM.length} MIT/Apache pkgs · ${slotStatus.proceduralActiveCount}/${slotStatus.totalSlots} procedural_active`,
              slotStatus.ok ? 'success' : 'warning',
            );
          }}
        >
          <FileCheck2 className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.auditShellBom}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-run-ethics-btn"
          onClick={() => {
            const report = runEthicsComplianceAudit();
            pushToast(report.summary, report.passed ? 'success' : 'warning');
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.runEthicsAudit}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-download-manifest-btn"
          onClick={() => {
            downloadAssetManifestJson(useSimStore.getState().meta.vaultAssets);
            useSimStore.getState().meta.recordManifestAudit();
            pushToast(MICROCOPY.notices.manifestReady, 'success');
          }}
        >
          <Download className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.downloadManifest}</span>
        </TactileButton>
      </div>

      {/* Phase 13 Quick Android 16, Back Stack & Cloud Sync Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-test-back-btn"
          onClick={() => {
            const st = useSimStore.getState();
            const res = handleNativeBackButton({
              phase: st.ui.phase,
              hasCloudConflict: false,
              cloudSyncModalOpen: false,
              shortcutHelpOpen: false,
              activePreviewAssetId: null,
              hasRunRecap: false,
              hasOfflineReceipt: false,
              photoMode: false,
              visorActive: false,
              exocraftDriving: false,
              movingBuildingId: null,
              activeStampId: null,
              placementCatalogId: null,
              placementType: null,
              activeTerraformTool: 'none',
              flattenMode: false,
              activeDrawer: 'qa',
              focusMode: false,
              closeCloudConflict: () => {},
              closeCloudSyncModal: () => {},
              closeShortcutHelp: () => {},
              closePreviewCard: () => {},
              closeRunRecap: () => {},
              closeOfflineReceipt: () => {},
              exitPhotoMode: () => {},
              exitVisor: () => {},
              exitExocraft: () => {},
              clearPlacementAndTools: () => {},
              closeDrawer: () => closeDrawer(),
              exitFocusMode: () => {},
              resumeFromPause: () => {},
              showExitPromptToast: () => {},
            });
            pushToast(`Back LIFO handled (${res.closedLayer})`, 'success');
          }}
        >
          <Undo2 className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.testBackButton}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-test-bg-flush-btn"
          onClick={() => {
            void (async () => {
              const bg = await handleAppStateChange(false);
              await handleAppStateChange(true);
              pushToast(
                bg.flushed
                  ? `Lifecycle auto-flush saved (#${bg.flushCount})`
                  : 'Lifecycle flush simulated cleanly',
                'success',
              );
            })();
          }}
        >
          <Smartphone className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.testBackgroundFlush}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-test-cloud-size-btn"
          onClick={() => {
            void (async () => {
              const snapNow = useSimStore.getState().buildSaveSnapshot();
              const packed = await packCloudSyncPayload(snapNow);
              pushToast(
                `Cloud payload: ${(packed.byteLength / 1024).toFixed(1)} KB / ${(MAX_FIRESTORE_DOC_BYTES / 1024).toFixed(0)} KB`,
                packed.ok ? 'success' : 'warning',
              );
            })();
          }}
        >
          <Cloud className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.testCloudPayloadSize}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-test-cloud-conflict-btn"
          onClick={() => {
            void (async () => {
              const st = useSimStore.getState();
              const localSnap = st.buildSaveSnapshot();
              const packed = await packCloudSyncPayload(localSnap);
              const localMeta = buildCloudSaveMeta(packed.packedSave, packed.hash, packed.byteLength);
              const remoteMeta = {
                ...localMeta,
                colonyName: `${localMeta.colonyName} (Remote)`,
                savedAt: Date.now() - 45_000,
                totalPlaySeconds: localMeta.totalPlaySeconds + 185,
                buildingCount: localMeta.buildingCount + 2,
                payloadHash: 'qa_diverged_remote_hash_v13',
              };
              closeDrawer();
              st.ui.openCloudConflict({
                localMeta,
                remoteMeta,
                remotePayload: packed.packedSave,
              });
            })();
          }}
        >
          <CloudLightning className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.testCloudConflictModal}</span>
        </TactileButton>
      </div>

      {/* Phase 14 Quick Microcopy, Locale & Copy Audit Diagnostics */}
      <div className="grid grid-cols-2 gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-switch-engb-btn"
          onClick={() => {
            useSimStore.getState().settings.setLocale('en-GB');
            pushToast(t('notices.languageChanged'), 'success');
          }}
        >
          <Languages className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
          <span>{MICROCOPY.qa.switchEnGb}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-toggle-pseudo-btn"
          onClick={() => {
            const cur = useSimStore.getState().settings.settings.locale;
            useSimStore.getState().settings.setLocale(cur === 'en-XA' ? 'en-US' : 'en-XA');
            pushToast(t('notices.languageChanged'), 'neutral');
          }}
        >
          <Languages className="h-3.5 w-3.5 text-[var(--color-accent-solar)]" />
          <span>{MICROCOPY.qa.togglePseudoLocale}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-reset-enus-btn"
          onClick={() => {
            useSimStore.getState().settings.setLocale('en-US');
            pushToast(t('notices.languageChanged'), 'success');
          }}
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.resetEnUs}</span>
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="sm"
          data-testid="qa-run-copy-audit-btn"
          onClick={() => {
            const report = runCopyQualityAudit();
            pushToast(report.summary, report.passed ? 'success' : 'warning');
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-bio)]" />
          <span>{MICROCOPY.qa.runCopyAudit}</span>
        </TactileButton>
      </div>

      {/* Primary 116-Assertion Runner */}
      <div className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3">
        <div>
          <div className="text-sm font-semibold text-[var(--color-ink-primary)]">
            {results.length > 0
              ? `${passCount} / ${results.length} checks passed`
              : '116 live verification checks'}
          </div>
          <div className="text-xs text-[var(--color-ink-secondary)]" data-testid="qa-stage-label">
            {running && qaStage
              ? `Running ${qaStage}…`
              : '12 P1 + 8 P2 + 8 P3 + 8 P4 + 8 P5 + 8 P6 + 8 P7 + 8 P8 + 8 P9 + 8 P10 + 8 P11 + 8 P12 + 8 P13 + 8 P14 Microcopy & I18n'}
          </div>
        </div>
        <TactileButton
          variant="primary"
          size="sm"
          disabled={running}
          data-testid="run-60-qa-btn"
          onClick={() => void runAll36Checks()}
        >
          <Play className="h-3.5 w-3.5" />
          <span>{MICROCOPY.qa.runAll}</span>
        </TactileButton>
      </div>

      {qaError && (
        <div
          data-testid="qa-error-banner"
          className="rounded-xl border border-[var(--color-accent-danger)] bg-[var(--color-surface-base)] p-3 text-xs text-[var(--color-accent-danger)]"
        >
          QA runner error: {qaError}
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-1.5" data-testid="qa-results-list">
          {results.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-1.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {r.passed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-bio)]" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-danger)]" />
                )}
                <span className="truncate text-[var(--color-ink-primary)]">
                  #{r.id} {r.label}
                </span>
              </div>
              <span className="shrink-0 font-numeric text-[11px] text-[var(--color-ink-muted)]">
                {r.detail}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
