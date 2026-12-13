import { SeparatedStemBuffers, StemId } from './stemSeparator';

export interface StemChannelState {
  volume: number; // 0..1
  muted: boolean;
  solo: boolean;
}

export type StemMixerState = Record<StemId, StemChannelState>;

export type StemPresetId = 'original' | 'instrumental' | 'drums-bass' | 'melodic';

export const STEM_IDS: readonly StemId[] = ['vocals', 'drums', 'bass', 'other'] as const;

export function createDefaultStemMixerState(): StemMixerState {
  return {
    vocals: { volume: 1, muted: false, solo: false },
    drums: { volume: 1, muted: false, solo: false },
    bass: { volume: 1, muted: false, solo: false },
    other: { volume: 1, muted: false, solo: false },
  };
}

export function getStemPresetState(preset: StemPresetId): StemMixerState {
  switch (preset) {
    case 'original':
      return createDefaultStemMixerState();
    case 'instrumental':
      return {
        vocals: { volume: 1, muted: true, solo: false },
        drums: { volume: 1, muted: false, solo: false },
        bass: { volume: 1, muted: false, solo: false },
        other: { volume: 1, muted: false, solo: false },
      };
    case 'drums-bass':
      return {
        vocals: { volume: 1, muted: true, solo: false },
        drums: { volume: 1, muted: false, solo: false },
        bass: { volume: 1, muted: false, solo: false },
        other: { volume: 1, muted: true, solo: false },
      };
    case 'melodic':
      return {
        vocals: { volume: 1, muted: true, solo: false },
        drums: { volume: 1, muted: true, solo: false },
        bass: { volume: 1, muted: true, solo: false },
        other: { volume: 1, muted: false, solo: false },
      };
  }
}

/**
 * Sample-accurate 4-stem synchronized playback mixer bus.
 * All 4 stems share the exact same AudioContext start timestamp so drums/bass/vocals/melody
 * stay 100% phase-locked across seeks, pauses, and mute/solo/volume changes.
 */
export class StemMixerBus {
  private readonly ctx: AudioContext;
  private readonly stemGains: Record<StemId, GainNode>;
  private readonly outputGain: GainNode;

  private activeSources: Partial<Record<StemId, AudioBufferSourceNode>> = {};
  private mixerState: StemMixerState = createDefaultStemMixerState();
  private startContextTime = 0;
  private startOffsetSec = 0;
  private playing = false;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    this.outputGain = ctx.createGain();
    this.outputGain.gain.value = 1;
    this.outputGain.connect(destination);

    this.stemGains = {
      vocals: ctx.createGain(),
      drums: ctx.createGain(),
      bass: ctx.createGain(),
      other: ctx.createGain(),
    };

    for (const id of STEM_IDS) {
      this.stemGains[id].gain.value = 1;
      this.stemGains[id].connect(this.outputGain);
    }
  }

  public applyMixerState(next: StemMixerState, immediate = false): void {
    this.mixerState = {
      vocals: { ...next.vocals },
      drums: { ...next.drums },
      bass: { ...next.bass },
      other: { ...next.other },
    };

    const anySolo = STEM_IDS.some((id) => this.mixerState[id].solo);
    const now = this.ctx.currentTime;

    for (const id of STEM_IDS) {
      const ch = this.mixerState[id];
      const audible = !ch.muted && (!anySolo || ch.solo);
      const targetGain = audible ? Math.max(0, Math.min(1.2, ch.volume)) : 0;
      const param = this.stemGains[id].gain;
      if (immediate) {
        param.cancelScheduledValues(0);
        param.setValueAtTime(targetGain, now);
      } else {
        param.setTargetAtTime(targetGain, now, 0.02);
      }
    }
  }

  public setMasterTrim(vol: number, rampSec = 0.03): void {
    const safe = Math.max(0, Math.min(1.5, Number.isFinite(vol) ? vol : 1));
    const now = this.ctx.currentTime;
    const param = this.outputGain.gain;
    param.cancelScheduledValues(0);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(safe, now + rampSec);
  }

  public playStems(
    stems: SeparatedStemBuffers,
    options: {
      startSec: number;
      masterTrim?: number;
      onEnded?: () => void;
    }
  ): void {
    this.stopSourcesOnly();

    const duration = stems.vocals.duration;
    const safeStart = Math.max(0, Math.min(duration - 0.02, options.startSec));
    const syncStartTime = this.ctx.currentTime + 0.015;

    this.applyMixerState(this.mixerState, true);

    const trim = Math.max(0, Math.min(1.5, options.masterTrim ?? 1));
    this.outputGain.gain.cancelScheduledValues(0);
    this.outputGain.gain.setValueAtTime(0.001, syncStartTime);
    this.outputGain.gain.linearRampToValueAtTime(trim, syncStartTime + 0.012);

    this.startOffsetSec = safeStart;
    this.startContextTime = syncStartTime;
    this.playing = true;

    for (const id of STEM_IDS) {
      const src = this.ctx.createBufferSource();
      src.buffer = stems[id];
      src.connect(this.stemGains[id]);
      this.activeSources[id] = src;

      if (id === 'vocals') {
        src.onended = () => {
          if (this.activeSources.vocals === src && this.playing) {
            this.playing = false;
            this.activeSources = {};
            options.onEnded?.();
          }
        };
      }

      src.start(syncStartTime, safeStart);
    }
  }

  public getElapsedSec(maxDurationSec: number): number {
    if (!this.playing) return this.startOffsetSec;
    const elapsed = Math.max(0, this.ctx.currentTime - this.startContextTime);
    return Math.min(maxDurationSec, Math.max(0, this.startOffsetSec + elapsed));
  }

  public isActive(): boolean {
    return this.playing;
  }

  public stopSourcesOnly(): void {
    this.playing = false;
    for (const id of STEM_IDS) {
      const src = this.activeSources[id];
      if (src) {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      }
    }
    this.activeSources = {};
  }

  public stop(): void {
    const now = this.ctx.currentTime;
    try {
      this.outputGain.gain.cancelScheduledValues(0);
      this.outputGain.gain.setValueAtTime(0, now);
    } catch {
      // ignore
    }
    this.stopSourcesOnly();
  }

  public dispose(): void {
    this.stop();
    for (const id of STEM_IDS) {
      try {
        this.stemGains[id].disconnect();
      } catch {
        // ignore
      }
    }
    try {
      this.outputGain.disconnect();
    } catch {
      // ignore
    }
  }
}
