import React, { useMemo } from 'react';
import { Pause, Play } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { formatTime } from '../../audio/songAnalyzer';
import { PlaybackState } from '../../types/edm';

interface StickyAudioBarProps {
  playback: PlaybackState;
}

// Gentle resting wave contour when idle (28 bars)
const IDLE_WAVE_SHAPE = [
  0.16, 0.22, 0.18, 0.26, 0.2, 0.3, 0.24, 0.34, 0.28, 0.22,
  0.32, 0.26, 0.36, 0.3, 0.24, 0.34, 0.28, 0.22, 0.3, 0.24,
  0.28, 0.2, 0.26, 0.18, 0.24, 0.18, 0.2, 0.16,
];

export const StickyAudioBar: React.FC<StickyAudioBarProps> = ({ playback }) => {
  const {
    isPlaying,
    sourceKind,
    title,
    subtitle,
    bpm,
    progress,
    currentTimeSec,
    durationSec,
    meterBands,
    songMiniPeaks,
    canTogglePause,
  } = playback;

  // Mini 32-bar 4-stage climax waveform for lab-climax mode (0..16s = 0.5s per bar)
  const climaxMiniBars = useMemo(() => {
    const bars: Array<{ sec: number; height: number; color: string }> = [];
    for (let i = 0; i < 32; i++) {
      const sec = i * 0.5;
      if (sec < 4) {
        bars.push({ sec, height: 24 + (i % 2) * 12, color: '#64748B' });
      } else if (sec < 7.5) {
        const t = (sec - 4) / 3.5;
        bars.push({ sec, height: 30 + t * 54, color: '#6EE7B7' });
      } else if (sec < 8) {
        bars.push({ sec, height: 10, color: '#94A3B8' });
      } else {
        bars.push({ sec, height: i % 2 === 0 ? 92 : 68, color: '#10B981' });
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

  const isAnalyzerMode = sourceKind === 'analyzer' && Boolean(songMiniPeaks?.length);
  const isClimaxMode = sourceKind === 'lab-climax' && isPlaying;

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

      <div className="max-w-[1440px] mx-auto px-4 lg:pl-[244px] lg:pr-6 py-3 flex items-center justify-between gap-3">
        {/* Left: Play/Pause + Track Info */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => audioEngine.togglePlayPause()}
            disabled={!isPlaying && !canTogglePause}
            title={isPlaying ? '暂停 / 停止播放' : '继续播放'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
              isPlaying ? 'btn-studio-active' : 'btn-studio'
            }`}
          >
            {isPlaying ? (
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

        {/* Right: Context-Aware Smart Mini Waveform Visualizer */}
        <div className="shrink-0">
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
              className="relative w-32 sm:w-52 md:w-72 h-10 px-2.5 py-1.5 rounded-xl bg-[#11141B] border border-white/[0.06] hover:border-[#10B981]/45 theme-transition flex items-center gap-[2px] cursor-pointer overflow-hidden"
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
            /* Mode 2: 16s 4-Stage Climax Mini Waveform with Live Playhead */
            <div
              aria-label="16 秒高潮结构迷你波形"
              className="relative w-32 sm:w-52 md:w-72 h-10 px-2.5 py-1.5 rounded-xl bg-[#11141B] border border-[#10B981]/30 flex items-end gap-[2px] overflow-hidden"
            >
              {climaxMiniBars.map((bar, idx) => {
                const passed = bar.sec <= currentTimeSec;
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-t-[2px] transition-opacity duration-100"
                    style={{
                      height: `${bar.height}%`,
                      backgroundColor: bar.color,
                      opacity: passed ? 0.95 : 0.35,
                    }}
                  />
                );
              })}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 w-[1.5px] bg-[#E8ECF2]"
                style={{ left: `${Math.min(98, Math.max(2, (currentTimeSec / 16) * 100))}%` }}
              />
            </div>
          ) : (
            /* Mode 3: Real-Time 28-Band Centered Studio FFT Waveform (Demo / Instrument / Lab / Idle) */
            <div
              aria-label={isPlaying ? '实时音频频谱波形' : '待机波形'}
              className={`w-32 sm:w-52 md:w-72 h-10 px-2.5 py-1.5 rounded-xl bg-[#11141B] border flex items-center gap-[2px] overflow-hidden theme-transition ${
                isPlaying ? 'border-[#10B981]/30' : 'border-white/[0.06]'
              }`}
            >
              {(isPlaying ? meterBands : IDLE_WAVE_SHAPE).map((val, idx) => {
                const pct = isPlaying
                  ? Math.max(14, Math.min(96, Math.round(val * 100)))
                  : Math.round(val * 100);
                return (
                  <span
                    key={idx}
                    className="flex-1 rounded-full transition-[height,background-color] duration-75"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: isPlaying
                        ? val > 0.65
                          ? '#34D399'
                          : '#10B981'
                        : 'rgba(148, 163, 184, 0.22)',
                      opacity: isPlaying ? 0.6 + val * 0.4 : 0.75,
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
