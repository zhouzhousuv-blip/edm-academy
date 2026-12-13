import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams, loadSamplerSafe } from './types';

export const acousticGuitarPlugin: InstrumentPlugin = {
  id: 'acoustic-guitar',
  meta: INSTRUMENT_MAP['acoustic-guitar'],
  iconId: 'acoustic-guitar',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'guitar-acoustic',
    urls: {
      G2: 'G2.mp3',
      'F#3': 'Fs3.mp3',
      C4: 'C4.mp3',
      C5: 'C5.mp3',
    },
  },
  bpm: 126,
  durationSec: (60 / 126) * 16, // 4 bars @ 126 BPM = 7.62s
  defaultParams: {
    cutoffHz: 6200,
    attackDecay: 0.25,
    reverbWet: 0.22,
    spread: 14,
    sidechainDepth: 0,
  },
  tuningLabels: {
    attackDecayLabel: '延音 / 扫弦干脆度',
    attackDecayHint: '越小扫弦越紧致利落，越大箱体共鸣越悠长',
    spreadHint: '控制双轨吉他般的轻度合唱宽广感',
  },
  async buildRig({ sidechainBus, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

    const reverb = new Tone.Reverb({ decay: 1.5, wet: params.reverbWet }).connect(
      sidechainBus.input
    );
    const chorus = new Tone.Chorus({
      frequency: 1.2,
      delayTime: 2.2,
      depth: 0.14,
      wet: Math.min(0.4, params.spread / 120),
    })
      .start()
      .connect(reverb);
    const bodyEq = new Tone.EQ3({
      low: 0.5,
      mid: -2,
      high: 0.5,
      lowFrequency: 220,
      highFrequency: 4500,
    }).connect(chorus);
    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 95,
      rolloff: -12,
    }).connect(bodyEq);
    const toneFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
    }).connect(highpass);

    disposables.push(toneFilter, highpass, bodyEq, chorus, reverb);

    // Guitar MP3 samples peak near -3.4 dBFS; with 5-6 stacked strings + rapid 8th-note strums,
    // keep generous headroom (-13 dB) and crisp 0.42s release so mobile speakers never clip.
    const sampler = await loadSamplerSafe({
      folder: 'guitar-acoustic',
      urls: this.sampleConfig!.urls,
      attack: 0.004,
      release: 0.42,
      volume: -13,
    });

    if (isCancelled()) {
      sampler?.dispose();
      return { disposables, applyTuning: () => {}, usedFallback: !sampler };
    }

    let usedFallback = false;
    let pluckPool: Tone.PluckSynth[] = [];
    let stringCursor = 0;

    if (sampler) {
      sampler.connect(toneFilter);
      disposables.push(sampler);
    } else {
      usedFallback = true;
      // 6-voice PluckSynth pool mimicking a 6-string acoustic guitar
      for (let i = 0; i < 6; i++) {
        const s = new Tone.PluckSynth({
          attackNoise: 0.85,
          dampening: 3200,
          resonance: 0.92,
          volume: -13,
        }).connect(toneFilter);
        pluckPool.push(s);
        disposables.push(s);
      }
    }

    // Avicii "Wake Me Up" syncopated G-major folk strumming: G -> D -> Em -> C
    // Each chord note staggered by 18ms - 25ms (down-strum low->high, up-strum high->low)
    const chords: Array<{ bar: number; strings: string[] }> = [
      { bar: 0, strings: ['G2', 'B2', 'D3', 'G3', 'B3', 'G4'] }, // G
      { bar: 1, strings: ['D3', 'A3', 'D4', 'F#4', 'A4'] },      // D
      { bar: 2, strings: ['E2', 'B2', 'E3', 'G3', 'B3', 'E4'] }, // Em
      { bar: 3, strings: ['C3', 'E3', 'G3', 'C4', 'E4'] },       // C
    ];

    const strumPattern: Array<{ beat: string; down: boolean; vel: number; dur: string; spreadMs: number }> = [
      { beat: '0:0', down: true, vel: 0.66, dur: '4n', spreadMs: 22 },
      { beat: '1:0', down: true, vel: 0.56, dur: '8n', spreadMs: 19 },
      { beat: '1:2', down: false, vel: 0.52, dur: '8n', spreadMs: 20 },
      { beat: '2:2', down: false, vel: 0.62, dur: '8n.', spreadMs: 24 },
      { beat: '3:0', down: true, vel: 0.58, dur: '8n', spreadMs: 18 },
      { beat: '3:2', down: false, vel: 0.5, dur: '8n', spreadMs: 21 },
    ];

    const events: Array<{
      time: string;
      strings: string[];
      down: boolean;
      vel: number;
      dur: string;
      spreadSec: number;
    }> = [];

    chords.forEach(({ bar, strings }) => {
      strumPattern.forEach((step) => {
        events.push({
          time: `${bar}:${step.beat}`,
          strings,
          down: step.down,
          vel: step.vel,
          dur: step.dur,
          spreadSec: step.spreadMs / 1000,
        });
      });
    });

    const part = new Tone.Part((time, v) => {
      const ordered = v.down ? v.strings : [...v.strings].reverse();
      ordered.forEach((note, idx) => {
        // 18ms - 25ms staggered trigger per string
        const noteTime = time + idx * v.spreadSec;
        const noteVel = Math.max(0.32, Math.min(0.72, v.vel - idx * 0.03));
        if (sampler) {
          sampler.triggerAttackRelease(note, v.dur, noteTime, noteVel);
        } else if (pluckPool.length > 0) {
          const voice = pluckPool[stringCursor % pluckPool.length];
          stringCursor++;
          voice.triggerAttack(note, noteTime);
        }
      });
    }, events).start(0);
    disposables.push(part);

    const applyTuning = (next: InstrumentTuningParams) => {
      toneFilter.frequency.rampTo(Math.max(400, Math.min(12000, next.cutoffHz)), 0.04);
      reverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.04);
      const spreadNorm = Math.max(0, Math.min(1, next.spread / 80));
      chorus.depth = 0.06 + spreadNorm * 0.4;
      chorus.wet.rampTo(spreadNorm * 0.45, 0.04);
      sidechainBus.setDepth(next.sidechainDepth);

      if (sampler) {
        sampler.release = 0.18 + next.attackDecay * 0.78;
      }
      if (pluckPool.length > 0) {
        const damp = Math.max(1200, Math.min(7000, next.cutoffHz * 0.7));
        const res = Math.min(0.95, 0.85 + next.attackDecay * 0.08);
        pluckPool.forEach((p) => {
          p.dampening = damp;
          p.resonance = res;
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
