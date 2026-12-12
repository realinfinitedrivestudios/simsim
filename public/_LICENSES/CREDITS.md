# Sim Sim — Open-Source Credits, Asset BOM & Commercial Compliance

- **Compliance Schema:** 2026.12
- **Generated:** 2026-12-12
- **Architecture:** 100% Static Offline Client SPA (Web & Android 16 / Capacitor 8)
- **Shell Policy:** Zero GPL/AGPL runtime dependencies · Zero .ogg audio · Zero window.print()

## 1. Shipped Runtime & Build Dependencies (Tier 1 Commercial Shell BOM)

| Package | Version | License | Attribution Notice |
| --- | --- | --- | --- |
| `react` | ^19.0.1 | MIT | React — Copyright (c) Meta Platforms, Inc. and affiliates (MIT) |
| `react-dom` | ^19.0.1 | MIT | React DOM — Copyright (c) Meta Platforms, Inc. and affiliates (MIT) |
| `vite` | ^8.3.0 | MIT | Vite — Copyright (c) VoidZero Inc. & Vite Contributors (MIT) |
| `typescript` | ^7.0.2 | Apache-2.0 | TypeScript — Copyright (c) Microsoft Corporation (Apache-2.0) |
| `tailwindcss` | ^4.3.3 | MIT | Tailwind CSS — Copyright (c) Tailwind Labs, Inc. (MIT) |
| `@tailwindcss/vite` | ^4.3.3 | MIT | @tailwindcss/vite — Tailwind Labs, Inc. (MIT) |
| `three` | ^0.187.0 | MIT | Three.js — Copyright (c) 2010-2026 three.js authors (MIT) |
| `@react-three/fiber` | ^9.8.2 | MIT | @react-three/fiber — Poimandres Contributors (MIT) |
| `@react-three/drei` | ^10.7.9 | MIT | @react-three/drei — Poimandres Contributors (MIT) |
| `zustand` | ^5.1.0 | MIT | Zustand — Paul Henschel & Poimandres Contributors (MIT) |
| `zod` | ^4.6.7 | MIT | Zod — Colin McDonnell (MIT) |
| `break_eternity.js` | ^2.2.2 | MIT | break_eternity.js — Patashu (MIT) |
| `dexie` | ^4.4.7 | Apache-2.0 | Dexie.js — David Fahlander (Apache-2.0) |
| `@use-gesture/react` | ^10.3.1 | MIT | @use-gesture/react — Poimandres Contributors (MIT) |
| `motion` | ^12.23.24 | MIT | Motion — Framer B.V. (MIT) |
| `lucide-react` | ^0.546.0 | ISC | Lucide Icons — Lucide Contributors (ISC / MIT subset) |
| `dompurify` | ^3.5.1 | Apache-2.0 OR MPL-2.0 | DOMPurify — Cure53 (Apache-2.0 / MPL-2.0) |
| `jspdf` | ^4.2.1 | MIT | jsPDF — James Hall & Contributors (MIT) |
| `jspdf-autotable` | ^5.0.9 | MIT | jsPDF-AutoTable — Simon Bengtsson (MIT) |
| `jszip` | ^3.10.2 | MIT OR GPL-3.0-or-later *(MIT Elected)* | JSZip — Stuart Knightley (MIT License Elected) |
| `lottie-web` | ^5.13.0 | MIT | lottie-web — Airbnb & Bodymovin Contributors (MIT) |

## 2. Procedural Core Engines & Zero-404 Shell Asset Slots

All 12 optional external media slots default to `procedural_active` so the shell boots 100% offline with zero missing-file 404 responses.

| Slot | Virtual Path | Status | Active Procedural Fallback |
| --- | --- | --- | --- |
| Explore Horizon Soundtrack Slot | `/audio/explore_horizon.mp3` | `procedural_active` | `src/services/defaultSoundtrackSynth.ts` |
| Colony Workshop Soundtrack Slot | `/audio/build_workshop.mp3` | `procedural_active` | `src/services/defaultSoundtrackSynth.ts` |
| Twilight Drift Soundtrack Slot | `/audio/twilight_drift.mp3` | `procedural_active` | `src/services/defaultSoundtrackSynth.ts` |
| Launch Sprint Soundtrack Slot | `/audio/sprint_overdrive.mp3` | `procedural_active` | `src/services/defaultSoundtrackSynth.ts` |
| Quiet UI Foley Bank Slot | `/audio/ui_foley_bank.mp3` | `procedural_active` | `src/services/uiFoleyBus.ts` |
| Alien Creature Formant Bank Slot | `/audio/creature_formants.mp3` | `procedural_active` | `src/services/proceduralAudioBio.ts` |
| Orbital Studio Environment HDR Slot | `/env/room_pmrem.hdr` | `procedural_active` | `src/scene/pmremEnvironment.ts` |
| Planetary Strata PBR Texture Slot | `/textures/planetary_strata_512.png` | `procedural_active` | `src/scene/proceduralTextures.ts` |
| Shoreline Water Foam Shader Slot | `/textures/water_ripple_512.png` | `procedural_active` | `src/scene/WaterShorelineShader.ts` |
| Hologram Ghost Shader Slot | `/textures/hologram_grid.png` | `procedural_active` | `src/scene/HologramShader.ts` |
| HUD Telemetry Font Slot | `/fonts/system_ui_stack.woff2` | `procedural_active` | `src/styles/tokens.css` |
| Colony Crest Emblem Slot | `/icons/simsim_crest.svg` | `procedural_active` | `src/components/HudOverlay.tsx` |

## 3. Reconciled 7-Category Resource Atlas (Commercial-Cleared Providers)

### Textures & PBR Materials (10 Cleared)
- **Poly Haven Textures API** (`CC0 1.0`) — Powered by Poly Haven (CC0 optional credit) (https://polyhaven.com/textures)
- **ambientCG PBR Library** (`CC0 1.0`) — ambientCG Public Domain CC0 (https://ambientcg.com)
- **cgbookcase Free PBR** (`CC0 1.0`) — cgbookcase CC0 Public Domain (https://www.cgbookcase.com)
- **3DTextures.me** (`CC0 1.0`) — 3DTextures.me by Joao Paulo (CC0) (https://3dtextures.me)
- **ShareTextures Archive** (`CC0 1.0`) — ShareTextures CC0 (https://www.sharetextures.com)
- **Kenney Prototype Textures** (`CC0 1.0`) — Kenney.nl CC0 (https://kenney.nl/assets/prototype-textures)
- **Screaming Brain Studios Seamless** (`CC0 1.0`) — Screaming Brain Studios CC0 (https://screamingbrainstudios.itch.io)
- **OpenGameArt CC0 Texture Filter** (`CC0 1.0`) — OpenGameArt CC0 Filter (https://opengameart.org/art-search-advanced?keys=&field_art_licenses_tid%5B%5D=4)
- **Openverse Commercial Images API** (`CC0 / CC-BY 4.0`) — Powered by Openverse (per-result creator credit) (https://api.openverse.org/v1/images/)
- **Sim Sim 512px Procedural Canvas PBR** (`CC0 1.0`) — Sim Sim Procedural Texture Synthesizer (local://src/scene/proceduralTextures.ts)
### 3D Meshes & Environments (10 Cleared)
- **Poly Haven 3D Models API** (`CC0 1.0`) — Powered by Poly Haven (CC0) (https://polyhaven.com/models)
- **Kenney Space & Colony Kits** (`CC0 1.0`) — Kenney.nl CC0 (https://kenney.nl/assets/space-kit)
- **Quaternius Universal Low-Poly** (`CC0 1.0`) — Quaternius CC0 Public Domain (https://quaternius.com)
- **KayKit Game Assets (CC0 Pack)** (`CC0 1.0`) — Kay Lousberg CC0 (https://kaylousberg.com/game-assets)
- **Icosa Gallery Public API** (`CC-BY 4.0`) — Credit original Icosa creator per asset (https://icosa.gallery)
- **Sketchfab Downloadable CC Filter** (`CC-BY 4.0 / CC0`) — Sketchfab Artist Credit (CC0/CC-BY only) (https://sketchfab.com/3d-models?features=downloadable&licenses=7c23a1ba438d4306920229812e25f11f)
- **Pmndrs Market R3F Library** (`CC0 1.0`) — Pmndrs Market CC0 (https://market.pmnd.rs)
- **NASA 3D Resources Archive** (`Public Domain`) — NASA Public Domain (No endorsement implied) (https://nasa3d.arc.nasa.gov/models)
- **Smithsonian Open Access 3D** (`CC0 1.0`) — Smithsonian Open Access CC0 (https://3d.si.edu)
- **Sim Sim 72-Part Kitbash Geometry** (`MIT`) — Sim Sim Procedural Kitbash Engine (local://src/scene/kitbashGeometryLib.ts)
### Sound Effects & Foley (10 Cleared)
- **Kenney Digital & Sci-Fi Audio** (`CC0 1.0`) — Kenney.nl CC0 (https://kenney.nl/assets?q=audio)
- **Freesound CC0 Filtered Archive** (`CC0 1.0`) — Freesound CC0 Contributors (https://freesound.org/search/?f=license:%22Creative+Commons+0%22)
- **Sonniss GDC GameAudioGDC Bundles** (`Royalty-Free Commercial`) — Sonniss GameAudioGDC Perpetual Commercial Grant (https://sonniss.com/gameaudiogdc)
- **BBC / Public Domain Nature Archive (CC0 subset)** (`CC0 1.0 / Public Domain`) — Internet Archive Public Domain Audio (https://archive.org/details/opensource_audio)
- **99Sounds Free SFX Packs** (`Royalty-Free Commercial`) — Credit 99Sounds / Pack Author (https://99sounds.org/free-sound-effects/)
- **jsfxr Retro Sound Synthesizer** (`MIT`) — jsfxr (MIT License) (https://sfxr.me)
- **Openverse Audio CC0/BY Search** (`CC0 / CC-BY 4.0`) — Powered by Openverse Audio (creator credit) (https://openverse.org/search/audio)
- **Shapeforms Free Sound Effects** (`CC0 / Commercial Safe`) — Shapeforms Audio (Commercial Cleared) (https://shapeforms.itch.io/shapeforms-audio-free-sfx)
- **Sim Sim 25-Cue Quiet UI Foley Engine** (`MIT`) — Sim Sim Web Audio Foley Synthesizer (local://src/services/uiFoleyBus.ts)
- **Sim Sim Allometric Formant Bio-Voice** (`MIT`) — Sim Sim Bio-Acoustic Synthesizer (local://src/services/proceduralAudioBio.ts)
### Soundtracks & Ambient Loops (8 Cleared)
- **Incompetech (Kevin MacLeod)** (`CC-BY 4.0`) — Music by Kevin MacLeod (incompetech.com) — CC BY 4.0 (https://incompetech.com/music/royalty-free/music.html)
- **FreePD Public Domain Music** (`CC0 1.0`) — FreePD CC0 Public Domain (https://freepd.com)
- **Audionautix (Jason Shaw)** (`CC-BY 4.0`) — Music by Jason Shaw on Audionautix.com — CC BY 4.0 (https://audionautix.com)
- **Free Music Archive (CC-BY / CC0 filter)** (`CC0 / CC-BY 4.0`) — Credit individual artist per CC-BY 4.0 track (https://freemusicarchive.org)
- **Eric Matyas Soundimage.org** (`CC-BY 4.0`) — Music by Eric Matyas (www.soundimage.org) (https://soundimage.org)
- **Josh Woodward CC-BY Library** (`CC-BY 4.0`) — Music by Josh Woodward (joshwoodward.com) — CC BY 4.0 (https://www.joshwoodward.com)
- **Musopen Public Domain Recordings** (`Public Domain / CC0`) — Musopen Public Domain Recordings (https://musopen.org/music/)
- **Sim Sim 4-Mood Adaptive Synth** (`MIT`) — Sim Sim Web Audio 4-Mood Crossfade Synth (local://src/services/defaultSoundtrackSynth.ts)
### Icons, Vector SVG & HUD (10 Cleared)
- **Lucide Icons** (`ISC`) — Lucide Icons — ISC License (lucide.dev) (https://lucide.dev)
- **Iconify Public API** (`MIT / Apache-2.0 / ISC`) — Iconify Open Icon Sets (per-pack license shown) (https://icon-sets.iconify.design/)
- **Heroicons (Tailwind Labs)** (`MIT`) — Heroicons — Tailwind Labs (MIT) (https://heroicons.com)
- **Tabler Icons** (`MIT`) — Tabler Icons — MIT License (https://tabler.io/icons)
- **Phosphor Icons** (`MIT`) — Phosphor Icons — MIT License (https://phosphoricons.com)
- **Game-Icons.net** (`CC-BY 3.0`) — Icons from game-icons.net (CC BY 3.0) (https://game-icons.net)
- **Kenney Game Icons & UI Pack** (`CC0 1.0`) — Kenney.nl CC0 (https://kenney.nl/assets/game-icons)
- **Bootstrap Icons** (`MIT`) — Bootstrap Icons — MIT License (https://icons.getbootstrap.com)
- **Remix Icon** (`Apache-2.0`) — Remix Icon — Apache-2.0 License (https://remixicon.com)
- **SVG Repo (CC0 Collection)** (`CC0 1.0`) — SVG Repo CC0 Public Domain (https://www.svgrepo.com/collections/all/cc0/)
### Fonts & Typography (10 Cleared)
- **Fontsource Open Font Directory API** (`SIL OFL 1.1 / Apache-2.0`) — Fontsource Open Font Authors (per-font OFL credit) (https://api.fontsource.org/v1/fonts)
- **Space Grotesk** (`SIL OFL 1.1`) — Space Grotesk — Florian Karsten (SIL OFL 1.1) (https://fontsource.org/fonts/space-grotesk)
- **Inter Variable** (`SIL OFL 1.1`) — Inter — Rasmus Andersson (SIL OFL 1.1) (https://fontsource.org/fonts/inter)
- **JetBrains Mono** (`SIL OFL 1.1`) — JetBrains Mono — JetBrains s.r.o. (SIL OFL 1.1) (https://fontsource.org/fonts/jetbrains-mono)
- **Orbitron** (`SIL OFL 1.1`) — Orbitron — Matt McInerney (SIL OFL 1.1) (https://fontsource.org/fonts/orbitron)
- **Atkinson Hyperlegible** (`SIL OFL 1.1`) — Atkinson Hyperlegible — Braille Institute (SIL OFL 1.1) (https://fontsource.org/fonts/atkinson-hyperlegible)
- **Exo 2** (`SIL OFL 1.1`) — Exo 2 — Natanael Gama (SIL OFL 1.1) (https://fontsource.org/fonts/exo-2)
- **IBM Plex Sans** (`SIL OFL 1.1`) — IBM Plex Sans — IBM Corp (SIL OFL 1.1) (https://fontsource.org/fonts/ibm-plex-sans)
- **Fira Code** (`SIL OFL 1.1`) — Fira Code — Nikita Prokopov (SIL OFL 1.1) (https://fontsource.org/fonts/fira-code)
- **System Native Sans & Numeric Stack** (`CC0 1.0`) — Native OS Typography Stack (0 KB download) (local://src/styles/tokens.css)
### Shaders, HDRI & Creative Tools (11 Cleared)
- **Poly Haven HDRI Skies** (`CC0 1.0`) — Powered by Poly Haven (CC0) (https://polyhaven.com/hdris)
- **Three.js RoomEnvironment PMREM** (`MIT`) — Three.js RoomEnvironment (MIT) (local://src/scene/pmremEnvironment.ts)
- **Sim Sim mediump Water Shoreline GLSL** (`MIT`) — Sim Sim Custom GLSL (MIT) (local://src/scene/WaterShorelineShader.ts)
- **Sim Sim mediump Hologram GLSL** (`MIT`) — Sim Sim Custom GLSL (MIT) (local://src/scene/HologramShader.ts)
- **DOMPurify CVE-2026-84369 Shield** (`Apache-2.0 OR MPL-2.0`) — DOMPurify — Cure53 (https://github.com/cure53/DOMPurify)
- **Lottie-Web Player (Apache/MIT)** (`MIT`) — lottie-web — Airbnb (MIT) (https://github.com/airbnb/lottie-web)
- **glTF-Transform CLI / Spec Tools** (`MIT`) — glTF-Transform — Don McCurdy (MIT) (https://gltf-transform.dev)
- **Okabe-Ito Colorblind Science Palette** (`CC0 / Scientific Standard`) — Masataka Okabe & Kei Ito Color Universal Design (https://jfly.uni-koeln.de/color/)
- **Capacitor 8 Android 16 Shell Bridge** (`MIT`) — Capacitor — Ionic Team (MIT) (https://capacitorjs.com)
- **jsPDF + AutoTable Offline Dossiers** (`MIT`) — jsPDF & jsPDF-AutoTable (MIT) (https://github.com/parallax/jsPDF)
- **JSZip Portable Bundle Archiver (MIT Elected)** (`MIT OR GPL-3.0-or-later`) — JSZip — Stuart Knightley (MIT Elected) (https://github.com/Stuk/jszip)

## 4. Late-2026 Commercial Red-List Overrides (Blocked)

The 8-Gate License Firewall blocks restricted, non-commercial, copyleft, or Content-ID conflicting sources from entering Tier 1 bundles or Tier 2 Vault exports:

- **FreePBR (Free Tier Override)** (`https://freepbr.com`) — FreePBR free tier carries commercial license restrictions unless upgraded; blocked by Late-2026 Red-List.
- **Mixkit Music (License Override)** (`https://mixkit.co/free-stock-music/`) — Mixkit Music License forbids standalone redistribution in games/apps and triggers YouTube Content ID claims.
- **Pixabay Music (Content ID Override)** (`https://pixabay.com/music/`) — Pixabay Music Content License creates Content ID disputes and blocks commercial soundtrack distribution.
- **IconKing (License Override)** (`https://iconking.io`) — IconKing redistribution terms do not satisfy clean commercial Tier 1/Tier 2 audits.

## 5. Creator Vault Tier 2 Attributions

- *No local Creator Vault assets attached (100% playable baseline 1.00x).*
