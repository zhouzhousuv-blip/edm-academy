import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { detectDeviceCapability } from '../../utils/deviceCapability';
import { InstrumentPlugin, InstrumentTuningParams, loadSamplerSafe } from './types';

export const orchestralStringsPlugin: InstrumentPlugin = {
  id: 'orchestral-strings',
  meta: INSTRUMENT_MAP['orchestral-strings'],
  iconId: 'orchestral-strings',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'violin',
    urls: {
      G3: 'G3.mp3',
      C4: 'C4.mp3',
      G4: 'G4.mp3',
      C5: 'C5.mp3',
    },
  },
  bpm: 96,
  durationSec: (60 / 96) * 16, // 4 bars @ 96 BPM = 10.0s
  defaultParams: {
    cutoffHz: 2200,
    attackDecay: 0.45,
    reverbWet: 0.5,
    spread: 40,
    sidechainDepth: 0,
  },
  tuningLabels: {
    attackDecayLabel: '起音弓速（Attack）',
    attackDecayHint: '控制弓弦起音的渐强速度，越大电影铺垫感越强',
    spreadHint: '控制弦乐群奏合唱厚度与宽广厅堂感',
  },
  async buildRig({ sidechainBus, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];
    const { isMobile } = detectDeviceCapability();

    const hallReverb = new Tone.Reverb({
      decay: isMobile ? 2.6 : 4.5,
      wet: params.reverbWet,
    }).connect(sidechainBus.input);
    const chorus = new Tone.Chorus({
      frequency: 1.2,
      delayTime: 3.0,
      depth: 0.4,
      wet: 0.44,
    })
      .start()
      .connect(hallReverb);
    const vibrato = new Tone.Vibrato({
      frequency: 4.5,
      depth: 0.06,
    }).connect(chorus);
    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 65,
      rolloff: -12,
    }).connect(vibrato);
    const warmFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
    }).connect(highpass);

    disposables.push(warmFilter, highpass, vibrato, chorus, hallReverb);

    // Violin samples average -14.5 dBFS; leave clean headroom (-12 dB) for 7-note cinematic chords
    const sampler = await loadSamplerSafe({
      folder: 'violin',
      urls: this.sampleConfig!.urls,
      attack: params.attackDecay,
      release: 1.35,
      volume: -12,
    });

    if (isCancelled()) {
      sampler?.dispose();
      return { disposables, applyTuning: () => {}, usedFallback: !sampler };
    }

    let usedFallback = false;
    let fallbackSynth: Tone.PolySynth<Tone.Synth> | null = null;
    let fallbackCutFilter: Tone.Filter | null = null;
    let triggerChord: (notes: string[], dur: string, time: number, vel: number) => void;

    if (sampler) {
      sampler.connect(warmFilter);
      disposables.push(sampler);
      triggerChord = (notes, dur, time, vel) => {
        sampler.triggerAttackRelease(notes, dur, time, vel);
      };
    } else {
      usedFallback = true;
      fallbackCutFilter = new Tone.Filter({
        type: 'lowpass',
        frequency: 1750,
        rolloff: -24,
      }).connect(warmFilter);
      fallbackSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 5, spread: 28 },
        envelope: { attack: 0.65, decay: 0.4, sustain: 0.85, release: 1.5 },
        volume: -11,
      }).connect(fallbackCutFilter);
      disposables.push(fallbackCutFilter, fallbackSynth);
      triggerChord = (notes, dur, time, vel) => {
        fallbackSynth!.triggerAttackRelease(notes, dur, time, vel);
      };
    }

    // Epic cinematic progression: low cello/bass bed + soaring upper violin harmony swell
    const events: Array<{ time: string; notes: string[]; dur: string; vel: number }> = [
      // Bar 1: Am foundational swell
      { time: '0:0:0', notes: ['A2', 'E3', 'A3', 'C4', 'E4'], dur: '1m', vel: 0.58 },
      { time: '0:2:0', notes: ['A4', 'C5'], dur: '2n', vel: 0.68 },
      // Bar 2: Fmaj7 lifting warmth
      { time: '1:0:0', notes: ['F2', 'C3', 'A3', 'C4', 'F4'], dur: '1m', vel: 0.66 },
      { time: '1:2:0', notes: ['A4', 'E5'], dur: '2n', vel: 0.76 },
      // Bar 3: C grand arrival
      { time: '2:0:0', notes: ['C3', 'G3', 'C4', 'E4', 'G4'], dur: '1m', vel: 0.76 },
      { time: '2:2:0', notes: ['C5', 'G5'], dur: '2n', vel: 0.84 },
      // Bar 4: G heroic crescendo into tension
      { time: '3:0:0', notes: ['G2', 'D3', 'B3', 'D4', 'G4'], dur: '1m', vel: 0.82 },
      { time: '3:2:0', notes: ['B4', 'D5', 'G5'], dur: '2n', vel: 0.9 },
    ];

    const part = new Tone.Part((time, v) => {
      triggerChord(v.notes, v.dur, time, v.vel);
    }, events).start(0);
    disposables.push(part);

    const applyTuning = (next: InstrumentTuningParams) => {
      warmFilter.frequency.rampTo(Math.max(400, Math.min(10000, next.cutoffHz)), 0.05);
      hallReverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.05);
      const spreadNorm = Math.max(0, Math.min(1, next.spread / 80));
      chorus.depth = 0.15 + spreadNorm * 0.55;
      chorus.wet.rampTo(0.15 + spreadNorm * 0.55, 0.05);
      sidechainBus.setDepth(next.sidechainDepth);

      const safeAttack = Math.max(0.05, Math.min(1.2, next.attackDecay));
      if (sampler) {
        sampler.attack = safeAttack;
      }
      if (fallbackSynth) {
        fallbackSynth.set({
          oscillator: { spread: Math.max(8, next.spread) },
          envelope: { attack: Math.max(0.15, safeAttack) },
        });
      }
    };

    applyTuning(params);

    return {
      disposables,
      applyTuning,
      usedFallback,
    };
  },
};
