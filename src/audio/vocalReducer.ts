import { SongEffectProcessor } from './songPlayerBus';

export interface VocalReducerSettings {
  enabled: boolean;
  /** 0 – 100 strength slider (default 85) */
  strength: number;
}

/**
 * Kick-Protecting Real-Time Mid-Side Vocal Reducer (Web Audio API).
 *
 * Strictly avoids destructive full-band `L - R` subtraction that kills mono Kick & Sub Bass:
 *   Stereo Input -> ChannelSplitterNode(2)
 *     - Mid  = 0.5*(L + R) -> Peaking EQ1 (850Hz, Q=0.55) -> Peaking EQ2 (2600Hz, Q=0.65)
 *       (leaves <200Hz Kick/Sub Bass and >8kHz Hi-Hats intact!)
 *     - Side = 0.5*(L - R) -> Side Gain Compensation (1.0 -> up to 1.2)
 *   Decode back to Stereo via ChannelMergerNode(2):
 *     - L_out = Mid_filtered + Side_comp
 *     - R_out = Mid_filtered - Side_comp
 */
export class MidSideVocalReducer implements SongEffectProcessor {
  public readonly input: GainNode;
  public readonly output: GainNode;

  private readonly ctx: AudioContext;
  private readonly splitter: ChannelSplitterNode;
  private readonly merger: ChannelMergerNode;

  private readonly lToMid: GainNode;
  private readonly rToMid: GainNode;
  private readonly midSum: GainNode;
  private readonly midFilter1: BiquadFilterNode;
  private readonly midFilter2: BiquadFilterNode;

  private readonly lToSide: GainNode;
  private readonly rToSide: GainNode;
  private readonly sideComp: GainNode;
  private readonly sideInvert: GainNode;

  private readonly outL: GainNode;
  private readonly outR: GainNode;

  private settings: VocalReducerSettings = { enabled: false, strength: 85 };

  constructor(ctx: AudioContext, initial?: VocalReducerSettings) {
    this.ctx = ctx;

    this.input = ctx.createGain();
    this.input.gain.value = 1;
    this.input.channelCount = 2;
    this.input.channelCountMode = 'explicit';

    this.output = ctx.createGain();
    this.output.gain.value = 1;
    this.output.channelCount = 2;
    this.output.channelCountMode = 'explicit';

    this.splitter = ctx.createChannelSplitter(2);
    this.splitter.channelCount = 2;
    this.splitter.channelCountMode = 'explicit';
    this.splitter.channelInterpretation = 'discrete';

    this.merger = ctx.createChannelMerger(2);
    this.merger.channelCount = 2;
    this.merger.channelCountMode = 'explicit';

    // Mid = 0.5 * L + 0.5 * R
    this.lToMid = ctx.createGain();
    this.lToMid.gain.value = 0.5;
    this.rToMid = ctx.createGain();
    this.rToMid.gain.value = 0.5;
    this.midSum = ctx.createGain();
    this.midSum.gain.value = 1;

    // Kick-protecting dual peaking vocal notch filters ONLY on Mid channel
    this.midFilter1 = ctx.createBiquadFilter();
    this.midFilter1.type = 'peaking';
    this.midFilter1.frequency.value = 850;
    this.midFilter1.Q.value = 0.55;
    this.midFilter1.gain.value = 0;

    this.midFilter2 = ctx.createBiquadFilter();
    this.midFilter2.type = 'peaking';
    this.midFilter2.frequency.value = 2600;
    this.midFilter2.Q.value = 0.65;
    this.midFilter2.gain.value = 0;

    // Side = 0.5 * L - 0.5 * R
    this.lToSide = ctx.createGain();
    this.lToSide.gain.value = 0.5;
    this.rToSide = ctx.createGain();
    this.rToSide.gain.value = -0.5;
    this.sideComp = ctx.createGain();
    this.sideComp.gain.value = 1;
    this.sideInvert = ctx.createGain();
    this.sideInvert.gain.value = -1;

    // Stereo Decode Sums: L = Mid + Side, R = Mid - Side
    this.outL = ctx.createGain();
    this.outL.gain.value = 1;
    this.outR = ctx.createGain();
    this.outR.gain.value = 1;

    // Wire graph
    this.input.connect(this.splitter);

    // Mid branch
    this.splitter.connect(this.lToMid, 0);
    this.splitter.connect(this.rToMid, 1);
    this.lToMid.connect(this.midSum);
    this.rToMid.connect(this.midSum);
    this.midSum.connect(this.midFilter1);
    this.midFilter1.connect(this.midFilter2);

    // Side branch
    this.splitter.connect(this.lToSide, 0);
    this.splitter.connect(this.rToSide, 1);
    this.lToSide.connect(this.sideComp);
    this.rToSide.connect(this.sideComp);
    this.sideComp.connect(this.sideInvert);

    // Reconstruct Stereo L/R
    this.midFilter2.connect(this.outL);
    this.sideComp.connect(this.outL);
    this.midFilter2.connect(this.outR);
    this.sideInvert.connect(this.outR);

    this.outL.connect(this.merger, 0, 0);
    this.outR.connect(this.merger, 0, 1);
    this.merger.connect(this.output);

    if (initial) {
      this.update(initial);
    }
  }

  public update(next: VocalReducerSettings): void {
    this.settings = {
      enabled: next.enabled,
      strength: Math.max(0, Math.min(100, next.strength)),
    };

    const now = this.ctx.currentTime;
    const tc = 0.03; // Smooth 30ms time constant to prevent zipper noise or clicks

    if (!this.settings.enabled || this.settings.strength <= 0) {
      this.midFilter1.gain.setTargetAtTime(0, now, tc);
      this.midFilter2.gain.setTargetAtTime(0, now, tc);
      this.sideComp.gain.setTargetAtTime(1, now, tc);
      return;
    }

    const ratio = this.settings.strength / 100;
    const gain1Db = -30 * ratio; // 100% -> -30 dB at 850 Hz
    const gain2Db = -24 * ratio; // 100% -> -24 dB at 2600 Hz
    const sideBoost = 1 + 0.2 * ratio; // 100% -> 1.2 stereo compensation

    this.midFilter1.gain.setTargetAtTime(gain1Db, now, tc);
    this.midFilter2.gain.setTargetAtTime(gain2Db, now, tc);
    this.sideComp.gain.setTargetAtTime(sideBoost, now, tc);
  }

  public getSettings(): VocalReducerSettings {
    return { ...this.settings };
  }

  public dispose(): void {
    const nodes: AudioNode[] = [
      this.input,
      this.splitter,
      this.lToMid,
      this.rToMid,
      this.midSum,
      this.midFilter1,
      this.midFilter2,
      this.lToSide,
      this.rToSide,
      this.sideComp,
      this.sideInvert,
      this.outL,
      this.outR,
      this.merger,
      this.output,
    ];
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
  }
}
