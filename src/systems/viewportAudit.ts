export interface ViewportBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface HudViewportAuditResult {
  viewportWidth: number;
  viewportHeight: number;
  coveredAreaPx: number;
  totalAreaPx: number;
  openRatio: number;
  chromeCount: number;
}

/**
 * Computes exact union area (sweepline over horizontal intervals) of axis-aligned HUD chrome boxes
 * clamped to the viewport so overlapping pills are never double-counted.
 */
export function computeUnionBoxArea(
  boxes: readonly ViewportBox[],
  viewportWidth: number,
  viewportHeight: number,
): number {
  if (viewportWidth <= 0 || viewportHeight <= 0 || boxes.length === 0) return 0;

  const clamped = boxes
    .map((b) => {
      const x1 = Math.max(0, b.left);
      const y1 = Math.max(0, b.top);
      const x2 = Math.min(viewportWidth, b.left + b.width);
      const y2 = Math.min(viewportHeight, b.top + b.height);
      return { x1, y1, x2, y2 };
    })
    .filter((b) => b.x2 > b.x1 && b.y2 > b.y1);

  if (clamped.length === 0) return 0;

  const ys = Array.from(new Set(clamped.flatMap((b) => [b.y1, b.y2]))).sort((a, b) => a - b);
  let totalArea = 0;

  for (let i = 0; i < ys.length - 1; i++) {
    const yLow = ys[i]!;
    const yHigh = ys[i + 1]!;
    const dy = yHigh - yLow;
    if (dy <= 0) continue;

    const xIntervals = clamped
      .filter((b) => b.y1 <= yLow && b.y2 >= yHigh)
      .map((b) => [b.x1, b.x2] as const)
      .sort((a, b) => a[0] - b[0]);

    let mergedWidth = 0;
    let curStart = -Infinity;
    let curEnd = -Infinity;
    for (const [s, e] of xIntervals) {
      if (s > curEnd) {
        if (curEnd > curStart) mergedWidth += curEnd - curStart;
        curStart = s;
        curEnd = e;
      } else {
        curEnd = Math.max(curEnd, e);
      }
    }
    if (curEnd > curStart) mergedWidth += curEnd - curStart;
    totalArea += mergedWidth * dy;
  }

  return totalArea;
}

/**
 * Measures live unobstructed 3D viewport fraction across all [data-hud-chrome="true"] elements.
 * Returns openRatio in [0, 1] (target >= 0.75 in Game Mode, >= 0.90 in Focus Mode).
 */
export function measureHudOpenViewportRatio(): HudViewportAuditResult {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      viewportWidth: 1440,
      viewportHeight: 900,
      coveredAreaPx: 0,
      totalAreaPx: 1440 * 900,
      openRatio: 1,
      chromeCount: 0,
    };
  }

  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);
  const totalAreaPx = vw * vh;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-hud-chrome="true"]'));

  const boxes: ViewportBox[] = [];
  for (const el of nodes) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      boxes.push({ left: r.left, top: r.top, width: r.width, height: r.height });
    }
  }

  const coveredAreaPx = computeUnionBoxArea(boxes, vw, vh);
  const openRatio = Math.max(0, Math.min(1, 1 - coveredAreaPx / totalAreaPx));

  return {
    viewportWidth: vw,
    viewportHeight: vh,
    coveredAreaPx: Math.round(coveredAreaPx),
    totalAreaPx,
    openRatio: Number(openRatio.toFixed(4)),
    chromeCount: boxes.length,
  };
}

export function auditScrollBlurViolations(): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') return 0;
  let violations = 0;
  const scrollers = document.querySelectorAll<HTMLElement>('.overflow-y-auto, .sheet-scroll');
  for (const el of scrollers) {
    const cs = window.getComputedStyle(el);
    const bd = cs.backdropFilter || (cs as unknown as { webkitBackdropFilter?: string }).webkitBackdropFilter || '';
    if (bd && bd !== 'none') {
      violations += 1;
    }
  }
  return violations;
}

export function auditRawTitleAttributes(): number {
  if (typeof document === 'undefined') return 0;
  return document.querySelectorAll('[title]').length;
}
