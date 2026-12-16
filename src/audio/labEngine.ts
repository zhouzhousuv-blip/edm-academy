import * as Tone from 'tone';
import {
  BassPatternId,
  CHORD_VOICINGS,
  DrumTrackId,
  GENRE_PRESETS,
  IntroStyleId,
  LabGenreDraft,
  LabStepId,
  LEAD_TIMBRE_INSTRUMENT_MAP,
  LeadTimbreId,
  PadStyleId,
} from '../data/labPresets';
import { InstrumentId } from '../types/edm';
import { detectDeviceCapability } from '../utils/deviceCapability';
import { audioEngine } from './audioEngine';
import { loadSamplerSafe } from './instruments/types';
import { createSessionBus, fadeOutAndDisposeSession } from './masterBus';
import { getDecodedFolderBuffers, SAMPLE_PACK_MANIFEST } from './sampleCache';
import {
  createStudioGuitar,
  createStudioKick,
  createStudioPiano,
  createStudioSnare,
  DisposableLike,
  GuitarVoiceHandle,
  KickVoiceHandle,
  PianoVoiceHandle,
  SnareVoiceHandle,
} from './soundFactories';

export type LabPlayMode = 'idle' | 'step-loop' | 'full-8bar';
export type LabTimelinePhase = 'intro' | 'buildup' | 'breath' | 'drop' | null;

export interface LabVisualState {
  mode: LabPlayMode;
  drumStep: number | null; // 0..15
  melodyStep: number | null; // 0..15
  chordIndex: number | null; // 0..3
  phase: LabTimelinePhase;
  globalTick: number | null; // 0..31 (step-loop) or 0..127 (full-8bar)
}

type VisualListener = (state: LabVisualState) => void;

const IDLE_VISUAL: LabVisualState = {
  mode: 'idle',
  drumStep: null,
  melodyStep: null,
  chordIndex: null,
  phase: null,
  globalTick: null,
};

let visualState: LabVisualState = { ...IDLE_VISUAL };
const visualListeners = new Set<VisualListener>();

function emitVisual(next: LabVisualState) {
  visualState = next;
  visualListeners.forEach((fn) => fn(next));
}

export function subscribeLabVisuals(listener: VisualListener): () => void {
  visualListeners.add(listener);
  listener(visualState);
  return () => {
    visualListeners.delete(listener);
  };
}

export function getLabVisualState(): LabVisualState {
  return visualState;
}

/**
 * Exact 0..1 musical playhead ratio read from Tone.Transport.ticks (zero drift across BPM changes).
 * - In step-loop: loops smoothly 0..1 over 2 bars (8 beats).
 * - In full-8bar: sweeps smoothly 0..1 over 8 bars (32 beats).
 */
export function getLabTimelineProgress(): { mode: LabPlayMode; ratio: number } {
  const playback = audioEngine.getState();
  if (!playback.isPlaying && !playback.isPaused) {
    return { mode: 'idle', ratio: 0 };
  }
  const transport = Tone.getTransport();
  const ppq = transport.PPQ || 192;

  if (playback.sourceKind === 'lab-switches') {
    const loopTicks = ppq * 8; // 2 bars
    const raw = ((transport.ticks % loopTicks) + loopTicks) % loopTicks;
    return { mode: 'step-loop', ratio: Math.max(0, Math.min(1, raw / loopTicks)) };
  }

  if (playback.sourceKind === 'lab-climax') {
    const fullTicks = ppq * 32; // 8 bars total visual timeline
    const offsetTicks = (fullStartTickOffset / 128) * fullTicks;
    const clamped = Math.max(0, Math.min(fullTicks, offsetTicks + transport.ticks));
    return { mode: 'full-8bar', ratio: clamped / fullTicks };
  }

  return { mode: 'idle', ratio: 0 };
}

// ---- Live Mutable State for Seamless Real-Time Editing ----

let liveDraft: LabGenreDraft | null = null;
let liveStep: LabStepId = 'drums';
let activeMode: LabPlayMode = 'idle';
let fullStartTickOffset = 0; // 0 for Intro (Bar 1), 32 for Build-up (Bar 3)
let labRequestToken = 0;

function dedupeInstruments(ids: InstrumentId[]): InstrumentId[] {
  return Array.from(new Set(ids));
}

function computeActiveInstruments(
  draft: LabGenreDraft,
  mode: LabPlayMode,
  step: LabStepId,
  phase: LabTimelinePhase
): InstrumentId[] {
  const leadInst: InstrumentId =
    LEAD_TIMBRE_INSTRUMENT_MAP[draft.leadTimbre ?? 'supersaw'] ?? 'supersaw-synth';
  const introStyle = GENRE_PRESETS[draft.genreKey].introStyle;

  if (mode === 'full-8bar') {
    if (phase === 'intro') {
      if (introStyle === 'acoustic-guitar') {
        return dedupeInstruments(['acoustic-guitar', 'synth-pad', leadInst]);
      }
      if (introStyle === 'piano-strings') {
        return dedupeInstruments(['reverb-piano', 'orchestral-strings', 'synth-pad', leadInst]);
      }
      return dedupeInstruments(['reverb-piano', 'synth-pad', leadInst]);
    }
    if (phase === 'buildup') {
      const list: InstrumentId[] = ['synth-pad', 'riser-snare'];
      if (introStyle === 'piano-strings') list.push('orchestral-strings');
      if (draft.layers.riser) list.push(leadInst);
      return dedupeInstruments(list);
    }
    if (phase === 'breath') return [];
  }
  if (mode === 'step-loop' && step === 'drums') {
    return ['kick-sub', 'clap-snare', 'hi-hat'];
  }
  if (mode === 'step-loop' && step === 'melody') {
    return dedupeInstruments(['kick-sub', leadInst, 'synth-bass', 'synth-pad']);
  }
  const list: InstrumentId[] = [];
  if (draft.layers.drums) list.push('kick-sub', 'clap-snare', 'hi-hat');
  if (draft.layers.bass) list.push('synth-bass');
  if (draft.layers.lead) list.push(leadInst);
  if (draft.layers.pad) list.push('synth-pad');
  if (draft.layers.riser && mode === 'full-8bar') list.push('riser-snare');
  return list.length > 0 ? dedupeInstruments(list) : ['synth-pad'];
}

export function updateLabLiveDraft(draft: LabGenreDraft, activeStep: LabStepId) {
  const prevBpm = liveDraft?.bpm;
  liveDraft = draft;
  liveStep = activeStep;

  const state = audioEngine.getState();
  if (state.sourceKind === 'lab-switches' || state.sourceKind === 'lab-climax') {
    if (prevBpm !== draft.bpm) {
      try {
        Tone.getTransport().bpm.value = draft.bpm;
      } catch {
        // ignore if transport disposed
      }
    }
    audioEngine.updateActiveInstruments(
      computeActiveInstruments(draft, activeMode, activeStep, visualState.phase)
    );
  }
}

// ---- Shared Helpers for Chord / Arp / Sidechain ----

function transposeOctaveUp(note: string): string {
  const match = /^([A-G][b#]?)(-?\d+)$/.exec(note);
  if (!match) return note;
  return `${match[1]}${Number(match[2]) + 1}`;
}

/**
 * Folds any pitch strictly inside the 49–92.5 Hz EDM Sub sweet spot (G1..F#2, MIDI 31..42)
 * so roots and fifths across all chords share consistent chest weight without jumping thin.
 */
function toEdmSubNote(note: string): string {
  let midi = Math.round(Tone.Frequency(note).toMidi());
  while (midi > 42) midi -= 12;
  while (midi < 31) midi += 12;
  return Tone.Frequency(midi, 'midi').toNote();
}

/**
 * Resolves paired Sub + Mid-Bass notes for melodic bass intervals (0 = root, 7 = fifth, 12 = octave):
 * - Mid-Bass anchors from the folded EDM root (G1..F#2) + interval -> stays cleanly inside G1..F#3 (49–185 Hz),
 *   so octave jumps sound punchy & bouncy without colliding with upper leads/pads.
 * - On +12 octave jumps, Sub stays anchored on the low root (gently ducked) so the low-end floor never drops out.
 * - On +7 fifths, Sub follows the fifth folded cleanly back into G1..F#2.
 */
function resolveEdmBassVoices(
  rootNote: string,
  semitoneOffset: 0 | 7 | 12 = 0
): {
  subNote: string;
  midNote: string;
  subVelScale: number;
  midVelScale: number;
} {
  const baseSubNote = toEdmSubNote(rootNote);
  const baseMidi = Math.round(Tone.Frequency(baseSubNote).toMidi());
  const midMidi = baseMidi + semitoneOffset;
  const midNote = Tone.Frequency(midMidi, 'midi').toNote();

  if (semitoneOffset === 12) {
    return {
      subNote: baseSubNote,
      midNote,
      subVelScale: 0.78,
      midVelScale: 0.84,
    };
  }
  if (semitoneOffset === 7) {
    return {
      subNote: toEdmSubNote(midNote),
      midNote,
      subVelScale: 0.9,
      midVelScale: 0.9,
    };
  }
  return {
    subNote: baseSubNote,
    midNote,
    subVelScale: 1.0,
    midVelScale: 0.94,
  };
}

/**
 * Exact Sidechain Envelope per spec:
 * Ducks sidechainBus.gain down to 0.22 within 10ms, then exponentially recovers to 1.0 over 130ms.
 */
function triggerSpecSidechain(gainParam: Tone.Param<'gain'>, time: number) {
  gainParam.cancelScheduledValues(time);
  gainParam.setValueAtTime(1.0, time);
  gainParam.linearRampToValueAtTime(0.22, time + 0.01);
  gainParam.exponentialRampToValueAtTime(1.0, time + 0.14);
}

// ---- Dedicated Lab Drum Voice Builders (Shared by Loop Rig & Audition Previews) ----

interface SimpleDrumHandle {
  trigger: (time: number, vel?: number) => void;
  disposables: DisposableLike[];
}

function createLabClapVoice(destination: Tone.ToneAudioNode): SimpleDrumHandle {
  const rev = new Tone.Reverb({ decay: 0.9, wet: 0.26 }).connect(destination);
  const hp = new Tone.Filter(750, 'highpass').connect(rev);
  const bp = new Tone.Filter({ type: 'bandpass', frequency: 1650, Q: 1.4 }).connect(hp);

  const burstA = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.016, sustain: 0, release: 0.006 },
    volume: -5,
  }).connect(bp);

  const burstB = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.016, sustain: 0, release: 0.006 },
    volume: -6,
  }).connect(bp);

  const burstC = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.008 },
    volume: -5,
  }).connect(bp);

  const tail = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.05 },
    volume: -8,
  }).connect(bp);

  return {
    trigger: (time, vel = 0.9) => {
      // Classic 3-burst micro-staggered EDM handclap + crisp room tail (distinct synths = zero overlap conflict)
      burstA.triggerAttackRelease(0.01, time, vel);
      burstB.triggerAttackRelease(0.01, time + 0.011, vel * 0.92);
      burstC.triggerAttackRelease(0.012, time + 0.022, vel * 0.96);
      tail.triggerAttackRelease(0.09, time + 0.024, vel * 0.85);
    },
    disposables: [rev, hp, bp, burstA, burstB, burstC, tail],
  };
}

function createLabClosedHatVoice(destination: Tone.ToneAudioNode): SimpleDrumHandle {
  const hp = new Tone.Filter(7200, 'highpass').connect(destination);
  const metal = new Tone.MetalSynth({
    harmonicity: 5.1,
    modulationIndex: 32,
    resonance: 4500,
    octaves: 1.5,
    envelope: { attack: 0.001, decay: 0.045, release: 0.015 },
    volume: -16,
  }).connect(hp);

  const tick = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.036, sustain: 0, release: 0.012 },
    volume: -13,
  }).connect(hp);

  return {
    trigger: (time, vel = 0.82) => {
      // Tone.MetalSynth requires 4 args: (frequency, duration, time, velocity)
      metal.triggerAttackRelease(340, '32n', time, vel);
      tick.triggerAttackRelease('32n', time, vel * 0.9);
    },
    disposables: [hp, metal, tick],
  };
}

function createLabOpenHatVoice(destination: Tone.ToneAudioNode): SimpleDrumHandle {
  const hp = new Tone.Filter(6200, 'highpass').connect(destination);
  const metal = new Tone.MetalSynth({
    harmonicity: 5.1,
    modulationIndex: 34,
    resonance: 4800,
    octaves: 1.5,
    envelope: { attack: 0.001, decay: 0.24, release: 0.08 },
    volume: -18,
  }).connect(hp);

  const air = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.002, decay: 0.22, sustain: 0, release: 0.06 },
    volume: -15,
  }).connect(hp);

  return {
    trigger: (time, vel = 0.72) => {
      metal.triggerAttackRelease(280, '8n', time, vel);
      air.triggerAttackRelease('8n', time, vel * 0.88);
    },
    disposables: [hp, metal, air],
  };
}

// ---- One-Shot Sample Player Helper (Polyphonic, Zero Leak, Clean Stop) ----

function triggerOneShotBuffer(
  buffer: AudioBuffer,
  destination: Tone.ToneAudioNode,
  time: number,
  activeSet: Set<Tone.ToneBufferSource>,
  options: {
    gain?: number;
    playbackRate?: number;
    offset?: number;
    duration?: number;
    fadeIn?: number;
    fadeOut?: number;
  } = {}
): Tone.ToneBufferSource {
  const src = new Tone.ToneBufferSource({
    url: buffer,
    playbackRate: options.playbackRate ?? 1,
    fadeIn: options.fadeIn ?? 0,
    fadeOut: options.fadeOut ?? 0.012,
  }).connect(destination);

  activeSet.add(src);
  src.onended = () => {
    activeSet.delete(src);
    try {
      src.dispose();
    } catch {
      // ignore if already disposed
    }
  };

  const gain = options.gain ?? 1;
  const offset = options.offset ?? 0;
  if (options.duration !== undefined) {
    src.start(time, offset, options.duration, gain);
  } else {
    src.start(time, offset, undefined, gain);
  }
  return src;
}

// ---- Studio Sample + Synth Fallback Rig Builder ----

interface LabAudioRig {
  sessionBus: Tone.Gain;
  sidechainBus: Tone.Gain;
  triggerKick: (time: number, vel?: number) => void;
  triggerSnare: (time: number, pitchRatio?: number, vel?: number) => void;
  triggerClap: (time: number, vel?: number) => void;
  triggerClosedHat: (time: number, vel?: number) => void;
  triggerOpenHat: (time: number, vel?: number) => void;
  triggerDropCrash: (time: number, vel?: number) => void;
  triggerLead: (
    pitch: string,
    dur: Tone.Unit.Time,
    time: number,
    vel?: number,
    timbre?: LeadTimbreId
  ) => void;
  triggerBass: (
    note: string,
    dur: Tone.Unit.Time,
    time: number,
    vel?: number,
    style?: 'reese' | 'pluck',
    semitoneOffset?: 0 | 7 | 12
  ) => void;
  triggerPad: (notes: string | string[], dur: Tone.Unit.Time, time: number, vel?: number) => void;
  startRiser: (time: number, sweepDur: number, startProgress?: number) => void;
  stopRiser: (time: number) => void;
  leadFilter: Tone.Filter;
  padFilter: Tone.Filter;
  pianoBed: PianoVoiceHandle | null;
  guitarBed: GuitarVoiceHandle | null;
  triggerStrings: ((notes: string[], dur: Tone.Unit.Time, time: number, vel?: number) => void) | null;
  disposables: DisposableLike[];
}

async function createLabAudioRig(options: {
  introStyle?: IntroStyleId | null;
  isCancelled: () => boolean;
}): Promise<LabAudioRig> {
  // Load localized EDM samples in parallel from memory cache (0ms after first decode, fallback on timeout/failure)
  // Bass uses a dedicated dual-layer EDM synthesizer (pure Sub Bass + Reese/Pluck Mid-Bass) for true studio EDM punch & pitch accuracy.
  const needStrings = options.introStyle === 'piano-strings';
  const [drumBuffers, supersawSampler, padSampler, vocalSampler, pianoLeadSampler, violinSampler, fxBuffers] =
    await Promise.all([
      getDecodedFolderBuffers('drums', SAMPLE_PACK_MANIFEST.drums, 3000),
      loadSamplerSafe({
        folder: 'supersaw',
        urls: SAMPLE_PACK_MANIFEST.supersaw,
        attack: 0.006,
        release: 0.24,
        volume: -8,
        timeoutMs: 3000,
      }),
      loadSamplerSafe({
        folder: 'pad',
        urls: SAMPLE_PACK_MANIFEST.pad,
        attack: 0.018,
        release: 0.42,
        volume: -9,
        timeoutMs: 3000,
      }),
      loadSamplerSafe({
        folder: 'vocal',
        urls: SAMPLE_PACK_MANIFEST.vocal,
        attack: 0.008,
        release: 0.16,
        volume: -4.5,
        timeoutMs: 3000,
      }),
      loadSamplerSafe({
        folder: 'piano',
        urls: SAMPLE_PACK_MANIFEST.piano,
        attack: 0.005,
        release: 1.5,
        volume: -5.5,
        timeoutMs: 3000,
      }),
      needStrings
        ? loadSamplerSafe({
            folder: 'violin',
            urls: SAMPLE_PACK_MANIFEST.violin,
            attack: 0.32,
            release: 1.15,
            volume: -13.5,
            timeoutMs: 3000,
          })
        : Promise.resolve(null),
      getDecodedFolderBuffers('fx', SAMPLE_PACK_MANIFEST.fx, 3000),
    ]);

  const sessionBus = createSessionBus();
  // Dedicated -1 dB hard safety limiter before global MasterBus
  const labLimiter = new Tone.Limiter(-1).connect(sessionBus);
  const drumBus = new Tone.Gain(1).connect(labLimiter);
  const sidechainBus = new Tone.Gain(1).connect(labLimiter);

  const activeOneShots = new Set<Tone.ToneBufferSource>();
  const oneShotCleanup: DisposableLike = {
    dispose: () => {
      activeOneShots.forEach((src) => {
        try {
          src.stop();
          src.dispose();
        } catch {
          // ignore
        }
      });
      activeOneShots.clear();
    },
  };

  const disposables: DisposableLike[] = [
    oneShotCleanup,
    labLimiter,
    drumBus,
    sidechainBus,
  ];

  // If cancelled while loading samples, clean up samplers immediately
  if (options.isCancelled()) {
    supersawSampler?.dispose();
    padSampler?.dispose();
    vocalSampler?.dispose();
    pianoLeadSampler?.dispose();
    violinSampler?.dispose();
    const dummyLeadFilter = new Tone.Filter();
    const dummyPadFilter = new Tone.Filter();
    disposables.push(dummyLeadFilter, dummyPadFilter);
    return {
      sessionBus,
      sidechainBus,
      triggerKick: () => {},
      triggerSnare: () => {},
      triggerClap: () => {},
      triggerClosedHat: () => {},
      triggerOpenHat: () => {},
      triggerDropCrash: () => {},
      triggerLead: () => {},
      triggerBass: () => {},
      triggerPad: () => {},
      startRiser: () => {},
      stopRiser: () => {},
      leadFilter: dummyLeadFilter,
      padFilter: dummyPadFilter,
      pianoBed: null,
      guitarBed: null,
      triggerStrings: null,
      disposables,
    };
  }

  // 1. Drums: Localized CC0 EDM One-Shot Samples (Boochi44/free-drum-samples) + Tone.js Synth Fallback
  const snareRev = new Tone.Reverb({ decay: 0.95, wet: 0.16 }).connect(drumBus);
  const clapRev = new Tone.Reverb({ decay: 0.85, wet: 0.16 }).connect(drumBus);
  disposables.push(snareRev, clapRev);

  let kickFallback: KickVoiceHandle | null = null;
  let snareFallback: SnareVoiceHandle | null = null;
  let clapFallback: SimpleDrumHandle | null = null;
  let chatFallback: SimpleDrumHandle | null = null;
  let ohatFallback: SimpleDrumHandle | null = null;

  const kickBuf = drumBuffers?.kick ?? null;
  const snareBuf = drumBuffers?.snare ?? null;
  const clapBuf = drumBuffers?.clap ?? null;
  const chatBuf = drumBuffers?.chat ?? null;
  const ohatBuf = drumBuffers?.ohat ?? null;
  const crashBuf = drumBuffers?.crash ?? null;

  if (!kickBuf) {
    kickFallback = createStudioKick(drumBus, { volume: -2, decay: 0.28, octaves: 6.2 });
    disposables.push(...kickFallback.disposables);
  }
  if (!snareBuf) {
    snareFallback = createStudioSnare(snareRev, { volume: -6 });
    disposables.push(...snareFallback.disposables);
  }
  if (!clapBuf) {
    clapFallback = createLabClapVoice(drumBus);
    disposables.push(...clapFallback.disposables);
  }
  if (!chatBuf) {
    chatFallback = createLabClosedHatVoice(drumBus);
    disposables.push(...chatFallback.disposables);
  }
  if (!ohatBuf) {
    ohatFallback = createLabOpenHatVoice(drumBus);
    disposables.push(...ohatFallback.disposables);
  }

  const triggerKick = (time: number, vel = 1.0) => {
    if (kickBuf) {
      triggerOneShotBuffer(kickBuf, drumBus, time, activeOneShots, {
        gain: 0.92 * vel,
      });
    } else {
      kickFallback?.trigger(time, 'C1', '8n', vel);
    }
  };

  const triggerSnare = (time: number, pitchRatio = 1.0, vel = 0.9) => {
    if (snareBuf) {
      triggerOneShotBuffer(snareBuf, snareRev, time, activeOneShots, {
        gain: 0.84 * vel,
        playbackRate: pitchRatio,
      });
    } else {
      snareFallback?.trigger(time, 195 * pitchRatio, vel);
    }
  };

  const triggerClap = (time: number, vel = 0.9) => {
    if (clapBuf) {
      triggerOneShotBuffer(clapBuf, clapRev, time, activeOneShots, {
        gain: 0.86 * vel,
      });
    } else {
      clapFallback?.trigger(time, vel);
    }
  };

  const triggerClosedHat = (time: number, vel = 0.85) => {
    if (chatBuf) {
      triggerOneShotBuffer(chatBuf, drumBus, time, activeOneShots, {
        gain: 0.62 * vel,
      });
    } else {
      chatFallback?.trigger(time, vel);
    }
  };

  const triggerOpenHat = (time: number, vel = 0.72) => {
    if (ohatBuf) {
      triggerOneShotBuffer(ohatBuf, drumBus, time, activeOneShots, {
        gain: 0.56 * vel,
      });
    } else {
      ohatFallback?.trigger(time, vel);
    }
  };

  // 2. Multi-Timbre Lead Bus -> SidechainBus (Live switchable during playback: Supersaw / Pluck / Vocal Chops / Reverb Piano)
  const leadReverb = new Tone.Reverb({ decay: 2.2, wet: 0.24 }).connect(sidechainBus);
  const leadDelay = new Tone.PingPongDelay({
    delayTime: '8n',
    feedback: 0.16,
    wet: 0.15,
  }).connect(leadReverb);
  const leadChorus = new Tone.Chorus({
    frequency: 1.8,
    delayTime: 3.2,
    depth: 0.32,
    wet: 0.34,
  })
    .start()
    .connect(leadDelay);
  const leadFilter = new Tone.Filter({
    type: 'lowpass',
    frequency: 6800,
    rolloff: -12,
  }).connect(leadChorus);
  const leadHp = new Tone.Filter({
    type: 'highpass',
    frequency: 180,
    rolloff: -12,
  }).connect(leadFilter);

  // 2a. Supersaw Lead (MIT scribbletune/sampler superSaw + Fatsawtooth Fallback)
  let leadFallback: Tone.PolySynth<Tone.Synth> | null = null;
  if (supersawSampler) {
    supersawSampler.connect(leadHp);
    disposables.push(supersawSampler);
  } else {
    leadFallback = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 5, spread: 36 },
      envelope: { attack: 0.008, decay: 0.16, sustain: 0.68, release: 0.2 },
      volume: -10,
    }).connect(leadHp);
    disposables.push(leadFallback);
  }

  // 2b. Pluck Lead (Crisp 3-voice fatsawtooth filter-envelope pluck -> shared leadFilter/delay/reverb)
  const pluckLead = new Tone.PolySynth(Tone.MonoSynth, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
    filter: { type: 'lowpass', Q: 2.1, rolloff: -12 },
    filterEnvelope: {
      attack: 0.002,
      decay: 0.15,
      sustain: 0.04,
      release: 0.16,
      baseFrequency: 240,
      octaves: 3.9,
    },
    envelope: { attack: 0.002, decay: 0.18, sustain: 0.03, release: 0.15 },
    volume: -8.5,
  }).connect(leadHp);
  disposables.push(pluckLead);

  // 2c. Vocal Chops Lead (Localized FluidR3_GM voice_oohs + presence EQ + formant fallback)
  const vocalPresence = new Tone.EQ3({
    low: -2,
    mid: 2.5,
    high: 3.2,
    lowFrequency: 350,
    highFrequency: 2800,
  }).connect(leadFilter);
  const vocalHp = new Tone.Filter({
    type: 'highpass',
    frequency: 240,
    rolloff: -12,
  }).connect(vocalPresence);
  disposables.push(vocalPresence, vocalHp);

  let vocalFallback: Tone.PolySynth<Tone.Synth> | null = null;
  if (vocalSampler) {
    vocalSampler.connect(vocalHp);
    disposables.push(vocalSampler);
  } else {
    const vocalFormant = new Tone.Filter({
      type: 'bandpass',
      frequency: 1450,
      Q: 2.1,
    }).connect(vocalHp);
    vocalFallback = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
      envelope: { attack: 0.01, decay: 0.14, sustain: 0.48, release: 0.14 },
      volume: -10.5,
    }).connect(vocalFormant);
    disposables.push(vocalFormant, vocalFallback);
  }

  // 2d. Reverberant Piano Lead (Localized Salamander Piano + FM fallback)
  let pianoLeadFallback: Tone.PolySynth<Tone.FMSynth> | null = null;
  if (pianoLeadSampler) {
    pianoLeadSampler.connect(leadFilter);
    disposables.push(pianoLeadSampler);
  } else {
    pianoLeadFallback = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 3.2,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.005, decay: 1.2, sustain: 0.12, release: 1.4 },
      modulation: { type: 'triangle' },
      modulationEnvelope: { attack: 0.002, decay: 0.12, sustain: 0.04, release: 0.2 },
      volume: -9.5,
    }).connect(leadFilter);
    disposables.push(pianoLeadFallback);
  }

  const triggerLead = (
    pitch: string,
    dur: Tone.Unit.Time,
    time: number,
    vel = 0.88,
    timbre: LeadTimbreId = 'supersaw'
  ) => {
    if (timbre === 'pluck') {
      pluckLead.triggerAttackRelease(pitch, '16n', time, vel);
      return;
    }
    if (timbre === 'vocal') {
      const chopDur = dur === '8n.' ? '8n' : dur;
      if (vocalSampler) {
        vocalSampler.triggerAttackRelease(pitch, chopDur, time, vel);
      } else {
        vocalFallback?.triggerAttackRelease(pitch, chopDur, time, vel);
      }
      return;
    }
    if (timbre === 'piano') {
      const pianoDur = dur === '8n.' ? '4n' : dur;
      if (pianoLeadSampler) {
        pianoLeadSampler.triggerAttackRelease(pitch, pianoDur, time, vel * 0.94);
      } else {
        pianoLeadFallback?.triggerAttackRelease(pitch, pianoDur, time, vel * 0.94);
      }
      return;
    }
    if (supersawSampler) {
      supersawSampler.triggerAttackRelease(pitch, dur, time, vel);
    } else {
      leadFallback?.triggerAttackRelease(pitch, dur, time, vel);
    }
  };

  // 3. Dual-Layer EDM Synth Bass -> SidechainBus:
  //    Layer A: Pure Sine Sub Bass locked to the 49–87 Hz EDM sweet spot (G1..F2) for clean chest weight
  //    Layer B: Detuned Reese / Saw-Pluck Mid-Bass (115 Hz HP crossover + -24 dB/oct dynamic LP) for punch & speaker clarity
  const bassBus = new Tone.Gain(0.95).connect(sidechainBus);
  const subLp = new Tone.Filter({
    type: 'lowpass',
    frequency: 120,
    rolloff: -24,
    Q: 0.6,
  }).connect(bassBus);
  const subBassSynth = new Tone.MonoSynth({
    oscillator: { type: 'sine' },
    filter: { type: 'lowpass', frequency: 180, Q: 0.5 },
    filterEnvelope: {
      attack: 0.008,
      decay: 0.05,
      sustain: 1,
      release: 0.05,
      baseFrequency: 180,
      octaves: 0,
    },
    envelope: { attack: 0.008, decay: 0.1, sustain: 0.92, release: 0.055 },
    volume: -6.5,
  }).connect(subLp);

  const midHp = new Tone.Filter({
    type: 'highpass',
    frequency: 115,
    rolloff: -24,
    Q: 0.7,
  }).connect(bassBus);
  const midBassSynth = new Tone.MonoSynth({
    oscillator: { type: 'fatsawtooth', count: 2, spread: 14 },
    filter: { type: 'lowpass', rolloff: -24, Q: 1.3 },
    filterEnvelope: {
      attack: 0.006,
      decay: 0.16,
      sustain: 0.36,
      release: 0.06,
      baseFrequency: 165,
      octaves: 1.65,
    },
    envelope: { attack: 0.006, decay: 0.18, sustain: 0.72, release: 0.055 },
    volume: -10.5,
  }).connect(midHp);
  disposables.push(bassBus, subLp, subBassSynth, midHp, midBassSynth);

  let lastBassStyle: 'reese' | 'pluck' | null = null;
  const triggerBass = (
    note: string,
    dur: Tone.Unit.Time,
    time: number,
    vel = 0.86,
    style: 'reese' | 'pluck' = 'reese',
    semitoneOffset: 0 | 7 | 12 = 0
  ) => {
    if (style !== lastBassStyle) {
      lastBassStyle = style;
      if (style === 'reese') {
        midBassSynth.filterEnvelope.baseFrequency = 180;
        midBassSynth.filterEnvelope.octaves = 1.15;
        midBassSynth.filterEnvelope.decay = 0.42;
        midBassSynth.filterEnvelope.sustain = 0.62;
      } else {
        midBassSynth.filterEnvelope.baseFrequency = 155;
        midBassSynth.filterEnvelope.octaves = 1.85;
        midBassSynth.filterEnvelope.decay = 0.13;
        midBassSynth.filterEnvelope.sustain = 0.28;
      }
    }
    const { subNote, midNote, subVelScale, midVelScale } = resolveEdmBassVoices(
      note,
      semitoneOffset
    );
    subBassSynth.triggerAttackRelease(subNote, dur, time, vel * subVelScale);
    midBassSynth.triggerAttackRelease(midNote, dur, time, vel * midVelScale);
  };

  // 4. Warm Synth Pad -> SidechainBus (FluidR3_GM pad_3_polysynth CC BY 3.0 + Detuned Synth Fallback)
  const padReverb = new Tone.Reverb({ decay: 2.8, wet: 0.34 }).connect(sidechainBus);
  const padFilter = new Tone.Filter({
    type: 'lowpass',
    frequency: 3000,
    rolloff: -12,
  }).connect(padReverb);
  const padHp = new Tone.Filter({
    type: 'highpass',
    frequency: 165,
    rolloff: -12,
  }).connect(padFilter);

  let padFallback: Tone.PolySynth<Tone.Synth> | null = null;
  if (padSampler) {
    padSampler.connect(padHp);
    disposables.push(padSampler);
  } else {
    padFallback = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 24 },
      envelope: { attack: 0.025, decay: 0.28, sustain: 0.7, release: 0.4 },
      volume: -14,
    }).connect(padHp);
    disposables.push(padFallback);
  }

  const triggerPad = (
    notes: string | string[],
    dur: Tone.Unit.Time,
    time: number,
    vel = 0.65
  ) => {
    if (padSampler) {
      padSampler.triggerAttackRelease(notes, dur, time, vel);
    } else {
      padFallback?.triggerAttackRelease(notes, dur, time, vel);
    }
  };

  // 5. Build-up Riser (Freesound #669969 CC0 Sample, BPM-Aligned) & Drop Impact Crash (Boochi44 CC0)
  const riserRev = new Tone.Reverb({ decay: 2.0, wet: 0.28 }).connect(labLimiter);
  const riserBuf = fxBuffers?.riser ?? null;

  let riserFilterFallback: Tone.Filter | null = null;
  let riserNoiseFallback: Tone.Noise | null = null;
  let activeRiserSrc: Tone.ToneBufferSource | null = null;

  if (!riserBuf) {
    riserFilterFallback = new Tone.Filter({
      type: 'bandpass',
      frequency: 240,
      Q: 2.6,
    }).connect(riserRev);
    riserNoiseFallback = new Tone.Noise('white').connect(riserFilterFallback);
    riserNoiseFallback.volume.value = -24;
    disposables.push(riserFilterFallback, riserNoiseFallback);
  }

  let dropCrashFallback: Tone.NoiseSynth | null = null;
  if (!crashBuf) {
    const crashHp = new Tone.Filter(3800, 'highpass').connect(riserRev);
    dropCrashFallback = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.004, decay: 0.75, sustain: 0, release: 0.45 },
      volume: -15,
    }).connect(crashHp);
    disposables.push(crashHp, dropCrashFallback);
  }

  const startRiser = (time: number, sweepDur: number, startProgress = 0) => {
    if (riserBuf) {
      const clampedProgress = Math.max(0, Math.min(0.82, startProgress));
      const offset = riserBuf.duration * clampedProgress;
      const remaining = Math.max(0.35, riserBuf.duration - offset);
      // Scale playbackRate so the CC0 riser lands its climax right on the Drop edge at any BPM
      const rate = Math.max(0.55, Math.min(2.2, remaining / Math.max(0.35, sweepDur)));
      activeRiserSrc = triggerOneShotBuffer(riserBuf, riserRev, time, activeOneShots, {
        gain: 0.7,
        offset,
        duration: Math.max(0.35, sweepDur),
        playbackRate: rate,
        fadeIn: clampedProgress > 0 ? 0.03 : 0.05,
        fadeOut: 0.04,
      });
    } else if (riserNoiseFallback && riserFilterFallback) {
      try {
        riserNoiseFallback.start(time);
      } catch {
        // ignore
      }
      const startFreq = 220 * Math.pow(9000 / 220, Math.max(0, Math.min(0.85, startProgress)));
      const startVol = -24 + 17 * Math.max(0, Math.min(0.85, startProgress));
      riserFilterFallback.frequency.cancelScheduledValues(time);
      riserFilterFallback.frequency.setValueAtTime(startFreq, time);
      riserFilterFallback.frequency.exponentialRampToValueAtTime(9000, time + sweepDur);
      riserNoiseFallback.volume.cancelScheduledValues(time);
      riserNoiseFallback.volume.setValueAtTime(startVol, time);
      riserNoiseFallback.volume.linearRampToValueAtTime(-7, time + sweepDur);
    }
  };

  const stopRiser = (time: number) => {
    if (activeRiserSrc) {
      try {
        activeRiserSrc.stop(time);
      } catch {
        // ignore
      }
      activeRiserSrc = null;
    }
    if (riserNoiseFallback) {
      try {
        riserNoiseFallback.stop(time);
      } catch {
        // ignore
      }
    }
  };

  const triggerDropCrash = (time: number, vel = 0.85) => {
    if (crashBuf) {
      triggerOneShotBuffer(crashBuf, riserRev, time, activeOneShots, {
        gain: 0.56 * vel,
      });
    } else {
      dropCrashFallback?.triggerAttackRelease('2n', time, vel);
    }
  };

  disposables.push(
    leadReverb,
    leadDelay,
    leadChorus,
    leadFilter,
    leadHp,
    padReverb,
    padFilter,
    padHp,
    riserRev
  );

  // Genre-matched Intro bed instruments (Acoustic Guitar / Piano + Orchestral Strings / Piano)
  let pianoBed: PianoVoiceHandle | null = null;
  let guitarBed: GuitarVoiceHandle | null = null;
  let triggerStrings: ((notes: string[], dur: Tone.Unit.Time, time: number, vel?: number) => void) | null =
    null;

  if (options.introStyle === 'acoustic-guitar') {
    guitarBed = await createStudioGuitar(sidechainBus, {
      volume: -6.5,
      reverbWet: 0.24,
      isCancelled: options.isCancelled,
    });
    disposables.push(...guitarBed.disposables);
  } else if (options.introStyle === 'piano' || options.introStyle === 'piano-strings') {
    pianoBed = await createStudioPiano(sidechainBus, {
      cutoffHz: options.introStyle === 'piano-strings' ? 2200 : 2500,
      reverbDecay: 3.0,
      reverbWet: options.introStyle === 'piano-strings' ? 0.44 : 0.38,
      volume: -10.5,
      isCancelled: options.isCancelled,
    });
    disposables.push(...pianoBed.disposables);
  }

  if (options.introStyle === 'piano-strings') {
    const { isMobile } = detectDeviceCapability();
    const stringsRev = new Tone.Reverb({
      decay: isMobile ? 2.4 : 4.0,
      wet: 0.44,
    }).connect(sidechainBus);
    const stringsChorus = new Tone.Chorus({
      frequency: 1.2,
      delayTime: 3.0,
      depth: 0.36,
      wet: 0.4,
    })
      .start()
      .connect(stringsRev);
    const stringsHp = new Tone.Filter({
      type: 'highpass',
      frequency: 65,
      rolloff: -12,
    }).connect(stringsChorus);
    const stringsLp = new Tone.Filter({
      type: 'lowpass',
      frequency: 2200,
      rolloff: -12,
    }).connect(stringsHp);
    disposables.push(stringsLp, stringsHp, stringsChorus, stringsRev);

    if (violinSampler) {
      violinSampler.connect(stringsLp);
      disposables.push(violinSampler);
      triggerStrings = (notes, dur, time, vel = 0.62) => {
        violinSampler.triggerAttackRelease(notes, dur, time, vel);
      };
    } else {
      const stringsFallback = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'fatsawtooth', count: 5, spread: 26 },
        envelope: { attack: 0.45, decay: 0.35, sustain: 0.84, release: 1.2 },
        volume: -13,
      }).connect(stringsLp);
      disposables.push(stringsFallback);
      triggerStrings = (notes, dur, time, vel = 0.62) => {
        stringsFallback.triggerAttackRelease(notes, dur, time, vel);
      };
    }
  } else {
    violinSampler?.dispose();
  }

  return {
    sessionBus,
    sidechainBus,
    triggerKick,
    triggerSnare,
    triggerClap,
    triggerClosedHat,
    triggerOpenHat,
    triggerDropCrash,
    triggerLead,
    triggerBass,
    triggerPad,
    startRiser,
    stopRiser,
    leadFilter,
    padFilter,
    pianoBed,
    guitarBed,
    triggerStrings,
    disposables,
  };
}

// ---- Musical Trigger Helpers (Shared Between Step-Loop & Full-8Bar Drop) ----

function triggerDrumGridAt(rig: LabAudioRig, draft: LabGenreDraft, drumStep: number, time: number): boolean {
  let kickHit = false;
  if (draft.drums.kick[drumStep]) {
    rig.triggerKick(time, 1.0);
    kickHit = true;
  }
  if (draft.drums.snare[drumStep]) {
    rig.triggerSnare(time, 1.0, 0.9);
  }
  if (draft.drums.clap[drumStep]) {
    rig.triggerClap(time, 0.9);
  }
  if (draft.drums.chat[drumStep]) {
    rig.triggerClosedHat(time, 0.85);
  }
  if (draft.drums.ohat[drumStep]) {
    rig.triggerOpenHat(time, 0.72);
  }
  return kickHit;
}

function triggerBassAt(
  rig: LabAudioRig,
  bassNote: string,
  pattern: LabGenreDraft['bassPattern'],
  subTick: number,
  time: number
) {
  let dur: Tone.Unit.Time | null = null;
  let vel = 0.86;
  let semitoneOffset: 0 | 7 | 12 = 0;
  const style: 'reese' | 'pluck' = pattern === 'root_hold' ? 'reese' : 'pluck';

  if (pattern === 'root_hold') {
    if (subTick === 0) {
      // Hold 90% of the half-bar so MonoSynth releases cleanly right before the next Kick downbeat
      dur = Tone.Time('16n').toSeconds() * 7.2;
      vel = 0.92;
      semitoneOffset = 0;
    }
  } else if (pattern === 'eighth_pump') {
    // Driving EDM octave/fifth pump: Root -> Octave (+12) -> Root -> Fifth (+7)
    if (subTick === 0) {
      dur = '16n.';
      vel = 0.94;
      semitoneOffset = 0;
    } else if (subTick === 2) {
      dur = '16n.';
      vel = 0.82;
      semitoneOffset = 12;
    } else if (subTick === 4) {
      dur = '16n.';
      vel = 0.9;
      semitoneOffset = 0;
    } else if (subTick === 6) {
      dur = '16n.';
      vel = 0.84;
      semitoneOffset = 7;
    }
  } else if (pattern === 'offbeat') {
    // Classic House/EDM offbeat bounce: Root on 1-and -> Octave (+12) on 2-and
    if (subTick === 2) {
      dur = '8n';
      vel = 0.9;
      semitoneOffset = 0;
    } else if (subTick === 6) {
      dur = '8n';
      vel = 0.84;
      semitoneOffset = 12;
    }
  } else if (pattern === 'syncopated') {
    // Tropical 3+3+2 groove: Root -> Fifth (+7) -> Octave (+12)
    if (subTick === 0) {
      dur = '8n';
      vel = 0.92;
      semitoneOffset = 0;
    } else if (subTick === 3) {
      dur = '8n';
      vel = 0.84;
      semitoneOffset = 7;
    } else if (subTick === 6) {
      dur = '16n.';
      vel = 0.8;
      semitoneOffset = 12;
    }
  }

  if (dur !== null) {
    rig.triggerBass(bassNote, dur, time, vel, style, semitoneOffset);
  }
}

function triggerPadAt(
  rig: LabAudioRig,
  chordNotes: string[],
  style: LabGenreDraft['padStyle'],
  subTick: number,
  time: number,
  velScale = 1.0
) {
  if (style === 'sustain') {
    if (subTick === 0) {
      rig.triggerPad(chordNotes, '2n', time, 0.62 * velScale);
    }
  } else if (style === 'stab') {
    if (subTick === 0 || subTick === 3 || subTick === 6) {
      const dur = subTick === 6 ? '16n.' : '8n';
      rig.triggerPad(chordNotes, dur, time, 0.7 * velScale);
    }
  } else if (style === 'arp') {
    if (subTick % 2 === 0) {
      const arpPool = [
        chordNotes[0],
        chordNotes[1] ?? chordNotes[0],
        chordNotes[2] ?? chordNotes[0],
        transposeOctaveUp(chordNotes[0]),
      ];
      const idx = (subTick / 2) % arpPool.length;
      rig.triggerPad(arpPool[idx], '8n', time, 0.66 * velScale);
    }
  }
}

function triggerDropSectionTick(
  rig: LabAudioRig,
  draft: LabGenreDraft,
  localTick: number,
  time: number,
  layerFlags: {
    drums: boolean;
    lead: boolean;
    bass: boolean;
    pad: boolean;
    sidechain: boolean;
  }
) {
  const drumStep = localTick % 16;
  const chordIndex = Math.floor(localTick / 8) % 4;
  const subTick = localTick % 8;

  // 1. Drums
  let kickHit = false;
  if (layerFlags.drums) {
    kickHit = triggerDrumGridAt(rig, draft, drumStep, time);
  }

  // 2. Sidechain (triggers on Kick hit, or falls back to every quarter note if no kicks active)
  if (layerFlags.sidechain) {
    const hasAnyKick = layerFlags.drums && draft.drums.kick.some(Boolean);
    const shouldPump = hasAnyKick ? kickHit : drumStep % 4 === 0;
    if (shouldPump) {
      triggerSpecSidechain(rig.sidechainBus.gain, time);
    }
  }

  // 3. Chord / Bass / Pad
  const chordName = draft.chords[chordIndex] ?? 'Am';
  const voicing = CHORD_VOICINGS[chordName] ?? CHORD_VOICINGS.Am;

  if (layerFlags.bass) {
    triggerBassAt(rig, voicing.bass, draft.bassPattern, subTick, time);
  }
  if (layerFlags.pad) {
    triggerPadAt(rig, voicing.notes, draft.padStyle, subTick, time, 1.0);
  }

  // 4. Melody (2 bars = 16 eighth-note steps -> fires on even ticks)
  if (layerFlags.lead && localTick % 2 === 0) {
    const melodyStep = localTick / 2;
    const noteRow = draft.melody[melodyStep];
    if (noteRow !== null && noteRow !== undefined) {
      const scaleNotes = GENRE_PRESETS[draft.genreKey].scaleNotes;
      const pitch = scaleNotes[noteRow];
      if (pitch) {
        rig.triggerLead(pitch, '8n.', time, 0.88, draft.leadTimbre ?? 'supersaw');
      }
    }
  }
}

// ---- Public Playback Controls ----

export function stopLabPlayback() {
  stopHarmonyPreview();
  const current = audioEngine.getState();
  if (current.sourceKind === 'lab-switches' || current.sourceKind === 'lab-climax') {
    audioEngine.stopAll(false);
  }
  activeMode = 'idle';
  emitVisual({ ...IDLE_VISUAL });
}

/**
 * Toggle 2-Bar (32-tick) Interactive Step Loop for Step 1 / Step 2 / Step 3.
 */
export async function toggleLabStepLoop(
  draft: LabGenreDraft,
  step: LabStepId
): Promise<void> {
  liveDraft = draft;
  liveStep = step;

  const current = audioEngine.getState();
  if (current.sourceKind === 'lab-switches') {
    if (current.isPlaying) {
      stopLabPlayback();
      return;
    }
  }

  labRequestToken++;
  stopHarmonyPreview();
  await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const requestToken = ++labRequestToken;
  const stopGen = audioEngine.getStopGeneration();
  const isCancelled = () =>
    requestToken !== labRequestToken || audioEngine.getStopGeneration() !== stopGen;

  const rig = await createLabAudioRig({ introStyle: null, isCancelled });
  if (isCancelled()) {
    fadeOutAndDisposeSession(rig.sessionBus, rig.disposables, 0.02);
    return;
  }

  const transport = Tone.getTransport();
  transport.bpm.value = draft.bpm;
  transport.loop = true;
  transport.loopStart = 0;
  transport.loopEnd = '2m';
  transport.position = 0;

  const ticks = Array.from({ length: 32 }, (_, i) => i);
  const seq = new Tone.Sequence<number>(
    (time, tick) => {
      const active = liveDraft;
      if (!active) return;

      const drumStep = tick % 16;
      const melodyStep = Math.floor(tick / 2);
      const chordIndex = Math.floor(tick / 8) % 4;

      const layerFlags =
        liveStep === 'drums'
          ? { drums: true, lead: false, bass: false, pad: false, sidechain: false }
          : liveStep === 'melody'
            ? { drums: true, lead: true, bass: true, pad: true, sidechain: true }
            : {
                drums: active.layers.drums,
                lead: active.layers.lead,
                bass: active.layers.bass,
                pad: active.layers.pad,
                sidechain: active.layers.sidechain,
              };

      triggerDropSectionTick(rig, active, tick, time, layerFlags);

      Tone.getDraw().schedule(() => {
        if (activeMode !== 'step-loop') return;
        emitVisual({
          mode: 'step-loop',
          drumStep,
          melodyStep,
          chordIndex,
          phase: 'drop',
          globalTick: tick,
        });
      }, time);
    },
    ticks,
    '16n'
  );
  seq.loop = true;
  seq.start(0);
  rig.disposables.push(seq);

  activeMode = 'step-loop';
  const durationSec = (60 / draft.bpm) * 8; // 2 bars

  transport.start('+0.04');

  const presetName = GENRE_PRESETS[draft.genreKey].name;
  const stepLabel =
    step === 'drums' ? '第 1 步 · 鼓点循环' : step === 'melody' ? '第 2 步 · 旋律联动' : '第 3 步 · Drop 拼装';

  audioEngine.registerSession({
    sourceKind: 'lab-switches',
    sourceId: 'lab-step-loop',
    title: `互动实验室 · ${presetName}`,
    subtitle: `${stepLabel}（2 小节实时循环，修改立即生效）`,
    bpm: draft.bpm,
    durationSec,
    loop: true,
    instruments: computeActiveInstruments(draft, 'step-loop', step, 'drop'),
    canTogglePause: true,
    getTimeSec: () => {
      const ppq = transport.PPQ || 192;
      const loopTicks = ppq * 8;
      const ratio = (((transport.ticks % loopTicks) + loopTicks) % loopTicks) / loopTicks;
      const curBpm = liveDraft?.bpm || draft.bpm;
      return ratio * ((60 / curBpm) * 8);
    },
    onStop: () => {
      activeMode = 'idle';
      emitVisual({ ...IDLE_VISUAL });
      fadeOutAndDisposeSession(rig.sessionBus, rig.disposables, 0.05);
    },
  });
}

/**
 * Play Complete 8-Bar Showcase ("连播一遍") One-Shot:
 *   Bars 1–2 (ticks 0..31):   Intro (soft LP Pad + subtle piano + softened melody)
 *   Bars 3–4 (ticks 32..63):  Build-up (Kick/Bass muted, accelerating snare roll 4n->8n->16n, optional 2-bar Riser)
 *   Bars 5–8 (ticks 64..127): Drop (user's 2-bar creation x2 at full power with all active layers & sidechain)
 * Stops cleanly at end of Bar 8 and resets playhead.
 */
export async function playLabFull8Bars(
  draft: LabGenreDraft,
  options?: { startPhase?: 'intro' | 'buildup' | 'breath'; forceRestart?: boolean }
): Promise<void> {
  liveDraft = draft;
  const startPhase = options?.startPhase ?? 'intro';
  const forceRestart = options?.forceRestart ?? false;

  const current = audioEngine.getState();
  if (!forceRestart && current.sourceKind === 'lab-climax' && current.isPlaying) {
    stopLabPlayback();
    return;
  }

  labRequestToken++;
  stopHarmonyPreview();
  await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  const requestToken = ++labRequestToken;
  const stopGen = audioEngine.getStopGeneration();
  const isCancelled = () =>
    requestToken !== labRequestToken || audioEngine.getStopGeneration() !== stopGen;

  const genreIntroStyle = GENRE_PRESETS[draft.genreKey].introStyle;
  const rig = await createLabAudioRig({
    introStyle:
      startPhase === 'intro' || (startPhase === 'buildup' && genreIntroStyle === 'piano-strings')
        ? genreIntroStyle
        : null,
    isCancelled,
  });
  if (isCancelled()) {
    fadeOutAndDisposeSession(rig.sessionBus, rig.disposables, 0.02);
    return;
  }

  const bpm = draft.bpm;
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const sixteenthSec = beatSec / 4;
  // 'breath' starts exactly at Pre-Drop Silence (globalTick 62: 2 ticks silence -> 64 ticks Drop = 66 ticks = 4.125 bars)
  const startTickOffset =
    startPhase === 'breath' ? 62 : startPhase === 'buildup' ? 32 : 0;
  const playBars = startPhase === 'breath' ? 4.125 : startPhase === 'buildup' ? 6 : 8;
  const totalDurationSec = barSec * playBars;

  const transport = Tone.getTransport();
  transport.bpm.value = bpm;
  transport.loop = false;
  transport.position = 0;

  // Prepare soft Intro / Build-up / Drop-ready filter posture before start
  rig.padFilter.frequency.setValueAtTime(
    startPhase === 'breath' ? 3400 : startPhase === 'buildup' ? 1050 : 920,
    Tone.immediate()
  );
  rig.leadFilter.frequency.setValueAtTime(
    startPhase === 'breath' ? 6800 : startPhase === 'buildup' ? 2400 : 2200,
    Tone.immediate()
  );

  const snareRollWithBreath = new Set<number>([
    // Bar 3: 4n quarter notes
    0, 4, 8, 12,
    // Bar 4 beats 1–2: 8n eighth notes
    16, 18, 20, 22,
    // Bar 4 beats 3–4: 16n sixteenth notes (leaving 2-tick dramatic breath before Drop)
    24, 25, 26, 27, 28, 29,
  ]);
  const snareRollFull = new Set<number>([...snareRollWithBreath, 30, 31]);
  const snareOrderWithBreath = Array.from(snareRollWithBreath).sort((a, b) => a - b);
  const snareOrderFull = Array.from(snareRollFull).sort((a, b) => a - b);

  const allTicks = Array.from({ length: 128 - startTickOffset }, (_, i) => i + startTickOffset);
  const seq = new Tone.Sequence<number>(
    (time, globalTick) => {
      const active = liveDraft ?? draft;
      const scaleNotes = GENRE_PRESETS[active.genreKey].scaleNotes;

      if (globalTick < 32) {
        // === BARS 1–2: INTRO ===
        const localTick = globalTick;
        const chordIndex = Math.floor(localTick / 8) % 4;
        const subTick = localTick % 8;
        const melodyStep = Math.floor(localTick / 2);
        const chordName = active.chords[chordIndex] ?? 'Am';
        const voicing = CHORD_VOICINGS[chordName] ?? CHORD_VOICINGS.Am;

        if (globalTick === 0) {
          rig.padFilter.frequency.cancelScheduledValues(time);
          rig.padFilter.frequency.setValueAtTime(920, time);
          rig.leadFilter.frequency.cancelScheduledValues(time);
          rig.leadFilter.frequency.setValueAtTime(2100, time);
        }

        // Genre-matched Intro bed: Acoustic Guitar (Sunny), Piano + Orchestral Strings (Epic/Emotional), or Piano (Tropical/Anime)
        if (subTick === 0) {
          rig.triggerPad(voicing.notes, '2n', time, 0.52);
        }

        if (genreIntroStyle === 'acoustic-guitar' && rig.guitarBed) {
          const guitarStrings = [
            voicing.bass,
            ...voicing.notes,
            transposeOctaveUp(voicing.notes[0]),
          ];
          if (subTick === 0) {
            rig.guitarBed.strum(time, guitarStrings, {
              down: true,
              dur: '4n',
              vel: 0.72,
              spreadMs: 20,
            });
          } else if (subTick === 3) {
            rig.guitarBed.strum(time, guitarStrings, {
              down: false,
              dur: '8n',
              vel: 0.56,
              spreadMs: 18,
            });
          } else if (subTick === 6) {
            rig.guitarBed.strum(time, guitarStrings, {
              down: true,
              dur: '8n',
              vel: 0.62,
              spreadMs: 18,
            });
          }
        } else if (genreIntroStyle === 'piano-strings') {
          if (subTick === 0) {
            rig.pianoBed?.trigger(voicing.notes, '2n', time, 0.52);
            rig.triggerStrings?.(
              [
                voicing.bass,
                ...voicing.notes,
                transposeOctaveUp(voicing.notes[2] ?? voicing.notes[0]),
              ],
              '2n',
              time,
              0.62
            );
          } else if (subTick === 4) {
            rig.pianoBed?.trigger(transposeOctaveUp(voicing.notes[0]), '4n', time, 0.4);
          }
        } else {
          if (subTick === 0) {
            rig.pianoBed?.trigger(voicing.notes, '2n', time, 0.54);
          } else if (subTick === 5) {
            rig.pianoBed?.trigger(voicing.notes, '8n', time, 0.36);
          }
        }

        // Softened melody in the user's chosen lead timbre
        if (localTick % 2 === 0) {
          const noteRow = active.melody[melodyStep];
          if (noteRow !== null && noteRow !== undefined) {
            const pitch = scaleNotes[noteRow];
            if (pitch) {
              rig.triggerLead(pitch, '8n.', time, 0.44, active.leadTimbre ?? 'supersaw');
            }
          }
        }

        Tone.getDraw().schedule(() => {
          if (activeMode !== 'full-8bar') return;
          emitVisual({
            mode: 'full-8bar',
            drumStep: null,
            melodyStep,
            chordIndex,
            phase: 'intro',
            globalTick,
          });
        }, time);
      } else if (globalTick < 64) {
        // === BARS 3–4: BUILD-UP (Kick & Bass muted) ===
        const localTick = globalTick - 32;
        const chordIndex = Math.floor(localTick / 8) % 4;
        const subTick = localTick % 8;
        const melodyStep = Math.floor(localTick / 2);
        const chordName = active.chords[chordIndex] ?? 'Am';
        const voicing = CHORD_VOICINGS[chordName] ?? CHORD_VOICINGS.Am;
        const usePreDropSilence = active.layers.preDropSilence ?? true;

        if (globalTick === 32) {
          const sweepDur = Math.max(
            0.5,
            usePreDropSilence ? barSec * 2 - sixteenthSec * 2 : barSec * 2
          );
          rig.sidechainBus.gain.cancelScheduledValues(time);
          rig.sidechainBus.gain.setValueAtTime(1, time);

          rig.padFilter.frequency.cancelScheduledValues(time);
          rig.padFilter.frequency.setValueAtTime(1050, time);
          rig.padFilter.frequency.exponentialRampToValueAtTime(3600, time + sweepDur);

          rig.leadFilter.frequency.cancelScheduledValues(time);
          rig.leadFilter.frequency.setValueAtTime(2400, time);
          rig.leadFilter.frequency.exponentialRampToValueAtTime(5800, time + sweepDur);

          if (active.layers.riser) {
            rig.startRiser(time, sweepDur);
          }
        }

        // Half-beat total vacuum right before Drop when Pre-Drop Silence is enabled
        if (globalTick === 62 && usePreDropSilence) {
          rig.stopRiser(time);
          rig.sidechainBus.gain.cancelScheduledValues(time);
          rig.sidechainBus.gain.setValueAtTime(1, time);
          rig.sidechainBus.gain.linearRampToValueAtTime(0.0001, time + 0.018);
        }

        // Rising Pad chords, cinematic strings swell & melody (cut on final 2 ticks only when Pre-Drop Silence is enabled)
        if (!usePreDropSilence || localTick < 30) {
          if (subTick === 0) {
            rig.triggerPad(voicing.notes, '2n', time, 0.64);
            if (genreIntroStyle === 'piano-strings') {
              rig.triggerStrings?.(
                [
                  voicing.bass,
                  ...voicing.notes,
                  transposeOctaveUp(voicing.notes[2] ?? voicing.notes[0]),
                ],
                '2n',
                time,
                0.68
              );
            }
          }
          if (localTick % 2 === 0) {
            const noteRow = active.melody[melodyStep];
            if (noteRow !== null && noteRow !== undefined) {
              const pitch = scaleNotes[noteRow];
              if (pitch) {
                rig.triggerLead(pitch, '8n', time, 0.58, active.leadTimbre ?? 'supersaw');
              }
            }
          }
        }

        // Accelerating Snare Roll: 4n -> 8n -> 16n with organic pitch climb
        const activeSnareSet = usePreDropSilence ? snareRollWithBreath : snareRollFull;
        const activeSnareOrder = usePreDropSilence ? snareOrderWithBreath : snareOrderFull;
        if (activeSnareSet.has(localTick)) {
          const hitIdx = activeSnareOrder.indexOf(localTick);
          const progressRatio = hitIdx / Math.max(1, activeSnareOrder.length - 1);
          const pitchRatio = 0.95 + progressRatio * 0.36;
          const vel = 0.56 + progressRatio * 0.4;
          rig.triggerSnare(time, pitchRatio, vel);
        }

        const isBreathTick = usePreDropSilence && localTick >= 30;
        Tone.getDraw().schedule(() => {
          if (activeMode !== 'full-8bar') return;
          emitVisual({
            mode: 'full-8bar',
            drumStep: null,
            melodyStep,
            chordIndex,
            phase: isBreathTick ? 'breath' : 'buildup',
            globalTick,
          });
        }, time);
      } else {
        // === BARS 5–8: DROP (User's 2-bar creation x2 at full power) ===
        const localTick = (globalTick - 64) % 32;
        const drumStep = localTick % 16;
        const melodyStep = Math.floor(localTick / 2);
        const chordIndex = Math.floor(localTick / 8) % 4;

        if (globalTick === 64) {
          rig.stopRiser(time);
          rig.sidechainBus.gain.cancelScheduledValues(time);
          rig.sidechainBus.gain.setValueAtTime(1, time);
          rig.padFilter.frequency.cancelScheduledValues(time);
          rig.padFilter.frequency.setValueAtTime(3400, time);
          rig.leadFilter.frequency.cancelScheduledValues(time);
          rig.leadFilter.frequency.setValueAtTime(6800, time);
          rig.triggerDropCrash(time, 0.85);
        }

        triggerDropSectionTick(rig, active, localTick, time, {
          drums: active.layers.drums,
          lead: active.layers.lead,
          bass: active.layers.bass,
          pad: active.layers.pad,
          sidechain: active.layers.sidechain,
        });

        Tone.getDraw().schedule(() => {
          if (activeMode !== 'full-8bar') return;
          emitVisual({
            mode: 'full-8bar',
            drumStep,
            melodyStep,
            chordIndex,
            phase: 'drop',
            globalTick,
          });
        }, time);
      }
    },
    allTicks,
    '16n'
  );

  seq.loop = false;
  seq.start(0);
  rig.disposables.push(seq);

  // Auto-stop and reset playhead cleanly right after Bar 8 completes
  const endTransportTime =
    startPhase === 'breath' ? '4:0:2' : startPhase === 'buildup' ? '6m' : '8m';
  transport.scheduleOnce((time) => {
    Tone.getDraw().schedule(() => {
      if (activeMode === 'full-8bar') {
        stopLabPlayback();
      }
    }, time);
  }, endTransportTime);

  fullStartTickOffset = startTickOffset;
  activeMode = 'full-8bar';
  transport.start('+0.05');

  const presetName = GENRE_PRESETS[draft.genreKey].name;
  audioEngine.registerSession({
    sourceKind: 'lab-climax',
    sourceId: 'lab-full-8bar',
    title:
      startPhase === 'breath'
        ? `留白空降试听 · ${presetName}`
        : startPhase === 'buildup'
          ? `蓄力冲刺试听 · ${presetName}`
          : `完整 8 小节连播 · ${presetName}`,
    subtitle:
      startPhase === 'breath'
        ? '留白真空 → 爆发 Drop (4小节)'
        : startPhase === 'buildup'
          ? '蓄力 (2小节) → 爆发 Drop (4小节)'
          : '前奏 (2小节) → 蓄力 (2小节) → 爆发 Drop (4小节)',
    bpm,
    durationSec: totalDurationSec,
    loop: false,
    canTogglePause: true,
    getDynamicInstruments: (sec) => {
      const fullSec = barSec * 8;
      const offsetSec = (startTickOffset / 128) * fullSec;
      const ratio = fullSec > 0 ? (offsetSec + sec) / fullSec : 0;
      const useBreath = (liveDraft ?? draft).layers.preDropSilence ?? true;
      const phase: LabTimelinePhase =
        ratio < 0.25
          ? 'intro'
          : ratio < (useBreath ? 62 / 128 : 0.5)
            ? 'buildup'
            : ratio < 0.5
              ? 'breath'
              : 'drop';
      if (phase === 'breath') return [];
      return computeActiveInstruments(liveDraft ?? draft, 'full-8bar', 'drop', phase);
    },
    getTimeSec: () => {
      const ppq = transport.PPQ || 192;
      const playTicks = ppq * playBars * 4;
      const ratio = Math.max(0, Math.min(1, transport.ticks / playTicks));
      return ratio * totalDurationSec;
    },
    onStop: () => {
      activeMode = 'idle';
      fullStartTickOffset = 0;
      emitVisual({ ...IDLE_VISUAL });
      fadeOutAndDisposeSession(rig.sessionBus, rig.disposables, 0.05);
    },
  });
}

// ---- Lightweight One-Shot Preview Triggers (Work Even When Stopped, Never Interrupt Loop) ----

export async function previewDrumHit(
  track: DrumTrackId,
  options?: { onlyWhenIdle?: boolean }
): Promise<void> {
  if (options?.onlyWhenIdle && activeMode !== 'idle') return;
  const masterIn = await audioEngine.ensureStarted();
  const drumBuffers = await getDecodedFolderBuffers('drums', SAMPLE_PACK_MANIFEST.drums, 1200);
  const bus = new Tone.Gain(0.95).connect(masterIn);
  const now = Tone.now() + 0.01;
  const activeSet = new Set<Tone.ToneBufferSource>();
  const disposables: DisposableLike[] = [bus];

  const buf = drumBuffers?.[track] ?? null;
  if (buf) {
    if (track === 'snare' || track === 'clap') {
      const rev = new Tone.Reverb({ decay: 0.9, wet: 0.16 }).connect(bus);
      disposables.push(rev);
      triggerOneShotBuffer(buf, rev, now, activeSet, { gain: 0.9 });
    } else {
      const gain = track === 'kick' ? 0.95 : track === 'chat' ? 0.72 : 0.66;
      triggerOneShotBuffer(buf, bus, now, activeSet, { gain });
    }
  } else if (track === 'kick') {
    const kick = createStudioKick(bus, { volume: -2, decay: 0.28, octaves: 6.2 });
    disposables.push(...kick.disposables);
    kick.trigger(now, 'C1', '8n', 1.0);
  } else if (track === 'snare') {
    const rev = new Tone.Reverb({ decay: 1.0, wet: 0.16 }).connect(bus);
    const snare = createStudioSnare(rev, { volume: -6 });
    disposables.push(rev, ...snare.disposables);
    snare.trigger(now, 195, 0.92);
  } else if (track === 'clap') {
    const clap = createLabClapVoice(bus);
    disposables.push(...clap.disposables);
    clap.trigger(now, 0.95);
  } else if (track === 'chat') {
    const chat = createLabClosedHatVoice(bus);
    disposables.push(...chat.disposables);
    chat.trigger(now, 0.88);
  } else {
    const ohat = createLabOpenHatVoice(bus);
    disposables.push(...ohat.disposables);
    ohat.trigger(now, 0.78);
  }

  window.setTimeout(() => {
    activeSet.forEach((s) => {
      try {
        s.stop();
        s.dispose();
      } catch {
        // ignore
      }
    });
    fadeOutAndDisposeSession(bus, disposables, 0.04);
  }, 800);
}

export async function previewMelodyNote(
  pitch: string,
  timbre: LeadTimbreId = 'supersaw'
): Promise<void> {
  // Skip one-shot audition if main sequence is already running to keep mix clean
  if (activeMode !== 'idle') return;
  const masterIn = await audioEngine.ensureStarted();
  const bus = new Tone.Gain(0.9).connect(masterIn);
  const disposables: DisposableLike[] = [];
  const now = Tone.now() + 0.01;

  if (timbre === 'pluck') {
    const rev = new Tone.Reverb({ decay: 1.6, wet: 0.24 }).connect(bus);
    const delay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.2, wet: 0.2 }).connect(rev);
    const pluck = new Tone.MonoSynth({
      oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
      filter: { type: 'lowpass', Q: 2.1, rolloff: -12 },
      filterEnvelope: {
        attack: 0.002,
        decay: 0.15,
        sustain: 0.04,
        release: 0.16,
        baseFrequency: 240,
        octaves: 3.9,
      },
      envelope: { attack: 0.002, decay: 0.18, sustain: 0.03, release: 0.15 },
      volume: -8,
    }).connect(delay);
    disposables.push(rev, delay, pluck);
    pluck.triggerAttackRelease(pitch, '16n', now, 0.88);
    window.setTimeout(() => {
      fadeOutAndDisposeSession(bus, disposables, 0.04);
    }, 950);
    return;
  }

  if (timbre === 'vocal') {
    const rev = new Tone.Reverb({ decay: 2.0, wet: 0.32 }).connect(bus);
    const presence = new Tone.EQ3({
      low: -2,
      mid: 2.5,
      high: 3.2,
      lowFrequency: 350,
      highFrequency: 2800,
    }).connect(rev);
    const hp = new Tone.Filter({ type: 'highpass', frequency: 240, rolloff: -12 }).connect(presence);
    disposables.push(rev, presence, hp);

    const sampler = await loadSamplerSafe({
      folder: 'vocal',
      urls: SAMPLE_PACK_MANIFEST.vocal,
      attack: 0.008,
      release: 0.16,
      volume: -4,
      timeoutMs: 1200,
    });
    const triggerAt = Tone.now() + 0.01;
    if (sampler) {
      sampler.connect(hp);
      disposables.push(sampler);
      sampler.triggerAttackRelease(pitch, '8n', triggerAt, 0.9);
    } else {
      const formant = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 2.1 }).connect(hp);
      const synth = new Tone.Synth({
        oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
        envelope: { attack: 0.01, decay: 0.14, sustain: 0.48, release: 0.14 },
        volume: -10,
      }).connect(formant);
      disposables.push(formant, synth);
      synth.triggerAttackRelease(pitch, '8n', triggerAt, 0.85);
    }
    window.setTimeout(() => {
      fadeOutAndDisposeSession(bus, disposables, 0.04);
    }, 950);
    return;
  }

  if (timbre === 'piano') {
    const rev = new Tone.Reverb({ decay: 2.6, wet: 0.42 }).connect(bus);
    const lp = new Tone.Filter({ type: 'lowpass', frequency: 3200, rolloff: -12 }).connect(rev);
    disposables.push(rev, lp);

    const sampler = await loadSamplerSafe({
      folder: 'piano',
      urls: SAMPLE_PACK_MANIFEST.piano,
      attack: 0.005,
      release: 1.5,
      volume: -5,
      timeoutMs: 1200,
    });
    const triggerAt = Tone.now() + 0.01;
    if (sampler) {
      sampler.connect(lp);
      disposables.push(sampler);
      sampler.triggerAttackRelease(pitch, '4n', triggerAt, 0.82);
    } else {
      const fm = new Tone.FMSynth({
        harmonicity: 2,
        modulationIndex: 3.2,
        oscillator: { type: 'sine' },
        envelope: { attack: 0.005, decay: 1.0, sustain: 0.12, release: 1.2 },
        volume: -9,
      }).connect(lp);
      disposables.push(fm);
      fm.triggerAttackRelease(pitch, '4n', triggerAt, 0.82);
    }
    window.setTimeout(() => {
      fadeOutAndDisposeSession(bus, disposables, 0.05);
    }, 1150);
    return;
  }

  const sampler = await loadSamplerSafe({
    folder: 'supersaw',
    urls: SAMPLE_PACK_MANIFEST.supersaw,
    attack: 0.006,
    release: 0.22,
    volume: -9,
    timeoutMs: 1200,
  });

  const lp = new Tone.Filter({ type: 'lowpass', frequency: 6200, rolloff: -12 }).connect(bus);
  disposables.push(lp);
  const triggerAt = Tone.now() + 0.01;

  if (sampler) {
    sampler.connect(lp);
    disposables.push(sampler);
    sampler.triggerAttackRelease(pitch, '8n.', triggerAt, 0.85);
  } else {
    const synth = new Tone.Synth({
      oscillator: { type: 'fatsawtooth', count: 3, spread: 30 },
      envelope: { attack: 0.006, decay: 0.14, sustain: 0.45, release: 0.18 },
      volume: -11,
    }).connect(lp);
    disposables.push(synth);
    synth.triggerAttackRelease(pitch, '8n', triggerAt, 0.82);
  }

  window.setTimeout(() => {
    fadeOutAndDisposeSession(bus, disposables, 0.04);
  }, 850);
}

export async function previewChordVoicing(chordName: string): Promise<void> {
  if (activeMode !== 'idle') return;
  const voicing = CHORD_VOICINGS[chordName];
  if (!voicing) return;

  stopHarmonyPreview();
  const token = harmonyPreviewToken;

  const masterIn = await audioEngine.ensureStarted();
  if (token !== harmonyPreviewToken || activeMode !== 'idle') return;

  const padSampler = await loadSamplerSafe({
    folder: 'pad',
    urls: SAMPLE_PACK_MANIFEST.pad,
    attack: 0.015,
    release: 0.34,
    volume: -9,
    timeoutMs: 1200,
  });
  if (token !== harmonyPreviewToken || activeMode !== 'idle') {
    try {
      padSampler?.dispose();
    } catch {
      // ignore
    }
    return;
  }

  const bus = new Tone.Gain(0.9).connect(masterIn);
  const padLp = new Tone.Filter({ type: 'lowpass', frequency: 2800, rolloff: -12 }).connect(bus);
  const subLp = new Tone.Filter({ type: 'lowpass', frequency: 120, rolloff: -24 }).connect(bus);
  const midHp = new Tone.Filter({ type: 'highpass', frequency: 115, rolloff: -24 }).connect(bus);
  const subBass = new Tone.MonoSynth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.008, decay: 0.12, sustain: 0.88, release: 0.18 },
    volume: -7,
  }).connect(subLp);
  const midBass = new Tone.MonoSynth({
    oscillator: { type: 'fatsawtooth', count: 2, spread: 14 },
    filter: { type: 'lowpass', rolloff: -24, Q: 1.2 },
    filterEnvelope: {
      attack: 0.006,
      decay: 0.28,
      sustain: 0.5,
      release: 0.14,
      baseFrequency: 175,
      octaves: 1.25,
    },
    envelope: { attack: 0.006, decay: 0.18, sustain: 0.7, release: 0.16 },
    volume: -11,
  }).connect(midHp);
  const disposables: DisposableLike[] = [padLp, subLp, midHp, subBass, midBass];
  const now = Tone.now() + 0.01;

  if (padSampler) {
    padSampler.connect(padLp);
    disposables.push(padSampler);
    padSampler.triggerAttackRelease(voicing.notes, '4n.', now, 0.68);
  } else {
    const pad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.6, release: 0.35 },
      volume: -14,
    }).connect(padLp);
    disposables.push(pad);
    pad.triggerAttackRelease(voicing.notes, '4n.', now, 0.65);
  }

  const { subNote, midNote } = resolveEdmBassVoices(voicing.bass, 0);
  subBass.triggerAttackRelease(subNote, '4n.', now, 0.82);
  midBass.triggerAttackRelease(midNote, '4n.', now, 0.78);

  let cleaned = false;
  const cleanup = (fadeSec: number) => {
    if (cleaned) return;
    cleaned = true;
    window.clearTimeout(timerId);
    if (activeHarmonyPreviewStop === stopNow) {
      activeHarmonyPreviewStop = null;
    }
    fadeOutAndDisposeSession(bus, disposables, fadeSec);
  };
  const stopNow = () => cleanup(0.03);
  activeHarmonyPreviewStop = stopNow;

  const timerId = window.setTimeout(() => cleanup(0.05), 1150);
}

// ---- Step 3 Interactive Audition Previews (Chord Progression / Bass Pattern / Pad Style) ----

let harmonyPreviewToken = 0;
let activeHarmonyPreviewStop: (() => void) | null = null;

function stopHarmonyPreview(): void {
  harmonyPreviewToken++;
  if (activeHarmonyPreviewStop) {
    const fn = activeHarmonyPreviewStop;
    activeHarmonyPreviewStop = null;
    fn();
  }
}

/**
 * Audition a 4-chord progression preset when clicked in Step 3 (only when main loop is idle).
 */
export async function previewChordProgression(chords: string[], bpm: number): Promise<void> {
  if (activeMode !== 'idle' || chords.length === 0) return;
  stopHarmonyPreview();
  const token = harmonyPreviewToken;

  const masterIn = await audioEngine.ensureStarted();
  if (token !== harmonyPreviewToken || activeMode !== 'idle') return;

  const padSampler = await loadSamplerSafe({
    folder: 'pad',
    urls: SAMPLE_PACK_MANIFEST.pad,
    attack: 0.015,
    release: 0.34,
    volume: -9,
    timeoutMs: 1200,
  });
  if (token !== harmonyPreviewToken || activeMode !== 'idle') {
    padSampler?.dispose();
    return;
  }

  const bus = new Tone.Gain(0.92).connect(masterIn);
  const padLp = new Tone.Filter({ type: 'lowpass', frequency: 3000, rolloff: -12 }).connect(bus);
  const subLp = new Tone.Filter({ type: 'lowpass', frequency: 120, rolloff: -24 }).connect(bus);
  const subBass = new Tone.MonoSynth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.008, decay: 0.1, sustain: 0.85, release: 0.12 },
    volume: -9,
  }).connect(subLp);
  const disposables: DisposableLike[] = [padLp, subLp, subBass];

  let padSynthFallback: Tone.PolySynth | null = null;
  if (padSampler) {
    padSampler.connect(padLp);
    disposables.push(padSampler);
  } else {
    padSynthFallback = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
      envelope: { attack: 0.018, decay: 0.2, sustain: 0.55, release: 0.28 },
      volume: -14,
    }).connect(padLp);
    disposables.push(padSynthFallback);
  }

  const stepSec = Math.max(0.28, Math.min(0.4, (60 / bpm) * 0.68));
  const noteDur = stepSec * 0.86;
  const now = Tone.now() + 0.02;

  chords.forEach((chordName, i) => {
    const voicing = CHORD_VOICINGS[chordName] ?? CHORD_VOICINGS.Am;
    const t = now + i * stepSec;
    if (padSampler) {
      padSampler.triggerAttackRelease(voicing.notes, noteDur, t, 0.68);
    } else {
      padSynthFallback?.triggerAttackRelease(voicing.notes, noteDur, t, 0.64);
    }
    const { subNote } = resolveEdmBassVoices(voicing.bass, 0);
    subBass.triggerAttackRelease(subNote, noteDur, t, 0.72);
  });

  const totalMs = Math.round((chords.length * stepSec + 0.45) * 1000);
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(timerId);
    if (activeHarmonyPreviewStop === cleanup) activeHarmonyPreviewStop = null;
    fadeOutAndDisposeSession(bus, disposables, 0.04);
  };
  const timerId = window.setTimeout(cleanup, totalMs);
  activeHarmonyPreviewStop = cleanup;
}

/**
 * Audition a Bass Rhythm pattern using the exact dual-layer Sub + Reese/Pluck EDM Bass voices.
 */
export async function previewBassPattern(
  pattern: BassPatternId,
  chordName: string,
  bpm: number
): Promise<void> {
  if (activeMode !== 'idle') return;
  stopHarmonyPreview();
  const token = harmonyPreviewToken;

  const masterIn = await audioEngine.ensureStarted();
  if (token !== harmonyPreviewToken || activeMode !== 'idle') return;

  const voicing = CHORD_VOICINGS[chordName] ?? CHORD_VOICINGS.Am;
  const stepSec = 60 / bpm / 4; // 16th note duration
  const style: 'reese' | 'pluck' = pattern === 'root_hold' ? 'reese' : 'pluck';

  const bus = new Tone.Gain(0.95).connect(masterIn);
  const subLp = new Tone.Filter({ type: 'lowpass', frequency: 120, rolloff: -24 }).connect(bus);
  const midHp = new Tone.Filter({ type: 'highpass', frequency: 115, rolloff: -24 }).connect(bus);
  const midLp = new Tone.Filter({ type: 'lowpass', frequency: 1450, rolloff: -12 }).connect(midHp);
  const midDist = new Tone.Distortion({ distortion: 0.14, wet: 0.25 }).connect(midLp);

  const subBass = new Tone.MonoSynth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.008, decay: 0.12, sustain: 0.9, release: 0.16 },
    volume: -6,
  }).connect(subLp);

  const midBass =
    style === 'reese'
      ? new Tone.MonoSynth({
          oscillator: { type: 'fatsawtooth', count: 2, spread: 16 },
          filter: { type: 'lowpass', rolloff: -24, Q: 1.3 },
          filterEnvelope: {
            attack: 0.014,
            decay: 0.35,
            sustain: 0.55,
            release: 0.16,
            baseFrequency: 170,
            octaves: 1.3,
          },
          envelope: { attack: 0.01, decay: 0.18, sustain: 0.8, release: 0.16 },
          volume: -10,
        }).connect(midDist)
      : new Tone.MonoSynth({
          oscillator: { type: 'sawtooth' },
          filter: { type: 'lowpass', rolloff: -24, Q: 1.8 },
          filterEnvelope: {
            attack: 0.004,
            decay: 0.14,
            sustain: 0.24,
            release: 0.08,
            baseFrequency: 185,
            octaves: 2.35,
          },
          envelope: { attack: 0.004, decay: 0.16, sustain: 0.38, release: 0.09 },
          volume: -9,
        }).connect(midDist);

  const disposables: DisposableLike[] = [subLp, midHp, midLp, midDist, subBass, midBass];

  const hits: Array<{ tick: number; durTicks: number; vel: number; offset: 0 | 7 | 12 }> =
    pattern === 'root_hold'
      ? [{ tick: 0, durTicks: 6.8, vel: 0.92, offset: 0 }]
      : pattern === 'eighth_pump'
        ? [
            { tick: 0, durTicks: 1.4, vel: 0.94, offset: 0 },
            { tick: 2, durTicks: 1.4, vel: 0.84, offset: 12 },
            { tick: 4, durTicks: 1.4, vel: 0.9, offset: 0 },
            { tick: 6, durTicks: 1.4, vel: 0.86, offset: 7 },
          ]
        : pattern === 'offbeat'
          ? [
              { tick: 1, durTicks: 1.8, vel: 0.9, offset: 0 },
              { tick: 5, durTicks: 1.8, vel: 0.84, offset: 12 },
            ]
          : [
              { tick: 0, durTicks: 1.8, vel: 0.92, offset: 0 },
              { tick: 3, durTicks: 1.8, vel: 0.86, offset: 7 },
              { tick: 6, durTicks: 1.5, vel: 0.82, offset: 12 },
            ];

  const now = Tone.now() + 0.02;
  hits.forEach((h) => {
    const t = now + h.tick * stepSec;
    const dur = Math.max(0.08, h.durTicks * stepSec);
    const { subNote, midNote, subVelScale, midVelScale } = resolveEdmBassVoices(
      voicing.bass,
      h.offset
    );
    subBass.triggerAttackRelease(subNote, dur, t, h.vel * subVelScale);
    midBass.triggerAttackRelease(midNote, dur, t, h.vel * midVelScale);
  });

  const totalMs = Math.round((8 * stepSec + 0.4) * 1000);
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(timerId);
    if (activeHarmonyPreviewStop === cleanup) activeHarmonyPreviewStop = null;
    fadeOutAndDisposeSession(bus, disposables, 0.04);
  };
  const timerId = window.setTimeout(cleanup, totalMs);
  activeHarmonyPreviewStop = cleanup;
}

/**
 * Audition a Pad Playing Style (sustain / stab / arp) using the localized Pad sampler.
 */
export async function previewPadStyle(
  style: PadStyleId,
  chordName: string,
  bpm: number
): Promise<void> {
  if (activeMode !== 'idle') return;
  stopHarmonyPreview();
  const token = harmonyPreviewToken;

  const masterIn = await audioEngine.ensureStarted();
  if (token !== harmonyPreviewToken || activeMode !== 'idle') return;

  const padSampler = await loadSamplerSafe({
    folder: 'pad',
    urls: SAMPLE_PACK_MANIFEST.pad,
    attack: 0.015,
    release: 0.34,
    volume: -9,
    timeoutMs: 1200,
  });
  if (token !== harmonyPreviewToken || activeMode !== 'idle') {
    padSampler?.dispose();
    return;
  }

  const voicing = CHORD_VOICINGS[chordName] ?? CHORD_VOICINGS.Am;
  const stepSec = 60 / bpm / 4;

  const bus = new Tone.Gain(0.92).connect(masterIn);
  const padLp = new Tone.Filter({ type: 'lowpass', frequency: 3200, rolloff: -12 }).connect(bus);
  const disposables: DisposableLike[] = [padLp];

  let padSynthFallback: Tone.PolySynth | null = null;
  if (padSampler) {
    padSampler.connect(padLp);
    disposables.push(padSampler);
  } else {
    padSynthFallback = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 24 },
      envelope: { attack: 0.018, decay: 0.2, sustain: 0.58, release: 0.3 },
      volume: -14,
    }).connect(padLp);
    disposables.push(padSynthFallback);
  }

  const trigger = (notes: string | string[], dur: number, time: number, vel: number) => {
    if (padSampler) {
      padSampler.triggerAttackRelease(notes, dur, time, vel);
    } else {
      padSynthFallback?.triggerAttackRelease(notes, dur, time, vel);
    }
  };

  const now = Tone.now() + 0.02;
  if (style === 'sustain') {
    trigger(voicing.notes, Math.max(0.55, stepSec * 6.5), now, 0.68);
  } else if (style === 'stab') {
    [
      { tick: 0, durTicks: 1.8 },
      { tick: 3, durTicks: 1.8 },
      { tick: 6, durTicks: 1.4 },
    ].forEach((h) => {
      trigger(voicing.notes, Math.max(0.1, h.durTicks * stepSec), now + h.tick * stepSec, 0.72);
    });
  } else {
    const arpPool = [
      voicing.notes[0],
      voicing.notes[1] ?? voicing.notes[0],
      voicing.notes[2] ?? voicing.notes[0],
      transposeOctaveUp(voicing.notes[0]),
    ];
    arpPool.forEach((note, idx) => {
      trigger(note, Math.max(0.12, stepSec * 1.8), now + idx * 2 * stepSec, 0.7);
    });
  }

  const totalMs = Math.round((8 * stepSec + 0.45) * 1000);
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(timerId);
    if (activeHarmonyPreviewStop === cleanup) activeHarmonyPreviewStop = null;
    fadeOutAndDisposeSession(bus, disposables, 0.04);
  };
  const timerId = window.setTimeout(cleanup, totalMs);
  activeHarmonyPreviewStop = cleanup;
}

/**
 * 1.2-second soft auditory preview sweep played immediately when toggling Riser ON in Step 3.
 */
export async function previewShortRiser(): Promise<void> {
  const masterIn = await audioEngine.ensureStarted();
  const fxBuffers = await getDecodedFolderBuffers('fx', SAMPLE_PACK_MANIFEST.fx, 1200);
  const bus = new Tone.Gain(0.9).connect(masterIn);
  const rev = new Tone.Reverb({ decay: 1.5, wet: 0.26 }).connect(bus);
  const disposables: DisposableLike[] = [rev];
  const activeSet = new Set<Tone.ToneBufferSource>();

  const now = Tone.now() + 0.01;
  const dur = 1.2;
  const riserBuf = fxBuffers?.riser ?? null;

  if (riserBuf) {
    // Play the climax upper half of the CC0 riser compressed cleanly into 1.2s
    const offset = Math.max(0, riserBuf.duration - 2.4);
    const segment = riserBuf.duration - offset;
    const rate = Math.max(1.0, segment / dur);
    triggerOneShotBuffer(riserBuf, rev, now, activeSet, {
      gain: 0.68,
      offset,
      duration: dur,
      playbackRate: rate,
      fadeIn: 0.05,
      fadeOut: 0.06,
    });
  } else {
    const filter = new Tone.Filter({ type: 'bandpass', frequency: 260, Q: 2.5 }).connect(rev);
    const noise = new Tone.Noise('white').connect(filter);
    noise.volume.value = -24;
    disposables.push(filter, noise);

    noise.start(now);
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(6800, now + dur * 0.92);
    noise.volume.setValueAtTime(-24, now);
    noise.volume.linearRampToValueAtTime(-11, now + dur * 0.85);
    noise.volume.linearRampToValueAtTime(-36, now + dur);
    noise.stop(now + dur + 0.02);
  }

  window.setTimeout(() => {
    activeSet.forEach((s) => {
      try {
        s.stop();
        s.dispose();
      } catch {
        // ignore
      }
    });
    fadeOutAndDisposeSession(bus, disposables, 0.05);
  }, 1750);
}
