import * as Tone from 'tone';
import { InstrumentCardData, InstrumentId } from '../../types/edm';
import { SidechainBus } from '../masterBus';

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

export interface SamplePackConfig {
  /** Subfolder under public/samples/ */
  folder: 'piano' | 'guitar-acoustic' | 'violin';
  /** Standard Tone.js note names mapped to # -free local filenames (e.g. "F#3": "Fs3.mp3") */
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
  /** Total demo duration in seconds (2–4 bars) */
  durationSec: number;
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
 * Loads a Tone.Sampler from localized public/samples/ and waits for Tone.loaded().
 * Automatically returns null (triggering graceful synth fallback) on 404, decode failure, or timeout.
 */
export async function loadSamplerSafe(
  options: SafeSamplerOptions
): Promise<Tone.Sampler | null> {
  const baseUrl = getSampleBaseUrl(options.folder);
  const timeoutMs = options.timeoutMs ?? 6000;

  return new Promise<Tone.Sampler | null>((resolve) => {
    let settled = false;
    let sampler: Tone.Sampler | null = null;

    const finish = (result: Tone.Sampler | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!result && sampler) {
        try {
          sampler.dispose();
        } catch {
          // ignore
        }
      }
      resolve(result);
    };

    const timer = window.setTimeout(() => {
      console.warn(`[SoundEngine] Sampler load timeout (${options.folder}), using synth fallback.`);
      finish(null);
    }, timeoutMs);

    try {
      sampler = new Tone.Sampler({
        urls: options.urls,
        baseUrl,
        attack: options.attack ?? 0.005,
        release: options.release ?? 1.2,
        volume: options.volume ?? -4,
        onload: () => {
          void Tone.loaded()
            .then(() => finish(sampler))
            .catch(() => finish(null));
        },
        onerror: (err) => {
          console.warn(
            `[SoundEngine] Sampler load failed (${options.folder}), using synth fallback.`,
            err
          );
          finish(null);
        },
      });
    } catch (err) {
      console.warn(`[SoundEngine] Sampler init failed (${options.folder}), using synth fallback.`, err);
      finish(null);
    }
  });
}
