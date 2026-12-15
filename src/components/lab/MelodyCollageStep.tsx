import React, { useState } from 'react';
import { ChevronDown, Pause, Play } from 'lucide-react';
import { previewChordVoicing, previewMelodyNote } from '../../audio/labEngine';
import { GENRE_PRESETS, LabGenreKey } from '../../data/labPresets';
import { LabPresetSelect } from './LabPresetSelect';

interface MelodyCollageStepProps {
  genreKey: LabGenreKey;
  melody: (number | null)[];
  chords: [string, string, string, string];
  currentMelodyStep: number | null;
  currentChordIndex: number | null;
  isLoopPlaying: boolean;
  onToggleLoop: () => void;
  onToggleMelodyCell: (col: number, row: number) => void;
  onApplyMelodyPreset: (nextMelody: (number | null)[]) => void;
  onChangeChord: (slotIndex: number, nextChord: string) => void;
}

function isSameMelody(a: (number | null)[], b: (number | null)[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const MelodyCollageStep: React.FC<MelodyCollageStepProps> = ({
  genreKey,
  melody,
  chords,
  currentMelodyStep,
  currentChordIndex,
  isLoopPlaying,
  onToggleLoop,
  onToggleMelodyCell,
  onApplyMelodyPreset,
  onChangeChord,
}) => {
  const [editingChordSlot, setEditingChordSlot] = useState<number | null>(null);
  const preset = GENRE_PRESETS[genreKey];
  const scaleNotes = preset.scaleNotes;
  const matchedMelodyPreset =
    preset.melodyPresets.find((mp) => isSameMelody(melody, mp.melody)) ?? null;

  const handleCellClick = (col: number, row: number) => {
    const isTurningOff = melody[col] === row;
    onToggleMelodyCell(col, row);
    if (!isTurningOff) {
      const pitch = scaleNotes[row];
      if (pitch) void previewMelodyNote(pitch);
    }
  };

  const handlePickChord = (slotIdx: number, chordName: string) => {
    onChangeChord(slotIdx, chordName);
    setEditingChordSlot(null);
    void previewChordVoicing(chordName);
  };

  return (
    <div className="space-y-3">
      {/* Quick Melody Recipe Dropdown + Subtle Audition Trigger (Symmetrical with Step 1) */}
      <div className="flex items-center justify-start gap-2">
        <LabPresetSelect
          options={preset.melodyPresets}
          selectedId={matchedMelodyPreset?.id ?? null}
          customLabel="自定义"
          ariaLabel="选择旋律配方"
          align="left"
          onSelect={(id) => {
            const target = preset.melodyPresets.find((mp) => mp.id === id);
            if (target) onApplyMelodyPreset([...target.melody]);
          }}
        />

        <button
          type="button"
          onClick={onToggleLoop}
          aria-label={isLoopPlaying ? '暂停旋律试听' : '试听旋律联动'}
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

      {/* 8 x 16 Monophonic Safe-Scale Melody Grid + Aligned 4-Slot Chord Strip */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="min-w-[580px] rounded-2xl bg-[#0F1115] border border-white/[0.06] p-3 space-y-2.5">
          {/* Step Number Row (1–16, segment starts 1/5/9/13 bold, no dots or playback highlight) */}
          <div className="grid grid-cols-[36px_1fr] sm:grid-cols-[44px_1fr] gap-2 items-center">
            <div className="sticky left-0 z-20 bg-[#0F1115] pl-1 text-[10px] text-[#7C8596] text-left select-none">
              音高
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

          {/* 8 Pitch Rows (High -> Low, Index 0..7) */}
          <div className="space-y-1">
            {scaleNotes.map((pitch, rowIdx) => (
              <div
                key={`${pitch}-${rowIdx}`}
                className="grid grid-cols-[36px_1fr] sm:grid-cols-[44px_1fr] gap-2 items-center"
              >
                {/* Sticky Borderless Left-Aligned Pitch Label */}
                <div className="sticky left-0 z-20 bg-[#0F1115]">
                  <div className="h-7 pl-1 flex items-center justify-start text-[11px] font-medium text-[#9AA3B2] tabular-nums select-none">
                    {pitch}
                  </div>
                </div>

                {/* 16 Columns (Strict 2-Color Palette, Grouped 4x4 by Spacing) */}
                <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                  {[0, 1, 2, 3].map((groupIdx) => (
                    <div key={groupIdx} className="grid grid-cols-4 gap-1">
                      {[0, 1, 2, 3].map((offset) => {
                        const col = groupIdx * 4 + offset;
                        const isLit = melody[col] === rowIdx;
                        const isCurrentCol = currentMelodyStep === col;

                        return (
                          <button
                            key={col}
                            type="button"
                            aria-label={`第 ${col + 1} 拍 ${pitch}${isLit ? '（已选中）' : ''}`}
                            aria-pressed={isLit}
                            onClick={() => handleCellClick(col, rowIdx)}
                            className={`h-7 rounded-md border cursor-pointer ${
                              isCurrentCol
                                ? 'transition-none'
                                : 'transition-[background-color,border-color,box-shadow] duration-150 ease-out'
                            } ${
                              isLit
                                ? isCurrentCol
                                  ? 'relative z-10 bg-[#34D399] border-[#A7F3D0] shadow-[0_0_0_1.5px_rgba(110,231,183,0.95),0_0_22px_4px_rgba(16,185,129,0.92)]'
                                  : 'bg-[#10B981] border-[#34D399]/75'
                                : isCurrentCol
                                  ? 'bg-[#222733] border-[#10B981]/55'
                                  : 'bg-[#171A21] border-white/[0.06] hover:border-[#10B981]/45'
                            }`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Aligned Bottom 4-Slot Chord Strip (1 Chord = 4 Melody Columns = Half Bar) */}
          <div className="pt-2 border-t border-white/[0.06] grid grid-cols-[36px_1fr] sm:grid-cols-[44px_1fr] gap-2 items-center">
            <div className="sticky left-0 z-20 bg-[#0F1115] pl-1 h-10 flex items-center justify-start text-[11px] font-medium text-[#9AA3B2]">
              和弦
            </div>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
              {chords.map((chordName, slotIdx) => {
                const isActiveSlot = currentChordIndex === slotIdx;
                const isEditing = editingChordSlot === slotIdx;

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() =>
                      setEditingChordSlot((prev) => (prev === slotIdx ? null : slotIdx))
                    }
                    className={`h-10 px-3 rounded-xl flex items-center justify-between gap-1.5 text-[13px] font-semibold cursor-pointer ${
                      isEditing
                        ? 'btn-studio-active'
                        : isActiveSlot
                          ? 'bg-[#10B981]/18 border border-[#10B981]/60 text-[#34D399] theme-transition'
                          : 'btn-studio'
                    }`}
                  >
                    <span className="tabular-nums">{chordName}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-normal opacity-80">
                      <span className="hidden sm:inline">换和弦</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isEditing ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Mini Chord Picker Bar (Appears right under the 4-slot bar when a slot is clicked) */}
          {editingChordSlot !== null && (
            <div className="grid grid-cols-[36px_1fr] sm:grid-cols-[44px_1fr] gap-2 items-center">
              <div />
              <div className="p-2.5 rounded-xl bg-[#171A21] border border-[#10B981]/35 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#9AA3B2]">
                  替换第 {editingChordSlot + 1} 格和弦（安全池，切换后贝斯与垫音实时跟随）：
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {preset.chordPool.map((poolChord) => {
                    const isSelected = chords[editingChordSlot] === poolChord;
                    return (
                      <button
                        key={poolChord}
                        type="button"
                        onClick={() => handlePickChord(editingChordSlot, poolChord)}
                        className={`px-3 py-1 rounded-xl text-[12px] font-semibold cursor-pointer ${
                          isSelected ? 'btn-studio-active' : 'btn-studio'
                        }`}
                      >
                        {poolChord}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
