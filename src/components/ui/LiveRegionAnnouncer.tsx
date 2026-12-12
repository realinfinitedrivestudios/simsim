import { useEffect, useState } from 'react';
import { simBus } from '../../services/simBus';
import { useSimStore } from '../../store/useSimStore';

/**
 * Polite Screen Reader Live Region Announcer (role="status" + aria-live="polite" + aria-atomic="true").
 * Speaks major colony events (weather shifts, species scans, sprint waves, lighting transitions, and UI_ANNOUNCE).
 */
export function LiveRegionAnnouncer() {
  const enabled = useSimStore((s) => s.settings.settings.screenReaderAnnouncerEnabled);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!enabled) {
      setMessage('');
      return;
    }

    const push = (text: string) => {
      if (!text) return;
      // Clear first then set on next frame so identical consecutive messages still speak
      setMessage('');
      window.requestAnimationFrame(() => setMessage(text));
    };

    const u1 = simBus.on('SPECIES_DISCOVERED', ({ name, category, planetFaunaCompleted }) => {
      push(
        planetFaunaCompleted
          ? `Discovered ${category} ${name}. Planet fauna complete.`
          : `Discovered ${category} ${name}.`,
      );
    });
    const u2 = simBus.on('WEATHER_CHANGED', ({ weatherState }) => {
      if (weatherState === 'storm') push('Storm front active. Seek habitat shelter.');
      else if (weatherState === 'gathering') push('Storm approaching soon.');
      else if (weatherState === 'clear') push('Skies clear.');
    });
    const u3 = simBus.on('SPRINT_WAVE_CLEARED', ({ wave, isBoss }) => {
      push(isBoss ? `Boss wave ${wave} cleared.` : `Wave ${wave} cleared.`);
    });
    const u4 = simBus.on('LIGHTING_MOOD_CHANGED', ({ mood }) => {
      push(`Sky lighting set to ${mood}.`);
    });
    const u5 = simBus.on('UI_ANNOUNCE', ({ text }) => {
      push(text);
    });

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [enabled]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="live-region-announcer"
      className="sr-only"
    >
      {message}
    </div>
  );
}
