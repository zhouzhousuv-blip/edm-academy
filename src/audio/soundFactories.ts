import * as Tone from 'tone';
import { detectDeviceCapability } from '../utils/deviceCapability';
import { loadSamplerSafe } from './instruments/types';

export interface DisposableLike {
  dispose?: () => void;
  stop?: () => void;
}

export interface PianoVoiceHandle {
  trigger: (note: string | string[], dur: string, time: number, vel?: number) => void;
  usedFallback: boolean;
  disposables: DisposableLike[];
}

export interface GuitarVoiceHandle {
  strum: (
    time: number,
    strings: string[],
    options?: { down?: boolean; dur?: string; vel?: number; spreadMs?: number }
  ) => void;
  usedFallback: boolean;
  disposables: DisposableLike[];
}

export interface KickVoiceHandle {
  trigger: (time: number, note?: string, dur?: string, vel?: number) => void;
  disposables: DisposableLike[];
}

export interface SnareVoiceHandle {
  trigger: (time: number, pitchHz?: number, vel?: number) => void;
  disposables: DisposableLike[];
}

export interface SupersawStackHandle {
  triggerChord: (chord: string[], bassNote: string | null, dur: string, time: number, vel?: number) => void;
  triggerLead: (note: string | string[], dur: string, time: number, vel?: number) => void;
  disposables: DisposableLike[];
}

/**
 * Shared Localized Salamander Grand Piano (with automatic FM PolySynth fallback).
 * Routes into `destination` via 2600Hz LP -> subtle Chorus -> Hall Reverb.
 */
export async function createStudioPiano(
  destination: Tone.ToneAudioNode,
  options?: {
    cutoffHz?: number;
    reverbDecay?: number;
    reverbWet?: number;
    volume?: number;
    attack?: number;
    release?: number;
    isCancelled?: () => boolean;
  }
): Promise<PianoVoiceHandle> {
  const disposables: DisposableLike[] = [];

  const { isMobile } = detectDeviceCapability();
  const rawDecay = options?.reverbDecay ?? 4.2;
  const reverb = new Tone.Reverb({
    decay: isMobile ? Math.min(rawDecay, 2.8) : rawDecay,
    wet: options?.reverbWet ?? 0.44,
  }).connect(destination);
  const chorus = new Tone.Chorus({
    frequency: 1.5,
    delayTime: 2.5,
    depth: 0.2,
    wet: 0.2,
  })
    .start()
    .connect(reverb);
  const lowpass = new Tone.Filter({
    type: 'lowpass',
    frequency: options?.cutoffHz ?? 2800,
    rolloff: -12,
  }).connect(chorus);

  disposables.push(lowpass, chorus, reverb);

  const sampler = await loadSamplerSafe({
    folder: 'piano',
    urls: {
      C3: 'C3.mp3',
      'F#3': 'Fs3.mp3',
      C4: 'C4.mp3',
      C5: 'C5.mp3',
    },
    attack: options?.attack ?? 0.006,
    release: options?.release ?? 1.8,
    volume: options?.volume ?? -5,
  });

  if (options?.isCancelled?.()) {
    sampler?.dispose();
    return {
      trigger: () => {},
      usedFallback: !sampler,
      disposables,
    };
  }

  if (sampler) {
    sampler.connect(lowpass);
    disposables.push(sampler);
    return {
      trigger: (note, dur, time, vel = 0.78) => {
        sampler.triggerAttackRelease(note, dur, time, vel);
      },
      usedFallback: false,
      disposables,
    };
  }

  // Graceful FM fallback
  const fm = new Tone.PolySynth(Tone.FMSynth, {
    harmonicity: 2,
    modulationIndex: 3.5,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.005, decay: 1.3, sustain: 0.12, release: 1.6 },
    modulation: { type: 'triangle' },
    modulationEnvelope: { attack: 0.002, decay: 0.14, sustain: 0.04, release: 0.2 },
    volume: (options?.volume ?? -5) - 4,
  }).connect(lowpass);
  disposables.push(fm);

  return {
    trigger: (note, dur, time, vel = 0.78) => {
      fm.triggerAttackRelease(note, dur, time, vel);
    },
    usedFallback: true,
    disposables,
  };
}

/**
 * Shared Localized Acoustic Folk Guitar (with automatic 6-string PluckSynth fallback).
 * Includes authentic 18-24ms staggered strumming helper.
 */
export async function createStudioGuitar(
  destination: Tone.ToneAudioNode,
  options?: {
    volume?: number;
    reverbWet?: number;
    isCancelled?: () => boolean;
  }
): Promise<GuitarVoiceHandle> {
  const disposables: DisposableLike[] = [];

  const reverb = new Tone.Reverb({
    decay: 1.5,
    wet: options?.reverbWet ?? 0.22,
  }).connect(destination);
  const bodyEq = new Tone.EQ3({
    low: 0.5,
    mid: -2,
    high: 0.5,
    lowFrequency: 220,
    highFrequency: 4500,
  }).connect(reverb);
  const highpass = new Tone.Filter({
    type: 'highpass',
    frequency: 95,
    rolloff: -12,
  }).connect(bodyEq);

  disposables.push(highpass, bodyEq, reverb);

  const sampler = await loadSamplerSafe({
    folder: 'guitar-acoustic',
    urls: {
      G2: 'G2.mp3',
      'F#3': 'Fs3.mp3',
      C4: 'C4.mp3',
      C5: 'C5.mp3',
    },
    attack: 0.004,
    release: 0.45,
    volume: (options?.volume ?? -6) - 7,
  });

  if (options?.isCancelled?.()) {
    sampler?.dispose();
    return {
      strum: () => {},
      usedFallback: !sampler,
      disposables,
    };
  }

  if (sampler) {
    sampler.connect(highpass);
    disposables.push(sampler);
    return {
      strum: (time, strings, opts) => {
        const down = opts?.down ?? true;
        const dur = opts?.dur ?? '8n.';
        const vel = Math.min(0.64, (opts?.vel ?? 0.72) * 0.78);
        const spreadSec = (opts?.spreadMs ?? 20) / 1000;
        const ordered = down ? strings : [...strings].reverse();
        ordered.forEach((n, idx) => {
          sampler.triggerAttackRelease(
            n,
            dur,
            time + idx * spreadSec,
            Math.max(0.32, vel - idx * 0.03)
          );
        });
      },
      usedFallback: false,
      disposables,
    };
  }

  // Graceful 6-string PluckSynth pool fallback
  const pool: Tone.PluckSynth[] = [];
  for (let i = 0; i < 6; i++) {
    const s = new Tone.PluckSynth({
      attackNoise: 0.85,
      dampening: 3200,
      resonance: 0.92,
      volume: (options?.volume ?? -6) - 7,
    }).connect(highpass);
    pool.push(s);
    disposables.push(s);
  }
  let cursor = 0;

  return {
    strum: (time, strings, opts) => {
      const down = opts?.down ?? true;
      const spreadSec = (opts?.spreadMs ?? 20) / 1000;
      const ordered = down ? strings : [...strings].reverse();
      ordered.forEach((n, idx) => {
        const voice = pool[cursor % pool.length];
        cursor++;
        voice.triggerAttack(n, time + idx * spreadSec);
      });
    },
    usedFallback: true,
    disposables,
  };
}

/**
 * Shared Pro EDM Kick: MembraneSynth (C1) + 2200Hz HP transient click -> Distortion(0.12).
 */
export function createStudioKick(
  destination: Tone.ToneAudioNode,
  options?: {
    volume?: number;
    decay?: number;
    octaves?: number;
    distortion?: number;
  }
): KickVoiceHandle {
  const dist = new Tone.Distortion(options?.distortion ?? 0.12).connect(destination);
  const body = new Tone.MembraneSynth({
    pitchDecay: 0.032,
    octaves: options?.octaves ?? 6.5,
    oscillator: { type: 'sine' },
    envelope: {
      attack: 0.001,
      decay: options?.decay ?? 0.3,
      sustain: 0.01,
      release: 0.18,
    },
    volume: options?.volume ?? -2,
  }).connect(dist);

  const clickHp = new Tone.Filter(2200, 'highpass').connect(dist);
  const click = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.008 },
    volume: (options?.volume ?? -2) - 12,
  }).connect(clickHp);

  return {
    trigger: (time, note = 'C1', dur = '8n', vel = 1) => {
      body.triggerAttackRelease(note, dur, time, vel);
      click.triggerAttackRelease('64n', time, vel);
    },
    disposables: [dist, body, clickHp, click],
  };
}

/**
 * Shared Pro Triangle Sub Bass (clearly audible on laptop & phone speakers) -> 180Hz LP.
 */
export function createStudioSubBass(
  destination: Tone.ToneAudioNode,
  options?: {
    cutoffHz?: number;
    volume?: number;
  }
): { synth: Tone.MonoSynth; disposables: DisposableLike[] } {
  const lp = new Tone.Filter({
    type: 'lowpass',
    frequency: options?.cutoffHz ?? 180,
    rolloff: -12,
  }).connect(destination);

  const synth = new Tone.MonoSynth({
    oscillator: { type: 'triangle' },
    filter: { type: 'lowpass', frequency: 420, Q: 0.8 },
    envelope: { attack: 0.01, decay: 0.12, sustain: 0.9, release: 0.15 },
    volume: options?.volume ?? -5,
  }).connect(lp);

  return {
    synth,
    disposables: [synth, lp],
  };
}

/**
 * Shared Dual-Layer 7-Voice Supersaw Stack:
 *   Layer 1: 7-voice fatsawtooth (spread 42) -> HP 140Hz -> LP -> Chorus -> PingPongDelay -> Reverb
 *   Layer 2: Low-octave sawtooth MonoSynth (LP 450Hz) for festival thickness
 */
export function createStudioSupersawStack(
  destination: Tone.ToneAudioNode,
  options?: {
    cutoffHz?: number;
    spread?: number;
    reverbDecay?: number;
    reverbWet?: number;
    volume?: number;
    subLayerVolume?: number;
  }
): SupersawStackHandle {
  const reverb = new Tone.Reverb({
    decay: options?.reverbDecay ?? 3.0,
    wet: options?.reverbWet ?? 0.3,
  }).connect(destination);
  const delay = new Tone.PingPongDelay({
    delayTime: '8n',
    feedback: 0.18,
    wet: 0.18,
  }).connect(reverb);
  const chorus = new Tone.Chorus({
    frequency: 2.0,
    delayTime: 3.5,
    depth: 0.38,
    wet: 0.4,
  })
    .start()
    .connect(delay);
  const lp = new Tone.Filter({
    type: 'lowpass',
    frequency: options?.cutoffHz ?? 6200,
    rolloff: -12,
  }).connect(chorus);
  const hp = new Tone.Filter({
    type: 'highpass',
    frequency: 140,
    rolloff: -12,
  }).connect(lp);

  const mainSaw = new Tone.PolySynth(Tone.Synth, {
    oscillator: {
      type: 'fatsawtooth',
      count: 7,
      spread: options?.spread ?? 42,
    },
    envelope: { attack: 0.012, decay: 0.22, sustain: 0.82, release: 0.28 },
    volume: options?.volume ?? -11,
  }).connect(hp);

  const lowLayer = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    filter: { type: 'lowpass', frequency: 450, rolloff: -12, Q: 1.1 },
    filterEnvelope: {
      attack: 0.01,
      decay: 0.18,
      sustain: 0.7,
      release: 0.2,
      baseFrequency: 210,
      octaves: 1.0,
    },
    envelope: { attack: 0.01, decay: 0.18, sustain: 0.82, release: 0.2 },
    volume: options?.subLayerVolume ?? -13,
  }).connect(destination);

  return {
    triggerChord: (chord, bassNote, dur, time, vel = 0.72) => {
      mainSaw.triggerAttackRelease(chord, dur, time, vel);
      if (bassNote) {
        lowLayer.triggerAttackRelease(bassNote, '2n.', time, vel * 0.95);
      }
    },
    triggerLead: (note, dur, time, vel = 0.88) => {
      mainSaw.triggerAttackRelease(note, dur, time, vel);
    },
    disposables: [mainSaw, lowLayer, hp, lp, chorus, delay, reverb],
  };
}

/**
 * Shared Pro 3-Voice Pluck Synth (Alan Walker Force / Kygo clarity) with dotted-8th PingPongDelay.
 */
export function createStudioPluck(
  destination: Tone.ToneAudioNode,
  options?: {
    volume?: number;
    reverbWet?: number;
    delayFeedback?: number;
  }
): { synth: Tone.PolySynth<Tone.MonoSynth>; disposables: DisposableLike[] } {
  const reverb = new Tone.Reverb({
    decay: 2.0,
    wet: options?.reverbWet ?? 0.25,
  }).connect(destination);
  const delay = new Tone.PingPongDelay({
    delayTime: '8n.',
    feedback: options?.delayFeedback ?? 0.28,
    wet: 0.25,
  }).connect(reverb);

  const synth = new Tone.PolySynth(Tone.MonoSynth, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
    filter: { type: 'lowpass', Q: 2.2, rolloff: -12 },
    filterEnvelope: {
      attack: 0.002,
      decay: 0.16,
      sustain: 0.04,
      release: 0.18,
      baseFrequency: 240,
      octaves: 4.2,
    },
    envelope: { attack: 0.002, decay: 0.18, sustain: 0.03, release: 0.16 },
    volume: options?.volume ?? -9,
  }).connect(delay);

  return {
    synth,
    disposables: [synth, delay, reverb],
  };
}

/**
 * Shared Pro Roll Snare: MembraneSynth(190Hz) + Bandpass 1500-4500Hz NoiseSynth.
 */
export function createStudioSnare(
  destination: Tone.ToneAudioNode,
  options?: { volume?: number }
): SnareVoiceHandle {
  const hp = new Tone.Filter(1500, 'highpass').connect(destination);
  const lp = new Tone.Filter(4500, 'lowpass').connect(hp);
  const noise = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.03 },
    volume: options?.volume ?? -9,
  }).connect(lp);

  const body = new Tone.MembraneSynth({
    pitchDecay: 0.02,
    octaves: 1.4,
    envelope: { attack: 0.001, decay: 0.075, sustain: 0, release: 0.03 },
    volume: (options?.volume ?? -9) - 1,
  }).connect(destination);

  return {
    trigger: (time, pitchHz = 190, vel = 0.85) => {
      noise.triggerAttackRelease('32n', time, vel);
      body.triggerAttackRelease(pitchHz, '32n', time, vel);
    },
    disposables: [hp, lp, noise, body],
  };
}
