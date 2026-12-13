import { useEffect, useState } from 'react';

export const HTDEMUCS_MODEL_URL =
  'https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx';
export const HTDEMUCS_CACHE_NAME = 'edm-academy-htdemucs-v1';

export type StemUnavailableReason =
  | null
  | 'mobile'
  | 'no-webgpu'
  | 'network-unreachable';

export interface DeviceCapabilityInfo {
  isMobile: boolean;
  hasWebGpu: boolean;
  /** Synchronous coarse check: !isMobile && Boolean(navigator.gpu) */
  supportsFullStemSeparation: boolean;
  /** True once real WebGPU adapter + (Cache hit OR HEAD reachability) both pass */
  canRunAiStems: boolean;
  /** Whether the async hardware + network pre-probe has finished */
  probeDone: boolean;
  /** Whether ~172MB model is already cached locally */
  modelCached: boolean;
  unavailableReason: StemUnavailableReason;
}

const MOBILE_UA_REGEX = /Mobile|Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i;

export function detectDeviceCapability(): {
  isMobile: boolean;
  hasWebGpu: boolean;
  supportsFullStemSeparation: boolean;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isMobile: false,
      hasWebGpu: false,
      supportsFullStemSeparation: false,
    };
  }

  const uaMobile = MOBILE_UA_REGEX.test(navigator.userAgent || '');
  const coarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  const mobile = uaMobile || coarsePointer;
  const hasWebGpu = Boolean((navigator as Navigator & { gpu?: unknown }).gpu);

  return {
    isMobile: mobile,
    hasWebGpu,
    supportsFullStemSeparation: !mobile && hasWebGpu,
  };
}

const initialCapability = detectDeviceCapability();

/** Static snapshot exports for synchronous checks */
export const isMobile: boolean = initialCapability.isMobile;
export const hasWebGpu: boolean = initialCapability.hasWebGpu;
export const supportsFullStemSeparation: boolean =
  initialCapability.supportsFullStemSeparation;

interface ProbeOutcome {
  canRunAiStems: boolean;
  modelCached: boolean;
  unavailableReason: StemUnavailableReason;
}

let cachedProbePromise: Promise<ProbeOutcome> | null = null;

async function checkModelCachedFast(): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await caches.open(HTDEMUCS_CACHE_NAME);
    const hit = await cache.match(HTDEMUCS_MODEL_URL);
    if (hit) return true;
    const keys = await cache.keys();
    return keys.some((req) => req.url.includes('htdemucs'));
  } catch {
    return false;
  }
}

async function checkModelHeadReachable(timeoutMs = 3000): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(HTDEMUCS_MODEL_URL, {
      method: 'HEAD',
      mode: 'cors',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Zero-WASM, zero-download hardware + network pre-probe:
 * 1. Mobile -> immediate false
 * 2. Real WebGPU adapter check via navigator.gpu.requestAdapter()
 * 3. Cache API check (instant offline pass if already cached)
 * 4. Lightweight 3s-timeout HEAD request to model URL (no 172MB body downloaded)
 */
export function probeAiStemReadiness(forceRefresh = false): Promise<ProbeOutcome> {
  if (cachedProbePromise && !forceRefresh) {
    return cachedProbePromise;
  }

  cachedProbePromise = (async (): Promise<ProbeOutcome> => {
    const syncCap = detectDeviceCapability();
    if (syncCap.isMobile) {
      return { canRunAiStems: false, modelCached: false, unavailableReason: 'mobile' };
    }

    const gpu = (
      navigator as Navigator & {
        gpu?: { requestAdapter?: () => Promise<unknown | null> };
      }
    ).gpu;

    if (!gpu || typeof gpu.requestAdapter !== 'function') {
      return { canRunAiStems: false, modelCached: false, unavailableReason: 'no-webgpu' };
    }

    // Real GPU adapter probe (~2ms)
    let adapter: unknown | null = null;
    try {
      adapter = await gpu.requestAdapter();
    } catch {
      adapter = null;
    }

    if (!adapter) {
      return { canRunAiStems: false, modelCached: false, unavailableReason: 'no-webgpu' };
    }

    // Check browser Cache API first (offline-safe & instant)
    const cached = await checkModelCachedFast();
    if (cached) {
      return { canRunAiStems: true, modelCached: true, unavailableReason: null };
    }

    // Lightweight HEAD reachability probe (3s timeout, reads headers only)
    const reachable = await checkModelHeadReachable(3000);
    if (!reachable) {
      return {
        canRunAiStems: false,
        modelCached: false,
        unavailableReason: 'network-unreachable',
      };
    }

    return { canRunAiStems: true, modelCached: false, unavailableReason: null };
  })();

  return cachedProbePromise;
}

/**
 * Reactive capability hook with automatic WebGPU adapter + model HEAD pre-probe.
 */
export function useDeviceCapability(): DeviceCapabilityInfo {
  const [info, setInfo] = useState<DeviceCapabilityInfo>(() => {
    const base = detectDeviceCapability();
    return {
      ...base,
      canRunAiStems: false,
      probeDone: base.isMobile || !base.hasWebGpu,
      modelCached: false,
      unavailableReason: base.isMobile
        ? 'mobile'
        : !base.hasWebGpu
          ? 'no-webgpu'
          : null,
    };
  });

  useEffect(() => {
    let alive = true;

    const run = async (force = false) => {
      const base = detectDeviceCapability();
      const outcome = await probeAiStemReadiness(force);
      if (!alive) return;
      setInfo({
        ...base,
        canRunAiStems: !base.isMobile && outcome.canRunAiStems,
        probeDone: true,
        modelCached: outcome.modelCached,
        unavailableReason: base.isMobile ? 'mobile' : outcome.unavailableReason,
      });
    };

    void run(false);

    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return () => {
        alive = false;
      };
    }

    const mq = window.matchMedia('(pointer: coarse)');
    const onChange = () => {
      void run(true);
    };
    mq.addEventListener('change', onChange);
    return () => {
      alive = false;
      mq.removeEventListener('change', onChange);
    };
  }, []);

  return info;
}
