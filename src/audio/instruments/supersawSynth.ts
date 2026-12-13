import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

export const supersawSynthPlugin: InstrumentPlugin = {
  id: 'supersaw-synth',
  meta: INSTRUMENT_MAP['supersaw-synth'],
  iconId: 'supersaw-synth',
  engineType: 'synth',
  bpm: 128,
  durationSec: (60 / 128) * 16, // 4 bars @ 128 BPM = 7.5s
  nativeSoloSidechain: true,
  defaultParams: {
    cutoffHz: 6800,
    attackDecay: 0.015,
    reverbWet: 0.32,
    spread: 45,
    sidechainDepth: 0.85, // Ducks down to 0.15 gain, bouncing back in 0.18s
  },
  tuningLabels: {
    attackDecayLabel: '起音响应（Attack）',
    attackDecayHint: '越小炸裂冲出越干脆，越大像海浪缓缓涌起',
    spreadHint: '控制 7 声部锯齿波失谐（Detune）与超宽立体声厚度',
  },
  async buildRig({ sidechainBus, params }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

    sidechainBus.setDepth(params.sidechainDepth);
    sidechainBus.setRelease(0.18);

    // FX chain: HP 140Hz -> LP (live cutoff) -> Chorus -> PingPongDelay -> Reverb -> SidechainBus
    const reverb = new Tone.Reverb({ decay: 3.2, wet: params.reverbWet }).connect(
      sidechainBus.input
    );
    const delay = new Tone.PingPongDelay({
      delayTime: '8n',
      feedback: 0.2,
      wet: 0.2,
    }).connect(reverb);
    const chorus = new Tone.Chorus({
      frequency: 2,
      delayTime: 3.5,
      depth: 0.4,
      wet: 0.42,
    })
      .start()
      .connect(delay);
    const lowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
    }).connect(chorus);
    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 140,
      rolloff: -12,
    }).connect(lowpass);

    // Layer 1: 7-voice wide fatsawtooth chord + lead stack
    const mainSaw = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 7, spread: params.spread },
      envelope: { attack: params.attackDecay, decay: 0.22, sustain: 0.84, release: 0.32 },
      volume: -10,
    }).connect(highpass);

    // Layer 2: Low-octave thickness MonoSynth (sawtooth through 450Hz LP)
    const subLayer = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { type: 'lowpass', frequency: 450, rolloff: -12, Q: 1.2 },
      filterEnvelope: {
        attack: 0.01,
        decay: 0.2,
        sustain: 0.7,
        release: 0.2,
        baseFrequency: 220,
        octaves: 1.1,
      },
      envelope: { attack: 0.01, decay: 0.18, sustain: 0.82, release: 0.22 },
      volume: -12,
    }).connect(sidechainBus.input);

    disposables.push(mainSaw, subLayer, highpass, lowpass, chorus, delay, reverb);

    // 128 BPM Festival Anthem Drop (Am -> F -> C -> G): Wide Chords + Soaring Top Melody
    const chordEvents: Array<{ time: string; chord: string[]; bass: string; dur: string }> = [
      { time: '0:0:0', chord: ['A3', 'E4', 'A4', 'C5'], bass: 'A2', dur: '1m' },
      { time: '1:0:0', chord: ['F3', 'C4', 'F4', 'A4'], bass: 'F2', dur: '1m' },
      { time: '2:0:0', chord: ['C4', 'G4', 'C5', 'E5'], bass: 'C3', dur: '1m' },
      { time: '3:0:0', chord: ['G3', 'D4', 'G4', 'B4'], bass: 'G2', dur: '1m' },
    ];

    const leadEvents: Array<{ time: string; note: string; dur: string; vel: number }> = [
      { time: '0:0:0', note: 'E5', dur: '4n.', vel: 0.9 },
      { time: '0:1:2', note: 'E5', dur: '8n', vel: 0.82 },
      { time: '0:2:0', note: 'G5', dur: '4n', vel: 0.92 },
      { time: '0:3:0', note: 'E5', dur: '4n', vel: 0.86 },

      { time: '1:0:0', note: 'C5', dur: '2n', vel: 0.88 },
      { time: '1:2:0', note: 'D5', dur: '4n', vel: 0.84 },
      { time: '1:3:0', note: 'E5', dur: '4n', vel: 0.9 },

      { time: '2:0:0', note: 'G5', dur: '4n.', vel: 0.94 },
      { time: '2:1:2', note: 'A5', dur: '8n', vel: 0.9 },
      { time: '2:2:0', note: 'C6', dur: '4n', vel: 0.96 },
      { time: '2:3:0', note: 'B5', dur: '4n', vel: 0.9 },

      { time: '3:0:0', note: 'G5', dur: '2n', vel: 0.92 },
      { time: '3:2:0', note: 'E5', dur: '4n', vel: 0.86 },
      { time: '3:3:0', note: 'D5', dur: '4n', vel: 0.84 },
    ];

    const chordPart = new Tone.Part((time, v) => {
      mainSaw.triggerAttackRelease(v.chord, v.dur, time, 0.72);
      subLayer.triggerAttackRelease(v.bass, '2n.', time, 0.8);
    }, chordEvents).start(0);

    const leadPart = new Tone.Part((time, v) => {
      mainSaw.triggerAttackRelease(v.note, v.dur, time, v.vel);
    }, leadEvents).start(0);

    disposables.push(chordPart, leadPart);

    const applyTuning = (next: InstrumentTuningParams) => {
      lowpass.frequency.rampTo(Math.max(450, Math.min(12000, next.cutoffHz)), 0.04);
      reverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.04);
      const safeSpread = Math.max(4, Math.min(80, next.spread));
      const safeAttack = Math.max(0.004, Math.min(0.45, next.attackDecay));
      mainSaw.set({
        oscillator: { spread: safeSpread },
        envelope: { attack: safeAttack },
      });
      chorus.wet.rampTo(Math.min(0.75, 0.15 + (safeSpread / 80) * 0.55), 0.04);
      sidechainBus.setDepth(next.sidechainDepth);
    };

    applyTuning(params);

    return {
      disposables,
      applyTuning,
    };
  },
};
