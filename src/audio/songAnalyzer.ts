import { GENRE_MAP } from '../data/genres';
import { GenreId, SongAnalysisReport, SongSegment, SongSegmentType } from '../types/edm';

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * In-place iterative Cooley-Tukey radix-2 FFT for real spectral band analysis.
 */
function fftMagnitude(realInput: Float32Array): Float32Array {
  const n = realInput.length;
  const re = new Float32Array(n);
  const im = new Float32Array(n);

  // Apply Hann window
  for (let i = 0; i < n; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    re[i] = realInput[i] * w;
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Butterfly stages
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angleStep = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const angle = k * angleStep;
        const wr = Math.cos(angle);
        const wi = Math.sin(angle);
        const idx1 = start + k;
        const idx2 = idx1 + half;
        const tr = wr * re[idx2] - wi * im[idx2];
        const ti = wr * im[idx2] + wi * re[idx2];
        re[idx2] = re[idx1] - tr;
        im[idx2] = im[idx1] - ti;
        re[idx1] += tr;
        im[idx1] += ti;
      }
    }
  }

  const mags = new Float32Array(n >> 1);
  for (let i = 0; i < mags.length; i++) {
    mags[i] = Math.hypot(re[i], im[i]);
  }
  return mags;
}

/**
 * Use OfflineAudioContext to filter a mono slice of audio (e.g. lowpass for kick/BPM, bandpass for sidechain).
 */
async function renderFilteredMono(
  sourceBuffer: AudioBuffer,
  filterType: BiquadFilterType,
  frequency: number,
  q = 0.9,
  maxDurationSec = 45
): Promise<{ data: Float32Array; sampleRate: number }> {
  const sampleRate = 22050;
  const duration = Math.min(sourceBuffer.duration, maxDurationSec);
  const length = Math.max(1, Math.floor(duration * sampleRate));

  const offline = new OfflineAudioContext(1, length, sampleRate);
  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;

  const filter = offline.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  filter.Q.value = q;

  src.connect(filter);
  filter.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  return { data: rendered.getChannelData(0), sampleRate };
}

/**
 * Autocorrelation-based BPM estimation on low-pass filtered onset energy envelope.
 */
function estimateBpm(lowData: Float32Array, sampleRate: number): number {
  const hop = 256; // ~86.13 Hz envelope rate at 22050 Hz
  const frameCount = Math.floor(lowData.length / hop);
  if (frameCount < 40) return 128;

  const env = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    const offset = i * hop;
    for (let k = 0; k < hop; k++) {
      const s = lowData[offset + k];
      sum += s * s;
    }
    env[i] = Math.sqrt(sum / hop);
  }

  // Half-wave rectified first difference (onset strength)
  const onset = new Float32Array(frameCount);
  let mean = 0;
  for (let i = 1; i < frameCount; i++) {
    const d = env[i] - env[i - 1];
    onset[i] = d > 0 ? d : 0;
    mean += onset[i];
  }
  mean /= frameCount;
  for (let i = 0; i < frameCount; i++) {
    onset[i] = Math.max(0, onset[i] - mean * 0.45);
  }

  const envRate = sampleRate / hop;
  const minBpm = 78;
  const maxBpm = 172;
  const minLag = Math.max(4, Math.floor((60 * envRate) / maxBpm));
  const maxLag = Math.min(Math.floor(frameCount / 2), Math.ceil((60 * envRate) / minBpm));

  let bestScore = -1;
  let bestBpm = 128;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const limit = frameCount - lag;
    for (let i = 0; i < limit; i++) {
      corr += onset[i] * onset[i + lag];
    }
    corr /= Math.max(1, limit);

    // Check harmonic support (2x lag = 2 beats)
    const lag2 = lag * 2;
    let corr2 = 0;
    if (lag2 < frameCount - 10) {
      const lim2 = frameCount - lag2;
      for (let i = 0; i < lim2; i++) {
        corr2 += onset[i] * onset[i + lag2];
      }
      corr2 /= Math.max(1, lim2);
    }

    const bpm = (60 * envRate) / lag;
    // Gentle Gaussian prior centered at 126 BPM so half/double-time ambiguity resolves naturally for EDM
    const prior = 0.82 + 0.28 * Math.exp(-Math.pow((bpm - 126) / 34, 2));
    const score = (corr + 0.55 * corr2) * prior;

    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  // Fold extreme outliers
  while (bestBpm < 82) bestBpm *= 2;
  while (bestBpm > 168) bestBpm /= 2;

  return Math.round(bestBpm);
}

/**
 * Compute 3-band spectral distribution (Low / Mid / High) via multi-window radix-2 FFT.
 */
function computeThreeBandSpectrum(mono: Float32Array, sampleRate: number) {
  const fftSize = 2048;
  const numWindows = Math.min(56, Math.max(8, Math.floor(mono.length / fftSize)));
  const step = Math.max(1, Math.floor((mono.length - fftSize) / Math.max(1, numWindows)));

  let lowE = 0;
  let midE = 0;
  let highE = 0;

  const hzPerBin = sampleRate / fftSize;
  const lowEndBin = Math.max(2, Math.floor(250 / hzPerBin));
  const midEndBin = Math.min(fftSize / 2 - 2, Math.floor(4000 / hzPerBin));
  const highEndBin = Math.min(fftSize / 2 - 1, Math.floor(16000 / hzPerBin));

  const frame = new Float32Array(fftSize);
  for (let w = 0; w < numWindows; w++) {
    const start = w * step;
    if (start + fftSize > mono.length) break;
    frame.set(mono.subarray(start, start + fftSize));
    const mags = fftMagnitude(frame);

    for (let b = 1; b < lowEndBin; b++) lowE += mags[b] * mags[b];
    for (let b = lowEndBin; b < midEndBin; b++) midE += mags[b] * mags[b];
    for (let b = midEndBin; b <= highEndBin; b++) highE += mags[b] * mags[b];
  }

  // Perceptual A-ish weighting balance so bass doesn't trivially swamp 95% due to 1/f music power law
  const wLow = Math.sqrt(lowE + 1e-9) * 0.95;
  const wMid = Math.sqrt(midE + 1e-9) * 1.15;
  const wHigh = Math.sqrt(highE + 1e-9) * 1.55;
  const total = wLow + wMid + wHigh || 1;

  const low = Math.round((wLow / total) * 100);
  const mid = Math.round((wMid / total) * 100);
  const high = Math.max(1, 100 - low - mid);

  return { low, mid, high };
}

/**
 * Compute per-bin high-frequency brightness / spectral centroid curve (normalized 0..1)
 * aligned with the 320-bin RMS curve to accurately detect Build-up sweeps & snare risers.
 */
function computeBinBrightnessCurve(
  mono: Float32Array,
  sampleRate: number,
  numBins: number
): number[] {
  const fftSize = 512;
  const samplesPerBin = Math.max(1, Math.floor(mono.length / numBins));
  const hzPerBin = sampleRate / fftSize;
  const highStartBin = Math.max(2, Math.floor(2200 / hzPerBin));
  const maxBin = Math.min((fftSize >> 1) - 1, Math.floor(14000 / hzPerBin));

  const frame = new Float32Array(fftSize);
  const rawBrightness = new Array<number>(numBins).fill(0);
  let maxVal = 1e-6;

  for (let b = 0; b < numBins; b++) {
    const center = Math.floor((b + 0.5) * samplesPerBin);
    const start = Math.max(0, Math.min(mono.length - fftSize, center - (fftSize >> 1)));
    if (start + fftSize > mono.length) {
      rawBrightness[b] = b > 0 ? rawBrightness[b - 1] : 0;
      continue;
    }
    frame.set(mono.subarray(start, start + fftSize));
    const mags = fftMagnitude(frame);

    let totalMag = 1e-9;
    let weightedFreq = 0;
    let highMag = 0;
    for (let k = 1; k <= maxBin; k++) {
      const m = mags[k];
      totalMag += m;
      weightedFreq += m * k * hzPerBin;
      if (k >= highStartBin) {
        highMag += m;
      }
    }
    const centroidNorm = Math.min(1, weightedFreq / totalMag / 6500);
    const highRatio = highMag / totalMag;
    const score = centroidNorm * 0.55 + highRatio * 0.45;
    rawBrightness[b] = score;
    if (score > maxVal) maxVal = score;
  }

  return rawBrightness.map((v) => Math.min(1, v / maxVal));
}

function smoothSeries(values: number[], radius: number): number[] {
  const n = values.length;
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let cnt = 0;
    for (let k = i - radius; k <= i + radius; k++) {
      if (k >= 0 && k < n) {
        sum += values[k];
        cnt++;
      }
    }
    out[i] = sum / Math.max(1, cnt);
  }
  return out;
}

/**
 * Upgraded Segment Detection:
 * 1. Smooth RMS & spectral brightness curves.
 * 2. Detect Drop zones & bridge any energy dip between two Drops shorter than 8 seconds.
 * 3. Dynamically scan 6–16s backwards before each Drop, checking BOTH rising RMS slope
 *    AND rising high-frequency spectral centroid/brightness (sweeps/risers).
 *    If no genuine climb exists, do NOT force-label a Build-up.
 * 4. Merge any standalone segment shorter than 6 seconds into its most reasonable neighbor
 *    so continuous Drops / Intro sections are never over-fragmented.
 */
function detectSegments(
  rmsCurve: number[],
  brightnessCurve: number[],
  durationSec: number
): SongSegment[] {
  const n = rmsCurve.length;
  if (n === 0 || durationSec <= 0) return [];

  const secPerBin = durationSec / n;
  const radius = Math.max(2, Math.floor(n / 60));
  const smoothRms = smoothSeries(rmsCurve, radius);
  const smoothBright = smoothSeries(brightnessCurve, radius);

  // Adaptive Drop threshold from smoothed RMS distribution
  const sorted = [...smoothRms].sort((a, b) => a - b);
  const p85 = sorted[Math.floor(n * 0.85)] || 0.7;
  const p40 = sorted[Math.floor(n * 0.4)] || 0.28;
  const dropThresh = Math.max(0.52, p40 + (p85 - p40) * 0.56);

  const isDrop = new Array<boolean>(n).fill(false);
  for (let i = 0; i < n; i++) {
    if (smoothRms[i] >= dropThresh) {
      isDrop[i] = true;
    }
  }

  // Thresholds: honor 8s drop-gap bridge and 6s min segment length (gracefully scaled only for ultra-short < 20s clips)
  const minDropGapSec = durationSec >= 22 ? 8.0 : Math.max(2.5, durationSec * 0.3);
  const minSegSec = durationSec >= 22 ? 6.0 : Math.max(2.0, durationSec * 0.2);

  // Step 1: Bridge short energy dips (< 8s) between two Drop regions so cohesive Drops stay whole
  const minDropGapBins = Math.round(minDropGapSec / secPerBin);
  let i = 0;
  while (i < n) {
    if (!isDrop[i]) {
      const gapStart = i;
      while (i < n && !isDrop[i]) i++;
      const gapEnd = i;
      const touchesLeftDrop = gapStart > 0 && isDrop[gapStart - 1];
      const touchesRightDrop = gapEnd < n && isDrop[gapEnd];
      if (touchesLeftDrop && touchesRightDrop && gapEnd - gapStart < minDropGapBins) {
        for (let k = gapStart; k < gapEnd; k++) {
          isDrop[k] = true;
        }
      }
    } else {
      i++;
    }
  }

  // Remove isolated tiny false-positive Drop spikes shorter than 60% of minSegSec before Build-up scan
  const minDropCoreBins = Math.max(3, Math.round((minSegSec * 0.65) / secPerBin));
  i = 0;
  while (i < n) {
    if (isDrop[i]) {
      const start = i;
      while (i < n && isDrop[i]) i++;
      if (i - start < minDropCoreBins) {
        for (let k = start; k < i; k++) isDrop[k] = false;
      }
    } else {
      i++;
    }
  }

  // Collect Drop intervals
  const dropIntervals: Array<{ start: number; end: number }> = [];
  i = 0;
  while (i < n) {
    if (isDrop[i]) {
      const start = i;
      while (i < n && isDrop[i]) i++;
      dropIntervals.push({ start, end: i });
    } else {
      i++;
    }
  }

  const rawTypes: SongSegmentType[] = isDrop.map((d) => (d ? 'drop' : 'intro-breakdown'));

  // Step 2: Dynamically detect genuine Build-up segments by scanning 6–16s backwards before each Drop
  const scanMinSec = durationSec >= 22 ? 6.0 : Math.max(2.5, durationSec * 0.16);
  const scanMaxSec = durationSec >= 22 ? 16.0 : Math.max(5.5, durationSec * 0.36);

  dropIntervals.forEach((drop, dIdx) => {
    const prevDropEnd = dIdx > 0 ? dropIntervals[dIdx - 1].end : 0;
    const availableSec = (drop.start - prevDropEnd) * secPerBin;
    if (availableSec < scanMinSec) return;

    const minLookbackBins = Math.max(3, Math.round(scanMinSec / secPerBin));
    const maxLookbackBins = Math.min(
      drop.start - prevDropEnd,
      Math.round(scanMaxSec / secPerBin)
    );

    const endRefIdx = Math.max(prevDropEnd, drop.start - 1);
    const endRms = smoothRms[endRefIdx];
    const endBright = smoothBright[endRefIdx];

    let bestStart = -1;
    let bestScore = 0;

    for (let len = minLookbackBins; len <= maxLookbackBins; len++) {
      const s = drop.start - len;
      if (s < prevDropEnd) break;

      const startRms = smoothRms[s];
      const startBright = smoothBright[s];
      const rmsRise = endRms - startRms;
      const brightRise = endBright - startBright;

      // Measure fraction of progressive upward trend across 4 sub-quarters of candidate window
      const q1 = smoothRms[s + Math.floor(len * 0.25)];
      const q2 = smoothRms[s + Math.floor(len * 0.5)];
      const q3 = smoothRms[s + Math.floor(len * 0.75)];
      let monoSteps = 0;
      if (q1 >= startRms - 0.02) monoSteps++;
      if (q2 >= q1 - 0.02) monoSteps++;
      if (q3 >= q2 - 0.02) monoSteps++;
      if (endRms >= q3 - 0.02) monoSteps++;

      // Must demonstrate genuine upward energy climb + spectral centroid/brightness sweep (no forced fake build-ups)
      const hasSpectralSweep = brightRise >= 0.045;
      const hasStrongRamp = rmsRise >= 0.16 && brightRise >= 0.01;
      const isGenuineBuildup =
        rmsRise >= 0.075 && monoSteps >= 3 && (hasSpectralSweep || hasStrongRamp);

      if (isGenuineBuildup) {
        const score = rmsRise * 1.4 + Math.max(0, brightRise) * 1.25 + monoSteps * 0.04;
        if (score > bestScore) {
          bestScore = score;
          bestStart = s;
        }
      }
    }

    if (bestStart >= prevDropEnd && bestStart < drop.start) {
      for (let k = bestStart; k < drop.start; k++) {
        rawTypes[k] = 'buildup';
      }
    }
  });

  // Step 3: Group contiguous runs
  type Run = { type: SongSegmentType; startIdx: number; endIdx: number };
  const buildRuns = (types: SongSegmentType[]): Run[] => {
    const out: Run[] = [];
    let curType = types[0];
    let curStart = 0;
    for (let k = 1; k < types.length; k++) {
      if (types[k] !== curType) {
        out.push({ type: curType, startIdx: curStart, endIdx: k });
        curType = types[k];
        curStart = k;
      }
    }
    out.push({ type: curType, startIdx: curStart, endIdx: types.length });
    return out;
  };

  const avgRmsOf = (r: Run) => {
    let s = 0;
    for (let k = r.startIdx; k < r.endIdx; k++) s += smoothRms[k];
    return s / Math.max(1, r.endIdx - r.startIdx);
  };

  const mergeAdjacentSame = (runs: Run[]): Run[] => {
    const out: Run[] = [];
    for (const r of runs) {
      if (out.length > 0 && out[out.length - 1].type === r.type) {
        out[out.length - 1].endIdx = r.endIdx;
      } else {
        out.push({ ...r });
      }
    }
    return out;
  };

  let runs = mergeAdjacentSame(buildRuns(rawTypes));

  // Step 4: Iteratively merge any standalone fragment shorter than minSegSec (6s) into its best neighbor
  const minSegBins = Math.max(3, Math.round(minSegSec / secPerBin));
  let changed = true;
  let guard = 0;
  while (changed && runs.length > 1 && guard < 40) {
    changed = false;
    guard++;
    // Find the shortest fragment below minSegBins
    let shortestIdx = -1;
    let shortestLen = Infinity;
    for (let idx = 0; idx < runs.length; idx++) {
      const len = runs[idx].endIdx - runs[idx].startIdx;
      if (len < minSegBins && len < shortestLen) {
        shortestLen = len;
        shortestIdx = idx;
      }
    }
    if (shortestIdx === -1) break;

    const target = runs[shortestIdx];
    const left = shortestIdx > 0 ? runs[shortestIdx - 1] : null;
    const right = shortestIdx < runs.length - 1 ? runs[shortestIdx + 1] : null;

    if (left && right) {
      // If a brief non-drop sits between two drops, merge all into a cohesive Drop
      if (left.type === 'drop' && right.type === 'drop') {
        left.endIdx = right.endIdx;
        runs.splice(shortestIdx, 2);
      } else {
        const targetEnergy = avgRmsOf(target);
        const diffLeft = Math.abs(avgRmsOf(left) - targetEnergy);
        const diffRight = Math.abs(avgRmsOf(right) - targetEnergy);
        if (diffLeft <= diffRight) {
          left.endIdx = target.endIdx;
        } else {
          right.startIdx = target.startIdx;
        }
        runs.splice(shortestIdx, 1);
      }
    } else if (left) {
      left.endIdx = target.endIdx;
      runs.splice(shortestIdx, 1);
    } else if (right) {
      right.startIdx = target.startIdx;
      runs.splice(shortestIdx, 1);
    }

    runs = mergeAdjacentSame(runs);
    changed = true;
  }

  // Final drop-gap check after fragment merges (< 8s dip between two Drops)
  for (let idx = 1; idx < runs.length - 1; idx++) {
    const prev = runs[idx - 1];
    const cur = runs[idx];
    const next = runs[idx + 1];
    if (
      prev.type === 'drop' &&
      next.type === 'drop' &&
      cur.type !== 'drop' &&
      (cur.endIdx - cur.startIdx) * secPerBin < minDropGapSec
    ) {
      prev.endIdx = next.endIdx;
      runs.splice(idx, 2);
      idx = Math.max(0, idx - 1);
    }
  }
  runs = mergeAdjacentSame(runs);

  const labelMap: Record<SongSegmentType, string> = {
    'intro-breakdown': '前奏/间奏 Intro/Breakdown',
    buildup: '蓄力段 Build-up',
    drop: '高潮爆发 Drop',
  };

  return runs.map((seg, idx) => {
    let sum = 0;
    for (let k = seg.startIdx; k < seg.endIdx; k++) sum += rmsCurve[k];
    const avgEnergy = sum / Math.max(1, seg.endIdx - seg.startIdx);
    const isFirst = idx === 0;
    const isLast = idx === runs.length - 1;
    let label = labelMap[seg.type];
    if (seg.type === 'intro-breakdown') {
      if (isFirst) label = '前奏 Intro';
      else if (isLast && seg.startIdx > n * 0.72) label = '尾奏 Outro';
      else label = '间奏 Breakdown';
    }
    return {
      id: `seg-${idx}`,
      type: seg.type,
      label,
      startSec: (seg.startIdx / n) * durationSec,
      endSec: (seg.endIdx / n) * durationSec,
      avgEnergy,
    };
  });
}

/**
 * Helper to look up concise Chinese segment name for a given playback time.
 */
export function getSegmentShortNameAtTime(
  segments: SongSegment[],
  timeSec: number
): string {
  if (segments.length === 0) return '分析中';
  const seg =
    segments.find((s) => timeSec >= s.startSec && timeSec <= s.endSec) ||
    segments[segments.length - 1];
  if (seg.type === 'drop') return '高潮 Drop';
  if (seg.type === 'buildup') return '蓄力 Build-up';
  if (seg.label.startsWith('前奏')) return '前奏';
  if (seg.label.startsWith('尾奏')) return '尾奏';
  return '间奏';
}

/**
 * Compute Drop-to-Drop comparison window: [firstDropStart - 4s, firstDropEnd].
 * Falls back gracefully to the highest-energy 16s slice if no Drop was labeled.
 */
export function getDropComparisonWindow(report: SongAnalysisReport): {
  startSec: number;
  endSec: number;
  dropStartSec: number;
} {
  const firstDrop = report.segments.find((s) => s.type === 'drop');
  if (firstDrop) {
    const startSec = Math.max(0, firstDrop.startSec - 4);
    const endSec = Math.min(report.durationSec, Math.max(firstDrop.endSec, firstDrop.startSec + 12));
    return { startSec, endSec, dropStartSec: firstDrop.startSec };
  }
  // Fallback: peak RMS window
  let maxIdx = 0;
  for (let i = 1; i < report.rmsCurve.length; i++) {
    if (report.rmsCurve[i] > report.rmsCurve[maxIdx]) maxIdx = i;
  }
  const peakSec = (maxIdx / Math.max(1, report.rmsCurve.length)) * report.durationSec;
  const startSec = Math.max(0, peakSec - 4);
  const endSec = Math.min(report.durationSec, startSec + 16);
  return { startSec, endSec, dropStartSec: peakSec };
}

/**
 * Auto-generate 3 plain-language Chinese comparison conclusions for A/B dual-track view.
 */
export function generateComparisonInsights(
  a: SongAnalysisReport,
  b: SongAnalysisReport
): string[] {
  // 1. Tempo / BPM comparison
  const bpmDiff = b.bpm - a.bpm;
  let tempoLine: string;
  if (Math.abs(bpmDiff) <= 3) {
    tempoLine = `节奏步伐几乎一致：曲目 A（${a.bpm} BPM）与曲目 B（${b.bpm} BPM）速度相差仅 ${Math.abs(bpmDiff)} BPM，直接切听可以直接对比编曲密度与音色层次。`;
  } else {
    const faster = bpmDiff > 0 ? '曲目 B' : '曲目 A';
    const slower = bpmDiff > 0 ? '曲目 A' : '曲目 B';
    tempoLine = `速度推进差异明显：${faster} 比 ${slower} 快了 ${Math.abs(bpmDiff)} BPM（${a.bpm} vs ${b.bpm} BPM），听感上更紧凑急促，而 ${slower} 留白更从容。`;
  }

  // 2. Low-end / 3-band spectral thickness comparison
  const lowDiff = b.frequencyBands.low - a.frequencyBands.low;
  const highDiff = b.frequencyBands.high - a.frequencyBands.high;
  let eqLine: string;
  if (Math.abs(lowDiff) >= 5) {
    const heavier = lowDiff > 0 ? '曲目 B' : '曲目 A';
    const lighter = lowDiff > 0 ? '曲目 A' : '曲目 B';
    eqLine = `低频厚薄对比：${heavier} 的底鼓与超低音占比高出 ${Math.abs(lowDiff)}%（${a.frequencyBands.low}% vs ${b.frequencyBands.low}%），胸腔冲击更沉实；${lighter} 则把更多空间留给了中高频旋律。`;
  } else if (Math.abs(highDiff) >= 5) {
    const brighter = highDiff > 0 ? '曲目 B' : '曲目 A';
    eqLine = `三频亮度对比：两首低频地基相近，但 ${brighter} 高频泛音高出 ${Math.abs(highDiff)}%（${a.frequencyBands.high}% vs ${b.frequencyBands.high}%），整体更明亮通透、更有“空气炸裂感”。`;
  } else {
    eqLine = `三频配方高度接近：两首歌的低/中/高占比（A ${a.frequencyBands.low}/${a.frequencyBands.mid}/${a.frequencyBands.high}% vs B ${b.frequencyBands.low}/${b.frequencyBands.mid}/${b.frequencyBands.high}%）非常均衡，属于同体系的现代电音混音。`;
  }

  // 3. Build-up / Drop timing & explosiveness contrast
  const expDiff = b.explosivenessScore - a.explosivenessScore;
  const dropAStr = a.firstDropSec !== null ? formatTime(a.firstDropSec) : '未检测到明显 Drop';
  const dropBStr = b.firstDropSec !== null ? formatTime(b.firstDropSec) : '未检测到明显 Drop';
  let dropLine: string;
  if (a.firstDropSec !== null && b.firstDropSec !== null) {
    const secDiff = Math.round(b.firstDropSec - a.firstDropSec);
    const earlier = secDiff > 0 ? `曲目 A 更早 ${Math.abs(secDiff)} 秒进高潮` : secDiff < 0 ? `曲目 B 更早 ${Math.abs(secDiff)} 秒进高潮` : '两首首段高潮进点几乎同步';
    const punchier =
      Math.abs(expDiff) <= 4
        ? '两者静动爆发反差旗鼓相当'
        : expDiff > 0
          ? `曲目 B 静动反差更狠（高出 ${expDiff} 分）`
          : `曲目 A 静动反差更狠（高出 ${Math.abs(expDiff)} 分）`;
    dropLine = `蓄力与高潮落差：${earlier}（A ${dropAStr} vs B ${dropBStr}），且${punchier}——开启上方「高潮对齐对比」一键盲切能一秒听出落差。`;
  } else {
    const punchier =
      Math.abs(expDiff) <= 4
        ? '两首歌的整体动态起伏接近'
        : expDiff > 0
          ? `曲目 B 爆发力评分高出 ${expDiff} 分（${b.explosivenessScore} vs ${a.explosivenessScore}），情绪起落更剧烈`
          : `曲目 A 爆发力评分高出 ${Math.abs(expDiff)} 分（${a.explosivenessScore} vs ${b.explosivenessScore}），情绪起落更剧烈`;
    dropLine = `蓄力与高潮落差：${punchier}（A 响度差 ${a.dynamicContrastDb} dB vs B ${b.dynamicContrastDb} dB），适合重点对比前奏到主副歌的推进手法。`;
  }

  return [tempoLine, eqLine, dropLine];
}

/**
 * Estimate rhythmic sidechain / pump groove modulation around detected BPM beat intervals.
 */
function computePumpScore(midData: Float32Array, sampleRate: number, bpm: number): number {
  const beatSamples = Math.floor((60 / Math.max(70, bpm)) * sampleRate);
  if (beatSamples < 400 || midData.length < beatSamples * 6) return 45;

  const numBeats = Math.min(48, Math.floor(midData.length / beatSamples));
  const subDiv = 8; // divide each beat into 8 slices
  const sliceLen = Math.floor(beatSamples / subDiv);
  const profile = new Float32Array(subDiv);

  for (let b = 0; b < numBeats; b++) {
    const base = b * beatSamples;
    for (let s = 0; s < subDiv; s++) {
      let sum = 0;
      const offset = base + s * sliceLen;
      for (let i = 0; i < sliceLen; i++) {
        const v = midData[offset + i] || 0;
        sum += v * v;
      }
      profile[s] += Math.sqrt(sum / Math.max(1, sliceLen));
    }
  }

  let maxV = 0;
  let minV = Infinity;
  for (let s = 0; s < subDiv; s++) {
    if (profile[s] > maxV) maxV = profile[s];
    if (profile[s] < minV) minV = profile[s];
  }
  if (maxV <= 1e-6) return 25;

  const modulationDepth = (maxV - minV) / maxV; // 0..1
  return Math.max(15, Math.min(98, Math.round(modulationDepth * 135)));
}

export async function analyzeAudioFile(
  file: File
): Promise<{ buffer: AudioBuffer; report: SongAnalysisReport }> {
  const arrayBuffer = await file.arrayBuffer();

  // Prefer OfflineAudioContext for file decoding so uploading songs NEVER claims OS audio hardware
  // or pushes Chrome / iOS WebKit's live AudioContext into an 'interrupted' state after File Picker.
  let audioBuffer: AudioBuffer;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (OfflineCtx) {
    const offlineCtx = new OfflineCtx(1, 1, 44100);
    audioBuffer = await offlineCtx.decodeAudioData(arrayBuffer.slice(0));
  } else {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const decodeCtx = new AudioCtx();
    try {
      audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
    } finally {
      await decodeCtx.close().catch(() => {});
    }
  }

  const { duration, sampleRate, numberOfChannels, length } = audioBuffer;
  if (!Number.isFinite(duration) || duration < 1) {
    throw new Error('音频时长过短（不足 1 秒），请上传完整的音乐片段。');
  }

  // Downmix to mono
  const mono = new Float32Array(length);
  const ch0 = audioBuffer.getChannelData(0);
  if (numberOfChannels > 1) {
    const ch1 = audioBuffer.getChannelData(1);
    for (let i = 0; i < length; i++) {
      mono[i] = (ch0[i] + ch1[i]) * 0.5;
    }
  } else {
    mono.set(ch0);
  }

  // 1. Peaks & RMS curve (320 visual bins)
  const numBins = 320;
  const samplesPerBin = Math.max(1, Math.floor(length / numBins));
  const rawPeaks = new Array<number>(numBins).fill(0);
  const rawRms = new Array<number>(numBins).fill(0);
  let maxPeak = 1e-5;
  let maxRms = 1e-5;

  for (let b = 0; b < numBins; b++) {
    const start = b * samplesPerBin;
    const end = Math.min(length, start + samplesPerBin);
    let peak = 0;
    let sqSum = 0;
    const step = Math.max(1, Math.floor((end - start) / 400));
    let count = 0;
    for (let i = start; i < end; i += step) {
      const a = Math.abs(mono[i]);
      if (a > peak) peak = a;
      sqSum += mono[i] * mono[i];
      count++;
    }
    const rms = Math.sqrt(sqSum / Math.max(1, count));
    rawPeaks[b] = peak;
    rawRms[b] = rms;
    if (peak > maxPeak) maxPeak = peak;
    if (rms > maxRms) maxRms = rms;
  }

  const peaks = rawPeaks.map((v) => Math.min(1, v / maxPeak));
  const rmsCurve = rawRms.map((v) => Math.min(1, v / maxRms));

  // 2. OfflineAudioContext filtering for BPM & Sidechain pump
  const [lowFiltered, midFiltered] = await Promise.all([
    renderFilteredMono(audioBuffer, 'lowpass', 155, 0.9, 48),
    renderFilteredMono(audioBuffer, 'bandpass', 1100, 0.7, 36),
  ]);

  const bpm = estimateBpm(lowFiltered.data, lowFiltered.sampleRate);
  const frequencyBands = computeThreeBandSpectrum(mono, sampleRate);
  const brightnessCurve = computeBinBrightnessCurve(mono, sampleRate, numBins);
  const segments = detectSegments(rmsCurve, brightnessCurve, duration);
  const drops = segments.filter((s) => s.type === 'drop');
  const dropCount = drops.length;
  const firstDropSec = drops.length > 0 ? drops[0].startSec : null;

  // Gated average RMS loudness for A/B loudness auto-leveling (ignore silent tails < 0.006)
  const activeRmsBins = rawRms.filter((v) => v > 0.006);
  const avgRmsSq =
    activeRmsBins.length > 0
      ? activeRmsBins.reduce((acc, v) => acc + v * v, 0) / activeRmsBins.length
      : 0.05 * 0.05;
  const avgRms = Math.max(0.008, Math.sqrt(avgRmsSq));
  const avgRmsDb = Number((20 * Math.log10(avgRms)).toFixed(1));

  // 3. Contrast & Explosiveness Score
  const nonSilentRms = rawRms.filter((v) => v > maxRms * 0.04).sort((a, b) => a - b);
  const quietRef = nonSilentRms[Math.floor(nonSilentRms.length * 0.22)] || maxRms * 0.15;
  const peakRef = nonSilentRms[Math.floor(nonSilentRms.length * 0.92)] || maxRms * 0.85;
  const dynamicContrastDb = Math.max(
    1,
    Math.min(28, Number((20 * Math.log10(peakRef / Math.max(quietRef, 1e-5))).toFixed(1)))
  );

  const contrastPart = Math.min(62, (dynamicContrastDb / 15) * 62);
  const lowBonus = Math.min(20, (frequencyBands.low / 42) * 20);
  const dropBonus = dropCount >= 1 ? 18 : 6;
  const explosivenessScore = Math.max(22, Math.min(99, Math.round(contrastPart + lowBonus + dropBonus)));

  const explosivenessLabel =
    explosivenessScore >= 80
      ? '核爆级反差 · 极强高潮冲击'
      : explosivenessScore >= 62
        ? '标准高燃结构 · 起伏鲜明'
        : '平缓流畅型 · 情绪温和推进';

  // 4. Sidechain / Pump Groove Score
  const pumpScore = computePumpScore(midFiltered.data, midFiltered.sampleRate, bpm);
  const pumpLabel =
    pumpScore >= 72
      ? '强侧链呼吸感（明显“嗡-吸”律动）'
      : pumpScore >= 48
        ? '中等节拍弹性（自然跟拍推进）'
        : '平稳铺底质感（适合氛围或原声前奏）';

  // 5. BPM Classification
  let bpmCategory: SongAnalysisReport['bpmCategory'];
  let bpmCategoryNote: string;
  if (bpm < 110) {
    bpmCategory = '慢速史诗型（<110）';
    bpmCategoryNote = '从容宽广的节奏步伐，常见于热带电音或史诗叙事风';
  } else if (bpm < 120) {
    bpmCategory = '中速律动型（110–119）';
    bpmCategoryNote = '轻松弹性节拍，兼顾清爽听感与律动推进';
  } else if (bpm <= 132) {
    bpmCategory = '黄金燃感型（120–132）';
    bpmCategoryNote = '128 BPM 黄金电音区！最易让人不由自主点头起飞';
  } else if (bpm <= 135) {
    bpmCategory = '高能加速型（133–135）';
    bpmCategoryNote = '略快于常规舞曲，听感更紧迫热血';
  } else {
    bpmCategory = '疾速冲刺型（>135）';
    bpmCategoryNote = '高能半拍 Future Bass 或疾走冲刺燃的经典速度带';
  }

  // 6. Match genres based on BPM, low/mid/high balance & contrast
  const matchedGenreIds: GenreId[] = [];
  if (bpm >= 136) {
    matchedGenreIds.push('emotional-future');
    if (frequencyBands.high >= 24) matchedGenreIds.push('anime-sprint');
  } else if (bpm <= 114) {
    matchedGenreIds.push('tropical-sun');
    if (explosivenessScore >= 65) matchedGenreIds.push('cold-epic');
  } else {
    // 115..135 golden zone
    if (frequencyBands.high >= 27) {
      matchedGenreIds.push('anime-sprint', 'sunny-anthemic');
    } else if (frequencyBands.low >= 36 && explosivenessScore >= 68) {
      matchedGenreIds.push('cold-epic', 'sunny-anthemic');
    } else {
      matchedGenreIds.push('sunny-anthemic', 'cold-epic');
    }
  }
  const uniqueGenres = Array.from(new Set(matchedGenreIds)).slice(0, 2);
  const matchedGenreNames = uniqueGenres.map((id) => GENRE_MAP[id].name);

  // 7. Build Plain-Language Diagnosis Card & Suno Prompt Draft
  const firstDrop = drops[0];
  const dropSnippet = firstDrop
    ? `${formatTime(firstDrop.startSec)}–${formatTime(firstDrop.endSec)} 为第一段核心高潮 Drop`
    : '整首能量分布较为均匀，属于温和推进型结构';

  const lowComment =
    frequencyBands.low >= 34
      ? '低频厚度充足，底鼓与超低音支撑感很稳'
      : frequencyBands.mid >= 45
        ? '中频旋律存在感突出，钢琴/合成器主角非常抓耳'
        : '高频泛音明亮通透，听感清脆爽快';

  const diagnosisSummary = `检测到约 ${bpm} BPM + ${dropCount} 次明显能量高潮区，属于${
    bpm >= 120 && bpm <= 132 ? '典型四四拍高燃结构' : bpm > 135 ? '高能半拍/冲刺结构' : '舒缓推进型电音结构'
  }；${dropSnippet}，${lowComment}，整体风格最接近【${matchedGenreNames.join(' / ')}】。`;

  const diagnosisBullets: string[] = [
    `速度定位：实测 ${bpm} BPM，属于「${bpmCategory}」——${bpmCategoryNote}。`,
    `情绪反差：高潮与安静段落动态差约 ${dynamicContrastDb} dB，爆发力得分 ${explosivenessScore}/100（${explosivenessLabel}）。`,
    `三频配方：低频 ${frequencyBands.low}% / 中频 ${frequencyBands.mid}% / 高频 ${frequencyBands.high}%，${lowComment}。`,
    `律动泵感：侧链/节拍起伏度 ${pumpScore}/100，呈现「${pumpLabel}」。`,
  ];

  const primaryGenre = GENRE_MAP[uniqueGenres[0]];
  const sunoPromptDraft = [
    'instrumental melodic EDM',
    primaryGenre.promptKeywords,
    `${bpm} BPM`,
    frequencyBands.low >= 34 ? 'punchy kick and deep sub bass' : 'clean balanced low end',
    pumpScore >= 65 ? 'strong sidechain pumping groove' : 'smooth driving rhythm',
    explosivenessScore >= 68
      ? 'dramatic quiet intro to explosive euphoric drop, brief pre-drop silence'
      : 'uplifting steady progression',
    'no vocals, pure instrumental, crisp studio master',
  ].join(', ');

  return {
    buffer: audioBuffer,
    report: {
      fileName: file.name,
      fileSizeBytes: file.size,
      durationSec: duration,
      sampleRate,
      channels: numberOfChannels,
      bpm,
      bpmCategory,
      bpmCategoryNote,
      peaks,
      rmsCurve,
      avgRms,
      avgRmsDb,
      firstDropSec,
      segments,
      dropCount,
      frequencyBands,
      explosivenessScore,
      explosivenessLabel,
      dynamicContrastDb,
      pumpScore,
      pumpLabel,
      matchedGenreIds: uniqueGenres,
      matchedGenreNames,
      diagnosisSummary,
      diagnosisBullets,
      sunoPromptDraft,
    },
  };
}
