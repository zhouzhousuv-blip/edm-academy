import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileAudio,
  Link2,
  Loader2,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { audioEngine } from '../../audio/audioEngine';
import {
  detectUnsupportedPlatform,
  fetchDirectAudioUrlAsFile,
  getSavedGeminiKey,
  parseYoutubeUrl,
  runGeminiAudioDeepAnalysis,
  runGeminiYoutubeAnalysis,
  saveGeminiKey,
} from '../../audio/geminiAnalyzer';
import { LiveAudioRecorder, RecordSourceMode } from '../../audio/liveRecorder';
import { synthesizeSampleEdmWavFile } from '../../audio/sampleTrackSynth';
import {
  analyzeAudioFile,
  formatTime,
  getDropComparisonWindow,
  getSegmentShortNameAtTime,
} from '../../audio/songAnalyzer';
import {
  createDefaultStemMixerState,
  StemMixerState,
  StemPresetId,
} from '../../audio/stemMixerBus';
import {
  separateAudioIntoFourStems,
  StemSeparationProgress,
} from '../../audio/stemSeparator';
import { VocalReducerSettings } from '../../audio/vocalReducer';
import {
  AnalyzedTrackEntry,
  AnalyzerTrackSlot,
  GeminiDeepAnalysis,
  GeminiYoutubeAnalysis,
  GenreId,
  InstrumentId,
  PlaybackState,
  SongAnalysisReport,
  SongSegment,
  SongSegmentType,
} from '../../types/edm';
import { useDeviceCapability } from '../../utils/deviceCapability';
import { DualAlignMode, DualComparisonView } from '../analyzer/DualComparisonView';
import { SEGMENT_PALETTE, SegmentStrip } from '../analyzer/SegmentStrip';
import { VocalAndStemPanel } from '../analyzer/VocalAndStemPanel';
import { WaveformCanvas } from '../analyzer/WaveformCanvas';
import { YoutubeReportPanel } from './YoutubeReportPanel';

type InputMode = 'file' | 'url' | 'record';

interface SongAnalyzerModuleProps {
  playback: PlaybackState;
  onSelectGenre: (id: GenreId) => void;
  isActive?: boolean;
}

function inferInstrumentsFromReport(result: SongAnalysisReport): InstrumentId[] {
  const inferred: InstrumentId[] = [];
  if (result.frequencyBands.low >= 28) inferred.push('kick-sub');
  if (result.matchedGenreIds.includes('tropical-sun')) {
    inferred.push('pluck-synth');
  } else {
    inferred.push('supersaw-synth');
  }
  if (result.frequencyBands.mid >= 32) inferred.push('reverb-piano');
  return inferred.length > 0 ? inferred : ['kick-sub', 'supersaw-synth'];
}

function isSupportedAudioFile(file: File): boolean {
  const nameLower = file.name.toLowerCase();
  return (
    nameLower.endsWith('.mp3') ||
    nameLower.endsWith('.wav') ||
    nameLower.endsWith('.m4a') ||
    nameLower.endsWith('.aac') ||
    nameLower.endsWith('.ogg') ||
    nameLower.endsWith('.flac') ||
    nameLower.endsWith('.webm') ||
    file.type.startsWith('audio/')
  );
}

export const SongAnalyzerModule: React.FC<SongAnalyzerModuleProps> = ({
  playback,
  onSelectGenre,
  isActive = true,
}) => {
  const fileInputARef = useRef<HTMLInputElement | null>(null);
  const fileInputBRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<LiveAudioRecorder | null>(null);
  const stemAbortRef = useRef<AbortController | null>(null);

  const {
    isMobile,
    canRunAiStems,
    probeDone,
    modelCached: probedModelCached,
    unavailableReason,
  } = useDeviceCapability();
  const [inputMode, setInputMode] = useState<InputMode>('file');

  // Dual-slot Track State (strictly for 'file' mode: 1 track = Single Mode, 2 tracks = Automatic A/B Mode)
  const [trackA, setTrackA] = useState<AnalyzedTrackEntry | null>(null);
  const [trackB, setTrackB] = useState<AnalyzedTrackEntry | null>(null);
  // Isolated tracks for 'url' (direct audio link) and 'record' (live capture) modes
  const [urlTrack, setUrlTrack] = useState<AnalyzedTrackEntry | null>(null);
  const [recordTrack, setRecordTrack] = useState<AnalyzedTrackEntry | null>(null);
  const [analyzingSlot, setAnalyzingSlot] = useState<AnalyzerTrackSlot | null>(null);
  const [generatingSampleSlot, setGeneratingSampleSlot] = useState<AnalyzerTrackSlot | null>(null);
  const [dragTarget, setDragTarget] = useState<'empty' | 'A' | 'B' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Dual A/B Comparison Controls
  const [activeSlot, setActiveSlot] = useState<AnalyzerTrackSlot>('A');
  const [alignMode, setAlignMode] = useState<DualAlignMode>('time');
  const [dropAlign, setDropAlign] = useState<boolean>(false);
  const [loudnessMatch, setLoudnessMatch] = useState<boolean>(false);

  // Real-Time Kick-Protecting Vocal Reduction (shared by Mobile Single, Desktop Instant & Dual A/B)
  const [vocalSettings, setVocalSettings] = useState<VocalReducerSettings>({
    enabled: false,
    strength: 85,
  });

  // Desktop-Only AI 4-Stem Separation & Mixer State (strictly lazy-loaded on user click)
  const [modelCached, setModelCached] = useState<boolean>(false);
  const [stemProgress, setStemProgress] = useState<StemSeparationProgress | null>(null);
  const [stemError, setStemError] = useState<string | null>(null);
  const [stemsReady, setStemsReady] = useState<boolean>(false);
  const [stemMixer, setStemMixer] = useState<StemMixerState>(() => createDefaultStemMixerState());
  const [activePreset, setActivePreset] = useState<StemPresetId | null>('original');

  // Media URL Mode State
  const [mediaUrl, setMediaUrl] = useState('');
  const [analyzedUrl, setAnalyzedUrl] = useState<string | null>(null);
  const [isParsingUrl, setIsParsingUrl] = useState(false);
  const [youtubeReport, setYoutubeReport] = useState<GeminiYoutubeAnalysis | null>(null);

  // Live Record Mode State
  const [isRecording, setIsRecording] = useState(false);
  const [recordMode, setRecordMode] = useState<RecordSourceMode>('tab');
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [recordBars, setRecordBars] = useState<number[]>(() => new Array(20).fill(0.14));

  // Optional Gemini Deep Analysis Panel State
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey());
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<GeminiDeepAnalysis | null>(null);
  const [copiedAiPrompt, setCopiedAiPrompt] = useState(false);

  const supportsTabCapture = useMemo(() => LiveAudioRecorder.supportsTabCapture(), []);
  const detectedYoutube = useMemo(() => parseYoutubeUrl(mediaUrl), [mediaUrl]);
  const unsupportedPlatform = useMemo(
    () => (detectedYoutube ? null : detectUnsupportedPlatform(mediaUrl)),
    [mediaUrl, detectedYoutube]
  );

  const isDualMode = inputMode === 'file' && Boolean(trackA && trackB);
  const singleTrack =
    inputMode === 'file'
      ? !isDualMode
        ? trackA || trackB
        : null
      : inputMode === 'record'
        ? recordTrack
        : urlTrack;
  const singleReport = singleTrack?.report ?? null;

  const isSingleSongPlaying =
    playback.isPlaying && playback.sourceKind === 'analyzer';
  const singleSongTime =
    playback.sourceKind === 'analyzer' ? playback.currentTimeSec : 0;

  // Keep activeSlot synced with audioEngine playback sourceId
  useEffect(() => {
    if (playback.sourceKind === 'analyzer') {
      if (playback.sourceId === 'analyzer-A') setActiveSlot('A');
      else if (playback.sourceId === 'analyzer-B') setActiveSlot('B');
    }
  }, [playback.sourceKind, playback.sourceId]);

  // Cleanup recorder & any in-flight AI separation on unmount
  useEffect(() => {
    return () => {
      recorderRef.current?.cleanup();
      recorderRef.current = null;
      stemAbortRef.current?.abort();
      stemAbortRef.current = null;
    };
  }, []);

  // Sync cached flag from hardware/network pre-probe
  useEffect(() => {
    if (probedModelCached) {
      setModelCached(true);
    }
  }, [probedModelCached]);

  // Sync real-time vocal reducer settings into SongEffectBus
  useEffect(() => {
    audioEngine.setAnalyzerVocalReduction(vocalSettings);
  }, [vocalSettings]);

  // Push loudness match toggle directly into audioEngine (live GainNode ramp!)
  useEffect(() => {
    audioEngine.setAnalyzerLoudnessMatch(loudnessMatch && isDualMode);
  }, [loudnessMatch, isDualMode]);

  const releaseAllStems = useCallback(() => {
    stemAbortRef.current?.abort();
    stemAbortRef.current = null;
    audioEngine.clearAnalyzerStems();
    setStemsReady(false);
    setStemProgress(null);
    setStemError(null);
    const fresh = createDefaultStemMixerState();
    setStemMixer(fresh);
    setActivePreset('original');
    audioEngine.setAnalyzerStemMixerState(fresh);
  }, []);

  const clearInputFileRefs = () => {
    if (fileInputARef.current) fileInputARef.current.value = '';
    if (fileInputBRef.current) fileInputBRef.current.value = '';
  };

  const syncEngineToTracks = useCallback(
    (primary: AnalyzedTrackEntry | null, secondary: AnalyzedTrackEntry | null) => {
      audioEngine.setAnalyzerTrack(
        'A',
        primary
          ? {
              buffer: primary.buffer,
              title: primary.report.fileName,
              bpm: primary.report.bpm,
              avgRms: primary.report.avgRms,
              instruments: inferInstrumentsFromReport(primary.report),
            }
          : null
      );
      audioEngine.setAnalyzerTrack(
        'B',
        secondary
          ? {
              buffer: secondary.buffer,
              title: secondary.report.fileName,
              bpm: secondary.report.bpm,
              avgRms: secondary.report.avgRms,
              instruments: inferInstrumentsFromReport(secondary.report),
            }
          : null
      );
    },
    []
  );

  // Switch between 'file' / 'url' / 'record' with strict data isolation
  const handleSwitchInputMode = useCallback(
    (nextMode: InputMode) => {
      if (nextMode === inputMode) return;
      setInputMode(nextMode);
      setErrorMsg(null);
      releaseAllStems();
      setActiveSlot('A');
      setDropAlign(false);
      setLoudnessMatch(false);
      audioEngine.setAnalyzerLoudnessMatch(false);

      if (nextMode === 'file') {
        syncEngineToTracks(trackA, trackB);
      } else if (nextMode === 'record') {
        syncEngineToTracks(recordTrack, null);
      } else {
        syncEngineToTracks(urlTrack, null);
      }
    },
    [inputMode, trackA, trackB, recordTrack, urlTrack, releaseAllStems, syncEngineToTracks]
  );

  // Clear only URL analysis state (does not wipe uploaded A/B files or recordings)
  const handleClearUrlAnalysis = useCallback(() => {
    releaseAllStems();
    setYoutubeReport(null);
    setUrlTrack(null);
    setMediaUrl('');
    setAnalyzedUrl(null);
    setErrorMsg(null);
    setAiError(null);
    setAiResult(null);
    audioEngine.setAnalyzerTrack('A', null);
    audioEngine.setAnalyzerTrack('B', null);
  }, [releaseAllStems]);

  // Clear only live-recorded analysis state (does not wipe uploaded A/B files)
  const handleClearRecordAnalysis = useCallback(() => {
    releaseAllStems();
    setRecordTrack(null);
    setErrorMsg(null);
    setAiError(null);
    setAiResult(null);
    audioEngine.setAnalyzerTrack('A', null);
    audioEngine.setAnalyzerTrack('B', null);
  }, [releaseAllStems]);

  // Analyze a direct-URL audio file or live recording strictly inside its own isolated mode
  const analyzeStandaloneTrack = useCallback(
    async (target: 'url' | 'record', file: File) => {
      setErrorMsg(null);
      releaseAllStems();
      setAiResult(null);
      setAiError(null);
      audioEngine.setAnalyzerTrack('A', null);
      audioEngine.setAnalyzerTrack('B', null);
      if (target === 'url') {
        setYoutubeReport(null);
        setUrlTrack(null);
      } else {
        setRecordTrack(null);
      }

      setAnalyzingSlot('A');
      try {
        const { buffer, report } = await analyzeAudioFile(file);
        const instruments = inferInstrumentsFromReport(report);
        audioEngine.setAnalyzerTrack('A', {
          buffer,
          title: report.fileName,
          bpm: report.bpm,
          avgRms: report.avgRms,
          instruments,
        });
        const entry: AnalyzedTrackEntry = { slot: 'A', file, buffer, report };
        if (target === 'url') {
          setUrlTrack(entry);
        } else {
          setRecordTrack(entry);
        }
        setActiveSlot('A');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : '音频解码失败，请确认文件未损坏且为常见 MP3 / WAV / M4A 格式。';
        setErrorMsg(`解码或分析失败：${msg}`);
      } finally {
        setAnalyzingSlot(null);
      }
    },
    [releaseAllStems]
  );

  // Analyze & assign a file into slot 'A' or 'B' (preserving the other slot untouched!)
  const analyzeIntoSlot = useCallback(async (slot: AnalyzerTrackSlot, file: File) => {
    if (!isSupportedAudioFile(file)) {
      setErrorMsg('暂不支持该文件格式，请上传 MP3、WAV、M4A 或 FLAC 格式的本地音频文件。');
      return;
    }

    setErrorMsg(null);
    setYoutubeReport(null);
    // Thoroughly release 4-stem buffers whenever Track A is replaced OR entering Dual A/B mode
    releaseAllStems();
    if (slot === 'A') {
      setAiResult(null);
      setAiError(null);
    }

    // Stop playback & clear ONLY the target slot while keeping the other track intact
    audioEngine.setAnalyzerTrack(slot, null);
    if (slot === 'A') {
      setTrackA(null);
    } else {
      setTrackB(null);
    }

    setAnalyzingSlot(slot);
    try {
      const { buffer, report } = await analyzeAudioFile(file);
      const instruments = inferInstrumentsFromReport(report);

      audioEngine.setAnalyzerTrack(slot, {
        buffer,
        title: report.fileName,
        bpm: report.bpm,
        avgRms: report.avgRms,
        instruments,
      });

      const entry: AnalyzedTrackEntry = { slot, file, buffer, report };
      if (slot === 'A') {
        setTrackA(entry);
      } else {
        setTrackB(entry);
      }
      setActiveSlot(slot);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '音频解码失败，请确认文件未损坏且为常见 MP3 / WAV / M4A 格式。';
      setErrorMsg(`曲目 ${slot} 解码或分析失败：${msg}`);
    } finally {
      setAnalyzingSlot(null);
      clearInputFileRefs();
    }
  }, [releaseAllStems]);

  // Remove ONLY one track slot; if 1 track remains, smoothly collapse back to Single Mode as Track A
  const handleRemoveSlot = useCallback(
    (slot: AnalyzerTrackSlot) => {
      setErrorMsg(null);
      setDropAlign(false);
      setLoudnessMatch(false);
      audioEngine.setAnalyzerLoudnessMatch(false);
      releaseAllStems();

      if (slot === 'B') {
        audioEngine.setAnalyzerTrack('B', null);
        setTrackB(null);
        setActiveSlot('A');
      } else {
        // Removing A: if B exists, seamlessly promote B to become the single Track A!
        if (trackB) {
          const promoted: AnalyzedTrackEntry = { ...trackB, slot: 'A' };
          audioEngine.setAnalyzerTrack('B', null);
          audioEngine.setAnalyzerTrack('A', {
            buffer: promoted.buffer,
            title: promoted.report.fileName,
            bpm: promoted.report.bpm,
            avgRms: promoted.report.avgRms,
            instruments: inferInstrumentsFromReport(promoted.report),
          });
          setTrackA(promoted);
          setTrackB(null);
          setActiveSlot('A');
        } else {
          audioEngine.setAnalyzerTrack('A', null);
          setTrackA(null);
          setActiveSlot('A');
        }
        setAiResult(null);
        setAiError(null);
      }
      clearInputFileRefs();
    },
    [trackB, releaseAllStems]
  );

  // Desktop-only AI 4-Stem Separation trigger (strictly lazy-loaded)
  const handleStartStemSeparation = useCallback(async () => {
    if (!singleTrack || isDualMode || isMobile) return;
    stemAbortRef.current?.abort();
    const controller = new AbortController();
    stemAbortRef.current = controller;

    setStemError(null);
    setStemsReady(false);
    setStemProgress({
      phase: 'checking-cache',
      percent: 0,
      message: '准备启动本地 AI 四轨分离...',
    });

    try {
      await audioEngine.ensureStarted();
      const ctx = audioEngine.getAudioContext();
      const stems = await separateAudioIntoFourStems(
        singleTrack.buffer,
        ctx,
        (prog) => {
          if (!controller.signal.aborted) {
            setStemProgress(prog);
            if (prog.cachedHit || (prog.phase === 'downloading' && prog.percent === 100)) {
              setModelCached(true);
            }
          }
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const freshMixer = createDefaultStemMixerState();
      setStemMixer(freshMixer);
      setActivePreset('original');
      audioEngine.setAnalyzerStemMixerState(freshMixer);
      audioEngine.setAnalyzerStems(stems);
      setStemsReady(true);
      setModelCached(true);
    } catch (err) {
      if (controller.signal.aborted) {
        setStemProgress(null);
        return;
      }
      setStemProgress(null);
      setStemError(
        err instanceof Error
          ? err.message
          : 'AI 四轨分离失败，请重试或继续使用实时「弱化人声」。'
      );
    } finally {
      if (stemAbortRef.current === controller) {
        stemAbortRef.current = null;
      }
    }
  }, [singleTrack, isDualMode, isMobile]);

  const handleCancelStemSeparation = useCallback(() => {
    stemAbortRef.current?.abort();
    stemAbortRef.current = null;
    setStemProgress(null);
  }, []);

  const handleChangeStemMixer = useCallback(
    (next: StemMixerState, preset: StemPresetId | null) => {
      setStemMixer(next);
      setActivePreset(preset);
      audioEngine.setAnalyzerStemMixerState(next);
    },
    []
  );

  // Built-in 1-click sample generator for Slot A (128 BPM) or Slot B (140 BPM Future Bass)
  const handleLoadBuiltInSample = async (slot: AnalyzerTrackSlot) => {
    setErrorMsg(null);
    setGeneratingSampleSlot(slot);
    try {
      const variant = slot === 'A' ? 'edm128' : 'future140';
      const sampleFile = await synthesizeSampleEdmWavFile(variant);
      await analyzeIntoSlot(slot, sampleFile);
    } catch {
      setErrorMsg('内置示例音频生成失败，请重试或直接上传本地歌曲。');
    } finally {
      setGeneratingSampleSlot(null);
    }
  };

  // Helper: play a specific slot with optional Drop-to-Drop clamping
  const playSlotAt = useCallback(
    (slot: AnalyzerTrackSlot, sec?: number, forceDropAlign?: boolean) => {
      const entry =
        inputMode === 'file'
          ? slot === 'A'
            ? trackA
            : trackB
          : singleTrack;
      if (!entry) return;
      const effectiveSlot: AnalyzerTrackSlot = inputMode === 'file' ? slot : 'A';
      const useDrop = typeof forceDropAlign === 'boolean' ? forceDropAlign : dropAlign;
      setActiveSlot(effectiveSlot);

      if (useDrop && inputMode === 'file' && trackA && trackB) {
        const win = getDropComparisonWindow(entry.report);
        const target =
          typeof sec === 'number'
            ? Math.max(win.startSec, Math.min(win.endSec - 0.1, sec))
            : win.startSec;
        void audioEngine.playAnalyzerTrack(effectiveSlot, target, {
          rangeStartSec: win.startSec,
          rangeEndSec: win.endSec,
          loopRange: true,
        });
      } else {
        void audioEngine.playAnalyzerTrack(effectiveSlot, sec);
      }
    },
    [inputMode, trackA, trackB, singleTrack, dropAlign]
  );

  // Instant A <-> B Switch (mapped to button & Tab key, strictly anti-overlap!)
  const handleSwitchAB = useCallback(() => {
    if (!trackA || !trackB) return;
    const prevSlot = activeSlot;
    const nextSlot: AnalyzerTrackSlot = prevSlot === 'A' ? 'B' : 'A';
    const prevTrack = prevSlot === 'A' ? trackA : trackB;
    const nextTrack = nextSlot === 'A' ? trackA : trackB;

    const currentSec =
      playback.sourceKind === 'analyzer' && playback.sourceId === `analyzer-${prevSlot}`
        ? playback.currentTimeSec
        : 0;

    let targetSec = 0;
    if (dropAlign) {
      const prevWin = getDropComparisonWindow(prevTrack.report);
      const nextWin = getDropComparisonWindow(nextTrack.report);
      const relOffset = Math.max(0, currentSec - prevWin.startSec);
      const nextSpan = Math.max(1, nextWin.endSec - nextWin.startSec);
      targetSec = nextWin.startSec + (relOffset % nextSpan);
      playSlotAt(nextSlot, targetSec, true);
      return;
    }

    if (alignMode === 'progress') {
      const ratio =
        prevTrack.report.durationSec > 0 ? currentSec / prevTrack.report.durationSec : 0;
      targetSec = Math.max(0, Math.min(nextTrack.report.durationSec - 0.1, ratio * nextTrack.report.durationSec));
    } else {
      targetSec = Math.max(0, Math.min(nextTrack.report.durationSec - 0.1, currentSec));
    }

    playSlotAt(nextSlot, targetSec, false);
  }, [trackA, trackB, activeSlot, playback.sourceKind, playback.sourceId, playback.currentTimeSec, dropAlign, alignMode, playSlotAt]);

  const handleTogglePlayPause = useCallback(() => {
    if (playback.sourceKind === 'analyzer') {
      audioEngine.togglePlayPause();
      return;
    }
    if (isDualMode) {
      playSlotAt(activeSlot);
    } else if (singleTrack) {
      playSlotAt(singleTrack.slot, 0, false);
    }
  }, [playback.sourceKind, isDualMode, activeSlot, singleTrack, playSlotAt]);

  const handleToggleDropAlign = useCallback(() => {
    setDropAlign((prev) => {
      const next = !prev;
      if (next && trackA && trackB) {
        // Immediately lock and jump into the Drop-to-Drop window if currently playing (or start active slot there)
        const activeEntry = activeSlot === 'A' ? trackA : trackB;
        const win = getDropComparisonWindow(activeEntry.report);
        if (playback.isPlaying && playback.sourceKind === 'analyzer') {
          playSlotAt(activeSlot, win.startSec, true);
        }
      } else if (!next && playback.isPlaying && playback.sourceKind === 'analyzer') {
        playSlotAt(activeSlot, playback.currentTimeSec, false);
      }
      return next;
    });
  }, [trackA, trackB, activeSlot, playback.isPlaying, playback.sourceKind, playback.currentTimeSec, playSlotAt]);

  // Keyboard shortcuts: Space = Play/Pause; Tab = A/B instant switch in dual mode
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable) return;

      if (e.code === 'Space' && (singleReport || isDualMode)) {
        e.preventDefault();
        handleTogglePlayPause();
      } else if (e.code === 'Tab' && isDualMode) {
        e.preventDefault();
        handleSwitchAB();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, singleReport, isDualMode, handleTogglePlayPause, handleSwitchAB]);

  // Handle Media URL Submission (YouTube via Gemini or Direct Audio URL via fetch)
  const handleAnalyzeMediaUrl = async () => {
    const trimmed = mediaUrl.trim();
    if (!trimmed) {
      setErrorMsg('请先粘贴一个 YouTube 链接或公开的音频文件直链。');
      return;
    }
    setErrorMsg(null);
    setAiError(null);

    if (unsupportedPlatform) {
      setErrorMsg(
        `检测到「${unsupportedPlatform}」分享链接：因浏览器跨域保护与平台防盗链限制，纯前端静态网页无法直接抓取音频流。请点击下方「切到边放边录」，播放该歌曲的同时录制 20–30 秒即可完整拆解！`
      );
      return;
    }

    setIsParsingUrl(true);
    try {
      if (detectedYoutube) {
        if (!geminiKey.trim()) {
          throw new Error('解析 YouTube 链接需要填入你的免费 Gemini API Key（仅存于本地浏览器）。');
        }
        saveGeminiKey(geminiKey);
        const ytRes = await runGeminiYoutubeAnalysis(trimmed, geminiKey);
        setUrlTrack(null);
        setYoutubeReport(ytRes);
        setAnalyzedUrl(trimmed);
      } else {
        const fetchedFile = await fetchDirectAudioUrlAsFile(trimmed);
        await analyzeStandaloneTrack('url', fetchedFile);
        setAnalyzedUrl(trimmed);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '链接解析失败，请检查地址后重试。');
    } finally {
      setIsParsingUrl(false);
    }
  };

  // Handle Live Recording Start / Stop
  const handleStartRecording = async (mode: RecordSourceMode) => {
    setErrorMsg(null);
    setYoutubeReport(null);
    if (playback.isPlaying) {
      audioEngine.togglePlayPause();
    }

    const recorder = new LiveAudioRecorder();
    recorderRef.current = recorder;
    setRecordMode(mode);
    setRecordElapsedSec(0);
    setRecordBars(new Array(20).fill(0.14));

    try {
      await recorder.start(
        mode,
        {
          onLevel: (bars, elapsed) => {
            setRecordBars(bars);
            setRecordElapsedSec(elapsed);
          },
          onAutoStop: (recordedFile) => {
            setIsRecording(false);
            recorderRef.current = null;
            void analyzeStandaloneTrack('record', recordedFile);
          },
        },
        45
      );
      setIsRecording(true);
    } catch (err) {
      recorder.cleanup();
      recorderRef.current = null;
      setIsRecording(false);
      setErrorMsg(err instanceof Error ? err.message : '无法启动录音，请检查浏览器权限。');
    }
  };

  const handleStopRecordingAndAnalyze = async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    setIsRecording(false);
    const file = await rec.stop();
    recorderRef.current = null;
    if (!file) {
      setErrorMsg('录制的音频过短或为空，请确保声音正在播放并至少录制 5 秒以上。');
      return;
    }
    await analyzeStandaloneTrack('record', file);
  };

  const handleCopyPrompt = async (text: string, target: 'local' | 'ai') => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'ai') {
        setCopiedAiPrompt(true);
        setTimeout(() => setCopiedAiPrompt(false), 1800);
      } else {
        setCopiedPrompt(true);
        setTimeout(() => setCopiedPrompt(false), 1800);
      }
    } catch {
      // ignore
    }
  };

  const handleRunGemini = async () => {
    const targetFile =
      inputMode === 'file'
        ? (activeSlot === 'B' ? trackB?.file : trackA?.file) || trackA?.file || trackB?.file
        : singleTrack?.file;
    if (!targetFile) {
      setAiError('请先上传或录制一段音频再启动 AI 深度听歌。');
      return;
    }
    saveGeminiKey(geminiKey);
    setAiError(null);
    setIsAiLoading(true);
    try {
      const res = await runGeminiAudioDeepAnalysis(targetFile, geminiKey);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 深度听歌分析失败，请重试。');
    } finally {
      setIsAiLoading(false);
    }
  };

  const modeIndex = inputMode === 'file' ? 0 : inputMode === 'url' ? 1 : 2;
  const singleSegShort = singleReport
    ? getSegmentShortNameAtTime(singleReport.segments, singleSongTime)
    : '';

  return (
    <section className="space-y-8">
      {/* Hidden File Inputs for Slot A & Slot B */}
      <input
        ref={fileInputARef}
        type="file"
        accept=".mp3,.wav,.m4a,.flac,.aac,.ogg,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void analyzeIntoSlot('A', f);
        }}
      />
      <input
        ref={fileInputBRef}
        type="file"
        accept=".mp3,.wav,.m4a,.flac,.aac,.ogg,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void analyzeIntoSlot('B', f);
        }}
      />

      {/* Header + 3-Mode Segmented Control */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E8ECF2]">
            歌曲分析
          </h1>
          <p className="text-[14px] text-[#9AA3B2] mt-2 max-w-2xl leading-relaxed">
            上传 1 首歌秒看波形结构、BPM 与三频配方；再拖入第 2 首歌自动进入双曲镜像 A/B 对比，
            支持高潮对齐与响度拉平盲测。
          </p>
        </div>

        {/* 3-Mode Segmented Control */}
        <div
          role="tablist"
          aria-label="歌曲输入方式切换"
          className="relative inline-grid grid-cols-3 p-1 rounded-xl bg-[#13161D] border border-white/[0.08] shrink-0 self-start"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(33.333%-2.67px)] rounded-lg bg-[#10B981] transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)]"
            style={{ transform: `translateX(${modeIndex * 100}%)` }}
          />
          {(
            [
              { id: 'file', label: '上传文件' },
              { id: 'url', label: '媒体链接' },
              { id: 'record', label: '边放边录' },
            ] as const
          ).map((tab) => {
            const active = inputMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchInputMode(tab.id)}
                className={`relative z-10 px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#0F1115] font-semibold'
                    : 'text-[#9AA3B2] hover:text-[#34D399]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* === TOP INPUT CARD AREA === */}
      <div className="studio-card p-5 sm:p-6 space-y-4">
        {/* === MODE 1: SEAMLESS 0 -> 1 -> 2 FILE UPLOAD FLOW === */}
        {inputMode === 'file' && (
          <>
            {/* State 0: No tracks uploaded yet */}
            {!trackA && !trackB && (
              <div className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragTarget('empty');
                  }}
                  onDragLeave={() => setDragTarget(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragTarget(null);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) void analyzeIntoSlot('A', dropped);
                  }}
                  onClick={() => fileInputARef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed p-8 text-center theme-transition cursor-pointer ${
                    dragTarget === 'empty'
                      ? 'bg-[#20242E] border-[#10B981]'
                      : 'bg-[#12151C] border-white/[0.14] hover:bg-[#191D26] hover:border-[#10B981]/50'
                  }`}
                >
                  <div className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center mb-4 bg-[#20242E] border border-white/[0.06] text-[#9AA3B2]">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[16px] font-semibold text-[#E8ECF2]">
                      拖拽本地歌曲到这里，或点击选择音频文件
                    </div>
                    <div className="text-[13px] text-[#9AA3B2]">
                      支持 MP3 / WAV / M4A / FLAC 本地离线解析 · 选完即刻拆解
                      {!isMobile && (
                        <span className="hidden sm:inline">
                          ，按{' '}
                          <kbd className="px-1.5 py-0.5 rounded bg-[#20242E] text-[#E8ECF2] text-[11px] border border-white/10">
                            Space 空格键
                          </kbd>{' '}
                          播放/暂停
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void handleLoadBuiltInSample('A')}
                    disabled={analyzingSlot !== null || generatingSampleSlot !== null}
                    className="btn-studio inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer"
                  >
                    {generatingSampleSlot === 'A' && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>没有现成音频？一键生成 128 BPM 电音示例试测</span>
                  </button>
                </div>
              </div>
            )}

            {/* State 1: 1 Track Uploaded (Track A Status Bar + Right Dashed "+ 上传第 2 首歌曲进行对比") */}
            {singleTrack && !isDualMode && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                {/* Left: Uploaded Track A Compact Status Bar */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragTarget('A');
                  }}
                  onDragLeave={() => setDragTarget(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragTarget(null);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void analyzeIntoSlot('A', f);
                  }}
                  className={`md:col-span-7 p-4 rounded-2xl bg-[#12151C] border flex flex-col justify-between gap-3 theme-transition ${
                    dragTarget === 'A' ? 'border-[#10B981]' : 'border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#20242E] border border-white/[0.06] flex items-center justify-center shrink-0 text-[#34D399]">
                      <FileAudio className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-semibold text-[#E8ECF2] truncate">
                          {singleTrack.report.fileName}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#9AA3B2] mt-1 tabular-nums">
                        <span>{formatTime(singleTrack.report.durationSec)}</span>
                        <span>·</span>
                        <span className="text-[#34D399] font-medium">
                          {singleTrack.report.bpm} BPM
                        </span>
                        <span>·</span>
                        <span>{(singleTrack.file.size / (1024 * 1024)).toFixed(2)} MB</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputARef.current?.click()}
                      disabled={analyzingSlot !== null}
                      className="btn-studio inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>更换</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(singleTrack.slot)}
                      disabled={analyzingSlot !== null}
                      className="btn-studio inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>移除</span>
                    </button>
                  </div>
                </div>

                {/* Right: Dashed Secondary Card "+ 上传第 2 首歌曲进行对比" */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragTarget('B');
                  }}
                  onDragLeave={() => setDragTarget(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragTarget(null);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void analyzeIntoSlot('B', f);
                  }}
                  onClick={() => fileInputBRef.current?.click()}
                  className={`md:col-span-5 p-4 rounded-2xl border-2 border-dashed flex flex-col justify-center items-center text-center gap-2 theme-transition cursor-pointer ${
                    dragTarget === 'B'
                      ? 'bg-[#20242E] border-[#10B981]'
                      : 'bg-[#12151C]/70 border-white/[0.14] hover:bg-[#191D26] hover:border-[#10B981]/55'
                  }`}
                >
                  <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#E8ECF2]">
                    <Plus className="w-4 h-4 text-[#34D399]" />
                    <span>上传第 2 首歌曲进行对比</span>
                  </div>
                  <p className="text-[11px] text-[#9AA3B2]">
                    拖入或点击上传后，自动切换双曲镜像 A/B 对比视图
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleLoadBuiltInSample('B');
                    }}
                    disabled={analyzingSlot !== null || generatingSampleSlot !== null}
                    className="btn-studio mt-0.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-medium cursor-pointer"
                  >
                    {generatingSampleSlot === 'B' && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>或一键生成 140 BPM 对比示例</span>
                  </button>
                </div>
              </div>
            )}

            {/* State 2: 2 Tracks Uploaded (Compact Side-by-Side Cyan A & Amber B Identity Cards) */}
            {isDualMode && trackA && trackB && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    {
                      slot: 'A' as const,
                      entry: trackA,
                      color: '#10B981',
                      textColor: '#34D399',
                      border: 'rgba(16, 185, 129, 0.38)',
                      inputRef: fileInputARef,
                    },
                    {
                      slot: 'B' as const,
                      entry: trackB,
                      color: '#F59E0B',
                      textColor: '#F59E0B',
                      border: 'rgba(245, 158, 11, 0.38)',
                      inputRef: fileInputBRef,
                    },
                  ]
                ).map(({ slot, entry, color, textColor, border, inputRef }) => {
                  const isActiveCard = activeSlot === slot;
                  return (
                    <div
                      key={slot}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragTarget(slot);
                      }}
                      onDragLeave={() => setDragTarget(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragTarget(null);
                        const f = e.dataTransfer.files?.[0];
                        if (f) void analyzeIntoSlot(slot, f);
                      }}
                      style={{
                        borderColor:
                          dragTarget === slot
                            ? '#10B981'
                            : isActiveCard
                              ? border
                              : 'rgba(255, 255, 255, 0.08)',
                      }}
                      className="p-4 rounded-2xl bg-[#12151C] border flex flex-col justify-between gap-3 theme-transition"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-[13px] font-bold shrink-0 theme-transition"
                          style={{
                            backgroundColor: isActiveCard ? color : 'rgba(255, 255, 255, 0.08)',
                            color: isActiveCard ? '#0F1115' : '#9AA3B2',
                          }}
                        >
                          {slot}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-semibold text-[#E8ECF2] truncate">
                            {entry.report.fileName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#9AA3B2] mt-1 tabular-nums">
                            <span>{formatTime(entry.report.durationSec)}</span>
                            <span>·</span>
                            <span style={{ color: textColor }} className="font-semibold">
                              {entry.report.bpm} BPM
                            </span>
                            <span>·</span>
                            <span>{(entry.file.size / (1024 * 1024)).toFixed(2)} MB</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.05]">
                        <span className="text-[11px] text-[#9AA3B2]">
                          {isActiveCard ? '当前监听曲目' : '拖拽音频到此卡可更换'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => inputRef.current?.click()}
                            disabled={analyzingSlot !== null}
                            className="btn-studio inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>更换</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlot(slot)}
                            disabled={analyzingSlot !== null}
                            className="btn-studio inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>移除</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* === MODE 2: MEDIA LINK === */}
        {inputMode === 'url' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[14px] font-semibold text-[#E8ECF2]">
                粘贴 YouTube 公开链接 或 音频文件直链（.mp3 / .wav / .m4a）
              </div>
              <p className="text-[12px] text-[#9AA3B2] leading-relaxed">
                YouTube 链接将通过 Gemini 多模态直接听歌拆解；音频直链将拉取到本地画出完整能量波形。
                网易云 / QQ 音乐 / B 站 / Spotify 链接受浏览器防盗链限制，请改用右侧「边放边录」。
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-[#7C8596] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => {
                    setMediaUrl(e.target.value);
                    setErrorMsg(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAnalyzeMediaUrl();
                  }}
                  placeholder="例如：https://www.youtube.com/watch?v=... 或 https://.../track.mp3"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0F1115] border border-white/[0.1] text-[13px] text-[#E8ECF2] placeholder:text-[#9AA3B2]/55 focus:outline-none focus:border-[#10B981]"
                />
              </div>

              {(() => {
                const isUrlAnalyzed = Boolean(
                  !isParsingUrl &&
                    analyzingSlot === null &&
                    analyzedUrl &&
                    analyzedUrl === mediaUrl.trim() &&
                    (youtubeReport || urlTrack)
                );
                if (isUrlAnalyzed) {
                  return (
                    <button
                      type="button"
                      onClick={handleClearUrlAnalysis}
                      className="btn-studio-danger px-6 py-2.5 rounded-xl text-[13px] cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
                    >
                      <X className="w-4 h-4" />
                      <span>清除链接分析</span>
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() => void handleAnalyzeMediaUrl()}
                    disabled={isParsingUrl || analyzingSlot !== null || !mediaUrl.trim()}
                    className={`px-6 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer shrink-0 inline-flex items-center justify-center gap-2 ${
                      mediaUrl.trim() && !isParsingUrl && analyzingSlot === null
                        ? 'btn-studio-active'
                        : 'btn-studio'
                    }`}
                  >
                    {(isParsingUrl || analyzingSlot !== null) && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>
                      {isParsingUrl
                        ? detectedYoutube
                          ? 'Gemini 正在直听 YouTube...'
                          : '正在拉取音频流...'
                        : '开始解析链接'}
                    </span>
                  </button>
                );
              })()}
            </div>

            {detectedYoutube && (
              <div className="p-3.5 rounded-xl bg-[#12151C] border border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#34D399] font-medium">
                    已识别 YouTube 公开链接 · 将调用 Gemini 免费多模态模型直接听歌
                  </span>
                  <span className="text-[#9AA3B2]">
                    {geminiKey.trim() ? '已读取本地保存的 Gemini Key' : '请先填入免费 Gemini Key'}
                  </span>
                </div>
                {!geminiKey.trim() && (
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => {
                      setGeminiKey(e.target.value);
                      saveGeminiKey(e.target.value);
                    }}
                    placeholder="粘贴你的免费 Gemini API Key（仅存本地浏览器，填一次永久记住）"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#0F1115] border border-white/[0.1] text-[12px] text-[#E8ECF2] placeholder:text-[#9AA3B2]/55 focus:outline-none focus:border-[#10B981]"
                  />
                )}
              </div>
            )}

            {unsupportedPlatform && (
              <div className="p-4 rounded-xl bg-[#12151C] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[12px] text-[#9AA3B2] leading-relaxed">
                  检测到 <strong className="text-[#E8ECF2]">{unsupportedPlatform}</strong> 链接：
                  浏览器跨域与防盗链会拦截纯静态网页直接下载音频流。直接用「边放边录」抓 20 秒声音，照样能出完整波形和 BPM！
                </div>
                <button
                  type="button"
                  onClick={() => handleSwitchInputMode('record')}
                  className="btn-studio shrink-0 px-4 py-2 rounded-xl text-[12px] font-medium cursor-pointer"
                >
                  切到「边放边录」
                </button>
              </div>
            )}
          </div>
        )}

        {/* === MODE 3: LIVE RECORD (TAB AUDIO CAPTURE OR MIC) === */}
        {inputMode === 'record' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[14px] font-semibold text-[#E8ECF2]">
                  无需下载文件，边放边录 20–30 秒即可完整拆解
                </div>
                <p className="text-[12px] text-[#9AA3B2] mt-1 leading-relaxed">
                  通吃网易云 / QQ 音乐 / B 站 / Apple Music / Spotify！建议从「蓄力段」开始录到「副歌 Drop」约 20 秒，停录立刻出完整波形、实测 BPM 与三频报告。
                </p>
              </div>
              {!isRecording && analyzingSlot === null && Boolean(recordTrack) && (
                <button
                  type="button"
                  onClick={handleClearRecordAnalysis}
                  className="btn-studio-danger shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>清除录制分析</span>
                </button>
              )}
            </div>

            {!isRecording ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  disabled={!supportsTabCapture || analyzingSlot !== null}
                  onClick={() => void handleStartRecording('tab')}
                  className="btn-studio p-5 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <MonitorSpeaker className="w-5 h-5" />
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#13161D] text-[#9AA3B2]">
                      {supportsTabCapture ? '电脑推荐 · 无杂音' : '仅桌面浏览器支持'}
                    </span>
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold">抓取网页标签页声音</div>
                    <p className="text-[12px] text-[#9AA3B2] mt-1 leading-snug">
                      纯数字内录 B 站 / 网易云网页版 / QQ 音乐网页版（弹窗中务必勾选「同时共享标签页音频」）。
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={analyzingSlot !== null}
                  onClick={() => void handleStartRecording('mic')}
                  className="btn-studio p-5 rounded-2xl text-left flex flex-col justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <Mic className="w-5 h-5" />
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#13161D] text-[#9AA3B2]">
                      手机 / 电脑通用
                    </span>
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold">麦克风实时收音录制</div>
                    <p className="text-[12px] text-[#9AA3B2] mt-1 leading-snug">
                      已关闭语音降噪以保留电音低频与合成器细节，对着音箱或外放手机录 20 秒即可。
                    </p>
                  </div>
                </button>
              </div>
            ) : (
              <div className="p-5 rounded-2xl bg-[#11141B] border border-[#10B981]/45 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] playing-pulse" />
                    <span className="text-[14px] font-semibold text-[#E8ECF2]">
                      正在{recordMode === 'tab' ? '高清内录网页音频' : '麦克风实时收音'}...
                    </span>
                  </div>
                  <span className="text-[14px] font-semibold text-[#34D399] tabular-nums">
                    {formatTime(recordElapsedSec)} / 0:45
                  </span>
                </div>

                <div className="h-16 px-3 py-2 rounded-xl bg-[#0F1115] border border-white/[0.06] flex items-center gap-1">
                  {recordBars.map((val, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-full transition-[height] duration-75"
                      style={{
                        height: `${Math.max(12, Math.round(val * 100))}%`,
                        backgroundColor: val > 0.65 ? '#34D399' : '#10B981',
                        opacity: 0.55 + val * 0.45,
                      }}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[12px] text-[#9AA3B2]">
                    {recordElapsedSec < 10
                      ? '建议至少录满 15–25 秒（包含蓄力与副歌 Drop 效果最佳）'
                      : '时长已足够，随时可以点击停止并立刻拆解！'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleStopRecordingAndAnalyze()}
                    className="btn-studio-active inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>停止录制并立刻拆解</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Decoding Progress / Error Banner */}
        {(analyzingSlot !== null || isParsingUrl) && (
          <div className="p-4 rounded-xl bg-[#20242E] border border-white/[0.08] flex items-center gap-3 text-[13px] text-[#E8ECF2]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#9AA3B2]" />
            <span>
              {isParsingUrl && detectedYoutube
                ? 'Gemini 多模态模型正在完整聆听该 YouTube 视频的编曲、BPM、调式与段落结构，通常需要 10–25 秒...'
                : `正在离线解码曲目 ${analyzingSlot ?? ''}，计算能量波形、高频质心蓄力段与三频分布...`}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl bg-[#201A1C] border border-white/[0.12] flex items-start gap-3 text-[13px] text-[#FCA5A5]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9AA3B2]" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* === INTERACTIVE YOUTUBE BREAKDOWN REPORT (URL mode only) === */}
      {inputMode === 'url' && youtubeReport && <YoutubeReportPanel report={youtubeReport} />}

      {/* === AUTOMATIC DUAL-TRACK A/B COMPARISON VIEW (2 Tracks Loaded) === */}
      {isDualMode && trackA && trackB && (
        <DualComparisonView
          trackA={trackA}
          trackB={trackB}
          activeSlot={activeSlot}
          alignMode={alignMode}
          onChangeAlignMode={setAlignMode}
          dropAlign={dropAlign}
          onToggleDropAlign={handleToggleDropAlign}
          loudnessMatch={loudnessMatch}
          onToggleLoudnessMatch={() => setLoudnessMatch((v) => !v)}
          vocalSettings={vocalSettings}
          onChangeVocalSettings={setVocalSettings}
          canRunAiStems={canRunAiStems}
          playback={playback}
          onPlaySlotAt={(slot, sec) => playSlotAt(slot, sec)}
          onTogglePlayPause={handleTogglePlayPause}
          onSwitchSlot={handleSwitchAB}
        />
      )}

      {/* === STREAMLINED SINGLE-TRACK ANALYSIS VIEW (1 Track Loaded) === */}
      {!isDualMode && singleReport && singleTrack && (
        <div className="space-y-6">
          {/* 1. Streamlined Energy Waveform (Amber Build-up, <60px hidden labels + Tooltip, NO redundant chips!) */}
          <div className="studio-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#E8ECF2] flex flex-wrap items-center gap-2">
                  <span>可交互能量波形图</span>
                  <span className="text-[12px] font-normal text-[#9AA3B2] tabular-nums">
                    ({formatTime(singleSongTime)} / {formatTime(singleReport.durationSec)} ·{' '}
                    <span className="text-[#E8ECF2]/90 font-medium">{singleSegShort}</span>)
                  </span>
                </h2>
                <p className="text-[12px] text-[#9AA3B2] mt-0.5">
                  点击上方段落色条或波形任意位置直接跳播
                  {!isMobile && (
                    <span className="hidden sm:inline">；鼠标悬停色条可查看精确时间戳</span>
                  )}
                  。
                </p>
              </div>

              <button
                type="button"
                onClick={handleTogglePlayPause}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-medium cursor-pointer ${
                  isSingleSongPlaying ? 'btn-studio-active' : 'btn-studio'
                }`}
              >
                {isSingleSongPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>
                      暂停
                      {!isMobile && <span className="hidden sm:inline">（空格）</span>}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      播放全曲
                      {!isMobile && <span className="hidden sm:inline">（空格）</span>}
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* Segment Legend (Gray Intro / Amber Build-up / Green Drop) */}
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#9AA3B2]">
              {(['intro-breakdown', 'buildup', 'drop'] as SongSegmentType[]).map((type) => (
                <div key={type} className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: SEGMENT_PALETTE[type].stroke }}
                  />
                  <span>{SEGMENT_PALETTE[type].badge}</span>
                </div>
              ))}
            </div>

            {/* Smart Segment Strip (<60px hides text, desktop hover Tooltip) */}
            <SegmentStrip
              segments={singleReport.segments}
              trackDurationSec={singleReport.durationSec}
              currentTimeSec={singleSongTime}
              isTrackActive={playback.sourceKind === 'analyzer'}
              tooltipPlacement="top"
              onSelectSegment={(seg: SongSegment) => playSlotAt(singleTrack.slot, seg.startSec, false)}
            />

            {/* Interactive High-DPI Waveform Canvas */}
            <div className="rounded-xl overflow-hidden border border-white/[0.08]">
              <WaveformCanvas
                report={singleReport}
                currentTimeSec={singleSongTime}
                isTrackActive={playback.sourceKind === 'analyzer'}
                heightClassName="h-40 sm:h-44"
                onSeek={(sec) => playSlotAt(singleTrack.slot, sec, false)}
              />
            </div>

            {/* Phase 2: Adaptive Single-Entry (Desktop AI 4-Stem OR Mobile/Fallback Vocal Reducer) */}
            <VocalAndStemPanel
              isMobile={isMobile}
              canRunAiStems={canRunAiStems}
              probeDone={probeDone}
              unavailableReason={unavailableReason}
              trackChannels={singleReport.channels}
              vocalSettings={vocalSettings}
              onChangeVocalSettings={setVocalSettings}
              modelCached={modelCached}
              stemProgress={stemProgress}
              stemError={stemError}
              stemsReady={stemsReady}
              stemMixer={stemMixer}
              activePreset={activePreset}
              onStartStemSeparation={() => void handleStartStemSeparation()}
              onCancelStemSeparation={handleCancelStemSeparation}
              onChangeStemMixer={handleChangeStemMixer}
              onReleaseStems={releaseAllStems}
            />
          </div>

          {/* 2. Core Metrics Dashboard */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            <div className="studio-card p-5 space-y-2.5">
              <div className="text-[12px] text-[#9AA3B2]">实测速度（BPM）</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
                  {singleReport.bpm}
                </span>
                <span className="text-[12px] text-[#9AA3B2]">拍/分钟</span>
              </div>
              <div className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/14 text-[#34D399]">
                {singleReport.bpmCategory}
              </div>
              <p className="text-[12px] text-[#9AA3B2] leading-snug">
                {singleReport.bpmCategoryNote}
              </p>
            </div>

            <div className="studio-card p-5 space-y-3">
              <div className="text-[12px] text-[#9AA3B2]">三频能量分布（FFT）</div>
              <div className="space-y-2.5 pt-1">
                {[
                  {
                    label: '低频（底鼓/Sub）',
                    val: singleReport.frequencyBands.low,
                    color: '#10B981',
                  },
                  {
                    label: '中频（钢琴/吉他/主音）',
                    val: singleReport.frequencyBands.mid,
                    color: '#34D399',
                  },
                  {
                    label: '高频（白噪声/泛音亮度）',
                    val: singleReport.frequencyBands.high,
                    color: '#64748B',
                  },
                ].map((band) => (
                  <div key={band.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#E8ECF2]/90">{band.label}</span>
                      <span className="font-semibold tabular-nums text-[#E8ECF2]">
                        {band.val}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                      <div
                        className="h-full rounded-full theme-transition"
                        style={{ width: `${band.val}%`, backgroundColor: band.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="studio-card p-5 space-y-2.5">
              <div className="text-[12px] text-[#9AA3B2]">反差与爆发力评分</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
                  {singleReport.explosivenessScore}
                </span>
                <span className="text-[12px] text-[#9AA3B2] tabular-nums">/ 100</span>
              </div>
              <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981]"
                  style={{ width: `${singleReport.explosivenessScore}%` }}
                />
              </div>
              <div className="text-[12px] text-[#E8ECF2]/85 leading-snug">
                {singleReport.explosivenessLabel}
              </div>
              <p className="text-[11px] text-[#9AA3B2] tabular-nums">
                高潮 vs 安静区响度反差约 {singleReport.dynamicContrastDb} dB
              </p>
            </div>

            <div className="studio-card p-5 space-y-2.5">
              <div className="text-[12px] text-[#9AA3B2]">侧链 / 律动泵感指标</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#E8ECF2] tabular-nums">
                  {singleReport.pumpScore}
                </span>
                <span className="text-[12px] text-[#9AA3B2] tabular-nums">/ 100</span>
              </div>
              <div className="h-2 rounded-full bg-[#0F1115] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981]"
                  style={{ width: `${singleReport.pumpScore}%` }}
                />
              </div>
              <p className="text-[12px] text-[#E8ECF2]/85 leading-snug">
                {singleReport.pumpLabel}
              </p>
            </div>
          </div>

          {/* 3. Plain-Language Diagnosis Card + Suno Draft */}
          <div className="studio-card-high p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#E8ECF2]">
                白话知识点诊断报告
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                <span className="text-[12px] text-[#9AA3B2]">最接近学院流派：</span>
                {singleReport.matchedGenreIds.map((gid, idx) => (
                  <button
                    key={gid}
                    type="button"
                    onClick={() => onSelectGenre(gid)}
                    className="btn-studio px-2.5 py-0.5 rounded-xl text-[12px] font-medium cursor-pointer"
                  >
                    {singleReport.matchedGenreNames[idx]}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[14px] text-[#E8ECF2] leading-relaxed bg-[#13161D] p-4 rounded-xl border border-white/[0.06]">
              {singleReport.diagnosisSummary}
            </p>

            <div className="p-4 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#E8ECF2]">
                  可直接复制到 Suno 的相似风格提示词草稿
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(singleReport.sunoPromptDraft, 'local')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer ${
                    copiedPrompt ? 'btn-studio-active' : 'btn-studio'
                  }`}
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>一键复制提示词</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[12px] font-mono text-[#9AA3B2] leading-relaxed select-all">
                {singleReport.sunoPromptDraft}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4. Optional Collapsible Enhancement Panel: Gemini AI Deep Listening */}
      <div className="studio-card overflow-hidden">
        <button
          type="button"
          onClick={() => setAiPanelOpen((v) => !v)}
          className="group w-full px-6 py-4 flex items-center justify-between text-left hover:bg-white/[0.02] theme-transition cursor-pointer"
        >
          <div>
            <div className="text-[14px] font-semibold text-[#E8ECF2]">
              可选增强：AI 深度听歌解析（Gemini 多模态直听）
            </div>
            <div className="text-[12px] text-[#9AA3B2] mt-0.5">
              对已上传或刚才录制的音频进行深度听辨：补充精准大小调、人声/歌词判断、乐器清单与复刻提示词
            </div>
          </div>
          {aiPanelOpen ? (
            <ChevronUp className="w-5 h-5 text-[#7C8596] group-hover:text-[#34D399] theme-transition shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#7C8596] group-hover:text-[#34D399] theme-transition shrink-0" />
          )}
        </button>

        {aiPanelOpen && (
          <div className="px-6 pb-6 pt-2 border-t border-white/[0.06] space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => {
                  setGeminiKey(e.target.value);
                  saveGeminiKey(e.target.value);
                }}
                placeholder="输入你的 Gemini API Key（仅保存在本地浏览器 localStorage，不上传第三方）"
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#0F1115] border border-white/[0.1] text-[13px] text-[#E8ECF2] placeholder:text-[#9AA3B2]/60 focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                onClick={() => void handleRunGemini()}
                disabled={isAiLoading || (!trackA && !trackB) || !geminiKey.trim()}
                className="btn-studio px-5 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer flex items-center justify-center gap-2 shrink-0"
              >
                {isAiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAiLoading ? 'Gemini 正在听歌...' : '启动 AI 深度听歌'}</span>
              </button>
            </div>

            {aiError && (
              <div className="p-3.5 rounded-xl bg-[#201A1C] border border-white/[0.12] text-[12px] text-[#FCA5A5]">
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="p-5 rounded-2xl bg-[#13161D] border border-white/[0.08] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-[#171A21] border border-white/[0.06]">
                    <div className="text-[11px] text-[#9AA3B2]">精准大调 / 小调判定</div>
                    <div className="text-[14px] font-semibold text-[#E8ECF2] mt-1">
                      {aiResult.keyAndMode}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#171A21] border border-white/[0.06]">
                    <div className="text-[11px] text-[#9AA3B2]">识别到的核心乐器与音色</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {aiResult.detectedInstruments.map((inst) => (
                        <span
                          key={inst}
                          className="px-2 py-0.5 rounded-full text-[11px] bg-[#20242E] text-[#E8ECF2]/85"
                        >
                          {inst}
                        </span>
                      ))}
                    </div>
                  </div>
                  {aiResult.vocalSummary && (
                    <div className="md:col-span-2 p-3.5 rounded-xl bg-[#171A21] border border-white/[0.06]">
                      <div className="text-[11px] text-[#9AA3B2]">人声与歌词情况</div>
                      <div className="text-[13px] text-[#E8ECF2]/90 mt-1">
                        {aiResult.vocalSummary}
                      </div>
                    </div>
                  )}
                </div>

                {aiResult.structureTimeline.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[12px] font-semibold text-[#E8ECF2]">
                      精细段落时间戳
                    </div>
                    <ul className="space-y-1 text-[12px] text-[#9AA3B2] tabular-nums">
                      {aiResult.structureTimeline.map((line, i) => (
                        <li key={i}>• {line}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <p className="text-[13px] text-[#E8ECF2]/90 leading-relaxed">
                  {aiResult.productionNotes}
                </p>

                <div className="p-3.5 rounded-xl bg-[#0F1115] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#E8ECF2]">
                      Gemini 精修 Suno 复刻提示词
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(aiResult.sunoReplicationPrompt, 'ai')}
                      className={`text-[12px] font-medium px-3 py-1 rounded-xl cursor-pointer ${
                        copiedAiPrompt ? 'btn-studio-active' : 'btn-studio'
                      }`}
                    >
                      {copiedAiPrompt ? '已复制' : '复制'}
                    </button>
                  </div>
                  <p className="text-[12px] font-mono text-[#9AA3B2]">
                    {aiResult.sunoReplicationPrompt}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
