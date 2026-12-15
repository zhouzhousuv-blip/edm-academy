import React, { useState } from 'react';
import { Check, Pause, Play, Save, Shuffle, Sparkles } from 'lucide-react';
import {
  previewBassPattern,
  previewChordProgression,
  previewPadStyle,
  previewShortRiser,
} from '../../audio/labEngine';
import {
  BASS_PATTERN_OPTIONS,
  BassPatternId,
  GENRE_PRESETS,
  LabDropLayers,
  LabGenreDraft,
  PAD_STYLE_OPTIONS,
  PadStyleId,
} from '../../data/labPresets';

interface DropAssemblyStepProps {
  draft: LabGenreDraft;
  isLoopPlaying: boolean;
  isFull8BarPlaying: boolean;
  canSavePreset: boolean;
  saveFeedback: string | null;
  onSavePreset: () => void;
  onToggleLoop: () => void;
  onPlayFull8Bars: () => void;
  onToggleLayer: (layerKey: keyof LabDropLayers) => void;
  onApplyChordPreset: (chords: [string, string, string, string]) => void;
  onChangeBassPattern: (pattern: BassPatternId) => void;
  onChangePadStyle: (style: PadStyleId) => void;
}

const DROP_LAYER_CARDS: Array<{
  key: keyof LabDropLayers;
  label: string;
  english: string;
}> = [
  { key: 'drums', label: '鼓点', english: 'Drums' },
  { key: 'lead', label: '主旋律', english: 'Lead' },
  { key: 'sidechain', label: '侧链', english: 'Sidechain' },
  { key: 'riser', label: '上升扫频', english: 'Riser' },
  { key: 'preDropSilence', label: 'Drop 前留白', english: 'Pre-Drop Silence' },
  { key: 'bass', label: '贝斯', english: 'Bass' },
  { key: 'pad', label: '和弦垫', english: 'Pad' },
];

function sameChords(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}

export const DropAssemblyStep: React.FC<DropAssemblyStepProps> = ({
  draft,
  isLoopPlaying,
  isFull8BarPlaying,
  canSavePreset,
  saveFeedback,
  onSavePreset,
  onToggleLoop,
  onPlayFull8Bars,
  onToggleLayer,
  onApplyChordPreset,
  onChangeBassPattern,
  onChangePadStyle,
}) => {
  const preset = GENRE_PRESETS[draft.genreKey];
  const [saveHovered, setSaveHovered] = useState(false);
  const showPlayground = draft.layers.bass || draft.layers.pad;
  const rootChord = draft.chords[0] ?? 'Am';

  const handleRandomBass = () => {
    const others = BASS_PATTERN_OPTIONS.filter((o) => o.id !== draft.bassPattern);
    const pool = others.length > 0 ? others : BASS_PATTERN_OPTIONS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onChangeBassPattern(pick.id);
    void previewBassPattern(pick.id, rootChord, draft.bpm);
  };

  const handleRandomChord = () => {
    const others = preset.chordPresets.filter((cp) => !sameChords(draft.chords, cp.chords));
    const pool = others.length > 0 ? others : preset.chordPresets;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const nextChords = [...pick.chords] as [string, string, string, string];
    onApplyChordPreset(nextChords);
    void previewChordProgression(nextChords, draft.bpm);
  };

  const handleRandomPad = () => {
    const others = PAD_STYLE_OPTIONS.filter((o) => o.id !== draft.padStyle);
    const pool = others.length > 0 ? others : PAD_STYLE_OPTIONS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onChangePadStyle(pick.id);
    void previewPadStyle(pick.id, rootChord, draft.bpm);
  };

  const handleToggleCard = (key: keyof LabDropLayers) => {
    const willEnable = !(draft.layers[key] ?? true);
    onToggleLayer(key);
    if (key === 'riser' && willEnable) {
      void previewShortRiser();
    }
  };

  return (
    <div className="space-y-5">
      {/* Unified Compact Layer Switch Grid (All 7 Layers Together, Ear-First Minimal Cards) */}
      <div className="space-y-3">
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label={isLoopPlaying ? '暂停 Drop 循环试听' : '循环试听 Drop'}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer whitespace-nowrap ${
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

        {/* 2-col on mobile, 4-col on sm+ (4 + 3 compact rows; odd 7th card keeps standard single-column size) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {DROP_LAYER_CARDS.map((card) => {
            const isOn =
              card.key === 'preDropSilence'
                ? (draft.layers.preDropSilence ?? true)
                : draft.layers[card.key];
            return (
              <button
                key={card.key}
                type="button"
                role="checkbox"
                aria-checked={isOn}
                onClick={() => handleToggleCard(card.key)}
                className="group text-left px-3.5 py-3 rounded-xl border theme-transition cursor-pointer flex items-center justify-between gap-2 hover:border-[#10B981]/50 active:scale-[0.98]"
                style={{
                  backgroundColor: isOn ? '#1D222C' : '#13161D',
                  borderColor: isOn
                    ? 'rgba(16, 185, 129, 0.45)'
                    : 'rgba(255, 255, 255, 0.06)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#E8ECF2] leading-snug truncate">
                    {card.label}
                  </div>
                  <div className="text-[11px] text-[#9AA3B2] mt-0.5 truncate">
                    {card.english}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 theme-transition ${
                    isOn
                      ? 'bg-[#10B981] border border-[#10B981]'
                      : 'bg-transparent border border-[#64748B] group-hover:border-[#10B981]'
                  }`}
                >
                  {isOn && <Check className="w-3 h-3 text-white stroke-[2.5]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Bass & Chord Controls (Auto-collapses cleanly when Bass / Pad switches are OFF) */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.2,0,0,1)] ${
          showPlayground
            ? 'grid-rows-[1fr] opacity-100'
            : 'grid-rows-[0fr] opacity-0 pointer-events-none !mt-0'
        }`}
        aria-hidden={!showPlayground}
      >
        <div className="overflow-hidden">
          <div className="rounded-2xl bg-[#13161D] border border-white/[0.06] p-4 sm:p-5">
            {/* 1. Bass Rhythm Selector (Collapses when Bass Layer is OFF) */}
            <div
              className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.2,0,0,1)] ${
                draft.layers.bass
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
              aria-hidden={!draft.layers.bass}
            >
              <div className="overflow-hidden">
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-[#E8ECF2]/90">贝斯节奏</div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {BASS_PATTERN_OPTIONS.map((opt) => {
                      const isSelected = draft.bassPattern === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          tabIndex={draft.layers.bass ? 0 : -1}
                          onClick={() => {
                            onChangeBassPattern(opt.id);
                            void previewBassPattern(opt.id, rootChord, draft.bpm);
                          }}
                          className={`px-3 py-2 rounded-xl text-center text-[12px] font-medium cursor-pointer whitespace-nowrap ${
                            isSelected ? 'btn-studio-active' : 'btn-studio'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      tabIndex={draft.layers.bass ? 0 : -1}
                      onClick={handleRandomBass}
                      className="btn-studio px-3 py-2 rounded-xl inline-flex items-center justify-center gap-1.5 text-[12px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>随机</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Chord Progression & Pad Playing Style (Both collapse cleanly when Pad Layer is OFF) */}
            <div
              className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.2,0,0,1)] ${
                draft.layers.pad
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
              aria-hidden={!draft.layers.pad}
            >
              <div className="overflow-hidden">
                <div
                  className={`space-y-4 ${
                    draft.layers.bass ? 'pt-4 mt-4 border-t border-white/[0.06]' : ''
                  }`}
                >
                  {/* Chord Progression Presets */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[12px]">
                      <span className="font-medium text-[#E8ECF2]/90">和弦进行</span>
                      <span className="text-[11px] text-[#9AA3B2] tabular-nums">
                        ( {draft.chords.join(' - ')} )
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {preset.chordPresets.map((cp) => {
                        const isSelected = sameChords(draft.chords, cp.chords);
                        return (
                          <button
                            key={cp.name}
                            type="button"
                            tabIndex={draft.layers.pad ? 0 : -1}
                            onClick={() => {
                              const nextChords = [...cp.chords] as [string, string, string, string];
                              onApplyChordPreset(nextChords);
                              void previewChordProgression(nextChords, draft.bpm);
                            }}
                            className={`px-3 py-2 rounded-xl text-center text-[12px] font-medium cursor-pointer whitespace-nowrap ${
                              isSelected ? 'btn-studio-active' : 'btn-studio'
                            }`}
                          >
                            {cp.name}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        tabIndex={draft.layers.pad ? 0 : -1}
                        onClick={handleRandomChord}
                        className="btn-studio px-3 py-2 rounded-xl inline-flex items-center justify-center gap-1.5 text-[12px] font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>随机</span>
                      </button>
                    </div>
                  </div>

                  {/* Pad Playing Style Selector */}
                  <div className="pt-4 border-t border-white/[0.06] space-y-2">
                    <div className="text-[12px] font-medium text-[#E8ECF2]/90">和弦垫弹法</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {PAD_STYLE_OPTIONS.map((opt) => {
                        const isSelected = draft.padStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            tabIndex={draft.layers.pad ? 0 : -1}
                            onClick={() => {
                              onChangePadStyle(opt.id);
                              void previewPadStyle(opt.id, rootChord, draft.bpm);
                            }}
                            className={`px-3 py-2 rounded-xl text-center text-[12px] font-medium cursor-pointer whitespace-nowrap ${
                              isSelected ? 'btn-studio-active' : 'btn-studio'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        tabIndex={draft.layers.pad ? 0 : -1}
                        onClick={handleRandomPad}
                        className="btn-studio px-3 py-2 rounded-xl inline-flex items-center justify-center gap-1.5 text-[12px] font-medium cursor-pointer whitespace-nowrap"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>随机</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Final Actions at the Natural End of the Top-to-Bottom Workflow */}
      <div className="pt-5 border-t border-white/[0.06] flex items-center justify-end gap-2.5">
        {/* Save Custom Preset (Gray .btn-studio, disabled when unmodified) */}
        <div
          className="relative flex-1 sm:flex-none inline-flex items-center"
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setSaveHovered(true);
          }}
          onPointerLeave={() => setSaveHovered(false)}
        >
          <button
            type="button"
            onClick={onSavePreset}
            disabled={!canSavePreset}
            className="btn-studio w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer disabled:pointer-events-none whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saveFeedback ?? '保存方案'}</span>
          </button>

          {saveHovered && !saveFeedback && (
            <div
              role="tooltip"
              className="pointer-events-none absolute bottom-full right-0 mb-2 z-30 w-56 rounded-xl bg-[#171A21] border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.52)] px-3 py-2 text-left"
            >
              <div className="text-[12px] font-semibold text-[#E8ECF2] leading-snug">
                {canSavePreset ? '保存为自定义方案' : '暂未编辑当前内容'}
              </div>
              <div className="text-[11px] text-[#9AA3B2] mt-0.5 leading-snug">
                {canSavePreset
                  ? '保存到顶部流派栏末尾，随时切换试听或悬停删除'
                  : '先调整速度、鼓点、旋律或叠层，即可保存为新方案'}
              </div>
            </div>
          )}
        </div>

        {/* Primary Full 8-Bar Play CTA */}
        <button
          type="button"
          onClick={onPlayFull8Bars}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-[13px] font-semibold cursor-pointer whitespace-nowrap ${
            isFull8BarPlaying ? 'btn-studio-active playing-pulse' : 'btn-studio-active'
          }`}
        >
          {isFull8BarPlaying ? (
            <>
              <Pause className="w-4 h-4 fill-current" />
              <span>暂停连播</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>连播一遍</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
