export interface ShippedNpmBomEntry {
  id: string;
  packageName: string;
  versionRange: string;
  role: string;
  licenseSpdx: string;
  attributionRequired: boolean;
  attributionNotice: string;
  repositoryUrl: string;
  mitElected: boolean;
}

export interface OptionalShellAssetSlot {
  id: string;
  slotName: string;
  category: 'audio' | 'texture' | 'hdri' | 'font' | 'vector';
  virtualPath: string;
  status: 'procedural_active' | 'bundled_local';
  licenseSpdx: string;
  attributionRequired: boolean;
  attributionNotice: string;
  fallbackEngine: string;
}

type NpmBomTuple = readonly [
  id: string,
  packageName: string,
  versionRange: string,
  role: string,
  licenseSpdx: string,
  attributionRequired: boolean,
  attributionNotice: string,
  repositoryUrl: string,
  mitElected: boolean,
];

const NPM_BOM_TUPLES: readonly NpmBomTuple[] = [
  ['bom_react', 'react', '^19.0.1', 'Declarative UI library', 'MIT', true, 'React — Copyright (c) Meta Platforms, Inc. and affiliates (MIT)', 'https://github.com/facebook/react', false],
  ['bom_react_dom', 'react-dom', '^19.0.1', 'DOM renderer for React', 'MIT', true, 'React DOM — Copyright (c) Meta Platforms, Inc. and affiliates (MIT)', 'https://github.com/facebook/react', false],
  ['bom_vite', 'vite', '^8.3.0', 'Static SPA bundler', 'MIT', true, 'Vite — Copyright (c) VoidZero Inc. & Vite Contributors (MIT)', 'https://github.com/vitejs/vite', false],
  ['bom_typescript', 'typescript', '^7.0.2', 'Strict static type compiler', 'Apache-2.0', true, 'TypeScript — Copyright (c) Microsoft Corporation (Apache-2.0)', 'https://github.com/microsoft/TypeScript', false],
  ['bom_tailwindcss', 'tailwindcss', '^4.3.3', 'Utility CSS token compiler', 'MIT', true, 'Tailwind CSS — Copyright (c) Tailwind Labs, Inc. (MIT)', 'https://github.com/tailwindlabs/tailwindcss', false],
  ['bom_tailwind_vite', '@tailwindcss/vite', '^4.3.3', 'Zero-PostCSS Vite CSS v4 plugin', 'MIT', true, '@tailwindcss/vite — Tailwind Labs, Inc. (MIT)', 'https://github.com/tailwindlabs/tailwindcss', false],
  ['bom_three', 'three', '^0.187.0', 'WebGL2 3D scene & shader engine', 'MIT', true, 'Three.js — Copyright (c) 2010-2026 three.js authors (MIT)', 'https://github.com/mrdoob/three.js', false],
  ['bom_r3f', '@react-three/fiber', '^9.8.2', 'React reconciler for Three.js', 'MIT', true, '@react-three/fiber — Poimandres Contributors (MIT)', 'https://github.com/pmndrs/react-three-fiber', false],
  ['bom_drei', '@react-three/drei', '^10.7.9', 'Camera, Sky, Instances & helpers', 'MIT', true, '@react-three/drei — Poimandres Contributors (MIT)', 'https://github.com/pmndrs/drei', false],
  ['bom_zustand', 'zustand', '^5.1.0', 'Isolated 8-slice reactive store', 'MIT', true, 'Zustand — Paul Henschel & Poimandres Contributors (MIT)', 'https://github.com/pmndrs/zustand', false],
  ['bom_zod', 'zod', '^4.6.7', 'Schema v1..v12 runtime contract validation', 'MIT', true, 'Zod — Colin McDonnell (MIT)', 'https://github.com/colinhacks/zod', false],
  ['bom_break_eternity', 'break_eternity.js', '^2.2.2', 'Arbitrary large number economy math', 'MIT', true, 'break_eternity.js — Patashu (MIT)', 'https://github.com/Patashu/break_eternity.js', false],
  ['bom_dexie', 'dexie', '^4.4.7', 'Offline IndexedDB persistence wrapper', 'Apache-2.0', true, 'Dexie.js — David Fahlander (Apache-2.0)', 'https://github.com/dexie/Dexie.js', false],
  ['bom_use_gesture', '@use-gesture/react', '^10.3.1', 'Touch & drag M3 bottom-sheet physics', 'MIT', true, '@use-gesture/react — Poimandres Contributors (MIT)', 'https://github.com/pmndrs/use-gesture', false],
  ['bom_motion', 'motion', '^12.23.24', 'M3 spring & reduced-motion animation', 'MIT', true, 'Motion — Framer B.V. (MIT)', 'https://github.com/motiondivision/motion', false],
  ['bom_lucide', 'lucide-react', '^0.546.0', 'HUD & sheet vector icon suite', 'ISC', true, 'Lucide Icons — Lucide Contributors (ISC / MIT subset)', 'https://github.com/lucide-icons/lucide', false],
  ['bom_dompurify', 'dompurify', '^3.5.1', 'CVE-2026-84369 SVG sanitization shield', 'Apache-2.0 OR MPL-2.0', true, 'DOMPurify — Cure53 (Apache-2.0 / MPL-2.0)', 'https://github.com/cure53/DOMPurify', false],
  ['bom_jspdf', 'jspdf', '^4.2.1', 'Offline PDF dossier generator', 'MIT', true, 'jsPDF — James Hall & Contributors (MIT)', 'https://github.com/parallax/jsPDF', false],
  ['bom_jspdf_autotable', 'jspdf-autotable', '^5.0.9', 'Offline PDF structured tables', 'MIT', true, 'jsPDF-AutoTable — Simon Bengtsson (MIT)', 'https://github.com/simonbengtsson/jsPDF-AutoTable', false],
  ['bom_jszip', 'jszip', '^3.10.2', 'Offline .simsim.zip bundle packager (MIT elected)', 'MIT OR GPL-3.0-or-later', true, 'JSZip — Stuart Knightley (MIT License Elected)', 'https://github.com/Stuk/jszip', true],
  ['bom_lottie_web', 'lottie-web', '^5.13.0', 'Local JSON motion graphics previewer', 'MIT', true, 'lottie-web — Airbnb & Bodymovin Contributors (MIT)', 'https://github.com/airbnb/lottie-web', false],
] as const;

export const SHIPPED_NPM_BOM: readonly ShippedNpmBomEntry[] = NPM_BOM_TUPLES.map(
  ([
    id,
    packageName,
    versionRange,
    role,
    licenseSpdx,
    attributionRequired,
    attributionNotice,
    repositoryUrl,
    mitElected,
  ]) => ({
    id,
    packageName,
    versionRange,
    role,
    licenseSpdx,
    attributionRequired,
    attributionNotice,
    repositoryUrl,
    mitElected,
  }),
);

type OptionalSlotTuple = readonly [
  id: string,
  slotName: string,
  category: OptionalShellAssetSlot['category'],
  virtualPath: string,
  licenseSpdx: string,
  attributionRequired: boolean,
  attributionNotice: string,
  fallbackEngine: string,
];

/**
 * 12 Optional Drop-In Shell Slots:
 * Strictly default to status: 'procedural_active' so Sim Sim boots cleanly
 * with 0 network fetches and 0 HTTP 404 console errors.
 */
const OPTIONAL_SLOT_TUPLES: readonly OptionalSlotTuple[] = [
  ['slot_soundtrack_explore', 'Explore Horizon Soundtrack Slot', 'audio', '/audio/explore_horizon.mp3', 'CC0 1.0', false, 'Procedural Web Audio Explorer Synth (Active)', 'src/services/defaultSoundtrackSynth.ts'],
  ['slot_soundtrack_build', 'Colony Workshop Soundtrack Slot', 'audio', '/audio/build_workshop.mp3', 'CC0 1.0', false, 'Procedural Web Audio Builder Synth (Active)', 'src/services/defaultSoundtrackSynth.ts'],
  ['slot_soundtrack_twilight', 'Twilight Drift Soundtrack Slot', 'audio', '/audio/twilight_drift.mp3', 'CC0 1.0', false, 'Procedural Web Audio Twilight Synth (Active)', 'src/services/defaultSoundtrackSynth.ts'],
  ['slot_soundtrack_sprint', 'Launch Sprint Soundtrack Slot', 'audio', '/audio/sprint_overdrive.mp3', 'CC0 1.0', false, 'Procedural Web Audio Sprint Synth (Active)', 'src/services/defaultSoundtrackSynth.ts'],
  ['slot_ui_foley', 'Quiet UI Foley Bank Slot', 'audio', '/audio/ui_foley_bank.mp3', 'CC0 1.0', false, '25-Cue Web Audio Foley Synthesizer (Active)', 'src/services/uiFoleyBus.ts'],
  ['slot_bio_formants', 'Alien Creature Formant Bank Slot', 'audio', '/audio/creature_formants.mp3', 'CC0 1.0', false, 'Allometric Formant Voice Engine (Active)', 'src/services/proceduralAudioBio.ts'],
  ['slot_hdr_studio', 'Orbital Studio Environment HDR Slot', 'hdri', '/env/room_pmrem.hdr', 'MIT', true, 'Three.js Procedural RoomEnvironment PMREM (Active)', 'src/scene/pmremEnvironment.ts'],
  ['slot_terrain_pbr', 'Planetary Strata PBR Texture Slot', 'texture', '/textures/planetary_strata_512.png', 'CC0 1.0', false, '512px Procedural Canvas PBR Generator (Active)', 'src/scene/proceduralTextures.ts'],
  ['slot_water_normal', 'Shoreline Water Foam Shader Slot', 'texture', '/textures/water_ripple_512.png', 'CC0 1.0', false, 'mediump GLSL WaterShorelineShader (Active)', 'src/scene/WaterShorelineShader.ts'],
  ['slot_holo_scanline', 'Hologram Ghost Shader Slot', 'texture', '/textures/hologram_grid.png', 'CC0 1.0', false, 'mediump GLSL HologramShader (Active)', 'src/scene/HologramShader.ts'],
  ['slot_display_font', 'HUD Telemetry Font Slot', 'font', '/fonts/system_ui_stack.woff2', 'CC0 1.0', false, 'Offline System Sans + Tabular Numerals (Active)', 'src/styles/tokens.css'],
  ['slot_splash_emblem', 'Colony Crest Emblem Slot', 'vector', '/icons/simsim_crest.svg', 'MIT', false, 'Inline Sanitized Vector Emblem & 3D Diorama (Active)', 'src/components/HudOverlay.tsx'],
] as const;

export const OPTIONAL_SHELL_ASSET_SLOTS: readonly OptionalShellAssetSlot[] = OPTIONAL_SLOT_TUPLES.map(
  ([
    id,
    slotName,
    category,
    virtualPath,
    licenseSpdx,
    attributionRequired,
    attributionNotice,
    fallbackEngine,
  ]) => ({
    id,
    slotName,
    category,
    virtualPath,
    status: 'procedural_active',
    licenseSpdx,
    attributionRequired,
    attributionNotice,
    fallbackEngine,
  }),
);

export function getShippedNpmBom(): readonly ShippedNpmBomEntry[] {
  return SHIPPED_NPM_BOM;
}

export function getOptionalAssetSlots(): readonly OptionalShellAssetSlot[] {
  return OPTIONAL_SHELL_ASSET_SLOTS;
}

export function verifyShellZero404Slots(): {
  ok: boolean;
  totalSlots: number;
  proceduralActiveCount: number;
  bundledLocalCount: number;
} {
  const proceduralActiveCount = OPTIONAL_SHELL_ASSET_SLOTS.filter(
    (s) => s.status === 'procedural_active',
  ).length;
  const bundledLocalCount = OPTIONAL_SHELL_ASSET_SLOTS.filter(
    (s) => s.status === 'bundled_local',
  ).length;
  return {
    ok: proceduralActiveCount + bundledLocalCount === OPTIONAL_SHELL_ASSET_SLOTS.length && proceduralActiveCount >= 12,
    totalSlots: OPTIONAL_SHELL_ASSET_SLOTS.length,
    proceduralActiveCount,
    bundledLocalCount,
  };
}
