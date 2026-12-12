import { useMemo } from 'react';
import { EN_GB_COPY_OVERRIDES, EN_GB_TIP_OVERRIDES } from '../data/locales/enGB';
import { MICROCOPY, TOOLTIPS } from '../data/microcopy';
import { useSimStore } from '../store/useSimStore';
import type Decimal from 'break_eternity.js';
import type { SupportedLocale } from '../types/simContract';

export type { SupportedLocale } from '../types/simContract';

// Flatten nested MICROCOPY object into dot-notation lookup map once at module init
function flattenCopy(
  obj: Record<string, unknown>,
  prefix = '',
  out: Record<string, string> = {},
): Record<string, string> {
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[fullKey] = v;
    } else if (v && typeof v === 'object') {
      flattenCopy(v as Record<string, unknown>, fullKey, out);
    }
  }
  return out;
}

const EN_US_FLAT: Readonly<Record<string, string>> = flattenCopy(
  MICROCOPY as unknown as Record<string, unknown>,
);
const EN_US_TIPS: Readonly<Record<string, string>> = TOOLTIPS;

export function getAllEnUsCopyKeys(): string[] {
  return Object.keys(EN_US_FLAT);
}

export function getAllEnUsTooltipKeys(): string[] {
  return Object.keys(EN_US_TIPS);
}

let activeLocaleReader: () => SupportedLocale = () => 'en-US';
let activeConciseReader: () => boolean = () => false;

/**
 * Registers runtime Zustand selectors cleanly without introducing circular
 * module imports between pure helpers and the root store.
 */
export function registerLocaleReader(
  localeReader: () => SupportedLocale,
  conciseReader?: () => boolean,
): void {
  activeLocaleReader = localeReader;
  if (conciseReader) activeConciseReader = conciseReader;
}

export function getCurrentLocale(): SupportedLocale {
  try {
    return activeLocaleReader();
  } catch {
    return 'en-US';
  }
}

export function getConciseTipsActive(): boolean {
  try {
    return activeConciseReader();
  } catch {
    return false;
  }
}

export type CopyParams = Record<string, string | number>;

function interpolate(template: string, params?: CopyParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const val = params[name];
    return val === undefined ? match : String(val);
  });
}

// Mandatory attributions and placeholders that MUST remain verbatim even under en-XA
const PRESERVED_VERBATIM_PATTERNS = [
  'Powered by Poly Haven',
  'Powered by Openverse',
] as const;

const PSEUDO_CHAR_MAP: Readonly<Record<string, string>> = {
  a: 'å',
  A: 'Å',
  b: 'ƀ',
  B: 'Ɓ',
  c: 'ç',
  C: 'Ç',
  d: 'ð',
  D: 'Ð',
  e: 'ē',
  E: 'Ē',
  f: 'ƒ',
  F: 'Ƒ',
  g: 'ĝ',
  G: 'Ĝ',
  h: 'ĥ',
  H: 'Ĥ',
  i: 'î',
  I: 'Î',
  j: 'ĵ',
  J: 'Ĵ',
  k: 'ķ',
  K: 'Ķ',
  l: 'ļ',
  L: 'Ļ',
  m: 'ɱ',
  M: 'Ɱ',
  n: 'ñ',
  N: 'Ñ',
  o: 'ö',
  O: 'Ö',
  p: 'þ',
  P: 'Þ',
  q: 'ɋ',
  Q: 'Ɋ',
  r: 'ŕ',
  R: 'Ŕ',
  s: 'š',
  S: 'Š',
  t: 'ţ',
  T: 'Ţ',
  u: 'ū',
  U: 'Ū',
  v: 'ṽ',
  V: 'Ṽ',
  w: 'ŵ',
  W: 'Ŵ',
  x: 'ẋ',
  X: 'Ẋ',
  y: 'ý',
  Y: 'Ý',
  z: 'ž',
  Z: 'Ž',
};

function pseudoTransformSegment(seg: string): string {
  let out = '';
  for (let i = 0; i < seg.length; i++) {
    const ch = seg[i]!;
    out += PSEUDO_CHAR_MAP[ch] ?? ch;
  }
  return out;
}

/**
 * Deterministic Pseudo-Locale (`en-XA`) string expander (~30% longer)
 * strictly preserving `{{varName}}` placeholders and exact mandatory attributions
 * (`Powered by Poly Haven`, `Powered by Openverse`) for layout & clipping audits.
 */
export function toPseudoLocale(input: string): string {
  if (!input) return input;

  // Tokenize verbatim tokens ({{varName}} and mandatory attributions)
  const tokenRegex = new RegExp(
    `(\\{\\{\\w+\\}\\}|${PRESERVED_VERBATIM_PATTERNS.join('|')})`,
    'g',
  );
  const parts = input.split(tokenRegex);
  const transformed = parts
    .map((part) => {
      if (!part) return '';
      if (/^\{\{\w+\}\}$/.test(part)) return part;
      if (
        part === 'Powered by Poly Haven' ||
        part === 'Powered by Openverse'
      ) {
        return part;
      }
      return pseudoTransformSegment(part);
    })
    .join('');

  // Deterministic ~30% expansion suffix using neutral visual filler without adding periods
  const extraCount = Math.max(2, Math.min(8, Math.ceil(input.length * 0.14)));
  const pad = '·'.repeat(Math.max(1, Math.min(4, Math.floor(extraCount / 2))));
  return `[${transformed} ${pad}]`;
}

function resolveRawTemplate(key: string, locale: SupportedLocale): string {
  if (locale === 'en-GB') {
    const gb = EN_GB_COPY_OVERRIDES[key];
    if (gb !== undefined) return gb;
  }
  const us = EN_US_FLAT[key];
  if (us !== undefined) return us;
  // Support fallback when tooltip keys are passed without prefix
  if (key.startsWith('tooltips.')) {
    const tipKey = key.slice('tooltips.'.length);
    if (locale === 'en-GB' && EN_GB_TIP_OVERRIDES[tipKey] !== undefined) {
      return EN_GB_TIP_OVERRIDES[tipKey]!;
    }
    if (EN_US_TIPS[tipKey] !== undefined) return EN_US_TIPS[tipKey]!;
  }
  return key;
}

/**
 * Zero-dependency plain-English translation lookup with {{var}} interpolation.
 */
export function t(
  key: string,
  params?: CopyParams,
  localeOverride?: SupportedLocale,
): string {
  const locale = localeOverride ?? getCurrentLocale();
  const raw = resolveRawTemplate(key, locale);
  const text = locale === 'en-XA' ? toPseudoLocale(raw) : raw;
  return interpolate(text, params);
}

/**
 * Plural-aware translation lookup selecting `${baseKey}_one` or `${baseKey}_other`.
 */
export function tp(
  baseKey: string,
  count: number,
  params?: CopyParams,
  localeOverride?: SupportedLocale,
): string {
  const suffix = Math.abs(count) === 1 ? 'one' : 'other';
  return t(`${baseKey}_${suffix}`, { count, ...params }, localeOverride);
}

function trimConciseTip(text: string): string {
  // Trim secondary clause cleanly while keeping >= 4 words and zero trailing punctuation
  const stripped = text.replace(/\.\s*$/, '').trim();
  const splitMatch = stripped.split(/\s+[—–-]\s+|,\s+(?:and|or|plus)\s+/i);
  const candidate = (splitMatch[0] ?? stripped).trim().replace(/[.,:;!?]+$/, '');
  if (candidate.split(/\s+/).length >= 4) {
    return candidate;
  }
  return stripped.replace(/[.,:;!?]+$/, '');
}

/**
 * Curated tooltip lookup (sentence case, zero trailing periods, optional Concise mode).
 */
export function tip(
  key: string,
  params?: CopyParams,
  localeOverride?: SupportedLocale,
  conciseOverride?: boolean,
): string {
  const locale = localeOverride ?? getCurrentLocale();
  const concise = conciseOverride ?? getConciseTipsActive();
  const cleanKey = key.startsWith('tooltips.') ? key.slice('tooltips.'.length) : key;

  let raw =
    (locale === 'en-GB' ? EN_GB_TIP_OVERRIDES[cleanKey] : undefined) ??
    EN_US_TIPS[cleanKey] ??
    cleanKey;

  if (concise) {
    raw = trimConciseTip(raw);
  }
  raw = raw.replace(/\.\s*$/, '');
  const localized = locale === 'en-XA' ? toPseudoLocale(raw) : raw;
  return interpolate(localized, params).replace(/\.\s*$/, '');
}

function toIntlLocale(locale: SupportedLocale): string {
  return locale === 'en-GB' ? 'en-GB' : 'en-US';
}

export function formatLocaleNumber(
  value: number | Decimal,
  localeOverride?: SupportedLocale,
  options?: Intl.NumberFormatOptions,
): string {
  const locale = localeOverride ?? getCurrentLocale();
  const intlLoc = toIntlLocale(locale);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '0';
    return new Intl.NumberFormat(intlLoc, {
      maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 1,
      ...options,
    }).format(value);
  }
  // break_eternity Decimal
  const num = value.toNumber();
  if (Number.isFinite(num) && Math.abs(num) < 1e9) {
    return new Intl.NumberFormat(intlLoc, {
      maximumFractionDigits: Math.abs(num) >= 100 ? 0 : 1,
      ...options,
    }).format(num);
  }
  if (Number.isFinite(num) && Math.abs(num) < 1e12) {
    return new Intl.NumberFormat(intlLoc, {
      notation: 'compact',
      maximumFractionDigits: 2,
      ...options,
    }).format(num);
  }
  return value.toExponential(2);
}

export function formatLocaleDuration(
  seconds: number,
  localeOverride?: SupportedLocale,
): string {
  const locale = localeOverride ?? getCurrentLocale();
  const clamped = Math.max(0, Math.round(seconds));
  if (clamped < 60) {
    return locale === 'en-XA' ? `[${clamped}š]` : `${clamped}s`;
  }
  const mins = Math.floor(clamped / 60);
  if (mins < 60) {
    const unit = locale === 'en-GB' ? 'mins' : 'min';
    const base = mins === 1 ? `${mins} min` : `${mins} ${unit}`;
    return locale === 'en-XA' ? `[${base}]` : base;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  const out = rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  return locale === 'en-XA' ? `[${out}]` : out;
}

export function formatLocaleDate(
  epochMs: number,
  localeOverride?: SupportedLocale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const locale = localeOverride ?? getCurrentLocale();
  const intlLoc = toIntlLocale(locale);
  return new Intl.DateTimeFormat(intlLoc, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...options,
  }).format(new Date(epochMs));
}

/**
 * Atomic React hook subscribing only to active locale & concise-tips settings.
 */
export function useI18n() {
  const locale = useSimStore((s) => s.settings.settings.locale);
  const conciseTips = useSimStore((s) => s.settings.settings.conciseTipsMode);

  return useMemo(
    () => ({
      locale,
      conciseTips,
      t: (key: string, params?: CopyParams) => t(key, params, locale),
      tp: (baseKey: string, count: number, params?: CopyParams) =>
        tp(baseKey, count, params, locale),
      tip: (key: string, params?: CopyParams) => tip(key, params, locale, conciseTips),
      formatNumber: (value: number | Decimal, options?: Intl.NumberFormatOptions) =>
        formatLocaleNumber(value, locale, options),
      formatDuration: (seconds: number) => formatLocaleDuration(seconds, locale),
      formatDate: (epochMs: number, options?: Intl.DateTimeFormatOptions) =>
        formatLocaleDate(epochMs, locale, options),
    }),
    [locale, conciseTips],
  );
}
