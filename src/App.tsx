import React, { useEffect, useState } from 'react';
import { audioEngine } from './audio/audioEngine';
import { prefetchAllSampleBytes } from './audio/sampleCache';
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
  const [activeGenreId, setActiveGenreId] = useState<GenreId>('cold-epic');
  const [playback, setPlayback] = useState<PlaybackState>(() => audioEngine.getState());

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
      <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} />

      {/* Main Content Workspace */}
      <main className="flex-1 lg:pl-[220px] pb-28">
        <div className="max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeTab === 'genres' && (
            <GenreAtlasModule
              activeGenreId={activeGenreId}
              onSelectGenre={setActiveGenreId}
              playback={playback}
            />
          )}

          {activeTab === 'instruments' && (
            <InstrumentEncyclopediaModule playback={playback} />
          )}

          {activeTab === 'lab' && <LabModule playback={playback} />}

          {activeTab === 'analyzer' && (
            <SongAnalyzerModule
              playback={playback}
              onSelectGenre={setActiveGenreId}
            />
          )}

          {activeTab === 'prompts' && (
            <PromptBuilderModule
              activeGenreId={activeGenreId}
              onSelectGenre={setActiveGenreId}
            />
          )}
        </div>
      </main>

      {/* Bottom Sticky Global Mini Audio Bar */}
      <StickyAudioBar playback={playback} />
    </div>
  );
}
