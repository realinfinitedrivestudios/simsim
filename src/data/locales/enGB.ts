/**
 * UK English (en-GB) Microcopy & Tooltip Overrides
 * Zero-dependency companion dictionary paired with /src/data/microcopy.ts.
 * Every {{var}} placeholder matches en-US 1:1; mandatory Poly Haven / Openverse
 * attribution notices remain strictly unaltered.
 */
export const EN_GB_COPY_OVERRIDES: Readonly<Record<string, string>> = {
  'hud.slotModules': 'Slot {{slot}} ({{modules}})',
  'hud.awayLabel': 'Away {{duration}}',

  'codex.favorites': 'Favourites',
  'codex.tabBlueprints': 'Blueprints',
  'codex.tabStamps': 'District stamps',

  'discovery.atlasSubtitle': 'Catalogue scanned worlds, wildlife calls, flora, minerals, and ancient wonders',
  'discovery.fieldNoteHeading': 'Field observation',

  'economy.happiness': 'Wellbeing',
  'economy.noBottlenecks': 'All modules running smoothly with zero supply shortfalls',

  'sprintCombat.recapVictory': 'Sprint victory',
  'sprintCombat.recapSafeNote': 'Your city, buildings, materials, Credits, and Ship Stars remain 100% preserved',

  'vault.zeroBaselineNote': '100% playable with 0 uploaded files (1.00× baseline)',
  'vault.emptyVault': 'Vault empty — full game stays 100% playable at 1.00× baseline',

  'sheets.settingsSubtitle': 'Tune audio, language, motion comfort, and interface controls',
  'sheets.colorblindLabel': 'Colourblind palette',
  'sheets.highContrastLabel': 'High-contrast borders',
  'sheets.highContrastHelp': 'Stronger outlines and clear labels in bright conditions',
  'sheets.textScaleLabel': 'Interface text size',
  'sheets.legalTitle': 'Credits & licence hub',
  'sheets.legalSubtitle': '2026 Asset BOM, 7-category atlas, 8-gate licence firewall, and transparent odds',
  'sheets.openLegal': 'Open Credits & licences',
  'sheets.languageLabel': 'Language & region',
  'sheets.languageHelp': 'Switch English spelling or test longer layout spacing',
  'sheets.languageEnGb': 'English (UK)',
  'sheets.conciseTipsLabel': 'Concise tooltips',
  'sheets.conciseTipsHelp': 'Keep hover hints brief and direct',
  'sheets.savesSubtitle': 'Stored offline on your device across three crash-safe slots',

  'legal.tabCredits': 'Credits & licences',
  'legal.tabFirewall': '8-gate firewall',
  'legal.searchAtlasPlaceholder': 'Search 74 libraries, SPDX licences, or notices…',
  'legal.zero404Sub': 'All 12 optional asset slots fall back cleanly to offline synthesis',
  'legal.copyAuditTitle': 'Clear language & ethics check',
  'legal.copyAuditPassBadge': 'Clear language · Zero dark patterns',
  'legal.copyAuditSubtitle': 'Automated 6-gate check for plain English, honest choices, tooltips, and credits',

  'qa.cycleColorblind': 'Cycle colourblind mode',
  'qa.subtitle': 'Run 116 live checks across colony systems, storage, and clear language',

  'music.autoMoodLabel': 'Auto-adaptive',

  'platform.webBadge': 'Web app',
  'platform.androidBadge': 'Android 16 app',
  'platform.billingNote': 'Offline core active · £0.00 / $0.00',

  'modals.offlineCappedNote': 'Offline collection caps honestly at {{hours}} hours',

  'notices.licensesSynced': 'Licence registry synchronised locally',
  'notices.craftMissingDone': 'Missing components synthesised',
  'notices.languageChanged': 'Language preference updated',
  'notices.copyAuditOk': 'Clear language check passed cleanly',
  'notices.jsonInvalid': 'Backup file could not be verified. Choose another export',
};

export const EN_GB_TIP_OVERRIDES: Readonly<Record<string, string>> = {
  hangarTab: 'Customise Starships, Corvette, Freighter fleet, and Exocraft',
  scanTab: 'Toggle bio-visor scanner to catalogue flora and fauna (V)',
  favoriteBlueprint: 'Pin or unpin this blueprint in favourites',
  playCall: 'Synthesise and replay this species formant call',
  shortcutsHelp: 'View or customise keyboard shortcuts (?)',
  colorblindMode: 'Apply Okabe-Ito colourblind palettes with distinct non-colour icons',
  legalTab: 'View open-source credits, resource atlas, firewall, and drop odds',
  syncLicenseDb: 'Sync runtime and Vault licence proofs into local registry',
  runFirewallProbe: 'Evaluate an asset or link across all 8 licence gates',
};
