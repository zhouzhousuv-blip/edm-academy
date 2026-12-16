import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { detectDeviceCapability } from '../../utils/deviceCapability';
import { InstrumentPlugin, InstrumentTuningParams, loadSamplerSafe } from './types';

export const vocalChopsPlugin: InstrumentPlugin = {
  id: 'vocal-chops',
  meta: INSTRUMENT_MAP['vocal-chops'],
  iconId: 'vocal-chops',
  engineType: 'sampler',
  sampleConfig: {
    folder: 'vocal',
    urls: {
      C4: 'C4.mp3',
      G4: 'G4.mp3',
      C5: 'C5.mp3',
      G5: 'G5.mp3',
    },
  },
  bpm: 118,
  durationSec: (60 / 118) * 16, // 4 bars @ 118 BPM
  defaultParams: {
    cutoffHz: 6400,
    attackDecay: 0.015,
    reverbWet: 0.38,
    spread: 34,
    sidechainDepth: 0.42,
  },
  tuningLabels: {
    attackDecayLabel: '切片起音利落度（Attack）',
    attackDecayHint: '越小切片越干脆有颗粒感，越大越柔和像空灵女声吟唱',
    spreadHint: '控制人声切片双轨立体声扩散与乒乓回声宽度',
  },
  async buildRig({ sidechainBus, params, isCancelled }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];
    const { isMobile } = detectDeviceCapability();

    sidechainBus.setDepth(params.sidechainDepth);
    sidechainBus.setRelease(0.18);

    // Classic EDM Vocal Chop FX chain: HP 240Hz -> Presence EQ -> LP -> Chorus -> PingPongDelay -> Reverb -> SidechainBus
    const reverb = new Tone.Reverb({
      decay: isMobile ? 2.4 : 3.4,
      wet: params.reverbWet,
    }).connect(sidechainBus.input);

    const delay = new Tone.PingPongDelay({
      delayTime: '8n.',
      feedback: 0.28,
      wet: 0.26,
    }).connect(reverb);

    const chorus = new Tone.Chorus({
      frequency: 2.1,
      delayTime: 3.0,
      depth: 0.36,
      wet: Math.min(0.7, Math.max(0.1, params.spread / 90)),
    })
      .start()
      .connect(delay);

    const lowpass = new Tone.Filter({
      type: 'lowpass',
      frequency: params.cutoffHz,
      rolloff: -12,
    }).connect(chorus);

    const presence = new Tone.EQ3({
      low: -2,
      mid: 2.5,
      high: 3.5,
      lowFrequency: 350,
      highFrequency: 2800,
    }).connect(lowpass);

    const highpass = new Tone.Filter({
      type: 'highpass',
      frequency: 240,
      rolloff: -12,
    }).connect(presence);

    disposables.push(highpass, presence, lowpass, chorus, delay, reverb);

    const sampler = await loadSamplerSafe({
      folder: 'vocal',
      urls: this.sampleConfig!.urls,
      attack: Math.max(0.004, Math.min(0.2, params.attackDecay)),
      release: 0.16,
      volume: -3.5,
    });

    if (isCancelled()) {
      sampler?.dispose();
      return { disposables, applyTuning: () => {}, usedFallback: !sampler };
    }

    let usedFallback = false;
    let fallbackSynth: Tone.PolySynth<Tone.Synth> | null = null;

    if (sampler) {
      sampler.connect(highpass);
      disposables.push(sampler);
    } else {
      usedFallback = true;
      const formant = new Tone.Filter({
        type: 'bandpass',
        frequency: 1450,
        Q: 2.2,
      }).connect(highpass);
      fallbackSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
        envelope: { attack: 0.012, decay: 0.14, sustain: 0.52, release: 0.15 },
        volume: -10,
      }).connect(formant);
      disposables.push(formant, fallbackSynth);
    }

    // Subtle warm pad bed so the chopped vocal hook feels instantly like a real Tropical / Future Bass Drop
    const bedLp = new Tone.Filter({ type: 'lowpass', frequency: 1400, rolloff: -12 }).connect(
      sidechainBus.input
    );
    const bedPad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.08, decay: 0.3, sustain: 0.72, release: 0.45 },
      volume: -21,
    }).connect(bedLp);
    disposables.push(bedLp, bedPad);

    const bedChords: Array<{ time: string; notes: string[] }> = [
      { time: '0:0:0', notes: ['A3', 'C4', 'E4'] },
      { time: '1:0:0', notes: ['F3', 'A3', 'C4'] },
      { time: '2:0:0', notes: ['C4', 'E4', 'G4'] },
      { time: '3:0:0', notes: ['G3', 'B3', 'D4'] },
    ];
    const bedPart = new Tone.Part((time, v) => {
      bedPad.triggerAttackRelease(v.notes, '2n.', time, 0.55);
    }, bedChords).start(0);
    disposables.push(bedPart);

    // Syncopated catchy Kygo / Marshmello-style pitched vocal chop hook (high bright C5–A5 register)
    const chopEvents: Array<{ time: string; note: string; dur: string; vel: number }> = [
      // Bar 1 (Am)
      { time: '0:0:0', note: 'E5', dur: '16n', vel: 0.92 },
      { time: '0:0:3', note: 'G5', dur: '16n', vel: 0.88 },
      { time: '0:1:2', note: 'A5', dur: '8n', vel: 0.95 },
      { time: '0:2:2', note: 'G5', dur: '16n', vel: 0.86 },
      { time: '0:3:0', note: 'E5', dur: '8n', vel: 0.9 },
      // Bar 2 (F)
      { time: '1:0:0', note: 'C5', dur: '16n', vel: 0.88 },
      { time: '1:0:3', note: 'D5', dur: '16n', vel: 0.86 },
      { time: '1:1:2', note: 'E5', dur: '8n', vel: 0.94 },
      { time: '1:2:2', note: 'G5', dur: '16n', vel: 0.9 },
      { time: '1:3:1', note: 'E5', dur: '16n', vel: 0.85 },
      // Bar 3 (C)
      { time: '2:0:0', note: 'G5', dur: '16n', vel: 0.94 },
      { time: '2:0:3', note: 'A5', dur: '16n', vel: 0.92 },
      { time: '2:1:2', note: 'C6', dur: '8n', vel: 0.96 },
      { time: '2:2:2', note: 'A5', dur: '16n', vel: 0.88 },
      { time: '2:3:0', note: 'G5', dur: '8n', vel: 0.9 },
      // Bar 4 (G)
      { time: '3:0:0', note: 'D5', dur: '16n', vel: 0.88 },
      { time: '3:0:3', note: 'E5', dur: '16n', vel: 0.9 },
      { time: '3:1:2', note: 'G5', dur: '8n', vel: 0.94 },
      { time: '3:2:2', note: 'E5', dur: '16n', vel: 0.86 },
      { time: '3:3:0', note: 'D5', dur: '16n', vel: 0.84 },
      { time: '3:3:2', note: 'C5', dur: '16n', vel: 0.82 },
    ];

    const chopPart = new Tone.Part((time, v) => {
      if (sampler) {
        sampler.triggerAttackRelease(v.note, v.dur, time, v.vel);
      } else if (fallbackSynth) {
        fallbackSynth.triggerAttackRelease(v.note, v.dur, time, v.vel);
      }
    }, chopEvents).start(0);

    disposables.push(chopPart);

    const applyTuning = (next: InstrumentTuningParams) => {
      lowpass.frequency.rampTo(Math.max(400, Math.min(12000, next.cutoffHz)), 0.05);
      reverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.05);
      chorus.wet.rampTo(Math.min(0.8, Math.max(0.05, next.spread / 90)), 0.05);
      sidechainBus.setDepth(next.sidechainDepth);

      const safeAttack = Math.max(0.004, Math.min(0.25, next.attackDecay));
      if (sampler) {
        sampler.attack = safeAttack;
      } else if (fallbackSynth) {
        fallbackSynth.set({ envelope: { attack: safeAttack } });
      }
    };

    return { disposables, applyTuning, usedFallback };
  },
};
