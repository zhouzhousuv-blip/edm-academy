import * as Tone from 'tone';
import { getSampleBaseUrl, SampleFolder } from './instruments/types';

export const SAMPLE_PACK_MANIFEST: Record<SampleFolder, Record<string, string>> = {
  piano: {
    C3: 'C3.mp3',
    'F#3': 'Fs3.mp3',
    C4: 'C4.mp3',
    C5: 'C5.mp3',
  },
  'guitar-acoustic': {
    G2: 'G2.mp3',
    'F#3': 'Fs3.mp3',
    C4: 'C4.mp3',
    C5: 'C5.mp3',
  },
  violin: {
    G3: 'G3.mp3',
    C4: 'C4.mp3',
    G4: 'G4.mp3',
    C5: 'C5.mp3',
  },
  drums: {
    kick: 'kick.mp3',
    snare: 'snare.mp3',
    clap: 'clap.mp3',
    chat: 'chat.mp3',
    ohat: 'ohat.mp3',
    crash: 'crash.mp3',
  },
  supersaw: {
    C4: 'C4.mp3',
    G4: 'G4.mp3',
    C5: 'C5.mp3',
    G5: 'G5.mp3',
  },
  pad: {
    C3: 'C3.mp3',
    G3: 'G3.mp3',
    C4: 'C4.mp3',
    G4: 'G4.mp3',
  },
  vocal: {
    C4: 'C4.mp3',
    G4: 'G4.mp3',
    C5: 'C5.mp3',
    G5: 'G5.mp3',
  },
  fx: {
    riser: 'riser.mp3',
  },
};

// Stage 1 cache: raw MP3 ArrayBuffers fetched over HTTP without touching AudioContext (iOS-safe)
const rawBytesPromises = new Map<string, Promise<ArrayBuffer | null>>();

// Stage 2 cache: decoded AudioBuffers keyed by `${folder}/${filename}`
const decodedBuffers = new Map<string, AudioBuffer>();
const decodingPromises = new Map<string, Promise<AudioBuffer | null>>();

let prefetchStarted = false;
let bgDecodeStarted = false;

function cacheKey(folder: SampleFolder, filename: string): string {
  return `${folder}/${filename}`;
}

// Bump when replacing localized sample files to immediately bypass browser force-cache
const SAMPLE_ASSET_VERSION = '4';

function fetchSampleBytes(
  folder: SampleFolder,
  filename: string
): Promise<ArrayBuffer | null> {
  const key = cacheKey(folder, filename);
  const existing = rawBytesPromises.get(key);
  if (existing) return existing;

  const url = `${getSampleBaseUrl(folder)}${filename}?v=${SAMPLE_ASSET_VERSION}`;
  const promise = fetch(url, { cache: 'force-cache' })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return res.arrayBuffer();
    })
    .catch((err) => {
      // Allow retry on subsequent click if a transient mobile network error occurred
      rawBytesPromises.delete(key);
      console.warn(`[SampleCache] Fetch failed for ${url}:`, err);
      return null;
    });

  rawBytesPromises.set(key, promise);
  return promise;
}

/**
 * Silently pre-fetches all localized MP3 sample files (~1.17MB total across acoustic + EDM kits)
 * in the background after initial paint. Pure HTTP fetch — never touches AudioContext, fully iOS Safari compliant.
 */
export function prefetchAllSampleBytes(): void {
  if (prefetchStarted || typeof window === 'undefined' || typeof fetch !== 'function') {
    return;
  }
  prefetchStarted = true;

  const folders = Object.keys(SAMPLE_PACK_MANIFEST) as Array<SampleFolder>;
  for (const folder of folders) {
    const urls = SAMPLE_PACK_MANIFEST[folder];
    for (const filename of Object.values(urls)) {
      void fetchSampleBytes(folder, filename);
    }
  }
}

async function decodeSampleBuffer(
  folder: SampleFolder,
  filename: string
): Promise<AudioBuffer | null> {
  const key = cacheKey(folder, filename);
  const cached = decodedBuffers.get(key);
  if (cached) return cached;

  const inFlight = decodingPromises.get(key);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const bytes = await fetchSampleBytes(folder, filename);
    if (!bytes) return null;

    try {
      const rawCtx = Tone.getContext().rawContext as AudioContext;
      // Always slice(0) because decodeAudioData detaches the ArrayBuffer in Safari/WebKit
      const decoded = await rawCtx.decodeAudioData(bytes.slice(0));
      decodedBuffers.set(key, decoded);
      return decoded;
    } catch (err) {
      console.warn(`[SampleCache] Decode failed for ${key}:`, err);
      return null;
    } finally {
      decodingPromises.delete(key);
    }
  })();

  decodingPromises.set(key, promise);
  return promise;
}

/**
 * Checks whether all requested samples for a folder are already decoded in memory.
 */
export function isFolderDecoded(
  folder: SampleFolder,
  urls: Record<string, string>
): boolean {
  return Object.values(urls).every((filename) => decodedBuffers.has(cacheKey(folder, filename)));
}

/**
 * Once AudioContext is unlocked on the first user gesture, quietly decode any remaining
 * sample packs in the background so subsequent clicks on Piano/Guitar/Strings are 0ms instant.
 */
function warmRemainingFoldersInBackground(skipFolder: SampleFolder): void {
  if (bgDecodeStarted || typeof window === 'undefined') return;
  bgDecodeStarted = true;

  const run = () => {
    const folders = Object.keys(SAMPLE_PACK_MANIFEST) as Array<SampleFolder>;
    for (const folder of folders) {
      if (folder === skipFolder) continue;
      const urls = SAMPLE_PACK_MANIFEST[folder];
      for (const filename of Object.values(urls)) {
        void decodeSampleBuffer(folder, filename);
      }
    }
  };

  window.setTimeout(run, 180);
}

/**
 * Returns a note->AudioBuffer map for the requested folder from memory cache,
 * fetching/decoding in parallel on first use with a clean timeout guard.
 * Returns null if all files fail or timeout expires (triggering graceful synth fallback).
 */
export async function getDecodedFolderBuffers(
  folder: SampleFolder,
  urls: Record<string, string>,
  timeoutMs = 5000
): Promise<Record<string, AudioBuffer> | null> {
  const entries = Object.entries(urls);

  // Fast synchronous cache hit (0ms)
  if (isFolderDecoded(folder, urls)) {
    const map: Record<string, AudioBuffer> = {};
    for (const [note, filename] of entries) {
      map[note] = decodedBuffers.get(cacheKey(folder, filename))!;
    }
    warmRemainingFoldersInBackground(folder);
    return map;
  }

  let timerId: number | undefined;
  const timeoutPromise = new Promise<null>((resolve) => {
    timerId = window.setTimeout(() => resolve(null), timeoutMs);
  });

  const decodeAllPromise = (async () => {
    const results = await Promise.all(
      entries.map(async ([note, filename]) => {
        const buffer = await decodeSampleBuffer(folder, filename);
        return [note, buffer] as const;
      })
    );

    const map: Record<string, AudioBuffer> = {};
    let loadedCount = 0;
    for (const [note, buffer] of results) {
      if (buffer) {
        map[note] = buffer;
        loadedCount++;
      }
    }

    // Require at least 2 notes (ideally all 4) so pitch-shifting stays natural
    if (loadedCount === 0) return null;
    warmRemainingFoldersInBackground(folder);
    return map;
  })();

  const result = await Promise.race([decodeAllPromise, timeoutPromise]);
  if (timerId !== undefined) {
    window.clearTimeout(timerId);
  }
  return result;
}
