import * as Tone from 'tone';
import { InstrumentId } from '../types/edm';
import { audioEngine } from './audioEngine';
import { getDefaultTuningParams, getInstrumentPlugin } from './instrumentRegistry';
import { attachBackingDrums, attachSidechainClock } from './instruments/backingDrums';
import { InstrumentAudioRig, InstrumentTuningParams } from './instruments/types';
import { createSessionBus, fadeOutAndDisposeSession, SidechainBus } from './masterBus';
import { isFolderDecoded } from './sampleCache';

// Per-instrument live tuning overrides (persist within page session, resettable anytime)
const liveTuningStore: Partial<Record<InstrumentId, InstrumentTuningParams>> = {};

let activeInstrumentId: InstrumentId | null = null;
let activeRig: InstrumentAudioRig | null = null;
let playRequestToken = 0;

export function getInstrumentTuning(id: InstrumentId): InstrumentTuningParams {
  const stored = liveTuningStore[id];
  return stored ? { ...stored } : getDefaultTuningParams(id);
}

export function updateInstrumentTuning(
  id: InstrumentId,
  next: InstrumentTuningParams
): InstrumentTuningParams {
  const snapshot: InstrumentTuningParams = { ...next };
  liveTuningStore[id] = snapshot;

  // Apply live to currently playing rig without interrupting playback
  if (activeInstrumentId === id && activeRig) {
    try {
      activeRig.applyTuning(snapshot);
    } catch {
      // ignore transient audio param errors
    }
  }
  return snapshot;
}

export function resetInstrumentTuning(id: InstrumentId): InstrumentTuningParams {
  const defaults = getDefaultTuningParams(id);
  delete liveTuningStore[id];
  if (activeInstrumentId === id && activeRig) {
    try {
      activeRig.applyTuning(defaults);
    } catch {
      // ignore
    }
  }
  return defaults;
}

export async function playInstrumentDemo(
  instrumentId: InstrumentId,
  withDrums: boolean,
  forceRestart = false
): Promise<void> {
  const sessionKey = `${instrumentId}:${withDrums ? 'drums' : 'solo'}`;
  const current = audioEngine.getState();

  if (!forceRestart && current.sourceKind === 'instrument' && current.sourceId === sessionKey) {
    if (current.isPlaying) {
      audioEngine.pauseCurrentToneSession();
    } else if (current.isPaused) {
      await audioEngine.resumeCurrentToneSession();
    }
    return;
  }

  // Cancel any in-flight async sampler load first
  playRequestToken++;

  await audioEngine.ensureStarted();
  audioEngine.stopAll(false);

  // Capture authoritative token & stop generation AFTER stopping previous session
  const requestToken = ++playRequestToken;
  const stopGen = audioEngine.getStopGeneration();

  const plugin = getInstrumentPlugin(instrumentId);
  const tuning = getInstrumentTuning(instrumentId);

  // If this sampler instrument hasn't decoded yet (e.g. cold tap within first second),
  // surface immediate visual feedback within 1 frame so the tap never feels frozen.
  if (
    plugin.engineType === 'sampler' &&
    plugin.sampleConfig &&
    !isFolderDecoded(plugin.sampleConfig.folder, plugin.sampleConfig.urls)
  ) {
    audioEngine.setLoadingSession(
      'instrument',
      sessionKey,
      `${plugin.meta.name}（${withDrums ? '带鼓点试听' : '单音色试听'}）`,
      `${plugin.meta.englishName} · 正在解码原声采样…`
    );
  }

  const transport = Tone.getTransport();
  transport.bpm.value = plugin.bpm;
  transport.loop = false;

  const hasCustomTuning = Boolean(liveTuningStore[instrumentId]);
  const effectiveSidechainDepth =
    withDrums && !hasCustomTuning && !plugin.nativeSoloSidechain
      ? 0.38
      : tuning.sidechainDepth;

  const sessionBus = createSessionBus();
  const sidechainBus = new SidechainBus(sessionBus, {
    depth: effectiveSidechainDepth,
    releaseSec: instrumentId === 'kick-sub' ? 0.16 : 0.18,
  });

  const disposables: Array<{ dispose?: () => void; stop?: () => void }> = [sidechainBus];
  const isCancelled = () =>
    requestToken !== playRequestToken || audioEngine.getStopGeneration() !== stopGen;

  // Build plugin audio rig (waits for Tone.loaded() on sampler instruments, falls back cleanly on error)
  const rig = await plugin.buildRig({
    sessionBus,
    sidechainBus,
    withDrums,
    params: { ...tuning, sidechainDepth: effectiveSidechainDepth },
    isCancelled,
  });

  disposables.push(...rig.disposables);

  // If user clicked another instrument or stopped while samples were loading, clean up immediately
  if (isCancelled()) {
    fadeOutAndDisposeSession(sessionBus, disposables, 0.02);
    return;
  }

  // Attach backing drums or silent sidechain clock so Sidechain Depth slider works live
  if (withDrums && instrumentId !== 'kick-sub') {
    const drumNodes = attachBackingDrums(sessionBus, sidechainBus, {
      stopAtTime: instrumentId === 'riser-snare' ? '3:3:0' : undefined,
    });
    disposables.push(...drumNodes);
  } else if (instrumentId !== 'kick-sub') {
    // Silent beat clock drives sidechain pumping natively for Supersaw and whenever user raises Sidechain slider
    const scClock = attachSidechainClock(
      sidechainBus,
      instrumentId === 'riser-snare' ? '3:3:0' : undefined
    );
    disposables.push(scClock);
  }

  activeInstrumentId = instrumentId;
  activeRig = rig;

  const stopEventId = transport.scheduleOnce(() => {
    Tone.getDraw().schedule(() => {
      if (audioEngine.getState().sourceId === sessionKey && audioEngine.getState().isPlaying) {
        audioEngine.finishOneShot();
      }
    }, Tone.now());
  }, plugin.durationSec + 0.15);

  transport.start('+0.05');

  const usedInstruments: InstrumentId[] =
    withDrums && instrumentId !== 'kick-sub'
      ? [instrumentId, 'kick-sub']
      : [instrumentId];

  const engineTag =
    plugin.engineType === 'sampler'
      ? rig.usedFallback
        ? '纯合成降级引擎'
        : '真实采样引擎'
      : '专业合成引擎';

  audioEngine.registerSession({
    sourceKind: 'instrument',
    sourceId: sessionKey,
    title: `${plugin.meta.name}（${withDrums ? '带鼓点试听' : '单音色试听'}）`,
    subtitle: `${plugin.meta.englishName} · ${engineTag} · ${plugin.bpm} BPM`,
    bpm: plugin.bpm,
    durationSec: plugin.durationSec,
    loop: false,
    instruments: usedInstruments,
    canTogglePause: true,
    onReplay: () => playInstrumentDemo(instrumentId, withDrums, true),
    onStop: () => {
      if (activeRig === rig) {
        activeRig = null;
        activeInstrumentId = null;
      }
      try {
        transport.clear(stopEventId);
      } catch {
        // ignore
      }
      fadeOutAndDisposeSession(sessionBus, disposables, 0.05);
    },
  });
}
