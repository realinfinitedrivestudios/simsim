import {
  DEFAULT_KEYBINDINGS,
  type KeybindingAction,
} from '../types/simContract';

export const RESERVED_KEY_CODES = new Set<string>([
  'Escape',
  'Tab',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
]);

export interface KeybindingMeta {
  action: KeybindingAction;
  label: string;
  category: 'Navigation' | 'Actions' | 'Multi-tool';
}

export const KEYBINDING_LIST: readonly KeybindingMeta[] = [
  { action: 'togglePause', label: 'Pause / resume menu', category: 'Navigation' },
  { action: 'openBuild', label: 'Open build codex', category: 'Navigation' },
  { action: 'openSprint', label: 'Open launch sprint', category: 'Navigation' },
  { action: 'openSettings', label: 'Open settings', category: 'Navigation' },
  { action: 'openShortcuts', label: 'Show shortcuts help', category: 'Navigation' },
  { action: 'cycleSheetHeight', label: 'Cycle sheet height', category: 'Navigation' },
  { action: 'toggleVisor', label: 'Toggle bio-visor scanner', category: 'Actions' },
  { action: 'togglePhotoMode', label: 'Toggle photo mode', category: 'Actions' },
  { action: 'toggleFocusMode', label: 'Toggle HUD focus mode', category: 'Actions' },
  { action: 'rotateLeft', label: 'Rotate blueprint left', category: 'Actions' },
  { action: 'rotateRight', label: 'Rotate blueprint right', category: 'Actions' },
  { action: 'toggleMute', label: 'Mute / unmute audio', category: 'Actions' },
  { action: 'tool1', label: 'Multi-tool: Mining', category: 'Multi-tool' },
  { action: 'tool2', label: 'Multi-tool: Sculptor', category: 'Multi-tool' },
  { action: 'tool3', label: 'Multi-tool: Visor', category: 'Multi-tool' },
  { action: 'tool4', label: 'Multi-tool: Defense', category: 'Multi-tool' },
  { action: 'tool5', label: 'Multi-tool: Builder', category: 'Multi-tool' },
  { action: 'tool6', label: 'Multi-tool: Extractor', category: 'Multi-tool' },
];

export interface RebindResult {
  ok: boolean;
  reason?: string;
  swappedAction?: KeybindingAction;
  nextBindings: Record<string, string>;
}

/**
 * Pure conflict-aware keybinding updater:
 * - Blocks reserved system keys (Escape, Tab, bare modifier keys).
 * - If another action already uses `newCode`, swaps the two keys so no shortcut vanishes silently.
 */
export function rebindAction(
  current: Readonly<Record<string, string>>,
  action: KeybindingAction,
  newCode: string,
): RebindResult {
  if (!newCode || RESERVED_KEY_CODES.has(newCode)) {
    return {
      ok: false,
      reason: `${formatKeyCode(newCode)} is reserved for system navigation`,
      nextBindings: { ...DEFAULT_KEYBINDINGS, ...current },
    };
  }

  const next: Record<string, string> = { ...DEFAULT_KEYBINDINGS, ...current };
  const previousCode = next[action] ?? DEFAULT_KEYBINDINGS[action];
  let swappedAction: KeybindingAction | undefined;

  for (const key of Object.keys(next)) {
    if (key !== action && next[key] === newCode) {
      next[key] = previousCode;
      swappedAction = key as KeybindingAction;
      break;
    }
  }

  next[action] = newCode;
  return {
    ok: true,
    swappedAction,
    nextBindings: next,
  };
}

export function resetAllKeybindings(): Record<string, string> {
  return { ...DEFAULT_KEYBINDINGS };
}

export function formatKeyCode(code: string | undefined): string {
  if (!code) return 'Unbound';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  switch (code) {
    case 'Space':
      return 'Space';
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '?';
    case 'Backquote':
      return '`';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    default:
      return code;
  }
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable === true;
}

export function resolveActionForKeyCode(
  bindings: Readonly<Record<string, string>>,
  code: string,
): KeybindingAction | null {
  const merged = { ...DEFAULT_KEYBINDINGS, ...bindings };
  for (const meta of KEYBINDING_LIST) {
    if (merged[meta.action] === code) {
      return meta.action;
    }
  }
  return null;
}
