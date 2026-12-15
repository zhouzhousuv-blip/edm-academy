import React, { useMemo } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { formatTime } from '../../audio/songAnalyzer';
import { INSTRUMENT_MAP } from '../../data/instruments';
import { PlaybackState } from '../../types/edm';
import { InstrumentMiniIcon } from '../instruments/InstrumentMiniIcons';

interface StickyAudioBarProps {
  playback: PlaybackState;
}

// Resting gray wave contour: ONLY shown once on initial load before the first playback!
const IDLE_WAVE_SHAPE = [
  0.16, 0.22, 0.18, 0.26, 0.2, 0.3, 0.24, 0.34, 0.28, 0.22,
  0.32, 0.26, 0.36, 0.3, 0.24, 0.34, 0.28, 0.22, 0.3, 0.24,
  0.28, 0.2, 0.26, 0.18, 0.24, 0.18, 0.2, 0.16,
];

export const StickyAudioBar: React.FC<StickyAudioBarProps> = ({ playback }) => {
  const {
    isPlaying,
    isPaused,
    sourceKind,
    title,
    subtitle,
    bpm,
    progress,
    currentTimeSec,
    durationSec,
    meterBands,
    songMiniPeaks,
    activeInstruments,
    canTogglePause,
  } = playback;

  // Mini 32-bar 8-measure showcase waveform for lab-climax mode (Intro 2m -> Build-up 2m -> Drop 4m)
  const climaxMiniBars = useMemo(() => {
    const bars: Array<{ ratio: number; height: number; color: string }> = [];
    for (let i = 0; i < 32; i++) {
      const ratio = i / 32;
      if (ratio < 0.25) {
        bars.push({ ratio, height: 22 + (i % 2) * 12, color: '#64748B' });
      } else if (ratio < 0.46) {
        const t = (ratio - 0.25) / 0.21;
        bars.push({ ratio, height: 28 + t * 56, color: '#6EE7B7' });
      } else if (ratio < 0.5) {
        bars.push({ ratio, height: 10, color: '#94A3B8' });
      } else {
        bars.push({ ratio, height: i % 2 === 0 ? 92 : 68, color: '#10B981' });
      }
    }
    return bars;
  }, []);

  const handleMiniSongSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (sourceKind !== 'analyzer' || durationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    void audioEngine.playAnalyzedSong(ratio * durationSec, bpm);
  };

  const hasSession = sourceKind !== 'idle';
  const isAnalyzerMode = sourceKind === 'analyzer' && Boolean(songMiniPeaks?.length);
  const isClimaxMode = sourceKind === 'lab-climax';

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#171A21]/95 backdrop-blur-xl border-t border-white/[0.08]"
      role="region"
      aria-label="全局音频播放控制条"
    >
      {/* Slim Top Progress Track */}
      <div className="h-[2px] w-full bg-white/[0.05] overflow-hidden">
        <div
          className="h-full theme-transition bg-[#10B981]"
          style={{
            width: `${Math.min(100, Math.max(0, progress * 100))}%`,
          }}
        />
      </div>

      <div className="w-full px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        {/* Left: Play/Pause + Track Info */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => audioEngine.togglePlayPause()}
            disabled={(!isPlaying && !canTogglePause) || Boolean(playback.loadingSourceId)}
            title={
              playback.loadingSourceId
                ? '正在载入原声采样…'
                : isPlaying
                  ? '暂停播放（保留进度）'
                  : '继续播放'
            }
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
              isPlaying || playback.loadingSourceId ? 'btn-studio-active' : 'btn-studio'
            }`}
          >
            {playback.loadingSourceId ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-medium text-[#E8ECF2] truncate">
                {title}
              </span>
              {bpm && (
                <span className="hidden md:inline-flex text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums shrink-0 bg-[#10B981]/14 text-[#34D399]">
                  {bpm} BPM
                </span>
              )}
              {isPaused && hasSession && (
                <span className="hidden sm:inline-flex text-[10px] px-2 py-0.5 rounded-full bg-[#20242E] text-[#9AA3B2] shrink-0">
                  已暂停
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#9AA3B2] mt-0.5">
              <span className="truncate">{subtitle}</span>
              {durationSec > 0 && (
                <span className="tabular-nums shrink-0 text-[#E8ECF2]/80">
                  · {formatTime(currentTimeSec)} / {formatTime(durationSec)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Active Instrument Mini Vector Icons + Smart Mini Waveform */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Active Instruments Mini Icons Strip (Left of Waveform) */}
          {hasSession && activeInstruments.length > 0 && (
            <div
              className="hidden sm:flex items-center gap-1"
              aria-label="当前演奏乐器"
            >
              {activeInstruments.map((instId) => {
                const instInfo = INSTRUMENT_MAP[instId];
                return (
                  <div
                    key={instId}
                    className="relative group w-8 h-8 rounded-lg bg-[#11141B] border border-white/[0.06] flex items-center justify-center theme-transition hover:border-[#10B981]/45"
                  >
                    <InstrumentMiniIcon id={instId} className="w-[18px] h-[18px]" />
                    {/* Upward Tooltip showing Instrument Chinese Name */}
                    <span
                      role="tooltip"
                      className="pointer-events-none opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150 absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[#13161D] border border-white/[0.12] text-[11px] text-[#E8ECF2] whitespace-nowrap shadow-xl z-50"
                    >
                      {instInfo?.name || instId}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Context-Aware Smart Mini Waveform Visualizer */}
          {isAnalyzerMode && songMiniPeaks ? (
            /* Mode 1: Uploaded Song Real Mini Waveform (Click to Seek!) */
            <div
              onClick={handleMiniSongSeek}
              role="slider"
              aria-label="迷你歌曲波形进度条，点击可跳转"
              aria-valuemin={0}
              aria-valuemax={Math.round(durationSec)}
              aria-valuenow={Math.round(currentTimeSec)}
              title="点击迷你波形任意位置跳转播放"
              className="relative w-32 sm:w-48 md:w-64 h-10 px-2.5 py-1.5 rounded-xl bg-[#11141B] border border-[#10B981]/30 hover:border-[#10B981]/60 theme-transition flex items-center gap-[2px] cursor-pointer overflow-hidden"
            >
              {songMiniPeaks.map((peak, idx) => {
                const ratio = idx / songMiniPeaks.length;
                const passed = ratio <= progress;
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full transition-colors duration-100"
                    style={{
                      height: `${Math.max(16, Math.round(peak * 100))}%`,
                      backgroundColor: passed
                        ? '#10B981'
                        : 'rgba(148, 163, 184, 0.32)',
                    }}
                  />
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 w-[1.5px] bg-[#E8ECF2]/90"
                style={{ left: `${Math.min(98, Math.max(2, progress * 100))}%` }}
              />
            </div>
          ) : isClimaxMode ? (
            /* Mode 2: 8-Bar Showcase Mini Waveform (Stays green & frozen on pause!) */
            <div
              aria-label="8 小节完整结构迷你波形"
              className="relative w-32 sm:w-48 md:w-64 h-10 px-2.5 py-1.5 rounded-xl bg-[#11141B] border border-[#10B981]/30 flex items-end gap-[2px] overflow-hidden"
            >
              {climaxMiniBars.map((bar, idx) => {
                const passed = bar.ratio <= progress;
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-t-[2px] transition-opacity duration-100"
                    style={{
                      height: `${bar.height}%`,
                      backgroundColor: bar.color,
                      opacity: passed ? (isPlaying ? 0.95 : 0.78) : 0.32,
                    }}
                  />
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 w-[1.5px] bg-[#E8ECF2]"
                style={{ left: `${Math.min(98, Math.max(2, progress * 100))}%` }}
              />
            </div>
          ) : (
            /* Mode 3: 28-Band Centered Studio FFT Waveform (Gray ONLY on initial idle; stays green & frozen on pause!) */
            <div
              aria-label={
                isPlaying
                  ? '实时音频频谱波形'
                  : hasSession
                    ? '已暂停的节拍波形'
                    : '待机波形'
              }
              className={`w-32 sm:w-48 md:w-64 h-10 px-2.5 py-1.5 rounded-xl bg-[#11141B] border flex items-center gap-[2px] overflow-hidden theme-transition ${
                hasSession ? 'border-[#10B981]/30' : 'border-white/[0.06]'
              }`}
            >
              {(hasSession ? meterBands : IDLE_WAVE_SHAPE).map((val, idx) => {
                const pct = hasSession
                  ? Math.max(14, Math.min(96, Math.round(val * 100)))
                  : Math.round(val * 100);
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full transition-[height,background-color] duration-75"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: hasSession
                        ? val > 0.65
                          ? '#34D399'
                          : '#10B981'
                        : 'rgba(148, 163, 184, 0.22)',
                      opacity: !hasSession
                        ? 0.75
                        : isPlaying
                          ? 0.62 + val * 0.38
                          : 0.72,
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
