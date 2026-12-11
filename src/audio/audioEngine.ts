import * as Tone from 'tone';
import { AudioSourceKind, PlaybackState } from '../types/edm';

type Listener = (state: PlaybackState) => void;

interface ActiveSession {
  sourceKind: AudioSourceKind;
  sourceId: string;
  title: string;
  subtitle: string;
  bpm: number | null;
  durationSec: number;
  loop: boolean;
  onStop?: () => void;
  onPauseToggle?: () => void;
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

class GlobalAudioEngine {
  private masterGain: Tone.Gain | null = null;
  private limiter: Tone.Limiter | null = null;
  private meter: Tone.Meter | null = null;
  private fft: Tone.FFT | null = null;
  private initialized = false;

  private listeners = new Set<Listener>();
  private rafId: number | null = null;
  private session: ActiveSession | null = null;

  // Uploaded song Web Audio playback state
  private songBuffer: AudioBuffer | null = null;
  private songSource: AudioBufferSourceNode | null = null;
  private songGainNode: GainNode | null = null;
  private songStartContextTime = 0;
  private songOffsetSec = 0;
  private songIsPaused = false;
  private songTitle = '';

  private state: PlaybackState = {
    isPlaying: false,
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
    };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public setMasterVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state.masterVolume = clamped;
    if (this.masterGain) {
      this.masterGain.gain.rampTo(clamped, 0.04);
    }
    if (this.songGainNode && this.initialized) {
      const ctx = Tone.getContext().rawContext;
      this.songGainNode.gain.setTargetAtTime(clamped, ctx.currentTime, 0.03);
    }
    this.emit();
  }

  public stopAll(preserveSongTrack = false) {
    // 1. Stop Tone transport and clear scheduled events
    try {
      const transport = Tone.getTransport();
      transport.stop();
      transport.cancel(0);
      transport.position = 0;
    } catch {
      // ignore if transport hasn't been touched
    }

    // 2. Run session cleanup
    if (this.session?.onStop) {
      try {
        this.session.onStop();
      } catch {
        // ignore disposal errors
      }
    }
    this.session = null;

    // 3. Stop uploaded song buffer source if running
    this.stopSongSourceOnly();
    if (!preserveSongTrack) {
      this.songIsPaused = false;
    }

    this.stopAnimationLoop();

    this.state = {
      ...this.state,
      isPlaying: false,
      sourceKind: preserveSongTrack && this.songBuffer ? 'analyzer' : 'idle',
      sourceId: preserveSongTrack && this.songBuffer ? 'uploaded-song' : null,
      title:
        preserveSongTrack && this.songBuffer
          ? this.songTitle
          : '准备就绪 · 点击任意模块试听电音',
      subtitle:
        preserveSongTrack && this.songBuffer
          ? '已暂停 · 按空格键或点击波形继续播放'
          : 'Tone.js 实时合成引擎 · 零外部音频依赖',
      bpm: preserveSongTrack ? this.state.bpm : null,
      progress: preserveSongTrack && this.songBuffer && this.songBuffer.duration > 0
        ? this.songOffsetSec / this.songBuffer.duration
        : 0,
      currentTimeSec: preserveSongTrack ? this.songOffsetSec : 0,
      durationSec: preserveSongTrack && this.songBuffer ? this.songBuffer.duration : 0,
      meterLevel: 0,
      meterBands: [...IDLE_BANDS],
      canTogglePause: Boolean(preserveSongTrack && this.songBuffer),
    };
    this.emit();
  }

  public registerSession(session: ActiveSession) {
    this.session = session;
    this.state = {
      ...this.state,
      isPlaying: true,
      sourceKind: session.sourceKind,
      sourceId: session.sourceId,
      title: session.title,
      subtitle: session.subtitle,
      bpm: session.bpm,
      progress: 0,
      currentTimeSec: 0,
      durationSec: session.durationSec,
      canTogglePause: session.canTogglePause ?? true,
    };
    this.startAnimationLoop();
    this.emit();
  }

  public updateSessionMeta(partial: Partial<Pick<PlaybackState, 'title' | 'subtitle' | 'bpm'>>) {
    this.state = {
      ...this.state,
      ...partial,
    };
    this.emit();
  }

  // ---- Local Uploaded Song Buffer Playback (Web Audio API) ----

  public setAnalyzedSongBuffer(buffer: AudioBuffer | null, title: string, bpm: number | null) {
    if (this.state.sourceKind === 'analyzer') {
      this.stopAll(false);
    }
    this.songBuffer = buffer;
    this.songTitle = title;
    this.songOffsetSec = 0;
    this.songIsPaused = false;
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

    // Mutual exclusion: stop anything else playing
    this.stopAll(false);

    const rawCtx = Tone.getContext().rawContext as AudioContext;
    if (rawCtx.state === 'suspended') {
      await rawCtx.resume();
    }

    const source = rawCtx.createBufferSource();
    source.buffer = this.songBuffer;

    const gain = rawCtx.createGain();
    gain.gain.value = this.state.masterVolume;

    // Route through Tone master limiter/meter if possible via destination or analyzer
    source.connect(gain);
    // Also feed Tone.js masterGain input so meter & FFT dance in sync!
    try {
      const toneInput = this.masterGain?.input as unknown as AudioNode;
      if (toneInput && typeof (toneInput as AudioNode).connect === 'function') {
        gain.gain.value = 1; // Tone's masterGain handles volume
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
    this.songIsPaused = false;

    const duration = this.songBuffer.duration;

    source.onended = () => {
      if (this.songSource === source && this.state.sourceKind === 'analyzer' && this.state.isPlaying) {
        this.songOffsetSec = 0;
        this.songIsPaused = false;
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
      this.songIsPaused = true;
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

    if (this.session?.onPauseToggle) {
      this.session.onPauseToggle();
      return;
    }

    if (this.state.isPlaying) {
      this.stopAll(false);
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

      // Read live meter and 28 smoothed FFT spectrum bands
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
            // Focus on musically rich bins (skip DC bin 0, map across 1..30)
            const binIdx = Math.min(vals.length - 1, i + 1);
            const db = vals[binIdx] ?? -100;
            const target = Math.max(0.08, Math.min(1, (db + 92) / 64));
            const prev = this.state.meterBands[i] ?? 0.08;
            // Smooth attack & fluid release
            const smoothed = target > prev ? prev * 0.35 + target * 0.65 : prev * 0.68 + target * 0.32;
            bands[i] = Number.isFinite(smoothed) ? smoothed : 0.08;
          }
        }
      }

      this.state = {
        ...this.state,
        currentTimeSec: currentSec,
        progress,
        meterLevel: level,
        meterBands: bands,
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
