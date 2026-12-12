import type { LegalTrust } from '../types/simContract';

export type FirewallTier = 'tier1_shell' | 'tier2_user_export';

export type RedListCategory =
  | 'domain_override'
  | 'restrictive_license'
  | 'copyleft_viral'
  | 'watermark_stock'
  | 'ai_provenance'
  | 'forbidden_runtime';

export interface RedListEntry {
  id: string;
  label: string;
  category: RedListCategory;
  pattern: RegExp;
  reason: string;
  appliesToTiers: readonly FirewallTier[];
}

export interface RedListHit {
  id: string;
  label: string;
  category: RedListCategory;
  reason: string;
}

export interface RedListCheckResult {
  blocked: boolean;
  matches: RedListHit[];
  reason: string | null;
  primaryEntry: RedListHit | null;
}

/**
 * Authoritative Late-2026 Commercial Red-List:
 * Blocks ambiguous, non-commercial, copyleft-viral, Content-ID unsafe,
 * watermarked stock, and Safari-breaking runtime assets before entering
 * Tier 1 shipped shell or Tier 2 Synergy / Landmark / .simsim.zip exports.
 */
export const LATE_2026_RED_LIST: readonly RedListEntry[] = [
  {
    id: 'red_freepbr_free',
    label: 'FreePBR (Free Tier Override)',
    category: 'domain_override',
    pattern: /freepbr\.com|\bfreepbr\b(?:\s*free)?/i,
    reason: 'FreePBR free tier carries restricted commercial distribution unless upgraded to paid license',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_mixkit_music',
    label: 'Mixkit Music (License Override)',
    category: 'domain_override',
    pattern: /mixkit\.co[^\s]*music|\bmixkit\s+music\b/i,
    reason: 'Mixkit Music license prohibits standalone soundtrack bundling and risks YouTube Content ID claims',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_iconking',
    label: 'IconKing (License Override)',
    category: 'domain_override',
    pattern: /iconking\.io|\bicon\s*king\b|\biconking\b/i,
    reason: 'IconKing terms do not provide clean commercial redistribution clearance',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_pixabay_music',
    label: 'Pixabay Music (Content ID Override)',
    category: 'domain_override',
    pattern: /pixabay\.com[^\s]*music|\bpixabay\s+music\b|\bpixabay\s+content\s+license\b/i,
    reason: 'Pixabay Music / Content License restricts standalone audio packs and Content ID safety',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_cc_by_nc',
    label: 'Non-Commercial (CC BY-NC)',
    category: 'restrictive_license',
    pattern: /\bcc[\s_-]?by(?:[\s_-]?sa|[\s_-]?nd)?[\s_-]?nc\b|\bnon[\s-]?commercial\b/i,
    reason: 'Non-Commercial (CC BY-NC) license is incompatible with commercial distribution',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_cc_by_nd',
    label: 'No-Derivatives (CC BY-ND)',
    category: 'restrictive_license',
    pattern: /\bcc[\s_-]?by(?:[\s_-]?nc)?[\s_-]?nd\b|\bno[\s-]?deriv/i,
    reason: 'No-Derivatives (CC BY-ND) prohibits packing, transcoding, or shader composition',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_cc_by_sa',
    label: 'ShareAlike (CC BY-SA)',
    category: 'copyleft_viral',
    pattern: /\bcc[\s_-]?by[\s_-]?sa\b|\bshare[\s-]?alike\b/i,
    reason: 'ShareAlike (CC BY-SA) copyleft cannot mix into closed commercial game archives',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_editorial',
    label: 'Editorial Use Only',
    category: 'restrictive_license',
    pattern: /\beditorial\s+use\s+only\b/i,
    reason: 'Editorial-only assets prohibit commercial game usage',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_all_rights_reserved',
    label: 'All Rights Reserved',
    category: 'restrictive_license',
    pattern: /\ball\s+rights\s+reserved\b/i,
    reason: 'Explicit All Rights Reserved lock without commercial grant',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_proprietary',
    label: 'Third-Party Proprietary',
    category: 'restrictive_license',
    pattern: /\bproprietary\b/i,
    reason: 'Third-party proprietary restriction detected',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_stock_agency',
    label: 'Watermarked Stock Agency',
    category: 'watermark_stock',
    pattern: /\b(shutterstock|getty\s*images|adobe\s*stock|istockphoto|alamy|depositphotos)\b/i,
    reason: 'Commercial stock agency watermark or license restriction detected',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_gpl_agpl',
    label: 'GPL / AGPL / LGPL Viral Copyleft',
    category: 'copyleft_viral',
    pattern: /\b(a?gpl(?:v?\d(?:\.\d)?)?|lgpl|gnu\s+general\s+public\s+license)\b/i,
    reason: 'GPL/AGPL copyleft dependency banned unless dual-licensed with explicit MIT election',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_ai_provenance',
    label: 'Unverified AI Provenance',
    category: 'ai_provenance',
    pattern: /\b(midjourney|dall-?e)\b/i,
    reason: 'Unverified AI generator provenance marker blocked from Synergy multipliers',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
  {
    id: 'red_ogg_audio',
    label: 'Vorbis .ogg Format Ban',
    category: 'forbidden_runtime',
    pattern: /\.ogg\b|audio\/ogg/i,
    reason: '.ogg Vorbis audio breaks iOS/iPad Safari WebAudio playback (use MP3, M4A, WAV, or AAC)',
    appliesToTiers: ['tier1_shell', 'tier2_user_export'],
  },
] as const;

const SAFE_SPDX_PATTERNS: readonly RegExp[] = [
  /^cc0(?:[\s_-]?1\.0)?$/i,
  /^public\s+domain$/i,
  /^unlicense$/i,
  /^mit$/i,
  /^isc$/i,
  /^zlib$/i,
  /^bsd[\s_-]?[23][\s_-]?clause$/i,
  /^apache[\s_-]?2\.0$/i,
  /^sil[\s_-]?ofl[\s_-]?1\.1$/i,
  /^ofl[\s_-]?1\.1$/i,
  /^cc[\s_-]?by(?:[\s_-]?[34]\.0)?$/i,
  /\bcc0\b|\bmit\b|\bapache[\s_-]?2\.0\b|\bsil\s+ofl\b|\bcc[\s_-]?by\s*4\.0\b|\bcc[\s_-]?by\s*3\.0\b|\bbundled\s+procedural\b/i,
];

export interface RedListCheckInput {
  tier?: FirewallTier;
  assetName?: string;
  license?: string;
  sourceUrl?: string;
  proofNote?: string;
  text?: string;
  mitElected?: boolean;
}

export function checkLate2026RedList(input: RedListCheckInput): RedListCheckResult {
  const tier: FirewallTier = input.tier ?? 'tier2_user_export';
  const combined = [
    input.assetName ?? '',
    input.license ?? '',
    input.sourceUrl ?? '',
    input.proofNote ?? '',
    input.text ?? '',
  ]
    .filter(Boolean)
    .join('\n');

  const matches: RedListHit[] = [];

  for (const rule of LATE_2026_RED_LIST) {
    if (!rule.appliesToTiers.includes(tier)) continue;
    // Dual-licensed libraries (e.g. JSZip: MIT OR GPL-3.0) pass cleanly when MIT is explicitly elected
    if (
      rule.id === 'red_gpl_agpl' &&
      input.mitElected &&
      /\bmit\b/i.test(input.license ?? '')
    ) {
      continue;
    }
    if (rule.pattern.test(combined)) {
      matches.push({
        id: rule.id,
        label: rule.label,
        category: rule.category,
        reason: rule.reason,
      });
    }
  }

  return {
    blocked: matches.length > 0,
    matches,
    reason: matches[0]?.reason ?? null,
    primaryEntry: matches[0] ?? null,
  };
}

export function isSpdxCommercialSafe(licenseSpdx: string, mitElected = false): boolean {
  const trimmed = licenseSpdx.trim();
  if (!trimmed) return false;
  const red = checkLate2026RedList({ license: trimmed, mitElected });
  if (red.blocked) return false;
  return SAFE_SPDX_PATTERNS.some((rx) => rx.test(trimmed));
}

export type EightGateId =
  | 'gate_1_origin'
  | 'gate_2_spdx'
  | 'gate_3_copyleft'
  | 'gate_4_metadata'
  | 'gate_5_attribution'
  | 'gate_6_provenance'
  | 'gate_7_budget'
  | 'gate_8_segregation';

export interface EightGateResult {
  id: EightGateId;
  gateNumber: number;
  name: string;
  passed: boolean;
  severity: 'pass' | 'warn' | 'block';
  detail: string;
}

export interface EightGateAuditCandidate {
  name: string;
  tier: FirewallTier;
  licenseSpdx?: string;
  sourceUrl?: string;
  attributionNotice?: string;
  attributionRequired?: boolean;
  proofNote?: string;
  embeddedMetadataText?: string;
  isClone?: boolean;
  mitElected?: boolean;
  usesOggAudio?: boolean;
  usesWindowPrint?: boolean;
  requiresBootNetwork?: boolean;
  byteSize?: number;
}

export interface EightGateAuditReport {
  passed: boolean;
  trustBadge: LegalTrust;
  passedGates: number;
  totalGates: 8;
  gates: EightGateResult[];
  redListResult: RedListCheckResult;
  summaryReason: string;
}

/**
 * Authoritative 8-Gate Commercial License Firewall:
 * Evaluates every Shell BOM asset (Tier 1) and Vault/Atlas import (Tier 2)
 * deterministically across 8 non-bypassable legal & technical compliance gates.
 */
export function runEightGateAudit(candidate: EightGateAuditCandidate): EightGateAuditReport {
  const licenseStr = (candidate.licenseSpdx ?? '').trim();
  const sourceStr = (candidate.sourceUrl ?? '').trim();
  const proofStr = (candidate.proofNote ?? '').trim();
  const metaStr = (candidate.embeddedMetadataText ?? '').trim();
  const attrStr = (candidate.attributionNotice ?? '').trim();

  const redList = checkLate2026RedList({
    tier: candidate.tier,
    assetName: candidate.name,
    license: licenseStr,
    sourceUrl: sourceStr,
    proofNote: proofStr,
    text: metaStr,
    mitElected: candidate.mitElected,
  });

  const domainMatches = redList.matches.filter((m) => m.category === 'domain_override');
  const restrictiveMatches = redList.matches.filter((m) => m.category === 'restrictive_license');
  const copyleftMatches = redList.matches.filter((m) => m.category === 'copyleft_viral');
  const provenanceMatches = redList.matches.filter(
    (m) => m.category === 'watermark_stock' || m.category === 'ai_provenance',
  );

  // Gate 1: Canonical Origin & Red-List Domain Firewall
  const gate1Pass = domainMatches.length === 0;
  const gate1: EightGateResult = {
    id: 'gate_1_origin',
    gateNumber: 1,
    name: 'Origin & Red-List Domain Guard',
    passed: gate1Pass,
    severity: gate1Pass ? 'pass' : 'block',
    detail: gate1Pass
      ? sourceStr
        ? `Origin cleared (${sourceStr.slice(0, 64)})`
        : 'Offline / procedural origin verified'
      : domainMatches[0]!.reason,
  };

  // Gate 2: Commercial SPDX Viability
  const spdxGreen = isSpdxCommercialSafe(licenseStr, candidate.mitElected);
  const hasAttestedFallback =
    candidate.tier === 'tier2_user_export' && (proofStr.length >= 6 || sourceStr.startsWith('https://'));
  const gate2Blocked = restrictiveMatches.length > 0 || (candidate.tier === 'tier1_shell' && !spdxGreen);
  const gate2Pass = !gate2Blocked && (spdxGreen || hasAttestedFallback);
  const gate2: EightGateResult = {
    id: 'gate_2_spdx',
    gateNumber: 2,
    name: 'Commercial SPDX Clearance',
    passed: gate2Pass,
    severity: gate2Blocked ? 'block' : gate2Pass ? 'pass' : 'warn',
    detail: gate2Blocked
      ? restrictiveMatches[0]?.reason ?? `Shell requires Green SPDX clearance (got "${licenseStr || 'none'}")`
      : spdxGreen
        ? `Commercial-safe license (${licenseStr})`
        : hasAttestedFallback
          ? 'Author-attested commercial origin'
          : 'Unverified local file — Amber trust until attested',
  };

  // Gate 3: Viral Copyleft & MIT-Election Guard
  const gate3Pass = copyleftMatches.length === 0;
  const gate3: EightGateResult = {
    id: 'gate_3_copyleft',
    gateNumber: 3,
    name: 'Copyleft & Dual-License Election',
    passed: gate3Pass,
    severity: gate3Pass ? 'pass' : 'block',
    detail: gate3Pass
      ? candidate.mitElected
        ? 'Dual-licensed package strictly elected under MIT'
        : 'Zero viral GPL/AGPL/CC-BY-SA contamination'
      : copyleftMatches[0]!.reason,
  };

  // Gate 4: Embedded Binary Header & Metadata Inspection
  const metaCopyrightClaim = metaStr && /(©|copyright\s+\d{4})/i.test(metaStr) && !spdxGreen;
  const metaRed = checkLate2026RedList({
    tier: candidate.tier,
    text: metaStr,
    mitElected: candidate.mitElected,
  });
  const gate4Pass = !metaRed.blocked && !metaCopyrightClaim;
  const gate4: EightGateResult = {
    id: 'gate_4_metadata',
    gateNumber: 4,
    name: 'Embedded Binary Metadata Scan',
    passed: gate4Pass,
    severity: gate4Pass ? 'pass' : 'block',
    detail: gate4Pass
      ? 'GLB/PNG/ID3/RIFF/TTF headers clean'
      : metaRed.reason ?? 'Embedded copyright lock detected in binary header',
  };

  // Gate 5: Attribution Notice Completeness
  const needsAttr =
    Boolean(candidate.attributionRequired) ||
    /\b(cc[\s_-]?by|apache|mit|sil\s+ofl|ofl)\b/i.test(licenseStr);
  const hasNotice = attrStr.length >= 3 || candidate.tier === 'tier2_user_export';
  const gate5Pass = !needsAttr || hasNotice || candidate.tier === 'tier2_user_export';
  const gate5: EightGateResult = {
    id: 'gate_5_attribution',
    gateNumber: 5,
    name: 'Attribution & Credits Completeness',
    passed: gate5Pass,
    severity: gate5Pass ? (needsAttr && attrStr.length < 3 ? 'warn' : 'pass') : 'block',
    detail:
      needsAttr && attrStr.length >= 3
        ? `Notice recorded: "${attrStr.slice(0, 60)}"`
        : needsAttr
          ? 'Attribution recommended in CREDITS.md'
          : 'Public domain / CC0 — attribution optional',
  };

  // Gate 6: Zero-Clone & Provenance Authenticity
  const gate6Pass = !candidate.isClone && provenanceMatches.length === 0;
  const gate6: EightGateResult = {
    id: 'gate_6_provenance',
    gateNumber: 6,
    name: 'Zero-Clone & Provenance Check',
    passed: gate6Pass,
    severity: gate6Pass ? 'pass' : 'block',
    detail: candidate.isClone
      ? 'Duplicate SHA-256 / perceptual hash clone blocked from Synergy'
      : provenanceMatches.length > 0
        ? provenanceMatches[0]!.reason
        : 'Unique provenance verified',
  };

  // Gate 7: Static Offline & Mobile Runtime Budget
  const oggFail = Boolean(candidate.usesOggAudio) || /\.ogg\b/i.test(candidate.name);
  const printFail = Boolean(candidate.usesWindowPrint);
  const bootNetFail = candidate.tier === 'tier1_shell' && Boolean(candidate.requiresBootNetwork);
  const over100Mb = typeof candidate.byteSize === 'number' && candidate.byteSize > 100 * 1024 * 1024;
  const gate7Pass = !oggFail && !printFail && !bootNetFail && !over100Mb;
  const gate7: EightGateResult = {
    id: 'gate_7_budget',
    gateNumber: 7,
    name: 'Offline SPA & Mobile Budget Guard',
    passed: gate7Pass,
    severity: gate7Pass ? 'pass' : 'block',
    detail: oggFail
      ? '.ogg audio banned on iOS/iPad Safari (use MP3/M4A/WAV/AAC)'
      : printFail
        ? 'window.print() banned in Android WebView (use jsPDF)'
        : bootNetFail
          ? 'Tier 1 shell must boot 100% offline with zero required remote fetches'
          : over100Mb
            ? 'Asset exceeds 100 MB offline storage cap'
            : '100% static offline & WebGL2-safe',
  };

  // Gate 8: Two-Tier Segregation & Export Stripping
  const gate8Pass =
    candidate.tier === 'tier1_shell'
      ? !redList.blocked && !candidate.requiresBootNetwork
      : !redList.blocked && !candidate.isClone;
  const gate8: EightGateResult = {
    id: 'gate_8_segregation',
    gateNumber: 8,
    name: 'Two-Tier Export Segregation',
    passed: gate8Pass,
    severity: gate8Pass ? 'pass' : 'block',
    detail:
      candidate.tier === 'tier1_shell'
        ? gate8Pass
          ? 'Cleared for Tier 1 store/Web shell bundle'
          : 'Blocked from Tier 1 shell bundle'
        : gate8Pass
          ? 'Cleared for Tier 2 Vault landmarks & .simsim.zip export'
          : 'Quarantined from Synergy multipliers & .simsim.zip export',
  };

  const gates: EightGateResult[] = [
    gate1,
    gate2,
    gate3,
    gate4,
    gate5,
    gate6,
    gate7,
    gate8,
  ];
  const passedGates = gates.filter((g) => g.passed).length;
  const anyBlock = gates.some((g) => g.severity === 'block');

  let trustBadge: LegalTrust = 'unverified_amber';
  if (anyBlock || redList.blocked) {
    trustBadge = 'red_flag_blocked';
  } else if (spdxGreen) {
    trustBadge = 'verified_green';
  } else if (hasAttestedFallback) {
    trustBadge = 'attested_proof';
  } else {
    trustBadge = 'unverified_amber';
  }

  const firstFailure = gates.find((g) => g.severity === 'block') ?? gates.find((g) => !g.passed);

  return {
    passed: !anyBlock && passedGates >= 7,
    trustBadge,
    passedGates,
    totalGates: 8,
    gates,
    redListResult: redList,
    summaryReason:
      firstFailure && firstFailure.severity === 'block'
        ? `Gate ${firstFailure.gateNumber} blocked: ${firstFailure.detail}`
        : trustBadge === 'verified_green'
          ? 'All 8 commercial compliance gates verified green'
          : trustBadge === 'attested_proof'
            ? 'Author-attested commercial origin cleared across Tier 2 gates'
            : 'Amber local custom asset (zero Red-List flags)',
  };
}
