import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Play } from 'lucide-react';
import { formatTime } from '../../audio/songAnalyzer';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { GeminiYoutubeAnalysis, SongSegmentType, YoutubeSegmentItem } from '../../types/edm';
import { InstrumentMiniIcon } from '../instruments/InstrumentMiniIcons';

interface YoutubeReportPanelProps {
  report: GeminiYoutubeAnalysis;
}

const SEGMENT_STYLES: Record<
  SongSegmentType,
  { stroke: string; bg: string; badge: string }
> = {
  'intro-breakdown': {
    stroke: '#64748B',
    bg: 'rgba(100, 116, 139, 0.16)',
    badge: '前奏/间奏',
  },
  buildup: {
    stroke: '#6EE7B7',
    bg: 'rgba(110, 231, 183, 0.16)',
    badge: '蓄力 Build-up',
  },
  drop: {
    stroke: '#10B981',
    bg: 'rgba(16, 185, 129, 0.22)',
    badge: '高潮 Drop',
  },
};

export const YoutubeReportPanel: React.FC<YoutubeReportPanelProps> = ({ report }) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [selectedSec, setSelectedSec] = useState<number>(0);
  const [hasJumped, setHasJumped] = useState<boolean>(false);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'style' | 'structure' | 'all' | null>(null);

  // Build stable embed URL with enablejsapi=1 + origin so postMessage seek works smoothly without reloading iframe
  const embedSrc = useMemo(() => {
    const params = new URLSearchParams({
      enablejsapi: '1',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
    });
    if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
      params.set('origin', window.location.origin);
    }
    return `https://www.youtube.com/embed/${report.videoId}?${params.toString()}`;
  }, [report.videoId]);

  const jumpToSec = (sec: number, segIdx?: number) => {
    const targetSec = Math.max(0, Math.round(sec));
    setSelectedSec(targetSec);
    setHasJumped(true);

    if (typeof segIdx === 'number') {
      setActiveSegmentIdx(segIdx);
    } else {
      const found = report.segments.findIndex(
        (s) => targetSec >= s.startSec && targetSec <= s.endSec
      );
      setActiveSegmentIdx(found >= 0 ? found : null);
    }

    // Send instant seekTo + playVideo commands via YouTube IFrame postMessage API (no reload flicker!)
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'seekTo', args: [targetSec, true] }),
        '*'
      );
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
        '*'
      );
    }
  };

  const getTimestampYoutubeUrl = (sec: number) =>
    `https://www.youtube.com/watch?v=${report.videoId}&t=${Math.max(0, Math.round(sec))}s`;

  // Build 64 visual energy bars derived from the structured segments
  const energyBars = useMemo(() => {
    const total = Math.max(1, report.durationSec);
    const bars: Array<{
      sec: number;
      height: number;
      type: SongSegmentType;
      segIdx: number;
      label: string;
    }> = [];

    for (let i = 0; i < 64; i++) {
      const sec = (i / 64) * total;
      let segIdx = report.segments.findIndex((s) => sec >= s.startSec && sec < s.endSec);
      if (segIdx < 0) segIdx = Math.max(0, report.segments.length - 1);
      const seg: YoutubeSegmentItem | undefined = report.segments[segIdx];
      const type: SongSegmentType = seg?.type || 'intro-breakdown';
      const baseEnergy = seg?.energy ?? 40;

      let height = baseEnergy;
      if (seg && seg.endSec > seg.startSec) {
        const localProgress = (sec - seg.startSec) / (seg.endSec - seg.startSec);
        if (type === 'buildup') {
          height = Math.max(24, baseEnergy * (0.62 + localProgress * 0.55));
        } else if (type === 'drop') {
          height = baseEnergy - (i % 2 === 0 ? 0 : 14) + Math.sin(i * 1.1) * 5;
        } else {
          height = baseEnergy + Math.sin(i * 0.9) * 8;
        }
      }

      bars.push({
        sec: Math.round(sec),
        height: Math.max(10, Math.min(98, Math.round(height))),
        type,
        segIdx,
        label: seg?.label || '',
      });
    }
    return bars;
  }, [report.segments, report.durationSec]);

  const handleCopy = async (text: string, target: 'style' | 'structure' | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // ignore
    }
  };

  const activeSegment =
    activeSegmentIdx !== null ? report.segments[activeSegmentIdx] : null;

  return (
    <div className="space-y-6">
      {/* 1. Header + Embedded Video + Interactive Click-to-Jump Energy Curve */}
      <div className="studio-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-[#34D399]">
                YouTube 互动拉片报告
              </span>
              {report.matchedGenreNames.map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-0.5 rounded-full text-[11px] bg-[#20242E] text-[#9AA3B2]"
                >
                  {g}
                </span>
              ))}
            </div>
            <h2 className="text-xl font-bold text-[#E8ECF2]">{report.trackGuess}</h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Mapped Academy Mini Instrument Icons */}
            {report.academyInstrumentIds.length > 0 && (
              <div className="hidden sm:flex items-center gap-1 mr-1">
                {report.academyInstrumentIds.map((instId) => (
                  <div
                    key={instId}
                    className="relative group w-8 h-8 rounded-lg bg-[#11141B] border border-white/[0.06] flex items-center justify-center hover:border-[#10B981]/45 theme-transition"
                  >
                    <InstrumentMiniIcon id={instId} className="w-[18px] h-[18px]" />
                    <span
                      role="tooltip"
                      className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150 absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[#13161D] border border-white/[0.12] text-[11px] text-[#E8ECF2] whitespace-nowrap shadow-xl z-40"
                    >
                      {INSTRUMENT_MAP[instId]?.name || instId}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <a
              href={getTimestampYoutubeUrl(selectedSec)}
              target="_blank"
              rel="noreferrer"
              className="btn-studio px-3.5 py-2 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 tabular-nums"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {hasJumped
                  ? `在 YouTube 空降 ${formatTime(selectedSec)}`
                  : '在 YouTube 打开'}
              </span>
            </a>
          </div>
        </div>

        {/* Player + Energy Curve Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Embedded YouTube Player (Instant postMessage seek for embeddable videos) */}
          <div className="lg:col-span-5 flex flex-col gap-2">
            <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#0F1115] aspect-video">
              <iframe
                ref={iframeRef}
                src={embedSrc}
                title="YouTube 拉片播放器"
                referrerPolicy="strict-origin-when-cross-origin"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
            <p className="text-[11px] text-[#9AA3B2] leading-snug">
              注：NCS / 独立电音等允许内嵌的视频可直接页内无缝空降；部分唱片公司官方 MV（如 Vevo）禁止第三方内嵌，可点右上角或下方按钮带精确秒数跳转 YouTube。
            </p>
          </div>

          {/* Interactive Energy Curve Panel */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-3 rounded-xl bg-[#11141B] border border-white/[0.06] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[13px] font-semibold text-[#E8ECF2]">
                  整曲能量起伏图（点击任意柱子或段落即可空降）
                </div>
                <div className="text-[11px] text-[#9AA3B2] mt-0.5 tabular-nums">
                  {hasJumped
                    ? `当前定位：${formatTime(selectedSec)}`
                    : `总时长约 ${formatTime(report.durationSec)} · 共识别 ${report.segments.length} 个结构段`}
                </div>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#9AA3B2]">
                {(['intro-breakdown', 'buildup', 'drop'] as SongSegmentType[]).map((t) => (
                  <span key={t} className="inline-flex items-center gap-1">
                    <span
                      className="w-2 h-2 rounded-sm"
                      style={{ backgroundColor: SEGMENT_STYLES[t].stroke }}
                    />
                    {SEGMENT_STYLES[t].badge}
                  </span>
                ))}
              </div>
            </div>

            {/* 64 Clickable Energy Bars */}
            <div className="h-32 sm:h-36 rounded-xl bg-[#0F1115] border border-white/[0.05] px-2.5 py-3 flex items-end gap-[2px] overflow-hidden">
              {energyBars.map((bar, idx) => {
                const isSelectedSeg = activeSegmentIdx === bar.segIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => jumpToSec(bar.sec, bar.segIdx)}
                    title={`空降 ${formatTime(bar.sec)} · ${bar.label}`}
                    className="flex-1 h-full flex items-end cursor-pointer group"
                  >
                    <span
                      className="w-full rounded-t-sm transition-all duration-150 group-hover:brightness-125"
                      style={{
                        height: `${bar.height}%`,
                        backgroundColor: SEGMENT_STYLES[bar.type].stroke,
                        opacity: isSelectedSeg ? 1 : bar.type === 'drop' ? 0.8 : 0.55,
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Active Segment Spotlight Tip + Exact Timestamp Deep Link */}
            {activeSegment ? (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#171A21] border border-[#10B981]/35 text-[12px] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-[#34D399] tabular-nums">
                    {formatTime(activeSegment.startSec)}–{formatTime(activeSegment.endSec)}{' '}
                    {activeSegment.label}
                  </span>
                  <span className="text-[#9AA3B2] ml-2">{activeSegment.tip}</span>
                </div>
                <a
                  href={getTimestampYoutubeUrl(activeSegment.startSec)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-studio shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-medium inline-flex items-center gap-1 tabular-nums"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>YouTube 空降 {formatTime(activeSegment.startSec)}</span>
                </a>
              </div>
            ) : (
              <div className="text-[11px] text-[#9AA3B2]">
                提示：点击任意能量柱或下方段落卡片即可精准定位播放（若视频禁内嵌，可点对应按钮直接带秒数跳转 YouTube）。
              </div>
            )}
          </div>
        </div>

        {/* Clickable Segment Jump List */}
        {report.segments.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {report.segments.map((seg, idx) => {
              const active = activeSegmentIdx === idx;
              const style = SEGMENT_STYLES[seg.type];
              return (
                <button
                  key={`${seg.startSec}-${idx}`}
                  type="button"
                  onClick={() => jumpToSec(seg.startSec, idx)}
                  className={`p-3 rounded-xl border text-left theme-transition cursor-pointer hover:border-[#10B981]/55 ${
                    active ? 'bg-[#10B981]/14 border-[#10B981]' : 'bg-[#12151C] border-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[12px] font-semibold truncate ${
                        active ? 'text-[#34D399]' : 'text-[#E8ECF2]'
                      }`}
                    >
                      {seg.label}
                    </span>
                    <span
                      className="text-[11px] font-medium tabular-nums shrink-0 inline-flex items-center gap-1"
                      style={{ color: active ? '#34D399' : style.stroke }}
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      {formatTime(seg.startSec)}–{formatTime(seg.endSec)}
                    </span>
                  </div>
                  {seg.tip && (
                    <p className="text-[11px] text-[#9AA3B2] mt-1 leading-snug line-clamp-2">
                      {seg.tip}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Core 4-Card Quantitative Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="studio-card p-5 space-y-2.5">
          <div className="text-[12px] text-[#9AA3B2]">听辨速度（BPM）</div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
              {report.bpmNumber}
            </span>
            <span className="text-[12px] text-[#9AA3B2]">拍/分钟</span>
          </div>
          <div className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/14 text-[#34D399]">
            {report.bpmCategory}
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">{report.keyAndMode}</p>
        </div>

        <div className="studio-card p-5 space-y-3">
          <div className="text-[12px] text-[#9AA3B2]">三频听感占比</div>
          <div className="space-y-2.5 pt-1">
            {[
              { label: '低频（底鼓/Sub）', val: report.frequencyBands.low, color: '#10B981' },
              { label: '中频（人声/主音）', val: report.frequencyBands.mid, color: '#34D399' },
              { label: '高频（扫频/亮度）', val: report.frequencyBands.high, color: '#64748B' },
            ].map((band) => (
              <div key={band.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#E8ECF2]/90">{band.label}</span>
                  <span className="font-semibold tabular-nums text-[#E8ECF2]">{band.val}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                  <div
                    className="h-full rounded-full theme-transition"
                    style={{ width: `${band.val}%`, backgroundColor: band.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="studio-card p-5 space-y-2.5">
          <div className="text-[12px] text-[#9AA3B2]">反差与爆发力评分</div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
              {report.explosivenessScore}
            </span>
            <span className="text-[12px] text-[#9AA3B2] tabular-nums">/ 100</span>
          </div>
          <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#10B981]"
              style={{ width: `${report.explosivenessScore}%` }}
            />
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">
            {report.explosivenessReason}
          </p>
        </div>

        <div className="studio-card p-5 space-y-2.5">
          <div className="text-[12px] text-[#9AA3B2]">侧链 / 律动泵感指标</div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
              {report.pumpScore}
            </span>
            <span className="text-[12px] text-[#9AA3B2] tabular-nums">/ 100</span>
          </div>
          <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#10B981]"
              style={{ width: `${report.pumpScore}%` }}
            />
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">{report.pumpReason}</p>
        </div>
      </div>

      {/* 3. "重点听哪几秒" Actionable Beginner Study Moments */}
      {report.studyMoments.length > 0 && (
        <div className="studio-card p-6 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#E8ECF2]">
              零基础实战偷师：这首歌最该重点听哪几秒？
            </h3>
            <p className="text-[12px] text-[#9AA3B2] mt-0.5">
              点按钮可在页内空降定位；若原视频禁内嵌，也可点右侧外链图标直接带精确秒数在 YouTube 播放
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {report.studyMoments.map((m, i) => (
              <div
                key={`${m.timeRange}-${i}`}
                className="p-4 rounded-2xl bg-[#12151C] border border-white/[0.06] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => jumpToSec(m.startSec)}
                      className="btn-studio inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[12px] font-medium tabular-nums cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>空降 {m.timeRange}</span>
                    </button>

                    <a
                      href={getTimestampYoutubeUrl(m.startSec)}
                      target="_blank"
                      rel="noreferrer"
                      title={`在 YouTube 直接从 ${formatTime(m.startSec)} 开始播放`}
                      className="btn-studio p-1.5 rounded-xl inline-flex items-center justify-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <div className="text-[14px] font-bold text-[#E8ECF2]">{m.title}</div>
                  <p className="text-[12px] text-[#9AA3B2] leading-relaxed">{m.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Vocals + Instruments + Production Summary + Dual Suno Prompts */}
      <div className="studio-card-high p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {report.vocalSummary && (
            <div className="p-4 rounded-xl bg-[#171A21] border border-white/[0.06]">
              <div className="text-[11px] text-[#9AA3B2]">人声与歌词分析</div>
              <p className="text-[13px] text-[#E8ECF2]/90 mt-1.5 leading-relaxed">
                {report.vocalSummary}
              </p>
            </div>
          )}

          <div className="p-4 rounded-xl bg-[#171A21] border border-white/[0.06]">
            <div className="text-[11px] text-[#9AA3B2]">核心乐器与音色清单</div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {report.detectedInstruments.map((inst) => (
                <span
                  key={inst}
                  className="px-2.5 py-0.5 rounded-full text-[12px] bg-[#20242E] text-[#E8ECF2]/85"
                >
                  {inst}
                </span>
              ))}
            </div>
          </div>
        </div>

        <p className="text-[14px] text-[#E8ECF2] leading-relaxed bg-[#13161D] p-4 rounded-xl border border-white/[0.06]">
          <strong className="font-semibold">编曲总评：</strong>
          {report.productionNotes}
        </p>

        {/* Suno Style Prompt + Structure Tags */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#E8ECF2]">
                Suno 英文风格提示词（Style Prompt）
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(report.sunoReplicationPrompt, 'style')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[12px] font-medium cursor-pointer ${
                  copiedTarget === 'style' ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                {copiedTarget === 'style' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>复制</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[12px] font-mono text-[#9AA3B2] leading-relaxed select-all">
              {report.sunoReplicationPrompt}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#E8ECF2]">
                Suno 分段结构标签（Custom Structure）
              </span>
              <button
                type="button"
                onClick={() => void handleCopy(report.sunoStructureTags, 'structure')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[12px] font-medium cursor-pointer ${
                  copiedTarget === 'structure' ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                {copiedTarget === 'structure' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>复制</span>
                  </>
                )}
              </button>
            </div>
            <pre className="text-[12px] font-mono text-[#9AA3B2] leading-relaxed whitespace-pre-wrap select-all max-h-40 overflow-y-auto">
              {report.sunoStructureTags}
            </pre>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            void handleCopy(
              `=== Style Prompt ===\n${report.sunoReplicationPrompt}\n\n=== Structure ===\n${report.sunoStructureTags}`,
              'all'
            )
          }
          className={`w-full py-2.5 px-4 rounded-xl text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer ${
            copiedTarget === 'all' ? 'btn-studio-active' : 'btn-studio'
          }`}
        >
          {copiedTarget === 'all' ? (
            <>
              <Check className="w-4 h-4" />
              <span>已复制全套复刻提示词与结构标签</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>一键复制全套复刻提示词与结构标签</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
