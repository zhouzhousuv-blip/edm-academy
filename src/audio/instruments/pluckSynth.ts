import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

export const pluckSynthPlugin: InstrumentPlugin = {
  id: 'pluck-synth',
  meta: INSTRUMENT_MAP['pluck-synth'],
  iconId: 'pluck-synth',
  engineType: 'synth',
  bpm: 128,
  durationSec: (60 / 128) * 16, // 4 bars @ 128 BPM = 7.5s
  defaultParams: {
    cutoffHz: 6500,
    attackDecay: 0.16,
    reverbWet: 0.28,
    spread: 22,
    sidechainDepth: 0,
  },
  tuningLabels: {
    attackDecayLabel: '拨弦衰减（Filter Decay）',
    attackDecayHint: '控制滤波包络合拢速度：越小颗粒越清脆，越大越饱满',
    spreadHint: '控制 3 声部锯齿失谐宽度与延迟空间感',
  },
  async buildRig({ sidechainBus, params }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

    const reverb = new Tone.Reverb({ decay: 2.2, wet: params.reverbWet }).connect(
      sidechainBus.input
    );
    const delay = new Tone.PingPongDelay({
      delayTime: '8n.',
      feedback: 0.32,
      wet: 0.28,
    }).connect(reverb);
    const masterTrimFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
    }).connect(delay);

    // 3-voice fatsawtooth PolySynth(MonoSynth) with crisp filter envelope
    const pluck = new Tone.PolySynth(Tone.MonoSynth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: params.spread },
      filter: { type: 'lowpass', Q: 2.2, rolloff: -12 },
      filterEnvelope: {
        attack: 0.002,
        decay: params.attackDecay,
        sustain: 0.04,
        release: 0.2,
        baseFrequency: 240,
        octaves: 4.2,
      },
      envelope: {
        attack: 0.002,
        decay: 0.19,
        sustain: 0.03,
        release: 0.18,
      },
      volume: -8,
    }).connect(masterTrimFilter);

    disposables.push(pluck, masterTrimFilter, delay, reverb);

    // 128 BPM Alan Walker "Force" / Kygo bouncy 16th-note arp + melodic hook
    const notes: Array<{ time: string; note: string; vel: number }> = [
      // Bar 1 (Am)
      { time: '0:0:0', note: 'E5', vel: 0.9 },
      { time: '0:0:2', note: 'A5', vel: 0.78 },
      { time: '0:0:3', note: 'C6', vel: 0.86 },
      { time: '0:1:2', note: 'B5', vel: 0.82 },
      { time: '0:2:0', note: 'A5', vel: 0.88 },
      { time: '0:2:2', note: 'E5', vel: 0.72 },
      { time: '0:3:0', note: 'G5', vel: 0.84 },
      { time: '0:3:2', note: 'A5', vel: 0.78 },

      // Bar 2 (F)
      { time: '1:0:0', note: 'F5', vel: 0.9 },
      { time: '1:0:2', note: 'A5', vel: 0.76 },
      { time: '1:0:3', note: 'C6', vel: 0.86 },
      { time: '1:1:2', note: 'E6', vel: 0.92 },
      { time: '1:2:0', note: 'D6', vel: 0.85 },
      { time: '1:2:2', note: 'C6', vel: 0.78 },
      { time: '1:3:0', note: 'A5', vel: 0.8 },
      { time: '1:3:2', note: 'C6', vel: 0.84 },

      // Bar 3 (C)
      { time: '2:0:0', note: 'G5', vel: 0.92 },
      { time: '2:0:2', note: 'C6', vel: 0.8 },
      { time: '2:0:3', note: 'E6', vel: 0.9 },
      { time: '2:1:2', note: 'D6', vel: 0.84 },
      { time: '2:2:0', note: 'C6', vel: 0.88 },
      { time: '2:2:2', note: 'G5', vel: 0.74 },
      { time: '2:3:0', note: 'A5', vel: 0.82 },
      { time: '2:3:2', note: 'C6', vel: 0.8 },

      // Bar 4 (G -> turn around)
      { time: '3:0:0', note: 'B5', vel: 0.9 },
      { time: '3:0:2', note: 'D6', vel: 0.82 },
      { time: '3:0:3', note: 'G6', vel: 0.92 },
      { time: '3:1:2', note: 'E6', vel: 0.86 },
      { time: '3:2:0', note: 'D6', vel: 0.88 },
      { time: '3:2:2', note: 'B5', vel: 0.78 },
      { time: '3:3:0', note: 'G5', vel: 0.82 },
      { time: '3:3:2', note: 'B5', vel: 0.86 },
    ];

    const part = new Tone.Part((time, v) => {
      pluck.triggerAttackRelease(v.note, '16n', time, v.vel);
    }, notes).start(0);
    disposables.push(part);

    const applyTuning = (next: InstrumentTuningParams) => {
      const cutoff = Math.max(350, Math.min(12000, next.cutoffHz));
      masterTrimFilter.frequency.rampTo(cutoff, 0.04);
      reverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.04);

      const safeDecay = Math.max(0.04, Math.min(0.8, next.attackDecay));
      const safeSpread = Math.max(2, Math.min(80, next.spread));
      const baseFreq = Math.max(120, Math.min(1200, cutoff * 0.045));
      const octaves = Math.max(2.0, Math.min(5.2, 2.2 + (cutoff / 12000) * 3.0));

      pluck.set({
        oscillator: { spread: safeSpread },
        filterEnvelope: {
          decay: safeDecay,
          baseFrequency: baseFreq,
          octaves,
        },
        envelope: {
          decay: Math.min(0.9, safeDecay + 0.05),
        },
      });
      sidechainBus.setDepth(next.sidechainDepth);
    };

    applyTuning(params);

    return {
      disposables,
      applyTuning,
    };
  },
};
