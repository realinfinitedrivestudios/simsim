export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.25;

export interface SimClockSnapshot {
  accumulator: number;
  lastTimestampMs: number | null;
  totalSimSeconds: number;
  alpha: number;
}

/**
 * Pure Glenn Fiedler 60 Hz fixed-timestep accumulator.
 * Uses monotonic performance.now() timestamps and clamps frame delta to 0.25s.
 */
export class SimClock {
  private accumulator = 0;
  private lastTimestampMs: number | null = null;
  private totalSimSeconds = 0;
  private alpha = 0;

  public reset(initialSimSeconds = 0): void {
    this.accumulator = 0;
    this.lastTimestampMs = null;
    this.totalSimSeconds = initialSimSeconds;
    this.alpha = 0;
  }

  public advance(nowMs: number, onFixedStep: (fixedDt: number) => void): number {
    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = nowMs;
      return 0;
    }

    const rawDt = Math.max(0, (nowMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = nowMs;
    const clampedDt = Math.min(rawDt, MAX_FRAME_DT);

    this.accumulator += clampedDt;
    let steps = 0;

    while (this.accumulator >= FIXED_DT) {
      onFixedStep(FIXED_DT);
      this.accumulator -= FIXED_DT;
      this.totalSimSeconds += FIXED_DT;
      steps += 1;
      // Safety ceiling to avoid spiral of death
      if (steps >= 15) {
        this.accumulator = 0;
        break;
      }
    }

    this.alpha = this.accumulator / FIXED_DT;
    return steps;
  }

  public getSnapshot(): SimClockSnapshot {
    return {
      accumulator: this.accumulator,
      lastTimestampMs: this.lastTimestampMs,
      totalSimSeconds: this.totalSimSeconds,
      alpha: this.alpha,
    };
  }
}
