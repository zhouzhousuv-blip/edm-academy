import * as Tone from 'tone';
import { AnalyzerTrackSlot, AudioSourceKind, InstrumentId, PlaybackState } from '../types/edm';
import { detectDeviceCapability } from '../utils/deviceCapability';
import { masterBus } from './masterBus';
import { SongEffectBus, SongEffectProcessor } from './songPlayerBus';
import {
  createDefaultStemMixerState,
  StemMixerBus,
  StemMixerState,
} from './stemMixerBus';
import { SeparatedStemBuffers } from './stemSeparator';
import { MidSideVocalReducer, VocalReducerSettings } from './vocalReducer';

interface AnalyzerTrackBuffer {
  buffer: AudioBuffer;
  title: string;
  bpm: number | null;
  avgRms: number;
  instruments: InstrumentId[];
  miniPeaks: number[];
  offsetSec: number;
}

type Listener = (state: PlaybackState) => void;

interface ActiveSession {
  sourceKind: AudioSourceKind;
  sourceId: string;
  title: string;
  subtitle: string;
  bpm: number | null;
  durationSec: number;
  loop: boolean;
  instruments?: InstrumentId[];
  getDynamicInstruments?: (timeSec: number) => InstrumentId[];
  onStop?: () => void;
  onPauseToggle?: () => void;
  onReplay?: () => Promise<void>;
  getTimeSec?: () => number;
  canTogglePause?: boolean;
}

const FFT_BAR_COUNT = 28;
const IDLE_BANDS = new Array<number>(FFT_BAR_COUNT).fill(0);

function computeMiniPeaks(buffer: AudioBuffer, binCount = 36): number[] {
  const ch = buffer.getChannelData(0);
  const len = ch.length;
  const perBin = Math.max(1, Math.floor(len / binCount));
  const raw = new Array<number>(binCount).fill(0);
  let maxVal = 1e-4;
  for (let b = 0; b < binCount; b++) {
    const start = b * perBin;
    const end = Math.min(len, start + perBin);
    const step = Math.max(1, Math.floor((end - start) / 200));
    let peak = 0;
    for (let i = start; i < end; i += step) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
    raw[b] = peak;
    if (peak > maxVal) maxVal = peak;
  }
  return raw.map((v) => Math.max(0.12, Math.min(1, v / maxVal)));
}

function sameInstruments(a: InstrumentId[], b: InstrumentId[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

class GlobalAudioEngine {
  private initialized = false;

  private listeners = new Set<Listener>();
  private rafId: number | null = null;
  private session: ActiveSession | null = null;
  private oneShotFinished = false;
  private stopGeneration = 0;

  // Uploaded song Web Audio playback state (supports single track A + dual A/B comparison via SongEffectBus)
  private songPlayerBus: SongEffectBus | null = null;
  private songBusConnectedToMaster = false;
  private vocalReducer: MidSideVocalReducer | null = null;
  private vocalReducerSettings: VocalReducerSettings = { enabled: false, strength: 85 };

  // Desktop single-track AI 4-Stem synchronized mixer state
  private stemMixerBus: StemMixerBus | null = null;
  private analyzerStems: SeparatedStemBuffers | null = null;
  private stemMixerState: StemMixerState = createDefaultStemMixerState();

  private analyzerTracks: Record<AnalyzerTrackSlot, AnalyzerTrackBuffer | null> = {
    A: null,
    B: null,
  };
  private activeAnalyzerSlot: AnalyzerTrackSlot = 'A';
  private analyzerLoudnessMatch = false;
  private activeAnalyzerRange: { startSec: number; endSec: number } | null = null;

  private state: PlaybackState = {
    isPlaying: false,
    isPaused: false,
    loadingSourceId: null,
    sourceKind: 'idle',
    sourceId: null,
    title: '准备就绪 · 点击任意模块试听电音',
    subtitle: 'Tone.js 实时合成引擎 · 零外部音频依赖',
    bpm: null,
    progress: 0,
    currentTimeSec: 0,
    durationSec: 0,
    meterLevel: 0,
    meterBands: [...IDLE_BANDS],
    songMiniPeaks: null,
    activeInstruments: [],
    masterVolume: 0.82,
    canTogglePause: false,
  };

  public async ensureStarted(): Promise<Tone.Gain> {
    const input = await masterBus.ensureInitialized(this.state.masterVolume);
    this.initialized = true;
    return input;
  }

  public getMasterInput(): Tone.Gain {
    if (!this.initialized) {
      throw new Error('AudioEngine not started yet');
    }
    return masterBus.input;
  }

  public getState(): PlaybackState {
    return this.state;
  }

  public getStopGeneration(): number {
    return this.stopGeneration;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snapshot: PlaybackState = {
      ...this.state,
      meterBands: [...this.state.meterBands],
      activeInstruments: [...this.state.activeInstruments],
    };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public setMasterVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state.masterVolume = clamped;
    if (this.initialized && this.state.isPlaying) {
      masterBus.setVolume(clamped, 0.04);
    }
    if (this.songPlayerBus && !this.songBusConnectedToMaster) {
      this.songPlayerBus.setMasterTrim(clamped, 0.03);
    }
    if (this.stemMixerBus && !this.songBusConnectedToMaster) {
      this.stemMixerBus.setMasterTrim(clamped, 0.03);
    }
    this.emit();
  }

  public updateActiveInstruments(instruments: InstrumentId[]) {
    if (!sameInstruments(this.state.activeInstruments, instruments)) {
      this.state = {
        ...this.state,
        activeInstruments: [...instruments],
      };
      this.emit();
    }
  }

  /**
   * Pause the active Tone.js session in place:
   * - freezes Tone.Transport at the exact beat
   * - mutes masterGain cleanly (so sustained reverb/noise stops cleanly)
   * - preserves progress and frozen green FFT waveform bars
   */
  public pauseCurrentToneSession() {
    if (!this.session || !this.state.isPlaying) return;
    try {
      Tone.getTransport().pause();
    } catch {
      // ignore
    }
    masterBus.fadeOut(0.05);
    this.stopAnimationLoop();

    // Ensure frozen waveform bars look visibly alive at pause moment even if paused on a quiet beat
    const frozenBands = this.state.meterBands.map((v) =>
      Math.max(0.18, Number.isFinite(v) ? v : 0.22)
    );

    this.state = {
      ...this.state,
      isPlaying: false,
      isPaused: true,
      meterBands: frozenBands,
      canTogglePause: true,
    };
    this.emit();
  }

  /**
   * Resume a paused Tone.js session right from the preserved beat & timestamp!
   */
  public async resumeCurrentToneSession(): Promise<boolean> {
    if (!this.session) return false;
    if (this.oneShotFinished && this.session.onReplay) {
      await this.session.onReplay();
      return true;
    }
    await Tone.start();
    masterBus.fadeIn(this.state.masterVolume, 0.04);
    try {
      Tone.getTransport().start();
    } catch {
      return false;
    }
    this.state = {
      ...this.state,
      isPlaying: true,
      isPaused: false,
      canTogglePause: true,
    };
    this.startAnimationLoop();
    this.emit();
    return true;
  }

  /**
   * Called when a finite one-shot instrument demo reaches the end naturally:
   * keeps the bar in green paused/completed state (with its instrument icon) so Play replays it cleanly.
   */
  public finishOneShot() {
    if (!this.session) return;
    try {
      Tone.getTransport().pause();
    } catch {
      // ignore
    }
    masterBus.fadeOut(0.05);
    this.stopAnimationLoop();
    this.oneShotFinished = true;

    const frozenBands = this.state.meterBands.map((v) =>
      Math.max(0.2, Number.isFinite(v) ? v : 0.25)
    );

    this.state = {
      ...this.state,
      isPlaying: false,
      isPaused: true,
      progress: 1,
      currentTimeSec: this.state.durationSec,
      meterBands: frozenBands,
      canTogglePause: true,
    };
    this.emit();
  }

  public setLoadingSession(
    sourceKind: AudioSourceKind,
    sourceId: string,
    title: string,
    subtitle = '正在载入原声采样…'
  ) {
    this.state = {
      ...this.state,
      isPlaying: false,
      isPaused: false,
      loadingSourceId: sourceId,
      sourceKind,
      sourceId,
      title,
      subtitle,
      canTogglePause: false,
    };
    this.emit();
  }

  public stopAll(preserveSongTrack = false) {
    this.stopGeneration++;
    try {
      const transport = Tone.getTransport();
      transport.stop();
      transport.cancel(0);
      transport.position = 0;
    } catch {
      // ignore
    }

    if (this.session?.onStop) {
      try {
        this.session.onStop();
      } catch {
        // ignore disposal errors
      }
    }
    this.session = null;
    this.oneShotFinished = false;

    this.stopSongSourceOnly();
    this.stopAnimationLoop();

    const activeTrack = this.analyzerTracks[this.activeAnalyzerSlot];
    if (preserveSongTrack && activeTrack) {
      const dur = activeTrack.buffer.duration;
      this.state = {
        ...this.state,
        isPlaying: false,
        isPaused: true,
        loadingSourceId: null,
        sourceKind: 'analyzer',
        sourceId: `analyzer-${this.activeAnalyzerSlot}`,
        title: activeTrack.title,
        subtitle: '已暂停 · 按空格键或点击波形继续播放',
        progress: dur > 0 ? activeTrack.offsetSec / dur : 0,
        currentTimeSec: activeTrack.offsetSec,
        durationSec: dur,
        songMiniPeaks: activeTrack.miniPeaks,
        activeInstruments: activeTrack.instruments,
        canTogglePause: true,
      };
    } else {
      this.state = {
        ...this.state,
        isPlaying: false,
        isPaused: false,
        loadingSourceId: null,
        sourceKind: 'idle',
        sourceId: null,
        title: '准备就绪 · 点击任意模块试听电音',
        subtitle: 'Tone.js 实时合成引擎 · 零外部音频依赖',
        bpm: null,
        progress: 0,
        currentTimeSec: 0,
        durationSec: 0,
        meterLevel: 0,
        meterBands: [...IDLE_BANDS],
        activeInstruments: [],
        canTogglePause: false,
      };
    }
    this.emit();
  }

  public registerSession(session: ActiveSession) {
    this.session = session;
    this.oneShotFinished = false;
    masterBus.fadeIn(this.state.masterVolume, 0.02);
    const initialInstruments = session.getDynamicInstruments
      ? session.getDynamicInstruments(0)
      : session.instruments || [];

    this.state = {
      ...this.state,
      isPlaying: true,
      isPaused: false,
      loadingSourceId: null,
      sourceKind: session.sourceKind,
      sourceId: session.sourceId,
      title: session.title,
      subtitle: session.subtitle,
      bpm: session.bpm,
      progress: 0,
      currentTimeSec: 0,
      durationSec: session.durationSec,
      activeInstruments: initialInstruments,
      canTogglePause: session.canTogglePause ?? true,
    };
    this.startAnimationLoop();
    this.emit();
  }

  // ---- Local Uploaded Song Buffer Playback (Transparent Hi-Fi SongEffectBus + Dual A/B Support) ----

  /**
   * Uploaded commercial songs are already mastered; bypass the synth MasterBus EQ3 + Compressor
   * and route directly to rawCtx.destination for bit-transparent hi-fi playback on Safari & Chrome.
   */
  private getSongBusDestination(): { rawCtx: AudioContext; destination: AudioNode } {
    const rawCtx = Tone.getContext().rawContext as AudioContext;
    this.songBusConnectedToMaster = false;
    return { rawCtx, destination: rawCtx.destination };
  }

  /**
   * Synchronously trigger AudioContext unlock inside the user gesture and guard with a short timeout.
   * Handles both 'suspended' and WebKit/iOS Chrome's 'interrupted' state after OS File Picker returns.
   */
  private async ensureRawContextRunning(rawCtx: AudioContext): Promise<void> {
    const state = rawCtx.state as string;
    if (state === 'running') return;

    // Kick resume() immediately before any await so Chrome preserves the user-gesture activation
    const resumePromise = rawCtx.resume().catch(() => {});
    const toneStartPromise = Tone.start().catch(() => {});

    await Promise.race([
      Promise.all([resumePromise, toneStartPromise]),
      new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
    ]);

    // If still interrupted/suspended on iOS/Chrome, fire one extra non-blocking nudge
    if ((rawCtx.state as string) !== 'running') {
      void rawCtx.resume().catch(() => {});
    }
  }

  private ensureSongPlayerBus(): SongEffectBus {
    if (this.songPlayerBus) return this.songPlayerBus;
    const { rawCtx, destination } = this.getSongBusDestination();
    this.songPlayerBus = new SongEffectBus(rawCtx, destination);
    // True-bypass by default: only mount Mid-Side vocal reducer when actually enabled
    if (this.vocalReducerSettings.enabled && this.vocalReducerSettings.strength > 0) {
      this.vocalReducer = new MidSideVocalReducer(rawCtx, this.vocalReducerSettings);
      this.songPlayerBus.attachEffect(this.vocalReducer);
    }
    return this.songPlayerBus;
  }

  private ensureStemMixerBus(): StemMixerBus {
    if (this.stemMixerBus) return this.stemMixerBus;
    const { rawCtx, destination } = this.getSongBusDestination();
    this.stemMixerBus = new StemMixerBus(rawCtx, destination);
    this.stemMixerBus.applyMixerState(this.stemMixerState, true);
    return this.stemMixerBus;
  }

  public getAudioContext(): AudioContext {
    return Tone.getContext().rawContext as AudioContext;
  }

  /**
   * Real-time kick-protecting Mid-Side vocal reduction (mobile single, desktop default, and dual A/B).
   * Uses true hardware-clean bypass when disabled so normal song playback stays uncolored on Safari.
   */
  public setAnalyzerVocalReduction(settings: VocalReducerSettings) {
    this.vocalReducerSettings = {
      enabled: settings.enabled,
      strength: Math.max(0, Math.min(100, settings.strength)),
    };
    if (!this.songPlayerBus) return;

    const shouldActivate =
      this.vocalReducerSettings.enabled && this.vocalReducerSettings.strength > 0;

    if (shouldActivate) {
      if (!this.vocalReducer) {
        const rawCtx = Tone.getContext().rawContext as AudioContext;
        this.vocalReducer = new MidSideVocalReducer(rawCtx, this.vocalReducerSettings);
        this.songPlayerBus.attachEffect(this.vocalReducer);
      } else {
        this.vocalReducer.update(this.vocalReducerSettings);
      }
    } else if (this.vocalReducer) {
      // Detach & dispose matrix completely for transparent bypass
      this.songPlayerBus.attachEffect(null);
      this.vocalReducer = null;
    }
  }

  /**
   * Attach or thoroughly release desktop AI 4-stem separated buffers.
   */
  public setAnalyzerStems(stems: SeparatedStemBuffers | null) {
    const wasPlayingA =
      this.state.sourceKind === 'analyzer' &&
      this.state.sourceId === 'analyzer-A' &&
      this.state.isPlaying;
    const resumeSec = wasPlayingA ? this.state.currentTimeSec : 0;

    if (!stems) {
      this.clearAnalyzerStems();
      return;
    }

    this.analyzerStems = stems;
    if (this.stemMixerBus) {
      this.stemMixerBus.applyMixerState(this.stemMixerState, true);
    }

    // If Track A was actively playing in Single Mode, seamlessly transition into 4-stem sync playback!
    if (wasPlayingA && !this.analyzerTracks.B) {
      void this.playAnalyzerTrack('A', resumeSec);
    }
  }

  public clearAnalyzerStems() {
    const wasPlayingStems =
      this.state.sourceKind === 'analyzer' &&
      this.state.isPlaying &&
      Boolean(this.stemMixerBus?.isActive());

    const trackA = this.analyzerTracks.A;
    if (wasPlayingStems && trackA && this.stemMixerBus) {
      trackA.offsetSec = this.stemMixerBus.getElapsedSec(trackA.buffer.duration);
    }

    if (this.stemMixerBus) {
      this.stemMixerBus.stop();
    }
    this.analyzerStems = null;
    this.stemMixerState = createDefaultStemMixerState();

    // Sync UI play/pause button state cleanly if stems were actively playing
    if (wasPlayingStems) {
      this.stopAll(Boolean(trackA));
    }
  }

  public setAnalyzerStemMixerState(next: StemMixerState) {
    this.stemMixerState = {
      vocals: { ...next.vocals },
      drums: { ...next.drums },
      bass: { ...next.bass },
      other: { ...next.other },
    };
    if (this.stemMixerBus) {
      this.stemMixerBus.applyMixerState(this.stemMixerState, false);
    }
  }

  /**
   * Phase 2 extension point: attach a real-time vocal reducer or 4-stem mixer processor
   * directly into the Song Analyzer playback chain.
   */
  public attachAnalyzerEffectProcessor(processor: SongEffectProcessor | null) {
    if (!this.songPlayerBus) {
      if (!processor) return;
      this.ensureSongPlayerBus();
    }
    this.songPlayerBus?.attachEffect(processor);
  }

  public getActiveAnalyzerSlot(): AnalyzerTrackSlot {
    return this.activeAnalyzerSlot;
  }

  public getAnalyzerLoudnessCompensation(): {
    gainA: number;
    gainB: number;
    dbA: number;
    dbB: number;
  } {
    const a = this.analyzerTracks.A;
    const b = this.analyzerTracks.B;
    if (!this.analyzerLoudnessMatch || !a || !b) {
      return { gainA: 1, gainB: 1, dbA: 0, dbB: 0 };
    }
    // Geometric mean target so louder track attenuates gently and quieter track lifts safely
    const rmsA = Math.max(0.008, a.avgRms);
    const rmsB = Math.max(0.008, b.avgRms);
    const targetRms = Math.sqrt(rmsA * rmsB);
    const gainA = Math.max(0.4, Math.min(1.85, targetRms / rmsA));
    const gainB = Math.max(0.4, Math.min(1.85, targetRms / rmsB));
    return {
      gainA,
      gainB,
      dbA: Number((20 * Math.log10(gainA)).toFixed(1)),
      dbB: Number((20 * Math.log10(gainB)).toFixed(1)),
    };
  }

  public setAnalyzerLoudnessMatch(enabled: boolean) {
    this.analyzerLoudnessMatch = enabled;
    if (this.state.sourceKind === 'analyzer' && this.songPlayerBus) {
      const comp = this.getAnalyzerLoudnessCompensation();
      const gain = this.activeAnalyzerSlot === 'A' ? comp.gainA : comp.gainB;
      this.songPlayerBus.setLoudnessGain(gain, 0.04);
    }
  }

  public setAnalyzerTrack(
    slot: AnalyzerTrackSlot,
    payload: {
      buffer: AudioBuffer;
      title: string;
      bpm: number | null;
      avgRms: number;
      instruments?: InstrumentId[];
    } | null
  ) {
    // Always stop analyzer playback when modifying either track slot to prevent stale audio
    if (this.state.sourceKind === 'analyzer') {
      this.stopAll(false);
    }

    // Thoroughly release 4-stem AI buffers whenever Track A is replaced or removed
    if (slot === 'A') {
      this.clearAnalyzerStems();
    }

    if (!payload) {
      this.analyzerTracks[slot] = null;
      // If active slot was cleared, point active slot to whichever track remains
      if (this.activeAnalyzerSlot === slot) {
        const other: AnalyzerTrackSlot = slot === 'A' ? 'B' : 'A';
        this.activeAnalyzerSlot = this.analyzerTracks[other] ? other : 'A';
      }
      const remaining = this.analyzerTracks[this.activeAnalyzerSlot];
      this.state = {
        ...this.state,
        songMiniPeaks: remaining ? remaining.miniPeaks : null,
      };
      this.emit();
      return;
    }

    const entry: AnalyzerTrackBuffer = {
      buffer: payload.buffer,
      title: payload.title,
      bpm: payload.bpm,
      avgRms: Math.max(0.008, payload.avgRms || 0.1),
      instruments:
        payload.instruments && payload.instruments.length > 0
          ? payload.instruments
          : ['kick-sub', 'supersaw-synth', 'reverb-piano'],
      miniPeaks: computeMiniPeaks(payload.buffer, 36),
      offsetSec: 0,
    };

    this.analyzerTracks[slot] = entry;
    if (!this.analyzerTracks[this.activeAnalyzerSlot]) {
      this.activeAnalyzerSlot = slot;
    }

    const activeTrack = this.analyzerTracks[this.activeAnalyzerSlot] || entry;
    this.state = {
      ...this.state,
      songMiniPeaks: activeTrack.miniPeaks,
      bpm: this.state.isPlaying ? this.state.bpm : activeTrack.bpm,
    };
    this.emit();
  }

  /** Backward-compatible single-track setter (maps to Slot A). */
  public setAnalyzedSongBuffer(
    buffer: AudioBuffer | null,
    title: string,
    bpm: number | null,
    instruments?: InstrumentId[],
    avgRms = 0.12
  ) {
    if (!buffer) {
      this.setAnalyzerTrack('A', null);
      return;
    }
    this.setAnalyzerTrack('A', { buffer, title, bpm, avgRms, instruments });
  }

  private stopSongSourceOnly() {
    if (this.songPlayerBus) {
      this.songPlayerBus.stop();
    }
    if (this.stemMixerBus) {
      this.stemMixerBus.stop();
    }
  }

  public async playAnalyzerTrack(
    slot: AnalyzerTrackSlot,
    startSec?: number,
    options?: {
      rangeStartSec?: number;
      rangeEndSec?: number;
      loopRange?: boolean;
    }
  ) {
    const track = this.analyzerTracks[slot];
    if (!track) return;

    // Unlock AudioContext immediately inside the user tap gesture (handles both 'suspended' & 'interrupted')
    const rawCtx = Tone.getContext().rawContext as AudioContext;
    await this.ensureRawContextRunning(rawCtx);

    const duration = track.buffer.duration;
    const rangeStart =
      typeof options?.rangeStartSec === 'number'
        ? Math.max(0, Math.min(duration - 0.1, options.rangeStartSec))
        : null;
    const rangeEnd =
      typeof options?.rangeEndSec === 'number'
        ? Math.max(0.1, Math.min(duration, options.rangeEndSec))
        : null;

    let targetSec =
      typeof startSec === 'number'
        ? Math.max(0, Math.min(duration - 0.02, startSec))
        : track.offsetSec;

    if (rangeStart !== null && rangeEnd !== null && rangeEnd > rangeStart) {
      if (targetSec < rangeStart || targetSec >= rangeEnd - 0.05) {
        targetSec = rangeStart;
      }
      this.activeAnalyzerRange = { startSec: rangeStart, endSec: rangeEnd };
    } else {
      this.activeAnalyzerRange = null;
    }

    // Stop any previous playback (Tone or Web Audio) strictly before starting new track
    this.stopAll(false);

    if ((rawCtx.state as string) !== 'running') {
      await this.ensureRawContextRunning(rawCtx);
    }

    this.activeAnalyzerSlot = slot;
    track.offsetSec = targetSec;

    const hasBothTracks = Boolean(this.analyzerTracks.A && this.analyzerTracks.B);
    const useFourStemMixer = slot === 'A' && Boolean(this.analyzerStems) && !hasBothTracks;

    const slotPrefix = hasBothTracks ? `[曲目 ${slot}] ` : '';

    if (useFourStemMixer && this.analyzerStems) {
      const stemBus = this.ensureStemMixerBus();
      const stemTrim = this.songBusConnectedToMaster ? 1 : this.state.masterVolume;
      stemBus.applyMixerState(this.stemMixerState, true);
      stemBus.playStems(this.analyzerStems, {
        startSec: targetSec,
        masterTrim: stemTrim,
        onEnded: () => {
          if (
            this.state.sourceKind === 'analyzer' &&
            this.state.sourceId === 'analyzer-A' &&
            this.state.isPlaying
          ) {
            track.offsetSec = 0;
            this.stopAll(true);
          }
        },
      });
    } else {
      const bus = this.ensureSongPlayerBus();
      const masterTrim = this.songBusConnectedToMaster ? 1 : this.state.masterVolume;
      const comp = this.getAnalyzerLoudnessCompensation();
      const loudnessGain = slot === 'A' ? comp.gainA : comp.gainB;
      const playDuration =
        this.activeAnalyzerRange !== null
          ? Math.max(0.1, this.activeAnalyzerRange.endSec - targetSec)
          : undefined;

      bus.playBuffer(track.buffer, {
        startSec: targetSec,
        durationSec: playDuration,
        loudnessGain,
        masterTrim,
        onEnded: () => {
          if (
            this.state.sourceKind === 'analyzer' &&
            this.state.sourceId === `analyzer-${slot}` &&
            this.state.isPlaying
          ) {
            if (options?.loopRange && this.activeAnalyzerRange) {
              void this.playAnalyzerTrack(slot, this.activeAnalyzerRange.startSec, options);
            } else {
              track.offsetSec = this.activeAnalyzerRange ? this.activeAnalyzerRange.startSec : 0;
              this.stopAll(true);
            }
          }
        },
      });
    }

    this.state = {
      ...this.state,
      songMiniPeaks: track.miniPeaks,
    };

    this.registerSession({
      sourceKind: 'analyzer',
      sourceId: `analyzer-${slot}`,
      title: `${slotPrefix}${track.title || '已上传音频'}`,
      subtitle: useFourStemMixer
        ? 'AI 四轨同步混音台 · 点击波形或段落可无缝跳转'
        : hasBothTracks
          ? detectDeviceCapability().isMobile
            ? '双曲 A/B 对比播放 · 点击按钮或波形随时切听'
            : '双曲 A/B 对比播放 · Tab 键秒切 · 空格暂停'
          : '本地离线波形播放 · 点击波形可任意跳转',
      bpm: track.bpm,
      durationSec: duration,
      loop: false,
      instruments: track.instruments,
      canTogglePause: true,
      getTimeSec: () => {
        if (useFourStemMixer && this.stemMixerBus && this.stemMixerBus.isActive()) {
          return this.stemMixerBus.getElapsedSec(duration);
        }
        if (!this.songPlayerBus || !this.songPlayerBus.isActive()) return track.offsetSec;
        return this.songPlayerBus.getElapsedSec(duration);
      },
      onPauseToggle: () => {
        this.pauseAnalyzedSong();
      },
      onStop: () => {
        this.stopSongSourceOnly();
      },
    });
  }

  /** Backward-compatible play entry point used by StickyAudioBar seek & single-track playback. */
  public async playAnalyzedSong(startSec?: number, bpm?: number | null) {
    const slot = this.analyzerTracks[this.activeAnalyzerSlot]
      ? this.activeAnalyzerSlot
      : this.analyzerTracks.A
        ? 'A'
        : 'B';
    const track = this.analyzerTracks[slot];
    if (!track) return;
    if (typeof bpm === 'number') {
      track.bpm = bpm;
    }
    await this.playAnalyzerTrack(slot, startSec);
  }

  public pauseAnalyzedSong() {
    const track = this.analyzerTracks[this.activeAnalyzerSlot];
    if (!track || this.state.sourceKind !== 'analyzer') return;
    if (this.state.isPlaying) {
      if (this.stemMixerBus && this.stemMixerBus.isActive()) {
        track.offsetSec = this.stemMixerBus.getElapsedSec(track.buffer.duration);
      } else if (this.songPlayerBus && this.songPlayerBus.isActive()) {
        track.offsetSec = this.songPlayerBus.getElapsedSec(track.buffer.duration);
      }
      this.stopAll(true);
    } else {
      const rangeOpts = this.activeAnalyzerRange
        ? {
            rangeStartSec: this.activeAnalyzerRange.startSec,
            rangeEndSec: this.activeAnalyzerRange.endSec,
            loopRange: true,
          }
        : undefined;
      void this.playAnalyzerTrack(this.activeAnalyzerSlot, track.offsetSec, rangeOpts);
    }
  }

  public togglePlayPause() {
    if (this.state.sourceKind === 'analyzer' && this.analyzerTracks[this.activeAnalyzerSlot]) {
      if (this.state.isPlaying) {
        this.pauseAnalyzedSong();
      } else {
        const track = this.analyzerTracks[this.activeAnalyzerSlot]!;
        const rangeOpts = this.activeAnalyzerRange
          ? {
              rangeStartSec: this.activeAnalyzerRange.startSec,
              rangeEndSec: this.activeAnalyzerRange.endSec,
              loopRange: true,
            }
          : undefined;
        void this.playAnalyzerTrack(this.activeAnalyzerSlot, track.offsetSec, rangeOpts);
      }
      return;
    }

    if (this.session) {
      if (this.state.isPlaying) {
        this.pauseCurrentToneSession();
      } else {
        void this.resumeCurrentToneSession();
      }
    }
  }

  private startAnimationLoop() {
    this.stopAnimationLoop();
    const tick = () => {
      if (!this.state.isPlaying) {
        this.rafId = null;
        return;
      }

      let currentSec = this.state.currentTimeSec;
      if (this.session?.getTimeSec) {
        currentSec = this.session.getTimeSec();
      } else {
        const transportSec = Tone.getTransport().seconds;
        if (this.session && this.session.durationSec > 0) {
          currentSec = this.session.loop
            ? transportSec % this.session.durationSec
            : Math.min(this.session.durationSec, transportSec);
        }
      }

      const duration = this.session?.durationSec || 1;
      const progress = Math.max(0, Math.min(1, currentSec / duration));

      // Live instrument icons if session updates dynamically over time (e.g. 16s Climax)
      const nextInstruments = this.session?.getDynamicInstruments
        ? this.session.getDynamicInstruments(currentSec)
        : this.state.activeInstruments;

      let level = 0;
      const bands = new Array<number>(FFT_BAR_COUNT).fill(0);
      const meter = masterBus.getMeter();
      const fft = masterBus.getFft();
      if (meter) {
        const val = meter.getValue();
        const num = Array.isArray(val) ? Math.max(...val) : val;
        level = Math.max(0, Math.min(1, Number.isFinite(num) ? num * 1.4 : 0));
      }
      if (fft) {
        const vals = fft.getValue();
        if (vals && vals.length >= FFT_BAR_COUNT) {
          for (let i = 0; i < FFT_BAR_COUNT; i++) {
            const binIdx = Math.min(vals.length - 1, i + 1);
            const db = vals[binIdx] ?? -100;
            const target = Math.max(0.1, Math.min(1, (db + 92) / 64));
            const prev = this.state.meterBands[i] ?? 0.1;
            const smoothed =
              target > prev ? prev * 0.35 + target * 0.65 : prev * 0.68 + target * 0.32;
            bands[i] = Number.isFinite(smoothed) ? smoothed : 0.1;
          }
        }
      }

      this.state = {
        ...this.state,
        currentTimeSec: currentSec,
        progress,
        meterLevel: level,
        meterBands: bands,
        activeInstruments: nextInstruments,
      };
      this.emit();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopAnimationLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

export const audioEngine = new GlobalAudioEngine();
