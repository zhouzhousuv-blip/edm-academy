import * as Tone from 'tone';

/**
 * Unified Global Master Bus & Reusable Sidechain Bus
 *
 * Signal flow (strictly enforced across the entire app):
 *   Any Instrument / Session Bus
 *     -> MasterBus.input (Tone.Gain)
 *     -> Tone.EQ3 (250Hz mud cut -2dB, air high shelf +1.5dB)
 *     -> Tone.Compressor (threshold -16dB, ratio 3.5, attack 10ms, release 150ms)
 *     -> Tone.Limiter (-1dB true-peak safety ceiling)
 *     -> Tone.Destination (plus post-limiter Meter & FFT taps)
 */
class MasterBusManager {
  private inputGain: Tone.Gain | null = null;
  private eq3: Tone.EQ3 | null = null;
  private compressor: Tone.Compressor | null = null;
  private limiter: Tone.Limiter | null = null;
  private meter: Tone.Meter | null = null;
  private fft: Tone.FFT | null = null;
  private initialized = false;
  private targetVolume = 0.85;

  public async ensureInitialized(initialVolume = 0.85): Promise<Tone.Gain> {
    await Tone.start();
    this.targetVolume = Math.max(0, Math.min(1, initialVolume));

    if (!this.initialized) {
      this.inputGain = new Tone.Gain(this.targetVolume);

      // Cut muddy 250Hz low-mid zone (-2dB) and gently open crisp top air (+1.5dB)
      this.eq3 = new Tone.EQ3({
        low: 0,
        mid: -2,
        high: 1.5,
        lowFrequency: 160,
        highFrequency: 3200,
      });

      this.compressor = new Tone.Compressor({
        threshold: -16,
        ratio: 3.5,
        attack: 0.01,
        release: 0.15,
      });

      this.limiter = new Tone.Limiter(-1.5);
      this.meter = new Tone.Meter({ normalRange: true, smoothing: 0.72 });
      this.fft = new Tone.FFT(64);

      this.inputGain.chain(this.eq3, this.compressor, this.limiter, Tone.getDestination());
      this.limiter.connect(this.meter);
      this.limiter.connect(this.fft);
      this.initialized = true;
    } else if (this.inputGain) {
      this.rampGain(this.targetVolume, 0.015);
    }

    return this.inputGain!;
  }

  /**
   * Deterministic, click-free gain ramp directly anchored at ctx.currentTime (Tone.immediate()).
   * Always cancels scheduled events from t=0 (never using cancelAndHoldAtTime) so a prior
   * fadeOut ramp can never leave the native Web Audio AudioParam wedged at 0.
   */
  private rampGain(target: number, durationSec: number): void {
    if (!this.inputGain) return;
    const clamped = Math.max(0, Math.min(1, target));
    const now = Tone.immediate();
    const toneParam = this.inputGain.gain;
    const rawParam = (toneParam as unknown as { _param?: AudioParam })._param;
    const currentVal =
      rawParam && Number.isFinite(rawParam.value)
        ? Math.max(0, Math.min(1, rawParam.value))
        : Math.max(0, Math.min(1, toneParam.value));

    toneParam.cancelScheduledValues(0);
    if (rawParam) {
      rawParam.cancelScheduledValues(0);
    }

    if (durationSec <= 0.002) {
      toneParam.setValueAtTime(clamped, now);
      if (rawParam) {
        rawParam.setValueAtTime(clamped, now);
      }
      return;
    }

    toneParam.setValueAtTime(currentVal, now);
    toneParam.linearRampToValueAtTime(clamped, now + durationSec);
  }

  public get input(): Tone.Gain {
    if (!this.inputGain) {
      throw new Error('MasterBus not initialized. Call ensureInitialized() first.');
    }
    return this.inputGain;
  }

  public getMeter(): Tone.Meter | null {
    return this.meter;
  }

  public getFft(): Tone.FFT | null {
    return this.fft;
  }

  public setVolume(vol: number, rampSec = 0.04): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.targetVolume = clamped;
    this.rampGain(clamped, rampSec);
  }

  public fadeOut(fadeSec = 0.05): void {
    this.rampGain(0, fadeSec);
  }

  public fadeIn(vol?: number, fadeSec = 0.025): void {
    if (typeof vol === 'number') {
      this.targetVolume = Math.max(0, Math.min(1, vol));
    }
    this.rampGain(this.targetVolume, fadeSec);
  }
}

export const masterBus = new MasterBusManager();

/**
 * Reusable EDM Sidechain Pumping Bus.
 * Connects any melodic/bass chain into a Tone.Gain feeding destination (default: MasterBus).
 * `depth` is 0..0.95 where 0 = bypass and 0.85 = ducks down to 0.15 gain on each kick hit.
 */
export class SidechainBus {
  public readonly input: Tone.Gain;
  private depth: number;
  private releaseSec: number;

  constructor(
    destination: Tone.ToneAudioNode,
    options?: { depth?: number; releaseSec?: number }
  ) {
    this.input = new Tone.Gain(1).connect(destination);
    this.depth = Math.max(0, Math.min(0.95, options?.depth ?? 0.72));
    this.releaseSec = Math.max(0.05, options?.releaseSec ?? 0.18);
  }

  public setDepth(depth: number): void {
    this.depth = Math.max(0, Math.min(0.95, depth));
  }

  public getDepth(): number {
    return this.depth;
  }

  public setRelease(releaseSec: number): void {
    this.releaseSec = Math.max(0.05, Math.min(0.6, releaseSec));
  }

  public trigger(time: number, overrideDepth?: number, overrideReleaseSec?: number): void {
    const activeDepth =
      typeof overrideDepth === 'number'
        ? Math.max(0, Math.min(0.95, overrideDepth))
        : this.depth;
    const activeRelease =
      typeof overrideReleaseSec === 'number'
        ? Math.max(0.05, overrideReleaseSec)
        : this.releaseSec;

    this.input.gain.cancelScheduledValues(time);
    if (activeDepth <= 0.01) {
      this.input.gain.setValueAtTime(1, time);
      return;
    }

    const duckFloor = Math.max(0.05, 1 - activeDepth);
    this.input.gain.setValueAtTime(duckFloor, time);
    this.input.gain.exponentialRampToValueAtTime(1, time + activeRelease);
  }

  public dispose(): void {
    try {
      this.input.gain.cancelScheduledValues(Tone.now());
    } catch {
      // ignore
    }
    try {
      this.input.dispose();
    } catch {
      // ignore
    }
  }
}

/**
 * Click-free node disposal helper:
 * Creates an isolated per-session output gain feeding MasterBus.
 * On stop/switch, smoothly fades the session out over 0.05s before disposing all nodes,
 * preventing audio clicks/pops, overlap, or dangling Web Audio graph leaks.
 */
export function createSessionBus(): Tone.Gain {
  return new Tone.Gain(1).connect(masterBus.input);
}

export function fadeOutAndDisposeSession(
  sessionBus: Tone.Gain | null,
  nodes: Array<{ dispose?: () => void; stop?: () => void }>,
  fadeSec = 0.05
): void {
  const safeDisposeAll = () => {
    for (const node of nodes) {
      try {
        node.stop?.();
      } catch {
        // ignore
      }
      try {
        node.dispose?.();
      } catch {
        // ignore
      }
    }
    if (sessionBus) {
      try {
        sessionBus.dispose();
      } catch {
        // ignore
      }
    }
  };

  if (sessionBus) {
    try {
      const now = Tone.immediate();
      const rawParam = (sessionBus.gain as unknown as { _param?: AudioParam })._param;
      const startVal =
        rawParam && Number.isFinite(rawParam.value)
          ? Math.max(0.0001, rawParam.value)
          : Math.max(0.0001, sessionBus.gain.value);
      sessionBus.gain.cancelScheduledValues(0);
      sessionBus.gain.setValueAtTime(startVal, now);
      sessionBus.gain.linearRampToValueAtTime(0, now + fadeSec);
      window.setTimeout(safeDisposeAll, Math.round((fadeSec + 0.025) * 1000));
      return;
    } catch {
      // fallback to immediate disposal
    }
  }

  safeDisposeAll();
}
