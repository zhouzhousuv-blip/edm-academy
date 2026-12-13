import React, { useMemo } from 'react';
import { ArrowLeftRight, Flame, MicOff, Pause, Play, Scale } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import {
  formatTime,
  generateComparisonInsights,
  getDropComparisonWindow,
} from '../../audio/songAnalyzer';
import { VocalReducerSettings } from '../../audio/vocalReducer';
import { AnalyzedTrackEntry, AnalyzerTrackSlot, PlaybackState, SongSegmentType } from '../../types/edm';
import { SEGMENT_PALETTE, SegmentStrip } from './SegmentStrip';
import { WaveformCanvas } from './WaveformCanvas';

export type DualAlignMode = 'time' | 'progress';

interface DualComparisonViewProps {
  trackA: AnalyzedTrackEntry;
  trackB: AnalyzedTrackEntry;
  activeSlot: AnalyzerTrackSlot;
  alignMode: DualAlignMode;
  onChangeAlignMode: (mode: DualAlignMode) => void;
  dropAlign: boolean;
  onToggleDropAlign: () => void;
  loudnessMatch: boolean;
  onToggleLoudnessMatch: () => void;
  vocalSettings: VocalReducerSettings;
  onChangeVocalSettings: (next: VocalReducerSettings) => void;
  canRunAiStems: boolean;
  playback: PlaybackState;
  onPlaySlotAt: (slot: AnalyzerTrackSlot, sec: number) => void;
  onTogglePlayPause: () => void;
  onSwitchSlot: () => void;
}

const TRACK_A_COLOR = '#10B981'; // Mint Green
const TRACK_B_COLOR = '#F59E0B'; // Amber Yellow

function formatSignedDelta(delta: number, unit: string): string {
  if (delta === 0) return `持平`;
  return `${delta > 0 ? '+' : ''}${delta}${unit}`;
}

export const DualComparisonView: React.FC<DualComparisonViewProps> = ({
  trackA,
  trackB,
  activeSlot,
  alignMode,
  onChangeAlignMode,
  dropAlign,
  onToggleDropAlign,
  loudnessMatch,
  onToggleLoudnessMatch,
  vocalSettings,
  onChangeVocalSettings,
  canRunAiStems,
  playback,
  onPlaySlotAt,
  onTogglePlayPause,
  onSwitchSlot,
}) => {
  const reportA = trackA.report;
  const reportB = trackB.report;

  const isAnalyzerPlaying = playback.isPlaying && playback.sourceKind === 'analyzer';
  const isPlayingA = playback.sourceKind === 'analyzer' && playback.sourceId === 'analyzer-A';
  const isPlayingB = playback.sourceKind === 'analyzer' && playback.sourceId === 'analyzer-B';

  const sharedDurationSec = useMemo(
    () => Math.max(reportA.durationSec, reportB.durationSec),
    [reportA.durationSec, reportB.durationSec]
  );

  const dropWindowA = useMemo(() => getDropComparisonWindow(reportA), [reportA]);
  const dropWindowB = useMemo(() => getDropComparisonWindow(reportB), [reportB]);

  const insights = useMemo(
    () => generateComparisonInsights(reportA, reportB),
    [reportA, reportB]
  );

  const loudnessComp = audioEngine.getAnalyzerLoudnessCompensation();

  // Delta metrics (B relative to A)
  const bpmDelta = reportB.bpm - reportA.bpm;
  const dropDelta =
    reportA.firstDropSec !== null && reportB.firstDropSec !== null
      ? Math.round(reportB.firstDropSec - reportA.firstDropSec)
      : null;
  const expDelta = reportB.explosivenessScore - reportA.explosivenessScore;
  const pumpDelta = reportB.pumpScore - reportA.pumpScore;

  // Concise bottom analysis copy for each of the 4 core metric cards
  const bpmNote =
    Math.abs(bpmDelta) <= 3
      ? `两首速度接近，同属「${reportA.bpmCategory.split('（')[0]}」区间`
      : bpmDelta > 0
        ? `B 节奏更快，${reportA.bpmCategory.split('（')[0]} → ${reportB.bpmCategory.split('（')[0]}`
        : `A 节奏更快，${reportA.bpmCategory.split('（')[0]} → ${reportB.bpmCategory.split('（')[0]}`;

  const dropNote =
    dropDelta === null
      ? `全曲高潮区数量：A ${reportA.dropCount} 段 / B ${reportB.dropCount} 段`
      : dropDelta < 0
        ? `B 提前 ${Math.abs(dropDelta)} 秒进高潮（高潮段数：${reportA.dropCount} vs ${reportB.dropCount}）`
        : dropDelta > 0
          ? `A 提前 ${dropDelta} 秒进高潮（高潮段数：${reportA.dropCount} vs ${reportB.dropCount}）`
          : `两首首段 Drop 进点同步（高潮段数：${reportA.dropCount} vs ${reportB.dropCount}）`;

  const expNote = `静动响度反差 ${reportA.dynamicContrastDb} dB vs ${reportB.dynamicContrastDb} dB，${
    Math.abs(expDelta) <= 4
      ? '爆发冲击力相近'
      : expDelta > 0
        ? 'B 高潮落差更强'
        : 'A 高潮落差更强'
  }`;

  const pumpNote = `均响 ${reportA.avgRmsDb} dB vs ${reportB.avgRmsDb} dB，${
    Math.abs(pumpDelta) <= 5
      ? '侧链呼吸弹性相近'
      : pumpDelta > 0
        ? 'B 律动嗡吸感更明显'
        : 'A 律动嗡吸感更明显'
  }`;

  return (
    <div className="space-y-6">
      {/* === 1. MIRRORED SANDWICH WAVEFORM + SINGLE-ROW A/B CONTROL BAR === */}
      <div className="studio-card p-5 sm:p-6 space-y-4">
        {/* Header: Title + Live Active Segment + View Alignment Switch */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#E8ECF2]">
              双曲镜像 A/B 波形对比
            </h2>
            <p className="text-[12px] text-[#9AA3B2] mt-0.5">
              上下两条波形紧贴对齐，点击任意曲目色条或波形立即跳播
              <span className="hidden sm:inline">
                ；按{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-[#20242E] text-[#E8ECF2] text-[10px] border border-white/10">
                  Tab
                </kbd>{' '}
                键可在 A/B 间盲切对比
              </span>
              。
            </p>
          </div>

          {/* View Alignment Segmented Control */}
          <div
            role="tablist"
            aria-label="波形时间对齐方式"
            className="relative inline-grid grid-cols-2 p-1 rounded-xl bg-[#13161D] border border-white/[0.08] shrink-0 self-start"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-[#10B981] transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
                alignMode === 'progress' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              role="tab"
              aria-selected={alignMode === 'time'}
              onClick={() => onChangeAlignMode('time')}
              className={`relative z-10 px-3 py-1.5 rounded-lg text-[11px] sm:text-[12px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                alignMode === 'time'
                  ? 'text-[#0F1115] font-semibold'
                  : 'text-[#9AA3B2] hover:text-[#34D399]'
              }`}
            >
              按真实时间对齐
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={alignMode === 'progress'}
              onClick={() => onChangeAlignMode('progress')}
              className={`relative z-10 px-3 py-1.5 rounded-lg text-[11px] sm:text-[12px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                alignMode === 'progress'
                  ? 'text-[#0F1115] font-semibold'
                  : 'text-[#9AA3B2] hover:text-[#34D399]'
              }`}
            >
              按全曲进度缩放对齐
            </button>
          </div>
        </div>

        {/* Segment Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9AA3B2]">
          <div className="flex flex-wrap items-center gap-4">
            {(['intro-breakdown', 'buildup', 'drop'] as SongSegmentType[]).map((type) => (
              <div key={type} className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: SEGMENT_PALETTE[type].stroke }}
                />
                <span>{SEGMENT_PALETTE[type].badge}</span>
              </div>
            ))}
          </div>
          {alignMode === 'time' && (
            <span className="tabular-nums text-[11px] text-[#9AA3B2]">
              满宽基准：{formatTime(sharedDurationSec)}
            </span>
          )}
        </div>

        {/* === 4-LAYER MIRRORED SANDWICH WAVEFORM STACK === */}
        <div className="space-y-1.5">
          {/* Layer 1: Track A Compact Segment Strip (24px) */}
          <div className="flex items-center gap-0">
            <div className="w-7 sm:w-8 shrink-0 flex items-center justify-center text-[10px] font-bold text-[#34D399]">
              A
            </div>
            <div className="flex-1 min-w-0">
              <SegmentStrip
                segments={reportA.segments}
                trackDurationSec={reportA.durationSec}
                displayDurationSec={alignMode === 'time' ? sharedDurationSec : reportA.durationSec}
                currentTimeSec={isPlayingA ? playback.currentTimeSec : 0}
                isTrackActive={isPlayingA}
                compact
                tooltipPlacement="top"
                onSelectSegment={(seg) => onPlaySlotAt('A', seg.startSec)}
              />
            </div>
          </div>

          {/* Layers 2 & 3: Track A + Track B Directly Adjacent Mirrored Waveforms */}
          <div className="rounded-xl overflow-hidden border border-white/[0.1] divide-y divide-white/[0.1]">
            {/* Layer 2: Track A Energy Waveform */}
            <WaveformCanvas
              report={reportA}
              displayDurationSec={alignMode === 'time' ? sharedDurationSec : reportA.durationSec}
              currentTimeSec={isPlayingA ? playback.currentTimeSec : 0}
              isTrackActive={isPlayingA}
              identityBadge={{ label: 'A', color: TRACK_A_COLOR }}
              highlightRange={
                dropAlign
                  ? { startSec: dropWindowA.startSec, endSec: dropWindowA.endSec }
                  : null
              }
              heightClassName="h-24 sm:h-28"
              onSeek={(sec) => onPlaySlotAt('A', sec)}
            />

            {/* Layer 3: Track B Energy Waveform */}
            <WaveformCanvas
              report={reportB}
              displayDurationSec={alignMode === 'time' ? sharedDurationSec : reportB.durationSec}
              currentTimeSec={isPlayingB ? playback.currentTimeSec : 0}
              isTrackActive={isPlayingB}
              identityBadge={{ label: 'B', color: TRACK_B_COLOR }}
              highlightRange={
                dropAlign
                  ? { startSec: dropWindowB.startSec, endSec: dropWindowB.endSec }
                  : null
              }
              heightClassName="h-24 sm:h-28"
              onSeek={(sec) => onPlaySlotAt('B', sec)}
            />
          </div>

          {/* Layer 4: Track B Compact Segment Strip (24px) */}
          <div className="flex items-center gap-0">
            <div className="w-7 sm:w-8 shrink-0 flex items-center justify-center text-[10px] font-bold text-[#F59E0B]">
              B
            </div>
            <div className="flex-1 min-w-0">
              <SegmentStrip
                segments={reportB.segments}
                trackDurationSec={reportB.durationSec}
                displayDurationSec={alignMode === 'time' ? sharedDurationSec : reportB.durationSec}
                currentTimeSec={isPlayingB ? playback.currentTimeSec : 0}
                isTrackActive={isPlayingB}
                compact
                tooltipPlacement="bottom"
                onSelectSegment={(seg) => onPlaySlotAt('B', seg.startSec)}
              />
            </div>
          </div>
        </div>

        {/* === SINGLE-ROW A/B COMPARISON CONTROL BAR === */}
        <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-2.5">
          {/* Play / Pause */}
          <button
            type="button"
            onClick={onTogglePlayPause}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] sm:text-[13px] font-medium cursor-pointer ${
              isAnalyzerPlaying ? 'btn-studio-active' : 'btn-studio'
            }`}
          >
            {isAnalyzerPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>
                  暂停<span className="hidden sm:inline">（空格）</span>
                </span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>播放曲目 {activeSlot}</span>
              </>
            )}
          </button>

          {/* A / B Instant Switch */}
          <button
            type="button"
            onClick={onSwitchSlot}
            className="btn-studio inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] sm:text-[13px] font-medium cursor-pointer"
            title="在曲目 A 与曲目 B 间无缝秒切"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>切换曲目</span>
            <span className="inline-flex items-center gap-1 ml-0.5">
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-bold theme-transition"
                style={{
                  backgroundColor:
                    activeSlot === 'A' ? TRACK_A_COLOR : 'rgba(255, 255, 255, 0.08)',
                  color: activeSlot === 'A' ? '#0F1115' : '#9AA3B2',
                }}
              >
                A
              </span>
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-bold theme-transition"
                style={{
                  backgroundColor:
                    activeSlot === 'B' ? TRACK_B_COLOR : 'rgba(255, 255, 255, 0.08)',
                  color: activeSlot === 'B' ? '#0F1115' : '#9AA3B2',
                }}
              >
                B
              </span>
            </span>
          </button>

          {/* Drop-to-Drop Alignment Toggle */}
          <button
            type="button"
            aria-pressed={dropAlign}
            onClick={onToggleDropAlign}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer ${
              dropAlign ? 'btn-studio-active' : 'btn-studio'
            }`}
            title="锁定两首歌各自第一段 Drop 前 4 秒 → Drop 爆发段，切歌直接冲进高潮对比"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>高潮对齐对比</span>
          </button>

          {/* Auto Loudness Matching Toggle */}
          <button
            type="button"
            aria-pressed={loudnessMatch}
            onClick={onToggleLoudnessMatch}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer ${
              loudnessMatch ? 'btn-studio-active' : 'btn-studio'
            }`}
            title="测算两首歌平均 RMS 响度并自动施加 Gain 补偿，拉齐到同一响度基线对比"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>响度自动拉平</span>
            {loudnessMatch && (
              <span className="text-[10px] tabular-nums opacity-85">
                (A {loudnessComp.dbA >= 0 ? '+' : ''}
                {loudnessComp.dbA}dB / B {loudnessComp.dbB >= 0 ? '+' : ''}
                {loudnessComp.dbB}dB)
              </span>
            )}
          </button>

          {/* Real-Time Kick-Protecting Vocal Reducer (applies live to active A or B track) */}
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              aria-pressed={vocalSettings.enabled}
              onClick={() =>
                onChangeVocalSettings({
                  ...vocalSettings,
                  enabled: !vocalSettings.enabled,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer ${
                vocalSettings.enabled ? 'btn-studio-active' : 'btn-studio'
              }`}
              title="护底鼓实时分频弱化人声（Mid-Side 850Hz / 2600Hz），对当前播放的 A 或 B 即时生效"
            >
              <MicOff className="w-3.5 h-3.5" />
              <span>弱化人声</span>
            </button>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#12151C] border border-white/[0.06]">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={vocalSettings.strength}
                onChange={(e) =>
                  onChangeVocalSettings({
                    enabled: true,
                    strength: Number(e.target.value),
                  })
                }
                aria-label="双曲对比弱化人声强度"
                className="studio-slider w-16 sm:w-20"
              />
              <span className="text-[11px] text-[#9AA3B2] tabular-nums w-7 text-right">
                {vocalSettings.strength}%
              </span>
            </div>
          </div>
        </div>

        {/* Subtle Contextual Hints for Dual Mode */}
        {(canRunAiStems ||
          (vocalSettings.enabled &&
            (activeSlot === 'A' ? reportA.channels : reportB.channels) === 1)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9AA3B2]">
            {canRunAiStems && (
              <span>双曲对比采用护底鼓实时弱化人声；切回单曲模式可使用 AI 四轨分离。</span>
            )}
            {vocalSettings.enabled &&
              (activeSlot === 'A' ? reportA.channels : reportB.channels) === 1 && (
                <span className="text-[#F59E0B]/90">
                  当前曲目 {activeSlot} 为单声道，已自动仅做中频人声衰减，立体声原曲效果更佳。
                </span>
              )}
          </div>
        )}
      </div>

      {/* === 2. MERGED COMPARISON METRICS CARDS (Clean Color-Coded Values + Baseline Delta + Plain Analysis) === */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: BPM */}
        <div className="studio-card p-5 flex flex-col justify-between gap-2.5">
          <div className="text-[12px] text-[#9AA3B2]">实测速度（BPM）</div>
          <div className="flex items-baseline flex-wrap gap-x-2 gap-y-1">
            <span className="text-3xl font-bold text-[#34D399] tabular-nums">
              {reportA.bpm}
            </span>
            <span className="text-[15px] text-white/20">/</span>
            <span className="text-3xl font-bold text-[#F59E0B] tabular-nums">
              {reportB.bpm}
            </span>
            <span className="text-[12px] font-medium text-[#9AA3B2] tabular-nums whitespace-nowrap ml-1">
              {formatSignedDelta(bpmDelta, ' BPM')}
            </span>
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">{bpmNote}</p>
        </div>

        {/* Card 2: First Drop Entry */}
        <div className="studio-card p-5 flex flex-col justify-between gap-2.5">
          <div className="text-[12px] text-[#9AA3B2]">首段 Drop 进点</div>
          <div className="flex items-baseline flex-wrap gap-x-2 gap-y-1">
            <span className="text-3xl font-bold text-[#34D399] tabular-nums">
              {reportA.firstDropSec !== null ? formatTime(reportA.firstDropSec) : '--'}
            </span>
            <span className="text-[15px] text-white/20">/</span>
            <span className="text-3xl font-bold text-[#F59E0B] tabular-nums">
              {reportB.firstDropSec !== null ? formatTime(reportB.firstDropSec) : '--'}
            </span>
            {dropDelta !== null && (
              <span className="text-[12px] font-medium text-[#9AA3B2] tabular-nums whitespace-nowrap ml-1">
                {formatSignedDelta(dropDelta, 's')}
              </span>
            )}
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">{dropNote}</p>
        </div>

        {/* Card 3: Explosiveness / Contrast Score */}
        <div className="studio-card p-5 flex flex-col justify-between gap-2.5">
          <div className="text-[12px] text-[#9AA3B2]">高潮爆发力反差分</div>
          <div className="flex items-baseline flex-wrap gap-x-2 gap-y-1">
            <span className="text-3xl font-bold text-[#34D399] tabular-nums">
              {reportA.explosivenessScore}
            </span>
            <span className="text-[15px] text-white/20">/</span>
            <span className="text-3xl font-bold text-[#F59E0B] tabular-nums">
              {reportB.explosivenessScore}
            </span>
            <span className="text-[12px] font-medium text-[#9AA3B2] tabular-nums whitespace-nowrap ml-1">
              {formatSignedDelta(expDelta, ' 分')}
            </span>
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">{expNote}</p>
        </div>

        {/* Card 4: Sidechain Pump Score */}
        <div className="studio-card p-5 flex flex-col justify-between gap-2.5">
          <div className="text-[12px] text-[#9AA3B2]">侧链律动泵感</div>
          <div className="flex items-baseline flex-wrap gap-x-2 gap-y-1">
            <span className="text-3xl font-bold text-[#34D399] tabular-nums">
              {reportA.pumpScore}
            </span>
            <span className="text-[15px] text-white/20">/</span>
            <span className="text-3xl font-bold text-[#F59E0B] tabular-nums">
              {reportB.pumpScore}
            </span>
            <span className="text-[12px] font-medium text-[#9AA3B2] tabular-nums whitespace-nowrap ml-1">
              {formatSignedDelta(pumpDelta, ' 分')}
            </span>
          </div>
          <p className="text-[12px] text-[#9AA3B2] leading-snug">{pumpNote}</p>
        </div>
      </div>

      {/* === 3. MERGED 3-BAND DUAL-BAR CHART + PLAIN-LANGUAGE COMPARISON DIAGNOSIS === */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 5 Cols: 3-Band Overlaid Energy Comparison (Green A + Amber B on shared track) */}
        <div className="lg:col-span-5 studio-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-[#E8ECF2]">三频能量对比（FFT）</h3>
            <div className="flex items-center gap-3 text-[11px] text-[#9AA3B2]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" />
                <span>曲目 A</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
                <span>曲目 B</span>
              </span>
            </div>
          </div>

          <div className="space-y-4 pt-1">
            {[
              {
                label: '低频（底鼓 / 超低音）',
                a: reportA.frequencyBands.low,
                b: reportB.frequencyBands.low,
              },
              {
                label: '中频（钢琴 / 吉他 / 主音）',
                a: reportA.frequencyBands.mid,
                b: reportB.frequencyBands.mid,
              },
              {
                label: '高频（扫频 / 泛音亮度）',
                a: reportA.frequencyBands.high,
                b: reportB.frequencyBands.high,
              },
            ].map((band) => {
              const diff = band.b - band.a;
              const aIsLonger = band.a >= band.b;
              return (
                <div key={band.label} className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[#E8ECF2]/90 font-medium">{band.label}</span>
                    <span className="text-[11px] tabular-nums text-[#9AA3B2]">
                      <span className="text-[#34D399] font-semibold">A {band.a}%</span>
                      <span className="mx-1.5 text-white/20">vs</span>
                      <span className="text-[#F59E0B] font-semibold">B {band.b}%</span>
                      <span className="ml-1.5 text-[10px]">
                        ({diff === 0 ? '持平' : `${diff > 0 ? '+' : ''}${diff}%`})
                      </span>
                    </span>
                  </div>
                  {/* Single Overlaid Bar Track: pure solid colors, rounded caps, no blending or divider line */}
                  <div className="relative h-2.5 rounded-full bg-[#0F1115] overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full theme-transition"
                      style={{
                        width: `${aIsLonger ? band.a : band.b}%`,
                        backgroundColor: aIsLonger ? TRACK_A_COLOR : TRACK_B_COLOR,
                      }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 rounded-full theme-transition"
                      style={{
                        width: `${aIsLonger ? band.b : band.a}%`,
                        backgroundColor: aIsLonger ? TRACK_B_COLOR : TRACK_A_COLOR,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 7 Cols: Plain-Language 3-Point Comparison Diagnosis Card */}
        <div className="lg:col-span-7 studio-card-high p-6 space-y-4">
          <div>
            <h3 className="text-[15px] font-bold text-[#E8ECF2]">白话对比诊断结论</h3>
            <p className="text-[12px] text-[#9AA3B2] mt-0.5">
              基于两首曲目的实测 BPM、三频频谱与动态反差自动提炼
            </p>
          </div>

          <ul className="space-y-3">
            {insights.map((line, idx) => (
              <li
                key={idx}
                className="p-3.5 rounded-xl bg-[#13161D] border border-white/[0.06] text-[13px] text-[#E8ECF2]/90 leading-relaxed flex items-start gap-3"
              >
                <span className="w-5 h-5 rounded-full bg-[#20242E] text-[#34D399] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
