import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  getLabVisualState,
  LabPlayMode,
  LabVisualState,
  playLabFull8Bars,
  stopLabPlayback,
  subscribeLabVisuals,
  toggleLabStepLoop,
  updateLabLiveDraft,
} from '../../audio/labEngine';
import {
  BassPatternId,
  cloneLabDraft,
  createDefaultDraft,
  createInitialDraftRecord,
  DrumPatternMap,
  DrumTrackId,
  GENRE_PRESETS,
  isDraftModified,
  LAB_GENRE_ORDER,
  LabDropLayers,
  LabGenreDraft,
  LabGenreKey,
  LabStepId,
  LeadTimbreId,
  PadStyleId,
  SavedLabPreset,
} from '../../data/labPresets';
import { PlaybackState } from '../../types/edm';
import { DropAssemblyStep } from '../lab/DropAssemblyStep';
import { DrumSequencerStep } from '../lab/DrumSequencerStep';
import { LabTimelineSectionClick, LabTimelineWaveform } from '../lab/LabTimelineWaveform';
import { MelodyCollageStep } from '../lab/MelodyCollageStep';

interface LabModuleProps {
  playback: PlaybackState;
}

const STEP_TABS: Array<{
  id: LabStepId;
  num: number;
  title: string;
  mobileTitle: string;
  guide: string;
}> = [
  {
    id: 'drums',
    num: 1,
    title: '鼓点步进器',
    mobileTitle: '鼓点',
    guide:
      '横着是时间，1 小节被切成 16 格，从左到右一格格往前走；竖着是乐器，一行一种鼓。点亮哪格，播放头走到那格时那种鼓就响。顶部选的流派已经配好一套律动，直接改格子就行。',
  },
  {
    id: 'melody',
    num: 2,
    title: '旋律拼贴',
    mobileTitle: '旋律',
    guide:
      '还是 16 格，但竖着变成了音高：越往上音越高。点一格就会在那个时刻放一个音，上方可以随时切换旋律配方和主音乐器（超锯齿、拨弦、人声切片、钢琴）——流派已经帮你配好了一套，改哪格都行。底下四格是这段的和弦进行，旋律贴着和弦走就不会难听——点任意一格和弦就能换一个，贝斯和和弦垫会跟着走。试听时你的鼓点会一起响，旋律是长在骨架上的。',
  },
  {
    id: 'drop',
    num: 3,
    title: 'Drop 拼装',
    mobileTitle: 'Drop',
    guide:
      'Drop 就是把所有层同时叠满的那一刻。下面每一层都可以随时开关——除了你刚做的鼓点和主旋律，还默认配好了贝斯、和弦垫、侧链，以及爆发前的上升扫频 Riser 与留白。先点「试听」逐层开关听听每层在干什么，再点「连播一遍」，顺着上方时间线从前奏一路冲进爆发。',
  },
];

const CUSTOM_PRESETS_STORAGE_KEY = 'edm-academy-lab-custom-presets-v1';

type LabActiveSelection =
  | { kind: 'genre'; key: LabGenreKey }
  | { kind: 'custom'; id: string };

function isValidGenreKey(key: unknown): key is LabGenreKey {
  return typeof key === 'string' && key in GENRE_PRESETS;
}

function loadSavedPresetsFromStorage(): SavedLabPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: SavedLabPreset[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item.id === 'string' &&
        typeof item.num === 'number' &&
        typeof item.name === 'string' &&
        item.draft &&
        isValidGenreKey(item.draft.genreKey) &&
        typeof item.draft.bpm === 'number' &&
        Array.isArray(item.draft.melody) &&
        Array.isArray(item.draft.chords) &&
        item.draft.drums &&
        item.draft.layers
      ) {
        valid.push({
          id: item.id,
          num: item.num,
          name: item.name,
          draft: cloneLabDraft(item.draft as LabGenreDraft),
        });
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export const LabModule: React.FC<LabModuleProps> = ({ playback }) => {
  // Per-genre in-memory draft storage so switching genres never loses edits
  const [draftsByGenre, setDraftsByGenre] = useState<Record<LabGenreKey, LabGenreDraft>>(
    () => createInitialDraftRecord()
  );
  // User-saved custom presets persisted in localStorage
  const [savedPresets, setSavedPresets] = useState<SavedLabPreset[]>(() =>
    loadSavedPresetsFromStorage()
  );
  // Per-custom-preset working drafts so editing a saved scheme is tracked cleanly
  const [savedDraftsById, setSavedDraftsById] = useState<Record<string, LabGenreDraft>>(() => {
    const initial = loadSavedPresetsFromStorage();
    const record: Record<string, LabGenreDraft> = {};
    for (const preset of initial) {
      record[preset.id] = cloneLabDraft(preset.draft);
    }
    return record;
  });
  const [activeSelection, setActiveSelection] = useState<LabActiveSelection>({
    kind: 'genre',
    key: 'epic',
  });
  const [activeStep, setActiveStep] = useState<LabStepId>('drums');
  const [visual, setVisual] = useState<LabVisualState>(() => getLabVisualState());
  const [bpmHovered, setBpmHovered] = useState(false);
  const [resetHovered, setResetHovered] = useState(false);
  const [bpmFeedback, setBpmFeedback] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [scrollEdges, setScrollEdges] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const bpmTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const genreScrollRef = useRef<HTMLDivElement | null>(null);

  const activeSavedPreset = useMemo(
    () =>
      activeSelection.kind === 'custom'
        ? (savedPresets.find((p) => p.id === activeSelection.id) ?? null)
        : null,
    [activeSelection, savedPresets]
  );

  const activeDraft = useMemo<LabGenreDraft>(() => {
    if (activeSavedPreset) {
      return savedDraftsById[activeSavedPreset.id] ?? activeSavedPreset.draft;
    }
    const key: LabGenreKey =
      activeSelection.kind === 'genre' ? activeSelection.key : 'epic';
    return draftsByGenre[key];
  }, [activeSavedPreset, savedDraftsById, activeSelection, draftsByGenre]);

  const activeGenreKey = activeDraft.genreKey;
  const activePreset = GENRE_PRESETS[activeGenreKey];
  const [minBpm, maxBpm] = activePreset.bpmRange;
  const activeBaseline = activeSavedPreset ? activeSavedPreset.draft : undefined;
  const modifiedCurrent = useMemo(
    () => isDraftModified(activeDraft, activeBaseline),
    [activeDraft, activeBaseline]
  );

  // Persist custom presets to localStorage whenever added/deleted
  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(savedPresets));
    } catch {
      // ignore storage quota / private mode errors
    }
  }, [savedPresets]);

  // Subscribe to real-time 16th-note step & phase updates from labEngine
  useEffect(() => {
    return subscribeLabVisuals(setVisual);
  }, []);

  useEffect(() => {
    return () => {
      if (bpmTimerRef.current !== null) {
        window.clearTimeout(bpmTimerRef.current);
      }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Track horizontal scroll overflow for top genre + custom preset bar
  const updateScrollEdges = useCallback(() => {
    const el = genreScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setScrollEdges({
      left: el.scrollLeft > 4,
      right: maxScroll > 4 && el.scrollLeft < maxScroll - 4,
    });
  }, []);

  useEffect(() => {
    const el = genreScrollRef.current;
    if (!el) return;
    updateScrollEdges();

    const ro = new ResizeObserver(() => updateScrollEdges());
    ro.observe(el);

    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
        e.preventDefault();
        updateScrollEdges();
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', handleWheel);
    };
  }, [updateScrollEdges, savedPresets.length]);

  const scrollGenreBarBy = (deltaPx: number) => {
    const el = genreScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: deltaPx, behavior: 'smooth' });
  };

  // Push live draft & active step into audio engine whenever modified (instant real-time playback response)
  useEffect(() => {
    updateLabLiveDraft(activeDraft, activeStep);
  }, [activeDraft, activeStep]);

  const isStepLoopPlaying =
    playback.isPlaying && playback.sourceKind === 'lab-switches';
  const isFull8BarPlaying =
    playback.isPlaying && playback.sourceKind === 'lab-climax';
  const isLabPlaying = isStepLoopPlaying || isFull8BarPlaying;

  const playMode: LabPlayMode = isFull8BarPlaying
    ? 'full-8bar'
    : isStepLoopPlaying
      ? 'step-loop'
      : 'idle';

  const updateCurrentDraft = (updater: (prev: LabGenreDraft) => LabGenreDraft) => {
    if (activeSavedPreset) {
      const presetId = activeSavedPreset.id;
      setSavedDraftsById((prev) => ({
        ...prev,
        [presetId]: updater(prev[presetId] ?? cloneLabDraft(activeSavedPreset.draft)),
      }));
    } else {
      setDraftsByGenre((prev) => ({
        ...prev,
        [activeGenreKey]: updater(prev[activeGenreKey]),
      }));
    }
  };

  const handleSelectGenre = (nextGenre: LabGenreKey) => {
    if (activeSelection.kind === 'genre' && activeSelection.key === nextGenre) return;
    // If full 8-bar showcase is running, stop cleanly so intro/riser don't straddle two genres
    if (isFull8BarPlaying) {
      stopLabPlayback();
    }
    setActiveSelection({ kind: 'genre', key: nextGenre });
  };

  const handleSelectSavedPreset = (presetId: string) => {
    if (activeSelection.kind === 'custom' && activeSelection.id === presetId) return;
    if (isFull8BarPlaying) {
      stopLabPlayback();
    }
    setActiveSelection({ kind: 'custom', id: presetId });
  };

  const handleResetCurrentGenre = () => {
    if (activeSavedPreset) {
      const presetId = activeSavedPreset.id;
      setSavedDraftsById((prev) => ({
        ...prev,
        [presetId]: cloneLabDraft(activeSavedPreset.draft),
      }));
    } else {
      setDraftsByGenre((prev) => ({
        ...prev,
        [activeGenreKey]: createDefaultDraft(activeGenreKey),
      }));
    }
  };

  const handleSaveCustomPreset = () => {
    if (!modifiedCurrent) return;

    const usedNums = new Set(savedPresets.map((p) => p.num));
    let nextNum = 1;
    while (usedNums.has(nextNum)) {
      nextNum++;
    }

    const newPreset: SavedLabPreset = {
      id: `custom-${Date.now()}-${nextNum}`,
      num: nextNum,
      name: `自定义${nextNum}`,
      draft: cloneLabDraft(activeDraft),
    };

    setSavedPresets((prev) => [...prev, newPreset]);
    setSavedDraftsById((prev) => {
      const next = {
        ...prev,
        [newPreset.id]: cloneLabDraft(newPreset.draft),
      };
      // Restore source custom preset back to its saved snapshot so the new preset owns the new edits cleanly
      if (activeSavedPreset) {
        next[activeSavedPreset.id] = cloneLabDraft(activeSavedPreset.draft);
      }
      return next;
    });

    // If saved from a built-in genre, restore that built-in genre back to factory default
    if (!activeSavedPreset) {
      setDraftsByGenre((prev) => ({
        ...prev,
        [activeGenreKey]: createDefaultDraft(activeGenreKey),
      }));
    }

    setActiveSelection({ kind: 'custom', id: newPreset.id });

    setSaveFeedback(`已保存「${newPreset.name}」`);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setSaveFeedback(null);
      saveTimerRef.current = null;
    }, 1800);

    // Smoothly scroll top preset bar to reveal the newly saved custom scheme
    requestAnimationFrame(() => {
      const el = genreScrollRef.current;
      if (el) {
        el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
        updateScrollEdges();
      }
    });
  };

  const handleDeleteSavedPreset = (presetId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const targetIdx = savedPresets.findIndex((p) => p.id === presetId);
    if (targetIdx === -1) return;
    const target = savedPresets[targetIdx];
    const remaining = savedPresets.filter((p) => p.id !== presetId);

    setSavedPresets(remaining);
    setSavedDraftsById((prev) => {
      const next = { ...prev };
      delete next[presetId];
      return next;
    });

    if (activeSelection.kind === 'custom' && activeSelection.id === presetId) {
      if (isFull8BarPlaying) {
        stopLabPlayback();
      }
      if (remaining.length > 0) {
        const fallback = remaining[Math.max(0, targetIdx - 1)];
        setActiveSelection({ kind: 'custom', id: fallback.id });
      } else {
        setActiveSelection({ kind: 'genre', key: target.draft.genreKey });
      }
    }
  };

  const handleAdjustBpm = (delta: number) => {
    const [lo, hi] = activePreset.bpmRange;
    const next = Math.max(lo, Math.min(hi, activeDraft.bpm + delta));
    if (next !== activeDraft.bpm) {
      updateCurrentDraft((prev) => ({ ...prev, bpm: next }));
    }

    const feedback =
      delta > 0
        ? next === activeDraft.bpm
          ? `已到本流派最快舒适速度 ${hi} BPM`
          : `节奏加快 · ${next} BPM（更紧凑有冲刺感）`
        : next === activeDraft.bpm
          ? `已到本流派最慢舒适速度 ${lo} BPM`
          : `节奏放慢 · ${next} BPM（更稳重有空间感）`;

    setBpmFeedback(feedback);
    if (bpmTimerRef.current !== null) {
      window.clearTimeout(bpmTimerRef.current);
    }
    bpmTimerRef.current = window.setTimeout(() => {
      setBpmFeedback(null);
      bpmTimerRef.current = null;
    }, 1800);
  };

  // ---- Step 1: Drum Handlers ----
  const handleToggleDrumCell = (track: DrumTrackId, stepIdx: number) => {
    updateCurrentDraft((prev) => {
      const nextTrack = [...prev.drums[track]];
      nextTrack[stepIdx] = !nextTrack[stepIdx];
      return {
        ...prev,
        drums: {
          ...prev.drums,
          [track]: nextTrack,
        },
      };
    });
  };

  const handleApplyDrumSkeleton = (nextDrums: DrumPatternMap) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      drums: {
        kick: [...nextDrums.kick],
        snare: [...nextDrums.snare],
        clap: [...nextDrums.clap],
        chat: [...nextDrums.chat],
        ohat: [...nextDrums.ohat],
      },
    }));
  };

  // ---- Step 2: Melody & Chord Handlers ----
  const handleToggleMelodyCell = (col: number, row: number) => {
    updateCurrentDraft((prev) => {
      const nextMelody = [...prev.melody];
      // Strict monophonic column rule: clicking lit cell turns it off, clicking new row replaces old note
      nextMelody[col] = nextMelody[col] === row ? null : row;
      return {
        ...prev,
        melody: nextMelody,
      };
    });
  };

  const handleApplyMelodyPreset = (nextMelody: (number | null)[]) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      melody: [...nextMelody],
    }));
  };

  const handleChangeLeadTimbre = (nextTimbre: LeadTimbreId) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      leadTimbre: nextTimbre,
    }));
  };

  const handleChangeChord = (slotIndex: number, nextChord: string) => {
    updateCurrentDraft((prev) => {
      const nextChords = [...prev.chords] as [string, string, string, string];
      nextChords[slotIndex] = nextChord;
      return {
        ...prev,
        chords: nextChords,
      };
    });
  };

  // ---- Step 3: Drop Layer & Harmony Handlers ----
  const handleToggleLayer = (layerKey: keyof LabDropLayers) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      layers: {
        ...prev.layers,
        [layerKey]: !(prev.layers[layerKey] ?? true),
      },
    }));
  };

  const handleApplyChordPreset = (chords: [string, string, string, string]) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      chords,
    }));
  };

  const handleChangeBassPattern = (pattern: BassPatternId) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      bassPattern: pattern,
    }));
  };

  const handleChangePadStyle = (style: PadStyleId) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      padStyle: style,
    }));
  };

  const handlePlayTimelineSection = (section: LabTimelineSectionClick) => {
    if (section === 'drop') {
      void toggleLabStepLoop(activeDraft, activeStep);
      return;
    }
    if (isFull8BarPlaying && visual.phase === section) {
      stopLabPlayback();
      return;
    }
    void playLabFull8Bars(activeDraft, { startPhase: section, forceRestart: true });
  };

  const activeStepIndex = STEP_TABS.findIndex((t) => t.id === activeStep);

  const handleToggleStepLoop = () => {
    void toggleLabStepLoop(activeDraft, activeStep);
  };

  return (
    <section className="space-y-5 sm:space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
          互动实验室
        </h1>
        <p className="text-[14px] text-[#9AA3B2] mt-1.5 max-w-2xl leading-relaxed">
          我们提供了几个流派，建议先体验它们之间的律动，在此基础上再 DIY 属于自己风格的 Drop 并保存。
        </p>
      </div>

      {/* 1. Top Genre Switcher + Saved Custom Schemes + Compact 8-Bar Global Timeline */}
      <div className="studio-card p-3.5 sm:p-4 space-y-3.5">
        {/* Scrollable Pill Row: 5 Built-in Genres + User Saved Custom Schemes */}
        <div className="relative flex items-center gap-1">
          {scrollEdges.left && (
            <button
              type="button"
              aria-label="向左滚动查看流派"
              onClick={() => scrollGenreBarBy(-220)}
              className="btn-studio shrink-0 w-7 h-7 rounded-xl inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <div
            ref={genreScrollRef}
            role="tablist"
            aria-label="选择电音流派预设与自定义方案"
            onScroll={updateScrollEdges}
            className="no-scrollbar flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto flex-nowrap py-0.5"
          >
            {LAB_GENRE_ORDER.map((gKey) => {
              const g = GENRE_PRESETS[gKey];
              const isSelected =
                activeSelection.kind === 'genre' && activeSelection.key === gKey;
              const hasDraftEdits = isDraftModified(draftsByGenre[gKey]);

              return (
                <button
                  key={gKey}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectGenre(gKey)}
                  className={`relative shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer whitespace-nowrap ${
                    isSelected ? 'btn-studio-active' : 'btn-studio'
                  }`}
                >
                  <span>{g.name}</span>
                  {hasDraftEdits && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-[#0F1115]' : 'bg-[#10B981]'
                      }`}
                    />
                  )}
                </button>
              );
            })}

            {savedPresets.length > 0 && (
              <span
                aria-hidden="true"
                className="w-px h-4 bg-white/[0.1] shrink-0 mx-0.5"
              />
            )}

            {savedPresets.map((preset) => {
              const isSelected =
                activeSelection.kind === 'custom' && activeSelection.id === preset.id;
              const livePresetDraft = savedDraftsById[preset.id] ?? preset.draft;
              const hasCustomEdits = isDraftModified(livePresetDraft, preset.draft);

              return (
                <div
                  key={preset.id}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => handleSelectSavedPreset(preset.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectSavedPreset(preset.id);
                    }
                  }}
                  className={`group relative shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer whitespace-nowrap select-none ${
                    isSelected ? 'btn-studio-active' : 'btn-studio'
                  }`}
                >
                  <span>{preset.name}</span>
                  {hasCustomEdits && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-[#0F1115]' : 'bg-[#10B981]'
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`删除${preset.name}`}
                    onClick={(e) => handleDeleteSavedPreset(preset.id, e)}
                    className={`custom-preset-delete w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer ${
                      isSelected
                        ? 'text-[#0F1115]/75 hover:bg-[#0F1115]/15 hover:text-[#0F1115]'
                        : 'text-[#9AA3B2] hover:bg-[#EF4444]/18 hover:text-[#EF4444]'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {scrollEdges.right && (
            <button
              type="button"
              aria-label="向右滚动查看自定义方案"
              onClick={() => scrollGenreBarBy(220)}
              className="btn-studio shrink-0 w-7 h-7 rounded-xl inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 2. Compact 8-Bar Global Timeline Waveform (Right below Genre Bar) */}
        <LabTimelineWaveform
          draft={activeDraft}
          activeStep={activeStep}
          playMode={playMode}
          isPlaying={isLabPlaying}
          activePhase={visual.phase}
          onPlaySection={handlePlayTimelineSection}
        />
      </div>

      {/* 3. Core 3-Step Interactive Workspace */}
      <div className="studio-card p-4 sm:p-6">
        {/* Global Header & Controls Above 3-Step Flow (Applies Across All 3 Steps) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 min-h-[38px]">
          <h2 className="text-xl font-bold text-[#E8ECF2]">
            拼装试验台
          </h2>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-[#9AA3B2] select-none whitespace-nowrap">
                速度
              </span>
              <div
                className="relative inline-flex items-center"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setBpmHovered(true);
                }}
                onPointerLeave={() => setBpmHovered(false)}
              >
                <div className="inline-flex items-center rounded-xl bg-[#20242E] border border-white/[0.08] overflow-hidden">
                  <button
                    type="button"
                    aria-label="放慢节奏（降低 BPM）"
                    disabled={activeDraft.bpm <= minBpm}
                    onClick={() => handleAdjustBpm(-2)}
                    className="px-2.5 py-1.5 text-[#9AA3B2] hover:text-[#34D399] hover:bg-[#10B981]/10 disabled:opacity-30 disabled:pointer-events-none theme-transition cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 text-[12px] font-medium text-[#E8ECF2] tabular-nums select-none whitespace-nowrap cursor-default">
                    {activeDraft.bpm} BPM
                  </span>
                  <button
                    type="button"
                    aria-label="加快节奏（提高 BPM）"
                    disabled={activeDraft.bpm >= maxBpm}
                    onClick={() => handleAdjustBpm(2)}
                    className="px-2.5 py-1.5 text-[#9AA3B2] hover:text-[#34D399] hover:bg-[#10B981]/10 disabled:opacity-30 disabled:pointer-events-none theme-transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(bpmHovered || bpmFeedback) && (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full right-0 mb-2 z-30 w-64 rounded-xl bg-[#171A21] border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.52)] px-3 py-2 text-left"
                  >
                    {bpmFeedback ? (
                      <>
                        <div className="text-[12px] font-semibold text-[#34D399] leading-snug">
                          {bpmFeedback}
                        </div>
                        <div className="text-[11px] text-[#9AA3B2] mt-0.5 leading-snug">
                          BPM = 节拍速度，本流派推荐 {minBpm}–{maxBpm}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-[12px] font-semibold text-[#E8ECF2] leading-snug">
                          节拍速度（每分钟拍数）
                        </div>
                        <div className="text-[11px] text-[#9AA3B2] mt-0.5 leading-snug">
                          点 <span className="text-[#E8ECF2] font-medium">-</span> 放慢变稳重，点{' '}
                          <span className="text-[#E8ECF2] font-medium">+</span> 加快更燃（本流派推荐{' '}
                          {minBpm}–{maxBpm}）
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div
              className="relative inline-flex items-center"
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setResetHovered(true);
              }}
              onPointerLeave={() => setResetHovered(false)}
            >
              <button
                type="button"
                aria-label="恢复当前流派默认配置"
                onClick={handleResetCurrentGenre}
                disabled={!modifiedCurrent}
                className="btn-studio inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer disabled:pointer-events-none whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>恢复默认</span>
              </button>

              {resetHovered && (
                <div
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full right-0 mb-2 z-30 w-56 rounded-xl bg-[#171A21] border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.52)] px-3 py-2 text-left"
                >
                  <div className="text-[12px] font-semibold text-[#E8ECF2] leading-snug">
                    {modifiedCurrent
                      ? activeSavedPreset
                        ? `还原「${activeSavedPreset.name}」`
                        : '恢复本流派默认配置'
                      : activeSavedPreset
                        ? '当前与已保存方案一致'
                        : '当前已是默认配置'}
                  </div>
                  <div className="text-[11px] text-[#9AA3B2] mt-0.5 leading-snug">
                    {modifiedCurrent
                      ? activeSavedPreset
                        ? '一键撤销刚做的改动，回到此方案保存时的状态'
                        : '一键还原速度、鼓点、旋律、和弦与叠层到出厂默认'
                      : '改动任意速度、格子或开关后，可随时点此一键还原'}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 3-Step Segmented Tabs with Number Badges, Flow Arrows & Per-Step Plain-Language Guide */}
        <div className="mt-4 space-y-3 pb-8 border-b border-white/[0.06]">
          <div
            role="tablist"
            aria-label="三步编曲导航"
            className="flex items-center gap-1 sm:gap-1.5 w-full rounded-xl bg-[#13161D] border border-white/[0.06] p-1"
          >
            {STEP_TABS.map((tab, idx) => {
              const isSelected = tab.id === activeStep;
              const isPassed = idx < activeStepIndex;

              return (
                <React.Fragment key={tab.id}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveStep(tab.id)}
                    className={`group flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2 rounded-lg border text-[12px] sm:text-[13px] theme-transition cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#10B981]/14 border-[#10B981]/45 text-[#E8ECF2] font-semibold'
                        : isPassed
                          ? 'bg-transparent border-transparent text-[#E8ECF2]/85 hover:bg-[#10B981]/10 hover:border-[#10B981]/30 hover:text-[#34D399] font-medium'
                          : 'bg-transparent border-transparent text-[#9AA3B2] hover:bg-[#10B981]/10 hover:border-[#10B981]/30 hover:text-[#34D399] font-medium'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] tabular-nums flex items-center justify-center shrink-0 theme-transition ${
                        isSelected
                          ? 'bg-[#10B981] text-[#0F1115] font-bold'
                          : isPassed
                            ? 'bg-[#10B981]/14 border border-[#10B981]/65 text-[#34D399] font-semibold'
                            : 'border border-white/20 text-[#9AA3B2] group-hover:border-[#34D399] group-hover:text-[#34D399] font-semibold'
                      }`}
                    >
                      {tab.num}
                    </span>
                    <span className="sm:hidden">{tab.mobileTitle}</span>
                    <span className="hidden sm:inline">{tab.title}</span>
                  </button>

                  {idx < STEP_TABS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center shrink-0 px-0.5 sm:px-1 select-none text-[#64748B]/55"
                    >
                      <span className="hidden sm:block w-3.5 h-px bg-white/[0.14]" />
                      <ChevronRight className="w-3.5 h-3.5 sm:-ml-1.5" />
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Current Step Plain-Language Guide */}
          <p className="text-[12.5px] sm:text-[13px] text-[#9AA3B2] leading-relaxed">
            {STEP_TABS[activeStepIndex]?.guide}
          </p>
        </div>

        {/* Active Step Body */}
        <div className="pt-8">
          {activeStep === 'drums' && (
            <DrumSequencerStep
              genreKey={activeGenreKey}
              drums={activeDraft.drums}
              currentDrumStep={isLabPlaying ? visual.drumStep : null}
              isLoopPlaying={isStepLoopPlaying}
              onToggleLoop={handleToggleStepLoop}
              onToggleCell={handleToggleDrumCell}
              onApplySkeleton={handleApplyDrumSkeleton}
            />
          )}

          {activeStep === 'melody' && (
            <MelodyCollageStep
              genreKey={activeGenreKey}
              melody={activeDraft.melody}
              leadTimbre={activeDraft.leadTimbre}
              chords={activeDraft.chords}
              currentMelodyStep={isLabPlaying ? visual.melodyStep : null}
              currentChordIndex={isLabPlaying ? visual.chordIndex : null}
              isLoopPlaying={isStepLoopPlaying}
              onToggleLoop={handleToggleStepLoop}
              onToggleMelodyCell={handleToggleMelodyCell}
              onApplyMelodyPreset={handleApplyMelodyPreset}
              onChangeLeadTimbre={handleChangeLeadTimbre}
              onChangeChord={handleChangeChord}
            />
          )}

          {activeStep === 'drop' && (
            <DropAssemblyStep
              draft={activeDraft}
              isLoopPlaying={isStepLoopPlaying}
              isFull8BarPlaying={isFull8BarPlaying}
              canSavePreset={modifiedCurrent}
              saveFeedback={saveFeedback}
              onSavePreset={handleSaveCustomPreset}
              onToggleLoop={handleToggleStepLoop}
              onPlayFull8Bars={() => void playLabFull8Bars(activeDraft)}
              onToggleLayer={handleToggleLayer}
              onApplyChordPreset={handleApplyChordPreset}
              onChangeBassPattern={handleChangeBassPattern}
              onChangePadStyle={handleChangePadStyle}
            />
          )}
        </div>
      </div>
    </section>
  );
};
