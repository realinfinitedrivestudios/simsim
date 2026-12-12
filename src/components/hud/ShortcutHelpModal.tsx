import { useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import { MICROCOPY } from '../../data/microcopy';
import { useSimStore } from '../../store/useSimStore';
import { KEYBINDING_LIST, formatKeyCode } from '../../systems/keybindingManager';
import type { KeybindingAction } from '../../types/simContract';
import { TactileButton } from '../TactileButton';
import { M3BottomSheet } from '../ui/M3BottomSheet';

/**
 * Keyboard Shortcuts Help & Quick Remap Modal (? key or top-bar shortcut button).
 * Uses WAI-ARIA M3BottomSheet focus trap, symmetrical Close action, and conflict-safe rebinding.
 */
export function ShortcutHelpModal() {
  const open = useSimStore((s) => s.ui.shortcutHelpOpen);
  const toggleShortcutHelp = useSimStore((s) => s.ui.toggleShortcutHelp);
  const keybindings = useSimStore((s) => s.settings.settings.keybindings);
  const rebindKeybinding = useSimStore((s) => s.settings.rebindKeybinding);
  const resetKeybindings = useSimStore((s) => s.settings.resetKeybindings);

  const [listeningAction, setListeningAction] = useState<KeybindingAction | null>(null);

  const categories = ['Navigation', 'Actions', 'Multi-tool'] as const;

  return (
    <M3BottomSheet
      open={open}
      heading={MICROCOPY.sheets.shortcutsTitle}
      subtitle="Tap any keycap below to rebind, or press Reset defaults"
      onClose={() => {
        setListeningAction(null);
        toggleShortcutHelp(false);
      }}
    >
      <div className="space-y-4" data-testid="shortcut-help-modal">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] p-3">
          <div className="flex items-center gap-2 text-xs text-[var(--color-ink-secondary)]">
            <Keyboard className="h-4 w-4 text-[var(--color-accent-cyan)]" />
            <span>WASD pan · Drag orbit · Scroll zoom · Escape closes active layers</span>
          </div>
          <TactileButton
            variant="secondary"
            size="sm"
            data-testid="shortcut-reset-all-btn"
            dataTip={MICROCOPY.tooltips.resetKeybindings}
            onClick={() => {
              setListeningAction(null);
              resetKeybindings();
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{MICROCOPY.sheets.resetDefaults}</span>
          </TactileButton>
        </div>

        {categories.map((cat) => (
          <div key={cat} className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-ink-muted)]">
              {cat}
            </h3>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {KEYBINDING_LIST.filter((k) => k.category === cat).map((item) => {
                const isListening = listeningAction === item.action;
                const code = keybindings[item.action];
                return (
                  <div
                    key={item.action}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-base)] px-3 py-2"
                  >
                    <span className="text-xs font-medium text-[var(--color-ink-primary)]">
                      {item.label}
                    </span>
                    <TactileButton
                      variant={isListening ? 'primary' : 'secondary'}
                      size="sm"
                      data-testid={`rebind-${item.action}`}
                      onKeyDown={(e) => {
                        if (!isListening) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (e.key === 'Escape') {
                          setListeningAction(null);
                          return;
                        }
                        rebindKeybinding(item.action, e.code);
                        setListeningAction(null);
                      }}
                      onClick={() =>
                        setListeningAction((cur) => (cur === item.action ? null : item.action))
                      }
                    >
                      <span className="font-numeric">
                        {isListening ? MICROCOPY.sheets.pressAnyKey : formatKeyCode(code)}
                      </span>
                    </TactileButton>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </M3BottomSheet>
  );
}
