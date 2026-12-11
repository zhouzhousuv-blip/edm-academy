import { GeminiDeepAnalysis } from '../types/edm';

const STORAGE_KEY = 'melodic_edm_academy_gemini_key';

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

export async function runGeminiAudioDeepAnalysis(
  file: File,
  apiKey: string
): Promise<GeminiDeepAnalysis> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('请先输入有效的 Gemini API Key。');
  }

  // Guard size for browser inlineData (18 MB)
  if (file.size > 18 * 1024 * 1024) {
    throw new Error('音频文件超过 18MB，建议上传较短片段或压缩后的 MP3 再进行 AI 深度听歌。');
  }

  const base64Audio = arrayBufferToBase64(await file.arrayBuffer());
  const mimeType =
    file.type && file.type.startsWith('audio/')
      ? file.type
      : file.name.toLowerCase().endsWith('.wav')
        ? 'audio/wav'
        : file.name.toLowerCase().endsWith('.m4a')
          ? 'audio/mp4'
          : 'audio/mpeg';

  const prompt = `你是一位面向零乐理新手的旋律电音制作导师。请仔细聆听这段音频，并以严格 JSON 格式输出以下字段（全部使用通俗易懂的简体中文，除 sunoReplicationPrompt 用英文）：
{
  "keyAndMode": "例如：F# 小调（Minor），听感冷冽深邃",
  "detectedInstruments": ["大混响钢琴", "超锯齿合成器", "..."],
  "structureTimeline": ["0:00–0:28 前奏 Intro：孤冷钢琴铺垫", "0:28–0:44 蓄力 Build-up：军鼓滚奏与白噪声攀升", "..."],
  "productionNotes": "一段 80-120 字的大白话制作拆解，解释这首歌为什么燃、最值得学习的编曲技巧。",
  "sunoReplicationPrompt": "A concise comma-separated pure instrumental English Suno style prompt replicating this track's exact vibe, BPM, key feel, instruments and drop energy, no vocals."
}
只返回纯 JSON，不要包裹 Markdown 代码块。`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    trimmedKey
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Audio,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini 接口返回错误 (${res.status})：${errText.slice(0, 160) || '请检查 API Key 权限或网络'}`);
  }

  const json = await res.json();
  const rawText: string | undefined =
    json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini 未返回有效分析文本，请稍后重试。');
  }

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as Partial<GeminiDeepAnalysis>;

  return {
    keyAndMode: parsed.keyAndMode || '未能明确判定调式',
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
