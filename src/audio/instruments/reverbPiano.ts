import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { detectDeviceCapability } from '../../utils/deviceCapability';
import { InstrumentPlugin, InstrumentTuningParams, loadSamplerSafe } from './types';

export const reverbPianoPlugin: InstrumentPlugin = {
  id: 'reverb-piano',
  meta: INSTRUMENT_MAP['reverb-piano'],
  iconId: 'reverb-piano',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'piano',
    urls: {
      C3: 'C3.mp3',
      'F#3': 'Fs3.mp3',
      C4: 'C4.mp3',
      C5: 'C5.mp3',
    },
  },
  bpm: 90,
  durationSec: (60 / 90) * 16, // 4 bars @ 90 BPM = 10.67s
  defaultParams: {
    cutoffHz: 2600,
    attackDecay: 0.02,
    reverbWet: 0.52,
    spread: 20,
    sidechainDepth: 0,
  },
  tuningLabels: {
    attackDecayLabel: '起音 / 触键柔度',
    attackDecayHint: '越小琴键敲击越清脆，越大音头越梦幻柔和',
    spreadHint: '控制合唱空间厚度与立体声扩散',
  },
  async buildRig({ sidechainBus, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];
    const { isMobile } = detectDeviceCapability();

    const reverb = new Tone.Reverb({
      decay: isMobile ? 2.8 : 4.8,
      wet: params.reverbWet,
    }).connect(sidechainBus.input);
    const delay = new Tone.FeedbackDelay({
      delayTime: '8n',
      feedback: 0.22,
      wet: 0.22,
    }).connect(reverb);
    const chorus = new Tone.Chorus({
      frequency: 1.5,
      delayTime: 2.5,
      depth: 0.2,
      wet: Math.min(0.65, params.spread / 100),
    })
      .start()
      .connect(delay);
    const lowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
    }).connect(chorus);

    disposables.push(lowpass, chorus, delay, reverb);

    const sampler = await loadSamplerSafe({
      folder: 'piano',
      urls: this.sampleConfig!.urls,
      attack: Math.max(0.002, params.attackDecay * 0.35),
      release: 2.2,
      volume: -3,
    });

    if (isCancelled()) {
      sampler?.dispose();
      return { disposables, applyTuning: () => {}, usedFallback: !sampler };
    }

    let usedFallback = false;
    let triggerNote: (note: string | string[], dur: string, time: number, vel: number) => void;
    let fallbackSynth: Tone.PolySynth<Tone.FMSynth> | null = null;

    if (sampler) {
      sampler.connect(lowpass);
      disposables.push(sampler);
      triggerNote = (note, dur, time, vel) => {
        sampler.triggerAttackRelease(note, dur, time, vel);
      };
    } else {
      usedFallback = true;
      fallbackSynth = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 2,
        modulationIndex: 3.5,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.005, decay: 1.4, sustain: 0.12, release: 1.8 },
        modulation: { type: 'triangle' },
        modulationEnvelope: { attack: 0.002, decay: 0.14, sustain: 0.04, release: 0.2 },
        volume: -8,
      }).connect(lowpass);
      disposables.push(fallbackSynth);
      triggerNote = (note, dur, time, vel) => {
        fallbackSynth!.triggerAttackRelease(note, dur, time, vel);
      };
    }

    // 90 BPM, A minor (Am -> F -> C -> G): Alan Walker melancholic intro feel
    // Left hand low-octave roots + Right hand expressive velocity-shaped arpeggiated melody (0.65 - 0.85)
    const events: Array<{ time: string; note: string | string[]; dur: string; vel: number }> = [
      // Bar 1: Am
      { time: '0:0:0', note: ['A2', 'E3'], dur: '1m', vel: 0.72 },
      { time: '0:0:0', note: 'A4', dur: '4n.', vel: 0.76 },
      { time: '0:0:2', note: 'E4', dur: '8n', vel: 0.65 },
      { time: '0:1:0', note: 'C5', dur: '4n', vel: 0.82 },
      { time: '0:1:2', note: 'E4', dur: '8n', vel: 0.66 },
      { time: '0:2:0', note: 'E5', dur: '4n.', vel: 0.85 },
      { time: '0:3:0', note: 'D5', dur: '8n', vel: 0.74 },
      { time: '0:3:2', note: 'C5', dur: '8n', vel: 0.7 },

      // Bar 2: F
      { time: '1:0:0', note: ['F2', 'C3'], dur: '1m', vel: 0.72 },
      { time: '1:0:0', note: 'A4', dur: '4n.', vel: 0.78 },
      { time: '1:0:2', note: 'F4', dur: '8n', vel: 0.65 },
      { time: '1:1:0', note: 'C5', dur: '4n', vel: 0.8 },
      { time: '1:2:0', note: 'F5', dur: '4n.', vel: 0.85 },
      { time: '1:3:0', note: 'E5', dur: '8n', vel: 0.75 },
      { time: '1:3:2', note: 'C5', dur: '8n', vel: 0.68 },

      // Bar 3: C
      { time: '2:0:0', note: ['C3', 'G3'], dur: '1m', vel: 0.74 },
      { time: '2:0:0', note: 'E5', dur: '4n.', vel: 0.84 },
      { time: '2:0:2', note: 'G4', dur: '8n', vel: 0.66 },
      { time: '2:1:0', note: 'C5', dur: '4n', vel: 0.78 },
      { time: '2:2:0', note: 'G5', dur: '4n.', vel: 0.85 },
      { time: '2:3:0', note: 'E5', dur: '8n', vel: 0.76 },
      { time: '2:3:2', note: 'D5', dur: '8n', vel: 0.7 },

      // Bar 4: G
      { time: '3:0:0', note: ['G2', 'D3'], dur: '1m', vel: 0.72 },
      { time: '3:0:0', note: 'D5', dur: '4n.', vel: 0.82 },
      { time: '3:0:2', note: 'G4', dur: '8n', vel: 0.65 },
      { time: '3:1:0', note: 'B4', dur: '4n', vel: 0.76 },
      { time: '3:2:0', note: 'D5', dur: '4n', vel: 0.8 },
      { time: '3:3:0', note: 'B4', dur: '4n', vel: 0.68 },
    ];

    const part = new Tone.Part((time, v) => {
      triggerNote(v.note, v.dur, time, v.vel);
    }, events).start(0);
    disposables.push(part);

    const applyTuning = (next: InstrumentTuningParams) => {
      lowpass.frequency.rampTo(Math.max(300, Math.min(12000, next.cutoffHz)), 0.04);
      reverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.04);
      const chorusNorm = Math.max(0, Math.min(1, next.spread / 80));
      chorus.depth = 0.08 + chorusNorm * 0.55;
      chorus.wet.rampTo(chorusNorm * 0.65, 0.04);
      sidechainBus.setDepth(next.sidechainDepth);

      const safeAttack = Math.max(0.002, Math.min(0.45, next.attackDecay * 0.35));
      if (sampler) {
        sampler.attack = safeAttack;
        sampler.release = 1.2 + Math.min(2.8, next.attackDecay * 2.2);
      }
      if (fallbackSynth) {
        fallbackSynth.set({
          envelope: {
            attack: safeAttack,
            decay: 0.8 + next.attackDecay * 1.2,
          },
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
