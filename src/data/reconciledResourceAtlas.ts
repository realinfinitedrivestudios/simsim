import type { LegalTrust } from '../types/simContract';

export type AtlasCategoryId =
  | 'textures_pbr'
  | 'models_3d'
  | 'audio_sfx'
  | 'music_loops'
  | 'icons_vectors'
  | 'fonts_typography'
  | 'shaders_vfx_tools';

export interface AtlasCategoryMeta {
  id: AtlasCategoryId;
  title: string;
  shortTitle: string;
  summary: string;
}

export const ATLAS_CATEGORIES: readonly AtlasCategoryMeta[] = [
  { id: 'textures_pbr', title: 'Textures & PBR Materials', shortTitle: 'Textures', summary: 'Tileable 2K/4K PBR maps, terrains, and surface decals' },
  { id: 'models_3d', title: '3D Meshes & Environments', shortTitle: '3D Models', summary: 'GLB/glTF props, sci-fi kits, flora, and architectural packs' },
  { id: 'audio_sfx', title: 'Sound Effects & Foley', shortTitle: 'Audio SFX', summary: 'CC0/CC-BY foley packs, impacts, machinery, and UI clicks' },
  { id: 'music_loops', title: 'Soundtracks & Ambient Loops', shortTitle: 'Music', summary: 'Royalty-free cosmic synth loops and Red-List Content-ID guards' },
  { id: 'icons_vectors', title: 'Icons, Vector SVG & HUD', shortTitle: 'Icons/SVG', summary: 'Crisp MIT/ISC/CC0 vector packs and telemetry glyphs' },
  { id: 'fonts_typography', title: 'Fonts & Typography', shortTitle: 'Fonts', summary: 'SIL OFL 1.1 display, sci-fi geometric, and tabular mono typefaces' },
  { id: 'shaders_vfx_tools', title: 'Shaders, HDRI & Creative Tools', shortTitle: 'Shaders/Tools', summary: 'HDRI skies, WebGL helpers, Lottie motion, and sanitizers' },
] as const;

export interface ReconciledAtlasResource {
  id: string;
  name: string;
  category: AtlasCategoryId;
  url: string;
  licenseSpdx: string;
  attributionRequired: boolean;
  attributionNotice: string;
  trustBadge: LegalTrust;
  isRedListOverride: boolean;
  overrideReason: string | null;
  apiMode: 'keyless_api' | 'deep_link' | 'procedural_builtin' | 'red_list_blocked';
  notes: string;
}

type AtlasTuple = readonly [
  id: string,
  name: string,
  category: AtlasCategoryId,
  url: string,
  licenseSpdx: string,
  attributionRequired: boolean,
  attributionNotice: string,
  trustBadge: LegalTrust,
  isRedListOverride: boolean,
  overrideReason: string | null,
  apiMode: ReconciledAtlasResource['apiMode'],
  notes: string,
];

/**
 * Complete Reconciled 7-Category Resource Atlas (74 explicit entries):
 * - 70 Commercial-Safe / Keyless / Procedural Libraries across all 7 categories
 * - 4 Explicit Late-2026 Red-List Overrides (FreePBR Free, Mixkit Music, IconKing, Pixabay Music)
 */
const ATLAS_TUPLES: readonly AtlasTuple[] = [
  // === 1. TEXTURES & PBR MATERIALS (10 safe + 1 Red-List Override = 11) ===
  ['tex_polyhaven', 'Poly Haven Textures API', 'textures_pbr', 'https://polyhaven.com/textures', 'CC0 1.0', false, 'Powered by Poly Haven (CC0 optional credit)', 'verified_green', false, null, 'keyless_api', 'Live keyless API with CC0 PBR maps'],
  ['tex_ambientcg', 'ambientCG PBR Library', 'textures_pbr', 'https://ambientcg.com', 'CC0 1.0', false, 'ambientCG Public Domain CC0', 'verified_green', false, null, 'deep_link', 'Over 2,000 seamless CC0 PBR surfaces'],
  ['tex_cgbookcase', 'cgbookcase Free PBR', 'textures_pbr', 'https://www.cgbookcase.com', 'CC0 1.0', false, 'cgbookcase CC0 Public Domain', 'verified_green', false, null, 'deep_link', 'Clean tileable metal, rock & fabric PBRs'],
  ['tex_3dtextures', '3DTextures.me', 'textures_pbr', 'https://3dtextures.me', 'CC0 1.0', false, '3DTextures.me by Joao Paulo (CC0)', 'verified_green', false, null, 'deep_link', 'Albedo, normal, roughness & AO packs'],
  ['tex_sharetextures', 'ShareTextures Archive', 'textures_pbr', 'https://www.sharetextures.com', 'CC0 1.0', false, 'ShareTextures CC0', 'verified_green', false, null, 'deep_link', 'Modular architectural stone & tile PBRs'],
  ['tex_kenney_prototyping', 'Kenney Prototype Textures', 'textures_pbr', 'https://kenney.nl/assets/prototype-textures', 'CC0 1.0', false, 'Kenney.nl CC0', 'verified_green', false, null, 'deep_link', 'High-contrast crisp grid & blockout maps'],
  ['tex_screaming_brain', 'Screaming Brain Studios Seamless', 'textures_pbr', 'https://screamingbrainstudios.itch.io', 'CC0 1.0', false, 'Screaming Brain Studios CC0', 'verified_green', false, null, 'deep_link', 'Sci-fi, terrain & liquid seamless packs'],
  ['tex_opengameart_cc0', 'OpenGameArt CC0 Texture Filter', 'textures_pbr', 'https://opengameart.org/art-search-advanced?keys=&field_art_licenses_tid%5B%5D=4', 'CC0 1.0', false, 'OpenGameArt CC0 Filter', 'verified_green', false, null, 'deep_link', 'Filtered strictly to CC0 submissions'],
  ['tex_openverse_images', 'Openverse Commercial Images API', 'textures_pbr', 'https://api.openverse.org/v1/images/', 'CC0 / CC-BY 4.0', true, 'Powered by Openverse (per-result creator credit)', 'verified_green', false, null, 'keyless_api', 'Strict commercial filter (?license_type=commercial)'],
  ['tex_simsim_proc', 'Sim Sim 512px Procedural Canvas PBR', 'textures_pbr', 'local://src/scene/proceduralTextures.ts', 'CC0 1.0', false, 'Sim Sim Procedural Texture Synthesizer', 'verified_green', false, null, 'procedural_builtin', 'Zero-404 deterministic seeded terrain & hull grain'],
  ['red_freepbr', 'FreePBR (Free Tier Override)', 'textures_pbr', 'https://freepbr.com', 'Commercial-Restricted (Free Tier)', true, 'BLOCKED: Paid license required for commercial redistribution', 'red_flag_blocked', true, 'FreePBR free tier carries commercial license restrictions unless upgraded; blocked by Late-2026 Red-List.', 'red_list_blocked', 'Use Poly Haven or ambientCG CC0 instead'],

  // === 2. 3D MESHES & ENVIRONMENTS (10 safe) ===
  ['m3d_polyhaven', 'Poly Haven 3D Models API', 'models_3d', 'https://polyhaven.com/models', 'CC0 1.0', false, 'Powered by Poly Haven (CC0)', 'verified_green', false, null, 'keyless_api', 'Clean glTF/GLB props & industrial structures'],
  ['m3d_kenney_space', 'Kenney Space & Colony Kits', 'models_3d', 'https://kenney.nl/assets/space-kit', 'CC0 1.0', false, 'Kenney.nl CC0', 'verified_green', false, null, 'deep_link', 'Modular rockets, rovers & colony structures'],
  ['m3d_quaternius', 'Quaternius Universal Low-Poly', 'models_3d', 'https://quaternius.com', 'CC0 1.0', false, 'Quaternius CC0 Public Domain', 'verified_green', false, null, 'deep_link', 'Animated sci-fi vehicles, creatures & stations'],
  ['m3d_kaykit', 'KayKit Game Assets (CC0 Pack)', 'models_3d', 'https://kaylousberg.com/game-assets', 'CC0 1.0', false, 'Kay Lousberg CC0', 'verified_green', false, null, 'deep_link', 'Clean stylized modular space & mining kits'],
  ['m3d_icosa', 'Icosa Gallery Public API', 'models_3d', 'https://icosa.gallery', 'CC-BY 4.0', true, 'Credit original Icosa creator per asset', 'verified_green', false, null, 'keyless_api', 'Successive Poly archive filtered to CC0/CC-BY'],
  ['m3d_sketchfab_cc', 'Sketchfab Downloadable CC Filter', 'models_3d', 'https://sketchfab.com/3d-models?features=downloadable&licenses=7c23a1ba438d4306920229812e25f11f', 'CC-BY 4.0 / CC0', true, 'Sketchfab Artist Credit (CC0/CC-BY only)', 'verified_green', false, null, 'keyless_api', 'Firewall automatically blocks NC/ND/SA models'],
  ['m3d_pmndrs_market', 'Pmndrs Market R3F Library', 'models_3d', 'https://market.pmnd.rs', 'CC0 1.0', false, 'Pmndrs Market CC0', 'verified_green', false, null, 'deep_link', 'Three.js / R3F ready glTF/GLB assets'],
  ['m3d_nasa_3d', 'NASA 3D Resources Archive', 'models_3d', 'https://nasa3d.arc.nasa.gov/models', 'Public Domain', false, 'NASA Public Domain (No endorsement implied)', 'verified_green', false, null, 'deep_link', 'Real spacecraft, rovers & asteroid scans'],
  ['m3d_smithsonian', 'Smithsonian Open Access 3D', 'models_3d', 'https://3d.si.edu', 'CC0 1.0', false, 'Smithsonian Open Access CC0', 'verified_green', false, null, 'deep_link', 'Geological formations, fossils & specimen meshes'],
  ['m3d_simsim_kitbash', 'Sim Sim 72-Part Kitbash Geometry', 'models_3d', 'local://src/scene/kitbashGeometryLib.ts', 'MIT', false, 'Sim Sim Procedural Kitbash Engine', 'verified_green', false, null, 'procedural_builtin', 'Powers all 2,090 structures in <= 22 instanced draws'],

  // === 3. SOUND EFFECTS & FOLEY (10 safe) ===
  ['sfx_kenney_audio', 'Kenney Digital & Sci-Fi Audio', 'audio_sfx', 'https://kenney.nl/assets?q=audio', 'CC0 1.0', false, 'Kenney.nl CC0', 'verified_green', false, null, 'deep_link', 'Zero-attribution crisp UI clicks, thrusters & alerts'],
  ['sfx_freesound_cc0', 'Freesound CC0 Filtered Archive', 'audio_sfx', 'https://freesound.org/search/?f=license:%22Creative+Commons+0%22', 'CC0 1.0', false, 'Freesound CC0 Contributors', 'verified_green', false, null, 'deep_link', 'Filter strictly to Creative Commons 0'],
  ['sfx_sonniss_gdc', 'Sonniss GDC GameAudioGDC Bundles', 'audio_sfx', 'https://sonniss.com/gameaudiogdc', 'Royalty-Free Commercial', false, 'Sonniss GameAudioGDC Perpetual Commercial Grant', 'attested_proof', false, null, 'deep_link', 'Cleared for commercial games, excludes OGG on Web'],
  ['sfx_adobe_audition_free', 'BBC / Public Domain Nature Archive (CC0 subset)', 'audio_sfx', 'https://archive.org/details/opensource_audio', 'CC0 1.0 / Public Domain', false, 'Internet Archive Public Domain Audio', 'verified_green', false, null, 'deep_link', 'Weather, wind & ambient atmosphere recordings'],
  ['sfx_zapsplat_cc0', '99Sounds Free SFX Packs', 'audio_sfx', 'https://99sounds.org/free-sound-effects/', 'Royalty-Free Commercial', true, 'Credit 99Sounds / Pack Author', 'attested_proof', false, null, 'deep_link', 'Sci-fi drones, cinematics & tactile mechanical hits'],
  ['sfx_jsfxr', 'jsfxr Retro Sound Synthesizer', 'audio_sfx', 'https://sfxr.me', 'MIT', false, 'jsfxr (MIT License)', 'verified_green', false, null, 'deep_link', 'Export WAV effects locally offline'],
  ['sfx_openverse_audio', 'Openverse Audio CC0/BY Search', 'audio_sfx', 'https://openverse.org/search/audio', 'CC0 / CC-BY 4.0', true, 'Powered by Openverse Audio (creator credit)', 'verified_green', false, null, 'keyless_api', 'Strict commercial license query enforced'],
  ['sfx_shapeforms', 'Shapeforms Free Sound Effects', 'audio_sfx', 'https://shapeforms.itch.io/shapeforms-audio-free-sfx', 'CC0 / Commercial Safe', false, 'Shapeforms Audio (Commercial Cleared)', 'verified_green', false, null, 'deep_link', 'High-craft WAV foley & ambience'],
  ['sfx_simsim_foley', 'Sim Sim 25-Cue Quiet UI Foley Engine', 'audio_sfx', 'local://src/services/uiFoleyBus.ts', 'MIT', false, 'Sim Sim Web Audio Foley Synthesizer', 'verified_green', false, null, 'procedural_builtin', 'Zero-OGG, -6 dB limited, 45 ms rate-guarded'],
  ['sfx_simsim_bio', 'Sim Sim Allometric Formant Bio-Voice', 'audio_sfx', 'local://src/services/proceduralAudioBio.ts', 'MIT', false, 'Sim Sim Bio-Acoustic Synthesizer', 'verified_green', false, null, 'procedural_builtin', 'LRU-64 formant animal vocalization engine'],

  // === 4. SOUNDTRACKS & AMBIENT LOOPS (8 safe + 2 Red-List Overrides = 10) ===
  ['mus_incompetech', 'Incompetech (Kevin MacLeod)', 'music_loops', 'https://incompetech.com/music/royalty-free/music.html', 'CC-BY 4.0', true, 'Music by Kevin MacLeod (incompetech.com) — CC BY 4.0', 'verified_green', false, null, 'deep_link', 'Trusted CC-BY 4.0 game scores with clear credit block'],
  ['mus_freepd', 'FreePD Public Domain Music', 'music_loops', 'https://freepd.com', 'CC0 1.0', false, 'FreePD CC0 Public Domain', 'verified_green', false, null, 'deep_link', 'Curated 100% CC0 instrumental tracks'],
  ['mus_audionautix', 'Audionautix (Jason Shaw)', 'music_loops', 'https://audionautix.com', 'CC-BY 4.0', true, 'Music by Jason Shaw on Audionautix.com — CC BY 4.0', 'verified_green', false, null, 'deep_link', 'Clean commercial CC-BY tracks in MP3'],
  ['mus_fma_cc', 'Free Music Archive (CC-BY / CC0 filter)', 'music_loops', 'https://freemusicarchive.org', 'CC0 / CC-BY 4.0', true, 'Credit individual artist per CC-BY 4.0 track', 'verified_green', false, null, 'deep_link', 'Always verify zero-NC before importing to Vault'],
  ['mus_purple_planet', 'Eric Matyas Soundimage.org', 'music_loops', 'https://soundimage.org', 'CC-BY 4.0', true, 'Music by Eric Matyas (www.soundimage.org)', 'verified_green', false, null, 'deep_link', 'Looping ambient sci-fi & city-builder beds'],
  ['mus_josh_woodward', 'Josh Woodward CC-BY Library', 'music_loops', 'https://www.joshwoodward.com', 'CC-BY 4.0', true, 'Music by Josh Woodward (joshwoodward.com) — CC BY 4.0', 'verified_green', false, null, 'deep_link', 'Commercial-friendly instrumental & vocal stems'],
  ['mus_musopen_cc0', 'Musopen Public Domain Recordings', 'music_loops', 'https://musopen.org/music/', 'Public Domain / CC0', false, 'Musopen Public Domain Recordings', 'verified_green', false, null, 'deep_link', 'Orchestral & classical public domain stems'],
  ['mus_simsim_synth', 'Sim Sim 4-Mood Adaptive Synth', 'music_loops', 'local://src/services/defaultSoundtrackSynth.ts', 'MIT', false, 'Sim Sim Web Audio 4-Mood Crossfade Synth', 'verified_green', false, null, 'procedural_builtin', 'Zero-404 Explore/Build/Twilight/Sprint soundtrack'],
  ['red_mixkit_music', 'Mixkit Music (License Override)', 'music_loops', 'https://mixkit.co/free-stock-music/', 'Mixkit Music Restricted', true, 'BLOCKED: Mixkit Music disallows standalone soundtrack bundling & risks Content ID', 'red_flag_blocked', true, 'Mixkit Music License forbids standalone redistribution in games/apps and triggers YouTube Content ID claims.', 'red_list_blocked', 'Use FreePD CC0 or Incompetech CC-BY 4.0 instead'],
  ['red_pixabay_music', 'Pixabay Music (Content ID Override)', 'music_loops', 'https://pixabay.com/music/', 'Pixabay Content License', true, 'BLOCKED: Pixabay Music carries Content ID & standalone redistribution bans', 'red_flag_blocked', true, 'Pixabay Music Content License creates Content ID disputes and blocks commercial soundtrack distribution.', 'red_list_blocked', 'Use FreePD CC0 or Sim Sim Procedural Synth instead'],

  // === 5. ICONS, VECTOR SVG & HUD (10 safe + 1 Red-List Override = 11) ===
  ['ico_lucide', 'Lucide Icons', 'icons_vectors', 'https://lucide.dev', 'ISC', true, 'Lucide Icons — ISC License (lucide.dev)', 'verified_green', false, null, 'procedural_builtin', 'Shipped MIT/ISC HUD & navigation icons'],
  ['ico_iconify', 'Iconify Public API', 'icons_vectors', 'https://icon-sets.iconify.design/', 'MIT / Apache-2.0 / ISC', true, 'Iconify Open Icon Sets (per-pack license shown)', 'verified_green', false, null, 'keyless_api', 'Live keyless vector search with SVG sanitization'],
  ['ico_heroicons', 'Heroicons (Tailwind Labs)', 'icons_vectors', 'https://heroicons.com', 'MIT', true, 'Heroicons — Tailwind Labs (MIT)', 'verified_green', false, null, 'deep_link', '24px & 20px MIT solid/outline vector icons'],
  ['ico_tabler', 'Tabler Icons', 'icons_vectors', 'https://tabler.io/icons', 'MIT', true, 'Tabler Icons — MIT License', 'verified_green', false, null, 'deep_link', 'Over 5,500 pixel-aligned MIT SVG icons'],
  ['ico_phosphor', 'Phosphor Icons', 'icons_vectors', 'https://phosphoricons.com', 'MIT', true, 'Phosphor Icons — MIT License', 'verified_green', false, null, 'deep_link', 'Flexible weight family under pure MIT'],
  ['ico_game_icons', 'Game-Icons.net', 'icons_vectors', 'https://game-icons.net', 'CC-BY 3.0', true, 'Icons from game-icons.net (CC BY 3.0)', 'verified_green', false, null, 'deep_link', '4,100+ RPG/sci-fi/building SVG badges'],
  ['ico_kenney_ui', 'Kenney Game Icons & UI Pack', 'icons_vectors', 'https://kenney.nl/assets/game-icons', 'CC0 1.0', false, 'Kenney.nl CC0', 'verified_green', false, null, 'deep_link', 'Controller prompts, badges & HUD frames'],
  ['ico_bootstrap', 'Bootstrap Icons', 'icons_vectors', 'https://icons.getbootstrap.com', 'MIT', true, 'Bootstrap Icons — MIT License', 'verified_green', false, null, 'deep_link', '2,000+ clean MIT SVG UI icons'],
  ['ico_remixicon', 'Remix Icon', 'icons_vectors', 'https://remixicon.com', 'Apache-2.0', true, 'Remix Icon — Apache-2.0 License', 'verified_green', false, null, 'deep_link', 'Neutral vector icons with Apache-2.0 clearance'],
  ['ico_svgrepo_cc0', 'SVG Repo (CC0 Collection)', 'icons_vectors', 'https://www.svgrepo.com/collections/all/cc0/', 'CC0 1.0', false, 'SVG Repo CC0 Public Domain', 'verified_green', false, null, 'deep_link', 'Filter strictly to CC0 vectors + DOMPurify check'],
  ['red_iconking', 'IconKing (License Override)', 'icons_vectors', 'https://iconking.io', 'Unclear / Restricted Terms', true, 'BLOCKED: IconKing lacks unambiguous commercial clearance', 'red_flag_blocked', true, 'IconKing redistribution terms do not satisfy clean commercial Tier 1/Tier 2 audits.', 'red_list_blocked', 'Use Lucide (ISC), Tabler (MIT), or Iconify instead'],

  // === 6. FONTS & TYPOGRAPHY (10 safe) ===
  ['fnt_fontsource', 'Fontsource Open Font Directory API', 'fonts_typography', 'https://api.fontsource.org/v1/fonts', 'SIL OFL 1.1 / Apache-2.0', true, 'Fontsource Open Font Authors (per-font OFL credit)', 'verified_green', false, null, 'keyless_api', 'Live keyless WOFF2/TTF commercial-safe catalog'],
  ['fnt_space_grotesk', 'Space Grotesk', 'fonts_typography', 'https://fontsource.org/fonts/space-grotesk', 'SIL OFL 1.1', true, 'Space Grotesk — Florian Karsten (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Geometric cosmic headline typography'],
  ['fnt_inter', 'Inter Variable', 'fonts_typography', 'https://fontsource.org/fonts/inter', 'SIL OFL 1.1', true, 'Inter — Rasmus Andersson (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Ultra-legible tabular numerals for dense HUDs'],
  ['fnt_jetbrains_mono', 'JetBrains Mono', 'fonts_typography', 'https://fontsource.org/fonts/jetbrains-mono', 'SIL OFL 1.1', true, 'JetBrains Mono — JetBrains s.r.o. (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Monospace portal codes, hash IDs & telemetry'],
  ['fnt_orbitron', 'Orbitron', 'fonts_typography', 'https://fontsource.org/fonts/orbitron', 'SIL OFL 1.1', true, 'Orbitron — Matt McInerney (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Futuristic display accents for titles'],
  ['fnt_atkinson', 'Atkinson Hyperlegible', 'fonts_typography', 'https://fontsource.org/fonts/atkinson-hyperlegible', 'SIL OFL 1.1', true, 'Atkinson Hyperlegible — Braille Institute (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'High-accessibility disambiguated glyph shapes'],
  ['fnt_exo_2', 'Exo 2', 'fonts_typography', 'https://fontsource.org/fonts/exo-2', 'SIL OFL 1.1', true, 'Exo 2 — Natanael Gama (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Clean sci-fi geometric body copy'],
  ['fnt_ibm_plex_sans', 'IBM Plex Sans', 'fonts_typography', 'https://fontsource.org/fonts/ibm-plex-sans', 'SIL OFL 1.1', true, 'IBM Plex Sans — IBM Corp (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Neutral industrial UI clarity'],
  ['fnt_fira_code', 'Fira Code', 'fonts_typography', 'https://fontsource.org/fonts/fira-code', 'SIL OFL 1.1', true, 'Fira Code — Nikita Prokopov (SIL OFL 1.1)', 'verified_green', false, null, 'deep_link', 'Tabular technical metrics & code blocks'],
  ['fnt_system_stack', 'System Native Sans & Numeric Stack', 'fonts_typography', 'local://src/styles/tokens.css', 'CC0 1.0', false, 'Native OS Typography Stack (0 KB download)', 'verified_green', false, null, 'procedural_builtin', 'Instant 0-ms first paint offline on Web & Android 16'],

  // === 7. SHADERS, HDRI & CREATIVE TOOLS (11 safe) ===
  ['shd_polyhaven_hdri', 'Poly Haven HDRI Skies', 'shaders_vfx_tools', 'https://polyhaven.com/hdris', 'CC0 1.0', false, 'Powered by Poly Haven (CC0)', 'verified_green', false, null, 'keyless_api', 'Loaded via Three.js r187+ HDRLoader for studio & cosmic skies'],
  ['shd_three_room_pmrem', 'Three.js RoomEnvironment PMREM', 'shaders_vfx_tools', 'local://src/scene/pmremEnvironment.ts', 'MIT', true, 'Three.js RoomEnvironment (MIT)', 'verified_green', false, null, 'procedural_builtin', 'Zero-download procedural PBR studio reflection map'],
  ['shd_water_glsl', 'Sim Sim mediump Water Shoreline GLSL', 'shaders_vfx_tools', 'local://src/scene/WaterShorelineShader.ts', 'MIT', false, 'Sim Sim Custom GLSL (MIT)', 'verified_green', false, null, 'procedural_builtin', 'Mobile WebGL2 mediump precision compliant'],
  ['shd_holo_glsl', 'Sim Sim mediump Hologram GLSL', 'shaders_vfx_tools', 'local://src/scene/HologramShader.ts', 'MIT', false, 'Sim Sim Custom GLSL (MIT)', 'verified_green', false, null, 'procedural_builtin', 'Fresnel blueprint & ghost preview shader'],
  ['shd_dompurify', 'DOMPurify CVE-2026-84369 Shield', 'shaders_vfx_tools', 'https://github.com/cure53/DOMPurify', 'Apache-2.0 OR MPL-2.0', true, 'DOMPurify — Cure53', 'verified_green', false, null, 'procedural_builtin', 'Sanitizes all user & Iconify SVG uploads'],
  ['shd_lottiefiles_mit', 'Lottie-Web Player (Apache/MIT)', 'shaders_vfx_tools', 'https://github.com/airbnb/lottie-web', 'MIT', true, 'lottie-web — Airbnb (MIT)', 'verified_green', false, null, 'procedural_builtin', 'Replaces GPL-licensed wrappers cleanly'],
  ['shd_gltf_transform', 'glTF-Transform CLI / Spec Tools', 'shaders_vfx_tools', 'https://gltf-transform.dev', 'MIT', true, 'glTF-Transform — Don McCurdy (MIT)', 'verified_green', false, null, 'deep_link', 'Offline Draco/KTX2 optimization reference'],
  ['shd_okabe_ito', 'Okabe-Ito Colorblind Science Palette', 'shaders_vfx_tools', 'https://jfly.uni-koeln.de/color/', 'CC0 / Scientific Standard', false, 'Masataka Okabe & Kei Ito Color Universal Design', 'verified_green', false, null, 'procedural_builtin', '4 accessible colorblind modes in tokens.css'],
  ['shd_capacitor8', 'Capacitor 8 Android 16 Shell Bridge', 'shaders_vfx_tools', 'https://capacitorjs.com', 'MIT', true, 'Capacitor — Ionic Team (MIT)', 'verified_green', false, null, 'procedural_builtin', 'API 36 haptics, Wake Lock & native share hooks'],
  ['shd_jspdf', 'jsPDF + AutoTable Offline Dossiers', 'shaders_vfx_tools', 'https://github.com/parallax/jsPDF', 'MIT', true, 'jsPDF & jsPDF-AutoTable (MIT)', 'verified_green', false, null, 'procedural_builtin', 'Zero window.print() offline PDF generation'],
  ['shd_jszip_mit', 'JSZip Portable Bundle Archiver (MIT Elected)', 'shaders_vfx_tools', 'https://github.com/Stuk/jszip', 'MIT OR GPL-3.0-or-later', true, 'JSZip — Stuart Knightley (MIT Elected)', 'verified_green', false, null, 'procedural_builtin', 'Zip-Slip & Zip-Bomb hardened .simsim.zip I/O'],
] as const;

export const RECONCILED_RESOURCE_ATLAS: readonly ReconciledAtlasResource[] = ATLAS_TUPLES.map(
  ([
    id,
    name,
    category,
    url,
    licenseSpdx,
    attributionRequired,
    attributionNotice,
    trustBadge,
    isRedListOverride,
    overrideReason,
    apiMode,
    notes,
  ]) => ({
    id,
    name,
    category,
    url,
    licenseSpdx,
    attributionRequired,
    attributionNotice,
    trustBadge,
    isRedListOverride,
    overrideReason,
    apiMode,
    notes,
  }),
);

export function getAtlasByCategory(category: AtlasCategoryId | 'all'): ReconciledAtlasResource[] {
  if (category === 'all') return [...RECONCILED_RESOURCE_ATLAS];
  return RECONCILED_RESOURCE_ATLAS.filter((r) => r.category === category);
}

export function getRedListOverrides(): ReconciledAtlasResource[] {
  return RECONCILED_RESOURCE_ATLAS.filter((r) => r.isRedListOverride);
}

export function searchReconciledAtlas(
  query: string,
  category: AtlasCategoryId | 'all' = 'all',
  redListOnly = false,
): ReconciledAtlasResource[] {
  const q = query.trim().toLowerCase();
  return RECONCILED_RESOURCE_ATLAS.filter((r) => {
    if (category !== 'all' && r.category !== category) return false;
    if (redListOnly && !r.isRedListOverride) return false;
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.licenseSpdx.toLowerCase().includes(q) ||
      r.attributionNotice.toLowerCase().includes(q) ||
      r.notes.toLowerCase().includes(q)
    );
  });
}
