import * as Tone from 'tone';
import { InstrumentCardData, InstrumentId } from '../../types/edm';
import { SidechainBus } from '../masterBus';
import { getDecodedFolderBuffers } from '../sampleCache';

export type InstrumentEngineType = 'sampler' | 'synth';

export interface InstrumentTuningParams {
  /** Filter brightness cutoff in Hz (250 – 12000) */
  cutoffHz: number;
  /** Envelope attack or decay shaping in seconds (0.01 – 1.2) */
  attackDecay: number;
  /** Reverb wet mix (0 – 0.85) */
  reverbWet: number;
  /** Stereo width / detune spread (0 – 80) */
  spread: number;
  /** Sidechain ducking depth (0 – 0.9) */
  sidechainDepth: number;
}

export interface InstrumentTuningLabels {
  attackDecayLabel: string;
  attackDecayHint: string;
  spreadHint: string;
}

export type SampleFolder =
  | 'piano'
  | 'guitar-acoustic'
  | 'violin'
  | 'drums'
  | 'supersaw'
  | 'pad'
  | 'vocal'
  | 'fx';

export interface SamplePackConfig {
  /** Subfolder under public/samples/ */
  folder: SampleFolder;
  /** Standard Tone.js note names (or one-shot keys) mapped to #-free local filenames (e.g. "F#3": "Fs3.mp3") */
  urls: Record<string, string>;
}

export interface InstrumentBuildContext {
  sessionBus: Tone.Gain;
  sidechainBus: SidechainBus;
  withDrums: boolean;
  params: InstrumentTuningParams;
  isCancelled: () => boolean;
}

export interface InstrumentAudioRig {
  disposables: Array<{ dispose?: () => void; stop?: () => void }>;
  applyTuning: (next: InstrumentTuningParams) => void;
  usedFallback?: boolean;
}

export interface InstrumentPlugin {
  id: InstrumentId;
  meta: InstrumentCardData;
  /** References the vector illustration & mini icon identifier */
  iconId: InstrumentId;
  engineType: InstrumentEngineType;
  sampleConfig?: SamplePackConfig;
  bpm: number;
  /** Total demo duration in seconds (2–5 bars, matches Transport loopEnd) */
  durationSec: number;
  /** Tone.Transport loopEnd marker (defaults to '4m') */
  loopEnd?: string;
  /** Whether the demo natively pulses sidechain even in solo mode */
  nativeSoloSidechain?: boolean;
  defaultParams: InstrumentTuningParams;
  tuningLabels: InstrumentTuningLabels;
  buildRig: (ctx: InstrumentBuildContext) => Promise<InstrumentAudioRig>;
}

/**
 * Dynamic base URL safe for root hosting and GitHub Pages subpaths.
 */
export function getSampleBaseUrl(folder: SamplePackConfig['folder']): string {
  const base = import.meta.env.BASE_URL || './';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}samples/${folder}/`;
}

export interface SafeSamplerOptions {
  folder: SamplePackConfig['folder'];
  urls: Record<string, string>;
  attack?: number;
  release?: number;
  volume?: number;
  timeoutMs?: number;
}

/**
 * Loads a Tone.Sampler from memory-cached decoded AudioBuffers (pre-fetched from public/samples/).
 * Passing pre-decoded AudioBuffers constructs Tone.Sampler synchronously without waiting on global
 * Tone.loaded() or Reverb offline IR generation. Returns null on failure/timeout for synth fallback.
 */
export async function loadSamplerSafe(
  options: SafeSamplerOptions
): Promise<Tone.Sampler | null> {
  const timeoutMs = options.timeoutMs ?? 5000;

  try {
    const decodedMap = await getDecodedFolderBuffers(
      options.folder,
      options.urls,
      timeoutMs
    );
    if (!decodedMap) {
      console.warn(
        `[SoundEngine] Sampler unavailable (${options.folder}), using synth fallback.`
      );
      return null;
    }

    const sampler = new Tone.Sampler({
      urls: decodedMap,
      attack: options.attack ?? 0.005,
      release: options.release ?? 1.2,
      volume: options.volume ?? -4,
    });
    return sampler;
  } catch (err) {
    console.warn(
      `[SoundEngine] Sampler init failed (${options.folder}), using synth fallback.`,
      err
    );
    return null;
  }
}
