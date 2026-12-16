import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { detectDeviceCapability } from '../../utils/deviceCapability';
import { InstrumentPlugin, InstrumentTuningParams, loadSamplerSafe } from './types';

export const synthPadPlugin: InstrumentPlugin = {
  id: 'synth-pad',
  meta: INSTRUMENT_MAP['synth-pad'],
  iconId: 'synth-pad',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'pad',
    urls: {
      C3: 'C3.mp3',
      G3: 'G3.mp3',
      C4: 'C4.mp3',
      G4: 'G4.mp3',
    },
  },
  bpm: 124,
  durationSec: (60 / 124) * 16, // 4 bars @ 124 BPM
  defaultParams: {
    cutoffHz: 2600,
    attackDecay: 0.32,
    reverbWet: 0.56,
    spread: 42,
    sidechainDepth: 0.35,
  },
  tuningLabels: {
    attackDecayLabel: '渐入柔度（Attack）',
    attackDecayHint: '越小起音越清晰，越大像云雾缓缓漫开包裹声场',
    spreadHint: '控制合唱立体声扩散与暖垫空间厚度',
  },
  async buildRig({ sidechainBus, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];
    const { isMobile } = detectDeviceCapability();

    sidechainBus.setDepth(params.sidechainDepth);
    sidechainBus.setRelease(0.2);

    const reverb = new Tone.Reverb({
      decay: isMobile ? 3.0 : 4.6,
      wet: params.reverbWet,
    }).connect(sidechainBus.input);

    const chorus = new Tone.Chorus({
      frequency: 1.1,
      delayTime: 4.0,
      depth: 0.45,
      wet: Math.min(0.75, Math.max(0.12, params.spread / 95)),
    })
      .start()
      .connect(reverb);

    const lowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
      Q: 0.7,
    }).connect(chorus);

    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 115,
      rolloff: -12,
    }).connect(lowpass);

    disposables.push(highpass, lowpass, chorus, reverb);

    const sampler = await loadSamplerSafe({
      folder: 'pad',
      urls: this.sampleConfig!.urls,
      attack: Math.max(0.02, Math.min(0.85, params.attackDecay)),
      release: 1.25,
      volume: -10,
    });

    if (isCancelled()) {
      sampler?.dispose();
      return { disposables, applyTuning: () => {}, usedFallback: !sampler };
    }

    let usedFallback = false;
    let fallbackPad: Tone.PolySynth<Tone.Synth> | null = null;

    if (sampler) {
      sampler.connect(highpass);
      disposables.push(sampler);
    } else {
      usedFallback = true;
      fallbackPad = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 5, spread: Math.max(12, params.spread) },
        envelope: {
          attack: Math.max(0.04, Math.min(0.9, params.attackDecay)),
          decay: 0.4,
          sustain: 0.84,
          release: 1.2,
        },
        volume: -14,
      }).connect(highpass);
      disposables.push(fallbackPad);
    }

    // Lush 4-bar atmospheric EDM pad progression: Am9 -> Fmaj7 -> Cmaj9 -> G6
    const chordEvents: Array<{ time: string; notes: string[]; dur: string; vel: number }> = [
      { time: '0:0:0', notes: ['A3', 'C4', 'E4', 'B4'], dur: '1m', vel: 0.78 },
      { time: '1:0:0', notes: ['F3', 'A3', 'C4', 'E4'], dur: '1m', vel: 0.78 },
      { time: '2:0:0', notes: ['C4', 'E4', 'G4', 'D5'], dur: '1m', vel: 0.8 },
      { time: '3:0:0', notes: ['G3', 'B3', 'D4', 'E4'], dur: '1m', vel: 0.76 },
    ];

    const part = new Tone.Part((time, v) => {
      if (sampler) {
        sampler.triggerAttackRelease(v.notes, v.dur, time, v.vel);
      } else if (fallbackPad) {
        fallbackPad.triggerAttackRelease(v.notes, v.dur, time, v.vel);
      }
    }, chordEvents).start(0);

    disposables.push(part);

    const applyTuning = (next: InstrumentTuningParams) => {
      lowpass.frequency.rampTo(Math.max(300, Math.min(12000, next.cutoffHz)), 0.05);
      reverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.05);
      chorus.wet.rampTo(Math.min(0.8, Math.max(0.05, next.spread / 95)), 0.05);
      sidechainBus.setDepth(next.sidechainDepth);

      const safeAttack = Math.max(0.02, Math.min(0.9, next.attackDecay));
      if (sampler) {
        sampler.attack = safeAttack;
      } else if (fallbackPad) {
        fallbackPad.set({
          oscillator: { spread: Math.max(8, next.spread) },
          envelope: { attack: safeAttack },
        });
      }
    };

    return { disposables, applyTuning, usedFallback };
  },
};
