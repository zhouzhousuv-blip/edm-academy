import React, { useMemo, useState } from 'react';
import { Check, Pause, Play, Repeat } from 'lucide-react';
import {
  CLIMAX_STAGES,
  playClimaxBreakdown,
  toggleLabSwitchesPlayback,
  updateLabSwitchesLive,
} from '../../audio/labEngine';
import { ClimaxStageId, LabSwitchId, LabSwitchesState, PlaybackState } from '../../types/edm';

interface LabModuleProps {
  playback: PlaybackState;
}

const TERM_SWITCHES: Array<{
  id: LabSwitchId;
  label: string;
  english: string;
  plainTip: string;
}> = [
  {
    id: 'kick',
    label: '底鼓推动',
    english: 'Kick',
    plainTip: '每拍一记重击，带你稳稳点头',
  },
  {
    id: 'supersaw',
    label: '超锯齿主音',
    english: 'Supersaw',
    plainTip: '多把合成器齐鸣，瞬间宽广炸裂',
  },
  {
    id: 'sidechain',
    label: '侧链呼吸感',
    english: 'Sidechain',
    plainTip: '底鼓一响旋律让位，嗡吸起伏',
  },
  {
    id: 'snareRoll',
    label: '军鼓滚奏',
    english: 'Snare Roll',
    plainTip: '鼓点越来越密，心跳直冲顶点',
  },
  {
    id: 'riser',
    label: '白噪声爬升',
    english: 'Riser',
    plainTip: '电流沙沙声拔高，拉满引爆期待',
  },
];

// Cohesive monochrome-to-emerald visual hierarchy for the 4 climax stages
const STAGE_BAR_COLORS: Record<ClimaxStageId, string> = {
  intro: '#64748B',
  buildup: '#6EE7B7',
  pause: '#94A3B8',
  drop: '#10B981',
};

export const LabModule: React.FC<LabModuleProps> = ({ playback }) => {
  const [switches, setSwitches] = useState<LabSwitchesState>({
    kick: true,
    supersaw: true,
    sidechain: true,
    snareRoll: false,
    riser: false,
  });

  const [focusedStage, setFocusedStage] = useState<ClimaxStageId>('drop');

  const isSwitchesPlaying =
    playback.isPlaying && playback.sourceKind === 'lab-switches';

  const isClimaxPlaying =
    playback.isPlaying && playback.sourceKind === 'lab-climax';
  const activeClimaxMode = isClimaxPlaying
    ? playback.sourceId?.replace('climax:', '') || null
    : null;

  const handleToggleSwitch = (id: LabSwitchId) => {
    const next = { ...switches, [id]: !switches[id] };
    setSwitches(next);
    updateLabSwitchesLive(next);
  };

  // Precompute visual energy bars for the 4-stage 16-second waveform (64 bars = 0.25s each)
  const waveformBars = useMemo(() => {
    const bars: Array<{
      sec: number;
      height: number;
      stage: ClimaxStageId;
      color: string;
    }> = [];
    for (let i = 0; i < 64; i++) {
      const sec = i * 0.25;
      let stage: ClimaxStageId = 'intro';
      let height = 22;

      if (sec < 4) {
        stage = 'intro';
        height = 18 + Math.abs(Math.sin(i * 0.9)) * 20;
      } else if (sec < 7.5) {
        stage = 'buildup';
        const t = (sec - 4) / 3.5;
        height = 24 + t * 56 + (i % 2 === 0 ? 8 : -4);
      } else if (sec < 8) {
        stage = 'pause';
        height = 5;
      } else {
        stage = 'drop';
        const beatMod = i % 2 === 0 ? 94 : 68;
        height = beatMod - Math.abs(Math.sin(i * 0.6)) * 12;
      }

      bars.push({
        sec,
        height: Math.max(5, Math.min(98, height)),
        stage,
        color: STAGE_BAR_COLORS[stage],
      });
    }
    return bars;
  }, []);

  const currentPlayingStage: ClimaxStageId | null = useMemo(() => {
    if (!isClimaxPlaying) return null;
    const t = playback.currentTimeSec;
    if (t < 4) return 'intro';
    if (t < 7.5) return 'buildup';
    if (t < 8) return 'pause';
    return 'drop';
  }, [isClimaxPlaying, playback.currentTimeSec]);

  const activeStageInfo =
    CLIMAX_STAGES.find((s) => s.id === (currentPlayingStage || focusedStage)) ||
    CLIMAX_STAGES[3];

  const playheadPercent = isClimaxPlaying
    ? Math.max(0, Math.min(100, (playback.currentTimeSec / 16) * 100))
    : 0;

  return (
    <section className="space-y-8">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
          术语开关与高潮拆解实验室
        </h1>
        <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
          听不懂制作人口中的“侧链”“扫频”“半拍留白”？直接打开下面两台互动实验台，
          开关一拨，耳朵 3 秒就懂。
        </p>
      </div>

      {/* Tool 1: Five Term Switches */}
      <div className="studio-card p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#20242E] text-[#9AA3B2]">
                互动工具 1
              </span>
              <h2 className="text-xl font-bold text-[#E8ECF2]">五大电音术语实时开关</h2>
            </div>
            <p className="text-[13px] text-[#9AA3B2] mt-1">
              先启动 128 BPM 循环节拍，再任意开关下方 5 个轨道（试试把「侧链呼吸感」反复关掉再打开）。
            </p>
          </div>

          <button
            type="button"
            onClick={() => void toggleLabSwitchesPlayback(switches)}
            className={`shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer ${
              isSwitchesPlaying ? 'btn-studio-active playing-pulse' : 'btn-studio'
            }`}
          >
            {isSwitchesPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>停止混音循环</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>启动 128 BPM 混音实验</span>
              </>
            )}
          </button>
        </div>

        {/* 5 Multi-Select Cards with Checkbox Circle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {TERM_SWITCHES.map((item) => {
            const isOn = switches[item.id];
            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={isOn}
                onClick={() => handleToggleSwitch(item.id)}
                className="group text-left p-4 rounded-2xl border theme-transition cursor-pointer flex flex-col justify-between gap-3.5 hover:border-[#10B981]/50 active:scale-[0.98]"
                style={{
                  backgroundColor: isOn ? '#1D222C' : '#13161D',
                  borderColor: isOn
                    ? 'rgba(16, 185, 129, 0.45)'
                    : 'rgba(255, 255, 255, 0.06)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[15px] font-bold text-[#E8ECF2] leading-snug">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#9AA3B2] mt-0.5">
                      {item.english}
                    </div>
                  </div>

                  {/* Checkbox Circle: 1px gray default -> green on hover -> filled green + white check when active */}
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 theme-transition ${
                      isOn
                        ? 'bg-[#10B981] border border-[#10B981]'
                        : 'bg-transparent border border-[#64748B] group-hover:border-[#10B981]'
                    }`}
                  >
                    {isOn && <Check className="w-3 h-3 text-white stroke-[2.5]" />}
                  </span>
                </div>

                <p className="text-[12px] text-[#E8ECF2]/80 leading-snug">
                  {item.plainTip}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tool 2: Visual 4-Stage Climax Waveform Breakdown */}
      <div className="studio-card p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#20242E] text-[#9AA3B2]">
                互动工具 2
              </span>
              <h2 className="text-xl font-bold text-[#E8ECF2]">
                可视化高潮波形拆解（16 秒黄金公式）
              </h2>
            </div>
            <p className="text-[13px] text-[#9AA3B2] mt-1">
              几乎所有高燃电音都藏着这四步曲线：点击「16 秒完整连播」顺着指针听完全程，或单点任意区块循环听细节。
            </p>
          </div>

          <button
            type="button"
            onClick={() => void playClimaxBreakdown('full')}
            className={`shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer ${
              activeClimaxMode === 'full' ? 'btn-studio-active playing-pulse' : 'btn-studio'
            }`}
          >
            {activeClimaxMode === 'full' ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>正在连播 · 停止</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>16 秒完整连播</span>
              </>
            )}
          </button>
        </div>

        {/* Interactive 4-Stage Waveform Container */}
        <div className="rounded-2xl bg-[#0F1115] border border-white/[0.06] p-4 sm:p-5 space-y-3">
          {/* Top Clickable Stage Header Blocks: 2x2 grid on mobile (zero truncation), proportional on sm+ */}
          <div className="grid grid-cols-2 sm:grid-cols-[3.8fr_3.4fr_1.7fr_7.1fr] gap-2 sm:gap-1.5">
            {CLIMAX_STAGES.map((stage) => {
              const isStageLooping = activeClimaxMode === stage.id;
              const isHeadInside = currentPlayingStage === stage.id;
              const highlighted = isStageLooping || isHeadInside;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => {
                    setFocusedStage(stage.id);
                    void playClimaxBreakdown(stage.id);
                  }}
                  className="px-3 sm:px-2.5 py-2 rounded-xl text-left theme-transition cursor-pointer border min-w-0 hover:border-[#10B981]/50"
                  style={{
                    backgroundColor: highlighted ? 'rgba(16, 185, 129, 0.14)' : '#171A21',
                    borderColor: highlighted
                      ? 'rgba(16, 185, 129, 0.6)'
                      : 'rgba(255, 255, 255, 0.06)',
                  }}
                  title={`点击单段循环：${stage.label}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[12px] font-semibold truncate ${
                        highlighted ? 'text-[#34D399]' : 'text-[#E8ECF2]'
                      }`}
                    >
                      {stage.id === 'pause' ? '半拍留白' : stage.label}
                    </span>
                    {isStageLooping && (
                      <Repeat className="w-3 h-3 shrink-0 text-[#34D399]" />
                    )}
                  </div>
                  <div className="text-[11px] sm:text-[10px] text-[#9AA3B2] tabular-nums mt-0.5 truncate">
                    {stage.id === 'pause' ? '7.5–8s' : `${stage.startSec}s–${stage.endSec}s`}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 64-Bar Visual Energy Waveform + Moving Playhead */}
          <div className="relative h-36 sm:h-40 rounded-xl bg-[#14171F] border border-white/[0.05] px-2 py-3 flex items-end gap-[2px] overflow-hidden">
            {waveformBars.map((bar, idx) => {
              const isCurrentStage =
                currentPlayingStage === bar.stage || activeClimaxMode === bar.stage;
              const passed = isClimaxPlaying && bar.sec <= playback.currentTimeSec;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setFocusedStage(bar.stage);
                    void playClimaxBreakdown(bar.stage);
                  }}
                  aria-label={`循环试听 ${bar.stage}`}
                  className="flex-1 h-full flex items-end cursor-pointer group"
                >
                  <span
                    className="w-full rounded-t-sm transition-all duration-150 group-hover:brightness-125"
                    style={{
                      height: `${bar.height}%`,
                      backgroundColor: bar.color,
                      opacity: passed ? 1 : isCurrentStage ? 0.85 : 0.42,
                    }}
                  />
                </button>
              );
            })}

            {/* Live Moving Playhead Needle */}
            {isClimaxPlaying && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#E8ECF2] shadow-[0_0_10px_rgba(232,236,242,0.85)]"
                style={{ left: `${playheadPercent}%` }}
              >
                <div className="w-2.5 h-2.5 rounded-full bg-[#E8ECF2] -ml-[4px] -mt-1" />
              </div>
            )}
          </div>

          {/* Stage Selector Pills + Timer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-2">
              {CLIMAX_STAGES.map((stage) => {
                const isLooping = activeClimaxMode === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      setFocusedStage(stage.id);
                      void playClimaxBreakdown(stage.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer ${
                      isLooping ? 'btn-studio-active' : 'btn-studio'
                    }`}
                  >
                    <Repeat className="w-3 h-3" />
                    <span>单听：{stage.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-[12px] text-[#9AA3B2] tabular-nums">
              指针进度：{isClimaxPlaying ? playback.currentTimeSec.toFixed(1) : '0.0'}s / 16.0s
            </div>
          </div>
        </div>

        {/* Focused Stage Plain Explanation Banner */}
        <div className="p-4 rounded-2xl bg-[#20242E] border border-white/[0.08] space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-bold text-[#E8ECF2]">
              {activeStageInfo.label}（{activeStageInfo.startSec}s–{activeStageInfo.endSec}s）
            </span>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full font-medium bg-[#10B981]/14 text-[#34D399]">
              {activeStageInfo.energyLevel}
            </span>
          </div>
          <p className="text-[13px] text-[#9AA3B2] leading-relaxed">
            {activeStageInfo.description}
          </p>
        </div>
      </div>
    </section>
  );
};
