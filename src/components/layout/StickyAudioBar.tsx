import React from 'react';
import { Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import { formatTime } from '../../audio/songAnalyzer';
import { PlaybackState } from '../../types/edm';

interface StickyAudioBarProps {
  playback: PlaybackState;
}

export const StickyAudioBar: React.FC<StickyAudioBarProps> = ({ playback }) => {
  const {
    isPlaying,
    title,
    subtitle,
    bpm,
    progress,
    currentTimeSec,
    durationSec,
    meterBands,
    masterVolume,
    canTogglePause,
  } = playback;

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

      <div className="max-w-[1440px] mx-auto px-4 lg:pl-[244px] lg:pr-6 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
        {/* Left: Play/Pause + Live Track Info + Level Meter */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => audioEngine.togglePlayPause()}
            disabled={!isPlaying && !canTogglePause}
            title={isPlaying ? '暂停播放' : '继续播放'}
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

          {/* 8-Bar Mini Level Meter */}
          <div
            className="hidden sm:flex items-end gap-[3px] h-7 w-10 px-1.5 py-1 rounded-lg bg-[#0F1115] border border-white/[0.06] shrink-0"
            aria-hidden="true"
          >
            {meterBands.map((val, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-full transition-[height] duration-75"
                style={{
                  height: `${isPlaying ? Math.max(14, Math.round(val * 100)) : 12}%`,
                  backgroundColor: isPlaying ? '#10B981' : 'rgba(154,163,178,0.28)',
                  opacity: isPlaying ? 0.65 + val * 0.35 : 0.4,
                }}
              />
            ))}
          </div>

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

        {/* Right: Master Volume + Stop All Button */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2 bg-[#20242E] px-3 py-1.5 rounded-xl border border-white/[0.06]">
            <button
              type="button"
              onClick={() => audioEngine.setMasterVolume(masterVolume > 0 ? 0 : 0.82)}
              className="text-[#7C8596] hover:text-[#34D399] theme-transition cursor-pointer"
              aria-label="静音切换"
            >
              {masterVolume <= 0.01 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterVolume}
              onChange={(e) => audioEngine.setMasterVolume(parseFloat(e.target.value))}
              className="studio-slider w-20"
              aria-label="总音量"
            />
            <span className="text-[11px] text-[#9AA3B2] tabular-nums w-8 text-right">
              {Math.round(masterVolume * 100)}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => audioEngine.stopAll(false)}
            className="btn-studio flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>一键停止全部声音</span>
          </button>
        </div>
      </div>
    </div>
  );
};
