import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { motion } from 'motion/react';
import { playUiFoleyCue } from '../services/uiFoleyBus';
import {
  M3_REDUCED_FADE,
  M3_SPATIAL_SPRING,
  M3_TAP_SPRING,
  useReducedMotionPref,
} from '../styles/motionTokens';

export type KeycapVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'orbital'
  | 'bio'
  | 'starlight';

export interface TactileButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'title' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
  > {
  variant?: KeycapVariant;
  size?: 'sm' | 'md' | 'lg' | 'icon';
  active?: boolean;
  dataTip?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<KeycapVariant, string> = {
  primary:
    'bg-[var(--color-accent-solar)] text-[var(--color-ink-inverse)] border-[var(--color-accent-solar)] shadow-[inset_0_1px_0_var(--color-rim-top),0_var(--sim-keycap-ledge)_0_var(--color-accent-solar-deep)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-accent-solar-deep)]',
  secondary:
    'bg-[var(--color-keycap-neutral)] text-[var(--color-ink-primary)] border-[var(--color-border-strong)] shadow-[inset_0_1px_0_var(--color-rim-top),0_var(--sim-keycap-ledge)_0_var(--color-keycap-neutral-ledge)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-keycap-neutral-ledge)] hover:bg-[var(--color-surface-hover)]',
  ghost:
    'bg-[var(--color-surface-hud)] text-[var(--color-ink-primary)] border-[var(--color-border-subtle)] shadow-[inset_0_1px_0_var(--color-rim-top),0_2px_0_var(--color-keycap-neutral-ledge)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-keycap-neutral-ledge)] hover:bg-[var(--color-surface-hover)]',
  danger:
    'bg-[var(--color-accent-danger)] text-[var(--color-ink-inverse)] border-[var(--color-accent-danger)] shadow-[inset_0_1px_0_var(--color-rim-top),0_var(--sim-keycap-ledge)_0_var(--color-accent-danger-deep)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-accent-danger-deep)]',
  orbital:
    'bg-[var(--color-accent-orbital)] text-[var(--color-ink-inverse)] border-[var(--color-accent-orbital)] shadow-[inset_0_1px_0_var(--color-rim-top),0_var(--sim-keycap-ledge)_0_var(--color-accent-orbital-deep)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-accent-orbital-deep)]',
  bio:
    'bg-[var(--color-accent-bio)] text-[var(--color-ink-inverse)] border-[var(--color-accent-bio)] shadow-[inset_0_1px_0_var(--color-rim-top),0_var(--sim-keycap-ledge)_0_var(--color-accent-bio-deep)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-accent-bio-deep)]',
  starlight:
    'bg-[var(--color-accent-starlight)] text-[var(--color-ink-inverse)] border-[var(--color-accent-starlight)] shadow-[inset_0_1px_0_var(--color-rim-top),0_var(--sim-keycap-ledge)_0_var(--color-accent-starlight-deep)] active:shadow-[inset_0_1px_0_var(--color-rim-top),0_1px_0_var(--color-accent-starlight-deep)]',
};

const SIZE_CLASSES: Record<NonNullable<TactileButtonProps['size']>, string> = {
  sm: "relative min-h-[40px] px-3.5 py-2 text-xs font-semibold gap-1.5 after:content-[''] after:absolute after:-inset-1",
  md: 'min-h-[48px] px-4 py-2.5 text-sm font-semibold gap-2',
  lg: 'min-h-[52px] px-6 py-3 text-base font-semibold gap-2.5',
  icon: 'min-h-[48px] min-w-[48px] p-0 justify-center',
};

/**
 * Physical 3D keycap button: specular top rim, extruded 4px bottom ledge
 * compressing 2px on press, M3 expressive spring rebound, reduced-motion fade fallback,
 * 48dp accessible hit targets, and portal-driven data-tip (zero native title attribute).
 */
export function TactileButton({
  variant = 'secondary',
  size = 'md',
  active = false,
  dataTip,
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  children,
  ...rest
}: TactileButtonProps) {
  const reducedMotion = useReducedMotionPref();

  const activeRing = active
    ? 'ring-2 ring-[var(--color-accent-solar)] ring-offset-1 ring-offset-[var(--color-void)]'
    : '';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      data-tip={dataTip}
      whileTap={
        disabled
          ? undefined
          : reducedMotion
            ? { opacity: 0.85 }
            : { y: 2, transition: M3_TAP_SPRING }
      }
      transition={reducedMotion ? M3_REDUCED_FADE : M3_SPATIAL_SPRING}
      onPointerEnter={(e) => {
        if (!disabled && e.pointerType !== 'touch') {
          playUiFoleyCue('hover_tick');
        }
        rest.onPointerEnter?.(e);
      }}
      onClick={(e) => {
        if (!disabled) {
          playUiFoleyCue('key_down');
        }
        onClick?.(e);
      }}
      className={[
        'inline-flex items-center justify-center rounded-[var(--radius-keycap)] border select-none whitespace-nowrap shrink-0 cursor-pointer transition-colors',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        activeRing,
        disabled ? 'opacity-45 cursor-not-allowed' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
