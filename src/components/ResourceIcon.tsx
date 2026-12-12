import type { ResourceId } from '../types/simContract';

interface ResourceIconProps {
  id: ResourceId;
  className?: string;
}

/**
 * Code-authored inline <svg> HUD icons with dark outer silhouette,
 * interior structural detail, and 1:1 hue match with in-world props.
 */
export function ResourceIcon({ id, className = 'w-4 h-4 shrink-0' }: ResourceIconProps) {
  switch (id) {
    case 'regolith':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4 16L8 7L14 5L20 11L18 19H6L4 16Z"
            fill="var(--color-accent-regolith)"
            stroke="var(--color-void)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M8 7L13 13L18 19M14 5L13 13L4 16" stroke="var(--color-void)" strokeWidth="1.2" opacity="0.5" />
          <path d="M8.5 8.5L13.5 6.8L16.5 10" stroke="var(--color-ink-primary)" strokeWidth="1.1" opacity="0.65" fill="none" />
        </svg>
      );
    case 'alloy':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon
            points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
            fill="var(--color-accent-alloy)"
            stroke="var(--color-void)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M12 3V21M4 7.5L12 12L20 7.5" stroke="var(--color-void)" strokeWidth="1.3" opacity="0.55" fill="none" />
          <path d="M6.5 8L12 5L17.5 8" stroke="var(--color-ink-primary)" strokeWidth="1.2" opacity="0.7" fill="none" />
        </svg>
      );
    case 'energy':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M13.5 2.5L5.5 13H11.5L10.5 21.5L18.5 11H12.5L13.5 2.5Z"
            fill="var(--color-accent-solar)"
            stroke="var(--color-void)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'biogel':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 3.2C12 3.2 6 10.2 6 14.5C6 18 8.7 20.8 12 20.8C15.3 20.8 18 18 18 14.5C18 10.2 12 3.2 12 3.2Z"
            fill="var(--color-accent-bio)"
            stroke="var(--color-void)"
            strokeWidth="1.8"
          />
          <path
            d="M9.6 15.2C9.6 13.5 10.7 11.4 12 9.8"
            stroke="var(--color-ink-primary)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.75"
          />
        </svg>
      );
    case 'starlight':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2.4L14.7 9.3L21.6 12L14.7 14.7L12 21.6L9.3 14.7L2.4 12L9.3 9.3L12 2.4Z"
            fill="var(--color-accent-starlight)"
            stroke="var(--color-void)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="var(--color-ink-primary)" opacity="0.85" />
        </svg>
      );
  }
}
