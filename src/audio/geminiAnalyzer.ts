import {
  GeminiDeepAnalysis,
  GeminiYoutubeAnalysis,
  InstrumentId,
  SongSegmentType,
  YoutubeSegmentItem,
  YoutubeStudyMoment,
} from '../types/edm';

const VALID_INSTRUMENT_IDS: InstrumentId[] = [
  'reverb-piano',
  'acoustic-guitar',
  'supersaw-synth',
  'pluck-synth',
  'synth-pad',
  'synth-bass',
  'kick-sub',
  'hi-hat',
  'clap-snare',
  'orchestral-strings',
  'vocal-chops',
  'riser-snare',
];

function parseTimeToSec(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.round(value));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.max(0, Math.round(Number(trimmed)));
    const match = trimmed.match(/(\d+):(\d{1,2})/);
    if (match) {
      return Number(match[1]) * 60 + Number(match[2]);
    }
  }
  return fallback;
}

function normalizeSegmentType(raw: unknown): SongSegmentType {
  const s = String(raw || '').toLowerCase();
  if (s.includes('drop') || s.includes('chorus') || s.includes('爆发') || s.includes('高潮')) {
    return 'drop';
  }
  if (s.includes('build') || s.includes('riser') || s.includes('蓄力') || s.includes('爬坡')) {
    return 'buildup';
  }
  return 'intro-breakdown';
}

const STORAGE_KEY = 'melodic_edm_academy_gemini_key';

const CANDIDATE_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
];

export function getSavedGeminiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function parseYoutubeUrl(raw: string): { normalizedUrl: string; videoId: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = u.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com'
    ) {
      if (u.pathname === '/watch') {
        videoId = u.searchParams.get('v') || '';
      } else if (u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.split('/')[2] || '';
      } else if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/')[2] || '';
      }
    }
    if (!videoId || !/^[a-zA-Z0-9_-]{6,15}$/.test(videoId)) return null;
    return {
      videoId,
      normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  } catch {
    return null;
  }
}

export function detectUnsupportedPlatform(raw: string): string | null {
  const lower = raw.toLowerCase();
  if (lower.includes('music.163.com') || lower.includes('163cn.tv')) return '网易云音乐';
  if (lower.includes('y.qq.com') || lower.includes('qq.com')) return 'QQ 音乐';
  if (lower.includes('spotify.com')) return 'Spotify';
  if (lower.includes('music.apple.com')) return 'Apple Music';
  if (lower.includes('bilibili.com') || lower.includes('b23.tv')) return 'B 站';
  if (lower.includes('douyin.com') || lower.includes('iesdouyin.com')) return '抖音';
  if (lower.includes('kugou.com') || lower.includes('kuwo.cn')) return '酷狗/酷我音乐';
  return null;
}

export async function fetchDirectAudioUrlAsFile(rawUrl: string): Promise<File> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('链接格式不正确，请输入完整的 https:// 开头链接。');
  }

  let res: Response;
  try {
    res = await fetch(parsed.toString(), { mode: 'cors' });
  } catch {
    throw new Error(
      '目标网站开启了浏览器跨域保护（CORS），纯前端无法直接拉取音频流。建议切换到【边放边录】直接抓取标签页声音！'
    );
  }

  if (!res.ok) {
    throw new Error(`无法下载该音频链接（HTTP ${res.status}），请确认链接公开可访问。`);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const pathLower = parsed.pathname.toLowerCase();
  const looksAudio =
    contentType.startsWith('audio/') ||
    contentType.includes('octet-stream') ||
    /\.(mp3|wav|m4a|ogg|aac|flac)$/.test(pathLower);

  if (!looksAudio) {
    throw new Error(
      '该链接返回的是网页而不是音频文件直链。如需分析音乐平台网页里的歌曲，请切换到【边放边录】内录标签页声音！'
    );
  }

  const blob = await res.blob();
  if (blob.size < 1024) {
    throw new Error('拉取到的音频文件过小或为空，请检查链接是否有效。');
  }

  const fileNameFromPath =
    decodeURIComponent(parsed.pathname.split('/').pop() || '') || 'remote_audio.mp3';
  const mime = contentType.startsWith('audio/')
    ? contentType.split(';')[0]
    : fileNameFromPath.endsWith('.wav')
      ? 'audio/wav'
      : fileNameFromPath.endsWith('.m4a')
        ? 'audio/mp4'
        : 'audio/mpeg';

  return new File([blob], fileNameFromPath, { type: mime });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function callGeminiWithFallback(
  apiKey: string,
  parts: Array<Record<string, unknown>>
): Promise<string> {
  const trimmedKey = apiKey.trim();
  let lastErrorMsg = '';

  for (const model of CANDIDATE_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      trimmedKey
    )}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) return rawText;
      lastErrorMsg = `Gemini (${model}) 未返回有效分析文本`;
      continue;
    }

    const errText = await res.text().catch(() => '');
    lastErrorMsg = `Gemini 接口返回错误 (${res.status} · ${model})：${
      errText.slice(0, 360) || '请检查 API Key 权限或网络'
    }`;

    // Auto-fallback to next model if unavailable/overloaded (404, 429, 500/503/504)
    if (res.status === 404 || res.status === 429 || res.status >= 500) {
      continue;
    }
    throw new Error(lastErrorMsg);
  }

  throw new Error(lastErrorMsg || '所有可用 Gemini 多模态模型均调用失败，请稍后重试。');
}

export async function runGeminiAudioDeepAnalysis(
  file: File,
  apiKey: string
): Promise<GeminiDeepAnalysis> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('请先输入有效的 Gemini API Key。');
  }

  if (file.size > 18 * 1024 * 1024) {
    throw new Error('音频文件超过 18MB，建议上传较短片段或压缩后的 MP3 再进行 AI 深度听歌。');
  }

  const base64Audio = arrayBufferToBase64(await file.arrayBuffer());
  const mimeType =
    file.type && file.type.startsWith('audio/')
      ? file.type.split(';')[0]
      : file.name.toLowerCase().endsWith('.wav')
        ? 'audio/wav'
        : file.name.toLowerCase().endsWith('.m4a')
          ? 'audio/mp4'
          : file.name.toLowerCase().endsWith('.webm')
            ? 'audio/webm'
            : 'audio/mpeg';

  const prompt = `你是一位面向零乐理新手的旋律电音制作导师。请仔细聆听这段音频，并以严格 JSON 格式输出以下字段（全部使用通俗易懂的简体中文，除 sunoReplicationPrompt 用英文）：
{
  "keyAndMode": "例如：F# 小调（Minor），听感冷冽深邃",
  "vocalSummary": "例如：纯音乐无人声；或：含女声主歌演唱，副歌 Drop 转为纯超锯齿电音 / 人声切片 Vocal Chop",
  "detectedInstruments": ["大混响钢琴", "超锯齿合成器", "..."],
  "structureTimeline": ["0:00–0:28 前奏 Intro：孤冷钢琴铺垫", "0:28–0:44 蓄力 Build-up：军鼓滚奏与白噪声攀升", "..."],
  "productionNotes": "一段 80-120 字的大白话制作拆解，解释这首歌为什么燃、最值得学习的编曲技巧。",
  "sunoReplicationPrompt": "A concise comma-separated English Suno style prompt replicating this track's exact vibe, BPM, key feel, instruments and drop energy (indicate pure instrumental or vocal style accurately)."
}
只返回纯 JSON，不要包裹 Markdown 代码块。`;

  const rawText = await callGeminiWithFallback(trimmedKey, [
    { text: prompt },
    {
      inline_data: {
        mime_type: mimeType,
        data: base64Audio,
      },
    },
  ]);

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as Partial<GeminiDeepAnalysis>;

  return {
    keyAndMode: parsed.keyAndMode || '未能明确判定调式',
    vocalSummary: parsed.vocalSummary || undefined,
    detectedInstruments: Array.isArray(parsed.detectedInstruments)
      ? parsed.detectedInstruments
      : [],
    structureTimeline: Array.isArray(parsed.structureTimeline)
      ? parsed.structureTimeline
      : [],
    productionNotes: parsed.productionNotes || '已完成音频听觉分析。',
    sunoReplicationPrompt:
      parsed.sunoReplicationPrompt ||
      'instrumental melodic EDM, euphoric drop, crisp studio mix, no vocals',
  };
}

export async function runGeminiYoutubeAnalysis(
  rawUrl: string,
  apiKey: string
): Promise<GeminiYoutubeAnalysis> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('分析 YouTube 链接需要填入你的免费 Gemini API Key（仅存于本地浏览器）。');
  }

  const yt = parseYoutubeUrl(rawUrl);
  if (!yt) {
    throw new Error('未能识别为有效的 YouTube 视频链接，请确认链接包含完整的视频 ID。');
  }

  const prompt = `你是一位面向零乐理新手的旋律电音制作导师（拉片专家）。请仔细完整聆听这个公开 YouTube 音乐视频，输出高度细致、具体到秒数、零基础一眼看懂的制作拆解，严格按如下 JSON 结构返回（除英文 Suno 字段外，全部用大白话简体中文）：
{
  "trackGuess": "曲目名称与风格定位（例如：Justin Bieber - Beauty And A Beat · 派对流行电音）",
  "durationSec": 230,
  "bpmNumber": 128,
  "bpmCategory": "慢速史诗型（<110） 或 中速律动型（110–119） 或 黄金燃感型（120–132） 或 疾速冲刺型（>135）",
  "keyAndMode": "例如：A 小调（Minor），明快又带一点酷感",
  "vocalSummary": "具体说明人声类型、进场特点、副歌 Drop 是纯电音还是人声叠加/切片",
  "frequencyBands": { "low": 35, "mid": 42, "high": 23 },
  "explosivenessScore": 84,
  "explosivenessReason": "用 20 字内大白话解释为什么燃或不燃（例如：蓄力抽空低频后底鼓猛砸，反差极爽）",
  "pumpScore": 76,
  "pumpReason": "用 20 字内大白话描述律动/侧链呼吸感强弱",
  "matchedGenreNames": ["阳光热血燃", "动漫/游戏冲刺燃"],
  "academyInstrumentIds": ["pluck-synth", "kick-sub", "supersaw-synth", "riser-snare"],
  "detectedInstruments": ["清脆拨弦合成器 Pluck", "四四拍重底鼓", "宽广超锯齿合成器", "..."],
  "segments": [
    {
      "startSec": 0,
      "endSec": 32,
      "type": "intro-breakdown",
      "label": "前奏与主歌 Intro/Verse",
      "energy": 28,
      "tip": "一句话告诉新手这几秒耳朵重点听什么声音"
    },
    {
      "startSec": 32,
      "endSec": 48,
      "type": "buildup",
      "label": "蓄力爬坡 Build-up",
      "energy": 64,
      "tip": "军鼓滚奏加密 + 白噪声扫频直线上扬"
    },
    {
      "startSec": 48,
      "endSec": 80,
      "type": "drop",
      "label": "高潮爆发 Drop 1",
      "energy": 95,
      "tip": "底鼓 + 超锯齿主音全火力倾泻"
    }
  ],
  "studyMoments": [
    {
      "timeRange": "1:18–1:24",
      "startSec": 78,
      "title": "最值得偷师的进副歌过渡",
      "detail": "具体讲清楚这 6 秒里制作人删掉了什么、加了什么，让下一秒显得特别炸"
    },
    {
      "timeRange": "1:50–2:04",
      "startSec": 110,
      "title": "Drop 核心配器层次",
      "detail": "具体拆解低频底鼓、中频主音、高频点缀怎么分工不打架"
    },
    {
      "timeRange": "2:45–3:05",
      "startSec": 165,
      "title": "情绪反差与二次抬升",
      "detail": "拆解间奏/桥段如何给耳朵留白，避免听觉疲劳"
    }
  ],
  "productionNotes": "一段 90-130 字的大白话总评，总结这首歌最核心的编曲公式。",
  "sunoReplicationPrompt": "A rich comma-separated English Suno style prompt capturing exact BPM, key, vocal/instrumental style, intro instrument, build-up, and drop energy.",
  "sunoStructureTags": "[Intro: ...]\\n\\n[Build-up: ...]\\n\\n[Drop: ...]\\n\\n[Breakdown: ...]\\n\\n[Final Drop: ...]\\n\\n[Outro: ...]"
}
要求：
1. academyInstrumentIds 只能从以下 12 个值中按实际听到的挑选：reverb-piano, acoustic-guitar, supersaw-synth, pluck-synth, synth-pad, synth-bass, kick-sub, hi-hat, clap-snare, orchestral-strings, vocal-chops, riser-snare。
2. frequencyBands 的 low + mid + high 之和必须等于 100。
3. segments 必须按时间顺序完整覆盖整首歌（4 到 9 个关键段落），type 只能是 intro-breakdown / buildup / drop，energy 为 10–100 整数。
4. studyMoments 必须给出 3 个具体到秒数的精华拉片点，startSec 与 timeRange 开头一致。
5. 只返回纯 JSON，不要包裹 Markdown 代码块。`;

  const rawText = await callGeminiWithFallback(trimmedKey, [
    { text: prompt },
    {
      file_data: {
        file_uri: yt.normalizedUrl,
      },
    },
  ]);

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;

  const bpmNum = Math.max(
    65,
    Math.min(190, Math.round(Number(parsed.bpmNumber) || 128))
  );

  // Normalize 3-band percentages so they always sum to 100
  const rawBands = (parsed.frequencyBands || {}) as Record<string, unknown>;
  let low = Math.max(10, Math.min(70, Math.round(Number(rawBands.low) || 35)));
  let mid = Math.max(15, Math.min(70, Math.round(Number(rawBands.mid) || 43)));
  let high = Math.max(8, Math.min(60, Math.round(Number(rawBands.high) || 22)));
  const sum = low + mid + high || 100;
  low = Math.round((low / sum) * 100);
  mid = Math.round((mid / sum) * 100);
  high = Math.max(1, 100 - low - mid);

  // Parse segments defensively
  const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
  const segments: YoutubeSegmentItem[] = rawSegments
    .map((item, idx) => {
      const obj = (item || {}) as Record<string, unknown>;
      const startSec = parseTimeToSec(obj.startSec, idx * 30);
      const endSec = Math.max(startSec + 4, parseTimeToSec(obj.endSec, startSec + 30));
      return {
        startSec,
        endSec,
        type: normalizeSegmentType(obj.type),
        label: String(obj.label || `段落 ${idx + 1}`),
        energy: Math.max(10, Math.min(100, Math.round(Number(obj.energy) || 55))),
        tip: String(obj.tip || ''),
      };
    })
    .sort((a, b) => a.startSec - b.startSec);

  const lastSegEnd = segments.length > 0 ? segments[segments.length - 1].endSec : 180;
  const durationSec = Math.max(
    lastSegEnd,
    parseTimeToSec(parsed.durationSec, lastSegEnd)
  );

  // Parse studyMoments defensively
  const rawMoments = Array.isArray(parsed.studyMoments) ? parsed.studyMoments : [];
  const studyMoments: YoutubeStudyMoment[] = rawMoments.slice(0, 4).map((m) => {
    const obj = (m || {}) as Record<string, unknown>;
    const timeRange = String(obj.timeRange || '0:30–0:45');
    const startSec = parseTimeToSec(obj.startSec, parseTimeToSec(timeRange, 0));
    return {
      timeRange,
      startSec,
      title: String(obj.title || '编曲重点细节'),
      detail: String(obj.detail || ''),
    };
  });

  const academyInstrumentIds = (
    Array.isArray(parsed.academyInstrumentIds) ? parsed.academyInstrumentIds : []
  ).filter((id): id is InstrumentId =>
    VALID_INSTRUMENT_IDS.includes(id as InstrumentId)
  );

  const structureTimeline = segments.map((s) => {
    const fmt = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, '0')}`;
    return `${fmt(s.startSec)}–${fmt(s.endSec)} ${s.label}：${s.tip}`;
  });

  const bpmCategory =
    String(parsed.bpmCategory || '') ||
    (bpmNum < 110
      ? '慢速史诗型（<110）'
      : bpmNum <= 132
        ? '黄金燃感型（120–132）'
        : '疾速冲刺型（>135）');

  return {
    youtubeUrl: yt.normalizedUrl,
    videoId: yt.videoId,
    trackGuess: String(parsed.trackGuess || 'YouTube 音乐深度拉片报告'),
    durationSec,
    bpmNumber: bpmNum,
    bpmCategory,
    estimatedBpm: `${bpmNum} BPM（${bpmCategory}）`,
    keyAndMode: String(parsed.keyAndMode || '未能明确判定调式'),
    vocalSummary: String(parsed.vocalSummary || '已完成人声与配器听辨'),
    frequencyBands: { low, mid, high },
    explosivenessScore: Math.max(
      20,
      Math.min(99, Math.round(Number(parsed.explosivenessScore) || 78))
    ),
    explosivenessReason: String(
      parsed.explosivenessReason || '高潮与铺垫段落具有明显动态反差'
    ),
    pumpScore: Math.max(15, Math.min(98, Math.round(Number(parsed.pumpScore) || 72))),
    pumpReason: String(parsed.pumpReason || '节拍推进稳健，具有明显舞曲律动感'),
    matchedGenreNames: Array.isArray(parsed.matchedGenreNames)
      ? parsed.matchedGenreNames.map(String).slice(0, 3)
      : ['高燃旋律电音'],
    academyInstrumentIds:
      academyInstrumentIds.length > 0
        ? academyInstrumentIds
        : ['kick-sub', 'supersaw-synth'],
    detectedInstruments: Array.isArray(parsed.detectedInstruments)
      ? parsed.detectedInstruments.map(String)
      : [],
    segments,
    studyMoments,
    structureTimeline,
    productionNotes: String(parsed.productionNotes || '已完成视频音频深度听觉分析。'),
    sunoReplicationPrompt: String(
      parsed.sunoReplicationPrompt ||
        `melodic EDM, ${bpmNum} BPM, euphoric supersaw drop, crisp punchy drums, cinematic contrast`
    ),
    sunoStructureTags: String(
      parsed.sunoStructureTags ||
        `[Intro: Atmospheric melodic setup]\n\n[Build-up: Accelerating snare roll and white noise riser]\n\n[Drop: Full energy ${bpmNum} BPM kick & wide synth lead]\n\n[Outro: Clean melodic fade out]`
    ),
  };
}
