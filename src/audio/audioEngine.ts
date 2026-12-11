import * as Tone from 'tone';
import { AudioSourceKind, InstrumentId, PlaybackState } from '../types/edm';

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
  private masterGain: Tone.Gain | null = null;
  private limiter: Tone.Limiter | null = null;
  private meter: Tone.Meter | null = null;
  private fft: Tone.FFT | null = null;
  private initialized = false;

  private listeners = new Set<Listener>();
  private rafId: number | null = null;
  private session: ActiveSession | null = null;
  private oneShotFinished = false;

  // Uploaded song Web Audio playback state
  private songBuffer: AudioBuffer | null = null;
  private songSource: AudioBufferSourceNode | null = null;
  private songGainNode: GainNode | null = null;
  private songStartContextTime = 0;
  private songOffsetSec = 0;
  private songTitle = '';
  private songInstruments: InstrumentId[] = ['kick-sub', 'supersaw-synth', 'reverb-piano'];

  private state: PlaybackState = {
    isPlaying: false,
    isPaused: false,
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
    await Tone.start();
    if (!this.initialized) {
      this.masterGain = new Tone.Gain(this.state.masterVolume);
      this.limiter = new Tone.Limiter(-1.5);
      this.meter = new Tone.Meter({ normalRange: true, smoothing: 0.72 });
      this.fft = new Tone.FFT(64);

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.meter);
      this.limiter.connect(this.fft);
      this.limiter.toDestination();
      this.initialized = true;
    } else if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(Tone.now());
      this.masterGain.gain.setValueAtTime(this.state.masterVolume, Tone.now());
    }
    return this.masterGain!;
  }

  public getMasterInput(): Tone.Gain {
    if (!this.masterGain) {
      throw new Error('AudioEngine not started yet');
    }
    return this.masterGain;
  }

  public getState(): PlaybackState {
    return this.state;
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
    if (this.masterGain && this.state.isPlaying) {
      this.masterGain.gain.rampTo(clamped, 0.04);
    }
    if (this.songGainNode && this.initialized) {
      const ctx = Tone.getContext().rawContext;
      this.songGainNode.gain.setTargetAtTime(clamped, ctx.currentTime, 0.03);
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
    if (this.masterGain) {
      this.masterGain.gain.rampTo(0, 0.03);
    }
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
    if (this.masterGain) {
      this.masterGain.gain.rampTo(this.state.masterVolume, 0.03);
    }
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
    if (this.masterGain) {
      this.masterGain.gain.rampTo(0, 0.04);
    }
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

  public stopAll(preserveSongTrack = false) {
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

    if (preserveSongTrack && this.songBuffer) {
      const dur = this.songBuffer.duration;
      this.state = {
        ...this.state,
        isPlaying: false,
        isPaused: true,
        sourceKind: 'analyzer',
        sourceId: 'uploaded-song',
        title: this.songTitle,
        subtitle: '已暂停 · 按空格键或点击波形继续播放',
        progress: dur > 0 ? this.songOffsetSec / dur : 0,
        currentTimeSec: this.songOffsetSec,
        durationSec: dur,
        activeInstruments: this.songInstruments,
        canTogglePause: true,
      };
    } else {
      this.state = {
        ...this.state,
        isPlaying: false,
        isPaused: false,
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
    const initialInstruments = session.getDynamicInstruments
      ? session.getDynamicInstruments(0)
      : session.instruments || [];

    this.state = {
      ...this.state,
      isPlaying: true,
      isPaused: false,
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

  // ---- Local Uploaded Song Buffer Playback (Web Audio API) ----

  public setAnalyzedSongBuffer(
    buffer: AudioBuffer | null,
    title: string,
    bpm: number | null,
    instruments?: InstrumentId[]
  ) {
    if (this.state.sourceKind === 'analyzer') {
      this.stopAll(false);
    }
    this.songBuffer = buffer;
    this.songTitle = title;
    this.songOffsetSec = 0;
    if (instruments && instruments.length > 0) {
      this.songInstruments = instruments;
    }
    this.state = {
      ...this.state,
      songMiniPeaks: buffer ? computeMiniPeaks(buffer, 36) : null,
      bpm: buffer ? (this.state.isPlaying ? this.state.bpm : bpm) : this.state.bpm,
    };
    this.emit();
  }

  private stopSongSourceOnly() {
    if (this.songSource) {
      try {
        this.songSource.onended = null;
        this.songSource.stop();
        this.songSource.disconnect();
      } catch {
        // already stopped
      }
      this.songSource = null;
    }
    if (this.songGainNode) {
      try {
        this.songGainNode.disconnect();
      } catch {
        // ignore
      }
      this.songGainNode = null;
    }
  }

  public async playAnalyzedSong(startSec?: number, bpm?: number | null) {
    if (!this.songBuffer) return;
    await this.ensureStarted();

    const targetSec =
      typeof startSec === 'number'
        ? Math.max(0, Math.min(this.songBuffer.duration - 0.02, startSec))
        : this.songOffsetSec;

    this.stopAll(false);

    const rawCtx = Tone.getContext().rawContext as AudioContext;
    if (rawCtx.state === 'suspended') {
      await rawCtx.resume();
    }

    const source = rawCtx.createBufferSource();
    source.buffer = this.songBuffer;

    const gain = rawCtx.createGain();
    gain.gain.value = this.state.masterVolume;

    source.connect(gain);
    try {
      const toneInput = this.masterGain?.input as unknown as AudioNode;
      if (toneInput && typeof (toneInput as AudioNode).connect === 'function') {
        gain.gain.value = 1;
        gain.connect(toneInput);
      } else {
        gain.connect(rawCtx.destination);
      }
    } catch {
      gain.connect(rawCtx.destination);
    }

    this.songSource = source;
    this.songGainNode = gain;
    this.songOffsetSec = targetSec;
    this.songStartContextTime = rawCtx.currentTime;

    const duration = this.songBuffer.duration;

    source.onended = () => {
      if (this.songSource === source && this.state.sourceKind === 'analyzer' && this.state.isPlaying) {
        this.songOffsetSec = 0;
        this.stopAll(true);
      }
    };

    source.start(0, targetSec);

    this.registerSession({
      sourceKind: 'analyzer',
      sourceId: 'uploaded-song',
      title: this.songTitle || '已上传音频',
      subtitle: '本地离线波形播放 · 点击波形可任意跳转',
      bpm: bpm ?? this.state.bpm,
      durationSec: duration,
      loop: false,
      instruments: this.songInstruments,
      canTogglePause: true,
      getTimeSec: () => {
        if (!this.songSource) return this.songOffsetSec;
        const elapsed = rawCtx.currentTime - this.songStartContextTime;
        return Math.min(duration, Math.max(0, this.songOffsetSec + elapsed));
      },
      onPauseToggle: () => {
        this.pauseAnalyzedSong();
      },
      onStop: () => {
        this.stopSongSourceOnly();
      },
    });
  }

  public pauseAnalyzedSong() {
    if (!this.songBuffer || this.state.sourceKind !== 'analyzer') return;
    if (this.state.isPlaying) {
      const rawCtx = Tone.getContext().rawContext as AudioContext;
      const elapsed = rawCtx.currentTime - this.songStartContextTime;
      this.songOffsetSec = Math.min(this.songBuffer.duration, Math.max(0, this.songOffsetSec + elapsed));
      this.stopAll(true);
    } else {
      void this.playAnalyzedSong(this.songOffsetSec, this.state.bpm);
    }
  }

  public togglePlayPause() {
    if (this.state.sourceKind === 'analyzer' && this.songBuffer) {
      if (this.state.isPlaying) {
        this.pauseAnalyzedSong();
      } else {
        void this.playAnalyzedSong(this.songOffsetSec, this.state.bpm);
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
      if (this.meter) {
        const val = this.meter.getValue();
        const num = Array.isArray(val) ? Math.max(...val) : val;
        level = Math.max(0, Math.min(1, Number.isFinite(num) ? num * 1.4 : 0));
      }
      if (this.fft) {
        const vals = this.fft.getValue();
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
