import React from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { playGenreDemo } from '../../audio/genreDemos';
import { GENRES } from '../../data/genres';
import { GenreId, PlaybackState } from '../../types/edm';

interface GenreAtlasModuleProps {
  activeGenreId: GenreId;
  onSelectGenre: (id: GenreId) => void;
  playback: PlaybackState;
}

export const GenreAtlasModule: React.FC<GenreAtlasModuleProps> = ({
  activeGenreId,
  onSelectGenre,
  playback,
}) => {
  const handlePlay = async (genreId: GenreId) => {
    onSelectGenre(genreId);
    await playGenreDemo(genreId);
  };

  return (
    <section className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
          流派图谱
        </h1>
        <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
          直接点击「试听 4 小节 Demo」，用耳朵秒懂 5 种高燃纯电音的速度、调式情绪与经典听感差异。
        </p>
      </div>

      {/* 5 Genre Cards Grid: 2x2 from md (768px) upward; each card adapts its inner specs via @container */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
        {GENRES.map((genre) => {
          const isThisSession =
            playback.sourceKind === 'genre' && playback.sourceId === genre.id;
          const isThisPlaying = playback.isPlaying && isThisSession;
          const isThisPaused = playback.isPaused && isThisSession;
          const isThisLoading =
            playback.sourceKind === 'genre' && playback.loadingSourceId === genre.id;

          return (
            <article
              key={genre.id}
              className="@container studio-card p-5 sm:p-6 flex flex-col justify-between gap-5 theme-transition"
              style={{
                borderColor:
                  isThisPlaying || isThisLoading
                    ? 'rgba(16, 185, 129, 0.55)'
                    : isThisPaused
                      ? 'rgba(16, 185, 129, 0.3)'
                      : 'rgba(255, 255, 255, 0.06)',
                backgroundColor: isThisPlaying ? '#1A1F26' : '#171A21',
              }}
            >
              <div className="space-y-4">
                {/* Card Top Row: deterministic @container layout so toggling play/pause never jumps rows */}
                <div className="flex flex-col @[460px]:flex-row @[460px]:items-start @[460px]:justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[11px] font-medium mb-1.5 theme-transition ${
                        isThisPlaying ? 'text-[#34D399]' : 'text-[#9AA3B2]'
                      }`}
                    >
                      {genre.englishName}
                    </div>
                    <h2 className="text-xl font-bold text-[#E8ECF2]">{genre.name}</h2>
                    <p className="text-[13px] text-[#9AA3B2] mt-1">{genre.tagline}</p>
                  </div>

                  {/* Unified Demo Play Button (fixed min-width prevents width jitter across states) */}
                  <button
                    type="button"
                    onClick={() => void handlePlay(genre.id)}
                    className={`shrink-0 self-start min-w-[152px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer ${
                      isThisPlaying
                        ? 'btn-studio-active playing-pulse'
                        : isThisLoading
                          ? 'btn-studio-active'
                          : 'btn-studio'
                    }`}
                  >
                    {isThisLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>载入采样中…</span>
                      </>
                    ) : isThisPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>暂停试听</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isThisPaused ? '继续试听' : '试听 4 小节 Demo'}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Plain-language Feature Tags (Keep original text styling, only swap to borderless pill bg) */}
                <div className="flex flex-wrap gap-2">
                  {genre.plainTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full text-[12px] bg-[#20242E] text-[#E8ECF2]/85"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {/* Specs Row: 2-col standard cells when card content < 460px (mobile & medium 2x2), 3-col on wide desktop cards; never col-span-2 */}
                <div className="grid grid-cols-2 @[460px]:grid-cols-3 gap-2.5 @[460px]:gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-[#0F1115]/70 border border-white/[0.05]">
                    <div className="text-[11px] text-[#9AA3B2]">BPM 速度区间</div>
                    <div className="text-[13px] @[460px]:text-[14px] font-semibold text-[#E8ECF2] mt-1 tabular-nums">
                      {genre.bpmRange}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#0F1115]/70 border border-white/[0.05]">
                    <div className="text-[11px] text-[#9AA3B2]">调式情绪色彩</div>
                    <div className="text-[12px] @[460px]:text-[13px] font-medium text-[#E8ECF2] mt-1 leading-snug">
                      {genre.scaleColor}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#0F1115]/70 border border-white/[0.05]">
                    <div className="text-[11px] text-[#9AA3B2]">代表艺人 / 曲目参考</div>
                    <div className="text-[12px] text-[#E8ECF2] mt-1 space-y-0.5 leading-snug">
                      {genre.references.map((ref) => (
                        <div key={ref.artist}>
                          <span className="font-medium">{ref.artist}</span>{' '}
                          <span className="text-[#9AA3B2]">{ref.tracks}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Sound Recipe */}
              <div className="pt-3 border-t border-white/[0.06] text-[12px] text-[#9AA3B2] leading-relaxed">
                <strong className="text-[#E8ECF2] font-medium">大白话配方：</strong>
                {genre.soundRecipe}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
