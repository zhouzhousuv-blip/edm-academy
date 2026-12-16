import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { previewDrumHit } from '../../audio/labEngine';
import {
  createDrumMapFromIndices,
  DRUM_TRACK_META,
  DrumPatternMap,
  DrumTrackId,
  GENRE_PRESETS,
  LabGenreKey,
} from '../../data/labPresets';
import { LabPresetSelect } from './LabPresetSelect';

interface DrumSequencerStepProps {
  genreKey: LabGenreKey;
  drums: DrumPatternMap;
  currentDrumStep: number | null;
  isLoopPlaying: boolean;
  onToggleLoop: () => void;
  onToggleCell: (track: DrumTrackId, step: number) => void;
  onApplySkeleton: (nextDrums: DrumPatternMap) => void;
}

interface DrumRowTheme {
  bar: string;
  labelActive: string;
  subActive: string;
  labelHover: string;
  subHover: string;
  cellOn: string;
  cellOnNow: string;
  cellOffHover: string;
  cellOffNow: string;
}

const DRUM_ROW_THEMES: Record<DrumTrackId, DrumRowTheme> = {
  kick: {
    bar: 'bg-[#10B981]',
    labelActive: 'text-[#34D399]',
    subActive: 'text-[#34D399]/80',
    labelHover: 'group-hover/row:text-[#34D399]',
    subHover: 'group-hover/row:text-[#34D399]/75',
    cellOn: 'bg-[#10B981] border-[#34D399]/75',
    cellOnNow:
      'relative z-10 bg-[#34D399] border-[#A7F3D0] shadow-[0_0_0_1.5px_rgba(110,231,183,0.92),0_0_22px_4px_rgba(16,185,129,0.88)]',
    cellOffHover: 'hover:border-[#10B981]/50',
    cellOffNow: 'bg-[#222733] border-[#10B981]/60',
  },
  snare: {
    bar: 'bg-[#E09236]',
    labelActive: 'text-[#F2AE57]',
    subActive: 'text-[#F2AE57]/80',
    labelHover: 'group-hover/row:text-[#F2AE57]',
    subHover: 'group-hover/row:text-[#F2AE57]/75',
    cellOn: 'bg-[#E09236] border-[#F2AE57]/75',
    cellOnNow:
      'relative z-10 bg-[#F6B764] border-[#FDE6B8] shadow-[0_0_0_1.5px_rgba(252,209,151,0.92),0_0_22px_4px_rgba(242,174,87,0.88)]',
    cellOffHover: 'hover:border-[#E09236]/55',
    cellOffNow: 'bg-[#222733] border-[#E09236]/60',
  },
  clap: {
    bar: 'bg-[#D96B78]',
    labelActive: 'text-[#EC8995]',
    subActive: 'text-[#EC8995]/80',
    labelHover: 'group-hover/row:text-[#EC8995]',
    subHover: 'group-hover/row:text-[#EC8995]/75',
    cellOn: 'bg-[#D96B78] border-[#EC8995]/75',
    cellOnNow:
      'relative z-10 bg-[#F0919D] border-[#FCD5DA] shadow-[0_0_0_1.5px_rgba(248,182,190,0.92),0_0_22px_4px_rgba(236,137,149,0.88)]',
    cellOffHover: 'hover:border-[#D96B78]/55',
    cellOffNow: 'bg-[#222733] border-[#D96B78]/60',
  },
  chat: {
    bar: 'bg-[#38A3C7]',
    labelActive: 'text-[#5BBCE0]',
    subActive: 'text-[#5BBCE0]/80',
    labelHover: 'group-hover/row:text-[#5BBCE0]',
    subHover: 'group-hover/row:text-[#5BBCE0]/75',
    cellOn: 'bg-[#38A3C7] border-[#5BBCE0]/75',
    cellOnNow:
      'relative z-10 bg-[#64C4E6] border-[#C4ECF9] shadow-[0_0_0_1.5px_rgba(150,216,238,0.92),0_0_22px_4px_rgba(91,188,224,0.88)]',
    cellOffHover: 'hover:border-[#38A3C7]/55',
    cellOffNow: 'bg-[#222733] border-[#38A3C7]/60',
  },
  ohat: {
    bar: 'bg-[#8A7CD8]',
    labelActive: 'text-[#A699EB]',
    subActive: 'text-[#A699EB]/80',
    labelHover: 'group-hover/row:text-[#A699EB]',
    subHover: 'group-hover/row:text-[#A699EB]/75',
    cellOn: 'bg-[#8A7CD8] border-[#A699EB]/75',
    cellOnNow:
      'relative z-10 bg-[#B1A5F0] border-[#E3DDFB] shadow-[0_0_0_1.5px_rgba(203,194,246,0.92),0_0_22px_4px_rgba(166,153,235,0.88)]',
    cellOffHover: 'hover:border-[#8A7CD8]/55',
    cellOffNow: 'bg-[#222733] border-[#8A7CD8]/60',
  },
};

function isSameDrumMap(a: DrumPatternMap, b: DrumPatternMap): boolean {
  const keys: DrumTrackId[] = ['kick', 'snare', 'clap', 'chat', 'ohat'];
  for (const k of keys) {
    for (let i = 0; i < 16; i++) {
      if (a[k][i] !== b[k][i]) return false;
    }
  }
  return true;
}

export const DrumSequencerStep: React.FC<DrumSequencerStepProps> = ({
  genreKey,
  drums,
  currentDrumStep,
  isLoopPlaying,
  onToggleLoop,
  onToggleCell,
  onApplySkeleton,
}) => {
  const [flashingTrack, setFlashingTrack] = useState<DrumTrackId | null>(null);
  const genreDrumPresets = GENRE_PRESETS[genreKey].drumPresets;
  const matchedPreset =
    genreDrumPresets.find((preset) =>
      isSameDrumMap(drums, createDrumMapFromIndices(preset.drums))
    ) ?? null;

  const handleAuditionDrum = (track: DrumTrackId) => {
    setFlashingTrack(track);
    void previewDrumHit(track);
    window.setTimeout(() => {
      setFlashingTrack((prev) => (prev === track ? null : prev));
    }, 180);
  };

  const handleCellClick = (track: DrumTrackId, col: number, isCurrentlyActive: boolean) => {
    onToggleCell(track, col);
    if (!isCurrentlyActive) {
      void previewDrumHit(track, { onlyWhenIdle: true });
    }
  };

  return (
    <div className="space-y-3">
      {/* Quick Skeleton Recipe Dropdown + Subtle Audition Trigger */}
      <div className="flex items-center justify-start gap-2">
        <LabPresetSelect
          options={genreDrumPresets}
          selectedId={matchedPreset?.id ?? null}
          customLabel="自定义"
          ariaLabel="选择鼓点骨架配方"
          align="left"
          onSelect={(id) => {
            const target = genreDrumPresets.find((p) => p.id === id);
            if (target) onApplySkeleton(createDrumMapFromIndices(target.drums));
          }}
        />

        <button
          type="button"
          onClick={onToggleLoop}
          aria-label={isLoopPlaying ? '暂停鼓点试听' : '试听鼓点循环'}
          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer whitespace-nowrap ${
            isLoopPlaying ? 'btn-studio-active playing-pulse' : 'btn-studio'
          }`}
        >
          {isLoopPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span>暂停</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>试听</span>
            </>
          )}
        </button>
      </div>

      {/* 5 x 16 Drum Step Grid (Sticky Compact Left Labels on Narrow Mobile) */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="min-w-[760px] rounded-2xl bg-[#0F1115] border border-white/[0.06] p-3 space-y-2">
          {/* Step Number Row (1–16, downbeats 1/5/9/13 bold, no dots or playback highlight) */}
          <div className="grid grid-cols-[72px_1fr] sm:grid-cols-[80px_1fr] gap-2 items-center">
            <div className="sticky left-0 z-20 bg-[#0F1115] pl-2.5 text-[10px] text-[#7C8596] text-left select-none">
              鼓组
            </div>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
              {[0, 1, 2, 3].map((groupIdx) => (
                <div key={groupIdx} className="grid grid-cols-4 gap-1">
                  {[0, 1, 2, 3].map((offset) => {
                    const stepNum = groupIdx * 4 + offset + 1;
                    const isDownbeat = offset === 0;
                    return (
                      <div
                        key={stepNum}
                        className={`text-center text-[11px] tabular-nums leading-none py-0.5 text-[#7C8596] select-none ${
                          isDownbeat ? 'font-bold' : 'font-normal'
                        }`}
                      >
                        {stepNum}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* 5 Drum Instrument Rows */}
          {DRUM_TRACK_META.map((track) => {
            const row = drums[track.id];
            const isFlashing = flashingTrack === track.id;
            const theme = DRUM_ROW_THEMES[track.id];

            return (
              <div
                key={track.id}
                className="group/row grid grid-cols-[72px_1fr] sm:grid-cols-[80px_1fr] gap-2 items-center"
              >
                {/* Left Audition Drum Button: Borderless, transparent, left-aligned with 3px track color bar */}
                <div className="sticky left-0 z-20 bg-[#0F1115] self-stretch flex items-center">
                  <button
                    type="button"
                    onClick={() => handleAuditionDrum(track.id)}
                    title={`点击单独试听 ${track.label} (${track.english})`}
                    className="w-full h-full min-h-[36px] pl-0.5 pr-0.5 rounded-lg flex items-center gap-2 text-left theme-transition cursor-pointer"
                  >
                    <span
                      className={`w-[3px] h-7 rounded-full shrink-0 transition-transform duration-150 ${theme.bar} ${
                        isFlashing ? 'scale-y-110 brightness-125' : 'opacity-90 group-hover/row:opacity-100'
                      }`}
                    />
                    <span className="min-w-0 flex flex-col items-start justify-center">
                      <span
                        className={`text-[12px] font-semibold leading-tight truncate max-w-full theme-transition ${
                          isFlashing ? theme.labelActive : `text-[#E8ECF2] ${theme.labelHover}`
                        }`}
                      >
                        {track.label}
                      </span>
                      <span
                        className={`text-[10px] leading-tight mt-0.5 truncate max-w-full theme-transition ${
                          isFlashing ? theme.subActive : `text-[#7C8596] ${theme.subHover}`
                        }`}
                      >
                        {track.english}
                      </span>
                    </span>
                  </button>
                </div>

                {/* 16 Step Toggle Cells (Uniform Dark Default + Low-Saturation Per-Track Highlight, 4x4 Spaced) */}
                <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                  {[0, 1, 2, 3].map((groupIdx) => (
                    <div key={groupIdx} className="grid grid-cols-4 gap-1">
                      {[0, 1, 2, 3].map((offset) => {
                        const col = groupIdx * 4 + offset;
                        const active = row[col];
                        const isCurrentCol = currentDrumStep === col;

                        return (
                          <button
                            key={col}
                            type="button"
                            aria-label={`${track.label} 第 ${col + 1} 格${active ? '（已点亮）' : ''}`}
                            aria-pressed={active}
                            onClick={() => handleCellClick(track.id, col, active)}
                            className={`w-full aspect-square rounded-lg border cursor-pointer ${
                              isCurrentCol
                                ? 'transition-none'
                                : 'transition-[background-color,border-color,box-shadow] duration-150 ease-out'
                            } ${
                              active
                                ? isCurrentCol
                                  ? theme.cellOnNow
                                  : theme.cellOn
                                : isCurrentCol
                                  ? theme.cellOffNow
                                  : `bg-[#171A21] border-white/[0.06] ${theme.cellOffHover}`
                            }`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
