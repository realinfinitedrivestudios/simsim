import * as THREE from 'three';
import { simBus } from '../services/simBus';
import { worldToLocal } from '../universe/chunkManager';
import { sampleWorldSurface } from '../universe/terrainGenerator';

export const JUICE_IMPULSE_OUTCROP = 0.12;
export const JUICE_IMPULSE_PLACE = 0.18;
export const JUICE_IMPULSE_SWAT = 0.32;
export const JUICE_IMPULSE_BOSS = 0.55;

export interface SquashSample {
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  active: boolean;
}

export interface VfxParticleSlot {
  active: boolean;
  worldX: number;
  y: number;
  worldZ: number;
  vx: number;
  vy: number;
  vz: number;
  ageSec: number;
  lifeSec: number;
  size: number;
  colorHex: string;
}

export interface DroneJobSlot {
  active: boolean;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  progress: number;
  durationSec: number;
  colorHex: string;
}

export interface GameJuiceDiagnostics {
  trauma: number;
  hitStopRemainingMs: number;
  activeSprings: number;
  activeParticles: number;
  activeDrones: number;
  totalTraumaImpulses: number;
  totalHitStops: number;
}

const MAX_PARTICLE_POOL = 120;
const MAX_DRONE_POOL = 16;

interface SpringEntry {
  buildingId: string;
  ageSec: number;
  durationSec: number;
}

class GameJuiceController {
  private timer = new THREE.Timer();
  private elapsedSec = 0;
  private trauma = 0;
  private hitStopRemainingSec = 0;
  private totalTraumaImpulses = 0;
  private totalHitStops = 0;
  private rngState = 0x9e3779b9;
  private subscribed = false;

  private springs = new Map<string, SpringEntry>();
  private particles: VfxParticleSlot[] = Array.from({ length: MAX_PARTICLE_POOL }, () => ({
    active: false,
    worldX: 0,
    y: 0,
    worldZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    ageSec: 0,
    lifeSec: 0.6,
    size: 0.18,
    colorHex: '#f59e0b',
  }));
  private particleCursor = 0;

  private drones: DroneJobSlot[] = Array.from({ length: MAX_DRONE_POOL }, () => ({
    active: false,
    startX: 0,
    startZ: 0,
    targetX: 0,
    targetZ: 0,
    progress: 0,
    durationSec: 1.8,
    colorHex: '#f59e0b',
  }));
  private droneCursor = 0;

  /** Deterministic xorshift32 (strictly zero Math.random). */
  private nextRand(): number {
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) % 10000) / 10000;
  }

  public ensureSubscribed(): void {
    if (this.subscribed) return;
    this.subscribed = true;

    simBus.on('BUILDING_PLACED', (p) => {
      this.addTrauma(JUICE_IMPULSE_PLACE);
      this.triggerSquashSpring(p.buildingId);
      const y = sampleWorldSurface(p.x, p.z).height + 0.6;
      this.spawnVfxBurst(p.x, y, p.z, '#f59e0b', 10);
      this.dispatchConstructionDrone(p.x, p.z, '#f59e0b');
    });

    simBus.on('BUILDING_MOVED', (p) => {
      this.addTrauma(JUICE_IMPULSE_PLACE * 0.85);
      this.triggerSquashSpring(p.buildingId);
      const y = sampleWorldSurface(p.x, p.z).height + 0.5;
      this.spawnVfxBurst(p.x, y, p.z, '#38bdf8', 8);
      this.dispatchConstructionDrone(p.x, p.z, '#38bdf8');
    });

    simBus.on('BUILDING_REMOVED', (p) => {
      this.addTrauma(JUICE_IMPULSE_OUTCROP);
      const y = sampleWorldSurface(p.x, p.z).height + 0.5;
      this.spawnVfxBurst(p.x, y, p.z, '#fb7185', 9);
    });

    simBus.on('FLOATING_POP', (p) => {
      if (p.kind === 'surge' || p.kind === 'evo' || p.kind === 'crit') {
        this.addTrauma(p.kind === 'evo' ? JUICE_IMPULSE_BOSS * 0.6 : JUICE_IMPULSE_PLACE);
        this.triggerHitStop(36);
        this.spawnVfxBurst(p.x, p.y, p.z, '#fbbf24', 10);
      } else {
        this.addTrauma(JUICE_IMPULSE_OUTCROP * 0.75);
        this.spawnVfxBurst(p.x, p.y, p.z, '#67e8f9', 5);
      }
    });

    simBus.on('COMET_CLAIMED', () => {
      this.addTrauma(JUICE_IMPULSE_SWAT);
      this.triggerHitStop(44);
      this.spawnVfxBurst(0, 4, 0, '#fbbf24', 18);
    });

    simBus.on('BOSS_DEFEATED', () => {
      this.addTrauma(JUICE_IMPULSE_BOSS);
      this.triggerHitStop(50);
      this.spawnVfxBurst(0, 3.2, 0, '#f472b6', 24);
    });

    simBus.on('SPRINT_WAVE_CLEARED', (p) => {
      if (p.isBoss) {
        this.addTrauma(JUICE_IMPULSE_BOSS);
        this.triggerHitStop(46);
      } else {
        this.addTrauma(JUICE_IMPULSE_OUTCROP);
      }
    });

    simBus.on('TILE_TERRAFORMED', (p) => {
      this.addTrauma(JUICE_IMPULSE_OUTCROP);
      const wx = p.tileX * 2.5;
      const wz = p.tileZ * 2.5;
      const y = sampleWorldSurface(wx, wz).height + 0.35;
      this.spawnVfxBurst(wx, y, wz, '#34d399', 6);
    });
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, Math.max(0, this.trauma + Math.max(0, amount)));
    this.totalTraumaImpulses += 1;
    simBus.emit('scene:invalidate');
  }

  public triggerHitStop(durationMs = 40, enabled = true, reducedMotion = false): void {
    if (!enabled || reducedMotion) return;
    const clampedMs = Math.max(25, Math.min(55, durationMs));
    this.hitStopRemainingSec = Math.max(this.hitStopRemainingSec, clampedMs / 1000);
    this.totalHitStops += 1;
    simBus.emit('scene:invalidate');
  }

  public triggerSquashSpring(buildingId: string, durationSec = 0.42): void {
    if (!buildingId) return;
    this.springs.set(buildingId, {
      buildingId,
      ageSec: 0,
      durationSec: Math.max(0.2, durationSec),
    });
    simBus.emit('scene:invalidate');
  }

  public sampleSquashSpring(buildingId: string, reducedMotion: boolean): SquashSample {
    if (reducedMotion) {
      return { scaleX: 1, scaleY: 1, scaleZ: 1, active: false };
    }
    const entry = this.springs.get(buildingId);
    if (!entry) {
      return { scaleX: 1, scaleY: 1, scaleZ: 1, active: false };
    }
    const u = Math.min(1, entry.ageSec / entry.durationSec);
    // Damped spring curve: 0.84 -> 1.12 -> 1.0
    const decay = Math.exp(-5.4 * u);
    const wave = -Math.cos(u * Math.PI * 2.6);
    const scaleY = 1 + decay * wave * 0.16;
    const clampedY = Math.max(0.82, Math.min(1.16, scaleY));
    const scaleXZ = 1 / Math.sqrt(clampedY);
    return {
      scaleX: scaleXZ,
      scaleY: clampedY,
      scaleZ: scaleXZ,
      active: u < 1,
    };
  }

  public hasActiveSprings(): boolean {
    return this.springs.size > 0;
  }

  public isHitStopped(): boolean {
    return this.hitStopRemainingSec > 0;
  }

  public spawnVfxBurst(
    worldX: number,
    y: number,
    worldZ: number,
    colorHex = '#f59e0b',
    count = 8,
  ): void {
    const safeCount = Math.min(32, Math.max(1, count));
    for (let i = 0; i < safeCount; i++) {
      const slot = this.particles[this.particleCursor]!;
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLE_POOL;
      const ang = this.nextRand() * Math.PI * 2;
      const spd = 1.4 + this.nextRand() * 3.8;
      slot.active = true;
      slot.worldX = worldX + (this.nextRand() - 0.5) * 0.7;
      slot.y = y + this.nextRand() * 0.4;
      slot.worldZ = worldZ + (this.nextRand() - 0.5) * 0.7;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 2.4 + this.nextRand() * 3.8;
      slot.vz = Math.sin(ang) * spd;
      slot.ageSec = 0;
      slot.lifeSec = 0.42 + this.nextRand() * 0.42;
      slot.size = 0.14 + this.nextRand() * 0.14;
      slot.colorHex = colorHex;
    }
    simBus.emit('scene:invalidate');
  }

  public dispatchConstructionDrone(
    targetX: number,
    targetZ: number,
    colorHex = '#f59e0b',
  ): void {
    const slot = this.drones[this.droneCursor]!;
    this.droneCursor = (this.droneCursor + 1) % MAX_DRONE_POOL;
    slot.active = true;
    slot.startX = 0;
    slot.startZ = 0;
    slot.targetX = targetX;
    slot.targetZ = targetZ;
    slot.progress = 0;
    slot.durationSec = 1.65;
    slot.colorHex = colorHex;
    simBus.emit('scene:invalidate');
  }

  /**
   * Advances trauma², hit-stop timer, spring curves, VFX particle ring buffer, and construction drones.
   * Uses THREE.Timer for monotonic delta timing. Can also accept an explicit delta for headless unit tests.
   */
  public step(
    deltaOverrideSec?: number,
    options?: { reducedMotion?: boolean; hitStopEnabled?: boolean; shakeScale?: number },
  ): void {
    this.timer.update();
    const rawDt =
      typeof deltaOverrideSec === 'number' ? deltaOverrideSec : Math.min(this.timer.getDelta(), 0.08);
    const dt = Math.max(0, Math.min(0.1, rawDt));
    this.elapsedSec += dt;

    // Trauma decays smoothly every tick
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.75);
    }

    // Hit-stop pauses visual particle/spring recoil ONLY (never economy/simClock)
    const allowHitStop = options?.hitStopEnabled !== false && !options?.reducedMotion;
    if (allowHitStop && this.hitStopRemainingSec > 0) {
      this.hitStopRemainingSec = Math.max(0, this.hitStopRemainingSec - dt);
      return;
    }
    this.hitStopRemainingSec = 0;

    for (const [id, entry] of this.springs) {
      entry.ageSec += dt;
      if (entry.ageSec >= entry.durationSec) {
        this.springs.delete(id);
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]!;
      if (!p.active) continue;
      p.ageSec += dt;
      if (p.ageSec >= p.lifeSec) {
        p.active = false;
        continue;
      }
      p.vy -= 9.4 * dt;
      p.worldX += p.vx * dt;
      p.y += p.vy * dt;
      p.worldZ += p.vz * dt;
    }

    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i]!;
      if (!d.active) continue;
      d.progress += dt / d.durationSec;
      if (d.progress >= 1) {
        d.active = false;
      }
    }
  }

  public getShakeOffset(
    out: THREE.Vector3,
    reducedMotion: boolean,
    shakeScale: number,
  ): THREE.Vector3 {
    if (reducedMotion || shakeScale <= 0 || this.trauma <= 0.002) {
      return out.set(0, 0, 0);
    }
    const power = this.trauma * this.trauma * shakeScale * 0.65;
    const t = this.elapsedSec * 46.0;
    return out.set(
      Math.sin(t * 1.13) * power,
      Math.cos(t * 1.71) * power * 0.72,
      Math.sin(t * 0.89 + 1.9) * power * 0.85,
    );
  }

  public getParticles(): readonly VfxParticleSlot[] {
    return this.particles;
  }

  public getDrones(): readonly DroneJobSlot[] {
    return this.drones;
  }

  public getDroneWorldPosition(
    slot: DroneJobSlot,
    originTileX: number,
    originTileZ: number,
    outPos: THREE.Vector3,
  ): { x: number; y: number; z: number; yaw: number } {
    // Outbound 0..0.42, weld hover 0.42..0.62, return 0.62..1.0
    const p = slot.progress;
    let lerpT = 0;
    if (p < 0.42) {
      lerpT = THREE.MathUtils.smoothstep(p / 0.42, 0, 1);
    } else if (p < 0.62) {
      lerpT = 1;
    } else {
      lerpT = 1 - THREE.MathUtils.smoothstep((p - 0.62) / 0.38, 0, 1);
    }

    const wx = THREE.MathUtils.lerp(slot.startX, slot.targetX, lerpT);
    const wz = THREE.MathUtils.lerp(slot.startZ, slot.targetZ, lerpT);
    const groundY = sampleWorldSurface(wx, wz).height;
    const arcLift = Math.sin(lerpT * Math.PI) * 3.2 + 2.4;
    const loc = worldToLocal(wx, wz, originTileX, originTileZ);
    outPos.set(loc.localX, groundY + arcLift, loc.localZ);
    const yaw = Math.atan2(slot.targetX - slot.startX, slot.targetZ - slot.startZ) + (p >= 0.62 ? Math.PI : 0);
    return { x: outPos.x, y: outPos.y, z: outPos.z, yaw };
  }

  public triggerTestJuiceBurst(): void {
    this.addTrauma(0.45);
    this.triggerHitStop(42, true, false);
    this.triggerSquashSpring('spire-origin');
    this.spawnVfxBurst(0, 3.2, 0, '#fbbf24', 18);
    this.dispatchConstructionDrone(10, 6, '#38bdf8');
    simBus.emit('FLOATING_POP', {
      kind: 'crit',
      amountText: 'CRIT!',
      x: 0.6,
      y: 5.4,
      z: 0.4,
    });
  }

  public getDiagnostics(): GameJuiceDiagnostics {
    let activeParticles = 0;
    for (const p of this.particles) if (p.active) activeParticles++;
    let activeDrones = 0;
    for (const d of this.drones) if (d.active) activeDrones++;
    return {
      trauma: Number(this.trauma.toFixed(3)),
      hitStopRemainingMs: Math.round(this.hitStopRemainingSec * 1000),
      activeSprings: this.springs.size,
      activeParticles,
      activeDrones,
      totalTraumaImpulses: this.totalTraumaImpulses,
      totalHitStops: this.totalHitStops,
    };
  }

  public resetForTest(): void {
    this.trauma = 0;
    this.hitStopRemainingSec = 0;
    this.springs.clear();
    for (const p of this.particles) p.active = false;
    for (const d of this.drones) d.active = false;
  }
}

export const gameJuiceController = new GameJuiceController();
