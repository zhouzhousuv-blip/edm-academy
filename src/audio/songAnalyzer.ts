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
 * Segment track into Intro/Breakdown, Build-up, and Drop regions from smoothed RMS curve.
 */
function detectSegments(rmsCurve: number[], durationSec: number): SongSegment[] {
  const n = rmsCurve.length;
  if (n === 0 || durationSec <= 0) return [];

  // Smooth RMS curve
  const smooth = new Array<number>(n).fill(0);
  const radius = Math.max(2, Math.floor(n / 64));
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let cnt = 0;
    for (let k = i - radius; k <= i + radius; k++) {
      if (k >= 0 && k < n) {
        sum += rmsCurve[k];
        cnt++;
      }
    }
    smooth[i] = sum / cnt;
  }

  const sorted = [...smooth].sort((a, b) => a - b);
  const p85 = sorted[Math.floor(n * 0.85)] || 0.7;
  const p45 = sorted[Math.floor(n * 0.45)] || 0.3;
  const dropThresh = Math.max(0.54, p45 + (p85 - p45) * 0.58);

  const rawTypes: SongSegmentType[] = new Array(n).fill('intro-breakdown');

  // 1. Mark Drops
  for (let i = 0; i < n; i++) {
    if (smooth[i] >= dropThresh) {
      rawTypes[i] = 'drop';
    }
  }

  // 2. Mark Build-ups: rising slopes immediately preceding a Drop or noticeable ramps
  const lookAhead = Math.max(4, Math.floor((4.5 / durationSec) * n));
  for (let i = 0; i < n; i++) {
    if (rawTypes[i] === 'drop') continue;
    const aheadIdx = Math.min(n - 1, i + lookAhead);
    const slope = smooth[aheadIdx] - smooth[i];
    const entersDrop = rawTypes[aheadIdx] === 'drop';
    if ((entersDrop && slope > 0.08) || (slope > 0.22 && smooth[i] > 0.16)) {
      rawTypes[i] = 'buildup';
    }
  }

  // 3. Group contiguous regions
  const rawSegments: Array<{ type: SongSegmentType; startIdx: number; endIdx: number }> = [];
  let curType = rawTypes[0];
  let curStart = 0;
  for (let i = 1; i < n; i++) {
    if (rawTypes[i] !== curType) {
      rawSegments.push({ type: curType, startIdx: curStart, endIdx: i });
      curType = rawTypes[i];
      curStart = i;
    }
  }
  rawSegments.push({ type: curType, startIdx: curStart, endIdx: n });

  // 4. Merge tiny noisy fragments (< 2.0s or < 4% of track)
  const minBins = Math.max(3, Math.floor((Math.min(2.2, durationSec * 0.06) / durationSec) * n));
  const merged: Array<{ type: SongSegmentType; startIdx: number; endIdx: number }> = [];
  for (const seg of rawSegments) {
    if (merged.length > 0 && seg.endIdx - seg.startIdx < minBins) {
      merged[merged.length - 1].endIdx = seg.endIdx;
    } else if (merged.length > 0 && merged[merged.length - 1].type === seg.type) {
      merged[merged.length - 1].endIdx = seg.endIdx;
    } else {
      merged.push({ ...seg });
    }
  }

  // Re-merge any newly adjacent same-type segments
  const finalMerged: Array<{ type: SongSegmentType; startIdx: number; endIdx: number }> = [];
  for (const seg of merged) {
    if (finalMerged.length > 0 && finalMerged[finalMerged.length - 1].type === seg.type) {
      finalMerged[finalMerged.length - 1].endIdx = seg.endIdx;
    } else {
      finalMerged.push({ ...seg });
    }
  }

  const labelMap: Record<SongSegmentType, string> = {
    'intro-breakdown': '前奏/间奏 Intro/Breakdown',
    buildup: '蓄力段 Build-up',
    drop: '高潮爆发 Drop',
  };

  return finalMerged.map((seg, idx) => {
    let sum = 0;
    for (let i = seg.startIdx; i < seg.endIdx; i++) sum += rmsCurve[i];
    const avgEnergy = sum / Math.max(1, seg.endIdx - seg.startIdx);
    return {
      id: `seg-${idx}`,
      type: seg.type,
      label: labelMap[seg.type],
      startSec: (seg.startIdx / n) * durationSec,
      endSec: (seg.endIdx / n) * durationSec,
      avgEnergy,
    };
  });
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

  // Decode using native browser AudioContext
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await decodeCtx.close().catch(() => {});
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
  const segments = detectSegments(rmsCurve, duration);
  const drops = segments.filter((s) => s.type === 'drop');
  const dropCount = drops.length;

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
