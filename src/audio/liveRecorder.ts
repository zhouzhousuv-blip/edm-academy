export type RecordSourceMode = 'tab' | 'mic';

export interface LiveRecorderCallbacks {
  onLevel: (bars: number[], elapsedSec: number) => void;
  onAutoStop?: (file: File) => void;
  onError?: (msg: string) => void;
}

export class LiveAudioRecorder {
  private stream: MediaStream | null = null;
  private audioOnlyStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private startTimeMs = 0;
  private mode: RecordSourceMode = 'mic';
  private maxSeconds = 45;
  private resolveStop: ((file: File | null) => void) | null = null;
  private callbacks: LiveRecorderCallbacks | null = null;
  private isStopping = false;

  public static supportsTabCapture(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getDisplayMedia === 'function'
    );
  }

  public static supportsMicCapture(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    );
  }

  public async start(
    mode: RecordSourceMode,
    callbacks: LiveRecorderCallbacks,
    maxSeconds = 45
  ): Promise<void> {
    this.cleanup();
    this.mode = mode;
    this.callbacks = callbacks;
    this.maxSeconds = maxSeconds;
    this.chunks = [];
    this.isStopping = false;

    let rawStream: MediaStream;

    if (mode === 'tab') {
      if (!LiveAudioRecorder.supportsTabCapture()) {
        throw new Error('当前浏览器不支持网页标签页内录（请使用电脑版 Chrome / Edge，或改用麦克风录制）。');
      }
      try {
        rawStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          } as MediaTrackConstraints,
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'NotAllowedError') {
          throw new Error('已取消标签页声音共享。');
        }
        throw new Error('无法开启标签页内录，请确认浏览器已授予屏幕/标签页共享权限。');
      }

      const audioTracks = rawStream.getAudioTracks();
      if (audioTracks.length === 0) {
        rawStream.getTracks().forEach((t) => t.stop());
        throw new Error(
          '未检测到音频轨道！请在弹窗中选择某个「浏览器标签页」，并务必勾选左下角「同时共享标签页音频」。'
        );
      }

      // Stop video tracks immediately if possible, or record audio-only stream cleanly
      rawStream.getVideoTracks().forEach((vt) => {
        vt.onended = () => {
          void this.stopAndNotify();
        };
      });
      this.audioOnlyStream = new MediaStream(audioTracks);
    } else {
      if (!LiveAudioRecorder.supportsMicCapture()) {
        throw new Error('当前浏览器不支持麦克风录制，或页面不在 HTTPS / 本地安全环境下。');
      }
      try {
        // Disable voice DSP (echo/noise cancellation) so music bass & synths stay clean!
        rawStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'NotAllowedError') {
          throw new Error('麦克风权限被拒绝，请在浏览器地址栏允许麦克风访问后重试。');
        }
        throw new Error('无法打开麦克风，请检查设备麦克风是否连接正常。');
      }
      this.audioOnlyStream = rawStream;
    }

    this.stream = rawStream;

    // Pick best supported MediaRecorder MIME type
    const mimeCandidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    const mimeType =
      typeof MediaRecorder !== 'undefined'
        ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
        : '';

    if (typeof MediaRecorder === 'undefined') {
      this.cleanup();
      throw new Error('当前浏览器不支持 MediaRecorder 录音功能，请升级或更换 Chrome / Safari。');
    }

    const recorder = mimeType
      ? new MediaRecorder(this.audioOnlyStream, { mimeType })
      : new MediaRecorder(this.audioOnlyStream);

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    recorder.onstop = () => {
      const actualMime = recorder.mimeType || mimeType || 'audio/webm';
      const ext = actualMime.includes('mp4')
        ? 'm4a'
        : actualMime.includes('ogg')
          ? 'ogg'
          : 'webm';
      const blob = new Blob(this.chunks, { type: actualMime });
      const label = this.mode === 'tab' ? '网页高清内录' : '麦克风实录';
      const ts = new Date();
      const stamp = `${ts.getHours().toString().padStart(2, '0')}${ts
        .getMinutes()
        .toString()
        .padStart(2, '0')}${ts.getSeconds().toString().padStart(2, '0')}`;
      const file =
        blob.size > 512
          ? new File([blob], `${label}_${stamp}.${ext}`, { type: actualMime })
          : null;

      const resolver = this.resolveStop;
      const autoCb = this.callbacks?.onAutoStop;
      this.cleanup();

      if (resolver) {
        resolver(file);
      } else if (file && autoCb) {
        autoCb(file);
      }
    };

    // Live Web Audio Analyser for bouncing green level bars
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    const srcNode = this.audioCtx.createMediaStreamSource(this.audioOnlyStream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.72;
    srcNode.connect(this.analyser);

    this.mediaRecorder = recorder;
    this.startTimeMs = performance.now();
    recorder.start(250);

    const freqData = new Uint8Array(this.analyser.frequencyBinCount);
    const tick = () => {
      if (!this.analyser || !this.mediaRecorder || this.mediaRecorder.state !== 'recording') {
        return;
      }
      const elapsedSec = (performance.now() - this.startTimeMs) / 1000;
      this.analyser.getByteFrequencyData(freqData);
      const bars: number[] = [];
      for (let i = 0; i < 20; i++) {
        const v = (freqData[i + 1] || 0) / 255;
        bars.push(Math.max(0.1, Math.min(1, v * 1.15)));
      }
      this.callbacks?.onLevel(bars, elapsedSec);

      if (elapsedSec >= this.maxSeconds) {
        void this.stopAndNotify();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private async stopAndNotify() {
    if (this.isStopping) return;
    this.isStopping = true;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this.cleanup();
    }
  }

  public stop(): Promise<File | null> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.cleanup();
        resolve(null);
        return;
      }
      this.isStopping = true;
      this.resolveStop = resolve;
      this.mediaRecorder.stop();
    });
  }

  public cleanup() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.stream = null;
    }
    if (this.audioOnlyStream) {
      this.audioOnlyStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      this.audioOnlyStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.mediaRecorder = null;
    this.resolveStop = null;
  }
}
