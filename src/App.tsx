import React, { useEffect, useState } from 'react';
import { audioEngine } from './audio/audioEngine';
import { prefetchAllSampleBytes } from './audio/sampleCache';
import { OpenSourceCreditsModal } from './components/layout/OpenSourceCreditsModal';
import { Sidebar } from './components/layout/Sidebar';
import { StickyAudioBar } from './components/layout/StickyAudioBar';
import { GenreAtlasModule } from './components/modules/GenreAtlasModule';
import { InstrumentEncyclopediaModule } from './components/modules/InstrumentEncyclopediaModule';
import { LabModule } from './components/modules/LabModule';
import { PromptBuilderModule } from './components/modules/PromptBuilderModule';
import { SongAnalyzerModule } from './components/modules/SongAnalyzerModule';
import { GenreId, NavTabId, PlaybackState } from './types/edm';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('genres');
  const [visitedTabs, setVisitedTabs] = useState<Record<NavTabId, boolean>>({
    genres: true,
    instruments: false,
    lab: false,
    analyzer: false,
    prompts: false,
  });
  const [activeGenreId, setActiveGenreId] = useState<GenreId>('cold-epic');
  const [playback, setPlayback] = useState<PlaybackState>(() => audioEngine.getState());
  const [isCreditsOpen, setIsCreditsOpen] = useState(false);

  const handleSelectTab = (tab: NavTabId) => {
    setActiveTab(tab);
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  };

  // Clear any legacy inline accent CSS variables left over from HMR before green unification
  useEffect(() => {
    const root = document.documentElement;
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-rgb');
    root.style.removeProperty('--accent-soft');
    root.style.removeProperty('--accent-glow');
  }, []);

  // Subscribe to global singleton audio engine
  useEffect(() => {
    return audioEngine.subscribe(setPlayback);
  }, []);

  // Silently prefetch localized acoustic samples (~720KB total) after first paint
  // so Piano / Acoustic Guitar / Orchestral Strings start immediately on first tap
  useEffect(() => {
    const timer = window.setTimeout(() => {
      prefetchAllSampleBytes();
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#E8ECF2] flex flex-col">
      {/* Desktop Left Fixed Sidebar (220px) + Mobile Top Scrollable Nav */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenCredits={() => setIsCreditsOpen(true)}
      />

      {/* Main Content Workspace (lazy-mount on first visit and keep mounted so uploaded A/B songs & states survive tab switches) */}
      <main className="flex-1 lg:pl-[220px] pb-28">
        <div className="max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {visitedTabs.genres && (
            <div className={activeTab === 'genres' ? undefined : 'hidden'} aria-hidden={activeTab !== 'genres'}>
              <GenreAtlasModule
                activeGenreId={activeGenreId}
                onSelectGenre={setActiveGenreId}
                playback={playback}
              />
            </div>
          )}

          {visitedTabs.instruments && (
            <div className={activeTab === 'instruments' ? undefined : 'hidden'} aria-hidden={activeTab !== 'instruments'}>
              <InstrumentEncyclopediaModule playback={playback} />
            </div>
          )}

          {visitedTabs.lab && (
            <div className={activeTab === 'lab' ? undefined : 'hidden'} aria-hidden={activeTab !== 'lab'}>
              <LabModule playback={playback} />
            </div>
          )}

          {visitedTabs.analyzer && (
            <div className={activeTab === 'analyzer' ? undefined : 'hidden'} aria-hidden={activeTab !== 'analyzer'}>
              <SongAnalyzerModule
                playback={playback}
                onSelectGenre={setActiveGenreId}
                isActive={activeTab === 'analyzer'}
              />
            </div>
          )}

          {visitedTabs.prompts && (
            <div className={activeTab === 'prompts' ? undefined : 'hidden'} aria-hidden={activeTab !== 'prompts'}>
              <PromptBuilderModule
                activeGenreId={activeGenreId}
                onSelectGenre={setActiveGenreId}
              />
            </div>
          )}

          {/* Mobile / Compact Attribution Footer (Desktop shows this in left Sidebar) */}
          <footer
            className="lg:hidden mt-10 pt-5 border-t border-white/[0.06] text-center"
            aria-label="版权与开源致谢"
          >
            <p className="text-[11px] text-[#9AA3B2]/80 leading-relaxed">
              © 2026 熊厅 · 音频引擎由{' '}
              <a
                href="https://tonejs.github.io/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#E8ECF2] transition-colors"
              >
                Tone.js (MIT)
              </a>{' '}
              驱动 · 乐器采样基于{' '}
              <a
                href="https://github.com/nbrosowsky/tonejs-instruments"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#E8ECF2] transition-colors"
              >
                tonejs-instruments
              </a>{' '}
              (
              <a
                href="https://creativecommons.org/licenses/by/3.0/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#E8ECF2] transition-colors"
              >
                CC BY 3.0
              </a>
              ) 等开源采样 ·{' '}
              <button
                type="button"
                onClick={() => setIsCreditsOpen(true)}
                className="text-[#E8ECF2] hover:text-white underline underline-offset-2 cursor-pointer transition-colors"
              >
                开源致谢
              </button>
            </p>
          </footer>
        </div>
      </main>

      {/* Bottom Sticky Global Mini Audio Bar */}
      <StickyAudioBar playback={playback} />

      {/* Open-Source Licenses & Credits Modal */}
      <OpenSourceCreditsModal
        isOpen={isCreditsOpen}
        onClose={() => setIsCreditsOpen(false)}
      />
    </div>
  );
}
