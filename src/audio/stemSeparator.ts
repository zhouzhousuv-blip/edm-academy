import { detectDeviceCapability } from '../utils/deviceCapability';

export type StemId = 'vocals' | 'drums' | 'bass' | 'other';

export type SeparatedStemBuffers = Record<StemId, AudioBuffer>;

export type StemSeparationPhase =
  | 'idle'
  | 'checking-cache'
  | 'downloading'
  | 'initializing'
  | 'separating'
  | 'ready'
  | 'error';

export interface StemSeparationProgress {
  phase: StemSeparationPhase;
  percent: number; // 0..100
  loadedMb?: number;
  totalMb?: number;
  currentSegment?: number;
  totalSegments?: number;
  cachedHit?: boolean;
  message: string;
}

const MODEL_CACHE_NAME = 'edm-academy-htdemucs-v1';
const ORT_WASM_CDN_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

// In-memory singleton processor (lazily populated ONLY after user clicks AI Stem Separation)
let cachedProcessor: import('demucs-web').DemucsProcessor | null = null;
let cachedModelUrl: string | null = null;

/**
 * Checks whether the ~172MB HTDemucs model is already cached in browser Cache API.
 * Does NOT import onnxruntime-web or demucs-web!
 */
export async function isStemModelCached(): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const keys = await cache.keys();
    return keys.some((req) => req.url.includes('htdemucs'));
  } catch {
    return false;
  }
}

/**
 * Resample any AudioBuffer to 44.1kHz Stereo Float32Array channels required by HTDemucs.
 */
async function resampleToStereo44100(
  buffer: AudioBuffer,
  targetRate = 44100
): Promise<{ left: Float32Array; right: Float32Array }> {
  if (buffer.sampleRate === targetRate && buffer.numberOfChannels >= 2) {
    return {
      left: new Float32Array(buffer.getChannelData(0)),
      right: new Float32Array(buffer.getChannelData(1)),
    };
  }

  const targetLength = Math.max(1, Math.ceil(buffer.duration * targetRate));
  const offline = new OfflineAudioContext(2, targetLength, targetRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();

  const left = new Float32Array(rendered.getChannelData(0));
  const right =
    rendered.numberOfChannels > 1
      ? new Float32Array(rendered.getChannelData(1))
      : new Float32Array(left);

  return { left, right };
}

/**
 * Fetch HTDemucs ONNX model with Cache API local persistence + streaming download progress.
 */
async function fetchModelWithCache(
  modelUrl: string,
  onProgress: (p: StemSeparationProgress) => void,
  signal?: AbortSignal
): Promise<{ buffer: ArrayBuffer; cachedHit: boolean }> {
  onProgress({
    phase: 'checking-cache',
    percent: 0,
    message: '正在检查本地模型缓存...',
  });

  if ('caches' in window) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cachedResp = await cache.match(modelUrl);
      if (cachedResp) {
        onProgress({
          phase: 'checking-cache',
          percent: 100,
          cachedHit: true,
          message: '命中本地缓存，正在秒速加载 172MB 模型...',
        });
        const buf = await cachedResp.arrayBuffer();
        if (buf.byteLength > 10 * 1024 * 1024) {
          return { buffer: buf, cachedHit: true };
        }
      }
    } catch {
      // Cache API unavailable (e.g. private browsing) — continue to network fetch
    }
  }

  let response: Response;
  try {
    response = await fetch(modelUrl, { signal, mode: 'cors' });
  } catch (err) {
    if (signal?.aborted) {
      throw new Error('已取消 AI 四轨分离任务。');
    }
    throw new Error(
      `模型拉取失败（网络不可达或被拦截）：${
        err instanceof Error ? err.message : '请检查网络连接后重试'
      }。实时「弱化人声」仍可正常使用。`
    );
  }

  if (!response.ok) {
    throw new Error(
      `模型下载返回异常状态 (${response.status})，请稍后重试。实时「弱化人声」仍可正常使用。`
    );
  }

  const contentLengthHeader = response.headers.get('Content-Length');
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 172 * 1024 * 1024;
  const totalMb = Number((totalBytes / (1024 * 1024)).toFixed(1));

  let combined: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;
    let lastReportAt = 0;

    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new Error('已取消 AI 四轨分离任务。');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        const now = performance.now();
        if (now - lastReportAt > 120 || loadedBytes >= totalBytes) {
          lastReportAt = now;
          const loadedMb = Number((loadedBytes / (1024 * 1024)).toFixed(1));
          const pct = Math.min(99, Math.round((loadedBytes / Math.max(1, totalBytes)) * 100));
          onProgress({
            phase: 'downloading',
            percent: pct,
            loadedMb,
            totalMb,
            cachedHit: false,
            message: `正在下载 HTDemucs 模型并写入本地缓存（${loadedMb} / ${totalMb} MB · ${pct}%）`,
          });
        }
      }
    }

    combined = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const ab = await response.arrayBuffer();
    combined = new Uint8Array(ab);
  }

  // Persist to Cache API so future sessions load instantly without re-downloading 172MB
  if ('caches' in window && combined.byteLength > 10 * 1024 * 1024) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cacheResp = new Response(combined.buffer as ArrayBuffer, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(combined.byteLength),
        },
      });
      await cache.put(modelUrl, cacheResp);
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  const finalMb = Number((combined.byteLength / (1024 * 1024)).toFixed(1));
  onProgress({
    phase: 'downloading',
    percent: 100,
    loadedMb: finalMb,
    totalMb: finalMb,
    cachedHit: false,
    message: `模型下载完成（${finalMb} MB），已写入浏览器本地缓存`,
  });

  return { buffer: combined.buffer as ArrayBuffer, cachedHit: false };
}

/**
 * Pure frontend AI 4-stem separation (vocals / drums / bass / other).
 * Strictly lazy-loads onnxruntime-web & demucs-web ONLY when invoked on desktop WebGPU.
 */
export async function separateAudioIntoFourStems(
  sourceBuffer: AudioBuffer,
  audioCtx: AudioContext,
  onProgress: (p: StemSeparationProgress) => void,
  signal?: AbortSignal
): Promise<SeparatedStemBuffers> {
  const cap = detectDeviceCapability();
  if (cap.isMobile) {
    throw new Error('移动端浏览器内存受限，仅启用护底鼓实时弱化人声；请在电脑端解锁 AI 四轨分离。');
  }
  if (!cap.hasWebGpu) {
    throw new Error(
      '当前浏览器暂不支持 WebGPU 硬件加速（建议使用新版 Chrome / Edge 桌面端）。您仍可直接使用零延迟「弱化人声」功能。'
    );
  }

  // Dynamically import AI runtime & processor ONLY on user click (0 initial bundle overhead!)
  onProgress({
    phase: 'initializing',
    percent: 2,
    message: '正在按需加载 ONNX WebGPU 推理引擎...',
  });

  const [ort, demucsMod] = await Promise.all([
    import('onnxruntime-web'),
    import('demucs-web'),
  ]);

  if (signal?.aborted) {
    throw new Error('已取消 AI 四轨分离任务。');
  }

  // Configure WASM paths safely for both root & GitHub Pages subpath (/edm-academy/)
  const ortVersion = (ort.env.versions as { web?: string } | undefined)?.web;
  ort.env.wasm.wasmPaths = ortVersion
    ? `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist/`
    : ORT_WASM_CDN_BASE;
  if (!self.crossOriginIsolated) {
    ort.env.wasm.numThreads = 1;
  }

  const modelUrl = demucsMod.CONSTANTS.DEFAULT_MODEL_URL;

  if (!cachedProcessor || cachedModelUrl !== modelUrl) {
    const { buffer: modelBuffer, cachedHit } = await fetchModelWithCache(
      modelUrl,
      onProgress,
      signal
    );

    if (signal?.aborted) {
      throw new Error('已取消 AI 四轨分离任务。');
    }

    onProgress({
      phase: 'initializing',
      percent: 10,
      cachedHit,
      message: cachedHit
        ? '已命中本地缓存，正在初始化 WebGPU 推理会话...'
        : '模型缓存完成，正在初始化 WebGPU 推理会话...',
    });

    const processor = new demucsMod.DemucsProcessor({
      ort,
      modelPath: modelUrl,
      sessionOptions: {
        executionProviders: ['webgpu', 'wasm'],
        graphOptimizationLevel: 'basic',
      },
    });

    try {
      await processor.loadModel(modelBuffer);
    } catch (err) {
      throw new Error(
        `WebGPU / ONNX 推理会话初始化失败：${
          err instanceof Error ? err.message : '显卡显存或驱动不兼容'
        }。您可以点击重试，或直接使用实时「弱化人声」功能。`
      );
    }

    cachedProcessor = processor;
    cachedModelUrl = modelUrl;
  }

  if (signal?.aborted) {
    throw new Error('已取消 AI 四轨分离任务。');
  }

  onProgress({
    phase: 'separating',
    percent: 2,
    message: '正在准备 44.1kHz 立体声音频，即将开始本地 AI 四轨分离...',
  });

  const targetRate = demucsMod.CONSTANTS.SAMPLE_RATE || 44100;
  const { left, right } = await resampleToStereo44100(sourceBuffer, targetRate);

  if (signal?.aborted) {
    throw new Error('已取消 AI 四轨分离任务。');
  }

  // Bind fresh progress callback for this separation job
  cachedProcessor.onProgress = (evt) => {
    const pct = Math.max(1, Math.min(99, Math.round((evt.progress || 0) * 100)));
    onProgress({
      phase: 'separating',
      percent: pct,
      currentSegment: evt.currentSegment,
      totalSegments: evt.totalSegments,
      message: `AI 本地算力分轨中（分段 ${evt.currentSegment}/${evt.totalSegments} · ${pct}%）`,
    });
  };

  let rawStems;
  try {
    rawStems = await cachedProcessor.separate(left, right);
  } catch (err) {
    throw new Error(
      `AI 分轨计算失败：${
        err instanceof Error ? err.message : '音频过长或设备显存不足'
      }。请尝试较短音频或继续使用实时「弱化人声」。`
    );
  }

  if (signal?.aborted) {
    throw new Error('已取消 AI 四轨分离任务。');
  }

  const toAudioBuffer = (channels: { left: Float32Array; right: Float32Array }): AudioBuffer => {
    const len = Math.max(1, channels.left.length);
    const out = audioCtx.createBuffer(2, len, targetRate);
    out.copyToChannel(new Float32Array(channels.left), 0);
    out.copyToChannel(new Float32Array(channels.right), 1);
    return out;
  };

  const stemBuffers: SeparatedStemBuffers = {
    vocals: toAudioBuffer(rawStems.vocals),
    drums: toAudioBuffer(rawStems.drums),
    bass: toAudioBuffer(rawStems.bass),
    other: toAudioBuffer(rawStems.other),
  };

  onProgress({
    phase: 'ready',
    percent: 100,
    message: 'AI 四轨分离完成，4 轨同步混音台已就绪！',
  });

  return stemBuffers;
}
