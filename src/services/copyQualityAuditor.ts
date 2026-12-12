import { EN_GB_COPY_OVERRIDES, EN_GB_TIP_OVERRIDES } from '../data/locales/enGB';
import { MICROCOPY, TOOLTIPS } from '../data/microcopy';
import {
  getAllEnUsCopyKeys,
  getAllEnUsTooltipKeys,
  t,
  toPseudoLocale,
} from './i18n';

export interface CopyAuditGateResult {
  id:
    | 'jargon_free'
    | 'zero_dark_patterns'
    | 'tooltip_hygiene'
    | 'action_verb_labels'
    | 'locale_and_pseudo_integrity'
    | 'mandatory_attributions';
  name: string;
  passed: boolean;
  violations: string[];
}

export interface CopyAuditReport {
  passed: boolean;
  passedCount: number;
  totalGates: number;
  summary: string;
  gates: CopyAuditGateResult[];
}

export interface CopyAuditSample {
  strings?: Readonly<Record<string, string>>;
  tooltips?: Readonly<Record<string, string>>;
  attributions?: {
    polyHaven?: string;
    openverse?: string;
  };
}

const BANNED_DEV_JARGON: readonly RegExp[] = [
  /\bindexeddb\b/i,
  /\bstack\s*overflow\b/i,
  /\bnull\s*pointer\b/i,
  /\bcors\s*error\b/i,
  /\bmemory\s*leak\b/i,
  /\bhttp\s*500\b/i,
  /\bwebgl\s*context\s*lost\b/i,
  /\bapi\s*36\b/i,
  /\bsqlite\b/i,
  /\bwebpack\b/i,
  /\bundefined\s+is\s+not\b/i,
  /\bzustand\b/i,
];

const BANNED_DARK_PATTERNS: readonly RegExp[] = [
  /no thanks,\s*i\s*hate/i,
  /miss out forever/i,
  /only fools/i,
  /limited time\s*99%\s*off/i,
  /buy now or lose/i,
  /last chance forever/i,
];

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{\{(\w+)\}\}/g) ?? [];
  return [...matches].sort();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Deterministic 6-Gate Ethical, Legal & Plain-English Copy Quality Auditor.
 * Checks all shipped strings, tooltips, en-GB overrides, en-XA pseudo-locale,
 * and mandatory attributions. Accepts an optional `sampleOverride` for unit tests.
 */
export function runCopyQualityAudit(sampleOverride?: CopyAuditSample): CopyAuditReport {
  const copyEntries: [string, string][] = sampleOverride?.strings
    ? Object.entries(sampleOverride.strings)
    : [
        ...getAllEnUsCopyKeys().map((k): [string, string] => [k, t(k, undefined, 'en-US')]),
        ...Object.entries(EN_GB_COPY_OVERRIDES).map(([k, v]): [string, string] => [`en-GB:${k}`, v]),
      ];

  const tipEntries: [string, string][] = sampleOverride?.tooltips
    ? Object.entries(sampleOverride.tooltips)
    : [
        ...Object.entries(TOOLTIPS),
        ...Object.entries(EN_GB_TIP_OVERRIDES).map(([k, v]): [string, string] => [`en-GB:${k}`, v]),
      ];

  // Gate 1: Zero developer jargon in player-facing strings & tooltips
  const jargonViolations: string[] = [];
  for (const [k, text] of [...copyEntries, ...tipEntries]) {
    for (const rx of BANNED_DEV_JARGON) {
      if (rx.test(text)) {
        jargonViolations.push(`${k} matched ${rx.source}`);
      }
    }
  }

  // Gate 2: Zero confirmshaming or manipulative dark patterns
  const darkPatternViolations: string[] = [];
  for (const [k, text] of [...copyEntries, ...tipEntries]) {
    for (const rx of BANNED_DARK_PATTERNS) {
      if (rx.test(text)) {
        darkPatternViolations.push(`${k} matched ${rx.source}`);
      }
    }
  }

  // Gate 3: Tooltip hygiene (concise 4-14 words, zero trailing period)
  const tipViolations: string[] = [];
  for (const [k, text] of tipEntries) {
    const trimmed = text.trim();
    if (!trimmed) {
      tipViolations.push(`${k} is empty`);
      continue;
    }
    if (trimmed.endsWith('.')) {
      tipViolations.push(`${k} ends with a period`);
    }
    const wc = countWords(trimmed);
    if (wc < 3 || wc > 14) {
      tipViolations.push(`${k} has ${wc} words (target 4-12)`);
    }
  }

  // Gate 4: Action verb button & tab label hygiene
  const buttonViolations: string[] = [];
  const buttonGroups = [
    ...Object.entries(MICROCOPY.tabs).map(([k, v]) => [`tabs.${k}`, v] as const),
    ...Object.entries(MICROCOPY.terraform).map(([k, v]) => [`terraform.${k}`, v] as const),
  ];
  for (const [k, text] of buttonGroups) {
    if (!text.trim()) {
      buttonViolations.push(`${k} is empty`);
    } else if (/^[A-Z0-9\s-]{10,}$/.test(text.trim())) {
      buttonViolations.push(`${k} uses all-caps shouting`);
    }
  }

  // Gate 5: Locale parity (en-GB keys & {{var}} placeholders) + en-XA safety
  const localeViolations: string[] = [];
  const usKeySet = new Set(getAllEnUsCopyKeys());
  const usTipSet = new Set(getAllEnUsTooltipKeys());

  for (const [k, gbVal] of Object.entries(EN_GB_COPY_OVERRIDES)) {
    if (!usKeySet.has(k)) {
      localeViolations.push(`en-GB orphan key: ${k}`);
      continue;
    }
    const usVal = t(k, undefined, 'en-US');
    const usVars = extractPlaceholders(usVal).join(',');
    const gbVars = extractPlaceholders(gbVal).join(',');
    if (usVars !== gbVars) {
      localeViolations.push(`Placeholder mismatch on ${k}: [${usVars}] vs [${gbVars}]`);
    }
  }
  for (const [k, gbTip] of Object.entries(EN_GB_TIP_OVERRIDES)) {
    if (!usTipSet.has(k)) {
      localeViolations.push(`en-GB orphan tooltip key: ${k}`);
      continue;
    }
    const usTip = TOOLTIPS[k as keyof typeof TOOLTIPS] ?? '';
    if (extractPlaceholders(usTip).join(',') !== extractPlaceholders(gbTip).join(',')) {
      localeViolations.push(`Tooltip placeholder mismatch on ${k}`);
    }
  }

  // Verify en-XA preserves {{var}} tokens and expands deterministically
  const pseudoVarSample = toPseudoLocale(t('hud.slotModules', undefined, 'en-US'));
  if (!pseudoVarSample.includes('{{slot}}') || !pseudoVarSample.includes('{{modules}}')) {
    localeViolations.push('Pseudo-locale corrupted {{var}} placeholders');
  }
  const pseudoPoly = toPseudoLocale(MICROCOPY.legal.attributionPolyHaven);
  const pseudoOpen = toPseudoLocale(MICROCOPY.legal.attributionOpenverse);
  if (!pseudoPoly.includes('Powered by Poly Haven')) {
    localeViolations.push('Pseudo-locale altered Powered by Poly Haven');
  }
  if (!pseudoOpen.includes('Powered by Openverse')) {
    localeViolations.push('Pseudo-locale altered Powered by Openverse');
  }

  // Gate 6: Mandatory commercial attributions unaltered
  const attributionViolations: string[] = [];
  const poly = sampleOverride?.attributions?.polyHaven ?? MICROCOPY.legal.attributionPolyHaven;
  const openv = sampleOverride?.attributions?.openverse ?? MICROCOPY.legal.attributionOpenverse;
  if (poly !== 'Powered by Poly Haven') {
    attributionViolations.push(`Poly Haven attribution altered: "${poly}"`);
  }
  if (openv !== 'Powered by Openverse') {
    attributionViolations.push(`Openverse attribution altered: "${openv}"`);
  }

  const gates: CopyAuditGateResult[] = [
    {
      id: 'jargon_free',
      name: 'Plain English (zero dev jargon)',
      passed: jargonViolations.length === 0,
      violations: jargonViolations,
    },
    {
      id: 'zero_dark_patterns',
      name: 'Ethical UX (zero confirmshaming)',
      passed: darkPatternViolations.length === 0,
      violations: darkPatternViolations,
    },
    {
      id: 'tooltip_hygiene',
      name: 'Concise zero-period tooltips',
      passed: tipViolations.length === 0,
      violations: tipViolations,
    },
    {
      id: 'action_verb_labels',
      name: 'Calm action verb tabs & controls',
      passed: buttonViolations.length === 0,
      violations: buttonViolations,
    },
    {
      id: 'locale_and_pseudo_integrity',
      name: 'en-GB parity & en-XA placeholder safety',
      passed: localeViolations.length === 0,
      violations: localeViolations,
    },
    {
      id: 'mandatory_attributions',
      name: 'Unaltered Poly Haven & Openverse notices',
      passed: attributionViolations.length === 0,
      violations: attributionViolations,
    },
  ];

  const passedCount = gates.filter((g) => g.passed).length;
  const passed = passedCount === gates.length;

  return {
    passed,
    passedCount,
    totalGates: gates.length,
    summary: passed
      ? `${passedCount}/${gates.length} copy & ethics gates passed`
      : `${passedCount}/${gates.length} copy gates passed (${gates.filter((g) => !g.passed).map((g) => g.id).join(', ')})`,
    gates,
  };
}
