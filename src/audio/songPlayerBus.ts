/**
 * Modular Web Audio Playback Bus for the Song Analyzer.
 *
 * Signal Flow:
 *   AudioBufferSourceNode
 *     -> effectInputGain (GainNode)
 *     -> [Pluggable Effect Slot: Phase 2 Vocal Reducer / 4-Stem Mixer]
 *     -> loudnessGain (GainNode — smooth RMS loudness normalization)
 *     -> outputGain (GainNode — click-free fade-in / fade-out & master trim)
 *     -> Destination (MasterBus input -> EQ3 -> Compressor -> Limiter -> Destination)
 */

export interface SongEffectProcessor {
  /** Entry node accepting audio from the buffer source */
  input: AudioNode;
  /** Exit node returning processed audio to the loudness/output stage */
  output: AudioNode;
  /** Optional cleanup hook invoked when detaching or disposing */
  dispose?: () => void;
}

export interface PlayBufferOptions {
  startSec: number;
  durationSec?: number;
  loudnessGain?: number;
  masterTrim?: number;
  onEnded?: () => void;
}

export class SongEffectBus {
  private ctx: AudioContext;
  private destination: AudioNode;

  private readonly effectInputGain: GainNode;
  private readonly loudnessGain: GainNode;
  private readonly outputGain: GainNode;

  private activeEffect: SongEffectProcessor | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private startContextTime = 0;
  private startOffsetSec = 0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;
    this.destination = destination;

    this.effectInputGain = ctx.createGain();
    this.effectInputGain.gain.value = 1;

    this.loudnessGain = ctx.createGain();
    this.loudnessGain.gain.value = 1;

    this.outputGain = ctx.createGain();
    this.outputGain.gain.value = 1;

    // Default unity bypass across the effect slot
    this.effectInputGain.connect(this.loudnessGain);
    this.loudnessGain.connect(this.outputGain);
    this.outputGain.connect(this.destination);
  }

  /**
   * Phase 2 extension hook: mount or swap an inline audio effect chain
   * (e.g., Mid-Side Vocal Suppressor or 4-Stem Mixer) without rebuilding playback.
   */
  public attachEffect(processor: SongEffectProcessor | null): void {
    try {
      this.effectInputGain.disconnect();
    } catch {
      // ignore
    }

    if (this.activeEffect) {
      try {
        this.activeEffect.output.disconnect();
      } catch {
        // ignore
      }
      try {
        this.activeEffect.dispose?.();
      } catch {
        // ignore
      }
      this.activeEffect = null;
    }

    if (processor) {
      this.activeEffect = processor;
      this.effectInputGain.connect(processor.input);
      processor.output.connect(this.loudnessGain);
    } else {
      this.effectInputGain.connect(this.loudnessGain);
    }
  }

  public setLoudnessGain(linearGain: number, rampSec = 0.035): void {
    const safe = Math.max(0.25, Math.min(2.2, Number.isFinite(linearGain) ? linearGain : 1));
    const now = this.ctx.currentTime;
    const param = this.loudnessGain.gain;
    param.cancelScheduledValues(0);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(safe, now + rampSec);
  }

  public setMasterTrim(vol: number, rampSec = 0.03): void {
    const safe = Math.max(0, Math.min(1.5, Number.isFinite(vol) ? vol : 1));
    const now = this.ctx.currentTime;
    const param = this.outputGain.gain;
    param.cancelScheduledValues(0);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(safe, now + rampSec);
  }

  public playBuffer(buffer: AudioBuffer, options: PlayBufferOptions): void {
    // Strictly stop any prior source immediately so two tracks can never overlap
    this.stopSourceOnly();

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.effectInputGain);

    const safeStart = Math.max(0, Math.min(buffer.duration - 0.02, options.startSec));
    const now = this.ctx.currentTime;

    // Apply loudness compensation cleanly before starting
    const lGain = Math.max(0.25, Math.min(2.2, options.loudnessGain ?? 1));
    this.loudnessGain.gain.cancelScheduledValues(0);
    this.loudnessGain.gain.setValueAtTime(lGain, now);

    // Subtle 12ms click-free fade-in
    const trim = Math.max(0, Math.min(1.5, options.masterTrim ?? 1));
    this.outputGain.gain.cancelScheduledValues(0);
    this.outputGain.gain.setValueAtTime(0.001, now);
    this.outputGain.gain.linearRampToValueAtTime(trim, now + 0.012);

    this.activeSource = source;
    this.startOffsetSec = safeStart;
    this.startContextTime = now;

    source.onended = () => {
      if (this.activeSource === source) {
        this.activeSource = null;
        options.onEnded?.();
      }
    };

    if (typeof options.durationSec === 'number' && options.durationSec > 0.05) {
      source.start(now, safeStart, options.durationSec);
    } else {
      source.start(now, safeStart);
    }
  }

  public getElapsedSec(maxDurationSec: number): number {
    if (!this.activeSource) return this.startOffsetSec;
    const elapsed = Math.max(0, this.ctx.currentTime - this.startContextTime);
    return Math.min(maxDurationSec, Math.max(0, this.startOffsetSec + elapsed));
  }

  public isActive(): boolean {
    return this.activeSource !== null;
  }

  public stopSourceOnly(): void {
    if (this.activeSource) {
      const old = this.activeSource;
      this.activeSource = null;
      try {
        old.onended = null;
        old.stop();
        old.disconnect();
      } catch {
        // already stopped
      }
    }
  }

  public stop(): void {
    const now = this.ctx.currentTime;
    try {
      this.outputGain.gain.cancelScheduledValues(0);
      this.outputGain.gain.setValueAtTime(0, now);
    } catch {
      // ignore
    }
    this.stopSourceOnly();
  }

  public dispose(): void {
    this.stop();
    this.attachEffect(null);
    try {
      this.effectInputGain.disconnect();
      this.loudnessGain.disconnect();
      this.outputGain.disconnect();
    } catch {
      // ignore
    }
  }
}
