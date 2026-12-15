import React, { useEffect, useMemo, useState } from 'react';
import { getLabTimelineProgress, LabPlayMode, LabTimelinePhase } from '../../audio/labEngine';
import { LabGenreDraft, LabStepId } from '../../data/labPresets';

export type LabTimelineSectionClick = 'intro' | 'buildup' | 'breath' | 'drop';

interface LabTimelineWaveformProps {
  draft: LabGenreDraft;
  activeStep: LabStepId;
  playMode: LabPlayMode;
  isPlaying: boolean;
  activePhase: LabTimelinePhase;
  onPlaySection: (section: LabTimelineSectionClick) => void;
}

const TOTAL_BARS = 64; // 8 bars * 8 visual slices per bar (Intro: 0..15, Build-up: 16..31, Drop: 32..63)

export const LabTimelineWaveform: React.FC<LabTimelineWaveformProps> = ({
  draft,
  activeStep,
  playMode,
  isPlaying,
  activePhase,
  onPlaySection,
}) => {
  const [playheadRatio, setPlayheadRatio] = useState<number>(0);

  // Smooth 60fps playhead tracking driven directly by Tone.Transport.ticks
  useEffect(() => {
    if (!isPlaying || playMode === 'idle') {
      if (playMode === 'idle') {
        setPlayheadRatio(0);
      }
      return;
    }

    let rafId: number | null = null;
    const update = () => {
      const { mode, ratio } = getLabTimelineProgress();
      if (mode === 'step-loop') {
        // Loop playhead exclusively within the Drop half (50% -> 100%)
        setPlayheadRatio(0.5 + ratio * 0.5);
      } else if (mode === 'full-8bar') {
        setPlayheadRatio(ratio);
      }
      rafId = requestAnimationFrame(update);
    };
    rafId = requestAnimationFrame(update);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, playMode]);

  // Compute live Drop fullness factor (0.16..1.0) so waveform bars breathe with enabled layers & notes
  const { dropEnergyScale, sidechainPump, riserBoost, preDropSilence, activeLayerCount } =
    useMemo(() => {
      const drumHits =
        draft.drums.kick.filter(Boolean).length +
        draft.drums.snare.filter(Boolean).length +
        draft.drums.clap.filter(Boolean).length * 0.7 +
        draft.drums.chat.filter(Boolean).length * 0.4 +
        draft.drums.ohat.filter(Boolean).length * 0.6;
      const drumDensity = Math.min(1, drumHits / 11);
      const melodyDensity = Math.min(1, draft.melody.filter((n) => n !== null).length / 10);

      const preDropSilence = draft.layers.preDropSilence ?? true;

      if (playMode !== 'full-8bar' && activeStep === 'drums') {
        return {
          dropEnergyScale: 0.28 + drumDensity * 0.44,
          sidechainPump: false,
          riserBoost: draft.layers.riser,
          preDropSilence,
          activeLayerCount: 1,
        };
      }

      if (playMode !== 'full-8bar' && activeStep === 'melody') {
        return {
          dropEnergyScale: 0.55 + drumDensity * 0.18 + melodyDensity * 0.22,
          sidechainPump: true,
          riserBoost: draft.layers.riser,
          preDropSilence,
          activeLayerCount: 4,
        };
      }

      // Step 3 (Drop Assembly) or Full 8-bar showcase: directly reflects the 5 loop layer switches
      let energy = 0.12;
      let count = 0;
      if (draft.layers.drums) {
        energy += 0.2 + drumDensity * 0.08;
        count++;
      }
      if (draft.layers.lead) {
        energy += 0.16 + melodyDensity * 0.08;
        count++;
      }
      if (draft.layers.bass) {
        energy += 0.18;
        count++;
      }
      if (draft.layers.pad) {
        energy += 0.14;
        count++;
      }
      if (draft.layers.sidechain) {
        energy += 0.08;
        count++;
      }

      return {
        dropEnergyScale: Math.min(1, energy),
        sidechainPump: draft.layers.sidechain,
        riserBoost: draft.layers.riser,
        preDropSilence,
        activeLayerCount: count,
      };
    }, [draft, activeStep, playMode]);

  const bars = useMemo(() => {
    const list: Array<{
      index: number;
      ratio: number;
      phase: 'intro' | 'buildup' | 'drop';
      isBreathGap?: boolean;
      height: number;
      color: string;
    }> = [];

    for (let i = 0; i < TOTAL_BARS; i++) {
      const ratio = i / TOTAL_BARS;
      if (i < 16) {
        // Bars 1–2: Intro (gentle low-passed pad + soft melody)
        const melodyCell = draft.melody[i] !== null;
        const height = 18 + (melodyCell ? 14 : 4) + Math.abs(Math.sin(i * 0.75)) * 8;
        list.push({ index: i, ratio, phase: 'intro', height, color: '#64748B' });
      } else if (i < 32) {
        // Bars 3–4: Build-up (accelerating snare roll + optional riser sweep + visibly carved breath gap)
        if (preDropSilence && i >= 30) {
          // Carve 2 visual slices (~3.1% width) so the Pre-Drop Silence vacuum is unmistakably legible
          list.push({
            index: i,
            ratio,
            phase: 'buildup',
            isBreathGap: true,
            height: 0,
            color: 'transparent',
          });
        } else {
          const denom = preDropSilence ? 13 : 15;
          const t = Math.min(1, (i - 16) / denom);
          const riserLift = riserBoost ? t * 46 : t * 26;
          const snarePulse = i >= 24 ? (i % 2 === 0 ? 10 : 4) : i % 4 === 0 ? 10 : 0;
          const height = Math.min(86, 22 + riserLift + snarePulse);
          list.push({ index: i, ratio, phase: 'buildup', height, color: '#6EE7B7' });
        }
      } else {
        // Bars 5–8: Drop (2-bar loop repeated twice -> 32 visual slices, 16 per 2-bar cycle)
        const localIdx = (i - 32) % 16; // aligns with 16 eighth-note slots across 2 bars
        const drumIdx = (localIdx * 2) % 16;
        const hasKick = draft.drums.kick[drumIdx];
        const hasSnare = draft.drums.snare[drumIdx];
        const hasMelody = draft.melody[localIdx] !== null;

        let baseShape = 64;
        if (sidechainPump) {
          // Visible rhythmic pumping curve: dip/punch alternation
          baseShape = localIdx % 2 === 0 ? 86 : 62;
        } else {
          baseShape = 74 + (localIdx % 2 === 0 ? 6 : -4);
        }
        if (hasKick && (activeStep !== 'drop' || draft.layers.drums)) baseShape += 10;
        if (hasSnare && (activeStep !== 'drop' || draft.layers.drums)) baseShape += 6;
        if (hasMelody && (activeStep !== 'drums' && (activeStep !== 'drop' || draft.layers.lead))) {
          baseShape += 5;
        }

        const height = Math.max(12, Math.min(96, Math.round(baseShape * dropEnergyScale)));
        list.push({ index: i, ratio, phase: 'drop', height, color: '#10B981' });
      }
    }
    return list;
  }, [draft, activeStep, dropEnergyScale, sidechainPump, riserBoost, preDropSilence]);

  const introBars = useMemo(() => bars.slice(0, 16), [bars]);
  const buildupMainBars = useMemo(
    () => (preDropSilence ? bars.slice(16, 30) : bars.slice(16, 32)),
    [bars, preDropSilence]
  );
  const dropBars = useMemo(() => bars.slice(32, 64), [bars]);

  const isLoopHighlightDrop = playMode !== 'full-8bar';
  const showPlayhead = isPlaying && playMode !== 'idle';

  // Local playhead percentages inside each separated rounded segment card
  const introPlayheadPct =
    showPlayhead && playMode === 'full-8bar' && playheadRatio < 0.25
      ? (playheadRatio / 0.25) * 100
      : null;

  // Exact audio boundary: ticks 32..61 = Build-up roll, ticks 62..63 = half-beat Pre-Drop Silence
  const buildupSplitRatio = 62 / 128; // 0.484375
  const buildupMainPlayheadPct =
    showPlayhead &&
    playMode === 'full-8bar' &&
    playheadRatio >= 0.25 &&
    playheadRatio < (preDropSilence ? buildupSplitRatio : 0.5)
      ? ((playheadRatio - 0.25) / (preDropSilence ? buildupSplitRatio - 0.25 : 0.25)) * 100
      : null;

  const breathPlayheadPct =
    preDropSilence &&
    showPlayhead &&
    playMode === 'full-8bar' &&
    playheadRatio >= buildupSplitRatio &&
    playheadRatio < 0.5
      ? ((playheadRatio - buildupSplitRatio) / (0.5 - buildupSplitRatio)) * 100
      : null;

  const dropPlayheadPct =
    showPlayhead && playheadRatio >= 0.5 ? ((playheadRatio - 0.5) / 0.5) * 100 : null;

  const renderWaveformBars = (segmentBars: typeof bars) =>
    segmentBars.map((bar) => {
      const isDimmedByStepLoop = isLoopHighlightDrop && bar.phase !== 'drop';
      const passedInFull =
        playMode === 'full-8bar' && showPlayhead && bar.ratio <= playheadRatio;
      const passedInDropLoop =
        playMode === 'step-loop' &&
        showPlayhead &&
        bar.phase === 'drop' &&
        bar.ratio <= playheadRatio;

      let opacity = 0.48;
      if (isDimmedByStepLoop) {
        opacity = 0.24;
      } else if (passedInFull || passedInDropLoop) {
        opacity = 0.98;
      } else if (bar.phase === 'drop') {
        opacity = playMode === 'step-loop' && isPlaying ? 0.62 : 0.78;
      } else if (playMode === 'full-8bar' && activePhase === bar.phase) {
        opacity = 0.72;
      }

      return (
        <span
          key={bar.index}
          className="flex-1 rounded-t-[2px] transition-[height,opacity] duration-150"
          style={{
            height: `${bar.height}%`,
            backgroundColor: bar.color,
            opacity,
          }}
        />
      );
    });

  const renderPlayhead = (pct: number | null) =>
    pct !== null ? (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] bg-[#E8ECF2] shadow-[0_0_8px_rgba(232,236,242,0.85)]"
        style={{ left: `${Math.min(99, Math.max(1, pct))}%` }}
      />
    ) : null;

  const isIntroActive = playMode === 'full-8bar' && activePhase === 'intro';
  const isBuildupActive = playMode === 'full-8bar' && activePhase === 'buildup';
  const isBreathActive =
    preDropSilence &&
    playMode === 'full-8bar' &&
    (activePhase === 'breath' || breathPlayheadPct !== null);
  const isDropActive =
    (playMode === 'full-8bar' && activePhase === 'drop') ||
    (playMode === 'step-loop' && isPlaying);

  return (
    <div className="rounded-2xl bg-[#13161D] border border-white/[0.06] px-3 sm:px-4 py-2.5 sm:py-3">
      {/* Compact 8-Bar Visual Area: mobile ~88px, desktop ~110px */}
      <div className="h-[88px] sm:h-[110px] flex flex-col justify-between gap-1.5">
        {/* Top Clickable Section Header Row: 2m Intro (25%) | 2m Build-up (25%) | 4m Drop (50%) */}
        <div className="grid grid-cols-4 gap-1.5 text-[10px] sm:text-[11px] leading-none shrink-0">
          <button
            type="button"
            onClick={() => onPlaySection('intro')}
            title="点击从前奏开始连播完整 8 小节"
            className={`flex items-center justify-between px-2 py-1 rounded-lg border theme-transition cursor-pointer text-left ${
              isIntroActive
                ? 'bg-[#64748B]/24 border-[#94A3B8]/60 text-[#E8ECF2]'
                : 'bg-[#171A21] border-white/[0.06] text-[#9AA3B2] hover:bg-[#10B981]/10 hover:border-[#10B981]/40 hover:text-[#34D399]'
            }`}
          >
            <span className="font-medium truncate">
              <span className="sm:hidden">前奏</span>
              <span className="hidden sm:inline">前奏 Intro</span>
            </span>
            <span className="hidden sm:inline text-[10px] opacity-75 tabular-nums">2小节</span>
          </button>

          <div className="min-w-0 flex gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => onPlaySection('buildup')}
              title="点击空降蓄力段，直听军鼓滚奏与扫频冲进 Drop"
              className={`min-w-0 flex-1 flex items-center justify-between px-1.5 sm:px-2 py-1 rounded-lg border theme-transition cursor-pointer text-left ${
                isBuildupActive
                  ? 'bg-[#6EE7B7]/18 border-[#6EE7B7]/60 text-[#6EE7B7]'
                  : 'bg-[#171A21] border-white/[0.06] text-[#9AA3B2] hover:bg-[#10B981]/10 hover:border-[#10B981]/40 hover:text-[#34D399]'
              }`}
            >
              <span className="font-medium truncate">
                <span className="sm:hidden">蓄力</span>
                <span className="hidden sm:inline">蓄力 Build-up</span>
              </span>
              <span className="hidden md:inline text-[10px] opacity-75 tabular-nums whitespace-nowrap ml-1">
                2小节
              </span>
            </button>

            {preDropSilence && (
              <button
                type="button"
                onClick={() => onPlaySection('breath')}
                title="点击从留白开始播放，半拍静音后直接进入 Drop"
                className={`w-[30px] sm:w-[42px] shrink-0 flex items-center justify-center px-1 py-1 rounded-lg border font-medium whitespace-nowrap theme-transition cursor-pointer ${
                  isBreathActive
                    ? 'bg-[#6EE7B7]/20 border-[#6EE7B7]/65 text-[#6EE7B7]'
                    : 'bg-[#171A21] border-white/[0.06] text-[#9AA3B2] hover:bg-[#10B981]/10 hover:border-[#10B981]/40 hover:text-[#34D399]'
                }`}
              >
                留白
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onPlaySection('drop')}
            title="点击试听当前 Drop 循环"
            className={`col-span-2 flex items-center justify-between px-2 py-1 rounded-lg border theme-transition cursor-pointer text-left ${
              isDropActive
                ? 'bg-[#10B981]/18 border-[#10B981]/60 text-[#34D399]'
                : isLoopHighlightDrop
                  ? 'bg-[#10B981]/10 border-[#10B981]/35 text-[#34D399]/90 hover:bg-[#10B981]/16 hover:border-[#10B981]/55'
                  : 'bg-[#171A21] border-white/[0.06] text-[#9AA3B2] hover:bg-[#10B981]/10 hover:border-[#10B981]/40 hover:text-[#34D399]'
            }`}
          >
            <span className="font-semibold truncate">
              爆发 Drop
              {playMode === 'step-loop' && isPlaying
                ? ' · 循环试听中'
                : playMode === 'full-8bar' && activePhase === 'drop'
                  ? ' · 全力释放'
                  : ''}
            </span>
            <span className="text-[10px] opacity-85 tabular-nums shrink-0 ml-1">
              {activeStep === 'drop' ? `${activeLayerCount}/5 层` : '4小节'}
            </span>
          </button>
        </div>

        {/* Separated Rounded Waveform Cards Aligned 1:1 with Section Header Pills */}
        <div className="flex-1 min-h-0 grid grid-cols-4 gap-1.5">
          {/* 1. Intro Rounded Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onPlaySection('intro')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPlaySection('intro');
              }
            }}
            title="点击从前奏开始连播完整 8 小节"
            className={`relative rounded-lg bg-[#0F1115] border px-1.5 py-1.5 flex items-end gap-[2px] overflow-hidden cursor-pointer theme-transition ${
              isIntroActive
                ? 'border-[#94A3B8]/55 bg-[#64748B]/[0.06]'
                : 'border-white/[0.06] hover:border-[#10B981]/40'
            }`}
          >
            {renderWaveformBars(introBars)}
            {renderPlayhead(introPlayheadPct)}
          </div>

          {/* 2. Build-up Rounded Card (+ Separated Pre-Drop Breath Mini Card Aligned 1:1 with Top Header) */}
          <div className="min-w-0 flex gap-1 sm:gap-1.5">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onPlaySection('buildup')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPlaySection('buildup');
                }
              }}
              title="点击空降蓄力段，直听军鼓滚奏与扫频冲进 Drop"
              className={`relative min-w-0 flex-1 rounded-lg bg-[#0F1115] border px-1.5 py-1.5 flex items-end gap-[2px] overflow-hidden cursor-pointer theme-transition ${
                isBuildupActive
                  ? 'border-[#6EE7B7]/55 bg-[#6EE7B7]/[0.05]'
                  : 'border-white/[0.06] hover:border-[#10B981]/40'
              }`}
            >
              {renderWaveformBars(buildupMainBars)}
              {renderPlayhead(buildupMainPlayheadPct)}
            </div>

            {preDropSilence && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => onPlaySection('breath')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPlaySection('breath');
                  }
                }}
                title="点击从留白开始播放，半拍静音后直接进入 Drop"
                className={`relative w-[30px] sm:w-[42px] shrink-0 rounded-lg bg-[#0D1015] border px-1.5 py-1.5 flex items-end gap-[2px] overflow-hidden cursor-pointer theme-transition ${
                  isBreathActive
                    ? 'border-[#6EE7B7]/65 bg-[#6EE7B7]/[0.08]'
                    : 'border-white/[0.06] hover:border-[#10B981]/40'
                }`}
              >
                {/* Two flat baseline dashes at the bottom signaling intentional silence */}
                <span
                  aria-hidden="true"
                  className={`flex-1 h-[2.5px] rounded-full transition-opacity duration-150 ${
                    isBreathActive
                      ? 'bg-[#6EE7B7] opacity-95'
                      : 'bg-[#64748B] opacity-55'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`flex-1 h-[2.5px] rounded-full transition-opacity duration-150 ${
                    isBreathActive && (breathPlayheadPct === null || breathPlayheadPct >= 50)
                      ? 'bg-[#6EE7B7] opacity-95'
                      : 'bg-[#64748B] opacity-55'
                  }`}
                />
                {renderPlayhead(breathPlayheadPct)}
              </div>
            )}
          </div>

          {/* 3. Drop Rounded Card (Spans 2 cols = 50%) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onPlaySection('drop')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPlaySection('drop');
              }
            }}
            title="点击试听当前 Drop 循环"
            className={`relative col-span-2 rounded-lg bg-[#0F1115] border px-1.5 py-1.5 flex items-end gap-[2px] overflow-hidden cursor-pointer theme-transition ${
              isDropActive
                ? 'border-[#10B981]/75 bg-[#10B981]/[0.07]'
                : isLoopHighlightDrop
                  ? 'border-[#10B981]/35 bg-[#10B981]/[0.03] hover:border-[#10B981]/55'
                  : 'border-white/[0.06] hover:border-[#10B981]/40'
            }`}
          >
            {renderWaveformBars(dropBars)}
            {renderPlayhead(dropPlayheadPct)}
          </div>
        </div>
      </div>
    </div>
  );
};
