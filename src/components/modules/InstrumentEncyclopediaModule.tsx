import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Pause, Play, SlidersHorizontal, X } from 'lucide-react';
import { playInstrumentDemo } from '../../audio/instrumentDemos';
import { INSTRUMENT_PLUGINS } from '../../audio/instrumentRegistry';
import { InstrumentCardData, InstrumentId, PlaybackState } from '../../types/edm';
import { InstrumentIllustration } from '../instruments/InstrumentIllustrations';
import { SoundTuningDrawer } from '../instruments/SoundTuningDrawer';

interface InstrumentEncyclopediaModuleProps {
  playback: PlaybackState;
}

function getColumnCount(): number {
  if (typeof window === 'undefined') return 3;
  if (window.matchMedia('(min-width: 1280px)').matches) return 3;
  if (window.matchMedia('(min-width: 768px)').matches) return 2;
  return 1;
}

export const InstrumentEncyclopediaModule: React.FC<InstrumentEncyclopediaModuleProps> = ({
  playback,
}) => {
  const [expandedId, setExpandedId] = useState<InstrumentId | null>(null);
  const [withDrums, setWithDrums] = useState<boolean>(false);
  const [cols, setCols] = useState<number>(getColumnCount);
  const [tuningDrawerOpen, setTuningDrawerOpen] = useState<boolean>(false);
  const [tuningTargetId, setTuningTargetId] = useState<InstrumentId>('reverb-piano');
  const touchDragRef = useRef<{ x: number; y: number; moved: boolean }>({
    x: 0,
    y: 0,
    moved: false,
  });

  const instruments = useMemo(() => INSTRUMENT_PLUGINS.map((p) => p.meta), []);

  // Automatically follow whichever instrument is playing or expanded
  useEffect(() => {
    if (playback.sourceKind === 'instrument' && playback.sourceId) {
      const id = playback.sourceId.split(':')[0] as InstrumentId;
      if (id) setTuningTargetId(id);
    }
  }, [playback.sourceKind, playback.sourceId]);

  useEffect(() => {
    const mqXl = window.matchMedia('(min-width: 1280px)');
    const mqMd = window.matchMedia('(min-width: 768px)');
    const update = () => setCols(getColumnCount());
    mqXl.addEventListener('change', update);
    mqMd.addEventListener('change', update);
    return () => {
      mqXl.removeEventListener('change', update);
      mqMd.removeEventListener('change', update);
    };
  }, []);

  const toggleExpand = (id: InstrumentId) => {
    setExpandedId((prev) => {
      const next = prev === id ? null : id;
      if (next) setTuningTargetId(next);
      return next;
    });
  };

  const isInstrumentPlaying = (id: InstrumentId, drumsMode?: boolean) => {
    if (!playback.isPlaying || playback.sourceKind !== 'instrument') return false;
    if (typeof drumsMode === 'boolean') {
      return playback.sourceId === `${id}:${drumsMode ? 'drums' : 'solo'}`;
    }
    return playback.sourceId?.startsWith(`${id}:`) ?? false;
  };

  const isInstrumentPaused = (id: InstrumentId) =>
    playback.isPaused &&
    playback.sourceKind === 'instrument' &&
    (playback.sourceId?.startsWith(`${id}:`) ?? false);

  const isInstrumentLoading = (id: InstrumentId, drumsMode?: boolean) => {
    if (!playback.loadingSourceId || playback.sourceKind !== 'instrument') return false;
    if (typeof drumsMode === 'boolean') {
      return playback.loadingSourceId === `${id}:${drumsMode ? 'drums' : 'solo'}`;
    }
    return playback.loadingSourceId.startsWith(`${id}:`);
  };

  // Chunk instruments into visual rows so the full-width detail drawer opens right under the clicked row
  const rows = useMemo(() => {
    const chunked: InstrumentCardData[][] = [];
    for (let i = 0; i < instruments.length; i += cols) {
      chunked.push(instruments.slice(i, i + cols));
    }
    return chunked;
  }, [cols, instruments]);

  return (
    <section className="space-y-8">
      {/* Header + Global Solo / With-Drums Mode Toggle */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
            乐器百科
          </h1>
          <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
            一首高燃电音就像一支分工明确的特效乐队。点击任意卡片试听音色性格，
            也可以切换「带鼓点试听」，或点开「详情」查看作用解析与真实歌曲位置。
          </p>
        </div>

        {/* Segmented Control: Solo vs With-Drums */}
        <div
          role="tablist"
          aria-label="试听模式切换"
          className="relative inline-grid grid-cols-2 p-1 rounded-xl bg-[#13161D] border border-white/[0.08] shrink-0 self-start"
        >
          {/* Smooth Sliding Active Segment Pill */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-[#10B981] transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
              withDrums ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={!withDrums}
            onClick={() => setWithDrums(false)}
            className={`relative z-10 px-4 py-1.5 rounded-lg text-[12px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              !withDrums
                ? 'text-[#0F1115] font-semibold'
                : 'text-[#9AA3B2] hover:text-[#34D399]'
            }`}
          >
            单音色试听
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={withDrums}
            onClick={() => setWithDrums(true)}
            className={`relative z-10 px-4 py-1.5 rounded-lg text-[12px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              withDrums
                ? 'text-[#0F1115] font-semibold'
                : 'text-[#9AA3B2] hover:text-[#34D399]'
            }`}
          >
            带鼓点试听
          </button>
        </div>
      </div>

      {/* Row-Grouped Cards + Full-Width Inline Detail Drawer with Pointer Caret */}
      <div className="space-y-6">
        {rows.map((row, rowIdx) => {
          const expandedColIndex = row.findIndex((item) => item.id === expandedId);
          const expandedItem = expandedColIndex >= 0 ? row[expandedColIndex] : null;

          // Compute exact horizontal center of the selected card in this row (gap-6 = 24px)
          const pointerLeft =
            cols === 1
              ? '50%'
              : `calc(((100% - ${(cols - 1) * 24}px) / ${cols}) * ${
                  expandedColIndex + 0.5
                } + ${expandedColIndex * 24}px)`;

          return (
            <div key={rowIdx} className="space-y-4">
              {/* Row of Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {row.map((inst) => {
                  const isExpanded = expandedId === inst.id;
                  const isPlayingThis = isInstrumentPlaying(inst.id);
                  const isPausedThis = isInstrumentPaused(inst.id);
                  const isLoadingThis = isInstrumentLoading(inst.id);

                  return (
                    <article
                      key={inst.id}
                      onTouchStart={(e) => {
                        const t = e.touches[0];
                        if (t) {
                          touchDragRef.current = { x: t.clientX, y: t.clientY, moved: false };
                        }
                      }}
                      onTouchMove={(e) => {
                        const t = e.touches[0];
                        if (!t) return;
                        const dx = Math.abs(t.clientX - touchDragRef.current.x);
                        const dy = Math.abs(t.clientY - touchDragRef.current.y);
                        if (dx > 8 || dy > 8) {
                          touchDragRef.current.moved = true;
                        }
                      }}
                      onClick={() => {
                        if (touchDragRef.current.moved) {
                          touchDragRef.current.moved = false;
                          return;
                        }
                        toggleExpand(inst.id);
                      }}
                      className="studio-card p-5 flex flex-col justify-between gap-4 theme-transition cursor-pointer hover:bg-[#1B1F28]"
                      style={{
                        borderColor:
                          isPlayingThis || isLoadingThis
                            ? 'rgba(16, 185, 129, 0.55)'
                            : isExpanded
                              ? 'rgba(16, 185, 129, 0.42)'
                              : isPausedThis
                                ? 'rgba(16, 185, 129, 0.28)'
                                : 'rgba(255, 255, 255, 0.06)',
                      }}
                    >
                      <div className="space-y-3.5">
                        {/* Original Inline SVG Illustration (Color preserved) */}
                        <div className="rounded-xl overflow-hidden border border-white/[0.06] bg-[#13161D]">
                          <InstrumentIllustration
                            id={inst.id}
                            isPlaying={isPlayingThis}
                            className="w-full h-36"
                          />
                        </div>

                        {/* Title & Persona */}
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-[16px] font-bold text-[#E8ECF2]">
                              {inst.name}
                            </h2>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 bg-[#20242E] text-[#9AA3B2]">
                              {inst.persona}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9AA3B2] mt-0.5">
                            {inst.englishName}
                          </div>
                          <p className="text-[13px] text-[#9AA3B2] mt-2 leading-relaxed">
                            {inst.shortDesc}
                          </p>
                        </div>

                        {/* Section Tags (Keep original text styling, borderless pill bg) */}
                        <div className="flex flex-wrap gap-1.5">
                          {inst.sections.map((sec) => (
                            <span
                              key={sec}
                              className="px-2.5 py-0.5 rounded-full text-[11px] bg-[#20242E] text-[#9AA3B2]"
                            >
                              {sec}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Action Row */}
                      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTuningTargetId(inst.id);
                            void playInstrumentDemo(inst.id, withDrums);
                          }}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[12px] font-medium cursor-pointer ${
                            isPlayingThis || isLoadingThis ? 'btn-studio-active' : 'btn-studio'
                          }`}
                        >
                          {isLoadingThis ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>载入采样中…</span>
                            </>
                          ) : isPlayingThis ? (
                            <>
                              <Pause className="w-3.5 h-3.5 fill-current" />
                              <span>暂停试听</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>试听音色（{withDrums ? '带鼓点' : '单音色'}）</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(inst.id);
                          }}
                          className={`px-3 py-2 rounded-xl text-[12px] font-medium flex items-center gap-1 cursor-pointer ${
                            isExpanded ? 'btn-studio-active' : 'btn-studio'
                          }`}
                        >
                          <span>{isExpanded ? '收起' : '详情'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Full-Width Expanded Detail Drawer Directly Under Active Row */}
              {expandedItem && (
                <div className="relative rounded-[18px] bg-[#1A1E27] border border-[#10B981]/35 p-6 theme-transition">
                  {/* Top-Border Pointer Triangle Aimed Straight at the Selected Card */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[7px] w-3.5 h-3.5 rotate-45 bg-[#1A1E27] border-t border-l border-[#10B981]/35 -translate-x-1/2 theme-transition"
                    style={{ left: pointerLeft }}
                  />

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left 7 Cols: Role Analysis + Listening Tip + Dual Audition */}
                    <div className="lg:col-span-7 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-[#E8ECF2]">
                              {expandedItem.name}
                            </h3>
                            <span className="text-[12px] text-[#9AA3B2]">
                              {expandedItem.englishName}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/14 text-[#34D399]">
                              {expandedItem.persona}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedId(null)}
                          className="btn-studio p-1.5 rounded-xl cursor-pointer lg:hidden"
                          aria-label="收起详情"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-[#9AA3B2]">
                          作用解析
                        </div>
                        <p className="text-[14px] text-[#E8ECF2]/90 leading-relaxed">
                          {expandedItem.roleAnalysis}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0F1115]/80 border border-white/[0.06] text-[13px] text-[#9AA3B2] leading-relaxed">
                        <span className="text-[#E8ECF2] font-medium">零基础听音秘诀：</span>
                        {expandedItem.listeningTip}
                      </div>

                      {/* Quick Contrast Audition Buttons */}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => void playInstrumentDemo(expandedItem.id, false)}
                          className={`inline-flex items-center gap-2 py-2 px-4 rounded-xl text-[12px] font-medium cursor-pointer ${
                            isInstrumentPlaying(expandedItem.id, false) ||
                            isInstrumentLoading(expandedItem.id, false)
                              ? 'btn-studio-active'
                              : 'btn-studio'
                          }`}
                        >
                          {isInstrumentLoading(expandedItem.id, false) ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isInstrumentPlaying(expandedItem.id, false) ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                          <span>
                            {isInstrumentLoading(expandedItem.id, false)
                              ? '载入采样中…'
                              : '单音色对比试听'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void playInstrumentDemo(expandedItem.id, true)}
                          className={`inline-flex items-center gap-2 py-2 px-4 rounded-xl text-[12px] font-medium cursor-pointer ${
                            isInstrumentPlaying(expandedItem.id, true) ||
                            isInstrumentLoading(expandedItem.id, true)
                              ? 'btn-studio-active'
                              : 'btn-studio'
                          }`}
                        >
                          {isInstrumentLoading(expandedItem.id, true) ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isInstrumentPlaying(expandedItem.id, true) ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                          <span>
                            {isInstrumentLoading(expandedItem.id, true)
                              ? '载入采样中…'
                              : '带鼓点对比试听'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Right 5 Cols: Real Song Examples */}
                    <div className="lg:col-span-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-[#9AA3B2]">
                          真实代表歌曲出现位置
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedId(null)}
                          className="hidden lg:inline-flex btn-studio items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>收起</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {expandedItem.examples.map((ex) => (
                          <div
                            key={`${ex.artist}-${ex.track}`}
                            className="p-3.5 rounded-xl bg-[#12151C] border border-white/[0.06]"
                          >
                            <div className="text-[13px] font-semibold text-[#E8ECF2]">
                              {ex.artist}{' '}
                              <span className="text-[#9AA3B2] font-medium">
                                {ex.track}
                              </span>
                            </div>
                            <div className="text-[12px] text-[#9AA3B2] mt-1 leading-snug">
                              {ex.moment}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {/* Low-Key Corner Toggle for Collapsible Ear-Tuning Lab Drawer */}
      <div className="pt-2 flex justify-end">
        <button
          type="button"
          aria-expanded={tuningDrawerOpen}
          onClick={() => setTuningDrawerOpen((prev) => !prev)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer ${
            tuningDrawerOpen
              ? 'btn-studio-active'
              : 'btn-studio opacity-80 hover:opacity-100'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>调音实验室（微调当前音色）</span>
        </button>
      </div>

      {/* Collapsible Floating Ear-Tuning Drawer (Hidden by Default) */}
      <SoundTuningDrawer
        isOpen={tuningDrawerOpen}
        onClose={() => setTuningDrawerOpen(false)}
        targetInstrumentId={tuningTargetId}
        onSelectInstrument={setTuningTargetId}
        withDrums={withDrums}
        playback={playback}
      />
    </section>
  );
};
