import * as Tone from 'tone';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { InstrumentPlugin, InstrumentTuningParams } from './types';

export const riserSnarePlugin: InstrumentPlugin = {
  id: 'riser-snare',
  meta: INSTRUMENT_MAP['riser-snare'],
  iconId: 'riser-snare',
  engineType: 'synth',
  bpm: 128,
  // 4 full bars build-up (7.5s, last beat 3:3:0-4:0:0 is vacuum silence) + 1 bar Drop Impact tail (4:0:0-5:0:0) = 5 bars (9.375s)
  durationSec: (60 / 128) * 20,
  loopEnd: '5m',
  defaultParams: {
    cutoffHz: 9500,
    attackDecay: 0.08,
    reverbWet: 0.35,
    spread: 32,
    sidechainDepth: 0,
  },
  tuningLabels: {
    attackDecayLabel: '军鼓紧致度（Snare Decay）',
    attackDecayHint: '控制滚奏军鼓单次敲击颗粒感：越小越密集犀利',
    spreadHint: '控制扫频合唱张力与高潮撞击宽度',
  },
  async buildRig({ sessionBus, sidechainBus, params }) {
    const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [];

    // 1. White Noise Riser: NoiseSynth -> Resonant Bandpass (Q=2.8, 220Hz -> 9500Hz) -> Chorus -> Reverb
    const riserReverb = new Tone.Reverb({ decay: 2.5, wet: params.reverbWet }).connect(
      sidechainBus.input
    );
    const riserChorus = new Tone.Chorus({
      frequency: 2.2,
      delayTime: 3.0,
      depth: 0.35,
      wet: Math.min(0.65, params.spread / 100),
    })
      .start()
      .connect(riserReverb);
    const riserFilter = new Tone.Filter({
      type: 'bandpass',
      frequency: 220,
      Q: 2.8,
    }).connect(riserChorus);
    const riserNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.15, decay: 0.1, sustain: 1, release: 0.04 },
      volume: -14,
    }).connect(riserFilter);

    // 2. Two-octave Pitch Riser (C3 -> C5)
    const pitchRiser = new Tone.Synth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.15, decay: 0.1, sustain: 0.85, release: 0.05 },
      volume: -17,
    }).connect(riserChorus);

    // 3. Snare Roll: MembraneSynth (190Hz) + Bandpass 1500–4500Hz NoiseSynth
    const snareHp = new Tone.Filter(1500, 'highpass').connect(riserReverb);
    const snareLp = new Tone.Filter(4500, 'lowpass').connect(snareHp);
    const snareNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: params.attackDecay, sustain: 0, release: 0.03 },
      volume: -10,
    }).connect(snareLp);

    const snareBody = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 1.4,
      envelope: { attack: 0.001, decay: 0.075, sustain: 0, release: 0.03 },
      volume: -10,
    }).connect(sessionBus);

    // 4. Final Drop Impact at 4:0:0 (after 1-beat vacuum silence 3:3:0 -> 4:0:0)
    const impactDist = new Tone.Distortion(0.15).connect(sessionBus);
    const dropKick = new Tone.MembraneSynth({
      pitchDecay: 0.055,
      octaves: 7,
      envelope: { attack: 0.001, decay: 0.55, sustain: 0.02, release: 0.45 },
      volume: -1,
    }).connect(impactDist);

    const crashFilter = new Tone.Filter(3200, 'highpass').connect(riserReverb);
    const dropCrash = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.004, decay: 1.15, sustain: 0, release: 0.5 },
      volume: -10,
    }).connect(crashFilter);

    disposables.push(
      riserReverb,
      riserChorus,
      riserFilter,
      riserNoise,
      pitchRiser,
      snareHp,
      snareLp,
      snareNoise,
      snareBody,
      impactDist,
      dropKick,
      crashFilter,
      dropCrash
    );

    const peakCutoff = () => Math.max(1800, Math.min(12000, currentParams.cutoffHz));
    let currentParams = { ...params };

    const transport = Tone.getTransport();
    const scheduledIds: number[] = [];

    // Schedule 4-bar sweep climaxing cleanly right before the 1-beat pre-drop silence (3:3:0 = 7.03125s)
    // Uses repeating transport.schedule() so every loop iteration sweeps and drops identically
    scheduledIds.push(
      transport.schedule((time) => {
        riserFilter.frequency.cancelScheduledValues(time);
        riserNoise.volume.cancelScheduledValues(time);
        pitchRiser.frequency.cancelScheduledValues(time);

        riserNoise.triggerAttack(time);
        riserFilter.frequency.setValueAtTime(220, time);
        riserFilter.frequency.exponentialRampToValueAtTime(420, time + 3.0);
        riserFilter.frequency.exponentialRampToValueAtTime(peakCutoff(), time + 7.0);

        riserNoise.volume.setValueAtTime(-22, time);
        riserNoise.volume.linearRampToValueAtTime(-7, time + 6.95);

        pitchRiser.triggerAttack('C3', time);
        pitchRiser.frequency.setValueAtTime(Tone.Frequency('C3').toFrequency(), time);
        pitchRiser.frequency.exponentialRampToValueAtTime(
          Tone.Frequency('C5').toFrequency(),
          time + 7.0
        );
      }, 0)
    );

    // Instant vacuum silence on the last beat of bar 4 (3:3:0)
    scheduledIds.push(
      transport.schedule((time) => {
        riserNoise.triggerRelease(time);
        pitchRiser.triggerRelease(time);
      }, '3:3:0')
    );

    // Massive Drop Kick + Impact Crash at bar 5 beat 1 (4:0:0)
    scheduledIds.push(
      transport.schedule((time) => {
        dropKick.triggerAttackRelease('C1', '2n', time);
        dropCrash.triggerAttackRelease('1n', time);
      }, '4:0:0')
    );

    // 4-Bar Accelerating Snare Roll: 4n -> 8n -> 16n -> 32n (stopping cleanly before 3:3:0 silence!)
    const snareEvents: Array<{ time: string; vel: number; pitch: number }> = [];

    // Bar 0: Quarter notes (4n)
    for (let b = 0; b < 4; b++) {
      snareEvents.push({ time: `0:${b}:0`, vel: 0.45 + b * 0.03, pitch: 190 });
    }
    // Bar 1: Eighth notes (8n)
    for (let i = 0; i < 8; i++) {
      const b = Math.floor(i / 2);
      const s = (i % 2) * 2;
      snareEvents.push({ time: `1:${b}:${s}`, vel: 0.56 + i * 0.025, pitch: 196 + i * 2 });
    }
    // Bar 2: Sixteenth notes (16n)
    for (let i = 0; i < 16; i++) {
      const b = Math.floor(i / 4);
      const s = i % 4;
      snareEvents.push({ time: `2:${b}:${s}`, vel: 0.68 + i * 0.015, pitch: 215 + i * 3 });
    }
    // Bar 3 Beats 1–3: Thirty-second notes (32n) crescendo into the 3:3:0 cutoff!
    for (let i = 0; i < 24; i++) {
      const b = Math.floor(i / 8);
      const s = (i % 8) * 0.5;
      snareEvents.push({
        time: `3:${b}:${s}`,
        vel: Math.min(1, 0.78 + i * 0.01),
        pitch: 260 + i * 6,
      });
    }

    const snarePart = new Tone.Part((time, v) => {
      snareNoise.triggerAttackRelease('32n', time, v.vel);
      snareBody.triggerAttackRelease(v.pitch, '32n', time, v.vel);
    }, snareEvents).start(0);

    disposables.push(snarePart, {
      dispose: () => {
        scheduledIds.forEach((id) => {
          try {
            transport.clear(id);
          } catch {
            // ignore
          }
        });
      },
    });

    const applyTuning = (next: InstrumentTuningParams) => {
      currentParams = { ...next };
      riserReverb.wet.rampTo(Math.max(0, Math.min(0.85, next.reverbWet)), 0.04);
      snareNoise.envelope.decay = Math.max(0.02, Math.min(0.22, next.attackDecay));
      const spreadNorm = Math.max(0, Math.min(1, next.spread / 80));
      riserChorus.depth = 0.15 + spreadNorm * 0.55;
      riserChorus.wet.rampTo(spreadNorm * 0.7, 0.04);
      // Adjust live bandpass ceiling if adjusted mid-flight
      const liveCap = Math.max(800, Math.min(12000, next.cutoffHz));
      snareLp.frequency.rampTo(Math.max(2400, Math.min(9000, liveCap * 0.75)), 0.04);
      sidechainBus.setDepth(next.sidechainDepth);
    };

    applyTuning(params);

    return {
      disposables,
      applyTuning,
    };
  },
};
