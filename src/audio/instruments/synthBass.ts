import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

export const synthBassPlugin: InstrumentPlugin = {
  id: 'synth-bass',
  meta: INSTRUMENT_MAP['synth-bass'],
  iconId: 'synth-bass',
  engineType: 'synth',
  bpm: 128,
  durationSec: (60 / 128) * 16, // 4 bars @ 128 BPM = 7.5s
  nativeSoloSidechain: true,
  defaultParams: {
    cutoffHz: 1150,
    attackDecay: 0.24,
    reverbWet: 0.08,
    spread: 18,
    sidechainDepth: 0.72,
  },
  tuningLabels: {
    attackDecayLabel: '贝斯颗粒收尾（Decay）',
    attackDecayHint: '越短越像弹跳 Pluck Bass，越长越像厚实连音 Saw/Reese Bass',
    spreadHint: '控制双锯齿中低频失谐与微妙立体声颗粒度',
  },
  async buildRig({ sidechainBus, params }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

    sidechainBus.setDepth(params.sidechainDepth);
    sidechainBus.setRelease(0.15);

    // Layer 1: Clean mono Sub foundation (40–125Hz)
    const subLp = new Tone.Filter({
      type: 'lowpass',
      frequency: 125,
      rolloff: -24,
    }).connect(sidechainBus.input);

    const subBass = new Tone.MonoSynth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.005, decay: 0.14, sustain: 0.85, release: 0.12 },
      volume: -6,
    }).connect(subLp);

    // Layer 2: Audible Melodic EDM Saw/Reese Mid-Bass (cuts cleanly through phone speakers)
    const roomReverb = new Tone.Reverb({
      decay: 1.1,
      wet: params.reverbWet,
    }).connect(sidechainBus.input);

    const midChorus = new Tone.Chorus({
      frequency: 1.8,
      delayTime: 2.2,
      depth: 0.24,
      wet: Math.min(0.45, params.spread / 120),
    })
      .start()
      .connect(roomReverb);

    const midLp = new Tone.Filter({
      type: 'lowpass',
      frequency: Math.max(160, Math.min(4800, params.cutoffHz)),
      rolloff: -24,
      Q: 1.6,
    }).connect(midChorus);

    const midHp = new Tone.Filter({
      type: 'highpass',
      frequency: 115,
      rolloff: -24,
    }).connect(midLp);

    const midBass = new Tone.MonoSynth({
      oscillator: {
        type: 'fatsawtooth',
        count: 3,
        spread: Math.max(6, Math.min(45, params.spread)),
      },
      filter: { type: 'lowpass', rolloff: -12, Q: 1.3 },
      filterEnvelope: {
        attack: 0.005,
        decay: Math.max(0.06, Math.min(0.65, params.attackDecay)),
        sustain: 0.42,
        release: 0.12,
        baseFrequency: 185,
        octaves: 1.65,
      },
      envelope: {
        attack: 0.005,
        decay: Math.max(0.08, Math.min(0.65, params.attackDecay)),
        sustain: 0.62,
        release: 0.12,
      },
      volume: -9.5,
    }).connect(midHp);

    disposables.push(subLp, subBass, roomReverb, midChorus, midLp, midHp, midBass);

    // Driving 4-bar Melodic EDM Offbeat + Octave-Bounce Bassline (Am -> F -> C -> G)
    const bassEvents: Array<{ time: string; sub: string; mid: string; dur: string; vel: number }> = [
      // Bar 1: Am (A1/A2 root + A3 octave bounce + E3 fifth)
      { time: '0:0:2', sub: 'A1', mid: 'A2', dur: '8n', vel: 0.92 },
      { time: '0:1:2', sub: 'A1', mid: 'A3', dur: '8n', vel: 0.86 },
      { time: '0:2:2', sub: 'A1', mid: 'A2', dur: '8n', vel: 0.92 },
      { time: '0:3:0', sub: 'A1', mid: 'E3', dur: '16n', vel: 0.8 },
      { time: '0:3:2', sub: 'A1', mid: 'G3', dur: '8n', vel: 0.88 },
      // Bar 2: F
      { time: '1:0:2', sub: 'F1', mid: 'F2', dur: '8n', vel: 0.94 },
      { time: '1:1:2', sub: 'F1', mid: 'F3', dur: '8n', vel: 0.86 },
      { time: '1:2:2', sub: 'F1', mid: 'F2', dur: '8n', vel: 0.92 },
      { time: '1:3:0', sub: 'F1', mid: 'C3', dur: '16n', vel: 0.82 },
      { time: '1:3:2', sub: 'F1', mid: 'F3', dur: '8n', vel: 0.88 },
      // Bar 3: C
      { time: '2:0:2', sub: 'C2', mid: 'C3', dur: '8n', vel: 0.92 },
      { time: '2:1:2', sub: 'C2', mid: 'C4', dur: '8n', vel: 0.84 },
      { time: '2:2:2', sub: 'C2', mid: 'C3', dur: '8n', vel: 0.92 },
      { time: '2:3:0', sub: 'C2', mid: 'G3', dur: '16n', vel: 0.82 },
      { time: '2:3:2', sub: 'C2', mid: 'B3', dur: '8n', vel: 0.88 },
      // Bar 4: G (turnaround fill)
      { time: '3:0:2', sub: 'G1', mid: 'G2', dur: '8n', vel: 0.92 },
      { time: '3:1:2', sub: 'G1', mid: 'G3', dur: '8n', vel: 0.86 },
      { time: '3:2:2', sub: 'G1', mid: 'D3', dur: '8n', vel: 0.88 },
      { time: '3:3:0', sub: 'G1', mid: 'G2', dur: '16n', vel: 0.84 },
      { time: '3:3:2', sub: 'G1', mid: 'G3', dur: '8n', vel: 0.92 },
    ];

    const part = new Tone.Part((time, v) => {
      subBass.triggerAttackRelease(v.sub, v.dur, time, v.vel);
      midBass.triggerAttackRelease(v.mid, v.dur, time, v.vel);
    }, bassEvents).start(0);

    disposables.push(part);

    const applyTuning = (next: InstrumentTuningParams) => {
      midLp.frequency.rampTo(Math.max(160, Math.min(4800, next.cutoffHz)), 0.05);
      roomReverb.wet.rampTo(Math.max(0, Math.min(0.45, next.reverbWet)), 0.05);
      midChorus.wet.rampTo(Math.min(0.5, Math.max(0, next.spread / 120)), 0.05);
      sidechainBus.setDepth(next.sidechainDepth);

      const safeDecay = Math.max(0.06, Math.min(0.75, next.attackDecay));
      midBass.set({
        oscillator: { spread: Math.max(4, Math.min(45, next.spread)) },
        filterEnvelope: { decay: safeDecay },
        envelope: { decay: safeDecay },
      });
    };

    return { disposables, applyTuning, usedFallback: false };
  },
};
